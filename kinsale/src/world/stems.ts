// What stands up out of the ground and is no building: the trunks of trees,
// lamp posts, the poles of signs, and bushes. Nobody is stopped by one, as a
// child steering with a thumb would only be caught on them; but whoever is
// running somewhere by themselves goes round. See core/route.ts.

interface Stem {
  x: number;
  z: number;
  /** Metres from its middle to its edge. */
  thick: number;
}

/** Metres across each of the squares they are filed in. */
const BIN = 4;

class Stems {
  private readonly bins = new Map<number, Array<Stem>>();

  private key(i: number, j: number): number {
    return (i + 16384) * 32768 + j + 16384;
  }

  add(x: number, z: number, thick: number): void {
    const key = this.key(Math.floor(x / BIN), Math.floor(z / BIN));
    const bin = this.bins.get(key);
    if (bin) {
      bin.push({x, z, thick});
    } else {
      this.bins.set(key, [{x, z, thick}]);
    }
  }

  /** Whether one is within so far of a spot. They are thinner than a square,
   *  so it can only be in this one or those round it. */
  near(x: number, z: number, clear: number): boolean {
    const i = Math.floor(x / BIN);
    const j = Math.floor(z / BIN);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const s of this.bins.get(this.key(i + di, j + dj)) ?? []) {
          const dx = s.x - x;
          const dz = s.z - z;
          const far = s.thick + clear;
          if (dx * dx + dz * dz < far * far) {
            return true;
          }
        }
      }
    }
    return false;
  }
}

/** Trunks and posts, which are gone round. */
export const stems = new Stems();
/** Bushes, which are gone round if there is any way to. */
export const bushes = new Stems();
