import * as THREE from "three";
import {TOWN_LANDMARKS} from "../config";
import {Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Face, Frame, arched, bar, glaze} from "./frame";
import {houseKit} from "./houseKit";
import {
  battenLights,
  block,
  curvedGable,
  disc,
  hipped,
  panelled,
  slab,
  wallBetween,
} from "./openings";
import {foldingChair, hangingBasket, planter, pot, roundTable} from "./outside";
import {clipped, railing} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The hotels in the middle of the town: Perryville House with its iron
// veranda, Long Quay House beside it, and the Blue Haven on Pearse Street.
// Fronts are the map's lines, the rest off Street View and photographs.

type Built = {group: THREE.Group; signs: Array<SignSpot>};
type Spot = readonly [number, number];

const spot = (f: Frame, u: number, d: number): [number, number] => {
  const p = f.at(u, d, 0);
  return [p.x, p.z];
};

// ---- Perryville House -------------------------------------------------------
export function buildPerryville(streets: Streets): Built {
  const lie = streets.top;
  const kit = houseKit(lie, 1820);
  const {b, group, signs, random, roof, black, white, flat, lights} = kit;
  const {left, right} = TOWN_LANDMARKS.perryville;
  const {f, wide} = wallBetween(
    b,
    left,
    right,
    Math.max(lie(...left), lie(...right)) + 0.12,
  );
  const pink = new Paint(0xe9b5a4, LAYER.ashlar);
  const smooth = new Paint(0xe9b5a4, LAYER.render);
  const cream = flat(0xf0e7cf);
  const low = -2.5;
  const top = 10.7;
  const W = 15.8;
  // Main house, and what is behind it.
  block(b, f, [0, W], [0, 11.4], [low, top], pink, null);
  hipped(
    b,
    f,
    [0.3, W - 0.3],
    [0.3, 11.1],
    top - 0.1,
    13.9,
    0,
    kit.slate,
    black,
    random,
  );
  f.pitched({
    u0: 0,
    u1: 10,
    d0: 11.3,
    d1: 26.9,
    eave: 9,
    ridge: 12,
    along: "d",
    wall: smooth,
    roof,
    over: 0.2,
    trim: black,
    deep: -low,
  });
  const front = f.face("front", 0);
  // The bow in the middle of it, three sides of eight.
  const bow: ReadonlyArray<Spot> = [
    [6, 0],
    [6.85, -1.2],
    [8.95, -1.2],
    [9.8, 0],
  ];
  const cap = bow.map(([u, d]) => f.at(u, d, top + 0.35));
  b.quad(cap[0], cap[1], cap[2], cap[3], {x: 0, y: 1, z: 0}, cream);
  const facets = bow.slice(0, 3).map((p, k) => {
    const q = bow[k + 1];
    const it = wallBetween(b, spot(f, ...p), spot(f, ...q), f.foot);
    const face = it.f.face("front", 0);
    bar(b, face, 0, low, it.wide, top, 0, pink);
    return {face, wide: it.wide};
  });
  // Cornices and bands run right across, and round the bow.
  const bands = (
    y0: number,
    y1: number,
    proud: number,
    c: THREE.Color,
  ): void => {
    slab(b, front, -0.1, y0, bow[0][0], y1, proud, c);
    slab(b, front, bow[3][0], y0, W + 0.1, y1, proud, c);
    for (const {face, wide: w} of facets) {
      slab(b, face, -proud * 0.4, y0, w + proud * 0.4, y1, proud, c);
    }
  };
  bands(top - 0.35, top - 0.1, 0.2, cream);
  bands(top - 0.1, top + 0.35, 0.1, cream);
  bands(top + 0.35, top + 0.47, 0.24, cream);
  bands(7.15, 7.32, 0.1, cream);
  bands(low, 0.45, 0.07, flat(0x2b2628));
  const floors: ReadonlyArray<readonly [number, number]> = [
    [0.95, 2.05],
    [4.15, 2.25],
    [7.75, 1.7],
  ];
  const sashes = (face: Face, u: number, w: number, from = 0): void =>
    lights(
      face,
      white,
      cream,
      floors.slice(from).map(([y, t]) => [u, y, w, t] as const),
      {panes: [1, 2], rim: 0.17},
    );
  for (const u of [1.7, 4.35, 11.45, 14.1]) {
    sashes(front, u, 1.05);
  }
  sashes(facets[0].face, facets[0].wide / 2, 0.72);
  sashes(facets[2].face, facets[2].wide / 2, 0.72);
  sashes(facets[1].face, 0.62, 0.66, 1);
  sashes(facets[1].face, 1.48, 0.66, 1);

  // Four dormers with little gables of their own.
  for (const u of [2.1, 4.3, 11.5, 13.7]) {
    f.pitched({
      u0: u - 0.72,
      u1: u + 0.72,
      d0: 0.75,
      d1: 4,
      eave: 12.5,
      ridge: 13.3,
      along: "d",
      wall: smooth,
      roof,
      over: 0.14,
      trim: cream,
      deep: -top,
    });
    lights(f.face("front", 0.74), white, cream, [[u, 11.25, 0.85, 1.15]], {
      panes: [2, 2],
      rim: 0.08,
      ledge: false,
    });
  }
  kit.stack(f, W - 0.5, 5.5, 12.4, [0.9, 2.6, 2.4], smooth, 6);
  kit.stack(f, 0.5, 5.5, 12.4, [0.9, 2.6, 1.6], smooth, 6);

  // The doorway: a round arch of moulded shells on cream columns.
  const door = facets[1].face;
  const m = facets[1].wide / 2;
  glaze(b, "round", door, m, 0.1, 0.62, 2.75, 0.03);
  panelled(b, door, m, 0.1, 0.98, 2.05, flat(0x202225), 3);
  arched(b, "round", door, m, 0.1, 0.62, 2.75, 0.1, cream, 0.2);
  for (let k = 0; k <= 12; k++) {
    const a = (Math.PI * k) / 12;
    const at = (r: number, p: number): THREE.Vector3 =>
      door.at(m + Math.cos(a) * r, 2.23 + Math.sin(a) * r, p);
    pipe(b, at(0.92, 0), at(0.92, 0.2), 0.115, cream);
    pipe(b, at(0.92, 0.2), at(0.92, 0.23), 0.06, smooth);
  }
  for (const s of [-1, 1]) {
    const p = door.at(m + s * 0.9, 0, 0.14);
    drum(b, p.x, p.y, p.z, 0.15, 0.14, 0.3, 10, cream);
    drum(b, p.x, p.y + 0.3, p.z, 0.1, 0.085, 1.65, 10, cream);
    drum(b, p.x, p.y + 1.95, p.z, 0.1, 0.17, 0.24, 10, cream);
  }

  // The iron veranda: posts, lace, a balcony, and a canopy over that.
  const outer: ReadonlyArray<Spot> = [
    [0.1, -1.6],
    [5.5, -1.6],
    [6.5, -2.75],
    [9.3, -2.75],
    [10.3, -1.6],
    [15.7, -1.6],
  ];
  const inner: ReadonlyArray<Spot> = [
    [0.1, 0],
    [6, 0],
    [6.85, -1.2],
    [8.95, -1.2],
    [9.8, 0],
    [15.7, 0],
  ];
  const [deck, canopy] = [3.62, 6.75];
  for (let k = 0; k + 1 < outer.length; k++) {
    const at = (
      list: ReadonlyArray<Spot>,
      i: number,
      y: number,
    ): THREE.Vector3 => f.at(list[i][0], list[i][1], y);
    for (const [y0, y1, n, c] of [
      [deck, deck, 1, kit.stone],
      [deck - 0.14, deck - 0.14, -1, cream],
      [canopy, canopy + 0.42, 1, black],
      [canopy - 0.03, canopy + 0.39, -1, cream],
    ] as const) {
      b.quad(
        at(outer, k, y0),
        at(outer, k + 1, y0),
        at(inner, k + 1, y1),
        at(inner, k, y1),
        f.front
          .clone()
          .multiplyScalar(0.25 * n)
          .setY(n),
        c,
      );
    }
    const it = wallBetween(
      b,
      spot(f, ...outer[k]),
      spot(f, ...outer[k + 1]),
      f.foot,
    );
    const edge = it.f.face("front", 0);
    slab(b, edge, 0, deck - 0.16, it.wide, deck + 0.02, 0.04, black, -0.03);
    slab(b, edge, 0, canopy - 0.1, it.wide, canopy + 0.03, 0.04, black, -0.03);
    railing(
      b,
      [spot(f, ...outer[k]), spot(f, ...outer[k + 1])],
      () => f.foot + deck,
      "iron",
      0.95,
    );
    // Lace: a row of small hoops hung under each edge, and scrolls behind
    // the rail.
    const n = Math.round(it.wide / 0.27);
    const gap = it.wide / n;
    for (let j = 0; j < n; j++) {
      const u = j * gap;
      for (const y of [deck - 0.16, canopy - 0.1]) {
        pipe(
          b,
          edge.at(u, y, 0),
          edge.at(u + gap / 2, y - 0.2, 0),
          0.012,
          black,
        );
        pipe(
          b,
          edge.at(u + gap / 2, y - 0.2, 0),
          edge.at(u + gap, y, 0),
          0.012,
          black,
        );
        pipe(
          b,
          edge.at(u + gap / 2, y, 0),
          edge.at(u + gap / 2, y - 0.24, 0),
          0.01,
          black,
        );
      }
      pipe(
        b,
        edge.at(u, deck + 0.12, 0),
        edge.at(u + gap, deck + 0.82, 0),
        0.009,
        black,
      );
      pipe(
        b,
        edge.at(u + gap, deck + 0.12, 0),
        edge.at(u, deck + 0.82, 0),
        0.009,
        black,
      );
    }
    // Posts, with a bracket of iron scrolls either side of each top.
    const posts = it.wide > 4 ? [0.02, it.wide / 2] : [0.02];
    if (k === outer.length - 2) {
      posts.push(it.wide - 0.02);
    }
    for (const u of posts) {
      const p = edge.at(u, 0, -0.03);
      const g = lie(p.x, p.z);
      drum(b, p.x, g, p.z, 0.08, 0.06, 0.35, 8, black);
      drum(
        b,
        p.x,
        g + 0.35,
        p.z,
        0.036,
        0.036,
        p.y + canopy - g - 0.35,
        8,
        black,
      );
      for (const y of [deck - 0.16, canopy - 0.1]) {
        for (const s of [-1, 1]) {
          const on = (r: number, h: number): THREE.Vector3 =>
            edge.at(u + s * r, y - h, -0.03);
          pipe(b, on(0, 0.62), on(0.12, 0.3), 0.014, black);
          pipe(b, on(0.12, 0.3), on(0.42, 0.05), 0.014, black);
          pipe(b, on(0, 0.35), on(0.3, 0.05), 0.011, black);
        }
      }
    }
  }
  // Flags out over the balcony.
  for (const [u, colours] of [
    [6.5, [0x169b62, 0xffffff, 0xff883e]],
    [9.3, [0x1f3f9c, 0xf4d23a, 0x1f3f9c]],
  ] as const) {
    const at = (r: number, h: number): THREE.Vector3 =>
      f.at(u, -2.75 - r, deck + 0.9 + h);
    pipe(b, at(0, 0), at(1.3, 1.3), 0.022, white);
    colours.forEach((c, k) => {
      const t = (x: number): number => 0.4 + x * 0.3;
      for (const n of [-1, 1]) {
        b.quad(
          at(t(k), t(k)),
          at(t(k + 1), t(k + 1)),
          at(t(k + 1) - 0.02, t(k + 1) - 0.85),
          at(t(k) - 0.02, t(k) - 0.85),
          f.right.clone().multiplyScalar(n),
          flat(c),
        );
      }
    });
  }
  // Railings at the foot of it, box in tubs, and a mat of flags.
  for (const [a, c] of [
    [0.1, 6.3],
    [9.5, 15.7],
  ]) {
    railing(b, [spot(f, a, -1.75), spot(f, c, -1.75)], lie, "iron", 1);
  }
  for (const u of [6.4, 9.4, 1, 14.8]) {
    const [x, z] = spot(f, u, u < 6 || u > 10 ? -0.8 : -3.05);
    const y = lie(x, z);
    drum(b, x, y, z, 0.24, 0.3, 0.5, 12, flat(0x26282a));
    clipped(b, x, y + 0.45, z, 0.75, 0x3c5a30, false);
  }
  for (const u of [3, 12.8]) {
    disc(b, front, u, 2.2, 0.3, 0.04, black);
    kit.letter(
      front,
      "Perryville House",
      u,
      2.2,
      0.05,
      [0.5, 0.12],
      flat(0xd9c58a),
      black,
    );
  }

  // The wing beside it.
  for (const [u0, d0, d1, along, eave, ridge] of [
    [W, 0, 12.6, "u", 6.2, 9.2],
    [18.6, 12.5, 23.5, "d", 5.9, 8.4],
  ] as const) {
    f.pitched({
      u0,
      u1: wide,
      d0,
      d1,
      eave,
      ridge,
      along,
      wall: smooth,
      roof,
      over: 0.2,
      trim: black,
      deep: -low,
    });
  }
  slab(b, front, W + 0.1, low, wide, 0.45, 0.06, flat(0x2b2628));
  for (const u of [17.4, 20, 22.4, 24.6]) {
    lights(
      front,
      white,
      cream,
      [
        [u, 0.95, 1, 1.75],
        [u, 4.05, 0.95, 1.5],
      ],
      {panes: [2, 2], rim: 0.15},
    );
  }
  kit.letter(
    front,
    "PERRYVILLE HOUSE",
    21,
    3.35,
    0.03,
    [5.6, 0.6],
    flat(0x8d8a88),
    smooth,
  );
  kit.stack(f, wide - 0.5, 6.3, 9.2, [0.8, 1.6, 1.3], smooth, 3);
  group.add(b.tiles(townMaterial()));
  return {group, signs};
}

