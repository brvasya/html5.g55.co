import { t } from "./i18n.js";
import { renderGameTitle, teamCrest } from "./branding.js";

export function createPreloader(definition) {
  // Adopt the initial HTML instead of replacing it after JavaScript arrives.
  // Custom launch pages supply inline styles and can omit the initial markup.
  let overlay = document.getElementById("preloader");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "preloader";
    overlay.setAttribute("role", "progressbar");
    overlay.setAttribute("aria-valuemin", "0");
    overlay.setAttribute("aria-valuemax", "100");
    overlay.setAttribute("aria-valuenow", "0");
    overlay.setAttribute("aria-busy", "true");
    overlay.innerHTML = `<div class="preloader-side" data-team="Blue" aria-hidden="true"></div>
    <div class="preloader-side" data-team="Red" aria-hidden="true"></div>
    <div class="preloader-logo" dir="ltr" aria-hidden="true"></div>
    <div class="preloader-panel">
      <span class="preloader-title" role="status"></span><span id="preloaderText">0%</span>
      <div class="preloader-bar"><div id="preloaderFill"></div></div>
    </div>`;
    document.body.appendChild(overlay);
  }
  for (const side of overlay.querySelectorAll(".preloader-side")) {
    side.innerHTML = teamCrest(side.dataset.team);
  }
  const logo = overlay.querySelector(".preloader-logo");
  let retry = overlay.querySelector("#preloaderRetry");
  if (!retry) {
    retry = document.createElement("button");
    retry.id = "preloaderRetry"; retry.type = "button"; retry.hidden = true;
    overlay.appendChild(retry);
  }
  const title = overlay.querySelector(".preloader-title");
  title.textContent = t("loading");
  retry.textContent = t("retry");
  overlay.setAttribute("aria-label", title.textContent);
  retry.onclick = () => document.defaultView.location.reload();
  const text = overlay.querySelector("#preloaderText"), fill = overlay.querySelector("#preloaderFill");
  let loading = true, percent = 0, gameTitle = "";
  function setGame(game) {
    if (!loading || !game?.title) return;
    gameTitle = game.title;
    overlay.setAttribute("aria-label", gameTitle + " — " + title.textContent);
    if (logo) renderGameTitle(logo, game.ui?.heading, gameTitle);
  }
  setGame(definition);
  function render(value) {
    text.textContent = value + "%";
    fill.style.transform = `scaleX(${value / 100})`;
    overlay.setAttribute("aria-valuenow", String(value));
  }
  return {
    setGame,
    progress(value) {
      if (!loading || !Number.isFinite(value)) return;
      // Nested dependencies can increase the total. Reserve completion for
      // successful initialization, and never move the visible bar backwards.
      percent = Math.max(percent, Math.min(99, Math.round(value)));
      render(percent);
    },
    fail() {
      if (!loading) return;
      loading = false;
      overlay.setAttribute("role", "region");
      overlay.setAttribute("aria-label", (gameTitle ? gameTitle + " — " : "") + t("loadFailed"));
      overlay.setAttribute("aria-busy", "false");
      for (const name of ["aria-valuemin", "aria-valuemax", "aria-valuenow"]) overlay.removeAttribute(name);
      overlay.classList.add("failed");
      title.setAttribute("role", "alert");
      title.textContent = t("loadFailed");
      retry.hidden = false;
      retry.focus();
    },
    finish() {
      if (!loading) return;
      loading = false;
      render(100);
      overlay.setAttribute("aria-busy", "false");
      overlay.setAttribute("aria-hidden", "true");
      overlay.classList.add("hidden");
      document.defaultView.setTimeout(() => overlay.remove(), 400);
    }
  };
}
