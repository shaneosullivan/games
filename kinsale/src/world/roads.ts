import * as THREE from "three";
import {ROADS} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {isDuggan} from "./dugganBridge";
import {Grid, MapData, ROAD, heightAt} from "./mapData";
import {solids} from "./solids";
import {Streets} from "./streets";

/**
 * What is not a street: footpaths and bridges, as ribbons laid along the lines
 * the map gives. Steps are in world/steps.ts. And the white line down the middle of a big road,
 * which is laid on top of the street's own surface.
 *
 * `smooth` is the height each road was levelled to (world/grading.ts).
 */
export function buildRoads(
  map: MapData,
  smooth: Grid,
  streets: Streets,
): THREE.Group {
  const b = new MeshBuilder({cell: 450, castShadow: false});
  b.bare(0.4);
  const {roads, ground} = map;
  const white = new THREE.Color(0xe9e6da);
  const up = {x: 0, y: 1, z: 0};

  for (let i = 0; i < roads.count; i++) {
    if (isDuggan(map, i)) {
      continue;
    }
    const kind = roads.meta.kind[i];
    const bridge = (roads.meta.flags[i] & 1) === 1;
    const causeway = (roads.meta.flags[i] & 4) === 4;
    const half = ROADS.widths[kind] / 2;
    const color = new Paint(
      ROADS.colors[kind],
      bridge ? LAYER.tarmac : kind === 7 ? LAYER.flags : LAYER.gravel,
    );
    const lift = ROADS.lift + (7 - kind) * ROADS.liftStep;
    const graded = kind < ROADS.gradeBelowKind;

    // The road's own points, with extra ones wherever two are far apart.
    const line: Array<{x: number; z: number; d: number}> = [];
    let run = 0;
    const start = roads.starts[i];
    for (let k = 0; k < roads.counts[i]; k++) {
      const x = roads.coords[(start + k) * 2];
      const z = roads.coords[(start + k) * 2 + 1];
      if (k > 0) {
        const prev = line[line.length - 1];
        const len = Math.hypot(x - prev.x, z - prev.z);
        const pieces = Math.max(
          1,
          Math.ceil(len / (graded || bridge ? ROADS.step : ROADS.pathStep)),
        );
        for (let s = 1; s <= pieces; s++) {
          line.push({
            x: prev.x + ((x - prev.x) * s) / pieces,
            z: prev.z + ((z - prev.z) * s) / pieces,
            d: run + (len * s) / pieces,
          });
        }
        run += len;
      } else {
        line.push({x, z, d: 0});
      }
    }
    if (line.length < 2 || run < 0.5) {
      continue;
    }

    // A bridge does not follow the ground, which under it is river bed. Its
    // deck runs straight from one bank to the other with a slight hump.
    const y0 = heightAt(ground, line[0].x, line[0].z);
    const y1 = heightAt(
      ground,
      line[line.length - 1].x,
      line[line.length - 1].z,
    );
    const deck = (d: number): number => {
      const t = d / run;
      if (causeway) {
        const {clear, taper} = ROADS.causeway;
        const on = Math.min(1, Math.min(d, run - d) / taper);
        return Math.max(clear * on, y0 + (y1 - y0) * t);
      }
      return Math.max(
        ROADS.bridgeClearance * Math.min(1, Math.sin(Math.PI * t) * 3),
        y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * ROADS.bridgeRise,
      );
    };

    const left: Array<THREE.Vector3> = [];
    const right: Array<THREE.Vector3> = [];
    const centre: Array<THREE.Vector3> = [];
    for (let k = 0; k < line.length; k++) {
      const a = line[Math.max(0, k - 1)];
      const c = line[Math.min(line.length - 1, k + 1)];
      const len = Math.hypot(c.x - a.x, c.z - a.z) || 1;
      const nx = -(c.z - a.z) / len;
      const nz = (c.x - a.x) / len;
      const p = line[k];
      const side = causeway
        ? THREE.MathUtils.lerp(
            half,
            ROADS.causeway.half,
            Math.min(1, Math.min(p.d, run - p.d) / ROADS.causeway.taper),
          )
        : half;
      const lx = p.x + nx * side;
      const lz = p.z + nz * side;
      const rx = p.x - nx * side;
      const rz = p.z - nz * side;
      if (bridge) {
        const y = Math.max(deck(p.d), heightAt(ground, p.x, p.z)) + lift;
        left.push(new THREE.Vector3(lx, y, lz));
        right.push(new THREE.Vector3(rx, y, rz));
        centre.push(new THREE.Vector3(p.x, y, p.z));
      } else if (!graded) {
        // A footpath lies on the hill as it finds it, tipped to one side if
        // the hill is. Made level across like a road, the low side of it was
        // over a metre up in the air.
        const on = (x: number, z: number): THREE.Vector3 =>
          new THREE.Vector3(x, heightAt(ground, x, z) + lift, z);
        left.push(on(lx, lz));
        right.push(on(rx, rz));
        centre.push(on(p.x, p.z));
      } else {
        // Level from kerb to kerb, at the height the ground beside it was
        // graded to. The ground was only moved at its own 10 m posts, so it
        // can still stand a hand higher somewhere across the road: the road
        // goes over that rather than under it.
        const y =
          Math.max(
            heightAt(smooth, p.x, p.z),
            heightAt(ground, lx, lz),
            heightAt(ground, rx, rz),
            heightAt(ground, p.x, p.z),
          ) + lift;
        left.push(new THREE.Vector3(lx, y, lz));
        right.push(new THREE.Vector3(rx, y, rz));
        centre.push(new THREE.Vector3(p.x, y, p.z));
      }
    }
    if (!bridge && graded) {
      // What is left is the odd step where the ground won. Run a hand along
      // the road to take those out; it only ever lifts, never buries.
      for (let again = 0; again < ROADS.easePasses; again++) {
        const ys = centre.map(v => v.y);
        for (let k = 1; k + 1 < centre.length; k++) {
          const y = Math.max(ys[k], (ys[k - 1] + ys[k] + ys[k + 1]) / 3);
          left[k].y = right[k].y = centre[k].y = y;
        }
      }
    }
    for (let k = 0; k + 1 < line.length; k++) {
      // Two strips, split down the middle, so the road can crown over a
      // ridge instead of slicing through it.
      // Roads proper are laid in world/streets.ts; and a footpath stops
      // where it comes to one, or to its pavement.
      if (!bridge && (kind < ROADS.gradeBelowKind || kind === ROAD.steps)) {
        break;
      }
      const spot = bridge
        ? null
        : streets.at(
            (centre[k].x + centre[k + 1].x) / 2,
            (centre[k].z + centre[k + 1].z) / 2,
          );
      if (spot && spot.d < spot.pave) {
        continue;
      }
      if (bridge) {
        decks.quad(left[k], left[k + 1], right[k + 1], right[k]);
      } else {
        // As it is drawn, or they are up to their ankles in it.
        decks.quad(left[k], left[k + 1], centre[k + 1], centre[k]);
        decks.quad(centre[k], centre[k + 1], right[k + 1], right[k]);
      }
      b.quad(left[k], left[k + 1], centre[k + 1], centre[k], up, color);
      b.quad(centre[k], centre[k + 1], right[k + 1], right[k], up, color);
    }

    if (bridge) {
      wallIn(left, right);
    }
    if (causeway) {
      buildCauseway(b, left, right);
    } else if (bridge) {
      buildBridgeSides(b, left, right, color);
    }

    const lined = !ROADS.rural.some(
      ([x0, z0, x1, z1]) =>
        line[0].x > x0 && line[0].x < x1 && line[0].z > z0 && line[0].z < z1,
    );
    if (kind <= 1 && run > 12 && lined) {
      const period = ROADS.dash + ROADS.gap;
      for (let k = 0; k + 1 < line.length; k++) {
        if (line[k].d % period > ROADS.dash) {
          continue;
        }
        const p = centre[k];
        const q = centre[k + 1];
        if (!bridge) {
          // On the road as it was laid, and not across a junction: there the
          // edge is further off than half this road's own width.
          const sp = streets.at(p.x, p.z);
          const sq = streets.at(q.x, q.z);
          if (!sp || !sq || sp.d < -half - 0.25 || sq.d < -half - 0.25) {
            continue;
          }
          p.y = sp.y;
          q.y = sq.y;
        }
        const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        const t = Math.min(1, ROADS.dash / len);
        const ex = p.x + (q.x - p.x) * t;
        const ez = p.z + (q.z - p.z) * t;
        const ey = p.y + (q.y - p.y) * t;
        const nx = (-(q.z - p.z) / len) * (ROADS.lineWidth / 2);
        const nz = ((q.x - p.x) / len) * (ROADS.lineWidth / 2);
        b.quad(
          new THREE.Vector3(p.x + nx, p.y + 0.03, p.z + nz),
          new THREE.Vector3(ex + nx, ey + 0.03, ez + nz),
          new THREE.Vector3(ex - nx, ey + 0.03, ez - nz),
          new THREE.Vector3(p.x - nx, p.y + 0.03, p.z - nz),
          up,
          white,
        );
      }
    }
  }

  return b.tiles(townMaterial());
}

