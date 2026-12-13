import { messages } from "./translations.js?v=controls1";

const storageKey = "g55.game.language";
const languages = Object.keys(messages);
const listeners = new Set();

// Match regional variants in browser preference order, using one supported
// locale per language (including Brazilian Portuguese and Simplified Chinese).
export function detectLanguage(preferences) {
  for (const value of preferences) {
    const base = String(value).toLowerCase().split(/[-_]/)[0];
    const match = languages.find(code => code.split("-")[0] === base);
    if (match) return match;
  }
  return "en";
}

function browserLanguage() {
  const nav = globalThis.navigator;
  return detectLanguage(nav?.languages?.length ? nav.languages : [nav?.language]);
}

function savedChoice() {
  try {
    const stored = localStorage.getItem(storageKey);
    if (languages.includes(stored)) return stored;
  } catch { /* Storage may be disabled in an embedded game. */ }
  return "auto";
}

let choice = savedChoice();
export let language = choice === "auto" ? browserLanguage() : choice;

export function t(key, values) {
  const text = messages[language][key] ?? messages.en[key] ?? key;
  return values ? text.replace(/\{(\w+)\}/g, (_, field) => values[field]) : text;
}

function updateDocument() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
}
updateDocument();

// Only translate leaf nodes. Never replace form controls or interpolate player
// names into HTML when the language changes during a match.
export function translateElements(root) {
  for (const node of root.querySelectorAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t(node.dataset.i18nLabel));
}

export function onLanguageChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function refreshLanguage() {
  language = choice === "auto" ? browserLanguage() : choice;
  updateDocument();
  for (const refresh of listeners) refresh();
}

export function mountLanguageMenu(select) {
  const auto = new Option("", "auto");
  select.add(auto);
  for (const code of languages) {
    const option = new Option(messages[code].nativeName, code);
    option.lang = code;
    option.dir = "auto";
    select.add(option);
  }
  function refresh() {
    auto.textContent = t("auto") + " · " + messages[browserLanguage()].nativeName;
    select.value = choice;
    select.title = t("language") + " · " + select.selectedOptions[0].textContent;
    select.parentElement.querySelector(".mp-language-name").textContent = t("nativeName");
    select.parentElement.querySelector(".mp-language-code").textContent = language.split("-")[0].toUpperCase();
  }
  select.onchange = () => {
    choice = select.value;
    try {
      if (choice === "auto") localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, choice);
    } catch { /* Continue with the in-memory preference. */ }
    refreshLanguage();
  };
  window.addEventListener("languagechange", refreshLanguage);
  onLanguageChange(refresh);
  refresh();
}

export const teamName = team => t(team === "Blue" ? "blue" : "red");
export const botName = name => name.replace(/ \(bot\)$/, " (" + t("bot") + ")");

// Keep custom asset names as authored. The HUD uses uppercase slot names.
const weapons = new Map([
  ["PISTOL", "pistol"], ["SMG", "smg"], ["ASSAULT RIFLE", "rifle"],
  ["SHOTGUN", "shotgun"], ["SNIPER RIFLE", "sniper"], ["GRENADE", "grenade"]
]);
export function weaponName(name, id) {
  if (!name) return t("weapon") + " " + id;
  const key = weapons.get(name.toUpperCase());
  return key ? t(key) : name;
}
