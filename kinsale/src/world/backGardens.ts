import * as THREE from "three";
import {BACK_GARDENS} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {TILE, tiled} from "./facades";
import {BUILDING_KINDS, MapData} from "./mapData";
import {clipped, spiky} from "./planting";
import {waysIn} from "./paths";
import {solids} from "./solids";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The back gardens of Eltin's Wood and The Orchards. The map has the houses
// and not where one garden stops and the next starts, so that is worked out as
// a builder would: straight back from each house, half way to the one behind,
// with a fence along both sides. What is in them is off photographs of a few
// of them and the view from the air: boards between concrete posts, a deck or
// paving outside the back door, a shed in the corner, flax and washing lines.

type Lie = (x: number, z: number) => number;

/** A house's back garden. `u` runs along the house and `d` away from it. */
interface Plot {
  /** The middle of the back wall, and the ways along it and away from it. */
  x: number;
  z: number;
  ax: number;
  az: number;
  nx: number;
  nz: number;
  /** The house's own ends, the garden's, and how long it is. */
  h0: number;
  h1: number;
  u0: number;
  u1: number;
  long: number;
  /** Its corners, once next door has had their share. */
  ring: Array<[number, number]>;
}

type Ring = Array<[number, number]>;

/** What a dog has to know about one, to live in it. */
export interface Garden {
  /** How far inside its fences a spot is, metres; less than nothing outside. */
  inside(x: number, z: number): number;
  /** The middle of the grass, and how far that goes to every side of it. */
  readonly lawn: readonly [number, number];
  readonly room: number;
  /** What stands in it that nobody could walk through, and how wide. */
  readonly things: ReadonlyArray<readonly [number, number, number]>;
}

/** The one that is round some spot, once they are built. */
export const gardenAt = (x: number, z: number): Garden | null =>
  known.find(g => g.inside(x, z) > 0) ?? null;
const known: Array<Garden> = [];

/** What is left of one on the near side of a line: where it is no more than
 *  `c` along `n`. */
function cut(ring: Ring, n: readonly [number, number], c: number): Ring {
  const out: Ring = [];
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length];
    const a = p[0] * n[0] + p[1] * n[1] - c;
    const b = q[0] * n[0] + q[1] * n[1] - c;
    if (a <= 0) {
      out.push(p);
    }
    if (a < 0 !== b < 0 && a !== b && a !== 0 && b !== 0) {
      const t = a / (a - b);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}

function area(ring: Ring): number {
  let sum = 0;
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length];
    sum += p[0] * q[1] - q[0] * p[1];
  });
  return Math.abs(sum) / 2;
}

/** The line along each side of one, and which way is out. */
function sides(ring: Ring): Array<{n: [number, number]; c: number}> {
  const mx = ring.reduce((t, p) => t + p[0], 0) / ring.length;
  const mz = ring.reduce((t, p) => t + p[1], 0) / ring.length;
  return ring.flatMap((p, k) => {
    const q = ring[(k + 1) % ring.length];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 0.05) {
      return [];
    }
    const n: [number, number] = [(q[1] - p[1]) / long, (p[0] - q[0]) / long];
    if ((mx - p[0]) * n[0] + (mz - p[1]) * n[1] > 0) {
      n[0] = -n[0];
      n[1] = -n[1];
    }
    return [{n, c: p[0] * n[0] + p[1] * n[1]}];
  });
}

/** How far inside one a spot is, metres; less than nothing outside. */
const depth = (ring: Ring, x: number, z: number): number =>
  Math.min(...sides(ring).map(({n, c}) => c - x * n[0] - z * n[1]));

/** Where rows bend, the gardens behind them would lie across each other. One
 *  straight fence goes between any two that do, wherever leaves them the most
 *  between them. */
