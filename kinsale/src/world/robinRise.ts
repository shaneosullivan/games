import * as THREE from "three";
import {ROBIN_RISE} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {fit} from "./facades";
import {Face, Frame, arched, bar, casement, glaze} from "./frame";
import {along, wallAlong} from "./planting";
import {foldingChair} from "./outside";
import {pipe} from "./steps";
import {placard} from "./signs";
import {stems} from "./stems";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";
import {chimney, dish, drum} from "./trimmings";

// Robin Rise at Knocknahilan, near the Mill Wheel, off its owners' own
// photographs: a yellow house of three steep gables side by side, with a
// round-ended room on its east end; a yellow annexe behind; and the green
// sheds round the yard.
//
// The house is set out facing its yard, which is north of it: so `u` goes to
// the west and `d` to the south.

/** The vine over the pergola, and what grows about the court. */
export function robinBushes(streets: Streets): Array<Plant> {
  const R = ROBIN_RISE;
  const random = rng(1977);
  const out: Array<Plant> = [];
  const [x0, z0, x1, z1] = R.pergola.at;
  const y = streets.top((x0 + x1) / 2, (z0 + z1) / 2);
  for (let k = 0; k < R.pergola.leaves; k++) {
    out.push({
      x: x0 + random() * (x1 - x0),
      y: y + R.pergola.tall - 0.35 + random() * 0.15,
      z: z0 + random() * (z1 - z0),
      size: 0.16 + random() * 0.14,
      shape: BUSH,
    });
  }
  for (const [x, z, size] of R.bushes) {
    out.push({x, y: streets.top(x, z) - 0.1, z, size, shape: BUSH});
  }
  return out;
}

