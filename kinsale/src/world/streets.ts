import * as THREE from "three";
import {breathe} from "../core/breathe";
import {ringDistance} from "./ring";
import {lineAt} from "./grading";
import {BRICK_LANE, PARKING, ROADS, STREETS} from "../config";
import {MeshBuilder, UP} from "../render/builder";
import {SURFACE_GLSL, dress} from "../render/lit";
import {LAYER, Surfaces, TILE} from "../render/surfaces";
import {townness} from "./buildings";
import {carParks} from "./carParks";
import {AREA_KINDS, Grid, MapData, NO_NAME, heightAt} from "./mapData";
import {buildYellowLines} from "./yellowLines";
import {Front, betweenWalls} from "./wallToWall";

// Every road you could drive on, with its kerbs and pavements, as one
// surface.
//
// Drawn one road at a time, roads pile up on each other wherever two meet,
// and a pavement down the side of one runs straight across the mouth of the
// next. So instead every spot near a road is asked how far it is from the
// edge of the nearest one. The line where that is nothing is the kerb — for
// all the roads at once, round every corner and across every junction — and
// the line a pavement's width beyond is the back of the pavement. The ground
// is cut up along those lines and each piece made of what it should be.

/** Shader source: metres outside the back of the nearest pavement, from -2
 *  to 4. */
/** The squares the streets were worked out in, metres: STREETS.cell, or what
 *  the device could manage. Whatever reads the mask needs to know. */
let square: number = STREETS.cell;
export const maskCell = (): number => square;

export const ROADSIDE_GLSL = (g: Grid): string => /* glsl */ `
uniform sampler2D roadMask;
float roadsideAt(vec2 p) {
  vec2 at = (p - vec2(${g.x0.toFixed(1)}, ${g.z0.toFixed(1)})) / ${square.toFixed(3)} + 0.5;
  return textureLod(roadMask, at / vec2(textureSize(roadMask, 0)), 0.0).r * 6.0 - 2.0;
}
`;

/** A straight piece of a road's middle. */
interface Piece {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ya: number;
  yb: number;
  /** Half its width, at each end. */
  ha: number;
  hb: number;
  /** How far the middle between its kerbs is off that line, at each end, to
   *  the side where the cross is more than nothing; and how much further than
   *  usual the nearer of the kerbs is from the line. */
  ca: number;
  cb: number;
  wa: number;
  wb: number;
  /** Width of its pavements where it begins and ends, on each side of it: the
   *  one where that cross is less than nothing, and the other. None is 0. */
  pa: readonly [number, number];
  pb: readonly [number, number];
  /** Set in stone instead of tarmac; an unmade track. */
  paved: number;
  track: number;
  /** Which side has the only footpath, 1 or -1, by the sign of the cross of
   *  the way it runs and the way to the spot; 0 if both have, or neither. */
  side: number;
  /** 1 where its footpath is of brick. */
  brick: number;
  /** Yellow lines along its kerbs, on each side as for `pa`. */
  lines: readonly [number, number];
  /** A lane coming into a car park, which it is to be level with. */
  flush: boolean;
  /** Nothing further than this from its edge is near it; nor further from its
   *  middle than this, squared. */
  reach: number;
  far: number;
}

export interface Spot {
  /** Metres outside the nearest road's edge: less than 0 is on it. */
  d: number;
  /** Height of the road's surface. */
  y: number;
  /** Width of pavement beside it here. */
  pave: number;
  paved: number;
  track: number;
  lines: number;
  /** Footpath of brown brick, not flags. */
  brown: number;
  /** Metres from where a brick road meets one that is not: less than 0 is on
   *  the brick. */
  join: number;
  /** How much further than usual it is from the line between the lanes to the
   *  nearer kerb. */
  wide: number;
  /** Metres to one side of the middle of the nearest road, or, less than
   *  nothing, to the other. */
  off: number;
}

export interface Streets {
  group: THREE.Group;
  /** What the road is doing at a spot, or null where none is near. */
  at(x: number, z: number): Spot | null;
  /** The top of whatever is underfoot: road, pavement or the ground. */
  top(x: number, z: number): number;
  /** How far outside the road and its pavement each spot is, for cutting the
   *  ground away underneath them. See `cutAt` in STREETS. */
  mask: THREE.DataTexture;
  /** The same, for the blades of grass: these do keep off the pavement, where
   *  the ground may run in under it. */
  mown: THREE.DataTexture;
  /** The stone of the kerbs, to be added to whatever else is stone. */
  kerbs: MeshBuilder;
}

const HASH = 8;
/** From one spot of the mask to the next across, and the next down. */
const ALONG = [
  [1, 0],
  [0, 1],
] as const;

/** All that a dropped kerb could be in. */
const DROPPED = {
  x0:
    Math.min(...STREETS.dropped.ring.filter((_, k) => k % 2 === 0)) -
    STREETS.dropped.ease,
  x1:
    Math.max(...STREETS.dropped.ring.filter((_, k) => k % 2 === 0)) +
    STREETS.dropped.ease,
  z0:
    Math.min(...STREETS.dropped.ring.filter((_, k) => k % 2 === 1)) -
    STREETS.dropped.ease,
  z1:
    Math.max(...STREETS.dropped.ring.filter((_, k) => k % 2 === 1)) +
    STREETS.dropped.ease,
};

/** The height of the kerb at a spot. */
export function kerbAt(x: number, z: number): number {
  const {ring, kerb, ease} = STREETS.dropped;
  // Nearly everywhere is nowhere near it, and this is asked for every flag.
  const {x0, x1, z0, z1} = DROPPED;
  if (x < x0 || x > x1 || z < z0 || z > z1) {
    return STREETS.kerb;
  }
  const up = THREE.MathUtils.smoothstep(ringDistance(ring, x, z), 0, ease);
  return kerb + (STREETS.kerb - kerb) * up;
}

/** A spot with no road by it. */
const nowhere = (): Spot => ({
  d: STREETS.reach,
  y: 0,
  pave: 0,
  paved: 0,
  track: 0,
  lines: 0,
  brown: 0,
  join: 0,
  wide: 0,
  off: 0,
});

