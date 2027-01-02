import * as THREE from "three";
import {HARBOUR, type Quality, ROUGH, SAILING} from "../config";
import {UP, rng} from "../render/builder";
import {Shell, Stuff, plainShell, shellMaterial} from "../render/shell";
import {Solid, solids} from "./solids";

// The boats: a sailing yacht, a motor cruiser, a small fishing boat, a speedboat,
// and one Titanic, no bigger than the yachts.

/** x, z, heading, and 1 if it has a mast. Of one tied to a pontoon, the spot is
 *  where its stern comes to: how long it is, is decided here. */
export interface Berth {
  x: number;
  z: number;
  heading: number;
  mast: boolean;
  tied: boolean;
  /** It is for the Titanic. */
  liner?: boolean;
}

/** One kind of boat: how it looks, and what of it is solid, all of it at its
 *  own size with the bow toward +x. */
export interface Boat {
  geometry: THREE.BufferGeometry;
  /** The same with no steering wheel or rudder, for one that has somebody at
   *  it: those turn, and are drawn by themselves. */
  bare(): THREE.BufferGeometry;
  /** Round the edge of the deck, and how high that is so far along. */
  ring: ReadonlyArray<[number, number]>;
  deck(x: number): number;
  /** What stands on it: from and to along the boat, half its width, its top. */
  houses?: ReadonlyArray<readonly [number, number, number, number]>;
  /** Where the mast is, and its top. */
  mast?: readonly [number, number];
}

/** The edge of a hull's deck: see `hull`. */
function edge(
  shape: {sheer(t: number): number; wide(t: number): number},
  long: number,
): Pick<Boat, "ring" | "deck"> {
  const n = 10;
  const at = (t: number): number =>
    (t - 0.5 + 0.081 * t * t - 0.02 * (1 - t)) * long;
  const half = Array.from({length: n + 1}, (_, k): [number, number] => [
    at(k / n),
    Math.max(0.03, shape.wide(k / n)),
  ]);
  return {
    ring: [
      ...half,
      ...half.map(([x, z]): [number, number] => [x, -z]).reverse(),
    ],
    deck: x =>
      shape.sheer(THREE.MathUtils.clamp(x / long / 1.06 + 0.5, 0, 1)) + 0.05,
  };
}

const PAINT: Stuff = {color: 0xffffff, paint: 1, rough: 0.22};
const DECK: Stuff = {color: 0xd6d0c0, rough: 0.7};
const TEAK: Stuff = {color: 0x9a7248, rough: 0.75};
const WHITE: Stuff = {color: 0xf0eee8, rough: 0.28};
const GLASS: Stuff = {color: 0x0b0f14, rough: 0.06};
const ALLOY: Stuff = {color: 0xb9bdc0, rough: 0.35, metal: 0.7};
const RUDDER: Stuff = {color: 0xb5402c, rough: 0.5};
const BRASS: Stuff = {color: 0xc79a3c, rough: 0.3, metal: 0.8};
const WIRE: Stuff = {color: 0x8b8f92, rough: 0.4, metal: 0.6};
const RUBBER: Stuff = {color: 0x17181a, rough: 0.8};
/** The speedboats'. */
const YELLOW: Stuff = {color: 0xf9cd12, rough: 0.25};
const RED: Stuff = {color: 0xd8281c, rough: 0.35};
/** The stripe along every one of the others, and the cloth on it. */
const NAVY: Stuff = {color: 0x1c2c4a, rough: 0.3};
const CLOTH: Stuff = {color: 0x1b2c50, rough: 0.85};

/** What the rest of a boat is fitted to: how high its side is and how wide it
 *  is so far along, and the line of its deck across each of its ribs. */
interface Hull {
  sheer(t: number): number;
  wide(t: number): number;
  /** Where each rib is along the boat, how high the edge of the deck is there,
   *  and how far out. */
  ribs: ReadonlyArray<readonly [number, number, number]>;
}

/** How much higher the deck is along the middle than at its edges. */
const CROWN = 0.05;

/**
 * A hull, bow toward +x. Round-bilged, fuller aft, drawn in to a raked stem;
 * the sheer dips amidships and lifts to the bow, which more than anything is
 * what makes it a boat and not a box.
 */
