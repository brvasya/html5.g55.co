import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "../engine/vendor/three.module.js";
import { BOT_NAME, createBotBrain, roomRoster, stepBot } from "../engine/bots.js";
import { EVENTS, roundProperties, validSnapshot } from "../engine/rules.js";
import { MultiplayerSession } from "../engine/session.js";
import { createPlayerSpawns } from "../engine/spawnPoints.js";
import { GAME_ASSETS } from "../special-strike-multiplayer/gameConfig.js";

const gun = { magazineSize: 2, fireCooldownMs: 150, damage: 40, pellets: 1, spread: 0 };
const config = { maps: { defaultId: "a", items: [{ id: "a" }, { id: "b" }] },
  rules: { maxPlayers: 8, roundMs: 6000, intermissionMs: 500, protectionMs: 200 } };

function room(ruleOverrides = {}, weapons = { 3: gun }, { player, appearanceSchema = null } = {}) {
  const shared = { members: [{ id: 1, name: "Player" }], host: 1, now: 1000, checkpoint: null };
  function connect(id) {
    let serial = 0;
    const network = { id, get hostId() { return shared.host; }, get roundState() { return shared.checkpoint; },
      actors: () => shared.members, now: () => shared.now,
      publishRound: state => { shared.checkpoint = roundProperties(state); },
      send(code, data) {
        if (code === EVENTS.SNAPSHOT) assert.ok(validSnapshot(data, appearanceSchema, session));
      } };
    const session = new MultiplayerSession(network, {
      weapons, appearanceSchema, wallDistance: () => Infinity, botRoute: (_from, to) => [[...to]],
      spawn: () => ({ p: [++serial * 3, 1.75, 0], yaw: 0 }),
      hitboxes: { sync() {}, trace: () => null, samples: () => [], shot() {} }
    }, { ...config, player, rules: { ...config.rules, ...ruleOverrides } });
    return session;
  }
  const host = connect(1);
  host.membersChanged(); host.mapReady("a", 1);
  return { shared, host, connect };
}
const bots = session => Object.values(session.state.players).filter(p => p.bot);

test("bot names are drawn without replacement and leave human callsigns available to their owners", t => {
  let roll = 0;
  t.mock.method(Math, "random", () => roll);
  const members = [{ id: 1, name: "aTlAs" }, { id: 2, name: "BEACON (bot)" }];
  const players = { 1: { ...members[0], ready: true } };
  const names = roster => [...roster.values()].filter(p => p.bot).map(p => p.name);
  const first = roomRoster(members, players, 16);
  const assigned = names(first);
  assert.equal(new Set(assigned).size, 14);
  assert(assigned.every(n => n.endsWith(" (bot)") && n.length <= 20 && n !== BOT_NAME));
  assert(!assigned.includes("Atlas (bot)") && !assigned.includes("Beacon (bot)"));
  roll = .999;
  assert.notDeepEqual(names(roomRoster(members, players, 16)), assigned);
  assert.deepEqual(names(roomRoster(members, { ...Object.fromEntries(first), ...players }, 16)), assigned);
});

test("new peers read bot aliases and a new host upgrades bots from a legacy snapshot", () => {
  const { host, shared, connect } = room({ maxPlayers: 4 });
  shared.members.push({ id: 2, name: "Observer" }); host.membersChanged();
  const peer = connect(2), send = host.network.send;
  let snapshot;
  host.network.send = (code, data) => {
    send(code, data);
    if (code === EVENTS.SNAPSHOT) { snapshot = data; peer.receive(code, data, 1); }
  };
  host.request(EVENTS.READY);
  host.receive(EVENTS.MAP_READY, { map: "a", round: 1 }, 2);
  host.receive(EVENTS.READY, { round: 1 }, 2);
  peer.mapReady("a", 1);
  for (const bot of bots(host)) {
    assert.equal(snapshot.players[bot.id].name, "Player (bot)");
    assert.equal(snapshot.players[bot.id].botName, bot.name);
    assert.equal(peer.state.players[bot.id].name, bot.name);
  }
  const invalid = structuredClone(snapshot), id = bots(host)[0].id;
  for (const name of ["", "Echo", "A".repeat(15) + " (bot)", "Ec\nho (bot)", 12]) {
    invalid.players[id].botName = name;
    assert.equal(validSnapshot(invalid, null, host), false);
  }
  const old = structuredClone(snapshot);
  for (const p of Object.values(old.players)) delete p.botName;
  peer.receive(EVENTS.SNAPSHOT, old, 1);
  assert(bots(peer).every(p => p.name === BOT_NAME));
  shared.host = 2; shared.members.shift(); peer.membersChanged();
  assert(bots(peer).every(p => p.name !== BOT_NAME));
  assert.equal(new Set(bots(peer).map(p => p.name)).size, 3);
});

