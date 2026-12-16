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
  renderMenuTitle(document.getElementById("mpTitle"), config.ui.heading, config.title);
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

// Menu lettering on a 40-unit cap height. Each entry holds the width and SVG outline.
const titleGlyphs = {
  A: [35, "M0 40L9 0H26L35 40H24L22.5 32H12L10.5 40ZM13.5 24H21L17.25 6Z"],
  B: [31, "M0 0H24L30 6V15L25 19.5L31 24V34L25 40H0ZM10.5 8V15.5H20V8ZM10.5 23.5V32H20.5V23.5Z"],
  C: [30, "M6 0H24L30 6V14H19.5V8.5H10.5V31.5H19.5V26H30V34L24 40H6L0 34V6Z"],
  D: [31, "M0 0H23L31 8V32L23 40H0ZM10.5 8.5V31.5H18L20.5 29V11L18 8.5Z"],
  E: [28, "M0 0H28V8H10.5V15.5H25V23.5H10.5V32H28V40H0Z"],
  F: [27, "M0 0H27V8.5H10.5V16.5H24V25H10.5V40H0Z"],
  G: [31, "M6 0H25L31 6V13H20.5V8H10.5V32H21V24.5H15V17H31V34L25 40H6L0 34V6Z"],
  H: [31, "M0 0H10.5V15H20.5V0H31V40H20.5V24H10.5V40H0Z"],
  I: [10.5, "M0 0H10.5V40H0Z"],
  J: [25, "M14.5 0H25V34L19 40H0V31.5H14.5Z"],
  K: [33, "M0 0H10.5V16L21 0H33L20 19L33 40H20.5L12.8 26L10.5 29V40H0Z"],
  L: [26, "M0 0H10.5V31.5H26V40H0Z"],
  M: [40, "M0 0H13L20 19L27 0H40V40H30V17L23.5 34H16.5L10 17V40H0Z"],
  N: [32, "M0 0H10.5L22 21V0H32V40H21.5L10 19V40H0Z"],
  O: [31, "M6 0H25L31 6V34L25 40H6L0 34V6ZM10.5 8.5V31.5H20.5V8.5Z"],
  P: [30, "M0 0H24L30 6V20L24 26H10.5V40H0ZM10.5 8V18H20V8Z"],
  Q: [33, "M6 0H25L31 6V31L33 33V40H26L24 38L22 40H6L0 34V6ZM10.5 8.5V31.5H17L14 28L19 23L21 25V8.5Z"],
  R: [31.5, "M0 0H24L30 6V18L24 24L32 40H20.5L14 25H10.5V40H0ZM10.5 8V17H20V8Z"],
  S: [30, "M6 0H30V8H10V14L24 16L30 22V34L24 40H0V32H20V26L6 24L0 18V6Z"],
  T: [30, "M0 0H30V8.5H20.25V40H9.75V8.5H0Z"],
  U: [31, "M0 0H10.5V31.5H20.5V0H31V34L25 40H6L0 34Z"],
  V: [34, "M0 0H11L17 29L23 0H34L25 40H9Z"],
  W: [45, "M0 0H10.5L14 25L19 0H26L31 25L34.5 0H45L38 40H26.5L22.5 20L18.5 40H7Z"],
  X: [33, "M0 0H11.5L16.5 11L21.5 0H33L22.5 19.5L33 40H21.5L16.5 28L11.5 40H0L10.5 19.5Z"],
  Y: [34, "M0 0H11L17 15L23 0H34L22.25 25V40H11.75V25Z"],
  Z: [30, "M0 0H30V8L13 31.5H30V40H0V32L17 8.5H0Z"],
  0: [30, "M6 0H24L30 6V34L24 40H6L0 34V6ZM9 8V23L17.5 8ZM21 32V17L12.5 32Z"],
  1: [19, "M0 6L9 0H19V40H8.5V11L0 15Z"],
  2: [30, "M6 0H24L30 6V18L10 29V32H30V40H0V24L20 13V8H10V13H0V6Z"],
  3: [29, "M0 0H23L29 6V15L24 20L29 25V34L23 40H0V31.5H19V24H7V16H19V8.5H0Z"],
  4: [31, "M0 23L12 0H27V23H31V31H27V40H17V31H0ZM9 23H17V8Z"],
  5: [29, "M0 0H29V8.5H10V15H23L29 21V34L23 40H0V31.5H19V23H0Z"],
  6: [30, "M6 0H28V8H10V15H24L30 21V34L24 40H6L0 34V6ZM10 23V32H20V23Z"],
  7: [29, "M0 0H29V8L16 40H5L18 8.5H0Z"],
  8: [30, "M6 0H24L30 6V15L25 20L30 25V34L24 40H6L0 34V25L5 20L0 15V6ZM10 8V16H20V8ZM10 24V32H20V24Z"],
  9: [30, "M6 0H24L30 6V34L24 40H2V32H20V25H6L0 19V6ZM10 8V17H20V8Z"],
  ".": [10, "M0 30H10V40H0Z"],
  ",": [10, "M0 27H10V35L5 40H0L3 35H0Z"],
  ":": [10, "M0 7H10V17H0ZM0 26H10V36H0Z"],
  ";": [10, "M0 7H10V17H0ZM0 25H10V35L5 40H0L3 35H0Z"],
  "!": [11, "M0 0H11L10 27H1ZM.5 31H10.5V40H.5Z"],
  "?": [28, "M6 0H22L28 6V17L19 24V27H9V20L18 13V8H10V13H0V6ZM9 31H19V40H9Z"],
  "'": [9, "M0 0H9V8L4 13H0L3 8H0Z"],
  '"': [21, "M0 0H9L7 13H0ZM12 0H21L19 13H12Z"],
  "-": [21, "M0 16H21V24H0Z"],
  "_": [27, "M0 33H27V40H0Z"],
  "+": [30, "M11 5H19V16H30V24H19V35H11V24H0V16H11Z"],
  "=": [28, "M0 10H28V17H0ZM0 23H28V30H0Z"],
  "/": [24, "M15 0H24L9 40H0Z"],
  "\\": [24, "M0 0H9L24 40H15Z"],
  "|": [8, "M0 0H8V40H0Z"],
  "(": [16, "M7 0H16L10 9V31L16 40H7L0 32V8Z"],
  ")": [16, "M0 0H9L16 8V32L9 40H0L6 31V9Z"],
  "[": [15, "M0 0H15V7H8V33H15V40H0Z"],
  "]": [15, "M0 0H15V40H0V33H7V7H0Z"],
  "&": [36, "M7 0H23L29 6V13L21 20L25 24L28 19H36L30 30L36 40H25L23 37L19 40H6L0 34V24L7 18L2 12V5ZM11 7V10L15 15L20 11V7ZM9 27V32H16L18 30L12 24Z"],
  "#": [34, "M9 0H16L14.5 9H22L23.5 0H30.5L29 9H34V16H28L26.5 24H32V31H25.5L24 40H17L18.5 31H11L9.5 40H2.5L4 31H0V24H5L6.5 16H2V9H7.5ZM13.5 16L12 24H19.5L21 16Z"],
  "%": [37, "M0 0H15V17H0ZM5 5V12H10V5ZM26 0H33L11 40H4ZM22 23H37V40H22ZM27 28V35H32V28Z"],
  "$": [28, "M11 0H18V4H28V11H9V15L23 18L28 23V31L23 36H18V40H11V36H0V29H19V25L5 22L0 17V9L5 4H11Z"],
  "*": [25, "M9 2H16V10L23 6L25 13L18 15L23 21L17 25L12.5 18L8 25L2 21L7 15L0 13L2 6L9 10Z"],
  "@": [39, "M7 0H32L39 7V25L34 30H12V10H28V24H32V6H7V34H34V40H7L0 33V7ZM18 16V24H22V16Z"],
  "<": [23, "M23 3V13L10 20L23 27V37L0 24V16Z"],
  ">": [23, "M0 3L23 16V24L0 37V27L13 20L0 13Z"],
  "^": [26, "M9 0H17L26 16H17L13 8L9 16H0Z"],
  "~": [30, "M0 17L8 12L22 18L30 13V23L22 28L8 22L0 27Z"],
  "{": [19, "M10 0H19V7H13V16L9 20L13 24V33H19V40H10L5 35V25L0 22V18L5 15V5Z"],
  "}": [19, "M0 0H9L14 5V15L19 18V22L14 25V35L9 40H0V33H6V24L10 20L6 16V7H0Z"],
  "`": [10, "M0 0H8L10 10H4Z"]
};

