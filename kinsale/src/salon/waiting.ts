import {t} from "../core/words";

// A dog in the bath, for while the salon is on its way.
//
// The page that is being fetched shares this one's thread, and has it to itself
// for most of a second as it starts. The browser can only carry on without it
// for whole elements that are moved, turned or faded, so the dog is cut up into
// one of those for each part that moves, and nothing else about it changes.

const CSS = `
.k-bath { position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 26px;
  background: linear-gradient(#e9d8f1, #cfe9f7);
  color: #6b2a7a; text-align: center; }
.k-bath-dog { position: relative; width: min(300px, 62vw, 56vh);
  aspect-ratio: 1; }
.k-bath-dog > div { position: absolute; inset: 0; will-change: transform; }
.k-bath-dog svg { display: block; width: 100%; height: 100%;
  overflow: visible; }
.k-bath .tail { transform-origin: 76% 60%;
  animation: k-bath-wag 320ms ease-in-out infinite alternate; }
.k-bath .head { transform-origin: 50% 62%;
  animation: k-bath-nod 1.9s ease-in-out infinite alternate; }
.k-bath .head > div { position: absolute; inset: 0; will-change: transform; }
.k-bath .ear-l { transform-origin: 33% 27%;
  animation: k-bath-ear 950ms ease-in-out infinite alternate; }
.k-bath .ear-r { transform-origin: 67% 27%;
  animation: k-bath-ear 950ms ease-in-out infinite alternate-reverse; }
.k-bath .lids { opacity: 0; animation: k-bath-blink 3.4s infinite; }
.k-bath .tongue { transform-origin: 50% 52%;
  animation: k-bath-pant 380ms ease-in-out infinite alternate; }
.k-bath-dog > .bubble { inset: auto; left: var(--x); bottom: 34%;
  width: var(--big); aspect-ratio: 1; border-radius: 50%; opacity: 0;
  background: radial-gradient(circle at 32% 30%, #fff 0 12%,
    rgba(255,255,255,0.35) 30%, rgba(160,210,255,0.5));
  box-shadow: inset 0 0 0 2px rgba(255,255,255,0.8);
  animation: k-bath-rise 2.6s var(--after) ease-in infinite; }
.k-bath p { margin: 0; font-size: clamp(20px, 4vmin, 28px); font-weight: 800;
  max-width: 86vw; text-wrap: balance; }
.k-bath button { min-height: 58px; padding: 0 30px; border: 0;
  border-radius: 999px; background: #6b2a7a; color: #fff; font: inherit;
  font-size: 20px; touch-action: none; }
.k-bath button:active { filter: brightness(0.87); }
.k-bath [hidden] { display: none; }
@keyframes k-bath-wag { from { transform: rotate(-16deg); }
  to { transform: rotate(22deg); } }
@keyframes k-bath-nod { from { transform: rotate(-5deg); }
  to { transform: rotate(5deg) translateY(-2%); } }
@keyframes k-bath-ear { from { transform: rotate(-4deg); }
  to { transform: rotate(7deg); } }
@keyframes k-bath-blink { 0%, 92%, 100% { opacity: 0; }
  94%, 97% { opacity: 1; } }
@keyframes k-bath-pant { from { transform: scaleY(0.8); }
  to { transform: scaleY(1.1); } }
@keyframes k-bath-rise { 0% { opacity: 0; transform: none; }
  15% { opacity: 1; }
  80% { opacity: 0.9; }
  100% { opacity: 0; transform: translate(var(--drift), -340%) scale(1.15); } }
@media (prefers-reduced-motion: reduce) {
  .k-bath-dog div { animation: none !important; } }
`;

const svg = (inside: string): string =>
  `<svg viewBox="0 0 200 200" aria-hidden="true">${inside}</svg>`;

const FUR = "#d9a066";
const DARK = "#a8703c";
const CREAM = "#f6e3c5";

