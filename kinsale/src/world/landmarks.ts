import * as THREE from "three";
import {FORTS, PALETTE, ROADS, RUINS} from "../config";
import {AUTO, MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {inRing, inset} from "./buildings";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {BUILDING_KINDS, MapData, heightAt} from "./mapData";
import {P, ruinShell, stoneBlock} from "./masonry";
import {railing} from "./planting";
import {solids} from "./solids";

// The things built by hand rather than by rule: the two forts that face each
// other across the harbour, the blockhouse below James Fort, the lighthouse
// on Charles Fort's sea wall.
//
// Where each stands, and the line of every rampart, still comes from the map.
// What is added here is what a map cannot say: how high, how thick, of what.

const v = (x: number, y: number, z: number): THREE.Vector3 =>
  new THREE.Vector3(x, y, z);

/** A stretch of stone wall face between two points, cut into pieces about as
 *  wide as they are tall so the stonework is not stretched along it. */
function stoneFace(
  b: MeshBuilder,
  a0: THREE.Vector3,
  a1: THREE.Vector3,
  b0: THREE.Vector3,
  b1: THREE.Vector3,
  normal: THREE.Vector3Like,
  color: THREE.Color,
): void {
  const len = Math.hypot(b0.x - a0.x, b0.z - a0.z);
  const height = Math.max(a1.y - a0.y, b1.y - b0.y, 1);
  const pieces = Math.max(1, Math.round(len / Math.max(3, height)));
  for (let i = 0; i < pieces; i++) {
    const t0 = i / pieces;
    const t1 = (i + 1) / pieces;
    b.quad(
      a0.clone().lerp(b0, t0),
      a0.clone().lerp(b0, t1),
      a1.clone().lerp(b1, t1),
      a1.clone().lerp(b1, t0),
      normal,
      color,
    );
  }
}

/** The nearest point of a closed line to a spot: how far, on which stretch,
 *  and how far along it. */
function nearestOnRing(
  ring: Array<P>,
  x: number,
  z: number,
): {d: number; edge: number; t: number} {
  let best = {d: Infinity, edge: 0, t: 0};
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    const ex = q.x - p.x;
    const ez = q.z - p.z;
    const len2 = ex * ex + ez * ez || 1;
    const t = THREE.MathUtils.clamp(
      ((x - p.x) * ex + (z - p.z) * ez) / len2,
      0,
      1,
    );
    const d = Math.hypot(x - p.x - ex * t, z - p.z - ez * t);
    if (d < best.d) {
      best = {d, edge: i, t};
    }
  }
  return best;
}

/** Every mapped building standing inside an outline, as its own outline and
 *  what the map calls it. */
function buildingsWithin(
  map: MapData,
  ring: ReadonlyArray<readonly [number, number]>,
): Array<{ring: Array<P>; kind: string; area: number; id: number}> {
  const found = [];
  const s = map.buildings;
  for (let i = 0; i < s.count; i++) {
    const pts: Array<P> = [];
    let cx = 0;
    let cz = 0;
    for (let k = 0; k < s.counts[i]; k++) {
      const x = s.coords[(s.starts[i] + k) * 2];
      const z = s.coords[(s.starts[i] + k) * 2 + 1];
      pts.push({x, z});
      cx += x / s.counts[i];
      cz += z / s.counts[i];
    }
    if (pts.length < 3 || !inRing(ring, cx, cz)) {
      continue;
    }
    let area = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      const q = pts[(k + 1) % pts.length];
      area += (p.x * q.z - q.x * p.z) / 2;
    }
    found.push({
      ring: pts,
      kind: BUILDING_KINDS[s.meta.kind[i]] ?? "yes",
      area: Math.abs(area),
      id: s.meta.id[i],
    });
  }
  return found;
}

/** Where the way in goes through the wall: which stretch, how far along.
 *  Paths cross the line of the wall in several places on the map — along
 *  the top of it, mostly. The gate is the crossing the road inside starts
 *  from. */
