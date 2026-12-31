import * as THREE from "three";
import {MULTOSE_SCHOOL} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial, townPaint} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {block, slab, wallBetween} from "./openings";
import {along, railing} from "./planting";
import {placard} from "./signs";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";
import {Lie, Spot, pane, solidWall} from "./yardWalls";

// St Multose's National School, on Barrack Hill: one floor under flat roofs,
// white over brown brick, with a new room at the front that is nearly all
// glass and has a roof tilted up to the light. A brick wall along the road,
// hedge on one half of it and pales on the other. Off Street View, October
// 2025, and the view from the air.
//
// `u` runs along the front from its left end, seen from the road, and `d` back
// into it.

const DEEP = 1.5;

export function buildMultoseSchool(streets: Streets): THREE.Group {
  const M = MULTOSE_SCHOOL;
  const lie: Lie = (x, z) => streets.top(x, z);
  const b = new MeshBuilder({cell: 90});
  b.bare(0.4);
  const group = new THREE.Group();
  const C = M.colors;
  const brick = new Paint(C.brick, LAYER.brick);
  const white = new Paint(C.white, LAYER.render);
  const cream = new Paint(C.cream, LAYER.render);
  const felt = new Paint(C.felt, LAYER.felt);
  const dark = new Paint(0x2f3235, LAYER.boards);
  const frame = new THREE.Color(0xf0f1ef);
  const cap = new Paint(0x9b968a, LAYER.concrete);

  const {left, right} = M.front;
  const foot = Math.max(lie(...left), lie(...right)) + 0.08;
  const {f, wide} = wallBetween(b, left, right, foot);

  // ---- the old school: brick, a band of windows, and a deep white edge --------
  for (const {u, d, tall} of M.blocks) {
    block(b, f, u, d, [-DEEP, 0.9], brick, null);
    block(b, f, u, d, [0.9, tall], white, felt);
    block(
      b,
      f,
      [u[0] - 0.2, u[1] + 0.2],
      [d[0] - 0.2, d[1] + 0.2],
      [tall - 0.55, tall + 0.05],
      white,
      felt,
    );
  }
  const face = f.face("front", 0);
  for (let u = M.glassFrom; u + 1.6 < wide - 0.6; u += 1.75) {
    pane(b, face, u, u + 1.6, 0.95, 2.35, 2, frame);
  }
  const [last] = M.blocks;
  const side = f.face("right", last.u[1]);
  for (let d = last.d[0] + 1; d + 2 < last.d[1]; d += 2.7) {
    pane(b, side, d, d + 2, 0.95, 2.35, 2, frame);
  }
  const west = f.face("left", M.blocks[1].u[0]);
  for (let d = M.blocks[1].d[0] + 1; d + 2 < M.blocks[1].d[1]; d += 3) {
    pane(b, west, d, d + 2, 0.95, 2.35, 2, frame);
  }

  // ---- the new room -----------------------------------------------------------
  {
    const {u, d, low, high} = M.room;
    const [u0, u1] = u;
    const [d0, d1] = d;
    block(b, f, u, d, [-DEEP, low], cream, null);
    const front = f.face("front", d0);
    slab(b, front, u0, -DEEP, u1, 0.75, 0.05, dark);
    pane(b, front, u0 + 0.15, u1 - 0.15, 0.8, low - 0.05, 5, frame);
    pane(b, f.face("right", u1), d0 + 0.1, d0 + 3.4, 0.8, low - 0.05, 2, frame);
    pane(b, front, u0 + 0.15, u1 - 0.15, low + 0.05, high - 0.35, 5, frame);
    // A roof higher at the front than at the back, a long way out all round.
    const over = 1.5;
    const top = (q: number): number =>
      high + ((low + 0.1 - high) * (q - d0)) / (d1 - d0);
    const [a, c] = [d0 - over, d1 + 0.3];
    const [l, r] = [u0 - 0.7, u1 + 0.9];
    const thick = 0.24;
    const up = {x: 0, y: 1, z: 0};
    const at = (x: number, q: number, y: number): THREE.Vector3 =>
      f.at(x, q, top(q) + y);
    b.quad(
      at(l, a, thick),
      at(r, a, thick),
      at(r, c, thick),
      at(l, c, thick),
      up,
      felt,
    );
    b.quad(
      at(l, a, 0),
      at(r, a, 0),
      at(r, c, 0),
      at(l, c, 0),
      {x: 0, y: -1, z: 0},
      white,
    );
    for (const [p, q, n] of [
      [[l, a], [r, a], f.front],
      [[l, c], [r, c], f.back],
      [[l, a], [l, c], f.left],
      [[r, a], [r, c], f.right],
    ] as const) {
      b.quad(
        ...[at(...p, 0), at(...q, 0), at(...q, thick), at(...p, thick)],
        ...([n, white] as const),
      );
    }
    for (const s of [u0, u1]) {
      const wall = f.face(s === u0 ? "left" : "right", s);
      b.tri(
        wall.at(d0, low, 0),
        wall.at(d1, low, 0),
        wall.at(d0, high, 0),
        wall.out,
        cream,
      );
    }
    for (const x of [u0 + 0.3, u1 - 0.3, r - 0.3]) {
      pipe(
        b,
        f.at(x, a + 0.3, -1),
        f.at(x, a + 0.3, top(a + 0.3)),
        0.07,
        white,
      );
    }
  }
  // The room by itself on the grass, under dark slates.
  {
    const {u, d} = M.hut;
    const slate = new Paint(0x4a4d51, LAYER.slate);
    f.pitched({
      ...{u0: u[0], u1: u[1], d0: d[0], d1: d[1], eave: 2.5, ridge: 3.9},
      ...{along: "d", wall: cream, over: 0.2, trim: frame, deep: DEEP},
      roof: () => slate,
    });
    const hut = f.face("front", d[0]);
    const m = (u[0] + u[1]) / 2;
    pane(b, hut, m - 1.1, m + 1.1, 0.95, 2.1, 2, frame, cap);
  }

  // ---- along the road ------------------------------------------------------------
  const leaf = new Paint(C.hedge, LAYER.foliage);
  for (const {line, tall, on} of M.walls) {
    solidWall(b, line, lie, tall, 0.3, brick, cap, 1.2);
    const up: Lie = (x, z) => lie(x, z) + tall;
    if (on === "hedge") {
      solidWall(b, line, up, 1.15, 0.85, leaf, null, 0.25);
    } else if (on === "pales") {
      pales(b, line, up);
    }
  }
  for (const [x, z] of M.piers) {
    const y = lie(x, z);
    b.box(x, y - 0.5, z, 0.95, 0.31, 0.5, 0.5, 1.95, brick);
    b.box(x, y + 1.45, z, 0.95, 0.31, 0.62, 0.62, 0.12, cap);
  }
  railing(b, M.gate, lie, "pipe", 1.1);
  for (const [x, z] of M.poles) {
    const y = lie(x, z);
    drum(b, x, y - 0.3, z, 0.06, 0.04, 6.5, 8, frame);
    stems.add(x, z, 0.1, y + 6.2);
  }
  group.add(...board(b, lie));

  // ---- the court: only lines on the yard -------------------------------------------
  const paint = new MeshBuilder({castShadow: false});
  paint.bare(0.8);
  const line = new THREE.Color(0xe2e2dc);
  const [o, p, q] = M.court;
  const on = (s: number, t: number): Spot => [
    o[0] + (p[0] - o[0]) * s + (q[0] - o[0]) * t,
    o[1] + (p[1] - o[1]) * s + (q[1] - o[1]) * t,
  ];
  for (const [a, c, s, t] of [
    [0, 0, 1, 0],
    [1, 0, 1, 1],
    [1, 1, 0, 1],
    [0, 1, 0, 0],
    [0, 0.13, 1, 0.13],
    [0, 0.87, 1, 0.87],
    [0.23, 0.13, 0.23, 0.87],
    [0.77, 0.13, 0.77, 0.87],
    [0.23, 0.5, 0.77, 0.5],
  ]) {
    stripe(paint, [on(a, c), on(s, t)], lie, line);
  }
  group.add(b.tiles(townMaterial()), paint.tiles(townPaint()));
  return group;
}

