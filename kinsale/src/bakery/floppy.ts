import * as THREE from "three";
import {BAKERY} from "../config";
import type {Pan} from "./pan";

// A pancake that can be thrown. It is a round net of points, each of which falls
// by itself and is then pulled back to as far from the others as it should be, so
// it bends, folds and flops as it likes. Whatever it touches stops it, and the pan
// takes along what is lying in it, which is all there is to tossing one.

const RAYS = 28;
const RINGS = 5;
const COUNT = 1 + RAYS * RINGS;
const P = BAKERY.pan;
/** What the air leaves of how fast it goes, each time. */
const DRAG = 0.9999;

const inverse = new THREE.Matrix4();
/** Where the pan was a moment ago, and the way back from that. */
const before = new THREE.Matrix4();
const undo = new THREE.Matrix4();
const at = new THREE.Vector3();
const went = new THREE.Vector3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();

interface Link {
  i: number;
  j: number;
  long: number;
  stiff: number;
}

export class Floppy {
  readonly mesh: THREE.Group;
  readonly middle = new THREE.Vector3();
  /** Which way its first side faces: 1 up, -1 down. */
  readonly faces = new THREE.Vector3(0, 1, 0);
  /** How spread out it is, of 1; and how many of its points are touching
   *  something. */
  open = 1;
  touching = 0;
  /** How high whatever is under it is, if it is not the pan. */
  floor: (x: number, z: number) => number = () => 0;
  private readonly p = new Float32Array(COUNT * 3);
  private readonly old = new Float32Array(COUNT * 3);
  private readonly rest = new Float32Array(COUNT * 2);
  private readonly links: Array<Link> = [];
  private readonly shape = new THREE.BufferGeometry();
  private flatten = 0;
  private readonly lastPan = new THREE.Matrix4();

  constructor(
    sides: readonly [THREE.Material, THREE.Material, THREE.Material],
    private readonly out: (t: number) => number,
    private readonly thick: number,
  ) {
    for (let i = 1; i <= RINGS; i++) {
      for (let k = 0; k < RAYS; k++) {
        const t = (k / RAYS) * Math.PI * 2;
        const r = (out(t) * i) / RINGS;
        this.rest.set([Math.cos(t) * r, Math.sin(t) * r], id(i, k) * 2);
      }
    }
    const link = (i: number, j: number, stiff: number): void => {
      const [x, z] = [0, 1].map(
        n => this.rest[i * 2 + n] - this.rest[j * 2 + n],
      );
      this.links.push({i, j, long: Math.hypot(x, z), stiff});
    };
    for (let k = 0; k < RAYS; k++) {
      for (let i = 1; i <= RINGS; i++) {
        link(id(i, k), id(i - 1, k), 1);
        link(id(i, k), id(i, k + 1), 1);
        link(id(i, k), id(i - 1, k + 1), 0.8);
        // And further off and weaker, which is what it has against being bent.
        if (i > 1) {
          link(id(i, k), id(i - 2, k), 0.07);
        }
        link(id(i, k), id(i, k + 4), 0.05);
      }
      if (k < RAYS / 2) {
        link(id(RINGS, k), id(RINGS, k + RAYS / 2), 0.02);
        link(id(3, k), id(3, k + RAYS / 2), 0.05);
      }
    }
    this.mesh = this.build(sides);
  }

  /** Lying flat in the pan about a spot in it. */
  lay(x: number, z: number, pan: THREE.Matrix4): void {
    for (let n = 0; n < COUNT; n++) {
      at.set(x + this.rest[n * 2], this.thick / 2, z + this.rest[n * 2 + 1]);
      at.applyMatrix4(pan).toArray(this.p, n * 3);
      at.toArray(this.old, n * 3);
    }
    this.lastPan.copy(pan);
    this.draw();
  }