function hull(
  s: Shell,
  long: number,
  beam: number,
  side: number,
  stern: number,
  stripe: Stuff,
  /** Along the water. */
  low = stripe,
): Hull {
  const wide = (t: number): number => {
    const aft = stern + (1 - stern) * Math.sin(Math.min(1, t / 0.45) * 1.571);
    const fore =
      t < 0.5 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.5) / 0.5) ** 2.3));
    return (beam / 2) * aft * fore;
  };
  const sheer = (t: number): number =>
    side *
    (0.96 - 0.16 * Math.sin(Math.min(1, t * 1.3) * 3.14) + 0.4 * t * t * t);
  const rings: Array<Array<[number, number, number]>> = [];
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w = Math.max(0.012, wide(t));
    const top = sheer(t);
    // The stem rakes forward: the same station is further on at the deck.
    const x = (y: number): number =>
      (t - 0.5) * long +
      (y / side) * 0.09 * long * t * t * 0.9 -
      0.02 * long * (1 - t);
    const half: Array<[number, number]> = [
      [0, -0.55],
      [w * 0.55, -0.4],
      [w * 0.82, -0.06],
      [w * 0.9, 0.08],
      [w * 0.96, top * 0.55],
      [w, top * 0.86],
      [w, top],
      [w * 0.95, top + 0.04],
    ];
    rings.push([
      ...half
        .slice(1)
        .reverse()
        .map(([z, y]): [number, number, number] => [x(y), y, -z]),
      ...half.map(([z, y]): [number, number, number] => [x(y), y, z]),
    ]);
  }
  const last = rings[0].length - 1;
  s.loft(
    rings,
    (_, k) => {
      const up = Math.min(k, last - 1 - k);
      return up === 0 ? WHITE : up === 1 ? stripe : up === 4 ? low : PAINT;
    },
    [0, 0.3, 0],
  );
  // The transom.
  const aft = rings[0];
  for (let k = 0; k < 6; k++) {
    s.quad(
      aft[k],
      aft[k + 1],
      aft[last - k - 1],
      aft[last - k],
      [-1, 0.1, 0],
      PAINT,
    );
  }
  // The deck, crowned a little.
  for (let i = 0; i < n; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    const ma: [number, number, number] = [a[0][0], a[0][1] + CROWN, 0];
    const mb: [number, number, number] = [b[0][0], b[0][1] + CROWN, 0];
    s.quad(a[0], b[0], mb, ma, [0, 1, -0.05], DECK);
    s.quad(ma, mb, b[last], a[last], [0, 1, 0.05], DECK);
  }
  return {
    sheer,
    wide,
    ribs: rings.map(ring => [ring[last][0], ring[last][1], ring[last][2]]),
  };
}

/** Teak laid on the deck from one rib to another, so far out each side. It
 *  follows the deck, which rises to the stern and to the middle: a flat board
 *  goes under it at one end. */
function planks(
  s: Shell,
  {ribs}: Hull,
  from: number,
  to: number,
  half: number,
): void {
  const proud = 0.015;
  const rows = ribs
    .slice(from, to + 1)
    .map(([x, y, out]): Array<[number, number, number]> => {
      const high = y + CROWN + proud;
      const side = high - (CROWN * half) / out;
      return [
        [x, side, -half],
        [x, high, 0],
        [x, side, half],
      ];
    });
  for (let i = 0; i + 1 < rows.length; i++) {
    for (const k of [0, 1]) {
      s.quad(
        rows[i][k],
        rows[i + 1][k],
        rows[i + 1][k + 1],
        rows[i][k + 1],
        [0, 1, 0],
        TEAK,
      );
    }
  }
}

/** A cabin that slopes in at the front and sides, with a dark band of
 *  windows round it. */
function cabin(
  s: Shell,
  x0: number,
  x1: number,
  y: number,
  height: number,
  w0: number,
  w1: number,
  rake: number,
  glass: readonly [number, number],
): void {
  // The walls lean and narrow at once, so no side of them is quite flat: glass
  // laid over a wall has the wall come through it in spikes. It is a band of the
  // wall instead.
  const ring = (t: number, grow = 0): Array<[number, number, number]> => {
    const a = x0 + rake * 0.25 * t - grow;
    const b = x1 - rake * t + grow;
    const wa = w0 * (1 - 0.12 * t) + grow;
    const wb = w1 * (1 - 0.18 * t) + grow;
    const h = y + height * t;
    return [
      [a, h, -wa],
      [(a + b) / 2, h, -(wa + wb) / 2 - 0.02],
      [b - 0.14, h, -wb],
      [b, h, -wb * 0.7],
      [b + 0.04, h, 0],
      [b, h, wb * 0.7],
      [b - 0.14, h, wb],
      [(a + b) / 2, h, (wa + wb) / 2 + 0.02],
      [a, h, wa],
      [a, h, -wa],
    ];
  };
  const inside: [number, number, number] = [(x0 + x1) / 2, y + height / 2, 0];
  s.loft(
    [0, glass[0], glass[1], 1].map(t => ring(t)),
    band => (band === 1 ? GLASS : WHITE),
    inside,
  );
  const top = ring(1, 0.05);
  const mid: [number, number, number] = [inside[0], y + height + 0.06, 0];
  for (let k = 0; k + 1 < top.length; k++) {
    s.quad(top[k], top[k + 1], mid, mid, [0, 1, 0], WHITE);
  }
}

/** Posts round the edge of the deck with a wire through them. */
function rail(
  s: Shell,
  shape: {sheer(t: number): number; wide(t: number): number},
  long: number,
  from: number,
  to: number,
): void {
  for (const side of [-1, 1]) {
    let last: [number, number, number] | null = null;
    for (let k = 0; k <= 6; k++) {
      const t = from + ((to - from) * k) / 6;
      const x = (t - 0.5) * long + 0.07 * long * t * t;
      const y = shape.sheer(t);
      const z = side * Math.max(0.05, shape.wide(t) - 0.08);
      const top: [number, number, number] = [x, y + 0.58, z];
      s.bar([x, y, z], top, 0.014, 0.014, 4, ALLOY);
      if (last) {
        s.bar(last, top, 0.009, 0.009, 3, WIRE);
      }
      last = top;
    }
  }
}

/** A steering wheel facing the stern, with a handle on the end of each spoke.
 *  There are hundreds of them in the harbour, so they are only as round as they
 *  have to be: the one that somebody has hold of is rounder. */