/** Keeps whoever is on a bridge from walking off the side of it. */
function wallIn(
  left: ReadonlyArray<THREE.Vector3>,
  right: ReadonlyArray<THREE.Vector3>,
): void {
  const {high, low, thick} = ROADS.bridgeStop;
  for (const [side, sign] of [
    [left, 1],
    [right, -1],
  ] as const) {
    for (let k = 0; k + 1 < side.length; k++) {
      const p = side[k];
      const q = side[k + 1];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      if (len < 0.01) {
        continue;
      }
      const nx = ((p.z - q.z) / len) * sign * thick;
      const nz = ((q.x - p.x) / len) * sign * thick;
      solids.add(
        [
          {x: p.x, z: p.z},
          {x: q.x, z: q.z},
          {x: q.x + nx, z: q.z + nz},
          {x: p.x + nx, z: p.z + nz},
        ],
        Math.max(p.y, q.y) + high,
        high + low,
      );
    }
  }
}

/** A bank of rough stone under a road that crosses the water, a wall along each
 *  edge of it with grass growing out of the top, and one arch near the start
 *  to let the river through. */
function buildCauseway(
  b: MeshBuilder,
  left: Array<THREE.Vector3>,
  right: Array<THREE.Vector3>,
): void {
  const rough = new Paint(0x77736a, LAYER.stacked);
  const moss = new Paint(0x7d8452, LAYER.stone);
  const {wall, thick} = ROADS.causeway;
  const up = {x: 0, y: 1, z: 0};
  const arch = Math.min(8, left.length - 2);
  for (const [side, sign] of [
    [left, 1],
    [right, -1],
  ] as Array<[Array<THREE.Vector3>, number]>) {
    for (let k = 0; k + 1 < side.length; k++) {
      const p = side[k];
      const q = side[k + 1];
      const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const n = {
        x: (-(q.z - p.z) / len) * sign,
        y: 0,
        z: ((q.x - p.x) / len) * sign,
      };
      const to = (v: THREE.Vector3, out: number, dy: number): THREE.Vector3 =>
        new THREE.Vector3(v.x + n.x * out, v.y + dy, v.z + n.z * out);
      const inward = {x: -n.x, y: 0, z: -n.z};
      b.quad(
        to(p, 0, -0.2),
        to(q, 0, -0.2),
        to(q, 0, wall),
        to(p, 0, wall),
        inward,
        rough,
      );
      b.quad(
        to(p, 0, wall),
        to(q, 0, wall),
        to(q, thick, wall),
        to(p, thick, wall),
        up,
        moss,
      );
      // It leans out a little on its way down into the river.
      const lean = {x: n.x, y: 0.12, z: n.z};
      b.quad(
        to(p, thick + 1.1, -8),
        to(q, thick + 1.1, -8),
        to(q, thick, wall),
        to(p, thick, wall),
        lean,
        rough,
      );
      if (k === arch) {
        const mid = p.clone().lerp(q, 0.5);
        const hole = new Paint(0x101214, LAYER.hole);
        const on = (a: number, y: number): THREE.Vector3 =>
          new THREE.Vector3(
            mid.x + ((q.x - p.x) / len) * a + n.x * (thick + 0.32 - y * 0.12),
            y,
            mid.z + ((q.z - p.z) / len) * a + n.z * (thick + 0.32 - y * 0.12),
          );
        const spring = 0.5;
        const half = 1.5;
        b.quad(
          on(-half, -3),
          on(half, -3),
          on(half, spring),
          on(-half, spring),
          n,
          hole,
        );
        for (let s = 0; s < 8; s++) {
          const [a, c] = [(s / 8) * Math.PI, ((s + 1) / 8) * Math.PI];
          b.tri(
            on(0, spring),
            on(Math.cos(a) * half, spring + Math.sin(a) * 1.2),
            on(Math.cos(c) * half, spring + Math.sin(c) * 1.2),
            n,
            hole,
          );
        }
      }
    }
  }
}

