import * as THREE from "three";
import {CAFE, CAMERA, HOUSE} from "../config";
import {
  fadeInFront,
  type NearFade,
  type Vec3Like,
} from "../../../shared/fadeInFront";
import {
  PALETTE as C,
  surface,
  texture,
  waterMaterial,
} from "../render/materials";
import {books, MORE_SHELVES} from "./books";
import {library, logRoom, musicRoom} from "./fifth";
import {groundLight} from "./ground";
import {BY_FEEDER, hang, PICTURES} from "./pictures";
import {Kit, solid, type Solid} from "./kit";
import {
  COLS,
  GAP,
  HEDGE,
  hedges,
  laneX,
  PEN,
  PITCH,
  pouffes,
  ROWS,
} from "./maze";
import {lavaMaterial} from "../render/lava";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {learn} from "../render/plain";
import {roundBox} from "./roundBox";

/** Water: touch it and it is a splash and back to dry floor. */
export interface Pool {
  d0: number;
  d1: number;
  level: number;
  /** The dry floor just before it, where a wet cat gets out. */
  edge: number;
  /** How far down it goes. */
  bottom: number;
}

export interface Room {
  name: string;
  /** What to say as the cat walks in. */
  hint: string;
  d0: number;
  d1: number;
  /** Where the door out of it is. The doors wander from side to side so the
   *  way through is never one straight line. */
  doorX: number;
  wall: number;
  skirting: number;
  floor: [number, number];
  tiles: "boards" | "tiles";
  curtain: [number, number];
  /** How high up its floor is. */
  floor0?: number;
  /** Which turn it takes at windows and pictures, for a room built after they
   *  were hung: nothing already on a wall was to move. None of the family's
   *  pictures go in these. */
  late?: number;
  /** Where along it they go, if not evenly. */
  hangs?: ReadonlyArray<number>;
  night?: boolean;
  /** Has a fog in it. The plain way of drawing only works that out at the
   *  corners of things, so what is long is given more of them. */
  foggy?: boolean;
}

/** The heights of the upper floors. */
export const UPSTAIRS = 6;
export const TOP = 12;
export const LOFT = 18;
export const EAVES = 24;

/** A staircase: `first` is where the bottom step starts. Each step is too
 *  high to walk up, so every one is a jump. */
export interface Flight {
  /** The floor it goes up from. */
  base: number;
  d0: number;
  d1: number;
  first: number;
  deep: number;
  count: number;
  rise: number;
  carpet: number;
}

export const STAIRS: Flight = {
  base: 0,
  carpet: C.red,
  d0: 104,
  d1: 120,
  first: 106,
  deep: 1.5,
  count: 8,
  rise: UPSTAIRS / 8,
};

/** The dog has the floor between the two gates. */
export const ATTIC = {
  d0: 120,
  d1: 147,
  gate0: 125,
  gate1: 143.4,
  /** The scratching post in its half of the room. */
  post: {x: -4.6, d: 127.75},
  beams: 7,
} as const;

/** The big toy bricks: from one stud to the next, and how wide a stud is. */
const BRICK = {pitch: 14 / 18, stud: 0.23} as const;
export const BRICKS = [
  0xd9281f, 0xf7c61d, 0x1c66c4, 0x2f9e44, 0xf08a1d,
] as const;

export const TV_ROOM = {d0: ATTIC.d1, d1: 169} as const;
/** The picture on the big television, and the remote for it. */
export const SCREEN = {x: -2.4, y: 3.3, d: 167.66, w: 6.4, h: 3.6} as const;
export const REMOTE = {x: -1.2, d: 159.6, w: 0.8, long: 2.2} as const;

/** The candles, and the sprinklers they set off. */
export const CANDLE_ROOM = {d0: TV_ROOM.d1, d1: TV_ROOM.d1 + 24} as const;
/** Where the water comes down: rows right across the room, and lanes. */
export const SPRINKLERS = {
  rows: [174.2, 178.9, 183.6, 188.3],
  lanes: [-5.25, -1.75, 1.75, 5.25],
  /** Height of the pipe, which the camera has to fit under. */
  pipe: 5.7,
} as const;
/** Each big candle: where, how high and how thick. All in the dry strips, by
 *  the walls, so there is always a way past. */
export const CANDLES: ReadonlyArray<{
  x: number;
  d: number;
  tall: number;
  r: number;
}> = [170.6, 176.55, 181.25, 185.95].flatMap((d, i) =>
  [-1, 1].flatMap(side => [
    {x: side * 6.5, d: d - 0.35, tall: 1.9 - (i % 2) * 0.3, r: 0.3},
    {x: side * 6.45, d: d + 0.35, tall: 1.2 + (i % 2) * 0.2, r: 0.26},
  ]),
);

/** The small cupboard by the door out of there. */
export const CUPBOARD = {
  x: -5.3,
  d: CANDLE_ROOM.d1 - 0.65,
  w: 2.1,
  depth: 0.92,
} as const;

/** A piano that a cat can play, by its stool. */
export interface Playable {
  x: number;
  d: number;
  /** The floor it is on, and how high the seat is over that. */
  floor: number;
  seat: number;
  /** The middle of the keys, and the tops of them. */
  keysD: number;
  keys: number;
  /** How far forward on the stool a cat sits to play. */
  lean: number;
  /** Half its width, and where the far side of it is. */
  half: number;
  end: number;
}

/** The one in the candle room. */
export const PIANO_AT: Playable = {
  x: 3.4,
  d: CANDLE_ROOM.d1 - 2.4,
  seat: 0.76,
  keysD: CANDLE_ROOM.d1 - 1.62,
  keys: 1.36,
  lean: 0.12,
  floor: UPSTAIRS,
  half: 2.3,
  // It stands against the far wall. There are stairs beyond that.
  end: CANDLE_ROOM.d1,
};

/** Up to the third floor, with a landing first to get dry on. */
export const MORE_STAIRS: Flight = {
  base: UPSTAIRS,
  carpet: C.purple,
  d0: CANDLE_ROOM.d1,
  d1: CANDLE_ROOM.d1 + 16,
  first: CANDLE_ROOM.d1 + 4,
  deep: 1.5,
  count: 8,
  rise: (TOP - UPSTAIRS) / 8,
};

/** Somebody is asleep in here. */
export const QUIET_ROOM = {
  d0: MORE_STAIRS.d1,
  d1: MORE_STAIRS.d1 + 24,
} as const;
/** Their bed, by its middle, with the head at the far end; and the height of
 *  the mattress. */
export const BIG_BED = {
  x: -3.7,
  d: QUIET_ROOM.d0 + 12.2,
  w: 5.2,
  long: 10.4,
  top: 1.5,
} as const;

/** A patch of floor, by its middle. */
export interface Patch {
  x: number;
  d: number;
  w: number;
  long: number;
}
const patch = (x: number, along: number, w: number, long: number): Patch => ({
  x,
  d: QUIET_ROOM.d0 + along,
  w,
  long,
});
/** Where paws make next to no noise. */
export const RUGS: ReadonlyArray<Patch> = [
  patch(0, 1.5, 4.4, 2.2),
  patch(4.4, 9.9, 4, 3.2),
  patch(1, 15, 3, 2.2),
  patch(4.6, 20.6, 3.4, 2.6),
];
/** Loose boards, in rows with one gap in each, on alternate sides. The floor's
 *  boards are 1 wide, and these are cut from them, so they begin and end on
 *  whole numbers. */
export const CREAKS: ReadonlyArray<Patch> = [
  patch(-4, 4.6, 6, 1.06),
  patch(4.5, 4.6, 5, 1.06),
  patch(1, 7.6, 4, 1.06),
  patch(5, 12.7, 4, 1.06),
  patch(1, 17.6, 4, 1.06),
];
/** Things that squeak, just where a cat in a hurry would tread. */
export const SQUEAKERS: ReadonlyArray<{x: number; d: number}> = [
  {x: 5.3, d: QUIET_ROOM.d0 + 7.2},
  {x: 0.3, d: QUIET_ROOM.d0 + 12.4},
  {x: 2, d: QUIET_ROOM.d0 + 20},
];

/** The dog has got in here. */
export const LAUNDRY = {
  d0: QUIET_ROOM.d1,
  d1: QUIET_ROOM.d1 + 26,
  doorX: 3.5,
  /** The dog runs up and down between the baskets, along these. */
  lanes: [-2.5, 2.5],
  /** The heap of washing it cannot leave alone, and where it stands to dig. */
  heap: {x: -5.5, d: QUIET_ROOM.d1 + 13},
  digs: {x: -3, d: QUIET_ROOM.d1 + 13},
} as const;

/** Baskets of washing, by their middles, in three rows. Never further apart
 *  than a cat can run while the dog is still making up its mind. */
export const BASKETS: ReadonlyArray<{x: number; d: number}> = [
  [0, 3.6],
  [-5, 5],
  [5, 6],
  [0, 9],
  [5, 11],
  [0, 14.5],
  [5, 17],
  [-5, 18.5],
  [0, 20],
  [5, 22],
].map(([x, along]) => ({x, d: LAUNDRY.d0 + along}));
/** The washing machines against the right-hand wall, all four together. */
export const WASHERS = {
  x: 6.38,
  w: 1.24,
  /** Of the bottom ones. The dryers are on top of that. */
  high: 2,
  d0: LAUNDRY.d0 + 12.55,
  d1: LAUNDRY.d0 + 15.65,
} as const;
export const BASKET = {half: 0.85, clothes: 0.5} as const;

/** The floor is lava. A step inside each door is not, and in between there is
 *  a table, and whatever can be knocked off it. */
export const LAVA_ROOM = {
  d0: LAUNDRY.d1,
  d1: LAUNDRY.d1 + 28,
  table: {
    d0: LAUNDRY.d1 + 4.2,
    d1: LAUNDRY.d1 + 14.9,
    half: 3.6,
    top: 1.25,
  },
} as const;

export const LAVA = {
  d0: LAVA_ROOM.d0 + 3,
  d1: LAVA_ROOM.d0 + 25,
  /** Where the top of it is to begin with, and once the lamp is in it. Both
   *  are below the step at each end, waves and all. */
  low: TOP - 0.62,
  high: TOP - 0.18,
  /** A cat with its paws no further over it than this is in it. */
  over: 0.2,
  /** The rock underneath. */
  bed: TOP - 1.4,
} as const;

/** What the water makes of it: rows of rock, that are just enough to get from
 *  the table to the far side. */
export const ROCKS = {
  d0: LAVA_ROOM.table.d1 + 0.02,
  count: 12,
  long: 0.84,
  half: 1.68,
  /** How high the top of it floats, and how thick it is. */
  top: 0.45,
  deep: 1.3,
} as const;

/** How far along the lava leaps over it: far enough apart to stop between. */
export const SPITS: ReadonlyArray<number> = [17.4, 20.2, 23].map(
  along => LAVA_ROOM.d0 + along,
);

/** The cups and jugs on the table, by their middles. The near end is left
 *  clear to land on. A cup makes a row of rock and a jug makes two, and there
 *  are six and three of them: twelve rows. */
export const VESSELS: ReadonlyArray<{x: number; d: number; jug: boolean}> = [
  {x: -2.3, along: 6.8, jug: false},
  {x: 1.7, along: 6.5, jug: false},
  {x: -0.4, along: 8.3, jug: true},
  {x: 2.8, along: 8.9, jug: false},
  {x: -2.8, along: 9.9, jug: false},
  {x: 2.7, along: 11.6, jug: true},
  {x: -1.8, along: 12.2, jug: false},
  {x: 1.4, along: 13.9, jug: false},
  {x: -2.7, along: 14.1, jug: true},
].map(({x, along, jug}) => ({x, d: LAVA_ROOM.d0 + along, jug}));

/** Right in the middle of them, where it is a nuisance. */
export const LAMP_AT = {x: 0.4, d: LAVA_ROOM.d0 + 11} as const;

/** Everything nobody knew where to put. The shelves and the wall of boxes both
 *  go right across, so the way through is over them. */
export const STORE_ROOM = {
  d0: LAVA_ROOM.d1,
  d1: LAVA_ROOM.d1 + 27,
  shelves: {d0: LAVA_ROOM.d1 + 14, d1: LAVA_ROOM.d1 + 16.2, top: 6.6},
  boxes: {d0: LAVA_ROOM.d1 + 22.4, d1: LAVA_ROOM.d1 + 23.8, top: 3.6},
  /** The two stacks in between, and how big the tops of them are. A cat that
   *  is simply running goes 4.7 in a jump, which is clean over the cases: so
   *  behind them is a box to come down on. */
  cases: {x: -2.4, d: LAVA_ROOM.d1 + 18.9},
  trunks: {x: 1.7, d: LAVA_ROOM.d1 + 20.2},
  stack: {w: 2.6, depth: 2.2},
  landing: {x: -2.4, d: LAVA_ROOM.d1 + 21.25, w: 2.8, depth: 2.3, top: 4.6},
  /** How far along the swinging sacks are. Between two of them there is just
   *  room for a cat to wait. */
  sacks: [3.6, 6.7, 9.8].map(along => LAVA_ROOM.d1 + along),
} as const;

/** A spider's web, from a wall to a broom: how far across it goes, and the
 *  height of the floor under it. All are too tall to jump, and every one
 *  leaves a way past, on alternate sides to begin with. */
export interface WebSpot {
  x0: number;
  x1: number;
  d: number;
  y: number;
}
export const WEBS: ReadonlyArray<WebSpot> = [
  {x0: -5.75, x1: -0.6, d: STORE_ROOM.d0 + 5.15, y: TOP},
  {x0: 0.4, x1: 5.75, d: STORE_ROOM.d0 + 8.25, y: TOP},
  {x0: 3.6, x1: 6.95, d: STORE_ROOM.d0 + 11.35, y: TOP},
  {
    x0: -6.95,
    x1: -4.4,
    d: STORE_ROOM.d0 + 15.1,
    y: TOP + STORE_ROOM.shelves.top,
  },
  {
    x0: 2.7,
    x1: 6.95,
    d: STORE_ROOM.d0 + 23.5,
    y: TOP + STORE_ROOM.boxes.top,
  },
];

/** A string to trip over, from one end to the other, and what hangs above. It
 *  runs across the room, or, where both `x` are the same, along it. */
export interface WireSpot {
  x0: number;
  x1: number;
  d0: number;
  d1: number;
  y: number;
  /** Where whatever it is hangs. */
  over: {x: number; d: number};
}
const across = (
  x0: number,
  x1: number,
  along: number,
  over: number,
): WireSpot => {
  const d = STORE_ROOM.d0 + along;
  return {x0, x1, d0: d, d1: d, y: TOP, over: {x: over, d}};
};
const alongShelves = (x: number): WireSpot => ({
  x0: x,
  x1: x,
  d0: STORE_ROOM.shelves.d0 + 0.1,
  d1: STORE_ROOM.shelves.d1 - 0.1,
  y: TOP + STORE_ROOM.shelves.top,
  over: {x, d: STORE_ROOM.d0 + 15.1},
});
export const WIRES: ReadonlyArray<WireSpot> = [
  // In the way of the mouse; either side of the top of the dust sheet; and
  // one more when it looks as if it is all over.
  across(-6.9, -1.2, 11.75, -4),
  alongShelves(-2.1),
  alongShelves(3.3),
  across(-6.9, 6.9, 25.7, -2),
];

/** Where the toy train runs, and the height of the holes it goes in at. */
export const RAILS = {d: 101.3, hole: 1.8} as const;

/** The first of the two tall clocks, on the left by the first sack. */
export const CLOCK = {x: -6.38, d: STORE_ROOM.sacks[0], w: 1.24, depth: 1.6};

/** The maze: see maze.ts for the plan of it. `first` is how far in the first of
 *  its lanes is, which leaves a strip of floor at each end where nothing can get
 *  at a cat. */
export const MAZE_ROOM = {
  d0: STORE_ROOM.d1,
  d1: STORE_ROOM.d1 + 26.2,
  first: 3.2,
  /** How tall the hedges are: low enough to look over from above, and too
   *  tall for a cat to step up on. */
  hedge: 0.9,
} as const;

/** Up to the fourth floor. */
export const HIGH_STAIRS: Flight = {
  base: TOP,
  carpet: C.teal,
  d0: MAZE_ROOM.d1,
  d1: MAZE_ROOM.d1 + 16,
  first: MAZE_ROOM.d1 + 4,
  deep: 1.5,
  count: 8,
  rise: (LOFT - TOP) / 8,
};

/** The gym: weights, then running machines, then a floor that wants mopping,
 *  then towels nobody would want to be dried with, then a wall to climb up
 *  one side of and down the other, then somebody's enormous bouncy balls. */
export const GYM = {
  d0: HIGH_STAIRS.d1,
  d1: HIGH_STAIRS.d1 + 61,
  /** Barbells on the floor, right across; and the middle of where the loose one
   *  rolls. It leaves room to stand between it and either of the others. */
  weights: [4, 13.4].map(along => HIGH_STAIRS.d1 + along),
  rolls: HIGH_STAIRS.d1 + 8.8,
} as const;

/** The running machines, by the middles of their belts. Low enough to walk up
 *  onto, and between them they fill the room. */
export const BELTS = {
  d0: GYM.d0 + 15.6,
  d1: GYM.d0 + 22.6,
  top: 0.32,
  w: 4.2,
  xs: [-4.6, 0, 4.6],
  /** Height of the middle of the screens, for a camera that is above a cat. */
  screen: 3.6,
} as const;

/** Where somebody has been sweating. In three rows, each with a dry way
 *  through it, and that is not straight on from the one before. */
export const SWEATY: ReadonlyArray<Patch> = [
  [-5.2, 24.9, 4.2, 1.9],
  [-1.9, 25.2, 3.6, 1.6],
  [1.6, 24.8, 4.2, 1.9],
  [-1.5, 27.3, 3.8, 1.7],
  [1.7, 27.1, 3.6, 1.9],
  [5, 27.3, 4.1, 1.7],
  [-5.3, 29.4, 3.8, 1.6],
  [-2.2, 29.3, 3.6, 1.8],
  [4.9, 29.4, 4, 1.7],
].map(([x, along, w, long]) => ({x, d: GYM.d0 + along, w, long}));

/** Towels gone stiff and prickly, laid right across the room in three rows with
 *  one way through each: `x` is the middle of that. There is room to stand
 *  between them and look for the next. */
export const TOWELS = {
  rows: [
    {x: -4.6, along: 32.2},
    {x: 4.4, along: 35.6},
    {x: -2.2, along: 39},
  ].map(({x, along}) => ({x, d: GYM.d0 + along})),
  gap: 2.5,
  long: 1.3,
  thick: 0.14,
} as const;

/** The climbing wall. Going up, there are only holds on some of it: low down
 *  they are on the left, and higher up they are in the middle, so a cat has to
 *  go across as well. Coming down, they are everywhere. */
export const CRAG = {
  d0: GYM.d0 + 41.4,
  d1: GYM.d0 + 42.8,
  mid: 2.7,
  top: 5.4,
  low: {x0: -7, x1: -0.6},
  high: {x0: -3.8, x1: 3.4},
} as const;

/** Where the bouncy balls come from, how high that is, and how far they get:
 *  not as far as the foot of the climbing wall, where a cat has its back to
 *  them. */
export const THROWERS = {
  xs: [2.7, -5.4],
  d: GYM.d0 + 58.6,
  top: 2.4,
  ends: GYM.d0 + 46.4,
} as const;

/** Where they drink tea and coffee, out of mugs as big as a cat. */
export const TEA_ROOM = {
  d0: GYM.d1,
  d1: GYM.d1 + 30,
  tables: [
    {x: 5.7, d: GYM.d1 + 14.4},
    {x: -5.6, d: GYM.d1 + 18.2},
  ],
} as const;

/** The mugs: x, how far along the room, how wide from the middle to the side,
 *  how high, what is in them, and which way the handle has ended up. Left
 *  wherever they were finished with, so there are no rows to learn; but there
 *  is always a way between them for a cat that goes carefully. */
export const MUGS = (
  [
    [1.3, 3.9, 1.3, 1.5, "tea", 2.4],
    [-5.4, 5.3, 1.1, 1.3, "coffee", 0.6],
    [5.4, 5.5, 1.1, 1.3, "tea", 3.7],
    [-2.4, 8.3, 1.4, 1.6, "coffee", -0.7],
    [3.2, 7.7, 1.1, 1.4, "tea", 5.2],
    [0.9, 11.9, 1.35, 1.5, "tea", 1.1],
    [5, 10.8, 1.15, 1.4, "coffee", 2.9],
    [-3.8, 14, 1.35, 1.5, "coffee", 0.3],
    [2.6, 15.6, 1.2, 1.4, "tea", 4.1],
    [-0.9, 17.8, 1.4, 1.6, "tea", 2.6],
    [4.9, 18.9, 1.2, 1.4, "coffee", 1.9],
    [2.3, 22.1, 1.35, 1.5, "coffee", 5.6],
    [-4, 21.2, 1.2, 1.4, "tea", -0.4],
    [-1.2, 25.3, 1.3, 1.5, "tea", 3.3],
    [5.2, 24.7, 1.15, 1.4, "coffee", 2.2],
  ] as const
).map(([x, along, r, high, drink, turn]) => ({
  x,
  d: TEA_ROOM.d0 + along,
  r,
  high,
  drink,
  turn,
}));

/** What has been dropped in there: what, x, and how far along. */
const LITTER: ReadonlyArray<
  readonly ["spoon" | "bag" | "biscuit" | "sugar", number, number]
> = [
  ["spoon", -1, 2.2],
  ["biscuit", -4, 2.6],
  ["sugar", 4.3, 2.4],
  ["bag", -0.6, 5.9],
  ["biscuit", 0.6, 8.9],
  ["sugar", -1.2, 10.6],
  ["spoon", 5.6, 8.4],
  ["bag", -1.5, 12.7],
  ["biscuit", -5.7, 11.4],
  ["spoon", 0.4, 14.5],
  ["sugar", 5.3, 15.9],
  ["bag", 2.2, 18.6],
  ["biscuit", -3.1, 18.4],
  ["sugar", -1.2, 20.9],
  ["spoon", 5.4, 21.8],
  ["bag", 0.9, 24.5],
  ["biscuit", 2.9, 26.1],
  ["sugar", -4.4, 25.6],
  ["spoon", 1, 28],
];

/** The shelves of weights by the door of the gym: this far to each side. */
export const WEIGHTS = {
  x: 6.45,
  d: GYM.d0 + 1.7,
  w: 0.9,
  long: 2.5,
  top: 1.3,
} as const;

/** The big teapot on the floor by the door of the tea room. The knob on its lid
 *  is 1.7 up, but it is a way in: a cat that jumps at it is not to go over. */
export const POT = {x: 5.8, d: TEA_ROOM.d0 + 1.7, w: 1.5, top: 2.7} as const;

/** Where the baby lives. First milk, then the baby, and then up its blocks and
 *  along what hangs from its mobile to the top of the chest of drawers, which
 *  goes right across. */
export const NURSERY = {
  d0: TEA_ROOM.d1,
  d1: TEA_ROOM.d1 + 36,
  /** Heights a cat goes up by: 1.4, 1.3, 0.8 and 0.7, of the 1.96 it can. */
  blocks: [
    {x: 4.5, d: TEA_ROOM.d1 + 24.6, w: 2.4, top: 1.4},
    {x: 1.6, d: TEA_ROOM.d1 + 24.6, w: 2.5, top: 2.7},
  ],
  /** Everything that hangs is this big, and where a running jump of 4.4 from
   *  the one before comes down. */
  dangles: [
    {d: TEA_ROOM.d1 + 27.5, top: 3.5},
    {d: TEA_ROOM.d1 + 30, top: 3.7},
  ],
  dangle: {w: 3.2, long: 2.2},
  drawers: {d0: TEA_ROOM.d1 + 31.6, d1: TEA_ROOM.d1 + 33.4, top: 4.4},
} as const;

/** Up to the fifth floor, which is the last. */
export const LAST_STAIRS: Flight = {
  base: LOFT,
  carpet: C.purple,
  d0: NURSERY.d1,
  d1: NURSERY.d1 + 16,
  first: NURSERY.d1 + 4,
  deep: 1.5,
  count: 8,
  rise: (EAVES - LOFT) / 8,
};

/** Spilt ink with books flying about over it, and then a bookcase right across
 *  that is really a door. */
