import * as THREE from "three";
import {BISCUIT, HORSES, STABLES, UNICORN} from "../config";
import {t as say} from "../core/words";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {dress, townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {Frame} from "./frame";
import {wallBetween} from "./openings";
import {lowWalls} from "./lowWalls";
import {placard} from "./signs";
import {solids} from "./solids";
import type {Streets} from "./streets";

// The two ranges of stables at Ringrone: a row of rooms with nothing in them
// but a bit of hay and a tub of dinner, each with a door on to the yard. There is no latch on the
// doors. They swing both ways when somebody walks into them, on foot or on a
// horse, and swing shut again after.
//
// Where they stand is off the map, and that they are stables off a satellite
// picture; what they are like inside is made up.

type Spot = readonly [number, number];

const DOWN = {x: 0, y: -1, z: 0};

/** Whether a spot is in the yard in front of the doors. Bushes are scattered
 *  behind houses by chance, and there is a house near enough for one to come up
 *  between the horses and the way out. */
export function inYard(x: number, z: number): boolean {
  return STABLES.ranges.some(({left, right}) => {
    const [dx, dz] = [right[0] - left[0], right[1] - left[1]];
    const share =
      ((x - left[0]) * dx + (z - left[1]) * dz) / (dx * dx + dz * dz);
    const k = Math.min(1, Math.max(0, share));
    const [ax, az] = [x - left[0] - dx * k, z - left[1] - dz * k];
    return ax * ax + az * az < STABLES.yard ** 2;
  });
}

/** Whether a spot is in one of the stables, or nearer to it than `by`. They
 *  have rooms that are not on the map. */
export function byStables(x: number, z: number, by: number): boolean {
  return STABLES.ranges.some(({left, right, deep}) => {
    const [dx, dz] = [right[0] - left[0], right[1] - left[1]];
    const long = Math.hypot(dx, dz);
    const [px, pz] = [x - left[0], z - left[1]];
    const along = (px * dx + pz * dz) / long;
    const back = (px * dz - pz * dx) / long;
    return along > -by && along < long + by && back > -by && back < deep + by;
  });
}

/** One room: the middle of its doorway, the way in from there, how far it is to
 *  the back wall, and how wide it is. */
export interface Stall {
  x: number;
  z: number;
  into: THREE.Vector3;
  deep: number;
  wide: number;
}

export interface Stables {
  group: THREE.Group;
  doors: SwingDoors;
  /** In the order that HORSES.herd counts them. */
  stalls: ReadonlyArray<Stall>;
}

export function buildStables(streets: Streets): Stables {
  const S = STABLES;
  const b = new MeshBuilder();
  b.bare(0.35);
  const random = rng(77);
  const doors = new SwingDoors();
  const stalls: Array<Stall> = [];
  for (const r of S.ranges) {
    // As high as the ground is where it is highest under it.
    const bare = wallBetween(b, r.left, r.right, 0);
    let foot = -Infinity;
    for (let u = 0; u <= 1; u += 0.25) {
      for (let d = 0; d <= 1; d += 0.25) {
        const p = bare.f.at(bare.wide * u, r.deep * d, 0);
        foot = Math.max(foot, streets.top(p.x, p.z));
      }
    }
    range(b, r, foot + 0.03, random, doors, stalls, streets.top);
  }
  // And a heap out in the sun, which is the cat's.
  const {at, wide, high, stalks} = BISCUIT.bed;
  const bed = new Frame(b, at, [0, 1], streets.top(...at));
  hay(b, bed, 0, 0, wide, random, () => true, high, stalks);
  const group = b.tiles(townMaterial());
  group.add(doors.group);
  return {group, doors, stalls};
}

function range(
  b: MeshBuilder,
  r: (typeof STABLES.ranges)[number],
  foot: number,
  random: () => number,
  doors: SwingDoors,
  stalls: Array<Stall>,
  lie: (x: number, z: number) => number,
): void {
  const S = STABLES;
  const {f, wide} = wallBetween(b, r.left, r.right, foot);
  const {deep, eave, rooms, tall} = r;
  const t = S.thick;
  const outside = new Paint(S.wall, LAYER.boards);
  const within = new Paint(S.inside, LAYER.planks);
  const post = new Paint(S.post, LAYER.planks);
  const ridge = eave + (deep / 2) * S.pitch;
  const roofAt = (d: number): number =>
    eave + (deep / 2 - Math.abs(d - deep / 2)) * S.pitch;

  /** A wall from one spot to another, both sides of it and its ends, that
   *  cannot be walked through. */
  const wall = (
    [u0, u1]: Spot,
    [d0, d1]: Spot,
    [y0, y1]: Spot,
    colours: {front: Paint; back: Paint},
    solid = true,
  ): void => {
    const long = u1 - u0 > d1 - d0;
    const side = (
      a: Spot,
      c: Spot,
      n: THREE.Vector3,
      color: THREE.Color,
    ): void =>
      b.quad(
        f.at(a[0], a[1], y0),
        f.at(c[0], c[1], y0),
        f.at(c[0], c[1], y1),
        f.at(a[0], a[1], y1),
        n,
        color,
      );
    side([u0, d0], [u1, d0], f.front, long ? colours.front : post);
    side([u0, d1], [u1, d1], f.back, long ? colours.back : post);
    side([u0, d0], [u0, d1], f.left, long ? post : colours.front);
    side([u1, d0], [u1, d1], f.right, long ? post : colours.back);
    if (y0 > 0) {
      b.quad(
        f.at(u0, d0, y0),
        f.at(u1, d0, y0),
        f.at(u1, d1, y0),
        f.at(u0, d1, y0),
        DOWN,
        post,
      );
    }
    if (solid) {
      solids.add(
        [f.at(u0, d0, 0), f.at(u1, d0, 0), f.at(u1, d1, 0), f.at(u0, d1, 0)],
        foot + y1,
      );
    }
  };
  const skins = {front: outside, back: within};

  const corner = f.at(0, 0, 0);
  lowWalls.indoors.push((x, z) => {
    const u = (x - corner.x) * f.right.x + (z - corner.z) * f.right.z;
    const d = (x - corner.x) * f.back.x + (z - corner.z) * f.back.z;
    const edge = S.ramp + 0.1;
    return u > -0.5 && u < wide + 0.5 && d > -edge && d < deep + 0.5;
  });

  // The walls. Those between the rooms, and at the ends, go up to the roof.
  const room = wide / rooms;
  for (let k = 0; k <= rooms; k++) {
    const u = k === 0 ? t / 2 : k === rooms ? wide - t / 2 : room * k;
    const front = k === 0 ? outside : within;
    const back = k === rooms ? outside : within;
    wall([u - t / 2, u + t / 2], [0, deep], [-0.7, eave], {front, back});
    for (const [s, n, color] of [
      [-1, f.left, front],
      [1, f.right, back],
    ] as const) {
      const at = u + (s * t) / 2;
      b.tri(
        f.at(at, 0, eave),
        f.at(at, deep, eave),
        f.at(at, deep / 2, ridge),
        n,
        color,
      );
    }
  }
  wall([0, wide], [deep - t, deep], [-0.7, eave], {
    front: within,
    back: outside,
  });
  const half = S.door / 2;
  for (let k = 0; k < rooms; k++) {
    const mid = room * (k + 0.5);
    wall([room * k, mid - half], [0, t], [-0.7, eave], skins);
    wall([mid + half, room * (k + 1)], [0, t], [-0.7, eave], skins);
    wall([mid - half, mid + half], [0, t], [tall, eave], skins, false);
    // A stout frame round the doorway.
    for (const s of [-1, 1]) {
      f.box(mid + s * (half + 0.05), t / 2, 0, 0.1, t + 0.08, tall, post);
    }
    f.box(mid, t / 2, tall - 0.02, S.door + 0.2, t + 0.08, 0.12, post);
    const owner = HORSES.herd.find(h => h.stable === stalls.length);
    const whose = owner?.name;
    if (owner) {
      const {past, ahead} = HORSES.stabled;
      const big = owner.scale * (owner.breed === "shetland" ? 0.7 : 1);
      tub(b, f, mid, deep / 2 + past + ahead * big, big, k, random);
    }
    const {x, z} = f.at(mid, 0, 0);
    stalls.push({x, z, into: f.back.clone(), deep, wide: room});
    // The hinges on the same side all along, as somebody going in sees them.
    doors.add(
      f.at(mid - half + 0.02, t / 2, 0.04),
      f.right,
      f.back,
      S.door - 0.05,
      tall - 0.1,
      k + Math.round(wide),
      whose && say(whose),
    );

    // The floor, swept but for the corner with the hay in it.
    b.quad(
      f.at(room * k, 0, 0),
      f.at(room * (k + 1), 0, 0),
      f.at(room * (k + 1), deep, 0),
      f.at(room * k, deep, 0),
      UP,
      vary(new Paint(S.floor, LAYER.concrete), random, 0.06),
    );
    decks.quad(
      f.at(room * k, 0, 0),
      f.at(room * (k + 1), 0, 0),
      f.at(room * (k + 1), deep, 0),
      f.at(room * k, deep, 0),
    );
    // The ground falls away along the front: a little ramp up to each door.
    const step = new Paint(S.floor, LAYER.concrete);
    const ends = [mid - half - 0.1, mid + half + 0.1];
    const low = ends.map(u => {
      const p = f.at(u, -S.ramp, 0);
      p.y = Math.min(p.y - 0.02, lie(p.x, p.z) - 0.01);
      return p;
    });
    const high = ends.map(u => f.at(u, 0, 0));
    b.quad(low[0], low[1], high[1], high[0], UP, step);
    decks.quad(low[0], low[1], high[1], high[0]);
    for (const n of [0, 1]) {
      const under = f.at(ends[n], 0, -0.7);
      b.tri(low[n], high[n], under, n ? f.right : f.left, step);
    }
    const s = random() < 0.5 ? -1 : 1;
    hay(
      b,
      f,
      mid + s * (room / 2 - 0.85),
      deep - 0.95 - random() * 0.25,
      0.62 + random() * 0.2,
      random,
      (u, d) =>
        u > room * k + t &&
        u < room * (k + 1) - t &&
        d > t + 0.6 &&
        d < deep - t - 0.05,
      undefined,
      whose === UNICORN ? S.rainbow.stalks : undefined,
      whose === UNICORN,
    );
  }

  // The roof: tin on top, boards underneath.
  const tin = new Paint(r.roof, LAYER.corrugated);
  const under = new Paint(S.under, LAYER.planks);
  const over = S.over;
  const sheets = Math.round(wide);
  for (const [d0, out] of [
    [-over, f.front],
    [deep + over, f.back],
  ] as const) {
    const lean = out.clone().multiplyScalar(S.pitch).setY(1);
    const low = eave - over * S.pitch;
    for (let k = 0; k < sheets; k++) {
      const u0 = -over + ((wide + over * 2) * k) / sheets;
      const u1 = -over + ((wide + over * 2) * (k + 1)) / sheets;
      b.quad(
        f.at(u0, d0, low + 0.1),
        f.at(u1, d0, low + 0.1),
        f.at(u1, deep / 2, ridge + 0.1),
        f.at(u0, deep / 2, ridge + 0.1),
        lean,
        vary(tin, random, 0.05),
      );
    }
    b.quad(
      f.at(-over, d0, low),
      f.at(wide + over, d0, low),
      f.at(wide + over, deep / 2, ridge),
      f.at(-over, deep / 2, ridge),
      lean.clone().negate(),
      under,
    );
    // The edge of it, along the eaves and up both gables.
    const edge = (p: THREE.Vector3, q: THREE.Vector3, n: THREE.Vector3): void =>
      b.quad(
        p,
        q,
        q.clone().setY(q.y + 0.1),
        p.clone().setY(p.y + 0.1),
        n,
        post,
      );
    edge(f.at(-over, d0, low), f.at(wide + over, d0, low), out);
    edge(f.at(-over, d0, low), f.at(-over, deep / 2, ridge), f.left);
    edge(
      f.at(wide + over, d0, low),
      f.at(wide + over, deep / 2, ridge),
      f.right,
    );
  }
  // It is gone in under, and not through.
  const origin = f.at(0, 0, 0);
  const height = (x: number, z: number): number =>
    foot + 0.1 + roofAt((x - origin.x) * f.back.x + (z - origin.z) * f.back.z);
  solids.add(
    [
      f.at(-over, -over, 0),
      f.at(wide + over, -over, 0),
      f.at(wide + over, deep + over, 0),
      f.at(-over, deep + over, 0),
    ],
    height,
    0.12,
  );
}

/** A rubber tub with oats in it, and carrots and apples on top. */
function tub(
  b: MeshBuilder,
  f: Frame,
  u: number,
  d: number,
  big: number,
  which: number,
  random: () => number,
): void {
  const T = STABLES.tub;
  const around = 18;
  const rubber = new THREE.Color(T.colours[which % T.colours.length]);
  const dark = rubber.clone().multiplyScalar(0.6);
  const oats = new THREE.Color(T.oats);
  const at = (k: number, r: number, y: number): THREE.Vector3 => {
    const a = (k / around) * Math.PI * 2;
    return f.at(u + Math.cos(a) * r * big, d + Math.sin(a) * r * big, y * big);
  };
  const lip = 0.022;
  const level = T.foot + ((T.top - T.foot) * T.full) / T.tall - lip;
  for (let k = 0; k < around; k++) {
    const out = at(k + 0.5, 1, 0)
      .sub(at(k + 0.5, 0, 0))
      .setY(0);
    const ring = (
      [r0, y0]: Spot,
      [r1, y1]: Spot,
      n: THREE.Vector3 | typeof UP,
      color: THREE.Color,
    ): void =>
      b.quad(
        at(k, r0, y0),
        at(k + 1, r0, y0),
        at(k + 1, r1, y1),
        at(k, r1, y1),
        n,
        color,
      );
    ring([T.foot, 0], [T.top, T.tall], out, rubber);
    ring([T.top, T.tall], [T.top - lip, T.tall], UP, rubber);
    ring([T.top - lip, T.tall], [level, T.full], out.clone().negate(), dark);
    // Heaped a little in the middle.
    b.tri(
      at(k, level, T.full),
      at(k + 1, level, T.full),
      at(k, 0, T.full + 0.03),
      UP,
      vary(oats, random, 0.16),
    );
  }
  /** Something round and lying down, so wide at each step along it. */
  const lump = (
    [x, z]: Spot,
    way: number,
    long: number,
    widths: ReadonlyArray<number>,
    color: THREE.Color,
  ): void => {
    const sides = 8;
    const wide = Math.max(...widths);
    const spot = (n: number, j: number): THREE.Vector3 => {
      const a = (j / sides) * Math.PI * 2;
      const l = (n / (widths.length - 1) - 0.5) * long;
      const w = Math.cos(a) * widths[n];
      return f.at(
        u + (x + Math.cos(way) * l - Math.sin(way) * w) * big,
        d + (z + Math.sin(way) * l + Math.cos(way) * w) * big,
        (T.full + 0.02 + wide * 0.6 + Math.sin(a) * widths[n]) * big,
      );
    };
    for (let n = 0; n + 1 < widths.length; n++) {
      const middle = f.at(
        u + x * big,
        d + z * big,
        (T.full + 0.02 + wide * 0.6) * big,
      );
      for (let j = 0; j < sides; j++) {
        const [p, q, r, s] = [
          spot(n, j),
          spot(n + 1, j),
          spot(n + 1, j + 1),
          spot(n, j + 1),
        ];
        const out = p.clone().add(r).multiplyScalar(0.5).sub(middle);
        b.quad(p, q, r, s, out, color);
      }
    }
  };
  const orange = new THREE.Color(T.carrot);
  const leaf = new THREE.Color(T.leaf);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + random();
    const r = 0.08 + random() * 0.08;
    const spot = [Math.cos(a) * r, Math.sin(a) * r] as const;
    if (k % 2) {
      const color = new THREE.Color(T.apples[(k >> 1) % T.apples.length]);
      const ball = [0, 0.024, 0.034, 0.036, 0.032, 0.02, 0];
      lump(spot, a, 0.072, ball, vary(color, random, 0.08));
      continue;
    }
    const way = a + 1.2 + random();
    const root = [0.001, 0.01, 0.016, 0.02, 0.022, 0.012];
    lump(spot, way, 0.19, root, vary(orange, random, 0.08));
    const top = [
      spot[0] + Math.cos(way) * 0.12,
      spot[1] + Math.sin(way) * 0.12,
    ] as const;
    lump(top, way, 0.06, [0.005, 0.013, 0.004], leaf);
  }
}

