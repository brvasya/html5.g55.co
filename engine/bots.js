import { isOnTeam } from "./rules.js";

const CALLSIGNS = [
  "Atlas", "Beacon", "Blaze", "Bolt", "Cinder", "Comet", "Dash", "Delta",
  "Drift", "Echo", "Ember", "Falcon", "Finch", "Flint", "Fox", "Frost",
  "Hawk", "Iris", "Jade", "Jet", "Kestrel", "Lynx", "Mako", "Nova",
  "Onyx", "Orbit", "Raven", "Reef", "Rook", "Sable", "Vega", "Wren"
];

export function chooseBotNames(playerName, count) {
  const human = playerName.trim().toLowerCase().replace(/ \(bot\)$/, "");
  const pool = CALLSIGNS.filter(name => name.toLowerCase() !== human);
  return Array.from({ length: count }, () => {
    const index = Math.floor(Math.random() * pool.length);
    return pool.splice(index, 1)[0] + " (bot)";
  });
}

export function chooseBotWeapon(slots, activePlayers, previousSlot) {
  const counts = new Map(slots.map(slot => [slot, 0]));
  for (const player of activePlayers) {
    if (player.bot && counts.has(player.slot)) counts.set(player.slot, counts.get(player.slot) + 1);
  }
  const minimum = Math.min(...counts.values());
  const leastUsed = slots.filter(slot => counts.get(slot) === minimum);
  const alternatives = leastUsed.filter(slot => slot !== previousSlot);
  const choices = alternatives.length ? alternatives : leastUsed;
  return choices[Math.floor(Math.random() * choices.length)];
}

export function createBotBrain(bot, gun, { playerSpeed, walkSpeed }) {
  bot.botAmmo ??= gun.magazineSize;
  const reloadLeft = bot.botAmmo === 0 ? (1 - (bot.motion?.reload ?? 0)) * 2 / (gun.reloadSpeed || 1) : 0;
  return { target: null, playerContact: null, thinkIn: 0, routeIn: 0, path: [], waypoint: 0,
    fireIn: .5, reloadLeft, stopRange: 7 + Math.random() * 6, walkSpeed, runSpeed: playerSpeed };
}

// Aim at the body. A physical map ray also accounts for cover above the navigation grid.
function sight(bot, target, wallDistance) {
  const dx = target.p[0] - bot.p[0], dy = target.p[1] - .38 - bot.p[1], dz = target.p[2] - bot.p[2];
  const distance = Math.hypot(dx, dy, dz);
  if (distance < .01 || distance > 42) return null;
  const direction = [dx / distance, dy / distance, dz / distance];
  return wallDistance(bot.p, direction, distance) >= distance ? direction : null;
}

// Start reacting only once the player is visible and vulnerable. Ignore brief gaps at cover edges.
function updatePlayerContact(contact, bot, player, aim, dt) {
  if (bot.protected || player.protected) return null;
  if (!contact || contact.life !== player.life) {
    return aim ? { life: player.life, fireIn: .8 + Math.random() * .4, hiddenFor: 0 } : null;
  }
  contact.fireIn -= dt;
  contact.hiddenFor = aim ? 0 : contact.hiddenFor + dt;
  return contact.hiddenFor < .3 ? contact : null;
}

function walkPath(bot, brain, distance) {
  while (distance > 0 && brain.waypoint < brain.path.length) {
    const next = brain.path[brain.waypoint];
    const dx = next[0] - bot.p[0], dy = next[1] - bot.p[1], dz = next[2] - bot.p[2];
    const length = Math.hypot(dx, dy, dz);
    if (length > distance) {
      const fraction = distance / length;
      bot.p[0] += dx * fraction; bot.p[1] += dy * fraction; bot.p[2] += dz * fraction;
      break;
    }
    bot.p = [...next]; distance -= length; brain.waypoint++;
  }
}

