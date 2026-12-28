import {BAND} from "../render/lit";
import {LAYER, TILE} from "../render/surfaces";

// How a face says what it is made of: see BAND and townMaterial() in
// render/lit.ts for the other end of this.

export {LAYER, TILE};

/** A spot on a picture that repeats: `u` and `v` in repeats, v under 60. */
export function tiled(layer: number, u: number, v: number): [number, number] {
  return [u, layer * BAND + 1 + v];
}

/** A spot on a picture shown once: (0,0) its top left, (1,1) bottom right.
 *  Kept a hair inside, or the far edge would blend with the near one. */
export function fit(layer: number, u: number, v: number): [number, number] {
  return [0.004 + u * 0.992, layer * BAND + 1.004 + v * 0.992];
}
