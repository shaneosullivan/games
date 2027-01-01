import type {ScreenLog} from "../core/screenLog";

// Lines round the edges of things, for a picture to be taken of the screen when
// there is a strip that the game does not fill. Pink is the page's, where the
// game does not reach. Black that is outside the red line is not the page's at
// all: the phone has put the page somewhere else. The figures are on it too, so
// that the one picture says everything, and in English whoever is reading.

const CSS = `
html.k-edged { background: #ff00c8 !important; }
.k-edges { position: fixed; inset: 0; z-index: 90; pointer-events: none;
  box-sizing: border-box; border: 3px solid #ff2b2b;
  font: 600 11px/1.35 ui-monospace, Menlo, monospace; color: #fff; }
.k-edges.game { position: absolute; border: 0; outline: 3px dashed #ffe14a;
  outline-offset: -7px; }
.k-edges.safe { border: 2px solid #35e06a;
  inset: env(safe-area-inset-top) env(safe-area-inset-right)
    env(safe-area-inset-bottom) env(safe-area-inset-left); }
.k-edges p { position: absolute; left: 50%; top: 50%; width: min(330px, 80%);
  transform: translate(-50%, -50%); box-sizing: border-box; margin: 0;
  padding: 8px 10px; border-radius: 10px; background: rgba(0,0,0,0.72);
  white-space: pre-wrap; }
`;

/** Gives back what puts them on and takes them off, which says which it did. */
export function buildEdges(app: HTMLElement, log: ScreenLog): () => boolean {
  const sheet = document.createElement("style");
  sheet.textContent = CSS;
  const line = (kind: string): HTMLElement => {
    const el = document.createElement("div");
    el.className = `k-edges ${kind}`;
    return el;
  };
  const page = line("page");
  const game = line("game");
  const safe = line("safe");
  const words = document.createElement("p");
  page.append(words);
  const write = (): void => {
    words.textContent =
      "red: page, yellow: game, green: safe\npink: page with no game on it\n" +
      log.short.replaceAll("; ", "\n");
  };
  let on = false;
  return () => {
    on = !on;
    document.documentElement.classList.toggle("k-edged", on);
    if (on) {
      document.head.append(sheet);
      app.append(game);
      // Red last, as the two are in the same place where nothing is in the way.
      document.body.append(safe, page);
      write();
    } else {
      for (const el of [sheet, game, page, safe]) {
        el.remove();
      }
    }
    log.onChange = on ? write : () => {};
    return on;
  };
}
