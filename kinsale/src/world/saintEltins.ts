import * as THREE from "three";
import {SAINT_ELTINS} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {townMaterial, townPaint} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {lay} from "./easternKerb";
import {Spot, cut, slab} from "./headstones";
import {along, wallAlong} from "./planting";
import {ringDistance} from "./ring";
import {cypresses} from "./saintEltinsPlan";
import {placard} from "./signs";
import {solids} from "./solids";
import {stems} from "./stems";
import type {Streets} from "./streets";
import {drum, flowers} from "./trimmings";

// St Eltin's Cemetery, up Ardbrack road from the harbour: a wall in two curves
// with a gate in the middle of it, an avenue down to a tall wooden cross, and
// some hundreds of graves in rows, all looking a little south of east.
//
// The rows, the paths and how the graves are shared out are as they are from
// the air, and the kinds of stone as they are from the road and in people's
// photographs. Which grave has which is made up, and so is the writing: it is
// only lines. These are real people's families.

type Pair = readonly [number, number];
type Lie = (x: number, z: number) => number;

const E = SAINT_ELTINS;
const plain = (color: number): Paint => new Paint(color, LAYER.plain);
const stoneOf = (color: number): Paint => new Paint(color, LAYER.concrete);
const BLACK = plain(0x15171a);
const GOLD = plain(0xc2a14e);
const SILVER = plain(0xd5d8d8);
const INK = plain(0x55554f);

export function buildSaintEltins(streets: Streets): THREE.Group {
  const lie: Lie = streets.top;
  const group = new THREE.Group();

  const b = new MeshBuilder({cell: 90});
  b.bare(0.6);
  drawWall(b, lie);
  drawGates(b, lie);
  drawBanks(b, lie);
  drawKerb(b, lie);
  drawCross(b, lie);
  drawTrunks(b, lie);

  // Nobody ought to go hopping over headstones as they do over garden walls,
  // so these are not among the low walls: they are walked round.
  const g = new MeshBuilder({cell: 45, low: false, roofs: false});
  g.bare(0.35);
  drawGraves(g, lie);

  const floor = new MeshBuilder({castShadow: false, cell: 90});
  floor.bare(0.7);
  drawFloors(floor, lie);

  group.add(
    b.tiles(townMaterial()),
    g.tiles(townMaterial()),
    floor.tiles(townPaint()),
    ...signs(lie),
  );
  return group;
}

/** A strip between two spots, for `lay`. */
function strip(
  [ax, az]: Pair,
  [bx, bz]: Pair,
  wide: number,
): Array<readonly [number, number, number, number]> {
  const len = Math.hypot(bx - ax, bz - az);
  const nx = (-(bz - az) / len) * (wide / 2);
  const nz = ((bx - ax) / len) * (wide / 2);
  return [
    [ax - nx, az - nz, ax + nx, az + nz],
    [bx - nx, bz - nz, bx + nx, bz + nz],
  ];
}

