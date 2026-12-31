import {DROP_WALLS, ROADS} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {lowWalls} from "./lowWalls";
import {MapData, ROAD} from "./mapData";
import {wallAlong} from "./planting";
import type {WallRun} from "./roadWalls";
import type {Streets} from "./streets";

// Kinsale is built up the side of a hill, and where a street runs along above
// its neighbours' gardens there is a stone wall down the back of the pavement:
// the Mall, the Ramparts, Compass Hill, the Paddocks. The map knows of none of
// them. Wherever the ground still falls away behind a pavement, once
// pavements.ts has brought up all that it should, one is stood there.
//
// Finding the places takes seconds, so it is done in the bake: src/bake.ts.

/** Along the top of a drop: x, the height of the pavement, z. */
export type Drop = Array<readonly [number, number, number]>;

type Seg = readonly [number, number, number, number];

/** How far a spot is from a line. */
function off([ax, az, bx, bz]: Seg, x: number, z: number): number {
  const [dx, dz] = [bx - ax, bz - az];
  const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
  const c = Math.min(1, Math.max(0, t));
  const [ex, ez] = [ax + dx * c - x, az + dz * c - z];
  return Math.sqrt(ex * ex + ez * ez);
}

/** Every place that wants a wall, and how high to stand it. */
export function findDrops(
  map: MapData,
  streets: Streets,
  walled: ReadonlyArray<WallRun>,
): Array<Drop> {
  const D = DROP_WALLS;
  const {roads, buildings, lines} = map;
  /** Whatever a wall may not stand on or beside, by the square it is in. */
  const filed = new Map<string, Array<readonly [Seg, number]>>();
  const square = (v: number): number => Math.floor(v / D.square);
  const file = (s: Seg, clear: number): void => {
    const n = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / D.square) || 1;
    for (let k = 0; k <= n; k++) {
      const x = s[0] + ((s[2] - s[0]) * k) / n;
      const z = s[1] + ((s[3] - s[1]) * k) / n;
      const key = `${square(x)},${square(z)}`;
      filed.set(key, [...(filed.get(key) ?? []), [s, clear]]);
    }
  };
  const each = (
    c: ArrayLike<number>,
    start: number,
    n: number,
    ring: boolean,
    clear: number,
  ): void => {
    for (let k = 0; k + (ring ? 0 : 1) < n; k++) {
      const [p, q] = [(start + k) * 2, (start + ((k + 1) % n)) * 2];
      file([c[p], c[p + 1], c[q], c[q + 1]], clear);
    }
  };
  for (let i = 0; i < buildings.count; i++) {
    each(
      buildings.coords,
      buildings.starts[i],
      buildings.counts[i],
      true,
      D.offHouse,
    );
  }
  for (let i = 0; i < lines.count; i++) {
    each(lines.coords, lines.starts[i], lines.counts[i], false, D.offLine);
  }
  for (let i = 0; i < roads.count; i++) {
    const kind = roads.meta.kind[i];
    // The street a wall is beside is seen to by where the pavement ends.
    if (kind > ROAD.street) {
      const clear = ROADS.widths[kind] / 2 + D.clear;
      each(roads.coords, roads.starts[i], roads.counts[i], false, clear);
    }
  }
  for (const {line} of walled) {
    for (let k = 0; k + 1 < line.length; k++) {
      file([...line[k], ...line[k + 1]], D.offWall);
    }
  }
  const free = (x: number, z: number): boolean => {
    for (let i = square(x) - 1; i <= square(x) + 1; i++) {
      for (let j = square(z) - 1; j <= square(z) + 1; j++) {
        for (const [s, clear] of filed.get(`${i},${j}`) ?? []) {
          if (off(s, x, z) < clear) {
            return false;
          }
        }
      }
    }
    return true;
  };

  const ends = walled.flatMap(({line}) => [line[0], line[line.length - 1]]);
  /** The end of a listed wall that one stops just short of, to run on to. They
   *  are set out a step at a time, and would leave a slit between them. */
  const joint = ([x, y, z]: Drop[number]): Drop => {
    const end = ends.find(e => Math.hypot(e[0] - x, e[1] - z) < D.step);
    return end ? [[end[0], y, end[1]]] : [];
  };

  const found: Array<Drop> = [];
  const done = (spots: Drop, falls: Array<boolean>): void => {
    const first = falls.indexOf(true);
    if (first >= 0) {
      // A little past each end of it, and not for one odd corner of ground.
      const from = Math.max(0, first - D.past);
      const to = Math.min(spots.length, falls.lastIndexOf(true) + D.past + 1);
      if (to - from >= D.fewest) {
        const wall = spots.slice(from, to);
        const before = joint(wall[0]);
        const after = joint(wall[wall.length - 1]);
        found.push([...before, ...wall, ...after]);
      }
    }
    spots.length = 0;
    falls.length = 0;
  };
  for (let i = 0; i < roads.count; i++) {
    if (roads.meta.kind[i] > ROAD.street || roads.meta.flags[i] & 1) {
      continue;
    }
    for (const side of [-1, 1]) {
      const spots: Drop = [];
      const falls: Array<boolean> = [];
      for (let k = 0; k + 1 < roads.counts[i]; k++) {
        const p = (roads.starts[i] + k) * 2;
        const [ax, az, bx, bz] = roads.coords.subarray(p, p + 4);
        const long = Math.hypot(bx - ax, bz - az);
        const [nx, nz] = [
          (-(bz - az) / (long || 1)) * side,
          ((bx - ax) / (long || 1)) * side,
        ];
        for (let s = D.step / 2; s < long; s += D.step) {
          const x = ax + ((bx - ax) * s) / long;
          const z = az + ((bz - az) * s) / long;
          let edge = 0;
          for (let o = 1; o < D.reach && !edge; o += 0.1) {
            const at = streets.at(x + nx * o, z + nz * o);
            if (!at || at.d >= at.pave) {
              edge = at && at.pave > 0.5 ? o : -1;
            }
          }
          const [wx, wz] = [
            x + nx * (edge + D.behind),
            z + nz * (edge + D.behind),
          ];
          const last = spots[spots.length - 1];
          if (
            edge <= 0 ||
            !free(wx, wz) ||
            (last && Math.hypot(last[0] - wx, last[2] - wz) > D.step * 1.4)
          ) {
            done(spots, falls);
          }
          if (edge <= 0 || !free(wx, wz)) {
            continue;
          }
          const y = streets.top(x + nx * (edge - 0.25), z + nz * (edge - 0.25));
          const low = Math.min(
            ...D.look.map(o =>
              streets.top(x + nx * (edge + o), z + nz * (edge + o)),
            ),
          );
          // One long wall is broken where there is nothing to fall off.
          const since = falls.length - 1 - falls.lastIndexOf(true);
          if (falls.includes(true) && since > D.past * 2) {
            done(spots, falls);
          }
          spots.push([wx, y, wz]);
          falls.push(y - low > D.least);
        }
      }
      done(spots, falls);
    }
  }
  return found;
}

