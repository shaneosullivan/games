import {BIGGEST, fromHere, keep, say, sorry, tourOf} from "../../_tours.js";

/**
 * POST /api/kinsale/tours: puts a tour away, and answers with its code.
 *
 * Anybody can call this, so nothing gets in unless it is shaped like the things
 * the game sends and there is room for it, and it is always a new one.
 */
export async function POST(request) {
  if (!fromHere(request)) {
    return say(403, {error: "not from here"});
  }
  if (Number(request.headers.get("content-length")) > BIGGEST) {
    return say(413, {error: "too big"});
  }
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > BIGGEST) {
    return say(413, {error: "too big"});
  }
  let tour = null;
  try {
    tour = tourOf(JSON.parse(body.toString("utf8")));
  } catch {
    // Not even JSON.
  }
  if (!tour) {
    return say(400, {error: "not a tour"});
  }
  try {
    const code = await keep(tour);
    if (!code) {
      console.error("no room: see ROOM in api/_tours.js");
      return say(507, {error: "full"});
    }
    return say(200, {code});
  } catch (error) {
    return sorry(error);
  }
}
