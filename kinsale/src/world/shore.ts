import * as THREE from "three";
import {breathe} from "../core/breathe";
import {letGo} from "../core/letGo";
import {ROADS, SHORE, STICK, STREETS, WATER} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {townness} from "./buildings";
import {Grid, LINE, MapData, NO_NAME, heightAt} from "./mapData";
import {drum, sweep} from "./trimmings";

// Where the land meets the water.
//
// Nearly all round the town it meets it at a wall: the road runs along the
// top, and the harbour is straight down the other side. The ground is a
// sheet of heights and cannot stand on end, so at a wall it is carried on
// out over the water at the level of the quay, cut off along the wall's
// line, and the wall is hung from the cut.
//
// Elsewhere — Scilly's woods, Castlepark, the beaches — it slopes in, and
// all that is done is to make the slope follow the real tide line.

/** What stands along the edge. */
type Edge = "parapet" | "promenade" | "quay" | "rock";

/** A few metres of shore. Land is to its left. */
export interface ShorePiece {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Out over the water. */
  ox: number;
  oz: number;
  edge: Edge | null;
  /** Below a path along the foot of a steep bank: see SHORE.banks. */
  bank: boolean;
  /** Height of the ground behind, at each end. */
  ta: number;
  tb: number;
}

export interface Shore {
  /** How far inland of a wall each spot is, for whatever has to stop there:
   *  see SHORE_GLSL. */
  edge: THREE.DataTexture;
  /** Stretches of quay to pave: x and z at each end, and how far in. */
  hard: ReadonlyArray<readonly [number, number, number, number, number]>;
  /** The top edge of the rocks, a piece at a time: where each starts, the way
   *  out over the water, and how long it is. Land is on the left. */
  brink: ReadonlyArray<{
    x: number;
    z: number;
    ox: number;
    oz: number;
    long: number;
  }>;
  /** Metres from the water's edge, less than nothing if out in it, or a long
   *  way if there is none near. */
  inland(x: number, z: number): number;
  /** Whether the land nearest to there stops at an edge, and does not slope
   *  into the water. */
  sheer(x: number, z: number): boolean;
  build(map: MapData): THREE.Group;
}

/** The ground being shaped to the shore. */
interface Shaping {
  pieces: Array<ShorePiece>;
  /** Keeps ground, or a copy of it, down on the banks of SHORE.banks. */
  hold(grid: Grid): void;
  /** Whether a post of the ground is on the slope of one of them. */
  onBank(post: number): boolean;
  /** The heights of the land before the shore was cut in it. */
  uncut: Float32Array;
  /** Brings the ground out to the walls. After the roads are levelled. */
  finish(): void;
  /** Starts the bank behind a low quay a whole square back from it, or the
   *  ground would be over the top of the wall by the time it got there. After
   *  the pavements, which bank up to themselves. */
  keepLow(): void;
}

/** Metres to a pixel of the edge picture, and how far each way it knows. */
const CELL = 1.5;
const KNOWN = 15;
/** What its second part is right beside the water of a wall, out of 255. Well
 *  under the half that says it is walled, or the wall would seem to go on. */
const BESIDE = 90;
/** Rows of that picture worked out at once. */
const STRIP = 128;
/** How many pieces of the shore are looked over together: see `nearest`. */
const BUNCH = 24;
/** No piece of the shore is this long, metres. */
const LONGEST = 30;

/** Shader source: metres inland of the nearest sea wall; less than nothing
 *  is out over the water, and KNOWN is nowhere near one. The picture's second
 *  part says whether the shore it is measured from is walled at all; and where
 *  it is not, how near the water of one that is: 1 is right beside it. */
/** How many squares of the shore's picture each dot of it stands for, each
 *  way: see `thinEdge`. */
let every = 1;

/** Keeps only every so many dots of the picture of the shore. It is distances
 *  that are in it, so all that goes is the sharpness of the corners. Before
 *  anything is made that reads it. */
export function thinEdge(edge: THREE.DataTexture, by: number): void {
  if (by === 1) {
    return;
  }
  every = by;
  const {data, width, height} = edge.image as {
    data: Uint8Array;
    width: number;
    height: number;
  };
  const wide = Math.ceil(width / by);
  const tall = Math.ceil(height / by);
  const kept = new Uint8Array(wide * tall * 2);
  for (let j = 0; j < tall; j++) {
    for (let i = 0; i < wide; i++) {
      const from = (j * width + i) * by * 2;
      kept[(j * wide + i) * 2] = data[from];
      kept[(j * wide + i) * 2 + 1] = data[from + 1];
    }
  }
  letGo(data);
  edge.image = {data: kept, width: wide, height: tall};
}

export const SHORE_GLSL = (g: Grid): string => /* glsl */ `
uniform sampler2D shoreEdge;
vec2 shoreAt(vec2 p) {
  vec2 at = (p - vec2(${g.x0.toFixed(1)}, ${g.z0.toFixed(1)})) / ${(CELL * every).toFixed(1)} + 0.5;
  vec2 e = textureLod(shoreEdge, at / vec2(textureSize(shoreEdge, 0)), 0.0).rg;
  return e.g > 0.5
    ? vec2(e.r * ${(KNOWN * 2).toFixed(1)} - ${KNOWN.toFixed(1)}, 1.0)
    : vec2(${KNOWN.toFixed(1)}, min(1.0, e.g / ${(BESIDE / 255).toFixed(4)}) * 0.999);
}
float inlandOf(vec2 p) { return shoreAt(p).x; }
`;

