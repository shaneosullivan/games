import * as THREE from "three";
import {RATHBEG} from "../config";
import {Paint, UP, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Face, Frame, bar, casement} from "./frame";
import {houseKit} from "./houseKit";
import {panelled, quoins, slab, wallBetween} from "./openings";
import {along, clipped, wallAlong} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Rathbeg, off the Bandon Road: six houses to the one design, rubble stone
// and brick in front, under steep roofs with the points of their gables cut
// back. The middle comes forward to a balcony under the roof. Off Street View
// (September 2019) and the view from the air. Their drives are in
// tools/build-map.mjs.
//
// `u` runs along the front of a house from its left end, seen from the road,
// and `d` back into it from the front of the wings.

type Kit = ReturnType<typeof houseKit>;
type Lie = (x: number, z: number) => number;
type Span = readonly [number, number];

/** The house, metres. */
const WIDE = 19.1;
const DEEP = 8.8;
const EAVE = 2.85;
const RIDGE = 6.9;
/** Where the points of the gables are cut, and how far back the cut goes. */
const CUT = 5.45;
const CUT_BACK = 1.35;
const OVER = 0.3;
/** The part that comes forward: from where to where, and how far. */
const MID: Span = [4.9, 12.2];
const OUT = -5.2;
/** Its roof starts higher than the wings', to clear the balcony's floor. */
const MID_EAVE = 3.28;
/** Its balcony's floor, and how far in the wall behind that is. */
const FLOOR = 3.3;
const RECESS = -3.2;
/** The porch at its right-hand corner, and the brick pillar there. */
const PORCH: Span = [9.75, 11.65];
const PORCH_TALL = 2.75;

export function buildRathbeg(streets: Streets): THREE.Group {
  const R = RATHBEG;
  const lie = streets.top;
  const kit = houseKit(lie, 1999);
  const paints = {
    stone: new Paint(R.stone, LAYER.stacked),
    brick: new Paint(R.brick, LAYER.brick),
    slate: new Paint(R.slate, LAYER.slate),
    cream: new Paint(R.cream, LAYER.render),
    pale: new Paint(0xeceae4, LAYER.render),
    boards: new Paint(0x9a5c36, LAYER.boards),
    clay: new THREE.Color(R.clay),
    fascia: new THREE.Color(R.fascia),
    steel: new THREE.Color(R.steel),
    sill: new Paint(0xdedcd4, LAYER.concrete),
  };
  R.houses.forEach(h => {
    const middle: Span = [
      (h.left[0] + h.right[0]) / 2,
      (h.left[1] + h.right[1]) / 2,
    ];
    const foot =
      Math.max(lie(...h.left), lie(...h.right), lie(...middle)) + 0.1;
    const {f} = wallBetween(kit.b, h.left, h.right, foot);
    house(kit, paints, f, new THREE.Color(h.frames ?? R.timber));
    plot(kit, paints, f, lie);
  });
  for (const [left, right] of R.garages) {
    garage(kit, paints, left, right, lie);
  }
  corner(kit, paints, lie);
  const C = R.cypress;
  along(C.line, C.every, lie, p => {
    const size = C.tall * (0.9 + kit.random() * 0.2);
    clipped(kit.b, p.x, p.y - 0.1, p.z, size, C.color, true);
  });
  kit.group.add(kit.b.tiles(townMaterial()));
  return kit.group;
}

type Paints = Readonly<
  Record<
    | "stone"
    | "brick"
    | "slate"
    | "cream"
    | "pale"
    | "boards"
    | "clay"
    | "fascia"
    | "steel"
    | "sill",
    THREE.Color
  >
>;

/** A roof whose gables are cut back at the top, and the walls under those. */
interface Clipped {
  /** Which way its ridge runs, from where to where, and across it. */
  along: "u" | "d";
  long: Span;
  across: Span;
  eave: number;
  ridge: number;
  cut: number;
  back: number;
  /** The colour of the wall at each end, or null for an end with no wall; and
   *  whether that end is out of sight in another roof, with no cut to it. */
  ends: readonly [THREE.Color | null, THREE.Color | null];
  buried?: boolean;
}

