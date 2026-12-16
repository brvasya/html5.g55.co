import { onLanguageChange, t, teamName } from "./i18n.js";
import { MODEL_TEAMS } from "./rules.js";

function modelLabel(name) {
  return name.replaceAll("\\", "/").split("/").pop().replace(/\.mdl$/i, "")
    .replace(/[_-]+/g, " ").replace(/([a-z])([A-Z0-9])/g, "$1 $2").trim()
    .replace(/\b[a-z]/g, c => c.toUpperCase());
}

export function createCharacterMenu({ game, mode, selectedModel, getWeaponSlot, onSelect }) {
  const select = document.getElementById("mpPlayerModel");
  const container = document.getElementById("mpCharacterPreview");
  const tools = document.getElementById("mpPreviewTools");
  const arrows = document.getElementById("mpModelArrows");
  const [previous, next] = arrows.querySelectorAll("button");
  const cards = Array.from(document.querySelectorAll("#mpPlayerModelField .mp-team-card"), card => ({
    card, input: card.querySelector("input"), label: card.querySelector("strong")
  }));
  const reset = document.getElementById("mpPreviewReset");
  const error = document.getElementById("mpPreviewError");
  const models = game.playerModels;
  document.getElementById("mpPlayerModelField").hidden = arrows.hidden = models.length < 2;
  for (const { id } of models) select.add(new Option("", id));
  select.selectedIndex = Math.max(0, models.findIndex(model => model.id === selectedModel));
  function syncCards() {
    cards.forEach(({ input }, index) => { input.checked = index === select.selectedIndex; });
  }
  function choose(index) {
    if (select.disabled) return;
    const target = (index + models.length) % models.length;
    if (target === select.selectedIndex) return;
    select.selectedIndex = target;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  cards.forEach(({ input }, index) => { input.onchange = () => choose(index); });
  previous.onclick = () => choose(select.selectedIndex - 1);
  next.onclick = () => choose(select.selectedIndex + 1);
  syncCards();
  function refreshLabels() {
    reset.title = t("previewReset");
    for (const [index, model] of models.entries()) {
      const name = modelLabel(model.name);
      const label = !name || name === `Player ${index + 1}` ? `${t("player")} ${index + 1}` : name;
      select.options[index].textContent = mode === "tdm" ? `${teamName(MODEL_TEAMS[index])} · ${label}` : label;
      if (cards[index]) {
        cards[index].label.textContent = label;
        cards[index].card.title = select.options[index].textContent;
      }
    }
  }
  refreshLabels();
  onLanguageChange(refreshLabels);

  let preview, visible = false;
  reset.onclick = () => preview.reset();
  function updatePreview() {
    if (!visible || document.hidden) { preview?.stop(); return; }
    try {
      container.dataset.team = mode === "tdm" ? MODEL_TEAMS[select.selectedIndex] : "";
      preview ||= game.createCharacterPreview(container);
      preview.setModel(select.selectedIndex, getWeaponSlot());
      preview.start();
      tools.hidden = false;
      error.hidden = true;
    } catch (cause) {
      console.warn("Player preview unavailable.", cause);
      tools.hidden = true;
      error.hidden = false;
    }
  }
  select.onchange = () => {
    if (select.disabled || select.selectedIndex < 0) return;
    syncCards();
    onSelect(select.selectedIndex, select.value);
    updatePreview();
  };
  document.addEventListener("visibilitychange", updatePreview);
  return {
    updatePreview,
    setDisabled(value) {
      select.disabled = previous.disabled = next.disabled = value;
      cards.forEach(({ input }) => { input.disabled = value; });
    },
    setVisible(value) { visible = value; updatePreview(); }
  };
}
