import * as THREE from "three";
import {MILK_MARKET} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {LAYER} from "../render/surfaces";
import type {Face} from "./frame";
import {slab} from "./openings";
import {pipe} from "./steps";
import {stems} from "./stems";
import type {Streets} from "./streets";
import {drum} from "./trimmings";
import {seats} from "./seats";

// What stands on the pavement outside a pub: tables and chairs, kegs and
// barrels, benches, tubs of flowers. All of it is placed by where it stands on
// the ground and which way it is turned.

const STEEL = new THREE.Color(0x9fa4a8);
const IRON = new THREE.Color(0x222427);

type V = THREE.Vector3;
type Spot = readonly [number, number];

export function inside(
  ring: ReadonlyArray<Spot>,
  x: number,
  z: number,
): boolean {
  let within = false;
  for (let a = 0, c = ring.length - 1; a < ring.length; c = a++) {
    const [ax, az] = ring[a];
    const [cx, cz] = ring[c];
    if (az > z !== cz > z && x < ax + ((z - az) / (cz - az)) * (cx - ax)) {
      within = !within;
    }
  }
  return within;
}

/** The top of what is underfoot, with the brick of Market Square and the
 *  lanes laid over it. That is one level surface, where the paving under it
 *  has a kerb along either side of the street: so it goes over the highest of
 *  what is close by. */
export function underfoot(streets: Streets): (x: number, z: number) => number {
  const {square, proud, smooth} = MILK_MARKET;
  return (x, z) => {
    const here = streets.top(x, z);
    if (!inside(square, x, z)) {
      return here;
    }
    let y = here;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const at = streets.top(
        x + Math.cos(a) * smooth,
        z + Math.sin(a) * smooth,
      );
      y = Math.max(y, Math.min(at, here + 0.16));
    }
    return y + proud;
  };
}

const PETALS = [
  0xd8264f, 0xf2f0ea, 0xe9a23b, 0xb04ac0, 0xe8628f, 0xd93a2b, 0xf0d24a,
];

/** A bunch of flowers: small leaves every way about, and petals among them.
 *  `r` is how far it spreads each way and up. */
export function bunch(
  b: MeshBuilder,
  p: THREE.Vector3Like,
  r: readonly [number, number, number],
  random: () => number,
  bloom = 0.35,
  petals: ReadonlyArray<number> = PETALS,
): void {
  const pair = [0, 1].map(
    () => new THREE.Color(petals[Math.floor(random() * petals.length)]),
  );
  const count = Math.round(40 + 260 * (r[0] * r[1] + r[0] * r[2]));
  for (let k = 0; k < count; k++) {
    const a = random() * Math.PI * 2;
    const h = random() * 2 - 1;
    const w = Math.sqrt(1 - h * h);
    const n = new THREE.Vector3(Math.cos(a) * w, h, Math.sin(a) * w);
    const reach = 0.72 + random() * 0.32;
    const at = new THREE.Vector3(
      p.x + n.x * r[0] * reach,
      p.y + n.y * r[1] * reach,
      p.z + n.z * r[2] * reach,
    );
    const petal = h > -0.5 && random() < bloom;
    const size = petal ? 0.028 + random() * 0.018 : 0.045 + random() * 0.035;
    const s = new THREE.Vector3(-n.z, (random() - 0.5) * 0.9, n.x).normalize();
    const t = new THREE.Vector3().crossVectors(s, n).normalize();
    const color = petal
      ? pair[random() < 0.7 ? 0 : 1]
      : new THREE.Color().setHSL(
          0.24 + random() * 0.08,
          0.42,
          0.2 + 0.16 * random() + 0.07 * h,
          THREE.SRGBColorSpace,
        );
    const corner = (i: number, j: number): V =>
      at
        .clone()
        .addScaledVector(s, i * size)
        .addScaledVector(t, j * size * (petal ? 1 : 1.5))
        .addScaledVector(n, petal ? 0.03 : 0);
    b.quad(
      corner(-1, 0),
      corner(0, -1),
      corner(1, 0),
      corner(0, 1),
      n.clone().setY(n.y + 0.5),
      color,
    );
  }
}