export const LIBRARY = {d0: LAST_STAIRS.d1, d1: LAST_STAIRS.d1 + 44} as const;

/** The world, on a stand by the door. It is a way in, so a cat that jumps at it
 *  is not to go over. */
export const GLOBE = {x: 5.6, d: LIBRARY.d0 + 3.4, w: 1.9, top: 2.8} as const;

/** No cat can jump over it. A running jump goes 4.7, and the books are 4.2
 *  apart: one from the middle of the last comes down on the next. */
export const INK = {
  d0: LIBRARY.d0 + 9,
  d1: LIBRARY.d0 + 23.4,
  books: [12.6, 16.8, 21].map(along => LIBRARY.d0 + along),
  book: {w: 3.2, long: 2.6, top: 0.55},
} as const;

/** The way up to the golden book, on the left. */
export const BIG_BOOKS = [
  {x: -4.4, d: LIBRARY.d0 + 26.9, w: 3.2, long: 2.6, top: 1.35},
  {x: -5.1, d: LIBRARY.d0 + 30, w: 3.4, long: 2.8, top: 2.6},
  {x: -5.4, d: LIBRARY.d0 + 34, w: 3, long: 4.4, top: 3.7},
] as const;
export const GOLDEN = {x: -5.6, d: LIBRARY.d0 + 35, y: 3.7} as const;

/** The bookcase, and the part of it that swings. */
export const SECRET = {
  x: 0,
  d: LIBRARY.d0 + 38.6,
  w: 3,
  depth: 1,
  // A cat on top of the books can get its paws to 6.01.
  high: 6.5,
  tall: 3.5,
} as const;

/** Wood for the fires: some rolling, a pile to get over, a stack to get
 *  through, and what is still burning. */
export const LOG_ROOM = {d0: LIBRARY.d1, d1: LIBRARY.d1 + 47} as const;

/** Across the room, in three rows two logs deep, one above another. */
export const LOG_PILE = {
  r: 0.47,
  rows: [
    {d: LOG_ROOM.d0 + 16.6, top: 0.94},
    {d: LOG_ROOM.d0 + 18.48, top: 1.88},
    {d: LOG_ROOM.d0 + 20.36, top: 0.94},
  ],
  /** Where the loose ones come from, and get to. */
  from: LOG_ROOM.d0 + 15.2,
  to: LOG_ROOM.d0 + 2.6,
} as const;

/** The stack, and the log in it that a cat fits through. */
export const HOLLOW = {
  x: -3,
  r: 0.98,
  d: LOG_ROOM.d0 + 26.6,
  long: 3.4,
  high: 5,
} as const;

/** Glowing, right across. The stumps are set out as the flying books are. */
export const COALS = {
  d0: LOG_ROOM.d0 + 31.4,
  d1: LOG_ROOM.d0 + 41.8,
  r: 1.4,
  top: 0.55,
  stumps: [
    {x: -2.2, along: 35},
    {x: 3.2, along: 35},
    {x: 0.4, along: 39.2},
    {x: 5, along: 39.2},
  ].map(({x, along}) => ({x, d: LOG_ROOM.d0 + along})),
  /** What it spits, and between which it does. */
  spits: [LOG_ROOM.d0 + 37.1],
} as const;
export const HEARTH = {
  d: LOG_ROOM.d0 + 37,
  w: 5.6,
  open: 2.9,
  high: 4.2,
  deep: 1.2,
} as const;

/** The music room: a metronome lying down, drums to bounce on, and a tune. */
export const MUSIC_ROOM = {d0: LOG_ROOM.d1, d1: LOG_ROOM.d1 + 44} as const;

/** `d` is what its arm turns about. */
export const METRONOME = {
  d: MUSIC_ROOM.d0 + 12.4,
  w: 2.6,
  long: 3,
  high: 1.1,
} as const;
export const DRUMS = {
  xs: [-4.2, 0, 4.2],
  d: MUSIC_ROOM.d0 + 21,
  r: 1.5,
  top: 0.9,
} as const;

/** Far too high for a cat that has not been on a drum; and a step down. */
export const AMPS = {
  d0: MUSIC_ROOM.d0 + 24.2,
  d1: MUSIC_ROOM.d0 + 26.2,
  d2: MUSIC_ROOM.d0 + 28.2,
  top: 4.4,
  step: 2.2,
} as const;

/** The keys to copy a tune on. There is room to walk between any two of them,
 *  and along in front. */
export const KEYS = {
  xs: [-5.1, -1.7, 1.7, 5.1],
  d: MUSIC_ROOM.d0 + 33.8,
  w: 2.1,
  long: 2.4,
} as const;
/** The grand piano on the stage. The keys are the same way off from the stool,
 *  and above it, as on the other: a cat's arms are only so long. */
export const GRAND: Playable = {
  x: 4.6,
  d: MUSIC_ROOM.d0 + 39.07,
  floor: EAVES,
  seat: 0.7,
  keysD: MUSIC_ROOM.d0 + 39.85,
  keys: 1.3,
  lean: 0.12,
  half: 1.9,
  end: MUSIC_ROOM.d0 + 43.3,
};
export const CURTAIN = {d: MUSIC_ROOM.d0 + 37.6, high: 6} as const;

/** All the floor the baby is allowed. */
export const PLAY_MAT = {
  d0: NURSERY.d0 + 14.4,
  d1: NURSERY.d0 + 21.8,
  half: 4.2,
} as const;

/** Spilt milk, in three rows, each with a dry way through that is on the other
 *  side from the last. */
export const SPILT: ReadonlyArray<Patch> = [
  [-4.7, 4, 4.4, 2],
  [-1.1, 4.2, 4, 1.8],
  [6, 3.9, 2.4, 1.7],
  [-6.4, 7.9, 1.9, 1.6],
  [0, 8.2, 4.6, 2.1],
  [4.2, 7.9, 4.8, 2],
  [-4.8, 11.9, 4.4, 2],
  [-1, 12.2, 4.2, 1.9],
  [6.3, 12, 1.6, 1.4],
].map(([x, along, w, long]) => ({x, d: NURSERY.d0 + along, w, long}));

/** The xylophone: right across the dry way through the last of the milk. */
export const XYLO = {
  x: 3.3,
  d: NURSERY.d0 + 12.2,
  /** From one bar to the next, and how long the longest is. */
  pitch: 0.46,
  long: 1.5,
} as const;

/** The whale, and the air that its bubbles float about in: over the part of
 *  the floor that there was nothing to do on. */
export const WHALE = {
  x: -6,
  d: NURSERY.d0 + 23.6,
  fills: {
    x0: -5.4,
    x1: -0.9,
    d0: NURSERY.d0 + 23.4,
    d1: NURSERY.d0 + 30.6,
    low: 0.8,
    high: 2.1,
  },
} as const;

/** The box with somebody in it, to the left of what hangs from the mobile. */
export const JACK_AT = {
  x: -4.5,
  d: NURSERY.d0 + 28.7,
  w: 1.3,
  high: 0.95,
} as const;

/** Some that somebody put down for the cat. */
export const SAUCER = {x: 5.7, d: NURSERY.d0 + 10.1} as const;

/** What is on the blocks. */
const LETTERS: Record<string, ReadonlyArray<string>> = {
  C: [".####", "#....", "#....", "#....", ".####"],
  A: [".###.", "#...#", "#####", "#...#", "#...#"],
  T: ["#####", "..#..", "..#..", "..#..", "..#.."],
};

/** The last room of all. */
export const CAT_CORNER = {
  d0: MUSIC_ROOM.d1,
  d1: MUSIC_ROOM.d1 + 12,
} as const;

export const DOG_BED = {x: 3.6, d: 133.6, top: 0.2} as const;

/** The bedroom one, by its middle. */
export const WARDROBE = {x: 5.1, d: 11.5, w: 3.8, depth: 4} as const;

/** Where the bookcase stands, against the right-hand wall. */
const BOOKCASE_D = 29.4;

export const ROOMS: ReadonlyArray<Room> = [
  {
    name: "The bedroom",
    hint: "Jump over the stripy snake, then over the bed!",
    d0: -3,
    d1: 18,
    doorX: -3,
    wall: 0x9fc0e2,
    skirting: C.white,
    floor: [0xb9824c, 0xab7541],
    tiles: "boards",
    curtain: [0x3c68a8, 0x4676b8],
  },
  {
    name: "The living room",
    hint: "Mind the robot vacuums!",
    d0: 18,
    d1: 40,
    doorX: 2.5,
    wall: 0xe9b877,
    skirting: C.white,
    floor: [0x8f5630, 0x844d2a],
    tiles: "boards",
    curtain: [0x1f7d79, 0x278c88],
  },
  {
    name: "The kitchen",
    hint: "Keep your paws dry! And who left that cake up there?",
    d0: 40,
    d1: 62,
    doorX: -2,
    wall: 0xf0d582,
    skirting: C.white,
    floor: [0xfaf4e6, 0x6fb0a4],
    tiles: "tiles",
    curtain: [0xc9492f, 0xd6573c],
  },
  {
    name: "The bathroom",
    hint: "Hop across the bath on the ducks!",
    d0: 62,
    d1: 80,
    doorX: 2.5,
    wall: 0x8fcfd1,
    skirting: 0x6fbfc6,
    floor: [0xffffff, 0xa9d3df],
    tiles: "tiles",
    curtain: [0xeef4f4, 0xdfeaea],
  },
  {
    name: "The playroom",
    hint: "Dodge the wool, climb the bricks, and don't tread on the little ones!",
    d0: 80,
    d1: 104,
    doorX: 0,
    wall: 0xe8a0b8,
    skirting: C.white,
    floor: [0xc99559, 0xbd894d],
    tiles: "boards",
    curtain: [0x6f4aa6, 0x7d57b5],
  },
  {
    name: "The stairs",
    hint: "Up you go! Watch out for bouncing balls!",
    d0: STAIRS.d0,
    d1: STAIRS.d1,
    doorX: 0,
    wall: 0x9db7d9,
    skirting: C.white,
    floor: [0xb9824c, 0xab7541],
    tiles: "boards",
    curtain: [0x3c68a8, 0x4676b8],
  },
  {
    name: "The attic",
    hint: "A puppy! Climb the cat trees, then up the curtain to the beams!",
    d0: ATTIC.d0,
    d1: ATTIC.d1,
    doorX: 0,
    wall: 0xd9b48c,
    skirting: C.wood,
    floor: [0xa8743f, 0x9a6836],
    tiles: "boards",
    curtain: [0x2f8a6b, 0x37997a],
    floor0: UPSTAIRS,
  },
  {
    name: "The TV room",
    hint: "Mind the cars and the plugs! Can you find the remote?",
    d0: TV_ROOM.d0,
    d1: TV_ROOM.d1,
    doorX: 4.4,
    wall: 0x8c86c9,
    skirting: C.white,
    floor: [0x8f5630, 0x844d2a],
    tiles: "boards",
    curtain: [0xd0457a, 0xda5688],
    floor0: UPSTAIRS,
  },
  {
    name: "The candle room",
    hint: "Smoky candles! Watch where the water goes, then run!",
    d0: CANDLE_ROOM.d0,
    d1: CANDLE_ROOM.d1,
    doorX: -3,
    wall: 0xc98f86,
    skirting: C.white,
    floor: [0xe9e2d2, 0x8fa9ad],
    tiles: "tiles",
    curtain: [0x7a3f6b, 0x874a78],
    floor0: UPSTAIRS,
    late: 9,
  },
  {
    name: "The top stairs",
    hint: "Phew, dry again! Up you go. Shh, somebody is asleep up there!",
    d0: MORE_STAIRS.d0,
    d1: MORE_STAIRS.d1,
    doorX: 0,
    wall: 0xa9a0cf,
    skirting: C.white,
    floor: [0xb9824c, 0xab7541],
    tiles: "boards",
    curtain: [0x4d4a94, 0x5956a3],
    floor0: UPSTAIRS,
    late: 10,
    hangs: [MORE_STAIRS.d0 + 2, MORE_STAIRS.d0 + 12],
  },
  {
    name: "The quiet room",
    hint: "Shhh! Push the stick just a little, and tiptoe past the human!",
    d0: QUIET_ROOM.d0,
    d1: QUIET_ROOM.d1,
    doorX: 3.5,
    wall: 0x6f7fb8,
    skirting: C.white,
    floor: [0x8f5f3a, 0x845533],
    tiles: "boards",
    curtain: [0x39407f, 0x434b8f],
    floor0: TOP,
    late: 11,
    night: true,
  },
  {
    name: "The laundry room",
    hint: "The dog is out! When it barks, hide in a basket!",
    d0: LAUNDRY.d0,
    d1: LAUNDRY.d1,
    doorX: LAUNDRY.doorX,
    wall: 0xbfe0ea,
    skirting: C.white,
    floor: [0xf4f7f8, 0xa9d3dd],
    tiles: "tiles",
    curtain: [0xf2b84b, 0xf6c66b],
    floor0: TOP,
    late: 13,
    hangs: [LAUNDRY.d0 + 8.5, LAUNDRY.d0 + 21],
  },
  {
    name: "The lava room",
    hint: "The floor is lava! Knock the water off the table, but mind the lamp!",
    d0: LAVA_ROOM.d0,
    d1: LAVA_ROOM.d1,
    // The storage room is laid out for a cat coming in just there.
    doorX: 3.5,
    wall: 0xe9a487,
    skirting: C.white,
    floor: [0xf3e6cf, 0xd9a877],
    tiles: "tiles",
    curtain: [0xb8432f, 0xc7523b],
    floor0: TOP,
    late: 14,
    hangs: [LAVA_ROOM.d0 + 6, LAVA_ROOM.d0 + 14, LAVA_ROOM.d0 + 22],
  },
  {
    name: "The storage room",
    hint: "Dodge the sacks, go round the webs, and jump over the red strings!",
    d0: STORE_ROOM.d0,
    d1: STORE_ROOM.d1,
    doorX: -2,
    wall: 0xd8c3a0,
    skirting: C.wood,
    floor: [0xb58a5c, 0xaa7f52],
    tiles: "boards",
    curtain: [0x8a6d4a, 0x957856],
    floor0: TOP,
    late: 12,
    // Things stand against every wall.
    hangs: [],
  },
  {
    name: "The midnight maze",
    hint: "Eat all the biscuits to open the gate! Don't get caught!",
    d0: MAZE_ROOM.d0,
    d1: MAZE_ROOM.d1,
    doorX: laneX(GAP),
    wall: 0x5d63b8,
    skirting: 0x8fdcff,
    floor: [0x262c63, 0x2c3370],
    tiles: "tiles",
    curtain: [0x8a4fb0, 0x9a5cc0],
    floor0: TOP,
    late: 15,
    night: true,
    // Clear of the mouths of the tunnel, half way along.
    hangs: [MAZE_ROOM.d0 + 6, MAZE_ROOM.d0 + 20],
  },
  {
    name: "The highest stairs",
    hint: "One more floor! Watch out for that ball!",
    d0: HIGH_STAIRS.d0,
    d1: HIGH_STAIRS.d1,
    doorX: 3,
    wall: 0xf0c9a0,
    skirting: C.white,
    floor: [0xb58a5c, 0xaa7f52],
    tiles: "boards",
    curtain: [0x22908c, 0x2ba39e],
    floor0: TOP,
    late: 16,
    hangs: [HIGH_STAIRS.d0 + 2, HIGH_STAIRS.d0 + 12],
  },
  {
    name: "The gym",
    hint: "Jump the weights! Green running machines are slow ones!",
    d0: GYM.d0,
    d1: GYM.d1,
    doorX: -2.5,
    wall: 0x9ad0d8,
    skirting: 0x3b4252,
    floor: [0x6a7387, 0x5f687b],
    tiles: "tiles",
    curtain: [0xe07722, 0xe98a3c],
    floor0: LOFT,
    late: 17,
    // Not over the running machines, which have screens there, nor on the wall
    // that is for climbing.
    hangs: [GYM.d0 + 9, GYM.d0 + 27, GYM.d0 + 35.5, GYM.d0 + 52],
  },
  {
    name: "Teatime!",
    hint: "So foggy! Don't bump into the mugs of tea and coffee!",
    d0: TEA_ROOM.d0,
    d1: TEA_ROOM.d1,
    doorX: 3,
    wall: 0xd9b48c,
    skirting: 0x5c3a22,
    floor: [0xdcc09a, 0xd6b991],
    tiles: "boards",
    curtain: [0x7a3b2a, 0x8a4835],
    floor0: LOFT,
    late: 18,
    foggy: true,
    hangs: [TEA_ROOM.d0 + 3.6, TEA_ROOM.d0 + 17.5, TEA_ROOM.d0 + 25],
  },
  {
    name: "The nursery",
    hint: "Don't slip on the spilt milk! And baby loves kitties!",
    d0: NURSERY.d0,
    d1: NURSERY.d1,
    doorX: -3,
    wall: 0xf3cfd6,
    skirting: C.white,
    floor: [0x8fb0d6, 0x87a8cf],
    tiles: "boards",
    curtain: [0xf4c74a, 0xf7d98a],
    floor0: LOFT,
    late: 19,
    // Clear of the cot, and not behind the drawers.
    hangs: [NURSERY.d0 + 5, NURSERY.d0 + 13.4, NURSERY.d0 + 27],
  },
  {
    name: "The very last stairs",
    hint: "All the way up to the fifth floor!",
    d0: LAST_STAIRS.d0,
    d1: LAST_STAIRS.d1,
    doorX: 0,
    wall: 0xcdb6e6,
    skirting: C.white,
    floor: [0xb58a5c, 0xaa7f52],
    tiles: "boards",
    curtain: [0x7d56b5, 0x9470c9],
    floor0: LOFT,
    late: 20,
    hangs: [LAST_STAIRS.d0 + 2, LAST_STAIRS.d0 + 12],
  },
  {
    name: "The library",
    hint: "Don't step in the ink! Ride on the magic books!",
    d0: LIBRARY.d0,
    d1: LIBRARY.d1,
    doorX: 2.5,
    wall: 0x5f8a78,
    skirting: 0x4d2c18,
    floor: [0x9a6840, 0x8f5f39],
    tiles: "boards",
    curtain: [0x8c2f39, 0xa03c47],
    floor0: EAVES,
    late: 21,
    hangs: [LIBRARY.d0 + 6.6, LIBRARY.d0 + 28.4],
  },
  {
    name: "The log room",
    hint: "Logs for the fire! Jump the ones that roll!",
    d0: LOG_ROOM.d0,
    d1: LOG_ROOM.d1,
    doorX: -3,
    wall: 0xd9b382,
    skirting: 0x5c3a22,
    floor: [0x8a8f98, 0x7e838d],
    tiles: "tiles",
    curtain: [0xb5482f, 0xc65a3e],
    floor0: EAVES,
    late: 22,
    // Not over the fire, nor behind the firewood.
    hangs: [LOG_ROOM.d0 + 6, LOG_ROOM.d0 + 13, LOG_ROOM.d0 + 44],
  },
  {
    name: "The music room",
    hint: "Tick, tock! Jump over the metronome's arm!",
    d0: MUSIC_ROOM.d0,
    d1: MUSIC_ROOM.d1,
    doorX: 0,
    wall: 0x8aa4e0,
    skirting: C.white,
    floor: [0xd9b27c, 0xd0a870],
    tiles: "boards",
    curtain: [0xf2b52c, 0xf5c860],
    floor0: EAVES,
    late: 23,
    hangs: [MUSIC_ROOM.d0 + 9, MUSIC_ROOM.d0 + 31.5],
  },
  {
    name: "The cat corner",
    hint: "There it is! Dinner!",
    d0: CAT_CORNER.d0,
    d1: CAT_CORNER.d1,
    doorX: 0,
    wall: 0xa6cf92,
    skirting: C.white,
    floor: [0xb9824c, 0xab7541],
    tiles: "boards",
    curtain: [0xd98a2b, 0xe59a3c],
    floor0: EAVES,
  },
];

export const START_D = 1;
export const FEEDER_D = CAT_CORNER.d0 + 7;
/** As far as the cat can go: just short of the end wall. */
const LAST_D = CAT_CORNER.d1 - 0.6;
const FIRST_D = -1.5;

/** One place in this many has a real picture in it, so that they turn up all
 *  through the house and not all at once. */
const PICTURE_EVERY = 3;
const FLIGHTS = [STAIRS, MORE_STAIRS, HIGH_STAIRS, LAST_STAIRS];

/** Fishy treats: x, d, and how high the floor under them is. A row of them is
 *  also the hint for which way to go. */
export const TREATS: ReadonlyArray<readonly [number, number, number]> = [
  // Bedroom: one over the snake, two on the bed, one on the way out.
  [0, 5.5, 1.1],
  [-1.5, 11, 1.5],
  [-4.5, 12.4, 1.5],
  [-3, 16, 0],
  // Living room: the sofa, and the top of its back.
  [3.5, 24.5, 1.1],
  [-3, 28.8, 1],
  [0.5, 30.2, 2.1],
  [4.4, 35, 1],
  // Kitchen: every hop, and a secret up on the worktop.
  [2.2, 48.9, 1.3],
  [-2.2, 48.9, 1.3],
  [-6, 50.8, 2.6],
  [0, 55.4, 1.5],
  // Bathroom.
  [-4.5, 64.5, 0],
  [0, 70.7, 1.15],
  [3.5, 78, 0],
  // Playroom.
  [-4, 86, 0],
  [4, 89, 0],
  [-1.5, 95.6, 2.5],
  [4.5, 97.6, 3.7],
  [-4, 102.8, 0],
  // The stairs.
  [-3, 110, 2.25],
  [3, 114.5, 4.5],
  // The attic: up the first tree, over the gate, and along the beams.
  [-2.2, 123, UPSTAIRS + 3],
  [-4.6, 127, UPSTAIRS + 4.5],
  [2.5, 132.6, UPSTAIRS + ATTIC.beams],
  [-2.5, 139.2, UPSTAIRS + ATTIC.beams],
  // The TV room: the back of the sofa, the popcorn, and under the telly.
  [2, 151, UPSTAIRS + 1.7],
  [-5.4, 159.5, UPSTAIRS + 0.9],
  [-0.6, 166, UPSTAIRS],
  // The candle room: two under the sprinklers, and one by the candles.
  [-1.75, 178.9, UPSTAIRS],
  [5.25, 183.6, UPSTAIRS],
  [-4.4, 185.95, UPSTAIRS],
  // The quiet room: on a rug, and for the very brave, on the bed itself.
  [4.4, QUIET_ROOM.d0 + 9.9, TOP],
  [-1.9, BIG_BED.d, TOP + BIG_BED.top],
  [6, QUIET_ROOM.d0 + 15.6, TOP + 1.8],
  // The laundry room: down in a basket, and in the far corner.
  [5, LAUNDRY.d0 + 11, TOP + BASKET.clothes],
  [-5.4, LAUNDRY.d0 + 23.8, TOP],
  // The lava room: the corner of the table, and the far side.
  [-3, LAVA_ROOM.d0 + 5, TOP + LAVA_ROOM.table.top],
  [-4.5, LAVA_ROOM.d0 + 26.4, TOP],
  // The storage room: between two sacks, along the top of the shelves, and
  // on the stacks beyond them.
  [-3, STORE_ROOM.d0 + 8.25, TOP],
  [4.8, STORE_ROOM.d0 + 15.1, TOP + STORE_ROOM.shelves.top],
  [STORE_ROOM.cases.x, STORE_ROOM.cases.d, TOP + 5.6],
  [STORE_ROOM.trunks.x, STORE_ROOM.trunks.d, TOP + 4.6],
  // The highest stairs, and the gym: between the weights, at the end of a
  // running machine, where it is dry, among the towels, along the top of the wall,
  // and where the balls are.
  [-3, HIGH_STAIRS.first + 5.25, TOP + 3],
  [3, GYM.d0 + 5.4, LOFT],
  [4.6, GYM.d0 + 21.6, LOFT + BELTS.top],
  [5.9, GYM.d0 + 25.6, LOFT],
  [5.8, GYM.d0 + 33.9, LOFT],
  [5.4, GYM.d0 + 42.1, LOFT + CRAG.top],
  [-4.8, GYM.d0 + 52, LOFT],
  // The tea room: both of them on the way through, which is worth knowing.
  [-0.6, TEA_ROOM.d0 + 21.6, LOFT],
  [2, TEA_ROOM.d0 + 25, LOFT],
  // The nursery: on the dry side of the milk, and up on the drawers.
  [-4, NURSERY.d0 + 8, LOFT],
  [1.2, NURSERY.drawers.d0 + 0.9, LOFT + NURSERY.drawers.top],
  // The fifth floor.
  [2, LIBRARY.d0 + 4.6, EAVES],
  [5.4, LIBRARY.d0 + 35.6, EAVES],
  [4.4, LOG_ROOM.d0 + 18.48, EAVES + 1.88],
  [HOLLOW.x, HOLLOW.d, EAVES],
  [5, LOG_ROOM.d0 + 39.2, EAVES + COALS.top],
  [-3, (AMPS.d0 + AMPS.d1) / 2, EAVES + AMPS.top],
  [-5, MUSIC_ROOM.d0 + 41.5, EAVES],
];

