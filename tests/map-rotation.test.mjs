import test from "node:test";
import assert from "node:assert/strict";
import { MultiplayerSession } from "../engine/session.js";
import { EVENTS, initialRound, roundProperties, validSnapshot } from "../engine/rules.js";
import { resolveGameConfig } from "../engine/config.js";
import { GAME_CONFIG } from "../special-strike-multiplayer/gameConfig.js";
import { PhotonNetwork, publicRooms } from "../engine/network.js";

// In-memory Photon transport, with queued reliable events and durable room
// properties independent of the host. No production rooms or credentials used.
function room({ start = "office", maps = ["office", "assault", "train"], count = 2, now = 10000 } = {}) {
  const config = { maps: { defaultId: start, items: maps.map(id => ({ id })) },
    rules: { roundMs: 5000, intermissionMs: 120, mapLoadTimeoutMs: 500, scoreLimit: 2 } };
  const clients = new Map(), queue = [];
  let properties = initialRound(start);
  const host = () => clients.get(Math.min(...clients.keys()));
  function flush() {
    let limit = 10000;
    while (queue.length) {
      assert.ok(--limit, "transport must settle");
      const { id, code, data, sender } = queue.shift();
      clients.get(id)?.session.receive(code, data, sender);
    }
  }
  function join(id) {
    const events = { shots: [], impacts: [], spawns: [] };
    const network = {
      id, joined: true, get hostId() { return Math.min(...clients.keys()); },
      get roundState() { return structuredClone(properties); },
      actors: () => [...clients.keys()].map(id => ({ id, name: `Player ${id}` })),
      now: () => now >>> 0,
      publishRound(state) {
        assert.equal(id, network.hostId);
        if (state.revision > properties.revision) properties = roundProperties(state);
      },
      send(code, data, options = {}) {
        for (const other of options.targetActors || clients.keys()) {
          if (other !== id) queue.push({ id: other, code, data: structuredClone(data), sender: id });
        }
      }
    };
    const session = new MultiplayerSession(network, {
      hitboxes: { sync() {}, trace() {}, samples() { return []; }, shot() {} },
      weapons: { 3: { fireCooldownMs: 100, damage: 20, spread: 0, pellets: 1 } },
      spawn(id) {
        assert.ok(session.mapLoaded, "spawn requires the host's new arena");
        events.spawns.push({ map: session.state.map, round: session.state.round, id });
        return { p: [id * 2, 1.75, session.state.round * 20], yaw: 0 };
      },
      wallDistance: () => Infinity,
      onShot: shot => events.shots.push(shot), onImpact: impact => events.impacts.push(impact)
    }, config);
    const client = { session, network, events };
    clients.set(id, client);
    for (const { session } of clients.values()) session.membersChanged();
    session.request(EVENTS.HELLO); flush();
    return client;
  }
  function step(ms = 0) {
    now = (now + ms) >>> 0;
    for (const { session } of clients.values()) session.tick();
    flush();
  }
  function load(id) {
    const s = clients.get(id).session;
    s.mapReady(s.state.map, s.state.round); flush();
  }
  function deploy(id) { clients.get(id).session.request(EVENTS.READY); flush(); }
  function startAll() {
    for (const id of clients.keys()) { load(id); deploy(id); }
    step();
    assert.equal(host().session.state.phase, clients.size >= 2 ? "playing" : "waiting");
  }
  function endRound() {
    host().session.me.kills = config.rules.scoreLimit;
    step();
    assert.equal(host().session.state.phase, "ended");
  }
  function rotate() { endRound(); step(config.rules.intermissionMs); assert.equal(host().session.state.phase, "loading"); }
  function leave(id) {
    clients.get(id).network.joined = false; clients.delete(id);
    for (const { session } of clients.values()) session.membersChanged();
    flush();
  }
  for (let id = 1; id <= count; id++) join(id);
  return { clients, config, host, join, step, flush, load, deploy, startAll, endRound, rotate, leave,
    get now() { return now; }, get properties() { return properties; }, queue };
}

test("cycles from the selected map, resets scores and retains the same players and selections", () => {
  const r = room({ start: "assault" }); r.startAll();
  const h = r.host().session;
  h.me.slot = 4;
  for (const expected of ["train", "office", "assault", "train"]) {
    const round = h.state.round;
    r.endRound();
    assert.equal(h.state.nextMap, expected);
    r.step(r.config.rules.intermissionMs - 1);
    assert.equal(h.state.phase, "ended");
    assert.equal(h.me.kills, 2);
    r.step(1);
    assert.equal(h.state.round, round + 1);
    assert.equal(r.properties.map, expected);
    assert.equal(h.state.phase, "loading");
    assert.ok(Object.values(h.state.players).every(p => p.ready && !p.hp && !p.kills && !p.deaths));
    r.load(1); r.load(2); r.step();
    assert.equal(h.state.phase, "playing");
    assert.equal(h.state.started, r.now);
    assert.equal(h.me.slot, 4);
    for (const { session } of r.clients.values()) {
      assert.equal(session.state.map, expected);
      assert.equal(session.state.round, round + 1);
      assert.ok(Object.values(session.state.players).every(p => p.hp === 100));
      assert.ok(validSnapshot(session.state, null, session));
    }
  }
});