export function steeringWheel(
  s: Shell,
  [x, y]: readonly [number, number],
  r: number,
  parts: number,
  sides: number,
): void {
  const at = (a: number, far: number): [number, number, number] => [
    x,
    y + Math.cos(a) * far,
    Math.sin(a) * far,
  ];
  const round = Math.PI * 2;
  // A bigger one is not only longer round.
  const thick = Math.max(1, r / 0.42);
  for (let k = 0; k < parts; k++) {
    const a = (k / parts) * round;
    const b = ((k + 1) / parts) * round;
    s.bar(at(a, r), at(b, r), 0.026 * thick, 0.026 * thick, sides, TEAK);
  }
  const {spokes} = SAILING.wheel;
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * round;
    s.bar(at(a, 0), at(a, r * 1.28), 0.017 * thick, 0.02 * thick, sides, TEAK);
  }
  s.bar([x - 0.05, y, 0], [x + 0.06, y, 0], 0.07, 0.07, sides + 3, BRASS);
}

/** The rudder, from what it hangs on back along the boat: wide at the bottom,
 *  with its head up out of the water for anyone to see. */
export function rudder(
  s: Shell,
  [x, y]: readonly [number, number],
  {head, foot, wide}: {head: number; foot: number; wide: number},
): void {
  const side: Array<[number, number]> = [
    [0, head],
    [-wide * 0.5, head],
    [-wide * 0.62, 0.15],
    [-wide, -0.1],
    [-wide * 0.9, foot],
    [0, foot],
  ];
  const t = 0.045;
  const at = (k: number, z: number): [number, number, number] => {
    const [u, v] = side[k % side.length];
    return [x + u, y + v, z];
  };
  for (const z of [-t, t]) {
    for (const k of [1, 3]) {
      s.quad(at(0, z), at(k, z), at(k + 1, z), at(k + 2, z), [0, 0, z], RUDDER);
    }
  }
  side.forEach((_, k) => {
    const [a, b] = [at(k, 0), at(k + 1, 0)];
    s.quad(
      at(k, -t),
      at(k + 1, -t),
      at(k + 1, t),
      at(k, t),
      [b[1] - a[1], a[0] - b[0], 0],
      RUDDER,
    );
  });
  s.bar([x, y + foot, 0], [x, y + head + 0.08, 0], 0.045, 0.045, 5, BRASS);
}

/** The wheel of a boat of some kind, and what it is on; and its rudder. */
function helm(s: Shell, kind: number, wheel: boolean): void {
  const {at, r, post, hangs, blade} = SAILING.kinds[kind];
  const [x, y] = at;
  s.bar([x + 0.04, y, 0], [x + post[0], y + post[1], 0], 0.05, 0.06, 6, WHITE);
  if (wheel) {
    steeringWheel(s, at, r, 12, 4);
    rudder(s, hangs, blade);
  }
}

function yacht(wheel = true): Boat {
  const s = new Shell();
  const long = 9.6;
  const shape = hull(s, long, 3.1, 1.02, 0.68, NAVY);
  cabin(s, -1.5, 2.3, 0.86, 0.5, 0.95, 0.62, 0.7, [0.32, 0.74]);
  // The cockpit: a well with benches, a wheel, and a hood over the hatch.
  s.box(-3.0, 0.93, 0, 2.4, 0.1, 1.5, TEAK);
  for (const z of [-0.86, 0.86]) {
    s.box(-3.0, 1.06, z, 2.5, 0.26, 0.2, WHITE);
  }
  helm(s, 0, wheel);
  s.loft(
    [0, 1].map(t =>
      [-1, -0.6, 0, 0.6, 1].map((a): [number, number, number] => [
        -1.6 + t * 0.9 * (1 - Math.abs(a) * 0.15),
        1.35 + (t ? 0.02 : 0.55) * (1 - Math.abs(a) ** 3 * 0.8),
        a * 0.85,
      ]),
    ),
    CLOTH,
    [-1.4, 1.1, 0],
  );
  // Mast, boom with the sail stowed along it, and the wires.
  const mast = 0.75;
  const high = 13.2;
  s.bar([mast, 1.3, 0], [mast, high, 0], 0.075, 0.06, 7, ALLOY);
  s.bar([mast, 2.15, 0], [-3.1, 2.25, 0], 0.055, 0.05, 6, ALLOY);
  s.bar([mast - 0.1, 2.36, 0], [-2.9, 2.36, 0], 0.17, 0.1, 7, CLOTH);
  for (const h of [5.6, 9.2]) {
    s.bar([mast, h, -0.85], [mast, h, 0.85], 0.022, 0.022, 4, ALLOY);
    for (const z of [-1, 1]) {
      s.bar(
        [mast, h === 5.6 ? 1.0 : 5.6, h === 5.6 ? z * 1.4 : z * 0.85],
        [mast, h, z * 0.85],
        0.01,
        0.01,
        3,
        WIRE,
      );
    }
  }
  for (const z of [-1, 1]) {
    s.bar([mast, 9.2, z * 0.85], [mast, high - 0.1, 0], 0.01, 0.01, 3, WIRE);
  }
  s.bar([-4.7, 1.05, 0], [mast, high, 0], 0.01, 0.01, 3, WIRE);
  // The headsail, rolled up on its stay.
  s.bar([5.0, 1.55, 0], [mast + 0.1, high - 0.7, 0], 0.075, 0.035, 6, {
    color: 0xe9e6dc,
    rough: 0.9,
  });
  rail(s, shape, long, 0.02, 0.97);
  for (const [x, z] of [
    [-2, 1.6],
    [0.4, 1.63],
    [-2, -1.6],
    [0.4, -1.63],
  ]) {
    s.bar([x, 0.15, z], [x, 0.72, z], 0.11, 0.11, 7, {
      color: 0x24407a,
      rough: 0.5,
    });
  }
  return {
    geometry: s.geometry(),
    bare: () => yacht(false).geometry,
    ...edge(shape, long),
    mast: [mast, high],
  };
}

