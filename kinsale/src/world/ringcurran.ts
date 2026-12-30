import * as THREE from "three";
import {RINGCURRAN} from "../config";
import {MeshBuilder, Paint, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Face, Frame, arched, bar} from "./frame";
import {battlements, block, sash, slab} from "./openings";
import {ringDistance} from "./ring";
import {solids} from "./solids";
import type {Streets} from "./streets";

// The old church at Ringcurran, on the way up Ardbrack road: a plain nave with
// a tower at the road end of it, and a wing of bare stone to the north with
// one great window. From Street View, June 2017, and from the air. `u` is
// south of the middle of the tower, and `d` east from its west wall.

type Lie = (x: number, z: number) => number;

const C = RINGCURRAN;
const color = (hex: number): THREE.Color => new THREE.Color(hex);

export function buildRingcurran(streets: Streets): THREE.Group {
  const b = new MeshBuilder({cell: 90});
  b.bare(0.5);
  const lie: Lie = streets.top;
  const f = new Frame(b, C.middle, C.east, C.floor);
  drawTower(b, f);
  drawNave(b, f);
  drawGateway(b, lie);
  drawGraves(b, f, lie);
  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  return group;
}

/** Keeps people out of a block of it. */
function harden(
  f: Frame,
  [u0, u1]: readonly [number, number],
  [d0, d1]: readonly [number, number],
  top: number,
): void {
  const ring = [
    f.at(u0, d0, 0),
    f.at(u1, d0, 0),
    f.at(u1, d1, 0),
    f.at(u0, d1, 0),
  ];
  solids.add(ring, f.foot + top);
}

function drawTower(b: MeshBuilder, f: Frame): void {
  const T = C.tower;
  const wall = new Paint(C.render, LAYER.render);
  const stone = new Paint(C.dressed, LAYER.concrete);
  const [h, k] = [T.half, T.half - T.step];
  const mid = T.half;
  // Two stages, the upper one a little in from the lower.
  block(b, f, [-h, h], [0, h * 2], [-C.deep, T.string], wall, stone);
  block(b, f, [-k, k], [mid - k, mid + k], [T.string, T.top], wall, stone);
  const faces: Array<Face> = [
    f.face("front", 0),
    f.face("back", h * 2),
    f.face("left", -h),
    f.face("right", h),
  ];
  const upper: Array<[Face, number]> = [
    [f.face("front", mid - k), 0],
    [f.face("back", mid + k), 0],
    [f.face("left", -k), mid],
    [f.face("right", k), mid],
  ];
  faces.forEach((face, n) => {
    const at = n < 2 ? 0 : mid;
    slab(b, face, at - h, T.string - 0.12, at + h, T.string + 0.1, 0.1, stone);
  });
  for (const [face, at] of upper) {
    slab(b, face, at - k, T.top - 0.18, at + k, T.top, 0.1, stone);
    // Slats, one over the other, in a narrow pointed opening.
    const {half, sill, tall, slats} = T.bell;
    const dark = color(C.dark);
    arched(b, "pointed", face, at, sill, half, tall, 0.02, dark);
    arched(b, "pointed", face, at, sill, half, tall, 0.07, stone, 0.14);
    const step = (tall - half) / slats;
    for (let s = 0; s < slats; s++) {
      const y = sill + step * s + 0.05;
      slab(b, face, at - half, y, at + half, y + 0.07, 0.06, color(C.slats));
    }
  }
  const wide = [-k, k] as const;
  battlements(f, wide, [mid - k, mid + k], T.top, T.teeth, wall);
  // The door is at the foot of the north side, toward the gate.
  const north = f.face("left", -h);
  const {half, tall} = T.door;
  arched(b, "pointed", north, mid, 0, half, tall, 0.03, color(C.door));
  arched(b, "pointed", north, mid, 0, half, tall, 0.1, stone, 0.18);
  for (let s = -2; s <= 2; s++) {
    const x = mid + (s * half) / 3;
    bar(b, north, x, 0, x + 0.02, tall * 0.62, 0.035, color(C.dark));
  }
  sash(b, f.face("right", h), {
    at: mid,
    sill: 1.3,
    wide: 0.8,
    tall: 2.1,
    panes: [2, 4],
    frame: color(C.lead),
    head: "pointed",
    rim: 0.16,
    stone,
    ledge: true,
  });
  harden(f, [-h, h], [0, h * 2], T.top + T.teeth.tall);
}