// ---- Long Quay House --------------------------------------------------------
export function buildLongQuayHouse(streets: Streets): THREE.Group {
  const lie = streets.top;
  const kit = houseKit(lie, 1790);
  const {b, group, random, slate, black, white, flat, lights} = kit;
  const {left, right} = TOWN_LANDMARKS.longQuay;
  const foot = Math.max(lie(...left), lie(...right)) + 0.6;
  const {f, wide} = wallBetween(b, left, right, foot);
  const wall = new Paint(0xe6e5ea, LAYER.render);
  const grey = flat(0x8a94a0);
  const deep = 13.6;
  const top = 9.5;
  block(b, f, [0, wide], [0, deep], [-2.5, top], wall, null);
  hipped(b, f, [0, wide], [0, deep], top, 12.6, 0.35, slate, black, random);
  const front = f.face("front", 0);
  const bay = wide / 5;
  for (let k = 0; k < 5; k++) {
    const u = bay * (k + 0.5);
    const list: Array<readonly [number, number, number, number]> = [
      [u, 4, 1.05, 1.95],
      [u, 7.15, 1.05, 1.5],
    ];
    if (k !== 2) {
      list.push([u, 0.75, 1.05, 2]);
      kit.windowBox(front, u, 0.85, 1);
    }
    lights(front, white, grey, list, {panes: [2, 3], rim: 0.16});
  }
  for (const face of [
    f.face("left", 0),
    f.face("right", wide),
    f.face("back", deep),
  ]) {
    for (const u of [3, 6.8, 10.6]) {
      lights(
        face,
        white,
        grey,
        [
          [u, 4, 1, 1.8],
          [u, 7.15, 1, 1.4],
        ],
        {panes: [2, 3], rim: 0.1},
      );
    }
  }
  slab(b, front, 0, -2.5, wide, 0.3, 0.06, grey);
  // The door, under a wide low fanlight, up steps of stone.
  const m = wide / 2;
  const cut = new Paint(0xc9c5ba, LAYER.concrete);
  glaze(b, "round", front, m, 0.05, 1.15, 3.15, 0.02);
  panelled(b, front, m, 0.05, 1.05, 2.1, flat(0x6b1f27), 3);
  for (const s of [-1, 1]) {
    slab(
      b,
      front,
      m + s * 0.62 - 0.09,
      0.05,
      m + s * 0.62 + 0.09,
      2.15,
      0.1,
      white,
    );
    slab(
      b,
      front,
      m + s * 0.95 - 0.24,
      0.05,
      m + s * 0.95 + 0.24,
      0.7,
      0.05,
      white,
    );
  }
  slab(b, front, m - 1.15, 2.1, m + 1.15, 2.24, 0.12, white);
  arched(b, "round", front, m, 0.05, 1.15, 3.15, 0.12, cut, 0.24);
  for (const a of [25, 50, 75, 105, 130, 155]) {
    const t = (a * Math.PI) / 180;
    const on = (r: number): THREE.Vector3 =>
      front.at(m + Math.cos(t) * r, 2.2 + Math.sin(t) * r * 0.86, 0.03);
    pipe(b, on(0.3), on(1.1), 0.014, white);
  }
  for (let k = 0; k < 4; k++) {
    f.box(m, -0.35 - k * 0.3, -2.5, 2.6, 0.7, 2.5 - k * 0.17, cut);
  }
  for (const [a, c] of [
    [0, m - 1.4],
    [m + 1.4, wide],
  ]) {
    railing(b, [spot(f, a, -1.6), spot(f, c, -1.6)], lie, "iron", 1.1);
  }
  for (const s of [-1, 1]) {
    const p = f.at(m + s * 1.75, -0.6, 0);
    p.y = lie(p.x, p.z);
    pot(b, p, 0.42, flat(0x9a5a3a), random);
    kit.lantern(front, m + s * 1.6, 2.5);
  }
  kit.stack(f, 0.7, deep / 2, 11, [0.9, 2.2, 1.7], wall, 5);
  kit.stack(f, wide - 0.7, deep / 2, 11, [0.9, 2.2, 1.7], wall, 5);
  group.add(b.tiles(townMaterial()));
  return group;
}

