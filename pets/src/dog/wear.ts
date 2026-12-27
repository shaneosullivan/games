import * as THREE from "three";
import {ROPES} from "../config";
import {Kit} from "../render/kit";
import type {Dog} from "./dog";
import type {Ring} from "./ropes";
import {type Bone, BONES} from "./sculpt";

export type Slot =
  "head" | "eyes" | "neck" | "back" | "waist" | "feet" | "tail";

/** What there is to wear. Only one thing goes in each place at a time. */
export const WEAR = [
  {id: "bow", name: "Bow", slot: "head", hex: 0xff69b4},
  {id: "flowers", name: "Flowers", slot: "head", hex: 0xff69b4},
  {id: "party", name: "Party hat", slot: "head", hex: 0x1f7cf2},
  {id: "crown", name: "Crown", slot: "head", hex: 0xffc21f},
  {id: "alien", name: "Alien headband", slot: "head", hex: 0x35d04a},
  {id: "bunny", name: "Bunny ears", slot: "head", hex: 0xffffff},
  {id: "kitty", name: "Cat ears", slot: "head", hex: 0x2b2733},
  {id: "cowboy", name: "Cowboy hat", slot: "head", hex: 0xb9743a},
  {id: "wizard", name: "Wizard hat", slot: "head", hex: 0x4436c9},
  {id: "round", name: "Round glasses", slot: "eyes", hex: 0x1d1a22},
  {id: "stars", name: "Star glasses", slot: "eyes", hex: 0xffc21f},
  {id: "hearts", name: "Heart glasses", slot: "eyes", hex: 0xf0232b},
  {id: "tag", name: "Collar", slot: "neck", hex: 0x1f7cf2},
  {id: "collar", name: "Bell collar", slot: "neck", hex: 0xf0232b},
  {id: "bandana", name: "Bandana", slot: "neck", hex: 0x1f7cf2},
  {id: "bowtie", name: "Bow tie", slot: "neck", hex: 0xa23be0},
  {id: "pearls", name: "Pearls", slot: "neck", hex: 0xfff4ea},
  {id: "cape", name: "Cape", slot: "back", hex: 0xf0232b},
  {id: "wings", name: "Wings", slot: "back", hex: 0xffffff},
  {id: "tutu", name: "Tutu", slot: "waist", hex: 0xff69b4},
  {id: "ribbon", name: "Tail ribbon", slot: "tail", hex: 0x1f7cf2},
  {id: "boots", name: "Boots", slot: "feet", hex: 0xffd90f},
] as const satisfies ReadonlyArray<{
  id: string;
  name: string;
  slot: Slot;
  hex: number;
}>;
export type WearId = (typeof WEAR)[number]["id"];

const V = THREE.Vector3;
const UP = new V(0, 1, 0);
const GOLD = 0xffcb3d;

const dim = (hex: number, by = 0.75): number =>
  new THREE.Color(hex).multiplyScalar(by).getHex();

/** Something for a ring to go round. */
interface Grip {
  mid: THREE.Vector3;
  axis: THREE.Vector3;
  on: Array<Bone>;
  /** Whether a bit of the dog is this bit, and not another leg. */
  close?: (v: THREE.Vector3) => boolean;
  /** Which side of it the bow or the bell goes. */
  facing?: THREE.Vector3;
}

/** Measures a dog for its clothes, hair and all. */
class Tape {
  private readonly pos: ArrayLike<number>;
  private readonly out: ArrayLike<number>;
  /** Which bone each point goes with most. */
  private readonly bone: Uint8Array;

  constructor(private readonly dog: Dog) {
    const {attributes: a} = dog.groom.geo;
    this.pos = a.position.array;
    this.out = a.outward.array;
    this.bone = new Uint8Array(dog.groom.count);
    for (let i = 0; i < this.bone.length; i++) {
      let most = 0;
      for (let q = 0; q < 4; q++) {
        const w = a.skinWeight.array[i * 4 + q];
        if (w > most) {
          most = w;
          this.bone[i] = a.skinIndex.array[i * 4 + q];
        }
      }
    }
  }

  /** Where the outside of the dog can be, hair by hair and rope by rope, and
   *  the bone each goes with. Kept until the hair may have changed. */
  private readonly clouds = new Map<
    number,
    {at: Float32Array; bone: Uint8Array}
  >();

  fresh(): void {
    this.clouds.clear();
  }

  /** `deep` is how much of the hair counts: soft things sink into it. */
  private cloud(deep: number): {at: Float32Array; bone: Uint8Array} {
    const had = this.clouds.get(deep);
    if (had) {
      return had;
    }
    const {groom} = this.dog;
    const at: Array<number> = [];
    const bone: Array<number> = [];
    const v = new V();
    for (let i = 0; i < this.bone.length; i++) {
      // Hair lies over, so the highest part of it may be half way along.
      const hairs = groom.hair[i * 2] > 0.02 ? 4 : 1;
      for (let q = 1; q <= hairs; q++) {
        groom.drawn(i, (deep * q) / hairs, v);
        at.push(v.x, v.y, v.z);
        bone.push(this.bone[i]);
      }
    }
    const fat = ROPES.fat * deep;
    this.dog.eachKnot((x, y, z, root) => {
      at.push(x, y + fat, z);
      bone.push(this.bone[root]);
    });
    const made = {at: Float32Array.from(at), bone: Uint8Array.from(bone)};
    this.clouds.set(deep, made);
    return made;
  }

  /** And this is only roughly where: straight out, by as much. */
  private point(i: number, deep: number, v: THREE.Vector3): THREE.Vector3 {
    const d = this.dog.groom.depth(i) * deep;
    const o = i * 3;
    return v.set(
      this.pos[o] + this.out[o] * d,
      this.pos[o + 1] + this.out[o + 1] * d,
      this.pos[o + 2] + this.out[o + 2] * d,
    );
  }

  /** How high the top of it is, within `r` of a line straight up. */
  top(x: number, z: number, r: number, deep: number, on: Array<Bone>): number {
    const allowed = new Set(on.map(b => BONES.indexOf(b)));
    const {at, bone} = this.cloud(deep);
    let best = 0;
    for (let i = 0; i < bone.length; i++) {
      if (
        at[i * 3 + 1] > best &&
        (at[i * 3] - x) ** 2 + (at[i * 3 + 2] - z) ** 2 < r * r &&
        allowed.has(bone[i])
      ) {
        best = at[i * 3 + 1];
      }
    }
    // Between the ears and off the edge there may be nothing at all.
    return best || (r < 1 ? this.top(x, z, r * 1.6, deep, on) : 0);
  }