export function shapeShore(map: MapData): Shaping {
  const g = map.ground;
  const sure = map.sure ?? new Uint8Array(g.h.length);
  const pieces = shorePieces(map);

  const beside = riverCap(map);

  // The elevation data is a 30 m blur of hillside, treetops and roofs, and
  // has the quays eight metres up. Behind a wall the land starts at the
  // height of a quay and only then climbs.
  const walls = pieces.filter(walled);
  const back = nearestPiece(
    walls,
    g.x0,
    g.z0,
    g.cell,
    g.width,
    g.height,
    SHORE.lowTo,
  );
  for (let k = 0; k < g.h.length; k++) {
    const d = back.d[k];
    if (back.piece[k] < 0 || d <= 0 || sure[k]) {
      continue;
    }
    const town = townness(
      g.x0 + (k % g.width) * g.cell,
      g.z0 + Math.floor(k / g.width) * g.cell,
    );
    const w = walls[back.piece[k]];
    if (within(SHORE.riverWall, w.ax, w.az)) {
      // It is rock from the edge of the road up: see `riverCap`.
      continue;
    }
    const most =
      SHORE.quay +
      Math.max(0, d - THREE.MathUtils.lerp(12, 26, town)) *
        THREE.MathUtils.lerp(SHORE.climb[1], SHORE.climb[0], town);
    if (g.h[k] > most) {
      const t = THREE.MathUtils.smoothstep(d, SHORE.lowTo * 0.5, SHORE.lowTo);
      g.h[k] = most + (g.h[k] - most) * t;
    }
  }

  // The wooded bank from Scilly round to Summercove has the same trouble:
  // the walk along its foot is just above the rocks, and the data, seeing
  // treetops, has it as high as a house.
  const banks = pieces.filter(p => p.bank);
  const foot = nearestPiece(
    banks,
    g.x0,
    g.z0,
    g.cell,
    g.width,
    g.height,
    SHORE.bankTo,
  );
  /** How far in from the rocks each post's own bank starts to climb. */
  const ledges = foot.piece.map(n =>
    n < 0 ? 0 : bankAt(banks[n].ax, banks[n].az),
  );
  // Which piece is nearest each post, and how far inland of it the post is.
  const near = nearestPiece(pieces, g.x0, g.z0, g.cell, g.width, g.height, 26);
  const far = SHORE.farBank;
  const slope = nearestPiece(
    // Only the side that has the water to the south of it.
    pieces.filter(p => p.oz > 0 && within(far.box, p.ax, p.az)),
    g.x0,
    g.z0,
    g.cell,
    g.width,
    g.height,
    far.reach,
  );
  /** Holds the ground down along those banks. The roads' own smoothed
   *  heights need it too, or the walk is lifted straight back up. */
  const hold = (grid: Grid): void => {
    for (let k = 0; k < grid.h.length; k++) {
      if (sure[k]) {
        continue;
      }
      const d = foot.d[k];
      if (foot.piece[k] >= 0 && d > 0) {
        const most =
          SHORE.bankFoot + Math.max(0, d - ledges[k]) * SHORE.bankClimb;
        grid.h[k] = Math.min(grid.h[k], most);
      }
      if (slope.piece[k] >= 0 && slope.d[k] > 0) {
        grid.h[k] = Math.min(grid.h[k], far.foot + slope.d[k] * far.climb);
      }
      const {box, foot: low, level, climb} = SHORE.track;
      if (
        near.piece[k] >= 0 &&
        near.d[k] > 0 &&
        within(
          box,
          grid.x0 + (k % grid.width) * grid.cell,
          grid.z0 + Math.floor(k / grid.width) * grid.cell,
        )
      ) {
        grid.h[k] = Math.min(
          grid.h[k],
          low + Math.max(0, near.d[k] - level) * climb,
        );
      }
      const n = back.piece[k];
      if (
        n >= 0 &&
        back.d[k] > 0 &&
        back.d[k] < SHORE.dockFlat + 14 &&
        within(SHORE.dockWall, walls[n].ax, walls[n].az)
      ) {
        grid.h[k] = Math.min(
          grid.h[k],
          SHORE.quay + Math.max(0, back.d[k] - SHORE.dockFlat) * SHORE.climb[1],
        );
      }
      grid.h[k] = Math.min(
        grid.h[k],
        beside(
          grid.x0 + (k % grid.width) * grid.cell,
          grid.z0 + Math.floor(k / grid.width) * grid.cell,
        ),
      );
    }
  };
  hold(g);

  const before = {...g, h: g.h.slice()};
  /** The height the land gets to once it is clear of the shore. */
  const inland = (
    p: ShorePiece,
    x: number,
    z: number,
    d: number,
    from: number,
  ): number => {
    const back = Math.max(0, from + 2 - d);
    const high = Math.max(
      SHORE.floor,
      heightAt(before, x - p.ox * back, z - p.oz * back),
    );
    // The road to the Dock is level behind its wall, and the hill only starts
    // on the other side of it.
    return p.edge && within(SHORE.dockWall, p.ax, p.az)
      ? Math.min(
          high,
          SHORE.quay + Math.max(0, d - SHORE.dockFlat) * SHORE.climb[1],
        )
      : high;
  };
  for (let k = 0; k < g.h.length; k++) {
    const n = near.piece[k];
    if (n < 0) {
      continue;
    }
    const p = pieces[n];
    const d = near.d[k];
    const x = g.x0 + (k % g.width) * g.cell;
    const z = g.z0 + Math.floor(k / g.width) * g.cell;
    // How far in it is before the land is as high as it is going to be.
    const run = sure[k] ? SHORE.sureFrom : SHORE.run;
    if (sure[k] && d > run) {
      continue;
    }
    if (p.bank && d > 0) {
      g.h[k] = Math.max(g.h[k], SHORE.bankFoot);
    } else if (d < 0) {
      g.h[k] = d * SHORE.bed;
    } else if (p.edge) {
      g.h[k] = inland(p, x, z, d, run);
    } else if (d < run) {
      const beach = d * SHORE.slope;
      const t = d / run;
      g.h[k] = beach + (inland(p, x, z, d, run) - beach) * t * t * (3 - 2 * t);
    }
  }

  /** Where each wall stops, with no more wall beyond. */
  const ends: Array<readonly [number, number]> = [];
  pieces.forEach((p, n) => {
    const [q, r] = [pieces[n - 1], pieces[n + 1]];
    if (p.edge && !(q?.edge && q.bx === p.ax && q.bz === p.az)) {
      ends.push([p.ax, p.az]);
    }
    if (p.edge && !(r?.edge && r.ax === p.bx && r.az === p.bz)) {
      ends.push([p.bx, p.bz]);
    }
  });
  /** Whether a spot this far out from a wall is by the end of it. */
  const atEnd = (x: number, z: number, out: number): boolean => {
    const along = Math.max(SHORE.wallEnd, out * SHORE.wallTaper);
    return ends.some(
      ([ex, ez]) => (x - ex) ** 2 + (z - ez) ** 2 < out * out + along * along,
    );
  };
  /** The quays with a bank behind them, and not level ground. */
  const low = new Set<ShorePiece>();
  return {
    pieces,
    hold,
    uncut: before.h,
    onBank: post =>
      !sure[post] &&
      foot.piece[post] >= 0 &&
      foot.d[post] > ledges[post] &&
      foot.d[post] < SHORE.bankTo - 4,
    finish() {
      const back = SHORE.wallBack;
      for (const p of pieces) {
        p.ta = heightAt(g, p.ax - p.ox * back, p.az - p.oz * back);
        p.tb = heightAt(g, p.bx - p.ox * back, p.bz - p.oz * back);
        const post =
          Math.round((p.az - p.oz * back - g.z0) / g.cell) * g.width +
          Math.round((p.ax - p.ox * back - g.x0) / g.cell);
        if (p.edge === "quay" && sure[post]) {
          low.add(p);
          p.ta = Math.min(p.ta, SHORE.sureQuay);
          p.tb = Math.min(p.tb, SHORE.sureQuay);
        }
      }
      // A quay is level, or climbs with the road: not up and down with every
      // post of the ground.
      for (let again = 0; again < SHORE.easePasses; again++) {
        for (let k = 0; k + 1 < pieces.length; k++) {
          const p = pieces[k];
          const q = pieces[k + 1];
          if (p.bx === q.ax && p.bz === q.az) {
            p.tb = q.ta = (p.ta + p.tb + q.ta + q.tb) / 4;
          }
        }
      }
      for (let k = 0; k < g.h.length; k++) {
        const n = near.piece[k];
        if (n < 0 || !pieces[n].edge) {
          continue;
        }
        const p = pieces[n];
        const d = near.d[k];
        const x = g.x0 + (k % g.width) * g.cell;
        const z = g.z0 + Math.floor(k / g.width) * g.cell;
        const top = p.ta + (p.tb - p.ta) * along(p, x, z);
        if (d < 0 && atEnd(x, z, -d)) {
          // Lifted to the top of a wall that does not go this far, it would be
          // a cone of earth stood in the water at the end of it.
          continue;
        }
        if (d < 0) {
          g.h[k] = d > -g.cell * 1.6 ? top : Math.min(g.h[k], SHORE.deep);
        } else if (d < back) {
          g.h[k] = top;
        }
      }
    },
    keepLow() {
      for (let k = 0; k < g.h.length; k++) {
        const p = pieces[near.piece[k]];
        // One even slope from there up to whatever is behind it: a drop from
        // one post to the next comes out as a row of peaks.
        const up =
          Math.max(0, near.d[k] - g.cell * Math.SQRT2) * SHORE.sureBank;
        if (p && low.has(p)) {
          const x = g.x0 + (k % g.width) * g.cell;
          const z = g.z0 + Math.floor(k / g.width) * g.cell;
          g.h[k] = Math.min(g.h[k], p.ta + (p.tb - p.ta) * along(p, x, z) + up);
        }
      }
    },
  };
}

