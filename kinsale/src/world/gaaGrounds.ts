import * as THREE from "three";
import {GAA} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {Frame, casement} from "./frame";
import {MapData, heightAt} from "./mapData";
import {along, railing} from "./planting";
import {pipe} from "./steps";

// Kinsale GAA's new grounds off the Dunderrow Road, as they will be when they
// are finished: they were still being laid when this was written.
//
// The planning permission (Cork County Council 22/5388) gives the boundary
// and what is to be there: four full pitches, an astroturf one, a clubhouse,
// a gym, a store, a playground, a car park, and how tall the lights are. The
// pitches are where the ground was being levelled for them. Where exactly
// each building stands along the north side, and what they look like, is a
// guess, since nobody has published the drawings.

/** Metres each coat stands above the one below: see world/school.ts. */
const COAT = 0.05;

export interface Plot {
  /** Its middle, the way its long side runs, and half its sizes. */
  at: readonly [number, number];
  run: readonly [number, number];
  half: readonly [number, number];
}

/** How far outside a plot a spot is, or how far in as a minus. */
export function outside(p: Plot, x: number, z: number): number {
  const dx = x - p.at[0];
  const dz = z - p.at[1];
  const u = Math.abs(dx * p.run[0] + dz * p.run[1]) - p.half[0];
  const v = Math.abs(dz * p.run[0] - dx * p.run[1]) - p.half[1];
  return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v);
}

const plots = (): Array<Plot> => [
  ...GAA.pitches,
  GAA.astro,
  GAA.park,
  GAA.club,
];

/** Each pitch is cut level into the hill, with a bank down to the next. */
export function levelGaa(map: MapData): void {
  levelPlots(map, plots(), GAA, heights => {
    // The clubhouse is on a level with the pitch it looks out over.
    heights[heights.length - 1] = heights[0];
    heights[heights.length - 2] = heights[0] - GAA.park.down;
  });
}

/** Cuts each plot level, at the average height of the ground in it unless
 *  `settle` has something to say about that, with a bank round it. */
export function levelPlots(
  map: MapData,
  all: ReadonlyArray<Plot>,
  about: {
    middle: readonly [number, number];
    reach: number;
    level: number;
    bank: number;
  },
  settle?: (heights: Array<number>) => void,
): void {
  const {middle, reach, level, bank} = about;
  const g = map.ground;
  const sums = all.map(() => [0, 0]);
  const near: Array<{n: number; off: Array<number>}> = [];
  for (let j = 0; j < g.height; j++) {
    for (let i = 0; i < g.width; i++) {
      const x = g.x0 + i * g.cell;
      const z = g.z0 + j * g.cell;
      if (Math.hypot(x - middle[0], z - middle[1]) > reach) {
        continue;
      }
      const n = j * g.width + i;
      const off = all.map(p => outside(p, x, z));
      off.forEach((d, k) => {
        if (d < 0) {
          sums[k][0] += g.h[n];
          sums[k][1]++;
        }
      });
      if (Math.min(...off) < level + bank) {
        near.push({n, off});
      }
    }
  }
  const heights = sums.map(([sum, count]) => sum / Math.max(1, count));
  settle?.(heights);
  for (const {n, off} of near) {
    let pull = 0;
    let sum = 0;
    off.forEach((d, k) => {
      const w = 1 - THREE.MathUtils.smoothstep(d, level, level + bank);
      // Squared, so that between two the nearer has nearly all the say.
      pull += w * w;
      sum += w * w * heights[k];
    });
    if (pull > 0) {
      const keep = Math.max(0, 1 - pull);
      g.h[n] = (sum / pull) * (1 - keep) + g.h[n] * keep;
    }
  }
}

