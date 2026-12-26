import {gunzipSync, gzipSync} from "three/examples/jsm/libs/fflate.module.js";
import {ROPES} from "../config";
import type {Breed, Build} from "../dog/breeds";
import {type Carved, CARVING} from "../dog/carve";
import type {Dog} from "../dog/dog";
import type {GroomKept} from "../dog/groom";
import type {RopesKept} from "../dog/ropes";
import type {Outfit, Wardrobe} from "../dog/wear";

/**
 * How to make a dog again, which is all that is stored of a shared one.
 *
 * A model of it takes a megabyte or two, and nearly all of that is the skin,
 * which `carve.ts` can make again from a few dozen numbers. So this has those
 * numbers, and then for each point of the skin only what has been done to the
 * hair there. It comes to a few dozen kilobytes.
 *
 * What it does not have is anything that says "as that breed is": the shape and
 * every hair are written out. The next time a breed is improved, the haircuts
 * that have been shared already must not end up on the wrong dog.
 *
 * It is zipped. Inside there is `DOG1`, how long the words are, the words, and
 * then the numbers, a column at a time.
 */
export interface Recipe {
  words: Words;
  /** The columns, which mean nothing until the skin is carved: see hairOf. */
  numbers: Uint8Array;
}

interface Words {
  /** Which way of carving it was carved with. */
  carving: number;
  /** How many points that made, and a sum of how they are joined up. */
  points: number;
  sum: number;
  breed: string;
  called: string;
  build: Build;
  curl: number;
  drape: number;
  cords: number;
  eyes: number;
  lids: number | readonly [number, number, number];
  tongue: number;
  grown: number;
  /** How far up each ear is: x and z of each. */
  ears: ReadonlyArray<number>;
  worn: ReadonlyArray<Outfit>;
  ropes: number;
  knots: number;
}

type Skin = Pick<Carved, "pos" | "index">;

const MARK = "DOG1";

/** How finely each thing is written down: so many steps to one. All of them are
 *  finer than anybody could see. */
const STEPS = {
  length: 4000,
  puff: 60,
  lie: 100,
  state: 63,
  colour: 255,
  trimmed: 63,
  knot: 2000,
  fat: 8000,
  own: 255,
  floor: 90,
} as const;

/** The most of each that a real dog could have, so that nobody can send one
 *  that takes a tablet all day to make. */
const MOST = {points: 60_000, ropes: 6_000, build: 3, worn: 60} as const;

function sumOf({index}: Skin): number {
  let sum = 2166136261;
  for (const i of index) {
    sum = Math.imul(sum ^ i, 16777619);
  }
  return sum >>> 0;
}

/** For each point, the ones it is joined to that come before it. Hair is much
 *  like the hair next to it, so what is written is how it is different. */
class Before {
  private readonly from: Uint32Array;
  private readonly list: Uint32Array;

  constructor({index, pos}: Skin) {
    const n = pos.length / 3;
    this.from = new Uint32Array(n + 1);
    const pairs = (each: (big: number, small: number) => void): void => {
      for (let i = 0; i < index.length; i += 3) {
        for (let q = 0; q < 3; q++) {
          const [a, b] = [index[i + q], index[i + ((q + 1) % 3)]];
          each(Math.max(a, b), Math.min(a, b));
        }
      }
    };
    pairs(big => this.from[big + 1]++);
    for (let i = 0; i < n; i++) {
      this.from[i + 1] += this.from[i];
    }
    this.list = new Uint32Array(index.length);
    const at = this.from.slice();
    pairs((big, small) => (this.list[at[big]++] = small));
  }

  guess(col: Int32Array, i: number): number {
    const [a, b] = [this.from[i], this.from[i + 1]];
    if (a === b) {
      return i > 0 ? col[i - 1] : 0;
    }
    let sum = 0;
    for (let q = a; q < b; q++) {
      sum += col[this.list[q]];
    }
    return Math.round(sum / (b - a));
  }
}

type Guess = (col: Int32Array, i: number) => number;

/** Along a rope, each bend is much like the last. */
const alongRope: Guess = (col, i) => {
  const k = i % ROPES.knots;
  return k === 0
    ? 0
    : k === 1
      ? col[i - 1]
      : col[i - 1] + (col[i - 1] - col[i - 2]);
};
const last: Guess = (col, i) => (i > 0 ? col[i - 1] : 0);

/** Whole numbers, small ones mostly, with all the big halves together, since
 *  they are nearly always nought and zip away to nothing. */
class Columns {
  private readonly parts: Array<Uint8Array> = [];
  private at = 0;

  constructor(private readonly bytes?: Uint8Array) {}

