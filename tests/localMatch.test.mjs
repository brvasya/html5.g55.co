import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "../engine/vendor/three.module.js";
import { chooseBotNames, createBotBrain, stepBot } from "../engine/bots.js";
import { LocalMatch } from "../engine/session.js";
import { resolveGameConfig } from "../engine/config.js";
import { createPlayerSpawns } from "../engine/spawnPoints.js";
import { GAME_CONFIG } from "../special-strike-multiplayer/gameConfig.js";

const config = resolveGameConfig(GAME_CONFIG);
const weapons = Object.fromEntries(config.assets.weaponSlots.map(s => [s.id, s.asset.behavior]));
const gun = { magazineSize: 2, fireCooldownMs: 150, damage: 40, pellets: 1, spread: 0 };
const bots = match => Object.values(match.state.players).filter(p => p.bot);
function matchWith(rules = {}, hooks = {}, options = {}, base = config) {
  let spawnIndex = 0;
  return new LocalMatch({ ...base, rules: { ...base.rules, ...rules } }, {
    weapons, wallDistance: () => Infinity, botRoute: (_from, to) => [[...to]],
    spawn: () => ({ p: [++spawnIndex * 3, 1.75, 0], yaw: 0 }),
    hitboxes: { sync() {}, trace: () => null, samples: () => [], shot() {} }, ...hooks
  }, options);
}
const fire = match => match.fire({ direction: [0, 0, -1], slot: match.me.slot, seed: 1, life: match.me.life });

test("a selected menu weapon equips the human on play, resume and subsequent rounds", () => {
  const match = matchWith({ roundMs: 1000, intermissionMs: 100 }, {}, { weaponSlot: 5 });
  match.startRound(); assert.equal(match.me.slot, 5);
  const others = bots(match).map(p => p.slot);
  match.paused = true; match.selectWeapon(2); match.selectWeapon(99); match.paused = false;
  assert.equal(match.me.slot, 2); assert.deepEqual(bots(match).map(p => p.slot), others);
  match.kill(match.me, null);
  match.selectWeapon(1);
  assert.equal(match.me.death.slot, 2);
  match.spawn(match.me); assert.equal(match.me.slot, 1);
  match.pose({ ...match.me, slot: 4 }); assert.equal(match.me.slot, 4);
  match.tick(1000); match.tick(100); match.startRound();
  assert.equal(match.me.slot, 1);
  const stale = matchWith({}, {}, { weaponSlot: 99 }); stale.startRound();
  assert.equal(stale.me.slot, config.rules.defaultWeaponSlot);
});

const modelPaths = ["./zulu.mdl", "./alpha.mdl"];
const modelSchemas = modelPaths.map((path, i) => ({ model: "native:" + path,
  groups: [{ index: 0, default: 0, options: Array.from({ length: i + 2 }, () => ({})) }] }));
const catalog = { ...modelSchemas[0], models: modelSchemas };
function withModels(models, hands = GAME_CONFIG.assets.hands.model) {
  const assets = GAME_CONFIG.assets;
  return resolveGameConfig({ ...GAME_CONFIG, assets: { ...assets,
    character: { ...assets.character, models }, hands: { ...assets.hands, model: hands } } });
}
function teamMatch(rules = {}, hooks = {}, options = {}) {
  return matchWith(rules, { appearanceSchema: catalog, ...hooks }, options, withModels(modelPaths));
}

test("the ordered player MDLs alone select the mode and support shared or per-model hands", () => {
  assert.equal(withModels(modelPaths.slice(0, 1)).mode, "ffa");
  assert.equal(withModels(modelPaths).mode, "tdm");
  assert.equal(withModels(modelPaths, "./hands.mdl").mode, "tdm");
  assert.equal(withModels(modelPaths, ["./blue-hands.mdl", "./red-hands.mdl"]).mode, "tdm");
  const three = [...modelPaths, "./third.mdl"];
  assert.equal(withModels(three).mode, "ffa");
  assert.throws(() => withModels(three, ["./a.mdl", "./b.mdl"]), /hands MDL/);
  assert.throws(() => withModels([modelPaths[0], modelPaths[0]]), /unique Source MDL/);
  const ffa = matchWith(); ffa.startRound();
  assert.equal(ffa.state.teamScores, null);
  assert(Object.values(ffa.state.players).every(p => p.team === null));
});

