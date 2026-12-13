import { onLanguageChange, t, teamName } from "./i18n.js?v=controls1";
import { importEngine } from "./importEngine.js";
import { MODEL_TEAMS } from "./rules.js";
const { normalizeAppearance, randomAppearance, appearanceSchemaFor } = await importEngine("bodygroups.js");

// These labels come from model metadata. Keep unknown model and variant names intact.
const groupLabels = new Map([
  ["Torso Patches", "patches"], ["Goggles", "goggles"], ["Helmet", "helmet"],
  ["Handcuffs", "cuffs"], ["Key Pouches", "pouches"], ["Taser", "taser"],
  ["Holster", "holster"], ["Body Gears", "gear"], ["Vest", "vest"], ["Knife", "knife"],
  ["Chest Rig", "rig"], ["Radio", "radio"], ["Bag Pouch", "pouch"], ["Balaclava", "balaclava"]
]);
function appearanceLabel(label) {
  const key = groupLabels.get(label);
  if (key) return t(key);
  const part = /^(Waist|Helmet|Vest) (.+)$/.exec(label);
  if (!part || !groupLabels.has(part[2])) return label;
  const location = part[1] === "Waist" ? t("belt") : t(groupLabels.get(part[1]));
  return location + " · " + t(groupLabels.get(part[2]));
}

// Appearance controls live in the menu. Every choice saves immediately and the
// preview runs only while the menu and document are visible.
export function createPlayerCustomization({ game, mode, readSettings, updateSettings, getWeaponSlot, onChange }) {
  const $ = id => document.getElementById("mp" + id);
  const fields = $("Bodygroups"), controls = $("AppearanceControls"), panel = $("CustomizationBody");
  const catalog = game.appearanceSchema, schemas = catalog.models || [catalog];
  const modelSelect = $("PlayerModel");
  function savedAppearance(schema, settings) {
    return normalizeAppearance(schema, settings.appearances?.[schema.model]);
  }
  const saved = readSettings();
  let current = savedAppearance(appearanceSchemaFor(catalog, saved.selectedModel) || schemas[0], saved);
  let schema, preview, visible = false, resetView = true;
  const selects = new Map();
  modelSelect.replaceChildren(); $("PlayerModelField").hidden = schemas.length < 2;
  for (const entry of schemas) modelSelect.add(new Option("", entry.model));
  const compact = window.matchMedia("(min-width: 560px) and (max-width: 840px) and (orientation: landscape)");
  function refreshLabels() {
    const teamOnly = mode === "tdm" && compact.matches;
    modelSelect.previousElementSibling.textContent = t("model");
    for (const [index, entry] of schemas.entries()) {
      const label = entry.label || `${t("player")} ${index + 1}`;
      const team = mode === "tdm" ? teamName(MODEL_TEAMS[index]) : "";
      modelSelect.options[index].textContent = teamOnly ? team : team ? `${team} · ${label}` : label;
      if (teamOnly && entry.model === current.model) modelSelect.previousElementSibling.textContent = t("model") + " · " + label;
    }
    for (const [index, select] of selects) {
      const group = schema.groups[index];
      // One visible variant and one blank make a toggle, in either order.
      const [first, second] = group.options;
      const toggle = group.options.length === 2 && Boolean(first.blank) !== Boolean(second.blank);
      // Keep custom group names and the more specific labels for known accessories.
      const visible = first.blank ? second : first;
      const title = appearanceLabel(toggle && groupLabels.has(group.label) ? visible.label : group.label);
      select.previousElementSibling.textContent = title;
      select.setAttribute("aria-label", title);
      for (const option of group.options) {
        select.options[option.index].textContent = toggle ? t(option.blank ? "disabled" : "enabled")
          : option.blank ? t("none") : appearanceLabel(option.label);
      }
    }
  }
  compact.addEventListener("change", refreshLabels);
  onLanguageChange(refreshLabels);
  function sync() {
    for (const [index, select] of selects) select.value = current.bodygroups[index];
    game.setAppearance(current);
    updatePreview();
  }
  function buildFields() {
    schema = appearanceSchemaFor(catalog, current.model); modelSelect.value = current.model;
    fields.replaceChildren(); selects.clear();
    for (const group of schema.groups.filter(group => group.options.length > 1)) {
      const label = document.createElement("label"), title = document.createElement("span"), select = document.createElement("select");
      select.dataset.bodygroup = group.index;
      for (const option of group.options) select.add(new Option("", option.index));
      select.onchange = () => {
        if (controls.disabled) return;
        current.bodygroups[group.index] = Number(select.value); commit();
      };
      label.append(title, select); fields.appendChild(label); selects.set(group.index, select);
    }
    refreshLabels();
    controls.hidden = selects.size === 0;
    controls.scrollTop = 0;
  }
  function commit() {
    current = normalizeAppearance(catalog, current);
    updateSettings(settings => {
      settings.selectedModel = current.model;
      settings.appearances = { ...settings.appearances, [current.model]: current };
    });
    sync(); onChange(normalizeAppearance(catalog, current));
  }
  modelSelect.onchange = () => {
    if (controls.disabled) return;
    const selected = appearanceSchemaFor(catalog, modelSelect.value);
    if (!selected) return;
    current = savedAppearance(selected, readSettings());
    buildFields(); commit();
  };
  $("CustomizeReset").onclick = () => { if (!controls.disabled) { current = normalizeAppearance(schema); commit(); } };
  $("CustomizeRandom").onclick = () => {
    if (controls.disabled) return;
    current = randomAppearance(schema); commit();
  };
  function updatePreview() {
    if (!visible || document.hidden || panel.hidden) { preview?.stop(); return; }
    try {
      preview ||= game.createCharacterPreview($("CharacterPreview"));
      preview.setAppearance(current, getWeaponSlot?.());
      preview.start({ resetView });
      resetView = false;
      $("PreviewError").hidden = true;
    } catch { $("PreviewError").hidden = false; }
  }
  document.addEventListener("visibilitychange", updatePreview);
  panel.addEventListener("mpvisibilitychange", () => { if (!panel.hidden) resetView = true; updatePreview(); });
  buildFields(); sync();
  return {
    updatePreview,
    setEnabled(enabled) { modelSelect.disabled = controls.disabled = !enabled; },
    setVisible(value) { if (value && !visible) resetView = true; visible = value; updatePreview(); },
    get value() { return normalizeAppearance(catalog, current); }
  };
}
