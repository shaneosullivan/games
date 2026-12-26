import "./ui/styles.css";
import {lockZoom} from "./core/lockZoom";
import {always, t} from "./core/words";
import {Game} from "./game";

// Before anything else: a page zoomed in by a stray pinch has its buttons off
// the edge, and there is no way to get them back.
lockZoom();
always(() => {
  document.title = t("Pets");
});

const app = document.getElementById("app");
if (!app) {
  throw new Error("missing #app element");
}
const ui = document.createElement("div");
ui.className = "ui";
app.append(ui);

declare global {
  interface Window {
    /** The live game, for driving it from the console. */
    game: Game;
  }
}
window.game = new Game(app, ui);