/** How dry the cat has to be to be standing in it. */
export const POOLS: ReadonlyArray<Pool> = [
  {d0: 44.6, d1: 58, level: 0.08, edge: 43.55, bottom: -2.3},
  {d0: 66.6, d1: 75.4, level: 0.8, edge: 65, bottom: -1.7},
];

/** At the far end of the left-hand worktop, past the hob. */
export const CAKE_AT = {x: -6.05, y: 2.6, d: 57} as const;

/** The bucket by the sofa in the TV room. */
export const POPCORN_AT = {x: 5.7, y: UPSTAIRS, d: 155.3} as const;

/** Just inside the toy room door, where the dog sends you back to. */
export const TOY_ROOM = {x: 2.5, d: 81.6} as const;

/** Each mouse, and the stretch of floor it lives on. */
export const MICE: ReadonlyArray<{
  x: number;
  d0: number;
  d1: number;
  y: number;
}> = [
  {x: -3, d0: 13.7, d1: 17.7, y: 0},
  {x: -4, d0: 18.6, d1: 27.6, y: 0},
  {x: 1, d0: 31, d1: 39.6, y: 0},
  {x: 3, d0: 58.5, d1: 61.6, y: 0},
  {x: -3, d0: 62.5, d1: 65.7, y: 0},
  {x: 3.5, d0: 80.6, d1: 93.6, y: 0},
  {x: -4, d0: 87, d1: 94, y: 0},
  {x: 0, d0: 154.6, d1: 165.5, y: UPSTAIRS},
  {x: -4, d0: STORE_ROOM.d0 + 11.2, d1: STORE_ROOM.d0 + 13.6, y: TOP},
  {x: 3, d0: GYM.d0 + 44.4, d1: GYM.d1 - 0.6, y: LOFT},
  {x: 3, d0: CAT_CORNER.d0 + 0.5, d1: FEEDER_D - 1, y: EAVES},
  {x: 3.4, d0: LIBRARY.d0 + 25, d1: LIBRARY.d0 + 36.4, y: EAVES},
  {x: 4.6, d0: MUSIC_ROOM.d0 + 5, d1: MUSIC_ROOM.d0 + 15, y: EAVES},
];

const POOL_SIDE = 0x4f9dbb;

/** A colour as it looks through a couple of units of water. */
function underwater(colour: number): number {
  return new THREE.Color(colour)
    .lerp(new THREE.Color(C.water), 0.38)
    .multiplyScalar(0.86)
    .getHex();
}

/** A stretch of floor, cut wherever a pool begins or ends in it, and with none
 *  at all where the lava is. */
function levels(
  from: number,
  to: number,
): Array<{a: number; b: number; y: number; wet: boolean}> {
  const cuts = [from, to];
  for (const {d0, d1} of [...POOLS, LAVA]) {
    cuts.push(...[d0, d1].filter(d => d > from && d < to));
  }
  cuts.sort((p, q) => p - q);
  return cuts
    .slice(1)
    .map((b, i) => {
      const a = cuts[i];
      const pool = POOLS.find(p => (a + b) / 2 > p.d0 && (a + b) / 2 < p.d1);
      return {a, b, y: pool ? pool.bottom : 0, wet: !!pool};
    })
    .filter(({a, b}) => (a + b) / 2 < LAVA.d0 || (a + b) / 2 > LAVA.d1);
}

/** Where a window or one of the family's pictures went: its middle and its size. */
export interface Hung {
  side: number;
  y: number;
  d: number;
  w: number;
  h: number;
}

interface DoorWall {
  d: number;
  /** The doorway: its middle, and the height of its step. */
  x: number;
  base: number;
  material: THREE.MeshStandardMaterial;
  mesh: THREE.Mesh;
  shown: number;
}

/** Titles have to go when the books behind them do. */
const letters = (): NearFade<THREE.MeshStandardMaterial> =>
  fadeInFront(
    new THREE.MeshStandardMaterial({roughness: 0.7, depthWrite: false}),
    {band: 1.2, cutoff: 0.05, cacheKey: "cat-lettering"},
  );

/**
 * The house: two dozen rooms one behind the other, open at the top like a doll's
 * house, with the furniture that makes the course.
 */
export class House {
  readonly group = new THREE.Group();
  readonly solids: Array<Solid> = [];
  /** The family's pictures, by what is in them. */
  readonly hung = new Map<string, Hung>();
  /** The glass of every window down the sides. */
  readonly panes: Array<Hung> = [];

  private readonly fade: NearFade<THREE.MeshStandardMaterial>;
  private readonly lettering = letters();
  private readonly letterings = [this.lettering];
  private readonly doorWalls: Array<DoorWall> = [];
  /** The climbing wall, on its own so that it can get out of the way. */
  private cliff: THREE.Mesh | null = null;
  /** Other things as tall, that do the same. The bookcase is the first. */
  private readonly asides: Array<{mesh: THREE.Mesh; d0: number; d1: number}> =
    [];
  /** For furniture that is not in the way. Whatever can be seen through has to
   *  be drawn back to front, every pixel of it, even what ends up hidden. */
  private readonly solid = surface();
  /** What belongs to each room, and the part of it that is furniture. */
  private readonly built: Array<THREE.Group> = [];
  private readonly furniture: Array<THREE.Mesh> = [];
  private readonly windows: Array<{side: number; d: number}> = [];
  private readonly wet = {value: 0};
  private readonly molten = new THREE.Group();

  constructor() {
    this.fade = fadeInFront(
      new THREE.MeshStandardMaterial({vertexColors: true}),
      {
        band: 1.2,
        cutoff: 0.05,
        cacheKey: "cat-furniture",
        spareBelow: CAMERA.underfoot,
      },
    );
    // After the fade, which would otherwise be written over.
    texture(this.fade.material);
    learn(this.fade.material);
    this.shell();
    const rooms = [
      this.bedroom,
      this.livingRoom,
      this.kitchen,
      this.bathroom,
      this.playroom,
      this.stairs,
      this.attic,
      this.tvRoom,
      this.candleRoom,
      this.moreStairs,
      this.quietRoom,
      this.laundry,
      this.lavaRoom,
      this.storeRoom,
      this.maze,
      this.highStairs,
      this.gym,
      this.teaRoom,
      this.nursery,
      this.lastStairs,
      this.library,
      this.logRoom,
      this.musicRoom,
      this.catCorner,
    ];
    rooms.forEach((furnish, i) => {
      this.lift = ROOMS[i].floor0 ?? 0;
      const kit = new Kit(this.lift);
      furnish.call(this, kit);
      const mesh = kit.mesh(this.solid);
      this.furniture.push(mesh);
      this.built[i].add(mesh);
    });
    this.lift = 0;
    for (const pool of POOLS) {
      this.water(pool);
    }
    this.lava();
    for (const [from, to, floor] of [
      [ROOMS[0].d0, STAIRS.first, 0],
      [ATTIC.d0, MORE_STAIRS.first, UPSTAIRS],
      [QUIET_ROOM.d0, HIGH_STAIRS.first, TOP],
      [GYM.d0, LAST_STAIRS.first, LOFT],
      [LIBRARY.d0, ROOMS[ROOMS.length - 1].d1, EAVES],
    ]) {
      this.group.add(
        groundLight(
          this.solids.filter(s => !s.faint),
          this.windows,
          [...POOLS, LAVA],
          from,
          to,
          floor,
        ),
      );
    }
  }

  /** The floor of the room being furnished: `block` stands things on it, as
   *  the kit does. */
  private lift = 0;

  /** For anything else that the cat can go behind. */
  get dissolves(): THREE.Material {
    return this.fade.material;
  }

  /** Puts a block in the way, and draws nothing. */
  private block(
    x: number,
    d: number,
    w: number,
    depth: number,
    top: number,
    under = 0,
  ): void {
    const y = this.lift;
    this.solids.push(solid(x, d, w, depth, y + under, y + top));
  }

  // ---- floors and walls ---------------------------------------------------

  private shell(): void {
    // Each room by itself, so that the ones out of the shot can be left out.
    const material = surface();
    const half = HOUSE.half;
    ROOMS.forEach((room, i) => {
      const floor = new Kit();
      const sides = new Kit();
      const base = room.floor0 ?? 0;
      this.lift = floor.lift = sides.lift = base;
      // The walls of the staircase have to reach the top of the room it goes
      // up to.
      const climbs = FLIGHTS.find(f => f.d0 === room.d0);
      const H = HOUSE.wallHeight + (climbs ? climbs.count * climbs.rise : 0);
      const long = room.d1 - room.d0;
      const mid = (room.d0 + room.d1) / 2;
      floor.of(room.tiles === "boards" ? "wood" : "tile");
      if (room.tiles === "boards") {
        // Boards run the way you are going, in two lengths, so the floor
        // slides past and says how fast.
        for (let b = 0; b < 14; b++) {
          const cut = room.d0 + long * (b % 2 ? 0.38 : 0.62);
          for (const [a, z, tone] of [
            [room.d0, cut, b % 2],
            [cut, room.d1, b % 3 ? 1 - (b % 2) : b % 2],
          ]) {
            this.strip(
              floor,
              room,
              -half + b + 0.5,
              (a + z) / 2,
              -0.2,
              0.97,
              z - a - 0.03,
              0.2,
              room.floor[tone],
            );
          }
        }
        floor.box(0, mid, -0.3, half * 2, long, 0.28, C.woodDark, 0);
      } else {
        const size = 2;
        for (let d = 0; d < long / size; d++) {
          const from = room.d0 + d * size;
          for (const {a, b, y, wet} of levels(
            from,
            // The last row is cut to fit, or it would come up through the
            // floor of the next room.
            Math.min(from + size, room.d1),
          )) {
            floor.of("tile");
            for (let x = 0; x < (half * 2) / size; x++) {
              const tone = room.floor[(x + d) % 2];
              floor.box(
                -half + (x + 0.5) * size,
                (a + b) / 2,
                y - 0.2,
                // A gap for the grout, and an edge that catches the light.
                size - 0.05,
                b - a - 0.05,
                0.2,
                wet ? underwater(tone) : tone,
                0.025,
              );
            }
            const grout = wet ? underwater(0xb9b2a4) : 0xb9b2a4;
            floor
              .of("plaster")
              .box(0, (a + b) / 2, y - 0.3, half * 2, b - a, 0.285, grout, 0);
          }
        }
      }

      const t = HOUSE.wallThick;
      for (const side of [-1, 1]) {
        sides.of("plaster");
        const out = side * (half + t / 2);
        this.strip(sides, room, out, mid, 0, t, long, H, room.wall);
        sides.of("paint");
        // Proud of the wall, or the two faces would flicker.
        const foot = side * (half - 0.05);
        this.strip(sides, room, foot, mid, 0, 0.1, long, 0.45, room.skirting);
      }
      const before = ROOMS.slice(0, i).filter(r => r.late === undefined);
      this.decorate(
        sides,
        room,
        room.late ?? before.length,
        room.late === undefined,
      );

      if (i < ROOMS.length - 1) {
        this.doorWall(room, ROOMS[i + 1]);
      } else {
        this.endWall(sides, room);
      }
      const built = new THREE.Group();
      built.add(floor.mesh(material, false), sides.mesh(material, false));
      this.built.push(built);
      this.group.add(built);
    });

    this.lift = 0;
  }

  /** A plain box that goes a long way down the room. */
  private strip(
    k: Kit,
    room: Room,
    x: number,
    d: number,
    y: number,
    w: number,
    long: number,
    h: number,
    colour: number,
  ): void {
    // And a very long one, near to, can come out in front of what is on it.
    const cuts = Math.ceil(long / (room.foggy ? 1.5 : 6));
    const geo = new THREE.BoxGeometry(w, h, long, 1, 1, cuts);
    geo.translate(x, k.lift + y + h / 2, -d);
    k.add(geo, colour, true);
  }

  private endWall(sides: Kit, end: Room): void {
    const {half} = HOUSE;
    sides
      .of("plaster")
      .box(
        0,
        end.d1 + 0.2,
        0,
        half * 2 + 0.8,
        0.4,
        HOUSE.wallHeight,
        end.wall,
        0,
      );
    sides
      .of("paint")
      .box(0, end.d1 - 0.05, 0, half * 2, 0.1, 0.45, end.skirting, 0);
    // The window over the feeder, and the sun going down in it.
    // To one side, to leave room for a picture on the other.
    this.window(sides, -2.7, end.d1 - 0.05, true);
    this.group.add(this.byFeeder(sides, end.d1, end.floor0 ?? 0));
  }

  /** Places for a picture filled so far. */
  private places = 0;

  /** Windows and pictures down the side walls. */
  private decorate(kit: Kit, room: Room, index: number, family: boolean): void {
    const long = room.d1 - room.d0;
    const count = Math.floor(long / 7);
    const hangs =
      room.hangs ??
      Array.from(
        {length: count},
        (_, i) => room.d0 + ((i + 0.5) * long) / count,
      );
    const climbs = FLIGHTS.some(f => f.d0 === room.d0);
    for (const [i, d] of hangs.entries()) {
      for (const side of [-1, 1]) {
        if (side > 0 && Math.abs(d - BOOKCASE_D) < 2) {
          // Anything hung here would stick out from behind the books.
          continue;
        }
        const x = side * (HOUSE.half - 0.05);
        const pane = room.night ? 0x27336f : 0x9fd6f5;
        if (climbs) {
          // They go up the wall as the steps do.
          kit.lift = House.stepTop(d);
        }
        if ((i + index + (side > 0 ? 1 : 0)) % 2 === 0) {
          if (!climbs && !room.night) {
            this.windows.push({side, d});
          }
          this.panes.push({side, y: kit.lift + 4.05, d, w: 2.6, h: 2.3});
          kit.box(x, d, 2.7, 0.14, 3, 2.7, C.white, 0.04);
          kit.of("gloss");
          kit.box(x - side * 0.05, d, 2.9, 0.14, 2.6, 2.3, pane, 0);
          kit.of("paint");
          if (room.night) {
            kit.ball(x - side * 0.1, d + 0.55, 4.5, 0.05, 0.32, 0.32, 0xfff3c4);
          }
          // A sill, and a pair of curtains pushed back.
          kit.box(x - side * 0.14, d, 2.58, 0.42, 3.3, 0.14, C.white, 0.04);
          kit.box(x - side * 0.22, d, 5.62, 0.1, 4.6, 0.1, C.gold, 0.04);
          kit.of("cloth");
          for (const end of [-1, 1]) {
            for (let f = 0; f < 4; f++) {
              const at = d + end * (1.55 + f * 0.17);
              kit.cylinder(
                x - side * 0.22,
                at,
                1.9,
                0.11,
                3.75,
                f % 2 ? room.curtain[0] : room.curtain[1],
              );
            }
          }
          kit.of("paint");
          kit.box(x - side * 0.1, d, 2.9, 0.14, 0.12, 2.3, C.white, 0);
          kit.box(x - side * 0.1, d, 4, 0.14, 2.6, 0.12, C.white, 0);
        } else {
          const mine = family && PICTURES[this.places++ / PICTURE_EVERY];
          if (mine) {
            // As big as fits the space a window would have had.
            const h = Math.min(2.5, 2.7 / mine.shape);
            const w = h * mine.shape;
            // High enough to clear the television and the worktops.
            const y = 4.5;
            kit.box(
              x,
              d,
              y - h / 2 - 0.16,
              0.16,
              w + 0.32,
              h + 0.32,
              C.gold,
              0.04,
            );
            kit.box(
              x - side * 0.03,
              d,
              y - h / 2 - 0.06,
              0.16,
              w + 0.12,
              h + 0.12,
              C.woodDark,
              0.02,
            );
            const picture = hang(
              mine.src,
              x - side * 0.125,
              kit.lift + y,
              d,
              w,
              h,
            );
            picture.rotation.y = (-side * Math.PI) / 2;
            this.hung.set(mine.src, {side, y: kit.lift + y, d, w, h});
            this.group.add(picture);
            continue;
          }
          const art = [C.teal, C.red, C.purple, C.green, C.orange, C.blue];
          kit.box(x, d, 3, 0.14, 1.9, 1.7, C.woodDark, 0.03);
          kit.box(x - side * 0.05, d, 3.15, 0.14, 1.6, 1.4, C.cream, 0);
          // A fish, in all the others. It is a cat's house.
          const colour = art[(i + index * 2) % art.length];
          kit.ball(x - side * 0.11, d, 3.85, 0.05, 0.32, 0.5, colour);
          kit.ball(x - side * 0.11, d - 0.52, 3.85, 0.05, 0.28, 0.16, colour);
        }
      }
    }
  }

  private window(kit: Kit, x: number, d: number, sunset: boolean): void {
    kit.box(x, d, 3.1, 5.4, 0.16, 3.5, C.white, 0.05);
    kit.box(x, d - 0.06, 3.3, 5, 0.16, 3.1, sunset ? 0xffc27a : 0xa8dcf7, 0);
    kit.box(x, d - 0.1, 3.3, 5, 0.16, 1, 0xf58f6c, 0);
    kit.ball(x + 1.1, d - 0.16, 4.4, 0.55, 0.55, 0.06, 0xfff0a8);
    kit.box(x, d - 0.2, 3.3, 0.14, 0.16, 3.1, C.white, 0);
    kit.box(x, d - 0.2, 4.9, 5, 0.16, 0.14, C.white, 0);
  }

  /** The one on the end wall, beside the feeder. */
  private byFeeder(kit: Kit, wall: number, base: number): THREE.Mesh {
    const {src, shape, x} = BY_FEEDER;
    const height = 3.5;
    const width = height * shape;
    const y = 1.1 + height / 2;
    const frame = (around: number, d: number, colour: number, r: number) =>
      kit.box(
        x,
        d,
        y - (height + around) / 2,
        width + around,
        0.2,
        height + around,
        colour,
        r,
      );
    kit.of("metal");
    frame(0.4, wall, C.gold, 0.05);
    kit.of("paint");
    frame(0.14, wall - 0.04, C.woodDark, 0.02);
    return hang(src, x, base + y, wall - 0.15, width, height);
  }