  /** Where a hat of that size comes to rest: how high, and how far it tips
   *  forward. It goes by the head all round the edge of the hat and not by the
   *  very top, which goes up inside, or it would be balanced on a point. */
  seat(z: number, r: number, h: number): {y: number; tip: number} {
    const n = 12;
    const highest = this.top(0, z, r, 0.9, ["head"]);
    let mean = 0;
    let slope = 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [x, d] = [Math.sin(a) * r, Math.cos(a) * r];
      const up = Math.max(
        highest - 0.06 * h,
        this.top(x, z + d, 0.026 * h, 0.9, ["head"]),
      );
      mean += up / n;
      slope += (up * Math.cos(a) * 2) / n / r;
    }
    return {y: mean, tip: THREE.MathUtils.clamp(-Math.atan(slope), -0.3, 0.2)};
  }

  /** How wide the top of its head is, hair and all, from the middle. */
  crown(z: number, h: number): number {
    const {at, bone} = this.cloud(0.9);
    const which = BONES.indexOf("head");
    const low = this.top(0, z, 0.05 * h, 0.9, ["head"]) - 0.06 * h;
    let wide = 0;
    for (let i = 0; i < bone.length; i++) {
      if (
        bone[i] === which &&
        at[i * 3 + 1] > low &&
        Math.abs(at[i * 3 + 2] - z) < 0.06 * h
      ) {
        wide = Math.max(wide, Math.abs(at[i * 3]));
      }
    }
    return wide;
  }

  /** How far down something of that size has to go to touch all round, when it
   *  is put on a rounded place: on its own it would only touch in the middle. */
  sink(at: THREE.Vector3, out: THREE.Vector3, r: number): number {
    const {at: all} = this.cloud(0.85);
    const other = Math.abs(out.y) < 0.8 ? UP : new V(0, 0, 1);
    const side = new V().crossVectors(out, other).normalize();
    const front = new V().crossVectors(side, out);
    const n = 8;
    const high = new Float32Array(n).fill(-r);
    const v = new V();
    for (let i = 0; i < all.length; i += 3) {
      v.set(all[i] - at.x, all[i + 1] - at.y, all[i + 2] - at.z);
      const up = v.dot(out);
      if (Math.abs(up) > r) {
        continue;
      }
      const [x, y] = [v.dot(side), v.dot(front)];
      const d = Math.hypot(x, y);
      if (d > r * 0.6 && d < r * 1.1) {
        const k = Math.floor((Math.atan2(y, x) / Math.PI / 2 + 0.5) * n) % n;
        high[k] = Math.max(high[k], up);
      }
    }
    const mean = high.reduce((a, b) => a + b, 0) / n;
    return THREE.MathUtils.clamp(-mean, -0.3 * r, 0.45 * r);
  }

  /** The room a foot needs in a boot, fur and all: how big round, how
   *  much longer than that, where the middle of it is, and where the leg goes in, since a back leg leans. */
  foot(
    x: number,
    z: number,
    least: number,
  ): {r: number; long: number; z: number; leg: number} {
    const {at} = this.cloud(1);
    let [r, long, low, leg] = [least, 1, z, z];
    for (let pass = 0; pass < 2; pass++) {
      let [wide, back, front, legBack, legFront] = [0, z, z, 1e3, -1e3];
      for (let i = 0; i < at.length; i += 3) {
        const [ax, y, az] = [at[i], at[i + 1], at[i + 2]];
        if (
          y > r * 2 ||
          ax * x < 0 ||
          Math.hypot(ax - x, az - z) > least * 2.3
        ) {
          continue;
        }
        wide = Math.max(wide, Math.abs(ax - x));
        back = Math.min(back, az);
        front = Math.max(front, az);
        if (y > r * 1.2) {
          legBack = Math.min(legBack, az);
          legFront = Math.max(legFront, az);
        }
      }
      // Boots may touch, but not stand in each other.
      r = Math.max(
        least,
        Math.min(Math.max(wide, (front - back) / 2), Math.abs(x) * 0.95),
      );
      // There is no other foot in the way behind, so it can be longer.
      long = THREE.MathUtils.clamp((front - back) / 2 / r, 1, 1.4);
      low = (front + back) / 2;
      leg = legFront > legBack ? (legFront + legBack) / 2 : low;
    }
    return {r, long, z: low, leg};
  }

  boneOf(i: number): Bone {
    return BONES[this.bone[i]];
  }

  /** The place a point is at, and which way is out of the dog there. */
  place(i: number, deep: number): {at: THREE.Vector3; out: THREE.Vector3} {
    const out = new V(
      this.out[i * 3],
      this.out[i * 3 + 1],
      this.out[i * 3 + 2],
    );
    return {at: this.dog.groom.drawn(i, deep, new V()), out};
  }

  /** What a ring would go round, if it were put on at a point: the leg, or
   *  the tail, or the ear, or all of the middle. */
  grip(i: number): Grip {
    const {joints, h} = this.dog.frame;
    const bone = this.boneOf(i);
    const {at, out} = this.place(i, 0);
    let axis = new V(0, 0, 1);
    let far = 1;
    let on: Array<Bone> = ["body", "chest", "root"];
    const down = at.y < joints.body.at[1] - 0.1 && bone !== "head";
    if (bone.startsWith("tail")) {
      const n = Math.min(4, Number(bone.slice(4)));
      const next = joints[`tail${n + 1}` as Bone].at;
      axis = new V(...next).sub(new V(...joints[`tail${n}` as Bone].at));
      on = BONES.filter(b => b.startsWith("tail"));
      far = 0.16;
    } else if (bone === "earL" || bone === "earR") {
      axis = new V(0, 1, 0);
      on = [bone];
    } else if (bone === "head" || bone === "jaw") {
      on = ["head", "jaw"];
      // Round the nose, or round the ears like a headband.
      if (at.z < joints.head.at[2] + 0.12 * h) {
        axis = new V(0, 1, 0.25);
      }
    } else if (bone === "neck") {
      axis = new V(...joints.head.at).sub(new V(...joints.neck.at));
      on = ["neck", "chest", "head", "body"];
    } else if (down) {
      axis = new V(0, 1, 0);
      far = 0.11;
    }
    axis.normalize();
    const allowed = new Set(on.map(b => BONES.indexOf(b)));
    const from = at.clone().addScaledVector(out, -0.03);
    const close = (v: THREE.Vector3): boolean => v.distanceTo(from) < far;
    const mid = new V();
    const v = new V();
    let n = 0;
    for (let j = 0; j < this.bone.length; j++) {
      if (allowed.has(this.bone[j])) {
        this.point(j, 0, v);
        if (Math.abs(v.clone().sub(at).dot(axis)) < 0.03 && close(v)) {
          mid.add(v);
          n++;
        }
      }
    }
    return {mid: mid.divideScalar(n || 1), axis, on, close, facing: out};
  }

  /** A line round it that touches all the way, for a collar. A bone does not
   *  go up the middle of a neck, so the middle has to be found first, or it is
   *  tight at the throat and stands off at the back. */
  fit(grip: Grip, wide: number): Array<THREE.Vector3> {
    // It presses into fluff, but a curly coat springs back over it.
    const deep = 0.76 + 0.2 * Math.min(1, this.dog.breed.coat.curl * 1.6);
    for (let i = 0; i < 3; i++) {
      const round = this.loop(grip, wide, deep, true);
      grip.mid.set(0, 0, 0);
      round.forEach(p => grip.mid.addScaledVector(p, 1 / round.length));
    }
    return this.loop(grip, wide, deep, true);
  }

  /** A line right round it, `wide` either side of a point along `axis`. It
   *  starts at the front, or underneath. */
  loop(
    {mid, axis, on, close, facing}: Grip,
    wide: number,
    deep: number,
    snug = false,
  ): Array<THREE.Vector3> {
    const allowed = new Set(on.map(b => BONES.indexOf(b)));
    const down = facing?.clone() ?? new V(0, -1, 0.001);
    down.addScaledVector(axis, -down.dot(axis)).normalize();
    const side = new V().crossVectors(down, axis).normalize();
    const n = 32;
    const far = new Float32Array(n);
    const v = new V();
    const reach = (): void => {
      v.sub(mid);
      if (Math.abs(v.dot(axis)) > wide) {
        return;
      }
      const [x, y] = [v.dot(down), v.dot(side)];
      const k = Math.round((Math.atan2(y, x) / Math.PI / 2) * n + n) % n;
      far[k] = Math.max(far[k], Math.hypot(x, y));
    };
    for (let i = 0; i < this.bone.length; i++) {
      if (!allowed.has(this.bone[i])) {
        continue;
      }
      if (close && !close(this.point(i, 0, v))) {
        continue;
      }
      if (snug) {
        // Wherever the hair really hangs, some of it from further up.
        for (let u = 0; u <= deep + 0.01; u += deep / 5) {
          this.dog.groom.strand(i, u, v);
          reach();
        }
      } else {
        this.point(i, deep, v);
        reach();
      }
    }
    // Pulled straight across any dips, as a band is, and evened out.
    const known = far.filter(d => d > 0);
    const mean = known.reduce((a, b) => a + b, 0) / (known.length || 1);
    // Where there was nothing to measure, as far as the next place there was.
    const near = (i: number): number => {
      for (let q = 1; q < n / 2; q++) {
        const d = Math.max(far[(i + q) % n], far[(i + n - q) % n]);
        if (d > 0) {
          return d;
        }
      }
      return mean;
    };
    for (let i = 0; i < n; i++) {
      far[i] = Math.max(far[i] || near(i), mean * (snug ? 0.5 : 0.8));
    }
    for (let pass = 0; pass < 3; pass++) {
      const was = far.slice();
      for (let i = 0; i < n; i++) {
        far[i] =
          was[i] * 0.5 + (was[(i + 1) % n] + was[(i + n - 1) % n]) * 0.25;
      }
    }
    return Array.from(far, (d, i) => {
      const a = (i / n) * Math.PI * 2;
      return mid
        .clone()
        .addScaledVector(down, Math.cos(a) * d)
        .addScaledVector(side, Math.sin(a) * d);
    });
  }
}

