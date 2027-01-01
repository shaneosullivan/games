import crypto from "node:crypto";
import {networkOf} from "./_nearby.js";
import {get, NotSetUp, swap} from "./_r2.js";

/**
 * A way through for two players whose routers will not let them talk straight to
 * each other: Cloudflare's relay, which passes on what each says.
 *
 * It is the one part of playing together that could ever cost anything. The
 * first 1,000 GB in a month are free, and then it is $0.05 for each. So nobody is
 * given the key to it, but a password that stops working after a while; only so
 * many of those are given out in an hour; and none at all once most of what is
 * free has gone, or if there is no telling how much has. Then whoever can reach
 * each other without it still does, which is most people.
 *
 * Needs TURN_KEY_ID and TURN_KEY_API_TOKEN, of a TURN key; and to see how much
 * has been used, CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_ANALYTICS_TOKEN, a token
 * that can read Account Analytics and nothing else.
 */
const KEYS = "https://rtc.live.cloudflare.com/v1/turn/keys";
const USAGE = "https://api.cloudflare.com/client/v4/graphql";

/** Seconds that a password works for. Whoever is still playing by then drops out
 *  for a moment, and comes back with another. */
const LASTS = 2 * 3600;
/** Bytes in a month, after which there are no more until the next. Well short of
 *  what is free, as the passwords already out go on working. */
const MOST = 800e9;
/** How many in an hour: to one network, and to everybody. A whole family that
 *  keeps opening the page again is well inside the first. */
const EACH = 20;
const ALL = 200;
/** Milliseconds to wait for Cloudflare. */
const PATIENCE = 4000;

const TALLY = "kinsale-relay.json";

function settings() {
  const {
    TURN_KEY_ID: key,
    TURN_KEY_API_TOKEN: token,
    CLOUDFLARE_ACCOUNT_ID: account,
    CLOUDFLARE_ANALYTICS_TOKEN: reads,
  } = process.env;
  if (!key || !token || !account || !reads) {
    throw new NotSetUp(
      "TURN_KEY_ID, TURN_KEY_API_TOKEN, CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_ANALYTICS_TOKEN is not set",
    );
  }
  return {
    key: key.trim(),
    token: token.trim(),
    account: account.trim(),
    reads: reads.trim(),
  };
}

async function post(url, token, body) {
  const answer = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (!answer.ok) {
    throw new Error(`Cloudflare said ${answer.status}: ${await answer.text()}`);
  }
  return answer.json();
}

/** Bytes that have gone through it since the month began, on every key that the
 *  account has, as what is free is for all of them. Throws if that cannot be
 *  told: not knowing is no reason to go on spending. */
export async function used({account, reads}, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const {data, errors} = await post(USAGE, reads, {
    query: `query ($account: String!, $from: Date!, $to: Date!) {
      viewer { accounts(filter: {accountTag: $account}) {
        callsTurnUsageAdaptiveGroups(
          limit: 1, filter: {date_geq: $from, date_leq: $to}
        ) { sum { egressBytes } }
      } }
    }`,
    variables: {account, from: `${today.slice(0, 8)}01`, to: today},
  });
  const groups = data?.viewer?.accounts?.[0]?.callsTurnUsageAdaptiveGroups;
  if (errors?.length || !Array.isArray(groups)) {
    throw new Error(`no telling what was used: ${JSON.stringify(errors)}`);
  }
  // With nothing used yet there is nothing in it.
  const bytes = groups.reduce((t, g) => t + g.sum.egressBytes, 0);
  if (!Number.isFinite(bytes)) {
    throw new Error("no telling what was used: not a number");
  }
  return bytes;
}

/** Counts one more for that network. False if it has had enough for this hour,
 *  or everybody has. Like the list of who is near, it has only a scrambled form
 *  of the address in it, and that for no longer than the hour. */
export async function count(address, now = new Date()) {
  const secret = process.env.R2_SECRET;
  if (!secret) {
    throw new NotSetUp("R2_SECRET is not set");
  }
  const who = crypto
    .createHmac("sha256", secret)
    .update(`relay ${networkOf(address)}`)
    .digest("hex");
  const hour = now.toISOString().slice(0, 13);
  for (let go = 0; go < 6; go++) {
    const was = await get(TALLY);
    const had = was ? await was.json() : null;
    const {all, by} = had?.hour === hour ? had : {all: 0, by: {}};
    const own = by[who] ?? 0;
    if (all >= ALL || own >= EACH) {
      return false;
    }
    const next = {hour, all: all + 1, by: {...by, [who]: own + 1}};
    const etag = was?.headers.get("etag").replace(/^W\//, "") ?? null;
    if (await swap(TALLY, JSON.stringify(next), "application/json", etag)) {
      return true;
    }
    await new Promise(r => setTimeout(r, 80 + Math.random() * 200 * go));
  }
  throw new Error("too many at once to count");
}

/** What a browser needs to go by way of it, or null if there is to be none. */
export async function pass(address) {
  const set = settings();
  if (!(await count(address))) {
    return null;
  }
  const bytes = await used(set);
  if (bytes >= MOST) {
    console.warn(`no more relay this month: ${bytes} bytes used`);
    return null;
  }
  const {iceServers} = await post(
    `${KEYS}/${set.key}/credentials/generate-ice-servers`,
    set.token,
    {ttl: LASTS},
  );
  return iceServers;
}
