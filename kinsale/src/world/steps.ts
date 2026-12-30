import * as THREE from "three";
import {HOP, ROADS, STAIR} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {bars} from "./bars";
import {decks} from "./decks";
import {lowWalls} from "./lowWalls";
import {Grid, MapData, ROAD, heightAt} from "./mapData";
import {isStonySteps} from "./stonySteps";
import type {Streets} from "./streets";

// Flights of steps. Half the streets of the town run along the hill, and
// what joins one to the next is a stair.

interface Spot {
  x: number;
  z: number;
}

/** The line of every flight the map has. */
function flights(map: MapData): Array<Array<Spot>> {
  const {roads} = map;
  const found: Array<Array<Spot>> = [];
  for (let i = 0; i < roads.count; i++) {
    if (roads.meta.kind[i] !== ROAD.steps || roads.meta.flags[i] & 1) {
      continue;
    }
    const s = roads.starts[i];
    const line = Array.from({length: roads.counts[i]}, (_, k) => ({
      x: roads.coords[(s + k) * 2],
      z: roads.coords[(s + k) * 2 + 1],
    }));
    if (!isStonySteps(line[0].x, line[0].z)) {
      found.push(line);
    }
  }
  return found;
}

/** How far a spot is from the middle of a flight. */
function away(line: ReadonlyArray<Spot>, x: number, z: number): number {
  let least = Infinity;
  for (let k = 0; k + 1 < line.length; k++) {
    const [p, q] = [line[k], line[k + 1]];
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    const t = ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1);
    const c = Math.min(1, Math.max(0, t));
    least = Math.min(least, Math.hypot(p.x + dx * c - x, p.z + dz * c - z));
  }
  return least;
}

/** Every flight the map has. */
export function buildSteps(map: MapData, streets: Streets): THREE.Group {
  // Not to be looked through for low walls: every steep step would be one, and
  // they would skip up and down it. What there is of them is added by hand.
  const b = new MeshBuilder({low: false});
  b.bare(0.6);
  const half = ROADS.widths[ROAD.steps] / 2;
  const all = flights(map);
  for (const line of all) {
    const others = all.filter(o => o !== line);
    stair(
      b,
      map.ground,
      line,
      half,
      true,
      (x, z) => {
        const spot = streets.at(x, z);
        return spot !== null && spot.d < spot.pave;
      },
      (x, z) => others.some(o => away(o, x, z) < half),
      (x, z, y) => Math.max(streets.top(x, z), decks.top(x, z, y)),
    );
  }
  return b.tiles(townMaterial());
}

/** What is left of a straight bit of wall, once there is a way through it for
 *  any steps that it was across. The map has walls that go right over them. */
export function wallGaps(
  map: MapData,
): (a: Spot, b: Spot) => Array<[Spot, Spot]> {
  const all = flights(map);
  const half = ROADS.widths[ROAD.steps] / 2;
  const clear = half + STAIR.gap;
  return (a, b) => {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = Math.hypot(dx, dz);
    const cuts: Array<[number, number]> = [];
    for (const line of all) {
      for (let k = 0; k + 1 < line.length; k++) {
        const [p, q] = [line[k], line[k + 1]];
        const [ex, ez] = [q.x - p.x, q.z - p.z];
        const run = Math.hypot(ex, ez) || 1;
        if (
          Math.max(p.x, q.x) < Math.min(a.x, b.x) - clear ||
          Math.min(p.x, q.x) > Math.max(a.x, b.x) + clear ||
          Math.max(p.z, q.z) < Math.min(a.z, b.z) - clear ||
          Math.min(p.z, q.z) > Math.max(a.z, b.z) + clear
        ) {
          continue;
        }
        const beside = Math.abs(dx * ex + dz * ez) > STAIR.beside * long * run;
        const room = beside ? half * STAIR.inside : clear;
        // Felt along it, for how much of it is in the way of this one.
        const n = Math.ceil(long / 0.1);
        let from = -1;
        for (let s = 0; s <= n + 1; s++) {
          const [x, z] = [a.x + (dx * s) / n, a.z + (dz * s) / n];
          const over = s <= n && away([p, q], x, z) < room;
          if (over && from < 0) {
            from = s;
          } else if (!over && from >= 0) {
            cuts.push([(from - 1) / n, s / n]);
            from = -1;
          }
        }
      }
    }
    const left: Array<[Spot, Spot]> = [];
    const at = (t: number): Spot => ({x: a.x + dx * t, z: a.z + dz * t});
    let t = 0;
    for (const [c0, c1] of cuts.sort((p, q) => p[0] - q[0])) {
      if (c0 > t) {
        left.push([at(t), at(c0)]);
      }
      t = Math.max(t, c1);
    }
    if (t === 0) {
      return [[a, b]];
    }
    if (t < 1) {
      left.push([at(t), b]);
    }
    return left;
  };
}

