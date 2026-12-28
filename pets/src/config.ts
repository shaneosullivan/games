/** Every number worth turning, in one place. Lengths are in units, of which a
 *  Labrador is about one long; times are in seconds. */

export const STATIONS = ["bath", "dry", "cut", "dress"] as const;
export type StationId = (typeof STATIONS)[number];

/** Where each station is along the shop. */
export const PLACE: Record<StationId, number> = {
  bath: -6.45,
  dry: -2.15,
  cut: 2.15,
  dress: 6.45,
};

export const SHOP = {
  /** Side walls, back wall, front wall, ceiling. */
  half: 9.2,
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
  dry: SHOP.table,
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
  /** Down under the table, which turns to glass. */
  low: -0.8,
  /** The lowest it goes, and the most it then widens to see all of the dog. */
  floor: 0.24,
  widest: 1.9,
  /** Straight down on its back; or as near as makes no difference, since from
   *  exactly overhead there is no telling which way up the picture goes. */
  high: 1.5,
  /** In the bath: over the side of the tub, and under the shower. Any higher
   *  and the shower goes up out of the way. A bucket has to stay. */
  bath: [0.13, 0.42],
  /** How far it keeps from the ceiling. */
  under: 0.35,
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
  shaved: 0.001,
  /** Shorter than this and the skin begins to show. */
  bare: 0.0085,
  /** As short as it ever is by nature: any shorter and pink shows through. */
  sleek: 0.0088,
  longest: 0.24,
  /** Close to the eyes and nose nothing grows long. */
  bald: 0.16,
} as const;

/** A dog made into a model for other apps, with its fur in it. */
export const BAKE = {
  /** How many layers of fur there are over the skin. Each is another hundred or
   *  two kilobytes, and a dog on a good tablet has eighteen. */
  layers: 14,
  /** How wide the picture of its coat is, and how many dots go between one
   *  piece of it and the next. */
  picture: 2048,
  apart: 6,
  /** How far a bit of skin can face away from the side it is flattened on to: a
   *  cosine. Less makes fewer pieces, and stretches them more. */
  slant: 0.5,
  /** A see-through dot forgets its colour in a PNG, so none is less than this. */
  faint: 0.3,
} as const;

/** How big you can have a dog, next to its own size. */
export const GROWN = {
  choices: [
    {name: "Tiny", by: 0.5},
    {name: "Small", by: 0.75},
    {name: "Its own size", by: 1},
    {name: "Big", by: 1.25},
    // Any more, and an Irish Wolfhound would not fit in the bath.
    {name: "Giant", by: 1.5},
  ],
  /** Which of those it comes in as. */
  usual: 2,
  /** How quickly it gets there. */
  speed: 7,
  /** The side of the tub would hide a small one, so it has a step to stand on:
   *  how high, for one that was no size at all. */
  step: 0.32,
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
  grow: 0.2,
  /** How quickly hair longer than its own turns shaggy. */
  shag: 1.6,
  /** Seconds between snips, and how much of the length each takes. */
  snip: 0.2,
  bite: 0.3,
  shave: 14,
  /** The least a snip takes, or short hair would never be gone. */
  nip: 0.0016,
  dye: 6,
  /** Water and soap run, so what cleans gets a wider patch than what cuts. */
  wash: {shampoo: 1.5, scrub: 1.5, shower: 1.9},
  foam: 5,
  rinse: 3.2,
  /** How fast water gets mud off with no soap, and how much more each bit of
   *  soap takes with it. */
  plain: 0.6,
  soapy: 2.2,
  /** Scrubbing: how fast it froths up soap, and gets mud off. */
  froth: 2.6,
  scrub: 3.2,
  /** Once there is less mud than this all over, it is as good as clean, and
   *  washing anywhere gets rid of the rest: nobody can find the last speck
   *  behind an ear. And how quickly that goes. */
  nearly: 0.06,
  last: 2.5,

  /** How fast the shower gets dye out. */
  fade: 1.6,
  soak: 3,
  /** Turns, a second, for the buttons; and radians to a screen's width. */
  spin: 1.9,
  drag: 5.5,
  undo: 12,
} as const;

/** Hair swings. Each bit of it is on a spring, and leans by so many times its
 *  own length. */
export const SWING = {
  /** Short hair is stiff and quick, long hair slow and floppy. */
  stiff: 300,
  floppy: 62,
  /** Low enough that it goes past where it is going, and comes back. */
  drag: 3.8,
  most: 1.8,
  /** A brush catches hair and pulls it along, until it is leaning this far.
   *  Then it slips out and springs back, and is not caught again for a bit. */
  slip: 1.55,
  tangled: 0.5,
  free: 0.22,
  /** How far a brush lifts it off the skin, too. */
  lift: 0.6,
  /** How hard each thing pushes it. */
  hand: 80,
  scrub: 130,
  drench: 45,
  dryer: 60,
  /** How much of the dog's own moving about it feels. */
  jolt: 0.75,
} as const;