test("timer expiration rotates just like the score limit", () => {
  const r = room(); r.startAll(); r.step(r.config.rules.roundMs);
  assert.equal(r.host().session.state.phase, "ended");
  assert.equal(r.host().session.state.nextMap, "assault");
});

test("waiting for an opponent does not rotate or run the round timer", () => {
  const r = room({ count: 1 }); r.startAll(); r.step(100000);
  assert.equal(r.host().session.state.round, 1);
  assert.equal(r.host().session.state.phase, "waiting");
});

test("all deployed players must load; lobby visitors do not delay the next round", () => {
  const r = room(); r.startAll(); r.join(3); r.rotate();
  r.load(1); r.step(100);
  assert.equal(r.host().session.state.phase, "loading");
  assert.ok(Object.values(r.host().session.state.players).every(p => p.hp === 0));
  r.load(2); r.step();
  assert.equal(r.host().session.state.phase, "playing");
  assert.equal(r.host().session.state.players[3].hp, 0);
});

test("slow clients cannot stall ready players and only spawn after their current-map acknowledgement", () => {
  const r = room({ count: 3 }); r.startAll(); r.rotate();
  r.load(1); r.load(2); r.step(r.config.rules.mapLoadTimeoutMs);
  const h = r.host().session;
  assert.equal(h.state.phase, "playing");
  assert.equal(h.state.players[3].hp, 0);
  h.receive(EVENTS.MAP_READY, { map: "office", round: 1 }, 3);
  assert.equal(h.state.players[3].hp, 0);
  r.load(3);
  assert.equal(h.state.players[3].hp, 100);
  assert.equal(h.state.players[3].loadedRound, 2);
});

test("timeout with one loaded player waits for a second before starting the clock", () => {
  const r = room(); r.startAll(); r.rotate(); r.load(1); r.step(500);
  assert.equal(r.host().session.state.phase, "waiting");
  assert.equal(r.host().session.state.started, 0);
  r.load(2); r.step(30);
  assert.equal(r.host().session.state.phase, "playing");
  assert.equal(r.host().session.state.started, r.now);
});

test("loading blocks movement, firing, falls and stale combat effects", () => {
  const r = room(); r.startAll();
  const h = r.host().session, peer = r.clients.get(2);
  const oldSnapshot = structuredClone(h.state), life = h.me.life;
  r.rotate();
  const before = structuredClone(h.me.p);
  h.receive(EVENTS.POSE, { round: 2, life, seq: 5, p: [1, 1.75, 0], yaw: 0, pitch: 0, slot: 3 }, 1);
  h.receive(EVENTS.FIRE, { round: 2, life, direction: [0, 0, 1], seed: 1, slot: 3 }, 1);
  h.receive(EVENTS.FALL, { round: 2, life }, 1);
  assert.deepEqual(h.me.p, before);
  assert.equal(h.me.deaths, 0);
  assert.equal(r.host().events.shots.length, 0);
  r.load(1); r.load(2); r.step();
  peer.session.receive(EVENTS.SNAPSHOT, oldSnapshot, 1);
  assert.equal(peer.session.state.round, 2);
  const shot = { origin: [0, 1, 0], direction: [0, 0, 1], seed: 1, slot: 3 };
  peer.session.receive(EVENTS.SHOT, { round: 1, shots: [shot] }, 1);
  peer.session.receive(EVENTS.IMPACTS, { round: 1, impacts: [{ type: "surface", point: [0, 0, 0], normal: [0, 1, 0] }] }, 1);
  assert.equal(peer.events.shots.length, 0);
  assert.equal(peer.events.impacts.length, 0);
  peer.session.receive(EVENTS.SHOT, { round: 2, shots: [shot] }, 1);
  assert.equal(peer.events.shots.length, 1);
});

test("late joins load the current map even while a rotation is in progress", () => {
  const r = room(); r.startAll(); r.rotate();
  const late = r.join(3).session;
  assert.equal(late.state.map, "assault");
  assert.equal(late.state.round, 2);
  r.load(3); r.deploy(3);
  assert.equal(late.me.hp, 0);
  r.load(1); r.load(2); r.step();
  assert.equal(late.state.phase, "playing");
  assert.equal(late.me.hp, 100);
});

test("a host leaving during results retains the chosen next map and countdown", () => {
  const r = room({ count: 3 }); r.startAll(); r.endRound(); r.step(50); r.leave(1);
  assert.equal(r.host().session.state.nextMap, "assault");
  r.step(69); assert.equal(r.host().session.state.phase, "ended");
  r.step(1); assert.equal(r.host().session.state.map, "assault");
  assert.equal(r.host().session.state.round, 2);
  r.load(2); r.load(3); r.step();
  assert.equal(r.host().session.state.phase, "playing");
});