function share(p: Plot, q: Plot): void {
  let both = p.ring;
  for (const {n, c} of sides(q.ring)) {
    both = cut(both, n, c);
  }
  if (both.length < 3 || area(both) < 0.05) {
    return;
  }
  const lines = [
    ...sides(p.ring),
    ...sides(q.ring).map(({n, c}) => ({
      n: [-n[0], -n[1]] as [number, number],
      c: -c,
    })),
  ];
  // Half way: between two that are back to back, or next to each other.
  const facing = p.nx * q.nx + p.nz * q.nz;
  const m = facing < 0 ? [p.nx - q.nx, p.nz - q.nz] : [0, 0];
  let [mx, mz] = [(p.x + q.x) / 2, (p.z + q.z) / 2];
  if (facing >= 0) {
    const way = [p.nz + q.nz, -p.nx - q.nx];
    const s = Math.sign((q.x - p.x) * way[0] + (q.z - p.z) * way[1]) || 1;
    m[0] = way[0] * s;
    m[1] = way[1] * s;
    const end = (o: Plot, to: Plot): [number, number] => {
      const u = (to.x - o.x) * o.ax + (to.z - o.z) * o.az;
      return spot(o, u < 0 ? o.h0 : o.h1, 0);
    };
    const [a, b] = [end(p, q), end(q, p)];
    [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  const far = Math.hypot(m[0], m[1]);
  if (far > 0.5) {
    const n: [number, number] = [m[0] / far, m[1] / far];
    lines.push({n, c: mx * n[0] + mz * n[1]});
  }
  let best: [Ring, Ring] = [p.ring, q.ring];
  let most = 0;
  for (const [k, {n, c}] of lines.entries()) {
    const a = cut(p.ring, n, c);
    const b = cut(q.ring, [-n[0], -n[1]], -c);
    if (a.length < 3 || b.length < 3) {
      continue;
    }
    // Neither is to lose much of its garden so that the other keeps it all.
    const fair =
      Math.min(area(a) / area(p.ring), area(b) / area(q.ring)) +
      (k === lines.length - 1 && far > 0.5 ? 0.15 : 0);
    if (fair > most) {
      most = fair;
      best = [a, b];
    }
  }
  [p.ring, q.ring] = best;
}

/** Whether a spot is inside one outline of a long list of them. */
function inRing(
  coords: ArrayLike<number>,
  start: number,
  n: number,
  x: number,
  z: number,
): boolean {
  let is = false;
  for (let i = start, j = start + n - 1; i < start + n; j = i++) {
    const az = coords[i * 2 + 1];
    const bz = coords[j * 2 + 1];
    if (
      az > z !== bz > z &&
      x <
        ((coords[j * 2] - coords[i * 2]) * (z - az)) / (bz - az) + coords[i * 2]
    ) {
      is = !is;
    }
  }
  return is;
}

const spot = (p: Plot, u: number, d: number): [number, number] => [
  p.x + p.ax * u + p.nx * d,
  p.z + p.az * u + p.nz * d,
];

/** Works out whose garden is where. */
function plots(map: MapData, streets: Streets): Array<Plot> {
  const G = BACK_GARDENS;
  const {buildings} = map;
  const {starts, counts, coords} = buildings;
  const estates = G.estates.map(ring => new Float32Array(ring.flat()));
  /** Every building round about, by its box. */
  const near: Array<{i: number; box: [number, number, number, number]}> = [];
  for (let i = 0; i < buildings.count; i++) {
    const box: [number, number, number, number] = [
      Infinity,
      Infinity,
      -Infinity,
      -Infinity,
    ];
    for (let k = starts[i]; k < starts[i] + counts[i]; k++) {
      box[0] = Math.min(box[0], coords[k * 2]);
      box[1] = Math.min(box[1], coords[k * 2 + 1]);
      box[2] = Math.max(box[2], coords[k * 2]);
      box[3] = Math.max(box[3], coords[k * 2 + 1]);
    }
    const [x0, z0, x1, z1] = G.box;
    if (box[2] > x0 && box[0] < x1 && box[3] > z0 && box[1] < z1) {
      near.push({i, box});
    }
  }
  const houseAt = (x: number, z: number, but: number): number => {
    for (const {i, box} of near) {
      if (
        i !== but &&
        x > box[0] &&
        x < box[2] &&
        z > box[1] &&
        z < box[3] &&
        inRing(coords, starts[i], counts[i], x, z)
      ) {
        return i;
      }
    }
    return -1;
  };
  const roadAt = (x: number, z: number): boolean => {
    const s = streets.at(x, z);
    return s !== null && s.d <= s.pave + G.offRoad;
  };
  const doors = new Map(waysIn(map).doors.map(w => [w.building, w]));
  /** Away from the road, at the front door. */
  const inward = (i: number): readonly [number, number] | null => {
    const w = doors.get(i);
    if (!w) {
      return null;
    }
    const n = [-w.along[1], w.along[0]] as const;
    const s = inRing(
      coords,
      starts[i],
      counts[i],
      w.door[0] + n[0] * 0.4,
      w.door[1] + n[1] * 0.4,
    )
      ? 1
      : -1;
    return [n[0] * s, n[1] * s];
  };

  const all: Array<Plot> = [];
  for (const {i} of near) {
    const way = doors.get(i);
    const n = inward(i);
    const kind = BUILDING_KINDS[buildings.meta.kind[i]];
    if (
      !way ||
      !n ||
      kind === "shed" ||
      !estates.some(r => inRing(r, 0, r.length / 2, ...way.door))
    ) {
      continue;
    }
    const [ax, az] = way.along;
    let deep = 0;
    let h0 = Infinity;
    let h1 = -Infinity;
    for (let k = starts[i]; k < starts[i] + counts[i]; k++) {
      const dx = coords[k * 2] - way.door[0];
      const dz = coords[k * 2 + 1] - way.door[1];
      deep = Math.max(deep, dx * n[0] + dz * n[1]);
      h0 = Math.min(h0, dx * ax + dz * az);
      h1 = Math.max(h1, dx * ax + dz * az);
    }
    if (h1 - h0 > G.widest || h1 - h0 < G.narrowest) {
      continue;
    }
    const p: Plot = {
      x: way.door[0] + n[0] * deep,
      z: way.door[1] + n[1] * deep,
      ax,
      az,
      nx: n[0],
      nz: n[1],
      h0,
      h1,
      u0: h0,
      u1: h1,
      long: G.longest,
      ring: [],
    };
    for (const u of [h0 + 0.5, (h0 + h1) / 2, h1 - 0.5]) {
      for (let d = 0.4; d < G.longest * 2; d += 0.4) {
        const at = spot(p, u, d);
        const other = houseAt(...at, i);
        if (other >= 0) {
          const its = inward(other);
          // Back to back they have half each; and up to the side of a house
          // that stands the other way, all of it.
          const facing = its && its[0] * n[0] + its[1] * n[1] < -0.5;
          p.long = Math.min(p.long, facing ? d / 2 : d - 1);
          break;
        }
        if (roadAt(...at)) {
          p.long = Math.min(p.long, d - 0.4);
          break;
        }
      }
    }
    if (p.long < G.shortest) {
      continue;
    }
    // Out to the side, where there is no next door: a way round to the back.
    for (const s of [-1, 1]) {
      const end = s < 0 ? h0 : h1;
      let gap = G.passage;
      for (let g = 0.2; g < G.passage * 2; g += 0.2) {
        const besideHouse = houseAt(...spot(p, end + s * g, -deep / 2), i) >= 0;
        const at = spot(p, end + s * g, 1);
        if (besideHouse || houseAt(...at, i) >= 0) {
          gap = Math.min(gap, g / 2);
          break;
        }
        if (roadAt(...at)) {
          gap = Math.min(gap, Math.max(0, g - 0.2));
          break;
        }
      }
      if (gap > 0.35) {
        if (s < 0) {
          p.u0 -= gap;
        } else {
          p.u1 += gap;
        }
      }
    }
    p.ring = [
      spot(p, p.u0, 0),
      spot(p, p.u1, 0),
      spot(p, p.u1, p.long),
      spot(p, p.u0, p.long),
    ];
    all.push(p);
  }
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      if (Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z) < 40) {
        share(all[i], all[j]);
      }
    }
  }
  return all.filter(p => area(p.ring) > G.least);
}