/** The ropes a Hungarian sheepdog is hung with. Sizes are for a dog one unit
 *  long. */
export const ROPES = {
  /** How many places along each can bend, and how many sides it has. */
  knots: 10,
  sides: 5,
  /** How far from one to the next, and half how thick. */
  apart: 0.03,
  fat: 0.0145,
  /** How long, next to the hair it is made of; and how much longer than that
   *  the growing spray can get it. */
  long: 2.4,
  grown: 1.35,
  /** Hair shorter than this is just hair, as on its face and feet. */
  least: 0.05,
  /** How soon it gives up sticking out and hangs, and how untidily. */
  heavy: 0.5,
  stray: 0.42,
  /** Kept out of its eyes and off its nose. */
  eye: 0.088,
  nose: 0.066,
  swing: 0.05,
  /** How far either side of a collar they are pulled in, and how far out one
   *  can be and still be caught by it. */
  pinch: 0.13,
  loose: 0.13,
  /** The hair under them, next to what it would be without. */
  under: 0.4,
  /** What is left of its length when the ropes are trimmed off: a stroke of the
   *  scissors goes no shorter, and leaves it fluffy, curly and grey. Then how
   *  much each snip takes. */
  fluff: 0.42,
  /** But never so short that its face is not fluffy as well. */
  fluffy: 0.078,
  bite: 0.08,
  /** Once they are trimmed its ears are light enough to stand up. Radians. */
  perk: 1.9,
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
  {id: "peach", name: "Peach", hex: 0xffc19a},
  {id: "brown", name: "Brown", hex: 0x7a4522},
  {id: "white", name: "White", hex: 0xffffff},
  {id: "grey", name: "Grey", hex: 0x8d949c},
  {id: "black", name: "Black", hex: 0x1d1a22},
] as const;

/** One big bucketful. Seconds from when it is tapped: tipped right over, all
 *  poured out, and hanging there full again. */
export const BUCKET = {
  tip: 0.35,
  empty: 1.25,
  full: 2.4,
  wide: 0.25,
  tall: 0.42,
  /** How fast it gets each thing off, wherever it lands. */
  clean: 4.6,
  /** And how much of it splashes up underneath, out of 1. */
  under: 0.35,
  dye: 0.45,
} as const;

/** Something to eat. */
export const TREAT = {
  /** Seconds in the air, how many bites, how long each takes, and how long it
   *  jumps about for afterwards. */
  fly: 0.75,
  bites: 3,
  chew: 0.42,
  glad: 0.7,
  /** How high it is thrown, and how high the dog jumps. */
  arc: 0.28,
  jump: 0.09,
  /** How long a biscuit is, next to a dog's head. */
  size: 0.17,
  /** A dog facing further away than this turns round, as far as `turn`, or
   *  nobody would see it eat. */
  hidden: 1.35,
  turn: 0.9,
} as const;

/** Foam on the bath. Sizes are in shop units; the tub is an oval. */
export const SUDS = {
  bubbles: 260,
  wide: 0.9,
  deep: 0.62,
  size: 0.062,
  heap: 0.1,
  /** How fast each thing makes it, a second. Shampoo only makes so much: it is
   *  bubble bath that fills the tub. */
  shampoo: 0.09,
  most: 0.5,
  bath: 0.3,
  /** It takes a couple of minutes to go flat. */
  pop: 0.008,
  /** Once the tub is this full the rest goes over the side. A second or so of
   *  heaping up, and by six it is all across the floor. */
  brim: 0.9,
  spill: 0.17,
  spilt: 420,
  /** How much higher it stands in the tub by then, and how far out it runs. */
  tower: 1.1,
  floor: 0.85,
  /** How much further back it is seen from, to see the floor as well, and how
   *  much lower down is looked at. */
  back: 0.3,
  lower: 0.22,
  /** And how much steeper it looks down, over the heap at the front. */
  rise: 0.16,
  /** How fast it slides, as a share of the way it has left. */
  slide: 1.5,
} as const;

export const ALBUM = {
  /** How many photographs are kept. At about a tenth of a megabyte each, this
   *  is as much room as it is polite to take. The oldest make way. */
  most: 200,
  big: 1024,
  small: 400,
  /** How good a JPEG the one that is shared is. */
  sent: 0.8,
} as const;

export const SOUND = {
  bark: 0.4,
  snip: 0.16,
  buzz: 0.05,
  spray: 0.09,
  water: 0.1,
  splash: 0.32,
  pour: 0.16,
  dryer: 0.09,
  brush: 0.1,
  pop: 0.12,
  chime: 0.13,
  crunch: 0.3,
  gulp: 0.16,
} as const;