test("the selected team model determines balanced rosters with model-specific bodygroups", t => {
  let n = 0; t.mock.method(Math, "random", () => (++n % 13) / 13);
  const botGroups = new Set();
  for (const [index, team] of ["Blue", "Red"].entries()) {
    const appearance = { model: modelSchemas[index].model, bodygroups: [index + 1] };
    for (const maxPlayers of [2, 5, 8]) {
      const match = teamMatch({ maxPlayers }, {}, { appearance }); match.startRound();
      const players = Object.values(match.state.players);
      assert.equal(match.me.team, team); assert.deepEqual(match.me.appearance, appearance);
      assert.equal(players.filter(p => p.team === team).length, Math.ceil(maxPlayers / 2));
      for (const p of players) {
        const model = modelSchemas[p.team === "Blue" ? 0 : 1];
        assert.equal(p.appearance.model, model.model);
        assert(p.appearance.bodygroups[0] >= 0 && p.appearance.bodygroups[0] < model.groups[0].options.length);
        if (p.bot) botGroups.add(p.appearance.bodygroups[0]);
      }
    }
  }
  assert(botGroups.size > 1);
  assert.equal(teamMatch({}, {}, { appearance: { model: "retired" } }).me.team, "Blue");
});

test("team changes keep earned points on their original side through respawns and reset at map rotation", () => {
  const match = teamMatch({ maxPlayers: 4, roundMs: 1000, intermissionMs: 500 }, {}, { map: "map_train" });
  match.startRound();
  const [human, red, blue, otherRed] = Object.values(match.state.players);
  match.kill(otherRed, human);
  match.paused = true;
  match.setAppearance({ model: modelSchemas[1].model, bodygroups: [2] });
  assert.deepEqual([human.team, red.team, blue.team, otherRed.team], ["Red", "Blue", "Blue", "Red"]);
  assert.equal(red.appearance.model, modelSchemas[0].model);
  assert.deepEqual(match.state.teamScores, { Blue: 1, Red: 0 });
  assert.equal(human.kills, 1);
  const roster = structuredClone(Object.values(match.state.players).map(p => [p.team, p.appearance]));
  match.paused = false; match.spawn(otherRed); match.kill(blue, human);
  assert.deepEqual(match.state.teamScores, { Blue: 1, Red: 1 });
  match.tick(1000); assert.equal(match.state.phase, "ended");
  match.tick(500); match.startRound(); assert.equal(match.state.map, "map_office");
  assert.deepEqual(match.state.teamScores, { Blue: 0, Red: 0 });
  assert.deepEqual(Object.values(match.state.players).map(p => [p.team, p.appearance]), roster);
});

test("bots abandon allied targets immediately and never choose a closer teammate", () => {
  const match = teamMatch({ maxPlayers: 4 }); match.startRound();
  const [human, bot, enemy, ally] = Object.values(match.state.players);
  bot.p = [0, 1.75, 0]; ally.p = [0, 1.75, -1]; human.p = [0, 1.75, -6]; enemy.p = [0, 1.75, -12];
  const brain = createBotBrain(bot, gun);
  const step = () => stepBot(bot, brain, [bot, ally, enemy, human], .1, match.hooks, gun);
  step(); assert.equal(brain.target, human.id);
  match.setAppearance({ model: modelSchemas[1].model }); // The targeting bot trades sides with the human.
  assert.equal(bot.team, "Blue"); assert.equal(enemy.team, bot.team);
  brain.target = enemy.id; brain.thinkIn = 1;
  step(); assert.equal(brain.target, ally.id);
  ally.hp = human.hp = 0;
  assert.equal(step(), null); assert.equal(brain.target, undefined);
});

