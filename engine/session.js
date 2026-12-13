import { RULES, validWeaponSlot } from "./config.js?v=vm1";
import { cleanName, HITSCAN_RANGE, isOnTeam, MODEL_TEAMS, shotDirections } from "./rules.js";
import { getProjectileSettings } from "./projectiles.js";
import { launchProjectile, advanceProjectile, explosionHits } from "./projectileSimulation.js";
import { chooseBotNames, chooseBotWeapon, createBotBrain, stepBot } from "./bots.js";
import { normalizeAppearance, randomAppearance } from "./bodygroups.js";
import { viewDirection } from "./thirdPerson.js";

export const LOCAL_PLAYER_ID = 1;
const SIMULATION_INTERVAL_MS = 100;

export class LocalMatch {
  constructor(config, hooks, { name, map = config.maps.defaultId, appearance, weaponSlot } = {}) {
    this.rules = { ...RULES, ...config.rules };
    this.startingWeaponSlot = validWeaponSlot(weaponSlot, this.rules) ? weaponSlot : this.rules.defaultWeaponSlot;
    this.maps = config.maps.items;
    this.playerMovement = config.player;
    this.hooks = hooks;
    this.now = 0;
    this.paused = false;
    this.lastStep = 0;
    this.botBrains = new Map();
    this.feedId = 0;
    this.projectileId = 0;

    const humanName = cleanName(name);
    const names = [humanName, ...chooseBotNames(humanName, this.rules.maxPlayers - 1)];
    const players = {};
    const schema = hooks.appearanceSchema;
    const selected = schema ? normalizeAppearance(schema, appearance) : null;
    this.teamModels = config.mode === "tdm" ? schema.models : null;
    const firstTeam = this.teamModels?.findIndex(model => model.model === selected.model) ?? 0;
    for (const [index, name] of names.entries()) {
      const id = LOCAL_PLAYER_ID + index, bot = id !== LOCAL_PLAYER_ID;
      const teamIndex = (firstTeam + index) % MODEL_TEAMS.length;
      const team = this.teamModels ? MODEL_TEAMS[teamIndex] : null;
      const look = bot && schema ? randomAppearance(this.teamModels?.[teamIndex] ?? schema) : selected;
      players[id] = { id, name, bot, team, appearance: look,
        p: [0, this.rules.playerHeight, 0], yaw: 0, pitch: 0, slot: bot ? this.rules.defaultWeaponSlot : this.startingWeaponSlot,
        kills: 0, deaths: 0, hp: 0, life: 0, died: 0, protected: false, death: null, motion: null };
    }
    this.state = { round: 1, map, phase: "loading", nextMap: "", started: 0, ended: 0,
      players, teamScores: null, projectiles: [], explosions: [], feed: [] };
  }

  get me() { return this.state.players[LOCAL_PLAYER_ID]; }
  get playing() { return !this.paused && this.state.phase === "playing"; }
  get timeRemaining() { return Math.max(0, this.rules.roundMs - (this.now - this.state.started)); }
  get intermissionRemaining() {
    if (this.state.phase !== "ended") return 0;
    return Math.max(0, this.rules.intermissionMs - (this.now - this.state.ended));
  }

  startRound() {
    if (this.state.phase !== "loading") return;
    this.state.phase = "playing";
    this.state.started = this.lastStep = this.now;
    if (this.teamModels) this.state.teamScores = { Blue: 0, Red: 0 };
    this.state.feed = []; this.state.projectiles = []; this.state.explosions = [];
    this.botBrains.clear();
    const players = Object.values(this.state.players);
    for (const p of players) {
      Object.assign(p, { hp: 0, kills: 0, deaths: 0, death: null, motion: null,
        slot: p.bot ? this.rules.defaultWeaponSlot : this.startingWeaponSlot });
    }
    for (const p of players) this.spawn(p);
    this.hooks.onState?.(this.state);
  }

  setAppearance(appearance) {
    const next = normalizeAppearance(this.hooks.appearanceSchema, appearance);
    if (this.teamModels && next.model !== this.me.appearance.model) {
      // Swap sides with a bot so the original team sizes and earned points survive model changes.
      const bot = Object.values(this.state.players).find(p => p.bot && p.appearance.model === next.model);
      const formerModel = this.teamModels.find(model => model.model === this.me.appearance.model);
      bot.appearance = randomAppearance(formerModel);
      [this.me.team, bot.team] = [bot.team, this.me.team];
    }
    this.me.appearance = next;
    this.hooks.onState?.(this.state);
  }

