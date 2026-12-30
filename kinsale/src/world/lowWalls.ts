import {HOP} from "../config";

// Garden walls, fences, railings and hedges: whatever stands up out of the
// ground and could be jumped. They are built in thirty places, and a list kept
// by hand would always be missing some, so they are found in the shapes
// themselves as those are sent off to be drawn, as roofs are in solids.ts.
//
// They stop nobody. Whoever runs at one goes over it, and whoever comes down on
// top of one can walk along it: see core/flyCamera.ts.

/** Metres across each of the squares they are filed in. */
const BIN = 4;
/** Numbers kept for each: both its ends, and the height of its top. */
const EACH = 5;
/** Lists the squares are shared out among. Two that share one only mean a few
 *  more walls to look at, and there are far too many squares, for a tablet,
 *  for each to have a list of its own. A power of two. */
const LISTS = 1 << 18;

/** The first wall in the way: what share of the way there it is, and the
 *  height of its top. */
export interface InTheWay {
  share: number;
  top: number;
  /** Which way the wall runs. */
  x?: number;
  z?: number;
}

class LowWalls {
  /** The height of the ground, as soon as that is known. Nothing is a low
   *  wall until then. */
  ground: ((x: number, z: number) => number) | null = null;
  /** Places where nothing is one, however low it is: a building that is gone
   *  into, whose walls are only walls. */
  readonly indoors: Array<(x: number, z: number) => boolean> = [];
  /** The last thing put in each list, and for each thing in one: which wall
   *  it is, and what was put in before it. Counted from 1; 0 is the end. */
  private readonly lists = new Int32Array(LISTS);
  private links = new Int32Array(2 * 8192);
  private linked = 1;
  private all = new Float32Array(EACH * 4096);
  private used = 0;

  get count(): number {
    return this.used / EACH;
  }

