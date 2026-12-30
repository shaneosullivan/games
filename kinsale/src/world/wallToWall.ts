import {STREETS} from "../config";
import type {MapData} from "./mapData";

/**
 * Streets that are measured from their walls inwards.
 *
 * Most are laid by the middle line that the map gives them, at a width for
 * their kind, and the pavement is whatever is left. But that line can be two
 * metres off the middle, and then one side has a pavement as wide as a square.
 * These have a path of a set width along each wall, as they really do, and the
 * road is the rest.
 */
const NO_NAME = 0xffff;

type Side = 1 | -1;

/** How far it is from a spot to the first wall, going one way. */
function toWall(
  map: MapData,
  x: number,
  z: number,
  dx: number,
  dz: number,
): number {
  const {coords: c, starts, counts, count} = map.buildings;
  const {far} = STREETS.fromWalls;
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const s = starts[i] * 2;
    // Whole buildings are nowhere near: no more than a look at one corner.
    if (Math.abs(c[s] - x) > 80 || Math.abs(c[s + 1] - z) > 80) {
      continue;
    }
    const n = counts[i] * 2;
    for (let k = 0; k < n; k += 2) {
      const q = (k + 2) % n;
      const ex = c[s + q] - c[s + k];
      const ez = c[s + q + 1] - c[s + k + 1];
      const turn = dx * ez - dz * ex;
      if (Math.abs(turn) < 1e-6) {
        continue;
      }
      const ax = c[s + k] - x;
      const az = c[s + k + 1] - z;
      const to = (ax * ez - az * ex) / turn;
      const on = (ax * dz - az * dx) / turn;
      if (to > 0 && to < far && on >= 0 && on <= 1) {
        best = Math.min(best, to);
      }
    }
  }
  return best;
}

export interface Front {
  /** Half the width of the road, and how far its middle is off the line, to
   *  the side that is 1. */
  half: number;
  off: number;
}

/** How wide the road is at a spot on one of those streets, and where its
 *  middle is: or nothing, if there is not a wall on both sides. */
export function betweenWalls(
  map: MapData,
  name: string,
  x: number,
  z: number,
  ux: number,
  uz: number,
): Front | null {
  const street = STREETS.fromWalls.streets.find(s => s.road === name);
  if (!street) {
    return null;
  }
  const {share, most} = STREETS.fromWalls;
  const wall = (side: Side): number => toWall(map, x, z, -uz * side, ux * side);
  const left = wall(-1);
  const right = wall(1);
  const wide = left + right;
  if (wide === Infinity) {
    return null;
  }
  // Where it is narrow the paths are too, or there would be no road.
  const kerb = (to: number, path: number): number =>
    to - Math.min(path, wide * share);
  const a = kerb(left, street.paths[0]);
  const b = kerb(right, street.paths[1]);
  return {half: Math.min(most, (a + b) / 2), off: (b - a) / 2};
}

/** Puts the line of each of those streets down the real middle of it, along
 *  with the end of any road that meets it. */
export function centreStreets(map: MapData): void {
  const {roads} = map;
  const c = roads.coords;
  const moved = new Map<string, [number, number]>();
  for (let i = 0; i < roads.count; i++) {
    const called = roads.meta.name[i];
    const name = called === NO_NAME ? "" : map.names[called];
    if (!STREETS.fromWalls.streets.some(s => s.road === name)) {
      continue;
    }
    const s = roads.starts[i] * 2;
    const n = roads.counts[i];
    for (let k = 0; k < n; k++) {
      const p = s + k * 2;
      const a = s + Math.max(0, k - 1) * 2;
      const b = s + Math.min(n - 1, k + 1) * 2;
      const long = Math.hypot(c[b] - c[a], c[b + 1] - c[a + 1]) || 1;
      const ux = (c[b] - c[a]) / long;
      const uz = (c[b + 1] - c[a + 1]) / long;
      const front = betweenWalls(map, name, c[p], c[p + 1], ux, uz);
      if (front) {
        moved.set(`${c[p]},${c[p + 1]}`, [
          c[p] - uz * front.off,
          c[p + 1] + ux * front.off,
        ]);
      }
    }
  }
  for (let p = 0; p < c.length; p += 2) {
    const to = moved.get(`${c[p]},${c[p + 1]}`);
    if (to) {
      [c[p], c[p + 1]] = to;
    }
  }
}
