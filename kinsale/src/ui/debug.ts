import {GAUGE} from "../config";
import {t} from "../core/words";
import {buildDialog} from "./dialog";
import {copyText} from "./sharing";

// The card of figures for whoever is making the game: how quickly it is drawn,
// what it is using and what was going on whenever it stuck. It is for copying
// and sending, so the figures themselves are in English whoever is reading.

const CSS = `
.k-debug { display: flex; flex-direction: column; min-height: 0; flex: 1;
  padding: 0 16px 16px; gap: 12px; }
.k-debug pre { flex: 1; min-height: 0; margin: 0; padding: 12px; overflow: auto;
  border-radius: 16px; background: #e6edf4; white-space: pre-wrap;
  overflow-wrap: anywhere; font: 500 13px/1.45 ui-monospace, Menlo, monospace;
  touch-action: pan-y; overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch; -webkit-user-select: text;
  user-select: text; }
.k-thanking > div:has(.k-debug) { width: min(680px, 100%); }
`;

/** Gives back what opens it, out of the button that was pressed. */
export function buildDebug(
  host: HTMLElement,
  write: () => string,
): (from: HTMLElement) => void {
  const sheet = document.createElement("style");
  sheet.textContent = CSS;
  document.head.append(sheet);
  const dialog = buildDialog(host, "k-debug");
  dialog.title(t("Debug info"));
  const words = document.createElement("pre");
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "ui-interactive";
  const ready = t("Copy to clipboard");
  copy.textContent = ready;
  copy.addEventListener("click", () => {
    void copyText(words.textContent ?? "").then(done => {
      copy.textContent = t(done ? "Copied!" : "Could not copy");
      setTimeout(() => (copy.textContent = ready), GAUGE.says);
    });
  });
  dialog.body.append(words, copy);
  return from => {
    words.textContent = write();
    dialog.show(true, from);
    words.scrollTop = 0;
  };
}