function findGate(
  map: MapData,
  ring: Array<P>,
): {edge: number; t: number} | null {
  const s = map.roads;
  const drives: Array<P> = [];
  for (let i = 0; i < s.count; i++) {
    if (s.meta.kind[i] >= ROADS.gradeBelowKind) {
      continue;
    }
    for (let k = 0; k < s.counts[i]; k++) {
      drives.push({
        x: s.coords[(s.starts[i] + k) * 2],
        z: s.coords[(s.starts[i] + k) * 2 + 1],
      });
    }
  }
  let best: {edge: number; t: number} | null = null;
  let nearest = 30;
  for (let i = 0; i < s.count; i++) {
    for (let k = 0; k + 1 < s.counts[i]; k++) {
      const ax = s.coords[(s.starts[i] + k) * 2];
      const az = s.coords[(s.starts[i] + k) * 2 + 1];
      const dx = s.coords[(s.starts[i] + k + 1) * 2] - ax;
      const dz = s.coords[(s.starts[i] + k + 1) * 2 + 1] - az;
      for (let e = 0; e < ring.length; e++) {
        const p = ring[e];
        const q = ring[(e + 1) % ring.length];
        const ex = q.x - p.x;
        const ez = q.z - p.z;
        const det = dx * ez - dz * ex;
        if (Math.abs(det) < 1e-6) {
          continue;
        }
        const u = ((p.x - ax) * ez - (p.z - az) * ex) / det;
        const t = ((p.x - ax) * dz - (p.z - az) * dx) / det;
        if (u < 0 || u > 1 || t < 0.05 || t > 0.95) {
          continue;
        }
        const x = ax + dx * u;
        const z = az + dz * u;
        for (const d of drives) {
          const far = Math.hypot(d.x - x, d.z - z);
          if (far < nearest) {
            nearest = far;
            best = {edge: e, t};
          }
        }
      }
    }
  }
  return best;
}

/** The line of a rampart, and the height of the walk at each corner. */
interface Rampart {
  outer: Array<P>;
  top: Array<number>;
}

/**
 * Charles Fort.
 *
 * A star fort of the 1670s: the map gives the line of the outer wall, bastion
 * by bastion, and the outline of every building inside. The rampart is built
 * the way the real one is — a stone face leaning in as it rises, a parapet
 * along its edge, and behind it a broad bank of earth, grassed over, which
 * fills each bastion to the brim and slopes away to the parade ground. The
 * barrack blocks, burnt in 1922, stand as they were left: thick walls, empty
 * windows, gables and chimneys against the sky.
 */