export async function buildStreets(
  map: MapData,
  smooth: Grid,
  stacks: Surfaces,
  cell: number = STREETS.cell,
): Promise<Streets> {
  const {roads, ground} = map;
  const bins = new Map<number, Array<Piece>>();
  const key = (i: number, j: number): number => (i + 2048) * 8192 + j + 2048;
  /** The squares of `bins` that a road with yellow lines goes near. */
  const lined = new Set<number>();
  const builtUp = builtUpness(map);
  const {near: wallNear, along: wallAlong} = walls(map);
  const parked = carParks(map);

  for (let i = 0; i < roads.count; i++) {
    const kind = roads.meta.kind[i];
    if ((roads.meta.flags[i] & 1) === 1 || kind >= ROADS.gradeBelowKind) {
      continue;
    }
    await breathe();
    // The road's own points, with extra ones wherever two are far apart.
    const line: Array<{x: number; z: number; y: number; pave: number}> = [];
    const start = roads.starts[i];
    const called = roads.meta.name[i];
    const name = called === NO_NAME ? "" : map.names[called];
    const known = STREETS.kerbs.filter(s => s.road === name);
    // Its kerbs go in and out again within a few metres.
    const step = known.length > 0 ? STREETS.kerbStep : STREETS.step;
    const add = (x: number, z: number): void => {
      line.push({
        x,
        z,
        y: Math.max(heightAt(smooth, x, z), ROADS.gradeAbove),
        pave: kind <= 2 ? builtUp(x, z) : 0,
      });
    };
    for (let k = 0; k < roads.counts[i]; k++) {
      const x = roads.coords[(start + k) * 2];
      const z = roads.coords[(start + k) * 2 + 1];
      if (k > 0) {
        const px = roads.coords[(start + k - 1) * 2];
        const pz = roads.coords[(start + k - 1) * 2 + 1];
        const pieces = Math.max(
          1,
          Math.ceil(Math.hypot(x - px, z - pz) / step),
        );
        for (let s = 1; s < pieces; s++) {
          add(px + ((x - px) * s) / pieces, pz + ((z - pz) * s) / pieces);
        }
      }
      add(x, z);
    }
    // Pavements start and stop gently, not at each house.
    for (let again = 0; again < 4; again++) {
      const was = line.map(p => p.pave);
      line.forEach((p, k) => {
        p.pave =
          (was[Math.max(0, k - 1)] +
            was[k] +
            was[Math.min(line.length - 1, k + 1)]) /
          3;
      });
    }
    const lane = STREETS.lanes.includes(name);
    const [first] = line;
    const bricked =
      lane &&
      STREETS.bricked.some(
        ([x, z]) => Math.hypot(first.x - x, first.z - z) < 1,
      );
    if (bricked) {
      // It is known to the metre, and the ground only every five.
      line.forEach(p => (p.y = lineAt(BRICK_LANE.way, p.x, p.z).y));
    }
    const width = STREETS.pavement[Math.min(2, kind)];
    // How wide the road is at each point, and its pavement.
    const full = ROADS.widths[kind] / 2;
    const off = line.map(p => {
      const d = wallNear(p.x, p.z);
      // Going under an arch: as wide as ever.
      return d < 0 ? Infinity : d;
    });
    /** Of the streets that are measured from their walls inwards. */
    const inwards = STREETS.fromWalls.streets.some(s => s.road === name);
    const fronts = line.map((p, k) => {
      if (!inwards) {
        return null;
      }
      const a = line[Math.max(0, k - 1)];
      const b = line[Math.min(line.length - 1, k + 1)];
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const ux = (b.x - a.x) / long;
      const uz = (b.z - a.z) / long;
      return betweenWalls(map, name, p.x, p.z, ux, uz);
    });
    let half = off.map((d, k) =>
      inwards
        ? fromWalls(fronts, k, full)
        : Math.min(
            full,
            Math.max(
              Math.min(full, STREETS.narrowest),
              lane
                ? d - STREETS.laneGap
                : d - STREETS.offWall - (kind <= 2 ? 0.4 : 0),
            ),
          ),
    );
    half = half.map(
      (h, k) => (half[Math.max(0, k - 1)] + h * 2 + (half[k + 1] ?? h)) / 4,
    );
    // Pinched between two houses it narrows on the way there, and not all at
    // once: a step in the kerb is no way to build a street.
    for (const way of [1, -1]) {
      for (
        let k = way > 0 ? 1 : line.length - 2;
        k >= 0 && k < line.length;
        k += way
      ) {
        const [p, q] = [line[k - way], line[k]];
        const run = Math.hypot(p.x - q.x, p.z - q.z);
        half[k] = Math.min(half[k], half[k - way] + run * STREETS.taper);
      }
    }
    // Worked out in big squares, a lane narrower than one goes between their
    // corners and is only there in pieces, like stepping stones.
    half = half.map(h => Math.max(h, cell * STREETS.leastOfCell));
    /** Where the kerb on each side has been measured: see STREETS.kerbs. */
    const measured = [-1, 1].map(side =>
      line.map(p => {
        for (const s of known) {
          const at = s.side === side ? kerbOn(s.line, p.x, p.z) : null;
          if (at) {
            return {...at, yellow: s.yellow};
          }
        }
        return null;
      }),
    );
    /** How far out each kerb is. */
    const outs = measured.map(side => side.map((m, k) => m?.out ?? half[k]));
    const only = STREETS.footpaths.filter(f => f.road === name);
    const footpath = (x: number, z: number) =>
      only.find(
        ({box}) => x > box[0] && x < box[2] && z > box[1] && z < box[3],
      );
    const rural = (x: number, z: number): boolean =>
      [...ROADS.rural, ...ROADS.bare].some(
        ([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1,
      );
    /** How far it is from the kerb to a wall on one side, looking square across
     *  from here and from all the way to the next points: or 0, if there is
     *  none that a pavement would go up to. */
    const toWall = (k: number, side: number): number => {
      const p = line[k];
      const a = line[Math.max(0, k - 1)];
      const b = line[Math.min(line.length - 1, k + 1)];
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const ux = (b.x - a.x) / long;
      const uz = (b.z - a.z) / long;
      const {paveToWall, paveToHouse, reach} = STREETS;
      const hand = side < 0 ? 0 : 1;
      const kerb = outs[hand][k];
      const most = measured[hand][k]
        ? STREETS.kerbPath
        : Math.min(
            reach - 1.5,
            width + (townness(p.x, p.z) > 0.35 ? paveToWall : paveToHouse),
          );
      let to = 0;
      for (let s = -4; s <= 4; s++) {
        const by = (s / 4) * STREETS.step;
        const hit =
          wallAlong(
            p.x + ux * by,
            p.z + uz * by,
            -uz * side,
            ux * side,
            kerb + most,
          ) - kerb;
        if (hit < most) {
          to = Math.max(to, hit);
        }
      }
      return to;
    };
    /** The pavement on the one side and the other. A street is hardly ever the
     *  same down both: going by the nearer wall left a ditch along the further. */
    const paving = [-1, 1].map(side =>
      line.map((p, k) => {
        if (lane || rural(p.x, p.z)) {
          return 0;
        }
        const known = measured[side < 0 ? 0 : 1][k];
        if (known) {
          return known.path || Math.max(width, toWall(k, side) + 0.3);
        }
        const path = footpath(p.x, p.z);
        if (path) {
          const to = path.snug ? toWall(k, side) : 0;
          return Math.max(path.wide, to > 0 ? to + 0.3 : 0);
        }
        const share = THREE.MathUtils.smoothstep(p.pave, 0.3, 0.6);
        if (
          share === 0 ||
          STREETS.standard.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r)
        ) {
          return share * width;
        }
        // And in under the wall a little, or there would be a crack.
        const to = toWall(k, side);
        return (
          share * (inwards && to > 0 ? to + 0.3 : Math.max(width, to + 0.3))
        );
      }),
    );
    // Yellow lines belong to the old streets, not to the housing estates.
    const yellow = kind <= 2 && name !== "" && !STREETS.unlined.includes(name);
    for (let k = 0; k + 1 < line.length; k++) {
      const a = line[k];
      const b = line[k + 1];
      // A lane the map takes in under a building stops at its wall.
      if (kind >= 4 && wallNear((a.x + b.x) / 2, (a.z + b.z) / 2) < 0) {
        continue;
      }
      // And in there it is only tarmac like the rest: see world/carParks.ts.
      const parks = kind === 4 ? [parked(a.x, a.z), parked(b.x, b.z)] : [1];
      if (Math.max(...parks) === 0) {
        continue;
      }
      const mid = townness((a.x + b.x) / 2, (a.z + b.z) / 2);
      const path =
        footpath(a.x, a.z) && footpath((a.x + b.x) / 2, (a.z + b.z) / 2);
      const edged =
        path?.yellow ||
        (yellow &&
          !bricked &&
          (lane
            ? STREETS.laneLines.some(
                ([x, z, r]) =>
                  Math.hypot((a.x + b.x) / 2 - x, (a.z + b.z) / 2 - z) < r,
              )
            : mid > 0.6));
      // None where anybody can park.
      const lines = measured.map(side =>
        edged && side[k]?.yellow !== false && side[k + 1]?.yellow !== false
          ? 1
          : 0,
      );
      const [lefts, rights] = outs;
      const [ha, hb] = [k, k + 1].map(n => (lefts[n] + rights[n]) / 2);
      const reach = Math.max(
        STREETS.reach,
        known.length > 0
          ? Math.max(...paving.flatMap(side => [side[k], side[k + 1]])) + 1.5
          : 0,
      );
      const piece: Piece = {
        brick:
          path?.brick || inwards || known.some(s => s.brick !== false) ? 1 : 0,
        side: path
          ? -Math.sign(
              (b.x - a.x) * (path.away[1] - a.z) -
                (b.z - a.z) * (path.away[0] - a.x),
            )
          : 0,
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        ya: a.y,
        yb: b.y,
        ha,
        hb,
        ca: (rights[k] - lefts[k]) / 2,
        cb: (rights[k + 1] - lefts[k + 1]) / 2,
        wa: Math.max(0, Math.min(lefts[k], rights[k]) - full),
        wb: Math.max(0, Math.min(lefts[k + 1], rights[k + 1]) - full),
        pa: [paving[0][k], paving[1][k]],
        pb: [paving[0][k + 1], paving[1][k + 1]],
        // Both at once is brick: see the shader.
        paved: kind === 3 || bricked ? 1 : 0,
        track: kind === 5 || bricked ? 1 : 0,
        lines: [lines[0], lines[1]],
        flush: Math.min(...parks) < 1,
        reach,
        far: (Math.max(ha, hb) + reach) ** 2 + 1e-6,
      };
      const r =
        Math.max(full, lefts[k], lefts[k + 1], rights[k], rights[k + 1]) +
        reach;
      const i0 = Math.floor((Math.min(a.x, b.x) - r) / HASH);
      const i1 = Math.floor((Math.max(a.x, b.x) + r) / HASH);
      const j0 = Math.floor((Math.min(a.z, b.z) - r) / HASH);
      const j1 = Math.floor((Math.max(a.z, b.z) + r) / HASH);
      for (let u = i0; u <= i1; u++) {
        for (let v = j0; v <= j1; v++) {
          const at = key(u, v);
          if (edged) {
            lined.add(at);
          }
          const bin = bins.get(at);
          if (bin) {
            bin.push(piece);
          } else {
            bins.set(at, [piece]);
          }
        }
      }
    }
  }

  const beside: Array<number> = [];
  /** What the road is doing at a spot, put into `out`: or false, if there is
   *  no road near it. The whole map is asked, so it makes nothing new. */
  const measure = (x: number, z: number, out: Spot): boolean => {
    const bin = bins.get(key(Math.floor(x / HASH), Math.floor(z / HASH)));
    if (!bin) {
      return false;
    }
    let d = Infinity;
    let sum = 0;
    let y = 0;
    let pave = 0;
    let paved = 0;
    let track = 0;
    let lines = 0;
    let brown = 0;
    let paths = 0;
    let sides = 0;
    /** How far it is to the nearest that is brick, and that is not. */
    let laid = Infinity;
    let plain = 0;
    let other = Infinity;
    let flush = false;
    let wide = 0;
    let off = 0;
    for (const p of bin) {
      const dx = p.bx - p.ax;
      const dz = p.bz - p.az;
      const t = Math.min(
        1,
        Math.max(
          0,
          ((x - p.ax) * dx + (z - p.az) * dz) /
            Math.max(1e-6, dx * dx + dz * dz),
        ),
      );
      const half = p.ha + (p.hb - p.ha) * t;
      // Asked millions of times: Math.hypot and ** are many times slower.
      let ex = p.ax + dx * t - x;
      let ez = p.az + dz * t - z;
      if (p.ca !== 0 || p.cb !== 0) {
        // Measured from halfway between the kerbs, which is off to one side.
        const c =
          (p.ca + (p.cb - p.ca) * t) / Math.sqrt(dx * dx + dz * dz || 1);
        ex -= dz * c;
        ez += dx * c;
      }
      const square = ex * ex + ez * ez;
      if (square > p.far) {
        continue;
      }
      const away = Math.sqrt(square) - half;
      if (away > p.reach) {
        continue;
      }
      if (away < d) {
        d = away;
        flush = p.flush;
        wide = p.wa + (p.wb - p.wa) * t;
        off = Math.sqrt(square) * (ex * dz - ez * dx < 0 ? -1 : 1);
      }
      // Where roads meet, each has its say in how high the surface is, and
      // the nearest has by far the most: so one runs into another without
      // a step.
      const near = 0.25 + Math.max(0, away + half);
      const w = 1 / (near * near * near * near);
      sum += w;
      y += w * (p.ya + (p.yb - p.ya) * t);
      const over = dx * (z - p.az) - dz * (x - p.ax);
      const bare = p.side !== 0 && over * p.side < 0;
      const hand = over < 0 ? 0 : 1;
      beside[sides++] = away;
      beside[sides++] = bare ? 0 : p.pa[hand] + (p.pb[hand] - p.pa[hand]) * t;
      // One with no pavement has no say in what the other's is made of.
      const path = Math.max(p.pa[0], p.pa[1], p.pb[0], p.pb[1]) > 0 ? w : 0;
      paths += path;
      brown += path * p.brick;
      if (p.paved && p.track) {
        laid = Math.min(laid, away);
      } else {
        other = Math.min(other, away);
        plain += w;
        paved += w * p.paved;
        track += w * p.track;
      }
      lines += bare ? 0 : w * p.lines[hand];
    }
    if (d === Infinity) {
      return false;
    }
    // Anything with a pavement keeps it round the corner. It is measured
    // against the nearest road and not from the spot: a width that shrank
    // with distance would leave the back of the pavement in teeth.
    for (let k = 0; k < sides; k += 2) {
      const near = Math.max(0, 1 - (beside[k] - d) / 3);
      pave = Math.max(pave, beside[k + 1] * near);
    }
    out.d = d;
    out.y = y / sum + ROADS.lift;
    if (flush) {
      const level = heightAt(ground, x, z) + PARKING.proud;
      out.y = level + (out.y - level) * parked(x, z);
    }
    out.pave = pave;
    // What the rest of the road is made of is nothing to do with the brick.
    out.paved = plain ? paved / plain : 0;
    out.track = plain ? track / plain : 0;
    out.join =
      Math.min(laid, STREETS.reach + 1) - Math.min(other, STREETS.reach + 1);
    out.lines = lines / sum;
    out.brown = paths > 0 ? brown / paths : 0;
    out.wide = wide;
    out.off = off;
    return true;
  };
  const at = (x: number, z: number): Spot | null => {
    const spot = nowhere();
    return measure(x, z, spot) ? spot : null;
  };

  // ---- the surface ---------------------------------------------------------
  const s = (square = cell);
  const width = Math.floor(((ground.width - 1) * ground.cell) / s) + 1;
  const height = Math.floor(((ground.height - 1) * ground.cell) / s) + 1;
  const far = new Uint8Array(width * height).fill(255);
  const b = new MeshBuilder({cell: 192, castShadow: false, measured: true});
  b.finish = LAYER.plain;
  const PER = 48;

  // One square block of the ground at a time, and only those with a road.
  const blocks = new Set<number>();
  for (const k of bins.keys()) {
    const i = Math.floor(k / 8192) - 2048;
    const j = (k % 8192) - 2048;
    for (const [di, dj] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const bi = Math.floor(((i + di) * HASH - ground.x0) / s / PER);
      const bj = Math.floor(((j + dj) * HASH - ground.z0) / s / PER);
      blocks.add((bi + 8) * 4096 + bj + 8);
    }
  }
  // All that follows is done for every square of every road, so the things it
  // is done with are used again and again. Made new each time they came to
  // gigabytes, and a tablet closed the page before it could tidy them away.
  const spots = Array.from({length: (PER + 1) ** 2}, nowhere);
  /** Whether each of those has a road near it. */
  const near = new Uint8Array(spots.length);
  const made = new Int32Array((PER + 1) ** 2);
  const colour = new THREE.Color();
  interface Corner extends Spot {
    x: number;
    z: number;
    /** Which corner of the sheet it is, or -1 for one made by a cut. */
    grid: number;
  }
  const blank = (): Corner => ({...nowhere(), x: 0, z: 0, grid: -1});
  const off = (k: number): boolean =>
    !near[k] || spots[k].d - spots[k].pave > 0;
  /** Corners made by cuts, taken up again from the first for each triangle. */
  const cuts: Array<Corner> = [];
  let cutsUsed = 0;
  const between = (p: Corner, q: Corner, t: number): Corner => {
    const c = (cuts[cutsUsed++] ??= blank());
    c.x = p.x + (q.x - p.x) * t;
    c.z = p.z + (q.z - p.z) * t;
    c.d = p.d + (q.d - p.d) * t;
    c.y = p.y + (q.y - p.y) * t;
    c.pave = p.pave + (q.pave - p.pave) * t;
    c.paved = p.paved + (q.paved - p.paved) * t;
    c.track = p.track + (q.track - p.track) * t;
    c.brown = p.brown + (q.brown - p.brown) * t;
    c.join = p.join + (q.join - p.join) * t;
    c.lines = p.lines + (q.lines - p.lines) * t;
    c.off = p.off + (q.off - p.off) * t;
    return c;
  };
  const asked = nowhere();
  /** Where each side of a square of this block was cut, and the pavement
   *  there; -1 is not known yet. */
  const cutAt = new Float64Array(spots.length * 3);
  const cutPave = new Float64Array(spots.length * 3);
  /**
   * Where between two corners `f` is nothing, exactly: a kerb, or the back of
   * a pavement. It cannot be told from the two ends alone, as one of them is
   * often past the middle of the road, and nearer to the other kerb. Guessed
   * at, a straight kerb came out in teeth.
   */
  const crossing = (
    p: Corner,
    q: Corner,
    f: (c: Spot) => number,
    fp: number,
    fq: number,
  ): Corner => {
    // From the same end whichever triangle asks, or there would be a crack.
    if (p.x > q.x || (p.x === q.x && p.z > q.z)) {
      return crossing(q, p, f, fq, fp);
    }
    // Two triangles meet at each side of a square, and the road and what is
    // beside it are both cut at the same place: so it is asked four times.
    const side =
      f !== inPath && f !== onBrick && p.grid >= 0 && q.grid >= 0
        ? p.grid * 3 +
          (q.grid === p.grid + PER + 1 ? 1 : q.grid > p.grid ? 0 : 2)
        : -1;
    if (side >= 0 && cutAt[side] >= 0) {
      const known = between(p, q, cutAt[side]);
      known.pave = cutPave[side];
      known.d = 0;
      return known;
    }
    let [lo, hi, low, high] = [0, 1, fp, fq];
    let t = fp / (fp - fq);
    let pave: number | null = null;
    for (let again = 0; again < 5; again++) {
      const x = p.x + (q.x - p.x) * t;
      const z = p.z + (q.z - p.z) * t;
      if (!measure(x, z, asked)) {
        break;
      }
      const v = f(asked);
      pave = asked.pave;
      if (Math.abs(v) < STREETS.cutSlack) {
        break;
      }
      if (v <= 0 === low <= 0) {
        [lo, low] = [t, v];
      } else {
        [hi, high] = [t, v];
      }
      // By the slope at first, which is right at once for most; then halving,
      // which always gets there.
      t = again < 1 ? lo + ((hi - lo) * low) / (low - high) : (lo + hi) / 2;
    }
    const c = between(p, q, t);
    // Its height is left as it was, to lie in the same plane as its triangle.
    if (f === onBrick) {
      c.join = 0;
      return c;
    }
    c.pave = pave ?? c.pave;
    c.d = f === inPath ? c.pave : 0;
    if (side >= 0) {
      cutAt[side] = t;
      cutPave[side] = c.pave;
    }
    return c;
  };
  /** The part of a shape where `f` is not above nothing; and, if there was a
   *  cut, its two ends. */
  interface Clipped {
    kept: Array<Corner>;
    cut: Array<Corner>;
  }
  const clip = (
    shape: ReadonlyArray<Corner>,
    f: (c: Spot) => number,
    out: Clipped,
  ): Clipped => {
    const {kept, cut} = out;
    kept.length = cut.length = 0;
    for (let k = 0; k < shape.length; k++) {
      const p = shape[k];
      const q = shape[(k + 1) % shape.length];
      const fp = f(p);
      const fq = f(q);
      if (fp <= 0) {
        kept.push(p);
      }
      if (fp <= 0 !== fq <= 0) {
        const c = crossing(p, q, f, fp, fq);
        kept.push(c);
        // Where it leaves what is kept, and then where it comes back in.
        if (fp <= 0) {
          cut.unshift(c);
        } else {
          cut.push(c);
        }
      }
    }
    return out;
  };
  const onRoad: Clipped = {kept: [], cut: []};
  const offRoad: Clipped = {kept: [], cut: []};
  const onPath: Clipped = {kept: [], cut: []};
  const brickPart: Clipped = {kept: [], cut: []};
  const plainPart: Clipped = {kept: [], cut: []};
  const inRoad = (c: Spot): number => c.d;
  const onBrick = (c: Spot): number => c.join;
  const offBrick = (c: Spot): number => -c.join;
  const outOfRoad = (c: Spot): number => -c.d;
  const inPath = (c: Spot): number => c.d - c.pave;
  const kerbOf = (c: Corner): number => kerbAt(c.x, c.z);
  const spot = {x: 0, y: 0, z: 0};
  const across: [number, number] = [0, 0];
  const lay = (c: Corner, pavement: boolean, brick: boolean): number => {
    // One right on the join is in both, and is not the same in each.
    const whole = !pavement && c.grid >= 0 && c.join !== 0;
    if (whole && made[c.grid] >= 0) {
      return made[c.grid];
    }
    // What the corner is, for the shader: how far in from the edge, and
    // which of the kinds of surface.
    // A pavement is never a track, so there the third says it is brick.
    colour.setRGB(
      brick ? 1 : c.paved ** 2,
      pavement ? 1 : 0,
      brick ? 1 : (pavement ? c.brown : c.track) ** 2,
    );
    b.wall(c.y + c.d, 0, c.lines, pavement ? 1 : 0);
    spot.x = c.x;
    spot.y = c.y + (pavement ? kerbOf(c) : 0);
    spot.z = c.z;
    across[0] = c.d;
    across[1] = pavement ? c.pave : c.off;
    const n = b.point(spot, UP, colour, across);
    if (whole) {
      made[c.grid] = n;
    }
    return n;
  };
  const fan = (
    shape: ReadonlyArray<Corner>,
    pavement: boolean,
    brick = false,
  ): void => {
    if (shape.length < 3) {
      return;
    }
    const first = lay(shape[0], pavement, brick);
    let last = lay(shape[1], pavement, brick);
    for (let k = 2; k < shape.length; k++) {
      const next = lay(shape[k], pavement, brick);
      b.face(first, next, last);
      last = next;
    }
  };
  const kerbs = new MeshBuilder();
  kerbs.finish = LAYER.concrete;
  const kerbColor = new THREE.Color(STREETS.kerbColor);
  const bankColor = new THREE.Color(STREETS.bankColor);
  const edgeColor = new THREE.Color(STREETS.edgeColor);
  /** The upright faces still to be drawn, by which of the five kinds. */
  const runs: Array<Array<Upright>> = [[], [], [], [], []];
  /** An upright face along a cut, looking whichever way `out` says. */
  const upright = (
    cut: Array<Corner>,
    low: number,
    /** Over the road; or the height of the kerb; or up to the ground, and from
     *  the top of the kerb if there is one. */
    high: 0 | "kerb" | "ground" | "ground behind",
    inward: boolean,
    color: THREE.Color,
  ): void => {
    if (cut.length !== 2) {
      return;
    }
    const [p, q] = cut;
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    if (len < 0.01) {
      return;
    }
    // The cut runs with the road always on the same side of it: see `clip`.
    const away = inward ? -1 : 1;
    const nx = ((q.z - p.z) / len) * away;
    const nz = (-(q.x - p.x) / len) * away;
    // With no height given, up to the ground, where a road is cut into a
    // hill: or there is a gap under the edge of the grass to see through.
    const banked = high === "ground" || high === "ground behind";
    const foot = (c: Corner): number =>
      c.y + low + (high === "ground behind" ? kerbOf(c) : 0);
    const top = (c: Corner): number =>
      banked
        ? Math.max(c.y, heightAt(map.ground, c.x, c.z) + 0.05)
        : c.y + (high === "kerb" ? kerbOf(c) : 0);
    const pLow = foot(p);
    const qLow = foot(q);
    const pTop = top(p);
    const qTop = top(q);
    // Most roads lie on the ground and not in it, and then the bank would be
    // upside down and buried.
    if (pTop <= pLow && qTop <= qLow) {
      return;
    }
    // Level with it there is no gap to fill, and a lip would only trip them.
    if (high === "ground" && Math.max(pTop - p.y, qTop - q.y) < 0.055) {
      return;
    }
    const a = {x: p.x, z: p.z, low: pLow, high: pTop};
    const c = {x: q.x, z: q.z, low: qLow, high: qTop};
    // Always the same way along for the way it looks, so they join up.
    const forward = nx * (q.z - p.z) - nz * (q.x - p.x) > 0;
    // Along the back of a pavement the ground is mostly paved as well, and a
    // step of bare earth there is a black crack across it.
    const edging =
      high === "ground behind" &&
      Math.max(a.high - a.low, c.high - c.low) < STREETS.edging;
    runs[
      edging
        ? 4
        : inward
          ? color === kerbColor
            ? 0
            : 1
          : color === kerbColor
            ? 2
            : 3
    ].push(forward ? [a, c] : [c, a]);
  };

  /** Draws and forgets them. A block at a time: for the whole map at once,
   *  the list itself was most of a gigabyte. */
  const drawRuns = (): void => {
    runs.forEach((run, kind) => {
      for (const [a, c] of joined(run)) {
        const long = Math.hypot(c.x - a.x, c.z - a.z) || 1;
        kerbs.quad(
          new THREE.Vector3(a.x, a.low, a.z),
          new THREE.Vector3(c.x, c.low, c.z),
          new THREE.Vector3(c.x, c.high, c.z),
          new THREE.Vector3(a.x, a.high, a.z),
          {x: (c.z - a.z) / long, y: 0, z: -(c.x - a.x) / long},
          kind === 4
            ? edgeColor
            : kind === 0 || kind === 2
              ? kerbColor
              : bankColor,
        );
      }
      run.length = 0;
    });
  };

  // In order along and then down the map, so that each part of it is done
  // with before the next: see MOST_KEPT in render/builder.ts.
  const nothing = nowhere();
  const four = [blank(), blank(), blank(), blank()];
  const halves = [
    [four[0], four[1], four[2]],
    [four[1], four[3], four[2]],
  ];
  for (const block of [...blocks].sort((p, q) => p - q)) {
    const bi = Math.floor(block / 4096) - 8;
    const bj = (block % 4096) - 8;
    if (bi < 0 || bj < 0) {
      continue;
    }
    await breathe();
    made.fill(-1);
    cutAt.fill(-1);
    // Its corners belong to several triangles each, so it is not cut up.
    b.on(ground.x0 + bi * PER * s, ground.z0 + bj * PER * s);
    for (let j = 0; j <= PER; j++) {
      for (let i = 0; i <= PER; i++) {
        const gi = bi * PER + i;
        const gj = bj * PER + j;
        const k = j * (PER + 1) + i;
        const spot = spots[k];
        const found = measure(ground.x0 + gi * s, ground.z0 + gj * s, spot);
        near[k] = found ? 1 : 0;
        if (found && gi < width && gj < height) {
          const out = spot.d - spot.pave;
          far[gj * width + gi] = Math.round(
            THREE.MathUtils.clamp((out + 2) / 6, 0, 1) * 255,
          );
        }
      }
    }
    for (let j = 0; j < PER; j++) {
      for (let i = 0; i < PER; i++) {
        // Most of the ground is nowhere near a road.
        const k = j * (PER + 1) + i;
        if (off(k) && off(k + 1) && off(k + PER + 1) && off(k + PER + 2)) {
          continue;
        }
        for (let n = 0; n < 4; n++) {
          const u = i + (n & 1);
          const v = j + (n >> 1);
          const grid = v * (PER + 1) + u;
          Object.assign(four[n], near[grid] ? spots[grid] : nothing);
          four[n].x = ground.x0 + (bi * PER + u) * s;
          four[n].z = ground.z0 + (bj * PER + v) * s;
          four[n].grid = grid;
        }
        // A corner too far from any road to have a height borrows one.
        const known = four.find(c => c.y !== 0);
        for (const c of four) {
          if (c.y === 0 && known) {
            c.y = known.y;
          }
        }
        for (const three of halves) {
          cutsUsed = 0;
          const road = clip(three, inRoad, onRoad);
          if (road.kept.some(c => c.join < 0)) {
            // Cut along the join as well, so that it is a clean line however
            // big the squares are.
            fan(clip(road.kept, onBrick, brickPart).kept, false, true);
            fan(clip(road.kept, offBrick, plainPart).kept, false);
          } else {
            fan(road.kept, false);
          }
          const rest = clip(three, outOfRoad, offRoad);
          const path = clip(rest.kept, inPath, onPath);
          const paved = three.some(c => c.pave > 0.35);
          if (paved) {
            fan(path.kept, true);
            upright(road.cut, -0.02, "kerb", true, kerbColor);
            upright(path.cut, -1.2, "kerb", false, kerbColor);
            upright(path.cut, -0.02, "ground behind", true, bankColor);
          } else {
            upright(road.cut, -1.2, 0, false, bankColor);
            upright(road.cut, -0.02, "ground", true, bankColor);
          }
        }
      }
    }
    drawRuns();
  }

  const group = new THREE.Group();
  await breathe();
  group.add(b.tiles(streetMaterial(stacks)));
  await breathe();

  /** The height of a corner of the sheet, by its place in it. */
  const corners = new Map<number, number>();
  const cornerAt = (i: number, j: number): number => {
    const k = j * width + i;
    let y = corners.get(k);
    if (y === undefined) {
      const found = measure(ground.x0 + i * s, ground.z0 + j * s, asked);
      y = found ? asked.y : NaN;
      corners.set(k, y);
    }
    return y;
  };
  /** The height of the sheet itself, on whichever triangle this is. */
  const lie = (x: number, z: number): number => {
    const u = (x - ground.x0) / s;
    const v = (z - ground.z0) / s;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [fu, fv] = [u - i, v - j];
    let o = cornerAt(i, j);
    let p = cornerAt(i + 1, j);
    let q = cornerAt(i, j + 1);
    let r = cornerAt(i + 1, j + 1);
    // One too far from any road borrows a height, as it does where it is drawn.
    // Asked for every wheel and foot, many times a frame: so no lists here.
    if (o !== o || p !== p || q !== q || r !== r) {
      const known = o === o ? o : p === p ? p : q === q ? q : r;
      o = o === o ? o : known;
      p = p === p ? p : known;
      q = q === q ? q : known;
      r = r === r ? r : known;
    }
    const y =
      fu + fv < 1
        ? o * (1 - fu - fv) + p * fu + q * fv
        : r * (fu + fv - 1) + p * (1 - fv) + q * (1 - fu);
    return Number.isNaN(y) ? (at(x, z)?.y ?? heightAt(ground, x, z)) : y;
  };
  group.add(
    await buildYellowLines(
      {
        measure,
        spot: nowhere(),
        lie,
        wide: HASH,
        squares: [...lined].map((k): [number, number] => [
          (Math.floor(k / 8192) - 2048) * HASH,
          ((k % 8192) - 2048) * HASH,
        ]),
      },
      stacks,
    ),
  );

  // Between one spot of the picture and the next the ground is cut where a
  // straight line between the two would have it, and the pavement ends where it
  // really does. In the point between two streets that is not the same: the
  // verge gets wider and then narrower again between two spots, and there was a
  // hole in the ground beside the pavement. So a spot on the verge there is
  // said to be as far out as puts the cut at the end of the pavement.
  const bare = far.slice();
  const outOf = (byte: number): number => (byte / 255) * 6 - 2;
  const wider: Array<[number, number]> = [];
  for (let j = 0; j + 1 < height; j++) {
    if (j % 32 === 0) {
      await breathe();
    }
    for (let i = 0; i + 1 < width; i++) {
      const k = j * width + i;
      for (const [di, dj] of ALONG) {
        const n = k + dj * width + di;
        const here = outOf(far[k]);
        const there = outOf(far[n]);
        if (here <= 0 === there <= 0) {
          continue;
        }
        const back = here > 0;
        const on = back ? there : here;
        const off = back ? here : there;
        /** What is really so, that share of the way from the pavement. */
        const really = (t: number): number => {
          const u = back ? 1 - t : t;
          const x = ground.x0 + (i + di * u) * s;
          const z = ground.z0 + (j + dj * u) * s;
          return measure(x, z, asked) ? asked.d - asked.pave : STREETS.reach;
        };
        let hi = on / (on - off);
        if (really(hi) < STREETS.verge) {
          continue;
        }
        let lo = 0;
        for (let again = 0; again < 5; again++) {
          const t = (lo + hi) / 2;
          if (really(t) > 0) {
            hi = t;
          } else {
            lo = t;
          }
        }
        wider.push([back ? k : n, (-on * (1 - hi)) / Math.max(hi, 0.05)]);
      }
    }
  }
  for (const [k, out] of wider) {
    const byte = Math.round(THREE.MathUtils.clamp((out + 2) / 6, 0, 1) * 255);
    far[k] = Math.max(far[k], byte);
  }

  const [mask, mown] = [far, bare].map(data => {
    const texture = new THREE.DataTexture(
      data,
      width,
      height,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    );
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    return texture;
  });

  const streets: Streets = {
    group,
    at,
    top(x, z) {
      const spot = at(x, z);
      const g = heightAt(ground, x, z);
      if (!spot || spot.d > spot.pave) {
        return g;
      }
      // As high as it is drawn and not as it was worked out just here. On a
      // steep corner the two are far enough apart to sink a kart in the
      // pavement up to its driver's neck.
      return lie(x, z) + (spot.d > 0 && spot.pave > 0.35 ? kerbAt(x, z) : 0);
    },
    mask,
    mown,
    kerbs,
  };
  return streets;
}

interface Post {
  x: number;
  z: number;
  low: number;
  high: number;
}
type Upright = readonly [Post, Post];

/**
 * The same faces, with every run that is as good as straight made into one.
 *
 * They come a sliver to each triangle of the street, over a million of them
 * and most under a metre long. That was more of the graphics card's memory
 * than all the houses.
 */
function joined(run: ReadonlyArray<Upright>): Array<Upright> {
  const key = (p: Post): number =>
    Math.round(p.x * 50) * 2 ** 21 + Math.round(p.z * 50);
  const from = new Map<number, number>();
  const ends = new Set<number>();
  run.forEach(([a, c], i) => {
    from.set(key(a), i);
    ends.add(key(c));
  });
  const used = new Uint8Array(run.length);
  const out: Array<Upright> = [];
  const follow = (first: number): void => {
    let start = run[first][0];
    let end = run[first][1];
    used[first] = 1;
    let passed: Array<Post> = [];
    for (;;) {
      const next = from.get(key(end));
      if (next === undefined || used[next]) {
        break;
      }
      used[next] = 1;
      const to = run[next][1];
      passed.push(end);
      if (!straight(start, to, passed)) {
        out.push([start, end]);
        start = end;
        passed = [];
      }
      end = to;
    }
    out.push([start, end]);
  };
  // From the ends of the runs first, and then whatever goes round in a ring.
  run.forEach(([a], i) => {
    if (!used[i] && !ends.has(key(a))) {
      follow(i);
    }
  });
  run.forEach((_, i) => {
    if (!used[i]) {
      follow(i);
    }
  });
  return out;
}

/** Whether one face from `a` to `c` would do for all the posts between. */
function straight(a: Post, c: Post, between: ReadonlyArray<Post>): boolean {
  const dx = c.x - a.x;
  const dz = c.z - a.z;
  const long = Math.hypot(dx, dz);
  if (long < 0.01 || long > STREETS.longestKerb) {
    return false;
  }
  return between.every(p => {
    const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / long / long;
    const aside = ((p.x - a.x) * dz - (p.z - a.z) * dx) / long;
    return (
      t >= 0 &&
      t <= 1 &&
      Math.abs(aside) < STREETS.kerbSlack &&
      Math.abs(a.low + (c.low - a.low) * t - p.low) < STREETS.kerbSlack &&
      Math.abs(a.high + (c.high - a.high) * t - p.high) < STREETS.kerbSlack
    );
  });
}

/** How far out a measured kerb is beside a spot on the line of its road, and
 *  how wide its path, if that was measured too: or null, if the spot is before
 *  the start of it or past the end. */
export function kerbOn(
  line: (typeof STREETS.kerbs)[number]["line"],
  x: number,
  z: number,
): {out: number; path: number} | null {
  let best = 4;
  let found: {out: number; path: number} | null = null;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az, a, from = 0] = line[k];
    const [bx, bz, b, to = 0] = line[k + 1];
    const [dx, dz] = [bx - ax, bz - az];
    const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
    // The line of the map may be a hand off the one that was measured.
    if ((k === 0 && t < -0.02) || (k + 2 === line.length && t > 1.02)) {
      continue;
    }
    const s = THREE.MathUtils.clamp(t, 0, 1);
    const d = Math.hypot(ax + dx * s - x, az + dz * s - z);
    if (d < best) {
      best = d;
      found = {out: a + (b - a) * s, path: from + (to - from) * s};
    }
  }
  return found;
}

