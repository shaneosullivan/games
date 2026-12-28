import * as THREE from "three";
import {AUTO, MeshBuilder, Paint, UP, vary} from "../render/builder";
import {inset} from "./buildings";
import {LAYER, TILE, tiled} from "./facades";
import {Grid, heightAt} from "./mapData";
import {solids} from "./solids";

// Stone walls with thickness: two faces, a top, and openings that go right
// through, so a ruin can be looked into and out of. The forts are made of
// these — a wall drawn as one flat face reads as scenery from every side but
// the front.

export interface P {
  x: number;
  z: number;
}

/** An opening through a wall: metres along it, and heights. */
export interface Hole {
  s0: number;
  s1: number;
  y0: number;
  y1: number;
}

const BLANK = AUTO;
const DOWN = {x: 0, y: -1, z: 0};
/** Longest stretch of wall drawn as one piece, metres. */
const PIECE = 3;

const at = (x: number, y: number, z: number): THREE.Vector3 =>
  new THREE.Vector3(x, y, z);

/**
 * One straight length of thick wall. `a`–`c` is its outer line and `ai`–`ci`
 * its inner one, which need not be parallel: at a corner both run to the
 * mitre. `topAt` gives the height of the top at a distance along it, and is
 * read at every `mark` so a gable's point or a broken top comes out where it
 * was meant.
 */
