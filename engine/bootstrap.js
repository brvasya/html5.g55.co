// Importing this entry does not start a game. The portable launcher selects one
// engine first; failures during startup never trigger a second engine instance.
import { createPreloader } from "./preloader.js?v=lang1";

export async function bootstrapGame(configUrl) {
  const preloader = createPreloader();
  try {
    const url = new URL(configUrl, document.baseURI);
    const [{ startGame }, module] = await Promise.all([
      import("./main.js?v=controls1"), import(url.href)
    ]);
    await startGame(module.GAME_CONFIG || module.default, preloader);
  } catch (error) { preloader.fail(); throw error; }
}

// Previously published launch pages can still load the local game with their original entry point.
export { bootstrapGame as bootstrapMultiplayer };

// Keep explicit <script src="…/bootstrap.js" data-game-config="…"> entries working.
const direct = typeof document !== "undefined" && [...document.querySelectorAll("script[data-game-config][src]")]
  .find(script => script.src === import.meta.url);
if (direct) {
  try { await bootstrapGame(direct.dataset.gameConfig); }
  catch (error) { console.error(error); }
}
