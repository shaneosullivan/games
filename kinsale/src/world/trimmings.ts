import * as THREE from "three";
import {chimneys} from "./chimneys";
import {PALETTE, TRIM} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {LAYER} from "../render/surfaces";

// The small solid things that stop a building being a painted box: gutters
// and the pipes down from them, ridge tiles, chimneys with their pots,
// flowers in boxes, dishes and aerials.

type V = THREE.Vector3Like;

/**
 * A shape carried along a line, the way a cornice is run in plaster. The
 * shape is points measured along `across` and `rise`, in order round its
 * outside; a face goes between each and the next.
 */
export function sweep(
  b: MeshBuilder,
  p: V,
  q: V,
  across: V,
  rise: V,
  shape: ReadonlyArray<readonly [number, number]>,
  color: THREE.Color,
): void {
  const at = (o: V, s: readonly [number, number]): V => ({
    x: o.x + across.x * s[0] + rise.x * s[1],
    y: o.y + across.y * s[0] + rise.y * s[1],
    z: o.z + across.z * s[0] + rise.z * s[1],
  });
  let mx = 0;
  let my = 0;
  for (const s of shape) {
    mx += s[0] / shape.length;
    my += s[1] / shape.length;
  }
  for (let k = 0; k + 1 < shape.length; k++) {
    const a = shape[k];
    const c = shape[k + 1];
    let nx = c[1] - a[1];
    let ny = -(c[0] - a[0]);
    if (nx * ((a[0] + c[0]) / 2 - mx) + ny * ((a[1] + c[1]) / 2 - my) < 0) {
      nx = -nx;
      ny = -ny;
    }
    b.quad(
      at(p, a),
      at(q, a),
      at(q, c),
      at(p, c),
      {
        x: across.x * nx + rise.x * ny,
        y: across.y * nx + rise.y * ny,
        z: across.z * nx + rise.z * ny,
      },
      color,
    );
  }
}

/** An upright round thing: a pot, a post, a pipe. */
export function drum(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  r0: number,
  r1: number,
  height: number,
  sides: number,
  color: THREE.Color,
  lid: THREE.Color | null = color,
): void {
  const slope = (r0 - r1) / Math.max(0.01, height);
  const low: Array<V> = [];
  const high: Array<V> = [];
  const leans: Array<V> = [];
  for (let s = 0; s < sides; s++) {
    const a = (s / sides) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    low.push({x: x + cos * r0, y, z: z + sin * r0});
    high.push({x: x + cos * r1, y: y + height, z: z + sin * r1});
    leans.push({x: cos, y: slope, z: sin});
  }
  b.band(low, high, leans, color);
  if (lid) {
    b.lid(high, lid);
  }
}

/** Half a circle hanging down, for a gutter; turned over it is a ridge. */
export const GUTTER: ReadonlyArray<readonly [number, number]> = [
  [0.01, 0],
  [0.02, -0.06],
  [0.065, -0.09],
  [0.11, -0.06],
  [0.125, 0],
];
export const RIDGE: ReadonlyArray<readonly [number, number]> = [
  [-0.15, -0.09],
  [-0.075, 0.045],
  [0.075, 0.045],
  [0.15, -0.09],
];

const POT = new THREE.Color(PALETTE.pot);
const POT_DARK = new THREE.Color(0x1b1512);

/** How many sides a chimney pot is given. They were a tenth of all the
 *  corners in the town. */
let potSides = 8;
export function potsWith(sides: number): void {
  potSides = sides;
}

/** How far down into the ridge a chimney is stood, metres. */
export const SUNK = 0.55;

/** A chimney: the stack, the courses that step out at its head, a skim of
 *  mortar on top, and a pot for every hearth. */
export function chimney(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  ux: number,
  uz: number,
  length: number,
  width: number,
  height: number,
  color: THREE.Color,
  random: () => number,
): void {
  chimneys.add(x, z, length, width, y + SUNK);
  b.box(x, y, z, ux, uz, length, width, height, color);
  const band = color.clone().multiplyScalar(0.9);
  b.box(x, y + height - 0.26, z, ux, uz, length + 0.1, width + 0.1, 0.12, band);
  b.box(x, y + height - 0.14, z, ux, uz, length + 0.2, width + 0.2, 0.14, band);
  const cap = new Paint(0x8d8a82, LAYER.concrete);
  b.box(x, y + height, z, ux, uz, length + 0.06, width + 0.06, 0.06, cap);
  const pots = potSides ? Math.max(1, Math.round(length / 0.42)) : 0;
  for (let k = 0; k < pots; k++) {
    if (random() < 0.12) {
      continue;
    }
    const t = ((k + 0.5) / pots - 0.5) * length;
    const px = x + ux * t;
    const pz = z + uz * t;
    const tall = 0.34 + random() * 0.32;
    const shade = POT.clone().multiplyScalar(0.8 + random() * 0.5);
    drum(
      b,
      px,
      y + height + 0.05,
      pz,
      0.13,
      0.105,
      tall,
      potSides,
      shade,
      POT_DARK,
    );
    if (potSides < 8) {
      // Without its rim, which needs somebody near to see it.
      continue;
    }
    drum(
      b,
      px,
      y + height + 0.05 + tall - 0.05,
      pz,
      0.135,
      0.135,
      0.05,
      8,
      shade,
      null,
    );
  }
}