/** A flat band round a loop, `wide` along the axis. */
function band(
  k: Kit,
  loop: ReadonlyArray<THREE.Vector3>,
  axis: THREE.Vector3,
  wide: number,
  thick: number,
  hex: number,
): void {
  const n = loop.length;
  const mid = loop.reduce((a, b) => a.add(b), new V()).multiplyScalar(1 / n);
  const at: Array<number> = [];
  const index: Array<number> = [];
  // Rounded over, so it catches the light along its middle.
  const cross = [
    [-0.5, -0.4],
    [-0.4, 0.75],
    [0, 1],
    [0.4, 0.75],
    [0.5, -0.4],
  ];
  loop.forEach((p, i) => {
    const out = p.clone().sub(mid);
    out.addScaledVector(axis, -out.dot(axis)).normalize();
    for (const [a, b] of cross) {
      const v = p
        .clone()
        .addScaledVector(axis, a * wide)
        .addScaledVector(out, b * thick);
      at.push(v.x, v.y, v.z);
    }
    const [r, s] = [i * 5, ((i + 1) % n) * 5];
    for (let q = 0; q < 4; q++) {
      index.push(r + q, r + q + 1, s + q, s + q, r + q + 1, s + q + 1);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Whichever way round it was wound, it has to face out.
  const nor = new V().fromBufferAttribute(geo.attributes.normal, 2);
  if (nor.dot(loop[0].clone().sub(mid)) < 0) {
    index.reverse();
    geo.setIndex(index);
    geo.computeVertexNormals();
  }
  k.add(geo, hex);
}

/** Makes shapes about nought, then puts them where they go. */
function put(
  geos: ReadonlyArray<THREE.BufferGeometry>,
  at: THREE.Vector3,
  turn = new THREE.Euler(),
): void {
  const m = new THREE.Matrix4().compose(
    at,
    new THREE.Quaternion().setFromEuler(turn),
    new V(1, 1, 1),
  );
  geos.forEach(g => g.applyMatrix4(m));
}

function flat(
  shape: THREE.Shape,
  depth: number,
  round = 0.004,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: round > 0,
    bevelSize: round,
    bevelThickness: round,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** A proper bow, facing +z. */
function bow(
  k: Kit,
  s: number,
  hex: number,
  tails: boolean,
): Array<THREE.BufferGeometry> {
  const all: Array<THREE.BufferGeometry> = [];
  for (const side of [-1, 1]) {
    const loop = new THREE.SphereGeometry(1, 20, 14);
    const p = loop.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      // Pinched where it is tied, and dented in the middle.
      const open = 0.24 + 0.76 * (x * 0.5 + 0.5);
      p.setXYZ(
        i,
        side * (x + 1) * 0.5 * s,
        y * open * 0.44 * s,
        z * open * (0.3 - 0.13 * (1 - y * y)) * s,
      );
    }
    if (side < 0) {
      loop.setIndex(Array.from(loop.index!.array).reverse());
    }
    loop.computeVertexNormals();
    all.push(k.add(loop, hex));
    if (tails) {
      const tail = new THREE.BoxGeometry(0.2 * s, 0.8 * s, 0.04 * s);
      tail.translate(0, -0.4 * s, 0);
      tail.rotateZ(side * 0.42);
      all.push(k.add(tail, dim(hex, 0.82)));
    }
  }
  all.push(k.ball([0, 0, 0.03 * s], [0.15 * s, 0.17 * s, 0.14 * s], dim(hex)));
  return all;
}

const star = (r: number): THREE.Shape => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.55 : r;
    s[i ? "lineTo" : "moveTo"](Math.sin(a) * q, Math.cos(a) * q);
  }
  s.closePath();
  return s;
};

const heart = (r: number): THREE.Shape => {
  const s = new THREE.Shape();
  s.moveTo(0, -r);
  s.bezierCurveTo(-1.7 * r, 0.1 * r, -0.95 * r, 1.5 * r, 0, 0.6 * r);
  s.bezierCurveTo(0.95 * r, 1.5 * r, 1.7 * r, 0.1 * r, 0, -r);
  return s;
};

const disc = (r: number): THREE.Shape => {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  return s;
};

/** A band over the top of the head from ear to ear, with something daft
 *  standing up on either side of it. */
function headband(
  k: Kit,
  id: "alien" | "bunny" | "kitty",
  tape: Tape,
  hex: number,
  h: number,
  z: number,
): number {
  // Hair lies flat under a band, and long hair flops over it.
  const long = tape.top(0, z, 0.03 * h, 1, ["head"]);
  const skin = tape.top(0, z, 0.03 * h, 0, ["head"]);
  const sink = long - skin > 0.05 * h ? 0.3 : 0.75;
  const upAt = (x: number): number =>
    tape.top(x * h, z, 0.024 * h, sink, ["head"]);
  const middle = upAt(0);
  const line: Array<THREE.Vector3> = [];
  for (let i = -6; i <= 6; i++) {
    const x = (i / 6) * 0.088;
    // At least as round as a head, so shaggy cheeks do not flatten it.
    const round = middle - (0.1 - Math.sqrt(0.01 - x * x)) * h;
    line.push(new V(x * h, Math.min(round, upAt(x)) + 0.004 * h, z));
  }
  k.of("shiny");
  const band = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(line),
    40,
    0.0085 * h,
    10,
  );
  k.add(band, id === "bunny" ? 0xff8fc0 : hex);
  for (const s of [-1, 1]) {
    const foot = line[s > 0 ? 9 : 3].clone();
    k.ball(
      [foot.x, foot.y, foot.z],
      0.011 * h,
      id === "bunny" ? 0xff8fc0 : hex,
    );
    if (id === "alien") {
      // A springy feeler, with a great big bobble and an eye in it.
      const coil: Array<THREE.Vector3> = [];
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const a = u * Math.PI * 2 * 6;
        coil.push(
          new V(
            foot.x + (s * u * u * 0.05 + Math.sin(a) * 0.007) * h,
            foot.y + u * 0.125 * h,
            foot.z + Math.cos(a) * 0.007 * h,
          ),
        );
      }
      const spring = new THREE.CatmullRomCurve3(coil);
      k.add(new THREE.TubeGeometry(spring, 150, 0.0028 * h, 6), 0xdfe7ee);
      const [x, y, d] = [foot.x + s * 0.052 * h, foot.y + 0.15 * h, foot.z];
      k.ball([x, y, d], 0.033 * h, hex);
      k.ball([x, y, d + 0.018 * h], 0.021 * h, 0xffffff);
      k.ball([x, y, d + 0.032 * h], 0.0105 * h, 0x1d1a22);
    } else {
      const cat = id === "kitty";
      const [wide, tall] = cat ? [0.052, 0.105] : [0.028, 0.17];
      const lean = new THREE.Euler(
        cat ? 0 : -0.12,
        0,
        s * (cat ? -0.3 : -0.16),
      );
      const outer = cat
        ? new THREE.ConeGeometry(wide * h, tall * h, 28)
        : new THREE.SphereGeometry(0.5 * tall * h, 24, 20);
      // An ear is thin, whichever way it is made.
      if (cat) {
        // In one layer: with more, three leaves half of a cone out.
        outer.scale(1, 1, 0.42);
      } else {
        outer.scale((wide * 2) / tall, 1, 0.2);
      }
      const inner = outer.clone().scale(0.52, 0.6, 0.6);
      inner.translate(0, -0.1 * tall * h, (cat ? 0.0085 : 0.009) * h);
      const at = foot.add(new V(0, tall * 0.44 * h, 0));
      put([k.add(outer, hex), k.add(inner, 0xff9cc4)], at, lean);
    }
  }
  return middle;
}

