import * as THREE from "three";
import {ROADS, STREETS} from "../config";
import {Grid, MapData, heightAt} from "./mapData";
import {builtUpness, kerbAt} from "./streets";

const {smoothstep} = THREE.MathUtils;

/**
 * Brings the ground behind every pavement up to the top of it.
 *
 * A road is laid over the ground and its pavement over that, and the ground was
 * levelled to go under both. Wherever a house stood back a little there was a
 * drop behind the pavement, a hand deep: nothing like the real street, and a
 * kart that went into it did not come out.
 */
export function meetPavements(map: MapData, smooth: Grid): void {
  const {roads, ground: g} = map;
  const {under, level, fade, near, deep} = STREETS.behind;
  const builtUp = builtUpness(map);
  /** How far off the edge of the nearest road each post is, and what height it
   *  is to come up to. */
  const off = new Float32Array(g.h.length).fill(Infinity);
  const top = new Float32Array(g.h.length);
  const within = (
    boxes: ReadonlyArray<readonly [number, number, number, number]>,
    x: number,
    z: number,
  ): boolean =>
    boxes.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  for (let i = 0; i < roads.count; i++) {
    const kind = roads.meta.kind[i];
    if ((roads.meta.flags[i] & 1) === 1 || kind >= ROADS.gradeBelowKind) {
      continue;
    }
    const name = map.names[roads.meta.name[i]] ?? "";
    const paves = kind <= 2 && !STREETS.lanes.includes(name);
    const half = ROADS.widths[kind] / 2;
    const reach = Math.ceil((half + level + fade) / g.cell);
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const at = (roads.starts[i] + k) * 2;
      const [ax, az, bx, bz] = roads.coords.subarray(at, at + 4);
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
      for (let s = 0; s <= steps; s++) {
        const x = ax + ((bx - ax) * s) / steps;
        const z = az + ((bz - az) * s) / steps;
        const built =
          within(ROADS.rural, x, z) || within(ROADS.bare, x, z)
            ? 0
            : smoothstep(builtUp(x, z), 0.3, 0.6);
        // One with a path down one side only has a bank or a wall on the other.
        const only = STREETS.footpaths.find(
          ({road, box: [x0, z0, x1, z1]}) =>
            road === name && x > x0 && x < x1 && z > z0 && z < z1,
        );
        const bare = only
          ? (bx - ax) * (only.away[1] - az) - (bz - az) * (only.away[0] - ax)
          : 0;
        const kerb = only ? STREETS.kerb : paves ? built * kerbAt(x, z) : 0;
        const y = heightAt(smooth, x, z) + ROADS.lift - under;
        const ci = Math.round((x - g.x0) / g.cell);
        const cj = Math.round((z - g.z0) / g.cell);
        for (
          let j = Math.max(0, cj - reach);
          j <= Math.min(g.height - 1, cj + reach);
          j++
        ) {
          for (
            let u = Math.max(0, ci - reach);
            u <= Math.min(g.width - 1, ci + reach);
            u++
          ) {
            const dx = g.x0 + u * g.cell - x;
            const dz = g.z0 + j * g.cell - z;
            const d = Math.sqrt(dx * dx + dz * dz) - half;
            const n = j * g.width + u;
            // Every road in the town has its say, or a lane would be banked up
            // to the pavement of the street that it comes out on.
            if (d < off[n]) {
              off[n] = d;
              const side =
                (bx - ax) * (dz + z - az) - (bz - az) * (dx + x - ax);
              top[n] =
                built > 0 || only ? y + (side * bare > 0 ? 0 : kerb) : NaN;
            }
          }
        }
      }
    }
  }
  for (let n = 0; n < off.length; n++) {
    const low = top[n] - g.h[n];
    // The shore keeps its shape.
    if (!(low > 0) || low > deep || g.h[n] < ROADS.gradeAbove) {
      continue;
    }
    const out = 1 - smoothstep(off[n], level, level + fade);
    g.h[n] += low * out * (1 - smoothstep(low, near, deep));
  }
}
