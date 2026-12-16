import { onLanguageChange, t } from "./i18n.js";
import { resolveGameConfig, validWeaponSlot } from "./config.js";
import { LocalMatch, LOCAL_PLAYER_ID } from "./session.js";
import { cleanName } from "./rules.js";
import { createGame } from "./game.js";
import { createCharacterMenu } from "./characterMenu.js";
import { formatRoundTime, mountGameUI } from "./ui.js";
import { createKillFeed } from "./killFeed.js";
import { createScoreboard } from "./scoreboard.js";
import { createPreloader } from "./preloader.js";

export async function startGame(definition, preloader = createPreloader()) {
  const config = resolveGameConfig(definition), { rules } = config;
  preloader.setThumbnail(config.ui.preloaderThumbnail);
  const { mapMenu } = mountGameUI(config);
  const ui = Object.fromEntries(["Menu", "Setup", "Name", "PlayerModel", "Map", "Play", "Quit", "Sound", "Fullscreen", "Notice", "Feed",
    "Scores", "ScoreHint", "ScoreActions", "NextMap"].map(key => [key, document.getElementById("mp" + key)]));
  const feed = createKillFeed(ui.Feed, () => match?.me.name);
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
      const raw = JSON.stringify(settings, ["name", "selectedModel", "weaponSlot"]);
      localStorage.setItem(config.settingsKey, raw);
      lastStored = raw;
    } catch { /* The edit still applies for this session. */ }
  }
  const mapName = id => config.maps.items.find(map => map.id === id)?.name || "";
  const saved = readSettings();
  const savedSlot = saved.weaponSlot;
  let startingSlot = validWeaponSlot(savedSlot, rules) ? savedSlot : rules.defaultWeaponSlot;
  let game, characterMenu, weaponMenu, match, loadingRound = 0, capturing = false, captureAttempt = 0, scoreHeld = false;
  ui.Menu.setAttribute("inert", "");
  let useDefaultName = !(typeof saved.name === "string" && saved.name);
  ui.Name.value = useDefaultName ? ui.Name.placeholder : saved.name;
  ui.Name.addEventListener("input", () => { useDefaultName = !ui.Name.value.trim(); });

  let noticeMessage;
  function showNotice(message) {
    noticeMessage = message;
    const text = typeof message === "function" ? message() : message;
    if (ui.Notice.textContent !== text) ui.Notice.textContent = text;
    ui.Notice.hidden = !text;
  }
  let previewTimer;
  function previewMap() {
    clearTimeout(previewTimer);
    if (!mapMenu || !game || match) return;
    const id = ui.Map.value;
    // Let repeated clicks settle before building the selected scenery.
    previewTimer = setTimeout(async () => {
      if (match || ui.Map.value !== id) return;
      try {
        await game.previewMap(id);
      } catch (error) {
        console.warn("Map preview unavailable.", error);
        if (!match && ui.Map.value === id) {
          mapMenu.unavailable();
          showNotice(() => t("mapError", { map: mapName(id) }));
        }
      }
    }, 100);
  }
  ui.Map.addEventListener("change", () => { showNotice(""); previewMap(); });
  function updateMenu() {
    ui.Name.parentElement.hidden = ui.Map.parentElement.hidden = !!match;
    ui.Setup.hidden = !!match && config.assets.character.models.length === 1;
    ui.Quit.hidden = !match;
    ui.Play.textContent = t(match ? "resume" : "play");
    ui.Play.disabled = !game || capturing;
    ui.Name.disabled = ui.PlayerModel.disabled = ui.Map.parentElement.disabled = !game || capturing;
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
    if (visible && !match) previewMap();
    characterMenu?.setVisible(visible);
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
    if (useDefaultName) ui.Name.value = ui.Name.placeholder;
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
      console.error(error);
      if (match === current) endMatch(() => t("mapError", { map: mapName(map) }));
    }
  }
  function updateScoreText(state) {
    updateScoreboard(state);
    ui.ScoreActions.hidden = state.phase !== "ended";
    ui.ScoreHint.textContent = state.phase === "ended" ? t("next", { map: mapName(state.nextMap) })
      : state.phase === "loading" ? t("loadingMap", { map: mapName(state.map) }) : t("round", { n: state.round });
  }
  function updateState(state) {
    updateScoreText(state);
    if (state.phase === "loading") { void loadRound(match); scores(scoreHeld); return; }
    game.setState(state);
    scores(scoreHeld); feed.kills(state.feed, state.round, match.now);
  }
  function timerText() {
    if (match?.state.phase === "ended") return t("roundOver");
    if (match?.state.phase === "loading") return t("loading");
    return formatRoundTime(match?.timeRemaining ?? rules.roundMs);
  }
  function frame(deltaMs) {
    if (!match || match.paused) return;
    if (match.playing && match.me.hp > 0) match.pose(game.getPose());
    match.tick(deltaMs);
    feed.update(match.now);
    const { state, me, now } = match;
    let notice = "";
    if (state.phase === "loading") notice = t("loadingMap", { map: mapName(state.map) });
    else if (state.phase === "playing" && me.hp <= 0) notice = t("respawn", { n: Math.max(1, Math.ceil((rules.respawnMs - (now - me.died)) / 1000)) });
    else if (state.phase === "playing" && me.protected) notice = t("protection");
    showNotice(notice);
    if (state.phase === "ended") {
      const seconds = t("seconds", { n: Math.ceil(match.intermissionRemaining / 1000) });
      const label = `${t("nextMap")} (${seconds})`;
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
      if (!captured) { game.setPaused(true); showNotice(() => t("capture", { action: ui.Play.textContent })); return; }
      if (!match) {
        const name = cleanName(ui.Name.value.trim() || ui.Name.placeholder);
        ui.Name.value = name;
        updateSettings(settings => { if (useDefaultName) delete settings.name; else settings.name = name; });
        match = new LocalMatch(config, { hitboxes: game.hitboxes, ragdolls: game.ragdolls,
          weapons: game.weapons, spawn: game.spawn, wallDistance: game.wallDistance, botRoute: game.botRoute,
          onState: updateState, onShot: game.showShot, onImpact: game.showImpact },
          { name, map: ui.Map.value, modelIndex: ui.PlayerModel.selectedIndex, weaponSlot: startingSlot });
        game.enterMatch(); void loadRound(match);
      }
      menu(false);
    } catch (error) { console.error(error); endMatch(() => t("matchError")); }
    finally { if (attempt === captureAttempt) { capturing = false; updateMenu(); } }
  };
  ui.Quit.onclick = () => endMatch();
  ui.Sound.onclick = () => game?.toggleSound();
  function fullscreen() {
    const request = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
    request?.catch?.(() => showNotice(() => t("noFullscreen")));
  }
  function updateFullscreen() {
    ui.Fullscreen.textContent = t(document.fullscreenElement ? "exitFullscreen" : "fullscreen");
    ui.Fullscreen.setAttribute("aria-pressed", String(!!document.fullscreenElement));
  }
  function soundChanged(muted) {
    ui.Sound.textContent = t(muted ? "soundOff" : "soundOn");
    ui.Sound.setAttribute("aria-pressed", String(!muted));
  }
  function refreshMenuText() {
    if (useDefaultName && !match) ui.Name.value = ui.Name.placeholder;
    soundChanged(ui.Sound.getAttribute("aria-pressed") === "false");
    updateFullscreen();
    updateMenu();
    if (match) updateScoreText(match.state);
    if (typeof noticeMessage === "function") showNotice(noticeMessage);
  }
  onLanguageChange(refreshMenuText);
  ui.Fullscreen.hidden = typeof document.documentElement.requestFullscreen !== "function";
  ui.Fullscreen.onclick = fullscreen; document.addEventListener("fullscreenchange", updateFullscreen);
  ui.Menu.addEventListener("keydown", e => {
    if (e.key !== "Tab" || ui.Menu.hasAttribute("inert")) return;
    const nodes = [...ui.Menu.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')].filter(n => !n.closest("[hidden]") && !n.matches(":disabled"));
    if (e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes.at(-1)?.focus(); }
    else if (!e.shiftKey && document.activeElement === nodes.at(-1)) { e.preventDefault(); nodes[0]?.focus(); }
  });
  window.addEventListener("pagehide", () => { pause(); characterMenu?.setVisible(false); weaponMenu?.setVisible(false); });
  window.addEventListener("pageshow", e => { if (e.persisted) pause(); });
  refreshMenuText();
  // Preload the configured maps alongside the models.
  [game] = await Promise.all([createGame({ progress: preloader.progress, localId: LOCAL_PLAYER_ID, mapMenu,
    isEnded: () => match?.state.phase !== "playing", isIntermission, timerText, frame, fullscreen, pause, scores,
    soundChanged,
    fire: data => { if (match?.playing) { match.pose(game.getPose()); match.fire(data); } }
  }, config), Promise.all(config.maps.items.map(map => map.load()))]);
  characterMenu = createCharacterMenu({ game, mode: config.mode, selectedModel: readSettings().selectedModel,
    getWeaponSlot: menuWeaponSlot, onSelect(index, id) {
      updateSettings(settings => { settings.selectedModel = id; });
      match?.selectModel(index);
    } });
  characterMenu.setVisible(true);
  weaponMenu = game.createWeaponMenu(document.getElementById("mpWeaponGrid"), slot => {
    startingSlot = slot;
    updateSettings(settings => { settings.weaponSlot = slot; });
    if (match?.state.phase === "playing" && match.me.hp > 0) game.equipWeapon(slot);
    match?.selectWeapon(slot);
    characterMenu.updatePreview();
  });
  weaponMenu.setVisible(true, startingSlot);
  ui.Sound.disabled = false; updateMenu(); preloader.finish(); ui.Menu.removeAttribute("inert");
}
