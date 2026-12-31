import {t} from "../core/words";

// The button to get up on a horse, or into the go-kart, which is only there
// when they are beside one, and to get off or out again. It looks like the one
// that starts the race, and is just under where that would be. Getting off is
// right up at the top, out of the way of where they are going: there are no
// races to start from up there.

const CSS = `
.k-ride { position: absolute; left: 0; right: 0; pointer-events: none;
  top: calc(max(12px, env(safe-area-inset-top)) + 62px);
  display: flex; justify-content: center;
  font: 700 22px/1.15 system-ui, -apple-system, sans-serif; }
.k-ride button { pointer-events: auto; font: inherit; color: #fff; border: 0;
  border-radius: 999px; min-height: 60px; padding: 0 30px; background: #e2552f;
  box-shadow: 0 6px 24px rgba(0,20,40,0.35); touch-action: none;
  -webkit-tap-highlight-color: transparent;
  animation: k-ride 260ms cubic-bezier(0.34,1.7,0.5,1); }
.k-ride.up button { font-size: 18px; min-height: 48px; padding: 0 22px;
  background: rgba(20,40,60,0.55); }
.k-ride button:active { background: #c2431f; }
.k-ride.up { top: max(12px, env(safe-area-inset-top)); }
.k-ride [hidden] { display: none; }
@media (max-width: 560px) {
  .k-ride { top: calc(max(12px, env(safe-area-inset-top)) + 130px); }
  /* No room between the buttons in the corners. This is under the ones on the
     right, as the little map comes out under the ones on the left. */
  .k-ride.up { top: calc(max(12px, env(safe-area-inset-top)) + 62px);
    right: max(12px, env(safe-area-inset-right));
    justify-content: flex-end; }
}
@keyframes k-ride { from { transform: scale(0.4); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .k-ride button { animation: none; } }
`;

type Offer = "up" | "down" | "in" | "out" | "cycle" | "balloon" | "throw";

const WORDS: Record<Offer, () => string> = {
  up: () => `🐴 ${t("Ride")}`,
  down: () => t("Get off"),
  balloon: () => `🎈 ${t("Fly it")}`,
  throw: () => `🐔 ${t("Throw the Chicken")}`,
  cycle: () => `🚲 ${t("Ride the bike")}`,
  in: () => `🏎️ ${t("Get in")}`,
  out: () => t("Get out"),
};

export function buildRiding(
  host: HTMLElement,
  press: () => void,
): {show(what: Offer | null, name?: string): void} {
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
  root.appendChild(button);
  host.appendChild(root);
  window.addEventListener("keydown", e => {
    if (e.key.toLowerCase() === "f" && !e.repeat && !button.hidden) {
      press();
    }
  });
  let shown: Offer | null = null;
  let called = "";
  return {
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
            ? `🐴 ${t(`Ride ${name}`)}`
            : what === "balloon"
              ? `🎈 ${t("Fly it")} · ${t(name)}`
              : what === "in" && name
                ? `🏁 ${t("Get in")} · ${t(name)}`
                : WORDS[what]();
        root.classList.toggle("up", what === "down" || what === "out");
      }
    },
  };
}
