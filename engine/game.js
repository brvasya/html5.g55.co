import { botName, onLanguageChange } from "./i18n.js?v=controls1";
import { importEngine } from "./importEngine.js";
import * as sourceMaterials from "./SourceMaterials.js";
import { createMatchActors } from "./actors.js?v=view3";
import { createThirdPersonCamera } from "./thirdPerson.js";
import { createPlayerHitboxes } from "./hitboxes.js";
import { HITSCAN_RANGE } from "./rules.js";
import { createWeaponMenu } from "./weaponMenu.js?v=lang2";

const MAX_RENDER_PIXELS = 960 * 540;

export async function createGame(hooks, config) {
  const { assets, rules, player: movement } = config;
  const [THREE, { createPlayer }, { createWeaponSystem }, { createMapWorld }, { createHud },
    { createSounds }, { createTouchControls }, { createPlayerSpawns }, { createProjectiles },
    { createCharacterPreview }, { createWorldMuzzleFlashes }, { createImpactParticles }, { createBulletHoles }] = await Promise.all([
    importEngine("vendor/three.module.js"), importEngine("player.js"), importEngine("weapon.js?v=controls1"),
    importEngine("mapManager.js"), importEngine("hud.js?v=lang2"), importEngine("sounds.js"), importEngine("touchControls.js?v=lang2"),
    importEngine("spawnPoints.js"), importEngine("projectiles.js"),
    importEngine("characterPreview.js"),
    importEngine("muzzleFlash.js"), importEngine("impactParticles.js"), importEngine("bulletHoles.js")
  ]);
  hooks.progress?.(5);
  const scene = new THREE.Scene(), weaponScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, .02, 500);
  const weaponCamera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .001 * .0254, 100 * .0254);
  const weaponRoot = new THREE.Group(); weaponRoot.scale.setScalar(.0254); weaponScene.add(weaponRoot);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1, Math.sqrt(MAX_RENDER_PIXELS / (innerWidth * innerHeight)))); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = false; renderer.autoClear = false;
  document.body.appendChild(renderer.domElement);
  const world = createMapWorld({ THREE, scene, maps: config.maps });
  const player = createPlayer({ THREE, camera, colliders: world.colliders, lockTarget: renderer.domElement, config: movement });
  const shoulder = config.thirdPerson ? createThirdPersonCamera({ THREE, eye: camera,
    colliders: world.colliders, playerHeight: rules.playerHeight }) : null;
  let useThirdPerson = !!shoulder && hooks.startThirdPerson === true;
  const sounds = createSounds(config.sounds);
  const hud = createHud();
  const weapon = createWeaponSystem({ THREE, weaponScene: weaponRoot, worldScene: scene,
    isThirdPerson: () => useThirdPerson,
    handsAsset: assets.hands, weaponSlots: assets.weaponSlots, onDeployStart: () => sounds.playDeploy(),
    onReloadStart: () => sounds.playReload(), onShootSecondaryStart: () => sounds.playReload() });
  weapon.rig.addEventListener("childadded", ({ child }) => applyViewLighting(child));
  const weapons = Object.fromEntries(assets.weaponSlots.map(s => [s.id, { ...s.asset.behavior }]));
  const projectiles = createProjectiles({ THREE, scene, weaponSlots: assets.weaponSlots });
  const muzzleEffects = createWorldMuzzleFlashes({ THREE, scene, capacity: rules.maxPlayers - 1 });
  const impacts = createImpactParticles({ THREE, scene, camera });
  const bulletHoles = createBulletHoles({ THREE, scene });
  const seenExplosions = new Set();
  let projectileRound = null;
  const traces = [];
  const tracerStart = new THREE.Vector3();
  const raycaster = new THREE.Raycaster(), origin = new THREE.Vector3(), direction = new THREE.Vector3();
  const wallNormal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3(), instanceMatrix = new THREE.Matrix4();
  let ready = false, paused = true, inMatch = false, local = null, localLife = -1;
  let scoped = false, arena, actors, hitboxes;
  let mapLoad = Promise.resolve(), mapLoadId = 0;
  let lastFrame = performance.now(), frame, viewPunch = 0;
  const lightPairs = [];
  const previews = new Set();
  const touch = createTouchControls({
    inMatch: () => inMatch && !paused,
    isActive: () => inMatch && !paused && local?.hp > 0 && !hooks.isEnded(),
    setMove: (x, y) => player.setTouchMove(x, y), setFire: active => { player.setFiring(active); if (active) fire(); },
    look: (x, y) => player.addLookDelta(x, y, scoped ? .2 : .72), jump: () => player.queueJump(),
    toggleCrouch: () => { if (active()) player.toggleCrouch(); },
    reload: () => reload(), toggleScope: () => setScope(!scoped), clearScope: () => setScope(false),
    pause: () => hooks.pause(), getWeapons: () => weapon.getWeaponList(),
    switchWeapon: slot => switchWeapon(slot), getStatus: () => ({ ...weapon.getHudState(),
      crouched: player.inputState.crouched, canScope: weapon.hasScope(), scoped })
  });

  const manager = THREE.DefaultLoadingManager, previousProgress = manager.onProgress;
  // Older cached material loaders own their textures individually.
  const releaseTextures = sourceMaterials.retainSourceTextures?.();
  manager.onProgress = (url, loaded, total) => {
    previousProgress?.call(manager, url, loaded, total);
    if (total > 0) hooks.progress?.(5 + loaded / total * 90);
  };
  try {
    const models = createMatchActors({ scene, world, asset: assets.character, weaponSlots: assets.weaponSlots,
      rules, movement, localId: hooks.localId, makeLabel: label, muzzleEffects })
      .then(value => { actors = value; });
    await Promise.all([world.ready, weapon.preloadAll(), models, projectiles.ready,
      sounds.preload(assets.weaponSlots.map(slot => slot.asset.fireSound))]);
    hooks.progress?.(95);
    hitboxes = createPlayerHitboxes({ models: actors.characterModels, appearanceSchema: actors.appearanceSchema,
      weaponSlots: assets.weaponSlots, rules, movement, traceRagdoll: actors.ragdolls.trace });
    await loadMap(world.mapId);
    hooks.progress?.(99);
  } catch (error) {
    projectiles.dispose();
    bulletHoles.dispose();
    impacts.dispose();
    sounds.dispose();
    releaseTextures?.();
    throw error;
  } finally {
    manager.onProgress = previousProgress;
  }
  weapon.switchSlot(rules.defaultWeaponSlot); ready = true;
  frame = requestAnimationFrame(animate);

  // Hands can survive a map change. The rig also receives fresh material
  // clones when a new model is equipped, independently of map loading.
  function applyViewLighting(root, mapChanged = false) {
    const hook = world.lighting?.modelShader;
    if (!hook && !mapChanged) return;
    const shader = hook || THREE.Material.prototype.onBeforeCompile;
    root.traverse(object => {
      if (!object.isMesh) return;
      for (const material of [].concat(object.material)) {
        if (!material.isMeshStandardMaterial || material.onBeforeCompile === shader) continue;
        // Release cached programs and their references to the previous map's textures.
        if (mapChanged) material.dispose();
        material.onBeforeCompile = shader;
        material.needsUpdate = true;
      }
    });
  }
  function lights() {
    applyViewLighting(weapon.rig, true);
    for (const { source, copy } of lightPairs) {
      source?.removeFromParent(); source?.dispose?.();
      copy.removeFromParent(); copy.target?.removeFromParent(); copy.dispose?.();
    }
    lightPairs.length = 0;
    const l = world.lighting || {};
    const hemi = new THREE.HemisphereLight(l.hemisphereSky ?? 0xffffff, l.hemisphereGround ?? 0x666666, l.hemisphereIntensity ?? 1.5);
    const sun = new THREE.DirectionalLight(l.sunColor ?? 0xffffff, l.sunIntensity ?? 1.5);
    sun.position.set(...(l.sunPosition || [10, 30, 8]));
    for (const source of [hemi, sun]) {
      scene.add(source);
      const copy = source.clone();
      weaponScene.add(copy); if (copy.target) weaponScene.add(copy.target);
      lightPairs.push({ source, copy });
    }
    // Fixed indoor fixtures belong to the map. Only own their first-person
    // copies, so restarting a round cannot detach the originals.
    for (const fixture of l.fixtures || []) {
      const copy = fixture.clone();
      fixture.getWorldPosition(copy.position);
      weaponScene.add(copy);
      lightPairs.push({ copy });
    }
  }
  function loadMap(id) {
    ready = false;
    sounds.stopAll();
    const token = ++mapLoadId;
    player.clearMovement(); touch.reset(); setScope(false); touch.update();
    hud.setCrosshairVisible(false);
    const next = mapLoad.catch(() => {}).then(() => prepareMap(id, token));
    mapLoad = next;
    return next;
  }
  async function prepareMap(id, token) {
    if (!config.maps.items.some(m => m.id === id)) throw new Error("Unknown map.");
    local = null; localLife = -1;
    actors.clear(); hitboxes.clear();
    clearShotEffects();
    projectiles.clear(); seenExplosions.clear(); projectileRound = null;
    if (world.mapId !== id) await world.selectMap(id);
    scene.updateMatrixWorld(true);
    bulletHoles.setMap(world.map);
    actors.setMap(world.map);
    arena = createPlayerSpawns({ THREE, navigation: world.navigation, floorObjects: world.floorObjects,
      colliders: world.colliders, spawn: world.spawn, playerHeight: rules.playerHeight });
    lights(); world.resetPlayer(player);
    lastFrame = performance.now();
    ready = token === mapLoadId;
  }
  function spawn(_id, others) {
    const point = arena.getSpawnPoint(others.map(p => new THREE.Vector3(...p.p)));
    // Retry a blocked spawn on the next simulation step.
    if (!point) return null;
    return { p: [point.x, point.y + rules.playerHeight, point.z], yaw: arena.facing(point) };
  }
  function wallDistance(p, d, maxDistance = HITSCAN_RANGE, surface) {
    origin.fromArray(p); direction.fromArray(d);
    raycaster.set(origin, direction); raycaster.near = 0; raycaster.far = maxDistance;
    const hit = raycaster.intersectObjects(world.colliders, false)[0];
    if (!hit?.face) return Infinity;
    // Only hitscan impacts need the contact. Sight and projectile queries use distance alone.
    if (surface) {
      let matrix = hit.object.matrixWorld;
      if (hit.instanceId != null) {
        hit.object.getMatrixAt(hit.instanceId, instanceMatrix);
        matrix = instanceMatrix.premultiply(matrix);
      }
      wallNormal.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(matrix));
      if (wallNormal.dot(direction) > 0) wallNormal.negate();
      surface.point = hit.point.toArray();
      surface.normal = wallNormal.toArray();
    }
    return hit.distance;
  }
  function label(name, team) {
    const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 48;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = team === "Blue" ? "#75bbff" : team === "Red" ? "#ff8984" : "#fff0bd";
    ctx.font = "600 23px system-ui"; ctx.textAlign = "center";
    ctx.strokeStyle = "#000"; ctx.lineWidth = 4; ctx.lineJoin = "round";
    const texture = new THREE.CanvasTexture(canvas);
    function drawName() {
      const text = botName(name.slice(0, 20));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeText(text, 128, 32, 244);
      ctx.fillText(text, 128, 32, 244);
      texture.needsUpdate = true;
    }
    drawName();
    texture.addEventListener("dispose", onLanguageChange(drawName));
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true, depthWrite: false });
    const sprite = new THREE.Sprite(material); sprite.position.y = 2.2; sprite.scale.set(2, .375, 1);
    return sprite;
  }
  function setAppearance(appearance) {
    const index = actors.appearanceSchema.models.findIndex(entry => entry.model === appearance?.model);
    weapon.setHandsModel(Math.max(0, index));
  }
  function setState(state) {
    if (!ready) return;
    if (state.phase === "ended" && document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    const me = state.players[hooks.localId];
    actors.sync(state.players);
    if (projectileRound !== state.round) {
      clearShotEffects();
      projectiles.clear(); seenExplosions.clear(); projectileRound = state.round;
    }
    if (me) {
      if (!local || me.appearance?.model !== local.appearance?.model) setAppearance(me.appearance);
      if (me.life !== localLife && me.hp > 0) {
        // Same-tick explosions must use the new camera position.
        viewPunch = 0;
        shoulder?.reset();
        localLife = me.life; player.reset({ position: new THREE.Vector3(...me.p), yaw: me.yaw });
        weapon.resetSlots(); weapon.switchSlot(me.slot || rules.defaultWeaponSlot); setScope(false);
      }
      if (local && me.hp < local.hp) {
        sounds.playPlayerHit();
        const flash = document.getElementById("damageFlash"); flash.style.opacity = ".6";
        setTimeout(() => { flash.style.opacity = "0"; }, 160);
        if (me.hp === 0) {
          sounds.playPlayerDie(); player.clearMovement(); setScope(false);
          weapon.resetMuzzleFlash();
        }
      }
      local = { ...me };
    }
    projectiles.sync(state.projectiles);
    for (const blast of state.explosions) {
      if (seenExplosions.has(blast.id)) continue;
      seenExplosions.add(blast.id);
      const position = new THREE.Vector3(...blast.p);
      projectiles.showExplosion(position, blast.radius);
      const distance = camera.position.distanceTo(position);
      sounds.playExplosion(distance);
      viewPunch = Math.max(viewPunch, .04 * Math.max(0, 1 - distance / 18));
    }
  }
  function active(allowPicker = false) { return ready && inMatch && !paused && local?.hp > 0 && !hooks.isEnded() && !document.hidden && (allowPicker || !touch.isPickerOpen) && !touch.isPortrait(); }
  function setPaused(value) {
    paused = value; player.clearMovement(); touch.reset(); setScope(false);
    lastFrame = performance.now();
    touch.update();
    if (value) sounds.stopAll();
    if (value && document.pointerLockElement) document.exitPointerLock();
  }
  async function capture() {
    sounds.resume(true);
    lastFrame = performance.now();
    if (touch.enabled || hooks.isIntermission()) { paused = false; return true; }
    try {
      await renderer.domElement.requestPointerLock();
      if (document.pointerLockElement === renderer.domElement) { paused = false; return true; }
      // Older browsers signal completion through pointerlockchange.
      return await new Promise(resolve => {
        const done = () => { cleanup(); paused = document.pointerLockElement !== renderer.domElement; resolve(!paused); };
        const cleanup = () => { clearTimeout(timeout); document.removeEventListener("pointerlockchange", done); };
        const timeout = setTimeout(done, 1200); document.addEventListener("pointerlockchange", done);
      });
    } catch { return false; }
  }
  function setScope(pressed) {
    if (scoped === pressed || (pressed && (!active() || !weapon.hasScope()))) return;
    scoped = pressed;
    camera.fov = scoped ? (weapon.getCurrentAsset().behavior.zoomFov ?? 22) : 75;
    camera.updateProjectionMatrix();
    hud.setScope(scoped);
  }
  function equipWeapon(slot) { setScope(false); return weapon.switchSlot(slot); }
  function switchWeapon(slot) { return active(true) && equipWeapon(slot); }
  function toggleSound() {
    const muted = sounds.toggleMute(); sounds.resume(true); hooks.soundChanged?.(muted); return muted;
  }
  function reload() { if (active()) weapon.reload(); }
  function currentView(delta) {
    if (useThirdPerson && inMatch && local && !scoped) {
      return shoulder.update(player.getPose(), delta);
    }
    shoulder?.reset();
    return camera;
  }
  function fire(view) {
    if (!active()) return;
    const shot = weapon.shoot();
    if (!shot.ok) { if (shot.reason === "empty") reload(); return; }
    // Pointer events can arrive after a look change but before the next frame.
    view ??= currentView(0);
    const direction = view.getWorldDirection(new THREE.Vector3()).toArray();
    const data = { direction, slot: shot.slot, seed: (Math.random() * 0x7fffffff) | 0, life: localLife };
    if (view !== camera) data.viewOrigin = view.position.toArray();
    hooks.fire(data);
    if (!shot.ammo) reload();
  }
  function showShot(shot) {
    if (!ready) return;
    const gun = weapons[shot.slot]; if (!gun) return;
    actors.showShot(shot);
    if (shot.actor === hooks.localId) {
      sounds.playShoot(weapon.getCurrentAsset()); hud.setCrosshairFire(); viewPunch = .012;
    } else {
      const d = camera.position.distanceTo(new THREE.Vector3(...shot.origin));
      if (d < 65) sounds.playShoot(assets.weaponSlots.find(s => s.id === shot.slot).asset, Math.max(.02, .22 * (1 - d / 65)));
    }
    if (gun.projectile) return;
    for (const endpoint of shot.tracerEnds) {
      const end = new THREE.Vector3(...endpoint);
      const start = new THREE.Vector3(...shot.origin);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([start, end]), new THREE.LineBasicMaterial({ color: 0xffdf93, transparent: true, opacity: .7 }));
      // Resolve the muzzle after this frame's animation and camera transforms.
      line.visible = false;
      scene.add(line); traces.push({ line, life: .07, shot });
    }
  }
  function updateTraces(delta, thirdPerson) {
    for (let i = traces.length - 1; i >= 0; i--) {
      const trace = traces[i], shot = trace.shot;
      if (shot) {
        tracerStart.fromArray(shot.origin);
        if (shot.actor === hooks.localId && !thirdPerson) {
          if (!scoped && local?.hp > 0 && shot.life === localLife && shot.slot === weapon.getHudState().weaponSlot
              && weapon.getMuzzlePosition(tracerStart)) {
            // Match the viewmodel's screen position in the world camera while
            // preserving depth: their FOVs and near/far planes are different.
            tracerStart.applyMatrix4(weaponCamera.matrixWorldInverse);
            tracerStart.x *= weaponCamera.projectionMatrix.elements[0] / camera.projectionMatrix.elements[0];
            tracerStart.y *= weaponCamera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[5];
            tracerStart.applyMatrix4(camera.matrixWorld);
          }
        } else actors.getMuzzlePosition(shot, tracerStart);
        const positions = trace.line.geometry.attributes.position;
        positions.setXYZ(0, tracerStart.x, tracerStart.y, tracerStart.z); positions.needsUpdate = true;
        trace.line.geometry.computeBoundingSphere();
        trace.line.visible = true; trace.shot = null;
      } else trace.life -= delta;
      if (trace.life <= 0) {
        trace.line.removeFromParent(); trace.line.geometry.dispose(); trace.line.material.dispose(); traces.splice(i, 1);
      }
    }
  }
  function showImpact(impact) {
    if (impact.type === "surface") impact = bulletHoles.spawn(impact) ?? impact;
    impacts.showImpact(impact);
  }
  function clearShotEffects() {
    impacts.clear();
    bulletHoles.clear();
    for (const { line } of traces) { line.removeFromParent(); line.geometry.dispose(); line.material.dispose(); }
    traces.length = 0;
  }
  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (paused && now - lastFrame < 1000 / 30) return;
    const elapsedMs = Math.max(0, now - lastFrame); lastFrame = now;
    const delta = Math.min(.05, elapsedMs / 1000);
    if (document.hidden) return;
    // Bots, round timers and the player's weapon advance on the same gameplay clock.
    const rotate = inMatch && touch.isPortrait();
    hooks.frame?.(paused || rotate ? 0 : delta * 1000);
    if (!ready || (inMatch && paused)) return;
    if (rotate) { touch.update(); return; }
    const playing = active();
    player.update(delta, playing);
    const view = currentView(delta), thirdPerson = view !== camera;
    world.update(delta, view); touch.update(delta);
    if (playing && player.inputState.footstep) sounds.playFootstep(player.inputState.speed01);
    if (playing && player.inputState.jumped) sounds.playJump();
    if (playing && player.inputState.mouseDown) fire(view);
    weapon.update(delta, inMatch && local?.hp > 0 && !hooks.isEnded(), player.inputState);
    actors.update(delta, thirdPerson && local.hp > 0 ? getPose() : null);
    muzzleEffects.update(delta);
    projectiles.update(delta);
    impacts.update(delta);
    bulletHoles.update(delta);
    hud.update({ ...weapon.getHudState(), health: local?.hp ?? 100, timer: hooks.timerText() });
    hud.setCrosshairVisible(local?.hp > 0 && !hooks.isEnded());
    const originalPitch = view.rotation.x;
    view.rotation.x -= viewPunch; viewPunch *= Math.exp(-20 * delta);
    weaponCamera.position.copy(camera.position); weaponCamera.quaternion.copy(camera.quaternion);
    weaponRoot.position.copy(camera.position); weaponRoot.quaternion.copy(camera.quaternion);
    view.updateMatrixWorld(true); weaponRoot.updateMatrixWorld(true); weaponCamera.updateMatrixWorld(true);
    weapon.syncWorldEffects(thirdPerson ? actors.localMuzzle : null);
    updateTraces(delta, thirdPerson);
    renderer.clear(); renderer.render(scene, view);
    if (inMatch && local?.hp > 0 && !scoped && !thirdPerson) { renderer.clearDepth(); renderer.render(weaponScene, weaponCamera); }
    view.rotation.x = originalPitch;
  }
  window.addEventListener("resize", () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1, Math.sqrt(MAX_RENDER_PIXELS / (innerWidth * innerHeight))));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = weaponCamera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix(); weaponCamera.updateProjectionMatrix();
  });
  document.addEventListener("pointerlockchange", () => {
    if (inMatch && !touch.enabled && !document.pointerLockElement && !paused && !hooks.isIntermission()) hooks.pause();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { sounds.stopAll(); if (inMatch) hooks.pause(); } });
  window.addEventListener("blur", () => { player.clearMovement(); if (inMatch && !paused) hooks.pause(); });
  document.addEventListener("keydown", e => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    if (e.code === "Tab" && inMatch && !paused && !hooks.isEnded()) { e.preventDefault(); hooks.scores(true); return; }
    if (e.code === "Escape" && inMatch && !paused) { hooks.pause(); return; }
    if (!active()) return;
    player.onKeyDown(e);
    if (e.code === "KeyR") reload();
    if (/^(Digit|Numpad)[1-9]$/.test(e.code)) switchWeapon(Number(e.code.slice(-1)));
    if (e.code === "KeyM" && !e.repeat) toggleSound();
    if (e.code === "KeyV" && shoulder && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      useThirdPerson = !useThirdPerson;
      if (useThirdPerson) weapon.skipDeploy();
      hooks.viewChanged?.(useThirdPerson);
    }
    if (e.code === "KeyF" && !e.repeat) hooks.fullscreen?.();
  });
  document.addEventListener("keyup", e => { player.onKeyUp(e); if (e.code === "Tab") hooks.scores(false); });
  document.addEventListener("mousemove", e => { if (active()) player.onMouseMove(e, scoped ? .25 : 1); });
  document.addEventListener("mousedown", e => { if (!active()) return; player.onMouseDown(e); if (e.button === 0) fire(); if (e.button === 2) setScope(true); });
  document.addEventListener("mouseup", e => { player.onMouseUp(e); if (e.button === 2) setScope(false); });
  renderer.domElement.addEventListener("contextmenu", e => e.preventDefault());
  renderer.domElement.addEventListener("wheel", e => {
    if (!active()) return; e.preventDefault();
    const current = weapon.getHudState().weaponSlot;
    const slots = assets.weaponSlots.map(s => s.id), index = slots.indexOf(current);
    switchWeapon(slots[(index + (e.deltaY > 0 ? 1 : slots.length - 1)) % slots.length]);
  }, { passive: false });
  function getPose() {
    const status = weapon.getHudState(), motion = player.getMotion();
    if (!active()) { motion.velocity = [0, 0, 0]; motion.grounded = true; }
    motion.reload = status.isReloading ? status.reloadProgress : null;
    return { ...player.getPose(), slot: status.weaponSlot, motion, life: localLife };
  }
  return { weapons, hitboxes, ragdolls: actors.ragdolls, spawn, wallDistance, setState, setAppearance, showShot, showImpact,
    loadMap, capture, setPaused, toggleSound, equipWeapon,
    get equippedSlot() { return weapon.getHudState().weaponSlot; },
    botRoute: (from, to) => arena.route(from, to),
    appearanceSchema: actors.appearanceSchema,
    createCharacterPreview(container) {
      const preview = createCharacterPreview({ THREE, container, models: actors.characterModels, movement,
        schema: actors.appearanceSchema, worldWeapons: actors.worldWeapons, defaultWeaponSlot: rules.defaultWeaponSlot });
      previews.add(preview); return preview;
    },
    createWeaponMenu(grid, onSelect) {
      const menu = createWeaponMenu({ THREE, grid, slots: assets.weaponSlots, worldWeapons: actors.worldWeapons, onSelect });
      previews.add(menu); return menu;
    },
    get touch() { return touch.enabled; },
    getPose,
    enterMatch() { inMatch = true; localLife = -1; },
    leaveMatch() { inMatch = false; local = null; localLife = -1; setPaused(true); sounds.stopAll(); actors.clear(); hitboxes.clear(); projectiles.clear(); clearShotEffects(); seenExplosions.clear(); projectileRound = null; world.resetPlayer(player); },
    dispose() {
      cancelAnimationFrame(frame); sounds.dispose(); previews.forEach(preview => preview.dispose());
      clearShotEffects(); actors.dispose(); hitboxes.clear(); muzzleEffects.dispose();
      projectiles.dispose(); impacts.dispose(); bulletHoles.dispose(); releaseTextures?.();
      renderer.dispose(); renderer.domElement.remove();
    }
  };
}
