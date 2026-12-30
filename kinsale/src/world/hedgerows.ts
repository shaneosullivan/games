import * as THREE from "three";
import {breathe} from "../core/breathe";
import {ROADS, ROADSIDE, SHORE, WALK} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {townness} from "./buildings";
import {
  AREA_KINDS,
  LINE,
  MapData,
  NO_NAME,
  ROAD,
  heightAt,
  inGround,
} from "./mapData";
import {byNewRoad} from "./newRoadPlan";
import {byRemembrance} from "./remembrancePlan";
import {bySaintEltins} from "./saintEltinsPlan";
import {doorPaths} from "./paths";
import {WallRun, openRoad} from "./roadWalls";
import {within} from "./shore";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";

// The hedges along the country roads.
//
// The map draws very few of them, though there is hardly a road outside the
// town without one down each side: a bank of earth with bramble, gorse,
// bracken and ivy grown together on top of it, and a tree left to grow up
// through it every so often. They are worked out here instead, from the
// roads. They stop for whatever a real one stops for — another road, a
// drive, a house on the verge, the sea — and for the gates into the fields.

/** Things filed by the square they are in, and asked for by spot. */
class Filed<T> {
  private readonly squares = new Map<string, Set<T>>();
  constructor(private readonly size: number) {}
  add(x: number, z: number, thing: T): void {
    const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
    const had = this.squares.get(key);
    if (had) {
      had.add(thing);
    } else {
      this.squares.set(key, new Set([thing]));
    }
  }
  /** Files something in every square a line passes near. */
  along(ax: number, az: number, bx: number, bz: number, thing: T): void {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (this.size / 2)) || 1;
    for (let k = 0; k <= n; k++) {
      this.add(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, thing);
    }
  }
  *near(x: number, z: number): Generator<T> {
    const ci = Math.floor(x / this.size);
    const cj = Math.floor(z / this.size);
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        yield* this.squares.get(`${i},${j}`) ?? [];
      }
    }
  }
}

type Seg = readonly [number, number, number, number];

function segDistance(s: Seg, x: number, z: number): number {
  const dx = s[2] - s[0];
  const dz = s[3] - s[1];
  const t = Math.min(
    1,
    Math.max(0, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1)),
  );
  // Not Math.hypot, which is many times slower: see `at` in streets.ts.
  const ex = s[0] + dx * t - x;
  const ez = s[1] + dz * t - z;
  return Math.sqrt(ex * ex + ez * ez);
}

export interface Hedgerows {
  bushes: Array<Plant>;
  trees: Array<{x: number; z: number; size: number}>;
  gates: Array<{x: number; z: number}>;
  /** Metres of hedge. */
  long: number;
}

/** A spot beside a road: the way out from the road, and the way along it. */
interface Spot {
  x: number;
  z: number;
  ox: number;
  oz: number;
  dx: number;
  dz: number;
}

/** Both sides of every road that might have a hedge, in even steps. */
function roadsides(map: MapData): Array<{at: Array<Spot>; lane: boolean}> {
  const R = ROADSIDE;
  const {roads} = map;
  const sides: Array<{at: Array<Spot>; lane: boolean}> = [];
  for (let i = 0; i < roads.count; i++) {
    const kind = roads.meta.kind[i];
    const lane = kind === ROAD.service || kind === ROAD.track;
    if (kind > ROAD.street && !lane) {
      continue;
    }
    // Neither a bridge nor a tunnel has a hedge on it.
    if (roads.meta.flags[i] & 3) {
      continue;
    }
    // This one has a wall: see world/scillyWalk.ts.
    const name = roads.meta.name[i];
    if (name !== NO_NAME && map.names[name] === WALK.name) {
      continue;
    }
    const s = roads.starts[i];
    const pts: Array<[number, number]> = [];
    for (let k = 0; k < roads.counts[i]; k++) {
      pts.push([roads.coords[(s + k) * 2], roads.coords[(s + k) * 2 + 1]]);
    }
    if (openRoad(pts)) {
      continue;
    }
    const spots = evenly(pts, R.step);
    if (spots.length < 6) {
      continue;
    }
    const off = ROADS.widths[kind] / 2 + R.verge + R.wide / 2;
    for (const side of [1, -1]) {
      sides.push({
        lane,
        at: spots.map(([x, z, dx, dz]) => {
          const ox = -dz * side;
          const oz = dx * side;
          return {x: x + ox * off, z: z + oz * off, ox, oz, dx, dz};
        }),
      });
    }
  }
  return sides;
}

