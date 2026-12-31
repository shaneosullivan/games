import * as THREE from "three";
import {MAN_FRIDAY} from "../config";
import {Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {levelPlots} from "./gaaGrounds";
import {Draw, houseKit} from "./houseKit";
import {block, slab, wallBetween} from "./openings";
import type {MapData} from "./mapData";
import {wallAlong} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Man Friday, in the trees below the bend by The Spaniard: long low cottages
// side by side with a valley between their roofs, a dark green cabin off the
// back, and a gate with a roof of its own up at the road. All that shows from
// there is slates over a wall of ivy. Off Street View (October 2025) and the
// picture from the air; the harbour side is a guess.
//
// Measured along the side to the road from its downhill end, and back from it.

type Span = readonly [number, number];
type Spot = readonly [number, number];

/** It stands in a hollow, well under the road. */
export function levelManFriday(map: MapData): void {
  const {hollow} = MAN_FRIDAY;
  const was = map.ground.h.slice();
  levelPlots(map, [hollow], {...hollow, middle: hollow.at}, heights => {
    heights[0] -= hollow.down;
  });
  // The sides of it were measured, so only the floor is levelled.
  const {ground: g, sure} = map;
  const [[x0, z0], [ux, uz], [long, deep]] = [
    hollow.at,
    hollow.run,
    hollow.half,
  ];
  was.forEach((h, k) => {
    const x = g.x0 + (k % g.width) * g.cell - x0;
    const z = g.z0 + Math.floor(k / g.width) * g.cell - z0;
    if (
      sure?.[k] &&
      (Math.abs(x * ux + z * uz) > long || Math.abs(z * ux - x * uz) > deep)
    ) {
      g.h[k] = h;
    }
  });
}

/** The board by the gate: a palm on its island, and the name. */
const board: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#f4f3ee";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ctx.fillStyle = "#1d1f22";
  ctx.lineWidth = w * 0.02;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.56);
  ctx.quadraticCurveTo(w * 0.52, h * 0.36, w * 0.6, h * 0.22);
  for (const [x, y] of [
    [0.38, 0.24],
    [0.45, 0.12],
    [0.74, 0.12],
    [0.82, 0.26],
    [0.7, 0.36],
  ]) {
    ctx.moveTo(w * 0.6, h * 0.22);
    ctx.quadraticCurveTo(
      w * (0.6 + (x - 0.6) * 0.5),
      h * (y - 0.08),
      w * x,
      h * y,
    );
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.6, w * 0.3, h * 0.03, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.font = `${h * 0.12}px Georgia, serif`;
  ctx.fillText("MAN FRIDAY", w / 2, h * 0.8, w * 0.86);
};

