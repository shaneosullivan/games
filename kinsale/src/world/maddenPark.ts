import * as THREE from "three";
import {MADDEN} from "../config";
import {Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Frame, bar, casement, glaze} from "./frame";
import {houseKit} from "./houseKit";
import {slab, wallBetween} from "./openings";
import {along} from "./planting";
import {seats} from "./seats";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Madden Park, Kinsale AFC's ground on the hill over Charles Fort: two
// pitches, a dark metal clubhouse with a glass end that looks at them, the car
// park beside it, and the old blue cabins by the top gate. Off Street View
// (October 2025) and the view from the air. The ground itself, and the drive,
// are in tools/build-map.mjs.

type Spot = readonly [number, number];
type Kit = ReturnType<typeof houseKit>;
type Lie = (x: number, z: number) => number;

export function buildMaddenPark(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const lie = streets.top;
  const kit = houseKit(lie, 1982);
  MADDEN.pitches.forEach(p => pitch(kit, lie, p));
  clubhouse(kit, lie);
  cabins(kit, lie);
  dugouts(kit, lie);
  carPark(kit, lie);
  edges(kit, lie);
  solar(kit, lie);
  kit.group.add(kit.b.tiles(townMaterial()));
  return {group: kit.group, signs: kit.signs};
}

/** The lines of a football pitch, laid along the lie of the grass, and its
 *  two goals. */
function pitch(
  {b, white}: Kit,
  lie: Lie,
  p: (typeof MADDEN.pitches)[number],
): void {
  const [rx, rz] = p.run;
  const at = (u: number, v: number, up: number): THREE.Vector3 => {
    const x = p.at[0] + rx * u - rz * v;
    const z = p.at[1] + rz * u + rx * v;
    return new THREE.Vector3(x, lie(x, z) + up, z);
  };
  const line = (pts: ReadonlyArray<Spot>): void => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [u0, v0] = pts[k];
      const [u1, v1] = pts[k + 1];
      const len = Math.hypot(u1 - u0, v1 - v0) || 1;
      const du = (-(v1 - v0) / len) * (MADDEN.line / 2);
      const dv = ((u1 - u0) / len) * (MADDEN.line / 2);
      // Short, or a long one would go under the grass where it rises.
      const pieces = Math.ceil(len / 1.5);
      for (let s = 0; s < pieces; s++) {
        const on = (t: number, side: number): THREE.Vector3 =>
          at(
            u0 + ((u1 - u0) * t) / pieces + du * side,
            v0 + ((v1 - v0) * t) / pieces + dv * side,
            0.05,
          );
        b.quad(on(s, -1), on(s + 1, -1), on(s + 1, 1), on(s, 1), UP, white);
      }
    }
  };
  const arc = (u: number, v: number, r: number, from: number, to: number) =>
    line(
      Array.from({length: 25}, (_, k) => {
        const a = from + ((to - from) * k) / 24;
        return [u + Math.cos(a) * r, v + Math.sin(a) * r] as const;
      }),
    );
  const [hu, hv] = p.half;
  line([
    [-hu, -hv],
    [hu, -hv],
    [hu, hv],
    [-hu, hv],
    [-hu, -hv],
  ]);
  line([
    [0, -hv],
    [0, hv],
  ]);
  arc(0, 0, 9.15, 0, 2 * Math.PI);
  const [half, tall, deep] = MADDEN.goal;
  for (const s of [-1, 1]) {
    const from = s * hu;
    for (const [box, reach] of [
      [20.15, 16.5],
      [9.15, 5.5],
    ]) {
      line([
        [from, -box],
        [from - s * reach, -box],
        [from - s * reach, box],
        [from, box],
      ]);
    }
    const spot = from - s * 11;
    line([
      [spot - 0.1, 0],
      [spot + 0.1, 0],
    ]);
    // The part of the ring round the spot that is outside the box.
    const open = Math.acos(5.5 / 9.15);
    const way = s > 0 ? Math.PI : 0;
    arc(spot, 0, 9.15, way - open, way + open);

    const back = from + s * deep;
    for (const v of [-half, half]) {
      pipe(b, at(from, v, -0.2), at(from, v, tall), 0.06, white);
      pipe(b, at(from, v, tall), at(back, v, tall * 0.8), 0.025, white);
      pipe(b, at(back, v, tall * 0.8), at(back, v, 0), 0.025, white);
      for (let k = 1; k < 6; k++) {
        const u = from + (s * deep * k) / 6;
        const top = tall * (1 - (0.2 * k) / 6);
        pipe(b, at(u, v, 0), at(u, v, top), 0.008, white);
      }
    }
    pipe(b, at(from, -half, tall), at(from, half, tall), 0.06, white);
    for (let k = 0; k <= 7; k++) {
      const up = (tall * 0.8 * k) / 7;
      pipe(b, at(back, -half, up), at(back, half, up), 0.008, white);
    }
    for (let k = 0; k <= 22; k++) {
      const v = -half + (2 * half * k) / 22;
      pipe(b, at(back, v, 0), at(back, v, tall * 0.8), 0.008, white);
      pipe(b, at(back, v, tall * 0.8), at(from, v, tall), 0.008, white);
    }
  }
}

