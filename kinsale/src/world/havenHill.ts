import * as THREE from "three";
import {HAVEN_HILL} from "../config";
import {Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Face, Frame, glaze} from "./frame";
import {houseKit} from "./houseKit";
import {block, slab, wallBetween} from "./openings";
import {along, wallAlong} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";

// The bottom of Haven Hill, over Summercove: numbers 1, 2 and 3 behind their
// clipped hedges. All three began as the same house, two lean-to roofs of
// brown tiles that miss each other at the top, and each has been added to in
// its own way. Off Street View (October 2025) and the view from the air.
//
// Every front is the side to the harbour: `u` runs south along it from the
// north end, and `d` east, up the hill.

type Span = readonly [number, number];
type Line = ReadonlyArray<Span>;
type Kit = ReturnType<typeof houseKit>;
type Lie = (x: number, z: number) => number;

export function buildHavenHill(streets: Streets): THREE.Object3D {
  const lie = streets.top;
  const kit = houseKit(lie, 1972);
  one(kit, lie);
  two(kit, lie);
  three(kit, lie);
  gardens(kit, lie);
  kit.group.add(kit.b.tiles(townMaterial()));
  return kit.group;
}

const tiles = (): Paint => new Paint(HAVEN_HILL.tiles, LAYER.slate);
const dark = new THREE.Color(0x35383b);

/** Four walls under a roof that slopes one way: `y` is its height at the
 *  front and at the back. */
function leanTo(
  {b, low}: Kit,
  f: Frame,
  [u0, u1]: Span,
  [d0, d1]: Span,
  [y0, y1]: Span,
  wall: THREE.Color,
): void {
  for (const [way, d, y] of [
    ["front", d0, y0],
    ["back", d1, y1],
  ] as const) {
    const face = f.face(way, d);
    b.quad(
      face.at(u0, low, 0),
      face.at(u1, low, 0),
      face.at(u1, y, 0),
      face.at(u0, y, 0),
      face.out,
      wall,
    );
  }
  for (const [way, u] of [
    ["left", u0],
    ["right", u1],
  ] as const) {
    const face = f.face(way, u);
    b.quad(
      face.at(d0, low, 0),
      face.at(d1, low, 0),
      face.at(d1, y1, 0),
      face.at(d0, y0, 0),
      face.out,
      wall,
    );
  }
  // It hangs over at the gutter and the ends, and stops flush at the top.
  const fall = (y1 - y0) / (d1 - d0);
  const over = 0.22;
  const a = y0 < y1 ? d0 - over : d0;
  const c = y0 < y1 ? d1 : d1 + over;
  const at = (u: number, d: number, up: number): THREE.Vector3 =>
    f.at(u, d, y0 + (d - d0) * fall + up);
  const [l, r] = [u0 - over, u1 + over];
  const up = f.back.clone().multiplyScalar(-fall).setY(1).normalize();
  b.quad(
    at(l, a, 0.1),
    at(r, a, 0.1),
    at(r, c, 0.1),
    at(l, c, 0.1),
    up,
    tiles(),
  );
  const under = up.clone().negate();
  b.quad(
    at(l, a, -0.06),
    at(r, a, -0.06),
    at(r, c, -0.06),
    at(l, c, -0.06),
    under,
    dark,
  );
  for (const [p, q, n] of [
    [at(l, a, 0), at(r, a, 0), f.front],
    [at(l, c, 0), at(r, c, 0), f.back],
    [at(l, a, 0), at(l, c, 0), f.left],
    [at(r, a, 0), at(r, c, 0), f.right],
  ] as const) {
    const [e, g] = [p.clone(), q.clone()];
    e.y += 0.1;
    g.y += 0.1;
    b.quad(
      p.clone().setY(p.y - 0.06),
      q.clone().setY(q.y - 0.06),
      g,
      e,
      n,
      dark,
    );
  }
}

/** A box with a flat roof and a dark edge to it. */
function flatBox(
  {b, low}: Kit,
  f: Frame,
  u: Span,
  d: Span,
  y: Span,
  wall: THREE.Color,
): void {
  block(b, f, u, d, [y[0] || low, y[1]], wall);
  block(
    b,
    f,
    [u[0] - 0.05, u[1] + 0.05],
    [d[0] - 0.05, d[1] + 0.05],
    [y[1], y[1] + 0.12],
    dark,
  );
}

