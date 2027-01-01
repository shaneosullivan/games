import {t} from "../core/words";
import type {RaceNews, Stage} from "../play/race";

// The race on the glass: a button to start one, which is only there when they
// are standing on the track, and the clock.

const CSS = `
.k-race { position: absolute; left: 0; right: 0; pointer-events: none;
  top: calc(env(safe-area-inset-top) + 12px); display: flex; color: #fff;
  flex-direction: column; align-items: center; gap: 8px; text-align: center;
  font: 700 20px/1.15 system-ui, -apple-system, sans-serif;
  text-shadow: 0 2px 8px rgba(0,20,40,0.55); }
.k-race button { pointer-events: auto; font: inherit; font-size: 22px;
  color: #fff; border: 0; border-radius: 999px; min-height: 60px;
  padding: 0 30px; background: #e2552f; text-shadow: none;
  box-shadow: 0 6px 24px rgba(0,20,40,0.35); touch-action: none;
  -webkit-tap-highlight-color: transparent; }
.k-race button:active { background: #c2431f; }
.k-race .k-clock { font-size: 46px; font-weight: 800; line-height: 1;
  font-variant-numeric: tabular-nums; }
.k-race .k-shout { position: fixed; top: 27%; left: 0; right: 0;
  font-size: min(68px, 13vw); font-weight: 900; line-height: 1; }
.k-race .k-shout.pop { animation: k-pop 260ms cubic-bezier(0.34,1.7,0.5,1); }
.k-race [hidden] { display: none; }
/* No room for it between the buttons in the corners. */
@media (max-width: 560px) {
  .k-race { top: calc(calc(env(safe-area-inset-top) + 12px) + 62px); }
}
@keyframes k-pop { from { transform: scale(0.4); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .k-race .k-shout.pop { animation: none; }
}
`;

/** How long "Go!" is left up, milliseconds. */
const GO = 900;

export function buildRace(
  host: HTMLElement,
  news: RaceNews,
  start: () => void,
): {stage(stage: Stage): void; tick(): void; hide(on: boolean): void} {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "k-race";
  const make = (name: string): HTMLElement => {
    const el = document.createElement("div");
    el.className = name;
    el.hidden = true;
    root.appendChild(el);
    return el;
  };
  const clock = make("k-clock");
  const best = make("k-best");
  const shout = make("k-shout");
  const button = document.createElement("button");
  button.className = "ui-interactive";
  button.hidden = true;
  button.addEventListener("pointerdown", e => {
    e.stopPropagation();
    start();
  });
  root.appendChild(button);
  host.appendChild(root);

  const say = (el: HTMLElement, words: string): void => {
    if (el.textContent !== words) {
      el.textContent = words;
    }
    el.hidden = words === "";
  };
  const shoutOut = (words: string): void => {
    say(shout, words);
    shout.classList.remove("pop");
    // So that it starts again.
    void shout.offsetWidth;
    shout.classList.add("pop");
  };
  const seconds = (s: number): string => s.toFixed(2);
  const showBest = (): void =>
    say(best, news.best ? `${t("Best")} ${seconds(news.best)}` : "");
  let going = 0;

  return {
    stage(stage) {
      clearTimeout(going);
      button.hidden = stage !== "ready" && stage !== "done";
      button.textContent = `🏁 ${t(stage === "done" ? "Run again" : "Race!")}`;
      if (stage === "off") {
        say(clock, "");
        say(best, "");
        say(shout, "");
      } else if (stage === "ready") {
        say(clock, "");
        showBest();
      } else if (stage === "marks") {
        say(clock, "");
        showBest();
        shoutOut(t("On your marks…"));
      } else if (stage === "set") {
        shoutOut(t("Get set…"));
      } else if (stage === "run") {
        shoutOut(t("Go!"));
        going = window.setTimeout(() => say(shout, ""), GO);
      } else {
        say(clock, seconds(news.time));
        showBest();
        shoutOut(t(news.record ? "New best time!" : "Finished!"));
      }
    },
    tick() {
      if (news.stage === "run") {
        say(clock, seconds(news.time));
        say(best, news.lost ? t("Back on to the track!") : "");
        if (!news.lost) {
          showBest();
        }
      }
    },
    hide(on) {
      root.style.display = on ? "none" : "";
    },
  };
}
