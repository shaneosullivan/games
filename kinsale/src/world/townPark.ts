import * as THREE from "three";
import {RAMP, TOWN_PARK} from "../config";
import {MeshBuilder, Paint, rng, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {bench, planter} from "./outside";
import {railing, spiky, wallAlong} from "./planting";
import {slides} from "./slides";
import {solids} from "./solids";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Shore} from "./shore";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Pier Road from the coach bay to the playground. Along the front of the Town
// Car Park there is a bay of red tarmac for coaches and a wide footpath of
// dark setts, with three sails of grey stone standing on it, seats backed on
// to a low wall, and a hedge and a row of trees between that and the cars.
// Past Crowley's Quay is the Town Park behind its rubble wall: flagpoles,
// cabbage palms, the fountain, and the playground at the far end.
//
// The map has the car park, the park's paths and the playground's outline and
// nothing else, so all of this was grass. From Street View and from the air.

export type Spot = readonly [number, number];
export type Lie = (x: number, z: number) => number;

const IRON = new THREE.Color(0x1b1c1e);
const STEEL = new THREE.Color(0x9aa2a6);
const WHITE = new THREE.Color(0xf1f0ea);

export interface Ruler {
  /** The spot so far along a line and so far out to its right. */
  at(s: number, o: number): Spot;
  /** Which way the line is going there. */
  way(s: number): Spot;
}

/** Things beside a road are found by how far along it they are and how far
 *  out, as anybody pacing it out would: turning the road turns them with it. */
export function ruler(line: ReadonlyArray<Spot>): Ruler {
  const legs = line.slice(1).map((q, k) => {
    const p = line[k];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return {p, long, dx: (q[0] - p[0]) / long, dz: (q[1] - p[1]) / long};
  });
  const leg = (s: number): [(typeof legs)[number], number] => {
    let k = 0;
    while (k + 1 < legs.length && s > legs[k].long) {
      s -= legs[k].long;
      k++;
    }
    return [legs[k], s];
  };
  return {
    at: (s, o) => {
      const [{p, dx, dz}, t] = leg(s);
      return [p[0] + dx * t - dz * o, p[1] + dz * t + dx * o];
    },
    way: s => {
      const [{dx, dz}] = leg(s);
      return [dx, dz];
    },
  };
}

/** A flat face that looks away from a spot, whichever way its corners go. */
function facing(
  b: MeshBuilder,
  corners: readonly [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ],
  from: THREE.Vector3,
  paint: THREE.Color,
): void {
  const [p, q, r, t] = corners;
  const n = q.clone().sub(p).cross(t.clone().sub(p));
  // A sail comes to a point, where one side of a face has no length.
  if (n.lengthSq() < 1e-8) {
    n.copy(r).sub(q).cross(t.clone().sub(q));
  }
  n.normalize();
  const mid = p.clone().add(q).add(r).add(t).multiplyScalar(0.25);
  if (n.dot(mid.sub(from)) < 0) {
    n.negate();
  }
  b.quad(p, q, r, t, n, paint);
}

interface Slab {
  foot: number;
  head: number;
  tall: number;
  bow: number;
  thick: number;
  wide: readonly [number, number];
}

/** How far along its way the outside of a slab is, at a share of its height. */
function lean(slab: Slab, t: number): number {
  return slab.foot + (slab.head - slab.foot) * (1 - (1 - t) ** slab.bow);
}

/**
 * One slab of a sail: a thick sheet standing on its foot and leaning over to
 * its head, straight or bellied, narrower at the top. `inward` is 1 if the
 * rest of the sail is further along than this slab's own face, and -1 if not.
 */
function slab(
  b: MeshBuilder,
  place: (d: number, y: number, u: number) => THREE.Vector3,
  spec: Slab,
  inward: number,
  paint: THREE.Color,
): void {
  const rows = spec.bow === 1 ? 1 : 9;
  const row = (k: number) => {
    const t = k / rows;
    const d = lean(spec, t);
    const w = (spec.wide[0] + (spec.wide[1] - spec.wide[0]) * t ** 1.3) / 2;
    const y = spec.tall * t;
    const back = d + inward * spec.thick;
    return {
      out: [place(d, y, -w), place(d, y, w)],
      in: [place(back, y, -w), place(back, y, w)],
      // Somewhere in the thick of it, for every face to look away from.
      heart: place((d + back) / 2, y, 0),
    };
  };
  for (let k = 0; k < rows; k++) {
    const low = row(k);
    const high = row(k + 1);
    const heart = low.heart.clone().lerp(high.heart, 0.5);
    facing(b, [low.out[0], low.out[1], high.out[1], high.out[0]], heart, paint);
    facing(b, [low.in[0], low.in[1], high.in[1], high.in[0]], heart, paint);
    for (const e of [0, 1]) {
      facing(b, [low.out[e], high.out[e], high.in[e], low.in[e]], heart, paint);
    }
  }
  const top = row(rows);
  b.quad(top.out[0], top.out[1], top.in[1], top.in[0], UP, paint);
}