test("each bot's bodygroups replicate and persist through respawn and host migration", t => {
  const fixed = { model: "fixed", groups: [] };
  const modular = { model: "modular", groups: [
    { index: 0, default: 0, options: [{ blank: false }] },
    { index: 1, default: 1, options: [{ blank: true }, { blank: false }, { blank: false }] }
  ] };
  const catalog = { ...fixed, models: [fixed, modular] };
  let roll = .99;
  t.mock.method(Math, "random", () => roll);
  const { host, shared, connect } = room({ maxPlayers: 4 }, undefined, { appearanceSchema: catalog });
  shared.members.push({ id: 2, name: "Next host" }, { id: 3, name: "Guest" });
  const peer = connect(2), send = host.network.send;
  host.network.send = (code, data) => { send(code, data); peer.receive(code, data, 1); };
  host.membersChanged();
  const humanLook = { model: modular.model, bodygroups: [0, 0] };
  host.receive(EVENTS.APPEARANCE, humanLook, 2);
  host.request(EVENTS.READY);
  host.receive(EVENTS.MAP_READY, { map: "a", round: 1 }, 2);
  host.receive(EVENTS.READY, { round: 1 }, 2);
  peer.mapReady("a", 1);

  const first = bots(host)[0];
  const firstLook = { model: modular.model, bodygroups: [0, 2] };
  assert.deepEqual(first.appearance, firstLook);
  roll = .51;
  shared.members.pop(); host.membersChanged();
  const second = bots(host).find(p => p.id !== first.id);
  const secondLook = { model: modular.model, bodygroups: [0, 1] };
  assert.deepEqual(peer.state.players[second.id].appearance, secondLook);

  host.kill(first, host.me);
  shared.now += host.rules.snapshotIntervalMs; host.tick();
  assert.deepEqual(peer.state.players[first.id].death.appearance, firstLook);
  shared.now += host.rules.respawnMs; host.tick();
  assert.equal(peer.state.players[first.id].life, 2);
  assert.deepEqual(peer.state.players[first.id].appearance, firstLook);

  roll = 0;
  shared.host = 2; shared.members.shift(); peer.membersChanged(); peer.tick();
  assert.deepEqual(peer.me.appearance, humanLook);
  assert.deepEqual(peer.state.players[first.id].appearance, firstLook);
  assert.deepEqual(peer.state.players[second.id].appearance, secondLook);
  const replacement = bots(peer).find(p => p.id !== first.id && p.id !== second.id);
  assert.deepEqual(replacement.appearance, { model: fixed.model, bodygroups: [] });
});

test("peers see a bot run, walk and stop at the configured player speeds", () => {
  const movement = { playerSpeed: 10, walkMultiplier: .4 };
  const { host, shared, connect } = room({ maxPlayers: 3, roundMs: 30000 }, { 3: gun }, { player: movement });
  shared.members.push({ id: 2, name: "Observer" });
  host.membersChanged();
  const peer = connect(2), send = host.network.send;
  host.network.send = (code, data) => { send(code, data); peer.receive(code, data, 1); };
  host.hooks.spawn = id => ({ p: [0, 1.75, id === 1 ? -36 : 0], yaw: 0 });
  host.request(EVENTS.READY);
  const botId = bots(host)[0].id;

  function nextGait() {
    const before = peer.state.players[botId].p;
    shared.now += 100; host.tick();
    const { p, motion } = peer.state.players[botId];
    assert.equal(p[1], before[1]);
    const speed = Math.hypot(...motion.velocity);
    assert(Math.abs(Math.hypot(p[0] - before[0], p[2] - before[2]) - speed * .1) < 1e-6);
    if (speed === 0) return "idle";
    const expected = movement.playerSpeed * (motion.walking ? movement.walkMultiplier : 1);
    assert(Math.abs(speed - expected) < 1e-6);
    return motion.walking ? "walk" : "run";
  }
  const transitions = [];
  for (let i = 0; i < 65; i++) {
    const gait = nextGait();
    if (gait !== transitions.at(-1)) transitions.push(gait);
  }
  assert.deepEqual(transitions, ["run", "walk", "idle"]);
  host.me.p[2] -= 30;
  assert.equal(nextGait(), "run");
});

