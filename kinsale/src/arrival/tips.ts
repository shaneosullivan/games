import {ARRIVAL, EXPERIENCES} from "../config";
import {t} from "../core/words";
import {type Experience, PIN} from "../ui/hud";

// A card at the top of the screen while the town is built, for the button that
// most of what there is to do is behind: the button itself, and one after
// another the things it is for.
//
// The page is too busy to do anything for seconds at a time, so every line is
// there from the start and set going once, and the browser does the rest. It can
// only carry on without the page while nothing but `opacity` and `transform`
// changes: anything else in these keyframes would stick with every long piece
// of work.

/** One for everything there is to do, so that a new one cannot be left out. */
const TRIES: Readonly<Record<Experience, readonly [string, string]>> = {
  kart: ["🏎️", "drive a go-kart"],
  horse: ["🐴", "ride a horse"],
  rally: ["🏁", "race in a rally"],
  cycle: ["🚲", "go cycling"],
  pint: ["🍺", "pour a pint"],
  balloon: ["🎈", "fly in a hot air balloon"],
};

/** And the rest of what comes out of it. */
const GOES: ReadonlyArray<readonly [string, string]> = [
  ["🏰", "visit forts and beaches"],
  ["🍀", "land somewhere lucky"],
  ["📜", "make a tour for friends"],
  ["🔗", "share where you are"],
];

function css(lines: number): string {
  const {each, swap, after} = ARRIVAL.tips;
  const round = lines * each;
  const at = (seconds: number): string =>
    `${((seconds / round) * 100).toFixed(3)}%`;
  return `
.k-tip { position: absolute; left: 50%; box-sizing: border-box;
  top: max(14px, env(safe-area-inset-top)); width: min(370px, 100% - 24px);
  margin-left: calc(min(370px, 100% - 24px) / -2);
  display: flex; align-items: center; gap: 14px; padding: 12px 16px 12px 14px;
  border-radius: 22px; color: #fff; background: rgba(20,40,60,0.82);
  border: 2px solid rgba(255,255,255,0.3);
  font: 700 clamp(16px, 4.6vw, 19px)/1.2 system-ui, sans-serif;
  animation: k-tip-in 600ms ${after}s cubic-bezier(0.34,1.4,0.64,1) backwards;
  transition: transform 500ms ease-in, opacity 500ms ease-in; }
.k-arrival.landing .k-tip { opacity: 0; transform: translateY(-130%); }
/* The same as it looks in the corner: .k-toggle in ui/hud.ts. */
.k-tip-pin { flex: none; display: grid; place-items: center; width: 52px;
  height: 52px; box-sizing: border-box; border-radius: 50%;
  border: 2px solid rgba(255,255,255,0.55); background: rgba(70,110,145,0.6);
  animation: k-tip-press ${each}s ${after}s infinite; }
.k-tip-words { flex: 1; min-width: 0; }
.k-tip-ask { font-size: 0.84em; font-weight: 600; opacity: 0.8; }
.k-tip-lines { display: grid; margin-top: 3px; }
.k-tip-lines > div { grid-area: 1 / 1; white-space: nowrap; opacity: 0;
  animation: k-tip-line ${round}s infinite backwards; }
@keyframes k-tip-in { from { opacity: 0; transform: translateY(-130%); } }
/* Pressed, just as the next line comes up. */
@keyframes k-tip-press {
  0%, 22%, 100% { transform: scale(1); }
  8% { transform: scale(0.84); }
  15% { transform: scale(1.08); } }
@keyframes k-tip-line {
  0% { opacity: 0; transform: translateY(80%); }
  ${at(swap)}, ${at(each)} { opacity: 1; transform: none; }
  ${at(each + swap)}, 100% { opacity: 0; transform: translateY(-45%); } }
@media (prefers-reduced-motion: reduce) {
  .k-tip, .k-tip-pin { animation: none; }
  .k-arrival.landing .k-tip { transform: none; }
  .k-tip-lines > div { animation-name: k-tip-fade; }
  @keyframes k-tip-fade {
    0%, ${at(each + swap)}, 100% { opacity: 0; }
    ${at(swap)}, ${at(each)} { opacity: 1; } }
}
`;
}

/** The card, with its own styles in it, so that they go when it does. */
export function placesTip(): HTMLElement {
  const all = [...EXPERIENCES.map(({id}) => TRIES[id]), ...GOES];
  // The town may be ready before they have all had a turn, so it is not always
  // the same few that are seen.
  all.unshift(...all.splice(Math.floor(Math.random() * all.length)));
  const card = document.createElement("div");
  card.className = "k-tip";
  const style = document.createElement("style");
  style.textContent = css(all.length);
  const pin = document.createElement("div");
  pin.className = "k-tip-pin";
  pin.innerHTML = PIN;
  const ask = document.createElement("div");
  ask.className = "k-tip-ask";
  ask.textContent = t("Press me to…");
  const lines = document.createElement("div");
  lines.className = "k-tip-lines";
  all.forEach(([picture, words], i) => {
    const line = document.createElement("div");
    line.textContent = `${picture} ${t(words)}`;
    line.style.animationDelay = `${ARRIVAL.tips.after + i * ARRIVAL.tips.each}s`;
    lines.append(line);
  });
  const words = document.createElement("div");
  words.className = "k-tip-words";
  words.append(ask, lines);
  card.append(style, pin, words);
  return card;
}
