import {CLOCK, FLY, TOURS} from "../config";
import type {Moment} from "../render/solar";
import {Whereabouts, placeIn} from "./placeLink";

// A tour: a list of places in the town, each with where somebody stood and what
// they looked at from there, and a note about it for whoever comes after. It is
// made in ui/tours.ts, kept by the functions in api/, and got back by its code:
//
//   https://kinsale.app/#tour-K7RM2X

export interface TourPlace {
  title: string;
  note: string;
  /** As a link has it: see core/placeLink.ts. */
  at: string;
  /** What day it is to be for whoever comes, 1601-12-24, and how many minutes
   *  after midnight. Either may be left as it is for them. */
  date?: string;
  minutes?: number;
}

/** The part of a moment that a place has something to say about. */
export function whenOf({date, minutes}: TourPlace): Partial<Moment> {
  const when: Partial<Moment> = {};
  if (date) {
    [when.year, when.month, when.day] = date.split("-").map(Number);
  }
  if (minutes !== undefined) {
    when.minutes = minutes;
  }
  return when;
}

/** A day that there was, or null: there is no 31st of June. */
export function dateOf(
  year: number,
  month: number,
  day: number,
): string | null {
  if (!(year >= TOURS.since && year <= CLOCK.years[1])) {
    return null;
  }
  const on = new Date(Date.UTC(year, month - 1, day));
  return on.getUTCMonth() === month - 1 && on.getUTCDate() === day
    ? on.toISOString().slice(0, 10)
    : null;
}

/** For a box to type a time in, and for reading: 07:05. */
export const clockOf = (minutes: number): string =>
  [Math.floor(minutes / 60), minutes % 60]
    .map(n => String(n).padStart(2, "0"))
    .join(":");

export interface Tour {
  name: string;
  author: string;
  places: Array<TourPlace>;
  /** The code of the one that it was made from, by changing that. */
  parent_tour?: string;
}

const API = "/api/kinsale/tours";
const KEPT = "kinsale.tour";
const MADE = "kinsale.tours.made";
const AUTHOR = "kinsale.tours.author";
const HASH = /^#tour-([a-z0-9]{6})$/i;

/** The code in an address, or null if it is not to a tour. */
export function tourIn(hash: string): string | null {
  return HASH.exec(hash)?.[1].toUpperCase() ?? null;
}

/** Where to send people. The short one, wherever this is played: but for a copy
 *  that is only being tried out, which has not got the same tours. */
export function tourLink(code: string): string {
  const {hostname, origin, pathname} = window.location;
  const ours = /(^|\.)(kinsale\.app|chofter\.com)$/.test(hostname);
  return `${ours ? "https://kinsale.app/" : origin + pathname}#tour-${code}`;
}

export function spotOf(place: TourPlace): Whereabouts {
  const spot = placeIn(place.at);
  if (!spot) {
    throw new Error(`not a place: ${place.at}`);
  }
  return spot;
}

/** How high their eyes are. A link has that for whoever flies, and how high
 *  their feet are for whoever does not. */
export function eyesOf({y, flies}: Whereabouts): number {
  return (y ?? 0) + (flies ? 0 : FLY.eyeHeight);
}

/** Which of the places somebody is still at, or -1. */
export function stillAt(
  places: ReadonlyArray<TourPlace>,
  here: Whereabouts,
): number {
  let best = -1;
  let least: number = TOURS.same;
  places.forEach((place, k) => {
    const spot = spotOf(place);
    const far = Math.hypot(
      spot.x - here.x,
      eyesOf(spot) - eyesOf(here),
      spot.z - here.z,
    );
    if (far < least) {
      least = far;
      best = k;
    }
  });
  return best;
}

/** Just what a tour is made of, and nothing that would trip anything up later;
 *  or null. */
