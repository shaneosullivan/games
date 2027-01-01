import {HOP} from "../config";
import {letGo} from "../core/letGo";

// Garden walls, fences, railings and hedges: whatever stands up out of the
// ground and could be jumped. They are built in thirty places, and a list kept
// by hand would always be missing some, so they are found in the shapes
// themselves as those are sent off to be drawn, as roofs are in solids.ts.
//
// They stop nobody. Whoever runs at one goes over it, and whoever comes down on
// top of one can walk along it: see core/flyCamera.ts.
// All but the bars beside a flight of steps, which are in here too, marked as
// such, and are kept to in bars.ts.

/** Metres across each of the squares they are filed in. */
const BIN = 4;
/** Numbers kept for each: both its ends, the height of its top at the first, 1 if it
 *  is a bar beside some steps, and the height of its top at the other end. */
const EACH = 7;
/** How many more there is room for once the town is built: see `trim`. */
const SPARE = 512;
/** Lists the squares are shared out among. Two that share one only mean a few
 *  more walls to look at, and there are far too many squares, for a tablet,
 *  for each to have a list of its own. A power of two. */
const LISTS = 1 << 18;

/** How far up the face of a wall looks, of 127; and that of a bank. */
const UPRIGHT = 40;
const LEANING = 60;

/** The first wall in the way: what share of the way there it is, and the
 *  height of its top. */
export interface InTheWay {
  share: number;
  top: number;
  /** Which way the wall runs. */
  x?: number;
  z?: number;
  /** Whether it is one of the bars beside some steps. */
  bar?: boolean;
  /** Whether it is the side of a hedge or a bank, from `jumpable`. */
  hedge?: boolean;
}

class LowWalls {
  /** Where to put what leans back too far to be a wall and is still too steep
   *  to be driven up: the sides of the hedges along the roads. */
  constructor(private readonly leaning: LowWalls | null = null) {}

  /** The height of the ground, as soon as that is known. Nothing is a low
   *  wall until then. */
  ground: ((x: number, z: number) => number) | null = null;
  /** Places where nothing is one, however low it is: a building that is gone
   *  into, whose walls are only walls. */
  readonly indoors: Array<(x: number, z: number) => boolean> = [];
  /** Where whatever there is has been put away for now, and is not to be
   *  jumped or stood on: the racecourse, for anybody not on a horse. */
  away: ((x: number, z: number) => boolean) | null = null;
  /** Whether something drawn between two places is a bar beside some steps,
   *  and so is in here already. */
  known: ((ax: number, az: number, bx: number, bz: number) => boolean) | null =
    null;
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