/** Writes into the picture of the shore how near each dot is to the water off a
 *  wall, where that stops and there is a bottom to be seen again. */
function besideWalls(
  data: Uint8Array,
  width: number,
  height: number,
  off: ReadonlyArray<number>,
): void {
  const reach = Math.ceil(WATER.wallEase / CELL);
  const open = (k: number): boolean => data[k * 2 + 1] <= BESIDE;
  for (const k of off) {
    const i = k % width;
    const j = Math.floor(k / width);
    if (i < 1 || j < 1 || i > width - 2 || j > height - 2) {
      continue;
    }
    // Only from round the outside of it.
    if (!open(k - 1) && !open(k + 1) && !open(k - width) && !open(k + width)) {
      continue;
    }
    for (let v = -reach; v <= reach; v++) {
      for (let u = -reach; u <= reach; u++) {
        const [x, y] = [i + u, j + v];
        if (x < 0 || y < 0 || x >= width || y >= height) {
          continue;
        }
        const at = y * width + x;
        const how = 1 - (Math.hypot(u, v) * CELL) / WATER.wallEase;
        if (how > 0 && open(at)) {
          data[at * 2 + 1] = Math.max(data[at * 2 + 1], how * BESIDE);
        }
      }
    }
  }
}

/** The shore, once the ground has been shaped to it. */
export async function standShore(
  g: Grid,
  pieces: Array<ShorePiece>,
): Promise<Shore> {
  const width = Math.ceil(((g.width - 1) * g.cell) / CELL) + 1;
  const height = Math.ceil(((g.height - 1) * g.cell) / CELL) + 1;
  const data = new Uint8Array(width * height * 2).fill(255);
  // A strip at a time. It takes eight times the room that the picture does,
  // which for all of it at once is a quarter of a gigabyte.
  const room = roomFor(width * (STRIP + 2));
  /** The dots that are out in the water off a wall. */
  const off: Array<number> = [];
  for (let from = 0; from < height; from += STRIP) {
    await breathe();
    const to = Math.min(height, from + STRIP);
    // And a row more on each side, to see what its neighbours are.
    const top = Math.max(0, from - 1);
    const rows = Math.min(height, to + 1) - top;
    const z0 = g.z0 + top * CELL;
    const z1 = z0 + rows * CELL;
    const near = pieces.filter(
      p =>
        Math.max(p.az, p.bz) > z0 - KNOWN - CELL &&
        Math.min(p.az, p.bz) < z1 + KNOWN + CELL,
    );
    const fine = nearestPiece(near, g.x0, z0, CELL, width, rows, KNOWN, room);
    for (let k = (from - top) * width; k < (to - top) * width; k++) {
      const at = (top * width + k) * 2;
      const n = fine.piece[k];
      data[at + 1] = n >= 0 && near[n].edge ? 255 : 0;
      if (n >= 0) {
        data[at] = Math.round(((fine.d[k] + KNOWN) / (KNOWN * 2)) * 255);
        if (near[n].edge && fine.d[k] < 0) {
          off.push(at / 2);
        }
      }
    }
    // Out where nothing is known the picture is blank. Its last pixels over
    // the water are carried on one further, or halfway from "far out" to
    // "nowhere near" would read as a wall, and draw a line of foam along it.
    const first = Math.max(from, 1) - top;
    const last = Math.min(to, height - 1) - top;
    for (let k = 0; k < rows * width; k++) {
      if (fine.piece[k] < 0 || fine.d[k] >= 0) {
        continue;
      }
      for (let v = -width; v <= width; v += width) {
        for (let o = k + v - 1; o <= k + v + 1; o++) {
          if (o >= first * width && o < last * width && fine.piece[o] < 0) {
            data[(top * width + o) * 2] = 0;
          }
        }
      }
    }
  }
  letGo(room.piece, room.d, room.best, room.lean);
  besideWalls(data, width, height, off);
  const edge = new THREE.DataTexture(
    data,
    width,
    height,
    THREE.RGFormat,
    THREE.UnsignedByteType,
  );
  edge.magFilter = edge.minFilter = THREE.LinearFilter;
  edge.unpackAlignment = 1;
  edge.needsUpdate = true;

  // Asked for tens of thousands of trees, and for every step anybody takes. So
  // they are kept a few together, with a box round them, and most of the few
  // are passed over without looking at one.
  const bunches: Array<{
    few: Array<ShorePiece>;
    x0: number;
    x1: number;
    z0: number;
    z1: number;
  }> = [];
  for (let k = 0; k < pieces.length; k += BUNCH) {
    const few = pieces.slice(k, k + BUNCH);
    const xs = few.flatMap(p => [p.ax, p.bx]);
    const zs = few.flatMap(p => [p.az, p.bz]);
    bunches.push({
      few,
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      z0: Math.min(...zs),
      z1: Math.max(...zs),
    });
  }
  /** The one that was nearest last time, which is seldom far off now. */
  let guess: ShorePiece | undefined = pieces[0];

  const nearest = (x: number, z: number): {d: number; edge: Edge | null} => {
    // None further off than the guess can be the nearest.
    let most = Infinity;
    if (guess) {
      const t = along(guess, x, z);
      const dx = x - (guess.ax + (guess.bx - guess.ax) * t);
      const dz = z - (guess.az + (guess.bz - guess.az) * t);
      most = Math.sqrt(dx * dx + dz * dz) + 0.01;
    }
    let best = Infinity;
    let d = Infinity;
    let lean = 0;
    let edge: Edge | null = null;
    for (const {few, x0, x1, z0, z1} of bunches) {
      const bx = Math.max(0, x0 - x, x - x1);
      const bz = Math.max(0, z0 - z, z - z1);
      const near = Math.min(most, best + 0.01);
      if (bx * bx + bz * bz > near * near) {
        continue;
      }
      for (const p of few) {
        // They are short: from one end it is plain which are too far off.
        const ex = x - p.ax;
        const ez = z - p.az;
        const reach = best + LONGEST;
        if (ex * ex + ez * ez > reach * reach) {
          continue;
        }
        const t = along(p, x, z);
        const dx = x - (p.ax + (p.bx - p.ax) * t);
        const dz = z - (p.az + (p.bz - p.az) * t);
        const far = Math.sqrt(dx * dx + dz * dz);
        if (far > best + 1e-3) {
          continue;
        }
        // Two that share a corner are as near as each other off the end of
        // it, and only one of them is right: see nearestPiece. The wrong one
        // puts whole fields out at sea.
        const side = -(dx * p.ox + dz * p.oz);
        const square = Math.abs(side) / (far + 1e-6);
        if (far > best - 1e-3 && square <= lean) {
          continue;
        }
        best = Math.min(best, far);
        lean = square;
        d = side < 0 ? -far : far;
        edge = p.edge;
        guess = p;
      }
    }
    return {d, edge};
  };

  return {
    edge,
    brink: pieces
      .filter(p => p.edge === "rock")
      .map(p => ({
        x: p.ax,
        z: p.az,
        ox: p.ox,
        oz: p.oz,
        long: Math.hypot(p.bx - p.ax, p.bz - p.az),
      })),
    inland: (x, z) => nearest(x, z).d,
    sheer: (x, z) => nearest(x, z).edge !== null,
    hard: pieces
      .filter(walled)
      .filter(
        p =>
          !SHORE.verges.some(
            ([x0, z0, x1, z1]) =>
              p.ax > x0 && p.ax < x1 && p.az > z0 && p.az < z1,
          ),
      )
      .map(p => [p.ax, p.az, p.bx, p.bz, p.edge === "parapet" ? 3.5 : 9]),
    build: map => buildWalls(pieces, onToBridges(map)),
  };
}