export function stepBot(bot, brain, contenders, dt, hooks, gun) {
  const motion = { velocity: [0, 0, 0], grounded: true, walking: bot.motion?.walking ?? true, reload: null };
  bot.motion = motion;
  brain.thinkIn -= dt; brain.routeIn -= dt; brain.fireIn -= dt;
  const reloadSeconds = 2 / (gun.reloadSpeed || 1);
  if (brain.reloadLeft > 0) {
    brain.reloadLeft = Math.max(0, brain.reloadLeft - dt);
    if (brain.reloadLeft) motion.reload = 1 - brain.reloadLeft / reloadSeconds;
    else bot.botAmmo = gun.magazineSize;
  }

  const isOpponent = p => p.id !== bot.id && p.hp > 0 && !isOnTeam(p, bot.team);
  let target = contenders.find(p => p.id === brain.target && isOpponent(p));
  if (brain.thinkIn <= 0 || !target) {
    const range = p => Math.hypot(p.p[0] - bot.p[0], p.p[2] - bot.p[2]);
    const others = contenders.filter(isOpponent).sort((a, b) => range(a) - range(b));
    target = others.find(p => sight(bot, p, hooks.wallDistance)) || others[0];
    brain.thinkIn = .55 + Math.random() * .35;
    if (target?.id !== brain.target) {
      brain.target = target?.id; brain.routeIn = 0; brain.playerContact = null;
      if (!target || target.bot) brain.fireIn = Math.max(brain.fireIn, .35 + Math.random() * .35);
    }
  }
  if (!target) return null;
  let aim = sight(bot, target, hooks.wallDistance);
  const distance = Math.hypot(target.p[0] - bot.p[0], target.p[2] - bot.p[2]);
  if (!aim || distance > brain.stopRange) {
    if (brain.routeIn <= 0) {
      brain.path = hooks.botRoute(bot.p, target.p); brain.waypoint = 0;
      brain.routeIn = 1.2 + Math.random() * .6;
    }
    const before = [...bot.p];
    // Resume running a little farther out to avoid switching gaits on every small change in distance.
    const walkRange = brain.stopRange + (motion.walking ? 10 : 7);
    motion.walking = distance <= walkRange;
    walkPath(bot, brain, dt * (motion.walking ? brain.walkSpeed : brain.runSpeed));
    motion.velocity = bot.p.map((n, i) => (n - before[i]) / dt);
    aim = sight(bot, target, hooks.wallDistance);
  }
  if (!target.bot) brain.playerContact = updatePlayerContact(brain.playerContact, bot, target, aim, dt);
  const heading = aim || motion.velocity;
  if (Math.hypot(heading[0], heading[2]) < .001) return null;
  const yaw = Math.atan2(-heading[0], -heading[2]);
  const turn = Math.atan2(Math.sin(yaw - bot.yaw), Math.cos(yaw - bot.yaw));
  const step = Math.max(-3.8 * dt, Math.min(3.8 * dt, turn));
  bot.yaw += step;
  bot.pitch = aim ? Math.asin(aim[1]) : 0;
  if (!aim || Math.abs(turn - step) > .1 || bot.protected || target.protected
      || brain.fireIn > 0 || brain.playerContact?.fireIn > 0 || brain.reloadLeft > 0) return null;

  // Keep the normal cooldown separate so switching to another bot drops the player-only delay.
  const cooldown = gun.fireCooldownMs / 1000, delay = Math.random() * .28;
  brain.fireIn = Math.max(.18, cooldown) + delay;
  if (brain.playerContact) brain.playerContact.fireIn = Math.max(.28, cooldown) + delay;
  if (--bot.botAmmo <= 0) { brain.reloadLeft = reloadSeconds; motion.reload = 0; }
  const aimError = target.bot ? .045 : .075;
  const shot = aim.map(n => n + (Math.random() - .5) * aimError);
  const length = Math.hypot(...shot);
  return shot.map(n => n / length);
}
