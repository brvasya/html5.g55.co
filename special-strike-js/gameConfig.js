import { SOLDIER } from "./assets/soldier.js";
import { HANDS } from "./assets/hands.js";
import { PISTOL } from "./assets/pistol.js?v=controls1";
import { SMG } from "./assets/smg.js?v=controls1";
import { RIFLE } from "./assets/rifle.js?v=controls1";
import { SHOTGUN } from "./assets/shotgun.js?v=controls1";
import { SNIPER } from "./assets/sniper.js?v=controls1";
import { LAUNCHER } from "./assets/launcher.js?v=controls1";

export const GAME_ASSETS = {
character: SOLDIER,
hands: HANDS,
weaponSlots: [
{ id: 1, asset: PISTOL },
{ id: 2, asset: SMG },
{ id: 3, asset: RIFLE },
{ id: 4, asset: SHOTGUN },
{ id: 5, asset: SNIPER },
{ id: 6, asset: LAUNCHER }
]
};
const GAME_TITLE = "Special Strike JS";

export const GAME_CONFIG = {
  title: GAME_TITLE,
  baseUrl: import.meta.url,
  thirdPerson: true,
  ui: { heading: ["Special Strike", "JS"], font: "./assets/font.woff2", moreGamesUrl: `https://g55.co/?utm_source=moreGamesButton&utm_medium=${encodeURIComponent(GAME_TITLE)}` },
  rules: { maxPlayers: 8, defaultWeaponSlot: 3 },
  sounds: { footsteps: "./assets/sounds/footsteps.ogg", jump: "./assets/sounds/jump.ogg", death: "./assets/sounds/death.ogg", hit: "./assets/sounds/damage.ogg", deploy: "./assets/sounds/deploy.ogg", reload: "./assets/sounds/reload.ogg", explosion: "./assets/sounds/explosion.ogg" },
  maps: {
    defaultId: "map_mansion",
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
