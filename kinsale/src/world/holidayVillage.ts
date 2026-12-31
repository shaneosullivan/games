import * as THREE from "three";
import {HOLIDAY_VILLAGE} from "../config";
import {MeshBuilder, Paint, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Face, Frame} from "./frame";
import {houseKit} from "./houseKit";
import {panelled, slab, wallBetween} from "./openings";
import {along} from "./planting";
import {placard} from "./signs";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";
import {Lie, Spot, pane, solidWall} from "./yardWalls";

// Kinsale Holiday Village, at the top of Barrack Hill: fourteen houses round a
// green, all the one design. Each has a white bay up both floors with a little
// gable on it, and a door under a porch. Off a visitor's pictures from the
// middle of it, June 2018, and Street View, October 2025, by when it had gone
// from yellow to pale grey and had a picture painted on the end.
//
// `u` runs along the front of a row from its left end, seen from the green,
// and `d` back into it.

type Kit = ReturnType<typeof houseKit>;

const EAVE = 5;
const RIDGE = 7.7;
const DEEP = 1.4;

export function buildHolidayVillage(streets: Streets): THREE.Group {
  const V = HOLIDAY_VILLAGE;
  const lie: Lie = (x, z) => streets.top(x, z);
  const kit = houseKit(lie, 1992);
  const {b} = kit;
  const C = V.colors;
  const wall = new Paint(C.wall, LAYER.render);
  const boards = new Paint(C.boards, LAYER.boards);
  const tiles = new Paint(C.tiles, LAYER.slate);
  const stack = new Paint(C.chimney, LAYER.render);
  const paint = {wall, boards, tiles, stack};

  for (const {left, right, deep, doors, mural} of V.rows) {
    const mid: Spot = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
    const foot = Math.max(lie(...left), lie(...right), lie(...mid)) + 0.1;
    const {f, wide} = wallBetween(b, left, right, foot);
    f.pitched({
      ...{u0: 0, u1: wide, d0: 0, d1: deep, eave: EAVE, ridge: RIDGE},
      ...{along: "u", wall, over: 0.2, trim: kit.white, deep: DEEP},
      roof: () => vary(tiles, kit.random, 0.06),
    });
    const each = wide / doors.length;
    [...doors].forEach((way, k) => {
      house(kit, paint, f, each * k, each, deep, way === "R");
      if (k > 0) {
        kit.stack(f, each * k, deep / 2, RIDGE, [0.9, 0.6, 1], stack, 2, tiles);
      }
    });
    const end = kit.black;
    kit.stack(f, 0.5, deep / 2, RIDGE, [0.6, 0.9, 0.9], stack, 2, end);
    kit.skirt(f.face("front", 0), 0, wide, end);
    if (mural) {
      kit.group.add(painted(f.face("right", wide), deep));
    }
  }

  // ---- what is between them ---------------------------------------------------
  const path = new Paint(0x8d8b86, LAYER.concrete);
  for (const {line, wide} of V.paths) {
    lay(b, line, wide, lie, path);
  }
  const stone = new Paint(C.stone, LAYER.stone);
  const cap = new Paint(0x8f8b80, LAYER.concrete);
  for (const {line, tall} of V.walls) {
    solidWall(b, line, lie, tall, 0.45, stone, cap, 1.6);
  }
  for (const line of V.rails) {
    timber(b, line, lie);
  }
  for (const [x, z] of V.lamps) {
    lamp(b, x, lie(x, z), z);
  }
  kit.group.add(board(b, lie));
  kit.group.add(b.tiles(townMaterial()));
  return kit.group;
}