function clippedRoof({b, random}: Kit, P: Paints, f: Frame, r: Clipped): void {
  const turned = r.along === "u";
  const at = (a: number, c: number, y: number): THREE.Vector3 =>
    turned ? f.at(a, c, y) : f.at(c, a, y);
  const [a0, a1] = r.long;
  const [c0, c1] = r.across;
  const mid = (c0 + c1) / 2;
  const fall = (r.ridge - r.eave) / (mid - c0);
  const [from, to] = [a0 - OVER, r.buried ? a1 : a1 + OVER];
  const low = r.eave - OVER * fall;
  const reach = (y: number): number => (r.ridge - y) / fall;
  const lengthways = turned ? f.right : f.back;
  const across = turned ? f.back : f.right;
  const top = 0.08;
  const [r0, r1] = [from + r.back, r.buried ? to : to - r.back];
  for (const s of [-1, 1]) {
    const up = across
      .clone()
      .multiplyScalar(s * fall)
      .setY(1);
    const pieces = Math.max(1, Math.round((to - from) / 1.4));
    for (let k = 0; k < pieces; k++) {
      const t0 = from + ((to - from) * k) / pieces;
      const t1 = from + ((to - from) * (k + 1)) / pieces;
      b.quad(
        at(t0, mid + s * reach(low), low + top),
        at(t1, mid + s * reach(low), low + top),
        at(t1, mid + s * reach(r.cut), r.cut + top),
        at(t0, mid + s * reach(r.cut), r.cut + top),
        up,
        vary(P.slate, random, 0.06),
      );
      const g0 = r0 + ((r1 - r0) * k) / pieces;
      const g1 = r0 + ((r1 - r0) * (k + 1)) / pieces;
      b.quad(
        at(t0, mid + s * reach(r.cut), r.cut + top),
        at(t1, mid + s * reach(r.cut), r.cut + top),
        at(g1, mid, r.ridge + top),
        at(g0, mid, r.ridge + top),
        up,
        vary(P.slate, random, 0.06),
      );
    }
    // Gutters, and the undersides of the eaves.
    pipe(
      b,
      at(from, mid + s * reach(low), low),
      at(to, mid + s * reach(low), low),
      0.08,
      P.fascia,
    );
    b.quad(
      at(from, mid + s * reach(low), low),
      at(to, mid + s * reach(low), low),
      at(to, mid + s * (mid - c0), low),
      at(from, mid + s * (mid - c0), low),
      {x: 0, y: -1, z: 0},
      P.fascia,
    );
  }
  pipe(b, at(r0, mid, r.ridge + 0.1), at(r1, mid, r.ridge + 0.1), 0.09, P.clay);
  // The crest: a clay lump on every other ridge tile.
  for (let a = r0 + 0.45; a < r1 - 0.2; a += 0.9) {
    const p = at(a, mid, r.ridge + 0.14);
    b.box(p.x, p.y, p.z, lengthways.x, lengthways.z, 0.34, 0.07, 0.15, P.clay);
  }
  const ends: Array<[number, number, number, THREE.Color | null]> = [
    [from, a0, 1, r.ends[0]],
  ];
  if (!r.buried) {
    ends.push([to, a1, -1, r.ends[1]]);
  }
  for (const [edge, wall, inward, color] of ends) {
    const out = lengthways.clone().multiplyScalar(-inward);
    const tip = at(edge + inward * r.back, mid, r.ridge + top);
    const w = reach(r.cut);
    b.tri(
      at(edge, mid - w, r.cut + top),
      at(edge, mid + w, r.cut + top),
      tip,
      out
        .clone()
        .multiplyScalar((r.ridge - r.cut) / r.back)
        .setY(1),
      vary(P.slate, random, 0.06),
    );
    pipe(b, at(edge, mid - w, r.cut), at(edge, mid + w, r.cut), 0.08, P.fascia);
    for (const s of [-1, 1]) {
      pipe(b, at(edge, mid + s * w, r.cut + 0.1), tip, 0.08, P.clay);
      // The boards up the slope of the gable.
      const foot = at(edge, mid + s * reach(low), low);
      const head = at(edge, mid + s * w, r.cut);
      const drop = (p: THREE.Vector3): THREE.Vector3 =>
        p.clone().setY(p.y - 0.24);
      b.quad(drop(foot), drop(head), head, foot, out, P.fascia);
      b.quad(
        drop(foot),
        drop(head),
        drop(at(wall, mid + s * w, r.cut)),
        drop(at(wall, mid + s * reach(low), low)),
        {x: 0, y: -1, z: 0},
        P.fascia,
      );
    }
    drum(b, tip.x, tip.y, tip.z, 0.09, 0.02, 0.42, 6, P.clay);
    if (!color) {
      continue;
    }
    b.quad(
      at(wall, c0, -2.2),
      at(wall, c1, -2.2),
      at(wall, c1, r.eave),
      at(wall, c0, r.eave),
      out,
      color,
    );
    b.quad(
      at(wall, c0, r.eave),
      at(wall, c1, r.eave),
      at(wall, mid + w, r.cut),
      at(wall, mid - w, r.cut),
      out,
      color,
    );
  }
}

