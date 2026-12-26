import {place, say, sorry, USER} from "./_dogs.js";
import {clear, fromHere, KEY, open} from "./_room.js";

/** POST /api/unshare?id=<id>: throws a shared dog away, for whoever shared it.
 *  It is no matter if it has gone already. */
export async function POST(request) {
  if (!fromHere(request)) {
    return say(403, {error: "not from here"});
  }
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const user = request.headers.get("x-user") ?? "";
  const key = request.headers.get("x-key") ?? "";
  if (!USER.test(user) || !KEY.test(key) || !place(id, "photo")) {
    return say(400, {error: "no such dog"});
  }
  const [whose, dog] = id.split("-");
  try {
    const dogs = whose === user ? await open(user, key) : null;
    if (!dogs) {
      return say(423, {error: "not yours"});
    }
    const files = dogs.get(dog);
    if (files) {
      await clear(files);
    }
  } catch (error) {
    return sorry(error);
  }
  return say(200, {});
}
