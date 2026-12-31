import * as THREE from "three";
import {WATERSLAND} from "../config";
import {MeshBuilder, Paint, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Frame} from "./frame";
import {houseKit} from "./houseKit";
import {block, slab, wallBetween} from "./openings";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";
import {Lie, Spot, pane, solidWall} from "./yardWalls";

// Watersland, off Barrack Hill: a row of six houses with their backs to the
// road, and four pairs across the end of it. Pale brick in front and render
// behind, a box of dark zinc for a dormer, and a thin dark roof over every
// door. The map has none of it. Off Street View, October 2025, when the pairs
// were still in scaffolding: here they are finished.
//
// `u` runs along the front of a house from its left end, seen from the road,
// and `d` back into it.

type Kit = ReturnType<typeof houseKit>;
type Paints = ReturnType<typeof paintsOf>;

/** How far walls go down under the floor, as the gardens are on a slope. */
const DEEP = 1.6;

const paintsOf = () => {
  const C = WATERSLAND.colors;
  return {
    render: new Paint(C.render, LAYER.render),
    brick: new Paint(C.brick, LAYER.brick),
    slate: new Paint(C.slate, LAYER.slate),
    zinc: new Paint(C.zinc, LAYER.cladding),
    dark: new THREE.Color(C.zinc),
    stone: new Paint(C.stone, LAYER.stacked),
    coping: new Paint(C.coping, LAYER.concrete),
    frame: new THREE.Color(C.frame),
    paving: new Paint(C.paving, LAYER.flags),
    steel: new THREE.Color(C.steel),
  };
};

export function buildWatersland(streets: Streets): THREE.Group {
  const W = WATERSLAND;
  const lie: Lie = (x, z) => streets.top(x, z);
  const kit = houseKit(lie, 2025);
  const P = paintsOf();
  const {b} = kit;

  const {first, along, every, count, wide} = W.row;
  for (let k = 0; k < count; k++) {
    const at = (u: number): Spot => [
      first[0] + along[0] * (every * k + u),
      first[1] + along[1] * (every * k + u),
    ];
    const f = stand(b, lie, at(0), at(wide));
    detached(kit, P, f, k === 0);
    frontGarden(kit, P, f, lie, k === 0, every - wide);
    backGarden(kit, P, f, lie, k < count - 1);
  }
  for (const {left, along: way, wide: w, deep} of W.pairs) {
    const right: Spot = [left[0] + way[0] * w, left[1] + way[1] * w];
    pair(kit, P, stand(b, lie, left, right), w, deep);
  }

  for (const {line, tall} of W.walls) {
    solidWall(b, line, lie, tall, 0.4, P.stone, P.coping, 3);
  }
  solidWall(b, W.boundary, lie, 1.8, 0.22, P.render, P.coping, 2);
  for (const [x, z] of W.lamps) {
    lamp(b, x, lie(x, z), z, P.steel);
  }
  kit.group.add(b.tiles(townMaterial()));
  return kit.group;
}

/** A house's own frame, its floor just over the highest ground at its front. */
function stand(b: MeshBuilder, lie: Lie, left: Spot, right: Spot): Frame {
  const mid: Spot = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
  const foot = Math.max(lie(...left), lie(...right), lie(...mid)) + 0.08;
  return wallBetween(b, left, right, foot).f;
}

/** A flat roof of zinc with a deep edge, stuck on the front of a house. */
function canopy(
  f: Frame,
  P: Paints,
  u0: number,
  u1: number,
  d0: number,
  d1: number,
  y: number,
  tall: number,
): void {
  f.box((u0 + u1) / 2, (d0 + d1) / 2, y, u1 - u0, d1 - d0, tall, P.zinc);
}

/** A dormer that is only a box, from the front of it back into the slates. */
function boxDormer(
  {b}: Kit,
  P: Paints,
  f: Frame,
  u: number,
  wide: number,
  [y0, y1]: readonly [number, number],
  size: {deep: number; eave: number; ridge: number},
): void {
  const {deep, eave, ridge} = size;
  /** How far back the slope of the roof is, at a height. */
  const back = (y: number): number =>
    ((y - eave) / (ridge - eave)) * (deep / 2);
  const front = back(y0) - 0.25;
  const [l, r] = [u - wide / 2, u + wide / 2];
  block(b, f, [l, r], [front, back(y1) + 0.3], [y0 - 0.25, y1], P.zinc);
  canopy(f, P, l - 0.1, r + 0.1, front - 0.12, back(y1) + 0.2, y1 - 0.12, 0.2);
  const face = f.face("front", front);
  pane(b, face, l + 0.35, r - 0.35, y0 + 0.12, y1 - 0.4, 2, P.frame);
}

