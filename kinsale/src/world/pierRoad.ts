import * as THREE from "three";
import {GARDEN, PIER_ROAD, TOWN_PARK} from "../config";
import {MeshBuilder, Paint, rng, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {clipped, railing, spiky, wallAlong} from "./planting";
import type {Shore} from "./shore";
import {solids} from "./solids";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {lamp, type Lie, ruler, type Ruler, type Spot} from "./townPark";
import {drum} from "./trimmings";

// Pier Road past the Town Park: Actons Hotel behind its rubble wall, then three
// houses and a garden behind walls and hedges of their own, as far as Denis
// Quay. The high one with a door in it is in ROAD_WALLS; here are the rest of
// them, the piers and gates between, and what is on the quay across
// the road, where the ship's mast is.
//
// The map has none of it, so that the lawn ran out on to the road.

const IRON = new THREE.Color(0x1b1c1e);

const v = ([x, z]: Spot, y: number): THREE.Vector3 =>
  new THREE.Vector3(x, y, z);

export function buildPierRoad(streets: Streets, shore: Shore): THREE.Group {
  const b = new MeshBuilder({cell: 80});
  b.bare(0.3);
  const line = ruler(PIER_ROAD.line);
  const random = rng(4903);
  const {edge, wall} = PIER_ROAD;
  /** The height of the footpath beside a spot along the wall. At a drive it is
   *  the drive, so both are looked at, as the walls do. */
  const foot = (s: number): number =>
    Math.max(
      streets.top(...line.at(s, wall)),
      streets.top(...line.at(s, wall - 0.9)),
    );
  drawActons(b, line, foot, streets.top, random);
  drawWalls(b, line, foot);
  drawPiers(b, line, foot);
  drawGates(b, line, foot);
  drawGardens(b, line, foot, streets.top);
  for (const {at, size, color, brick} of PIER_ROAD.stacks) {
    const [wide, deep, tall] = size;
    const [dx, dz] = line.way(145);
    const y = streets.top(at[0], at[1]);
    const [face, cap] = [
      new Paint(color, brick ? LAYER.brick : LAYER.render),
      new Paint(0x9a968b, LAYER.concrete),
    ];
    b.box(at[0], y - 0.5, at[1], dx, dz, wide, deep, tall + 0.5, face);
    b.box(at[0], y + tall, at[1], dx, dz, wide + 0.12, deep + 0.12, 0.12, cap);
  }
  for (const s of PIER_ROAD.lamps) {
    const at = line.at(s, PIER_ROAD.lampOut);
    const [dx, dz] = line.way(s);
    // Out over the road.
    lamp(b, v(at, streets.top(...at)), PIER_ROAD.lampTall, [dz, -dx]);
  }

  let road = -Infinity;
  for (let s = PIER_ROAD.quay.from; s <= PIER_ROAD.quay.to; s += 4) {
    road = Math.max(road, streets.top(...line.at(s, -edge + 0.4)));
  }
  const {kerb, proud} = PIER_ROAD.quay;
  const paved: Lie = (x, z) => Math.max(road + kerb, streets.top(x, z) + proud);
  drawQuay(b, line, road, paved, shore);
  drawSlip(b, line, streets.top);
  drawMast(b, line, paved);
  drawBoat(b, line, paved);

  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  return group;
}

/** The stones on edge along Actons' wall, its end turned in along the drive,
 *  and the bed in front of the pool. */
function drawActons(
  b: MeshBuilder,
  line: Ruler,
  foot: (s: number) => number,
  lie: Lie,
  random: () => number,
): void {
  const {actons, cocks, bed, russet, wall, stone} = PIER_ROAD;
  const rubble = new Paint(stone, LAYER.stone);
  const level = foot(actons.to);
  const [ux, uz] = line.way(actons.to);
  /** By the footpath, and not by the lawn, which is lower. */
  const beside: Lie = (x, z) =>
    Math.max(lie(x, z), lie(x + uz * 0.9, z - ux * 0.9));
  const spots: Array<Spot> = [];
  for (let s = actons.from; s < actons.to - 1; s += 3) {
    spots.push(line.at(s, wall));
  }
  // The corner itself is filled by taking the one a little past the other.
  spots.push(line.at(actons.to + 0.25, wall));
  wallAlong(b, spots, beside, actons.tall, 0.5, rubble, null);
  const inward = [line.at(actons.to, wall), line.at(actons.to, actons.back)];
  wallAlong(b, inward, () => level, actons.tall, 0.5, rubble, null);

  /** One stone, never quite the size of the last or quite straight. */
  const cock = ([x, z]: Spot, y: number, [dx, dz]: Spot): void => {
    const [least, most] = cocks.tall;
    const turn = (random() - 0.5) * 0.3;
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    const shade = new THREE.Color(stone).multiplyScalar(0.8 + random() * 0.35);
    b.box(
      x,
      y - 0.05,
      z,
      dx * c - dz * n,
      dz * c + dx * n,
      cocks.long + random() * 0.07,
      cocks.deep + random() * 0.1,
      0.05 + least + random() * (most - least),
      new Paint(shade.getHex(), LAYER.stone),
    );
  };
  for (let s = actons.from + 0.1; s < actons.to; s += cocks.every) {
    cock(line.at(s, wall), foot(s) + actons.tall, line.way(s));
  }
  for (let o = wall + 0.2; o < actons.back; o += cocks.every) {
    cock(line.at(actons.to, o), level + actons.tall, [-uz, ux]);
  }

  for (let s = bed.from; s < bed.to; s += bed.every) {
    const [x, z] = line.at(s, bed.out + (random() - 0.5) * 0.7);
    const color = russet[Math.floor(random() * russet.length)];
    clipped(b, x, lie(x, z) - 0.1, z, 0.85 + random() * 0.35, color, false);
  }
  const [x, z] = line.at(bed.palm[0], bed.palm[1]);
  spiky(b, x, lie(x, z), z, 1.9, true, 0x5d7d3a, random);
  stems.add(x, z, 0.2);
}

/** The four corners of something in the line of the wall, to bump into. */
function block(
  line: Ruler,
  from: number,
  to: number,
  deep: number,
  top: number,
): void {
  const {wall} = PIER_ROAD;
  const ring = [
    line.at(from, wall - deep / 2),
    line.at(to, wall - deep / 2),
    line.at(to, wall + deep / 2),
    line.at(from, wall + deep / 2),
  ].map(([x, z]) => ({x, z}));
  solids.add(ring, top);
}

type Kind = keyof typeof PIER_ROAD.faces;

/** What a wall or a pier is made of, and what its cap is. */
function faceOf(kind: Kind): readonly [Paint, Paint] {
  const [face, cap] = PIER_ROAD.faces[kind];
  const layer = {
    stone: LAYER.stone,
    blue: LAYER.render,
    brick: LAYER.brick,
  }[kind];
  return [new Paint(face, layer), new Paint(cap, LAYER.concrete)];
}

function drawWalls(
  b: MeshBuilder,
  line: Ruler,
  foot: (s: number) => number,
): void {
  const {walls, wall, thick, hedge} = PIER_ROAD;
  const leaf = new Paint(GARDEN.hedge, LAYER.foliage);
  for (const [from, to, kind, tall, bars, top] of walls) {
    // One height for each: they are short, and the path by them is level.
    const y = Math.max(foot(from), foot(to));
    const run = (o: number): Array<Spot> => {
      const steps = Math.ceil((to - from) / 3);
      return Array.from({length: steps + 1}, (_, k) =>
        line.at(from + ((to - from) * k) / steps, o),
      );
    };
    const [face, cap] = faceOf(kind);
    // The old stone ones have no coping but their own top course.
    const coping = kind === "stone" ? null : cap;
    wallAlong(b, run(wall), () => y, tall, thick, face, coping);
    if (bars) {
      railing(b, run(wall), () => y + tall, "iron", bars);
    }
    if (top) {
      wallAlong(
        b,
        run(wall + hedge.back),
        () => y,
        top,
        hedge.thick,
        leaf,
        null,
      );
    }
  }
}

function drawPiers(
  b: MeshBuilder,
  line: Ruler,
  foot: (s: number) => number,
): void {
  const {piers, pierDeep, wall} = PIER_ROAD;
  for (const [from, to, tall, kind] of piers) {
    const s = (from + to) / 2;
    const [x, z] = line.at(s, wall);
    const [dx, dz] = line.way(s);
    const y = foot(s);
    const [face, cap] = faceOf(kind);
    const wide = to - from;
    b.box(x, y - 0.6, z, dx, dz, wide, pierDeep, tall + 0.6, face);
    b.box(x, y + tall, z, dx, dz, wide + 0.1, pierDeep + 0.1, 0.1, cap);
    block(line, from, to, pierDeep, y + tall + 0.1);
  }
}

function drawGates(
  b: MeshBuilder,
  line: Ruler,
  foot: (s: number) => number,
): void {
  const {gates, wall, board} = PIER_ROAD;
  for (const {from, to, tall, color, open} of gates) {
    const y = foot((from + to) / 2) + 0.05;
    const [dx, dz] = line.way((from + to) / 2);
    /** Upright boards from a hinge, one a little proud of the next. */
    const leaf = (hinge: Spot, [ux, uz]: Spot, long: number): void => {
      const count = Math.round(long / board);
      const wide = long / count;
      for (let k = 0; k < count; k++) {
        const out = (k + 0.5) * wide;
        const shade = new THREE.Color(color).multiplyScalar(k % 2 ? 0.86 : 1);
        b.box(
          hinge[0] + ux * out,
          // Down past the grass behind, which would show under it.
          y - 0.25,
          hinge[1] + uz * out,
          ux,
          uz,
          wide,
          k % 2 ? 0.05 : 0.07,
          tall + 0.25,
          new Paint(shade.getHex(), LAYER.plain),
        );
      }
    };
    const half = (to - from) / 2;
    if (open) {
      // Folded back along the sides of the drive, not quite square.
      const [ix, iz] = [-dz, dx];
      const lean = 0.17;
      const long = Math.hypot(1, lean);
      for (const [s, way] of [
        [from + 0.1, -1],
        [to - 0.1, 1],
      ]) {
        const out: Spot = [
          (ix + dx * lean * way) / long,
          (iz + dz * lean * way) / long,
        ];
        leaf(line.at(s, wall + 0.3), out, half - 0.1);
      }
      continue;
    }
    // One leaf if it is for people, and two if it is for cars.
    if (half < 1) {
      leaf(line.at(from, wall), [dx, dz], half * 2);
    } else {
      leaf(line.at(from, wall), [dx, dz], half - 0.015);
      leaf(line.at(to, wall), [-dx, -dz], half - 0.015);
    }
    block(line, from, to, 0.2, y + tall);
  }
}

/** The hedges between one garden and the next, and round the last corner. */
function drawGardens(
  b: MeshBuilder,
  line: Ruler,
  foot: (s: number) => number,
  lie: Lie,
): void {
  const {between, corner, piers, wall} = PIER_ROAD;
  const leaf = new Paint(GARDEN.hedge, LAYER.foliage);
  for (const {line: spots, tall} of between) {
    wallAlong(b, spots, lie, tall, 0.9, leaf, null);
  }
  const s = piers[piers.length - 1][1];
  const level = foot(s);
  const ground: Lie = (x, z) => Math.max(level - 0.1, lie(x, z));
  const turn = (into: number): ReadonlyArray<Spot> => [
    line.at(s - 0.35 - into, wall + 0.35),
    line.at(s - 0.35 - into, wall + corner.long),
  ];
  const [brick, cap] = faceOf("brick");
  wallAlong(b, turn(0), ground, corner.brick, 0.3, brick, cap);
  wallAlong(b, turn(0.7), ground, corner.hedge, 0.95, leaf, null);
}

/** Setts from the kerb out to the edge of the quay. The edge is the shore's
 *  own and is not straight, so it is felt for at every step. */
function drawQuay(
  b: MeshBuilder,
  line: Ruler,
  road: number,
  paved: Lie,
  shore: Shore,
): void {
  const {quay, edge, bollards} = PIER_ROAD;
  const setts = new Paint(quay.setts, LAYER.setts);
  const kerb = new Paint(quay.kerbStone, LAYER.concrete);
  const row = (s: number): Array<THREE.Vector3> => {
    let wide = edge;
    for (let o = edge; o < quay.furthest; o += 0.25) {
      if (shore.inland(...line.at(s, -o)) < quay.wall) {
        break;
      }
      wide = o;
    }
    return Array.from({length: 7}, (_, k) => {
      const at = line.at(s, -(edge + ((wide - edge) * k) / 6));
      return v(at, paved(...at));
    });
  };
  const riser = (
    p: THREE.Vector3,
    q: THREE.Vector3,
    n: THREE.Vector3Like,
  ): void => {
    const low = road - 0.3;
    b.quad(p.clone().setY(low), q.clone().setY(low), q, p, n, kerb);
  };
  let last = row(quay.from);
  const ends = [last];
  for (let s = quay.from + quay.step; s <= quay.to; s += quay.step) {
    const next = row(s);
    for (let k = 0; k < 6; k++) {
      const corners = [last[k], next[k], next[k + 1], last[k + 1]] as const;
      b.quad(...corners, UP, setts);
      decks.quad(...corners);
    }
    const [dx, dz] = line.way(s);
    riser(last[0], next[0], {x: -dz, y: 0, z: dx});
    last = next;
  }
  ends.push(last);
  ends.forEach((side, i) => {
    const [dx, dz] = line.way(i ? quay.to : quay.from);
    const way = i ? 1 : -1;
    for (let k = 0; k < 6; k++) {
      riser(side[k], side[k + 1], {x: dx * way, y: 0, z: dz * way});
    }
  });

  for (let s = bollards.from; s <= bollards.to; s += bollards.every) {
    const [x, z] = line.at(s, -bollards.out);
    const y = paved(x, z);
    drum(b, x, y, z, 0.13, 0.1, 0.14, 10, IRON);
    drum(b, x, y + 0.14, z, 0.085, 0.07, bollards.tall - 0.26, 10, IRON);
    drum(b, x, y + bollards.tall - 0.12, z, 0.1, 0.05, 0.12, 10, IRON);
    stems.add(x, z, 0.12, y + bollards.tall);
  }
}

/** The tarmac in the corner between the road and the slip. */
function drawSlip(b: MeshBuilder, line: Ruler, lie: Lie): void {
  const {from, to, out, step, proud} = PIER_ROAD.slip;
  const tarmac = new Paint(TOWN_PARK.quaySide.tarmac, LAYER.tarmac);
  const row = (s: number): Array<THREE.Vector3> =>
    out.map(o => {
      const at = line.at(s, -o);
      return v(at, lie(...at) + proud);
    });
  for (let s = from; s < to; s += step) {
    const [a, c] = [row(s), row(s + step)];
    b.quad(a[0], c[0], c[1], a[1], UP, tarmac);
    decks.quad(a[0], c[0], c[1], a[1]);
  }
}

/** A ship's mast stepped in a round of stone, with two yards across it, a
 *  fighting top and all its rigging. */
function drawMast(b: MeshBuilder, line: Ruler, paved: Lie): void {
  const {at, tall, yards, top, pole, plinth} = PIER_ROAD.mast;
  const [x, z] = line.at(at[0], at[1]);
  const y = paved(x, z);
  const stone = new Paint(plinth, LAYER.stone);
  const wood = new THREE.Color(pole);
  drum(b, x, y - 0.3, z, 1.9, 1.9, 0.75, 8, stone, stone);
  drum(b, x, y + 0.45, z, 1.25, 1.25, 0.45, 8, stone, stone);
  drum(b, x, y + 0.9, z, 0.19, 0.16, top - 0.9, 12, wood);
  drum(b, x, y + top, z, 0.13, 0.05, tall - top, 10, wood);
  solids.add(
    Array.from({length: 8}, (_, k) => {
      const a = (k / 8) * Math.PI * 2;
      return {x: x + Math.cos(a) * 1.9, z: z + Math.sin(a) * 1.9};
    }),
    y + 0.9,
  );
  stems.add(x, z, 0.2, y + tall);

  // The yards point half way between along the road and across it.
  const [dx, dz] = line.way(at[0]);
  const [ux, uz] = [(dx - dz) / Math.SQRT2, (dz + dx) / Math.SQRT2];
  const rope = (p: THREE.Vector3, q: THREE.Vector3): void =>
    pipe(b, p, q, 0.012, IRON);
  const up = (h: number): THREE.Vector3 => new THREE.Vector3(x, y + h, z);
  const tips = yards.map(([h, long]) => {
    const ends = [-1, 1].map(
      way =>
        new THREE.Vector3(
          x + (ux * long * way) / 2,
          y + h,
          z + (uz * long * way) / 2,
        ),
    );
    pipe(b, ends[0], ends[1], 0.08, wood);
    for (const end of ends) {
      rope(end, up(h + 2.6));
    }
    return ends;
  });
  rope(tips[0][0], tips[1][0]);
  rope(tips[0][1], tips[1][1]);

  // The top: two hoops held out from the mast, and the shrouds down from it.
  const round = (a: number, r: number, h: number): THREE.Vector3 =>
    new THREE.Vector3(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r);
  const sides = 12;
  for (let k = 0; k < sides; k++) {
    const [a, c] = [k, k + 1].map(n => (n / sides) * Math.PI * 2);
    for (const [r, h] of [
      [0.45, top - 0.35],
      [0.62, top + 0.35],
    ]) {
      pipe(b, round(a, r, h), round(c, r, h), 0.03, wood);
    }
    pipe(b, round(a, 0.45, top - 0.35), round(a, 0.62, top + 0.35), 0.02, wood);
    if (k % 2 === 0) {
      rope(round(a, 0.45, top - 0.35), round(a, 1.7, 0.45));
      rope(round(a, 0.62, top + 0.35), up(tall - 1.6));
    }
  }
}

/** A small boat under sail on a block of stone, its sail a sheet of steel. */
function drawBoat(b: MeshBuilder, line: Ruler, paved: Lie): void {
  const {at, block: size, long, wide, sail, hull, steel} = PIER_ROAD.boat;
  const [x, z] = line.at(at[0], at[1]);
  const [dx, dz] = line.way(at[0]);
  const y = paved(x, z);
  const [w, d, h] = size;
  const stone = new Paint(PIER_ROAD.mast.plinth, LAYER.stone);
  b.box(x, y - 0.3, z, dx, dz, w, d, h + 0.3, stone);
  solids.add(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, c]) => ({
      x: x + (dx * w * a - dz * d * c) / 2,
      z: z + (dz * w * a + dx * d * c) / 2,
    })),
    y + h,
  );
  /** So far forward in the boat, so far to one side, and so far up. */
  const to = (a: number, c: number, e: number): THREE.Vector3 =>
    new THREE.Vector3(x + dx * a - dz * c, y + h + e, z + dz * a + dx * c);
  // From the stern to the bow: how wide of the whole, and how high the keel is
  // and the gunwale.
  const ribs = [
    [-0.5, 0.55, 0.1, 0.55],
    [-0.2, 0.95, 0.02, 0.5],
    [0.1, 1, 0.02, 0.52],
    [0.35, 0.62, 0.08, 0.62],
    [0.5, 0, 0.3, 0.75],
  ];
  const wood = new THREE.Color(hull);
  const deck = new THREE.Color(hull).multiplyScalar(0.7);
  const point = (k: number, side: number, high: boolean): THREE.Vector3 => {
    const [a, c, keel, gunwale] = ribs[k];
    return high
      ? to(a * long, (c * wide * side) / 2, gunwale)
      : to(a * long, (c * wide * side) / 7, keel);
  };
  for (let k = 0; k + 1 < ribs.length; k++) {
    for (const side of [-1, 1]) {
      const n = {x: -dz * side, y: -0.35, z: dx * side};
      b.quad(
        point(k, side, false),
        point(k + 1, side, false),
        point(k + 1, side, true),
        point(k, side, true),
        n,
        wood,
      );
    }
    b.quad(
      point(k, -1, true),
      point(k + 1, -1, true),
      point(k + 1, 1, true),
      point(k, 1, true),
      UP,
      deck,
    );
  }
  b.quad(
    point(0, -1, false),
    point(0, 1, false),
    point(0, 1, true),
    point(0, -1, true),
    {x: -dx, y: 0, z: -dz},
    wood,
  );
  const metal = new THREE.Color(steel);
  for (const side of [-1, 1]) {
    const c = side * 0.03;
    const peak = to(-0.75, c, 0.55 + sail);
    b.quad(
      to(-0.85, c, 0.55),
      to(1.1, c, 0.7),
      to(0.1, c, 0.6 + sail * 0.52),
      peak,
      {x: -dz * side, y: 0, z: dx * side},
      metal,
    );
  }
}
