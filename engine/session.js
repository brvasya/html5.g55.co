import { RULES, validWeaponSlot } from "./config.js";
import { importEngine } from "./importEngine.js";
import { EVENTS, CHAT_COOLDOWN_MS, cleanChatText, elapsed, cleanName, validVector, validPose, validSnapshot, shotDirections, initialRound, roundProperties, validRound } from "./rules.js";
import { launchProjectile, advanceProjectile, explosionHits } from "./projectileSimulation.js";
import { BOT_NAME, roomRoster, chooseBotWeapon, createBotBrain, stepBot } from "./bots.js";

const { getProjectileSettings } = await importEngine("projectiles.js");
const { normalizeAppearance, randomAppearance, validAppearance, sameAppearance } = await importEngine("bodygroups.js");

// Rendering-independent listen-host simulation. Only the current Photon master
// assigns lives, health, kills, respawns and round state. Every client retains
// the latest snapshot so a departing master does not reset the match.
export class MultiplayerSession {
  constructor(network, hooks, config = {}) {
    if (!hooks.hitboxes || !["sync", "trace", "samples", "shot"].every(name => typeof hooks.hitboxes[name] === "function")) {
      throw new Error("Multiplayer requires native player hitboxes.");
    }
    this.rules = { ...RULES, ...config.rules };
    this.playerMovement = config.player;
    this.maps = config.maps;
    this.network = network;
    this.hooks = hooks;
    this.state = { mode: "ffa", ...(network.roundState || initialRound(config.maps.defaultId)), players: {}, feed: [],
      projectileSerial: 0, projectilesAt: this.now, projectiles: [], explosions: [] };
    this.loadedRound = 0;
    this.loadedMap = "";
    this.lastMapReady = -Infinity;
    this.readyRequested = false;
    this.lastReady = -Infinity;
    this.lastShot = new Map();
    this.lastPose = new Map();
    this.lastSequence = new Map();
    this.botBrains = new Map();
    this.lastBotStep = null;
    this.lastSnapshot = -Infinity;
    this.feedId = 0;
    this.shotEffects = [];
    this.lastEffects = -Infinity;
    this.lastChat = new Map();
    this.chatSequence = 0;
  }
  get isHost() { return this.network.id === this.network.hostId; }
  get me() { return this.state.players[this.network.id]; }
  get scoreLimit() { return this.rules.scoreLimit; }
  get now() { return this.network.now(); }
  get timeRemaining() { return this.state.phase === "waiting" ? this.rules.roundMs : Math.max(0, this.rules.roundMs - elapsed(this.now, this.state.started)); }
  get mapLoaded() { return this.loadedRound === this.state.round && this.loadedMap === this.state.map; }
  get canSimulate() { return this.mapLoaded && ["waiting", "playing"].includes(this.state.phase); }

  mapReady(map, round) {
    if (map !== this.state.map || round !== this.state.round) return;
    this.loadedMap = map; this.loadedRound = round;
    this.lastMapReady = -Infinity;
    this.acknowledgeMap();
  }

  acknowledgeMap() {
    if (!this.mapLoaded || this.me?.loadedRound === this.state.round
        || (this.lastMapReady !== -Infinity && elapsed(this.now, this.lastMapReady) < 1000)) return;
    // Retry until the host's snapshot confirms it, including after migration.
    this.lastMapReady = this.now;
    this.request(EVENTS.MAP_READY, { map: this.state.map, round: this.state.round });
  }

  resetRound() {
    this.state.feed = []; this.state.projectiles = []; this.state.explosions = []; this.state.projectilesAt = this.now;
    this.shotEffects = [];
    this.lastShot.clear(); this.lastPose.clear(); this.lastSequence.clear();
    this.botBrains.clear(); this.lastBotStep = null;
    for (const p of Object.values(this.state.players)) {
      Object.assign(p, { kills: 0, deaths: 0, hp: 0, loadedRound: 0, died: 0,
        protected: false, protectedAt: 0, motion: null, seq: -1, death: null });
    }
  }