test("friendly bodies stop gunfire and kills by separate teammates can win the round", () => {
  const impacts = [], shots = [];
  const match = teamMatch({ maxPlayers: 4, scoreLimit: 2, weaponSlots: [3] }, {
    weapons: { 3: { ...gun, damage: 100 } }, onImpact: e => impacts.push(e), onShot: s => shots.push(s)
  });
  match.startRound(); const [human, enemy, ally, otherEnemy] = Object.values(match.state.players);
  for (const p of Object.values(match.state.players)) p.protected = false;
  let target = ally;
  match.hooks.hitboxes.trace = () => ({ id: target.id, distance: 2 });
  fire(match); assert.equal(ally.hp, 100); assert.deepEqual(impacts, []);
  assert.deepEqual(shots.at(-1).tracerEnds, [[human.p[0], human.p[1], human.p[2] - 2]]);
  match.kill(ally, human); assert.equal(ally.hp, 100); assert.equal(human.kills, 0);
  target = enemy; fire(match);
  assert.equal(match.state.phase, "playing"); assert.equal(match.state.teamScores.Blue, 1);
  target = otherEnemy; match.resolveShot(ally, { slot: 3, direction: [0, 0, -1], seed: 1 });
  assert.equal(match.state.phase, "ended"); assert.equal(match.state.nextMap, "map_assault");
  assert.deepEqual([human.kills, ally.kills], [1, 1]);
  match.damagePlayer(human, otherEnemy, { damage: 100 });
  assert.equal(human.hp, 100); assert.deepEqual(match.state.teamScores, { Blue: 2, Red: 0 });
});

test("a grenade keeps its launch team after a model switch and can still harm its owner", () => {
  const match = teamMatch({ maxPlayers: 6, defaultWeaponSlot: 6 }, { weapons: { 6: { ...weapons[6], damage: 160 } } });
  match.startRound(); const [human, swapped, ally, foe, otherAlly, otherFoe] = Object.values(match.state.players);
  for (const p of Object.values(match.state.players)) p.protected = false;
  fire(match); match.setAppearance({ model: modelSchemas[1].model });
  match.hooks.hitboxes.trace = () => ({ id: foe.id, distance: 0 });
  match.hooks.hitboxes.samples = (_id, from) => [[...from]];
  match.updateProjectiles(.1);
  assert.equal(human.team, "Red"); assert.equal(swapped.team, "Blue");
  assert.deepEqual([human.hp, foe.hp, otherFoe.hp], [0, 0, 0]);
  assert.deepEqual([swapped.hp, ally.hp, otherAlly.hp], [100, 100, 100]);
  assert.equal(human.kills, 2); assert.deepEqual(match.state.teamScores, { Blue: 2, Red: 0 });
});

test("a TDM winning detonation closes scoring before the other team's queued detonation", () => {
  const match = teamMatch({ maxPlayers: 4, scoreLimit: 1, defaultWeaponSlot: 6, weaponSlots: [6] },
    { weapons: { 6: { ...weapons[6], damage: 160 } } });
  match.startRound(); const [human, foe, ally, otherFoe] = Object.values(match.state.players);
  for (const p of Object.values(match.state.players)) p.protected = false;
  fire(match); match.resolveShot(foe, { slot: 6, direction: [0, 0, -1], seed: 1 });
  match.hooks.hitboxes.trace = (_p, _d, _players, id) => ({ id: id === human.id ? otherFoe.id : ally.id, distance: 0 });
  assert.equal(match.state.projectiles.length, 2);
  match.tick(100);
  assert.equal(match.state.phase, "ended"); assert.deepEqual(match.state.teamScores, { Blue: 1, Red: 0 });
  assert.equal(match.state.explosions.length, 1); assert.equal(match.state.projectiles.length, 0);
  assert.equal(ally.hp, 100); assert.equal(otherFoe.hp, 0);
});

