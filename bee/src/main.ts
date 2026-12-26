import {t} from "./core/words";
import "./ui/styles.css";
import {fitViewport} from "./core/fitViewport";
import {lockZoom} from "./core/lockZoom";
import {watchForUpdates} from "./core/updates";
import {Game} from "./game";
import {loadModels} from "./render/models";

const app = document.getElementById("app");
if (!app) {
  throw new Error("#app missing");
}

lockZoom();

// Before the Game, which hangs the maze's controls off the same handle: the
// console API has to exist for there to be anything to hang them on. The
// update polling this also starts is a no-op in development.
watchForUpdates(app);

void start(app);

/**
 * Fetch the models, then build the game out of them.
 *
 * Until they land there is nothing to show but the sky, and if they never do
 * — a train, a tunnel — there is a button to press rather than a blank page.
 */
async function start(host: HTMLElement): Promise<void> {
  const notice = document.createElement("div");
  notice.className = "loading card";
  host.appendChild(notice);

  for (;;) {
    notice.textContent = t("Waking up the bees…");
    try {
      await loadModels();
      break;
    } catch (error) {
      console.error("models failed to load", error);
      await askToRetry(notice);
    }
  }
  notice.remove();

  const game = new Game(host);

  // CSS alone can't be trusted to mean "the screen" in an installed iPad app.
  fitViewport(host, () => game.resize());
}

/** Resolves when they ask for another go. */
function askToRetry(notice: HTMLElement): Promise<void> {
  return new Promise(resolve => {
    notice.textContent = t("The bees are still asleep.");
    const again = document.createElement("button");
    again.type = "button";
    again.textContent = t("Try again");
    again.addEventListener("click", () => resolve(), {once: true});
    notice.appendChild(again);
  });
}