  /**
   * The wall between two rooms, with a doorway in it.
   *
   * One mesh each with a material of its own, because the whole wall has to
   * go once the cat is through: the camera is still on the far side of it,
   * and a hole just big enough to see the cat would hide the room ahead.
   */
  private doorWall(room: Room, next: Room): void {
    const base = next.floor0 ?? 0;
    this.lift = base;
    const kit = new Kit(base);
    const {half, wallHeight: H, wallThick: t} = HOUSE;
    const w = HOUSE.doorWidth;
    const h = HOUSE.doorHeight;
    const d = room.d1;
    const left = room.doorX - w / 2;
    const right = room.doorX + w / 2;
    // One piece with a notch cut in it. Three pieces side by side showed a
    // hairline at each join, all the way up the wall.
    const shape = new THREE.Shape(
      [
        [-half, 0],
        [left, 0],
        [left, h],
        [right, h],
        [right, 0],
        [half, 0],
        [half, H],
        [-half, H],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
    const slab = new THREE.ExtrudeGeometry(shape, {
      depth: t,
      bevelEnabled: false,
    });
    slab.translate(0, base, -d - t / 2);
    kit.of("plaster").add(slab, room.wall);
    kit.of("paint");
    for (const [a, b] of [
      [-half, left],
      [right, half],
    ]) {
      const x = (a + b) / 2;
      kit.box(x, d - t / 2, 0, b - a, 0.1, 0.45, room.skirting, 0);
      // As far as the frame, which sticks out into the doorway.
      this.block(x - Math.sign(x - room.doorX) * 0.08, d, b - a + 0.16, t, 40);
    }
    this.block(room.doorX, d, w, t, 40, h);
    // The frame, in the colour of the room you are going to.
    for (const x of [left, right]) {
      kit.box(x, d, 0, 0.3, t + 0.2, h + 0.15, C.white, 0.04);
    }
    kit.box(room.doorX, d, h, w + 0.3, t + 0.2, 0.3, C.white, 0.04);
    kit.box(room.doorX, d - 0.32, h + 0.45, 1.5, 0.1, 0.6, next.wall, 0.05);
    kit.ball(room.doorX, d - 0.4, h + 0.7, 0.16, 0.13, 0.04, C.ink);
    for (const [px, py] of [
      [-0.2, 0.86],
      [-0.07, 0.94],
      [0.07, 0.94],
      [0.2, 0.86],
    ]) {
      kit.ball(room.doorX + px, d - 0.4, h + py, 0.05, 0.065, 0.04, C.ink);
    }

    const material = surface();
    material.transparent = true;
    const mesh = kit.mesh(material, false);
    this.group.add(mesh);
    this.doorWalls.push({
      d,
      x: room.doorX,
      base,
      material,
      mesh,
      shown: 1,
    });
  }

  private water(pool: Pool): void {
    const long = pool.d1 - pool.d0;
    // The four sides of the hole, from the floor down.
    const sides = new Kit().of("tile");
    const mid = (pool.d0 + pool.d1) / 2;
    const {bottom} = pool;
    for (const side of [-1, 1]) {
      const x = side * (HOUSE.half + 0.1);
      sides.box(x, mid, bottom, 0.2, long, -bottom, POOL_SIDE, 0);
    }
    for (const d of [pool.d0 - 0.1, pool.d1 + 0.1]) {
      sides.box(
        0,
        d,
        bottom,
        HOUSE.half * 2,
        0.2,
        -bottom - 0.01,
        POOL_SIDE,
        0,
      );
    }
    this.group.add(sides.mesh(surface(), false));

    const geo = new THREE.PlaneGeometry(HOUSE.half * 2, long);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMaterial(this.wet));
    mesh.position.set(0, pool.level, -(pool.d0 + pool.d1) / 2);
    mesh.receiveShadow = true;
    // Over the floor's painted shadows, which are see-through as well.
    mesh.renderOrder = 2;
    this.group.add(mesh);
  }

  private lava(): void {
    const {d0, d1} = LAVA;
    const {half} = HOUSE;
    const mid = (d0 + d1) / 2;
    // Enough corners for the smallest of the waves.
    const geo = new THREE.PlaneGeometry(half * 2, d1 - d0, 32, 50);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, lavaMaterial(this.wet));
    // The whole group goes up and down with it.
    mesh.position.set(0, 0, -mid);
    mesh.frustumCulled = false;
    this.molten.add(mesh);

    // The light of it on the bottom of each wall, fading out as it goes up.
    const glow: Array<THREE.BufferGeometry> = [];
    for (const side of [-1, 1]) {
      const strip = new THREE.PlaneGeometry(d1 - d0, 3);
      strip.rotateY((-side * Math.PI) / 2);
      strip.translate(side * (half - 0.11), 1.5, -mid);
      const at = strip.attributes.position;
      const shade = Array.from({length: at.count}, (_, i) =>
        at.getY(i) > 1.5 ? [1, 0.45, 0.1, 0] : [1, 0.35, 0.05, 0.55],
      );
      strip.setAttribute(
        "color",
        new THREE.Float32BufferAttribute(shade.flat(), 4),
      );
      glow.push(strip);
    }
    this.molten.add(
      new THREE.Mesh(
        mergeGeometries(glow),
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    this.group.add(this.molten);
  }

  /** A block that hurts to stand on. */
  private sore(x: number, d: number, w: number, depth: number, top: number) {
    this.block(x, d, w, depth, top);
    this.solids[this.solids.length - 1].hurts = true;
  }

  // ---- the rooms ----------------------------------------------------------

  private bedroom(k: Kit): void {
    // The cat's own bed, which is where every run starts.
    k.of("cloth").cylinder(0, START_D, 0, 1.25, 0.12, C.purple);
    const rim = new THREE.TorusGeometry(1.2, 0.26, 20, 56);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, 0.18, -START_D);
    k.add(rim, 0xb594e0);
    // Low enough to step over.
    for (const side of [-1, 1]) {
      this.block(side * 1.2, START_D, 0.45, 2.1, 0.33);
      this.block(0, START_D + side * 1.2, 2.1, 0.45, 0.33);
    }

    // A stripy draught snake, wall to wall: the first jump, and there is no
    // way round it.
    const stripes = [C.green, C.yellow];
    for (let i = 0; i < 14; i++) {
      k.box(-6.5 + i, 5.5, 0, 1.02, 0.76, 0.72, stripes[i % 2], 0.3);
    }
    k.ball(-6.2, 5.5, 0.55, 0.75, 0.5, 0.55, C.green);
    k.of("gloss").ball(-6, 5.05, 0.85, 0.12, 0.14, 0.1, C.ink);
    k.ball(-5.6, 5.05, 0.85, 0.12, 0.14, 0.1, C.ink);
    this.block(0, 5.5, 14, 0.7, 0.68);
    this.block(-6.1, 5.4, 1.4, 1, 1);

    // The bed, right across the room, head against the left-hand wall.
    k.box(-1.9, 11.5, 0.25, 10, 4, 0.5, C.wood);
    k.of("cloth").box(-1.8, 11.5, 0.6, 9.8, 3.8, 0.6, C.white, 0.2);
    k.box(-0.4, 11.5, 0.72, 7.1, 4.1, 0.78, C.blue, 0.22);
    k.box(-3.4, 11.5, 0.78, 0.9, 4.14, 0.76, 0xcfe3fa, 0.22);
    k.box(-5.6, 10.5, 1.15, 1.5, 1.6, 0.45, C.white, 0.2);
    k.box(-5.6, 12.5, 1.15, 1.5, 1.6, 0.45, C.white, 0.2);
    k.box(-6.8, 11.5, 0, 0.3, 4.2, 2.7, C.woodDark);
    for (let i = 0; i < 6; i++) {
      k.ball(-2.2 + i * 1.05, 9.47, 1.1, 0.16, 0.16, 0.04, C.yellow);
    }
    this.block(-1.9, 11.5, 10.2, 4.1, 1.5);
    this.solids[this.solids.length - 1].springs = true;
    this.block(-5.6, 11.5, 1.6, 3.6, 1.6, 1.5);
    this.block(-6.8, 11.5, 0.4, 4.2, 2.7);

    // The wardrobe takes up what is left, so it is the bed or nothing.
    k.box(5.1, 11.5, 0, 3.7, 4, 6, C.woodLight);
    k.box(4.2, 9.5, 0.3, 1.6, 0.1, 5.3, C.wood, 0.03);
    k.box(6, 9.5, 0.3, 1.6, 0.1, 5.3, C.wood, 0.03);
    k.ball(4.8, 9.4, 2.8, 0.1, 0.1, 0.1, C.gold);
    k.ball(5.4, 9.4, 2.8, 0.1, 0.1, 0.1, C.gold);
    const {x: wx, d: wd, w: wide, depth} = WARDROBE;
    this.block(wx, wd, wide, depth, 40);

    k.of("cloth");
    // Slippers, and a little table with a lamp.
    for (const x of [1.3, 2.1]) {
      k.box(x, 15.6, 0, 0.6, 1.2, 0.18, C.red, 0.08);
      k.box(x, 15.9, 0.08, 0.62, 0.6, 0.26, C.pink, 0.12);
      this.block(x, 15.6, 0.62, 1.2, 0.3);
    }
    k.box(5.9, 16, 0, 1.6, 1.6, 1.4, C.wood);
    this.block(5.9, 16, 1.6, 1.6, 1.4);
    k.of("gloss").cylinder(5.9, 16, 1.4, 0.35, 0.7, C.teal, 0.15);
    k.of("cloth").cylinder(5.9, 16, 2, 0.7, 0.7, C.yellow, 0.42);
    this.block(5.9, 16, 1.2, 1.2, 2.7);
  }

  private livingRoom(k: Kit): void {
    k.of("cloth").box(0, 23.4, 0, 10, 6.4, 0.03, C.red, 0);
    k.box(0, 23.4, 0.01, 9.2, 5.6, 0.04, 0xf6b26b, 0);
    k.box(0, 23.4, 0.02, 8, 4.4, 0.05, C.red, 0);

    // The sofa, seat then back: two jumps, one on top of the other.
    k.box(-2.2, 28.9, 0.15, 9.6, 1.8, 0.55, C.teal, 0.15);
    for (let i = 0; i < 3; i++) {
      k.box(-5.2 + i * 3, 28.85, 0.6, 2.9, 1.75, 0.4, 0x56c7c2, 0.16);
    }
    k.box(-2.2, 30.2, 0.15, 9.6, 0.9, 1.95, C.teal, 0.2);
    k.box(-5.4, 29.55, 0.95, 1.1, 0.35, 0.85, C.yellow, 0.16);
    this.block(-2.2, 28.9, 9.6, 1.8, 1);
    this.solids[this.solids.length - 1].springs = true;
    this.block(-2.2, 30.2, 9.6, 0.9, 2.1);
    this.block(-5.4, 29.55, 1.1, 0.35, 1.8);

    k.of("paint");
    // A bookcase fills the rest of the wall.
    k.box(4.8, BOOKCASE_D, 0, 4.3, 2.4, 6, C.woodDark);
    for (let shelf = 0; shelf < 4; shelf++) {
      k.box(4.8, 28.18, 0.3 + shelf * 1.4, 3.9, 0.1, 1.2, 0x6f4526, 0);
    }
    this.group.add(books(k, 4.8, 28.12, this.lettering.material));
    this.block(4.8, BOOKCASE_D, 4.4, 2.6, 40);

    // Coffee table, plant, and a television nobody is watching.
    k.box(4.4, 35, 0.8, 3, 1.8, 0.2, C.wood);
    for (const [x, d] of [
      [3.1, 34.3],
      [5.7, 34.3],
      [3.1, 35.7],
      [5.7, 35.7],
    ]) {
      k.box(x, d, 0, 0.2, 0.2, 0.85, C.woodDark, 0.03);
    }
    this.block(4.4, 35, 3, 1.8, 1);
    this.plant(k, -6, 38.4);
    this.plant(k, 6, 19.6);
    k.of("gloss").box(-6.7, 24, 1.4, 0.3, 3.4, 2, C.ink);
    k.box(-6.55, 24, 1.55, 0.1, 3.1, 1.7, 0x6fc3e8, 0);
    k.box(-6.4, 24, 0, 1, 3.8, 1.2, C.woodLight);
    this.block(-6.4, 24, 1.1, 3.8, 1.2);
    this.block(-6.7, 24, 0.5, 3.4, 3.4);
  }

  private plant(k: Kit, x: number, d: number): void {
    k.of("gloss").cylinder(x, d, 0, 0.42, 0.8, C.orange, 0.56);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const leaf = new THREE.SphereGeometry(1, 10, 8);
      leaf.scale(0.22, 0.85, 0.08);
      leaf.translate(0, 0.7, 0);
      leaf.rotateX(0.65);
      leaf.rotateY(a);
      leaf.translate(x, 0.8, -d);
      k.add(leaf, i % 2 ? C.green : C.greenDark);
    }
    this.block(x, d, 1.3, 1.3, 2.1);
  }