test("FFA keeps all individual kills from the final grenade blast", () => {
  const match = matchWith({ maxPlayers: 3, scoreLimit: 1, defaultWeaponSlot: 6, weaponSlots: [6] },
    { weapons: { 6: { ...weapons[6], damage: 160 } } });
  match.startRound(); const [first, second] = bots(match);
  first.protected = second.protected = false;
  match.hooks.hitboxes.trace = () => ({ id: first.id, distance: 0 });
  match.hooks.hitboxes.samples = (id, from) => id === second.id ? [[...from]] : [];
  fire(match); match.tick(100);
  assert.equal(match.state.phase, "ended"); assert.equal(match.me.kills, 2);
  assert.equal(first.hp, 0); assert.equal(second.hp, 0); assert.equal(match.state.teamScores, null);
});

test("a local match starts on the selected map with one human and seven distinct bots", t => {
  t.mock.method(Math, "random", () => 0);
  const match = matchWith({}, {}, { name: "aTlAs", map: "map_italy" });
  assert.equal(match.state.phase, "loading");
  match.tick(100000); assert.equal(match.now, 0);
  match.startRound();
  assert.equal(match.state.map, "map_italy"); assert.equal(match.state.phase, "playing");
  const players = Object.values(match.state.players);
  assert.deepEqual(players.filter(p => !p.bot), [match.me]); assert.equal(match.me.name, "aTlAs");
  assert.equal(players.length, 8); assert(players.every(p => p.hp === 100 && p.life === 1));
  const names = bots(match).map(p => p.name);
  assert.equal(new Set(names).size, 7); assert(names.every(n => n.endsWith(" (bot)") && n !== "Atlas (bot)"));
  const many = chooseBotNames("BEACON (bot)", 15);
  assert.equal(new Set(many).size, 15); assert(!many.includes("Beacon (bot)"));
});

test("bot names and randomized bodygroups survive respawns and map rotation", t => {
  const schema = { model: "test", groups: [{ index: 0, default: 0, options: [{}, {}, {}] }] };
  let n = 0; t.mock.method(Math, "random", () => (++n % 7) / 7);
  const match = matchWith({ respawnMs: 300, roundMs: 1000, intermissionMs: 500 }, { appearanceSchema: schema },
    { appearance: { model: "test", bodygroups: [2] }, map: "map_train" });
  match.startRound();
  const identities = () => bots(match).map(p => [p.name, p.appearance]);
  const looks = structuredClone(identities());
  assert(new Set(looks.map(([, look]) => look.bodygroups[0])).size > 1);
  assert.deepEqual(match.me.appearance.bodygroups, [2]);
  const bot = bots(match)[0]; match.kill(bot, match.me); assert.deepEqual(bot.death.appearance, bot.appearance);
  match.tick(300); assert.equal(bot.life, 2); assert.deepEqual(identities(), looks);
  match.tick(700); assert.equal(match.state.phase, "ended"); assert.equal(match.state.nextMap, "map_office");
  match.tick(500); assert.equal(match.state.phase, "loading"); assert.equal(match.state.round, 2);
  match.tick(90000); match.startRound();
  assert.equal(match.timeRemaining, 1000); assert.equal(match.state.map, "map_office");
  assert(Object.values(match.state.players).every(p => p.kills === 0 && p.deaths === 0 && p.hp === 100));
  assert.deepEqual(match.state.feed, []); assert.deepEqual(identities(), looks);
});

test("pausing freezes combat, projectiles, timers, respawns and the intermission", () => {
  const match = matchWith({ maxPlayers: 3, intermissionMs: 1000, protectionMs: 10, respawnMs: 300 });
  match.startRound(); match.tick(100);
  match.me.slot = 6; fire(match); assert.equal(match.state.projectiles.length, 1);
  match.kill(bots(match)[0], match.me);
  match.paused = true; const frozen = structuredClone(match.state);
  match.tick(90000); match.pose({ ...match.me, p: [99, 1, 0] }); fire(match);
  assert.deepEqual(match.state, frozen); assert.equal(match.now, 100);
  match.paused = false; match.tick(300); assert.equal(bots(match)[0].life, 2);
  match.tick(match.rules.roundMs); assert.equal(match.state.phase, "ended");
  match.paused = true; match.tick(2000); assert.equal(match.state.round, 1);
  match.paused = false; match.tick(1000); assert.equal(match.state.phase, "loading");
});

