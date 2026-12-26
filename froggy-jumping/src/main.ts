import {Game} from "./game";

// Froggy jumping: a frog crossing a lake, island to island. See
// docs/plan-for-app.md for what it is meant to be, and game.ts for how.

const app = document.getElementById("app");
if (!app) {
  throw new Error("missing #app element");
}
app.style.position = "relative";

// Holding a finger down is how these games are played, and on Android that is
// also how a menu is asked for: "Save image", over the top of the controls.
document.addEventListener("contextmenu", e => e.preventDefault());

const game = new Game(app);
if (import.meta.env.DEV) {
  // The live game, for driving it from the console while working on it.
  (window as unknown as {game: Game}).game = game;
}
