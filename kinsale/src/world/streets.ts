import * as THREE from "three";
import {ringDistance} from "./ring";
import {ROADS, STREETS} from "../config";
import {MeshBuilder, UP} from "../render/builder";
import {SURFACE_GLSL, dress} from "../render/lit";
import {LAYER, Surfaces, TILE} from "../render/surfaces";
import {townness} from "./buildings";
import {AREA_KINDS, Grid, MapData, NO_NAME, heightAt} from "./mapData";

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
export const ROADSIDE_GLSL = (g: Grid): string => /* glsl */ `
uniform sampler2D roadMask;
float roadsideAt(vec2 p) {
  vec2 at = (p - vec2(${g.x0.toFixed(1)}, ${g.z0.toFixed(1)})) / ${STREETS.cell.toFixed(1)} + 0.5;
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
  /** Width of its pavements where it begins and ends; none is 0. */
  pa: number;
  pb: number;
  /** Set in stone instead of tarmac; an unmade track. */
  paved: number;
  track: number;
  /** Which side has the only footpath, 1 or -1, by the sign of the cross of
   *  the way it runs and the way to the spot; 0 if both have, or neither. */
  side: number;
  /** 1 where its footpath is of brick. */
  brick: number;
  /** Yellow lines along its kerbs. */
  lines: number;
  /** Nothing further from its middle than this, squared, is near it. */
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
  /** The stone of the kerbs, to be added to whatever else is stone. */
  kerbs: MeshBuilder;
}

const HASH = 8;

export function buildStreets(
  map: MapData,
  smooth: Grid,
  stacks: Surfaces,
): Streets {
  const {roads, ground} = map;
  const bins = new Map<number, Array<Piece>>();
  const key = (i: number, j: number): number => (i + 2048) * 8192 + j + 2048;
  const builtUp = builtUpness(map);
  const wallNear = walls(map);

  for (let i = 0; i < roads.count; i++) {
    const kind = roads.meta.kind[i];
    if ((roads.meta.flags[i] & 1) === 1 || kind >= ROADS.gradeBelowKind) {
      continue;
    }
    // The road's own points, with extra ones wherever two are far apart.
    const line: Array<{x: number; z: number; y: number; pave: number}> = [];
    const start = roads.starts[i];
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
          Math.ceil(Math.hypot(x - px, z - pz) / STREETS.step),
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
    const called = roads.meta.name[i];
    const name = called === NO_NAME ? "" : map.names[called];
    const lane = STREETS.lanes.includes(name);
    const width = STREETS.pavement[Math.min(2, kind)];
    // How wide the road is at each point, and its pavement.
    const full = ROADS.widths[kind] / 2;
    const off = line.map(p => {
      const d = wallNear(p.x, p.z);
      // Going under an arch: as wide as ever.
      return d < 0 ? Infinity : d;
    });
    let half = off.map(d =>
      Math.min(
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
    const only = STREETS.footpaths.filter(f => f.road === name);
    const footpath = (x: number, z: number) =>
      only.find(
        ({box}) => x > box[0] && x < box[2] && z > box[1] && z < box[3],
      );
    const paving = line.map((p, k) => {
      if (lane) {
        return 0;
      }
      const path = footpath(p.x, p.z);
      if (path) {
        return path.wide;
      }
      const to = off[k] - half[k];
      const w =
        to > width &&
        to < width + STREETS.paveToWall &&
        !STREETS.standard.some(
          ([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r,
        ) &&
        townness(p.x, p.z) > 0.35
          ? to + 0.1
          : width;
      return THREE.MathUtils.smoothstep(p.pave, 0.3, 0.6) * w;
    });
    // Yellow lines belong to the old streets, not to the housing estates.
    const yellow =
      kind <= 2 && name !== "" && !lane && !STREETS.unlined.includes(name);
    for (let k = 0; k + 1 < line.length; k++) {
      const a = line[k];
      const b = line[k + 1];
      // A lane the map takes in under a building stops at its wall.
      if (kind >= 4 && wallNear((a.x + b.x) / 2, (a.z + b.z) / 2) < 0) {
        continue;
      }
      const mid = townness((a.x + b.x) / 2, (a.z + b.z) / 2);
      const path =
        footpath(a.x, a.z) && footpath((a.x + b.x) / 2, (a.z + b.z) / 2);
      const piece: Piece = {
        brick: path?.brick ? 1 : 0,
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
        ha: half[k],
        hb: half[k + 1],
        pa: paving[k],
        pb: paving[k + 1],
        paved: kind === 3 ? 1 : 0,
        track: kind === 5 ? 1 : 0,
        // Yellow lines belong to the old streets, not to housing estates.
        lines: yellow && mid > 0.6 ? 1 : 0,
        far: (Math.max(half[k], half[k + 1]) + STREETS.reach) ** 2 + 1e-6,
      };
      const r = full + STREETS.reach;
      const i0 = Math.floor((Math.min(a.x, b.x) - r) / HASH);
      const i1 = Math.floor((Math.max(a.x, b.x) + r) / HASH);
      const j0 = Math.floor((Math.min(a.z, b.z) - r) / HASH);
      const j1 = Math.floor((Math.max(a.z, b.z) + r) / HASH);
      for (let u = i0; u <= i1; u++) {
        for (let v = j0; v <= j1; v++) {
          const at = key(u, v);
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
  const at = (x: number, z: number): Spot | null => {
    const bin = bins.get(key(Math.floor(x / HASH), Math.floor(z / HASH)));
    if (!bin) {
      return null;
    }
    let d = Infinity;
    let sum = 0;
    let y = 0;
    let pave = 0;
    let paved = 0;
    let track = 0;
    let lines = 0;
    let brown = 0;
    beside.length = 0;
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
      const ex = p.ax + dx * t - x;
      const ez = p.az + dz * t - z;
      const square = ex * ex + ez * ez;
      if (square > p.far) {
        continue;
      }
      const away = Math.sqrt(square) - half;
      if (away > STREETS.reach) {
        continue;
      }
      d = Math.min(d, away);
      // Where roads meet, each has its say in how high the surface is, and
      // the nearest has by far the most: so one runs into another without
      // a step.
      const near = 0.25 + Math.max(0, away + half);
      const w = 1 / (near * near * near * near);
      sum += w;
      y += w * (p.ya + (p.yb - p.ya) * t);
      const bare =
        p.side !== 0 && (dx * (z - p.az) - dz * (x - p.ax)) * p.side < 0;
      beside.push(away, bare ? 0 : p.pa + (p.pb - p.pa) * t);
      brown += w * p.brick;
      paved += w * p.paved;
      track += w * p.track;
      lines += w * p.lines;
    }
    if (d > STREETS.reach) {
      return null;
    }
    // Anything with a pavement keeps it round the corner. It is measured
    // against the nearest road and not from the spot: a width that shrank
    // with distance would leave the back of the pavement in teeth.
    for (let k = 0; k < beside.length; k += 2) {
      const near = Math.max(0, 1 - (beside[k] - d) / 3);
      pave = Math.max(pave, beside[k + 1] * near);
    }
    return {
      d,
      y: y / sum + ROADS.lift,
      pave,
      paved: paved / sum,
      track: track / sum,
      lines: lines / sum,
      brown: brown / sum,
    };
  };

  // ---- the surface ---------------------------------------------------------
  const s = STREETS.cell;
  const width = Math.floor(((ground.width - 1) * ground.cell) / s) + 1;
  const height = Math.floor(((ground.height - 1) * ground.cell) / s) + 1;
  const far = new Uint8Array(width * height).fill(255);
  const b = new MeshBuilder();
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
  const spots: Array<Spot | null> = new Array((PER + 1) ** 2).fill(null);
  const made = new Int32Array((PER + 1) ** 2);
  const colour = new THREE.Color();
  interface Corner extends Spot {
    x: number;
    z: number;
    /** Which corner of the sheet it is, or -1 for one made by a cut. */
    grid: number;
  }
  const nothing: Spot = {
    d: STREETS.reach,
    y: 0,
    pave: 0,
    paved: 0,
    track: 0,
    lines: 0,
    brown: 0,
  };
  const off = (s: Spot | null): boolean => !s || s.d - s.pave > 0;
  const between = (p: Corner, q: Corner, t: number): Corner => {
    const m = (a: number, c: number): number => a + (c - a) * t;
    return {
      x: m(p.x, q.x),
      z: m(p.z, q.z),
      d: m(p.d, q.d),
      y: m(p.y, q.y),
      pave: m(p.pave, q.pave),
      paved: m(p.paved, q.paved),
      track: m(p.track, q.track),
      brown: m(p.brown, q.brown),
      lines: m(p.lines, q.lines),
      grid: -1,
    };
  };
  /** The part of a shape where `f` is not above nothing; and, if there was a
   *  cut, its two ends. */
  const clip = (
    shape: Array<Corner>,
    f: (c: Corner) => number,
  ): {kept: Array<Corner>; cut: Array<Corner>} => {
    const kept: Array<Corner> = [];
    const cut: Array<Corner> = [];
    for (let k = 0; k < shape.length; k++) {
      const p = shape[k];
      const q = shape[(k + 1) % shape.length];
      const fp = f(p);
      const fq = f(q);
      if (fp <= 0) {
        kept.push(p);
      }
      if (fp <= 0 !== fq <= 0) {
        const c = between(p, q, fp / (fp - fq));
        kept.push(c);
        // Where it leaves what is kept, and then where it comes back in.
        if (fp <= 0) {
          cut.unshift(c);
        } else {
          cut.push(c);
        }
      }
    }
    return {kept, cut};
  };
  const lay = (c: Corner, pavement: boolean): number => {
    if (!pavement && c.grid >= 0 && made[c.grid] >= 0) {
      return made[c.grid];
    }
    // What the corner is, for the shader: how far in from the edge, and
    // which of the kinds of surface.
    // A pavement is never a track, so there the third says it is brick.
    colour.setRGB(
      c.paved ** 2,
      pavement ? 1 : 0,
      (pavement ? c.brown : c.track) ** 2,
    );
    b.wall(c.y + c.d, 0, c.lines, pavement ? 1 : 0);
    const n = b.point(
      {x: c.x, y: c.y + (pavement ? STREETS.kerb : 0), z: c.z},
      UP,
      colour,
      [c.d, pavement ? c.pave : 0],
    );
    if (!pavement && c.grid >= 0) {
      made[c.grid] = n;
    }
    return n;
  };
  const fan = (shape: Array<Corner>, pavement: boolean): void => {
    if (shape.length < 3) {
      return;
    }
    const ids = shape.map(c => lay(c, pavement));
    for (let k = 1; k + 1 < ids.length; k++) {
      b.face(ids[0], ids[k + 1], ids[k]);
    }
  };
  const kerbs = new MeshBuilder();
  kerbs.finish = LAYER.concrete;
  const kerbColor = new THREE.Color(STREETS.kerbColor);
  const bankColor = new THREE.Color(STREETS.bankColor);
  /** The upright faces still to be drawn, by which of the four kinds. */
  const runs: Array<Array<Upright>> = [[], [], [], []];
  /** An upright face along a cut, looking whichever way `out` says. */
  const upright = (
    cut: Array<Corner>,
    low: number,
    high: number | null,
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
    const v = (c: Corner, y: number | null): THREE.Vector3 =>
      new THREE.Vector3(
        c.x,
        y === null
          ? Math.max(c.y, heightAt(map.ground, c.x, c.z) + 0.05)
          : c.y + y,
        c.z,
      );
    const [p0, p1, q0, q1] = [v(p, low), v(p, high), v(q, low), v(q, high)];
    // Most roads lie on the ground and not in it, and then the bank would be
    // upside down and buried.
    if (p1.y <= p0.y && q1.y <= q0.y) {
      return;
    }
    const a = {x: p.x, z: p.z, low: p0.y, high: p1.y};
    const c = {x: q.x, z: q.z, low: q0.y, high: q1.y};
    // Always the same way along for the way it looks, so they join up.
    const forward = nx * (q.z - p.z) - nz * (q.x - p.x) > 0;
    runs[
      inward ? (color === kerbColor ? 0 : 1) : color === kerbColor ? 2 : 3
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
          kind === 0 || kind === 2 ? kerbColor : bankColor,
        );
      }
      run.length = 0;
    });
  };

  for (const block of blocks) {
    const bi = Math.floor(block / 4096) - 8;
    const bj = (block % 4096) - 8;
    if (bi < 0 || bj < 0) {
      continue;
    }
    made.fill(-1);
    for (let j = 0; j <= PER; j++) {
      for (let i = 0; i <= PER; i++) {
        const gi = bi * PER + i;
        const gj = bj * PER + j;
        const spot = at(ground.x0 + gi * s, ground.z0 + gj * s);
        spots[j * (PER + 1) + i] = spot;
        if (spot && gi < width && gj < height) {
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
        if (
          off(spots[k]) &&
          off(spots[k + 1]) &&
          off(spots[k + PER + 1]) &&
          off(spots[k + PER + 2])
        ) {
          continue;
        }
        const four = [
          [i, j],
          [i + 1, j],
          [i, j + 1],
          [i + 1, j + 1],
        ].map(([u, v]): Corner => {
          const grid = v * (PER + 1) + u;
          return {
            ...(spots[grid] ?? nothing),
            x: ground.x0 + (bi * PER + u) * s,
            z: ground.z0 + (bj * PER + v) * s,
            grid,
          };
        });
        // A corner too far from any road to have a height borrows one.
        const known = four.find(c => c.y !== 0);
        for (const c of four) {
          if (c.y === 0 && known) {
            c.y = known.y;
          }
        }
        for (const three of [
          [four[0], four[1], four[2]],
          [four[1], four[3], four[2]],
        ]) {
          const road = clip(three, c => c.d);
          fan(road.kept, false);
          const rest = clip(three, c => -c.d);
          const path = clip(rest.kept, c => c.d - c.pave);
          const paved = three.some(c => c.pave > 0.35);
          if (paved) {
            fan(path.kept, true);
            upright(road.cut, -0.02, STREETS.kerb, true, kerbColor);
            upright(path.cut, -1.2, STREETS.kerb, false, kerbColor);
            upright(path.cut, STREETS.kerb - 0.02, null, true, bankColor);
          } else {
            upright(road.cut, -1.2, 0, false, bankColor);
            upright(road.cut, -0.02, null, true, bankColor);
          }
        }
      }
    }
    drawRuns();
  }

  const group = new THREE.Group();
  const surface = b.tiles(streetMaterial(stacks), {
    cell: 360,
    castShadow: false,
  });
  group.add(surface);

  const mask = new THREE.DataTexture(
    far,
    width,
    height,
    THREE.RedFormat,
    THREE.UnsignedByteType,
  );
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.unpackAlignment = 1;
  mask.needsUpdate = true;

  const streets: Streets = {
    group,
    at,
    top(x, z) {
      const spot = at(x, z);
      const g = heightAt(ground, x, z);
      if (!spot || spot.d > spot.pave) {
        return g;
      }
      return spot.y + (spot.d > 0 && spot.pave > 0.35 ? STREETS.kerb : 0);
    },
    mask,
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

/** Metres from a spot to the nearest wall of any building, or `Infinity` if
 *  there is none close enough to matter to a road. Inside one, less than 0. */
function walls(map: MapData): (x: number, z: number) => number {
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
  return (x, z) => {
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
}

/** How built-up a street is at a spot, 0..1: it has pavements where there
 *  are houses, or an estate, on it. */
function builtUpness(map: MapData): (x: number, z: number) => number {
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
 * pavement is, which is what decides where the gutter, the yellow lines and
 * the wear go.
 */
function streetMaterial(stacks: Surfaces): THREE.MeshStandardMaterial {
  return dress(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      // The ground is cut away underneath, but not to the last centimetre.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    {
      uniforms: {
        surfaceColour: {value: stacks.colour},
        surfaceRelief: {value: stacks.relief},
      },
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
        float setts = smoothstep(0.4, 0.6, kind.r) * (1.0 - path);
        float brick = step(0.5, kind.b) * path;
        float dirt = smoothstep(0.35, 0.65, kind.b) * (1.0 - path);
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
        vec3 base = brick > 0.5 ? vec3(0.2, 0.155, 0.135) : path > 0.5 ? vec3(0.36, 0.35, 0.33) : setts > 0.5 ? vec3(0.33, 0.31, 0.28) : dirt > 0.5 ? vec3(0.34, 0.29, 0.21) : vec3(0.135, 0.138, 0.145);
        vec3 c = base * surfC.rgb * 1.35;
        float rough = surfR.b;
        c *= 0.78 + 0.44 * big.r;
        if (path < 0.5 && setts < 0.5 && dirt < 0.5) {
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
          // Two yellow lines, worn through in places.
          float paint = max(
            smoothstep(0.012, 0.0, abs(inside - 0.28) - 0.045),
            smoothstep(0.012, 0.0, abs(inside - 0.47) - 0.045));
          paint *= smoothstep(0.75, 0.9, vAux.z) * smoothstep(0.24, 0.42, mid.b + 0.25 * mid.r);
          paint *= step(0.42, big.g + 0.12);
          c = mix(c, vec3(0.78, 0.52, 0.06) * (0.8 + 0.3 * surfC.r), paint * 0.92);
        }
        if (dirt > 0.5) {
          // Grass up the middle of a farm track.
          float strip = smoothstep(0.42, 0.18, abs(inside - 1.4)) * smoothstep(0.35, 0.6, mid.r + 0.2);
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
}
