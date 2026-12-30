import {DROP_WALLS, FARM_GATE, GREEN, ROAD_WALLS, ROADSIDE} from "../config";
import {breathe} from "../core/breathe";
import {MeshBuilder, Paint, rng} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {lowWalls} from "./lowWalls";
import {MapData, ROAD, heightAt} from "./mapData";
import {railing, wallAlong} from "./planting";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";

// The stone walls along Compass Hill and Winter's Hill. The map has none of
// them, so each stretch is listed in ROAD_WALLS by the road it runs beside,
// as walked in Street View, and set out here along the edge of that road. It
// stops by itself for a house on the line of it, a side road or a drive.

type Pair = readonly [number, number];

/** Where a pavement beside a wall is looked for, metres from the line of it. */
const BESIDE = [-0.6, 0.6].flatMap((d): Array<Pair> => [
  [d, 0],
  [0, d],
]);

export interface RoadWall {
  /** Where it starts and stops, on the road or near it, x and z; and which
   *  side it is on, going that way. */
  from: Pair;
  to: Pair;
  side: "left" | "right";
  face: "rubble" | "slate" | "sand" | "white" | "cement";
  tall: number;
  /** Metres back from the edge of the road, if it is not right on it. */
  back?: number;
  /** A clipped hedge on top, this much taller. */
  hedge?: number;
  /** How much of its length has ivy hanging over the top, of 1. */
  ivy?: number;
  /** Ivy down the whole front of it and heaped along the top: how many rows
   *  of it, one over the other. */
  cover?: number;
  /** Iron railings on top, this tall. */
  rail?: number;
}

/** A stretch of wall with nothing breaking it, and which wall it is of. */
export interface WallRun {
  wall: RoadWall | null;
  line: Array<[number, number]>;
}

/** The road running from near one spot to near another. */
function roadBetween(map: MapData, a: Pair, b: Pair): Array<Pair> {
  const {roads} = map;
  let best: Array<Pair> = [];
  let least = Infinity;
  for (let i = 0; i < roads.count; i++) {
    if (roads.meta.kind[i] > ROAD.service) {
      continue;
    }
    const s = roads.starts[i];
    const pts = Array.from({length: roads.counts[i]}, (_, k): Pair => [
      roads.coords[(s + k) * 2],
      roads.coords[(s + k) * 2 + 1],
    ]);
    const far = nearest(pts, a).d + nearest(pts, b).d;
    if (far < least) {
      least = far;
      best = pts;
    }
  }
  return least < ROAD_WALLS.reach ? best : [];
}

/** How far along a line the nearest spot to a point is, and how far off. */
function nearest(line: ReadonlyArray<Pair>, p: Pair): {s: number; d: number} {
  const best = {s: 0, d: Infinity};
  let gone = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k];
    const dx = line[k + 1][0] - ax;
    const dz = line[k + 1][1] - az;
    const len = Math.hypot(dx, dz) || 1e-6;
    const t = Math.min(
      1,
      Math.max(0, ((p[0] - ax) * dx + (p[1] - az) * dz) / (len * len)),
    );
    const d = Math.hypot(ax + dx * t - p[0], az + dz * t - p[1]);
    if (d < best.d) {
      best.d = d;
      best.s = gone + len * t;
    }
    gone += len;
  }
  return best;
}

/** The spot so far along a line, and the way the line is going there. */
function spotAt(
  line: ReadonlyArray<Pair>,
  s: number,
): {x: number; z: number; dx: number; dz: number} {
  let left = s;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k];
    const dx = line[k + 1][0] - ax;
    const dz = line[k + 1][1] - az;
    const len = Math.hypot(dx, dz) || 1e-6;
    if (left <= len || k + 2 === line.length) {
      const t = left / len;
      return {x: ax + dx * t, z: az + dz * t, dx: dx / len, dz: dz / len};
    }
    left -= len;
  }
  return {x: 0, z: 0, dx: 1, dz: 0};
}

/** Every stretch of these walls, broken where something is in the way. */
export function roadWallRuns(map: MapData, streets: Streets): Array<WallRun> {
  const W = ROAD_WALLS;
  const runs: Array<WallRun> = [];
  const {buildings} = map;
  const blocked = (x: number, z: number): boolean => {
    for (let i = 0; i < buildings.count; i++) {
      const s = buildings.starts[i];
      const n = buildings.counts[i];
      const c = buildings.coords;
      if (Math.abs(c[s * 2] - x) > 80 || Math.abs(c[s * 2 + 1] - z) > 80) {
        continue;
      }
      let inside = false;
      for (let k = 0, j = n - 1; k < n; j = k++) {
        const ax = c[(s + k) * 2];
        const az = c[(s + k) * 2 + 1];
        const bx = c[(s + j) * 2];
        const bz = c[(s + j) * 2 + 1];
        if (
          nearest(
            [
              [ax, az],
              [bx, bz],
            ],
            [x, z],
          ).d < W.offHouse
        ) {
          return true;
        }
        if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) {
          inside = !inside;
        }
      }
      if (inside) {
        return true;
      }
    }
    return false;
  };
  for (const wall of W.list) {
    const road = roadBetween(map, wall.from, wall.to);
    if (road.length === 0) {
      continue;
    }
    const a = nearest(road, wall.from).s;
    const b = nearest(road, wall.to).s;
    const way = b > a ? 1 : -1;
    // Left of someone walking it, with z running south.
    const hand = (wall.side === "left" ? 1 : -1) * way;
    let line: Array<[number, number]> = [];
    const done = (): void => {
      if (line.length > 2) {
        runs.push({wall, line});
      }
      line = [];
    };
    const steps = Math.ceil(Math.abs(b - a) / W.step);
    for (let k = 0; k <= steps; k++) {
      const p = spotAt(road, a + ((b - a) * k) / steps);
      const ox = p.dz * hand;
      const oz = -p.dx * hand;
      let off = -1;
      for (let o = W.nearest; o < W.furthest; o += 0.1) {
        const s = streets.at(p.x + ox * o, p.z + oz * o);
        if (!s || s.d > s.pave + W.clear) {
          off = o;
          break;
        }
      }
      if (off < 0) {
        done();
        continue;
      }
      off += wall.back ?? 0;
      const x = p.x + ox * off;
      const z = p.z + oz * off;
      const s = streets.at(x, z);
      if ((s && s.d < s.pave) || blocked(x, z)) {
        done();
        continue;
      }
      line.push([x, z]);
    }
    done();
  }
  for (const line of FARM_GATE.walls) {
    runs.push({wall: null, line: line.map(([x, z]) => [x, z])});
  }
  return runs;
}

