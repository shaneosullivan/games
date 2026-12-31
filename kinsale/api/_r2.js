import crypto from "node:crypto";

/**
 * Just enough of S3 to put a file in Cloudflare R2 and get it out again.
 *
 * The same as api/_r2.js at the top of the repo, less what is not wanted here.
 * It is a copy because kinsale.app is a deploy of this folder by itself, and
 * what is outside it may not be there.
 *
 * Needs R2_ENDPOINT, R2_ACCESS_KEY_ID and R2_SECRET. The bucket is whatever
 * comes after the slash in the endpoint, or else R2_BUCKET, or else ours.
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

/** The headers that prove a request is ours (AWS Signature Version 4). `path`
 *  must need no escaping, which none of ours do. */
function sign({method, host, path, body, id, secret, now, type}) {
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
    "",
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

/** `only` is headers that say when not to do it after all. */
function ask(method, key, {body, type, only = {}} = {}) {
  const {origin, host, bucket, id, secret} = settings();
  const path = `/${bucket}/${key}`;
  const headers = sign({
    method,
    host,
    path,
    body: body ?? "",
    id,
    secret,
    now: new Date(),
    type,
  });
  // fetch fills that one in for itself.
  delete headers.host;
  return fetch(origin + path, {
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

/** Null if there is no such thing. */
export async function get(key) {
  const answer = await ask("GET", key);
  if (answer.status === 404) {
    return null;
  }
  return check(answer);
}
