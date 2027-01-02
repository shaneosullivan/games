import * as THREE from "three";

// What goes in a tin: how deep it is at each place in there. It is thick, so it
// lies in a heap where it came down and only slowly goes level, and once it is
// baked it has whatever shape it had got to, and more of it.

export interface TinShape {
  /** Half as wide and half as deep as it is, and how tall, metres. */
  wide: number;
  deep: number;
  tall: number;
  /** From 0, with corners, to 1, which is round. */
  round: number;
  /** Whether it cracks along the top of it, as a loaf does. */
  cracks?: boolean;
  /** How much runnier it is than a stiff one. */
  runs?: number;
  /** It is loose, and no higher than this at the sides, metres: from there in it
   *  lies in a heap. */
  brim?: number;
}

/** How quickly it goes level, square metres a second, where it is this deep. */
const LEVELS = 3.2e-4;
const DEEP = 0.02;
/** It goes in at an angle at the sides, so that it comes out again. */
const taper = (y: number): number => 0.93 + 0.07 * Math.min(1, y);
const ROWS = 6;

export class Dough {
  readonly geometry = new THREE.BufferGeometry();
  private readonly nu: number;
  private readonly nv: number;
  private readonly h: Float32Array;
  private readonly next: Float32Array;
  /** What each of the ones round the edge is, in order. */
  private readonly rim: Array<number> = [];
  private readonly area: number;
  private stale = true;
  private rose = 0;
  private cap = Infinity;
  private readonly lift: Float32Array;

