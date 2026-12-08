const MAX_HOLES = 80;
const LIFETIME = 18;
const FADE_TIME = 3;
const PROJECTION_DEPTH = 0.35;

function createBulletHoleTexture(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradient.addColorStop(0, "rgba(0,0,0,0.95)");
  gradient.addColorStop(0.28, "rgba(20,20,20,0.85)");
  gradient.addColorStop(0.52, "rgba(35,35,35,0.38)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  for (let i = 0; i < 18; i++) {
    const angle = i / 18 * Math.PI * 2, radius = 15 + Math.random() * 12;
    const x = 32 + Math.cos(angle) * radius, y = 32 + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const angle = Math.random() * Math.PI * 2, length = 10 + Math.random() * 12;
    ctx.beginPath();
    ctx.moveTo(32, 32);
    ctx.lineTo(32 + Math.cos(angle) * length, 32 + Math.sin(angle) * length);
    ctx.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

export function createBulletHoles({ THREE, scene }) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  // One RGBA color per instance lets each hole fade within a single draw call.
  const colors = new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOLES * 4).fill(1), 4);
  geometry.setAttribute("color", colors.setUsage(THREE.DynamicDrawUsage));
  const texture = createBulletHoleTexture(THREE);
  const material = new THREE.MeshBasicMaterial({
    map: texture, vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4
  });
  const holes = new THREE.InstancedMesh(geometry, material, MAX_HOLES);
  holes.name = "Bullet holes";
  holes.renderOrder = 1; // Draw over transparent map paint and signs.
  holes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  holes.frustumCulled = false;
  holes.count = 0;
  holes.visible = false;
  scene.add(holes);

  const life = new Float32Array(MAX_HOLES);
  let next = 0, map = null;
  const surfaces = [], hits = [];
  const probe = new THREE.Mesh(geometry, material), raycaster = new THREE.Raycaster();
  const contact = new THREE.Vector3(), normal = new THREE.Vector3(), forward = new THREE.Vector3(0, 0, 1);
  const normalMatrix = new THREE.Matrix3(), transform = new THREE.Object3D();
  const sample = new THREE.Color(), faceTint = new THREE.Color();

  function setMap(root) {
    if (root === map) return;
    clear();
    map = root;
    surfaces.length = hits.length = 0;
    probe.geometry = geometry;
    probe.material = material;
    // Cache bounds per visible map instance. A shot only tests triangles near its contact.
    root?.traverseVisible(mesh => {
      if (!mesh.isMesh || ![].concat(mesh.material).some(m => m?.visible)) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const count = mesh.isInstancedMesh ? mesh.count : 1;
      for (let i = 0; i < count; i++) {
        let matrix = mesh.matrixWorld;
        if (mesh.isInstancedMesh) {
          matrix = new THREE.Matrix4();
          mesh.getMatrixAt(i, matrix);
          matrix.premultiply(mesh.matrixWorld);
        }
        const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(matrix).expandByScalar(PROJECTION_DEPTH);
        surfaces.push({ mesh, matrix, bounds, index: i });
      }
    });
  }

  // Read the visible face's tint without accessing texture pixels or casting another ray.
  function surfaceColor({ mesh, index }, face) {
    const material = Array.isArray(mesh.material) ? mesh.material[face.materialIndex] : mesh.material;
    const color = material.color?.clone() ?? new THREE.Color();
    const vertices = mesh.geometry.attributes.color;
    if (material.vertexColors && vertices) {
      faceTint.fromBufferAttribute(vertices, face.a);
      faceTint.add(sample.fromBufferAttribute(vertices, face.b));
      faceTint.add(sample.fromBufferAttribute(vertices, face.c));
      color.multiply(faceTint.multiplyScalar(1 / 3));
    }
    if (mesh.instanceColor) color.multiply(sample.fromBufferAttribute(mesh.instanceColor, index));
    return color;
  }

  function spawn(impact) {
    contact.fromArray(impact.point);
    normal.fromArray(impact.normal);
    raycaster.ray.origin.copy(contact).addScaledVector(normal, PROJECTION_DEPTH);
    raycaster.ray.direction.copy(normal).negate();
    raycaster.far = PROJECTION_DEPTH * 2;
    let closest = null, hitSurface;
    for (const surface of surfaces) {
      const { mesh, matrix, bounds } = surface;
      if (!bounds.containsPoint(contact)) continue;
      probe.geometry = mesh.geometry;
      probe.material = mesh.material;
      probe.matrixWorld.copy(matrix);
      hits.length = 0;
      probe.raycast(raycaster, hits);
      for (const hit of hits) {
        if (closest && hit.distance >= closest.distance) continue;
        if (Array.isArray(mesh.material) && !mesh.material[hit.face.materialIndex].visible) continue;
        closest = hit;
        hitSurface = surface;
        raycaster.far = hit.distance;
      }
    }
    if (!closest) return;

    normal.copy(closest.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(hitSurface.matrix));
    if (normal.dot(raycaster.ray.direction) > 0) normal.negate();
    transform.position.copy(closest.point).addScaledVector(normal, 0.006);
    transform.quaternion.setFromUnitVectors(forward, normal);
    transform.rotateZ(Math.random() * Math.PI * 2);
    transform.scale.setScalar(0.16 + Math.random() * 0.08);
    transform.updateMatrix();
    holes.setMatrixAt(next, transform.matrix);
    holes.count = Math.max(holes.count, next + 1);
    holes.visible = true;
    holes.instanceMatrix.needsUpdate = true;
    colors.setW(next, 1);
    colors.needsUpdate = true;
    life[next] = LIFETIME;
    next = (next + 1) % MAX_HOLES;

    // Particles use the same contact, without the decal's anti-flicker offset.
    return { type: "surface", point: closest.point.toArray(), normal: normal.toArray(), color: surfaceColor(hitSurface, closest.face) };
  }

  function update(delta) {
    if (!holes.visible || !Number.isFinite(delta) || delta <= 0) return;
    let alive = false, fading = false;
    for (let i = 0; i < holes.count; i++) {
      if (life[i] <= 0) continue;
      life[i] = Math.max(0, life[i] - delta);
      if (life[i] > 0) alive = true;
      if (life[i] < FADE_TIME) {
        colors.setW(i, life[i] / FADE_TIME);
        fading = true;
      }
    }
    if (fading) colors.needsUpdate = true;
    if (!alive) clear();
  }

  function clear() {
    holes.visible = false;
    holes.count = 0;
    next = 0;
  }

  function dispose() {
    setMap(null);
    holes.removeFromParent();
    holes.dispose();
    geometry.dispose();
    material.dispose();
    texture.dispose();
  }
  return { setMap, spawn, update, clear, dispose };
}
