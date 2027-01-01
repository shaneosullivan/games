import {PACE} from "../config";
import type {Whereabouts} from "./placeLink";

// What can wait until the town is there: the karts, the horses, the cats. The
// end of loading is when there is the most in memory, and these used to come
// all at once in the middle of it. Now they come after it, one at a time.
//
// All but those that a link puts somebody right beside. They would be seen to
// turn up out of nowhere, so they come before the first picture is drawn; but
// still one at a time.

let last: Promise<unknown> = Promise.resolve();
let first: Promise<unknown> = Promise.resolve();
let start: Whereabouts | null = null;

/** Nothing that is asked for from here on is begun until what this gives back
 *  is called, but for what is near where they start, if that is known. Without
 *  it, as indoors, they are begun at once. */
export function holdBack(from: Whereabouts | null): () => void {
  start = from;
  let go = (): void => {};
  const wait = new Promise<void>(done => (go = done));
  last = last.then(() => wait);
  return go;
}

/** Whether they start near enough to a spot to see what is there. */
export function startsNear(x: number, z: number): boolean {
  if (!start) {
    return false;
  }
  const up = start.flies ? (start.y ?? 0) : 0;
  return Math.hypot(start.x - x, start.z - z, up) < PACE.near;
}

/** Does this when everything asked for before it is done, or has failed, with a
 *  moment in between for a picture to be drawn. `near` is for what they start
 *  beside, which waits only for the others like it. */
export function inTurn<T>(job: () => Promise<T>, near = false): Promise<T> {
  const before = near ? first : last;
  const mine = before.then(job);
  // One that is stuck is not to keep the rest from coming.
  const late = before.then(
    () => new Promise(done => setTimeout(done, PACE.longest)),
  );
  const done = Promise.race([mine.catch(() => {}), late]);
  if (near) {
    first = done;
  } else {
    last = done.then(() => new Promise(next => setTimeout(next, PACE.between)));
  }
  return mine;
}

/** When all that is near where they start is here. Not for ever. */
export function nearOnesHere(): Promise<unknown> {
  return Promise.race([
    first,
    new Promise(done => setTimeout(done, PACE.nearLongest)),
  ]);
}