  syncRound() {
    const next = this.network.roundState;
    if (!validRound(next, this.maps) || next.revision <= this.state.revision || next.round < this.state.round) return;
    const changedMap = next.round !== this.state.round || next.map !== this.state.map;
    Object.assign(this.state, roundProperties(next));
    if (changedMap) this.resetRound();
    if (next.phase === "ended") { this.state.projectiles = []; this.shotEffects = []; }
    this.hooks.onState?.(this.state);
  }

  membersChanged() {
    this.syncRound();
    const members = this.network.actors();
    for (const id of this.lastChat.keys()) if (!members.some(actor => actor.id === id)) this.lastChat.delete(id);
    if (!this.isHost) { this.botBrains.clear(); this.lastBotStep = null; return; }
    this.reconcilePlayers(members);
    this.feedId = Math.max(this.feedId, ...this.state.feed.map(f => f.id), 0);
    this.publish();
  }

  reconcilePlayers(members) {
    const roster = roomRoster(members, this.state.players, this.rules.maxPlayers);
    for (const p of Object.values(this.state.players)) {
      const wanted = roster.get(p.id);
      if (!wanted || Boolean(wanted.bot) !== Boolean(p.bot)) {
        // A new bot can reuse this seat while the departing player's grenade is in flight.
        for (const projectile of this.state.projectiles) {
          if (projectile.actor === p.id) projectile.ownerLeft = true;
        }
        delete this.state.players[p.id];
        this.lastShot.delete(p.id); this.lastPose.delete(p.id); this.lastSequence.delete(p.id);
        this.botBrains.delete(p.id);
      } else if (p.bot) p.name = wanted.name;
    }
    const schema = this.hooks.appearanceSchema;
    for (const actor of roster.values()) {
      if (this.state.players[actor.id]) continue;
      const makeAppearance = actor.bot ? randomAppearance : normalizeAppearance;
      this.state.players[actor.id] = {
        id: actor.id, name: cleanName(actor.name), ...(actor.bot && { bot: true }), p: [0, this.rules.playerHeight, 0], yaw: 0, pitch: 0,
        hp: 0, kills: 0, deaths: 0, ready: !!actor.bot, loadedRound: actor.bot && this.mapLoaded ? this.state.round : 0, life: 0, died: 0,
        appearance: schema ? makeAppearance(schema) : null,
        protectedAt: 0, protected: false, slot: this.rules.defaultWeaponSlot, seq: -1, death: null
      };
    }
  }

