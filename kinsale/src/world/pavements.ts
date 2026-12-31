import * as THREE from "three";
import {ROADS, STREETS} from "../config";
import {Grid, MapData, heightAt} from "./mapData";
import {builtUpness, kerbAt} from "./streets";

const {smoothstep} = THREE.MathUtils;

/** Wider than half of any road and its pavement, metres. */
const BIN = 10;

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
  const {under, level, fade, near, deep, strip, passes} = STREETS.behind;
  /** The most that each post may be brought up. */
  const lifts = (n: number): number =>
    map.sure?.[n] ? STREETS.behind.sure : deep;
  const builtUp = builtUpness(map);
  const was = g.h.slice();
  /** What the ground is to come up to, and where: x, z and the height, all the
   *  way along the back of every pavement. */
  const backs: Array<number> = [];
  /** Every metre of every road, filed by where it is: x, z and half its width. */
  const middles = new Map<string, Array<readonly [number, number, number]>>();
  const square = (v: number): number => Math.floor(v / BIN);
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
        const key = `${square(x)},${square(z)}`;
        const filed = middles.get(key) ?? [];
        filed.push([x, z, half]);
        middles.set(key, filed);
        const kerb = only ? STREETS.kerb : paves ? built * kerbAt(x, z) : 0;
        const y = heightAt(smooth, x, z) + ROADS.lift - under;
        if (paves && kerb > 0.05) {
          const long = Math.hypot(bx - ax, bz - az) || 1;
          for (const s of [-1, 1]) {
            const [nx, nz] = [(-(bz - az) / long) * s, ((bx - ax) / long) * s];
            if (only && s * bare > 0) {
              continue;
            }
            for (const more of strip) {
              const far = half + STREETS.pavement[kind] + more;
              backs.push(x + nx * far, z + nz * far, y + kerb, far - half);
            }
          }
        }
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
    if (!(low > 0) || low > lifts(n) || g.h[n] < ROADS.gradeAbove) {
      continue;
    }
    const out = 1 - smoothstep(off[n], level, level + fade);
    g.h[n] += low * out * (1 - smoothstep(low, near, deep));
  }

  // The posts are five metres apart, and each has only gone by the one road it
  // is nearest to. On a hill, or by a corner, the ground between them could
  // still be a hand or two down. So it is looked at just where it matters, and
  // the posts round there are moved until it is right.
  //
  // None goes over the highest pavement near it, or the ground would stand up
  // over one path to be level with another; nor under where it was to start with.
  const own = backs.length / 4;
  let kept = 0;
  for (let k = 0; k < own; k++) {
    const [x, z, y, far] = backs.slice(k * 4, k * 4 + 4);
    // At a corner the back of one pavement is out in the other street.
    let nearest = Infinity;
    for (let i = square(x) - 1; i <= square(x) + 1; i++) {
      for (let j = square(z) - 1; j <= square(z) + 1; j++) {
        for (const [mx, mz, half] of middles.get(`${i},${j}`) ?? []) {
          const [dx, dz] = [mx - x, mz - z];
          nearest = Math.min(nearest, Math.sqrt(dx * dx + dz * dz) - half);
        }
      }
    }
    if (nearest > far - 0.3) {
      backs[kept++] = x;
      backs[kept++] = z;
      backs[kept++] = y;
    }
  }
  backs.length = kept;
  const most = new Float32Array(g.h.length).fill(-Infinity);
  const corners = (x: number, z: number): [Array<number>, Array<number>] => {
    const u = THREE.MathUtils.clamp((x - g.x0) / g.cell, 0, g.width - 1.001);
    const v = THREE.MathUtils.clamp((z - g.z0) / g.cell, 0, g.height - 1.001);
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - j];
    const n = j * g.width + i;
    return [
      [n, n + 1, n + g.width, n + g.width + 1],
      [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t],
    ];
  };
  for (let k = 0; k < backs.length; k += 3) {
    for (const p of corners(backs[k], backs[k + 1])[0]) {
      most[p] = Math.max(most[p], backs[k + 2]);
    }
  }
  const begun = g.h.slice();
  for (let pass = 0; pass < passes; pass++) {
    for (let k = 0; k < backs.length; k += 3) {
      const low = backs[k + 2] - heightAt(g, backs[k], backs[k + 1]);
      if (Math.abs(low) < 0.03 || low > near) {
        continue;
      }
      const [posts, shares] = corners(backs[k], backs[k + 1]);
      if (posts.some(p => was[p] < ROADS.gradeAbove || low > lifts(p))) {
        continue;
      }
      const sum = shares.reduce((a, b) => a + b * b, 0);
      posts.forEach((p, c) => {
        const to = g.h[p] + (low * shares[c] * 0.6) / sum;
        g.h[p] = THREE.MathUtils.clamp(
          to,
          begun[p],
          Math.max(begun[p], Math.min(most[p], was[p] + lifts(p))),
        );
      });
    }
  }
}
