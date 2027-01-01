import {PACE} from "../config";

// What can wait until the town is there: the karts, the horses, the cats. The
// end of loading is when there is the most in memory, and these used to come
// all at once in the middle of it. Now they come after it, one at a time.

let last: Promise<unknown> = Promise.resolve();

/** Nothing that is asked for from here on is begun until what this gives back
 *  is called. Without it, as indoors, they are begun at once. */
export function holdBack(): () => void {
  let go = (): void => {};
  const wait = new Promise<void>(done => (go = done));
  last = last.then(() => wait);
  return go;
}

/** Does this when everything asked for before it is done, or has failed, with a
 *  moment in between for a picture to be drawn. */
export function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const mine = last.then(job);
  // One that is stuck is not to keep the rest from coming.
  const late = last.then(
    () => new Promise(done => setTimeout(done, PACE.longest)),
  );
  last = Promise.race([mine.catch(() => {}), late]).then(
    () => new Promise(done => setTimeout(done, PACE.between)),
  );
  return mine;
}