  receive(code, data, sender) {
    const actor = this.network.actors().find(a => a.id === sender);
    if (!actor) return;
    if (code === EVENTS.CHAT) {
      const text = cleanChatText(data?.text), previous = this.lastChat.get(sender);
      if (!text || !Number.isSafeInteger(data.seq) || data.seq < 1
          || (previous && (data.seq <= previous.seq || elapsed(this.now, previous.at) < CHAT_COOLDOWN_MS))) return;
      this.lastChat.set(sender, { seq: data.seq, at: this.now });
      // Identity comes from Photon, never from fields supplied in the message.
      this.hooks.onChat?.({ actor: sender, name: cleanName(actor.name), text });
      return;
    }
    if (code === EVENTS.SNAPSHOT) {
      if (sender !== this.network.hostId || this.isHost || !validSnapshot(data, this.hooks.appearanceSchema, this)
          || data.revision < this.state.revision || data.round < this.state.round) return;
      const next = structuredClone(data);
      // Movement reaches peers directly. A host snapshot can be older than a
      // pose already observed; preserve that pose, but always take host health.
      for (const p of Object.values(next.players)) {
        if (p.bot && p.botName !== undefined) {
          p.name = p.botName;
          delete p.botName;
        }
        const previous = this.state.players[p.id];
        if (!p.bot && !previous?.bot && next.round === this.state.round && next.map === this.state.map && previous?.life === p.life && previous.seq > p.seq) {
          for (const field of ["p", "yaw", "pitch", "slot", "motion", "seq"]) p[field] = previous[field];
        }
      }
      this.state = next;
      this.hooks.onState?.(this.state);
      return;
    }
    if (code === EVENTS.SHOT) {
      if (sender !== this.network.hostId || !this.canSimulate || data?.round !== this.state.round
          || !Array.isArray(data.shots) || data.shots.length > 32) return;
      for (const shot of data.shots) {
        if (validVector(shot?.origin) && validVector(shot?.direction) && Number.isInteger(shot.seed)
            && validWeaponSlot(shot.slot, this.rules)) this.hooks.onShot?.(shot);
      }
      return;
    }
    const p = this.state.players[sender];
    if (code === EVENTS.POSE && this.canSimulate && data?.round === this.state.round
        && p?.ready && p.loadedRound === this.state.round && p.hp > 0 && validPose(data, this.rules) && data.life === p.life) {
      const previous = this.lastSequence.get(sender);
      if (previous && previous.life === p.life && data.seq <= previous.seq) return;
      if (this.isHost) {
        // Generous jitter allowance, bounded horizontal travel. Physics remains
        // client simulated, not an anti-cheat or dedicated authoritative server.
        const before = this.lastPose.get(sender) ?? this.now;
        const dt = Math.max(.08, Math.min(1, elapsed(this.now, before) / 1000));
        if (Math.hypot(data.p[0] - p.p[0], data.p[2] - p.p[2]) > 14 * dt + 3) return;
      }
      this.lastSequence.set(sender, { life: p.life, seq: data.seq });
      this.lastPose.set(sender, this.now);
      Object.assign(p, { p: [...data.p], yaw: data.yaw, pitch: data.pitch, slot: data.slot, seq: data.seq });
      p.motion = data.motion ? { velocity: [...data.motion.velocity], grounded: data.motion.grounded,
        walking: data.motion.walking, reload: data.motion.reload ?? null,
        ...(data.motion.crouch == null ? {} : { crouch: data.motion.crouch }) } : null;
      this.hooks.onPose?.(p);
      return;
    }
    if (!this.isHost) return;
    if (code === EVENTS.HELLO) { this.membersChanged(); return; }
    if (!p) return;
    if (code === EVENTS.APPEARANCE) {
      // Selections index the server's loaded model, never a client-supplied URL.
      // Only this sender's appearance can change; health and life stay intact.
      const schema = this.hooks.appearanceSchema;
      if (!schema || !validAppearance(data, schema) || sameAppearance(p.appearance, data)) return;
      p.appearance = normalizeAppearance(schema, data); this.publish();
    } else if (code === EVENTS.MAP_READY && data?.map === this.state.map && data.round === this.state.round && p.loadedRound !== data.round) {
      p.loadedRound = data.round;
      if (p.ready && this.canSimulate) this.spawn(p);
      this.publish();
    } else if (code === EVENTS.READY && data?.round === this.state.round && p.loadedRound === this.state.round && !p.ready) {
      p.ready = true;
      this.reconcilePlayers(this.network.actors());
      this.tick(); this.publish();
    } else if (code === EVENTS.FIRE) this.fire(p, data);
    else if (code === EVENTS.FALL && this.canSimulate && p.ready && p.loadedRound === this.state.round
        && p.hp > 0 && data?.round === this.state.round && data.life === p.life && p.p[1] < -20) {
      this.kill(p, null); this.publish();
    }
  }

  request(code, data = {}) {
    if (code === EVENTS.READY) { this.readyRequested = true; this.lastReady = this.now; }
    if ([EVENTS.READY, EVENTS.FIRE, EVENTS.FALL].includes(code)) data = { ...data, round: this.state.round };
    if (this.isHost) this.receive(code, data, this.network.id);
    else this.network.send(code, data, { targetActors: [this.network.hostId] });
  }

  sendChat(value) {
    const text = cleanChatText(value);
    if (!text) return "Enter a message of 1–160 characters.";
    if (!this.network.joined) return "You are no longer connected to this room.";
    const previous = this.lastChat.get(this.network.id);
    if (previous && elapsed(this.now, previous.at) < CHAT_COOLDOWN_MS) return "Please wait a moment before sending again.";
    const data = { text, seq: ++this.chatSequence };
    // Photon sends to the other room members by default, without caching. Keep
    // chat separate from host snapshots so migration and new rounds retain it.
    try { this.network.send(EVENTS.CHAT, data); }
    catch { return "Message could not be sent. Please try again."; }
    this.receive(EVENTS.CHAT, data, this.network.id);
    return "";
  }

