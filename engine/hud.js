import { t, weaponName } from "./i18n.js";
import { isTouchDevice } from "./touchControls.js";

function setText(node, value) {
  const text = String(value);
  if (node.textContent !== text) node.textContent = text;
}

function setFill(node, fraction) {
  const fill = Math.min(100, Math.max(0, fraction * 100)) + "%";
  if (node.style.getPropertyValue("--fill") !== fill) node.style.setProperty("--fill", fill);
}

export function createHud() {
  const hud = document.getElementById("hud"), crosshair = document.getElementById("crosshair");
  const refs = Object.fromEntries(["health", "ammo", "reserve", "weaponSlot", "weaponName", "mpTimer", "mpScoreTime"]
    .map(id => [id, document.getElementById(id)]));
  const healthPanel = refs.health.closest(".cs-bottom-left");
  const ammoPanel = refs.ammo.closest(".cs-bottom-right");
  const healthMeter = healthPanel.querySelector(".cs-meter");
  const ammoMeter = ammoPanel.querySelector(".cs-meter");
  const sniperScope = document.createElement("div");
  sniperScope.id = "sniperScope";
  const reloadStatus = document.createElement("div");
  reloadStatus.id = "reloadStatus"; reloadStatus.setAttribute("role", "status");
  document.body.append(sniperScope, reloadStatus);
  hud.classList.add("cs-hud");
  const touch = isTouchDevice();
  let fireTimer;

  function setCrosshairFire() {
    clearTimeout(fireTimer);
    crosshair.classList.remove("fire");
    void crosshair.offsetWidth;
    crosshair.classList.add("fire");
    fireTimer = setTimeout(() => crosshair.classList.remove("fire"), 120);
  }

  function setScope(active) {
    sniperScope.classList.toggle("active", active);
    hud.classList.toggle("scoped", active);
    document.body.classList.toggle("scoped", active);
  }

  function update(state) {
    setText(refs.health, state.health);
    setText(refs.ammo, state.ammo);
    setText(refs.reserve, state.reserveAmmo);
    setText(refs.mpTimer, state.timer);
    setText(refs.mpScoreTime, state.timer);
    setText(refs.weaponSlot, state.weaponSlot);
    setText(refs.weaponName, weaponName(state.weaponName, state.weaponSlot));
    setFill(healthMeter, state.health / 100);
    setFill(ammoMeter, state.ammo / state.magazineSize);
    if (ammoMeter.style.getPropertyValue("--segments") !== String(state.magazineSize)) {
      ammoMeter.style.setProperty("--segments", state.magazineSize);
    }
    healthPanel.classList.toggle("danger", state.health <= 30);
    ammoPanel.classList.toggle("danger", state.ammo <= state.magazineSize * 0.2);
    refs.mpTimer.classList.toggle("urgent", /^0:(10|0\d)$/.test(state.timer));

    const message = state.health <= 0 ? ""
      : state.isReloading ? t("reloading")
      : state.ammo > 0 ? ""
      : state.reserveAmmo <= 0 ? t("empty")
      : t(touch ? "tapReload" : "pressReload");
    setText(reloadStatus, message);
    reloadStatus.classList.toggle("visible", Boolean(message));
    reloadStatus.classList.toggle("reloading", state.isReloading);
    if (state.isReloading) setFill(reloadStatus, state.reloadProgress);
  }

  return { update, setCrosshairFire, setScope,
    setCrosshairVisible(visible) { crosshair.style.visibility = visible ? "" : "hidden"; } };
}
