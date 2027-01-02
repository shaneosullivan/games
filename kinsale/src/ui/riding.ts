import {UNICORN} from "../config";
import {t} from "../core/words";

// The button to get up on a horse, or into the go-kart, which is only there
// when they are beside one, and to get off or out again. It looks like the one
// that starts the race, and is just under where that would be. Getting off is
// right up at the top, out of the way of where they are going: there are no
// races to start from up there.

const CSS = `
.k-ride { position: absolute; left: 0; right: 0; pointer-events: none;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 62px);
  display: flex; flex-flow: row wrap; gap: 10px; justify-content: center;
  font: 700 22px/1.15 system-ui, -apple-system, sans-serif; }
.k-ride button { pointer-events: auto; font: inherit; color: #fff; border: 0;
  border-radius: 999px; min-height: 60px; padding: 0 30px; background: #e2552f;
  box-shadow: 0 6px 24px rgba(0,20,40,0.35); touch-action: none;
  -webkit-tap-highlight-color: transparent;
  animation: k-ride 260ms cubic-bezier(0.34,1.7,0.5,1); }
.k-ride.up button { font-size: 18px; min-height: 48px; padding: 0 22px;
  background: rgba(20,40,60,0.55); }
.k-ride button:active { background: #c2431f; }
.k-ride.up { top: calc(env(safe-area-inset-top) + 12px); }
.k-ride [hidden] { display: none; }
.k-ride p { position: absolute; top: calc(100% + 76px); margin: 0 16px;
  padding: 10px 18px; border-radius: 16px; color: #fff; font-size: 17px;
  text-align: center; background: rgba(16,38,60,0.78); }
@media (max-width: 560px) {
  .k-ride { top: calc(calc(env(safe-area-inset-top) + 12px) + 130px); }
  /* No room between the buttons in the corners. This is under the ones on the
     right, as the little map comes out under the ones on the left. */
  .k-ride.up { top: calc(calc(env(safe-area-inset-top) + 12px) + 62px);
    right: max(12px, env(safe-area-inset-right));
    justify-content: flex-end; }
}
@keyframes k-ride { from { transform: scale(0.4); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .k-ride button { animation: none; } }
`;

type Offer =
  | "up"
  | "down"
  | "in"
  | "out"
  | "cycle"
  | "balloon"
  | "boat"
  | "fair"
  | "shears"
  | "shear"
  | "snip";

/** What a dog has brought them. There is a button of its own to throw it, as
 *  there may be a car to get into right beside them. */
type Toy = "chicken" | "stick";

const TOYS: Record<Toy, () => string> = {
  chicken: () => `🐔 ${t("Throw the Chicken")}`,
  stick: () => `🪵 ${t("Throw the Stick")}`,
};

const WORDS: Record<Offer, () => string> = {
  up: () => `🐴 ${t("Ride")}`,
  down: () => t("Get off"),
  balloon: () => `🎈 ${t("Fly it")}`,
  boat: () => `⛵ ${t("Sail the boat")}`,
  cycle: () => `🚲 ${t("Ride the bike")}`,
  in: () => `🏎️ ${t("Get in")}`,
  out: () => t("Get out"),
  fair: () => `🎡 ${t("Ride")}`,
  shears: () => `✂️ ${t("Pick up the shears")}`,
  shear: () => `🐑 ${t("Shear the sheep")}`,
  snip: () => `✂️ ${t("Snip!")}`,
};

/** How long what is said to somebody getting on is there, milliseconds. */
const HINT = 7000;

export function buildRiding(
  host: HTMLElement,
  press: () => void,
  toss: () => void,
): {
  show(what: Offer | null, name?: string): void;
  throwing(what: Toy | null): void;
  /** Says how to work what they have just got on, for a while; or stops. */
  hint(words: string | null): void;
} {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "k-ride";
  const button = document.createElement("button");
  button.className = "ui-interactive";
  button.hidden = true;
  button.addEventListener("pointerdown", e => {
    e.stopPropagation();
    press();
  });
  const toy = document.createElement("button");
  toy.className = "ui-interactive";
  toy.hidden = true;
  toy.addEventListener("pointerdown", e => {
    e.stopPropagation();
    toss();
  });
  const tip = document.createElement("p");
  tip.hidden = true;
  let tipped = 0;
  root.append(button, toy, tip);
  host.appendChild(root);
  window.addEventListener("keydown", e => {
    if (e.key.toLowerCase() === "f" && !e.repeat) {
      if (!button.hidden) {
        press();
      } else if (!toy.hidden) {
        toss();
      }
    }
  });
  let shown: Offer | null = null;
  let called = "";
  let brought: Toy | null = null;
  return {
    hint(words) {
      clearTimeout(tipped);
      tip.hidden = words === null;
      if (words !== null) {
        tip.textContent = t(words);
        tipped = window.setTimeout(() => (tip.hidden = true), HINT);
      }
    },
    throwing(what) {
      if (what !== brought) {
        brought = what;
        toy.hidden = what === null;
        if (what) {
          toy.textContent = TOYS[what]();
        }
      }
    },
    /** Offers to get up or down, in or out, or nothing; and says the name of
     *  the horse, or of the car, if it is to get on or in one that has. */
    show(what, name = "") {
      if (what === shown && name === called) {
        return;
      }
      shown = what;
      called = name;
      button.hidden = what === null;
      if (what) {
        button.textContent =
          what === "up" && name
            ? `${name === UNICORN ? "🦄" : "🐴"} ${t(`Ride ${name}`)}`
            : what === "balloon"
              ? `🎈 ${t("Fly it")} · ${t(name)}`
              : what === "in" && name
                ? `🏁 ${t("Get in")} · ${t(name)}`
                : what === "fair"
                  ? name
                  : WORDS[what]();
        root.classList.toggle("up", what === "down" || what === "out");
      }
    },
  };
}
