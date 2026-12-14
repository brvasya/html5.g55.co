// The match clock drives inventory and reloads. Character animation follows
// the same progress through getHudState(), including pauses and slot changes.
export function createWeaponSystem({ weaponSlots, onReloadStart }) {
  const slots = weaponSlots.map(({ id, asset }) => {
    const { magazineSize, reloadMs, reloadSpeed = 1 } = asset.behavior;
    const times = typeof reloadMs === "number" ? [reloadMs] : [reloadMs?.first, reloadMs?.insert, reloadMs?.finish];
    if (![...times, reloadSpeed].every(value => Number.isFinite(value) && value > 0)) {
      throw new Error(`Invalid reload timing for slot ${id}.`);
    }
    const reserve = Math.max(magazineSize * 10, 50);
    return { id, asset, name: String(asset.name || `Weapon ${id}`).toUpperCase(),
      magazineSize, ammo: magazineSize, reserveAmmo: reserve, defaultReserveAmmo: reserve,
      lastShotTime: -Infinity };
  });
  let current = slots[0], now = 0, reloadAllowedAt = 0, pending = null;

  function switchSlot(id) {
    const next = slots.find(slot => slot.id === id);
    if (!next || next === current) return false;
    // Completed inserts stay in the previous slot. Cancel any remaining steps.
    pending = null;
    reloadAllowedAt = 0;
    current = next;
    return true;
  }

  function resetSlots() {
    pending = null;
    reloadAllowedAt = 0;
    current = slots[0];
    for (const slot of slots) {
      slot.ammo = slot.magazineSize;
      slot.reserveAmmo = slot.defaultReserveAmmo;
      slot.lastShotTime = -Infinity;
    }
  }

  function shoot() {
    const { fireCooldownMs, reloadAfterCooldown } = current.asset.behavior;
    if (pending) return { ok: false, reason: "reloading" };
    if (now - current.lastShotTime < fireCooldownMs) return { ok: false, reason: "cooldown" };
    if (!current.ammo) return { ok: false, reason: "empty" };
    current.lastShotTime = now;
    reloadAllowedAt = reloadAfterCooldown ? now + fireCooldownMs : now;
    current.ammo--;
    return { ok: true, slot: current.id, ammo: current.ammo };
  }

  function reload() {
    const count = Math.min(current.magazineSize - current.ammo, current.reserveAmmo);
    if (pending || count <= 0) return { started: false, duration: 0 };
    const { reloadMs, reloadSpeed = 1 } = current.asset.behavior;
    const start = Math.max(now, reloadAllowedAt), steps = [];
    let end = start;
    function step(ms, amount) {
      end += ms / reloadSpeed;
      steps.push({ end, amount });
    }
    if (typeof reloadMs === "number") {
      step(reloadMs, count);
    } else {
      step(reloadMs.first, 1);
      for (let i = 1; i < count; i++) step(reloadMs.insert, 1);
      step(reloadMs.finish, 0);
    }
    pending = { start, end, steps, index: -1, next: start };
    advanceReload();
    return { started: true, duration: end - now };
  }

  function advanceReload() {
    // Process every boundary crossed by a slow frame, including a queued start.
    while (pending && now >= pending.next) {
      const previous = pending.steps[pending.index];
      if (previous) {
        current.ammo += previous.amount;
        current.reserveAmmo -= previous.amount;
      }
      const next = pending.steps[++pending.index];
      if (!next) { pending = null; return; }
      pending.next = next.end;
      onReloadStart?.();
    }
  }

  function update(delta, isPlaying) {
    if (!isPlaying) return;
    now += delta * 1000;
    advanceReload();
  }

  function getHudState() {
    return {
      weaponSlot: current.id, weaponName: current.name,
      ammo: current.ammo, reserveAmmo: current.reserveAmmo, magazineSize: current.magazineSize,
      isReloading: !!pending,
      reloadProgress: pending ? Math.max(0, (now - pending.start) / (pending.end - pending.start)) : 0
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

  return { update, shoot, reload, switchSlot, resetSlots, getHudState, getWeaponList, hasScope,
    getCurrentAsset: () => current.asset };
}
