import { reloadDuration } from "./characterAnimator.js";
import { advanceReload } from "./rules.js";

export function createWeaponSystem({ weaponSlots, characterModels, onReloadStart }) {
  const weapons = {};
  const slots = weaponSlots.map(({ id, asset }) => {
    const { magazineSize } = asset.behavior;
    const reloadSeconds = reloadDuration(asset.holdType, characterModels);
    weapons[id] = { ...asset.behavior, reloadSeconds };
    const reserve = Math.max(magazineSize * 10, 50);
    return { id, asset, name: String(asset.name || `Weapon ${id}`).toUpperCase(),
      magazineSize, reloadSeconds, ammo: magazineSize, reserveAmmo: reserve, defaultReserveAmmo: reserve,
      lastShotTime: -Infinity };
  });
  let current = slots[0], now = 0, reloadCycle = null;

  function switchSlot(id) {
    const next = slots.find(slot => slot.id === id);
    if (!next || next === current) return false;
    reloadCycle = null;
    current = next;
    return true;
  }

  function resetSlots() {
    reloadCycle = null;
    current = slots[0];
    for (const slot of slots) {
      slot.ammo = slot.magazineSize;
      slot.reserveAmmo = slot.defaultReserveAmmo;
      slot.lastShotTime = -Infinity;
    }
  }

  function shoot() {
    const { fireCooldownMs } = current.asset.behavior;
    if (reloadCycle !== null) return { ok: false, reason: "reloading" };
    if (now - current.lastShotTime < fireCooldownMs) return { ok: false, reason: "cooldown" };
    if (!current.ammo) return { ok: false, reason: "empty" };
    current.lastShotTime = now;
    // A grenade comes straight from the stack. Only its throw cooldown applies.
    if (!current.reloadSeconds && current.reserveAmmo > 0) current.reserveAmmo--;
    else current.ammo--;
    return { ok: true, slot: current.id, ammo: current.ammo };
  }

  function reload() {
    if (!current.reloadSeconds || reloadCycle !== null || current.ammo >= current.magazineSize || !current.reserveAmmo) return;
    reloadCycle = 0;
    onReloadStart?.();
  }

  function update(delta, isPlaying) {
    if (!isPlaying) return;
    now += delta * 1000;
    if (reloadCycle === null) return;
    reloadCycle = advanceReload(reloadCycle, delta, current.reloadSeconds);
    if (reloadCycle !== null) return;
    const count = Math.min(current.magazineSize - current.ammo, current.reserveAmmo);
    current.ammo += count;
    current.reserveAmmo -= count;
  }

  function getHudState() {
    return {
      weaponSlot: current.id, weaponName: current.name,
      ammo: current.ammo, reserveAmmo: current.reserveAmmo, magazineSize: current.magazineSize,
      reloadable: current.reloadSeconds > 0, isReloading: reloadCycle !== null, reloadProgress: reloadCycle ?? 0
    };
  }

  function getWeaponList() {
    return slots.map(slot => ({ id: slot.id, name: slot.name, active: slot === current,
      ammo: slot.ammo, reserveAmmo: slot.reserveAmmo }));
  }

  function hasScope() {
    const { hasScope, isSniper } = current.asset.behavior;
    return Boolean(hasScope || isSniper);
  }

  return { weapons, update, shoot, reload, switchSlot, resetSlots, getHudState, getWeaponList, hasScope,
    getCurrentAsset: () => current.asset };
}