// ---- the Blue Haven ---------------------------------------------------------
export function buildBlueHaven(streets: Streets): Built {
  const lie = streets.top;
  const kit = houseKit(lie, 1784);
  const {b, group, signs, random, roof, black, white, flat, lights} = kit;
  const {left, right} = TOWN_LANDMARKS.blueHaven;
  const {f, wide} = wallBetween(
    b,
    left,
    right,
    (lie(...left) + lie(...right)) / 2 + 0.08,
  );
  const front = f.face("front", 0);
  const navy = new Paint(0x2c3a5c, LAYER.render);
  const lime = new Paint(0xeceae3, LAYER.render);
  const deepBlue = flat(0x24335c);
  const cut = new Paint(0xaaa598, LAYER.concrete);
  const low = -2.5;
  const [a, c] = [18, 31.3];

  // The low white wing: a curly gable over a round stone doorway.
  const eave = 4.4;
  block(b, f, [0, a], [0, 15], [low, eave], lime, cut);
  block(b, f, [1, 25], [15, 20], [low, 5.6], lime, cut);
  slab(b, front, 0, eave - 0.02, a, eave + 0.16, 0.16, deepBlue, -0.3);
  slab(b, front, 0, low, a, 0.4, 0.05, deepBlue);
  curvedGable(
    b,
    front,
    9.2,
    eave,
    [
      [3.1, 0],
      [2.9, 0.3],
      [2.35, 0.55],
      [1.95, 0.95],
      [1.75, 1.45],
      [1.3, 1.95],
      [0.7, 2.25],
      [0, 2.35],
    ],
    0.35,
    lime,
    deepBlue,
  );
  arched(b, "round", front, 9.2, 0.05, 0.95, 3.1, 0.03, flat(0x57306e));
  slab(b, front, 8.26, 0.05, 10.14, 0.7, 0.08, flat(0x57306e));
  arched(b, "round", front, 9.2, 0.05, 0.95, 3.1, 0.14, cut, 0.32);
  bar(b, front, 9.185, 0.05, 9.215, 3, 0.04, black);
  for (const u of [8.75, 9.65]) {
    glaze(b, "square", front, u, 1, 0.26, 1.1, 0.045);
  }
  for (const u of [2, 5.2, 12.8]) {
    lights(front, white, flat(0x8b8f94), [[u, 0.95, 1.55, 2.2]], {
      head: "round",
      panes: [3, 3],
      rim: 0.12,
    });
  }
  disc(b, front, 16.2, 2.2, 0.55, 0.1, cut);
  disc(b, front, 16.2, 2.2, 0.4, 0.12, flat(0x26323c));
  kit.letter(front, "LIVE MUSIC", 14.6, 3.55, 0.03, [2.4, 0.5], deepBlue, lime);
  kit.letter(
    front,
    "THE BLUE HAVEN",
    4,
    3.75,
    0.03,
    [4.4, 0.6],
    deepBlue,
    lime,
  );

  // The hotel: five windows across, twice, every one with white shutters.
  const top = 9.2;
  f.pitched({
    u0: a,
    u1: c,
    d0: 0,
    d1: 12,
    eave: top,
    ridge: 12.2,
    along: "u",
    wall: navy,
    roof,
    over: 0.25,
    trim: black,
    deep: -low,
  });
  const louvred = (
    face: Face,
    u: number,
    y: number,
    w: number,
    tall: number,
  ): void => {
    slab(b, face, u - w / 2, y, u + w / 2, y + tall, 0.07, white);
    const shade = flat(0xc9c9c4);
    for (const [y0, y1] of [
      [y + 0.07, y + tall / 2 - 0.05],
      [y + tall / 2 + 0.05, y + tall - 0.07],
    ]) {
      const n = Math.max(2, Math.round((y1 - y0) / 0.09));
      for (let k = 0; k < n; k++) {
        const at = y0 + ((y1 - y0) * k) / n;
        bar(
          b,
          face,
          u - w / 2 + 0.05,
          at,
          u + w / 2 - 0.05,
          at + 0.035,
          0.075,
          shade,
        );
      }
    }
  };
  for (let k = 0; k < 5; k++) {
    const u = a + ((c - a) * (k + 0.5)) / 5;
    for (const [y, tall] of [
      [4, 1.55],
      [6.95, 1.4],
    ]) {
      lights(front, white, white, [[u, y, 0.95, tall]], {panes: [2, 2]});
      for (const s of [-1, 1]) {
        louvred(front, u + s * 0.8, y, 0.46, tall);
      }
    }
    // White rails, holding boxes of flowers, on the first floor.
    const at = (x: number, h: number): THREE.Vector3 => front.at(u + x, h, 0.3);
    for (const h of [3.85, 4.25]) {
      pipe(b, at(-0.58, h), at(0.58, h), 0.014, white);
      for (const s of [-1, 1]) {
        pipe(b, at(s * 0.58, h), front.at(u + s * 0.58, h, 0), 0.014, white);
      }
    }
    for (let j = 0; j <= 8; j++) {
      pipe(
        b,
        at(-0.58 + j * 0.145, 3.85),
        at(-0.58 + j * 0.145, 4.25),
        0.009,
        white,
      );
    }
    kit.windowBox(front, u, 4.02, 1);
  }
  slab(b, front, a, low, c, 0.4, 0.06, black);
  slab(b, front, a, 3.42, c, 3.55, 0.07, deepBlue);

  /** A white shopfront door or window, small panes over a panel. */
  const lit = (u: number, w: number, door: boolean): void => {
    const foot = door ? 0.05 : 0.7;
    glaze(
      b,
      "square",
      front,
      u,
      foot + (door ? 0.75 : 0),
      w / 2,
      2.55 - foot - (door ? 0.75 : 0),
      0.03,
    );
    slab(b, front, u - w / 2 - 0.1, 0.05, u - w / 2, 2.75, 0.1, white);
    slab(b, front, u + w / 2, 0.05, u + w / 2 + 0.1, 2.75, 0.1, white);
    slab(b, front, u - w / 2 - 0.16, 2.6, u + w / 2 + 0.16, 2.82, 0.15, white);
    slab(b, front, u - w / 2, 0.05, u + w / 2, door ? 0.8 : 0.7, 0.09, white);
    battenLights(
      b,
      front,
      [u - w / 2, u + w / 2],
      [door ? 0.8 : 0.7, 2.6],
      [door ? 2 : 4, 4],
      0.045,
      0.06,
      white,
    );
  };
  lit(19.3, 0.95, true);
  lit(21.4, 1.9, false);
  lit(26.5, 1.4, false);
  lit(28.6, 1.4, false);
  lit(30.4, 0.95, true);
  // The way in: a red door, and over it a bowed board of blue mosaic.
  const way = 24;
  panelled(b, kit.lift(front, 0.04), way, 0.05, 1.35, 2.4, flat(0xb3212b), 3);
  glaze(b, "square", front, way, 1.2, 0.45, 1, 0.11);
  for (const s of [-1, 1]) {
    slab(
      b,
      front,
      way + s * 0.8 - 0.11,
      0.05,
      way + s * 0.8 + 0.11,
      2.6,
      0.16,
      white,
    );
  }
  const bowAt = (t: number, y: number): THREE.Vector3 =>
    front.at(way - Math.cos(t) * 1.35, y, Math.sin(t) * 0.75);
  for (let k = 0; k < 10; k++) {
    const t0 = (Math.PI * k) / 10;
    const t1 = (Math.PI * (k + 1)) / 10;
    const tm = (t0 + t1) / 2;
    const n = f.right
      .clone()
      .multiplyScalar(-Math.cos(tm))
      .addScaledVector(f.front, Math.sin(tm));
    const blue = flat(k % 2 ? 0x1f4fa8 : 0x2459b8);
    b.quad(
      bowAt(t0, 2.7),
      bowAt(t1, 2.7),
      bowAt(t1, 3.45),
      bowAt(t0, 3.45),
      n,
      blue,
    );
    pipe(b, bowAt(t0, 2.7), bowAt(t1, 2.7), 0.05, white);
    pipe(b, bowAt(t0, 3.45), bowAt(t1, 3.45), 0.05, white);
    const mid = front.at(way, 3.47, 0);
    b.tri(bowAt(t0, 3.47), bowAt(t1, 3.47), mid, {x: 0, y: 1, z: 0}, white);
    const under = front.at(way, 2.7, 0);
    b.tri(bowAt(t0, 2.7), bowAt(t1, 2.7), under, {x: 0, y: -1, z: 0}, white);
  }
  kit.letter(
    front,
    "BLUE HAVEN HOTEL",
    way,
    3.08,
    0.77,
    [1.6, 0.36],
    white,
    flat(0x1f4fa8),
  );
  for (const u of [22.6, 25.4]) {
    hangingBasket(b, front, u, 3.25, random);
  }
  // A clock on the wall, flags over the door, tables behind white pickets.

  disc(b, front, a + 0.55, 6.1, 0.42, 0.14, black);
  disc(b, front, a + 0.55, 6.1, 0.35, 0.15, white);
  pipe(
    b,
    front.at(a + 0.55, 6.1, 0.16),
    front.at(a + 0.55, 6.36, 0.16),
    0.018,
    black,
  );
  pipe(
    b,
    front.at(a + 0.55, 6.1, 0.16),
    front.at(a + 0.73, 6.02, 0.16),
    0.018,
    black,
  );
  for (const [u, colours] of [
    [22.9, [0x169b62, 0xffffff, 0xff883e]],
    [25.1, [0x2a4aa8, 0x2a4aa8, 0x2a4aa8]],
  ] as const) {
    const at = (r: number, h: number): THREE.Vector3 =>
      front.at(u, 5.75 + h, r);
    pipe(b, at(0, 0), at(1.1, 1.1), 0.02, white);
    colours.forEach((col, k) => {
      const t = (x: number): number => 0.25 + x * 0.27;
      for (const n of [-1, 1]) {
        b.quad(
          at(t(k), t(k)),
          at(t(k + 1), t(k + 1)),
          at(t(k + 1), t(k + 1) - 0.8),
          at(t(k), t(k) - 0.8),
          f.right.clone().multiplyScalar(n),
          flat(col),
        );
      }
    });
  }
  kit.stack(f, a + 0.6, 6, 12.2, [0.9, 1.7, 1.1], navy, 4);
  kit.stack(f, c - 0.6, 6, 12.2, [0.9, 1.7, 1.1], navy, 4);
  // How much pavement there is out in front decides what will fit on it.
  let room = 2.2;
  for (const u of [a + 1, a + 4]) {
    for (let d = 0.6; d < room; d += 0.1) {
      const s = streets.at(...spot(f, u, -d));
      if (s && s.d < 0.35) {
        room = d - 0.1;
      }
    }
  }
  if (room > 1.3) {
    const line: Array<[number, number]> = [
      spot(f, a + 0.3, -0.1),
      spot(f, a + 0.3, -room),
      spot(f, a + 4.4, -room),
      spot(f, a + 4.4, -0.1),
    ];
    railing(b, line, lie, "picket", 0.85);
    for (const u of [a + 1.3, a + 3.3]) {
      const p = f.at(u, -room / 2, 0);
      p.y = lie(p.x, p.z);
      roundTable(b, p, white);
      for (const s of [-1, 1]) {
        const q = f.at(u + s * 0.62, -room / 2, 0);
        q.y = lie(q.x, q.z);
        const turn = Math.atan2(f.front.x, -f.front.z) + (s * Math.PI) / 2;
        foldingChair(b, q, turn, flat(0xe2b52c));
      }
    }
  } else {
    const p = f.at(a + 2.5, -0.75, 0);
    p.y = lie(p.x, p.z);
    planter(b, p, random);
  }

  // A low kerb of flags right along the foot of it. The pavement is laid in
  // squares and stops short of a front that crosses them at a slant, and the
  // bare ground comes up through the gaps by as much as 13 cm.
  const flags = new Paint(0xc9c4b8, LAYER.flags);
  const kerb = (at: number): number => {
    let y = -Infinity;
    for (const du of [-0.5, 0, 0.5]) {
      for (const out of [0.1, 0.8, 1.3]) {
        const q = f.at(at + du, -out, 0);
        y = Math.max(y, lie(q.x, q.z));
      }
    }
    return y + 0.15;
  };
  for (let u = 0; u < wide; u += 0.6) {
    const next = Math.min(wide, u + 0.6);
    const on = (at: number, d: number, down = 0): THREE.Vector3 =>
      f.at(at, d, 0).setY(kerb(at) - down);
    b.quad(
      on(u, -0.7),
      on(next, -0.7),
      on(next, 0.02),
      on(u, 0.02),
      {x: 0, y: 1, z: 0},
      flags,
    );
    b.quad(
      on(u, -0.7, 0.4),
      on(next, -0.7, 0.4),
      on(next, -0.7),
      on(u, -0.7),
      f.front,
      flags,
    );
  }

  // Number five, next door: tall, grey, and nearly blank above.
  const grey = new Paint(0xaeb3b8, LAYER.render);
  const pale = flat(0xd5d7d8);
  block(b, f, [c, wide], [0, 14], [low, 9.7], grey, kit.stone);
  slab(b, front, c, 9.2, wide, 9.42, 0.22, pale);
  slab(b, front, c, 9.7, wide, 9.82, 0.12, pale, -0.3);
  slab(b, front, c, 3.6, wide, 3.75, 0.09, pale);
  slab(b, front, c, low, wide, 0.4, 0.06, flat(0x6d7276));
  for (let k = 0; k < 4; k++) {
    const u = c + ((wide - c) * (k + 0.5)) / 4;
    lights(front, white, pale, [[u, 4.25, 1.05, 2]], {
      panes: [2, 3],
      rim: 0.13,
    });
    slab(b, front, u - 0.55, 7.35, u + 0.55, 8.65, 0.05, pale);
    bar(b, front, u - 0.45, 7.45, u + 0.45, 8.55, 0.055, grey);
  }
  const garage = c + 1.9;
  slab(
    b,
    front,
    garage - 1.35,
    0.02,
    garage + 1.35,
    2.55,
    0.08,
    flat(0x7d8489),
  );
  for (let k = 0; k <= 9; k++) {
    const u = garage - 1.35 + k * 0.3;
    bar(b, front, u - 0.012, 0.05, u + 0.012, 2.5, 0.085, flat(0x5d6469));
  }
  const hall = c + 5.2;
  glaze(b, "round", front, hall, 0.05, 0.8, 3.1, 0.02);
  panelled(b, kit.lift(front, 0.04), hall, 0.05, 1, 2.15, flat(0x7d8489), 3);
  arched(b, "round", front, hall, 0.05, 0.8, 3.1, 0.12, cut, 0.26);
  slab(b, front, hall - 0.8, 2.2, hall + 0.8, 2.32, 0.1, pale);
  for (const t of [30, 60, 90, 120, 150]) {
    const r = (t * Math.PI) / 180;
    pipe(
      b,
      front.at(hall + Math.cos(r) * 0.16, 2.34 + Math.sin(r) * 0.16, 0.03),
      front.at(hall + Math.cos(r) * 0.74, 2.34 + Math.sin(r) * 0.74, 0.03),
      0.016,
      white,
    );
  }
  lights(front, white, pale, [[c + 7.9, 0.9, 1.05, 1.9]], {
    panes: [2, 3],
    rim: 0.13,
  });
  kit.stack(f, wide - 0.6, 6, 9.7, [0.9, 1.8, 1.6], grey, 4);
  group.add(b.tiles(townMaterial()));
  return {group, signs};
}
