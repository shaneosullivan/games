import "./ui/styles.css";
import {Game} from "./game";

const app = document.getElementById("app");
if (!app) {
  throw new Error("missing #app element");
}

// Holding a finger down is how these games are played, and on Android that is
// also how a menu is asked for: "Save image", over the top of the controls.
document.addEventListener("contextmenu", e => e.preventDefault());

// The UI layer sits over the canvas: the HUD, the stick, the overlays and the
// corner buttons all live here rather than in the scene.
const ui = document.createElement("div");
ui.className = "ui";
app.appendChild(ui);

const game = new Game(app, ui);

// The whole live game, for driving it from the console while it is built.
// See CLAUDE.md — there is no test suite, and this is how a change is checked.
declare global {
  interface Window {
    game: Game;
  }
}
window.game = game;