function tourOf(said: Partial<Tour> | null): Tour | null {
  const {name, author, places, parent_tour} = said ?? {};
  if (!Array.isArray(places)) {
    return null;
  }
  const parent = tourIn(`#tour-${parent_tour}`);
  return {
    name: String(name ?? ""),
    author: String(author ?? ""),
    ...(parent ? {parent_tour: parent} : {}),
    places: places
      .map(({title, note, at, date, minutes}) => {
        const [year, month, day] = String(date ?? "")
          .split("-")
          .map(Number);
        const on = dateOf(year, month, day);
        return {
          title: String(title ?? ""),
          note: String(note ?? ""),
          at: String(at),
          ...(on ? {date: on} : {}),
          ...(Number.isInteger(minutes) ? {minutes} : {}),
        };
      })
      .filter(({at}) => placeIn(at) !== null),
  };
}

/** The one they are in the middle of making, which is kept as they go: it may be
 *  an hour's work, and a tablet can put the page away whenever it likes. */
export function keptTour(): Tour | null {
  try {
    return tourOf(JSON.parse(localStorage.getItem(KEPT) ?? "null"));
  } catch {
    return null;
  }
}

export function keepTour(tour: Tour | null): void {
  try {
    if (tour) {
      localStorage.setItem(KEPT, JSON.stringify(tour));
    } else {
      localStorage.removeItem(KEPT);
    }
  } catch {
    // Not allowed to keep anything. It lasts until the page is closed.
  }
}

/** What they put for their own name the last time, which stays on the tablet:
 *  so that it only has to be written once. */
export function keptAuthor(): string {
  try {
    return (localStorage.getItem(AUTHOR) ?? "").slice(0, TOURS.author);
  } catch {
    return "";
  }
}

export function keepAuthor(author: string): void {
  try {
    // Rubbed out, it is not to come back.
    if (author.trim()) {
      localStorage.setItem(AUTHOR, author.trim());
    } else {
      localStorage.removeItem(AUTHOR);
    }
  } catch {
    // Not allowed to keep anything. They can write it again.
  }
}

/** A tour with nowhere in it yet. */
export const newTour = (): Tour => ({
  name: "",
  author: keptAuthor(),
  places: [],
});

/** One that was made here: its code, and enough to know it by. */
export interface MadeTour {
  code: string;
  name: string;
  places: number;
}

/** All that have been saved from this tablet, the newest first. Only their
 *  codes are kept here, as the tours themselves are where anybody can get them;
 *  but nothing else says whose they are. */
export function madeTours(): Array<MadeTour> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(MADE) ?? "[]");
    return (Array.isArray(kept) ? (kept as Array<Partial<MadeTour>>) : [])
      .filter(one => tourIn(`#tour-${one?.code}`) !== null)
      .map(({code, name, places}) => ({
        code: String(code),
        name: String(name ?? ""),
        places: Number(places) || 0,
      }));
  } catch {
    return [];
  }
}

export function rememberTour(code: string, {name, places}: Tour): void {
  try {
    const one: MadeTour = {code, name: name.trim(), places: places.length};
    localStorage.setItem(MADE, JSON.stringify([one, ...madeTours()]));
  } catch {
    // Not allowed to keep anything. They still have the link.
  }
}

/** Puts one where anybody can get it, and says what its code is. */
export async function sendTour(tour: Tour): Promise<string> {
  const answer = await fetch(API, {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: JSON.stringify(tour),
    signal: AbortSignal.timeout(TOURS.patience * 1000),
  });
  const {code} = answer.ok ? await answer.json() : {code: null};
  if (typeof code !== "string") {
    throw new Error(`the tour was not kept: ${answer.status}`);
  }
  return code;
}

/** Null if there is no tour with that code. */
export async function fetchTour(code: string): Promise<Tour | null> {
  const answer = await fetch(`${API}/${code}`, {
    signal: AbortSignal.timeout(TOURS.patience * 1000),
  });
  if (answer.status === 404) {
    return null;
  }
  if (!answer.ok) {
    throw new Error(`the tour did not come: ${answer.status}`);
  }
  const tour = tourOf(await answer.json());
  return tour?.places.length ? tour : null;
}