/** How far in the ledge of the bank here reaches, or -1 if there is none. */
function bankAt(x: number, z: number): number {
  const bank = SHORE.banks.find(
    ([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1,
  );
  return bank ? bank[4] : -1;
}

/** The highest the ground may be beside the river road: as high as the road on
 *  the side of the water, and as the rocks on the other. Endless elsewhere. */
function riverCap(map: MapData): (x: number, z: number) => number {
  const R = SHORE.riverRoad;
  const {roads} = map;
  const parts: Array<[number, number, number, number]> = [];
  for (let i = 0; i < roads.count; i++) {
    if (map.names[roads.meta.name[i]] !== R.name) {
      continue;
    }
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const at = (roads.starts[i] + k) * 2;
      const [ax, az, bx, bz] = roads.coords.subarray(at, at + 4);
      if (within(R.box, ax, az) && within(R.box, bx, bz)) {
        // All of them going west, so that the hill is on the right.
        parts.push(ax >= bx ? [ax, az, bx, bz] : [bx, bz, ax, az]);
      }
    }
  }
  const [x0, z0, x1, z1] = R.box;
  return (x, z) => {
    if (x < x0 - R.reach || x > x1 || z < z0 - R.reach || z > z1) {
      return Infinity;
    }
    let least: number = R.reach;
    let high = Infinity;
    for (const [ax, az, bx, bz] of parts) {
      const dx = bx - ax;
      const dz = bz - az;
      const t = THREE.MathUtils.clamp(
        ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1),
        0,
        1,
      );
      const px = ax + dx * t;
      const d = Math.hypot(x - px, z - az - dz * t);
      if (d < least) {
        least = d;
        const hill = (x - ax) * -dz + (z - az) * dx > 0;
        high =
          THREE.MathUtils.lerp(
            R.top,
            SHORE.quay,
            THREE.MathUtils.smoothstep(px, R.rise[1], R.rise[0]),
          ) + (hill ? Math.max(0, d - R.ledge) * R.climb : 0);
      }
    }
    return high;
  };
}

const walled = (p: ShorePiece): boolean => p.edge !== null && p.edge !== "rock";

const EDGES: ReadonlyArray<Edge | null> = [
  null,
  "parapet",
  "promenade",
  "quay",
  "rock",
];
const MM = 1000;

/** A piece as a row of whole numbers, and back. */
export const pieceRow = (p: ShorePiece): Array<number> => [
  ...[p.ax, p.az, p.bx, p.bz, p.ta, p.tb].map(v => Math.round(v * MM)),
  EDGES.indexOf(p.edge),
  p.bank ? 1 : 0,
];

export function pieceFrom(row: ReadonlyArray<number>): ShorePiece {
  const [ax, az, bx, bz, ta, tb] = row.map(v => v / MM);
  const len = Math.hypot(bx - ax, bz - az) || 1;
  return {
    ...{ax, az, bx, bz, ta, tb},
    ox: -(bz - az) / len,
    oz: (bx - ax) / len,
    edge: EDGES[row[6]],
    bank: row[7] === 1,
  };
}

/** How far along a piece a spot is, 0..1. */
function along(p: ShorePiece, x: number, z: number): number {
  const dx = p.bx - p.ax;
  const dz = p.bz - p.az;
  const t = ((x - p.ax) * dx + (z - p.az) * dz) / (dx * dx + dz * dz || 1);
  return Math.min(1, Math.max(0, t));
}

/** For each of a grid of spots: the piece of shore nearest to it, or -1, and
 *  how far inland of that it is; and what is kept while finding out. */
interface Room {
  piece: Int32Array;
  d: Float32Array;
  best: Float32Array;
  lean: Float32Array;
}

const roomFor = (spots: number): Room => ({
  piece: new Int32Array(spots),
  d: new Float32Array(spots),
  best: new Float32Array(spots),
  lean: new Float32Array(spots),
});