  /** Thrown to somewhere, as long as there is nothing in the way. */
  throwTo(to: THREE.Vector3, takes: number, spin: number): void {
    a.copy(to).sub(this.middle).divideScalar(takes);
    a.y += (BAKERY.gravity * takes) / 2;
    const h = this.each;
    for (let n = 0; n < COUNT; n++) {
      const [dy, dz] = [1, 2].map(
        k => this.p[n * 3 + k] - this.middle.toArray()[k],
      );
      b.set(a.x, a.y - spin * dz, a.z + spin * dy);
      at.fromArray(this.p, n * 3)
        .addScaledVector(b, -h)
        .toArray(this.old, n * 3);
    }
  }
  private each = 1 / 240;

  /** A spot on whichever side of it is up: `share` of the way from its middle to
   *  its edge, and `round` of the way round it. Puts where that is in `spot`, and
   *  which way it faces there in `up`. */
  over(
    share: number,
    round: number,
    spot: THREE.Vector3,
    up: THREE.Vector3,
  ): void {
    const side = this.faces.y > 0 ? 0 : COUNT;
    const [i, k] = [
      Math.min(RINGS - 1, Math.floor(share * RINGS)),
      round * RAYS,
    ];
    const [u, v] = [share * RINGS - i, k - Math.floor(k)];
    spot.set(0, 0, 0);
    up.set(0, 0, 0);
    for (const [n, much] of [
      [id(i, Math.floor(k)), (1 - u) * (1 - v)],
      [id(i, Math.floor(k) + 1), (1 - u) * v],
      [id(i + 1, Math.floor(k)), u * (1 - v)],
      [id(i + 1, Math.floor(k) + 1), u * v],
    ]) {
      for (const [name, to] of [
        ["position", spot],
        ["normal", up],
      ] as const) {
        const from = this.shape.getAttribute(name).array;
        to.addScaledVector(at.fromArray(from, (side + n) * 3), much);
      }
    }
    up.normalize();
  }

  /** Patted flat again, for a while. */
  pat(): void {
    this.flatten = 0.55;
  }

  /** How far out from a place it comes, the way that `t` is round that. */
  reachAt(x: number, z: number, t: number): number {
    let best = -2;
    let far = 0;
    for (let k = 0; k < RAYS; k++) {
      const n = id(RINGS, k) * 3;
      const [dx, dz] = [this.p[n] - x, this.p[n + 2] - z];
      const off = Math.hypot(dx, dz);
      const so = (dx * Math.cos(t) + dz * Math.sin(t)) / off;
      if (so > best) {
        best = so;
        far = off;
      }
    }
    return far;
  }

  step(dt: number, pan: Pan | null, aside = 0): void {
    const h = dt / 4;
    this.each = h;
    const from = this.lastPan;
    const to = pan?.group.matrixWorld;
    const now = new THREE.Matrix4();
    before.copy(from);
    for (let s = 1; s <= 4; s++) {
      if (to) {
        // The pan is on its way from where it was. It does not go far in one.
        for (let k = 0; k < 16; k++) {
          now.elements[k] =
            from.elements[k] + ((to.elements[k] - from.elements[k]) * s) / 4;
        }
      }
      this.fall(h, to ? now : null, aside);
      before.copy(now);
    }
    if (to) {
      from.copy(to);
    }
    this.flatten = Math.max(0, this.flatten - dt);
    this.draw();
  }

