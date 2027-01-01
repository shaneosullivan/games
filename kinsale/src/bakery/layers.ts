import * as THREE from "three";
import {BAKERY} from "../config";

// A pizza, which is whatever shape it was poured: how much dough there is at each
// place, and how much sauce on top of that, and how much cheese on top of that.
// Each is a skin over the last, cut off where there is none of it.

const P = BAKERY.pizza;
const N = 84;
const SIDE = N + 1;
const CELL = (2 * P.reach) / N;
/** Less than this is none, metres. */
const LEAST = {dough: 0.0016, sauce: 0.00035, cheese: 0.0009} as const;
type Layer = keyof typeof LEAST;

const from = new THREE.Color();
const to = new THREE.Color();
const GOLD = new THREE.Color(0xb5682a);

/** Blotches, so that what is baked is not all the one colour. */
function blotches(strong: number): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const grids = [8, 16, 32].map(n => ({
    n,
    v: Float32Array.from({length: n * n}, () => Math.random()),
  }));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let sum = 0;
      for (const {n, v} of grids) {
        const [x, y] = [(i / size) * n, (j / size) * n];
        const [a, b] = [Math.floor(x), Math.floor(y)];
        const s = THREE.MathUtils.smootherstep(x - a, 0, 1);
        const t = THREE.MathUtils.smootherstep(y - b, 0, 1);
        const at = (p: number, q: number): number => v[(q % n) * n + (p % n)];
        sum +=
          ((at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) +
            (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t) /
          n;
      }
      const dark = strong * Math.max(0, sum / 0.21875 - 0.5) * 2;
      const k = (j * size + i) * 4;
      data[k] = 255 * (1 - dark * 0.42);
      data[k + 1] = 255 * (1 - dark * 0.68);
      data[k + 2] = 255 * (1 - dark * 0.85);
      data[k + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

export class Layers {
  readonly group = new THREE.Group();
  /** How much of it all there is, cubic metres. */
  poured = 0;
  private readonly dough = new Float32Array(SIDE * SIDE);
  private readonly sauce = new Float32Array(SIDE * SIDE);
  private readonly cheese = new Float32Array(SIDE * SIDE);
  private readonly next = new Float32Array(SIDE * SIDE);
  /** How high the top of each is, now that it has risen. */
  private readonly tops = {
    dough: new Float32Array(SIDE * SIDE),
    sauce: new Float32Array(SIDE * SIDE),
    cheese: new Float32Array(SIDE * SIDE),
  };
  /** How much of a crust there is to be at each place, from 0 to 1, and how near
   *  the edge that is: 1 from there in to the top of it. */
  private readonly crust = new Float32Array(SIDE * SIDE);
  private readonly outer = new Float32Array(SIDE * SIDE);
  private readonly far = new Float32Array(SIDE * SIDE);
  private readonly blurred = new Float32Array(SIDE * SIDE);
  private readonly inside = new Uint8Array(SIDE * SIDE);
  private readonly meshes = {} as Record<Layer, THREE.Mesh>;
  private readonly blotchy: Array<THREE.MeshPhysicalMaterial> = [];
  private readonly plain: THREE.DataTexture;
  private readonly baked: THREE.DataTexture;
  private stale = true;
  private shown = -1;

  constructor() {
    this.plain = blotches(0);
    this.baked = blotches(0.6);
    const index: Array<number> = [];
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * SIDE + i;
        index.push(a, a + SIDE, a + 1, a + 1, a + SIDE, a + SIDE + 1);
      }
    }
    for (let k = 0; k < SIDE * SIDE; k++) {
      const [x, z] = this.at(k);
      this.inside[k] = Math.hypot(x, z) < P.reach - CELL * 2 ? 1 : 0;
    }
    for (const layer of ["dough", "sauce", "cheese"] as const) {
      const shape = new THREE.BufferGeometry();
      const at = new Float32Array(SIDE * SIDE * 3);
      const uv = new Float32Array(SIDE * SIDE * 2);
      for (let k = 0; k < SIDE * SIDE; k++) {
        const [x, z] = this.at(k);
        at.set([x, 0, z], k * 3);
        uv.set([x / P.reach, z / P.reach], k * 2);
      }
      shape.setAttribute("position", new THREE.BufferAttribute(at, 3));
      shape.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      shape.setAttribute(
        "normal",
        new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3),
      );
      // The fourth is how much of it there is, and it is cut off at half.
      shape.setAttribute(
        "color",
        new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 4), 4),
      );
      shape.setIndex(index);
      const material = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        alphaTest: 0.5,
        map: this.plain,
        roughness: {dough: 0.7, sauce: 0.3, cheese: 0.42}[layer],
        clearcoat: {dough: 0, sauce: 0.35, cheese: 0.25}[layer],
      });
      if (layer !== "sauce") {
        this.blotchy.push(material);
      }
      const mesh = new THREE.Mesh(shape, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.meshes[layer] = mesh;
      this.group.add(mesh);
    }
  }

  private at(k: number): [number, number] {
    return [(k % SIDE) * CELL - P.reach, Math.floor(k / SIDE) * CELL - P.reach];
  }

  private cell(x: number, z: number): number {
    const i = Math.round((x + P.reach) / CELL);
    const j = Math.round((z + P.reach) / CELL);
    return i < 0 || j < 0 || i > N || j > N ? -1 : j * SIDE + i;
  }

  /** How high the top of it is there, or nothing where there is no dough. */
  highAt(x: number, z: number): number | null {
    const k = this.cell(x, z);
    return k < 0 || this.dough[k] < LEAST.dough ? null : this.tops.cheese[k];
  }

  private each(
    x: number,
    z: number,
    r: number,
    does: (k: number, off: number) => void,
  ): void {
    const wide = Math.ceil(r / CELL);
    const i0 = Math.round((x + P.reach) / CELL);
    const j0 = Math.round((z + P.reach) / CELL);
    for (let j = Math.max(0, j0 - wide); j <= Math.min(N, j0 + wide); j++) {
      for (let i = Math.max(0, i0 - wide); i <= Math.min(N, i0 + wide); i++) {
        const k = j * SIDE + i;
        const [px, pz] = this.at(k);
        const off = Math.hypot(px - x, pz - z) / r;
        if (off < 1 && this.inside[k]) {
          does(k, off);
        }
      }
    }
  }

  /** So many cubic metres more, in a round heap there. */
  private heap(
    layer: "dough" | "cheese",
    x: number,
    z: number,
    r: number,
    much: number,
  ): void {
    const all = this[layer];
    // The sum over the cells of (1 - r²)² is a third of how many there are.
    const top = (much * 3) / (Math.PI * r * r);
    this.each(x, z, r, (k, off) => {
      all[k] += top * (1 - off * off) ** 2;
    });
    this.stale = true;
  }

  pour(x: number, z: number, much: number): void {
    this.poured += much;
    this.heap("dough", x, z, 0.019, much);
  }

  /** A bit of cheese has come down there. */
  grate(x: number, z: number): void {
    if (this.highAt(x, z) !== null) {
      this.heap("cheese", x, z, 0.0085, P.strand);
    }
  }

  /** The back of the ladle, drawn along from one place to another, with so much
   *  on it. How much that leaves. */
  ladle(a: THREE.Vector3, b: THREE.Vector3, load: number): number {
    const went = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.min(30, Math.max(1, Math.ceil(went / (P.ladle / 2))));
    const {sauce, dough} = this;
    for (let s = 1; s <= steps; s++) {
      const x = a.x + ((b.x - a.x) * s) / steps;
      const z = a.z + ((b.z - a.z) * s) / steps;
      this.each(x, z, P.ladle, (k, off) => {
        if (dough[k] < LEAST.dough) {
          return;
        }
        // Round and round in it, as the back of a ladle leaves it.
        const want = P.sauce * (1 - off ** 4) * (1 + 0.25 * Math.cos(off * 9));
        const more = Math.min(want - sauce[k], load / CELL ** 2);
        if (more > 0) {
          sauce[k] += more;
          load -= more * CELL ** 2;
        }
      });
    }
    this.stale = true;
    return load;
  }

  /** Sauce and cheese both off again, down to the dough. Whether there was any. */
  wipe(x: number, z: number, r: number): boolean {
    let any = false;
    this.each(x, z, r, k => {
      any ||= this.sauce[k] > LEAST.sauce || this.cheese[k] > LEAST.cheese;
      this.sauce[k] = this.cheese[k] = 0;
    });
    this.stale ||= any;
    return any;
  }

  /** What share of it has any of that on. */
  cover(layer: "sauce" | "cheese"): number {
    let [all, some] = [0, 0];
    for (let k = 0; k < this.dough.length; k++) {
      if (this.dough[k] > LEAST.dough) {
        all++;
        some += this[layer][k] > LEAST[layer] ? 1 : 0;
      }
    }
    return all ? some / all : 0;
  }

  /** Runs out a little, until it is no deeper than it stands by itself. */
  private settle(
    layer: "dough" | "cheese",
    dt: number,
    fast: number,
    stands: number,
  ): void {
    const h = this[layer];
    const {next, inside} = this;
    next.set(h);
    const by = Math.min(0.2, (fast * dt) / CELL ** 2);
    let most = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * SIDE + i;
        for (const q of [k + 1, k + SIDE]) {
          const off = h[k] - h[q];
          if (off === 0 || !inside[k] || !inside[q]) {
            continue;
          }
          const deep = Math.max(h[k], h[q]) - stands;
          if (deep <= 0) {
            continue;
          }
          const much = off * by * Math.min(1, deep / 0.008);
          next[k] -= much;
          next[q] += much;
          most = Math.max(most, Math.abs(much));
        }
      }
    }
    if (most > 1e-7) {
      h.set(next);
      this.stale = true;
    }
  }

  step(dt: number, runs: {dough: boolean; cheese: number}): void {
    if (runs.dough) {
      this.settle("dough", dt, P.runs, P.stands);
    }
    if (runs.cheese > 0) {
      this.settle("cheese", dt, runs.cheese, 0.003);
    }
  }

  /** How far in from the edge of it each place is, and what that makes of it. */
  private round(): void {
    const {dough, far, crust, outer} = this;
    const diagonal = Math.SQRT2;
    for (let k = 0; k < far.length; k++) {
      far[k] = dough[k] < LEAST.dough ? 0 : 1e3;
    }
    // Once down it and once back up it, each from those that were done before.
    for (const way of [1, -1]) {
      for (let n = SIDE + 1; n < far.length - SIDE - 1; n++) {
        const k = way > 0 ? n : far.length - 1 - n;
        far[k] = Math.min(
          far[k],
          far[k - way] + 1,
          far[k - way * SIDE] + 1,
          far[k - way * (SIDE + 1)] + diagonal,
          far[k - way * (SIDE - 1)] + diagonal,
        );
      }
    }
    // Something very small is not to be all crust.
    const most = far.reduce((a, b) => Math.max(a, b), 0);
    const wide = Math.min(P.crust.wide / CELL, most * 0.5);
    for (let k = 0; k < far.length; k++) {
      const d = far[k] / Math.max(1, wide);
      crust[k] = far[k] && d < 1 ? Math.sin(Math.PI * d ** 0.75) ** 0.8 : 0;
      outer[k] = far[k] ? 1 - THREE.MathUtils.smoothstep(d, 0.6, 1.05) : 0;
    }
    this.smooth(crust, 1);
    this.smooth(outer, 1);
  }

  private smooth(a: Float32Array, times: number): void {
    const b = this.next;
    for (let n = 0; n < times; n++) {
      for (const by of [1, SIDE]) {
        b.set(a);
        for (let k = by; k < a.length - by; k++) {
          a[k] = (b[k - by] + 2 * b[k] + b[k + by]) / 4;
        }
      }
    }
  }

  /** Where it stops. It goes over by steps from all to none, and is smoothed out
   *  so that half way is a line and not a stair. */
  private edge(layer: Layer, rise: number): Float32Array {
    const {blurred: a, dough, outer} = this;
    const much = this[layer];
    const least = LEAST[layer];
    for (let k = 0; k < a.length; k++) {
      a[k] = dough[k] < LEAST.dough ? 0 : Math.min(1, much[k] / least / 1.5);
      if (layer !== "dough") {
        // The crust comes up through it, and it runs back off that.
        a[k] *= 1 - outer[k] * rise;
      }
    }
    this.smooth(a, layer === "dough" ? 2 : 1);
    return a;
  }

  /** As it is now, so far on in the oven: 1 is done. */
  show(done: number): void {
    if (!this.stale && done === this.shown) {
      return;
    }
    this.stale = false;
    this.shown = done;
    const {dough, sauce, cheese, tops, crust, outer} = this;
    const s = THREE.MathUtils.smoothstep;
    const rise = s(done, 0.1, 0.8);
    const brown = s(done, 0.5, 1.35);
    const burnt = s(done, 1.5, 2.3);
    this.round();
    for (const m of this.blotchy) {
      m.map = done > 0.55 ? this.baked : this.plain;
    }
    for (let k = 0; k < dough.length; k++) {
      const bare = 1 - Math.min(1, sauce[k] / 0.0012);
      tops.dough[k] =
        dough[k] * (1 + rise * (0.18 + 0.3 * bare)) +
        P.crust.tall * rise * crust[k];
      const left = 1 - outer[k] * rise;
      tops.sauce[k] = tops.dough[k] + sauce[k] * left;
      // Flatter once it has melted.
      tops.cheese[k] = tops.sauce[k] + cheese[k] * left * (1 - 0.35 * rise);
    }
    const shade = (
      layer: Layer,
      raw: number,
      cooked: number,
      black: number,
    ): void => {
      from.set(raw).lerp(to.set(cooked), brown).lerp(to.set(black), burnt);
      const g = this.meshes[layer].geometry;
      const at = g.getAttribute("position").array as Float32Array;
      const way = g.getAttribute("normal").array as Float32Array;
      const c = g.getAttribute("color").array as Float32Array;
      const h = tops[layer];
      const edge = this.edge(layer, rise);
      for (let k = 0; k < h.length; k++) {
        at[k * 3 + 1] = h[k];
        const i = k % SIDE;
        const x = (i > 0 ? h[k - 1] : 0) - (i < N ? h[k + 1] : 0);
        const z =
          (k >= SIDE ? h[k - SIDE] : 0) -
          (k + SIDE < h.length ? h[k + SIDE] : 0);
        const long = Math.hypot(x, z, CELL * 2);
        way[k * 3] = x / long;
        way[k * 3 + 1] = (CELL * 2) / long;
        way[k * 3 + 2] = z / long;
        // Darkest on the top of the crust, which was nearest to the heat.
        const gold = layer === "dough" ? 0.62 * brown * crust[k] : 0;
        c[k * 4] = from.r + (GOLD.r - from.r) * gold * (1 - burnt);
        c[k * 4 + 1] = from.g + (GOLD.g - from.g) * gold * (1 - burnt);
        c[k * 4 + 2] = from.b + (GOLD.b - from.b) * gold * (1 - burnt);
        c[k * 4 + 3] = edge[k];
      }
      for (const name of ["position", "normal", "color"]) {
        g.getAttribute(name).needsUpdate = true;
      }
    };
    shade("dough", 0xf3e4c4, 0xe3ad62, 0x2a1d14);
    shade("sauce", 0xa9200f, 0x8f1d0c, 0x2c120c);
    shade("cheese", 0xfdf0bd, 0xf9d476, 0x35251a);
  }

  dispose(): void {
    this.plain.dispose();
    this.baked.dispose();
  }
}
