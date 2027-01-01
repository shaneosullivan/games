import {ARRIVAL, EXPERIENCES} from "../config";
import {t} from "../core/words";
import {COG} from "../ui/dressing";
import {type Experience, PIN} from "../ui/hud";

// Cards at the top of the screen while the town is built, for the two buttons
// that most of what there is to do is behind: the button itself, and one after
// another the things it is for.
//
// The page is too busy to do anything for seconds at a time, so every line is
// there from the start and set going once, and the browser does the rest. It can
// only carry on without the page while nothing but `opacity` and `transform`
// changes: anything else in these keyframes would stick with every long piece
// of work.

/** A little picture, and what goes after "Press me to…". */
type Line = readonly [string, string];

/** One for everything there is to do, so that a new one cannot be left out. */
const TRIES: Readonly<Record<Experience, Line>> = {
  kart: ["🏎️", "drive a go-kart"],
  horse: ["🐴", "ride a horse"],
  rally: ["🏁", "race in a rally"],
  cycle: ["🚲", "go cycling"],
  pint: ["🍺", "pour a pint"],
  groom: ["🐶", "wash and groom a dog"],
  balloon: ["🎈", "fly in a hot air balloon"],
};

/** And the rest of what comes out of the places. */
const GOES: ReadonlyArray<Line> = [
  ["🏰", "visit forts and beaches"],
  ["🍀", "land somewhere lucky"],
  ["📜", "make a tour for friends"],
  ["🔗", "share where you are"],
];

/** What is in the settings: how they look and how the world is by turns, so that
 *  there is some of each in any few of them. */
const SETS: ReadonlyArray<Line> = [
  ["💇", "pick a new hairstyle"],
  ["🌙", "make it night time"],
  ["👕", "change your clothes"],
  ["🌅", "watch the sunset"],
  ["🦸", "wear a cape"],
  ["🧗", "climb, not fly"],
  ["👻", "turn invisible"],
  ["⏩", "get speed buttons"],
  ["🎲", "get a surprise look"],
];

const {each, swap, after, apart} = ARRIVAL.tips;

const CSS = `
.k-tips { position: absolute; left: 12px; right: 12px; display: flex;
  flex-direction: column; align-items: center; gap: 10px;
  top: max(14px, env(safe-area-inset-top)); }
/* On a phone held sideways, one under the other would be half of the screen. */
@media (max-height: 480px) and (min-width: 700px) {
  .k-tips { flex-direction: row; justify-content: center; }
}
.k-tip { box-sizing: border-box; width: min(370px, 100%); display: flex; align-items: center; gap: 14px; padding: 12px 16px 12px 14px;
  border-radius: 22px; color: #fff; background: rgba(20,40,60,0.82);
  border: 2px solid rgba(255,255,255,0.3);
  font: 700 clamp(16px, 4.6vw, 19px)/1.2 system-ui, sans-serif;
  animation: k-tip-in 600ms var(--after) cubic-bezier(0.34,1.4,0.64,1) backwards;
  transition: transform 500ms ease-in, opacity 500ms ease-in; }
.k-arrival.landing .k-tip { opacity: 0; transform: translateY(-130%); }
/* The same as they look in the corners: .k-toggle in ui/hud.ts, and .k-cog in
   ui/dressing.ts. */
.k-tip-pin { flex: none; display: grid; place-items: center; width: 52px;
  height: 52px; box-sizing: border-box; border-radius: 50%;
  border: 2px solid rgba(255,255,255,0.55); background: rgba(70,110,145,0.6);
  animation: k-tip-press ${each}s var(--after) infinite; }
.k-tip-words { flex: 1; min-width: 0; }
.k-tip-ask { font-size: 0.84em; font-weight: 600; opacity: 0.8; }
.k-tip-lines { display: grid; margin-top: 3px; }
.k-tip-lines > div { grid-area: 1 / 1; white-space: nowrap; opacity: 0; }
@keyframes k-tip-in { from { opacity: 0; transform: translateY(-130%); } }
/* Pressed, just as the next line comes up. */
@keyframes k-tip-press {
  0%, 22%, 100% { transform: scale(1); }
  8% { transform: scale(0.84); }
  15% { transform: scale(1.08); } }
@media (prefers-reduced-motion: reduce) {
  .k-tip, .k-tip-pin { animation: none; }
  .k-arrival.landing .k-tip { transform: none; }
}
`;

/** Each line having its turn, when there are so many of them. How much of the
 *  time that is goes by the number, so each number has its own. */
function turns(lines: number): string {
  const round = lines * each;
  const at = (seconds: number): string =>
    `${((seconds / round) * 100).toFixed(3)}%`;
  return `
.k-of-${lines} > div { animation: k-tip-line-${lines} ${round}s infinite backwards; }
@keyframes k-tip-line-${lines} {
  0% { opacity: 0; transform: translateY(80%); }
  ${at(swap)}, ${at(each)} { opacity: 1; transform: none; }
  ${at(each + swap)}, 100% { opacity: 0; transform: translateY(-45%); } }
@media (prefers-reduced-motion: reduce) {
  .k-of-${lines} > div { animation-name: k-tip-fade-${lines}; }
  @keyframes k-tip-fade-${lines} {
    0%, ${at(each + swap)}, 100% { opacity: 0; }
    ${at(swap)}, ${at(each)} { opacity: 1; } }
}
`;
}

function tip(
  icon: string,
  says: ReadonlyArray<Line>,
  from: number,
): HTMLElement {
  const all = [...says];
  // The town may be ready before they have all had a turn, so it is not always
  // the same few that are seen.
  all.unshift(...all.splice(Math.floor(Math.random() * all.length)));
  const card = document.createElement("div");
  card.className = "k-tip";
  card.style.setProperty("--after", `${from}s`);
  const pin = document.createElement("div");
  pin.className = "k-tip-pin";
  pin.innerHTML = icon;
  const ask = document.createElement("div");
  ask.className = "k-tip-ask";
  ask.textContent = t("Press me to…");
  const lines = document.createElement("div");
  lines.className = `k-tip-lines k-of-${all.length}`;
  all.forEach(([picture, words], i) => {
    const line = document.createElement("div");
    line.textContent = `${picture} ${t(words)}`;
    line.style.animationDelay = `${from + i * each}s`;
    lines.append(line);
  });
  const words = document.createElement("div");
  words.className = "k-tip-words";
  words.append(ask, lines);
  card.append(pin, words);
  return card;
}

/** Both cards, with their own styles in with them, so that they go when they
 *  do. */
export function tips(): HTMLElement {
  const places = [...EXPERIENCES.map(({id}) => TRIES[id]), ...GOES];
  const root = document.createElement("div");
  root.className = "k-tips";
  const style = document.createElement("style");
  const counts = new Set([places.length, SETS.length]);
  style.textContent = CSS + [...counts].map(turns).join("");
  root.append(style, tip(PIN, places, after), tip(COG, SETS, after + apart));
  return root;
}