/** How far a spot is from a line between two others. */
function off(x: number, z: number, [ax, az]: Pair, [bx, bz]: Pair): number {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(
    1,
    Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
  );
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

// ---- the ground ------------------------------------------------------------

function drawFloors(b: MeshBuilder, lie: Lie): void {
  const {apron, avenue, paths, walk, chippings, footway} = E;
  const tarmac = new Paint(E.tarmac, LAYER.tarmac);
  // The walls curve in from the road to the gate, and it is all one floor.
  const edge = [...[...apron.west].reverse(), ...apron.east];
  const [from, to] = apron.road;
  lay(
    b,
    edge.map(([x, z], k) => {
      const t = k / (edge.length - 1);
      return [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        x,
        z,
      ] as const;
    }),
    lie,
    new Paint(apron.tarmac, LAYER.tarmac),
    {piece: 1.5, proud: 0.035},
  );
  const flat = {piece: 2, proud: 0.03};
  lay(b, strip(avenue.from, avenue.to, avenue.wide), lie, tarmac, flat);
  for (const [x0, z0, x1, z1, wide] of paths) {
    lay(b, strip([x0, z0], [x1, z1], wide), lie, tarmac, {
      piece: 2,
      proud: 0.024,
    });
  }
  const {line} = footway;
  for (let k = 0; k + 1 < line.length; k++) {
    lay(b, strip(line[k], line[k + 1], footway.wide), lie, tarmac, {
      piece: 1.5,
      proud: 0.02 + k * 0.004,
    });
  }
  const concrete = new Paint(walk.concrete, LAYER.concrete);
  lay(b, strip(walk.from, walk.to, walk.wide), lie, concrete, flat);
  const [a, c, d, e, f] = walk.fan;
  lay(
    b,
    [
      [...f, ...a],
      [...e, ...c],
    ],
    lie,
    concrete,
    {piece: 2, proud: 0.045},
  );
  lay(
    b,
    [
      [...e, ...c],
      [...e, ...d],
    ],
    lie,
    concrete,
    {piece: 2, proud: 0.045},
  );
  const [x0, z0, x1, z1, wide] = chippings;
  lay(
    b,
    strip([x0, z0], [x1, z1], wide),
    lie,
    new Paint(E.graves.beds[0][0], LAYER.gravel),
    flat,
  );
}

/** Pale kerbs down both sides of the avenue, open where the paths meet it. */
function drawKerb(b: MeshBuilder, lie: Lie): void {
  const {from, to, wide, kerb} = E.avenue;
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [dx, dz] = [(to[0] - from[0]) / len, (to[1] - from[1]) / len];
  const paint = stoneOf(kerb.color);
  for (const side of [-1, 1]) {
    for (let s = 2.5; s < len - 2; s += 1) {
      const o = (side * (wide + kerb.wide)) / 2;
      const x = from[0] + dx * (s + 0.5) - dz * o;
      const z = from[1] + dz * (s + 0.5) + dx * o;
      if (
        E.paths.some(
          ([px, pz, qx, qz, w]) => off(x, z, [px, pz], [qx, qz]) < w / 2 + 0.4,
        )
      ) {
        continue;
      }
      const y = lie(x, z);
      b.box(x, y - 0.2, z, dx, dz, 0.99, kerb.wide, kerb.tall + 0.2, paint);
    }
  }
}

// ---- the front -------------------------------------------------------------

function drawWall(b: MeshBuilder, lie: Lie): void {
  const {tall, thick, stone, cap} = E.wall;
  const {every, wide} = E.capping;
  const [low, high] = E.capping.tall;
  const random = rng(1884);
  const face = new Paint(stone, LAYER.stacked);
  const lichen = new Paint(cap, LAYER.rock);
  for (const line of [E.apron.west, E.apron.east, E.stub]) {
    wallAlong(b, line, lie, tall, thick, face, null);
    along(line, every, lie, (p, q) => {
      const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const x = (p.x + q.x) / 2;
      const z = (p.z + q.z) / 2;
      // On edge and across the wall, no two the same.
      b.box(
        x,
        p.y + tall - 0.03,
        z,
        (q.x - p.x) / len + (random() - 0.5) * 0.3,
        (q.z - p.z) / len + (random() - 0.5) * 0.3,
        wide * (0.7 + random() * 0.6),
        thick * (0.75 + random() * 0.3),
        low + random() * (high - low),
        vary(lichen, random, 0.2),
      );
    });
  }
}

/** Something square that is narrower at the top than at the bottom. */
function taper(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  [ux, uz]: Pair,
  [w0, t0]: Pair,
  [w1, t1]: Pair,
  tall: number,
  color: THREE.Color,
): void {
  const at = (s: number, t: number, up: 0 | 1): THREE.Vector3 => {
    const w = (up ? w1 : w0) / 2;
    const d = (up ? t1 : t0) / 2;
    return new THREE.Vector3(
      x + ux * s * w - uz * t * d,
      y + up * tall,
      z + uz * s * w + ux * t * d,
    );
  };
  const side = (s0: number, t0_: number, s1: number, t1_: number): void => {
    const [s, t] = [(s0 + s1) / 2, (t0_ + t1_) / 2];
    b.quad(
      at(s0, t0_, 0),
      at(s1, t1_, 0),
      at(s1, t1_, 1),
      at(s0, t0_, 1),
      {x: ux * s - uz * t, y: 0.06, z: uz * s + ux * t},
      color,
    );
  };
  side(-1, -1, 1, -1);
  side(1, -1, 1, 1);
  side(1, 1, -1, 1);
  side(-1, 1, -1, -1);
  b.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), UP, color);
}

function drawGates(b: MeshBuilder, lie: Lie): void {
  const {pillars: P, gate: G, posts: S} = E;
  const [left, right] = P.at;
  const wide = Math.hypot(right[0] - left[0], right[1] - left[1]);
  const u: Pair = [(right[0] - left[0]) / wide, (right[1] - left[1]) / wide];
  const random = rng(47);
  const dressed = new Paint(P.stone, LAYER.concrete);
  for (const [x, z] of P.at) {
    const y = lie(x, z);
    b.box(x, y - 0.8, z, u[0], u[1], P.base, P.base, 0.8, dressed);
    const each = P.tall / P.courses;
    for (let k = 0; k < P.courses; k++) {
      const w = P.base + ((P.top - P.base) * k) / P.courses;
      const n = P.base + ((P.top - P.base) * (k + 0.96)) / P.courses;
      const paint = vary(dressed, random, 0.13);
      taper(b, x, y + each * k, z, u, [w, w], [n, n], each * 0.96, paint);
      // The joint, set back a finger's width.
      b.box(
        x,
        y + each * (k + 0.96),
        z,
        u[0],
        u[1],
        n - 0.03,
        n - 0.03,
        each * 0.05,
        dressed,
      );
    }
    const t = P.top;
    taper(b, x, y + P.tall, z, u, [t, t], [t * 0.5, t * 0.5], 0.1, dressed);
    harden(x, z, u, P.base, P.base, y + P.tall);
  }
  // Two leaves, shut, with long bars and short ones between.
  const steel = plain(G.steel);
  const y = Math.max(lie(...left), lie(...right)) + 0.05;
  leaf(b, left, u, P.base / 2 + 0.04, wide / 2 - 0.02, y, steel);
  leaf(b, left, u, wide / 2 + 0.02, wide - P.base / 2 - 0.04, y, steel);

  const rubble = new Paint(S.stone, LAYER.stacked);
  const cap = new Paint(S.cap, LAYER.rock);
  S.at.forEach(([x, z], k) => {
    const foot = lie(x, z);
    const way: Pair = k === 2 ? NAMED : [-u[1], u[0]];
    b.box(
      x,
      foot - 0.8,
      z,
      way[0],
      way[1],
      S.wide,
      S.wide,
      S.tall + 0.8,
      rubble,
    );
    taper(
      b,
      x,
      foot + S.tall,
      z,
      way,
      [S.wide + 0.06, S.wide + 0.06],
      [S.wide * 0.55, S.wide * 0.55],
      0.12,
      cap,
    );
    harden(x, z, way, S.wide, S.wide, foot + S.tall);
  });
  // The small gate stands open, back against the wall inside.
  const [near] = S.at;
  const hinge: Pair = [near[0] - S.wide / 2 - 0.03, near[1] - 0.25];
  leaf(b, hinge, [-0.86, 0.51], 0, 1.1, lie(...hinge) + 0.05, steel);
}