  /** That is nearly all of them. The lists double each time they are full, which
   *  leaves megabytes over, so this keeps only as much as there is, and a
   *  little for whatever comes later. */
  trim(): void {
    const {all, links} = this;
    this.all = all.slice(0, this.used + EACH * SPARE);
    this.links = links.slice(0, 2 * (this.linked + SPARE));
    letGo(all, links);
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
      const into = up > UPRIGHT ? this.leaning : this;
      if (!into || up > LEANING || up < -UPRIGHT) {
        continue;
      }
      // The two corners furthest apart, seen from above, are the ends of it.
      let a = 0;
      let b = 0;
      let c = 0;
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
          c = index[t + ((k + 2) % 3)] * 3;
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
      // A kerb on a hill is as low as any other, though the top end of it is
      // well over the ground at the middle of it. So it is looked at again
      // where its third corner is.
      const share =
        ((at[c] - at[a]) * (at[b] - at[a]) +
          (at[c + 2] - at[a + 2]) * (at[b + 2] - at[a + 2])) /
        most;
      const edge = at[a + 1] + (at[b + 1] - at[a + 1]) * share;
      if (Math.max(edge, at[c + 1]) < ground(at[c], at[c + 2]) + HOP.least) {
        continue;
      }
      if (this.indoors.some(is => is(mx, mz))) {
        continue;
      }
      if (this.known?.(at[a], at[a + 2], at[b], at[b + 2])) {
        continue;
      }
      // Whichever end the third corner is over is as high as that.
      const [up0, up1] = [at[a + 1], at[b + 1]];
      const tall = at[c + 1];
      into.add(
        at[a],
        at[a + 2],
        at[b],
        at[b + 2],
        share < 0.5 ? Math.max(up0, tall) : up0,
        false,
        share < 0.5 ? up1 : Math.max(up1, tall),
      );
    }
  }

  /** Takes note of one by itself, that `find` would not know for one. */
  add(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    top: number,
    bar = false,
    other = top,
  ): void {
    const {all, used} = this;
    // A flat face is two triangles, one after the other, with the same ends.
    const k = used - EACH;
    const near = (p: number, x: number, z: number): boolean =>
      Math.abs(all[p] - x) + Math.abs(all[p + 1] - z) < 0.02;
    if (k >= 0) {
      const same = near(k, ax, az) && near(k + 2, bx, bz);
      if (same || (near(k, bx, bz) && near(k + 2, ax, az))) {
        all[k + 4] = Math.max(all[k + 4], same ? top : other);
        all[k + 6] = Math.max(all[k + 6], same ? other : top);
        return;
      }
    }
    if (used + EACH > all.length) {
      this.all = new Float32Array(all.length * 2);
      this.all.set(all);
      letGo(all);
    }
    this.all.set([ax, az, bx, bz, top, bar ? 1 : 0, other], used);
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
          letGo(links);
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
    if (this.away?.(x, z)) {
      return best;
    }
    const i1 = Math.floor((x + reach) / BIN);
    const j1 = Math.floor((z + reach) / BIN);
    for (let i = Math.floor((x - reach) / BIN); i <= i1; i++) {
      for (let j = Math.floor((z - reach) / BIN); j <= j1; j++) {
        let n = this.lists[this.key(i, j)];
        for (; n > 0; n = links[2 * n + 1]) {
          const k = links[2 * n];
          const [low, high] = [all[k + 4], all[k + 6]];
          // Nobody walks along the bars beside some steps.
          if (all[k + 5] > 0 || Math.max(low, high) <= best) {
            continue;
          }
          const ex = all[k + 2] - all[k];
          const ez = all[k + 3] - all[k + 1];
          const px = x - all[k];
          const pz = z - all[k + 1];
          const along = (px * ex + pz * ez) / (ex * ex + ez * ez);
          const t = Math.min(1, Math.max(0, along));
          const top = low + (high - low) * t;
          if (
            top > best &&
            top <= most &&
            Math.hypot(px - ex * t, pz - ez * t) < reach
          ) {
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
    if (this.away?.(ax, az)) {
      return false;
    }
    const i1 = Math.floor(Math.max(ax, bx) / BIN);
    const j1 = Math.floor(Math.max(az, bz) / BIN);
    for (let i = Math.floor(Math.min(ax, bx) / BIN); i <= i1; i++) {
      for (let j = Math.floor(Math.min(az, bz) / BIN); j <= j1; j++) {
        let n = this.lists[this.key(i, j)];
        for (; n > 0; n = links[2 * n + 1]) {
          const k = links[2 * n];
          if (all[k + 4] <= above && all[k + 6] <= above) {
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
          const top = all[k + 4] + (all[k + 6] - all[k + 4]) * along;
          if (top <= above) {
            continue;
          }
          if (share < out.share - 1e-6) {
            out.share = share;
            out.top = top;
            out.x = ex;
            out.z = ez;
            out.bar = all[k + 5] > 0;
          } else if (share < out.share + 1e-6) {
            out.top = Math.max(out.top, top);
          }
        }
      }
    }
    return out.share < Infinity;
  }
}

/** The banks and hedges in Kinsale that lean, which stop whatever has wheels.
 *  Anybody on foot goes through them, and a horse jumps them. */
export const banks = new LowWalls();
/** The walls. */
export const lowWalls = new LowWalls(banks);

/** How much higher than the top of a hedge a horse goes, at that pace, so as to
 *  be over the far side of it too. */
export function overHedge(pace: number): number {
  const {over, half, most} = HOP.hedge;
  const long = half / pace;
  return over + Math.min(most, (HOP.gravity * long * long) / 2);
}

const other: InTheWay = {share: 0, top: 0};
/** The first of either that is in the way, for a horse. */
export function jumpable(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  above: number,
  out: InTheWay,
): boolean {
  const wall = lowWalls.crossed(ax, az, bx, bz, above, out);
  out.hedge =
    banks.crossed(ax, az, bx, bz, above, other) &&
    (!wall || other.share < out.share);
  if (out.hedge) {
    out.share = other.share;
    out.top = other.top;
    out.bar = false;
  }
  return wall || out.hedge;
}
