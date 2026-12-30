import type {Streets} from "./streets";
import type {Plant} from "./trees";

/** Trees and bushes that are nobody's hedge, from a list in the config: x, z,
 *  size, shape and tint, where 0 is whatever tint it comes with. */
export function standing(
  trees: ReadonlyArray<readonly [number, number, number, number, number]>,
  streets: Streets,
): Array<Plant> {
  return trees.map(([x, z, size, shape, tint]) => ({
    x,
    y: streets.top(x, z) - 0.15,
    z,
    size,
    shape,
    tint: tint || undefined,
  }));
}