/** What the ground is at a spot, by the map's name for it. */
function groundKinds(map: MapData): (x: number, z: number) => string {
  const {areas} = map;
  // What the ground beyond is. Later areas lie over earlier ones.
  const boxes = Array.from({length: areas.count}, (_, i) => {
    const s = areas.starts[i];
    const c = areas.coords.subarray(s * 2, (s + areas.counts[i]) * 2);
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let k = 0; k < c.length; k += 2) {
      x0 = Math.min(x0, c[k]);
      x1 = Math.max(x1, c[k]);
      z0 = Math.min(z0, c[k + 1]);
      z1 = Math.max(z1, c[k + 1]);
    }
    return {c, x0, x1, z0, z1, kind: AREA_KINDS[areas.meta.kind[i]] ?? ""};
  });
  return (x, z) => {
    let found = "";
    for (const a of boxes) {
      if (x < a.x0 || x > a.x1 || z < a.z0 || z > a.z1) {
        continue;
      }
      let inside = false;
      const {c} = a;
      for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) {
        if (
          c[i + 1] > z !== c[j + 1] > z &&
          x < c[i] + ((z - c[i + 1]) / (c[j + 1] - c[i + 1])) * (c[j] - c[i])
        ) {
          inside = !inside;
        }
      }
      if (inside) {
        found = a.kind;
      }
    }
    return found;
  };
}

/**
 * Whether there is a hedge at each spot of `roadsides`, one after another: 1
 * or 0. It has to look at every wall, drive and house near each, so it is
 * found before the game is published: see src/bake.ts.
 */
export function hedgeSpots(
  map: MapData,
  streets: Streets,
  walled: ReadonlyArray<WallRun>,
): Uint8Array {
  const R = ROADSIDE;
  const g = map.ground;
  const {buildings, lines} = map;
  const walls = new Filed<Seg>(R.square);
  const homes = new Filed<readonly [number, number]>(R.crowd);
  for (let i = 0; i < buildings.count; i++) {
    const s = buildings.starts[i];
    const n = buildings.counts[i];
    let cx = 0;
    let cz = 0;
    for (let k = 0; k < n; k++) {
      const at = (o: number): [number, number] => [
        buildings.coords[(s + (o % n)) * 2],
        buildings.coords[(s + (o % n)) * 2 + 1],
      ];
      const [ax, az] = at(k);
      const [bx, bz] = at(k + 1);
      cx += ax / n;
      cz += az / n;
      walls.along(ax, az, bx, bz, [ax, az, bx, bz]);
    }
    homes.add(cx, cz, [cx, cz]);
  }
  const drives = new Filed<Seg>(R.square);
  for (const w of doorPaths(map)) {
    const spots = [w.door, ...(w.via ? [w.via] : []), w.road];
    for (let k = 0; k + 1 < spots.length; k++) {
      const s: Seg = [...spots[k], ...spots[k + 1]];
      drives.along(...s, s);
    }
  }
  const drawn = new Filed<Seg>(R.square);
  for (let i = 0; i < lines.count; i++) {
    const kind = lines.meta.kind[i];
    if (kind !== LINE.hedge && kind !== LINE.wall && kind !== LINE.fence) {
      continue;
    }
    const s = lines.starts[i];
    for (let k = 0; k + 1 < lines.counts[i]; k++) {
      const c = lines.coords.subarray((s + k) * 2, (s + k) * 2 + 4);
      const seg: Seg = [c[0], c[1], c[2], c[3]];
      drawn.along(...seg, seg);
    }
  }

  for (const {line} of walled) {
    for (let k = 0; k + 1 < line.length; k++) {
      const seg: Seg = [...line[k], ...line[k + 1]];
      drawn.along(...seg, seg);
    }
  }

  const groundAt = groundKinds(map);
  const bare = new Set<string>(R.bare);

  /** Whether a hedge would stand at a spot beside a road. */
  const stands = (x: number, z: number, ox: number, oz: number): boolean => {
    if (!inGround(g, x + ox * 8, z + oz * 8) || townness(x, z) > R.town) {
      return false;
    }
    if (R.open.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r)) {
      return false;
    }
    // There is only the wall on that side of the road to the Dock.
    if (ox < 0 && within(SHORE.dockWall, x, z)) {
      return false;
    }
    // Stone walls down one side of this and only grass down the other.
    if (byNewRoad(x, z)) {
      return false;
    }
    // Banks of grass, low enough to see the graves and the garden over.
    if (bySaintEltins(x, z) || byRemembrance(x, z)) {
      return false;
    }
    // And by the river, rock and ivy on the other one.
    if (within(SHORE.riverWall, x, z)) {
      return false;
    }
    // Not on the shore, nor along the top of a sea wall.
    if (
      heightAt(g, x, z) < R.dry ||
      heightAt(g, x + ox * 7, z + oz * 7) < R.dry - 0.8
    ) {
      return false;
    }
    const road = streets.at(x, z);
    if (road && road.d < R.verge * 0.6) {
      return false;
    }
    for (const s of walls.near(x, z)) {
      if (segDistance(s, x, z) < R.offWall) {
        return false;
      }
    }
    for (const s of drives.near(x, z)) {
      if (segDistance(s, x, z) < R.offDrive) {
        return false;
      }
    }
    for (const s of drawn.near(x, z)) {
      if (segDistance(s, x, z) < R.offDrawn) {
        return false;
      }
    }
    // An estate has garden walls, and those are drawn by hand.
    let crowd = 0;
    for (const [hx, hz] of homes.near(x, z)) {
      if ((hx - x) ** 2 + (hz - z) ** 2 < R.crowd ** 2 && ++crowd > R.few) {
        return false;
      }
    }
    return !bare.has(groundAt(x + ox * 3, z + oz * 3));
  };

  return Uint8Array.from(
    roadsides(map).flatMap(({at}) =>
      at.map(p => (stands(p.x, p.z, p.ox, p.oz) ? 1 : 0)),
    ),
  );
}

