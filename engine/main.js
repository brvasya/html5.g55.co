import { resolveGameConfig, validWeaponSlot } from "./config.js";
import { LocalMatch, LOCAL_PLAYER_ID } from "./session.js";
import { cleanName } from "./rules.js";
import { createGame } from "./game.js";
import { createPlayerCustomization } from "./customization.js";
import { formatRoundTime, mountGameUI } from "./ui.js";
import { createKillFeed } from "./killFeed.js";
import { createScoreboard } from "./scoreboard.js";
import { createPreloader } from "./preloader.js";

export async function startGame(definition, preloader = createPreloader()) {
  const config = resolveGameConfig(definition), { rules } = config;
  preloader.setThumbnail(config.ui.preloaderThumbnail);
  mountGameUI(config);
  const ui = Object.fromEntries(["Menu", "Setup", "Name", "Map", "Play", "Quit", "Sound", "Fullscreen", "Notice", "Feed",
    "Scores", "ScoreHint", "ScoreActions", "NextMap"].map(key => [key, document.getElementById("mp" + key)]));
  const feed = createKillFeed(ui.Feed);
  const updateScoreboard = createScoreboard(config.mode, LOCAL_PLAYER_ID);
  let settings = {}, lastStored = null;
  function readSettings() {
    try {
      const raw = localStorage.getItem(config.settingsKey);
      if (raw !== lastStored) {
        const saved = JSON.parse(raw);
        settings = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
        lastStored = raw;
      }
    } catch { /* Keep the current settings if the stored record is unavailable. */ }
    return settings;
  }
  function updateSettings(edit) {
    // Apply the edit to the latest record in case another tab saved a change.
    edit(readSettings());
    try {
      const raw = JSON.stringify(settings);
      localStorage.setItem(config.settingsKey, raw);
      lastStored = raw;
    } catch { /* The edit still applies for this session. */ }
  }
  const mapName = id => config.maps.items.find(map => map.id === id)?.name || "";
  const saved = readSettings();
  const savedSlot = saved.weaponSlot;
  let startingSlot = validWeaponSlot(savedSlot, rules) ? savedSlot : rules.defaultWeaponSlot;
  let game, customization, weaponMenu, match, loadingRound = 0, capturing = false, captureAttempt = 0, scoreHeld = false;
  ui.Menu.setAttribute("inert", "");
  ui.Name.value = typeof saved.name === "string" && saved.name ? saved.name : config.defaultName;

  function showNotice(text) {
    ui.Notice.textContent = text; ui.Notice.hidden = !text;
  }
  function updateMenu() {
    ui.Setup.hidden = !!match; ui.Quit.hidden = !match;
    ui.Play.textContent = match ? "Resume" : "Play";
    ui.Play.disabled = !game || capturing;
    ui.Name.disabled = ui.Map.disabled = !game || capturing;
  }
  const isIntermission = () => match?.state.phase === "ended";
  function scores(show) {
    scoreHeld = show && match?.state.phase === "playing";
    const loadingNext = match?.state.phase === "loading" && match.state.round > 1;
    ui.Scores.hidden = !ui.Menu.hidden || !(scoreHeld || isIntermission() || loadingNext);
  }
  function menuWeaponSlot() {
    if (match?.state.phase !== "playing") return startingSlot;
    return match.me.hp > 0 ? game.equippedSlot : match.me.slot;
  }
  function menu(visible, notice = "") {
    ui.Menu.hidden = !visible; document.body.classList.toggle("main-menu-active", visible);
    showNotice(notice);
    if (match) match.paused = visible;
    if (visible) { game?.setPaused(true); if (game) ui.Play.focus(); }
    customization?.setVisible(visible);
    weaponMenu?.setVisible(visible, menuWeaponSlot());
    scores(false);
  }
  function pause() {
    captureAttempt++; capturing = false;
    updateMenu(); menu(true);
  }
  function endMatch(message) {
    captureAttempt++; capturing = false; match = null; loadingRound = 0;
    game.leaveMatch(); feed.reset();
    updateMenu(); menu(true, message);
  }
  async function loadRound(current) {
    const { round, map } = current.state;
    if (loadingRound === round) return;
    loadingRound = round;
    try {
      updateMenu();
      // Request pointer lock during the Next Map click, before waiting for the map.
      const [captured] = await Promise.all([round === 1 || game.capture(), game.loadMap(map)]);
      if (match !== current) return;
      if (current.paused) game.setPaused(true);
      else if (!captured) pause();
      loadingRound = 0; current.startRound();
    } catch (error) {
      if (match === current) endMatch(`Could not load ${mapName(map)}. ${error.message}`);
    }
  }
  function updateState(state) {
    updateScoreboard(state);
    ui.ScoreActions.hidden = state.phase !== "ended";
    ui.ScoreHint.textContent = state.phase === "ended" ? `Up next · ${mapName(state.nextMap)}`
      : state.phase === "loading" ? `Loading ${mapName(state.map)}…` : `Round ${state.round}`;
    if (state.phase === "loading") { void loadRound(match); scores(scoreHeld); return; }
    game.setState(state);
    scores(scoreHeld); feed.kills(state.feed, state.round, match.now);
  }
  function timerText() {
    if (match?.state.phase === "ended") return "ROUND OVER";
    if (match?.state.phase === "loading") return "LOADING";
    return formatRoundTime(match?.timeRemaining ?? rules.roundMs);
  }
  function frame(deltaMs) {
    if (!match || match.paused) return;
    if (match.playing && match.me.hp > 0) match.pose(game.getPose());
    match.tick(deltaMs);
    feed.update(match.now);
    const { state, me, now } = match;
    let notice = "";
    if (state.phase === "loading") notice = `Loading ${mapName(state.map)}…`;
    else if (state.phase === "playing" && me.hp <= 0) notice = `Respawning in ${Math.max(1, Math.ceil((rules.respawnMs - (now - me.died)) / 1000))}…`;
    else if (state.phase === "playing" && me.protected) notice = "Spawn protection · Firing ends protection";
    showNotice(notice);
    if (state.phase === "ended") {
      const label = `Next Map (${Math.ceil(match.intermissionRemaining / 1000)}s)`;
      if (ui.NextMap.textContent !== label) ui.NextMap.textContent = label;
    }
  }
  ui.NextMap.onclick = () => match?.advanceMap();
  ui.Play.onclick = async () => {
    if (!game || capturing) return;
    const attempt = ++captureAttempt;
    capturing = true; updateMenu();
    try {
      // Pointer lock needs the original click, including when the chosen map still needs building.
      const captured = await game.capture();
      if (attempt !== captureAttempt) { if (!ui.Menu.hidden) game.setPaused(true); return; }
      if (!captured) { game.setPaused(true); showNotice(`Click ${match ? "Resume" : "Play"} to capture the mouse. If embedded, open the game in a new tab.`); return; }
      if (!match) {
        const name = cleanName(ui.Name.value);
        ui.Name.value = name;
        updateSettings(settings => { settings.name = name; });
        match = new LocalMatch(config, { appearanceSchema: game.appearanceSchema, hitboxes: game.hitboxes, ragdolls: game.ragdolls,
          weapons: game.weapons, spawn: game.spawn, wallDistance: game.wallDistance, botRoute: game.botRoute,
          onState: updateState, onShot: game.showShot, onImpact: game.showImpact },
          { name, map: ui.Map.value, appearance: customization.value, weaponSlot: startingSlot });
        game.enterMatch(); void loadRound(match);
      }
      menu(false);
    } catch (error) { endMatch(`Could not start the match. ${error.message}`); }
    finally { if (attempt === captureAttempt) { capturing = false; updateMenu(); } }
  };
  ui.Quit.onclick = () => endMatch();
  ui.Sound.onclick = () => game?.toggleSound();
  function fullscreen() {
    const request = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
    request?.catch?.(() => showNotice("Fullscreen is unavailable here. Try opening the game in a new tab."));
  }
  function updateFullscreen() {
    ui.Fullscreen.textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";
    ui.Fullscreen.setAttribute("aria-pressed", String(!!document.fullscreenElement));
  }
  ui.Fullscreen.hidden = typeof document.documentElement.requestFullscreen !== "function";
  ui.Fullscreen.onclick = fullscreen; document.addEventListener("fullscreenchange", updateFullscreen); updateFullscreen();
  ui.Menu.addEventListener("keydown", e => {
    if (e.key !== "Tab" || ui.Menu.hasAttribute("inert")) return;
    const nodes = [...ui.Menu.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')].filter(n => !n.closest("[hidden]") && !n.matches(":disabled"));
    if (e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes.at(-1)?.focus(); }
    else if (!e.shiftKey && document.activeElement === nodes.at(-1)) { e.preventDefault(); nodes[0]?.focus(); }
  });
  window.addEventListener("pagehide", () => { pause(); customization?.setVisible(false); weaponMenu?.setVisible(false); });
  window.addEventListener("pageshow", e => { if (e.persisted) pause(); });
  updateMenu();
  // Preload the configured maps alongside the models.
  [game] = await Promise.all([createGame({ progress: preloader.progress, localId: LOCAL_PLAYER_ID,
    isEnded: () => match?.state.phase !== "playing", isIntermission, timerText, frame, fullscreen, pause, scores,
    soundChanged: muted => { ui.Sound.textContent = muted ? "Sound: Off" : "Sound: On"; ui.Sound.setAttribute("aria-pressed", String(!muted)); },
    fire: data => { if (match?.playing) { match.pose(game.getPose()); match.fire(data); } }
  }, config), Promise.all(config.maps.items.map(map => map.load()))]);
  customization = createPlayerCustomization({ game, mode: config.mode, readSettings, updateSettings, getWeaponSlot: menuWeaponSlot,
    onChange: appearance => match?.setAppearance(appearance) });
  customization.setVisible(true); customization.setEnabled(true);
  weaponMenu = game.createWeaponMenu(document.getElementById("mpWeaponGrid"), slot => {
    startingSlot = slot;
    updateSettings(settings => { settings.weaponSlot = slot; });
    if (match?.state.phase === "playing" && match.me.hp > 0) game.equipWeapon(slot);
    match?.selectWeapon(slot);
    customization.updatePreview();
  });
  weaponMenu.setVisible(true, startingSlot);
  if (game.touch) document.querySelector(".mp-controls").textContent = "Left stick move · Swipe right to aim · Hold Fire · Tap weapon to switch · Use landscape for play";
  ui.Sound.disabled = false; updateMenu(); preloader.finish(); ui.Menu.removeAttribute("inert");
}