/** Flowers along a sill or over the edge of a box. */
export function trail(
  b: MeshBuilder,
  p: V,
  along: V,
  long: number,
  random: () => number,
  petals?: ReadonlyArray<number>,
): void {
  const n = Math.max(1, Math.round(long / 0.28));
  for (let k = 0; k < n; k++) {
    const t = ((k + 0.5) / n - 0.5) * long;
    const at = p.clone().addScaledVector(along, t);
    at.y += (random() - 0.5) * 0.08;
    bunch(b, at, [0.19, 0.15, 0.19], random, petals ? 0.7 : 0.35, petals);
  }
}

/** A spot `a` to one side and `o` in front of something, turned by `turn`. */
function placing(p: V, turn: number) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return {
    c,
    s,
    at: (a: number, y: number, o: number): V =>
      new THREE.Vector3(p.x + c * a - s * o, p.y + y, p.z + s * a + c * o),
  };
}

export function keg(b: MeshBuilder, p: V): void {
  const dark = STEEL.clone().multiplyScalar(0.6);
  drum(b, p.x, p.y, p.z, 0.17, 0.19, 0.08, 14, STEEL);
  drum(b, p.x, p.y + 0.08, p.z, 0.19, 0.195, 0.12, 14, STEEL);
  drum(b, p.x, p.y + 0.2, p.z, 0.205, 0.205, 0.03, 14, dark);
  drum(b, p.x, p.y + 0.23, p.z, 0.195, 0.195, 0.16, 14, STEEL);
  drum(b, p.x, p.y + 0.39, p.z, 0.205, 0.205, 0.03, 14, dark);
  drum(b, p.x, p.y + 0.42, p.z, 0.195, 0.17, 0.12, 14, STEEL, dark);
}

export function barrel(b: MeshBuilder, p: V): void {
  const oak = new Paint(0x5a4028, LAYER.planks);
  const rows = [0.27, 0.32, 0.345, 0.345, 0.32, 0.27];
  for (let k = 0; k + 1 < rows.length; k++) {
    drum(b, p.x, p.y + k * 0.18, p.z, rows[k], rows[k + 1], 0.18, 16, oak);
  }
  for (const [y, r] of [
    [0.1, 0.305],
    [0.3, 0.342],
    [0.55, 0.342],
    [0.75, 0.305],
  ]) {
    drum(b, p.x, p.y + y, p.z, r, r, 0.045, 16, IRON);
  }
}

/** A barrel cut in half, full of flowers. */
export function tub(b: MeshBuilder, p: V, random: () => number): void {
  const oak = new Paint(0x33291f, LAYER.planks);
  drum(b, p.x, p.y - 0.05, p.z, 0.4, 0.48, 0.6, 16, oak);
  for (const y of [0.08, 0.4]) {
    drum(b, p.x, p.y + y, p.z, 0.47, 0.48, 0.05, 16, IRON);
  }
  bunch(b, {x: p.x, y: p.y + 0.62, z: p.z}, [0.46, 0.26, 0.46], random);
}

export function roundTable(b: MeshBuilder, p: V, top: THREE.Color): void {
  drum(b, p.x, p.y, p.z, 0.22, 0.2, 0.03, 14, IRON);
  drum(b, p.x, p.y + 0.03, p.z, 0.03, 0.03, 0.68, 8, IRON);
  drum(b, p.x, p.y + 0.7, p.z, 0.33, 0.33, 0.035, 18, top);
}