function charlesFort(b: MeshBuilder, map: MapData): Rampart | null {
  const mark = map.landmarks.find(l => l.name === "Charles Fort");
  if (!mark) {
    return null;
  }
  const g = map.ground;
  const spec = FORTS.charles;
  const outer: Array<P> = mark.ring.map(([x, z]) => ({x, z}));
  const n = outer.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = outer[i];
    const q = outer[(i + 1) % n];
    area += (p.x * q.z - q.x * p.z) / 2;
  }
  // The stone walk behind the parapet is as wide as the bastions allow:
  // their points are too sharp to move the full width in from both sides.
  let inner: Array<P> | null = null;
  for (const walk of [spec.walk, spec.walk * 0.7, spec.walk * 0.45, 1.5]) {
    inner = inset(outer, walk, area);
    if (inner) {
      break;
    }
  }
  if (!inner) {
    return null;
  }

  const random = rng(1678);
  const stone = new Paint(PALETTE.fortStone, LAYER.stone);
  const grass = new Paint(PALETTE.fortGrass, LAYER.grass);
  const blank = AUTO;

  // The top of the rampart. It follows the ground inside, smoothed along the
  // wall so the walk rises and falls gently down the slope to the sea rather
  // than at every corner.
  const raw = inner.map(p => heightAt(g, p.x, p.z) + spec.height);
  const top = raw.map((_, i) => {
    let sum = 0;
    for (let k = -3; k <= 3; k++) {
      sum += raw[(i + k + n) % n];
    }
    return sum / 7;
  });
  const outward = outer.map((p, i) => {
    const d = Math.hypot(p.x - inner[i].x, p.z - inner[i].z) || 1;
    return {x: (p.x - inner[i].x) / d, z: (p.z - inner[i].z) / d};
  });
  // Never less than a proper wall from outside, even where the ground there
  // is as high as the ground within.
  for (let i = 0; i < n; i++) {
    const foot = heightAt(
      g,
      outer[i].x + outward[i].x * 2,
      outer[i].z + outward[i].z * 2,
    );
    top[i] = Math.max(top[i], foot + spec.minFace);
  }

  const gate = findGate(map, outer);

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const p = outer[i];
    const q = outer[j];
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const nx = (q.z - p.z) / len;
    const nz = -(q.x - p.x) / len;
    const shade = vary(stone, random, 0.06);
    const foot = (k: number): THREE.Vector3 => {
      const x = outer[k].x + outward[k].x * spec.batter;
      const z = outer[k].z + outward[k].z * spec.batter;
      return v(
        x,
        Math.min(heightAt(g, x, z), heightAt(g, outer[k].x, outer[k].z)) - 2,
        z,
      );
    };
    const crest = (k: number): THREE.Vector3 =>
      v(outer[k].x, top[k] + spec.parapet, outer[k].z);
    // The outer face, foot to parapet — in two lengths where the gate
    // comes through it.
    const spans: Array<[number, number]> = [[0, 1]];
    if (gate && gate.edge === i) {
      const half = (spec.gateHalf + 0.2) / len;
      spans.length = 0;
      spans.push([0, gate.t - half], [gate.t + half, 1]);
    }
    for (const [t0, t1] of spans) {
      const spot = (t: number, back: number): P => ({
        x:
          p.x +
          (q.x - p.x) * t -
          (outward[i].x + (outward[j].x - outward[i].x) * t) * back,
        z:
          p.z +
          (q.z - p.z) * t -
          (outward[i].z + (outward[j].z - outward[i].z) * t) * back,
      });
      const level = Math.min(top[i], top[j]);
      const wall = (deep: number): Array<P> => [
        spot(t0, -spec.batter),
        spot(t1, -spec.batter),
        spot(t1, deep),
        spot(t0, deep),
      ];
      solids.add(
        wall(spec.parapetThick),
        Math.max(top[i], top[j]) + spec.parapet,
      );
      // And the bank behind it, down to the parade ground.
      solids.add(wall(spec.bank + spec.bankSlope), (x, z) => {
        const f = (nearestOnRing(outer, x, z).d - spec.bank) / spec.bankSlope;
        const ground = heightAt(g, x, z);
        return level + (ground - level) * THREE.MathUtils.clamp(f, 0, 1);
      });
      stoneFace(
        b,
        foot(i).lerp(foot(j), t0),
        crest(i).lerp(crest(j), t0),
        foot(i).lerp(foot(j), t1),
        crest(i).lerp(crest(j), t1),
        {x: nx, y: 0.2, z: nz},
        shade,
      );
    }
    // The parapet: its top, and its back down to the walk.
    const back = (k: number, y: number): THREE.Vector3 =>
      v(
        outer[k].x - outward[k].x * spec.parapetThick,
        y,
        outer[k].z - outward[k].z * spec.parapetThick,
      );
    b.quad(
      crest(i),
      crest(j),
      back(j, top[j] + spec.parapet),
      back(i, top[i] + spec.parapet),
      UP,
      shade.clone().multiplyScalar(0.9),
      blank,
      blank,
      blank,
      blank,
    );
    stoneFace(
      b,
      back(i, top[i]),
      back(i, top[i] + spec.parapet),
      back(j, top[j]),
      back(j, top[j] + spec.parapet),
      {x: -nx, y: 0, z: -nz},
      shade,
    );
    // The walk.
    b.quad(
      back(i, top[i]),
      back(j, top[j]),
      v(inner[j].x, top[j], inner[j].z),
      v(inner[i].x, top[i], inner[i].z),
      UP,
      vary(grass, random, 0.05),
      blank,
      blank,
      blank,
      blank,
    );
    // The inner face, down to the parade ground. Mostly buried in the bank;
    // it shows where the bank stops short of a building.
    stoneFace(
      b,
      v(inner[i].x, heightAt(g, inner[i].x, inner[i].z) - 1, inner[i].z),
      v(inner[i].x, top[i], inner[i].z),
      v(inner[j].x, heightAt(g, inner[j].x, inner[j].z) - 1, inner[j].z),
      v(inner[j].x, top[j], inner[j].z),
      {x: -nx, y: 0, z: -nz},
      shade.clone().multiplyScalar(0.92),
    );
  }

  // The gate: a stone gatehouse through the rampart, the road running under
  // it between two walls that hold the bank back.
  const cuts: Array<{a: P; c: P; half: number}> = [];
  if (gate) {
    const p = outer[gate.edge];
    const q = outer[(gate.edge + 1) % n];
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const ux = (q.x - p.x) / len;
    const uz = (q.z - p.z) / len;
    const gx = p.x + (q.x - p.x) * gate.t;
    const gz = p.z + (q.z - p.z) * gate.t;
    // Inward is whichever way the inner line lies.
    let ix = -uz;
    let iz = ux;
    if (ix * (inner[gate.edge].x - p.x) + iz * (inner[gate.edge].z - p.z) < 0) {
      ix = -ix;
      iz = -iz;
    }
    const crown =
      top[gate.edge] +
      (top[(gate.edge + 1) % n] - top[gate.edge]) * gate.t +
      spec.parapet;
    const road = heightAt(g, gx, gz);
    const through = spec.bank + spec.bankSlope + 2;
    const from = -spec.batter - 0.6;
    const mid = (from + through) / 2;
    for (const side of [-1, 1]) {
      const off = side * (spec.gateHalf + 0.6);
      stoneBlock(
        b,
        gx + ix * mid + ux * off,
        road - 2,
        gz + iz * mid + uz * off,
        ix,
        iz,
        through - from,
        1.2,
        crown - road + 2,
        stone,
      );
    }
    // Over the road: the gatehouse itself, and the arch's shoulders.
    const depth = spec.gateDepth;
    stoneBlock(
      b,
      gx + ix * (from + depth / 2),
      road + spec.gateHeight,
      gz + iz * (from + depth / 2),
      ix,
      iz,
      depth,
      spec.gateHalf * 2 + 0.1,
      crown + 0.9 - road - spec.gateHeight,
      stone,
    );
    for (const side of [-1, 1]) {
      for (const along of [from - 0.02, from + depth + 0.02]) {
        const corner = (du: number, dy: number): THREE.Vector3 =>
          v(
            gx + ix * along + ux * side * (spec.gateHalf - du),
            road + spec.gateHeight - dy,
            gz + iz * along + uz * side * (spec.gateHalf - du),
          );
        b.tri(
          corner(0, 0),
          corner(1.3, 0),
          corner(0, 1.3),
          {x: along < 0 ? -ix : ix, y: 0, z: along < 0 ? -iz : iz},
          stone,
          blank,
          blank,
          blank,
        );
      }
    }
    cuts.push({
      a: {x: gx + ix * from, z: gz + iz * from},
      c: {x: gx + ix * (through + 6), z: gz + iz * (through + 6)},
      half: spec.gateHalf + 1.1,
    });
  }

  // The bank of earth behind the wall, as a sheet over the fort: level with
  // the walk for its width, then down a grass slope to the ground. Measured
  // from the wall at every post, so a bastion narrower than two banks comes
  // out filled to the top, which is how they are.
  const within = buildingsWithin(map, mark.ring);
  const step = spec.earthStep;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const p of outer) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  const cols = Math.ceil((x1 - x0) / step) + 1;
  const rows = Math.ceil((z1 - z0) / step) + 1;
  /** NaN outside the wall; otherwise the height of the earth, or of the
   *  ground less a little where there is none. */
  const earth = new Float32Array(cols * rows);
  const banked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * step;
      const z = z0 + r * step;
      const k = r * cols + c;
      if (!inRing(mark.ring, x, z)) {
        earth[k] = NaN;
        continue;
      }
      const ground = heightAt(g, x, z);
      const near = nearestOnRing(outer, x, z);
      const level =
        top[near.edge] +
        (top[(near.edge + 1) % n] - top[near.edge]) * near.t -
        0.05;
      const f = THREE.MathUtils.clamp(
        (near.d - spec.bank) / spec.bankSlope,
        0,
        1,
      );
      let y = level + (ground - level) * f;
      let keep = y > ground + 0.2;
      for (const cut of cuts) {
        const ex = cut.c.x - cut.a.x;
        const ez = cut.c.z - cut.a.z;
        const t = THREE.MathUtils.clamp(
          ((x - cut.a.x) * ex + (z - cut.a.z) * ez) / (ex * ex + ez * ez),
          0,
          1,
        );
        if (Math.hypot(x - cut.a.x - ex * t, z - cut.a.z - ez * t) < cut.half) {
          keep = false;
        }
      }
      // The bank stops short of anything built: nothing stands buried.
      for (const w of keep ? within : []) {
        if (
          nearestOnRing(w.ring, x, z).d < spec.bankClear ||
          inRing(
            w.ring.map(p => [p.x, p.z] as const),
            x,
            z,
          )
        ) {
          keep = false;
          break;
        }
      }
      if (!keep) {
        y = ground - 0.4;
      }
      earth[k] = y;
      banked[k] = keep ? 1 : 0;
    }
  }
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const k = r * cols + c;
      const ks = [k, k + 1, k + cols + 1, k + cols];
      if (
        ks.some(i => Number.isNaN(earth[i])) ||
        !ks.some(i => banked[i] === 1)
      ) {
        continue;
      }
      const x = x0 + c * step;
      const z = z0 + r * step;
      const [ya, yb, yc, yd] = ks.map(i => earth[i]);
      const slope = Math.max(ya, yb, yc, yd) - Math.min(ya, yb, yc, yd);
      b.quad(
        v(x, ya, z),
        v(x + step, yb, z),
        v(x + step, yc, z + step),
        v(x, yd, z + step),
        {x: (ya + yd - yb - yc) / 2, y: step, z: (ya + yb - yc - yd) / 2},
        vary(grass, random, 0.05).multiplyScalar(slope > 0.5 ? 0.9 : 1),
        blank,
        blank,
        blank,
        blank,
      );
    }
  }

  // The buildings. What the map calls ruins are the roofless ones; the rest
  // were roofed again and are built with the town's.
  for (const w of within) {
    if (w.kind !== "ruins") {
      continue;
    }
    const kind =
      w.area > spec.barrackArea
        ? RUINS.barrack
        : w.area > spec.storeArea
          ? RUINS.store
          : RUINS.footing;
    ruinShell(b, g, w.ring, kind, stone, rng(w.id));
  }

  // Sentry boxes: a little stone turret with a domed cap, hung on the point
  // of each bastion.
  for (let i = 0; i < n; i++) {
    const a = outer[(i + n - 1) % n];
    const p = outer[i];
    const c = outer[(i + 1) % n];
    const ux = a.x - p.x;
    const uz = a.z - p.z;
    const wx = c.x - p.x;
    const wz = c.z - p.z;
    const lu = Math.hypot(ux, uz);
    const lw = Math.hypot(wx, wz);
    const angle = THREE.MathUtils.radToDeg(
      Math.acos(THREE.MathUtils.clamp((ux * wx + uz * wz) / (lu * lw), -1, 1)),
    );
    // Convex, sharp, and with real lengths of wall either side of it.
    const convex = ux * wz - uz * wx > 0;
    if (!convex || angle > spec.sentryAngle || lu < 12 || lw < 12) {
      continue;
    }
    turret(b, p.x, top[i] - 0.6, p.z, 1.15, 3.1, stone);
  }
  return {outer, top};
}

