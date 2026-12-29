import {PACE} from "../config";

// Building the town is tens of seconds of solid work for a cheap phone. Done
// in one go the page does nothing else for all of it: nothing moves, nothing
// can be pressed, and Android offers to close it. So whatever is long stops
// now and then, for the screen to be drawn.

let last = 0;

/** Call in the middle of anything long: between one house and the next. It
 *  does nothing at all until enough time has gone by. */
export function breathe(): Promise<void> | undefined {
  // There is no screen to draw where the town is baked: see src/bake.ts.
  if (typeof document === "undefined") {
    return undefined;
  }
  return performance.now() - last < PACE.slice ? undefined : drawn();
}

/** Settles once the screen has had the chance to be drawn. */
export async function drawn(): Promise<void> {
  await new Promise<void>(done => {
    // The timer inside is what lets the drawing happen, as the frame itself is
    // asked for before it. The other is for a page that is put away, which is
    // given no frames.
    const late = setTimeout(done, PACE.noFrame);
    requestAnimationFrame(() => {
      clearTimeout(late);
      setTimeout(done);
    });
  });
  last = performance.now();
}