function nearestPiece(
  pieces: ReadonlyArray<ShorePiece>,
  x0: number,
  z0: number,
  cell: number,
  width: number,
  height: number,
  reach: number,
  /** To do it in, if it is to be done again and again. */
  room: Room = roomFor(width * height),
): Room {
  const {piece, d, best, lean} = room;
  piece.fill(-1);
  best.fill(reach);
  lean.fill(0);
  pieces.forEach((p, n) => {
    const i0 = Math.max(
      0,
      Math.ceil((Math.min(p.ax, p.bx) - reach - x0) / cell),
    );
    const i1 = Math.min(
      width - 1,
      Math.floor((Math.max(p.ax, p.bx) + reach - x0) / cell),
    );
    const j0 = Math.max(
      0,
      Math.ceil((Math.min(p.az, p.bz) - reach - z0) / cell),
    );
    const j1 = Math.min(
      height - 1,
      Math.floor((Math.max(p.az, p.bz) + reach - z0) / cell),
    );
    for (let j = j0; j <= j1; j++) {
      const z = z0 + j * cell;
      for (let i = i0; i <= i1; i++) {
        const x = x0 + i * cell;
        const t = along(p, x, z);
        const dx = x - (p.ax + (p.bx - p.ax) * t);
        const dz = z - (p.az + (p.bz - p.az) * t);
        const far = Math.sqrt(dx * dx + dz * dz);
        const k = j * width + i;
        if (far > best[k] + 1e-3) {
          continue;
        }
        // Off the end of two pieces that share a corner both are as near as
        // each other, and only the one more squarely faced knows which side
        // of the shore this is.
        const side = -(dx * p.ox + dz * p.oz);
        const square = Math.abs(side) / (far + 1e-6);
        if (far > best[k] - 1e-3 && square <= lean[k]) {
          continue;
        }
        best[k] = Math.min(best[k], far);
        lean[k] = square;
        piece[k] = n;
        d[k] = side < 0 ? -far : far;
      }
    }
  });
  return room;
}

/** The coast as whole lines. The map draws it in several that meet end to
 *  start, often in the middle of a quay, and a wall built along each on its
 *  own has a gap at the join. */
function coasts(lines: MapData["lines"]): Array<Array<{x: number; z: number}>> {
  const all: Array<Array<{x: number; z: number}>> = [];
  for (let i = 0; i < lines.count; i++) {
    if (lines.meta.kind[i] === LINE.coast && lines.counts[i] > 1) {
      all.push(
        Array.from({length: lines.counts[i]}, (_, k) => ({
          x: lines.coords[(lines.starts[i] + k) * 2],
          z: lines.coords[(lines.starts[i] + k) * 2 + 1],
        })),
      );
    }
  }
  for (let k = 0; k < all.length; k++) {
    for (;;) {
      const end = all[k][all[k].length - 1];
      const next = all.findIndex(
        (o, n) => n !== k && Math.hypot(o[0].x - end.x, o[0].z - end.z) < 0.6,
      );
      if (next < 0) {
        break;
      }
      all[k].push(...all[next].slice(1));
      all.splice(next, 1);
      if (next < k) {
        k--;
      }
    }
  }
  return all;
}

/** The tide line in even steps, each marked with what stands along it. */
function shorePieces(map: MapData): Array<ShorePiece> {
  const {lines, ground} = map;
  const roads = roadsNear(map);
  const houses = housesNear(map);
  // The River Stick is mud and scrub up to the road all the way along.
  const creek = STICK.shore;
  const all: Array<ShorePiece> = [];
  for (const coast of coasts(lines)) {
    const pts: Array<{x: number; z: number}> = [];
    for (const {x, z} of coast) {
      const last = pts[pts.length - 1];
      if (last) {
        const n = Math.max(
          1,
          Math.round(Math.hypot(x - last.x, z - last.z) / SHORE.step),
        );
        for (let s = 1; s <= n; s++) {
          pts.push({
            x: last.x + ((x - last.x) * s) / n,
            z: last.z + ((z - last.z) * s) / n,
          });
        }
      } else {
        pts.push({x, z});
      }
    }
    if (pts.length < 2) {
      continue;
    }
    // Which way is out, softened round the corners.
    const out = pts.map((_, k) => {
      const a = pts[Math.max(0, k - 1)];
      const b = pts[Math.min(pts.length - 1, k + 1)];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return {x: -(b.z - a.z) / len, z: (b.x - a.x) / len};
    });
    const edges = pts.map((p, k): Edge | null => {
      const o = out[k];
      const behind = heightAt(ground, p.x - o.x * 18, p.z - o.z * 18);
      const house =
        behind < SHORE.highest && houses(p.x - o.x * 6, p.z - o.z * 6);
      const road = roads(p.x, p.z);
      // Out of town, a road this high above the water is on a cliff.
      const quayside =
        behind < SHORE.highest ||
        townness(p.x, p.z) > SHORE.townEdge ||
        (road !== null && SHORE.walled.includes(road.name));
      if (
        SHORE.wooded.some(
          ([x0, z0, x1, z1]) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1,
        )
      ) {
        return null;
      }
      if (
        p.x > creek[0] &&
        p.x < creek[2] &&
        p.z > creek[1] &&
        p.z < creek[3]
      ) {
        // Where the road runs along the water it is on a bank faced with
        // rock; elsewhere the fields come down to the mud.
        return road && road.d < STICK.rocky && road.half > STICK.rockyHalf
          ? "rock"
          : null;
      }
      if (within(SHORE.dockRocks, p.x, p.z)) {
        return "rock";
      }
      if (road && quayside && road.d < SHORE.roadNear) {
        if (
          within(SHORE.dockWall, p.x, p.z) ||
          within(SHORE.riverWall, p.x, p.z)
        ) {
          return "parapet";
        }
        if (SHORE.natural.includes(road.name)) {
          return house ? "quay" : null;
        }
        const [x0, z0, x1, z1] = SHORE.promenade;
        return p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1
          ? "promenade"
          : "parapet";
      }
      return house ? "quay" : null;
    });
    evenOut(edges);
    const banked = pts.map((p, k) => !edges[k] && bankAt(p.x, p.z) >= 0);
    banked.forEach((is, k) => {
      if (is) {
        edges[k] = "rock";
      }
    });
    // A road and its pavement must fit behind the wall, whatever the map's
    // two lines say: where they do not, the wall stands further out.
    let push = pts.map((p, k) => {
      const road = edges[k] || banked[k] ? roads(p.x, p.z) : null;
      const [spare, most] = banked[k]
        ? [SHORE.bankSpare, SHORE.bankPush]
        : [0.7, SHORE.pushMost];
      // There is no room at all behind the one on the way to the Dock.
      // Nor by the river, but for the pavement.
      const river = within(SHORE.riverWall, p.x, p.z);
      if (road && road.d < 12 && (river || within(SHORE.dockWall, p.x, p.z))) {
        return THREE.MathUtils.clamp(
          road.half + (river ? SHORE.riverSpare : SHORE.dockSpare) - road.d,
          -SHORE.dockIn,
          most,
        );
      }
      return road ? Math.min(most, Math.max(0, road.half + spare - road.d)) : 0;
    });
    for (let again = 0; again < 3; again++) {
      push = push.map((v, k) =>
        Math.max(v, ((push[k - 1] ?? v) + v + (push[k + 1] ?? v)) / 3),
      );
    }
    pts.forEach((p, k) => {
      p.x += out[k].x * push[k];
      p.z += out[k].z * push[k];
    });
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k];
      const b = pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.05) {
        continue;
      }
      all.push({
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        ox: -(b.z - a.z) / len,
        oz: (b.x - a.x) / len,
        edge: edges[k] && edges[k + 1] ? edges[k] : null,
        bank: banked[k],
        ta: 0,
        tb: 0,
      });
    }
  }
  return all;
}