function onHead(id: WearId, dog: Dog, tape: Tape, hex: number): THREE.Group {
  const k = new Kit();
  const {head, h: whole} = dog.frame;
  const z = head[2] - 0.012 * whole;
  // Bigger for a big head of hair, or it would look like a doll's.
  const fit = THREE.MathUtils.clamp(
    tape.crown(z, whole) / (0.105 * whole),
    0.9,
    1.4,
  );
  const h = whole * fit;
  const {y, tip} = tape.seat(z, 0.072 * h, whole);
  const at = new V(0, y, z);
  const back = new THREE.Euler(tip, 0, 0);
  if (id === "bow") {
    const x = 0.052 * h;
    const up = tape.top(x, z + 0.02 * h, 0.03 * h, 1.05, ["head"]);
    put(
      bow(k, 0.105 * h, hex, false),
      new V(x, up + 0.018 * h, z + 0.03 * h),
      new THREE.Euler(-0.15, 0.2, -0.3),
    );
  } else if (id === "flowers") {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [x, d] = [Math.sin(a) * 0.082 * h, Math.cos(a) * 0.076 * h];
      const up = tape.top(x, z + d, 0.022 * h, 0.95, ["head"]);
      const p = new V(x, up + 0.004 * h, z + d);
      const petal = i % 2 ? 0xfffdf4 : hex;
      const geos: Array<THREE.BufferGeometry> = [];
      for (let q = 0; q < 5; q++) {
        const t = (q / 5) * Math.PI * 2;
        geos.push(
          k.ball(
            [Math.sin(t) * 0.015 * h, 0, Math.cos(t) * 0.015 * h],
            [0.0125 * h, 0.006 * h, 0.0125 * h],
            petal,
          ),
        );
      }
      geos.push(
        k.ball([0, 0.004 * h, 0], [0.009 * h, 0.007 * h, 0.009 * h], GOLD),
      );
      const leaf = k.ball(
        [0.02 * h, -0.006 * h, 0],
        [0.022 * h, 0.004 * h, 0.01 * h],
        0x3f9b46,
      );
      geos.push(leaf);
      put(
        geos,
        p,
        new THREE.Euler(Math.cos(a) * 0.75, a, -Math.sin(a) * 0.75, "ZXY"),
      );
    }
  } else if (id === "alien" || id === "bunny" || id === "kitty") {
    const middle = headband(k, id, tape, hex, h, z);
    const it = k.build();
    it.userData.under = middle;
    return it;
  } else if (id === "party") {
    const tall = 0.2 * h;
    const cone = new THREE.CylinderGeometry(0.001, 0.068 * h, tall, 30, 1);
    const geos = [k.add(cone, hex)];
    for (let i = 0; i < 14; i++) {
      const u = 0.12 + (i / 14) * 0.7;
      const a = i * 2.4;
      const r = 0.068 * h * (1 - u);
      geos.push(
        k.ball(
          [Math.sin(a) * r, (u - 0.5) * tall, Math.cos(a) * r],
          0.0095 * h,
          i % 2 ? 0xffffff : GOLD,
        ),
      );
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28;
      geos.push(
        k.ball(
          [Math.sin(a) * 0.014 * h, tall / 2, Math.cos(a) * 0.014 * h],
          0.016 * h,
          GOLD,
        ),
      );
    }
    put(
      geos,
      at.add(new V(0, tall * 0.5 - 0.012 * h, 0)),
      new THREE.Euler(tip, 0, 0.08),
    );
  } else if (id === "crown") {
    const [r, tall] = [0.074 * h, 0.085 * h];
    const wall = new THREE.CylinderGeometry(r * 1.16, r, tall, 60, 8, true);
    const p = wall.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const peak = Math.abs((((a / Math.PI / 2) * 6 + 6.5) % 1) - 0.5) * 2;
      const u = p.getY(i) / tall + 0.5;
      p.setY(i, (u * (0.45 + 0.55 * peak) - 0.5) * tall);
    }
    wall.computeVertexNormals();
    k.of("metal");
    const inner = wall.clone();
    inner.setIndex(Array.from(inner.index!.array).reverse());
    inner.scale(0.95, 1, 0.95);
    inner.computeVertexNormals();
    const geos = [k.add(wall, hex), k.add(inner, dim(hex))];
    geos.push(k.ring([0, -tall * 0.44, 0], r, 0.007 * h, hex, Math.PI / 2));
    k.of("shiny");
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      const b = (i / 6) * Math.PI * 2;
      geos.push(
        k.ball(
          [Math.sin(a) * r * 1.17, tall * 0.5, Math.cos(a) * r * 1.17],
          0.0095 * h,
          0xfff7ea,
        ),
        k.ball(
          [Math.sin(b) * r * 1.06, -tall * 0.24, Math.cos(b) * r * 1.06],
          0.011 * h,
          [0xe5222e, 0x35b6ee, 0x35b95a][i % 3],
        ),
      );
    }
    put(geos, at.add(new V(0, tall * 0.4, 0)), back);
  } else {
    const wizard = id === "wizard";
    // Brim and crown in one turn of the wheel.
    const outline = wizard
      ? [
          [0.15, 0.0],
          [0.148, 0.007],
          [0.078, 0.012],
          [0.07, 0.03],
          [0.05, 0.1],
          [0.026, 0.18],
          [0.001, 0.26],
        ]
      : [
          [0.15, 0.004],
          [0.148, 0.011],
          [0.082, 0.008],
          [0.078, 0.03],
          [0.072, 0.075],
          [0.058, 0.096],
          [0.03, 0.09],
          [0.001, 0.084],
        ];
    const hat = new THREE.LatheGeometry(
      outline.map(([r, up]) => new THREE.Vector2(r * h, up * h)),
      44,
    );
    const p = hat.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, up, d] = [p.getX(i) / h, p.getY(i) / h, p.getZ(i) / h];
      const brim = Math.max(0, Math.hypot(x, d) - 0.085) / 0.065;
      if (wizard) {
        // Past its best: it flops over at the end.
        const flop = Math.max(0, up - 0.1);
        p.setXYZ(
          i,
          (x + flop * flop * 2.2) * h,
          (up - brim * 0.008) * h,
          (d - flop * 0.25) * h,
        );
      } else {
        const curl = brim * (x / 0.15) ** 2 * 0.05;
        p.setY(i, (up + curl - brim * (d / 0.15) ** 2 * 0.02) * h);
        p.setX(
          i,
          x * h * (1 - 0.12 * brim) * (up > 0.06 && brim === 0 ? 0.84 : 1),
        );
      }
    }
    hat.computeVertexNormals();
    const under = hat.clone();
    under.setIndex(Array.from(under.index!.array).reverse());
    under.computeVertexNormals();
    const geos = [k.add(hat, hex), k.add(under, dim(hex))];
    geos.push(
      k.tube(
        [0, 0.022 * h, 0],
        0.082 * h,
        0.02 * h,
        wizard ? GOLD : 0xfff4e0,
        0.079 * h,
      ),
    );
    if (wizard) {
      for (const [x, up, r] of [
        [-0.024, 0.085, 0.018],
        [0.028, 0.06, 0.013],
        [0.01, 0.14, 0.013],
      ]) {
        const s = flat(star(r * h), 0.004 * h, 0);
        s.rotateX(-0.25);
        s.translate(x * h, up * h, (0.07 - up * 0.26) * h);
        geos.push(k.add(s, GOLD));
      }
    }
    put(geos, at.add(new V(0, -0.014 * h, -0.004 * h)), back);
  }
  return k.build();
}