test("seven bots use the widest available variety and fire their equipped weapons", () => {
  const slots = GAME_ASSETS.weaponSlots.map(s => s.id);
  const weapons = Object.fromEntries(GAME_ASSETS.weaponSlots.map(s => [s.id, s.asset.behavior]));
  const { host, shared } = room({ weaponSlots: slots }, weapons);
  host.request(EVENTS.READY);
  const equipped = new Map(bots(host).map(p => [p.id, p.slot]));
  assert.equal(equipped.size, 7);
  const counts = slots.map(slot => bots(host).filter(p => p.slot === slot).length);
  assert(Math.max(...counts) - Math.min(...counts) <= 1);
  assert(bots(host).every(p => slots.includes(p.slot) && p.botAmmo === weapons[p.slot].magazineSize));
  assert.equal(host.me.slot, host.rules.defaultWeaponSlot);

  const fired = new Map();
  host.hooks.onShot = shot => {
    fired.set(shot.actor, shot.slot);
    if (weapons[shot.slot].projectile === "grenade") {
      const projectile = host.state.projectiles.at(-1);
      assert.deepEqual([projectile.actor, projectile.slot, projectile.type], [shot.actor, shot.slot, "grenade"]);
    }
  };
  for (let i = 0; i < 35; i++) { shared.now += 100; host.tick(); }
  assert.deepEqual(fired, equipped);
});

test("a respawning bot picks another enabled weapon when equally represented and refills its magazine", () => {
  const weapons = { 2: gun, 3: gun, 8: { ...gun, magazineSize: 7 } };
  const { host, shared } = room({ maxPlayers: 2, weaponSlots: [3, 8] }, weapons);
  host.request(EVENTS.READY);
  const bot = bots(host)[0], previous = bot.slot;
  bot.botAmmo = 0;
  host.kill(bot, host.me);
  const spawn = host.hooks.spawn;
  host.hooks.spawn = () => null;
  shared.now += host.rules.respawnMs; host.tick();
  assert.deepEqual([bot.life, bot.death.slot, bot.slot, bot.botAmmo], [1, previous, previous, 0]);
  host.hooks.spawn = spawn; host.tick();
  assert.deepEqual(new Set([previous, bot.slot]), new Set([3, 8]));
  assert.equal(bot.botAmmo, weapons[bot.slot].magazineSize);
  assert.equal(host.me.slot, 3);
});

test("solo deployment starts a round; humans take seats and vacated seats refill", () => {
  const { shared, host } = room();
  assert.equal(host.state.phase, "waiting");
  assert.equal(bots(host).length, 0);
  host.request(EVENTS.READY);
  const initial = bots(host);
  assert.equal(host.state.phase, "playing");
  assert.equal(initial.length, 7);
  assert.equal(new Set(initial.map(p => p.id)).size, 7);
  assert.equal(new Set(initial.map(p => p.name)).size, 7);
  assert(initial.every(p => p.name.endsWith(" (bot)") && p.name !== BOT_NAME && p.ready && p.hp === 100 && p.life === 1));
  assert.equal(host.me.name, "Player");
  initial[0].kills = 3;
  shared.members.push({ id: 2, name: "Guest" });
  host.membersChanged();
  assert.equal(bots(host).length, 6);
  assert.equal(host.state.players[initial[0].id].kills, 3);
  assert.equal(host.state.players[2].kills, 0);
  for (let id = 3; id <= 8; id++) shared.members.push({ id, name: "Guest" });
  host.membersChanged();
  assert.equal(bots(host).length, 0);
  shared.members.pop(); host.membersChanged(); host.tick();
  assert.equal(bots(host).length, 1);
  assert.equal(bots(host)[0].hp, 100);
});

test("humans and bots can eliminate each other and receive their own scoreboard and feed entries", () => {
  const { shared, host } = room({ maxPlayers: 2, roundMs: 30000 });
  host.request(EVENTS.READY);
  const human = host.me, bot = bots(host)[0];
  host.hooks.hitboxes.trace = (_from, _ray, _players, shooter) =>
    ({ id: shooter === human.id ? bot.id : human.id, distance: 2, headshot: false });
  shared.now += host.rules.protectionMs + 1;
  for (let i = 0; i < 3; i++) {
    shared.now += gun.fireCooldownMs;
    host.request(EVENTS.FIRE, { slot: human.slot, life: human.life, direction: [0, 0, -1], seed: 12 });
  }
  assert.deepEqual([human.kills, bot.deaths, bot.hp], [1, 1, 0]);
  const botName = bot.name;
  assert.deepEqual([host.state.feed.at(-1).killer, host.state.feed.at(-1).victim], ["Player", botName]);

  shared.now += host.rules.respawnMs + 1; host.tick();
  assert.equal(bot.life, 2);
  assert.equal(bot.name, botName);
  for (let i = 0; i < 120 && human.hp > 0; i++) {
    shared.now += 100; host.tick();
  }
  assert.deepEqual([bot.kills, human.deaths, human.hp], [1, 1, 0]);
  assert.deepEqual([host.state.feed.at(-1).killer, host.state.feed.at(-1).victim], [botName, "Player"]);
});

