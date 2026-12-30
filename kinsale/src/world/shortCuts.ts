import {RoadGraph} from "../core/roadGraph";
import type {Cut} from "../core/roadGraph";
import {breathe} from "../core/breathe";
import {SHORT_CUTS, SWIMS} from "../config";
import {MapData, heightAt, inGround} from "./mapData";

// Where the road goes a long way round and there is open ground between, the
// way across it: links to add to the graph of the roads. Worked out in the
// bake, as there are tens of thousands of places to look.
//
// These only go by the map, which has no garden walls that anybody can see
// over. Whoever takes one feels out the ground as they go (`longRoute` in
// core/route.ts), and it is not taken again if it turns out to be shut.

export async function findShortCuts(map: MapData): Promise<Array<Cut>> {
  const C = SHORT_CUTS;
  const graph = new RoadGraph(map.roads, []);
  const built = houses(map);
  // One junction in each square will do: the ones beside it are a few steps
  // down the road.
  const squares = new Map<string, number>();
  graph.nodes.forEach(({x, z}, n) => {
    const key = `${Math.floor(x / C.every)},${Math.floor(z / C.every)}`;
    const had = squares.get(key);
    const better =
      had === undefined ||
      graph.nodes[n].links.length > graph.nodes[had].links.length;
    if (better && inGround(map.ground, x, z)) {
      squares.set(key, n);
    }
  });
  const from = [...squares.values()];
  const pairs: Array<[number, number, number]> = [];
  for (let i = 0; i < from.length; i++) {
    const p = graph.nodes[from[i]];
    for (let j = i + 1; j < from.length; j++) {
      const q = graph.nodes[from[j]];
      const [dx, dz] = [q.x - p.x, q.z - p.z];
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d >= C.shortest && d <= C.longest) {
        pairs.push([from[i], from[j], d]);
      }
    }
  }
  // The short ones first, so that a long one is only added if they and the
  // roads between them do not already do.
  pairs.sort((p, q) => p[2] - q[2] || p[0] - q[0] || p[1] - q[1]);
  const cuts: Array<Cut> = [];
  for (let k = 0; k < pairs.length; k++) {
    const [a, b, d] = pairs[k];
    if (graph.within(a, b, d * C.round)) {
      continue;
    }
    if (clear(map, built, graph.nodes[a], graph.nodes[b], d)) {
      cuts.push([a, b, false]);
      graph.cut(a, b);
    }
    if (k % 500 === 0) {
      await breathe();
    }
  }
  await findSwims(map, graph, built, cuts);
  return cuts;
}

/** Adds the ways over the water, for a horse and for anybody who cannot fly:
 *  only those that are a good deal quicker than going round by the bridge. */
async function findSwims(
  map: MapData,
  graph: RoadGraph,
  built: (x: number, z: number) => boolean,
  cuts: Array<Cut>,
): Promise<void> {
  const S = SWIMS;
  const squares = new Map<string, number>();
  graph.nodes.forEach(({x, z}, n) => {
    if (!inGround(map.ground, x, z) || heightAt(map.ground, x, z) < S.dry) {
      return;
    }
    // Somewhere with the water in reach.
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const [wx, wz] = [x + Math.cos(a) * S.land, z + Math.sin(a) * S.land];
      if (inGround(map.ground, wx, wz) && heightAt(map.ground, wx, wz) < 0) {
        const key = `${Math.floor(x / S.every)},${Math.floor(z / S.every)}`;
        if (!squares.has(key)) {
          squares.set(key, n);
        }
        return;
      }
    }
  });
  const from = [...squares.values()];
  const pairs: Array<[number, number, number]> = [];
  for (let i = 0; i < from.length; i++) {
    const p = graph.nodes[from[i]];
    for (let j = i + 1; j < from.length; j++) {
      const q = graph.nodes[from[j]];
      const d = Math.sqrt((q.x - p.x) ** 2 + (q.z - p.z) ** 2);
      if (d <= S.longest && swimmable(map, built, p, q, d)) {
        pairs.push([from[i], from[j], d]);
      }
    }
    await breathe();
  }
  pairs.sort((p, q) => p[2] - q[2] || p[0] - q[0] || p[1] - q[1]);
  for (let k = 0; k < pairs.length; k++) {
    const [a, b, d] = pairs[k];
    if (!graph.within(a, b, d * S.slower, S.slower)) {
      cuts.push([a, b, true]);
      graph.cut(a, b, true);
    }
    if (k % 50 === 0) {
      await breathe();
    }
  }
}

