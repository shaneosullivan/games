import * as THREE from "three";
import {
  BALLOON,
  BIKES,
  HORSES,
  KARTS,
  RALLY,
  TOGETHER,
  SAILING,
} from "../config";
import type {Balloons} from "../balloon/field";
import type {FlyCamera} from "../core/flyCamera";
import type {Fleet} from "../sailing/fleet";
import type {Herd} from "../horses/herd";
import type {Garage} from "../kart/garage";
import {OUTFITS} from "../person/look";
import type {Kit} from "../person/look";
import type {Doing} from "../person/person";

// Where somebody is and all that they are up to, as numbers, to be sent to the
// others twenty times a second. It is what a Person needs to be drawn by, and
// what whatever they are on needs; each screen works out the rest of it, as the
// swing of their arms, for itself.

/** How each is got from one time to the next: part of the way; the short way
 *  round, for an angle; or all at once. */
type Way = "part" | "turn" | "once";

const FIELDS = {
  x: "part",
  y: "part",
  z: "part",
  vx: "part",
  vy: "part",
  vz: "part",
  yaw: "turn",
  size: "part",
  way: "once",
  flags: "once",
  dive: "part",
  stoop: "part",
  wall: "part",
  soar: "part",
  landed: "once",
  launch: "part",
  hop: "part",
  sprint: "part",
  pace: "part",
  skim: "part",
  surge: "part",
  tuck: "part",
  headMuch: "part",
  headOver: "part",
  headBent: "part",
  brake: "part",
  climbed: "part",
  slip: "part",
  slope: "part",
  // The bench they are sat on.
  benchX: "once",
  benchY: "once",
  benchZ: "once",
  // What they are on, which of those it is, and what they have on for it.
  ride: "once",
  which: "once",
  kit: "once",
  // Where that is, for a kart, a balloon or a boat; a horse is where their feet are.
  rideX: "part",
  rideY: "part",
  rideZ: "part",
  rideYaw: "turn",
  pitch: "turn",
  roll: "turn",
  lean: "part",
  lock: "part",
  lockL: "part",
  lockR: "part",
  gas: "part",
  braking: "part",
  cranks: "part",
  crouch: "part",
  front: "part",
  back: "part",
  burning: "part",
  crumpled: "part",
  wheel: "part",
  wind: "part",
  // The race they are in, or 0; how far round it they are, and how far to the
  // left of the middle.
  race: "once",
  gone: "part",
  off: "part",
} as const satisfies Record<string, Way>;

type Field = keyof typeof FIELDS;
const NAMES = Object.keys(FIELDS) as Array<Field>;
export type State = Record<Field, number>;

export const WAYS = ["foot", "swim", "air", "climb"] as const;
export const RIDES = [
  "none",
  "horse",
  "kart",
  "balloon",
  "boat",
  "crew",
] as const;
export type RideKind = (typeof RIDES)[number];
const KITS: ReadonlyArray<Kit | null> = [null, "helmet", ...OUTFITS];

const FLAGS = [
  "ready",
  "skid",
  "falls",
  "cuddle",
  "pets",
  "bench",
  "airborne",
  "winging",
  "indoors",
] as const;
type Flag = (typeof FLAGS)[number];

export const has = (state: State, flag: Flag): boolean =>
  (state.flags & (1 << FLAGS.indexOf(flag))) !== 0;
export const kitOf = (state: State): Kit | null => KITS[state.kit];
export const rideOn = (state: State): RideKind => RIDES[state.ride];

const nothing = (): State =>
  Object.fromEntries(NAMES.map(name => [name, 0])) as State;

/** How many there are of each that can be ridden. */
const HOW_MANY: Record<RideKind, number> = {
  none: 1,
  horse: HORSES.herd.length,
  kart: KARTS.length + RALLY.cars.length + BIKES.all.length,
  balloon: BALLOON.all.length,
  // Of boats only the harbour knows: whoever draws one sees to that.
  boat: Infinity,
  // On somebody's boat with them: whose, by their seat.
  crew: TOGETHER.most,
};

