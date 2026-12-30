import * as THREE from "three";
import {RUINED} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER, TILE, tiled} from "./facades";
import {solids} from "./solids";
import type {Streets} from "./streets";

// Ringrone Castle, up the hill from the stables, and the old church beyond it:
// what is left of them. The castle was a tower house of four floors, and one
// corner of it still stands to nearly its full height, with the stumps of two
// stone vaults sticking out of it.
//
// Neither is made of walls. Each is a heap of small blocks, every one of them
// there or not there, which is what gives a broken wall its thickness, its
// steps and its holes; and then whatever shows of them is worn down and
// knocked about, so that nothing is left square.

/** What is known of one, in metres along its length, across it, and up from
 *  its floor. */
export type Ruined = (typeof RUINED.all)[number];

const {smoothstep, lerp, clamp} = THREE.MathUtils;

/** A number from 0 to 1 that is always the same for the same three. */
function scrap(i: number, j: number, k: number, seed: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
  h ^= Math.imul(k, 2147483647) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The same, but changing smoothly from one place to the next. */
function drift(x: number, y: number, z: number, seed: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - i, y - j, z - k].map(t => t * t * (3 - 2 * t));
  const at = (a: number, b: number): number =>
    lerp(scrap(i, j + a, k + b, seed), scrap(i + 1, j + a, k + b, seed), u);
  return lerp(lerp(at(0, 0), at(1, 0), v), lerp(at(0, 1), at(1, 1), v), w);
}

/** How high a wall is so far along, between the places where that is given. */
function heightOf(
  line: ReadonlyArray<readonly [number, number]>,
  at: number,
): number {
  let k = 1;
  while (k < line.length - 1 && line[k][0] < at) {
    k++;
  }
  const [a, low] = line[k - 1];
  const [b, high] = line[k];
  return lerp(low, high, clamp((at - a) / (b - a), 0, 1));
}

const AROUND = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

class Heap {
  private readonly many: readonly [number, number, number];
  private readonly low: number;
  private readonly there: Uint8Array;
  private readonly length: number;
  private readonly width: number;

  constructor(
    private readonly r: Ruined,
    private readonly lie: (x: number, z: number) => number,
  ) {
    const {block, course} = RUINED;
    [this.length, this.width] = r.size;
    const across = Math.round(this.length / block);
    const deep = Math.round(this.width / block);
    let ground = Infinity;
    let high = 0;
    for (const u of [0, this.length]) {
      for (const v of [0, this.width]) {
        const p = this.out(u, v, 0);
        ground = Math.min(ground, lie(p.x, p.z) - r.floor);
      }
    }
    for (const line of r.tops) {
      high = Math.max(high, ...line.map(([, h]) => h));
    }
    this.low = Math.floor((ground - 1) / course);
    this.many = [across, deep, Math.ceil(high / course) + 2 - this.low];
    this.there = this.pile();
  }

  /** Where that is in the town. */
  out(u: number, v: number, y: number): THREE.Vector3 {
    const {
      middle: [x, z],
      along: [ax, az],
      floor,
    } = this.r;
    const p = u - this.length / 2;
    const q = v - this.width / 2;
    return new THREE.Vector3(
      x + ax * p - az * q,
      floor + y,
      z + az * p + ax * q,
    );
  }

  private key(i: number, j: number, k: number): number {
    const [a, b] = this.many;
    return (k * b + j) * a + i;
  }

  private has(i: number, j: number, k: number): boolean {
    const [a, b, c] = this.many;
    return (
      i >= 0 &&
      j >= 0 &&
      k >= 0 &&
      i < a &&
      j < b &&
      k < c &&
      this.there[this.key(i, j, k)] === 1
    );
  }

  /** How far in from the outside of each wall a spot is, and how far along
   *  it: the two long ones are the first and third. */
  private walls(u: number, v: number): Array<[number, number]> {
    return [
      [v, u],
      [this.length - u, v],
      [this.width - v, u],
      [u, v],
    ];
  }

