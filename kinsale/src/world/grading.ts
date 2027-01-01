import {
  BARRACK_TOP,
  BRICK_LANE,
  EASTERN_KERB,
  EASTERN_ROAD,
  HAMLETS,
  ROADS,
  SETTLE,
  SHORE,
  STEEL_UNITS,
  SUMMERCOVE,
  TERRACE,
  WALL_FOOT,
} from "../config";
import {BUILDING_KINDS, Grid, MapData, heightAt} from "./mapData";
import {doorPaths} from "./paths";
import {ringDistance} from "./ring";
import {within} from "./shore";

/**
 * Levels the ground for the roads, the way the people who built them did.
 *
 * The heights the map comes with are a survey of the hills at 30 m, which
 * knows nothing of roads: laid straight on it a street rolls like a field and
 * leans with every slope it crosses. A real road is cut into the hill on one
 * side and banked up on the other until it is level from kerb to kerb, and it
 * climbs at a steady rate.
 *
 * So, before anything is built on the ground: work out a smooth height for
 * every road, then pull the ground beside each road to that height, fading
 * back into the hill over a verge. It returns the smooth heights, which the
 * roads are then laid at.
 *
 * It has to run first. Everything else asks the ground how high it is.
 */
export function gradeRoads(
  map: MapData,
  hold: (grid: Grid) => void,
  onBank: (post: number) => boolean,
  uncut: Float32Array,
): Grid {
  const g = map.ground;
  const sure = map.sure ?? new Uint8Array(g.h.length);
  const smooth = smoothed(g, sure, uncut);
  hold(smooth);
  easeClimbs(map, smooth);
  // Easing a lane that drops to the shore lifts the road at the foot of it.
  hold(smooth);
  const {roads} = map;
  const {width, height, cell} = g;
  const was = g.h.slice();

  // For every post of the ground: how far the nearest road is, and how high.
  const nearest = new Float32Array(width * height).fill(Infinity);
  const target = new Float32Array(width * height);
  const level = new Float32Array(width * height);
  const flat = new Float32Array(width * height);
  /** And whether that road was measured. */
  const told = new Uint8Array(width * height);

  for (let i = 0; i < roads.count; i++) {
    const kind = roads.meta.kind[i];
    if ((roads.meta.flags[i] & 1) === 1 || kind >= ROADS.gradeBelowKind) {
      // A bridge is over water, and a footpath goes up a hill as it finds it.
      continue;
    }
    // The rock comes down to the edge of the river road.
    const tight = map.names[roads.meta.name[i]] === SHORE.riverRoad.name;
    const usual = tight
      ? SHORE.riverRoad
      : {shoulder: ROADS.gradeShoulder, verge: ROADS.gradeVerge};
    const start = roads.starts[i];
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const ax = roads.coords[(start + k) * 2];
      const az = roads.coords[(start + k) * 2 + 1];
      const bx = roads.coords[(start + k + 1) * 2];
      const bz = roads.coords[(start + k + 1) * 2 + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const pieces = Math.max(1, Math.ceil(len / ROADS.gradeStep));
      let px = ax;
      let pz = az;
      let py = heightAt(smooth, ax, az);
      for (let s = 1; s <= pieces; s++) {
        const x = ax + ((bx - ax) * s) / pieces;
        const z = az + ((bz - az) * s) / pieces;
        const y = heightAt(smooth, x, z);
        const ex = x - px;
        const ez = z - pz;
        const square = ex * ex + ez * ez || 1;
        const ci = Math.round(((x + px) / 2 - g.x0) / cell);
        const cj = Math.round(((z + pz) / 2 - g.z0) / cell);
        // Where the ground was measured, the road is in it already, and the
        // rest of the hill is no business of the road's.
        const known = sure[cj * width + ci] === 1;
        const most = known ? ROADS.sure : usual;
        const reach = Math.ceil(
          (ROADS.widths[kind] / 2 +
            most.shoulder +
            most.verge +
            (known ? ROADS.brow : 0) +
            ROADS.gradeStep / 2) /
            cell,
        );
        for (let dj = -reach; dj <= reach; dj++) {
          const j = cj + dj;
          if (j < 0 || j >= height) {
            continue;
          }
          for (let di = -reach; di <= reach; di++) {
            const ii = ci + di;
            if (ii < 0 || ii >= width) {
              continue;
            }
            const wx = g.x0 + ii * cell - px;
            const wz = g.z0 + j * cell - pz;
            // The height of the road right beside it, and not of the end of
            // this piece: up a steep hill that is a step every few metres, and
            // the road goes in under each of them.
            const t = Math.min(1, Math.max(0, (wx * ex + wz * ez) / square));
            const dx = wx - ex * t;
            const dz = wz - ez * t;
            const d = Math.sqrt(dx * dx + dz * dz);
            const n = j * width + ii;
            // Nor is a measured garden any business of a road below it that
            // was not.
            const {shoulder, verge} = sure[n] ? ROADS.sure : most;
            const full = ROADS.widths[kind] / 2 + shoulder;
            // The nearest road wins a post, but measured from the edge of
            // each one's level ground, so a lane does not lose its own
            // roadway to the main road it runs beside.
            if (d - full < nearest[n]) {
              nearest[n] = d - full;
              target[n] = py + (y - py) * t;
              level[n] = verge;
              flat[n] = shoulder;
              told[n] = known ? 1 : 0;
            }
          }
        }
        px = x;
        pz = z;
        py = y;
      }
    }
  }

  const edge = nearest.map((d, n) => d + flat[n]);
  const trackHalf = ROADS.widths[5] / 2 + ROADS.gradeShoulder;
  for (let n = 0; n < nearest.length; n++) {
    // The shore keeps its shape: the tide line is traced to a couple of
    // metres and a road must not move it.
    // But a track on the very edge of it is stood on something.
    const wet = g.h[n] < ROADS.gradeAbove;
    const [x0, z0, x1, z1] = SHORE.track.box;
    const held =
      nearest[n] + trackHalf < SHORE.track.under &&
      within(
        [x0, z0, x1 + SHORE.track.bridge, z1],
        g.x0 + (n % width) * cell,
        g.z0 + Math.floor(n / width) * cell,
      );
    if (nearest[n] === Infinity || (wet && !held && !sure[n])) {
      continue;
    }
    if (sure[n] || (told[n] && g.h[n] > 0)) {
      // Over the edge of a cliff one post is on the shore and the next half
      // way up, all along it, which is a row of peaks.
      const out = Math.max(0, nearest[n]);
      g.h[n] = Math.max(g.h[n], target[n] - out * ROADS.cliff);
    }
    const t = Math.min(1, Math.max(0, nearest[n] / level[n]));
    const w = 1 - t * t * (3 - 2 * t);
    // From here on, as if they were all levelled as far out as each other.
    nearest[n] += flat[n] - ROADS.gradeShoulder;
    g.h[n] += (Math.max(target[n], ROADS.gradeAbove) - g.h[n]) * w;
  }

  // Where one road runs along the foot of a steep bank and another along the
  // top, each has just levelled its half of the slope, with a cliff between.
  // Let the ground there hang from the one road to the other instead.
  const loose: Array<number> = [];
  for (let n = 0; n < nearest.length; n++) {
    if (onBank(n) && nearest[n] > ROADS.gradeKeep - ROADS.gradeShoulder) {
      loose.push(n);
    }
  }
  for (let again = 0; again < ROADS.gradeSettle; again++) {
    for (const n of loose) {
      g.h[n] = (g.h[n - 1] + g.h[n + 1] + g.h[n - width] + g.h[n + width]) / 4;
    }
  }
  terraces(map, smooth, nearest);
  settleWalls(map, was, edge);
  return smooth;
}