  put(col: Int32Array, guess: Guess): void {
    const n = col.length;
    const out = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) {
      const d = col[i] - guess(col, i);
      const v = d < 0 ? -d * 2 - 1 : d * 2;
      out[i] = v & 255;
      out[n + i] = v >> 8;
    }
    this.parts.push(out);
  }

  take(n: number, guess: Guess): Int32Array {
    const bytes = this.bytes!;
    const col = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const v = bytes[this.at + i] | (bytes[this.at + n + i] << 8);
      col[i] = guess(col, i) + (v & 1 ? -((v + 1) >> 1) : v >> 1);
    }
    this.at += n * 2;
    return col;
  }

  all(): Array<Uint8Array> {
    return this.parts;
  }
}

/** Which way a hair lies, in two numbers and not three: the ball of all the ways
 *  there are, folded out flat. It is folded at the top, since hardly any hair
 *  lies straight up. */
function flatten(x: number, y: number, z: number): [number, number] {
  const all = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  const [u, v] = [x / all, z / all];
  return y <= 0
    ? [u, v]
    : [
        (1 - Math.abs(v)) * (u < 0 ? -1 : 1),
        (1 - Math.abs(u)) * (v < 0 ? -1 : 1),
      ];
}
function unflatten(u: number, v: number): [number, number, number] {
  const y = Math.abs(u) + Math.abs(v) - 1;
  const over = Math.max(0, y);
  const x = u - (u < 0 ? -over : over);
  const z = v - (v < 0 ? -over : over);
  const len = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / len, y / len, z / len];
}

/** As eyes see it, so that the steps in the dark are no bigger than the rest. */
const toEye = (v: number): number =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055;
const fromEye = (v: number): number =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

const column = (n: number, at: (i: number) => number): Int32Array =>
  Int32Array.from({length: n}, (_, i) => Math.round(at(i)));

/** Writes a dog down. */
export function writeDown(
  dog: Dog,
  wardrobe: Wardrobe,
): Uint8Array<ArrayBuffer> {
  const {breed, bones} = dog;
  const {carved, groom: g, ropes: r} = dog.keep();
  const n = g.hair.length / 2;
  const ropes = r?.roots.length ?? 0;
  const words: Words = {
    carving: CARVING,
    points: n,
    sum: sumOf(carved),
    breed: breed.name,
    called: dog.called,
    build: breed.build,
    curl: breed.coat.curl,
    drape: breed.coat.drape,
    cords: breed.coat.cords ?? 0,
    eyes: breed.eyes,
    lids: dog.face.lidsFrom,
    tongue: breed.tongue,
    grown: dog.grown,
    ears: [bones.earL, bones.earR].flatMap(b =>
      [b.rotation.x, b.rotation.z].map(v => Math.round(v * 1000) / 1000),
    ),
    worn: wardrobe.list(),
    ropes,
    knots: ROPES.knots,
  };
  const columns = new Columns();
  const before = new Before(carved);
  const near: Guess = (col, i) => before.guess(col, i);
  const put = (at: (i: number) => number): void =>
    columns.put(column(n, at), near);

  put(i => g.hair[i * 2] * STEPS.length);
  put(i => g.hair[i * 2 + 1] * STEPS.puff);
  const lie = Array.from({length: n}, (_, i) =>
    flatten(g.lie[i * 3], g.lie[i * 3 + 1], g.lie[i * 3 + 2]),
  );
  put(i => lie[i][0] * STEPS.lie);
  put(i => lie[i][1] * STEPS.lie);
  for (let q = 0; q < 4; q++) {
    put(i => g.state[i * 4 + q] * STEPS.state);
  }
  put(i => g.off[i] * STEPS.trimmed);
  // Red and blue as how far they are from green, since they mostly go together.
  const eye = (i: number, q: number): number =>
    Math.round(toEye(g.colour[i * 3 + q]) * STEPS.colour);
  put(i => eye(i, 1));
  put(i => eye(i, 0) - eye(i, 1));
  put(i => eye(i, 2) - eye(i, 1));

  if (r) {
    // How long it was to begin with, which is where a rope is cut from.
    put(i => (g.first[i * 2] - g.hair[i * 2]) * STEPS.length);
    // They are in no order that matters, and in order they are smaller.
    const order = [...r.roots.keys()].sort((a, b) => r.roots[a] - r.roots[b]);
    columns.put(
      column(ropes, i => r.roots[order[i]]),
      last,
    );
    columns.put(
      column(ropes, i => r.fat[order[i]] * STEPS.fat),
      last,
    );
    columns.put(
      column(ropes, i => r.own[order[i]] * STEPS.own),
      () => 0,
    );
    columns.put(
      column(ropes, i => r.floor[order[i]] * STEPS.floor),
      last,
    );
    const K = ROPES.knots;
    for (let q = 0; q < 3; q++) {
      // From its root, and where that is, is known already.
      const root = (i: number): number =>
        carved.pos[r.roots[order[Math.floor(i / K)]] * 3 + q];
      const knot = (i: number): number =>
        r.path[(order[Math.floor(i / K)] * K + (i % K)) * 3 + q];
      columns.put(
        column(ropes * K, i => (knot(i) - root(i)) * STEPS.knot),
        alongRope,
      );
    }
  }

  const said = new TextEncoder().encode(JSON.stringify(words));
  const parts = [said, ...columns.all()];
  const whole = new Uint8Array(8 + parts.reduce((t, p) => t + p.length, 0));
  whole.set(new TextEncoder().encode(MARK));
  new DataView(whole.buffer).setUint32(4, said.length, true);
  let at = 8;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return new Uint8Array(gzipSync(whole, {level: 9}));
}