const LEAVES = new Paint(0x4b7a2f, LAYER.foliage);
const FLOWERS = [
  0xd8244a, 0xf0567f, 0xf4f0ea, 0x8a3fb0, 0xf0b52a, 0xe8492a,
].map(c => new THREE.Color(c));

/** Leaves spilling over the edge of something, with flowers in them.
 *  `out` points away from the wall. */
export function flowers(
  b: MeshBuilder,
  at: V,
  along: {x: number; z: number},
  out: {x: number; z: number},
  length: number,
  random: () => number,
): void {
  const lumps = Math.max(2, Math.round(length / 0.22));
  const bloom = FLOWERS[Math.floor(random() * FLOWERS.length)];
  const other = FLOWERS[Math.floor(random() * FLOWERS.length)];
  for (let k = 0; k < lumps; k++) {
    const t = ((k + 0.5) / lumps - 0.5) * length;
    const r = 0.13 + random() * 0.07;
    const cx = at.x + along.x * t + out.x * (random() - 0.4) * 0.08;
    const cy = at.y + 0.04 + (random() - 0.5) * 0.08;
    const cz = at.z + along.z * t + out.z * (random() - 0.4) * 0.08;
    // A lump is a squashed eight-sided bead: from the street, a bush.
    const top = {x: cx, y: cy + r, z: cz};
    const low = {x: cx + out.x * 0.05, y: cy - r * 1.5, z: cz + out.z * 0.05};
    for (let s = 0; s < 5; s++) {
      const a0 = (s / 5) * Math.PI * 2;
      const a1 = ((s + 1) / 5) * Math.PI * 2;
      const p0 = {x: cx + Math.cos(a0) * r, y: cy, z: cz + Math.sin(a0) * r};
      const p1 = {x: cx + Math.cos(a1) * r, y: cy, z: cz + Math.sin(a1) * r};
      const m = (a0 + a1) / 2;
      b.tri(top, p0, p1, {x: Math.cos(m), y: 0.9, z: Math.sin(m)}, LEAVES);
      b.tri(low, p0, p1, {x: Math.cos(m), y: -0.5, z: Math.sin(m)}, LEAVES);
    }
    for (let f = 0; f < 4; f++) {
      const u = (random() - 0.5) * 0.24;
      const h = cy + (random() - 0.35) * r * 1.6;
      const d = r * (0.75 + random() * 0.4);
      const s = 0.022 + random() * 0.02;
      const x = cx + along.x * u + out.x * d;
      const z = cz + along.z * u + out.z * d;
      const c = random() < 0.7 ? bloom : other;
      b.quad(
        {x: x - along.x * s, y: h - s, z: z - along.z * s},
        {x: x + along.x * s, y: h - s, z: z + along.z * s},
        {x: x + along.x * s, y: h + s, z: z + along.z * s},
        {x: x - along.x * s, y: h + s, z: z - along.z * s},
        {x: out.x, y: 0.5, z: out.z},
        c,
      );
    }
  }
}

/** A television aerial on a pole, as most stacks still carry. */
export function aerial(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  random: () => number,
): void {
  const metal = new THREE.Color(0x9a9da0);
  const h = 1.3 + random() * 0.9;
  b.box(x, y, z, 1, 0, 0.035, 0.035, h, metal);
  const a = TRIM.transmitter;
  const ux = Math.cos(a);
  const uz = Math.sin(a);
  b.box(
    x + ux * 0.3,
    y + h - 0.12,
    z + uz * 0.3,
    ux,
    uz,
    1.2,
    0.025,
    0.025,
    metal,
  );
  for (let k = 0; k < 7; k++) {
    const t = -0.25 + k * 0.18;
    b.box(
      x + ux * t,
      y + h - 0.11,
      z + uz * t,
      -uz,
      ux,
      0.42 - k * 0.025,
      0.014,
      0.014,
      metal,
    );
  }
}

/** A satellite dish on its bracket, all of them looking the same way. */
export function dish(b: MeshBuilder, at: V, out: {x: number; z: number}): void {
  const grey = new THREE.Color(0xb9bcbe);
  const a = TRIM.satellite;
  const n = {x: Math.cos(a) * 0.88, y: 0.47, z: Math.sin(a) * 0.88};
  const c = {x: at.x + out.x * 0.35, y: at.y, z: at.z + out.z * 0.35};
  b.box(
    at.x + out.x * 0.17,
    at.y - 0.03,
    at.z + out.z * 0.17,
    out.x,
    out.z,
    0.35,
    0.03,
    0.03,
    grey,
  );
  const u = new THREE.Vector3(-n.z, 0, n.x).normalize();
  const w = new THREE.Vector3(n.x, n.y, n.z).cross(u).normalize();
  const sides = 12;
  const back = {x: c.x - n.x * 0.07, y: c.y - n.y * 0.07, z: c.z - n.z * 0.07};
  for (let s = 0; s < sides; s++) {
    const p = (k: number): V => {
      const t = (k / sides) * Math.PI * 2;
      const e = Math.cos(t) * 0.3;
      const f = Math.sin(t) * 0.33;
      return {
        x: c.x + u.x * e + w.x * f,
        y: c.y + w.y * f,
        z: c.z + u.z * e + w.z * f,
      };
    };
    b.tri(back, p(s), p(s + 1), n, grey);
    b.tri(back, p(s), p(s + 1), {x: -n.x, y: -n.y, z: -n.z}, grey);
  }
}
