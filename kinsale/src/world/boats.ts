import * as THREE from "three";
import {HARBOUR, SAILING} from "../config";
import {UP, rng} from "../render/builder";
import {Shell, Stuff, shellMaterial} from "../render/shell";
import {Solid, solids} from "./solids";

// The boats: a sailing yacht, a motor cruiser and a small fishing boat.

/** x, z, heading, and 1 if it has a mast. Of one tied to a pontoon, the spot is
 *  where its stern comes to: how long it is, is decided here. */
export interface Berth {
  x: number;
  z: number;
  heading: number;
  mast: boolean;
  tied: boolean;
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
  /** A wheelhouse: from and to along the boat, half its width, its roof. */
  house?: readonly [number, number, number, number];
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
): {sheer(t: number): number; wide(t: number): number} {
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
      return up === 0 ? WHITE : up === 1 ? stripe : up === 4 ? stripe : PAINT;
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
    const ma: [number, number, number] = [a[0][0], a[0][1] + 0.05, 0];
    const mb: [number, number, number] = [b[0][0], b[0][1] + 0.05, 0];
    s.quad(a[0], b[0], mb, ma, [0, 1, -0.05], DECK);
    s.quad(ma, mb, b[last], a[last], [0, 1, 0.05], DECK);
  }
  return {sheer, wide};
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
  s.loft([ring(0), ring(1)], WHITE, inside);
  s.loft([ring(glass[0], 0.012), ring(glass[1], 0.012)], GLASS, inside);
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
  for (let k = 0; k < parts; k++) {
    const a = (k / parts) * round;
    const b = ((k + 1) / parts) * round;
    s.bar(at(a, r), at(b, r), 0.026, 0.026, sides, TEAK);
  }
  const {spokes} = SAILING.wheel;
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * round;
    s.bar(at(a, 0), at(a, r * 1.28), 0.017, 0.02, sides, TEAK);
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
  const shape = hull(s, long, 3.1, 1.02, 0.68, {color: 0x1c2c4a, rough: 0.3});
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
    {color: 0x1b2c50, rough: 0.85},
    [-1.4, 1.1, 0],
  );
  // Mast, boom with the sail stowed along it, and the wires.
  const mast = 0.75;
  const high = 13.2;
  s.bar([mast, 1.3, 0], [mast, high, 0], 0.075, 0.06, 7, ALLOY);
  s.bar([mast, 2.15, 0], [-3.1, 2.25, 0], 0.055, 0.05, 6, ALLOY);
  s.bar([mast - 0.1, 2.36, 0], [-2.9, 2.36, 0], 0.17, 0.1, 7, {
    color: 0x1b2c50,
    rough: 0.9,
  });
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
  const shape = hull(s, long, 3.0, 1.15, 0.9, {color: 0x20262c, rough: 0.3});
  cabin(s, -0.9, 2.2, 0.98, 0.5, 1.12, 0.6, 0.8, [0.3, 0.75]);
  cabin(s, -1.5, 0.9, 1.4, 1.15, 1.08, 0.86, 0.75, [0.32, 0.9]);
  s.box(-2.8, 1.0, 0, 2.2, 0.08, 1.9, TEAK);
  s.box(-3.95, 1.12, 0, 0.3, 0.5, 2.1, WHITE);
  s.box(-4.45, 0.75, 0, 0.42, 0.95, 0.42, RUBBER);
  s.bar([-0.9, 2.6, 0], [-1.2, 3.7, 0], 0.03, 0.02, 5, ALLOY);
  s.box(-0.5, 2.75, 0, 0.5, 0.14, 0.5, WHITE);
  rail(s, shape, long, 0.45, 0.97);
  return {
    geometry: s.geometry(),
    bare: () => cruiser(false).geometry,
    ...edge(shape, long),
    house: [-1.5, 0.7, 1.05, 2.61],
  };
}

function trawler(wheel = true): Boat {
  const s = new Shell();
  helm(s, 2, wheel);
  const long = 9.0;
  const shape = hull(s, long, 3.5, 1.45, 0.84, {color: 0xe8e2d2, rough: 0.45});
  // The wheelhouse forward of the middle, upright, windows all round.
  cabin(s, 0.1, 2.3, 1.3, 2.05, 0.98, 0.84, 0.12, [0.52, 0.86]);
  s.bar([0.3, 3.4, 0], [0.3, 6.1, 0], 0.07, 0.05, 6, {
    color: 0xd9a02c,
    rough: 0.5,
  });
  s.bar([0.3, 5.4, 0], [-3.2, 4.2, 0], 0.05, 0.04, 6, {
    color: 0xd9a02c,
    rough: 0.5,
  });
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
        color: [0x2f6aa0, 0xd9622a, 0x3a3f42][k % 3],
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
    house: [0.1, 2.3, 0.96, 3.41],
    mast: [0.3, 6.1],
  };
}

/** One of them, where it is kept. */
export interface Moored {
  boat: Boat;
  /** Which of the three: a yacht, a cruiser or a fishing boat. */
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
  if (boat.house) {
    const [from, to, half, top] = boat.house;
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

export function buildBoats(berths: ReadonlyArray<Berth>): {
  meshes: Array<THREE.InstancedMesh>;
  boats: Array<Moored>;
} {
  const boats: Array<Moored> = [];
  const material = shellMaterial(true);
  const random = rng(808);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const at = new THREE.Vector3();
  const kinds = berths.map(b => (b.mast ? 0 : random() < 0.62 ? 1 : 2));
  const meshes = [yacht(), cruiser(), trawler()].flatMap((boat, kind) => {
    const mine = berths.filter((_, i) => kinds[i] === kind);
    const squares = new Map<
      string,
      Array<[THREE.Matrix4, Omit<Moored, "mesh" | "index">]>
    >();
    const size = HARBOUR.boatSquare;
    mine.forEach(({x, z, heading, tied}) => {
      turn.setFromAxisAngle(UP as THREE.Vector3, heading);
      const s = 0.82 + random() * 0.5;
      const stern = tied ? -boat.ring[0][0] * s : 0;
      at.set(x + Math.cos(heading) * stern, 0, z - Math.sin(heading) * stern);
      matrix.compose(at, turn, scale.set(s, s, s));
      const hulls = kind === 2 ? HARBOUR.workHulls : HARBOUR.hulls;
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
    return [...squares.values()].map(all => {
      const mesh = new THREE.InstancedMesh(boat.geometry, material, all.length);
      all.forEach(([m, one], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, one.color);
        boats.push({...one, mesh, index: i});
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  });
  return {meshes, boats};
}