test("humans and bots score local kills with the correct names and the frag limit ends the round", () => {
  const match = matchWith({ maxPlayers: 2, weaponSlots: [3], protectionMs: 1, respawnMs: 200, scoreLimit: 2 }, { weapons: { 3: { ...gun, damage: 100 } } });
  match.startRound(); const human = match.me, bot = bots(match)[0];
  match.hooks.hitboxes.trace = (_o,_d,_p,shooter) => ({ id: shooter === human.id ? bot.id : human.id, distance: 2, headshot: false });
  match.tick(100); fire(match); assert.deepEqual([human.kills, bot.deaths], [1, 1]);
  assert.deepEqual([match.state.feed.at(-1).killer, match.state.feed.at(-1).victim], [human.name, bot.name]);
  for (let i = 0; i < 80 && human.hp > 0; i++) match.tick(100);
  assert.deepEqual([bot.kills, human.deaths, human.hp], [1, 1, 0]);
  assert.deepEqual([match.state.feed.at(-1).killer, match.state.feed.at(-1).victim], [bot.name, human.name]);
  match.tick(200); fire(match); assert.equal(human.kills, 2); assert.equal(match.state.phase, "ended");
});

test("all six available weapons fire and respawning bots refill an underrepresented loadout", () => {
  const shots = new Map(); let grenadeFired = false;
  const match = matchWith({}, { onShot(shot) {
    shots.set(shot.actor, shot.slot);
    if (weapons[shot.slot].projectile) grenadeFired ||= match.state.projectiles.some(p => p.actor === shot.actor && p.slot === shot.slot);
  } });
  match.startRound();
  const equipped = new Map(bots(match).map(p => [p.id, p.slot]));
  assert.equal(new Set(equipped.values()).size, 6);
  for (let i = 0; i < 65; i++) match.tick(100);
  assert.deepEqual(shots, equipped); assert(grenadeFired);
  const duel = matchWith({ maxPlayers: 2, weaponSlots: [2, 3] }); duel.startRound();
  const bot = bots(duel)[0], original = bot.slot; bot.botAmmo = 0; duel.kill(bot, duel.me);
  const spawn = duel.hooks.spawn; duel.hooks.spawn = () => null;
  duel.tick(duel.rules.respawnMs); assert.equal(bot.life, 1);
  duel.hooks.spawn = spawn; duel.tick(100);
  assert.notEqual(bot.slot, original); assert.equal(bot.botAmmo, weapons[bot.slot].magazineSize);
});

test("a shotgun volley shares its wall checks with tracers, blood and debris", () => {
  const wallDistances = [8, Infinity, 3, 0, 200, 42];
  const expectedEnds = [], damageLimits = [], impacts = [];
  const normal = [0, 1, 0];
  let shot, hitPoint;
  const match = matchWith({ maxPlayers: 2, defaultWeaponSlot: 4 }, {
    wallDistance(origin, ray, range, surface) {
      const distance = wallDistances[expectedEnds.length];
      const endpoint = new THREE.Vector3(...origin).addScaledVector(new THREE.Vector3(...ray), Math.min(160, distance));
      expectedEnds.push(endpoint.toArray());
      if (distance <= range) Object.assign(surface, { point: endpoint.toArray(), normal });
      return distance;
    },
    onShot(effect) { shot = effect; },
    onImpact(effect) { impacts.push(effect); }
  });
  match.startRound();
  const target = bots(match)[0];
  target.protected = false;
  match.hooks.hitboxes.trace = (origin, ray, _players, _shooter, limit) => {
    damageLimits.push(limit);
    if (damageLimits.length !== 1) return null;
    hitPoint = new THREE.Vector3(...origin).addScaledVector(new THREE.Vector3(...ray), 2).toArray();
    return { id: target.id, distance: 2, point: hitPoint };
  };
  fire(match);
  assert.deepEqual(damageLimits, wallDistances);
  assert.equal(expectedEnds.length, wallDistances.length);
  assert.deepEqual(shot.tracerEnds, expectedEnds);
  assert.equal(target.hp, 100 - weapons[4].damage);
  assert.deepEqual(impacts.map(i => i.type), ["blood", "surface", "surface", "surface"]);
  assert.deepEqual(impacts[0].point, hitPoint);
  assert.deepEqual(impacts.slice(1), [2, 3, 5].map(i => ({ type: "surface", point: expectedEnds[i], normal })));
});

