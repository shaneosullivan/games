import * as THREE from "three";
import {COMMERCIAL_PARK} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Face, Frame} from "./frame";
import {block, slab, wallBetween} from "./openings";
import {placard} from "./signs";
import {solids} from "./solids";
import {pipe} from "./steps";
import {palisade} from "./steelUnits";
import type {Streets} from "./streets";
import {Lie, Spot, pane, solidWall} from "./yardWalls";

// Kinsale Commercial Park, at the top of Barrack Hill: three buildings of two
// floors, silver sheets over grey blocks, with a blue box wrapped round the
// corner of the front one. Off Street View, October 2025, from the gate; the
// far end of it is only seen from the air.

type Paints = ReturnType<typeof paintsOf>;

const DEEP = 1.6;

const paintsOf = () => {
  const C = COMMERCIAL_PARK.colors;
  return {
    blocks: new Paint(C.blocks, LAYER.ashlar),
    silver: new Paint(C.silver, LAYER.cladding),
    grey: new Paint(C.grey, LAYER.cladding),
    blue: new Paint(C.blue, LAYER.render),
    trim: new THREE.Color(C.trim),
    roof: new Paint(C.roof, LAYER.cladding),
    white: new Paint(C.white, LAYER.render),
    cap: new Paint(C.white, LAYER.concrete),
    frame: new THREE.Color(0x8f999f),
    dark: new THREE.Color(0x2b2f33),
    shutter: new Paint(0x9aa0a3, LAYER.planks),
  };
};

export function buildCommercialPark(streets: Streets): THREE.Group {
  const K = COMMERCIAL_PARK;
  const lie: Lie = (x, z) => streets.top(x, z);
  const b = new MeshBuilder({cell: 90});
  b.bare(0.4);
  const group = new THREE.Group();
  const P = paintsOf();
  const stand = (left: Spot, right: Spot): {f: Frame; wide: number} =>
    wallBetween(b, left, right, Math.max(lie(...left), lie(...right)) + 0.06);
  const show = (
    face: Face,
    u: number,
    y: number,
    size: readonly [number, number],
    ground: string,
    ink: string,
    lines: ReadonlyArray<string>,
    clear = false,
  ): void => {
    const px = Math.round((256 * size[0]) / size[1]);
    group.add(
      placard(
        face.at(u, y, 0.06),
        face.out,
        ...size,
        [px, 256],
        (c, w, h) => {
          if (!clear) {
            c.fillStyle = ground;
            c.fillRect(0, 0, w, h);
          }
          c.fillStyle = ink;
          c.textAlign = "center";
          c.textBaseline = "middle";
          lines.forEach((line, k) => {
            const step = h / lines.length;
            c.font = `800 ${step * 0.66}px Arial, sans-serif`;
            c.fillText(line, w / 2, step * (k + 0.53), w * 0.94);
          });
        },
        clear
          ? {roughness: 0.6, transparent: true, depthWrite: false}
          : {roughness: 0.5},
      ),
    );
  };

  front(b, P, stand(...K.front), show);
  for (const u of K.units) {
    unit(b, P, stand(u.left, u.right), u, show);
  }
  gate(b, P, lie, show);
  group.add(b.tiles(townMaterial()));
  return group;
}

type Show = (
  face: Face,
  u: number,
  y: number,
  size: readonly [number, number],
  ground: string,
  ink: string,
  lines: ReadonlyArray<string>,
  clear?: boolean,
) => void;

/** The building by the road: its long side is on the drive up through the
 *  park, and it has a wing toward the station. */