export function buildBackGardens(map: MapData, streets: Streets): THREE.Group {
  const G = BACK_GARDENS;
  const lie = streets.top;
  const b = new MeshBuilder();
  b.bare(0.4);
  const random = rng(1996);
  const pick = <T>(from: ReadonlyArray<T>): T =>
    from[Math.floor(random() * from.length)];
  const post = new Paint(G.post, LAYER.concrete);
  const all = plots(map, streets);
  const done: Array<{
    x: number;
    z: number;
    dx: number;
    dz: number;
    long: number;
  }> = [];

  /** Boards stood on end from one post to the next. The picture of them has
   *  them lying down, so it is put on sideways. */
  const upright = (
    p: {x: number; z: number},
    q: {x: number; z: number},
    low: number,
    top: number,
    boards: THREE.Color,
  ): void => {
    const long = Math.hypot(q.x - p.x, q.z - p.z);
    const [nx, nz] = [-(q.z - p.z) / long, (q.x - p.x) / long];
    const size = TILE[LAYER.boards];
    const from = random();
    const uv = (d: number, y: number): [number, number] =>
      tiled(LAYER.boards, y / size, from + d / size);
    const at = (e: {x: number; z: number}, s: number, y: number) => ({
      x: e.x + nx * s * 0.022,
      y,
      z: e.z + nz * s * 0.022,
    });
    for (const s of [-1, 1]) {
      b.quad(
        at(p, s, low),
        at(q, s, low),
        at(q, s, top),
        at(p, s, top),
        {x: nx * s, y: 0, z: nz * s},
        boards,
        uv(0, 0),
        uv(long, 0),
        uv(long, top - low),
        uv(0, top - low),
      );
    }
    b.quad(
      at(p, -1, top),
      at(q, -1, top),
      at(q, 1, top),
      at(p, 1, top),
      UP,
      boards.clone().multiplyScalar(0.55),
    );
  };

  /** A line of panels, but for as much of it as next door has put up. */
  const fence = (
    from: [number, number],
    to: [number, number],
    boards: THREE.Color,
  ): void => {
    const whole = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (whole < 0.3) {
      return;
    }
    const [dx, dz] = [(to[0] - from[0]) / whole, (to[1] - from[1]) / whole];
    let left: Array<[number, number]> = [[0, whole]];
    for (const o of done) {
      if (Math.abs(o.dx * dx + o.dz * dz) < 0.97) {
        continue;
      }
      const ends = [0, o.long].map(t => {
        const ex = o.x + o.dx * t - from[0];
        const ez = o.z + o.dz * t - from[1];
        return {t: ex * dx + ez * dz, off: ez * dx - ex * dz};
      });
      ends.sort((a, b) => a.t - b.t);
      const [a, b] = ends;
      const [t0, t1] = [Math.max(0, a.t), Math.min(whole, b.t)];
      const off = (t: number): number =>
        a.off + ((b.off - a.off) * (t - a.t)) / (b.t - a.t);
      if (t1 <= t0 || Math.max(Math.abs(off(t0)), Math.abs(off(t1))) > G.same) {
        continue;
      }
      left = left.flatMap(([l, r]): Array<[number, number]> => [
        [l, Math.min(r, t0)],
        [Math.max(l, t1), r],
      ]);
      left = left.filter(([l, r]) => r - l > 0.3);
    }
    for (const [l, r] of left) {
      const x = from[0] + dx * l;
      const z = from[1] + dz * l;
      done.push({x, z, dx, dz, long: r - l});
      panels(x, z, dx, dz, r - l, boards);
    }
  };
  const panels = (
    x0: number,
    z0: number,
    dx: number,
    dz: number,
    long: number,
    boards: THREE.Color,
  ): void => {
    const n = Math.max(1, Math.round(long / G.panel));
    const each = long / n;
    for (let k = 0; k < n; k++) {
      const x = x0 + dx * each * (k + 0.5);
      const z = z0 + dz * each * (k + 0.5);
      const ends = [k, k + 1].map(e => {
        const ex = x0 + dx * each * e;
        const ez = z0 + dz * each * e;
        return {x: ex, z: ez, y: lie(ex, ez)};
      });
      // A panel is level, and steps down a hill post by post.
      const low = Math.min(ends[0].y, ends[1].y) - 0.1;
      const top = Math.max(ends[0].y, ends[1].y) + G.tall;
      b.box(x, low, z, dx, dz, each, 0.05, 0.32, post);
      upright(ends[0], ends[1], low + 0.32, top, boards);
      for (const e of ends) {
        b.box(e.x, e.y - 0.3, e.z, dx, dz, 0.1, 0.1, top - e.y + 0.36, post);
      }
    }
  };

  for (const p of all) {
    const boards = new Paint(
      new THREE.Color(pick(G.boards)).multiplyScalar(0.88 + random() * 0.24),
      LAYER.boards,
    );
    p.ring.forEach((from, k) => {
      const to = p.ring[(k + 1) % p.ring.length];
      const [a, c] = [from, to].map(([x, z]) => ({
        u: (x - p.x) * p.ax + (z - p.z) * p.az,
        d: (x - p.x) * p.nx + (z - p.z) * p.nz,
      }));
      if (Math.max(Math.abs(a.d), Math.abs(c.d)) > 0.05) {
        fence(from, to, boards);
        return;
      }
      // The house is along this side: only from its corners, with the side
      // gate in it.
      const [l, r] = [Math.min(a.u, c.u), Math.max(a.u, c.u)];
      if (l < p.h0) {
        fence(spot(p, l, 0), spot(p, Math.min(r, p.h0), 0), boards);
      }
      if (r > p.h1) {
        fence(spot(p, Math.max(l, p.h1), 0), spot(p, r, 0), boards);
      }
    });
    furnish(b, p, lie, random, pick);
  }
  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  return group;
}

