import * as THREE from "three";
import {PEARSE_STREET, STREET, STREETS} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial, townPaint} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {planter} from "./outside";
import {seats} from "./seats";
import {stems} from "./stems";
import {type Streets, kerbOn} from "./streets";
import {drum} from "./trimmings";

// Pearse Street, the Long Quay and round Market Square: what is painted on the road, and what
// stands along the kerb. How wide they are is in STREETS.kerbs. The bays are
// empty, as they are in the car parks. Off Street View, October 2025.

type Pair = readonly [number, number];

/** A spot on the line between the lanes; the way that runs; and how far out the
 *  kerb is, on the side that was asked for. */
interface Mark {
  x: number;
  z: number;
  ux: number;
  uz: number;
  kerb: number;
}

/** Goes along the line of a street, as it was measured, from beside one place
 *  to beside another. */
function along(
  road: string,
  side: number,
  from: Pair,
  to: Pair,
): {long: number; at: (s: number) => Mark} {
  const {line} = STREETS.kerbs.find(k => k.road === road && k.side === side)!;
  const legs = line.slice(1).map((b, k) => {
    const a = line[k];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return {a, long, ux: (b[0] - a[0]) / long, uz: (b[1] - a[1]) / long};
  });
  /** How far along the whole of it the nearest place to a spot is. */
  const gone = ([x, z]: Pair): number => {
    let best = Infinity;
    let found = 0;
    let before = 0;
    for (const {a, long, ux, uz} of legs) {
      const s = THREE.MathUtils.clamp(
        (x - a[0]) * ux + (z - a[1]) * uz,
        0,
        long,
      );
      const off = Math.hypot(a[0] + ux * s - x, a[1] + uz * s - z);
      if (off < best) {
        best = off;
        found = before + s;
      }
      before += long;
    }
    return found;
  };
  const [first, last] = [gone(from), gone(to)];
  return {
    long: last - first,
    at: s => {
      let left = first + s;
      let k = 0;
      while (k + 1 < legs.length && left > legs[k].long) {
        left -= legs[k].long;
        k++;
      }
      const {a, ux, uz} = legs[k];
      const [x, z] = [a[0] + ux * left, a[1] + uz * left];
      return {x, z, ux, uz, kerb: kerbOn(line, x, z)?.out ?? a[2]};
    },
  };
}

