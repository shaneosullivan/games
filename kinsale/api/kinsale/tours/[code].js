import {find, say, sorry} from "../../_tours.js";

/** GET /api/kinsale/tours/<code>: a tour that somebody made. The bucket itself
 *  is private, so this is the only way to one. */
export async function GET(request) {
  const code = new URL(request.url).pathname.split("/").pop().toUpperCase();
  try {
    const found = await find(code);
    if (!found) {
      return say(404, {error: "no such tour"});
    }
    return new Response(await found.text(), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        // It never changes; but it can be taken out of the bucket by hand, and
        // then it has to be gone soon.
        "cache-control": "public, max-age=300",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return sorry(error);
  }
}