  pose(data) {
    // Aggregate poses through the master: one 10 Hz snapshot for the room,
    // instead of every player broadcasting separately to every other player.
    if (!this.canSimulate) return;
    data = { ...data, round: this.state.round };
    this.receive(EVENTS.POSE, data, this.network.id);
    if (!this.isHost) this.network.send(EVENTS.POSE, data, { targetActors: [this.network.hostId] });
  }

  spawn(p) {
    if (!this.canSimulate || p.loadedRound !== this.state.round) return false;
    const activePlayers = Object.values(this.state.players).filter(other => other.id !== p.id && other.ready && other.hp > 0);
    const pose = this.hooks.spawn(p.id, activePlayers);
    if (!pose || !validVector(pose.p)) return false;
    if (p.bot) {
      const slots = this.rules.weaponSlots.filter(slot => this.hooks.weapons[slot]);
      p.slot = chooseBotWeapon(slots, activePlayers, p.life > 0 ? p.slot : null);
      p.botAmmo = this.hooks.weapons[p.slot].magazineSize;
    }
    Object.assign(p, { p: pose.p, yaw: pose.yaw || 0, pitch: 0, hp: 100,
      life: p.life + 1, died: 0, protectedAt: this.now, protected: true, motion: null, seq: -1, death: null });
    this.lastShot.delete(p.id); this.lastPose.delete(p.id); this.lastSequence.delete(p.id);
    this.botBrains.delete(p.id);
    return true;
  }

  kill(victim, attacker, headshot = false, impact = null) {
    if (victim.hp <= 0 || !this.canSimulate) return;
    victim.death = { p: [...victim.p], yaw: victim.yaw, slot: victim.slot, appearance: victim.appearance ? structuredClone(victim.appearance) : null,
      motion: victim.motion ? structuredClone(victim.motion) : null,
      point: impact?.point || null, direction: impact?.direction || null, damage: impact?.damage || 0 };
    victim.hp = 0; victim.deaths++; victim.died = this.now;
    if (attacker && this.state.phase === "playing") attacker.kills++;
    this.state.feed.push({ id: ++this.feedId, killer: attacker?.name || impact?.cause || "Fall", victim: victim.name, headshot });
    this.state.feed = this.state.feed.slice(-5);
  }

  fire(shooter, data) {
    // One server timestamp for the entire shot. Repeated syncs below can then
    // reuse unchanged collision poses while still seeing respawns and recoil.
    const now = this.now;
    this.tick(now);
    if (this.resolveShot(shooter, data, now)) { this.tick(now); this.hooks.onState?.(this.state); }
  }

  resolveShot(shooter, data, now) {
    if (!shooter.ready || shooter.loadedRound !== this.state.round || shooter.hp <= 0 || !this.canSimulate
        || data?.round !== this.state.round || data?.life !== shooter.life
        || !validVector(data.direction) || Math.abs(Math.hypot(...data.direction) - 1) > .03
        || !Number.isInteger(data.seed)) return;
    const gun = this.hooks.weapons[data.slot];
    if (!gun || data.slot !== shooter.slot) return;
    const last = this.lastShot.get(shooter.id);
    if (last !== undefined && elapsed(now, last) < gun.fireCooldownMs * .85) return;
    this.lastShot.set(shooter.id, now);
    shooter.protected = false;
    this.hooks.hitboxes.sync(this.state.players, now);
    const direction = [...data.direction];
    const origin = [...shooter.p];
    const projectileSettings = getProjectileSettings(gun);
    if (projectileSettings) {
      if (this.state.projectiles.length >= this.rules.maxProjectiles) this.state.projectiles.shift();
      this.state.projectiles.push(launchProjectile(++this.state.projectileSerial, shooter, data.slot, direction, gun, projectileSettings));
    } else {
      // Resolve the whole volley before applying damage: a lethal early pellet
      // must not make later pellets pass through that body onto the wall.
      const hits = shotDirections(direction, gun.spread, gun.pellets, data.seed).map(ray => {
        const wall = this.hooks.wallDistance(origin, ray);
        return { ray, hit: this.hooks.hitboxes.trace(origin, ray, this.state.players, shooter.id, wall) };
      });
      for (const { ray, hit } of hits) {
        if (!hit) continue;
        if (this.state.phase !== "playing") continue;
        const target = this.state.players[hit.id];
        if (target.hp <= 0) continue;
        if (target.protected && elapsed(this.now, target.protectedAt) < this.rules.protectionMs) continue;
        const damage = gun.damage * (hit.headshot ? 2 : 1);
        if (damage >= target.hp) this.kill(target, shooter, hit.headshot, {
          point: origin.map((n, i) => n + ray[i] * hit.distance), direction: [...ray], damage
        });
        else target.hp -= damage;
      }
    }
    const effect = { actor: shooter.id, life: shooter.life, origin, direction, slot: data.slot, seed: data.seed };
    this.hooks.hitboxes.shot(effect);
    this.shotEffects.push(effect);
    this.hooks.onShot?.(effect);
    return true;
  }