/** The way the post with the name on it looks: over at whoever is coming up
 *  from the town. */
const NAMED: Pair = [-0.655, -0.755];

/** One leaf of a gate: `from` and `to` are metres along from a spot. */
function leaf(
  b: MeshBuilder,
  [x, z]: Pair,
  [ux, uz]: Pair,
  from: number,
  to: number,
  y: number,
  steel: THREE.Color,
): void {
  const {tall, short, every, bar} = E.gate;
  const rail = (up: number): void => {
    const m = (from + to) / 2;
    b.box(x + ux * m, y + up, z + uz * m, ux, uz, to - from, bar, 0.04, steel);
  };
  rail(0.06);
  rail(short - 0.12);
  rail(tall - 0.16);
  const many = Math.round((to - from) / every);
  for (let k = 0; k <= many; k++) {
    const s = from + ((to - from) * k) / many;
    const thick = k === 0 || k === many ? bar * 2 : bar;
    const high = k % 2 === 0 ? tall : short;
    b.box(x + ux * s, y, z + uz * s, ux, uz, thick, thick, high, steel);
  }
}

/** Long grass over an old bank, a bit different everywhere along it. */
function drawBanks(b: MeshBuilder, lie: Lie): void {
  const {tall, wide, flat, grass, straw} = E.bank;
  const random = rng(911);
  const green = new Paint(grass, LAYER.grass);
  const dry = new Paint(straw, LAYER.grass);
  for (const line of E.banks) {
    let last: Array<THREE.Vector3> | null = null;
    let n = {x: 0, z: 0};
    const across = (p: THREE.Vector3, end: boolean): Array<THREE.Vector3> => {
      const h = end ? 0.05 : tall * (0.8 + random() * 0.4);
      const at = (o: number, up: number): THREE.Vector3 => {
        const x = p.x + n.x * o;
        const z = p.z + n.z * o;
        return new THREE.Vector3(x, lie(x, z) + up, z);
      };
      return [
        at(-wide / 2, -0.15),
        at(-flat / 2 - 0.35, h * (0.6 + random() * 0.15)),
        at(-flat / 2 + 0.1, h),
        at(flat / 2, h * (0.9 + random() * 0.15)),
        at(wide / 2, -0.15),
      ];
    };
    const [e0, e1] = [line[0], line[line.length - 1]];
    const ends = (p: THREE.Vector3): boolean =>
      [e0, e1].some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 0.01);
    along(line, 1.3, lie, (p, q) => {
      const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      n = {x: -(q.z - p.z) / len, z: (q.x - p.x) / len};
      const from: Array<THREE.Vector3> = last ?? across(p, ends(p));
      const to = across(q, ends(q));
      for (let k = 0; k + 1 < from.length; k++) {
        const paint = vary(random() < 0.3 ? dry : green, random, 0.14);
        const up = new THREE.Vector3()
          .subVectors(to[k], from[k])
          .cross(new THREE.Vector3().subVectors(from[k + 1], from[k]));
        if (up.y < 0) {
          up.negate();
        }
        b.quad(from[k], to[k], to[k + 1], from[k + 1], up.normalize(), paint);
        tufts(b, from[k], to[k + 1], random, paint);
      }
      last = to;
    });
  }
}