  private kitchen(k: Kit): void {
    // Worktops down both sides, too high from the floor. From a stool they
    // are not, and there is a treat up there for whoever finds that out.
    const deep = POOLS[0].bottom;
    for (const side of [-1, 1]) {
      const x = side * 6.1;
      // The cupboards go all the way down.
      k.box(x, 52, deep, 1.7, 12, 0.02 - deep, 0xbfd8dc, 0);
      k.box(x, 52.5, 0, 1.7, 13, 2.35, C.white);
      k.box(x - side * 0.08, 52.5, 2.35, 1.9, 13.1, 0.25, C.wood);
      for (let i = 0; i < 6; i++) {
        const d = 47.1 + i * 2.15;
        k.box(x - side * 0.86, d, 0.3, 0.1, 1.9, 1.85, 0xa7d5cb, 0.04);
        k.ball(x - side * 0.95, d + 0.65, 1.9, 0.08, 0.08, 0.08, C.greyDark);
      }
      this.block(x - side * 0.05, 52.5, 1.85, 13.1, 2.6);
    }

    // The sink that did it, water still coming over the edge.
    k.box(6.1, 51, 2.5, 1.3, 2, 0.14, C.grey);
    k.of("gloss").box(6.1, 51, 2.62, 1.1, 1.8, 0.04, C.water, 0);
    k.cylinder(6.6, 51, 2.6, 0.09, 1, C.greyDark);
    k.box(6.3, 51, 3.5, 0.7, 0.18, 0.16, C.greyDark, 0.06);
    k.cylinder(6.05, 51, 2.6, 0.08, 0.9, 0x9fe0f7);
    k.box(5.06, 51, 0, 0.1, 1.3, 2.64, 0x86d6f2, 0.04);
    k.of("gloss");
    // A kettle and a cake on the other one.
    k.cylinder(-6.2, 48.4, 2.6, 0.45, 0.7, C.red, 0.32);
    k.ball(-6.2, 48.4, 3.35, 0.1, 0.1, 0.1, C.ink);
    this.block(-6.2, 48.4, 0.9, 0.9, 3.4);
    // The hob, still on. The only way past is over the top.
    k.box(-6.05, 53.6, 2.58, 1.75, 2, 0.06, C.ink, 0.02);
    for (const [x, d, r] of [
      [-6.45, 53.1, 0.33],
      [-5.6, 53.1, 0.27],
      [-6.45, 54.1, 0.27],
      [-5.6, 54.1, 0.33],
    ]) {
      for (const share of [1, 0.66, 0.3]) {
        const ring = new THREE.TorusGeometry(r * share, 0.026, 8, 36);
        ring.rotateX(Math.PI / 2);
        ring.translate(x, 2.645, -d);
        k.add(ring, share < 0.5 ? 0xffb03a : 0xff4a1c);
      }
    }
    this.sore(-6.05, 53.6, 1.85, 1.9, 2.66);
    this.block(6.45, 51, 0.7, 0.3, 3.65);

    k.of("gloss");
    // The fridge, by the door.
    k.box(-5.9, 43.4, 0, 2.1, 2.2, 5, 0xeaf1f5, 0.15);
    k.box(-5.9, 42.28, 3.2, 2, 0.1, 0.06, C.greyDark, 0);
    k.box(-5.2, 42.2, 1.8, 0.12, 0.16, 1.1, C.greyDark, 0.04);
    k.box(-5.2, 42.2, 3.5, 0.12, 0.16, 0.8, C.greyDark, 0.04);
    this.block(-5.9, 43.4, 2.1, 2.2, 40);

    // The hops. First an upside-down washing basket,
    k.box(0, 46.6, 0, 2.6, 1.8, 0.8, C.orange, 0.16);
    // propped on another one,
    k.box(0, 46.6, deep, 1.7, 1.2, -deep, C.orange, 0.12);
    k.box(0, 46.6, 0.12, 2.68, 1.88, 0.12, C.yellow, 0.05);
    this.block(0, 46.6, 2.5, 1.7, 0.8);
    // then a stool on whichever side you fancy,
    for (const x of [-2.2, 2.2]) {
      k.cylinder(x, 48.9, 1.05, 1, 0.25, C.red);
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        k.cylinder(
          x + a * 0.55,
          48.9 + b * 0.55,
          deep,
          0.1,
          1.1 - deep,
          C.woodLight,
        );
      }
      this.block(x, 48.9, 1.8, 1.8, 1.3);
    }
    // the tea tray, which floats about (movers.ts), and the kitchen table.
    k.box(0, 55.4, 1.3, 4.4, 2, 0.2, C.wood);
    k.box(0, 55.4, 1.46, 3.2, 1.3, 0.05, 0xe9f3fb, 0.02);
    for (const [x, d] of [
      [-1.9, 54.7],
      [1.9, 54.7],
      [-1.9, 56.1],
      [1.9, 56.1],
    ]) {
      k.box(x, d, deep, 0.22, 0.22, 1.35 - deep, C.woodDark, 0.03);
    }
    this.block(0, 55.4, 4.4, 2, 1.5);
    k.of("cloth");
    // Rolled-up towels where the water stops, which is why it stops.
    for (const d of [44.4, 58.2]) {
      for (let i = 0; i < 4; i++) {
        k.box(
          -5.25 + i * 3.5,
          d,
          0,
          3.45,
          0.4,
          0.24,
          i % 2 ? C.pink : 0xf9dbe1,
          0.12,
        );
      }
      this.block(0, d, 14, 0.36, 0.22);
    }
  }

  private bathroom(k: Kit): void {
    k.of("gloss");
    // The bath goes from wall to wall. It is a very big bath.
    for (const d of [66.2, 75.8]) {
      k.box(0, d, 0, 14, 0.8, 1.1, C.white, 0.18);
      this.block(0, d, 14, 0.8, 1.1);
    }
    for (const x of [-6.8, 6.8]) {
      k.box(x, 71, 0, 0.4, 10, 1.3, C.white, 0.1);
      k.box(x, 71, POOLS[1].bottom, 0.38, 8.8, 1.9, POOL_SIDE, 0);
      this.block(x, 71, 0.4, 10, 1.3);
    }
    k.cylinder(6.5, 71, 1.3, 0.12, 1.2, C.gold);
    k.box(6.1, 71, 2.4, 1, 0.24, 0.24, C.gold, 0.08);
    this.block(6.1, 71, 1, 0.3, 2.64, 1.3);
    // The big sponge in the middle: the one thing in the bath that keeps
    // still.
    k.of("wool").box(0, 70.7, 0.45, 3, 1.7, 0.7, C.yellow, 0.2);
    for (const [x, d] of [
      [-1, 70.3],
      [-0.2, 71.1],
      [0.6, 70.4],
      [1.1, 71],
      [-0.7, 70.9],
    ]) {
      k.cylinder(x, d, 1.13, 0.12, 0.03, 0xe0ae30);
    }
    this.block(0, 70.7, 3, 1.7, 1.15);
    k.of("gloss");
    // Bubbles along the edges.
    for (let i = 0; i < 26; i++) {
      const s = 0.18 + ((i * 37) % 10) * 0.03;
      const x = (i % 2 ? 1 : -1) * (5.3 + ((i * 53) % 10) * 0.12);
      k.ball(x, 67.4 + ((i * 29) % 75) / 10, 0.86, s, s, s, 0xf4fcff, 12);
    }

    k.of("wool").box(-2, 63.9, 0, 3.4, 1.7, 0.04, 0xf7a9b8, 0);
    k.box(2.5, 77.8, 0, 3.4, 1.7, 0.04, 0xf7a9b8, 0);
    // A hairbrush, left the wrong way up.
    k.of("wood").box(-1.7, 78, 0, 2.3, 1.1, 0.16, C.purple, 0.08);
    k.box(0.35, 78, 0.02, 2, 0.34, 0.13, C.purple, 0.06);
    k.of("gloss").box(-1.7, 78, 0.12, 2.1, 0.9, 0.06, C.pink, 0.03);
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 5; j++) {
        const [x, d] = [-2.62 + i * 0.167, 77.66 + j * 0.17];
        k.cylinder(x, d, 0.16, 0.016, 0.2, C.ink, 0.01);
        k.ball(x, d, 0.36, 0.022, 0.022, 0.022, C.white);
      }
    }
    this.sore(-1.7, 78, 2.3, 1.1, 0.3);
    this.block(0.35, 78, 2, 0.34, 0.15);
    // Sink on one side, laundry on the other.
    k.of("gloss").cylinder(6, 64, 0, 0.35, 1.5, C.white);
    k.box(6, 64, 1.4, 1.7, 1.5, 0.5, C.white, 0.2);
    this.block(6, 64, 1.7, 1.5, 1.9);
    k.cylinder(-5.9, 78.2, 0, 0.7, 1.4, C.woodLight, 0.85);
    k.of("cloth").ball(-5.9, 78.2, 1.4, 0.7, 0.35, 0.7, C.blue);
    this.block(-5.9, 78.2, 1.5, 1.5, 1.5);
  }

  private playroom(k: Kit): void {
    k.of("cloth");
    // A track of coloured mats, one under each ball of wool.
    [C.teal, C.yellow, C.purple].forEach((colour, i) => {
      k.box(0, 84.5 + i * 3, 0, 14, 1.5, 0.03, colour, 0);
    });

    k.of("paint");
    // Toy bricks as big as the cat: up, across, up, and over the top. Built as
    // a wall should be, with no two joins in a line.
    const p = BRICK.pitch;
    for (let row = 0; row < 4; row++) {
      let from = 0;
      for (let i = 0; from < 18; i++) {
        const long = row % 2 && i === 0 ? 2 : Math.min(4, 18 - from);
        const x = -7 + (from + long / 2) * p;
        const colour = BRICKS[(i * 2 + row * 3) % BRICKS.length];
        this.brick(k, x, 97.6, row * 0.9, long, 2, 0.9, colour, row === 3);
        from += long;
      }
    }
    this.block(0, 97.6, 14, 1.6, 3.7);
    const [ax, bx, sd] = [-7 + 3 * p, -7 + 7 * p, 95.6];
    this.brick(k, ax, sd, 0, 4, 3, 0.9, BRICKS[2], false);
    this.brick(k, ax, sd, 0.9, 4, 3, 0.3, BRICKS[1], true);
    this.block(ax, sd, 4 * p, 3 * p, 1.3);
    this.brick(k, bx, sd, 0, 4, 3, 0.9, BRICKS[3], false);
    this.brick(k, bx, sd, 0.9, 4, 3, 0.9, BRICKS[0], false);
    this.brick(k, bx, sd, 1.8, 4, 3, 0.6, BRICKS[4], true);
    this.block(bx, sd, 4 * p, 3 * p, 2.5);

    // And the ones nobody tidied up. There is nothing worse to tread on.
    for (const [x, d, w, depth] of [
      [-4.4, 92.8, 3, 1],
      [1.9, 94.6, 2.4, 1.6],
      [-4, 99.5, 3, 1],
    ]) {
      const many = Math.round(w * depth * 5);
      for (let i = 0; i < many; i++) {
        // Spread evenly, but not in rows.
        const u = (i * 0.618) % 1;
        const at = d - depth / 2 + ((i + 0.5) / many) * depth;
        this.looseBrick(
          k,
          x - w / 2 + 0.2 + u * (w - 0.4),
          at,
          i * 2.4,
          BRICKS[i % BRICKS.length],
        );
      }
      this.sore(x, d, w, depth, 0.26);
    }

    // The train line, and the two tunnels it goes in and out of.
    for (let i = 0; i < 28; i++) {
      k.box(-6.75 + i * 0.5, RAILS.d, 0, 0.2, 1.5, 0.05, C.woodDark, 0);
    }
    for (const d of [RAILS.d - 0.45, RAILS.d + 0.45]) {
      k.box(0, d, 0.04, 14, 0.12, 0.08, C.greyDark, 0);
    }
    for (const side of [-1, 1]) {
      const arch = new THREE.CylinderGeometry(1.05, 1.05, 0.24, 24);
      arch.rotateZ(Math.PI / 2);
      arch.translate(side * 6.98, 0.75, -RAILS.d);
      k.add(arch, C.ink);
    }

    // A teddy, watching.
    const fur = 0xb98352;
    k.of("wool").ball(5.6, 92.6, 0.7, 0.75, 0.8, 0.65, fur);
    k.ball(5.6, 92.6, 1.8, 0.6, 0.55, 0.52, fur);
    k.ball(5.6, 92.05, 1.7, 0.26, 0.2, 0.14, C.cream);
    k.ball(5.6, 91.9, 1.76, 0.08, 0.07, 0.06, C.ink);
    for (const s of [-1, 1]) {
      k.ball(5.6 + s * 0.45, 92.6, 2.25, 0.2, 0.2, 0.12, fur);
      k.ball(5.6 + s * 0.22, 92.08, 1.98, 0.06, 0.07, 0.05, C.ink);
      k.ball(5.6 + s * 0.45, 92, 0.25, 0.27, 0.27, 0.5, fur);
      k.ball(5.6 + s * 0.72, 92.4, 0.95, 0.2, 0.45, 0.22, fur);
    }
    this.block(5.6, 92.3, 1.8, 1.7, 2.3);
  }

  /** A toy brick, so many studs by so many. The studs are only put on where
   *  they will be seen. */
  private brick(
    k: Kit,
    x: number,
    d: number,
    y: number,
    long: number,
    deep: number,
    h: number,
    colour: number,
    studs: boolean,
  ): void {
    const p = BRICK.pitch;
    k.of("gloss").box(
      x,
      d,
      y,
      long * p - 0.025,
      deep * p - 0.025,
      h - 0.02,
      colour,
      0.035,
    );
    for (let i = 0; studs && i < long * deep; i++) {
      k.cylinder(
        x + ((i % long) - (long - 1) / 2) * p,
        d + (Math.floor(i / long) - (deep - 1) / 2) * p,
        y + h - 0.03,
        BRICK.stud,
        0.16,
        colour,
      );
    }
  }

  private looseBrick(
    k: Kit,
    x: number,
    d: number,
    turn: number,
    colour: number,
  ): void {
    const parts: Array<THREE.BufferGeometry> = [
      roundBox(0.44, 0.19, 0.22, 0.015),
    ];
    for (let i = 0; i < 8; i++) {
      const stud = new THREE.CylinderGeometry(0.033, 0.033, 0.05, 10);
      stud.translate(-0.165 + (i % 4) * 0.11, 0.115, i < 4 ? -0.055 : 0.055);
      parts.push(stud);
    }
    for (const part of parts) {
      part.rotateY(turn);
      part.translate(x, 0.12, -d);
      k.of("gloss").add(part, colour);
    }
  }

  private stairs(k: Kit): void {
    this.flight(k, STAIRS);
  }

  private moreStairs(k: Kit): void {
    this.flight(k, MORE_STAIRS);
  }

  private flight(k: Kit, flight: Flight): void {
    const {first, deep, count, rise, d1, carpet, base} = flight;
    for (let i = 0; i < count; i++) {
      const top = (i + 1) * rise;
      const from = first + i * deep;
      const long = d1 - from;
      k.of("wood").box(
        0,
        from + long / 2,
        top - rise,
        14,
        long,
        rise,
        i % 2 ? 0xa9713c : 0xb17a43,
        0,
      );
      // The lip of each step, and white below it so that you can see how
      // high it is.
      k.box(0, from + 0.1, top - 0.1, 14, 0.34, 0.12, C.woodLight, 0.05);
      k.of("paint");
      k.box(0, from - 0.02, top - rise, 14, 0.05, rise - 0.1, C.white, 0);
      // The carpet up the middle, held down with a brass rod.
      const last = i === count - 1;
      const run = last ? d1 - from + 0.05 : deep + 0.05;
      k.of("wool").box(
        0,
        from + run / 2 - 0.09,
        top - 0.02,
        4.2,
        run,
        0.06,
        carpet,
        0.02,
      );
      k.box(0, from - 0.06, top - rise + 0.04, 4.2, 0.06, rise, carpet, 0.02);
      const rod = new THREE.CylinderGeometry(0.035, 0.035, 4.5, 12);
      rod.rotateZ(Math.PI / 2);
      rod.translate(0, base + top - rise + 0.09, -(from - 0.1));
      k.of("metal").add(rod, C.gold);
      this.block(0, from + long / 2, 14, long, top);
      // Banisters, against both walls.
      for (const x of [-6.75, 6.75]) {
        k.of("paint").box(x, from + 0.75, top, 0.14, 0.14, 1.5, C.white, 0.03);
        this.block(x, from + 0.75, 0.3, deep, top + 2);
      }
    }
    for (const x of [-6.75, 6.75]) {
      const long = count * deep;
      const tall = count * rise;
      const rail = roundBox(0.24, 0.18, Math.hypot(long, tall), 0.07);
      rail.rotateX(Math.atan2(tall, long));
      rail.translate(x, base + tall / 2 + 1.9, -(first + long / 2));
      k.of("wood").add(rail, C.woodDark);
      k.box(x, first + 0.1, 0, 0.36, 0.36, 2.5, C.woodDark, 0.05);
      k.ball(x, first + 0.1, 2.65, 0.24, 0.24, 0.24, C.woodLight);
    }
  }

  /** A cat tree: a carpeted base, a post wound with rope, and platforms. The
   *  post is at the back, where it is out from under your feet. */
  private catTree(
    k: Kit,
    x: number,
    d: number,
    platforms: ReadonlyArray<number>,
    colour: number,
  ): void {
    const tall = platforms[platforms.length - 1];
    const back = d + 0.75;
    k.of("wool").box(x, d + 0.1, 0, 2.2, 2, 0.24, colour, 0.08);
    this.block(x, d + 0.1, 2.2, 2, 0.24);
    const turns = Math.round((tall - 0.2) / 0.11);
    for (let i = 0; i < turns; i++) {
      const wind = new THREE.TorusGeometry(0.2, 0.065, 5, 14);
      wind.rotateX(Math.PI / 2);
      wind.translate(x, this.lift + 0.28 + i * 0.11, -back);
      k.add(wind, i % 2 ? 0xc9a673 : 0xbb935f);
    }
    this.block(x, back, 0.5, 0.5, tall);
    for (const y of platforms) {
      k.of("wool").box(x, d, y - 0.28, 1.95, 1.95, 0.28, colour, 0.12);
      k.box(x, d, y - 0.06, 1.6, 1.6, 0.07, 0xf3e3c4, 0.03);
      this.block(x, d, 1.9, 1.9, y, y - 0.28);
    }
  }

  /** Bars from wall to wall, too high to jump: dog on one side. */
  private gate(k: Kit, d: number): void {
    k.of("paint");
    for (const y of [0.12, 2.42]) {
      k.box(0, d, y, 14, 0.14, 0.18, C.white, 0.04);
    }
    for (let i = 0; i < 28; i++) {
      k.box(-6.75 + i * 0.5, d, 0.1, 0.1, 0.1, 2.4, C.white, 0.03);
    }
    for (const x of [-2.4, 2.4]) {
      k.box(x, d, 0, 0.24, 0.24, 2.85, C.wood, 0.05);
    }
    this.block(0, d, 14, 0.2, 2.62);
  }

  /** One roof beam, its top at the height of all of them. */
  private beam(k: Kit, x: number, d: number, w: number, long: number): void {
    const top = ATTIC.beams;
    k.of("wood").box(x, d, top - 0.6, w, long, 0.6, C.woodDark, 0.06);
    this.block(x, d, w, long, top, top - 0.6);
  }

  private attic(k: Kit): void {
    const {gate0, gate1, beams: top} = ATTIC;
    // The dog is behind bars, more or less. The cat is not.
    this.gate(k, gate0);
    this.gate(k, gate1);

    // Up: left, right, and left again above the first one.
    this.catTree(k, -4.6, 123, [1.5, 4.5], C.teal);
    this.catTree(k, -2.2, 123, [3], C.purple);
    // Over the gate, onto this; and off this, onto the curtain.
    this.catTree(k, ATTIC.post.x, 127, [4.5], C.orange);

    // The curtain hangs from the first beam that goes right across.
    const first = 130.4;
    const [cx, wide, hem] = [-4.6, 3.6, 2.9];
    for (let i = 0; i < 15; i++) {
      const x = cx - wide / 2 + 0.13 + (i * (wide - 0.26)) / 14;
      const z = first - 0.28 + (i % 2) * 0.1;
      k.of("cloth").cylinder(
        x,
        z,
        hem,
        i % 2 ? 0.17 : 0.2,
        top - hem - 0.3,
        i % 2 ? 0xa32638 : 0xbf3145,
        0.13,
      );
    }
    k.box(cx, first - 0.26, hem, wide, 0.5, 0.2, C.gold, 0.08);
    const pole = new THREE.CylinderGeometry(0.09, 0.09, wide + 0.7, 16);
    pole.rotateZ(Math.PI / 2);
    pole.translate(cx, this.lift + top - 0.28, -(first - 0.3));
    k.of("metal").add(pole, C.gold);
    this.block(cx, first, wide, 0.9, top, hem);
    this.solids[this.solids.length - 1].climbs = true;

    // The first is the widest, for a cat that has only just got up there.
    for (const [d, wide] of [
      [first + 0.25, 1.4],
      [137.2, 1.2],
      [141.9, 1.2],
    ]) {
      this.beam(k, 0, d, 14, wide);
      for (const side of [-1, 1]) {
        // What holds it up: a post in the wall, and a brace.
        k.box(side * 6.8, d, 0, 0.4, 0.6, top - 0.5, C.woodDark, 0.05);
        const brace = roundBox(0.3, 2.3, 0.34, 0.05);
        brace.rotateZ(side * -0.78);
        brace.translate(side * 6, this.lift + top - 1.35, -d);
        k.add(brace, C.wood);
        this.block(side * 6.8, d, 0.4, 0.6, top - 0.5);
      }
    }
    // Ones to walk along, each with a gap to jump at the end of it.
    this.beam(k, 2.5, 132.9, 1.1, 3.2);
    this.beam(k, -2.5, 138.9, 1.1, 2.8);

    // Down the other side: a heap of cushions to land on.
    k.of("cloth");
    k.box(0, 145.1, 0, 4.4, 2, 0.4, C.purple, 0.18);
    k.box(-1.1, 145.2, 0.3, 1.9, 1.5, 0.4, C.yellow, 0.18);
    k.box(1.1, 145, 0.3, 1.9, 1.5, 0.4, C.teal, 0.18);
    this.block(0, 145.1, 4.2, 1.8, 0.35);
    this.block(0, 145.1, 4, 1.4, 0.65);

    // Everything a dog needs. Its bed,
    const {x: bx, d: bd} = DOG_BED;
    k.of("wool").cylinder(bx, bd, 0, 1.75, 0.2, 0xe9d8b8);
    const rim = new THREE.TorusGeometry(1.75, 0.34, 20, 64);
    rim.rotateX(Math.PI / 2);
    rim.scale(1, 0.95, 1);
    rim.translate(bx, this.lift + 0.3, -bd);
    k.add(rim, 0x3f6f9f);
    // with a bone on the front of it, so that nobody can be in any doubt;
    k.of("gloss").box(bx, bd - 2.07, 0.24, 0.62, 0.08, 0.16, C.white, 0.04);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        k.ball(
          bx + a * 0.34,
          bd - 2.07,
          0.32 + b * 0.08,
          0.12,
          0.11,
          0.07,
          C.white,
        );
      }
    }
    // a bowl of water, a ball, and another bone for later.
    k.cylinder(5.9, 127.6, 0, 0.62, 0.34, C.blue, 0.5);
    k.cylinder(5.9, 127.6, 0.31, 0.44, 0.04, 0x9fe0f7);
    for (const s of [-1, 1]) {
      this.block(bx + s * 1.75, bd, 0.6, 3, 0.6);
      this.block(bx, bd + s * 1.66, 3, 0.6, 0.6);
    }
    this.block(bx, bd, 3, 2.8, 0.2);
    this.block(5.9, 127.6, 1.1, 1.1, 0.35);
    this.block(-0.6, 135.3, 0.4, 0.4, 0.46);
    this.block(-5.6, 134, 1.1, 0.5, 0.3);
    k.of("wool").ball(-0.6, 135.3, 0.24, 0.24, 0.24, 0.24, 0xc9e04a);
    k.of("gloss").box(-5.6, 134, 0.05, 0.8, 0.16, 0.16, C.cream, 0.06);
    for (const a of [-1, 1]) {
      k.ball(-5.6 + a * 0.42, 133.88, 0.14, 0.15, 0.13, 0.14, C.cream);
      k.ball(-5.6 + a * 0.42, 134.12, 0.14, 0.15, 0.13, 0.14, C.cream);
    }
    // Boxes nobody has opened since they moved in.
    k.of("cloth");
    for (const [x, d, size] of [
      [5.7, 122, 1.7],
      [5.9, 123.8, 1.2],
    ]) {
      k.box(x, d, 0, size, size, size * 0.85, 0xc79a63, 0.04);
      k.box(x, d, size * 0.85 - 0.02, size * 0.24, size, 0.04, 0xe5cfa0, 0);
      this.block(x, d, size, size, size * 0.85);
    }
  }

  private tvRoom(k: Kit): void {
    // The sofa, seen from behind and right across the room: over the back of
    // it, bounce on the seat, and off.
    const sofa = 0x4f8f9c;
    k.of("cloth").box(0, 151, 0.1, 13.7, 0.9, 1.6, sofa, 0.25);
    k.box(0, 152.5, 0.1, 13.7, 2.2, 0.5, sofa, 0.15);
    for (let i = 0; i < 4; i++) {
      k.box(-5.1 + i * 3.4, 152.5, 0.5, 3.3, 2.15, 0.5, 0x64aab7, 0.2);
    }
    this.block(0, 151, 14, 0.9, 1.7);
    this.block(0, 152.5, 14, 2.1, 1);
    this.solids[this.solids.length - 1].springs = true;

    k.box(0, 160, 0, 11.5, 9.4, 0.03, 0x3f3a7a, 0);
    k.box(0, 160, 0.01, 10.7, 8.6, 0.04, 0xf2c14e, 0);
    k.box(0, 160, 0.02, 10, 7.9, 0.05, 0x5a54a4, 0);

    // The television, and what it stands on.
    const {x: tx, w, h, y: ty, d: td} = SCREEN;
    k.of("wood").box(tx, 167.9, 0, 7.6, 1.6, 1.15, C.woodDark, 0.06);
    for (const x of [-2.4, 0, 2.4]) {
      k.box(tx + x, 167.08, 0.18, 2.2, 0.06, 0.78, C.wood, 0.03);
      k.of("metal").ball(tx + x, 167, 0.58, 0.07, 0.07, 0.07, C.gold);
      k.of("wood");
    }
    k.of("gloss").box(
      tx,
      td + 0.17,
      ty - h / 2 - 0.16,
      w + 0.32,
      0.3,
      h + 0.32,
      C.ink,
      0.07,
    );
    k.box(tx, td + 0.2, 1.1, 2, 0.5, 0.45, C.ink, 0.05);
    this.block(tx, 167.9, 7.6, 1.6, 1.15);
    this.block(tx, td + 0.2, w + 0.3, 0.36, ty + h / 2 + 0.16);
    for (const side of [-1, 1]) {
      const x = tx + side * 3.5;
      k.box(x, 167.9, 1.15, 0.5, 0.6, 1.5, 0x2b2733, 0.06);
      for (const [y, r] of [
        [1.55, 0.18],
        [2.2, 0.13],
      ]) {
        k.ball(x, 167.58, y, r, r, 0.04, C.greyDark);
      }
      this.block(x, 167.9, 0.5, 0.6, 2.65);
    }

    // The remote. Everybody else has been looking for it for a week.
    const {x: rx, d: rd, long} = REMOTE;
    k.box(rx, rd, 0.03, REMOTE.w, long, 0.17, C.ink, 0.07);
    k.ball(rx - 0.2, rd + 0.85, 0.2, 0.09, 0.05, 0.09, C.red);
    for (let i = 0; i < 12; i++) {
      const colour = i > 8 ? [C.green, C.yellow, C.blue][i - 9] : C.white;
      k.ball(
        rx - 0.22 + (i % 3) * 0.22,
        rd + 0.5 - Math.floor(i / 3) * 0.36,
        0.19,
        0.075,
        0.05,
        0.09,
        colour,
      );
    }
    this.block(rx, rd, REMOTE.w, long, 0.2);

    // Beanbags,
    for (const [x, d, colour] of [
      [-5.4, 159.5, C.orange],
      [5.3, 159.6, C.green],
    ]) {
      k.of("cloth").ball(x, d, 0.42, 1.15, 0.5, 1.15, colour);
      k.ball(x, d + 0.45, 0.72, 0.8, 0.5, 0.6, colour);
      this.block(x, d, 1.9, 1.9, 0.9);
      this.solids[this.solids.length - 1].springs = true;
    }

    // the popcorn, which is something of its own: it can be eaten,
    this.block(POPCORN_AT.x, POPCORN_AT.d, 1.4, 1.4, 1.5);

    // and plugs, lying the way plugs always lie.
    for (const [x, d] of [
      [4.2, 165],
      [1.9, 164.8],
      [-3.4, 164.9],
    ]) {
      k.of("gloss").box(x, d, 0, 0.8, 0.8, 0.24, C.white, 0.09);
      k.of("metal").box(x, d + 0.2, 0.22, 0.1, 0.17, 0.34, C.gold, 0.02);
      for (const s of [-1, 1]) {
        k.box(x + s * 0.2, d - 0.14, 0.22, 0.16, 0.09, 0.28, C.gold, 0.02);
      }
      const flex = new THREE.CatmullRomCurve3(
        [
          [x, d + 0.35],
          [x - 0.4, d + 0.9],
          [x - 0.2, d + 1.5],
          [tx + (x - tx) * 0.55, 167.2],
        ].map(([a, b]) => new THREE.Vector3(a, this.lift + 0.06, -b)),
      );
      k.of("gloss").add(new THREE.TubeGeometry(flex, 30, 0.05, 8), C.white);
      this.sore(x, d, 0.8, 0.8, 0.33);
    }
  }

  private candleRoom(k: Kit): void {
    const {rows, lanes, pipe} = SPRINKLERS;
    const mid = (CANDLE_ROOM.d0 + CANDLE_ROOM.d1) / 2;
    const long = CANDLE_ROOM.d1 - CANDLE_ROOM.d0;
    // The pipes: one down each side, and one across for each row.
    for (const side of [-1, 1]) {
      k.of("gloss").box(
        side * 6.8,
        mid,
        pipe,
        0.16,
        long - 0.6,
        0.16,
        C.red,
        0.07,
      );
    }
    for (const d of rows) {
      k.of("gloss").box(0, d, pipe, 13.7, 0.16, 0.16, C.red, 0.07);
      for (const x of lanes) {
        k.cylinder(x, d, pipe - 0.2, 0.07, 0.24, C.gold);
        k.cylinder(x, d, pipe - 0.26, 0.2, 0.06, C.gold, 0.12);
        // Somewhere for it all to go.
        k.cylinder(x, d, 0, 0.34, 0.025, C.grey);
        for (let i = -2; i <= 2; i++) {
          k.box(x + i * 0.11, d, 0.02, 0.05, 0.42, 0.012, C.greyDark, 0);
        }
      }
    }
    this.parlour(k);
    CANDLES.forEach(({x, d, tall, r}, i) => {
      const wax = [0xf4ead2, 0xe7a7a0, 0xb9a3d6][i % 3];
      k.cylinder(x, d, 0, r + 0.12, 0.08, C.gold);
      k.of("gloss").cylinder(x, d, 0.08, r, tall - 0.08, wax);
      // Wax that has run down the side of it.
      for (let n = 0; n < 5; n++) {
        const a = n * 1.9 + i;
        const drip = 0.16 + ((n * 7 + i) % 4) * 0.08;
        k.ball(
          x + Math.cos(a) * r,
          d + Math.sin(a) * r,
          tall - drip * 0.8,
          0.055,
          drip,
          0.055,
          wax,
          8,
        );
      }
      k.of("paint").cylinder(x, d, tall, 0.025, 0.13, C.ink);
      this.block(x, d, r * 2, r * 2, tall);
      // On fire at the top.
      this.solids[this.solids.length - 1].hurts = true;
    });
  }

  /** The furniture in with the candles. In the dry strips it only stands
   *  between two lanes, where the water reaches least, so that every lane can
   *  still be run straight down. */
  private parlour(k: Kit): void {
    const [, first, second, third] = [170.6, 176.55, 181.25, 185.95];
    const plum = 0x8a3f6d;
    const rose = 0xd98ba0;
    const springy = () => {
      this.solids[this.solids.length - 1].springs = true;
    };

    // Inside the door, where it is dry: a carpet from one side nearly to the
    // other, with a fringe on it.
    const near = 170.95;
    k.of("wool").box(-0.9, near, 0, 10.2, 2.9, 0.03, plum, 0);
    k.box(-0.9, near, 0.01, 9.7, 2.4, 0.034, C.gold, 0);
    k.box(-0.9, near, 0.02, 9.4, 2.1, 0.038, 0xf0d9b8, 0);
    for (let i = 0; i < 5; i++) {
      const x = -4.5 + i * 1.8;
      k.cylinder(x, near, 0.03, 0.62, 0.036, i % 2 ? rose : C.teal);
      k.cylinder(x, near, 0.04, 0.34, 0.034, 0xf0d9b8);
    }
    for (const end of [-6.08, 4.28]) {
      for (let i = 0; i < 12; i++) {
        const d = near - 1.32 + i * 0.24;
        k.box(end, d, 0, 0.2, 0.07, 0.025, 0xf0d9b8, 0);
      }
    }

    // A couch along the side of it. Turned that way it is the front of it that
    // is seen on the way in, and it is out of the way of every lane.
    const couch = 170.6;
    k.of("cloth").box(-5.1, couch, 0.2, 1.4, 2.3, 0.42, plum, 0.12);
    k.box(-5.72, couch, 0.2, 0.42, 2.5, 1.5, plum, 0.17);
    for (const side of [-1, 1]) {
      const arm = couch + side * 1.07;
      k.box(-5.08, couch + side * 0.43, 0.58, 1.15, 0.84, 0.3, rose, 0.12);
      k.box(-5.46, couch + side * 0.43, 0.82, 0.3, 0.82, 0.7, rose, 0.13);
      k.box(-5.1, arm, 0.2, 1.42, 0.4, 0.95, plum, 0.17);
      this.block(-5.1, arm, 1.42, 0.4, 1.12);
      for (const x of [-5.6, -4.55]) {
        k.of("wood").cylinder(x, couch + side * 0.95, 0, 0.08, 0.22, C.wood);
      }
      k.of("cloth");
    }
    k.box(-5.2, couch - 0.55, 0.87, 0.24, 0.56, 0.5, C.yellow, 0.11);
    k.box(-5.2, couch + 0.57, 0.87, 0.24, 0.52, 0.46, C.teal, 0.11);
    this.block(-4.95, couch, 1.1, 1.8, 0.88);
    springy();
    this.block(-5.72, couch, 0.42, 2.5, 1.68);

    this.cupboard(k, CUPBOARD.x, CUPBOARD.d);

    // The first strip: a tea table, with the tea still on it.
    k.of("wood").cylinder(0, first, 0.72, 0.62, 0.1, C.wood);
    k.cylinder(0, first, 0.06, 0.09, 0.68, C.woodDark);
    k.cylinder(0, first, 0, 0.38, 0.08, C.woodDark, 0.2);
    k.of("gloss").ball(-0.1, first, 1, 0.21, 0.18, 0.21, C.teal);
    k.ball(-0.1, first, 1.2, 0.05, 0.05, 0.05, C.gold);
    k.box(-0.36, first, 0.98, 0.16, 0.06, 0.06, C.teal, 0.02);
    k.cylinder(0.32, first - 0.14, 0.82, 0.08, 0.13, C.white, 0.12);
    this.block(0, first, 1.1, 1.1, 0.82);
    this.block(-0.1, first, 0.4, 0.4, 1.2, 0.82);

    // The second: two fat footstools, as good as a bed for bouncing on.
    for (const side of [-1, 1]) {
      const x = side * 3.5;
      const colour = side < 0 ? C.teal : rose;
      k.of("cloth").cylinder(x, second, 0.12, 0.6, 0.46, colour, 0.64);
      k.ball(x, second, 0.58, 0.64, 0.14, 0.64, colour);
      k.ball(x, second, 0.72, 0.07, 0.04, 0.07, C.gold);
      for (let i = 0; i < 4; i++) {
        const a = (i + 0.5) * (Math.PI / 2);
        k.cylinder(
          x + Math.cos(a) * 0.42,
          second + Math.sin(a) * 0.42,
          0,
          0.06,
          0.14,
          C.woodDark,
        );
      }
      this.block(x, second, 1.15, 1.15, 0.7);
      springy();
    }

    // The third: umbrellas. Somebody has been caught in here before.
    k.of("gloss").cylinder(0, third, 0, 0.34, 0.95, C.blue, 0.42);
    k.cylinder(0, third, 0.9, 0.44, 0.07, C.gold);
    for (const [i, colour] of [C.red, C.yellow, C.green].entries()) {
      const x = (i - 1) * 0.19;
      const d = third + (i % 2 ? 0.14 : -0.08);
      k.of("cloth").cylinder(x, d, 0.5, 0.06, 1, colour, 0.12);
      k.of("wood").cylinder(x, d, 1.5, 0.03, 0.24, C.woodLight);
      k.ball(x, d, 1.76, 0.065, 0.065, 0.065, C.woodLight);
    }
    this.block(0, third, 0.8, 0.8, 1.7);

    // Past the last of the water: a piano, and a stool to reach it from.
    const end = CANDLE_ROOM.d1 - 0.75;
    k.of("gloss").box(PIANO_AT.x, end, 0, 3.6, 0.9, 2.5, C.woodDark, 0.06);
    k.box(PIANO_AT.x, end - 0.05, 2.5, 3.8, 1.05, 0.12, C.woodDark, 0.04);
    k.box(PIANO_AT.x, end - 0.75, 1.1, 3.6, 0.75, 0.2, C.woodDark, 0.05);
    k.box(PIANO_AT.x, end - 0.78, 1.3, 3.2, 0.5, 0.06, C.white, 0);
    for (let i = 0; i < 18; i++) {
      const x = 1.8 + ((i + 1) * 3.2) / 19;
      k.box(x, end - 0.78, 1.31, 0.012, 0.51, 0.056, C.grey, 0);
      // Black ones in twos and threes, as they should be.
      if (![2, 6].includes(i % 7)) {
        k.box(x, end - 0.68, 1.35, 0.09, 0.3, 0.05, C.ink, 0);
      }
    }
    for (const x of [1.75, 5.05]) {
      k.box(x, end - 0.98, 0, 0.16, 0.16, 1.15, C.woodDark, 0.03);
    }
    // The tune it is open at.
    k.of("paint").box(PIANO_AT.x, end - 0.5, 1.5, 1.1, 0.05, 0.75, C.cream, 0);
    for (let i = 0; i < 4; i++) {
      k.box(
        PIANO_AT.x,
        end - 0.535,
        1.65 + i * 0.14,
        0.9,
        0.03,
        0.02,
        C.ink,
        0,
      );
    }
    this.block(PIANO_AT.x, end, 3.8, 1, 2.62);
    this.block(PIANO_AT.x, end - 0.75, 3.6, 0.75, 1.36);
    k.of("cloth").box(PIANO_AT.x, PIANO_AT.d, 0.6, 1.1, 0.7, 0.16, plum, 0.07);
    for (const side of [-1, 1]) {
      k.box(
        3.4 + side * 0.42,
        PIANO_AT.d,
        0,
        0.12,
        0.55,
        0.62,
        C.woodDark,
        0.03,
      );
    }
    this.block(PIANO_AT.x, PIANO_AT.d, 1.1, 0.7, 0.76);
  }

  /** A small cupboard with two doors, and a lamp on it. Low enough to be jumped up on. */
  private cupboard(k: Kit, x: number, d: number): void {
    const front = d - 0.42;
    k.of("wood").box(x, d, 0.14, 2, 0.8, 1.36, C.wood, 0.04);
    k.box(x, d, 1.5, 2.16, 0.94, 0.1, C.woodDark, 0.04);
    for (const side of [-1, 1]) {
      for (const deep of [-0.3, 0.3]) {
        k.cylinder(x + side * 0.88, d + deep, 0, 0.07, 0.16, C.woodDark);
      }
      const at = x + side * 0.48;
      k.of("paint").box(at, front, 0.24, 0.9, 0.06, 1.16, C.teal, 0.03);
      k.box(at, front - 0.03, 0.36, 0.66, 0.04, 0.92, 0x8bd6d0, 0.02);
      k.of("gloss").ball(
        at - side * 0.36,
        front - 0.08,
        0.84,
        0.05,
        0.05,
        0.05,
        C.gold,
      );
      k.of("wood");
    }
    this.block(x, d, CUPBOARD.w, CUPBOARD.depth, 1.6);

    // A lamp at one end, and some books at the other.
    k.of("gloss").cylinder(x - 0.62, d, 1.6, 0.17, 0.06, C.gold);
    k.ball(x - 0.62, d, 1.8, 0.15, 0.17, 0.15, 0xd98ba0);
    k.cylinder(x - 0.62, d, 1.94, 0.025, 0.2, C.gold);
    k.of("cloth").cylinder(x - 0.62, d, 2.1, 0.32, 0.4, 0xffe6a8, 0.2);
    this.block(x - 0.62, d, 0.42, 0.42, 2.5, 1.6);
    [C.red, C.blue, C.gold].forEach((colour, i) => {
      k.of("paint").box(
        x + 0.5 + (i % 2) * 0.05,
        d,
        1.6 + i * 0.1,
        0.66 - i * 0.08,
        0.46,
        0.09,
        colour,
        0.015,
      );
    });
    this.block(x + 0.52, d, 0.66, 0.46, 1.89, 1.6);
  }

  /** Everything here is soft, or noisy, or a bed. What is heard, and who hears
   *  it, is in entities/sleeper.ts. */
  private quietRoom(k: Kit): void {
    const {x, d, w, long, top} = BIG_BED;
    const foot = d - long / 2;
    const head = d + long / 2;
    const night = 0x4a56a6;
    k.box(x, d, 0.3, w, long, 0.5, C.wood, 0.08);
    for (const side of [-1, 1]) {
      for (const end of [foot + 0.2, head - 0.2]) {
        k.box(x + side * (w / 2 - 0.2), end, 0, 0.3, 0.3, 0.5, C.woodDark);
      }
    }
    k.box(x, foot - 0.05, 0, w + 0.2, 0.3, 1.9, C.woodDark, 0.1);
    k.box(x, head + 0.05, 0, w + 0.2, 0.35, 4, C.woodDark, 0.14);
    k.of("cloth").box(x, d, 0.7, w - 0.1, long - 0.3, 0.72, C.white, 0.2);
    // The quilt, hanging over both sides, and squares sewn on it.
    k.box(x, foot + 3.7, 0.62, w + 0.16, 7, 0.88, night, 0.2);
    for (let i = 0; i < 6; i++) {
      for (const side of [-1, 1]) {
        k.box(
          x + side * 1.85,
          foot + 0.95 + i * 1.12,
          1.46,
          0.8,
          0.8,
          0.055,
          [C.yellow, 0x8fa0e8, C.pink][(i + (side > 0 ? 1 : 0)) % 3],
          0.02,
        );
      }
    }
    k.box(x, foot + 7.2, 0.68, w + 0.18, 0.7, 0.86, 0xdfe6fb, 0.2);
    for (const side of [-1, 1]) {
      k.box(x + side * 1.1, head - 1.1, 1.3, 2.3, 1.7, 0.75, C.white, 0.3);
    }
    this.block(x, d, w, long, top);
    this.block(x, foot - 0.05, w + 0.2, 0.3, 1.9);
    this.block(x, head + 0.05, w + 0.2, 0.35, 4);
    // Whoever is in it.
    this.block(x, foot + 4.2, 1.9, 6.2, top + 1.1);
    this.block(x, head - 1.6, 2.2, 2.7, top + 2);

    for (const [i, rug] of RUGS.entries()) {
      const colours = [
        [0x7d56b5, 0xc9b3ea],
        [0x2f7f86, 0xa8dcd8],
        [0xb5527a, 0xf0bccd],
        [0x4a56a6, 0xc3cbf4],
      ][i];
      k.of("wool");
      k.box(rug.x, rug.d, 0, rug.w, rug.long, 0.05, colours[0], 0.02);
      k.box(
        rug.x,
        rug.d,
        0.01,
        rug.w - 0.5,
        rug.long - 0.5,
        0.06,
        colours[1],
        0.02,
      );
      k.box(
        rug.x,
        rug.d,
        0.02,
        rug.w - 0.9,
        rug.long - 0.9,
        0.07,
        colours[0],
        0.02,
      );
    }
    // Loose boards, in the floor's own colours and with the grain running its
    // way: a cut across at either end and a pair of nails are all there is to
    // go by, for a cat that is looking where it puts its paws.
    const planks = ROOMS.find(r => r.d0 === QUIET_ROOM.d0)?.floor ?? [0, 0];
    for (const row of CREAKS) {
      k.of("wood").box(
        row.x,
        row.d,
        -0.05,
        row.w,
        row.long,
        0.054,
        0x5e3b22,
        0,
      );
      for (let i = 0; i < row.w; i++) {
        const at = row.x - row.w / 2 + i + 0.5;
        const tone = planks[Math.abs(Math.floor(at)) % 2 ? 0 : 1];
        const long = row.long - 0.04;
        k.of("wood").box(at, row.d, -0.05, 0.97, long, 0.06, tone, 0);
        for (const end of [-1, 1]) {
          const nail = row.d + end * 0.4;
          k.of("metal").cylinder(at, nail, 0, 0.022, 0.016, C.greyDark);
        }
      }
    }

    // A bedside table, with the clock that nobody wants to hear.
    const by = {x: 0.1, d: head - 0.5};
    k.box(by.x, by.d, 0, 1.5, 1.4, 1.5, C.wood, 0.06);
    k.box(by.x, by.d - 0.72, 0.8, 1.2, 0.06, 0.5, C.woodLight, 0.03);
    k.of("gloss").ball(by.x, by.d - 0.78, 1.05, 0.07, 0.07, 0.07, C.gold);
    k.cylinder(by.x + 0.4, by.d, 1.5, 0.2, 0.1, C.teal);
    k.cylinder(by.x + 0.4, by.d, 1.6, 0.05, 0.5, C.gold);
    k.of("cloth").cylinder(by.x + 0.4, by.d, 2, 0.42, 0.5, 0xffe08a, 0.26);
    k.of("gloss").ball(by.x - 0.35, by.d - 0.2, 1.8, 0.3, 0.3, 0.16, C.red);
    k.ball(by.x - 0.35, by.d - 0.33, 1.8, 0.23, 0.23, 0.08, C.white);
    k.box(by.x - 0.35, by.d - 0.42, 1.8, 0.035, 0.02, 0.17, C.ink, 0);
    k.box(by.x - 0.29, by.d - 0.42, 1.785, 0.14, 0.02, 0.035, C.ink, 0);
    for (const side of [-1, 1]) {
      const bell = by.x - 0.35 + side * 0.18;
      k.ball(bell, by.d - 0.2, 2.1, 0.11, 0.1, 0.11, C.gold);
    }
    this.block(by.x, by.d, 1.5, 1.4, 1.5);
    this.block(by.x, by.d - 0.1, 1.4, 0.7, 2.4, 1.5);

    // Slippers by the bed, and a chest of drawers against the other wall.
    for (const side of [0, 1]) {
      const sx = -0.5;
      const sd = foot + 1.2 + side * 0.75;
      k.of("cloth").box(sx, sd, 0, 1.1, 0.55, 0.16, C.pink, 0.07);
      k.box(sx - 0.25, sd, 0.06, 0.58, 0.57, 0.26, 0xf6c6cf, 0.12);
      this.block(sx, sd, 1.1, 0.57, 0.3);
    }
    const chest = QUIET_ROOM.d0 + 15.6;
    k.box(6.1, chest, 0, 1.6, 3.2, 1.8, C.wood, 0.06);
    for (let row = 0; row < 2; row++) {
      for (const side of [-1, 1]) {
        const at = chest + side * 0.77;
        k.of("paint").box(
          5.29,
          at,
          0.2 + row * 0.78,
          0.06,
          1.4,
          0.68,
          0xdfe6fb,
          0.03,
        );
        k.of("gloss").ball(
          5.22,
          at,
          0.54 + row * 0.78,
          0.07,
          0.07,
          0.07,
          C.gold,
        );
      }
    }
    this.block(6.1, chest, 1.6, 3.2, 1.8);
  }

  /** The rest of it is the dog's, in entities/looseDog.ts. */
  private laundry(k: Kit): void {
    const at = (along: number): number => LAUNDRY.d0 + along;
    const colours = [
      C.red,
      C.blue,
      C.yellow,
      C.pink,
      C.green,
      C.white,
      C.purple,
      C.orange,
    ];
    for (const [i, {x, d}] of BASKETS.entries()) {
      const {half, clothes} = BASKET;
      const weave = i % 2 ? 0xe2bd83 : 0xcfa468;
      // Open at the top: a floor to it, and sides made of hoops.
      for (let hoop = 0; hoop < 6; hoop++) {
        const r = half * (0.86 + hoop * 0.028);
        const ring = new THREE.TorusGeometry(r, 0.085, 5, 20);
        ring.rotateX(Math.PI / 2);
        ring.translate(x, this.lift + 0.08 + hoop * 0.15, -d);
        k.of("wool").add(ring, hoop === 5 ? 0xa97b43 : weave);
      }
      for (const side of [-1, 1]) {
        const handle = new THREE.TorusGeometry(0.2, 0.05, 5, 8, Math.PI);
        handle.rotateY(Math.PI / 2);
        handle.translate(x + side * half * 1.03, this.lift + 0.85, -d);
        k.add(handle, 0xa97b43);
      }
      k.of("cloth").cylinder(x, d, 0.05, 0.76, clothes - 0.08, colours[i % 8]);
      // Heaped up round the edge, with a hollow just the size of a cat.
      for (let n = 0; n < 9; n++) {
        const a = (n / 9) * Math.PI * 2 + i;
        const out = 0.56 + (n % 2) * 0.08;
        k.ball(
          x + Math.sin(a) * out,
          d + Math.cos(a) * out,
          clothes + 0.18 + (n % 3) * 0.07,
          0.27,
          0.25,
          0.19,
          colours[(n * 3 + i) % 8],
          10,
        );
      }
      // A sock over the side.
      k.box(
        x + 0.3,
        d - half - 0.09,
        0.42,
        0.2,
        0.07,
        0.5,
        colours[(i + 3) % 8],
        0.03,
      );
      k.box(
        x + 0.38,
        d - half - 0.09,
        0.38,
        0.34,
        0.08,
        0.17,
        colours[(i + 3) % 8],
        0.03,
      );
      this.block(x, d, half * 2 - 0.2, half * 2 - 0.2, clothes);
    }

    // The heap.
    const {heap} = LAUNDRY;
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const out = Math.sqrt(i / 26) * 1.35;
      k.of("cloth").ball(
        heap.x + Math.sin(a) * out * 0.85,
        heap.d + Math.cos(a) * out * 1.15,
        0.95 - out * 0.52 + (i % 3) * 0.08,
        0.5,
        0.46,
        0.3,
        colours[(i * 5) % 8],
        12,
      );
    }
    this.block(heap.x, heap.d, 2.4, 3, 1);

    // Washing machines, with dryers on top of them, and something going round.
    for (const along of [13.3, 14.9]) {
      const d = at(along);
      for (const [n, y] of [0, 2.05].entries()) {
        const face = 5.72;
        k.of("gloss").box(6.38, d, y, 1.24, 1.5, 2, C.white, 0.1);
        k.box(face + 0.03, d, y + 1.62, 0.06, 1.4, 0.3, 0xd5e3ea, 0.02);
        const door = new THREE.TorusGeometry(0.47, 0.08, 8, 28);
        door.rotateY(Math.PI / 2);
        door.translate(face, this.lift + y + 0.88, -d);
        k.of("metal").add(door, C.grey);
        k.of("gloss").ball(face + 0.03, d, y + 0.88, 0.1, 0.44, 0.44, 0x4f86a8);
        for (let sock = 0; sock < 4; sock++) {
          const a = sock * 1.6 + n;
          k.of("cloth").ball(
            face - 0.04,
            d + Math.cos(a) * 0.22,
            y + 0.84 + Math.sin(a) * 0.2,
            0.05,
            0.16,
            0.12,
            colours[(sock * 3 + n) % 8],
            8,
          );
        }
        for (const [b, colour] of [C.red, C.green].entries()) {
          k.of("gloss").ball(
            face - 0.01,
            d - 0.5 + b * 0.24,
            y + 1.77,
            0.05,
            0.07,
            0.07,
            colour,
          );
        }
      }
      this.block(6.38, d, 1.24, 1.5, 4.05);
    }

    // Two lines of washing, hung high enough to run about under.
    for (const [line, along] of [6.5, 17.8].entries()) {
      const d = at(along);
      const rope = new THREE.CylinderGeometry(0.025, 0.025, 14, 6);
      rope.rotateZ(Math.PI / 2);
      rope.translate(0, this.lift + 7.2, -d);
      k.of("wool").add(rope, C.cream);
      for (let i = 0; i < 9; i++) {
        const x = -5.6 + i * 1.4;
        const colour = colours[(i * 3 + line * 2) % 8];
        k.of("cloth");
        if (i % 3 === 0) {
          // A shirt.
          k.box(x, d, 5.95, 0.85, 0.07, 1.2, colour, 0.03);
          k.box(x - 0.52, d, 6.72, 0.34, 0.07, 0.4, colour, 0.03);
          k.box(x + 0.52, d, 6.72, 0.34, 0.07, 0.4, colour, 0.03);
        } else if (i % 3 === 1) {
          // A pair of socks, for once.
          for (const s of [-0.18, 0.18]) {
            k.box(x + s, d, 6.4, 0.2, 0.07, 0.75, colour, 0.03);
            k.box(x + s + 0.07, d, 6.35, 0.34, 0.08, 0.2, colour, 0.03);
          }
        } else {
          k.box(x, d, 6.05, 1, 0.06, 1.1, colour, 0.02);
          k.box(x, d - 0.01, 6.2, 1.02, 0.06, 0.12, C.white, 0);
        }
        for (const s of [-0.22, 0.22]) {
          k.of("wood").box(x + s, d, 7.08, 0.06, 0.1, 0.22, C.wood, 0.01);
        }
      }
    }
  }

  /** The bricks themselves are in entities/tumble.ts. */
  private lavaRoom(k: Kit): void {
    const {table} = LAVA_ROOM;
    const {half, top} = table;
    const at = (along: number): number => LAVA_ROOM.d0 + along;
    const mid = (table.d0 + table.d1) / 2;
    const long = table.d1 - table.d0;
    // Planks, and a rim round them.
    k.of("wood");
    for (let i = 0; i < 6; i++) {
      const w = (half * 2) / 6;
      const x = -half + (i + 0.5) * w;
      const tone = i % 2 ? 0xc48a4f : 0xb87d44;
      k.box(x, mid, top - 0.16, w - 0.02, long, 0.16, tone, 0.02);
    }
    k.box(0, mid, top - 0.42, half * 2 - 0.5, long - 0.5, 0.26, C.wood, 0.04);
    for (const x of [-half + 0.5, half - 0.5]) {
      for (const d of [table.d0 + 0.5, table.d1 - 0.5]) {
        k.box(x, d, -1.2, 0.42, 0.42, top + 0.8, C.wood, 0.06);
      }
    }
    this.block(0, mid, half * 2, long, top);

    // Somebody was having their tea.
    k.of("cloth").box(-2.6, at(5), top, 1.5, 1.1, 0.03, C.blue, 0);
    k.box(-2.6, at(5), top + 0.02, 1.2, 0.8, 0.02, 0x8fc8ef, 0);

    // Two chairs, which will do for a cat that misses.
    for (const [side, along] of [
      [-1, 9.5],
      [1, 7],
    ]) {
      const x = side * 5;
      const d = at(along);
      k.of("wood");
      for (const lx of [-0.65, 0.65]) {
        for (const ld of [-0.65, 0.65]) {
          k.box(x + lx, d + ld, -1.2, 0.18, 0.18, 2, C.woodDark, 0.04);
        }
      }
      k.box(x, d, 0.78, 1.6, 1.6, 0.14, C.wood, 0.05);
      for (const ld of [-0.65, 0, 0.65]) {
        k.box(x + side * 0.7, d + ld, 0.9, 0.14, 0.2, 1.7, C.woodDark, 0.04);
      }
      k.box(x + side * 0.7, d, 2.4, 0.2, 1.6, 0.45, C.wood, 0.06);
      k.of("cloth").box(x - side * 0.08, d, 0.9, 1.3, 1.35, 0.14, C.blue, 0.07);
      this.block(x, d, 1.6, 1.6, 1.02);
      this.block(x + side * 0.7, d, 0.2, 1.6, 2.85);
    }

    // The sides of the hole that it is all in.
    const {d0, d1, bed} = LAVA;
    const deep = TOP - bed;
    const {half: wall} = HOUSE;
    k.of("tile");
    k.box(0, d0 - 0.15, -deep, wall * 2, 0.3, deep - 0.01, 0x7a4636, 0);
    k.box(0, d1 + 0.15, -deep, wall * 2, 0.3, deep - 0.01, 0x7a4636, 0);
    for (const side of [-1, 1]) {
      const x = side * (wall + 0.1);
      k.box(x, (d0 + d1) / 2, -deep, 0.3, d1 - d0, deep + 0.02, 0x7a4636, 0);
    }

    // Stripes along the edge of each step, as there would be.
    for (const [along, way] of [
      [3, -1],
      [25, 1],
    ]) {
      for (let i = 0; i < 14; i++) {
        const colour = i % 2 ? C.ink : C.yellow;
        const x = -6.5 + i;
        k.of("paint").box(
          x,
          at(along) + way * 0.15,
          0,
          1,
          0.3,
          0.03,
          colour,
          0,
        );
      }
    }
  }

  /** A cardboard box, taped shut. */
  private carton(
    k: Kit,
    x: number,
    d: number,
    y: number,
    [w, depth, h]: readonly [number, number, number],
    tone = 0,
  ): void {
    const card = [0xc99a62, 0xd8ab74, 0xb98850][tone % 3];
    k.of("cloth").box(x, d, y, w, depth, h, card, 0.05);
    k.of("gloss").box(
      x,
      d,
      y + 0.03,
      0.26,
      depth + 0.03,
      h - 0.02,
      0xead9b0,
      0,
    );
    k.of("cloth").box(
      x + w * 0.27,
      d - depth / 2,
      y + h * 0.2,
      w * 0.24,
      0.04,
      h * 0.24,
      [C.red, C.blue, C.green][tone % 3],
      0,
    );
  }

  /** Dodge, then climb, then jump. The sacks move, so they are in
   *  entities/movers.ts. */
  private storeRoom(k: Kit): void {
    const {d0, shelves, boxes, sacks} = STORE_ROOM;
    const at = (along: number): number => d0 + along;

    // What stops anyone creeping round the ends of the sacks: things far too
    // tall to jump on. A clock, rolled-up carpets, and boxes to the ceiling.
    for (const [i, d] of sacks.entries()) {
      // The beam each hangs from.
      k.of("wood").box(0, d, 9.9, HOUSE.half * 2, 0.5, 0.5, C.woodDark, 0.05);
      for (const side of [-1, 1]) {
        const x = side * 6.38;
        const what = (i + (side > 0 ? 1 : 0)) % 3;
        if (what === 0) {
          k.of("wood").box(x, d, 0, 1.2, 1.4, 4.6, C.wood, 0.06);
          k.box(x, d, 4.5, 1.24, 1.6, 0.25, C.woodDark, 0.05);
          k.box(x, d, 0, 1.24, 1.6, 0.4, C.woodDark, 0.05);
          const front = d - 0.7;
          k.of("gloss").ball(x, front, 3.7, 0.46, 0.46, 0.07, C.gold);
          k.ball(x, front - 0.04, 3.7, 0.38, 0.38, 0.06, C.white);
          k.box(x, front - 0.1, 3.7, 0.05, 0.03, 0.3, C.ink, 0);
          k.box(x + 0.09, front - 0.1, 3.67, 0.22, 0.03, 0.05, C.ink, 0);
          k.box(x, front - 0.01, 0.8, 0.66, 0.05, 2.1, C.ink, 0.02);
          k.box(x, front - 0.05, 1.5, 0.05, 0.03, 1.3, C.gold, 0);
          k.ball(x, front - 0.06, 1.4, 0.2, 0.2, 0.04, C.gold);
        } else if (what === 1) {
          for (const [n, colour] of [C.red, C.teal, C.purple].entries()) {
            const off = (n - 1) * 0.5;
            k.of("wool").cylinder(x, d + off, 0, 0.3, 4 + n * 0.3, colour);
            k.cylinder(x, d + off, 0.6, 0.32, 0.12, C.cream);
            k.cylinder(x, d + off, 3 + n * 0.3, 0.32, 0.12, C.cream);
          }
        } else {
          this.carton(k, x, d, 0, [1.2, 1.5, 1.4], i);
          this.carton(k, x, d, 1.4, [1.1, 1.3, 1.3], i + 1);
          this.carton(k, x, d, 2.7, [1.15, 1.4, 1.1], i + 2);
        }
        this.block(x, d, 1.24, 1.6, 4.6);
      }
    }

    // Up: a crate, a taller stack, and the dust sheet above that. Each step is
    // a good half unit less than a cat can jump.
    this.carton(k, 4, at(13.1), 0, [2.4, 1.7, 1.4], 1);
    this.block(4, at(13.1), 2.4, 1.7, 1.4);
    this.carton(k, 1.4, at(13.1), 0, [2.4, 1.7, 1.5], 0);
    this.carton(k, 1.4, at(13.1), 1.5, [2.3, 1.6, 1.3], 2);
    this.block(1.4, at(13.1), 2.35, 1.7, 2.8);
    this.shelving(k);
    const [hem, wide, middle] = [2.95, 4.2, 0.6];
    for (let i = 0; i < 16; i++) {
      const x = middle - wide / 2 + 0.14 + (i * (wide - 0.28)) / 15;
      k.of("cloth").cylinder(
        x,
        shelves.d0 - 0.1 + (i % 2) * 0.08,
        hem + (i % 3) * 0.07,
        0.17,
        shelves.top - hem - (i % 3) * 0.07 + 0.02,
        i % 2 ? 0xe9e4d6 : 0xf8f5ec,
        0.15,
      );
    }
    k.box(
      middle,
      shelves.d0 + 0.7,
      shelves.top,
      wide,
      1.8,
      0.05,
      0xf8f5ec,
      0.02,
    );
    // Its front is just proud of the shelves, so it is what the claws meet.
    this.block(middle, shelves.d0 + 0.42, wide, 1.2, shelves.top, hem);
    this.solids[this.solids.length - 1].climbs = true;

    // Across: suitcases, and beside them a chest with a trunk on it. They
    // wobble, so they are in movers.ts. This does not.
    const {x, d, w, depth, top} = STORE_ROOM.landing;
    this.carton(k, x, d, 0, [w, depth, 2.4], 2);
    this.carton(k, x, d, 2.4, [w - 0.1, depth - 0.1, top - 2.4], 1);
    this.block(x, d, w, depth, top);

    // The last of it: a wall of boxes, and two to get back up by.
    const middleD = (boxes.d0 + boxes.d1) / 2;
    const deep = boxes.d1 - boxes.d0;
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 7; i++) {
        const w = 1.96;
        this.carton(
          k,
          -6 + i * 2,
          middleD,
          row * 1.8,
          [w, deep, 1.8],
          i * 2 + row,
        );
      }
    }
    this.block(0, middleD, HOUSE.half * 2, deep, boxes.top);
    this.carton(k, 5.95, at(21.55), 0, [1.7, 1.6, 1.2], 1);
    this.block(5.95, at(21.55), 1.7, 1.6, 1.2);
    this.carton(k, 4.35, at(21.55), 0, [1.5, 1.6, 2.4], 0);
    this.block(4.35, at(21.55), 1.5, 1.6, 2.4);

    // The Christmas things have come out of their box, holly first.
    this.carton(k, -6, at(17.6), 0, [1.5, 1.3, 1.1], 2);
    this.block(-6, at(17.6), 1.5, 1.3, 1.1);
    for (const [x, along] of [
      [2.2, 18.2],
      [4, 18.4],
      [-5.5, 20.4],
    ]) {
      this.holly(k, x, at(along));
    }
    k.of("gloss");
    for (const [i, [x, along]] of [
      [-4.9, 18.6],
      [0, 17.4],
      [6.2, 19.6],
      [-3.6, 21.7],
      [6.3, 17.4],
    ].entries()) {
      const colour = [C.red, C.gold, C.blue, C.green, C.purple][i];
      k.ball(x, at(along), 0.24, 0.24, 0.24, 0.24, colour);
      k.cylinder(x, at(along), 0.46, 0.06, 0.08, C.gold);
    }

    // Something for the spiders to tie their webs to.
    for (const web of WEBS) {
      const x = web.x0 + web.x1 < 0 ? web.x1 : web.x0;
      const y = web.y - TOP;
      k.of("wood").cylinder(x, web.d, y, 0.06, 2.9, C.woodLight);
      k.of("wool").box(x, web.d, y, 0.5, 0.26, 0.42, C.gold, 0.06);
      k.of("gloss").box(x, web.d, y + 0.38, 0.36, 0.2, 0.14, C.red, 0.05);
      this.block(x, web.d, 0.3, 0.26, y + 2.9, y);
    }

    // Through the last bit: a rug nobody unrolled all the way, and a bulb.
    k.of("wool").box(-2, at(25.4), 0, 3, 2, 0.05, C.teal, 0.02);
    k.box(-2, at(25.4), 0.01, 2.5, 1.6, 0.06, 0x8bd6d0, 0.02);
    k.of("metal").cylinder(4.6, at(25.4), 7.4, 0.02, 4.6, C.ink);
    k.cylinder(4.6, at(25.4), 7.2, 0.12, 0.28, C.greyDark);
    k.of("gloss").ball(4.6, at(25.4), 7, 0.27, 0.33, 0.27, 0xfff1b8);
  }

  /** A wreath of it. Soft to look at and not to stand on. */
  private holly(k: Kit, x: number, d: number): void {
    k.of("cloth");
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const leaf = new THREE.ConeGeometry(0.17, 0.62, 4);
      leaf.rotateX(i % 2 ? 1 : 0.35);
      leaf.rotateY(a * 2.3);
      leaf.translate(
        x + Math.sin(a) * 0.72,
        this.lift + 0.24,
        -d - Math.cos(a) * 0.6,
      );
      k.add(leaf, i % 3 ? C.greenDark : C.green);
    }
    k.of("gloss");
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      k.ball(
        x + Math.sin(a) * 0.72,
        d + Math.cos(a) * 0.6,
        0.46,
        0.1,
        0.1,
        0.1,
        C.red,
      );
    }
    this.sore(x, d, 1.8, 1.5, 0.3);
  }

  /** Right across the room, and full. */
  private shelving(k: Kit): void {
    const {d0, d1, top} = STORE_ROOM.shelves;
    const mid = (d0 + d1) / 2;
    const deep = d1 - d0;
    const width = HOUSE.half * 2;
    k.of("wood").box(0, d1 - 0.1, 0, width, 0.2, top, 0x7a5232, 0);
    for (const y of [0.05, 1.75, 3.45, 5.1]) {
      k.box(0, mid, y, width, deep, 0.14, C.woodLight, 0.02);
    }
    k.box(0, mid, top - 0.2, width, deep, 0.2, C.woodLight, 0.03);
    for (const x of [-6.9, -4.2, -1.4, 1.4, 4.2, 6.9]) {
      k.box(x, mid, 0, 0.18, deep, top - 0.05, C.wood, 0.02);
    }
    const front = d0 + 0.75;
    for (let bay = 0; bay < 5; bay++) {
      for (let row = 0; row < 4; row++) {
        const x = -5.55 + bay * 2.78;
        const y = [0.19, 1.89, 3.59, 5.24][row];
        const tone = bay * 3 + row;
        const kind = (bay * 2 + row) % 4;
        if (kind === 0) {
          this.carton(k, x, front, y, [1.9, 1.2, row === 3 ? 0.9 : 1.2], tone);
        } else if (kind === 1) {
          // Paint, with a drip down the side of each.
          for (const [i, colour] of [C.blue, C.yellow, C.pink].entries()) {
            const px = x - 0.75 + i * 0.75;
            k.of("metal").cylinder(px, front, y, 0.32, 0.65, C.grey);
            k.of("paint").cylinder(px, front, y + 0.62, 0.3, 0.05, colour);
            k.box(
              px + 0.1,
              front - 0.31,
              y + 0.25,
              0.13,
              0.06,
              0.4,
              colour,
              0.03,
            );
          }
        } else if (kind === 2) {
          for (let i = 0; i < 3; i++) {
            const colour = [C.red, C.teal, C.purple][(tone + i) % 3];
            k.of("cloth").box(x, front, y + i * 0.3, 1.8, 1, 0.28, colour, 0.1);
          }
        } else {
          const colour = [C.green, C.orange, C.blue][tone % 3];
          k.of("gloss").ball(x - 0.45, front, y + 0.5, 0.5, 0.5, 0.5, colour);
          k.ball(x + 0.55, front, y + 0.36, 0.36, 0.36, 0.36, C.white);
        }
      }
    }
    this.block(0, mid, width, deep, top);
  }

  /** Fat cushions for hedges, with a line of light along the top of each. */
  private maze(k: Kit): void {
    const {d0, first, hedge: tall} = MAZE_ROOM;
    const post = (i: number): number => laneX(i) - PITCH / 2;
    const line = (j: number): number => d0 + first + (j - 0.5) * PITCH;
    for (const {across, line: at, from, to} of hedges()) {
      const long = (to - from) * PITCH + HEDGE;
      const mid = (from + to) / 2;
      const [x, d] = across ? [post(mid), line(at)] : [post(at), line(mid)];
      const [w, depth] = across ? [long, HEDGE] : [HEDGE, long];
      // One way is a hair taller than the other, or where they cross would
      // flicker.
      const h = across ? tall : tall - 0.02;
      const edge = at === 0 || at === (across ? ROWS : COLS);
      k.of("cloth").box(x, d, 0, w, depth, h, edge ? 0x3049b8 : 0x3a5bd6, 0.16);
      k.of("gloss").box(
        x,
        d,
        h - 0.03,
        w - 0.44,
        depth - 0.44,
        0.07,
        0x9be8ff,
        0.02,
      );
      this.block(x, d, w, depth, h);
    }
    for (const [i, j] of pouffes()) {
      const [x, d] = [post(i), line(j)];
      k.of("cloth").cylinder(x, d, 0, 0.42, tall - 0.1, C.pink, 0.36);
      k.ball(x, d, tall - 0.1, 0.36, 0.12, 0.36, 0xf7b3c0);
      k.of("gloss").ball(x, d, tall + 0.02, 0.07, 0.05, 0.07, C.white);
      this.block(x, d, 0.7, 0.7, tall);
    }
    // The gate of the pen. They can get under it.
    const gate = line(PEN.row + 1);
    k.of("gloss").box(
      laneX(PEN.door),
      gate,
      0.42,
      PITCH - HEDGE,
      0.12,
      0.14,
      0xff9ecb,
      0.04,
    );
    this.block(laneX(PEN.door), gate, PITCH - HEDGE, 0.3, tall);
    // Somebody lives there, so there is a mat, and a bowl.
    const lane = d0 + first + PEN.row * PITCH;
    k.of("wool").box(0, lane, 0, 5.1, 1.2, 0.05, 0x7a3f8c, 0.02);
    // Both ends of the tunnel.
    for (const side of [-1, 1]) {
      const x = side * (HOUSE.half - 0.03);
      k.of("paint");
      for (const [r, out, colour] of [
        [0.98, 0.05, 0x9be8ff],
        [0.82, 0.08, 0x0b0d24],
      ]) {
        const hole = new THREE.CylinderGeometry(r, r, out, 28);
        hole.rotateZ(Math.PI / 2);
        hole.scale(1, 1.25, 1);
        hole.translate(x - (side * out) / 2, k.lift + 0.3, -lane);
        k.add(hole, colour);
      }
    }
  }

  private highStairs(k: Kit): void {
    this.flight(k, HIGH_STAIRS);
  }

  private lastStairs(k: Kit): void {
    this.flight(k, LAST_STAIRS);
  }

  /** `block`, for the rooms in fifth.ts. */
  private readonly put = (...it: Parameters<House["block"]>): Solid => {
    this.block(...it);
    return this.solids[this.solids.length - 1];
  };

  private library(k: Kit): void {
    const tall = new Kit(k.lift);
    library(k, tall, this.put);
    const {d, depth, w, x} = SECRET;
    const wide = HOUSE.half - w / 2;
    const words: Array<THREE.Mesh> = [];
    for (const side of [-1, 1]) {
      const mine = MORE_SHELVES[side > 0 ? 1 : 0];
      const at = x + side * (w / 2 + wide / 2);
      const titles = letters();
      this.letterings.push(titles);
      words.push(books(tall, at, d - depth / 2 - 0.1, titles.material, mine));
    }
    this.aside(tall, d - depth / 2, d + depth / 2).add(...words);
  }

  private logRoom(k: Kit): void {
    const tall = new Kit(k.lift);
    logRoom(k, tall, this.put);
    const {d, long} = HOLLOW;
    this.aside(tall, d - long / 2, d + long / 2);
  }

  private musicRoom(k: Kit): void {
    const tall = new Kit(k.lift);
    musicRoom(k, tall, this.put);
    this.aside(tall, AMPS.d0, AMPS.d1);
  }

  private aside(k: Kit, d0: number, d1: number): THREE.Mesh {
    const mesh = k.mesh(this.fade.material);
    this.asides.push({mesh, d0, d1});
    this.group.add(mesh);
    return mesh;
  }

  /** Whether the bookcase that is a door is being drawn. */
  get shelved(): boolean {
    return this.asides[0].mesh.visible;
  }

  /** What stays where it is. The rest is in entities/gym.ts. */
  private gym(k: Kit): void {
    const at = (along: number): number => GYM.d0 + along;
    const lying = (
      r: number,
      long: number,
      x: number,
      y: number,
      d: number,
      colour: number,
    ): void => {
      const geo = new THREE.CylinderGeometry(r, r, long, 28);
      geo.rotateZ(Math.PI / 2);
      geo.translate(x, this.lift + y, -d);
      k.add(geo, colour);
    };

    // Two barbells end to end, in two places. The bar is as low as a plate is
    // round, which is too high to step over and too low to go under.
    GYM.weights.forEach((d, row) => {
      for (const side of [-1, 1]) {
        const x = side * 3.48;
        k.of("metal");
        lying(0.09, 6.8, x, 0.6, d, C.grey);
        for (const end of [-1, 1]) {
          const out = x + end * 2.75;
          k.of("gloss");
          lying(0.6, 0.3, out, 0.6, d, row ? C.green : C.blue);
          lying(0.5, 0.24, out + end * 0.28, 0.6, d, row ? C.orange : C.yellow);
          k.of("metal");
          lying(0.2, 0.36, out, 0.6, d, C.greyDark);
          this.block(out + end * 0.12, d, 0.6, 1.1, 1.2);
        }
        k.of("wool").box(x, d, 0, 6.4, 1.8, 0.03, row ? 0x2f6f4a : 0x2c4f86);
      }
      this.block(0, d, 14, 0.3, 0.72);
    });

    // A rack of dumbbells either side of the door in.
    for (const side of [-1, 1]) {
      const x = side * WEIGHTS.x;
      k.of("metal");
      for (const y of [0.35, 0.95]) {
        k.box(x, at(1.7), y, 0.8, 2.4, 0.1, C.greyDark, 0.03);
        for (let i = 0; i < 4; i++) {
          const d = at(0.85 + i * 0.57);
          const colour = [C.red, C.yellow, C.teal, C.purple][
            (i + (y > 0.5 ? 2 : 0)) % 4
          ];
          k.of("metal");
          lying(0.05, 0.5, x, y + 0.24, d, C.grey);
          k.of("gloss");
          lying(0.15, 0.16, x - 0.24, y + 0.24, d, colour);
          lying(0.15, 0.16, x + 0.24, y + 0.24, d, colour);
          k.of("metal");
        }
      }
      for (const d of [at(0.55), at(2.85)]) {
        k.box(x, d, 0, 0.8, 0.1, 1.2, C.greyDark, 0.03);
      }
      this.block(x, WEIGHTS.d, WEIGHTS.w, WEIGHTS.long, WEIGHTS.top);
    }

    // The running machines: a deck each, rails for people to hold, and an arch
    // over the front with a screen on it.
    const {d0, d1, xs, w, top} = BELTS;
    const mid = (d0 + d1) / 2;
    const long = d1 - d0;
    for (const x of xs) {
      k.of("paint").box(x, mid, 0, w, long, top - 0.03, 0x353b48, 0.05);
      k.box(x, mid, top - 0.06, w - 0.4, long - 0.1, 0.05, 0x20242d, 0);
      k.box(x, d1 - 0.25, BELTS.screen - 0.6, 2.8, 0.26, 1.2, 0x353b48, 0.08);
    }
    for (const x of [-6.86, -2.3, 2.3, 6.86]) {
      k.of("metal").box(
        x,
        mid + 1.6,
        1.35,
        0.14,
        long - 3.2,
        0.14,
        C.grey,
        0.06,
      );
      k.box(x, mid - 0.1, 0, 0.14, 0.14, 1.4, C.grey, 0.04);
      k.box(x, d1 - 0.25, 0, 0.2, 0.2, BELTS.screen, C.greyDark, 0.04);
      k.of("paint").box(x, mid, 0, 0.3, long, 0.42, 0x4a5264, 0.06);
      this.block(x, mid, 0.3, long, 0.42);
      this.block(x, mid + 1.6, 0.16, long - 3.2, 1.49);
    }
    k.of("metal").box(
      0,
      d1 - 0.25,
      BELTS.screen - 0.1,
      13.9,
      0.14,
      0.2,
      C.greyDark,
      0.05,
    );

    // A sign that everybody has walked straight past.
    for (const side of [-1, 1]) {
      const board = new THREE.BoxGeometry(0.7, 1.05, 0.05);
      board.rotateX(side * 0.24);
      board.translate(6.3, this.lift + 0.5, -(at(24.1) - side * 0.13));
      k.of("gloss").add(board, C.yellow);
    }
    k.ball(6.3, at(23.86), 0.55, 0.14, 0.2, 0.05, C.blue);
    this.block(6.3, at(24.1), 0.7, 0.5, 1);

    this.towels(k);
    this.crag(k);

    for (const x of THROWERS.xs) {
      const {d, top: high} = THROWERS;
      k.of("gloss").box(x, d, 0, 1.7, 1.5, high - 0.45, C.blue, 0.16);
      k.cylinder(x, d, high - 0.47, 0.5, 0.45, C.greyDark, 0.92);
      k.box(x, d - 0.74, 0.35, 1.1, 0.08, 1, C.yellow, 0.04);
      for (let i = 0; i < 3; i++) {
        k.of("paint").box(x, d - 0.79, 0.52 + i * 0.26, 0.8, 0.04, 0.1, C.ink);
      }
      this.block(x, d, 1.7, 1.5, high);
    }

    // And some that are keeping still, in the corner by the way out.
    for (const [x, along, r, colour] of [
      [6, 59.4, 0.85, C.pink],
      [4.6, 59.9, 0.6, C.teal],
    ]) {
      k.of("gloss").ball(x, at(along), r, r, r, r, colour);
      this.block(x, at(along), r * 1.5, r * 1.5, r * 1.9);
    }
  }

  private towels(k: Kit): void {
    const {rows, gap, long, thick} = TOWELS;
    const {half} = HOUSE;
    const pairs = [
      [C.pink, 0xf6d3d8],
      [C.teal, 0xbfe6e2],
      [C.yellow, 0xfbeec2],
      [C.purple, 0xdccdf0],
    ];
    let n = 0;
    for (const {x, d} of rows) {
      for (const [from, to] of [
        [-half, x - gap / 2],
        [x + gap / 2, half],
      ]) {
        this.block((from + to) / 2, d, to - from, long, thick);
        this.solids[this.solids.length - 1].prickly = true;
        const count = Math.max(1, Math.round((to - from) / 2.3));
        const w = (to - from) / count;
        for (let i = 0; i < count; i++) {
          this.towel(k, from + (i + 0.5) * w, d, w - 0.08, pairs[n % 4], n);
          n++;
        }
      }
    }
  }

  /** Stripes, a fringe, and far too many prickles. */
  private towel(
    k: Kit,
    x: number,
    d: number,
    w: number,
    [colour, pale]: ReadonlyArray<number>,
    n: number,
  ): void {
    const {long, thick} = TOWELS;
    k.of("wool").box(x, d, 0, w, long - 0.16, thick - 0.03, colour, 0.05);
    for (const off of [-0.4, 0, 0.4]) {
      k.box(x, d + off, 0.01, w + 0.01, 0.16, thick - 0.03, pale, 0.03);
    }
    const tufts = Math.round(w / 0.22);
    for (let i = 0; i < tufts; i++) {
      for (const end of [-1, 1]) {
        const at = x - w / 2 + ((i + 0.5) * w) / tufts;
        k.box(at, d + end * (long / 2 - 0.04), 0, 0.07, 0.16, 0.05, pale, 0);
      }
    }
    // The towel's own colour: it is the towel that has gone prickly.
    k.of("paint");
    const across = Math.round(w / 0.36);
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < 4; j++) {
        const own = n * 31 + i * 7 + j * 3;
        const prickle = new THREE.ConeGeometry(0.055, 0.3, 5, 1, true);
        prickle.translate(0, 0.15, 0);
        prickle.rotateX(Math.sin(own * 2.1) * 0.4);
        prickle.rotateZ(Math.cos(own * 3.3) * 0.4);
        prickle.translate(
          x - w / 2 + ((i + (j % 2 ? 0.7 : 0.3)) * w) / across,
          this.lift + thick - 0.05,
          -(d - long / 2 + ((j + 0.5) * long) / 4),
        );
        k.add(prickle, colour);
      }
    }
  }

  private crag(room: Kit): void {
    const k = new Kit(this.lift);
    const {d0, d1, mid, top, low, high} = CRAG;
    const d = (d0 + d1) / 2;
    const deep = d1 - d0;
    const half = HOUSE.half;
    const stone = 0x8b8f99;
    const panel = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      climbs: boolean,
    ): void => {
      const s = solid(
        (x0 + x1) / 2,
        d,
        x1 - x0,
        deep,
        this.lift + y0,
        this.lift + y1,
      );
      s.climbs = climbs;
      s.rock = true;
      this.solids.push(s);
      // Paler where there is nothing to hold.
      k.of("plaster").box(
        (x0 + x1) / 2,
        d,
        y0,
        x1 - x0 - 0.03,
        deep,
        y1 - y0 - 0.03,
        climbs ? stone : 0xc9ccd2,
        0.05,
      );
    };
    for (const [from, to, y0, y1] of [
      [low.x0, low.x1, 0, mid],
      [high.x0, high.x1, mid, top],
    ]) {
      if (from > -half) {
        panel(-half, from, y0, y1, false);
      }
      panel(from, to, y0, y1, true);
      panel(to, half, y0, y1, false);
    }
    k.of("wood").box(0, d, top - 0.02, 14, deep + 0.1, 0.06, C.wood, 0.02);

    // Holds. Every one is a bit different, and none is where the next would be
    // if somebody had measured it.
    const colours = [
      C.red,
      C.yellow,
      C.green,
      C.blue,
      C.orange,
      C.purple,
      C.pink,
    ];
    const hold = (n: number, x: number, y: number, face: number): void => {
      const wide = 0.17 + 0.07 * Math.sin(n * 2.3);
      const tall = 0.12 + 0.04 * Math.sin(n * 3.9);
      k.of("gloss").ball(
        x,
        face,
        y,
        wide,
        tall,
        0.13,
        colours[n % colours.length],
        9,
      );
    };
    let n = 0;
    const cover = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      face: number,
    ): void => {
      const rows = Math.round((y1 - y0) / 0.62);
      const across = Math.round((x1 - x0) / 0.8);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < across; c++) {
          n++;
          hold(
            n,
            x0 +
              (c + (r % 2 ? 0.7 : 0.3)) * ((x1 - x0) / across) +
              Math.sin(n * 5.1) * 0.12,
            y0 + (r + 0.5) * ((y1 - y0) / rows) + Math.sin(n * 7.7) * 0.1,
            face,
          );
        }
      }
    };
    cover(low.x0 + 0.1, low.x1 - 0.1, 0.1, mid, d0);
    cover(high.x0 + 0.1, high.x1 - 0.1, mid, top - 0.1, d0);
    cover(-half + 0.2, half - 0.2, 0.3, top - 0.1, d1);

    this.cliff = k.mesh(this.fade.material);
    this.group.add(this.cliff);

    // Something soft to come down on, both sides.
    room.of("cloth");
    room.box(0, d0 - 0.75, 0, 13.8, 1.4, 0.12, C.blue, 0.05);
    room.box(0, d1 + 0.95, 0, 13.8, 1.8, 0.12, C.red, 0.05);
    this.block(0, d0 - 0.75, 13.8, 1.4, 0.12);
    this.block(0, d1 + 0.95, 13.8, 1.8, 0.12);
  }

  private teaRoom(k: Kit): void {
    const at = (along: number): number => TEA_ROOM.d0 + along;
    const cup = (x: number, d: number, y: number, colour: number): void => {
      k.of("gloss").cylinder(x, d, y, 0.34, 0.04, C.white, 0.42);
      k.cylinder(x, d, y + 0.04, 0.17, 0.3, colour, 0.25);
      k.cylinder(x, d, y + 0.335, 0.21, 0.01, 0x4a2811);
      const ear = new THREE.TorusGeometry(0.1, 0.03, 6, 14);
      ear.translate(x + 0.28, this.lift + y + 0.2, -d);
      k.add(ear, colour);
    };
    const pot = (
      x: number,
      d: number,
      y: number,
      r: number,
      colour: number,
    ): void => {
      k.of("gloss").ball(x, d, y + r * 0.85, r, r * 0.85, r, colour);
      k.cylinder(x, d, y + r * 1.62, r * 0.42, r * 0.14, C.cream, r * 0.34);
      k.ball(x, d, y + r * 1.86, r * 0.14, r * 0.14, r * 0.14, C.gold);
      const spout = new THREE.CylinderGeometry(r * 0.1, r * 0.22, r, 14);
      spout.rotateZ(0.85);
      spout.translate(x - r * 1.15, this.lift + y + r, -d);
      k.add(spout, colour);
      const handle = new THREE.TorusGeometry(r * 0.5, r * 0.1, 8, 24);
      handle.translate(x + r * 1.05, this.lift + y + r * 0.9, -d);
      k.add(handle, colour);
    };

    const m = new Kit(this.lift);
    for (const {x, d, r, high, drink, turn} of MUGS) {
      const {mug} = CAFE;
      m.of("gloss").cylinder(x, d, 0, r * 0.86, high - 0.06, mug, r * 0.96);
      const rim = new THREE.TorusGeometry(r * 0.94, 0.07, 8, 40);
      rim.rotateX(Math.PI / 2);
      rim.translate(x, this.lift + high - 0.05, -d);
      m.add(rim, mug);
      m.cylinder(x, d, high - 0.07, r * 0.9, 0.03, CAFE[drink]);
      const ear = new THREE.TorusGeometry(high * 0.27, 0.1, 8, 20, Math.PI);
      ear.rotateZ(-Math.PI / 2);
      ear.translate(r * 0.9, this.lift + high * 0.52, 0);
      ear.rotateY(turn);
      ear.translate(x, 0, -d);
      m.add(ear, mug);
      // As near as boxes come to round.
      for (const [w, long] of [
        [0.96, 0.38],
        [0.68, 0.68],
        [0.38, 0.96],
      ]) {
        this.block(x, d, w * r * 2, long * r * 2, high - 0.1);
        this.solids[this.solids.length - 1].faint = true;
      }
    }
    const ghost = surface();
    ghost.transparent = true;
    ghost.opacity = CAFE.ghost;
    // After the shading on the floor, and before the steam.
    const mugs = m.mesh(ghost, false);
    mugs.renderOrder = 4;
    this.built[ROOMS.findIndex(r => r.d0 === TEA_ROOM.d0)].add(mugs);

    // Nobody has cleared up. All of it is small enough to walk through, and
    // some of it is a pale thing on a pale floor, like everything else here.
    const lying = (
      geo: THREE.BufferGeometry,
      x: number,
      along: number,
      turn: number,
      colour: number,
    ): void => {
      geo.rotateY(turn);
      geo.translate(x, this.lift, -(TEA_ROOM.d0 + along));
      k.add(geo, colour);
    };
    LITTER.forEach(([what, x, along], i) => {
      const turn = i * 2.4;
      if (what === "spoon") {
        k.of("metal");
        const stem = new THREE.CylinderGeometry(0.035, 0.05, 0.9, 7);
        stem.rotateZ(Math.PI / 2);
        stem.translate(0.5, 0.06, 0);
        lying(stem, x, along, turn, C.grey);
        const bowl = new THREE.SphereGeometry(1, 14, 8);
        bowl.scale(0.25, 0.06, 0.17);
        bowl.translate(-0.1, 0.07, 0);
        lying(bowl, x, along, turn, C.grey);
      } else if (what === "bag") {
        k.of("cloth");
        const bag = roundBox(0.5, 0.13, 0.42, 0.06);
        bag.translate(0, 0.08, 0);
        lying(bag, x, along, turn, 0xb98a58);
        const string = new THREE.TorusGeometry(0.34, 0.018, 5, 14, 2.2);
        string.rotateX(Math.PI / 2);
        string.translate(0.5, 0.03, 0.2);
        lying(string, x, along, turn, C.white);
        const label = new THREE.BoxGeometry(0.2, 0.02, 0.2);
        label.translate(0.32, 0.03, 0.55);
        lying(label, x, along, turn, i % 2 ? C.red : C.green);
      } else if (what === "biscuit") {
        k.of("wool");
        const bitten = new THREE.CylinderGeometry(0.3, 0.3, 0.09, 18, 1);
        bitten.translate(0, 0.055, 0);
        lying(bitten, x, along, turn, 0xb87a3c);
        for (let n = 0; n < 5; n++) {
          const crumb = new THREE.SphereGeometry(0.03 + (n % 3) * 0.012, 6, 4);
          crumb.translate(0.38 + n * 0.09, 0.03, Math.sin(n * 2.4) * 0.22);
          lying(crumb, x, along, turn, 0xb87a3c);
        }
      } else {
        k.of("paint");
        for (let n = 0; n < 4; n++) {
          const lump = roundBox(0.16, 0.16, 0.16, 0.03);
          lump.rotateY(n * 1.3);
          lump.translate(Math.cos(n * 2.4) * 0.12 * n, 0.09, n * 0.13);
          lying(lump, x, along, turn, C.white);
        }
      }
    });

    // Tables on one leg, too high to jump on and plenty high to go under.
    TEA_ROOM.tables.forEach(({x, d}, i) => {
      k.of("wood").cylinder(x, d, 0, 0.62, 0.1, C.woodDark, 0.5);
      k.cylinder(x, d, 0.1, 0.13, 2.3, C.woodDark);
      k.cylinder(x, d, 2.4, 1.5, 0.12, C.woodLight);
      k.of("cloth").cylinder(x, d, 2.52, 1.2, 0.02, i ? C.teal : C.red);
      pot(x - 0.1, d + 0.3, 2.54, 0.46, i ? C.blue : C.pink);
      cup(x + 0.8, d - 0.35, 2.54, C.yellow);
      cup(x - 0.75, d - 0.5, 2.54, C.green);
      this.block(x, d, 0.5, 0.5, 2.4);
      this.block(x, d, 2.3, 2.3, 2.54, 2.4);
    });

    // The counter, with the machine that makes all the noise.
    const [from, to] = [at(8.2), at(13)];
    const mid = (from + to) / 2;
    k.of("wood").box(-6.35, mid, 0, 1.2, to - from, 2.7, 0x6b4426, 0.05);
    k.of("tile").box(-6.3, mid, 2.7, 1.4, to - from + 0.2, 0.16, C.cream, 0.04);
    for (let i = 0; i < 4; i++) {
      const d = from + ((i + 0.5) * (to - from)) / 4;
      k.of("wood").box(-5.73, d, 0.3, 0.06, 1, 2.1, 0x835734, 0.02);
    }
    this.block(-6.35, mid, 1.3, to - from + 0.1, 2.86);
    k.of("metal").box(-6.4, at(11.6), 2.86, 1, 1.9, 1.3, C.grey, 0.12);
    k.of("gloss").box(-5.88, at(11.6), 3.7, 0.1, 1.7, 0.36, C.red, 0.04);
    for (const off of [-0.45, 0.45]) {
      k.of("metal").cylinder(-5.8, at(11.6) + off, 3.4, 0.1, 0.24, C.greyDark);
      cup(-5.8, at(11.6) + off, 2.87, C.white);
    }
    pot(-6.3, at(9.2), 2.86, 0.42, C.teal);

    // Shelves of tea in tins on the other side.
    for (const [row, y] of [3, 4.1].entries()) {
      k.of("wood").box(6.6, at(10.6), y, 0.75, 4.4, 0.1, C.woodDark, 0.02);
      for (let i = 0; i < 6; i++) {
        const colour = [C.green, C.gold, C.red, C.blue, C.purple, C.orange][
          (i + row * 2) % 6
        ];
        const d = at(8.8 + i * 0.72);
        const h = 0.6 + 0.14 * ((i * 5 + row) % 3);
        k.of("gloss").box(6.62, d, y + 0.1, 0.46, 0.5, h, colour, 0.05);
        k.box(6.4, d, y + 0.24, 0.06, 0.34, 0.24, C.cream, 0.01);
      }
    }

    // A pot for somebody very thirsty, and sacks of beans.
    pot(POT.x, POT.d, 0, 0.85, C.purple);
    this.block(POT.x, POT.d, POT.w, POT.w, POT.top);
    for (const [x, along, r] of [
      [-6, 28.7, 0.75],
      [-4.7, 29, 0.6],
    ]) {
      k.of("cloth").ball(x, at(along), r * 0.8, r, r * 0.9, r, 0xb08a58);
      k.cylinder(x, at(along), r * 1.45, r * 0.45, 0.3, 0xb08a58, r * 0.7);
      k.of("paint").ball(
        x,
        at(along),
        r * 1.45 + 0.27,
        r * 0.6,
        0.1,
        r * 0.6,
        0x3b2110,
      );
      this.block(x, at(along), r * 1.6, r * 1.6, r * 1.9);
    }
  }

  /** Milk, blocks, and somebody who is not as good at being quiet as the last
   *  person in bed. */
  private nursery(k: Kit): void {
    const at = (along: number): number => NURSERY.d0 + along;
    const {blocks, drawers} = NURSERY;

    // The bottles it came out of, on their sides at the top of each spill.
    const bottle = (x: number, along: number, turn: number): void => {
      const lie = (
        geo: THREE.BufferGeometry,
        off: number,
        colour: number,
      ): void => {
        geo.rotateZ(Math.PI / 2);
        geo.translate(off, 0.3, 0);
        geo.rotateY(turn);
        geo.translate(x, this.lift, -at(along));
        k.add(geo, colour);
      };
      k.of("gloss");
      lie(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 20), 0, 0xd9ecf5);
      lie(new THREE.CylinderGeometry(0.305, 0.305, 0.3, 20), 0.28, C.white);
      lie(new THREE.CylinderGeometry(0.33, 0.33, 0.2, 20), -0.52, C.pink);
      lie(new THREE.SphereGeometry(0.2, 16, 12), -0.68, 0xe9b98a);
      lie(new THREE.SphereGeometry(0.09, 12, 8), -0.88, 0xe9b98a);
      this.block(x, at(along), 1, 0.9, 0.55);
    };
    bottle(-6.1, 2.6, 2.5);
    bottle(5.8, 6.5, 0.4);
    bottle(-6, 10.6, 3.6);

    // The mat, in squares, with a border it is not to crawl over.
    const {d0, d1, half} = PLAY_MAT;
    const long = d1 - d0;
    const mid = (d0 + d1) / 2;
    k.of("cloth").box(0, mid, 0, half * 2 + 2, long + 1.4, 0.03, C.white, 0);
    const soft = [0x9ad3b4, 0xf7d98a, 0xf2a7b3, 0x9cc4ec, 0xc9b1e6];
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 4; j++) {
        const w = (half * 2 + 1.4) / 5;
        const deep = (long + 0.8) / 4;
        k.box(
          (i - 2) * w,
          d0 - 0.4 + (j + 0.5) * deep,
          0.01,
          w - 0.06,
          deep - 0.06,
          0.04,
          soft[(i + j * 2) % 5],
          0,
        );
      }
    }

    // A cot, on the left, with nobody in it.
    const cot = {x: -6.05, d: at(10.2 + 8), w: 1.7, long: 3.6};
    k.of("paint").box(cot.x, cot.d, 0.6, cot.w, cot.long, 0.14, C.white, 0.04);
    k.of("cloth").box(
      cot.x,
      cot.d,
      0.74,
      cot.w - 0.2,
      cot.long - 0.2,
      0.3,
      0xf7eef0,
      0.12,
    );
    k.box(cot.x, cot.d - 0.6, 0.98, cot.w - 0.16, 2, 0.14, 0x9cc4ec, 0.06);
    k.box(cot.x, cot.d + 1.3, 1, 1.1, 0.6, 0.2, C.white, 0.09);
    k.of("paint");
    for (const side of [-1, 1]) {
      const x = cot.x + (side * cot.w) / 2;
      k.box(x, cot.d, 2.1, 0.12, cot.long, 0.14, C.white, 0.05);
      for (let i = 0; i <= 10; i++) {
        const d = cot.d + (i / 10 - 0.5) * cot.long;
        k.cylinder(x, d, i % 10 ? 0.6 : 0, i % 10 ? 0.045 : 0.09, 1.6, C.white);
      }
    }
    for (const end of [-1, 1]) {
      const d = cot.d + (end * cot.long) / 2;
      k.box(cot.x, d, 0, cot.w + 0.1, 0.14, 2.5, C.white, 0.06);
    }
    this.block(cot.x, cot.d, cot.w + 0.1, cot.long + 0.14, 2.3);

    // A teddy as big as the baby, sitting against the other wall.
    const [tx, td] = [6, at(18.6)];
    const fur = 0xb98450;
    k.of("wool").ball(tx, td, 0.9, 0.85, 0.95, 0.85, fur);
    k.ball(tx - 0.35, td, 0.85, 0.6, 0.65, 0.6, 0xe2bd8b);
    k.ball(tx - 0.05, td, 2.25, 0.68, 0.64, 0.66, fur);
    k.ball(tx - 0.6, td, 2.12, 0.28, 0.24, 0.28, 0xe2bd8b);
    k.of("gloss").ball(tx - 0.86, td, 2.2, 0.08, 0.08, 0.11, C.ink);
    for (const side of [-1, 1]) {
      k.ball(tx - 0.62, td + side * 0.26, 2.42, 0.06, 0.08, 0.08, C.ink);
      k.of("wool").ball(tx, td + side * 0.52, 2.78, 0.16, 0.25, 0.25, fur);
      k.ball(tx - 0.3, td + side * 0.8, 1.3, 0.55, 0.26, 0.28, fur);
      k.ball(tx - 0.75, td + side * 0.55, 0.32, 0.6, 0.32, 0.34, fur);
      k.ball(tx - 1.3, td + side * 0.55, 0.36, 0.14, 0.3, 0.27, 0xe2bd8b);
      k.of("gloss");
    }
    k.of("cloth").ball(tx - 0.62, td, 1.62, 0.12, 0.34, 0.2, C.red);
    this.block(tx + 0.05, td, 1.7, 2, 2.7);

    // Rings on a stick, and a drum, out of the way of the baby and the milk.
    const rings = [C.red, C.orange, C.yellow, C.green, C.blue];
    const stack = {x: 6.1, d: at(14.6)};
    k.of("wood").cylinder(stack.x, stack.d, 0, 0.7, 0.14, C.woodLight);
    k.cylinder(stack.x, stack.d, 0.1, 0.1, 1.6, C.woodLight);
    rings.forEach((colour, i) => {
      const ring = new THREE.TorusGeometry(0.46 - i * 0.05, 0.15, 10, 26);
      ring.rotateX(Math.PI / 2);
      ring.translate(stack.x, this.lift + 0.29 + i * 0.27, -stack.d);
      k.of("gloss").add(ring, colour);
    });
    this.block(stack.x, stack.d, 1.2, 1.2, 1.6);
    k.of("gloss").cylinder(-6.1, at(14.4), 0, 0.62, 0.8, C.red);
    k.cylinder(-6.1, at(14.4), 0.8, 0.64, 0.07, C.white);
    k.cylinder(-6.1, at(14.4), 0, 0.65, 0.08, C.gold);
    this.block(-6.1, at(14.4), 1.2, 1.2, 0.87);

    // The blocks: as tall as they need to be, in one and in two.
    const face = (
      letter: string,
      x: number,
      d: number,
      y: number,
      size: number,
      colour: number,
    ): void => {
      // Drawn in bars, in a square of five by five.
      k.of("paint");
      LETTERS[letter].forEach((row, r) => {
        [...row].forEach((dot, c) => {
          if (dot === "#") {
            const u = size / 5;
            const up = y + (4 - r) * u;
            k.box(x + (c - 2) * u, d, up, u, 0.06, u, colour, 0);
          }
        });
      });
    };
    const cube = (
      letter: string,
      x: number,
      d: number,
      y: number,
      w: number,
      h: number,
      colour: number,
    ): void => {
      k.of("wood").box(x, d, y, w, 2.2, h, C.woodLight, 0.1);
      k.of("paint").box(x, d - 1.1, y + 0.12, w - 0.3, 0.06, h - 0.24, colour);
      k.box(x, d - 1.12, y + 0.22, w - 0.5, 0.06, h - 0.44, C.cream);
      face(letter, x, d - 1.14, y + h / 2 - 0.4, 0.8, colour);
    };
    const [first, second] = blocks;
    cube("C", first.x, first.d, 0, first.w, first.top, C.red);
    cube("A", second.x, second.d, 0, second.w, 1.35, C.blue);
    cube("T", second.x, second.d, 1.35, second.w - 0.1, 1.35, C.green);
    for (const {x, d, w, top} of blocks) {
      this.block(x, d, w, 2.2, top);
    }
    // One that fell off, and is no use to anybody.
    const loose = roundBox(0.7, 0.7, 0.7, 0.06);
    loose.rotateY(0.5);
    loose.translate(-4.6, this.lift + 0.35, -at(25.2));
    k.of("wood").add(loose, C.yellow);
    this.block(-4.6, at(25.2), 0.85, 0.85, 0.7);

    // The mobile they hang from: two rails, up out of the way.
    for (const {d} of NURSERY.dangles) {
      k.of("paint").box(0, d, 9.7, 9, 0.16, 0.16, C.white, 0.05);
    }
    k.box(0, at(28.75), 9.86, 0.16, 3.2, 0.16, C.white, 0.05);

    // The drawers, with everything on top that a baby needs.
    const deep = drawers.d1 - drawers.d0;
    const dm = (drawers.d0 + drawers.d1) / 2;
    const wide = HOUSE.half * 2;
    k.of("paint").box(0, dm, 0, wide, deep, drawers.top, 0xf7eef0, 0.04);
    for (let i = 0; i < 5; i++) {
      for (let row = 0; row < 3; row++) {
        const x = -5.6 + i * 2.8;
        const y = 0.25 + row * 1.36;
        const front = drawers.d0;
        k.of("paint").box(
          x,
          front,
          y,
          2.56,
          0.1,
          1.2,
          soft[(i + row * 2) % 5],
          0.05,
        );
        k.of("gloss").ball(x, front - 0.1, y + 0.6, 0.13, 0.1, 0.13, C.gold);
      }
    }
    this.block(0, dm, wide, deep, drawers.top);
    const on = drawers.top;
    for (let i = 0; i < 4; i++) {
      k.of("cloth").box(5.7, dm, on + i * 0.2, 1.3, 1, 0.19, C.white, 0.08);
    }
    this.block(5.7, dm, 1.3, 1, on + 0.8, on);
    k.of("gloss").cylinder(-5.9, dm, on, 0.4, 0.14, C.teal);
    k.cylinder(-5.9, dm, on + 0.1, 0.07, 0.7, C.teal);
    k.of("cloth").cylinder(-5.9, dm, on + 0.7, 0.62, 0.7, 0xfff1c4, 0.4);
    this.block(-5.9, dm, 0.8, 0.8, on + 1.4, on);

    // What the bars of the xylophone lie on.
    for (const [side, slope] of [
      [-1, 0.13],
      [1, -0.13],
    ]) {
      const rail = roundBox(XYLO.pitch * 8.2, 0.09, 0.14, 0.03);
      rail.rotateY(slope * 0.6);
      rail.translate(XYLO.x, this.lift + 0.055, -XYLO.d - side * 0.4);
      k.of("wood").add(rail, C.woodLight, true);
    }

    // The whale that blows the bubbles.
    const sea = 0x4b8fd6;
    const {x: wx, d: wd} = WHALE;
    k.of("gloss").ball(wx, wd, 0.5, 0.68, 0.52, 0.85, sea);
    k.ball(wx, wd - 0.08, 0.32, 0.6, 0.34, 0.8, 0xdcebf8);
    k.ball(wx, wd + 0.82, 0.68, 0.16, 0.2, 0.32, sea);
    for (const side of [-1, 1]) {
      k.ball(wx + side * 0.24, wd + 1.08, 0.94, 0.3, 0.09, 0.19, sea);
      k.ball(wx + side * 0.68, wd - 0.1, 0.3, 0.26, 0.07, 0.18, sea);
      k.ball(wx + side * 0.42, wd - 0.66, 0.6, 0.09, 0.11, 0.07, C.ink);
      k.ball(wx + side * 0.43, wd - 0.72, 0.64, 0.03, 0.035, 0.02, C.white);
    }
    k.cylinder(wx, wd, 0.96, 0.16, 0.12, C.yellow, 0.21);
    this.block(wx, wd, 1.2, 1.7, 1);

    // Something soft to come down on.
    k.of("wool").cylinder(-1, at(34.7), 0, 1.15, 0.05, 0xf2a7b3);
  }

  private catCorner(k: Kit): void {
    k.of("wool").cylinder(0, FEEDER_D, 0, 3, 0.03, C.teal);
    k.cylinder(0, FEEDER_D, 0.01, 2.6, 0.04, 0x8bd6d0);

    // A scratching post with a shelf on it, on each side.
    for (const side of [-1, 1]) {
      const x = side * 5.4;
      k.box(x, FEEDER_D + 1, 0, 2, 2, 0.25, C.purple, 0.08);
      for (let i = 0; i < 9; i++) {
        k.cylinder(
          x,
          FEEDER_D + 1,
          0.25 + i * 0.25,
          0.3,
          0.25,
          i % 2 ? 0xc9a673 : 0xb8925e,
        );
      }
      k.box(x, FEEDER_D + 1, 2.5, 1.9, 1.7, 0.25, C.purple, 0.1);
      this.block(x, FEEDER_D + 1, 2, 2, 0.25);
      this.block(x, FEEDER_D + 1, 0.7, 0.7, 2.5);
      this.block(x, FEEDER_D + 1, 1.9, 1.7, 2.75, 2.5);
    }
  }

  // ---- every frame --------------------------------------------------------

  /** `d` is how far through the house the cat is. */
  render(
    time: number,
    dt: number,
    d: number,
    eye: Vec3Like,
    cat: Vec3Like,
  ): void {
    // Whatever is between the two of them is in the way: the walls it has come
    // through, and, seen from in front, the ones it has not.
    const from = Math.min(d + 0.4, -eye.z - 0.6);
    const to = Math.max(d + 0.4, -eye.z + 0.6);
    this.fade.setFocus(eye, cat, CAMERA.clearRadius);
    for (const titles of this.letterings) {
      titles.setFocus(eye, cat, CAMERA.clearRadius);
    }
    for (const wall of this.doorWalls) {
      const want = wall.d > from && wall.d < to ? 0 : 1;
      const step = dt / HOUSE.wallFade;
      wall.shown = Math.max(
        0,
        Math.min(1, wall.shown + Math.sign(want - wall.shown) * step),
      );
      wall.material.opacity = wall.shown;
      wall.material.depthWrite = wall.shown > 0.99;
    }
    this.wet.value = time;

    this.look(eye);
    ROOMS.forEach((room, i) => {
      const seen = this.sees(room.d0, room.d1);
      this.built[i].visible = seen;
      const between = room.d1 > from - 1 && room.d0 < to + 1;
      this.furniture[i].material = between ? this.fade.material : this.solid;
      if (room.d0 === TV_ROOM.d0) {
        this.furniture[i].visible = !this.pastScreen(d, eye);
      }
      // The wall at the far end of the room, seen from either side.
      const wall = this.doorWalls[i];
      if (wall) {
        const shown = wall.shown > 0.01;
        wall.mesh.visible =
          shown && (seen || this.sees(room.d1, ROOMS[i + 1].d1));
      }
    });
    this.molten.visible = this.sees(LAVA.d0, LAVA.d1);
    // As with the television: the cat is down off it and the camera is not
    // over yet, and there are balls coming.
    const over = CRAG.d1 + 0.7;
    this.cliff!.visible =
      this.sees(CRAG.d0, CRAG.d1) && !(d > over && -eye.z < over);
    for (const {mesh, d0, d1} of this.asides) {
      const past = d1 + 0.5;
      mesh.visible = this.sees(d0, d1) && !(d > past && -eye.z < past);
      mesh.material =
        d1 > from - 1 && d0 < to + 1 ? this.fade.material : this.solid;
    }
  }

  /** How far each way can be seen: past there, no two doorways line up. */
  private readonly view = {from: -Infinity, to: Infinity};

  /**
   * Looks through the doorways from here, each one narrowing what can be seen
   * through the next. The walls have no other way through them and are too
   * tall to see over, so once nothing is left the rooms beyond are not drawn.
   */
  private look(eye: Vec3Like): void {
    const here = -eye.z;
    const half = HOUSE.doorWidth / 2;
    for (const way of [1, -1]) {
      let end = Infinity;
      let [x0, x1, y0, y1] = [-Infinity, Infinity, -Infinity, Infinity];
      const walls = way > 0 ? this.doorWalls : [...this.doorWalls].reverse();
      for (const wall of walls) {
        // The nearer face of it, where the opening looks biggest.
        const far = (wall.d - here) * way - HOUSE.wallThick / 2;
        if (far < 0.2 || wall.shown < 1) {
          continue;
        }
        x0 = Math.max(x0, (wall.x - half - eye.x) / far);
        x1 = Math.min(x1, (wall.x + half - eye.x) / far);
        y0 = Math.max(y0, (wall.base - eye.y) / far);
        y1 = Math.min(y1, (wall.base + HOUSE.doorHeight - eye.y) / far);
        if (x0 >= x1 || y0 >= y1 || far > HOUSE.fogFar) {
          end = far;
          break;
        }
      }
      if (way > 0) {
        this.view.to = here + end;
      } else {
        this.view.from = here - end;
      }
    }
  }

  /** How high the lava has got. */
  flood(level: number): void {
    this.molten.position.y = level;
  }

  /** Whether anything from here to here might be in the shot. */
  sees(d0: number, d1 = d0): boolean {
    return d1 > this.view.from && d0 < this.view.to;
  }

  /** The back wall of the TV room is all television, far too big to see round.
   *  Once the cat is through the door and the camera is not, out it goes. */
  pastScreen(d: number, eye: Vec3Like): boolean {
    return d > TV_ROOM.d1 + 0.2 && -eye.z < TV_ROOM.d1 + 0.2;
  }

  /** How high the bare floor is here. The steps are furniture. */
  static floorAt(d: number): number {
    if (d > LAVA.d0 && d < LAVA.d1) {
      return LAVA.bed;
    }
    const floors = [
      [LIBRARY.d0, EAVES],
      [GYM.d0, LOFT],
      [QUIET_ROOM.d0, TOP],
      [ATTIC.d0, UPSTAIRS],
    ];
    return floors.find(([from]) => d >= from)?.[1] ?? 0;
  }

  /** How high the stairs have got to by here. */
  static stepTop(d: number): number {
    const flight = [...FLIGHTS].reverse().find(f => d >= f.d0) ?? STAIRS;
    const {first, deep, count, rise, base} = flight;
    const n = Math.floor((d - first) / deep) + 1;
    return base + Math.max(0, Math.min(count, n)) * rise;
  }

  /** As far as the camera can go without backing through an end wall. The
   *  near end has none, so there it only has to see the bed. */
  static clampEye(d: number): number {
    return Math.max(-7, Math.min(LAST_D + 0.2, d));
  }

  static clampD(d: number): number {
    return Math.max(FIRST_D, Math.min(LAST_D, d));
  }
}
