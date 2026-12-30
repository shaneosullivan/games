import * as THREE from "three";
import {MULTOSE} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Face, Frame, arched, bar, glaze, outline} from "./frame";
import {Hole, thickWall} from "./masonry";
import {bunch} from "./outside";
import {railing, wallAlong} from "./planting";
import {placard} from "./signs";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";
import {drum} from "./trimmings";

// St Multose's, about 1190 and still in use, off photographs, Street View and
// the satellite picture, on the map's own outline. A tall tower on the north-
// west corner; one long roof that comes down low over the south aisle; a
// transept to the north, and the walls of another to the south that lost its
// roof long ago. In its own metres `u` is south of the ridge and `d` east of
// the west door.
//
// The big tombs, the railed one and the yew stand where they really do. The
// rest of the stones are the right kinds, as thick on the ground as they
// really are, but nobody has been round with a tape: which is where is made up.

type Spot = readonly [x: number, z: number];

function within(ring: ReadonlyArray<Spot>, x: number, z: number): boolean {
  let inside = false;
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const [ax, az] = ring[a];
    const [bx, bz] = ring[b];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) {
      inside = !inside;
    }
  }
  return inside;
}

function offLine(line: ReadonlyArray<Spot>, x: number, z: number): number {
  let best = Infinity;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k];
    const dx = line[k + 1][0] - ax;
    const dz = line[k + 1][1] - az;
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
    );
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

/** Whether a spot is in the churchyard, where only its own trees grow. */
export function inChurchyard(x: number, z: number): boolean {
  return within(MULTOSE.yard, x, z);
}

/** Its trees, and the great clipped yew by the west door. */
export function churchyardTrees(streets: Streets): Array<Plant> {
  const out: Array<Plant> = MULTOSE.trees.map(([x, z, size, shape]) => ({
    x,
    y: streets.top(x, z) - 0.15,
    z,
    size,
    shape: shape < 0 ? BUSH : shape,
  }));
  const Y = MULTOSE.yew;
  const [x, z] = Y.at;
  const random = rng(1190);
  // A column of dense shoots all the way to the ground, flat on top.
  for (let y = 0; y < Y.tall - 1.2; y += 1.25) {
    const round = y < 1 ? 0.85 : 1;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + y;
      const r = (Y.wide / 2 - 1.1) * round * (0.92 + random() * 0.14);
      out.push({
        x: x + Math.cos(a) * r,
        y: streets.top(x, z) + y - 0.3,
        z: z + Math.sin(a) * r,
        size: 0.6 + random() * 0.08,
        shape: BUSH,
        tint: Y.color,
      });
    }
  }
  out.push({
    x,
    y: streets.top(x, z) + Y.tall - 2.4,
    z,
    size: 1.05,
    shape: BUSH,
    tint: Y.color,
  });
  return out;
}

export function buildMultose(streets: Streets): THREE.Group {
  const b = new MeshBuilder();
  b.bare(0.6);
  church(b, streets);
  boundary(b, streets);
  const name = graves(b, streets);
  const group = b.tiles(townMaterial());
  group.add(name);
  return group;
}