/** A tall lamp on the kerb with its lantern hung out over the road, or with
 *  no reach, a short one with the lantern on top. */
export function lamp(
  b: MeshBuilder,
  p: THREE.Vector3,
  tall: number,
  reach: Spot | null,
): void {
  stems.add(p.x, p.z, 0.12, p.y + tall);
  drum(b, p.x, p.y, p.z, 0.16, 0.12, 0.9, 10, IRON);
  drum(b, p.x, p.y + 0.9, p.z, 0.08, 0.055, tall - 0.9, 10, IRON);
  const glass = new THREE.Color(0xf4ecd2);
  if (!reach) {
    drum(b, p.x, p.y + tall, p.z, 0.1, 0.17, 0.36, 6, glass);
    drum(b, p.x, p.y + tall + 0.36, p.z, 0.2, 0.03, 0.18, 6, IRON);
    return;
  }
  const top = new THREE.Vector3(p.x, p.y + tall - 0.1, p.z);
  const out = new THREE.Vector3(
    p.x + reach[0] * 0.95,
    p.y + tall + 0.3,
    p.z + reach[1] * 0.95,
  );
  pipe(b, top, out, 0.03, IRON);
  drum(b, out.x, out.y - 0.34, out.z, 0.3, 0.06, 0.24, 10, IRON);
  drum(b, out.x, out.y - 0.5, out.z, 0.09, 0.14, 0.16, 8, glass);
}

function bin(b: MeshBuilder, x: number, y: number, z: number): void {
  drum(b, x, y, z, 0.25, 0.27, 0.92, 12, IRON);
  drum(b, x, y + 0.92, z, 0.29, 0.29, 0.05, 12, IRON);
  stems.add(x, z, 0.3);
}

/** A white stone stump with a dark cap, as stand along Crowley's Quay. */
function stump(b: MeshBuilder, x: number, y: number, z: number): void {
  const G = TOWN_PARK.pier;
  drum(b, x, y - 0.2, z, 0.21, 0.17, 0.9, 8, new Paint(G.white, LAYER.render));
  drum(b, x, y + 0.7, z, 0.2, 0.03, 0.16, 8, new THREE.Color(G.cap));
  stems.add(x, z, 0.22);
}

function gatePier(
  b: MeshBuilder,
  [x, z]: Spot,
  y: number,
  [dx, dz]: Spot,
): void {
  const G = TOWN_PARK.pier;
  const white = new Paint(G.white, LAYER.render);
  const cap = new THREE.Color(G.cap);
  b.box(x, y - 0.5, z, dx, dz, G.wide, G.wide, G.tall + 0.5, white);
  b.box(x, y + G.tall, z, dx, dz, G.wide + 0.1, G.wide + 0.1, 0.07, cap);
  const r = (G.wide + 0.1) / 2;
  const peak = new THREE.Vector3(x, y + G.tall + 0.32, z);
  const corner = (a: number, c: number): THREE.Vector3 =>
    new THREE.Vector3(
      x + (dx * a - dz * c) * r,
      y + G.tall + 0.07,
      z + (dz * a + dx * c) * r,
    );
  const heart = new THREE.Vector3(x, y + G.tall, z);
  for (const [a, c, a2, c2] of [
    [-1, -1, 1, -1],
    [1, -1, 1, 1],
    [1, 1, -1, 1],
    [-1, 1, -1, -1],
  ]) {
    facing(b, [corner(a, c), corner(a2, c2), peak, peak], heart, cap);
  }
}

/**
 * The side of the water: tarmac from the road out to the low wall along the
 * quay, with bays painted on it for cars to park nose-in. The wall is the
 * shore's own, and is not straight, so it is felt for at every step. The
 * ground at the foot of it is lower than the road, and the tarmac falls to it.
 */
