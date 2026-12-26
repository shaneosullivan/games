import crypto from "node:crypto";

/**
 * Just enough of S3 to put a file in Cloudflare R2 and get it out again.
 *
 * Signed by hand, because a deploy runs no install at the root of this repo,
 * so there is nowhere for Amazon's library to come from.
 *
 * Needs R2_ENDPOINT, R2_ACCESS_KEY_ID and R2_SECRET. The bucket is whatever
 * comes after the slash in the endpoint, which is how Cloudflare shows it; if
 * nothing does, R2_BUCKET has to say.
 */

/** Something is missing from the settings, which only a grown-up can fix. */
export class NotSetUp extends Error {}

function settings() {
  const {R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET, R2_BUCKET} = process.env;
  if (!R2_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET) {
    throw new NotSetUp("R2_ENDPOINT, R2_ACCESS_KEY_ID or R2_SECRET is not set");
  }
  const where = R2_ENDPOINT.trim();
  const url = new URL(where.includes("://") ? where : `https://${where}`);
  const bucket = url.pathname.replace(/^\/+|\/+$/g, "") || R2_BUCKET?.trim();
  if (!bucket) {
    throw new NotSetUp(
      "No bucket: put it at the end of R2_ENDPOINT, or in R2_BUCKET",
    );
  }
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
export function sign({method, host, path, body, id, secret, now, type}) {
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

function ask(method, key, body, type) {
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
  return fetch(origin + path, {method, headers, body});
}

export async function put(key, body, type) {
  const answer = await ask("PUT", key, body, type);
  if (!answer.ok) {
    throw new Error(`R2 said ${answer.status}: ${await answer.text()}`);
  }
}

/** Null if there is no such thing. */
export async function get(key) {
  const answer = await ask("GET", key);
  if (answer.status === 404) {
    return null;
  }
  if (!answer.ok) {
    throw new Error(`R2 said ${answer.status}: ${await answer.text()}`);
  }
  return answer;
}
