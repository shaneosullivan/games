import {CAREFUL} from "../config";
import {LAST, LEVELS} from "./device";

// Remembering, from one visit to the next, that the town was too much.
//
// When a device runs out of memory it closes the page without a word. Safari
// then opens it again by itself; Chrome shows a page of its own; and either
// way nothing here is told. So a note is made before the town is built and
// rubbed out when somebody leaves. If the note is still there next time, the
// last one ended by itself, and this one is to ask for less: and for less
// again, if that was too much as well. What it came down to is where the visits
// after it begin, until it has been long enough to try for a little more.
//
// Being slow is not the same, and is forgotten after a while: it may only have
// been hot, or short of battery, that day.

const BUILDING = "kinsale.playing";
/** How far down it has gone, as `light@20454@2`: which of LEVELS, the day, and
 *  how many times it has come to that. */
const HELD = "kinsale.most";
const SLOW = "kinsale.slowed";
/** When it was last tried again just as it was. For this tab only. */
const AGAIN = "kinsale.again";
/** What was kept before there was a "fine", when they went by number. Read
 *  once, for whoever has one. */
const OLD = {
  building: "kinsale.building",
  held: "kinsale.held",
  holds: "kinsale.holds",
  slow: "kinsale.slow",
  trying: "kinsale.trying",
  light: "kinsale.light",
  level: "kinsale.level",
  // Some of these were only of an iPhone that was saving its battery.
  slowly: "kinsale.slowly",
};
const OLD_LEVELS = ["high", "tablet", "light", "least"];

const today = (): number => Math.floor(Date.now() / 864e5);
const placeOf = (name: string | undefined): number =>
  (LEVELS as ReadonlyArray<string | undefined>).indexOf(name);

/** localStorage throws where a browser has been told to keep nothing. */
function note(change: (s: Storage) => void): void {
  try {
    change(localStorage);
  } catch {
    // Then it cannot be remembered, and every try is a first try.
  }
}

interface Held {
  level: number;
  day: number;
  times: number;
}

function heldIn(s: Storage): Held | null {
  const [name, day, times] = (s.getItem(HELD) ?? "").split("@");
  const level = placeOf(name);
  return level < 0
    ? null
    : {level, day: Number(day) || 0, times: Number(times) || 1};
}

function hold(s: Storage, level: number, times: number): void {
  s.setItem(HELD, `${LEVELS[level]}@${today()}@${times}`);
}

function goDownFrom(s: Storage, level: number): void {
  const to = Math.min(LAST, level + 1);
  const was = heldIn(s);
  hold(s, to, was?.level === to ? was.times + 1 : 1);
  s.removeItem(BUILDING);
}

function bringForward(s: Storage): void {
  const older =
    Number(s.getItem(OLD.level)) || (s.getItem(OLD.light) === null ? 0 : 1);
  const was = Number(s.getItem(OLD.holds)) || (older ? older + 1 : 0);
  // An iPhone has never been tried with what it is to have now.
  if (
    was &&
    !/iPhone|iPod/.test(navigator.userAgent) &&
    s.getItem(HELD) === null
  ) {
    hold(s, placeOf(OLD_LEVELS[Math.min(was, OLD_LEVELS.length - 1)]), 1);
  }
  Object.values(OLD).forEach(k => s.removeItem(k));
}

/** Which level to try, given which this sort of device begins at; and whether
 *  that is because the last visit came to grief. */
export function levelToTry(first: number): {level: number; fell: boolean} {
  let level = first;
  let fell = false;
  note(s => {
    bringForward(s);
    const tried = placeOf(s.getItem(BUILDING) ?? undefined);
    if (tried >= 0) {
      fell = true;
      goDownFrom(s, tried);
    }
    const held = heldIn(s);
    if (held) {
      const days = Math.min(
        CAREFUL.mostHeld,
        CAREFUL.heldFor * 2 ** (held.times - 1),
      );
      // One step at a time: each that is too much is a page that falls over.
      const again = today() - held.day >= days ? 1 : 0;
      level = Math.max(level, held.level - again);
    }
    const [slow, day] = (s.getItem(SLOW) ?? "").split("@");
    if (today() - Number(day) < CAREFUL.slowFor) {
      level = Math.max(level, placeOf(slow));
    }
  });
  return {level: Math.min(LAST, level), fell};
}

/** What is kept of how it went before, for the debug card. */
export function remembered(): string {
  let all = "nothing may be kept";
  note(s => {
    all = `too much ${s.getItem(HELD) ?? "never"}, too slow ${s.getItem(SLOW) ?? "never"}`;
  });
  return all;
}

/** The town is about to be built. Call what this gives back when it is up. */
export function trying(level: number): () => void {
  const began = performance.now();
  let stands = false;
  const begin = (): void => note(s => s.setItem(BUILDING, LEVELS[level]));
  // Somebody going elsewhere half way is not the same as it falling over: nor
  // is a phone closing a page to make room for the one now being looked at.
  // But after this long with no town they have most likely given up on it.
  const away = (): void => {
    if (!stands && performance.now() - began >= CAREFUL.givenUp * 1000) {
      return;
    }
    note(s => {
      s.removeItem(BUILDING);
      // More than it was held to, and it stood until they left: on from there,
      // next time.
      if (stands && level < (heldIn(s)?.level ?? 0)) {
        hold(s, level, 1);
      }
    });
  };
  const turned = (): void => (document.hidden ? away() : begin());
  begin();
  window.addEventListener("pagehide", away);
  document.addEventListener("visibilitychange", turned);
  // The note stays while it is being played, as it may be too much only then:
  // without it the page was opened again just as it was, to fall over again.
  return () => {
    stands = true;
  };
}

/** Whether to try again just as it was, before giving it any less. The card may
 *  only have been full of something else, and is not by now: and less is for two
 *  weeks. Only once in a while, or what is too much would go round for ever. */
export function onceMore(): boolean {
  try {
    const last = Number(sessionStorage.getItem(AGAIN)) || 0;
    if (Date.now() - last < CAREFUL.againAfter * 1000) {
      return false;
    }
    sessionStorage.setItem(AGAIN, String(Date.now()));
    // Without it there, this would be every time.
    return sessionStorage.getItem(AGAIN) !== null;
  } catch {
    return false;
  }
}

/** It has fallen over now, and the page is still here to say so. Whether
 *  there is anything less to try. */
export function tooMuch(level: number): boolean {
  let kept = false;
  note(s => {
    goDownFrom(s, level);
    kept = true;
  });
  // If it cannot be remembered, trying again would only be the same again.
  return kept && level < LAST;
}

/** It holds the town, but cannot draw it quickly enough to play in, with all
 *  given up that can be. The next visit begins lower. */
export function tooSlow(level: number): void {
  if (level < LAST) {
    note(s => s.setItem(SLOW, `${LEVELS[level + 1]}@${today()}`));
  }
}
