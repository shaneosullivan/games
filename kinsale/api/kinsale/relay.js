import {addressOf} from "../_nearby.js";
import {pass} from "../_relay.js";
import {fromHere, say, sorry} from "../_tours.js";

/**
 * POST /api/kinsale/relay: how to get to another player when there is no way
 * straight to them. `{servers: []}` is that there is none to be had just now.
 *
 * As with who is near, games.chofter.com asks kinsale.app for this directly, as
 * it is counted by where it is asked from.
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
  const address = addressOf(request);
  if (!address) {
    return say(400, {error: "not understood"});
  }
  try {
    return say(200, {servers: (await pass(address)) ?? []});
  } catch (error) {
    return sorry(error);
  }
}
