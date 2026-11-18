// Plains Village · a self-contained map for the G55 multiplayer world API.
// The four houses surround a well. The smithy and granary are open shortcuts.
// Place in assets/maps, then add this entry to gameConfig.js maps.items:
// { id: "map_plains_village", name: "Plains Village", load: () => import("./assets/maps/map_plains_village.js") }
export const WORLD_SETTINGS = {
  spawn: [-10.5, 1.75, 17.5],
  spawnYaw: -Math.PI / 4,
  lighting: {
    hemisphereSky: 0xfff8e9, hemisphereGround: 0xbdc4a4, hemisphereIntensity: 1.85,
    sunColor: 0xffead0, sunIntensity: 2.05, sunPosition: [-27, 46, 23]
  }
};

const HOUSES = [
  { name: "Smithy",  x: -9, z: -8.5, turn: 0, through: true,  front: -0.8, back: 0.85 },
  { name: "Baker",   x:  9, z: -8.5, turn: 1, through: false, front: -1.0 },
  { name: "Granary", x:  9, z:  8.5, turn: 2, through: true,  front:  0.7, back: -0.7 },
  { name: "Cottage", x: -9, z:  8.5, turn: 3, through: false, front:  1.0 }
];
const FACINGS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const EDGE = 22;

// Small, original pixel tiles. Coordinates in the map are world units;
// the renderer repeats the tiles at a fixed scale on all the architecture.
function villageMaterials(THREE) {
  let seed = 24531;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const materials = {};
  function tile(name, base, pattern) {
    const n = 16, pixels = new Uint8Array(n * n * 4);
    const values = Array.from({ length: n * n }, () => random());
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, noise = values[i] - 0.5;
      const shade = pattern(x, y, noise, values) + noise * 5;
      for (let c = 0; c < 3; c++) pixels[i * 4 + c] = Math.max(0, Math.min(255, base[c] + shade));
      pixels[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(pixels, n, n);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 2;
    tex.needsUpdate = true;
    materials[name] = new THREE.MeshLambertMaterial({ map: tex });
  }
  const flecks = (x, y, noise, v) => (v[(y >> 1) * 16 + (x >> 1)] - 0.5) * 19 + noise * 12;
  tile("grass", [111, 160, 62], flecks);
  tile("dirt", [133, 94, 59], flecks);
  tile("path", [189, 153, 88], (x, y, noise, v) =>
    flecks(x, y, noise, v) * 0.7 + (v[(y >> 1) * 16 + (x >> 1)] > 0.93 ? -15 : 0));
  tile("tilled", [100, 65, 43], (x, y, n) => [6, 0, -17, 11][x % 4] + n * 17);
  tile("planks", [180, 140, 83], (x, y, n, v) => {
    const line = y % 4, row = y >> 2, joint = (x + row * 5) % 16;
    if (line === 0 || joint === 0) return -33;
    return (line === 3 ? 10 : 0) + (v[y * 16 + (x >> 2)] - 0.5) * 17;
  });
  tile("shingle", [160, 115, 64], (x, y, n, v) => {
    const line = y % 8, joint = (x + (y >> 3) * 5) % 8;
    return line === 0 || joint === 0 ? -25 : (line === 1 ? 13 : 0) + (v[y * 16 + (x >> 2)] - 0.5) * 15;
  });
  tile("slate", [104, 111, 111], (x, y, n, v) =>
    y % 4 === 0 || (x + (y >> 2)*4) % 8 === 0 ? -19 : (v[y*16+(x>>2)]-0.5)*19);
  tile("bark", [111, 83, 49], (x, y, n, v) =>
    (v[x] - 0.55) * 39 + (v[(y >> 2) * 16 + x] - 0.5) * 20);
  tile("rings", [173, 136, 83], (x, y) => {
    const radius = Math.max(Math.abs(x - 7), Math.abs(y - 8));
    return radius === 7 || radius === 3 ? -34 : radius % 3 === 0 ? -13 : 5;
  });
  // A periodic Voronoi pattern gives adjoining cobbles different shapes and tones.
  const stones = [];
  for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) {
    stones.push([(x + 0.25 + random() * 0.5) * 16 / 3,
      (z + 0.25 + random() * 0.5) * 16 / 3, random() * 24 - 12]);
  }
  tile("cobble", [139, 143, 136], (x, y, noise) => {
    let first = Infinity, second = Infinity, tone = 0;
    for (const [sx, sy, tint] of stones) {
      const ax = Math.abs(x - sx), ay = Math.abs(y - sy);
      const distance = Math.min(ax, 16 - ax) ** 2 + Math.min(ay, 16 - ay) ** 2;
      if (distance < first) { second = first; first = distance; tone = tint; }
      else if (distance < second) second = distance;
    }
    const seam = second - first;
    return seam < 4 ? -39 : tone + (seam < 10 ? 11 : 0) + noise * 9;
  });
  tile("brick", [152, 92, 67], (x, y, n) =>
    y % 4 === 0 || (x + (y >> 2) * 4) % 8 === 0 ? 39 : n * 19);
  tile("leaves", [75, 132, 48], (x, y, n, v) =>
    (v[(y >> 1) * 16 + (x >> 1)] - 0.53) * 32 + (n < -0.22 ? -16 : n * 21));
  tile("hay", [207, 166, 66], (x, y, n, v) =>
    y % 8 === 1 ? -54 : y % 8 === 2 ? -32 : (v[x] - 0.5) * 30 + n * 11);
  tile("pumpkin", [207, 118, 48], (x, y, n) =>
    x % 5 === 0 ? -26 : x % 5 === 1 ? 10 : n*12);
  tile("water", [60, 143, 174], (x, y, n, v) =>
    v[y * 16 + (x >> 2)] > 0.82 ? 24 : n * 8);
  tile("pane", [103, 165, 176], (x, y) =>
    x === 0 || y === 0 ? -30 : (x + y) % 16 < 2 ? 27 : 0);

  for (const [name, color] of Object.entries({
    dark: 0x493b30, iron: 0x4c5351, cream: 0xf6e1ae, red: 0xb54b39,
    sage: 0x567448, bell: 0xf5bc48, gold: 0xffdf70, ember: 0xec8b36, cloud: 0xffffff
  })) {
    materials[name] = name === "cloud" ? new THREE.MeshBasicMaterial({ color })
      : new THREE.MeshLambertMaterial({ color });
  }
  function sprite(name, draw) {
    const pixels = new Uint8Array(16 * 16 * 4);
    const put = (x, y, rgb) => {
      if (x >= 0 && x < 16 && y >= 0 && y < 16) pixels.set([...rgb, 255], (y * 16 + x) * 4);
    };
    draw(put);
    const tex = new THREE.DataTexture(pixels, 16, 16);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true; tex.needsUpdate = true;
    materials[name] = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: 0.38 });
  }
  sprite("wheat", put => {
    for (const [x, height] of [[2, 10], [6, 14], [10, 12], [14, 9]]) {
      for (let y = 0; y <= height; y++) {
        put(x, y, y < height - 5 ? [129, 142, 50] : [242, 197, 82]);
        if (y >= height - 5 && y < height - 1) {
          put(x + (y % 2 ? 1 : -1), y, [220, 164, 62]);
          put(x, y + 1, [249, 215, 112]);
          put(x+1, y, [235, 184, 71]);
        }
      }
    }
  });
  for (const [name, petal] of [["poppy", [215, 55, 39]], ["cornflower", [85, 143, 217]]]) {
    sprite(name, put => {
      for (let y = 0; y < 10; y++) put(7, y, [62, 121, 46]);
      for (const [x, y] of [[5, 4], [6, 4], [6, 3], [8, 6], [9, 7]]) put(x, y, [85, 147, 50]);
      for (let y = 9; y < 13; y++) for (let x = 5; x < 10; x++) {
        if ((x === 5 || x === 9) && (y === 9 || y === 12)) continue;
        put(x, y, x === 7 && y === 10 ? [246, 184, 65] : petal);
      }
    });
  }
  return materials;
}