/** Flat wooden pales on two rails, with gaps as wide as the pales. */
function pales(b: MeshBuilder, line: ReadonlyArray<Spot>, lie: Lie): void {
  const wood = new Paint(0xa39a86, LAYER.planks);
  along(line, 1.8, lie, (p, q) => {
    const long = Math.sqrt((q.x - p.x) ** 2 + (q.z - p.z) ** 2) || 1;
    const [dx, dz] = [(q.x - p.x) / long, (q.z - p.z) / long];
    for (const y of [0.25, 0.75]) {
      pipe(b, p.clone().setY(p.y + y), q.clone().setY(q.y + y), 0.035, wood);
    }
    const n = Math.max(1, Math.round(long / 0.2));
    for (let k = 0; k < n; k++) {
      const m = p.clone().lerp(q, (k + 0.5) / n);
      b.box(m.x, m.y + 0.06, m.z, dx, dz, 0.1, 0.05, 0.95, wood);
    }
  });
}

function stripe(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  lie: Lie,
  color: THREE.Color,
): void {
  along(line, 2, lie, (p, q) => {
    const long = Math.sqrt((q.x - p.x) ** 2 + (q.z - p.z) ** 2) || 1;
    const n = [-(q.z - p.z) / long, (q.x - p.x) / long];
    const at = (e: THREE.Vector3, s: number): THREE.Vector3 => {
      const [x, z] = [e.x + n[0] * s * 0.04, e.z + n[1] * s * 0.04];
      return new THREE.Vector3(x, lie(x, z) + 0.03, z);
    };
    b.quad(at(p, -1), at(q, -1), at(q, 1), at(p, 1), UP, color);
  });
}

