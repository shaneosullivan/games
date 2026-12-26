import "./ui/styles.css";
import {Game} from "./game";

const app = document.getElementById("app");
if (!app) {
  throw new Error("missing #app element");
}

// Holding a finger down is how these games are played, and on Android that is
// also how a menu is asked for: "Save image", over the top of the controls.
document.addEventListener("contextmenu", e => e.preventDefault());

// The UI lives on its own layer above the canvas, not inside #app, so nothing
// the renderer does to its container can disturb it.
const ui = document.createElement("div");
ui.id = "ui";
document.body.appendChild(ui);

const game = new Game(app, ui);

// The whole toolkit for driving the game from devtools, the way the bee game
// does it — there is no test suite here, so this is how a change gets checked.
if (import.meta.env.DEV) {
  (window as unknown as {game: Game}).game = game;
}