/**
 * Cuts a level shelf into the hill for every house. Nobody builds a floor on
 * a slope: they dig out the back, bank up the front, and come out at the
 * height of the street or of the drive. Without it a house on any hill stands
 * on a blank wall as tall as the ground falls across it, or up to its
 * windows in the field behind.
 *
 * `road` is how far each post of the ground is outside the level part of the
 * nearest road: the road was there first and keeps its height.
 */
function terraces(map: MapData, smooth: Grid, road: Float32Array): void {
  const g = map.ground;
  const {buildings} = map;
  const ways = new Map(doorPaths(map).map(p => [p.building, p]));
  const forts = map.landmarks.filter(l =>
    /Charles Fort|James' Fort/.test(l.name),
  );
  const best = new Float32Array(g.h.length).fill(Infinity);
  const shelf = new Float32Array(g.h.length);
  const upOnly = new Uint8Array(g.h.length);
  const {sure} = map;
  const {pad, bank} = TERRACE;
  for (let i = 0; i < buildings.count; i++) {
    const seen = map.survey[i];
    if (BUILDING_KINDS[buildings.meta.kind[i]] === "ruins") {
      continue;
    }
    // One with a view was built down the slope, floor under floor, and is
    // walked into at the top: it only wants the ground brought up to the
    // lowest of its floors.
    const view = typeof seen?.view === "number";
    const n = buildings.counts[i];
    const at = buildings.starts[i] * 2;
    const c = buildings.coords.subarray(at, at + n * 2);
    let lo = Infinity;
    let hi = -Infinity;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const y = heightAt(g, c[k * 2], c[k * 2 + 1]);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
      x0 = Math.min(x0, c[k * 2]);
      x1 = Math.max(x1, c[k * 2]);
      z0 = Math.min(z0, c[k * 2 + 1]);
      z1 = Math.max(z1, c[k * 2 + 1]);
    }
    if (forts.some(f => ringDistance(f.ring.flat(), c[0], c[1]) === 0)) {
      continue;
    }
    let y = seen?.low ? lo : (lo + hi) / 2;
    // So was a big one that is level with the foot of a steep slope: dug out
    // for, the Community School stood in a pit seven metres deep.
    const sunk = seen?.low === true && hi - lo > TERRACE.deepest;
    const way = ways.get(i);
    if (view) {
      y = Math.max(lo, hi - ((seen?.storeys ?? 1) - 1) * TERRACE.floor - 0.3);
      if (y - lo < 1) {
        continue;
      }
    } else if (way && !seen?.low) {
      // No higher or lower than a drive could climb to it from the road.
      const from = heightAt(smooth, way.road[0], way.road[1]) + ROADS.lift;
      const climb = Math.max(0, way.gap - TERRACE.level) * TERRACE.drive;
      y = Math.min(from + climb, Math.max(from - climb, y));
    }
    y = Math.max(seen?.stands ?? y, TERRACE.least);
    const reach = pad + bank;
    const i0 = Math.max(0, Math.ceil((x0 - reach - g.x0) / g.cell));
    const i1 = Math.min(g.width - 1, Math.floor((x1 + reach - g.x0) / g.cell));
    const j0 = Math.max(0, Math.ceil((z0 - reach - g.z0) / g.cell));
    const j1 = Math.min(g.height - 1, Math.floor((z1 + reach - g.z0) / g.cell));
    for (let j = j0; j <= j1; j++) {
      for (let u = i0; u <= i1; u++) {
        const d = ringDistance(c, g.x0 + u * g.cell, g.z0 + j * g.cell);
        const k = j * g.width + u;
        if (d < best[k]) {
          best[k] = d;
          shelf[k] = y;
          upOnly[k] = view || sunk ? 1 : 0;
        }
      }
    }
  }
  for (let k = 0; k < best.length; k++) {
    // The yard was dug before it was measured, and is as flat as it is.
    if (sure?.[k]) {
      continue;
    }
    const d = best[k];
    // The shore keeps its shape, but for what has a house on top of it.
    const drowned = g.h[k] < ROADS.gradeAbove;
    if (
      d >= pad + bank ||
      (drowned
        ? d > pad + 1
        : road[k] < TERRACE.clearOfRoad - ROADS.gradeShoulder) ||
      (upOnly[k] && g.h[k] > shelf[k])
    ) {
      continue;
    }
    const t = Math.min(1, Math.max(0, (d - pad) / bank));
    const by = (shelf[k] - g.h[k]) * (1 - t * t * (3 - 2 * t));
    // Never so deep beside a road that it is left standing over a hole, and
    // anyone who got down there could see out under the town.
    const {from, slope} = TERRACE.byRoad;
    g.h[k] += Math.max(by, -from - Math.max(0, road[k]) * slope);
  }
}