/** Blades standing up out of a bank, so that it has no hard edge. */
function tufts(
  b: MeshBuilder,
  p: THREE.Vector3,
  q: THREE.Vector3,
  random: () => number,
  paint: THREE.Color,
): void {
  // A blade stands on end, so it gets less of the sun than the bank does.
  const blade = paint.clone().multiplyScalar(1.9);
  for (let k = 0; k < 12; k++) {
    const m = p.clone().lerp(q, random());
    m.x += (random() - 0.5) * 0.7;
    m.z += (random() - 0.5) * 0.4;
    const a = random() * Math.PI;
    const s = 0.025 + random() * 0.03;
    const [ux, uz] = [Math.cos(a) * s, Math.sin(a) * s];
    const tip = {
      x: m.x + (random() - 0.5) * 0.4,
      y: m.y + 0.14 + random() * random() * 0.6,
      z: m.z + (random() - 0.5) * 0.4,
    };
    const foot = m.y - 0.1;
    // Both sides of it.
    for (const w of [-1, 1]) {
      b.tri(
        {x: m.x - ux * w, y: foot, z: m.z - uz * w},
        {x: m.x + ux * w, y: foot, z: m.z + uz * w},
        tip,
        {x: -uz * w, y: 0.02, z: ux * w},
        blade,
      );
    }
  }
}

// ---- what stands on its own ------------------------------------------------

function drawCross(b: MeshBuilder, lie: Lie): void {
  const {at, tall, arms, thick, mound, timber, stone} = E.cross;
  const [x, z] = at;
  const y = lie(x, z);
  const random = rng(33);
  const {avenue} = E;
  const len = Math.hypot(
    avenue.to[0] - avenue.from[0],
    avenue.to[1] - avenue.from[1],
  );
  // Its arms are across the end of the avenue.
  const ux = -(avenue.to[1] - avenue.from[1]) / len;
  const uz = (avenue.to[0] - avenue.from[0]) / len;
  const wood = new Paint(timber, LAYER.planks);
  b.box(x, y, z, ux, uz, thick, thick, tall, wood);
  b.box(x, y + tall * 0.74, z, ux, uz, arms, thick * 0.9, thick, wood);
  // A heap of field stones, wide at the bottom.
  const rock = new Paint(stone, LAYER.rock);
  const rings = 5;
  for (let k = 0; k < rings; k++) {
    const r = (mound.wide / 2) * (1 - (k / rings) * 0.72);
    const up = (mound.tall * k) / rings;
    const many = Math.max(4, Math.round((r * 6.3) / 0.36));
    for (let s = 0; s < many; s++) {
      const a = ((s + (k % 2) / 2) / many) * Math.PI * 2 + random() * 0.2;
      b.box(
        x + Math.cos(a) * r * 0.82,
        y + up - 0.1,
        z + Math.sin(a) * r * 0.82,
        -Math.sin(a) + (random() - 0.5) * 0.3,
        Math.cos(a),
        0.3 + random() * 0.14,
        0.34 + random() * 0.1,
        0.26 + random() * 0.1,
        vary(rock, random, 0.22),
      );
    }
  }
  b.box(x, y, z, ux, uz, 0.5, 0.5, mound.tall, rock);
  stems.add(x, z, mound.wide / 2);
}

function drawTrunks(b: MeshBuilder, lie: Lie): void {
  const {trunk, girth, bark} = E.cypresses;
  const random = rng(1890);
  const paint = new Paint(bark, LAYER.bark);
  for (const [x, z] of cypresses()) {
    const r = girth * (0.8 + random() * 0.5);
    const y = lie(x, z);
    const color = vary(paint, random, 0.15);
    drum(b, x, y - 0.2, z, r * 1.25, r * 0.8, trunk + 1.4, 6, color, null);
    stems.add(x, z, r);
  }
}

/** Keeps people from walking through a square thing. The camera pays it no
 *  heed, or it would jump about all the way down a row of them. */
function harden(
  x: number,
  z: number,
  [ux, uz]: Pair,
  wide: number,
  deep: number,
  top: number,
): void {
  const ring = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([s, t]) => ({
    x: x + (ux * s * wide) / 2 - (uz * t * deep) / 2,
    z: z + (uz * s * wide) / 2 + (ux * t * deep) / 2,
  }));
  solids.add(ring, top, Infinity, {slim: true});
}

// ---- the graves ------------------------------------------------------------

/** One grave: the middle of the head of it, and how wide. */
interface Plot {
  x: number;
  y: number;
  z: number;
  wide: number;
  /** How likely it is to be a new one, 0..1. */
  fresh: number;
}

