import {PATHS} from "../config";
import {ringDistance} from "./ring";
import {BUILDING_KINDS, MapData, ROAD, Shapes} from "./mapData";
import {packRows, unpackRows} from "./pack";

/** The way from a road to somebody's front door. */
export interface DoorPath {
  /** Which building it is for. */
  building: number;
  /** Which of its walls, by the corner it starts from. */
  wall: number;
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
          const d = Math.sqrt((px - x) ** 2 + (pz - z) ** 2) - half;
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

/** The middle of a building's wall, half its length, and the way it runs. */
function wallOf(
  map: MapData,
  building: number,
  wall: number,
): Pick<DoorPath, "door" | "half" | "along"> {
  const {starts, counts, coords} = map.buildings;
  const a = (starts[building] + wall) * 2;
  const b = (starts[building] + ((wall + 1) % counts[building])) * 2;
  const dx = coords[b] - coords[a];
  const dz = coords[b + 1] - coords[a + 1];
  const len = Math.hypot(dx, dz);
  return {
    door: [(coords[a] + coords[b]) / 2, (coords[a + 1] + coords[b + 1]) / 2],
    half: len / 2,
    along: [dx / len, dz / len],
  };
}

/** Which list a way is in, and whether it is through something or round it. */
const IS = {door: 1, wall: 2, through: 4, round: 8};

/** Everything `waysIn` finds, to be read back by `knowWays`. */
export function packWays(map: MapData): Uint8Array {
  const {doors, walls} = waysIn(map);
  const isDoor = new Set(doors);
  const isWall = new Set(walls);
  const all = [...new Set([...doors, ...walls])].sort(
    (p, q) => p.building - q.building || p.wall - q.wall,
  );
  const cm = (v: number): number => Math.round(v * 100);
  return packRows(
    all.map(w => [
      w.building,
      w.wall,
      (isDoor.has(w) ? IS.door : 0) |
        (isWall.has(w) ? IS.wall : 0) |
        (w.through ? IS.through : 0) |
        (w.via ? IS.round : 0),
      // From the door, which is a smaller number than where it is.
      cm(w.road[0] - w.door[0]),
      cm(w.road[1] - w.door[1]),
      cm(w.gap),
      w.via ? cm(w.via[0] - w.door[0]) : 0,
      w.via ? cm(w.via[1] - w.door[1]) : 0,
    ]),
  );
}

export function knowWays(map: MapData, packed: Uint8Array): void {
  const ways: Ways = {doors: [], walls: []};
  for (const r of unpackRows(packed)) {
    const [building, wall, is, rx, rz, gap, vx, vz] = r;
    const at = wallOf(map, building, wall);
    const [x, z] = at.door;
    const way: DoorPath = {
      building,
      wall,
      ...at,
      road: [x + rx / 100, z + rz / 100],
      gap: gap / 100,
      through: (is & IS.through) !== 0,
      via: is & IS.round ? [x + vx / 100, z + vz / 100] : null,
    };
    if (is & IS.door) {
      ways.doors.push(way);
    }
    if (is & IS.wall) {
      ways.walls.push(way);
    }
  }
  known.set(map, ways);
}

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
    const n = buildings.counts[i];
    const front = map.fronts[i];
    const ways: Array<{score: number; way: DoorPath}> = [];
    for (let k = 0; k < n; k++) {
      const wall = wallOf(map, i, k);
      if (wall.half < 1) {
        continue;
      }
      const [x, z] = wall.door;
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
          wall: k,
          ...wall,
          road: [road.x, road.z],
          gap: road.d,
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
