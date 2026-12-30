import {tapAnyway} from "../../../shared/tapAnyway";
import {t} from "../core/words";

// The two buttons there are in a rally car: one for the sound of the engine and
// one for the co-driver's voice, each to be had without the other.

const CSS = `
.k-car-sounds { position: absolute; display: flex; gap: 8px;
  right: max(12px, env(safe-area-inset-right));
  top: calc(max(12px, env(safe-area-inset-top)) + 62px); }
.k-car-sounds[hidden], .k-dressing .k-car-sounds,
.k-choosing ~ .k-car-sounds { display: none; }
.k-car-sounds button { width: 52px; height: 52px; padding: 0; border: 0;
  display: grid; place-items: center; border-radius: 50%; color: #fff;
  background: rgba(16,38,60,0.82); touch-action: none;
  box-shadow: 0 0 0 2px rgba(255,255,255,0.7), 0 4px 14px rgba(0,20,40,0.3);
  -webkit-tap-highlight-color: transparent; }
.k-car-sounds button:active { background: #0b1c2e; }
.k-car-sounds svg { width: 32px; height: 32px; pointer-events: none; }
.k-car-sounds .slash { display: none; }
.k-car-sounds .off { color: rgba(255,255,255,0.6); }
.k-car-sounds .off .slash { display: block; }
/* Against the clock the corner is empty, and the notes come down the middle. */
.k-racing .k-car-sounds { right: auto;
  left: max(12px, env(safe-area-inset-left));
  top: max(12px, env(safe-area-inset-top)); }
.k-racing:has(.k-car-sounds:not([hidden])) .k-top { padding-left: 112px; }
@media (max-width: 560px) {
  .k-racing .k-car-sounds { gap: 6px; }
  .k-racing .k-car-sounds button { width: 46px; height: 46px; }
  .k-racing:has(.k-car-sounds:not([hidden])) .k-top { padding-left: 98px;
    gap: 8px; }
  .k-racing:has(.k-car-sounds:not([hidden])) .k-lap { font-size: 32px; }
}
/* The thanks are there already on the smallest: these go under them. */
@media (max-width: 370px) {
  .k-car-sounds { top: calc(max(12px, env(safe-area-inset-top)) + 124px); }
}
`;

export type CarNoise = "engine" | "voice";

const LOOKS: Record<CarNoise, {art: string; on: string; off: string}> = {
  engine: {
    art: `<path d="M17 9h14M24 9v6" stroke="currentColor" stroke-width="4.500"
      stroke-linecap="round"/><path d="M14 15h19l3 6h4v-4h5v19h-5v-4h-4l-5
      7H17l-5-6H9v5H4V20h5v5h3v-7z" fill="currentColor"/>`,
    on: "Turn the engine on",
    off: "Turn the engine off",
  },
  voice: {
    art: `<path d="M18 6c8 0 13 5 13 12l4 7-4 2v6c0 2-1 3-3
      3h-4v7H9V31C5 28 4 24 4 20 4 12 10 6 18 6z" fill="currentColor"/>
      <path d="M38 22l5-3M39 29h6M38 36l5 3" stroke="currentColor"
      stroke-width="4" stroke-linecap="round"/>`,
    on: "Turn the co-driver on",
    off: "Turn the co-driver off",
  },
};

export function buildCarSounds(
  host: HTMLElement,
  heard: (what: CarNoise) => boolean,
  press: (what: CarNoise) => void,
): {tick(shown: boolean): void} {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "k-car-sounds";
  root.hidden = true;
  host.appendChild(root);

  const buttons = (["engine", "voice"] as const).map(what => {
    const {art, on, off} = LOOKS[what];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ui-interactive";
    b.innerHTML = `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      ${art}<path class="slash" d="M7 5l34 38" stroke="#10263c"
      stroke-width="10"/><path class="slash" d="M7 5l34 38" stroke="#ff6a5c"
      stroke-width="5" stroke-linecap="round"/></svg>`;
    let was: boolean | null = null;
    const draw = (): void => {
      const now = heard(what);
      if (now !== was) {
        was = now;
        b.classList.toggle("off", !now);
        // What pressing it will do, as the other sound button says.
        b.setAttribute("aria-label", t(now ? off : on));
      }
    };
    b.addEventListener("click", () => {
      press(what);
      buttons.forEach(one => one());
    });
    tapAnyway(b);
    root.appendChild(b);
    return draw;
  });

  return {
    tick(shown) {
      root.hidden = !shown;
      if (shown) {
        buttons.forEach(draw => draw());
      }
    },
  };
}
