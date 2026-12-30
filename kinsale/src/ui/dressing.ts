import {DEV} from "../config";
import {t} from "../core/words";
import {
  BODIES,
  BOTTOMS,
  CLOTHES,
  EXTRAS,
  EYE_COLOURS,
  HAIR,
  HAIR_COLOURS,
  HEIGHTS,
  Look,
  SKINS,
  anyLook,
  bodiless,
} from "../person/look";
import type {Dev} from "./readout";

// The settings button in the corner, and the panel it opens: whether there is
// gravity, and what the person looks like. They turn round and stand beside it while it is open, so that
// everything pressed is seen on them at once.

const COG = `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
  <path fill="currentColor" fill-rule="evenodd" d="M10.2 2h3.6l.5 2.6 1.7.7
  2.2-1.5 2.5 2.5-1.5 2.2.7 1.7 2.6.5v3.6l-2.6.5-.7 1.7 1.5 2.2-2.5 2.5-2.2-1.5
  -1.7.7-.5 2.6h-3.6l-.5-2.6-1.7-.7-2.2 1.5-2.5-2.5 1.5-2.2-.7-1.7L1.5 14v-3.6
  l2.6-.5.7-1.7-1.5-2.2 2.5-2.5L8 5.300l1.700-.7ZM12 8.500a3.600 3.600 0 1 0 0
  7.200 3.600 3.600 0 0 0 0-7.200Z"/></svg>`;

const CSS = `
.k-dress { position: absolute; inset: 0; pointer-events: none;
  font: 600 17px/1.1 system-ui, -apple-system, sans-serif; color: #fff; }
.k-dress button { font: inherit; color: inherit; pointer-events: auto;
  -webkit-tap-highlight-color: transparent; }
.k-cog { position: absolute; display: grid; place-items: center; padding: 0;
  top: max(12px, env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right)); width: 52px; height: 52px;
  border: 2px solid rgba(255,255,255,0.55); border-radius: 50%;
  background: rgba(20,40,60,0.42); touch-action: none; }
.k-cog:active { background: rgba(255,255,255,0.35); }
.k-panel { position: absolute; display: flex; flex-direction: column;
  box-sizing: border-box; pointer-events: auto; color: #1d2b3a;
  background: rgba(247,250,253,0.96); box-shadow: 0 8px 40px rgba(0,20,40,0.35);
  top: max(12px, env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right));
  bottom: max(12px, env(safe-area-inset-bottom));
  width: min(400px, 48vw); border-radius: 26px; overflow: hidden;
  transition: transform 320ms cubic-bezier(0.2,0.9,0.3,1), visibility 0s; }
.k-panel.shut { transform: translateX(calc(100% + 40px)); visibility: hidden;
  transition: transform 240ms ease-in, visibility 0s 240ms; }
/* Out of the way of a thumb at once: it goes down over the top of the stick. */
.k-panel.shut, .k-panel.shut * { pointer-events: none; }
@media (orientation: portrait) {
  .k-panel { top: auto; left: max(12px, env(safe-area-inset-left));
    width: auto; height: 50%; }
  .k-panel.shut { transform: translateY(calc(100% + 40px)); }
}
@media (prefers-reduced-motion: reduce) {
  .k-panel, .k-panel.shut { transition: none; }
}
.k-panel header, .k-panel footer { display: flex; align-items: center;
  gap: 10px; padding: 12px 16px; flex: none; }
.k-panel h2 { margin: 0; flex: 1; font-size: 22px; padding: 12px 0;
  touch-action: manipulation; -webkit-user-select: none; user-select: none;
  -webkit-tap-highlight-color: transparent; }
.k-panel.k-dev { background: #bfe3fb; }
.k-panel.k-dev .k-row button:not(.k-dab)[aria-pressed="true"] {
  background: #fff; }
.k-panel .k-any, .k-panel .k-done { border: 0; border-radius: 999px;
  min-height: 48px; padding: 0 20px; }
.k-panel .k-any { background: #dfe8f1; }
.k-panel .k-done { background: #1f7ae0; color: #fff; }
.k-choices { flex: 1; overflow-y: auto; padding: 0 16px 16px;
  touch-action: pan-y; overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch; }
.k-choices section { padding: 10px 0 6px; }
.k-choices h3 { margin: 0 0 8px; font-size: 16px; color: #4a5d70; }
.k-row { display: flex; flex-wrap: wrap; gap: 9px; }
.k-row button { min-width: 46px; height: 46px; border-radius: 23px;
  border: 3px solid transparent; padding: 0 15px; background: #dfe8f1;
  touch-action: pan-y; }
.k-row button.k-dab { width: 46px; padding: 0;
  box-shadow: inset 0 0 0 1px rgba(0,20,40,0.22); }
.k-row button[aria-pressed="true"] { border-color: #1f7ae0;
  background: #cfe3fb; }
.k-row button.k-dab[aria-pressed="true"] { border-color: #fff;
  box-shadow: 0 0 0 4px #1f7ae0; }
.k-dressing .k-hud, .k-dressing .k-cog { visibility: hidden; }
/* The places say for themselves that they are to be seen, when they are out. */
.k-dressing .k-hud .k-pop { visibility: hidden !important;
  pointer-events: none !important; }
`;

