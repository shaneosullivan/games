import * as THREE from "three";
import {CREEK_HEAD, LOW_ROAD} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {banner, houseKit} from "./houseKit";
import {slab, wallBetween} from "./openings";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The slip at the very top of the creek, where the Low Road turns round the
// end of it below The Spaniard: a gap in the wall, bollards across the gap, and
// stone setts down into the water. Off Street View (October 2025). The wall is
// the shore's own: see SHORE.openings. And what stands beside the road on the
// way down to it, but for the walls, which are in ROAD_WALLS.

export function buildCreekHead(streets: Streets): THREE.Group {
  const C = CREEK_HEAD;
  const b = new MeshBuilder();
  b.bare(0.25);
  const setts = new Paint(0x8b8577, LAYER.setts);
  const rubble = new Paint(0x756f63, LAYER.stone);
  const iron = new THREE.Color(0x1b1c1e);
  const [p, q] = [C.from, C.to];
  const wide = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [ux, uz] = [(q[0] - p[0]) / wide, (q[1] - p[1]) / wide];
  // Out over the water, which is to the right of the way the shore runs.
  const [ox, oz] = [-uz, ux];
  const top = streets.top(
    (p[0] + q[0]) / 2 - ox * 1.2,
    (p[1] + q[1]) / 2 - oz * 1.2,
  );
  const at = (u: number, out: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(p[0] + ux * u + ox * out, y, p[1] + uz * u + oz * out);

  const fall = (out: number): number =>
    top + 0.02 + ((C.bottom - top) * out) / C.long;
  const n = 5;
  for (let k = 0; k < n; k++) {
    const [a, c] = [(C.long * k) / n, (C.long * (k + 1)) / n];
    b.quad(
      at(0, a, fall(a)),
      at(wide, a, fall(a)),
      at(wide, c, fall(c)),
      at(0, c, fall(c)),
      UP,
      setts,
    );
    for (const [u, way] of [
      [0, -1],
      [wide, 1],
    ]) {
      b.quad(
        at(u, a, -4),
        at(u, c, -4),
        at(u, c, fall(c)),
        at(u, a, fall(a)),
        {x: ux * way, y: 0, z: uz * way},
        rubble,
      );
    }
  }
  b.quad(
    at(0, C.long, -4),
    at(wide, C.long, -4),
    at(wide, C.long, C.bottom),
    at(0, C.long, C.bottom),
    {x: ox, y: 0, z: oz},
    rubble,
  );
  // The wall stops at a square pier each side of it.
  for (const u of [-0.25, wide + 0.25]) {
    const m = at(u, -0.2, top - 0.6);
    b.box(m.x, m.y, m.z, ux, uz, 0.6, 0.62, 1.6, rubble);
  }
  for (let k = 0; k < C.bollards; k++) {
    const m = at((wide * (k + 0.5)) / C.bollards, -0.7, 0);
    const y = streets.top(m.x, m.z);
    drum(b, m.x, y - 0.1, m.z, 0.11, 0.1, 0.35, 10, iron);
    drum(b, m.x, y + 0.25, m.z, 0.07, 0.06, 0.62, 10, iron);
    drum(b, m.x, y + 0.87, m.z, 0.09, 0.03, 0.14, 10, iron);
  }
  // A notice about the harbour.
  const sign = at(wide - 0.4, 0.5, fall(0.5));
  pipe(b, sign, sign.clone().setY(sign.y + 2.2), 0.035, iron);
  b.box(
    sign.x,
    sign.y + 1.4,
    sign.z,
    ux,
    uz,
    0.5,
    0.05,
    0.75,
    new THREE.Color(0xe9ebe6),
  );
  b.box(
    sign.x - ox * 0.03,
    sign.y + 1.85,
    sign.z - oz * 0.03,
    ux,
    uz,
    0.5,
    0.02,
    0.3,
    new THREE.Color(0x1f4f86),
  );
  const group = lowRoad(streets);
  group.add(b.tiles(townMaterial()));
  return group;
}

/** The blue house's gate, Scilly's name in its garden, and the notices. */
function lowRoad(streets: Streets): THREE.Group {
  const L = LOW_ROAD;
  const lie = streets.top;
  const {b, group, picture, render, flat} = houseKit(lie, 77);
  const cream = render(0xd9d4c4);
  const gate = wallBetween(b, L.gate.from, L.gate.to, lie(...L.gate.from));
  for (const u of [0, gate.wide]) {
    gate.f.box(u, 0, -0.8, 0.5, 0.5, 2.8, cream);
    gate.f.box(u, 0, 2, 0.62, 0.62, 0.12, cream);
  }
  const blue = flat(0x4a5c69);
  for (const way of ["front", "back"] as const) {
    const face = gate.f.face(way, 0);
    slab(b, face, 0.2, 0.05, gate.wide - 0.2, 1.75, 0.04, blue);
  }

  const green = flat(0x1f6b45);
  const name = wallBetween(b, L.name.left, L.name.right, lie(...L.name.left));
  const {f, wide} = name;
  const arch = (t: number): number => 1 + 0.3 * Math.sin(Math.PI * t);
  const bars = 18;
  for (let k = 0; k <= bars; k++) {
    const t = k / bars;
    pipe(b, f.at(wide * t, 0, -0.3), f.at(wide * t, 0, arch(t)), 0.012, green);
    if (k < bars) {
      const next = (k + 1) / bars;
      pipe(
        b,
        f.at(wide * t, 0, arch(t)),
        f.at(wide * next, 0, arch(next)),
        0.025,
        green,
      );
    }
  }
  picture(
    f.face("front", -0.03),
    wide / 2,
    0.48,
    [wide * 0.7, 0.5],
    banner("#1f6b45", "#e6ead9", ["S C I L L Y"]),
  );
  const [x, z] = L.notice;
  const y = lie(x, z);
  const dark = flat(0x23262a);
  const {f: board} = wallBetween(b, [x + 0.35, z - 1.2], [x, z], y);
  for (const u of [0, 1.25]) {
    board.box(u, 0, -0.4, 0.07, 0.07, 2.2, dark);
  }
  board.box(0.62, 0, 0.9, 1.25, 0.1, 0.9, dark);
  picture(
    board.face("front", -0.06),
    0.62,
    0.97,
    [1.1, 0.75],
    banner("#eceade", "#3a5a4a", ["Welcome to Scilly", "Walk to Charles Fort"]),
  );
  group.add(b.tiles(townMaterial()));
  return group;
}