/** Plain glass in a thin dark frame, so many panes across and up. */
function glass(
  {b}: Kit,
  face: Face,
  [u0, u1]: Span,
  [y0, y1]: Span,
  across = 1,
  high = 1,
  frame: THREE.Color = dark,
): void {
  glaze(b, "square", face, (u0 + u1) / 2, y0, (u1 - u0) / 2, y1 - y0, 0.03);
  const w = 0.05;
  for (let k = 0; k <= across; k++) {
    const u = u0 + ((u1 - u0) * k) / across;
    slab(b, face, u - w, y0, u + w, y1, 0.07, frame);
  }
  for (let k = 0; k <= high; k++) {
    const y = y0 + ((y1 - y0) * k) / high;
    slab(b, face, u0 - w, y - w, u1 + w, y + w, 0.07, frame);
  }
}

/** Boards of red cedar, with a line of shadow under each. */
function cedar({b}: Kit, face: Face, u: Span, [y0, y1]: Span): void {
  slab(b, face, u[0], y0, u[1], y1, 0.04, new THREE.Color(0x5a2f1c));
  const wood = new Paint(HAVEN_HILL.cedar, LAYER.planks);
  const n = Math.round((y1 - y0) / 0.16);
  for (let k = 0; k < n; k++) {
    const y = y0 + ((y1 - y0) * k) / n;
    slab(b, face, u[0], y + 0.02, u[1], y + (y1 - y0) / n, 0.07, wood);
  }
}

/** Zinc, in upright sheets folded together at the edges. */
function zinc({b}: Kit, face: Face, [u0, u1]: Span, [y0, y1]: Span): void {
  const n = Math.max(1, Math.round((u1 - u0) / 0.45));
  for (let k = 0; k <= n; k++) {
    const u = u0 + ((u1 - u0) * k) / n;
    slab(b, face, u - 0.015, y0, u + 0.015, y1, 0.035, dark);
  }
}

function frameOf(
  {b}: Kit,
  lie: Lie,
  left: Span,
  right: Span,
): {f: Frame; wide: number} {
  // Level with the ground halfway along: they are dug in at the back.
  const foot = lie((left[0] + right[0]) / 2, (left[1] + right[1]) / 2) + 0.2;
  return wallBetween(b, left, right, foot);
}

/** Number 1: rooms in the roof, behind a tall glass box and two dormers in
 *  grey zinc, and a terrace out in front of them. */
