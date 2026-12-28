// Writes src/assets/kinsale-town.bin, the file the game loads, from
// src/assets/kinsale-map.bin and the game's own code: see src/bake.ts.
//
//   node kinsale/tools/bake.mjs          only if anything it depends on changed
//   node kinsale/tools/bake.mjs --force
//
// It is run before each commit that touches the game (.githooks/pre-commit),
// and again by the build if the file is out of date, so what is published
// always matches the code whether or not the hook was there.
import {createHash} from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {join, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {build} from "esbuild";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MAP = join(ROOT, "src/assets/kinsale-map.bin");
const TOWN = join(ROOT, "src/assets/kinsale-town.bin");

/** The code that does it as one script, and every file that is in that. */
async function script() {
  const {outputFiles, metafile} = await build({
    absWorkingDir: ROOT,
    entryPoints: ["src/bake.ts"],
    bundle: true,
    write: false,
    metafile: true,
    platform: "node",
    format: "esm",
    // The game's own copy, whatever is above this folder: see vite.config.ts.
    alias: {three: join(ROOT, "node_modules/three")},
    logLevel: "error",
  });
  const files = Object.keys(metafile.inputs)
    .map(f => resolve(ROOT, f))
    .sort();
  return {code: outputFiles[0].text, files: [...files, MAP]};
}

function fingerprint(files) {
  const hash = createHash("sha256");
  for (const f of files) {
    hash.update(relative(ROOT, f).split(sep).join("/"));
    hash.update(readFileSync(f));
  }
  return hash.digest("hex").slice(0, 16);
}

/** What the file there now was made from, or null. */
function madeFrom() {
  if (!existsSync(TOWN)) {
    return null;
  }
  // Near the front, in the notes: see `packTown`.
  const start = readFileSync(TOWN).subarray(0, 4096).toString("latin1");
  return /"made":"([0-9a-f]+)"/.exec(start)?.[1] ?? null;
}

/** Makes the file if it is out of date. Says what it depends on. */
export async function bakeTown({force = false} = {}) {
  const {code, files} = await script();
  const made = fingerprint(files);
  if (!force && madeFrom() === made) {
    return {files, wrote: false};
  }
  const began = Date.now();
  const dir = mkdtempSync(join(tmpdir(), "kinsale-"));
  try {
    const file = join(dir, "bake.mjs");
    writeFileSync(file, code);
    const {bake} = await import(pathToFileURL(file).href);
    const map = readFileSync(MAP);
    const buffer = map.buffer.slice(
      map.byteOffset,
      map.byteOffset + map.length,
    );
    const town = bake(buffer, made);
    writeFileSync(TOWN, town);
    console.log(
      `baked      kinsale-town.bin in ${((Date.now() - began) / 1000).toFixed(1)}s`,
    );
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
  return {files, wrote: true};
}

/** For vite: never builds, or shows, a town older than the code. */
export function bakedTown() {
  let files = [];
  const check = async () => {
    ({files} = await bakeTown());
  };
  return {
    name: "kinsale-baked-town",
    buildStart: check,
    async handleHotUpdate({file}) {
      if (files.includes(resolve(file))) {
        await check();
      }
    },
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const {wrote} = await bakeTown({force: process.argv.includes("--force")});
  if (!wrote) {
    console.log("baked      kinsale-town.bin is up to date");
  }
}