test("a protected body blocks debris and only damaging pellets produce blood", () => {
  const impacts = [];
  const match = matchWith({ maxPlayers: 2, defaultWeaponSlot: 4 }, {
    wallDistance(_origin, _ray, _range, surface) {
      Object.assign(surface, { point: [0, 1, -8], normal: [0, 0, 1] });
      return 8;
    },
    onImpact(effect) { impacts.push(effect); }
  });
  match.startRound();
  const human = match.me, bot = bots(match)[0], point = [0, 1, -2];
  match.hooks.hitboxes.trace = (_origin, _ray, _players, shooter) =>
    ({ id: shooter === human.id ? bot.id : human.id, distance: 2, point, headshot: true });
  fire(match);
  assert.deepEqual(impacts, []);
  assert.equal(bot.hp, 100);
  bot.slot = 4;
  human.hp = 1;
  match.resolveShot(bot, { direction: [0, 0, -1], slot: 4, seed: 1 });
  assert.equal(human.hp, 0);
  assert.equal(impacts.length, 1);
  assert.equal(impacts[0].type, "blood");
  assert.deepEqual(impacts[0].point, point);
  assert.equal(impacts[0].headshot, true);
});

test("player and bot shots stop at a ragdoll after its owner respawns", () => {
  const impacts = [], impulses = [], shots = [], blasts = [];
  const match = matchWith({ maxPlayers: 2, defaultWeaponSlot: 4 }, {
    onImpact: effect => impacts.push(effect), onShot: shot => shots.push(shot),
    wallDistance(_origin, _ray, _range, surface) {
      if (surface) Object.assign(surface, { point: [0, 0, -8], normal: [0, 0, 1] });
      return 8;
    },
    ragdolls: { onDeath() {}, hit(contact, ray, damage) { impulses.push(damage); return true; },
      explode: impact => blasts.push(impact) }
  });
  match.startRound();
  const bot = bots(match)[0], point = [1, 1, -2];
  match.kill(bot, match.me);
  match.spawn(bot);
  const body = { ragdoll: {}, distance: 0.1, point, flesh: true };
  match.hooks.hitboxes.trace = () => body;
  fire(match);
  bot.slot = 3;
  match.resolveShot(bot, { direction: [0, 0, -1], slot: 3, seed: 9 });
  assert.deepEqual(impulses, [...Array(6).fill(weapons[4].damage), weapons[3].damage]);
  assert.deepEqual(shots.flatMap(s => s.tracerEnds), Array(7).fill(point));
  assert.deepEqual(impacts.map(i => i.type), Array(7).fill("blood"));
  match.me.slot = 6;
  fire(match);
  match.updateProjectiles(0.1); match.updateProjectiles(0.1);
  assert.equal(blasts.length, 1);
  assert.equal(blasts[0].bodyHit, body);
  assert.equal(blasts[0].target, null);
  assert.equal(match.me.kills, 1); assert.equal(bot.deaths, 1);
  assert.equal(bot.hp, 100); assert.equal(match.me.hp, 100);
});