  constructor(readonly shape: TinShape) {
    const {wide, deep, round} = shape;
    this.nu = 24;
    this.nv = Math.max(10, Math.round((24 * deep) / wide));
    const {nu, nv, rim} = this;
    const n = (nu + 1) * (nv + 1);
    this.h = new Float32Array(n);
    this.next = new Float32Array(n);
    this.lift = new Float32Array(n);
    this.area = 4 * wide * deep * (1 - round * (1 - Math.PI / 4));
    for (let i = 0; i < nu; i++) {
      rim.push(this.id(i, 0));
    }
    for (let j = 0; j < nv; j++) {
      rim.push(this.id(nu, j));
    }
    for (let i = nu; i > 0; i--) {
      rim.push(this.id(i, nv));
    }
    for (let j = nv; j > 0; j--) {
      rim.push(this.id(0, j));
    }
    const sides = (rim.length + 1) * ROWS;
    const at = new Float32Array((n + sides) * 3);
    const uv = new Float32Array((n + sides) * 2);
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        uv.set([i / nu, j / nv], this.id(i, j) * 2);
      }
    }
    for (let r = 0; r < ROWS; r++) {
      for (let k = 0; k <= rim.length; k++) {
        // Two and up is the side: 2 at the top of it and 3 at the bottom.
        uv.set(
          [k / rim.length, 2 + r / (ROWS - 1)],
          (n + r * (rim.length + 1) + k) * 2,
        );
      }
    }
    const index: Array<number> = [];
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const [a, b, c, d] = [
          this.id(i, j),
          this.id(i, j + 1),
          this.id(i + 1, j),
          this.id(i + 1, j + 1),
        ];
        index.push(a, b, c, b, d, c);
      }
    }
    for (let r = 0; r < ROWS - 1; r++) {
      for (let k = 0; k < rim.length; k++) {
        const a = n + r * (rim.length + 1) + k;
        const b = a + rim.length + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const {geometry} = this;
    geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    // It is never far from its tin, and what it is changes all the time.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), wide * 2.5);
    this.show(0);
  }

  private id(i: number, j: number): number {
    return j * (this.nu + 1) + i;
  }

  /** From -1 to 1 each way, to where that is. */
  private place(u: number, v: number): [number, number] {
    const {wide, deep, round} = this.shape;
    return [
      wide * u * (1 - round + round * Math.sqrt(1 - (v * v) / 2)),
      deep * v * (1 - round + round * Math.sqrt(1 - (u * u) / 2)),
    ];
  }

  /** ...and back, or nothing if it is not in there. */
  private inside(x: number, z: number): [number, number] | null {
    const {wide, deep, round} = this.shape;
    const [a, b] = [x / wide, z / deep];
    let [u, v] = [a, b];
    for (let k = 0; k < 7; k++) {
      const [p, q] = [Math.min(1, u * u), Math.min(1, v * v)];
      u = a / (1 - round + round * Math.sqrt(1 - q / 2));
      v = b / (1 - round + round * Math.sqrt(1 - p / 2));
    }
    return Math.abs(u) <= 1 && Math.abs(v) <= 1 ? [u, v] : null;
  }

  /** How high it is there, or nothing if that is not in it. */
  highAt(x: number, z: number): number | null {
    // It is narrower than the tin by as much as that goes in, and anything put
    // on the edge of where it is not would be in the air.
    const near = this.inside(x, z);
    const s = near && taper(this.at(near) / this.shape.tall);
    const at = s && this.inside(x / s, z / s);
    return at ? this.at(at) : null;
  }

  private at(at: readonly [number, number]): number {
    const i = Math.round(((at[0] + 1) / 2) * this.nu);
    const j = Math.round(((at[1] + 1) / 2) * this.nv);
    return this.lift[this.id(i, j)];
  }

  /** The same again as that one. */
  copy(from: Dough): void {
    this.h.set(from.h);
    // As high as that has risen, too, or it would have no height until it is drawn.
    this.lift.set(from.lift);
    this.stale = true;
  }

  /** Its top is cut off level, so high. */
  level(high: number): void {
    this.stale ||= high !== this.cap;
    this.cap = high;
  }

  /** How high it is at the edge, as it is now. */
  get edge(): number {
    return this.rim.reduce((sum, k) => sum + this.lift[k], 0) / this.rim.length;
  }

  /** How much of the tin it fills. */
  get full(): number {
    return this.mean / this.shape.tall;
  }

  private get mean(): number {
    return this.h.reduce((a, b) => a + b, 0) / this.h.length;
  }

  /** From 0 to 1, how near it is to being as deep all over. */
  get even(): number {
    const {mean} = this;
    const off = this.h.reduce((a, b) => a + Math.abs(b - mean), 0);
    return Math.max(0, 1 - off / this.h.length / Math.max(1e-5, mean));
  }

  /** What share of it is at least so deep. */
  over(least: number): number {
    return this.h.filter(y => y >= least).length / this.h.length;
  }

  /** So many cubic metres more of it, there. Whether that was in the tin. */
  add(x: number, z: number, much: number): boolean {
    if (!this.inside(x, z)) {
      return false;
    }
    const {h, nu, nv, next} = this;
    const size = 0.0135;
    let all = 0;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const [px, pz] = this.place((2 * i) / nu - 1, (2 * j) / nv - 1);
        const w = Math.exp(-((px - x) ** 2 + (pz - z) ** 2) / size ** 2);
        next[this.id(i, j)] = w;
        all += w;
      }
    }
    const each = (much * h.length) / this.area / all;
    for (let k = 0; k < h.length; k++) {
      h[k] = Math.min(this.shape.tall * 1.2, h[k] + next[k] * each);
    }
    this.stale = true;
    return true;
  }

  /** Goes a little more level. */
  step(dt: number): void {
    const {h, next, nu, nv, shape} = this;
    const {runs = 1} = shape;
    const [a, b] = [
      (LEVELS * runs * dt) / ((2 * shape.wide) / nu) ** 2,
      (LEVELS * runs * dt) / ((2 * shape.deep) / nv) ** 2,
    ];
    next.set(h);
    let most = 0;
    const flow = (p: number, q: number, by: number): void => {
      // Hardly at all where it is thin, as it sticks to the bottom.
      const deep = Math.min(1, (h[p] + h[q]) / 2 / DEEP);
      const much = (h[p] - h[q]) * by * deep;
      next[p] -= much;
      next[q] += much;
      most = Math.max(most, Math.abs(much));
    };
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const k = this.id(i, j);
        if (i < nu) {
          flow(k, k + 1, a);
        }
        if (j < nv) {
          flow(k, k + nu + 1, b);
        }
      }
    }
    h.set(next);
    this.stale ||= most > 1e-7;
  }

  /** Puts it up as high as it is, risen so much, from 0 to 1. */
  show(rise: number): void {
    if (!this.stale && rise === this.rose) {
      return;
    }
    this.stale = false;
    this.rose = rise;
    const {h, lift, nu, nv, rim, geometry, shape} = this;
    const at = geometry.getAttribute("position");
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const k = this.id(i, j);
        const [u, v] = [(2 * i) / nu - 1, (2 * j) / nv - 1];
        // The middle comes up the most, as the edge has set by then.
        const mid = (1 - u ** 4) * (1 - v ** 4);
        let y = h[k] * (1 + rise * (0.3 + 0.55 * mid));
        if (shape.cracks) {
          const off = v - 0.09 * Math.sin(u * 5) - 0.05 * Math.sin(u * 13);
          y -= 0.2 * h[k] * rise * Math.exp(-((off / 0.13) ** 2)) * mid;
        }
        if (shape.brim !== undefined) {
          const from = 1 - Math.max(Math.abs(u), Math.abs(v));
          y = Math.min(y, shape.brim + from * Math.min(shape.wide, shape.deep));
        }
        y = Math.min(y, this.cap);
        lift[k] = y;
        const [x, z] = this.place(u, v);
        const s = taper(y / shape.tall);
        at.setXYZ(k, x * s, y, z * s);
      }
    }
    const n = h.length;
    for (let r = 0; r < ROWS; r++) {
      for (let k = 0; k <= rim.length; k++) {
        const one = rim[k % rim.length];
        const y = lift[one] * (1 - r / (ROWS - 1));
        const [i, j] = [one % (nu + 1), Math.floor(one / (nu + 1))];
        const [x, z] = this.place((2 * i) / nu - 1, (2 * j) / nv - 1);
        const s = taper(y / shape.tall);
        at.setXYZ(n + r * (rim.length + 1) + k, x * s, y, z * s);
      }
    }
    at.needsUpdate = true;
    geometry.computeVertexNormals();
    // Round over the edge, and not sharp: the two there face the same way.
    const way = geometry.getAttribute("normal");
    for (let k = 0; k <= rim.length; k++) {
      const [p, q] = [rim[k % rim.length], n + k];
      const sum = [0, 1, 2].map(
        c => way.getComponent(p, c) + way.getComponent(q, c),
      );
      const long = Math.hypot(...sum) || 1;
      for (const one of [p, q]) {
        way.setXYZ(one, sum[0] / long, sum[1] / long, sum[2] / long);
      }
    }
    way.needsUpdate = true;
  }

  /** The tin for it. */
  tin(material: THREE.Material): THREE.Mesh {
    const {rim, nu, nv, shape} = this;
    const {tall} = shape;
    // In to the middle of the bottom, up the side, and over at the lip.
    const rows = [
      // A little off what it stands on, or that shows through it.
      [0, 0.0014],
      [0.945, 0.0014],
      [1.025, tall * 1.08],
      [1.07, tall * 1.08 + 0.001],
      [1.07, tall * 1.08 - 0.003],
    ];
    const at: Array<number> = [];
    const index: Array<number> = [];
    const wide = rim.length + 1;
    rows.forEach(([s, y], r) => {
      for (let k = 0; k < wide; k++) {
        const one = rim[k % rim.length];
        const [x, z] = this.place(
          (2 * (one % (nu + 1))) / nu - 1,
          (2 * Math.floor(one / (nu + 1))) / nv - 1,
        );
        at.push(x * s, y, z * s);
        if (k && r) {
          const a = r * wide + k;
          index.push(a - wide - 1, a - wide, a - 1, a - wide, a, a - 1);
        }
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