export function buildPearseStreet(streets: Streets): THREE.Group {
  const P = PEARSE_STREET;
  const paint = new MeshBuilder({castShadow: false});
  paint.bare(0.8);
  const white = new THREE.Color(STREET.paint);
  const yellow = new THREE.Color(P.yellow);

  /** A painted line from one spot to another, laid a bit at a time so that it
   *  goes over every rise in the road and never under one. */
  const stripe = (
    [ax, az]: Pair,
    [bx, bz]: Pair,
    wide: number,
    color: THREE.Color,
    proud = P.proud,
  ): void => {
    const long = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(long / P.piece));
    const nx = ((-(bz - az) / long) * wide) / 2;
    const nz = (((bx - ax) / long) * wide) / 2;
    const at = (k: number, side: number): THREE.Vector3 => {
      const x = ax + ((bx - ax) * k) / n + nx * side;
      const z = az + ((bz - az) * k) / n + nz * side;
      return new THREE.Vector3(x, streets.top(x, z) + proud, z);
    };
    for (let k = 0; k < n; k++) {
      paint.quad(at(k, -1), at(k + 1, -1), at(k + 1, 1), at(k, 1), UP, color);
    }
  };
  /** So far out from the middle, and so far on along the street. */
  const out = (m: Mark, side: number, far: number, on = 0): Pair => [
    m.x - m.uz * side * far + m.ux * on,
    m.z + m.ux * side * far + m.uz * on,
  ];

  for (const {road, side, from, to, wide, deep, slant, closed} of P.bays) {
    const {long, at} = along(road, side, from, to);
    const count = Math.max(1, Math.round(long / wide));
    const {gap, line} = P;
    for (let k = 0; k <= count; k++) {
      const m = at((long * k) / count);
      stripe(
        out(m, side, m.kerb - gap),
        out(m, side, m.kerb - deep, -slant * deep),
        line,
        white,
      );
      // Parked along the kerb, there is a line down the outside of them too.
      if (closed && k < count) {
        const next = at((long * (k + 1)) / count);
        stripe(
          out(m, side, m.kerb - deep),
          out(next, side, next.kerb - deep),
          line,
          white,
        );
      }
    }
  }

  // The ones that are blue all over are for whoever cannot walk far.
  const blue = new THREE.Color(P.blue);
  for (const {road, side, from, to, deep} of P.blues) {
    const {long, at} = along(road, side, from, to);
    const n = Math.ceil(long / 0.5);
    for (let k = 0; k < n; k++) {
      const m = at((long * (k + 0.5)) / n);
      stripe(
        out(m, side, m.kerb - P.gap),
        out(m, side, m.kerb - deep),
        long / n + 0.01,
        blue,
        P.proud / 2,
      );
    }
  }

  // Yellow boxes nobody is to stop in, crossed all over.
  for (const {corners, every} of P.boxes) {
    const [a, b, c, d] = corners;
    const spot = (u: number, v: number): Pair => [
      (a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v,
      (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v,
    ];
    corners.forEach((p, k) => stripe(p, corners[(k + 1) % 4], P.edge, yellow));
    const wide = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const tall = Math.hypot(d[0] - a[0], d[1] - a[1]);
    for (let s = every; s < wide + tall; s += every) {
      // Where a line on the slant comes in, and where it goes out again.
      const low = Math.max(0, s - tall);
      const high = Math.min(wide, s);
      const p = [low, s - low] as const;
      const q = [high, s - high] as const;
      if (high - low < 0.3) {
        continue;
      }
      stripe(
        spot(p[0] / wide, p[1] / tall),
        spot(q[0] / wide, q[1] / tall),
        P.line,
        yellow,
      );
      stripe(
        spot(1 - p[0] / wide, p[1] / tall),
        spot(1 - q[0] / wide, q[1] / tall),
        P.line,
        yellow,
      );
    }
  }

  // ---- along the kerb ------------------------------------------------------
  const b = new MeshBuilder({cell: 80});
  b.bare(0.6);
  const random = rng(1601);
  const iron = new THREE.Color(P.iron);
  const teal = new Paint(P.teal, LAYER.planks);
  for (const [x, z] of P.planters) {
    planter(b, new THREE.Vector3(x, streets.top(x, z), z), random);
    stems.add(x, z, 0.7);
  }
  for (const [x, z] of P.bins) {
    const y = streets.top(x, z);
    drum(b, x, y, z, 0.27, 0.27, 0.95, 12, iron);
    drum(b, x, y + 0.95, z, 0.31, 0.16, 0.14, 12, iron);
    stems.add(x, z, 0.32);
  }
  for (const {road, side, from, to, every, back} of P.bollards) {
    const {long, at} = along(road, side, from, to);
    const n = Math.round(long / every);
    for (let k = 0; k <= n; k++) {
      const m = at((long * k) / n);
      const [x, z] = out(m, side, m.kerb + back);
      const y = streets.top(x, z);
      drum(b, x, y - 0.05, z, 0.11, 0.09, 0.25, 10, iron);
      drum(b, x, y + 0.2, z, 0.075, 0.065, 0.7, 10, iron);
      drum(b, x, y + 0.9, z, 0.085, 0.03, 0.12, 10, iron);
      stems.add(x, z, 0.1, y + 1);
    }
  }
  for (const {at, faces, long} of P.benches) {
    bench(b, streets, at, faces, long, teal, iron);
  }
  const group = b.tiles(townMaterial());
  group.add(paint.tiles(townPaint()));
  return group;
}

/** A bench of planks with iron ends, its back to the wall. */
function bench(
  b: MeshBuilder,
  streets: Streets,
  [x, z]: Pair,
  faces: Pair,
  long: number,
  wood: THREE.Color,
  iron: THREE.Color,
): void {
  const y = streets.top(x, z);
  const far = Math.hypot(...faces);
  const [ox, oz] = [faces[0] / far, faces[1] / far];
  /** Along the bench. */
  const [ax, az] = [-oz, ox];
  const put = (
    out: number,
    up: number,
    deep: number,
    tall: number,
    length: number,
    on: number,
    color: THREE.Color,
  ): void =>
    b.box(
      x + ox * out + ax * on,
      y + up,
      z + oz * out + az * on,
      ax,
      az,
      length,
      deep,
      tall,
      color,
    );
  for (const k of [0, 1, 2]) {
    put(0.2 - k * 0.15, 0.42, 0.12, 0.04, long, 0, wood);
    put(-0.22 - k * 0.03, 0.54 + k * 0.13, 0.035, 0.1, long, 0, wood);
  }
  for (const s of [-1, 1]) {
    const on = s * (long / 2 - 0.12);
    put(0.2, 0, 0.06, 0.62, 0.06, on, iron);
    put(-0.22, 0, 0.06, 0.92, 0.06, on, iron);
    put(-0.01, 0.6, 0.48, 0.04, 0.06, on, iron);
  }
  seats.add({x, y: y + 0.46, z}, {x: ox, z: oz}, long);
  for (const s of [-1, 0, 1]) {
    stems.add(
      x + ax * s * long * 0.35,
      z + az * s * long * 0.35,
      0.25,
      y + 0.9,
    );
  }
}
