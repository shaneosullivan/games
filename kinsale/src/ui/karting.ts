import {tapAnyway} from "../../../shared/tapAnyway";
import {t} from "../core/words";
import {RACING} from "../config";
import {
  type Contest,
  type KartRace,
  type RaceResult,
  type Standing,
  coursesFor,
  usualCourse,
  type Ride,
} from "../racing/kartRace";
import {drawTimes} from "../racing/picture";
import {share} from "./sharing";
import {clockOf, dayOf} from "../racing/times";

// Racing the go-kart, on the glass: the three cards that come up on getting in,
// with the courses there are to pick from under them,
// what is across the top while it is on, and what there is to be told at the
// end. The class k-racing on whatever everything is in puts the rest away.

const CSS = `
.k-karting { position: absolute; inset: 0; pointer-events: none; color: #fff;
  font: 700 18px/1.2 system-ui, -apple-system, sans-serif; }
.k-karting [hidden] { display: none !important; }
.k-karting button { font: inherit; color: #fff; border: 0; touch-action: none;
  pointer-events: auto; -webkit-tap-highlight-color: transparent; }
.k-racing .k-toggle, .k-racing .k-places, .k-racing .k-home,
.k-racing .k-sound, .k-racing .k-cog, .k-racing .k-map-button,
.k-racing .k-thanks, .k-racing .k-map, .k-racing .k-speed, .k-racing .k-ride,
.k-racing .k-race { display: none !important; }
.k-cockpit { position: absolute; left: 0; right: 0; margin: auto;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 288px); width: fit-content;
  min-height: 56px; padding: 0 28px; border-radius: 999px; font-size: 20px;
  background: rgba(16,38,60,0.82);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.7), 0 6px 20px rgba(0,20,40,0.35);
  animation: k-card 420ms cubic-bezier(0.34,1.56,0.64,1) 310ms both; }
/* Nothing else is asked of them up there, so it goes under the one to get out:
   on a narrow phone that is a row lower already. */
.k-karting .k-cockpit.k-aloft { min-height: 48px; padding: 0 22px;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 60px); font-size: 18px; }
@media (max-width: 560px) {
  .k-karting .k-cockpit.k-aloft { margin: 0; left: auto;
    right: max(12px, env(safe-area-inset-right));
    top: calc(calc(env(safe-area-inset-top) + 12px) + 122px); }
}
/* Under the button to stop: the clock and the count are in the middle. */
.k-racing .k-karting .k-cockpit.k-aloft { margin: 0; left: auto;
  right: max(12px, env(safe-area-inset-right));
  top: calc(calc(env(safe-area-inset-top) + 12px) + 64px); }
.k-karting .k-cockpit:active { background: #0b1c2e; }
.k-choosing ~ .k-karting .k-cockpit { visibility: hidden; }

.k-contests { position: absolute; left: 0; right: 0; display: flex;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 62px);
  justify-content: center; gap: 12px; }
.k-contests button { position: relative; width: 132px; height: 132px;
  padding: 0; border-radius: 22px; overflow: hidden; font-size: 18px;
  box-shadow: 0 0 0 2px rgba(255,255,255,0.7), 0 6px 20px rgba(0,20,40,0.35);
  animation: k-card 420ms cubic-bezier(0.34,1.56,0.64,1) var(--wait) both; }
.k-contests button:active { filter: brightness(0.85); }
.k-contests.rally button { width: 158px; }
.k-contests svg { position: absolute; left: 0; right: 0; top: 14px;
  margin: auto; width: 72px; height: 72px; }
.k-contests span { position: absolute; left: 0; right: 0; bottom: 13px;
  text-shadow: 0 1px 3px rgba(0,0,0,0.45); }
.k-choosing ~ .k-karting .k-contests,
.k-choosing ~ .k-karting .k-courses { visibility: hidden; }

.k-courses { position: absolute; left: 0; right: 0; margin: auto;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 208px);
  width: fit-content; display: flex; gap: 6px; padding: 5px;
  border-radius: 20px; background: rgba(16,38,60,0.82);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.7), 0 6px 20px rgba(0,20,40,0.35);
  animation: k-card 420ms cubic-bezier(0.34,1.56,0.64,1) 270ms both; }
.k-karting .k-courses button { display: flex; align-items: center; gap: 9px;
  min-height: 54px; padding: 0 16px 0 10px; border-radius: 15px;
  background: none; font-size: 18px; white-space: nowrap; }
.k-courses svg { width: 40px; height: 40px; flex: none; fill: none;
  stroke: currentColor; stroke-width: 3; stroke-linejoin: round; }
.k-karting .k-courses button[aria-checked="true"] { background: #ffd23a;
  color: #10263c; }

.k-top { position: absolute; left: max(12px, env(safe-area-inset-left));
  right: max(12px, env(safe-area-inset-right));
  top: calc(env(safe-area-inset-top) + 12px); display: flex; gap: 18px;
  align-items: center; justify-content: space-between; }
.k-top .k-exit { min-height: 52px; padding: 0 24px; border-radius: 999px;
  background: #d8231f; box-shadow: 0 4px 16px rgba(0,20,40,0.35); }
.k-top .k-exit:active { background: #ab1814; }
.k-place { min-width: 74px; font-size: 40px; font-weight: 900; line-height: 1;
  text-align: center; text-shadow: 0 2px 8px rgba(0,20,40,0.65); }
.k-way { position: relative; flex: 1; max-width: 720px; height: 14px;
  border-radius: 7px; background: rgba(255,255,255,0.85);
  box-shadow: 0 2px 10px rgba(0,20,40,0.4); }
.k-way::after { content: ""; position: absolute; right: -3px; top: -9px;
  width: 16px; height: 32px; border-radius: 3px;
  background: repeating-conic-gradient(#14181d 0 25%, #fff 0 50%) 0 0/8px 8px;
  box-shadow: 0 0 0 1.5px #fff; }
.k-way i { position: absolute; top: 50%; width: 22px; height: 22px;
  margin: -14px 0 0 -14px; border-radius: 50%; border: 3px solid #fff;
  background: var(--colour); box-shadow: 0 2px 6px rgba(0,20,40,0.5);
  z-index: 1; transition: left 200ms linear; }
.k-way i.own { width: 32px; height: 32px; margin: -20px 0 0 -20px;
  border-width: 4px; border-color: #ffd23a; z-index: 2; }
.k-lap { flex: 1; text-align: center; font-size: 46px; font-weight: 800;
  line-height: 1; font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 8px rgba(0,20,40,0.65); }
.k-lap small { display: block; margin-top: 5px; font-size: 17px; }
.k-lost { position: absolute; left: 0; right: 0; margin: auto;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 84px);
  width: fit-content; max-width: calc(100% - 48px); box-sizing: border-box;
  padding: 13px 28px; border-radius: 999px; background: #d8231f;
  border: 3px solid #fff; font-size: 26px; font-weight: 900;
  text-align: center; box-shadow: 0 6px 22px rgba(0,20,40,0.45);
  animation: k-card 260ms cubic-bezier(0.34,1.6,0.5,1); }
.k-cry { position: absolute; left: 0; right: 0; top: 26%; text-align: center;
  font-size: min(120px, 24vw); font-weight: 900; line-height: 1;
  text-shadow: 0 4px 18px rgba(0,20,40,0.65); }
.k-cry.words { font-size: min(64px, 12vw); }
.k-cry.pop { animation: k-card 260ms cubic-bezier(0.34,1.7,0.5,1); }

.k-end { position: absolute; left: 0; right: 0; bottom: 14%; display: flex;
  justify-content: center; gap: 14px;
  animation: k-card 300ms cubic-bezier(0.34,1.5,0.5,1); }
.k-end button, .k-times footer button { min-height: 60px; padding: 0 30px;
  border-radius: 999px; font-size: 21px; background: #1f7ae0;
  box-shadow: 0 6px 20px rgba(0,20,40,0.3); }
.k-end button.again, .k-times footer button.again { background: #e2552f; }
.k-end button:active, .k-times footer button:active {
  filter: brightness(0.85); }

.k-times { position: absolute; inset: 0; display: grid; place-items: center;
  grid-template-rows: minmax(0, 1fr);
  pointer-events: auto; background: rgba(8,28,50,0.45);
  padding: calc(env(safe-area-inset-top) + 12px) 12px
    max(12px, env(safe-area-inset-bottom)); }
.k-times > div { box-sizing: border-box; width: min(560px, 100%);
  max-height: 100%; display: flex; flex-direction: column; padding: 22px;
  border-radius: 28px; color: #1d2b3a; text-align: center; background: #fff;
  box-shadow: 0 18px 60px rgba(0,20,40,0.45);
  animation: k-card 300ms cubic-bezier(0.34,1.4,0.5,1); }
.k-times h2 { margin: 0; font-size: 32px; font-weight: 900; line-height: 1.1; }
.k-times .k-mine { font-size: 58px; font-weight: 900; line-height: 1.1;
  color: #d8231f; font-variant-numeric: tabular-nums; }
.k-times ol { list-style: none; margin: 12px 0; padding: 0; flex: 1 1 auto;
  min-height: 48px; overflow-y: auto; touch-action: pan-y; }
.k-times li { display: flex; align-items: center; gap: 14px; padding: 9px 14px;
  border-radius: 14px; font-size: 20px; font-variant-numeric: tabular-nums; }
.k-times li b { width: 34px; text-align: center; }
.k-times li time { margin-left: auto; font-size: 16px; font-weight: 600;
  color: #5b6d7f; }
.k-times li.new { background: #ffe58a; }
.k-times footer { display: flex; flex-wrap: wrap; justify-content: center;
  gap: 10px; }
.k-times footer button { flex: 1 1 130px; padding: 0 14px; min-height: 58px;
  box-shadow: none; font-size: 19px; }
.k-times footer button.share { background: #2a9d4a; }
.k-times .k-told { min-height: 24px; margin: 10px 0 0; font-size: 17px;
  color: #1c7a38; }
.k-times img { display: block; margin: 10px auto; max-height: 52vh;
  min-height: 0; flex: 0 1 auto; object-fit: contain; border-radius: 12px; -webkit-touch-callout: default;
  -webkit-user-select: auto; user-select: auto; touch-action: auto; }

.k-curtain { position: absolute; inset: 0; background: #10263c; opacity: 0;
  transition: opacity 220ms; }
.k-curtain.shut { opacity: 1; }
@media (max-width: 560px) {
  .k-contests { gap: 9px;
    top: calc(calc(env(safe-area-inset-top) + 12px) + 126px); }
  .k-contests button { width: 106px; height: 112px; font-size: 16px; }
  .k-contests.rally button { width: 146px; }
  .k-contests svg { width: 58px; height: 58px; top: 12px; }
  .k-courses { top: calc(calc(env(safe-area-inset-top) + 12px) + 251px); }
  .k-karting .k-courses button { gap: 6px; padding: 0 12px 0 7px;
    font-size: 16px; }
  .k-courses svg { width: 34px; height: 34px; }
  .k-cockpit { top: calc(calc(env(safe-area-inset-top) + 12px) + 329px); }
  .k-top { gap: 14px; }
  .k-top .k-exit { padding: 0 17px; }
  .k-place { min-width: 54px; font-size: 30px; }
  .k-lap { font-size: 38px; }
  .k-lost { font-size: 21px; padding: 11px 20px; }
}
@media (max-height: 480px) {
  .k-contests button { width: 112px; height: 100px; font-size: 16px; }
  .k-contests svg { width: 52px; height: 52px; top: 10px; }
  .k-courses { top: calc(calc(env(safe-area-inset-top) + 12px) + 173px); }
  .k-karting .k-courses button { min-height: 44px; }
  .k-courses svg { width: 32px; height: 32px; }
  .k-cockpit { top: calc(calc(env(safe-area-inset-top) + 12px) + 238px);
    min-height: 46px; }
  .k-contests span { bottom: 9px; }
  .k-times > div { padding: 12px 18px; }
  .k-times h2 { font-size: 24px; }
  .k-times .k-mine { font-size: 36px; }
  .k-times ol { margin: 4px 0; }
  .k-times footer button { min-height: 48px; }
  .k-times .k-told { margin-top: 4px; }
}
@keyframes k-card { from { transform: scale(0.3); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .k-karting *, .k-karting { animation: none !important; }
}
`;

