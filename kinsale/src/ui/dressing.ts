import {CLOCK, DEV} from "../config";
import {rightNow} from "../core/clock";
import {sunTimes} from "../render/solar";
import type {Moment} from "../render/solar";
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
  seenOrNot,
} from "../person/look";
import type {Dev} from "./readout";

// The settings button in the corner, and the panel it opens. It has two tabs:
// what the person looks like, and how the world is, which is the time there,
// whether there is gravity, and the buttons for speed. They turn round and
// stand beside it while it is open, so that everything pressed is seen on them
// at once.

/** A cog wheel. It is on the card in arrival/tips.ts too. */
export const COG = `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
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
  top: calc(env(safe-area-inset-top) + 12px);
  right: max(12px, env(safe-area-inset-right)); width: 52px; height: 52px;
  border: 2px solid rgba(255,255,255,0.55); border-radius: 50%;
  background: rgba(20,40,60,0.42); touch-action: none; }
.k-cog:active { background: rgba(255,255,255,0.35); }
.k-panel { position: absolute; display: flex; flex-direction: column;
  box-sizing: border-box; pointer-events: auto; color: #1d2b3a;
  background: rgba(247,250,253,0.96); box-shadow: 0 8px 40px rgba(0,20,40,0.35);
  top: calc(env(safe-area-inset-top) + 12px);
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
.k-panel .k-any { background: #dfe8f1; width: 100%; margin-top: 4px; }
.k-tabs { display: flex; flex: none; margin: 0 16px 8px; padding: 4px;
  border-radius: 26px; background: #dfe8f1; }
.k-tabs button { flex: 1; min-height: 44px; border: 0; border-radius: 22px;
  background: none; color: #4a5d70; touch-action: manipulation; }
.k-tabs button[aria-selected="true"] { background: #fff; color: #1d2b3a;
  box-shadow: 0 1px 5px rgba(0,20,40,0.22); }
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
.k-when { flex-wrap: nowrap; align-items: center; margin-bottom: 10px; }
.k-when input { flex: 1; min-width: 0; height: 46px; margin: 0;
  accent-color: #f2a01f; touch-action: none; pointer-events: auto; }
.k-when output { width: 58px; text-align: right; font-size: 20px;
  font-variant-numeric: tabular-nums; }
.k-quick { flex-wrap: nowrap; gap: 6px; }
.k-quick button { flex: 1 1 auto; padding: 0 4px; font-size: 16px; }
.k-choices section p { margin: 10px 2px 0; font-size: 15px; font-weight: 500;
  color: #4a5d70; }
.k-row input[type="date"] { font: inherit; color: inherit; height: 46px;
  box-sizing: border-box; min-width: 170px; border: 0; border-radius: 23px;
  padding: 0 16px; background: #dfe8f1; pointer-events: auto; }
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

/** The ways the town can be drawn, in the order of LEVELS in core/device.ts. */
const LEVEL_NAMES = ["High", "Medium", "Good", "Low", "Lowest"] as const;

/** How wide the knob of a slider is, about, in pixels. */
const KNOB = 22;

/** The clock and the calendar, which move the sun. */
function askWhen(
  ask: (name: string) => HTMLElement,
  button: (name: string, className: string) => HTMLButtonElement,
  first: Moment,
  tell: (when: Moment) => void,
): (when: Moment) => void {
  let when = {...first};
  const two = (n: number): string => String(n).padStart(2, "0");
  const clock = (minutes: number): string =>
    `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;

  const row = ask("Time of day");
  row.classList.add("k-when");
  const slide = document.createElement("input");
  slide.type = "range";
  slide.className = "ui-interactive";
  slide.min = "0";
  slide.max = "1439";
  slide.setAttribute("aria-label", t("Time of day"));
  const says = document.createElement("output");
  row.append(slide, says);
  const quick = document.createElement("div");
  quick.className = "k-row k-quick";
  const times = document.createElement("p");
  row.after(quick, times);

  const dates = ask("Date");
  const date = document.createElement("input");
  date.type = "date";
  date.className = "ui-interactive";
  date.min = `${CLOCK.years[0]}-01-01`;
  date.max = `${CLOCK.years[1]}-12-31`;
  date.setAttribute("aria-label", t("Date"));
  const now = button(t("Now"), "");
  dates.append(date, now);

  let sun = sunTimes(when);
  const show = (): void => {
    slide.value = String(when.minutes);
    says.textContent = clock(when.minutes);
    slide.setAttribute("aria-valuetext", clock(when.minutes));
    const on = `${when.year}-${two(when.month)}-${two(when.day)}`;
    // Not while it is being typed in, or the end of it would be taken away.
    if (date.value !== on) {
      date.value = on;
    }
    times.textContent = `${t("Sunrise")} ${clock(sun.rise)} · ${t("Sunset")} ${clock(sun.set)}`;
  };
  const change = (to: Partial<Moment>): void => {
    when = {...when, ...to};
    if (to.day) {
      sun = sunTimes(when);
    }
    show();
    tell(when);
  };
  slide.addEventListener("input", () => change({minutes: Number(slide.value)}));
  // A finger is followed from here. Its own way needs the touch, which
  // core/noBubble.ts turns down, so on an iPhone it would not move; and there
  // it has to be taken by the knob, where this is anywhere along it.
  const follow = (e: PointerEvent): void => {
    if (e.pointerType === "mouse" || !slide.hasPointerCapture(e.pointerId)) {
      return;
    }
    const {left, width} = slide.getBoundingClientRect();
    // The middle of the knob stops half of one short of either end.
    const share = (e.clientX - left - KNOB / 2) / (width - KNOB);
    const minutes = Math.round(Math.min(1, Math.max(0, share)) * 1439);
    if (minutes !== when.minutes) {
      change({minutes});
    }
  };
  slide.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse") {
      slide.setPointerCapture(e.pointerId);
      follow(e);
    }
  });
  slide.addEventListener("pointermove", follow);
  date.addEventListener("change", () => {
    const [year, month, day] = date.value.split("-").map(Number);
    if (day && year >= CLOCK.years[0] && year <= CLOCK.years[1]) {
      change({year, month, day});
    } else {
      show();
    }
  });
  for (const [name, at] of [
    ["Sunrise", () => sun.rise + CLOCK.after],
    ["Midday", () => sun.noon],
    ["Sunset", () => sun.set - CLOCK.before],
    ["Night", () => CLOCK.night],
  ] as const) {
    const b = button(t(name), "");
    b.addEventListener("click", () => change({minutes: at()}));
    quick.append(b);
  }
  now.addEventListener("click", () => change(rightNow()));
  show();
  return to => {
    when = {...to};
    sun = sunTimes(when);
    show();
  };
}

