import * as THREE from "three";
import {FORTS} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {inRing, inset} from "./buildings";
import {levelPlots} from "./gaaGrounds";
import {decks} from "./decks";
import {MapData, heightAt} from "./mapData";
import {Hole, P, ruinShell, stoneBlock, thickWall} from "./masonry";
import {bunch} from "./outside";
import {clipped, spiky} from "./planting";

// James Fort, across the harbour from Charles Fort and seventy years older.
//
// What is left of the outer work is a bank of earth in a five-pointed star,
// under bramble and gorse. In the middle of it stands the stone fort: a wall
// with a small bastion at each corner, grass terraces behind it to stand on,
// a square tower at each of two opposite corners and a roofless house between
// them with its chimneys still up. The wall is the map's own line; the rest
// is off a film from a drone and the view from the air.
//
// Inside it everything is measured from the middle: `p` along the walls
// toward the north-east, `q` across them toward the south-east.

type Spot = readonly [number, number];

const spot = ([p, q]: Spot): P => {
  const {middle, run} = FORTS.james;
  return {
    x: middle[0] + run[0] * p - run[1] * q,
    z: middle[1] + run[1] * p + run[0] * q,
  };
};

/** The ground inside made level, and the bank of the star thrown up round it.
 *  It is the ground itself and not laid on top, so that what grows there
 *  grows on it. */
export function levelJamesFort(map: MapData): void {
  const J = FORTS.james;
  const mark = map.landmarks.find(l => l.name.startsWith("James' Fort"));
  if (!mark) {
    return;
  }
  levelPlots(map, [{at: J.middle, run: J.run, half: J.court}], {
    middle: J.middle,
    reach: 55,
    level: 1,
    bank: 7,
  });
  const g = map.ground;
  // The mounds just outside the walls.
  for (const {ring: around, tall} of J.mounds) {
    const pts = around.map(spot).map(m => [m.x, m.z] as const);
    for (let n = 0; n < g.h.length; n++) {
      const x = g.x0 + (n % g.width) * g.cell;
      const z = g.z0 + Math.floor(n / g.width) * g.cell;
      if (Math.abs(x - J.middle[0]) < 60 && Math.abs(z - J.middle[1]) < 60) {
        g.h[n] += inRing(pts, x, z) ? tall : 0;
      }
    }
  }
  const {ring} = mark;
  const half = J.bankFoot / 2;
  for (let n = 0; n < g.h.length; n++) {
    const x = g.x0 + (n % g.width) * g.cell;
    const z = g.z0 + Math.floor(n / g.width) * g.cell;
    if (Math.abs(x - J.middle[0]) > 180 || Math.abs(z - J.middle[1]) > 180) {
      continue;
    }
    if (J.gaps.some(([a, c, r]) => Math.hypot(x - a, z - c) < r)) {
      continue;
    }
    let near = Infinity;
    for (let k = 0; k < ring.length; k++) {
      const [ax, az] = ring[k];
      const [bx, bz] = ring[(k + 1) % ring.length];
      const [dx, dz] = [bx - ax, bz - az];
      const t = THREE.MathUtils.clamp(
        ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1),
        0,
        1,
      );
      near = Math.min(near, Math.hypot(ax + dx * t - x, az + dz * t - z));
    }
    if (near < half) {
      // Rounded over, as four hundred years of weather leave an earthwork.
      g.h[n] += J.bank * (0.5 + 0.5 * Math.cos((near / half) * Math.PI));
    }
  }
}