  private stood(
    u: number,
    v: number,
    y: number,
    i: number,
    j: number,
  ): boolean {
    const {thick, tops, holes, vaults, seed} = this.r;
    const walls = this.walls(u, v);
    let top = -Infinity;
    walls.forEach(([deep, at], n) => {
      if (deep < thick) {
        // The middle of a wall is only rubble, and washes out first.
        const core = Math.abs(deep / thick - 0.5) < 0.26 ? 0.35 : 0;
        top = Math.max(top, heightOf(tops[n], at) - core);
      }
    });
    if (top > -Infinity) {
      const torn = drift(u * 0.55, v * 0.55, 0, seed) - 0.5;
      top +=
        torn * Math.min(2.4, thick * 1.4) + (scrap(i, j, 0, seed) - 0.5) * 0.9;
      if (y > top) {
        return false;
      }
      // The facing has come off in places, a stone or a patch at a time, and
      // left what was behind it.
      // A thin wall has nothing behind it, and would only be full of holes.
      const {block} = RUINED;
      const skin =
        thick > block * 3 &&
        walls.some(
          ([deep]) => deep < block || (deep > thick - block && deep < thick),
        );
      if (skin) {
        const lost = drift(u * 0.7, v * 0.7, y * 0.75, seed + 13);
        if (lost + 0.3 * scrap(i, j, Math.round(y * 9), seed) > RUINED.lost) {
          return false;
        }
      }
      for (const h of holes) {
        const [deep, at] = walls[h.side];
        if (deep >= thick || y < h.from) {
          continue;
        }
        // A narrow slit outside, and wide within to stand in.
        const splay = (h.splay ?? 0) * (deep / thick);
        const half = h.wide / 2 + splay;
        const head = h.to - Math.max(0, Math.abs(at - h.at) - half * 0.4) * 0.8;
        if (Math.abs(at - h.at) < half && y < head) {
          return false;
        }
      }
      return true;
    }
    for (const {from, spring, crown, floor} of vaults) {
      // Broken off along a crooked line.
      const edge =
        from +
        (drift(y * 1.1, v * 0.8, spring, seed) - 0.5) * 3.4 +
        (scrap(j, Math.round(y * 9), 5, seed) - 0.5) * 0.8;
      const half = this.width / 2 - thick;
      const across = (v - this.width / 2) / half;
      const under = spring + (crown - spring) * Math.sqrt(1 - across * across);
      // It hangs on longest where it is thickest, along the walls.
      const clings = 1.5 * smoothstep(Math.abs(across), 0.35, 1);
      if (u > edge - clings && y > under && y < floor) {
        return true;
      }
    }
    return false;
  }

  private pile(): Uint8Array {
    const {block, course} = RUINED;
    const [a, b, c] = this.many;
    const is = new Uint8Array(a * b * c);
    for (let k = 0; k < c; k++) {
      for (let j = 0; j < b; j++) {
        for (let i = 0; i < a; i++) {
          const [u, v] = [(i + 0.5) * block, (j + 0.5) * block];
          const y = (k + this.low + 0.5) * course;
          is[this.key(i, j, k)] = this.stood(u, v, y, i, j) ? 1 : 0;
        }
      }
    }
    // Nothing hangs in the air: only what is joined to the ground is kept.
    const next: Array<[number, number, number]> = [];
    for (let j = 0; j < b; j++) {
      for (let i = 0; i < a; i++) {
        next.push([i, j, 0]);
      }
    }
    while (next.length > 0) {
      const [i, j, k] = next.pop()!;
      if (i < 0 || j < 0 || k < 0 || i >= a || j >= b || k >= c) {
        continue;
      }
      const n = this.key(i, j, k);
      if (is[n] === 1) {
        is[n] = 2;
        for (const [x, y, z] of AROUND) {
          next.push([i + x, j + y, k + z]);
        }
      }
    }
    return is.map(n => (n === 2 ? 1 : 0));
  }