/** A forkful of hay in a corner, and what has been trodden off it. */
function hay(
  b: MeshBuilder,
  f: Frame,
  u: number,
  d: number,
  wide: number,
  random: () => number,
  fits: (u: number, d: number) => boolean,
  tall = wide * 0.5,
  stalks: number = STABLES.stalks,
  rainbow = false,
): void {
  const S = STABLES;
  const straw = S.hay.map(c => new THREE.Color(c));
  /** `which` of the seven colours it is, if it is a rainbow. */
  const pick = (which: number): THREE.Color => {
    const one = straw[Math.floor(random() * straw.length)];
    const {hues, strong, light} = S.rainbow;
    return vary(
      rainbow ? new THREE.Color().setHSL(hues[which % 7], strong, light) : one,
      random,
      0.14,
    );
  };
  const lumps = Array.from({length: 24}, () => 0.8 + random() * 0.4);
  const around = 12;
  const rings = 4;
  const heap = (j: number, i: number): THREE.Vector3 => {
    const a = (i / around) * Math.PI * 2;
    const out = j / rings;
    const r = wide * out * lumps[i % around];
    const y = tall * Math.cos((out * Math.PI) / 2) ** 1.4;
    return f.at(
      u + Math.cos(a) * r,
      d + Math.sin(a) * r,
      y * (j ? lumps[12 + ((i + j) % around)] : 1),
    );
  };
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < around; i++) {
      const [p, q, r, s] = [
        heap(j, i),
        heap(j, (i + 1) % around),
        heap(j + 1, (i + 1) % around),
        heap(j + 1, i),
      ];
      const n = r.clone().sub(p).cross(q.clone().sub(s));
      b.quad(p, q, r, s, n.y < 0 ? n.negate() : n, pick(6 - j * 2));
    }
  }
  // Stalks: sticking out of the heap, and lying about.
  for (let k = 0; k < stalks; k++) {
    const a = random() * Math.PI * 2;
    const loose = k > stalks * 0.62;
    const out = loose ? 0.8 + random() ** 1.6 * 2.6 : Math.sqrt(random());
    const cu = u + Math.cos(a) * out * wide;
    const cd = d + Math.sin(a) * out * wide;
    if (!fits(cu, cd)) {
      continue;
    }
    const y = loose
      ? 0.015
      : tall *
        Math.cos((Math.min(1, out) * Math.PI) / 2) ** 1.4 *
        (rainbow ? 1.06 : 0.95);
    const way = random() * Math.PI * 2;
    const long = 0.1 + random() * 0.14;
    const up = loose ? 0.01 : (random() - 0.25) * 0.14;
    const e = f.at(
      cu + Math.cos(way) * long,
      cd + Math.sin(way) * long,
      Math.max(0.012, y + up),
    );
    const p = f.at(cu, cd, y);
    const w = f
      .at(cu - Math.sin(way) * 0.011, cd + Math.cos(way) * 0.011, 0)
      .sub(f.at(cu, cd, 0));
    b.quad(
      p.clone().add(w),
      e.clone().add(w),
      e.clone().sub(w),
      p.clone().sub(w),
      UP,
      pick(k),
    );
  }
}

