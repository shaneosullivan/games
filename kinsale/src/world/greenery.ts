import * as THREE from "three";
import {breathe} from "../core/breathe";
import {leftOut} from "../core/nearby";
import type {Streets} from "./streets";
import {
  DUGGAN,
  FARM_LANE,
  GREEN,
  Quality,
  ROADS,
  STICK,
  STREETS,
  SUMMERCOVE,
  WATER,
} from "../config";
import {atBlacks} from "./blacks";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {inEstate} from "./ballinacubby";
import {churchyardTrees, inChurchyard} from "./multose";
import {wallGaps} from "./steps";
import {inRemembrance, remembranceTrees} from "./remembrancePlan";
import {inSaintEltins, saintEltinsTrees} from "./saintEltinsPlan";
import {standing} from "./standing";
import {newRoadPlants} from "./newRoadPlan";
import {robinBushes} from "./robinRise";
import {limeHeads} from "./friaryChurch";
import {inTennisClub} from "./tennisClub";
import {greenBushes, inGreen} from "./bowlingGreen";
import {inCourt} from "./friaryCourt";
import {byStables, inYard} from "./stables";
import {gardenBushes, inLane} from "./frontGardens";
import {buildHedgerows} from "./hedgerows";
import {Drop, drawDropWalls} from "./dropWalls";
import {drawRoadWalls, roadWallRuns} from "./roadWalls";
import {type Shore, offShore, within} from "./shore";
import {bushes, stems} from "./stems";
import {BUSH, CONIFER, Plant, buildTrees, crownTop, packPlants} from "./trees";
import {AREA_KINDS, LINE, MapData, heightAt, inGround} from "./mapData";

// Everything that grows, and the field boundaries: hedges, stone walls,
// fences, streams, and trees wherever the map says there are trees.

export interface Greenery {
  group: THREE.Group;
  trees: number;
  /** The trees themselves, in squares that come and go. */
  planted: THREE.Group;
  /** And the hedges and beds, in squares that do not. */
  hedged: THREE.Group;
  /** Where each stands, for src/audit.ts: x y z, one after another. Empty in a
   *  built copy, which has no use for it. */
  spots: Float32Array;
  /** The hedges along the roads: metres of them, and where the gates are. */
  hedges: {long: number; gates: ReadonlyArray<{x: number; z: number}>};
  update(camera: THREE.PerspectiveCamera): void;
  /** See `Trees` in world/trees.ts. */
  fewer(share: number): void;
}

/** A coarse picture of where buildings and roads are, so that nothing is
 *  planted through a roof or in the middle of the street. */
function occupied(map: MapData): (x: number, z: number) => boolean {
  const g = map.ground;
  const cell = 3;
  const w = Math.ceil(((g.width - 1) * g.cell) / cell) + 1;
  const h = Math.ceil(((g.height - 1) * g.cell) / cell) + 1;
  const grid = new Uint8Array(w * h);
  const mark = (x: number, z: number, r: number): void => {
    const i0 = Math.max(0, Math.floor((x - r - g.x0) / cell));
    const i1 = Math.min(w - 1, Math.floor((x + r - g.x0) / cell));
    const j0 = Math.max(0, Math.floor((z - r - g.z0) / cell));
    const j1 = Math.min(h - 1, Math.floor((z + r - g.z0) / cell));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        grid[j * w + i] = 1;
      }
    }
  };
  for (const shapes of [map.buildings, map.roads]) {
    const pad = shapes === map.buildings ? 1.5 : 3;
    for (let s = 0; s < shapes.count; s++) {
      const start = shapes.starts[s];
      const n = shapes.counts[s];
      // Buildings are rings, so the last point joins back to the first.
      const edges = shapes === map.buildings ? n : n - 1;
      for (let k = 0; k < edges; k++) {
        const ax = shapes.coords[(start + k) * 2];
        const az = shapes.coords[(start + k) * 2 + 1];
        const bx = shapes.coords[(start + ((k + 1) % n)) * 2];
        const bz = shapes.coords[(start + ((k + 1) % n)) * 2 + 1];
        const steps = Math.max(
          1,
          Math.ceil(Math.hypot(bx - ax, bz - az) / cell),
        );
        for (let t = 0; t <= steps; t++) {
          mark(ax + ((bx - ax) * t) / steps, az + ((bz - az) * t) / steps, pad);
        }
      }
      if (shapes === map.buildings) {
        // And the middle, for anything too big for its walls to cover.
        let cx = 0;
        let cz = 0;
        for (let k = 0; k < n; k++) {
          cx += shapes.coords[(start + k) * 2] / n;
          cz += shapes.coords[(start + k) * 2 + 1] / n;
        }
        mark(cx, cz, 4);
      }
    }
  }
  return (x, z) => {
    const i = Math.floor((x - g.x0) / cell);
    const j = Math.floor((z - g.z0) / cell);
    return i < 0 || j < 0 || i >= w || j >= h || grid[j * w + i] === 1;
  };
}

