import { playerEyeHeight } from "./playerStance.js";

export function createPlayer({ THREE, config, colliders, lockTarget }) {
  const MOVE_TUNING = {
    maxGroundSpeed: config.playerSpeed,
    maxWalkSpeed: config.walkSpeed,
    groundAcceleration: config.groundAcceleration * 1.12,
    airAcceleration: config.airAcceleration * 0.72,
    friction: config.friction * 1.18,
    stopSpeed: config.stopSpeed,
    counterStrafeBoost: 1.45,
    stepRunInterval: 0.34,
    stepWalkInterval: 0.5,
    stepHeight: 0.48,
    groundSnapDistance: 0.28,
    groundRayLength: 4,
    playerRadius: 0.38
  };

  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    walking: false,
    jumpQueued: false
  };

  const touchInput = {
    moveX: 0,
    moveY: 0
  };

  const inputState = {
    mouseDown: false,
    walking: false,
    grounded: true,
    crouched: false,
    footstep: false,
    jumped: false,
    speed01: 0
  };

  const position = new THREE.Vector3(0, config.playerHeight, 0);
  const velocity = new THREE.Vector3();
  const wishDirection = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const side = new THREE.Vector3();
  const oldPosition = new THREE.Vector3();

  const groundRaycaster = new THREE.Raycaster();
  const groundRayOrigin = new THREE.Vector3();
  const groundRayDirection = new THREE.Vector3(0, -1, 0);

  const ceilingRaycaster = new THREE.Raycaster();
  const ceilingRayOrigin = new THREE.Vector3();
  const ceilingRayDirection = new THREE.Vector3(0, 1, 0);

  const wallDirection = new THREE.Vector3();
  const wallNormal = new THREE.Vector3();
  const initialVelocity = new THREE.Vector3();

  let yaw = 0;
  let pitch = 0;
  let verticalVelocity = 0;
  let canJump = true;
  let stepPhase = null;
  let standingY = config.playerHeight;
  let groundY = null;
  let crouchWanted = false, crouch = 0;
  const headClearance = .19 * config.playerHeight / 1.75;
  const crouchMotion = { crouch: 0 };
  const eyeHeight = () => { crouchMotion.crouch = crouch; return playerEyeHeight(crouchMotion, config); };
  const r = MOVE_TUNING.playerRadius, diagonal = r / Math.sqrt(2);
  const headSamples = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r],
    [diagonal, diagonal], [-diagonal, diagonal], [diagonal, -diagonal], [-diagonal, -diagonal]];
  const colliderCache = new WeakMap();
  const sweepWalls = createWallSweep(THREE, colliders, colliderData, r);

  function isMouseCaptured() {
    return document.pointerLockElement === lockTarget;
  }

  function onKeyDown(event) {
    switch (event.code) {
      case "KeyW": keys.forward = true; break;
      case "KeyS": keys.backward = true; break;
      case "KeyA": keys.left = true; break;
      case "KeyD": keys.right = true; break;
      case "ShiftLeft":
      case "ShiftRight": keys.walking = true; break;
      case "KeyC":
        event.preventDefault();
        if (!event.repeat) toggleCrouch();
        break;
      case "Space":
        event.preventDefault();
        if (!event.repeat) queueJump();
        break;
    }
  }

  function onKeyUp(event) {
    switch (event.code) {
      case "KeyW": keys.forward = false; break;
      case "KeyS": keys.backward = false; break;
      case "KeyA": keys.left = false; break;
      case "KeyD": keys.right = false; break;
      case "ShiftLeft":
      case "ShiftRight": keys.walking = false; break;
    }
  }

  function onMouseDown(event) {
    if (event.button === 0 && isMouseCaptured()) inputState.mouseDown = true;
  }

  function onMouseUp(event) {
    if (event.button === 0) {
      inputState.mouseDown = false;
    }
  }

  function onMouseMove(event, sensitivityMultiplier = 1) {
    if (isMouseCaptured()) {
      rotateView(event.movementX, event.movementY, config.mouseSensitivity * sensitivityMultiplier);
    }
  }

  function rotateView(deltaX, deltaY, sensitivity) {
    yaw -= deltaX * sensitivity;
    pitch -= deltaY * sensitivity;
    pitch = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, pitch));
  }

  function addLookDelta(deltaX, deltaY, sensitivityMultiplier = 1) {
    rotateView(deltaX, deltaY, config.touchSensitivity * sensitivityMultiplier);
  }

  function setFiring(active) {
    inputState.mouseDown = Boolean(active);
  }

  function setTouchMove(x = 0, y = 0) {
    touchInput.moveX = THREE.MathUtils.clamp(x, -1, 1);
    touchInput.moveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  function queueJump() {
    keys.jumpQueued = true;
  }

  function toggleCrouch() {
    if (!inputState.grounded || keys.jumpQueued) return;
    crouchWanted = !crouchWanted;
  }

  function updateStance(delta) {
    const step = delta / (config.crouchTransitionSeconds ?? .16);
    let next = crouchWanted ? Math.min(1, crouch + step) : Math.max(0, crouch - step);
    if (next < crouch) {
      const feet = standingY - config.playerHeight;
      const nextHeight = playerEyeHeight({ crouch: next }, config);
      const ceiling = ceilingY(feet + .05, feet + nextHeight + headClearance);
      if (ceiling !== null) {
        const range = config.playerHeight - playerEyeHeight({ crouch: 1 }, config);
        const minimum = (config.playerHeight - (ceiling - feet - headClearance - .005)) / range;
        next = Math.min(crouch, Math.max(next, minimum));
      }
    }
    crouch = next;
    inputState.crouched = crouch > .001;
  }

  function clearMovement() {
    keys.forward = false;
    keys.backward = false;
    keys.left = false;
    keys.right = false;
    keys.walking = false;
    keys.jumpQueued = false;
    touchInput.moveX = 0;
    touchInput.moveY = 0;
    inputState.mouseDown = false;
  }

  function reset({ position: spawn, yaw: nextYaw = 0 } = {}) {
    yaw = nextYaw;
    pitch = 0;
    verticalVelocity = 0;
    canJump = true;
    stepPhase = null;
    groundY = null;
    crouchWanted = false; crouch = 0;

    if (spawn) position.copy(spawn);

    standingY = position.y;
    velocity.set(0, 0, 0);
    clearMovement();

    inputState.footstep = false;
    inputState.jumped = false;
    inputState.walking = false;
    inputState.grounded = true;
    inputState.crouched = false;
    inputState.speed01 = 0;
  }

  function update(delta, isPlaying) {
    inputState.footstep = false;
    inputState.jumped = false;

    if (isPlaying) {
      // A crouched jump press only stands up; consume it before the stance
      // transition can finish so that this press never also triggers a jump.
      if (keys.jumpQueued && (crouchWanted || crouch > 0)) {
        crouchWanted = false;
        keys.jumpQueued = false;
      }
      updateStance(delta);
    }
    groundY = getGroundY();

    if (groundY !== null && !isPlaying) {
      standingY = groundY + config.playerHeight;
      position.y = standingY - config.playerHeight + eyeHeight();
    }

    if (!isPlaying) return;

    const hasGround = groundY !== null;
    const groundStandingY = hasGround ? groundY + config.playerHeight : standingY;
    const grounded = hasGround && standingY <= groundStandingY + MOVE_TUNING.groundSnapDistance && verticalVelocity <= 0;

    if (grounded) {
      standingY = groundStandingY;
      verticalVelocity = 0;
      canJump = true;
    } else {
      canJump = false;
    }

    if (keys.jumpQueued) {
      if (grounded && canJump) {
        verticalVelocity = config.jumpPower;
        canJump = false;
        inputState.jumped = true;
      }

      keys.jumpQueued = false;
    }

    forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));

    side.set(forward.z, 0, -forward.x);
    wishDirection.set(0, 0, 0);

    const moveForward = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0) - touchInput.moveY;
    const moveRight = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + touchInput.moveX;

    if (moveForward !== 0) wishDirection.addScaledVector(forward, moveForward);
    if (moveRight !== 0) wishDirection.addScaledVector(side, -moveRight);

    const inputStrength = Math.min(1, wishDirection.length());
    const hasInput = inputStrength > 0;
    if (hasInput) wishDirection.normalize();

    const stanceSpeed = MOVE_TUNING.maxGroundSpeed * (1 - crouch * (1 - (config.crouchMultiplier ?? .34)));
    const maxSpeed = Math.min(stanceSpeed, keys.walking ? MOVE_TUNING.maxWalkSpeed : MOVE_TUNING.maxGroundSpeed) * inputStrength;
    const horizontalSpeed = Math.hypot(velocity.x, velocity.z);

    if (grounded) {
      const inputOpposesVelocity = hasInput && horizontalSpeed > 0.1 && velocity.dot(wishDirection) < -0.1;
      const frictionBoost = inputOpposesVelocity ? MOVE_TUNING.counterStrafeBoost : 1;
      const drop = Math.max(horizontalSpeed, MOVE_TUNING.stopSpeed) * MOVE_TUNING.friction * frictionBoost * delta;
      const newSpeed = Math.max(0, horizontalSpeed - drop);

      if (horizontalSpeed > 0) {
        velocity.x *= newSpeed / horizontalSpeed;
        velocity.z *= newSpeed / horizontalSpeed;
      }
    } else {
      velocity.x *= Math.max(0, 1 - config.airFriction * delta);
      velocity.z *= Math.max(0, 1 - config.airFriction * delta);
    }

    if (hasInput) {
      const acceleration = grounded ? MOVE_TUNING.groundAcceleration : MOVE_TUNING.airAcceleration;
      const currentSpeed = velocity.dot(wishDirection);
      const addSpeed = maxSpeed - currentSpeed;

      if (addSpeed > 0) {
        const accelSpeed = Math.min(acceleration * maxSpeed * delta, addSpeed);
        velocity.addScaledVector(wishDirection, accelSpeed);
      }
    }

    moveHorizontal(delta);

    const oldStandingY = standingY;

    // Probe at the new X/Z before a long frame can drop the ray below a ledge.
    groundY = getGroundY();
    verticalVelocity -= config.gravity * delta;
    standingY += verticalVelocity * delta;

    if (verticalVelocity > 0 && hitsCeiling(oldStandingY, standingY)) {
      verticalVelocity = 0;
    }

    if (groundY !== null) {
      const nextStandingY = groundY + config.playerHeight;

      // Keep contact on a descent within the same tolerance as the pre-move
      // ground check. A jump or a real drop must still leave the ground.
      const stepDown = grounded && !inputState.jumped &&
        oldStandingY - nextStandingY <= MOVE_TUNING.groundSnapDistance;
      if ((standingY <= nextStandingY || stepDown) && verticalVelocity <= 0) {
        standingY = nextStandingY;
        verticalVelocity = 0;
        canJump = true;
      } else {
        canJump = false;
      }
    } else {
      canJump = false;
    }

    const currentMoveSpeed = Math.hypot(velocity.x, velocity.z);
    const aboveStepThreshold = currentMoveSpeed > 0.35;
    inputState.walking = keys.walking || inputState.crouched;
    inputState.grounded = canJump;
    inputState.speed01 = Math.min(currentMoveSpeed / config.playerSpeed, 1);
    updateFootsteps(delta, aboveStepThreshold && inputState.grounded, hasInput);

    position.y = standingY - config.playerHeight + eyeHeight();
  }

  function hitsCeiling(fromY, toY) {
    // Sweep only the distance the head moved. A nearby counter or stacked
    // prop can overlap the player's radius below the head without being a roof.
    const offset = eyeHeight() + headClearance - config.playerHeight;
    const ceiling = ceilingY(fromY + offset - .01, toY + offset);
    if (ceiling === null) return false;
    standingY = Math.max(fromY, ceiling - offset - .005);
    return true;
  }

  function colliderData(collider) {
    let data = colliderCache.get(collider);
    if (!data) {
      data = { bounds: new THREE.Box3().setFromObject(collider) };
      colliderCache.set(collider, data);
    }
    return data;
  }

  function ceilingY(bottom, top) {
    let nearest = null;
    const candidates = [];
    const samples = headSamples.map(([x, z]) => [position.x + x, position.z + z, candidates]);
    // Thin beams can fit between the radial rays. Add a ray through the
    // nearest part of each overlapping static collider's footprint; the mesh
    // intersection still decides clearance, not its bounding box alone.
    for (const collider of colliders) {
      const { bounds } = colliderData(collider);
      if (bounds.max.y <= bottom || bounds.min.y > top) continue;
      const x = THREE.MathUtils.clamp(position.x, bounds.min.x + .0001, bounds.max.x - .0001);
      const z = THREE.MathUtils.clamp(position.z, bounds.min.z + .0001, bounds.max.z - .0001);
      if (Math.hypot(x - position.x, z - position.z) > r) continue;
      candidates.push(collider);
      if (bounds.min.y > bottom) samples.push([x, z, [collider]]);
    }
    // Sample the whole head radius, including an overhang that misses the
    // centre ray. Trace only the requested vertical interval.
    for (const [x, z, objects] of samples) {
      ceilingRayOrigin.set(x, bottom, z);
      ceilingRaycaster.set(ceilingRayOrigin, ceilingRayDirection);
      ceilingRaycaster.far = Math.max(0, top - bottom);
      for (const hit of ceilingRaycaster.intersectObjects(objects, true)) {
        if (!hit.face || hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y > -.45) continue;
        nearest = nearest === null ? hit.point.y : Math.min(nearest, hit.point.y);
        break;
      }
    }
    return nearest;
  }

  function getGroundY() {
    groundRayOrigin.set(
      position.x,
      standingY - config.playerHeight + MOVE_TUNING.stepHeight + .02,
      position.z
    );

    groundRaycaster.set(groundRayOrigin, groundRayDirection);
    groundRaycaster.far = MOVE_TUNING.groundRayLength;

    const hits = groundRaycaster.intersectObjects(colliders, true);

    for (const hit of hits) {
      if (!hit.face) continue;

      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);

      if (normal.y < 0.45) continue;
      if (hit.point.y > standingY - config.playerHeight + MOVE_TUNING.stepHeight) continue;

      return hit.point.y;
    }

    return null;
  }

  function moveHorizontal(delta) {
    initialVelocity.copy(velocity);
    const feet = standingY - config.playerHeight;
    // Keep the existing step clearance, except while rising through a jump.
    const bottom = feet + (verticalVelocity > 0 ? .01 : .35);
    const top = feet + eyeHeight() + headClearance - .005;
    // Move to first contact, then slide for the remaining frame time. Bound
    // repeated contacts in tight corners where two walls oppose each other.
    for (let pass = 0; pass < 3; pass++) {
      const speed = velocity.length(), distance = speed * delta;
      if (distance < 1e-8) return;
      wallDirection.copy(velocity).divideScalar(speed);
      const travel = sweepWalls(position, wallDirection, distance, bottom, top, wallNormal);
      oldPosition.copy(position);
      position.addScaledVector(wallDirection, travel);
      if (travel > 0 && ceilingY(feet + .05, top) !== null) {
        position.copy(oldPosition);
        velocity.set(0, 0, 0);
        return;
      }
      if (travel === distance) return;
      velocity.addScaledVector(wallNormal, -velocity.dot(wallNormal));
      // Don't bounce between two corners when pressing into a narrow gap.
      if (velocity.dot(initialVelocity) <= 1e-8) break;
      delta -= travel / speed;
    }
    velocity.set(0, 0, 0);
  }

  function updateFootsteps(delta, movingOnGround, hasInput) {
    if (!movingOnGround) { stepPhase = null; return; }
    // Brief input gaps pause the stride while the player is still coasting.
    if (!hasInput) return;
    const { speed01 } = inputState;
    const walk = config.walkMultiplier;
    const runRate = 1 / MOVE_TUNING.stepRunInterval;
    let stepRate = speed01 * runRate;
    if (walk > 0 && walk < 1) {
      const walkRate = 1 / MOVE_TUNING.stepWalkInterval;
      stepRate = speed01 <= walk ? walkRate * speed01 / walk
        : THREE.MathUtils.lerp(walkRate, runRate, (speed01 - walk) / (1 - walk));
    }
    const previous = stepPhase;
    stepPhase = previous === null ? 0 : (previous + delta * stepRate) % 2;
    inputState.footstep = previous === null || Math.floor(stepPhase) !== Math.floor(previous);
  }

  return {
    position, velocity, inputState,
    // Replicas and hitboxes subtract the same eye height to recover the feet.
    getPose() { return { p: position.toArray(), yaw, pitch }; },
    getMotion() { return { velocity: [velocity.x, verticalVelocity, velocity.z],
      grounded: inputState.grounded, walking: inputState.walking, crouch }; },

    onKeyDown,
    onKeyUp,
    onMouseDown,
    onMouseUp,
    onMouseMove,
    addLookDelta,
    setTouchMove,
    setFiring,
    queueJump,
    toggleCrouch,
    clearMovement,
    reset,
    update
  };
}