type Choice = "drive" | Contest;

const CARDS: ReadonlyArray<{
  what: Choice;
  back: string;
  art: string;
}> = [
  {
    what: "drive",
    back: "linear-gradient(#53b2f0, #1f6fc4)",
    art: `<circle cx="36" cy="36" r="27" fill="none" stroke="#fff"
      stroke-width="8"/><circle cx="36" cy="36" r="8" fill="#fff"/>
      <path d="M10 33h19M43 33h19M36 43v19" stroke="#fff" stroke-width="7"/>`,
  },
  {
    what: "race",
    back: "linear-gradient(#f57a4a, #cf2f23)",
    art: `<path d="M17 8v58" stroke="#fff" stroke-width="6"
      stroke-linecap="round"/><path d="M20 10h42v32H20z" fill="#fff"/>
      <path d="M20 10h10.500v10.700H20zM41 10h10.500v10.700H41zM30.500
      20.700H41v10.700H30.500zM51.500 20.700H62v10.700H51.500zM20
      31.400h10.500V42H20zM41 31.400h10.500V42H41z" fill="#1b222b"/>`,
  },
  {
    what: "trial",
    back: "linear-gradient(#4cc069, #1c8a45)",
    art: `<path d="M29 6h14M36 6v9M57 17l5 5" stroke="#fff" stroke-width="6"
      stroke-linecap="round"/><circle cx="36" cy="41" r="24" fill="#fff"/>
      <path d="M36 41V26M36 41l9 6" stroke="#d8231f" stroke-width="5"
      stroke-linecap="round"/>`,
  },
];

