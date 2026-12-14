export const cleanName = value => String(value || "Player").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 20) || "Player";

export const HITSCAN_RANGE = 160;
export const MODEL_TEAMS = Object.freeze(["Blue", "Red"]);

export function isOnTeam(player, team) {
  return team != null && player?.team === team;
}

// A null cycle means the whole magazine has finished reloading.
export function advanceReload(cycle, delta, seconds) {
  const next = cycle + delta / seconds;
  return next >= 1 - 1e-9 ? null : next;
}

export function shotDirections(direction, spread, pellets, seed) {
  let s = seed >>> 0;
  const random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 - .5; };
  return Array.from({ length: pellets }, () => {
    const d = direction.map(n => n + random() * spread);
    const length = Math.hypot(...d);
    return d.map(n => n / length);
  });
}
