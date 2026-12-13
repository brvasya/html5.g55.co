import { botName, language, t, teamName } from "./i18n.js?v=controls1";
import { MODEL_TEAMS } from "./rules.js";

export function createScoreboard(mode, localId) {
  const body = document.getElementById("mpScoreTable").createTBody(), title = document.getElementById("mpScoreTitle");
  const teamHud = (mode === "tdm" ? MODEL_TEAMS : []).map(team => ({
    team, hud: document.getElementById(`mp${team}Score`)
  }));
  let previous;

  return function update(state) {
    if (state.phase === "loading") { title.textContent = t("loadingNext"); return; }
    const players = Object.values(state.players);
    const signature = JSON.stringify([language, state.round, state.phase, state.teamScores, players.map(p => [p.id, p.name, p.team, p.kills, p.deaths])]);
    if (signature === previous) return;
    previous = signature;
    players.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
    for (const { team, hud } of teamHud) {
      const own = state.players[localId].team === team;
      hud.value = state.teamScores[team];
      hud.classList.toggle("is-local", own);
      const score = t("teamScore", { team: teamName(team) });
      hud.setAttribute("aria-label", own ? score + ", " + t("ownTeam") : score);
    }
    body.replaceChildren();
    for (const p of players) {
      const row = body.insertRow(), name = row.insertCell();
      row.classList.toggle("is-local", p.id === localId);
      name.dir = "auto";
      name.textContent = p.id === localId ? p.name + " (" + t("you") + ")" : p.bot ? botName(p.name) : p.name;
      if (p.team) {
        name.dataset.team = p.team;
        name.setAttribute("aria-label", `${name.textContent}, ${teamName(p.team)}`);
      }
      row.insertCell().textContent = p.kills;
      row.insertCell().textContent = p.deaths;
    }
    title.textContent = t("scoreboard");
    if (state.phase !== "ended") return;
    if (state.teamScores) {
      const { Blue, Red } = state.teamScores;
      title.textContent = t(Blue === Red ? "draw" : Blue > Red ? "blueWins" : "redWins");
    } else {
      const [first, second] = players;
      const name = first.bot ? botName(first.name) : first.name;
      title.textContent = first.kills === second.kills ? t("draw") : t("winner", { name });
    }
  };
}
