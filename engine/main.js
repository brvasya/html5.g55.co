import { resolveGameConfig, validWeaponSlot } from "./config.js";
import { LocalMatch, LOCAL_PLAYER_ID } from "./session.js";
import { cleanName } from "./rules.js";
import { createGame } from "./game.js";
import { createPlayerCustomization } from "./customization.js";
import { mountGameUI } from "./ui.js";
import { createKillFeed } from "./killFeed.js";
import { createScoreboard } from "./scoreboard.js";
import { createPreloader } from "./preloader.js";

export async function startGame(definition, preloader = createPreloader()) {
  const config = resolveGameConfig(definition), { rules } = config;
  preloader.setThumbnail(config.ui.preloaderThumbnail);
  mountGameUI(config);
  const ui = Object.fromEntries(["Menu", "Setup", "Name", "Map", "Play", "Quit", "Sound", "Fullscreen", "MatchInfo", "Status", "Notice", "Feed", "Scores", "ScoreHint"].map(key => [key, document.getElementById("mp" + key)]));
  const feed = createKillFeed(ui.Feed);
  const updateScoreboard = createScoreboard(config.mode, LOCAL_PLAYER_ID);
  const read = key => { try { return localStorage.getItem(config.storagePrefix + key) || ""; } catch { return ""; } };
  const save = (key, value) => { try { localStorage.setItem(config.storagePrefix + key, value); } catch {} };
  const mapName = id => config.maps.items.find(map => map.id === id)?.name || "";
  const tdm = config.mode === "tdm";
  const goal = `${tdm ? "First team" : "First"} to ${rules.scoreLimit} kills`;
  const matchInfo = `${tdm ? "Team deathmatch" : "Free-for-all"} · ${rules.maxPlayers - 1} ${rules.maxPlayers === 2 ? "bot" : "bots"} · ${goal}`;
  const savedSlot = Number(read("weapon-slot"));
  let startingSlot = validWeaponSlot(savedSlot, rules) ? savedSlot : rules.defaultWeaponSlot;
  let game, customization, weaponMenu, match, loadingRound = 0, capturing = false, captureAttempt = 0, scoreHeld = false;
  ui.Menu.setAttribute("inert", "");
  ui.Name.value = read("name") || config.defaultName;

  function status(text = "", error = false) {
    ui.Status.textContent = text; ui.Status.classList.toggle("mp-error", error);
  }
  function updateMenu() {
    ui.Setup.hidden = !!match; ui.Quit.hidden = !match;
    ui.Play.textContent = match ? "Resume" : "Play";
    ui.Play.disabled = !game || capturing;
    ui.Name.disabled = ui.Map.disabled = !game || capturing;
    ui.MatchInfo.textContent = match ? `${mapName(match.state.map)} · ${matchInfo}` : matchInfo;
  }
  function scores(show) {
    scoreHeld = show;
    const intermission = match?.state.phase === "ended" || (match?.state.phase === "loading" && match.state.round > 1);
    ui.Scores.hidden = !match || !ui.Menu.hidden || (!show && !intermission);
  }
  function menu(visible) {
    ui.Menu.hidden = !visible; document.body.classList.toggle("main-menu-active", visible);
    if (match) match.paused = visible;
    if (visible) { game?.setPaused(true); if (game) ui.Play.focus(); }
    customization?.setVisible(visible);
    const slot = match?.state.phase === "playing" ? (match.me.hp > 0 ? game.equippedSlot : match.me.slot) : startingSlot;
    weaponMenu?.setVisible(visible, slot);
    scores(false);
  }
  function pause() {
    captureAttempt++; capturing = false;
    updateMenu(); menu(true);
    if (match) status("Match paused.");
  }
  function endMatch(message = "", error = false) {
    captureAttempt++; capturing = false; match = null; loadingRound = 0;
    game.leaveMatch(); feed.reset();
    ui.Notice.hidden = true; updateMenu(); menu(true); status(message, error);
  }
  async function loadRound(current) {
    const { round, map } = current.state;
    if (loadingRound === round) return;
    loadingRound = round;
    try {
      updateMenu(); status(`Loading ${mapName(map)}…`);
      await game.loadMap(map);
      if (match !== current) return;
      loadingRound = 0; current.startRound();
      status(current.paused ? "Match paused." : "");
    } catch (error) {
      if (match === current) endMatch(`Could not load ${mapName(map)}. ${error.message}`, true);
    }
  }
  function updateState(state) {
    updateScoreboard(state);
    if (state.phase === "loading") { void loadRound(match); scores(scoreHeld); return; }
    game.setState(state);
    scores(scoreHeld); feed.kills(state.feed, state.round, match.now);
  }
  function timerText() {
    if (match?.state.phase === "ended") return "ROUND OVER";
    if (match?.state.phase === "loading") return "LOADING";
    const seconds = Math.ceil((match?.timeRemaining ?? rules.roundMs) / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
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
    ui.Notice.textContent = notice; ui.Notice.hidden = !notice;
    ui.ScoreHint.textContent = state.phase === "ended"
      ? `Next map: ${mapName(state.nextMap)} · Starting in ${Math.max(0, Math.ceil((rules.intermissionMs - (now - state.ended)) / 1000))} seconds`
      : state.phase === "loading" ? `Loading ${mapName(state.map)}…` : `Round ${state.round} · ${goal} wins`;
  }
  ui.Play.onclick = async () => {
    if (!game || capturing) return;
    const attempt = ++captureAttempt;
    capturing = true; updateMenu();
    try {
      // Pointer lock needs the original click, including when the chosen map still needs building.
      const captured = await game.capture();
      if (attempt !== captureAttempt) { if (!ui.Menu.hidden) game.setPaused(true); return; }
      if (!captured) { game.setPaused(true); status(`Click ${match ? "Resume" : "Play"} to capture the mouse. If embedded, open the game in a new tab.`, true); return; }
      if (!match) {
        const name = cleanName(ui.Name.value); ui.Name.value = name; save("name", name);
        match = new LocalMatch(config, { appearanceSchema: game.appearanceSchema, hitboxes: game.hitboxes, ragdolls: game.ragdolls,
          weapons: game.weapons, spawn: game.spawn, wallDistance: game.wallDistance, botRoute: game.botRoute,
          onState: updateState, onShot: game.showShot, onImpact: game.showImpact },
          { name, map: ui.Map.value, appearance: customization.value, weaponSlot: startingSlot });
        game.enterMatch(); void loadRound(match);
      }
      status(); menu(false);
    } catch (error) { endMatch(`Could not start the match. ${error.message}`, true); }
    finally { if (attempt === captureAttempt) { capturing = false; updateMenu(); } }
  };
  ui.Quit.onclick = () => endMatch();
  ui.Sound.onclick = () => game?.toggleSound();
  function fullscreen() {
    const request = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
    request?.catch?.(() => status("Fullscreen is unavailable here. Try opening the game in a new tab.", true));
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
  // Load the small procedural map modules with the models. All six arenas can then be played offline.
  [game] = await Promise.all([createGame({ progress: preloader.progress, localId: LOCAL_PLAYER_ID,
    isEnded: () => match?.state.phase !== "playing", timerText, frame, fullscreen, pause, scores,
    soundChanged: muted => { ui.Sound.textContent = muted ? "Sound: Off" : "Sound: On"; ui.Sound.setAttribute("aria-pressed", String(!muted)); },
    fire: data => { if (match?.playing) { match.pose(game.getPose()); match.fire(data); } }
  }, config), Promise.all(config.maps.items.map(map => map.load()))]);
  customization = createPlayerCustomization({ game, mode: config.mode, read, save, onChange: appearance => match?.setAppearance(appearance) });
  customization.setVisible(true); customization.setEnabled(true);
  weaponMenu = game.createWeaponMenu(document.getElementById("mpWeaponGrid"), slot => {
    startingSlot = slot; save("weapon-slot", String(slot));
    if (match?.state.phase === "playing" && match.me.hp > 0) game.equipWeapon(slot);
    match?.selectWeapon(slot);
  });
  weaponMenu.setVisible(true, startingSlot);
  if (game.touch) document.querySelector(".mp-controls").textContent = "Left stick move · Swipe right to aim · Hold Fire · Tap weapon to switch · Use landscape for play";
  ui.Sound.disabled = false; updateMenu(); preloader.finish(); ui.Menu.removeAttribute("inert");
}