interface Door {
  hung: THREE.Group;
  /** Where its hinges are; along it when it is shut; and into the room. */
  x: number;
  z: number;
  foot: number;
  along: THREE.Vector3;
  into: THREE.Vector3;
  wide: number;
  tall: number;
  /** How far open, radians, more than nothing being into the room; and how
   *  fast it is going. */
  open: number;
  going: number;
  /** Nobody has touched it for a while. */
  still: boolean;
}

/** Somebody who might push one: where, and how wide they are. */
export interface Pusher {
  x: number;
  z: number;
  foot: number;
  wide: number;
}

export class SwingDoors {
  readonly group = new THREE.Group();
  private readonly all: Array<Door> = [];
  /** Told when one begins to be pushed, and as one swings past shut: which,
   *  and how fast it is going. */
  onPush: (at: {x: number; z: number}) => void = () => {};
  onShut: (at: {x: number; z: number}, fast: number) => void = () => {};

  add(
    hinge: THREE.Vector3,
    along: THREE.Vector3,
    into: THREE.Vector3,
    wide: number,
    tall: number,
    seed: number,
    name = "",
  ): void {
    const hung = new THREE.Group();
    const mesh = new THREE.Mesh(
      doorShape(wide, tall, seed, name !== ""),
      doorMaterial(),
    );
    mesh.receiveShadow = true;
    hung.add(mesh);
    if (name) {
      hung.add(plate(name, wide, tall));
    }
    hung.position.copy(hinge);
    this.group.add(hung);
    const door: Door = {
      hung,
      x: hinge.x,
      z: hinge.z,
      foot: hinge.y,
      along: along.clone(),
      into: into.clone(),
      wide,
      tall,
      open: 0,
      going: 0,
      still: true,
    };
    this.all.push(door);
    this.turn(door);
  }

