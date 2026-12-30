import {RACING} from "../config";

/** One lap that somebody has done against the clock. */
export interface Time {
  /** Seconds. */
  time: number;
  /** When, as a computer counts it. */
  when: number;
}

const keyOf = (track: string): string => `kinsale.times.${track}`;

/** The best there have been on a track, the quickest first. */
export function keptTimes(track: string): Array<Time> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(keyOf(track)) ?? "[]");
    return Array.isArray(all)
      ? all.filter(
          (t): t is Time =>
            typeof t?.time === "number" && typeof t?.when === "number",
        )
      : [];
  } catch {
    return [];
  }
}

/** Puts one in with them, if it is good enough. Says where it came, from 0, or
 *  -1 if it did not. */
export function keepTime(
  track: string,
  time: number,
): {times: Array<Time>; place: number} {
  const one = {time, when: Date.now()};
  const times = [...keptTimes(track), one]
    .sort((a, b) => a.time - b.time)
    .slice(0, RACING.kept);
  try {
    localStorage.setItem(keyOf(track), JSON.stringify(times));
  } catch {
    // Then it is only there until they go.
  }
  return {times, place: times.indexOf(one)};
}

/** As it is said: 6:03.45. */
export function clockOf(seconds: number): string {
  const all = Math.floor(seconds * 100);
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${Math.floor(all / 6000)}:${two(Math.floor(all / 100) % 60)}.${two(all % 100)}`;
}

/** The day of it. */
export function dayOf(when: number): string {
  return new Date(when).toLocaleDateString(
    document.documentElement.lang || undefined,
    {day: "numeric", month: "short", year: "numeric"},
  );
}