/** Brings up the ground under any house that has the tide beneath it, to the
 *  height of its road. The coast as mapped cuts behind a few that stand on
 *  the quay itself. Comes after the shore, which would wash it out again. */
export function dryUnder(map: MapData, smooth: Grid): void {
  const g = map.ground;
  const {buildings} = map;
  for (const way of doorPaths(map)) {
    const at = buildings.starts[way.building] * 2;
    const c = buildings.coords.subarray(
      at,
      at + buildings.counts[way.building] * 2,
    );
    let wet = false;
    for (let k = 0; k < c.length; k += 2) {
      wet ||= heightAt(g, c[k], c[k + 1]) < 0.4;
    }
    if (!wet) {
      continue;
    }
    const y = Math.max(
      TERRACE.least,
      heightAt(smooth, way.road[0], way.road[1]),
    );
    const ci = Math.round((c[0] - g.x0) / g.cell);
    const cj = Math.round((c[1] - g.z0) / g.cell);
    for (let j = cj - 8; j <= cj + 8; j++) {
      for (let i = ci - 8; i <= ci + 8; i++) {
        const k = j * g.width + i;
        const d = ringDistance(c, g.x0 + i * g.cell, g.z0 + j * g.cell);
        if (d < g.cell * 1.45 && g.h[k] < y) {
          g.h[k] = y;
        }
      }
    }
  }
}