function church(b: MeshBuilder, streets: Streets): void {
  const M = MULTOSE;
  const lie = (x: number, z: number): number => streets.top(x, z);
  const [wx, wz] = M.middle;
  const foot = lie(wx - 1, wz);
  const f = new Frame(b, M.middle, M.east, foot);
  const rubble = new Paint(M.stone, LAYER.stone);
  const dressed = new Paint(M.dressed, LAYER.concrete);
  const slate = new Paint(M.slate, LAYER.slate);
  const red = new Paint(M.door, LAYER.planks);
  const lead = new THREE.Color(M.lead);
  const iron = new THREE.Color(M.iron);
  const white = new THREE.Color(M.white);
  const deep = -1.6;

  const {ridge, fall, length} = M;
  /** How high the great roof is, so far out from the ridge. */
  const roof = (u: number): number => ridge - Math.abs(u) * fall;
  /** A flat wall: corners given as [along, height] on one of the sides. */
  const wall = (face: Face, points: ReadonlyArray<Spot>): void => {
    const [c0, y0] = points[0];
    for (let k = 1; k + 1 < points.length; k++) {
      b.tri(
        face.at(c0, y0, 0),
        face.at(points[k][0], points[k][1], 0),
        face.at(points[k + 1][0], points[k + 1][1], 0),
        face.out,
        rubble,
      );
    }
  };
  /** Part of a roof, by its corners. */
  const slope = (...c: Array<readonly [number, number, number]>): void => {
    const p = c.map(([u, d, y]) => f.at(u, d, y + 0.06));
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    if (n.y < 0) {
      n.negate();
    }
    if (p.length === 3) {
      b.tri(p[0], p[1], p[2], n, slate);
    } else {
      b.quad(p[0], p[1], p[2], p[3], n, slate);
    }
  };
  /** The stone along the top of a gable. */
  const coping = (
    u0: number,
    d0: number,
    y0: number,
    u1: number,
    d1: number,
    y1: number,
  ): void =>
    pipe(b, f.at(u0, d0, y0 + 0.1), f.at(u1, d1, y1 + 0.1), 0.17, dressed);
  const gutter = (
    u0: number,
    d0: number,
    u1: number,
    d1: number,
    y: number,
  ): void => pipe(b, f.at(u0, d0, y), f.at(u1, d1, y), 0.08, iron);
  const downpipe = (face: Face, c: number, top: number): void =>
    pipe(b, face.at(c, deep, 0.1), face.at(c, top, 0.1), 0.055, iron);

  /** Pointed lights side by side, the middle ones tallest, under one arch. */
  const lights = (
    face: Face,
    c: number,
    sill: number,
    half: number,
    tall: number,
    n: number,
    frame: THREE.Color,
    lattice = true,
  ): void => {
    arched(b, "pointed", face, c, sill, half, tall, 0.015, dressed);
    arched(b, "pointed", face, c, sill, half, tall, 0.09, dressed, 0.2);
    const edge = outline("pointed", half, tall);
    const under = (x: number): number => {
      for (let k = 1; k + 1 < edge.length; k++) {
        const [w0, y0] = edge[k];
        const [w1, y1] = edge[k + 1];
        if (x <= w0 && x >= w1) {
          return y0 + ((w0 - x) / (w0 - w1 || 1)) * (y1 - y0);
        }
      }
      return edge[1][1];
    };
    const wide = (half * 2) / n;
    const w = wide / 2 - 0.05;
    for (let k = 0; k < n; k++) {
      const off = -half + wide * (k + 0.5);
      const high = Math.min(
        tall - 0.1,
        under(Math.min(half * 0.98, Math.abs(off) + wide * 0.28)) + w * 0.5,
      );
      glaze(b, "pointed", face, c + off, sill + 0.05, w, high, 0.03);
      arched(
        b,
        "pointed",
        face,
        c + off,
        sill + 0.05,
        w - 0.03,
        high - 0.04,
        0.06,
        frame,
        0.05,
      );
      if (lattice) {
        // The lead: diamonds, near enough, as thin crossed lines.
        const top = high - w * 1.6;
        for (let y = 0.1; y + w * 2 < top; y += w * 1.1) {
          for (const s of [-1, 1]) {
            pipe(
              b,
              face.at(c + off - s * w, sill + 0.05 + y, 0.04),
              face.at(c + off + s * w, sill + 0.05 + y + w * 2, 0.04),
              0.008,
              lead,
            );
          }
        }
      } else {
        bar(
          b,
          face,
          c + off - 0.015,
          sill + 0.05,
          c + off + 0.015,
          sill + high - w,
          0.05,
          frame,
        );
        for (let y = 0.45; y < high - w; y += 0.45) {
          bar(
            b,
            face,
            c + off - w,
            sill + y,
            c + off + w,
            sill + y + 0.03,
            0.05,
            frame,
          );
        }
      }
    }
    const s = face.at(c, sill - 0.14, 0.08);
    b.box(
      s.x,
      s.y,
      s.z,
      -face.out.z,
      face.out.x,
      half * 2 + 0.5,
      0.2,
      0.16,
      dressed,
    );
  };
  const door = (face: Face, c: number, sill: number): void => {
    arched(b, "pointed", face, c, sill, 0.68, 2.3, 0.03, red);
    arched(b, "pointed", face, c, sill, 0.68, 2.3, 0.1, dressed, 0.24);
    for (const y of [0.5, 1.5]) {
      bar(b, face, c - 0.6, sill + y, c + 0.5, sill + y + 0.07, 0.05, iron);
    }
  };

  // ---- the long roof and what holds it up ----------------------------------
  const {aisle, chancel, tower: T, north, organ, stub} = M;
  const over = 0.25;
  const low = (u: number): number => roof(u + Math.sign(u) * over);
  const south = aisle.south + over;
  const inner = -(T.half * 2 + T.from);
  slope(
    [0, 0, ridge],
    [0, aisle.end, ridge],
    [south, aisle.end, low(aisle.south)],
    [south, 0, low(aisle.south)],
  );
  slope(
    [0, aisle.end, ridge],
    [0, length, ridge],
    [chancel + over, length, low(chancel)],
    [chancel + over, aisle.end, low(chancel)],
  );
  slope(
    [0, 0, ridge],
    [0, T.half * 2, ridge],
    [-T.from, T.half * 2, roof(T.from)],
    [-T.from, 0, roof(T.from)],
  );
  slope(
    [0, T.half * 2, ridge],
    [0, north.d1, ridge],
    [inner - over, north.d1, low(inner)],
    [inner - over, T.half * 2, low(inner)],
  );
  slope(
    [0, north.d1, ridge],
    [0, length, ridge],
    [-chancel - over, length, low(-chancel)],
    [-chancel - over, north.d1, low(-chancel)],
  );
  pipe(b, f.at(0, 0, ridge + 0.1), f.at(0, length, ridge + 0.1), 0.1, dressed);

  const west = f.face("front", 0);
  wall(west, [
    [0, deep],
    [aisle.south, deep],
    [aisle.south, roof(aisle.south)],
    [0, ridge],
    [-T.from, roof(T.from)],
    [-T.from, deep],
  ]);
  coping(0, 0, ridge, aisle.south, 0, roof(aisle.south));
  coping(0, 0, ridge, -T.from, 0, roof(T.from));
  const W = M.west;
  lights(west, W.at, W.sill, W.half, W.tall, 5, dressed);
  door(west, W.at, 0.1);
  bar(b, west, W.at - 0.25, 2.75, W.at + 0.25, 3.3, 0.04, white);
  lights(west, 7.2, 0.9, 0.62, 1.3, 2, dressed);
  bar(b, west, 4.3, 1.2, 4.95, 2.5, 0.05, white);
  downpipe(west, -T.from + 0.15, roof(T.from));

  const southWall = f.face("right", aisle.south);
  wall(southWall, [
    [0, deep],
    [aisle.end, deep],
    [aisle.end, roof(aisle.south)],
    [0, roof(aisle.south)],
  ]);
  gutter(south, 0, south, stub.d0, low(aisle.south) - 0.02);
  gutter(south, stub.d1, south, aisle.end, low(aisle.south) - 0.02);
  for (const [at, sill, half, tall, n, painted] of M.southWindows) {
    lights(
      southWall,
      at,
      sill,
      half,
      tall,
      n,
      painted ? white : dressed,
      !painted,
    );
  }
  downpipe(southWall, 21.4, roof(aisle.south));
  wall(f.face("back", aisle.end), [
    [chancel, deep],
    [aisle.south, deep],
    [aisle.south, roof(aisle.south)],
    [chancel, roof(chancel)],
  ]);
  coping(
    chancel,
    aisle.end,
    roof(chancel),
    aisle.south,
    aisle.end,
    roof(aisle.south),
  );

  const chancelSouth = f.face("right", chancel);
  const chancelNorth = f.face("left", -chancel);
  for (const [face, from] of [
    [chancelSouth, aisle.end],
    [chancelNorth, north.d1],
  ] as const) {
    wall(face, [
      [from, deep],
      [length, deep],
      [length, roof(chancel)],
      [from, roof(chancel)],
    ]);
  }
  gutter(
    chancel + over,
    aisle.end,
    chancel + over,
    length,
    low(chancel) - 0.02,
  );
  gutter(
    -chancel - over,
    north.d1,
    -chancel - over,
    length,
    low(chancel) - 0.02,
  );
  lights(chancelSouth, 32.2, 2.6, 0.75, 3.3, 2, white, false);
  lights(chancelSouth, 37.4, 2.6, 0.75, 3.3, 2, white, false);
  const east = f.face("back", length);
  wall(east, [
    [0, deep],
    [chancel, deep],
    [chancel, roof(chancel)],
    [0, ridge],
    [-chancel, roof(chancel)],
    [-chancel, deep],
  ]);
  lights(east, 0, 2.7, 1.9, 5, 5, dressed);
  for (const s of [-1, 1]) {
    coping(0, length, ridge, s * chancel, length, roof(chancel));
  }
  f.box(0, length, ridge, 0.4, 0.3, 0.45, dressed);
  f.box(0, length, ridge + 0.4, 0.17, 0.17, 1.15, dressed);
  f.box(0, length, ridge + 0.95, 0.75, 0.17, 0.17, dressed);

  // ---- north side ------------------------------------------------------------
  const aisleNorth = f.face("left", inner);
  wall(aisleNorth, [
    [T.half * 2, deep],
    [north.d0, deep],
    [north.d0, roof(inner)],
    [T.half * 2, roof(inner)],
  ]);
  lights(
    aisleNorth,
    (T.half * 2 + north.d0) / 2,
    1.1,
    0.85,
    2.9,
    2,
    white,
    false,
  );
  gutter(inner - over, T.half * 2, inner - over, north.d0, low(inner) - 0.02);
  const mid = (north.d0 + north.d1) / 2;
  const n = north.out;
  const gable = f.face("left", -n);
  wall(gable, [
    [north.d0, deep],
    [north.d1, deep],
    [north.d1, north.eave],
    [mid, north.apex],
    [north.d0, north.eave],
  ]);
  lights(gable, mid, 1.9, 2.3, 4.4, 5, dressed);
  // Where the great roof is as high as this one's ridge, and as its eaves.
  const meets = (y: number): number => -(ridge - y) / fall;
  for (const [d, s, way] of [
    [north.d0, -1, "front"],
    [north.d1, 1, "back"],
  ] as const) {
    wall(f.face(way, d), [
      [-n, deep],
      [meets(north.eave), deep],
      [meets(north.eave), north.eave],
      [-n, north.eave],
    ]);
    slope(
      [-n, mid, north.apex],
      [meets(north.apex), mid, north.apex],
      [meets(north.eave), d + s * over, north.eave - 0.13],
      [-n, d + s * over, north.eave - 0.13],
    );
    coping(-n, mid, north.apex, -n, d, north.eave);
    gutter(
      -n,
      d + s * over,
      meets(north.eave),
      d + s * over,
      north.eave - 0.15,
    );
  }
  const side = f.face("front", north.d0);
  lights(side, -n + 4.4, 0.8, 0.5, 1.7, 2, dressed);
  lights(side, -n + 6.6, 0.8, 0.5, 1.9, 2, dressed);
  downpipe(side, -n + 2.7, north.eave);
  // The chimney of the stove that kept it warm.
  f.box(-n + 5.6, mid, north.apex - 0.4, 0.55, 0.55, 1.4, dressed);
  drum(
    b,
    f.at(-n + 5.6, mid, 0).x,
    foot + north.apex + 1,
    f.at(-n + 5.6, mid, 0).z,
    0.16,
    0.12,
    0.45,
    8,
    new THREE.Color(0xb06a48),
  );
  // The organ's lean-to, with the vestry door in it.
  const o = f.face("left", -organ.out);
  wall(o, [
    [north.d1, deep],
    [organ.end, deep],
    [organ.end, organ.low],
    [north.d1, organ.low],
  ]);
  wall(f.face("back", organ.end), [
    [-organ.out, deep],
    [-chancel, deep],
    [-chancel, organ.high],
    [-organ.out, organ.low],
  ]);
  slope(
    [-chancel, north.d1, organ.high],
    [-chancel, organ.end + over, organ.high],
    [-organ.out - over, organ.end + over, organ.low - 0.1],
    [-organ.out - over, north.d1, organ.low - 0.1],
  );
  door(o, north.d1 + 1.6, 0.1);
  lights(o, north.d1 + 5.4, 0.9, 0.9, 2.8, 3, white, false);

  // ---- the south transept ------------------------------------------------------
  // Where it joined on there is still a gable, and a little roof behind it.
  const sm = (stub.d0 + stub.d1) / 2;
  const eave = roof(aisle.south);
  b.tri(
    southWall.at(stub.d0, eave, 0),
    southWall.at(stub.d1, eave, 0),
    southWall.at(sm, stub.apex, 0),
    southWall.out,
    rubble,
  );
  for (const d of [stub.d0, stub.d1]) {
    slope(
      [aisle.south, sm, stub.apex],
      [-meets(stub.apex), sm, stub.apex],
      [aisle.south, d, eave],
    );
    coping(aisle.south, sm, stub.apex, aisle.south, d, eave);
  }
  lights(southWall, sm, 1.6, 1.05, 4.2, 3, dressed);
  ruin(b, f, rubble, dressed);

  // ---- the tower ---------------------------------------------------------------
  const tu = -T.from - T.half;
  const td = T.half;
  /** Half its width at a height: it leans in a little all the way up. */
  const half = (y: number): number =>
    y > T.string
      ? T.upper
      : T.half - (T.half - T.under) * Math.max(0, y / T.string);
  const sides = (["front", "back", "left", "right"] as const).map(way => {
    const flat = way === "front" || way === "back";
    const s = way === "back" || way === "right" ? 1 : -1;
    const face: Face = {
      at: (c, y, p) =>
        flat
          ? f.at(tu + c, td + s * (half(y) + p), y)
          : f.at(tu + s * (half(y) + p), td + c, y),
      out: f[way],
    };
    return {way, face};
  });
  const brick = new Paint(M.brick, LAYER.brick);
  const dark = new THREE.Color(0x1c1d1d);
  const louvred = (
    face: Face,
    sill: number,
    w: number,
    tall: number,
    rim: THREE.Color,
  ): void => {
    arched(b, "round", face, 0, sill, w, tall, 0.02, dark);
    arched(b, "round", face, 0, sill, w, tall, 0.07, rim, 0.17);
    for (let y = 0.08; y < tall - w * 0.4; y += 0.2) {
      const reach =
        y > tall - w ? Math.sqrt(w * w - (y - tall + w) ** 2) - 0.02 : w - 0.02;
      const at = (c: number, up: number, p: number): THREE.Vector3 =>
        face.at(c, sill + y + up, p);
      b.quad(
        at(-reach, 0, 0.09),
        at(reach, 0, 0.09),
        at(reach, 0.13, 0.03),
        at(-reach, 0.13, 0.03),
        face.out,
        lead,
      );
    }
    const s = face.at(0, sill - 0.1, 0.06);
    b.box(
      s.x,
      s.y,
      s.z,
      -face.out.z,
      face.out.x,
      w * 2 + 0.5,
      0.2,
      0.1,
      dressed,
    );
  };
  for (const {way, face} of sides) {
    const h0 = half(deep);
    const h1 = half(T.string);
    b.quad(
      face.at(-h0, deep, 0),
      face.at(h0, deep, 0),
      face.at(h1, T.string, 0),
      face.at(-h1, T.string, 0),
      face.out,
      rubble,
    );
    b.quad(
      face.at(-T.upper, T.string + 0.01, 0),
      face.at(T.upper, T.string + 0.01, 0),
      face.at(T.upper, T.top, 0),
      face.at(-T.upper, T.top, 0),
      face.out,
      rubble,
    );
    // The parapet sweeps up to a point at each corner.
    const lift = (c: number): number =>
      T.top + T.horn * Math.pow(Math.abs(c) / T.upper, 4);
    const steps = 12;
    for (let k = 0; k < steps; k++) {
      const c0 = -T.upper + (2 * T.upper * k) / steps;
      const c1 = c0 + (2 * T.upper) / steps;
      for (const [p, s] of [
        [0, 1],
        [-0.38, -1],
      ]) {
        b.quad(
          face.at(c0, T.top - (s < 0 ? 0.9 : 0), p),
          face.at(c1, T.top - (s < 0 ? 0.9 : 0), p),
          face.at(c1, lift(c1), p),
          face.at(c0, lift(c0), p),
          face.out.clone().multiplyScalar(s),
          rubble,
        );
      }
      b.quad(
        face.at(c0, lift(c0) + 0.05, 0.06),
        face.at(c1, lift(c1) + 0.05, 0.06),
        face.at(c1, lift(c1) + 0.05, -0.44),
        face.at(c0, lift(c0) + 0.05, -0.44),
        UP,
        lead,
      );
      b.quad(
        face.at(c0, lift(c0) - 0.08, 0.06),
        face.at(c1, lift(c1) - 0.08, 0.06),
        face.at(c1, lift(c1) + 0.05, 0.06),
        face.at(c0, lift(c0) + 0.05, 0.06),
        face.out,
        lead,
      );
    }
    louvred(face, T.bell, 0.55, 2.15, brick);
    // The roof of the nave is up against it on two sides, lower down.
    louvred(face, T.lancet, 0.32, 1.95, dressed);
    const holes =
      way === "left" || way === "front" ? T.slits : T.slits.slice(0, 1);
    for (const [c, y, w, tall] of holes) {
      bar(
        b,
        face,
        c - w / 2 - 0.13,
        y - 0.13,
        c + w / 2 + 0.13,
        y + tall + 0.16,
        0.02,
        dressed,
      );
      bar(b, face, c - w / 2, y, c + w / 2, y + tall, 0.04, dark);
    }
  }
  for (const [y, wide, tall, stone] of [
    [T.string - 0.16, half(T.string) + 0.14, 0.34, dressed],
    [T.top - 0.55, T.upper + 0.09, 0.16, dressed],
  ] as const) {
    f.box(tu, td, y, wide * 2, wide * 2, tall, stone);
  }
  for (const a of [-1, 1]) {
    for (const c of [-1, 1]) {
      const p = f.at(tu + a * T.pinnacle, td + c * T.pinnacle, T.string + 0.18);
      drum(b, p.x, p.y, p.z, 0.33, 0.33, 0.85, 12, brick);
      drum(b, p.x, p.y + 0.85, p.z, 0.44, 0.44, 0.14, 12, dressed);
      drum(b, p.x, p.y + 0.99, p.z, 0.36, 0.27, 0.22, 12, dressed);
      drum(b, p.x, p.y + 1.21, p.z, 0.27, 0.04, 0.2, 12, dressed);
    }
  }
  f.box(tu, td, T.top - 0.9, T.upper * 2 - 0.3, T.upper * 2 - 0.3, 0.1, lead);
  const tip = f.at(tu, td, T.spire);
  const base = T.top - 0.8;
  for (const [a, c] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]) {
    const h = T.spireHalf;
    b.tri(
      f.at(tu + (a || -1) * h, td + (c || -1) * h, base),
      f.at(tu + (a || 1) * h, td + (c || 1) * h, base),
      tip,
      f.right.clone().multiplyScalar(a).addScaledVector(f.back, c).setY(0.4),
      slate,
    );
  }
  // The weathervane, with its four arms and an arrow over them.
  const v = (u: number, d: number, y: number): THREE.Vector3 =>
    f.at(tu + u, td + d, T.spire + y);
  pipe(b, v(0, 0, -0.3), v(0, 0, 1.6), 0.035, iron);
  pipe(b, v(-0.6, 0, 0.6), v(0.6, 0, 0.6), 0.025, iron);
  pipe(b, v(0, -0.6, 0.6), v(0, 0.6, 0.6), 0.025, iron);
  pipe(b, v(-0.55, -0.45, 1.45), v(0.55, 0.45, 1.45), 0.03, iron);
  for (const y of [-0.14, 0.14]) {
    pipe(b, v(0.55, 0.45, 1.45), v(0.3, 0.25, 1.45 + y), 0.03, iron);
    pipe(b, v(-0.55, -0.45, 1.45 + y), v(-0.3, -0.25, 1.45), 0.03, iron);
  }

  // The way in is through the foot of it: a round arch worn soft, with a
  // small pointed one over it where a saint once stood.
  const {face: way} = sides[2];
  arched(b, "round", way, 0, 0.42, 0.72, 2.5, 0.03, dark);
  arched(b, "round", way, 0, 0.42, 0.72, 2.5, 0.13, dressed, 0.27);
  arched(b, "round", way, 0, 3.35, 0.3, 0.62, 0.03, rubble);
  arched(b, "pointed", way, 0, 3.35, 0.42, 0.95, 0.16, dressed, 0.24);
  // One leaf of the door, standing open.
  const leaf = way.at(-0.66, 0.45, 0.4);
  b.box(leaf.x, leaf.y, leaf.z, way.out.x, way.out.z, 0.75, 0.07, 1.95, red);
  for (const [k, y] of [
    [0, 0.3],
    [1, 0.12],
  ]) {
    f.box(
      tu - half(0) - 0.35 - k * 0.32,
      td,
      -0.6,
      0.9,
      2.3 + k * 0.5,
      0.6 + y,
      dressed,
    );
  }
  pipe(b, way.at(1.15, 0, 1.3), way.at(1.15, 1, 1.3), 0.025, iron);
  pipe(b, way.at(1.15, 1, 1.3), way.at(1.05, 1.3, 0.1), 0.025, iron);
  const lamp = way.at(0, 5, 0.3);
  drum(b, lamp.x, lamp.y, lamp.z, 0.11, 0.2, 0.45, 6, iron);
}