function front(
  b: MeshBuilder,
  P: Paints,
  {f, wide}: {f: Frame; wide: number},
  show: Show,
): void {
  const S = COMMERCIAL_PARK.size;
  const [wing, long] = [6.9, 22];
  for (const [u0, u1, d1] of [
    [0, wing, 8.2],
    [wing, wide, long],
  ]) {
    block(b, f, [u0, u1], [0, d1], [-DEEP, S.base], P.blocks, null);
    block(b, f, [u0, u1], [0, d1], [S.base, S.tall], P.grey, P.roof);
  }
  // The blue box: proud of the wall along the road, and round on to the drive.
  const [b0, b1, out, back] = [2.8, wide + 0.35, -0.35, 5.6];
  const [y0, y1] = [S.base - 0.1, S.tall - 0.7];
  block(b, f, [b0, b1], [out, back], [y0, y1], P.blue, P.roof);
  f.box(
    (b0 + b1) / 2,
    back / 2 + out / 2,
    y0 - 0.02,
    b1 - b0,
    back,
    0.05,
    P.dark,
  );
  const face = f.face("front", out);
  for (const y of [y0 + 1.15, y0 + 2.3]) {
    slab(b, face, b0, y, b1, y + 0.03, 0.012, P.dark);
  }
  for (const [u, w, n] of [
    [4.2, 1.2, 2],
    [6.7, 1.2, 2],
    [10.6, 3.6, 5],
  ]) {
    pane(b, face, u - w / 2, u + w / 2, y0 + 1.2, y0 + 2.8, n, P.frame);
  }
  const drive = f.face("right", b1);
  pane(b, drive, 1.4, 3.6, y0 + 1.2, y0 + 3, 3, P.frame);
  show(drive, 4.6, y0 + 0.65, [1.2, 0.8], "#e9edf0", "#1f3f86", ["MCOM"]);

  // Below it, and on the grey beside it.
  const low = f.face("front", 0);
  for (const u of [1.6, 4.4, 6.6]) {
    pane(b, low, u - 0.7, u + 0.7, 1.4, 2.3, 2, P.frame, P.cap);
  }
  pane(b, low, 9.2, 13.4, 0.2, 2.7, 6, P.frame);
  pane(b, low, 0.9, 2.1, y0 + 1.2, y0 + 2.6, 2, P.frame);
  const side = f.face("right", wide);
  for (const d of [8, 11.2, 14.4, 17.6]) {
    pane(b, side, d - 0.55, d + 0.55, y0 + 1.7, y0 + 2.8, 2, P.frame);
  }
  slab(b, side, 12, 0, 13.2, 2.2, 0.05, P.dark);
  slab(b, side, 17, 0, 20, 2.8, 0.05, P.shutter);
  const rear = f.face("left", wing);
  for (const d of [11, 15, 19]) {
    pane(b, rear, d - 0.6, d + 0.6, y0 + 1.5, y0 + 2.6, 2, P.frame);
  }
  edge(b, P, f, [0, wide], [0, 0], S.tall);
}

/** A strip along the top of a wall. */
function edge(
  b: MeshBuilder,
  P: Paints,
  f: Frame,
  [u0, u1]: readonly [number, number],
  [d0, d1]: readonly [number, number],
  y: number,
  paint: THREE.Color = P.frame,
): void {
  pipe(b, f.at(u0, d0, y), f.at(u1, d1, y), 0.1, paint);
}

export interface ParkUnit {
  /** The two ends of its front, from left to right; and how far back it is. */
  left: Spot;
  right: Spot;
  deep: number;
  /** Where the windows are along the front, and down its two sides, and the
   *  shutters. The same upstairs and down. */
  front: ReadonlyArray<number>;
  sides: ReadonlyArray<number>;
  shutters: ReadonlyArray<number>;
  name?: string;
}