/** The lines of them, for whatever else has to keep off. */
export const dropRuns = (drops: ReadonlyArray<Drop>): Array<WallRun> =>
  drops.map(d => ({wall: null, line: d.map(([x, , z]) => [x, z])}));

export function drawDropWalls(
  drops: ReadonlyArray<Drop>,
  b: MeshBuilder,
  ground: (x: number, z: number) => number,
): void {
  const D = DROP_WALLS;
  const face = new Paint(D.color, LAYER.stone);
  // Where one is broken to let a path through, the pavement has nothing under
  // the edge of it: so it goes on across there, but no higher than your shoes.
  const ends = drops.flatMap((d, n) => [
    {n, at: d[0]},
    {n, at: d[d.length - 1]},
  ]);
  ends.forEach(({n, at: [ax, ay, az]}, k) => {
    for (const {n: m, at} of ends.slice(k + 1)) {
      const [bx, by, bz] = at;
      const long = Math.hypot(bx - ax, bz - az);
      if (m !== n && long > 0.1 && long < D.gap && Math.abs(by - ay) < 1) {
        wallAlong(
          b,
          [
            [ax, az],
            [bx, bz],
          ],
          (x, z) => {
            const t = Math.hypot(x - ax, z - az) / long;
            return ay + (by - ay) * Math.min(1, t) - D.sill;
          },
          0,
          D.thick,
          face,
          null,
          D.deep,
        );
      }
    }
  });
  for (const drop of drops) {
    // Its top goes by the pavement and not by the ground it stands on, which
    // is what is so far down.
    const lie = (x: number, z: number): number => {
      let y = 0;
      let least = Infinity;
      for (const [px, py, pz] of drop) {
        const d = (px - x) * (px - x) + (pz - z) * (pz - z);
        if (d < least) {
          least = d;
          y = py;
        }
      }
      return y;
    };
    let deep: number = D.deep;
    for (const [x, y, z] of drop) {
      for (const [dx, dz] of [
        [D.foot, 0],
        [-D.foot, 0],
        [0, D.foot],
        [0, -D.foot],
      ]) {
        deep = Math.max(deep, y - ground(x + dx, z + dz) + D.under);
      }
    }
    wallAlong(
      b,
      drop.map(([x, , z]) => [x, z] as const),
      lie,
      D.tall,
      D.thick,
      face,
      null,
      deep,
    );
    // From the garden below, the deepest are too tall to be taken for a wall
    // anybody could get over, and then nobody would see them from above either.
    for (let k = 0; k + 1 < drop.length; k++) {
      const [[ax, ay, az], [bx, by, bz]] = [drop[k], drop[k + 1]];
      lowWalls.add(ax, az, bx, bz, Math.max(ay, by) + D.tall);
    }
  }
}
