import { botName, language, onLanguageChange, t } from "./i18n.js";
const VISIBLE_LIMIT = 3, VISIBLE_MS = 5500;

// Expire kill notifications on the match clock so pausing preserves them.
export function createKillFeed(root, localName = () => null) {
  const entries = [];
  let round = null, seenKill = 0;

  function update(now) {
    while (entries.length && entries[0].expires <= now) entries.shift().node.remove();
  }
  function playerName(text, team) {
    if (text !== localName()) {
      text = text === "Fall" ? t("fall") : text === "Explosion" ? t("explosion") : botName(text);
    }
    const span = root.ownerDocument.createElement("bdi");
    if (team) span.dataset.team = team;
    span.textContent = text;
    return span;
  }
  function render({ node, item }) {
    const arrow = root.ownerDocument.createElement("span");
    arrow.textContent = "→";
    node.classList.toggle("is-local", item.killer === localName() || item.victim === localName());
    node.replaceChildren(playerName(item.killer, item.killerTeam), arrow, playerName(item.victim, item.victimTeam));
    if (item.headshot) {
      const badge = root.ownerDocument.createElement("strong");
      badge.textContent = t("headshot").toLocaleUpperCase(language);
      node.append(badge);
    }
  }
  onLanguageChange(() => entries.forEach(render));
  function add(item, now) {
    update(now);
    const node = root.ownerDocument.createElement("div");
    const entry = { node, item, expires: now + VISIBLE_MS };
    render(entry);
    entries.push(entry);
    root.appendChild(node);
    while (entries.length > VISIBLE_LIMIT) entries.shift().node.remove();
  }

  return {
    reset() {
      entries.length = 0; root.replaceChildren();
      round = null; seenKill = 0;
    },
    kills(items, currentRound, now) {
      if (round !== currentRound) { entries.length = 0; root.replaceChildren(); round = currentRound; seenKill = 0; }
      for (const item of items) {
        if (item.id <= seenKill) continue;
        seenKill = item.id;
        add(item, now);
      }
    },
    update
  };
}
