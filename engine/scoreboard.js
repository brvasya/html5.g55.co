import { MODEL_TEAMS } from "./rules.js";

export function createScoreboard(mode, localId) {
  const body = document.getElementById("mpScoreTable").createTBody(), title = document.getElementById("mpScoreTitle");
  const teamHud = (mode === "tdm" ? MODEL_TEAMS : []).map(team => ({
    team, hud: document.getElementById(`mp${team}Score`)
  }));
  let previous;

  return function update(state) {
    if (state.phase === "loading") { title.textContent = "LOADING NEXT MAP"; return; }
    const players = Object.values(state.players);
    const signature = JSON.stringify([state.round, state.phase, state.teamScores, players.map(p => [p.id, p.name, p.team, p.kills, p.deaths])]);
    if (signature === previous) return;
    previous = signature;
    players.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
    for (const { team, hud } of teamHud) {
      const own = state.players[localId].team === team;
      hud.value = state.teamScores[team];
      hud.classList.toggle("is-local", own);
      hud.setAttribute("aria-label", `${team} team score${own ? ", your team" : ""}`);
    }
    body.replaceChildren();
    for (const p of players) {
      const row = body.insertRow(), name = row.insertCell();
      row.classList.toggle("is-local", p.id === localId);
      name.textContent = p.id === localId ? p.name + " (you)" : p.name;
      if (p.team) {
        name.dataset.team = p.team;
        name.setAttribute("aria-label", `${name.textContent}, ${p.team} team`);
      }
      row.insertCell().textContent = p.kills;
      row.insertCell().textContent = p.deaths;
    }
    title.textContent = "SCOREBOARD";
    if (state.phase !== "ended") return;
    if (state.teamScores) {
      const { Blue, Red } = state.teamScores;
      title.textContent = Blue === Red ? "DRAW" : Blue > Red ? "BLUE TEAM WINS" : "RED TEAM WINS";
    } else title.textContent = players[0].kills === players[1].kills ? "DRAW" : `${players[0].name} WINS`;
  };
}
