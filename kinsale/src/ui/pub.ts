import {Joystick} from "../../../shared/touchControls";
import {tapAnyway} from "../../../shared/tapAnyway";
import {t} from "../core/words";
import {
  type Brand,
  MARKS,
  NAMES,
  type Score,
  shown,
  verdictOf,
} from "../pub/stout";
import {share} from "./sharing";

// Sam's Bar, on the glass: the button to go in, and inside, the stick, the two
// things to slide while a pint is being pulled, what it was worth, and what
// there is to press with an empty glass. The class k-in-pub on whatever
// everything is in puts away all that belongs to the town.

const CSS = `
.k-pub { position: absolute; inset: 0; pointer-events: none; color: #fff;
  font: 700 18px/1.25 system-ui, -apple-system, sans-serif;
  user-select: none; -webkit-user-select: none; }
.k-pub [hidden] { display: none !important; }
.k-in-pub > :not(canvas):not(.k-pub):not(.k-sound) { display: none !important; }
.k-in-pub:has(.k-pub-card:not([hidden])) .k-sound {
  display: none !important; }
.k-pub-air { position: absolute; inset: 0; pointer-events: auto;
  touch-action: none; }
.k-pub button { font: inherit; color: #fff; border: 0; touch-action: none;
  pointer-events: auto; -webkit-tap-highlight-color: transparent; }
.k-pub-ask { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; top: calc(max(12px, env(safe-area-inset-top)) + 62px);
  min-height: 60px; padding: 0 30px; border-radius: 999px; font-size: 22px;
  background: #e2552f; box-shadow: 0 6px 24px rgba(0,20,40,0.35);
  animation: k-pub-in 260ms cubic-bezier(0.34,1.7,0.5,1); }
.k-pub .k-pub-ask:active { background: #c2431f; }
.k-pub-out { position: absolute; left: max(12px, env(safe-area-inset-left));
  top: max(12px, env(safe-area-inset-top)); min-height: 48px; padding: 0 20px;
  border-radius: 999px; background: rgba(20,12,8,0.62); }
.k-pub-brands { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; display: flex; gap: 6px; padding: 5px;
  top: calc(max(12px, env(safe-area-inset-top)) + 122px);
  border-radius: 20px; background: rgba(20,12,8,0.78);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.6); }
.k-pub .k-pub-brands button { min-height: 50px; padding: 0 20px;
  border-radius: 15px; background: none; font-size: 19px; }
.k-pub .k-pub-brands button[aria-checked="true"] { background: #ffd23a;
  color: #20130a; }
.k-pub-hint { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; max-width: min(430px, calc(100% - 40px));
  box-sizing: border-box; text-align: center; padding: 11px 22px;
  top: calc(max(12px, env(safe-area-inset-top)) + 58px); text-wrap: balance;
  border-radius: 22px; background: rgba(20,12,8,0.72); font-size: 19px; }
.k-pub-hint.bad { background: #c42a20; }
.k-pub-hint i { display: block; height: 6px; margin-top: 8px;
  border-radius: 3px; background: rgba(255,255,255,0.25); overflow: hidden; }
.k-pub-hint i::after { content: ""; display: block; height: 100%;
  width: calc(var(--done) * 100%); background: #ffd23a; border-radius: 3px; }
.k-slide { position: absolute; width: 68px; height: min(44%, 330px);
  bottom: max(9%, calc(env(safe-area-inset-bottom) + 44px));
  border-radius: 34px; pointer-events: auto; touch-action: none;
  background: rgba(20,12,8,0.6); box-shadow: 0 0 0 2px rgba(255,255,255,0.55);
  cursor: grab; outline-offset: 5px; }
.k-slide.left { left: max(12px, env(safe-area-inset-left)); }
.k-slide.right { right: max(12px, env(safe-area-inset-right)); }
.k-slide b { position: absolute; left: 5px; width: 58px; height: 58px;
  margin-top: -29px; border-radius: 50%; background: #fff; display: grid;
  place-items: center; box-shadow: 0 3px 12px rgba(0,0,0,0.45); }
.k-slide b svg { width: 38px; height: 38px; fill: none; stroke: #20130a;
  stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; }
.k-slide span { position: absolute; left: -20px; right: -20px; top: 100%;
  margin-top: 8px; text-align: center; font-size: 16px;
  text-shadow: 0 1px 5px #000; }
.k-slide em { position: absolute; left: 12px; right: 12px; top: 50%;
  height: 3px; margin-top: -1px; border-radius: 2px; background: #ffd23a; }
.k-slide em::after { content: "45°"; position: absolute; top: -10px;
  font: 700 14px/22px system-ui, sans-serif; color: #ffd23a;
  text-shadow: 0 1px 4px #000; }
.k-slide.left em::after { left: 62px; }
.k-pub-serve { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; bottom: max(5%, env(safe-area-inset-bottom));
  min-height: 56px; padding: 0 28px; border-radius: 999px;
  background: #e2552f; font-size: 20px; }

.k-pub-turn { position: absolute; inset: 0; margin: auto; width: fit-content;
  height: fit-content; max-width: min(400px, calc(100% - 40px));
  box-sizing: border-box; padding: 22px 28px; border-radius: 28px;
  display: grid; justify-items: center; gap: 12px; text-align: center;
  background: rgba(20,12,8,0.86); font-size: 24px; text-wrap: balance; }
.k-pub-turn[hidden] { display: none; }
.k-pub-turn small { font-size: 18px; font-weight: 600; color: #e9dcc4; }
.k-pub-lock { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; max-width: min(430px, calc(100% - 40px));
  bottom: max(6%, calc(env(safe-area-inset-bottom) + 16px));
  box-sizing: border-box; padding: 11px 22px; border-radius: 22px;
  text-align: center; text-wrap: balance; font-size: 17px;
  background: rgba(20,12,8,0.72); }
.k-pub-turn svg { display: block; width: 96px; height: 96px; fill: none;
  stroke: #ffd23a; stroke-width: 5; stroke-linecap: round;
  animation: k-pub-stand 2.6s ease-in-out infinite; }
.k-pub .k-pub-turn button { min-height: 50px; padding: 0 22px;
  border-radius: 999px; background: #6b4a30; font-size: 18px; }
@keyframes k-pub-stand { 0%, 20% { transform: rotate(-90deg); }
  55%, 100% { transform: none; } }
.k-pub-card { position: absolute; inset: 0; display: grid;
  place-items: center; pointer-events: auto; background: rgba(12,6,3,0.42);
  padding: max(12px, env(safe-area-inset-top)) 12px
    max(12px, env(safe-area-inset-bottom)); }
.k-pub-card > div { box-sizing: border-box; width: min(430px, 100%);
  max-height: 100%; overflow-y: auto; padding: 22px; border-radius: 28px;
  color: #22140b; background: #fffaf0; text-align: center;
  box-shadow: 0 18px 60px rgba(0,0,0,0.5);
  animation: k-pub-in 300ms cubic-bezier(0.34,1.4,0.5,1); }
.k-pub-card h2 { margin: 0; font-size: 28px; line-height: 1.15; }
.k-pub-card .k-pub-total { font-size: 62px; font-weight: 900; line-height: 1.1;
  color: #b8202a; font-variant-numeric: tabular-nums; }
.k-pub-card .k-pub-total small { font-size: 26px; color: #7c6a58; }
.k-pub-card p { margin: 0 0 8px; font-size: 16px; color: #7c6a58; }
.k-pub-card ul { list-style: none; margin: 8px 0 16px; padding: 0; }
.k-pub-card li { display: grid; grid-template-columns: 1fr 72px 52px;
  align-items: center; gap: 12px; padding: 6px 4px; font-size: 17px;
  text-align: left; }
.k-pub-card li u { height: 10px; border-radius: 5px; background: #e7dcc8;
  text-decoration: none; overflow: hidden; }
.k-pub-card li u::after { content: ""; display: block; height: 100%;
  width: calc(var(--done) * 100%); border-radius: 5px;
  background: var(--how); }
.k-pub-card li small { grid-column: 1 / -1; margin-top: -8px;
  font-size: 14px; font-weight: 500; line-height: 1.35; color: #6b5744; }
.k-pub-card li b { text-align: right; font-variant-numeric: tabular-nums; }
.k-pub-card footer { display: flex; flex-wrap: wrap; gap: 10px; }
.k-pub-card footer button { flex: 1 1 130px; min-height: 58px;
  padding: 0 14px; border-radius: 999px; font-size: 19px;
  background: #6b4a30; }
.k-pub-card footer button.first { background: #e2552f; flex-basis: 100%; }
.k-pub-card footer button.share { background: #2a9d4a; }
.k-pub-card .k-pub-told { margin: 0 0 10px; font-size: 17px; color: #1c7a38; }
.k-pub-card .k-pub-told:empty { display: none; }
.k-pub-card img { display: block; margin: 8px auto; max-width: 100%;
  max-height: 46vh; border-radius: 12px; -webkit-touch-callout: default;
  -webkit-user-select: auto; user-select: auto; touch-action: auto; }
.k-pub button:active { filter: brightness(0.87); }
.k-pub-curtain { position: absolute; inset: 0; background: #0c0705;
  opacity: 0; transition: opacity 260ms; }
.k-pub-curtain.shut { opacity: 1; pointer-events: auto; }
@media (min-width: 720px) {
  .k-pub-hint { top: max(12px, env(safe-area-inset-top)); }
  .k-pub-brands { top: auto; bottom: max(24px, env(safe-area-inset-bottom)); }
}
@media (max-height: 520px) {
  .k-pub-brands { top: auto; bottom: max(8px, env(safe-area-inset-bottom)); }
  .k-pub-hint { top: max(8px, env(safe-area-inset-top));
    max-width: calc(100% - 300px); font-size: 16px; padding: 7px 18px; }
  .k-slide { height: 56%; }
  .k-pub-card > div { padding: 14px 20px; width: min(620px, 100%); }
  .k-pub-card ul { columns: 2; margin: 4px 0 10px; }
  .k-pub-card li { grid-template-columns: 1fr 54px 40px; font-size: 14px;
    padding: 3px 0; break-inside: avoid; }
  .k-pub-card li small { font-size: 12px; }
  .k-pub-card .k-pub-total { font-size: 40px; }
  .k-pub-card footer button.first { flex-basis: 130px; }
}
@keyframes k-pub-in { from { transform: scale(0.5); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .k-pub-ask, .k-pub-card > div, .k-pub-turn svg { animation: none; } }
`;