function cruiser(wheel = true): Boat {
  const s = new Shell();
  helm(s, 1, wheel);
  const long = 8.4;
  const shape = hull(s, long, 3.0, 1.15, 0.9, NAVY);
  // The low cabin in the bow comes out of the front of the wheelhouse, which
  // stands on the deck itself: its back wall is what the wheel is fixed to.
  cabin(s, 0.3, 2.2, 0.98, 0.66, 0.9, 0.6, 0.6, [0.6, 0.86]);
  cabin(s, -1.57, 1.17, 0.98, 1.57, 1.1, 0.9, 1.02, [0.5, 0.92]);
  planks(s, shape, 1, 6, 0.95);
  s.box(-3.95, 1.12, 0, 0.3, 0.5, 2.1, WHITE);
  s.box(-4.45, 0.75, 0, 0.42, 0.95, 0.42, RUBBER);
  s.bar([-0.9, 2.55, 0], [-1.2, 3.7, 0], 0.03, 0.02, 5, ALLOY);
  s.box(-0.5, 2.66, 0, 0.5, 0.14, 0.5, WHITE);
  rail(s, shape, long, 0.45, 0.97);
  return {
    geometry: s.geometry(),
    bare: () => cruiser(false).geometry,
    ...edge(shape, long),
    houses: [[-1.57, 0.7, 1.05, 2.61]],
  };
}

function trawler(wheel = true): Boat {
  const s = new Shell();
  helm(s, 2, wheel);
  const long = 9.0;
  const shape = hull(s, long, 3.5, 1.45, 0.84, NAVY);
  // The wheelhouse forward of the middle, upright, windows all round.
  cabin(s, 0.1, 2.3, 1.3, 2.05, 0.98, 0.84, 0.12, [0.52, 0.86]);
  s.bar([0.3, 3.4, 0], [0.3, 6.1, 0], 0.07, 0.05, 6, WHITE);
  s.bar([0.3, 5.4, 0], [-3.2, 4.2, 0], 0.05, 0.04, 6, WHITE);
  s.bar([-3.9, 1.3, -1.2], [-3.9, 3.0, -1.2], 0.06, 0.06, 6, RUBBER);
  s.bar([-3.9, 1.3, 1.2], [-3.9, 3.0, 1.2], 0.06, 0.06, 6, RUBBER);
  s.bar([-3.9, 3.0, -1.25], [-3.9, 3.0, 1.25], 0.06, 0.06, 6, RUBBER);
  s.bar([-1.5, 1.75, -0.7], [-1.5, 1.75, 0.7], 0.32, 0.32, 9, {
    color: 0x3a6b4a,
    rough: 0.9,
  });
  // Pots and boxes on deck.
  for (let k = 0; k < 5; k++) {
    s.box(
      -2.9 + (k % 3) * 0.55,
      1.55 + (k > 2 ? 0.36 : 0),
      k % 2 ? 0.75 : -0.8,
      0.5,
      0.36,
      0.6,
      {
        color: [0x2f6aa0, 0xe6e2d6, 0x1c2c4a][k % 3],
        rough: 0.8,
      },
    );
  }
  for (const z of [-1, 1]) {
    for (const x of [-2.4, -0.4, 1.6]) {
      s.bar([x, 0.7, z * 1.72], [x, 0.7, z * 1.94], 0.32, 0.32, 9, RUBBER);
    }
  }
  return {
    geometry: s.geometry(),
    bare: () => trawler(false).geometry,
    ...edge(shape, long),
    houses: [[0.1, 2.3, 0.96, 3.41]],
    mast: [0.3, 6.1],
  };
}

/** A racing one, as they have in Miami: yellow, flat and long in the nose, with
 *  two hulls and the water going through between them, and seats at the back. */
