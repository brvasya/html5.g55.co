import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../engine/vendor/three.module.js";
import { createPlayerSpawns } from "../engine/spawnPoints.js";

// A lower passage and an upper gallery occupy the same X/Z cells.
// The stair runs alongside the passage, outside both spawn masks.
function gallery({ blocked = false, singleLevel = false, width = 3, upperMask } = {}) {
  const landing = y => new THREE.Vector3(1.5, y, .5);
  const mask = () => new Uint8Array(width * 2).fill(1);
  const grid = { width, cellSize: 1, origin: 0, walkable: mask() };
  const floorObjects = [0, 4].map(y => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, .2, 2));
    slab.position.set(width / 2, y - .1, 1);
    slab.updateMatrixWorld();
    return slab;
  });
  if (!singleLevel) {
    grid.upperFloors = [{ y: 4, walkable: upperMask ?? mask() }];
    if (blocked) grid.upperFloors[0].walkable[1] = 0;
    grid.stairs = [[landing(0), new THREE.Vector3(1.5, 2, -2.5), landing(4)]];
  }
  return createPlayerSpawns({
    THREE, navigation: { grid, hasLineOfSight: () => true },
    colliders: floorObjects, floorObjects, spawn: new THREE.Vector3(.5, 1.75, 1.5)
  });
}

test("overlapping floors only connect through the stairs, in both directions", () => {
  const arena = gallery(), low = [.5, 1.75, 1.5], high = [.5, 5.75, 1.5];
  const mid = [1.5, 3.75, -2.5];
  for (const [from, to] of [[low, high], [high, low]]) {
    const path = arena.route(from, to);
    assert.equal(path.length, 7);
    assert.deepEqual(path[3], mid);
    assert.deepEqual(arena.route(mid, to), path.slice(3));
    assert.ok(Math.abs(path.at(-1)[1] - to[1]) < 1e-6);
  }
});

test("spawns respect floor height and exclude stair waypoints", () => {
  const arena = gallery();
  const occupied = y => [0, 1, 2].flatMap(x => [0, 1].map(z => new THREE.Vector3(x + .5, y, z + .5)));
  assert.ok(Math.abs(arena.getSpawnPoint(occupied(1.75)).y - 4) < 1e-6);
  assert.ok(Math.abs(arena.getSpawnPoint(occupied(5.75)).y) < 1e-6);
  assert.equal(arena.getSpawnPoint([...occupied(1.75), ...occupied(5.75)]), null);
  assert.equal(arena.getSpawnPoint([...occupied(1.75 + 1.9), ...occupied(5.75)]), null);
});

test("a solid deck shelters a spawn even when a farther ground cell is open", () => {
  // Leave only the upper landing free upstairs. Every ground cell has an
  // open horizontal path to the player, including cells eight units away.
  const upperMask = new Uint8Array(18);
  upperMask[1] = 1;
  const arena = gallery({ width: 9, upperMask });
  const point = arena.getSpawnPoint([new THREE.Vector3(.5, 1.75, .5)]);
  assert.ok(Math.abs(point.y - 4) < 1e-6);
});

test("an obstructed stair landing fails at load time", () => {
  assert.throws(() => gallery({ blocked: true }), /landing/);
});

test("a single-level map ignores overhead surfaces", () => {
  const arena = gallery({ singleLevel: true });
  const path = arena.route([.5, 1.75, .5], [2.5, 5.75, 1.5]);
  assert.equal(path.length, 4);
  assert.ok(path.every(p => Math.abs(p[1] - 1.75) < 1e-6));
});
