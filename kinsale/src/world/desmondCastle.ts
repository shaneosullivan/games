import * as THREE from "three";
import {TOWN_LANDMARKS} from "../config";
import {Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Face, arched, bar, glaze} from "./frame";
import {houseKit} from "./houseKit";
import {battlements, block, slab, wallBetween} from "./openings";
import {wallAlong} from "./planting";
import {placard} from "./signs";
import {pipe} from "./steps";
import type {Streets} from "./streets";

// Desmond Castle on Cork Street: the custom house of about 1500, later the
// French Prison. A narrow tower on the street, a range behind it with a roof
// and another with none, all let into the hill. Heights were scaled off the
// photographs from the width of the tower, which the map has.

export function buildDesmondCastle(streets: Streets): THREE.Group {
  const lie = streets.top;
  const kit = houseKit(lie, 1500);
  const {b, group, roof, black, flat, lights} = kit;
  const {left, right} = TOWN_LANDMARKS.castle;
  const mid = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2] as const;
  const {f, wide} = wallBetween(b, left, right, lie(...mid) + 0.05);
  const face = f.face("front", 0);
  const rubble = new Paint(0x8d8578, LAYER.stacked);
  const cut = new Paint(0xb9b4a8, LAYER.concrete);
  const oak = new Paint(0x5a4432, LAYER.planks);
  const low = -3;
  const [tower, range, ruin] = [9.7, 25.9, 38.3];
  const top = 9.3;

  // The tower. Its foot leans out a little, and its top is stepped.
  block(b, f, [0, wide], [0, tower], [low, top + 0.9], rubble, null);
  for (const [side, from, to] of [
    [face, 0, wide],
    [f.face("left", 0), 0, tower],
    [f.face("right", wide), 0, tower],
  ] as const) {
    slab(b, side, from, top - 0.22, to, top - 0.06, 0.13, cut);
    // The stubs of stone the walk round the top is carried on.
    for (let u = from + 0.3; u < to - 0.1; u += 0.55) {
      slab(b, side, u, top - 0.42, u + 0.2, top - 0.22, 0.12, cut);
    }
    slab(b, side, from, 3.05, to, 3.17, 0.09, cut);
    slab(b, side, from, low, to, 0.35, 0.12, rubble);
  }
  // The inside of the parapet, and the walk.
  const t = 0.55;
  for (const [u, d, w, l] of [
    [wide / 2, t / 2, wide, t],
    [wide / 2, tower - t / 2, wide, t],
    [t / 2, tower / 2, t, tower],
    [wide - t / 2, tower / 2, t, tower],
  ]) {
    f.box(u, d, top - 0.2, w - 0.02, l - 0.02, 1.09, rubble);
  }
  battlements(
    f,
    [0, wide],
    [0, tower],
    top + 0.88,
    {wide: 0.78, gap: 0.6, tall: 0.75, thick: t, corner: 0.45},
    rubble,
  );
  // Each corner goes up another step.
  for (const u of [0.42, wide - 0.42]) {
    for (const d of [0.42, tower - 0.42]) {
      const more = u > wide / 2 ? 0.7 : 0.35;
      f.box(u, d, top + 2, 0.84, 0.84, more, rubble);
    }
  }
  f.pitched({
    u0: 0.9,
    u1: wide - 0.9,
    d0: 1.1,
    d1: tower - 0.9,
    eave: top + 0.2,
    ridge: top + 2.1,
    along: "d",
    wall: rubble,
    roof,
    over: 0.05,
    trim: black,
    deep: -top,
  });

  // The doorway: pointed, in two orders of cut stone, with great curled
  // hinges on the door, and a worn carving over it.
  const door = 2.72;
  arched(b, "pointed", face, door, 0, 0.62, 2.05, 0.02, oak);
  arched(b, "pointed", face, door, 0, 0.62, 2.05, 0.1, cut, 0.14);
  arched(b, "pointed", face, door, 0, 0.76, 2.27, 0.17, cut, 0.17);
  bar(b, face, door - 0.012, 0.02, door + 0.012, 1.95, 0.025, black);
  for (const s of [-1, 1]) {
    for (const y of [0.42, 1.18]) {
      const at = (u: number, h: number): THREE.Vector3 =>
        face.at(door + s * u, h, 0.05);
      pipe(b, at(0.6, y), at(0.14, y), 0.022, black);
      for (const c of [-1, 1]) {
        pipe(b, at(0.42, y), at(0.28, y + c * 0.13), 0.015, black);
        pipe(b, at(0.28, y + c * 0.13), at(0.17, y + c * 0.09), 0.013, black);
      }
    }
  }
  slab(b, face, door - 0.24, 2.45, door + 0.24, 2.95, 0.12, cut);
  slab(b, face, door - 0.17, 2.52, door + 0.17, 2.86, 0.15, cut);
  for (const u of [1.27, 4.42]) {
    lights(face, black, cut, [[u, 0.95, 0.56, 1.35]], {
      panes: [3, 5],
      rim: 0.16,
      ledge: false,
    });
  }

  /** Lights with little ogee heads, in one frame of cut stone. */
  const mullioned = (
    side: Face,
    at: number,
    sill: number,
    many: number,
    tall: number,
  ): void => {
    const w = 0.4;
    const half = (many * w) / 2;
    slab(
      b,
      side,
      at - half - 0.15,
      sill - 0.12,
      at + half + 0.15,
      sill + tall + 0.2,
      0.07,
      cut,
    );
    slab(
      b,
      side,
      at - half - 0.24,
      sill + tall + 0.2,
      at + half + 0.24,
      sill + tall + 0.3,
      0.16,
      cut,
    );
    slab(
      b,
      side,
      at - half - 0.2,
      sill - 0.22,
      at + half + 0.2,
      sill - 0.12,
      0.13,
      cut,
    );
    for (let k = 0; k < many; k++) {
      const u = at - half + (k + 0.5) * w;
      glaze(b, "pointed", side, u, sill, w / 2 - 0.055, tall, 0.08);
      for (let r = 1; r < 5; r++) {
        const y = sill + (r * tall) / 5.4;
        pipe(
          b,
          side.at(u - 0.14, y, 0.085),
          side.at(u + 0.14, y, 0.085),
          0.007,
          black,
        );
      }
      pipe(
        b,
        side.at(u, sill, 0.085),
        side.at(u, sill + tall, 0.085),
        0.007,
        black,
      );
    }
  };
  mullioned(face, 2.05, 4.05, 2, 1.2);
  mullioned(face, 3.72, 4.05, 2, 1.2);
  mullioned(face, wide - 0.42, 3.95, 1, 1.35);
  mullioned(f.face("right", wide), 0.45, 3.95, 1, 1.35);
  mullioned(face, 0.35, 4.05, 1, 1.15);
  mullioned(face, 2.9, 6.15, 2, 1.05);
  slab(b, face, 2.6, 7.55, 3.2, 8.15, 0.1, cut);
  const side = f.face("right", wide);
  mullioned(side, 4.6, 4.3, 1, 1.1);
  mullioned(side, 7, 6.6, 1, 0.9);
  mullioned(f.face("left", 0), 4.8, 6.4, 1, 1);

  // Behind: the old prison under its slates, and the part of it that burned.
  f.pitched({
    u0: 0,
    u1: 12.8,
    d0: tower,
    d1: range,
    eave: 9.4,
    ridge: 12.4,
    along: "d",
    wall: rubble,
    roof,
    over: 0.1,
    trim: black,
    deep: -low,
  });
  for (const d of [13, 17.5, 22]) {
    mullioned(f.face("right", 12.8), d, 7.2, 1, 0.9);
    mullioned(f.face("left", 0), d, 7.2, 1, 0.9);
  }
  const deep = ruin - range;
  f.box(0.3, range + deep / 2, low, 0.6, deep, 12.6, rubble);
  f.box(8.1, range + deep / 2, low, 0.6, deep, 11.7, rubble);
  f.box(4.2, ruin - 0.3, low, 7.2, 0.6, 12.9, rubble);

  // The walls of its yard, going up beside the tower, and the board.
  const spot = (u: number, d: number): [number, number] => {
    const p = f.at(u, d, 0);
    return [p.x, p.z];
  };
  wallAlong(
    b,
    [spot(wide + 0.05, 0.9), spot(13.2, 0.9)],
    lie,
    2,
    0.5,
    rubble,
    cut,
  );
  const [ax, az] = spot(9.2, 1.9);
  const y = lie(ax, az);
  for (const u of [8.3, 10.1]) {
    const [x, z] = spot(u, 1.92);
    pipe(
      b,
      new THREE.Vector3(x, y, z),
      new THREE.Vector3(x, y + 3.7, z),
      0.04,
      flat(0x7c8286),
    );
  }
  group.add(
    placard(
      new THREE.Vector3(ax, y + 3.05, az),
      f.front,
      1.9,
      1.15,
      [512, 310],
      (ctx, w, h) => {
        ctx.fillStyle = "#6f7a80";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#f2f2ee";
        ctx.textAlign = "center";
        ctx.font = `${h * 0.15}px Georgia, serif`;
        ctx.fillText("Caisleán Deasumhan", w / 2, h * 0.34);
        ctx.font = `bold ${h * 0.18}px Georgia, serif`;
        ctx.fillText("Desmond Castle", w / 2, h * 0.6);
        ctx.font = `${h * 0.1}px Georgia, serif`;
        ctx.fillText("National Monument", w / 2, h * 0.82);
      },
      {roughness: 0.6},
    ),
  );
  group.add(b.tiles(townMaterial()));
  return group;
}
