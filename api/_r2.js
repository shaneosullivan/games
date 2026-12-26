import crypto from "node:crypto";

/**
 * Just enough of S3 to put a file in Cloudflare R2 and get it out again.
 *
 * Signed by hand, because a deploy runs no install at the root of this repo,
 * so there is nowhere for Amazon's library to come from.
 *
 * Needs R2_ENDPOINT, R2_ACCESS_KEY_ID and R2_SECRET. The bucket is whatever
 * comes after the slash in the endpoint, which is how Cloudflare shows it in
 * some places and not in others; or else R2_BUCKET; or else ours.
 */
const BUCKET = "chofter-games";

/** Something is missing from the settings, which only a grown-up can fix. */
export class NotSetUp extends Error {}

function settings() {
  const {R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET, R2_BUCKET} = process.env;
  if (!R2_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET) {
    throw new NotSetUp("R2_ENDPOINT, R2_ACCESS_KEY_ID or R2_SECRET is not set");
  }
  const where = R2_ENDPOINT.trim();
  const url = new URL(where.includes("://") ? where : `https://${where}`);
  const bucket =
    url.pathname.replace(/^\/+|\/+$/g, "") || R2_BUCKET?.trim() || BUCKET;
  return {
    origin: url.origin,
    host: url.host,
    bucket,
    id: R2_ACCESS_KEY_ID.trim(),
    secret: R2_SECRET.trim(),
  };
}

const sha = data => crypto.createHash("sha256").update(data).digest("hex");
const hmac = (key, data) =>
  crypto.createHmac("sha256", key).update(data).digest();

/** Written the way it has to be to be signed, which is fussier than a browser. */
const query = asked =>
  Object.keys(asked)
    .sort()
    .map(k => `${k}=${encodeURIComponent(asked[k])}`)
    .join("&")
    .replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** The headers that prove a request is ours (AWS Signature Version 4). `path`
 *  must need no escaping, which none of ours do. */
export function sign({
  method,
  host,
  path,
  search = "",
  body,
  id,
  secret,
  now,
  type,
}) {
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = time.slice(0, 8);
  const headers = {
    ...(type ? {"content-type": type} : {}),
    host,
    "x-amz-content-sha256": sha(body),
    "x-amz-date": time,
  };
  const names = Object.keys(headers).join(";");
  const asked = [
    method,
    path,
    search,
    ...Object.entries(headers).map(([k, v]) => `${k}:${v}`),
    "",
    names,
    headers["x-amz-content-sha256"],
  ].join("\n");
  const scope = `${day}/auto/s3/aws4_request`;
  const key = [day, "auto", "s3", "aws4_request"].reduce(hmac, `AWS4${secret}`);
  const mark = hmac(
    key,
    ["AWS4-HMAC-SHA256", time, scope, sha(asked)].join("\n"),
  ).toString("hex");
  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${id}/${scope}, SignedHeaders=${names}, Signature=${mark}`,
  };
}

/** `more` is what to look for, for a list; and `only`, headers that say when not
 *  to do it after all. */
function ask(method, key, {body, type, more = {}, only = {}} = {}) {
  const {origin, host, bucket, id, secret} = settings();
  const path = key ? `/${bucket}/${key}` : `/${bucket}`;
  const search = query(more);
  const headers = sign({
    method,
    host,
    path,
    search,
    body: body ?? "",
    id,
    secret,
    now: new Date(),
    type,
  });
  // fetch fills that one in for itself.
  delete headers.host;
  return fetch(origin + path + (search && `?${search}`), {
    method,
    headers: {...headers, ...only},
    body,
  });
}

async function check(answer) {
  if (!answer.ok) {
    throw new Error(`R2 said ${answer.status}: ${await answer.text()}`);
  }
  return answer;
}

export async function put(key, body, type) {
  await check(await ask("PUT", key, {body, type}));
}

/** Only if it is still as it was when it was read, going by its `etag`; or if
 *  there is not one yet, for null. False if somebody else got there first. */
export async function swap(key, body, type, etag) {
  const only = etag ? {"if-match": etag} : {"if-none-match": "*"};
  const answer = await ask("PUT", key, {body, type, only});
  // Just after somebody else is a 412, at the very same moment is a 409, and
  // twice in a second to the one file is a 429.
  if ([409, 412, 429].includes(answer.status)) {
    return false;
  }
  await check(answer);
  return true;
}

/** It is no matter if there is no such thing. */
export async function remove(key) {
  await check(await ask("DELETE", key));
}

/** Everything whose name begins like that, and how big each is. */
export async function list(prefix) {
  const all = [];
  let next = "";
  do {
    const more = {"list-type": "2", prefix};
    if (next) {
      more["continuation-token"] = next;
    }
    const xml = await (await check(await ask("GET", "", {more}))).text();
    for (const [, one] of xml.matchAll(/<Contents>(.*?)<\/Contents>/gs)) {
      all.push({
        key: /<Key>(.*?)<\/Key>/s.exec(one)[1],
        size: Number(/<Size>(\d+)<\/Size>/.exec(one)[1]),
      });
    }
    next =
      /<NextContinuationToken>(.*?)<\/NextContinuationToken>/s
        .exec(xml)?.[1]
        .replaceAll("&amp;", "&") ?? "";
  } while (next);
  return all;
}

/** Null if there is no such thing. */
export async function get(key) {
  const answer = await ask("GET", key);
  if (answer.status === 404) {
    return null;
  }
  return check(answer);
}
