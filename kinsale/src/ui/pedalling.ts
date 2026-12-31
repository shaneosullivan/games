import {Slide} from "./slide";

// How fast to pedal: a bar for the right thumb, like the ones in Sam's Bar, for
// as long as they are on a bicycle. Up is faster, and it stays where it is put.
// The handbrake gets smaller, and moves over for it.

const CSS = `
.k-slide.k-pedal { background: rgba(20,40,60,0.55); }
.k-pedal i { position: absolute; left: 0; right: 0; text-align: center;
  font-style: normal; font-size: 26px; line-height: 1; opacity: 0.85;
  pointer-events: none; }
.k-pedal i:first-child { top: 21px; }
.k-pedal i:nth-child(2) { bottom: 21px; }
.k-hud.k-pedalled .k-brake { width: 84px; height: 84px;
  right: calc(max(12px, env(safe-area-inset-right)) + 88px);
  bottom: max(9%, calc(env(safe-area-inset-bottom) + 44px)); }
.k-hud.k-pedalled .k-brake svg { width: 44px; height: 44px; }
`;

const FASTER = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 20l10-9 10 9M10 30l10-9 10 9"/></svg>`;

export function buildPedalling(
  host: HTMLElement,
  hud: HTMLElement,
  push: (much: number) => void,
): {show(much: number | null): void} {
  const style = document.createElement("style");
  const slide = new Slide(
    host,
    "right",
    "Speed",
    FASTER,
    v => `${Math.round((1 - v) * 100)}%`,
    100,
    v => push(1 - v),
  );
  // After the slide's own, to have the last word.
  style.textContent = CSS;
  document.head.appendChild(style);
  const {root} = slide;
  root.classList.add("k-pedal", "ui-interactive");
  root.hidden = true;
  for (const face of ["🐢", "🐇"]) {
    const end = document.createElement("i");
    end.textContent = face;
    end.setAttribute("aria-hidden", "true");
    root.prepend(end);
  }
  return {
    /** How far up it is, or null to put it away. */
    show(much) {
      const away = much === null;
      if (root.hidden !== away) {
        root.hidden = away;
        slide.letGo();
        hud.classList.toggle("k-pedalled", !away);
      }
      if (much !== null && !slide.taken && slide.value !== 1 - much) {
        slide.set(1 - much);
      }
    },
  };
}