export function buildRobinRise(streets: Streets): THREE.Group {
  const R = ROBIN_RISE;
  const b = new MeshBuilder();
  b.bare(0.4);
  const lie = (x: number, z: number): number => streets.top(x, z);
  const wall = new Paint(R.wall, LAYER.render);
  const brick = new Paint(R.brick, LAYER.brick);
  const slate = new Paint(R.slate, LAYER.slate);
  const brown = new THREE.Color(R.brown);
  const white = new THREE.Color(R.white);
  const sill = new Paint(0x9b8c78, LAYER.concrete);
  const [cx, cz] = R.middle;
  const foot =
    Math.max(
      ...[
        [-7, -4],
        [7, -4],
        [-7, 4],
        [7, 4],
        [0, 0],
      ].map(([x, z]) => lie(cx + x, cz + z)),
    ) + 0.1;
  const f = new Frame(b, [cx, cz], [0, 1], foot);
  const window = (
    face: Face,
    c: number,
    y: number,
    wide: number,
    tall: number,
    lights: number,
  ): void => casement(b, face, c, y, wide, tall, lights, brown, sill);

  // ---- the three gables --------------------------------------------------------
  for (const g of R.gables) {
    f.pitched({
      ...g,
      along: "d",
      wall,
      roof: () => slate,
      over: 0.22,
      trim: white,
      deep: 2,
    });
    // Brick as high as the window sills.
    f.box(
      (g.u0 + g.u1) / 2,
      (g.d0 + g.d1) / 2,
      -2,
      g.u1 - g.u0 + 0.08,
      g.d1 - g.d0 + 0.08,
      2 + R.plinth,
      brick,
    );
  }
  const [east, middle, west] = R.gables;
  const mid = (g: {u0: number; u1: number}): number => (g.u0 + g.u1) / 2;
  const north = {
    east: f.face("front", east.d0),
    middle: f.face("front", middle.d0),
    west: f.face("front", west.d0),
  };
  const south = {
    east: f.face("back", east.d1),
    middle: f.face("back", middle.d1),
    west: f.face("back", west.d1),
  };
  window(north.east, mid(east) - 0.85, 3.55, 0.8, 1.15, 1);
  window(north.east, mid(east) + 0.85, 3.55, 0.8, 1.15, 1);
  window(north.middle, mid(middle), 3.55, 1.9, 1.1, 3);
  window(north.middle, mid(middle) - 1.4, 1.05, 0.6, 1.05, 1);
  window(north.middle, mid(middle) + 0.1, 1.05, 0.6, 1.05, 1);
  bar(
    b,
    north.middle,
    mid(middle) + 1,
    0.05,
    mid(middle) + 1.8,
    2.15,
    0.1,
    brown,
  );
  glaze(b, "square", north.middle, mid(middle) + 1.4, 1, 0.28, 1, 0.12);
  window(north.west, mid(west) + 0.4, 3.4, 0.8, 1.15, 1);
  window(north.west, mid(west) - 1.2, 1.05, 0.7, 1.05, 1);
  window(north.west, mid(west) + 1, 1.05, 0.7, 1.05, 1);
  window(south.west, mid(west), 3.5, 0.75, 1.15, 1);
  window(south.west, mid(west), 0.1, 2.2, 2.05, 3);
  window(south.east, mid(east) - 0.7, 3.5, 0.6, 1.3, 1);
  window(south.east, mid(east) + 0.7, 3.5, 0.6, 1.3, 1);
  glaze(b, "round", south.middle, mid(middle), 3.45, 0.55, 1.7, 0.03);
  arched(
    b,
    "round",
    south.middle,
    mid(middle),
    3.45,
    0.55,
    1.7,
    0.07,
    brown,
    0.09,
  );
  // Front door and the glass beside it, in the shade of the lean-to.
  window(south.middle, mid(middle), 0.1, 1.5, 2.1, 2);
  window(south.east, mid(east), 0.95, 1.4, 1.15, 2);
  const flank = f.face("right", west.u1);
  window(flank, (west.d0 + west.d1) / 2, 1.05, 1.1, 1.1, 2);

  // The bay window on the kitchen: three sides, brick below and slates above.
  const bay = R.bay;
  const bu = mid(east);
  const ring: Array<[number, number]> = [
    [bu - bay.half, east.d0],
    [bu - bay.half + bay.deep, east.d0 - bay.deep],
    [bu + bay.half - bay.deep, east.d0 - bay.deep],
    [bu + bay.half, east.d0],
  ];
  for (let k = 0; k + 1 < ring.length; k++) {
    const [u0, d0] = ring[k];
    const [u1, d1] = ring[k + 1];
    const p = f.at(u0, d0, 0);
    const q = f.at(u1, d1, 0);
    const along = q.clone().sub(p).normalize();
    const out = new THREE.Vector3(along.z, 0, -along.x);
    if (out.dot(f.front) < 0) {
      out.negate();
    }
    const len = p.distanceTo(q);
    const side: Face = {
      at: (c, y, proud) =>
        p
          .clone()
          .addScaledVector(along, c)
          .addScaledVector(out, proud)
          .setY(foot + y),
      out,
    };
    bar(b, side, 0, -2, len, bay.sill, 0, brick);
    bar(b, side, 0, bay.sill, len, bay.head + 0.1, 0, wall);
    window(
      side,
      len / 2,
      bay.sill,
      len - 0.1,
      bay.head - bay.sill,
      k === 1 ? 3 : 1,
    );
    const lip = out.clone().multiplyScalar(0.2);
    b.quad(
      f.at(u0, d0, bay.head + 0.08).add(lip),
      f.at(u1, d1, bay.head + 0.08).add(lip),
      f.at(bu + (k === 0 ? -0.45 : 0.45), east.d0, bay.top),
      f.at(bu + (k === 2 ? 0.45 : -0.45), east.d0, bay.top),
      out.clone().setY(1),
      slate,
    );
  }

  // ---- the round room ------------------------------------------------------------
  const T = R.round;
  const eave = east.eave;
  const turn = (a: number, r: number, y: number): THREE.Vector3 =>
    // From the north side, round by the east, to the south.
    f.at(T.u - Math.sin(a) * r, T.d - Math.cos(a) * r, y);
  const seat = east.u0;
  for (const s of [-1, 1]) {
    const face = s < 0 ? f.front : f.back;
    const d = T.d + s * T.r;
    b.quad(
      f.at(seat, d, -2),
      f.at(T.u, d, -2),
      f.at(T.u, d, R.plinth),
      f.at(seat, d, R.plinth),
      face,
      brick,
    );
    b.quad(
      f.at(seat, d, R.plinth),
      f.at(T.u, d, R.plinth),
      f.at(T.u, d, eave),
      f.at(seat, d, eave),
      face,
      wall,
    );
    // The slope of its roof on that side, back into the gable's.
    b.quad(
      f.at(mid(east), T.d + s * (T.r + 0.3), eave - 0.05),
      f.at(T.u, T.d + s * (T.r + 0.3), eave - 0.05),
      f.at(T.u, T.d, T.top),
      f.at(mid(east), T.d, T.top),
      face.clone().setY(1.1),
      slate,
    );
  }
  const parts = 20;
  for (let k = 0; k < parts; k++) {
    const a0 = (k / parts) * Math.PI;
    const a1 = ((k + 1) / parts) * Math.PI;
    const m = (a0 + a1) / 2;
    const out = turn(m, 1, 0).sub(turn(m, 0, 0));
    const strip = (
      y0: number,
      y1: number,
      proud: number,
      color: THREE.Color,
    ): void =>
      b.quad(
        turn(a0, T.r + proud, y0),
        turn(a1, T.r + proud, y0),
        turn(a1, T.r + proud, y1),
        turn(a0, T.r + proud, y1),
        out,
        color,
      );
    strip(-2, R.plinth, 0.02, brick);
    strip(R.plinth, eave, 0, wall);
    strip(eave - 0.12, eave + 0.05, 0.3, white);
    if (k >= T.band[0] && k < T.band[1]) {
      const pane = (k - T.band[0]) % 2;
      // Two of these curved strips to a light.
      b.pane(1, T.head - T.sill, 0.3 + (k - pane) * 0.03, () =>
        b.quad(
          turn(a0, T.r + 0.03, T.sill),
          turn(a1, T.r + 0.03, T.sill),
          turn(a1, T.r + 0.03, T.head),
          turn(a0, T.r + 0.03, T.head),
          out,
          new THREE.Color(0xffffff),
          fit(LAYER.glass, pane / 2, 1),
          fit(LAYER.glass, (pane + 1) / 2, 1),
          fit(LAYER.glass, (pane + 1) / 2, 0),
          fit(LAYER.glass, pane / 2, 0),
        ),
      );
      strip(T.sill, T.sill + 0.08, 0.06, brown);
      strip(T.head - 0.08, T.head, 0.06, brown);
      strip(T.sill - 0.13, T.sill, 0.12, sill);
      if ((k - T.band[0]) % 2 === 0) {
        pipe(
          b,
          turn(a0, T.r + 0.04, T.sill),
          turn(a0, T.r + 0.04, T.head),
          0.06,
          brown,
        );
      }
    }
  }
  pipe(
    b,
    turn((T.band[1] / parts) * Math.PI, T.r + 0.04, T.sill),
    turn((T.band[1] / parts) * Math.PI, T.r + 0.04, T.head),
    0.06,
    brown,
  );
  // Five flat slopes to a point, over the round wall.
  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI;
    const a1 = ((k + 1) / 5) * Math.PI;
    const m = (a0 + a1) / 2;
    b.tri(
      turn(a0, T.r + 0.42, eave - 0.05),
      turn(a1, T.r + 0.42, eave - 0.05),
      f.at(T.u, T.d, T.top),
      turn(m, 1, 0)
        .sub(turn(m, 0, 0))
        .setY(1.1),
      slate,
    );
  }
  for (const a of T.lower) {
    const out = turn(a, 1, 0).sub(turn(a, 0, 0));
    const side = new THREE.Vector3(-out.z, 0, out.x);
    window(
      {
        at: (c, y, p) => turn(a, T.r + p, y).addScaledVector(side, c),
        out,
      },
      0,
      0.45,
      0.75,
      1.8,
      1,
    );
  }

  // ---- the lean-to along the garden side ----------------------------------------
  const L = R.leanTo;
  b.quad(
    f.at(L.u0, middle.d1, L.high),
    f.at(L.u1, middle.d1, L.high),
    f.at(L.u1, L.d, L.low),
    f.at(L.u0, L.d, L.low),
    f.back.clone().setY(2.4),
    slate,
  );
  pipe(
    b,
    f.at(L.u0, L.d, L.low - 0.08),
    f.at(L.u1, L.d, L.low - 0.08),
    0.09,
    white,
  );
  for (let k = 0; k <= 4; k++) {
    const u = L.u0 + 0.15 + ((L.u1 - L.u0 - 0.3) * k) / 4;
    f.box(u, L.d - 0.12, -1, 0.14, 0.14, L.low + 0.9, brown);
    for (const s of [-1, 1]) {
      if (u + s * 0.6 > L.u0 && u + s * 0.6 < L.u1) {
        pipe(
          b,
          f.at(u, L.d - 0.12, L.low - 0.75),
          f.at(u + s * 0.55, L.d - 0.12, L.low - 0.15),
          0.05,
          brown,
        );
      }
    }
  }
  const [x0, z0, x1, z1] = R.pergola.at;
  for (const x of [x0, (x0 + x1) / 2, x1]) {
    for (const z of [z0, z1]) {
      b.box(
        x,
        lie(x, z) - 0.3,
        z,
        1,
        0,
        0.12,
        0.12,
        R.pergola.tall + 0.3,
        brown,
      );
    }
    const y = foot + R.pergola.tall;
    b.box(x, y - 0.1, (z0 + z1) / 2, 0, 1, z1 - z0 + 0.5, 0.07, 0.16, brown);
  }
  for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 5) {
    b.box(
      (x0 + x1) / 2,
      foot + R.pergola.tall + 0.06,
      z,
      1,
      0,
      x1 - x0 + 0.5,
      0.06,
      0.1,
      brown,
    );
  }
  // The round table, on one stout leg.
  const table = R.pergola.table;
  const tx = x0 + table.in;
  const tz = (z0 + z1) / 2;
  const ty = lie(tx, tz) + 0.05;
  const oak = new THREE.Color(table.wood);
  const leg = oak.clone().multiplyScalar(0.75);
  drum(b, tx, ty - 0.2, tz, 0.32, 0.28, 0.26, 16, leg);
  drum(b, tx, ty + 0.06, tz, 0.09, 0.07, table.high - 0.11, 12, leg);
  drum(b, tx, ty + table.high - 0.05, tz, table.r, table.r, 0.05, 28, oak);
  for (let k = 0; k < table.chairs; k++) {
    const a = (k / table.chairs) * Math.PI * 2;
    const [ox, oz] = [Math.sin(a), -Math.cos(a)];
    const x = tx + ox * table.out;
    const z = tz + oz * table.out;
    const y = lie(x, z) + (z > R.court.z0 ? 0.05 : 0);
    foldingChair(b, new THREE.Vector3(x, y, z), a, oak);
  }
  const random = rng(17);
  for (const [u, d, y] of R.chimneys) {
    const p = f.at(u, d, y);
    chimney(b, p.x, p.y, p.z, 1, 0, 0.95, 0.6, 2.9, wall, random);
  }
  dish(b, f.at(east.u0 - 0.05, east.d0 + 0.5, 4.4), f.left);
  // The white pipes down between the gables.
  for (const u of [east.u1, east.u0]) {
    pipe(
      b,
      f.at(u, east.d0 - 0.1, 0),
      f.at(u, east.d0 - 0.1, east.eave),
      0.05,
      white,
    );
  }

  // Paving blocks over the court south of the house.
  const C = R.court;
  const pavers = new Paint(C.color, LAYER.setts);
  const nx = Math.round((C.x1 - C.x0) / C.cell);
  const nz = Math.round((C.z1 - C.z0) / C.cell);
  const paved = (i: number, j: number): THREE.Vector3 => {
    const x = C.x0 + ((C.x1 - C.x0) * i) / nx;
    const z = C.z0 + ((C.z1 - C.z0) * j) / nz;
    return new THREE.Vector3(x, lie(x, z) + 0.05, z);
  };
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      b.quad(
        paved(i, j),
        paved(i + 1, j),
        paved(i + 1, j + 1),
        paved(i, j + 1),
        UP,
        pavers,
      );
    }
  }

  // ---- the annexe, and the sheds -------------------------------------------------
  const A = R.annexe;
  const a = new Frame(b, A.middle, [-1, 0], lie(...A.middle) + 0.1);
  a.pitched({
    u0: -A.long / 2,
    u1: A.long / 2,
    d0: 0,
    d1: A.deep,
    eave: 2.5,
    ridge: 4,
    along: "u",
    wall,
    roof: () => slate,
    over: 0.18,
    trim: white,
    deep: 1.5,
  });
  const annexe = a.face("front", 0);
  window(annexe, 0.6, 1, 1.05, 1.1, 1);
  casement(b, annexe, -1.4, 0.05, 1.5, 2.1, 2, brown, null);

  for (const s of R.sheds) {
    shed(b, lie, s);
  }
  // Grey blocks hold the garden up along the edge of the yard.
  const block = new Paint(R.block, LAYER.ashlar);
  for (const line of R.walls) {
    wallAlong(b, line, lie, 1.05, 0.25, block, null);
  }
  // The neighbours' fence: each panel stepped down from the one before it,
  // and none of them quite in line.
  const F = R.fence;
  const grey = new THREE.Color(F.wood);
  along(F.line, F.panel, lie, (p, q) => {
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const ux = (q.x - p.x) / len;
    const uz = (q.z - p.z) / len;
    const low = Math.min(p.y, q.y);
    const lean = (random() - 0.5) * 0.12;
    b.box(p.x, p.y - 0.4, p.z, ux, uz, 0.1, 0.1, F.tall + 0.5, grey);
    b.box(
      (p.x + q.x) / 2 - uz * lean,
      low - 0.05,
      (p.z + q.z) / 2 + ux * lean,
      ux,
      uz,
      len - 0.08,
      0.04,
      F.tall,
      new Paint(
        grey.clone().multiplyScalar(0.88 + random() * 0.2),
        LAYER.planks,
      ),
    );
  });
  const names = nameBoard(b, lie);
  const all = b.tiles(townMaterial());
  all.add(...names);
  return all;
}