// One indexed mesh per material/shadow setting. Repeated blocks and roof
// courses are baked together instead of creating a scene node per block.
function villageGeometry(THREE, root) {
  const materials = villageMaterials(THREE), batches = new Map(), tileSize = 1.28;
  function face(mat, a, b, c, d, normal, cast = true, sprite = false) {
    const key = mat + (cast ? ":solid" : ":scenery");
    let batch = batches.get(key);
    if (!batch) {
      batch = { mat, cast, pos: [], norm: [], uv: [], idx: [] };
      batches.set(key, batch);
    }
    const start = batch.pos.length / 3;
    for (const p of [a, b, c, d]) {
      batch.pos.push(...p); batch.norm.push(...normal);
      if (!sprite) {
        const u = normal[0] ? p[2] : p[0], v = normal[1] ? -p[2] : p[1];
        batch.uv.push(u / tileSize, v / tileSize);
      }
    }
    if (sprite) batch.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    batch.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  function top(x, y, z, w, d, mat, cast = false) {
    const l = x - w / 2, r = x + w / 2, n = z - d / 2, s = z + d / 2;
    face(mat, [l,y,s], [r,y,s], [r,y,n], [l,y,n], [0,1,0], cast);
  }
  function box(x, y, z, w, h, d, mat, cap = mat, cast = true) {
    const l = x - w / 2, r = x + w / 2, n = z - d / 2, s = z + d / 2, t = y + h;
    top(x, t, z, w, d, cap, cast);
    face(mat, [l,y,n], [r,y,n], [r,y,s], [l,y,s], [0,-1,0], cast);
    face(mat, [l,y,s], [r,y,s], [r,t,s], [l,t,s], [0,0,1], cast);
    face(mat, [r,y,n], [l,y,n], [l,t,n], [r,t,n], [0,0,-1], cast);
    face(mat, [r,y,s], [r,y,n], [r,t,n], [r,t,s], [1,0,0], cast);
    face(mat, [l,y,n], [l,y,s], [l,t,s], [l,t,n], [-1,0,0], cast);
  }
  function plant(x, y, z, w, h, mat) {
    for (const sign of [-1, 1]) {
      const dx = w * 0.36, dz = sign * dx;
      face(mat, [x-dx,y,z-dz], [x+dx,y,z+dz], [x+dx,y+h,z+dz], [x-dx,y+h,z-dz],
        [-sign * Math.SQRT1_2,0,Math.SQRT1_2], false, true);
    }
  }
  function flush() {
    for (const { mat, cast, pos, norm, uv, idx } of batches.values()) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, materials[mat]);
      mesh.name = "Village · " + mat; mesh.castShadow = cast;
      mesh.receiveShadow = mat !== "cloud"; root.add(mesh);
    }
    batches.clear();
  }
  return { box, top, plant, flush };
}

