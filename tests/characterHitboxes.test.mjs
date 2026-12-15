// Run with node --test tests/characterHitboxes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "../engine/vendor/three.module.js";
import { SourceModelLoader } from "../engine/SourceModelLoader.js";
import { createRagdolls } from "../engine/ragdolls.js";
import { buildHitboxDefinitions, createCharacterHitboxes } from "../engine/characterHitboxes.js";
import { SOLDIER } from "../special-strike-js/assets/soldier.js";

for (const model of SOLDIER.models) {
  test(`${model} has one animated hitbox per PHY hull`, async t => {
    const url = new URL(model, new URL("../special-strike-js/", import.meta.url)).href;
    const read = ext => readFileSync(new URL(url.replace(/\.mdl$/, ext)));
    const mdl = read(".mdl");
    // Check the shipped models before parsing. Live hitboxes come entirely from PHY.
    assert.equal(mdl.readInt32LE(172), 0, "unexpected MDL hitbox set");
    assert.equal(mdl.readInt32LE(176), 0, "stale MDL hitbox table offset");
    const boneCount = mdl.readInt32LE(156), boneStart = mdl.readInt32LE(160);
    for (let i = 0; i < boneCount; i++) {
      const flags = mdl.readUInt32LE(boneStart + i * 216 + 160);
      assert.equal(flags & 0x100, 0, `bone ${i} still has BONE_USED_BY_HITBOX`);
    }
    const template = new SourceModelLoader().parse(mdl, read(".vvd"), read(".dx90.vtx"), { runtimeAnimations: true });
    t.mock.method(THREE.FileLoader.prototype, "loadAsync", async src => readFileSync(new URL(src)));
    const physics = await createRagdolls().loadModel(url, template);
    const defs = buildHitboxDefinitions(physics);
    assert.deepEqual(defs.map(d => d.boneName), physics.solids.flatMap(s => s.hulls.map(() => s.boneName)));
    assert.deepEqual([...new Set(defs.map(d => d.hitgroup))].sort(), [1, 2, 3, 4, 5, 6, 7]);
    const live = createCharacterHitboxes(template.scene, defs);
    const head = defs.find(d => d.hitgroup === 1);
    const bone = template.scene.getObjectByName(head.boneName);
    assert.match(bone.userData.sourceName, /_Head1$/i);
    template.scene.scale.setScalar(.03);
    for (const rotation of [0, .7]) {
      bone.rotation.z = rotation;
      live.update();
      const center = head.center.clone().applyMatrix4(bone.matrixWorld);
      const ray = new THREE.Ray(center.clone().add(new THREE.Vector3(0, 2, 0)), new THREE.Vector3(0, -1, 0));
      const hit = live.trace(ray);
      assert.equal(hit.headshot, true);
      assert.equal(hit.bone, bone.userData.sourceBoneIndex);
      assert.equal(live.trace(ray, hit.distance - .01), null);
      assert.equal(live.samples(ray.origin.toArray()).length, 2 * defs.length);
    }
  });
}

test("compound solids keep separate convex pieces, empty corners and splash surfaces", () => {
  const piece = x => ({ vertices: [x,0,0, x+1,0,0, x,1,0, x,0,1], indices: [0,1,2, 0,1,3, 0,2,3, 1,2,3] });
  const bone = new THREE.Bone();
  bone.name = "chest";
  const defs = buildHitboxDefinitions({ solids: [
    { name: "ValveBiped.Bip01_Spine2", boneName: bone.name, hulls: [piece(0), piece(2)] }
  ] });
  const live = createCharacterHitboxes(bone, defs);
  live.update();
  const trace = (x, y, z = 2) => live.trace(new THREE.Ray(new THREE.Vector3(x, y, z), new THREE.Vector3(0, 0, -1)));
  assert.equal(trace(.8, .8), null);
  assert.equal(trace(1.5, .1), null);
  assert.equal(trace(.1, .1, .1).distance, 0);
  const hit = trace(2.1, .1);
  assert.equal(hit.hitbox, 1);
  assert.equal(hit.headshot, false);
  assert.ok(Math.abs(hit.distance - 1.2) < 1e-9);
  const [closest] = live.samples([1, 1, 1]);
  assert.ok(closest.every(value => Math.abs(value - 1 / 3) < 1e-9));
});
