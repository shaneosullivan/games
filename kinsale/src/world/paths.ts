import {PATHS} from "../config";
import {ringDistance} from "./ring";
import {BUILDING_KINDS, MapData, ROAD, Shapes} from "./mapData";

/** The way from a road to somebody's front door. */
export interface DoorPath {
  /** Which building it is for. */
  building: number;
  /** The middle of the front wall, and the nearest spot on a road. */
  door: [number, number];
  road: [number, number];
  /** Metres between the wall and the edge of the roadway. */
  gap: number;
  /** Half the width of the front, and the way it runs. */
  half: number;
  along: [number, number];
  /** It has to go through another building, as under an arch. */
  through: boolean;
  /** Where it turns, if it has to go round something. */
  via: [number, number] | null;
}

export interface Ways {
  doors: Array<DoorPath>;
  /** Every wall that looks on to a road close by, not only those with the
   *  door in: the ground between is footpath. */
  walls: Array<DoorPath>;
}

/** Things nobody walks up to the door of. */
const NO_DOOR = new Set(["shed", "ruins", "roof", "greenhouse", "tank"]);

/** Every piece of every road, filed by the square of the map it is in, so
 *  that the nearest to a house is found without reading all of them. */
function filed(
  roads: Shapes,
): (x: number, z: number) => {x: number; z: number; d: number} | null {
  const size = PATHS.longest;
  const squares = new Map<
    string,
    Array<[number, number, number, number, number]>
  >();
  for (let i = 0; i < roads.count; i++) {
    const kind = roads.meta.kind[i];
    if (kind === ROAD.steps) {
      continue;
    }
    const half = PATHS.halfRoad[kind] ?? 1;
    const start = roads.starts[i];
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const [ax, az, bx, bz] = roads.coords.subarray(
        (start + k) * 2,
        (start + k) * 2 + 4,
      );
      for (
        let cx = Math.floor(Math.min(ax, bx) / size);
        cx <= Math.floor(Math.max(ax, bx) / size);
        cx++
      ) {
        for (
          let cz = Math.floor(Math.min(az, bz) / size);
          cz <= Math.floor(Math.max(az, bz) / size);
          cz++
        ) {
          const key = `${cx},${cz}`;
          const list = squares.get(key) ?? [];
          list.push([ax, az, bx, bz, half]);
          squares.set(key, list);
        }
      }
    }
  }
  return (x, z) => {
    let best: {x: number; z: number; d: number} | null = null;
    const cx = Math.floor(x / size);
    const cz = Math.floor(z / size);
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cz - 1; j <= cz + 1; j++) {
        for (const [ax, az, bx, bz, half] of squares.get(`${i},${j}`) ?? []) {
          const len2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
          const t = Math.min(
            1,
            Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2),
          );
          const px = ax + (bx - ax) * t;
          const pz = az + (bz - az) * t;
          const d = Math.hypot(px - x, pz - z) - half;
          if (!best || d < best.d) {
            best = {x: px, z: pz, d};
          }
        }
      }
    }
    return best;
  };
}

/** Whether anybody else's house is on a straight line between two spots. */
function inTheWay(
  map: MapData,
): (self: number, x: number, z: number, tx: number, tz: number) => boolean {
  const size = 30;
  const {buildings} = map;
  const squares = new Map<string, Array<number>>();
  const outline = (i: number): Float32Array =>
    buildings.coords.subarray(
      buildings.starts[i] * 2,
      (buildings.starts[i] + buildings.counts[i]) * 2,
    );
  for (let i = 0; i < buildings.count; i++) {
    const c = outline(i);
    const keys = new Set<string>();
    for (let k = 0; k < c.length; k += 2) {
      for (const [dx, dz] of [
        [0, 0],
        [15, 0],
        [-15, 0],
        [0, 15],
        [0, -15],
      ]) {
        keys.add(
          `${Math.floor((c[k] + dx) / size)},${Math.floor((c[k + 1] + dz) / size)}`,
        );
      }
    }
    for (const key of keys) {
      squares.set(key, [...(squares.get(key) ?? []), i]);
    }
  }
  return (self, x, z, tx, tz) => {
    const steps = Math.ceil(Math.hypot(tx - x, tz - z));
    for (let s = 1; s < steps; s++) {
      const px = x + ((tx - x) * s) / steps;
      const pz = z + ((tz - z) * s) / steps;
      const key = `${Math.floor(px / size)},${Math.floor(pz / size)}`;
      for (const i of squares.get(key) ?? []) {
        if (i !== self && ringDistance(outline(i), px, pz) === 0) {
          return true;
        }
      }
    }
    return false;
  };
}