const GLASS = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M11 5h18l-3 30H14zM12 12h16"/></svg>`;
const TAP = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4v13M15 4h10M8 17h20q5 0 5 6v4M8 12v11M33 32v4"/></svg>`;

const STAND = `<svg viewBox="0 0 80 80" aria-hidden="true"><rect x="22" y="8" width="36" height="64" rx="6"/><path d="M37 64h6"/></svg>`;

export interface PubDoes {
  enter(): void;
  leave(): void;
  /** Behind the counter, and out from it. */
  behind(): void;
  back(): void;
  brand(which: Brand): void;
  serve(): void;
  drink(): void;
  /** They would sooner drink it with the screen on its side. */
  sideways(): void;
  again(): void;
  /** A finger moved on nothing in particular, this many points. */
  look(x: number, y: number): void;
}

export type Mode = "town" | "walk" | "pour" | "drink";

/** Something to slide from the top of its groove, 0, to the bottom, 1. */
class Slide {
  value = 0;
  readonly root = document.createElement("div");
  private readonly knob = document.createElement("b");
  private finger: number | null = null;

  constructor(
    host: HTMLElement,
    side: "left" | "right",
    name: string,
    art: string,
    says: (value: number) => string,
  ) {
    const {root, knob} = this;
    root.className = `k-slide ${side}`;
    root.tabIndex = 0;
    root.setAttribute("role", "slider");
    root.setAttribute("aria-orientation", "vertical");
    root.setAttribute("aria-label", t(name));
    root.setAttribute("aria-valuemin", "0");
    root.setAttribute("aria-valuemax", "90");
    if (side === "left") {
      root.appendChild(document.createElement("em"));
    }
    knob.innerHTML = art;
    const label = document.createElement("span");
    label.textContent = t(name);
    root.append(knob, label);
    host.appendChild(root);
    this.says = says;
    root.addEventListener("pointerdown", e => {
      e.stopPropagation();
      e.preventDefault();
      this.finger = e.pointerId;
      root.setPointerCapture(e.pointerId);
      this.follow(e);
    });
    root.addEventListener("pointermove", e => {
      if (e.pointerId === this.finger) {
        this.follow(e);
      }
    });
    for (const kind of ["pointerup", "pointercancel"] as const) {
      root.addEventListener(kind, e => {
        if (e.pointerId === this.finger) {
          this.finger = null;
        }
      });
    }
    this.set(0);
  }
  private readonly says: (value: number) => string;