/**
 * One flight, laid over the ground along a line: treads that are never
 * steeper than legs can manage, so that where the hill is, the stair starts
 * further out on a wall of its own. `paved` says where a street already is,
 * and the steps stop short of it; `open` where another flight comes in at the
 * side, and so there can be no rail; and `floor` how high what they come out
 * on is, for more steps down to it.
 */
export function stair(
  b: MeshBuilder,
  ground: Grid,
  points: ReadonlyArray<Spot>,
  half: number,
  rails: boolean,
  paved: (x: number, z: number) => boolean = () => false,
  open: (x: number, z: number) => boolean = () => false,
  floor: ((x: number, z: number, y: number) => number) | null = null,
): void {
  const at: Array<Spot & {nx: number; nz: number; y: number}> = [];
  let left = 0;
  for (let k = 0; k + 1 < points.length; k++) {
    const p = points[k];
    const q = points[k + 1];
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const dx = (q.x - p.x) / len;
    const dz = (q.z - p.z) / len;
    for (; left < len; left += STAIR.every) {
      at.push({x: p.x + dx * left, z: p.z + dz * left, nx: -dz, nz: dx, y: 0});
    }
    left -= len;
  }
  const wanted = at.filter(p => !paved(p.x, p.z));
  if (wanted.length < 4) {
    return;
  }
  const from = at.indexOf(wanted[0]);
  const run = at.slice(from, at.indexOf(wanted[wanted.length - 1]) + 1);
  // Turned gradually at a corner, so that the treads fan and do not cross.
  const turned = run.map((_, k) => {
    let nx = 0;
    let nz = 0;
    for (let o = -4; o <= 4; o++) {
      const p = run[Math.min(run.length - 1, Math.max(0, k + o))];
      nx += p.nx;
      nz += p.nz;
    }
    const len = Math.hypot(nx, nz) || 1;
    return {nx: nx / len, nz: nz / len};
  });
  run.forEach((p, k) => Object.assign(p, turned[k]));

  const lie = run.map(p =>
    Math.max(
      ...[-half, 0, half].map(o =>
        heightAt(ground, p.x + p.nx * o, p.z + p.nz * o),
      ),
    ),
  );
  const most = STAIR.steepest * STAIR.every;
  for (let k = 1; k < lie.length; k++) {
    lie[k] = Math.max(lie[k], lie[k - 1] - most);
  }
  for (let k = lie.length - 2; k >= 0; k--) {
    lie[k] = Math.max(lie[k], lie[k + 1] - most);
  }
  run.forEach((p, k) => {
    p.y = lie[k] + STAIR.clear;
  });

  const railed = rails && Math.max(...lie) - Math.min(...lie) >= STAIR.railFrom;
  const tread = new Paint(STAIR.tread, LAYER.concrete);
  const riser = new Paint(STAIR.riser, LAYER.concrete);
  const side = new Paint(STAIR.side, LAYER.stone);
  const v = (p: Spot & {nx: number; nz: number}, o: number, y: number) =>
    new THREE.Vector3(p.x + p.nx * o, y, p.z + p.nz * o);

  /** Height of each spot once it is cut into treads: a whole number of
   *  risers up from the lower end, and never under the ground. */
  const base = Math.min(...run.map(p => p.y));
  const level = run.map(
    p => base + Math.ceil((p.y - base) / STAIR.rise - 0.001) * STAIR.rise,
  );
  let start = 0;
  for (let k = 1; k <= run.length; k++) {
    if (k < run.length && Math.abs(level[k] - level[start]) < 0.01) {
      continue;
    }
    const p = run[start];
    const q = run[Math.min(k, run.length - 1)];
    const y = level[start];
    // Long treads would show the bend in the line as a straight.
    for (let c = start; c < Math.min(k, run.length - 1); c += 4) {
      const e = run[c];
      const f = run[Math.min(c + 4, k, run.length - 1)];
      const top = [
        v(e, -half, y),
        v(f, -half, y),
        v(f, half, y),
        v(e, half, y),
      ] as const;
      b.quad(...top, UP, tread);
      decks.quad(...top);
      for (const o of [-1, 1]) {
        const low = (s: Spot & {nx: number; nz: number}): number =>
          heightAt(ground, s.x + s.nx * half * o, s.z + s.nz * half * o) - 0.4;
        b.quad(
          v(e, half * o, low(e)),
          v(f, half * o, low(f)),
          v(f, half * o, y),
          v(e, half * o, y),
          {x: e.nx * o, y: 0, z: e.nz * o},
          side,
        );
        // Beside a rail nobody comes that way, and it would only trip them.
        if (!railed && y - low(e) - 0.4 > HOP.least) {
          const [s, t] = [v(e, half * o, y), v(f, half * o, y)];
          lowWalls.add(s.x, s.z, t.x, t.z, y);
        }
      }
    }
    const next = k < run.length ? level[k] : y - 0.5;
    const ends: Array<[typeof p, number, number]> = [[q, next, 1]];
    if (start === 0) {
      ends.push([p, y - 0.5, -1]);
    }
    for (const [e, other, way] of ends) {
      // Along the line is the way across it turned a quarter.
      const up = other > y ? -1 : 1;
      const n = {x: e.nz * way * up, y: 0, z: -e.nx * way * up};
      b.quad(
        v(e, -half, Math.min(y, other)),
        v(e, half, Math.min(y, other)),
        v(e, half, Math.max(y, other)),
        v(e, -half, Math.max(y, other)),
        n,
        riser,
      );
    }
    start = k;
  }

  for (const [e, way, y] of [
    [run[0], -1, level[0]],
    [run[run.length - 1], 1, level[run.length - 1]],
  ] as const) {
    // Out along the line, away from the flight.
    const [ox, oz] = [e.nz * way, -e.nx * way];
    const {over, deep, most: many} = STAIR.foot;
    const out = (o: number, d: number, up: number): THREE.Vector3 =>
      v(e, o, up).add(new THREE.Vector3(ox * d, 0, oz * d));
    const under = floor?.(e.x + ox * deep, e.z + oz * deep, y) ?? y;
    const count = Math.ceil((y - under - over) / STAIR.rise);
    if (count < 1 || count > many) {
      continue;
    }
    for (let k = 1; k <= count; k++) {
      const top = y - k * STAIR.rise;
      const [d0, d1] = [(k - 1) * deep, k * deep];
      const tops = [
        out(-half, d0, top),
        out(-half, d1, top),
        out(half, d1, top),
        out(half, d0, top),
      ] as const;
      b.quad(...tops, UP, tread);
      decks.quad(...tops);
      b.quad(
        out(-half, d1, under - 0.4),
        out(half, d1, under - 0.4),
        out(half, d1, top),
        out(-half, d1, top),
        {x: ox, y: 0, z: oz},
        riser,
      );
      for (const o of [-1, 1]) {
        b.quad(
          out(half * o, d0, under - 0.4),
          out(half * o, d1, under - 0.4),
          out(half * o, d1, top),
          out(half * o, d0, top),
          {x: e.nx * o, y: 0, z: e.nz * o},
          side,
        );
      }
    }
  }

  if (!railed) {
    return;
  }
  // Galvanised pipe down both sides, a rail to hold and one below it.
  const steel = new THREE.Color(STAIR.steel);
  const gap = Math.round(STAIR.postEvery / STAIR.every);
  for (const o of [-1, 1]) {
    const across = o * (half - STAIR.railIn);
    for (let k = 0; k < run.length - 1; k += gap) {
      const e = run[k];
      const f = run[Math.min(k + gap, run.length - 1)];
      if (Math.abs(f.y - e.y) < STAIR.flat * STAIR.postEvery) {
        continue;
      }
      if (
        run.slice(k, k + gap + 1).some(p => {
          const m = v(p, across, 0);
          return open(m.x, m.z);
        })
      ) {
        continue;
      }
      const ends: Array<[typeof e, number]> = [
        [e, level[k]],
        [f, level[Math.min(k + gap, run.length - 1)]],
      ];
      for (const [post, y] of ends) {
        const m = v(post, across, y);
        b.box(m.x, m.y, m.z, 1, 0, 0.055, 0.055, STAIR.rail, steel);
      }
      const [foot, head] = ends.map(([post, y]) => v(post, across, y));
      bars.add(foot, head, STAIR.rail);
      for (const up of [STAIR.rail, STAIR.rail * 0.5]) {
        pipe(
          b,
          v(e, across, ends[0][1] + up),
          v(f, across, ends[1][1] + up),
          0.03,
          steel,
        );
      }
    }
  }
}

