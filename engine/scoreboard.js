import { botName, language, t, teamName } from "./i18n.js";
import { MODEL_TEAMS } from "./rules.js";

export function createScoreboard(mode, localId) {
  const body = document.getElementById("mpScoreTable").createTBody(), title = document.getElementById("mpScoreTitle");
  const scores = document.getElementById("mpScores"), header = title.parentElement;
  const teamHud = (mode === "tdm" ? MODEL_TEAMS : []).map(team => ({
    team, hud: document.getElementById(`mp${team}Score`), total: document.getElementById(`mp${team}Total`)
  }));
  const crests = new Map(teamHud.map(({ team, total }) => [team, total.parentElement.querySelector("svg")]));
  let previous;

  return function update(state) {
    if (scores.dataset.phase !== state.phase) {
      scores.dataset.phase = state.phase;
      delete header.dataset.winner;
      body.parentElement.scrollTop = 0;
    }
    if (state.phase === "loading") { title.textContent = t("loadingNext"); return; }
    const players = Object.values(state.players);
    const signature = JSON.stringify([language, state.round, state.phase, state.teamScores, players.map(p => [p.id, p.name, p.team, p.kills, p.deaths])]);
    if (signature === previous) return;
    previous = signature;
    players.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
    for (const { team, hud, total } of teamHud) {
      const own = state.players[localId].team === team;
      hud.value = state.teamScores[team];
      total.textContent = state.teamScores[team];
      total.parentElement.classList.toggle("is-local", own);
      hud.classList.toggle("is-local", own);
      const score = t("teamScore", { team: teamName(team) });
      hud.setAttribute("aria-label", own ? score + ", " + t("ownTeam") : score);
    }
    body.replaceChildren();
    for (const [index, p] of players.entries()) {
      const row = body.insertRow(), local = p.id === localId;
      row.classList.toggle("is-local", local);
      row.insertCell().textContent = String(index + 1).padStart(2, "0");
      const name = row.insertCell(), line = document.createElement("div"), player = document.createElement("bdi");
      name.append(line);
      player.textContent = p.bot ? p.name.replace(/ \(bot\)$/, "") : p.name;
      if (crests.has(p.team)) {
        name.dataset.team = p.team;
        line.append(crests.get(p.team).cloneNode(true));
      }
      line.append(player);
      if (local || p.bot) {
        const tag = document.createElement("small");
        tag.textContent = t(local ? "you" : "bot");
        line.append(tag);
      }
      const label = local ? `${p.name} (${t("you")})` : p.bot ? botName(p.name) : p.name;
      name.setAttribute("aria-label", p.team ? `${label}, ${teamName(p.team)}` : label);
      row.insertCell().textContent = p.kills;
      row.insertCell().textContent = p.deaths;
    }
    title.textContent = t("scoreboard");
    if (state.phase !== "ended") return;
    if (state.teamScores) {
      const { Blue, Red } = state.teamScores;
      if (Blue !== Red) header.dataset.winner = Blue > Red ? "Blue" : "Red";
      else delete header.dataset.winner;
      title.textContent = t(Blue === Red ? "draw" : Blue > Red ? "blueWins" : "redWins");
    } else {
      const [first, second] = players;
      const name = first.bot ? botName(first.name) : first.name;
      if (first.kills !== second.kills) header.dataset.winner = "solo";
      else delete header.dataset.winner;
      title.textContent = first.kills === second.kills ? t("draw") : t("winner", { name });
    }
  };
}