function drawNave(b: MeshBuilder, f: Frame): void {
  const {nave: N, wing: W, tower: T} = C;
  const render = new Paint(C.render, LAYER.render);
  const rubble = new Paint(C.rubble, LAYER.stacked);
  const stone = new Paint(C.dressed, LAYER.concrete);
  const random = rng(705062);
  const slates = new Paint(C.slate, LAYER.slate);
  const darker = new Paint(C.wingSlate, LAYER.slate);
  f.pitched({
    u0: N.u[0],
    u1: N.u[1],
    d0: T.half * 2,
    d1: N.end,
    eave: N.eave,
    ridge: N.ridge,
    along: "d",
    wall: render,
    roof: () => vary(slates, random, 0.05),
    over: 0.18,
    trim: stone,
    deep: C.deep,
  });
  // Back as far as the ridge of the nave, so the two roofs meet in a valley.
  const across = (N.u[0] + N.u[1]) / 2;
  f.pitched({
    u0: W.out,
    u1: across,
    d0: W.d[0],
    d1: W.d[1],
    eave: W.eave,
    ridge: W.ridge,
    along: "u",
    wall: rubble,
    roof: () => vary(darker, random, 0.05),
    over: 0.14,
    trim: stone,
    deep: C.deep,
  });
  const lancet = (face: Face, at: number): void =>
    sash(b, face, {
      at,
      sill: N.lancet.sill,
      wide: N.lancet.wide,
      tall: N.lancet.tall,
      panes: [3, 7],
      frame: color(C.lead),
      head: "pointed",
      rim: 0.15,
      stone,
      ledge: true,
    });
  const north = f.face("left", N.u[0]);
  N.north.forEach(at => lancet(north, at));
  const south = f.face("right", N.u[1]);
  N.south.forEach(at => lancet(south, at));
  tracery(b, f.face("left", W.out), (W.d[0] + W.d[1]) / 2, W.window, stone);
  tracery(b, f.face("back", N.end), across, N.east, stone);
  harden(f, N.u, [T.half * 2, N.end], (N.eave + N.ridge) / 2);
  harden(f, [W.out, across], W.d, (W.eave + W.ridge) / 2);
}

/** A great window of three lights, with rings of stone in the head of it. */
function tracery(
  b: MeshBuilder,
  face: Face,
  at: number,
  w: {half: number; sill: number; tall: number},
  stone: THREE.Color,
): void {
  const {half, sill, tall} = w;
  sash(b, face, {
    at,
    sill,
    wide: half * 2,
    tall,
    panes: [1, 1],
    frame: stone,
    head: "pointed",
    rim: 0.22,
    stone,
    ledge: true,
  });
  const spring = tall - half * Math.sqrt(3);
  const third = (half * 2) / 3;
  for (const s of [-0.5, 0.5]) {
    const x = at + s * third;
    slab(b, face, x - 0.05, sill, x + 0.05, sill + spring, 0.09, stone);
  }
  for (const s of [-1, 0, 1]) {
    const high = spring + (s === 0 ? 0.35 : 0);
    const x = at + s * third;
    const own = third / 2 - 0.05;
    arched(b, "pointed", face, x, sill, own, high, 0.09, stone, 0.07);
  }
  const ring = (x: number, y: number, r: number): void => {
    const n = 14;
    for (let k = 0; k < n; k++) {
      const [p, q] = [k, k + 1].map(i => (i / n) * Math.PI * 2);
      const spot = (a: number, out: number): THREE.Vector3 =>
        face.at(x + Math.cos(a) * out, y + Math.sin(a) * out, 0.09);
      b.quad(
        spot(p, r),
        spot(q, r),
        spot(q, r + 0.07),
        spot(p, r + 0.07),
        face.out,
        stone,
      );
    }
  };
  const r = third * 0.36;
  ring(at - third * 0.55, sill + spring + 0.62, r);
  ring(at + third * 0.55, sill + spring + 0.62, r);
  ring(at, sill + spring + 1.12, r * 0.9);
}

