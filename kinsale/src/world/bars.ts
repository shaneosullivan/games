import {BARS} from "../config";
import {lowWalls} from "./lowWalls";

// The bars beside a flight of steps, and up the middle of a wide one.
//
// A garden wall stops nobody: whoever runs at one is over it before they have
// thought about it (see lowWalls.ts). On steps that was no good. The way up is
// narrow and never quite straight, so they were for ever hopping up on to the
// rail, along it and off the other side. So these are the other kind of thing.
// They run along one with a hand on it, and only the up button gets them over.

/** Metres across each of the squares they are filed in. */
const BIN = 4;
/** Long ones are kept in lengths of this at the most, as each has one height
 *  in the list of low walls. */
const PIECE = 0.6;

interface Spot {
  x: number;
  z: number;
}

interface Bar {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** What it stands on, at each end. */
  ay: number;
  by: number;
  tall: number;
  /** Half of how thick it is. */
  half: number;
  /** Whether to be shown round the end of it, and not only stopped. */
  round: boolean;
}

class Bars {
  private readonly bins = new Map<number, Array<Bar>>();
  private readonly near = {x: 0, z: 0, away: 0, t: 0};

  private key(i: number, j: number): number {
    return (i + 4096) * 8192 + j + 4096;
  }

  /** One from `a` to `b`, which are where it meets the ground. */
  add(
    a: Spot & {y: number},
    b: Spot & {y: number},
    tall: number,
    {half = 0, round = false} = {},
  ): void {
    const bar: Bar = {
      ax: a.x,
      az: a.z,
      ay: a.y,
      bx: b.x,
      bz: b.z,
      by: b.y,
      tall,
      half,
      round,
    };
    const i1 = Math.floor((Math.max(a.x, b.x) + 1) / BIN);
    const j1 = Math.floor((Math.max(a.z, b.z) + 1) / BIN);
    for (let i = Math.floor((Math.min(a.x, b.x) - 1) / BIN); i <= i1; i++) {
      for (let j = Math.floor((Math.min(a.z, b.z) - 1) / BIN); j <= j1; j++) {
        const key = this.key(i, j);
        const bin = this.bins.get(key);
        if (bin) {
          bin.push(bar);
        } else {
          this.bins.set(key, [bar]);
        }
      }
    }
    // For the kart, and the horses in a field, it is a low wall like another.
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / PIECE);
    for (let k = 0; k < n; k++) {
      const [s, t] = [k / n, (k + 1) / n];
      lowWalls.add(
        a.x + (b.x - a.x) * s,
        a.z + (b.z - a.z) * s,
        a.x + (b.x - a.x) * t,
        a.z + (b.z - a.z) * t,
        a.y + (b.y - a.y) * (b.y > a.y ? t : s) + tall,
        true,
      );
    }
  }

  private at(x: number, z: number): ReadonlyArray<Bar> {
    return (
      this.bins.get(this.key(Math.floor(x / BIN), Math.floor(z / BIN))) ?? []
    );
  }

  /** The nearest place on one, left in `near`. */
  private look(bar: Bar, x: number, z: number): void {
    const ex = bar.bx - bar.ax;
    const ez = bar.bz - bar.az;
    const t = Math.min(
      1,
      Math.max(
        0,
        ((x - bar.ax) * ex + (z - bar.az) * ez) / (ex * ex + ez * ez || 1),
      ),
    );
    const {near} = this;
    near.x = bar.ax + ex * t;
    near.z = bar.az + ez * t;
    near.t = t;
    const dx = x - near.x;
    const dz = z - near.z;
    near.away = Math.sqrt(dx * dx + dz * dz);
  }

  /** Whether it is in the way of feet at that height, where it was last
   *  looked at: not if they are over it, or well under it. */
  private stops(bar: Bar, feet: number): boolean {
    const foot = bar.ay + (bar.by - bar.ay) * this.near.t;
    return feet < foot + bar.tall - BARS.over && feet > foot - BARS.under;
  }

  /** Whether something drawn from one place to another is one of these. */
  drawn(ax: number, az: number, bx: number, bz: number): boolean {
    for (const bar of this.at((ax + bx) / 2, (az + bz) / 2)) {
      const most = bar.half + BARS.same;
      this.look(bar, ax, az);
      if (this.near.away < most) {
        this.look(bar, bx, bz);
        if (this.near.away < most) {
          return true;
        }
      }
    }
    return false;
  }

  /** Whether one is crossed on the way between two places close together, by
   *  feet at that height. */
  between(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    feet: number,
  ): boolean {
    for (const bar of this.at((ax + bx) / 2, (az + bz) / 2)) {
      const t = crossing(bar, ax, az, bx, bz);
      if (t >= 0) {
        this.near.t = t;
        if (this.stops(bar, feet)) {
          return true;
        }
      }
    }
    return false;
  }

  /** The same for two places that may be far apart, on foot from the one to
   *  the other. */
  crossed(a: Spot & {y: number}, b: Spot & {y: number}): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / PIECE) || 1;
    const at = (from: number, to: number, k: number): number =>
      from + ((to - from) * k) / n;
    for (let k = 0; k < n; k++) {
      if (
        this.between(
          at(a.x, b.x, k),
          at(a.z, b.z, k),
          at(a.x, b.x, k + 1),
          at(a.z, b.z, k + 1),
          at(a.y, b.y, k + 0.5),
        )
      ) {
        return true;
      }
    }
    return false;
  }

  /** Keeps somebody who has gone from one place to another on their own side
   *  of every one, and an arm's length off it. Moves `p`, and says if it did. */
  keep(from: Spot, p: Spot, feet: number): boolean {
    let moved = false;
    // Twice, for where two of them meet.
    for (let again = 0; again < 2; again++) {
      const mx = p.x - from.x;
      const mz = p.z - from.z;
      for (const bar of this.at(p.x, p.z)) {
        const room = BARS.room + bar.half;
        const across = crossing(bar, from.x, from.z, p.x, p.z);
        this.look(bar, p.x, p.z);
        const {near} = this;
        if (
          (across < 0 && near.away >= room - 1e-4) ||
          !this.stops(bar, feet)
        ) {
          continue;
        }
        let nx = p.x - near.x;
        let nz = p.z - near.z;
        const end = near.t === 0 || near.t === 1;
        if (across >= 0 || near.away < 1e-4) {
          // Out on the side that they came from, and not the nearer one.
          nx = -(bar.bz - bar.az);
          nz = bar.bx - bar.ax;
          if (nx * (from.x - bar.ax) + nz * (from.z - bar.az) < 0) {
            nx = -nx;
            nz = -nz;
          }
        }
        const long = Math.sqrt(nx * nx + nz * nz) || 1;
        nx /= long;
        nz /= long;
        p.x = near.x + nx * room;
        p.z = near.z + nz * room;
        moved = true;
        const lost = -(mx * nx + mz * nz);
        if (again === 0 && lost > 0 && (end || bar.round)) {
          // Round the end of it, with what is left of the step: nobody stands
          // there running at the end of a rail.
          let tx = -nz;
          let tz = nx;
          const side = end
            ? mx * tx + mz * tz
            : (near.t - 0.5) *
              (tx * (bar.bx - bar.ax) + tz * (bar.bz - bar.az));
          if (side < 0) {
            tx = -tx;
            tz = -tz;
          }
          p.x += tx * lost * BARS.slides;
          p.z += tz * lost * BARS.slides;
        }
      }
      if (!moved) {
        return false;
      }
    }
    return moved;
  }
}

/** What share of the way along a bar it is crossed at; -1 if it is not. */
function crossing(
  bar: Bar,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const ex = bar.bx - bar.ax;
  const ez = bar.bz - bar.az;
  const dx = bx - ax;
  const dz = bz - az;
  const area = dx * ez - dz * ex;
  if (area === 0) {
    return -1;
  }
  const px = bar.ax - ax;
  const pz = bar.az - az;
  const share = (px * ez - pz * ex) / area;
  const along = (px * dz - pz * dx) / area;
  return share < 0 || share > 1 || along < 0 || along > 1 ? -1 : along;
}

/** The ones in Kinsale. */
export const bars = new Bars();

lowWalls.known = (ax, az, bx, bz) => bars.drawn(ax, az, bx, bz);