/** One house of a row. Its door is at the right end of it, or the left. */
function house(
  kit: Kit,
  P: {wall: Paint; boards: Paint; tiles: Paint},
  f: Frame,
  from: number,
  each: number,
  deep: number,
  right: boolean,
): void {
  const {b, white} = kit;
  const face = f.face("front", 0);
  const U = (u: number): number => from + (right ? u : each - u);

  // ---- the bay ----------------------------------------------------------------
  const bay = U(each * 0.3);
  const [half, out] = [1.15, 0.65];
  f.box(bay, -out / 2, 0.55, half * 2, out, 4.35, P.boards);
  const front = f.face("front", -out);
  for (const y of [0.75, 3.25]) {
    pane(b, front, bay - half, bay + half, y, y + 1.4, 3, white);
    for (const s of [-1, 1] as const) {
      const cheek = f.face(s < 0 ? "left" : "right", bay + s * half);
      pane(b, cheek, -out + 0.05, -0.08, y, y + 1.4, 1, white);
    }
  }
  gable(b, f, P, bay, half + 0.15, out + 0.15, 4.85, 0.95, deep, white);

  // ---- the door, and the small window over it ----------------------------------
  const door = U(each * 0.8);
  panelled(b, face, door, 0.05, 0.95, 2.05, white, 2);
  slab(b, face, door - 0.32, 1.2, door + 0.32, 1.9, 0.07, kit.flat(0x51606b));
  gable(b, f, P, door, 1.1, 1.05, 2.45, 0.75, 0, white);
  for (const s of [-1, 1]) {
    pipe(
      b,
      face.at(door + s * 0.95, 1.7, 0.02),
      face.at(door + s * 0.95, 2.42, 0.8),
      0.04,
      white,
    );
  }
  const small = U(each * 0.68);
  pane(b, face, small - 0.55, small + 0.55, 3.95, 4.6, 1, white, white);
  const pipeAt = U(each * 0.995);
  pipe(b, face.at(pipeAt, 0.1, 0.08), face.at(pipeAt, 4.9, 0.08), 0.045, white);

  // ---- the back ------------------------------------------------------------------
  const rear = f.face("back", deep);
  for (const [u, y] of [
    [0.25, 3.3],
    [0.72, 3.3],
    [0.25, 0.95],
  ]) {
    const m = from + each * u;
    pane(b, rear, m - 0.55, m + 0.55, y, y + 1.15, 2, white, white);
  }
  panelled(b, rear, from + each * 0.72, 0.05, 0.9, 2.05, white, 2);
}

/** A small roof that comes out of the front of a house, white in the end. */
function gable(
  b: MeshBuilder,
  f: Frame,
  P: {boards: Paint; tiles: Paint},
  u: number,
  half: number,
  out: number,
  y: number,
  rise: number,
  /** How deep the house behind is, for one that runs back into its roof. */
  deep: number,
  trim: THREE.Color,
): void {
  const steep = (RIDGE - EAVE) / (deep / 2 || 1);
  const into = deep ? (y + rise - EAVE) / steep : 0;
  const foot = deep ? Math.max(0, (y - EAVE) / steep) : 0;
  const top0 = f.at(u, -out, y + rise);
  const top1 = f.at(u, into, y + rise);
  for (const s of [-1, 1] as const) {
    const n = f.right
      .clone()
      .multiplyScalar(s * rise)
      .setY(half);
    const low0 = f.at(u + s * half, -out, y);
    const low1 = f.at(u + s * half, foot, y);
    b.quad(low0, low1, top1, top0, n, P.tiles);
    b.quad(low0, low1, top1, top0, n.clone().negate(), P.boards);
    pipe(b, low0, top0, 0.055, trim);
    pipe(b, low0, low1, 0.045, trim);
  }
  b.tri(
    f.at(u - half, -out + 0.03, y),
    f.at(u + half, -out + 0.03, y),
    f.at(u, -out + 0.03, y + rise),
    f.front,
    P.boards,
  );
}

