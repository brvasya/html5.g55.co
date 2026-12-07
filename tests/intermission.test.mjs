import test from "node:test";
import assert from "node:assert/strict";
import { LocalMatch } from "../engine/session.js";

function createMatch() {
  const loads = [];
  const match = new LocalMatch({
    maps: { defaultId: "first", items: [{ id: "first" }, { id: "last" }] },
    rules: { maxPlayers: 2, intermissionMs: 2500 }
  }, {
    spawn: () => ({ p: [0, 1, 0] }),
    weapons: { 3: { magazineSize: 30 } },
    onState: state => { if (state.phase === "loading") loads.push(state.map); }
  });
  match.startRound();
  return { match, loads };
}

test("Next Map only advances a finished round, once, even at the countdown boundary", () => {
  const { match, loads } = createMatch();
  match.advanceMap();
  assert.equal(match.playing, true);
  assert.equal(match.intermissionRemaining, 0);
  match.me.kills = 4;
  match.tick(match.rules.roundMs);
  assert.equal(match.state.nextMap, "last");
  assert.equal(match.intermissionRemaining, 2500);
  assert.equal(match.me.kills, 4);
  match.tick(2499);
  match.advanceMap();
  match.advanceMap();
  match.tick(1);
  assert.deepEqual(loads, ["last"]);
  assert.equal(match.state.round, 2);
  assert.equal(match.state.nextMap, "");
  match.startRound();
  assert.equal(match.me.kills, 0);
  assert.equal(match.timeRemaining, match.rules.roundMs);
});

test("the configured countdown pauses, then rotates automatically and wraps around", () => {
  const { match, loads } = createMatch();
  for (const next of ["last", "first"]) {
    match.tick(match.rules.roundMs);
    match.tick(2499);
    match.paused = true;
    match.tick(1000);
    match.advanceMap();
    assert.equal(match.state.phase, "ended");
    assert.equal(match.intermissionRemaining, 1);
    match.paused = false;
    match.tick(1);
    match.advanceMap();
    assert.equal(match.state.phase, "loading");
    assert.equal(match.state.map, next);
    match.startRound();
  }
  assert.deepEqual(loads, ["last", "first"]);
});
