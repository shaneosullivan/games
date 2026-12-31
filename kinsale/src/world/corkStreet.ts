import * as THREE from "three";
import {CORK_STREET, GARDEN} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {heightAt, type MapData} from "./mapData";
import {slab, wallBetween} from "./openings";
import {clipped, railing, wallAlong} from "./planting";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The top of Cork Street, where Friary Lane goes off it and Barrack Street
// starts. The gardens there are a storey over the road, behind an old rubble
// wall with ivy hanging off the top of it; and across the lane the blue house
// and the green one share a little roof over their two front doors. How wide
// the street is is in STREETS.kerbs, and the gardens on the other side are in
// frontGardens.ts. Off Street View, October 2025.

type Spot = readonly [number, number];

export function buildCorkStreet(map: MapData, streets: Streets): THREE.Group {
  const C = CORK_STREET;
  const b = new MeshBuilder({cell: 80});
  b.bare(0.5);
  const random = rng(1601);
  const top = (x: number, z: number): number => streets.top(x, z);

  highGarden(b, map, streets);

  // ---- the two front doors ------------------------------------------------
  {
    const {left, middle, right} = C.doors;
    const foot = Math.max(top(...middle), top(...right)) + 0.12;
    const {f} = wallBetween(b, left, right, foot);
    const face = f.face("front", 0);
    const u = Math.hypot(middle[0] - left[0], middle[1] - left[1]);
    const grey = new Paint(0x9d998f, LAYER.concrete);
    const white = new THREE.Color(0xf1efe8);
    const {wide, deep} = C.doors;
    // What they stand on, and a step down at the end that is lower.
    f.box(u, -deep / 2, -1.6, wide, deep, 1.6, grey);
    for (const k of [1, 2]) {
      const low = u + wide / 2 + 0.3 * k - 0.15;
      f.box(low, -deep / 2, -1.6 - 0.17 * k, 0.3, deep, 1.6, grey);
    }
    // The rail along it: his half blue, and theirs red.
    for (const [a, c, color] of [
      [u - wide / 2, u, 0x24467e],
      [u, u + wide / 2, 0xc23a34],
    ] as const) {
      const iron = new THREE.Color(color);
      const at = (x: number, y: number): THREE.Vector3 =>
        f.at(x, -deep + 0.06, y);
      const n = Math.round((c - a) / 0.13);
      for (let k = 0; k <= n; k++) {
        const x = a + ((c - a) * k) / n;
        pipe(b, at(x, 0), at(x, 0.95), k % n ? 0.009 : 0.02, iron);
      }
      pipe(b, at(a, 0.95), at(c, 0.95), 0.02, iron);
      pipe(b, at(a, 0.12), at(c, 0.12), 0.012, iron);
    }
    // The roof over the two of them, its gable to the street.
    const slates = new Paint(0x494c50, LAYER.slate);
    const [half, out, y, rise] = C.doors.hood;
    for (const s of [-1, 1]) {
      const n = f
        .at(s, 0, 0.8)
        .sub(f.at(0, 0, 0))
        .normalize();
      b.quad(
        f.at(u + s * half, -out, y),
        f.at(u + s * half, 0, y),
        f.at(u, 0, y + rise),
        f.at(u, -out, y + rise),
        n,
        slates,
      );
      b.quad(
        f.at(u + s * half, -out - 0.02, y - 0.14),
        f.at(u, -out - 0.02, y + rise - 0.14),
        f.at(u, -out - 0.02, y + rise + 0.05),
        f.at(u + s * half, -out - 0.02, y + 0.05),
        face.out,
        white,
      );
      const post = u + s * (half - 0.14);
      slab(b, face, post - 0.09, 0, post + 0.09, y, 0.12, white);
      pipe(
        b,
        f.at(post, -0.1, y - 0.75),
        f.at(post, -out + 0.1, y - 0.06),
        0.04,
        new THREE.Color(0x3a2b24),
      );
    }
    slab(b, face, u - 0.09, 0, u + 0.09, y + rise * 0.8, 0.12, white);
  }

  // ---- the bins, put out along the walls ----------------------------------
  for (const [x, z, turn, color] of C.bins) {
    wheelieBin(b, x, top(x, z), z, turn, new THREE.Color(color));
  }

  // ---- poles for the wires, which go from each to the next ------------------
  const wood = new Paint(0x7c6a55, LAYER.bark);
  const steel = new THREE.Color(0x9a9d9e);
  const cable = new THREE.Color(0x1a1b1d);
  let last: THREE.Vector3 | null = null;
  for (const {at, lamp, drops} of C.poles) {
    const [x, z] = at;
    const y = top(x, z);
    drum(b, x, y - 0.3, z, 0.15, 0.1, C.poleTall + 0.3, 9, wood);
    stems.add(x, z, 0.17);
    const head = new THREE.Vector3(x, y + C.poleTall - 0.35, z);
    b.box(x, head.y - 1.1, z, 1, 0, 0.3, 0.26, 0.4, steel);
    if (lamp) {
      const arm = new THREE.Vector3(x + lamp[0], head.y - 0.5, z + lamp[1]);
      pipe(b, new THREE.Vector3(x, arm.y - 0.25, z), arm, 0.03, steel);
      const [ux, uz] = lamp.map(v => v / Math.hypot(...lamp));
      b.box(arm.x, arm.y - 0.08, arm.z, ux, uz, 0.55, 0.22, 0.12, steel);
    }
    if (last) {
      sagging(b, last, head, C.sag, cable);
      sagging(
        b,
        last.clone().setY(last.y - 0.3),
        head.clone().setY(head.y - 0.3),
        C.sag * 1.2,
        cable,
      );
    }
    for (const [hx, hz, up] of drops) {
      sagging(
        b,
        head,
        new THREE.Vector3(hx, top(hx, hz) + up, hz),
        0.25,
        cable,
      );
    }
    last = head;
  }

  // Pots of flowers along the front of the yellow house.
  for (const [x, z] of C.pots) {
    const y = top(x, z);
    drum(b, x, y, z, 0.17, 0.23, 0.36, 10, new THREE.Color(0xa8593a));
    clipped(b, x, y + 0.3, z, 0.22, 0x55783a, false);
    for (let k = 0; k < 14; k++) {
      const a = random() * Math.PI * 2;
      const r = random() * 0.24;
      drum(
        b,
        x + Math.cos(a) * r,
        y + 0.5 + random() * 0.18,
        z + Math.sin(a) * r,
        0.045,
        0.02,
        0.05,
        6,
        new THREE.Color([0xd8324a, 0xf08a2a, 0xe8689a, 0xf2efe6][k % 4]),
      );
    }
  }
  return b.tiles(townMaterial());
}

