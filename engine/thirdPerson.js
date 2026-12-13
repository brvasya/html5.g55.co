import { HITSCAN_RANGE } from "./rules.js";

// The player controller owns the eye camera and reads its position back for
// movement and hitboxes. Only this second camera moves behind the character.
export function createThirdPersonCamera({ THREE, eye, colliders, playerHeight }) {
  const scale = playerHeight / 1.75;
  const view = new THREE.PerspectiveCamera(65, eye.aspect, eye.near, eye.far);
  const offset = new THREE.Vector3(.78, .22, 2.1).multiplyScalar(scale);
  const length = offset.length();
  const direction = new THREE.Vector3(), origin = new THREE.Vector3();
  const ray = new THREE.Raycaster(), hits = [];
  const probes = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];
  let distance = length, closeUp = false;

  function update({ p, yaw, pitch }, delta) {
    if (view.aspect !== eye.aspect) {
      view.aspect = eye.aspect;
      view.updateProjectionMatrix();
    }
    view.position.fromArray(p);
    view.rotation.set(pitch, yaw, 0, "YXZ");
    direction.copy(offset).applyQuaternion(view.quaternion).normalize();
    // Sweep the center and corners of the near plane. A single center ray
    // can let the camera look through the side of a door frame or a ceiling.
    const pad = Math.max(.065 * scale, view.near * view.aspect);
    let limit = length;
    for (const [x, y] of probes) {
      origin.set(x * pad, y * pad, 0).applyQuaternion(view.quaternion).add(view.position);
      ray.set(origin, direction);
      ray.far = limit + pad;
      hits.length = 0;
      ray.intersectObjects(colliders, false, hits);
      if (hits.length) limit = Math.max(0, hits[0].distance - pad);
    }
    // Pull in immediately, ease back out. In very tight spaces use the
    // unobstructed eye view until the camera can clear the character again.
    distance = Math.min(limit, distance + (length - distance) * (1 - Math.exp(-12 * delta)));
    // Separate entry and exit thresholds avoid flicker along uneven walls.
    closeUp = distance < (closeUp ? .98 : .8) * scale;
    if (closeUp) return eye;
    view.position.addScaledVector(direction, distance);
    return view;
  }

  return { update, reset() { distance = length; closeUp = false; } };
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