/** Whether it is down one bank, across one piece of water and up the other,
 *  and neither bank is a cliff. */
function swimmable(
  map: MapData,
  built: (x: number, z: number) => boolean,
  p: {x: number; z: number},
  q: {x: number; z: number},
  d: number,
): boolean {
  const S = SWIMS;
  const n = Math.ceil(d / S.step);
  let was = heightAt(map.ground, p.x, p.z);
  let crossings = 0;
  let land = 0;
  for (let k = 1; k <= n; k++) {
    const x = p.x + ((q.x - p.x) * k) / n;
    const z = p.z + ((q.z - p.z) * k) / n;
    const y = heightAt(map.ground, x, z);
    const wet = y < 0;
    if (wet !== was < 0) {
      crossings++;
      land = 0;
    }
    if (!wet) {
      land += d / n;
      if (land > S.land * 1.5 || built(x, z)) {
        return false;
      }
      const from = Math.max(was, 0);
      const most = was < 0 ? S.quay : S.steepest * (d / n);
      if (Math.abs(y - from) > Math.max(most, from < S.quay ? S.quay : 0)) {
        return false;
      }
    } else if (was > S.quay) {
      return false;
    }
    if (crossings > 2) {
      return false;
    }
    was = y;
  }
  return crossings === 2;
}

/** Whether it is dry all the way, not too steep, and not through more than
 *  the corner of a house or two. */
function clear(
  map: MapData,
  built: (x: number, z: number) => boolean,
  p: {x: number; z: number},
  q: {x: number; z: number},
  d: number,
): boolean {
  const C = SHORT_CUTS;
  const n = Math.ceil(d / C.step);
  let was = heightAt(map.ground, p.x, p.z);
  let run = 0;
  let inside = 0;
  for (let k = 1; k < n; k++) {
    const x = p.x + ((q.x - p.x) * k) / n;
    const z = p.z + ((q.z - p.z) * k) / n;
    const y = heightAt(map.ground, x, z);
    if (y < C.dry || Math.abs(y - was) > C.steepest * (d / n)) {
      return false;
    }
    was = y;
    run = built(x, z) ? run + d / n : 0;
    inside += run > 0 ? d / n : 0;
    if (run > C.house || inside > d * C.houses) {
      return false;
    }
  }
  return true;
}

/** Whether there is a building at a spot, to the nearest couple of metres. */
function houses(map: MapData): (x: number, z: number) => boolean {
  const {buildings} = map;
  const cell = SHORT_CUTS.step;
  const filled = new Set<number>();
  const key = (i: number, j: number): number => (i + 8192) * 16384 + j + 8192;
  for (let b = 0; b < buildings.count; b++) {
    const n = buildings.counts[b];
    const at = (k: number): [number, number] => {
      const c = (buildings.starts[b] + (k % n)) * 2;
      return [buildings.coords[c], buildings.coords[c + 1]];
    };
    const zs = Array.from({length: n}, (_, k) => at(k)[1]);
    const last = Math.floor(Math.max(...zs) / cell);
    for (let j = Math.floor(Math.min(...zs) / cell); j <= last; j++) {
      const z = (j + 0.5) * cell;
      const across: Array<number> = [];
      for (let k = 0; k < n; k++) {
        const [ax, az] = at(k);
        const [bx, bz] = at(k + 1);
        if (az > z !== bz > z) {
          across.push(ax + ((z - az) / (bz - az)) * (bx - ax));
        }
      }
      across.sort((p, q) => p - q);
      for (let k = 0; k + 1 < across.length; k += 2) {
        const to = Math.floor(across[k + 1] / cell);
        for (let i = Math.floor(across[k] / cell); i <= to; i++) {
          filled.add(key(i, j));
        }
      }
    }
  }
  return (x, z) => filled.has(key(Math.floor(x / cell), Math.floor(z / cell)));
}
