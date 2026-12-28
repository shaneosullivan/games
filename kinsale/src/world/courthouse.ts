import * as THREE from "three";
import {COURTHOUSE} from "../config";
import {MeshBuilder, Paint, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Frame, arched, bar} from "./frame";
import {archway, curvedGable, hipped, sash, slab} from "./openings";
import {bunch} from "./outside";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The Old Courthouse on Market Square, now the museum, off Street View: the
// market house of about 1600 with the front of 1706 put on it. Five brick
// arches on white piers, the end two walled up; slates hung above; and three
// curved Dutch gables along the top. The other three sides are the old rubble
// walls, whitewashed. `u` is north-west along the front, `d` back from it.

export function buildCourthouse(streets: Streets): THREE.Group {
  const C = COURTHOUSE;
  const b = new MeshBuilder();
  b.bare(0.35);
  const random = rng(1706);
  const lie = streets.top;
  const g0 = new Frame(b, C.middle, C.into, 0);
  const W = C.half;
  const step = [-W, 0, W].map(u => g0.at(u, -0.2, 0));
  const foot = Math.max(...step.map(p => lie(p.x, p.z))) + 0.08;
  const f = new Frame(b, C.middle, C.into, foot);
  const D = C.deep;

  const white = new Paint(0xeeeeea, LAYER.pebbledash);
  const smooth = new Paint(0xf0f0ed, LAYER.render);
  const brick = new Paint(C.brick, LAYER.brick);
  const ring = new Paint(0x9c4a35, LAYER.brick);
  const hung = new Paint(C.slate, LAYER.slate);
  const roof = new Paint(0x55585c, LAYER.slate);
  const stone = new Paint(0x8d8a82, LAYER.concrete);
  const black = new THREE.Color(0x1d2024);
  const paint = new THREE.Color(0xf4f4f1);
  const blue = new THREE.Color(0x1d2f6b);
  const low = -2;

  // ---- the arcade ---------------------------------------------------------
  const front = f.face("front", 0);
  const bay = (W * 2) / 5;
  for (let k = 0; k < 5; k++) {
    const m = (k - 2) * bay;
    archway(
      b,
      front,
      m,
      [m - bay / 2, m + bay / 2],
      C.spring,
      C.arch,
      C.brickTop,
      0.65,
      smooth,
      brick,
      low,
    );
    arched(b, "round", front, m, C.spring, C.arch, C.arch, 0.05, ring, 0.32);
    slab(
      b,
      front,
      m - 0.1,
      C.spring + C.arch - 0.02,
      m + 0.1,
      C.spring + C.arch + 0.36,
      0.09,
      stone,
    );
    if (k === 0 || k === 4) {
      arched(
        b,
        "round",
        front,
        m,
        low,
        C.arch,
        C.spring + C.arch - low,
        -0.12,
        white,
      );
      continue;
    }
    // Iron gates; the middle one stands open.
    const bars = 15;
    for (let i = 1; i < bars; i++) {
      const x = -C.arch + (C.arch * 2 * i) / bars;
      if (k === 2 && x > -0.35) {
        continue;
      }
      const top = C.spring + Math.sqrt(C.arch ** 2 - x * x) - 0.04;
      pipe(
        b,
        front.at(m + x, 0.1, -0.3),
        front.at(m + x, top, -0.3),
        0.012,
        black,
      );
    }
    const reach = k === 2 ? -0.35 : C.arch;
    for (const y of [0.15, 1.05, 1.2, C.spring - 0.1]) {
      pipe(
        b,
        front.at(m - C.arch, y, -0.3),
        front.at(m + reach, y, -0.3),
        0.02,
        black,
      );
    }
  }
  // Black caps on the piers, and the black foot of them.
  for (let k = 0; k <= 5; k++) {
    const m = (k - 2.5) * bay;
    const half = bay / 2 - C.arch;
    const u0 = k === 0 ? m : m - half;
    const u1 = k === 5 ? m : m + half;
    slab(
      b,
      front,
      u0 - 0.05,
      C.spring - 0.16,
      u1 + 0.05,
      C.spring,
      0.09,
      black,
    );
    slab(b, front, u0, low, u1, 0.28, 0.05, black);
  }
  // Inside the middle three: a flagged floor, white walls, a blue door.
  const x = bay * 1.5;
  const rear = f.face("front", 3.4);
  bar(b, rear, -x, 0, x, C.brickTop, 0, smooth);
  bar(b, f.face("right", -x), 0.5, 0, 3.4, C.brickTop, 0, smooth);
  bar(b, f.face("left", x), 0.5, 0, 3.4, C.brickTop, 0, smooth);
  f.box(0, 1.7, -0.6, x * 2, 3.6, 0.62, new Paint(0x8b8880, LAYER.flags));
  f.box(0, 2, C.brickTop - 0.3, x * 2, 2.7, 0.1, smooth);
  slab(b, rear, 2.2, 0, 3.2, 2.2, 0.05, blue);
  for (const [u, hue] of [
    [-2.9, 0x7a4a2c],
    [-1.8, 0x5c4a33],
    [0.4, 0x23272c],
  ]) {
    slab(b, rear, u - 0.3, 1.4, u + 0.3, 2.2, 0.04, new THREE.Color(hue));
  }
  slab(b, front, 1.35, 1.35, 1.85, 1.7, 0.04, new THREE.Color(0x24262a));

  // ---- the slates above ---------------------------------------------------
  bar(b, front, -W, C.brickTop, W, C.eave, 0.1, hung);
  slab(b, front, -W, C.brickTop - 0.07, W, C.brickTop, 0.16, ring);
  // Two courses of brick teeth under the gables.
  slab(b, front, -W - 0.05, C.eave - 0.1, W + 0.05, C.eave + 0.1, 0.24, ring);
  for (let u = -W + 0.1; u < W; u += 0.24) {
    slab(b, front, u, C.eave - 0.24, u + 0.11, C.eave - 0.1, 0.2, ring);
  }
  const wall = {
    ...front,
    at: (u: number, y: number, p: number) => front.at(u, y, p + 0.1),
  };
  const sill = C.brickTop + 0.75;
  for (const k of [-2, -1, 1, 2]) {
    sash(b, wall, {
      at: k * bay * 0.97,
      sill,
      wide: 0.95,
      tall: 2.15,
      panes: [3, 6],
      frame: paint,
      rim: 0.09,
      stone: paint,
      ledge: true,
    });
  }
  // The Venetian window in the middle.
  for (const s of [-1, 1]) {
    sash(b, wall, {
      at: s * 0.88,
      sill,
      wide: 0.62,
      tall: 1.95,
      panes: [2, 6],
      frame: paint,
      rim: 0.09,
      stone: paint,
    });
  }
  sash(b, wall, {
    at: 0,
    sill,
    wide: 1.05,
    tall: 2.6,
    panes: [4, 7],
    frame: paint,
    head: "round",
    rim: 0.09,
    stone: paint,
  });
  slab(b, wall, -1.35, sill - 0.13, 1.35, sill, 0.16, paint);

  // ---- the gables ---------------------------------------------------------
  for (const [m, size, lights] of C.gables) {
    const shape = C.curve.map(([w, y]) => [w * size, y * size] as const);
    curvedGable(b, wall, m, C.eave, shape, 0.35, hung, stone);
    for (const u of lights) {
      sash(b, wall, {
        at: m + u,
        sill: C.eave + 0.55,
        wide: 0.62,
        tall: 1.05,
        panes: [3, 4],
        frame: paint,
        rim: 0.07,
        stone: paint,
        ledge: true,
      });
    }
    // Its own bit of roof, running back into the big one.
    const w = shape[2][0];
    const top = shape[shape.length - 1][1] * 0.86;
    const back = D * 0.42;
    for (const s of [-1, 1]) {
      b.quad(
        f.at(m + s * w, 0.2, C.eave),
        f.at(m, 0.2, C.eave + top),
        f.at(m, back, C.eave + top),
        f.at(m + s * w, back, C.eave),
        f.right
          .clone()
          .multiplyScalar(s * top)
          .setY(w),
        roof,
      );
    }
  }

  // ---- the old walls behind -----------------------------------------------
  const left = f.face("left", -W);
  const right = f.face("right", W);
  const back = f.face("back", D);
  bar(b, left, 0, low, D, C.eave, 0, white);
  bar(b, right, 0, low, D, C.eave, 0, white);
  bar(b, back, -W, low, W, C.eave, 0, white);
  hipped(b, f, [-W, W], [0.3, D], C.eave, C.ridge, 0.22, roof, black, random);
  for (const side of [left, right]) {
    slab(b, side, 0, low, D, 0.15, 0.03, black);
    for (const [at, y, wide, tall] of [
      [2.9, 4.9, 0.95, 1.9],
      [8.4, 4.9, 0.7, 1.4],
    ]) {
      sash(b, side, {
        at,
        sill: y,
        wide,
        tall,
        panes: [3, 4],
        frame: paint,
        rim: 0.06,
        stone: new THREE.Color(0x5b5a55),
        ledge: true,
      });
    }
    pipe(b, side.at(1, low, 0.08), side.at(1, C.eave, 0.08), 0.05, black);
  }
  slab(b, back, -W, low, W, 0.15, 0.03, black);
  // Blue doors with round heads and long black hinges.
  for (const [side, at] of [
    [left, 10.2],
    [back, 1.2],
  ] as const) {
    arched(b, "round", side, at, -0.6, 0.62, 2.75, 0.05, blue);
    for (const y of [0.35, 1.45]) {
      slab(b, side, at - 0.95, y, at + 0.5, y + 0.06, 0.09, black);
    }
  }
  for (const [at, y] of [
    [3.4, 4.9],
    [6, 4.9],
    [-1.7, 0.7],
    [4.6, 0.7],
  ]) {
    sash(b, back, {
      at,
      sill: y,
      wide: 0.8,
      tall: 1.35,
      panes: [2, 4],
      frame: paint,
      rim: 0.05,
      stone: new THREE.Color(0x5b5a55),
      ledge: true,
    });
  }

  // ---- the lantern --------------------------------------------------------
  const [lu, ld] = C.lantern;
  const p = f.at(lu, ld, C.ridge - 0.7);
  const lead = new THREE.Color(0x7d8688);
  drum(b, p.x, p.y, p.z, 0.98, 0.98, 0.5, 8, paint);
  drum(b, p.x, p.y + 0.5, p.z, 0.86, 0.86, 1, 8, paint);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    const n = {x: Math.cos(a), z: Math.sin(a)};
    b.box(
      p.x + n.x * 0.81,
      p.y + 0.6,
      p.z + n.z * 0.81,
      -n.z,
      n.x,
      0.42,
      0.06,
      0.8,
      new Paint(0x33383a, LAYER.boards),
    );
  }
  drum(b, p.x, p.y + 1.5, p.z, 1.12, 1.12, 0.1, 8, lead);
  drum(b, p.x, p.y + 1.6, p.z, 1.08, 0.62, 0.5, 8, lead);
  drum(b, p.x, p.y + 2.1, p.z, 0.62, 0.1, 0.75, 8, lead);
  drum(b, p.x, p.y + 2.8, p.z, 0.2, 0.2, 0.3, 8, new THREE.Color(0xa06a34));
  const tip = p.clone().setY(p.y + 3.1);
  pipe(b, tip, tip.clone().setY(tip.y + 0.9), 0.02, black);
  pipe(
    b,
    tip.clone().add(new THREE.Vector3(-0.35, 0.55, 0.1)),
    tip.clone().add(new THREE.Vector3(0.35, 0.55, -0.1)),
    0.02,
    black,
  );

  // ---- outside ------------------------------------------------------------
  const tub = new Paint(0x3b2d22, LAYER.planks);
  const post = (u: number, d: number): void => {
    const at = f.at(u, d, 0);
    const y = lie(at.x, at.z);
    drum(b, at.x, y - 0.1, at.z, 0.09, 0.07, 0.95, 10, black);
    drum(b, at.x, y + 0.83, at.z, 0.1, 0.05, 0.14, 10, black);
  };
  const pot = (u: number, d: number): void => {
    const at = f.at(u, d, 0);
    const y = lie(at.x, at.z);
    drum(b, at.x, y - 0.05, at.z, 0.42, 0.5, 0.6, 14, tub);
    bunch(b, {x: at.x, y: y + 0.66, z: at.z}, [0.52, 0.3, 0.52], random, 0.5);
  };
  for (const u of [-W, -bay, bay, W]) {
    post(u, -1.5);
  }
  for (const u of [-2 * bay, -0.5 * bay, 0.55 * bay, 1.35 * bay, 2 * bay]) {
    pot(u, -0.95);
  }
  // Behind, on the cobbles: a big red buoy and two old anchors.
  pot(-3.4, D + 0.9);
  pot(6.6, D + 1);
  const at = f.at(4.4, D + 1.5, 0);
  const y = lie(at.x, at.z);
  const red = new THREE.Color(0xb8372c);
  for (let k = 0; k < 8; k++) {
    const r = (j: number): number => 0.55 * Math.sin((j / 8) * Math.PI) ** 0.6;
    drum(b, at.x, y + k * 0.2, at.z, r(k), r(k + 1), 0.2, 14, red, null);
  }
  for (const [u, hue] of [
    [-1.1, 0x5b8fc9],
    [2.4, 0x3f9f8a],
  ]) {
    const color = new THREE.Color(hue);
    const e = f.at(u, D + 1.3, 0);
    const g = lie(e.x, e.z);
    const o = (a: number, up: number): THREE.Vector3 =>
      f.at(u + a, D + 1.3, 0).setY(g + up);
    pipe(b, o(0, 0.1), o(0.5, 2), 0.06, color);
    pipe(b, o(0, 0.1), o(-0.8, 0.5), 0.07, color);
    pipe(b, o(0, 0.1), o(0.75, 0.15), 0.07, color);
    pipe(b, o(0.1, 1.75), o(0.8, 1.55), 0.05, color);
  }
  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  return group;
}