function quaySide(
  b: MeshBuilder,
  line: Ruler,
  from: number,
  to: number,
  road: number,
  lie: Lie,
  shore: Shore,
): void {
  const Q = TOWN_PARK.quaySide;
  const tarmac = new Paint(Q.tarmac, LAYER.tarmac);
  const row = (s: number) => {
    let wide = 0;
    for (let o = Q.from; o < Q.furthest; o += 0.25) {
      if (shore.inland(...line.at(s, -o)) < Q.wall) {
        break;
      }
      wide = o;
    }
    const [bx, bz] = line.at(s, -Math.max(Q.from, wide - 1));
    const low = Math.min(road, lie(bx, bz)) + Q.proud;
    const high = road + Q.proud;
    /** A spot on it so far out, and so far above it. */
    const at = (o: number, up = 0): THREE.Vector3 => {
      const [x, z] = line.at(s, -o);
      const t = Math.min(1, Math.max(0, (o - Q.level) / (wide - Q.level)));
      return new THREE.Vector3(x, high + (low - high) * t + up, z);
    };
    return {wide, at};
  };
  let last = row(from);
  let n = 0;
  for (let s = from + Q.step; s <= to; s += Q.step) {
    const next = row(s);
    n++;
    if (Math.min(last.wide, next.wide) - Q.from >= Q.least) {
      for (const [o0, o1] of [
        [Q.from, Q.level],
        [Q.level, 1],
      ]) {
        // The second of them goes out to the wall, wherever that is.
        const far = (r: typeof last): number => (o1 === 1 ? r.wide : o1);
        const corners = [
          last.at(o0),
          next.at(o0),
          next.at(far(next)),
          last.at(far(last)),
        ] as const;
        b.quad(...corners, UP, tarmac);
        decks.quad(...corners);
      }
      if (n % Q.every === 0) {
        const head = Math.max(Q.level, next.wide - Q.bay);
        const [dx, dz] = line.way(s);
        const side = new THREE.Vector3(dx * 0.05, 0, dz * 0.05);
        const [p, q] = [next.at(head, 0.012), next.at(next.wide - 0.15, 0.012)];
        b.quad(
          p.clone().sub(side),
          p.clone().add(side),
          q.clone().add(side),
          q.clone().sub(side),
          UP,
          WHITE,
        );
      }
    }
    last = next;
  }
}