/** Lays a level place for the drive off the Eastern Road, and the gardens on
 *  either side of it. Ten steps from it is the Lower Road, ten metres further
 *  down, and the survey has only the one slope between them. */
export function levelDrive(map: MapData, smooth: Grid): void {
  const {drive, flat, ease} = EASTERN_ROAD;
  for (const g of [map.ground, smooth]) {
    for (let k = 0; k < g.h.length; k++) {
      const x = g.x0 + (k % g.width) * g.cell;
      const z = g.z0 + Math.floor(k / g.width) * g.cell;
      let near = Infinity;
      let y = 0;
      for (let n = 0; n + 1 < drive.length; n++) {
        const [ax, az, ay] = drive[n];
        const [bx, bz, by] = drive[n + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.min(
          1,
          Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
        );
        const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
        if (d < near) {
          near = d;
          y = ay + (by - ay) * t;
        }
      }
      if (near < flat + ease) {
        const keep = Math.max(0, near - flat) / ease;
        g.h[k] = y + (g.h[k] - y) * keep;
      }
    }
  }
}

/** The three posts that the ground at a spot hangs from, and how much of it
 *  hangs from each: the same two triangles to a square as `heightAt`. */
function hangsFrom(
  g: Grid,
  x: number,
  z: number,
): {posts: Array<number>; shares: Array<number>} {
  const u = (x - g.x0) / g.cell;
  const v = (z - g.z0) / g.cell;
  const k = Math.floor(v) * g.width + Math.floor(u);
  const [fu, fv] = [u % 1, v % 1];
  const low = fu + fv <= 1;
  return {
    posts: [low ? k : k + g.width + 1, k + 1, k + g.width],
    shares: low ? [1 - fu - fv, fu, fv] : [fu + fv - 1, 1 - fv, 1 - fu],
  };
}

/** Moves the ground at a spot by so much, by moving what it hangs from, each as
 *  much as it hangs from it. */
export function nudge(g: Grid, x: number, z: number, by: number): void {
  const {
    posts: [n, k, m],
    shares: [a, b, c],
  } = hangsFrom(g, x, z);
  const each = by / (a * a + b * b + c * c);
  g.h[n] += each * a;
  g.h[k] += each * b;
  g.h[m] += each * c;
}

/** Lets the ground down wherever it stands up through a road. It is only known
 *  every five metres, so on a hill, or between two roads, what is right at each
 *  post is not right for all that hangs between them; and the edge of the road
 *  is then ragged, with a face of bare earth along it. */
export function settleUnder(
  g: Grid,
  road: (x: number, z: number) => {d: number; y: number} | null,
): void {
  const {every, under, most, passes} = SETTLE;
  const over: Array<readonly [number, number, number]> = [];
  const x1 = g.x0 + (g.width - 2) * g.cell;
  const z1 = g.z0 + (g.height - 2) * g.cell;
  for (let z = g.z0; z < z1; z += every) {
    for (let x = g.x0; x < x1; x += every) {
      const spot = road(x, z);
      if (spot && spot.d < 0 && heightAt(g, x, z) < spot.y + most) {
        over.push([x, z, spot.y - under]);
      }
    }
  }
  for (let pass = 0; pass < passes; pass++) {
    for (const [x, z, y] of over) {
      const out = heightAt(g, x, z) - y;
      if (out > 0) {
        nudge(g, x, z, -out);
      }
    }
  }
}

/** Digs out the ground under the yard of Hamlets and its shed, which are level
 *  from the street to the back. */
export function levelHamlets({ground: g}: MapData): void {
  const {corner, into, foot, under, round, long, wide, shed} = HAMLETS;
  const ring = [
    [-shed.wide, 0],
    [wide, 0],
    [wide, long],
    [-shed.wide, long],
  ].flatMap(([u, d]) => [
    corner[0] - into[1] * u + into[0] * d,
    corner[1] + into[0] * u + into[1] * d,
  ]);
  for (let k = 0; k < g.h.length; k++) {
    const x = g.x0 + (k % g.width) * g.cell;
    const z = g.z0 + Math.floor(k / g.width) * g.cell;
    if (
      g.h[k] > foot - under &&
      Math.abs(x - corner[0]) < 60 &&
      Math.abs(z - corner[1]) < 60 &&
      ringDistance(ring, x, z) < round
    ) {
      g.h[k] = foot - under;
    }
  }
}

/** Settles the ground along the walls of every house back to where it was
 *  measured, `was`, after the roads by it were levelled. What is under a house
 *  is not seen, so those posts go wherever suits the ground outside the walls;
 *  and none is moved that a road lies on. `edge` is how far each is from one. */
function settleWalls(
  map: MapData,
  was: Float32Array,
  edge: Float32Array,
): void {
  const {ground: g, buildings, sure} = map;
  if (!sure) {
    return;
  }
  const {every, out, road, most, passes, share, lean} = WALL_FOOT;
  const rings = Array.from({length: buildings.count}, (_, i) => {
    const at = buildings.starts[i] * 2;
    return buildings.coords.subarray(at, at + buildings.counts[i] * 2);
  }).filter(c => sure[postBy(g, c[0], c[1])]);
  // Every post under a house, and which houses are about each.
  const under = new Uint8Array(g.h.length);
  const about = new Map<number, Array<Float32Array>>();
  for (const c of rings) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let n = 0; n < c.length; n += 2) {
      x0 = Math.min(x0, c[n]);
      x1 = Math.max(x1, c[n]);
      z0 = Math.min(z0, c[n + 1]);
      z1 = Math.max(z1, c[n + 1]);
    }
    for (let z = z0 - g.cell; z <= z1 + g.cell; z += g.cell) {
      for (let x = x0 - g.cell; x <= x1 + g.cell; x += g.cell) {
        const k = postBy(g, x, z);
        about.set(k, [...(about.get(k) ?? []), c]);
        const px = g.x0 + (k % g.width) * g.cell;
        const pz = g.z0 + Math.floor(k / g.width) * g.cell;
        if (ringDistance(c, px, pz) === 0) {
          under[k] = 1;
        }
      }
    }
  }
  const before = {...g, h: was};
  const spots: Array<{
    posts: Array<number>;
    shares: Array<number>;
    free: Array<number>;
    y: number;
    sum: number;
  }> = [];
  const look = (c: Float32Array, x: number, z: number): void => {
    const k = postBy(g, x, z);
    if (
      !sure[k] ||
      (about.get(k) ?? []).some(q => q !== c && ringDistance(q, x, z) === 0) ||
      ringDistance(c, x, z) === 0
    ) {
      return;
    }
    const {posts, shares} = hangsFrom(g, x, z);
    // How far off the road is, as near as the posts can say.
    const far = posts.reduce(
      (a, p, n) => a + Math.min(20, edge[p]) * shares[n],
      0,
    );
    const free = shares.map((s, n) =>
      under[posts[n]] || edge[posts[n]] > road ? s : 0,
    );
    const sum = free.reduce((a, s) => a + s * s, 0);
    if (far > road && sum > 0.02) {
      spots.push({posts, shares, free, y: heightAt(before, x, z), sum});
    }
  };
  for (const c of rings) {
    for (let n = 0; n < c.length; n += 2) {
      const m = (n + 2) % c.length;
      const [dx, dz] = [c[m] - c[n], c[m + 1] - c[n + 1]];
      const long = Math.sqrt(dx * dx + dz * dz);
      for (let s = every / 2; s < long; s += every) {
        const [x, z] = [c[n] + (dx * s) / long, c[n + 1] + (dz * s) / long];
        for (const o of out) {
          look(c, x - (dz / long) * o, z + (dx / long) * o);
          look(c, x + (dz / long) * o, z - (dx / long) * o);
        }
      }
    }
  }
  const begun = g.h.slice();
  for (let pass = 0; pass < passes; pass++) {
    // Kept from pulling against each other: each leans a little to how it was.
    for (let k = 0; k < g.h.length; k++) {
      if (under[k] && was[k] > ROADS.gradeAbove) {
        g.h[k] += (was[k] - g.h[k]) * lean;
      }
    }
    for (const {posts, shares, free, y, sum} of spots) {
      const off = y - posts.reduce((a, p, n) => a + g.h[p] * shares[n], 0);
      posts.forEach((p, n) => {
        // The tide line stays where it is.
        if (free[n] > 0 && was[p] > ROADS.gradeAbove) {
          g.h[p] = clamp(
            g.h[p] + (off * share * free[n]) / sum,
            Math.min(begun[p], was[p]) - most,
            Math.max(begun[p], was[p]) + most,
          );
        }
      });
    }
  }
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