  private key(i: number, j: number): number {
    return (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & (LISTS - 1);
  }

  /** Takes note of the walls in a mesh, before it is forgotten. */
  find(at: Float32Array, normals: Int8Array, index: Uint32Array): void {
    const {ground} = this;
    if (!ground) {
      return;
    }
    for (let t = 0; t < index.length; t += 3) {
      // Only what is upright: 127 is straight up.
      const up = normals[index[t] * 4 + 1];
      if (up > 40 || up < -40) {
        continue;
      }
      // The two corners furthest apart, seen from above, are the ends of it.
      let a = 0;
      let b = 0;
      let most = 0;
      for (let k = 0; k < 3; k++) {
        const p = index[t + k] * 3;
        const q = index[t + ((k + 1) % 3)] * 3;
        const dx = at[p] - at[q];
        const dz = at[p + 2] - at[q + 2];
        const long = dx * dx + dz * dz;
        if (long > most) {
          most = long;
          a = p;
          b = q;
        }
      }
      if (most < HOP.short * HOP.short) {
        continue;
      }
      const y0 = at[index[t] * 3 + 1];
      const y1 = at[index[t + 1] * 3 + 1];
      const y2 = at[index[t + 2] * 3 + 1];
      const top = Math.max(y0, y1, y2);
      const mx = (at[a] + at[b]) / 2;
      const mz = (at[a + 2] + at[b + 2]) / 2;
      const lie = ground(mx, mz);
      if (
        top < lie + HOP.least ||
        top > lie + HOP.most ||
        Math.min(y0, y1, y2) > lie + HOP.under
      ) {
        continue;
      }
      if (this.indoors.some(is => is(mx, mz))) {
        continue;
      }
      this.add(at[a], at[a + 2], at[b], at[b + 2], top);
    }
  }

  /** Takes note of one by itself, that `find` would not know for one. */
  add(ax: number, az: number, bx: number, bz: number, top: number): void {
    const {all, used} = this;
    // A flat face is two triangles, one after the other, with the same ends.
    const k = used - EACH;
    const near = (p: number, x: number, z: number): boolean =>
      Math.abs(all[p] - x) + Math.abs(all[p + 1] - z) < 0.02;
    if (
      k >= 0 &&
      ((near(k, ax, az) && near(k + 2, bx, bz)) ||
        (near(k, bx, bz) && near(k + 2, ax, az)))
    ) {
      all[k + 4] = Math.max(all[k + 4], top);
      return;
    }
    if (used + EACH > all.length) {
      this.all = new Float32Array(all.length * 2);
      this.all.set(all);
    }
    this.all.set([ax, az, bx, bz, top], used);
    this.used += EACH;
    const i1 = Math.floor(Math.max(ax, bx) / BIN);
    const j1 = Math.floor(Math.max(az, bz) / BIN);
    for (let i = Math.floor(Math.min(ax, bx) / BIN); i <= i1; i++) {
      for (let j = Math.floor(Math.min(az, bz) / BIN); j <= j1; j++) {
        const key = this.key(i, j);
        const n = this.linked++;
        if (2 * n + 2 > this.links.length) {
          const {links} = this;
          this.links = new Int32Array(links.length * 2);
          this.links.set(links);
        }
        this.links[2 * n] = used;
        this.links[2 * n + 1] = this.lists[key];
        this.lists[key] = n;
      }
    }
  }

  /** The highest top that is within `reach` of a spot and no higher than
   *  `most`, to stand on; -Infinity if there is none. */
  topAt(x: number, z: number, most: number, reach: number): number {
    const {all, links} = this;
    let best = -Infinity;
    const i1 = Math.floor((x + reach) / BIN);
    const j1 = Math.floor((z + reach) / BIN);
    for (let i = Math.floor((x - reach) / BIN); i <= i1; i++) {
      for (let j = Math.floor((z - reach) / BIN); j <= j1; j++) {
        let n = this.lists[this.key(i, j)];
        for (; n > 0; n = links[2 * n + 1]) {
          const k = links[2 * n];
          const top = all[k + 4];
          if (top <= best || top > most) {
            continue;
          }
          const ex = all[k + 2] - all[k];
          const ez = all[k + 3] - all[k + 1];
          const px = x - all[k];
          const pz = z - all[k + 1];
          const along = (px * ex + pz * ez) / (ex * ex + ez * ez);
          const t = Math.min(1, Math.max(0, along));
          if (Math.hypot(px - ex * t, pz - ez * t) < reach) {
            best = top;
          }
        }
      }
    }
    return best;
  }

  /** The first one crossed between two places whose top is over `above`, put
   *  in `out`. False if there is none. The two are to be close together. */
  crossed(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    above: number,
    out: InTheWay,
  ): boolean {
    const {all, links} = this;
    const dx = bx - ax;
    const dz = bz - az;
    out.share = Infinity;
    const i1 = Math.floor(Math.max(ax, bx) / BIN);
    const j1 = Math.floor(Math.max(az, bz) / BIN);
    for (let i = Math.floor(Math.min(ax, bx) / BIN); i <= i1; i++) {
      for (let j = Math.floor(Math.min(az, bz) / BIN); j <= j1; j++) {
        let n = this.lists[this.key(i, j)];
        for (; n > 0; n = links[2 * n + 1]) {
          const k = links[2 * n];
          if (all[k + 4] <= above) {
            continue;
          }
          const ex = all[k + 2] - all[k];
          const ez = all[k + 3] - all[k + 1];
          const area = dx * ez - dz * ex;
          if (area === 0) {
            continue;
          }
          const px = all[k] - ax;
          const pz = all[k + 1] - az;
          const share = (px * ez - pz * ex) / area;
          const along = (px * dz - pz * dx) / area;
          if (share < 0 || share > 1 || along < 0 || along > 1) {
            continue;
          }
          if (share < out.share - 1e-6) {
            out.share = share;
            out.top = all[k + 4];
            out.x = ex;
            out.z = ez;
          } else if (share < out.share + 1e-6) {
            out.top = Math.max(out.top, all[k + 4]);
          }
        }
      }
    }
    return out.share < Infinity;
  }
}

/** The ones in Kinsale. */
export const lowWalls = new LowWalls();
