import * as THREE from "three";
import {BALLINACUBBY, STREET} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {townMaterial, townPaint} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {casement} from "./frame";
import {slab, wallBetween} from "./openings";
import {along, wallAlong} from "./planting";
import {solids} from "./solids";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Ballinacubby Estate. The houses there have their backs to the road, and what
// is seen from it is their yards: walls as high as a man, each the colour of
// the house behind, with a gate, and a shed built into it under one slope of
// tiles. Between them are kerbs, grass and places to park, and next to no
// footpaths. Off Street View, October 2025.

type Spot = readonly [number, number];

/** How far down everything goes, so no slope shows under it. */
const DEEP = 0.8;

export function inEstate(x: number, z: number): boolean {
  const [x0, z0, x1, z1] = BALLINACUBBY.within;
  return x > x0 && x < x1 && z > z0 && z < z1;
}

export function buildBallinacubby(streets: Streets): THREE.Group {
  const B = BALLINACUBBY;
  const b = new MeshBuilder({cell: 80});
  b.bare(0.4);
  const random = rng(1979);
  const lie = (x: number, z: number): number => streets.top(x, z);
  const tiles = new Paint(0x5a5250, LAYER.slate);
  const dark = new THREE.Color(0x33363a);

  /** A wall that nobody can walk through, whose top goes with the ground. */
  const block = (a: Spot, c: Spot, thick: number, tall: number): void => {
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    const nx = ((-(c[1] - a[1]) / long) * thick) / 2;
    const nz = (((c[0] - a[0]) / long) * thick) / 2;
    solids.add(
      [
        {x: a[0] + nx, z: a[1] + nz},
        {x: c[0] + nx, z: c[1] + nz},
        {x: c[0] - nx, z: c[1] - nz},
        {x: a[0] - nx, z: a[1] - nz},
      ],
      (x, z) => lie(x, z) + tall,
    );
  };

  for (const {color, cope, tall, rough, line} of B.walls) {
    const face = new Paint(color, rough ? LAYER.stone : LAYER.render);
    const top = cope
      ? new Paint(cope, LAYER.concrete)
      : new Paint(face.clone().multiplyScalar(0.9).getHex(), LAYER.concrete);
    wallAlong(b, line, lie, tall, B.thick, face, top, DEEP);
    for (let k = 0; k + 1 < line.length; k++) {
      block(line[k], line[k + 1], B.thick, tall);
    }
  }

  for (const [ax, az, bx, bz, tall, color] of B.gates) {
    const boards = new Paint(color, LAYER.boards);
    const ends: Array<Spot> = [
      [ax, az],
      [bx, bz],
    ];
    wallAlong(b, ends, lie, tall, 0.06, boards, null, 0);
    block(ends[0], ends[1], 0.12, tall);
  }

  for (const [ax, az, bx, bz, back, low, high, color] of B.sheds) {
    shed(b, lie, [ax, az], [bx, bz], back, low, high, {
      wall: new Paint(color, LAYER.render),
      roof: () => vary(tiles, random, 0.07),
      trim: dark,
    });
  }

  // ---- the gardens in front -------------------------------------------------
  const G = B.garden;
  const low = (
    line: ReadonlyArray<Spot>,
    color: number,
    tall: number,
  ): void => {
    const face = new Paint(color, LAYER.render);
    const top = new Paint(
      face.clone().multiplyScalar(0.8).getHex(),
      LAYER.concrete,
    );
    wallAlong(b, line, lie, tall, G.thick, face, top, DEEP);
    for (let k = 0; k + 1 < line.length; k++) {
      block(line[k], line[k + 1], G.thick, tall);
    }
  };
  for (const [ax, az, bx, bz, color] of B.dividers) {
    low(
      [
        [ax, az],
        [bx, bz],
      ],
      color,
      G.tall,
    );
  }
  const same = (p: Spot, q: Spot): boolean =>
    Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.1;
  const paving = new Paint(0xa8a59c, LAYER.concrete);
  const leaves = new Paint(G.hedge.color, LAYER.foliage);
  for (const garden of B.gardens) {
    const {left, right, deep, color, gate, hedge, rail} = garden;
    const wide = Math.hypot(right[0] - left[0], right[1] - left[1]);
    const [ux, uz] = [(right[0] - left[0]) / wide, (right[1] - left[1]) / wide];
    /** So far along the front, and so far out from it. */
    const at = (u: number, out: number): Spot => [
      left[0] + ux * u - uz * out,
      left[1] + uz * u + ux * out,
    ];
    // One wall between two gardens, as long as the longer of them.
    const before = B.gardens.find(o => same(o.right, left));
    low([at(0, 0), at(0, Math.max(deep, before?.deep ?? 0))], color, G.tall);
    if (!B.gardens.some(o => same(o.left, right))) {
      low([at(wide, 0), at(wide, deep)], color, G.tall);
    }
    const [g0, g1] = [wide * gate - G.gap / 2, wide * gate + G.gap / 2];
    const {pier} = G;
    for (const [from, to] of [
      [0, g0 - pier.wide / 2],
      [g1 + pier.wide / 2, wide],
    ]) {
      low([at(from, deep), at(to, deep)], color, G.tall);
      if (hedge && to - from > 0.8) {
        const line = [at(from + 0.2, deep - 0.5), at(to, deep - 0.5)];
        wallAlong(b, line, lie, G.hedge.tall, G.hedge.wide, leaves, null, 0.2);
        block(line[0], line[1], G.hedge.wide, G.hedge.tall);
      }
      if (rail) {
        fence(
          b,
          at(from, deep),
          at(to, deep),
          G.tall + 0.05,
          G.rail,
          lie,
          dark,
        );
      }
    }
    const skin = new Paint(color, LAYER.render);
    for (const u of [g0 - pier.wide / 2, g1 + pier.wide / 2]) {
      const [x, z] = at(u, deep);
      const y = lie(x, z);
      b.box(
        x,
        y - DEEP,
        z,
        ux,
        uz,
        pier.wide,
        pier.wide,
        pier.tall + DEEP,
        skin,
      );
      const cap = pier.wide + 0.08;
      b.box(x, y + pier.tall, z, ux, uz, cap, cap, 0.08, dark);
    }
    fence(b, at(g0, deep), at(g1, deep), 0.08, 0.8, lie, dark);
    block(at(g0, deep), at(g1, deep), 0.1, 0.9);
    const middle = (g0 + g1) / 2;
    wallAlong(
      b,
      [at(middle, 0), at(middle, deep)],
      lie,
      G.path,
      G.gap,
      paving,
      null,
      0.3,
    );
  }

  // ---- the ground -------------------------------------------------------------
  const kerb = new Paint(B.kerb.color, LAYER.concrete);
  for (const line of B.kerbs) {
    wallAlong(b, line, lie, B.kerb.tall, B.kerb.wide, kerb, null, 0.3);
  }
  const stone = new Paint(0x8c887e, LAYER.stone);
  for (const [x, z, size] of B.boulders) {
    // Fat in the middle and leaning in at the top, with no two sides alike.
    const y = lie(x, z) - 0.1;
    drum(b, x, y, z, size * 0.85, size, size * 0.35, 6, stone);
    drum(b, x, y + size * 0.35, z, size, size * 0.72, size * 0.4, 6, stone);
    drum(b, x, y + size * 0.75, z, size * 0.72, 0.1, size * 0.14, 6, stone);
    stems.add(x, z, size, lie(x, z) + size * 0.8);
  }

  const paint = new MeshBuilder({castShadow: false});
  paint.bare(0.8);
  const white = new THREE.Color(STREET.paint);
  for (const [ax, az, bx, bz] of B.bays) {
    const {wide, proud, piece} = B.line;
    const ends: Array<Spot> = [
      [ax, az],
      [bx, bz],
    ];
    along(ends, piece, lie, (p, q) => {
      const long = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const n = new THREE.Vector3(-(q.z - p.z) / long, 0, (q.x - p.x) / long);
      const at = (e: THREE.Vector3, s: number): THREE.Vector3 => {
        const o = e.clone().addScaledVector(n, (s * wide) / 2);
        return o.setY(lie(o.x, o.z) + proud);
      };
      paint.quad(at(p, -1), at(q, -1), at(q, 1), at(p, 1), UP, white);
    });
  }

  const steel = new THREE.Color(B.lamp.color);
  for (const [x, z, dx, dz] of B.lamps) {
    const y = lie(x, z);
    const {tall, arm} = B.lamp;
    const long = Math.hypot(dx, dz);
    const [ux, uz] = [dx / long, dz / long];
    drum(b, x, y - 0.3, z, 0.1, 0.09, 1.5, 10, dark);
    drum(b, x, y + 1.2, z, 0.06, 0.045, tall - 1.2, 10, steel);
    const head = new THREE.Vector3(x + ux * arm, y + tall + 0.2, z + uz * arm);
    pipe(b, new THREE.Vector3(x, y + tall, z), head, 0.035, steel);
    b.box(
      head.x + ux * 0.2,
      head.y - 0.06,
      head.z + uz * 0.2,
      ux,
      uz,
      0.6,
      0.24,
      0.13,
      dark,
    );
    stems.add(x, z, 0.12, y + tall);
  }

  porch(b, lie);

  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  group.add(paint.tiles(townPaint()));
  return group;
}

