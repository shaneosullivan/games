import * as THREE from "three";
import {OLD_STATION} from "../config";
import {Paint, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {houseKit} from "./houseKit";
import {panelled, slab, wallBetween} from "./openings";
import {clipped} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {Lie, Spot, pane, solidWall} from "./yardWalls";

// The old railway station at the top of Barrack Hill, where the line from Cork
// ended: houses now, one behind the other along the edge of what was the
// platform. The one by the road has its slates down over the whole of the
// upstairs, and a balcony on the end; the next one is white, with the paint
// coming off in sheets. Off Street View, October 2025.
//
// `u` runs along the front from its left end, seen from the lane, which makes
// the right end the one by the road; and `d` back into it.

export function buildOldStation(streets: Streets): THREE.Group {
  const O = OLD_STATION;
  const lie: Lie = (x, z) => streets.top(x, z);
  const kit = houseKit(lie, 1863);
  const {b, white, black} = kit;
  const C = O.colors;
  const cream = new Paint(C.cream, LAYER.render);
  const pale = new Paint(C.white, LAYER.render);
  const slate = new Paint(C.slate, LAYER.slate);
  const brick = new Paint(0x8f4a35, LAYER.brick);
  const roof = (): THREE.Color => vary(slate, kit.random, 0.08);
  const stand = (left: Spot, right: Spot): ReturnType<typeof wallBetween> => {
    const foot = Math.max(lie(...left), lie(...right)) + 0.08;
    return wallBetween(b, left, right, foot);
  };

  // ---- the end by the road ------------------------------------------------------
  {
    const {left, right, deep} = O.end;
    const {f, wide} = stand(left, right);
    const [eave, knee, ridge, inset] = [2.7, 5.3, 7.3, 0.85];
    // The gable, from the ground up: straight, in with the slates, and over.
    const shape: Array<readonly [number, number]> = [
      [0, -1.5],
      [0, eave],
      [inset, knee],
      [deep / 2, ridge],
      [deep - inset, knee],
      [deep, eave],
      [deep, -1.5],
    ];
    for (const [u, out] of [
      [0, f.left],
      [wide, f.right],
    ] as const) {
      const at = ([d, y]: readonly [number, number]): THREE.Vector3 =>
        f.at(u, d, y);
      b.quad(
        at(shape[0]),
        at(shape[6]),
        at(shape[5]),
        at(shape[1]),
        out,
        cream,
      );
      b.quad(
        at(shape[1]),
        at(shape[5]),
        at(shape[4]),
        at(shape[2]),
        out,
        cream,
      );
      b.tri(at(shape[2]), at(shape[4]), at(shape[3]), out, cream);
      const edge = u === 0 ? u - 0.08 : u + 0.08;
      for (let k = 1; k < 5; k++) {
        const [p, q] = [shape[k], shape[k + 1]];
        pipe(b, f.at(edge, ...p), f.at(edge, ...q), 0.1, white);
      }
    }
    for (let k = 0; k < 6; k++) {
      const [p, q] = [shape[k], shape[k + 1]];
      const n = f.back
        .clone()
        .multiplyScalar(-(q[1] - p[1]))
        .setY(q[0] - p[0]);
      const wall = k === 0 || k === 5;
      const over = wall ? 0 : 0.12;
      const [u0, u1] = [-over, wide + over];
      b.quad(
        ...[f.at(u0, ...p), f.at(u1, ...p), f.at(u1, ...q), f.at(u0, ...q)],
        ...([n, wall ? cream : roof()] as const),
      );
    }
    const face = f.face("front", 0);
    pane(b, face, 1, 2.2, 0.9, 2.1, 2, white, white);
    pane(b, face, 5.8, 7, 0.9, 2.1, 2, white, white);
    for (const u of [1.8, 4.2, 6.4]) {
      slab(b, f.face("front", 0.25), u - 0.35, 3.3, u + 0.35, 4.7, 0.18, black);
      slab(
        b,
        f.face("front", 0.25),
        u - 0.26,
        3.4,
        u + 0.26,
        4.6,
        0.2,
        kit.flat(0x55636e),
      );
    }
    // The little porch, the same slates on it.
    f.pitched({
      ...{u0: 3, u1: 5, d0: -1.4, d1: 0.2, eave: 2.2, ridge: 3, along: "d"},
      ...{wall: cream, roof, over: 0.15, trim: white, deep: 1},
    });
    const door = f.face("front", -1.4);
    panelled(b, door, 4, 0.05, 0.95, 2, kit.flat(0xe4e2da), 2);

    // The end of it: glass doors, and a balcony on two posts.
    const end = f.face("right", wide);
    const m = deep / 2;
    pane(b, end, m - 0.9, m + 0.9, 2.95, 5, 2, kit.flat(0x6a4a3a));
    f.box(wide + 0.65, m, 2.7, 1.3, 3.6, 0.16, brick);
    for (const s of [-1, 1]) {
      f.box(wide + 0.95, m + s * 1.1, -1, 0.4, 0.4, 3.7, cream);
    }
    const steel = kit.flat(0x9da5a9);
    const glass = kit.flat(0xa9bcc0);
    const rail = [
      [wide + 0.05, m - 1.75],
      [wide + 1.25, m - 1.75],
      [wide + 1.25, m + 1.75],
      [wide + 0.05, m + 1.75],
    ] as const;
    for (let k = 0; k < 3; k++) {
      const [p, q] = [rail[k], rail[k + 1]];
      pipe(b, f.at(...p, 3.85), f.at(...q, 3.85), 0.03, steel);
      const n = [f.front, f.right, f.back][k];
      for (const s of [-1, 1]) {
        b.quad(
          ...[f.at(...p, 2.95), f.at(...q, 2.95)],
          ...[f.at(...q, 3.75), f.at(...p, 3.75)],
          ...([n.clone().multiplyScalar(s), glass] as const),
        );
      }
    }
    kit.stack(f, wide - 0.7, 1.7, 5.9, [0.9, 0.7, 1.9], cream, 1);
    kit.stack(f, 0.3, m, ridge, [0.7, 1.3, 0.7], brick, 3);
  }

  // ---- the long white one ----------------------------------------------------------
  {
    const {left, right, deep} = O.range;
    const {f, wide} = stand(left, right);
    f.pitched({
      ...{u0: 0, u1: wide, d0: 0, d1: deep, eave: 5, ridge: 7, along: "u"},
      ...{wall: pale, roof, over: 0.15, trim: black, deep: 1.5},
    });
    const face = f.face("front", 0);
    const n = 6;
    for (let k = 0; k < n; k++) {
      const u = ((k + 0.5) / n) * wide;
      pane(b, face, u - 0.5, u + 0.5, 3.3, 4.5, 2, white, white);
      if (k % 2) {
        panelled(b, face, u, 0.05, 0.95, 2.05, kit.flat(0x5b6b58), 2);
      } else {
        pane(b, face, u - 0.6, u + 0.6, 0.9, 2.1, 2, white, white);
      }
      const rear = f.face("back", deep);
      pane(b, rear, u - 0.45, u + 0.45, 3.3, 4.4, 2, white, white);
    }
    // Where the paint is gone, and the old slates hung on it show through.
    const bare = new Paint(0x77746c, LAYER.slate);
    for (let k = 0; k < 34; k++) {
      const u = kit.random() * (wide - 1.4);
      const y = 2.75 + kit.random() * 1.7;
      const [w, h] = [0.3 + kit.random() * 0.9, 0.12 + kit.random() * 0.4];
      const near = ((u + w / 2) / wide) * n - 0.5;
      if (Math.abs(near - Math.round(near)) * (wide / n) < 0.7 + w / 2) {
        continue;
      }
      slab(b, face, u, y, u + w, y + h, 0.012, bare);
    }
    for (const u of [wide / 3, (wide * 2) / 3]) {
      kit.stack(f, u, deep / 2, 7, [0.7, 1.1, 0.9], brick, 2);
    }
    for (const u of O.sheds) {
      f.box(u, deep + 1.3, -1, 3.2, 2.6, 3.5, pale);
    }
  }

  // ---- and the house at the far end ----------------------------------------------
  {
    const {left, right, deep} = O.house;
    const {f, wide} = stand(left, right);
    f.pitched({
      ...{u0: 0, u1: wide, d0: 0, d1: deep, eave: 4.6, ridge: 6.8, along: "u"},
      ...{wall: pale, roof, over: 0.15, trim: black, deep: 1.5},
    });
    const face = f.face("front", 0);
    for (const u of [wide * 0.2, wide * 0.8]) {
      pane(b, face, u - 0.6, u + 0.6, 0.9, 2.1, 2, white, white);
      pane(b, face, u - 0.55, u + 0.55, 3, 4.1, 2, white, white);
    }
    panelled(b, face, wide / 2, 0.05, 0.95, 2.05, kit.flat(0x3d5a6c), 3);
    kit.stack(f, 0.6, deep / 2, 6.8, [0.6, 1, 0.9], pale, 2);
  }

  // ---- the walls by the road: old stone under a round top, brick at the corners
  const stone = new Paint(C.stone, LAYER.stone);
  const cap = new Paint(0x7f7a6e, LAYER.concrete);
  for (const {line, tall} of O.walls) {
    solidWall(b, line, lie, tall, 0.5, stone, cap, 1.6);
  }
  const rust = new Paint(0x8c4b36, LAYER.brick);
  for (const [x, z] of O.corners) {
    b.box(x, lie(x, z) - 0.6, z, 0.93, -0.37, 0.62, 0.62, 2.15, rust);
    b.box(x, lie(x, z) + 1.55, z, 0.93, -0.37, 0.7, 0.7, 0.14, cap);
  }
  // Green mesh along the top of the bank between here and the village.
  const mesh = new Paint(O.mesh, LAYER.planks);
  solidWall(b, O.screen, lie, 2.6, 0.06, mesh, null, -0.9);
  for (const [x, z, size] of O.shrubs) {
    clipped(b, x, lie(x, z) - 0.1, z, size, 0x46602f, false);
  }
  kit.group.add(b.tiles(townMaterial()));
  return kit.group;
}
