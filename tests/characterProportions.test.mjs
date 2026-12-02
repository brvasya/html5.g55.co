import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { BinaryReader } from "../engine/BinaryReader.js";
import { describeSequences } from "../engine/SourceAnimations.js";
import { parseSourceBones } from "../engine/SourceModelLoader.js";
import { createCharacterInstance, loadCharacterAsset } from "../engine/characterLoader.js";

const assets = new URL("../special-strike-multiplayer/assets/", import.meta.url);
const model = new URL("player1/fbi_pm.mdl", assets);
const asset = { animations: new URL("anim/m_anm.mdl", assets).href };
const hand = "ValveBiped.Bip01_L_Hand", ulna = "ValveBiped.Bip01_L_Ulna";

// Give the bundled model a one-frame native delta. Its hand has a different
// index in the movement bank, and its ulna is absent from the bank altogether.
function addProportions(bytes) {
  const mdl = new BinaryReader(bytes), bones = parseSourceBones(mdl);
  const sequence = describeSequences(mdl)[0].offset;
  const animation = mdl.i32(184) + 100 * mdl.i16(sequence + mdl.i32(sequence + 60));
  const records = animation + mdl.i32(animation + 56);
  bytes.writeInt32LE(0x0c, sequence + 12); // STUDIO_DELTA | STUDIO_AUTOPLAY, regardless of sequence name
  bytes.writeInt32LE(0x04, animation + 12);
  bytes.writeInt32LE(1, animation + 16);
  for (const [i, name] of [hand, ulna].entries()) {
    const record = records + i * 10;
    bytes.fill(0, record, record + 10);
    bytes[record] = bones.findIndex(bone => bone.sourceName === name);
    bytes[record + 1] = 0x11; // STUDIO_ANIM_RAWPOS | STUDIO_ANIM_DELTA
    bytes.writeInt16LE(i === 0 ? 10 : 0, record + 2);
    bytes.writeUInt16LE(i === 0 ? 0x3c00 : 0x4000, record + 4); // half-float X offsets of 1 and 2
  }
  return bytes;
}

test("player MDL autoplay adjusts the final pose once, including model-only bones", async t => {
  const corrected = addProportions(await readFile(model));
  const variant = new URL(model);
  variant.search = "?proportions";
  t.mock.method(globalThis, "fetch", async request => {
    const url = new URL(request.url || request);
    if (url.pathname.endsWith(".webp")) return new Response(null, { status: 404 });
    const bytes = url.href === variant.href ? corrected : await readFile(url);
    return { status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  });
  t.mock.method(console, "warn", () => {}); // Untextured test meshes use the normal fallback.
  const [plain, shaped] = await Promise.all([model, variant].map(url => loadCharacterAsset(url.href, asset)));
  const bankHand = shaped.animationSampler.bones.findIndex(bone => bone.sourceName === hand);
  assert.notEqual(bankHand, shaped.boneData.findIndex(bone => bone.sourceName === hand));
  assert(!shaped.animationSampler.bones.some(bone => bone.sourceName === ulna));
  const actors = [plain, shaped].map(template => createCharacterInstance(template, asset, []));
  const bindings = [hand, ulna].map(name => {
    const bone = shaped.boneData.find(bone => bone.sourceName === name);
    return actors.map(actor => actor.model.getObjectByName(bone.name));
  });
  for (const crouch of [0, 0.25, 0.75, 1, 1, 0]) {
    for (const actor of actors) {
      actor.animator.update(0.03, { motion: { velocity: [0, 0, -6], crouch, reload: 0.4 } });
    }
    for (const [i, [base, adjusted]] of bindings.entries()) {
      assert.ok(Math.abs(adjusted.position.x - base.position.x - (i + 1)) < 1e-6);
      assert.equal(adjusted.position.y, base.position.y);
      assert.equal(adjusted.position.z, base.position.z);
    }
  }
});