function renderMenuTitle(title, heading, fallback) {
  const parts = Array.isArray(heading) ? heading : [heading];
  const [name = fallback, ...rest] = parts.map(part => String(part ?? "").trim()).filter(Boolean);
  const accent = rest.join(" ");
  const label = accent ? name + " " + accent : name;
  const letters = label.toUpperCase();
  const accentStart = name.toUpperCase().length + 1;

  // Keep the complete heading in the regular UI font if any letter is unavailable.
  if ([...letters].some(char => char !== " " && !titleGlyphs[char])) {
    title.textContent = name;
    if (accent) {
      const span = document.createElement("span");
      span.textContent = accent;
      title.append(" ", span);
    }
    return;
  }

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("fill-rule", "evenodd");
  const group = document.createElementNS(ns, "g");
  group.setAttribute("transform", "translate(7.1) skewX(-10)");
  svg.append(group);
  let x = 0;
  for (let i = 0; i < letters.length; i++) {
    if (letters[i] === " ") { x += 10; continue; }
    const [width, outline] = titleGlyphs[letters[i]];
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", outline);
    path.setAttribute("transform", `translate(${x})`);
    if (i >= accentStart) path.classList.add("mp-title-accent");
    group.append(path);
    x += width + 3.25;
  }
  // The last letter's spacing plus four units accommodates the lean.
  svg.setAttribute("viewBox", `0 0 ${x + 4} 40`);
  svg.setAttribute("width", `${(x + 4) / 40 * .82}em`);
  title.setAttribute("aria-label", label);
  title.append(svg);
}