/** One low block under a roof with hardly any fall. */
function shed(
  {b, low}: Kit,
  f: Frame,
  wide: number,
  deep: number,
  [y0, y1]: Spot,
  wall: THREE.Color,
  roof: THREE.Color,
  trim: THREE.Color,
  over: number,
): void {
  for (const [way, d, y] of [
    ["front", 0, y0],
    ["back", deep, y1],
  ] as const) {
    bar(b, f.face(way, d), 0, low, wide, y, 0, wall);
  }
  for (const [way, u] of [
    ["left", 0],
    ["right", wide],
  ] as const) {
    const face = f.face(way, u);
    b.quad(
      face.at(0, low, 0),
      face.at(deep, low, 0),
      face.at(deep, y1, 0),
      face.at(0, y0, 0),
      face.out,
      wall,
    );
  }
  const fall = (y1 - y0) / deep;
  const at = (u: number, d: number, up: number): THREE.Vector3 =>
    f.at(u, d, y0 + d * fall + up);
  const [l, r, a, c] = [-0.15, wide + 0.15, -over, deep + 0.15];
  b.quad(at(l, a, 0.3), at(r, a, 0.3), at(r, c, 0.3), at(l, c, 0.3), UP, roof);
  b.quad(
    at(l, a, 0),
    at(r, a, 0),
    at(r, 0, 0),
    at(l, 0, 0),
    {x: 0, y: -1, z: 0},
    trim,
  );
  for (const [p, q, n] of [
    [[l, a], [r, a], f.front],
    [[l, c], [r, c], f.back],
    [[l, a], [l, c], f.left],
    [[r, a], [r, c], f.right],
  ] as const) {
    b.quad(at(...p, 0), at(...q, 0), at(...q, 0.3), at(...p, 0.3), n, trim);
  }
}

function clubhouse(kit: Kit, lie: Lie): void {
  const {b} = kit;
  const C = MADDEN.club;
  const middle = [
    (C.left[0] + C.right[0]) / 2,
    (C.left[1] + C.right[1]) / 2,
  ] as const;
  const foot = Math.max(lie(...C.left), lie(...C.right), lie(...middle)) + 0.1;
  const {f, wide} = wallBetween(b, C.left, C.right, foot);
  const metal = new Paint(C.metal, LAYER.corrugated);
  const trim = new THREE.Color(C.trim);
  shed(kit, f, wide, C.deep, C.tall, metal, metal, trim, 1.6);
  // The glass end, under the eave: a deep band of metal over it, and posts.
  const front = f.face("front", 0);
  const bays = 5;
  const span = (wide - 1.6) / bays;
  for (let k = 0; k < bays; k++) {
    const at = 0.8 + span * (k + 0.5);
    glaze(b, "square", front, at, 0.05, span / 2 - 0.05, 2.75, 0.03);
    slab(
      b,
      front,
      at - span / 2 - 0.05,
      0,
      at - span / 2 + 0.05,
      2.8,
      0.1,
      trim,
    );
  }
  slab(b, front, 0.75, 2.75, wide - 0.75, 2.9, 0.12, trim);
  slab(b, front, 0.75, -0.1, wide - 0.75, 0.05, 0.12, trim);
  for (const u of [0.15, wide - 0.15]) {
    f.box(u, -1.4, -0.6, 0.22, 0.22, C.tall[0] + 0.6, trim);
  }
  // A paved step along the front and down the pitch side.
  const flags = new Paint(0xb4b0a6, LAYER.concrete);
  f.box(wide / 2, -1.6, -0.9, wide + 1, 3.2, 0.92, flags);
  f.box(-1, C.deep / 2 - 1, -0.9, 2, C.deep + 2, 0.92, flags);
  const pitchSide = f.face("left", 0);
  for (const d of [4, 9, 14]) {
    casement(b, pitchSide, d, 1, 2.6, 1.3, 3, trim, null);
  }
  const parkSide = f.face("right", wide);
  for (const [d, w] of [
    [6, 1.9],
    [15, 1],
    [21, 1],
  ]) {
    slab(b, parkSide, d - w / 2, 0, d + w / 2, 2.15, 0.06, trim);
  }
  glaze(b, "square", parkSide, 6, 0.1, 0.85, 1.95, 0.08);
  bar(b, parkSide, 5.97, 0.1, 6.03, 2.05, 0.1, trim);
}