/** What the same cards say for each. In a rally car there is nobody to race. */
const SAYS: Record<Ride, Partial<Record<Choice, string>>> = {
  kart: {drive: "Drive", race: "Race", trial: "Time Trial"},
  rally: {drive: "Ride", trial: "Rally Time Trial"},
  bike: {drive: "Just ride", race: "Race", trial: "Time Trial"},
};
const ASKS: Record<Ride, string> = {
  kart: "What to do in the go-kart",
  rally: "What to do in the car",
  bike: "What to do on the bike",
};
/** Instead of the steering wheel. */
const CYCLE = `<g fill="none" stroke="#fff" stroke-width="5"
  stroke-linejoin="round" stroke-linecap="round"><circle cx="18" cy="46"
  r="13"/><circle cx="54" cy="46" r="13"/><path d="M18 46L28 26H47L36 46H18M36
  46L26 20M20 20h12M54 46L46 19h8"/></g>`;

export const PLACES = ["1st", "2nd", "3rd", "4th"];
/** How long "Go!" is left up, and the curtain takes to close, milliseconds. */
const GO = 900;
const SHUT = 240;
/** The least there is between two dots on the line, pixels. */
const APART = 24;

/** The way a course goes, seen from above, to fill a square of 40. */
function outline(via: ReadonlyArray<readonly [number, number]>): string {
  const [xs, zs] = [via.map(([x]) => x), via.map(([, z]) => z)];
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const scale = 34 / Math.max(x1 - x0, z1 - z0);
  const put = (v: number, a: number, b: number): string =>
    (20 + (v - (a + b) / 2) * scale).toFixed(1);
  const line = via.map(([x, z]) => `${put(x, x0, x1)} ${put(z, z0, z1)}`);
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path
    d="M${line.join("L")}Z"/></svg>`;
}

/** What is on the button to look out, by what they are in: a picture of it, to
 *  see it from outside again, and what it says before. */
const LOOKS: Readonly<
  Record<Ride | "balloon" | "fair", readonly [string, string]>
> = {
  fair: ["🎡", "Rider's eyes"],
  kart: ["🏎️", "Cockpit"],
  rally: ["🏎️", "Cockpit"],
  bike: ["🚲", "Rider's eyes"],
  balloon: ["🎈", "Look out"],
};

export interface KartingUi {
  /** Whether the cards are up, and what they are for. */
  offer(on: boolean, ride: Ride): void;
  /** The button to look out from the driver's seat, from the basket of a balloon
   *  or from a bicycle, or to stop: whether they are, or nothing for no button.
   *  `high` is that there is nothing else up at the top for it to be under. */
  cockpit(
    inside: boolean | null,
    from: Ride | "balloon" | "fair",
    high: boolean,
  ): void;
  count(n: number): void;
  finish(result: RaceResult): void;
  /** Goes and does that with the curtain shut. */
  behind(go: () => void): void;
  /** Whether there is something up that is to be read and not driven past. */
  readonly reading: boolean;
  tick(race: KartRace): void;
}

export function buildKarting(
  host: HTMLElement,
  does: {
    /** One of the cards, with the `id` of the course that is picked. */
    choose(what: Choice, course: string): void;
    /** Out of the race, and out of the kart. */
    exit(): void;
    /** Out of the race, and still in it. */
    done(): void;
    again(contest: Contest): void;
    /** In behind the driver's eyes, or out again. */
    look(): void;
  },
  wait: number,
): KartingUi {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const make = <K extends keyof HTMLElementTagNameMap>(
    kind: K,
    className: string,
    parent: HTMLElement,
    words = "",
  ): HTMLElementTagNameMap[K] => {
    const el = document.createElement(kind);
    el.className = className;
    el.textContent = words;
    parent.appendChild(el);
    return el;
  };
  const root = make("div", "k-karting", host);
  const button = (
    className: string,
    words: string,
    parent: HTMLElement,
    press: () => void,
  ): HTMLButtonElement => {
    const b = make("button", `ui-interactive ${className}`, parent, words);
    b.type = "button";
    b.addEventListener("click", press);
    tapAnyway(b);
    return b;
  };
  /** Behind a curtain, as they are about to be somewhere else. */
  let closing = false;
  /** What is to be done behind it after that: it is not to be lost for having
   *  come while it was shut for something else. */
  let next: (() => void) | null = null;
  const behind = (go: () => void): void => {
    if (closing) {
      // A second tap on the same thing.
      return;
    }
    closing = true;
    curtain.classList.add("shut");
    setTimeout(() => {
      go();
      setTimeout(() => {
        closing = false;
        curtain.classList.remove("shut");
        if (next) {
          const then = next;
          next = null;
          behind(then);
        }
      }, 120);
    }, SHUT);
  };

  const cards = make("div", "k-contests", root);
  cards.setAttribute("role", "group");
  cards.setAttribute("aria-label", t("What to do in the go-kart"));
  cards.hidden = true;
  const faces: Array<(ride: Ride) => void> = [];
  CARDS.forEach(({what, back, art}, n) => {
    const card = button("", "", cards, () => {
      if (what === "drive") {
        does.choose(what, course);
      } else {
        behind(() => does.choose(what, course));
      }
    });
    card.style.background = back;
    card.style.setProperty("--wait", `${150 + n * 80}ms`);
    card.innerHTML = `<svg viewBox="0 0 72 72" aria-hidden="true"></svg>`;
    const says = make("span", "", card);
    faces.push(ride => {
      const words = SAYS[ride][what];
      card.hidden = !words;
      says.textContent = words ? t(words) : "";
      card.querySelector("svg")!.innerHTML =
        ride === "bike" && what === "drive" ? CYCLE : art;
    });
  });
  let course = usualCourse("kart");
  const courses = make("div", "k-courses", root);
  courses.setAttribute("role", "radiogroup");
  courses.setAttribute("aria-label", t("Where to race"));
  courses.hidden = true;
  const ways = RACING.tracks.map(({id, name, via}) => {
    const one = button("", "", courses, () => pick(id));
    one.setAttribute("role", "radio");
    one.innerHTML = outline(via);
    make("span", "", one, t(name));
    return {id, one};
  });
  const pick = (id: string): void => {
    course = id;
    ways.forEach(way =>
      way.one.setAttribute("aria-checked", String(way.id === id)),
    );
  };
  const cockpit = button("k-cockpit", "", root, does.look);
  cockpit.hidden = true;
  let looking: boolean | null = null;

  const top = make("div", "k-top", root);
  top.hidden = true;
  const place = make("div", "k-place", top);
  const way = make("div", "k-way", top);
  way.setAttribute("aria-hidden", "true");
  const lap = make("div", "k-lap", top);
  const clock = make("span", "", lap);
  const best = make("small", "", lap);
  button("k-exit", t("Exit"), top, does.exit);
  const dots: Array<HTMLElement> = [];

  const lost = make("div", "k-lost", root, `↩️ ${t("Wrong way! Turn round!")}`);
  lost.setAttribute("role", "alert");
  lost.hidden = true;
  const cry = make("div", "k-cry", root);
  cry.setAttribute("role", "status");
  cry.hidden = true;
  const end = make("div", "k-end", root);
  end.hidden = true;
  button("again", t("Race again"), end, () => behind(() => does.again("race")));
  button("", t("Done"), end, does.done);

  const times = make("div", "k-times ui-interactive", root);
  times.hidden = true;
  times.setAttribute("role", "dialog");
  const page = make("div", "", times);
  const curtain = make("div", "k-curtain", root);

  let waiting: ReturnType<typeof setTimeout> | undefined;
  const shout = (words: string, big: boolean): void => {
    cry.hidden = words === "";
    cry.textContent = words;
    cry.classList.toggle("words", !big);
    cry.classList.remove("pop");
    // So that it starts again.
    void cry.offsetWidth;
    cry.classList.add("pop");
  };

  /** The times, with this one among them. */
  const list = ({track, car, time, times: all, kept}: RaceResult): void => {
    page.textContent = "";
    times.setAttribute("aria-label", t(track.plan.name));
    make("h2", "", page, t(track.plan.name));
    if (car) {
      make("div", "", page, t(car.name));
    }
    make("div", "k-mine", page, clockOf(time));
    if (kept === 0) {
      make("div", "", page, `⭐ ${t("New best time!")}`);
    }
    const rows = make("ol", "", page);
    all.forEach((one, k) => {
      const row = make("li", k === kept ? "new" : "", rows);
      make("b", "", row, ["🥇", "🥈", "🥉"][k] ?? String(k + 1));
      make("span", "", row, clockOf(one.time));
      make("time", "", row, dayOf(one.when));
    });
    const told = make("p", "k-told", page);
    told.setAttribute("role", "status");
    const foot = make("footer", "", page);
    // Drawn now: a browser only lets a picture be copied in the moment of a
    // tap, and by the time it had been drawn that would be over.
    const picture = drawTimes(track, time, all, kept, car?.name);
    button("share", t("Share"), foot, () => {
      void share(picture, told, rows);
    });
    button("again", t("Try again"), foot, () =>
      behind(() => does.again("trial")),
    );
    button("", t("Done"), foot, does.done);
    times.hidden = false;
    rows.children[kept]?.scrollIntoView({block: "nearest"});
  };

  /** What was last on the glass, so as only to touch it when it changes. */
  let was = {on: false, stage: "", clock: "", place: 0};
  return {
    behind: go => {
      if (closing) {
        next = go;
      } else {
        behind(go);
      }
    },
    get reading() {
      return !times.hidden;
    },
    cockpit(inside, from, high) {
      cockpit.classList.toggle("k-aloft", high);
      if (inside !== looking) {
        looking = inside;
        cockpit.hidden = inside === null;
        const [picture, words] = LOOKS[from];
        cockpit.textContent = inside
          ? `${picture} ${t("Outside")}`
          : `👀 ${t(words)}`;
      }
    },
    offer(on, ride) {
      if (cards.hidden === on) {
        faces.forEach(face => face(ride));
        cards.classList.toggle("rally", ride === "rally");
        cards.setAttribute("aria-label", t(ASKS[ride]));
        const known = coursesFor(ride);
        ways.forEach(({id, one}) => (one.hidden = !known.includes(id)));
        cards.hidden = courses.hidden = !on;
        if (on) {
          pick(usualCourse(ride));
        }
      }
    },
    count(n) {
      clearTimeout(waiting);
      shout(n > 0 ? String(n) : t("Go!"), true);
      if (n === 0) {
        waiting = setTimeout(() => shout("", true), GO);
      }
    },
    finish(result) {
      clearTimeout(waiting);
      const race = result.contest === "race";
      shout(race ? t(PLACES[result.place - 1]) : t("Finished!"), race);
      waiting = setTimeout(() => {
        if (race) {
          end.hidden = false;
        } else {
          shout("", true);
          list(result);
        }
      }, wait * 1000);
    },
    tick(race) {
      const {on, stage, contest} = race;
      if (on !== was.on || (stage === "grid" && was.stage !== "grid")) {
        clearTimeout(waiting);
        host.classList.toggle("k-racing", on);
        top.hidden = !on;
        end.hidden = times.hidden = lost.hidden = true;
        shout("", true);
        const racing = contest === "race";
        place.hidden = way.hidden = !racing;
        lap.hidden = racing;
        dots.splice(0).forEach(dot => dot.remove());
        if (on && racing) {
          for (const {colour, own} of race.standings) {
            const dot = make("i", own ? "own" : "", way);
            dot.style.setProperty(
              "--colour",
              `#${colour.toString(16).padStart(6, "0")}`,
            );
            dots.push(dot);
          }
        }
        best.textContent = race.best
          ? `${t("Best")} ${clockOf(race.best)}`
          : "";
        was = {on, stage: "", clock: "", place: 0};
      }
      was.stage = stage;
      if (!on) {
        return;
      }
      if (contest === "race") {
        spread(race.standings, way.clientWidth).forEach((x, k) => {
          dots[k].style.left = `${x.toFixed(1)}px`;
        });
        if (race.place !== was.place) {
          // There was word of a friend who was home just before them.
          if (stage === "home" && was.place && end.hidden) {
            shout(t(PLACES[race.place - 1]), true);
          }
          was.place = race.place;
          place.textContent = t(PLACES[race.place - 1]);
        }
      } else {
        const now = clockOf(race.time);
        if (now !== was.clock) {
          was.clock = clock.textContent = now;
        }
      }
      if (lost.hidden === race.lost) {
        lost.hidden = !race.lost;
      }
    },
  };
}

/** Where along the line each dot goes, pixels. A lap is so long that a kart ten
 *  lengths ahead would be right under this one, so they are kept far enough
 *  apart to see who is in front of whom, with the player's where it should be. */
export function spread(
  all: ReadonlyArray<Standing>,
  wide: number,
): ReadonlyArray<number> {
  const at = all.map(({share}) => Math.min(1, Math.max(0, share)) * wide);
  const order = all
    .map((_, k) => k)
    .sort((a, b) => all[a].share - all[b].share);
  const me = order.findIndex(k => all[k].own);
  for (let n = me + 1; n < order.length; n++) {
    at[order[n]] = Math.max(at[order[n]], at[order[n - 1]] + APART);
  }
  for (let n = me - 1; n >= 0; n--) {
    at[order[n]] = Math.min(at[order[n]], at[order[n + 1]] - APART);
  }
  const under = Math.min(0, at[order[0]]);
  const over = Math.max(0, at[order[order.length - 1]] - wide);
  return at.map(x => x - under - over);
}
