import { renderGameTitle, teamCrest } from "./branding.js";
import { mountLanguageMenu, onLanguageChange, t, translateElements } from "./i18n.js";
import { mountMapMenu } from "./mapMenu.js";
import { MODEL_TEAMS } from "./rules.js";

export function formatRoundTime(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function teamScore(team) {
  return `<div class="cs-team" data-team="${team}">
    ${teamCrest(team)}
    <output class="cs-team-score" id="mp${team}Score" aria-live="off">0</output>
  </div>`;
}

function teamStanding(team) {
  return `<div class="mp-standing" data-team="${team}">
    ${teamCrest(team)}
    <span dir="auto" data-i18n="${team.toLowerCase()}"></span>
    <strong id="mp${team}Total">0</strong>
  </div>`;
}

function teamCard(team) {
  return `<label class="mp-team-card" data-team="${team}">
    <input type="radio" name="mpTeam" value="${team}" disabled>
    ${teamCrest(team)}
    <span><small data-i18n="${team.toLowerCase()}"></small><strong dir="auto"></strong></span>
  </label>`;
}

function desktopControls(slots) {
  const keys = slots.length > 1 && slots.every((id, i) => id === i + 1) ? `1–${slots.length}` : slots.join(", ");
  const label = id => `<span data-i18n="${id}"></span>`;
  const key = (cap, action) => `<span class="mp-binding"><kbd dir="auto">${cap}</kbd>${label(action)}</span>`;
  function mouse(button, action) {
    const flip = button === "mouseRight" ? ' transform="translate(24 0) scale(-1 1)"' : "";
    return `<span class="mp-binding">
      <svg viewBox="0 0 24 30" fill="none" role="img">
        <title data-i18n="${button}"></title>
        <rect x="4" y="2" width="16" height="26" rx="8" fill="#253949" stroke="#cbd7e3" stroke-width="1.8"/>
        <path d="M4.3 13H19.7M12 2v11" stroke="#bcd0df" stroke-width="1.45"/>
        <path fill="#ffcf72" d="M10.9 2.8C6.7 3.3 5 6.95 5 10v2.3h5.9Z"${flip}/>
      </svg>${label(action)}
    </span>`;
  }
  return `<div class="mp-control-group">
    ${key("WASD", "move")} ${key(label("keyShift"), "walk")} ${key(label("keySpace"), "jump")} ${key("C", "crouch")}
  </div>
  <div class="mp-control-group">
    ${mouse("mouseLeft", "fire")} ${mouse("mouseRight", "scope")}
    ${key("R", "reload")} ${key(keys, "weapons")}
  </div>
  <div class="mp-control-group">
    ${key("Tab", "scores")} ${key(label("keyEsc"), "menu")} ${key("M", "sound")} ${key("F", "fullscreen")}
  </div>`;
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
    <footer id="mpControls" class="mp-controls" data-i18n-label="controls" tabindex="0">
      ${desktopControls(config.rules.weaponSlots)}
    </footer>
    <div id="mpMobileActions" class="mp-mobile-actions" hidden></div>
  </div>
</section>
<section id="mpScores" hidden data-i18n-label="scoreboard">
  <div class="mp-score-panel">
    <header>
      <svg class="mp-score-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 10h5v11H2zm7-7h6v18H9zm8 11h5v7h-5z"/></svg>
      <svg class="mp-cup" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M5 2h14v2h4v3a7 7 0 0 1-6 7 7 7 0 0 1-4 2v3h4l1 3H6l1-3h4v-3a7 7 0 0 1-4-2 7 7 0 0 1-6-7V4h4zm0 4H3v1a5 5 0 0 0 2.5 4.33A12 12 0 0 1 5 8zm14 0v2a12 12 0 0 1-.5 3.33A5 5 0 0 0 21 7V6zm-7-1-1.05 2.13-2.35.34 1.7 1.66-.4 2.34L12 10.36l2.1 1.11-.4-2.34 1.7-1.66-2.35-.34z"/></svg>
      <h2 id="mpScoreTitle"></h2>
      <p id="mpScoreHint"></p>
    </header>
    <div class="mp-score-strip" dir="ltr">
      ${config.mode === "tdm" ? teamStanding("Blue") : ""}
      <div id="mpScoreTime" data-i18n-label="timeLeft">${formatRoundTime(config.rules.roundMs)}</div>
      ${config.mode === "tdm" ? teamStanding("Red") : ""}
    </div>
    <div class="mp-score-list" role="region" data-i18n-label="standings" tabindex="0">
      <table id="mpScoreTable">
        <thead><tr>
          <th scope="col">#</th><th scope="col" data-i18n="player"></th>
          <th scope="col" data-i18n="kills"></th><th scope="col" data-i18n="deaths"></th>
        </tr></thead>
      </table>
    </div>
    <div id="mpScoreActions" class="mp-play-actions" hidden>
      <button id="mpNextMap" class="mp-primary mp-play" type="button"></button>
      ${moreGamesLink("mpScoreMoreGames")}
    </div>
  </div>
</section>
`);
  document.title = config.title;
  renderGameTitle(document.getElementById("mpTitle"), config.ui.heading, config.title);
  if (config.ui.moreGamesUrl) {
    for (const link of document.querySelectorAll(".mp-more-games")) {
      link.href = config.ui.moreGamesUrl; link.hidden = false;
    }
  }
  const mapMenu = mountMapMenu(document.getElementById("mpMap"), config);
  const regions = document.querySelectorAll("#hud, #mpMenu, #mpScores");
  function refreshText() {
    regions.forEach(translateElements);
    document.getElementById("mpName").placeholder = config.defaultName === "Player" ? t("player") : config.defaultName;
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
