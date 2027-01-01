import {tapAnyway} from "../../../shared/tapAnyway";
import {MEETING} from "../config";
import {t} from "../core/words";
import type {Meeting, MeetingResult, Sport} from "../meeting/meeting";
import {clockOf, dayOf} from "../racing/times";
import {PLACES, spread} from "./karting";

// What there is to do on a horse, on the glass: three cards under the ones for
// what to wear, what is across the top while it is on, and how it went. It
// looks as the go-kart's does and goes by the same styles: ui/karting.ts.

const CSS = `
.k-karting .k-rides {
  top: calc(calc(env(safe-area-inset-top) + 12px) + 214px); }
.k-karting .k-rides button { width: 112px; height: 106px; font-size: 15px; }
.k-karting .k-rides svg { width: 58px; height: 58px; top: 10px; }
.k-karting .k-rides span { bottom: 9px; }
.k-racing .k-outfits { visibility: hidden; }
.k-meeting .k-count { font-size: 34px; font-weight: 900; white-space: nowrap;
  text-shadow: 0 2px 8px rgba(0,20,40,0.65); }
.k-meeting .k-jump { position: absolute; left: 0; right: 0; bottom: 9%;
  text-align: center; font-size: 20px;
  text-shadow: 0 2px 8px rgba(0,20,40,0.8); }
@media (max-width: 560px) {
  .k-karting .k-rides { gap: 10px;
    top: calc(calc(env(safe-area-inset-top) + 12px) + 276px); }
  .k-meeting .k-count { font-size: 26px; }
  .k-meeting .k-jump { bottom: 25%; }
}
/* No room for one under the other: side by side. */
@media (max-height: 480px) {
  .k-riding .k-outfits { right: calc(50% + 8px); justify-content: flex-end; }
  .k-karting .k-rides { left: calc(50% + 8px); justify-content: flex-start;
    top: calc(calc(env(safe-area-inset-top) + 12px) + 62px); }
  .k-karting .k-rides button { width: 98px; height: 116px; font-size: 13px; }
}
`;

const CARDS: ReadonlyArray<{
  what: Sport | "ride";
  name: string;
  back: string;
  art: string;
}> = [
  {
    what: "ride",
    name: "Just ride",
    back: "linear-gradient(#53b2f0, #1f6fc4)",
    art: `<path d="M20 62C8 46 10 12 36 12s28 34 16 50" fill="none"
      stroke="#fff" stroke-width="11" stroke-linecap="round"/>
      <path d="M17.500 47v.1M18 31v.1M27 19v.1M45 19v.1M54 31v.1M54.500 47v.1"
      stroke="#1f6fc4" stroke-width="4.500" stroke-linecap="round"/>`,
  },
  {
    what: "jumping",
    name: "Show jumping",
    back: "linear-gradient(#4cc069, #1c8a45)",
    art: `<path d="M10 14v50M62 14v50" stroke="#fff" stroke-width="7"
      stroke-linecap="round"/><path d="M12 25h48M12 40h48M12 55h48"
      stroke="#fff" stroke-width="7"/><path d="M12 25h48M12 40h48M12 55h48"
      stroke="#e2342b" stroke-width="7" stroke-dasharray="9.600"/>`,
  },
  {
    what: "racing",
    name: "Horse race",
    back: "linear-gradient(#f57a4a, #cf2f23)",
    art: `<path d="M17 8v58" stroke="#fff" stroke-width="6"
      stroke-linecap="round"/><path d="M20 10h42v32H20z" fill="#fff"/>
      <path d="M20 10h10.500v10.700H20zM41 10h10.500v10.700H41zM30.500
      20.700H41v10.700H30.500zM51.500 20.700H62v10.700H51.500zM20
      31.400h10.500V42H20zM41 31.400h10.500V42H41z" fill="#1b222b"/>`,
  },
];

const GO = 900;
const SHUT = 240;

export interface MeetingUi {
  offer(on: boolean): void;
  count(n: number): void;
  /** One word, for a moment. */
  cheer(words: string): void;
  finish(result: MeetingResult): void;
  readonly reading: boolean;
  tick(meeting: Meeting): void;
}