const TAIL = svg(
  `<path d="M150 122c22-6 34-24 30-44" fill="none" stroke="${FUR}" stroke-width="17" stroke-linecap="round"/>`,
);
const BODY = svg(
  `<path fill="${FUR}" d="M52 170c-4-44 12-72 48-72s52 28 48 72z"/>
  <path fill="${CREAM}" d="M76 170c-2-32 6-50 24-50s26 18 24 50z"/>`,
);
const EAR_L = svg(
  `<path fill="${DARK}" d="M66 42c-22-2-34 22-30 50 2 12 16 14 22 2 6-14 10-26 20-38z"/>`,
);
const EAR_R = svg(
  `<path fill="${DARK}" d="M134 42c22-2 34 22 30 50-2 12-16 14-22 2-6-14-10-26-20-38z"/>`,
);
const FACE = svg(
  `<ellipse cx="100" cy="72" rx="46" ry="42" fill="${FUR}"/>
  <path fill="${CREAM}" d="M100 34c8 12 10 28 24 42 8 22-6 36-24 36s-32-14-24-36c14-14 16-30 24-42z"/>
  <circle cx="81" cy="68" r="7" fill="#2b1a10"/><circle cx="119" cy="68" r="7" fill="#2b1a10"/>
  <circle cx="83.5" cy="65.5" r="2.4" fill="#fff"/><circle cx="121.5" cy="65.5" r="2.4" fill="#fff"/>
  <g fill="#f2a08c" opacity="0.6"><circle cx="68" cy="84" r="7"/><circle cx="132" cy="84" r="7"/></g>`,
);
const LIDS = svg(
  `<g fill="${FUR}"><circle cx="81" cy="68" r="8.5"/><circle cx="119" cy="68" r="8.5"/></g>
  <path d="M73 69q8 6 16 0M111 69q8 6 16 0" fill="none" stroke="#2b1a10" stroke-width="3" stroke-linecap="round"/>`,
);
const TONGUE = svg(`<path fill="#f27d90" d="M92 99h16v11a8 8 0 0 1-16 0z"/>`);
const NOSE = svg(
  `<ellipse cx="100" cy="85" rx="9" ry="6.5" fill="#2b1a10"/>
  <path d="M100 91v6M100 97q-8 8-16 1M100 97q8 8 16 1" fill="none" stroke="#2b1a10" stroke-width="3" stroke-linecap="round"/>
  <g fill="#fff"><circle cx="86" cy="34" r="10"/><circle cx="101" cy="27" r="13"/><circle cx="116" cy="35" r="9"/></g>`,
);
const TUB = svg(
  `<g fill="#fff"><circle cx="46" cy="140" r="15"/><circle cx="68" cy="134" r="17"/><circle cx="92" cy="140" r="15"/><circle cx="115" cy="135" r="17"/><circle cx="138" cy="139" r="15"/><circle cx="156" cy="142" r="12"/></g>
  <path fill="#8fc7ea" d="M26 144h148l-12 40a12 12 0 0 1-12 8H50a12 12 0 0 1-12-8z"/>
  <path fill="#74b1d8" d="M118 144h56l-12 40a12 12 0 0 1-12 8h-38c8-14 8-30 6-48z"/>
  <rect x="18" y="138" width="164" height="13" rx="6.5" fill="#b5def5"/>`,
);

/** Where along, how big, how far it drifts, and how long after the first. */
const BUBBLES = [
  ["14%", "11%", "-40%", 0],
  ["78%", "9%", "60%", 0.5],
  ["30%", "7%", "50%", 1.1],
  ["64%", "12%", "-30%", 1.6],
  ["48%", "8%", "70%", 2.1],
] as const;

export function buildWaiting(leave: () => void): {
  root: HTMLElement;
  /** It is not coming. */
  sorry(): void;
} {
  const root = document.createElement("div");
  root.className = "k-bath";
  const style = document.createElement("style");
  style.textContent = CSS;
  const dog = document.createElement("div");
  dog.className = "k-bath-dog";
  dog.innerHTML = `<div class="tail">${TAIL}</div><div>${BODY}</div>
    <div class="head"><div>${FACE}</div><div class="lids">${LIDS}</div>
      <div class="ear-l">${EAR_L}</div><div class="ear-r">${EAR_R}</div>
      <div class="tongue">${TONGUE}</div><div>${NOSE}</div></div>
    <div>${TUB}</div>`;
  for (const [x, big, drift, after] of BUBBLES) {
    const one = document.createElement("div");
    one.className = "bubble";
    one.style.cssText = `--x:${x};--big:${big};--drift:${drift};--after:${after}s`;
    dog.append(one);
  }
  const words = document.createElement("p");
  words.setAttribute("role", "status");
  words.textContent = t("Running the bath…");
  const back = document.createElement("button");
  back.type = "button";
  back.textContent = t("Back to Kinsale");
  back.hidden = true;
  back.addEventListener("click", leave);
  root.append(style, dog, words, back);
  return {
    root,
    sorry(): void {
      words.textContent = t("The dogs are all out for a walk. Try again soon!");
      back.hidden = false;
    },
  };
}
