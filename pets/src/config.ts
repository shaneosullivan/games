/** Every number worth turning, in one place. Lengths are in units, of which a
 *  Labrador is about one long; times are in seconds. */

export const STATIONS = ["bath", "cut", "dress"] as const;
export type StationId = (typeof STATIONS)[number];

/** Where each station is along the shop. */
export const PLACE: Record<StationId, number> = {
  bath: -4.3,
  cut: 0,
  dress: 4.3,
};

export const SHOP = {
  /** Side walls, back wall, front wall, ceiling. */
  half: 7,
  back: -2.3,
  front: 4.8,
  high: 3.5,
  /** Tops of the tables. */
  table: 0.86,
} as const;

/** How high the dog's feet are at each station. In the bath they are on the
 *  bottom of the tub, a paw's depth under the water. */
export const STAND: Record<StationId, number> = {
  bath: SHOP.table - 0.1,
  cut: SHOP.table,
  dress: SHOP.table,
};

export const CAMERA = {
  fov: 34,
  /** Wide enough to see the whole dog on a screen held upright. */
  across: 34,
  away: 3.9,
  near: 2.3,
  far: 4.6,
  /** How high up it looks at, over the table; and how far down it is tipped. */
  look: 0.52,
  tilt: 0.16,
  low: -0.12,
  high: 0.95,
  move: 1.1,
  outside: 10.5,
} as const;

/** The hair itself. */
export const FUR = {
  /** How many times the skin is drawn, most first: old tablets draw fewer. */
  layers: [18, 13, 9, 6],
  sharp: [1.5, 1.25, 1.1, 0.9],
  /** Slower than this, on average, and it draws less. */
  slow: 1 / 34,
  shaved: 0.0045,
  /** As short as it ever is by nature: any shorter and pink shows through. */
  sleek: 0.0088,
  longest: 0.24,
  /** Close to the eyes and nose nothing grows long. */
  bald: 0.16,
} as const;

/** Tools: how wide each of the three sizes reaches, and how quickly each one
 *  does what it does. Rates are per second right in the middle of it. */
export const TOOL = {
  sizes: [0.065, 0.11, 0.19],
  brush: 4.5,
  blend: 3.2,
  comb: 7,
  /** How quickly a hand picks dye up, and how thickly it lays it down. */
  pick: 5,
  smear: 9,
  dry: 1.5,
  puff: 0.8,
  grow: 0.085,
  /** Seconds between snips, and how much of the length each takes. */
  snip: 0.2,
  bite: 0.3,
  shortest: 0.012,
  shave: 14,
  dye: 6,
  foam: 3.6,
  rinse: 2.4,
  /** How fast the shower gets dye out. */
  fade: 1.6,
  soak: 3,
  /** Turns, a second, for the buttons; and radians to a screen's width. */
  spin: 1.9,
  drag: 5.5,
  undo: 12,
} as const;

/** The patterned cans: they spray whichever colour was picked last. */
export const PATTERNS = [
  {id: "spots", name: "Spots"},
  {id: "waves", name: "Waves"},
  {id: "zigzag", name: "Zigzags"},
  {id: "rainbow", name: "Rainbow"},
] as const;
export type PatternId = (typeof PATTERNS)[number]["id"];

/** The rainbow, and three more for mixing with. */
export const DYES = [
  {id: "red", name: "Red", hex: 0xf0232b},
  {id: "orange", name: "Orange", hex: 0xff7a12},
  {id: "yellow", name: "Yellow", hex: 0xffd90f},
  {id: "green", name: "Green", hex: 0x2fb83a},
  {id: "blue", name: "Blue", hex: 0x1f7cf2},
  {id: "indigo", name: "Indigo", hex: 0x4436c9},
  {id: "violet", name: "Violet", hex: 0xa23be0},
  {id: "pink", name: "Pink", hex: 0xff69b4},
  {id: "white", name: "White", hex: 0xffffff},
  {id: "black", name: "Black", hex: 0x1d1a22},
] as const;

export const SOUND = {
  bark: 0.4,
  snip: 0.16,
  buzz: 0.05,
  spray: 0.09,
  water: 0.1,
  dryer: 0.09,
  brush: 0.1,
  pop: 0.12,
  chime: 0.13,
} as const;
