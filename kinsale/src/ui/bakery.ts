import {tapAnyway} from "../../../shared/tapAnyway";
import {type Asks, type Dish, RECIPES, type Recipe} from "../bakery/cook";
import {t} from "../core/words";
import {Slide} from "./slide";

// The Lemon Leaf, on the glass: the button to go in, what there is to cook, what to
// do next, and how it came out. The class k-in-bakery on whatever everything is in
// puts away all that belongs to the town.

const CSS = `
.k-cook { position: absolute; inset: 0; pointer-events: none; color: #2c2a1c;
  font: 700 18px/1.25 system-ui, -apple-system, sans-serif;
  user-select: none; -webkit-user-select: none; }
.k-cook [hidden] { display: none !important; }
.k-in-bakery > :not(canvas):not(.k-cook):not(.k-sound):not(.k-knocking) {
  display: none !important; }
.k-cook-air { position: absolute; inset: 0; pointer-events: auto;
  touch-action: none; }
.k-cook button { font: inherit; color: #fff; border: 0; touch-action: none;
  pointer-events: auto; -webkit-tap-highlight-color: transparent; }
.k-cook button:active { filter: brightness(0.88); }
.k-cook-ask { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; top: calc(calc(env(safe-area-inset-top) + 12px) + 62px);
  min-height: 60px; padding: 0 30px; border-radius: 999px; font-size: 22px;
  background: #5f7a2c; box-shadow: 0 6px 24px rgba(0,20,40,0.35);
  animation: k-cook-in 260ms cubic-bezier(0.34,1.7,0.5,1); }
.k-cook-out { position: absolute; left: max(12px, env(safe-area-inset-left));
  top: calc(env(safe-area-inset-top) + 12px); min-height: 48px; padding: 0 20px;
  border-radius: 999px; background: rgba(52,62,32,0.82); }
.k-cook .k-cook-turn-it { position: absolute; width: 54px; height: 54px;
  left: max(12px, env(safe-area-inset-left)); padding: 7px;
  top: calc(env(safe-area-inset-top) + 70px); border-radius: 50%;
  background: rgba(52,62,32,0.82); }
.k-cook-turn-it svg { display: block; width: 100%; height: 100%; }
.k-cook-hint { position: absolute; left: 0; right: 0; margin: auto;
  width: fit-content; max-width: min(440px, calc(100% - 40px));
  box-sizing: border-box; text-align: center; padding: 12px 24px;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 58px); text-wrap: balance;
  border-radius: 24px; background: rgba(255,252,240,0.94); font-size: 20px;
  box-shadow: 0 4px 18px rgba(60,40,10,0.25); }
.k-cook-hint.bad { background: #c42a20; color: #fff; }
.k-cook-hint i { display: block; height: 8px; margin-top: 8px;
  border-radius: 4px; background: rgba(80,70,30,0.18); overflow: hidden; }
.k-cook-hint i::after { content: ""; display: block; height: 100%;
  width: calc(var(--done) * 100%); background: #7f9f2f; border-radius: 4px; }
.k-cook-picks { position: absolute; left: 0; right: 0; margin: auto;
  bottom: max(16px, env(safe-area-inset-bottom)); display: flex; gap: 10px;
  flex-wrap: wrap; justify-content: center; width: fit-content;
  max-width: calc(100% - 24px); }
.k-cook .k-cook-picks button { min-height: 60px; padding: 0 20px;
  border-radius: 999px; background: #fffaf0; color: #2c2a1c; font-size: 18px;
  box-shadow: 0 4px 16px rgba(60,40,10,0.3); }
.k-cook .k-cook-picks button.first { background: #d9542b; color: #fff;
  font-size: 21px; padding: 0 28px; }
.k-cook-foot { position: absolute; left: 0; right: 0; margin: auto;
  bottom: max(12px, env(safe-area-inset-bottom)); display: flex; gap: 10px;
  flex-direction: column; align-items: center; pointer-events: none; }
.k-cook-foot .k-cook-picks { position: static; }
.k-cook-tools { display: flex; flex-wrap: wrap; justify-content: center;
  gap: 6px; max-width: calc(100% - 16px); }
.k-cook .k-cook-tools button { width: 78px; padding: 6px 2px 7px;
  border-radius: 20px; background: rgba(255,250,240,0.94); color: #2c2a1c;
  font-size: 12px; line-height: 1.1; box-shadow: 0 3px 12px rgba(60,40,10,0.28);
  display: flex; flex-direction: column; align-items: center; }
.k-cook-tools b { font-size: 29px; line-height: 1.15; }
.k-cook-tools span { min-height: 2.2em; display: grid; place-items: center; }
.k-cook .k-cook-tools button.on { background: #5f7a2c; color: #fff;
  box-shadow: 0 0 0 3px #fff, 0 4px 16px rgba(60,40,10,0.4); }
.k-cook-menu { position: absolute; inset: 0; display: flex; flex-wrap: wrap;
  align-content: flex-end; justify-content: center; gap: 14px;
  padding: 80px max(16px, env(safe-area-inset-right))
    max(5vh, calc(env(safe-area-inset-bottom) + 16px)); }
.k-cook-menu h2 { flex-basis: 100%; margin: 0; text-align: center; color: #fff;
  font-size: 32px; text-shadow: 0 2px 12px rgba(40,25,5,0.85); }
.k-cook .k-cook-menu .k-cook-dish { width: min(190px, 29%); min-width: 104px;
  padding: 14px 8px 16px; border-radius: 28px; background: #fffaf0;
  color: #2c2a1c; font-size: 20px; line-height: 1.15;
  box-shadow: 0 8px 26px rgba(50,30,5,0.4);
  animation: k-cook-in 320ms cubic-bezier(0.34,1.5,0.5,1); }
.k-cook-menu button b { display: block; font-size: min(74px, 17vw);
  line-height: 1.15; }
.k-cook-menu button small { display: block; min-height: 24px; font-size: 18px;
  margin-top: 4px; letter-spacing: 2px; }
.k-cook-card { position: absolute; inset: 0; display: grid; place-items: end
  center; pointer-events: auto; padding: 12px 12px
  max(16px, env(safe-area-inset-bottom)); }
.k-cook-card > div { box-sizing: border-box; width: min(420px, 100%);
  padding: 18px 22px; border-radius: 28px; background: rgba(255,252,242,0.96);
  text-align: center; box-shadow: 0 14px 50px rgba(50,30,5,0.45);
  animation: k-cook-in 320ms cubic-bezier(0.34,1.4,0.5,1); }
.k-cook-card h2 { margin: 0; font-size: 27px; }
.k-cook-stars { font-size: 52px; line-height: 1.2; }
.k-cook-stars span { display: inline-block; filter: grayscale(1);
  opacity: 0.28; }
.k-cook-stars span.got { filter: none; opacity: 1;
  animation: k-cook-star 420ms backwards cubic-bezier(0.34,1.9,0.5,1); }
.k-cook-card ul { list-style: none; margin: 4px 0 14px; padding: 0; }
.k-cook-card li { display: grid; grid-template-columns: 1fr 110px; gap: 12px;
  align-items: center; padding: 4px 0; font-size: 17px; text-align: left; }
.k-cook-card li u { height: 11px; border-radius: 6px; background: #e9e0c8;
  text-decoration: none; overflow: hidden; }
.k-cook-card li u::after { content: ""; display: block; height: 100%;
  width: calc(var(--done) * 100%); border-radius: 6px; background: #7f9f2f; }
.k-cook-card footer { display: flex; gap: 10px; flex-wrap: wrap; }
.k-cook .k-cook-card footer button.eat { flex-basis: 100%; font-size: 23px; }
.k-cook .k-cook-card footer button { flex: 1; min-height: 58px;
  border-radius: 999px; font-size: 19px; background: #7a6a3a; }
.k-cook .k-cook-card footer button.first { background: #d9542b; }
.k-cook-curtain { position: absolute; inset: 0; background: #fff6dc;
  opacity: 0; transition: opacity 260ms; }
.k-cook-curtain.shut { opacity: 1; pointer-events: auto; }
.k-cook-curtain p { position: absolute; inset: 0; margin: auto; display: grid;
  place-content: center; text-align: center; font-size: 24px; }
.k-cook-curtain p span { display: block; }
.k-cook-curtain.shut span { animation: k-cook-wait 1.1s 400ms ease-in-out infinite
  alternate; }
.k-cook .k-slide { background: rgba(52,62,32,0.72); }
.k-cook .k-slide em { background: #ffd23a; }
.k-cook .k-slide em::after { content: none; }
@media (min-width: 720px) {
  .k-cook-hint { top: calc(env(safe-area-inset-top) + 12px); }
}
@media (max-width: 620px) {
  /* Up at the top, or what there is to read would be on it. */
  .k-cook .k-cook-turn-it { top: calc(env(safe-area-inset-top) + 12px);
    left: auto; right: max(72px, calc(env(safe-area-inset-right) + 60px));
    width: 48px; height: 48px; }
}
@media (min-aspect-ratio: 11/10) {
  /* All in the one row. */
  .k-cook-menu { gap: 14px min(14px, 1vw); }
  .k-cook .k-cook-menu .k-cook-dish { min-width: 0;
    font-size: min(18px, 1.9vw); padding: 14px 4px 16px; align-self: stretch;
    width: min(176px, calc(calc(100% - 6 * min(14px, 1vw)) / 7)); }
  .k-cook-menu button small { font-size: min(18px, 1.8vw); }
  .k-cook-menu button b { font-size: min(66px, 8vw); }
  .k-cook-card { place-items: center end; padding-right: 4%; }
  .k-cook-card > div { width: min(380px, 42%); }
}
@media (min-aspect-ratio: 11/10) and (max-width: 760px) {
  /* Too narrow for that, and there is no going down a page for the rest. */
  .k-cook .k-cook-menu .k-cook-dish { width: calc(calc(100% - 60px) / 4);
    padding: 6px 4px; font-size: 15px; min-height: 0; }
  .k-cook .k-cook-menu .k-cook-dish b { font-size: 36px; }
}
@media (max-width: 480px) {
  .k-cook .k-cook-menu .k-cook-dish { min-width: 0; font-size: 18px;
    padding: 14px 4px 16px; }
}
@media (max-aspect-ratio: 11/10) and (max-height: 690px) {
  /* Three rows of them, on a phone that is not tall. */
  .k-cook-menu { gap: 8px 10px; padding-top: 64px; padding-bottom: 12px; }
  .k-cook-menu h2 { font-size: 24px; }
  .k-cook .k-cook-menu .k-cook-dish { padding: 6px 4px; font-size: 16px;
    border-radius: 20px; }
  .k-cook-menu button b { font-size: 46px; }
  .k-cook-menu button small { margin-top: 0; font-size: 16px; }
}
@media (max-height: 520px) {
  .k-cook-hint { top: max(8px, env(safe-area-inset-top)); font-size: 16px;
    max-width: calc(100% - 320px); padding: 7px 18px; }
  .k-cook .k-cook-picks button { min-height: 50px; font-size: 16px; }
  /* The one that goes on to the next thing is up in the corner. */
  .k-cook-foot.busy .k-cook-picks { position: fixed; left: auto; margin: 0;
    top: max(8px, env(safe-area-inset-top)); bottom: auto;
    right: max(70px, calc(env(safe-area-inset-right) + 60px)); }
  .k-cook .k-cook-tools button { width: 60px; font-size: 9.5px;
    padding: 4px 1px; border-radius: 16px; }
  .k-cook-tools b { font-size: 23px; }
  .k-cook .k-cook-picks button.first { font-size: 15px; padding: 0 14px; }
  .k-cook-menu { padding-top: 60px; }
  .k-cook-menu button b { font-size: 50px; }
  .k-cook-menu h2 { font-size: 24px; }
  .k-cook-card > div { width: min(340px, 46%); padding: 12px 16px; }
  .k-cook-stars { font-size: 36px; }
  .k-cook-card li { font-size: 14px; grid-template-columns: 1fr 80px;
    padding: 2px 0; }
  .k-cook .k-slide { height: 56%; }
}
@keyframes k-cook-in { from { transform: scale(0.5); opacity: 0; } }
@keyframes k-cook-star { from { transform: scale(0) rotate(-90deg); } }
@keyframes k-cook-wait { from { opacity: 0; } 40%, to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .k-cook-ask, .k-cook-menu button, .k-cook-card > div,
  .k-cook-stars span.got { animation: none !important; } }
`;