  updateBots(players, now) {
    const ms = this.lastBotStep == null ? 0 : elapsed(now, this.lastBotStep);
    if (this.lastBotStep != null && ms < 100) return;
    this.lastBotStep = now;
    if (!ms) return;
    const dt = Math.min(ms, 250) / 1000;
    for (const bot of players) {
      if (!bot.bot || bot.hp <= 0) continue;
      const gun = this.hooks.weapons[bot.slot];
      if (!this.botBrains.has(bot.id)) this.botBrains.set(bot.id, createBotBrain(bot, gun, this.playerMovement));
      const direction = stepBot(bot, this.botBrains.get(bot.id), players, dt, this.hooks, gun);
      if (direction) this.resolveShot(bot, { round: this.state.round, life: bot.life, slot: bot.slot,
        direction, seed: Math.floor(Math.random() * 0x80000000) }, now);
      if (bot.kills >= this.scoreLimit) break;
    }
  }

  updateProjectiles(now) {
    const delta = Math.max(0, elapsed(now, this.state.projectilesAt) / 1000);
    this.state.projectilesAt = now;
    const remaining = [];
    for (const projectile of this.state.projectiles) {
      const impact = advanceProjectile(projectile, delta, this.state.players, (...args) => this.hooks.wallDistance(...args), this.hooks.hitboxes);
      if (!impact) { remaining.push(projectile); continue; }
      this.state.explosions.push({ id: projectile.id, p: impact.p, radius: projectile.radius, at: now });
      if (this.state.phase !== "playing") continue;
      const owner = projectile.ownerLeft ? null : this.state.players[projectile.actor];
      const attacker = owner || { id: projectile.actor, name: projectile.name, kills: 0 };
      for (const hit of explosionHits(projectile, impact, this.state.players, (...args) => this.hooks.wallDistance(...args), this.hooks.hitboxes)) {
        const target = hit.player, self = target === owner;
        if (target.protected && elapsed(now, target.protectedAt) < this.rules.protectionMs) continue;
        if (hit.damage >= target.hp) this.kill(target, self ? null : attacker, false, {
          point: hit.point, direction: hit.direction, damage: hit.damage, cause: "Explosion"
        });
        else target.hp -= hit.damage;
      }
    }
    this.state.projectiles = remaining;
    this.state.explosions = this.state.explosions.filter(e => elapsed(now, e.at) < 2000).slice(-this.rules.maxExplosions);
  }

