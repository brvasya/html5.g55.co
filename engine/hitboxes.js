import * as THREE from "./vendor/three.module.js";
import { createCharacterInstance } from "./characterLoader.js";
import { createCharacterHitboxes } from "./characterHitboxes.js";
import { updateSourceProceduralBones } from "./SourceProcedural.js";
import { normalizeAppearance, sameAppearance } from "./bodygroups.js";
import { playerEyeHeight } from "./playerStance.js";
import { HITSCAN_RANGE } from "./rules.js";

// Dedicated, unrendered collision rigs. Interpolation, menus, hidden local models and
// ragdoll disposal cannot move or freeze the authoritative collision skeletons.
export function createPlayerHitboxes({ models, appearanceSchema, weaponSlots, rules, movement, traceRagdoll }) {
  const rigs = new Map(), modelsById = new Map(models.map(entry => [entry.schema.model, entry]));
  const holdTypes = new Map(weaponSlots.map(slot => [slot.id, slot.asset.holdType]));
  const ray = new THREE.Ray();
  function remove(id) {
    const rig = rigs.get(id); if (!rig) return;
    rig.animator.dispose();
    const skeletons = new Set(); rig.model.traverse(object => { if (object.isSkinnedMesh) skeletons.add(object.skeleton); });
    skeletons.forEach(skeleton => skeleton.dispose()); rigs.delete(id);
  }
  function sync(players, now) {
    for (const [id] of rigs) if (!players[id] || players[id].hp <= 0) remove(id);
    for (const player of Object.values(players)) {
      if (player.hp <= 0) continue;
      const appearance = normalizeAppearance(appearanceSchema, player.appearance);
      let rig = rigs.get(player.id);
      if (rig && (rig.life !== player.life || !sameAppearance(rig.appearance, appearance))) { remove(player.id); rig = null; }
      if (!rig) {
        const entry = modelsById.get(appearance.model);
        const { model, animator } = createCharacterInstance(entry.template, entry.asset, appearance.bodygroups, movement, 1.9 * rules.playerHeight / 1.75);
        const root = new THREE.Group(); root.add(model);
        animator.setHoldType?.(holdTypes.get(player.slot));
        if (animator.snap) animator.snap(player); else animator.update(0, player);
        rig = { root, model, animator, appearance, life: player.life, at: now, pose: {}, dirty: true,
          hitboxes: createCharacterHitboxes(model, entry.template) };
        rigs.set(player.id, rig);
      }
      const pose = rig.pose, motion = player.motion, velocity = motion?.velocity;
      if (!rig.dirty && rig.at === now && pose.slot === player.slot
          && pose.x === player.p[0] && pose.y === player.p[1] && pose.z === player.p[2]
          && pose.yaw === player.yaw && pose.pitch === player.pitch
          && pose.vx === velocity?.[0] && pose.vy === velocity?.[1] && pose.vz === velocity?.[2]
          && pose.grounded === motion?.grounded && pose.walking === motion?.walking
          && pose.crouch === motion?.crouch && pose.reload === motion?.reload) continue;
      const delta = Math.max(0, (now - rig.at) | 0) / 1000;
      rig.at = now;
      rig.dirty = false;
      Object.assign(pose, { slot: player.slot, x: player.p[0], y: player.p[1], z: player.p[2],
        yaw: player.yaw, pitch: player.pitch, vx: velocity?.[0], vy: velocity?.[1], vz: velocity?.[2],
        grounded: motion?.grounded, walking: motion?.walking, crouch: motion?.crouch, reload: motion?.reload });
      rig.root.position.set(player.p[0], player.p[1] - playerEyeHeight(player.motion, rules), player.p[2]);
      rig.root.rotation.y = player.yaw + Math.PI;
      rig.animator.setHoldType?.(holdTypes.get(player.slot));
      rig.animator.update(delta, player);
      updateSourceProceduralBones(rig.model); rig.hitboxes.update();
    }
  }
  return {
    sync,
    trace(origin, direction, players, shooter, maxDistance = HITSCAN_RANGE) {
      ray.origin.fromArray(origin); ray.direction.fromArray(direction);
      let hit = null, nearest = Math.min(HITSCAN_RANGE, maxDistance);
      for (const [id, rig] of rigs) {
        const player = players[id];
        if (id === shooter || !player || player.hp <= 0 || player.life !== rig.life) continue;
        const candidate = rig.hitboxes.trace(ray, nearest);
        if (candidate) { nearest = candidate.distance; hit = { ...candidate, id }; }
      }
      // The same nearest contact stops a pellet or detonates a flying grenade.
      return traceRagdoll?.(origin, direction, nearest) ?? hit;
    },
    samples(id, from) { return rigs.get(id)?.hitboxes.samples(from) || []; },
    shot(shot) {
      const rig = rigs.get(shot.actor);
      if (rig && rig.life === shot.life) { rig.animator.trigger?.("fire"); rig.dirty = true; }
    },
    clear() { for (const id of rigs.keys()) remove(id); }
  };
}
