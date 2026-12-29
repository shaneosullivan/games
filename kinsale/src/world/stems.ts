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

class Stems {
  private readonly bins = new Map<number, Array<Stem>>();

  private key(i: number, j: number): number {
    return (i + 16384) * 32768 + j + 16384;
  }

  add(
    x: number,
    z: number,
    thick: number,
    top = -Infinity,
    perch = 0.35,
  ): void {
    const stem = {x, z, thick, top, perch};
    const key = this.key(Math.floor(x / BIN), Math.floor(z / BIN));
    const bin = this.bins.get(key);
    if (bin) {
      bin.push(stem);
    } else {
      this.bins.set(key, [stem]);
    }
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
    let best: Stem | null = null;
    let least = Infinity;
    const i = Math.floor(x / BIN);
    const j = Math.floor(z / BIN);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const s of this.bins.get(this.key(i + di, j + dj)) ?? []) {
          const sx = s.x - x;
          const sz = s.z - z;
          const on = sx * dx + sz * dz;
          const off = Math.abs(sx * dz - sz * dx);
          if (on > 0 && on < s.thick + reach && off < aim && on < least) {
            least = on;
            best = s;
          }
        }
      }
    }
    return best;
  }

  /** The highest top to stand on at a spot that is no higher than `most`;
   *  -Infinity if there is none. */
  topAt(x: number, z: number, most: number): number {
    let best = -Infinity;
    const i = Math.floor(x / BIN);
    const j = Math.floor(z / BIN);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const s of this.bins.get(this.key(i + di, j + dj)) ?? []) {
          if (
            s.top > best &&
            s.top <= most &&
            Math.hypot(s.x - x, s.z - z) < s.perch
          ) {
            best = s.top;
          }
        }
      }
    }
    return best;
  }

  /** Whether one is within so far of a spot. They are thinner than a square,
   *  so it can only be in this one or those round it. */
  near(x: number, z: number, clear: number): boolean {
    return this.touching(x, z, clear) !== null;
  }

  /** The one that is. */
  touching(x: number, z: number, clear: number): Stem | null {
    const i = Math.floor(x / BIN);
    const j = Math.floor(z / BIN);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const s of this.bins.get(this.key(i + di, j + dj)) ?? []) {
          const dx = s.x - x;
          const dz = s.z - z;
          const far = s.thick + clear;
          if (dx * dx + dz * dz < far * far) {
            return s;
          }
        }
      }
    }
    return null;
  }
}

/** Trunks and posts, which are gone round. */
export const stems = new Stems();
/** Bushes, which are gone round if there is any way to. */
export const bushes = new Stems();