  tick(now = this.now) {
    this.syncRound(); this.acknowledgeMap();
    if (this.readyRequested && this.mapLoaded && this.me?.loadedRound === this.state.round && !this.me.ready
        && elapsed(this.now, this.lastReady) >= 1000) this.request(EVENTS.READY);
    if (!this.isHost) return;
    const players = Object.values(this.state.players);
    if (this.mapLoaded) for (const p of players) if (p.bot) p.loadedRound = this.state.round;
    if (this.state.phase === "ended") {
      if (elapsed(now, this.state.ended) >= this.rules.intermissionMs) {
        Object.assign(this.state, { round: this.state.round + 1, revision: this.state.revision + 1,
          map: this.state.nextMap, nextMap: "", phase: "loading", loadingAt: now, started: 0, ended: 0 });
        this.resetRound(); this.publish();
      }
      return;
    }
    if (this.state.phase === "loading") {
      const deployed = players.filter(p => p.ready);
      if (this.mapLoaded && (deployed.every(p => p.loadedRound === this.state.round)
          || elapsed(now, this.state.loadingAt) >= this.rules.mapLoadTimeoutMs)) {
        // Undeployed lobby visitors never hold the match. Slow players remain
        // unspawned and can enter as soon as their current-map ACK arrives.
        const ready = deployed.filter(p => p.loadedRound === this.state.round);
        this.state.phase = ready.length >= 2 ? "playing" : "waiting";
        this.state.started = ready.length >= 2 ? now : 0;
        this.state.revision++;
        ready.forEach(p => this.spawn(p));
        this.publish();
      } else if (elapsed(now, this.lastSnapshot) >= this.rules.snapshotIntervalMs) this.publish();
      return;
    }
    // A newly elected host may still be loading. Never simulate against its
    // previous arena or respawn players until its own map is ready.
    if (!this.mapLoaded) {
      if (elapsed(now, this.lastSnapshot) >= this.rules.snapshotIntervalMs) this.publish();
      return;
    }
    if (this.shotEffects.length && (this.lastEffects === -Infinity || elapsed(now, this.lastEffects) >= this.rules.snapshotIntervalMs)) {
      this.network.send(EVENTS.SHOT, { round: this.state.round, shots: this.shotEffects.splice(0, 32) }); this.lastEffects = now;
    }
    const ready = players.filter(p => p.ready && p.loadedRound === this.state.round);
    if (this.state.phase === "waiting" && ready.length >= 2) {
      this.state.phase = "playing"; this.state.started = now; this.state.revision++;
      this.state.projectiles = []; this.state.explosions = []; this.state.projectilesAt = now;
      // Begin together with fresh lives, health and protection.
      ready.forEach(p => this.spawn(p));
      this.publish();
    }
    if (this.state.phase === "playing" && elapsed(now, this.state.started) < this.rules.roundMs
        && !players.some(p => p.kills >= this.scoreLimit)) this.updateBots(ready, now);
    this.hooks.hitboxes.sync(this.state.players, now);
    if (this.state.phase !== "ended" && (this.state.phase === "waiting" || elapsed(now, this.state.started) < this.rules.roundMs)) this.updateProjectiles(now);
    if (this.state.phase === "playing" && (
        elapsed(now, this.state.started) >= this.rules.roundMs || players.some(p => p.kills >= this.scoreLimit))) {
      const index = this.maps.items.findIndex(map => map.id === this.state.map);
      this.state.nextMap = this.maps.items[(index + 1) % this.maps.items.length].id;
      this.state.phase = "ended"; this.state.ended = now; this.state.revision++;
      this.state.projectiles = []; this.shotEffects = []; this.publish();
      return;
    }
    let changed = false;
    for (const p of players) {
      if (p.ready && p.hp <= 0 && (!p.death || elapsed(now, p.died) >= this.rules.respawnMs)) changed = this.spawn(p) || changed;
      if (p.protected && elapsed(now, p.protectedAt) >= this.rules.protectionMs) { p.protected = false; changed = true; }
    }
    if (changed || elapsed(now, this.lastSnapshot) >= this.rules.snapshotIntervalMs || this.lastSnapshot === -Infinity) this.publish();
  }

  publish() {
    if (!this.isHost) return;
    this.lastSnapshot = this.now;
    this.network.publishRound(this.state);
    const snapshot = structuredClone(this.state);
    for (const p of Object.values(snapshot.players)) {
      if (!p.bot) continue;
      p.botName = p.name;
      p.name = BOT_NAME;
    }
    this.network.send(EVENTS.SNAPSHOT, snapshot);
    this.hooks.onState?.(this.state);
  }
}
