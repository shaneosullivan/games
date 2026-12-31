import {NEARBY} from "../config";
import type {MapData, Shapes} from "../world/mapData";

// Only part of the town, for looking at one spot again and again while it is
// being worked on: north, east, and how many metres round about to build.
//
//   #near=51.7021,-8.5213,150
//
// It is for a dev build alone. Everything that asks about it does so behind
// `import.meta.env.DEV`, so none of this is in the game that is published. The
// address is read in core/placeLink.ts.

export interface Near {
  x: number;
  z: number;
  /** Metres. */
  r: number;
}

/** Those of the places made one at a time, in main.ts, that take long enough to
 *  be worth not making: by the name of what makes each, the box that it is all
 *  in, west, north, east and south. The other sixty or so are a few hundredths
 *  of a second each at the most, and are always there. One that is not found
 *  here is made, so nothing goes wrong if it is called something else some day.
 *
 *  Not in config.ts, as so much more in there has the town baked again. */
const APART: Record<string, readonly [number, number, number, number]> = {
  buildLandmarks: [640, 620, 1780, 1200],
  buildSaintEltins: [1420, -390, 1620, -250],
  buildBackGardens: [-770, 230, -240, 710],
  buildSandycove: [-170, 3010, 600, 3550],
  buildRuined: [-350, 1720, -250, 1830],
  buildRemembrance: [-1800, 1760, -1700, 1870],
};

let near: Near | null = null;

/** From here on, everything outside of it is left out. */
export function keepNear(part: Near | null): void {
  near = part;
}

/** Whether a spot is outside the part being built. Never, if it all is. */
export const leftOut = (x: number, z: number): boolean =>
  near !== null && (x - near.x) ** 2 + (z - near.z) ** 2 > near.r ** 2;

/** Whether what a line of main.ts makes is all outside of it. It goes by the
 *  name in there, which a dev build leaves as it was written. */
export function allLeftOut(make: () => unknown): boolean {
  const box = APART[/build\w+/.exec(String(make))?.[0] ?? ""];
  if (!near || !box) {
    return false;
  }
  const [x0, z0, x1, z1] = box;
  return leftOut(
    Math.min(x1, Math.max(x0, near.x)),
    Math.min(z1, Math.max(z0, near.z)),
  );
}

/** Which of these do not come within a little of it. */
function farOnes(shapes: Shapes, {x, z, r}: Near): Array<number> {
  const {coords: c, starts, counts} = shapes;
  const far: Array<number> = [];
  for (let i = 0; i < shapes.count; i++) {
    let least = Infinity;
    for (let k = 0; k + 1 < counts[i]; k++) {
      const a = (starts[i] + k) * 2;
      const dx = c[a + 2] - c[a];
      const dz = c[a + 3] - c[a + 1];
      const t = ((x - c[a]) * dx + (z - c[a + 1]) * dz) / (dx * dx + dz * dz);
      const on = Math.min(1, Math.max(0, t || 0));
      least = Math.min(
        least,
        Math.hypot(c[a] + dx * on - x, c[a + 1] + dz * on - z),
      );
    }
    if (least > r + NEARBY.verge) {
      far.push(i);
    }
  }
  return far;
}

// Other things go by the place of a road or a house in its list, so those that
// are left out are still in there.

/** The roads, with the far ones said to be bridges: those have no street under
 *  them (world/streets.ts). */
export function roadsNear(roads: Shapes, part: Near): Shapes {
  const flags = roads.meta.flags.slice();
  for (const i of farOnes(roads, part)) {
    flags[i] |= 1;
  }
  return {...roads, meta: {...roads.meta, flags}};
}

/** Makes something with no walls to the far houses, which are then not built.
 *  Only for as long as that takes, and in the map itself: the ways to their
 *  doors are known by which map it is (`knowWays` in world/paths.ts). */
export async function withHousesNear<T>(
  map: MapData,
  part: Near,
  make: () => Promise<T>,
): Promise<T> {
  const whole = map.buildings;
  const counts = whole.counts.slice();
  for (const i of farOnes(whole, part)) {
    counts[i] = 0;
  }
  map.buildings = {...whole, counts};
  const made = await make();
  map.buildings = whole;
  return made;
}
