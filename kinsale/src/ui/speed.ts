import {tapAnyway} from "../../../shared/tapAnyway";
import {SPEEDS, Speed} from "../core/speeds";
import {t} from "../core/words";

// How fast the horse or the go-kart is to go: three buttons, there for as long
// as they are on it, as the time to want another is half way down a street.
// They are over the ones for the right thumb, which can get to them from there.

const CSS = `
.k-speed { position: absolute; display: flex; flex-direction: column; gap: 4px;
  right: max(18px, env(safe-area-inset-right));
  bottom: calc(max(26px, env(safe-area-inset-bottom)) + 184px);
  padding: 5px; border-radius: 26px; background: rgba(20,40,60,0.5);
  font: 700 17px/1.1 system-ui, -apple-system, sans-serif; }
.k-speed[hidden] { display: none; }
.k-speed button { font: inherit; color: #fff; border: 0; background: none;
  display: flex; align-items: center; gap: 8px; min-width: 122px;
  height: 52px; padding: 0 14px; border-radius: 21px; touch-action: none;
  -webkit-tap-highlight-color: transparent; }
.k-speed i { font-style: normal; font-size: 24px; line-height: 1; }
.k-speed button:active { background: rgba(255,255,255,0.25); }
.k-speed button[aria-pressed="true"] { background: #ffd23a; color: #1d2b3a; }
/* A phone on its side has no height for that: along the bottom, between the
   stick and the handbrake. */
@media (max-height: 520px) {
  .k-speed { flex-direction: row;
    right: calc(max(24px, env(safe-area-inset-right)) + 150px);
    bottom: max(28px, env(safe-area-inset-bottom)); }
  .k-speed button { flex-direction: column; justify-content: center; gap: 3px;
    min-width: 60px; height: 56px; padding: 0 4px; font-size: 14px; }
}
.k-choosing ~ .k-speed { visibility: hidden; }
`;

const FACES: Readonly<Record<Speed, readonly [string, string]>> = {
  slow: ["🐢", "Slow"],
  medium: ["🐇", "Medium"],
  fast: ["🚀", "Fast"],
};

export function buildSpeed(
  host: HTMLElement,
  pick: (speed: Speed) => void,
): {show(speed: Speed | null): void} {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "k-speed ui-interactive";
  root.hidden = true;
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", t("How fast to go"));
  const buttons = SPEEDS.map(speed => {
    const [picture, name] = FACES[speed];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ui-interactive";
    const face = document.createElement("i");
    face.textContent = picture;
    face.setAttribute("aria-hidden", "true");
    button.append(face, t(name));
    button.addEventListener("click", () => pick(speed));
    // The other thumb is on the stick.
    tapAnyway(button);
    root.append(button);
    return {speed, button};
  });
  host.appendChild(root);
  let shown: Speed | null = null;
  return {
    /** Which one is picked, or null to put them away. */
    show(now) {
      if (now === shown) {
        return;
      }
      shown = now;
      root.hidden = now === null;
      for (const {speed, button} of buttons) {
        button.setAttribute("aria-pressed", String(speed === now));
      }
    },
  };
}
