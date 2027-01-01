import crypto from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import http from "node:http";
import {dirname, join} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

// The functions in api/, for the dev server, run the way Vercel runs them. If
// there is nothing in the environment to say where R2 is, they are given one of
// our own: a folder, with just as much of R2 in front of it as they use. So a
// tour made while the game is being worked on goes nowhere near the real ones.

const HERE = dirname(fileURLToPath(import.meta.url));
const API = join(HERE, "../api/kinsale");
const KEPT = join(HERE, "../.cache/r2");

const read = async req => {
  const all = [];
  for await (const part of req) {
    all.push(part);
  }
  return Buffer.concat(all);
};

const fileFor = url => join(KEPT, new URL(url, "http://r2").pathname);
const tagOf = data =>
  `"${crypto.createHash("md5").update(data).digest("hex")}"`;

async function pretend(req, res) {
  // Not outside of the folder, whatever is asked for.
  const file = fileFor(req.url);
  let was = null;
  try {
    was = readFileSync(file);
  } catch {
    // There is not one.
  }
  if (req.method === "PUT") {
    const body = await read(req);
    const {"if-match": same, "if-none-match": none} = req.headers;
    if ((none && was) || (same && (!was || tagOf(was) !== same))) {
      res.writeHead(412).end();
      return;
    }
    mkdirSync(dirname(file), {recursive: true});
    writeFileSync(file, body);
    res.writeHead(200, {etag: tagOf(body)}).end();
  } else if (was) {
    res.writeHead(200, {etag: tagOf(was)}).end(was);
  } else {
    res.writeHead(404).end();
  }
}

async function ready() {
  if (process.env.R2_ENDPOINT) {
    return;
  }
  const server = http.createServer(pretend);
  server.unref();
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  Object.assign(process.env, {
    R2_ENDPOINT: `http://127.0.0.1:${server.address().port}/made-up`,
    R2_ACCESS_KEY_ID: "made-up",
    R2_SECRET: "made-up",
  });
}

/** Answers whatever is for /api/kinsale. */
export async function answer(req, res) {
  const {pathname} = new URL(req.url, "http://here");
  const [what, code, ...more] = pathname.split("/").slice(3);
  const file =
    what === "tours" && !more.length
      ? code
        ? "tours/[code].js"
        : "tours/index.js"
      : ["nearby", "relay"].includes(what) && !code
        ? `${what}.js`
        : null;
  const run = file
    ? (await import(pathToFileURL(join(API, file)).href))[req.method]
    : null;
  if (!run) {
    res.writeHead(404).end();
    return;
  }
  const body = await read(req);
  const said = await run(
    new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      // Vercel says where it was asked from, and nobody else may.
      headers: {...req.headers, "x-real-ip": req.socket.remoteAddress},
      body: body.length ? body : undefined,
    }),
  );
  res.writeHead(said.status, Object.fromEntries(said.headers));
  res.end(Buffer.from(await said.arrayBuffer()));
}

export function devApi() {
  const serve = async server => {
    await ready();
    server.middlewares.use((req, res, next) => {
      if (!req.url.startsWith("/api/kinsale/")) {
        next();
        return;
      }
      answer(req, res).catch(next);
    });
  };
  return {
    name: "kinsale-api",
    configureServer: serve,
    configurePreviewServer: serve,
  };
}