/** The name of the house and a robin, to be read coming and going. */
function nameBoard(
  b: MeshBuilder,
  lie: (x: number, z: number) => number,
): ReadonlyArray<THREE.Mesh> {
  const S = ROBIN_RISE.sign;
  const [x, z] = S.at;
  const [ox, oz] = [Math.cos(S.turn), Math.sin(S.turn)];
  const y = lie(x, z);
  const posts = new THREE.Color(S.posts);
  for (const s of [-1, 1]) {
    const px = x - oz * s * (S.wide / 2 + 0.06);
    const pz = z + ox * s * (S.wide / 2 + 0.06);
    const foot = lie(px, pz) - 0.4;
    const tall = y + S.up + S.tall / 2 + 0.16 - foot;
    b.box(px, foot, pz, -oz, ox, 0.12, 0.12, tall, posts);
    b.box(px, foot + tall, pz, -oz, ox, 0.17, 0.17, 0.05, posts);
    stems.add(px, pz, 0.08);
  }
  const low = y + S.up - S.tall / 2;
  b.box(x, low, z, -oz, ox, S.wide, S.thick, S.tall, new THREE.Color(S.board));
  return [1, -1].map(s =>
    placard(
      new THREE.Vector3(
        x + ox * s * (S.thick / 2 + 0.012),
        y + S.up,
        z + oz * s * (S.thick / 2 + 0.012),
      ),
      {x: ox * s, z: oz * s},
      S.wide,
      S.tall,
      [1024, 442],
      lettered,
    ),
  );
}