export function buildManFriday(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const M = MAN_FRIDAY;
  const lie = streets.top;
  const kit = houseKit(lie, 1978);
  const {b, group, signs, low, white, black, stone} = kit;
  const {render, flat, lights, picture, roof, rooflight} = kit;
  const cream = render(M.wall);
  const frames = flat(0x2b2d30);
  const green = new Paint(M.cabin, LAYER.corrugated);
  const tin = new Paint(0x3f4a4a, LAYER.corrugated);
  const rubble = new Paint(0x7f796d, LAYER.stone);
  const ivy = new Paint(0x4c6b2f, LAYER.foliage);
  const flags = new Paint(0x918c81, LAYER.flags);
  const log = new Paint(0x7a5638, LAYER.planks);

  const middle: Spot = [
    (M.left[0] + M.right[0]) / 2,
    (M.left[1] + M.right[1]) / 2,
  ];
  const {f} = wallBetween(b, M.left, M.right, lie(...middle) + 0.12);

  // ---- the cottages -------------------------------------------------------
  for (const {u, d, eave, ridge} of M.ranges) {
    f.pitched({
      u0: u[0],
      u1: u[1],
      d0: d[0],
      d1: d[1],
      eave,
      ridge,
      along: "u",
      wall: cream,
      roof,
      over: 0.14,
      trim: stone,
      deep: -low,
    });
  }
  const front = f.face("front", 0);
  lights(front, frames, white, [
    [1.6, 0.85, 1.1, 1.15],
    [3.8, 0.85, 1.1, 1.15],
    [8, 0.85, 1.1, 1.15],
    [11.5, 0.85, 0.9, 1.1],
    [15, 0.85, 0.9, 1.1],
    [20, 0.95, 0.7, 0.9],
    [26, 0.95, 0.7, 0.9],
    [31, 0.95, 0.7, 0.9],
  ]);
  slab(b, front, M.door - 0.55, -0.3, M.door + 0.55, 2.05, 0.05, frames);
  slab(b, front, M.door - 0.45, 0, M.door + 0.45, 1.95, 0.08, log);
  lights(f.face("right", M.ranges[0].u[1]), frames, white, [
    [2.5, 1, 0.8, 0.7],
  ]);
  const [, back] = M.ranges;
  lights(f.face("back", back.d[1]), frames, white, [
    [20, 0.8, 1.5, 1.2],
    [23, 0.8, 1.5, 1.2],
  ]);
  // A room of windows out over the garden, under a flat lid.
  {
    const {u, d} = M.sunRoom;
    block(b, f, u, d, [low, 2.35], cream, null);
    f.box(
      (u[0] + u[1]) / 2,
      (d[0] + d[1]) / 2,
      2.35,
      u[1] - u[0] + 0.4,
      d[1] - d[0] + 0.3,
      0.16,
      frames,
    );
    const n = 4;
    const wide = (u[1] - u[0]) / n;
    lights(
      f.face("back", d[1]),
      frames,
      white,
      Array.from({length: n}, (_, k) => [
        u[0] + wide * (k + 0.5),
        0.6,
        wide - 0.35,
        1.5,
      ]),
      {panes: [1, 1]},
    );
  }
  // The cabin, dark green tin with white windows.
  {
    const {u, d, eave, ridge} = M.lean;
    f.pitched({
      u0: u[0],
      u1: u[1],
      d0: d[0],
      d1: d[1],
      eave,
      ridge,
      along: "d",
      wall: green,
      roof: () => tin,
      over: 0.2,
      trim: black,
      deep: -low,
    });
    const at = (t: number): number => (d[1] - d[0]) * t;
    lights(
      f.face("right", u[1]),
      white,
      white,
      [
        [d[0] + at(0.3), 0.9, 0.9, 0.95],
        [d[0] + at(0.72), 0.9, 0.9, 0.95],
      ],
      {panes: [1, 1]},
    );
    lights(f.face("back", d[1]), white, white, [
      [(u[0] + u[1]) / 2, 0.8, 1.6, 1.1],
    ]);
  }
  rooflight(f, 14, [5.1, 2.35, 2.15], 0.5);

  // ---- up at the road -----------------------------------------------------
  /** Where the pavement stops, straight out from so far along the front. */
  const edge = (u: number): Spot => {
    for (let d = 0; d > -24; d -= 0.2) {
      const p = f.at(u, d, 0);
      const road = streets.at(p.x, p.z);
      if (road && road.d < road.pave + M.verge) {
        return [p.x, p.z];
      }
    }
    const p = f.at(u, -9, 0);
    return [p.x, p.z];
  };
  const run = (from: number, to: number): Array<Spot> => {
    const n = Math.max(1, Math.round((to - from) / 2));
    return Array.from({length: n + 1}, (_, k) =>
      edge(from + ((to - from) * k) / n),
    );
  };
  const [g0, g1] = M.gate;
  for (const [from, to] of [
    [M.wallRun[0], g0],
    [g1, M.wallRun[1]],
  ] as ReadonlyArray<Span>) {
    const line = run(from, to);
    wallAlong(b, line, lie, M.wallTall, 0.42, rubble, rubble);
    wallAlong(
      b,
      line,
      (x, z) => lie(x, z) + M.wallTall - 0.25,
      0.5,
      0.75,
      ivy,
      null,
      0,
    );
  }
  // The gate: rough posts, and a roof bent like an upturned boat.
  {
    const [p, q] = [edge(g0), edge(g1)];
    const y = Math.max(lie(...p), lie(...q));
    const {f: gate, wide} = wallBetween(b, p, q, y);
    const deep = 2.6;
    for (const u of [0.15, wide - 0.15]) {
      for (const d of [0, deep]) {
        const foot = gate.at(u, d, -0.8);
        drum(b, foot.x, foot.y, foot.z, 0.15, 0.13, 2.95, 8, log);
      }
    }
    gate.pitched({
      u0: -0.35,
      u1: wide + 0.35,
      d0: -0.3,
      d1: deep + 0.3,
      eave: 2.1,
      ridge: 3,
      along: "d",
      wall: log,
      roof: () => log,
      over: 0.35,
      trim: log,
      deep: -2.1,
    });
    // Flags from there down to the door.
    const steps = 8;
    const [a, c] = [gate.at(wide / 2, deep * 0.2, 0), f.at(M.door, -0.2, 0)];
    const side = new THREE.Vector3(-(c.z - a.z), 0, c.x - a.x)
      .normalize()
      .multiplyScalar(0.75);
    const on = (t: number, s: number): THREE.Vector3 => {
      const m = a.clone().lerp(c, t);
      m.y = lie(m.x, m.z) + 0.05;
      return m.addScaledVector(side, s);
    };
    for (let k = 0; k < steps; k++) {
      const [t0, t1] = [k / steps, (k + 1) / steps];
      b.quad(on(t0, -1), on(t1, -1), on(t1, 1), on(t0, 1), UP, flags);
    }
    // The board, on an iron post just past it.
    const post = edge(g1 + 1.6);
    const top = lie(...post);
    const {f: sign} = wallBetween(b, post, edge(g1 + 2.6), top);
    pipe(b, sign.at(0, 0.3, -0.5), sign.at(0, 0.3, 3.3), 0.05, black);
    for (const [way, d] of [
      ["front", 0.22],
      ["back", 0.38],
    ] as const) {
      picture(sign.face(way, d), 0, 2, [0.9, 1.15], board);
    }
  }

  group.add(b.tiles(townMaterial()));
  return {group, signs};
}
