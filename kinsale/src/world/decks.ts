import type * as THREE from "three";

// What is walked on that is not the ground: the bridge, the piers, the slips
// and the pontoons, over the harbour bed; and whatever is laid over the land
// and stands clear of it, like the running track and the terraces of James
// Fort. Leave one out and people sink into it.

/** Metres across each of the squares they are filed in. */
const BIN = 16;

/** What one of them has on top. */
export type Made = "hard" | "grass" | "rock";

/** Heights at even posts, for what is too broken to be walked on as it is
 *  drawn. NaN is where there is none of it. */
export interface Patch {
  x0: number;
  z0: number;
  cell: number;
  width: number;
  depth: number;
  heights: Float32Array;
  made: Made;
}

export class Decks {
  /** Three corners after another, x y z. */
  private readonly at: Array<number> = [];
  private readonly bins = new Map<number, Array<number>>();
  /** What each of them is made of, if it is not just hard. */
  private readonly made = new Map<number, Made>();
  private readonly patches: Array<Patch> = [];
  /** What the one last found by `top` is made of. */
  private found: Made = "hard";

  tri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    made: Made = "hard",
  ): void {
    const k = this.at.length;
    if (made !== "hard") {
      this.made.set(k, made);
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
    made: Made = "hard",
  ): void {
    this.tri(a, b, c, made);
    this.tri(a, c, d, made);
  }

  patch(one: Patch): void {
    this.patches.push(one);
  }

  private key(i: number, j: number): number {
    return (i + 4096) * 8192 + j + 4096;
  }

  /** The highest one at a spot that is no higher than `most`; -Infinity if
   *  there is none. */
  top(x: number, z: number, most: number): number {
    const {at} = this;
    let best = -Infinity;
    this.found = "hard";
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
        this.found = this.made.get(k) ?? "hard";
      }
    }
    for (const patch of this.patches) {
      const y = over(patch, x, z);
      if (y <= most && y > best) {
        best = y;
        this.found = patch.made;
      }
    }
    return best;
  }

  /** What somebody with their feet at a height of `floor` has under them, if
   *  it is one of these; or null. */
  madeOf(x: number, z: number, floor: number): Made | null {
    if (this.top(x, z, floor + 0.05) < floor - 0.1) {
      return null;
    }
    return this.found;
  }
}

/** How high a patch is at a spot; NaN if it is not there. */
function over(p: Patch, x: number, z: number): number {
  const u = (x - p.x0) / p.cell;
  const v = (z - p.z0) / p.cell;
  if (!(u >= 0 && v >= 0 && u < p.width - 1 && v < p.depth - 1)) {
    return NaN;
  }
  const i = Math.floor(u);
  const j = Math.floor(v);
  const s = u - i;
  const t = v - j;
  const k = j * p.width + i;
  const h = p.heights;
  return (
    (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) +
    (h[k + p.width] * (1 - s) + h[k + p.width + 1] * s) * t
  );
}

/** The ones in Kinsale. Filled in by whatever builds each thing. */
export const decks = new Decks();
