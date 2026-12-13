import { mountLanguageMenu, onLanguageChange, t, translateElements } from "./i18n.js?v=controls1";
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
  const moreGamesLink = id => `<a id="${id}" class="mp-button mp-more-games" target="_blank" rel="noopener noreferrer" data-i18n-label="moreGamesLabel" hidden data-i18n="moreGames"></a>`;
  document.body.insertAdjacentHTML("afterbegin", `<div id="hud">
  <div id="crosshair"></div>
  <div id="mpPersonalHud" class="cs-topbar">
    ${config.mode === "tdm" ? '<output class="cs-team-score" data-team="Blue" id="mpBlueScore" aria-live="off">0</output>' : ""}
    <div id="mpTimer" class="cs-match-timer" data-i18n-label="timeLeft">${formatRoundTime(config.rules.roundMs)}</div>
    ${config.mode === "tdm" ? '<output class="cs-team-score" data-team="Red" id="mpRedScore" aria-live="off">0</output>' : ""}
  </div>
  <div class="cs-bottom-left"><div class="cs-label" data-i18n="health"></div><div class="cs-big"><span id="health">100</span></div></div>
  <div class="cs-bottom-right"><div class="cs-label"><span id="weaponSlot"></span> · <span id="weaponName"></span></div><div class="cs-ammo"><span id="ammo">30</span><small>/ <span id="reserve">90</span></small></div></div>
</div>
<div id="damageFlash"></div>
<div id="mpNotice" role="status" aria-live="polite" hidden></div>
<div id="mpNotifications"><div id="mpFeed" aria-live="polite"></div></div>
<section id="mpMenu" class="mp-menu" role="dialog" aria-modal="true" aria-labelledby="mpTitle">
  <div class="mp-panel">
    <div id="mpMenuContent" class="mp-menu-content">
    <header class="mp-header">
      <div><h1 id="mpTitle" dir="ltr"></h1></div>
      <div class="mp-header-controls">
        <div class="mp-utilities">
          <button id="mpSound" type="button" aria-pressed="true" disabled></button>
          <label class="mp-language">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/>
            </svg>
            <span class="mp-language-name" aria-hidden="true"></span>
            <span class="mp-language-code" aria-hidden="true"></span>
            <select id="mpLanguage" data-i18n-label="language"></select>
          </label>
          <button id="mpFullscreen" type="button" aria-pressed="false"></button>
        </div>
      </div>
    </header>
    <div class="mp-match-grid">
      <div class="mp-match-column">
        <div id="mpSetup">
          <label class="mp-name-field" for="mpName"><span data-i18n="playerName"></span><input id="mpName" dir="auto" autocomplete="nickname" maxlength="20" disabled></label>
          <label class="mp-name-field" for="mpMap"><span data-i18n="map"></span><select id="mpMap" dir="auto" disabled></select></label>
        </div>
        <div id="mpPlayActions" class="mp-play-actions"><button id="mpPlay" class="mp-primary mp-play" type="button" disabled></button>${moreGamesLink("mpMoreGames")}</div>
        <button id="mpQuit" type="button" hidden data-i18n="endMatch"></button>
        <fieldset class="mp-weapon-selection">
          <legend data-i18n="weapon"></legend>
          <div id="mpWeaponGrid" class="mp-weapon-grid"></div>
        </fieldset>
      </div>
      <section id="mpCustomization" class="mp-customization" data-i18n-label="customize">
        <button id="mpCustomizeToggle" type="button" aria-expanded="false" aria-controls="mpCustomizationBody" hidden data-i18n="customize"></button>
        <div id="mpCustomizationBody" class="mp-customization-body">
          <div class="mp-model-column">
            <label id="mpPlayerModelField" hidden><span></span><select id="mpPlayerModel" disabled></select></label>
            <div id="mpCharacterPreview" class="mp-character-preview" role="img" data-i18n-label="preview"></div>
            <span id="mpPreviewError" role="status" hidden data-i18n="previewError"></span>
          </div>
          <fieldset id="mpAppearanceControls" class="mp-customization-options" data-i18n-label="appearance" disabled>
            <div id="mpBodygroups"></div>
            <div class="mp-customization-actions"><button id="mpCustomizeReset" type="button" data-i18n="reset"></button><button id="mpCustomizeRandom" type="button" data-i18n="random"></button></div>
            <p id="mpCustomizeMessage" data-i18n="autoSave"></p>
          </fieldset>
        </div>
      </section>
    </div>
    </div>
    <footer id="mpControls" class="mp-controls" data-i18n-label="controls" tabindex="0"></footer>
    <div id="mpMobileActions" class="mp-mobile-actions" hidden></div>
  </div>
</section>
<section id="mpScores" hidden data-i18n-label="scoreboard">
  <div class="mp-score-panel"><header><h2 id="mpScoreTitle"></h2></header>
    <div class="mp-score-list" role="region" data-i18n-label="standings" tabindex="0"><table id="mpScoreTable"><thead><tr><th data-i18n="player"></th><th data-i18n="kills"></th><th data-i18n="deaths"></th></tr></thead></table></div>
    <p id="mpScoreHint"></p>
    <div id="mpScoreActions" class="mp-play-actions" hidden>
      <button id="mpNextMap" class="mp-primary mp-play" type="button"></button>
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
  for (const map of config.maps.items) document.getElementById("mpMap").add(new Option(map.name, map.id));
  document.getElementById("mpMap").value = config.maps.defaultId;
  const slots = config.rules.weaponSlots;
  const keys = slots.every((id, i) => id === i + 1) ? `1–${slots.length}` : slots.join(", ");
  const regions = document.querySelectorAll("#hud, #mpMenu, #mpScores");
  function refreshText() {
    regions.forEach(translateElements);
    document.getElementById("mpName").placeholder = config.defaultName === "Player" ? t("player") : config.defaultName;
    document.getElementById("mpControls").textContent = t("desktopKeys", { keys }) + (config.thirdPerson ? " · V " + t("switchView") : "");
  }
  mountLanguageMenu(document.getElementById("mpLanguage"));
  onLanguageChange(refreshText);
  refreshText();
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
  link.href = new URL("./style.css?v=lang1", config.baseUrl).href;
  document.head.appendChild(link);
  if (config.ui.font) {
    const preload = document.createElement("link"); preload.rel = "preload"; preload.as = "font"; preload.type = "font/woff2";
    preload.crossOrigin = "anonymous"; preload.href = config.ui.font; document.head.appendChild(preload);
    const style = document.createElement("style");
    style.textContent = `@font-face { font-family: "Game UI"; src: url(${JSON.stringify(config.ui.font)}) format("woff2"); font-style: normal; font-weight: 100 900; font-display: swap; }`;
    document.head.appendChild(style);
  }
}
