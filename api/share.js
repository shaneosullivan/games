import crypto from "node:crypto";
import {gunzipSync} from "node:zlib";
import {FILES, place, say, sorry, USER} from "./_dogs.js";
import {fromHere, KEY, MOST as ROOM, open, store} from "./_room.js";

/** A big sheepdog with everything on is well under a hundred thousand, and so is
 *  its photograph as a rule. */
const MOST = {photo: 3e5, recipe: 3e5, unzipped: 5e6};
const ALL = MOST.photo + MOST.recipe + 4;

/** The same as makeId in pets/src/share/user.ts. */
function makeId() {
  const letters = "abcdefghijklmnopqrstuvwxyz234567";
  return [...crypto.randomBytes(20)].map(b => letters[b % 32]).join("");
}

/** Whether it is shaped like what pets/src/share/recipe.ts writes. */
function isDog(zipped) {
  if (zipped.length > MOST.recipe) {
    return false;
  }
  try {
    const all = gunzipSync(zipped, {maxOutputLength: MOST.unzipped});
    const long = all.readUInt32LE(4);
    const words = JSON.parse(all.toString("utf8", 8, 8 + long));
    return (
      all.toString("latin1", 0, 4) === "DOG1" &&
      Number.isInteger(words.carving) &&
      Number.isInteger(words.points)
    );
  } catch {
    return false;
  }
}

/**
 * POST /api/share: puts a dog away, and answers with its id.
 *
 * The body is how long the photograph is, in four bytes, then the photograph,
 * then the recipe for the dog. Anybody can call this, so nothing gets in unless
 * it is shaped like the things the game sends and there is room for it, and it is
 * always a new file: nobody can write over somebody else's dog.
 */
export async function POST(request) {
  if (!fromHere(request)) {
    return say(403, {error: "not from here"});
  }
  const user = request.headers.get("x-user") ?? "";
  const key = request.headers.get("x-key") ?? "";
  if (!USER.test(user) || !KEY.test(key)) {
    return say(400, {error: "no user"});
  }
  if (Number(request.headers.get("content-length")) > ALL) {
    return say(413, {error: "too big"});
  }
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > ALL) {
    return say(413, {error: "too big"});
  }
  const long = body.length > 4 ? body.readUInt32LE(0) : 0;
  const photo = body.subarray(4, 4 + long);
  const recipe = body.subarray(4 + long);
  const isPhoto =
    long > 3 &&
    photo.length <= MOST.photo &&
    photo.readUIntBE(0, 3) === 0xffd8ff;
  if (!isPhoto || !isDog(recipe)) {
    return say(400, {error: "not a dog"});
  }
  const id = `${user}-${makeId()}`;
  try {
    const dogs = await open(user, key);
    if (!dogs) {
      return say(423, {error: "not yours"});
    }
    if (dogs.size >= ROOM.dogs) {
      return say(409, {error: "too many"});
    }
    const kept = await store([
      {name: place(id, "photo"), data: photo, type: FILES.photo.type},
      {name: place(id, "recipe"), data: recipe, type: FILES.recipe.type},
    ]);
    if (!kept) {
      console.error("no room: see MOST in api/_room.js");
      return say(507, {error: "full"});
    }
  } catch (error) {
    return sorry(error);
  }
  return say(200, {id});
}
