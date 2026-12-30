import {SAINT_ELTINS} from "../config";
import {rng} from "../render/builder";
import {ringDistance} from "./ring";
import {standing} from "./standing";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";

// Where St Eltin's Cemetery is and what grows in it, for the hedges and the
// woods, which are planted long before it is built: see saintEltins.ts.

const E = SAINT_ELTINS;
const YARD = E.yard.flat();
const FRONT = E.front.flat();

/** Whether a spot is inside its hedges, or in them, where only its own trees grow. */
export function inSaintEltins(x: number, z: number): boolean {
  return ringDistance(YARD, x, z) < 4.5;
}

/** Whether a spot is on its side of the road. */
export function bySaintEltins(x: number, z: number): boolean {
  return ringDistance(FRONT, x, z) === 0;
}

/** Where each of the cypresses along the bottom stands. */
export function cypresses(): Array<readonly [number, number]> {
  const {from, to, every} = E.cypresses;
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const many = Math.round(Math.hypot(dx, dz) / every);
  const random = rng(1889);
  return Array.from({length: many + 1}, (_, k) => {
    const t = (k + (random() - 0.5) * 0.4) / many;
    return [
      from[0] + dx * t,
      from[1] + dz * t + (random() - 0.5) * 0.4,
    ] as const;
  });
}

export function saintEltinsTrees(streets: Streets): Array<Plant> {
  const {trunk, crown, leaves} = E.cypresses;
  const random = rng(537);
  return [
    ...standing(E.trees, streets),
    // Only the tops of them: the trunks are drawn with the graves.
    ...cypresses().map(([x, z]) => ({
      x,
      y: streets.top(x, z) + trunk - 0.35 + random() * 0.3,
      z,
      size: crown * (0.9 + random() * 0.25),
      shape: BUSH,
      tint: leaves,
    })),
  ];
}