export function thickWall(
  b: MeshBuilder,
  a: P,
  c: P,
  ai: P,
  ci: P,
  base: number,
  topAt: (s: number) => number,
  holes: Array<Hole>,
  color: THREE.Color,
  ends = false,
  marks: Array<number> = [],
): void {
  const len = Math.hypot(c.x - a.x, c.z - a.z);
  if (len < 0.3) {
    return;
  }
  const ux = (c.x - a.x) / len;
  const uz = (c.z - a.z) / len;
  let nx = uz;
  let nz = -ux;
  if (
    nx * ((ai.x + ci.x) / 2 - (a.x + c.x) / 2) +
      nz * ((ai.z + ci.z) / 2 - (a.z + c.z) / 2) >
    0
  ) {
    nx = -nx;
    nz = -nz;
  }
  const out = (s: number, y: number): THREE.Vector3 =>
    at(a.x + ((c.x - a.x) * s) / len, y, a.z + ((c.z - a.z) * s) / len);
  const inn = (s: number, y: number): THREE.Vector3 =>
    at(ai.x + ((ci.x - ai.x) * s) / len, y, ai.z + ((ci.z - ai.z) * s) / len);

  const cuts = [0, len, ...marks];
  for (const h of holes) {
    cuts.push(h.s0, h.s1);
  }
  for (let s = PIECE; s < len; s += PIECE) {
    cuts.push(s);
  }
  const stops = cuts
    .filter(s => s >= 0 && s <= len)
    .sort((p, q) => p - q)
    .filter((s, i, all) => i === 0 || s - all[i - 1] > 0.02);
  let yRef = base;
  for (const s of stops) {
    yRef = Math.max(yRef, topAt(s));
  }
  const layer = color instanceof Paint ? color.layer : LAYER.stone;
  const tile = TILE[layer];
  const uv = (s: number, y: number): [number, number] =>
    tiled(layer, s / tile, (yRef - y) / tile);
  const outN = {x: nx, y: 0, z: nz};
  const inN = {x: -nx, y: 0, z: -nz};
  // The side away from the weather is the darker one.
  const within = color.clone().multiplyScalar(0.84);
  const reveal = color.clone().multiplyScalar(0.7);
  const cap = color.clone().multiplyScalar(0.92);

  const face = (
    sa: number,
    sb: number,
    y0: number,
    ya: number,
    yb: number,
  ): void => {
    if (ya - y0 < 0.02 && yb - y0 < 0.02) {
      return;
    }
    for (const [pt, n, col] of [
      [out, outN, color],
      [inn, inN, within],
    ] as const) {
      b.quad(
        pt(sa, y0),
        pt(sb, y0),
        pt(sb, yb),
        pt(sa, ya),
        n,
        col,
        uv(sa, y0),
        uv(sb, y0),
        uv(sb, yb),
        uv(sa, ya),
      );
    }
  };

  for (let k = 0; k + 1 < stops.length; k++) {
    const sa = stops[k];
    const sb = stops[k + 1];
    const mid = (sa + sb) / 2;
    const ta = topAt(sa);
    const tb = topAt(sb);
    const low = Math.min(ta, tb);
    const here = holes
      .filter(h => h.s0 <= mid && h.s1 >= mid && h.y0 < low)
      .sort((p, q) => p.y0 - q.y0);
    let y = base;
    let open = false;
    for (const h of here) {
      face(sa, sb, y, h.y0, h.y0);
      if (h.y1 >= low) {
        // Broken through to the sky: nothing above it.
        open = true;
        break;
      }
      y = h.y1;
    }
    if (open) {
      continue;
    }
    face(sa, sb, y, ta, tb);
    // Too high up in a wall to matter, or a way through to be left open.
    const most = Math.max(ta, tb);
    solids.add(
      [out(sa, 0), out(sb, 0), inn(sb, 0), inn(sa, 0)],
      most,
      most - y,
    );
    if (here.length > 0 && here[0].y0 - base > 1) {
      const sill = here[0].y0;
      solids.add([out(sa, 0), out(sb, 0), inn(sb, 0), inn(sa, 0)], sill);
    }
    b.quad(
      out(sa, ta),
      out(sb, tb),
      inn(sb, tb),
      inn(sa, ta),
      UP,
      cap,
      BLANK,
      BLANK,
      BLANK,
      BLANK,
    );
  }

  // The thickness, seen through every opening.
  for (const h of holes) {
    const top = Math.min(h.y1, topAt(h.s0), topAt(h.s1));
    for (const [s, dir] of [
      [h.s0, 1],
      [h.s1, -1],
    ] as const) {
      b.quad(
        out(s, h.y0),
        inn(s, h.y0),
        inn(s, top),
        out(s, top),
        {x: ux * dir, y: 0, z: uz * dir},
        reveal,
        BLANK,
        BLANK,
        BLANK,
        BLANK,
      );
    }
    b.quad(
      out(h.s0, h.y0),
      out(h.s1, h.y0),
      inn(h.s1, h.y0),
      inn(h.s0, h.y0),
      UP,
      cap,
      BLANK,
      BLANK,
      BLANK,
      BLANK,
    );
    if (top >= h.y1) {
      b.quad(
        out(h.s0, h.y1),
        out(h.s1, h.y1),
        inn(h.s1, h.y1),
        inn(h.s0, h.y1),
        DOWN,
        reveal,
        BLANK,
        BLANK,
        BLANK,
        BLANK,
      );
    }
  }
  if (ends) {
    for (const [s, dir] of [
      [0, -1],
      [len, 1],
    ] as const) {
      const t = topAt(s);
      b.quad(
        out(s, base),
        inn(s, base),
        inn(s, t),
        out(s, t),
        {x: ux * dir, y: 0, z: uz * dir},
        within,
        uv(0, base),
        uv(1, base),
        uv(1, t),
        uv(0, t),
      );
    }
  }
}

/** A solid block of stonework: the middle of its base, the way it runs, and
 *  its three sizes. */
export function stoneBlock(
  b: MeshBuilder,
  cx: number,
  y0: number,
  cz: number,
  dirX: number,
  dirZ: number,
  length: number,
  width: number,
  height: number,
  color: THREE.Color,
): void {
  const hx = (dirX * length) / 2;
  const hz = (dirZ * length) / 2;
  const wx = (-dirZ * width) / 2;
  const wz = (dirX * width) / 2;
  thickWall(
    b,
    {x: cx - hx + wx, z: cz - hz + wz},
    {x: cx + hx + wx, z: cz + hz + wz},
    {x: cx - hx - wx, z: cz - hz - wz},
    {x: cx + hx - wx, z: cz + hz - wz},
    y0,
    () => y0 + height,
    [],
    color,
    true,
  );
}

