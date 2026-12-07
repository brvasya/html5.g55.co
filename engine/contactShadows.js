import * as THREE from "./vendor/three.module.js";

const CELL = 3, REACH = 1.3, FADE_HEIGHT = 2, STEP = .35;
const cell = x => Math.floor(x / CELL);
const key = (x, z) => x + 65536 * z;
// Each grid entry points to six bounds followed by three XYZ corners. Pack
// these together to avoid retaining three Vector3 objects per map triangle.
const MIN_X = 0, MAX_X = 1, MIN_Z = 2, MAX_Z = 3, MIN_Y = 4, MAX_Y = 5;

// Index the visible surfaces once per map. A collision floor can be underneath
// the actual carpet or paving, and a single render batch can span many levels.
function indexGround(map) {
  const cells = new Map(), instance = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  let faces = new Float32Array(1024 * 15), offset = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const normal = new THREE.Vector3();
  map.updateWorldMatrix(true, true);
  map.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.isSkinnedMesh) return;
    const { index, attributes: { position }, groups, drawRange } = mesh.geometry;
    if (!position) return;
    function read(v, i) {
      return v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
    }
    function add(material, start, end) {
      if (!material?.visible || material.transparent || material.alphaTest > 0) return;
      end = Math.min(end, drawRange.start + drawRange.count, index?.count ?? position.count);
      for (let i = Math.max(start, drawRange.start); i + 2 < end; i += 3) {
        read(a, i); read(b, i+1); read(c, i+2);
        THREE.Triangle.getNormal(a, b, c, normal);
        if (normal.y < .45) continue;
        const minX = Math.min(a.x, b.x, c.x), maxX = Math.max(a.x, b.x, c.x);
        const minZ = Math.min(a.z, b.z, c.z), maxZ = Math.max(a.z, b.z, c.z);
        if (offset === faces.length) {
          const larger = new Float32Array(offset * 2);
          larger.set(faces); faces = larger;
        }
        faces[offset+MIN_X] = minX; faces[offset+MAX_X] = maxX;
        faces[offset+MIN_Z] = minZ; faces[offset+MAX_Z] = maxZ;
        faces[offset+MIN_Y] = Math.min(a.y, b.y, c.y);
        faces[offset+MAX_Y] = Math.max(a.y, b.y, c.y);
        a.toArray(faces, offset+6); b.toArray(faces, offset+9); c.toArray(faces, offset+12);
        // Expand the buckets so even the largest footprint needs just one lookup.
        for (let z = cell(minZ-REACH); z <= cell(maxZ+REACH); z++) {
          for (let x = cell(minX-REACH); x <= cell(maxX+REACH); x++) {
            const id = key(x, z);
            if (!cells.has(id)) cells.set(id, []);
            cells.get(id).push(offset);
          }
        }
        offset += 15;
      }
    }
    for (let j = 0; j < (mesh.isInstancedMesh ? mesh.count : 1); j++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(j, instance);
        matrix.multiplyMatrices(mesh.matrixWorld, instance);
      } else matrix.copy(mesh.matrixWorld);
      if (Array.isArray(mesh.material)) {
        for (const g of groups) add(mesh.material[g.materialIndex], g.start, g.start + g.count);
      } else add(mesh.material, 0, index?.count ?? position.count);
    }
  });
  return { cells, faces: faces.slice(0, offset) };
}

// Clip a triangle to the footprint before drawing it. The GPU never has to
// shade an entire floor for each actor, and the shadow stops at the ledge.
function clip(input, count, output, axis, edge, sign) {
  let n = 0, prev = input[count-1];
  for (let i = 0; i < count; i++) {
    const next = input[i], d0 = prev[axis] - edge, d1 = next[axis] - edge;
    if (d0 * d1 < 0) output[n++].lerpVectors(prev, next, d0 / (d0 - d1));
    if (d1 * sign >= 0) output[n++].copy(next);
    prev = next;
  }
  return n;
}

// One instance per clipped triangle. The three vertices select its corners,
// and the whole batch shares a single soft elliptical falloff shader.
function geometryFor(capacity) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([1,0,0, 0,1,0, 0,0,1], 3));
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * 16), 16);
  data.setUsage(THREE.DynamicDrawUsage);
  for (const [name, offset] of [["cornerA", 0], ["cornerB", 3], ["cornerC", 6], ["shade", 9], ["axes", 12]]) {
    geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(data, name === "axes" ? 4 : 3, offset));
  }
  geometry.instanceCount = 0;
  return geometry;
}