export function speedboat(wheel = true): Boat {
  const s = new Shell();
  helm(s, 3, wheel);
  const [aft, notch, tip] = [-3.2, 2.15, 3.3];
  const {clamp, lerp, smoothstep} = THREE.MathUtils;
  /** The deck, and the two edges of each hull, so far along. */
  const top = (x: number): number => 0.74 + 0.12 * clamp(x / tip, 0, 1) ** 2;
  const outer = (x: number): number =>
    1.06 - 0.3 * clamp((x - 0.9) / (tip - 0.9), 0, 1) ** 1.6;
  const inner = (x: number): number =>
    lerp(0.44, 0.68, smoothstep(x, 0.9, tip));
  const along = [aft, -2, -0.8, 0.3, 0.9, 1.3, 1.7, notch, 2.5, 2.8, 3.1, tip];
  for (const side of [-1, 1]) {
    s.loft(
      along.map(x => {
        // Each of them is a knife, and its edge comes up to the nose.
        const up = clamp((x - 0.7) / (tip - 0.7), 0, 1) ** 1.8;
        const y = (from: number): number => lerp(from, top(x) - 0.08, up);
        const [a, b] = [inner(x), outer(x)];
        return (
          [
            [top(x), a],
            [y(0.1), a],
            [y(-0.4), lerp(a, b, 0.4)],
            [y(0.02), b - 0.05 * (1 - up)],
            [y(0.2), b],
            [top(x) - 0.06, b],
            [top(x), b - 0.03],
          ] as const
        ).map(([h, z]): [number, number, number] => [x, h, z * side]);
      }),
      (_, k) => (k === 3 ? RUBBER : YELLOW),
      [0, 0.3, side * 0.75],
    );
    // The back of it, and what drives it.
    const back = (y: number, z: number): [number, number, number] => [
      aft,
      y,
      z * side,
    ];
    s.quad(
      back(0.74, 0.44),
      back(0.74, 1.03),
      back(0.02, 1.01),
      back(-0.4, 0.69),
      [-1, 0, 0],
      RUBBER,
    );
    s.box(aft - 0.16, 0.12, side * 0.72, 0.34, 0.5, 0.24, RUBBER);
    // Red along its side, all leaning back from the speed.
    for (let k = 0; k < 7; k++) {
      const x = -2.75 + k * 0.5;
      const z = side * 1.072;
      const wide = 0.34 - k * 0.025;
      s.quad(
        [x, 0.27, z],
        [x + wide, 0.27, z],
        [x + wide + 0.16, 0.64, z],
        [x + 0.16, 0.64, z],
        [0, 0, side],
        RED,
      );
    }
  }
  // The deck, in one as far as the notch and then out along both noses; and the
  // roof of the tunnel under it.
  for (let k = 0; k + 1 < along.length; k++) {
    const [a, b] = [along[k], along[k + 1]];
    const strip = (from: (x: number) => number, to: (x: number) => number) =>
      s.quad(
        [a, top(a), from(a)],
        [b, top(b), from(b)],
        [b, top(b), to(b)],
        [a, top(a), to(a)],
        [-0.03, 1, 0],
        YELLOW,
      );
    const edge = (x: number): number => outer(x) - 0.03;
    if (b <= notch) {
      strip(x => -edge(x), edge);
    } else {
      strip(
        x => -edge(x),
        x => -inner(x),
      );
      strip(inner, edge);
    }
  }
  const lip = inner(notch);
  s.quad(
    [aft, 0.34, -0.45],
    [notch, top(notch) - 0.08, -lip],
    [notch, top(notch) - 0.08, lip],
    [aft, 0.34, 0.45],
    [0, -1, 0],
    RUBBER,
  );
  s.box(notch, top(notch) - 0.05, 0, 0.05, 0.1, lip * 2, RUBBER);
  // Up over the front seats, with a dark screen along the top of it.
  const cowl = (t: number): Array<[number, number, number]> =>
    [-1, -0.85, -0.4, 0, 0.4, 0.85, 1].map(a => [
      lerp(1.25, 0.18, t) - 0.25 * a * a * t,
      lerp(top(1.2), 1.16, t) - (Math.abs(a) === 1 ? 0.2 * t : 0),
      a * lerp(0.7, 0.86, t),
    ]);
  s.loft([cowl(0), cowl(1)], YELLOW, [0.5, 0.5, 0]);
  const screen = cowl(1).slice(1, -1);
  s.loft(
    [screen, screen.map(([x, y, z]) => [x - 0.16, y + 0.17, z * 0.96])],
    GLASS,
    [0.4, 1, 0],
  );
  // The sides of where they sit, the floor, and three rows of seats.
  for (const z of [-0.93, 0.93]) {
    s.box(-1.5, 0.85, z, 3.3, 0.24, 0.1, YELLOW);
    s.box(-1.5, 0.98, z, 3.3, 0.04, 0.13, RUBBER);
  }
  s.box(-1.5, 0.76, 0, 3.3, 0.05, 1.8, DECK);
  for (const x of [-1.55, -2.2, -2.85]) {
    for (const z of [-0.45, 0.45]) {
      s.box(x, 0.92, z, 0.4, 0.26, 0.78, WHITE);
      s.box(x - 0.2, 1.1, z, 0.1, 0.5, 0.78, WHITE);
      s.box(x - 0.14, 1.14, z, 0.05, 0.36, 0.6, RED);
    }
  }
  // An arrow down the nose, and the number it races with.
  const flat = (x: number, z: number, up: number): [number, number, number] => [
    x,
    top(x) + up,
    z,
  ];
  const UPWARD: [number, number, number] = [0, 1, 0];
  for (const z of [-1, 1]) {
    s.quad(
      flat(1.95, 0, 0.014),
      flat(1.3, z * 0.46, 0.014),
      flat(1.42, z * 0.12, 0.014),
      flat(1.42, 0, 0.014),
      UPWARD,
      RED,
    );
  }
  for (const z of [-0.84, 0.84]) {
    const at = (x: number, y: number, up: number): [number, number, number] =>
      flat(1.3 + x, z * 0.9 + y, up);
    const mark = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      up: number,
      stuff: Stuff,
    ): void =>
      s.quad(
        at(x0, y0, up),
        at(x1, y0, up),
        at(x1, y1, up),
        at(x0, y1, up),
        UPWARD,
        stuff,
      );
    mark(-0.24, 0.24, -0.14, 0.14, 0.014, WHITE);
    // A seven, to be read from the front.
    mark(-0.17, -0.11, -0.09, 0.09, 0.024, RUBBER);
    mark(-0.17, 0.17, -0.09, -0.04, 0.024, RUBBER);
  }
  const half = [aft, -1, 0.9, notch, tip].map((x): [number, number] => [
    x,
    outer(x),
  ]);
  return {
    geometry: s.geometry(),
    bare: () => speedboat(false).geometry,
    ring: [
      ...half,
      ...half.map(([x, z]): [number, number] => [x, -z]).reverse(),
    ],
    deck: x => top(x) + 0.04,
  };
}

