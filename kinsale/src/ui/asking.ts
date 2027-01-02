import {tapAnyway} from "../../../shared/tapAnyway";
import {RACING, TOGETHER} from "../config";
import {t} from "../core/words";
import type {Party} from "../together/party";
import type {Ask, Fun} from "../together/play";
import type {Asked, Plays} from "../together/plays";

// What somebody else has asked them along to, with a button to go and one not
// to. It is at the top and lets everything under it be got on with, so whoever
// would sooner not has nothing to stop for. And who is still to answer, for
// whoever is waiting for a race to start.

const CSS = `
.k-asking { position: absolute; left: 0; right: 0; margin: auto; z-index: 2;
  top: calc(calc(env(safe-area-inset-top) + 12px) + 66px);
  width: fit-content; max-width: min(460px, calc(100% - 24px));
  box-sizing: border-box; padding: 14px 18px 16px; border-radius: 26px;
  color: #1d2b3a; background: #f7fafd; text-align: center;
  box-shadow: 0 0 0 4px var(--whose, #1f9d55), 0 14px 44px rgba(0,20,40,0.45);
  font: 700 20px/1.25 system-ui, -apple-system, sans-serif;
  user-select: none; -webkit-user-select: none;
  animation: k-asking 320ms cubic-bezier(0.34,1.5,0.5,1); }
.k-asking[hidden] { display: none; }
.k-asking p { margin: 0 0 12px; text-wrap: balance; }
.k-asking small { display: block; margin-top: 2px; font-size: 16px;
  font-weight: 600; color: #4c6074; }
.k-asking div { display: flex; flex-wrap: wrap; gap: 8px;
  justify-content: center; }
.k-asking button { font: inherit; font-size: 19px; color: #fff; border: 0;
  border-radius: 999px; min-height: 54px; padding: 0 24px; background: #1f9d55;
  touch-action: none; -webkit-tap-highlight-color: transparent; }
.k-asking button:active { background: #17804a; }
.k-asking button.also { background: #1f7ae0; }
.k-asking button.also:active { background: #155fb3; }
.k-asking button.no { background: #dfe8f1; color: #1d2b3a; }
.k-asking button.no:active { background: #c9d6e3; }
.k-asking.swipes { touch-action: none; padding-bottom: 22px; }
.k-asking.swipes::after { content: ""; position: absolute; left: 50%;
  bottom: 8px; width: 44px; height: 5px; margin-left: -22px;
  border-radius: 9px; background: #c3d0dd; }
.k-asking ul { list-style: none; margin: 0 0 12px; padding: 0; display: grid;
  gap: 4px; font-size: 18px; font-weight: 600; }
.k-in-pub .k-asking { top: calc(env(safe-area-inset-top) + 12px); }
/* There is little height on a phone held sideways, so it is all on one line, and
   still under the buttons along the top. */
@media (max-height: 480px) {
  .k-asking { top: calc(calc(env(safe-area-inset-top) + 12px) + 58px);
    max-width: min(560px, calc(100% - 24px)); padding: 8px 14px 10px;
    font-size: 17px; }
  .k-asking p { margin-bottom: 6px; }
  .k-asking ul { display: flex; flex-wrap: wrap; justify-content: center;
    gap: 2px 14px; margin-bottom: 6px; font-size: 16px; }
  .k-asking button { min-height: 46px; padding: 0 18px; font-size: 17px; }
}
@keyframes k-asking { from { transform: translateY(-24px) scale(0.8);
  opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .k-asking { animation: none; } }
`;

/** What a race is in or on, and what it is called if its course has no name. */
const RACES: Record<Asked["ride"], readonly [string, string]> = {
  kart: ["🏁", ""],
  bike: ["🚲", ""],
  horse: ["🐎", "Horse race"],
  foot: ["🏃", "Running race"],
};

