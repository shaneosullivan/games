import {FARM_LANE} from "../config";
import type {Streets} from "./streets";
import type {Plant} from "./trees";

/** The trees along Farm Lane that are nobody's hedge. What is built there is
 *  in farmLane.ts, which the bake has no use for. */
export function farmLanePlants(streets: Streets): Array<Plant> {
  return FARM_LANE.trees.map(([x, z, size, shape, tint]) => ({
    x,
    y: streets.top(x, z) - 0.15,
    z,
    size,
    shape,
    tint: tint || undefined,
  }));
}