/** A window with brick round it and a pale sill. */
function bricked(
  {b}: Kit,
  P: Paints,
  face: Face,
  at: number,
  sill: number,
  wide: number,
  tall: number,
  lights: number,
  frame: THREE.Color,
): void {
  const [l, r] = [at - wide / 2, at + wide / 2];
  for (const [u0, u1] of [
    [l - 0.22, l],
    [r, r + 0.22],
  ]) {
    slab(b, face, u0, sill, u1, sill + tall, 0.05, P.brick);
  }
  slab(
    b,
    face,
    l - 0.3,
    sill + tall,
    r + 0.3,
    sill + tall + 0.24,
    0.05,
    P.brick,
  );
  casement(b, face, at, sill, wide, tall, lights, frame, P.sill);
}

/** A window standing up out of the slates, hung with slates itself. */
function dormer(
  {b, random}: Kit,
  P: Paints,
  f: Frame,
  u: number,
  way: "front" | "back",
  frame: THREE.Color,
): void {
  const half = 0.85;
  const [sill, eave, ridge] = [3.75, 5, 5.85];
  const fall = (RIDGE - EAVE) / (DEEP / 2);
  // How far in from the wall the main roof has got to that height.
  const inTo = (y: number): number => (y - EAVE) / fall;
  const d = (y: number): number => (way === "front" ? y : DEEP - y);
  const front = d(inTo(sill) - 0.1);
  const s = way === "front" ? -1 : 1;
  const face = f.face(way, front);
  bar(b, face, u - half, sill - 0.3, u + half, eave, 0, P.slate);
  b.tri(
    face.at(u - half, eave, 0),
    face.at(u + half, eave, 0),
    face.at(u, ridge, 0),
    face.out,
    P.slate,
  );
  casement(b, face, u, sill + 0.05, 1.25, 1.05, 2, frame, P.sill);
  const lip = front + s * 0.28;
  const slope = (ridge - eave) / half;
  for (const side of [-1, 1]) {
    const out = f.right.clone().multiplyScalar(side);
    b.quad(
      f.at(u + side * half, front, sill - 0.3),
      f.at(u + side * half, d(inTo(eave)), sill - 0.3),
      f.at(u + side * half, d(inTo(eave)), eave),
      f.at(u + side * half, front, eave),
      out,
      P.slate,
    );
    const w = half + 0.22;
    const low = ridge - slope * w;
    b.quad(
      f.at(u + side * w, lip, low + 0.05),
      f.at(u + side * w, d(inTo(low)), low + 0.05),
      f.at(u, d(inTo(ridge)), ridge + 0.05),
      f.at(u, lip, ridge + 0.05),
      out.clone().multiplyScalar(slope).setY(1),
      vary(P.slate, random, 0.06),
    );
    pipe(b, f.at(u + side * w, lip, low), f.at(u, lip, ridge), 0.07, P.fascia);
    pipe(
      b,
      f.at(u + side * w, lip, low),
      f.at(u + side * w, d(inTo(low)), low),
      0.05,
      P.fascia,
    );
  }
  pipe(
    b,
    f.at(u, lip, ridge + 0.08),
    f.at(u, d(inTo(ridge)), ridge + 0.08),
    0.07,
    P.clay,
  );
  const tip = f.at(u, lip, ridge + 0.08);
  drum(b, tip.x, tip.y, tip.z, 0.07, 0.02, 0.38, 6, P.clay);
}