/** The way in off the road: a pointed arch through a tall gable of stone. */
function drawGateway(b: MeshBuilder, lie: Lie): void {
  const G = C.gateway;
  const [x, z] = G.at;
  const f = new Frame(b, G.at, G.into, lie(x, z));
  const stone = new Paint(C.rubble, LAYER.stacked);
  const dressed = new Paint(C.dressed, LAYER.concrete);
  const half = G.thick / 2;
  const w = G.wide / 2;
  const front = f.face("front", -half);
  const back = f.face("back", half);
  // The wall over and beside the arch, a strip at a time.
  const n = 16;
  const top = (u: number): number =>
    G.apex - (Math.abs(u) / w) * (G.apex - G.shoulder);
  const under = (u: number): number => {
    const a = Math.abs(u);
    if (a >= G.half) {
      return -0.6;
    }
    const s = G.half;
    return G.tall - s * Math.sqrt(3) + Math.sqrt(4 * s * s - (a + s) ** 2);
  };
  const edges = Array.from({length: n + 1}, (_, k) => -w + (k * G.wide) / n);
  edges.push(-G.half, G.half);
  edges.sort((p, q) => p - q);
  for (let k = 0; k + 1 < edges.length; k++) {
    const [p, q] = [edges[k], edges[k + 1]];
    if (q - p < 0.001) {
      continue;
    }
    // Which side of the edge of the arch a strip is on goes by its middle.
    const open = Math.abs(p + q) / 2 < G.half;
    const [low, high] = open ? [under(p), under(q)] : [-0.6, -0.6];
    const lows = [low, high].map(y => (open && y < 0 ? G.spring : y));
    for (const [face, d] of [
      [front, -half],
      [back, half],
    ] as const) {
      b.quad(
        f.at(p, d, lows[0]),
        f.at(q, d, lows[1]),
        f.at(q, d, top(q)),
        f.at(p, d, top(p)),
        face.out,
        stone,
      );
    }
    b.quad(
      f.at(p, -half - 0.05, top(p) + 0.05),
      f.at(q, -half - 0.05, top(q) + 0.05),
      f.at(q, half + 0.05, top(q) + 0.05),
      f.at(p, half + 0.05, top(p) + 0.05),
      {x: 0, y: 1, z: 0},
      dressed,
    );
    if (open) {
      b.quad(
        f.at(p, -half, lows[0]),
        f.at(q, -half, lows[1]),
        f.at(q, half, lows[1]),
        f.at(p, half, lows[0]),
        {x: 0, y: -1, z: 0},
        stone,
      );
    }
  }
  for (const s of [-1, 1] as const) {
    const [outer, inner] = [s * w, s * G.half];
    bar(
      b,
      f.face(s < 0 ? "left" : "right", outer),
      -half,
      -0.6,
      half,
      G.shoulder,
      0,
      stone,
    );
    bar(
      b,
      f.face(s < 0 ? "right" : "left", inner),
      -half,
      -0.6,
      half,
      G.spring,
      0,
      stone,
    );
    // A leaning buttress to each side, out toward the road.
    const u = s * (w - 0.25);
    const [low, high] = [-half - G.buttress, G.shoulder * 0.9];
    for (const [side, way] of [
      [u - 0.25, "left"],
      [u + 0.25, "right"],
    ] as const) {
      b.tri(
        f.at(side, -half, -0.4),
        f.at(side, low, -0.4),
        f.at(side, -half, high),
        f[way],
        stone,
      );
    }
    b.quad(
      f.at(u - 0.25, low, -0.4),
      f.at(u + 0.25, low, -0.4),
      f.at(u + 0.25, -half, high),
      f.at(u - 0.25, -half, high),
      f.front.clone().setY(0.4).normalize(),
      stone,
    );
    const ring = [
      f.at(outer, low, 0),
      f.at(inner, low, 0),
      f.at(inner, half, 0),
      f.at(outer, half, 0),
    ];
    solids.add(ring, f.foot + G.shoulder);
    // Half of an iron gate, folded back against the side of the arch.
    const leaf = f.face(s < 0 ? "right" : "left", inner - s * 0.06);
    for (let k = 0; k <= 7; k++) {
      const d = half + k * 0.13;
      slab(b, leaf, d - 0.01, 0.1, d + 0.01, 1.7, 0.02, color(C.iron), -0.01);
    }
    for (const y of [0.15, 0.95, 1.6]) {
      slab(b, leaf, half, y, half + 0.92, y + 0.04, 0.03, color(C.iron), -0.02);
    }
  }
}

/** Old headstones in rows, all looking east, with the paths kept clear. */
function drawGraves(b: MeshBuilder, church: Frame, lie: Lie): void {
  const G = C.graves;
  const random = rng(1828);
  for (const plot of G.plots) {
    const ring = plot.flat();
    for (let x = G.over.u[0]; x < G.over.u[1]; x += G.apart) {
      for (let y = G.over.d[0]; y < G.over.d[1]; y += G.rows) {
        const at = church.at(x + random() * 0.6, y + random() * 0.8, 0);
        if (random() > G.taken || ringDistance(ring, at.x, at.z) > 0) {
          continue;
        }
        const foot = lie(at.x, at.z);
        const turn = (random() - 0.5) * 0.12;
        const [ex, ez] = [C.east[0] + turn, C.east[1] - turn];
        const f = new Frame(b, [at.x, at.z], [ex, ez], foot);
        const tint = G.colors[Math.floor(random() * G.colors.length)];
        const stone = vary(new Paint(tint, LAYER.concrete), random, 0.12);
        const half = 0.28 + random() * 0.12;
        const tall = 0.75 + random() * 0.6;
        const kind = random();
        if (kind < 0.24) {
          // A cross on a step.
          f.box(0, 0, -0.2, 0.7, 0.5, 0.45, stone);
          f.box(0, 0, 0.25, 0.17, 0.15, tall, stone);
          f.box(0, 0, 0.25 + tall * 0.62, 0.62, 0.15, 0.17, stone);
        } else {
          const head = kind < 0.6 ? "round" : "pointed";
          for (const way of ["front", "back"] as const) {
            const face = f.face(way, way === "front" ? -0.06 : 0.06);
            arched(b, head, face, 0, 0, half, tall, 0, stone);
          }
          // The edge of it, seen from the side.
          arched(
            b,
            head,
            f.face("back", -0.06),
            0,
            0,
            half - 0.03,
            tall - 0.04,
            0.12,
            stone,
            0.03,
          );
          f.box(0, 0, -0.25, half * 2 + 0.2, 0.3, 0.36, stone);
        }
        if (random() < G.kerbed) {
          for (const s of [-1, 1]) {
            f.box(s * 0.5, 1.05, -0.2, 0.12, 2, 0.34, stone);
          }
          f.box(0, 2.05, -0.2, 1.12, 0.12, 0.34, stone);
        }
      }
    }
  }
}