function onEyes(id: WearId, dog: Dog, hex: number): THREE.Group {
  const k = new Kit().of("shiny");
  const {eye, head, h} = dog.frame;
  const r = Math.min(eye.r * 1.55, eye.x * 0.8);
  const out = eye.z + eye.r * 1.15 + 0.012 * h;
  const shape = id === "stars" ? star : id === "hearts" ? heart : disc;
  const size = id === "round" ? 1 : 1.18;
  const lens = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex).lerp(new THREE.Color(0xffffff), 0.55),
    transparent: true,
    opacity: 0.34,
    roughness: 0.06,
  });
  const glass = new THREE.Group();
  for (const s of [-1, 1]) {
    const rim = shape(r * size * 1.14);
    rim.holes.push(new THREE.Path(shape(r * size * 0.86).getPoints(10)));
    const turn = new THREE.Euler(-0.06, s * 0.3, 0);
    const at = new V(s * eye.x * 1.06, eye.y + r * 0.16, out);
    put([k.add(flat(rim, 0.006 * h, 0.002 * h), hex)], at, turn);
    const pane = new THREE.Mesh(flat(shape(r * size * 0.9), 0.001, 0), lens);
    pane.position.copy(at);
    pane.rotation.copy(turn);
    glass.add(pane);
    const arm = new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(
        new V(s * (eye.x + r * 1.05), eye.y + r * 0.2, out - 0.01 * h),
        new V(s * (eye.x + r * 1.5), eye.y + r * 0.35, out - 0.05 * h),
        new V(s * 0.115 * h, eye.y + r * 0.6, head[2] - 0.01 * h),
      ),
      10,
      0.005 * h,
      8,
    );
    k.add(arm, hex);
  }
  k.add(
    new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(
        new V(-(eye.x - r * 0.95), eye.y + r * 0.3, out + r * 0.15),
        new V(0, eye.y + r * 1.0, out + r * 0.7),
        new V(eye.x - r * 0.95, eye.y + r * 0.3, out + r * 0.15),
      ),
      12,
      0.0058 * h,
      8,
    ),
    hex,
  );
  const group = k.build();
  group.add(glass);
  return group;
}

