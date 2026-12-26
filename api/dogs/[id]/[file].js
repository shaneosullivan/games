import {FILES, place, say, sorry} from "../../_dogs.js";
import {get} from "../../_r2.js";

/** GET /api/dogs/<id>/photo or /model: one half of a shared dog. The bucket
 *  itself is private, so this is the only way to one. What comes back for the
 *  model is its recipe, unless it is so old that it has not got one. */
export async function GET(request) {
  const [id, asked] = new URL(request.url).pathname.split("/").slice(-2);
  let file = asked === "model" ? "recipe" : asked;
  if (!place(id, file)) {
    return say(404, {error: "no such dog"});
  }
  try {
    let found = await get(place(id, file));
    if (!found && file === "recipe") {
      file = "model";
      found = await get(place(id, file));
    }
    if (!found) {
      return say(404, {error: "no such dog"});
    }
    // A model zips to half the size, and has to, to be let out. A recipe is
    // zipped already.
    const zip =
      file === "model" &&
      /\bgzip\b/.test(request.headers.get("accept-encoding") ?? "");
    const body = zip
      ? found.body.pipeThrough(new CompressionStream("gzip"))
      : found.body;
    return new Response(body, {
      headers: {
        ...(zip ? {"content-encoding": "gzip"} : {}),
        vary: "accept-encoding",
        "content-type": FILES[file].type,
        // It never changes, but it can be taken down, and then it has to be gone
        // for whoever has seen it already as well.
        "cache-control": "no-cache",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return sorry(error);
  }
}