function one(kit: Kit, lie: Lie): void {
  const H = HAVEN_HILL.one;
  const {b, render, flat} = kit;
  const {f, wide} = frameOf(kit, lie, H.left, H.right);
  const white = render(0xf0f0eb);
  const metal = flat(0x6f757a);
  const {deep, ridge} = H;
  const [eave, top] = H.y;
  leanTo(kit, f, [0, wide], [0, ridge], [eave, top], white);
  leanTo(kit, f, [0.25, wide], [ridge, deep], [top - 0.35, eave], white);
  const front = f.face("front", 0);
  for (const u of H.windows) {
    glass(kit, front, u, [0.55, 2.25]);
  }

  // The box: glass from the terrace to its lid, on the front and both cheeks.
  const [u0, u1] = H.box;
  const [out, lid] = [-1.3, 5.75];
  flatBox(kit, f, H.box, [out, ridge], [0, lid], metal);
  const face = f.face("front", out);
  glass(kit, face, [u0 + 0.35, u1 - 0.35], [0.1, 2.5], 2, 1);
  glass(kit, face, [u0 + 0.35, u1 - 0.35], [2.85, 5.35], 2, 2);
  zinc(kit, face, [u0, u1], [5.4, lid]);
  for (const [way, u] of [
    ["left", u0],
    ["right", u1],
  ] as const) {
    const cheek = f.face(way, u);
    glass(kit, cheek, [out + 0.3, 1], [2.95, 5.2], 2, 1);
    glass(kit, cheek, [out + 0.3, -0.1], [0.1, 2.5]);
    zinc(kit, cheek, [1.1, ridge], [3.4, lid]);
  }
  // The dormers either side of it.
  for (const [a, c] of H.dormers) {
    flatBox(kit, f, [a, c], [0.95, ridge], [eave, 5.1], metal);
    const look = f.face("front", 0.95);
    zinc(kit, look, [a, c], [eave, 5.1]);
    glass(kit, look, [a + 0.4, c - 0.4], [3.55, 4.8], 2, 1);
    for (const [way, u] of [
      ["left", a],
      ["right", c],
    ] as const) {
      zinc(kit, f.face(way, u), [0.95, ridge], [eave, 5.1]);
    }
  }
  const flue = f.at(u0 - 0.7, ridge - 0.4, top - 0.4);
  pipe(b, flue, flue.clone().setY(flue.y + 1.5), 0.1, dark);

  // The end to the road: a bay in more of the zinc, and two windows.
  const gable = f.face("right", wide);
  glass(kit, gable, [1.3, 2.7], [1, 2.05], 2, 1);
  block(b, f, [wide, wide + 1.1], H.bay, [kit.low, 2.35], metal);
  block(
    b,
    f,
    [wide, wide + 1.3],
    [H.bay[0] - 0.2, H.bay[1] + 0.2],
    [2.35, 3.05],
    metal,
  );
  const bay = f.face("right", wide + 1.1);
  zinc(
    kit,
    f.face("right", wide + 1.3),
    [H.bay[0] - 0.2, H.bay[1] + 0.2],
    [2.35, 3.05],
  );
  glass(kit, bay, [H.bay[0] + 0.3, H.bay[1] - 0.9], [0.1, 2.2], 2, 1);
  zinc(kit, bay, [H.bay[1] - 0.8, H.bay[1]], [0, 2.35]);
  glass(kit, gable, [8.1, 9.5], [0.7, 2], 1, 1);
  const back = f.face("back", deep);
  for (const u of [2, 5.4, 9, 12]) {
    glass(kit, back, [u - 0.65, u + 0.65], [1, 2.1], 2, 1);
  }
  // Rooflights up the slope behind.
  const slope = (top - 0.35 - eave) / (deep - ridge);
  const up = f.back.clone().multiplyScalar(slope).setY(1);
  const on = (u: number, d: number, over: number): THREE.Vector3 =>
    f.at(u, d, eave + (deep - d) * slope + over);
  for (const u of [3, 7, 11]) {
    for (const [d, half, over, color] of [
      [6.4, 0.42, 0.15, dark],
      [6.4, 0.34, 0.17, flat(0x9db4c4)],
    ] as const) {
      b.quad(
        on(u - half, d - half * 1.4, over),
        on(u + half, d - half * 1.4, over),
        on(u + half, d + half * 1.4, over),
        on(u - half, d + half * 1.4, over),
        up,
        color,
      );
    }
  }

  // The terrace, with a rail of steel and glass.
  const T = H.terrace;
  block(b, f, T.u, [-T.out, 0], [kit.low, -0.02], white, flat(0xb6b2a8));
  const edge = [
    f.at(T.u[0], -0.1, 0),
    f.at(T.u[0], -T.out + 0.08, 0),
    f.at(T.u[1], -T.out + 0.08, 0),
    f.at(T.u[1], -0.1, 0),
  ];
  for (let k = 0; k < 3; k++) {
    const [p, q] = [edge[k], edge[k + 1]];
    const n = Math.ceil(p.distanceTo(q) / 1.5);
    pipe(b, lifted(p, 1.02), lifted(q, 1.02), 0.025, metal);
    for (let s = 0; s <= n; s++) {
      const m = p.clone().lerp(q, s / n);
      pipe(b, m, lifted(m, 1.02), 0.02, metal);
    }
    pipe(b, lifted(p, 0.12), lifted(q, 0.12), 0.012, metal);
  }
}

const lifted = (p: THREE.Vector3, by: number): THREE.Vector3 =>
  p.clone().setY(p.y + by);

/** Number 2: two white boxes with flat roofs, cedar beside their windows, and
 *  what is left of the old house between and behind them. */