const css = (hex: number): string => `#${hex.toString(16).padStart(6, "0")}`;

/** Everything there is to choose, in the order it is asked. A list of numbers
 *  is dabs of paint and a list of words is words. */
const CHOICES: ReadonlyArray<
  readonly [string, keyof Look, ReadonlyArray<number> | ReadonlyArray<string>]
> = [
  ["Body", "body", BODIES],
  ["Skin", "skin", SKINS],
  ["Hair", "hair", HAIR],
  ["Hair colour", "hairColour", HAIR_COLOURS],
  ["Eyes", "eyes", EYE_COLOURS],
  ["Extras", "extra", EXTRAS],
  ["Height", "height", HEIGHTS],
  ["Top", "top", CLOTHES],
  ["Bottoms", "bottoms", BOTTOMS],
  ["Bottoms colour", "bottomsColour", CLOTHES],
  ["Shoes", "shoes", CLOTHES],
];

export function buildDressing(
  host: HTMLElement,
  first: Look,
  heavy: boolean,
  speeds: boolean,
  firstDev: Dev,
  on: {
    open(open: boolean): void;
    wear(look: Look): void;
    /** Whether there is to be gravity. */
    weigh(heavy: boolean): void;
    /** Whether the buttons for how fast to go are to be on the screen. */
    speeds(shown: boolean): void;
    /** What is wanted of the settings for whoever is making the game. */
    dev(dev: Dev): void;
  },
): void {
  const sheet = document.createElement("style");
  sheet.textContent = CSS;
  document.head.append(sheet);

  let look = {...first};
  const root = document.createElement("div");
  root.className = "k-dress";

  const button = (name: string, className: string): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `ui-interactive ${className}`;
    b.textContent = name;
    return b;
  };

  const cog = button("", "k-cog");
  cog.innerHTML = COG;
  cog.setAttribute("aria-label", t("Settings"));

  const panel = document.createElement("div");
  panel.className = "k-panel shut ui-interactive";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", t("Settings"));
  const header = document.createElement("header");
  const title = document.createElement("h2");
  title.textContent = t("Settings");
  const any = button(t("Surprise me"), "k-any");
  const done = button(t("Done"), "k-done");
  header.append(title, any, done);

  const choices = document.createElement("div");
  choices.className = "k-choices";
  const marks: Array<() => void> = [];
  /** A heading with a row under it to put buttons in. */
  const ask = (name: string): HTMLElement => {
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    heading.textContent = t(name);
    const row = document.createElement("div");
    row.className = "k-row";
    section.append(heading, row);
    choices.append(section);
    return row;
  };
  let dev = {...firstDev};
  const making = ask("Developer");
  marks.push(() => {
    making.parentElement!.hidden = !dev.on;
    panel.classList.toggle("k-dev", dev.on);
  });
  for (const [name, key] of [
    ["FPS", "fps"],
    ["Latitude and longitude", "spot"],
  ] as const) {
    const b = button(t(name), "");
    b.addEventListener("click", () => {
      dev = {...dev, [key]: !dev[key]};
      mark();
      on.dev(dev);
    });
    marks.push(() => b.setAttribute("aria-pressed", String(dev[key])));
    making.append(b);
  }
  let taps = 0;
  let tapped = -Infinity;
  // Not a click: core/noBubble.ts takes those away from quick taps on anything
  // but a button, and on an iPad or an iPhone the fifth would never come.
  title.addEventListener("pointerdown", e => {
    taps = e.timeStamp - tapped < DEV.apart * 1000 ? taps + 1 : 1;
    tapped = e.timeStamp;
    if (taps < DEV.taps) {
      return;
    }
    taps = 0;
    // Put away, they are off too, or there would be no seeing how to stop them.
    dev = {on: !dev.on, fps: false, spot: false};
    mark();
    choices.scrollTop = 0;
    on.dev(dev);
  });

  /** Something that is one way or the other. */
  const either = (
    name: string,
    first: boolean,
    ways: ReadonlyArray<readonly [string, boolean]>,
    pick: (is: boolean) => void,
  ): void => {
    let now = first;
    const row = ask(name);
    for (const [way, is] of ways) {
      const b = button(t(way), "");
      b.addEventListener("click", () => {
        now = is;
        mark();
        pick(is);
      });
      marks.push(() => b.setAttribute("aria-pressed", String(now === is)));
      row.append(b);
    }
  };
  for (const [name, key, options] of CHOICES) {
    const row = ask(name);
    if (key !== "body") {
      // Nobody has no hair to choose.
      const section = row.parentElement!;
      marks.push(() => (section.hidden = bodiless(look)));
    }
    options.forEach((option, n) => {
      const paint = typeof option === "number";
      const b = button(paint ? "" : t(option), paint ? "k-dab" : "");
      if (paint) {
        b.style.background = css(option);
        b.setAttribute("aria-label", `${t(name)} ${n + 1}`);
      }
      b.addEventListener("click", () => {
        look = {...look, [key]: n};
        change();
      });
      marks.push(() => b.setAttribute("aria-pressed", String(look[key] === n)));
      if (option === "Female") {
        // Who everybody is to begin with comes first. In the list itself it is
        // second for good, as what was chosen is kept by its place there.
        row.prepend(b);
      } else {
        row.append(b);
      }
    });
  }
  // Last, as how they look is what everybody comes here for.
  either(
    "Gravity",
    heavy,
    [
      ["Off: I can fly", false],
      ["On: I can climb", true],
    ],
    is => on.weigh(is),
  );
  either(
    "Speed buttons",
    speeds,
    [
      ["Hide", false],
      ["Show", true],
    ],
    is => on.speeds(is),
  );
  panel.append(header, choices);

  const mark = (): void => marks.forEach(m => m());
  const change = (): void => {
    mark();
    on.wear(look);
  };
  const show = (open: boolean): void => {
    panel.classList.toggle("shut", !open);
    host.classList.toggle("k-dressing", open);
    on.open(open);
  };
  cog.addEventListener("click", () => show(true));
  done.addEventListener("click", () => show(false));
  any.addEventListener("click", () => {
    look = anyLook();
    change();
  });
  window.addEventListener("keydown", e => {
    if (e.key === "Escape" && !panel.classList.contains("shut")) {
      show(false);
    }
  });

  mark();
  root.append(cog, panel);
  host.append(root);
}