  /** The middle of them all, and how far they reach from it. */
  get about(): {x: number; z: number; far: number} {
    const n = this.all.length;
    const x = this.all.reduce((s, d) => s + d.x, 0) / n;
    const z = this.all.reduce((s, d) => s + d.z, 0) / n;
    return {
      x,
      z,
      far: Math.max(...this.all.map(d => Math.hypot(d.x - x, d.z - z))) + 4,
    };
  }

  update(pushers: ReadonlyArray<Pusher>, dt: number): void {
    const S = STABLES.swing;
    for (const door of this.all) {
      const was = door.open;
      const wasStill = door.still;
      if (!door.still) {
        door.going += (-S.spring * door.open - S.drag * door.going) * dt;
        door.open += door.going * dt;
      }
      for (const p of pushers) {
        this.push(door, p, dt);
      }
      if (door.still) {
        continue;
      }
      if (wasStill) {
        this.onPush(door);
      }
      if (was * door.open < 0) {
        this.onShut(door, Math.abs(door.going));
      }
      if (Math.abs(door.open) < 0.006 && Math.abs(door.going) < 0.03) {
        door.open = door.going = 0;
        door.still = true;
      }
      this.turn(door);
    }
  }

  /** Moves a door out of the way of somebody, whichever side they are on. */
  private push(door: Door, p: Pusher, dt: number): void {
    const most = STABLES.swing.most;
    const dx = p.x - door.x;
    const dz = p.z - door.z;
    const far = Math.hypot(dx, dz);
    if (
      far > door.wide + p.wide ||
      far < 0.02 ||
      Math.abs(p.foot - door.foot) > 1.5
    ) {
      return;
    }
    const at = Math.atan2(
      dx * door.into.x + dz * door.into.z,
      dx * door.along.x + dz * door.along.z,
    );
    const room = Math.asin(Math.min(1, p.wide / far));
    const from = door.open;
    if (at < from) {
      if (at + room <= from) {
        return;
      }
      door.open = Math.min(most, at + room);
    } else {
      if (at - room >= from) {
        return;
      }
      door.open = Math.max(-most, at - room);
    }
    const by = (door.open - from) / Math.max(dt, 1e-3);
    if (Math.abs(by) > 0.01) {
      door.going = THREE.MathUtils.clamp(by, -S_MOST, S_MOST);
      door.still = false;
    }
  }