test("an in-flight grenade keeps its original bot's name when another bot takes the seat", t => {
  let roll = 0;
  t.mock.method(Math, "random", () => roll);
  const grenade = { ...gun, projectile: "grenade", damage: 200 };
  const { host, shared } = room({ maxPlayers: 2 }, { 3: grenade });
  host.request(EVENTS.READY);
  const original = bots(host)[0];
  assert(host.resolveShot(original, { slot: 3, life: original.life, round: 1, seed: 1, direction: [0, 0, -1] }, shared.now));
  shared.members.push({ id: 2, name: "Guest" }); host.membersChanged();
  shared.members.pop(); roll = .9; host.membersChanged(); host.tick();
  const replacement = bots(host)[0];
  assert.equal(replacement.id, original.id);
  assert.notEqual(replacement.name, original.name);
  host.hooks.hitboxes.trace = (_origin, _ray, _players, ignored) => {
    assert.notEqual(ignored, replacement.id);
    return { id: replacement.id, distance: 0 };
  };
  shared.now += host.rules.protectionMs + 1; host.tick();
  assert.deepEqual([replacement.kills, replacement.deaths], [0, 1]);
  assert.deepEqual([host.state.feed.at(-1).killer, host.state.feed.at(-1).victim], [original.name, replacement.name]);
});

test("only the current host simulates bots; bot lives and scores survive handoff and map rotation", () => {
  const { shared, host, connect } = room({ weaponSlots: [3, 8] }, { 3: gun, 8: { ...gun, magazineSize: 5 } });
  shared.members.push({ id: 2, name: "Next host" });
  host.membersChanged(); host.request(EVENTS.READY);
  host.receive(EVENTS.MAP_READY, { map: "a", round: 1 }, 2);
  host.receive(EVENTS.READY, { round: 1 }, 2);
  const bot = bots(host).find(p => p.slot === 8);
  bot.kills = 4; bot.hp = 72; bot.botAmmo = 1;
  const peer = connect(2);
  peer.receive(EVENTS.SNAPSHOT, host.state, 1);
  peer.mapReady("a", 1);
  const before = structuredClone(peer.state.players);
  shared.now += 200; peer.tick();
  assert.deepEqual(peer.state.players, before);
  shared.host = 2; shared.members.shift();
  peer.membersChanged(); peer.tick();
  const carried = peer.state.players[bot.id];
  assert.equal(bots(peer).length, 7);
  assert.equal(carried.name, bot.name);
  assert.deepEqual([carried.kills, carried.hp, carried.life, carried.slot, carried.botAmmo], [4, 72, bot.life, 8, 1]);
  shared.now += 120; peer.tick();
  assert(carried.seq > before[bot.id].seq);
  shared.now += config.rules.roundMs;
  peer.tick(); assert.equal(peer.state.phase, "ended");
  shared.now += config.rules.intermissionMs;
  peer.tick(); assert.equal(peer.state.phase, "loading");
  peer.tick(); assert(bots(peer).every(p => p.hp === 0));
  peer.mapReady("b", 2); peer.tick();
  assert.equal(peer.state.phase, "playing");
  assert.equal(peer.state.players[bot.id].name, bot.name);
  assert(bots(peer).every(p => p.loadedRound === 2 && p.hp === 100 && p.kills === 0));
});

test("bots respect cover, magazine size and reload time across a host change", () => {
  const bot = { id: 10, name: BOT_NAME, p: [0, 1.75, 0], hp: 100, yaw: 0, seq: 0 };
  const opponent = { id: 1, p: [0, 1.75, -6], hp: 100 };
  let visible = false, brain = createBotBrain(bot, gun);
  const hooks = { botRoute: () => [], wallDistance: () => visible ? Infinity : 1 };
  const step = () => stepBot(bot, brain, [bot, opponent], .1, hooks, gun);
  for (let i = 0; i < 30; i++) assert.equal(step(), null);
  visible = true;
  let shots = 0;
  for (let i = 0; i < 30 && shots < 2; i++) if (step()) shots++;
  assert.equal(shots, 2); assert.equal(bot.botAmmo, 0);
  for (let i = 0; i < 7; i++) assert.equal(step(), null);
  brain = createBotBrain(bot, gun);
  for (let i = 0; i < 12; i++) assert.equal(step(), null);
  assert.equal(bot.botAmmo, 0);
  assert(Array.from({ length: 6 }, step).some(Boolean));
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