/** A strip of path that lies on the ground. */
function lay(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  wide: number,
  lie: Lie,
  paint: Paint,
): void {
  along(line, 1.2, lie, (p, q) => {
    const long = Math.sqrt((q.x - p.x) ** 2 + (q.z - p.z) ** 2) || 1;
    const [nx, nz] = [-(q.z - p.z) / long, (q.x - p.x) / long];
    const at = (e: THREE.Vector3, s: number): THREE.Vector3 => {
      const [x, z] = [e.x + (nx * s * wide) / 2, e.z + (nz * s * wide) / 2];
      return new THREE.Vector3(x, lie(x, z) + 0.05, z);
    };
    const up = {x: 0, y: 1, z: 0};
    b.quad(at(p, -1), at(q, -1), at(q, 1), at(p, 1), up, paint);
  });
}

/** Square brown posts, with two rails between them. */
function timber(b: MeshBuilder, line: ReadonlyArray<Spot>, lie: Lie): void {
  const wood = new Paint(0x8a5232, LAYER.planks);
  along(line, 1.9, lie, (p, q) => {
    for (const {x, y, z} of [p, q]) {
      b.box(x, y - 0.3, z, 1, 0, 0.13, 0.13, 1.35, wood);
    }
    for (const y of [0.45, 0.85]) {
      pipe(b, p.clone().setY(p.y + y), q.clone().setY(q.y + y), 0.06, wood);
    }
  });
}

/** A black lamp of the old kind, with a glass lantern on it. */
function lamp(b: MeshBuilder, x: number, y: number, z: number): void {
  const iron = new THREE.Color(0x1f2a33);
  const glass = new THREE.Color(0xd8d6c6);
  drum(b, x, y - 0.3, z, 0.11, 0.09, 0.9, 8, iron);
  drum(b, x, y + 0.6, z, 0.055, 0.04, 2.1, 8, iron);
  pipe(
    b,
    new THREE.Vector3(x - 0.28, y + 2.45, z),
    new THREE.Vector3(x + 0.28, y + 2.45, z),
    0.02,
    iron,
  );
  drum(b, x, y + 2.7, z, 0.1, 0.2, 0.42, 6, glass);
  drum(b, x, y + 3.12, z, 0.25, 0.05, 0.2, 6, iron);
  drum(b, x, y + 3.32, z, 0.03, 0.03, 0.12, 6, iron);
  stems.add(x, z, 0.12, y + 3.3);
}

/** The board on the bank over the road, on two steel legs. */
function board(b: MeshBuilder, lie: Lie): THREE.Mesh {
  const {at, out} = HOLIDAY_VILLAGE.sign;
  const y = lie(...at);
  const steel = new THREE.Color(0xc6cacb);
  const [w, h] = [2.7, 1.9];
  for (const s of [-1, 1]) {
    const x = at[0] + out[1] * s * 1.1 - out[0] * 0.06;
    const z = at[1] - out[0] * s * 1.1 - out[1] * 0.06;
    const foot = new THREE.Vector3(x, y - 0.3, z);
    pipe(b, foot, foot.clone().setY(y + 0.8 + h), 0.045, steel);
  }
  b.box(
    ...[at[0] - out[0] * 0.03, y + 0.8, at[1] - out[1] * 0.03],
    ...[out[1], -out[0], w, 0.04, h, steel],
  );
  return placard(
    new THREE.Vector3(at[0], y + 0.8 + h / 2, at[1]),
    {x: out[0], z: out[1]},
    ...[w, h, [768, 540] as const],
    (c, x, z) => {
      c.fillStyle = "#eef0f1";
      c.fillRect(0, 0, x, z);
      c.fillStyle = "#1f55b4";
      c.fillRect(0, z * 0.84, x, z * 0.16);
      c.textAlign = "center";
      c.fillStyle = "#2f7fd0";
      c.font = `900 ${z * 0.52}px Arial, sans-serif`;
      c.fillText("K", x / 2, z * 0.54);
      // And a little house beside the foot of it.
      c.beginPath();
      c.moveTo(x * 0.6, z * 0.42);
      c.lineTo(x * 0.655, z * 0.33);
      c.lineTo(x * 0.71, z * 0.42);
      c.lineTo(x * 0.71, z * 0.54);
      c.lineTo(x * 0.6, z * 0.54);
      c.fill();
      c.fillStyle = "#eef0f1";
      c.fillRect(x * 0.64, z * 0.45, x * 0.03, z * 0.09);
      c.fillStyle = "#b5472d";
      c.font = `italic 700 ${z * 0.135}px Georgia, serif`;
      c.fillText("Kinsale Holiday Village", x / 2, z * 0.75, x * 0.92);
    },
  );
}

