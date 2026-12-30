import {REMEMBRANCE} from "../config";
import {rng} from "../render/builder";
import {ringDistance} from "./ring";
import {standing} from "./standing";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";

// Where the 9/11 Garden of Remembrance is and what grows in it, for the hedges
// and the woods, which are planted long before it is built: remembrance.ts.

const R = REMEMBRANCE;
const YARD = R.yard.flat();
const FRONT = R.front.flat();

/** Whether a spot is in the garden, where only its own trees grow. */
export function inRemembrance(x: number, z: number): boolean {
  return ringDistance(YARD, x, z) < 2.5;
}

/** Whether a spot is on its side of the road. */
export function byRemembrance(x: number, z: number): boolean {
  return ringDistance(FRONT, x, z) === 0;
}

interface Planted {
  x: number;
  z: number;
  size: number;
  shape: number;
  tint: number;
}

/** The trees that are for somebody: as many of them as there were people. */
export function planted(): Array<Planted> {
  const random = rng(911);
  const all = R.rows.flatMap(([x, from, to, every, shape, size, tint]) => {
    const row: Array<Planted> = [];
    for (let z = from; z <= to; z += every) {
      row.push({
        x: x + (random() - 0.5) * 0.4,
        z: z + (random() - 0.5) * 0.5,
        size: size * (0.82 + random() * 0.36),
        shape,
        tint,
      });
    }
    return row;
  });
  return all.slice(0, R.people);
}

export function remembranceTrees(streets: Streets): Array<Plant> {
  const random = rng(343);
  const put = (x: number, z: number): number => streets.top(x, z) - 0.1;
  const {borders, bed, colors} = R;
  const bush = (x: number, z: number, size: number, tint?: number): Plant => ({
    x,
    y: put(x, z),
    z,
    size,
    shape: BUSH,
    tint,
  });
  return [
    ...planted().map(({x, z, size, shape, tint}) => ({
      x,
      y: put(x, z),
      z,
      size,
      shape,
      tint: tint || undefined,
    })),
    ...standing(R.others, streets),
    ...R.hedges.flatMap(([x0, z0, x1, z1, many, size]) =>
      Array.from({length: many}, (_, k) => {
        const t = (k + random()) / many;
        return bush(
          x0 + (x1 - x0) * t,
          z0 + (z1 - z0) * t,
          size * (0.8 + random() * 0.4),
        );
      }),
    ),
    // Silver ragwort between the seats.
    ...borders.flatMap(([x0, z0, x1, z1]) =>
      [0.06, 0.3, 0.52, 0.74, 0.96].map(t =>
        bush(
          x0 + (x1 - x0) * t,
          z0 + (z1 - z0) * t,
          0.15 + random() * 0.06,
          colors.silver,
        ),
      ),
    ),
    bush(
      (bed[0] + bed[2]) / 2 - 0.3,
      (bed[1] + bed[3]) / 2 + 0.6,
      0.24,
      colors.purple,
    ),
  ];
}