/** The Titanic, small enough to have in Kinsale: black with a gold line, white
 *  above, and the four funnels. It is steered from the bridge that the real one
 *  had over its stern as well, from where all of it is in front of them. */
function titanic(wheel = true): Boat {
  const s = new Shell();
  helm(s, 4, wheel);
  const long = 24;
  const gold: Stuff = {color: 0xd8ab4a, rough: 0.35};
  const red: Stuff = {color: 0x8a2a22, rough: 0.5};
  const buff: Stuff = {color: 0xc98a3f, rough: 0.5};
  const shape = hull(s, long, 3.7, 1.9, 0.5, gold, red);
  // Portholes, in two rows.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 22; k++) {
      const t = 0.14 + k * 0.026;
      for (const up of [0.45, 0.72]) {
        const y = shape.sheer(t) * up;
        const x = (t - 0.5) * long + (y / 1.9) * 1.944 * t * t;
        const z = side * shape.wide(t) * (up < 0.5 ? 0.95 : 0.98);
        s.bar([x, y, z], [x, y, z + side * 0.025], 0.07, 0.07, 6, BRASS);
      }
    }
  }
  // Two white decks, with windows all along, and the bridge at the front.
  const houses: Array<readonly [number, number, number, number]> = [
    [-6.6, 6.4, 1.5, 2.5],
    [-5.7, 5.7, 1.3, 3.25],
  ];
  let foot = 1.5;
  for (const [from, to, half, top] of houses) {
    const mid = (from + to) / 2;
    s.box(mid, (foot + top) / 2, 0, to - from, top - foot, half * 2, WHITE);
    s.box(mid, top, 0, to - from + 0.24, 0.07, half * 2 + 0.24, TEAK);
    for (let x = from + 0.4; x < to - 0.2; x += 0.5) {
      s.box(x, top - 0.36, 0, 0.26, 0.28, half * 2 + 0.03, GLASS);
    }
    foot = top;
  }
  cabin(s, 4.3, 5.6, 3.25, 0.75, 1.1, 1.0, 0.15, [0.4, 0.85]);
  for (const x of [3.2, 0.9, -1.4, -3.7]) {
    const at = (y: number): [number, number, number] => [
      x - (y - 3.2) * 0.14,
      y,
      0,
    ];
    s.bar(at(3.2), at(5.3), 0.48, 0.46, 14, buff);
    s.bar(at(5.3), at(6), 0.475, 0.465, 14, RUBBER);
    houses.push([x - 0.8, x + 0.4, 0.45, 6]);
    for (const z of [-1, 1]) {
      s.bar(at(5.2), [x - 0.9, 3.28, z * 1.2], 0.012, 0.012, 3, WIRE);
    }
  }
  // Lifeboats, hung along the top deck.
  for (const z of [-1, 1]) {
    for (const x of [2, 0.2, -2.6, -4.6]) {
      s.bar([x - 0.6, 3.5, z * 1.4], [x, 3.46, z * 1.42], 0.05, 0.19, 7, WHITE);
      s.bar([x, 3.46, z * 1.42], [x + 0.6, 3.5, z * 1.4], 0.19, 0.05, 7, WHITE);
    }
  }
  // The masts, and the wire between them that it spoke to the world by.
  const mast = 8.6;
  const high = 9.2;
  s.bar([mast, 1.9, 0], [mast - 0.5, high, 0], 0.09, 0.05, 7, buff);
  s.bar([-7.3, 1.6, 0], [-7.8, high - 0.3, 0], 0.09, 0.05, 7, buff);
  s.bar([mast - 0.5, high, 0], [-7.8, high - 0.3, 0], 0.012, 0.012, 3, WIRE);
  s.bar([mast - 0.5, high, 0], [12.9, 2.7, 0], 0.012, 0.012, 3, WIRE);
  s.bar([-7.8, high - 0.3, 0], [-12.2, 1.9, 0], 0.012, 0.012, 3, WIRE);
  // The bridge over the stern, on its posts, with a rail all round.
  const {floor} = SAILING.kinds[4];
  const [aft, fore, out] = [-10.9, -8, 1.6];
  const mid = (aft + fore) / 2;
  s.box(mid, floor - 0.05, 0, fore - aft, 0.1, out * 2, TEAK);
  houses.push([aft, fore, out, floor]);
  for (const z of [-out, out]) {
    for (const x of [aft, mid, fore]) {
      const inner = z * (x === aft ? 0.72 : 0.85);
      s.bar([x, 1.5, inner], [x, floor, z], 0.05, 0.05, 6, WHITE);
      s.bar([x, floor, z], [x, floor + 1.5, z], 0.03, 0.03, 5, WHITE);
    }
    for (const up of [0.75, 1.5]) {
      s.bar(
        [aft, floor + up, z],
        [fore, floor + up, z],
        0.022,
        0.022,
        5,
        WHITE,
      );
    }
  }
  for (const x of [aft, fore]) {
    for (const up of [0.75, 1.5]) {
      s.bar(
        [x, floor + up, -out],
        [x, floor + up, out],
        0.022,
        0.022,
        5,
        WHITE,
      );
    }
  }
  return {
    geometry: s.geometry(),
    bare: () => titanic(false).geometry,
    ...edge(shape, long),
    houses,
    mast: [mast - 0.3, high],
  };
}