/** Whether a road, by where it ends, is one with open grass beside it. */
export function openRoad(pts: ReadonlyArray<Pair>): boolean {
  return ROADSIDE.openRoads.some(([x, z]) =>
    [pts[0], pts[pts.length - 1]].some(p => Math.hypot(p[0] - x, p[1] - z) < 6),
  );
}

/** Builds them, and hands back whatever is growing over them. */
export async function drawRoadWalls(
  map: MapData,
  streets: Streets,
  runs: ReadonlyArray<WallRun>,
  b: MeshBuilder,
): Promise<Array<Plant>> {
  const W = ROAD_WALLS;
  const random = rng(3391);
  const found: Array<Plant> = [];
  const leaf = new Paint(GREEN.hedge.color, LAYER.foliage);
  const ivy = new Paint(W.ivy, LAYER.foliage);
  // One at the top of a drop goes by the pavement it is beside. Stood on the
  // ground at its own foot, it would be down there with its top at your shoes.
  const lie = (x: number, z: number): number => {
    let y = Math.max(heightAt(map.ground, x, z), streets.top(x, z));
    for (const [dx, dz] of BESIDE) {
      const at = streets.at(x + dx, z + dz);
      if (at && at.d < at.pave) {
        y = Math.max(y, streets.top(x + dx, z + dz));
      }
    }
    return y;
  };
  for (const {wall, line} of runs) {
    if (!wall) {
      continue;
    }
    await breathe();
    const f = W.faces[wall.face];
    wallAlong(
      b,
      line,
      lie,
      wall.tall,
      f.thick,
      new Paint(f.color, f.layer),
      f.coping === null ? null : new Paint(f.coping, LAYER.concrete),
      DROP_WALLS.deep,
    );
    for (let k = 0; k + 1 < line.length; k++) {
      // The deepest are too tall, from below, to be found as walls.
      const [[ax, az], [bx, bz]] = [line[k], line[k + 1]];
      const y = Math.max(lie(ax, az), lie(bx, bz));
      if (y - heightAt(map.ground, ax, az) > 1) {
        lowWalls.add(ax, az, bx, bz, y + wall.tall);
      }
    }
    const above =
      (up: number) =>
      (x: number, z: number): number =>
        lie(x, z) + up;
    if (wall.hedge) {
      // The bottom of it is down inside the wall, so no light shows between.
      wallAlong(
        b,
        line,
        above(wall.tall),
        wall.hedge,
        f.thick - 0.04,
        leaf,
        null,
      );
    }
    if (wall.rail) {
      railing(b, line, above(wall.tall), "white", wall.rail);
    }
    if (wall.cover) {
      const rows = wall.cover;
      for (let k = 0; k + 1 < line.length; k++) {
        const [ax, az] = line[k];
        const [bx, bz] = line[k + 1];
        const len = Math.hypot(bx - ax, bz - az) || 1;
        for (let r = 0; r <= rows; r++) {
          const t = random();
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          // The road is a step to one side of the line: whichever is nearer.
          const [ox, oz] = [-(bz - az) / len, (bx - ax) / len];
          const near = (s: number): number =>
            streets.at(x + ox * s, z + oz * s)?.d ?? Infinity;
          const way = near(0.5) < near(-0.5) ? 1 : -1;
          const out = (r === rows ? -0.3 : 0.15) * way;
          found.push({
            x: x + ox * out,
            y: lie(x, z) + (wall.tall * r) / rows - 0.15,
            z: z + oz * out,
            size: (r === rows ? 0.55 : 0.32) + random() * 0.2,
            shape: BUSH,
          });
        }
      }
    }
    if (wall.ivy) {
      let k = 0;
      while (k + 2 < line.length) {
        const long = 2 + Math.floor(random() * 6);
        const piece = line.slice(k, k + long + 1);
        if (random() < wall.ivy && piece.length > 1) {
          // How far down the face it has got: 0.8 m is what wallAlong puts
          // below its own foot.
          const down = random() * 0.5;
          wallAlong(
            b,
            piece,
            above(wall.tall - down),
            down + 0.12,
            f.thick + 0.12,
            ivy,
            null,
            wall.tall < W.low ? 0 : undefined,
          );
          for (const [x, z] of piece) {
            const y = lie(x, z) + wall.tall - 0.12;
            const size = 0.13 + random() * 0.14;
            found.push({x, y, z, size, shape: BUSH});
          }
        }
        k += long;
      }
    }
  }
  return found;
}
