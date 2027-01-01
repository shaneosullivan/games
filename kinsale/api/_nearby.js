import crypto from "node:crypto";
import {get, NotSetUp, swap} from "./_r2.js";

/**
 * Who near by has invited people to play with them.
 *
 * A browser is not allowed to look round the network it is on. But everybody in
 * one house comes out on to the internet by the same address, so whoever invites
 * says so here, and whoever wants to join asks who else has from where they are.
 *
 * Some companies put thousands of homes behind one address, and then there may
 * be a stranger in the list. So on Chofter Games, which is only for children, the
 * game tries each of them without going outside
 * of the house, and shows only who it got to (`Lookout` in
 * src/together/around.ts). That is only for show, as the whole list has been sent
 * by then: what keeps a stranger out is that everybody has to be let in (`knock`
 * in src/together/party.ts).
 *
 * Each address has one little file. It is called by a scrambled form of the
 * address that cannot be worked back without our own secret, and the address
 * itself is never written down.
 */
const FOLDER = "kinsale-nearby";

/** Milliseconds that somebody is listed for after they last said so. They say
 *  it every TOGETHER.tells seconds, in src/config.ts. */
const FRESH = 50_000;
/** More than are ever in one house. */
const MOST = 12;
/** The same as TOGETHER in src/config.ts. */
const NAME = 20;
const CODE = /^[ABCDEFGHJKLMNPQRSTVWXY]{5}$/;

/** The most that can be sent, in bytes. */
export const BIGGEST = 500;

/** Which network that address is on. In a house with the newer kind, every
 *  device has an address of its own, and it is the first half that is shared.
 *  Those that only mean something inside a house are all ours, while the game is
 *  being worked on. */
export function networkOf(address) {
  const ip = address
    .trim()
    .toLowerCase()
    .replace(/^::ffff:/, "");
  if (
    /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cde])/.test(ip)
  ) {
    return "here";
  }
  if (!ip.includes(":")) {
    return ip;
  }
  const [front, back = ""] = ip.split("::");
  const start = front.split(":").filter(Boolean);
  const end = back.split(":").filter(Boolean);
  const gap = ip.includes("::") ? 8 - start.length - end.length : 0;
  return [...start, ...Array(Math.max(0, gap)).fill("0"), ...end]
    .slice(0, 4)
    .map(part => parseInt(part, 16).toString(16))
    .join(":");
}

/** Vercel writes these itself, over whatever was sent. */
export function addressOf(request) {
  const said =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for");
  return said?.split(",")[0].trim() || null;
}

function fileOf(address) {
  const secret = process.env.R2_SECRET;
  if (!secret) {
    throw new NotSetUp("R2_SECRET is not set");
  }
  const name = crypto
    .createHmac("sha256", secret)
    .update(`nearby ${networkOf(address)}`)
    .digest("hex");
  return `${FOLDER}/${name}.json`;
}

/** What was sent: `{code, name}` to be listed, `{code, gone: true}` not to be any
 *  more, or `{}` only to ask. Null if it is none of those. */
export function saidOf(sent) {
  if (typeof sent !== "object" || sent === null) {
    return null;
  }
  const {code, name, gone} = sent;
  if (code === undefined) {
    return {};
  }
  const tidy =
    typeof name === "string"
      ? [...name.replace(/[\s\u0000-\u001f\u007f]+/g, " ").trim()]
          .slice(0, NAME)
          .join("")
      : "";
  if (typeof code !== "string" || !CODE.test(code) || (!gone && !tidy)) {
    return null;
  }
  return {code, name: tidy, gone: gone === true};
}

/** Does what was said, and answers with everybody else who is there. */
export async function around(address, {code, name, gone}) {
  const file = fileOf(address);
  for (let go = 0; go < 5; go++) {
    const was = await get(file);
    const had = was ? await was.json() : [];
    const now = Date.now();
    const fresh = had.filter(one => now - one.at < FRESH);
    const others = fresh.filter(one => one.code !== code);
    const all =
      code && !gone
        ? [{code, name, at: now}, ...others].slice(0, MOST)
        : others;
    const answer = others.map(one => ({code: one.code, name: one.name}));
    // Only to ask, there is nothing to write; unless it is that somebody has
    // gone, so that no name stays there for longer than it has to.
    const same = code ? gone && others.length === had.length : false;
    if (same || (!code && fresh.length === had.length)) {
      return answer;
    }
    const etag = was?.headers.get("etag").replace(/^W\//, "") ?? null;
    if (await swap(file, JSON.stringify(all), "application/json", etag)) {
      return answer;
    }
    if (!code) {
      // Somebody else is seeing to it.
      return answer;
    }
    await new Promise(r => setTimeout(r, 80 + Math.random() * 200 * go));
  }
  throw new Error("too many at once to be listed");
}
