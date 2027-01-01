import {TOGETHER} from "../config";

// How two players on different networks get to each other. Mostly all it takes is
// for each to be told what its own address looks like from outside, which is free
// and is done for anybody who asks. Where the routers will have none of that,
// everything goes by way of a relay, which wants a password: see api/_relay.js.

/** All that anybody has to begin with. On the same wi-fi not even this is used. */
export const OUTSIDE: RTCIceServer = {
  urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"],
};

/** Straight to Kinsale's own site, for the same reason as in around.ts. */
const API =
  location.hostname === "games.chofter.com"
    ? "https://www.kinsale.app/api/kinsale/relay"
    : "/api/kinsale/relay";

let kept: {servers: Array<RTCIceServer>; until: number} | null = null;

/**
 * The relay, or nothing if there is none to be had.
 *
 * It is only for whoever joins, as one of the two is enough: to the host it is as
 * if they were there. It is half the traffic, and a host stays for longer than a
 * password lasts. The one is kept for a while, as somebody looking for a host who
 * is away tries every few seconds.
 */
export async function theRelay(): Promise<Array<RTCIceServer>> {
  if (kept && Date.now() < kept.until) {
    return kept.servers;
  }
  try {
    const answer = await fetch(API, {
      method: "POST",
      signal: AbortSignal.timeout(TOGETHER.relay * 1000),
    });
    const {servers} = answer.ok ? await answer.json() : {servers: []};
    if (Array.isArray(servers) && servers.length > 0) {
      kept = {servers, until: Date.now() + TOGETHER.relayKept * 1000};
      return servers;
    }
  } catch {
    // Then it is only whoever can be got to without.
  }
  return [];
}