/** The post nearest a spot. */
function postBy(g: Grid, x: number, z: number): number {
  const i = Math.round((x - g.x0) / g.cell);
  const j = Math.round((z - g.z0) / g.cell);
  return (
    Math.min(g.height - 1, Math.max(0, j)) * g.width +
    Math.min(g.width - 1, Math.max(0, i))
  );
}

/** How far a spot is from a line, and how high the line is there. */
export function lineAt(
  line: ReadonlyArray<readonly [number, number, number]>,
  x: number,
  z: number,
): {d: number; y: number} {
  let d = Infinity;
  let y = 0;
  for (let n = 0; n + 1 < line.length; n++) {
    const [ax, az, ay] = line[n];
    const [bx, bz, by] = line[n + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
    );
    const off = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (off < d) {
      d = off;
      y = ay + (by - ay) * t;
    }
  }
  return {d, y};
}

/** Lays the brick lane at one steady climb, and the hill it comes off, with the
 *  ground between the two: see BRICK_LANE.
 *
 *  They climb at different rates a few metres apart, and the ground is only
 *  known every five. With each post at the height of whichever is nearest, the
 *  ground between them stood out of both. So the posts are moved, a little at a
 *  time, until the ground that hangs from them is where it should be. */
export function levelBrickLane(map: MapData, smooth: Grid): void {
  const {way, hill, flat, ease, near, half, under, passes, give} = BRICK_LANE;
  const xs = way.map(p => p[0]);
  const zs = way.map(p => p[1]);
  const [x0, x1] = [Math.min(...xs) - near, Math.max(...xs) + near];
  const [z0, z1] = [Math.min(...zs) - near, Math.max(...zs) + near];
  /** How high it should be at a spot, going by both. */
  const height = (x: number, z: number): number => {
    const lane = lineAt(way, x, z);
    const up = lineAt(hill, x, z);
    const a = 1 / (0.3 + lane.d) ** 2;
    const b = 1 / (0.3 + up.d) ** 2;
    return (lane.y * a + up.y * b) / (a + b);
  };
  /** And where that matters: x, z, and how high. */
  const wanted: Array<readonly [number, number, number]> = [];
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const {d} = lineAt(way, x, z);
      if (d < flat - 1 || (d < near && lineAt(hill, x, z).d < half)) {
        wanted.push([x, z, height(x, z)]);
      }
    }
  }
  for (const g of [map.ground, smooth]) {
    for (let j = 0; j < g.height; j++) {
      const z = g.z0 + j * g.cell;
      if (z < z0 || z > z1) {
        continue;
      }
      for (let i = 0; i < g.width; i++) {
        const x = g.x0 + i * g.cell;
        const {d} = lineAt(way, x, z);
        const n = j * g.width + i;
        if (d < flat + ease) {
          const y = height(x, z);
          g.h[n] = y + (g.h[n] - y) * (Math.max(0, d - flat) / ease);
        }
      }
    }
    const sunk = g === smooth ? 0 : under;
    for (let pass = 0; pass < passes; pass++) {
      for (const [x, z, y] of wanted) {
        const out = y - sunk - heightAt(g, x, z);
        nudge(g, x, z, give * out);
      }
    }
  }
}

