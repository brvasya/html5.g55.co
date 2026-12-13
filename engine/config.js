import { resolveMapConfig } from "./mapManager.js";
import { CROUCH_HEIGHT_RATIO } from "./playerStance.js";

export const RULES = Object.freeze({
  roundMs: 180000, intermissionMs: 10000, respawnMs: 3000, protectionMs: 2000,
  playerHeight: 1.75, crouchHeight: 1,
  maxProjectiles: 48, maxExplosions: 16, maxPlayers: 8,
  weaponSlots: Object.freeze([1, 2, 3, 4, 5, 6]), defaultWeaponSlot: 3
});
export const validWeaponSlot = (slot, rules = RULES) => Number.isInteger(slot) && rules.weaponSlots.includes(slot);

export const PLAYER_DEFAULTS = Object.freeze({ gravity: 25, jumpPower: 10,
  playerSpeed: 8, walkMultiplier: 0.5,
  groundAcceleration: 55, airAcceleration: 12, friction: 14, airFriction: .4, stopSpeed: 1.2,
  crouchMultiplier: .34, crouchTransitionSeconds: .16,
  mouseSensitivity: .0022, touchSensitivity: .006 });

// Paths belong to the config module, not the engine or page embedding the game.
function resolveAssets(value, base) {
  if (typeof value === "string" && /^(\.\.?\/|assets\/)/.test(value)) return new URL(value, base).href;
  if (Array.isArray(value)) return value.map(item => resolveAssets(item, base));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveAssets(item, base)]));
  return value;
}

// First-person hands live beside their player model. Keep URL parameters intact.
function handsModelFor(model) {
  const path = model.split(/[?#]/, 1)[0];
  const hands = path.replace(/_pm\.mdl$/i, "_vm.mdl");
  if (hands === path) {
    throw new Error("Cannot resolve hands for " + path + ". Use a _pm.mdl filename or set assets.hands.model.");
  }
  return hands + model.slice(path.length);
}

export function resolveGameConfig(input) {
  if (typeof input?.title !== "string" || !input.title.trim()) throw new Error("Game config needs a title.");
  if (typeof input.baseUrl !== "string") throw new Error("Game config needs baseUrl: import.meta.url.");
  const base = new URL("./", input.baseUrl);
  if (!input.assets?.character?.models?.length || !input.assets?.weaponSlots?.length) {
    throw new Error("Game config needs character and weaponSlots assets.");
  }
  const character = input.assets.character;
  if (!Array.isArray(character.models) || character.models.some(model => typeof model !== "string" || !/\.mdl(?:[?#]|$)/i.test(model))
      || new Set(character.models).size !== character.models.length) {
    throw new Error("Character models must be unique Source MDL paths.");
  }
  const hands = input.assets.hands?.model ?? character.models.map(handsModelFor);
  const handsModels = Array.isArray(hands) ? hands : [hands];
  if (handsModels.some(model => typeof model !== "string" || !/\.mdl(?:[?#]|$)/i.test(model))
      || (handsModels.length !== 1 && handsModels.length !== character.models.length)) {
    throw new Error("Provide one shared hands MDL or one hands MDL per character model, in the same order.");
  }
  const assets = { ...input.assets, hands: { ...input.assets.hands, model: hands } };
  const slots = input.assets.weaponSlots.map(slot => slot.id);
  if (new Set(slots).size !== slots.length || slots.some(id => !Number.isInteger(id) || id < 1 || id > 9)
      || input.assets.weaponSlots.some(slot => !slot.asset?.model || !slot.asset?.behavior)) {
    throw new Error("Weapon slots need unique ids 1–9 and a model with behavior.");
  }
  const rules = { ...RULES, ...input.rules, weaponSlots: slots,
    defaultWeaponSlot: input.rules?.defaultWeaponSlot ?? slots[0] };
  rules.crouchHeight = input.rules?.crouchHeight ?? rules.playerHeight * CROUCH_HEIGHT_RATIO;
  if (!Number.isFinite(rules.crouchHeight) || rules.crouchHeight <= rules.playerHeight * .3 || rules.crouchHeight >= rules.playerHeight) {
    throw new Error("crouchHeight must be between 30% and 100% of playerHeight.");
  }
  const player = { ...PLAYER_DEFAULTS, ...input.player, playerHeight: rules.playerHeight, crouchHeight: rules.crouchHeight };
  if (!Number.isFinite(player.playerSpeed) || player.playerSpeed <= 0) {
    throw new Error("player.playerSpeed must be a positive number.");
  }
  if (!Number.isFinite(player.walkMultiplier) || player.walkMultiplier < 0 || player.walkMultiplier > 1) {
    throw new Error("player.walkMultiplier must be a number between 0 and 1.");
  }
  player.walkSpeed = player.playerSpeed * player.walkMultiplier;
  if (!Number.isFinite(player.crouchMultiplier) || player.crouchMultiplier <= 0 || player.crouchMultiplier > 1
      || !Number.isFinite(player.crouchTransitionSeconds) || player.crouchTransitionSeconds <= 0) {
    throw new Error("Invalid crouch movement settings.");
  }
  if (!validWeaponSlot(rules.defaultWeaponSlot, rules)) throw new Error("The default weapon must be in weaponSlots.");
  for (const key of ["roundMs", "intermissionMs", "respawnMs", "protectionMs", "playerHeight", "maxProjectiles", "maxExplosions", "maxPlayers"]) {
    if (!Number.isFinite(rules[key]) || rules[key] <= 0) throw new Error(`Invalid match rule: ${key}.`);
  }
  if (!Number.isInteger(rules.maxPlayers) || rules.maxPlayers < 2 || rules.maxPlayers > 16) throw new Error("maxPlayers must be 2–16.");
  return { ...input, mode: character.models.length === 2 ? "tdm" : "ffa", rules, maps: resolveMapConfig(input.maps),
    settingsKey: base.pathname, defaultName: input.defaultName || "Player",
    player, thirdPerson: input.thirdPerson === true,
    assets: resolveAssets(assets, base), sounds: resolveAssets(input.sounds || {}, base),
    ui: resolveAssets(input.ui || {}, base) };
}