/** A folding chair of wooden slats on iron legs. */
export function foldingChair(
  b: MeshBuilder,
  p: V,
  turn: number,
  wood: THREE.Color,
): void {
  const {c, s, at} = placing(p, turn);
  // They are mostly at a table, with no room to come to it from in front.
  seats.add(at(0, 0.465, 0), {x: -s, z: c}, 0.4).tucked = true;
  for (let k = 0; k < 4; k++) {
    const q = at(0, 0.44, -0.15 + k * 0.1);
    b.box(q.x, q.y, q.z, c, s, 0.4, 0.075, 0.025, wood);
  }
  for (const y of [0.66, 0.78]) {
    const q = at(0, y, -0.21);
    b.box(q.x, q.y, q.z, c, s, 0.4, 0.025, 0.08, wood);
  }
  for (const a of [-0.19, 0.19]) {
    pipe(b, at(a, 0, 0.2), at(a, 0.88, -0.22), 0.012, IRON);
    pipe(b, at(a, 0, -0.2), at(a, 0.46, 0.18), 0.012, IRON);
  }
}

/** The long slatted seats on Market Square. */
export function bench(
  b: MeshBuilder,
  p: V,
  turn: number,
  wood: THREE.Color,
  long = 1.8,
): void {
  const {c, s, at} = placing(p, turn);
  seats.add(at(0, 0.475, 0), {x: -s, z: c}, long);
  for (let k = 0; k < 4; k++) {
    const q = at(0, 0.44, -0.16 + k * 0.12);
    b.box(q.x, q.y, q.z, c, s, long, 0.09, 0.035, wood);
  }
  for (const y of [0.6, 0.73, 0.86]) {
    const q = at(0, y, -0.25);
    b.box(q.x, q.y, q.z, c, s, long, 0.035, 0.09, wood);
  }
  for (const a of [0.12 - long / 2, long / 2 - 0.12]) {
    pipe(b, at(a, 0, 0.22), at(a, 0.44, 0.2), 0.025, IRON);
    pipe(b, at(a, 0, -0.26), at(a, 0.95, -0.27), 0.025, IRON);
    pipe(b, at(a, 0.42, -0.24), at(a, 0.42, 0.24), 0.025, IRON);
    pipe(b, at(a, 0.64, -0.26), at(a, 0.62, 0.22), 0.025, IRON);
    pipe(b, at(a, 0.62, 0.22), at(a, 0.44, 0.22), 0.025, IRON);
  }
}

/** An awning let part of the way out: cloth, a hanging edge, and its box. */
export function awning(
  b: MeshBuilder,
  face: Face,
  u0: number,
  u1: number,
  y: number,
  reach: number,
  drop: number,
  edge: number,
  cloth: THREE.Color,
): void {
  const up = face.out.clone().multiplyScalar(drop).setY(reach);
  const top = [face.at(u0, y, 0.08), face.at(u1, y, 0.08)] as const;
  const low = [
    face.at(u0, y - drop, reach),
    face.at(u1, y - drop, reach),
  ] as const;
  b.quad(low[0], low[1], top[1], top[0], up, cloth);
  const under = cloth.clone().multiplyScalar(0.7);
  const sunk = (p: V): V => p.clone().setY(p.y - 0.015);
  b.quad(
    sunk(low[0]),
    sunk(low[1]),
    sunk(top[1]),
    sunk(top[0]),
    up.clone().negate(),
    under,
  );
  slab(
    b,
    {...face, at: (c, h, o) => face.at(c, h, o + reach)},
    u0,
    y - drop - edge,
    u1,
    y - drop,
    0.015,
    cloth,
  );
  slab(b, face, u0, y, u1, y + 0.16, 0.2, cloth);
}

/** The bright metal chairs that stack. */
export function metalChair(b: MeshBuilder, p: V, turn: number): void {
  const {c, s, at} = placing(p, turn);
  for (let k = 0; k < 4; k++) {
    const q = at(0, 0.44, -0.16 + k * 0.105);
    b.box(q.x, q.y, q.z, c, s, 0.4, 0.07, 0.015, STEEL);
  }
  for (const y of [0.62, 0.72]) {
    const q = at(0, y, -0.23);
    b.box(q.x, q.y, q.z, c, s, 0.42, 0.015, 0.06, STEEL);
  }
  for (const a of [-0.22, 0.22]) {
    pipe(b, at(a, 0, 0.22), at(a, 0.64, 0.18), 0.013, STEEL);
    pipe(b, at(a, 0, -0.24), at(a, 0.8, -0.24), 0.013, STEEL);
    pipe(b, at(a, 0.64, 0.18), at(a, 0.68, -0.24), 0.013, STEEL);
  }
}

