import {CLOCK} from "../config";
import type {Moment} from "../render/solar";

// What day it is in the game and what time, as chosen in the settings, and the
// keeping of it. It stands still: whoever is out at sunset can stay there.

const KEY = "kinsale.clock";

const whole = (n: unknown, low: number, high: number): n is number =>
  Number.isInteger(n) && (n as number) >= low && (n as number) <= high;

/** A time that the game can be at. */
export const isMoment = (was: unknown): was is Moment => {
  const {year, month, day, minutes} = (was ?? {}) as Partial<Moment>;
  return (
    whole(year, CLOCK.years[0], CLOCK.years[1]) &&
    whole(month, 1, 12) &&
    whole(day, 1, 31) &&
    whole(minutes, 0, 1439)
  );
};

export function keptMoment(): Moment {
  const first = {year: new Date().getFullYear(), ...CLOCK.first};
  try {
    const was: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (isMoment(was)) {
      return was;
    }
  } catch {
    // Nothing kept, or nothing that can be read.
  }
  return first;
}

export function keepMoment(when: Moment): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(when));
  } catch {
    // Not allowed to keep anything. It lasts until the page is closed.
  }
}

/** By the clocks in Kinsale, wherever whoever is playing is. */
export function rightNow(): Moment {
  const part: Record<string, number> = {};
  for (const {type, value} of new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Dublin",
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(new Date())) {
    part[type] = Number(value);
  }
  const {year, month, day, hour, minute} = part;
  return {year, month, day, minutes: hour * 60 + minute};
}
