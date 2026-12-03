import { MODEL_TEAMS } from "./rules.js";

export function createScoreboard(mode, localId) {
  const table = document.getElementById("mpScoreTable"), title = document.getElementById("mpScoreTitle");
  const groups = (mode === "tdm" ? MODEL_TEAMS : [null]).map(team => ({
    team, body: table.createTBody(), hud: team && document.getElementById(`mp${team}Score`)
  }));
  let previous;

  return function update(state) {
    if (state.phase === "loading") { title.textContent = "LOADING NEXT MAP"; return; }
    const players = Object.values(state.players);
    const signature = JSON.stringify([state.round, state.phase, state.teamScores, players.map(p => [p.id, p.name, p.team, p.kills, p.deaths])]);
    if (signature === previous) return;
    previous = signature;
    players.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
    for (const { team, body, hud } of groups) {
      body.replaceChildren();
      if (team) {
        const points = state.teamScores[team], own = state.players[localId].team === team;
        const header = document.createElement("th");
        header.colSpan = 3; header.scope = "rowgroup"; header.dataset.team = team;
        header.textContent = `${team} team · ${points} ${points === 1 ? "kill" : "kills"}`;
        body.insertRow().append(header);
        hud.textContent = `${team} ${points}`;
        hud.classList.toggle("is-local", own);
        hud.setAttribute("aria-label", `${header.textContent}${own ? ", your team" : ""}`);
      }
      for (const p of players) {
        if (p.team !== team) continue;
        const row = body.insertRow();
        row.classList.toggle("is-local", p.id === localId);
        row.insertCell().textContent = p.id === localId ? p.name + " (you)" : p.name;
        row.insertCell().textContent = p.kills;
        row.insertCell().textContent = p.deaths;
      }
    }
    title.textContent = "SCOREBOARD";
    if (state.phase !== "ended") return;
    if (state.teamScores) {
      const { Blue, Red } = state.teamScores;
      title.textContent = Blue === Red ? "DRAW" : Blue > Red ? "BLUE TEAM WINS" : "RED TEAM WINS";
    } else title.textContent = players[0].kills === players[1].kills ? "DRAW" : `${players[0].name} WINS`;
  };
}