  private turn({hung, along, into, open}: Door): void {
    const x = along.x * Math.cos(open) + into.x * Math.sin(open);
    const z = along.z * Math.cos(open) + into.z * Math.sin(open);
    hung.rotation.y = Math.atan2(-z, x);
  }

  /** Whether a spot is in a door that is as good as shut, so that the camera
   *  comes in after somebody and is not left looking at the boards. */
  hides(p: THREE.Vector3): boolean {
    for (const door of this.all) {
      const dx = p.x - door.x;
      const dz = p.z - door.z;
      if (dx * dx + dz * dz > 9) {
        continue;
      }
      const u = dx * door.along.x + dz * door.along.z;
      const d = dx * door.into.x + dz * door.into.z;
      const over = p.y - door.foot - door.tall;
      if (u > 0 && u < door.wide && Math.abs(d) < 0.5 && over > -0.4) {
        // Nor up in the beam over it.
        return over < 1;
      }
      if (Math.abs(door.open) > 0.5) {
        continue;
      }
      const off = d - Math.sin(door.open) * u;
      if (
        u > -0.1 &&
        u < door.wide + 0.1 &&
        Math.abs(off) < 0.3 &&
        p.y > door.foot - 0.5 &&
        p.y < door.foot + 2.6
      ) {
        return true;
      }
    }
    return false;
  }
}

