import { mountLanguageMenu, onLanguageChange, t, translateElements } from "./i18n.js";
import { mountMapMenu } from "./mapMenu.js";
import { MODEL_TEAMS } from "./rules.js";

export function formatRoundTime(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function teamCrest(team) {
  const crest = team === "Blue"
    ? "M2 4 12 8 22 4v5l-10 4L2 9zm2 8 8 3.3 8-3.3v4.7l-8 4-8-4z"
    : "M12 1 23 12l-6 6-2.8-2.8 3.2-3.2L12 6.6 6.6 12l3.2 3.2L7 18l-6-6zm0 9 2.5 2.5L12 15l-2.5-2.5zm0 7 3 3-3 3-3-3z";
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${crest}"/></svg>`;
}

function teamScore(team) {
  return `<div class="cs-team" data-team="${team}">
    ${teamCrest(team)}
    <output class="cs-team-score" id="mp${team}Score" aria-live="off">0</output>
  </div>`;
}

function teamCard(team) {
  return `<label class="mp-team-card" data-team="${team}">
    <input type="radio" name="mpTeam" value="${team}" disabled>
    ${teamCrest(team)}
    <span><small data-i18n="${team.toLowerCase()}"></small><strong dir="auto"></strong></span>
  </label>`;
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
    ${config.mode === "tdm" ? teamScore("Blue") : ""}
    <div id="mpTimer" class="cs-match-timer" data-i18n-label="timeLeft">${formatRoundTime(config.rules.roundMs)}</div>
    ${config.mode === "tdm" ? teamScore("Red") : ""}
  </div>
  <div class="cs-bottom-left">
    <div class="cs-big"><span id="health">100</span></div>
    <span class="cs-label" data-i18n="health"></span>
    <div class="cs-meter" aria-hidden="true"></div>
  </div>
  <div class="cs-bottom-right">
    <div class="cs-label"><span id="weaponSlot"></span><span id="weaponName" dir="auto"></span></div>
    <div class="cs-ammo"><span id="ammo">30</span><small>/ <span id="reserve">90</span></small></div>
    <div class="cs-meter" aria-hidden="true"></div>
  </div>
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
          <div class="mp-name-field" id="mpPlayerModelField" hidden>
            <span id="mpPlayerModelLabel" data-i18n="model"></span>
            <select id="mpPlayerModel" aria-labelledby="mpPlayerModelLabel" disabled${config.mode === "tdm" ? " hidden" : ""}></select>
            ${config.mode === "tdm" ? `<div class="mp-team-cards" role="radiogroup" aria-labelledby="mpPlayerModelLabel">${MODEL_TEAMS.map(teamCard).join("")}</div>` : ""}
          </div>
          <fieldset id="mpMapField" class="mp-name-field" disabled>
            <label for="mpMap" data-i18n="map"></label><select id="mpMap" dir="auto"></select>
          </fieldset>
        </div>
        <div id="mpPlayActions" class="mp-play-actions"><button id="mpPlay" class="mp-primary mp-play" type="button" disabled></button>${moreGamesLink("mpMoreGames")}</div>
        <button id="mpQuit" type="button" hidden data-i18n="endMatch"></button>
        <fieldset class="mp-weapon-selection">
          <legend data-i18n="weapon"></legend>
          <div id="mpWeaponGrid" class="mp-weapon-grid"></div>
        </fieldset>
      </div>
      <div class="mp-model-column">
        <div id="mpCharacterPreview" class="mp-character-preview" role="img" tabindex="0" aria-keyshortcuts="ArrowLeft ArrowRight" data-i18n-label="preview"></div>
        <div id="mpPreviewTools" class="mp-preview-tools" hidden>
          <div id="mpModelArrows" class="mp-model-arrows" hidden>
            <button type="button" data-i18n-label="previousModel" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
            <button type="button" data-i18n-label="nextModel" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
          </div>
          <span class="mp-preview-hint" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M8 6l-6 6 6 6M2 12h20m-6-6 6 6-6 6"/></svg>
            <span data-i18n="previewDrag"></span>
          </span>
          <button type="button" id="mpPreviewReset" data-i18n-label="previewReset">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10a9 9 0 1 1 2.3 8.2M3 4v6h6"/></svg>
          </button>
        </div>
        <span id="mpPreviewError" role="status" hidden data-i18n="previewError"></span>
      </div>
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
  const mapMenu = mountMapMenu(document.getElementById("mpMap"), config);
  const slots = config.rules.weaponSlots;
  const keys = slots.every((id, i) => id === i + 1) ? `1–${slots.length}` : slots.join(", ");
  const regions = document.querySelectorAll("#hud, #mpMenu, #mpScores");
  function refreshText() {
    regions.forEach(translateElements);
    document.getElementById("mpName").placeholder = config.defaultName === "Player" ? t("player") : config.defaultName;
    document.getElementById("mpControls").textContent = t("desktopKeys", { keys });
  }
  mountLanguageMenu(document.getElementById("mpLanguage"));
  onLanguageChange(refreshText);
  refreshText();
  const menu = document.getElementById("mpMenu");
  const actions = document.getElementById("mpMobileActions"), controls = document.getElementById("mpControls");
  const play = document.getElementById("mpPlayActions");
  // Move the existing controls so handlers, focus and values survive rotation.
  const playPosition = document.createComment("play controls");
  play.before(playPosition);
  let portrait;
  updateLayout = () => {
    const next = menuWindow.innerWidth < 560 || (menuWindow.innerWidth <= 900 && menuWindow.innerHeight >= menuWindow.innerWidth);
    const active = document.activeElement;
    controls.hidden = next || !!(menuWindow.matchMedia?.("(pointer: coarse)").matches || menuWindow.navigator.maxTouchPoints > 0);
    if (next === portrait) return;
    portrait = next; menu.classList.toggle("mp-portrait", portrait);
    actions.hidden = !portrait;
    if (portrait) actions.append(play);
    else playPosition.after(play);
    if (active && menu.contains(active)) {
      if (!active.closest("[hidden]")) active.focus({ preventScroll: true });
      else if (active === controls) play.querySelector("button").focus({ preventScroll: true });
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
  return { mapMenu };
}