/** For when it is not in here that something is changed: see src/together. */
export interface Settings {
  /** Somebody else has changed the world. */
  world(heavy: boolean, when: Moment): void;
  /** Whether everybody has to have a body, as there are others to see them. */
  seen(must: boolean): void;
}

/** Only where it is not in the row along the top: see .k-sound in ui/hud.ts. */
const SOUND_CSS = `
.k-dress .k-hush { flex: none; width: 46px; height: 46px; margin-left: auto;
  color: #1d2b3a; background: #dfe8f1; border: 0; display: none; }
@media (orientation: portrait) and (max-width: 640px) {
  .k-dress .k-hush { display: grid; }
}
`;

export function buildDressing(
  host: HTMLElement,
  first: Look,
  heavy: boolean,
  speeds: boolean,
  firstDev: Dev,
  firstMoment: Moment,
  /** What was picked, if anything was, and what it is being drawn as. */
  detail: {picked: number | null; level: number},
  hush: HTMLElement,
  on: {
    open(open: boolean): void;
    wear(look: Look): void;
    /** Whether there is to be gravity. */
    weigh(heavy: boolean): void;
    /** Whether the buttons for how fast to go are to be on the screen. */
    speeds(shown: boolean): void;
    /** What day it is to be, and what time. */
    time(when: Moment): void;
    /** What is wanted of the settings for whoever is making the game. */
    dev(dev: Dev): void;
    /** How much detail the town is to have, by its place in LEVELS, or null to
     *  leave it to the game. The town has to be built again for it. */
    detail(level: number | null): void;
    /** The card of figures, out of this button. */
    debug(from: HTMLElement): void;
  },
): Settings {
  const sheet = document.createElement("style");
  sheet.textContent = CSS + SOUND_CSS;
  document.head.append(sheet);

  let look = {...first};
  let must = false;
  /** How they are, which while they must be seen is not all that they chose. */
  const worn = (): Look => (must ? seenOrNot(look, false) : look);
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
  hush.classList.add("k-hush");
  header.append(title, hush, done);

  const marks: Array<() => void> = [];
  const tabs = document.createElement("div");
  tabs.className = "k-tabs";
  tabs.setAttribute("role", "tablist");
  let shown = "Me";
  /** One tab and what is under it, which scrolls by itself, so that each is
   *  where it was left. */
  const page = (name: string): HTMLElement => {
    const tab = button(t(name), "");
    tab.id = `k-tab-${name}`;
    tab.setAttribute("role", "tab");
    const under = document.createElement("div");
    under.className = "k-choices";
    under.id = `k-page-${name}`;
    under.setAttribute("role", "tabpanel");
    under.setAttribute("aria-labelledby", tab.id);
    tab.setAttribute("aria-controls", under.id);
    tab.addEventListener("click", () => {
      shown = name;
      mark();
    });
    marks.push(() => {
      tab.setAttribute("aria-selected", String(shown === name));
      under.hidden = shown !== name;
    });
    tabs.append(tab);
    return under;
  };
  const me = page("Me");
  const world = page("World");
  /** The one that is being filled. */
  let choices = me;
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
  me.append(any);
  let dev = {...firstDev};
  const making = ask("Developer");
  marks.push(() => {
    forMakers.forEach(row => (row.parentElement!.hidden = !dev.on));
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
  const levels = ask("Detail (loads the town again)");
  const names = LEVEL_NAMES.map(name => t(name));
  for (const [name, level] of [
    [
      detail.picked === null
        ? `${t("Automatic")} (${names[detail.level]})`
        : t("Automatic"),
      null,
    ],
    ...names.map((name, n) => [name, n] as const),
  ] as const) {
    const b = button(name, "");
    b.setAttribute("aria-pressed", String(detail.picked === level));
    b.addEventListener("click", () => {
      if (detail.picked !== level) {
        on.detail(level);
      }
    });
    levels.append(b);
  }
  const figures = button(t("Debug info"), "");
  figures.addEventListener("click", () => on.debug(figures));
  ask("How well it is running").append(figures);
  const forMakers = [making, levels, figures.parentElement!];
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
    // Where the switches for it are.
    shown = "Me";
    mark();
    me.scrollTop = 0;
    on.dev(dev);
  });

  /** Something that is one way or the other. */
  const either = (
    name: string,
    first: boolean,
    ways: ReadonlyArray<readonly [string, boolean]>,
    pick: (is: boolean) => void,
  ): ((is: boolean) => void) => {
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
    return is => {
      now = is;
      mark();
    };
  };
  for (const [name, key, options] of CHOICES) {
    const row = ask(name);
    if (key !== "body") {
      // Nobody has no hair to choose.
      const section = row.parentElement!;
      marks.push(() => (section.hidden = bodiless(worn())));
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
      marks.push(() =>
        b.setAttribute("aria-pressed", String(worn()[key] === n)),
      );
      if (key === "body" && option === "None") {
        marks.push(() => (b.hidden = must));
      }
      if (option === "Female") {
        // Who everybody is to begin with comes first. In the list itself it is
        // second for good, as what was chosen is kept by its place there.
        row.prepend(b);
      } else {
        row.append(b);
      }
    });
  }
  choices = world;
  const setWhen = askWhen(ask, button, firstMoment, on.time);
  const setHeavy = either(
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
  panel.append(header, tabs, me, world);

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
  return {
    world: (is, when) => {
      setHeavy(is);
      setWhen(when);
    },
    seen: is => {
      must = is;
      mark();
    },
  };
}