export async function buildHedgerows(
  map: MapData,
  streets: Streets,
  b: MeshBuilder,
  hedges: Uint8Array,
  /** How many steps of the bank to draw as one. */
  together: number,
): Promise<Hedgerows> {
  const R = ROADSIDE;
  const g = map.ground;
  const random = rng(7247);
  const groundAt = groundKinds(map);
  const growing = new Set<string>(R.growing);

  const found: Hedgerows = {bushes: [], trees: [], gates: [], long: 0};
  const earth = new Paint(R.earth, LAYER.grass);
  const leaves = new Paint(R.leaves, LAYER.foliage);
  const steel = new THREE.Color(R.steel);
  const timber = new Paint(R.timber, LAYER.boards);
  const gravel = new Paint(R.gravel, LAYER.gravel);

  let first = 0;
  for (const {at, lane} of roadsides(map)) {
    await breathe();
    // Gates are cut out of it, so its own copy.
    run(at, Array.from(hedges.subarray(first, first + at.length)), lane);
    first += at.length;
  }

  function run(
    at: ReadonlyArray<Spot>,
    up: Array<number>,
    lane: boolean,
  ): void {
    // Gates: one to about every field, with hedge on both sides of it.
    let since = random() * R.gateEvery;
    const wide = Math.ceil(R.gateGap / R.step);
    if (!lane) {
      for (let k = 3; k + wide + 3 < at.length; k++) {
        since += R.step;
        if (since < R.gateEvery) {
          continue;
        }
        let whole = true;
        for (let c = k - 3; c <= k + wide + 3; c++) {
          whole = whole && up[c] === 1;
        }
        const m = at[k + Math.floor(wide / 2)];
        if (
          !whole ||
          growing.has(groundAt(m.x + m.ox * 9, m.z + m.oz * 9)) ||
          Math.abs(
            heightAt(g, m.x + m.ox * 5, m.z + m.oz * 5) - heightAt(g, m.x, m.z),
          ) > 1.5
        ) {
          continue;
        }
        for (let c = k; c < k + wide; c++) {
          up[c] = 0;
        }
        gate(m, at[k - 1], at[k + wide]);
        since = -random() * R.gateEvery * 0.6;
      }
    }
    // Height wanders slowly along it, as different bits were last cut in
    // different years.
    let tall = 0.75 + random() * 0.5;
    let sinceTree = random() * R.treeEvery;
    /** Where the piece of bank being drawn starts, and its height there. */
    let from = -1;
    let low = 0;
    const goes = (k: number): boolean => {
      if (!up[k] || !up[k + 1]) {
        return false;
      }
      const len = Math.hypot(at[k + 1].x - at[k].x, at[k + 1].z - at[k].z);
      return len >= 0.2 && len <= R.step * 2.5;
    };
    for (let k = 0; k + 1 < at.length; k++) {
      if (!goes(k)) {
        continue;
      }
      const p = at[k];
      const q = at[k + 1];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const was = tall;
      tall = THREE.MathUtils.clamp(tall + (random() - 0.5) * 0.24, 0.65, 1.3);
      const green = vary(leaves, random, 0.12);
      if (from < 0) {
        from = k;
        low = was;
      }
      if (k + 1 - from >= together || !goes(k + 1)) {
        const first = !(from > 0 && up[from - 1]);
        bank(at[from], q, low, tall, first, !up[k + 2], green);
        from = -1;
      }
      found.long += len;
      sinceTree += len;
      const beyond = lane ? 1.5 : 1;
      if (sinceTree > R.treeEvery * beyond) {
        sinceTree = random() * R.treeEvery * 0.7;
        found.trees.push({x: p.x, z: p.z, size: 0.55 + random() * 0.65});
      }
      const bushes = random() < R.double ? 2 : 1;
      for (let n = 0; n < bushes; n++) {
        const t = (n + random()) / bushes;
        const x = p.x + (q.x - p.x) * t + p.ox * (random() - 0.4) * 0.9;
        const z = p.z + (q.z - p.z) * t + p.oz * (random() - 0.4) * 0.9;
        const tint = random();
        found.bushes.push({
          x,
          y: heightAt(g, x, z) + R.bank * 0.35,
          z,
          size: R.bush * tall * (0.85 + random() * 0.4),
          shape: BUSH,
          tint:
            tint < R.gorse
              ? R.gorseColor
              : tint < R.gorse + R.brown
                ? R.brownColor
                : undefined,
        });
      }
    }
  }

  /** A few steps of it: the earth, and the dark mass the bushes grow from. */
  function bank(
    p: Spot,
    q: Spot,
    h0: number,
    h1: number,
    first: boolean,
    last: boolean,
    green: THREE.Color,
  ): void {
    const v = (e: Spot, o: number, y: number): THREE.Vector3 => {
      const x = e.x + e.ox * o;
      const z = e.z + e.oz * o;
      return new THREE.Vector3(x, heightAt(g, x, z) + y, z);
    };
    const w = R.wide / 2;
    const section = (h: number): Array<[number, number]> => [
      [-w, -0.3],
      [-w * 0.72, R.bank],
      [-w * 0.45, R.tall * h],
      [w * 0.45, R.tall * h],
      [w * 0.72, R.bank],
      [w, -0.3],
    ];
    const a = section(h0);
    const c = section(h1);
    for (let k = 0; k + 1 < a.length; k++) {
      const n =
        k === 2
          ? UP
          : {
              x: p.ox * (k < 2 ? -1 : 1),
              y: 0.4,
              z: p.oz * (k < 2 ? -1 : 1),
            };
      b.quad(
        v(p, ...a[k]),
        v(q, ...c[k]),
        v(q, ...c[k + 1]),
        v(p, ...a[k + 1]),
        n,
        k === 0 || k === 4 ? earth : green,
      );
    }
    for (const [on, e, s, way] of [
      [first, p, a, -1],
      [last, q, c, 1],
    ] as const) {
      if (on) {
        const n = {x: e.dx * way, y: 0, z: e.dz * way};
        b.quad(
          v(e, ...s[0]),
          v(e, ...s[1]),
          v(e, ...s[4]),
          v(e, ...s[5]),
          n,
          earth,
        );
        b.quad(
          v(e, ...s[1]),
          v(e, ...s[2]),
          v(e, ...s[3]),
          v(e, ...s[4]),
          n,
          green,
        );
      }
    }
  }

  /** A barred steel gate between two posts, set back from the road, with the
   *  ground in front of it worn to gravel, and rails from the posts over to
   *  where the hedge ends each side, or a car could be driven in beside it. */
  function gate(m: Spot, before: Spot, after: Spot): void {
    const x = m.x + m.ox * R.gateBack;
    const z = m.z + m.oz * R.gateBack;
    const y = heightAt(g, x, z);
    const half = R.gateWide / 2;
    for (const e of [-1, 1]) {
      const px = x + m.dx * e * (half + 0.14);
      const pz = z + m.dz * e * (half + 0.14);
      const py = heightAt(g, px, pz);
      b.box(px, py - 0.4, pz, m.dx, m.dz, 0.18, 0.18, 1.85, timber);
      b.box(
        x + m.dx * e * half,
        y + 0.12,
        z + m.dz * e * half,
        m.dx,
        m.dz,
        0.05,
        0.05,
        1.12,
        steel,
      );
    }
    for (const [e, end] of [
      [-1, before],
      [1, after],
    ] as const) {
      const px = x + m.dx * e * (half + 0.14);
      const pz = z + m.dz * e * (half + 0.14);
      const long = Math.hypot(end.x - px, end.z - pz);
      if (long < 0.35) {
        continue;
      }
      const [mx, mz] = [(px + end.x) / 2, (pz + end.z) / 2];
      const my = heightAt(g, mx, mz);
      const [ux, uz] = [(end.x - px) / long, (end.z - pz) / long];
      for (const up of R.rails) {
        b.box(mx, my + up, mz, ux, uz, long, 0.05, 0.12, timber);
      }
    }
    for (let k = 0; k < R.bars; k++) {
      // Closer together at the bottom, where the lambs are.
      const up = 0.14 + 1.08 * Math.pow(k / (R.bars - 1), 1.25);
      b.box(x, y + up, z, m.dx, m.dz, R.gateWide, 0.035, 0.04, steel);
    }
    b.box(x, y + 0.14, z, m.dx, m.dz, 0.04, 0.03, 1.08, steel);
    // The worn ground, from the edge of the tarmac to a little way inside.
    const from = -(R.verge + R.wide / 2) + 0.05;
    const to = R.gateBack + 1.6;
    const rows = 6;
    const spot = (r: number, e: number): THREE.Vector3 => {
      const o = from + ((to - from) * r) / rows;
      const w = half + 0.1 + (r === 0 ? 0.9 : 0);
      const sx = m.x + m.ox * o + m.dx * e * w;
      const sz = m.z + m.oz * o + m.dz * e * w;
      return new THREE.Vector3(
        sx,
        Math.max(heightAt(g, sx, sz), streets.top(sx, sz)) + 0.05,
        sz,
      );
    };
    for (let r = 0; r < rows; r++) {
      for (const [e0, e1] of [
        [-1, 0],
        [0, 1],
      ]) {
        b.quad(
          spot(r, e0),
          spot(r, e1),
          spot(r + 1, e1),
          spot(r + 1, e0),
          UP,
          gravel,
        );
      }
    }
    found.gates.push({x, z});
  }
  return found;
}

/** A line as spots a set distance apart, each with the way it is going. */
function evenly(
  pts: ReadonlyArray<readonly [number, number]>,
  step: number,
): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  let left = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k];
    const [bx, bz] = pts[k + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.01) {
      continue;
    }
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    for (; left < len; left += step) {
      out.push([ax + dx * left, az + dz * left, dx, dz]);
    }
    left -= len;
  }
  // Turned gradually round a bend, or the hedge on the inside doubles back.
  return out.map(([x, z], k) => {
    const p = out[Math.max(0, k - 1)];
    const q = out[Math.min(out.length - 1, k + 1)];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [x, z, (q[0] - p[0]) / len, (q[1] - p[1]) / len];
  });
}