function lettered(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const css = (hex: number): string => `#${hex.toString(16).padStart(6, "0")}`;
  const {board, edge} = ROBIN_RISE.sign;
  ctx.fillStyle = css(board);
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ctx.fillStyle = css(edge);
  ctx.lineWidth = 9;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = 'bold 134px Georgia, "Times New Roman", serif';
  ctx.fillText("Robin Rise", w / 2, h * 0.7, w - 150);
  // Sat on a twig over the name of it.
  const blob = (
    colour: string,
    x: number,
    y: number,
    across: number,
    down: number,
    turned = 0,
  ): void => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(w / 2 + x, 112 + y, across, down, turned, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 150, 190);
  ctx.quadraticCurveTo(w / 2, 174, w / 2 + 150, 188);
  ctx.stroke();
  ctx.lineWidth = 5;
  for (const x of [-10, 14]) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + x, 150);
    ctx.lineTo(w / 2 + x, 182);
    ctx.stroke();
  }
  blob("#7a5a3c", -62, 26, 40, 10, -0.35);
  blob("#8a6a48", 0, 8, 52, 44, -0.2);
  blob("#f1ead9", 12, 26, 34, 24, -0.1);
  blob("#e2562a", 26, -8, 34, 36);
  blob("#8a6a48", 14, -32, 28, 20, 0.2);
  blob("#6b4d32", -22, 8, 32, 20, 0.35);
  blob("#15110f", 26, -26, 6, 6);
  ctx.fillStyle = "#3a2c20";
  ctx.beginPath();
  ctx.moveTo(w / 2 + 54, 82);
  ctx.lineTo(w / 2 + 78, 92);
  ctx.lineTo(w / 2 + 54, 98);
  ctx.fill();
}