function onNeck(
  id: WearId,
  dog: Dog,
  tape: Tape,
  hex: number,
  spot: number | null,
): THREE.Group {
  const k = new Kit();
  const {joints} = dog.frame;
  const a = new V(...joints.neck.at);
  const b = new V(...joints.head.at);
  const grip: Grip =
    spot === null
      ? {
          mid: a.clone().lerp(b, 0.54),
          axis: b.clone().sub(a).normalize(),
          on: ["neck", "chest", "head", "body"],
        }
      : tape.grip(spot);
  const {mid, axis} = grip;
  const loop = tape.fit(grip, 0.014 * dog.frame.h);
  const [front] = loop;
  // Smaller round a leg than round a tummy.
  const h =
    spot === null
      ? dog.frame.h
      : dog.frame.h *
        THREE.MathUtils.clamp(
          front.distanceTo(mid) / (0.12 * dog.frame.h),
          0.5,
          1.2,
        );
  const out = front.clone().sub(mid).normalize();
  // Things on the front hang down it, and lean out as far as the chest does.
  const lean = new THREE.Euler(
    -Math.max(0, Math.atan2(-out.y, Math.max(0.2, Math.hypot(out.x, out.z)))) *
      0.55,
    Math.atan2(out.x, out.z + 1e-4),
    0,
    "YXZ",
  );
  if (spot !== null && Math.abs(out.y) > 0.7 && out.y > 0) {
    lean.set(-1.2, 0, 0);
  }
  if (id === "pearls") {
    k.of("shiny");
    const path = new THREE.CatmullRomCurve3(loop, true);
    const n = 30;
    for (const p of path.getSpacedPoints(n).slice(0, n)) {
      const low = Math.max(0, p.clone().sub(mid).normalize().dot(out));
      p.addScaledVector(UP, -low * low * 0.03 * h);
      k.ball([p.x, p.y, p.z], 0.0165 * h, hex);
    }
  } else if (id === "bandana") {
    band(k, loop, axis, 0.045 * h, 0.012 * h, hex);
    const s = new THREE.Shape();
    const w = 0.105 * h;
    s.moveTo(-w, 0);
    s.quadraticCurveTo(0, 0.018 * h, w, 0);
    s.quadraticCurveTo(w * 0.35, -w * 0.9, 0, -w * 1.5);
    s.quadraticCurveTo(-w * 0.35, -w * 0.9, -w, 0);
    const cloth = flat(s, 0.004 * h, 0.002 * h);
    const p = cloth.attributes.position;
    // Wrapped round the front of the chest.
    for (let i = 0; i < p.count; i++) {
      p.setZ(i, p.getZ(i) - (p.getX(i) / w) ** 2 * 0.055 * h);
    }
    cloth.computeVertexNormals();
    const geos = [k.add(cloth, hex)];
    for (const [x, y] of [
      [-0.05, -0.022],
      [0, -0.03],
      [0.05, -0.022],
      [-0.026, -0.064],
      [0.026, -0.064],
      [0, -0.1],
    ]) {
      geos.push(
        k.ball(
          [x * h, y * h, 0.006 * h - ((x * h) / w) ** 2 * 0.055 * h],
          [0.0095 * h, 0.0095 * h, 0.003 * h],
          0xffffff,
        ),
      );
    }
    put(geos, front.clone().addScaledVector(out, 0.014 * h), lean);
  } else if (id === "tag") {
    band(k, loop, axis, 0.05 * h, 0.012 * h, hex);
    // Stitched along both edges.
    const path = new THREE.CatmullRomCurve3(loop, true);
    for (const p of path.getSpacedPoints(40).slice(0, 40)) {
      p.addScaledVector(p.clone().sub(mid).normalize(), 0.0105 * h);
      for (const s of [-1, 1]) {
        const q = p.clone().addScaledVector(axis, s * 0.0155 * h);
        k.ball([q.x, q.y, q.z], 0.0042 * h, 0xffffff);
      }
    }
    // A bone with its name on, hung from a ring.
    k.of("metal");
    const hang = -0.05 * h;
    const geos = [
      k.ring([0, -0.016 * h, 0], 0.014 * h, 0.0038 * h, GOLD),
      k.box([0, hang, 0], [0.075 * h, 0.03 * h, 0.014 * h], GOLD, 0.005 * h),
    ];
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        geos.push(
          k.ball(
            [x * 0.038 * h, hang + y * 0.0145 * h, 0],
            [0.02 * h, 0.02 * h, 0.009 * h],
            GOLD,
          ),
        );
      }
    }
    put(geos, front.clone().addScaledVector(out, 0.024 * h), lean);
    // The buckle is round at the side, where it shows.
    const at = loop[7];
    const off = at.clone().sub(mid).normalize();
    const along = new V().crossVectors(axis, off).normalize();
    const turn = new THREE.Euler().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(along, axis.clone().normalize(), off),
    );
    const [w, tall, bar] = [0.026 * h, 0.034 * h, 0.009 * h];
    put(
      [
        k.box([-w, 0, 0], [bar, tall * 2, bar], GOLD, bar * 0.3),
        k.box([w, 0, 0], [bar, tall * 2, bar], GOLD, bar * 0.3),
        k.box([0, tall, 0], [w * 2, bar, bar], GOLD, bar * 0.3),
        k.box([0, -tall, 0], [w * 2, bar, bar], GOLD, bar * 0.3),
        k.box([w * 0.1, 0, bar * 0.4], [w * 2, bar * 0.7, bar], GOLD, 0.001),
      ],
      at.clone().addScaledVector(off, 0.014 * h),
      turn,
    );
  } else {
    band(k, loop, axis, 0.032 * h, 0.011 * h, id === "bowtie" ? dim(hex) : hex);
    const at = front.clone().addScaledVector(out, 0.022 * h);
    if (id === "bowtie") {
      put(bow(k, 0.1 * h, hex, false), at, lean);
    } else {
      k.of("metal");
      const r = 0.027 * h;
      const geos = [
        k.ring([0, 0, 0], 0.009 * h, 0.003 * h, GOLD),
        k.ball([0, -r - 0.006 * h, 0], r, GOLD),
        k.ring(
          [0, -r - 0.004 * h, 0],
          r,
          0.0035 * h,
          dim(GOLD, 0.6),
          Math.PI / 2,
        ),
      ];
      put(geos, at, lean);
      const studs = new THREE.CatmullRomCurve3(loop, true).getSpacedPoints(14);
      studs.slice(1, 14).forEach(p => {
        const off = p.clone().sub(mid).normalize();
        p.addScaledVector(off, 0.012 * h);
        k.ball([p.x, p.y, p.z], 0.0068 * h, GOLD);
      });
    }
  }
  const it = k.build();
  it.userData.ring = {mid: mid.clone(), axis, loop} satisfies Ring;
  return it;
}

function onBack(id: WearId, dog: Dog, tape: Tape, hex: number): THREE.Group {
  const k = new Kit();
  const {half} = dog.frame;
  const body: Array<Bone> = ["body", "chest", "root", "neck"];
  const high = (z: number): number => tape.top(0, z, 0.04, 0.85, body);
  if (id === "wings") {
    for (const s of [-1, 1]) {
      const geos: Array<THREE.BufferGeometry> = [];
      // Three rows of feathers, the longest at the back.
      for (const [n, long, z, tone] of [
        [6, 0.3, 0, 0.86],
        [5, 0.21, 0.012, 0.94],
        [4, 0.12, 0.024, 1],
      ]) {
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1);
          const len =
            long * (0.62 + 0.38 * Math.sin((0.25 + u * 0.7) * Math.PI));
          const f = new THREE.SphereGeometry(1, 14, 8);
          f.scale(len / 2, 0.026 + 0.012 * (1 - u), 0.009);
          f.translate(len / 2, 0, 0);
          f.rotateZ(1.25 - u * 1.65);
          f.translate(0.012, 0.03, z - u * 0.008);
          if (s < 0) {
            f.scale(-1, 1, 1);
            f.setIndex(Array.from(f.index!.array).reverse());
          }
          f.computeVertexNormals();
          geos.push(k.add(f, dim(hex, tone)));
        }
      }
      const z = half * 0.55;
      put(
        geos,
        new V(s * 0.03, high(z) - 0.02, z),
        new THREE.Euler(-0.35, s * 0.7, 0),
      );
    }
    return k.build();
  }
  // A cape lies along the back and hangs down off the end and both sides.
  const [rows, cols] = [18, 22];
  const at: Array<number> = [];
  const index: Array<number> = [];
  const [z0, z1] = [half * 0.98, -half * 1.15];
  const girth = tape
    .loop(
      {
        mid: new V(0, dog.frame.joints.body.at[1], 0),
        axis: new V(0, 0, 1),
        on: body,
      },
      half * 0.5,
      0.7,
    )
    .reduce((m, p) => Math.max(m, p.x), 0);
  for (let i = 0; i <= rows; i++) {
    const u = i / rows;
    const z = z0 + (z1 - z0) * u;
    const top = high(z) + 0.012;
    const wide = girth * (0.6 + 0.62 * Math.min(1, u * 1.7)) + 0.012;
    const drop = 0.04 + 0.21 * Math.min(1, u * 1.35);
    for (let j = 0; j <= cols; j++) {
      const t = (j / cols) * 2 - 1;
      const a = Math.abs(t);
      const fold = Math.sin(t * 16) * 0.008 * u * a;
      at.push(
        Math.sin(Math.min(1, a * 1.25) * 1.5) * Math.sign(t) * (wide + fold),
        top - drop * a ** 2.6 * 1.35 + Math.sin(t * 16) * 0.004 * u,
        z - fold - (1 - a) * 0.02 * u,
      );
    }
  }
  const w = cols + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const p = i * w + j;
      index.push(p, p + 1, p + w, p + w, p + 1, p + w + 1);
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  cloth.setIndex(index);
  cloth.computeVertexNormals();
  if (cloth.attributes.normal.getY(Math.floor(cols / 2)) < 0) {
    cloth.setIndex(index.slice().reverse());
    cloth.computeVertexNormals();
  }
  const lining = cloth.clone();
  lining.setIndex(Array.from(lining.index!.array).reverse());
  lining.computeVertexNormals();
  k.add(cloth, hex);
  k.add(lining, dim(hex, 0.6));
  const badge = flat(star(0.062), 0.004, 0.002);
  badge.rotateX(-Math.PI / 2);
  badge.translate(0, high(-half * 0.1) + 0.02, -half * 0.1);
  k.add(badge, GOLD);
  const a = new V(...dog.frame.joints.neck.at);
  const axis = new V(...dog.frame.joints.head.at).sub(a).normalize();
  const loop = tape.loop(
    {mid: a, axis, on: ["neck", "chest", "body"]},
    0.03,
    1,
    true,
  );
  band(k, loop, axis, 0.035, 0.012, hex);
  k.of("metal").ball([loop[0].x, loop[0].y, loop[0].z + 0.012], 0.021, GOLD);
  return k.build();
}