export function createWorld({ THREE, scene }) {
  const map = new THREE.Group(); map.name = "Plains Village"; scene.add(map);
  scene.background = new THREE.Color(0xa9d6f8);
  scene.fog = new THREE.Fog(0xb7d9ec, 46, 112);
  const { box, top, plant, flush } = villageGeometry(THREE, map);
  const colliders = [], floorObjects = [], footprints = [];
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const invisible = new THREE.MeshBasicMaterial({ visible: false });
  function collider(x, y, z, w, h, d, name) {
    const node = new THREE.Mesh(unit, invisible);
    node.name = name; node.position.set(x, y + h / 2, z); node.scale.set(w, h, d);
    map.add(node); colliders.push(node);
    if (y < 1.92 && y + h > 0.32) {
      footprints.push({ x0: x - w/2, x1: x + w/2, z0: z - d/2, z1: z + d/2 });
    }
    return node;
  }
  // Combine overhead pieces that are always queried together. Their shared
  // broad-phase bounds let ground-level movement skip the whole roof at once.
  function roofCollider(parts, name) {
    const positions = [], indices = [], vertices = unit.attributes.position;
    for (const [x,y,z,w,h,d] of parts) {
      const start = positions.length/3;
      for (let i=0; i<vertices.count; i++) positions.push(
        x+vertices.getX(i)*w, y+(vertices.getY(i)+0.5)*h, z+vertices.getZ(i)*d);
      for (const index of unit.index.array) indices.push(start+index);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const node = new THREE.Mesh(geometry, invisible);
    node.name = name + " roof"; map.add(node); colliders.push(node);
  }
  function block(x, y, z, w, h, d, mat, name, cap = mat) {
    box(x, y, z, w, h, d, mat, cap);
    collider(x, y, z, w, h, d, name);
  }
  function groundTile(x, z) {
    const ax = Math.abs(x), az = Math.abs(z);
    const edge = Math.sin(x*3.1+z*1.7) + Math.cos(z*2.5-x*1.1);
    const street = ax < 2.45 + edge*0.32 || az < 2.45 + edge*0.32 || Math.max(ax, az) < 4.9 + edge*0.6;
    const ring = Math.abs(Math.max(ax, az) - 16.5) < 1.75+edge*0.24;
    if (street || ring) return "path";
    for (const house of HOUSES) {
      const [cos, sin] = FACINGS[house.turn], dx = x - house.x, dz = z - house.z;
      const u = cos*dx + sin*dz, v = -sin*dx + cos*dz;
      if (Math.abs(u - house.front) < 1.55 && v > 3 && v < 9) return "path";
      if (house.through && Math.abs(u - house.back) < 1.55 && v < -3 && v > -9) return "path";
    }
    return "grass";
  }
  function terrain() {
    floorObjects.push(collider(0, -0.6, 0, 2*EDGE+2, 0.6, 2*EDGE+2, "G55FLR_VillageGround"));
    // Adjacent strips share edges. There are no coplanar grass/path overlays.
    for (let z = -EDGE; z < EDGE; z++) {
      let begin = -EDGE, mat = groundTile(begin+0.5, z+0.5);
      for (let x = begin+1; x <= EDGE; x++) {
        const next = x < EDGE ? groundTile(x+0.5, z+0.5) : null;
        if (next === mat) continue;
        top((x+begin)/2, 0, z+0.5, x-begin, 1, mat);
        begin = x; mat = next;
      }
    }
    for (const sign of [-1, 1]) {
      top(0, -0.12, sign*72, 244, 100, "grass");
      top(sign*72, -0.12, 0, 100, EDGE*2, "grass");
    }
  }
  function landscape() {
    // The nearest terrace is the playable boundary, with a continuous sheer
    // inner face taller than a full jump. The hills and orchard beyond are scenery.
    for (let side = 0; side < 4; side++) {
      const [cx, cz] = FACINGS[side];
      for (let i = 0; i < 8; i++) {
        const along = -21 + i*6;
        const dist = 25, h = [3.6,4.1,4.6,3.7,3.4,4.25,4.7,4.05][(i+side*3)%8];
        const x = cx*dist - cz*along, z = cz*dist + cx*along;
        const w = 6, d = 6;
        box(x, -0.1, z, w, h-0.26, d, "dirt", "grass", false);
        box(x, h-0.36, z, w, 0.36, d, "grass", "grass", false);
        collider(x, -0.1, z, w, h+0.1, d, "Grass bank");
      }
      for (let i = 0; i < 5; i++) {
        const along = -34 + i*17 + ((i*3+side)%4), dist = 34 + ((i+side)%3)*3;
        const h = 4+((2*i+side)%4), x=cx*dist-cz*along, z=cz*dist+cx*along;
        box(x, -0.2, z, 15, h, 15, "dirt", "grass", false);
        box(x+1, h-0.2, z-1, 10, 1.5, 10, "dirt", "grass", false);
        tree(x+((side+i)%3)-1, h+1.3, z+((i*2)%3)-1, 0.75+((i+side)%3)*0.14);
        if ((i+side)%3 !== 0) tree(x-3.3, h+1.3, z+2.7, 0.68+((i+side)%2)*0.28);
        if ((i+side)%2 === 1) {
          box(x+cx*12,h-0.35,z+cz*12,22,3.1,20,"dirt","grass",false);
          box(x+cx*12+1,h+2.75,z+cz*12-2,15,1.8,13,"dirt","grass",false);
        }
      }
    }
    for (const [x,z,scale] of [[-23,-19,0.86],[-24,5,0.95],[-15,24,0.9],[24,15,0.94],[21,-25,0.95],[3,-25,0.87]]) {
      tree(x, 3.8, z, scale);
    }
    for (const [x,y,z,w] of [[-34,22,-48,14],[14,25,-60,20],[54,20,-24,13],
      [49,25,32,16],[-56,23,26,13],[-12,24,59,17],[-68,21,-25,10]]) {
      box(x, y, z, w, 0.75, 3.2, "cloud", "cloud", false);
      box(x+2, y, z+2.5, w*0.5, 0.75, 1.8, "cloud", "cloud", false);
    }
  }
  function tree(x, y, z, scale) {
    const crown = (ox, oy, oz, w, h, d) => box(x+ox*scale, y+oy*scale, z+oz*scale,
      w*scale, h*scale, d*scale, "leaves", "leaves", false);
    box(x, y, z, scale, 4.3*scale, scale, "bark", "rings", false);
    crown(0, 2.9, 0, 4.6, 1.8, 3.7); crown(-0.3, 3.3, 0.25, 3.4, 2, 4.4);
    crown(0.2, 4.6, -0.1, 3.3, 1.5, 3.2); crown(0.35, 5.9, -0.1, 1.7, 0.7, 1.9);
  }
  function house(def) {
    const [cos, sin] = FACINGS[def.turn];
    const width = 8, depth = 7, wall = 0.38;
    const height = { Smithy: 3.8, Baker: 3.45, Granary: 4.75, Cottage: 3.55 }[def.name];
    function place(fn, x, y, z, w, h, d, ...extra) {
      return fn(def.x + cos*x - sin*z, y, def.z + sin*x + cos*z,
        cos ? w : d, h, cos ? d : w, ...extra);
    }
    const part = (x, y, z, w, h, d, mat, cap = mat) => place(box, x,y,z,w,h,d, mat,cap);
    const hull = (x, y, z, w, h, d, name) => place(collider, x,y,z,w,h,d, def.name + " " + name);
    const solid = (x, y, z, w, h, d, mat, name) => place(block, x,y,z,w,h,d, mat,def.name + " " + name);

    if (def.through) part(0, 0.005, 0, width-0.15, 0.035, depth-0.15, "planks");
    else hull(0, 0, 0, width, height, depth, "walls");

    // Openings are cut from both the facade and its collider. The high windows
    // of the two enterable houses are open, with a real sill and lintel.
    function facade(side, sign, holes) {
      const length = side ? depth : width, fixed = sign * ((side ? width : depth) - wall) / 2;
      function segment(a, b, low, high) {
        if (b <= a || high <= low) return;
        const mid = (a+b)/2, args = [side ? fixed : mid, low, side ? mid : fixed,
          side ? wall : b-a, high-low, side ? b-a : wall];
        if (def.through) hull(...args, "wall");
        for (const [floor, ceil, mat] of [[low, Math.min(high,0.88), "cobble"],
          [Math.max(low,0.88), high, "planks"]]) {
          if (ceil > floor) part(args[0],floor,args[2],args[3],ceil-floor,args[5],mat);
        }
      }
      let cursor = -length/2;
      for (const [mid, span, low, high, kind] of holes) {
        const left = mid-span/2, right = mid+span/2;
        segment(cursor,left,0,height); segment(left,right,0,low); segment(left,right,high,height);
        const out = fixed + sign * (wall/2 + 0.035);
        const frame = (along, y, span, h, thickness, mat) =>
          part(side ? out : along, y, side ? along : out, side ? thickness : span, h, side ? span : thickness, mat);
        frame(mid, high-0.02, span+0.36, 0.17, 0.16, "bark");
        for (const edge of [left,right]) frame(edge, low, 0.12, high-low, 0.14, "bark");
        if (kind === "window") {
          frame(mid, low-0.14, span+0.34, 0.16, 0.28, "planks");
          if (!def.through) {
            frame(mid, low, span, high-low, 0.045, "pane");
            frame(mid, low, 0.13, high-low, 0.15, "planks");
            frame(mid, (high+low)/2, span, 0.12, 0.15, "planks");
          }
        } else if (!def.through) {
          frame(mid, 0, span, high, 0.08, "bark");
          frame(mid, 0.3, span*0.77, 0.67, 0.14, "planks");
          frame(mid, 1.35, span*0.65, 0.53, 0.14, "planks");
          frame(mid+span*0.29, 1.04, 0.16, 0.16, 0.23, "iron");
        }
        cursor = right;
      }
      segment(cursor, length/2, 0, height);
    }
    const door = c => [c, def.through ? 2.45 : 1.05, 0, 2.72, "door"];
    const windowAt = c => [c, 1.7, 1.26, 2.53, "window"];
    facade(false, 1, [door(def.front), windowAt(def.front < 0 ? 2.15 : -2.15)].sort((a,b) => a[0]-b[0]));
    facade(false, -1, def.through ? [door(def.back)] : [windowAt(0)]);
    facade(true, -1, [windowAt(0)]);
    facade(true, 1, [windowAt(0)]);
    for (const x of [-1,1]) for (const z of [-1,1]) {
      part(x*(width/2-0.12),0,z*(depth/2-0.12),0.48,height,0.48,"bark","rings");
    }
    for (const z of [-1, 1]) part(0,height-0.32,z*(depth/2-0.09),width+0.2,0.32,0.4,"bark");
    for (const x of [-1, 1]) part(x*(width/2-0.09),height-0.32,0,0.4,0.32,depth+0.2,"bark");
    part(0,height-0.05,0,width,0.12,depth,"planks");

    // The roof is a stair-stepped gable. Collision follows each accessible
    // exterior step. Empty space above the flat interior ceiling is sealed.
    const eave = 4.6, run = 0.8, rise = 0.44, roofParts = [];
    const roofPiece = (x,y,z,w,h,d) => place((...bounds) => roofParts.push(bounds), x,y,z,w,h,d);
    for (let i=0; i<5; i++) {
      const half = eave - i*run, y = height + i*rise;
      for (const sign of [-1,1]) {
        const stoneEaves = def.name === "Smithy" && (i === 0 || i === 4);
        part(sign*(half-run/2),y,0,run,rise,depth+1.15,
          stoneEaves ? "slate" : "planks", def.name === "Smithy" ? "slate" : "shingle");
        roofPiece(sign*(half-run/2),y,0,run,rise,depth+1.15);
      }
      for (const sign of [-1,1]) {
        part(0,y,sign*(depth/2-0.12),(half-run)*2,rise,0.25,"planks");
        part(0,y,sign*(depth/2+0.02),0.32,rise,0.12,"bark");
      }
    }
    part(0,height+5*rise,0,2*(eave-5*run),0.35,depth+1.12,"bark","shingle");
    roofPiece(0,height-0.05,0,width,0.12,depth);
    // Attic gable ends stop shots coming in through the ends of the roof.
    for (let i=0; i<5; i++) {
      const span = 2*(eave-(i+1)*run);
      for (const sign of [-1,1]) roofPiece(0,height+i*rise,sign*(depth/2-0.12),span,rise,0.25);
    }
    roofPiece(0,height+5*rise,0,2*(eave-5*run),0.35,depth+1.12);
    roofCollider(roofParts, def.name);

    if (def.name === "Smithy") {
      part(2.75,0, -1.7,1.63,1.25,1.55,"cobble");
      hull(2.75,0,-1.7,1.63,1.25,1.55,"hearth");
      part(2.75,0.48,-0.91,0.98,0.5,0.055,"dark");
      part(2.75,0.51,-0.866,0.71,0.12,0.035,"ember");
      solid(2.8,1.25,-1.85,1.12,5.2,1.05,"cobble","chimney");
      part(2.8,6.43,-1.85,1.35,0.28,1.3,"cobble");
      part(2.8,6.72,-1.85,0.61,0.025,0.55,"dark");
      // A single anvil sits beside the open entrance.
      solid(2.48,0,4.48,0.92,0.56,0.84,"bark","anvil base");
      part(2.48,0.56,4.48,0.8,0.17,0.63,"iron");
      part(2.48,0.73,4.48,0.47,0.23,0.48,"iron");
      part(2.48,0.96,4.48,1.05,0.23,0.51,"iron");
      hull(2.48,0.56,4.48,0.83,0.61,0.51,"anvil");
      // A projecting iron sign marks the street entrance.
      part(-2.78,2.64,3.86,0.2,0.17,0.9,"bark");
      part(-2.78,2.02,4.2,0.12,0.59,0.1,"iron");
      part(-2.78,2.01,4.2,0.74,0.24,0.15,"iron");
    }
    if (def.name === "Baker") {
      for (let i=0; i<5; i++) {
        const x=2.12+(i-2)*0.54, mat=i%2 ? "cream" : "red";
        part(x,2.72,4.22,0.54,0.18,1.52,mat);
        part(x,2.45,4.94,0.54,0.29,0.12,mat);
      }
      hull(2.12,2.45,4.9,2.7,0.44,0.18,"awning edge");
      hull(2.12,2.72,4.22,2.7,0.18,1.52,"awning");
      solid(2.12,0,4.04,2.32,0.91,0.83,"planks","stall counter");
      for (const u of [1.5,2.15,2.78]) part(u,0.91,4.07,0.47,0.2,0.42,"hay");
      solid(-1.65,height+1,-1.8,0.92,2.55,0.92,"brick","chimney");
      part(-1.65,height+3.5,-1.8,1.1,0.22,1.1,"brick");
    }
    if (def.name === "Granary") {
      // Both stair flights rise from ground level. Each riser is below the
      // player's horizontal wall-ray height, so touch movement works uphill.
      const galleryX = 5.05, platformHeight = 1.4, halfLength = 1.9, tread = 0.6;
      solid(galleryX,0,0,2.15,platformHeight,halfLength*2,"planks","loading gallery");
      for (const sign of [-1,1]) for (let i=0; i<5; i++) {
        const z = sign*(halfLength+(i+0.5)*tread), h = platformHeight*(5-i)/6;
        solid(galleryX,0,z,2.15,h,tread,"planks","gallery step");
      }
      solid(galleryX+0.96,platformHeight,0,0.24,0.85,1.9,"bark","gallery rail");
      part(galleryX+0.96,platformHeight+0.85,0,0.34,0.12,2.1,"planks");
      solid(-2.73,0,1.64,1.36,1.2,1.24,"hay","grain bale");
      // A wheat banner makes the granary identifiable from the back lane.
      for (const sign of [-1,1]) {
        part(-2.55,2.03,sign*3.56,0.85,1.76,0.085,"sage");
        part(-2.55,3.79,sign*3.56,1.04,0.1,0.15,"bark");
        part(-2.55,2.35,sign*3.62,0.1,1.1,0.035,"bell");
        for (let i=0; i<3; i++) part(-2.55+(i%2 ? 0.13 : -0.13),2.65+i*0.21,sign*3.62,0.22,0.15,0.036,"gold");
      }
    }
    if (def.name === "Cottage") {
      part(-2.15,0.94,3.76,1.98,0.34,0.53,"planks","dirt");
      for (const offset of [-0.65,0,0.63]) {
        const x=-2.15+offset, z=3.84;
        plant(def.x+cos*x-sin*z,1.27,def.z+sin*x+cos*z,0.5,0.57,offset===0 ? "cornflower" : "poppy");
      }
    }
  }

  function well() {
    block(0,0,0,3.02,0.79,3.02,"cobble","Well basin");
    top(0,0.802,0,2.56,2.56,"water");
    for (const s of [-1,1]) {
      block(0,0.79,s*1.37,3.02,0.35,0.28,"cobble","Well rim");
      block(s*1.37,0.79,0,0.28,0.35,2.46,"cobble","Well rim");
    }
    for (const x of [-1.27,1.27]) for (const z of [-1.27,1.27]) {
      block(x,1.14,z,0.29,2.2,0.29,"bark","Well post");
    }
    block(0,3.2,0,3.3,0.26,0.36,"bark","Well crossbeam");
    for (const s of [-1,1]) block(0,3.21,s*1.27,3.4,0.28,0.35,"bark","Well lintel");
    for (let i=0; i<3; i++) block(0,3.46+i*0.27,0,4.02-i*1.12,0.27,3.8,"cobble","Well canopy");
    box(0,2.64,0,0.12,0.57,0.12,"iron");
    box(0,2.34,0,0.42,0.31,0.42,"bell");
    box(0,2.19,0,0.56,0.16,0.56,"gold");
    box(0,2.11,0,0.14,0.09,0.14,"iron");
  }
  function field(x, z, w, d) {
    box(x,0.006,z,w,0.13,d,"bark","tilled");
    collider(x,0,z,w,0.15,d,"Field bed");
    for (const s of [-1,1]) {
      box(x,0.13,z+s*(d/2-0.1),w,0.1,0.2,"bark","planks");
      box(x+s*(w/2-0.1),0.13,z,0.2,0.1,d-0.4,"bark","planks");
    }
    top(x,0.142,z,0.46,d-0.4,"water");
    for (let ix=-w/2+0.62; ix<=w/2-0.47; ix+=0.6) {
      if (Math.abs(ix)<0.48) continue;
      for (let iz=-d/2+0.55; iz<=d/2-0.4; iz+=0.62) {
        const variation = Math.sin(ix*83 + iz*13);
        plant(x+ix+variation*0.055,0.14,z+iz,0.65,0.8+variation*0.13,"wheat");
      }
    }
  }
  function yardDetails() {
    field(-13.9,13.65,5.5,3.4);
    field(13.95,-14.3,5.3,3.5);
    field(-5.5,-14.25,3.4,2.6);
    function hay(x,z) {
      block(x,0,z,2.8,1.12,1.4,"hay","Hay bales");
      block(x-0.56,1.12,z,1.42,1.03,1.32,"hay","Hay bale");
    }
    hay(-1.15,13.95); hay(14.4,1.05);
    for (const [x,z,size] of [[-12.1,11.44,0.64],[-12.9,11.62,0.52],[12.2,-16.5,0.7],[13.04,-16.5,0.58]]) {
      block(x,0,z,size,size,size,"pumpkin","Pumpkin");
      box(x, size, z, size*0.2, 0.16, size*0.2,"bark");
    }
    // A partial farm fence stays to one side of the field. Both ends are open.
    for (const [x,z] of [[-14.3,15.7],[14,-16.5]]) {
      for (const dx of [-1.62,0,1.62]) block(x+dx,0,z,0.23,1.05,0.23,"bark","Field fence post","rings");
      for (const y of [0.35,0.73]) block(x,y,z,3.45,0.15,0.12,"planks","Field fence rail");
    }
    for (const [x,z] of [[-14.1,-0.85],[1.3,-14.18]]) {
      block(x,0,z,2.78,1.45,1.36,"bark","Stacked timber","rings");
      block(x+0.36,1.45,z,1.75,0.65,1.05,"bark","Stacked timber","rings");
      for (const offset of [-0.93,0.93]) box(x+offset,0.02,z,0.17,1.45,1.39,"iron");
    }
    for (const [x,z] of [[-18,-9],[-3.5,7.1],[5.4,13.4],[8.5,-18.7],[-17.7,8.2],[17.9,10.7]]) {
      for (let i=0; i<6; i++) plant(x+(i%3)*0.39,0,z+Math.floor(i/3)*0.37,
        0.53,0.57,i%3 ? "poppy" : "cornflower");
    }
  }
  terrain(); landscape(); HOUSES.forEach(house); well(); yardDetails();
  flush(); map.updateMatrixWorld(true);
  const spawn = new THREE.Vector3(...WORLD_SETTINGS.spawn);
  const world = {
    map, colliders, floorObjects, spawn, lighting: WORLD_SETTINGS.lighting,
    navigation: villageNavigation(footprints), isLoaded: true,
    resetPlayer(player) { player.reset({ position: spawn.clone(), yaw: WORLD_SETTINGS.spawnYaw }); }
  };
  world.ready = Promise.resolve(world);
  return world;
}

// The engine uses this grid specifically to choose multiplayer respawns.
// Keep the connected pool on the back lanes, leaving the well and interiors
// playable without ever respawning somebody in the middle of the square.
function villageNavigation(blocks) {
  const width = 44, cellSize = 1, origin = -EDGE, walkable = new Uint8Array(width*width);
  for (let z=0; z<width; z++) for (let x=0; x<width; x++) {
    const px=origin+x+0.5, pz=origin+z+0.5, ring=Math.max(Math.abs(px),Math.abs(pz));
    if (ring < 15.5 || ring > 20.5) continue;
    const clear = blocks.every(b => px < b.x0-0.62 || px > b.x1+0.62 || pz < b.z0-0.62 || pz > b.z1+0.62);
    if (clear) walkable[z*width+x]=1;
  }
  function hasLineOfSight(a, b, margin=0.12) {
    const dx=b.x-a.x, dz=b.z-a.z;
    if (Math.max(Math.abs(b.x),Math.abs(b.z))>=EDGE-margin) return false;
    for (const wall of blocks) {
      const left=wall.x0-margin, right=wall.x1+margin, north=wall.z0-margin, south=wall.z1+margin;
      // Slab intersection in the horizontal plane, including axis-aligned paths.
      let near=0, far=1;
      if (dx===0) {
        if (a.x<=left || a.x>=right) continue;
      } else {
        const t0=(left-a.x)/dx, t1=(right-a.x)/dx;
        near=Math.max(near,Math.min(t0,t1)); far=Math.min(far,Math.max(t0,t1));
        if (near>=far) continue;
      }
      if (dz===0) {
        if (a.z<=north || a.z>=south) continue;
      } else {
        const t0=(north-a.z)/dz, t1=(south-a.z)/dz;
        near=Math.max(near,Math.min(t0,t1)); far=Math.min(far,Math.max(t0,t1));
      }
      if (near<far) return false;
    }
    return true;
  }
  return { grid: { width, cellSize, origin, walkable }, hasLineOfSight };
}
