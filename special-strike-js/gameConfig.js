import { SOLDIER } from "./assets/soldier.js";
import { PISTOL } from "./assets/pistol.js";
import { SMG } from "./assets/smg.js";
import { RIFLE } from "./assets/rifle.js";
import { SHOTGUN } from "./assets/shotgun.js";
import { SNIPER } from "./assets/sniper.js";
import { LAUNCHER } from "./assets/launcher.js";

export const GAME_ASSETS = {
character: SOLDIER,
weaponSlots: [
{ id: 1, asset: PISTOL },
{ id: 2, asset: SMG },
{ id: 3, asset: RIFLE },
{ id: 4, asset: SHOTGUN },
{ id: 5, asset: SNIPER },
{ id: 6, asset: LAUNCHER }
]
};
// First part in white, remaining words in gold. The same name is used for the browser tab.
const GAME_HEADING = ["Special Strike", "JS"];
const GAME_TITLE = GAME_HEADING.join(" ");

export const GAME_CONFIG = {
  title: GAME_TITLE,
  baseUrl: import.meta.url,
  ui: {
    heading: GAME_HEADING, font: "./assets/font.woff2",
    mapPreview: true,
    moreGamesUrl: `https://g55.co/?utm_source=moreGamesButton&utm_medium=${encodeURIComponent(GAME_TITLE)}`
  },
  rules: { maxPlayers: 8, defaultWeaponSlot: 3 },
  sounds: { footsteps: "./assets/sounds/footsteps.ogg", jump: "./assets/sounds/jump.ogg", death: "./assets/sounds/death.ogg", hit: "./assets/sounds/damage.ogg", reload: "./assets/sounds/reload.ogg", explosion: "./assets/sounds/explosion.ogg" },
  maps: {
    defaultId: "map_office",
    items: [
      { id: "map_office", name: "Office", load: () => import("./assets/maps/map_office.js") },
      { id: "map_assault", name: "Assault", load: () => import("./assets/maps/map_assault.js") },
      { id: "map_militia", name: "Militia", load: () => import("./assets/maps/map_militia.js") },
      { id: "map_inferno", name: "Inferno", load: () => import("./assets/maps/map_inferno.js") },
      { id: "map_italy", name: "Italy", load: () => import("./assets/maps/map_italy.js") },
      { id: "map_train", name: "Train", load: () => import("./assets/maps/map_train.js") },
      { id: "map_mansion", name: "Mansion", load: () => import("./assets/maps/map_mansion.js") },
      { id: "map_sunwell", name: "Sunwell", load: () => import("./assets/maps/map_sunwell.js") },
      { id: "map_isotope", name: "Isotope", load: () => import("./assets/maps/map_isotope.js") },
      { id: "map_terminal", name: "Terminal", load: () => import("./assets/maps/map_terminal.js") }
    ]
  },
  assets: GAME_ASSETS
};