/** Every place there is a grave, row by row. */
export function plots(lie: Lie, random: () => number): Array<Plot> {
  const G = E.graves;
  const ring = G.within.flat();
  const [dx, dz] = G.down;
  const [mx, mz] = G.middle;
  const spot = (u: number, v: number): Pair => [
    mx + dx * u - dz * v,
    mz + dz * u + dx * v,
  ];
  const ways: Array<readonly [Pair, Pair, number]> = [
    [E.avenue.from, E.avenue.to, E.avenue.wide / 2 + E.avenue.kerb.wide],
    ...E.paths.map(
      ([ax, az, bx, bz, w]) => [[ax, az], [bx, bz], w / 2] as const,
    ),
    [E.walk.from, E.walk.to, E.walk.wide / 2],
    [E.cross.at, E.walk.fan[3], 2.2],
    ...E.footway.line
      .slice(1)
      .map((p, k) => [E.footway.line[k], p, E.footway.wide / 2] as const),
    [
      [E.chippings[0], E.chippings[1]],
      [E.chippings[2], E.chippings[3]],
      E.chippings[4] / 2,
    ],
  ];
  const clear = ([x, z]: Pair): boolean =>
    ringDistance(ring, x, z) === 0 &&
    G.within.every(
      (p, k) => off(x, z, p, G.within[(k + 1) % G.within.length]) > G.edge,
    ) &&
    ways.every(([a, c, half]) => off(x, z, a, c) > half + G.path);
  const fits = (u: number, v: number, wide: number): boolean => {
    for (const s of [0, 0.5, 1]) {
      for (const t of [0, 0.5, 1]) {
        if (!clear(spot(u + G.long * s, v + wide * t))) {
          return false;
        }
      }
    }
    return true;
  };
  const out: Array<Plot> = [];
  for (let row = -40; row <= 24; row++) {
    const u = row * G.rows + 0.4;
    let v = -70 + random();
    while (v < 60) {
      let pick = random();
      const wide = (G.widths.find(([, share]) => (pick -= share) < 0) ??
        G.widths[0])[0];
      if (!fits(u, v, wide)) {
        v += 0.3;
        continue;
      }
      if (random() < G.taken) {
        const [x, z] = spot(u, v + wide / 2);
        const west = -row - G.newer[0];
        const fresh =
          v > -4
            ? THREE.MathUtils.clamp(west / (G.newer[1] - G.newer[0]), 0.12, 0.9)
            : 0.14;
        out.push({x, y: lie(x, z), z, wide, fresh});
      }
      v += wide + G.apart[0] + random() * (G.apart[1] - G.apart[0]);
    }
  }
  return out;
}

function drawGraves(b: MeshBuilder, lie: Lie): void {
  const G = E.graves;
  const random = rng(1886);
  const [dx, dz] = G.down;
  /** To the right of somebody looking at the front of a stone. */
  const across: Pair = [dz, -dx];
  const pick = <T>(from: ReadonlyArray<T>): T =>
    from[Math.floor(random() * from.length)];
  for (const plot of plots(lie, random)) {
    const {x, y, z, wide} = plot;
    const kerb = vary(stoneOf(pick(G.kerbs)), random, 0.12);
    const up = G.kerb.tall[0] + random() * (G.kerb.tall[1] - G.kerb.tall[0]);
    bed(b, plot, up, kerb, lie, random);

    const fresh = random() < plot.fresh;
    const color = vary(
      fresh ? plain(pick(G.fresh)) : stoneOf(pick(G.old)),
      random,
      fresh ? 0.06 : 0.14,
    );
    // Just in from the kerb at the head of it.
    const at = {x: x + dx * 0.24, y: y + 0.02, z: z + dz * 0.24};
    const [w, h] =
      !fresh && random() < G.crosses
        ? cross(b, at, color, random)
        : fresh
          ? modern(b, at, wide, color, random)
          : old(b, at, wide, color, random);
    harden(at.x, at.z, across, w, 0.4, y + h);

    // Another stone beside the first, on a wide one.
    if (wide > 2 && !fresh && random() < 0.3) {
      const o = wide * 0.3;
      const side = {x: at.x + across[0] * o, y: at.y, z: at.z + across[1] * o};
      const [sw, sh] = old(b, side, 1, color, random);
      harden(side.x, side.z, across, sw, 0.4, y + sh);
    }

    if (random() < G.flowers) {
      const s = 0.55 + random() * 0.9;
      const o = (random() - 0.5) * (wide - 0.6);
      const px = x + dx * s + across[0] * o;
      const pz = z + dz * s + across[1] * o;
      const pot = random() < 0.6;
      if (pot) {
        const paint = plain(pick(G.pots));
        drum(b, px, y + 0.03, pz, 0.1, 0.14, 0.22, 7, paint, null);
      }
      const top = {x: px, y: y + (pot ? 0.27 : 0.12), z: pz};
      const out = {x: dx, z: dz};
      flowers(b, top, {x: across[0], z: across[1]}, out, 0.3, random);
    } else if (random() < 0.05) {
      // A little yellow-green cypress, as many people plant.
      const s = 0.5 + random() * 0.5;
      const leaf = new Paint(pick([0x7f9440, 0x41603a]), LAYER.foliage);
      const o = (random() < 0.5 ? -1 : 1) * (wide / 2 - 0.3);
      const px = x + dx * s + across[0] * o;
      const pz = z + dz * s + across[1] * o;
      drum(b, px, y, pz, 0.2, 0.03, 0.6 + random() * 0.4, 7, leaf, null);
    }
  }
}