function unit(
  b: MeshBuilder,
  P: Paints,
  {f, wide}: {f: Frame; wide: number},
  u: ParkUnit,
  show: Show,
): void {
  const S = COMMERCIAL_PARK.size;
  const {deep} = u;
  block(b, f, [0, wide], [0, deep], [-DEEP, S.base], P.blocks, null);
  block(b, f, [0, wide], [0, deep], [S.base, S.unit], P.silver, P.roof);
  for (const y of [S.base, S.unit]) {
    edge(b, P, f, [0, wide], [0, 0], y, P.trim);
    edge(b, P, f, [0, wide], [deep, deep], y, P.trim);
    edge(b, P, f, [0, 0], [0, deep], y, P.trim);
    edge(b, P, f, [wide, wide], [0, deep], y, P.trim);
  }
  for (const x of [0, wide]) {
    for (const d of [0, deep]) {
      pipe(b, f.at(x, d, S.base), f.at(x, d, S.unit), 0.08, P.trim);
    }
  }
  const face = f.face("front", 0);
  const high = S.base + 1.5;
  for (const x of u.front) {
    pane(b, face, x - 1, x + 1, high, high + 1, 2, P.trim);
    if (!u.name) {
      pane(b, face, x - 1, x + 1, 1.1, 2.2, 2, P.trim, P.cap);
    }
  }
  if (u.front.length > 1) {
    const m = (u.front[0] + u.front[u.front.length - 1]) / 2;
    pipe(b, face.at(m, S.base, 0), face.at(m, S.unit, 0), 0.06, P.trim);
  }
  for (const way of ["left", "right"] as const) {
    const side = f.face(way, way === "left" ? 0 : wide);
    for (const d of u.sides) {
      pane(b, side, d - 0.9, d + 0.9, high, high + 1, 2, P.trim);
      pane(b, side, d - 0.9, d + 0.9, 1.1, 2.2, 2, P.trim, P.cap);
    }
    for (const d of u.shutters) {
      slab(b, side, d - 1.5, 0, d + 1.5, 2.9, 0.05, P.shutter);
    }
  }
  if (u.name) {
    const at = [wide * 0.3, S.base + 0.5] as const;
    show(face, ...at, [2.3, 0.8], "#e8ebee", "#27457e", [u.name]);
  }
}

/** One slope from the first end of a line to the last. */
function straight(line: ReadonlyArray<Spot>, lie: Lie): Lie {
  const [a, z] = [line[0], line[line.length - 1]];
  const [dx, dz] = [z[0] - a[0], z[1] - a[1]];
  const [from, to] = [lie(...a), lie(...z)];
  const long = dx * dx + dz * dz;
  return (x, y) =>
    from + ((to - from) * ((x - a[0]) * dx + (y - a[1]) * dz)) / long;
}

/** The curved white walls at the gate, with the name along them, and the
 *  palings behind. */
function gate(b: MeshBuilder, P: Paints, lie: Lie, show: Show): void {
  const {walls, piers, pales, names} = COMMERCIAL_PARK.gate;
  for (const {line, tall, level} of walls) {
    const foot = level ? straight(line, lie) : lie;
    solidWall(b, line, foot, tall, 0.26, P.white, P.cap, 1.6);
    if (level) {
      const top: Lie = (x, z) => foot(x, z) + tall - 0.1;
      palisade(b, line, top, 1.7, 0x9aa1a5);
    }
  }
  for (const [x, z] of piers) {
    const y = lie(x, z);
    const [ux, uz] = [0.93, -0.37];
    b.box(x, y - 0.5, z, ux, uz, 1, 0.8, 2.7, P.white);
    b.box(x, y + 2.2, z, ux, uz, 1.2, 1, 0.16, P.cap);
    const out = {x: ux / 2, z: uz / 2};
    const deep = {x: -uz * 0.4, z: ux * 0.4};
    solids.add(
      [
        {x: x - out.x - deep.x, z: z - out.z - deep.z},
        {x: x + out.x - deep.x, z: z + out.z - deep.z},
        {x: x + out.x + deep.x, z: z + out.z + deep.z},
        {x: x - out.x + deep.x, z: z - out.z + deep.z},
      ],
      y + 2.3,
    );
  }
  for (const line of pales) {
    palisade(b, line, (x, z) => lie(x, z) + 0.9, 1.7, 0x9aa1a5);
  }
  for (const {from, to, wide, up} of names) {
    const foot = Math.max(lie(...from), lie(...to));
    const {f, wide: long} = wallBetween(b, from, to, foot);
    const face = f.face("front", -0.15);
    const ink = "#20303a";
    show(
      face,
      long / 2,
      up,
      [wide, 0.5],
      "",
      ink,
      ["Kinsale Commercial Park"],
      true,
    );
  }
}