/** A small round tower with a cap, drawn with six sides. */
function turret(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  color: THREE.Color,
): void {
  const sides = 6;
  const blank = AUTO;
  const cap = color.clone().multiplyScalar(0.8);
  for (let s = 0; s < sides; s++) {
    const a0 = (s / sides) * Math.PI * 2;
    const a1 = ((s + 1) / sides) * Math.PI * 2;
    const mid = (a0 + a1) / 2;
    const at = (a: number, r: number, yy: number): THREE.Vector3 =>
      v(x + Math.cos(a) * r, yy, z + Math.sin(a) * r);
    const normal = {x: Math.cos(mid), y: 0, z: Math.sin(mid)};
    // A corbel below, flaring out to carry it.
    b.quad(
      at(a0, radius * 0.4, y - 1.4),
      at(a1, radius * 0.4, y - 1.4),
      at(a1, radius, y),
      at(a0, radius, y),
      normal,
      color,
      blank,
      blank,
      blank,
      blank,
    );
    b.quad(
      at(a0, radius, y),
      at(a1, radius, y),
      at(a1, radius, y + height),
      at(a0, radius, y + height),
      normal,
      color,
      blank,
      blank,
      blank,
      blank,
    );
    b.tri(
      at(a0, radius * 1.1, y + height),
      at(a1, radius * 1.1, y + height),
      v(x, y + height + radius * 1.2, z),
      {x: normal.x, y: 0.8, z: normal.z},
      cap,
      blank,
      blank,
      blank,
    );
  }
}