function onWaist(
  dog: Dog,
  tape: Tape,
  hex: number,
  spot: number | null,
): THREE.Group {
  const k = new Kit();
  const {half, joints} = dog.frame;
  const grip: Grip =
    spot === null
      ? {
          mid: new V(0, joints.body.at[1], -half * 0.05),
          axis: new V(0, 0, 1),
          on: ["body", "chest", "root"],
        }
      : tape.grip(spot);
  const {mid, axis} = grip;
  const loop = tape.fit(grip, 0.035);
  const s = THREE.MathUtils.clamp(loop[0].distanceTo(mid) / 0.16, 0.5, 1);
  band(k, loop, axis, 0.05, 0.012, dim(hex));
  // Net, in three frilly layers sticking straight out.
  const path = new THREE.CatmullRomCurve3(loop, true);
  const n = 140;
  const ring = path.getSpacedPoints(n);
  for (const [long, z, tone] of [
    [0.115, -0.02, 0.8],
    [0.135, 0, 1],
    [0.105, 0.02, 0.92],
  ]) {
    const at: Array<number> = [];
    const index: Array<number> = [];
    for (let i = 0; i <= n; i++) {
      const p = ring[i % n];
      const out = p.clone().sub(mid);
      out.addScaledVector(axis, -out.dot(axis)).normalize();
      for (const u of [0, 0.5, 1]) {
        const frill = Math.sin(i * 1.35) * 0.017 * u;
        const v = p
          .clone()
          .addScaledVector(out, long * u * s)
          .addScaledVector(axis, (z * (1 + u) + frill) * s);
        at.push(v.x, v.y, v.z);
      }
      if (i < n) {
        for (const q of [0, 1]) {
          const b = i * 3 + q;
          index.push(b, b + 1, b + 3, b + 3, b + 1, b + 4);
        }
      }
    }
    for (const way of [index, index.slice().reverse()]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
      g.setIndex(way);
      g.computeVertexNormals();
      k.add(g, dim(hex, tone));
    }
  }
  const it = k.build();
  it.userData.ring = {mid: mid.clone(), axis, loop} satisfies Ring;
  return it;
}

function onFeet(
  dog: Dog,
  tape: Tape,
  hex: number,
  paws = dog.frame.paws,
): THREE.Group {
  const k = new Kit().of("shiny");
  const {pawSize: s} = dog.frame;
  for (const [x, , paw] of paws) {
    const foot = tape.foot(x, paw + 0.02, 0.054 * s);
    const {r, z, long} = foot;
    const lean = foot.leg - z;
    const boot = new THREE.LatheGeometry(
      [
        [0.001, 0.004],
        [r * 1.1, 0.004],
        [r * 1.24, r * 0.35],
        [r * 1.16, r * 1.0],
        [r * 1.0, r * 1.5],
        [r * 1.0, r * 2.1],
        [r * 0.86, r * 2.1],
      ].map(([a, b]) => new THREE.Vector2(a, b)),
      28,
    );
    const p = boot.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const low = Math.max(0, 1 - p.getY(i) / (r * 1.6));
      p.setZ(
        i,
        p.getZ(i) * long * (1 + low * 0.14) + low * r * 0.06 + (1 - low) * lean,
      );
    }
    boot.computeVertexNormals();
    boot.translate(x, 0, z);
    k.add(boot, hex);
    const rim = new THREE.TorusGeometry(r * 0.97, r * 0.13, 10, 36);
    rim.rotateX(Math.PI / 2);
    rim.scale(1, 1, long);
    rim.translate(x, r * 2.08, z + lean);
    k.add(rim, dim(hex, 0.8));
    k.ball(
      [x, 0.008, z + r * 0.06],
      [r * 1.3, 0.014, r * 1.45 * long],
      dim(hex, 0.55),
    );
  }
  return k.build();
}

function onTail(dog: Dog, tape: Tape, hex: number): THREE.Group {
  const k = new Kit();
  const at = new V(...dog.frame.joints.tail1.at);
  const s = 0.115 * dog.frame.h;
  put(
    bow(k, s, hex, true),
    at.setY(
      // Over all of the tail, since a fluffy one comes back over itself.
      tape.top(
        0,
        at.z,
        0.02,
        0.9,
        BONES.filter(b => b.startsWith("tail")),
      ) + 0.006,
    ),
    new THREE.Euler(-0.9, 0, 0),
  );
  return k.build();
}

const HOLD: Record<Slot, Bone> = {
  head: "head",
  eyes: "head",
  neck: "neck",
  back: "chest",
  waist: "body",
  feet: "root",
  tail: "tail1",
};

/** One thing it has on. `spot` is the point of the dog it was put on, or null
 *  for something that went where such things usually go. */
export interface Worn {
  readonly id: WearId;
  hex: number;
  spot: number | null;
  it: THREE.Group;
}

/** What it is, what colour, and where, to be put on again. */
export type Outfit = readonly [id: WearId, hex: number, spot: number | null];

/** Whatever goes round things, rather than on them. */
const isRing = (slot: Slot): boolean => slot === "neck" || slot === "waist";