test("grenade impacts credit the shooter and preserve self damage and spawn protection", () => {
  const impacts = [], physicsEvents = [];
  const match = matchWith({ maxPlayers: 2, defaultWeaponSlot: 6, weaponSlots: [6], protectionMs: 500, respawnMs: 300 }, {
    weapons: { 6: { ...weapons[6], damage: 160 } }, onImpact(effect) { impacts.push(effect); },
    ragdolls: { onDeath: victim => physicsEvents.push(victim.id), explode: () => physicsEvents.push("blast") }
  });
  match.startRound(); const bot = bots(match)[0];
  match.hooks.hitboxes.trace = () => ({ id: bot.id, distance: 0 });
  fire(match); match.tick(100); assert.equal(bot.hp, 100);
  assert.deepEqual(impacts, []);
  match.tick(1500); match.hooks.hitboxes.samples = id => id === match.me.id ? [[...match.me.p]] : [];
  fire(match); match.tick(100);
  assert.equal(bot.hp, 0); assert.equal(match.me.hp, 0); assert.equal(match.me.kills, 1);
  assert(match.state.feed.some(f => f.killer === match.me.name && f.victim === bot.name));
  assert(match.state.feed.some(f => f.killer === "Explosion" && f.victim === match.me.name));
  assert.deepEqual(impacts.map(i => i.type), ["blood", "blood"]);
  assert.deepEqual(impacts.map(i => i.point), [match.me.death.point, bot.death.point]);
  assert.deepEqual(physicsEvents, ["blast", match.me.id, bot.id, "blast"]);
});

test("bots run, walk and stop at player speeds and respect blocked sight and reloads", () => {
  const bot = { id: 2, p: [0, 1.75, 0], hp: 100, yaw: 0 };
  const human = { id: 1, p: [0, 1.75, -36], hp: 100 };
  const movement = { playerSpeed: 10, walkMultiplier: .4 };
  const brain = createBotBrain(bot, gun, movement);
  let visible = true; const hooks = { botRoute: (_from, to) => [[...to]], wallDistance: () => visible ? Infinity : 1 };
  const observed = new Set();
  const step = () => stepBot(bot, brain, [bot, human], .1, hooks, gun);
  for (let i = 0; i < 65; i++) {
    step(); const speed = Math.hypot(...bot.motion.velocity);
    if (speed > .001) { assert(Math.abs(speed - (bot.motion.walking ? 4 : 10)) < 1e-6); observed.add(bot.motion.walking ? 'walk' : 'run'); }
    else observed.add('idle');
  }
  assert.deepEqual([...observed], ['run','walk','idle']);
  bot.p = [0, 1.75, 0]; bot.botAmmo = gun.magazineSize; human.p = [0, 1.75, -6];
  const fresh = createBotBrain(bot, gun, movement);
  const held = { botRoute: () => [], wallDistance: () => visible ? Infinity : 0 };
  const shoot = () => stepBot(bot, fresh, [bot, human], .1, held, gun);
  visible = false; for (let i = 0; i < 30; i++) assert.equal(shoot(), null);
  visible = true; for (let i = 0; i < 50 && bot.botAmmo; i++) shoot();
  assert.equal(bot.botAmmo, 0); for (let i = 0; i < 7; i++) assert.equal(shoot(), null);
});

test("bot routes use connected floor cells and go around blocked edges", () => {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial());
  floor.rotation.x = -Math.PI / 2; floor.position.set(3, 0, 3); floor.updateMatrixWorld(true);
  const navigation = { grid: { width: 6, origin: 0, cellSize: 1, walkable: new Uint8Array(36).fill(1) },
    hasLineOfSight: (a, b) => (a.x < 3) === (b.x < 3) || Math.min(a.z, b.z) > 4 };
  const arena = createPlayerSpawns({ THREE, navigation, floorObjects: [floor], spawn: new THREE.Vector3(.5, 1.75, .5) });
  const from = [.5, 1.75, .5], to = [5.5, 1.75, .5], path = arena.route(from, to);
  assert.deepEqual(path[0].map(Math.round), from.map(Math.round));
  assert.deepEqual(path.at(-1).map(Math.round), to.map(Math.round));
  assert(path.some(p => p[2] > 4));
  for (let i = 1; i < path.length; i++) {
    const a = new THREE.Vector3(...path[i - 1]), b = new THREE.Vector3(...path[i]);
    assert(navigation.hasLineOfSight(a, b)); assert(Math.abs(a.distanceTo(b) - 1) < 1e-6);
  }
});
