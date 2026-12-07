const VISIBLE_LIMIT = 3, VISIBLE_MS = 5500;

// Expire kill notifications on the match clock so pausing preserves them.
export function createKillFeed(root) {
  const entries = [];
  let round = null, seenKill = 0;

  function update(now) {
    while (entries.length && entries[0].expires <= now) entries.shift().node.remove();
  }
  function playerName(text, team) {
    if (!team) return text;
    const span = root.ownerDocument.createElement("span");
    span.dataset.team = team;
    span.textContent = text;
    return span;
  }
  function add(item, now) {
    update(now);
    const node = root.ownerDocument.createElement("div");
    node.append(playerName(item.killer, item.killerTeam), " → ", playerName(item.victim, item.victimTeam));
    if (item.headshot) node.append(" · HEADSHOT");
    entries.push({ node, expires: now + VISIBLE_MS });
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