/** Levels the yard at the end of the lane off Farm Lane: the two sheds stand on
 *  one floor of concrete, and the survey has a hillside going through them. */
export function levelYard(map: MapData, smooth: Grid): void {
  // The road beside these stays where it is, so only the ground is moved.
  const {ground} = map;
  const shelves = EASTERN_KERB.shelves.map(({ring: r, height: y}) => ({
    round: r.flat(),
    y,
  }));
  for (let k = 0; k < ground.h.length; k++) {
    const x = ground.x0 + (k % ground.width) * ground.cell;
    const z = ground.z0 + Math.floor(k / ground.width) * ground.cell;
    for (const {round, y} of shelves) {
      if (ringDistance(round, x, z) < 0.01) {
        ground.h[k] = y;
      }
    }
  }
  const {ring, height, ease} = STEEL_UNITS.level;
  const edge = ring.flat();
  for (const g of [map.ground, smooth]) {
    for (let k = 0; k < g.h.length; k++) {
      const x = g.x0 + (k % g.width) * g.cell;
      const z = g.z0 + Math.floor(k / g.width) * g.cell;
      const off = ringDistance(edge, x, z);
      if (off < ease) {
        g.h[k] = height + ((g.h[k] - height) * off) / ease;
      }
    }
  }
}

/** Gives each place at the top of Barrack Hill the one floor it has. A spot
 *  near two of them goes with the nearer, so that where they meet neither is
 *  pulled about by the other. */