/** The kerb round a grave, and what is laid inside it. */
function bed(
  b: MeshBuilder,
  {x, z, wide}: Plot,
  up: number,
  kerb: THREE.Color,
  lie: Lie,
  random: () => number,
): void {
  const G = E.graves;
  const [dx, dz] = G.down;
  const at = (s: number, t: number, h: number): THREE.Vector3 => {
    const px = x + dx * s - dz * t;
    const pz = z + dz * s + dx * t;
    return new THREE.Vector3(px, lie(px, pz) + h, pz);
  };
  let share = random();
  const [tint, , made] = G.beds.find(([, s]) => (share -= s) < 0) ?? G.beds[0];
  const {thick} = G.kerb;
  const half = wide / 2;
  const [L, i] = [G.long, thick];
  const fill = made === "grass" ? 0.04 : up - 0.045;
  // Grass with no kerb round it: one or two in every row have not got one.
  const bare = made === "grass" && random() < 0.35;
  b.quad(
    at(i, i - half, fill),
    at(L - i, i - half, fill),
    at(L - i, half - i, fill),
    at(i, half - i, fill),
    UP,
    vary(new Paint(tint, LAYER[made]), random, 0.12),
  );
  if (bare) {
    return;
  }
  const outer: Array<Spot> = [
    [0, -half],
    [L, -half],
    [L, half],
    [0, half],
  ];
  const inner: Array<Spot> = [
    [i, i - half],
    [L - i, i - half],
    [L - i, half - i],
    [i, half - i],
  ];
  // Out from each side in turn.
  const outs = [
    {x: dz, y: 0, z: -dx},
    {x: dx, y: 0, z: dz},
    {x: -dz, y: 0, z: dx},
    {x: -dx, y: 0, z: -dz},
  ];
  outs.forEach((n, k) => {
    const [a, c] = [outer[k], outer[(k + 1) % 4]];
    const [e, f] = [inner[k], inner[(k + 1) % 4]];
    b.quad(
      at(...a, -0.15),
      at(...c, -0.15),
      at(...c, up),
      at(...a, up),
      n,
      kerb,
    );
    b.quad(at(...a, up), at(...c, up), at(...f, up), at(...e, up), UP, kerb);
    const back = {x: -n.x, y: 0, z: -n.z};
    b.quad(
      at(...e, fill),
      at(...f, fill),
      at(...f, up),
      at(...e, up),
      back,
      kerb,
    );
  });
}

type At = {x: number; y: number; z: number};
const TURN = Math.atan2(E.graves.down[1], E.graves.down[0]);

/** A block under a stone or a cross: how wide, how deep and how tall. */
function plinth(
  b: MeshBuilder,
  {x, y, z}: At,
  [wide, deep, tall]: readonly [number, number, number],
  up: number,
  color: THREE.Color,
): void {
  const [dx, dz] = E.graves.down;
  b.box(x, y + up, z, -dz, dx, wide, deep, tall, color);
}

/** Lines of writing on the front of a stone, too small to read. */
function writing(
  b: MeshBuilder,
  {x, y, z}: At,
  out: number,
  half: number,
  [from, to]: Pair,
  ink: THREE.Color,
  random: () => number,
): void {
  const [dx, dz] = E.graves.down;
  const [ux, uz] = [-dz, dx];
  const line = (o: number, h: number, w: number, tall: number): void => {
    const at = (s: number, up: number): At => ({
      x: x + dx * out + ux * (o + s * w),
      y: y + h + up,
      z: z + dz * out + uz * (o + s * w),
    });
    b.quad(
      at(-1, 0),
      at(1, 0),
      at(1, tall),
      at(-1, tall),
      {x: dx, y: 0, z: dz},
      ink,
    );
  };
  // A small cross, and then a name in bigger letters every few lines.
  line(0, to - 0.02, 0.012, 0.15);
  line(0, to + 0.075, 0.045, 0.022);
  let k = 0;
  for (let h = to - 0.13; h > from; h -= 0.085, k++) {
    const big = k % 3 === 1;
    const w = half * (big ? 0.62 : 0.4 + random() * 0.32);
    line(0, h, w, big ? 0.042 : 0.024);
  }
}

/** Limestone or marble: a slab on a block, some of them with a cross on top.
 *  Each of these gives back how wide it is and how tall. */
function old(
  b: MeshBuilder,
  at: At,
  wide: number,
  color: THREE.Color,
  random: () => number,
): Pair {
  const half = Math.min(wide * 0.36, 0.3 + random() * 0.14);
  const tall = 0.75 + random() * 0.85;
  const thick = 0.1 + random() * 0.05;
  const lean = random() < 0.25 ? (random() - 0.5) * 0.09 : 0;
  const foot = 0.2 + random() * 0.14;
  plinth(b, at, [half * 2 + 0.24, 0.36, foot + 0.2], -0.2, color);
  const stand = {...at, y: at.y + foot};
  const kind = Math.floor(random() * 5);
  // The last is steep and narrow, with shoulders: the white marble ones.
  const shape: Array<Spot> =
    kind < 4 ? cut(kind, half, tall) : gothic(half, tall);
  slab(b, at.x, stand.y, at.z, TURN, lean, shape, thick, color, -0.09);
  if (lean === 0 && random() < 0.75) {
    const reach: Pair = [tall * 0.16, tall - half * 1.05];
    writing(b, stand, thick / 2 + 0.006, half, reach, INK, random);
  }
  let top = foot + tall;
  if (kind === 4 || (kind === 2 && random() < 0.6)) {
    // A little cross standing on the point.
    const h = 0.3 + random() * 0.12;
    plinth(b, at, [0.07, 0.07, h], top - 0.05, color);
    plinth(b, at, [h * 0.7, 0.07, 0.07], top + h * 0.45, color);
    top += h;
  }
  return [half * 2 + 0.2, top];
}

