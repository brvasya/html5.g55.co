import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../engine/vendor/three.module.js";
import { resolveGameConfig } from "../engine/config.js";
import { createPlayer } from "../engine/player.js";
import { GAME_CONFIG } from "../special-strike-multiplayer/gameConfig.js";
import { createWorld } from "../special-strike-multiplayer/assets/maps/map_mansion.js";

// Skip canvas painting while retaining the real map, seeded details and colliders.
function buildWorld() {
  const gradient = () => ({ addColorStop() {} });
  const context = {
    beginPath() {}, moveTo() {}, lineTo() {}, ellipse() {}, arc() {}, fill() {}, stroke() {},
    fillRect() {}, strokeRect() {}, translate() {}, rotate() {},
    createLinearGradient: gradient, createRadialGradient: gradient,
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
const scenery = world.map.children.filter(mesh => mesh.material?.isMeshStandardMaterial);
const ray = (from, direction, far) => new THREE.Raycaster(
  new THREE.Vector3(...from), new THREE.Vector3(...direction), 0, far
);

test("Mansion wing corners have a single exposed wall face", () => {
  for (const side of [-1, 1]) for (const z of [10.91, -11.93]) {
    const probe = ray([6 * side, 3.217, z], [side, 0, 0], 1.4);
    const hits = probe.intersectObjects(scenery, false);
    assert.ok(Math.abs(hits[0].distance - .79) < .001);
    assert.equal(hits.filter(hit => hit.distance - hits[0].distance < .001).length, 1);
  }
});

test("the clock tower clears the great hall ceiling between beams", () => {
  const probe = ray([1, 1.75, 3.16], [0, 1, 0], 8);
  const ceiling = probe.intersectObjects(world.colliders, false)[0];
  assert.equal(ceiling.object.name, "Great hall ceiling");
  assert.ok(Math.abs(probe.intersectObjects(scenery, false)[0].distance - ceiling.distance) < .001);
});

test("a jump toward either entrance lantern stops below the glass", () => {
  const config = resolveGameConfig(GAME_CONFIG).player;
  const camera = new THREE.PerspectiveCamera();
  const player = createPlayer({ THREE, camera, config, colliders: world.colliders });
  for (const x of [-2.75, 2.75]) {
    player.reset({ position: new THREE.Vector3(x, config.playerHeight, 7.96) });
    player.onKeyDown({ code: "KeyW" });
    let peak = 0;
    for (let frame = 0; frame < 80; frame++) {
      if (frame === 5) player.queueJump();
      player.update(1 / 60, true);
      peak = Math.max(peak, camera.position.y);
    }
    assert.ok(peak > 2 && peak < 2.54);
    assert.ok(player.getMotion().grounded);
  }
});

test("both orangery urns support the player at their visible rims", () => {
  for (const x of [-12.96, -11.08]) {
    const probe = ray([x, 2.5, -7.44], [0, -1, 0], 1.5);
    const support = probe.intersectObjects(world.colliders, false)[0];
    assert.ok(Math.abs(probe.intersectObjects(scenery, false)[0].distance - support.distance) < .001);
  }
});

test("dining chair backs block their own widths and leave the four gaps open", () => {
  for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) {
    const probe = ray([11.82 + i * .705, 1.2, -7.48 + side * 2.64], [0, 0, -side], 1.5);
    assert.equal(probe.intersectObjects(world.colliders, false).length > 0, i % 2 === 0);
  }
});
