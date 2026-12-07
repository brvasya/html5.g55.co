// One shared free-for-all pool; player IDs never select a side of the map.
export function createPlayerSpawns({ THREE, navigation, floorObjects, colliders = [], spawn, playerHeight = 1.75 }) {
  const grid = navigation?.grid;
  if (!grid?.walkable || !Number.isInteger(grid.width) || grid.width < 1 || !Number.isFinite(grid.cellSize) || grid.cellSize <= 0
      || !Number.isFinite(grid.origin) || grid.walkable.length % grid.width || typeof navigation.hasLineOfSight !== "function") {
    throw new Error("Spawning requires a map with an existing walkable navigation grid.");
  }
  const { width, cellSize, origin, walkable } = grid;
  // Floors share the X/Z grid. The original mask stays at the spawn elevation.
  // Each stair chain is an ordered list of Vector3 foot positions. Its
  // endpoints are the centers of clear landing cells on the two floors.
  // Interior points are route nodes only, never candidates for a spawn.
  const floors = [{ y: spawn.y - playerHeight, walkable }, ...(grid.upperFloors || [])];
  const floorSize = walkable.length, height = floorSize / width, flatCount = floorSize * floors.length;
  const stairs = grid.stairs || [], links = new Map();
  for (const floor of floors) {
    if (!Number.isFinite(floor.y) || floor.walkable?.length !== floorSize) throw new Error("Invalid navigation floor.");
  }
  for (const flight of stairs) {
    if (!Array.isArray(flight) || flight.length < 2 ||
        !flight.every(p => Number.isFinite(p?.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) {
      throw new Error("Stairs need a path between two landings.");
    }
  }
  const count = stairs.reduce((n, flight) => n + flight.length - 2, flatCount);
  const queue = new Int32Array(count);
  const exits = new Uint8Array(count), parent = new Int32Array(count);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 40);
  const floorNormal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  const bounds = colliders.map(object => new THREE.Box3().setFromObject(object));
  const sight = floors.length > 1 ? new THREE.Raycaster() : null;
  const intersections = [];
  const standingHeight = playerHeight * (1 + .19 / 1.75), radius = .45;
  const xAt = i => origin + (i % width + 0.5) * cellSize;
  const zAt = i => origin + (Math.floor((i % floorSize) / width) + 0.5) * cellSize;
  const positions = new Map();

  function cellAt(point, feet = point.y) {
    const x = Math.floor((point.x - origin) / cellSize), z = Math.floor((point.z - origin) / cellSize);
    if (x < 0 || z < 0 || x >= width || z >= height) return -1;
    let layer = 0;
    for (let i = 1; i < floors.length; i++) {
      if (Math.abs(feet - floors[i].y) < Math.abs(feet - floors[layer].y)) layer = i;
    }
    return layer * floorSize + z * width + x;
  }
  function nearestCell(point) {
    const feet = point.y - playerHeight, cell = cellAt(point, feet);
    if (floorPoint(cell)) return cell;
    let best = -1, distance = Infinity;
    for (let i = 0; i < flatCount; i++) {
      if (!floorPoint(i)) continue;
      const d = (point.x - xAt(i)) ** 2 + (point.z - zAt(i)) ** 2 + (feet - floors[Math.floor(i / floorSize)].y) ** 2;
      if (d < distance) { best = i; distance = d; }
    }
    return best;
  }
  function link(a, b) {
    if (!links.has(a)) links.set(a, []);
    links.get(a).push(b);
  }
  let node = flatCount;
  for (const flight of stairs) {
    const start = cellAt(flight[0]), end = cellAt(flight.at(-1));
    if (!floorPoint(start) || !floorPoint(end) ||
        Math.floor(start / floorSize) === Math.floor(end / floorSize)) {
      throw new Error("Stairs must connect clear landing cells on different floors.");
    }
    let prev = start;
    for (let i = 1; i < flight.length; i++) {
      const next = i === flight.length - 1 ? end : node++;
      if (next !== end) positions.set(next, flight[i]);
      link(prev, next); link(next, prev);
      prev = next;
    }
  }
  function neighbors(cell, visit) {
    // Only cardinal moves use the direction bits and horizontal clearance test.
    // The map supplies both directions along the clear centerline of each stair.
    const linked = links.get(cell);
    if (linked) for (const next of linked) visit(next, 0, 0);
    if (cell >= flatCount) return;
    const x = cell % width, local = cell % floorSize;
    if (x > 0) visit(cell - 1, 1, 2);
    if (x < width - 1) visit(cell + 1, 2, 1);
    if (local >= width) visit(cell - width, 4, 8);
    if (local + width < floorSize) visit(cell + width, 8, 4);
  }
  function flood(cell) {
    const connected = new Uint8Array(count);
    if (cell < 0) return connected;
    let head = 0, tail = 1; queue[0] = cell; connected[cell] = 1;
    while (head < tail) {
      const current = queue[head++];
      connected[current] = 2;
      neighbors(current, (next, edge, reverse) => {
        if (connected[next] === 2 || !floorPoint(next)
            || (edge && !navigation.hasLineOfSight(floorPoint(current), floorPoint(next), radius))) return;
        exits[current] |= edge; exits[next] |= reverse;
        if (!connected[next]) { connected[next] = 1; queue[tail++] = next; }
      });
    }
    return connected;
  }
  const connected = flood(nearestCell(spawn));
  const connectedCells = Array.from({ length: count }, (_, i) => i).filter(i => connected[i]);
  const spawnCells = stairs.length ? connectedCells.filter(i => i < flatCount) : connectedCells;
  if (spawnCells.length < 2) throw new Error("No connected spawn positions in this map.");

  function floorPoint(cell) {
    if (cell < 0 || cell >= count) return null;
    if (positions.has(cell)) return positions.get(cell);
    const floor = floors[Math.floor(cell / floorSize)];
    if (!floor.walkable[cell % floorSize]) return null;
    ray.ray.origin.set(xAt(cell), floor.y + playerHeight + 8, zAt(cell));
    // Select only the requested floor, even when another deck is directly overhead.
    const hit = ray.intersectObjects(floorObjects, false).find(hit => {
      if (!hit.face || Math.abs(hit.point.y - floor.y) >= 1.5) return false;
      normalMatrix.getNormalMatrix(hit.object.matrixWorld);
      return floorNormal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize().y > 0.45;
    });
    let point = hit ? hit.point.clone() : null;
    // Navigation supplies horizontal clearance. Also reject low ceilings and
    // props omitted from its footprints; a respawn must fit a standing player.
    if (point && bounds.some(box => {
      if (box.max.y <= point.y + .05 || box.min.y >= point.y + standingHeight) return false;
      const dx = Math.max(box.min.x - point.x, 0, point.x - box.max.x);
      const dz = Math.max(box.min.z - point.z, 0, point.z - box.max.z);
      return dx * dx + dz * dz < radius * radius;
    })) point = null;
    positions.set(cell, point);
    return point;
  }
  function canSeePlayer(point, position, distance) {
    if (!sight) return navigation.hasLineOfSight(point, position, .12);
    // A clear ground path says nothing about visibility through a terrace.
    // Only test the actual eye-to-eye segment, and stop at the first blocker.
    sight.ray.origin.copy(point);
    sight.ray.origin.y += playerHeight;
    sight.ray.direction.subVectors(position, sight.ray.origin).normalize();
    sight.far = distance;
    for (let i = 0; i < colliders.length; i++) {
      if (!sight.ray.intersectsBox(bounds[i])) continue;
      intersections.length = 0;
      if (sight.intersectObject(colliders[i], false, intersections).length) return false;
    }
    return true;
  }

  function getSpawnPoint(players = []) {
    let best = null, bestScore = -Infinity;
    // Partial Fisher–Yates samples the entire shared pool without replacement.
    // If the sample is occupied, keep searching instead of spawning on someone.
    for (let k = 0; k < spawnCells.length && (k < 160 || !best); k++) {
      const pick = k + Math.floor(Math.random() * (spawnCells.length - k));
      [spawnCells[k], spawnCells[pick]] = [spawnCells[pick], spawnCells[k]];
      const point = floorPoint(spawnCells[k]);
      let occupied = false, nearestPlayer = 45, exposed = false;
      for (const position of players) {
        const dy = sight ? point.y + playerHeight - position.y : 0;
        const horizontal = Math.hypot(point.x - position.x, point.z - position.z);
        // Someone jumping or crouching still occupies the same floor space.
        if (horizontal < 1.5 && Math.abs(dy) < standingHeight) { occupied = true; break; }
        const d = dy ? Math.hypot(horizontal, dy) : horizontal;
        nearestPlayer = Math.min(nearestPlayer, d);
        if (!exposed && d < 28 && canSeePlayer(point, position, d)) exposed = true;
      }
      if (occupied) continue;
      const score = Math.min(35, nearestPlayer) * 4 - (exposed ? 65 : 0) + Math.random() * 4;
      if (score > bestScore) { bestScore = score; best = point; }
    }
    return best?.clone() || null;
  }

  function facing(point) {
    const cell = cellAt(point), base = cell - cell % floorSize;
    const x = cell % width, z = Math.floor((cell - base) / width);
    let yaw = 0, bestScore = -Infinity;
    // Face a clear way out of the chosen spawn, with random ties at junctions.
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      let clearance = 0;
      for (let step = 1; step <= Math.ceil(6 / cellSize); step++) {
        const nx = x + dx * step, nz = z + dz * step;
        if (nx < 0 || nx >= width || nz < 0 || nz >= height) break;
        const next = base + nz * width + nx;
        if (!connected[next] || !navigation.hasLineOfSight(point, floorPoint(next), radius)) break;
        clearance = step * cellSize;
      }
      if (!clearance) continue;
      const score = clearance + Math.random() * cellSize;
      if (score > bestScore) { bestScore = score; yaw = Math.atan2(-dx, -dz); }
    }
    return yaw;
  }

  function nearestConnected(position) {
    const [x, y, z] = position, feet = y - playerHeight, cell = cellAt({ x, z }, feet);
    if (connected[cell]) return cell;
    let best = -1, distance = Infinity;
    for (const next of connectedCells) {
      const p = floorPoint(next);
      const d = (x - p.x) ** 2 + (z - p.z) ** 2 + (floors.length > 1 ? (feet - p.y) ** 2 : 0);
      if (d < distance) { best = next; distance = d; }
    }
    return best;
  }

  // Route on the same standing-clearance edges as spawns. Return eye positions
  // in travel order; the first center also anchors a bot repathing mid-edge.
  function route(from, to) {
    const start = nearestConnected(from), goal = nearestConnected(to);
    parent.fill(-1);
    let head = 0, tail = 1;
    queue[0] = start; parent[start] = start;
    while (head < tail && parent[goal] < 0) {
      const current = queue[head++];
      neighbors(current, (next, edge) => {
        if ((edge && !(exits[current] & edge)) || parent[next] !== -1) return;
        parent[next] = current; queue[tail++] = next;
      });
    }
    const path = [];
    for (let cell = goal; cell !== -1; cell = parent[cell]) {
      const point = floorPoint(cell);
      path.push([point.x, point.y + playerHeight, point.z]);
      if (cell === start) break;
    }
    return path.reverse();
  }
  return { getSpawnPoint, facing, route };
}
