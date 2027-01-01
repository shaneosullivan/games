import {letGo} from "../core/letGo";

// What stands up out of the ground and is no building: the trunks of trees,
// lamp posts, the poles of signs, and bushes. Nobody is stopped by one, as a
// child steering with a thumb would only be caught on them; but whoever is
// running somewhere by themselves goes round. See core/route.ts.

export interface Stem {
  x: number;
  z: number;
  /** Metres from its middle to its edge. */
  thick: number;
  /** The height of the top, for whoever climbs it, and how far from the middle
   *  of that they can stand. -Infinity for what is not climbed. */
  top: number;
  perch: number;
}

/** Metres across each of the squares they are filed in. */
const BIN = 4;

/** Numbers kept for each: x, z, thick, top and perch, as in `Stem`. */
const EACH = 5;

/** There are a quarter of a million bushes, and an object for each with a list
 *  for every square took 30 MB. So they are numbers in one long list. */
class Stems {
  /** The last one put in each list of squares, and for each one, which was put
   *  in before it. Counted from 1; 0 is the end. Two squares that share a list
   *  only mean a few more to look at. */
  private readonly lists: Int32Array;
  private links = new Int32Array(1024);
  private all = new Float32Array(EACH * 1024);
  private count = 0;

  /** `lists` is how many the squares are shared among: a power of two. */
  constructor(lists: number) {
    this.lists = new Int32Array(lists);
  }

  private list(i: number, j: number): number {
    return (
      (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) &
      (this.lists.length - 1)
    );
  }

  /** Makes room for so many more, and no more than that: growing bit by bit
   *  leaves some over at the end. */
  expect(more: number): void {
    const room = this.count + more;
    if (room <= this.links.length) {
      return;
    }
    const links = new Int32Array(room);
    links.set(this.links);
    letGo(this.links);
    this.links = links;
    const all = new Float32Array(room * EACH);
    all.set(this.all);
    letGo(this.all);
    this.all = all;
  }

  add(
    x: number,
    z: number,
    thick: number,
    top = -Infinity,
    perch = 0.35,
  ): void {
    if (this.count === this.links.length) {
      this.expect(this.count >> 1);
    }
    const n = this.count++;
    const {all} = this;
    const at = n * EACH;
    all[at] = x;
    all[at + 1] = z;
    all[at + 2] = thick;
    all[at + 3] = top;
    all[at + 4] = perch;
    const list = this.list(Math.floor(x / BIN), Math.floor(z / BIN));
    this.links[n] = this.lists[list];
    this.lists[list] = n + 1;
  }

  private stem(at: number): Stem {
    const [x, z, thick, top, perch] = this.all.subarray(at, at + EACH);
    return {x, z, thick, top, perch};
  }

  /** The nearest in front of somebody at a spot: within so far of them, and no
   *  further than `aim` to one side of where they are headed. */
  ahead(
    x: number,
    z: number,
    dx: number,
    dz: number,
    reach: number,
    aim: number,
  ): Stem | null {
    const {all, links} = this;
    let best = -1;
    let least = Infinity;
    const i = Math.floor(x / BIN);
    const j = Math.floor(z / BIN);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        let n = this.lists[this.list(i + di, j + dj)];
        for (; n > 0; n = links[n - 1]) {
          const at = (n - 1) * EACH;
          const sx = all[at] - x;
          const sz = all[at + 1] - z;
          const on = sx * dx + sz * dz;
          const off = Math.abs(sx * dz - sz * dx);
          if (on > 0 && on < all[at + 2] + reach && off < aim && on < least) {
            least = on;
            best = at;
          }
        }
      }
    }
    return best < 0 ? null : this.stem(best);
  }

  /** The highest top to stand on at a spot that is no higher than `most`;
   *  -Infinity if there is none. */
  topAt(x: number, z: number, most: number): number {
    const {all, links} = this;
    let best = -Infinity;
    const i = Math.floor(x / BIN);
    const j = Math.floor(z / BIN);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        let n = this.lists[this.list(i + di, j + dj)];
        for (; n > 0; n = links[n - 1]) {
          const at = (n - 1) * EACH;
          const top = all[at + 3];
          const dx = all[at] - x;
          const dz = all[at + 1] - z;
          const perch = all[at + 4];
          if (top > best && top <= most && dx * dx + dz * dz < perch * perch) {
            best = top;
          }
        }
      }
    }
    return best;
  }

  /** Whether one is within so far of a spot. They are thinner than a square,
   *  so it can only be in this one or those round it. */
  near(x: number, z: number, clear: number): boolean {
    return this.touched(x, z, clear) >= 0;
  }

  /** The one that is. */
  touching(x: number, z: number, clear: number): Stem | null {
    const at = this.touched(x, z, clear);
    return at < 0 ? null : this.stem(at);
  }

  /** Where in `all` that is; -1 if there is none. Of several in a square, the
   *  first that was put there. */
  private touched(x: number, z: number, clear: number): number {
    const {all, links} = this;
    const i = Math.floor(x / BIN);
    const j = Math.floor(z / BIN);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        let first = -1;
        let n = this.lists[this.list(i + di, j + dj)];
        for (; n > 0; n = links[n - 1]) {
          const at = (n - 1) * EACH;
          const dx = all[at] - x;
          const dz = all[at + 1] - z;
          const far = all[at + 2] + clear;
          if (dx * dx + dz * dz < far * far) {
            first = at;
          }
        }
        if (first >= 0) {
          return first;
        }
      }
    }
    return -1;
  }
}

/** Trunks and posts, which are gone round. */
export const stems = new Stems(1 << 15);
/** Bushes, which are gone round if there is any way to. */
export const bushes = new Stems(1 << 17);
