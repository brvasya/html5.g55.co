import { HITSCAN_RANGE } from "./rules.js";

// The controller supplies a stance-adjusted pivot. Camera collision only
// changes the shoulder offset and never moves the player.
export function createThirdPersonCamera({ THREE, camera, colliders, playerHeight }) {
  const scale = playerHeight / 1.75;
  const offset = new THREE.Vector3(.78, .22, 2.1).multiplyScalar(scale);
  const length = offset.length();
  const direction = new THREE.Vector3(), origin = new THREE.Vector3();
  const ray = new THREE.Raycaster(), hits = [];
  const probes = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];
  let distance = length;

  function update({ p, yaw, pitch }, delta) {
    camera.position.fromArray(p);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    direction.copy(offset).applyQuaternion(camera.quaternion).normalize();
    // Sweep the center and corners of the near plane. A single center ray
    // can let the camera look through the side of a door frame or a ceiling.
    const pad = Math.max(.065 * scale, camera.near * camera.aspect);
    let limit = length;
    for (const [x, y] of probes) {
      origin.set(x * pad, y * pad, 0).applyQuaternion(camera.quaternion).add(camera.position);
      ray.set(origin, direction);
      ray.far = limit + pad;
      hits.length = 0;
      ray.intersectObjects(colliders, false, hits);
      if (hits.length) limit = Math.max(0, hits[0].distance - pad);
    }
    // Pull in immediately, ease back out.
    distance = Math.min(limit, distance + (length - distance) * (1 - Math.exp(-12 * delta)));
    camera.position.addScaledVector(direction, distance);
    return camera;
  }

  return { update, reset() { distance = length; } };
}

// Find the point under the reticle using the same surfaces and poses as
// the match. The regular simulation still starts at the player's eyes, so
// cover between the player and this point continues to block the shot.
export function viewDirection(shooter, { viewOrigin, direction }, players, { wallDistance, hitboxes }) {
  const wall = Math.min(HITSCAN_RANGE, wallDistance(viewOrigin, direction, HITSCAN_RANGE));
  const hit = hitboxes.trace(viewOrigin, direction, players, shooter.id, wall);
  const depth = hit?.distance ?? wall;
  const toTarget = direction.map((n, i) => viewOrigin[i] + n * depth - shooter.p[i]);
  // An obstruction between the lens and the player must never turn aim backwards.
  if (toTarget.reduce((sum, n, i) => sum + n * direction[i], 0) <= 0) return direction;
  const length = Math.hypot(...toTarget);
  return toTarget.map(n => n / length);
}