function inRing(
  coords: Float32Array,
  start: number,
  n: number,
  x: number,
  z: number,
): boolean {
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = coords[(start + i) * 2];
    const az = coords[(start + i) * 2 + 1];
    const bx = coords[(start + j) * 2];
    const bz = coords[(start + j) * 2 + 1];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) {
      inside = !inside;
    }
  }
  return inside;
}

/** The same, to be asked thousands of times of one shape: a wood may have
 *  hundreds of sides, and only a few are level with any one spot. */
function insideOf(
  coords: Float32Array,
  start: number,
  n: number,
  z0: number,
  z1: number,
): (x: number, z: number) => boolean {
  const rows: Array<Array<number>> = Array.from({length: 48}, () => []);
  const each = (z1 - z0) / rows.length || 1;
  const row = (z: number): number =>
    Math.min(rows.length - 1, Math.max(0, Math.floor((z - z0) / each)));
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const az = coords[(start + i) * 2 + 1];
    const bz = coords[(start + j) * 2 + 1];
    for (let r = row(Math.min(az, bz)); r <= row(Math.max(az, bz)); r++) {
      rows[r].push(coords[(start + i) * 2], az, coords[(start + j) * 2], bz);
    }
  }
  return (x, z) => {
    const sides = rows[row(z)];
    let inside = false;
    for (let k = 0; k < sides.length; k += 4) {
      const az = sides[k + 1];
      const bz = sides[k + 3];
      if (
        az > z !== bz > z &&
        x < sides[k] + ((z - az) / (bz - az)) * (sides[k + 2] - sides[k])
      ) {
        inside = !inside;
      }
    }
    return inside;
  };
}

/** Whether a spot is inside any building. */
function underRoof(map: MapData): (x: number, z: number) => boolean {
  const size = 40;
  const {starts, counts, coords, count} = map.buildings;
  const squares = new Map<string, Set<number>>();
  for (let i = 0; i < count; i++) {
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let k = starts[i]; k < starts[i] + counts[i]; k++) {
      x0 = Math.min(x0, coords[k * 2]);
      x1 = Math.max(x1, coords[k * 2]);
      z0 = Math.min(z0, coords[k * 2 + 1]);
      z1 = Math.max(z1, coords[k * 2 + 1]);
    }
    for (let u = Math.floor(x0 / size); u <= Math.floor(x1 / size); u++) {
      for (let v = Math.floor(z0 / size); v <= Math.floor(z1 / size); v++) {
        const key = `${u},${v}`;
        squares.set(key, (squares.get(key) ?? new Set()).add(i));
      }
    }
  }
  return (x, z) => {
    const key = `${Math.floor(x / size)},${Math.floor(z / size)}`;
    for (const i of squares.get(key) ?? []) {
      if (inRing(coords, starts[i], counts[i], x, z)) {
        return true;
      }
    }
    return false;
  };
}

/** How far the middle of a shape is from the middle of town. */
function outOfTown(shapes: MapData["areas"], i: number): number {
  const n = shapes.counts[i];
  let x = 0;
  let z = 0;
  for (let k = 0; k < n; k++) {
    x += shapes.coords[(shapes.starts[i] + k) * 2] / n;
    z += shapes.coords[(shapes.starts[i] + k) * 2 + 1] / n;
  }
  return Math.hypot(x, z);
}