const SAYS: Record<Fun, readonly [string, string]> = {
  race: ["🏁", "{} wants to race you!"],
  boat: ["⛵", "{} is sailing a boat!"],
  pint: ["🍺", "{} is pulling pints in Sam's!"],
  kart: ["🏎️", "{} is off in a go-kart!"],
  rally: ["🚗", "{} is off in a rally car!"],
  cycle: ["🚲", "{} is off on a bike!"],
  horse: ["🐴", "{} is going horse riding!"],
  balloon: ["🎈", "{} is going up in a balloon!"],
  groom: ["🐶", "{} is off to wash a dog!"],
  cook: ["🥞", "{} is off to cook something!"],
};

/** For the other card that looks like this one: ui/knocking.ts. */
export function askingLooks(): void {
  if (!styled) {
    styled = true;
    const sheet = document.createElement("style");
    sheet.textContent = CSS;
    document.head.append(sheet);
  }
}
let styled = false;

/**
 * Lets a card be pushed up off the screen. `take` is asked as a finger comes
 * down on it, and gives what is to be done once it has gone, or null if that is
 * not one to push away. What comes back puts the card where it belongs, and is
 * for when there is something else on it.
 */
function pushable(
  card: HTMLElement,
  take: () => (() => void) | null,
): () => void {
  const {from, far, fast, takes} = TOGETHER.swipe;
  let held: {id: number; y: number; gone: () => void} | null = null;
  /** How far up it is, where it was last and when, and how fast it went. */
  let up = 0;
  let last = {y: 0, at: 0};
  let speed = 0;
  let pushed = false;
  let going: ReturnType<typeof setTimeout> | undefined;
  const lie = (y: number, eased: boolean): void => {
    card.style.transition = eased
      ? `transform ${takes}ms ease-out, opacity ${takes}ms ease-out`
      : "none";
    card.style.transform = y ? `translateY(${-y}px)` : "";
  };
  card.addEventListener("pointerdown", e => {
    const gone = held || going ? null : take();
    if (gone) {
      held = {id: e.pointerId, y: e.clientY, gone};
      last = {y: e.clientY, at: e.timeStamp};
      up = speed = 0;
      pushed = false;
    }
  });
  card.addEventListener("pointermove", e => {
    if (held?.id !== e.pointerId) {
      return;
    }
    up = Math.max(0, held.y - e.clientY);
    if (!pushed && up > from) {
      pushed = true;
      // From here on it is not for the button that it started on.
      card.setPointerCapture(e.pointerId);
    }
    const since = e.timeStamp - last.at;
    if (since > 0) {
      speed = (last.y - e.clientY) / since;
      last = {y: e.clientY, at: e.timeStamp};
    }
    if (pushed) {
      lie(up, false);
    }
  });
  const release = (e: PointerEvent): void => {
    if (held?.id !== e.pointerId) {
      return;
    }
    const {gone} = held;
    held = null;
    const off = e.type === "pointerup" && (up > far || speed > fast);
    if (!pushed || !off) {
      lie(0, true);
      return;
    }
    lie(card.getBoundingClientRect().bottom + up, true);
    card.style.opacity = "0";
    going = setTimeout(() => {
      going = undefined;
      gone();
    }, takes);
  };
  card.addEventListener("pointerup", release);
  card.addEventListener("pointercancel", release);
  card.addEventListener(
    "click",
    e => {
      // Let go of over a button, it has still not been pressed.
      if (pushed) {
        pushed = false;
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  return () => {
    clearTimeout(going);
    going = undefined;
    held = null;
    pushed = false;
    lie(0, false);
    card.style.opacity = "";
  };
}

export interface Asking {
  /** Every frame. `free` is that they can be asked something now. */
  update(free: boolean, only?: Fun): void;
}

export function buildAsking(
  host: HTMLElement,
  party: Party,
  plays: Plays,
): Asking {
  askingLooks();
  const root = document.createElement("div");
  root.className = "k-asking ui-interactive";
  root.setAttribute("role", "status");
  root.hidden = true;
  root.addEventListener("pointerdown", e => e.stopPropagation());
  host.append(root);

  const button = (
    words: string,
    className: string,
    press: () => void,
  ): HTMLButtonElement => {
    const one = document.createElement("button");
    one.type = "button";
    one.className = className;
    one.textContent = words;
    one.addEventListener("click", press);
    tapAnyway(one);
    return one;
  };
  const put = (
    words: string,
    less: string,
    whose: number,
    buttons: Array<HTMLButtonElement>,
    list?: HTMLElement,
  ): void => {
    const says = document.createElement("p");
    says.textContent = words;
    if (less) {
      const small = document.createElement("small");
      small.textContent = less;
      says.append(small);
    }
    const row = document.createElement("div");
    row.append(...buttons);
    root.style.setProperty("--whose", TOGETHER.colours[whose]);
    root.replaceChildren(says, ...(list ? [list] : []), row);
  };
  const courseOf = ({course, ride}: Ask): string =>
    t(RACING.tracks.find(({id}) => id === course)?.name ?? RACES[ride][1]);

  const invite = (asked: Asked): void => {
    const [picture, words] = SAYS[asked.what];
    const boat = asked.what === "boat";
    const race = asked.what === "race";
    put(
      `${race ? RACES[asked.ride][0] : picture} ${t(words, asked.name)}`,
      race ? courseOf(asked) : "",
      asked.by,
      [
        button(t(boat ? "Get on with them" : "Join in"), "", () =>
          plays.answer(asked, true),
        ),
        ...(boat
          ? [
              button(t("Sail my own"), "also", () =>
                plays.answer(asked, true, true),
              ),
            ]
          : []),
        button(t("Not now"), "no", () => plays.answer(asked, false)),
      ],
    );
  };
  const waiting = (): void => {
    const {mine, going} = plays;
    if (!mine) {
      put(`🏁 ${t("Waiting for the others…")}`, courseOf(going!), going!.by, [
        button(t("Not now"), "no", () => plays.cancel()),
      ]);
      return;
    }
    const list = document.createElement("ul");
    for (const {seat, name} of party.others.values()) {
      const row = document.createElement("li");
      const said = mine.said.get(seat);
      row.textContent = `${said === undefined ? "⏳" : said ? "✅" : "👋"} ${name}`;
      list.append(row);
    }
    put(
      `🏁 ${t("Asking the others to race…")}`,
      courseOf(mine.ask),
      party.seat,
      [
        button(t("Start now"), "", () => plays.begin()),
        button(t("Stop"), "no", () => plays.cancel()),
      ],
      list,
    );
  };

  /** The invitation that is up, if it is one. */
  let shown: Asked | null = null;
  const letGo = pushable(root, () => {
    const one = shown;
    return (
      one &&
      (() => {
        // It may have run out on its way.
        if (plays.asked.includes(one)) {
          plays.answer(one, false);
        }
      })
    );
  });

  /** What is up, so as only to touch the glass when it is something else. */
  let was = "";
  return {
    update(free, only) {
      const {mine, going, asked} = plays;
      const last = asked.filter(one => !only || one.what === only).pop();
      // Somebody at the door comes first, and is in the same place.
      const up =
        !free || party.knocks.length > 0
          ? ""
          : mine
            ? `mine ${[...party.others.values()].map(({seat, name}) => `${name}${mine.said.get(seat)}`).join()}`
            : going
              ? `going ${going.n}`
              : last
                ? `asked ${last.n}`
                : "";
      if (up === was) {
        return;
      }
      const other = up.split(" ")[0] !== was.split(" ")[0];
      was = up;
      root.hidden = up === "";
      shown = up && !mine && !going && last ? last : null;
      root.classList.toggle("swipes", shown !== null);
      letGo();
      if (mine || going) {
        waiting();
      } else if (last) {
        invite(last);
      }
      if (other && up) {
        root.style.animation = "none";
        void root.offsetWidth;
        root.style.animation = "";
      }
    },
  };
}
