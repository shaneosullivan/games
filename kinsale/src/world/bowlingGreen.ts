import * as THREE from "three";
import {BOWLING_GREEN} from "../config";
import {MeshBuilder, Paint, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {Grid, MapData} from "./mapData";
import {bench, bunch} from "./outside";
import {spiky, wallAlong} from "./planting";
import {ringDistance} from "./ring";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";
import {drum} from "./trimmings";

// The Bowling Green, in front of the Municipal Hall: a level lawn on a shelf
// in the side of Compass Hill, with one straight path down it, beds of
// flowers, long seats, and a row of pollarded limes along the wall over the
// town. From photographs, and from the air.

/** Outside and inside of each bed, in turn. */
const SCHEMES = [
  [
    [0xf4d32a, 0xf0c21c],
    [0x5b2a78, 0x7a3a98],
  ],
  [
    [0xc4161f, 0xd8262c],
    [0xf28a1c, 0xf5a02a],
  ],
  [
    [0xf2f0ea, 0xf4d32a],
    [0xe0368a, 0xc4161f],
  ],
] as const;

const RING = BOWLING_GREEN.ring.flat();
const PARK = BOWLING_GREEN.carPark.flat();

/** Whether a spot is on the lawn, or within `margin` of it. */
export function inGreen(x: number, z: number, margin = 0): boolean {
  return ringDistance(RING, x, z) <= margin;
}

/**
 * Makes it level. The survey has it leaning with the hill, four metres down
 * from one side to the other, for want of knowing about the wall that holds
 * it up. The roads' own heights are brought with it, or the car park at the
 * end of it would be buried.
 */
export function levelGreen(map: MapData, roads: Grid): void {
  const {floor, shelf, ramp, town, bank} = BOWLING_GREEN;
  const {buildings} = map;
  const near: Array<Array<number>> = [];
  for (let i = 0; i < buildings.count; i++) {
    const at = buildings.starts[i] * 2;
    const c = Array.from(
      buildings.coords.subarray(at, at + buildings.counts[i] * 2),
    );
    if (inGreen(c[0], c[1], 60)) {
      near.push(c);
    }
  }
  for (const g of [map.ground, roads]) {
    for (let j = 0; j < g.height; j++) {
      for (let i = 0; i < g.width; i++) {
        const x = g.x0 + i * g.cell;
        const z = g.z0 + j * g.cell;
        if (Math.abs(x - RING[0]) > 120 || Math.abs(z - RING[1]) > 120) {
          continue;
        }
        const n = j * g.width + i;
        const lawn = ringDistance(RING, x, z);
        const d = Math.min(lawn, ringDistance(PARK, x, z) + shelf - 1);
        const built = near.some(c => ringDistance(c, x, z) < 1.5);
        if (lawn === 0 || (d <= shelf && !built)) {
          g.h[n] = floor;
        } else if (g.h[n] <= town) {
          // Under the houses too, where nobody sees it, or it would be uneven
          // beside them.
          g.h[n] = Math.max(g.h[n], floor - Math.max(0, d - shelf) * bank);
        } else if (g.h[n] > town && !built) {
          // Banked up to it from below.
          g.h[n] = Math.max(g.h[n], floor - (d - shelf) * ramp);
        }
      }
    }
  }
}

/** The heads of the limes, their skirts of ivy, and the shrubs on the bank
 *  up to the Mall. Drawn with the trees. */
export function greenBushes(streets: Streets): Array<Plant> {
  const random = rng(1700);
  const out: Array<Plant> = [];
  for (const [x, z] of limes()) {
    const y = streets.top(x, z);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + random();
      out.push({
        x: x + Math.cos(a) * 0.6,
        y: y + BOWLING_GREEN.limes.trunk - 0.5 + random() * 0.7,
        z: z + Math.sin(a) * 0.6,
        size: 0.36 + random() * 0.14,
        shape: BUSH,
      });
    }
    out.push({x, y: y - 0.15, z, size: 0.42, shape: BUSH});
  }
  for (const {from, to, rows} of BOWLING_GREEN.shrubs) {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const u = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    for (let s = 0; s <= long; s += 1.7) {
      for (let r = 0; r < rows; r++) {
        const off = r * 1.9 + (random() - 0.5);
        const x = from[0] + u[0] * (s + random()) + u[1] * off;
        const z = from[1] + u[1] * (s + random()) - u[0] * off;
        const road = streets.at(x, z);
        if (road && road.d < 1.2) {
          continue;
        }
        const size = 0.75 + random() * 0.6;
        out.push({x, y: streets.top(x, z) - 0.2, z, size, shape: BUSH});
      }
    }
  }
  return out;
}

function limes(): Array<[number, number]> {
  const {from, to, count} = BOWLING_GREEN.limes;
  return Array.from({length: count}, (_, k) => {
    const t = k / (count - 1);
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  });
}

