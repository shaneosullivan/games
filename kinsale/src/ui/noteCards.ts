import {t} from "../core/words";
import type {Navigator} from "../racing/navigator";
import type {Corner} from "../racing/paceNotes";

// The co-driver's notes, on the glass: the corner that is next and the one after
// it, for whoever has the sound off, or cannot hear it.

const CSS = `
.k-notes { position: absolute; left: 0; right: 0; margin: auto;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 70px); width: fit-content;
  display: flex; align-items: center; gap: 8px; pointer-events: none;
  color: #fff; font: 900 34px/1 system-ui, -apple-system, sans-serif; }
.k-notes[hidden], .k-notes [hidden] { display: none; }
.k-notes > div { display: flex; align-items: center; gap: 6px; height: 64px;
  padding: 0 16px 0 10px; border-radius: 18px; background: var(--colour);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.85), 0 6px 20px rgba(0,20,40,0.35);
  text-shadow: 0 1px 3px rgba(0,0,0,0.45); }
.k-notes > div + div { transform: scale(0.72); transform-origin: left;
  opacity: 0.85; }
.k-notes svg { width: 46px; height: 46px; }
.k-notes small { font-size: 15px; font-weight: 800; line-height: 1.15;
  white-space: pre; }
@media (max-height: 480px) {
  .k-notes { top: calc(calc(env(safe-area-inset-top) + 12px) + 56px);
    font-size: 26px; }
  .k-notes > div { height: 50px; }
  .k-notes svg { width: 36px; height: 36px; }
}
`;

/** Red for nearly stopped, round to green for nearly flat out; and how far
 *  round the arrow goes, degrees. */
const LOOKS: Record<Corner["kind"], readonly [string, number]> = {
  hairpin: ["#8a1f9c", 180],
  square: ["#b3172b", 90],
  bales: ["#b8860b", 40],
  1: ["#cf2323", 125],
  2: ["#dd4a12", 100],
  3: ["#d97706", 78],
  4: ["#a88a00", 58],
  5: ["#4f8f1c", 38],
  6: ["#17865a", 20],
};

function arrow({side, kind}: Corner): string {
  const [, turn] = LOOKS[kind];
  const a = (turn * Math.PI) / 180;
  // Up, round to the right, and a little straight on. Mirrored for the left.
  const r = kind === "square" ? 0.1 : kind === "hairpin" ? 9 : 13;
  const low = kind === "hairpin" ? 21 : 25;
  const x = r - r * Math.cos(a);
  const y = low - r * Math.sin(a);
  const on = kind === "hairpin" ? 9 : 14;
  const tx = x + Math.sin(a) * on;
  const ty = y - Math.cos(a) * on;
  const head = [-1, 1].map(s => {
    const b = a + Math.PI + s * 0.65;
    return `${tx + Math.sin(b) * 11} ${ty - Math.cos(b) * 11}`;
  });
  const shift = 24 - tx / 2;
  const flip = side === "left" ? "translate(48 0) scale(-1 1)" : "";
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="${flip}
    translate(${shift} 0)" fill="none" stroke="#fff" stroke-width="6"
    stroke-linecap="round" stroke-linejoin="round"><path d="M0 43V${low}A${r}
    ${r} 0 0 1 ${x} ${y}L${tx} ${ty}"/><path d="M${head[0]}L${tx}
    ${ty}L${head[1]}"/></g></svg>`;
}

export function buildNoteCards(host: HTMLElement): (from: Navigator) => void {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "k-notes";
  root.hidden = true;
  host.appendChild(root);
  const cards = [0, 1].map(() => {
    const card = document.createElement("div");
    const sign = document.createElement("span");
    const more = document.createElement("small");
    card.append(sign, more);
    root.appendChild(card);
    return {card, sign, more, was: null as Corner | null, told: ""};
  });

  return ({coming}) => {
    if (root.hidden !== (coming === null)) {
      root.hidden = coming === null;
    }
    if (!coming) {
      return;
    }
    cards.forEach((c, k) => {
      const corner = coming.corners[k] ?? null;
      if (corner !== c.was) {
        c.was = corner;
        c.card.hidden = corner === null;
        if (corner) {
          c.card.style.setProperty("--colour", LOOKS[corner.kind][0]);
          const grade = typeof corner.kind === "number" ? corner.kind : "";
          c.sign.innerHTML = `${arrow(corner)}`;
          c.sign.style.cssText = "display:flex;align-items:center;gap:6px";
          c.sign.append(String(grade));
        }
      }
      if (!corner) {
        return;
      }
      const {then} = corner;
      const words = [
        k === 0 && coming.off > 0
          ? `${Math.ceil(coming.off / 10) * 10} m`
          : corner.long
            ? t("Long")
            : "",
        corner.kind === "bales" ? t("Bales") : "",
        then === "opens" ? t("Opens") : then ? `${t("Tightens")} ${then}` : "",
        corner.crest ? t("Crest") : "",
      ];
      const told = words.filter(Boolean).join("\n");
      if (told !== c.told) {
        c.told = c.more.textContent = told;
        c.more.hidden = told === "";
      }
    });
  };
}