export function buildTownPark(streets: Streets, shore: Shore): THREE.Group {
  const G = TOWN_PARK;
  const lie: Lie = streets.top;
  const b = new MeshBuilder();
  b.bare(0.3);
  const random = rng(1741);
  const v = ([x, z]: Spot, y: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z);
  /** Which way to turn a seat for it to look along a line. */
  const look = ([dx, dz]: Spot): number => Math.atan2(-dx, dz);

  // ---- the footpath by the car park --------------------------------------
  const quay = ruler(G.quay);
  // One height for the road all the way: it is as near level as makes no
  // odds, and a kerb that went up and down with every sample of it would not
  // be straight.
  let road = -Infinity;
  for (let s = 0; s <= G.ends[0]; s += 4) {
    road = Math.max(road, lie(...quay.at(s, 0)));
  }
  const kerbTop = road + G.kerbTall;
  /** The paving: level with the kerb, but rising with the ground at the back
   *  of it, which is higher by the wall than it is by the road. */
  const paved: Lie = (x, z) => Math.max(kerbTop, lie(x, z) + G.proud);
  const setts = new Paint(G.setts, LAYER.setts);
  const kerb = new Paint(G.kerbStone, LAYER.concrete);
  const tread = (
    corners: ReadonlyArray<Spot>,
    y: Lie,
    paint: THREE.Color,
  ): void => {
    const [p, q, r, t] = corners.map(c => v(c, y(...c)));
    b.quad(p, q, r, t, UP, paint);
    decks.quad(p, q, r, t);
  };
  /** A face standing up along the front of something, down to the road. */
  const riser = (p: Spot, q: Spot, top: number, towards: Spot): void => {
    b.quad(
      v(p, road - 0.3),
      v(q, road - 0.3),
      v(q, top),
      v(p, top),
      {x: towards[0], y: 0, z: towards[1]},
      kerb,
    );
  };
  /** Paving from one distance along to another, and from so far out to the
   *  wall. Where it stops by Crowley's Quay it stops on a slant. */
  const pave = (from: number, to: number, front: number): void => {
    const end = (o: number): number =>
      to < G.ends[0]
        ? to
        : G.ends[0] +
          ((G.ends[1] - G.ends[0]) * (o - G.edge)) / (G.back - G.edge);
    const along = Math.max(1, Math.round((to - from) / 2));
    const across = 3;
    const spot = (i: number, j: number): Spot => {
      const o = front + ((G.back - front) * j) / across;
      return quay.at(from + ((end(o) - from) * i) / along, o);
    };
    for (let i = 0; i < along; i++) {
      for (let j = 0; j < across; j++) {
        tread(
          [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)],
          paved,
          setts,
        );
      }
      const [dx, dz] = quay.way(from + ((to - from) * (i + 0.5)) / along);
      const [p, q] = [spot(i, 0), spot(i + 1, 0)];
      riser(p, q, paved(...p), [dz, -dx]);
    }
    // And its two ends, or there is daylight under it from the side.
    for (const [i, sign] of [
      [0, -1],
      [along, 1],
    ]) {
      const [dx, dz] = quay.way(i ? to : from);
      for (let j = 0; j < across; j++) {
        const [p, q] = [spot(i, j), spot(i, j + 1)];
        b.quad(
          v(p, road - 0.3),
          v(q, road - 0.3),
          v(q, paved(...q)),
          v(p, paved(...p)),
          {x: dx * sign, y: 0, z: dz * sign},
          kerb,
        );
      }
    }
  };
  pave(0, G.bay[0], G.edge);
  pave(G.bay[0], G.bay[1], G.kerb);
  pave(G.bay[1], G.ends[0], G.edge);

  // The coach bay, with a white line along the side of the road.
  const red = new Paint(G.red, LAYER.tarmac);
  const bayTop: Lie = () => road + G.bayProud;
  for (let s = G.bay[0]; s < G.bay[1]; s += 2) {
    const t = Math.min(G.bay[1], s + 2);
    tread(
      [
        quay.at(s, G.edge),
        quay.at(t, G.edge),
        quay.at(t, G.kerb),
        quay.at(s, G.kerb),
      ],
      bayTop,
      red,
    );
    tread(
      [
        quay.at(s, G.edge - 0.1),
        quay.at(t, G.edge - 0.1),
        quay.at(t, G.edge + 0.02),
        quay.at(s, G.edge + 0.02),
      ],
      () => road + G.bayProud + 0.01,
      WHITE,
    );
  }

  // The low wall, and the rubble one that turns the corner at the end of it.
  const wallLine: Array<Spot> = [];
  for (let s = G.wall.from; s < G.wall.to; s += 3) {
    wallLine.push(quay.at(s, G.wall.out));
  }
  wallLine.push(quay.at(G.wall.to, G.wall.out));
  wallAlong(
    b,
    wallLine,
    paved,
    G.wall.tall,
    G.wall.thick,
    new Paint(G.render, LAYER.render),
    new Paint(G.cope, LAYER.concrete),
  );
  const rubble = new Paint(G.stone, LAYER.stone);
  wallAlong(
    b,
    G.rubble.map(([s, o]) => quay.at(s, o)),
    paved,
    G.rubbleTall,
    0.45,
    rubble,
    rubble,
  );

  // The memorial: a square pillar, and the two brothers' heads on it.
  {
    const at = quay.at(...G.memorial);
    const [dx, dz] = quay.way(G.memorial[0]);
    const y = paved(...at);
    const ashlar = new Paint(0x8a877f, LAYER.ashlar);
    const bronze = new THREE.Color(0x4a4a3c);
    b.box(at[0], y, at[1], dx, dz, 1.3, 0.8, 1.45, ashlar);
    b.box(at[0], y + 1.45, at[1], dx, dz, 1.45, 0.95, 0.12, ashlar);
    for (const side of [-0.32, 0.32]) {
      const [x, z] = [at[0] + dx * side, at[1] + dz * side];
      drum(b, x, y + 1.57, z, 0.17, 0.09, 0.2, 8, bronze);
      drum(b, x, y + 1.77, z, 0.1, 0.12, 0.14, 8, bronze);
      drum(b, x, y + 1.91, z, 0.12, 0.07, 0.12, 8, bronze);
    }
    solids.add(
      [
        [-0.7, -0.45],
        [0.7, -0.45],
        [0.7, 0.45],
        [-0.7, 0.45],
      ].map(([a, c]) => ({
        x: at[0] + dx * a - dz * c,
        z: at[1] + dz * a + dx * c,
      })),
      y + 1.57,
    );
  }

  // The sails.
  for (const sail of G.sails) {
    const centre = quay.at(...sail.at);
    const y = paved(...centre) - 0.05;
    const turn = (sail.heading * Math.PI) / 180;
    const [dx, dz] = [Math.sin(turn), -Math.cos(turn)];
    const long = Math.max(...sail.slabs.map(s => Math.max(s.foot, s.head)));
    const wide = Math.max(...sail.slabs.map(s => s.wide[0]));
    const place = (d: number, up: number, u: number): THREE.Vector3 =>
      new THREE.Vector3(
        centre[0] + dx * (d - long / 2) - dz * u,
        y + up,
        centre[1] + dz * (d - long / 2) + dx * u,
      );
    sail.slabs.forEach((spec, k) => {
      const inward = spec.foot < spec.head ? 1 : -1;
      const stone = G.granite[sail.twin ? 0 : k];
      slab(b, place, spec, inward, new Paint(stone, LAYER.concrete));
    });
    // What it is to climb and to bump into: as high as its own outline at
    // each spot along it, so that the low end of one is a ramp to run up.
    const [front, prop] = sail.slabs;
    const height = (x: number, z: number): number => {
      const d = (x - centre[0]) * dx + (z - centre[1]) * dz + long / 2;
      // Up whichever slab is on that side: `lean` the other way about.
      const one = d * 2 < front.head + prop.head ? front : prop;
      const share = (d - one.foot) / (one.head - one.foot);
      const left = 1 - Math.min(1, Math.max(0, share));
      return y + one.tall * (1 - left ** (1 / one.bow));
    };
    const corner = (d: number, u: number): {x: number; z: number} => {
      const p = place(d, 0, u);
      return {x: p.x, z: p.z};
    };
    const ring = [
      corner(0, -wide / 2),
      corner(long, -wide / 2),
      corner(long, wide / 2),
      corner(0, wide / 2),
    ];
    const ramp = sail.slabs.every(
      s => s.bow === 1 && s.tall < Math.abs(s.head - s.foot) * RAMP.steepest,
    );
    solids.add(ring, height, Infinity, {ramp});
    slides.add(ring, height, ramp);
  }

  // What stands about on the paving.
  const wood = new THREE.Color(G.seatWood);
  for (const [s, o] of G.seats) {
    const at = quay.at(s, o);
    const [dx, dz] = quay.way(s);
    bench(b, v(at, paved(...at)), look([dz, -dx]), wood);
  }
  for (const [s, o] of G.tubs) {
    const at = quay.at(s, o);
    planter(b, v(at, paved(...at)), random);
  }
  for (const [s, o] of G.bins) {
    const at = quay.at(s, o);
    bin(b, at[0], paved(...at), at[1]);
  }
  for (const [s, o] of G.hoops) {
    const [dx, dz] = quay.way(s);
    const [p, q] = [quay.at(s - 0.45, o), quay.at(s + 0.45, o)];
    const y = paved(...p);
    pipe(b, v(p, y), v(p, y + 0.8), 0.025, IRON);
    pipe(b, v(q, y), v(q, y + 0.8), 0.025, IRON);
    pipe(b, v(p, y + 0.8), v(q, y + 0.8), 0.025, IRON);
    // Red tape round the top rail of each, as was there to be seen.
    b.box(
      (p[0] + q[0]) / 2,
      y + 0.77,
      (p[1] + q[1]) / 2,
      dx,
      dz,
      0.5,
      0.06,
      0.06,
      new THREE.Color(0xb23a2e),
    );
  }
  for (const [s, o] of G.lamps) {
    const at = quay.at(s, o);
    const [dx, dz] = quay.way(s);
    lamp(b, v(at, paved(...at)), G.lampTall, [dz, -dx]);
  }
  for (const [s, o] of G.signs) {
    const at = quay.at(s, o);
    const [dx, dz] = quay.way(s);
    const y = paved(...at);
    drum(b, at[0], y, at[1], 0.035, 0.035, 2.5, 6, STEEL);
    b.box(at[0], y + 1.95, at[1], dx, dz, 0.42, 0.03, 0.55, WHITE);
    stems.add(at[0], at[1], 0.05);
  }

  quaySide(b, quay, 0, G.quaySide.to, road, lie, shore);

  // ---- the park -----------------------------------------------------------
  const park = ruler(G.parkRoad);
  let street = -Infinity;
  for (let s = G.path.from; s <= G.path.to; s += 4) {
    street = Math.max(street, lie(...park.at(s, 0)));
  }
  const pathTop: Lie = () => street + G.kerbTall;
  const flags = new Paint(G.path.flags, LAYER.flags);
  for (let s = G.path.from; s < G.path.to; s += 2) {
    const t = Math.min(G.path.to, s + 2);
    const [p, q] = [park.at(s, G.edge), park.at(t, G.edge)];
    tread(
      [p, q, park.at(t, G.path.out), park.at(s, G.path.out)],
      pathTop,
      flags,
    );
    const [dx, dz] = park.way(s + 1);
    b.quad(
      v(p, street - 0.3),
      v(q, street - 0.3),
      v(q, street + G.kerbTall),
      v(p, street + G.kerbTall),
      {x: dz, y: 0, z: -dx},
      kerb,
    );
  }

  quaySide(b, park, 0, G.path.to, street, lie, shore);

  // The wall stands on the footpath's side of the drop into the park, level
  // with that along its top, and goes down far enough to hide the drop.
  const W = G.parkWall;
  const parkLine: Array<Spot> = [];
  for (let s = W.from; s < W.to; s += 3) {
    parkLine.push(park.at(s, W.out));
  }
  parkLine.push(park.at(W.to, W.out));
  wallAlong(b, parkLine, pathTop, W.tall, W.thick, rubble, rubble, 1.4);
  for (const s of [W.from, W.to]) {
    gatePier(b, park.at(s, W.out), street + G.kerbTall, park.way(s));
  }

  for (const [s, o] of G.parkSeats) {
    const at = park.at(s, o);
    const [dx, dz] = park.way(s);
    bench(b, v(at, lie(...at)), look([-dz, dx]), wood);
  }
  for (const [s, o] of G.palms) {
    const [x, z] = park.at(s, o);
    const size = 1.5 + random() * 0.5;
    spiky(b, x, lie(x, z), z, size, true, G.palm, random);
    stems.add(x, z, 0.2);
  }
  G.poles.flags.forEach((colour, k) => {
    const s = G.poles.from + k * G.poles.every;
    const [x, z] = park.at(s, G.poles.out);
    const y = lie(x, z);
    const {tall} = G.poles;
    drum(b, x, y, z, 0.055, 0.03, tall, 8, WHITE);
    drum(b, x, y + tall, z, 0.05, 0.02, 0.08, 6, new THREE.Color(0xc9a24a));
    stems.add(x, z, 0.06);
    // Blowing in off the harbour, each a little its own way.
    const blow = 2.2 + random() * 0.5;
    const [fx, fz] = [Math.sin(blow), -Math.cos(blow)];
    const cloth = new THREE.Color(colour);
    const corner = (out: number, up: number): THREE.Vector3 =>
      new THREE.Vector3(
        x + fx * out,
        y + tall - 0.1 - up - out * 0.12,
        z + fz * out,
      );
    for (const side of [-1, 1]) {
      b.quad(
        corner(0.04, 0),
        corner(1.5, 0),
        corner(1.5, 0.9),
        corner(0.04, 0.9),
        {x: -fz * side, y: 0, z: fx * side},
        cloth,
      );
    }
  });
  for (const [s, o] of G.parkLamps) {
    const at = park.at(s, o);
    lamp(b, v(at, lie(...at)), 3.6, null);
  }
  {
    const {from, to, every} = G.stumps;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    for (let d = 0; d <= long; d += every) {
      const x = from[0] + ((to[0] - from[0]) * d) / long;
      const z = from[1] + ((to[1] - from[1]) * d) / long;
      stump(b, x, lie(x, z), z);
    }
  }

  // The fountain: a round pool in a ring of stone, on an apron of setts, with
  // white sails standing in the middle of it.
  {
    const F = G.fountain;
    const [x, z] = F.at;
    const y = lie(x, z);
    const cope = new Paint(0xa39f94, LAYER.concrete);
    const water = new THREE.Color(0x3f6f7c);
    drum(b, x, y - 0.3, z, F.apron, F.apron, 0.34, 36, setts, setts);
    drum(b, x, y, z, F.pool + 0.3, F.pool + 0.3, 0.5, 32, cope, cope);
    drum(b, x, y, z, F.pool, F.pool, 0.51, 32, water, water);
    drum(b, x, y, z, 1.25, 1.15, 0.8, 16, cope, cope);
    for (let k = 0; k < F.sails; k++) {
      const turn = (k / F.sails) * Math.PI * 2 + 0.4;
      const [dx, dz] = [Math.sin(turn), -Math.cos(turn)];
      const place = (d: number, up: number, u: number): THREE.Vector3 =>
        new THREE.Vector3(
          x + dx * (d + 0.3) - dz * u,
          y + 0.8 + up,
          z + dz * (d + 0.3) + dx * u,
        );
      slab(
        b,
        place,
        {
          foot: 0,
          head: 0.5,
          tall: 2.1,
          bow: 1.7,
          thick: 0.07,
          wide: [1.2, 0.04],
        },
        1,
        WHITE,
      );
    }
    const edge = Array.from({length: 12}, (_, k) => {
      const a = (k / 12) * Math.PI * 2;
      return {
        x: x + Math.cos(a) * (F.pool + 0.3),
        z: z + Math.sin(a) * (F.pool + 0.3),
      };
    });
    solids.add(edge, y + 0.5);
  }

  playground(b, lie, random);

  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  return group;
}