// Static map meshes can include arches, slopes and several disconnected
// objects. Use their bounds only to reject distant meshes, never as walls.
function createWallSweep(THREE, colliders, colliderData, radius) {
  const path = new THREE.Box3();
  const lower = [], upper = [];
  const cuts = Array.from({ length: 4 }, () => new THREE.Vector3());
  const epsilon = 1e-8;

  function wallFaces(root) {
    const faces = [], normal = new THREE.Vector3();
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      const { index, attributes: { position } } = mesh.geometry;
      const vertices = Array.from({ length: position.count }, (_, i) =>
        new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
      const vertex = i => vertices[index ? index.getX(i) : i];
      for (let i = 0; i + 2 < (index ?? position).count; i += 3) {
        const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
        if (THREE.Triangle.getNormal(a, b, c, normal).y > .45) continue;
        faces.push([a, b, c]);
      }
    });
    return faces;
  }

  // Each horizontal plane cuts a convex face at most twice.
  function clipY(input, output, y, sign, cut) {
    output.length = 0;
    let a = input[input.length - 1];
    for (const b of input) {
      const inside = sign * (b.y - y) >= 0;
      if (inside !== (sign * (a.y - y) >= 0)) {
        output.push(cuts[cut++].lerpVectors(a, b, (y - a.y) / (b.y - a.y)));
      }
      if (inside) output.push(b);
      a = b;
    }
  }

  return function sweep(origin, direction, distance, bottom, top, normal) {
    let travel = distance;
    const dx = direction.x, dz = direction.z;
    path.min.set(origin.x + Math.min(0, dx * distance) - radius, bottom, origin.z + Math.min(0, dz * distance) - radius);
    path.max.set(origin.x + Math.max(0, dx * distance) + radius, top, origin.z + Math.max(0, dz * distance) + radius);

    for (const collider of colliders) {
      const data = colliderData(collider);
      if (!path.intersectsBox(data.bounds)) continue;
      data.faces ??= wallFaces(collider);
      for (const face of data.faces) {
        clipY(face, lower, bottom, 1, 0);
        clipY(lower, upper, top, -1, 2);
        let a = upper[upper.length - 1];
        for (const b of upper) {
          sweepEdge(a, b);
          a = b;
        }
      }
    }
    return travel;

    // Sweeping a circle against a segment is equivalent to moving its
    // center against the offset edge and the round cap at each vertex.
    function sweepEdge(a, b) {
      const px = origin.x - a.x, pz = origin.z - a.z;
      const along = -(px * dx + pz * dz), across = px * dz - pz * dx;
      const chord = radius * radius - across * across;
      if (along > epsilon && chord > epsilon) {
        const t = Math.max(0, along - Math.sqrt(chord));
        if (t < travel) {
          travel = t;
          normal.set(px + dx * t, 0, pz + dz * t).normalize();
        }
      }

      const ex = b.x - a.x, ez = b.z - a.z;
      const length = Math.sqrt(ex * ex + ez * ez);
      if (length < epsilon) return;
      const side = px * ez - pz * ex < 0 ? -1 : 1;
      const nx = side * ez / length, nz = -side * ex / length;
      const approach = -(dx * nx + dz * nz);
      if (approach <= epsilon) return;
      const t = Math.max(0, (px * nx + pz * nz - radius) / approach);
      if (t >= travel) return;
      const projection = (px + dx * t) * ex + (pz + dz * t) * ez;
      if (projection < 0 || projection > length * length) return;
      travel = t;
      normal.set(nx, 0, nz);
    }
  };
}