export interface Shed {
  /** The middle of the foot of its front, and the way in. */
  middle: readonly [number, number];
  back: readonly [number, number];
  wide: number;
  deep: number;
  eave: number;
  ridge: number;
  /** A gable to the yard, or a long side. */
  gable: boolean;
  wall: number;
  roof: number;
  /** Every so many metres of roof, one that lets the light in. */
  clear: number;
  /** Rolling doors, and small ones: how far along, how wide, how tall. */
  doors: ReadonlyArray<readonly [number, number, number]>;
  small: ReadonlyArray<readonly [number, number]>;
  panels?: boolean;
  /** One end patched together out of old painted tin. */
  patched?: ReadonlyArray<number>;
}

function shed(
  b: MeshBuilder,
  lie: (x: number, z: number) => number,
  s: Shed,
): void {
  const foot = lie(s.middle[0], s.middle[1]);
  const f = new Frame(b, s.middle, s.back, foot);
  const tin = new Paint(s.wall, LAYER.corrugated);
  const roof = new Paint(s.roof, LAYER.corrugated);
  const clear = new Paint(0xb3bda4, LAYER.corrugated);
  const trim = new THREE.Color(s.wall).multiplyScalar(0.8);
  f.pitched({
    u0: -s.wide / 2,
    u1: s.wide / 2,
    d0: 0,
    d1: s.deep,
    eave: s.eave,
    ridge: s.ridge,
    along: s.gable ? "d" : "u",
    wall: tin,
    roof: k => (s.clear > 0 && k % s.clear === 1 ? clear : roof),
    over: 0.12,
    trim,
    deep: 1.5,
  });
  const front = f.face("front", 0);
  const steel = new Paint(0xb4bcc1, LAYER.boards);
  const edge = new THREE.Color(0x4f8fc0);
  for (const [u, wide, tall] of s.doors) {
    bar(
      b,
      front,
      u - wide / 2 - 0.09,
      0,
      u + wide / 2 + 0.09,
      tall + 0.09,
      0.03,
      s.gable ? trim : edge,
    );
    bar(b, front, u - wide / 2, 0.02, u + wide / 2, tall, 0.05, steel);
  }
  for (const [u, tall] of s.small) {
    bar(b, front, u - 0.5, 0, u + 0.5, tall + 0.05, 0.03, trim);
    bar(
      b,
      front,
      u - 0.43,
      0.02,
      u + 0.43,
      tall,
      0.05,
      new THREE.Color(0x8fb0c6),
    );
  }
  if (s.patched) {
    const {patched} = s;
    const side = f.face("right", s.wide / 2);
    const pieces = Math.round(s.deep / 0.9);
    for (let k = 0; k < pieces; k++) {
      const d0 = (s.deep * k) / pieces;
      const d1 = (s.deep * (k + 1)) / pieces;
      bar(
        b,
        side,
        d0,
        0,
        d1,
        s.eave - 0.05,
        0.03,
        new Paint(patched[(k * 5) % patched.length], LAYER.corrugated),
      );
    }
  }
  if (s.panels) {
    // Solar panels on the slope that faces south.
    const half = s.wide / 2;
    const fall = (s.ridge - s.eave) / half;
    const dark = new THREE.Color(0x11151f);
    const cell = (d: number, from: number, long: number): void => {
      const p = (across: number, up: number): THREE.Vector3 =>
        f.at(-up, d + across, s.ridge + 0.14 - up * fall);
      b.quad(
        p(0, from),
        p(1.6, from),
        p(1.6, from + long),
        p(0, from + long),
        f.left.clone().multiplyScalar(fall).setY(1),
        dark,
      );
    };
    for (let k = 0; k < 6; k++) {
      cell(0.8 + k * 1.68, 0.6, 1.9);
      if (k % 2 === 0) {
        cell(0.8 + k * 1.68, 2.7, 3.6);
      }
    }
  }
}
