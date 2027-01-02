// What is there to be slid down, whether or not there is gravity: the stone
// sails on the Pier Road.

interface Spot {
  x: number;
  z: number;
}

class Slides {
  private readonly all: Array<{
    ring: ReadonlyArray<Spot>;
    top: Top;
    ramp: boolean;
    out: Out | null;
  }> = [];

  /** The outline of one, and how high it is at a spot; and whether it is gentle
   *  enough to be ridden up; and for what is soft, where they come out of it. */
  add(
    ring: ReadonlyArray<Spot>,
    top: Top,
    ramp = false,
    out: Out | null = null,
  ): void {
    this.all.push({ring, top, ramp, out});
  }

  /** Where they come out of the one that they are on, if they go right through
   *  it. */
  outOf(x: number, feet: number, z: number): Out | null {
    const on = this.all.find(
      ({ring, top}) => within(ring, x, z) && Math.abs(top(x, z) - feet) < 0.4,
    );
    return on?.out ?? null;
  }

  /** Whether somebody with their feet there is on one. */
  under(x: number, feet: number, z: number): boolean {
    return this.all.some(
      ({ring, top}) => within(ring, x, z) && Math.abs(top(x, z) - feet) < 0.4,
    );
  }

  /** How high a ramp is at a spot, if there is one and it is no higher than
   *  `most`; or else -Infinity. */
  ramp(x: number, z: number, most = Infinity): number {
    let high = -Infinity;
    for (const {ring, top, ramp} of this.all) {
      if (ramp && within(ring, x, z)) {
        const y = top(x, z);
        high = y <= most ? Math.max(high, y) : high;
      }
    }
    return high;
  }

  /** What is met going from one spot to another, at a height of `y`, if that is
   *  the side of a ramp and not its foot: how much of the way it is, and the
   *  way out from it. */
  side(
    from: Spot,
    to: Spot,
    y: number,
  ): {share: number; nx: number; nz: number} | null {
    for (const {ring, top, ramp} of this.all) {
      if (!ramp || within(ring, from.x, from.z) || !within(ring, to.x, to.z)) {
        continue;
      }
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = [ring[i], ring[j]];
        const ex = b.x - a.x;
        const ez = b.z - a.z;
        const area = dx * ez - dz * ex;
        const share = ((a.x - from.x) * ez - (a.z - from.z) * ex) / area;
        const along = ((a.x - from.x) * dz - (a.z - from.z) * dx) / area;
        if (!(share >= 0 && share <= 1 && along >= 0 && along <= 1)) {
          continue;
        }
        // Right on the edge may be in it or not.
        const in2 = share + 0.02;
        if (top(from.x + dx * in2, from.z + dz * in2) < y) {
          return null;
        }
        const size = Math.hypot(ex, ez) * Math.sign(area);
        return {share, nx: -ez / size, nz: ex / size};
      }
    }
    return null;
  }
}

function within(ring: ReadonlyArray<Spot>, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (
      a.z > z !== b.z > z &&
      x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

type Top = (x: number, z: number) => number;

/** Where the bottom of something is open, and the way that there is room to look
 *  along under it. */
export interface Out extends Spot {
  y: number;
  way: Spot;
}

export const slides = new Slides();

/** And what is soft, to be sunk into: the grain in the hopper. */
export const soft = new Slides();