/** Whether a spot is in a box: x and z, then x and z. */
export function within(
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  x: number,
  z: number,
): boolean {
  return x > x0 && x < x1 && z > z0 && z < z1;
}

/** Closes short gaps in a wall and drops stretches too short to be one. */
function evenOut(edges: Array<Edge | null>): void {
  const runs = (walled: boolean, shortest: number): void => {
    let k = 0;
    while (k < edges.length) {
      let end = k;
      while (end < edges.length && (edges[end] !== null) === walled) {
        end++;
      }
      if (end === k) {
        k++;
        continue;
      }
      // A gap at the end of a line counts too: the map draws the coast in
      // several pieces, and they join in the middle of a quay.
      const inside = k > 0 || end < edges.length;
      if ((end - k) * SHORE.step < shortest && (walled || inside)) {
        edges.fill(walled ? null : (edges[k - 1] ?? edges[end]), k, end);
      }
      k = end;
    }
  };
  runs(false, SHORE.gapClosed);
  runs(true, SHORE.shortest);
}

/** The nearest road that could run along a quay: how far off its middle is,
 *  how far from there to the back of its pavement, and its name. */
function roadsNear(
  map: MapData,
): (x: number, z: number) => {d: number; half: number; name: string} | null {
  const {roads} = map;
  const size = 40;
  const cells = new Map<string, Array<[number, number]>>();
  for (let i = 0; i < roads.count; i++) {
    if (roads.meta.kind[i] > 4 || (roads.meta.flags[i] & 1) === 1) {
      continue;
    }
    const s = roads.starts[i];
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const xs = [roads.coords[(s + k) * 2], roads.coords[(s + k + 1) * 2]];
      const zs = [
        roads.coords[(s + k) * 2 + 1],
        roads.coords[(s + k + 1) * 2 + 1],
      ];
      for (
        let cj = Math.floor((Math.min(...zs) - size) / size);
        cj <= Math.floor((Math.max(...zs) + size) / size);
        cj++
      ) {
        for (
          let ci = Math.floor((Math.min(...xs) - size) / size);
          ci <= Math.floor((Math.max(...xs) + size) / size);
          ci++
        ) {
          const key = `${ci},${cj}`;
          const list = cells.get(key) ?? [];
          list.push([i, s + k]);
          cells.set(key, list);
        }
      }
    }
  }
  return (x, z) => {
    let best: {d: number; half: number; name: string} | null = null;
    const list =
      cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? [];
    for (const [i, k] of list) {
      const ax = roads.coords[k * 2];
      const az = roads.coords[k * 2 + 1];
      const dx = roads.coords[k * 2 + 2] - ax;
      const dz = roads.coords[k * 2 + 3] - az;
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
      );
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (!best || d < best.d) {
        const kind = roads.meta.kind[i];
        const called = roads.meta.name[i];
        const name = called === NO_NAME ? "" : map.names[called];
        // Where there is only the one footpath it is not on the water's side.
        const path = STREETS.footpaths.some(
          f => f.road === name && within(f.box, x, z),
        )
          ? 0
          : (STREETS.pavement[kind] ?? 0);
        best = {d, half: ROADS.widths[kind] / 2 + path, name};
      }
    }
    return best;
  };
}

/** Whether a building stands close to a spot. */
function housesNear(map: MapData): (x: number, z: number) => boolean {
  const size = SHORE.houseNear / 2;
  const cells = new Set<string>();
  const {buildings} = map;
  for (let i = 0; i < buildings.count; i++) {
    const s = buildings.starts[i];
    const n = buildings.counts[i];
    for (let k = 0; k < n; k++) {
      const ax = buildings.coords[(s + k) * 2];
      const az = buildings.coords[(s + k) * 2 + 1];
      const bx = buildings.coords[(s + ((k + 1) % n)) * 2];
      const bz = buildings.coords[(s + ((k + 1) % n)) * 2 + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / size) || 1;
      for (let t = 0; t <= steps; t++) {
        cells.add(
          `${Math.floor((ax + ((bx - ax) * t) / steps) / size)},${Math.floor(
            (az + ((bz - az) * t) / steps) / size,
          )}`,
        );
      }
    }
  }
  return (x, z) => {
    const ci = Math.floor(x / size);
    const cj = Math.floor(z / size);
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        if (cells.has(`${ci + i},${cj + j}`)) {
          return true;
        }
      }
    }
    return false;
  };
}

/** Whether a bit of wall is where a road goes out on to a bridge, level with
 *  it. A sea wall built all along the shore would be built across the road. */
function onToBridges(map: MapData): (p: ShorePiece) => boolean {
  const {roads, ground} = map;
  const ways: Array<{
    line: ReadonlyArray<number>;
    half: number;
    high: number;
  }> = [];
  for (let i = 0; i < roads.count; i++) {
    const n = roads.counts[i];
    if ((roads.meta.flags[i] & 1) === 0 || n < 2) {
      continue;
    }
    const at = (k: number): [number, number] => {
      const c = (roads.starts[i] + k) * 2;
      return [roads.coords[c], roads.coords[c + 1]];
    };
    // From each end, as far as the water could be.
    for (const [end, step] of [
      [0, 1],
      [n - 1, -1],
    ]) {
      let went = 0;
      for (let k = end; k + step >= 0 && k + step < n; k += step) {
        const [a, b] = [at(k), at(k + step)];
        ways.push({
          line: [...a, ...b],
          half: ROADS.widths[roads.meta.kind[i]] / 2 + SHORE.bridgeSpare,
          high: heightAt(ground, ...at(end)),
        });
        went += Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (went > SHORE.bridgeEnd) {
          break;
        }
      }
    }
  }
  return p => {
    const x = (p.ax + p.bx) / 2;
    const z = (p.az + p.bz) / 2;
    return ways.some(({line: [ax, az, bx, bz], half, high}) => {
      const dx = bx - ax;
      const dz = bz - az;
      const t = THREE.MathUtils.clamp(
        ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1),
        0,
        1,
      );
      return (
        Math.hypot(x - ax - dx * t, z - az - dz * t) < half &&
        Math.abs(p.ta - high) < 1.2
      );
    });
  };
}