/**
 * Cuts a bush back from the road, as the council does every autumn: moved in
 * behind the verge as far as it may be, and then made smaller. They are set out
 * by where their middles are, and a big one reached a metre and more over the
 * tarmac. On a lane with one down each side there was hardly a way through.
 */
function cutBack(p: Plant, streets: Streets): Plant {
  const {reach, clear, most, least} = GREEN.cutBack;
  /** Metres from the edge of the road, or from the back of its path. */
  const room = (x: number, z: number): number => {
    const s = streets.at(x, z);
    return s ? s.d - s.pave : Infinity;
  };
  const here = room(p.x, p.z);
  const over = p.size * reach + clear - here;
  if (!(over > 0)) {
    return p;
  }
  // Straight away from it: whichever way the room grows.
  const slope = (dx: number, dz: number): number => {
    const [a, b] = [room(p.x + dx, p.z + dz), room(p.x - dx, p.z - dz)];
    return Math.min(a, STREETS.reach) - Math.min(b, STREETS.reach);
  };
  const [gx, gz] = [slope(0.3, 0), slope(0, 0.3)];
  const steep = Math.sqrt(gx * gx + gz * gz) || 1;
  const by = Math.min(over, most);
  const x = p.x + (gx / steep) * by;
  const z = p.z + (gz / steep) * by;
  const fits = (Math.max(room(x, z), here) - clear) / reach;
  const size = Math.min(p.size, Math.max(least, fits));
  return {...p, x, z, size};
}

/** Whether something reaches over the deck of a bridge. The streets know
 *  nothing of those, which are drawn by themselves, so a bush that kept clear
 *  of every road was up through the middle of one. The old Eastern Bridge is
 *  given up, and is meant to be grown over. */
function bridgeDecks(map: MapData): (p: Plant) => boolean {
  const {coords, starts, counts, meta} = map.roads;
  const decks: Array<readonly [number, number, number, number, number]> = [];
  for (let i = 0; i < map.roads.count; i++) {
    const a = starts[i] * 2;
    if (
      (meta.flags[i] & 1) === 0 ||
      within(STICK.old, coords[a], coords[a + 1])
    ) {
      continue;
    }
    const half = ROADS.widths[meta.kind[i]] / 2;
    for (let k = a; k + 3 < a + counts[i] * 2; k += 2) {
      decks.push([
        coords[k],
        coords[k + 1],
        coords[k + 2],
        coords[k + 3],
        half,
      ]);
    }
  }
  return ({x, z, size, shape}) => {
    const wide = shape === BUSH ? size * GREEN.cutBack.reach : GREEN.trunkRoom;
    return decks.some(([ax, az, bx, bz, half]) => {
      const [dx, dz] = [bx - ax, bz - az];
      const long = dx * dx + dz * dz || 1;
      const t = ((x - ax) * dx + (z - az) * dz) / long;
      const off = Math.abs((x - ax) * dz - (z - az) * dx) / Math.sqrt(long);
      return t > 0 && t < 1 && off < half + wide;
    });
  };
}