/** In the order that they are in `SAILING.kinds`. */
const KINDS: ReadonlyArray<() => Boat> = [
  () => yacht(),
  () => cruiser(),
  () => trawler(),
  () => speedboat(),
  () => titanic(),
];

/** One of them, where it is kept. */
export interface Moored {
  boat: Boat;
  /** Which of them: see `KINDS`. */
  kind: number;
  x: number;
  z: number;
  heading: number;
  size: number;
  color: THREE.Color;
  /** What draws it, and which in there it is. */
  mesh: THREE.InstancedMesh;
  index: number;
  solid: Array<Solid>;
}

/** Makes a boat something to bump into, and to stand on. */
export function solidify(
  boat: Boat,
  x: number,
  z: number,
  turn: number,
  s: number,
): Array<Solid> {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const out = ([a, c]: readonly [number, number]): {x: number; z: number} => ({
    x: x + (a * cos + c * sin) * s,
    z: z + (c * cos - a * sin) * s,
  });
  const guard = HARBOUR.boatGuard;
  const all: Array<Solid> = [];
  const deck = solids.add(
    boat.ring.map(out),
    (px, pz) => boat.deck(((px - x) * cos - (pz - z) * sin) / s) * s,
    Infinity,
    {guard, afloat: true},
  );
  all.push(deck);
  for (const [from, to, half, top] of boat.houses ?? []) {
    const corners: Array<[number, number]> = [
      [from, -half],
      [to, -half],
      [to, half],
      [from, half],
    ];
    all.push(
      solids.add(corners.map(out), top * s, Infinity, {guard, afloat: true}),
    );
  }
  if (boat.mast) {
    const [at, top] = boat.mast;
    const r = HARBOUR.mastThick / s;
    const corners: Array<[number, number]> = [
      [at - r, 0],
      [at, -r],
      [at + r, 0],
      [at, r],
    ];
    all.push(
      solids.add(corners.map(out), top * s, Infinity, {
        slim: true,
        afloat: true,
      }),
    );
  }
  return all;
}

/**
 * A boat in far fewer triangles, for when it is a few dozen dots long. Near
 * corners are made into one, as in render/rough.ts, but each triangle that is
 * left is all one colour and faces one way: a corner that is glass to one and
 * white paint to the next came out as black and blue specks over the harbour.
 */