const DISHES: Readonly<Record<Recipe, readonly [string, string]>> = {
  eggs: ["🍳", "Fried eggs"],
  pancakes: ["🥞", "Pancakes"],
  muffins: ["🧁", "Muffins"],
  loaf: ["🍌", "Banana bread"],
  cake: ["🎂", "Cake"],
  pizza: ["🍕", "Pizza"],
  crumble: ["🍏", "Apple crumble"],
};

const SAYS = ["", "A good start!", "Delicious!", "Perfect!"] as const;

const ROUND = `<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="18" rx="7" ry="4.5" fill="#fff"/><path d="M10 12C5 15 4 21 9 25c5 4 15 5 22 1" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M36 21l-2 10-9-5z" fill="#fff"/></svg>`;

const FIRE = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4c2 8 11 11 11 21a11 11 0 0 1-22 0c0-5 3-7 4-11 2 2 3 3 3 5 3-4 4-9 4-15z"/></svg>`;

export interface BakeryDoes {
  enter(): void;
  leave(): void;
  /** Out of what they are cooking, to pick something else. */
  back(): void;
  cook(which: Recipe): void;
  again(): void;
  /** Sits down to what they have made. */
  eat(): void;
  pick(id: string): void;
  finger(kind: "down" | "move" | "up", e: PointerEvent): void;
  /** Goes round the dish, so far of 1 across the shorter way of the screen, and so
   *  many times as near. */
  turn(dx: number, dy: number, near: number): void;
  /** Whether there is one to go round. */
  turns(): boolean;
  /** What the first finger had begun was never meant. */
  never(): void;
  /** A bit of the way round, for the button. */
  press(): void;
  /** The most stars there have been for one, or 0. */
  best(which: Recipe): number;
}