/** Sides that lean in and then sweep up to a point. */
function gothic(half: number, tall: number): Array<Spot> {
  const side: Array<Spot> = [
    [half, -0.1],
    [half * 0.94, tall * 0.6],
    [half * 0.86, tall * 0.72],
    [half * 0.6, tall * 0.84],
    [half * 0.24, tall * 0.94],
    [half * 0.12, tall],
  ];
  const other = [...side].reverse().map(([u, h]): Spot => [-u, h]);
  return [...side, ...other];
}

/** Polished stone, wider than it is tall as often as not, on a block with the
 *  family's name on it. */
function modern(
  b: MeshBuilder,
  at: At,
  wide: number,
  color: THREE.Color,
  random: () => number,
): Pair {
  const half = Math.min(wide * 0.4, 0.36 + random() * 0.18);
  const tall = 0.72 + random() * 0.3;
  const thick = 0.1;
  const dark = color.r + color.g + color.b < 0.5;
  const ink = dark ? (random() < 0.65 ? GOLD : SILVER) : BLACK;
  const foot = 0.24;
  plinth(b, at, [half * 2 + 0.3, 0.38, foot + 0.2], -0.2, color);
  // The family's name, along the front of the block.
  const [dx, dz] = E.graves.down;
  const name = half * (0.45 + random() * 0.3);
  b.box(
    at.x + dx * 0.19,
    at.y + foot * 0.36,
    at.z + dz * 0.19,
    -dz,
    dx,
    name * 2,
    0.012,
    0.075,
    ink,
  );
  const stand = {...at, y: at.y + foot};
  const kind = random();
  const rise = half * 0.3;
  const side: Array<Spot> =
    kind < 0.4
      ? // A low wave up to the middle.
        [
          [half, -0.05],
          [half * 1.03, tall - rise],
          [half * 0.7, tall - rise * 0.85],
          [half * 0.35, tall - rise * 0.25],
          [0, tall],
        ]
      : kind < 0.75
        ? // One long curve.
          [
            [half * 0.94, -0.05],
            [half, tall - rise],
            [half * 0.75, tall - rise * 0.5],
            [half * 0.4, tall - rise * 0.12],
            [0, tall],
          ]
        : // Square.
          [
            [half, -0.05],
            [half, tall - 0.03],
            [half - 0.03, tall],
            [0, tall],
          ];
  const other = side
    .slice(0, -1)
    .reverse()
    .map(([u, h]): Spot => [-u, h]);
  // Filled in from the foot of it, down in the block.
  slab(
    b,
    at.x,
    stand.y,
    at.z,
    TURN,
    0,
    [...side, ...other],
    thick,
    color,
    -0.04,
  );
  const reach: Pair = [tall * 0.2, tall - rise - 0.14];
  writing(b, stand, thick / 2 + 0.006, half, reach, ink, random);
  let w = half * 2 + 0.3;
  if (random() < 0.24) {
    // Between two white posts.
    const white = stoneOf(0xe9e7e0);
    for (const s of [-1, 1]) {
      const o = s * (half + 0.09);
      const post = {x: at.x - dz * o, y: at.y, z: at.z + dx * o};
      plinth(b, post, [0.14, 0.18, foot + tall + 0.06], 0, white);
    }
    w += 0.1;
  }
  return [w, foot + tall];
}

/** A tall cross on steps, most of them with a ring to it. */
function cross(
  b: MeshBuilder,
  at: At,
  color: THREE.Color,
  random: () => number,
): Pair {
  const [low, high] = E.graves.crossTall;
  const tall = low + random() * random() * (high - low);
  const big = tall / 2.4;
  plinth(b, at, [0.95 * big, 0.62 * big, 0.45], -0.2, color);
  const step = 0.42 * big;
  const [dx, dz] = E.graves.down;
  taper(
    b,
    at.x,
    at.y + 0.25,
    at.z,
    [-dz, dx],
    [0.7 * big, 0.46 * big],
    [0.54 * big, 0.36 * big],
    step,
    color,
  );
  const foot = 0.25 + step;
  const h = tall - foot;
  const mid = h - 0.34 * big;
  const t = 0.115 * big;
  const arm = 0.33 * big;
  const thick = 0.15 * big;
  slab(
    b,
    at.x,
    at.y + foot,
    at.z,
    TURN,
    0,
    [
      [t * 1.35, 0],
      [t * 0.95, mid - t * 0.8],
      [arm, mid - t],
      [arm, mid + t],
      [t * 0.85, mid + t * 0.8],
      [t, h],
      [-t, h],
      [-t * 0.85, mid + t * 0.8],
      [-arm, mid + t],
      [-arm, mid - t],
      [-t * 0.95, mid - t * 0.8],
      [-t * 1.35, 0],
      [t * 1.35, 0],
    ],
    thick,
    color,
    mid,
  );
  if (random() < 0.62) {
    hoop(
      b,
      {...at, y: at.y + foot + mid},
      arm * 0.78,
      t * 0.5,
      thick * 0.6,
      color,
    );
  }
  return [0.95 * big, tall];
}