  selectWeapon(slot) {
    if (!validWeaponSlot(slot, this.rules)) return;
    this.startingWeaponSlot = this.me.slot = slot;
    this.hooks.onState?.(this.state);
  }

  pose({ p, yaw, pitch, slot, motion, life }) {
    if (!this.playing || this.me.hp <= 0 || life !== this.me.life) return;
    Object.assign(this.me, { p, yaw, pitch, slot, motion });
    if (p[1] < -25) {
      this.kill(this.me, null);
      this.hooks.onState?.(this.state);
    }
  }

  spawn(p) {
    const activePlayers = Object.values(this.state.players).filter(other => other.id !== p.id && other.hp > 0);
    const pose = this.hooks.spawn(p.id, activePlayers);
    if (!pose) return false;
    if (p.bot) {
      const slots = this.rules.weaponSlots.filter(slot => this.hooks.weapons[slot]);
      p.slot = chooseBotWeapon(slots, activePlayers, p.life > 0 ? p.slot : null);
      p.botAmmo = this.hooks.weapons[p.slot].magazineSize;
    }
    Object.assign(p, { p: pose.p, yaw: pose.yaw || 0, pitch: 0, hp: 100,
      life: p.life + 1, died: 0, protectedAt: this.now, protected: true, motion: null, death: null });
    this.botBrains.delete(p.id);
    return true;
  }

  kill(victim, attacker, headshot = false, impact = null, firingTeam = attacker?.team) {
    if (victim.hp <= 0 || !this.playing || isOnTeam(victim, firingTeam)) return;
    victim.death = { p: [...victim.p], yaw: victim.yaw, slot: victim.slot, appearance: victim.appearance ? structuredClone(victim.appearance) : null,
      motion: victim.motion ? structuredClone(victim.motion) : null,
      point: impact?.point || null, direction: impact?.direction || null, damage: impact?.damage || 0, blastRadius: impact?.blastRadius || 0 };
    victim.hp = 0; victim.deaths++; victim.died = this.now;
    if (attacker) {
      attacker.kills++;
      if (this.state.teamScores) this.state.teamScores[firingTeam]++;
    }
    this.state.feed.push({ id: ++this.feedId, killer: attacker?.name || impact?.cause || "Fall",
      killerTeam: attacker ? firingTeam : null, victim: victim.name, victimTeam: victim.team, headshot });
    this.state.feed = this.state.feed.slice(-5);
    // Other shots and detonations in this simulation tick can already hit the body.
    this.hooks.ragdolls?.onDeath(victim);
  }

  damagePlayer(target, attacker, impact, firingTeam = attacker?.team) {
    if (!this.playing || target.hp <= 0 || isOnTeam(target, firingTeam)
        || (target.protected && this.now - target.protectedAt < this.rules.protectionMs)) return;
    if (impact.damage >= target.hp) this.kill(target, attacker, impact.headshot, impact, firingTeam);
    else target.hp -= impact.damage;
    this.hooks.onImpact?.({ type: "blood", ...impact });
  }

  fire(shot) {
    if (!this.playing || this.me.hp <= 0 || this.me.life !== shot.life) return;
    this.resolveShot(this.me, shot);
    this.hooks.onState?.(this.state);
  }

  resolveShot(shooter, data) {
    const gun = this.hooks.weapons[data.slot];
    if (!gun || data.slot !== shooter.slot) return;
    shooter.protected = false;
    this.hooks.hitboxes.sync(this.state.players, this.now);
    const direction = data.viewOrigin ? viewDirection(shooter, data, this.state.players, this.hooks) : [...data.direction];
    const origin = [...shooter.p];
    const projectileSettings = getProjectileSettings(gun);
    const tracerEnds = [];
    if (projectileSettings) {
      if (this.state.projectiles.length >= this.rules.maxProjectiles) this.state.projectiles.shift();
      this.state.projectiles.push(launchProjectile(++this.projectileId, shooter, data.slot, direction, gun, projectileSettings));
    } else {
      // Resolve the whole volley before applying damage: a lethal early pellet
      // must not make later pellets pass through that body onto the wall.
      const hits = shotDirections(direction, gun.spread, gun.pellets, data.seed).map(ray => {
        const surface = this.hooks.onImpact && { type: "surface" };
        const wall = this.hooks.wallDistance(origin, ray, HITSCAN_RANGE, surface);
        const hit = this.hooks.hitboxes.trace(origin, ray, this.state.players, shooter.id, wall);
        const friendlyHit = isOnTeam(this.state.players[hit?.id], shooter.team);
        const distance = friendlyHit ? hit.distance : Math.min(HITSCAN_RANGE, wall);
        tracerEnds.push(hit?.ragdoll ? hit.point : origin.map((value, i) => value + ray[i] * distance));
        return { ray, surface, hit };
      });
      for (const { ray, surface, hit } of hits) {
        if (hit?.ragdoll) {
          if (this.hooks.ragdolls.hit(hit, ray, gun.damage) && hit.flesh) {
            this.hooks.onImpact?.({ type: "blood", point: hit.point, direction: ray, damage: gun.damage, pellets: gun.pellets });
          }
        } else if (hit) {
          this.damagePlayer(this.state.players[hit.id], shooter, {
            point: hit.point ?? origin.map((n, i) => n + ray[i] * hit.distance), direction: ray,
            damage: gun.damage * (hit.headshot ? 2 : 1), headshot: hit.headshot, pellets: gun.pellets
          });
        } else if (surface?.point) {
          this.hooks.onImpact(surface);
        }
      }
    }
    const effect = { actor: shooter.id, life: shooter.life, origin, direction, slot: data.slot, seed: data.seed, tracerEnds };
    this.hooks.hitboxes.shot(effect);
    this.hooks.onShot?.(effect);
  }