function detached(kit: Kit, P: Paints, f: Frame, turned: boolean): void {
  const {b, random} = kit;
  const {wide, deep, eave, ridge} = WATERSLAND.row;
  /** From the side with the big windows, whichever that is. */
  const U = (a: number, c: number): readonly [number, number] =>
    turned ? [a, c] : [wide - c, wide - a];
  const roof = (): THREE.Color => vary(P.slate, random, 0.06);
  f.pitched({
    ...{u0: 0, u1: wide, d0: 0, d1: deep, eave, ridge, along: "u"},
    ...{wall: P.render, roof, over: 0.16, trim: P.dark, deep: DEEP},
  });

  // ---- the front that comes forward, all brick and glass --------------------
  const OUT = -1.5;
  const [b0, b1] = U(0, 5);
  block(b, f, [b0, b1], [OUT, 0.05], [-DEEP, 5.5], P.brick, P.dark);
  const front = f.face("front", OUT);
  const [g0, g1] = U(0.12, 3.3);
  pane(b, front, g0, g1, 0.25, 2.65, 3, P.frame);
  const [h0, h1] = U(0.12, 2.7);
  pane(b, front, h0, h1, 3.25, 5.4, 2, P.frame);
  // Round the corner, where it is glass as well.
  const side = turned ? f.face("left", b0) : f.face("right", b1);
  pane(b, side, OUT + 0.1, 0.9, 0.25, 2.65, 1, P.frame);
  pane(b, side, OUT + 0.1, 0.9, 3.25, 5.4, 1, P.frame);
  const [c0, c1] = U(-0.35, 5.15);
  canopy(f, P, c0, c1, OUT - 0.4, 0.4, 2.7, 0.5);
  canopy(f, P, c0, c1, OUT - 0.4, 0.4, 5.42, 0.55);

  // ---- and the part with the door -------------------------------------------
  const wall = f.face("front", 0);
  const [d0, d1] = U(5, wide);
  slab(b, wall, d0, -DEEP, d1, 2.7, 0.06, P.brick);
  const [e0, e1] = U(5, wide + 0.1);
  canopy(f, P, e0, e1, -1.35, 0.2, 2.7, 0.45);
  const [k0, k1] = U(5.5, 6.7);
  slab(b, wall, k0, 0, k1, 2.4, 0.1, P.dark);
  const [n0, n1] = U(5.75, 7.7);
  pane(b, wall, n0, n1, 3.75, 5, 2, P.frame, P.coping);

  boxDormer(kit, P, f, turned ? 4.7 : wide - 4.7, 2.7, [6.35, 8.5], {
    ...{deep, eave, ridge},
  });
  const [s0, s1] = U(0.75, 1.75);
  const pale = P.render;
  kit.stack(f, (s0 + s1) / 2, 2.1, 9, [1, 0.62, 1.1], pale, 1);
  kit.rooflight(f, turned ? 7.4 : wide - 7.4, [deep, eave, ridge - eave], 0.5);

  // ---- the ends ---------------------------------------------------------------
  const end = turned ? f.face("left", 0) : f.face("right", wide);
  pane(b, end, 5.2, 5.75, 6, 7.9, 1, P.frame, P.coping);
  pane(b, end, 5, 6.9, 4.3, 5, 2, P.frame, P.coping);
  pane(b, end, 2.6, 3.3, 3, 5.1, 1, P.frame, P.coping);

  // ---- the back ----------------------------------------------------------------
  const rear = f.face("back", deep);
  for (const [a, c] of [U(1, 3.4), U(5.6, 7.2)]) {
    pane(b, rear, a, c, 3.7, 4.95, a < c - 2 ? 3 : 2, P.frame, P.coping);
  }
  block(b, f, [0.9, 7.7], [deep, deep + 2.7], [-DEEP, 2.7], P.render, P.dark);
  canopy(f, P, 0.6, 8, deep, deep + 3, 2.6, 0.45);
  pane(b, f.face("back", deep + 2.7), 1.3, 7.3, 0.1, 2.5, 4, P.frame);
}