/** Whether a file is one of these, and not a model from before there were any. */
export const isRecipe = (file: Uint8Array): boolean =>
  file[0] === 0x1f && file[1] === 0x8b;

/** Anybody can send one, so it is looked over before it is believed. */
export function readBack(file: Uint8Array): Recipe {
  const whole = gunzipSync(file);
  const long = new DataView(whole.buffer, whole.byteOffset).getUint32(4, true);
  if (new TextDecoder().decode(whole.subarray(0, 4)) !== MARK) {
    throw new Error("not a dog");
  }
  const words = JSON.parse(
    new TextDecoder().decode(whole.subarray(8, 8 + long)),
  ) as Words;
  const {tail, ears, ...rest} = words.build;
  const sizes = [tail.long, tail.thick, ears.long, ears.wide, rest].flatMap(
    v => (typeof v === "number" ? v : Object.values(v).flat()),
  );
  if (
    words.points > MOST.points ||
    words.ropes > MOST.ropes ||
    words.worn.length > MOST.worn ||
    words.knots !== ROPES.knots ||
    sizes.some(v => !(Math.abs(v) <= MOST.build))
  ) {
    throw new Error("no dog is like that");
  }
  return {words, numbers: whole.subarray(8 + long)};
}

/** What was done to the hair, now that there is a skin for it to be on. */
export function hairOf(
  {words, numbers}: Recipe,
  carved: Carved,
): {groom: GroomKept; ropes: RopesKept | null} {
  const {points: n, ropes} = words;
  if (carved.pos.length !== n * 3 || sumOf(carved) !== words.sum) {
    throw new Error(`carved as ${CARVING}, and it was ${words.carving}`);
  }
  const columns = new Columns(numbers);
  const before = new Before(carved);
  const near: Guess = (col, i) => before.guess(col, i);
  const hair = new Float32Array(n * 2);
  const lie = new Float32Array(n * 3);
  const state = new Float32Array(n * 4);
  const colour = new Float32Array(n * 3);
  const off = new Float32Array(n);
  const take = (each: (v: number, i: number) => void): Int32Array => {
    const col = columns.take(n, near);
    col.forEach(each);
    return col;
  };
  take((v, i) => (hair[i * 2] = v / STEPS.length));
  take((v, i) => (hair[i * 2 + 1] = v / STEPS.puff));
  const u = take(() => {});
  take((v, i) => lie.set(unflatten(u[i] / STEPS.lie, v / STEPS.lie), i * 3));
  for (let q = 0; q < 4; q++) {
    take((v, i) => (state[i * 4 + q] = v / STEPS.state));
  }
  take((v, i) => (off[i] = v / STEPS.trimmed));
  const green = take((v, i) => (colour[i * 3 + 1] = fromEye(v / STEPS.colour)));
  for (const q of [0, 2]) {
    take(
      (v, i) => (colour[i * 3 + q] = fromEye((v + green[i]) / STEPS.colour)),
    );
  }
  const first = hair.slice();
  if (!ropes) {
    return {groom: {hair, lie, state, colour, off, first}, ropes: null};
  }
  take((v, i) => (first[i * 2] += v / STEPS.length));
  const K = ROPES.knots;
  const roots = Uint32Array.from(columns.take(ropes, last));
  if (roots.some(r => r >= n)) {
    throw new Error("a rope from nowhere");
  }
  const each = (steps: number, guess: Guess): Float32Array =>
    Float32Array.from(columns.take(ropes, guess), v => v / steps);
  const fat = each(STEPS.fat, last);
  const own = each(STEPS.own, () => 0);
  const floor = each(STEPS.floor, last);
  const path = new Float32Array(ropes * K * 3);
  for (let q = 0; q < 3; q++) {
    columns.take(ropes * K, alongRope).forEach((v, i) => {
      path[i * 3 + q] =
        carved.pos[roots[Math.floor(i / K)] * 3 + q] + v / STEPS.knot;
    });
  }
  return {
    groom: {hair, lie, state, colour, off, first},
    ropes: {roots, fat, own, floor, path},
  };
}

/** A breed of one: everything about it that is not hair. */
export function breedOf({words}: Recipe): Breed {
  return {
    id: "shared",
    name: words.breed,
    build: words.build,
    coat: {
      hair: {trunk: 0},
      curl: words.curl,
      drape: words.drape,
      cords: words.cords,
      colour: () => words.lids,
    },
    eyes: words.eyes,
    tongue: words.tongue,
  };
}