/** The gardens over the corner. Everything is worked out along Barrack Street
 *  from the corner, `t`, and in from it, `w`. */
function highGarden(b: MeshBuilder, map: MapData, streets: Streets): void {
  const G = CORK_STREET.garden;
  const [cx, cz] = G.corner;
  const [ax, az] = G.along;
  const [dx, dz] = G.back;
  const spot = (t: number, w: number): Spot => [
    cx + ax * t + dx * w,
    cz + az * t + dz * w,
  ];
  /** The road goes up as it goes along, and the top of the wall with it. */
  const path = (t: number): number => streets.top(...spot(t, -0.5));
  const lawn = (t: number, w: number): number => {
    const [x, z] = spot(t, w);
    return Math.max(path(t) + G.lawn, heightAt(map.ground, x, z) + 0.06);
  };
  const stone = new Paint(0x8d8371, LAYER.stacked);
  const cope = new Paint(0x9a9384, LAYER.stone);
  const ivy = new Paint(0x4f7030, LAYER.foliage);
  const lie = (x: number, z: number): number => {
    const t = Math.max(0, (x - cx) * ax + (z - cz) * az);
    return path(t);
  };
  const front = (from: number, to: number): Array<Spot> => {
    const n = Math.max(1, Math.round((to - from) / 2));
    return Array.from({length: n + 1}, (_, k) =>
      spot(from + ((to - from) * k) / n, 0),
    );
  };
  const side: Array<Spot> = [0, 2, 4, 6, G.deep].map(w => spot(0, w));
  const {tall, thick, hedge} = G;
  // Up the lane; then along the street as far as the gate, and on from it.
  wallAlong(b, side, lie, tall, thick, stone, cope, 1.4);
  wallAlong(b, front(0, G.gate[0]), lie, tall, thick, stone, cope, 1.4);
  wallAlong(b, front(G.gate[1], G.long), lie, tall - 0.3, thick, stone, cope);
  // The ivy has grown right over the top, and hangs down on both sides.
  const over = (x: number, z: number): number => lie(x, z) + tall - 0.35;
  wallAlong(b, side, over, hedge, thick + 0.55, ivy, null, 0);
  wallAlong(b, front(0, G.gate[0] - 0.4), over, hedge, 1, ivy, null, 0);
  for (let k = 0; k < G.tufts; k++) {
    const s = (k / G.tufts) * (G.gate[0] + G.deep);
    const [x, z] = s < G.deep ? spot(0, G.deep - s) : spot(s - G.deep, 0);
    const wave = 0.34 + 0.16 * Math.sin(k * 2.7) * Math.cos(k * 1.3);
    clipped(b, x, over(x, z) + hedge - 0.35, z, wave + 0.2, 0x55772f, false);
  }
  railing(
    b,
    front(G.gate[1] + 0.2, G.long),
    (x, z) => lie(x, z) + tall - 0.3,
    "iron",
    0.9,
  );
  // The brick piers of the gate, and the steps up from it.
  const brick = new Paint(0x9a5a44, LAYER.brick);
  for (const t of G.gate) {
    const [x, z] = spot(t, 0);
    b.box(x, lie(x, z) - 0.5, z, ax, az, 0.5, 0.6, tall + 0.75, brick);
    b.box(x, lie(x, z) + tall + 0.25, z, ax, az, 0.62, 0.72, 0.1, cope);
  }
  const grey = new Paint(0x9d998f, LAYER.concrete);
  const mid = (G.gate[0] + G.gate[1]) / 2;
  const wide = G.gate[1] - G.gate[0] - 0.4;
  for (let k = 0; k < G.steps; k++) {
    const [x, z] = spot(mid, 0.1 + k * 0.28);
    const y = path(mid) + (G.lawn * (k + 1)) / G.steps;
    b.box(x, y - 1.5, z, ax, az, wide, 0.3, 1.5, grey);
    const at = (t: number, w: number): THREE.Vector3 => {
      const [px, pz] = spot(mid + t, 0.1 + k * 0.28 + w);
      return new THREE.Vector3(px, y, pz);
    };
    const h = wide / 2;
    decks.quad(at(-h, -0.15), at(h, -0.15), at(h, 0.15), at(-h, 0.15));
  }
  // And the grass, at the height of the top of it.
  const {color, layer} = GARDEN.paving.lawn;
  const grass = new Paint(color, layer);
  const at = (t: number, w: number): THREE.Vector3 => {
    const [x, z] = spot(t, w);
    return new THREE.Vector3(x, lawn(t, w), z);
  };
  const first = 0.15;
  const stairs = G.steps * 0.28;
  for (let t = first; t < G.long - 0.01; t += 0.5) {
    const t1 = Math.min(G.long, t + 0.5);
    const gated = t1 > mid - wide / 2 && t < mid + wide / 2;
    for (let w = gated ? stairs : first; w < G.deep - 0.01; w += 0.5) {
      const w1 = Math.min(G.deep, w + 0.5);
      const ring = [at(t, w), at(t1, w), at(t1, w1), at(t, w1)] as const;
      b.quad(...ring, UP, grass);
      decks.quad(...ring);
    }
  }
}

