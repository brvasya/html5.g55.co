import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../engine/vendor/three.module.js";
import { resolveGameConfig } from "../engine/config.js";
import { createPlayer } from "../engine/player.js";
import { createPlayerSpawns } from "../engine/spawnPoints.js";
import { GAME_CONFIG } from "../special-strike-multiplayer/gameConfig.js";
import { createWorld } from "../special-strike-multiplayer/assets/maps/map_sunwell.js";

// Only texture painting needs a DOM. Build the real geometry, lighting and
// collision objects, including the seeded decoration, in the Node test runner.
function buildWorld() {
  const context = {
    fillRect() {}, beginPath() {}, lineTo() {}, moveTo() {}, closePath() {}, fill() {}, stroke() {},
    putImageData() {},
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
  };
  const previous = globalThis.document;
  try {
    globalThis.document = { createElement: () => ({ getContext: () => context }) };
    return createWorld({ THREE, scene: new THREE.Scene() });
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

const world = buildWorld();
const config = resolveGameConfig(GAME_CONFIG).player;
const scenery = world.map.children.filter(mesh => mesh.material?.isMeshStandardMaterial);

test("Sunwell scenery has finite attributes and nondegenerate triangles", () => {
  assert.ok(scenery.length > 0);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const normal = new THREE.Vector3(), expected = new THREE.Vector3();
  for (const { geometry, name } of scenery) {
    for (const attribute of Object.values(geometry.attributes)) {
      assert.ok(attribute.array.every(Number.isFinite), name);
    }
    const { position, normal: normals } = geometry.attributes;
    const indices = geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      a.fromBufferAttribute(position, indices[i]);
      b.fromBufferAttribute(position, indices[i + 1]);
      c.fromBufferAttribute(position, indices[i + 2]);
      THREE.Triangle.getNormal(a, b, c, normal);
      expected.fromBufferAttribute(normals, indices[i]);
      assert.ok(normal.dot(expected) > 0, name);
    }
  }
});

test("Sunwell collision follows the visible market, garden and pavilion", () => {
  for (const [origin, direction, name] of [
    [[-9.36, 1.75, 10], [0, 1, 0], "Market awning"],
    [[-20, 1.75, 4.58], [0, 1, 0], "Market awning"],
    [[8, 1.75, 8.83], [1, 0, 0], "Garden wall"],
    [[10.6, 5.8, 0], [0, -1, 0], "Garden lintel"],
    [[21.8, 1.75, 0], [1, 0, 0], "Fountain tiles"],
    [[2.24, 3.8, 4.6], [0, 0, -1], "Pavilion column"],
    [[0, 9, 0], [0, -1, 0], "Pavilion canopy"],
    [[-12.5, 3.5, 0], [0, 1, 0], "Vault"]
  ]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction));
    const solid = ray.intersectObjects(world.colliders, false)[0];
    const visible = ray.intersectObjects(scenery, false)[0];
    assert.equal(solid?.object.name, name);
    assert.ok(Math.abs(solid.distance - visible.distance) < .01, name);
  }
  const through = new THREE.Raycaster(new THREE.Vector3(8, 1.75, 0), new THREE.Vector3(1, 0, 0), 0, 5);
  assert.equal(through.intersectObjects(world.colliders, false).length, 0);
});

test("a jump beside stacked goods clears the counter and stops below the fabric", () => {
  const player = createPlayer({ THREE, camera: new THREE.PerspectiveCamera(), config, colliders: world.colliders });
  for (const [x, z] of [[-9.36, 10], [9.24, 22], [-20, -4.58]]) {
    player.reset({ position: new THREE.Vector3(x, config.playerHeight, z) });
    player.queueJump();
    let peak = 0;
    for (let frame = 0; frame < 80; frame++) {
      player.update(1 / 60, true);
      const y = player.getPose().p[1];
      assert.ok(y >= config.playerHeight - .001, "jump pushed the player below the floor");
      peak = Math.max(peak, y);
    }
    assert.ok(peak > 2.8 && peak < 3, "head should stop just under the awning");
    assert.equal(player.getPose().p[1], config.playerHeight);
    assert.ok(player.getMotion().grounded);
  }
});

test("the terrace and market connect through both unobstructed stair flights", () => {
  const { grid, hasLineOfSight } = world.navigation;
  const arena = createPlayerSpawns({ THREE, ...world, playerHeight: config.playerHeight });
  const foot = new THREE.Vector3(-16.5, 0, 1.5);
  assert.equal(hasLineOfSight(foot, foot.clone().setY(grid.upperFloors[0].y)), false);
  assert.equal(grid.stairs.length, 2);
  for (const flight of grid.stairs) {
    const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 1.05);
    for (const step of flight) {
      down.ray.origin.copy(step).y += 1;
      const ground = down.intersectObjects(world.colliders, false)[0];
      assert.ok(ground && Math.abs(ground.point.y - step.y) < .001, "route leaves the stair surface");
    }
    const eyes = flight.map(p => [p.x, p.y + config.playerHeight, p.z]);
    for (const path of [eyes, [...eyes].reverse()]) {
      const route = arena.route(path[0], path.at(-1));
      assert.equal(route.length, path.length);
      for (let i = 0; i < route.length; i++) {
        assert.ok(route[i].every((v, j) => Math.abs(v - path[i][j]) < .001));
      }
    }
  }
});