function house(kit: Kit, P: Paints, f: Frame, frame: THREE.Color): void {
  const {b, low} = kit;
  const wings = f.face("front", 0);
  const back = f.face("back", DEEP);

  // ---- the long part, and what is on it -----------------------------------
  bar(b, wings, 0, low, WIDE, EAVE, 0, P.stone);
  bar(b, back, 0, low, WIDE, EAVE, 0, P.cream);
  clippedRoof(kit, P, f, {
    along: "u",
    long: [0, WIDE],
    across: [0, DEEP],
    eave: EAVE,
    ridge: RIDGE,
    cut: CUT,
    back: CUT_BACK,
    ends: [P.cream, P.cream],
  });
  quoins(b, wings, 0, 0, EAVE - 0.1, 1, P.brick);
  quoins(b, wings, WIDE, 0, EAVE - 0.1, -1, P.brick);
  bricked(kit, P, wings, 3.75, 0.1, 1.1, 2.05, 2, frame);
  bricked(kit, P, wings, 13.75, 0.95, 1.7, 1.2, 3, frame);
  bricked(kit, P, wings, 17.4, 0.95, 1.8, 1.2, 3, frame);
  for (const u of [2.3, 13.6, 17.2]) {
    dormer(kit, P, f, u, "front", frame);
  }
  for (const u of [3.4, 15.6]) {
    dormer(kit, P, f, u, "back", frame);
  }
  for (const [u, sill, wide, tall] of [
    [2.5, 0.95, 1.8, 1.2],
    [6.6, 0.1, 2.6, 2.05],
    [10.4, 0.95, 1.2, 1.2],
    [13.2, 0.1, 1, 2.05],
    [16.4, 0.95, 1.8, 1.2],
  ]) {
    casement(b, back, u, sill, wide, tall, wide > 1.5 ? 3 : 1, frame, P.sill);
  }
  const west = f.face("left", 0);
  for (const d of [2.2, 5.6]) {
    casement(b, west, d, 1, 0.8, 1.1, 1, frame, P.sill);
  }
  // The chimney, by the join of the left wing.
  kit.stack(
    f,
    4.3,
    DEEP / 2 + 0.2,
    RIDGE - 0.2,
    [0.75, 0.75, 1.25],
    P.pale,
    1,
    P.clay,
  );

  // ---- the middle, that comes forward -------------------------------------
  const [m0, m1] = MID;
  const front = f.face("front", OUT);
  const left = f.face("left", m0);
  const right = f.face("right", m1);
  const inner = f.face("front", RECESS);
  bar(b, left, OUT, low, 0, FLOOR, 0, P.stone);
  bar(b, right, RECESS, low, 0, FLOOR, 0, P.stone);
  bar(b, right, OUT, PORCH_TALL, RECESS, FLOOR, 0, P.stone);
  bar(b, front, m0, low, PORCH[0], FLOOR, 0, P.stone);
  bar(b, front, PORCH[0], PORCH_TALL, m1, FLOOR, 0, P.stone);
  clippedRoof(kit, P, f, {
    along: "d",
    long: [OUT, DEEP / 2],
    across: MID,
    eave: MID_EAVE,
    ridge: RIDGE,
    cut: CUT,
    back: CUT_BACK,
    ends: [null, null],
    buried: true,
  });
  quoins(b, front, m0, 0, FLOOR - 0.1, 1, P.brick);
  bricked(kit, P, front, m0 + 2.45, 0.12, 2.15, 2.1, 4, frame);

  // The porch goes in at the corner, round a brick pillar.
  const [p0, p1] = PORCH;
  bar(b, inner, p0, low, m1, PORCH_TALL, 0, P.cream);
  bar(b, f.face("right", p0), OUT, low, RECESS, PORCH_TALL, 0, P.stone);
  const under = {x: 0, y: -1, z: 0};
  b.quad(
    f.at(p0, OUT, PORCH_TALL),
    f.at(m1, OUT, PORCH_TALL),
    f.at(m1, RECESS, PORCH_TALL),
    f.at(p0, RECESS, PORCH_TALL),
    under,
    P.boards,
  );
  const wide = m1 - p1;
  f.box(
    p1 + wide / 2,
    OUT + wide / 2,
    low,
    wide,
    wide,
    PORCH_TALL - low,
    P.brick,
  );
  slab(b, front, p0 - 0.24, PORCH_TALL, m1, PORCH_TALL + 0.26, 0.05, P.brick);
  slab(b, front, p0 - 0.24, 0, p0, PORCH_TALL, 0.05, P.brick);
  slab(b, right, OUT, PORCH_TALL, RECESS, PORCH_TALL + 0.26, 0.05, P.brick);
  slab(b, right, RECESS, 0, RECESS + 0.24, PORCH_TALL + 0.26, 0.05, P.brick);
  f.box((p0 + m1) / 2, (OUT + RECESS) / 2, -0.9, m1 - p0, 2, 0.94, P.sill);
  panelled(b, inner, p0 + 0.85, 0.05, 1, 2.1, new THREE.Color(0x6b2a20));
  casement(b, inner, p0 + 1.65, 0.05, 0.45, 2.1, 1, frame, null);

  // ---- the balcony ---------------------------------------------------------
  const centre = (m0 + m1) / 2;
  const fall = (RIDGE - MID_EAVE) / (centre - m0);
  /** Half the width there is under the roof at a height. */
  const room = (y: number): number =>
    Math.min(centre - m0, (RIDGE - y) / fall - 0.12);
  const lid = CUT - 0.22;
  b.quad(
    f.at(m0, OUT, FLOOR),
    f.at(m1, OUT, FLOOR),
    f.at(m1, RECESS, FLOOR),
    f.at(m0, RECESS, FLOOR),
    UP,
    P.sill,
  );
  b.quad(
    inner.at(centre - room(FLOOR), FLOOR, 0),
    inner.at(centre + room(FLOOR), FLOOR, 0),
    inner.at(centre + room(lid), lid, 0),
    inner.at(centre - room(lid), lid, 0),
    inner.out,
    P.cream,
  );
  b.quad(
    f.at(centre - room(lid), OUT - OVER, lid),
    f.at(centre + room(lid), OUT - OVER, lid),
    f.at(centre + room(lid), RECESS, lid),
    f.at(centre - room(lid), RECESS, lid),
    under,
    P.boards,
  );
  for (const s of [-1, 1]) {
    b.quad(
      f.at(centre + s * room(FLOOR), OUT - OVER, FLOOR),
      f.at(centre + s * room(FLOOR), RECESS, FLOOR),
      f.at(centre + s * room(lid), RECESS, lid),
      f.at(centre + s * room(lid), OUT - OVER, lid),
      f.right
        .clone()
        .multiplyScalar(-s * fall)
        .setY(-1),
      P.boards,
    );
  }
  slab(
    b,
    front,
    m0 - 0.05,
    FLOOR - 0.05,
    m1 + 0.05,
    FLOOR + 0.14,
    0.12,
    kit.white,
  );
  casement(b, inner, centre, FLOOR + 0.05, 3, 1.8, 4, frame, null);
  // Sheets of glass on posts: only their edges can be seen.
  const rail = FLOOR + 0.95;
  const [g0, g1] = [centre - room(rail), centre + room(rail)];
  const glass = new THREE.Color(0xcfdcda);
  for (let k = 0; k <= 4; k++) {
    const u = g0 + ((g1 - g0) * k) / 4;
    pipe(
      b,
      f.at(u, OUT + 0.1, FLOOR),
      f.at(u, OUT + 0.1, rail),
      0.025,
      P.steel,
    );
  }
  pipe(b, f.at(g0, OUT + 0.1, rail), f.at(g1, OUT + 0.1, rail), 0.03, P.steel);
  for (const y of [FLOOR + 0.2, rail - 0.1]) {
    pipe(b, f.at(g0, OUT + 0.1, y), f.at(g1, OUT + 0.1, y), 0.01, glass);
  }
}