export type BakeryGlass = ReturnType<typeof buildBakery>;

export function buildBakery(host: HTMLElement, does: BakeryDoes) {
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
    b.addEventListener("click", press);
    tapAnyway(b);
    return b;
  };

  const root = make("div", "k-cook", host);
  const ask = button("k-cook-ask", `🧁 ${t("Go In")}`, root, () =>
    does.enter(),
  );
  ask.hidden = true;
  const indoors = make("div", "", root);
  indoors.hidden = true;

  const air = make("div", "k-cook-air ui-interactive", indoors);
  // One finger does the cooking, and two go round the dish.
  let finger: number | null = null;
  const two = new Map<number, {x: number; y: number}>();
  const between = (): {x: number; y: number; far: number} => {
    const [a, b] = [...two.values()];
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      far: Math.max(30, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  };
  air.addEventListener("pointerdown", e => {
    e.stopPropagation();
    if (two.size < 2) {
      two.set(e.pointerId, {x: e.clientX, y: e.clientY});
      air.setPointerCapture(e.pointerId);
    }
    if (two.size === 1) {
      finger = e.pointerId;
      does.finger("down", e);
    } else if (finger !== null && does.turns()) {
      finger = null;
      does.never();
    }
  });
  air.addEventListener("pointermove", e => {
    if (e.pointerId === finger) {
      does.finger("move", e);
    }
    const mine = two.get(e.pointerId);
    if (!mine) {
      return;
    }
    const was = two.size === 2 && finger === null ? between() : null;
    mine.x = e.clientX;
    mine.y = e.clientY;
    if (was) {
      const now = between();
      const least = Math.min(host.clientWidth, host.clientHeight);
      does.turn(
        (now.x - was.x) / least,
        (now.y - was.y) / least,
        now.far / was.far,
      );
    }
  });
  for (const kind of ["pointerup", "pointercancel"] as const) {
    air.addEventListener(kind, e => {
      two.delete(e.pointerId);
      if (e.pointerId === finger) {
        finger = null;
        does.finger("up", e);
      }
    });
  }

  const menu = make("div", "k-cook-menu", indoors);
  button("k-cook-out", t("Go out"), menu, () => does.leave());
  make("h2", "", menu, t("What will you cook?"));
  const dishes = RECIPES.map(id => {
    const [art, name] = DISHES[id];
    const one = button("k-cook-dish", "", menu, () => does.cook(id));
    make("b", "", one, art);
    make("span", "", one, t(name));
    return {id, stars: make("small", "", one)};
  });

  const cooking = make("div", "", indoors);
  button("k-cook-out", t("Back"), cooking, () => does.back());
  const heat = new Slide(
    cooking,
    "right",
    "Heat",
    FIRE,
    v => `${Math.round(v * 100)}%`,
  );
  // The way a flame goes: up is more.
  const turned = {
    get value(): number {
      return 1 - heat.value;
    },
    set(to: number): void {
      heat.set(1 - to);
    },
  };
  heat.root.appendChild(document.createElement("em"));
  const turn = button("k-cook-turn-it", "", cooking, () => does.press());
  turn.innerHTML = ROUND;
  turn.setAttribute("aria-label", t("Look from another side"));
  const hint = make("div", "k-cook-hint", cooking);
  hint.setAttribute("role", "status");
  const hinted = make("span", "", hint);
  const bar = make("i", "", hint);
  const foot = make("div", "k-cook-foot", cooking);
  const picks = make("div", "k-cook-picks", foot);
  const shelf = make("div", "k-cook-tools", foot);

  const card = make("div", "k-cook-card ui-interactive", indoors);
  card.setAttribute("role", "dialog");
  const page = make("div", "", card);
  const curtain = make("div", "k-cook-curtain", root);
  const wait = make("p", "", curtain);
  // The pan is in index.html, for a page that is opened with only this in it: it
  // is up there before any of this has been read.
  const pan = document.querySelector<HTMLTemplateElement>("#k-flip");
  if (pan) {
    wait.append(pan.content.cloneNode(true));
  }
  const before = document.querySelector("#k-waiting");
  if (before) {
    curtain.classList.add("shut");
    before.remove();
  }
  const meanwhile = make("span", "", wait);
  meanwhile.setAttribute("role", "status");

  let mode: "town" | "choose" | "cook" = "town";
  let closing = false;
  let offered = "";
  let laid = "";
  window.addEventListener("keydown", e => {
    if (e.repeat || e.metaKey || e.ctrlKey) {
      return;
    }
    const key = e.key.toLowerCase();
    if (key === "e" && mode === "town" && !ask.hidden) {
      does.enter();
    } else if (key === "escape" && mode !== "town") {
      (mode === "cook" ? does.back : does.leave)();
    }
  });

  return {
    heat: turned,
    /** Behind a curtain, as they are about to be somewhere else. `says` is for
     *  if that may be a while. */
    async behind(go: () => void | Promise<void>, says = ""): Promise<void> {
      if (closing) {
        return;
      }
      closing = true;
      meanwhile.textContent = says;
      wait.hidden = says === "";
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
    show(to: "town" | "choose" | "cook"): void {
      mode = to;
      host.classList.toggle("k-in-bakery", to !== "town");
      indoors.hidden = to === "town";
      ask.hidden = true;
      menu.hidden = to !== "choose";
      cooking.hidden = to !== "cook";
      card.hidden = true;
      finger = null;
      two.clear();
      heat.letGo();
      offered = "";
      laid = "";
      picks.replaceChildren();
      shelf.replaceChildren();
      for (const {id, stars} of dishes) {
        stars.textContent = "⭐".repeat(does.best(id));
      }
    },
    /** Standing at the door, in the street. */
    door(on: boolean): void {
      if (ask.hidden === on) {
        ask.hidden = !on;
      }
    },
    /** What is wanted of them just now. */
    asks({
      hint: says,
      bad = false,
      done,
      heat: hot,
      picks: all = [],
      tools: kit = [],
      tool,
      level = false,
    }: Asks): void {
      turn.hidden = !does.turns();
      hint.hidden = says === "";
      const words = says && t(says);
      if (hinted.textContent !== words) {
        hinted.textContent = words;
      }
      hint.classList.toggle("bad", bad);
      bar.hidden = done === undefined;
      if (done !== undefined) {
        bar.style.setProperty("--done", done.toFixed(3));
      }
      heat.root.hidden = !hot;
      const shown = kit.map(p => p.id + p.says).join();
      if (shown !== laid) {
        laid = shown;
        shelf.replaceChildren();
        foot.classList.toggle("busy", kit.length > 0);
        for (const {id, art, says: name} of kit) {
          const one = button("", "", shelf, () => does.pick(id));
          one.dataset.tool = id;
          make("b", "", one, art);
          make("span", "", one, t(name));
        }
      }
      for (const one of shelf.children as Iterable<HTMLElement>) {
        const on = one.dataset.tool === tool;
        one.classList.toggle("on", on);
        one.setAttribute("aria-pressed", `${on}`);
      }
      const ids = all.map(p => p.id).join();
      if (ids !== offered) {
        offered = ids;
        picks.replaceChildren();
        all.forEach(({id, art, says: name}, k) => {
          button(k || level ? "" : "first", `${art} ${t(name)}`, picks, () =>
            does.pick(id),
          );
        });
      }
    },
    /** How it came out. What was made is still there to be seen, over it. */
    dish(which: Recipe, {marks, stars}: Dish, eaten = false): void {
      cooking.hidden = true;
      page.replaceChildren();
      const [art, name] = DISHES[which];
      make("h2", "", page, `${art} ${t(name)}`);
      const row = make("div", "k-cook-stars", page);
      for (let k = 0; k < 3; k++) {
        const one = make("span", k < stars ? "got" : "", row, "⭐");
        one.style.animationDelay = `${0.25 + k * 0.28}s`;
      }
      make(
        "div",
        "",
        page,
        t(eaten ? "All gone! That was yummy" : SAYS[stars]),
      );
      const list = make("ul", "", page);
      for (const {says, got} of marks) {
        const one = make("li", "", list);
        make("span", "", one, t(says));
        make("u", "", one).style.setProperty("--done", got.toFixed(2));
      }
      const foot = make("footer", "", page);
      if (!eaten) {
        const eat = button("first eat", `😋 ${t("Eat")}`, foot, () => {
          // It may be a moment before they have their hands.
          eat.disabled = true;
          does.eat();
        });
      }
      button(eaten ? "first" : "", t("Cook again"), foot, () => does.again());
      button("", t("Something else"), foot, () => does.back());
      card.hidden = false;
    },
  };
}