function buildWalls(
  pieces: ReadonlyArray<ShorePiece>,
  bridged: (p: ShorePiece) => boolean,
): THREE.Group {
  const b = new MeshBuilder();
  b.bare(0.8);
  // The face of the land itself. With any of it left out there is a hole in
  // the shore, and the surf to be seen through it, under the fields.
  const face = new MeshBuilder({whole: true});
  face.bare(0.8);
  const random = rng(1601);
  const stone = new Paint(SHORE.stone, LAYER.ashlar);
  const rubble = new Paint(SHORE.rubble, LAYER.stone);
  const slates = new Paint(SHORE.slate, LAYER.stacked);
  const weed = new Paint(SHORE.weed, LAYER.stone);
  const coping = new Paint(SHORE.coping, LAYER.concrete);
  const setts = new Paint(SHORE.setts, LAYER.setts);
  const iron = new THREE.Color(SHORE.iron);
  const v = (x: number, y: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z);
  /** Metres walked along the shore, for spacing things out. */
  let walked = 0;
  let post: THREE.Vector3 | null = null;

  /** The mitred way out at a piece's end, so pieces meet without a gap. */
  const corner = (k: number, end: 0 | 1): {x: number; z: number} => {
    const p = pieces[k];
    const q = pieces[end ? k + 1 : k - 1];
    const joined =
      q &&
      q.edge &&
      (end ? q.ax === p.bx && q.az === p.bz : q.bx === p.ax && q.bz === p.az);
    if (!joined) {
      return {x: p.ox, z: p.oz};
    }
    const x = p.ox + q.ox;
    const z = p.oz + q.oz;
    const share = Math.max(0.6, (x * p.ox + z * p.oz) / Math.hypot(x, z));
    const len = Math.hypot(x, z) * share || 1;
    return {x: x / len, z: z / len};
  };

  pieces.forEach((p, k) => {
    if (p.edge === "rock") {
      const more = [pieces[k - 1], pieces[k + 1]].map(q => q?.edge === "rock");
      crag(
        face,
        p,
        [more[0] ? corner(k, 0) : null, more[1] ? corner(k, 1) : null],
        random,
      );
    }
    if (!p.edge || p.edge === "rock") {
      post = null;
      return;
    }
    const len = Math.hypot(p.bx - p.ax, p.bz - p.az);
    const ca = corner(k, 0);
    const cb = corner(k, 1);
    const at = (end: 0 | 1, inward: number, y: number): THREE.Vector3 =>
      end
        ? v(p.bx - cb.x * inward, p.tb + y, p.bz - cb.z * inward)
        : v(p.ax - ca.x * inward, p.ta + y, p.az - ca.z * inward);
    const foot = (end: 0 | 1, y: number): THREE.Vector3 => {
      const q = at(end, -SHORE.batter, 0);
      return v(q.x, y, q.z);
    };
    const out = {x: p.ox, y: 0, z: p.oz};
    const inn = {x: -p.ox, y: 0, z: -p.oz};
    // Open for a slip: only the wall under it, and no stones along the top.
    const open = SHORE.openings.some(
      ([x, z, r]) =>
        Math.hypot((p.ax + p.bx) / 2 - x, (p.az + p.bz) / 2 - z) < r,
    );
    const parapet = p.edge === "parapet" && !open;
    const slated = SHORE.slated.some(
      ([x0, z0, x1, z1]) => p.ax > x0 && p.ax < x1 && p.az > z0 && p.az < z1,
    );
    const facing = vary(
      slated ? slates : parapet ? rubble : stone,
      random,
      0.06,
    );
    const tide = (end: 0 | 1): THREE.Vector3 => foot(end, SHORE.tide);
    face.quad(
      foot(0, SHORE.deep),
      foot(1, SHORE.deep),
      tide(1),
      tide(0),
      out,
      weed,
    );
    if (bridged(p)) {
      face.quad(tide(0), tide(1), at(1, 0, -0.3), at(0, 0, -0.3), out, facing);
      post = null;
      return;
    }
    const lip = parapet ? (slated ? SHORE.slatedTall : SHORE.parapet) : 0.06;
    face.quad(tide(0), tide(1), at(1, 0, lip), at(0, 0, lip), out, facing);

    const strip = (
      from: number,
      to: number,
      y: number,
      paint: THREE.Color,
    ): void =>
      b.quad(
        at(0, from, y),
        at(1, from, y),
        at(1, to, y),
        at(0, to, y),
        UP,
        paint,
      );

    if (parapet) {
      const thick = SHORE.parapetThick;
      b.quad(
        at(0, thick, -0.3),
        at(1, thick, -0.3),
        at(1, thick, lip),
        at(0, thick, lip),
        inn,
        facing,
      );
      // Rough stones on edge along the top, no two the same height.
      const cap = vary(rubble, random, 0.1).multiplyScalar(0.92);
      const h = lip + 0.09 + random() * 0.05;
      strip(-0.05, thick + 0.05, h, cap);
      b.quad(
        at(0, -0.05, lip - 0.02),
        at(1, -0.05, lip - 0.02),
        at(1, -0.05, h),
        at(0, -0.05, h),
        out,
        cap,
      );
      b.quad(
        at(0, thick + 0.05, lip - 0.02),
        at(1, thick + 0.05, lip - 0.02),
        at(1, thick + 0.05, h),
        at(0, thick + 0.05, h),
        inn,
        cap,
      );
    } else {
      strip(-0.06, SHORE.copingWide, 0.06, vary(coping, random, 0.06));
      b.quad(
        at(0, SHORE.copingWide, -0.3),
        at(1, SHORE.copingWide, -0.3),
        at(1, SHORE.copingWide, 0.06),
        at(0, SHORE.copingWide, 0.06),
        inn,
        coping,
      );
    }
    if (p.edge === "promenade") {
      strip(SHORE.copingWide, SHORE.promenadeWide, 0.035, setts);
    }

    // Bollards: a chained row along the promenade, a stout one for a ship's
    // rope now and then on a working quay.
    const every = p.edge === "promenade" ? SHORE.bollardEvery : 14;
    const due = Math.floor((walked + len) / every) > Math.floor(walked / every);
    walked += len;
    if (parapet || open) {
      post = null;
      return;
    }
    if (!due) {
      return;
    }
    const m = at(0, p.edge === "promenade" ? 0.95 : 0.75, 0.05);
    if (p.edge === "promenade") {
      drum(b, m.x, m.y - 0.1, m.z, 0.1, 0.09, 0.3, 8, iron);
      drum(b, m.x, m.y + 0.2, m.z, 0.075, 0.06, 0.62, 8, iron);
      drum(b, m.x, m.y + 0.8, m.z, 0.09, 0.05, 0.16, 8, iron);
      const top = v(m.x, m.y + 0.72, m.z);
      if (post && post.distanceTo(top) < every * 1.8) {
        chain(b, post, top, iron);
      }
      post = top;
    } else {
      drum(b, m.x, m.y - 0.05, m.z, 0.17, 0.13, 0.42, 10, iron);
      drum(b, m.x, m.y + 0.34, m.z, 0.21, 0.19, 0.1, 10, iron);
      // An iron ladder down the wall beside it.
      const o = {x: p.ox, z: p.oz};
      const ux = (p.bx - p.ax) / len;
      const uz = (p.bz - p.az) / len;
      const lx = p.ax + ux * len * 0.5 + o.x * 0.22;
      const lz = p.az + uz * len * 0.5 + o.z * 0.22;
      for (const s of [-0.2, 0.2]) {
        b.box(
          lx + ux * s,
          -1.4,
          lz + uz * s,
          ux,
          uz,
          0.05,
          0.05,
          p.ta + 1.5,
          iron,
        );
      }
      for (let y = -1.2; y < p.ta; y += 0.3) {
        b.box(lx, y, lz, ux, uz, 0.42, 0.03, 0.03, iron);
      }
    }
  });
  const group = b.tiles(townMaterial());
  group.add(...face.tiles(townMaterial()).children);
  return group;
}

