import {BIGGEST, addressOf, around, saidOf} from "../_nearby.js";
import {fromHere, say, sorry} from "../_tours.js";

/**
 * POST /api/kinsale/nearby: who else on this network has invited people to play;
 * and puts this player on that list, or takes them off it.
 *
 * games.chofter.com asks kinsale.app for this directly, and not through its own
 * address as it does for tours. Passed on, every request would seem to come from
 * the one place, and everybody in the world would be listed together.
 */
export async function POST(request) {
  if (!fromHere(request)) {
    return say(403, {error: "not from here"});
  }
  const answer = await told(request);
  answer.headers.set(
    "access-control-allow-origin",
    request.headers.get("origin"),
  );
  answer.headers.set("vary", "origin");
  return answer;
}

async function told(request) {
  if (Number(request.headers.get("content-length")) > BIGGEST) {
    return say(413, {error: "too big"});
  }
  const body = Buffer.from(await request.arrayBuffer());
  const address = addressOf(request);
  let said = null;
  try {
    said = body.length <= BIGGEST ? saidOf(JSON.parse(body.toString())) : null;
  } catch {
    // Not even JSON.
  }
  if (!said || !address) {
    return say(400, {error: "not understood"});
  }
  try {
    return say(200, {people: await around(address, said)});
  } catch (error) {
    return sorry(error);
  }
}