function two(kit: Kit, lie: Lie): void {
  const H = HAVEN_HILL.two;
  const {b, render, flat} = kit;
  const {f, wide} = frameOf(kit, lie, H.left, H.right);
  const white = render(0xf3f3f0);
  const grey = render(0x656c72);
  const {ridge, deep, set} = H;
  const [eave, top] = H.y;
  leanTo(
    kit,
    f,
    [H.north[1] - 1.2, wide - 0.4],
    [set, ridge],
    [eave, top],
    white,
  );
  leanTo(
    kit,
    f,
    [H.north[1] - 1.8, wide - 0.4],
    [ridge, deep],
    [top + 0.3, eave],
    white,
  );
  // The strip of cedar up the end, where one roof stands over the other.
  const end = f.face("left", H.north[1] - 1.8);
  cedar(kit, end, [ridge, ridge + 0.9], [0, top - 0.1]);
  glass(kit, end, [ridge + 2, ridge + 3.2], [0.9, 2], 1, 1);

  flatBox(kit, f, H.north, [0, 9.2], [0, 3.35], white);
  flatBox(kit, f, H.south, [0, 6], [0, 3.1], white);
  for (const [a, c] of [H.north, H.south]) {
    const face = f.face("front", 0);
    const mid = a + (c - a) * 0.54;
    glass(kit, face, [a + 0.12, mid], [0.5, 2.3]);
    cedar(kit, face, [mid + 0.06, c - 0.9], [0.5, 2.3]);
    // The glass goes round the corner.
    glass(kit, f.face("left", a), [0.1, 0.95], [0.5, 2.3]);
  }
  const north = f.face("left", H.north[0]);
  for (const d of [3.3, 5.6]) {
    glass(kit, north, [d - 0.28, d + 0.28], [0.75, 2.1]);
  }
  for (const d of [2.4, 7.6]) {
    pipe(b, north.at(d, 0, 0.07), north.at(d, 2.9, 0.07), 0.045, dark);
    slab(b, north, d - 0.13, 2.75, d + 0.13, 3, 0.16, dark);
  }

  // Between them, set back: grey, a panel of cedar and sliding doors.
  const back = f.face("front", set);
  const [m0, m1] = [H.north[1], H.south[0]];
  slab(b, back, m0, 0, m1, eave - 0.05, 0.03, grey);
  const gap = m1 - m0;
  cedar(kit, back, [m0 + 0.3, m0 + gap * 0.32], [0.05, 2.2]);
  glass(kit, back, [m0 + gap * 0.38, m1 - 0.4], [0.05, 2.2], 3, 1);
  block(b, f, [m0, m1], [-1.6, set], [kit.low, 0], flat(0xa9a69e));

  const rear = f.face("back", deep);
  for (const u of [7, 10.5, 14, 18]) {
    glass(kit, rear, [u - 0.6, u + 0.6], [0.95, 2.1], 2, 1);
  }
  const south = f.face("right", wide - 0.4);
  glass(kit, south, [7.6, 9.2], [0.1, 2.1], 2, 1);
  glass(kit, south, [10.4, 11.6], [0.95, 2.1], 1, 1);
  const flue = f.at(12, ridge - 1, top - 0.5);
  pipe(b, flue, lifted(flue, 1.35), 0.13, dark);
}

/** Number 3: pale blue, with a white conservatory looking down the harbour. */
function three(kit: Kit, lie: Lie): void {
  const H = HAVEN_HILL.three;
  const {b, render, flat, white, stack} = kit;
  const {f, wide} = frameOf(kit, lie, H.left, H.right);
  const blue = render(H.wall);
  const {ridge, deep, ahead} = H;
  const [eave, top] = H.y;
  leanTo(kit, f, [0, wide], [0, ridge], [eave, top], blue);
  leanTo(kit, f, [-ahead, wide - 5], [ridge, deep], [top + 0.35, eave], blue);
  leanTo(
    kit,
    f,
    [wide - 5, wide],
    [ridge, deep - 1.6],
    [top + 0.35, eave],
    blue,
  );
  const front = f.face("front", 0);
  glass(kit, front, [0.6, 2.1], [0.9, 2.05], 2, 1, white);
  glass(kit, front, [wide - 3.6, wide - 1.8], [0.9, 2.05], 2, 1, white);
  const north = f.face("left", 0);
  glass(kit, north, [2.4, 3.6], [0.95, 2.05], 1, 1, white);
  const south = f.face("right", wide);
  glass(kit, south, [2, 3.8], [0.95, 2.05], 2, 1, white);
  glass(kit, south, [7.4, 8.8], [0.95, 2.05], 2, 1, white);
  slab(b, south, 5, 0, 5.95, 2.1, 0.05, flat(0xe9e9e6));
  const back = f.face("back", deep);
  for (const u of [1, 4.2, 7]) {
    glass(kit, back, [u - 0.6, u + 0.6], [0.95, 2.05], 2, 1, white);
  }
  stack(f, 6.2, ridge - 0.7, top - 0.2, [0.7, 0.9, 0.95], blue, 1, dark);

  // The conservatory, on a wall of the same blue, its glass roof hipped.
  const [c0, c1] = H.conservatory;
  const out = -H.out;
  block(b, f, [c0, c1], [out, 0], [kit.low, 0.6], blue);
  const [sill, head] = [0.6, 2.25];
  glass(kit, f.face("front", out), [c0, c1], [sill, head], 8, 1, white);
  for (const [way, u] of [
    ["left", c0],
    ["right", c1],
  ] as const) {
    glass(kit, f.face(way, u), [out, 0], [sill, head], 4, 1, white);
  }
  const pane = flat(0xc9d6da);
  const crown = 3.15;
  const [r0, r1] = [c0 + H.out / 2, c1 - H.out / 2];
  const mid = out / 2;
  const [p, q] = [f.at(r0, mid, crown), f.at(r1, mid, crown)];
  const corner = (u: number, d: number): THREE.Vector3 =>
    f.at(u, d, head + 0.05);
  const slope = f.front.clone().setY(1.6).normalize();
  b.quad(corner(c0, out), corner(c1, out), q, p, slope, pane);
  b.quad(corner(c0, 0), corner(c1, 0), q, p, UP, pane);
  b.tri(corner(c0, out), corner(c0, 0), p, f.left.clone().setY(1.6), pane);
  b.tri(corner(c1, out), corner(c1, 0), q, f.right.clone().setY(1.6), pane);
  pipe(b, p, q, 0.05, white);
  for (let k = 0; k <= 8; k++) {
    const u = c0 + ((c1 - c0) * k) / 8;
    const to = Math.min(r1, Math.max(r0, u));
    pipe(b, corner(u, out), f.at(to, mid, crown), 0.03, white);
  }
}