function playground(b: MeshBuilder, lie: Lie, random: () => number): void {
  const P = TOWN_PARK.playground;
  const [a, east, north, west] = P.ring;
  const long = Math.hypot(east[0] - a[0], east[1] - a[1]);
  const deep = Math.hypot(west[0] - a[0], west[1] - a[1]);
  const u: Spot = [(east[0] - a[0]) / long, (east[1] - a[1]) / long];
  const w: Spot = [(west[0] - a[0]) / deep, (west[1] - a[1]) / deep];
  // One level for the whole of it: a swing on a slope looks broken.
  const floor = Math.max(...P.ring.map(([x, z]) => lie(x, z))) + P.proud;
  const at = (i: number, j: number, up = 0): THREE.Vector3 =>
    new THREE.Vector3(
      a[0] + u[0] * i + w[0] * j,
      floor + up,
      a[1] + u[1] * i + w[1] * j,
    );

  const pad = new Paint(P.pad, LAYER.concrete);
  const corners = P.ring.map(([x, z]) => new THREE.Vector3(x, floor, z));
  b.quad(corners[0], corners[1], corners[2], corners[3], UP, pad);
  decks.quad(corners[0], corners[1], corners[2], corners[3]);
  // Its edge, down to the grass.
  corners.forEach((p, k) => {
    const q = corners[(k + 1) % 4];
    const heart = at(long / 2, deep / 2);
    const n = new THREE.Vector3((p.x + q.x) / 2, floor, (p.z + q.z) / 2)
      .sub(heart)
      .normalize();
    b.quad(
      p.clone().setY(floor - 0.6),
      q.clone().setY(floor - 0.6),
      q,
      p,
      n,
      pad,
    );
  });

  // Railings all round, with a way in half way along the side by the park.
  const level: Lie = () => floor;
  const gap = P.gate / 2;
  const mid: Spot = [(north[0] + west[0]) / 2, (north[1] + west[1]) / 2];
  railing(
    b,
    [
      [mid[0] + u[0] * gap, mid[1] + u[1] * gap],
      north,
      east,
      a,
      west,
      [mid[0] - u[0] * gap, mid[1] - u[1] * gap],
    ],
    level,
    "iron",
    P.rail,
  );

  const timber = new Paint(P.timber, LAYER.planks);
  const roof = new THREE.Color(P.roof);
  const yellow = new THREE.Color(P.slide);
  const red = new THREE.Color(P.red);
  const blue = new THREE.Color(P.blue);
  const steel = new THREE.Color(0x9aa2a6);
  const dark = new THREE.Color(0x26282b);

  // The tower: four posts, a floor, a pointed green roof, a slide down one
  // side and a ladder up the other.
  {
    const [i, j] = P.tower;
    const half = 0.8;
    for (const [di, dj] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const p = at(i + di * half, j + dj * half);
      b.box(p.x, p.y, p.z, u[0], u[1], 0.12, 0.12, 3, timber);
      stems.add(p.x, p.z, 0.1);
    }
    const mid = at(i, j);
    b.box(mid.x, mid.y + 1.4, mid.z, u[0], u[1], 1.72, 1.72, 0.1, timber);
    for (const [dj, lengthways] of [
      [-1, true],
      [1, true],
    ] as const) {
      const p = at(i, j + dj * half, 1.5);
      if (lengthways) {
        b.box(p.x, p.y, p.z, u[0], u[1], 1.72, 0.05, 0.75, timber);
      }
    }
    const eaves = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([di, dj]) => at(i + di * 1.1, j + dj * 1.1, 3));
    const peak = at(i, j, 4);
    eaves.forEach((p, k) => {
      const q = eaves[(k + 1) % 4];
      facing(b, [p, q, peak, peak], at(i, j, 3), roof);
    });
    b.quad(eaves[0], eaves[1], eaves[2], eaves[3], {x: 0, y: -1, z: 0}, roof);
    // The slide.
    const top = [at(i + half, j - 0.28, 1.5), at(i + half, j + 0.28, 1.5)];
    const foot = [at(i + 3.6, j - 0.28, 0.12), at(i + 3.6, j + 0.28, 0.12)];
    for (const n of [UP, {x: 0, y: -1, z: 0}]) {
      b.quad(top[0], top[1], foot[1], foot[0], n, yellow);
    }
    for (const e of [0, 1]) {
      pipe(
        b,
        top[e].clone().setY(top[e].y + 0.12),
        foot[e].clone().setY(foot[e].y + 0.12),
        0.03,
        yellow,
      );
    }
    // The ladder.
    const rails = [at(i - half, j - 0.25, 1.5), at(i - half, j + 0.25, 1.5)];
    const feet = [at(i - 1.5, j - 0.25), at(i - 1.5, j + 0.25)];
    for (const e of [0, 1]) {
      pipe(b, feet[e], rails[e], 0.03, steel);
    }
    for (let k = 1; k < 6; k++) {
      pipe(
        b,
        feet[0].clone().lerp(rails[0], k / 6),
        feet[1].clone().lerp(rails[1], k / 6),
        0.02,
        steel,
      );
    }
  }

  // Two swings on a frame.
  {
    const [i, j] = P.swings;
    const tall = 2.3;
    const ends = [at(i - 1.7, j, tall), at(i + 1.7, j, tall)];
    pipe(b, ends[0], ends[1], 0.04, blue);
    for (const e of [-1.7, 1.7]) {
      for (const lean of [-0.9, 0.9]) {
        const foot = at(i + e, j + lean);
        pipe(b, foot, at(i + e, j, tall), 0.04, blue);
        stems.add(foot.x, foot.z, 0.06);
      }
    }
    for (const e of [-0.8, 0.8]) {
      const swung = (random() - 0.5) * 0.5;
      const seat = at(i + e, j + swung, 0.5);
      b.box(seat.x, seat.y, seat.z, u[0], u[1], 0.46, 0.18, 0.04, dark);
      for (const side of [-0.21, 0.21]) {
        pipe(
          b,
          at(i + e + side, j, tall),
          at(i + e + side, j + swung, 0.54),
          0.008,
          steel,
        );
      }
    }
  }

  // A roundabout.
  {
    const [i, j] = P.roundabout;
    const p = at(i, j);
    drum(b, p.x, p.y, p.z, 0.12, 0.12, 0.2, 8, dark);
    drum(b, p.x, p.y + 0.2, p.z, 0.95, 0.95, 0.1, 20, red, blue);
    drum(b, p.x, p.y + 0.3, p.z, 0.05, 0.05, 0.75, 8, steel);
    for (let k = 0; k < 4; k++) {
      const turn = (k / 4) * Math.PI * 2 + 0.5;
      const rim = new THREE.Vector3(
        p.x + Math.cos(turn) * 0.85,
        p.y + 0.3,
        p.z + Math.sin(turn) * 0.85,
      );
      const hand = rim.clone().setY(p.y + 1);
      pipe(b, rim, hand, 0.018, steel);
      pipe(b, hand, new THREE.Vector3(p.x, p.y + 1, p.z), 0.018, steel);
    }
  }

  // Something to rock on, on a spring.
  {
    const [i, j] = P.rocker;
    const p = at(i, j);
    drum(b, p.x, p.y, p.z, 0.08, 0.08, 0.4, 8, steel);
    b.box(p.x, p.y + 0.4, p.z, u[0], u[1], 0.85, 0.24, 0.32, red);
    const head = at(i + 0.5, j, 0.6);
    b.box(head.x, head.y, head.z, u[0], u[1], 0.3, 0.22, 0.34, yellow);
    pipe(
      b,
      at(i + 0.25, j - 0.25, 0.85),
      at(i + 0.25, j + 0.25, 0.85),
      0.018,
      dark,
    );
    pipe(b, at(i + 0.25, j, 0.7), at(i + 0.25, j, 0.85), 0.018, dark);
  }

  // A see-saw, one end down.
  {
    const [i, j] = P.seesaw;
    const p = at(i, j);
    drum(b, p.x, p.y, p.z, 0.09, 0.09, 0.5, 8, steel);
    const low = at(i - 1.5, j, 0.22);
    const high = at(i + 1.5, j, 0.8);
    pipe(b, low, high, 0.05, blue);
    for (const end of [low, high]) {
      b.box(end.x, end.y + 0.04, end.z, u[0], u[1], 0.4, 0.26, 0.05, yellow);
    }
  }

  {
    const [i, j] = P.seat;
    bench(b, at(i, j), Math.atan2(-u[0], u[1]), new THREE.Color(P.timber));
  }
}