/** Iron bars between two rails, from so high over the ground. */
function fence(
  b: MeshBuilder,
  a: Spot,
  c: Spot,
  from: number,
  tall: number,
  lie: (x: number, z: number) => number,
  iron: THREE.Color,
): void {
  const up = ([x, z]: Spot, y: number): THREE.Vector3 =>
    new THREE.Vector3(x, lie(x, z) + y, z);
  for (const y of [from, from + tall]) {
    pipe(b, up(a, y), up(c, y), 0.018, iron);
  }
  const n = Math.max(
    1,
    Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 0.14),
  );
  for (let k = 0; k <= n; k++) {
    const p: Spot = [
      a[0] + ((c[0] - a[0]) * k) / n,
      a[1] + ((c[1] - a[1]) * k) / n,
    ];
    pipe(b, up(p, from), up(p, from + tall), 0.009, iron);
  }
}

/** One room under one slope of tiles, low on the side between its two ends. */
function shed(
  b: MeshBuilder,
  lie: (x: number, z: number) => number,
  a: Spot,
  c: Spot,
  back: number,
  low: number,
  high: number,
  paint: {wall: THREE.Color; roof: () => THREE.Color; trim: THREE.Color},
): void {
  const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const along = new THREE.Vector3(
    (c[0] - a[0]) / long,
    0,
    (c[1] - a[1]) / long,
  );
  // South of a line going east, and so on round.
  const inward = new THREE.Vector3(-along.z, 0, along.x).multiplyScalar(
    Math.sign(back),
  );
  const deep = Math.abs(back);
  const corner = (s: number, d: number): THREE.Vector3 =>
    new THREE.Vector3(a[0], 0, a[1])
      .addScaledVector(along, s)
      .addScaledVector(inward, d);
  const foot = Math.max(
    ...[corner(0, 0), corner(long, 0), corner(0, deep), corner(long, deep)].map(
      p => lie(p.x, p.z),
    ),
  );
  const at = (s: number, d: number, y: number): THREE.Vector3 =>
    corner(s, d).setY(foot + y);
  const {wall, roof, trim} = paint;
  const under = -DEEP - 0.6;
  for (const [d, top, out] of [
    [0, low, inward.clone().negate()],
    [deep, high, inward],
  ] as const) {
    b.quad(
      at(0, d, under),
      at(long, d, under),
      at(long, d, top),
      at(0, d, top),
      out,
      wall,
    );
  }
  for (const [s, out] of [
    [0, along.clone().negate()],
    [long, along],
  ] as const) {
    b.quad(
      at(s, 0, under),
      at(s, deep, under),
      at(s, deep, high),
      at(s, 0, low),
      out,
      wall,
    );
  }
  const fall = (high - low) / deep;
  const over = 0.12;
  const lip = (d: number): number => low + d * fall + 0.06;
  const n = inward.clone().multiplyScalar(-fall).setY(1);
  const [d0, d1] = [-over, deep + over];
  const [s0, s1] = [-over / 2, long + over / 2];
  const rows = 4;
  for (let k = 0; k < rows; k++) {
    const [p, q] = [k, k + 1].map(r => d0 + ((d1 - d0) * r) / rows);
    b.quad(
      at(s0, p, lip(p)),
      at(s1, p, lip(p)),
      at(s1, q, lip(q)),
      at(s0, q, lip(q)),
      n,
      roof(),
    );
  }
  // Boards round the edge of it, which also shut the gap under the tiles.
  const edge = 0.14;
  for (const [p, q, out] of [
    [[s0, d0], [s1, d0], inward.clone().negate()],
    [[s0, d1], [s1, d1], inward],
    [[s0, d0], [s0, d1], along.clone().negate()],
    [[s1, d0], [s1, d1], along],
  ] as const) {
    b.quad(
      at(p[0], p[1], lip(p[1]) - edge),
      at(q[0], q[1], lip(q[1]) - edge),
      at(q[0], q[1], lip(q[1])),
      at(p[0], p[1], lip(p[1])),
      out,
      trim,
    );
  }
  solids.add(
    [corner(0, 0), corner(long, 0), corner(long, deep), corner(0, deep)],
    foot + high,
  );
}

