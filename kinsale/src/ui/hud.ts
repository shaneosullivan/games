import {PLACES} from "../config";
import {t} from "../core/words";

// What is on the glass besides the town: a row of places to jump to, two
// buttons for up and down, and the credit the map data asks for.

const CSS = `
.k-hud { position: absolute; inset: 0; pointer-events: none;
  font: 600 17px/1 system-ui, -apple-system, sans-serif; color: #fff; }
.k-places { position: absolute; top: max(12px, env(safe-area-inset-top));
  left: 0; right: 0; display: flex; flex-wrap: wrap; gap: 8px;
  justify-content: center; padding: 0 12px; }
.k-hud button { pointer-events: auto; font: inherit; color: inherit;
  border: 2px solid rgba(255,255,255,0.55); background: rgba(20,40,60,0.42);
  border-radius: 999px; padding: 12px 18px;
  -webkit-tap-highlight-color: transparent; touch-action: none; }
.k-hud button:active, .k-hud button.held { background: rgba(255,255,255,0.35); }
.k-lift { position: absolute; right: max(18px, env(safe-area-inset-right));
  bottom: max(26px, env(safe-area-inset-bottom)); display: flex;
  flex-direction: column; gap: 14px; }
.k-lift button { width: 76px; height: 76px; padding: 0; font-size: 30px; }
.k-credit { position: absolute; left: 50%; transform: translateX(-50%);
  bottom: max(6px, env(safe-area-inset-bottom));
  font: 400 11px/1.2 system-ui, sans-serif; color: rgba(255,255,255,0.8);
  text-shadow: 0 1px 2px rgba(0,0,0,0.6); white-space: nowrap; }
.k-loading { position: absolute; inset: 0; display: grid; place-items: center;
  background: #cfe3f0; color: #24435c; font: 700 26px/1 system-ui, sans-serif;
  transition: opacity 400ms; }
.k-loading.gone { opacity: 0; pointer-events: none; }
`;

export type Place = (typeof PLACES)[number];

export interface Hud {
  /** Take the "building the town" card away. */
  ready(): void;
}

export function buildHud(
  host: HTMLElement,
  goTo: (place: Place) => void,
  setLift: (lift: number) => void,
): Hud {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.className = "k-hud";

  const places = document.createElement("div");
  places.className = "k-places";
  for (const place of PLACES) {
    const button = document.createElement("button");
    // The stick leaves alone anything marked as a control of its own.
    button.className = "ui-interactive";
    button.textContent = t(place.name);
    button.addEventListener("pointerdown", e => {
      e.stopPropagation();
      goTo(place);
    });
    places.appendChild(button);
  }

  const lift = document.createElement("div");
  lift.className = "k-lift";
  for (const [label, name, direction] of [
    ["▲", "Up", 1],
    ["▼", "Down", -1],
  ] as const) {
    const button = document.createElement("button");
    button.className = "ui-interactive";
    button.textContent = label;
    button.setAttribute("aria-label", t(name));
    // Held, not tapped: it climbs for as long as the thumb is on it.
    const release = (): void => {
      button.classList.remove("held");
      setLift(0);
    };
    button.addEventListener("pointerdown", e => {
      e.stopPropagation();
      button.setPointerCapture(e.pointerId);
      button.classList.add("held");
      setLift(direction);
    });
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    lift.appendChild(button);
  }

  // The licence of the map data asks for this, in sight, wherever it is used.
  const credit = document.createElement("div");
  credit.className = "k-credit";
  credit.textContent = "Map data © OpenStreetMap contributors";

  const loading = document.createElement("div");
  loading.className = "k-loading";
  loading.textContent = t("Building the town…");

  root.append(places, lift, credit, loading);
  host.appendChild(root);
  return {
    ready() {
      loading.classList.add("gone");
    },
  };
}