/** A straight piece of pipe, square in section and too thin to tell. */
export function pipe(
  b: MeshBuilder,
  p: THREE.Vector3,
  q: THREE.Vector3,
  r: number,
  color: THREE.Color,
): void {
  const run = q.clone().sub(p).normalize();
  // Two ways across it: one level, and one square to both. A post has no
  // level way of its own, and takes any.
  const s = new THREE.Vector3(-run.z, 0, run.x);
  if (s.lengthSq() < 1e-6) {
    s.set(1, 0, 0);
  }
  s.normalize();
  const t = s.clone().cross(run);
  if (t.y < 0) {
    t.negate();
  }
  const to = (e: THREE.Vector3, a: number, y: number): THREE.Vector3 =>
    e
      .clone()
      .addScaledVector(s, a * r)
      .addScaledVector(t, y * r);
  for (const [a0, y0, a1, y1, n] of [
    [-1, 1, 1, 1, t],
    [-1, -1, 1, -1, t.clone().negate()],
    [1, -1, 1, 1, s],
    [-1, -1, -1, 1, s.clone().negate()],
  ] as const) {
    b.quad(
      to(p, a0, y0),
      to(q, a0, y0),
      to(q, a1, y1),
      to(p, a1, y1),
      n,
      color,
    );
  }
}
