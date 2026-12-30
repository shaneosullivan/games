import {PARKING, ROADS} from "../config";
import {AREA_KINDS, Grid, MapData, heightAt} from "./mapData";
import {ringDistance} from "./ring";

// A car park is one flat piece of tarmac. The map has the lanes through it as
// roads like any other, and a road stands over the ground beside it: here they
// are only where no bays are painted.

const PARKED = AREA_KINDS.indexOf("parking");
const LANE = 4;

/** Says how far a spot is from any car park, as a share of `PARKING.nears`:
 *  0 is in one, and 1 is that far off or further. */
export function carParks(map: MapData): (x: number, z: number) => number {
  const {areas} = map;
  const all: Array<{
    ring: ArrayLike<number>;
    x0: number;
    z0: number;
    x1: number;
    z1: number;
  }> = [];
  for (let i = 0; i < areas.count; i++) {
    if (areas.meta.kind[i] !== PARKED) {
      continue;
    }
    const from = areas.starts[i] * 2;
    const ring = areas.coords.subarray(from, from + areas.counts[i] * 2);
    const box = {
      ring,
      x0: Infinity,
      z0: Infinity,
      x1: -Infinity,
      z1: -Infinity,
    };
    for (let k = 0; k < ring.length; k += 2) {
      box.x0 = Math.min(box.x0, ring[k]);
      box.x1 = Math.max(box.x1, ring[k]);
      box.z0 = Math.min(box.z0, ring[k + 1]);
      box.z1 = Math.max(box.z1, ring[k + 1]);
    }
    all.push(box);
  }
  const {nears} = PARKING;
  return (x, z) => {
    let best = nears;
    for (const {ring, x0, z0, x1, z1} of all) {
      if (
        x > x0 - nears &&
        x < x1 + nears &&
        z > z0 - nears &&
        z < z1 + nears
      ) {
        best = Math.min(best, ringDistance(ring, x, z));
      }
    }
    return best / nears;
  };
}

/** How far a spot is from a stretch of road; and what share of the way along it
 *  is nearest, in `along`. */
let along = 0;
const offStretch = (
  c: ArrayLike<number>,
  at: number,
  x: number,
  z: number,
): number => {
  const dx = c[at + 2] - c[at];
  const dz = c[at + 3] - c[at + 1];
  const t = Math.min(
    1,
    Math.max(
      0,
      ((x - c[at]) * dx + (z - c[at + 1]) * dz) / (dx * dx + dz * dz || 1),
    ),
  );
  along = t;
  const ex = c[at] + dx * t - x;
  const ez = c[at + 1] + dz * t - z;
  return Math.sqrt(ex * ex + ez * ez);
};

/** Says whether a spot is on a lane, for the bays to be kept off it. Only those
 *  that go near a box are looked at. */
export function lanesIn(
  map: MapData,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): (x: number, z: number) => boolean {
  const {roads} = map;
  const near: Array<number> = [];
  for (let i = 0; i < roads.count; i++) {
    if (roads.meta.kind[i] !== LANE) {
      continue;
    }
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const at = (roads.starts[i] + k) * 2;
      const [ax, az, bx, bz] = roads.coords.subarray(at, at + 4);
      if (
        Math.max(ax, bx) > x0 - PARKING.clear &&
        Math.min(ax, bx) < x1 + PARKING.clear &&
        Math.max(az, bz) > z0 - PARKING.clear &&
        Math.min(az, bz) < z1 + PARKING.clear
      ) {
        near.push(at);
      }
    }
  }
  return (x, z) =>
    near.some(at => offStretch(roads.coords, at, x, z) < PARKING.clear);
}

/** Lays the one the kart is in as a single slope: the survey, and every lane
 *  that was levelled across it, had left it in humps. */
export function levelCarPark(map: MapData, smooth: Grid): void {
  const {areas, roads, ground: g} = map;
  const {at, from, beside, under, fade} = PARKING.level;
  let ring: Float32Array | null = null;
  for (let i = 0; i < areas.count; i++) {
    const start = areas.starts[i] * 2;
    const c = areas.coords.subarray(start, start + areas.counts[i] * 2);
    if (areas.meta.kind[i] === PARKED && ringDistance(c, at[0], at[1]) === 0) {
      ring = c as Float32Array;
    }
  }
  if (!ring) {
    return;
  }
  /** How far off the edge of the nearest road a spot is, and how high that is:
   *  by the middle of it, as a road is level from side to side. */
  const nearest = (x: number, z: number): {off: number; road: number} => {
    let off = Infinity;
    let road = 0;
    for (let i = 0; i < roads.count; i++) {
      const kind = roads.meta.kind[i];
      if (kind >= LANE) {
        continue;
      }
      for (let k = 0; k + 1 < roads.counts[i]; k++) {
        const p = (roads.starts[i] + k) * 2;
        const c = roads.coords;
        const d = offStretch(c, p, x, z) - ROADS.widths[kind] / 2;
        if (d < off) {
          off = d;
          road = heightAt(
            smooth,
            c[p] + (c[p + 2] - c[p]) * along,
            c[p + 1] + (c[p + 3] - c[p + 1]) * along,
          );
        }
      }
    }
    return {off, road: road + ROADS.lift - under};
  };
  const posts: Array<{
    n: number;
    x: number;
    z: number;
    off: number;
    road: number;
    d: number;
  }> = [];
  for (let n = 0; n < g.h.length; n++) {
    const x = g.x0 + (n % g.width) * g.cell;
    const z = g.z0 + Math.floor(n / g.width) * g.cell;
    // The shore keeps its shape.
    if (
      Math.abs(x - at[0]) > 120 ||
      Math.abs(z - at[1]) > 120 ||
      g.h[n] < ROADS.gradeAbove
    ) {
      continue;
    }
    const d = ringDistance(ring, x, z);
    if (d < fade) {
      posts.push({n, x, z, d, ...nearest(x, z)});
    }
  }
  // The flat slope that is nearest to all of it as it was.
  let [xx, xz, zz, xy, zy, mx, mz, my, count] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const open = posts.filter(p => p.d === 0 && p.off > from);
  for (const {n, x, z} of open) {
    mx += x;
    mz += z;
    my += g.h[n];
    count++;
  }
  if (count < 3) {
    return;
  }
  mx /= count;
  mz /= count;
  my /= count;
  for (const {n, x, z} of open) {
    const [dx, dz, dy] = [x - mx, z - mz, g.h[n] - my];
    xx += dx * dx;
    xz += dx * dz;
    zz += dz * dz;
    xy += dx * dy;
    zy += dz * dy;
  }
  const size = xx * zz - xz * xz || 1;
  const east = (xy * zz - zy * xz) / size;
  const south = (zy * xx - xy * xz) / size;
  const ease = (t: number): number => {
    const k = Math.min(1, Math.max(0, t));
    return k * k * (3 - 2 * k);
  };
  for (const {n, x, z, d, off, road} of posts) {
    const flat = my + east * (x - mx) + south * (z - mz);
    const down = ease((off - beside) / (from - beside));
    const y = road + (flat - road) * down;
    // Up to the road all the way across to it, whoever's ground that is.
    g.h[n] = y + (g.h[n] - y) * (off < beside ? 0 : ease(d / fade));
  }
}