/** One with wheels, its lid shut and its handle to the wall. */
function wheelieBin(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  turn: number,
  color: THREE.Color,
): void {
  const [ux, uz] = [Math.cos(turn), Math.sin(turn)];
  const lid = color.clone().multiplyScalar(0.85);
  const black = new THREE.Color(0x1b1c1e);
  b.box(x, y + 0.08, z, ux, uz, 0.5, 0.56, 0.85, color);
  b.box(x, y + 0.93, z, ux, uz, 0.58, 0.66, 0.07, lid);
  b.box(x, y + 1, z, ux, uz, 0.46, 0.5, 0.04, lid);
  for (const s of [-0.24, 0.24]) {
    const px = x + ux * s + uz * 0.24;
    const pz = z + uz * s - ux * 0.24;
    b.box(px, y, pz, ux, uz, 0.06, 0.2, 0.2, black);
  }
  stems.add(x, z, 0.32, y + 1);
}

/** A wire between two places, hanging a little in the middle. */
function sagging(
  b: MeshBuilder,
  p: THREE.Vector3,
  q: THREE.Vector3,
  sag: number,
  color: THREE.Color,
): void {
  const n = 8;
  const at = (k: number): THREE.Vector3 => {
    const t = k / n;
    const v = p.clone().lerp(q, t);
    v.y -= sag * 4 * t * (1 - t);
    return v;
  };
  for (let k = 0; k < n; k++) {
    pipe(b, at(k), at(k + 1), 0.014, color);
  }
}