/** A number from 0 to 1 that is always the same for the same spot, so that
 *  two pieces of rock agree about the corner they share. */
function chance(x: number, z: number, n: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

interface Way {
  x: number;
  z: number;
}

/** How far past its end the last of the rocks goes, as a share of a piece. */
const CRAG_PAST = 0.3;

/** A few metres of low cliff: dark rock, broken and nearly upright, from
 *  under the grass down to a skirt of weed that the tide covers. */
function crag(
  b: MeshBuilder,
  p: ShorePiece,
  /** Which way is out at each end, shared with the piece that it meets there:
   *  or there is a slit between the two, with daylight in it. None where the
   *  rocks stop, and there they go on a little, into the end of the wall. */
  ways: readonly [Way | null, Way | null],
  random: () => number,
): void {
  const rows = SHORE.crag;
  const spot = (end: number, r: number): THREE.Vector3 => {
    const x = p.ax + (p.bx - p.ax) * end;
    const z = p.az + (p.bz - p.az) * end;
    const top = p.ta + (p.tb - p.ta) * end;
    const way = (end === 0 && ways[0]) ||
      (end === 1 && ways[1]) || {x: p.ox, z: p.oz};
    const [out, share, y, rough] = rows[r];
    const far = out + (chance(x, z, r) - 0.5) * rough * 2;
    return new THREE.Vector3(
      x + way.x * far,
      top * share + y + (chance(z, x, r) - 0.5) * rough * 0.7,
      z + way.z * far,
    );
  };
  const ends = [ways[0] ? 0 : -CRAG_PAST, 0.5, ways[1] ? 1 : 1 + CRAG_PAST];
  const n = new THREE.Vector3();
  const side = new THREE.Vector3();
  for (let e = 0; e < 2; e++) {
    for (let r = 0; r + 1 < rows.length; r++) {
      const a = spot(ends[e], r);
      const c = spot(ends[e + 1], r);
      const d = spot(ends[e + 1], r + 1);
      const f = spot(ends[e], r + 1);
      const paint =
        r === 0
          ? new Paint(SHORE.turf, LAYER.grass)
          : new Paint(
              r < SHORE.weedFrom
                ? SHORE.crags[Math.floor(random() * SHORE.crags.length)]
                : SHORE.weed,
              LAYER.rock,
            );
      for (const [i, j, k] of [
        [a, c, d],
        [a, d, f],
      ]) {
        n.subVectors(j, i).cross(side.subVectors(k, i)).normalize();
        if (n.x * p.ox + n.z * p.oz + n.y < 0) {
          n.negate();
        }
        b.tri(i, j, k, n, paint);
      }
    }
  }
  // Boulders come off it, and lie along the tide line.
  if (random() < SHORE.boulders) {
    const t = random();
    const out = 1.2 + random() * 2.6;
    const size = 0.35 + random() * 0.7;
    const x = p.ax + (p.bx - p.ax) * t + p.ox * out;
    const z = p.az + (p.bz - p.az) * t + p.oz * out;
    const paint = vary(new Paint(SHORE.weed, LAYER.rock), random, 0.15);
    const turn = random() * 6;
    const round = Array.from({length: 6}, (_, k) => {
      const a = turn + (k / 6) * Math.PI * 2;
      const far = size * (0.75 + random() * 0.5);
      return new THREE.Vector3(
        x + Math.cos(a) * far,
        -0.5,
        z + Math.sin(a) * far,
      );
    });
    const crown = new THREE.Vector3(x, 0.1 + size * 0.7, z);
    round.forEach((q, k) => {
      const next = round[(k + 1) % 6];
      const mid = (v: THREE.Vector3): THREE.Vector3 =>
        v
          .clone()
          .lerp(crown, 0.3)
          .setY(crown.y * 0.75);
      n.set((q.x + next.x) / 2 - x, 0.3, (q.z + next.z) / 2 - z);
      b.quad(q, next, mid(next), mid(q), n, paint);
      b.tri(mid(q), mid(next), crown, UP, paint);
    });
  }
}

/** A chain slung between two posts. */
function chain(
  b: MeshBuilder,
  p: THREE.Vector3,
  q: THREE.Vector3,
  color: THREE.Color,
): void {
  const links = 6;
  const at = (t: number): THREE.Vector3 => {
    const m = p.clone().lerp(q, t);
    m.y -= 4 * t * (1 - t) * 0.26;
    return m;
  };
  const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
  const side = {x: -(q.z - p.z) / len, y: 0, z: (q.x - p.x) / len};
  for (let k = 0; k < links; k++) {
    sweep(b, at(k / links), at((k + 1) / links), side, UP, LINK, color);
  }
}

const LINK: ReadonlyArray<readonly [number, number]> = [
  [-0.018, -0.018],
  [0.018, -0.018],
  [0.018, 0.018],
  [-0.018, 0.018],
  [-0.018, -0.018],
];

/** Metres across each of the squares it is remembered in, big ones and then
 *  small ones; and what is known of them, which is how far inland the middle
 *  of each one is. */
const SQUARES = [12, 3, 1].map(size => ({
  size,
  known: new Map<number, number>(),
}));

/** How far out the land is cut away. A dot of the picture short of KNOWN, so
 *  that it is never put under grass that is still drawn. */
const GONE = KNOWN - CELL;

/** Whether a spot is just out past the edge of the land, where the ground's
 *  heights carry on and it is not drawn. Further out than GONE it is drawn
 *  again, so there they are to be believed. Asked many times a frame,
 *  and thousands for a way across the town, and to find the nearest piece of
 *  shore is to look at all of them: so that is only done close to it. */
export function offShore(
  shore: Pick<Shore, "inland" | "sheer">,
  x: number,
  z: number,
): boolean {
  for (const {size, known} of SQUARES) {
    const middle = remembered(known, size, x, z, shore.inland);
    // From its middle to its corner: further off than that is all one side.
    const across = size * 0.71;
    if (Math.abs(middle) > across && Math.abs(middle + GONE) > across) {
      return (
        middle < 0 && middle > -GONE && remembered(EDGED, 1, x, z, shore.sheer)
      );
    }
  }
  const d = shore.inland(x, z);
  return d < 0 && d > -GONE && shore.sheer(x, z);
}

/** Whether the shore by each small square has an edge to it. */
const EDGED = new Map<number, boolean>();

/** What is so in the middle of the square a spot is in, worked out once. */
function remembered<T>(
  known: Map<number, T>,
  size: number,
  x: number,
  z: number,
  ask: (x: number, z: number) => T,
): T {
  const i = Math.floor(x / size);
  const j = Math.floor(z / size);
  const key = (i + 32768) * 65536 + j + 32768;
  let answer = known.get(key);
  if (answer === undefined) {
    answer = ask((i + 0.5) * size, (j + 0.5) * size);
    known.set(key, answer);
  }
  return answer;
}