export function buildJamesFort(b: MeshBuilder, map: MapData): void {
  const J = FORTS.james;
  const g = map.ground;
  const random = rng(1602);
  const stone = new Paint(J.stone, LAYER.stacked);
  const grass = new Paint(J.grass, LAYER.grass);
  const middle = spot([0, 0]);
  const floor = heightAt(g, middle.x, middle.z);

  // ---- the wall -----------------------------------------------------------
  const ring: Array<P> = J.wall.map(([x, z]) => ({x, z}));
  const n = ring.length;
  let area = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % n];
    area += (p.x * q.z - q.x * p.z) / 2;
  });
  const inner = inset(ring, J.wallThick, area) ?? ring;
  const [first, last] = J.postern;
  for (let i = 0; i < n; i++) {
    // The way through beside the north bastion, where there was once a door.
    if (i >= first && i <= last) {
      continue;
    }
    const j = (i + 1) % n;
    const len = Math.hypot(ring[j].x - ring[i].x, ring[j].z - ring[i].z);
    const [y0, y1] = [ring[i], ring[j]].map(
      p => Math.max(floor, heightAt(g, p.x, p.z)) + J.wallTall,
    );
    const drops = Array.from({length: Math.ceil(len / 2) + 1}, (_, k) =>
      k === 0 || k === Math.ceil(len / 2) ? 0 : random() * 0.28,
    );
    const topAt = (s: number): number => {
      const f = Math.min(drops.length - 1.001, (s / len) * (drops.length - 1));
      const k = Math.floor(f);
      return (
        y0 +
        ((y1 - y0) * s) / len -
        drops[k] -
        (drops[k + 1] - drops[k]) * (f - k)
      );
    };
    const holes: Array<Hole> = [];
    if (J.notched.includes(i)) {
      for (let s = 0.9; s + 0.8 < len; s += 1.7) {
        holes.push({
          s0: s,
          s1: s + 0.55,
          y0: topAt(s) - 0.75,
          y1: topAt(s) + 2,
        });
      }
    }
    const open = i === first - 1 || i === last + 1;
    thickWall(
      b,
      ring[i],
      ring[j],
      inner[i],
      inner[j],
      floor - 2.5,
      topAt,
      holes,
      vary(stone, random, 0.06),
      open,
      drops.map((_, k) => (len * k) / (drops.length - 1)),
    );
  }

  // ---- the terraces behind it ---------------------------------------------
  const top = floor + J.terrace;
  for (const shape of J.terraces) {
    const pts = shape.map(at => {
      const p = spot(at);
      return new THREE.Vector3(p.x, top, p.z);
    });
    for (const face of THREE.ShapeUtils.triangulateShape(
      pts.map(p => new THREE.Vector2(p.x, p.z)),
      [],
    )) {
      b.tri(pts[face[0]], pts[face[1]], pts[face[2]], UP, grass);
      decks.tri(pts[face[0]], pts[face[1]], pts[face[2]], "grass");
    }
  }
  /** A length of wall between two spots inside, broken along the top. */
  const wall = (
    [from, to]: readonly [Spot, Spot],
    tall: number,
    thick: number,
    ragged = 0.4,
    openings: ReadonlyArray<readonly [number, number, number, number]> = [],
  ): void => {
    const [a, c] = [spot(from), spot(to)];
    const len = Math.hypot(c.x - a.x, c.z - a.z);
    const side = {
      x: (-(c.z - a.z) / len) * thick,
      z: ((c.x - a.x) / len) * thick,
    };
    const stops = Math.max(2, Math.round(len / 2.1));
    const drops = Array.from({length: stops + 1}, () => random() * ragged);
    thickWall(
      b,
      a,
      c,
      {x: a.x + side.x, z: a.z + side.z},
      {x: c.x + side.x, z: c.z + side.z},
      floor - 0.6,
      s => {
        const f = Math.min(stops - 0.001, (s / len) * stops);
        const k = Math.floor(f);
        return floor + tall - drops[k] - (drops[k + 1] - drops[k]) * (f - k);
      },
      openings.map(([s0, s1, y0, y1]) => ({
        s0,
        s1,
        y0: floor + y0,
        y1: floor + y1,
      })),
      vary(stone, random, 0.06),
      true,
      drops.map((_, k) => (len * k) / stops),
    );
  };
  for (const line of J.retaining) {
    wall(line, J.terrace + 0.22, 0.55, 0.1);
  }
  // Steps up to the one along the south-east.
  for (let k = 0; k < J.steps.count; k++) {
    const {at, wide} = J.steps;
    const up = (J.terrace * (k + 1)) / J.steps.count;
    const m = spot([at[0] + 0.36 * k, at[1]]);
    stoneBlock(
      b,
      m.x,
      floor - 0.2,
      m.z,
      -J.run[1],
      J.run[0],
      wide,
      0.4,
      up + 0.2,
      vary(stone, random, 0.05),
    );
    const tread = (s: number, t: number): THREE.Vector3 =>
      new THREE.Vector3(
        m.x - J.run[1] * s * (wide / 2) - J.run[0] * t * 0.2,
        floor + up,
        m.z + J.run[0] * s * (wide / 2) - J.run[1] * t * 0.2,
      );
    decks.quad(tread(-1, -1), tread(1, -1), tread(1, 1), tread(-1, 1));
  }

  // ---- the towers and the house -------------------------------------------
  for (const {ring: corners, ragged, tall} of J.towers) {
    ruinShell(
      b,
      g,
      corners.map(([x, z]) => ({x, z})),
      {...J.tower, height: tall, ragged},
      stone,
      random,
    );
  }
  for (const {line, tall, thick, ragged, openings} of J.house) {
    wall(line, tall, thick, ragged, openings);
  }
  for (const [p, q, wide, tall] of J.stacks) {
    const m = spot([p, q]);
    const c = vary(stone, random, 0.05);
    // Broad at the hearth, and stepped in above it.
    stoneBlock(
      b,
      m.x,
      floor - 0.4,
      m.z,
      -J.run[1],
      J.run[0],
      wide + 0.7,
      1.35,
      tall * 0.55,
      c,
    );
    stoneBlock(b, m.x, floor, m.z, -J.run[1], J.run[0], wide, 1.05, tall, c);
  }

  // ---- the gate -----------------------------------------------------------
  {
    const {edge, along, half, spring} = J.gate;
    const [a, c] = [ring[edge], ring[(edge + 1) % n]];
    const len = Math.hypot(c.x - a.x, c.z - a.z);
    const [ux, uz] = [(c.x - a.x) / len, (c.z - a.z) / len];
    // Out from the wall: away from the middle of the fort.
    const s = -uz * (a.x - middle.x) + ux * (a.z - middle.z) > 0 ? 1 : -1;
    const out = {x: -uz * s, y: 0, z: ux * s};
    const foot = floor - 0.1;
    const pale = new Paint(0xa9a69c, LAYER.concrete);
    const boards = new Paint(0x7d776a, LAYER.boards);
    for (const [way, back] of [
      [1, 0],
      [-1, J.wallThick],
    ] as const) {
      const arch = (r: number, proud: number, color: THREE.Color): void => {
        const at = (u: number, y: number): THREE.Vector3 =>
          new THREE.Vector3(
            a.x + ux * (along + u) + out.x * (way * proud - back),
            foot + y,
            a.z + uz * (along + u) + out.z * (way * proud - back),
          );
        const rim = [at(-r, 0)];
        for (let k = 0; k <= 10; k++) {
          const t = Math.PI * (1 - k / 10);
          rim.push(at(Math.cos(t) * r, spring + Math.sin(t) * r));
        }
        rim.push(at(r, 0));
        const heart = at(0, spring * 0.6);
        const face = {x: out.x * way, y: 0, z: out.z * way};
        for (let k = 0; k + 1 < rim.length; k++) {
          b.tri(heart, rim[k], rim[k + 1], face, color);
        }
      };
      arch(half + 0.32, 0.05, pale);
      arch(half, 0.09, boards);
    }
  }
  // A slab of concrete in the grass outside it.
  {
    const [p, q, long, wide] = J.slab;
    const m = spot([p, q]);
    const y = heightAt(g, m.x, m.z);
    stoneBlock(
      b,
      m.x,
      y - 0.4,
      m.z,
      -J.run[1],
      J.run[0],
      long,
      wide,
      0.5,
      new Paint(0x9d9a92, LAYER.concrete),
    );
  }

  // ---- bracken, and gorse in flower ---------------------------------------------------
  for (const {ring: around, many} of J.mounds) {
    const ps = around.map(c => c[0]);
    const qs = around.map(c => c[1]);
    const [p0, p1, q0, q1] = [
      Math.min(...ps),
      Math.max(...ps),
      Math.min(...qs),
      Math.max(...qs),
    ];
    // A mat of it, all humps, that comes down to the grass at the edges.
    const cell = 0.9;
    const across = Math.ceil((p1 - p0) / cell) + 2;
    const down = Math.ceil((q1 - q0) / cell) + 2;
    const mat: Array<THREE.Vector3> = [];
    for (let j = 0; j <= down; j++) {
      for (let i = 0; i <= across; i++) {
        const at: Spot = [p0 + (i - 1) * cell, q0 + (j - 1) * cell];
        const m = spot([
          at[0] + (random() - 0.5) * 0.4,
          at[1] + (random() - 0.5) * 0.4,
        ]);
        const up = inRing(around, ...at) ? 0.35 + random() * 0.45 : -0.3;
        mat.push(new THREE.Vector3(m.x, heightAt(g, m.x, m.z) + up, m.z));
      }
    }
    const brown = J.bracken.map(c => new Paint(c, LAYER.foliage));
    const n = new THREE.Vector3();
    const e = new THREE.Vector3();
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        const k = j * (across + 1) + i;
        const quad = [k, k + 1, k + across + 2, k + across + 1].map(
          o => mat[o],
        );
        const color = brown[Math.floor(random() * brown.length)];
        for (const [x, y, z] of [
          [quad[0], quad[1], quad[2]],
          [quad[0], quad[2], quad[3]],
        ]) {
          n.subVectors(y, x).cross(e.subVectors(z, x)).normalize();
          b.tri(x, y, z, n.y < 0 ? n.negate().clone() : n.clone(), color);
        }
      }
    }
    for (let k = 0; k < many;) {
      const at: Spot = [p0 + random() * (p1 - p0), q0 + random() * (q1 - q0)];
      if (!inRing(around, ...at)) {
        continue;
      }
      k++;
      const m = spot(at);
      const color = J.bracken[k % J.bracken.length];
      const y = heightAt(g, m.x, m.z) + 0.2;
      spiky(b, m.x, y, m.z, 0.8 + random() * 0.5, false, color, random);
    }
  }
  for (const [p, q, far, many] of J.gorse) {
    for (let k = 0; k < many * 2; k++) {
      const turn = random() * Math.PI * 2;
      const r = far * Math.sqrt(random());
      const m = spot([p + Math.cos(turn) * r, q + Math.sin(turn) * r]);
      const size = 0.55 + random() * 0.85;
      const y = heightAt(g, m.x, m.z) - 0.15;
      clipped(b, m.x, y, m.z, size, J.furze[k % J.furze.length], false);
      bunch(
        b,
        {x: m.x, y: y + size * 0.65, z: m.z},
        [size * 0.9, size * 0.75, size * 0.9],
        random,
        0.85,
        J.blossom,
      );
    }
  }
}