export function levelBarrackTop(map: MapData, smooth: Grid): void {
  const plots = BARRACK_TOP.levels.map(p => ({...p, edge: p.ring.flat()}));
  for (const g of [map.ground, smooth]) {
    for (let k = 0; k < g.h.length; k++) {
      const x = g.x0 + (k % g.width) * g.cell;
      const z = g.z0 + Math.floor(k / g.width) * g.cell;
      if (x < 380 || x > 605 || z < -555 || z > -300) {
        continue;
      }
      let near = Infinity;
      let to = 0;
      let share = 1;
      for (const {edge, at, slope, height, ease} of plots) {
        const off = ringDistance(edge, x, z);
        if (off < ease && off < near) {
          near = off;
          share = off / ease;
          to = height + (x - at[0]) * slope[0] + (z - at[1]) * slope[1];
        }
      }
      if (near < Infinity) {
        g.h[k] = to + (g.h[k] - to) * share;
      }
    }
  }
}

/** Makes the yard of the national school level, and the garden below it. The
 *  survey has the hill going straight down through the pair of them. */
export function levelSchool(map: MapData, smooth: Grid): void {
  for (const {ring, height, ease} of SUMMERCOVE.level) {
    const edge = ring.flat();
    for (const g of [map.ground, smooth]) {
      for (let k = 0; k < g.h.length; k++) {
        const x = g.x0 + (k % g.width) * g.cell;
        const z = g.z0 + Math.floor(k / g.width) * g.cell;
        const off = ringDistance(edge, x, z);
        if (off < ease) {
          g.h[k] = height + ((g.h[k] - height) * off) / ease;
        }
      }
    }
  }
}

/** Lets no road climb faster than a road can: wherever two posts of the
 *  ground beside one are too far apart in height they are drawn together, and
 *  so on along it until the climb is spread out. */
function easeClimbs(map: MapData, smooth: Grid): void {
  const {roads} = map;
  const {width, height, cell, h} = smooth;
  const sure = map.sure ?? new Uint8Array(h.length);
  const on = new Uint8Array(h.length);
  for (let i = 0; i < roads.count; i++) {
    const kind = roads.meta.kind[i];
    if ((roads.meta.flags[i] & 1) === 1 || kind >= ROADS.gradeBelowKind) {
      continue;
    }
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const at = (roads.starts[i] + k) * 2;
      const [ax, az, bx, bz] = roads.coords.subarray(at, at + 4);
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
      for (let s = 0; s <= steps; s++) {
        const u = Math.floor((ax + ((bx - ax) * s) / steps - smooth.x0) / cell);
        const v = Math.floor((az + ((bz - az) * s) / steps - smooth.z0) / cell);
        for (const n of [0, 1, width, width + 1]) {
          const post = v * width + u + n;
          if (u >= 0 && v >= 0 && u < width - 1 && v < height - 1) {
            on[post] = 1;
          }
        }
      }
    }
  }
  const posts: Array<number> = [];
  on.forEach((is, n) => {
    if (is && h[n] >= ROADS.gradeAbove) {
      posts.push(n);
    }
  });
  const most = ROADS.steepest * cell;
  for (let again = 0; again < 120; again++) {
    for (const n of posts) {
      for (const m of [n + 1, n + width]) {
        const over = Math.abs(h[m] - h[n]) - most;
        // A drop between two that were measured is the edge of a cliff that the
        // road runs along, and not a climb.
        if (
          on[m] &&
          over > 0 &&
          h[m] >= ROADS.gradeAbove &&
          !(sure[n] && sure[m])
        ) {
          const move = (over / 2) * Math.sign(h[m] - h[n]);
          h[n] += move;
          h[m] -= move;
        }
      }
    }
  }
}

