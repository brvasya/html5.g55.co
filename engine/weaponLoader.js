import { SourceModelLoader } from "./SourceModelLoader.js";
import * as THREE from "./vendor/three.module.js";
import { updateSourceProceduralBones } from "./SourceProcedural.js";

// A projectile uses the bind pose. Equipped models also need their static
// idle pose for the preview, attachment and physics transforms.
export async function loadWeaponAsset({ model, source }, animations = []) {
  if (typeof model !== "string" || !/\.mdl(?:[?#]|$)/i.test(model)) {
    throw new Error("Weapon models must use a .mdl file.");
  }
  return new SourceModelLoader().loadAsync(model, { ...source, animations });
}

export async function loadWorldWeaponAsset({ model, source, physics, attachment, muzzleFlash, holdType }) {
  const result = await loadWeaponAsset({ model, source: {
    animationFallbacks: { idle: "default" }, ...source
  } }, ["idle"]);
  if (result.animations.length) {
    const mixer = new THREE.AnimationMixer(result.scene);
    mixer.clipAction(result.animations[0]).play(); mixer.update(0);
  }
  updateSourceProceduralBones(result.scene); result.scene.updateMatrixWorld(true);
  return { ...result, model, physics, attachment, muzzleFlash, holdType };
}

export function findWorldWeaponMuzzle(model, preferred) {
  if (!model || preferred === false) return null;
  const objects = new Map();
  model.traverse(object => { if (object.name) objects.set(object.name.toLowerCase(), object); });
  const find = name => objects.get(THREE.PropertyBinding.sanitizeNodeName(String(name)).toLowerCase()) || null;
  if (preferred != null) return find(preferred);
  const attachments = model.userData.source?.attachments || [];
  const named = attachments.find(name => name.toLowerCase() === "muzzle")
    || attachments.find(name => /^(?:muzzle(?:_?flash)?(?:[_\d].*)?|flash)$/i.test(name));
  if (named) return find(named);
  // Some exports supply a muzzle bone but no attachment table.
  return find("tag_flash") || find("muzzle") || find("muzzle_flash") || null;
}