/** The fastest a push sends one, radians a second. */
const S_MOST = 7;

let wood: THREE.MeshStandardMaterial | null = null;
function doorMaterial(): THREE.MeshStandardMaterial {
  wood ??= dress(
    new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.8}),
  );
  return wood;
}

/** Whose stable it is, painted on a board: for the outside of the door, which is
 *  the side that z points to. */
function plate(name: string, wide: number, tall: number): THREE.Mesh {
  const P = STABLES.plate;
  const [across, high] = [P.wide - 0.08, P.tall - 0.08];
  return placard(
    new THREE.Vector3(wide / 2, tall * P.up, 0.058),
    {x: 0, z: 1},
    across,
    high,
    [384, Math.round((384 * high) / across)],
    (c, w, h) => {
      c.fillStyle = P.board;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = c.fillStyle = P.ink;
      c.lineWidth = 3;
      c.strokeRect(6, 6, w - 12, h - 12);
      c.font = `700 ${h * 0.62}px Georgia, "Times New Roman", serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(name, w / 2, h / 2 + 3, w - 34);
    },
  );
}

/** Upright boards on three rails with braces between them, on both sides, as
 *  it is seen from both; hung from strap hinges at x = 0. */
function doorShape(
  wide: number,
  tall: number,
  seed: number,
  named: boolean,
): THREE.BufferGeometry {
  const S = STABLES;
  const random = rng(seed + 5);
  const at: Array<number> = [];
  const normal: Array<number> = [];
  const colour: Array<number> = [];
  const index: Array<number> = [];
  const box = (
    x: number,
    y: number,
    long: number,
    high: number,
    thick: number,
    color: THREE.Color,
    lean = 0,
  ): void => {
    const g = new THREE.BoxGeometry(long, high, thick);
    g.rotateZ(lean).translate(x, y, 0);
    const from = at.length / 3;
    at.push(...(g.attributes.position.array as Float32Array));
    normal.push(...(g.attributes.normal.array as Float32Array));
    for (let k = 0; k < g.attributes.position.count; k++) {
      colour.push(color.r, color.g, color.b);
    }
    index.push(...Array.from(g.index!.array, k => k + from));
    g.dispose();
  };
  const paint = new THREE.Color(S.paint);
  const boards = 9;
  for (let k = 0; k < boards; k++) {
    const each = wide / boards;
    box(
      each * (k + 0.5),
      tall / 2,
      each - 0.008,
      tall,
      0.034,
      vary(paint, random, 0.09),
    );
  }
  // What shows in the cracks between them.
  box(
    wide / 2,
    tall / 2,
    wide - 0.02,
    tall - 0.02,
    0.012,
    paint.clone().multiplyScalar(0.35),
  );
  const rail = paint.clone().multiplyScalar(0.82);
  const rails = [0.14, tall * 0.53, tall - 0.14];
  for (const y of rails) {
    box(wide / 2, y, wide - 0.03, 0.13, 0.07, vary(rail, random, 0.05));
  }
  for (let k = 0; k < 2; k++) {
    const rise = rails[k + 1] - rails[k] - 0.13;
    const run = wide - 0.2;
    box(
      wide / 2,
      (rails[k] + rails[k + 1]) / 2,
      Math.hypot(rise, run) - 0.08,
      0.11,
      0.064,
      vary(rail, random, 0.05),
      Math.atan2(rise, run),
    );
  }
  const iron = new THREE.Color(S.iron);
  for (const y of [rails[0], rails[2]]) {
    box(wide * 0.3, y, wide * 0.6, 0.045, 0.086, iron);
  }
  if (named) {
    const P = S.plate;
    box(wide / 2, tall * P.up, P.wide, P.tall, 0.1, iron);
  }
  // A plate to push.
  box(wide - 0.12, tall * 0.53, 0.1, 0.24, 0.08, iron);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(index);
  return g;
}