const slotOf = (id: WearId): Slot => WEAR.find(w => w.id === id)!.slot;

/** More than this and an old tablet would begin to feel it. */
const MOST = 30;

/** What one dog has got on. */
export class Wardrobe {
  private readonly on: Array<Worn> = [];
  /** The one put on or moved last, which is the one a swatch colours in. */
  latest: Worn | null = null;
  private readonly tape: Tape;

  constructor(private readonly dog: Dog) {
    this.tape = new Tape(dog);
  }

  wearing(id: WearId): boolean {
    return this.on.some(w => w.id === id);
  }

  list(): Array<Outfit> {
    return this.on.map(({id, hex, spot}) => [id, hex, spot]);
  }

  /** On, in its usual place, if there was not one; and if there was, off. */
  toggle(id: WearId, hex: number): boolean {
    const mine = this.on.filter(w => w.id === id);
    if (mine.length) {
      mine.forEach(w => this.remove(w));
      return false;
    }
    this.on
      .filter(w => w.spot === null && slotOf(w.id) === slotOf(id))
      .forEach(w => this.remove(w));
    this.add(id, hex, null);
    return true;
  }

  /** On, wherever you like. */
  add(id: WearId, hex: number, spot: number | null): Worn {
    if (this.on.length >= MOST) {
      this.remove(this.on[0]);
    }
    const worn = {id, hex, spot, it: new THREE.Group()};
    this.on.push(worn);
    this.make(worn);
    this.latest = worn;
    return worn;
  }

  move(worn: Worn, spot: number): void {
    if (worn.spot === spot) {
      return;
    }
    const loose = worn.spot !== null;
    worn.spot = spot;
    this.latest = worn;
    if (loose && !isRing(slotOf(worn.id))) {
      this.stick(worn);
    } else {
      this.make(worn);
    }
  }

  remove(worn: Worn): void {
    this.strip(worn);
    this.on.splice(this.on.indexOf(worn), 1);
    this.tie();
    if (this.latest === worn) {
      this.latest = this.on[this.on.length - 1] ?? null;
    }
  }

  recolour(hex: number): void {
    if (this.latest) {
      this.latest.hex = hex;
      this.make(this.latest);
    }
  }

  /** The hair has changed, so none of it fits as it did. */
  refit(): void {
    this.on.forEach(worn => this.make(worn));
  }

  clear(): void {
    [...this.on].forEach(worn => this.remove(worn));
  }

  /** Tells the dog what is tied round it. */
  private tie(): void {
    this.dog.cinch(this.on.flatMap(w => (w.it.userData.ring as Ring) ?? []));
  }

  /** Whichever of them a finger is on. */
  under(ray: THREE.Raycaster): Worn | null {
    const [hit] = ray.intersectObjects(
      this.on.map(w => w.it),
      true,
    );
    for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) {
      const worn = this.on.find(w => w.it === o);
      if (worn) {
        return worn;
      }
    }
    return null;
  }

  /** The one put on closest to a point of the dog, if it is as near as a
   *  finger is wide: crowns and collars have a hole where you would hold them. */
  near(spot: number): Worn | null {
    const {at} = this.tape.place(spot, 0.85);
    let best: Worn | null = null;
    // More than from one point to the next, since the dog breathes in between.
    let first = 0.12;
    for (const worn of this.on) {
      if (worn.spot !== null) {
        const d = this.tape.place(worn.spot, 0.85).at.distanceTo(at);
        if (d < first) {
          first = d;
          best = worn;
        }
      }
    }
    return best;
  }

  private strip(worn: Worn): void {
    worn.it.removeFromParent();
    worn.it.traverse(o => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
  }

  private make(worn: Worn): void {
    this.strip(worn);
    const {dog, tape} = this;
    tape.fresh();
    const {id, hex, spot} = worn;
    const slot = slotOf(id);
    worn.it =
      slot === "head"
        ? onHead(id, dog, tape, hex)
        : slot === "eyes"
          ? onEyes(id, dog, hex)
          : slot === "neck"
            ? onNeck(id, dog, tape, hex, spot)
            : slot === "back"
              ? onBack(id, dog, tape, hex)
              : slot === "waist"
                ? onWaist(dog, tape, hex, spot)
                : slot === "feet"
                  ? onFeet(
                      dog,
                      tape,
                      hex,
                      spot === null ? undefined : [[0, 0, 0]],
                    )
                  : onTail(dog, tape, hex);
    if (spot !== null && !isRing(slot)) {
      this.stick(worn);
      return;
    }
    // Everything is made where it goes on a dog standing still, so it is
    // moved back by where the bone that carries it stands.
    this.hang(worn, spot === null ? HOLD[slot] : tape.boneOf(spot));
    this.tie();
  }

  private hang(worn: Worn, bone: Bone): void {
    const [x, y, z] = this.dog.frame.joints[bone].at;
    worn.it.position.sub(new V(x, y, z));
    this.dog.bones[bone].add(worn.it);
  }

  /** Takes something made for its usual place and stands it on another. */
  private stick(worn: Worn): void {
    const {tape, dog} = this;
    const slot = slotOf(worn.id);
    const {at, out} = tape.place(worn.spot!, 0.85);
    // Its own middle, and which way up it is: glasses and tail bows lie flat
    // on their backs, and everything else stands on its bottom.
    worn.it.position.set(0, 0, 0);
    worn.it.quaternion.identity();
    worn.it.removeFromParent();
    const box = new THREE.Box3().setFromObject(worn.it);
    const mid = box.getCenter(new V());
    const flatOn = slot === "eyes" || worn.id === "bow";
    if (flatOn) {
      const {eye} = dog.frame;
      mid.z =
        slot === "eyes" ? eye.z : box.min.z + (box.max.z - box.min.z) * 0.2;
    } else {
      mid.y = box.min.y + (slot === "head" ? 0.012 : 0.004);
    }
    // A band touches with its middle and not with its two ends.
    const under = worn.it.userData.under as number | undefined;
    if (under !== undefined) {
      mid.y = under;
    }
    // Upright if it can be, and facing the way the dog does if it cannot.
    const steep = Math.abs(flatOn ? out.y : out.z) > 0.85;
    const other = flatOn
      ? steep
        ? new V(0, 0, -Math.sign(out.y))
        : new V(0, 1, 0)
      : steep
        ? new V(0, -Math.sign(out.z), 0)
        : new V(0, 0, 1);
    const side = flatOn
      ? new V().crossVectors(other, out).normalize()
      : new V().crossVectors(out, other).normalize();
    const basis = flatOn
      ? new THREE.Matrix4().makeBasis(
          side,
          new V().crossVectors(out, side),
          out,
        )
      : new THREE.Matrix4().makeBasis(
          side,
          out,
          new V().crossVectors(side, out),
        );
    worn.it.quaternion.setFromRotationMatrix(basis);
    const size = box.getSize(new V());
    const r = Math.min(size.x / 2, 0.075 * dog.frame.h);
    if (under === undefined) {
      at.addScaledVector(out, -tape.sink(at, out, r));
    }
    worn.it.position.copy(at).sub(mid.applyQuaternion(worn.it.quaternion));
    this.hang(worn, tape.boneOf(worn.spot!));
  }
}