/** A round metal table and the chairs about it. */
export function cafeSet(
  b: MeshBuilder,
  p: V,
  turn: number,
  chairs: number,
  lie: (x: number, z: number) => number,
): void {
  roundTable(b, p, STEEL);
  for (let k = 0; k < chairs; k++) {
    const a = turn + (k / chairs) * Math.PI * 2;
    const x = p.x + Math.sin(a) * 0.62;
    const z = p.z - Math.cos(a) * 0.62;
    metalChair(b, new THREE.Vector3(x, lie(x, z), z), a);
  }
}

/** The big black planters down the middle of the lanes. */
export function planter(b: MeshBuilder, p: V, random: () => number): void {
  drum(b, p.x, p.y - 0.05, p.z, 0.62, 0.68, 0.65, 20, IRON);
  drum(b, p.x, p.y + 0.56, p.z, 0.71, 0.71, 0.06, 20, IRON);
  bunch(b, {x: p.x, y: p.y + 0.66, z: p.z}, [0.7, 0.3, 0.7], random);
}

/** A pot, and something leafy in it. */
export function pot(
  b: MeshBuilder,
  p: V,
  size: number,
  glaze: THREE.Color,
  random: () => number,
): void {
  drum(b, p.x, p.y, p.z, size * 0.55, size * 0.8, size, 12, glaze);
  const q = {x: p.x, y: p.y + size * 1.6, z: p.z};
  bunch(b, q, [size * 0.95, size * 0.95, size * 0.95], random, 0.14);
}

/** A basket of flowers on an iron arm out from a wall. */
export function hangingBasket(
  b: MeshBuilder,
  face: Face,
  u: number,
  y: number,
  random: () => number,
): void {
  pipe(b, face.at(u, y, 0), face.at(u, y + 0.15, 0.5), 0.014, IRON);
  pipe(b, face.at(u, y - 0.3, 0), face.at(u, y + 0.05, 0.25), 0.01, IRON);
  const p = face.at(u, y - 0.55, 0.45);
  pipe(b, face.at(u, y + 0.15, 0.45), p, 0.006, IRON);
  drum(b, p.x, p.y, p.z, 0.1, 0.21, 0.2, 12, new Paint(0x4a3a28, LAYER.planks));
  bunch(b, {x: p.x, y: p.y + 0.12, z: p.z}, [0.32, 0.27, 0.32], random, 0.45);
}

/** The lamp at the meeting of the lanes: four lanterns on one post. */
export function lampPost(b: MeshBuilder, p: V, tall: number): void {
  stems.add(p.x, p.z, 0.1, p.y + tall + 0.5);
  drum(b, p.x, p.y, p.z, 0.17, 0.13, 0.9, 12, IRON);
  drum(b, p.x, p.y + 0.9, p.z, 0.075, 0.055, tall - 0.9, 12, IRON);
  const glass = new THREE.Color(0xf4ecd2);
  const lantern = (x: number, y: number, z: number): void => {
    drum(b, x, y, z, 0.09, 0.15, 0.34, 6, glass);
    drum(b, x, y + 0.34, z, 0.18, 0.03, 0.16, 6, IRON);
    drum(b, x, y - 0.05, z, 0.05, 0.1, 0.05, 6, IRON);
  };
  lantern(p.x, p.y + tall, p.z);
  const y = p.y + tall - 0.35;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const x = p.x + Math.cos(a) * 0.52;
    const z = p.z + Math.sin(a) * 0.52;
    pipe(b, p.clone().setY(y - 0.2), new THREE.Vector3(x, y, z), 0.022, IRON);
    lantern(x, y + 0.05, z);
  }
}