  private fall(h: number, pan: THREE.Matrix4 | null, aside: number): void {
    const {p, old} = this;
    const g = BAKERY.gravity * h * h;
    for (let n = 0; n < COUNT * 3; n += 3) {
      for (let k = 0; k < 3; k++) {
        const v = (p[n + k] - old[n + k]) * DRAG;
        old[n + k] = p[n + k];
        p[n + k] += v;
      }
      p[n] += aside * h * h;
      p[n + 1] -= g;
    }
    if (this.flatten > 0) {
      this.press(h);
    }
    for (let round = 0; round < 3; round++) {
      for (const {i, j, long, stiff} of this.links) {
        const [x, y, z] = [0, 1, 2].map(k => p[j * 3 + k] - p[i * 3 + k]);
        const off = Math.sqrt(x * x + y * y + z * z) || 1e-6;
        const by = ((off - long) / off / 2) * stiff;
        p[i * 3] += x * by;
        p[i * 3 + 1] += y * by;
        p[i * 3 + 2] += z * by;
        p[j * 3] -= x * by;
        p[j * 3 + 1] -= y * by;
        p[j * 3 + 2] -= z * by;
      }
    }
    this.touch(pan);
  }

  /** Towards being flat, the way up that it is most of. */
  private press(h: number): void {
    const up = Math.sign(this.faces.y) || 1;
    for (let n = 0; n < COUNT; n++) {
      const k = n * 3;
      const soon = Math.min(1, 9 * h);
      this.p[k] += (this.middle.x + this.rest[n * 2] - this.p[k]) * soon;
      this.p[k + 2] +=
        (this.middle.z + up * this.rest[n * 2 + 1] - this.p[k + 2]) * soon;
    }
  }

  private touch(pan: THREE.Matrix4 | null): void {
    const {p, old} = this;
    const half = this.thick / 2;
    this.touching = 0;
    if (pan) {
      inverse.copy(pan).invert();
      undo.copy(before).invert();
    }
    const edge = P.r + P.lean;
    for (let n = 0; n < COUNT * 3; n += 3) {
      at.fromArray(p, n);
      if (pan) {
        at.applyMatrix4(inverse);
        const r = Math.hypot(at.x, at.z);
        if (r < edge + 0.012 && at.y < P.rim + half && at.y > -0.045) {
          // The flat of it, and then the side, which leans out.
          const side = Math.max(0, r - (P.r - 0.004)) / (P.lean + 0.004);
          const high = half + Math.min(1, side) ** 1.5 * P.rim;
          if (at.y < high) {
            this.touching++;
            at.y = high;
            if (r > P.r) {
              const back = (P.r + (r - P.r) * 0.9) / r;
              at.x *= back;
              at.z *= back;
            }
            at.applyMatrix4(pan).toArray(p, n);
            // It goes as the pan does there, but for a bit of sliding.
            went.fromArray(old, n).applyMatrix4(undo);
            a.fromArray(p, n).applyMatrix4(inverse);
            const slip = 0.86;
            went.set(
              a.x + (went.x - a.x) * slip,
              Math.max(went.y, a.y),
              a.z + (went.z - a.z) * slip,
            );
            went.applyMatrix4(before).toArray(old, n);
            continue;
          }
        }
        at.fromArray(p, n);
      }
      const low = this.floor(at.x, at.z) + half;
      if (at.y < low) {
        this.touching++;
        p[n + 1] = low;
        old[n + 1] = low;
        old[n] += (p[n] - old[n]) * 0.35;
        old[n + 2] += (p[n + 2] - old[n + 2]) * 0.35;
      }
    }
  }

