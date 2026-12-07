export function formatRoundTime(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// Match setup, pause menu, gameplay HUD and scoreboard.
export function mountGameUI(config) {
  if (document.getElementById("mpMenu")) throw new Error("A game is already mounted on this page.");
  document.body.classList.add("mp-page", "main-menu-active");
  // Follow the visible viewport when mobile browser chrome or the keyboard moves.
  const menuWindow = document.defaultView;
  let updateLayout;
  const fitViewport = () => {
    const view = menuWindow.visualViewport;
    for (const [key, value] of Object.entries({ width: view?.width ?? menuWindow.innerWidth,
      height: view?.height ?? menuWindow.innerHeight, top: view?.offsetTop ?? 0, left: view?.offsetLeft ?? 0 })) {
      document.documentElement.style.setProperty("--mp-viewport-" + key, value + "px");
    }
    updateLayout?.();
  };
  menuWindow.addEventListener("resize", fitViewport);
  menuWindow.visualViewport?.addEventListener("resize", fitViewport);
  menuWindow.visualViewport?.addEventListener("scroll", fitViewport);
  const moreGamesLink = id => `<a id="${id}" class="mp-button mp-more-games" target="_blank" rel="noopener noreferrer" aria-label="More games (opens in a new tab)" hidden>More Games</a>`;
  document.body.insertAdjacentHTML("afterbegin", `<div id="hud">
  <div id="crosshair"></div>
  <div id="mpPersonalHud" class="cs-topbar">
    ${config.mode === "tdm" ? '<output class="cs-team-score" data-team="Blue" id="mpBlueScore" aria-label="Blue team score" aria-live="off">0</output>' : ""}
    <div id="mpTimer" class="cs-match-timer" aria-label="Match time remaining">${formatRoundTime(config.rules.roundMs)}</div>
    ${config.mode === "tdm" ? '<output class="cs-team-score" data-team="Red" id="mpRedScore" aria-label="Red team score" aria-live="off">0</output>' : ""}
  </div>
  <div class="cs-bottom-left"><div class="cs-label">HEALTH</div><div class="cs-big"><span id="health">100</span></div></div>
  <div class="cs-bottom-right"><div class="cs-label"><span id="weaponSlot"></span> · <span id="weaponName"></span></div><div class="cs-ammo"><span id="ammo">30</span><small>/ <span id="reserve">90</span></small></div></div>
</div>
<div id="damageFlash"></div>
<div id="mpNotice" role="status" aria-live="polite" hidden></div>
<div id="mpNotifications"><div id="mpFeed" aria-live="polite"></div></div>
<section id="mpMenu" class="mp-menu" role="dialog" aria-modal="true" aria-labelledby="mpTitle">
  <div class="mp-panel">
    <div id="mpMenuContent" class="mp-menu-content">
    <header class="mp-header">
      <div><h1 id="mpTitle"></h1></div>
      <div class="mp-header-controls">
        <div class="mp-utilities"><button id="mpSound" type="button" aria-pressed="true" disabled>Sound: On</button><button id="mpFullscreen" type="button" aria-pressed="false">Fullscreen</button></div>
      </div>
    </header>
    <div class="mp-match-grid">
      <div class="mp-match-column">
        <div id="mpSetup">
          <label class="mp-name-field" for="mpName">Player Name<input id="mpName" autocomplete="nickname" maxlength="20" placeholder="Player" disabled></label>
          <label class="mp-name-field" for="mpMap">Map<select id="mpMap" disabled></select></label>
        </div>
        <div id="mpPlayActions" class="mp-play-actions"><button id="mpPlay" class="mp-primary mp-play" type="button" disabled>Play</button>${moreGamesLink("mpMoreGames")}</div>
        <button id="mpQuit" type="button" hidden>End Match</button>
        <fieldset class="mp-weapon-selection">
          <legend>Weapon</legend>
          <div id="mpWeaponGrid" class="mp-weapon-grid"></div>
        </fieldset>
      </div>
      <section id="mpCustomization" class="mp-customization" aria-label="Player customization">
        <button id="mpCustomizeToggle" type="button" aria-expanded="false" aria-controls="mpCustomizationBody" hidden>Customize player</button>
        <div id="mpCustomizationBody" class="mp-customization-body">
          <div class="mp-model-column">
            <label id="mpPlayerModelField" hidden><span>Player model</span><select id="mpPlayerModel" disabled></select></label>
            <div id="mpCharacterPreview" class="mp-character-preview" role="img" aria-label="Player appearance preview. Drag to rotate."></div>
            <span id="mpPreviewError" role="status" hidden>Preview unavailable. Appearance choices still save.</span>
          </div>
          <fieldset id="mpAppearanceControls" class="mp-customization-options" aria-label="Player appearance" disabled>
            <div id="mpBodygroups"></div>
            <div class="mp-customization-actions"><button id="mpCustomizeReset" type="button">Reset</button><button id="mpCustomizeRandom" type="button">Randomize</button></div>
            <p id="mpCustomizeMessage">Changes save automatically.</p>
          </fieldset>
        </div>
      </section>
    </div>
    </div>
    <footer id="mpControls" class="mp-controls" aria-label="Game controls" tabindex="0"></footer>
    <div id="mpMobileActions" class="mp-mobile-actions" hidden></div>
  </div>
</section>
<section id="mpScores" hidden aria-label="Scoreboard">
  <div class="mp-score-panel"><header><h2 id="mpScoreTitle">SCOREBOARD</h2></header>
    <div class="mp-score-list" role="region" aria-label="Match standings" tabindex="0"><table id="mpScoreTable"><thead><tr><th>PLAYER</th><th>KILLS</th><th>DEATHS</th></tr></thead></table></div>
    <p id="mpScoreHint"></p>
    <div id="mpScoreActions" class="mp-play-actions" hidden>
      <button id="mpNextMap" class="mp-primary mp-play" type="button">Next Map</button>
      ${moreGamesLink("mpScoreMoreGames")}
    </div>
  </div>
</section>
`);
  document.title = config.title;
  const title = document.getElementById("mpTitle"), parts = config.ui.heading || [config.title.toUpperCase()];
  title.textContent = parts[0];
  if (parts.length > 1) { const accent = document.createElement("span"); accent.textContent = parts.slice(1).join(" "); title.append(" ", accent); }
  if (config.ui.moreGamesUrl) {
    for (const link of document.querySelectorAll(".mp-more-games")) {
      link.href = config.ui.moreGamesUrl; link.hidden = false;
    }
  }
  document.getElementById("mpName").placeholder = config.defaultName;
  for (const map of config.maps.items) document.getElementById("mpMap").add(new Option(map.name, map.id));
  document.getElementById("mpMap").value = config.maps.defaultId;
  const slots = config.rules.weaponSlots;
  const keys = slots.every((id, i) => id === i + 1) ? `1–${slots.length}` : slots.join(", ");
  document.querySelector(".mp-controls").textContent = `WASD move · Mouse aim · Click fire · R reload · ${keys} weapons · Space jump · C toggle crouch · Shift walk · RMB scope / light · Tab scores · Esc menu · M sound · F fullscreen`;
  const menu = document.getElementById("mpMenu");
  const actions = document.getElementById("mpMobileActions"), controls = document.getElementById("mpControls");
  const play = document.getElementById("mpPlayActions");
  const toggle = document.getElementById("mpCustomizeToggle"), customization = document.getElementById("mpCustomizationBody");
  // Move the existing controls so handlers, focus and values survive rotation.
  const playPosition = document.createComment("play controls");
  play.before(playPosition);
  let portrait, expanded = false;
  function showCustomization() {
    const hidden = portrait && !expanded;
    toggle.setAttribute("aria-expanded", String(!hidden));
    if (customization.hidden !== hidden) {
      customization.hidden = hidden;
      customization.dispatchEvent(new menuWindow.Event("mpvisibilitychange"));
    }
  }
  toggle.onclick = () => { expanded = !expanded; showCustomization(); };
  updateLayout = () => {
    const next = menuWindow.innerWidth < 560 || (menuWindow.innerWidth <= 900 && menuWindow.innerHeight >= menuWindow.innerWidth);
    const active = document.activeElement;
    controls.hidden = next || !!(menuWindow.matchMedia?.("(pointer: coarse)").matches || menuWindow.navigator.maxTouchPoints > 0);
    if (next === portrait) return;
    portrait = next; menu.classList.toggle("mp-portrait", portrait);
    actions.hidden = !portrait; toggle.hidden = !portrait;
    if (portrait) actions.append(play);
    else playPosition.after(play);
    showCustomization();
    if (active && menu.contains(active)) {
      if (!active.closest("[hidden]")) active.focus({ preventScroll: true });
      else if (customization.contains(active)) toggle.focus({ preventScroll: true });
      else if (active === toggle || active === controls) play.querySelector("button").focus({ preventScroll: true });
    }
  };
  fitViewport();
  const link = document.createElement("link"); link.rel = "stylesheet";
  link.href = new URL("./style.css", config.baseUrl).href;
  document.head.appendChild(link);
  if (config.ui.font) {
    const preload = document.createElement("link"); preload.rel = "preload"; preload.as = "font"; preload.type = "font/woff2";
    preload.crossOrigin = "anonymous"; preload.href = config.ui.font; document.head.appendChild(preload);
    const style = document.createElement("style");
    style.textContent = `@font-face { font-family: "Game UI"; src: url(${JSON.stringify(config.ui.font)}) format("woff2"); font-style: normal; font-weight: 100 900; font-display: swap; }`;
    document.head.appendChild(style);
  }
}