export function buildGaaGrounds(map: MapData): THREE.Group {
  const b = new MeshBuilder();
  b.bare(0.2);
  const white = new THREE.Color(0xf2f3ee);
  const steel = new THREE.Color(0xc3c8ca);
  const lie = (x: number, z: number): number => heightAt(map.ground, x, z);

  /** A pitch to draw on: spots along it, across it and up from it. */
  const field = (p: Plot) => {
    const y = lie(...p.at);
    const at = (u: number, v: number, up: number): THREE.Vector3 =>
      new THREE.Vector3(
        p.at[0] + p.run[0] * u - p.run[1] * v,
        y + up,
        p.at[1] + p.run[1] * u + p.run[0] * v,
      );
    const line = (
      pts: ReadonlyArray<readonly [number, number]>,
      wide = 0.12,
    ): void => {
      for (let k = 0; k + 1 < pts.length; k++) {
        const [u0, v0] = pts[k];
        const [u1, v1] = pts[k + 1];
        const len = Math.hypot(u1 - u0, v1 - v0) || 1;
        const du = (-(v1 - v0) / len) * (wide / 2);
        const dv = ((u1 - u0) / len) * (wide / 2);
        b.quad(
          at(u0 - du, v0 - dv, COAT * 2.5),
          at(u1 - du, v1 - dv, COAT * 2.5),
          at(u1 + du, v1 + dv, COAT * 2.5),
          at(u0 + du, v0 + dv, COAT * 2.5),
          UP,
          white,
        );
      }
    };
    /** Mown up and down, which is why it is striped. */
    const turf = (color: number, stripes: number): void => {
      const [hu, hv] = p.half;
      decks.quad(
        at(-hu, -hv, COAT),
        at(hu, -hv, COAT),
        at(hu, hv, COAT),
        at(-hu, hv, COAT),
        "grass",
      );
      for (let k = 0; k < stripes; k++) {
        const u0 = -hu + (2 * hu * k) / stripes;
        const u1 = u0 + (2 * hu) / stripes;
        const paint = new Paint(color, LAYER.grass);
        paint.multiplyScalar(k % 2 ? 0.92 : 1.05);
        b.quad(
          at(u0, -hv, COAT),
          at(u1, -hv, COAT),
          at(u1, hv, COAT),
          at(u0, hv, COAT),
          UP,
          paint,
        );
      }
    };
    return {at, line, turf};
  };
  const rect = (
    from: number,
    to: number,
    half: number,
  ): Array<[number, number]> => [
    [from, -half],
    [to, -half],
    [to, half],
    [from, half],
  ];

  /** A light: a mast, a bar across it and its lamps, looking at a spot. */
  const light = (foot: THREE.Vector3, look: THREE.Vector3, tall: number) => {
    const dx = look.x - foot.x;
    const dz = look.z - foot.z;
    const len = Math.hypot(dx, dz) || 1;
    const x = dx / len;
    const z = dz / len;
    const top = foot.clone().setY(foot.y + tall);
    pipe(b, foot.clone().setY(foot.y - 0.4), top, 0.14, steel);
    for (const [down, count] of [
      [0, 4],
      [0.9, 4],
    ]) {
      b.box(top.x, top.y - down, top.z, -z, x, 3.4, 0.1, 0.1, steel);
      for (let k = 0; k < count; k++) {
        const o = (k - (count - 1) / 2) * 0.9;
        const cx = top.x - z * o + x * 0.2;
        const cz = top.z + x * o + z * 0.2;
        b.box(cx, top.y - down + 0.05, cz, -z, x, 0.6, 0.25, 0.42, steel);
        b.box(
          cx + x * 0.14,
          top.y - down + 0.1,
          cz + z * 0.14,
          -z,
          x,
          0.5,
          0.02,
          0.32,
          white,
        );
      }
    }
  };

  // ---- the four pitches ---------------------------------------------------
  const net = new THREE.Color(GAA.net.color);
  GAA.pitches.forEach((p, which) => {
    const {at, line, turf} = field(p);
    turf(GAA.turf, 22);
    const [hu, hv] = [p.half[0] - 2.5, p.half[1] - 2.5];
    line([
      [-hu, -hv],
      [hu, -hv],
      [hu, hv],
      [-hu, hv],
      [-hu, -hv],
    ]);
    line([
      [0, -5],
      [0, 5],
    ]);
    for (const s of [-1, 1]) {
      // The 13, the 20, the 45 and the 65.
      for (const m of [13, 20, 45, 65]) {
        if (hu - m > 1) {
          line([
            [s * (hu - m), -hv],
            [s * (hu - m), hv],
          ]);
        }
      }
      line(rect(s * hu, s * (hu - 4.5), 7));
      line(rect(s * hu, s * (hu - 13), 9.5));
      line(
        Array.from({length: 25}, (_, k) => {
          const a = Math.PI * (k / 24 - 0.5);
          return [s * (hu - 20 - Math.cos(a) * 13), Math.sin(a) * 13] as const;
        }),
      );
      // Two tall posts with a bar between, and a net behind the bottom half.
      const [half, bar, tall, deep] = [3.25, 2.5, GAA.posts, 1.5];
      for (const v of [-half, half]) {
        pipe(b, at(s * hu, v, -0.3), at(s * hu, v, tall), 0.07, white);
        pipe(b, at(s * hu, v, bar), at(s * (hu + deep), v, bar), 0.03, steel);
        pipe(
          b,
          at(s * (hu + deep), v, bar),
          at(s * (hu + deep), v, 0),
          0.03,
          steel,
        );
      }
      pipe(b, at(s * hu, -half, bar), at(s * hu, half, bar), 0.07, white);
      for (let k = 0; k <= 8; k++) {
        const up = (bar * k) / 8;
        const back = s * (hu + deep);
        pipe(b, at(back, -half, up), at(back, half, up), 0.008, white);
      }
      for (let k = 0; k <= 20; k++) {
        const v = -half + (2 * half * k) / 20;
        const back = s * (hu + deep);
        pipe(b, at(back, v, 0), at(back, v, bar), 0.008, white);
      }
      // The tall net behind it, to save going down the field for the ball.
      const N = GAA.net;
      const stop = s * (p.half[0] + N.behind);
      const bays = 4;
      for (let k = 0; k <= bays; k++) {
        const v = -N.half + (2 * N.half * k) / bays;
        pipe(b, at(stop, v, -0.4), at(stop, v, N.tall), 0.09, steel);
      }
      for (let up = 0; up <= N.tall; up += N.cord) {
        pipe(b, at(stop, -N.half, up), at(stop, N.half, up), 0.01, net);
      }
      for (let v = -N.half; v <= N.half; v += N.cord) {
        pipe(b, at(stop, v, 0), at(stop, v, N.tall), 0.01, net);
      }
    }
    if (which === GAA.lit) {
      for (const s of [-1, 1]) {
        for (const u of [-hu * 0.72, 0, hu * 0.72]) {
          light(at(u, s * (p.half[1] + 3), 0), at(u, 0, 0), GAA.lights[0]);
        }
      }
    }
  });

  // ---- the astroturf ------------------------------------------------------
  {
    const {at, line, turf} = field(GAA.astro);
    turf(GAA.astroTurf, 12);
    const [hu, hv] = [GAA.astro.half[0] - 2, GAA.astro.half[1] - 2];
    line([
      [-hu, -hv],
      [hu, -hv],
      [hu, hv],
      [-hu, hv],
      [-hu, -hv],
    ]);
    for (const u of [-hu + 13, -hu + 20, 0, hu - 20, hu - 13]) {
      line([
        [u, -hv],
        [u, hv],
      ]);
    }
    for (const s of [-1, 1]) {
      line(rect(s * hu, s * (hu - 4.5), 5));
      for (const u of [-hu * 0.6, hu * 0.6]) {
        light(
          at(u, s * (GAA.astro.half[1] + 1.5), 0),
          at(u, 0, 0),
          GAA.lights[1],
        );
      }
    }
    // Welded mesh round it, green, on posts.
    const green = new THREE.Color(GAA.fence.color);
    const [eu, ev] = GAA.astro.half;
    const corner = (u: number, v: number): readonly [number, number] => {
      const q = at(u, v, 0);
      return [q.x, q.z];
    };
    const ring = [
      corner(-eu, -ev),
      corner(eu, -ev),
      corner(eu, ev),
      corner(-eu, ev),
      corner(-eu, -ev),
    ];
    along(ring, GAA.fence.post, lie, (p, q) => {
      const up = (e: THREE.Vector3, y: number): THREE.Vector3 =>
        e.clone().setY(e.y + y);
      pipe(b, up(p, -0.3), up(p, GAA.fence.tall), 0.04, green);
      for (let y = 0.05; y <= GAA.fence.tall; y += GAA.fence.mesh) {
        pipe(b, up(p, y), up(q, y), 0.007, green);
      }
      const n = Math.round(p.distanceTo(q) / GAA.fence.mesh);
      for (let k = 1; k < n; k++) {
        const m = p.clone().lerp(q, k / n);
        pipe(b, m, up(m, GAA.fence.tall), 0.006, green);
      }
    });
  }

  // ---- the clubhouse, the gym and the store --------------------------------
  const club = field(GAA.club);
  const [rx, rz] = GAA.club.run;
  for (const h of GAA.houses) {
    const spot = club.at(h.u, h.v, 0);
    // They look south over the first pitch.
    const f = new Frame(b, [spot.x, spot.z], [rz, -rx], spot.y);
    const [w, d] = [h.wide / 2, h.deep / 2];
    const wall = new Paint(h.wall, h.metal ? LAYER.corrugated : LAYER.render);
    const roof = new Paint(h.roof, LAYER.corrugated);
    b.wall(spot.y, spot.y + h.eave, 0.4, 0.3);
    f.pitched({
      u0: -w,
      u1: w,
      d0: -d,
      d1: d,
      eave: h.eave,
      ridge: h.ridge,
      along: "u",
      wall,
      roof: () => roof,
      over: 0.6,
      trim: new THREE.Color(0x3a4044),
      deep: 1.2,
    });
    const front = f.face("front", -d);
    const frame = new THREE.Color(0x353b40);
    for (const [u, sill, wide, tall, lights] of h.windows) {
      casement(b, front, u, sill, wide, tall, lights, frame, null);
    }
    b.bare(0.2);
    if (h.terrace) {
      // A step to stand on and watch from, and a roof over it.
      const flags = new Paint(0xa7a59e, LAYER.concrete);
      f.box(0, -d - 2.4, -0.6, h.wide, 4.8, 0.75, flags);
      f.box(0, -d - 1.6, h.eave - 0.3, h.wide + 1, 3.4, 0.16, frame);
      for (let k = 0; k <= 6; k++) {
        f.box(
          -w + (h.wide * k) / 6,
          -d - 3,
          0.15,
          0.14,
          0.14,
          h.eave - 0.45,
          frame,
        );
      }
    }
  }

  // ---- the playground -----------------------------------------------------
  {
    const {u, v} = GAA.playground;
    const at = (du: number, dv: number, up: number): THREE.Vector3 =>
      club.at(u + du, v + dv, up);
    const blue = new THREE.Color(0x1f4f9c);
    const yellow = new THREE.Color(0xe8b830);
    // Swings.
    for (const s of [-1, 1]) {
      for (const side of [-1, 1]) {
        pipe(
          b,
          at(-4 + s * 2, side * 1.1 - 2, 0),
          at(-4 + s * 2, -2, 2.3),
          0.05,
          blue,
        );
      }
      for (const w of [-0.22, 0.22]) {
        pipe(b, at(-4 + s + w, -2, 2.3), at(-4 + s + w, -2, 0.5), 0.012, steel);
      }
      const seat = at(-4 + s, -2, 0.45);
      b.box(seat.x, seat.y, seat.z, rx, rz, 0.5, 0.2, 0.05, frameBlack);
    }
    pipe(b, at(-6, -2, 2.3), at(-2, -2, 2.3), 0.05, blue);
    // A tower with a slide off it.
    for (const [du, dv] of [
      [2, 0],
      [3.4, 0],
      [2, 1.4],
      [3.4, 1.4],
    ]) {
      pipe(b, at(du, dv, 0), at(du, dv, 2.6), 0.06, blue);
    }
    const deck = at(2.7, 0.7, 1.4);
    b.box(deck.x, deck.y, deck.z, rx, rz, 1.5, 1.5, 0.08, yellow);
    b.quad(
      at(2.35, 0, 1.45),
      at(3.05, 0, 1.45),
      at(3.05, -2.8, 0.25),
      at(2.35, -2.8, 0.25),
      UP,
      yellow,
    );
    const edge = [
      [-8, -6],
      [8, -6],
      [8, 6],
      [-8, 6],
      [-8, -6],
    ].map(([du, dv]) => {
      const q = at(du, dv, 0);
      return [q.x, q.z] as const;
    });
    railing(b, edge, lie, "estate", 1.1);
  }
  return b.tiles(townMaterial());
}

const frameBlack = new THREE.Color(0x24282a);
