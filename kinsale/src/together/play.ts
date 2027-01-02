import {RACING, TOGETHER} from "../config";
import {type Brand, NAMES} from "../pub/stout";

// What they say to each other about doing something together: asking, answering,
// and what comes of it. And the glass that each of them has pulled.

/** What somebody may be asked along to. The first two are done as one, and the
 *  rest side by side. */
export const FUN = [
  "race",
  "boat",
  "pint",
  "kart",
  "rally",
  "cycle",
  "horse",
  "balloon",
  "groom",
  "cook",
] as const;
export type Fun = (typeof FUN)[number];

/** What a race is in. */
export const RACES_IN = ["kart", "bike", "horse", "foot"] as const;
/** Those have only the one course each, which has no name. */
const hasCourse = (ride: Ask["ride"]): boolean =>
  ride === "kart" || ride === "bike";

export interface Ask {
  do: "ask";
  /** Which of all the times that anybody asked. */
  n: number;
  what: Fun;
  /** For a race, which course and in what; for a boat, which. */
  course: string;
  ride: (typeof RACES_IN)[number];
  which: number;
}

/** A race is to start, by the clock that they all go by. */
export interface Start {
  do: "start";
  n: number;
  course: string;
  ride: Ask["ride"];
  /** Who is in it, and that is where they are on the grid. */
  seats: ReadonlyArray<number>;
  at: number;
}

export type Play =
  | Ask
  | Start
  | {do: "answer"; n: number; yes: boolean}
  /** It is off, before it began. */
  | {do: "off"; n: number}
  /** Over the line, and in how long. */
  | {do: "home"; n: number; time: number};

/** What a pint was worth: each thing it is marked on, as it is shown. */
export interface Card {
  brand: Brand;
  total: number;
  marks: ReadonlyArray<{id: string; part: number; words: string}>;
}

/** The round that somebody is in at the bar, and theirs once it is pulled. */
export interface Round {
  n: number;
  card: Card | null;
}

/** They are sent as numbers that a picture can carry, so no more than that. */
const MOST = 2 ** 24;
export const newNumber = (): number =>
  1 + Math.floor(Math.random() * (MOST - 1));
const isNumber = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) > 0 && (n as number) < MOST;
const isSeat = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < TOGETHER.most;
const isCourse = (id: unknown): id is string =>
  RACING.tracks.some(track => track.id === id);

/** What came from another screen, held to what it can be. */
export function tidyPlay(value: unknown): Play | null {
  const play = (value ?? {}) as Record<string, unknown>;
  const {n} = play;
  if (!isNumber(n)) {
    return null;
  }
  const course = isCourse(play.course) ? play.course : "";
  const ride = RACES_IN.find(one => one === play.ride) ?? "kart";
  const fine = course !== "" || !hasCourse(ride);
  switch (play.do) {
    case "ask": {
      const what = FUN.find(one => one === play.what);
      const which = Number.isInteger(play.which) ? Number(play.which) : 0;
      return what && (what !== "race" || fine)
        ? {do: "ask", n, what, course, ride, which}
        : null;
    }
    case "answer":
      return {do: "answer", n, yes: play.yes === true};
    case "off":
      return {do: "off", n};
    case "home": {
      const time = Number(play.time);
      return time > 0 && time < 1e5 ? {do: "home", n, time} : null;
    }
    case "start": {
      const seats = Array.isArray(play.seats) ? play.seats.filter(isSeat) : [];
      const at = Number(play.at);
      return fine && Number.isFinite(at) && seats.length > 0
        ? {do: "start", n, course, ride, seats: [...new Set(seats)], at}
        : null;
    }
    default:
      return null;
  }
}

export function tidyRound(value: unknown): Round | null {
  const {n, card} = (value ?? {}) as Partial<Round>;
  return isNumber(n) ? {n, card: tidyCard(card)} : null;
}

function tidyCard(value: unknown): Card | null {
  const {brand, total, marks} = (value ?? {}) as Partial<Card>;
  if (!brand || !(brand in NAMES) || !Number.isFinite(total)) {
    return null;
  }
  return {
    brand,
    total: Math.min(10, Math.max(0, total!)),
    marks: (Array.isArray(marks) ? marks : []).slice(0, 10).map(mark => ({
      id: String(mark?.id).slice(0, 12),
      part: Math.min(1, Math.max(0, Number(mark?.part) || 0)),
      words: String(mark?.words ?? "").slice(0, 8),
    })),
  };
}