/** The picture on the end of the last house. The real one is somebody's work,
 *  so this is another one, in the same colours on the same grey: a yellow sun
 *  with the sea and big flowers under it. */
function painted(face: Face, deep: number): THREE.Mesh {
  const [w, h] = [deep, RIDGE + 0.1];
  return placard(
    face.at(deep / 2, h / 2, 0.03),
    face.out,
    ...[w, h, [1024, Math.round((1024 * h) / w)] as const],
    (c, x, y) => {
      const up = (m: number): number => y - (m / h) * y;
      // Only as much of it as there is wall: the rest is left clear.
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(0, up(EAVE - 0.15));
      c.lineTo(x / 2, up(RIDGE - 0.15));
      c.lineTo(x, up(EAVE - 0.15));
      c.lineTo(x, y);
      c.closePath();
      c.clip();
      c.fillStyle = "#5d6b76";
      c.fillRect(0, 0, x, y);
      const swirl = (
        px: number,
        py: number,
        r: number,
        color: string,
        turns = 1.6,
      ): void => {
        c.strokeStyle = color;
        c.lineWidth = r * 0.34;
        c.lineCap = "round";
        c.beginPath();
        for (let k = 0; k <= 60; k++) {
          const a = (k / 60) * turns * Math.PI * 2;
          const q = r * (1 - k / 75);
          c.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q * 0.85);
        }
        c.stroke();
      };
      c.fillStyle = "#e9b83c";
      c.beginPath();
      c.arc(x * 0.47, y * 0.36, x * 0.17, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#f3d98a";
      c.lineWidth = 9;
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        c.beginPath();
        c.moveTo(
          x * 0.47 + Math.cos(a) * x * 0.19,
          y * 0.36 + Math.sin(a) * x * 0.19,
        );
        c.lineTo(
          x * 0.47 + Math.cos(a) * x * 0.235,
          y * 0.36 + Math.sin(a) * x * 0.235,
        );
        c.stroke();
      }
      for (const [px, py, r, color] of [
        [0.2, 0.62, 0.12, "#d9692f"],
        [0.3, 0.72, 0.1, "#ef9a4d"],
        [0.13, 0.78, 0.09, "#b84a22"],
        [0.72, 0.5, 0.12, "#30363d"],
        [0.84, 0.62, 0.1, "#454e57"],
        [0.63, 0.64, 0.09, "#6f7c86"],
        [0.5, 0.75, 0.12, "#2c8a94"],
        [0.7, 0.8, 0.11, "#1f6f9c"],
      ] as const) {
        swirl(x * px, y * py, x * r, color);
      }
      for (const [px, py, r, color] of [
        [0.24, 0.9, 0.055, "#2b4fb8"],
        [0.36, 0.86, 0.045, "#4d74d8"],
        [0.62, 0.93, 0.055, "#2b4fb8"],
        [0.8, 0.88, 0.05, "#e4e7ee"],
        [0.46, 0.94, 0.045, "#e58a3a"],
      ] as const) {
        c.fillStyle = color;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          c.beginPath();
          c.arc(
            x * px + Math.cos(a) * x * r * 0.7,
            y * py + Math.sin(a) * x * r * 0.7,
            ...[x * r * 0.5, 0, Math.PI * 2],
          );
          c.fill();
        }
        c.fillStyle = "#f1d264";
        c.beginPath();
        c.arc(x * px, y * py, x * r * 0.4, 0, Math.PI * 2);
        c.fill();
      }
    },
    {roughness: 0.8, transparent: true, alphaTest: 0.4},
  );
}