/** Three flat rails on posts, following the ground. */
function rails(
  {b}: Kit,
  line: Line,
  lie: Lie,
  tall: number,
  color: THREE.Color,
): void {
  along(line, 2.3, lie, (p, q) => {
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const [dx, dz] = [(q.x - p.x) / len, (q.z - p.z) / len];
    for (const e of [p, q]) {
      b.box(e.x, e.y - 0.4, e.z, dx, dz, 0.1, 0.1, tall + 0.45, color);
    }
    const n = new THREE.Vector3(-dz, 0, dx);
    for (const up of [0.3, 0.62, 0.92]) {
      const at = (e: THREE.Vector3, out: number, y: number): THREE.Vector3 =>
        lifted(e, up * tall + y).addScaledVector(n, out);
      for (const s of [-1, 1]) {
        b.quad(
          at(p, s * 0.07, 0),
          at(q, s * 0.07, 0),
          at(q, s * 0.07, 0.13),
          at(p, s * 0.07, 0.13),
          n.clone().multiplyScalar(s),
          color,
        );
      }
      b.quad(
        at(p, -0.07, 0.13),
        at(q, -0.07, 0.13),
        at(q, 0.07, 0.13),
        at(p, 0.07, 0.13),
        UP,
        color,
      );
    }
  });
}

function gardens(kit: Kit, lie: Lie): void {
  const H = HAVEN_HILL;
  const {b, black, white, render, flat} = kit;
  // Clipped square, unlike the wild hedges that greenery.ts grows.
  const leaf = new Paint(H.leaf, LAYER.foliage);
  const lid = new Paint(H.leafTop, LAYER.foliage);
  for (const {line, tall, thick} of H.hedges) {
    wallAlong(b, line, lie, tall, thick, leaf, lid);
  }
  for (const line of H.blackRails) {
    rails(kit, line, lie, 1.15, black);
  }
  for (const line of H.whiteRails) {
    rails(kit, line, lie, 1.05, white);
  }
  for (const line of H.brownRails) {
    rails(kit, line, lie, 1.05, new Paint(0x7c5433, LAYER.planks));
  }
  // Along the fort road: rubble at the corner, then smooth and painted, with
  // a pier every so often.
  const rubble = new Paint(0x857c6d, LAYER.stone);
  wallAlong(b, H.rubble, lie, 1.7, 0.5, rubble, null);
  const painted = render(H.roadWall);
  wallAlong(b, H.painted, lie, 1.05, 0.25, painted, null);
  along(H.painted, 7.5, lie, p => {
    b.box(p.x, p.y - 0.5, p.z, 0.81, -0.58, 0.55, 0.45, 1.75, black);
  });
  // Number 1's gate stands open between two white piers, and the drives of
  // the two over the road have piers of their own.
  const pale = render(0xe9e8e2);
  const slates = new Paint(0x66686a, LAYER.stacked);
  const cap = flat(0xb9b7b0);
  for (const {at, stone} of H.piers) {
    const y = lie(...at);
    const [size, tall] = stone ? [0.95, 1.15] : [0.62, 1.6];
    b.box(
      at[0],
      y - 0.5,
      at[1],
      0.95,
      -0.3,
      size,
      size,
      tall + 0.5,
      stone ? slates : pale,
    );
    b.box(
      at[0],
      y + tall,
      at[1],
      0.95,
      -0.3,
      size + 0.14,
      size + 0.14,
      0.12,
      cap,
    );
  }
}