/** What is left of the south transept: a gable with three tall lights in it,
 *  a side wall with an archway, and one that has mostly come down. */
function ruin(
  b: MeshBuilder,
  f: Frame,
  stone: THREE.Color,
  dressed: THREE.Color,
): void {
  const {stub, aisle, ruin: R} = MULTOSE;
  const thick = R.thick;
  /** A length of wall between two spots, thick to the left of them. */
  const raise = (
    from: Spot,
    to: Spot,
    into: Spot,
    top: (s: number) => number,
    holes: Array<Hole>,
    marks: Array<number>,
  ): void => {
    const p = ([u, d]: Spot): {x: number; z: number} => {
      const at = f.at(u, d, 0);
      return {x: at.x, z: at.z};
    };
    thickWall(
      b,
      p(from),
      p(to),
      p([from[0] + into[0] * thick, from[1] + into[1] * thick]),
      p([to[0] + into[0] * thick, to[1] + into[1] * thick]),
      f.foot - 1.2,
      s => f.foot + top(s),
      holes.map(h => ({...h, y0: h.y0 + f.foot, y1: h.y1 + f.foot})),
      stone,
      true,
      marks,
    );
  };
  /** Turns a square hole into a pointed one, on both faces of the wall. */
  const point = (faces: Array<Face>, c: number, h: Hole): void => {
    const half = (h.s1 - h.s0) / 2;
    const tall = h.y1 - h.y0;
    const edge = outline("pointed", half, tall);
    for (const face of faces) {
      for (let k = 1; k + 1 < edge.length; k++) {
        for (const s of [-1, 1]) {
          b.quad(
            face.at(c + s * edge[k][0], h.y0 + edge[k][1], 0),
            face.at(c + s * edge[k + 1][0], h.y0 + edge[k + 1][1], 0),
            face.at(c + s * edge[k + 1][0], h.y1, 0),
            face.at(c + s * edge[k][0], h.y1, 0),
            face.out,
            stone,
          );
        }
      }
      arched(b, "pointed", face, c, h.y0, half, tall, 0.05, dressed, 0.17);
    }
  };
  const {d0, d1} = stub;
  const mid = (d0 + d1) / 2;
  const wide = d1 - d0;
  const w = R.window;
  const window: Hole = {
    s0: wide / 2 - w.half,
    s1: wide / 2 + w.half,
    y0: w.sill,
    y1: w.sill + w.tall,
  };
  raise(
    [R.out, d0],
    [R.out, d1],
    [-1, 0],
    s => {
      // Stones have gone from the top of it, here and there.
      const step = Math.abs(((s * 1.7) % 1) - 0.5) * 0.45;
      const slant = R.eave + Math.min(s, wide - s) * R.pitch;
      return Math.min(slant, R.apex) - step;
    },
    [window],
    Array.from({length: 22}, (_, k) => (k * wide) / 22),
  );
  const outer = f.face("right", R.out);
  const back = f.face("left", R.out - thick);
  point([outer, back], mid, window);
  for (const s of [-1, 1]) {
    const p = f.at(R.out - thick / 2, mid + (s * w.half) / 3, w.sill);
    const {x, z} = f.right;
    b.box(p.x, p.y, p.z, x, z, 0.22, 0.13, w.tall - 0.45, dressed);
  }
  // West: an archway through it. East: broken down past the middle.
  const long = R.out - thick - aisle.south;
  const arch: Hole = {s0: 2.4, s1: 4.6, y0: 0.4, y1: 4};
  raise(
    [aisle.south, d0],
    [R.out - thick, d0],
    [0, 1],
    s => 4.9 - Math.abs(((s * 1.3) % 1) - 0.5) * 0.5,
    [arch],
    Array.from({length: 14}, (_, k) => (k * long) / 14),
  );
  point(
    [f.face("front", d0), f.face("back", d0 + thick)],
    aisle.south + 3.5,
    arch,
  );
  raise(
    [aisle.south, d1],
    [R.out - thick, d1],
    [0, -1],
    s => {
      const gone = Math.max(0, 1 - Math.abs(s - long * 0.55) / 2);
      return 4.6 - gone * 2 - Math.abs(((s * 1.9) % 1) - 0.5) * 0.5;
    },
    [],
    Array.from({length: 18}, (_, k) => (k * long) / 18),
  );
}