/** Two site cabins end to end, painted the club's blue. */
function cabins(kit: Kit, lie: Lie): void {
  const {b, letter, white} = kit;
  const C = MADDEN.cabins;
  const foot = Math.max(lie(...C.left), lie(...C.right)) + 0.15;
  const {f, wide} = wallBetween(b, C.left, C.right, foot);
  const blue = new Paint(C.blue, LAYER.boards);
  const dark = new THREE.Color(0x2a2e33);
  const felt = new Paint(0x55585a, LAYER.concrete);
  shed(kit, f, wide, C.deep, [C.tall, C.tall - 0.1], blue, felt, dark, 0.15);
  const front = f.face("front", 0);
  for (const u of [1.6, 6.8, 11.6, 14.2, 17]) {
    casement(b, front, u, 0.95, 1.5, 1.05, 2, dark, null);
  }
  for (const u of [8.6, 18.6]) {
    slab(b, front, u - 0.45, 0, u + 0.45, 2.05, 0.05, dark);
  }
  slab(b, front, wide / 2 - 0.05, 0, wide / 2 + 0.05, C.tall, 0.05, dark);
  letter(
    front,
    "KINSALE AFC",
    4.2,
    1.55,
    0.08,
    [2.2, 1.1],
    new THREE.Color(C.blue),
    white,
  );
  // The low white wall in front of them.
  f.box(wide / 2 - 1, -3.2, -0.9, wide + 6, 0.2, 1.5, kit.render(0xe9e9e4));
  // The groundsman's shed at their end.
  const wood = new Paint(0x9a7d5c, LAYER.boards);
  f.pitched({
    u0: wide + 1,
    u1: wide + 3.4,
    d0: 1.5,
    d1: 4.5,
    eave: 1.9,
    ridge: 2.6,
    along: "d",
    wall: wood,
    roof: () => felt,
    over: 0.12,
    trim: null,
    deep: 0.8,
  });
}

function dugouts({b, white}: Kit, lie: Lie): void {
  const [rx, rz] = MADDEN.pitches[0].run;
  const clear = new Paint(0xdfe3e2, LAYER.concrete);
  const seat = new THREE.Color(MADDEN.cabins.blue);
  for (const [x, z] of MADDEN.dugouts) {
    // The front is to the pitch below, on the other side from the way up.
    const f = new Frame(b, [x, z], [rz, -rx], lie(x, z) + 0.05);
    f.box(0, 0.9, -0.3, 5.4, 0.1, 2.3, clear);
    for (const u of [-2.65, 2.65]) {
      f.box(u, 0, -0.3, 0.1, 1.8, 2.3, clear);
    }
    f.box(0, -0.1, 2, 5.6, 2.2, 0.1, white);
    f.box(0, 0.55, 0.35, 5, 0.45, 0.1, seat);
    const on = f.at(0, 0.55, 0.45);
    seats.add(on, f.at(0, -1, 0.45).sub(on), 5);
  }
}

function carPark({b, white, black}: Kit, lie: Lie): void {
  const M = MADDEN;
  for (const [x, z] of M.lamps) {
    const y = lie(x, z);
    stems.add(x, z, 0.06, y + M.lampTall + 0.25);
    pipe(
      b,
      new THREE.Vector3(x, y - 0.3, z),
      new THREE.Vector3(x, y + M.lampTall, z),
      0.055,
      black,
    );
    drum(b, x, y + M.lampTall, z, 0.07, 0.22, 0.1, 10, white);
    drum(b, x, y + M.lampTall + 0.1, z, 0.34, 0.1, 0.16, 10, black);
  }
  const post = new Paint(0x2d2c2b, LAYER.planks);
  along(M.rail, 2.4, lie, (p, q) => {
    const up = (e: THREE.Vector3, y: number): THREE.Vector3 =>
      e.clone().setY(e.y + y);
    pipe(b, up(p, -0.3), up(p, 1.15), 0.07, post);
    pipe(b, up(q, -0.3), up(q, 1.15), 0.07, post);
    for (const y of [0.5, 0.95]) {
      pipe(b, up(p, y), up(q, y), 0.045, post);
    }
    const m = p.clone().lerp(q, 0.5);
    drum(b, m.x, m.y + 0.84, m.z, 0.09, 0.09, 0.2, 10, white);
  });
  const [x0, z0, x1, z1] = M.sleepers;
  const long = Math.hypot(x1 - x0, z1 - z0);
  const [ux, uz] = [(x1 - x0) / long, (z1 - z0) / long];
  for (let s = 1.3; s < long; s += 3) {
    const [x, z] = [x0 + ux * s, z0 + uz * s];
    b.box(x, lie(x, z) - 0.1, z, ux, uz, 2.4, 0.22, 0.28, post);
  }
  // Open, and back against the fence on each side.
  const [near, far] = M.gates;
  const dx = Math.sign(far[0] - near[0]);
  for (const [[x, z], s] of [
    [near, -dx],
    [far, dx],
  ] as const) {
    const y = lie(x, z);
    b.box(x, y - 0.4, z, 1, 0, 0.18, 0.18, 2.9, black);
    const leaf = new THREE.Vector3(0.25 * s, 0, -1).normalize();
    for (let k = 0; k <= 12; k++) {
      const p = new THREE.Vector3(x, y, z).addScaledVector(leaf, k * 0.3);
      pipe(b, p.clone().setY(y + 0.12), p.clone().setY(y + 2.2), 0.02, black);
    }
    for (const h of [0.15, 1.2, 2.15]) {
      const p = new THREE.Vector3(x, y + h, z);
      pipe(b, p, p.clone().addScaledVector(leaf, 3.6), 0.035, black);
    }
  }
}