/** What this player is doing, just now. */
export function stateOf(
  fly: FlyCamera,
  herd: Herd,
  garage: Garage,
  balloons: Balloons,
  fleet: Fleet,
  kit: Kit | null,
  indoors: boolean,
  /** In a race with the others: which, and where they are in it. */
  race: {n: number; gone: number; off: number} | null,
): State {
  const s = nothing();
  const {doing} = fly;
  const {feet, velocity, header, bench} = doing;
  [s.x, s.y, s.z] = feet.toArray();
  [s.vx, s.vy, s.vz] = velocity.toArray();
  for (const name of [
    "yaw",
    "size",
    "dive",
    "stoop",
    "wall",
    "soar",
    "launch",
    "hop",
    "sprint",
    "pace",
    "skim",
    "surge",
    "tuck",
    "brake",
    "climbed",
    "slip",
    "slope",
  ] as const) {
    s[name] = doing[name];
  }
  // It is mostly "never", which does not go between two numbers.
  s.landed = Math.min(99, doing.landed);
  s.way = WAYS.indexOf(doing.way);
  [s.headMuch, s.headOver, s.headBent] = [
    header.much,
    header.over,
    header.bent,
  ];
  if (bench) {
    [s.benchX, s.benchY, s.benchZ] = [bench.x, bench.y, bench.z];
  }
  const on: Record<Flag, boolean> = {
    ready: doing.ready,
    skid: doing.skid,
    falls: doing.falls,
    cuddle: doing.cuddle,
    pets: doing.pets,
    bench: bench !== null,
    airborne: fly.airborne,
    winging: fly.winging,
    indoors,
  };
  FLAGS.forEach((flag, k) => (s.flags |= on[flag] ? 1 << k : 0));
  s.kit = Math.max(0, KITS.indexOf(kit));
  if (race) {
    [s.race, s.gone, s.off] = [race.n, race.gone, race.off];
  }
  const ride = (kind: RideKind, which: number): void => {
    if (which >= 0) {
      s.ride = RIDES.indexOf(kind);
      s.which = which;
    }
  };
  if (fly.floats) {
    const {at, burning, crumpled} = fly.floats;
    ride("balloon", balloons.all.indexOf(fly.floats));
    [s.rideX, s.rideY, s.rideZ] = at.toArray();
    Object.assign(s, {burning, crumpled});
  } else if (fly.sails) {
    const {x, z, heading, pitch, roll, wheel, wind, rise} = fly.sails;
    ride("boat", fleet.all.indexOf(fly.sails));
    [s.rideX, s.rideY, s.rideZ, s.rideYaw] = [x, rise, z, heading];
    Object.assign(s, {pitch, roll, wheel, wind});
  } else if (fly.crews) {
    ride("crew", fly.crews.whose);
  } else if (fly.driven) {
    const {body} = garage.now;
    ride("kart", garage.all.indexOf(garage.now));
    const {pitch, roll, lean, lock, gas, braking, cranks} = body;
    Object.assign(s, {pitch, roll, lean, lock, gas, braking, cranks});
    [s.rideX, s.rideY, s.rideZ, s.rideYaw] = [body.x, body.y, body.z, body.yaw];
    [s.lockL, s.lockR] = body.locks;
    [s.crouch, s.front, s.back] = [
      body.tuck,
      body.turnedFront,
      body.turnedBack,
    ];
  } else if (fly.riding) {
    ride("horse", herd.which);
  }
  return s;
}

const turned = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** So much of the way from one to the next, into `out`. */
export function between(a: State, b: State, k: number, out: State): void {
  const put =
    a.ride !== b.ride ||
    a.which !== b.which ||
    Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > TOGETHER.jump;
  for (const name of NAMES) {
    const way = FIELDS[name];
    out[name] =
      put || way === "once"
        ? b[name]
        : a[name] +
          (way === "turn" ? turned(a[name], b[name]) : b[name] - a[name]) * k;
  }
}

/** As they would be so many seconds after that, going on as they were. */
export function onFrom(a: State, seconds: number, out: State): void {
  Object.assign(out, a);
  for (const [at, ride, v] of [
    ["x", "rideX", a.vx],
    ["y", "rideY", a.vy],
    ["z", "rideZ", a.vz],
  ] as const) {
    out[at] += v * seconds;
    out[ride] += v * seconds;
  }
}

/** Puts what it says in the way that everything that draws a person asks. */
export function doingOf(s: State, doing: Doing): void {
  const {x, y, z, vx, vy, vz} = s;
  doing.feet.set(x, y, z);
  doing.velocity.set(vx, vy, vz);
  const {yaw, size, dive, stoop, wall, soar, launch, hop, sprint} = s;
  const {pace, skim, surge, tuck, brake, climbed, slip, slope} = s;
  Object.assign(doing, {yaw, size, dive, stoop, wall, soar, launch, hop});
  Object.assign(doing, {sprint, pace, skim, surge, tuck, brake});
  Object.assign(doing, {climbed, slip, slope});
  doing.way = WAYS[s.way];
  doing.landed = s.landed;
  for (const flag of ["ready", "skid", "falls", "cuddle", "pets"] as const) {
    doing[flag] = has(s, flag);
  }
  doing.header.much = s.headMuch;
  doing.header.over = s.headOver;
  doing.header.bent = s.headBent;
  doing.helm =
    rideOn(s) === "boat"
      ? {over: s.wheel, high: SAILING.wheel.high}
      : undefined;
  doing.bench = has(s, "bench")
    ? {x: s.benchX, y: s.benchY, z: s.benchZ, yaw, long: 1}
    : null;
}