/** Metres from a spot to the nearest wall of any building, or `Infinity` if
 *  there is none close enough to matter to a road. Inside one, less than 0. */
/** Half the width of a road measured from its walls, at one point of it: and
 *  where it has none, by an alley, as wide as it is each side of that. */
function fromWalls(
  fronts: ReadonlyArray<Front | null>,
  k: number,
  full: number,
): number {
  for (let by = 0; by < fronts.length; by++) {
    const near = [fronts[k - by], fronts[k + by]].filter(f => !!f);
    if (near.length > 0) {
      return near.reduce((sum, f) => sum + f.half, 0) / near.length;
    }
  }
  return full;
}

function walls(map: MapData): {
  near: (x: number, z: number) => number;
  /** How far it is to the first one, going one way from a spot, if that is no
   *  more than `most`. */
  along: (x: number, z: number, dx: number, dz: number, most: number) => number;
} {
  const size = 16;
  const {buildings} = map;
  const bins = new Map<string, Array<Float32Array>>();
  for (let i = 0; i < buildings.count; i++) {
    const at = buildings.starts[i] * 2;
    const c = buildings.coords.subarray(at, at + buildings.counts[i] * 2);
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let k = 0; k < c.length; k += 2) {
      x0 = Math.min(x0, c[k]);
      x1 = Math.max(x1, c[k]);
      z0 = Math.min(z0, c[k + 1]);
      z1 = Math.max(z1, c[k + 1]);
    }
    for (
      let u = Math.floor(x0 / size) - 1;
      u <= Math.floor(x1 / size) + 1;
      u++
    ) {
      for (
        let v = Math.floor(z0 / size) - 1;
        v <= Math.floor(z1 / size) + 1;
        v++
      ) {
        const key = `${u},${v}`;
        const bin = bins.get(key);
        if (bin) {
          bin.push(c);
        } else {
          bins.set(key, [c]);
        }
      }
    }
  }
  const near = (x: number, z: number): number => {
    let best = Infinity;
    for (const c of bins.get(
      `${Math.floor(x / size)},${Math.floor(z / size)}`,
    ) ?? []) {
      const d = ringDistance(c, x, z);
      if (d === 0) {
        return -1;
      }
      best = Math.min(best, d);
    }
    return best;
  };
  const along = (
    x: number,
    z: number,
    dx: number,
    dz: number,
    most: number,
  ): number => {
    let best = Infinity;
    // Each is in every square next to one that it is in.
    const all = bins.get(`${Math.floor(x / size)},${Math.floor(z / size)}`);
    for (const c of all ?? []) {
      for (let k = 0; k < c.length; k += 2) {
        const q = (k + 2) % c.length;
        const ex = c[q] - c[k];
        const ez = c[q + 1] - c[k + 1];
        const turn = dx * ez - dz * ex;
        if (Math.abs(turn) < 1e-6) {
          continue;
        }
        const ax = c[k] - x;
        const az = c[k + 1] - z;
        const far = (ax * ez - az * ex) / turn;
        const on = (ax * dz - az * dx) / turn;
        if (far > 0 && far < most && on >= 0 && on <= 1) {
          best = Math.min(best, far);
        }
      }
    }
    return best;
  };
  return {near, along};
}