/** The ground with its bumps ironed out, and the sea left out of the sum so
 *  that a road along the quay is not dragged down toward the harbour bed. */
function smoothed(g: Grid, sure: Uint8Array, uncut: Float32Array): Grid {
  const wide = evened(g);
  // Where the roads themselves were measured there is nothing to iron out, and
  // a bank with a road above and below it is not to be spread over them both.
  // It is as it was before the shore was cut in it, or a lane over an inlet
  // goes down into it.
  const {width} = g;
  for (let n = 0; n < sure.length; n++) {
    // Half and half along the edge of it.
    const share =
      (sure[n] +
        (sure[n - 3] ?? 0) +
        (sure[n + 3] ?? 0) +
        (sure[n - 3 * width] ?? 0) +
        (sure[n + 3 * width] ?? 0)) /
      5;
    wide.h[n] += (uncut[n] - wide.h[n]) * share;
  }
  return wide;
}

/** Each post the mean of those within so many metres, twice over. */
function evened(g: Grid): Grid {
  const {width, height} = g;
  const land = (h: number): number => (h >= ROADS.gradeAbove ? 1 : 0);
  let sum: Float32Array = new Float32Array(width * height);
  let weight: Float32Array = new Float32Array(width * height);
  for (let n = 0; n < sum.length; n++) {
    weight[n] = land(g.h[n]);
    sum[n] = g.h[n] * weight[n];
  }
  const r = Math.round(ROADS.gradeSmooth / g.cell);
  const pass = (src: Float32Array, dx: number, dy: number): Float32Array => {
    const out = new Float32Array(src.length);
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        let total = 0;
        for (let s = -r; s <= r; s++) {
          const ii = Math.min(width - 1, Math.max(0, i + s * dx));
          const jj = Math.min(height - 1, Math.max(0, j + s * dy));
          total += src[jj * width + ii];
        }
        out[j * width + i] = total;
      }
    }
    return out;
  };
  // Twice over in each direction: a box run twice is near enough a bell.
  for (let again = 0; again < 2; again++) {
    sum = pass(pass(sum, 1, 0), 0, 1);
    weight = pass(pass(weight, 1, 0), 0, 1);
  }
  const h = new Float32Array(width * height);
  for (let n = 0; n < h.length; n++) {
    h[n] = weight[n] > 0 ? sum[n] / weight[n] : g.h[n];
  }
  return {...g, h};
}

/**
 * Stands a landmark on level ground. The ground is known at one post every
 * ten metres, which on a steep shore is a slope right through a building:
 * the posts under it, and a little way round, are brought to the height of
 * its lowest corner, as the ledge it was built on is.
 */
export function levelUnder(map: MapData, name: string, pad: number): void {
  const mark = map.landmarks.find(l => l.name === name);
  if (!mark) {
    return;
  }
  const g = map.ground;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of mark.ring) {
    cx += x / mark.ring.length;
    cz += z / mark.ring.length;
  }
  let radius = 0;
  let low = Infinity;
  for (const [x, z] of mark.ring) {
    radius = Math.max(radius, Math.hypot(x - cx, z - cz));
    low = Math.min(low, heightAt(g, x, z));
  }
  // Never below the top of the tide.
  levelDisc(map, cx, cz, radius, pad, Math.max(low, ROADS.gradeAbove));
}

/** Brings the ground inside a circle down to one height, and eases it back
 *  to the hillside over `pad` metres beyond a first `pad` of level. What was
 *  measured from the air is `sure`, and needs none of it. */
export function levelDisc(
  map: MapData,
  cx: number,
  cz: number,
  radius: number,
  pad: number,
  low: number,
  sure?: Uint8Array,
): void {
  const g = map.ground;
  const reach = radius + pad * 2;
  for (let j = 0; j < g.height; j++) {
    for (let i = 0; i < g.width; i++) {
      const dx = g.x0 + i * g.cell - cx;
      const dz = g.z0 + j * g.cell - cz;
      const d = Math.sqrt(dx * dx + dz * dz);
      const n = j * g.width + i;
      if (d > reach || g.h[n] < low || sure?.[n]) {
        continue;
      }
      const keep = Math.min(1, Math.max(0, (d - radius - pad) / pad));
      g.h[n] = low + (g.h[n] - low) * keep;
    }
  }
}
