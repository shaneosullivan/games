import {ACTONS_YARD} from "../config";
import {lineAt, nudge} from "./grading";
import {MapData, heightAt} from "./mapData";
import {ringDistance} from "./ring";

/**
 * Puts the yard behind Actons back to where it was measured, right up to the
 * foot of the wall under the street.
 *
 * A wall that stands straight up cannot be drawn by posts five metres apart, so
 * it is the ones under the street that give way: the road and its pavements are
 * laid at heights of their own, and nobody sees the ground go down below them.
 * The posts are moved, a little at a time, until the yard on one side and the
 * houses' ground on the other both hang where they should.
 */
export function levelActonsYard(map: MapData): void {
  const {ground: g, buildings} = map;
  const {street, hidden, measured, every, round, passes, give, firm} =
    ACTONS_YARD;
  const line = street.map(([x, z]) => [x, z, 0] as const);
  const spots = measured.flatMap(([z, x0, row]) =>
    row.map((y, k) => [x0 + k * every, z, y] as const),
  );
  const xs = spots.map(p => p[0]);
  const zs = spots.map(p => p[1]);
  const [x0, x1] = [Math.min(...xs) - round, Math.max(...xs) + round];
  const [z0, z1] = [Math.min(...zs) - round, Math.max(...zs) + round];
  const houses = Array.from({length: buildings.count}, (_, i) => {
    const at = buildings.starts[i] * 2;
    return buildings.coords.subarray(at, at + buildings.counts[i] * 2);
  }).filter(c => c[0] > x0 - 50 && c[0] < x1 + 50 && Math.abs(c[1] - z0) < 99);
  const unseen = (x: number, z: number): boolean =>
    lineAt(line, x, z).d < hidden ||
    houses.some(c => ringDistance(c, x, z) === 0);

  // Looked at every metre, so that no corner of the ground goes unasked.
  const wanted: Array<readonly [number, number, number, number]> = [];
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (unseen(x, z)) {
        continue;
      }
      let near: number = every;
      let y = heightAt(g, x, z);
      for (const [px, pz, py] of spots) {
        const d = Math.max(Math.abs(px - x), Math.abs(pz - z));
        if (d < near) {
          near = d;
          y = py;
        }
      }
      // Right behind the other pavement even a small dip gets a wall of its own:
      // see dropWalls.ts.
      const edge = near === every && lineAt(line, x, z).d < hidden + firm.out;
      wanted.push([x, z, y, edge ? firm.give : give]);
    }
  }
  // The posts under the street may go down out of the way, but not up, or they
  // come out through it.
  const under: Array<readonly [number, number]> = [];
  g.h.forEach((y, k) => {
    const x = g.x0 + (k % g.width) * g.cell;
    const z = g.z0 + Math.floor(k / g.width) * g.cell;
    if (
      x > x0 - g.cell &&
      x < x1 + g.cell &&
      z > z0 - g.cell &&
      z < z1 + g.cell &&
      lineAt(line, x, z).d < hidden
    ) {
      under.push([k, y]);
    }
  });
  for (let pass = 0; pass < passes; pass++) {
    for (const [x, z, y, much] of wanted) {
      nudge(g, x, z, much * (y - heightAt(g, x, z)));
    }
    for (const [k, y] of under) {
      g.h[k] = Math.min(g.h[k], y);
    }
  }
}