  updateBots(players, dt) {
    for (const bot of players) {
      if (!bot.bot || bot.hp <= 0) continue;
      const gun = this.hooks.weapons[bot.slot];
      if (!this.botBrains.has(bot.id)) this.botBrains.set(bot.id, createBotBrain(bot, gun, this.playerMovement));
      const direction = stepBot(bot, this.botBrains.get(bot.id), players, dt, this.hooks, gun);
      if (direction) this.resolveShot(bot, { slot: bot.slot,
        direction, seed: Math.floor(Math.random() * 0x80000000) });
      if (!this.playing) break;
    }
  }

  updateProjectiles(delta) {
    const remaining = [];
    for (const projectile of this.state.projectiles) {
      if (!this.playing) break;
      const impact = advanceProjectile(projectile, delta, this.state.players, this.hooks.wallDistance, this.hooks.hitboxes);
      if (!impact) { remaining.push(projectile); continue; }
      this.state.explosions.push({ id: projectile.id, p: impact.p, radius: projectile.radius, at: this.now });
      const owner = this.state.players[projectile.actor];
      for (const hit of explosionHits(projectile, impact, this.state.players, this.hooks.wallDistance, this.hooks.hitboxes)) {
        const attacker = hit.player === owner ? null : owner;
        this.damagePlayer(hit.player, attacker, {
          point: hit.point, direction: hit.direction, damage: hit.damage, cause: "Explosion", blastRadius: projectile.radius
        }, attacker ? projectile.team : null);
      }
      this.hooks.ragdolls?.explode(impact, projectile.radius, projectile.damage);
    }
    this.state.projectiles = this.playing ? remaining : [];
    this.state.explosions = this.state.explosions.filter(e => this.now - e.at < 2000).slice(-this.rules.maxExplosions);
  }

  endRound() {
    const index = this.maps.findIndex(m => m.id === this.state.map);
    this.state.nextMap = this.maps[(index + 1) % this.maps.length].id;
    this.state.phase = "ended";
    this.state.ended = this.now;
    this.state.projectiles = [];
  }

  advanceMap() {
    if (this.paused || this.state.phase !== "ended") return;
    this.state.round++;
    this.state.map = this.state.nextMap;
    this.state.nextMap = "";
    this.state.phase = "loading";
    this.hooks.onState?.(this.state);
  }

  tick(deltaMs) {
    if (this.paused || this.state.phase === "loading" || deltaMs <= 0) return;
    this.now += deltaMs;
    if (this.state.phase === "ended") {
      if (this.intermissionRemaining === 0) this.advanceMap();
      return;
    }
    const elapsed = this.now - this.lastStep;
    if (elapsed < SIMULATION_INTERVAL_MS && this.timeRemaining > 0) return;
    this.lastStep = this.now;
    if (this.timeRemaining > 0) {
      const players = Object.values(this.state.players);
      for (const p of players) {
        if (p.hp <= 0 && (!p.death || this.now - p.died >= this.rules.respawnMs)) this.spawn(p);
        if (p.protected && this.now - p.protectedAt >= this.rules.protectionMs) p.protected = false;
      }
      const dt = Math.min(elapsed, 250) / 1000;
      this.updateBots(players, dt);
      if (this.playing) {
        this.hooks.hitboxes.sync(this.state.players, this.now);
        this.updateProjectiles(dt);
      }
    } else this.endRound();
    this.hooks.onState?.(this.state);
  }
}