export function createContactShadows({ scene }) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    // A slope-dependent offset pulls shadows through thin layers at grazing angles.
    polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2,
    vertexShader: `
      attribute vec3 cornerA, cornerB, cornerC, shade;
      attribute vec4 axes;
      varying vec3 footprint;
      void main() {
        vec3 p = cornerA * position.x + cornerB * position.y + cornerC * position.z;
        vec2 d = p.xz - shade.xy;
        footprint = vec3(dot(d, axes.xy), dot(d, axes.zw), shade.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        // Clipped triangles can round behind the floor. Bias clip Z before
        // perspective division so the extra separation decreases with distance.
        gl_Position.z -= 0.000005;
      }`,
    fragmentShader: `
      varying vec3 footprint;
      void main() {
        // Fade as the short axis shrinks to a pixel, even at grazing angles.
        float pixelSpan = max(length(dFdx(footprint.xy)), length(dFdy(footprint.xy)));
        float coverage = 1.0 - smoothstep(0.55, 1.5, pixelSpan);
        float f = max(0.0, 1.0 - dot(footprint.xy, footprint.xy));
        gl_FragColor = vec4(0.0, 0.0, 0.0, footprint.z * f * f * coverage);
      }`
  });
  const mesh = new THREE.Mesh(geometryFor(128), material);
  mesh.name = "Actor contact shadows";
  mesh.visible = mesh.frustumCulled = false;
  mesh.raycast = () => {};
  let map, grid, count = 0;
  const down = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const hit = new THREE.Vector3(), center = new THREE.Vector3(), axes = new THREE.Vector4();
  // Clipping a triangle against six planes adds at most six vertices.
  const scratch = () => Array.from({ length: 9 }, () => new THREE.Vector3());
  const poly = scratch(), temp = scratch();

  function readFace(i) {
    poly[0].fromArray(grid.faces, i+6);
    poly[1].fromArray(grid.faces, i+9);
    poly[2].fromArray(grid.faces, i+12);
  }

  function emit(a, b, c, opacity) {
    let data = mesh.geometry.attributes.cornerA.data;
    if (count === data.count) {
      const old = mesh.geometry;
      mesh.geometry = geometryFor(count * 2);
      mesh.geometry.attributes.cornerA.data.array.set(data.array);
      data = mesh.geometry.attributes.cornerA.data;
      old.dispose();
    }
    const row = data.array, i = count++ * data.stride;
    a.toArray(row, i); b.toArray(row, i+3); c.toArray(row, i+6);
    row[i+9] = center.x; row[i+10] = center.z; row[i+11] = opacity;
    axes.toArray(row, i+12);
  }

  function draw(root) {
    center.copy(root.position);
    let angle = -root.rotation.y, length = .52;
    if (root.userData.isDead) {
      // The root stays at the death position. Only the skeletal bodies follow
      // the fall, and the detached equipment is outside this ordered list.
      const bodies = root.userData.ragdoll?.ordered;
      if (!bodies?.length) return;
      center.set(0, Infinity, 0);
      for (const { position: p } of bodies) {
        center.x += p.x; center.z += p.z; center.y = Math.min(center.y, p.y);
      }
      center.x /= bodies.length; center.z /= bodies.length;
      // Fit the long axis to the body in the horizontal plane.
      let xx = 0, zz = 0, xz = 0;
      for (const { position: p } of bodies) {
        const dx = p.x - center.x, dz = p.z - center.z;
        xx += dx*dx; zz += dz*dz; xz += dx*dz;
      }
      angle = .5 * Math.atan2(2*xz, xx-zz);
      length = THREE.MathUtils.clamp(2.2 * Math.sqrt((xx+zz) / bodies.length), .52, 1);
    }
    const { x, y, z } = center;
    const nearby = grid.cells.get(key(cell(x), cell(z))), f = grid.faces;
    if (!nearby) return;
    down.origin.set(x, y + .12, z);
    let ground = -Infinity;
    for (const i of nearby) {
      if (x < f[i+MIN_X] || x > f[i+MAX_X] || z < f[i+MIN_Z] || z > f[i+MAX_Z] ||
          f[i+MAX_Y] <= ground || f[i+MIN_Y] > down.origin.y) continue;
      readFace(i);
      if (down.intersectTriangle(poly[0], poly[1], poly[2], true, hit)) ground = Math.max(ground, hit.y);
    }
    if (y - ground >= FADE_HEIGHT) return;
    const height = Math.max(0, y - ground) / FADE_HEIGHT;
    const opacity = .23 * (1 - height) ** 2;
    const spread = 1 + .3 * height, radius = length * spread, width = .45 * spread;
    const u = Math.cos(angle), v = Math.sin(angle);
    axes.set(u / radius, v / radius, -v / width, u / width);
    for (const i of nearby) {
      if (f[i+MAX_X] <= x-radius || f[i+MIN_X] >= x+radius || f[i+MAX_Z] <= z-radius || f[i+MIN_Z] >= z+radius ||
          f[i+MAX_Y] < ground-STEP || f[i+MIN_Y] > ground+STEP) continue;
      readFace(i);
      let n = clip(poly, 3, temp, "x", x-radius, 1);
      n = clip(temp, n, poly, "x", x+radius, -1);
      n = clip(poly, n, temp, "z", z-radius, 1);
      n = clip(temp, n, poly, "z", z+radius, -1);
      if (f[i+MIN_Y] < ground-STEP || f[i+MAX_Y] > ground+STEP) {
        n = clip(poly, n, temp, "y", ground-STEP, 1);
        n = clip(temp, n, poly, "y", ground+STEP, -1);
      }
      for (let j = 2; j < n; j++) emit(poly[0], poly[j-1], poly[j], opacity);
    }
  }

  function clear() {
    count = mesh.geometry.instanceCount = 0;
    mesh.visible = false;
  }
  function setMap(root) {
    if (root === map) return;
    clear();
    map = root;
    grid = map && indexGround(map);
    if (map && !mesh.parent) scene.add(mesh);
  }
  function update(roots) {
    clear();
    if (!grid) return;
    for (const root of roots) if (root.visible) draw(root);
    if (!count) return;
    const data = mesh.geometry.attributes.cornerA.data;
    data.clearUpdateRanges(); data.addUpdateRange(0, count * data.stride);
    data.needsUpdate = true;
    mesh.geometry.instanceCount = count;
    mesh.visible = true;
  }
  return { setMap, update, clear, dispose() {
    clear(); map = grid = null;
    mesh.removeFromParent(); mesh.geometry.dispose(); material.dispose();
  } };
}