/** How built-up a street is at a spot, 0..1: it has pavements where there
 *  are houses, or an estate, on it. */
export function builtUpness(map: MapData): (x: number, z: number) => number {
  const cell = 20;
  const g = map.ground;
  const w = Math.ceil(((g.width - 1) * g.cell) / cell) + 1;
  const h = Math.ceil(((g.height - 1) * g.cell) / cell) + 1;
  const count = new Float32Array(w * h);
  const {buildings} = map;
  for (let i = 0; i < buildings.count; i++) {
    const s = buildings.starts[i];
    const x = Math.floor((buildings.coords[s * 2] - g.x0) / cell);
    const z = Math.floor((buildings.coords[s * 2 + 1] - g.z0) / cell);
    for (let j = Math.max(0, z - 1); j <= Math.min(h - 1, z + 1); j++) {
      for (let k = Math.max(0, x - 1); k <= Math.min(w - 1, x + 1); k++) {
        count[j * w + k] += 1;
      }
    }
  }
  const housing = AREA_KINDS.indexOf("residential");
  const {areas} = map;
  const inside = (x: number, z: number): boolean => {
    for (let i = 0; i < areas.count; i++) {
      if (areas.meta.kind[i] !== housing) {
        continue;
      }
      let within = false;
      const start = areas.starts[i];
      const n = areas.counts[i];
      for (let a = 0, b = n - 1; a < n; b = a++) {
        const ax = areas.coords[(start + a) * 2];
        const az = areas.coords[(start + a) * 2 + 1];
        const bx = areas.coords[(start + b) * 2];
        const bz = areas.coords[(start + b) * 2 + 1];
        if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) {
          within = !within;
        }
      }
      if (within) {
        return true;
      }
    }
    return false;
  };
  const known = new Map<number, number>();
  return (x, z) => {
    const i = Math.floor((x - g.x0) / cell);
    const j = Math.floor((z - g.z0) / cell);
    if (i < 0 || j < 0 || i >= w || j >= h) {
      return 0;
    }
    const n = j * w + i;
    let v = known.get(n);
    if (v === undefined) {
      v = count[n] >= 4 || (count[n] >= 2 && inside(x, z)) ? 1 : 0;
      known.set(n, v);
    }
    return v;
  };
}