/** The ring of a Celtic cross. */
function hoop(
  b: MeshBuilder,
  {x, y, z}: At,
  r: number,
  wide: number,
  thick: number,
  color: THREE.Color,
): void {
  const [dx, dz] = E.graves.down;
  const at = (a: number, far: number, t: number): THREE.Vector3 =>
    new THREE.Vector3(
      x - dz * Math.cos(a) * far + dx * t,
      y + Math.sin(a) * far,
      z + dx * Math.cos(a) * far + dz * t,
    );
  const [i, o, h] = [r - wide / 2, r + wide / 2, thick / 2];
  const many = 12;
  for (let k = 0; k < many; k++) {
    const [a, c] = [k, k + 1].map(n => (n / many) * Math.PI * 2);
    for (const s of [-1, 1]) {
      const n = {x: dx * s, y: 0, z: dz * s};
      b.quad(
        at(a, i, h * s),
        at(a, o, h * s),
        at(c, o, h * s),
        at(c, i, h * s),
        n,
        color,
      );
    }
    const m = (a + c) / 2;
    const n = {x: -dz * Math.cos(m), y: Math.sin(m), z: dx * Math.cos(m)};
    b.quad(at(a, o, -h), at(a, o, h), at(c, o, h), at(c, o, -h), n, color);
    const back = {x: -n.x, y: -n.y, z: -n.z};
    b.quad(at(a, i, -h), at(a, i, h), at(c, i, h), at(c, i, -h), back, color);
  }
}

// ---- what can be read ------------------------------------------------------

function signs(lie: Lie): Array<THREE.Mesh> {
  const {posts: S, pillars: P} = E;
  const [nx, nz] = S.at[2];
  const half = S.wide / 2 + 0.012;
  // Cut into a smooth stone, and the letters painted black.
  const name = placard(
    new THREE.Vector3(
      nx + NAMED[0] * half,
      lie(nx, nz) + S.tall * 0.72,
      nz + NAMED[1] * half,
    ),
    {x: NAMED[0], z: NAMED[1]},
    0.68,
    0.17,
    [512, 128],
    (c, w, h) => {
      c.fillStyle = "#8d8f8c";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#6d6f6c";
      c.lineWidth = 6;
      c.strokeRect(3, 3, w - 6, h - 6);
      c.fillStyle = "#1f2122";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "600 50px Georgia, serif";
      c.fillText(E.name.toUpperCase(), w / 2, h / 2 + 3, w * 0.9);
    },
    {roughness: 0.9},
  );
  // A notice on the pillar, and the one on the gate about dogs.
  const [[lx, lz], [rx, rz]] = P.at;
  const wide = Math.hypot(rx - lx, rz - lz);
  const out = {x: (rz - lz) / wide, z: -(rx - lx) / wide};
  const on = P.base / 2 - 0.03;
  const notice = placard(
    new THREE.Vector3(rx + out.x * on, lie(rx, rz) + 1.42, rz + out.z * on),
    out,
    0.2,
    0.32,
    [128, 205],
    (c, w, h) => {
      c.fillStyle = "#f2f2ee";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#4a4d50";
      for (let y = 26; y < h - 14; y += 15) {
        c.fillRect(14, y, (w - 28) * (0.6 + 0.4 * Math.abs(Math.sin(y))), 5);
      }
    },
  );
  const t = 0.68;
  const dogs = placard(
    new THREE.Vector3(
      lx + (rx - lx) * t + out.x * 0.03,
      lie(rx, rz) + 1.02,
      lz + (rz - lz) * t + out.z * 0.03,
    ),
    out,
    0.42,
    0.3,
    [210, 150],
    (c, w, h) => {
      c.fillStyle = "#f4f4f1";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#1c1d1f";
      // A dog, from the side: body, head, tail and four legs.
      c.fillRect(74, 66, 58, 20);
      c.fillRect(124, 50, 24, 20);
      c.fillRect(66, 52, 8, 22);
      for (const x of [76, 88, 114, 125]) {
        c.fillRect(x, 82, 7, 24);
      }
      c.strokeStyle = "#c8232b";
      c.lineWidth = 11;
      c.beginPath();
      c.arc(w / 2, h / 2, 58, 0, Math.PI * 2);
      c.moveTo(w / 2 - 41, h / 2 - 41);
      c.lineTo(w / 2 + 41, h / 2 + 41);
      c.stroke();
    },
  );
  return [name, notice, dogs];
}