/** The board behind the pales, and the blue one for the hall on the wall. */
function board(b: MeshBuilder, lie: Lie): Array<THREE.Mesh> {
  const {sign, hall} = MULTOSE_SCHOOL;
  const y = lie(...sign.at);
  const steel = new THREE.Color(0xa7adb0);
  const [w, h, up] = [3.4, 1.9, 1.35];
  const [ox, oz] = sign.out;
  for (const s of [-1, 1]) {
    const foot = new THREE.Vector3(
      sign.at[0] + oz * s * 1.3 - ox * 0.06,
      y - 0.3,
      sign.at[1] - ox * s * 1.3 - oz * 0.06,
    );
    pipe(b, foot, foot.clone().setY(y + up + h * 0.8), 0.045, steel);
  }
  const big = placard(
    new THREE.Vector3(sign.at[0], y + up + h / 2, sign.at[1]),
    {x: ox, z: oz},
    ...[w, h, [1024, 572] as const],
    (c, x, z) => {
      // Curved along the top, and nothing drawn over the curve.
      c.beginPath();
      c.moveTo(0, z);
      c.lineTo(0, z * 0.14);
      c.quadraticCurveTo(x / 2, -z * 0.12, x, z * 0.14);
      c.lineTo(x, z);
      c.closePath();
      c.clip();
      c.fillStyle = "#f2f4f4";
      c.fillRect(0, 0, x, z);
      c.fillStyle = "#1e86c8";
      c.fillRect(0, z * 0.7, x, z * 0.24);
      c.fillStyle = "#93c13d";
      c.fillRect(0, z * 0.94, x, z * 0.06);
      // A tree, with leaves of every colour.
      c.fillStyle = "#1e86c8";
      c.fillRect(x * 0.135, z * 0.36, x * 0.02, z * 0.26);
      ["#93c13d", "#f0a32f", "#1e86c8", "#2ba58f"].forEach((color, k) => {
        c.fillStyle = color;
        for (let i = 0; i < 5; i++) {
          const a = ((i * 4 + k) / 20) * Math.PI * 2;
          const r = (0.05 + 0.03 * (i % 2)) * x;
          c.beginPath();
          c.arc(
            ...[x * 0.145 + Math.cos(a) * r, z * 0.3 + Math.sin(a) * r],
            ...[x * 0.014, 0, Math.PI * 2],
          );
          c.fill();
        }
      });
      c.textAlign = "center";
      c.fillStyle = "#1e78ba";
      c.font = `italic 700 ${z * 0.2}px Georgia, serif`;
      c.fillText("St. Multose", x * 0.6, z * 0.4, x * 0.66);
      c.fillStyle = "#e08a2a";
      c.font = `600 ${z * 0.085}px Arial, sans-serif`;
      c.fillText("NATIONAL SCHOOL", x * 0.6, z * 0.54, x * 0.6);
    },
    {roughness: 0.5, transparent: true, alphaTest: 0.4},
  );
  const [hx, hz] = hall.at;
  const small = placard(
    new THREE.Vector3(hx, lie(hx, hz) + 0.62, hz),
    {x: hall.out[0], z: hall.out[1]},
    ...[0.8, 0.62, [320, 248] as const],
    (c, x, z) => {
      c.fillStyle = "#1d4fae";
      c.fillRect(0, 0, x, z);
      c.fillStyle = "#f4f6f8";
      c.textAlign = "center";
      c.font = `700 ${z * 0.22}px Arial, sans-serif`;
      ["ST. MULTOSE", "COMMUNITY", "HALL"].forEach((word, k) =>
        c.fillText(word, x / 2, z * (0.32 + k * 0.27), x * 0.9),
      );
    },
  );
  return [big, small];
}
