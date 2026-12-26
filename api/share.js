import crypto from "node:crypto";
import {gunzipSync} from "node:zlib";
import {FILES, place, say, sorry, USER} from "./_dogs.js";
import {put} from "./_r2.js";

/** Vercel turns away anything over 4.5 MB before it gets here. */
const MOST = {photo: 1.5e6, all: 4.4e6, model: 12e6};

/** The same as makeId in pets/src/share/user.ts. */
function makeId() {
  const letters = "abcdefghijklmnopqrstuvwxyz234567";
  return [...crypto.randomBytes(20)].map(b => letters[b % 32]).join("");
}

/** Null if it was not zipped, or there is far more in there than a dog. */
function unzip(data) {
  try {
    return gunzipSync(data, {maxOutputLength: MOST.model});
  } catch {
    return null;
  }
}

/**
 * POST /api/share: puts a dog away, and answers with its id.
 *
 * The body is how long the photograph is, in four bytes, then the photograph,
 * then the model, zipped. Anybody can call this, so nothing gets in unless it is
 * shaped like the things the game sends, and it is always a new file: nobody
 * can write over somebody else's dog.
 */
export async function POST(request) {
  const from = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!from || !URL.canParse(from) || new URL(from).host !== host) {
    return say(403, {error: "not from here"});
  }
  const user = request.headers.get("x-user") ?? "";
  if (!USER.test(user)) {
    return say(400, {error: "no user"});
  }
  if (Number(request.headers.get("content-length")) > MOST.all) {
    return say(413, {error: "too big"});
  }
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > MOST.all) {
    return say(413, {error: "too big"});
  }
  const long = body.length > 4 ? body.readUInt32LE(0) : 0;
  const photo = body.subarray(4, 4 + long);
  const model = unzip(body.subarray(4 + long));
  const isPhoto =
    long > 3 && long <= MOST.photo && photo.readUIntBE(0, 3) === 0xffd8ff;
  const isModel =
    model !== null &&
    model.length > 20 &&
    model.toString("latin1", 0, 4) === "glTF" &&
    model.readUInt32LE(4) === 2 &&
    model.readUInt32LE(8) === model.length;
  if (!isPhoto || !isModel) {
    return say(400, {error: "not a dog"});
  }
  const id = `${user}-${makeId()}`;
  try {
    await Promise.all([
      put(place(id, "photo"), photo, FILES.photo.type),
      put(place(id, "model"), model, FILES.model.type),
    ]);
  } catch (error) {
    return sorry(error);
  }
  return say(200, {id});
}