/** What is in one of them. */
function furnish(
  b: MeshBuilder,
  p: Plot,
  lie: Lie,
  random: () => number,
  pick: <T>(from: ReadonlyArray<T>) => T,
): void {
  const G = BACK_GARDENS;
  const wide = p.u1 - p.u0;
  const at = (u: number, d: number, up = 0): THREE.Vector3 => {
    const [x, z] = spot(p, u, d);
    return new THREE.Vector3(x, lie(x, z) + up, z);
  };
  const box = (
    u: number,
    d: number,
    y: number,
    size: readonly [number, number, number],
    color: THREE.Color,
  ): void => {
    const [x, z] = spot(p, u, d);
    b.box(x, y, z, p.ax, p.az, size[0], size[1], size[2], color);
  };

  /** How far inside the fences a spot is. */
  const inside = (u: number, d: number): number =>
    depth(p.ring, ...spot(p, u, d));
  /** How far back it goes, that far along. */
  const back = (u: number): number => {
    let d = 0;
    while (d < p.long && inside(u, d + 0.2) > 0) {
      d += 0.2;
    }
    return d;
  };

  // Outside the back door: a deck, or paving.
  const least = Math.min(back(p.h0 + 0.3), back(p.h1 - 0.3));
  const deep = Math.min(least - 0.1, p.long * 0.5, 2.4 + random() * 1.4);
  if (deep < 0.8) {
    return;
  }
  const deck = random() < G.decks;
  const floor =
    Math.max(at(p.h0, 0).y, at(p.h1, 0).y, at(p.h0, deep).y, at(p.h1, deep).y) +
    (deck ? 0.14 : 0.05);
  box(
    (p.h0 + p.h1) / 2,
    deep / 2 + 0.02,
    floor - 0.9,
    [p.h1 - p.h0 - 0.3, deep, 0.9],
    deck
      ? new Paint(pick([0x8f7d66, 0x7f7466, 0x9a8468]), LAYER.boards)
      : new Paint(pick([0xa9a49a, 0x9c958a, 0xb3a898]), LAYER.concrete),
  );
  if (deck) {
    // Old sleepers hold up the edge of the lawn.
    box(
      (p.h0 + p.h1) / 2,
      deep + 0.12,
      floor - 0.6,
      [p.h1 - p.h0 - 0.3, 0.2, 0.68],
      new Paint(0x5f4c39, LAYER.boards),
    );
  }
  // On a slope it is well clear of the ground, and stood on all the same.
  const edge = (u: number, d: number): THREE.Vector3 => at(u, d).setY(floor);
  decks.quad(
    edge(p.h0 + 0.15, 0),
    edge(p.h1 - 0.15, 0),
    edge(p.h1 - 0.15, deep),
    edge(p.h0 + 0.15, deep),
  );
  const middle = (p.h0 + p.h1) / 2;
  const things: Array<[number, number, number]> = [];
  const lawnAt = (deep + back(middle)) / 2;
  known.push({
    inside: (x, z) => depth(p.ring, x, z),
    lawn: spot(p, middle, lawnAt),
    room: Math.min(inside(middle, lawnAt), lawnAt - deep - 0.25),
    things,
  });
  if (random() < G.tables && deep > 2.2) {
    const iron = new THREE.Color(0x35363a);
    const u = middle + (random() - 0.5) * (wide * 0.3);
    const d = deep * 0.55;
    things.push([...spot(p, u, d), 0.95]);
    box(u, d, floor + 0.7, [1.3, 0.8, 0.05], iron);
    for (const s of [-1, 1]) {
      box(u + s * 0.5, d, floor, [0.06, 0.6, 0.7], iron);
      const c = d + s * 0.72;
      box(u, c, floor + 0.42, [0.48, 0.44, 0.05], iron);
      box(u, c + s * 0.22, floor, [0.48, 0.05, 0.92], iron);
    }
  }

  // The shed, in one of the far corners.
  const side = random() < 0.5 ? -1 : 1;
  const far = back((p.h0 + p.h1) / 2) - 0.35;
  const w = 1.8 + random() * 0.8;
  const l = Math.min(2.6, p.long - deep - 1.2);
  const place = random() < G.sheds && p.long > 5 && wide > 4;
  /** As far into the corner as it goes, clear of the fences. */
  const stood = ((): [number, number] | null => {
    for (let d = p.long - l / 2; place && d > deep + 0.6 + l / 2; d -= 0.2) {
      for (let k = 0; k * 0.2 < wide / 2 - w / 2; k++) {
        const u = side < 0 ? p.u0 + w / 2 + k * 0.2 : p.u1 - w / 2 - k * 0.2;
        const tight = [-1, 1].every(s =>
          [-1, 1].every(
            t => inside(u + (s * w) / 2, d + (t * l) / 2) > G.clear,
          ),
        );
        if (tight) {
          return [u, d];
        }
      }
    }
    return null;
  })();
  if (stood) {
    const [u, d] = stood;
    // Level with the highest of its corners, on a base that reaches down to
    // the lowest: on a slope one side of it hung in the air.
    const lies = [-1, 1].flatMap(s =>
      [-1, 1].map(t => at(u + (s * w) / 2, d + (t * l) / 2).y),
    );
    const y = Math.max(...lies) + 0.04;
    const low = Math.min(...lies) - 0.15;
    box(
      u,
      d,
      low,
      [w + 0.1, l + 0.1, y - low],
      new Paint(G.post, LAYER.concrete),
    );
    const paint = new Paint(pick(G.shedColors), LAYER.boards);
    const felt = new THREE.Color(0x45474a);
    const foot = (du: number, dd: number): {x: number; z: number} => {
      const [x, z] = spot(p, u + (du * w) / 2, d + (dd * l) / 2);
      return {x, z};
    };
    solids.add([foot(-1, -1), foot(1, -1), foot(1, 1), foot(-1, 1)], y + 2.1);
    box(u, d, y, [w, l, 1.78], paint);
    const v = (du: number, dd: number, up: number): THREE.Vector3 => {
      const [x, z] = spot(p, u + du, d + dd);
      return new THREE.Vector3(x, y + up, z);
    };
    const [eave, ridge] = [1.82, 2.3];
    const [hw, hl] = [w / 2 + 0.1, l / 2 + 0.1];
    for (const s of [-1, 1]) {
      b.quad(
        v(s * hw, -hl, eave - 0.06),
        v(s * hw, hl, eave - 0.06),
        v(0, hl, ridge),
        v(0, -hl, ridge),
        {x: p.ax * s * 0.45, y: 0.9, z: p.az * s * 0.45},
        felt,
      );
      b.tri(
        v(-w / 2, (s * l) / 2, eave),
        v(w / 2, (s * l) / 2, eave),
        v(0, (s * l) / 2, ridge - 0.05),
        {x: p.nx * s, y: 0, z: p.nz * s},
        paint,
      );
    }
    // Its door, towards the house.
    box(
      u,
      d - l / 2 - 0.02,
      y,
      [0.75, 0.04, 1.7],
      new Paint(0x5a4a3a, LAYER.boards),
    );
  }

  // Beds along the foot of the fences.
  const shrubs = Math.round(1 + random() * 3);
  for (let k = 0; k < shrubs; k++) {
    const u = side < 0 ? p.u1 - 0.7 : p.u0 + 0.7;
    const d = deep + 0.8 + random() * Math.max(0.1, p.long - deep - 1.6);
    const v = k % 2 ? u : middle - side * random() * wide * 0.3;
    const e = k % 2 ? d : back(v) - 0.75;
    if (inside(v, e) < 0.45) {
      continue;
    }
    const s = at(v, e);
    things.push([s.x, s.z, 0.2]);
    if (random() < 0.22) {
      spiky(b, s.x, s.y, s.z, 1.1, false, 0x6c7f45, random);
    } else {
      clipped(
        b,
        s.x,
        s.y - 0.15,
        s.z,
        0.45 + random() * 0.5,
        pick([0x4c6b32, 0x5a7a38, 0x3f5c30, 0x6d7d3c]),
        random() < 0.15,
      );
    }
  }

  // A washing line from the house to the end, or one that goes round; or a
  // trampoline.
  const green = new THREE.Color(0x4e6a58);
  const what = random();
  const lawn = (deep + far) / 2;
  if (what < G.lines) {
    const u = middle - side * Math.min(1.2, (p.h1 - p.h0) * 0.3);
    const a = at(u, 0, 2.3);
    const c = at(u, back(u) - 0.05, 1.9);
    pipe(b, a, c, 0.011, new THREE.Color(0xd8d8d2));
    const pegs = Math.floor(random() * 6);
    for (let k = 0; k < pegs; k++) {
      const v = a.clone().lerp(c, 0.25 + k * 0.1);
      b.box(
        v.x,
        v.y - 0.62,
        v.z,
        p.nx,
        p.nz,
        0.42,
        0.015,
        0.6,
        new THREE.Color(pick(G.washing)),
      );
    }
  } else if (what < G.lines + G.airers) {
    if (inside(middle, lawn) < 1.3) {
      return;
    }
    const s = at(middle, lawn);
    things.push([s.x, s.z, 0.05]);
    drum(b, s.x, s.y, s.z, 0.03, 0.03, 1.9, 6, green);
    for (let k = 0; k < 4; k++) {
      const t = (k / 4) * Math.PI * 2 + 0.4;
      pipe(
        b,
        s.clone().setY(s.y + 1.35),
        new THREE.Vector3(
          s.x + Math.cos(t) * 1.2,
          s.y + 1.95,
          s.z + Math.sin(t) * 1.2,
        ),
        0.014,
        green,
      );
    }
  } else if (
    what < G.lines + G.airers + G.trampolines &&
    wide > 5 &&
    p.long - deep > 4 &&
    inside(middle - side * 0.6, lawn + 0.2) > 1.5
  ) {
    const s = at(middle - side * 0.6, lawn + 0.2);
    const blue = new THREE.Color(0x2f5f9a);
    const ink = new THREE.Color(0x1f2124);
    const r = 1.35;
    drum(b, s.x, s.y + 0.62, s.z, r, r, 0.08, 16, blue);
    const rim = Array.from({length: 16}, (_, k) => {
      const t = (k / 16) * Math.PI * 2;
      return new THREE.Vector3(
        s.x + Math.cos(t) * r * 0.82,
        s.y + 0.72,
        s.z + Math.sin(t) * r * 0.82,
      );
    });
    rim.forEach((q, k) =>
      b.tri(s.clone().setY(s.y + 0.72), q, rim[(k + 1) % 16], UP, ink),
    );
    for (let k = 0; k < 6; k++) {
      const t = (k / 6) * Math.PI * 2;
      drum(
        b,
        s.x + Math.cos(t) * r,
        s.y,
        s.z + Math.sin(t) * r,
        0.025,
        0.025,
        2.3,
        5,
        ink,
      );
    }
  }
}