  private follow(e: PointerEvent): void {
    const {top, height} = this.root.getBoundingClientRect();
    this.set((e.clientY - top - 34) / Math.max(1, height - 68));
  }

  set(to: number): void {
    this.value = Math.min(1, Math.max(0, to));
    this.knob.style.top = `calc(34px + ${this.value} * (100% - 68px))`;
    this.root.setAttribute("aria-valuenow", `${Math.round(this.value * 90)}`);
    this.root.setAttribute("aria-valuetext", this.says(this.value));
  }

  letGo(): void {
    this.finger = null;
  }
}

export type PubGlass = ReturnType<typeof buildPub>;

export function buildPub(host: HTMLElement, does: PubDoes) {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const make = <K extends keyof HTMLElementTagNameMap>(
    kind: K,
    name: string,
    to: HTMLElement,
    says = "",
  ): HTMLElementTagNameMap[K] => {
    const one = document.createElement(kind);
    one.className = name;
    one.textContent = says;
    to.appendChild(one);
    return one;
  };
  const button = (
    name: string,
    says: string,
    to: HTMLElement,
    press: () => void,
  ): HTMLButtonElement => {
    const b = make("button", `${name} ui-interactive`, to, says);
    b.type = "button";
    b.addEventListener("pointerdown", e => e.stopPropagation());
    // A click and not the first touch: an iPhone will only say how it is being
    // held if it was asked from one.
    b.addEventListener("click", press);
    tapAnyway(b);
    return b;
  };

  const root = make("div", "k-pub", host);
  const ask = button("k-pub-ask", `🍺 ${t("Go In")}`, root, () => does.enter());
  ask.hidden = true;

  const indoors = make("div", "", root);
  indoors.hidden = true;
  const air = make("div", "k-pub-air", indoors);
  const fingers = new Map<number, {x: number; y: number}>();
  air.addEventListener("pointerdown", e => {
    fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    air.setPointerCapture(e.pointerId);
  });
  air.addEventListener("pointermove", e => {
    const was = fingers.get(e.pointerId);
    if (was) {
      does.look(e.clientX - was.x, e.clientY - was.y);
      fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    }
  });
  for (const kind of ["pointerup", "pointercancel"] as const) {
    air.addEventListener(kind, e => fingers.delete(e.pointerId));
  }
  const stick = new Joystick(indoors, {
    shows: "always",
    side: "left",
    onlyInside: true,
  });

  const leave = button("k-pub-out", t("Go out"), indoors, () => does.leave());
  const pour = button("k-pub-ask", `🍺 ${t("Pour a Pint")}`, indoors, () =>
    does.behind(),
  );

  const pulling = make("div", "", indoors);
  button("k-pub-out", t("Back"), pulling, () => does.back());
  const brands = make("div", "k-pub-brands", pulling);
  brands.setAttribute("role", "radiogroup");
  brands.setAttribute("aria-label", t("Which stout"));
  const kinds = (Object.keys(NAMES) as Array<Brand>).map(id => {
    const one = button("", NAMES[id], brands, () => does.brand(id));
    one.setAttribute("role", "radio");
    return {id, one};
  });
  const tilt = new Slide(
    pulling,
    "left",
    "Glass",
    GLASS,
    v => `${Math.round(v * 90)}°`,
  );
  const pull = new Slide(
    pulling,
    "right",
    "Tap",
    TAP,
    v => `${Math.round(v * 100)}%`,
  );
  const serve = button("k-pub-serve", t("That will do"), pulling, () =>
    does.serve(),
  );
  const hint = make("div", "k-pub-hint", indoors);
  hint.setAttribute("role", "status");
  const hinted = make("span", "", hint);
  const bar = make("i", "", hint);

  const drinking = make("div", "", indoors);
  button("k-pub-out", t("Put it down"), drinking, () => does.back());

  const lock = make(
    "div",
    "k-pub-lock",
    drinking,
    `🔒 ${t("Turn on Rotation Lock, so the screen stays still as you tip it")}`,
  );
  lock.hidden = true;
  const turn = make("div", "k-pub-turn", drinking);
  turn.setAttribute("role", "status");
  turn.hidden = true;
  make("i", "", turn).innerHTML = STAND;
  make("b", "", turn, t("Stand it up tall, like a pint glass"));
  // In that order: locked while it is on its side, it would stay on its side.
  make(
    "small",
    "",
    turn,
    t("Then turn on Rotation Lock, so it stays that way"),
  );
  button("", t("Drink it sideways"), turn, () => does.sideways());

  const card = make("div", "k-pub-card ui-interactive", indoors);
  card.setAttribute("role", "dialog");
  card.hidden = true;
  const page = make("div", "", card);
  const curtain = make("div", "k-pub-curtain", root);

  let mode: Mode = "town";
  let closing = false;
  const keys = new Set<string>();
  window.addEventListener("keydown", e => {
    if (e.repeat || e.metaKey || e.ctrlKey) {
      return;
    }
    const key = e.key.toLowerCase();
    if (mode === "town") {
      if (key === "e" && !ask.hidden) {
        does.enter();
      }
      return;
    }
    keys.add(key);
    if (key === "escape") {
      if (mode === "walk") {
        does.leave();
      } else {
        does.back();
      }
    } else if (key === "e" && mode === "walk" && !pour.hidden) {
      does.behind();
    }
  });
  window.addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  return {
    stick,
    tilt,
    pull,
    /** Whether there is a finger on nothing in particular. */
    get held(): boolean {
      return fingers.size > 0;
    },
    /** Behind a curtain, as they are about to be somewhere else. */
    async behind(go: () => void | Promise<void>): Promise<void> {
      if (closing) {
        return;
      }
      closing = true;
      curtain.classList.add("shut");
      await new Promise(done => setTimeout(done, 270));
      try {
        await go();
      } finally {
        await new Promise(done => setTimeout(done, 120));
        closing = false;
        curtain.classList.remove("shut");
      }
    },
    show(to: Mode): void {
      mode = to;
      const inside = to !== "town";
      host.classList.toggle("k-in-pub", inside);
      indoors.hidden = !inside;
      ask.hidden = true;
      card.hidden = true;
      leave.hidden = to !== "walk";
      pour.hidden = true;
      pulling.hidden = to !== "pour";
      drinking.hidden = to !== "drink";
      hint.hidden = true;
      serve.hidden = true;
      stick.enabled = to === "walk";
      stick.setVisible(to === "walk");
      fingers.clear();
      keys.clear();
      tilt.letGo();
      pull.letGo();
    },
    /** Standing at the door, in the street. */
    door(on: boolean): void {
      if (ask.hidden === on) {
        ask.hidden = !on;
      }
    },
    counter(on: boolean): void {
      if (pour.hidden === on) {
        pour.hidden = !on;
      }
    },
    /** Which is picked, and whether it is too late for another. */
    brand(which: Brand, late: boolean): void {
      brands.hidden = late;
      for (const {id, one} of kinds) {
        one.setAttribute("aria-checked", `${id === which}`);
      }
    },
    /** What to do next, with how far something has got if there is that. */
    hint(says: string, bad = false, done: number | null = null): void {
      hint.hidden = says === "";
      const words = says && t(says);
      if (hinted.textContent !== words) {
        hinted.textContent = words;
      }
      hint.classList.toggle("bad", bad);
      bar.hidden = done === null;
      if (done !== null) {
        bar.style.setProperty("--done", done.toFixed(3));
      }
    },
    /** A tip, for whoever has it upright already. */
    lockTip(on: boolean): void {
      if (lock.hidden === on) {
        lock.hidden = !on;
      }
    },
    /** Asks for the screen to be stood upright. */
    standUp(on: boolean): void {
      turn.hidden = !on;
    },
    serve(on: boolean): void {
      if (serve.hidden === on) {
        serve.hidden = !on;
      }
    },
    /** For whoever has only keys: the glass on W and S, the tap on the arrows. */
    keyed(dt: number): number {
      const way = (up: string, down: string): number =>
        (keys.has(down) ? 1 : 0) - (keys.has(up) ? 1 : 0);
      const [a, b] = [way("w", "s"), way("arrowup", "arrowdown")];
      if (mode === "pour") {
        if (a) {
          tilt.set(tilt.value + a * dt * 0.75);
        }
        if (b) {
          pull.set(pull.value + b * dt * 0.75);
        }
      }
      return way("arrowleft", "arrowright");
    },
    /** What it was worth, the most one has been, and a picture of it all. */
    score({marks, total}: Score, best: number, picture: Promise<Blob>): void {
      page.replaceChildren();
      make("h2", "", page, t(verdictOf(total)));
      const sum = make("div", "k-pub-total", page, total.toFixed(1));
      make("small", "", sum, " / 10");
      make(
        "p",
        "",
        page,
        total >= best
          ? t("Your best yet!")
          : `${t("Your best")}: ${best.toFixed(1)}`,
      );
      const list = make("ul", "", page);
      for (const mark of marks) {
        const {id, got, why} = mark;
        const {words, part} = shown(mark);
        const good = got < 0 ? 0 : part;
        const row = make("li", "", list);
        make("span", "", row, t(MARKS[id]));
        const line = make("u", "", row);
        line.style.setProperty("--done", part.toFixed(2));
        line.style.setProperty(
          "--how",
          good > 0.8 ? "#2f8f4e" : good > 0.4 ? "#e0a021" : "#c8362b",
        );
        make("b", "", row, words);
        if (why) {
          make("small", "", row, t(why));
        }
      }
      if (marks.every(m => m.why === null)) {
        make(
          "p",
          "",
          page,
          t(
            "A gentle pour kept the nitrogen bubbles tiny and all one size. That is what makes the head smooth, and why it lasts.",
          ),
        );
      }
      const told = make("p", "k-pub-told", page);
      told.setAttribute("role", "status");
      const foot = make("footer", "", page);
      button("first", `🍺 ${t("Drink it")}`, foot, () => does.drink());
      button("share", t("Share"), foot, () => {
        void share(picture, told, list);
      });
      button("", t("Pour another"), foot, () => does.again());
      button("", t("Back to the bar"), foot, () => does.back());
      card.hidden = false;
      hint.hidden = true;
      pulling.hidden = true;
    },
    empty(): void {
      page.replaceChildren();
      make("h2", "", page, "Sláinte! 🍺");
      make("p", "", page, t("Not a drop left."));
      const foot = make("footer", "", page);
      button("first", t("Pour another"), foot, () => does.again());
      button("", t("Back to the bar"), foot, () => does.back());
      card.hidden = false;
      hint.hidden = true;
      drinking.hidden = true;
    },
  };
}
