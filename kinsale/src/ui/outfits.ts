import {tapAnyway} from "../../../shared/tapAnyway";
import {t} from "../core/words";
import {BODIES, Kit, OUTFITS, Outfit} from "../person/look";

// Three outfits to ride in, which come up when somebody gets on a horse and
// are gone as soon as they set off. They are up at the top, in the sky, so that
// whoever is putting them on can be seen.

const CSS = `
.k-outfits { position: absolute; left: 0; right: 0; pointer-events: none;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 62px);
  display: flex; justify-content: center; gap: 12px;
  font: 700 15px/1.1 system-ui, -apple-system, sans-serif; }
.k-outfits button { pointer-events: auto; font: inherit; color: #fff;
  position: relative; width: 112px; height: 138px; padding: 0; border: 0;
  border-radius: 20px; touch-action: none; overflow: hidden;
  background: linear-gradient(#8cc4ea, #e2f0f7 62%, #a9c98a 63%, #86b062);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.7), 0 6px 20px rgba(0,20,40,0.35);
  -webkit-tap-highlight-color: transparent;
  transform: scale(0.2); opacity: 0;
  transition: transform 180ms ease-in, opacity 160ms ease-in; }
.k-outfits.out button { transform: none; opacity: 1;
  transition: transform 460ms cubic-bezier(0.34,1.56,0.64,1) var(--wait),
    opacity 140ms ease-out var(--wait); }
.k-outfits:not(.out) button { pointer-events: none; }
.k-outfits.away { visibility: hidden; }
.k-outfits img { position: absolute; left: 0; right: 0; top: 0; margin: auto;
  height: 100%; pointer-events: none; -webkit-user-drag: none; }
.k-outfits span { position: absolute; left: 0; right: 0; bottom: 0;
  padding: 16px 2px 9px; text-shadow: 0 1px 3px rgba(0,0,0,0.7);
  background: linear-gradient(transparent, rgba(0,20,40,0.6)); }
.k-outfits button[aria-pressed="true"] {
  box-shadow: 0 0 0 5px #ffd23a, 0 6px 20px rgba(0,20,40,0.35); }
.k-outfits.out button:active { transform: scale(0.95);
  transition-duration: 80ms; transition-delay: 0ms; }
/* Under the buttons in the corners, and the one for getting off. */
@media (max-width: 560px) {
  .k-outfits { gap: 10px;
    top: calc(calc(env(safe-area-inset-top) + 12px) + 126px); }
}
@media (max-height: 480px) {
  .k-outfits button { width: 98px; height: 116px; font-size: 13px; }
}
.k-choosing ~ .k-outfits { visibility: hidden; }
@media (prefers-reduced-motion: reduce) {
  .k-outfits button, .k-outfits.out button { transition: none; }
}
`;

const NAMES: Readonly<Record<Outfit, (male: boolean) => string>> = {
  western: male => (male ? t("Cowboy") : t("Cowgirl")),
  jumping: () => t("Showjumping"),
  racing: () => t("Racing"),
};

export function buildOutfits(
  host: HTMLElement,
  pick: (outfit: Outfit) => void,
): {
  show(pictures: ReadonlyArray<string> | null, body: number, worn: Kit): void;
} {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "k-outfits away";
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", t("Riding clothes"));
  const cards = OUTFITS.map((outfit, n) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ui-interactive";
    button.style.setProperty("--wait", `${250 + n * 90}ms`);
    const picture = document.createElement("img");
    picture.alt = "";
    picture.draggable = false;
    const name = document.createElement("span");
    button.append(picture, name);
    // A click and nothing sooner: on a phone core/noBubble.ts makes one of every
    // tap, and twice over is on and straight off again.
    button.addEventListener("click", () => pick(outfit));
    tapAnyway(button);
    root.append(button);
    return {outfit, button, picture, name};
  });
  host.appendChild(root);

  let shown: ReadonlyArray<string> | null = null;
  let had: Kit | null = null;
  let going: ReturnType<typeof setTimeout> | undefined;
  return {
    /** Offers them, with the picture of each and which one is on, or puts them
     *  away. */
    show(pictures, body, worn) {
      if (pictures !== shown) {
        clearTimeout(going);
        if (pictures) {
          cards.forEach(({outfit, picture, name}, n) => {
            picture.src = pictures[n];
            name.textContent = NAMES[outfit](BODIES[body] === "Male");
          });
          root.classList.remove("away");
          // Laid out as they are first, or there is nothing to spring from.
          void root.offsetWidth;
        } else {
          // Out of the way of a finger, and of the Tab key, once they are gone.
          going = setTimeout(() => root.classList.add("away"), 200);
        }
        root.classList.toggle("out", pictures !== null);
        shown = pictures;
      }
      if (worn !== had) {
        had = worn;
        for (const {outfit, button} of cards) {
          button.setAttribute("aria-pressed", String(outfit === worn));
        }
      }
    },
  };
}
