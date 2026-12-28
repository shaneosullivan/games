import * as THREE from "three";
import {WHITE_HOUSE_YARD} from "../config";
import {Paint, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {bar, glaze} from "./frame";
import {banner, houseKit} from "./houseKit";
import {battenLights, block, slab, wallBetween} from "./openings";
import {pot} from "./outside";
import {solids} from "./solids";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The back way in to The White House, at the bottom of Chairman's Lane: a red
// shopfront let into a high stone wall, with the pub's yard through its open
// door; and the old shed beside it, rust from end to end. Off Street View.
//
// The wall is measured from the shed, and the shed from its uphill corner.

type Span = readonly [number, number];

export function buildWhiteHouseYard(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const W = WHITE_HOUSE_YARD;
  const lie = streets.top;
  const kit = houseKit(lie, 1850);
  const {b, random, group, signs, low, white, black, stone} = kit;
  const {flat, letter, lift, picture} = kit;
  const rubble = new Paint(0x8a7558, LAYER.stone);
  const grey = new Paint(0x837d72, LAYER.stacked);
  const tin = new Paint(0xb9bdbd, LAYER.corrugated);
  const rust = new Paint(W.rust, LAYER.corrugated);
  const boards = new Paint(0x24262a, LAYER.boards);
  const red = flat(W.red);
  const dark = flat(W.red).multiplyScalar(0.72);
  const cream = flat(0xf0e4c4);
  const plinth = flat(0x8f9498);

  // ---- the shed -----------------------------------------------------------
  {
    const {f, wide} = wallBetween(
      b,
      W.shedLeft,
      W.shedRight,
      lie(...W.shedRight) + 0.05,
    );
    const {deep, eave, ridge} = W.shed;
    const mid = wide / 2;
    // Its point is cut off, and slated.
    const cut = ridge - 1.15;
    const side = (y: number): number => (mid * (y - eave)) / (ridge - eave);
    const back = 1.5;
    const front = f.face("front", 0);
    bar(b, front, 0, low, wide, eave, 0, grey);
    // The bit of wall between it and the next range up the lane.
    const gap = wallBetween(b, W.gap, W.shedLeft, f.foot);
    bar(b, gap.f.face("front", 0), 0, low, gap.wide, eave + 0.6, 0, grey);
    for (const way of ["left", "right"] as const) {
      bar(
        b,
        f.face(way, way === "left" ? 0 : wide),
        0,
        low,
        deep,
        eave,
        0,
        grey,
      );
    }
    bar(b, f.face("back", deep), 0, low, wide, eave, 0, grey);
    b.tri(
      f.at(0, deep, eave),
      f.at(wide, deep, eave),
      f.at(mid, deep, ridge),
      f.back,
      grey,
    );
    b.quad(
      f.at(0, 0, eave),
      f.at(wide, 0, eave),
      f.at(wide - side(cut), 0, cut),
      f.at(side(cut), 0, cut),
      f.front,
      boards,
    );
    b.tri(
      f.at(side(cut) - 0.12, -0.2, cut - 0.05),
      f.at(wide - side(cut) + 0.12, -0.2, cut - 0.05),
      f.at(mid, back, ridge + 0.03),
      f.front.clone().setY(1.3),
      kit.slate,
    );
    // Black boards over the stone, with the loft door in the middle of them.
    slab(b, front, 0.9, 2, wide - 1, eave, 0.06, boards);
    for (const u of [0.9, 2.3, 3.4, 4.5, wide - 1.05]) {
      slab(b, front, u, 2, u + 0.07, eave + 0.5, 0.09, black);
    }
    slab(b, front, 0.6, eave, wide - 0.6, eave + 0.1, 0.09, black);
    slab(b, front, 3.45, 1.75, 4.5, 3.6, 0.11, black);
    slab(
      b,
      front,
      mid - 0.25,
      eave + 0.65,
      mid + 0.25,
      eave + 1.1,
      0.05,
      black,
    );
    slab(b, front, 5.1, 0.75, 6.2, 1.65, 0.04, stone);
    bar(b, front, 5.2, 0.8, 6.1, 1.6, 0.05, flat(0x0d0e10));
    slab(b, front, wide - 1, low, wide, eave - 0.1, 0.03, stone);
    // Sheets of tin: most of them rusted right through their paint, and a few
    // put on since.
    const sheet = W.shed.sheet;
    const n = Math.ceil((deep + 0.4) / sheet);
    for (const s of [0, 1]) {
      const u = (t: number): number => (s ? wide - t : t);
      const out = (s ? f.right : f.left).clone().setY(mid / (ridge - eave));
      for (let k = 0; k < n; k++) {
        const d0 = -0.2 + k * sheet;
        const d1 = Math.min(deep + 0.2, d0 + sheet + 0.02);
        const lift = 0.02 + (k % 2) * 0.015;
        // Two sheets from gutter to ridge, the upper lapped over the lower.
        for (const [t0, t1] of [
          [-0.08, 0.52],
          [0.5, 1],
        ]) {
          const newer = random() < W.shed.newer;
          const color = vary(newer ? tin : rust, random, newer ? 0.05 : 0.14);
          const rise = (t: number): number =>
            eave + (ridge - eave) * t + lift + (t0 > 0 ? 0.02 : 0);
          // The hip takes a corner off the first ones.
          const far = (t: number, d: number): number => {
            const y = eave + (ridge - eave) * t;
            return y > cut
              ? Math.max(d, -0.2 + ((y - cut) / (ridge - cut)) * (back + 0.2))
              : d;
          };
          b.quad(
            f.at(u(mid * t0), far(t0, d0), rise(t0)),
            f.at(u(mid * t0), Math.max(far(t0, d0), d1), rise(t0)),
            f.at(u(mid * t1), Math.max(far(t1, d0), d1), rise(t1)),
            f.at(u(mid * t1), far(t1, d0), rise(t1)),
            out,
            color,
          );
        }
      }
      pipe(
        b,
        f.at(u(-0.1), -0.2, eave - 0.03),
        f.at(u(-0.1), deep, eave - 0.03),
        0.05,
        flat(0x8d9294),
      );
      pipe(
        b,
        f.at(u(0), -0.2, eave + 0.03),
        f.at(u(side(cut)), -0.2, cut + 0.03),
        0.05,
        flat(0xc4c8c8),
      );
    }
    pipe(
      b,
      f.at(mid, back, ridge + 0.05),
      f.at(mid, deep + 0.2, ridge + 0.05),
      0.1,
      flat(0xc4c8c8),
    );
  }

  // ---- the wall, and the way in -------------------------------------------
  const from = lie(...W.shedRight);
  const {f, wide} = wallBetween(b, W.shedRight, W.wallEnd, from);
  const at = f.at(W.door, -0.3, 0);
  const y = lie(at.x, at.z) - f.foot + 0.06;
  const thick = 0.45;
  const top = W.wallTop + y;
  const half = W.front / 2;
  const [d0, d1]: Span = [W.door - 0.55, W.door + 0.55];
  const head = y + 2.15;
  const doorway = f.face("front", 0);
  const pieces: ReadonlyArray<readonly [Span, Span]> = [
    [
      [0, d0],
      [low, top],
    ],
    [
      [d1, wide],
      [low, top],
    ],
    [
      [d0, d1],
      [head, top],
    ],
  ];
  for (const [u, v] of pieces) {
    block(b, f, u, [0, thick], v, rubble, null);
  }
  b.quad(
    f.at(d0, 0, head),
    f.at(d1, 0, head),
    f.at(d1, thick, head),
    f.at(d0, thick, head),
    {x: 0, y: -1, z: 0},
    dark,
  );
  f.box(wide / 2, thick / 2, top, wide, thick + 0.25, 0.07, tin);
  for (const [u0, u1] of [
    [0, d0],
    [d1, wide],
  ]) {
    solids.add(
      [f.at(u0, 0, 0), f.at(u1, 0, 0), f.at(u1, thick, 0), f.at(u0, thick, 0)],
      f.foot + top,
    );
  }
  // A lean-to of the same tin behind the first of it, up against the shed.
  const store: Span = [0.05, W.door - half - 0.1];
  block(b, f, store, [thick, 5.5], [low, top - 0.35], grey, null);
  b.quad(
    f.at(store[0], thick, top + 0.02),
    f.at(store[1], thick, top + 0.02),
    f.at(store[1], 5.7, top - 0.3),
    f.at(store[0], 5.7, top - 0.3),
    {x: 0, y: 1, z: 0},
    rust,
  );
  // A small red door to it, and a square hole that was a window.
  slab(b, doorway, 2.05, y, 2.95, y + 2, 0.02, dark);
  slab(b, doorway, 2.48, y, 2.52, y + 1.95, 0.05, black);
  slab(b, doorway, 1.95, y + 1.98, 3.05, y + 2.15, 0.06, stone);
  bar(b, doorway, 0.75, y + 0.35, 1.3, y + 1.05, 0.02, dark);

  // The shopfront. Everything is up from the step, and out from the wall.
  const g = doorway;
  const [a0, a1] = [W.door - half, W.door + half];
  const up = (v: number): number => y + v;
  for (const [u0, u1] of [
    [a0, d0],
    [d1, a1],
  ]) {
    block(b, f, [u0, u1], [-0.28, 0], [low, up(2.35)], red, red);
    slab(b, lift(g, 0.28), u0, low, u1, up(0.3), 0.05, plinth);
    // A glass case each side, full of bottles, and a panel under it.
    const [c0, c1] = [u0 + 0.38, u1 - 0.38];
    const pane = lift(g, 0.28);
    slab(b, pane, c0, up(0.4), c1, up(0.68), 0.02, dark);
    glaze(
      b,
      "square",
      pane,
      (c0 + c1) / 2,
      up(0.78),
      (c1 - c0) / 2,
      1.42,
      0.02,
    );
    for (let k = 0; k < 3; k++) {
      const shelf = up(0.82 + k * 0.46);
      slab(b, pane, c0, shelf - 0.03, c1, shelf, 0.035, cream);
      for (let u = c0 + 0.09; u < c1 - 0.06; u += 0.13) {
        if (random() < 0.75) {
          const tall = 0.14 + random() * 0.16;
          const glass = [0x2c4a2f, 0x6d3c1c, 0xd9d2bd, 0x9b2430, 0xc99a3c];
          const c = flat(glass[Math.floor(random() * glass.length)]);
          bar(b, pane, u - 0.03, shelf, u + 0.03, shelf + tall, 0.034, c);
          bar(
            b,
            pane,
            u - 0.012,
            shelf + tall,
            u + 0.012,
            shelf + tall + 0.07,
            0.034,
            c,
          );
        }
      }
    }
    const run: Span = [c0, c1];
    battenLights(b, pane, run, [up(0.78), up(2.2)], [2, 1], 0.1, 0.09, red);
    // Pilasters, fluted in cream.
    for (const u of [u0 + 0.17, u1 - 0.17]) {
      slab(b, pane, u - 0.16, up(0.3), u + 0.16, up(2.35), 0.07, red);
      for (const s of [-0.09, -0.03, 0.03, 0.09]) {
        slab(
          b,
          pane,
          u + s - 0.013,
          up(0.55),
          u + s + 0.013,
          up(2.15),
          0.085,
          cream,
        );
      }
    }
  }
  block(b, f, [a0, a1], [-0.28, 0], [up(2.35), up(2.95)], red, red);
  f.box(
    W.door,
    -0.16,
    up(2.95),
    W.front + 0.1,
    0.5,
    0.09,
    new Paint(0x5b6470, LAYER.slate),
  );
  const sign = lift(g, 0.28);
  slab(b, sign, a0 + 0.4, up(2.45), a1 - 0.4, up(2.83), 0.04, black);
  letter(
    sign,
    "THE WHITE HOUSE",
    W.door,
    up(2.64),
    0.05,
    [W.front - 1, 0.31],
    cream,
    black,
  );
  slab(b, sign, d0, up(2.16), d1, up(2.35), 0.03, black);
  letter(
    sign,
    "BAR · BISTRO",
    W.door,
    up(2.255),
    0.04,
    [0.85, 0.13],
    cream,
    black,
  );
  // The brackets at its two ends, each with a cream square and a little roof.
  for (const u of [a0 + 0.17, a1 - 0.17]) {
    slab(b, sign, u - 0.18, up(2.35), u + 0.18, up(3.02), 0.12, red);
    slab(b, sign, u - 0.18, up(2.36), u + 0.18, up(2.44), 0.15, cream);
    slab(b, sign, u - 0.07, up(2.62), u + 0.07, up(2.76), 0.15, cream);
    for (const s of [-1, 1]) {
      b.quad(
        f.at(u, -0.44, up(3.16)),
        f.at(u, 0, up(3.16)),
        f.at(u + s * 0.22, 0, up(3.0)),
        f.at(u + s * 0.22, -0.44, up(3.0)),
        {x: f.right.x * s, y: 1.4, z: f.right.z * s},
        red,
      );
    }
    b.tri(
      f.at(u - 0.2, -0.41, up(3.01)),
      f.at(u + 0.2, -0.41, up(3.01)),
      f.at(u, -0.41, up(3.15)),
      f.front,
      red,
    );
  }
  // Three lamps on swan necks.
  const chrome = flat(0xd3d7da);
  for (const u of [a0 + 0.75, W.door, a1 - 0.75]) {
    const line: ReadonlyArray<Span> = [
      [0, 3.3],
      [0.12, 3.5],
      [0.35, 3.55],
      [0.5, 3.42],
      [0.52, 3.3],
    ];
    for (let k = 0; k + 1 < line.length; k++) {
      pipe(
        b,
        f.at(u, -line[k][0], up(line[k][1])),
        f.at(u, -line[k + 1][0], up(line[k + 1][1])),
        0.018,
        chrome,
      );
    }
    const p = f.at(u, -0.52, up(3.18));
    drum(b, p.x, p.y, p.z, 0.1, 0.03, 0.13, 10, chrome);
  }
  // Both leaves of the door stand open, back against the sides.
  for (const u of [d0 + 0.03, d1 - 0.03]) {
    f.box(u, 0.45, y, 0.05, 0.52, 2.1, red);
    for (const v of [0.25, 1.15]) {
      f.box(u, 0.45, y + v, 0.075, 0.34, 0.7, dark);
    }
  }
  f.box(W.door, 0, y - 0.3, 1.1, 1.1, 0.3, stone);

  // What stands about outside it.
  const ground = (u: number, d: number): THREE.Vector3 => {
    const p = f.at(u, d, 0);
    p.y = lie(p.x, p.z);
    return p;
  };
  for (const u of [d0 - 0.45, d1 + 0.45]) {
    pot(b, ground(u, -0.62), 0.36, flat(0x3c4043), random);
    const p = ground(u + (u < W.door ? 0.3 : -0.3), -0.95);
    drum(b, p.x, p.y, p.z, 0.07, 0.06, 0.9, 10, black);
    drum(b, p.x, p.y + 0.9, p.z, 0.075, 0.03, 0.09, 10, black);
  }
  const menu = banner("#1b1a18", "#e6d6a8", [
    "Bar Food",
    "Seafood",
    "Steaks",
    "Music tonight",
    "The White House",
  ]);
  for (const u of [2.5, a1 + 0.5]) {
    const v = ground(u, -0.3).y - f.foot;
    f.box(u, -0.2, v, 0.72, 0.1, 1.2, flat(0x4a2f1f));
    picture(f.face("front", -0.25), u, v + 0.62, [0.6, 1.02], menu, 0.02);
  }
  // The pole with the wires on it, and the finger post.
  const pole = ground(a0 - 0.35, -0.3);
  drum(b, pole.x, pole.y, pole.z, 0.14, 0.1, 7.4, 10, flat(0x7a6a55));
  const post = ground(a1 + 1.1, -0.3);
  const green = flat(0x234f43);
  drum(b, post.x, post.y, post.z, 0.05, 0.04, 2.9, 10, green);
  for (const [v, text] of [
    [2.45, "Museum"],
    [2.15, "Town Square"],
  ] as const) {
    const h = post.y - f.foot + v;
    f.box(a1 + 1.6, -0.3, h - 0.11, 0.95, 0.04, 0.22, green);
    letter(
      f.face("front", -0.32),
      text,
      a1 + 1.6,
      h,
      0.01,
      [0.75, 0.13],
      white,
      green,
    );
  }
  group.add(b.tiles(townMaterial()));
  return {group, signs};
}