/** The wall all round, and the gates on Church Square. */
function boundary(b: MeshBuilder, streets: Streets): void {
  const M = MULTOSE;
  const lie = (x: number, z: number): number => streets.top(x, z);
  const stone = new Paint(M.wall.color, LAYER.stone);
  const dressed = new Paint(M.wall.pier, LAYER.ashlar);
  const cap = new Paint(M.dressed, LAYER.concrete);
  const iron = new THREE.Color(M.iron);
  const run = (line: ReadonlyArray<Spot>, over: number): void => {
    // The top is set by the higher side and the foot by the lower one: from
    // the street it holds the churchyard up.
    const spots: Array<Spot> = [];
    const heights = new Map<string, number>();
    const key = (x: number, z: number): string =>
      `${x.toFixed(2)},${z.toFixed(2)}`;
    const tops: Array<number> = [];
    for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k];
      const [bx, bz] = line[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const pieces = Math.max(1, Math.round(len / 1.4));
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      for (let s = k === 0 ? 0 : 1; s <= pieces; s++) {
        const x = ax + ((bx - ax) * s) / pieces;
        const z = az + ((bz - az) * s) / pieces;
        const near = [-1.8, 0, 1.8].map(o => lie(x + nx * o, z + nz * o));
        spots.push([x, z]);
        tops.push(
          Math.max(
            Math.max(...near) + over,
            Math.min(...near) + M.wall.leastOutside,
          ),
        );
      }
    }
    const smooth = tops.map((_, k) => {
      const some = tops.slice(Math.max(0, k - 3), k + 4);
      return some.reduce((sum, y) => sum + y, 0) / some.length;
    });
    const tall = 4;
    spots.forEach(([x, z], k) => heights.set(key(x, z), smooth[k] - tall));
    wallAlong(
      b,
      spots,
      (x, z) => heights.get(key(x, z)) ?? lie(x, z),
      tall,
      M.wall.thick,
      stone,
      null,
    );
  };
  const G = M.gate;
  run(M.wall.line, M.wall.over);
  run(M.wall.between, 0.7);

  for (const [x, z] of [G.left, G.right]) {
    const y = lie(x, z);
    const ux = (G.right[0] - G.left[0]) / G.wide;
    const uz = (G.right[1] - G.left[1]) / G.wide;
    b.box(x, y - 0.6, z, ux, uz, 1.05, 1.05, 1, cap);
    b.box(x, y + 0.4, z, ux, uz, 0.86, 0.86, G.tall - 0.4, dressed);
    b.box(x, y + G.tall, z, ux, uz, 1.02, 1.02, 0.12, cap);
    b.box(x, y + G.tall + 0.12, z, ux, uz, 1.22, 1.22, 0.16, cap);
    b.box(x, y + G.tall + 0.28, z, ux, uz, 0.6, 0.6, 0.18, cap);
    // The urns.
    let up = y + G.tall + 0.46;
    for (const [r0, r1, h] of [
      [0.2, 0.1, 0.14],
      [0.1, 0.12, 0.12],
      [0.14, 0.34, 0.24],
      [0.34, 0.36, 0.26],
      [0.42, 0.42, 0.07],
      [0.3, 0.14, 0.14],
      [0.09, 0.05, 0.14],
    ]) {
      drum(b, x, up, z, r0, r1, h, 14, cap);
      up += h;
    }
  }
  // Iron gates, folded back, under an arch of scrollwork.
  const y = Math.max(lie(...G.left), lie(...G.right));
  const at = (s: number, up: number): THREE.Vector3 =>
    new THREE.Vector3(
      G.left[0] + (G.right[0] - G.left[0]) * s,
      y + up,
      G.left[1] + (G.right[1] - G.left[1]) * s,
    );
  const inset = 0.5 / G.wide;
  const span = 1 - inset * 2;
  const rise = (t: number): number => 2.75 + Math.sin(t * Math.PI) * 0.75;
  for (let k = 0; k < 16; k++) {
    const [t0, t1] = [k / 16, (k + 1) / 16];
    const [s0, s1] = [inset + t0 * span, inset + t1 * span];
    pipe(b, at(s0, rise(t0)), at(s1, rise(t1)), 0.025, iron);
    pipe(b, at(s0, 2.6), at(s1, 2.6), 0.025, iron);
    pipe(b, at(s0, 2.6), at(s0, rise(t0)), 0.014, iron);
    // A scroll in every other gap.
    if (k % 2 === 0 && k > 1 && k < 14) {
      const r = (rise(t0) - 2.6) * 0.3;
      const c = (a: number): THREE.Vector3 =>
        at(
          (s0 + s1) / 2 + (Math.cos(a) * r) / G.wide,
          (2.6 + rise(t0)) / 2 + Math.sin(a) * r,
        );
      for (let a = 0; a < 10; a++) {
        pipe(b, c(a * 0.63), c((a + 1) * 0.63), 0.013, iron);
      }
    }
  }
  const [ix, iz] = G.inward;
  for (const [x, z] of [at(inset, 0), at(1 - inset, 0)].map((p): Spot => [
    p.x,
    p.z,
  ])) {
    railing(
      b,
      [
        [x, z],
        [x + ix * 1.35, z + iz * 1.35],
      ],
      () => y + 0.05,
      "iron",
      2.45,
    );
  }
}

