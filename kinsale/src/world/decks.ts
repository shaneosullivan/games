import type * as THREE from "three";

// What is walked on that is not the ground: the bridge, the piers, the slips
// and the pontoons, over the harbour bed; and whatever is laid over the land
// and stands clear of it, like the running track and the terraces of James
// Fort. Leave one out and people sink into it.

/** Metres across each of the squares they are filed in. */
const BIN = 16;

export class Decks {
  /** Three corners after another, x y z. */
  private readonly at: Array<number> = [];
  private readonly bins = new Map<number, Array<number>>();
  /** Which of them have grass on them. */
  private readonly green = new Set<number>();
  /** The one last found by `top`. */
  private found = -1;

  tri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    green = false,
  ): void {
    const k = this.at.length;
    if (green) {
      this.green.add(k);
    }
    this.at.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    const cell = (n: number): number => Math.floor(n / BIN);
    for (
      let i = cell(Math.min(a.x, b.x, c.x));
      i * BIN <= Math.max(a.x, b.x, c.x);
      i++
    ) {
      for (
        let j = cell(Math.min(a.z, b.z, c.z));
        j * BIN <= Math.max(a.z, b.z, c.z);
        j++
      ) {
        const key = this.key(i, j);
        const bin = this.bins.get(key);
        if (bin) {
          bin.push(k);
        } else {
          this.bins.set(key, [k]);
        }
      }
    }
  }

  quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    green = false,
  ): void {
    this.tri(a, b, c, green);
    this.tri(a, c, d, green);
  }

  private key(i: number, j: number): number {
    return (i + 4096) * 8192 + j + 4096;
  }

  /** The highest one at a spot that is no higher than `most`; -Infinity if
   *  there is none. */
  top(x: number, z: number, most: number): number {
    const {at} = this;
    let best = -Infinity;
    this.found = -1;
    const key = this.key(Math.floor(x / BIN), Math.floor(z / BIN));
    for (const k of this.bins.get(key) ?? []) {
      const ux = at[k + 3] - at[k];
      const uz = at[k + 5] - at[k + 2];
      const vx = at[k + 6] - at[k];
      const vz = at[k + 8] - at[k + 2];
      const area = ux * vz - uz * vx;
      if (area === 0) {
        continue;
      }
      const px = x - at[k];
      const pz = z - at[k + 2];
      const s = (px * vz - pz * vx) / area;
      const r = (ux * pz - uz * px) / area;
      if (s < 0 || r < 0 || s + r > 1) {
        continue;
      }
      const y =
        at[k + 1] + (at[k + 4] - at[k + 1]) * s + (at[k + 7] - at[k + 1]) * r;
      if (y <= most && y > best) {
        best = y;
        this.found = k;
      }
    }
    return best;
  }

  /** What somebody with their feet at a height of `floor` has under them, if
   *  it is one of these; or null. */
  madeOf(x: number, z: number, floor: number): "hard" | "grass" | null {
    if (this.top(x, z, floor + 0.05) < floor - 0.1) {
      return null;
    }
    return this.green.has(this.found) ? "grass" : "hard";
  }
}

/** The ones in Kinsale. Filled in by whatever builds each thing. */
export const decks = new Decks();