/**
 * James Fort.
 *
 * Older than Charles Fort by seventy years and never rebuilt in stone: what
 * is left of the outer work is a grassed bank, a pentagon with a bastion at
 * each corner, which is the line the map gives. In the middle of it stands
 * the stone fort it protected, whose outline the map has too: a thick wall
 * with a small bastion at each corner, broken down in places, one gate.
 */
function jamesFort(b: MeshBuilder, map: MapData): void {
  const mark = map.landmarks.find(l => l.name.startsWith("James' Fort"));
  if (!mark) {
    return;
  }
  const g = map.ground;
  const spec = FORTS.james;
  const ring: Array<P> = mark.ring.map(([x, z]) => ({x, z}));
  const n = ring.length;
  const random = rng(1602);
  const grass = new Paint(PALETTE.fortGrass, LAYER.grass);
  const blank = AUTO;
  // Across the bank: how far from its middle line, and how high. Rounded
  // over, as four hundred years of weather leave an earthwork.
  const half = spec.bankFoot / 2;
  const profile: Array<[number, number]> = [
    [-half, -0.4],
    [-half * 0.62, spec.bank * 0.55],
    [-half * 0.3, spec.bank * 0.93],
    [0, spec.bank],
    [half * 0.3, spec.bank * 0.93],
    [half * 0.62, spec.bank * 0.55],
    [half, -0.4],
  ];
  const normalAt = (i: number): P => {
    const a = ring[(i + n - 1) % n];
    const c = ring[(i + 1) % n];
    const len = Math.hypot(c.x - a.x, c.z - a.z) || 1;
    return {x: -(c.z - a.z) / len, z: (c.x - a.x) / len};
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ni = normalAt(i);
    const nj = normalAt(j);
    const color = vary(grass, random, 0.07);
    const point = (k: number, nk: P, s: number): THREE.Vector3 => {
      const x = ring[k].x + nk.x * profile[s][0];
      const z = ring[k].z + nk.z * profile[s][0];
      return v(x, heightAt(g, x, z) + profile[s][1], z);
    };
    for (let s = 0; s + 1 < profile.length; s++) {
      const a = point(i, ni, s);
      const c = point(j, nj, s);
      const d = point(j, nj, s + 1);
      const e = point(i, ni, s + 1);
      const run = profile[s + 1][0] - profile[s][0];
      const rise = profile[s + 1][1] - profile[s][1];
      b.quad(
        a,
        c,
        d,
        e,
        {x: -ni.x * rise, y: run, z: -ni.z * rise},
        color.clone().multiplyScalar(1 - Math.abs(rise / run) * 0.12),
        blank,
        blank,
        blank,
        blank,
      );
    }
  }

  // The inner fort, from its own outline on the map.
  const stone = new Paint(PALETTE.fortStone, LAYER.stone);
  const within = buildingsWithin(map, mark.ring)
    .filter(w => w.kind === "ruins")
    .sort((p, q) => q.area - p.area);
  const fort = within[0];
  if (!fort) {
    return;
  }
  let cx = 0;
  let cz = 0;
  for (const p of fort.ring) {
    cx += p.x / fort.ring.length;
    cz += p.z / fort.ring.length;
  }
  ruinShell(
    b,
    g,
    fort.ring,
    {...RUINS.enclosure, gate: {x: cx + spec.gate[0], z: cz + spec.gate[1]}},
    stone,
    random,
  );
  // The building that stood in the middle of it, of which the walls remain.
  // Its place and size are read off the view from the air; the map has only
  // the fort's own wall.
  let longest = 0;
  let ax = 1;
  let az = 0;
  for (let i = 0; i < fort.ring.length; i++) {
    const p = fort.ring[i];
    const q = fort.ring[(i + 1) % fort.ring.length];
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    if (len > longest) {
      longest = len;
      ax = (q.x - p.x) / len;
      az = (q.z - p.z) / len;
    }
  }
  const [long, wide] = spec.keep;
  const corner = (su: number, sw: number): P => ({
    x: cx + (ax * su * long) / 2 - (az * sw * wide) / 2,
    z: cz + (az * su * long) / 2 + (ax * sw * wide) / 2,
  });
  ruinShell(
    b,
    g,
    [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
    RUINS.keep,
    stone,
    random,
  );
}

/** The blockhouse: a gun platform at the water's edge below James Fort, its
 *  thick walls still standing, the gun ports looking down the harbour. */
function blockhouse(b: MeshBuilder, map: MapData): void {
  const mark = map.landmarks.find(l => l.name === "James Fort Block House");
  if (!mark) {
    return;
  }
  ruinShell(
    b,
    map.ground,
    mark.ring.map(([x, z]) => ({x, z})),
    RUINS.blockhouse,
    new Paint(PALETTE.fortStone, LAYER.stone),
    rng(1549),
  );
}

/**
 * The harbour light, on the corner of Charles Fort's sea wall. A square white
 * room with a green door; on its flat roof, railed, a round iron lantern with
 * a square closet let into the back of it, and a red cap. Built standing on
 * the wall's own walk, facing back along it: `f` is out to sea, `r` is right.
 */
function harbourLight(b: MeshBuilder, fort: Rampart): void {
  const L = FORTS.light;
  const corner = fort.outer.reduce((a, c) =>
    Math.hypot(c.x - L.near[0], c.z - L.near[1]) <
    Math.hypot(a.x - L.near[0], a.z - L.near[1])
      ? c
      : a,
  );
  const k = fort.outer.indexOf(corner);
  const n = fort.outer.length;
  // The long straight wall it looks along is whichever meets the corner from
  // the north.
  const back = [fort.outer[(k + 1) % n], fort.outer[(k + n - 1) % n]].sort(
    (p, q) => p.z - q.z,
  )[0];
  const len = Math.hypot(corner.x - back.x, corner.z - back.z);
  const f = {x: (corner.x - back.x) / len, z: (corner.z - back.z) / len};
  const r = {x: -f.z, z: f.x};
  const cx = corner.x - f.x * L.in[0] - r.x * L.in[1];
  const cz = corner.z - f.z * L.in[0] - r.z * L.in[1];
  const y = fort.top[k];
  const at = (right: number, up: number, out: number): THREE.Vector3 =>
    v(cx + r.x * right + f.x * out, y + up, cz + r.z * right + f.z * out);
  const white = new Paint(L.white, LAYER.render);
  const iron = new THREE.Color(L.white);
  const red = new THREE.Color(L.red);
  const stone = new Paint(0xa9a59b, LAYER.concrete);
  const box = (
    right: number,
    out: number,
    up: number,
    wide: number,
    deep: number,
    tall: number,
    color: THREE.Color,
  ): void => {
    const p = at(right, up, out);
    b.box(p.x, p.y, p.z, r.x, r.z, wide, deep, tall, color);
  };
  const w = L.wide;
  box(0, 0, -1.5, w + 0.7, w + 0.7, 1.58, stone);
  box(0, 0, 0, w, w, L.room, white);
  box(0, 0, L.room, w + 0.3, w + 0.3, 0.2, stone);
  // The door, left of the middle; and the shallow panel beside it.
  const green = new Paint(L.green, LAYER.planks);
  box(-w * 0.21, -w / 2, 0.08, 1.0, 0.1, 2.06, new THREE.Color(0x2c3431));
  box(-w * 0.21, -w / 2 - 0.02, 0.08, 0.92, 0.12, 2, green);
  box(w * 0.08, -w / 2, 0.02, 0.8, 0.05, 2.1, white);
  box(-w * 0.21, -w / 2 - 0.1, 1.72, 0.24, 0.02, 0.18, iron);

  // The lantern: iron plates to the sill, a band of glass, a cone of a roof.
  const base = L.room + 0.2;
  const sides = 32;
  const rad = L.lantern;
  const sill = base + L.sill;
  const eave = sill + L.glass;
  const rim = (a: number, far: number, up: number): THREE.Vector3 =>
    at(Math.cos(a) * far, up, Math.sin(a) * far);
  const glass = new THREE.Color(0x9db4bd);
  for (let s = 0; s < sides; s++) {
    const a0 = (s / sides) * Math.PI * 2;
    const a1 = ((s + 1) / sides) * Math.PI * 2;
    const m = (a0 + a1) / 2;
    const out = {
      x: r.x * Math.cos(m) + f.x * Math.sin(m),
      y: 0,
      z: r.z * Math.cos(m) + f.z * Math.sin(m),
    };
    const ring = (
      lo: number,
      hi: number,
      r0: number,
      r1: number,
      color: THREE.Color,
      up = 0,
    ): void =>
      b.quad(
        rim(a0, r0, lo),
        rim(a1, r0, lo),
        rim(a1, r1, hi),
        rim(a0, r1, hi),
        {...out, y: up},
        color,
      );
    ring(base, sill, rad, rad, iron);
    ring(sill - 0.06, sill, rad + 0.04, rad + 0.04, iron);
    ring(sill, sill + 0.001, rad + 0.04, rad - 0.05, iron, 9);
    // Glazed on the seaward side, from over the wall round to the east; the
    // rest is plate. Red glass covers the rocks.
    const turn = THREE.MathUtils.radToDeg(m);
    const [from, to] = L.window;
    const seen = turn > 180 ? turn - 360 : turn;
    if (seen > from && seen < to) {
      const inSector = seen > L.redGlass[0] && seen < L.redGlass[1];
      ring(sill, eave, rad - 0.03, rad - 0.03, inSector ? red : glass);
      if (s % 4 === 0) {
        const p = rim(a0, rad, sill);
        b.box(p.x, p.y, p.z, out.x, out.z, 0.05, 0.05, L.glass, iron);
      }
    } else {
      ring(sill, eave, rad, rad, iron);
    }
    ring(eave, eave + 0.09, rad + 0.13, rad + 0.16, iron);
    ring(eave, eave + 0.001, rad + 0.13, rad - 0.05, iron, -9);
    ring(eave + 0.09, eave + 0.42, rad + 0.16, 0.26, red, 2.2);
    ring(eave + 0.42, eave + 0.78, 0.22, 0.22, red);
    ring(eave + 0.5, eave + 0.78, 0.29, 0.29, red);
    b.tri(
      at(0, eave + 0.8, 0),
      rim(a0, 0.29, eave + 0.78),
      rim(a1, 0.29, eave + 0.78),
      UP,
      red,
    );
  }
  // The closet at the landward side of it, with a lean-to top and a gutter.
  box(-rad - 0.12, -0.05, base, 0.95, 1.2, L.sill + L.glass * 0.72, iron);
  box(-rad - 0.14, -0.05, base + L.sill + L.glass * 0.72, 1.1, 1.3, 0.07, iron);
  // The vents round the foot.
  for (const a of [-0.5, -1.2, -1.9, 0.5, 1.4, 2.2]) {
    const p = rim(a, rad + 0.12, base + 0.04);
    b.box(p.x, p.y, p.z, r.x, r.z, 0.22, 0.22, 0.22, iron);
  }
  // Pipe rails round the edge of the roof.
  const e = w / 2 + 0.1;
  const round = [
    [-e, -e],
    [e, -e],
    [e, e],
    [-e, e],
    [-e, -e],
  ].map(([right, out]): [number, number] => {
    const p = at(right, 0, out);
    return [p.x, p.z];
  });
  railing(b, round, () => y + base, "white", L.rail);
  // The parapet by it is whitewashed.
  for (const [right, out, long, turn] of [
    [L.in[1] - 0.98, 0, w + 1.4, true],
    [0.4, L.in[0] - 0.98, w + 1.2, false],
  ] as const) {
    const p = at(right, 0, out);
    const u = turn ? f : r;
    b.box(p.x, p.y, p.z, u.x, u.z, long, 0.06, FORTS.charles.parapet, white);
  }
}

export function buildLandmarks(map: MapData): THREE.Group {
  const b = new MeshBuilder();
  b.bare(0.6);
  const rampart = charlesFort(b, map);
  jamesFort(b, map);
  blockhouse(b, map);
  if (rampart) {
    harbourLight(b, rampart);
  }
  return b.tiles(townMaterial());
}