test("a newly elected host must load its own map before spawning anyone", () => {
  const r = room({ count: 3 }); r.startAll(); r.rotate(); r.load(1); r.load(3); r.leave(1);
  r.step(1000);
  assert.equal(r.host().session.state.phase, "loading");
  assert.ok(Object.values(r.host().session.state.players).every(p => p.hp === 0));
  r.load(2); r.step();
  assert.equal(r.host().session.state.round, 2);
  assert.equal(r.host().session.state.map, "assault");
  assert.equal(r.host().session.state.phase, "playing");
});

test("room checkpoint recovers a transition if the host leaves before its snapshot arrives", () => {
  const r = room({ count: 3 }); r.startAll(); r.endRound();
  // Advance host time to the transition, deliberately lose its queued snapshots.
  const h = r.host().session;
  h.state.ended = (r.now - r.config.rules.intermissionMs) >>> 0;
  h.tick(); r.queue.length = 0;
  assert.equal(r.clients.get(2).session.state.phase, "ended");
  r.leave(1);
  assert.equal(r.host().session.state.phase, "loading");
  assert.equal(r.host().session.state.map, "assault");
  r.load(2); r.load(3); r.step();
  assert.equal(r.host().session.state.round, 2);
  assert.equal(r.host().session.state.phase, "playing");
});

test("lost map acknowledgement is retried against the replacement host", () => {
  const r = room({ count: 3 }); r.startAll(); r.rotate();
  const s = r.clients.get(3).session;
  s.mapReady(s.state.map, s.state.round); r.queue.length = 0;
  r.leave(1); r.load(2); r.step(1000); r.step();
  assert.equal(r.host().session.state.players[3].loadedRound, 2);
  assert.equal(r.host().session.state.players[3].hp, 100);
});

test("Enter Match retries if the host changes before it receives the map ACK and deploy request", () => {
  const r = room({ count: 3 }); r.load(1); r.load(2);
  const s = r.clients.get(3).session;
  s.mapReady(s.state.map, s.state.round); s.request(EVENTS.READY); r.queue.length = 0;
  r.leave(1); r.step(1000); r.step(1000);
  assert.equal(r.host().session.state.players[3].ready, true);
  assert.equal(r.host().session.state.players[3].hp, 100);
});

test("one-map games restart safely and Photon server time can wrap during results", () => {
  const r = room({ maps: ["office"], now: 0xfffffff0 }); r.startAll(); r.rotate();
  assert.equal(r.host().session.state.map, "office");
  assert.equal(r.host().session.state.round, 2);
  r.load(1); r.load(2); r.step();
  assert.equal(r.host().session.state.phase, "playing");
});

test("Photon publishes the lobby map and round checkpoint together, only on transitions", () => {
  const updates = [], props = { game: "g", mode: "ffa", map: "office", roundState: initialRound("office") };
  const info = { name: "g-ROOM", playerCount: 2, maxPlayers: 8, masterClientId: 1,
    getCustomProperty: key => props[key], setCustomProperties: values => { updates.push(values); Object.assign(props, values); } };
  const config = { photon: { roomPrefix: "g-", gameId: "g" }, maps: { items: [{ id: "office" }, { id: "assault" }] } };
  const n = new PhotonNetwork({}, config);
  n.client = { myActor: () => ({ actorNr: 1 }), myRoom: () => info, isJoinedToRoom: () => true };
  const next = { ...initialRound("assault"), round: 2, revision: 3, phase: "loading", loadingAt: 50 };
  n.publishRound(next); n.publishRound(next);
  assert.equal(updates.length, 1);
  assert.equal(publicRooms([info], config)[0].map, "assault");
  assert.deepEqual(n.roundState, next);
  info.masterClientId = 2;
  n.publishRound({ ...next, revision: 4, phase: "waiting" });
  assert.equal(updates.length, 1);
});

test("snapshot validation rejects unknown maps and invalid readiness", () => {
  const r = room(); r.startAll();
  const s = r.host().session;
  assert.equal(validSnapshot({ ...s.state, map: "unknown" }, null, s), false);
  assert.equal(validSnapshot({ ...s.state, phase: "loading", nextMap: "assault" }, null, s), false);
  const bad = structuredClone(s.state); bad.players[1].loadedRound = 999;
  assert.equal(validSnapshot(bad, null, s), false);
});

test("map rotation preserves the original GAME_ID matchmaking version", () => {
  const config = resolveGameConfig(GAME_CONFIG);
  assert.equal(config.photon.appVersion, "e1ec2c8ee2c044871e6bf0e3c4c7f309");
  assert.equal(config.photon.appVersion, GAME_CONFIG.id);
  const { appVersion, ...photon } = GAME_CONFIG.photon;
  assert.equal(resolveGameConfig({ ...GAME_CONFIG, photon }).photon.appVersion, GAME_CONFIG.id);
});