/** Finds one bend that gets a path past whatever is in its way, if any does:
 *  the shortest of those that turn within `PATHS.bend` metres of the door. */
function goRound(way: DoorPath, blocked: ReturnType<typeof inTheWay>): void {
  const [x, z] = way.door;
  const [tx, tz] = way.road;
  let shortest = Infinity;
  for (let r = 3; r <= PATHS.bend; r += 3) {
    for (let a = 0; a < 24; a++) {
      const vx = x + Math.cos((a / 12) * Math.PI) * r;
      const vz = z + Math.sin((a / 12) * Math.PI) * r;
      const long = r + Math.hypot(tx - vx, tz - vz);
      if (
        long < shortest &&
        !blocked(way.building, x, z, vx, vz) &&
        // Nor back through the house it is leaving.
        !blocked(-1, vx, vz, tx, tz)
      ) {
        shortest = long;
        way.via = [vx, vz];
      }
    }
  }
  way.through = way.via === null;
}

/**
 * The map draws the houses and the roads, and leaves out what joins them. So
 * that nobody has to cross a field to get home, every building somebody would
 * walk into is given the shortest way from its front wall to a road, lane or
 * footpath. Those further off than anybody would build a drive are left out.
 */
export function doorPaths(map: MapData): Array<DoorPath> {
  return waysIn(map).doors;
}

const known = new WeakMap<MapData, Ways>();

/** As `doorPaths`, with the rest of the walls. Worked out once. */
export function waysIn(map: MapData): Ways {
  const had = known.get(map);
  if (had) {
    return had;
  }
  const nearest = filed(map.roads);
  const {buildings} = map;
  const paths: Array<DoorPath> = [];
  const walls: Array<DoorPath> = [];
  const blocked = inTheWay(map);
  for (let i = 0; i < buildings.count; i++) {
    if (NO_DOOR.has(BUILDING_KINDS[buildings.meta.kind[i]] ?? "")) {
      continue;
    }
    const start = buildings.starts[i];
    const n = buildings.counts[i];
    const front = map.fronts[i];
    const ways: Array<{score: number; way: DoorPath}> = [];
    for (let k = 0; k < n; k++) {
      const ax = buildings.coords[(start + k) * 2];
      const az = buildings.coords[(start + k) * 2 + 1];
      const bx = buildings.coords[(start + ((k + 1) % n)) * 2];
      const bz = buildings.coords[(start + ((k + 1) % n)) * 2 + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 2) {
        continue;
      }
      const x = (ax + bx) / 2;
      const z = (az + bz) / 2;
      const road = nearest(x, z);
      if (!road || road.d > PATHS.longest) {
        continue;
      }
      ways.push({
        // The wall the map builder found facing the street, or failing that
        // the one nearest a road.
        score: front ? Math.hypot(front[0] - x, front[1] - z) : road.d,
        way: {
          building: i,
          door: [x, z],
          road: [road.x, road.z],
          gap: road.d,
          half: len / 2,
          along: [(bx - ax) / len, (bz - az) / len],
          through: blocked(i, x, z, road.x, road.z),
          via: null,
        },
      });
      const {way} = ways[ways.length - 1];
      const lean =
        (way.along[0] * (road.x - x) + way.along[1] * (road.z - z)) /
        Math.max(0.1, Math.hypot(road.x - x, road.z - z));
      if (road.d < PATHS.pavedTo && Math.abs(lean) < 0.4 && !way.through) {
        walls.push(way);
      }
    }
    // The likeliest wall, unless the way from it is through the house next
    // door and there is another it is not.
    ways.sort((p, q) => p.score - q.score);
    const best = ways.find(w => !w.way.through) ?? ways[0];
    if (best) {
      if (best.way.through) {
        goRound(best.way, blocked);
      }
      paths.push(best.way);
    }
  }
  const all = {doors: paths, walls};
  known.set(map, all);
  return all;
}