export interface Ruin {
  /** Height of the walls above the ground, and how thick they are. */
  height: number;
  thick: number;
  /** Floor to floor. Windows are cut for as many floors as fit. */
  levelHeight: number;
  windowW: number;
  windowH: number;
  /** Floor to the bottom of a window. */
  sill: number;
  /** About how far apart windows stand along a wall. */
  spacing: number;
  doors: boolean;
  /** Whether the short ends rise to a point, and how steeply. */
  gables: boolean;
  pitch: number;
  /** The most a stretch of the top has fallen away, metres. */
  ragged: number;
  /** Walls across the inside every so many metres; 0 for none. */
  cross: number;
  /** The top keeps its height above the ground as the ground falls, as a
   *  long enclosing wall does, rather than staying level like a house. */
  follow: boolean;
  /** Stands level on the lowest ground under it, cut into the slope
   *  behind, rather than on the average of it. */
  low?: boolean;
  /** A way in, cut in the wall nearest this spot. */
  gate?: P;
  gateWidth?: number;
  gateHeight?: number;
}

/**
 * What is left of a building with no roof: its walls, as thick as they are,
 * every window an empty hole, the gables still standing with their chimneys.
 */
export function ruinShell(
  b: MeshBuilder,
  g: Grid,
  ring: Array<P>,
  o: Ruin,
  stone: THREE.Color,
  random: () => number,
): void {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % n];
    area += (p.x * q.z - q.x * p.z) / 2;
  }
  const inner =
    inset(ring, o.thick, area) ?? inset(ring, Math.min(0.4, o.thick), area);
  if (!inner) {
    return;
  }
  const grounds = ring.map(p => heightAt(g, p.x, p.z));
  const floor = o.low
    ? Math.min(...grounds) + 0.5
    : grounds.reduce((s, y) => s + y, 0) / n;
  const base = Math.min(...grounds) - 0.8;
  const lens = ring.map((p, i) => {
    const q = ring[(i + 1) % n];
    return Math.hypot(q.x - p.x, q.z - p.z);
  });
  const sign = Math.sign(area) || 1;
  const convex = (i: number): boolean => {
    const a = ring[(i + n - 1) % n];
    const p = ring[i];
    const c = ring[(i + 1) % n];
    return ((p.x - a.x) * (c.z - p.z) - (p.z - a.z) * (c.x - p.x)) * sign > 0;
  };
  let gateEdge = -1;
  if (o.gate) {
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const q = ring[(i + 1) % n];
      const d = Math.hypot(
        (ring[i].x + q.x) / 2 - o.gate.x,
        (ring[i].z + q.z) / 2 - o.gate.z,
      );
      if (lens[i] > (o.gateWidth ?? 2.6) + 2 && d < best) {
        best = d;
        gateEdge = i;
      }
    }
  }
  const levels = o.windowH > 0 ? Math.floor(o.height / o.levelHeight) : 0;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const len = lens[i];
    if (len < 0.3) {
      continue;
    }
    const isGable =
      o.gables &&
      len >= 4 &&
      len <= 10.5 &&
      lens[(i + n - 1) % n] > len * 1.2 &&
      lens[j] > len * 1.2 &&
      convex(i) &&
      convex(j);
    const floorAt = (s: number): number =>
      o.follow ? grounds[i] + ((grounds[j] - grounds[i]) * s) / len : floor;
    // Where the top has come down. Never at a corner, so that the two walls
    // meeting there still meet.
    const stations = Math.max(1, Math.round(len / PIECE));
    const drops: Array<number> = [];
    for (let k = 0; k <= stations; k++) {
      drops.push(
        k === 0 || k === stations || isGable || random() > 0.3
          ? 0
          : random() * o.ragged,
      );
    }
    const topAt = (s: number): number => {
      const f = Math.min(stations - 1e-6, Math.max(0, (s / len) * stations));
      const k = Math.floor(f);
      const drop = drops[k] + (drops[k + 1] - drops[k]) * (f - k);
      const rise = isGable ? Math.min(s, len - s) * o.pitch : 0;
      return floorAt(s) + o.height - drop + rise;
    };
    const marks = drops.map((_, k) => (k / stations) * len);
    marks.push(len / 2);

    const holes: Array<Hole> = [];
    const margin = 1.3;
    const usable = len - margin * 2;
    if (i === gateEdge) {
      const w = o.gateWidth ?? 2.6;
      const y0 = floorAt(len / 2) - 0.3;
      holes.push({
        s0: len / 2 - w / 2,
        s1: len / 2 + w / 2,
        y0,
        y1: y0 + (o.gateHeight ?? 3),
      });
    } else if (levels > 0 && usable >= o.windowW) {
      const count = isGable ? 1 : Math.max(1, Math.round(usable / o.spacing));
      for (let k = 0; k < count; k++) {
        const centre = margin + (usable * (k + 0.5)) / count;
        for (let level = 0; level < levels; level++) {
          const y = floorAt(centre) + level * o.levelHeight;
          const door =
            o.doors && level === 0 && !isGable && k % 4 === 1 && count > 1;
          const w = door ? 1.15 : o.windowW;
          holes.push({
            s0: centre - w / 2,
            s1: centre + w / 2,
            y0: door ? y + 0.05 : y + o.sill,
            y1: door ? y + 2.15 : y + o.sill + o.windowH,
          });
        }
      }
    }
    const color = vary(stone, random, 0.06);
    thickWall(
      b,
      ring[i],
      ring[j],
      inner[i],
      inner[j],
      base,
      topAt,
      holes,
      color,
      false,
      marks,
    );
    const ux = (ring[j].x - ring[i].x) / len;
    const uz = (ring[j].z - ring[i].z) / len;
    if (isGable) {
      // The stack that served the fireplaces against this end wall.
      const mx = (ring[i].x + ring[j].x + inner[i].x + inner[j].x) / 4;
      const mz = (ring[i].z + ring[j].z + inner[i].z + inner[j].z) / 4;
      const apex = floor + o.height + (len / 2) * o.pitch;
      stoneBlock(b, mx, apex - 0.6, mz, ux, uz, 1.5, o.thick, 2, color);
    }

    // Walls across the inside, from one long wall to the one opposite.
    // Only from walls facing one way, or each would be built twice.
    const facing = sign * (uz * 0.92 - ux * 0.39);
    if (o.cross > 0 && len > o.cross * 1.5 && facing > 0) {
      for (let s = o.cross; s < len - o.cross * 0.5; s += o.cross) {
        const ox = inner[i].x + ((inner[j].x - inner[i].x) * s) / len;
        const oz = inner[i].z + ((inner[j].z - inner[i].z) * s) / len;
        // Straight in from the wall, to whatever wall is met first.
        let dx = -uz;
        let dz = ux;
        if (dx * (inner[i].x - ring[i].x) + dz * (inner[i].z - ring[i].z) < 0) {
          dx = -dx;
          dz = -dz;
        }
        let reach = Infinity;
        for (let e = 0; e < n; e++) {
          if (e === i) {
            continue;
          }
          const p = inner[e];
          const q = inner[(e + 1) % n];
          const ex = q.x - p.x;
          const ez = q.z - p.z;
          const det = dx * ez - dz * ex;
          if (Math.abs(det) < 1e-6) {
            continue;
          }
          const t = ((p.x - ox) * ez - (p.z - oz) * ex) / det;
          const w = ((p.x - ox) * dz - (p.z - oz) * dx) / det;
          if (t > 0.5 && w >= 0 && w <= 1) {
            reach = Math.min(reach, t);
          }
        }
        if (reach < 2.5 || reach > 13) {
          continue;
        }
        const h = (o.thick * 0.8) / 2;
        const top = floor + o.height - (random() < 0.4 ? random() * 2 : 0);
        thickWall(
          b,
          {x: ox - ux * h, z: oz - uz * h},
          {x: ox + dx * reach - ux * h, z: oz + dz * reach - uz * h},
          {x: ox + ux * h, z: oz + uz * h},
          {x: ox + dx * reach + ux * h, z: oz + dz * reach + uz * h},
          base,
          () => top,
          reach > 4
            ? [
                {
                  s0: reach / 2 - 0.55,
                  s1: reach / 2 + 0.55,
                  y0: floor + 0.05,
                  y1: floor + 2.1,
                },
              ]
            : [],
          color,
        );
      }
    }
  }
}