/** A name cut into a stone: dark, with the light on the lower edge of it. */
const carved =
  (name: string) =>
  (ctx: CanvasRenderingContext2D, w: number, h: number): void => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${h * 0.66}px Georgia, "Times New Roman", serif`;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(name, w / 2 + 2, h / 2 + 3, w * 0.96);
    ctx.fillStyle = "#26241f";
    ctx.fillText(name, w / 2, h / 2, w * 0.96);
  };

/** A bunch of flowers in paper, leaning on a stone behind it. `tip` is where
 *  the stalks are and `mouth` the middle of the flowers. */
function bouquet(
  b: MeshBuilder,
  tip: THREE.Vector3,
  mouth: THREE.Vector3,
): void {
  const {flowers, paper, ribbon} = MULTOSE.graves.named;
  const way = mouth.clone().sub(tip).normalize();
  const side = new THREE.Vector3(0, 0, 1).cross(way).normalize();
  const over = way.clone().cross(side);
  const wrap = new THREE.Color(paper);
  const ring = (k: number, along: number, r: number): THREE.Vector3 => {
    const a = (k / 10) * Math.PI * 2;
    return tip
      .clone()
      .lerp(mouth, along)
      .addScaledVector(side, Math.cos(a) * r)
      .addScaledVector(over, Math.sin(a) * r);
  };
  for (let k = 0; k < 10; k++) {
    const n = ring(k + 0.5, 0, 1).sub(tip);
    const back = n.clone().negate();
    const [p, q] = [ring(k, 0, 0.035), ring(k + 1, 0, 0.035)];
    const [r, s] = [ring(k + 1, 0.9, 0.15), ring(k, 0.9, 0.15)];
    b.quad(p, q, r, s, n, wrap);
    b.quad(q, p, s, r, back, wrap);
  }
  // Tied round where they are held.
  pipe(b, ring(0, 0.24, 0), ring(0, 0.34, 0), 0.078, new THREE.Color(ribbon));
  const random = rng(77);
  for (let k = 0; k < 8; k++) {
    const at = ring(k * 1.43, 1, k === 7 ? 0 : 0.09);
    const kinds = [flowers[k % flowers.length]];
    bunch(b, at, [0.08, 0.08, 0.08], random, 0.85, kinds);
  }
}

/** Every tomb and headstone; and the letters on the one that has a name. */
function graves(b: MeshBuilder, streets: Streets): THREE.Mesh {
  const M = MULTOSE;
  const random = rng(1558);
  const lie = (x: number, z: number): number => streets.top(x, z);
  const iron = new THREE.Color(M.iron);
  const pick = (from: ReadonlyArray<number>): number =>
    from[Math.floor(random() * from.length)];
  const old = (): THREE.Color =>
    new Paint(pick(M.graves.old), LAYER.concrete).multiplyScalar(
      0.85 + random() * 0.3,
    );

  /** A slab cut to an outline, stood up at a spot, turned and leaning. */
  const slab = (
    x: number,
    y: number,
    z: number,
    turn: number,
    lean: number,
    shape: ReadonlyArray<Spot>,
    thick: number,
    color: THREE.Color,
    // Where every corner of it can be seen from, to fill it in from there.
    hub = 0,
  ): void => {
    const right = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn));
    const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
    const up = out.clone().multiplyScalar(Math.sin(lean)).setY(Math.cos(lean));
    const face = out
      .clone()
      .multiplyScalar(Math.cos(lean))
      .setY(-Math.sin(lean));
    const at = (u: number, h: number, t: number): THREE.Vector3 =>
      new THREE.Vector3(x, y, z)
        .addScaledVector(right, u)
        .addScaledVector(up, h)
        .addScaledVector(face, t);
    const half = thick / 2;
    const back = face.clone().negate();
    for (let k = 0; k + 1 < shape.length; k++) {
      const [u0, h0] = shape[k];
      const [u1, h1] = shape[k + 1];
      b.tri(at(0, hub, half), at(u0, h0, half), at(u1, h1, half), face, color);
      b.tri(
        at(0, hub, -half),
        at(u0, h0, -half),
        at(u1, h1, -half),
        back,
        color,
      );
      const n = right
        .clone()
        .multiplyScalar(h1 - h0)
        .addScaledVector(up, u0 - u1)
        .normalize();
      b.quad(
        at(u0, h0, -half),
        at(u0, h0, half),
        at(u1, h1, half),
        at(u1, h1, -half),
        n,
        color,
      );
    }
  };
  /** From the right-hand foot over the top to the left: how each is cut. */
  const cut = (kind: number, w: number, h: number): Array<Spot> => {
    const half: Array<Spot> = [[w, -0.4]];
    if (kind === 0) {
      // Round.
      for (let k = 0; k <= 5; k++) {
        const a = (k / 5) * (Math.PI / 2);
        half.push([w * Math.cos(a), h - w * 0.8 + w * 0.8 * Math.sin(a)]);
      }
    } else if (kind === 1) {
      // Round, between two shoulders.
      half.push([w, h - w * 0.75], [w * 0.72, h - w * 0.62]);
      for (let k = 0; k <= 4; k++) {
        const a = (k / 4) * (Math.PI / 2);
        half.push([
          w * 0.66 * Math.cos(a),
          h - w * 0.6 + w * 0.6 * Math.sin(a),
        ]);
      }
    } else if (kind === 2) {
      // Pointed, like a church window.
      half.push([w, h - w * 1.1], [w * 0.72, h - w * 0.5], [0, h]);
    } else {
      half.push([w, h - w * 0.12], [w * 0.8, h], [0, h]);
    }
    return [
      ...half,
      ...half
        .slice(0, -1)
        .reverse()
        .map(([u, y]): Spot => [-u, y]),
    ];
  };
  const headstone = (
    x: number,
    z: number,
    turn: number,
    color: THREE.Color,
    fresh: boolean,
  ): void => {
    const lean = (random() - 0.5) * (fresh ? 0.03 : 0.26);
    const w = fresh ? 0.36 + random() * 0.12 : 0.26 + random() * 0.18;
    const h = fresh ? 0.85 + random() * 0.3 : 0.55 + random() * 1.05;
    const y = lie(x, z);
    slab(
      x,
      y,
      z,
      turn,
      lean,
      cut(Math.floor(random() * 4), w, h),
      0.1 + random() * 0.05,
      color,
    );
    if (fresh) {
      b.box(
        x,
        y - 0.2,
        z,
        -Math.sin(turn),
        Math.cos(turn),
        w * 2 + 0.25,
        0.34,
        0.32,
        color,
      );
    }
  };
  const cross = (
    x: number,
    z: number,
    turn: number,
    h: number,
    color: THREE.Color,
  ): void => {
    const y = lie(x, z);
    const ux = -Math.sin(turn);
    const uz = Math.cos(turn);
    b.box(x, y - 0.3, z, ux, uz, 0.85, 0.65, 0.5, color);
    b.box(x, y + 0.2, z, ux, uz, 0.6, 0.45, 0.24, color);
    const t = 0.17;
    const a = h * 0.29;
    const m = h * 0.7;
    slab(
      x,
      y + 0.42,
      z,
      turn,
      (random() - 0.5) * 0.06,
      [
        [t * 0.6, 0],
        [t * 0.45, m - 0.09],
        [a, m - 0.09],
        [a, m + 0.09],
        [t * 0.45, m + 0.09],
        [t * 0.45, h],
        [-t * 0.45, h],
        [-t * 0.45, m + 0.09],
        [-a, m + 0.09],
        [-a, m - 0.09],
        [-t * 0.45, m - 0.09],
        [-t * 0.6, 0],
        [t * 0.6, 0],
      ],
      0.14,
      color,
      m,
    );
    // A ring behind the arms, on about one in three.
    if (random() < 0.35) {
      const r = a * 0.62;
      const c = (k: number): THREE.Vector3 =>
        new THREE.Vector3(
          x + ux * Math.cos(k) * r,
          y + 0.42 + m + Math.sin(k) * r,
          z + uz * Math.cos(k) * r,
        );
      for (let k = 0; k < 12; k++) {
        pipe(b, c((k / 12) * 6.283), c(((k + 1) / 12) * 6.283), 0.045, color);
      }
    }
  };
  /** A kerb round a grave, with a stone at the head of some. */
  const kerbed = (
    x: number,
    z: number,
    turn: number,
    long: number,
    wide: number,
    color: THREE.Color,
  ): void => {
    const o = {x: Math.cos(turn), z: Math.sin(turn)};
    const y = lie(x, z);
    for (const s of [-1, 1]) {
      const p = [x - o.z * s * (wide / 2), z + o.x * s * (wide / 2)] as const;
      b.box(p[0], y - 0.4, p[1], o.x, o.z, long, 0.15, 0.62, color);
      const q = [x + o.x * s * (long / 2), z + o.z * s * (long / 2)] as const;
      b.box(q[0], y - 0.4, q[1], -o.z, o.x, wide + 0.15, 0.15, 0.62, color);
    }
  };
  /** A box tomb. `coped` has a roof of stone on it, like a small house. */
  const chest = (
    x: number,
    z: number,
    turn: number,
    long: number,
    wide: number,
    tall: number,
    coped: boolean,
    color: THREE.Color,
  ): void => {
    const o = {x: Math.cos(turn), z: Math.sin(turn)};
    const y = lie(x, z);
    const body = new Paint(M.graves.tomb, LAYER.stone);
    b.box(x, y - 0.8, z, o.x, o.z, long, wide, tall + 0.8, body);
    if (!coped) {
      b.box(x, y + tall, z, o.x, o.z, long + 0.24, wide + 0.24, 0.13, color);
      return;
    }
    const at = (l: number, w: number, h: number): THREE.Vector3 =>
      new THREE.Vector3(
        x + o.x * l - o.z * w,
        y + tall + h,
        z + o.z * l + o.x * w,
      );
    const L = long / 2 + 0.08;
    const w = wide / 2 + 0.08;
    const h = wide * 0.24;
    for (const s of [-1, 1]) {
      b.quad(
        at(-L, s * w, 0),
        at(L, s * w, 0),
        at(L, s * w * 0.25, h),
        at(-L, s * w * 0.25, h),
        {x: -o.z * s * 0.5, y: 1, z: o.x * s * 0.5},
        color,
      );
      b.quad(
        at(s * L, -w, 0),
        at(s * L, w, 0),
        at(s * L, w * 0.25, h),
        at(s * L, -w * 0.25, h),
        {x: o.x * s, y: 0, z: o.z * s},
        color,
      );
    }
    b.quad(
      at(-L, -w * 0.25, h),
      at(L, -w * 0.25, h),
      at(L, w * 0.25, h),
      at(-L, w * 0.25, h),
      UP,
      color,
    );
  };

  const placed: Array<readonly [number, number, number]> = [];
  for (const [x, z, long, wide, tall, coped] of M.graves.tombs) {
    chest(x, z, M.graves.turn, long, wide, tall, coped, old());
    placed.push([x, z, Math.max(long, wide) / 2 + 0.7]);
  }
  for (const [x, z] of M.graves.lusitania) {
    kerbed(
      x,
      z,
      M.graves.turn,
      2.2,
      1.1,
      new Paint(M.graves.concrete, LAYER.concrete),
    );
    placed.push([x, z, 1.5]);
  }
  // It stands up straight, and is looked after.
  const named = M.graves.named;
  const [nx, nz] = named.at;
  const ny = lie(nx, nz);
  {
    const {wide, tall} = named;
    const stone = new Paint(named.stone, LAYER.concrete);
    slab(nx, ny, nz, 0, 0, cut(0, wide, tall), 0.14, stone);
    b.box(nx, ny - 0.2, nz, 0, 1, wide * 2 + 0.25, 0.36, 0.32, stone);
    bouquet(
      b,
      new THREE.Vector3(nx + 0.66, lie(nx + 0.66, nz + 0.12) + 0.05, nz + 0.12),
      new THREE.Vector3(nx + 0.24, ny + 0.36, nz - 0.02),
    );
    placed.push([nx, nz, named.room]);
  }
  const {letters} = named;
  const name = placard(
    new THREE.Vector3(nx + 0.076, ny + letters.up, nz),
    {x: 1, z: 0},
    letters.wide,
    letters.tall,
    [512, 196],
    carved(named.name),
    {roughness: 0.8, transparent: true, depthWrite: false},
  );
  // Railings round a plinth with an urn on it, beyond the yew.
  {
    const [x, z] = M.graves.railed;
    const y = lie(x, z);
    const stone = old();
    b.box(x, y - 0.8, z, 1, 0, 3.6, 3, 1.2, stone);
    const ring: Array<Spot> = [
      [x - 1.7, z - 1.4],
      [x + 1.7, z - 1.4],
      [x + 1.7, z + 1.4],
      [x - 1.7, z + 1.4],
      [x - 1.7, z - 1.4],
    ];
    railing(b, ring, () => y + 0.4, "iron", 1.15);
    b.box(x, y + 0.4, z, 1, 0, 1, 1, 0.9, stone);
    b.box(x, y + 1.3, z, 1, 0, 1.2, 1.2, 0.12, stone);
    drum(b, x, y + 1.42, z, 0.14, 0.3, 0.4, 12, stone);
    drum(b, x, y + 1.82, z, 0.3, 0.06, 0.25, 12, stone);
    placed.push([x, z, 2.8]);
  }
  // The little temple of a vault against the south wall.
  {
    const [x, z] = M.graves.vault;
    const y = Math.min(lie(x - 1.5, z - 1.5), lie(x + 1.5, z - 1.5));
    const v = new Frame(b, [x, z], [0, 1], y);
    const plaster = new Paint(0x9a978c, LAYER.render);
    const stone = new Paint(M.dressed, LAYER.concrete);
    v.pitched({
      u0: -1.7,
      u1: 1.7,
      d0: 0,
      d1: 3.2,
      eave: 2.5,
      ridge: 3.35,
      along: "d",
      wall: plaster,
      roof: () => stone,
      over: 0.18,
      trim: stone,
      deep: 1.2,
    });
    bar(b, v.face("front", 0), -0.45, 0.1, 0.45, 1.9, 0.03, iron);
    for (const s of [-1, 1]) {
      v.box(s * 1.5, -0.06, 0, 0.34, 0.16, 2.45, stone);
    }
    v.box(0, -0.08, 2.4, 3.6, 0.24, 0.16, stone);
    placed.push([x, z + 1.6, 3.4]);
  }

  const f = new Frame(b, M.middle, M.east, 0);
  /** Clear of the church, of paths, trees and walls, and of each other. */
  const free = (x: number, z: number, room: number): boolean => {
    const dx = x - M.middle[0];
    const dz = z - M.middle[1];
    const d = dx * f.back.x + dz * f.back.z;
    const u = dx * f.right.x + dz * f.right.z;
    if (d > -2.2 && d < M.length + 2 && u > -12 && u < M.aisle.south + 1.6) {
      return false;
    }
    if (d > M.north.d0 - 1.5 && d < M.organ.end + 1.5 && u < 0 && u > -20) {
      return false;
    }
    if (
      d > M.stub.d0 - 1.5 &&
      d < M.stub.d1 + 1.5 &&
      u > 0 &&
      u < M.ruin.out + 1.5
    ) {
      return false;
    }
    return (
      M.graves.paths.every(p => offLine(p, x, z) > 1.7) &&
      offLine(M.wall.line, x, z) > 1.3 &&
      offLine(M.wall.between, x, z) > 1.1 &&
      Math.hypot(x - M.yew.at[0], z - M.yew.at[1]) > M.yew.wide / 2 + 0.5 &&
      M.trees.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > 1.4) &&
      placed.every(([px, pz, r]) => Math.hypot(x - px, z - pz) > r + room)
    );
  };
  // The old ground: every kind there is, in no order at all.
  const xs = M.yard.map(p => p[0]);
  const zs = M.yard.map(p => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  let left: number = M.graves.count;
  for (let tries = 0; tries < 9000 && left > 0; tries++) {
    const x = x0 + random() * (x1 - x0);
    const z = z0 + random() * (z1 - z0);
    if (!within(M.yard, x, z) || within(M.graves.newer, x, z)) {
      continue;
    }
    const kind = random();
    const room = kind < 0.68 ? 0.65 : kind < 0.78 ? 0.8 : 1.35;
    if (!free(x, z, room)) {
      continue;
    }
    const turn = M.graves.turn + (random() - 0.5) * 0.24;
    if (kind < 0.68) {
      headstone(x, z, turn, old(), false);
    } else if (kind < 0.78) {
      cross(x, z, turn, 0.9 + random() * 0.8, old());
    } else if (kind < 0.93) {
      const long = 2 + random() * 0.5;
      kerbed(x, z, turn, long, 1 + random() * 1.1, old());
      if (random() < 0.7) {
        const c = Math.cos(turn) * (long / 2 - 0.25);
        const s = Math.sin(turn) * (long / 2 - 0.25);
        headstone(x - c, z - s, turn, old(), true);
      }
    } else {
      chest(x, z, turn, 2, 0.95, 0.75, random() < 0.3, old());
    }
    placed.push([x, z, room]);
    left--;
  }
  // The newer ground to the south-east: in rows, and most of it kept straight.
  const {rowEvery, along: step} = M.graves;
  for (let x = x0; x < x1; x += rowEvery) {
    for (let z = z0; z < z1; z += step) {
      const px = x + (random() - 0.5) * 0.3;
      const pz = z + (random() - 0.5) * 0.4;
      if (
        random() < 0.3 ||
        !within(M.graves.newer, px, pz) ||
        !free(px, pz, 0.45)
      ) {
        continue;
      }
      const color = new Paint(pick(M.graves.fresh), LAYER.concrete);
      if (random() < 0.24) {
        cross(px, pz, M.graves.turn, 0.8 + random() * 0.4, color);
      } else {
        headstone(px, pz, M.graves.turn, color, true);
      }
      placed.push([px, pz, 0.45]);
    }
  }
  return name;
}