export function buildBowlingGreen(streets: Streets): THREE.Group {
  const G = BOWLING_GREEN;
  const lie = streets.top;
  const b = new MeshBuilder();
  b.bare(0.3);
  const random = rng(1703);
  const group = new THREE.Group();
  const bark = new Paint(0x6b5b48, LAYER.bark);
  const stone = new Paint(0x837f76, LAYER.stacked);
  const cope = new Paint(0xa39f94, LAYER.concrete);
  const soil = new THREE.Color(0x3d2c20);

  for (const line of G.walls) {
    // Level along the top, whatever the ground at its back does.
    wallAlong(b, line, () => G.floor, 1.05, 0.45, stone, cope);
    for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k];
      const [bx, bz] = line[k + 1];
      const long = Math.hypot(bx - ax, bz - az);
      b.box(
        (ax + bx) / 2,
        G.floor - G.deep,
        (az + bz) / 2,
        (bx - ax) / long,
        (bz - az) / long,
        long,
        0.6,
        G.deep,
        stone,
      );
    }
  }

  // Limes, cut back every winter to a few knuckles at the top of the trunk.
  for (const [x, z] of limes()) {
    const y = lie(x, z);
    const tall = G.limes.trunk;
    drum(b, x, y - 0.3, z, 0.24, 0.17, tall + 0.3, 9, bark);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + random();
      pipe(
        b,
        new THREE.Vector3(x, y + tall - 0.4, z),
        new THREE.Vector3(
          x + Math.cos(a) * 0.65,
          y + tall + 0.5,
          z + Math.sin(a) * 0.65,
        ),
        0.07,
        bark,
      );
    }
  }

  // Beds cut in the grass: a low mound of soil, no two quite the same shape,
  // and clumps of different flowers all through it.
  [...G.beds, ...G.show].forEach(([x, z, long, wide], which) => {
    const turn = Math.atan2(G.path[1], G.path[0]);
    const y = lie(x, z);
    const wobble = Array.from({length: 18}, () => 0.88 + random() * 0.2);
    const on = (a: number, r: number): [number, number] => {
      const u = Math.cos(a) * long * 0.5 * r;
      const v = Math.sin(a) * wide * 0.5 * r;
      return [
        x + u * Math.cos(turn) - v * Math.sin(turn),
        z + u * Math.sin(turn) + v * Math.cos(turn),
      ];
    };
    const edge = wobble.map((r, k): [number, number] =>
      on((k / wobble.length) * Math.PI * 2, r),
    );
    const mound = (p: readonly [number, number], up: number): THREE.Vector3 =>
      new THREE.Vector3(p[0], lie(p[0], p[1]) + up, p[1]);
    const flat = {x: 0, y: 1, z: 0};
    edge.forEach((p, k) => {
      const q = edge[(k + 1) % edge.length];
      const mid = (e: readonly [number, number]): [number, number] => [
        x + (e[0] - x) * 0.7,
        z + (e[1] - z) * 0.7,
      ];
      b.quad(
        mound(p, -0.02),
        mound(q, -0.02),
        mound(mid(q), 0.14),
        mound(mid(p), 0.14),
        flat,
        soil,
      );
      b.tri(
        mound(mid(p), 0.14),
        mound(mid(q), 0.14),
        new THREE.Vector3(x, y + 0.2, z),
        flat,
        soil,
      );
    });
    // Bedded out in rings, as a parks man does it: a low edging, a band of
    // one colour, a taller one inside, and red spikes in the middle.
    const [outer, inner] = SCHEMES[which % SCHEMES.length];
    for (const [r, s, colours] of [
      [0.84, 0.2, outer],
      [0.6, 0.24, inner],
      [0.34, 0.28, inner],
    ] as const) {
      const round = Math.PI * (long + wide) * 0.5 * r;
      const n = Math.max(5, Math.round(round / (s * 1.5)));
      for (let k = 0; k < n; k++) {
        const [px, pz] = on(((k + random() * 0.4) / n) * Math.PI * 2, r);
        const up = lie(px, pz) + 0.1 + s * 0.6 + (1 - r) * 0.2;
        bunch(b, {x: px, y: up, z: pz}, [s, s * 0.8, s], random, 0.8, colours);
      }
    }
    if (which % 2 === 0) {
      spiky(b, x, y + 0.25, z, 0.95, false, 0x8a3038, random);
    }
  });

  // The path is tarmac, where the map's others are gravel.
  const tarmac = new Paint(0x6e6e6e, LAYER.tarmac);
  const [from, to] = G.walk;
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  b.box(
    (from[0] + to[0]) / 2,
    G.floor - 0.2,
    (from[1] + to[1]) / 2,
    (to[0] - from[0]) / len,
    (to[1] - from[1]) / len,
    len,
    2.1,
    0.2 + G.walkLift,
    tarmac,
  );

  // The pool, in a ring of stone on an apron of setts, with its one jet.
  const [px, pz] = G.pool.at;
  const {radius, apron} = G.pool;
  const setts = new Paint(0x9a958a, LAYER.setts);
  const water = new THREE.Color(0x3f5f6a);
  drum(b, px, G.floor - 0.2, pz, apron, apron, 0.28, 40, setts, setts);
  drum(b, px, G.floor, pz, radius + 0.35, radius + 0.35, 0.3, 32, cope, cope);
  drum(b, px, G.floor, pz, radius, radius, 0.31, 32, water, water);
  const spray = new THREE.Color(0xe8f1f4);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    let last = new THREE.Vector3(px, G.floor + 0.3, pz);
    for (let t = 1; t <= 5; t++) {
      const r = 0.09 * t;
      const next = new THREE.Vector3(
        px + Math.cos(a) * r,
        G.floor + 0.3 + 0.85 * (1 - ((t - 2.2) / 2.8) ** 2),
        pz + Math.sin(a) * r,
      );
      pipe(b, last, next, 0.004, spray);
      last = next;
    }
  }

  // Long seats beside the path, each on its slab, looking across it.
  const [dx, dz] = G.path;
  for (const [x, z, way] of G.seats) {
    const y = lie(x, z);
    // A seat faces its own front; `way` is which side of the path it is on.
    const turn = Math.atan2(dz, dx) + (way > 0 ? Math.PI : 0);
    b.box(x, y - 0.3, z, dx, dz, G.seatLong + 0.7, 1.3, 0.34, cope);
    bench(
      b,
      new THREE.Vector3(x, y + 0.04, z),
      turn,
      new THREE.Color(0xa8232b),
      G.seatLong,
    );
  }
  group.add(b.tiles(townMaterial()));
  return group;
}