/**
 * Tarmac, pavement and stone setts, and what use has done to them.
 *
 * `uv` is not where on a picture a corner is — these are laid by position in
 * the world — but how far it is from the road's edge and how wide the
 * pavement is, which is what decides where the gutter and the wear go.
 */
function streetMaterial(stacks: Surfaces): THREE.MeshStandardMaterial {
  const street = dress(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      // The ground is cut away underneath, but not to the last centimetre.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    {
      whole: true,
      uniforms: {
        surfaceColour: {value: stacks.colour},
        surfaceRelief: {value: stacks.relief},
      },
      packed: true,
      vertexPars: `attribute vec4 aux; varying vec2 vEdge; varying vec4 vAux;`,
      vertex: "vEdge = uv; vAux = aux;",
      fragmentPars: /* glsl */ `
        varying vec2 vEdge;
        varying vec4 vAux;
        ${SURFACE_GLSL}
        float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      colour: /* glsl */ `
        float inside = -vEdge.x;
        vec3 kind = vColor.rgb * vColor.rgb;
        float path = step(0.5, kind.g);
        float both = step(0.01, min(kind.r, kind.b)) * (1.0 - path);
        // From a half, which has been squared twice by now.
        float laid = both * step(0.0625, kind.r);
        float setts = smoothstep(0.4, 0.6, kind.r) * (1.0 - path) * (1.0 - both);
        float brick = max(step(0.5, kind.b) * path, laid);
        float dirt = smoothstep(0.35, 0.65, kind.b) * (1.0 - path) * (1.0 - both);
        vec2 w = vWorld.xz;
        vec3 big = texture(surfaceColour, vec3(w * 0.031, ${LAYER.noise}.0)).rgb;
        vec3 mid = texture(surfaceColour, vec3(w * 0.13, ${LAYER.noise}.0)).rgb;
        // One of the three, whichever this is: they never fade into each
        // other, they meet at a line.
        float layer = brick > 0.5 ? ${LAYER.brick}.0 : path > 0.5 ? ${LAYER.flags}.0 : setts > 0.5 ? ${LAYER.setts}.0 : dirt > 0.5 ? ${LAYER.gravel}.0 : ${LAYER.tarmac}.0;
        float tile = brick > 0.5 ? ${TILE[LAYER.brick].toFixed(1)} : path > 0.5 ? ${TILE[LAYER.flags].toFixed(1)} : setts > 0.5 || dirt > 0.5 ? 2.0 : ${TILE[LAYER.tarmac].toFixed(1)};
        vec2 at = w / tile;
        vec4 surfC = surfColour(at, layer);
        vec4 surfR = texture(surfaceRelief, vec3(at, layer));
        vec3 base = laid > 0.5 ? vec3(0.25, 0.15, 0.125) : brick > 0.5 ? vec3(0.2, 0.155, 0.135) : path > 0.5 ? vec3(0.36, 0.35, 0.33) : setts > 0.5 ? vec3(0.33, 0.31, 0.28) : dirt > 0.5 ? vec3(0.34, 0.29, 0.21) : vec3(0.135, 0.138, 0.145);
        vec3 c = base * surfC.rgb * 1.35;
        float rough = surfR.b;
        c *= 0.78 + 0.44 * big.r;
        if (path < 0.5 && setts < 0.5 && dirt < 0.5 && laid < 0.5) {
          // Patches, where the road has been opened and closed again.
          vec2 plot = floor(w / 9.0);
          vec2 q = fract(w / 9.0) - 0.2 - 0.5 * vec2(h21(plot), h21(plot + 7.0));
          vec2 size = 0.07 + 0.13 * vec2(h21(plot + 3.0), h21(plot + 5.0));
          if (h21(plot + 11.0) < 0.3 && abs(q.x) < size.x && abs(q.y) < size.y) {
            c *= 0.7;
            vec2 e = (size - abs(q)) * 9.0;
            c *= mix(0.55, 1.0, smoothstep(0.0, 0.04, min(e.x, e.y)));
          }
          // Tyres polish a strip a car's width in from each side.
          float worn = exp(-pow((inside - 1.0) * 2.2, 2.0)) + exp(-pow((inside - 2.5) * 2.2, 2.0));
          c *= 1.0 + 0.12 * worn; rough -= 0.12 * worn;
          // Iron covers.
          vec2 lid = floor(w / 23.0);
          vec2 m = (fract(w / 23.0) - 0.2 - 0.6 * vec2(h21(lid + 1.0), h21(lid + 2.0))) * 23.0;
          float r = length(m);
          if (r < 0.34 && inside > 0.7) {
            float studs = step(0.5, fract((m.x + m.y) * 9.0)) * step(0.5, fract((m.x - m.y) * 9.0));
            c = vec3(0.085, 0.08, 0.075) * (0.7 + 0.5 * studs) * smoothstep(0.34, 0.31, r);
            rough = 0.55;
          }
          // The gutter: grit and damp along the foot of the kerb.
          float gutter = smoothstep(0.55, 0.0, inside);
          c = mix(c, vec3(0.1, 0.09, 0.075), gutter * (0.35 + 0.5 * mid.b));
        }
        if (dirt > 0.5) {
          // Grass up the middle of a farm track. By how far it is from the
          // middle, not from the edge: where the squares are big the track is
          // drawn wider, and that made two stripes of it, and rings at a bend.
          float strip = smoothstep(0.42, 0.18, abs(vEdge.y)) * smoothstep(0.35, 0.6, mid.r + 0.2);
          c = mix(c, vec3(0.1, 0.16, 0.045) * (0.6 + 0.8 * mid.b), strip);
        }
        if (path > 0.5) {
          // A long kerbstone along the front, flags behind.
          float stone = step(vEdge.x, 0.16);
          c = mix(c, vec3(0.42, 0.41, 0.39) * (0.85 + 0.3 * mid.b), stone);
          c *= mix(0.72, 1.0, smoothstep(0.0, 0.3, vEdge.y - vEdge.x));
          // Chewing gum.
          vec2 g = floor(w * 2.2);
          vec2 gq = fract(w * 2.2) - 0.25 - 0.5 * vec2(h21(g), h21(g + 9.0));
          c *= 1.0 - 0.3 * step(length(gq), 0.045) * step(h21(g + 5.0), 0.35);
        }
        diffuseColor.rgb = c;`,
      rough: "roughnessFactor = clamp(rough, 0.3, 1.0);",
      bend: /* glsl */ `
        normal = tilt(normal, (surfR.rg * 2.0 - 1.0) * (path > 0.5 && vEdge.x < 0.16 ? 0.2 : layer == ${LAYER.tarmac}.0 ? 0.4 : 1.0) * exp(-length(vViewPosition) * 0.02), at, -vViewPosition);`,
      after: /* glsl */ `
        reflectedLight.indirectDiffuse *= surfR.a;
        reflectedLight.indirectSpecular *= surfR.a;`,
    },
  );
  street.userData.distant = "street";
  return street;
}