/** The porch of the house in bare render: boards gone grey, and a balcony with
 *  glass round it on the top. */
function porch(b: MeshBuilder, lie: (x: number, z: number) => number): void {
  const {left, right, deep, tall, glass, boards, pane} = BALLINACUBBY.porch;
  const foot = Math.max(lie(...left), lie(...right)) + 0.08;
  const {f, wide} = wallBetween(b, left, right, foot);
  const wood = new Paint(boards, LAYER.boards);
  const dark = new THREE.Color(0x2c2f33);
  const clear = new THREE.Color(pane);
  f.box(wide / 2, deep / 2, -1, wide, deep, tall + 1, wood);
  f.box(wide / 2, deep / 2, tall, wide + 0.1, deep + 0.05, 0.14, dark);
  const face = f.face("front", 0);
  // The way in is a dark gap at the one end, with a slit of a window by it.
  slab(b, face, 0.5, 0, 1.8, 2.2, 0.03, dark);
  casement(b, face, 3.4, 1, 0.45, 1.1, 1, dark, dark);
  const y = tall + 0.2;
  const sheet = (a: Spot, c: Spot, out: THREE.Vector3): void => {
    for (const s of [-1, 1]) {
      b.quad(
        f.at(a[0], a[1], y),
        f.at(c[0], c[1], y),
        f.at(c[0], c[1], y + glass),
        f.at(a[0], a[1], y + glass),
        out.clone().multiplyScalar(s),
        clear,
      );
    }
    pipe(
      b,
      f.at(a[0], a[1], y + glass),
      f.at(c[0], c[1], y + glass),
      0.03,
      dark,
    );
  };
  sheet([0.05, 0.05], [wide - 0.05, 0.05], f.front);
  sheet([0.05, 0.05], [0.05, deep], f.left);
  sheet([wide - 0.05, 0.05], [wide - 0.05, deep], f.right);
  for (const u of [0.05, wide / 3, (wide * 2) / 3, wide - 0.05]) {
    pipe(b, f.at(u, 0.05, y - 0.1), f.at(u, 0.05, y + glass), 0.025, dark);
  }
  solids.add(
    [f.at(0, 0, 0), f.at(wide, 0, 0), f.at(wide, deep, 0), f.at(0, deep, 0)],
    foot + tall,
  );
}
