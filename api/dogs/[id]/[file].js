import {FILES, place, say, sorry} from "../../_dogs.js";
import {get} from "../../_r2.js";

/** GET /api/dogs/<id>/photo or /model: one half of a shared dog. The bucket
 *  itself is private, so this is the only way to one. */
export async function GET(request) {
  const [id, file] = new URL(request.url).pathname.split("/").slice(-2);
  const key = place(id, file);
  if (!key) {
    return say(404, {error: "no such dog"});
  }
  try {
    const found = await get(key);
    if (!found) {
      return say(404, {error: "no such dog"});
    }
    // A model zips to half the size, and has to: see api/share.js.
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
        // A shared dog never changes.
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return sorry(error);
  }
}