export const newState = nothing;

/** Somebody who is in a room that is all there is of the page, and the door of
 *  it is there. */
export function indoorsAt(x: number, z: number): State {
  const flags = 1 << FLAGS.indexOf("indoors");
  return {...nothing(), x, z, size: 1, flags};
}
export const newDoing = (): Doing => ({
  feet: new THREE.Vector3(),
  size: 1,
  way: "foot",
  velocity: new THREE.Vector3(),
  yaw: 0,
  dive: 0,
  stoop: 0,
  wall: 0,
  soar: 0,
  landed: Infinity,
  ready: false,
  launch: 0,
  hop: 0,
  sprint: 0,
  pace: 0,
  skid: false,
  skim: 0,
  surge: 0,
  stir: 0,
  tuck: 0,
  header: {much: 0, over: 0, bent: 0},
  brake: 0,
  climbed: 0,
  slip: 0,
  slope: 0,
  falls: false,
  cuddle: false,
  pets: false,
  bench: null,
  tremor: {
    at: new THREE.Vector3(),
    lean: new THREE.Vector2(),
    on: "dust",
    power: 0,
  },
});

/** What is sent: whose it is, when by the host's clock, and every number. */
const HEAD = 9;
const LONG = HEAD + NAMES.length * 4;

export function pack(seat: number, at: number, state: State): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(LONG));
  view.setUint8(0, seat);
  view.setFloat64(1, at);
  NAMES.forEach((name, k) => view.setFloat32(HEAD + k * 4, state[name]));
  return view.buffer as ArrayBuffer;
}

const viewOf = (data: unknown): DataView | null =>
  data instanceof ArrayBuffer
    ? new DataView(data)
    : ArrayBuffer.isView(data)
      ? new DataView(data.buffer, data.byteOffset, data.byteLength)
      : null;

/** Null for anything that is not one. It is from another device, which may have
 *  an older game on it: one number that is not one, and the person it was for
 *  would be nowhere for good. */
export function unpack(
  data: unknown,
): {seat: number; at: number; state: State} | null {
  const view = viewOf(data);
  if (view?.byteLength !== LONG) {
    return null;
  }
  const seat = view.getUint8(0);
  const at = view.getFloat64(1);
  const state = nothing();
  NAMES.forEach((name, k) => (state[name] = view.getFloat32(HEAD + k * 4)));
  const ride = RIDES[state.ride];
  const fine =
    seat < TOGETHER.most &&
    Number.isFinite(at) &&
    NAMES.every(name => Number.isFinite(state[name])) &&
    WAYS[state.way] !== undefined &&
    KITS[state.kit] !== undefined &&
    ride !== undefined &&
    Number.isInteger(state.which) &&
    state.which >= 0 &&
    state.which < HOW_MANY[ride] &&
    state.size >= 1 &&
    state.size < 100;
  return fine ? {seat, at, state} : null;
}

/** Where somebody that nobody is playing has got to, in a race. */
export interface Pace {
  gone: number;
  off: number;
  v: number;
}

// Of these there is no telling beforehand how many, but never so many that it
// would be as long as the other: that is how the two are told apart.
const RIVALS = 12;
const EACH = 12;

export function packRivals(
  at: number,
  n: number,
  all: ReadonlyArray<Pace>,
): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(RIVALS + all.length * EACH));
  view.setFloat64(0, at);
  view.setUint32(8, n);
  all.forEach(({gone, off, v}, k) =>
    [gone, off, v].forEach((value, m) =>
      view.setFloat32(RIVALS + k * EACH + m * 4, value),
    ),
  );
  return view.buffer as ArrayBuffer;
}

export function unpackRivals(
  data: unknown,
): {at: number; n: number; all: Array<Pace>} | null {
  const view = viewOf(data);
  const count = view ? (view.byteLength - RIVALS) / EACH : 0;
  if (!view || !Number.isInteger(count) || count < 1 || count > TOGETHER.most) {
    return null;
  }
  const all = Array.from({length: count}, (_, k) => {
    const [gone, off, v] = [0, 4, 8].map(m =>
      view.getFloat32(RIVALS + k * EACH + m),
    );
    return {gone, off, v};
  });
  const at = view.getFloat64(0);
  const fine = [at, ...all.flatMap(one => [one.gone, one.off, one.v])];
  return fine.every(Number.isFinite) ? {at, n: view.getUint32(8), all} : null;
}
