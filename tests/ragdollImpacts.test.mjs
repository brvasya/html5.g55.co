import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "../engine/vendor/three.module.js";
import { createRagdolls } from "../engine/ragdolls.js";

test("shots wake settled PHY bodies at the contact and blasts respect range and cover", async t => {
  // The bundled Ammo build uses CommonJS globals on its Node path.
  globalThis.__dirname = fileURLToPath(new URL("../engine/vendor/", import.meta.url));
  globalThis.require = createRequire(import.meta.url);
  t.after(() => { delete globalThis.__dirname; delete globalThis.require; });
  t.mock.method(THREE.FileLoader.prototype, "loadAsync", url => readFile(new URL(url)));

  const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 30));
  floor.position.y = -0.1;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 4));
  wall.position.y = 1.5;
  const physics = createRagdolls({ colliders: [floor, wall], config: { lifetime: 20 } });
  await physics.initialize();
  t.after(() => physics.dispose());
  const vertices = [];
  for (const x of [-0.2, 0.2]) for (const y of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) vertices.push(x, y, z);
  const definition = { solids: [{ boneName: "test", center: [0, 0, 0], hulls: [vertices], mass: 34,
    inertia: [0.03, 0.03, 0.03], inertiaScale: 1, damping: 0.3, angularDamping: 0.3 }],
    constraints: [], collisionPairs: [] };
  function spawn(x, z) {
    const root = new THREE.Group(), bone = new THREE.Bone();
    root.position.set(x, 0.5, z); bone.name = "test"; root.add(bone); root.userData.model = bone;
    assert.ok(physics.create(root, definition));
    return { root, entry: root.userData.ragdoll.bodies[0] };
  }
  const front = spawn(-2, 0), back = spawn(-2, -2), covered = spawn(1, 0), distant = spawn(-8, 0);
  const near = spawn(-1.5, 1);
  for (let i = 0; i < 240; i++) physics.update(1 / 60);
  assert.equal(front.entry.body.isActive(), false);
  const origin = [-1.88, front.entry.position.y, 2], direction = [0, 0, -1];
  assert.equal(physics.trace(origin, direction, 1), null);
  const contact = physics.trace(origin, direction, 8);
  assert.equal(contact.ragdoll.entry, front.entry);
  assert.ok(contact.distance > 1.7 && contact.distance < 1.9);
  assert.equal(contact.flesh, true);
  assert.ok(physics.hit(contact, direction, 35));
  assert.ok(front.entry.body.isActive());
  assert.ok(front.entry.body.getLinearVelocity().z() < -2);
  assert.ok(Math.abs(front.entry.body.getAngularVelocity().y()) > 0.1);
  assert.equal(back.entry.body.isActive(), false);
  physics.update(1 / 30);
  assert.ok(front.entry.position.z < -0.02);
  physics.remove(front.root);
  assert.equal(physics.hit(contact, direction, 35), false);
  assert.equal(physics.trace(origin, direction, 8).ragdoll.entry, back.entry);

  function velocity(entry) {
    const v = entry.body.getLinearVelocity();
    return [v.x(), v.y(), v.z()];
  }
  const coveredBefore = velocity(covered.entry), distantBefore = velocity(distant.entry);
  physics.explode({ p: [-1.5, back.entry.position.y, 0] }, 4.5, 200);
  assert.ok(back.entry.body.getLinearVelocity().z() < -1);
  assert.ok(near.entry.body.getLinearVelocity().z() > back.entry.body.getLinearVelocity().length());
  assert.deepEqual(velocity(covered.entry), coveredBefore);
  assert.deepEqual(velocity(distant.entry), distantBefore);

  const direct = physics.trace([1, covered.entry.position.y, 2], direction, 3);
  physics.explode({ p: direct.point, bodyHit: direct, direction }, 0, 100);
  assert.ok(covered.entry.body.getLinearVelocity().z() < -1);
  assert.deepEqual(velocity(distant.entry), distantBefore);
});