/** A low brick wall on each side of the drive, and grass behind one. */
function frontGarden(
  {b}: Kit,
  P: Paints,
  f: Frame,
  lie: Lie,
  turned: boolean,
  gap: number,
): void {
  const {wide} = WATERSLAND.row;
  const at = (u: number, d: number): Spot => {
    const p = f.at(turned ? u : wide - u, d, 0);
    return [p.x, p.z];
  };
  const low = (line: ReadonlyArray<Spot>): void =>
    solidWall(b, line, lie, 0.75, 0.22, P.brick, P.coping, 0.6);
  // The first has the tall stone wall of the corner in front of it instead.
  if (!turned) {
    low([at(-gap / 2, 0), at(-gap / 2, -6.3), at(4.6, -6.3), at(4.6, -1.6)]);
  } else {
    low([at(4.8, -1.6), at(4.8, -4.4)]);
  }
  // The drive: big pale flags, just proud of the grass.
  const [n, u0, u1, d0] = [5, 4.75, wide + gap / 2 - 0.15, -6.5];
  for (let k = 0; k < n; k++) {
    const [p, q] = [k, k + 1].map(i => d0 + ((0 - d0) * i) / n);
    const spot = (u: number, d: number): THREE.Vector3 => {
      const [x, z] = at(u, d);
      return new THREE.Vector3(x, lie(x, z) + 0.05, z);
    };
    const up = {x: 0, y: 1, z: 0};
    b.quad(spot(u0, p), spot(u1, p), spot(u1, q), spot(u0, q), up, P.paving);
  }
}

/** The wall between one back garden and the next. */
function backGarden(
  {b}: Kit,
  P: Paints,
  f: Frame,
  lie: Lie,
  more: boolean,
): void {
  if (!more) {
    return;
  }
  const {wide, every, deep} = WATERSLAND.row;
  const u = (wide + every) / 2;
  const line = [2, deep, deep + 9].map((d): Spot => {
    const p = f.at(u, d, 0);
    return [p.x, p.z];
  });
  solidWall(b, line, lie, 1.8, 0.2, P.render, P.coping, 1.2);
}

function pair(kit: Kit, P: Paints, f: Frame, wide: number, deep: number): void {
  const {b, random} = kit;
  const [eave, ridge] = [5.6, 8.9];
  const roof = (): THREE.Color => vary(P.slate, random, 0.06);
  f.pitched({
    ...{u0: 0, u1: wide, d0: 0, d1: deep, eave, ridge, along: "u"},
    ...{wall: P.render, roof, over: 0.16, trim: P.dark, deep: DEEP + 1},
  });
  const face = f.face("front", 0);
  slab(b, face, 0, -DEEP, wide, eave, 0.07, P.brick);
  const skin = kit.lift(face, 0.07);
  for (const [s, from] of [
    [1, 0],
    [-1, wide],
  ]) {
    // The two are the same the other way round, with their doors at the ends.
    const span = (a: number, c: number): readonly [number, number] => {
      const [p, q] = [from + s * a, from + s * c];
      return [Math.min(p, q), Math.max(p, q)];
    };
    const share = wide / 16;
    const [a0, a1] = span(4.6 * share, 7.1 * share);
    pane(b, skin, a0, a1, 3.2, 5.2, 2, P.frame, P.coping);
    const [c0, c1] = span(2 * share, 2.8 * share);
    pane(b, skin, c0, c1, 3.2, 5.2, 1, P.frame, P.coping);
    const [d0, d1] = span(4 * share, 7.2 * share);
    pane(b, skin, d0, d1, 0.2, 2.5, 3, P.frame);
    const [e0, e1] = span(1.6 * share, 2.8 * share);
    slab(b, skin, e0, 0, e1, 2.4, 0.04, P.dark);
    const [k0, k1] = span(1.2 * share, 7.5 * share);
    canopy(f, P, k0, k1, -1.1, 0.1, 2.62, 0.36);
    const u = from + s * 5.8 * share;
    const size = {deep, eave, ridge};
    boxDormer(kit, P, f, u, 2.5 * share, [6.3, 8.4], size);
    const light = from + s * 2.7 * share;
    kit.rooflight(f, light, [deep, eave, ridge - eave], 0.42);
    const rear = f.face("back", deep);
    const [g0, g1] = span(4.2 * share, 6.6 * share);
    pane(b, rear, g0, g1, 3.4, 4.9, 2, P.frame, P.coping);
    pane(b, rear, g0 - 0.6, g1 + 0.6, 0.1, 2.4, 4, P.frame);
  }
}

/** A plain steel pole with a flat head, as along all the new pavements. */
function lamp(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  steel: THREE.Color,
): void {
  const tall = 6.2;
  drum(b, x, y - 0.3, z, 0.085, 0.055, tall + 0.3, 10, steel);
  pipe(
    b,
    new THREE.Vector3(x, y + tall, z),
    new THREE.Vector3(x + 0.3, y + tall + 0.05, z + 0.5),
    0.03,
    steel,
  );
  b.box(x + 0.35, y + tall, z + 0.65, 0.5, 0.86, 0.6, 0.26, 0.09, steel);
  stems.add(x, z, 0.12, y + tall);
}
