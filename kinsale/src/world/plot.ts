import * as THREE from "three";
import {MeshBuilder, Paint, UP, vary} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {along} from "./planting";
import {solids} from "./solids";

// Bits and pieces for a plot of land beside a country road: strips of path,
// grassy banks, things that are narrower at the top, and things that nobody
// can walk through. For St Eltin's Cemetery and the Garden of Remembrance.

export type Pair = readonly [number, number];
export type Lie = (x: number, z: number) => number;

/** How a bank is shaped, metres, and what colours the grass on it is. */
export interface Bank {
  tall: number;
  wide: number;
  flat: number;
  grass: number;
  straw: number;
}

/** A strip between two spots, for `lay`. */
export function strip(
  [ax, az]: Pair,
  [bx, bz]: Pair,
  wide: number,
): Array<readonly [number, number, number, number]> {
  const len = Math.hypot(bx - ax, bz - az);
  const nx = (-(bz - az) / len) * (wide / 2);
  const nz = ((bx - ax) / len) * (wide / 2);
  return [
    [ax - nx, az - nz, ax + nx, az + nz],
    [bx - nx, bz - nz, bx + nx, bz + nz],
  ];
}

/** How far a spot is from a line between two others. */
export function off(
  x: number,
  z: number,
  [ax, az]: Pair,
  [bx, bz]: Pair,
): number {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(
    1,
    Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
  );
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

/** Something square that is narrower at the top than at the bottom. */
export function taper(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  [ux, uz]: Pair,
  [w0, t0]: Pair,
  [w1, t1]: Pair,
  tall: number,
  color: THREE.Color,
): void {
  const at = (s: number, t: number, up: 0 | 1): THREE.Vector3 => {
    const w = (up ? w1 : w0) / 2;
    const d = (up ? t1 : t0) / 2;
    return new THREE.Vector3(
      x + ux * s * w - uz * t * d,
      y + up * tall,
      z + uz * s * w + ux * t * d,
    );
  };
  const side = (s0: number, t0_: number, s1: number, t1_: number): void => {
    const [s, t] = [(s0 + s1) / 2, (t0_ + t1_) / 2];
    b.quad(
      at(s0, t0_, 0),
      at(s1, t1_, 0),
      at(s1, t1_, 1),
      at(s0, t0_, 1),
      {x: ux * s - uz * t, y: 0.06, z: uz * s + ux * t},
      color,
    );
  };
  side(-1, -1, 1, -1);
  side(1, -1, 1, 1);
  side(1, 1, -1, 1);
  side(-1, 1, -1, -1);
  b.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), UP, color);
}

/** Keeps people from walking through a square thing. The camera pays it no
 *  heed, or it would jump about all the way down a row of them. */
export function harden(
  x: number,
  z: number,
  [ux, uz]: Pair,
  wide: number,
  deep: number,
  top: number,
): void {
  const ring = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([s, t]) => ({
    x: x + (ux * s * wide) / 2 - (uz * t * deep) / 2,
    z: z + (uz * s * wide) / 2 + (ux * t * deep) / 2,
  }));
  solids.add(ring, top, Infinity, {slim: true});
}

/** Long grass over an old bank, a bit different everywhere along it. */
export function grassBanks(
  b: MeshBuilder,
  lines: ReadonlyArray<ReadonlyArray<Pair>>,
  {tall, wide, flat, grass, straw}: Bank,
  lie: Lie,
  random: () => number,
): void {
  const green = new Paint(grass, LAYER.grass);
  const dry = new Paint(straw, LAYER.grass);
  for (const line of lines) {
    let last: Array<THREE.Vector3> | null = null;
    let n = {x: 0, z: 0};
    const across = (p: THREE.Vector3, end: boolean): Array<THREE.Vector3> => {
      const h = end ? 0.05 : tall * (0.8 + random() * 0.4);
      const at = (o: number, up: number): THREE.Vector3 => {
        const x = p.x + n.x * o;
        const z = p.z + n.z * o;
        return new THREE.Vector3(x, lie(x, z) + up, z);
      };
      return [
        at(-wide / 2, -0.15),
        at(-flat / 2 - 0.35, h * (0.6 + random() * 0.15)),
        at(-flat / 2 + 0.1, h),
        at(flat / 2, h * (0.9 + random() * 0.15)),
        at(wide / 2, -0.15),
      ];
    };
    const [e0, e1] = [line[0], line[line.length - 1]];
    const ends = (p: THREE.Vector3): boolean =>
      [e0, e1].some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 0.01);
    along(line, 1.3, lie, (p, q) => {
      const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      n = {x: -(q.z - p.z) / len, z: (q.x - p.x) / len};
      const from: Array<THREE.Vector3> = last ?? across(p, ends(p));
      const to = across(q, ends(q));
      for (let k = 0; k + 1 < from.length; k++) {
        const paint = vary(random() < 0.3 ? dry : green, random, 0.14);
        const up = new THREE.Vector3()
          .subVectors(to[k], from[k])
          .cross(new THREE.Vector3().subVectors(from[k + 1], from[k]));
        if (up.y < 0) {
          up.negate();
        }
        b.quad(from[k], to[k], to[k + 1], from[k + 1], up.normalize(), paint);
        tufts(b, from[k], to[k + 1], random, paint);
      }
      last = to;
    });
  }
}

/** Blades standing up out of a bank, so that it has no hard edge. */
function tufts(
  b: MeshBuilder,
  p: THREE.Vector3,
  q: THREE.Vector3,
  random: () => number,
  paint: THREE.Color,
): void {
  // A blade stands on end, so it gets less of the sun than the bank does.
  const blade = paint.clone().multiplyScalar(1.9);
  for (let k = 0; k < 12; k++) {
    const m = p.clone().lerp(q, random());
    m.x += (random() - 0.5) * 0.7;
    m.z += (random() - 0.5) * 0.4;
    const a = random() * Math.PI;
    const s = 0.025 + random() * 0.03;
    const [ux, uz] = [Math.cos(a) * s, Math.sin(a) * s];
    const tip = {
      x: m.x + (random() - 0.5) * 0.4,
      y: m.y + 0.14 + random() * random() * 0.6,
      z: m.z + (random() - 0.5) * 0.4,
    };
    const foot = m.y - 0.1;
    // Both sides of it.
    for (const w of [-1, 1]) {
      b.tri(
        {x: m.x - ux * w, y: foot, z: m.z - uz * w},
        {x: m.x + ux * w, y: foot, z: m.z + uz * w},
        tip,
        {x: -uz * w, y: 0.02, z: ux * w},
        blade,
      );
    }
  }
}
