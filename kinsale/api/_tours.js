import crypto from "node:crypto";
import {get, NotSetUp, swap} from "./_r2.js";

/**
 * What a tour is, and where one is kept.
 *
 * Each is one file, called by its code. There are no accounts and nobody owns
 * one, so none is ever written over: somebody who changes a tour gets another,
 * with a code of its own, and every link that was given out stays as it was.
 */
const FOLDER = "kinsale-tours";

/** No letters that look like figures, and no vowels, so that none of them ever
 *  spells anything. That leaves nearly five hundred million. */
const LETTERS = "23456789BCDFGHJKMNPQRSTVWXYZ";
const LONG = 6;
const CODE = new RegExp(`^[${LETTERS}]{${LONG}}$`);

/** The same as TOURS in src/config.ts. */
const MOST = {places: 100, name: 60, author: 40, title: 60, note: 500};

/** The most that can be sent, in bytes: every one of those full, of the longest
 *  letters there are, is about this. */
export const BIGGEST = 4e5;

/** How many bytes there can be of them all together, which is what looks after
 *  the bill: a million tours or so of the usual size. */
const ROOM = 2e9;

const NUMBER = "-?\\d{1,5}(?:\\.\\d{1,6})?";
/** Where somebody stood and what they looked at: see src/core/placeLink.ts. */
const SPOT = new RegExp(`^${NUMBER}(?:,${NUMBER}){5},(?:walk|fly)$`);
/** How far from the middle of town one can be, in degrees. */
const NEAR = 0.3;
const TOWN = [51.7058, -8.5225];

const isCode = said => typeof said === "string" && CODE.test(said);
const fileOf = code => `${FOLDER}/${code}.json`;

/** The words, tidied, or null if they are not any or there are too many. */
function words(said, most) {
  if (typeof said !== "string") {
    return null;
  }
  // Nothing that cannot be seen, but for the ends of lines.
  const tidy = said.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim();
  // As the box they were typed in counts them.
  return tidy.length <= most ? tidy : null;
}

/** A day that there was, from the year 1000 on. */
function isDay(said) {
  if (typeof said !== "string" || !/^[12]\d{3}-\d\d-\d\d$/.test(said)) {
    return false;
  }
  const on = new Date(`${said}T00:00:00Z`);
  return !Number.isNaN(+on) && on.toISOString().startsWith(said);
}

function placeOf(one) {
  const title = words(one?.title, MOST.title);
  const note = words(one?.note, MOST.note);
  const at = one?.at;
  if (!title || note === null || typeof at !== "string" || !SPOT.test(at)) {
    return null;
  }
  const spot = at.split(",").map(Number);
  const {date, minutes} = one;
  // Either may be left out, but not be nonsense.
  const isWhen =
    (date === undefined || isDay(date)) &&
    (minutes === undefined ||
      (Number.isInteger(minutes) && minutes >= 0 && minutes < 1440));
  return isWhen && TOWN.every((middle, k) => Math.abs(spot[k] - middle) < NEAR)
    ? {title, note, at, date, minutes}
    : null;
}

/** Just what a tour is made of, out of whatever was sent; or null if it is not
 *  one. */
export function tourOf(sent) {
  const name = words(sent?.name, MOST.name);
  const author = words(sent?.author ?? "", MOST.author);
  // Only there if it was made by changing another one.
  const {places, parent_tour} = sent ?? {};
  if (
    !name ||
    author === null ||
    !Array.isArray(places) ||
    places.length === 0 ||
    places.length > MOST.places ||
    (parent_tour !== undefined && !isCode(parent_tour))
  ) {
    return null;
  }
  const all = places.map(placeOf);
  return all.includes(null)
    ? null
    : {v: 1, name, author, parent_tour, places: all};
}

/** Counts so many more bytes. False if there is no room for them. It is one
 *  little file that everybody writes to, so each only writes if nobody has
 *  since they read it. */
async function count(bytes) {
  const tally = `${FOLDER}/tally.json`;
  for (let go = 0; go < 8; go++) {
    const was = await get(tally);
    const all = (was ? (await was.json()).bytes : 0) + bytes;
    if (all > ROOM) {
      return false;
    }
    const etag = was?.headers.get("etag").replace(/^W\//, "") ?? null;
    const now = JSON.stringify({bytes: all});
    if (await swap(tally, now, "application/json", etag)) {
      return true;
    }
    await new Promise(r => setTimeout(r, 100 + Math.random() * 250 * go));
  }
  throw new Error("too many at once to count");
}

/** Puts one away, and answers with its code; or null if there is no room. */
export async function keep(tour) {
  // By this clock, as a tablet's can be wrong: 2026-12-31T09:30:00.000Z.
  const body = JSON.stringify({...tour, saved_at: new Date().toISOString()});
  if (!(await count(Buffer.byteLength(body)))) {
    return null;
  }
  for (let go = 0; go < 5; go++) {
    const code = Array.from(
      {length: LONG},
      () => LETTERS[crypto.randomInt(LETTERS.length)],
    ).join("");
    // Never over one that is there.
    if (await swap(fileOf(code), body, "application/json", null)) {
      return code;
    }
  }
  throw new Error("no code was free");
}

/** The answer from R2 with one in it, or null. */
export async function find(code) {
  return isCode(code) ? get(fileOf(code)) : null;
}

export const say = (status, answer) =>
  Response.json(answer, {status, headers: {"cache-control": "no-store"}});

/** What went wrong is for the log. It is no use to a child. */
export function sorry(error) {
  console.error(error);
  return say(error instanceof NotSetUp ? 503 : 502, {error: "not working"});
}

/** Only from a page of ours. The game is at games.chofter.com too, which hands
 *  its requests on to here. */
export function fromHere(request) {
  const from = request.headers.get("origin");
  if (!from || !URL.canParse(from)) {
    return false;
  }
  const {host} = new URL(from);
  return (
    host === request.headers.get("host") ||
    host === request.headers.get("x-forwarded-host") ||
    ["kinsale.app", "www.kinsale.app", "games.chofter.com"].includes(host)
  );
}
