import crypto from "node:crypto";
import {FILES} from "./_dogs.js";
import {get, list, put, remove, swap} from "./_r2.js";

/**
 * Who may put what where, and whether there is room for it.
 *
 * There are no accounts. Whoever shares a dog has a folder, and its name is in
 * every link they give out, so knowing it proves nothing. So their tablet has a
 * key as well, which is never in a link, and the first to use a folder locks it
 * with theirs. What is kept in the folder is only what the key adds up to.
 */
export const KEY = /^[a-z0-9]{32}$/;

/** How many dogs one player can have shared at once, and how many bytes
 *  everybody can have between them. The second is what looks after the bill: a
 *  player who cleared their tablet would be somebody new. */
export const MOST = {dogs: 30, bytes: 5e9};

const TALLY = "tally.json";
const lock = user => `${user}/key`;
const sum = key => crypto.createHash("sha256").update(key).digest("hex");

/** What is in somebody's folder, or null if that is not their key to it. */
export async function open(user, key) {
  const files = await list(`${user}/`);
  const dogs = new Map();
  for (const {key: name, size} of files) {
    const [, dog, ends] = /\/([a-z0-9]{20})\.(\w+)$/.exec(name) ?? [];
    if (Object.values(FILES).some(f => f.ends === ends)) {
      dogs.set(dog, [...(dogs.get(dog) ?? []), {name, size}]);
    }
  }
  const locked = files.some(f => f.key === lock(user));
  if (!locked && (await swap(lock(user), sum(key), "text/plain", null))) {
    return dogs;
  }
  const was = await get(lock(user));
  return (await was?.text()) === sum(key) ? dogs : null;
}

/**
 * Counts so many more bytes, or fewer. False if there is no room for them.
 *
 * It is one little file that everybody writes to, so each only writes if nobody
 * has since they read it. If it is ever lost or wrong, throw it away: the next to
 * share adds everything up again.
 */
export async function count(bytes) {
  for (let go = 0; go < 8; go++) {
    const was = await get(TALLY);
    const had = was
      ? (await was.json()).bytes
      : (await list("")).reduce((t, f) => t + f.size, 0);
    if (bytes > 0 && had + bytes > MOST.bytes) {
      return false;
    }
    const now = JSON.stringify({bytes: Math.max(0, had + bytes)});
    const etag = was?.headers.get("etag").replace(/^W\//, "") ?? null;
    if (await swap(TALLY, now, "application/json", etag)) {
      return true;
    }
    await new Promise(r => setTimeout(r, 100 + Math.random() * 250 * go));
  }
  throw new Error("too many at once to count");
}

/** Puts some files away, all of them or none. False if there is no room. */
export async function store(files) {
  const bytes = files.reduce((t, f) => t + f.data.length, 0);
  if (!(await count(bytes))) {
    return false;
  }
  try {
    await Promise.all(files.map(f => put(f.name, f.data, f.type)));
  } catch (error) {
    // The first thing that went wrong is the one worth hearing about.
    await clear(files.map(f => ({name: f.name, size: f.data.length}))).catch(
      () => {},
    );
    throw error;
  }
  return true;
}

export async function clear(files) {
  await Promise.all(files.map(f => remove(f.name)));
  await count(-files.reduce((t, f) => t + f.size, 0));
}

/** Only from a page of ours. Pets is in Kinsale as well, and kinsale.app hands
 *  what it asks for on to here: see kinsale/vercel.json. */
export function fromHere(request) {
  const from = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!from || !URL.canParse(from)) {
    return false;
  }
  const asked = new URL(from).host;
  return asked === host || ["kinsale.app", "www.kinsale.app"].includes(asked);
}