export function buildMeeting(
  host: HTMLElement,
  does: {
    choose(what: Sport | "ride"): void;
    /** Out of it, and still on the horse. */
    done(): void;
    again(sport: Sport): void;
  },
  wait: number,
): MeetingUi {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const make = <K extends keyof HTMLElementTagNameMap>(
    kind: K,
    className: string,
    parent: HTMLElement,
    words = "",
  ): HTMLElementTagNameMap[K] => {
    const el = document.createElement(kind);
    el.className = className;
    el.textContent = words;
    parent.appendChild(el);
    return el;
  };
  const root = make("div", "k-karting k-meeting", host);
  const button = (
    className: string,
    words: string,
    parent: HTMLElement,
    press: () => void,
  ): HTMLButtonElement => {
    const b = make("button", `ui-interactive ${className}`, parent, words);
    b.type = "button";
    b.addEventListener("click", press);
    tapAnyway(b);
    return b;
  };
  let closing = false;
  const behind = (go: () => void): void => {
    if (closing) {
      return;
    }
    closing = true;
    curtain.classList.add("shut");
    setTimeout(() => {
      go();
      setTimeout(() => {
        closing = false;
        curtain.classList.remove("shut");
      }, 120);
    }, SHUT);
  };

  const cards = make("div", "k-contests k-rides", root);
  cards.setAttribute("role", "group");
  cards.setAttribute("aria-label", t("What to do on the horse"));
  cards.hidden = true;
  CARDS.forEach(({what, name, back, art}, n) => {
    const card = button("", "", cards, () =>
      what === "ride" ? does.choose(what) : behind(() => does.choose(what)),
    );
    card.style.background = back;
    card.style.setProperty("--wait", `${520 + n * 80}ms`);
    card.innerHTML = `<svg viewBox="0 0 72 72" aria-hidden="true">${art}</svg>`;
    make("span", "", card, t(name));
  });

  const top = make("div", "k-top", root);
  top.hidden = true;
  const place = make("div", "k-place", top);
  const way = make("div", "k-way", top);
  way.setAttribute("aria-hidden", "true");
  const fences = make("div", "k-count", top);
  const lap = make("div", "k-lap", top);
  const clock = make("span", "", lap);
  const best = make("small", "", lap);
  button("k-exit", t("Exit"), top, does.done);
  const dots: Array<HTMLElement> = [];
  const lost = make("div", "k-lost", root, `↩️ ${t("Wrong way! Turn round!")}`);
  lost.setAttribute("role", "alert");
  lost.hidden = true;
  const how = make("div", "k-jump", root);
  how.textContent = `▲ ${t("Jump when the arrow turns gold!")}`;
  how.hidden = true;
  const cry = make("div", "k-cry", root);
  cry.setAttribute("role", "status");
  cry.hidden = true;
  const end = make("div", "k-end", root);
  end.hidden = true;
  button("again", t("Race again"), end, () =>
    behind(() => does.again("racing")),
  );
  button("", t("Done"), end, does.done);
  const times = make("div", "k-times ui-interactive", root);
  times.hidden = true;
  times.setAttribute("role", "dialog");
  times.setAttribute("aria-label", t("Show jumping"));
  const page = make("div", "", times);
  const curtain = make("div", "k-curtain", root);

  let waiting: ReturnType<typeof setTimeout> | undefined;
  const shout = (words: string, big: boolean): void => {
    cry.hidden = words === "";
    cry.textContent = words;
    cry.classList.toggle("words", !big);
    cry.classList.remove("pop");
    // So that it starts again.
    void cry.offsetWidth;
    cry.classList.add("pop");
  };
  const list = ({time, downs, times: all, kept}: MeetingResult): void => {
    page.textContent = "";
    make("h2", "", page, t("Show jumping"));
    make("div", "k-mine", page, clockOf(time));
    make(
      "div",
      "",
      page,
      downs === 0
        ? `🏆 ${t("Clear round!")}`
        : `${t("Fences down")}: ${downs} (+${downs * MEETING.fences.costs} s)`,
    );
    if (kept === 0) {
      make("div", "", page, `⭐ ${t("New best time!")}`);
    }
    const rows = make("ol", "", page);
    all.forEach((one, k) => {
      const row = make("li", k === kept ? "new" : "", rows);
      make("b", "", row, ["🥇", "🥈", "🥉"][k] ?? String(k + 1));
      make("span", "", row, clockOf(one.time));
      make("time", "", row, dayOf(one.when));
    });
    const foot = make("footer", "", page);
    button("again", t("Try again"), foot, () =>
      behind(() => does.again("jumping")),
    );
    button("", t("Done"), foot, does.done);
    times.hidden = false;
    rows.children[kept]?.scrollIntoView({block: "nearest"});
  };

  let was = {on: false, sport: "", stage: "", clock: "", place: "", next: -1};
  return {
    get reading() {
      return !times.hidden;
    },
    offer(on) {
      if (cards.hidden === on) {
        cards.hidden = !on;
        host.classList.toggle("k-riding", on);
      }
    },
    count(n) {
      clearTimeout(waiting);
      shout(n > 0 ? String(n) : t("Go!"), true);
      if (n === 0) {
        waiting = setTimeout(() => shout("", true), GO);
      }
    },
    cheer(words) {
      clearTimeout(waiting);
      shout(words, false);
      waiting = setTimeout(() => shout("", true), GO);
    },
    finish(result) {
      clearTimeout(waiting);
      const race = result.sport === "racing";
      shout(race ? t(PLACES[result.place - 1]) : t("Finished!"), race);
      waiting = setTimeout(() => {
        if (race) {
          end.hidden = false;
        } else {
          shout("", true);
          list(result);
        }
      }, wait * 1000);
    },
    tick(meeting) {
      const {on, stage, sport} = meeting;
      const racing = sport === "racing";
      if (
        on !== was.on ||
        sport !== was.sport ||
        (stage === "grid" && was.stage !== "grid")
      ) {
        clearTimeout(waiting);
        host.classList.toggle("k-racing", on);
        top.hidden = !on;
        end.hidden = times.hidden = lost.hidden = true;
        shout("", true);
        place.hidden = way.hidden = !racing;
        lap.hidden = racing;
        how.hidden = !on || racing;
        dots.splice(0).forEach(dot => dot.remove());
        if (on && racing) {
          for (const {colour, own} of meeting.runners) {
            const dot = make("i", own ? "own" : "", way);
            dot.style.setProperty(
              "--colour",
              `#${colour.toString(16).padStart(6, "0")}`,
            );
            dots.push(dot);
          }
        }
        best.textContent = meeting.best
          ? `${t("Best")} ${clockOf(meeting.best)}`
          : "";
        was = {on, sport, stage: "", clock: "", place: "", next: -1};
      }
      was.stage = stage;
      if (!on) {
        return;
      }
      if (racing) {
        spread(meeting.runners, way.clientWidth).forEach((x, k) => {
          dots[k].style.left = `${x.toFixed(1)}px`;
        });
        const now = t(PLACES[meeting.place - 1]);
        if (now !== was.place) {
          was.place = place.textContent = now;
        }
        if (meeting.lap !== was.next) {
          was.next = meeting.lap;
          fences.textContent = `🏁 ${meeting.lap}/${MEETING.race.laps}`;
        }
      } else {
        const now = clockOf(meeting.time);
        if (now !== was.clock) {
          was.clock = clock.textContent = now;
        }
        if (meeting.next !== was.next) {
          was.next = meeting.next;
          const done = Math.min(meeting.next, meeting.count);
          fences.textContent = `🐴 ${done}/${meeting.count}`;
          // Two of them are enough to know how.
          how.hidden = done > 1;
        }
      }
      if (lost.hidden === meeting.lost) {
        lost.hidden = !meeting.lost;
      }
    },
  };
}
