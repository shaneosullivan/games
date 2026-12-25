/**
 * What a small thumb meant, from what it did.
 *
 * A child pushing "straight on" is usually ten degrees out, and pushing
 * "a little" is anywhere in the first half of the stick. Taken literally, the
 * first walks a cat off a beam and the second wakes the human.
 */

import {THUMB} from "../config";

const QUARTER = Math.PI / 2;

/** How hard a push counts as. A wide band of walking, then quickly up to a
 *  run, which comes before the thumb gets to the edge of the ring. */
export function eased(push: number): number {
  if (push <= THUMB.walk) {
    return (push / THUMB.walk) * THUMB.walks;
  }
  const on = Math.min(1, (push - THUMB.walk) / (THUMB.run - THUMB.walk));
  return THUMB.walks + on * (1 - THUMB.walks);
}

/**
 * Nearly along the house, or nearly across it, is exactly that. The angles
 * between are spread out to fill the space, so there is no jump at the edge
 * of the straight part, and a true diagonal is still one.
 */
export function straightened(x: number, z: number): {x: number; z: number} {
  const size = Math.hypot(x, z);
  const angle = Math.atan2(x, z);
  const nearest = Math.round(angle / QUARTER) * QUARTER;
  const off = angle - nearest;
  const half = QUARTER / 2;
  const left = Math.max(0, Math.abs(off) - THUMB.straight);
  const way =
    nearest + Math.sign(off) * left * (half / (half - THUMB.straight));
  return {x: Math.sin(way) * size, z: Math.cos(way) * size};
}