export async function buildGreenery(
  map: MapData,
  streets: Streets,
  shore: Shore,
  hedges: Uint8Array,
  drops: ReadonlyArray<Drop>,
  renderer: THREE.WebGLRenderer,
  hedge: number,
  quality: Quality,
): Promise<Greenery> {
  const group = new THREE.Group();
  const g = map.ground;
  const taken = occupied(map);
  const indoors = underRoof(map);
  const random = rng(2024);

  // ---- where the trees go -------------------------------------------------
  const spots: Array<Plant> = [];
  /** Size 1 is an ordinary full-grown tree; the shape is one of the three
   *  broadleaves unless it says otherwise. */
  const plant = (
    x: number,
    z: number,
    size: number,
    shape = Math.floor(random() * CONIFER),
  ): void => {
    if (spots.length >= GREEN.maxTrees || !inGround(g, x, z)) {
      return;
    }
    // Nothing grows below the spring tides.
    const y = heightAt(g, x, z);
    if (y < 1.6) {
      return;
    }
    // Nor in the roadway, nor up through somebody's roof.
    const road = streets.at(x, z);
    if (
      (road && road.d < 0.4) ||
      indoors(x, z) ||
      inLane(x, z) ||
      inCourt(x, z, 3.5) ||
      inYard(x, z) ||
      inGreen(x, z, 1) ||
      inTennisClub(x, z) ||
      atBlacks(x, z) ||
      inChurchyard(x, z) ||
      inSaintEltins(x, z) ||
      inRemembrance(x, z)
    ) {
      return;
    }
    spots.push({x, y: y - 0.15, z, size, shape});
  };

  for (let i = 0; i < map.trees.length; i += 2) {
    plant(map.trees[i], map.trees[i + 1], 0.8 + random() * 0.5);
  }

  // ---- gardens ------------------------------------------------------------
  // Out of the old streets nearly every house has a tree or two behind it.
  const houses = map.buildings;
  for (let i = 0; i < houses.count; i++) {
    await breathe();
    const start = houses.starts[i];
    const x = houses.coords[start * 2];
    const z = houses.coords[start * 2 + 1];
    for (let t = 0; t < 2; t++) {
      if (random() < 0.45) {
        const angle = random() * Math.PI * 2;
        const far = 9 + random() * 9;
        const tx = x + Math.cos(angle) * far;
        const tz = z + Math.sin(angle) * far;
        if (!taken(tx, tz) && !inEstate(tx, tz)) {
          if (random() < 0.5) {
            plant(tx, tz, 0.4 + random() * 0.5, BUSH);
          } else {
            plant(tx, tz, 0.45 + random() * 0.5);
          }
        }
      }
    }
  }

  const wood = AREA_KINDS.indexOf("wood");
  const scrub = AREA_KINDS.indexOf("scrub");
  const park = AREA_KINDS.indexOf("park");
  const cemetery = AREA_KINDS.indexOf("cemetery");
  const garden = AREA_KINDS.indexOf("garden");
  const {areas} = map;
  // Nearest first: if the trees run out, it is a wood out in the country
  // that goes thin and not the bank across the harbour.
  const order = Array.from({length: areas.count}, (_, i) => i).sort(
    (p, q) => outOfTown(areas, p) - outOfTown(areas, q),
  );
  for (const i of order) {
    const kind = areas.meta.kind[i];
    const per =
      kind === wood
        ? GREEN.woodArea
        : kind === scrub
          ? GREEN.scrubArea
          : kind === park || kind === cemetery
            ? 420
            : kind === garden
              ? GREEN.gardenArea
              : 0;
    if (!per) {
      continue;
    }
    const start = areas.starts[i];
    const n = areas.counts[i];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let k = 0; k < n; k++) {
      minX = Math.min(minX, areas.coords[(start + k) * 2]);
      maxX = Math.max(maxX, areas.coords[(start + k) * 2]);
      minZ = Math.min(minZ, areas.coords[(start + k) * 2 + 1]);
      maxZ = Math.max(maxZ, areas.coords[(start + k) * 2 + 1]);
    }
    const tries = Math.round(((maxX - minX) * (maxZ - minZ)) / per);
    // A whole wood is one or the other; mixing them tree by tree looks like
    // nothing that grows.
    const conifer = kind === wood && random() < 0.12;
    const inside = insideOf(areas.coords, start, n, minZ, maxZ);
    for (let t = 0; t < tries; t++) {
      if (t % 256 === 0) {
        await breathe();
      }
      // A garden is mostly shrubs, with an apple tree or a birch here and
      // there.
      const shrub = kind === scrub || (kind === garden && random() < 0.75);
      const x = minX + random() * (maxX - minX);
      const z = minZ + random() * (maxZ - minZ);
      if (inside(x, z) && !taken(x, z)) {
        plant(
          x,
          z,
          kind === garden
            ? 0.3 + random() * 0.4
            : shrub
              ? 0.6 + random() * 0.7
              : 0.8 + random() * 0.6,
          shrub ? BUSH : conifer ? CONIFER : undefined,
        );
      }
    }
  }

  // ---- hedges, walls, fences, streams -------------------------------------
  const b = new MeshBuilder({cell: 450, roofs: false});
  if (import.meta.env.DEV) {
    // Only what is drawn is left out, here and below, and not the working out:
    // the dice are thrown for one tree after another, so with any missed all
    // the rest would be somewhere else.
    b.only = (x, z) => !leftOut(x, z);
  }
  const hedging: Array<Plant> = [];
  const streamColor = new THREE.Color(WATER.color).multiplyScalar(1.15);
  const {lines} = map;
  const gaps = wallGaps(map);
  for (let i = 0; i < lines.count; i++) {
    await breathe();
    const kind = lines.meta.kind[i];
    const start = lines.starts[i];
    const n = lines.counts[i];
    if (kind === LINE.coast) {
      continue;
    }
    const spec =
      kind === LINE.hedge
        ? GREEN.hedge
        : kind === LINE.wall
          ? GREEN.wall
          : kind === LINE.fence
            ? GREEN.fence
            : null;
    const base = spec
      ? new Paint(
          spec.color,
          kind === LINE.hedge
            ? LAYER.foliage
            : kind === LINE.wall
              ? LAYER.stone
              : LAYER.boards,
        )
      : streamColor;
    let sinceTree = random() * GREEN.hedgeTreeEvery;
    for (let k = 0; k + 1 < n; k++) {
      const [p, q] = [start + k, start + k + 1].map(e => ({
        x: lines.coords[e * 2],
        z: lines.coords[e * 2 + 1],
      }));
      const solid = kind === LINE.wall || kind === LINE.fence;
      const left = solid ? gaps(p, q) : [[p, q]];
      // A gap in one must not throw the dice for every tree after it.
      const whole = left.length === 1 && left[0][0] === p && left[0][1] === q;
      const dice = whole ? random : rng(i);
      if (!whole && kind === LINE.wall) {
        const long = Math.hypot(q.x - p.x, q.z - p.z);
        for (let d = 0; d < Math.ceil(long / 8); d++) {
          vary(base, random, 0.06);
        }
      }
      for (const [{x: ax, z: az}, {x: bx, z: bz}] of left) {
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.3) {
          continue;
        }
        const pieces = Math.max(1, Math.ceil(len / 8));
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        for (let s = 0; s < pieces; s++) {
          const x0 = ax + ((bx - ax) * s) / pieces;
          const z0 = az + ((bz - az) * s) / pieces;
          const x1 = ax + ((bx - ax) * (s + 1)) / pieces;
          const z1 = az + ((bz - az) * (s + 1)) / pieces;
          const y0 = heightAt(g, x0, z0);
          const y1 = heightAt(g, x1, z1);
          if (kind === LINE.treeRow || kind === LINE.hedge) {
            sinceTree += len / pieces;
            const every =
              kind === LINE.treeRow ? GREEN.rowTreeEvery : GREEN.hedgeTreeEvery;
            if (sinceTree > every) {
              sinceTree = random() * every * 0.5;
              if (!taken(x0, z0)) {
                plant(x0, z0, 0.7 + random() * 0.6);
              }
            }
          }
          if (kind === LINE.treeRow) {
            continue;
          }
          if (!spec) {
            // A stream: a strip of water a little above the grass.
            // But not one that runs along beside the tide: that is the creek
            // itself, which the map has twice, and it lay along the hillside.
            const [d0, d1] = [shore.inland(x0, z0), shore.inland(x1, z1)];
            const tidal =
              Math.min(d0, d1) < 0 ||
              (Math.max(d0, d1) < GREEN.streamClear &&
                Math.abs(d1 - d0) < (len / pieces) * 0.75);
            if (kind === LINE.stream && !tidal && Math.min(y0, y1) > 0.4) {
              const w = 0.9;
              b.quad(
                new THREE.Vector3(x0 + nx * w, y0 + 0.12, z0 + nz * w),
                new THREE.Vector3(x1 + nx * w, y1 + 0.12, z1 + nz * w),
                new THREE.Vector3(x1 - nx * w, y1 + 0.12, z1 - nz * w),
                new THREE.Vector3(x0 - nx * w, y0 + 0.12, z0 - nz * w),
                UP,
                streamColor,
              );
            }
            continue;
          }
          if (kind === LINE.hedge) {
            // Bushes all along it: the box below is only what is behind them.
            const gap = GREEN.hedgeBushEvery;
            const long = len / pieces;
            for (let d = random() * gap; d < long; d += gap) {
              const t = d / long;
              const off = (random() - 0.5) * 0.7;
              const hx = x0 + (x1 - x0) * t + nx * off;
              const hz = z0 + (z1 - z0) * t + nz * off;
              hedging.push({
                x: hx,
                y: heightAt(g, hx, hz) - 0.25,
                z: hz,
                size: 0.62 + random() * 0.28,
                shape: BUSH,
              });
            }
          }
          if (kind === LINE.fence) {
            // Posts, and rails between them, with the field showing through.
            const long = len / pieces;
            const posts = Math.max(1, Math.round(long / GREEN.post.every));
            for (let c = 0; c < posts; c++) {
              const t = c / posts;
              const x = x0 + (x1 - x0) * t;
              const z = z0 + (z1 - z0) * t;
              const y = y0 + (y1 - y0) * t;
              const {thick} = GREEN.post;
              b.box(
                x,
                y - 0.4,
                z,
                nz,
                -nx,
                thick,
                thick,
                spec.height + 0.4,
                base,
              );
            }
            for (const up of GREEN.post.rails) {
              for (const side of [-1, 1]) {
                const at = (x: number, y: number, z: number): THREE.Vector3 =>
                  new THREE.Vector3(
                    x + nx * side * 0.03,
                    y,
                    z + nz * side * 0.03,
                  );
                b.quad(
                  at(x0, y0 + up - 0.06, z0),
                  at(x1, y1 + up - 0.06, z1),
                  at(x1, y1 + up + 0.06, z1),
                  at(x0, y0 + up + 0.06, z0),
                  {x: nx * side, y: 0, z: nz * side},
                  base,
                );
              }
            }
            continue;
          }
          // A hedge is not a wall: it swells and dips along its length.
          const wobble = kind === LINE.hedge ? 0.75 + random() * 0.5 : 1;
          const h = spec.height * wobble * (kind === LINE.hedge ? 0.8 : 1);
          const w = spec.width / 2;
          const tw = kind === LINE.hedge ? w * 0.55 : w;
          const color = vary(base, dice, kind === LINE.hedge ? 0.14 : 0.06);
          const p = (
            x: number,
            y: number,
            z: number,
            side: number,
            half: number,
          ): THREE.Vector3 =>
            new THREE.Vector3(x + nx * side * half, y, z + nz * side * half);
          for (const side of [-1, 1]) {
            b.quad(
              p(x0, y0 - 0.4, z0, side, w),
              p(x1, y1 - 0.4, z1, side, w),
              p(x1, y1 + h, z1, side, tw),
              p(x0, y0 + h, z0, side, tw),
              {x: nx * side, y: 0.25, z: nz * side},
              color,
            );
          }
          b.quad(
            p(x0, y0 + h, z0, -1, tw),
            p(x1, y1 + h, z1, -1, tw),
            p(x1, y1 + h, z1, 1, tw),
            p(x0, y0 + h, z0, 1, tw),
            UP,
            color,
          );
          for (const [x, y, z, way] of whole
            ? []
            : [
                [x0, y0, z0, -1],
                [x1, y1, z1, 1],
              ]) {
            // The end of it, beside the steps.
            b.quad(
              p(x, y - 0.4, z, -1, w),
              p(x, y - 0.4, z, 1, w),
              p(x, y + h, z, 1, tw),
              p(x, y + h, z, -1, tw),
              {x: nz * way, y: 0, z: -nx * way},
              color,
            );
          }
        }
      }
    }
  }
  await breathe();
  const walled = roadWallRuns(map, streets);
  hedging.push(...(await drawRoadWalls(map, streets, walled, b)));
  drawDropWalls(drops, b, (x, z) => heightAt(map.ground, x, z));
  const roadside = await buildHedgerows(map, streets, b, hedges, hedge);
  hedging.push(...gardenBushes(streets));
  hedging.push(
    ...limeHeads(streets),
    ...greenBushes(streets),
    ...robinBushes(streets),
  );
  hedging.push(
    ...churchyardTrees(streets),
    ...saintEltinsTrees(streets),
    ...remembranceTrees(streets),
    ...newRoadPlants(streets),
    ...standing(FARM_LANE.trees, streets),
    ...standing(SUMMERCOVE.trees, streets),
  );
  for (const [x, z] of GREEN.copper) {
    hedging.push({
      x,
      y: heightAt(g, x, z) - 0.15,
      z,
      size: 0.75,
      shape: 0,
      tint: GREEN.copperColor,
    });
  }
  // Not counted with the woods: those have used up all that may be planted.
  for (const t of roadside.trees) {
    hedging.push({
      x: t.x,
      y: heightAt(g, t.x, t.z) - 0.15,
      z: t.z,
      size: t.size,
      shape: Math.floor(random() * CONIFER),
    });
  }
  // Nor are these; and with dice of their own, or every tree after them would
  // be another one.
  const thick = rng(8530);
  for (const ring of GREEN.thickets) {
    const flat = Float32Array.from(ring.flat());
    const xs = ring.map(p => p[0]);
    const zs = ring.map(p => p[1]);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    const inside = insideOf(flat, 0, ring.length, z0, z1);
    const tries = Math.round(((x1 - x0) * (z1 - z0)) / GREEN.thicketArea);
    for (let t = 0; t < tries; t++) {
      const x = x0 + thick() * (x1 - x0);
      const z = z0 + thick() * (z1 - z0);
      const tree = thick() < GREEN.thicketTrees;
      const size = 0.6 + thick() * 0.6;
      const shape = tree ? Math.floor(thick() * CONIFER) : BUSH;
      const y = heightAt(g, x, z);
      const road = streets.at(x, z);
      if (
        y > GREEN.thicketFrom &&
        inside(x, z) &&
        !taken(x, z) &&
        !indoors(x, z) &&
        !(road && road.d < GREEN.thicketClear)
      ) {
        hedging.push({x, y: y - 0.2, z, size, shape});
      }
    }
  }
  for (const [x0, z0, wide, dx, deep, dz, size] of GREEN.darkTrees) {
    for (let k = 0; k < wide * deep; k++) {
      const x = x0 + (k % wide) * dx + (random() - 0.5) * 1.4;
      const z = z0 + Math.floor(k / wide) * dz + (random() - 0.5) * 1.4;
      if (!indoors(x, z)) {
        hedging.push({
          x,
          y: heightAt(g, x, z) - 0.2,
          z,
          size: size * (0.85 + random() * 0.3),
          shape: CONIFER,
        });
      }
    }
  }
  // With dice of their own again, for the same reason as the thickets.
  const firs = rng(1863);
  for (const [x, z, size] of GREEN.lone) {
    const shape = Math.floor(firs() * CONIFER);
    hedging.push({x, y: heightAt(g, x, z) - 0.2, z, size, shape});
  }
  for (const {from, to, every, size} of GREEN.darkRows) {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const n = Math.round(Math.sqrt(dx * dx + dz * dz) / every);
    for (let k = 0; k <= n; k++) {
      const x = from[0] + (dx * k) / n + (firs() - 0.5) * 0.9;
      const z = from[1] + (dz * k) / n + (firs() - 0.5) * 0.9;
      const big = size * (0.85 + firs() * 0.3);
      if (!indoors(x, z)) {
        const y = heightAt(g, x, z) - 0.2;
        hedging.push({x, y, z, size: big, shape: CONIFER});
      }
    }
  }
  // Along the top of the rocks everything leans out over the edge, and hides
  // where the ground stops.
  for (const {x, z, ox, oz, long} of shore.brink) {
    for (let d = random() * 1.2; d < long; d += GREEN.brinkEvery) {
      const back = 0.5 + random() * 2.6;
      const bx = x - oz * d - ox * back;
      const bz = z + ox * d - oz * back;
      const road = streets.at(bx, bz);
      if (!indoors(bx, bz) && !(road && road.d < 1.3)) {
        hedging.push({
          x: bx,
          y: heightAt(g, bx, bz) - 0.45,
          z: bz,
          size: 0.4 + random() * 0.45,
          shape: BUSH,
        });
      }
    }
  }
  // The same on the other side of the walk, at the foot of the bank.
  for (const {x, z, ox, oz, long} of shore.brink) {
    for (let d = random() * 2; d < long; d += GREEN.brinkEvery) {
      const back = 5 + random() * 11;
      const bx = x - oz * d - ox * back;
      const bz = z + ox * d - oz * back;
      const road = streets.at(bx, bz);
      if (!indoors(bx, bz) && road && road.d > 1.4) {
        hedging.push({
          x: bx,
          y: heightAt(g, bx, bz) - 0.3,
          z: bz,
          size: 0.45 + random() * 0.5,
          shape: BUSH,
        });
      }
    }
  }
  await breathe();
  const hedged = b.tiles(townMaterial());
  group.add(hedged);

  // The ground's heights carry on out past the face of a quay, though nothing
  // is drawn there: a tree put down by them alone stood over the water.
  const overWater = ({x, y, z}: Plant): boolean =>
    y < GREEN.shoreHigh &&
    (
      [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const
    ).some(([dx, dz]) =>
      offShore(shore, x + dx * GREEN.trunkRoom, z + dz * GREEN.trunkRoom),
    );
  // Where people step on to the Duggan Bridge.
  const onFootpath = ({x, z}: Plant): boolean =>
    DUGGAN.kept.some(([px, pz, r]) => (x - px) ** 2 + (z - pz) ** 2 < r * r);
  // Or it would come in through the back wall of one.
  const inStables = ({x, z}: Plant): boolean =>
    byStables(x, z, GREEN.stableRoom);
  // Not the bushes along the brink, which are put there to lean out over it.
  const onBridge = bridgeDecks(map);
  const plants: Array<Plant> = [];
  for (const p of spots) {
    if (import.meta.env.DEV && leftOut(p.x, p.z)) {
      continue;
    }
    await breathe();
    if (!overWater(p) && !onBridge(p)) {
      plants.push(p.shape === BUSH ? cutBack(p, streets) : p);
    }
  }
  for (const p of hedging) {
    if (import.meta.env.DEV && leftOut(p.x, p.z)) {
      continue;
    }
    await breathe();
    if (inStables(p) || onBridge(p)) {
      continue;
    }
    if (p.shape === BUSH ? !onFootpath(p) : !overWater(p)) {
      plants.push(p.shape === BUSH ? cutBack(p, streets) : p);
    }
  }
  // One at a time: there are more than can be handed over all at once, and how
  // many can be is fewer on some phones.
  for (const p of roadside.bushes) {
    if (import.meta.env.DEV && leftOut(p.x, p.z)) {
      continue;
    }
    await breathe();
    if (!inStables(p) && !onBridge(p)) {
      plants.push(cutBack(p, streets));
    }
  }
  bushes.expect(plants.filter(p => p.shape === BUSH).length);
  for (const {x, y, z, size, shape} of plants) {
    if (shape === BUSH) {
      bushes.add(x, z, GREEN.bushThick * size);
    } else {
      const top = y + crownTop(shape) * size;
      stems.add(x, z, GREEN.trunkThick * size, top, GREEN.perch * size);
    }
  }
  const count = spots.length;
  const where = new Float32Array(import.meta.env.DEV ? count * 3 : 0);
  if (import.meta.env.DEV) {
    spots.forEach((p, i) => where.set([p.x, p.y, p.z], i * 3));
  }
  const planted = packPlants(plants);
  // An object for each is a great deal to keep, and what is still in use here
  // would keep them.
  spots.length = hedging.length = roadside.bushes.length = plants.length = 0;
  const trees = await buildTrees(planted, renderer, quality);
  group.add(trees.group);
  return {
    group,
    trees: count,
    planted: trees.group,
    hedged,
    spots: where,
    hedges: {long: roadside.long, gates: roadside.gates},
    update: trees.update,
    fewer: trees.fewer,
  };
}