  private build(
    sides: readonly [THREE.Material, THREE.Material, THREE.Material],
  ): THREE.Group {
    const {shape} = this;
    // The first side, the second, and the edge round between them.
    const n = COUNT * 2 + RAYS * 2;
    shape.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(n * 3), 3),
    );
    shape.setAttribute(
      "normal",
      new THREE.BufferAttribute(new Float32Array(n * 3), 3),
    );
    const uv = new Float32Array(n * 2).fill(0.5);
    for (let i = 1; i <= RINGS; i++) {
      for (let k = 0; k < RAYS; k++) {
        const t = (k / RAYS) * Math.PI * 2;
        const r = i / RINGS / 2;
        for (const side of [0, COUNT]) {
          uv.set(
            [0.5 + Math.cos(t) * r, 0.5 + Math.sin(t) * r],
            (side + id(i, k)) * 2,
          );
        }
      }
    }
    shape.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const top: Array<number> = [];
    for (let k = 0; k < RAYS; k++) {
      top.push(0, id(1, k + 1), id(1, k));
      for (let i = 1; i < RINGS; i++) {
        const [q, r, s, t] = [
          id(i, k),
          id(i, k + 1),
          id(i + 1, k),
          id(i + 1, k + 1),
        ];
        top.push(q, r, s, r, t, s);
      }
    }
    const under: Array<number> = [];
    for (let k = 0; k < top.length; k += 3) {
      under.push(top[k] + COUNT, top[k + 2] + COUNT, top[k + 1] + COUNT);
    }
    const edge: Array<number> = [];
    for (let k = 0; k < RAYS; k++) {
      const [p, q] = [COUNT * 2 + k, COUNT * 2 + ((k + 1) % RAYS)];
      edge.push(p, q, p + RAYS, q, q + RAYS, p + RAYS);
    }
    shape.setIndex([...top, ...under, ...edge]);
    shape.addGroup(0, top.length, 0);
    shape.addGroup(top.length, under.length, 1);
    shape.addGroup(top.length * 2, edge.length, 2);
    const mesh = new THREE.Mesh(
      shape,
      sides as unknown as Array<THREE.Material>,
    );
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const group = new THREE.Group();
    group.add(mesh);
    return group;
  }

  private draw(): void {
    const {p, shape, middle, faces} = this;
    const [pos, nor] = ["position", "normal"].map(
      name => shape.getAttribute(name).array as Float32Array,
    );
    const face = new Float32Array(COUNT * 3);
    const index = shape.getIndex()!.array;
    const c = new THREE.Vector3();
    for (let k = 0; k < (RAYS + RAYS * 2 * (RINGS - 1)) * 3; k += 3) {
      const [i, j, l] = [index[k], index[k + 1], index[k + 2]];
      c.fromArray(p, i * 3);
      a.fromArray(p, j * 3).sub(c);
      b.fromArray(p, l * 3).sub(c);
      a.cross(b);
      for (const n of [i, j, l]) {
        face[n * 3] += a.x;
        face[n * 3 + 1] += a.y;
        face[n * 3 + 2] += a.z;
      }
    }
    middle.set(0, 0, 0);
    faces.set(0, 0, 0);
    for (let n = 0; n < COUNT; n++) {
      a.fromArray(face, n * 3).normalize();
      faces.add(a);
      at.fromArray(p, n * 3);
      middle.add(at);
      const rim = n > COUNT - RAYS - 1;
      const half = (this.thick / 2) * (rim ? 0.75 : 1);
      c.copy(at)
        .addScaledVector(a, half)
        .toArray(pos, n * 3);
      a.toArray(nor, n * 3);
      c.copy(at)
        .addScaledVector(a, -half)
        .toArray(pos, (COUNT + n) * 3);
      a.negate().toArray(nor, (COUNT + n) * 3);
    }
    middle.divideScalar(COUNT);
    faces.divideScalar(COUNT);
    let span = 0;
    for (let k = 0; k < RAYS; k++) {
      const n = id(RINGS, k);
      at.fromArray(p, n * 3).sub(middle);
      span += at.length() / this.out((k / RAYS) * Math.PI * 2) / RAYS;
      at.normalize();
      for (const side of [0, 1]) {
        const e = COUNT * 2 + side * RAYS + k;
        const s = (side * COUNT + n) * 3;
        pos.set([pos[s], pos[s + 1], pos[s + 2]], e * 3);
        at.toArray(nor, e * 3);
      }
    }
    this.open = span;
    shape.getAttribute("position").needsUpdate = true;
    shape.getAttribute("normal").needsUpdate = true;
  }
}

const id = (ring: number, ray: number): number =>
  ring === 0 ? 0 : 1 + (ring - 1) * RAYS + (((ray % RAYS) + RAYS) % RAYS);