/** White, with the same roof, and a dark red door that lifts. */
function garage(kit: Kit, P: Paints, left: Span, right: Span, lie: Lie): void {
  const {b, low} = kit;
  const foot = Math.max(lie(...left), lie(...right)) + 0.08;
  const {f, wide} = wallBetween(b, left, right, foot);
  const deep = 7.5;
  bar(b, f.face("left", 0), 0, low, deep, 2.5, 0, P.pale);
  bar(b, f.face("right", wide), 0, low, deep, 2.5, 0, P.pale);
  clippedRoof(kit, P, f, {
    along: "d",
    long: [0, deep],
    across: [0, wide],
    eave: 2.5,
    ridge: 4.7,
    cut: 3.85,
    back: 0.8,
    ends: [P.pale, P.pale],
  });
  const front = f.face("front", 0);
  const door = new Paint(0x6e2a28, LAYER.boards);
  slab(b, front, wide / 2 - 1.25, 0, wide / 2 + 1.25, 2.1, 0.04, door);
}

/** The house at the corner of Ardcarrig, rebuilt with long windows and a glass
 *  balcony over a ground floor of stone. Its walls and roof are made with all
 *  the others, from tools/survey: these are put on the front of them. */
function corner({b}: Kit, P: Paints, lie: Lie): void {
  const {gable, wing} = RATHBEG.corner;
  const foot = Math.max(...[...gable, ...wing].map(p => lie(p[0], p[1])));
  const {f, wide} = wallBetween(b, gable[0], gable[1], foot);
  const front = f.face("front", 0);
  const grey = P.fascia;
  casement(b, front, 1.6, 2.75, 2.3, 2.15, 2, grey, null);
  casement(b, front, wide - 1.5, 3.5, 1, 1.15, 1, grey, P.sill);
  casement(b, front, 1.7, 0.9, 1.7, 1.1, 2, grey, P.sill);
  casement(b, front, wide - 1.6, 0.1, 1.7, 2, 2, grey, null);
  // The balcony, in the corner between the gable and the wing.
  const side = wallBetween(b, wing[0], wing[1], foot);
  const out = 1.9;
  const deck = 2.6;
  side.f.box(side.wide / 2, -out / 2, deck - 0.2, side.wide, out, 0.2, P.sill);
  side.f.box(
    side.wide / 2,
    -out + 0.12,
    -0.6,
    side.wide,
    0.24,
    deck + 0.4,
    P.stone,
  );
  for (let k = 0; k <= 4; k++) {
    const u = (side.wide * k) / 4;
    pipe(
      b,
      side.f.at(u, -out + 0.06, deck),
      side.f.at(u, -out + 0.06, deck + 1),
      0.025,
      P.steel,
    );
  }
  const rail = (y: number): void =>
    pipe(
      b,
      side.f.at(0, -out + 0.06, deck + y),
      side.f.at(side.wide, -out + 0.06, deck + y),
      0.03,
      P.steel,
    );
  rail(1);
  rail(0.15);
}