  /** Every side of a block with nothing against it. */
  draw(b: MeshBuilder): void {
    const {block, course, stone, moss, ivy, worn} = RUINED;
    const {seed} = this.r;
    const [a, n, c] = this.many;
    const corners = new Map<number, THREE.Vector3>();
    const beside = new Map<number, THREE.Vector4>();
    const sides: Array<{at: Array<number>; way: (typeof AROUND)[number]}> = [];
    const id = (i: number, j: number, k: number): number => {
      const key = (k * (n + 1) + j) * (a + 1) + i;
      if (!corners.has(key)) {
        corners.set(
          key,
          new THREE.Vector3(i * block, j * block, (k + this.low) * course),
        );
        beside.set(key, new THREE.Vector4());
      }
      return key;
    };
    for (let k = 0; k < c; k++) {
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < a; i++) {
          if (!this.has(i, j, k)) {
            continue;
          }
          const p = this.out((i + 0.5) * block, (j + 0.5) * block, 0);
          const up = this.r.floor + (k + this.low + 1) * course;
          if (up < this.lie(p.x, p.z) - 0.5) {
            continue;
          }
          for (const way of AROUND) {
            const [x, y, z] = way;
            if (this.has(i + x, j + y, k + z)) {
              continue;
            }
            const s = (x + y + z + 1) / 2;
            const at = [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ].map(([p, q]) =>
              x !== 0
                ? id(i + s, j + p, k + q)
                : y !== 0
                  ? id(i + p, j + s, k + q)
                  : id(i + p, j + q, k + s),
            );
            sides.push({at, way});
          }
        }
      }
    }
    // Worn: each corner is drawn toward the ones it is joined to, which leaves
    // a flat wall flat and takes the edge off everything else.
    for (const {at} of sides) {
      at.forEach((key, m) => {
        const next = corners.get(at[(m + 1) % 4])!;
        const was = corners.get(at[(m + 3) % 4])!;
        const sum = beside.get(key)!;
        sum.x += next.x + was.x;
        sum.y += next.y + was.y;
        sum.z += next.z + was.z;
        sum.w += 2;
      });
    }
    const green = (p: THREE.Vector3): number =>
      smoothstep(
        drift(p.x * 0.35, p.y * 0.35, p.z * 0.22, seed + 9),
        0.6,
        0.68,
      );
    const leafy = new Set<number>();
    const placed = new Map<number, THREE.Vector3>();
    for (const [key, p] of corners) {
      const sum = beside.get(key)!;
      const q = p
        .clone()
        .lerp(new THREE.Vector3(sum.x, sum.y, sum.z).divideScalar(sum.w), worn);
      const leaf = green(p);
      if (leaf > 0.5) {
        leafy.add(key);
      }
      // Knocked about; and a wall leans and bulges, with age.
      const loose = 0.13 + 0.16 * leaf;
      const lean = drift(p.x * 0.3, p.y * 0.3, p.z * 0.3, seed + 3) - 0.5;
      q.x += (scrap(key, 1, 0, seed) - 0.5) * loose + lean * 0.35;
      q.y += (scrap(key, 2, 0, seed) - 0.5) * loose + lean * 0.35;
      q.z += (scrap(key, 3, 0, seed) - 0.5) * 0.12;
      placed.set(key, q);
    }
    const grey = new Paint(stone, LAYER.stacked);
    const leaves = new Paint(ivy, LAYER.foliage);
    const turf = new Paint(moss, LAYER.grass);
    const [e, f] = [new THREE.Vector3(), new THREE.Vector3()];
    sides.forEach(({at, way}, m) => {
      const own = at.map(key => placed.get(key)!);
      const spots = own.map(p => this.out(p.x, p.y, p.z));
      const flat = this.out(way[0], way[1], way[2]).sub(this.out(0, 0, 0));
      e.subVectors(spots[2], spots[0]);
      f.subVectors(spots[3], spots[1]);
      const normal = e.cross(f).normalize();
      if (normal.dot(flat) < 0) {
        normal.negate();
      }
      normal.lerp(flat, 0.35).normalize();
      const on = own[0];
      const random = (): number => scrap(m, 7, 0, seed);
      const damp = drift(on.x * 0.8, on.y * 0.8, on.z * 0.25, seed + 5);
      let colour = vary(grey, random, 0.1);
      // Streaked by the rain, and darker inside and toward the foot.
      colour.multiplyScalar(0.78 + 0.42 * damp);
      if (way[2] < 0) {
        colour.multiplyScalar(0.72);
      }
      if (at.filter(key => leafy.has(key)).length > scrap(m, 9, 0, seed) * 4) {
        colour = vary(leaves, random, 0.22);
      } else if (way[2] > 0 && scrap(m, 8, 0, seed) < 0.7) {
        colour = vary(turf, random, 0.16);
      }
      const {layer} = colour as Paint;
      const tile = TILE[layer] ?? 3;
      const uv = own.map(p => {
        const s = way[0] !== 0 ? p.y : p.x;
        const t = way[2] !== 0 ? p.y : 24 - p.z;
        return tiled(layer, s / tile, t / tile);
      });
      b.quad(
        spots[0],
        spots[1],
        spots[2],
        spots[3],
        normal,
        colour,
        uv[0],
        uv[1],
        uv[2],
        uv[3],
      );
    });
  }

  /** What is not to be walked through, a short length of wall at a time; and
   *  the floors that are left, to stand on. */
  harden(): void {
    const {block, course} = RUINED;
    const {thick, vaults} = this.r;
    const T = Math.round(thick / block);
    const [a, b, c] = this.many;
    const step = 2;
    const add = (i0: number, i1: number, j0: number, j1: number): void => {
      const tops: Array<number> = [];
      const gaps: Array<number> = [];
      for (let i = i0; i < i1; i++) {
        for (let j = j0; j < j1; j++) {
          let k = c - 1;
          while (k >= 0 && !this.has(i, j, k)) {
            k--;
          }
          tops.push(k + 1);
          // Down through the wall to a way in, if there is one.
          let hole = k;
          while (hole >= 0 && this.has(i, j, hole)) {
            hole--;
          }
          gaps.push(hole + 1);
        }
      }
      const mean = tops.reduce((s, t) => s + t, 0) / tops.length;
      const ring = [
        [i0, j0],
        [i1, j0],
        [i1, j1],
        [i0, j1],
      ].map(([i, j]) => this.out(i * block, j * block, 0));
      const high = (k: number): number =>
        this.r.floor + (k + this.low) * course;
      const ground = Math.max(...ring.map(p => this.lie(p.x, p.z)));
      const top = high(mean);
      if (top < ground + 0.15) {
        return;
      }
      // Only a doorway is gone through: a window has a wall under it.
      const open = gaps.filter(g => g > 0).length > gaps.length / 2;
      const head = high(Math.max(...gaps));
      const door = this.r.holes.some(h => {
        const p = this.walls(((i0 + i1) / 2) * block, ((j0 + j1) / 2) * block)[
          h.side
        ];
        return (
          h.door && p[0] < thick && Math.abs(p[1] - h.at) < h.wide / 2 + 0.2
        );
      });
      solids.add(ring, top, open && door ? top - head : Infinity);
    };
    for (let i = 0; i < a; i += step) {
      add(i, Math.min(a, i + step), 0, T);
      add(i, Math.min(a, i + step), b - T, b);
    }
    for (let j = T; j < b - T; j += step) {
      add(0, T, j, Math.min(b - T, j + step));
      add(a - T, a, j, Math.min(b - T, j + step));
    }
    for (const {from, crown, floor} of vaults) {
      const [u0, u1] = [from + 0.3, this.length - thick];
      const [v0, v1] = [thick, this.width - thick];
      solids.add(
        [
          this.out(u0, v0, 0),
          this.out(u1, v0, 0),
          this.out(u1, v1, 0),
          this.out(u0, v1, 0),
        ],
        this.r.floor + floor,
        floor - crown,
      );
    }
  }

  /** What has come down, lying about in the grass where it fell. */
  scatter(b: MeshBuilder): void {
    const {stone, moss} = RUINED;
    const {seed, fallen, thick, tops} = this.r;
    const random = rng(seed * 7919);
    const grey = new Paint(stone, LAYER.stacked);
    const turf = new Paint(moss, LAYER.grass);
    const lump = (
      u: number,
      v: number,
      [long, wide, tall]: readonly [number, number, number],
    ): void => {
      const p = this.out(u, v, 0);
      const ground = this.lie(p.x, p.z);
      const spin = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          (random() - 0.5) * 0.7,
          random() * Math.PI * 2,
          (random() - 0.5) * 0.7,
        ),
      );
      const at = [-1, 1].flatMap(y =>
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([x, z]) => {
          const rough = (): number => 0.72 + random() * 0.4;
          return new THREE.Vector3(
            (x * long * rough()) / 2,
            (y * tall * rough()) / 2,
            (z * wide * rough()) / 2,
          )
            .applyQuaternion(spin)
            .add(new THREE.Vector3(p.x, ground + tall * 0.22, p.z));
        }),
      );
      const heart = at
        .reduce((s, q) => s.add(q), new THREE.Vector3())
        .divideScalar(8);
      for (const [i, j, k, l] of [
        [4, 5, 6, 7],
        [0, 1, 5, 4],
        [1, 2, 6, 5],
        [2, 3, 7, 6],
        [3, 0, 4, 7],
      ]) {
        const n = new THREE.Vector3()
          .subVectors(at[k], at[i])
          .cross(new THREE.Vector3().subVectors(at[l], at[j]))
          .normalize();
        const middle = at[i].clone().add(at[k]).multiplyScalar(0.5);
        if (n.dot(middle.sub(heart)) < 0) {
          n.negate();
        }
        const mossy = n.dot(UP as THREE.Vector3) > 0.7 && random() < 0.45;
        const colour = vary(mossy ? turf : grey, random, 0.14);
        b.quad(at[i], at[j], at[k], at[l], n, colour);
      }
      if (tall > 0.7) {
        const r = Math.min(long, wide) * 0.42;
        const ring = [0, 1, 2, 3, 4, 5].map(k => ({
          x: p.x + Math.cos((k / 6) * Math.PI * 2) * r,
          z: p.z + Math.sin((k / 6) * Math.PI * 2) * r,
        }));
        solids.add(ring, ground + tall * 0.62);
      }
    };
    for (const [u, v, long, wide, tall] of fallen.lumps) {
      lump(u, v, [long, wide, tall]);
    }
    for (let k = 0; k < fallen.stones; k++) {
      const side = Math.floor(random() * 4);
      const [far, deep] =
        side % 2 === 0 ? [this.length, this.width] : [this.width, this.length];
      const at = random() * far;
      // The more of a wall is gone the more of it is on the ground.
      const tallest = Math.max(...tops.flatMap(t => t.map(([, h]) => h)));
      const gone = 1 - heightOf(tops[side], at) / tallest;
      if (random() > 0.25 + gone) {
        continue;
      }
      const inside = random() < 0.4;
      const out = inside
        ? thick + random() ** 1.5 * (deep / 2 - thick)
        : -0.2 - random() ** 2 * fallen.reach;
      const [u, v] = (
        [
          [at, out],
          [this.length - out, at],
          [at, this.width - out],
          [out, at],
        ] as const
      )[side];
      const big = 0.22 + random() ** 3 * 0.75;
      lump(u, v, [
        big * (1 + random() * 0.8),
        big * (0.8 + random() * 0.4),
        big * (0.6 + random() * 0.4),
      ]);
    }
  }
}

export function buildRuined(streets: Streets): THREE.Object3D {
  // Solid of themselves, so not to be hopped over like a garden wall.
  const b = new MeshBuilder({low: false, roofs: false});
  b.bare(0.35);
  for (const r of RUINED.all) {
    const heap = new Heap(r, streets.top);
    heap.draw(b);
    heap.scatter(b);
    heap.harden();
  }
  return b.tiles(townMaterial());
}

/** What stands on the map where one of them is, and is not to be built like a
 *  house. */
export const isRuined = (name: string | null): boolean =>
  RUINED.all.some(r => r.name === name);