/** A bridge's edge beams, parapets and the piers that hold it up. */
function buildBridgeSides(
  b: MeshBuilder,
  left: Array<THREE.Vector3>,
  right: Array<THREE.Vector3>,
  deckColor: THREE.Color,
): void {
  const concrete = new Paint(0xa9a79f, LAYER.concrete);
  const rail = new Paint(0xd4d2ca, LAYER.concrete);
  const depth = 1.1;
  const parapet = 1.05;
  for (const [side, sign] of [
    [left, 1],
    [right, -1],
  ] as Array<[Array<THREE.Vector3>, number]>) {
    for (let k = 0; k + 1 < side.length; k++) {
      const p = side[k];
      const q = side[k + 1];
      const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const n = {
        x: (-(q.z - p.z) / len) * sign,
        y: 0,
        z: ((q.x - p.x) / len) * sign,
      };
      const drop = (v: THREE.Vector3, dy: number): THREE.Vector3 =>
        new THREE.Vector3(v.x, v.y + dy, v.z);
      b.quad(drop(p, -depth), drop(q, -depth), q, p, n, concrete);
      b.quad(p, q, drop(q, parapet), drop(p, parapet), n, rail);
      // Seen from the road as well as from the water.
      b.quad(
        p,
        q,
        drop(q, parapet),
        drop(p, parapet),
        {x: -n.x, y: 0, z: -n.z},
        rail,
      );
    }
  }
  // The underside, and a pier every 28 m or so where the deck is over water.
  let since = 0;
  for (let k = 0; k + 1 < left.length; k++) {
    const down = {x: 0, y: -1, z: 0};
    const under = (v: THREE.Vector3): THREE.Vector3 =>
      new THREE.Vector3(v.x, v.y - depth, v.z);
    b.quad(
      under(left[k]),
      under(left[k + 1]),
      under(right[k + 1]),
      under(right[k]),
      down,
      deckColor,
    );
    since += left[k].distanceTo(left[k + 1]);
    if (since > 28 && left[k].y > 4) {
      since = 0;
      const cx = (left[k].x + right[k].x) / 2;
      const cz = (left[k].z + right[k].z) / 2;
      const dx = right[k].x - left[k].x;
      const dz = right[k].z - left[k].z;
      const w = Math.hypot(dx, dz) || 1;
      b.box(
        cx,
        -8,
        cz,
        dx / w,
        dz / w,
        w * 0.8,
        1.6,
        left[k].y - depth + 8,
        concrete,
      );
    }
  }
}