/** What stands round a plot: brick piers and grey railings to the road, and
 *  block walls between one house and the next. */
function plot({b}: Kit, P: Paints, f: Frame, lie: Lie): void {
  const {from, to, gap, piers} = RATHBEG.plot;
  // The houses are not quite square to the road, and the walls follow that.
  const [[ax, az], [bx, bz]] = RATHBEG.road;
  const long = Math.hypot(bx - ax, bz - az);
  const off = (u: number): number => {
    const p = f.at(u, 0, 0);
    return Math.abs((p.x - ax) * (bz - az) - (p.z - az) * (bx - ax)) / long;
  };
  const lean = (off(to) - off(from)) / (to - from);
  /** How far out from the house the wall is, at so far along it. */
  const out = (u: number): number =>
    (off(from) + lean * (u - from) - RATHBEG.wall) * Math.sqrt(1 + lean * lean);
  const ground = (u: number, d: number): THREE.Vector3 => {
    const p = f.at(u, d, 0);
    return p.setY(lie(p.x, p.z));
  };
  const pier = (u: number, d = -out(u)): void => {
    const p = ground(u, d);
    const {x, z} = f.right;
    b.box(p.x, p.y - 0.5, p.z, x, z, 0.46, 0.46, 2.25, P.brick);
    b.box(p.x, p.y + 1.75, p.z, x, z, 0.6, 0.6, 0.12, P.sill);
    b.box(p.x, p.y + 1.87, p.z, x, z, 0.42, 0.42, 0.08, P.sill);
  };
  /** Upright bars with a spear on each, from one spot to another. */
  const bars = (p: THREE.Vector3, q: THREE.Vector3, sill: number): void => {
    const up = (e: THREE.Vector3, y: number): THREE.Vector3 =>
      e.clone().setY(e.y + y);
    for (const y of [sill + 0.1, 1.42]) {
      pipe(b, up(p, y), up(q, y), 0.022, P.steel);
    }
    const n = Math.max(1, Math.round(p.distanceTo(q) / 0.16));
    for (let k = 0; k <= n; k++) {
      const m = p.clone().lerp(q, k / n);
      pipe(b, up(m, sill), up(m, 1.5), 0.011, P.steel);
      if (k % 2 === 0) {
        drum(b, m.x, m.y + 1.5, m.z, 0.028, 0.004, 0.13, 4, P.steel);
      }
    }
  };
  const run = (u0: number, u1: number): void => {
    const [p, q] = [ground(u0, -out(u0)), ground(u1, -out(u1))];
    wallAlong(
      b,
      [
        [p.x, p.z],
        [q.x, q.z],
      ],
      lie,
      0.42,
      0.24,
      P.pale,
      P.sill,
    );
    bars(p, q, 0.5);
  };
  // A little gate for people, then the drive, then the railings.
  pier(from);
  pier(gap[0]);
  run(from + 0.23, gap[0] - 0.23);
  pier(gap[1]);
  for (let u = gap[1]; u < to - 1; u += piers) {
    const next = Math.min(u + piers, to);
    run(u + 0.23, next - 0.23);
    if (next < to - 0.1) {
      pier(next);
    }
  }
  // The gates, open and back along the drive.
  for (const [u, way] of [
    [gap[0] + 0.25, 0.25],
    [gap[1] - 0.25, -0.25],
  ]) {
    bars(ground(u, -out(u) + 0.3), ground(u + way, -out(u) + 2.2), 0.1);
  }
  // The wall on the right-hand side: low in front of the houses, then high.
  const block = new Paint(0xa9a69c, LAYER.concrete);
  for (const [d0, d1, tall] of [
    [-out(to) + 0.3, -6, 0.75],
    [-6, 19, 1.75],
  ]) {
    const [p, q] = [ground(to, d0), ground(to, d1)];
    wallAlong(
      b,
      [
        [p.x, p.z],
        [q.x, q.z],
      ],
      lie,
      tall,
      0.2,
      block,
      P.sill,
    );
  }
}
