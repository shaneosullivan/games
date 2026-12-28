import * as THREE from "three";
import {HARBOUR_OFFICE} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Frame, bar, glaze} from "./frame";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The harbour master's on the Town Pier, off Street View: a stone ground
// floor; a balcony right round it, its solid parapet the colour of sand, with
// the stair up to it climbing across the front; and a glass room on top under
// a wide low roof. `d` is from the road out along the pier.

type V = THREE.Vector3;

export function buildHarbourOffice(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const O = HARBOUR_OFFICE;
  const b = new MeshBuilder();
  b.bare(0.25);
  const lie = streets.top;
  const foot = lie(...O.middle) + 0.12;
  const f = new Frame(b, O.middle, O.into, foot);
  const stone = new Paint(0x7f7d74, LAYER.stone);
  const sand = new Paint(0xbba78f, LAYER.render);
  const slate = new Paint(0x5c5b52, LAYER.slate);
  const dark = new THREE.Color(0x23282c);
  const steel = new THREE.Color(0xb4babd);
  const door = new Paint(0x5a2f24, LAYER.boards);
  const G = O.ground;
  const B = O.balcony;

  // The stone box, on a low kerb, and the openings in it.
  f.box(0, 0, -0.9, B * 2, B * 2, 0.93, new Paint(0xa9a69c, LAYER.concrete));
  const sides = [
    ["front", -G],
    ["back", G],
    ["left", -G],
    ["right", G],
  ] as const;
  for (const [way, where] of sides) {
    const face = f.face(way, where);
    bar(b, face, -G, 0, G, O.floor, 0, stone);
    const doors = way === "front" ? [1.75] : way === "back" ? [-1.5, 0.6] : [];
    for (const u of doors) {
      bar(b, face, u - 0.5, 0.03, u + 0.5, 2.15, 0.03, door);
      bar(b, face, u - 0.6, 2.15, u + 0.6, 2.35, 0.04, dark);
    }
    const lights =
      way === "front"
        ? [0.35, 3.1]
        : way === "back"
          ? [2.6]
          : [-2.8, -1, 0.8, 2.6];
    for (const u of lights) {
      glaze(b, "square", face, u, 1.2, 0.3, 0.75, 0.02);
      bar(b, face, u - 0.38, 1.1, u + 0.38, 1.2, 0.06, dark);
    }
  }

  // The balcony: its floor, and the parapet on the way up it.
  f.box(0, 0, O.floor - 0.15, B * 2, B * 2, 0.2, sand);
  const tall = O.parapet - O.floor;
  for (const [way, where] of [
    ["back", B],
    ["left", -B],
    ["right", B],
  ] as const) {
    const out = f.face(way, where);
    const back = way === "back";
    const u = way === "left" ? -B + 0.07 : way === "right" ? B - 0.07 : 0;
    f.box(
      u,
      back ? B - 0.07 : 0,
      O.floor,
      back ? B * 2 : 0.14,
      back ? 0.14 : B * 2,
      tall,
      sand,
    );
    pipe(
      b,
      out.at(-B, O.parapet + 0.09, -0.07),
      out.at(B, O.parapet + 0.09, -0.07),
      0.035,
      steel,
    );
  }
  // Across the front it is in two pieces, either side of the stair.
  const front = f.face("front", -B);
  const top = 1.35;
  f.box((top + B) / 2, -B + 0.07, O.floor, B - top, 0.14, tall, sand);
  f.box(-B + 0.75, -B + 0.07, O.floor, 1.5, 0.14, tall, sand);
  // The round-ended vent.
  bar(b, front, -B + 0.45, 3.1, -B + 1, 3.65, 0.02, dark);
  for (let k = 0; k < 4; k++) {
    const y = 3.18 + k * 0.12;
    bar(b, front, -B + 0.5, y, -B + 0.95, y + 0.05, 0.03, sand);
  }
  pipe(
    b,
    front.at(top, O.parapet + 0.09, -0.07),
    front.at(B, O.parapet + 0.09, -0.07),
    0.035,
    steel,
  );
  // The stair itself is behind a parapet that slopes with it.
  const low = -B + 1.9;
  const landing = 1.05;
  f.box(-B + 1.15, -B - 0.5, 0, 1.9, 1, landing, sand);
  for (const p of [-1.02, -0.02]) {
    const at = (u: number, y: number): V => f.at(u, -B + p, y);
    for (const n of [f.front, f.back]) {
      b.quad(
        at(low, landing - 0.9),
        at(top, O.floor - 0.12),
        at(top, O.parapet),
        at(low, landing + 1),
        n,
        sand,
      );
    }
  }
  b.quad(
    f.at(low, -B - 1.02, landing + 1),
    f.at(top, -B - 1.02, O.parapet),
    f.at(top, -B - 0.88, O.parapet),
    f.at(low, -B - 0.88, landing + 1),
    {x: 0, y: 1, z: 0},
    sand,
  );
  b.quad(
    f.at(low, -B - 1.02, landing - 0.9),
    f.at(top, -B - 1.02, O.floor - 0.12),
    f.at(top, -B, O.floor - 0.12),
    f.at(low, -B, landing - 0.9),
    {x: 0, y: -1, z: 0},
    sand,
  );
  const steps = 10;
  for (let k = 0; k < steps; k++) {
    const t = k / steps;
    f.box(
      THREE.MathUtils.lerp(low, top, t + 0.05),
      -B - 0.5,
      THREE.MathUtils.lerp(landing, O.floor, t),
      (top - low) / steps,
      0.86,
      0.17,
      new Paint(0xa9a69c, LAYER.concrete),
    );
  }
  f.box(top + 0.55, -B - 0.5, O.floor - 0.12, 1.1, 1, 0.17, sand);
  f.box(top + 0.55, -B - 0.95, O.floor, 1.1, 0.14, tall, sand);
  f.box(top + 1.05, -B - 0.5, O.floor, 0.14, 1, tall, sand);
  pipe(
    b,
    f.at(low, -B - 0.95, landing + 1.09),
    f.at(top, -B - 0.95, O.parapet + 0.09),
    0.035,
    steel,
  );

  // The glass room, leaning out a little to look down at the boats.
  const R = G - 0.1;
  f.box(0, 0, O.floor, R * 2 - 0.1, R * 2 - 0.1, 0.95, sand);
  const sill = O.floor + 0.95;
  for (const [way] of sides) {
    const face = f.face(way, way === "front" || way === "left" ? -R : R);
    const lean = 0.35;
    const panes = 6;
    for (let k = 0; k < panes; k++) {
      const u0 = -R + (2 * R * k) / panes;
      const w = (2 * R) / panes;
      const slant = {
        at: (c: number, y: number, p: number): V =>
          face.at(c, y, p + (lean * (y - sill)) / (O.eave - sill)),
        out: face.out,
      };
      glaze(b, "square", slant, u0 + w / 2, sill, w / 2, O.eave - sill, 0);
      bar(b, slant, u0 - 0.05, sill, u0 + 0.05, O.eave, 0.03, dark);
    }
    bar(b, face, -R, sill - 0.08, R, sill + 0.06, 0.04, dark);
  }

  // The roof: a deep dark edge, and four slopes to a point.
  const E = B + 0.25;
  f.box(0, 0, O.eave, E * 2, E * 2, 0.24, dark);
  const eave = [
    f.at(-E, -E, O.eave + 0.25),
    f.at(E, -E, O.eave + 0.25),
    f.at(E, E, O.eave + 0.25),
    f.at(-E, E, O.eave + 0.25),
  ];
  const peak = f.at(0, 0, O.peak);
  [f.front, f.right, f.back, f.left].forEach((out, k) => {
    const up = out.clone().multiplyScalar(0.34).setY(1);
    b.tri(eave[k], eave[(k + 1) % 4], peak, up, slate);
  });

  // The signal mast in front, with a yard across it and the flag flying.
  const mast = f.at(-2.6, -B - 1.7, 0);
  mast.y = lie(mast.x, mast.z);
  const white = new THREE.Color(0xe6e8e8);
  drum(b, mast.x, mast.y, mast.z, 0.1, 0.05, O.mast, 10, white);
  const yard = mast.clone().setY(mast.y + O.mast * 0.78);
  const arm = (u: number, y = 0): V =>
    yard
      .clone()
      .addScaledVector(f.right, u)
      .setY(yard.y + y);
  pipe(b, arm(-1.5), arm(1.5), 0.045, white);
  const thread = new THREE.Color(0x60646a);
  for (const s of [-1.4, 1.4]) {
    const end = mast
      .clone()
      .addScaledVector(f.right, s * 0.5)
      .setY(mast.y + 0.5);
    pipe(b, arm(s), end, 0.008, thread);
  }
  const flag = [0x1b8a4b, 0xf4f4f0, 0xe88a2e];
  flag.forEach((color, k) => {
    // Out to the left, and hanging, as in no great wind.
    const at = (n: number, up: number): V =>
      arm(-1.35 - n * 0.36, -0.55 - n * 0.13 + up).addScaledVector(
        f.back,
        Math.sin(n * 2) * 0.09,
      );
    for (const n of [f.front, f.back]) {
      b.quad(
        at(k, -0.5),
        at(k + 1, -0.5),
        at(k + 1, 0.2),
        at(k, 0.2),
        n,
        new THREE.Color(color),
      );
    }
  });

  // Yellow posts at the way in and the way out.
  const yellow = new THREE.Color(0xe0a92b);
  for (const [u, d] of [
    [-6.4, -5.6],
    [-6.4, 5],
    [6.4, -5.6],
    [6.4, 5],
  ]) {
    const p = f.at(u, d, 0);
    const y = lie(p.x, p.z);
    drum(b, p.x, y, p.z, 0.09, 0.09, 1, 10, yellow, yellow);
  }

  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  const wall = f.face("front", -(G - 0.15));
  return {
    group,
    signs: [
      {
        text: "PORT OF KINSALE",
        color: new THREE.Color(0x1d1d1d),
        board: new THREE.Color(0xbba78f),
        position: wall.at(-1.6, O.floor + 0.62, 0.05),
        along: f.right,
        facing: f.front,
        width: 2.6,
        height: 0.32,
      },
    ],
  };
}
