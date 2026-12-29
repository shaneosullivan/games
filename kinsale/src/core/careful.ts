import {CAREFUL} from "../config";
import {LAST} from "./device";

// Remembering, from one visit to the next, that the town was too much.
//
// When a device runs out of memory it closes the page without a word. Safari
// then opens it again by itself; Chrome shows a page of its own; and either
// way nothing here is told. So a note is made before the town is built and
// rubbed out once it is standing. If the note is still there next time, the
// last try never finished, and this one is to ask for less: and for less
// again, if that was too much as well. What it came down to is kept for good:
// that is where every visit after it begins.
//
// Being slow is not the same, and is forgotten after a while: it may only have
// been hot, or short of battery, that day.

const BUILDING = "kinsale.building";
/** How far down it has gone: one of LEVELS in device.ts, by its place. */
const HELD = "kinsale.holds";
const SLOW = "kinsale.slow";
/** What was kept before computers were counted too, when 0 was a tablet's: so
 *  one less than it is now. Read once, for whoever has one. */
const OLD = {
  trying: "kinsale.trying",
  light: "kinsale.light",
  level: "kinsale.level",
};

/** localStorage throws where a browser has been told to keep nothing. */
function note(change: (s: Storage) => void): void {
  try {
    change(localStorage);
  } catch {
    // Then it cannot be remembered, and every try is a first try.
  }
}

function goDownFrom(s: Storage, level: number): void {
  s.setItem(HELD, String(Math.min(LAST, level + 1)));
  s.removeItem(BUILDING);
}

function bringForward(s: Storage): void {
  const level = Number(s.getItem(OLD.level)) || 0;
  const was = level || (s.getItem(OLD.light) === null ? 0 : 1);
  if (was && s.getItem(HELD) === null) {
    s.setItem(HELD, String(Math.min(LAST, was + 1)));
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
    const tried = s.getItem(BUILDING);
    if (tried !== null) {
      fell = true;
      goDownFrom(s, Number(tried) || 0);
    }
    const [slow, day] = (s.getItem(SLOW) ?? "").split("@").map(Number);
    const lately = Date.now() / 864e5 - day < CAREFUL.slowFor;
    level = Math.max(level, Number(s.getItem(HELD)) || 0, lately ? slow : 0);
  });
  return {level: Math.min(LAST, level), fell};
}

/** The town is about to be built. Call what this gives back when it is up. */
export function trying(level: number): () => void {
  const began = performance.now();
  const begin = (): void => note(s => s.setItem(BUILDING, String(level)));
  // Somebody going elsewhere half way is not the same as it falling over: nor
  // is a phone closing a page to make room for the one now being looked at.
  // But after this long they have most likely given up on it.
  const away = (): void => {
    if (performance.now() - began < CAREFUL.givenUp * 1000) {
      note(s => s.removeItem(BUILDING));
    }
  };
  const turned = (): void => (document.hidden ? away() : begin());
  begin();
  window.addEventListener("pagehide", away);
  document.addEventListener("visibilitychange", turned);
  return () => {
    window.removeEventListener("pagehide", away);
    document.removeEventListener("visibilitychange", turned);
    note(s => s.removeItem(BUILDING));
  };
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
    note(s =>
      s.setItem(SLOW, `${level + 1}@${Math.floor(Date.now() / 864e5)}`),
    );
  }
}