function fromAfar({geometry, mast}: Boat): THREE.BufferGeometry {
  const from = geometry.attributes;
  const spots = new Map<string, THREE.Vector3>();
  const spotOf = (v: number): THREE.Vector3 => {
    const p = new THREE.Vector3().fromBufferAttribute(from.position, v);
    const key = p
      .toArray()
      .map(n => Math.floor(n / ROUGH.boat))
      .join();
    const was = spots.get(key);
    if (was) {
      return was;
    }
    spots.set(key, p);
    return p;
  };
  const lists: Record<string, Array<number>> = {
    position: [],
    normal: [],
    shade: [],
    stuff: [],
  };
  const put = (
    corners: ReadonlyArray<THREE.Vector3>,
    normal: THREE.Vector3,
    shade: ReadonlyArray<number>,
    stuff: ReadonlyArray<number>,
  ): void => {
    for (const p of corners) {
      lists.position.push(...p.toArray());
      lists.normal.push(...normal.toArray());
      lists.shade.push(...shade);
      lists.stuff.push(...stuff);
    }
  };
  const real = new THREE.Triangle();
  const sizes: Array<[number, number]> = [];
  for (let v = 0; v < from.position.count; v += 3) {
    real.setFromAttributeAndIndices(from.position, v, v + 1, v + 2);
    sizes.push([v, real.getArea()]);
  }
  // Where several have come down to the same one, it is as the biggest was.
  sizes.sort((a, b) => b[1] - a[1]);
  const had = new Set<string>();
  const normal = new THREE.Vector3();
  const was = new THREE.Vector3();
  for (const [v] of sizes) {
    // Rails and wires, which are too thin to be seen.
    if (from.stuff.getZ(v) > 0) {
      continue;
    }
    const corners = [spotOf(v), spotOf(v + 1), spotOf(v + 2)];
    const key = corners
      .map(p => p.toArray().join())
      .sort()
      .join();
    if (new Set(corners).size < 3 || had.has(key)) {
      continue;
    }
    had.add(key);
    real.set(corners[0], corners[1], corners[2]).getNormal(normal);
    was.fromBufferAttribute(from.normal, v);
    if (normal.dot(was) < 0) {
      normal.negate();
      corners.reverse();
    }
    put(
      corners,
      normal,
      [from.shade.getX(v), from.shade.getY(v), from.shade.getZ(v)],
      [from.stuff.getX(v), from.stuff.getY(v), 0],
    );
  }
  // What is as thin as a mast comes to nothing, so that is two flat strips.
  if (mast) {
    const [at, top] = mast;
    const white = new THREE.Color(WHITE.color).toArray();
    for (const [x, z] of [
      [ROUGH.mast, 0],
      [0, ROUGH.mast],
    ]) {
      const [a, b, c, d] = [
        new THREE.Vector3(at - x, 0.5, -z),
        new THREE.Vector3(at + x, 0.5, z),
        new THREE.Vector3(at + x, top, z),
        new THREE.Vector3(at - x, top, -z),
      ];
      // Not metal, as the real one is: flat, that is a mirror, and it was black.
      put(
        [a, b, c, a, c, d],
        normal.set(z, 0, x).normalize(),
        white,
        [0, 0.6, 0],
      );
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(lists)) {
    g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  }
  return g;
}

export function buildBoats(
  berths: ReadonlyArray<Berth>,
  /** How simply those a long way off are lit. */
  beyond: Quality["far"],
): {
  meshes: Array<THREE.InstancedMesh>;
  boats: Array<Moored>;
  /** Draws those further off than this from fewer triangles: `metres` for each
   *  metre of `ROUGH.boatFrom`. */
  thinOut(eye: THREE.Vector3, metres: number): void;
} {
  const boats: Array<Moored> = [];
  /** The same boats twice, from near to and from far off. */
  const pairs: Array<[THREE.InstancedMesh, THREE.InstancedMesh]> = [];
  const material = shellMaterial(true);
  const simple = beyond.simply ? plainShell(beyond.shade) : material;
  const random = rng(808);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const at = new THREE.Vector3();
  const {fast, motor} = HARBOUR.share;
  const [sx, sz] = SAILING.stand.at;
  const kinds = berths.map(({x, z, mast, tied, liner}) => {
    if (tied && Math.hypot(x - sx, z - sz) < 2.5) {
      return 3;
    }
    if (liner || mast) {
      return liner ? 4 : 0;
    }
    const k = random();
    return k < fast ? 3 : k < motor ? 1 : 2;
  });
  const meshes = KINDS.flatMap((make, kind) => {
    const boat = make();
    const afar = fromAfar(boat);
    const mine = berths.filter((_, i) => kinds[i] === kind);
    const squares = new Map<
      string,
      Array<[THREE.Matrix4, Omit<Moored, "mesh" | "index">]>
    >();
    const size = HARBOUR.boatSquare;
    mine.forEach(({x, z, heading, tied, liner}) => {
      turn.setFromAxisAngle(UP as THREE.Vector3, heading);
      // Those two are as big as they are drawn to be, and the rest all sizes.
      const any = kind === 3 ? 1 : 0.82 + random() * 0.5;
      const s = liner ? HARBOUR.liner.size : any;
      const stern = tied ? -boat.ring[0][0] * s : 0;
      at.set(x + Math.cos(heading) * stern, 0, z - Math.sin(heading) * stern);
      matrix.compose(at, turn, scale.set(s, s, s));
      const hulls = liner ? [HARBOUR.liner.paint] : HARBOUR.hulls;
      const key = `${Math.floor(x / size)},${Math.floor(z / size)}`;
      const square = squares.get(key) ?? [];
      squares.set(key, square);
      square.push([
        matrix.clone(),
        {
          boat,
          kind,
          x: at.x,
          z: at.z,
          heading,
          size: s,
          color: new THREE.Color(hulls[Math.floor(random() * hulls.length)]),
          solid: solidify(boat, at.x, at.z, heading, s),
        },
      ]);
    });
    return [...squares.values()]
      .map(all => {
        const mesh = new THREE.InstancedMesh(
          boat.geometry,
          material,
          all.length,
        );
        all.forEach(([m, one], i) => {
          mesh.setMatrixAt(i, m);
          mesh.setColorAt(i, one.color);
          boats.push({...one, mesh, index: i});
        });
        mesh.computeBoundingSphere();
        const far = new THREE.InstancedMesh(afar, simple, all.length);
        // One list of where they are does for both, so one that is sailed off is
        // gone from this as well.
        far.instanceMatrix = mesh.instanceMatrix;
        far.instanceColor = mesh.instanceColor;
        far.boundingSphere = mesh.boundingSphere;
        far.visible = false;
        for (const one of [mesh, far]) {
          one.castShadow = one.receiveShadow = true;
        }
        pairs.push([mesh, far]);
        return [mesh, far];
      })
      .flat();
  });
  const thinOut = (eye: THREE.Vector3, metres: number): void => {
    for (const [near, far] of pairs) {
      const {center, radius} = near.boundingSphere as THREE.Sphere;
      far.visible = center.distanceTo(eye) - radius > ROUGH.boatFrom * metres;
      near.visible = !far.visible;
    }
  };
  return {meshes, boats, thinOut};
}
