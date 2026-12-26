#!/usr/bin/env node
/**
 * Makes sure that a dog still comes out of the carver exactly as it used to.
 *
 * A shared dog is stored as what was done to each point of its skin, and is
 * carved again whenever anybody looks at it. If the carving changes by so much as
 * one point, every dog that anybody has shared is spoiled. So this carves one of
 * each kind of ear, from numbers that never change, and stops the build if they
 * are any different. See CARVING in src/dog/carve.ts for what to do then.
 */
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";

const WANTED = {
  hang: "53b1aaba7fca301f",
  prick: "e2ee12369e2a475d",
  fold: "459f7ebd2e9554b8",
};

const DOG = {
  size: 1,
  leg: 0.33,
  long: 0.54,
  chest: [0.152, 0.176],
  waist: [0.138, 0.146],
  rump: 0.14,
  neck: 0.2,
  neckLean: 0.62,
  neckThick: 0.108,
  head: 1.05,
  skull: 1,
  cheeks: 1,
  muzzle: 0.14,
  snout: 0.051,
  jowl: 1,
  eye: 1,
  bone: 1,
  tail: {long: 0.42, thick: 0.042, from: 12, turn: 5},
};

const {outputFiles} = await build({
  entryPoints: [fileURLToPath(new URL("src/dog/carve.ts", import.meta.url))],
  bundle: true,
  write: false,
  format: "esm",
  logLevel: "error",
});
const {carve} = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`
);

for (const [kind, wanted] of Object.entries(WANTED)) {
  const ears = {kind, long: 0.105, wide: 0.062, lean: 0.2};
  const {pos, index} = carve({...DOG, ears});
  // The places are rounded: a hair's breadth is nothing, but a point more or
  // less, or in another order, is everything.
  const got = crypto
    .createHash("sha256")
    .update(index)
    .update(Int32Array.from(pos, v => Math.round(v * 1e4)))
    .digest("hex")
    .slice(0, 16);
  if (got !== wanted) {
    console.error(
      `A dog with ${kind} ears is not carved as it was: ${got}, not ${wanted}.\n` +
        "Every shared dog would be spoiled. See CARVING in src/dog/carve.ts.",
    );
    process.exitCode = 1;
  }
}
