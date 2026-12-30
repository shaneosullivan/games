import {NEW_ROAD, ROADS} from "../config";
import {rng} from "../render/builder";
import {Grid, MapData, heightAt} from "./mapData";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";

// Where things are along New Road, by SuperValu and the fire station: the
// ground there and what grows on it. What is built is in newRoad.ts. This is
// apart from it because the ground is worked out in the bake, which has no
// use for shapes.

/** A place so far up the road and so far off to the right of it. */
export function spot(u: number, v: number): [number, number] {
  const {origin, along} = NEW_ROAD;
  return [
    origin[0] + along[0] * u - along[1] * v,
    origin[1] + along[1] * u + along[0] * v,
  ];
}

/** How far to the right the middle of the road is, so far up it. */
export function middleAt(u: number): number {
  const {middle} = NEW_ROAD;
  let k = 0;
  while (k + 2 < middle.length && u > middle[k + 1][0]) {
    k++;
  }
  const [[a, p], [b, q]] = [middle[k], middle[k + 1]];
  return p + ((q - p) * (u - a)) / (b - a);
}

/** Whether a spot is beside this stretch of it, near enough to be a hedge. */
export function byNewRoad(x: number, z: number): boolean {
  const {origin, along, middle} = NEW_ROAD;
  const [dx, dz] = [x - origin[0], z - origin[1]];
  const u = dx * along[0] + dz * along[1];
  return (
    u > middle[0][0] &&
    u < middle[middle.length - 1][0] &&
    Math.abs(dz * along[0] - dx * along[1] - middleAt(u)) < 9
  );
}

const ease = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Brings the car parks and the fire station's yard up to the road. */
export function levelNewRoad(map: MapData, smooth: Grid): void {
  const {origin, along, level} = NEW_ROAD;
  const {from, to, under, ends, field, steep} = level;
  const g = map.ground;
  const was: Grid = {...g, h: g.h.slice()};
  for (let n = 0; n < g.h.length; n++) {
    const x = g.x0 + (n % g.width) * g.cell - origin[0];
    const z = g.z0 + Math.floor(n / g.width) * g.cell - origin[1];
    const u = x * along[0] + z * along[1];
    const off = z * along[0] - x * along[1] - middleAt(u);
    if (u < ends[0] || u > ends[3] || off < from || off > field[1]) {
      continue;
    }
    const road = spot(u, middleAt(u));
    const yard = heightAt(smooth, road[0], road[1]) + ROADS.lift - under;
    // By the shop Barrack Hill comes closer, and the bank has less room.
    const far = field[0] + (field[1] - field[0]) * ease(0, 45, u);
    let y = yard;
    if (off > to) {
      if (off > far) {
        continue;
      }
      const top = spot(u, middleAt(u) + far);
      const share = ((off - to) / (far - to)) ** steep;
      y = yard + (heightAt(was, top[0], top[1]) - yard) * share;
      y = Math.max(y, g.h[n]);
    }
    const keep = ease(ends[0], ends[1], u) * (1 - ease(ends[2], ends[3], u));
    g.h[n] += (y - g.h[n]) * keep;
  }
}

/** The trees and bushes round the walls. */
export function newRoadPlants(streets: Streets): Array<Plant> {
  const out: Array<Plant> = [];
  const random = rng(6051);
  const add = (
    u: number,
    v: number,
    size: number,
    shape: number,
    tint?: number,
  ): void => {
    const [x, z] = spot(u, v);
    out.push({x, y: streets.top(x, z) - 0.15, z, size, shape, tint});
  };
  for (const [u, v, size, shape, tint] of NEW_ROAD.trees) {
    add(u, v, size, shape, tint || undefined);
  }
  for (const [u0, v0, u1, v1, count, size] of NEW_ROAD.bushes) {
    for (let k = 0; k < count; k++) {
      const t = (k + random()) / count;
      const v = v0 + (v1 - v0) * t + (random() - 0.5) * 0.8;
      add(u0 + (u1 - u0) * t, v, size * (0.75 + random() * 0.5), BUSH);
    }
  }
  // Small shrubs in the trough along the foot of the shop.
  const {left, right, trough} = NEW_ROAD.shop;
  for (let t = trough.from; t < trough.to; t += trough.every) {
    const v = left[1] + (right[1] - left[1]) * t - trough.out;
    add(left[0] + (right[0] - left[0]) * t, v, trough.size, BUSH, 0x7f9a3c);
    out[out.length - 1].y += trough.tall + 0.1;
  }
  return out;
}