/** What goes round the pitches: wire on posts, and the sponsors' boards. */
function edges({b, black}: Kit, lie: Lie): void {
  const steel = new THREE.Color(0x8d9396);
  for (const line of MADDEN.wire) {
    along(line, 3, lie, (p, q) => {
      const up = (e: THREE.Vector3, y: number): THREE.Vector3 =>
        e.clone().setY(e.y + y);
      pipe(b, up(p, -0.3), up(p, 1.25), 0.04, black);
      for (const y of [0.35, 0.65, 0.95, 1.2]) {
        pipe(b, up(p, y), up(q, y), 0.01, steel);
      }
    });
  }
  // Blocks of colour, and nobody's name.
  const paints = [0xf1f1ec, 0x2f55a4, 0xf1f1ec, 0xd9742c, 0x2f8f6b, 0xc23a3a];
  const [x0, z0, x1, z1] = MADDEN.boards;
  const long = Math.hypot(x1 - x0, z1 - z0);
  const [ux, uz] = [(x1 - x0) / long, (z1 - z0) / long];
  for (let k = 0; (k + 1) * 3 < long; k++) {
    const s = k * 3 + 1.5;
    const [x, z] = [x0 + ux * s, z0 + uz * s];
    const paint = new THREE.Color(paints[(k * 5) % paints.length]);
    b.box(x, lie(x, z) + 0.12, z, ux, uz, 2.6, 0.06, 0.85, paint);
    for (const o of [-1.1, 1.1]) {
      const [px, pz] = [x + ux * o, z + uz * o];
      b.box(px, lie(px, pz) - 0.3, pz, ux, uz, 0.07, 0.07, 1.2, black);
    }
  }
}

function solar({b}: Kit, lie: Lie): void {
  const S = MADDEN.solar;
  const [ux, uz] = S.run;
  // South, or nearly: square to the rows and down the hill.
  const [nx, nz] = [-uz, ux];
  const glass = new THREE.Color(0x1b2740);
  const edge = new THREE.Color(0xaab0b4);
  const each = 1.7;
  for (let r = 0; r < S.rows; r++) {
    for (let k = 0; (k + 1) * each < S.long; k++) {
      const at = (s: number, d: number, up: number): THREE.Vector3 => {
        const x = S.at[0] + ux * s + nx * (r * S.gap + d);
        const z = S.at[1] + uz * s + nz * (r * S.gap + d);
        return new THREE.Vector3(x, lie(x, z) + up, z);
      };
      const [a, c] = [k * each + 0.03, (k + 1) * each - 0.03];
      const n = {x: nx * 0.5, y: 1, z: nz * 0.5};
      b.quad(
        at(a, 0, 1.25),
        at(c, 0, 1.25),
        at(c, 1.9, 0.4),
        at(a, 1.9, 0.4),
        n,
        glass,
      );
      b.quad(
        at(a, 0, 1.2),
        at(c, 0, 1.2),
        at(c, 1.9, 0.35),
        at(a, 1.9, 0.35),
        {x: -n.x, y: -1, z: -n.z},
        edge,
      );
      pipe(b, at(a, 0.2, -0.2), at(a, 0.2, 1.15), 0.03, edge);
      pipe(b, at(a, 1.7, -0.2), at(a, 1.7, 0.45), 0.03, edge);
    }
  }
}
