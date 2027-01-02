import {LAYER} from "./render/surfaces";
import type {Voice} from "./core/carSound";
import type {Gearbox} from "./kart/physics";
import type {Plot} from "./world/frontGardens";
import type {Shed} from "./world/robinRise";
import type {ModernHouse} from "./world/modernHouses";
import type {SteelUnit} from "./world/steelUnits";
import type {ParkUnit} from "./world/commercialPark";

import type {RoadWall} from "./world/roadWalls";

// Every tunable number in the town, grouped by what it tunes.

/**
 * The way in: the Earth from space, coming nearer while the town is built, and
 * a cloud to go through at the end. See src/arrival/.
 */
export const ARRIVAL = {
  /** What it comes down on: the middle of town, ORIGIN in tools/geo.mjs. */
  lat: 51.7058,
  lon: -8.5225,
  /** The Earth's radius, metres. */
  radius: 6371e3,
  /** Metres up at the start; as near as it comes until the town is ready; and
   *  where it ends, inside the cloud. From the first, the Earth is half as wide
   *  as a screen: far off, but big enough to tell what it is. The second still
   *  has Cork harbour in view beside Kinsale's. */
  top: 34000e3,
  wait: 85e3,
  bottom: 2600,
  /** Pictures of it from up there: assets/globe.webp, and globe-stars.webp for
   *  all round it, this many times as wide as the shorter side of the screen.
   *  On a phone or a tablet they are all there is. They come up to `closest`
   *  times as big, most of the way in the first `eager` seconds, and then in
   *  a `dive` of so many seconds go off `into` the grey. */
  still: {
    globe: 0.5,
    stars: 2.2,
    closest: 5,
    eager: 14,
    seconds: 40,
    dive: 0.9,
    into: 14,
  },
  /** Degrees across the shorter side of the screen. */
  fov: 42,
  /** Where the sun is: east, north and up, with Kinsale in the middle. Off to
   *  the west, so that night has come to the right-hand edge. A unit long. */
  sun: [-0.62, -0.14, 0.772] as const,
  /** How quickly it makes for where the work has got to. 1 is a second or
   *  two behind. */
  eager: 1.1,
  /** Seconds to go down through the cloud, and how many more if the town was
   *  ready while it was still out in space. */
  dive: 2.4,
  diveFromSpace: 1.5,
  /** The inside of the cloud: the grey the town comes out of. */
  grey: [0.74, 0.77, 0.8] as const,
  /** Out of the cloud, and down in a swoop to the first look at the town.
   *  It comes out this far back from there and this high, metres, which is
   *  among the town's own clouds (see CLOUDS), facing north as the Earth was
   *  and this far down, radians. It swings out to the side by a share of the
   *  way, for a turn to lean into. */
  swoop: {back: 1250, high: 1560, pitch: -1.3, swing: 0.2, seconds: 5.2},
  /** Seconds after landing before a tablet is taken to be able to hold it all:
   *  see core/careful.ts. The swoop has been seen by then. */
  settled: 9,
  /** Seconds for the grey to clear, and for a picture to come up. */
  fadeOut: 1.1,
  /** The longest to wait for the graphics card to get ready, seconds. */
  prepare: 25,
  /** Seconds before it says that this will take a while. */
  slowAfter: 12,
  /** The cards that say what the places and the settings are for: seconds before
   *  the first comes in, and the second after that, so that they change by turns
   *  and there is time to look from one to the other; that each line is there, and that one takes to give way to the
   *  next. A quick computer builds the town in 8, which is only long enough
   *  for a few of them, so it starts with a different one each time. See
   *  arrival/tips.ts. */
  tips: {after: 0.7, apart: 0.95, each: 1.9, swap: 0.35},
  fadeIn: 0.6,
  /** The longest the town waits for the cloud, seconds, if a browser stops
   *  drawing it. */
  patience: 6,
  /** And the longest the work waits for the Earth to be there to look at. The
   *  town is being downloaded in that time anyway. */
  curtain: 1.5,
  /** Dots to a point of the screen, at the most. Every one is worked out on
   *  the same graphics card the town is being sent to. */
  pixelRatio: 1.25,
  cloudMap: [2048, 1024] as const,
  /** How much of the work is done when each piece of it is, by the clock on a
   *  laptop. The file with the town in it is about this many bytes; it comes
   *  squeezed, so there is no asking how big it will be. */
  bytes: 6.86e6,
  done: {
    fetched: 0.2,
    read: 0.21,
    painted: 0.23,
    streets: 0.44,
    ground: 0.51,
    buildings: 0.64,
    trees: 0.75,
    places: 0.79,
    landmarks: 0.84,
    water: 0.85,
    drawn: 1,
  },
  /** The edges of the closer pictures, degrees, as fetched by
   *  tools/fetch-globe.mjs. */
  pictures: {
    europe: {south: 35, west: -38, north: 68, east: 24},
    britain: {south: 47.5, west: -17, north: 59.5, east: 3},
    munster: {south: 51.05, west: -10.9, north: 52.8, east: -6.15},
    coast: {south: 51.45, west: -8.93, north: 51.96, east: -8.11},
  },
};

export const VIEW = {
  /** Vertical field of view, degrees. */
  fov: 55,
  /** Nearest and furthest things drawn, metres. The far ground reaches about
   *  9 km from the middle of town; the near plane is as far out as it can go
   *  without clipping a wall you are standing against, because every metre it
   *  comes in costs depth precision out at the horizon. So it moves: this
   *  at street level, and out by this share of the height above it. */
  near: 0.25,
  nearPerMetre: 0.03,
  far: 20000,
};

export const SKY = {
  zenith: 0x2f6fc4,
  horizon: 0xbcd6ea,
  /** How bright the sky is, in the same measure as the sun's light. */
  brightness: 1.15,
  /** The sun, for the light and for where it is seen: degrees clockwise from
   *  north, and degrees above the horizon. A summer afternoon, from the
   *  south-west, low enough to throw a shadow as long as the thing that
   *  casts it and to rake across the fronts along the quays. That is until a
   *  time is chosen in the settings; CLOCK.first is when it is there. */
  sunAzimuth: 222,
  sunElevation: 40,
  sunColor: 0xffe9c9,
  /** Three divides light by pi on its way off a matt surface: 9.5 makes a
   *  sunlit white wall about three times as bright as one in the shade. */
  sunIntensity: 9.5,
  /** The sun's own face: how wide, in degrees. Twice what it is really, as
   *  it always is in pictures; the glare hides its edge anyway. */
  sunWidth: 1.1,
  /** What the ground throws back up, seen in the undersides of things. */
  groundLight: 0x6d6a52,
};

/** The day and the time in the settings: see render/solar.ts. */
export const CLOCK = {
  latitude: 51.706,
  longitude: -8.5222,
  /** Before anybody has chosen: when the sun is just where SKY has it. */
  first: {month: 4, day: 12, minutes: 15 * 60 + 40},
  years: [1900, 2100] as const,
  /** The buttons are for so many minutes after it rises, and before it sets,
   *  when it is a ball on the edge of the sea; and for the middle of the
   *  night. */
  after: 12,
  before: 14,
  night: 23 * 60 + 30,
};

/** The light with the sun at different heights: see render/daylight.ts. */
export const DAYLIGHT = {
  /** From the highest down, degrees: the sky, and the glow along the horizon
   *  where the sun is or has gone down; how bright it all is, as in SKY; and
   *  how much further the eye opens, against LIGHT.exposure. In between two of
   *  them it is a mixture. */
  sky: [
    {
      ...{up: 22, zenith: 0x2f6fc4, horizon: 0xbcd6ea, bright: 1.15},
      ...{dusk: 0xffc890, glow: 0, exposure: 1},
    },
    {
      ...{up: 9, zenith: 0x3569b4, horizon: 0xc9d3d8, bright: 1},
      ...{dusk: 0xffb877, glow: 0.22, exposure: 1.08},
    },
    {
      ...{up: 2.5, zenith: 0x3a62a4, horizon: 0xd6bda4, bright: 0.74},
      ...{dusk: 0xff9448, glow: 0.75, exposure: 1.45},
    },
    {
      ...{up: -1, zenith: 0x35548f, horizon: 0xb98d86, bright: 0.5},
      ...{dusk: 0xff6c2c, glow: 0.95, exposure: 1.95},
    },
    {
      ...{up: -6, zenith: 0x1f3468, horizon: 0x5d5f8c, bright: 0.26},
      ...{dusk: 0xf0582c, glow: 0.45, exposure: 3},
    },
    {
      ...{up: -12, zenith: 0x101d42, horizon: 0x2b3f70, bright: 0.2},
      ...{dusk: 0xa04a50, glow: 0.06, exposure: 4},
    },
    {
      ...{up: -18, zenith: 0x0d1a3e, horizon: 0x22345f, bright: 0.18},
      ...{dusk: 0x000000, glow: 0, exposure: 4.4},
    },
  ],
  /** How much of its red, green and blue is lost in each thickness of air. */
  scatters: [0.02, 0.062, 0.15] as const,
  /** With the sun further down than this there is a moon to see by. */
  moon: {from: -12, colour: 0xa9c2ff, bright: 0.06},
  /** How much more of the sky's light gets into the shade at night than by
   *  day, or a wood would be only black. */
  shade: 2.2,
  /** The light never comes from lower than this, degrees. */
  lowest: 3,
};

/** For driving at night: kart/lamps.ts and render/beams.ts. */
export const HEADLIGHTS = {
  /** They come on as the sun goes from the first of these to the second,
   *  degrees up. */
  when: [1.5, -1.5] as const,
  colour: [1, 0.86, 0.66],
  /** The most beams at once: ten on a Delta, and one for each of the others in
   *  a race. */
  most: 14,
  /** Metres that they light, and the square of how far it is to where they are
   *  half as bright. */
  reach: 110,
  fades: 420,
  /** How much narrower they are above the middle and below it than across. */
  above: 3.2,
  below: 1.5,
  /** The glare is this many times as wide as half the glass. */
  glare: 5,
  /** How bright each sort is; how far it has spread a metre out, to each side;
   *  and how far down it points by then. */
  sorts: {
    head: {power: 0.62, wide: 0.55, down: 0.045},
    /** For seeing a long way up the road. */
    spot: {power: 1.7, wide: 0.17, down: 0.016},
    /** For the edges of it, close to. */
    fog: {power: 0.4, wide: 1.1, down: 0.12},
    kart: {power: 1.1, wide: 0.5, down: 0.03},
    cycle: {power: 1.2, wide: 0.36, down: 0.06},
  },
  /** The lamps that there are on the front of each, found from the models: see
   *  Lamp in kart/lamps.ts. The big round ones in a row are all spots. */
  on: {
    stratos: [
      ["head", -0.53, 0.68, -1.616, 0.144, 0],
      ["head", 0.53, 0.68, -1.616, 0.144, 0],
      ["spot", -0.36, 0.555, -1.951, 0.18, -0.13],
      ["spot", -0.12, 0.555, -1.951, 0.18, -0.02],
      ["spot", 0.12, 0.555, -1.951, 0.18, 0.02],
      ["spot", 0.36, 0.555, -1.951, 0.18, 0.13],
    ],
    fulvia: [
      ["head", -0.575, 0.66, -1.857, 0.125, 0],
      ["head", -0.425, 0.66, -1.891, 0.125, 0],
      ["head", 0.425, 0.66, -1.891, 0.125, 0],
      ["head", 0.575, 0.66, -1.857, 0.125, 0],
      ["spot", -0.19, 0.605, -2.016, 0.166, -0.03],
      ["spot", 0.19, 0.605, -2.016, 0.166, 0.03],
    ],
    delta: [
      ["head", -0.595, 0.712, -1.857, 0.121, 0],
      ["head", -0.445, 0.712, -1.887, 0.116, 0],
      ["head", 0.445, 0.712, -1.887, 0.116, 0],
      ["head", 0.595, 0.712, -1.857, 0.121, 0],
      ["spot", -0.42, 0.765, -2.052, 0.18, -0.13],
      ["spot", -0.14, 0.765, -2.052, 0.18, -0.02],
      ["spot", 0.14, 0.765, -2.052, 0.18, 0.02],
      ["spot", 0.42, 0.765, -2.052, 0.18, 0.13],
      ["fog", -0.57, 0.395, -1.967, 0.064, -0.15],
      ["fog", 0.57, 0.395, -1.967, 0.064, 0.15],
    ],
    /** A pair stood on the front bumper. A real one has none. */
    kart: [
      ["kart", -0.27, 0.29, -0.86, 0.085, -0.04],
      ["kart", 0.27, 0.29, -0.86, 0.085, 0.04],
    ],
  } as const,
  /** The back lights of a car, times what they are by day. */
  tail: 9,
};

export const CLOUDS = {
  /** One tile of cloud map covers this much sky before it repeats, metres. */
  tile: 9000,
  /** How much of the sky they fill, 0..1. A few, with open blue between. */
  amount: 0.3,
  /** Height of their flat bottoms, and how deep the biggest are, metres. */
  base: 1150,
  depth: 330,
  /** How sharply a cloud's edge goes from clear air to white, and how thick
   *  it gets. Low numbers are soft and see-through; much over 2 and they turn
   *  to cotton wool. */
  edge: 1.5,
  thick: 1.15,
  /** The wind that carries them: metres a second, east and south. A good
   *  deal quicker than real, so that you can see them go. */
  wind: [15, -7] as const,
  /** Share of the sun's light a cloud's shadow takes away. */
  shade: 0.45,
  /** Steps along the line of sight through a cloud, and toward the sun at
   *  each. More is smoother and dearer. */
  steps: 130,
  lightSteps: 5,
  /** The sky curves down to the horizon: the radius it does it at, metres.
   *  Smaller than the Earth's, so distant clouds crowd down to the hills. */
  curve: 420000,
};

export const LIGHT = {
  /** How bright it is inside a room, against outside. */
  indoors: 0.5,
  /** The camera's exposure. */
  exposure: 0.66,
  /** The shade is lit by the sky, but also by every sunlit wall and street
   *  across the way, which nothing here works out: so what falls from the
   *  sky is warmed by this much. */
  skyTint: [1.22, 1.02, 0.8] as const,
  /** How much the brightest things bleed into their surroundings. */
  bloom: 0.055,
  /** Haze: the share of a view lost for each metre of it at sea level, and
   *  the height at which there is a third as much. */
  haze: 0.000085,
  hazeHeight: 420,
  /** Corners: how far off, in metres, a surface can shade another, and how
   *  dark that gets. */
  cornerReach: 1.6,
  cornerDark: 1.15,
};

/** How much is drawn. "high" is a laptop or a desktop; "tablet" is what a good phone or one of the newest iPad Pros is given; "light" is for iPhones, cheaper
 *  phones, every other iPad, and any that ran out of memory with that; and "least" for when even that was
 *  too much: see core/careful.ts.
 *
 *  "fine" is "light" with twice the dots and a little more to be seen far off,
 *  for whoever asks for it. iPhones began with it until a 17 Pro was found to
 *  draw it at 23 frames a second, and "light" at 60. Even that one closed the page with "tablet", which is a gigabyte
 *  on the graphics card, and froze soon after it came in from space with 1.8
 *  million dots. **Go up from here a step at a time, on a real one**: what it did
 *  is in the debug card (core/blackBox.ts). They go in order of memory, as it is
 *  to have less of that that one is gone down to the next.
 *
 *  `pixelRatio` is how many dots are drawn to each point of the screen, and
 *  `dots` is how many millions there may be in all, where that comes to more: a
 *  phone has a third of the points that an iPad has, and at so many to each it
 *  was given a third of the picture, on the sharper screen of the two.
 *
 *  `ground` is the width of the painted ground, pixels. 8192 over 5.3 km is
 *  0.65 m a pixel: enough for a field or a car park, and roads are real
 *  geometry on top. A tablet must not have more than 4096: many an iPad gives
 *  back a blank canvas for anything over 4096 x 4096, and 8192 is 357 MB of
 *  picture besides. `made` is the second picture, of what the ground is made
 *  of, only looked at for where one thing stops and another starts.
 *
 *  A phone closes the page if it takes too much memory, and it was the
 *  smallest things that took the most. `trimmed` is how far into town
 *  (`townness`, 0 to 1) a building must be to have its smallest parts and the
 *  edges of its windows; 0 is everywhere, and more than 1 nowhere. `lettering`
 *  is how sharp the signs are, against 128 pixels to the height of a shop's.
 *  `road` is the size of the squares the streets are worked out in, metres:
 *  see STREETS. `pots` is how many sides a chimney pot has. Less far
 *  into town than `flat`, windows are laid on the wall and not set into it: the
 *  picture on the glass has its bars and frame in any case. `edge` is how many
 *  dots of the shore's picture are made into one. `hedge` is how many
 *  steps of a roadside bank are drawn as one: it is mostly bushes that show,
 *  and the bank behind them was a sixth of all the corners in the town.
 *
 *  What makes a frame slow on a tablet is not the dots in it but the corners:
 *  a sixteenth of the dots took as long. The light town had five million
 *  triangles in view, and as many again for its shadows and reflection.
 *  `trees` is how far off trees are drawn as real ones, as a share of the
 *  distances in GREEN. `detail` is how soon the ground is drawn from fewer
 *  posts, as a share of GROUND.farPerMetre: with a quarter of the dots it can
 *  be a good deal sooner, and still move nothing by as much as one. `crumbs`
 *  is the same for the small parts of buildings: how many metres off each one
 *  is left out for every metre it is long. `specks` is how big they must be to
 *  be there at all, metres. `leaves` is the share of the leaves
 *  on the nearest trees, each the bigger for it; `woods` the share of the
 *  furthest trees, which they come down to between the two distances of
 *  `thins`, metres; and `slack` how much longer a shadow is made to do. `reflection` is the size of the
 *  picture in the water, and `mirrors` how many times longer it is kept. With a
 *  `reflection` of 0 there is only the sky in it, and nothing is drawn twice.
 *
 *  `far` is for what is a long way off: from how many metres that is, whether it
 *  has shadows on it, whether the woods and the country beyond are lit as simply,
 *  how many dots a triangle must cover to be drawn, and how many square metres
 *  one must be to be kept for that at all. `posts` is from how far off the ground
 *  is drawn from no more than every second of its posts, fourth and eighth; and
 *  `country` which of them there are of the country beyond.
 */
export const QUALITY = {
  high: {
    surface: 1024,
    ground: 8192,
    made: 4096,
    trimmed: 0,
    pixelRatio: 2,
    dots: 0,
    samples: 4,
    shadow: 3072,
    clouds: 0.5,
    corners: 14,
    lettering: 1,
    hedge: 1,
    road: 1.5,
    pots: 8,
    flat: 0,
    edge: 1,
    grass: 90000,
    /** Whether a blade of it bends, which takes three triangles and not one. */
    bent: true,
    /** How much of the cat's coat is drawn: horses/cat.ts. */
    fur: 1,
    /** How finely people are cut: person/shapes.ts. */
    people: 1,
    trees: 1,
    detail: 1,
    crumbs: 2200,
    specks: 0,
    leaves: 1,
    woods: 1,
    thins: [700, 1400],
    slack: 1,
    reflection: 1024,
    mirrors: 1,
    far: {
      from: 800,
      shade: true,
      simply: false,
      dots: 0.5,
      least: 0.35,
      posts: [Infinity, Infinity, Infinity],
      country: 1,
    },
  },
  tablet: {
    surface: 512,
    ground: 4096,
    made: 2048,
    trimmed: 0.02,
    pixelRatio: 1.25,
    dots: 1.25,
    samples: 2,
    shadow: 1536,
    clouds: 0.34,
    corners: 8,
    lettering: 0.5,
    hedge: 2,
    road: 1.5,
    pots: 8,
    flat: 0,
    edge: 1,
    grass: 24000,
    bent: true,
    fur: 0.8,
    people: 1,
    trees: 0.55,
    detail: 0.35,
    crumbs: 1000,
    specks: 0,
    leaves: 0.7,
    woods: 1,
    thins: [700, 1400],
    slack: 1,
    reflection: 768,
    mirrors: 1,
    far: {
      from: 450,
      shade: true,
      simply: true,
      dots: 0.7,
      least: 0.35,
      posts: [Infinity, Infinity, Infinity],
      country: 1,
    },
  },
  fine: {
    surface: 256,
    ground: 2048,
    made: 1024,
    trimmed: 2,
    pixelRatio: 1,
    dots: 0.9,
    samples: 2,
    shadow: 1024,
    clouds: 0.25,
    corners: 8,
    lettering: 0.35,
    hedge: 4,
    road: 3,
    pots: 4,
    flat: 0.5,
    edge: 2,
    grass: 12000,
    bent: true,
    fur: 0.55,
    people: 1,
    trees: 0.45,
    detail: 0.2,
    crumbs: 600,
    specks: 0,
    leaves: 0.5,
    woods: 0.7,
    thins: [700, 1400],
    slack: 1,
    reflection: 512,
    mirrors: 1.5,
    far: {
      from: 350,
      shade: true,
      simply: true,
      dots: 1,
      least: 1,
      posts: [300, 600, 1600],
      country: 1,
    },
  },
  light: {
    surface: 256,
    ground: 2048,
    made: 1024,
    trimmed: 2,
    pixelRatio: 1,
    dots: 0.5,
    // Its edges are smoothed once the picture is made, as they all are. Twice the
    // samples as well was the difference between 24 and 37 frames a second.
    samples: 0,
    shadow: 1024,
    clouds: 0.34,
    corners: 8,
    lettering: 0.35,
    hedge: 4,
    road: 3,
    pots: 4,
    flat: 0.5,
    edge: 2,
    grass: 8000,
    bent: false,
    fur: 0.55,
    people: 1,
    trees: 0.3,
    detail: 0.06,
    crumbs: 480,
    specks: 0,
    leaves: 0.45,
    woods: 0.4,
    thins: [350, 1000],
    slack: 1.6,
    reflection: 512,
    mirrors: 1.5,
    far: {
      from: 170,
      shade: false,
      simply: true,
      dots: 2,
      least: 1,
      posts: [120, 240, 800],
      country: 2,
    },
  },
  least: {
    surface: 128,
    ground: 1024,
    made: 512,
    trimmed: 2,
    pixelRatio: 1,
    dots: 0,
    samples: 0,
    shadow: 512,
    clouds: 0.25,
    corners: 8,
    lettering: 0.25,
    hedge: 8,
    road: 3.6,
    pots: 0,
    flat: 2,
    edge: 2,
    grass: 2000,
    bent: false,
    fur: 0.3,
    people: 0.5,
    trees: 0.28,
    detail: 0.05,
    crumbs: 340,
    specks: 0.2,
    leaves: 0.3,
    woods: 0.12,
    thins: [250, 850],
    slack: 2.2,
    reflection: 0,
    mirrors: 2,
    far: {
      from: 130,
      shade: false,
      simply: true,
      dots: 2,
      least: 3,
      posts: [120, 240, 800],
      country: 2,
    },
  },
};
export type Quality = (typeof QUALITY)["high"];

/** Further off than `from`, metres, whatever is driven is one plain shape: a
 *  kart is thirty-six pieces and thirty thousand triangles, and there are four of
 *  them in a row. `cube` is how big the pieces of that are, metres, which is less
 *  than a dot from there. The cars keep what is painted on them until they are
 *  past where that goes: see UP_CLOSE. It is the real one again once they are
 *  nearer than `back` of that, or it would come and go on the line. */
export const FAR_OFF = {
  kart: {from: 55, cube: 0.05},
  car: {from: 140, cube: 0.1},
  back: 0.92,
};

/**
 * The town from so far off that it is all drawn as one: render/distant.ts, and
 * `far` in QUALITY. On an iPad (A16), 150 m up over the harbour, a picture was
 * 67 ms. Two thirds of that was for asking too much of every dot, and most of the
 * rest for asking a thousand times; the triangles themselves were the least.
 */
export const DISTANT = {
  /** Triangles are put in order by these, square metres, and the last is the
   *  smallest that is ever drawn from there. */
  sizes: [64, 24, 9, 3, 1, 0.35] as const,
  /** A pane of glass counts for this many times its size, as it is so much darker
   *  than the wall; and is this far out from where it was, metres, since the
   *  wall has no hole for it now. */
  pane: {counts: 6, out: 0.25},
  /** On the way to where they are being flown, all is near for this many times
   *  as far to each side as it is otherwise, as the camera is not just where
   *  they are; and so many times as far round where they are to end up. */
  strip: 1.4,
  end: 2,
  /** And in the water it is only near for this share of it: there are ripples
   *  over all of that. */
  mirrored: 0.25,
  /** How far off anything painted on a street is to be seen, metres. */
  paint: 420,
  /** Nor is anything by itself that is less than this across, half-way, metres,
   *  from further off than small parts of buildings are: see `crumbs`. */
  oddment: 12,
  /** And one with more triangles than this goes this much sooner, whatever its
   *  size: one house with everything in it was thirty-six thousand of them,
   *  three kilometres off. */
  heavy: {triangles: 20000, share: 0.15},
  /** What is behind a window, by day or night. */
  glass: [0.075, 0.07, 0.066] as const,
  /** What a street comes out as once its stones cannot be told apart. */
  street: {
    tar: [0.135, 0.138, 0.145],
    flags: [0.36, 0.35, 0.33],
    brick: [0.2, 0.155, 0.135],
    laid: [0.25, 0.15, 0.125],
    setts: [0.33, 0.31, 0.28],
    dirt: [0.34, 0.29, 0.21],
  } as const,
};

/** From far off a house and a moored boat are drawn from far fewer triangles,
 *  which are what an A16 iPad was slow at: it was at eleven frames a second over
 *  the town. Metres, but for the shares. */
export const ROUGH = {
  /** A house changes over where the last of its small parts is left off: then
   *  each flat piece of it is only its outline. Not one that is narrower than
   *  `thin`, nor one that faces down by more than `under`; and not if that would
   *  be more than `fills` times as big as it is, which windows are about a
   *  quarter of, as it must then go round something. */
  thin: 0.4,
  under: -0.3,
  fills: 1.5,
  /** Corners of a boat nearer together than this are made into one, from as many
   *  metres away for each metre of `boatFrom` as `crumbs` in QUALITY says: that
   *  is when this is about a dot long. */
  boat: 0.8,
  boatFrom: 0.5,
  /** Half as wide as its mast is from there. It would come to nothing. */
  mast: 0.07,
};

/** What is painted on the balloons and the rally cars is only there for
 *  somebody as near as this, metres, when it is some thirty dots across; and
 *  until they are this many times as far off. Somebody who has picked one from
 *  the menu is waited for with it ready so long, seconds, which is more than
 *  the longest way there. See render/upClose.ts. */
export const UP_CLOSE = {balloon: 350, car: 110, leaves: 1.25, waits: 15};

/** The hole in whatever is in front of the person: render/peephole.ts. */
export const PEEPHOLE = {
  /** Half its width where they are, metres, and where the middle of it is over
   *  their feet: on foot, on a horse, on a bicycle, and in a go-kart or a car. */
  foot: {wide: 1.35, up: 0.95},
  horse: {wide: 2, up: 1.2},
  /** So much of that width along a wall, or it would be cut from under it. */
  wall: 0.5,
  bike: {wide: 1.7, up: 0.6},
  /** Four times as wide as on a bicycle: there is no driving a thing that
   *  cannot be seen, nor without some of the road round it. */
  kart: {wide: 6.8, up: 0.6},
  /** Nothing this near them is cut, metres, or a wall they lean on would be;
   *  nor any of what is under this height over their feet. */
  short: 0.5,
  over: 0.12,
  /** It is quite clear out to this share of its width. */
  solid: 0.82,
};

/** Not drawing what is behind the houses: see render/unseen.ts. Metres. */
export const UNSEEN = {
  /** Only from lower than this over the ground: further up, nothing is. */
  below: 30,
  /** Cells that a roof is made of here: three of BUMP.roofCell. */
  cell: 2.25,
  /** The ground may be this much lower than the map has it, drawn from fewer
   *  posts; and near the shore its heights carry on over the water, so what
   *  counts is the lowest it comes for this far round. */
  sunk: 0.6,
  round: 16,
  /** How far off anything is looked for that might hide something else, and
   *  how many slivers the view is cut into: each is two or three dots wide. */
  reach: 1400,
  slivers: 320,
};

/** What is kept of how a visit went: core/blackBox.ts. */
export const BOX = {
  every: 1000,
  events: 16,
  /** The graphics card has hung if what it was given has not been drawn in
   *  this long, milliseconds. */
  hung: 12000,
};

/** What is remembered about a device: see core/careful.ts. */
export const CAREFUL = {
  /** Days that it is remembered for that it was slow. */
  slowFor: 14,
  /** Days before one that ran out of memory is tried with a little more again,
   *  doubling each time that is too much; and the most it comes to. What the
   *  town takes changes, and a phone may only have been full that day. */
  heldFor: 14,
  mostHeld: 224,
  /** Seconds of building after which somebody who leaves has given up on it,
   *  and it counts as too much. */
  givenUp: 60,
  /** And seconds before it is tried again just as it was, a second time. */
  againAfter: 600,
};

/** What is given up on a device that is slow even with the picture at its
 *  smallest, a step at a time: see render/ease.ts. The reflection goes first,
 *  as it is the scene drawn a second time and the ripples hide an old one; and
 *  with it some of what is far off, `detail` being how far off it begins; the
 *  shading in corners is a fixed price for every dot on the screen. */
export const EASE = [
  {reflect: 3, detail: 0.7, grass: 0.5, corners: true, clouds: 0.75, size: 1},
  {reflect: 5, detail: 0.5, grass: 0.25, corners: false, clouds: 0.6, size: 1},
  {reflect: 8, detail: 0.35, grass: 0, corners: false, clouds: 0.5, size: 0.75},
];

/** How the building of the town is broken up, milliseconds: how long it goes
 *  on before the screen is drawn, and how long it waits for that in a page
 *  that is put away. Shorter is smoother to look at, and takes longer. */
export const PACE = {
  slice: 200,
  noFrame: 200,
  /** Between one thing that comes after the town and the next: see
   *  core/inTurn.ts. */
  between: 120,
  /** The longest that the rest wait for one that does not come. */
  longest: 15000,
  /** What a link starts somebody as near to as this, metres, is there before
   *  they are, and the longest that is waited for. A kart is twenty dots long
   *  from there. */
  near: 150,
  nearLongest: 8000,
};

/** Building only part of the town, in a dev build: core/nearby.ts. Metres. */
export const NEARBY = {
  /** How far round about, if the address does not say. */
  radius: 150,
  /** A road or a house is built if it comes within this much more than that,
   *  so that all is as it should be right up to the edge. */
  verge: 30,
};

/** Drawing the picture smaller when frames come slowly: render/sharpness.ts.
 *  Times are milliseconds a frame for the first two, and then seconds. */
export const SHARPNESS = {
  /** Shares of full size, each way, best first. The last is a third of the
   *  pixels: soft if looked for, but facing the town from low down it was what
   *  kept an iPad from dropping to 24 frames a second. */
  steps: [1, 0.88, 0.77, 0.67, 0.58],
  /** Slower than this and it goes down: 45 frames a second. */
  slow: 22,
  /** And slower than this, two steps at once: from an easy view to the town in
   *  one turn of the head was five seconds of stuttering. */
  hurry: 31,
  /** Quicker than this and it may go back up: 54 a second, near enough all
   *  that most screens will show. */
  quick: 18.5,
  /** Slower than this with the picture at its smallest, and other things have
   *  to go: 26 a second. Not as few as 30, which is all some will show when
   *  they are saving their battery. */
  poor: 38,
  /** It has to be as slow as that for so many looks running before any of them
   *  go, unless it is slower than this. */
  running: 4,
  crawls: 70,
  /** Between these it is showing thirty a second and no more. */
  held: {from: 31, to: 35.5},
  /** Going all the way down must bring a frame to this share of what it was,
   *  or it was not worth it. */
  worthIt: 0.92,
  watch: 0.75,
  /** Left out after a change, whose own first frames are slow. */
  settle: 0.4,
  /** How long it must have been quick before it tries a step up; and the most
   *  that grows to, doubling each time it was wrong. */
  patience: 3,
  mostPatience: 48,
  /** How long to leave it alone once fewer pixels have been no help, and the
   *  most that grows to, doubling each time. */
  rest: 20,
  mostRest: 320,
  away: 1,
  /** The slowest of the frames that are left out of it, as a share of them: one
   *  that stuck while something was fetched is not for want of fewer dots. */
  stuck: 0.1,
};

export const GROUND = {
  /** Which of the ground is hard is kept in this many squares each way, at
   *  most: three metres each, and half a megabyte. A power of two. */
  hardKept: 2048,
  /** Sea bed deeper than this everywhere is never seen through the water,
   *  metres. */
  unseenBelow: -5.5,
  /** The ground is drawn from fewer posts once it is this many metres off
   *  for every metre that doing so moves it: a third of a pixel. */
  farPerMetre: 5500,
  /** Beyond this many metres its blades and pebbles are only a colour. */
  plainFrom: 750,
  grass: 0x6f9a48,
  rock: 0x7f7a66,
  shore: 0x8d8470,
  sand: 0xcdbd8f,
  seabedShallow: 0xa59d7c,
  seabedDeep: 0x2f4a50,
  /** The hard ground round buildings: how far out from the walls it reaches
   *  in the old streets and elsewhere, metres, its colour, and how solid. In
   *  the middle of town it joins up into yards and lanes; in an estate it is
   *  a path round the house. Further than this out, even in the old streets,
   *  what is behind a house is its garden. */
  yardReach: [5.5, 2.4] as const,
  yardColor: "#7c7a74",
  yardAlpha: [1, 0.45] as const,
  /** Height above the tide at which the shore's bare rock gives way to
   *  grass, metres. */
  shoreTop: 1.3,
  /** Steepness (rise over run) at which grass has turned to rock. */
  rockSlope: 0.9,
};

export const WATER = {
  /** The channel, and over the sand at the edge. */
  color: 0x0f3b45,
  shallow: 0x3f8f86,
  /** How much of that is in the water at the very edge, and how many metres
   *  down it has gone. The bottom is out of sight by three metres, so any
   *  green left below that is a bright line drawn round the whole shore. */
  tint: 0.4,
  tintTo: 3,
  /** By a wall it is this deep, metres, whatever the ground says: there is no
   *  bottom drawn there to be seen. Past the end of one it goes from that to
   *  as deep as it is over so many metres, or it would stop at a line. */
  wallDeep: 4.4,
  wallEase: 12,
  /** It is drawn again every so many frames while the camera is moving, and
   *  while it is still. It is laid on the water by where the camera was when
   *  it was drawn, so an old one is a hair out of date and not out of place.
   *  A game that puts moving boats in will want the second lower. */
  reflectEvery: 2,
  reflectStillEvery: 10,
  /** When all that can be seen of it is further off than this, metres, as from
   *  a hill inland, this many times less often, and with small parts left out
   *  this much sooner. It is smeared over more of the picture the further off
   *  it is, and from here on is down to some fifty dots across. */
  distant: {from: 600, times: 4, share: 0.12},
  /** Drawn this much wider than the view, so that there is some to spare at
   *  the edges when the camera turns between one and the next. */
  reflectWider: 1.08,
  /** Metres the camera must have gone in one frame to have jumped somewhere
   *  else, when the old one will not do at all. */
  reflectJump: 60,
  /** How far the waves lean. */
  roughness: 0.42,
  /** How quickly the bottom is lost to sight: share for each metre down. */
  murk: 0.75,
  /** Brown over mud and with no surf, like the lagoon: the creek by the
   *  bridge on the way to Sandycove. X and z, then x and z; and over how many
   *  metres it clears again on the way out to the harbour. */
  muddy: [-770, 2165, -380, 2265] as const,
  muddyEase: 110,
};

/**
 * The layer for everything the water's reflection leaves out.
 *
 * The reflection is the whole scene drawn again upside down. Buildings, the
 * forts, the boats and the near ground are worth that; twenty thousand trees
 * and every road and hedge are not — nobody looks for a hedge's reflection.
 * Those go on this layer, which the camera draws and the reflection does not.
 */
export const UNREFLECTED = 1;
/** And of what is in it, small parts are left out this much sooner. */
export const REFLECTED = 0.4;
/** Hedges and moored boats are not drawn at all from further off than small
 *  parts of this size would be, metres: see `crumbs`. By then a hedge is half
 *  a dot tall, and a boat two or three long. */
export const SPECK = {hedge: 5, boat: 5};

/** Not going through buildings: world/solids.ts. */
export const BUMP = {
  /** Roofs are known this finely from above, metres. */
  roofCell: 0.75,
  /** A wall is as high as its roof is this far in from it, metres. */
  brink: 0.4,
  /** The closest the eye comes to a wall, metres, at street level. */
  closest: 0.6,
  /** Higher up nothing very near is drawn (`near` in VIEW), so it has to keep
   *  further off or it would see into the wall: this many times as far. More
   *  than once, because the corners of the screen look out at a slant. */
  clear: 1.75,
  /** Share of its speed that it keeps along a wall it is going straight at. */
  keep: 0.7,
  /** Which way round it goes. It looks this many metres ahead for a way past,
   *  and will not go back more than so many to get there: in a dead end it
   *  stays. Leaning along the wall by more than `lean` (0 is dead straight at
   *  it, 1 is alongside) makes that way seem this share of its length. It
   *  thinks again when it is steered so many radians away from where it was
   *  going, or has been clear of walls for so many seconds. */
  lookAhead: 90,
  back: 20,
  lean: 0.2,
  favour: 0.3,
  veer: 0.3,
  forget: 0.4,
  /** A wall met this long after the last is a new one, to be thought about
   *  again; but carrying on the same way round seems this much shorter. */
  anew: 0.05,
  steady: 0.7,
  /** How finely it feels for the way along a wall, radians. */
  feel: 0.26,
  /** A flight to a tapped place goes over roofs by this much, metres. It is
   *  looked over in so many parts; it starts climbing for a roof this share of
   *  the flight ahead, smoothed over so many parts either side; and if there
   *  are eaves over it to begin with, takes so long to rise past them. */
  over: 2,
  parts: 200,
  ahead: 0.25,
  blur: 5,
  liftSeconds: 0.7,
};

export const FLY = {
  /** Metres a second at the ground, and the extra for each metre of height:
   *  from high up the town is small, and crossing it should not take longer. */
  speed: 14,
  speedPerMetre: 0.55,
  maxSpeed: 260,
  /** Metres a second straight up or down, scaled the same way. */
  climb: 9,
  /** Radians a pixel of drag; and the furthest down and up that they look. */
  look: 0.0042,
  nod: [-1.45, 1.2] as const,
  /** Dragging with Shift held goes over the ground as if it were seen at no
   *  flatter a slant than this (the sine of it), or from low down one flick
   *  of the mouse would cross the harbour. */
  panSlant: 0.35,
  /** What it takes hold of is no nearer or further than this, metres. */
  panNearest: 6,
  panFurthest: 500,
  /** Pinching brings the camera to between these shares of how far behind it
   *  usually is, and this quickly. */
  zoom: [0.5, 4] as const,
  zoomEase: 12,
  /** With nobody to look at, it brings whatever is between the fingers nearer
   *  by as much as they part. That is taken to be no nearer or further than
   *  this, metres: so you slow to a stop in front of a thing, and the sky can
   *  be pinched too. */
  pinchNearest: 6,
  pinchFurthest: 500,
  /** The same for a laptop's touchpad, for each notch it reports. */
  pinchPad: 0.01,
  /** Never closer to the ground than a person's eyes. */
  eyeHeight: 1.7,
  ceiling: 1800,
  /** How quickly speed catches up with the stick; higher is snappier. */
  response: 6,
  /** Two taps this close together, in time and on the glass, are one
   *  double tap; a tap is a touch that barely moved. */
  doubleTapMs: 380,
  doubleTapPixels: 36,
  /** Flying to a tapped place. It takes this long, and longer the further
   *  it is, between these two... */
  swoopSeconds: 1.7,
  swoopSecondsPerKm: 2.6,
  swoopLongest: 5,
  /** ...climbs this share of the distance on the way, never more than
   *  this many metres, and swings this share of it out to one side... */
  swoopRise: 0.22,
  swoopRiseMost: 220,
  swoopSwing: 0.14,
  /** ...and ends right over the place, with their feet this far above it,
   *  metres, or above any roof within `swoopRoom` of it; looking on ahead and
   *  down at this slope. */
  swoopOver: 4,
  swoopRoom: 3,
  swoopLookDown: 0.42,
  /** Sent a long way, they are seen from above for a moment as they set off: how
   *  long the camera is going up there, and coming back behind them, seconds. */
  survey: {up: 0.45, back: 0.9},
  /** And what they will pass is felt out every so many metres of the way. */
  surveyEvery: 40,
  /** How far it leans into a turn: radians for each radian a second, and
   *  the most. */
  bank: 0.22,
  bankMost: 0.32,
};

export const BUILD = {
  /** Metres of wall to each of the big panes on the side with the view. */
  viewBay: 3.6,
  /** A building on posts: how far apart they stand and how thick they
   *  are; and a balcony: how far it stands out and the height of its rail. */
  stiltSpacing: 4.5,
  stiltWidth: 0.5,
  balconyDepth: 1.3,
  balconyRail: 1.05,
  /** Floor-to-floor heights, metres. Shops and old ground floors are taller. */
  groundFloor: 3.1,
  /** ...and a ground floor that is a shop or a pub taller again. */
  shopFloor: 3.4,
  /** How far a window is set back into its wall, metres. */
  reveal: 0.17,
  upperFloor: 2.8,
  /** Width of wall given to one window, metres. */
  bay: 3,
  /** Rise of an ordinary roof over half the building's width: about 38°. */
  pitch: 0.78,
  /** No roof climbs more than this above its eaves, however wide. */
  maxRise: 4.6,
  /** How far a roof sticks out past the wall, metres. */
  overhang: 0.3,
  /** How much of its bounding rectangle an outline must fill to get a plain
   *  ridged roof. Below this it is an L or a T. */
  gableFill: 0.76,
  /** One roof that would hang out over this much that is not house, square
   *  metres, is cut to the shape of the walls instead. */
  hangs: 20,
  /** Half-width past which a building is flat-roofed: sheds, supermarkets. */
  flatBeyond: 12.5,
  /** Width of one house in a painted terrace, metres. */
  houseWidth: 6.5,
  /** Share of fronts in the old streets that are a real colour rather than
   *  white or cream. */
  paintedShare: 0.62,
  /** Share of houses outside the old town that are bungalows. */
  bungalowShare: 0.42,
  /** Where the painted streets are: x, z, the radius inside which a building
   *  is fully "old town", and the radius at which that has faded out. The
   *  centre between Market Square and the quays; Scilly; Summercove. */
  colourfulQuarters: [
    [-110, 30, 260, 460],
    [420, 150, 110, 240],
    [1370, 650, 90, 200],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
};

/** The level shelf each house is built on: see world/grading.ts. */
export const TERRACE = {
  /** Level this far out from the walls, then this much bank back to the
   *  hill. The ground is known every 5 m, so any less level than that and a
   *  corner of the house could still catch the slope. */
  pad: 4,
  bank: 6,
  /** A house this near the road is level with it; one further back may be
   *  up or down from it by this much for each metre of drive. */
  level: 3,
  drive: 0.16,
  /** Ground within this many metres of a road's edge is the road's. */
  clearOfRoad: 2,
  /** And past that it is dug no deeper than this, metres, and this much more
   *  for each metre from the level part of the road. */
  byRoad: {from: 1, slope: 0.5},
  /** One that is level with the lowest ground round it is not dug out for, if
   *  the highest is over it by more than this: it is built into the hill. */
  deepest: 4,
  /** Floor to floor, for one built down a slope. */
  floor: 2.8,
  /** No house stands lower than this over the tide. */
  least: 1.7,
};

/** Settling the ground along the walls of what was measured from the air back to
 *  how it was measured, once the roads are in: world/grading.ts. Metres. */
export const WALL_FOOT = {
  /** It is looked at this often along a wall, and so far out from it. */
  every: 1.5,
  out: [0.7, 2, 4] as const,
  /** Nearer the edge of a road than this it is the road's, and its pavement's. */
  road: 2,
  /** No post goes further than this past both where it was measured and where
   *  the road had it. */
  most: 1.5,
  /** So many times over, and how much of what is wrong is put right each time. */
  passes: 20,
  share: 0.2,
  /** And how much of the way each post under a house is let go back, each time,
   *  to where it was measured. */
  lean: 0.2,
};

/** The brick lane off Saint John's Hill: down the middle of it, x, z and the
 *  height, from the car park to the hill; and the hill it comes off. All as
 *  they were measured from the air. */
export const BRICK_LANE = {
  way: [
    [94.1, 385.7, 18.35],
    [98.3, 392.6, 18.1],
    [103.8, 402.2, 17.7],
    [109, 411.7, 17.1],
    [114.2, 420.6, 16],
    [118.6, 425.9, 15.2],
    [124.7, 430.1, 14.2],
  ] as ReadonlyArray<readonly [number, number, number]>,
  hill: [
    [172.7, 455.3, 7.2],
    [124.7, 430.1, 14.2],
    [106.8, 421.1, 17.2],
    [76.2, 405.8, 22.8],
  ] as ReadonlyArray<readonly [number, number, number]>,
  /** The ground is level with the lane this far each side of it, which is up
   *  to the walls, and then eased into what is there. */
  flat: 3.6,
  ease: 3.4,
  /** The hill is put right as well, as far as this from the lane, and across
   *  to this far each side of its middle. */
  near: 16,
  half: 3.4,
  /** The ground is this much lower than the road is laid by. */
  under: 0.1,
  /** How many times over the posts of the ground are moved to fit, and how
   *  much of the way each time. More only sets them swinging. */
  passes: 5,
  give: 0.15,
};

/** The yard behind Actons, more than three metres below Lower O'Connell Street
 *  with a wall straight up to it: world/actonsYard.ts. The ground is only known
 *  every five metres, and the street's had been carried out over the yard in a
 *  row of humps. */
export const ACTONS_YARD = {
  /** Down the middle of the street, and how far to each side of it nobody sees
   *  the ground: out to the back of the wall, and of the pavement across from
   *  it. */
  street: [
    [47, 183],
    [54, 208],
    [51, 227],
    [69, 257],
    [85, 281],
    [112, 323],
  ] as ReadonlyArray<readonly [number, number]>,
  hidden: 4.5,
  /** How high the yard is, as it was measured from the air every two metres: z,
   *  the first x, and then each on from there. The first few of each row are
   *  by the wall, where what was measured is half the yard and half the street,
   *  and are as the yard is just clear of it; but for the first three rows,
   *  where a bank goes up to the corner of the street. */
  measured: [
    [238, 64, [6.3, 5.2, 4.3, 3.8, 3.7, 3.6, 3.4, 3.2]],
    [240, 66, [5.9, 4.4, 3.8, 3.8, 3.6, 3.6, 3.5, 3.3]],
    [242, 66, [5.9, 4.5, 3.8, 3.8, 3.7, 3.7, 3.6, 3.4]],
    [244, 68, [3.8, 3.8, 3.8, 3.8, 3.7, 3.7, 3.4, 3.3]],
    [246, 70, [3.7, 3.7, 3.7, 3.8, 3.5, 3.3, 3.3, 3.1]],
    [248, 70, [3.5, 3.5, 3.5, 3.5, 3.2, 3.2, 3.1, 2.9]],
    [250, 72, [3.3, 3.3, 3.3, 3.2, 3.1, 3, 2.8, 2.8]],
    [252, 74, [3.3, 3.3, 3.3, 3.2, 3.1, 3, 3, 2.7]],
    [254, 74, [3.3, 3.3, 3.3, 3.2, 3.2, 3.1, 2.9, 2.9]],
    [256, 76, [3.2, 3.2, 3.2, 3.1, 3.1, 3.2, 3.3, 3.1]],
    [258, 76, [3.2, 3.2, 3.1, 3.2, 3.3, 3.7, 3.6, 3.4]],
    [260, 78, [3.2, 3.2, 3.3, 3.9, 4, 3.9, 3.7, 3.4]],
    [262, 80, [3.4, 4, 4.4, 4.3, 4.2, 4, 3.7, 3.4]],
    [264, 80, [3.9, 4.5, 5, 4.6, 4.5, 4.2, 4, 3.7]],
  ] as ReadonlyArray<readonly [number, number, ReadonlyArray<number>]>,
  every: 2,
  /** What is round it is kept as it is, this far out. */
  round: 14,
  /** How many times over the posts of the ground are moved to fit, and how much
   *  of the way each time. */
  passes: 300,
  give: 0.06,
  /** And how much right behind the pavements, this far out from `hidden`. */
  firm: {out: 1.5, give: 0.1},
};

/** The top of Saint John's Hill, beside the Municipal Hall: world/layBy.ts. */
export const LAY_BY = {
  /** Down the middle of the road there. */
  road: [
    [59.9, 396.1],
    [76.2, 405.9],
    [96, 415.8],
  ] as ReadonlyArray<readonly [number, number]>,
  /** What is level with it, as far as the garden wall; how far under it, and how
   *  near a post of the ground is to be to be moved. For the last two see
   *  BRICK_LANE. */
  ring: [
    [62.5, 397.5],
    [64, 391],
    [73, 392.5],
    [76.5, 396.8],
    [81, 398.8],
    [85.4, 402.8],
    [89, 407.4],
    [90, 411.5],
    [76.2, 405],
  ] as ReadonlyArray<readonly [number, number]>,
  under: 0.3,
  near: 2.5,
  passes: 12,
  give: 0.15,
  /** What is laid over it: how far out from the middle of the road that goes,
   *  so many metres along. It starts `edge` out and this far `below` the road,
   *  in pieces this big, and comes down to the grass over the last of it. */
  wide: [
    [3, 4.7],
    [12.3, 4.7],
    [13.6, 6.9],
    [20.2, 8],
    [25.5, 6.7],
    [30.6, 4.4],
    [35.4, 4],
  ] as ReadonlyArray<readonly [number, number]>,
  edge: 1.7,
  below: 0.02,
  piece: 0.8,
  eases: 1.4,
  color: 0x77736f,
  /** The low one is far enough back for tyres to go in front of it. */
  walls: [
    {
      face: "rubble",
      tall: 1.8,
      deep: 3,
      ivy: true,
      line: [
        [75.4, 397.4],
        [80.8, 399.3],
        [85, 402.9],
        [88.5, 407.3],
        [92.7, 409.6],
      ],
    },
    {
      face: "capped",
      tall: 0.85,
      deep: 1.5,
      ivy: false,
      line: [
        [64.6, 395.2],
        [73, 400.2],
      ],
    },
    {
      face: "hedge",
      tall: 1.15,
      deep: 1.5,
      ivy: false,
      line: [
        [65, 394.4],
        [72.4, 398.8],
      ],
    },
  ] as ReadonlyArray<{
    face: "rubble" | "capped" | "hedge";
    tall: number;
    deep: number;
    ivy: boolean;
    line: ReadonlyArray<readonly [number, number]>;
  }>,
} as const;

/** Ground that stands up through a road is let down until it is under it. */
export const SETTLE = {
  /** Metres from one place it is looked for to the next. */
  every: 1,
  /** How far under the top of the road it is to be. */
  under: 0.04,
  /** Any more than this over the road, and it is not the ground of that road
   *  but the top of a bank that it goes along the foot of. */
  most: 1.2,
  passes: 25,
};

/** The ways from the road to the front doors: see world/paths.ts. */
export const PATHS = {
  /** Nobody's drive is longer than this, metres, unless the map drew it. A
   *  farm's can be. */
  longest: 240,
  /** How far from its door a path may turn to get round next door. */
  bend: 45,
  /** A front this near the road has paving all the way across to it. */
  pavedTo: 7,
  /** How wide a garden path is, and a drive wide enough for a car, which is
   *  what a front further than this from the road gets. */
  path: 1.6,
  drive: 3.1,
  driveFrom: 5,
  /** Half the width of each kind of road, as ROADS.widths. */
  halfRoad: [3.7, 3.2, 2.8, 2.5, 1.7, 1.4, 0.85, 1.1],
  colour: "#807e7a",
  /** A terrace whose doors open on a footpath with a lawn beyond it, and
   *  that no path crosses: Roseabbey Park. West, north, east and south;
   *  and anywhere else there is none. */
  none: [
    [-480, 5, -372, 24],
    // Man Friday, whose path is its own: world/manFriday.ts.
    [340, 75, 372, 108],
    // Ballinacubby Estate, whose yards and paths are all drawn.
    [-390, 112, -275, 222],
    // Rathbeg, whose drives are all drawn.
    [-728, -530, -563, -444],
    // Blacks Distillery: world/blacks.ts.
    [-1185, 570, -1060, 700],
    // The terrace over the Eastern Road: it is reached from the lane behind,
    // and there is a wall as high as a man between its gardens and the road.
    [372, -240, 535, -128],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
};

/** The parts an estate house is dressed with, metres, as measured by eye
 *  against the doors of Eltin's Wood and The Court. */
export const ESTATE = {
  /** The gable over the front: how wide, the most of the front it may take,
   *  its steepness, and how far it stands out, which has to clear the edge
   *  of the main roof (BUILD.overhang). */
  peak: {timber: 2.7, plain: 4.6, share: 0.72, pitch: 0.95, out: 0.36},
  beam: 0.13,
  beamColor: 0x3f464e,
  /** The bay window: width, depth, sill, head and the top of its lid. */
  bay: {width: 2.1, out: 0.55, sill: 0.8, head: 2.15, lid: 2.72},
  /** The roof over the door: width, depth, height of its edge, rise. */
  porch: {width: 1.7, out: 0.8, y: 2.35, rise: 0.62},
  brickFoot: 0.72,
};

/** The small solid parts of a building: see world/trimmings.ts. */
export const TRIM = {
  /** Which way every aerial and every dish looks, radians from east toward
   *  south: at the mast over the hill to the north, and at the satellite low
   *  in the south-east. */
  transmitter: -2.2,
  satellite: 1.2,
  /** Beyond this many metres the smallest parts are not drawn, nor beyond
   *  this many the sills, reveals and surrounds of windows, which by then
   *  are a quarter of a pixel. */
  seenFrom: 320,
  edgesFrom: 700,
  /** And beyond this many the upright faces of the kerbstones. */
  kerbsFrom: 800,
  /** Thickness of a roof at its edge, and how far it hangs past a gable: in
   *  the old streets the slates stop flush with the wall. */
  roofThick: 0.13,
  verge: [0.28, 0.05] as const,
  /** Share of houses with each of these. */
  band: 0.45,
  quoins: 0.14,
  dish: 0.22,
  aerial: 0.4,
  rooflight: 0.22,
  /** ...and share of fronts in the painted streets with flowers out. */
  flowers: 0.34,
  awning: 0.2,
};

export const PALETTE = {
  pot: 0xa8593a,
  stilt: 0x8b8f92,
  balconyRail: 0xa9bcc6,
  /** Render, as most Irish houses are: whites, creams, greys. */
  plainWalls: [
    0xf2efe6, 0xefe8d6, 0xe9e2cf, 0xf5f3ee, 0xe3ddcf, 0xd9d6cc, 0xece4c8,
    0xdcd3bd, 0xf0ead9, 0xcfcabd,
  ],
  /** The fronts Kinsale is known for, as seen along Pearse Street, Main
   *  Street and the Milk Market: strong and saturated — cobalt, emerald,
   *  crimson, mustard — with the odd charcoal or slate-hung front between. */
  brightWalls: [
    0xe8b93a, 0xe0432f, 0x1f5fb0, 0xd42a4a, 0x2f9a63, 0xe9853a, 0x7a4f9a,
    0xf2cf3f, 0x1f8f96, 0xe07a93, 0x8fb7d9, 0xc0392f, 0x2f4f8f, 0xf2a7a0,
    0x4fa84f, 0xd9a32a, 0xa82a3f, 0x4a84cc, 0xf0e3a0, 0xf4f0e6, 0x4a4b50,
    0x3a3d42, 0xe85a3a, 0xb34a2f,
  ],
  /** Slate: blue-grey, some of it weathered darker or browner. */
  roofs: [0x565d66, 0x4d535c, 0x60656b, 0x585a5e, 0x6a6c6f, 0x4a4f57, 0x5d5852],
  flatRoof: 0x8a8c8a,
  /** Front doors, where nobody has seen the real one. */
  doors: [
    0x2f4a63, 0x7a1f24, 0x1f4a3a, 0x1d1d1f, 0xc9a227, 0x5b2a5e, 0x8a5a36,
    0x2c6e8f, 0xf1efe8,
  ],
  /** Shopfronts, likewise: the deep colours they are painted in. */
  shopfronts: [
    0x1f3a5f, 0x7a1f24, 0x1f4a3a, 0x222326, 0x4b3a63, 0xc9a227, 0x1f6f78,
    0xb8452f,
  ],
  gutter: 0x2b2c2e,
  sill: 0xd8d4c8,
  frame: 0xf6f4ee,
  /** The rendered ground floor under a slate-hung upper one. */
  underSlates: 0xe8e2d2,
  chimney: 0xa49a8c,
  stone: 0x8f8a7e,
  /** The forts' rubble: darker and browner than dressed church stone. */
  fortStone: 0x77715f,
  fortGrass: 0x6a9446,
  timber: 0x7a5f45,
  sheds: [0x9aa39a, 0x7f8f7a, 0xb5b0a2, 0x6f7f72, 0xa09482],
  shedRoofs: [0x6f7a72, 0x8a4f3f, 0x5f6b62, 0x7d8280, 0x4f6a57],
};

export const ROADS = {
  /** Width in metres and colour of each kind of road, in the map's order:
   *  main road, through road, street, pedestrian street, service lane, farm
   *  track, footpath, steps. */
  widths: [7.4, 6.4, 5.6, 5, 3.4, 2.8, 1.7, 2.2],
  colors: [
    0x56585b, 0x5a5c5e, 0x606264, 0xa39c8c, 0x6c6c6a, 0x8f8367, 0xb3a98f,
    0x9c978c,
  ],
  /** How far a road stands proud of the ground, metres. Coplanar faces
   *  flicker; this is the smallest gap that survives a view from across the
   *  harbour. Busier roads sit a hair higher so they win at a junction. */
  lift: 0.12,
  liftStep: 0.012,
  /** Longest stretch between two points of a road, metres. The ground bends
   *  every 10 m, and a road that only touched it at the map's own points
   *  would cut through every rise in between. */
  step: 3.5,
  /** The same for a footpath, which lies on the ground just as it is. */
  pathStep: 1.2,
  /** Height of a bridge deck over the water at its middle, metres, and the
   *  least it clears the tide anywhere. */
  bridgeRise: 2.5,
  /** What stops people walking off the side of one. It goes higher above the
   *  road than the parapet does, as it is their head that is kept out of
   *  walls and not their knees; a little way below; and is this thick. */
  bridgeStop: {high: 1.9, low: 0.5, thick: 0.4},
  bridgeClearance: 5.5,
  /** A causeway: a road on a bank of stone across the water, with a wall down
   *  each side. How far over the tide it is, half its width between the walls,
   *  and how long it takes to narrow to that from the road at each end. */
  causeway: {clear: 2.7, half: 2.7, taper: 14, wall: 0.95, thick: 0.4},
  /** Levelling the ground for the roads (world/grading.ts). Kinds from this
   *  one on — footpaths and steps — take the hill as they find it. */
  gradeBelowKind: 6,
  /** Level ground past each edge of the roadway, metres. The ground bends
   *  every 10 m, so less than a post's spacing here and a road could pass
   *  between two posts without either being levelled for it. */
  gradeShoulder: 8,
  /** Then this much bank or cutting to get back to the hill. */
  gradeVerge: 16,
  /** The same two where the ground was measured from the air, and not from a
   *  satellite: just enough that no road passes between two posts. */
  sure: {shoulder: 2, verge: 1},
  /** And below the edge of one that runs along a cliff the ground goes down no
   *  more steeply than this, metres to the metre, for so many metres out. Any
   *  steeper, and all of it is between one post and the next: a row of peaks. */
  cliff: 1.4,
  brow: 5,
  /** How often along a road the ground is told its height, metres. */
  gradeStep: 4,
  /** How far each way a road's height is averaged, in metres, twice over:
   *  enough to keep a hill and lose a bump. Not where it was measured. */
  gradeSmooth: 20,
  /** On a bank between two roads the ground is let hang from one to the
   *  other: it is held level this far past the edge of each, and settled this
   *  many times over. */
  gradeKeep: 6.5,
  gradeSettle: 60,
  /** Ground lower than this, metres, is shore: left as it is. */
  gradeAbove: 1.2,
  /** No road climbs faster than this, metres a metre: the steepest hill in
   *  the town is about one in four. */
  steepest: 0.25,
  /** Times a road's own heights are averaged along its length. */
  easePasses: 6,
  /** White line down the middle of the two biggest kinds: width, and the
   *  length of a dash and of a gap. */
  lineWidth: 0.16,
  /** Where the roads have neither that nor a pavement, however many houses are
   *  along them: round Sandycove. West, north, east and south. */
  rural: [
    [-760, 2780, 260, 3480],
    // And up at the Friary, where there is a wall down each side.
    [-296, -266, -196, -236],
    // And in Ballinacubby Estate: tarmac from kerb to kerb, and then grass.
    [-392, 112, -275, 219],
    [-392, 112, -334, 226],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** Where there is nothing down the middle: Farm Lane, but for the bend at
   *  the top of it. */
  unmarked: [
    [398, -965, 830, -585],
    [150, -975, 240, -940],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** And where they have the line but no pavement: the causeway. */
  bare: [[-1112, 685, -880, 872]] as ReadonlyArray<
    readonly [number, number, number, number]
  >,
  dash: 3,
  gap: 6,
};

/** The Archdeacon Duggan Bridge, on the way to the Dock: world/dugganBridge.ts.
 *  Read off pictures from overhead and from both ends. All in metres; how far
 *  along is from the town end, and how far out is from the middle. */
export const DUGGAN = {
  name: "Archdeacon Duggan Bridge",
  /** Its footpaths have no name on the map, and start in here. West, north,
   *  east and south. */
  within: [-380, 1230, -130, 1500] as const,
  /** No bushes this near where its footpaths start: a spot, and how far. */
  kept: [
    [-359, 1239, 7],
    [-142, 1488, 5],
  ] as ReadonlyArray<readonly [number, number, number]>,
  /** Between one set of corners and the next. */
  step: 2,
  /** How far it is higher in the middle than a straight line between its ends:
   *  the real one looks level, and is not quite. */
  rise: 0.7,
  /** Half widths: to the kerb, to the back of the path, to the outer edge. */
  road: 3.7,
  path: 5.7,
  edge: 6.05,
  crown: 0.06,
  kerb: 0.18,
  /** The path over the road, and the lump the railing stands on over that. */
  high: 0.14,
  upstand: 0.17,
  /** The slab, from the top of the road; and four beams under it, whose bottoms
   *  curve from so deep over a pier to so shallow half way to the next. */
  slab: 0.5,
  beams: [5, 1.7],
  beam: 0.55,
  shallow: 1.15,
  deep: 2.15,
  /** How far along each pier is, and the wall it leaves each bank by. The first
   *  few spans are short. */
  piers: [28, 44.8, 65.6, 89.5, 118.9, 149, 179, 209, 240, 270.5, 300.6],
  abutments: [12.8, 330.5],
  /** A pier: across the bridge, and along it. */
  pier: [10.2, 1.7] as const,
  /** What it stands on: half its length and half its width, round at both ends,
   *  its top, where the weed on it stops, and how deep it goes. */
  foot: {long: 7.6, half: 1.9, top: 1.1, tide: 0.5, bottom: -15, sides: 24},
  /** Lengths of what stops people at the sides. */
  stops: 8,
  railing: {bay: 2.1, post: 0.075, tall: 1, low: 0.12, every: 0.17, bar: 0.026},
  /** In place of the bars, on the harbour side. Its letters are cut in the old
   *  Irish hand, in which a T looks like a C. */
  plaque: {
    bay: 2,
    wide: 1.05,
    tall: 0.56,
    lines: [
      ["CORK COUNTY COUNCIL", 0.66],
      ["ARCHDEACON T.F. DUGGAN BRIDGE", 0.8],
      ["OPENED ON 24TH JANUARY 1977 BY", 0.64],
      ["JAMES TULLY T.D.", 0.66],
      ["MINISTER FOR LOCAL GOVERNMENT", 0.66],
      ["ENGINEER CYRIL ROCHE B.E.", 0.56],
      ["CONTRACTOR H.M.C. CONSTRUCTION CO.", 0.56],
    ] as ReadonlyArray<readonly [string, number]>,
  },
  /** Which side, 1 being upstream, and from where to where. */
  barriers: [
    {side: 1, from: 4, to: 150},
    {side: -1, from: 272, to: 326},
  ],
  lamps: {
    tall: 8,
    arm: 1.7,
    upstream: [16, 47, 78, 109, 140, 171],
    harbour: [207, 239, 271, 301, 327],
  },
  bollards: [
    [-1, [2, 5.2, 8.4, 11.6]],
    [1, [2, 5.2, 8.4]],
  ] as ReadonlyArray<readonly [number, ReadonlyArray<number>]>,
  /** Double yellow lines at the town end: how far out each is, and how far
   *  along they go. */
  yellow: {out: [3.2, 3.4], to: 62},
  /** Between one joint in the path and the next. */
  joint: 2.9,
  colors: {
    road: 0x66676a,
    path: 0xb3a899,
    kerb: 0xa79d90,
    upstand: 0x7a7164,
    beam: 0xb5ac9c,
    pier: 0xb9b0a0,
    wet: 0x5a5a47,
    under: 0x8d867a,
    rail: 0xd9d3bb,
    steel: 0x9aa0a3,
    yellow: 0xd9a93a,
  },
};

/** The bridges over the River Stick, on the R600 north-east of the town
 *  (world/roads.ts). Off the satellite picture and Street View: the road
 *  crosses twice on a bank barely over the tide, level, with a steel crash
 *  barrier each side and grass and scrub down to the mud. No hump, and nothing
 *  of stone but one pillar. */
export const STICK = {
  /** The bridges built like that, by where they start: x and z, then x and z.
   *  Eastern Bridge, the one up by Ringnanean Wood, and the footbridge beside
   *  that. */
  low: [
    [1950, -1350, 1980, -1310],
    [2315, -1815, 2355, -1755],
    [2335, -1705, 2355, -1690],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** The old Eastern Bridge beside the new one, given up and grown over. */
  old: [1795, -1325, 1815, -1305] as const,
  /** The least the deck is over the tide, metres. */
  clear: 2.4,
  /** The slab and its edge, seen from the water. */
  depth: 0.8,
  /** A wall at each end, down into the mud. */
  bed: -3,
  /** The crash barrier: posts so far apart and so tall, and two rails, each
   *  from and to a height over the road. */
  barrier: {
    every: 2,
    post: 0.12,
    tall: 1.1,
    rails: [
      [0.45, 0.76],
      [0.98, 1.1],
    ] as ReadonlyArray<readonly [number, number]>,
    out: 0.35,
  },
  /** The footbridge's handrail: posts, and a top rail and a middle one. */
  handrail: {every: 1.6, post: 0.07, tall: 1.1, mid: 0.55, bar: 0.06},
  /** The old one's low rubble wall each side, and what is growing on it. */
  parapet: {tall: 0.6, thick: 0.4},
  /** The pillar of rough stone at the north end of Eastern Bridge, on the
   *  side of the old one, with a round bronze plaque at each end of the face to the
   *  road: middle, which way it runs, length, thickness, height over the road,
   *  and the plaques' radius and height. */
  pillar: {
    at: [1964.6, -1342.8] as const,
    along: [-0.378, 0.925] as const,
    long: 4.2,
    thick: 0.8,
    tall: 1.6,
    plaque: 0.42,
    plaqueAt: 0.85,
  },
  /** Along the creek there is no quay wall: x and z, then x and z. Where a
   *  road's middle is this near the water its bank is faced with rock, and
   *  the shore is moved out to make room for it if it has to be; but only a
   *  road more than twice this wide, and not the old lanes, given up. */
  shore: [1600, -2200, 2700, -1000] as const,
  rocky: 12,
  rockyHalf: 2.5,
  colors: {
    concrete: 0xa4a29a,
    steel: 0xa9b0b2,
    rubble: 0x7b766b,
    moss: 0x6f7a45,
    bronze: 0x4a4334,
  },
};

/** Where the land meets the water: see world/shore.ts. */
export const SHORE = {
  /** The shore is walked in steps this long, metres. */
  step: 2.5,
  /** An open shore: how far in it takes to reach the height of the land,
   *  how steep it is at the water, how fast the bed falls away outside. */
  run: 14,
  slope: 0.22,
  bed: 0.2,
  /** Where the ground was measured from the air it is right from this far in,
   *  so it is only made up nearer than that. No more than from one post to the
   *  next, or the lanes that keep to the water go down the beach with it. */
  sureFrom: 4,
  /** The quays and the reclaimed middle of the town stand this far above
   *  the tide, which the elevation data does not know. */
  floor: 2.2,
  /** It is walled where a road's middle runs this near the water, or a
   *  house stands this near; but a house where the land behind is higher
   *  than this is on a cliff and not a quay. */
  roadNear: 24,
  houseNear: 20,
  highest: 11,
  /** Inside the town, where every road by the water is on a quay whatever
   *  the elevation data says: how "town" a spot must be. */
  townEdge: 0.02,
  /** Height of the ground behind a wall, and how steeply it may climb from
   *  there, in town and out of it, until this far back. */
  quay: 2.7,
  climb: [0.11, 0.3] as const,
  lowTo: 120,
  /** Steep wooded banks with a path along their foot: where, as x and z then
   *  x and z, and how far in the path reaches; how high it is; then how
   *  steeply the bank goes up, and how far in this is seen to. */
  banks: [
    [535, -20, 1345, 600, 13],
    // The headland south of the Dock beach, and the one James Fort is on:
    // no path, only bramble down to the rocks.
    [640, 1203, 745, 1900, 3],
    [700, 985, 880, 1116, 3],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  bankFoot: 3.2,
  bankClimb: 0.95,
  bankTo: 60,
  /** The path ends in a wall, a strip of scrub, and then a low cliff: how
   *  much there is between path and cliff, and the furthest the shore is
   *  moved out to make room for it. */
  bankSpare: 4.2,
  bankPush: 9,
  /** Down the cliff, a row at a time: how far out it is, what share of the
   *  height of the ground above, how much more, and how rough. The first two
   *  are turf hanging over; the last few are under weed, and under water. */
  crag: [
    [-0.9, 1, 0.06, 0],
    [0.15, 1, -0.12, 0.12],
    [0.3, 0.72, 0, 0.3],
    [0.75, 0.42, 0, 0.42],
    [1.1, 0.12, 0.35, 0.4],
    [2.3, 0, 0.12, 0.45],
    [4.2, 0, -0.6, 0.5],
    [8, 0, -3, 0],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  weedFrom: 4,
  crags: [0x3b3833, 0x322f2c, 0x45413b, 0x383531],
  turf: 0x54692f,
  boulders: 0.55,
  /** Roads on a sea wall for their whole length, however high the elevation
   *  data has the hill behind. Seen in photographs from the air. */
  walled: ["Pier Road", "The Low Road"] as ReadonlyArray<string>,
  /** Roads by the water with only a bank below them. Seen in Street View. */
  natural: ["Scilly Walk", "Castlepark", "High Road"] as ReadonlyArray<string>,
  /** But the road to the Dock is on a sea wall for the end nearest it, with the
   *  water right up to that; and where it stops there is bramble from the road
   *  down to the rocks. Seen in Street View, and from above. Each is x and z,
   *  then x and z. */
  dockWall: [430, 1000, 522, 1219] as const,
  /** And so is the river road, all the way from Viking Wharf to the park by the
   *  bridge: the road, its pavement, and the wall. */
  riverWall: [-214, 915, 175, 1110] as const,
  /** Metres from the edge of the road to the face of the wall: on the way to the
   *  Dock, which has no pavement, and by the river. The wall is moved in to it
   *  by no more than `dockIn`. */
  dockSpare: 0.9,
  riverSpare: 2.5,
  dockIn: 3,
  /** Where a road goes out on to a bridge there is no wall: for this much
   *  more than the road is wide, each side, and so far out from its end. */
  bridgeSpare: 0.6,
  bridgeEnd: 25,
  /** How far in from it the ground is level. */
  dockFlat: 10,
  /** The river road is level, with the park on one side of it, and is cut into
   *  the rock on the other. The heights the map comes with have it going over a
   *  hill of thirteen metres, which is the trees. Which road, and where; how far
   *  from the middle of it the rock starts, how steep that is, and how far out
   *  it goes; how wide the ground beside it is levelled and then eased; and
   *  from where to where, going west, it climbs to the bridge. */
  riverRoad: {
    name: "Pier Road",
    box: [-372, 915, 175, 1250],
    ledge: 7.5,
    climb: 1.6,
    reach: 60,
    shoulder: 4.5,
    verge: 6,
    rise: [-290, -360],
    top: 7,
  } as const,
  dockRocks: [-125, 1219, 440, 1480] as const,
  /** The cobbled walk by the marina, with its bollards and chains, runs
   *  through this rectangle: x and z, then x and z. It begins past the
   *  slip by the Town Park: north of that, cars are parked nose-in to a low
   *  rubble wall, which is in world/townPark.ts. */
  promenade: [110, 245, 345, 520] as const,
  /** Gaps shorter than this in a wall are walled too; walls shorter than
   *  this are left out; and one is never moved out further than this. */
  gapClosed: 26,
  shortest: 22,
  pushMost: 5,
  /** Its height is the ground's this far behind it, eased along its length
   *  this many times. */
  wallBack: 4,
  /** The ground out in front of a wall is as high as its top, out of sight,
   *  but not this near to where the wall stops, or this much of how far out
   *  it is. */
  wallEnd: 1.5,
  wallTaper: 0.7,
  /** The highest the top of a quay with a house over it may be where the
   *  ground was measured. The bank goes up behind it, not the quay. */
  sureQuay: 3.2,
  /** And how steeply the ground goes up behind it, a metre for each metre. */
  sureBank: 1,
  easePasses: 10,
  /** The bottom of the wall, and how far its foot stands out past its top. */
  deep: -4,
  batter: 0.22,
  /** Weed grows up to here above the middle of the tide. */
  tide: 0.55,
  /** The wall along the edge of the road: thigh-high rubble. */
  parapet: 0.82,
  parapetThick: 0.45,
  copingWide: 0.55,
  promenadeWide: 4.2,
  bollardEvery: 2.6,
  stone: 0x8b867a,
  rubble: 0x7d776a,
  weed: 0x3f4231,
  /** Where the bank below a road is woods down to the water, with the wall up
   *  at the road: x and z, then x and z. */
  wooded: [
    [398, -36, 445, 60],
    [318, 38, 400, 100],
    // The narrow creek up from the bridge on the way to Sandycove. With a wall
    // on one bank only, the ground behind it was carried out across the water
    // to the other and stood up out of it in slabs.
    [-760, 2165, -470, 2262],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** The farm track along the south bank of that creek is just above the tide,
   *  and climbs to the bridge at the end; the elevation data has it up in the
   *  treetops. Where, as x and z then x and z; how high at the water, how far
   *  in that goes, and how steeply it may climb from there; and how far from
   *  its middle the bank is brought up to it, which is as far as the bridge. */
  track: {
    box: [-760, 2205, -536, 2262] as const,
    foot: 1.5,
    level: 5,
    climb: 0.45,
    under: 5,
    bridge: 12,
  },
  /** The other bank of it goes up evenly to the road along the top. The
   *  elevation data took the trees on it for the ground, and had it twelve
   *  metres up as soon as it left the water: a cliff of bare earth. There is no
   *  LiDAR of it (the OPW's stops short, and is all noughts there), so this is
   *  the height of the road over how far it is from the tide. Where, as x and z
   *  then x and z; how high at the water; how steep; how far in it is seen to. */
  farBank: {
    box: [-760, 2165, -505, 2262] as const,
    foot: 1.2,
    climb: 0.33,
    reach: 80,
  },
  /** Round the head of the creek the wall is thin slates laid flat, and a
   *  bit taller: x and z, then x and z. */
  slated: [
    [404, -102, 452, -40],
    // The causeway by the marsh.
    [-1125, 690, -868, 905],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  slate: 0x858076,
  slatedTall: 1,
  /** Where there is rough grass behind the wall and no paving. */
  verges: [
    [-1125, 690, -868, 905],
    [430, 1040, 522, 1219],
    // The park by the bridge.
    [-366, 1100, -214, 1250],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** Where the wall along a road is open for a slip: the middle of the gap,
   *  and metres each side of it. */
  openings: [
    [441.3, -94.9, 2.2],
    // The steps down to the pier under James Fort.
    [-27, 1005.1, 1.5],
    // Sandycove.
    [-89.8, 3184.2, 3.2],
    // Each end of the Duggan Bridge.
    [-358, 1253, 7.2],
    [-146.5, 1492, 7.2],
  ] as ReadonlyArray<readonly [number, number, number]>,
  coping: 0xa39f94,
  setts: 0x8d877c,
  iron: 0x1b1c1e,
};

/** Roads, kerbs and pavements as one surface: see world/streets.ts. */
export const STREETS = {
  /** Named streets in the middle of town with no yellow lines, because they
   *  are estates. Those with no name have none either. */
  unlined: [
    "Ballincubby Estate",
    "Ballinacubby",
    "Rectory Court",
    "The Orchards",
    "Presentation Terrace",
    // Not an estate, but there are none up there either.
    "Lower Catholic Walk",
    // This has broken ones down the edges: world/farmLane.ts.
    "Farm Lane",
    "Carmel Avenue",
    "Four Winds",
    "Featherbed Lane",
    // They park along the one side of these, and there are none down either.
    "Cork Street",
    "Barrack Street",
    "Watersland",
  ] as ReadonlyArray<string>,
  /** Lanes that are tarmac from one wall to the other: no pavement and no
   *  yellow lines, and this much room left at each side. */
  lanes: [
    "Chairman's Lane",
    "Saint John's Hill",
    "Friary Lane",
  ] as ReadonlyArray<string>,
  /** Where they have yellow lines after all: x, z and how far round. The foot
   *  of Saint John's Hill, and the top of it by Burke's Lane. */
  laneLines: [
    [181, 458.5, 9],
    [113, 424, 13],
  ] as ReadonlyArray<readonly [number, number, number]>,
  laneGap: 0.12,
  /** Of those, the ones that are brick all the way across and have no yellow
   *  lines: where each begins. */
  bricked: [[94.1, 385.7]] as ReadonlyArray<readonly [number, number]>,
  /** Longest stretch of a road taken as straight in height, metres. */
  step: 4,
  /** The squares the surface is worked out in, metres, unless QUALITY says
   *  otherwise. The kerb is found exactly along the sides of these, so
   *  straight runs come out straight whatever the size; this only sets how
   *  round a corner is. */
  cell: 1.5,
  /** Half of any road is at least this share of one of those. The squares are
   *  cut in two from corner to corner, and a road has to be as wide as that is
   *  long: any less, and a lane that crosses them on the slant slips between
   *  the corners, and has a hole from one side of it to the other. */
  leastOfCell: 0.71,
  /** How far from a road's edge anything is worked out: a pavement and a
   *  square beyond it. */
  reach: 6,
  /** The ground is let come this far short of a pavement, metres, before it
   *  is put right: the ragged edge of the grass hides less. */
  verge: 0.1,
  /** Width of pavement on a main road, a through road and a street. */
  pavement: [2, 1.8, 1.6] as const,
  /** Roads with a footpath down one side only, whatever is built along them,
   *  of brown brick or of flags: where, x and z then x and z; a spot on the side
   *  that has none; and how wide. */
  footpaths: [
    {
      road: "The Low Road",
      box: [402, -103, 456, 48],
      away: [420, -40],
      wide: 1.8,
      brick: true,
    },
    // Past The Spaniard and Man Friday: the wall is right on the road.
    {
      road: "The Low Road",
      box: [325, 48, 420, 125],
      away: [355, 85],
      wide: 1.6,
      brick: false,
    },
    // Under the bank; the garden walls opposite are right on the road.
    {
      road: "Eastern Road",
      box: [263, -98, 373, -11],
      away: [345, -45],
      wide: 1.8,
      brick: true,
      yellow: true,
    },
    // And the first of it, from the fork: brick without a break past the
    // houses, up to them where they stand back, and nothing by the park wall.
    {
      road: "Eastern Road",
      box: [118, -17, 263, 30],
      away: [230, 60],
      wide: 1.8,
      brick: true,
      yellow: true,
      snug: true,
    },
    // Round the corner from it, up the one side of Featherbed Lane.
    {
      road: "Featherbed Lane",
      box: [322, -118, 372, -94],
      away: [345, -130],
      wide: 1.6,
      brick: true,
    },
    // On past the crossroads, under the gardens of the terrace, as far as the
    // filling station. Across from it the wood comes down to the road.
    {
      road: "Eastern Road",
      box: [374, -232, 570, -98],
      away: [470, -120],
      wide: 1.9,
      brick: true,
    },
    // Out New Road past SuperValu and the fire station, on that side only:
    // across from it there is a strip of grass and then the trees.
    {
      road: "New Road",
      box: [22, -470, 236, -232],
      away: [-100, -450],
      wide: 2.1,
      brick: true,
      yellow: true,
      snug: true,
    },
    // By the river to the bridge: on the side of the water, and nothing under
    // the rocks. The hill goes up from the edge of the road.
    {
      road: "Pier Road",
      box: [-372, 925, 160, 1242],
      away: [-900, 700],
      wide: 2,
      brick: false,
    },
    // From Actons to Denis Quay, on the side of the hotel; across from it the
    // quay is all setts, out to the water.
    {
      road: "Pier Road",
      box: [150, 209, 236, 369],
      away: [260, 250],
      wide: 2.3,
      brick: true,
    },
    // Farm Lane: past the mill, the field, the shop and Cluain Mara, and all
    // on the one side. The first is the lane down to the business park.
    {
      road: "Farm Lane",
      box: [440, -712.9, 589.9, -570],
      away: [540, -640],
      wide: 1.6,
      brick: false,
    },
    {
      road: "Farm Lane",
      box: [404, -952, 830, -580],
      away: [650, -800],
      wide: 1.8,
      brick: false,
    },
    // Along the front of the six houses, and nothing on the side of the hedge.
    {
      road: "Rathbeg",
      box: [-732, -480, -566, -410],
      away: [-640, -430],
      wide: 2.2,
      brick: true,
    },
    // Along the foot of the estate, and across from it only garden walls.
    {
      road: "Ballinacubby",
      box: [-334, 219, -286, 232],
      away: [-310, 245],
      wide: 1.5,
      brick: false,
    },
  ] as ReadonlyArray<{
    road: string;
    box: readonly [number, number, number, number];
    away: readonly [number, number];
    wide: number;
    brick: boolean;
    /** Yellow lines all the way along it, and none on the other side. */
    yellow?: boolean;
    /** Wider wherever a house stands a little back from it. */
    snug?: boolean;
  }>,
  /** Where walls pinch a street it narrows to fit between them, this far off
   *  each, but never to less than this half-width. */
  offWall: 0.45,
  narrowest: 1.5,
  /** Metres it narrows by at each side for each one along. */
  taper: 0.06,
  /** In the old streets the paving runs right up to the houses: across a gap
   *  of up to this much more than a pavement. */
  paveToWall: 3,
  /** Anywhere else, only across less than this: further back is a garden. */
  paveToHouse: 1.2,
  /** Streets with a path of a set width along each wall, and road for the rest
   *  of it: see world/wallToWall.ts. The paths are on the left and the right,
   *  going the way that the map's line does, and of brown brick. No path is
   *  more than `share` of the street, or the half of the road more than `most`;
   *  and a wall more than `far` off is not one of this street's. Read off
   *  Street View and the picture from above. */
  fromWalls: {
    streets: [{road: "The Glen", paths: [1.9, 1.6]}] as ReadonlyArray<{
      road: string;
      paths: readonly [number, number];
    }>,
    share: 0.2,
    most: 5.2,
    far: 10,
  },
  /** Streets with room to park along them, and so much wider on one side of
   *  the middle than the other. The map's line is between the two lanes, and
   *  stays there. Which side, going the way that line does: -1 is the left and
   *  1 the right. Then, all the way along it: x and z on that line, how far out
   *  the kerb is, and how wide the path is, or nothing if it goes up to the
   *  shops however far back they are. Beyond the ends it is as any other. Off
   *  Street View (October 2025) and the picture from above; the bays are in
   *  PEARSE_STREET. */
  kerbs: [
    // Market Square: vans park along the front of the pubs to unload, and the
    // paving behind them is wide enough for tables.
    {
      road: "Market Square",
      side: -1,
      yellow: false,
      line: [
        [-125.5, -65.1, 2.8, 9.5],
        [-121.6, -63.5, 3, 9.5],
        [-119.8, -61.6, 4.8, 9.5],
        [-111.4, -52.7, 4.8, 9.5],
        [-109.6, -50.8, 3, 9.5],
      ],
    },
    // Market Street, by Patsy's Corner: the map's line goes along the edge of
    // the path there, and the road is all to the south of it.
    {
      road: "Market Street",
      side: 1,
      yellow: true,
      line: [
        [-81, -56.8, 2],
        [-87.8, -53.9, 1.5],
        [-92, -52.4, 0.9],
        [-98, -50.2, 0.1],
        [-100.4, -49.3, 0.5],
      ],
    },
    {
      road: "Market Street",
      side: -1,
      yellow: true,
      line: [
        [-81, -56.8, 2.4],
        [-87.8, -53.9, 3],
        [-92, -52.4, 3.4],
        [-98, -50.2, 3.6],
        [-100.4, -49.3, 3.4],
      ],
    },
    // Market Place, with parking down both sides of it.
    {
      road: "Market Place",
      side: 1,
      yellow: false,
      line: [
        [-139.5, -42.2, 2.9],
        [-142.5, -42.24, 5.6],
        [-158.5, -42.38, 5.6],
        [-159.8, -42.4, 5],
        [-161.5, -42.17, 2.9],
      ],
    },
    {
      road: "Market Place",
      side: -1,
      yellow: false,
      line: [
        [-139.5, -42.2, 2.9],
        [-141.5, -42.23, 3.8],
        [-153, -42.33, 3.8],
        [-155, -42.35, 2.9],
      ],
    },
    // Four Winds: cars park with their noses to the terrace, and there is no
    // path on the side of the trees, only the kerb.
    {
      road: "Four Winds",
      side: 1,
      yellow: false,
      line: [
        [92.6, -77.4, 7.9, 1.8],
        [66, -90.73, 7.9, 1.8],
        [61, -93.24, 3.2, 1.6],
        [53.5, -97, 2.8, 1.6],
        [52.2, -103.5, 2.8, 1.5],
        [54.8, -111.4, 2.8, 1.5],
        [70.4, -144.2, 2.8, 1.5],
      ],
    },
    {
      road: "Four Winds",
      side: -1,
      yellow: false,
      line: [
        [92.6, -77.4, 2.8, 0.18],
        [53.5, -97, 2.8, 0.18],
        [52.2, -103.5, 2.8, 0.18],
        [54.8, -111.4, 2.8, 0.18],
        [70.4, -144.2, 2.8, 0.18],
      ],
    },
    // Cork Street: they park all along the lower side, and the old houses on
    // the other have hardly a step in front of them. The path is concrete.
    {
      road: "Cork Street",
      side: 1,
      yellow: false,
      brick: false,
      line: [
        [-137, -166.3, 2.8],
        [-132.6, -171.2, 3.8],
        [-103.5, -198.9, 4],
        [-91.8, -212.7, 4, 1.7],
        [-76.4, -232, 4, 1.7],
        [-56, -253, 4, 1.7],
        [-52.5, -256.6, 3, 1.7],
      ],
    },
    {
      road: "Cork Street",
      side: -1,
      yellow: false,
      brick: false,
      line: [
        [-137, -166.3, 2.4],
        [-132.6, -171.2, 2],
        [-103.5, -198.9, 1.9],
        [-91.8, -212.7, 2, 1.5],
        [-76.4, -232, 2.1],
        [-53, -256, 2.2],
      ],
    },
    // The hotel and the bicycle shop: parking along the kerb, then the paving
    // out to the crossing, and back in to the front of the post office.
    {
      road: "Pearse Street",
      side: -1,
      yellow: false,
      line: [
        [-47.5, -63.5, 3.7],
        [-44.5, -60.5, 5.6],
        [-43.8, -59.7, 5.6],
        [-13.1, -36.2, 5.6],
        [0.9, -25.1, 5.6],
        [12, -18.3, 5.6],
        [14.5, -16.8, 3.9],
        [25, -10.3, 3.9],
        [28.5, -8.2, 8.4],
        [31.7, -6.3, 9],
      ],
    },
    // The grocer's and the chemist's: they park with their noses to the kerb.
    {
      road: "Pearse Street",
      side: 1,
      yellow: false,
      line: [
        [-49, -65.5, 3.7],
        [-46, -62.3, 5.7],
        [-43.8, -59.7, 6],
        [-34, -52.2, 6.8],
        [-20, -41.5, 7.4],
        [1, -25, 7.2],
        [14, -17, 7.5],
        [16.5, -15.5, 3.9],
      ],
    },
    // The bank and the supermarket the same, and then along the kerb again.
    {
      road: "Long Quay",
      side: 1,
      yellow: false,
      line: [
        [90, 14.1, 3.7],
        [87.5, 13.4, 6],
        [66, 7.8, 6.2],
        [63.5, 7.1, 8.4],
        [58.3, 5.6, 8.9],
        [47, 0.6, 9.2],
        [31.7, -6.3, 9],
      ],
    },
    // Paved from the road to the Commercial Hall, and along the car park.
    {
      road: "Long Quay",
      side: -1,
      yellow: true,
      line: [
        [83, 12.3, 3.7, 3],
        [76, 10.5, 3.7, 4.5],
        [60, 6, 3.7, 5],
        [55, 4.1, 3.7, 6],
        [48, 1, 3.7, 10.6],
        [36, -4.4, 3.7, 8.3],
        [33, -5.7, 3.7, 4],
      ],
    },
  ] as ReadonlyArray<{
    road: string;
    side: number;
    yellow: boolean;
    /** Its path is of brown brick, unless this says not. */
    brick?: boolean;
    line: ReadonlyArray<readonly [number, number, number, number?]>;
  }>,
  /** Those are looked at this often along them, metres, and a path is looked
   *  for out to this far from the kerb. */
  kerbStep: 1.5,
  kerbPath: 9.5,
  /** But not here, x, z and metres round: the foot of the steps from New
   *  Road, which has a building near it on the other side only. */
  standard: [[3, -202, 16]] as ReadonlyArray<readonly [number, number, number]>,
  /** Height of a kerb. */
  kerb: 0.12,
  /** But down to this along the front of the car park across from Perryville,
   *  on that side of the middle of the road, for the kart to get out over; and
   *  how many metres it takes to come up again. */
  dropped: {
    kerb: 0.04,
    ease: 3,
    ring: [
      40, -2.6, 58.3, 5.6, 74.6, 10.2, 82.1, 12.1, 89.7, 14, 107.5, 17.7, 118.6,
      18.3, 126.7, 22, 126.7, 45, 40, 45,
    ] as ReadonlyArray<number>,
  },
  /** The ground behind a pavement is brought up to it, or it is a ditch along
   *  the front of every garden: to so much under it, all of the way out to
   *  this many metres from the kerb, and then less and less. Ground further
   *  below than `deep` is a real drop, and is left: a little less than that is
   *  brought up some of the way. */
  behind: {
    under: 0.02,
    level: 7,
    fade: 6,
    near: 2.2,
    deep: 3,
    /** And no more than this where it was measured: what is further down than
     *  that is a yard below the street, with a wall between them. */
    sure: 0.5,
    /** Then it is gone over so many times more, at these distances behind the
     *  pavement, metres. */
    strip: [0.3, 1.5] as const,
    passes: 12,
  },
  /** How near a kerb has to be found to where it is, metres. */
  cutSlack: 0.01,
  /** The yellow lines: world/yellowLines.ts. Metres, all of it. */
  yellow: {
    /** The middle of each in from the kerb, and how wide they are. */
    lines: [0.28, 0.47] as const,
    thick: 0.09,
    color: 0xe6bc46,
    /** They are one ribbon: its middle, which is halfway between them, and how
     *  far it goes to each side, which has to take in both and a little for
     *  their soft edges. */
    inset: 0.375,
    ribbon: 0.2,
    /** The squares the way it runs is looked for in; the steps it is laid in;
     *  and how many times its corners are eased. */
    fine: 0.5,
    step: 0.6,
    ease: 3,
    /** Over the street, so as not to flicker with it. */
    proud: 0.006,
    /** Any shorter than this is left out. */
    shortest: 2,
  },
  /** A kerb is drawn in one piece for as far as it is straight to within
   *  this, metres, and never longer than that. */
  kerbSlack: 0.012,
  longestKerb: 40,
  kerbColor: 0xb4b0a6,
  bankColor: 0x5d5a45,
  /** Where the ground is higher than the pavement by less than this, metres,
   *  there is an edging of stone between them, and not a bank of earth. */
  edging: 0.7,
  edgeColor: 0xc4beb2,
};

export const STREET = {
  /** Road paint, a little off white as it is once driven on. */
  paint: 0xe6e3d6,
  pole: 0x8d9296,
  /** A zebra crossing: how far it runs along the road, and the width of a
   *  stripe (and of the gap after it), metres. */
  crossingDepth: 2.8,
  stripe: 0.5,
};

/** What is painted on Pearse Street and the Long Quay, and stands along them:
 *  world/pearseStreet.ts. Where the kerbs are is in STREETS.kerbs. Places are x
 *  and z; those with a `side` are beside the line of that road. */
export const PEARSE_STREET = {
  yellow: 0xe0b440,
  iron: 0x17191b,
  teal: 0x1f8f8c,
  /** How far the paint is over the road, and the longest piece it is laid in:
   *  the road bends every metre and a half. */
  proud: 0.02,
  piece: 0.7,
  /** How wide a white line is, and the edge of a yellow box; and how far short
   *  of the kerb the lines stop. */
  line: 0.11,
  edge: 0.15,
  gap: 0.12,
  /** Places to park: `wide` along the kerb and `deep` out from it. A slant is
   *  how far back the open end is for each metre out, as they are driven into
   *  forwards from that way. The closed ones are parked in along the kerb. */
  bays: [
    // For unloading, in Market Square.
    {
      road: "Market Square",
      side: -1,
      from: [-119.4, -61.2],
      to: [-111.8, -53.1],
      wide: 5.6,
      deep: 2.1,
      slant: 0,
      closed: true,
    },
    {
      road: "Market Place",
      side: 1,
      from: [-143, -42.25],
      to: [-158, -42.38],
      wide: 5.2,
      deep: 2.2,
      slant: 0,
      closed: true,
    },
    {
      road: "Market Place",
      side: -1,
      from: [-146.8, -42.28],
      to: [-152.6, -42.33],
      wide: 5.6,
      deep: 2.1,
      slant: 0,
      closed: true,
    },
    {
      road: "Pearse Street",
      side: 1,
      from: [-43.5, -59.4],
      to: [8.5, -20.4],
      wide: 2.6,
      deep: 4.5,
      slant: -0.12,
      closed: false,
    },
    {
      road: "Pearse Street",
      side: -1,
      from: [-22, -43],
      to: [-5, -29.6],
      wide: 5.6,
      deep: 2.1,
      slant: 0,
      closed: true,
    },
    {
      road: "Pearse Street",
      side: -1,
      from: [5, -22.6],
      to: [11, -18.8],
      wide: 5.6,
      deep: 2.1,
      slant: 0,
      closed: true,
    },
    {
      road: "Long Quay",
      side: 1,
      from: [62.5, 6.8],
      to: [38.5, -3.2],
      wide: 2.7,
      deep: 4.8,
      slant: 0.4,
      closed: false,
    },
    {
      road: "Long Quay",
      side: 1,
      from: [86.5, 13.2],
      to: [69.5, 8.8],
      wide: 5.7,
      deep: 2.2,
      slant: 0,
      closed: true,
    },
  ] as ReadonlyArray<{
    road: string;
    side: number;
    from: readonly [number, number];
    to: readonly [number, number];
    wide: number;
    deep: number;
    slant: number;
    closed: boolean;
  }>,
  /** For whoever cannot walk far: by the crossing, and at the doctor's in
   *  Market Place. */
  blue: 0x2f7fb5,
  blues: [
    {
      road: "Pearse Street",
      side: 1,
      from: [9.2, -20],
      to: [12.8, -17.7],
      deep: 4.6,
    },
    {
      road: "Market Place",
      side: 1,
      from: [-148.1, -42.29],
      to: [-152.9, -42.33],
      deep: 2.1,
    },
    {
      road: "Cork Street",
      side: 1,
      from: [-90, -215],
      to: [-86.6, -219.2],
      deep: 2,
    },
    {
      road: "Cork Street",
      side: 1,
      from: [-108.2, -194.4],
      to: [-111.8, -191],
      deep: 2,
    },
  ] as ReadonlyArray<{
    road: string;
    side: number;
    from: readonly [number, number];
    to: readonly [number, number];
    deep: number;
  }>,
  /** By their four corners in order, and how far apart the crossed lines are:
   *  the junction, the front of the post office, and the chemist's in Market
   *  Place. */
  boxes: [
    {
      corners: [
        [-146.4, -40.8],
        [-142.2, -40.75],
        [-142.2, -38.65],
        [-146.4, -38.7],
      ],
      every: 2.1,
    },
    {
      corners: [
        [32, -9.8],
        [43.4, -4.7],
        [40.5, 1.4],
        [29.2, -3.7],
      ],
      every: 2.1,
    },
    {
      corners: [
        [33.6, -14],
        [37.4, -12.3],
        [39.6, -6.9],
        [32.4, -10.1],
      ],
      every: 1.7,
    },
  ] as ReadonlyArray<{
    corners: ReadonlyArray<readonly [number, number]>;
    every: number;
  }>,
  planters: [
    [24.6, -15.6],
    [37.8, 6.4],
  ] as ReadonlyArray<readonly [number, number]>,
  bins: [
    [23.2, -17.4],
    [58.9, -5.1],
    [67.6, -1.1],
  ] as ReadonlyArray<readonly [number, number]>,
  bollards: [
    {
      road: "Long Quay",
      side: -1,
      from: [56, 4.5],
      to: [38, -3.5],
      every: 3.6,
      back: 0.5,
    },
  ] as ReadonlyArray<{
    road: string;
    side: number;
    from: readonly [number, number];
    to: readonly [number, number];
    every: number;
    back: number;
  }>,
  /** Outside the supermarket, looking at the harbour. */
  benches: [
    {at: [61.5, -4.6], faces: [-0.42, 0.9], long: 1.6},
    {at: [64.6, -3.2], faces: [-0.42, 0.9], long: 1.6},
    {at: [69.6, -0.9], faces: [-0.42, 0.9], long: 1.6},
  ] as ReadonlyArray<{
    at: readonly [number, number];
    faces: readonly [number, number];
    long: number;
  }>,
};

/** Flights of steps, metres: world/steps.ts. */
export const STAIR = {
  /** The line of one is gone along in bits this long. */
  every: 0.11,
  rise: 0.165,
  /** Up for each along at the most: a tread of 30 cm. */
  steepest: 0.55,
  /** How far over the ground, so that no grass comes through. */
  clear: 0.06,
  tread: 0x9a958b,
  riser: 0x7b766c,
  side: 0x7d776a,
  /** Pipe rails, on any flight that climbs more than this; none along a
   *  part of it that is nearer level than so much for each along. */
  railFrom: 1.2,
  flat: 0.09,
  rail: 0.95,
  railIn: 0.1,
  postEvery: 1.76,
  steel: 0x9aa2a6,
  /** A wall across the way of one stops this far short of it on each side; but
   *  not a wall that goes along beside it, which is one less square to it than
   *  this: 0 is square, and 1 is alongside. That one is only stopped if it
   *  comes in over the treads, further than this share of the way across. */
  gap: 0.15,
  beside: 0.8,
  inside: 0.85,
  /** Where one ends higher than this over the pavement it has more steps, each
   *  this deep, until it is down. No more than so many: any higher and it is
   *  the map that is wrong. */
  foot: {over: 0.2, deep: 0.3, most: 6},
};

/** Emmet Place, from the Stony Steps to the pier: world/emmetPlace.ts. Fronts
 *  are given by their left and right ends, for somebody looking at them, and
 *  are where the map has them. */
export const EMMET = {
  moloney: {
    left: [-7.7, 62.7] as const,
    right: [-11.1, 67.1] as const,
    /** How far back it goes down the lane. */
    deep: 7.26,
    pierLeft: [7.2, 67.2] as const,
    pierRight: [-5.2, 57.6] as const,
    /** How much of the front on the pier road is the tall corner. */
    tower: 5,
    wall: 0xb4b9bf,
    green: 0x1f9a57,
  },
  shed: {
    left: [2.4, 61.7] as const,
    right: [-4.3, 56.4] as const,
    deep: 1.4,
  },
  fatFace: {
    left: [-13.4, 70.4] as const,
    right: [-24.8, 82.4] as const,
    deep: 14,
    /** How much of the front is the end of the taller house, on the corner
     *  of Main Street, and from where to where the shopfront is. */
    gable: 5.4,
    shop: [1.35, 10] as const,
    /** The middle of the electricity cabinet by the lane. */
    cabinet: 0.4,
    wall: 0xe4e4e2,
  },
  bank: {
    left: [-34.9, 72.2] as const,
    right: [-27.1, 63.2] as const,
    deep: 16.8,
    /** The part set back at the side, how far it sticks out; and how far the
     *  floor is over the pavement. */
    wing: 2.5,
    up: 0.3,
    slates: 0x3c4249,
    blue: 0x1b3f7a,
    flags: 0xc9c4b8,
    /** Paving between its side and the pavement of Main Street: from and to
     *  how far back, in pieces how long, and how wide at the most. */
    apron: {start: -2.4, end: 16.8, every: 0.8, reach: 4.6},
    /** The gate to its yard, the end of that, and the end of the fence. */
    fence: [
      [-27, 63],
      [-25.4, 61.1],
      [-23.2, 58.3],
    ] as ReadonlyArray<readonly [number, number]>,
  },
  health: {
    ranges: [
      [[-22.4, 57.3], [-17.9, 51.2], 10.4, 2.75],
      [[-19.7, 49.9], [-15.9, 44.8], 8.2, 2.95],
    ] as ReadonlyArray<
      readonly [
        readonly [number, number],
        readonly [number, number],
        number,
        number,
      ]
    >,
    slots: [0.34, 0.68],
    wall: 0x9cbdee,
    band: 0x4462b4,
  },
  /** The brick lane beside the pharmacy, and the yard it opens into: down one
   *  side of it and down the other, how many pieces it is laid in that way and
   *  across, and how far it is over the ground. */
  lane: {
    left: [
      [-12.1, 66.3],
      [-11.1, 67.1],
      [-5.4, 71.6],
      [-2.9, 68.7],
      [2.7, 72.9],
      [7.5, 76.7],
    ] as ReadonlyArray<readonly [number, number]>,
    right: [
      [-14.3, 69.5],
      [-13.4, 70.4],
      [-8.7, 74.8],
      [-11.6, 78.2],
      [-6.3, 83.2],
      [1, 83.1],
    ] as ReadonlyArray<readonly [number, number]>,
    step: [24, 6] as const,
    over: 0.05,
    colour: 0x857468,
  },
};

/** The Stony Steps, up from Main Street: world/stonySteps.ts. The ends are the
 *  map's; everything else is metres along from the first of them, and to the
 *  right of somebody going up. */
export const STONY_STEPS = {
  foot: [-38.8, 80.7] as const,
  head: [-63.8, 111.7] as const,
  /** The first step is flush with the fronts of the houses, and the last is
   *  where the hill has come up to meet them. */
  from: 0.75,
  to: 25.8,
  /** The walls of the houses on both sides, which are not square to it; and
   *  over the yard behind the first, the wall below. */
  left: [
    [0, -0.72],
    [6.5, -0.72],
    [28, -0.92],
  ] as const,
  right: [
    [0, 1.62],
    [7, 1.66],
    [17, 1.15],
    [24, 0.72],
    [28, 0.66],
  ] as const,
  landing: 1.1,
  /** The painting is laid out for somebody looking up from here: across the
   *  street, in the middle, and so far above the pavement. */
  seen: {s: -6, o: 0.45, high: 1.9},
  wall: {from: 6.4, to: 28, tall: 1.15, thick: 0.35, piece: 1.2},
  stone: 0x8a8272,
  /** What it says, from the top down: how many steps each word is over, the
   *  colour of them, and of the letters, and of the rail beside them. */
  bands: [
    {steps: 4, color: 0x17405c, ink: 0xc9d3d6, rail: 0xc56a86, words: ["WELL"]},
    {
      steps: 4,
      color: 0x1f9a86,
      ink: 0x10262c,
      rail: 0xe2574c,
      words: ["BEHAVED"],
    },
    {
      steps: 5,
      color: 0xd5386e,
      ink: 0xf3c3d2,
      rail: 0xf0c530,
      words: ["WOMEN"],
      serif: true,
    },
    {
      steps: 7,
      color: 0xe8b62a,
      ink: 0x23242a,
      rail: 0x9ad0e6,
      words: ["SELDOM", "MAKE"],
    },
    {
      steps: 9,
      color: 0x5d1d35,
      ink: 0xe6dcd8,
      rail: 0x3f86bd,
      words: ["HISTORY"],
      serif: true,
    },
  ] as ReadonlyArray<{
    steps: number;
    color: number;
    ink: number;
    rail: number;
    words: ReadonlyArray<string>;
    serif?: boolean;
  }>,
  lower: {
    count: 17,
    tread: 0.36,
    sea: 0x14435f,
    wave: 0x1d5c7d,
    dark: 0x101a22,
    board: 0x2a9c7c,
    /** Which step down each is on, where it starts and how wide it is, as
     *  shares of the width. */
    words: [
      ["PIRATE", 0, 0.05, 0.4],
      ["ANNE", 0, 0.6, 0.32],
      ["BONNY", 1, 0.58, 0.38],
      ["BORN", 3, 0.06, 0.3],
      ["IN", 4, 0.12, 0.14],
      ["KINSALE", 5, 0.03, 0.46],
      ["C.1700", 14, 0.05, 0.36],
    ] as ReadonlyArray<readonly [string, number, number, number]>,
  },
  rail: {high: 0.95, blue: 0x3f86bd, first: 7},
  /** On which step, and from where to where across it. */
  hoops: [
    [4, 0.03, 0.45],
    [1, 0.53, 0.96],
  ] as ReadonlyArray<readonly [number, number, number]>,
};

/** The south side of Chairman's Lane: world/chairmansLane.ts. Each house runs
 *  from the end of the one below it. */
export const CHAIRMANS_LANE = {
  corner: [-74, -109.5] as const,
  giantLeft: [-83.6, -115] as const,
  giantRight: [-88.8, -118.2] as const,
  thirdRight: [-96.3, -123] as const,
  fourthRight: [-103.8, -127.7] as const,
  mansionRight: [-108.9, -130.9] as const,
  deep: 6,
  colours: {
    corner: 0x2a86cc,
    cornerFoot: 0x1c3f8a,
    giant: 0x8a62bd,
    giantTrim: 0x9b79cd,
    third: 0xe0633c,
    mansion: 0x2b7fc6,
    yellow: 0xf0bf2c,
  },
};

/** The Spaniard: world/spaniard.ts. Its High Road front is off the map, left
 *  and right for somebody looking at it; the rest is metres along that from
 *  the painted end, back from it, and up from its doorsteps. */
export const SPANIARD = {
  left: [381, 98.1] as const,
  right: [415.3, 70.8] as const,
  yellow: 0xf2c21c,
  slates: 0x35302f,
  red: 0xc62a26,
  /** Where the tall old house ends, where the roof steps, and the far end. */
  main: 18.5,
  mid: 30,
  end: 43.8,
  deep: 6.4,
  eave: 4.75,
  ridge: 7.2,
  lowEave: 2.75,
  lowRidge: 5,
  above: [2, 5.3, 10, 13.2, 16.1],
  below: [2, 5, 10, 16.1],
  doors: [6.9, 13],
  tables: [1.8, 4.2, 9.2, 11.4, 15.6],
  /** The raised walk along the Low Road, behind railings on a stone wall. */
  terrace: {from: 1.5, to: 30, out: 9.1, top: -0.75},
};

/** The stables at Ringrone: world/ringrone.ts. The two ends of the gate, left
 *  and right from the lane; how far the worn ground runs out from it to the
 *  road, and in. */
/** The horses at Ringrone: see src/horses. */
/** The cape there is among the extras: see person/cape.ts. */
export const CAPE = {
  /** Red inside and out, or the other if their top is red, with gold clasps. */
  colour: 0xe8433f,
  other: 0x2b74e0,
  clasp: 0xf6c632,
  /** Down to the calf; how much wider each side at the hem; and how far off
   *  their back it is kept, metres. */
  long: 0.82,
  flare: 0.1,
  gap: 0.014,
  /** How much of the wind it catches: at this many metres a second, one over
   *  it, that is as strong as its own weight; and no more than so many times
   *  that. */
  catches: 0.17,
  most: 5,
  /** How far up it can be blown, radians from hanging straight down. */
  over: 2.3,
  /** How far it waves about, radians, stood still and going fast. */
  stirs: 0.035,
  flaps: 0.2,
  /** Legs that run kick it out behind them no further than this, metres. */
  kicked: 0.27,
  /** Where what they sit on is, up from their hips, metres; and how much room
   *  there is behind them on a bench. */
  on: {horse: -0.03, bike: -0.16, bench: -0.09, room: 0.19},
};

/** What the flying unicorn is called. */
export const UNICORN = "Tír na nÓg";

export const HORSES = {
  /** How far down into its back a rider sits, metres. */
  sinks: 0.02,
  /** How fast it is going when it is half way from a walk to a trot, a trot to
   *  a canter and that to a gallop, and how much either side of that it takes,
   *  metres a second, for one of full size. */
  gaits: [
    [2.1, 0.4],
    [5, 0.7],
    [10, 1.6],
  ] as const,
  /** Its legs go round no more often than this in a second: any faster and it
   *  takes longer strides, or they would be a blur. */
  strides: 3,
  /** Metres a second: about their own business; and ridden, with the stick
   *  pushed all the way, which is a gallop. */
  walk: 1.25,
  trot: 3.2,
  /** This and `fastest` are with the fastest speed picked: see `speeds`. */
  ride: 15,
  /** And after so many seconds of that: twice as fast as anybody can run, which
   *  is PERSON.fastest. It is lost again as soon as the stick is let go, or a
   *  wall is in the way, or no corner in the town could be got round. */
  fastest: 50,
  builds: 4,
  loses: 5,
  /** The same for each speed there is to pick, metres a second: what it goes
   *  at once, and how much of the way from there to `fastest` it builds up to.
   *  Slow is a trot, medium comes to about 21, and fast is all it can do. */
  speeds: {
    slow: {ride: 5, builds: 0},
    medium: {ride: 11, builds: 0.25},
    fast: {ride: 15, builds: 1},
  },
  /** Sat on and going nowhere it fidgets: the first time after so many seconds,
   *  and then this long between one thing and the next. For each thing there
   *  is, how often it is that and not another, how long it lasts, seconds, and
   *  how far through it hooves come down. */
  fidgets: {
    first: 2.5,
    every: [2, 5.5] as const,
    kinds: {
      swish: {often: 4, lasts: 2.4, lands: []},
      stamp: {often: 3.5, lasts: 1.7, lands: [0.42, 0.9]},
      neigh: {often: 2, lasts: 2, lands: []},
      rear: {often: 1.4, lasts: 3, lands: [0.86, 0.89]},
    } as Record<
      "swish" | "stamp" | "neigh" | "rear",
      {often: number; lasts: number; lands: ReadonlyArray<number>}
    >,
    /** How far up it rears, radians, and how fast it paws the air there. */
    rears: 0.85,
    paws: 9,
  },
  /** How far down the feet of a horse are when it swims, metres: smaller ones
   *  are held up by their share of it. */
  floats: 1.5,
  /** How far over the stick has to be for it. */
  flatOut: 0.92,
  /** How often one that has stood long enough goes for a walk, not a graze. */
  restless: 0.7,
  /** How quickly one answers the stick; it is a lot to get moving. */
  response: 2.6,
  /** How quickly it comes round to where it is going; and by itself, radians
   *  a second. */
  turn: 5,
  turns: 1.5,
  /** Ridden into a corner. The way it is going comes round to the stick this
   *  quickly, and no faster than `most`, radians a second: flat out, which is
   *  50 metres a second, that is round in under 6 metres, which is one side of
   *  a street. `slows` is how much of its speed a turn of one radian costs it, and
   *  `body` how quickly it faces the new way. It leans in by `leans` of what
   *  would balance it, but no further than `over`, radians, and goes over and
   *  comes up again at `ease`; its feet are lifted by `lifts`, metres, or the
   *  inside ones would be in the ground. */
  corner: {
    sharp: 13,
    most: 8.5,
    slows: 0.25,
    body: 9,
    leans: 0.6,
    over: 0.42,
    ease: 7,
    lifts: 0.16,
  },
  /** The up button makes it jump, this high, metres. It goes over fences and
   *  hedges without being asked. */
  jump: 1.35,
  /** Near enough to get up on; near enough for it to stop and look at who is
   *  coming; and how near they can get to the middle line of it. */
  reach: 2.6,
  watches: 7,
  wide: 0.62,
  /** A ridden horse's nose is so far ahead of its rider, and needs so much
   *  room. */
  nose: {ahead: 1.05, room: 0.28},
  /** With somebody up, the camera is this much higher and further back. */
  camera: {up: 0.75, back: 1.3, ease: 4},
  /** Swimming to a double-tapped place, it gets up the same speed as on land:
   *  how quickly all this comes and goes with it; how much further back the
   *  camera is, and how much more it looks down, radians, to see the whole of
   *  the wake; and how far up out of the water it comes, metres. */
  surge: {
    ease: 2,
    back: 1.8,
    pitch: -0.07,
    lifts: 0.4,
    /** The wake: a point this often, metres, or there would be too few of them
     *  for how fast it goes; how wide at first, and how much wider each second
     *  and at most, metres each side. */
    wake: {every: 3.2, wide: 1, spread: 5, widest: 18},
    /** Drops and puffs of mist a second, how fast out to the sides and up,
     *  metres a second, and how big, metres. */
    drops: 700,
    mist: 45,
    out: 6.5,
    up: 6.5,
    size: [0.008, 0.03] as const,
    puff: [0.4, 1] as const,
  },
  /** One that is got down from away from home looks round for so long, seconds,
   *  and gallops back, so fast, metres a second, or swims. The way home is
   *  looked for in so many milliseconds of each frame. If there is none, or it
   *  takes longer than `patience`, seconds, it runs off out of sight instead,
   *  this many metres: as near as can be to the way home, or so far to one side
   *  of that, radians. From there it is soon home. */
  homeward: {
    waits: 1.6,
    speed: 12,
    swims: 4,
    patience: 5,
    leg: 360,
    aside: [0, 0.6, -0.6, 1.2, -1.2, 2, -2, 3.1] as const,
    slice: 6,
    /** Seconds before it looks again, if there was no way at all. */
    again: 12,
    /** How far off its hooves are heard, metres. */
    heard: 60,
  },
  /** Each that has a stable of its own goes in for a rest, and out again: how
   *  many of them are in to begin with, as a share; seconds in there, and out,
   *  each time; and for what share of the time in there it has its nose in its
   *  dinner, before it turns round to look out. */
  stabled: {
    first: 0.45,
    inside: [22, 55] as const,
    outside: [25, 80] as const,
    eats: 0.8,
    /** How far down its head goes to the tub, next to grazing; how far in front
     *  of it the tub is, for one of full size, metres; how fast it steps up to
     *  it; and seconds stood still with somebody up before it starts. */
    nods: 0.86,
    ahead: 1.13,
    steps: 0.6,
    waits: 0.8,
    /** Metres a second: across the yard; at anything it has to jump; and
     *  through the door, from `front` metres outside it. */
    trots: 2.6,
    jumps: 5.5,
    walks: 1.15,
    front: 3,
    /** How far past the middle of the room it stands, metres. */
    past: 0.2,
    /** It stops for somebody this near, metres, or for another horse, but only
     *  for so long, seconds, or it would never get there. */
    stops: 2.8,
    patience: 4,
    /** It keeps this far from the others, metres, if it can, and steps aside
     *  for them so fast, metres a second. */
    apart: 3,
    sidles: 1.5,
  },
  /** Until it has found the way it wanders no further than this, metres. */
  strays: 7,
  /** Nothing is drawn of them, nor do they move, further off than this. */
  seenFrom: 320,
  scared: {within: 22, speed: 7.5},
  /** Metres across half the shadow picture that a rider and horse share. */
  shadowReach: 2.7,
  /** Which way the shade under them lies, metres. */
  shade: [-0.12, -0.2] as const,
  /** The ground each keeps to, and the horses. */
  grounds: {
    arena: [
      [-498, 1889],
      [-465.5, 1879],
      [-463, 1897],
      [-474, 1900],
      [-486, 1904],
      [-497, 1917],
    ],
    paddock: [
      [-469.5, 1905],
      [-462.5, 1902],
      [-461, 1911],
      [-468.5, 1915.5],
    ],
    yard: [
      [-494.5, 1925.5],
      [-484.5, 1918.5],
      [-476, 1911.5],
      [-475.5, 1918.5],
      [-488.5, 1922.5],
      [-492.5, 1930],
    ],
    field: [
      [-455, 1882],
      [-425, 1880],
      [-428, 1912],
      [-452, 1914],
    ],
  } as Record<string, ReadonlyArray<readonly [number, number]>>,
  herd: [
    {
      name: "Naria",
      stable: 0,
      coat: {
        body: 0x6b3419,
        mane: 0x14100e,
        legs: 0x17110f,
        socks: [0, 0, 0.2, 0],
        blaze: 0.018,
      },
      scale: 1.05,
      ground: "arena",
      at: [-480, 1893],
      yaw: 0.6,
    },
    {
      name: "Storm",
      stable: 5,
      coat: {body: 0xa7a5a3, mane: 0xdad7d0, legs: 0x55524f, dapples: true},
      scale: 1.03,
      ground: "arena",
      at: [-491, 1901],
      yaw: 2.2,
    },
    {
      name: "Custard",
      stable: 1,
      coat: {
        body: 0xc48a45,
        mane: 0xf0e2c0,
        socks: [0.22, 0.22, 0.3, 0.3],
        blaze: 0.03,
      },
      scale: 0.97,
      ground: "arena",
      at: [-470, 1887],
      yaw: -1.8,
    },
    {
      name: "Tuff",
      stable: 6,
      coat: {
        body: 0x9a4a20,
        mane: 0xb26a34,
        socks: [0, 0.3, 0.3, 0.34],
        blaze: 0.042,
      },
      scale: 0.95,
      ground: "paddock",
      at: [-465.5, 1908],
      yaw: 0.3,
    },
    {
      name: "Oreo",
      stable: 7,
      coat: {body: 0x3a1d12, mane: 0xe9e4d8, patches: true, blaze: 0.05},
      scale: 0.92,
      ground: "yard",
      at: [-480, 1917.5],
      yaw: -2.4,
    },
    {
      name: "Beauty",
      stable: 2,
      coat: {body: 0x1b1817, mane: 0x0e0d0d, blaze: 0.014},
      scale: 1.08,
      ground: "field",
      at: [-442, 1896],
      yaw: 1.2,
    },
    {
      // The Shetland, no higher than somebody's waist.
      name: "Tyrion",
      stable: 8,
      breed: "shetland",
      coat: {body: 0x5f3720, mane: 0x17120f, legs: 0x16110f, mealy: true},
      scale: 1,
      ground: "field",
      at: [-436, 1904],
      yaw: -0.4,
    },
    {
      // The brown of a hazelnut, all but the mane and tail.
      name: "Peanutella",
      stable: 3,
      coat: {body: 0x8f6a44, mane: 0x45281a},
      scale: 1,
      ground: "field",
      at: [-448, 1905],
      yaw: 0.9,
    },
    {
      // White, with a rainbow for a mane and tail, a horn, and wings: WINGS.
      name: UNICORN,
      stable: 4,
      coat: {body: 0xf4f1f3, mane: 0xffffff, legs: 0xf1e4ee, magic: true},
      scale: 1.04,
      ground: "yard",
      at: [-489.5, 1919.5],
      yaw: 0.5,
    },
  ] as ReadonlyArray<{
    /** Said on the button to get up on it. It wants a line in korean.ts. */
    name?: string;
    /** Which of the stables is its own, counted along the bigger range and then
     *  the other, from the left as they are looked at. Its name is on the door
     *  of it. The bigger rooms are for the bigger horses. */
    stable?: number;
    breed?: "horse" | "shetland";
    coat: unknown;
    scale: number;
    ground: string;
    at: readonly [number, number];
    yaw: number;
  }>,
};

/** The flying unicorn: horses/wings.ts is what it has that a horse has not, and
 *  core/flyCamera.ts is it flying. */
export const WINGS = {
  /** Where they join on to a horse of full size, metres: out to each side, up,
   *  and forward. */
  at: [0.1, 1.33, 0.3] as const,
  white: 0xffffff,
  shade: 0xb9a9d6,
  /** Its foot is there on its forehead, and it leans forward so far, radians;
   *  metres. */
  horn: {
    at: [0, 1.8, 1.03] as const,
    leans: 0.62,
    long: 0.34,
    wide: 0.021,
    gold: 0xf2cf6b,
  },
  /** High up it is a good deal faster than a horse, and would go that much
   *  wider round a bend. So it slows to a horse's best: by this share of what
   *  it is over, a power of e, for each radian it turns; and the stick has it
   *  do so for as long as it is this far over to one side, and all the way. */
  bends: {slows: 4, from: 0.2, to: 0.75},
  /** Beats a second, on the level and going straight up; and how far up and
   *  down each goes, radians. */
  beats: {slow: 1.15, fast: 2.3, big: 0.62},
  /** How often it stretches them, stood by itself: radians a second. */
  stretch: {often: 0.16},
  /** Metres a second near the ground, for each speed there is to pick. As for
   *  anybody who flies, it is faster the higher they are, up to the most. */
  speeds: {slow: 16, medium: 30, fast: 48},
  most: 460,
  /** How quickly it answers the stick in the air; and how fast it goes up and
   *  down, next to somebody without one. */
  response: 3.4,
  climbs: 0.3,
  /** ▼ held this long, seconds, with this many metres still to go, folds them
   *  and it dives. */
  dive: {
    held: 0.25,
    from: 9,
    /** Down it goes this many times as fast as it would have, and so much on
     *  top; along, this many times. Metres a second. */
    down: 4.1,
    more: 16,
    along: 1.7,
    most: 200,
    /** It pulls out by going no faster than this near the ground, and this much
     *  more for each metre over it. */
    gentle: 5,
    eases: 1.5,
    /** Over water it does not, and goes in at this at least if it has got up
     *  to it. Then it is under for so many seconds, that much further down than
     *  it swims, metres; and goes down with the hollow it makes by this share,
     *  or there would be nothing of it to see. */
    water: {fast: 34, under: 1.5, deep: 0.6, follows: 0.3},
    /** Seconds to fold them, more or less; how far open they are left; and how
     *  far its nose goes down, radians. */
    folds: 0.22,
    open: 0.1,
    tips: 0.95,
    /** How far down the camera looks, radians, and how much wider, degrees. */
    pitch: -0.3,
    wider: 14,
  },
  /** Flown against a wall it runs along it, with its feet on it. */
  wall: {
    /** It has to be going at it this squarely, 1 being straight at it, and be
     *  this far off the ground, metres. It goes up to the next on it, for its
     *  wings to be clear; and brought down lower than the last it gets off. */
    square: 0.3,
    from: 0.5,
    clear: 2.1,
    least: 1.2,
    /** Metres a second: along it, and up and down it. */
    runs: 17,
    up: 6,
    /** Steered this much away from it, or back the way it came, it lets go, and
     *  has nothing to do with walls for so many seconds. */
    away: 0.4,
    back: -0.3,
    rests: 0.35,
    /** How quickly it tips over on to it, and the view comes round to look along
     *  it; how far down from the eyes its feet are then, and how far out from
     *  the wall the camera goes, metres. */
    tips: 9,
    turns: 3.2,
    down: 0.9,
    out: 1.3,
    /** There has to be room for whoever is on it, so many metres out from the
     *  wall, and so much of it round them. */
    head: 2.3,
    room: 0.45,
    /** Its feet are drawn this much nearer than the wall is felt. */
    closer: 0.2,
  },
  /** ▲ held this long, seconds, turns its nose to the sky and it goes straight
   *  up, and nowhere along, this many times as fast as it was climbing. */
  soar: {
    held: 2,
    faster: 1.5,
    /** Seconds to turn up, more or less, and to level out again; how far up
     *  its nose goes, radians, a little short of standing on its tail; and how
     *  much quicker it beats its wings. */
    turns: 0.35,
    tips: 1.35,
    beats: 1.25,
    /** How far up the camera looks, radians, and how much wider, degrees. */
    pitch: 0.3,
    wider: 8,
  },
  /** Got down from away from home it flies back by itself: how fast, metres a
   *  second, how high over the ground, and how steeply it comes down to it. */
  home: {speed: 36, high: 32, steep: 0.55, climbs: 10},
};

/** Going in somewhere without the town (core/trip.ts): how long it waits to find
 *  that what is in there can be had, seconds, before it gives up. */
export const TRIP = {patience: 40};

/** How often it looks whether it still fits the screen, milliseconds, and how
 *  many times running it asks to be laid out again: see core/turned.ts. */
export const FIT = {every: 500, nudges: 6};

/** The buttons are put together again as the town is touched, no oftener than
 *  this, seconds, and it takes so long: a few frames, even of a slow tablet.
 *  See ui/afresh.ts. */
export const AFRESH = {every: 3, lasts: 0.15};

/** Somebody who stands still beside the stables has the cat come to them; and
 *  if they sit down, it gets up on their lap. */
export const CUDDLE = {
  /** Seconds of standing still, and how near to its bed that is to be. */
  after: 5,
  within: 24,
  /** How fast it comes, metres a second; how far from them it goes round their
   *  legs, how much nearer and further it weaves, and how fast. */
  comes: 1.5,
  round: 0.33,
  weaves: 0.04,
  rubs: 0.42,
  /** Milliseconds of each picture for finding its way to them, and how long it
   *  leaves it if there is none. */
  slice: 2,
  again: 6,
  /** Seconds to climb up or down, and how high it jumps to. */
  climbs: 0.9,
  jumps: 0.22,
  /** How high somebody's hips are when they sit cross-legged, where the lap is
   *  from their feet, up and in front, and where each ankle goes: across,
   *  up and in front. All for somebody of the size they were made. */
  seat: 0.12,
  lap: {high: 0.135, front: 0.235},
  ankle: [0.1, 0.075, 0.25] as const,
  /** Seconds to sit down; how often they stroke it, and how far off its fur
   *  their hand is on its way back to its head. */
  sits: 0.55,
  strokes: 0.42,
  lift: 0.07,
  /** The cat as it lies there, from where the lap is, metres: how far to their
   *  left a stroke starts and ends, how high its back is at even steps from
   *  one to the other, just into its fur; and where the other hand is, on the
   *  side of it that is next to them. */
  back: {
    ends: [0.17, -0.19] as const,
    high: [0.198, 0.156, 0.127, 0.116, 0.112, 0.119, 0.132] as const,
    side: [0.07, 0.07, -0.058] as const,
  },
  /** How far the middle of a palm is from the elbow, and from the middle of
   *  the hand; and which way the elbows go: out, up and in front. */
  palm: {along: 0.255, thick: 0.02},
  elbow: [0.9, -0.25, -0.35] as const,
  /** Where the camera goes to see it: how far round from behind them and how
   *  far down it looks, radians, how much nearer it is, for how many seconds
   *  it is on its way, and how far over their feet it looks. */
  camera: {round: 2.55, pitch: -0.32, near: 0.55, lasts: 2.5, high: 0.42},
};

/** Sitting down on a bench: world/seats.ts. */
export const BENCH = {
  /** Seconds of standing by one: only so long that nobody going past sits. */
  after: 0.6,
  /** How near to one that is, metres, and how far behind the middle of it they
   *  can be; how high it can be over their feet; and how near to the end of it
   *  they sit. */
  reach: 1.25,
  behind: 0.3,
  /** Or this far, for a chair at a table: the front of it is under that, and
   *  whoever comes to it comes from behind. */
  tucked: 1,
  high: [-0.6, 1.2] as const,
  elbow: 0.3,
  /** Seconds to sit down or get up, and how high they are lifted on the way. */
  sits: 0.6,
  up: 0.12,
  /** How far their hips are over what they sit on, metres. */
  hips: 0.075,
  /** As for CUDDLE.camera: from in front and to one side. */
  camera: {round: 2.3, pitch: -0.2, near: 0.75, lasts: 2.5},
};

/** What there is to do on a horse: the racecourse in the field across the road
 *  from the stables, and the show jumping in the middle of it. See meeting/. */
export const MEETING = {
  colours: {white: 0xf4f2ec, red: 0xd8231f, black: 0x1b222b},
  /** The rails and everything are drawn from no further off than this. */
  seenFrom: 520,
  /** Seconds they are let run on over the line before they are pulled up. */
  pulls: 1.6,
  oval: {
    /** The middle of it, and the way the straights go. */
    middle: [-565, 2022] as const,
    along: [0.94, -0.342] as const,
    /** Half of a straight; across from the middle to the middle of the course;
     *  and half of how wide that is. Metres. */
    straight: 52,
    round: 33,
    half: 4.6,
    /** How near to a rail a horse can be. */
    room: 0.8,
    post: 0.09,
    high: 1.05,
    every: 3.6,
    /** How big each square of the line is, and the posts at the ends of it. */
    line: 0.7,
    winning: {tall: 4, bands: 8},
  },
  race: {
    laps: 2,
    /** How fast they go at once, metres a second, and how much of the way from
     *  there to HORSES.fastest they build up to; and how far round they are
     *  steered in a second, radians. */
    paces: {ride: 14, builds: 0.2, turns: 1.35},
    /** Running along a rail, they are turned to go the way it does this
     *  quickly. */
    guided: 3.5,
    /** How far behind the line they start, and where across the course: the
     *  last is whoever is playing. */
    gate: {back: 3, lanes: [2.9, 1, -0.9, -2.8]},
    /** The others: how fast at the most, how quickly they get there and cross
     *  over; and as RACING.together. */
    top: 19.4,
    pull: 4.6,
    crosses: 1.8,
    over: 40,
    eases: 0.34,
    hurries: 0.15,
    /** Two of them are no nearer than this, metres. */
    bump: 1.15,
    /** How far past the line the others stop. */
    parks: 45,
    rivals: [
      {
        colour: 0x1f6fe0,
        coat: {body: 0xa7a5a3, mane: 0xdad7d0, legs: 0x55524f, dapples: true},
        look: {
          ...{body: 0, skin: 5, hair: 0, hairColour: 0, eyes: 0, extra: 0},
          ...{height: 2, top: 2, bottoms: 0, bottomsColour: 9, shoes: 8},
        },
        skill: 1,
        likes: 0.55,
      },
      {
        colour: 0x2faa4a,
        coat: {body: 0x5f3720, mane: 0x17120f, legs: 0x16110f, mealy: true},
        look: {
          ...{body: 1, skin: 0, hair: 7, hairColour: 3, eyes: 2, extra: 2},
          ...{height: 0, top: 7, bottoms: 2, bottomsColour: 6, shoes: 2},
        },
        skill: 0.97,
        likes: 0.1,
      },
      {
        colour: 0xf4b71c,
        coat: {body: 0x8f6a44, mane: 0x45281a},
        look: {
          ...{body: 0, skin: 3, hair: 2, hairColour: 1, eyes: 0, extra: 3},
          ...{height: 1, top: 4, bottoms: 1, bottomsColour: 10, shoes: 0},
        },
        skill: 0.93,
        likes: -0.4,
      },
    ],
  },
  fences: {
    /** What its times are kept under, so that is never to change. */
    id: "show-jumping",
    /** No faster than a canter. */
    paces: {ride: 8.5, builds: 0, turns: 1.9},
    /** Seconds for each one that comes down. */
    costs: 4,
    /** Where they start and finish, in the racecourse's own metres, and which
     *  way they face, degrees round from along the straights. */
    start: [-54, 15, 0] as const,
    finish: [10, 1, 0] as const,
    /** The same for each fence, then how high it is, metres, and its colour. */
    course: [
      [-30, 16, 0, 0.7, 0xd8231f],
      [-6, 17, 0, 0.75, 0x1f6fe0],
      [20, 14, 0, 0.85, 0xf4b71c],
      [48, -1, -90, 0.8, 0x2faa4a],
      [24, -17, 180, 0.9, 0x8a3fc4],
      [0, -18, 180, 0.9, 0xf07a1c],
      [-26, -15, 180, 0.95, 0x1f6fe0],
      [-14, 1, 0, 1, 0xd8231f],
    ] as ReadonlyArray<readonly [number, number, number, number, number]>,
    /** Half of how wide the poles are, how thick, and the bands on them. */
    half: 2.1,
    thick: 0.055,
    bands: 7,
    /** This much too low is still over, as a horse tucks its feet up. */
    spare: 0.3,
    /** How a pole falls and rolls; and seconds until one is put back up, if
     *  nobody is doing the course. */
    falls: 13,
    rolls: 1.1,
    mends: 9,
    flowers: [0xe8468a, 0xf4d23c],
    /** The arrow over the next: its colours, and how many seconds before they
     *  are at it is the time to jump. */
    arrow: {far: 0x2fd05a, now: 0xffc21a, when: [0.16, 0.44] as const},
  },
};

/** The two dogs at Robin Rise: horses/dogs.ts. */
export const DOGS = {
  /** Where they start, metres; next to a real one how big; how fast they walk
   *  and run, metres a second; and how far they go in a stride of each. */
  all: [
    {
      name: "Monty",
      breed: "curly",
      at: [-302, -2568.5],
      size: 1.3,
      walks: 1.1,
      runs: 5.2,
      stride: 0.52,
      bounds: 1.15,
      sits: 1.1,
    },
    {
      name: "Harry",
      breed: "yorkie",
      at: [-289, -2567],
      size: 1.08,
      walks: 0.95,
      runs: 4.6,
      stride: 0.4,
      bounds: 0.85,
      sits: 1.35,
    },
  ] as const,
  /** How far over its feet the name of one is, for its size, metres; and how
   *  near somebody has to be to see it. */
  tag: {high: 0.78, near: 5},
  /** They are there for whoever is within `seenFrom` of the yard. */
  middle: [-293, -2566] as const,
  seenFrom: 110,
  /** The yard, the drive and the grass beside it: where they potter off to. */
  haunts: [
    [-306, -2571],
    [-303, -2568.5],
    [-299, -2567.5],
    [-305, -2576],
    [-289.5, -2570.5],
    [-287.5, -2579],
    [-289, -2564],
    [-284, -2560.5],
    [-279, -2557],
    [-282, -2552],
    [-288, -2555],
  ] as ReadonlyArray<readonly [number, number]>,
  /** How long they stay in one place, seconds; and how often it is a chase. */
  rests: [2, 7] as const,
  chases: 0.22,
  /** Whoever has stood still this near, metres, for so many seconds is trotted
   *  up to, at so many times a walk, and jumped up and down in front of; until
   *  they are this far off again. */
  meets: 9,
  after: 5,
  trots: 1.55,
  leaves: 12,
  /** Seconds from one bark to the next, jumping about there. */
  barks: [2, 5] as const,
  /** So many jumps one after another, seconds for each, and seconds stood
   *  wriggling before the next lot; how high, metres, for its size; and how far
   *  up on its back legs it is, radians. */
  jumps: {many: 5, each: 0.46, rests: 0.9, high: 0.26, rears: 0.55},
  /** Down on one knee to pet one: seconds to get there; how far in front of
   *  them it sits, for its size, and to their right, metres; how often they
   *  stroke it, from how far in front of the top of its head to how far behind, and how far
   *  into its fur; and where the camera goes, as CUDDLE.camera. */
  pets: {
    kneels: 0.5,
    front: 0.58,
    side: 0.1,
    strokes: 0.75,
    along: [0.03, -0.1] as const,
    sinks: 0.01,
    elbow: [0.8, -0.35, -0.3] as const,
    camera: {round: 2.2, pitch: -0.2, near: 0.6, lasts: 2.5, high: 0.62},
  },
  /** How far they keep from each other and from people, and from the sides of
   *  a car, metres. */
  apart: 0.75,
  car: 0.5,
  /** The most of a frame that is spent finding a way, milliseconds. */
  slice: 1.5,
  /** As CAT.coat. */
  fur: {cut: 0.45, thick: 9, bare: 45},
  /** Sat down: how far their middle drops and goes back, as shares of how high
   *  it is; how far their front is up, radians; and how each leg folds. */
  sit: {
    drop: 0.29,
    back: 0.06,
    pitch: 0.62,
    hind: [-0.75, 1.25] as const,
    fore: [0.62, 0] as const,
  },
};

/** Roger, the brown spaniel behind 70 Eltin's Wood: horses/roger.ts. */
export const ROGER = {
  name: "Roger",
  /** Somewhere in his garden, which is one of those in world/backGardens.ts. */
  home: [-585.7, 510.1] as const,
  size: 1.2,
  walks: 1.1,
  runs: 4.1,
  stride: 0.5,
  bounds: 1.05,
  seenFrom: 70,
  /** The circle he runs in: how far from the middle at most, and how far short
   *  of the edge of the grass, metres; and how far round he looks, radians. */
  round: 1.9,
  clear: 0.3,
  ahead: 0.55,
  /** Whoever is no further than this above the ground is in there with him. */
  level: 1.3,
  /** How near he sits to them, and nearer than what he keeps off; and how far
   *  from a fence, metres. */
  sits: 0.95,
  apart: 0.6,
  fence: 0.28,
  chicken: {
    /** How high its middle is, lying down; how far from a fence it lands; and
     *  how high it is thrown. */
    lies: 0.055,
    clear: 0.7,
    high: 1.3,
  },
};

/** Monty's stick: horses/stick.ts. */
export const MONTY = {
  lies: 0.02,
  high: 1.9,
  /** How far it is thrown, metres, if there is the room. */
  throws: [5, 10] as const,
  /** He goes after somebody to give it back until they are this far off, and
   *  this near he has found them. */
  follows: 30,
  meets: 3.5,
  /** Whoever stands still this near for DOGS.after seconds, and is no higher
   *  above him or below, is brought it: he sees them from further off than he would without it. */
  sees: 24,
  level: 2.5,
  /** The most of a frame spent on where to throw it, milliseconds. */
  slice: 2,
};

/** Taking something out of a dog's mouth and throwing it: horses/fetched.ts.
 *  Seconds: until it is in their hand, and drawn back, and leaves it, and
 *  their arm is down again; and that it is in the air for. Then how near its
 *  feet it is to be for the dog to pick it up, metres. */
export const TOSS = {
  take: 0.34,
  back: 0.72,
  go: 0.86,
  lasts: 1.3,
  flies: 1.15,
  takes: 0.5,
};

/** The dogs and the cats getting out of the way of a car: horses/shy.ts. */
export const SHY = {
  /** Whoever is this near when somebody gets into one is off, metres; and to
   *  somewhere at least so far from it. */
  start: 10,
  clear: 5.5,
  /** What is in its way: so much to each side of it, and so far in front, with
   *  what it covers in so many seconds. Where they run to has more to spare. */
  beside: 1.3,
  ahead: 4,
  seconds: 1.8,
  spare: 0.8,
  /** How much further they would sooner go than across in front of it. */
  across: 14,
  /** Going back faster than this, it is the back of it they look out for. */
  back: 0.4,
  /** Seconds before they think again about where to go. */
  again: 0.7,
};

/** Biscuit, the ginger cat at the stables: horses/cat.ts. How he looks is in
 *  models/biscuit.py. */
export const CAT = {
  /** How far over his feet his name is, metres. */
  tag: 0.72,
  /** Next to a real one: a bit bigger, or nobody would find him. */
  size: 1.3,
  /** His fur is strips with hairs drawn on: how solid a hair has to be to be
   *  there; and he has all of it nearer than `thick`, metres, and none of it
   *  beyond `bare`, where he is too small for it to show. `soft` is how far
   *  every hair is lit as if it faced the sky, and `glows` how much brighter
   *  he is in the shade than something with no fur. */
  coat: {cut: 0.4, thick: 7, bare: 40, soft: 0.35, glows: 1.3},
  /** How far the end of his tail can be from his middle, metres. */
  reach: 0.75,
  sits: [5, 11] as const,
  sleeps: [45, 90] as const,
  /** Metres a second, and to a stride; and how far each leg swings to cover
   *  that, radians. */
  walks: 0.65,
  stride: 0.42,
  /** And from a car. */
  flees: {runs: 3.6, stride: 0.95, swing: 0.75},
  swing: 0.42,
  /** He looks up at somebody this near, metres, and miaows this often. */
  meets: 2.6,
  miaows: 7,
  seenFrom: 90,
};

/** One cat, and where it lives. */
export interface CatHome {
  readonly name: string;
  /** Its heap of hay or its cushion, in the sun: how far across, each way, and
   *  how high; and the way it lies on it. */
  readonly bed: {
    readonly at: readonly [number, number];
    readonly wide: number;
    readonly high: number;
    readonly yaw: number;
  };
  /** Where it goes and sits, with nothing between any two of them. */
  readonly haunts: ReadonlyArray<readonly [number, number]>;
  /** What colour it is, if it is not ginger; and the colour of its socks, with
   *  how far up a front leg and a back one they go, metres. */
  readonly coat?: {
    readonly fur: number;
    readonly socks: number;
    readonly front: number;
    readonly back: number;
  };
  readonly cushion?: number;
}

/** The ginger cat at the stables. His bed is a heap of so many stalks of hay
 *  beside the barn: world/stables.ts. */
export const BISCUIT = {
  name: "Biscuit",
  bed: {at: [-477.3, 1912.6], wide: 0.95, high: 0.2, stalks: 1500, yaw: 2.3},
  haunts: [
    [-474.6, 1913.4],
    [-479.6, 1915.8],
    [-485, 1919.6],
    [-470.6, 1917],
    [-476.4, 1917.6],
  ],
} as const;

/** The black cat with white socks at Robin Rise, whose cushion is in the sunny
 *  corner by the sheds. */
export const JAEGER: CatHome = {
  name: "Jaeger",
  bed: {at: [-303.6, -2576.9], wide: 0.5, high: 0.09, yaw: 1.1},
  haunts: [
    [-305.4, -2574.4],
    [-301.2, -2573.6],
    [-303.6, -2570.6],
    [-300.4, -2568.6],
    [-305.4, -2568],
  ],
  coat: {fur: 0x0e0e14, socks: 0xf4f1ea, front: 0.062, back: 0.085},
  cushion: 0xb5343a,
};

/** The stables they belong to: see world/stables.ts. */
export const STABLES = {
  /** The two ends of the side with the doors, left and then right for somebody
   *  looking at it; how deep; how high to the eaves; how many rooms; and the
   *  height of the doorways. */
  ranges: [
    {
      left: [-473.8, 1921.4],
      // A room longer than the real one, at this end, for the unicorn.
      right: [-490.18, 1925.9],
      deep: 6.3,
      eave: 2.8,
      rooms: 5,
      tall: 2.4,
      roof: 0x5c655f,
    },
    {
      // A room longer than the real one, at this end, for Storm.
      left: [-461.17, 1919.93],
      right: [-473.3, 1923.4],
      deep: 4.4,
      eave: 2.7,
      rooms: 4,
      tall: 2.35,
      roof: 0x6d7272,
    },
  ] as const,
  /** Wider than a real one: a horse and rider have to get in. */
  door: 1.75,
  /** How far out from the doors the ramps up to them reach. */
  ramp: 1.1,
  /** Nothing is planted this near to the front of them, metres: the yard, and
   *  room for the biggest bush not to hang over it. */
  yard: 13,
  thick: 0.14,
  pitch: 0.22,
  over: 0.35,
  wall: 0x6b5a48,
  inside: 0x9a8263,
  under: 0x7a664e,
  post: 0x54442f,
  floor: 0xb59a76,
  paint: 0x5d8c6a,
  iron: 0x26282a,
  hay: [0xd9b95c, 0xc9a648, 0xe6cd7c, 0xb8963f],
  stalks: 260,
  /** The unicorn has it in every colour, and more of it: the seven of them,
   *  round from red, how strong, and how light. */
  rainbow: {
    stalks: 900,
    hues: [0, 0.07, 0.14, 0.33, 0.52, 0.62, 0.78],
    strong: 0.9,
    light: 0.55,
  },
  /** What each has its dinner in: how wide at the top and the bottom, how tall,
   *  and how high the oats come, metres, for a horse of full size. */
  tub: {
    top: 0.34,
    foot: 0.27,
    tall: 0.25,
    full: 0.13,
    colours: [0x2f6fb5, 0xc23b3b, 0x3f8f4e, 0x7a4fa3, 0xe08a2c],
    oats: 0xc8a468,
    carrot: 0xf07a1c,
    leaf: 0x4f9a35,
    apples: [0xc92a2a, 0x7fb23a],
  },
  /** The name on a door: how wide and tall the board is, how far up the door the
   *  middle of it is, as a share, and its colours. */
  plate: {
    wide: 1.5,
    tall: 0.46,
    up: 0.765,
    board: "#f3e9cf",
    ink: "#2d4a36",
  },
  /** How far off the doors are heard, metres. */
  heard: 45,
  /** The doors: how hard they are pulled shut and how soon they stop swinging
   *  about, and how far they go, radians. */
  swing: {spring: 13, drag: 1.5, most: 1.75},
};

/** A way through a wall: which wall and how far along; how wide, and from how
 *  high to how high; how much wider it is on the inside; and whether it is to
 *  be walked in by. */
interface RuinedHole {
  side: number;
  at: number;
  wide: number;
  from: number;
  to: number;
  splay?: number;
  door?: boolean;
}

type Along = ReadonlyArray<readonly [number, number]>;
interface RuinedPlan {
  name: string;
  middle: readonly [number, number];
  along: readonly [number, number];
  size: readonly [number, number];
  floor: number;
  thick: number;
  seed: number;
  tops: readonly [Along, Along, Along, Along];
  holes: ReadonlyArray<RuinedHole>;
  vaults: ReadonlyArray<{
    from: number;
    spring: number;
    crown: number;
    floor: number;
  }>;
  /** How many loose stones and how far out they rolled; and the big lumps:
   *  where, and how long, wide and tall. */
  fallen: {
    stones: number;
    reach: number;
    lumps: ReadonlyArray<readonly [number, number, number, number, number]>;
  };
}

/** The castle and the church above the stables: world/ruined.ts. */
export const RUINED = {
  /** How big the blocks are that they are made of, along and across, and up;
   *  and how much of the edge has been worn off everything, 0 to 1. */
  block: 0.45,
  course: 0.4,
  worn: 0.42,
  /** How rough the faces of the walls are: less is more stones gone. */
  lost: 0.8,
  stone: 0x948d7e,
  moss: 0x71803f,
  ivy: 0x3f5f2a,
  /** Each: which way its length runs; how high above the sea its floor was;
   *  how high each wall still stands, at so far along it, the long side away
   *  from the stables first and then on round; the ways through; and any vaults,
   *  each from so far along to the far end. */
  all: [
    {
      name: "Ringrone Castle",
      middle: [-327, 1763.2],
      along: [0.496, 0.868],
      size: [10.8, 9],
      floor: 27.5,
      thick: 1.8,
      seed: 41,
      tops: [
        [
          [0, 4.2],
          [2.6, 3.4],
          [3.6, -1.2],
          [5.4, -0.6],
          [6.4, 3.6],
          [8.2, 6.2],
          [9.2, 10],
          [10.8, 12],
        ],
        [
          [0, 12],
          [2, 12.8],
          [4.5, 12.2],
          [7, 14.6],
          [9, 15.2],
        ],
        [
          [0, 6.6],
          [1.8, 5.2],
          [3.4, 3.2],
          [5, 5],
          [6, 9.4],
          [7.2, 13],
          [8.4, 14.4],
          [10.8, 15.2],
        ],
        [
          [0, 4.2],
          [2.4, 2],
          [4.5, 1.6],
          [6.6, 3.8],
          [9, 6.6],
        ],
      ],
      holes: [
        {side: 3, at: 4.5, wide: 1.6, from: -9, to: 0.6, door: true},
        {side: 0, at: 4.5, wide: 1.8, from: -9, to: 9, door: true},
        {side: 1, at: 4.5, wide: 0.5, from: 2.2, to: 3.8, splay: 0.5},
        {side: 1, at: 4.5, wide: 0.9, from: 6.6, to: 8.8, splay: 0.45},
        {side: 1, at: 5.2, wide: 0.9, from: 12.6, to: 20, splay: 0.3},
        {side: 2, at: 7.9, wide: 0.5, from: 2.4, to: 3.8, splay: 0.4},
        {side: 2, at: 7.7, wide: 0.9, from: 6.8, to: 8.8, splay: 0.4},
        {side: 0, at: 8.4, wide: 0.5, from: 1.8, to: 3.2, splay: 0.4},
      ],
      vaults: [
        {from: 6.6, spring: 2.6, crown: 4.7, floor: 5.4},
        {from: 8.3, spring: 9, crown: 10.8, floor: 11.5},
      ],
      fallen: {
        stones: 190,
        reach: 6.5,
        lumps: [
          [4.4, -3.4, 2.6, 1.6, 1.4],
          [-2.6, 2.4, 1.9, 1.4, 1.2],
          [3.6, 11.6, 2.2, 1.3, 1.1],
          [4.6, 4.6, 1.7, 1.2, 1],
          [-3.4, 7.6, 1.3, 1.1, 0.9],
        ],
      },
    },
    {
      name: "Ringrone Church",
      middle: [-266.5, 1805.1],
      along: [0.967, -0.254],
      size: [16.65, 8.1],
      floor: 35.5,
      thick: 0.9,
      seed: 77,
      tops: [
        [
          [0, 2.4],
          [3, 1.4],
          [6, 2.2],
          [9.5, 0.2],
          [12.5, 1.6],
          [16.65, 3.4],
        ],
        [
          [0, 3.4],
          [4.05, 7.4],
          [6.4, 4.6],
          [8.1, 3.2],
        ],
        [
          [0, 1.8],
          [4, 2.6],
          [7, 0.4],
          [11, 2.2],
          [16.65, 3.2],
        ],
        [
          [0, 2.4],
          [3, 3],
          [5, 1.2],
          [8.1, 1.8],
        ],
      ],
      holes: [
        {side: 1, at: 4.05, wide: 1.2, from: 1.5, to: 5, splay: 0.3},
        {side: 0, at: 4.6, wide: 1.2, from: -9, to: 2, door: true},
        {side: 2, at: 12.6, wide: 0.6, from: 1, to: 2.4, splay: 0.3},
      ],
      vaults: [],
      fallen: {
        stones: 130,
        reach: 4,
        lumps: [
          [10, -1.8, 1.5, 1, 0.8],
          [7.4, 9.6, 1.3, 0.9, 0.8],
        ],
      },
    },
  ] as ReadonlyArray<RuinedPlan>,
};

export const RINGRONE = {
  gate: [
    [-499, 1934],
    [-492.6, 1932.9],
  ] as const,
  tall: 1.3,
  bars: 7,
  out: 3.4,
  inside: 5,
  steel: 0x899196,
  ground: 0x8a8781,
};

/** The Dock bar and what is round it: world/dockBar.ts. Its front is off the
 *  map, left and right for somebody looking at it from the water; the rest is
 *  metres along that, back from it and up from the terrace, measured off
 *  Street View against the width of the front. */
export const DOCK_BAR = {
  left: [534.9, 1010] as const,
  right: [535.3, 1022.6] as const,
  /** The terrace, over the tide. */
  foot: 3.22,
  deep: 6.4,
  eave: 5.55,
  ridge: 8.1,
  upper: [1.05, 3, 4.98, 6.95, 8.97, 11],
  lower: [0.95, 2.95],
  lamps: [2.02, 5.97, 9.98],
  door: 4.95,
  shop: [6.75, 11.65] as const,
  /** THE DOCK on the slates: how wide and how tall. */
  name: [8.2, 1.5] as const,
  /** The house behind, along the front; how far back it and the wing by the
   *  lane reach; and the wing's windows. */
  rear: [
    [-3.4, 6.4],
    [13.2, 18],
    [8.4, 11.4, 14.2, 16.6],
  ] as const,
  terrace: {
    out: 10.2,
    end: 12.4,
    gap: [4.3, 6.3] as const,
    /** The high wall on the marina's side runs this far out. */
    high: 2.8,
    frame: {u: [0.35, 6.3] as const, out: 5.2, cloth: 3.9},
    tables: [
      [1.6, -2.6],
      [4.2, -3.4],
      [8.2, -3],
      [10.6, -3.6],
      [2.2, -7.2],
      [8.4, -7.4],
      [10.8, -7.2],
    ] as ReadonlyArray<readonly [number, number]>,
    barrels: [
      [0.6, -5.4],
      [6.6, -1.1],
      [11.6, -9.4],
    ] as ReadonlyArray<readonly [number, number]>,
    /** Along, back and how big. */
    bushes: [
      [0.75, -8.9, 0.75],
      [11.4, -5.5, 0.6],
    ] as ReadonlyArray<readonly [number, number, number]>,
    lamp: [523.9, 1022.9] as const,
  },
  marina: {
    south: [
      [524.8, 1009.3],
      [532, 1008.6],
    ] as const,
    north: [
      [522.8, 996.2],
      [533.4, 994.8],
    ] as const,
    link: [
      [523.2, 996.3],
      [524.3, 1004.4],
    ] as const,
    linkDeep: 5.6,
  },
  cottage: {
    left: [537.1, 1042.8] as const,
    right: [552, 1043.7] as const,
    deep: 6.8,
  },
};

/** Numbers 1 to 3 Haven Hill: see world/havenHill.ts. `left` and `right` are
 *  the north and south ends of the side to the harbour. */
export const HAVEN_HILL = {
  tiles: 0x514a44,
  cedar: 0x9c5230,
  leaf: 0x5f8a2c,
  leafTop: 0x74a236,
  roadWall: 0x76878c,
  one: {
    left: [1861.1, 630.3] as const,
    right: [1861.5, 644.5] as const,
    deep: 10.4,
    ridge: 5,
    /** The gutters and the top of the roof. */
    y: [2.55, 5.95] as const,
    windows: [
      [1.2, 2.9],
      [10.3, 12.2],
    ] as ReadonlyArray<readonly [number, number]>,
    box: [5, 8.9] as const,
    dormers: [
      [2.2, 4.3],
      [9.7, 11.8],
    ] as ReadonlyArray<readonly [number, number]>,
    bay: [3.6, 7.2] as const,
    terrace: {u: [3.6, 11.4] as const, out: 4.6},
  },
  two: {
    left: [1848.9, 603] as const,
    right: [1848, 625] as const,
    ridge: 7.9,
    deep: 13.6,
    /** How far the old house is back from the new boxes on its front. */
    set: 2.5,
    y: [2.5, 4.75] as const,
    north: [0, 6.6] as const,
    south: [15.4, 22] as const,
  },
  three: {
    left: [1890.7, 598] as const,
    right: [1890.1, 612.4] as const,
    ridge: 6.1,
    deep: 13,
    /** How far the half behind the ridge comes out past the half in front. */
    ahead: 1.8,
    wall: 0xb4c3d6,
    y: [2.5, 4.9] as const,
    conservatory: [2.6, 9] as const,
    out: 4,
  },
  hedges: [
    // Number 2: along the road up, down the side to the green, and between it
    // and its neighbours.
    {
      line: [
        [1832.8, 607.2],
        [1830.6, 604.4],
        [1865.6, 594.6],
      ],
      tall: 1.35,
      thick: 1.1,
    },
    {
      line: [
        [1823.4, 606],
        [1828, 614.4],
        [1837.8, 633.8],
      ],
      tall: 1.35,
      thick: 1.1,
    },
    {
      line: [
        [1838.2, 633.8],
        [1849.6, 631.6],
        [1858.2, 630],
      ],
      tall: 1.2,
      thick: 0.9,
    },
    {
      line: [
        [1866.4, 594.8],
        [1870.3, 612.9],
        [1877, 626],
        [1885.8, 645.4],
      ],
      tall: 1.5,
      thick: 1.5,
    },
    // Number 1: behind its rails, and behind the wall on the fort road.
    {
      line: [
        [1838.4, 634.6],
        [1847.4, 652.4],
      ],
      tall: 1.25,
      thick: 0.8,
    },
    {
      line: [
        [1850.4, 658.4],
        [1853.6, 664.8],
      ],
      tall: 1.35,
      thick: 0.8,
    },
    {
      line: [
        [1855, 664.6],
        [1884.6, 645.8],
      ],
      tall: 1.6,
      thick: 0.9,
    },
    // Number 3.
    {
      line: [
        [1874.9, 594.6],
        [1874.9, 592.8],
        [1909.6, 581.6],
      ],
      tall: 1.35,
      thick: 1.1,
    },
  ] as ReadonlyArray<{
    line: ReadonlyArray<readonly [number, number]>;
    tall: number;
    thick: number;
  }>,
  blackRails: [
    [
      [1837.2, 634],
      [1846.7, 653],
    ],
    [
      [1849.5, 658.8],
      [1852.6, 665.2],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** Number 7's and number 8's, over the road. */
  whiteRails: [
    [
      [1825.4, 596.6],
      [1859.6, 586],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  brownRails: [
    [
      [1868.6, 583.4],
      [1890.4, 576.6],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  rubble: [
    [1850.6, 668.4],
    [1854, 667],
  ] as ReadonlyArray<readonly [number, number]>,
  painted: [
    [1854, 667],
    [1885.4, 647],
  ] as ReadonlyArray<readonly [number, number]>,
  piers: [
    {at: [1847.3, 654.2], stone: false},
    {at: [1849.2, 658.2], stone: false},
    {at: [1860.4, 585.6], stone: true},
    {at: [1867.4, 583.6], stone: true},
    {at: [1891.4, 576.2], stone: true},
    {at: [1898.4, 574.2], stone: true},
  ] as ReadonlyArray<{at: readonly [number, number]; stone: boolean}>,
};

/** Sandycove: the slip, the beach and the rocks below the road, and four of its
 *  houses. See world/sandycove.ts. The coast on the map there is the sea wall:
 *  COAST_MOVED in tools/build-map.mjs. */
export const SANDYCOVE = {
  /** The slip goes down along the wall from the road. This is the line of the
   *  wall, from the top; how wide it is, how thick the low wall on the other
   *  side of it is and how high, and where it ends, metres over the tide. */
  slip: {
    wall: [
      [-91.2, 3184.8],
      [-92.9, 3186.4],
      [-98.8, 3196.8],
      [-103.3, 3206.9],
      [-105.3, 3216],
    ] as ReadonlyArray<readonly [number, number]>,
    wide: 4.4,
    kerb: 0.65,
    tall: 0.75,
    bottom: -0.7,
    color: 0x7f7b72,
  },
  /** Below the walls, from their foot out to under the water: the two sides of
   *  each in step, how high it is at the wall, and at the far side; how steep
   *  it is at first, where 1 is an even slope; and how rough. */
  shores: [
    {
      name: "sand",
      inner: [
        [-72, 3174.9],
        [-79.5, 3178],
        [-87, 3182.4],
        [-93, 3187],
        [-99, 3197],
        [-103.4, 3207],
        [-105.4, 3216],
        [-104, 3226],
        [-100.4, 3236],
        [-97, 3243],
        [-92, 3250],
      ],
      outer: [
        [-64, 3190],
        [-66, 3195],
        [-68, 3200],
        [-69, 3205],
        [-70, 3210],
        [-71, 3216],
        [-72, 3222],
        [-74, 3230],
        [-76, 3238],
        [-79, 3246],
        [-83, 3252],
      ],
      top: 1.5,
      bottom: -0.75,
      steep: 1.5,
      rough: 0.06,
    },
    {
      name: "rock",
      inner: [
        [-74, 3175.6],
        [-56, 3168.2],
        [-28, 3163.4],
        [-2, 3160.4],
        [31, 3150.5],
        [43.3, 3144.4],
        [49.4, 3152.8],
        [67.8, 3141.2],
        [70.7, 3126.9],
        [100.7, 3101.3],
      ],
      outer: [
        [-66, 3190],
        [-52, 3181],
        [-26, 3176],
        [0, 3175],
        [33, 3164],
        [45, 3162],
        [56, 3164],
        [76, 3150],
        [84, 3140],
        [113, 3115],
      ],
      top: 1.9,
      bottom: -1.1,
      steep: 1.15,
      rough: 0.42,
    },
  ] as ReadonlyArray<{
    name: "sand" | "rock";
    inner: ReadonlyArray<readonly [number, number]>;
    outer: ReadonlyArray<readonly [number, number]>;
    top: number;
    bottom: number;
    steep: number;
    rough: number;
  }>,
  /** How finely those are cut up, metres. */
  cut: 2.2,
  sand: 0xc3b28d,
  shingle: 0x8f897d,
  slate: 0x5d5a57,
  tan: 0xb7a88d,
  weed: 0x3a3b26,
  /** They run nearly along the length of the island. */
  strike: [0.88, -0.47] as const,
  ledgeTall: 1.7,
  /** Rocks off the walls, off the point past the cottage, and round the island:
   *  pale all along the side of it that takes the sea. A rib to every so many
   *  square metres: thin on the island, which is a long way round and is mostly
   *  seen from over here. */
  ledges: [
    {
      line: [
        [-70, 3174],
        [-56, 3168.2],
        [-28, 3163.4],
        [-2, 3160.4],
        [31, 3150.5],
        [43.3, 3144.4],
      ],
      side: 1,
      out: 13,
      pale: 0.35,
      every: 9,
    },
    {
      line: [
        [67.8, 3141.2],
        [70.7, 3126.9],
        [100.7, 3101.3],
        [128.7, 3100.7],
        [147.6, 3080.3],
      ],
      side: 1,
      out: 14,
      pale: 0.55,
      every: 8,
    },
    {
      line: [
        [-109, 3330.8],
        [-108.7, 3319.1],
        [-96.7, 3299],
        [-77.1, 3291.1],
        [-61.9, 3285.3],
        [-69, 3271],
        [-89.6, 3262.2],
        [-94, 3248],
      ],
      side: 1,
      out: 16,
      pale: 0.6,
      every: 8,
    },
    {
      line: [
        [26, 3382],
        [39, 3435],
        [63, 3456],
        [87, 3467],
        [99, 3455],
        [136, 3440],
        [183, 3425],
        [205, 3408],
        [227, 3385],
        [271, 3369],
        [298, 3348],
        [336, 3339],
        [357, 3327],
        [409, 3297],
        [444, 3293],
        [514, 3275],
        [560, 3238],
        [567, 3215],
        [524, 3196],
      ],
      side: 1,
      out: 15,
      pale: 0.85,
      every: 13,
    },
    {
      line: [
        [455, 3192],
        [483, 3156],
        [455, 3145],
        [421, 3124],
        [379, 3107],
        [352, 3107],
        [119, 3238],
        [87, 3246],
        [50, 3280],
      ],
      side: 1,
      out: 9,
      pale: 0.4,
      every: 13,
    },
  ] as ReadonlyArray<{
    line: ReadonlyArray<readonly [number, number]>;
    side: number;
    out: number;
    pale: number;
    every: number;
  }>,
  /** The stub of a stone bollard at each of these keeps cars off the grass. */
  bollards: {
    from: [-113.5, 3186.5],
    to: [-124.5, 3203.5],
    many: 8,
    color: 0xb9b09c,
  } as const,
  lifebuoy: [-101.5, 3181] as const,
  /** Fronts that look out to sea: the two ends, left and right of somebody
   *  looking at the house from the water; and for Seaglass, how far its floor
   *  is over the road. */
  seaglass: {
    left: [-59.6, 3156.6],
    right: [-49.8, 3153.1],
    road: [-55.4, 3164.5],
    up: 2.95,
  } as const,
  modern: [
    // Over the terrace: long white slabs with glass between them.
    {
      left: [51.7, 3095.7],
      right: [71.8, 3081.3],
      floors: [
        {u: [1.5, 23], d: [0.5, 14], tall: 3, out: 2.6},
        {u: [0, 17.5], d: [2.8, 13], tall: 3, out: 2.2},
      ],
    },
    // The end of the terrace.
    {
      left: [94.6, 3092.7],
      right: [100.1, 3085.9],
      floors: [
        {u: [0, 8.7], d: [0.4, 6], tall: 2.6, out: 0.3},
        {u: [-0.6, 8.2], d: [0, 6], tall: 2.7, out: 1.5},
      ],
    },
    // Up behind Seaglass, in three steps.
    {
      left: [-105.6, 3094.4],
      right: [-79.6, 3089.5],
      floors: [
        {u: [0, 25], d: [0, 12], tall: 3, out: 0.5},
        {u: [5, 23], d: [1.8, 15], tall: 3, out: 1.8},
      ],
    },
  ] as ReadonlyArray<{
    left: readonly [number, number];
    right: readonly [number, number];
    floors: ReadonlyArray<{
      u: readonly [number, number];
      d: readonly [number, number];
      tall: number;
      out: number;
    }>;
  }>,
};

/** What is walked on over the broken rock of the shore: world/ledges.ts. How
 *  far apart its heights are, metres; how steeply it goes down from one top to
 *  the next, metres to a metre, and how steeply from so far past the last of
 *  the rock; and the pools in among it, and all round the edge of it: how far
 *  from any rock they go, and where the bottom is, which is shallow enough to
 *  wade. */
export const LEDGES = {
  cell: 0.4,
  steep: 0.55,
  past: 0.8,
  drops: 1.6,
  pool: {wide: 2.4, floor: -0.22},
};

/** The Dock beach, under Castlepark, and the rocks either side of it: see
 *  world/dockBeach.ts. */
export const DOCK_BEACH = {
  /** The sand, from the green round by the water and back under the bank. */
  sand: [
    [643.9, 1092.2],
    [650.3, 1088.3],
    [656.8, 1084.3],
    [662.9, 1081.9],
    [665.3, 1087.9],
    [673.3, 1088.6],
    [676.1, 1095.3],
    [682.5, 1102.5],
    [693.3, 1097.3],
    [696, 1103],
    [681.9, 1113.9],
    [667.9, 1145.3],
    [657.6, 1158.9],
    [653.9, 1172.9],
    [652.4, 1183.5],
    [650.4, 1201.7],
    [643.3, 1195.2],
    [632.6, 1184.7],
    [628.2, 1175.3],
    [623.3, 1166.3],
    [627.9, 1158.8],
    [638.1, 1154],
    [648.7, 1140.5],
    [645.7, 1131.5],
    [650.6, 1125.8],
    [641.5, 1114.8],
    [642.9, 1106.9],
    [638.3, 1099.1],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Which of those corners are at the water, first and last. */
  tide: [9, 15] as const,
  /** Height of the top of the sand; how steeply the bank goes up from there
   *  to the field; and how far back that is made sure of. */
  top: 2.2,
  climb: 0.95,
  reach: 26,
  /** The stone wall between the sand and the green. */
  wall: [
    [642.6, 1091.6],
    [650, 1087],
    [656.4, 1083],
    [663.2, 1080.4],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Rock poking through the sand: x and z, how far it spreads, how high it
   *  stands and how many ribs of it. */
  outcrops: [
    [646, 1120, 8, 2.1, 46],
    [651, 1127.5, 5, 1.3, 20],
    [692, 1104.5, 6, 0.5, 18],
    [640, 1152, 4.5, 1.2, 14],
    [634, 1181, 5, 1.3, 18],
    [648, 1197, 5, 0.8, 16],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  /** Loose stones, mostly along the foot of the bank. */
  stones: 150,
  /** Ledges the tide has cut: the shore they lie off, which side of it the
   *  water is, how far out they reach and what colour they are. */
  ledges: [
    {
      line: [
        [650.4, 1201.7],
        [661.4, 1212.9],
        [671.3, 1225.7],
        [680.6, 1240.3],
        [678.1, 1250],
      ],
      side: -1,
      out: 13,
      pale: 0.15,
    },
    {
      line: [
        [678.1, 1250],
        [684.2, 1255.9],
        [690.8, 1259.4],
        [692, 1270.5],
        [690.4, 1282.3],
        [701.1, 1288.3],
        [703.5, 1295.5],
        [698, 1309.1],
        [692, 1320.6],
        [683.1, 1334.7],
      ],
      side: -1,
      out: 19,
      pale: 0.75,
    },
    {
      line: [
        [683.1, 1334.7],
        [679.4, 1350.2],
        [680.8, 1358.3],
        [690, 1364.8],
        [684, 1377],
        [689, 1394],
        [698, 1399],
        [696, 1417],
        [706, 1444],
        [714, 1460],
        [710, 1482],
        [716, 1510],
        [707, 1521],
        [715, 1539],
        [717, 1561],
        [730, 1583],
        [728, 1607],
        [731, 1637],
      ],
      side: -1,
      out: 10,
      pale: 0.4,
    },
    {
      line: [
        [699, 1106],
        [708.6, 1113.5],
        [717.3, 1105.7],
        [729.8, 1103.4],
        [753.8, 1096.1],
        [759.1, 1089.7],
        [762.3, 1074],
        [773, 1062],
        [775, 1043.2],
        [789.9, 1041.3],
        [785.4, 1035.2],
        [789.6, 1026.1],
        [789.4, 1007.3],
      ],
      side: 1,
      out: 17,
      pale: 0.7,
    },
  ] as ReadonlyArray<{
    line: ReadonlyArray<readonly [number, number]>;
    side: number;
    out: number;
    pale: number;
  }>,
  /** The way the beds of rock run, and how high the ledges are at the shore. */
  strike: [0.9, -0.436] as const,
  ledgeTall: 1.5,
  slate: 0x4a4a48,
  tan: 0x9a8f7a,
  weed: 0x45432f,
};

/** Man Friday, the restaurant below the road by The Spaniard: see
 *  world/manFriday.ts. Along the front, and back from it. */
export const MAN_FRIDAY = {
  left: [344.4, 99] as const,
  right: [373.6, 79.9] as const,
  wall: 0xe9e5da,
  cabin: 0x26352f,
  ranges: [
    {u: [9.3, 34.9], d: [0, 5.1], eave: 2.35, ridge: 4.5},
    {u: [7.2, 31.5], d: [5.1, 9.9], eave: 2.35, ridge: 4.8},
    {u: [0, 9.3], d: [0, 6.4], eave: 2.35, ridge: 4.6},
  ] as ReadonlyArray<{
    u: readonly [number, number];
    d: readonly [number, number];
    eave: number;
    ridge: number;
  }>,
  sunRoom: {u: [11.1, 17.9] as const, d: [9.9, 12.8] as const},
  lean: {
    u: [26, 31.2] as const,
    d: [9.9, 16.5] as const,
    eave: 2.2,
    ridge: 2.9,
  },
  /** The hollow it stands in: how far down, and how the sides come up. */
  hollow: {
    at: [355.8, 84.4],
    run: [0.837, -0.547],
    half: [18.5, 8.5],
    down: 0.9,
    level: 0.5,
    bank: 6,
    reach: 40,
  } as {
    at: readonly [number, number];
    run: readonly [number, number];
    half: readonly [number, number];
    down: number;
    level: number;
    bank: number;
    reach: number;
  },
  /** The wall along the road and the gate in it, by how far along. */
  wallRun: [-14, 58] as const,
  gate: [-1.6, 1.2] as const,
  door: 5.95,
  wallTall: 0.95,
  verge: 0.3,
};

/** Beside the Low Road: the blue house's gate, by its two posts; and Scilly's
 *  name on its green railing in the garden, left to right as read. */
export const LOW_ROAD = {
  gate: {from: [455.85, -80.4], to: [456.15, -83.2]},
  name: {left: [433.4, 9.2], right: [432.2, 13]},
  notice: [432.6, 1.5],
} as {
  gate: {
    from: readonly [number, number];
    to: readonly [number, number];
  };
  name: {
    left: readonly [number, number];
    right: readonly [number, number];
  };
  notice: readonly [number, number];
};

/** The slip at the head of the creek: world/creekHead.ts. The gap in the
 *  wall is between two corners of the coast in tools/build-map.mjs. */
export const CREEK_HEAD = {
  from: [439.2, -95.6] as const,
  to: [443.4, -94.2] as const,
  long: 11,
  bottom: -1.2,
  bollards: 5,
};

/** Kinsale Tennis Club, and the rugby pitches next door: world/tennisClub.ts.
 *  A pen is its middle, the way its courts run, and half its sizes: along
 *  them, and across. */
export const TENNIS_CLUB = {
  middle: [2070, -280] as const,
  reach: 110,
  /** Level this far past each pen, and then a bank this wide. */
  level: 3,
  bank: 6,
  /** The club's own ground: mown, and nothing growing wild on it. */
  grounds: [
    [1990, -231],
    [2027.5, -278],
    [2088, -343],
    [2113, -368],
    [2146, -339],
    [2106, -277],
    [2086, -287],
    [2060, -240],
    [2052, -215],
    [2020, -205],
  ] as ReadonlyArray<readonly [number, number]>,
  /** `courts` are how far across the pen each one's middle is; `gate` and
   *  `windy` which side has the gate and which the wind cloth, and `lights`
   *  where the masts are: along, and which side. */
  pens: [
    {
      at: [2026.9, -244.65],
      run: [-0.577, 0.817],
      half: [17.6, 14.4],
      courts: [-6.9, 6.9],
      gate: 0,
      windy: 2,
      poles: true,
      small: false,
      lights: [
        [-10, -1],
        [10, -1],
        [-10, 1],
        [10, 1],
      ],
    },
    {
      at: [2048.35, -277.95],
      run: [-0.585, 0.811],
      half: [15.9, 8.6],
      courts: [0],
      gate: 0,
      windy: 2,
      poles: false,
      small: false,
      lights: [
        [-9, -1],
        [9, -1],
        [-9, 1],
        [9, 1],
      ],
    },
    {
      at: [2063.35, -297.7],
      run: [-0.597, 0.803],
      half: [8.6, 5],
      courts: [0],
      gate: 0,
      windy: 2,
      poles: false,
      small: true,
      lights: [
        [0, -1],
        [0, 1],
      ],
    },
    {
      at: [2111.85, -329],
      run: [0.689, -0.723],
      half: [16.6, 15.7],
      courts: [-7.6, 7.6],
      gate: 3,
      windy: 0,
      poles: false,
      small: false,
      lights: [
        [-10, -1],
        [0, -1],
        [10, -1],
        [-10, 1],
        [0, 1],
        [10, 1],
      ],
    },
  ] as ReadonlyArray<{
    at: readonly [number, number];
    run: readonly [number, number];
    half: readonly [number, number];
    courts: ReadonlyArray<number>;
    gate: number;
    windy: number;
    poles: boolean;
    small: boolean;
    lights: ReadonlyArray<readonly [number, number]>;
  }>,
  court: 0x2a62b8,
  surround: 0xb5523a,
  cloth: 0x24402f,
  /** The size of a court is the rules': the lines, and how far the net is
   *  from the service line. The blue goes on past the lines a little. */
  full: {long: 23.77, wide: 10.97, singles: 8.23, service: 6.4},
  small: {long: 14, wide: 8, singles: 6, service: 4},
  line: 0.08,
  apron: [0.5, 0.35] as const,
  fence: {tall: 2.75, post: 3, color: 0x1f3a2c},
  mast: 8,
  /** Which side of the last pen the golden cypresses are. */
  cypresses: -1,
  clubhouse: [
    [2060.2, -269.2],
    [2068.8, -263.3],
    [2061.2, -252.2],
    [2052.5, -258.1],
  ] as ReadonlyArray<readonly [number, number]>,
  board: {at: [2019, -221.5] as const, look: [2022.4, -219.2] as const},
  stone: [2024.5, -219.6] as const,
  rugby: [
    [
      [2088.8, -280.5],
      [2170.7, -222.8],
      [2131.1, -167],
      [2049.2, -224.6],
    ],
    [
      [2145.2, -329.1],
      [2223.8, -271.8],
      [2189.4, -224.8],
      [2110.7, -282.1],
    ],
    [
      [2190.1, -400],
      [2275.2, -339.7],
      [2239.4, -289.5],
      [2154.3, -349.7],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
};

/** The White House's back door and the shed by it, at the bottom of Chairman's
 *  Lane: world/whiteHouseYard.ts. */
export const WHITE_HOUSE_YARD = {
  shedLeft: [-63.8, -124.8] as const,
  shedRight: [-67.9, -117.2] as const,
  wallEnd: [-72.7, -106] as const,
  /** Where the next range up the lane begins. */
  gap: [-62.3, -126.8] as const,
  shed: {
    deep: 17,
    eave: 3.8,
    ridge: 6.3,
    /** How wide a sheet of tin is, and how many have been replaced. */
    sheet: 0.95,
    newer: 0.14,
  },
  rust: 0x6e3524,
  red: 0xa8202c,
  /** The middle of the door, along the wall from the shed; how wide the red
   *  front round it is; and how high the wall. */
  door: 5.7,
  front: 4.2,
  wallTop: 3.75,
};

/** The houses of Scilly that are built by hand: world/scilly.ts. Each is its
 *  front, left and right for somebody looking at it, off the map, and how far
 *  back it goes, metres. */
export const SCILLY = {
  /** The terrace of five, from the water. Its gardens are a storey under the
   *  lane: three floors to the sea, and two to the lane. */
  terrace: {
    left: [495.8, 141.9],
    right: [521.5, 123.7],
    deep: 8.75,
    foot: 2.45,
    lane: 2.65,
    eave: 7.85,
    rise: 2.9,
    slates: 0x746c80,
    /** The paint on the lane side, from the blue one up. */
    paint: [0x1f3f9c, 0xecdc92, 0x57544f, 0xd9786a, 0xd9d0ae],
    doors: [0xe08a2c, 0x22304a, 0x2a2c30, 0x2a2c30, 0x3a4a3c],
    /** The jetty off the end of the gardens, on scaffold poles. */
    jetty: {from: 9, to: 25, wide: 3.2},
  },
  laneHouse: {left: [487.8, 127.7], right: [499.3, 120.9], deep: 7.9},
  tinStore: {left: [499.3, 120.9], right: [513.2, 112.5], deep: 7.1},
  ardNaLir: {left: [325, 136.8], right: [330.8, 145.3], foot: 11.5},
  kipper: {left: [325.3, 200.9], right: [328.5, 218.9], deep: 10, foot: 2.75},
  harbourBar: {left: [316.5, 187.8], right: [325.3, 186.7], deep: 10.8},
  clapboard: {left: [301.6, 192.2], right: [315.5, 191.2], deep: 13},
  corafinne: {left: [456.9, 121.1], right: [472.4, 113.4], foot: 10.1},
  oceanbreeze: {left: [486.3, 56.4], right: [494.5, 50], foot: 20.7},
  orangeRow: {left: [383.1, 104.7], right: [372.2, 115.3], deep: 6.7},
  store: {left: [255.2, 130.5], right: [262.1, 164.9], deep: 7.5},
  boathouse: {left: [246.6, 164.4], right: [242.7, 177.1], deep: 9},
  brickHouse: {left: [239.7, 188.3], right: [245.9, 202.6], deep: 7.5},
  raffeen: {left: [270.7, 193.5], right: [271.9, 207.9]},
  /** The lawns on the two arms of the dock. The quays pave everything this
   *  near the water, and these are painted back over them. */
  lawns: [
    [
      [227.4, 141],
      [244.3, 137.2],
      [246.3, 147.2],
      [229, 151.6],
    ],
    [
      [231, 164.2],
      [245.4, 163.2],
      [241.8, 177.6],
      [232.6, 176.4],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** The clipped hedges round the two lawns either side of the dock. */
  hedges: [
    [
      [244, 137.5],
      [227.6, 141.2],
      [229, 151.8],
    ],
    [
      [245, 163.2],
      [231, 164.4],
      [232.4, 176.4],
      [241.6, 177.8],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
} as const;

/** Where the fronts of the big buildings in the town begin and end, left and
 *  right for somebody looking at them, off the map: world/desmondCastle.ts,
 *  world/townHalls.ts, world/townHotels.ts. */
export const TOWN_LANDMARKS = {
  castle: {left: [-150.31, -154.26], right: [-146.07, -158.94]},
  methodist: {left: [-1.73, 20.19], right: [5.07, 11.03]},
  temperance: {left: [-4.78, 30.37], right: [-19.88, 19.66]},
  cronins: {left: [30.78, 5.84], right: [11.95, 31.46]},
  /** It stands with its back to the Mall and its front a storey lower, on the
   *  green; so its foot is given, not taken from the ground. */
  municipal: {
    left: [74.64, 379.62],
    right: [66.42, 361.69],
    foot: 18.4,
    deep: 15.8,
    /** Heights over the lawn: the terrace; the string course under the first
     *  floor, and the one under the battlements; the parapet; the towers. */
    terrace: 0.9,
    second: 7.9,
    band: 12.8,
    parapet: 14.2,
    towerTop: 16.1,
    /** Sill and height of the windows on each floor. */
    windows: [
      [3.5, 3.6],
      [8.3, 3.95],
    ],
    /** Where the left tower ends along the front, and the right one begins. */
    towers: [5.1, 15],
    terraceDeep: 3,
    seats: [17.4, 23.6],
    tubs: [0.6, 4.1, 9, 14.6],
  },
  convent: {left: [-85.77, 153.86], right: [-128.84, 116.64]},
  perryville: {left: [105.95, 9.06], right: [131.36, 12.01]},
  longQuay: {left: [92.1, 7.5], right: [105.93, 9.05]},
  blueHaven: {left: [-48.33, -74.95], right: [-16.83, -49.18]},
} as const;

/** Pier Road from the coach bay to the playground: the wide footpath along
 *  the front of the Town Car Park with its three stone sails, and the Town
 *  Park beyond Crowley's Quay. See world/townPark.ts. Everything on the
 *  footpath is placed by how far along the road it is, in metres from the
 *  first spot in `quay`, and how far out from the middle of the road, to the
 *  side of the town. From Street View, October 2025, and from the air. */
export const TOWN_PARK = {
  /** The middle of Pier Road past the car park, going south-east. */
  quay: [
    [72, 116],
    [83.8, 127.6],
    [109.4, 152.6],
    [125.6, 171.3],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Out from the middle of the road: its edge, the kerb behind the coach
   *  bay, and the back of the footpath, where the low wall is. */
  edge: 3.6,
  kerb: 6.3,
  back: 12.6,
  /** The coach bay, of red tarmac: from where to where along the road. */
  bay: [6, 60] as const,
  /** The paving stops on a slant at Crowley's Quay: how far along at the
   *  edge of the road, and at the wall. */
  ends: [73, 68.5] as const,
  /** The kerb's height over the road, how far over it the bay stands so that
   *  the two are not one surface, and how far over the ground the paving is
   *  where the ground behind is higher than the kerb. */
  kerbTall: 0.14,
  bayProud: 0.03,
  proud: 0.06,
  setts: 0x6f6c68,
  red: 0x8a4b3d,
  kerbStone: 0x9a968c,
  /** The low rendered wall the seats back on to, with the hedge behind it. */
  wall: {from: 1, to: 62.5, out: 12.85, tall: 0.45, thick: 0.4},
  render: 0x8e8f8d,
  cope: 0x77756f,
  /** The rubble wall that ends it, round behind the memorial. */
  rubble: [
    [62.5, 12.85],
    [66.2, 12.8],
    [68.6, 9.8],
  ] as ReadonlyArray<readonly [number, number]>,
  rubbleTall: 0.8,
  stone: 0x7d7a72,
  /** The McCarthy brothers' memorial: a pillar of cut stone with their two
   *  heads in bronze on it. */
  memorial: [66.6, 10.6] as const,
  /**
   * The three sails, of grey stone. Each is two slabs leaning together: where
   * its middle is, which way the first slab leans (degrees round from north),
   * and for each slab how far along that way its foot and its head are, how
   * tall, how much it bellies (1 is straight), how thick, and how wide at the
   * foot and at the head. Children climb the low ones.
   */
  sails: [
    {
      // The low one by the seats is the same on both sides.
      at: [26.8, 8.9],
      heading: 165,
      twin: true,
      slabs: [
        {foot: 0, head: 3.3, tall: 2.5, bow: 1, thick: 0.36, wide: [3, 2.8]},
        {foot: 6.6, head: 3.3, tall: 2.5, bow: 1, thick: 0.36, wide: [3, 2.8]},
      ],
    },
    {
      // And so is the tall one: they lean back to back at the top.
      at: [45.1, 9],
      heading: 15,
      twin: true,
      slabs: [
        {
          foot: 0,
          head: 2.8,
          tall: 5.6,
          bow: 1.8,
          thick: 0.32,
          wide: [2.6, 0.45],
        },
        {
          foot: 6.12,
          head: 3.32,
          tall: 5.6,
          bow: 1.8,
          thick: 0.32,
          wide: [2.6, 0.45],
        },
      ],
    },
    {
      at: [59.6, 10.9],
      heading: 229,
      slabs: [
        {foot: 0, head: 0.9, tall: 2.4, bow: 1, thick: 0.28, wide: [3.2, 2.5]},
        {
          foot: 2.1,
          head: 1.15,
          tall: 2.4,
          bow: 1,
          thick: 0.25,
          wide: [2.9, 2.4],
        },
      ],
    },
  ] as ReadonlyArray<{
    at: readonly [number, number];
    heading: number;
    /** The second slab is as pale as the first. */
    twin?: boolean;
    slabs: ReadonlyArray<{
      foot: number;
      head: number;
      tall: number;
      bow: number;
      thick: number;
      wide: readonly [number, number];
    }>;
  }>,
  /** The face of a sail, and the darker slab propping it. */
  granite: [0x8d8f91, 0x5f6266] as const,
  /** Seats with their backs to the wall, a tub of flowers, bins, the hoops
   *  for bicycles, lamps and a sign: along, and out. */
  seats: [
    [22, 12],
    [53.3, 12],
    [56.1, 12],
  ] as ReadonlyArray<readonly [number, number]>,
  seatWood: 0x8a5a36,
  tubs: [[24.6, 11.7]] as ReadonlyArray<readonly [number, number]>,
  bins: [
    [32.4, 10.4],
    [50.2, 10.6],
    [63.5, 9.2],
  ] as ReadonlyArray<readonly [number, number]>,
  hoops: [
    [31.6, 7.4],
    [33.4, 7.4],
  ] as ReadonlyArray<readonly [number, number]>,
  lamps: [
    [10, 6.9],
    [36, 6.9],
    [62, 6.9],
  ] as ReadonlyArray<readonly [number, number]>,
  lampTall: 7,
  signs: [[51.2, 10.9]] as ReadonlyArray<readonly [number, number]>,

  /**
   * The other side of the road, by the water: tarmac out to the low rubble
   * wall on the quay, with bays for cars parked nose-in to it. How far out
   * from the middle of the road it starts, which is over the yellow lines, as
   * there are none here; how far out it is still level with the road; how
   * near the water's edge it stops, which is the back of the wall; the
   * furthest out a wall is looked for; the least room worth paving; how far
   * along the first road it goes; metres between one row of it and the next,
   * how many rows to a bay, and how long a bay is.
   */
  quaySide: {
    from: 3.15,
    level: 3.8,
    wall: 0.55,
    furthest: 14,
    least: 2,
    to: 77,
    step: 1.25,
    every: 2,
    bay: 4.8,
    proud: 0.03,
    tarmac: 0x6a6a6b,
  },

  /** Pier Road again, past the park: the same way of placing things. */
  parkRoad: [
    [129, 175.5],
    [139.6, 188.7],
    [153, 212.3],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Its footpath, between the road and the park's wall. */
  path: {from: 0, to: 44, out: 5.65, flags: 0x8f8b84},
  /** The rubble wall, with a white pier at each end of it. */
  parkWall: {from: 3, to: 43.6, out: 5.95, tall: 0.9, thick: 0.45},
  pier: {wide: 0.5, tall: 1.2, white: 0xe9e8e2, cap: 0x3a3b3d},
  /** Inside it: seats with their backs to the wall, cabbage palms, the row
   *  of flagpoles and a lamp. */
  parkSeats: [
    [6.4, 6.9],
    [10.7, 6.9],
    [15.1, 6.9],
    [22.1, 6.9],
    [24.9, 6.9],
    [29.9, 6.9],
  ] as ReadonlyArray<readonly [number, number]>,
  palms: [
    [4.5, 10],
    [9, 10.4],
    [13.5, 10],
  ] as ReadonlyArray<readonly [number, number]>,
  palm: 0x5d7d3a,
  poles: {
    from: 24,
    every: 3,
    out: 9.7,
    tall: 7.5,
    flags: [0x1f8a4c, 0xf2f0ea, 0xe8862a, 0x23408f, 0xc4161f, 0xf0c21c],
  },
  parkLamps: [
    [19.5, 9.8],
    [37, 12],
  ] as ReadonlyArray<readonly [number, number]>,
  /** White stone stumps along Crowley's Quay: from, to, and how far apart. */
  stumps: {from: [89, 193.9], to: [120.5, 178], every: 3.5},
  /** The fountain where the paths meet, with its white sails. */
  fountain: {at: [115.1, 206.1], apron: 3.4, pool: 2.2, sails: 3},
  /** The playground: its corners, the gap for the gate along its north
   *  side, and what is in it, each so far along its south side and so far
   *  in from it. */
  playground: {
    ring: [
      [117.2, 231],
      [135.7, 221.6],
      [130.4, 211.3],
      [112, 220.6],
    ] as ReadonlyArray<readonly [number, number]>,
    gate: 1.6,
    rail: 1.1,
    pad: 0x4c9a5e,
    proud: 0.04,
    tower: [5.5, 6],
    swings: [13, 5],
    roundabout: [9, 2.6],
    rocker: [17.6, 8.2],
    seesaw: [17, 3.2],
    seat: [2.4, 9],
    timber: 0x9a6b3f,
    roof: 0x3f8f4a,
    slide: 0xe8b820,
    red: 0xc8322c,
    blue: 0x2f68b4,
  },
} as const;

/** Pier Road from the lane by the playground to Denis Quay: the walls, hedges
 *  and gates down the side of Actons, all but the one wall that is in
 *  ROAD_WALLS, and the quay across from them. See world/pierRoad.ts. Everything
 *  is placed by how far along the road it is, in metres from the first spot in
 *  `line`, and how far out from the middle of it: more than nothing is the side
 *  of the hotel. Measured off Street View, October 2025, where the same gates are
 *  in view from one spot and the next. */
export const PIER_ROAD = {
  line: [
    [153, 212.3],
    [154.6, 215.3],
    [163.7, 231.7],
    [186.4, 273.7],
    [194.5, 288.7],
    [201, 300.8],
    [205.8, 309.7],
    [217.9, 331.8],
    [234.1, 367.2],
  ] as ReadonlyArray<readonly [number, number]>,
  edge: 3.6,
  /** The middle of the walls. */
  wall: 6.45,
  /** Actons' wall: from where to where, how tall, and how far it goes back in
   *  along the drive; and the stones on edge along the top of it: how far from
   *  one to the next, and the least and the most one stands up. */
  actons: {from: 6.7, to: 67.5, tall: 0.95, back: 9.5},
  cocks: {every: 0.24, tall: [0.12, 0.26], deep: 0.34, long: 0.13},
  stone: 0x8b867a,
  /** The garden walls: from where to where, of what, how tall, how tall the
   *  railings on them are, and how high the hedge behind them is. */
  walls: [
    // The white house: a low wall, and a hedge over your head.
    [73.9, 79, "stone", 1, 0, 2.9],
    [84.8, 89.2, "stone", 1, 0, 2.9],
    // The dark one: a wall too high to see over, and then a blue one.
    [90.5, 95.4, "stone", 2.2, 0, 0],
    [102.6, 105.7, "blue", 0.55, 0.5, 2.5],
    [111.2, 132.6, "blue", 0.55, 0.5, 2.5],
    // The garden on the corner: brick, and clipped.
    [155.8, 159.3, "brick", 0.4, 0, 2.1],
    [160, 166.2, "brick", 0.55, 0, 1.7],
  ] as ReadonlyArray<
    readonly [
      number,
      number,
      "stone" | "blue" | "brick",
      number,
      number,
      number,
    ]
  >,
  /** How thick they are and the hedge is, and how far behind the wall the
   *  middle of the hedge is. */
  thick: 0.4,
  hedge: {thick: 0.95, back: 0.7},
  /** The colour of each, and of its cap. */
  faces: {
    stone: [0x8b867a, 0x9a968b],
    blue: [0x59687a, 0x4f5c6b],
    brick: [0x9a5a45, 0x8f5340],
  },
  /** From where to where, how tall, and of what. */
  piers: [
    [73.3, 73.9, 1.5, "stone"],
    [79, 79.8, 1.75, "stone"],
    [84, 84.8, 1.75, "stone"],
    [89.2, 90.5, 2.3, "stone"],
    [95.4, 97, 2.35, "stone"],
    [99.5, 100.4, 2.35, "stone"],
    [100.4, 101.2, 2.45, "blue"],
    [102, 102.6, 2.35, "blue"],
    [105.7, 106.6, 2.45, "blue"],
    [110.4, 111.2, 2.45, "blue"],
    [155, 155.8, 1.75, "brick"],
    [159.3, 160, 1.45, "brick"],
    [166.2, 166.9, 1.6, "brick"],
  ] as ReadonlyArray<
    readonly [number, number, number, "stone" | "blue" | "brick"]
  >,
  pierDeep: 0.7,
  /** From where to where, how tall, what colour, and whether its two leaves
   *  stand open, folded back into the drive. */
  gates: [
    {from: 79.8, to: 84, tall: 1.9, color: 0x4a2c26, open: false},
    {from: 97, to: 99.5, tall: 2.1, color: 0x57302a, open: false},
    {from: 101.2, to: 102, tall: 2.1, color: 0xa29a8a, open: false},
    {from: 106.6, to: 110.4, tall: 1.9, color: 0xa29a8a, open: true},
  ] as ReadonlyArray<{
    from: number;
    to: number;
    tall: number;
    color: number;
    open: boolean;
  }>,
  board: 0.14,
  lamps: [21.3, 58.6, 88.9, 126, 158],
  lampOut: 5.5,
  lampTall: 7,
  /** What divides the car park and the gardens, in metres east and south; and
   *  the brick and hedge round the corner into Denis Quay. */
  between: [
    {
      line: [
        [183, 280.5],
        [180.5, 285.8],
        [174, 292],
        [150, 304.7],
      ],
      tall: 2.3,
    },
    {
      line: [
        [191, 299.6],
        [181.4, 302.6],
        [169.5, 308.6],
      ],
      tall: 1.9,
    },
  ] as ReadonlyArray<{
    line: ReadonlyArray<readonly [number, number]>;
    tall: number;
  }>,
  corner: {long: 20, brick: 0.55, hedge: 1.7},
  /** The stone house's chimneys, in metres east and south: how wide, how deep,
   *  how tall, and of what. The pale one is between its tower and the south
   *  wing, and the brick one on the north side of the other. */
  stacks: [
    {
      at: [208.3, 348.05],
      size: [0.95, 0.6, 9.7],
      color: 0xcfc8b8,
      brick: false,
    },
    {at: [202.6, 339.3], size: [0.6, 0.9, 8.2], color: 0x9a5a45, brick: true},
  ],
  /** The bed behind Actons' wall in front of the pool: from, to and how far
   *  out, russet bushes this far apart; and the cabbage palm in it. */
  bed: {from: 13, to: 27, out: 7.9, every: 1.15, palm: [19.6, 9]},
  russet: [0x7b5236, 0x8a5f3a, 0x6c6a35],
  /** The setts of the quay: from where to where, how near the edge of it they
   *  stop, and how far over the road they are. */
  quay: {
    from: 25,
    to: 101,
    step: 1.5,
    wall: 0.55,
    furthest: 20,
    kerb: 0.12,
    proud: 0.045,
    setts: 0x6f6c68,
    kerbStone: 0x9a968c,
  },
  /** Tarmac over the corner between the road and the slip, level with the one
   *  and the other: from where to where, and how far out. The map has a kerb
   *  all round it, as if it were a lawn. */
  slip: {from: 0, to: 20, out: [3.4, 8.8], step: 2, proud: 0.03},
  /** Bollards at the kerb in front of the mast. */
  bollards: {from: 26, to: 41, every: 3.5, out: 4.1, tall: 1},
  /** The ship's mast: where; how tall; the height and the length of each of
   *  its yards, which lie across the corner; and the height of its top. */
  mast: {
    at: [37, -10.8],
    tall: 21.5,
    yards: [
      [7, 10],
      [16.4, 8.4],
    ],
    top: 8.6,
    pole: 0x4a4744,
    plinth: 0x8d877a,
  },
  /** The little boat of steel and wood, sailing on a block of stone. */
  boat: {
    at: [28.4, -11],
    block: [3.4, 2, 1],
    long: 3,
    wide: 1.1,
    sail: 2.4,
    hull: 0x4b2a22,
    steel: 0x8b9092,
  },
} as const;

/** The Bowling Green, the level garden in front of the Municipal Hall:
 *  world/bowlingGreen.ts. Its outline and its path are the map's; what is on
 *  it was placed from the air. */
export const BOWLING_GREEN = {
  ring: [
    [57, 340.6],
    [90.6, 325],
    [117.6, 382.7],
    [109.4, 386.5],
    [102.9, 372.6],
    [77.5, 384.4],
  ] as ReadonlyArray<readonly [number, number]>,
  /** The car park at the end of it, on the same shelf. */
  carPark: [
    [77.5, 384.4],
    [102.9, 372.6],
    [109.4, 386.5],
    [97.2, 392.2],
    [84, 398.3],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Its height: eight metres under the Mall, which is the whole of the
   *  hall's ground floor. */
  floor: 18.4,
  /** Level this far past its edge, so the ground's five-metre squares do not
   *  cut its corners. */
  shelf: 4,
  /** How steeply the car park and the lane to it come up to it, and how low
   *  the ground has to be to be the town at its foot and not theirs. */
  ramp: 0.3,
  town: 10,
  /** How steeply it goes down to the backs of Lower O'Connell Street under the
   *  wall. One even slope the length of it: with a drop from one post of the
   *  ground to the next, the bank was a row of peaks. */
  bank: 2.6,
  /** Which way the path runs: down the hall's front, towards the car park. */
  path: [0.294, 0.956] as const,
  /** Along the side over the town, holding the garden up as well: how far
   *  down it goes is `deep`. */
  deep: 9,
  walls: [
    [
      [90.3, 325.6],
      [117.2, 382.6],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  limes: {
    from: [88.4, 330.4] as const,
    to: [102.1, 359.4] as const,
    count: 9,
    trunk: 4.1,
  },
  /** x, z, how long and how wide, all east of the path. */
  beds: [
    [85.2, 337.5, 3, 1.9],
    [87, 343.6, 2.6, 1.8],
    [88.8, 349.4, 3.2, 2],
    [90.7, 355.6, 2.8, 2.1],
    [92.9, 362, 3.4, 2.1],
    [95.6, 369, 3, 2],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** x, z, and which side of the path: -1 is the hall's. */
  seats: [
    [80.9, 348.6, -1],
    [84.3, 359.7, -1],
    [87.6, 370.4, -1],
    [92.6, 374.2, 1],
  ] as ReadonlyArray<readonly [number, number, number]>,
  seatLong: 2.8,
  /** The tarmac path down the middle, over the gravel one the map lays. */
  walk: [
    [77.6, 332.4],
    [91, 375.9],
  ] as const,
  walkLift: 0.14,
  /** The little round pool on its apron of setts, by the car park. */
  pool: {at: [82.2, 374.6], radius: 1.7, apron: 4.2},
  /** The big square-planted beds near the hall. */
  show: [[79.4, 366.6, 5.4, 2.4]] as ReadonlyArray<
    readonly [number, number, number, number]
  >,
  /** The bank up to the Mall, and the end over Green Hill either side of the
   *  steps. */
  shrubs: [
    {from: [58.5, 342.5], to: [62.4, 351.5], rows: 3},
    {from: [73.5, 332.2], to: [57.5, 339.6], rows: 2},
  ] as ReadonlyArray<{
    from: readonly [number, number];
    to: readonly [number, number];
    rows: number;
  }>,
} as const;

/** The back gardens of Eltin's Wood and The Orchards: world/backGardens.ts.
 *  Metres; and how many gardens out of one have each thing. */
export const BACK_GARDENS = {
  /** West, north, east and south of both; then the outlines of each. */
  box: [-745, 270, -290, 740] as const,
  estates: [
    [
      [-740, 545],
      [-698, 400],
      [-648, 416],
      [-582, 438],
      [-492, 455],
      [-446, 463],
      [-382, 468],
      [-300, 475],
      [-304, 534],
      [-359, 624],
      [-392, 670],
      [-429, 712],
      [-452, 733],
      [-460, 711],
      [-428, 662],
      [-411, 611],
    ],
    [
      [-648, 416],
      [-641, 391],
      [-632, 393],
      [-617, 340],
      [-538, 358],
      [-512, 319],
      [-452, 288],
      [-408, 280],
      [-333, 277],
      [-336, 471],
      [-382, 468],
      [-446, 463],
      [-492, 455],
      [-582, 438],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** Houses this wide have one. Wider is a block of flats. */
  narrowest: 3.5,
  widest: 15,
  /** How long they are, and how wide the way round the end house is. */
  shortest: 2.6,
  longest: 11,
  passage: 1.6,
  /** A fence stays this far behind the pavement. */
  offRoad: 0.5,
  /** One this near another is the same fence. */
  same: 0.9,
  /** Smaller than this, square metres, and it is not fenced at all; and how
   *  far a shed stands from the fences, metres. */
  least: 9,
  clear: 0.22,
  panel: 1.83,
  tall: 1.75,
  post: 0xb3aea3,
  boards: [0x8a4f35, 0x7d5a40, 0x9a7a55, 0x8b7b68, 0x6f5a48, 0x9b6a42],
  decks: 0.35,
  tables: 0.4,
  sheds: 0.6,
  shedColors: [0x8a5a3a, 0x7a4632, 0x6d7a5c, 0xd9dcd8, 0x8f7a5e, 0x5d6b70],
  lines: 0.35,
  airers: 0.2,
  trampolines: 0.07,
  washing: [0xf2f2ee, 0x5b7fb0, 0xc75b52, 0xe0c86a, 0x4a4d55, 0x8fb7a5],
};

/** The marsh beside Blacks Distillery, where the birds are, and the causeway
 *  that takes the road along between it and the river: world/marsh.ts. The
 *  outlines are off the map and the satellite picture, metres. */
export const MARSH = {
  /** West, north, east and south of all of it. */
  box: [-1110, 330, -725, 925] as const,
  /** The whole wet ground: the lagoon with its reeds, and Commoge Marsh at the
   *  head of it. */
  wet: [
    [
      [-841, 910],
      [-866, 878],
      [-886, 862],
      [-960, 802],
      [-1002, 769],
      [-1055, 727],
      [-1052, 692],
      [-1044, 679],
      [-998, 617],
      [-1058, 561],
      [-1008, 516],
      [-1014, 502],
      [-949, 476],
      [-902, 443],
      [-861, 401],
      [-838, 412],
      [-839, 446],
      [-867, 491],
      [-800, 527],
      [-812, 548],
      [-827, 573],
      [-829, 603],
      [-854, 644],
      [-856, 682],
      [-852, 706],
      [-850, 716],
      [-842, 744],
      [-832, 777],
      [-830, 786],
      [-824, 819],
      [-823, 888],
    ],
    [
      [-867, 491],
      [-839, 446],
      [-838, 412],
      [-861, 401],
      [-902, 443],
      [-949, 476],
      [-1014, 502],
      [-1008, 516],
      [-1058, 561],
      [-1093, 532],
      [-1035, 471],
      [-871, 344],
      [-777, 362],
      [-784, 421],
      [-739, 418],
      [-773, 488],
      [-800, 527],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** The part of it that is open water. */
  open: [
    [-1035.7, 738.1],
    [-1010.6, 758],
    [-1003.7, 755.8],
    [-989.6, 767],
    [-990.2, 774.2],
    [-957.4, 800.4],
    [-890.8, 853.3],
    [-880, 842],
    [-873, 815],
    [-874, 780],
    [-869, 740],
    [-867, 705],
    [-875, 675],
    [-869, 645],
    [-847, 612],
    [-847, 585],
    [-839, 560],
    [-851, 535],
    [-872, 515],
    [-900, 500],
    [-930, 492],
    [-955, 505],
    [-962, 530],
    [-955, 560],
    [-965, 590],
    [-985, 620],
    [-1000, 655],
    [-1018, 690],
    [-1034, 715],
  ] as ReadonlyArray<readonly [number, number]>,
  /** What colour the water is, to look down into. */
  water: 0x5f6a68,
  murk: 4.5,
  /** Mud that stands clear of the water: middle, and half its length each way.
   *  The birds feed along the edges of it. */
  mud: [
    [-966, 612, 13, 26],
    [-938, 520, 18, 12],
    [-998, 700, 10, 20],
    [-880, 610, 9, 16],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** An old straight bank down the length of the lagoon, a yard wide. */
  bank: [
    [-982, 764],
    [-960, 694],
    [-938, 622],
    [-913, 545],
    [-896, 503],
  ] as ReadonlyArray<readonly [number, number]>,
  /** How deep it is, how steeply it gets there, and how the wet ground rises
   *  away from it to so high at most. Deep enough that the sea's shader does
   *  not draw surf all over it: that starts at half a metre. */
  deep: 0.95,
  shelve: 0.17,
  rise: 0.05,
  high: 0.95,
  /** The made ground of the causeway, from the middle of the road: kept as it
   *  is this far out, and gone by so far. */
  keep: [9.4, 12] as const,
  /** The middle of the road, over the causeway and then up past the marsh. */
  road: [
    [-1094, 704],
    [-1074, 720],
    [-1066, 728],
    [-1006, 777],
    [-951, 820],
    [-889, 869],
    [-878, 878],
  ] as ReadonlyArray<readonly [number, number]>,
  quay: [
    [-876, 874],
    [-829, 814],
    [-821, 800],
    [-808, 761],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Out from the middle of the road: the wall, the path and the fence. */
  wall: {out: 3.62, tall: 0.88, thick: 0.4, stone: 0x7c7973, coping: 0xa09e98},
  path: {from: 3.84, to: 6.35, color: 0x55565a},
  fence: {out: 7.7, tall: 1.2, every: 2.4, color: 0x2c5039},
  /** Loose stone from the back of the verge down into the water. */
  stones: {from: 8.8, to: 13, every: 0.34, color: 0x8d8c88},
  /** Where the fence steps out round a bench: metres along from the start of
   *  `road`, and how far out it goes. */
  look: {from: 108, to: 128, out: 13.6},
  /** The bird sanctuary's boards, metres along. */
  boards: [104, 246],
  /** A clump of reeds to so many square metres, how tall, and past how far it
   *  is not drawn. */
  reeds: {
    area: 3.2,
    tall: [0.8, 1.7] as const,
    blades: 9,
    seen: 420,
    colors: [0x8f7146, 0x7b5f3c, 0xa08655, 0x6f6a3c],
  },
  /** The birds: how many little companies of how many, across the wings,
   *  metres, and how near they let anybody. Everything else as GULLS. */
  birds: {
    /** They are only thought about while somebody is this near the middle. */
    within: 520,
    middle: [-940, 650] as const,
    egret: {groups: 3, each: 2, span: 0.95, shy: 16, speed: 9, beat: 2.1},
    heron: {groups: 2, each: 1, span: 1.75, shy: 22, speed: 9, beat: 1.5},
    godwit: {groups: 4, each: 9, span: 0.72, shy: 14, speed: 14, beat: 5},
  },
};

/** Blacks Distillery, on the river road west of town: see world/blacks.ts.
 *  Measured off the view from the air, in metres along the shed from the end
 *  away from town (`u`) and in from its river side (`d`). */
export const BLACKS = {
  /** The river end of the wall furthest from town, and the way in from it. */
  corner: [-1149.3, 628.5] as const,
  into: [0.642, -0.767] as const,
  /** The floor, over the tide: a step over the level the plot was made up to. */
  floor: 3.5,
  /** The walls stop at `wall`, and the roof goes on over an open end. */
  shed: {from: -2.6, wall: 53.5, to: 62.4, deep: 16.4, eave: 3.6, ridge: 5.9},
  /** The last of the river side that is glass, before the open end. */
  glass: 45.5,
  lounge: {from: -2, to: 24, out: 6.3, tall: 2.8, back: 3.2},
  bar: {from: 45.5, to: 53.8, out: 6.2, tall: 3},
  /** The edge of the terrace, which steps out half way along. */
  terrace: [
    [-3, -0.2],
    [-3, -6.9],
    [29, -6.9],
    [29, -8.7],
    [59.4, -8.7],
    [59.4, -6.2],
  ] as ReadonlyArray<readonly [number, number]>,
  /** The curved white walls either side of the way in. */
  signWall: [
    [49.5, -13.8],
    [53.6, -13.4],
    [58.2, -11.2],
    [59.4, -8.7],
  ] as ReadonlyArray<readonly [number, number]>,
  farWall: [
    [71.6, -3.5],
    [72, -9],
    [73.6, -13],
    [76.4, -15.6],
    [81, -17.2],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Rows of bays, by where each starts and ends along the shed, and how far
   *  in from the river side they begin and end. */
  bays: {
    rows: [
      [13.1, 17.9],
      [23.3, 28],
      [33.4, 38],
      [39.6, 44],
      [49.5, 55.1],
    ] as ReadonlyArray<readonly [number, number]>,
    from: 29.6,
    to: 49.7,
    wide: 2.5,
  },
  /** Zebra crossings: middle, and how long each way. The first of the two is
   *  the way people walk. */
  zebras: [
    {at: [67, -3.6], size: [7, 1.6], walk: "u"},
    {at: [56.6, 25.2], size: [1.6, 5.4], walk: "d"},
    {at: [12.1, 24.6], size: [1.6, 5.4], walk: "d"},
    {at: [30.7, 28.4], size: [5, 1.4], walk: "u"},
    {at: [46.8, 28.4], size: [5, 1.4], walk: "u"},
  ] as ReadonlyArray<{
    at: readonly [number, number];
    size: readonly [number, number];
    walk: "u" | "d";
  }>,
  /** Tanks behind it: where, how fat, how tall, and whether steel or black. */
  tanks: [
    [18.4, 18.1, 1.1, 3.8, 1],
    [20.9, 18.1, 1.1, 3.8, 1],
    [24.5, 18.1, 1.1, 3.8, 1],
    [27, 18.1, 1.1, 3.8, 1],
    [32.4, 18, 0.95, 6.4, 0],
    [35.4, 18.3, 1.5, 4.8, 1],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  lamps: [
    [64.4, 8],
    [28.4, 22.6],
    [28.4, 44],
    [47, 28.4],
  ] as ReadonlyArray<readonly [number, number]>,
  tables: [
    [27.5, -4.6],
    [30.5, -3],
    [33, -5.8],
    [36, -3.4],
    [39, -6],
    [42, -3.4],
  ] as ReadonlyArray<readonly [number, number]>,
  /** The footpath by the road, and the green fence at the back of it. */
  path: {from: -14, to: 62, wide: 2.4, fence: 1.15, fenced: 49.5},
  /** Where nothing grows: along the shed from and to, and in from the river
   *  side from and to. */
  site: [-15, 80, -19, 52] as const,
  /** The ribs of its walls, and of its roof, which are further apart. */
  rib: {every: 0.34, roof: 1, wide: 0.12, proud: 0.035},
  metal: 0x2a2c30,
  roof: 0x3a3e44,
  frame: 0x17181a,
  concrete: 0xc4c0b5,
  green: 0x1f4a38,
};

/** The stone walls wherever there is a drop behind a pavement: see
 *  world/dropWalls.ts. Metres. */
export const DROP_WALLS = {
  /** How far down it has to be, looked for so far out from the pavement. Less
   *  is a step anybody would take without looking. */
  least: 0.4,
  look: [0.25, 0.6, 1] as const,
  /** One spot to every so much of the street, and how many of them it goes on
   *  past each end of the drop; and no wall is of fewer than this. */
  step: 1.5,
  past: 2,
  fewest: 3,
  /** How far out from the middle of the road a pavement may end. */
  reach: 9,
  /** Its middle is this far behind the pavement, so that its face is flush. */
  behind: 0.2,
  thick: 0.4,
  /** Up from the pavement, as high as most of the real ones; and down from it,
   *  into the ground at the foot of most of them; or as far as the lowest of
   *  the ground this near it, and a bit, where it is along a cliff. */
  tall: 1,
  deep: 4.5,
  foot: 4,
  under: 0.5,
  /** The widest gap for a path that it is carried across, and how far below
   *  the pavement it is there. */
  gap: 7,
  sill: 0.03,
  /** Room left beside a lane or a path that goes through; how far it keeps
   *  from a house; and from a wall or hedge on the map, which stands on the
   *  ground below and so is no use to anyone up on the pavement. */
  clear: 0.5,
  offHouse: 0.4,
  offLine: 0.2,
  /** And from the walls listed below: near enough to join on to them. */
  offWall: 0.3,
  square: 8,
  color: 0x8b867a,
};

/** The walls along Compass Hill and Winter's Hill: see world/roadWalls.ts.
 *  Walked in Street View, October 2025, from the top of Winter's Hill south
 *  and right round the hill to the Mall. Metres. */
export const ROAD_WALLS = {
  /** A road has to pass this near both ends of a stretch to be its road. */
  reach: 14,
  step: 1.5,
  /** The foot of a wall is looked for between these distances from the middle
   *  of the road, and stands this clear of the tarmac or the pavement. */
  nearest: 1.4,
  furthest: 6.6,
  clear: 0.3,
  offHouse: 0.5,
  /** One that stands on the path is this far in from the back of it. */
  onPath: 0.55,
  /** On a wall lower than this the ivy keeps to the top, or it would cover
   *  the whole face of it. */
  low: 1.3,
  ivy: 0x3d5a2c,
  /** Either side of a door, and the board over it: how wide, and the colour. */
  jamb: 0.1,
  /** And how wide each of its boards is. */
  board: 0.14,
  frame: 0x8f8268,
  faces: {
    rubble: {color: 0x8b867a, layer: LAYER.stone, thick: 0.5, coping: null},
    slate: {color: 0x858076, layer: LAYER.stacked, thick: 0.5, coping: null},
    sand: {color: 0xa08d6e, layer: LAYER.stacked, thick: 0.45, coping: null},
    white: {
      color: 0xe6e5df,
      layer: LAYER.render,
      thick: 0.25,
      coping: 0xc9c7c0,
    },
    cement: {
      color: 0xb7b1a5,
      layer: LAYER.render,
      thick: 0.34,
      coping: 0x8d8a82,
    },
    pink: {
      color: 0xe6b3a2,
      layer: LAYER.render,
      thick: 0.28,
      coping: 0xe9dfc2,
    },
    capped: {
      color: 0x8b867a,
      layer: LAYER.stone,
      thick: 0.42,
      coping: 0x9a968b,
    },
    // No wall at all, only something clipped.
    hedge: {
      color: 0x4b6b35,
      layer: LAYER.foliage,
      thick: 0.95,
      coping: null,
    },
  } as Record<
    | "rubble"
    | "slate"
    | "sand"
    | "white"
    | "cement"
    | "pink"
    | "capped"
    | "hedge",
    {color: number; layer: number; thick: number; coping: number | null}
  >,
  list: [
    // ---- Barrack Hill, up from SuperValu ----
    // Walked in Street View, October 2025. Down the side of the shop an old wall
    // grown over with ivy, and near the top only the hedge on it to be seen. In
    // two at the bottom, where one road on the map ends and the next begins.
    {
      from: [54, -201.7],
      to: [68, -210.7],
      side: "left",
      back: 0.35,
      tall: 1.2,
      cover: 1,
      face: "rubble",
      leaf: 1.5,
    },
    {
      from: [68.6, -211.1],
      to: [119, -242.3],
      side: "left",
      back: 0.35,
      tall: 1.4,
      cover: 3,
      face: "rubble",
      leaf: 1.5,
    },
    {
      from: [119, -242.3],
      to: [150, -249.2],
      side: "left",
      back: 0.35,
      tall: 1.5,
      cover: 4,
      face: "rubble",
      leaf: 1.5,
    },
    {
      from: [150, -249.2],
      to: [205, -272.4],
      side: "left",
      face: "rubble",
      back: 0.35,
      tall: 0.7,
      cover: 2,
      leaf: 1.3,
      hedge: 1.4,
    },
    // The rock it was cut through, and a gap in that for the path up to the Four
    // Winds. Past it the bank is further back, with a strip of rough grass.
    {
      from: [50, -199.9],
      to: [68, -210.7],
      side: "right",
      face: "slate",
      tall: 2.8,
      cover: 4,
      leaf: 1.3,
      back: 0.3,
    },
    {
      from: [68.6, -211.1],
      to: [75, -215.7],
      side: "right",
      face: "slate",
      tall: 2.6,
      cover: 4,
      leaf: 1.3,
      back: 0.3,
    },
    {
      from: [84, -222.3],
      to: [104, -235],
      side: "right",
      tall: 2.2,
      cover: 3,
      back: 2.6,
      face: "rubble",
      leaf: 1.5,
    },
    {
      from: [104, -235],
      to: [148, -248.8],
      side: "right",
      tall: 2.7,
      cover: 5,
      back: 0.4,
      face: "rubble",
      leaf: 1.5,
    },
    {
      from: [148, -248.8],
      to: [188, -265.8],
      side: "right",
      tall: 1.5,
      cover: 3,
      back: 0.3,
      face: "rubble",
      leaf: 1.5,
    },
    // Where Trooper's Lane comes in above it: a low wall with a railing.
    {
      from: [189, -266.3],
      to: [203, -271.8],
      side: "right",
      face: "rubble",
      tall: 0.6,
      bars: 1,
    },
    // ---- Farm Lane, from Barrack Hill to the Bandon road ----
    // The mill: wire on concrete posts in front of the trees, and a low wall
    // with railings to each side of the gates.
    {
      from: [812, -596],
      to: [757, -629.5],
      side: "left",
      fence: "mesh",
      tall: 2.1,
      back: 0.3,
    },
    {
      from: [754, -630.5],
      to: [746, -635],
      side: "left",
      face: "cement",
      tall: 1.1,
      bars: 1.2,
    },
    {
      from: [724, -647],
      to: [696, -662.5],
      side: "left",
      face: "cement",
      tall: 1.1,
      bars: 1.2,
      near: true,
    },
    // The field: a rail, and a hedge grown through it.
    {
      from: [684, -672],
      to: [597, -709],
      side: "left",
      fence: "timber",
      tall: 1.15,
    },
    {
      from: [684, -672],
      to: [597, -709],
      side: "left",
      face: "hedge",
      tall: 1.7,
      back: 0.75,
    },
    {
      from: [584, -719],
      to: [556, -746.5],
      side: "left",
      fence: "timber",
      tall: 1.15,
      back: 0.5,
    },
    // The farm: a rough wall with a clipped hedge on it, to the gable.
    {
      from: [606, -706],
      to: [591.5, -712.5],
      side: "right",
      face: "rubble",
      tall: 0.9,
      hedge: 1.5,
    },
    {
      from: [588.5, -714.5],
      to: [573, -730],
      side: "right",
      face: "rubble",
      tall: 0.9,
      hedge: 1.5,
    },
    {
      from: [571, -732],
      to: [561, -742],
      side: "right",
      face: "rubble",
      tall: 0.9,
      near: true,
      cover: 2,
    },
    // Pillars of flat stones with railings between, round the corner too.
    {
      from: [553, -750],
      to: [506, -803],
      side: "left",
      fence: "piers",
      tall: 1.75,
    },
    {
      from: [488, -806],
      to: [466, -784],
      side: "left",
      fence: "piers",
      tall: 1.75,
      back: 0.6,
    },
    // The shop's car park: a rail, and then steel pales round the yard.
    {
      from: [486, -825],
      to: [477, -835.5],
      side: "left",
      fence: "pipe",
      tall: 1.05,
    },
    {
      from: [475, -838],
      to: [467.5, -846.5],
      side: "left",
      fence: "palisade",
      tall: 2.2,
      back: 0.6,
    },
    {
      from: [467, -847],
      to: [453.5, -860.5],
      side: "left",
      fence: "palisade",
      tall: 2.2,
      back: 0.6,
    },
    {
      from: [453, -861],
      to: [447.5, -869],
      side: "left",
      fence: "palisade",
      tall: 2.2,
      back: 0.6,
    },
    // Cluain Mara, and the gardens at the bend, over a strip of grass.
    {
      from: [436, -886],
      to: [404, -951],
      side: "left",
      face: "capped",
      tall: 1.85,
    },
    {
      from: [431, -874.5],
      to: [414, -867],
      side: "right",
      face: "capped",
      tall: 1.6,
      near: true,
    },
    {
      from: [402, -955],
      to: [391, -977],
      side: "left",
      face: "rubble",
      tall: 1.35,
      back: 1.1,
      ivy: 0.2,
    },
    {
      from: [390, -978],
      to: [262, -981],
      side: "left",
      face: "rubble",
      tall: 1.35,
      back: 1.1,
      ivy: 0.2,
    },
    {
      from: [250.5, -967],
      to: [263, -937],
      side: "left",
      face: "cement",
      tall: 1.5,
    },
    {
      from: [250.5, -967],
      to: [263, -937],
      side: "right",
      face: "cement",
      tall: 1.5,
    },
    {
      from: [236, -969],
      to: [190, -954.5],
      side: "left",
      face: "rubble",
      tall: 1.2,
      ivy: 0.5,
    },
    {
      from: [186, -953.5],
      to: [166, -952],
      side: "left",
      face: "slate",
      tall: 1.6,
    },
    // Across from those: clipped hedges, most of them on a wall.
    {from: [399, -961], to: [389, -978], side: "right", face: "hedge", tall: 3},
    {
      from: [342, -1003],
      to: [256, -976],
      side: "right",
      face: "rubble",
      tall: 0.9,
      hedge: 1.6,
    },
    {
      from: [238, -970],
      to: [166, -952],
      side: "right",
      face: "slate",
      tall: 0.9,
      hedge: 1.3,
    },
    // And down the lane to the business park.
    {
      from: [574, -703.5],
      to: [508, -663],
      side: "right",
      fence: "timber",
      tall: 1.15,
    },
    {
      from: [580, -707],
      to: [528, -675],
      side: "left",
      face: "rubble",
      tall: 0.9,
      cover: 2,
    },
    {
      from: [466, -619],
      to: [482, -594],
      side: "right",
      fence: "palisade",
      tall: 2.1,
    },
    // ---- Ardbrack road, down from the crossroads on the Belgooly road ----
    // Three bungalows with a low wall and a tall clipped hedge, and a guest
    // house with a wall of its own across from the graveyard.
    {
      from: [1363, -430],
      to: [1465, -383],
      side: "right",
      face: "rubble",
      tall: 0.8,
      hedge: 1.2,
    },
    {
      from: [1655, -285],
      to: [1695, -252],
      side: "left",
      face: "rubble",
      tall: 0.8,
    },
    // Round the corner, the old stone wall of the Georgian house, all ivy.
    {
      from: [1650, -120],
      to: [1590, -55],
      side: "right",
      face: "rubble",
      tall: 1.4,
      ivy: 0.7,
    },
    {
      from: [1583, -47],
      to: [1564, -15],
      side: "right",
      face: "rubble",
      tall: 1.1,
      hedge: 1,
    },
    {
      from: [1562, -11],
      to: [1552, 6],
      side: "right",
      face: "rubble",
      tall: 1,
      hedge: 1.3,
    },
    {
      from: [1560, -8],
      to: [1547, 13],
      side: "left",
      face: "white",
      tall: 1.2,
    },
    // Bungalows, each with a front wall that matches it.
    {
      from: [1549, 9],
      to: [1530, 33],
      side: "right",
      face: "white",
      tall: 1,
    },
    {
      from: [1529, 35],
      to: [1517, 54],
      side: "right",
      face: "cement",
      tall: 1.1,
    },
    {
      from: [1516, 56],
      to: [1505, 73],
      side: "right",
      face: "rubble",
      tall: 1.3,
    },
    {
      from: [1503, 77],
      to: [1496, 89],
      side: "right",
      face: "capped",
      tall: 0.7,
      rail: 0.6,
    },
    // Ringcurran churchyard, either side of its gate; and the bank across the
    // road from it, faced with stone.
    {
      from: [1464, 142],
      to: [1453.2, 159],
      side: "left",
      face: "slate",
      tall: 1.7,
      ivy: 0.12,
      cover: 1,
      leaf: 0.55,
    },
    {
      from: [1450.2, 164],
      to: [1438, 188],
      side: "left",
      face: "slate",
      tall: 1.7,
      ivy: 0.12,
      cover: 1,
      leaf: 0.55,
    },
    {
      from: [1461, 146],
      to: [1441, 182],
      side: "right",
      face: "slate",
      tall: 0.9,
      hedge: 0.35,
    },
    {
      from: [1439, 186],
      to: [1429, 208],
      side: "right",
      face: "rubble",
      tall: 1,
      hedge: 0.9,
    },
    // Down past Fort View to the school.
    {
      from: [1427, 213],
      to: [1414, 239],
      side: "right",
      face: "sand",
      tall: 1.2,
      hedge: 0.5,
    },
    {
      from: [1412, 243],
      to: [1401, 264],
      side: "right",
      face: "cement",
      tall: 0.6,
      hedge: 1,
    },
    // The national school: white, and holding up its yard. A gap for the gates
    // and one for the steps, and a hedge on the rest, on round the corner.
    {
      from: [1397.5, 271],
      to: [1394, 278.5],
      side: "right",
      face: "white",
      onPath: true,
      tall: 1.2,
      hedge: 1.3,
    },
    {
      from: [1391.6, 283.4],
      to: [1388, 291],
      side: "right",
      face: "white",
      onPath: true,
      tall: 1.5,
    },
    {
      from: [1384.3, 298.2],
      to: [1374.5, 315.5],
      side: "right",
      face: "white",
      onPath: true,
      tall: 1.1,
      hedge: 1,
    },
    {
      from: [1372, 319.5],
      to: [1362, 334],
      side: "right",
      face: "white",
      onPath: true,
      tall: 1.2,
      hedge: 1.1,
    },
    {
      from: [1357.5, 333],
      to: [1338, 310],
      side: "right",
      face: "white",
      onPath: true,
      tall: 1.5,
      hedge: 1.1,
    },
    {
      from: [1388, 291],
      to: [1374, 316],
      side: "left",
      face: "rubble",
      tall: 1.3,
    },
    {
      from: [1391, 265.5],
      to: [1357, 251.5],
      side: "left",
      face: "hedge",
      tall: 1.8,
    },
    // ---- Lower Catholic Walk, past the Friary ----
    // One holding up the field, rendered, with a round top to it.
    {
      from: [-274, -246],
      to: [-207.5, -251],
      side: "left",
      face: "cement",
      tall: 1.15,
    },
    // And a lower one of stone opposite, that goes round into Carmel Avenue.
    {
      from: [-243.5, -246.5],
      to: [-193, -254],
      side: "right",
      face: "rubble",
      tall: 0.85,
    },
    {
      from: [-181, -251],
      to: [-158, -212],
      side: "right",
      face: "rubble",
      tall: 0.85,
    },
    {
      from: [-290, -245],
      to: [-256, -246],
      side: "right",
      face: "rubble",
      tall: 1.3,
    },
    // ---- the Low Road, down from The Spaniard to the head of the creek ----
    // To the water: slate, right against the tarmac, ivy over the top of it.
    {
      from: [412, 50],
      to: [446.5, -62],
      side: "left",
      face: "slate",
      tall: 1.05,
      ivy: 0.45,
    },
    // To the hill: a low wall behind the footpath, then the garden with the
    // name of the place in it, then a bank of ivy as high as a house door.
    {
      from: [414, 47],
      to: [422, 25],
      side: "right",
      face: "rubble",
      tall: 1.1,
      ivy: 0.7,
    },
    {
      from: [431.5, -8],
      to: [448, -70],
      side: "right",
      face: "rubble",
      tall: 2.3,
      back: 0.8,
      cover: 3,
    },
    // The blue house's, with a gate in it.
    {
      from: [448.6, -73],
      to: [450.4, -80],
      side: "right",
      face: "white",
      tall: 1.7,
    },
    {
      from: [450.9, -83.6],
      to: [451.1, -88.5],
      side: "right",
      face: "white",
      tall: 1.7,
    },
    // ---- Saint John's Hill, up from Lower O'Connell Street ----
    // On the left a low wall with a strip of grass, and a bank of ivy over it
    // twice as high as a person.
    {
      from: [184, 460],
      to: [160, 448.8],
      side: "left",
      face: "rubble",
      tall: 0.9,
    },
    {
      from: [183, 459.5],
      to: [160, 448.8],
      side: "left",
      face: "rubble",
      tall: 3.2,
      back: 1.3,
      cover: 5,
    },
    // Then thin grey stones, with the ivy hanging down over the top.
    {
      from: [160, 448.8],
      to: [128.5, 432.2],
      side: "left",
      face: "slate",
      tall: 2.1,
      ivy: 0.85,
    },
    // On the right the raised bed where the two streets part, and higher up a
    // wall to look over, down on the roofs of the street below.
    {
      from: [181, 458.6],
      to: [167.5, 452.5],
      side: "right",
      face: "rubble",
      tall: 0.75,
    },
    {
      from: [147, 442],
      to: [123, 429.4],
      side: "right",
      face: "rubble",
      tall: 1.2,
      ivy: 0.35,
    },
    // ---- Chairman's Lane, holding up the gardens across from the cottages --
    {
      from: [-108, -133],
      to: [-86, -119.5],
      side: "left",
      face: "rubble",
      tall: 2.8,
      ivy: 0.6,
    },
    {
      from: [-86, -119.5],
      to: [-79, -115],
      side: "left",
      face: "rubble",
      tall: 0.6,
      hedge: 1.6,
    },
    // ---- Compass Hill, down the west side ----------------------------------
    {
      from: [-179, 438],
      to: [-247, 604],
      side: "left",
      face: "rubble",
      tall: 2.1,
      ivy: 0.35,
    },
    {
      from: [-247, 604],
      to: [-266, 645],
      side: "left",
      face: "rubble",
      tall: 1.8,
      ivy: 0.9,
    },
    {
      from: [-176, 429],
      to: [-187, 458],
      side: "right",
      face: "rubble",
      tall: 1.0,
      hedge: 1.1,
    },
    {
      from: [-192, 467],
      to: [-198, 482],
      side: "right",
      face: "rubble",
      tall: 1.25,
    },
    {
      from: [-201, 489],
      to: [-215, 526],
      side: "right",
      face: "rubble",
      tall: 1.25,
    },
    {
      from: [-219, 540],
      to: [-233, 572],
      side: "right",
      face: "rubble",
      tall: 0.9,
      hedge: 0.8,
    },
    // ---- round by the point -------------------------------------------------
    {
      from: [-350, 815],
      to: [-377, 831],
      side: "right",
      face: "sand",
      tall: 1.6,
    },
    {
      from: [-527, 962],
      to: [-538, 1010],
      side: "left",
      face: "rubble",
      tall: 2,
      ivy: 0.85,
    },
    {
      from: [-498, 1067],
      to: [-424, 1025],
      side: "right",
      face: "rubble",
      tall: 1.6,
      ivy: 0.5,
    },
    {
      from: [-396, 1015],
      to: [-368, 1007],
      side: "right",
      face: "rubble",
      tall: 1.4,
      ivy: 0.3,
    },
    {
      from: [-359, 1005],
      to: [-300, 1003],
      side: "right",
      face: "rubble",
      tall: 1.4,
      ivy: 0.3,
    },
    {
      from: [-262, 1010],
      to: [-150, 977],
      side: "right",
      face: "rubble",
      tall: 1.5,
      ivy: 0.8,
    },
    // ---- the river road: ivy down the rocks it is cut into ------------------
    {
      from: [-32, 1001],
      to: [-203, 1090],
      side: "right",
      face: "slate",
      tall: 2.4,
      back: 0.7,
      cover: 5,
    },
    // ---- the park by the bridge, from the river road ------------------------
    {
      from: [-212, 1093],
      to: [-321, 1173],
      side: "left",
      face: "rubble",
      tall: 0.7,
      ivy: 0.6,
    },
    {
      from: [-334, 1187],
      to: [-353, 1211],
      side: "left",
      face: "rubble",
      tall: 0.7,
      ivy: 0.6,
    },
    // ---- up the harbour side ------------------------------------------------
    {
      from: [-137, 971],
      to: [-72, 936],
      side: "left",
      face: "sand",
      tall: 0.9,
      hedge: 1.3,
    },
    {from: [-22, 906], to: [66, 862], side: "left", face: "slate", tall: 1.2},
    {from: [100, 826], to: [197, 723], side: "right", face: "slate", tall: 1.3},
    {
      from: [98, 828],
      to: [129, 797],
      side: "left",
      face: "sand",
      tall: 1.2,
      hedge: 0.9,
    },
    {from: [142, 782], to: [187, 736], side: "left", face: "sand", tall: 1.1},
    {
      from: [193, 728],
      to: [189, 612],
      side: "left",
      face: "rubble",
      tall: 2.1,
      ivy: 0.2,
    },
    {from: [213, 690], to: [205, 643], side: "right", face: "slate", tall: 1.1},
    {
      from: [189, 612],
      to: [172, 580],
      side: "left",
      face: "rubble",
      tall: 1.6,
      ivy: 0.4,
    },
    {from: [191, 615], to: [165, 566], side: "right", face: "white", tall: 0.9},
    {
      from: [158, 555],
      to: [140, 527],
      side: "right",
      face: "rubble",
      tall: 2.3,
      ivy: 0.8,
    },
    {
      from: [152, 545],
      to: [139, 525],
      side: "left",
      face: "white",
      tall: 0.5,
      rail: 0.85,
    },
    // Compass Hill House: white, with iron railings.
    {
      from: [92, 465],
      to: [77, 432],
      side: "left",
      face: "white",
      tall: 0.95,
      rail: 0.95,
    },
    {
      from: [101, 480],
      to: [94, 468],
      side: "left",
      face: "rubble",
      tall: 1.7,
      ivy: 0.7,
    },
    // Over the gardens of the houses below, with somebody's door in it.
    {
      from: [87, 455],
      to: [79, 437],
      side: "right",
      face: "rubble",
      tall: 1.8,
      ivy: 0.5,
      door: {at: [86.6, 442.8], wide: 0.85, tall: 1.85, color: 0x74452f},
    },
    {
      from: [74, 427],
      to: [62, 401],
      side: "left",
      face: "rubble",
      tall: 1.9,
      ivy: 0.3,
    },
    {
      from: [79, 437],
      to: [62, 401],
      side: "right",
      face: "rubble",
      tall: 1.1,
      ivy: 0.3,
    },
    // ---- Winter's Hill, down to the Mall --------------------------------------
    {
      from: [-160, 387],
      to: [-126, 367],
      side: "right",
      face: "rubble",
      tall: 2,
      ivy: 0.8,
    },
    {
      from: [-118, 363],
      to: [-101, 354],
      side: "right",
      face: "slate",
      tall: 3,
      ivy: 0.4,
    },
    {from: [-93, 351], to: [-85, 348], side: "right", face: "slate", tall: 2.3},
    {from: [-79, 346], to: [-51, 337], side: "right", face: "rubble", tall: 2},
    {
      from: [-44, 335],
      to: [-3, 319],
      side: "right",
      face: "slate",
      tall: 2.1,
      ivy: 0.6,
    },
    {
      from: [-97, 353],
      to: [-68, 343],
      side: "left",
      face: "rubble",
      tall: 1,
      back: 4.5,
    },
    // Then it comes out to the road, with a way in at Orchard Walk.
    {from: [-66, 342], to: [-48, 336], side: "left", face: "rubble", tall: 1.7},
    {from: [-37, 332], to: [-26, 329], side: "left", face: "rubble", tall: 1.7},
    {
      from: [-24, 328],
      to: [2, 317],
      side: "left",
      face: "rubble",
      tall: 1.7,
      ivy: 0.7,
    },
    // The lower lane, below the houses.
    {
      from: [-197, 417],
      to: [-222, 456],
      side: "left",
      face: "slate",
      tall: 1.1,
    },
    // ---- the Eastern Road, up from the fork to Featherbed Lane ----
    // Beside Perryville House: its garden wall, then a gate (world/easternRoad.ts),
    // then the high wall round the yard behind.
    {
      from: [132.6, 16.8],
      to: [137.4, 16],
      side: "left",
      face: "pink",
      tall: 1.5,
      hedge: 0.7,
      near: true,
    },
    {
      from: [141.2, 15.5],
      to: [144.2, 15.1],
      side: "left",
      face: "pink",
      tall: 1.8,
      near: true,
    },
    {
      from: [144.2, 15.1],
      to: [150.2, 14.2],
      side: "left",
      face: "cement",
      tall: 2.3,
      near: true,
    },
    // Up from the white gate post: stone, all but lost under ivy, and higher as
    // the bank behind it is. The gap is for the steps to Sleaveen Park.
    {
      from: [215.5, 3.2],
      to: [236, -2.4],
      side: "left",
      face: "rubble",
      tall: 1.3,
      cover: 2,
      leaf: 0.6,
      ivy: 0.8,
    },
    {
      from: [236, -2.4],
      to: [256.8, -9.5],
      side: "left",
      face: "rubble",
      tall: 1.8,
      cover: 3,
      leaf: 0.6,
      ivy: 0.8,
    },
    {
      from: [265.9, -13.4],
      to: [343, -70.4],
      side: "left",
      face: "rubble",
      tall: 2,
      cover: 3,
      leaf: 0.6,
      ivy: 0.8,
    },
    {
      from: [343, -70.4],
      to: [360.5, -86.3],
      side: "left",
      face: "rubble",
      tall: 2.5,
      cover: 3,
      leaf: 0.6,
      ivy: 0.8,
      onPath: true,
    },
    // Across the road, over the park: low, with a hedge, then with a stone cap
    // and flowers (world/easternRoad.ts).
    {
      from: [168.5, 11.7],
      to: [205, 5.4],
      side: "right",
      face: "rubble",
      tall: 0.75,
      hedge: 0.4,
      near: true,
    },
    {
      from: [205, 5.4],
      to: [227.5, 0.2],
      side: "right",
      face: "capped",
      tall: 0.8,
      near: true,
    },
    // Then as high as the eaves of the blue house that is down behind it.
    {
      from: [231.5, -0.9],
      to: [266, -13.4],
      side: "right",
      face: "rubble",
      tall: 1.9,
      hedge: 0.16,
      near: true,
    },
    // From its gate to the next: more ivy and trees than wall.
    {
      from: [285.2, -24.4],
      to: [318.5, -49.9],
      side: "right",
      face: "rubble",
      tall: 1.8,
      hedge: 0.7,
      cover: 4,
      leaf: 0.6,
      ivy: 0.8,
      near: true,
    },
    // Over the steps down to the Low Road, both sides of the top of them.
    {
      from: [366.2, -91.9],
      to: [369.6, -95.3],
      side: "right",
      face: "rubble",
      tall: 1.7,
      hedge: 0.9,
      cover: 4,
      leaf: 0.6,
      ivy: 0.8,
      near: true,
    },
    {
      from: [370.4, -96.1],
      to: [374, -99.4],
      side: "right",
      face: "rubble",
      tall: 1.7,
      hedge: 0.9,
      cover: 4,
      leaf: 0.6,
      ivy: 0.8,
      near: true,
    },
    {
      from: [374.6, -100.2],
      to: [380.2, -106.2],
      side: "left",
      face: "rubble",
      tall: 0.6,
      hedge: 1.7,
      cover: 1,
      leaf: 0.6,
    },
    // Then the brick steps up to Collins Terrace, in EASTERN_KERB, and ivy.
    {
      from: [385.2, -110.9],
      to: [403, -126.8],
      side: "left",
      face: "rubble",
      tall: 0.5,
      hedge: 1.9,
      cover: 2,
      leaf: 0.6,
    },
    // Under the terrace: concrete, holding the gardens up, with a hedge along
    // the top; the parking place; then more of it, a hedge, and more again.
    {
      from: [403, -126.8],
      to: [444, -159.9],
      side: "left",
      face: "cement",
      tall: 2.2,
      hedge: 0.45,
      cover: 1,
      leaf: 0.6,
      ivy: 0.3,
    },
    {
      from: [473.5, -179.4],
      to: [494, -191.9],
      side: "left",
      face: "cement",
      tall: 1.9,
      cover: 1,
      leaf: 0.6,
      ivy: 0.3,
    },
    {
      from: [494, -191.9],
      to: [513, -202.6],
      side: "left",
      face: "rubble",
      tall: 0.4,
      hedge: 1.3,
    },
    {
      from: [513, -202.6],
      to: [530.6, -210.8],
      side: "left",
      face: "cement",
      tall: 1.5,
      cover: 1,
      leaf: 0.6,
      ivy: 0.3,
    },
    // And the edge of the wood, all ivy.
    {
      from: [401, -124],
      to: [517, -205],
      side: "right",
      face: "rubble",
      tall: 0.6,
      hedge: 1.6,
      near: true,
    },
    {
      from: [380.5, -105.5],
      to: [401, -124],
      side: "right",
      face: "rubble",
      tall: 0.9,
      cover: 2,
      leaf: 0.6,
      ivy: 0.8,
    },
    // ---- Pier Road, from Actons to Denis Quay ----
    // The stone house, behind its high wall with a door in it. Actons' wall and
    // those of the gardens are in world/pierRoad.ts with their gates: they are in
    // bits too near to the drives to be found from here.
    {
      from: [216.4, 329.1],
      to: [225.7, 348.8],
      side: "right",
      tall: 2.3,
      face: "rubble",
      door: {at: [214.1, 338.4], wide: 0.95, tall: 2.05, color: 0x5a2b27},
    },
  ] as ReadonlyArray<RoadWall>,
};

/** The flat-roofed houses of Convent Garden: world/modernHouses.ts. Street
 *  View, October 2025, and the view from the air. Metres. */
export const MODERN_HOUSES = {
  /** A floor, and how far the walls go down under the lowest: the ground falls
   *  away to the harbour under the far end of the long ones. */
  floor: 3.1,
  sunk: 6,
  /** The edge round each flat roof, how high and how thick; and the copper round
   *  the top floor: how thick, and how far it comes out past the glass. */
  edge: 0.28,
  rim: 0.3,
  copper: 0.34,
  out: 0.95,
  /** Glass: how wide a sheet, the bars between, and a rail round a terrace. */
  sheet: 1.6,
  bar: 0.06,
  rail: 1.05,
  render: 0xc9cbc4,
  roof: 0xb3aa98,
  brown: 0x7a4a3a,
  glass: 0x39454f,
  frame: 0x2a2d31,
  door: 0x4a4038,
  /** Each: a corner, the ones next to it along the front and back from it, the
   *  top floors on it (from and to along, from and to back), and which side the
   *  glass looks out of. */
  houses: [
    ...[
      [-107, 315, -95, 311, -102, 328],
      [-94, 311, -82, 306.5, -90, 324],
      [-82, 306, -70, 302, -78, 319],
      [-69, 301, -57, 297, -65, 314],
    ].map(c => ({
      at: c,
      tops: [[0.04, 0.92, 0.04, 0.7]],
      looks: "back",
    })),
    {
      at: [-67.3, 226.5, -42.9, 217.6, -64.0, 235.5],
      tops: [
        [0, 0.36, 0, 1],
        [0.44, 0.85, 0, 1],
      ],
      looks: "end",
    },
    {
      at: [-62.6, 239.6, -38.1, 230.7, -59.3, 248.6],
      tops: [
        [0, 0.36, 0, 1],
        [0.44, 0.85, 0, 1],
      ],
      looks: "end",
    },
    {
      at: [-57.9, 252.6, -33.4, 243.8, -54.6, 261.6],
      tops: [
        [0, 0.36, 0, 1],
        [0.44, 0.85, 0, 1],
      ],
      looks: "end",
    },
    {
      at: [-53.1, 265.7, -28.7, 256.8, -49.9, 274.7],
      tops: [
        [0, 0.36, 0, 1],
        [0.44, 0.85, 0, 1],
      ],
      looks: "end",
    },
    {
      at: [-48.4, 278.7, -24.0, 269.9, -45.1, 287.8],
      tops: [
        [0, 0.36, 0, 1],
        [0.44, 0.85, 0, 1],
      ],
      looks: "end",
    },
    {
      at: [-43.7, 291.8, -19.3, 282.9, -40.4, 300.8],
      tops: [
        [0, 0.36, 0, 1],
        [0.44, 0.85, 0, 1],
      ],
      looks: "end",
    },
  ] as ReadonlyArray<ModernHouse>,
};

/** St Eltin's Cemetery, up Ardbrack road: world/saintEltins.ts. Measured off
 *  the view from the air and Street View, October 2025, and moved a metre or
 *  two to sit where the map has the road. */
export const SAINT_ELTINS = {
  /** Inside its hedges. Only its own trees grow here. */
  yard: [
    [1432.1, -303.2],
    [1476.7, -346.3],
    [1493.5, -368.9],
    [1538, -353.5],
    [1547.1, -350],
    [1596.9, -324.1],
    [1558, -270.5],
  ] as ReadonlyArray<readonly [number, number]>,
  /** From the middle of the road to well inside: no country hedge here. */
  front: [
    [1494, -373.1],
    [1547.1, -354],
    [1563.6, -348],
    [1570.9, -344.1],
    [1599, -329],
    [1594, -318],
    [1560, -334],
    [1540, -343],
    [1492, -360],
  ] as ReadonlyArray<readonly [number, number]>,

  /** Where cars pull in: the wall in two curves from the gate pillars out to
   *  the road, and the edge of the road between the ends of them. */
  apron: {
    west: [
      [1541.5, -345.1],
      [1540.5, -346.4],
      [1539.7, -348],
      [1539.2, -349.8],
      [1539.05, -351.2],
    ] as ReadonlyArray<readonly [number, number]>,
    east: [
      [1545.9, -343.7],
      [1547.7, -343.6],
      [1549.6, -344.1],
      [1551.2, -345.1],
      [1552.2, -346.3],
    ] as ReadonlyArray<readonly [number, number]>,
    road: [
      [1538.6, -353.9],
      [1553.8, -348.4],
    ] as ReadonlyArray<readonly [number, number]>,
    tarmac: 0x67646a,
  },
  /** The way in on foot, from the small gate round to the graves. */
  footway: {
    line: [
      [1540, -352.7],
      [1537.7, -351.4],
      [1535.7, -348],
      [1534.6, -344.5],
    ] as ReadonlyArray<readonly [number, number]>,
    wide: 1.15,
  },
  /** A last bit of wall between the small gate and the bank. */
  stub: [
    [1538.4, -353.6],
    [1536.6, -353.4],
  ] as ReadonlyArray<readonly [number, number]>,
  wall: {tall: 1.12, thick: 0.42, stone: 0x6d6a60, cap: 0x8b887b},
  /** The jagged stones stood on edge along the top of it. */
  capping: {every: 0.23, tall: [0.1, 0.27] as const, wide: 0.13},

  /** The big pillars, of dressed stone and narrower at the top. */
  pillars: {
    at: [
      [1541.75, -344.95],
      [1545.65, -343.7],
    ] as ReadonlyArray<readonly [number, number]>,
    base: 0.86,
    top: 0.7,
    tall: 2,
    courses: 7,
    stone: 0x5d6165,
  },
  gate: {tall: 1.32, short: 0.66, every: 0.125, bar: 0.022, steel: 0xaeb2b2},
  /** The rough stone ones: either side of the gate for people on foot, and at
   *  the other end of the wall with the name on it. */
  posts: {
    at: [
      [1539.05, -351.55],
      [1538.65, -353.55],
      [1552.55, -346.65],
    ] as ReadonlyArray<readonly [number, number]>,
    wide: 0.78,
    tall: 1.85,
    stone: 0x8a8071,
    cap: 0x77746b,
  },
  name: "St Eltins Cemetery",

  /** Banks of long grass between it and the road: up to the hedge one way, and
   *  round to the trees the other. */
  banks: [
    [
      [1536.5, -353.1],
      [1524, -357.3],
      [1510, -362],
      [1495.6, -367.2],
    ],
    [
      [1553.4, -347],
      [1561.3, -343.7],
      [1568.5, -339.9],
      [1580, -333.7],
      [1595.2, -325.3],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  bank: {tall: 0.85, wide: 2.9, flat: 0.45, grass: 0x64763a, straw: 0x8b8a50},

  /** The avenue, and the paths across it: from, to, metres wide. */
  avenue: {
    from: [1543.6, -344.6],
    to: [1524.6, -288.4],
    wide: 4.6,
    kerb: {tall: 0.13, wide: 0.14, color: 0xb9b3a3},
  },
  paths: [
    [1481.6, -332.3, 1529.6, -313.6, 2.6],
    [1533.8, -312, 1568.9, -298.3, 2.4],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  tarmac: 0x827d80,
  /** The newer one along the bottom and where it opens out, of concrete. */
  walk: {
    from: [1442.6, -306.4],
    to: [1517.6, -286.9],
    wide: 1.7,
    fan: [
      [1516.4, -288],
      [1520.6, -290.9],
      [1525.6, -289],
      [1530, -283.6],
      [1517, -286],
    ] as ReadonlyArray<readonly [number, number]>,
    concrete: 0xc9bfa9,
  },
  /** Chippings along beyond that, in front of the last row of all. */
  chippings: [1529.6, -284, 1556.4, -275.9, 1.9] as const,

  /** The great wooden cross on a heap of stones, at the end of the avenue. */
  cross: {
    at: [1521.6, -288.2] as const,
    tall: 4.9,
    arms: 2.1,
    thick: 0.24,
    mound: {wide: 1.9, tall: 0.95},
    timber: 0x6b4a30,
    stone: 0x8d8574,
  },

  graves: {
    /** The ground they are all in. No long grass grows here. */
    within: [
      [1436.5, -304.4],
      [1478.6, -344.4],
      [1495.2, -365.2],
      [1537, -350.3],
      [1541, -343.5],
      [1547.5, -341.9],
      [1554, -345],
      [1593, -324],
      [1557.2, -273.4],
    ] as ReadonlyArray<readonly [number, number]>,
    /** The way they lie, head to foot: the stones look down it. */
    down: [0.9397, 0.342] as const,
    /** Where the avenue is crossed. The rows are counted from here. */
    middle: [1532, -312.9] as const,
    /** From one row of stones to the next, how long a grave is, and what is
     *  left between two that are side by side. */
    rows: 2.9,
    long: 2.35,
    apart: [0.08, 0.34] as const,
    /** For one, for two side by side, and now and then for three. */
    widths: [
      [1.12, 0.46],
      [2.3, 0.45],
      [3.3, 0.09],
    ] as ReadonlyArray<readonly [number, number]>,
    /** How near they come to the edge of that, and to the side of a path. */
    edge: 0.5,
    path: 0.3,
    /** How many of the places have somebody in them. */
    taken: 0.94,
    kerb: {thick: 0.12, tall: [0.12, 0.24] as const},
    /** What the kerbs are cut from. */
    kerbs: [0x9b9a95, 0x86867f, 0xb4b1a8, 0x6d6f70, 0xd0cec6],
    /** What is inside them, and how much of each: chippings, grey, white,
     *  pink and green, then a slab, and then only grass. */
    beds: [
      [0x8f8f8d, 0.44, "gravel"],
      [0xe6e3da, 0.13, "gravel"],
      [0xb59c8c, 0.08, "gravel"],
      [0x55796b, 0.02, "gravel"],
      [0xa3a19a, 0.11, "concrete"],
      [0x7a9650, 0.22, "grass"],
    ] as ReadonlyArray<
      readonly [number, number, "gravel" | "concrete" | "grass"]
    >,
    /** Old ones are limestone and marble with lichen on them. New ones are
     *  mostly polished black or grey, with gold letters or white. */
    old: [0xd9d6cb, 0xc9c6ba, 0xe6e3da, 0x8f918c, 0x77797a, 0xa5a296],
    fresh: [0x1f2226, 0x25282c, 0x4a4f54, 0x33373b, 0xd9d7d0, 0x8a8e90],
    /** They have been digging toward the bottom west corner: past this far
     *  that way, in rows from the middle, new ones begin to be more common. */
    newer: [2, 13] as const,
    /** How many of the old ones are tall crosses, and how tall. */
    crosses: 0.27,
    crossTall: [1.7, 3] as const,
    flowers: 0.3,
    pots: [0xa4532f, 0x2d4f9c, 0x3a3d40, 0xe0ddd4],
  },

  /** One grave that is as it really is: world/marbleGrave.ts. The sizes are off
   *  a photograph, with the height of somebody's knee to go by. It has the plot
   *  for one that is nearest to `near`. */
  marble: {
    /** On the left as you walk in, three rows from the avenue and about half
     *  way down it. */
    near: [1546.9, -318.6] as const,
    name: "HARE",
    /** Down the grave from the head of it, and across. */
    roses: [1.02, 0.14] as const,
    /** And a lot more of them, so that it is easy to find: down the grave and
     *  across again, how high they are stood up, how many times as big as a
     *  usual bowl, and what color. Those behind the stone are for whoever comes
     *  by the avenue, who sees the back of it, and are up on stands to show over
     *  the graves between. The rest are all lower than the words. */
    flowers: [
      [1.46, -0.27, 0, 1, [0xffd21f, 0xffe98a, 0xffb400]],
      [1.5, 0.27, 0, 1, [0xff5fa8, 0xffb3d6, 0xf03a8c]],
      [1.95, -0.27, 0, 1, [0xff5fa8, 0xffffff, 0xf03a8c]],
      [1.97, 0.27, 0, 1, [0xffd21f, 0xff8a1f, 0xffe98a]],
      [-0.27, -0.5, 0.75, 1.6, [0xff5fa8, 0xff9ccb, 0xf03a8c]],
      [-0.27, 0, 1.1, 1.6, [0xffd21f, 0xffe04a, 0xffb400]],
      [-0.27, 0.5, 0.75, 1.6, [0xe0263a, 0xff3d52, 0xff5fa8]],
      [-0.27, -0.25, 0.1, 1.3, [0xffd21f, 0xffffff, 0xffb400]],
      [-0.27, 0.25, 0.1, 1.3, [0xff5fa8, 0xffffff, 0xf03a8c]],
    ] as ReadonlyArray<
      readonly [number, number, number, number, ReadonlyArray<number>]
    >,
    colors: {
      kerb: 0x74777a,
      /** Light green, and the family can tell it by them from a way off. */
      pebbles: 0xa6dba0,
      bowl: 0x1d2f7a,
      petals: [0xb3202c, 0xf1e6da, 0xc8323d],
      leaf: 0x2f5a2b,
    },
    /** Across the two columns, and front to back. */
    wide: 0.94,
    deep: 0.16,
    /** What it stands on: dark limestone, and marble on that. `out` is how far
     *  in front of the columns each comes. */
    base: {wide: 1.2, tall: 0.44, out: 0.17},
    plinth: {wide: 1.1, tall: 0.155, out: 0.12},
    /** How far in front of the columns the black stone is. */
    panel: 0.046,
    column: {wide: 0.135, tall: 1.2, flutes: 4, deep: 0.009},
    gable: {rise: 0.4, rim: 0.052},
    cross: {foot: 0.22, tall: 0.62, arms: 0.4, thick: 0.1},
  },

  /** Its trees: x, z, size, shape and tint, as in FARM_LANE.trees. */
  trees: [
    // Down the hedge on the west side: a round dark one, and a pine that the
    // wind has had its way with.
    [1474.4, -341.6, 1.05, 0, 0x2f4a2c],
    [1466.6, -334.4, 1.1, 3, 0x33492f],
    [1443.7, -299, 0.6, 1, 0],
    // By the road, east of the gate: one gone copper, one gold, a dark one,
    // and a wide grey ash.
    [1557.2, -342.3, 0.85, 1, 0x5e5a2c],
    [1562.4, -339.4, 0.8, 0, 0x9c7f34],
    [1569, -336.4, 0.85, 3, 0],
    [1577, -331.8, 0.95, 2, 0],
    // Down the east side.
    [1590, -319.6, 0.75, 3, 0],
    [1584.4, -311, 0.65, 1, 0],
    [1575, -297.2, 1.05, 3, 0],
    [1572.6, -290.4, 0.6, 0, 0x9aa03c],
    [1563.6, -279.6, 0.6, 1, 0],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  /** The row of cypresses along the bottom, cut to bare trunks as high as
   *  somebody can reach and all grown together over that. */
  cypresses: {
    from: [1438, -300.4],
    to: [1555.4, -270.4],
    every: 2.1,
    trunk: 2.9,
    girth: 0.13,
    crown: 0.68,
    leaves: 0x2f4527,
    bark: 0x5a4c40,
  },
} as const;

/** The 9/11 Garden of Remembrance at Ringfinnan, over the river from the town:
 *  world/remembrance.ts. A tree was planted for each of the 343 firefighters who
 *  died in New York, by a Kinsale nurse who had worked there. From people's
 *  photographs, Street View, and from the air. */
export const REMEMBRANCE = {
  /** The field it is in, as it is on the map. */
  yard: [
    [-1784.4, 1852.6],
    [-1785.4, 1781.4],
    [-1711.3, 1781.5],
    [-1711.6, 1846.8],
    [-1749.8, 1847.6],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Its side of the road, where there is a bank of long grass and no hedge. */
  front: [
    [-1786, 1836],
    [-1786, 1859.2],
    [-1777.8, 1857.3],
    [-1754.9, 1852.6],
    [-1733.8, 1850.8],
    [-1712, 1850.2],
    [-1712, 1836],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Either side of the gate, and along to the neighbours'. */
  banks: [
    [
      [-1786, 1855.6],
      [-1782.6, 1854.7],
    ],
    [
      [-1774.6, 1853.2],
      [-1765, 1851.2],
      [-1754.9, 1849],
      [-1744, 1847.9],
      [-1733.8, 1847.2],
      [-1713, 1846.6],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  bank: {tall: 0.75, wide: 2.4, flat: 0.4, grass: 0x6a7c3f, straw: 0x7f8849},

  /** Two red picket gates that stand open: the one on the left, going in, has
   *  the big sign on it, and the other has badges from all over the world. */
  gate: {
    at: [-1778.5, 1851.9] as const,
    /** To the right, going in. */
    along: [0.979, -0.203] as const,
    wide: 3.5,
    tall: 1.72,
    post: {wide: 0.24, tall: 2.05},
    pickets: 10,
    picket: 0.118,
    /** How far open each is, radians. */
    open: [0.5, 1.15] as const,
    red: 0xb52a2f,
    sign: {wide: 1.46, tall: 1.24, up: 0.98},
    /** Rows of badges, and what colours the edge and the middle of one may be. */
    badges: {rows: 12, size: 0.062},
    edges: [0x1c2433, 0x8c1f26, 0xb9923c, 0x24508c, 0xd8d5cc, 0x2c2c2e],
    middles: [0xc23034, 0xd9b04a, 0x2f5fa8, 0xe8e5dc, 0x2f7a46, 0x55585c],
  },
  /** Stakes and wire along the front, from the gate posts to the neighbours':
   *  how tall, metres from one to the next, and how high each wire is. */
  fence: {
    lines: [
      [
        [-1780.3, 1852.3],
        [-1783, 1853.2],
        [-1786, 1854.2],
      ],
      [
        [-1776.7, 1851.5],
        [-1773.4, 1851.3],
        [-1765, 1849.7],
        [-1754.9, 1847.5],
        [-1744, 1846.4],
        [-1733.8, 1845.7],
        [-1712, 1845.1],
      ],
    ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
    tall: 1.3,
    every: 2.7,
    stake: 0.055,
    wires: [0.4, 0.75, 1.08],
    wire: 0.007,
    colors: {stake: 0x76695a, wire: 0x8c9294},
  },
  /** Gravel from the road in to the gate. */
  drive: {
    from: [-1778, 1854.6] as const,
    to: [-1778.4, 1850.9] as const,
    wide: 3.4,
    tint: 0xa09684,
  },
  /** The white sign on a pole by the road. */
  sign: {at: [-1774, 1852.9] as const, wide: 1.15, tall: 0.78, up: 2.35},
  /** Everybody's picture, in a red frame on two white posts. */
  board: {at: [-1781.4, 1845.6] as const, out: [0.42, 0.907] as const},

  /** Its trees, in rows as they were planted: how far along each row is, from
   *  and to, metres between two, then the kind, how big, and the colour or 0. */
  rows: [
    // The wood on the west side, with a way up through it from the gate.
    [-1781.6, 1784.5, 1838, 2.65, 0, 0.5, 0],
    [-1775.2, 1784, 1845, 2.82, 1, 0.62, 0],
    [-1771.6, 1784, 1845, 2.91, 0, 0.6, 0x5f7f35],
    [-1768, 1784, 1844, 2.82, 2, 0.6, 0],
    [-1764.4, 1784, 1844, 2.91, 1, 0.58, 0],
    [-1761, 1784, 1843, 2.74, 3, 0.5, 0x4a6a30],
    // Some young ones by themselves.
    [-1758.2, 1791, 1812, 2.65, 1, 0.34, 0],
    // The maples in the middle, planted close.
    [-1754.4, 1804, 1838, 2.91, 0, 0.56, 0x6c8d3c],
    [-1750.9, 1805, 1838, 2.91, 1, 0.58, 0x668a3a],
    [-1747.4, 1806, 1838, 2.91, 0, 0.6, 0x6c8d3c],
    [-1743.9, 1806, 1838, 2.91, 1, 0.56, 0],
    [-1740.4, 1809, 1838, 2.91, 0, 0.5, 0x668a3a],
    // The open part, where they are small yet and held up between two posts.
    [-1736.8, 1807, 1842, 2.99, 1, 0.22, 0],
    [-1733.3, 1784, 1842, 2.99, 2, 0.21, 0],
    [-1729.8, 1784, 1842, 2.99, 1, 0.19, 0x7f9a45],
    [-1726.3, 1785, 1842, 2.99, 3, 0.16, 0x56783a],
    [-1722.8, 1784, 1842, 2.99, 2, 0.22, 0],
    [-1719.2, 1785, 1842, 2.99, 1, 0.21, 0],
    // And down the east side, bigger again.
    [-1715.6, 1785, 1844, 3.08, 0, 0.42, 0],
    [-1712.6, 1785, 1844, 3.25, 3, 0.5, 0],
  ] as ReadonlyArray<
    readonly [number, number, number, number, number, number, number]
  >,
  /** One for each of them. Any left over from the rows are not planted. */
  people: 343,
  /** A tree smaller than this has two posts and a rail to hold it. */
  held: 0.35,
  /** The share of them with a name on a short stake, and not a cross. */
  staked: 0.32,
  /** Those that are for nobody: a big dark cypress inside the gate and more of
   *  them by it, the pines at the top, and the neighbours' hedges. */
  others: [
    [-1784.6, 1843.5, 0.85, 3, 0x2d4630],
    [-1772.6, 1848.2, 0.6, 3, 0x4b5f2c],
    [-1769.4, 1847.6, 0.55, 3, 0x4b5f2c],
    [-1757.5, 1785.2, 0.8, 3, 0x3b5736],
    [-1759.8, 1788.4, 0.72, 3, 0x3b5736],
    [-1707.8, 1789, 0.7, 0, 0],
    [-1706.6, 1797, 0.8, 1, 0],
    [-1708.4, 1805, 0.75, 2, 0],
    [-1706.2, 1813, 0.8, 0, 0],
    [-1707.6, 1822, 0.85, 1, 0],
    [-1706, 1830, 0.75, 0, 0],
    [-1708, 1838, 0.8, 2, 0],
    [-1736.4, 1797.6, 0.34, 1, 0x71743a],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  hedges: [
    [-1786.8, 1784, -1786.2, 1851, 34, 0.75],
    [-1709.4, 1784, -1709.8, 1845, 30, 0.7],
  ] as ReadonlyArray<readonly [number, number, number, number, number, number]>,

  /** A white cross and a flag by each tree. */
  cross: {
    tall: 1.12,
    thick: 0.075,
    arms: 0.34,
    white: 0xeeeeea,
    /** How far from its tree, and how far the flag hangs over. */
    aside: 0.75,
    flag: [0.46, 0.27] as const,
    stick: 0.62,
  },

  /** The square of gravel with the memorials round it: its corners, from the
   *  north west one round, and the old sleepers along the edges. */
  square: [
    [-1750.2, 1785.2],
    [-1737.4, 1785.7],
    [-1737.7, 1803.2],
    [-1750, 1802.4],
  ] as ReadonlyArray<readonly [number, number]>,
  edging: {wide: 0.16, tall: 0.12, color: 0x4d4035},
  gravel: 0x9aa0a4,
  /** The badge of the New York firefighters, on a rock: how big, the hole in
   *  it, and how thick. */
  badge: {
    at: [-1744.9, 1787.9] as const,
    rock: {wide: 0.62, deep: 0.5, tall: 1.5, color: 0x8b8f92},
    up: 1.98,
    size: 0.44,
    hole: 0.235,
    thick: 0.03,
    steel: 0x1b1f25,
  },
  /** Two towers cut from one stone, and the way they look. */
  towers: {at: [-1749.5, 1793.4] as const, out: [1, 0] as const},
  /** The rock with a piece of the real steel in it. */
  steel: {at: [-1738.4, 1793.2] as const, out: [-0.96, 0.28] as const},
  /** The stone about the garden, by the bed of purple flowers. */
  lectern: {
    at: [-1738.6, 1797.7] as const,
    out: [-1, 0] as const,
    /** Half its width and height, how high the middle of it is, and how far it
     *  leans back, radians. */
    half: [0.45, 0.46] as const,
    up: 0.86,
    back: 1,
  },
  bed: [-1737.9, 1796.9, -1735.4, 1800.6] as const,
  /** Seats of pale granite, and then the wooden ones: where, and which way
   *  whoever is on it looks. */
  seats: [
    [-1738.5, 1789.7, -1, 0.12],
    [-1738.6, 1795.3, -1, 0],
    [-1738.7, 1801.8, -1, -0.05],
    [-1749.4, 1790.7, 1, 0],
    [-1749.4, 1796.3, 1, 0],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  benches: [
    [-1742, 1786.2, 0, 1],
    [-1739.4, 1786.5, -0.35, 0.94],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** Beds of flowers along the edges, behind the seats: from and to. */
  borders: [
    [-1737.1, 1787.4, -1737.2, 1796.4],
    [-1750.7, 1787.6, -1750.6, 1800.6],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** The fence along the top, woven of sticks. */
  wicker: {
    from: [-1784.6, 1782.2] as const,
    to: [-1712, 1782.3] as const,
    tall: 1.2,
    post: 0.6,
    rows: 10,
    colors: [0x6d5743, 0x7c6650, 0x5b4838, 0x87725c],
  },
  colors: {
    granite: 0xc4c6c6,
    slate: 0x34383d,
    mulch: 0x5a4030,
    silver: 0xb4c0ba,
    purple: 0x6b4fc0,
    bloom: [0xc22a3a, 0xe48aa8, 0xf0ead8],
    timber: 0x6e5b45,
    wood: 0x5a3b2a,
    sandstone: 0x9c8a6c,
    rust: 0x3b2a24,
    leaf: 0x46662f,
  },
} as const;

/** The church on Ardbrack road: world/ringcurran.ts. The plan is the map's own
 *  outline; the heights are off Street View, against how far off it was. */
export const RINGCURRAN = {
  /** The middle of the tower's west wall, and the way the church points. */
  middle: [1454.3, 173.35] as const,
  east: [0.896, -0.443] as const,
  floor: 58.7,
  /** How far its walls go down, as the ground falls away under it. */
  deep: 1.8,
  tower: {
    half: 1.84,
    step: 0.12,
    string: 9.4,
    top: 13,
    bell: {half: 0.34, sill: 10, tall: 1.9, slats: 8},
    teeth: {wide: 0.78, gap: 0.5, tall: 0.62, thick: 0.34, corner: 0.22},
    door: {half: 0.62, tall: 2.6},
  },
  nave: {
    u: [-4.1, 4.5] as const,
    end: 23.65,
    eave: 3.8,
    ridge: 8.1,
    lancet: {sill: 1, wide: 0.9, tall: 2.5},
    north: [6.4, 10] as ReadonlyArray<number>,
    south: [6.6, 10.4, 14.2, 18, 21.4] as ReadonlyArray<number>,
    east: {half: 1.1, sill: 1.6, tall: 4},
  },
  wing: {
    out: -7.3,
    d: [12.6, 20.9] as const,
    eave: 3.7,
    ridge: 8.05,
    window: {half: 1.1, sill: 1.1, tall: 4.4},
  },
  gateway: {
    at: [1455.3, 163.4] as const,
    into: [0.86, 0.51] as const,
    wide: 3.2,
    thick: 0.6,
    half: 0.75,
    /** Of the arch; and the wall over it, in the middle and at the sides. */
    tall: 2.5,
    spring: 1.2,
    apex: 4.3,
    shoulder: 2.5,
    buttress: 0.9,
  },
  graves: {
    /** Where they are: inside the line of trees, and either side of the path. */
    plots: [
      [
        [1463, 150],
        [1476, 151.5],
        [1500, 164],
        [1520, 180],
        [1507, 182],
        [1480, 172],
        [1480, 164],
        [1474, 155],
      ],
      [
        [1476, 174.5],
        [1500, 186.5],
        [1498, 193],
        [1474, 181],
      ],
    ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
    /** The rows are laid out over this much, in the church's own metres. */
    over: {u: [-20, 26], d: [8, 76]},
    apart: 2.3,
    rows: 4.2,
    taken: 0.7,
    kerbed: 0.4,
    colors: [0x8f8f88, 0xa5a39a, 0x77776f, 0xc6c5be, 0x4b4d50],
  },
  render: 0x978f7b,
  rubble: 0xa39a86,
  dressed: 0xb9b3a2,
  slate: 0x67605c,
  wingSlate: 0x504c4a,
  lead: 0x596360,
  slats: 0x6a675e,
  door: 0x6d2f26,
  dark: 0x2a2624,
  iron: 0x1d2022,
} as const;

/** SuperValu on New Road, its car park, and the fire station after that:
 *  world/newRoad.ts. From Street View, October 2025, and from the air. All of
 *  it lies along the road, so places are given as [u, v]: metres up the road
 *  from the near end of the car park, and metres off the middle of it to the
 *  right. */
export const NEW_ROAD = {
  origin: [88.4, -304.9] as const,
  along: [0.6374, -0.7705] as const,
  /** Where the middle of the road is, by [u, v]: it bends away at the end. */
  middle: [
    [-86, -7],
    [0, 0],
    [124, 0],
    [164, 2],
    [184, 1],
    [213, -3],
    [229, -9],
  ] as ReadonlyArray<readonly [number, number]>,
  /** The survey has a hollow here, five metres under the road. In truth the
   *  car park was made level with it: so the ground between `from` and `to`
   *  off the road is brought up to `under` below it, and the bank goes up
   *  from there to the field, reaching it `field` metres off the road. It is
   *  all eased in over the first and last stretches of `ends`. */
  level: {
    from: 3.5,
    to: 35,
    under: 0.02,
    ends: [-24, -14, 206, 232] as const,
    field: [70, 95] as const,
    /** How quickly the bank goes up at its foot; less is quicker. */
    steep: 0.6,
  },
  colors: {
    stone: 0x74726a,
    cap: 0x6f6d64,
    white: 0xeeeeea,
    grey: 0x666b70,
    panel: 0x6e7377,
    dark: 0x33383d,
    glass: 0x2b343b,
    red: 0xc4202b,
    fireRed: 0xe0301f,
    supervalu: 0xb9202e,
    steel: 0x9aa0a4,
    slate: 0x575a5f,
    timber: 0x5b4334,
    hallStone: 0x62625f,
    paint: 0xe4e4de,
    yellow: 0xd9b23c,
    blue: 0x2f6fb4,
    kerb: 0x9d9a92,
    pale: 0xc9d3dc,
  },
  /** Flat stones with a row of rough ones stood on end along the top. */
  wall: {
    tall: 1.02,
    thick: 0.42,
    cap: 0.22,
    capEvery: 0.19,
    /** Where each goes. A post of the same stone ends those that say so. */
    runs: [
      [
        [-1.5, 5.95],
        [10, 5.95],
        [24, 5.95],
        [37.2, 5.95],
        [38.3, 6.5],
        [38.6, 8.6],
      ],
      [
        [45.2, 10],
        [45.7, 6.5],
        [46.4, 5.95],
        [60, 5.95],
        [75, 5.95],
        [91, 5.95],
        [94.2, 6.8],
        [96.2, 8.6],
        [97.2, 10.4],
      ],
      [
        [95.6, 10.2],
        [95.6, 33.2],
      ],
      [
        [106.8, 11.4],
        [107.4, 8.4],
        [109, 6],
        [111.5, 5.95],
      ],
      [
        [150.5, 6.2],
        [157, 7.3],
      ],
      [
        [169.5, 8.2],
        [185, 6.8],
        [199, 4.7],
        [212, 2.6],
      ],
    ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  },
  /** The low mossy edge of the bank past the fire station, and its bushes. */
  bank: {
    line: [
      [111.8, 6],
      [130, 6],
      [150, 6.2],
    ] as ReadonlyArray<readonly [number, number]>,
    tall: 0.4,
  },
  /** Rows of bays: along from and to, and out from and to. */
  bays: [
    [0, 37.4, 6.4, 11.2],
    [48, 91, 6.4, 11.2],
    [7.5, 37.6, 16, 20.8],
    [48, 90.8, 16, 20.8],
    [10, 40, 27.6, 32.2],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  bay: 2.5,
  /** Where the ways through are, and how the arrows on them point. */
  arrows: [
    [20, 13.6, 1],
    [58, 13.6, 1],
    [78, 13.6, 1],
    [30, 24, -1],
    [70, 24, -1],
  ] as ReadonlyArray<readonly [number, number, number]>,
  shop: {
    /** The wall along the road, by its two ends as you face it. */
    left: [-9.9, 3.9],
    right: [-82.4, -1],
    /** How high its floor is over the car park, and how far down its walls
     *  go: the road falls away along it, and the lane at the back is a good
     *  ten metres under it. */
    floor: 0.14,
    deep: 15,
    /** The red part is this much in front of the rest. */
    proud: 0.18,
    /** How far along that wall each part of it ends: the white corner, plain
     *  grey, grey panels, and red to the end. And how high they are. */
    ends: {white: 14.6, grey: 40, panels: 47},
    tall: {white: 9.1, grey: 7.5, panels: 7.3, red: 7.05, side: 6.9},
    /** How far back the white goes, and how far out from it and back the grey
     *  block beside it does; and the back of it all. */
    white: 17,
    side: [-4.4, 30],
    back: [30, 36],
    /** The trough of shrubs along the road: a share of the wall from and to,
     *  the step between two of them, how far out it is and how high. */
    trough: {
      from: 0.015,
      to: 0.33,
      every: 0.019,
      out: 0.32,
      tall: 0.42,
      size: 0.22,
    },
    canopy: {from: 5.8, to: 20, out: 3, low: 2.85, high: 3.95},
    /** The end and the back: how high the block wall under it all comes, the
     *  window strips' foot and top, how far apart the seams of the panels are;
     *  and the doors for lorries, by how far from the road, how wide and how
     *  high. */
    rear: {
      end: -0.4,
      rows: [3.6, 4.8],
      seams: 6,
      doors: [
        [33.1, 3.6, 3.7],
        [28.6, 3.6, 3.7],
      ] as ReadonlyArray<readonly [number, number, number]>,
    },
  },
  totem: {at: [41.6, 7.4] as const, wide: 1.25, deep: 0.3, tall: 5.2},
  /** Lamps by the road, then those in the car park, some with two heads. */
  lamps: [
    [-16, 5, 1],
    [14, 5.3, 1],
    [53, 5.3, 2],
    [97.5, 5.2, 1],
    [138, 5.3, 1],
    [6, 32.8, 1],
    [44, 32.8, 1],
    [84, 32.8, 1],
  ] as ReadonlyArray<readonly [number, number, number]>,
  lamp: {tall: 7.8, arm: 1.3},
  fire: {
    /** The hall the engines are in, and the round-ended part beside it. */
    hall: {v: [22.5, 34.5], u: [130.7, 144.2], eave: 4.7, ridge: 7.4},
    round: {v: [14.4, 23.2], u: [125.8, 149.2], eave: 2.75, ridge: 5.3},
    /** Each door, by how far off the road it starts, and how wide it is. */
    doors: [
      [24.4, 3.1],
      [28.9, 3.1],
    ] as ReadonlyArray<readonly [number, number]>,
    door: 3.95,
    /** The low pale wall round the back of the yard. */
    kerbWall: [
      [97, 33.3],
      [112, 33.6],
      [129.5, 34.4],
    ] as ReadonlyArray<readonly [number, number]>,
    poles: [
      [97.6, 14],
      [97.6, 18],
      [97.6, 22],
    ] as ReadonlyArray<readonly [number, number]>,
    palms: [
      [111.5, 9.4, 1.5],
      [113.4, 10.6, 1.8],
      [112.6, 8, 1.2],
    ] as ReadonlyArray<readonly [number, number, number]>,
    /** Yellow lines crossed on the road, to keep its way out clear. */
    box: [97.5, 112] as const,
  },
  /** Trees planted by hand: [u, v, size, kind, colour or 0 for its own]. */
  trees: [
    [93.2, 8.8, 0.62, 0, 0xc07a2c],
    [116, 9.5, 0.8, 1, 0],
    [122, 8.6, 0.9, 0, 0],
    [128, 9.6, 0.85, 2, 0],
    [135, 8.8, 0.9, 1, 0],
    [141, 9.4, 0.8, 0, 0],
    [147, 9.4, 0.7, 2, 0],
    [101, 36.5, 0.5, 1, 0x7a3b34],
    [106, 36.8, 0.5, 0, 0x7a3b34],
    [111, 37, 0.5, 1, 0x7a3b34],
    [116, 37.2, 0.5, 0, 0x7a3b34],
    [121, 37.4, 0.5, 2, 0x7a3b34],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  /** Bushes: from and to, how many, how big. */
  bushes: [
    [96, 9.5, 91, 7.4, 7, 0.55],
    [113, 7.6, 150, 7.6, 26, 0.6],
    [114, 11, 150, 11, 20, 0.7],
    [-4, 35, 95, 35, 44, 0.7],
    [-4, 39.5, 118, 39.5, 40, 1],
    [4, 45, 128, 47, 36, 1.1],
    [118, 40, 150, 41.5, 18, 1],
    [150, 41, 204, 35, 30, 1],
    [-84, -14.5, -20, -9.5, 26, 0.8],
    [-20, -7.6, 160, -7.6, 70, 0.8],
  ] as ReadonlyArray<readonly [number, number, number, number, number, number]>,
};

/** The filling station on the Eastern Road: world/fillingStation.ts. Metres,
 *  measured off the map and Street View. */
export const FILLING_STATION = {
  /** The front of the shop, as you face it; and how high its floor is. The
   *  hill behind is two metres higher, and it is dug into that. */
  left: [530.8, -228.4] as const,
  right: [549.4, -236.3] as const,
  floor: 21.92,
  white: 0xf1f1ed,
  frame: 0xf6f6f3,
  red: 0xd3202c,
  green: 0x0f7d4b,
  blue: 0x3f9fd0,
  dark: 0x23282c,
  tin: 0x4a4f54,
  ceiling: 0xd9dcda,
  lamp: 0xfdf6e0,
  steel: 0x8e9498,
  kerb: 0x9d9a92,
  stone: 0x8f8673,
  /** Up to `split` along it is a white front of two floors; after that the
   *  wall stands back by `recess`, under the canopy. */
  shop: {eave: 5.6, split: 10.6, recess: 2.5, deep: 11, rise: 1.7},
  /** How high its underside and its top are, how far out it comes and where
   *  it starts; how high the round roof on it is; and the round signs. */
  canopy: {under: 4.55, top: 5.75, out: 8.9, from: 11, rise: 1.75, disc: 1.75},
  /** Each one along the front: how far out, its columns, and its pumps. */
  islands: [
    {
      d: -2.4,
      middle: 15.6,
      long: 6.6,
      columns: [13.4, 17.8],
      pumps: [15.6],
      numbers: [
        [1, 2],
        [3, 4],
      ],
    },
    {
      d: -6.7,
      middle: 15.6,
      long: 6.6,
      columns: [13.4, 17.8],
      pumps: [15.6],
      numbers: [
        [5, 6],
        [7, 8],
      ],
    },
  ],
  /** The setts under it, from and to along and out; the brick round them and
   *  the white line round that. */
  apron: {
    ring: [11.6, 19.6, -8.4, 2.4] as const,
    edge: 0.3,
    line: 0.12,
    setts: 0x6b6c6d,
    brick: 0xa65b44,
    white: 0xdedcd4,
    proud: 0.04,
  },
  walls: [
    // Along the path, between the way in and the way out.
    {
      points: [
        [540.4, -221.7],
        [545, -223.6],
        [549.6, -225.5],
      ],
      tall: 0.65,
      face: "stone",
    },
    // From the way out, round into the lane.
    {
      points: [
        [555.8, -228.2],
        [559.6, -230],
        [562.4, -232.6],
        [563.8, -235.8],
        [563.6, -239.4],
      ],
      tall: 0.95,
      face: "stone",
    },
    // Between it and the last garden of the terrace.
    {
      points: [
        [531.4, -218.3],
        [529.8, -222],
        [528.6, -226],
        [529.6, -228.4],
      ],
      tall: 1.35,
      face: "stone",
    },
    // White blocks, holding up the garden of the house over it.
    {
      points: [
        [549.9, -238],
        [556.4, -240.6],
        [563.6, -243],
      ],
      tall: 2.1,
      face: "block",
    },
  ] as ReadonlyArray<{
    points: ReadonlyArray<readonly [number, number]>;
    tall: number;
    face: string;
  }>,
  /** Signs on a post: how high their middle is, and which way they look. */
  plates: [
    {
      at: [549.9, -225.1],
      up: 0.75,
      faces: 157,
      size: [0.5, 0.65],
      ground: "#f1f0ea",
      ink: "#b3282d",
      lines: ["EXIT", "ONLY"],
    },
    {
      at: [560.6, -232.6],
      up: 2.5,
      faces: 140,
      size: [1.9, 0.75],
      ground: "#2c62b8",
      ink: "#f4f4f0",
      lines: ["Dempsey's", "Hostel"],
    },
  ] as ReadonlyArray<{
    at: readonly [number, number];
    up: number;
    faces: number;
    size: readonly [number, number];
    ground: string;
    ink: string;
    lines: ReadonlyArray<string>;
  }>,
};

/** The business park off Farm Lane: world/steelUnits.ts. */
export const STEEL_UNITS = {
  /** How far the walls go down under the floor, as the yards are on a hill;
   *  how far the roof comes out past them, and how thick the strip is that
   *  covers each edge. */
  sunk: 3,
  over: 0.18,
  strip: 0.09,
  /** How wide each clear sheet in a roof is. */
  light: 1.1,
  clear: 0x8d959a,
  brick: 0x9a6348,
  concrete: 0x8f887c,
  shutter: 0x8b857a,
  glass: 0x35506b,
  window: {every: 3.8, wide: 2.2, tall: 1.2, sill: 1},
  /** Two metres and more of green steel, and nobody climbs over it. */
  fence: {
    tall: 2.3,
    post: 2.75,
    pale: 0.07,
    every: 0.155,
    rails: [0.35, 1.95],
    color: 0x2f7d58,
    lines: [
      [
        [392.5, -721.6],
        [331, -719.2],
        [326.4, -719.6],
        [322.6, -722.6],
        [319.6, -758],
        [318.8, -795.6],
        [269, -797],
      ],
    ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  },
  /** The yard round the two white ones: dug out of the hill at the top and
   *  banked up at the bottom, to this height, and `ease` further out it is all
   *  as it was. */
  level: {
    ring: [
      [267, -797],
      [319, -796],
      [320, -758],
      [324, -722],
      [318, -714],
      [304, -714],
      [292, -725],
      [280, -738],
      [280, -758],
      [266, -790],
    ] as ReadonlyArray<readonly [number, number]>,
    height: 54.6,
    ease: 9,
  },
  units: [
    // ---- The top of Barrack Hill: tools/survey/zz-barrack-top.json ----
    // The long dark shed by the old station, on a footing of bare concrete.
    {
      corners: [
        [461.9, -416.7],
        [449.6, -445.4],
        [453.5, -413.1],
      ],
      eave: 3.4,
      ridge: 4.7,
      wall: 0x46545a,
      roof: 0x8f9898,
      trim: 0x3a464b,
      lights: 0,
      base: 0.6,
      doors: [
        ["near", 10, 1.1, 2.4],
        ["near", 19, 1.6, 2.5],
      ],
    },
    // The one with the green roof, all down the side of the lane.
    {
      corners: [
        [429.1, -519.1],
        [450.1, -473.7],
        [442.2, -526],
      ],
      eave: 5.2,
      ridge: 6.8,
      wall: 0x8b968c,
      roof: 0x8c9c88,
      trim: 0x6f7c6f,
      lights: 0,
      doors: [
        ["end", 7.4, 4.2, 4],
        ["near", 14, 3.6, 3.6],
      ],
    },
    {
      corners: [
        [407.2, -531],
        [414.3, -515.5],
        [415.5, -534.8],
      ],
      eave: 3,
      ridge: 4,
      wall: 0x8b968c,
      roof: 0x7f8f76,
      trim: 0x6f7c6f,
      lights: 0,
      doors: [["far", 8, 3, 2.6]],
    },
    {
      corners: [
        [410.5, -506.5],
        [414.3, -498.8],
        [417.5, -510],
      ],
      eave: 2.7,
      ridge: 3.6,
      wall: 0x5b6266,
      roof: 0x52575b,
      trim: 0x3f4447,
      lights: 0,
      doors: [["far", 4, 2.4, 2.2]],
    },
    // Behind the white bungalow.
    {
      corners: [
        [393.3, -419.7],
        [397.2, -406],
        [403.9, -422.7],
      ],
      eave: 3.6,
      ridge: 4.6,
      wall: 0x6a7176,
      roof: 0x62686d,
      trim: 0x4b5054,
      lights: 0,
      doors: [["end", 5.5, 3.4, 3]],
    },
    // Saint Multose Community Hall, and the low part down its side.
    {
      corners: [
        [504.1, -531.1],
        [521.2, -539.7],
        [519, -501.7],
      ],
      eave: 5.4,
      ridge: 8.2,
      wall: 0xcfc9b9,
      roof: 0xc9c3b2,
      trim: 0x8e897d,
      lights: 0,
      doors: [["far", 9.5, 2, 2.3]],
    },
    {
      corners: [
        [504.2, -514.7],
        [512.4, -498.4],
        [510.6, -517.9],
      ],
      eave: 2.8,
      ridge: 3.4,
      wall: 0xcfc9b9,
      roof: 0xb7b3a7,
      trim: 0x8e897d,
      lights: 0,
      doors: [["end", 3.4, 1.8, 2.2]],
    },
    // White with blue edges, at the end of the lane.
    {
      corners: [
        [283.4, -752],
        [313.5, -756],
        [286.6, -727.8],
      ],
      eave: 5.8,
      ridge: 7.3,
      wall: 0xd9dee2,
      roof: 0xb5b3ac,
      trim: 0x2f6aa8,
      lights: 5,
      notch: 6.7,
      doors: [
        ["far", 17.5, 4.6, 4.4],
        ["far", 26, 1, 2.1],
      ],
    },
    // The one behind it, which the map has not got.
    {
      corners: [
        [270, -788],
        [279.5, -758.8],
        [284.5, -791.4],
      ],
      eave: 5.4,
      ridge: 6.7,
      wall: 0xd6d8d6,
      roof: 0xc3bdb2,
      trim: 0x7d8488,
      lights: 5,
      doors: [
        ["far", 8, 4.2, 4],
        ["far", 21, 4.2, 4],
      ],
    },
    {
      corners: [
        [300.8, -798.3],
        [312.6, -798.3],
        [300.9, -790.6],
      ],
      eave: 2.9,
      ridge: 3.6,
      wall: 0xb9bfc2,
      roof: 0xc9cccb,
      trim: 0x7d8488,
      lights: 0,
      doors: [["far", 6, 3, 2.4]],
    },
    // The garage behind the filling station on the Eastern Road.
    {
      corners: [
        [519.3, -258],
        [526.5, -240.4],
        [526, -260.7],
      ],
      eave: 3.4,
      ridge: 4.3,
      wall: 0xe2dfd2,
      roof: 0xd6d0bf,
      trim: 0x8b9196,
      lights: 3,
      doors: [
        ["far", 5, 3.4, 2.9],
        ["far", 12, 3.4, 2.9],
      ],
    },
    // The big one in the middle, with offices along the car park.
    {
      corners: [
        [348.3, -788.2],
        [389.7, -744],
        [371, -809.2],
      ],
      eave: 6.6,
      ridge: 8.8,
      wall: 0xcfc9a2,
      roof: 0xb9b896,
      trim: 0x4d7d63,
      lights: 9,
      brick: 2.7,
      doors: [["near", 30, 2.4, 2.3]],
    },
    {
      corners: [
        [362.9, -837.4],
        [391.6, -849.8],
        [370.4, -820.3],
      ],
      eave: 5.6,
      ridge: 7.2,
      wall: 0xcfc6a6,
      roof: 0xc4bb9c,
      trim: 0x6d6a5a,
      lights: 6,
      doors: [["end", 9.3, 4.4, 4.2]],
    },
    // The Co-op: the store, the long low one behind it and the shop in front.
    {
      corners: [
        [427.8, -800.8],
        [456.1, -828.2],
        [443.9, -784.4],
      ],
      eave: 6.2,
      ridge: 8.2,
      wall: 0xcfc6a6,
      roof: 0xc6bd9d,
      trim: 0x55605c,
      lights: 7,
      doors: [["end", 11.5, 4.6, 4.4]],
    },
    {
      corners: [
        [405, -815.2],
        [446.6, -772.5],
        [409.5, -819.6],
      ],
      eave: 4,
      ridge: 4.7,
      wall: 0xb9b8aa,
      roof: 0xa9aaa2,
      trim: 0x6f7674,
      lights: 0,
      doors: [["near", 20, 4, 3.4]],
    },
    // Across the road from it: a cream one, and two spans of grey.
    {
      corners: [
        [459.6, -748.1],
        [478, -766.1],
        [467.4, -740.2],
      ],
      eave: 5.4,
      ridge: 6.6,
      wall: 0xc3c2a6,
      roof: 0xbfb897,
      trim: 0x5c6a60,
      lights: 5,
      doors: [["start", 5.5, 4, 4]],
    },
    {
      corners: [
        [456.6, -729.7],
        [485.7, -758.3],
        [468.3, -717.9],
      ],
      eave: 5.8,
      ridge: 7.6,
      wall: 0xaeb3b0,
      roof: 0x9b9f9d,
      trim: 0x5c6a60,
      lights: 7,
      doors: [["start", 8, 4.4, 4.4]],
    },
    {
      corners: [
        [468.3, -717.9],
        [497.4, -746.5],
        [480, -706.1],
      ],
      eave: 5.8,
      ridge: 7.6,
      wall: 0xaeb3b0,
      roof: 0x9b9f9d,
      trim: 0x5c6a60,
      lights: 7,
      doors: [["start", 8, 4.4, 4.4]],
    },
    // ---- Farm Lane. The mill: two green spans by the road, then the big ones.
    {
      corners: [
        [692, -660],
        [717, -621],
        [674.5, -648.5],
      ],
      eave: 5.6,
      ridge: 8.4,
      wall: 0x3f5546,
      roof: 0x6d7359,
      trim: 0x39473d,
      lights: 5,
      doors: [
        ["end", 6, 4.6, 4.6],
        ["near", 30, 4.4, 4.4],
      ],
      base: 2.4,
    },
    {
      corners: [
        [674.5, -648.5],
        [699.5, -610],
        [657, -637],
      ],
      eave: 5.6,
      ridge: 8.4,
      wall: 0x3f5546,
      roof: 0x6d7359,
      trim: 0x39473d,
      lights: 5,
      doors: [["end", 10, 4.6, 4.6]],
      base: 2.4,
    },
    {
      corners: [
        [576, -578],
        [628.9, -499.1],
        [595, -590.7],
      ],
      eave: 6,
      ridge: 9.2,
      wall: 0x6a675c,
      roof: 0x6b6158,
      trim: 0x4c4a43,
      lights: 9,
      doors: [["end", 11, 4.6, 4.6]],
      base: 2.4,
    },
    {
      corners: [
        [595, -590.7],
        [647.9, -511.8],
        [614, -603.5],
      ],
      eave: 6,
      ridge: 9.2,
      wall: 0x6a675c,
      roof: 0x6b6158,
      trim: 0x4c4a43,
      lights: 9,
      doors: [["end", 11, 4.6, 4.6]],
      base: 2.4,
    },
    {
      corners: [
        [614, -603.5],
        [666.9, -524.6],
        [633, -616.2],
      ],
      eave: 6,
      ridge: 9.2,
      wall: 0x6a675c,
      roof: 0x6b6158,
      trim: 0x4c4a43,
      lights: 9,
      doors: [["end", 11, 4.6, 4.6]],
      base: 2.4,
    },
    {
      corners: [
        [633, -616.2],
        [662.5, -572.2],
        [654.9, -630.9],
      ],
      eave: 5.8,
      ridge: 8.6,
      wall: 0x4b5c4c,
      roof: 0x6d7359,
      trim: 0x39473d,
      lights: 5,
      doors: [["end", 12, 4.6, 4.6]],
      base: 2.4,
    },
    // Its tower, and the lower one behind.
    {
      corners: [
        [753.5, -609.5],
        [775, -586],
        [736.5, -594],
      ],
      eave: 12.6,
      ridge: 14.4,
      wall: 0x77756b,
      roof: 0x7d7c70,
      trim: 0x5a5952,
      lights: 4,
      doors: [["start", 16, 4.4, 4.6]],
    },
    {
      corners: [
        [710, -564],
        [743, -590.6],
        [725, -545],
      ],
      eave: 8.4,
      ridge: 10.4,
      wall: 0x77756b,
      roof: 0x6d7359,
      trim: 0x5a5952,
      lights: 5,
      doors: [
        ["near", 9, 4.2, 4.4],
        ["near", 18, 4.2, 4.4],
      ],
    },
    // The old farm: the shed behind the barns.
    {
      corners: [
        [576.5, -906],
        [587, -892],
        [567.5, -899],
      ],
      eave: 3,
      ridge: 3.9,
      wall: 0x6f7a80,
      roof: 0x8a8f90,
      trim: 0x5f676b,
      lights: 0,
      doors: [["near", 8, 3.2, 2.6]],
    },
    // Down the lane: cream blocks with a shutter, then two with brick to the
    // waist and green edges, and the ones across from them.
    {
      corners: [
        [478, -621],
        [491, -629],
        [485, -610],
      ],
      eave: 3.3,
      ridge: 4.3,
      wall: 0xcfc7b2,
      roof: 0xc9c1a2,
      trim: 0x4a4f4c,
      lights: 3,
      doors: [
        ["start", 8.4, 4.4, 2.9],
        ["start", 3.2, 1, 2.1],
      ],
    },
    {
      corners: [
        [501, -595],
        [515, -603],
        [507.4, -583],
      ],
      eave: 4.8,
      ridge: 6.2,
      wall: 0xb9bcb2,
      roof: 0xa9aeac,
      trim: 0x2f7d58,
      lights: 4,
      doors: [["start", 7, 4, 3.6]],
      brick: 1.6,
    },
    {
      corners: [
        [511, -576],
        [523, -582],
        [519, -561],
      ],
      eave: 4.8,
      ridge: 6.2,
      wall: 0xb9bcb2,
      roof: 0xa9aeac,
      trim: 0x2f7d58,
      lights: 4,
      doors: [["start", 5, 3.6, 3.4]],
      brick: 1.6,
    },
    {
      corners: [
        [440, -596],
        [464, -611],
        [446.5, -586.5],
      ],
      eave: 4.2,
      ridge: 5.6,
      wall: 0xa9b2b8,
      roof: 0x6b6f73,
      trim: 0x4a5056,
      lights: 0,
      doors: [["end", 5.5, 3, 3]],
    },
    {
      corners: [
        [442, -568],
        [477, -590],
        [437, -576],
      ],
      eave: 4.2,
      ridge: 5.2,
      wall: 0xa9b2b8,
      roof: 0x6b6f73,
      trim: 0x4a5056,
      lights: 0,
      doors: [["start", 4, 3, 3]],
    },
    {
      corners: [
        [464, -611],
        [477, -590],
        [457.6, -607],
      ],
      eave: 4.4,
      ridge: 5.4,
      wall: 0xa9b2b8,
      roof: 0x63676b,
      trim: 0x4a5056,
      lights: 0,
      doors: [
        ["near", 8, 2, 2.4],
        ["near", 17, 3, 3],
      ],
    },
    {
      corners: [
        [449, -562],
        [470, -575],
        [463, -538],
      ],
      eave: 5.6,
      ridge: 7.6,
      wall: 0xb3b7b8,
      roof: 0xa3a7a7,
      trim: 0x5b6468,
      lights: 6,
      doors: [["end", 13, 5, 4.6]],
    },
  ] as ReadonlyArray<SteelUnit>,
};

/** The top of Barrack Hill: the holiday village, the old railway station, the
 *  commercial park and St Multose's school. From Street View, October 2025, and
 *  the view from the air. Metres, east and south of the middle of town. */
export const BARRACK_TOP = {
  /** What was measured from the air stops at the road here, and beyond that the
   *  hill is a guess with a step in it for every building. Each of these is one
   *  floor in life: `height` at the spot `at`, and so much more for each metre
   *  east and south of that. `ease` further out it is all as it was. */
  levels: [
    // Watersland. The row's own floor is two metres under the road behind it,
    // going by how little of the houses shows over the wall.
    {
      ring: [
        [410.8, -325.5],
        [406.3, -340],
        [408.3, -350.5],
        [424.8, -360.5],
        [446.9, -371.5],
        [464.9, -379],
        [470.9, -371],
        [472.9, -338],
        [420, -323],
      ],
      height: 36.5,
      at: [405.3, -320],
      slope: [0.0258, -0.0109],
      ease: 4,
    },
    {
      ring: [
        [464.9, -379],
        [483, -385],
        [490, -380],
        [509, -333],
        [500, -321],
        [485, -321],
        [472.9, -339],
        [470.9, -371],
      ],
      height: 39.4,
      at: [479, -373],
      slope: [-0.0129, -0.0304],
      ease: 4,
    },
    // The holiday village: its car park and its green.
    {
      ring: [
        [394.8, -481],
        [398.8, -495],
        [422.8, -501],
        [444.9, -451],
        [437.9, -446],
        [438.9, -414],
        [440.9, -407],
        [424.8, -405],
        [410.8, -432],
      ],
      height: 44.3,
      at: [425.9, -420],
      slope: [0, 0],
      ease: 5,
    },
    // The yard of the dark shed, which is behind a wall on every side.
    {
      ring: [
        [440.9, -443],
        [449.9, -446],
        [462.9, -417],
        [462.9, -408],
        [450.9, -403],
        [443.9, -415],
        [438.9, -430],
      ],
      height: 45.4,
      at: [450.9, -425],
      slope: [0, 0],
      ease: 3,
    },
    // The old station, and the wide tarmac in front of it.
    {
      ring: [
        [452.9, -448],
        [462.9, -460],
        [478, -450],
        [495, -422],
        [496, -412],
        [479, -409],
        [468.9, -414],
      ],
      height: 45.1,
      at: [470.9, -430],
      slope: [0, -0.012],
      ease: 5,
    },
    {
      ring: [
        [424.8, -520],
        [442.9, -529],
        [466.9, -482],
        [458.9, -458],
        [449.9, -462],
      ],
      height: 45.6,
      at: [450.9, -490],
      slope: [0, 0],
      ease: 5,
    },
    {
      ring: [
        [461.9, -519],
        [487, -531],
        [501, -505.5],
        [522.4, -461.4],
        [539.4, -425.2],
        [533, -420],
        [513, -415],
        [503, -426],
      ],
      height: 47.7,
      at: [516, -415],
      slope: [0, -0.008],
      ease: 5,
    },
    {
      ring: [
        [534.1, -460],
        [549.1, -488],
        [573.1, -493],
        [589.2, -466],
        [585.2, -446],
        [565.1, -441],
        [544.1, -436],
      ],
      height: 50.6,
      at: [556.1, -455],
      slope: [0, 0],
      ease: 8,
    },
    {
      ring: [
        [501, -531],
        [522, -543],
        [544.1, -497],
        [533.1, -488],
        [513, -496],
      ],
      height: 51,
      at: [521, -515],
      slope: [0, 0],
      ease: 6,
    },
  ] as ReadonlyArray<{
    ring: ReadonlyArray<readonly [number, number]>;
    height: number;
    at: readonly [number, number];
    slope: readonly [number, number];
    ease: number;
  }>,
};

/** Watersland, off Barrack Hill: houses newer than the map. From Street View,
 *  October 2025, and the view from the air. The outlines are in
 *  tools/build-map.mjs, and have to be the same as these. */
export const WATERSLAND = {
  /** The front left corner of each of the row, as somebody in the road sees it,
   *  and which way its front goes. Six the same, but the first is the other way
   *  round, with its big corner window looking down the hill. */
  row: {
    first: [411.4, -335.4] as const,
    along: [0.9205, -0.3907] as const,
    every: 10.95,
    count: 6,
    wide: 8.6,
    deep: 11,
    eave: 5.6,
    ridge: 9.1,
  },
  /** The pairs: front left corner, which way, how wide and how deep. */
  pairs: [
    {left: [471.1, -369.3], along: [0.9205, -0.3907], wide: 14, deep: 10},
    {left: [483.7, -369.6], along: [0.3907, 0.9205], wide: 14, deep: 10.5},
    {left: [483.9, -355.4], along: [0.3907, 0.9205], wide: 16, deep: 10.5},
    {left: [491, -339.2], along: [0.3907, 0.9205], wide: 16, deep: 10.5},
  ] as ReadonlyArray<{
    left: readonly [number, number];
    along: readonly [number, number];
    wide: number;
    deep: number;
  }>,
  /** Thin stones stood on end, all along the roads: each line, and how tall. */
  walls: [
    {
      tall: 2.1,
      line: [
        [397.2, -345],
        [398.4, -349.4],
        [422.6, -364.5],
        [451.9, -379.1],
        [479.6, -389.9],
        [489, -393.9],
      ],
    },
    {
      tall: 1.35,
      line: [
        [414.4, -329.4],
        [410.4, -328.6],
        [407.4, -329],
        [405.2, -331.6],
        [397.2, -345],
      ],
    },
    {
      tall: 1.2,
      line: [
        [417.8, -319.9],
        [415.2, -318.9],
        [414.4, -317],
        [427.3, -298.8],
      ],
    },
  ] as ReadonlyArray<{
    tall: number;
    line: ReadonlyArray<readonly [number, number]>;
  }>,
  /** Plain walls down the field side and across the bottom. */
  boundary: [
    [489, -393.9],
    [513, -331],
    [500, -323.5],
  ] as ReadonlyArray<readonly [number, number]>,
  lamps: [
    [412.3, -329.4],
    [440.9, -339],
    [466.9, -349],
    [415.4, -315],
  ] as ReadonlyArray<readonly [number, number]>,
  colors: {
    render: 0xcfc7b8,
    brick: 0xc9a684,
    slate: 0x4a4d52,
    zinc: 0x2a2c2f,
    stone: 0x8d877b,
    coping: 0x9c978c,
    frame: 0x3a3d40,
    paving: 0xb9b4a8,
    steel: 0x9aa1a5,
  },
};

/** Kinsale Holiday Village: see world/holidayVillage.ts. Each row by the two
 *  ends of its front, seen from the green, and which end of each of its houses
 *  the door is at. */
export const HOLIDAY_VILLAGE = {
  rows: [
    {left: [413.5, -449], right: [406.4, -480.7], deep: 9.2, doors: "RLRL"},
    {left: [402.9, -483.6], right: [421.5, -488.5], deep: 8, doors: "RLL"},
    {left: [419.9, -484], right: [434.3, -448.1], deep: 8.2, doors: "RLRLR"},
    {
      left: [426.1, -445.5],
      right: [427.1, -431.8],
      deep: 9.1,
      doors: "RL",
      mural: true,
    },
  ] as ReadonlyArray<{
    left: readonly [number, number];
    right: readonly [number, number];
    deep: number;
    doors: string;
    mural?: boolean;
  }>,
  paths: [
    {
      wide: 1.3,
      line: [
        [421.2, -431],
        [421.8, -441],
        [419.8, -452],
        [415.3, -466],
        [412.3, -482.6],
      ],
    },
    {
      wide: 1.1,
      line: [
        [415.2, -449.5],
        [408.1, -481],
        [412.3, -482.6],
        [418.8, -482.6],
        [432.5, -448.6],
        [424.8, -444.6],
        [425.4, -431.6],
      ],
    },
    {
      wide: 1.1,
      line: [
        [412.3, -462],
        [416.6, -462],
        [425.4, -464],
      ],
    },
  ] as ReadonlyArray<{
    wide: number;
    line: ReadonlyArray<readonly [number, number]>;
  }>,
  /** Up the right of the drive, holding back the yard of the dark shed. */
  walls: [
    {
      tall: 1.5,
      line: [
        [448.3, -396.6],
        [445.3, -400],
        [441.7, -409],
        [439.3, -417],
        [438.3, -431],
        [440.9, -443],
      ],
    },
  ] as ReadonlyArray<{
    tall: number;
    line: ReadonlyArray<readonly [number, number]>;
  }>,
  /** Brown timber, two rails to it. */
  rails: [
    [
      [416.4, -431.2],
      [420.3, -431.1],
    ],
    [
      [422.2, -431],
      [425.9, -431],
    ],
    [
      [423.4, -409.6],
      [428.9, -408.5],
      [433.9, -407.6],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  lamps: [
    [423.8, -433.5],
    [418.3, -464],
    [413.8, -441],
    [422.3, -405.6],
    [435.5, -404.4],
  ] as ReadonlyArray<readonly [number, number]>,
  sign: {at: [432.4, -397] as const, out: [-0.2, 0.98] as const},
  colors: {
    wall: 0xd6d9da,
    boards: 0xeff0ee,
    tiles: 0x564f4b,
    chimney: 0x2f353b,
    stone: 0x857f70,
  },
};

/** The old railway station: see world/oldStation.ts. Fronts from left to right
 *  as seen from the lane, so the right end is the one by the road. */
export const OLD_STATION = {
  end: {
    left: [480.7, -420.7] as const,
    right: [483.7, -413.3] as const,
    deep: 6.6,
  },
  range: {
    left: [469.3, -445.7] as const,
    right: [480.7, -420.9] as const,
    deep: 6.2,
  },
  house: {
    left: [464.5, -456.7] as const,
    right: [469.3, -445.8] as const,
    deep: 6.2,
  },
  /** The low rooms built on behind the long one, along it. */
  sheds: [6, 11.5, 17],
  walls: [
    {
      tall: 1.75,
      line: [
        [479.7, -402.2],
        [487.4, -405.2],
        [499.4, -409.6],
      ],
    },
    {
      tall: 1.15,
      line: [
        [499.4, -409.6],
        [494.7, -421.6],
      ],
    },
    {
      tall: 1.15,
      line: [
        [479.7, -402.2],
        [476.9, -407.4],
        [478.6, -411.6],
        [483, -413.3],
      ],
    },
    // The yard of the dark shed, along the lane and across the front.
    {
      tall: 0.95,
      line: [
        [452.3, -443],
        [464.7, -412],
        [464.6, -404.4],
      ],
    },
  ] as ReadonlyArray<{
    tall: number;
    line: ReadonlyArray<readonly [number, number]>;
  }>,
  corners: [
    [479.7, -402.2],
    [487.4, -405.2],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Green mesh on the wall over the village's drive. */
  screen: [
    [446.5, -399.8],
    [442.3, -409],
    [439.9, -417],
    [438.9, -431],
    [441.3, -442.6],
  ] as ReadonlyArray<readonly [number, number]>,
  mesh: 0x1f4a3c,
  /** What grows by it: x, z and how big. */
  shrubs: [
    [463.9, -400.5, 1.2],
    [459.4, -398.8, 1.5],
    [454.9, -397.2, 1.3],
    [467.9, -402.6, 1],
    [478.5, -424, 0.9],
  ] as ReadonlyArray<readonly [number, number, number]>,
  colors: {
    cream: 0xe2dccd,
    white: 0xe4e4df,
    slate: 0x55575a,
    stone: 0x7d7667,
  },
};

/** Kinsale Commercial Park: see world/commercialPark.ts. */
export const COMMERCIAL_PARK = {
  /** The two ends of the front building, along the road. */
  front: [
    [513.6, -418.6],
    [527.7, -425.5],
  ] as readonly [readonly [number, number], readonly [number, number]],
  /** How high the blocks go, the front building, and the other two. */
  size: {base: 3, tall: 7.5, unit: 6.8},
  units: [
    {
      left: [507.2, -459.8],
      right: [517.5, -464.4],
      deep: 15,
      front: [3, 8.4],
      sides: [4, 11],
      shutters: [],
      name: "FDC GROUP",
    },
    {
      left: [491.1, -485.1],
      right: [504.4, -491.5],
      deep: 42.4,
      front: [3.5, 10.8],
      sides: [3.5, 9, 14.5, 20],
      shutters: [24.5],
    },
    {
      left: [465.1, -506.2],
      right: [477.9, -512.3],
      deep: 12.1,
      front: [3.2, 10.4],
      sides: [6],
      shutters: [],
    },
  ] as ReadonlyArray<ParkUnit>,
  gate: {
    walls: [
      {
        tall: 1.15,
        line: [
          [510.6, -412.6],
          [518, -414.4],
          [525, -416.8],
          [530.1, -419.4],
          [532.1, -421.4],
        ],
      },
      {
        tall: 1.15,
        line: [
          [539.7, -424.6],
          [540.5, -422.6],
          [542.3, -421.6],
          [544.1, -422.6],
          [544.3, -425.4],
        ],
      },
      {
        tall: 1.25,
        level: true,
        line: [
          [539.5, -425.4],
          [522.6, -461.5],
          [501, -506],
        ],
      },
    ],
    piers: [
      [532.7, -421.8],
      [539.3, -424.8],
    ],
    pales: [
      [
        [510.6, -412.6],
        [518, -414.4],
        [525, -416.8],
        [530.1, -419.4],
      ],
    ],
    /** Where the name is along the walls, and how wide and how high up. */
    names: [{from: [520, -415.1], to: [529.1, -418.9], wide: 6.4, up: 0.66}],
  } as {
    walls: ReadonlyArray<{
      tall: number;
      /** Its foot is one straight slope from end to end, whatever the bank
       *  behind it does. */
      level?: boolean;
      line: ReadonlyArray<readonly [number, number]>;
    }>;
    piers: ReadonlyArray<readonly [number, number]>;
    pales: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
    names: ReadonlyArray<{
      from: readonly [number, number];
      to: readonly [number, number];
      wide: number;
      up: number;
    }>;
  },
  colors: {
    blocks: 0x9a9d9d,
    silver: 0xc3c6c6,
    grey: 0x9aa2a8,
    blue: 0x5871ae,
    trim: 0x2f62a6,
    roof: 0xc4c4be,
    white: 0xe9e6dc,
  },
};

/** St Multose's National School: see world/multoseSchool.ts. */
export const MULTOSE_SCHOOL = {
  /** The two ends of the front of the old school. All the rest is along that
   *  from its left end, and back from it. */
  front: {left: [548.2, -451.2] as const, right: [565.9, -456.4] as const},
  blocks: [
    {u: [18.3, 23.8], d: [7, 20], tall: 3.1},
    {u: [-8.1, 0.1], d: [-1.9, 15.2], tall: 3},
    {u: [0, 18.4], d: [0, 20.4], tall: 3.2},
    {u: [12.7, 16.4], d: [20.2, 23.2], tall: 2.8},
  ] as ReadonlyArray<{
    u: readonly [number, number];
    d: readonly [number, number];
    tall: number;
  }>,
  glassFrom: 10.4,
  room: {
    u: [0.5, 9.5] as const,
    d: [-2.2, 3.4] as const,
    low: 3.3,
    high: 4.5,
  },
  hut: {u: [-5, -0.4] as const, d: [-7.4, -1.9] as const},
  /** The wall along the road, and what is on top of it. */
  walls: [
    {
      tall: 0.95,
      on: "pales",
      line: [
        [546.6, -430.4],
        [549.4, -424.7],
        [560.1, -427.8],
      ],
    },
    {
      tall: 0.95,
      on: "hedge",
      line: [
        [560.1, -427.8],
        [572.7, -431.3],
        [575.3, -437.4],
      ],
    },
    {
      tall: 0.95,
      on: "hedge",
      line: [
        [587.1, -441.6],
        [590.6, -436.3],
        [607.8, -441.8],
      ],
    },
  ] as ReadonlyArray<{
    tall: number;
    on: "pales" | "hedge";
    line: ReadonlyArray<readonly [number, number]>;
  }>,
  piers: [
    [572.7, -431.3],
    [575.3, -437.6],
    [587.1, -441.6],
    [590.6, -436.3],
  ] as ReadonlyArray<readonly [number, number]>,
  gate: [
    [575.7, -437.8],
    [586.7, -441.5],
  ] as ReadonlyArray<readonly [number, number]>,
  poles: [
    [559.1, -430],
    [563.1, -431.2],
    [567.1, -432.4],
  ] as ReadonlyArray<readonly [number, number]>,
  sign: {at: [553.7, -428.2] as const, out: [0.12, 0.993] as const},
  hall: {at: [547.6, -427.7] as const, out: [-0.898, 0.44] as const},
  /** One corner of the court, the one along from it, and the one across. */
  court: [
    [562.2, -481.9],
    [574.2, -461.4],
    [571.2, -487.5],
  ] as readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ],
  colors: {
    brick: 0x7f6a58,
    white: 0xe8e9e6,
    cream: 0xcfc4ae,
    felt: 0x8f8d88,
    hedge: 0x4a6a34,
  },
};

/** Farm Lane, from the mill to the bend above Cluain Mara: what is there and
 *  is not a wall (ROAD_WALLS), a shed (STEEL_UNITS) or an ordinary house. From
 *  Street View, October 2025, and the view from the air. Metres, east and
 *  south of the middle of town: see world/farmLane.ts. */
export const FARM_LANE = {
  /** The middle of the road, from Barrack Hill, and of the lane off it. */
  way: [
    [823, -589],
    [776, -618],
    [741, -636],
    [705, -660],
    [661, -685],
    [622, -700],
    [590, -713],
    [579, -723],
    [553, -750],
    [528, -781],
    [496, -814],
    [475, -838],
    [453, -861],
    [440, -879],
    [427, -903],
    [397, -965],
    [388, -979],
  ] as ReadonlyArray<readonly [number, number]>,
  lane: [
    [590, -713],
    [562, -696],
    [505, -661],
    [459, -630],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Broken yellow lines down both edges, and white down the lane. How far
   *  each is from the middle, how wide, how long, and the gap after it. The
   *  first road is 3.2 to its edge. */
  yellow: {out: 2.85, wide: 0.12, dash: 1.6, gap: 2.2, color: 0xd9b23c},
  white: {out: 0, wide: 0.12, dash: 2, gap: 3, color: 0xe4e4de},
  /** Lamps at the back of the path: how far along the road, and how far off
   *  the middle of it. */
  lamps: {
    at: [160, 200, 243, 285, 325, 362, 402, 436, 470],
    off: 5.35,
    tall: 8,
    arm: 0.8,
  },
  /** The Co-op's shop: a front stood up before the gable of the shed. Its two
   *  ends from left to right, how tall, and the dark band along the top. */
  shop: {
    left: [472.6, -812.2] as const,
    right: [456, -828.7] as const,
    tall: 8.5,
    band: 1.5,
    deep: 0.5,
    /** How far back the panels go along the side by the garden centre. */
    side: 12,
    glass: 3.7,
    /** Its board on the pales of the yard. */
    board: [450.2, -857.1] as const,
    colors: {
      white: 0xe4e6e6,
      band: 0x474e55,
      frame: 0x6a737a,
    },
  },
  /** The garden centre: two round roofs of plastic side by side. */
  tunnels: {
    start: [474.3, -800.2] as const,
    along: [-0.7071, 0.7071] as const,
    across: [-0.7071, -0.7071] as const,
    count: 2,
    wide: 4.9,
    long: 32,
    wall: 2.4,
    rise: 1.5,
    skin: 0xc3cbc6,
    mesh: 0x2c6b4c,
  },
  /** The tall sign on the corner, and what grows round it. */
  totem: {
    at: [487.2, -816.4] as const,
    wide: 1.7,
    tall: 5.2,
    deep: 0.3,
    rock: [488.4, -811.8] as const,
  },
  /** The barn end on to the road, its tin gone grey: its outline as two
   *  blocks, each with a start, the way the ridge goes, and wide and long. */
  barn: {
    front: [541.9, -771.9] as const,
    back: [557, -785.2] as const,
    wide: 7.2,
    eave: 4.3,
    ridge: 6.3,
    foot: 1.3,
    tin: 0x6b767c,
    rust: 0x8a5f48,
    base: 0x596670,
  },
  /** The low yellow one along the road, with a roof of rust. */
  lean: {
    left: [546.6, -764.6] as const,
    right: [557.2, -753.4] as const,
    deep: 4,
    front: 2.5,
    back: 3.2,
    wall: 0xecd08c,
    rust: 0x9a5236,
  },
  /** The yellow wall across the yard gate, and posts where it stops. */
  yard: [
    [522.6, -790.6],
    [532.6, -799.6],
  ] as ReadonlyArray<readonly [number, number]>,
  /** The barn with a round roof. */
  round: {
    from: [527.5, -805] as const,
    to: [536.5, -794.5] as const,
    deep: 12,
    wall: 3.2,
    rise: 2.4,
    tin: 0x5c6a50,
    rust: 0x7c5a42,
  },
  /** A steel frame with nothing on it yet: a corner, along, across. */
  frame: {
    corner: [560, -901] as const,
    along: [578, -878] as const,
    across: [542, -886] as const,
    bays: 6,
    tall: 5.2,
    ridge: 7,
    steel: 0x7b6a5c,
  },
  /** The farmhouse's corner stones: its gable to the road, left and right, how
   *  far up they go. */
  house: {
    left: [562, -751.3] as const,
    right: [567, -745.9] as const,
    tall: 5.2,
    blue: 0x2f3a4c,
  },
  /** The room that looks out over the yard from the side of the mill. */
  lookout: {
    left: [752, -608.4] as const,
    right: [741, -598.3] as const,
    at: 5.5,
    wide: 5.5,
    out: 2.2,
    low: 7.6,
    tall: 2.4,
  },
  /** x, z, size, shape and tint: 0 is a round tree, 3 a cypress, 4 a bush. */
  trees: [
    // In front of the mill, one trunk after another.
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(
      k =>
        [
          807 - k * 5.2,
          -590.6 - k * 3.05,
          1.05 + (k % 3) * 0.12,
          3,
          0,
        ] as const,
    ),
    // Behind the farmhouse.
    [588, -731, 1.35, 3, 0x3c5236],
    [596, -724, 1.25, 3, 0x3c5236],
    [590, -742, 1.3, 0, 0],
    [602, -732, 1.2, 0, 0],
    [579, -741, 0.9, 3, 0x3c5236],
    // Inside the pillars by the plastics works.
    [545, -748, 0.75, 0, 0],
    [539, -755, 0.8, 0, 0],
    [533, -762, 0.75, 0, 0],
    [527, -769, 0.8, 0, 0],
    [521, -776, 0.75, 0, 0],
    [513, -784, 0.7, 0, 0],
    [504, -790, 0.6, 0, 0x8a7a35],
    [494, -791, 0.6, 0, 0x8a7a35],
    // Where the lane goes off.
    [577, -711, 0.6, 4, 0x8a8a35],
    [571, -716, 0.65, 0, 0x8a7a35],
    // The big one on its own ring of grass, down the lane.
    [469, -626, 1.15, 0, 0],
    // By the drive of the bungalow across from the yard.
    [482, -851, 1.4, 3, 0],
    // Round the tall sign.
    [484.8, -817.6, 0.55, 4, 0],
    [489, -813.6, 0.6, 4, 0],
    [486.8, -819.6, 0.5, 4, 0x6f8a3c],
    [490.6, -811, 0.45, 4, 0x6f8a3c],
    // At the corner of Cluain Mara.
    [437, -862, 0.85, 3, 0x4c6a38],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
};

/** The name on the gable of the national school on the Ardbrack road, and the
 *  rest of what is on the old schoolhouse: world/summercove.ts. */
export const SUMMERCOVE = {
  /** Its yard is as level as a table, dug out of the hill at the top and
   *  banked up over the road at the bottom; and so is the garden under it.
   *  Each is a ring, how high, and how far out the ground is as it was. */
  level: [
    {
      ring: [
        [1331, 289],
        [1336, 285],
        [1351.5, 274],
        [1364, 266],
        [1378, 265.5],
        [1390, 270],
        [1386, 279],
        [1380.5, 288],
        [1374, 294],
        [1364, 298],
        [1355, 300],
        [1350, 303],
        [1344, 301],
      ],
      height: 49.3,
      ease: 4.5,
    },
    {
      ring: [
        [1357, 307],
        [1370, 305],
        [1366, 311],
        [1361, 313],
      ],
      height: 46.6,
      ease: 3.5,
    },
  ] as ReadonlyArray<{
    ring: ReadonlyArray<readonly [number, number]>;
    height: number;
    ease: number;
  }>,
  /** The steps up from the path to the yard, from their foot to their head:
   *  how wide, how many, and the orange on the edge of each. */
  steps: {
    from: [1381.6, 292.9] as const,
    to: [1378.72, 291.1] as const,
    wide: 3.4,
    count: 8,
    edge: 0xe08a4a,
  },
  /** What grows on the bank down to the High Road: see FARM_LANE.trees. */
  trees: [
    [1331, 294, 1, 4, 0],
    [1334, 297.5, 0.8, 0, 0],
    [1336.5, 300, 1.1, 4, 0],
    [1340, 303, 0.85, 0, 0],
    [1343, 306, 1.1, 4, 0],
    [1346.5, 308.5, 0.75, 0, 0],
    [1350, 311, 1, 4, 0],
    [1354, 315, 0.9, 4, 0],
    [1358, 320, 0.7, 0, 0],
    // The birch in the garden.
    [1364, 317, 0.6, 0, 0],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  /** Two gates, standing open: each from its hinge to its far end. */
  gates: [
    [
      [1389.3, 276.3],
      [1386.2, 274.8],
    ],
    [
      [1386.9, 281.2],
      [1383.8, 279.7],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** Rails along the edge of the yard over the bank. */
  rails: [
    [
      [1385.4, 283],
      [1378.8, 288.4],
    ],
    [
      [1376.4, 292.2],
      [1374.6, 293.4],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** Flags by the steps: x, z and what is on each. */
  flags: [
    [1378.8, 295.3, "#e2662c"],
    [1378, 296.9, "#2e8b57"],
    [1377.2, 298.5, "#2546a0"],
    [1376.4, 300.1, "#eceadc"],
  ] as ReadonlyArray<readonly [number, number, string]>,
  /** Its gable to the road, left and right for somebody looking at it, and
   *  the height of its floor (the same as in the survey). */
  left: [1370.5, 288.2] as const,
  right: [1369.5, 281.8] as const,
  floor: 49.3,
  /** Heights off the ground, and sizes, metres. Measured from the road. */
  crest: {up: 4.62, wide: 0.62},
  lines: {up: 3.86, wide: 2.5, tall: 0.86},
  slit: {up: 6, wide: 0.12, tall: 0.55},
  /** On the ridge, so far back from the gable, and how high the ridge is. */
  chimney: {back: 3.2, ridge: 7.6, tall: 1.25},
  office: {in: 0.5, up: 1.5, wide: 0.5, tall: 0.36},
  blue: "#1f4fae",
  /** Four tall narrow windows down the side, along it from the gable. */
  windows: {at: [2.4, 5.2, 8, 10.8], sill: 1.1, wide: 1, tall: 2.1},
};

/** What else is along the Eastern Road from the fork by the park up to
 *  Featherbed Lane, walked in Street View (October 2025) and measured from
 *  overhead: see world/easternRoad.ts. Metres. */
export const EASTERN_KERB = {
  /** The middle of the road, as the map has it. */
  way: [
    [118.6, 18.3],
    [132.6, 16.8],
    [147.2, 14.7],
    [164.2, 12.3],
    [194.2, 7.7],
    [212.1, 3.9],
    [220.1, 2.3],
    [247.9, -5.8],
    [262.1, -11.6],
    [271.6, -16.1],
    [281.2, -21.8],
    [306.1, -39.4],
    [331.2, -60.3],
    [343.9, -71.1],
    [353.9, -79.8],
    [369.8, -95.5],
    [373, -98.5],
    [392.9, -117.2],
    [404.5, -127.2],
  ] as ReadonlyArray<readonly [number, number]>,
  /** The stone posts at the fork, where they are on the road and how far apart;
   *  the low wall they stand on; and the bars between, in red and black. */
  posts: {
    from: [138.5, 15.9] as const,
    to: [168, 11.8] as const,
    every: 3.3,
    wide: 0.62,
    tall: 0.95,
    wall: 0.35,
    bars: [0.5, 0.78],
    bar: 0.045,
    band: 0.42,
    /** A trough of flowers in every other gap. */
    trough: {long: 1.5, deep: 0.3, high: 0.24, color: 0x24463a},
  },
  /** Stone blocks with baskets of flowers, on the capped wall. */
  baskets: {
    from: [206, 5.2] as const,
    to: [226.5, 0.5] as const,
    every: 6.8,
    wide: 0.6,
    tall: 1.05,
  },
  red: 0xb3222a,
  black: 0x1b1c1e,
  stone: 0x8b867a,
  cap: 0x9a968b,
  white: 0xe6e5df,
  steel: 0x8e9498,
  /** Laid in the yards off it: loose stones, and tarmac. */
  stones: 0x8f8b84,
  tarmac: 0x6f6d69,
  /** Ground that somebody has levelled, where the survey has one slope from
   *  the kerb up: under Collins Terrace, which is on a shelf well back from
   *  the road, and under the filling station, which is dug into the hill. */
  shelves: [
    {
      ring: [
        [361, -109.5],
        [382.5, -127.6],
        [395, -138],
        [410, -151],
        [400, -156],
        [386, -152],
        [370, -138],
        [356, -118],
      ],
      height: 20.7,
    },
    {
      ring: [
        [529.6, -223.5],
        [541, -224.5],
        [556, -230],
        [563, -234],
        [563, -242],
        [547.5, -241],
        [528, -233.5],
      ],
      height: 21.85,
    },
  ] as ReadonlyArray<{
    ring: ReadonlyArray<readonly [number, number]>;
    height: number;
  }>,
  /** The brick steps up to it: along the back of the path, then in. From the
   *  one end to the other as you face them; how high the wall is and how low
   *  it starts; and the plate with the name. */
  climb: {
    left: [377.7, -109.9] as const,
    right: [382.9, -114.8] as const,
    tall: 2.45,
    starts: 1.1,
    flat: 4.1,
    deep: 1.35,
    brick: 0x8d6650,
    step: 0x8a867d,
    plate: 0x3f7fb0,
  },
  /** Hedges between the gardens of the terrace, down from the houses toward
   *  the road: the two ends of a row of fronts, how many houses are in it, how
   *  far the gardens come, and how high the wall across the end is. */
  gardens: {
    tall: 0.95,
    thick: 0.45,
    wall: 0x9b978c,
    rows: [
      {from: [402.9, -161.7], to: [428, -176.4], houses: 6, deep: 13, end: 0},
      {from: [430.7, -180.6], to: [464.5, -200.2], houses: 8, deep: 5, end: 1},
      {from: [467.9, -200.3], to: [493.4, -215], houses: 6, deep: 9, end: 0},
      {from: [496.8, -214.1], to: [522.4, -228.7], houses: 6, deep: 9, end: 0},
    ] as ReadonlyArray<{
      from: readonly [number, number];
      to: readonly [number, number];
      houses: number;
      deep: number;
      end: number;
    }>,
  },
  /** The big round bush at the back of the parking place, and how big. */
  bush: [460.5, -183.6, 2.1] as const,
  /** Walls that are not along the road but turn in from it. */
  walls: [
    // The white one at the drive beside the blue-grey house.
    {
      line: [
        [214.6, -4.2],
        [214.9, -2.6],
        [215.4, -1.6],
        [216.6, -1.6],
      ],
      tall: 1.25,
      face: "white",
      hedge: 0,
    },
    // To each side of the gate of the blue house.
    {
      line: [
        [266.6, -10],
        [268.9, -8.4],
        [270.6, -6.8],
        [271.6, -5.2],
      ],
      tall: 1.9,
      face: "rubble",
      hedge: 0,
    },
    {
      line: [
        [277.6, -9.4],
        [279, -13],
        [281.4, -16.8],
        [284.2, -19.6],
        [287.4, -22.2],
      ],
      tall: 1.9,
      face: "rubble",
      hedge: 0.9,
    },
    // In front of the bungalow: a hedge on stones, then its yard, then white.
    {
      line: [
        [357.1, -76],
        [358.7, -77.6],
        [360.2, -79.1],
      ],
      tall: 0.5,
      face: "rubble",
      hedge: 0.75,
    },
    {
      line: [
        [365.4, -83.8],
        [367.6, -86.2],
        [369.4, -88.2],
      ],
      tall: 1.05,
      face: "white",
      hedge: 0,
    },
    // Ochre, bending round into Featherbed Lane.
    {
      line: [
        [357, -90.2],
        [358.6, -91.7],
        [359.4, -93],
        [359.5, -94.2],
        [358.7, -95.4],
        [356.2, -97.1],
        [352, -99],
      ],
      tall: 2.1,
      face: "ochre",
      hedge: 0.5,
    },
    // Round the back of the parking place under the terrace.
    {
      line: [
        [443.4, -166],
        [444.6, -169],
        [445.8, -173],
        [447.6, -177],
        [450.2, -180.8],
        [453.8, -184.2],
        [458, -186.8],
        [462.4, -188.2],
        [466.8, -187.8],
        [470.2, -185.4],
      ],
      tall: 0.5,
      face: "rubble",
      hedge: 1.5,
    },
  ] as ReadonlyArray<{
    line: ReadonlyArray<readonly [number, number]>;
    tall: number;
    face: "white" | "rubble" | "ochre";
    hedge: number;
  }>,
  ochre: 0xd2ab63,
  /** Square posts: x, z, how tall, how wide, and the colour. */
  piers: [
    [214.5, -4.6, 1.75, 0.45, 0xe6e5df],
    [207.6, -0.4, 1.5, 0.4, 0x5f7390],
    [271.7, -4.8, 2.1, 0.6, 0x3fa9c9],
    [277.4, -9, 2.1, 0.6, 0x3fa9c9],
    [365.1, -83.4, 1.5, 0.5, 0xe6e5df],
    [320.6, -45.9, 1.7, 0.45, 0xe0dfd8],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  /** Iron gates: the little one beside the blue-grey house, and the two leaves
   *  at the blue one, which stand open. */
  gates: [
    [
      [205.4, 0],
      [207.4, -0.4],
    ],
    [
      [272, -4.6],
      [274, -1.8],
    ],
    [
      [277.6, -8.7],
      [279.6, -6],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  gate: 1.6,
  /** Perryville's yard gates, of black boards. */
  boards: {
    from: [137.4, 16] as const,
    to: [141.2, 15.5] as const,
    tall: 1.75,
    thick: 0.08,
    color: 0x1f2022,
  },
  /** At the foot of the steps: the rail along the kerb, on the edge of the
   *  path, that stops anybody running out; and the two white boards. */
  rail: {
    from: [256.5, -9.3] as const,
    to: [265.5, -13.4] as const,
    in: 0.3,
    tall: 1.05,
    every: 0.16,
    perRail: 7,
  },
  whites: [
    [
      [258.9, -16.1],
      [259.5, -18.2],
    ],
    [
      [262.9, -17.8],
      [263.6, -19.8],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** Loose stone and tarmac laid in from the road, as the two sides of each
   *  from one end to the other, like the drive's above. */
  chippings: [
    // Each side is under the wall on that side, or grass shows along the foot.
    [266.6, -10.2, 286.8, -22.2],
    [268.9, -8.5, 281.4, -16.9],
    [270.6, -6.9, 279, -13.1],
    [271.6, -5.2, 277.6, -9.4],
    [275, -1.4, 280, -5.6],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** In smaller pieces than the drive's: the bank folds sharply here, and grass
   *  came up through the middle of anything that lay across a fold. */
  piece: 0.3,
  /** And this much over the ground, where the sharpest fold still showed. */
  proud: 0.09,
  yard: [
    [356.3, -78.6, 357.2, -76.2],
    [359, -80.6, 361.6, -72.6],
    [361.4, -82.8, 365.2, -76],
    [364.2, -85.6, 370, -78.6],
    [367.4, -88.9, 371.4, -81.2],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** Telegraph poles: x, z, and whether there is a street light on it, over
   *  the road. */
  poles: [
    [136.6, 20.4, true],
    [217, -6.2, false],
    [243.5, -0.4, false],
    [260.1, -21.8, false],
    [291.5, -36.9, true],
    [322, -60.6, true],
    [346.4, -80.2, true],
    [372.1, -91.9, false],
    [416, -144.1, false],
    [442.7, -165.8, true],
    [471.8, -185.3, false],
    [553.2, -226.6, true],
  ] as ReadonlyArray<readonly [number, number, boolean]>,
  pole: {tall: 8.2, foot: 0.15, head: 0.1, color: 0x6b5646, arm: 1.5},
  /** Painted on the road: what, where, and the way somebody reading it is
   *  going, as a heading. Letters are drawn out along the road, as they are
   *  read from low down. */
  painted: [
    {what: "slow", at: [142.5, 13.7], facing: 82, wide: 2.1, long: 2.6},
    {what: "fifty", at: [146.4, 13.1], facing: 82, wide: 1.5, long: 2.6},
    {what: "slow", at: [152.5, 15.7], facing: 262, wide: 2.1, long: 2.6},
    {what: "slow", at: [362.3, -100.6], facing: 115.5, wide: 1.9, long: 2.6},
  ] as ReadonlyArray<{
    what: "slow" | "fifty";
    at: readonly [number, number];
    facing: number;
    wide: number;
    long: number;
  }>,
  /** The yellow bars across the lane before the first of them: along the road
   *  from here, so many, so far apart. */
  bars: {
    from: [136, 16.4] as const,
    to: [140.4, 15.8] as const,
    every: 1,
    thick: 0.13,
    in: 0.65,
  },
  /** Where Featherbed Lane gives way: across the half of it that comes down,
   *  and up the middle. */
  give: [
    {from: [365.3, -97.6] as const, to: [366.9, -99.2] as const, thick: 0.25},
    {from: [365.3, -97.6] as const, to: [356.6, -101.8] as const, thick: 0.12},
  ],
  /** The dashes along the edge of the road on the side with no path. */
  edge: {
    from: [172, 11.1] as const,
    to: [350, -76.7] as const,
    in: 0.35,
    dash: 1.5,
    gap: 3,
    thick: 0.1,
    skip: [
      [266, 288],
      [320, 352],
    ],
  },
  paint: {white: 0xd9d8d2, yellow: 0xd9b13b, proud: 0.022},
  /** Signs on posts: what, where, how high, how big, and the way it faces. */
  signs: [
    {
      what: "warning",
      at: [325.9, -62.4],
      up: 2.1,
      wide: 0.85,
      tall: 0.85,
      facing: 230,
    },
    {
      what: "lodgings",
      at: [361.4, -93.7],
      up: 2.35,
      wide: 1.25,
      tall: 0.62,
      facing: 140,
    },
  ] as ReadonlyArray<{
    what: "warning" | "lodgings";
    at: readonly [number, number];
    up: number;
    wide: number;
    tall: number;
    facing: number;
  }>,
};

/** The way in to a house on the Eastern Road: see world/easternRoad.ts. Set out
 *  from overhead and from Street View. */
export const EASTERN_ROAD = {
  /** The drive, from the road down to the yard: x, z and height. All within
   *  `flat` of it is that high, and `ease` further on it is as it was. */
  drive: [
    [346.5, -67, 12.2],
    [349.2, -61, 12.1],
    [350.6, -56, 12],
    [347.5, -50.8, 11.8],
    [342, -46, 11.5],
  ] as ReadonlyArray<readonly [number, number, number]>,
  flat: 6.5,
  ease: 6,
  /** Each with the garden on its left, going the way it is listed: how high,
   *  and its hedge, which is so far in behind it and so much higher. */
  walls: [
    {
      line: [
        [351.4, -62.6],
        [350.2, -65.2],
        [349.7, -67.4],
        [350.2, -69.4],
        [351.8, -71.4],
        [354, -73.4],
        [356.6, -75.6],
      ],
      tall: 1.15,
      hedge: {in: 0.65, over: 0.75, thick: 0.9},
    },
    {
      line: [
        [321.2, -46.2],
        [327.6, -51.1],
        [332.8, -55.6],
        [336.9, -59.4],
        [340.2, -61.7],
        [343.4, -62.8],
        [346.6, -62.2],
      ],
      tall: 1.1,
      hedge: {in: 0.6, over: 0.4, thick: 0.8},
    },
  ] as ReadonlyArray<{
    line: ReadonlyArray<readonly [number, number]>;
    tall: number;
    hedge: {in: number; over: number; thick: number};
  }>,
  /** What is laid there, as the two sides of it from one end to the other: the
   *  tarmac in front of the walls, going up the road, and the chippings inside
   *  the gate, going down to the yard. */
  tarmac: [
    [323.2, -49.2, 321.4, -46.5],
    [328.6, -53.7, 327.8, -51.4],
    [333.3, -57.4, 333, -55.9],
    [337, -60.7, 337, -59.7],
    [340.4, -63.7, 340.3, -62],
    [343.6, -66.4, 343.4, -63],
    [346.1, -68.6, 346.9, -62.3],
    [347.6, -69.9, 351.4, -62.8],
    [348.6, -70.8, 350.1, -65.2],
    [349.6, -71.7, 349.7, -68],
    [351.4, -73.2, 350.4, -69.9],
    [355.2, -76.5, 354.5, -74],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  chippings: [
    [346.9, -62.3, 351.4, -62.8],
    [347, -59.5, 352.9, -59.3],
    [346.6, -56.5, 353.2, -56],
    [343, -54.5, 351.2, -52],
    [338.5, -51.5, 347.8, -48.6],
    [335.5, -49, 343.8, -45.6],
    [332.5, -45.5, 340.5, -39.5],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  colors: {tarmac: 0x77746f, chippings: 0xa8978a},
  /** So far over the ground, metres, and in pieces no bigger than this. */
  proud: 0.05,
  piece: 0.8,
  thick: 0.26,
  white: 0xdcdad2,
  coping: 0xb9b6ac,
  piers: [
    [351.5, -62.4],
    [346.9, -62],
    [356.8, -75.8],
  ] as ReadonlyArray<readonly [number, number]>,
  pier: {wide: 0.42, tall: 1.45, cap: 0.14},
  leaves: [
    [
      [351.6, -62.1],
      [352.4, -59.9],
    ],
    [
      [346.8, -61.7],
      [346.4, -59.4],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  gate: 1.35,
};

/** The gate of the farm on Compass Hill, and the barn behind it: see
 *  world/farmGate.ts. Set out from the spot its photograph was taken. */
export const FARM_GATE = {
  gate: [
    [-161.4, 431],
    [-165.2, 434],
  ] as const,
  gateTall: 2,
  board: 0.14,
  wood: 0x4a2f26,
  steel: 0x2b2a2a,
  /** Left of it and right, each from the road in to the gate. */
  walls: [
    [
      [-165.8, 402],
      [-168.6, 412],
      [-169.6, 418],
      [-168.8, 421.8],
      [-166.8, 425.2],
      [-164.2, 428.3],
      [-161.3, 430.9],
    ],
    [
      [-165.3, 434.1],
      [-167.6, 435],
      [-170.6, 435.2],
      [-173.6, 434.6],
      [-175.6, 436.4],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  tall: 2.15,
  thick: 0.5,
  stone: 0xa3a39e,
  /** A name on each wall: x and z, and which way it faces. */
  plates: [
    [-165.75, 427, -0.77, 0.64],
    [-169.6, 434.85, -0.05, -1],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  slate: 0x4c5661,
  gravel: 0x5d5c5b,
  apron: [
    [-170.6, 419.5],
    [-174.8, 432.5],
  ] as const,
  /** The middle of the barn from end to end, and across it. */
  barn: {
    along: [
      [-148, 449],
      [-125, 444],
    ] as const,
    wide: 18.4,
    eave: 3.4,
    rise: 3.4,
    color: 0x8f989c,
    wall: 0x7f878a,
    door: 0x5c6468,
  },
};

/** The tennis court below the Friary as it was in the 1980s: see
 *  world/friaryCourt.ts. Its outline is off the satellite picture, moved to
 *  sit against the map's own line for Catholic Walk. Metres. */
export const FRIARY_COURT = {
  /** The middles of its walls: north-west, north-east, south-east and
   *  south-west corners. */
  ring: [
    [-160.2, -266.4],
    [-132.6, -280],
    [-121, -264],
    [-160, -250.5],
  ] as const,
  /** Height above the sea: level with the ground at the foot of the steps,
   *  which is 3 m below the Walk. */
  floor: 27.95,
  /** The top of the wall at each of those corners. It stands 2.3 m over the
   *  Walk, measured in Street View. */
  tops: [33.4, 33.5, 31.1, 31] as const,
  thick: 0.6,
  /** How far the ground is cut away under the walls beside the steps. */
  under: 0.75,
  stone: 0x8f897d,
  lintel: 0x8e897e,
  concrete: 0xb4afa3,
  /** Poured in this many bays, along and across. */
  bays: [10, 5] as const,
  middle: [-141.9, -265.1] as const,
  lie: [0.92, -0.392] as const,
  /** Half the lengths and widths the rules give, and the width of a line. */
  court: {long: 11.885, wide: 5.485, singles: 4.115, service: 6.4, line: 0.05},
  lines: 0xf0eee6,
  net: {
    half: 6.4,
    ends: 1.07,
    middle: 0.914,
    mesh: 0.11,
    cord: 0x20231f,
    post: 0x2f4a36,
  },
  /** Down the outside of the west wall, from the Walk to the landing. */
  steps: {
    line: [
      [-166.4, -262.7],
      [-165.2, -258.8],
      [-162.9, -256],
      [-161.4, -253.3],
    ] as ReadonlyArray<readonly [number, number]>,
    half: 0.65,
    count: 19,
    /** The slab at the top of them, from there back to the road. */
    slab: 0.8,
    /** Thick enough to cover where the ground is cut, which is not exact. */
    wall: 0.6,
    guard: 0.9,
    tread: 0xa39e92,
    riser: 0x8c877c,
  },
  landing: [
    [-162.1, -253.3],
    [-160.1, -253.3],
    [-160.1, -251],
    [-162.1, -251],
  ] as const,
  /** Where in the west wall the gate is, as shares of it from the north. */
  gate: {
    along: [0.855, 0.925] as const,
    tall: 1.95,
    sheet: 0.75,
    /** How far it stands open, radians. */
    open: 0.5,
    rust: 0x6e432c,
    paint: 0x4d5b4a,
  },
  /** The strawberries along the north wall. */
  berries: {
    bed: 0.75,
    ends: 1.2,
    every: 0.34,
    size: 0.19,
    stalks: 11,
    fruit: 5,
    soil: 0x4c3a2a,
    leaf: 0x4c8a35,
    red: 0xc91f25,
  },
};

/** The Friary church, and the forecourt before it: see
 *  world/friaryChurch.ts. Metres; heights are worked out from Street View,
 *  against the width of the front on the map. */
export const FRIARY = {
  /** The middle of the foot of the front, and the way in from it. */
  middle: [-188, -265.5] as const,
  back: [-0.569, -0.822] as const,
  nave: {
    half: 6.1,
    eave: 9.6,
    ridge: 12.3,
    windows: {at: [3.6, 7.9, 12.2], sill: 4.6, half: 0.5, tall: 4.1},
    pipes: [1.1, 10, 15.4],
  },
  /** The arms of the cross: how far in they start and stop, how far out. */
  transept: {
    from: 15.8,
    to: 25.2,
    out: 9.7,
    eave: 9.6,
    ridge: 12.9,
    window: {sill: 3.7, half: 0.68, tall: 4.2},
  },
  /** The five sides of the end, and the peak of its roof. */
  chancel: {
    ring: [
      [-6, 25],
      [-6, 28.6],
      [-2.4, 32.4],
      [2.9, 32.4],
      [6.4, 28.9],
      [6.4, 25],
    ],
    peak: [0.2, 26.4] as const,
    eave: 8.7,
    ridge: 12.2,
  },
  porch: {
    from: 0.9,
    long: 4.7,
    wide: 3.3,
    tall: 3.9,
    door: {half: 0.72, tall: 2.95},
  },
  gable: {
    deep: 0.75,
    shoulder: 10.7,
    top: 12.9,
    /** Half the flat bit in the middle, under the tall pinnacle. */
    flat: 0.75,
    pier: 1.15,
    course: 4.8,
    lancets: [
      [-2.2, 3.9],
      [0, 4.75],
      [2.2, 3.9],
    ] as ReadonlyArray<readonly [number, number]>,
    lancetHalf: 0.5,
    door: {half: 0.95, tall: 4.1, leaf: 2.55},
  },
  stone: 0x9d9c98,
  dressed: 0xaaa9a3,
  recess: 0x4e4f4e,
  render: 0xe6e2d6,
  slate: 0x585a5d,
  ridge: 0x4d4541,
  glassLead: 0x7f8588,
  door: 0x6e1f1b,
  pipe: 0x1f1f20,
  apron: {half: 7.6, deep: 3.4, color: 0x8f8c86},
  white: 0xecebe5,
  whiteWall: [
    [-175.5, -278.3],
    [-170, -278.2],
    [-165.8, -275.6],
    [-162, -273.2],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Roughcast, from there along the lane to the friars' own gate. */
  gardenWall: [
    [-162, -273.2],
    [-143.2, -281.9],
    [-135.5, -285.9],
    [-136.3, -291],
  ] as ReadonlyArray<readonly [number, number]>,
  cement: 0xb3ada0,
  bell: [-172.6, -281.6] as const,
  green: 0x1f6b45,
  grotto: {
    at: [-171.3, -256.2] as const,
    /** Toward the church door. */
    faces: [-16, -9] as const,
    wide: 2.1,
    tall: 4,
    stones: 150,
    rock: 0x857f74,
    rails: [
      [-168.9, -261.5],
      [-175.4, -258.4],
      [-181.6, -255.5],
    ] as ReadonlyArray<readonly [number, number]>,
  },
  /** The pollards down both sides of Carmel Avenue. */
  limes: {
    road: [
      [-185, -258],
      [-150, -199],
      [-133, -171],
    ] as ReadonlyArray<readonly [number, number]>,
    first: 9,
    every: 6.2,
    off: 4.6,
    trunk: 3,
    bark: 0x6d6252,
  },
};

/** What stands round the two schools: see world/schoolGrounds.ts. Placed off
 *  the satellite picture. */
/**
 * Kinsale GAA's new grounds: see world/gaaGrounds.ts. Metres, east and south
 * of the middle of town. `run` is the way a pitch's long side lies, and
 * `half` is half its length and half its width.
 */
/** Rathbeg, off the Bandon Road: six houses to one design, in metres. See
 *  world/rathbeg.ts, which has the measurements of the house itself. */
export const RATHBEG = {
  /** The front corners of each, left and right as seen from the road, from
   *  the east end; and what colour its windows are, where not the usual. */
  houses: [
    {left: [-585.7, -498.1], right: [-567.6, -504.2]},
    {left: [-611.5, -488.4], right: [-593.6, -495.0]},
    {left: [-636.0, -478.5], right: [-618.1, -485.1]},
    {left: [-660.3, -468.9], right: [-642.5, -476.0]},
    {left: [-684.6, -459.5], right: [-666.9, -466.6]},
    {left: [-710.5, -448.3], right: [-692.7, -455.4], frames: 0x3a3e42},
  ] as ReadonlyArray<{
    left: readonly [number, number];
    right: readonly [number, number];
    frames?: number;
  }>,
  garages: [
    [
      [-594.9, -512.5],
      [-590.3, -514.0],
    ],
    [
      [-620.1, -501.3],
      [-615.5, -502.7],
    ],
    [
      [-644.7, -491.5],
      [-640.2, -493.0],
    ],
    [
      [-669.2, -479.7],
      [-664.7, -481.3],
    ],
    [
      [-694.9, -466.2],
      [-690.4, -468.0],
    ],
    [
      [-721.8, -451.9],
      [-717.7, -454.4],
    ],
  ] as ReadonlyArray<
    readonly [readonly [number, number], readonly [number, number]]
  >,
  stone: 0xa39b8c,
  brick: 0xb0593f,
  slate: 0x6a6b6b,
  clay: 0xb4623c,
  cream: 0xe6dcc4,
  timber: 0xa8682f,
  fascia: 0x343a42,
  steel: 0x99a2ab,
  /** The road, and how far from its middle the front walls are: half of it,
   *  and the footpath (STREETS.footpaths). */
  road: [
    [-571.8, -474.9],
    [-726, -418.4],
  ] as const,
  wall: 4.9,
  /** The front of each plot: from where to where along the house, the gap for
   *  the drive, and how far apart the piers are. */
  plot: {
    from: -5.5,
    to: 21.1,
    gap: [-4.1, 0.1] as const,
    piers: 5.25,
  },
  /** The house at the corner of Ardcarrig, seen from the road: the foot of its
   *  gable, left and right, and of the part beside that. */
  corner: {
    gable: [
      [-680, -350.7],
      [-674.6, -354.7],
    ] as const,
    wing: [
      [-686, -349.2],
      [-681.5, -352.8],
    ] as const,
  },
  /** The row of cypresses behind them all. */
  cypress: {
    line: [
      [-722, -466],
      [-650, -500.5],
      [-574, -533],
    ] as ReadonlyArray<readonly [number, number]>,
    every: 1.7,
    tall: 1.7,
    color: 0x3f6030,
  },
};

/** Kinsale AFC's ground over the road from Charles Fort, in metres: see
 *  world/maddenPark.ts. From Street View and the air. */
export const MADDEN = {
  /** Each pitch: its middle, the way its long side runs, half its sizes to
   *  the outside of the lines. */
  pitches: [
    {at: [1756.4, 852.9], run: [0.695, 0.719], half: [47.5, 28]},
    {at: [1799.2, 795.2], run: [0.673, 0.74], half: [46.5, 30]},
  ] as ReadonlyArray<{
    at: readonly [number, number];
    run: readonly [number, number];
    half: readonly [number, number];
  }>,
  /** Half the width of a goal, its height, and how far back its net goes. */
  goal: [3.66, 2.44, 1.8] as const,
  line: 0.12,
  /** The front of the clubhouse, that looks at the pitch, left end first;
   *  how far back it goes; and its height at the front and at the back. */
  club: {
    left: [1811.7, 852] as const,
    right: [1822.2, 864.7] as const,
    deep: 25.2,
    tall: [4.1, 3.5] as const,
    metal: 0x747b80,
    trim: 0x2b2e31,
  },
  /** The blue cabins by the top gate: the same, for their long side. */
  cabins: {
    left: [1793.7, 733.9] as const,
    right: [1806.2, 749.2] as const,
    deep: 6.6,
    tall: 2.7,
    blue: 0x2f55a4,
  },
  /** Shelters for the teams, their backs to the other pitch. */
  dugouts: [
    [1778, 822.7],
    [1787.5, 832.6],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Lamp posts round the car park, and how tall. */
  lamps: [
    [1822.5, 876],
    [1831.5, 891.5],
    [1840, 906.8],
    [1852.5, 862],
    [1862.2, 879.5],
    [1859.2, 899],
  ] as ReadonlyArray<readonly [number, number]>,
  lampTall: 5.2,
  /** Dark rails with white balls along them, down one side of it. */
  rail: [
    [1819.6, 870.5],
    [1830.2, 889],
    [1840.6, 907],
    [1848, 904.2],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Sleepers in a row down the middle, to park against. */
  sleepers: [1838.5, 868, 1850, 889] as const,
  gates: [
    [1849, 903.4],
    [1857.4, 903.4],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Wire on posts round the ends of the pitches. */
  wire: [
    [
      [1769.5, 911.5],
      [1814.5, 869.5],
    ],
    [
      [1808.5, 855],
      [1746, 789],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** Advertising boards along the top touchline. */
  boards: [1801, 741, 1858, 803.7] as const,
  /** Solar panels in the next field: a corner, the way each row runs, how
   *  long it is, how many rows and how far between them. */
  solar: {
    at: [1873.8, 893.2] as const,
    run: [0.742, -0.671] as const,
    long: 29,
    rows: 4,
    gap: 2.6,
  },
};

export const GAA = {
  middle: [-1155, -550] as const,
  reach: 330,
  /** Level this far past the edge of each pitch, and then a bank this wide. */
  level: 4,
  bank: 9,
  pitches: [
    {at: [-1018.2, -565.3], run: [0.9397, -0.342], half: [68.5, 42]},
    {at: [-1137, -534], run: [0.342, 0.9397], half: [68.5, 42]},
    {at: [-1290, -556], run: [0.9397, -0.342], half: [65, 39]},
    {at: [-1250, -465], run: [0.9397, -0.342], half: [65, 39]},
  ] as ReadonlyArray<{
    at: readonly [number, number];
    run: readonly [number, number];
    half: readonly [number, number];
  }>,
  astro: {
    at: [-1182.3, -625.3] as const,
    run: [0.921, -0.39] as const,
    half: [46, 17] as const,
  },
  /** The strip the buildings stand on, north of the first pitch. Everything
   *  after it is measured along and across this. */
  club: {
    at: [-1041.9, -621.6] as const,
    run: [0.9397, -0.342] as const,
    half: [55, 9] as const,
  },
  /** The car park behind it, and how far down. */
  park: {
    at: [-1062.1, -641.9] as const,
    run: [0.9397, -0.342] as const,
    half: [39, 8] as const,
    down: 1.4,
  },
  turf: 0x5f9440,
  astroTurf: 0x2f6e44,
  /** Goalposts, metres tall. */
  posts: 8,
  /** Which pitch is lit, and how tall the lights are there and at the
   *  astroturf: 21 metres, and between 12 and 18. */
  lit: 1,
  lights: [21, 15] as const,
  net: {tall: 12, half: 16, behind: 3, cord: 1, color: 0x2e3a34},
  fence: {tall: 3, post: 3, mesh: 0.3, color: 0x2f5a42},
  /** Each window: along the front, up from the floor, wide, tall, lights. */
  houses: [
    // The clubhouse.
    {
      u: -20,
      v: 0,
      wide: 36,
      deep: 13,
      eave: 3.4,
      ridge: 5.4,
      wall: 0xebe9e2,
      roof: 0x4b5358,
      metal: false,
      terrace: true,
      windows: [
        [-14.5, 0.9, 2, 1.3, 2],
        [-10.5, 0.9, 2, 1.3, 2],
        [-6.5, 0.05, 1.1, 2.2, 1],
        [0, 0.1, 9, 2.5, 6],
        [7, 0.05, 1.1, 2.2, 1],
        [11, 0.9, 2, 1.3, 2],
        [15, 0.9, 2, 1.3, 2],
      ],
    },
    // The gym.
    {
      u: 13,
      v: 0,
      wide: 20,
      deep: 12,
      eave: 4,
      ridge: 5.6,
      wall: 0x27477f,
      roof: 0x4b5358,
      metal: true,
      terrace: false,
      windows: [
        [-5, 0.1, 5, 2.6, 4],
        [2, 0.05, 1.8, 2.3, 2],
        [7, 0.1, 3.5, 2.6, 3],
      ],
    },
    // The store.
    {
      u: -48,
      v: 1,
      wide: 11,
      deep: 8,
      eave: 3,
      ridge: 4,
      wall: 0x5d6a66,
      roof: 0x4b5358,
      metal: true,
      terrace: false,
      windows: [],
    },
  ] as ReadonlyArray<{
    u: number;
    v: number;
    wide: number;
    deep: number;
    eave: number;
    ridge: number;
    wall: number;
    roof: number;
    metal: boolean;
    terrace: boolean;
    windows: ReadonlyArray<readonly [number, number, number, number, number]>;
  }>,
  playground: {u: 38, v: 0},
};

export const SCHOOL_GROUNDS = {
  post: 2.6,
  /** Finer than this and it is only noise from across the yard. */
  mesh: 0.22,
  fences: [
    // Round the big yard of Scoil Naomh Eltin.
    {
      line: [
        [-451.8, 81],
        [-391.3, 83.8],
        [-392.4, 99.4],
        [-451.8, 97.8],
        [-451.8, 84],
      ],
      tall: 2.4,
      color: 0x3c5a46,
    },
    // Round the Community School's hard court.
    {
      line: [
        [-504.7, 200.7],
        [-501.8, 182.8],
        [-439.5, 196.3],
        [-445.6, 213.7],
        [-504.7, 200.7],
      ],
      tall: 3,
      color: 0x3a4046,
    },
  ] as ReadonlyArray<{
    line: ReadonlyArray<readonly [number, number]>;
    tall: number;
    color: number;
  }>,
  wall: [
    [-497, 101.4],
    [-480, 102.4],
    [-449.5, 103.6],
  ] as ReadonlyArray<readonly [number, number]>,
  /** On the flat black roof of the new classrooms, a metre and a bit each. */
  rooflights: {
    size: 1.3,
    /** Over the floor of the building. */
    up: 4.25,
    at: [
      [-443.3, 110.6],
      [-437.1, 111.1],
      [-428.0, 111.7],
      [-418.8, 112.4],
      [-406.6, 113.3],
      [-400.5, 113.7],
      [-394.4, 114.1],
      [-385.1, 115.0],
      [-434.1, 116.1],
      [-425.1, 116.9],
      [-416.1, 117.3],
      [-400.8, 118.6],
      [-391.5, 119.1],
      [-407.1, 122.6],
      [-400.9, 123.1],
      [-394.8, 123.5],
      [-385.6, 124.1],
    ] as ReadonlyArray<readonly [number, number]>,
  },
  lights: {
    at: [
      [-499, 201.6],
      [-473, 207.4],
      [-496, 183.6],
      [-470, 189.2],
      [-446, 194.4],
    ] as ReadonlyArray<readonly [number, number]>,
    lookAt: [-473, 198.4] as const,
    tall: 9,
    pole: 0x6f777b,
  },
};

/** Ponds in the fields: see world/ponds.ts. */
export const PONDS = {
  color: 0x2f4a47,
  roughness: 0.08,
  opacity: 0.93,
  /** How far past its mapped edge the water is laid, to reach the bank. */
  spread: 1.12,
};

/** The parish church in Friars Street: see world/parishChurch.ts. Metres:
 *  the plan is the map's, the heights off Street View against the doors. */
export const PARISH = {
  middle: [-219.8, -140.55] as const,
  back: [0.25, -0.968] as const,
  nave: {
    half: 8.35,
    eave: 10.4,
    ridge: 14,
    windows: {at: [3.4, 7.7, 12], sill: 2.7, half: 0.8, tall: 5.4},
  },
  /** The arms of the T. */
  cross: {
    left: -14.3,
    right: 13.3,
    from: 15.2,
    mid: 22.35,
    to: 29.5,
    eave: 9.6,
    window: {sill: 4.2, half: 0.78, tall: 3.9},
  },
  /** The priest's end, built on to the east arm. */
  vestry: {
    from: 15.9,
    deep: 6,
    to: 21.2,
    eave: 5.9,
    ridge: 8,
    windows: [14.7, 17, 19.5],
  },
  front: {
    cornice: 10.2,
    apex: 14.9,
    /** Half the bay that stands forward in the middle. */
    bay: 2.6,
    pier: 1.5,
    string: 7.5,
    mid: {sill: 4.5, half: 0.95, tall: 4.4},
    side: {u: 4.85, sill: 4.6, half: 0.72, tall: 3.7},
    block: 15.7,
    crown: 18.4,
  },
  court: {
    half: 8.8,
    /** How far in front of the church the street wall is. */
    wall: -5,
    gate: [18.6, 22.2] as const,
    flags: 0xa9a59c,
    rubble: 0x8c7a66,
    poles: [
      [10.6, 3],
      [12.8, 1.8],
      [15, 0.6],
    ] as ReadonlyArray<readonly [number, number]>,
  },
  ashlar: 0x9d9c96,
  smooth: 0xa8a69f,
  rubble: 0x827a69,
  slate: 0x5d5b5b,
  white: 0xecebe6,
  door: 0x542a20,
  iron: 0x23272b,
};

/** The grain hopper on the Town Pier, and its crane: see world/hopper.ts. In
 *  the hopper's own metres `u` is towards the water and `d` along the quay,
 *  away from the Trident. Sizes scaled off Street View. */
export const HOPPER = {
  middle: [298, 504] as const,
  along: [0.844, -0.536] as const,
  /** Half of it across the quay and along it, over the corner posts. */
  half: [2.25, 2.6] as const,
  /** The way in for a lorry: a tipper is 4 m tall at the most, and this
   *  leaves it room under the flaps. */
  bay: 4.6,
  /** Where the walls stop, the top of the rim, and how far that leans out. */
  wall: 6.75,
  rim: 7.45,
  flare: 0.75,
  /** The windbreak on the road side: half its length, how tall, how far it
   *  leans out, its bays and its rows. */
  screen: {half: 4.2, tall: 2.6, lean: 1.05, bays: 7, rows: 3},
  /** How full of grain it is, up from the ground. */
  grain: 6.35,
  plaque: "Built by Jerry O'Sullivan",
  steel: 0x4a525b,
  pale: 0x8d9194,
  dark: 0x2b3036,
} as const;

/** The crane that fills it. */
export const CRANE = {
  /** In the hopper's metres: between it and the edge of the quay, which is at
   *  8.6, and clear of the lorry's way through. */
  at: [5.1, 6.2] as const,
  boom: 23,
  /** How far out the grab hangs. As far as the middle of the hopper is from
   *  here; and the same reach the other way is the middle of a ship's hold,
   *  4 m beyond the quay wall. */
  reach: 8.03,
  /** Degrees round from over the hopper: 180 or so puts it over a ship. */
  turn: 0,
  /** The bottom of the open grab, up from the ground, clear of the rim. */
  grab: 8.7,
  orange: 0xd9481f,
  lattice: 0x3a3d40,
} as const;

/** The harbour master's on the pier: see world/harbourOffice.ts. */
export const HARBOUR_OFFICE = {
  middle: [310.35, 483.15] as const,
  into: [0.907, -0.42] as const,
  /** Half its width at the ground, and half that of the balcony round it. */
  ground: 4.25,
  balcony: 5.2,
  floor: 2.75,
  parapet: 4.05,
  eave: 5,
  peak: 6.9,
  mast: 11,
} as const;

/** The tourist office: see world/touristOffice.ts. The plan is the map's; the
 *  heights are scaled off Street View by the width of its front. */
export const TOURIST = {
  middle: [12.85, 46.45] as const,
  into: [0.604, -0.797] as const,
  /** Half its width and depth over the corner posts. */
  half: [6.14, 5.71] as const,
  /** How far the walls stand in from the posts. */
  inset: 0.75,
  eave: 2.85,
  apex: 7.4,
  /** The gable in the middle of each side. Its slope carries on down as a
   *  white timber to the foot of the corner. */
  gable: 5.65,
  sign: "Ionad F\u00e1ilte | Tourist Information Centre",
  green: 0x1f8a3f,
  bubble: 0x5cc23a,
  stone: 0x74787a,
  slate: 0x57575a,
} as const;

/** St Multose's and its churchyard: see world/multose.ts. The plan is the map's
 *  own outline; the heights are off photographs, against the tower's width on
 *  the map. Metres: `u` south of the ridge, `d` east of the west door. */
export const MULTOSE = {
  middle: [-247.17, -5.05] as const,
  east: [0.9995, 0.031] as const,
  length: 41.95,
  ridge: 11.5,
  /** Down so much for every metre out from the ridge. */
  fall: 0.695,
  aisle: {south: 9.35, end: 28.77},
  /** Half its width. */
  chancel: 5.15,
  west: {at: 0.8, sill: 4, half: 1.85, tall: 5},
  /** Where, sill, half width, height, lights, and whether they are painted. */
  southWindows: [
    [4.6, 1.3, 0.95, 2.9, 3, true],
    [19.6, 1.3, 1.15, 3.1, 3, true],
    [24.2, 1.5, 0.45, 1.1, 2, false],
  ] as ReadonlyArray<
    readonly [number, number, number, number, number, boolean]
  >,
  north: {d0: 15.7, d1: 26.9, out: 17.75, eave: 6.2, apex: 9.4},
  organ: {end: 39, out: 9.65, low: 4.2, high: 6.3},
  /** Where the south transept was joined on, and what stands of it. */
  stub: {d0: 8.7, d1: 17, apex: 9.2},
  ruin: {
    out: 17.4,
    thick: 0.8,
    eave: 5,
    pitch: 1.05,
    apex: 9.3,
    window: {half: 1, sill: 3.1, tall: 3.4},
  },
  tower: {
    /** How far north of the ridge its near side is. */
    from: 2.85,
    half: 3.6,
    under: 3.35,
    string: 18,
    upper: 3.02,
    pinnacle: 3.1,
    top: 24.7,
    horn: 0.95,
    bell: 20.4,
    lancet: 14.9,
    /** Along, height, width, height of each. */
    slits: [
      [0.2, 12.2, 0.32, 0.8],
      [-1.6, 12.6, 0.36, 0.6],
      [0.3, 9.6, 0.34, 0.6],
      [1.7, 4.4, 0.16, 1.2],
    ] as ReadonlyArray<readonly [number, number, number, number]>,
    spire: 30.2,
    spireHalf: 2.35,
  },
  stone: 0x8f8878,
  dressed: 0x9d9a90,
  slate: 0x625f68,
  door: 0x6b2620,
  brick: 0x93594a,
  lead: 0x55595c,
  iron: 0x1d2022,
  white: 0xdcdbd3,
  yard: [
    [-225.9, -34.3],
    [-243.6, -34.2],
    [-272.7, -24],
    [-280.9, -19.4],
    [-284.9, -12.8],
    [-283.7, -2.1],
    [-273.1, 18.8],
    [-268.3, 19],
    [-261.9, 25.9],
    [-257.2, 23.6],
    [-243.4, 25.1],
    [-237.9, 38.1],
    [-218, 31.1],
    [-206.2, 54.6],
    [-173, 39.8],
    [-184.4, 23.9],
    [-196.3, -8.2],
    [-207.2, -24.4],
    [-210.9, -23.3],
    [-217, -31.3],
  ] as ReadonlyArray<readonly [number, number]>,
  gate: {
    left: [-222.4, -33.1] as const,
    right: [-226.1, -34.35] as const,
    wide: 3.905,
    tall: 3.3,
    inward: [-0.32, 0.947] as const,
  },
  wall: {
    color: 0x857d6c,
    pier: 0x96938a,
    thick: 0.5,
    /** Above the churchyard; and never less than this over the street. */
    over: 0.75,
    leastOutside: 1.7,
    /** From one side of the gates right round to the other. */
    line: [
      [-226.7, -34.4],
      [-243.6, -34.2],
      [-258, -29.4],
      [-272.7, -24],
      [-280.9, -19.4],
      [-284.9, -12.8],
      [-285, -7],
      [-283.7, -2.1],
      [-273.4, 18.4],
      [-268.3, 19],
      [-261.9, 25.4],
      [-257.2, 23.6],
      [-243.4, 25.1],
      [-237.9, 38.1],
      [-218, 31.1],
      [-206.2, 54.6],
      [-173, 39.8],
      [-184.4, 23.9],
      [-196.3, -8.2],
      [-207.2, -24.4],
      [-210.9, -23.3],
      [-217, -31.3],
      [-221.8, -32.9],
    ] as ReadonlyArray<readonly [number, number]>,
    /** Between the old ground and the new. */
    between: [
      [-218, 30.4],
      [-216.4, 21.7],
      [-213, 15.4],
      [-203.5, 10.2],
    ] as ReadonlyArray<readonly [number, number]>,
  },
  yew: {at: [-265.6, -9.6] as const, tall: 8.6, wide: 7.2, color: 0x5d7a4a},
  /** Where, how big, and which shape; -1 is a bush. */
  trees: [
    [-274.5, 7, 0.55, 1],
    [-236.8, 24.5, 0.6, 0],
    [-214.8, 24, 0.5, 2],
    [-222.4, 13.5, 0.42, 1],
    [-198.8, -1.5, 0.7, 0],
    [-224.4, -28.8, 0.36, 2],
    [-219.6, -29.4, 0.95, -1],
    [-215.4, -26, 0.85, -1],
    [-237.4, -30.6, 0.9, -1],
    [-242.5, -31.2, 0.7, -1],
    [-252.5, 6.4, 0.8, -1],
    [-281, 7.6, 0.8, -1],
    [-248, 20.5, 0.6, -1],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  graves: {
    /** Feet to the east, as they are nearly all laid. */
    turn: 0.03,
    count: 185,
    old: [0x74736b, 0x807c70, 0x69696a, 0x8b8674, 0x77705c],
    fresh: [0x8f8f8b, 0xa9a79f, 0x55575a, 0xc2c0b8, 0x77756e],
    tomb: 0x7d7768,
    concrete: 0x9b988c,
    paths: [
      [
        [-224.3, -34],
        [-227.5, -30.2],
        [-234.2, -24.9],
        [-246.2, -19.3],
        [-249.2, -15],
        [-249.5, -4],
      ],
      [
        [-246.2, -19.3],
        [-262, -26.4],
      ],
    ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
    /** The vaults and box tombs: where, long, wide, tall, and coped or flat. */
    tombs: [
      [-253.4, -12.4, 3.2, 2.6, 1.05, false],
      [-253.2, -8.6, 4.2, 2.4, 0.95, true],
      [-258.4, -12.6, 3, 2.4, 0.85, false],
      [-257.6, -16.6, 3.4, 2.4, 0.8, true],
      [-270.2, -17.4, 4.4, 2.6, 0.95, true],
      [-255.2, -4, 2.6, 1.4, 0.8, false],
      [-263.4, 1.6, 3.8, 2.2, 1.1, false],
      [-258.4, 5, 3.4, 2, 1.1, false],
      [-263.8, 7.6, 4.2, 2.4, 1.3, true],
      [-256.4, 14.4, 3.2, 1.8, 0.9, false],
      [-266, 13.2, 3, 1.8, 0.9, false],
      [-243.6, 14.8, 3, 1.6, 0.9, true],
    ] as ReadonlyArray<
      readonly [number, number, number, number, number, boolean]
    >,
    railed: [-272.8, -5.6] as const,
    vault: [-253.8, 19.4] as const,
    /** The three plots with the dead of the Lusitania, May 1915. */
    lusitania: [
      [-249.4, 9.6],
      [-249.4, 11.4],
      [-249.4, 13.2],
    ] as ReadonlyArray<readonly [number, number]>,
    newer: [
      [-218, 31.1],
      [-216.4, 21.7],
      [-213, 15.4],
      [-203.5, 10.2],
      [-191.6, 4.6],
      [-184.4, 23.9],
      [-173, 39.8],
      [-206.2, 54.6],
    ] as ReadonlyArray<readonly [number, number]>,
    rowEvery: 2.7,
    along: 1.45,
    /** The one with a name to read, and somebody has brought it flowers: where
     *  it is, half its width and its height; how wide the name is on it and
     *  how high up; and the flowers. It stands by itself north of the church,
     *  just inside the wall, with its back to the bushes: `turn` is which way it
     *  faces, radians round from east to south. */
    named: {
      name: "Marvin",
      at: [-218.2, -25.5] as const,
      turn: 1.45,
      wide: 0.46,
      tall: 1.2,
      stone: 0xb9b6ac,
      letters: {wide: 0.78, tall: 0.3, up: 0.74},
      room: 1.3,
      flowers: [0xf2f0ea, 0xe8628f, 0xf0d24a, 0xd8264f],
      paper: 0xe9d9b8,
      ribbon: 0xc23a5e,
    },
  },
};

/** The seat for four that hangs from the pergola at Robin Rise: see
 *  world/gardenSwing.ts. */
export const GARDEN_SWING = {
  /** Its length, 60 cm to each of them; how high the seat is; how far in it
   *  hangs from the east end, which leaves room for it to swing back; and how
   *  far over the height of the posts the ropes are tied. */
  long: 2.4,
  high: 0.48,
  in: 1.15,
  over: 0.12,
  /** How far in front of the middle of it they sit, metres, so that their knees
   *  are over the edge and there is room to swing their feet back. */
  perch: 0.12,
  /** How far it goes each way with somebody on it, radians: about 40 cm. */
  sways: 0.2,
  /** How quickly it gets up to that; how fast it sets off, radians a second;
   *  and how quickly it comes to rest once they are off it. */
  push: 0.5,
  start: 0.16,
  drag: 0.45,
  /** Gravity over the length of the ropes, 9.8 / 2: about 2.8 seconds there and
   *  back. */
  pull: 4.9,
  /** How much their knees go with it. */
  legs: 2,
  wood: 0xa9794a,
  rope: 0xd8c9a4,
};

/** The name on a wall at the way in to Eltin's Wood: world/estateSign.ts. Where
 *  it is and which way it faces, as a yaw; how big it is, metres. */
export const ELTINS_WOOD = {
  name: "Eltin’s Wood",
  at: [-717.4, 463.5] as const,
  faces: 1.1,
  wide: 2.5,
  deep: 0.4,
  tall: 1.25,
  slab: "#efe9da",
  ink: "#1d4a2e",
};

/** The garden gnomes at Robin Rise: world/gnomes.ts. How big they are, 1 being
 *  62 centimetres to the top of the hat; how thick one is to a car, metres,
 *  as nobody on foot is stopped by one; and where each stands, how far up from
 *  the ground, for the paving, what he is looking towards, and what he is about. */
export const GNOMES = {
  size: 1.1,
  thick: 0.15,
  all: [
    // By the drive, waving the cars home.
    {
      ...{at: [-286.2, -2563.2], up: 0, sees: [-292, -2567]},
      ...{does: "flag", coat: 0x2f6fd0, hat: 0xd8231f},
    },
    // Either side of the front door, and by the round room.
    {
      ...{at: [-310.2, -2557.2], up: 0, sees: [-308, -2566]},
      ...{does: "waves", coat: 0x2f9e4f, hat: 0xe0321f},
    },
    {
      ...{at: [-313.2, -2557], up: 0, sees: [-311, -2566]},
      ...{does: "lamp", coat: 0xd8492a, hat: 0x2c57b8},
    },
    {
      ...{at: [-303.2, -2557.6], up: 0, sees: [-300, -2566]},
      ...{does: "cup", coat: 0x7d3fb5, hat: 0x2f9e4f},
    },
    // About the court, with their backs to the shrubs.
    {
      ...{at: [-314.4, -2540.2], up: 0, sees: [-305, -2539]},
      ...{does: "digs", coat: 0xc9372b, hat: 0x2f9e4f},
    },
    {
      ...{at: [-313.6, -2536.9], up: 0.05, sees: [-305, -2539]},
      ...{does: "wheel", coat: 0xf0a01e, hat: 0xd8231f},
    },
    {
      ...{at: [-309.5, -2533.9], up: 0.05, sees: [-306, -2541]},
      ...{does: "stands", coat: 0x2f6fd0, hat: 0xd8231f},
    },
    {
      ...{at: [-304.8, -2533.9], up: 0.05, sees: [-305.5, -2541]},
      ...{does: "fish", coat: 0x2f9e4f, hat: 0x7d3fb5},
    },
    {
      ...{at: [-302.9, -2540.4], up: 0.05, sees: [-300, -2534]},
      ...{does: "waves", coat: 0xe05a9a, hat: 0x1c9c9c},
    },
  ] as ReadonlyArray<{
    at: readonly [number, number];
    up: number;
    sees: readonly [number, number];
    does:
      "flag" | "cup" | "wheel" | "fish" | "lamp" | "digs" | "waves" | "stands";
    coat: number;
    hat: number;
  }>,
};

/** Robin Rise: see world/robinRise.ts. Off its owners' photographs, and the
 *  satellite picture for where things stand. In the house's own metres `u`
 *  is west of its middle and `d` south of it. */
export const ROBIN_RISE = {
  /** The name of the house, on two posts beside the drive as it comes in from
   *  the road: where, which way it faces, radians round from east to south, how
   *  big the board is, how high up the middle of it, and its colours. */
  sign: {
    ...{at: [-275.5, -2552.4] as const, turn: 0.35},
    ...{wide: 1.9, tall: 0.82, up: 1.3, thick: 0.07},
    ...{board: 0x24503a, edge: 0xe9dcb8, posts: 0x6b4a30},
  },
  middle: [-309, -2551] as const,
  /** The east gable, the middle one and the west one. */
  gables: [
    {u0: -4.8, u1: 0, d0: -4.8, d1: 3, eave: 5.2, ridge: 7.9},
    {u0: 0, u1: 4.4, d0: -4.8, d1: 3, eave: 5.2, ridge: 7.7},
    {u0: 4.4, u1: 10.2, d0: -3.1, d1: 7.8, eave: 4.9, ridge: 7.9},
  ],
  plinth: 0.9,
  bay: {half: 1.6, deep: 0.8, sill: 1, head: 2.35, top: 3.25},
  /** The round-ended room. The band of windows upstairs is in twentieths of
   *  the way round, from the north; the ones below in radians. */
  round: {
    u: -5.5,
    d: 1.7,
    r: 3.1,
    top: 7.75,
    band: [3, 15] as const,
    sill: 3.5,
    head: 4.85,
    lower: [1.05, 2.3],
  },
  leanTo: {u0: -4.6, u1: 4.4, d: 4.9, high: 3.1, low: 2.45},
  pergola: {
    at: [-310, -2545.6, -304.4, -2541.9] as const,
    tall: 2.4,
    leaves: 130,
    /** The round table at the west end of it, across from the swing: how far in
     *  from that end, how wide and how high, metres; and how many chairs there
     *  are about it, and how far from the middle of it they stand. */
    table: {
      in: 1.4,
      r: 0.66,
      high: 0.74,
      wood: 0x9a6f45,
      chairs: 4,
      out: 0.92,
    },
  },
  chimneys: [
    [4.7, 0.6, 5.4],
    [0.2, 1.1, 5.4],
  ] as ReadonlyArray<readonly [number, number, number]>,
  /** Block paving, from under the pergola to the shrubs. */
  court: {
    x0: -314,
    x1: -297,
    z0: -2543,
    z1: -2533.4,
    cell: 1.2,
    color: 0x9c948a,
  },
  annexe: {middle: [-319.6, -2560.6] as const, long: 8, deep: 3.4},
  /** Along the edge of the yard, below the garden. */
  walls: [
    [
      [-308.6, -2565.6],
      [-295.5, -2565.4],
      [-293.4, -2560],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** Between here and the bungalow next door: grey boards, in panels that
   *  no longer quite line up. */
  fence: {
    line: [
      [-319, -2529.4],
      [-294.6, -2528.9],
    ] as ReadonlyArray<readonly [number, number]>,
    tall: 1.55,
    panel: 1.85,
    wood: 0xa9a59b,
  },
  /** Shrubs about the paved court, x, z and size. */
  bushes: [
    [-316.4, -2541.5, 0.55],
    [-315.6, -2538.6, 0.6],
    [-317.6, -2536.4, 0.8],
    [-315.2, -2535.4, 0.5],
    [-313, -2532.9, 0.5],
    [-310.8, -2532.7, 0.62],
    [-308.4, -2532.8, 0.5],
    [-306, -2532.6, 0.55],
    [-303.6, -2532.7, 0.48],
    [-301.2, -2532.5, 0.6],
    [-298.8, -2532.6, 0.5],
    [-316, -2530.4, 0.5],
    [-312.6, -2530.3, 0.42],
    [-309.4, -2530.3, 0.46],
    [-305.8, -2530.2, 0.42],
    [-302.4, -2530.2, 0.5],
    [-298.4, -2530, 0.44],
    [-303.6, -2541.4, 0.4],
    [-299, -2551, 0.5],
  ] as ReadonlyArray<readonly [number, number, number]>,
  sheds: [
    // The big one, its gable to the yard, with panels on the south slope.
    {
      middle: [-309.65, -2574.3],
      back: [-0.998, -0.06],
      wide: 19.2,
      deep: 12.2,
      eave: 4.1,
      ridge: 7,
      gable: true,
      wall: 0x23482f,
      roof: 0x6b7f6c,
      clear: 0,
      doors: [[2.1, 5.6, 4.1]],
      small: [[-7.6, 2.2]],
      panels: true,
    },
    // Across the top of the yard.
    {
      middle: [-295.7, -2576.15],
      back: [0.155, -0.988],
      wide: 12.1,
      deep: 6.4,
      eave: 4,
      ridge: 4.8,
      gable: false,
      wall: 0x55694f,
      roof: 0x69716a,
      clear: 2,
      doors: [
        [-3, 3.7, 3.2],
        [3.6, 3.5, 3.1],
      ],
      small: [[0.4, 2.2]],
    },
    {
      middle: [-304.3, -2579.15],
      back: [0.158, -0.987],
      wide: 5.7,
      deep: 4.8,
      eave: 3.1,
      ridge: 3.8,
      gable: false,
      wall: 0x4a5f47,
      roof: 0x69716a,
      clear: 2,
      doors: [],
      small: [[-1.6, 2.1]],
    },
    // The lime-green one by the way in, one side patched with old tin.
    {
      middle: [-285.75, -2572.05],
      back: [0.95, 0.313],
      wide: 10,
      deep: 11.4,
      eave: 2.7,
      ridge: 3.9,
      gable: true,
      wall: 0x5d7f2c,
      roof: 0x7c8a72,
      clear: 2,
      doors: [],
      small: [[1.4, 2.1]],
      patched: [0x5d8fb5, 0xc9b55a, 0x9a5a3a, 0x86a9bd, 0xb8b4a4],
    },
  ] as ReadonlyArray<Shed>,
  wall: 0xecdc9a,
  brick: 0x8a5a48,
  slate: 0x565b63,
  brown: 0x6a3a26,
  white: 0xeeece4,
  block: 0x9a968a,
};

/** What the gardens of Cork Street and Barrack Street are made of: see
 *  world/frontGardens.ts. Heights and thicknesses in metres. */
export const GARDEN = {
  /** The pavement is looked for this far out from a house, and taken to be
   *  this far where it is not found. */
  deepest: 16,
  usual: 6,
  /** Paving stands this proud of the ground it is laid on. */
  proud: 0.05,
  hedge: 0x4a6f2f,
  walls: {
    stone: {
      color: 0x8f897c,
      layer: LAYER.stone,
      tall: 0.75,
      thick: 0.4,
      coping: null,
    },
    stub: {
      color: 0x8c8578,
      layer: LAYER.stacked,
      tall: 1.2,
      thick: 0.5,
      coping: null,
    },
    render: {
      color: 0xa39a88,
      layer: LAYER.pebbledash,
      tall: 1.05,
      thick: 0.22,
      coping: 0xa8a398,
    },
    block: {
      color: 0xb0aca0,
      layer: LAYER.ashlar,
      tall: 1.3,
      thick: 0.3,
      coping: 0xa8a398,
    },
    kerb: {
      color: 0xb3aea2,
      layer: LAYER.concrete,
      tall: 0.25,
      thick: 0.16,
      coping: null,
    },
  } as Record<
    "stone" | "stub" | "render" | "block" | "kerb",
    {
      color: number;
      layer: number;
      tall: number;
      thick: number;
      coping: number | null;
    }
  >,
  paving: {
    concrete: {color: 0xa8a399, layer: LAYER.concrete},
    slabs: {color: 0xa59f92, layer: LAYER.flags},
    brick: {color: 0x9c8577, layer: LAYER.setts},
    tarmac: {color: 0x6c6c6b, layer: LAYER.tarmac},
    gravel: {color: 0xb5ab95, layer: LAYER.gravel},
    lawn: {color: 0x7da24c, layer: LAYER.grass},
  },
  /** For each kind: metres between posts, how thick those are, the rails as
   *  shares of its height, half the thickness of one, and metres between
   *  bars where it has them. */
  railing: {
    estate: {
      post: 1.8,
      thick: 0.045,
      rails: [0.3, 0.65, 0.98],
      rail: 0.016,
      bars: 0,
      color: 0,
    },
    pipe: {
      post: 1.8,
      thick: 0.055,
      rails: [0.5, 1],
      rail: 0.027,
      bars: 0,
      color: 0,
    },
    white: {
      post: 1.7,
      thick: 0.05,
      rails: [0.5, 1],
      rail: 0.022,
      bars: 0,
      color: 0,
    },
    picket: {
      post: 1.6,
      thick: 0.09,
      rails: [0.25, 0.8],
      rail: 0.025,
      bars: 0.13,
      color: 0,
    },
    iron: {
      post: 1.7,
      thick: 0.045,
      rails: [0.12, 0.92],
      rail: 0.016,
      bars: 0.12,
      color: 0,
    },
    gilt: {
      post: 2.1,
      thick: 0.045,
      rails: [0.12, 0.88],
      rail: 0.016,
      bars: 0.15,
      color: 0,
    },
    slats: {
      post: 1.8,
      thick: 0.1,
      rails: [1],
      rail: 0.03,
      bars: 0,
      color: 0x4a332c,
    },
    screen: {
      post: 1.8,
      thick: 0.1,
      rails: [1],
      rail: 0.03,
      bars: 0,
      color: 0x3d5a45,
    },
  },
};

const RED_LEAF = 0x9a3038;
const GOLD_LEAF = 0xb9b04a;

/** The gardens themselves, as they were in October 2025. */
export const PLOTS: ReadonlyArray<Plot> = [
  // ---- Cork Street, from the top of the steps down -------------------------
  {
    // Cream and white: a car's space, two stubs of wall, roses.
    from: [-43.5, -248.1],
    to: [-50.3, -240.9],
    pieces: [
      {pave: "concrete", u: [0, 4.1], v: [0.1, 5.6]},
      {
        rail: "pipe",
        line: [
          [-0.2, 0.2],
          [-0.2, 5.8],
        ],
      },
      {
        wall: "stub",
        line: [
          [4.3, 0.4],
          [5.5, 0.4],
        ],
      },
      {
        wall: "stub",
        line: [
          [4.45, 0.6],
          [4.45, 1.6],
        ],
      },
      {pave: "slabs", u: [5.7, 8.1], v: [0.1, 4]},
      {
        wall: "stub",
        line: [
          [8.3, 0.4],
          [9.2, 0.4],
        ],
      },
      {pave: "concrete", u: [9.4, 10.4], v: [0.1, 6]},
      {
        grow: "bush",
        at: [
          [5.2, 1.3],
          [5, 2.6],
        ],
        size: 0.3,
      },
      {grow: "bush", at: [[8.5, 3.6]], size: 0.32},
      {
        grow: "clipped",
        at: [
          [6.2, 4.4],
          [7.2, 4.5],
        ],
        size: 0.5,
      },
      {
        grow: "flowers",
        at: [
          [8.8, 1.3],
          [8.8, 2.4],
        ],
        size: 1,
      },
    ],
  },
  {
    // The blue one: a green fence, a ramp for a car, a high hedge.
    from: [-51.2, -239.3],
    to: [-58.1, -232.1],
    pieces: [
      {
        rail: "screen",
        line: [
          [0.2, 0.2],
          [0.2, 6],
        ],
        tall: 1.1,
      },
      {pave: "concrete", u: [0.4, 5.2], v: [0.1, 5.4]},
      {
        wall: "kerb",
        line: [
          [1.6, 0.6],
          [1.6, 4],
        ],
      },
      {
        rail: "slats",
        line: [
          [5.4, 0.5],
          [5.4, 6],
        ],
        tall: 1.25,
      },
      {
        hedge: [
          [5.7, 0.7],
          [9.7, 0.7],
        ],
        tall: 2.3,
        thick: 1.1,
      },
      {
        hedge: [
          [6.1, 1.2],
          [6.1, 3.4],
        ],
        tall: 2.2,
        thick: 0.9,
      },
      {shed: [8.4, 5], size: [2.2, 1.6, 1.7], color: 0x2f4a3c},
    ],
  },
  {
    from: [-60.1, -230.8],
    to: [-66, -222.6],
    pieces: [
      {
        rail: "picket",
        line: [
          [0.1, 0.3],
          [1.3, 0.3],
        ],
        tall: 1.1,
      },
      {pave: "concrete", u: [0.1, 1.3], v: [0.3, 5]},
      {
        hedge: [
          [1.5, 0.5],
          [5, 0.5],
        ],
        tall: 1.05,
        thick: 0.7,
      },
      {
        grow: "bush",
        at: [
          [2, 1.9],
          [3.6, 2.1],
          [4.8, 1.8],
        ],
        size: 0.42,
      },
      {grow: "bush", at: [[3, 3.2]], size: 0.5, tint: GOLD_LEAF},
      {
        rail: "estate",
        line: [
          [5.2, 0.3],
          [8.4, 0.3],
        ],
      },
      {
        rail: "pipe",
        line: [
          [8.5, 0.3],
          [9.7, 0.3],
        ],
      },
      {pave: "concrete", u: [8.5, 9.7], v: [0.3, 5]},
      {
        grow: "bush",
        at: [
          [5.9, 1.2],
          [7.4, 1.4],
        ],
        size: 0.35,
      },
      {grow: "flowers", at: [[6.6, 2.4]], size: 2},
    ],
  },
  {
    // White: cottage flowers behind estate railings, a gate to each.
    from: [-68.2, -220],
    to: [-73.6, -211.7],
    pieces: [
      {
        rail: "estate",
        line: [
          [0, 0.3],
          [4.2, 0.3],
        ],
      },
      {
        rail: "iron",
        line: [
          [4.3, 0.3],
          [5.3, 0.3],
        ],
      },
      {
        rail: "estate",
        line: [
          [5.4, 0.3],
          [9.9, 0.3],
        ],
      },
      {
        rail: "estate",
        line: [
          [4.8, 0.5],
          [4.8, 5],
        ],
      },
      {pave: "concrete", u: [3.7, 5.6], v: [0.3, 4.6]},
      {
        grow: "flowers",
        at: [
          [1, 0.9],
          [2.8, 0.9],
          [6.7, 0.9],
          [8.6, 0.9],
        ],
        size: 1.7,
      },
      {
        grow: "bush",
        at: [
          [0.8, 2.4],
          [6.6, 2.6],
        ],
        size: 0.3,
      },
      {grow: "bush", at: [[9.2, 1.6]], size: 0.35, tint: GOLD_LEAF},
      {
        grow: "clipped",
        at: [
          [2.6, 2.4],
          [8, 2.6],
        ],
        size: 0.55,
      },
    ],
  },
  {
    // Fenian Kelly Terrace's own end: roses, a gate, and a ramp with rails.
    from: [-74, -209.6],
    to: [-79.4, -201.3],
    pieces: [
      {
        rail: "estate",
        line: [
          [0, 0.3],
          [3.6, 0.3],
        ],
      },
      {
        grow: "flowers",
        at: [
          [0.9, 0.9],
          [2.6, 0.9],
        ],
        size: 1.7,
      },
      {grow: "bush", at: [[3.3, 1.2]], size: 0.42, tint: 0x8a8a3a},
      {
        rail: "pipe",
        line: [
          [4, 0.3],
          [5.2, 0.3],
        ],
      },
      {pave: "concrete", u: [4, 5.2], v: [0.3, 4.6]},
      {
        rail: "pipe",
        line: [
          [5.3, 0.4],
          [9.3, 0.4],
        ],
      },
      {
        rail: "pipe",
        line: [
          [5.3, 1.9],
          [9.3, 1.9],
          [9.3, 0.6],
        ],
      },
      {
        rail: "iron",
        line: [
          [9.5, 2],
          [9.5, 5],
        ],
      },
      {pave: "concrete", u: [5.3, 9.3], v: [0.5, 1.8]},
      {pave: "lawn", u: [5.4, 8.2], v: [2, 3.6]},
      {shed: [8.6, 6.3], size: [1.7, 2.3, 1.75], color: 0xa9743f},
    ],
  },
  // ---- Barrack Street, from the top of the steps up ------------------------
  {
    // Green: topiary behind a low wall, and down the side of the lane.
    from: [-32.8, -259.3],
    to: [-36.9, -254.4],
    pieces: [
      {
        wall: "render",
        line: [
          [0.2, 0.3],
          [8.2, 0.3],
          [8.2, 9],
        ],
      },
      {
        grow: "clipped",
        at: [
          [1, 1.1],
          [2.2, 1],
          [3.5, 1.1],
          [4.7, 1],
          [6, 1.1],
          [7.2, 1.1],
          [7.4, 2.5],
          [7.4, 3.9],
          [7.4, 5.3],
          [7.4, 6.8],
        ],
        size: 0.95,
      },
      {grow: "bush", at: [[1.4, 3]], size: 0.5},
      {pave: "slabs", u: [4.4, 5.6], v: [2, 7]},
    ],
  },
  {
    // Purple: a drive up to a gabled porch, green boards along its edge.
    from: [-28.7, -264.3],
    to: [-32.8, -259.3],
    pieces: [
      {pave: "concrete", u: [0.2, 4], v: [0.1, 7.4]},
      {
        wall: "render",
        line: [
          [0, 0.3],
          [0, 8],
        ],
        tall: 1.3,
      },
      {pier: [4.3, 0.4], tall: 1.5, wide: 0.45, color: 0xd9cba0},
      {
        wall: "render",
        line: [
          [4.6, 0.4],
          [6.4, 0.4],
        ],
        tall: 1.2,
      },
      {grow: "bush", at: [[5.2, 1.8]], size: 0.72},
      {grow: "bush", at: [[6.2, 1.9]], size: 0.6, tint: GOLD_LEAF},
      {
        porch: [2.2, 7.6],
        size: [3.6, 1.8, 2.2],
        color: 0x6f3a8a,
        trim: 0x5e8f4e,
      },
    ],
  },
  {
    // Teal: azaleas, a lawn, an iron gate.
    from: [-17.7, -271.7],
    to: [-21.7, -266.8],
    pieces: [
      {pier: [0.2, 0.35], tall: 1.45, wide: 0.5, color: 0xa39a88},
      {
        rail: "iron",
        line: [
          [0.5, 0.35],
          [1.5, 0.35],
        ],
        tall: 1.15,
      },
      {pave: "slabs", u: [0.5, 1.5], v: [0.3, 8]},
      {pier: [1.8, 0.35], tall: 1.45, wide: 0.5, color: 0xa39a88},
      {
        wall: "render",
        line: [
          [2.1, 0.35],
          [6.1, 0.35],
        ],
      },
      {pave: "lawn", u: [1.7, 6], v: [2, 6.5]},
      {
        grow: "bush",
        at: [
          [2.6, 1.3],
          [3.2, 5],
        ],
        size: 0.3,
        tint: RED_LEAF,
      },
      {
        grow: "clipped",
        at: [
          [4.4, 1.3],
          [5.6, 1.4],
        ],
        size: 0.7,
        tint: GOLD_LEAF,
      },
      {
        grow: "flowers",
        at: [
          [2.8, 2.4],
          [5, 2.5],
        ],
        size: 1.4,
      },
    ],
  },
  {
    // Pink: clipped domes over the wall, pots up a brick path.
    from: [-13.7, -276.7],
    to: [-17.7, -271.7],
    pieces: [
      {pave: "brick", u: [0, 1.8], v: [0.1, 8]},
      {pier: [2.1, 0.35], tall: 1.45, wide: 0.5, color: 0xa39a88},
      {
        wall: "render",
        line: [
          [2.4, 0.35],
          [6.2, 0.35],
        ],
      },
      {
        grow: "clipped",
        at: [
          [3, 1.3],
          [4.3, 1.4],
          [5.5, 1.3],
        ],
        size: 1,
      },
      {grow: "bush", at: [[4.2, 3]], size: 0.3, tint: RED_LEAF},
      {grow: "flax", at: [[5.4, 3]], size: 1.1, tint: 0x7a4a45},
      {
        grow: "flowers",
        at: [
          [2.2, 2],
          [2.2, 3.6],
        ],
        size: 0.6,
      },
    ],
  },
  {
    // Lavender: tall mixed shrubs that nearly hide it.
    from: [-9.7, -281.7],
    to: [-13.7, -276.7],
    pieces: [
      {pier: [0.2, 0.35], tall: 1.45, wide: 0.5, color: 0xa39a88},
      {
        wall: "render",
        line: [
          [0.4, 0.35],
          [6.3, 0.35],
        ],
      },
      {grow: "bush", at: [[1.2, 1.7]], size: 0.8, tint: 0x3f5a35},
      {grow: "bush", at: [[2.8, 1.5]], size: 0.6, tint: GOLD_LEAF},
      {grow: "bush", at: [[4.8, 1.9]], size: 0.85},
      {grow: "flowers", at: [[5.8, 3.4]], size: 1},
    ],
  },
  {
    // White: given over to cars.
    from: [-5.6, -286.6],
    to: [-9.7, -281.7],
    pieces: [{pave: "tarmac", u: [-0.6, 6.2], v: [0.1, 8]}],
  },
  {
    from: [1.4, -301.2],
    to: [-5.8, -291.9],
    pieces: [
      {pave: "tarmac", u: [0.2, 9], v: [0.1, 7]},
      {
        wall: "render",
        line: [
          [9.2, 0.4],
          [11.6, 0.4],
        ],
        tall: 0.8,
      },
      {
        grow: "bush",
        at: [
          [10.2, 1.8],
          [11.2, 2.6],
        ],
        size: 0.8,
        tint: 0x4a6038,
      },
    ],
  },
  {
    // Cream: a brick forecourt, flowerpots along the wall beside it.
    from: [7, -308.6],
    to: [2.3, -302.8],
    pieces: [
      {pave: "brick", u: [0, 7.4], v: [0.1, 7]},
      {
        wall: "render",
        line: [
          [7.6, 0.8],
          [7.6, 6.6],
        ],
        tall: 0.55,
      },
      {pier: [7.6, 0.4], tall: 1.1, wide: 0.6, color: 0xd9c9a0},
      {
        grow: "flowers",
        at: [
          [7.3, 1.6],
          [7.3, 3.2],
          [7.3, 4.8],
        ],
        size: 0.5,
      },
    ],
  },
  // ---- the other side of Barrack Street -------------------------------------
  {
    // Pink and blue: a strip of gravel behind a rubble wall, one dark palm.
    from: [-33.5, -284.3],
    to: [-25.7, -293.5],
    pieces: [
      {
        wall: "stone",
        line: [
          [0, 0.25],
          [9.6, 0.25],
        ],
      },
      {pave: "gravel", u: [0, 9.6], v: [0.4, 2]},
      {grow: "palm", at: [[5.6, 1.1]], size: 1.25, tint: 0x5a3038},
      {pave: "brick", u: [9.9, 12], v: [0.1, 4]},
      {
        wall: "render",
        line: [
          [12.1, 0.3],
          [12.1, 5],
        ],
        tall: 1.2,
      },
    ],
  },
  {
    // The bank below the friary: grey blocks holding it up, and buddleia.
    from: [-19.5, -316.5],
    to: [13.5, -351.8],
    pieces: [
      {
        wall: "block",
        line: [
          [1, 0.4],
          [47, 0.4],
        ],
      },
      {
        grow: "bush",
        at: [
          [2, 1.8],
          [4.6, 2],
          [7, 1.8],
          [9.6, 2.1],
          [12.2, 1.9],
          [15, 2],
          [17.6, 1.8],
          [20, 2.1],
          [22.8, 1.9],
          [25.4, 2],
          [28, 1.8],
          [30.6, 2.1],
          [33.4, 1.9],
          [36, 2],
          [38.8, 1.8],
          [41.4, 2.1],
          [44, 1.9],
        ],
        size: 0.85,
        tint: 0x64753f,
      },
      {
        grow: "bush",
        at: [
          [3.4, 3.9],
          [8.4, 4.1],
          [13.6, 3.8],
          [18.8, 4.1],
          [24, 3.9],
          [29.2, 4.1],
          [34.6, 3.8],
          [40, 4],
        ],
        size: 1.05,
      },
    ],
  },
];

/** The lane on foot from Cork Street down to Newman's Mall, between tall old
 *  stone walls. Its line is off the satellite picture: metres, x and z. */
export const WALLED_LANE = {
  line: [
    [-86.4, -205.6],
    [-82, -201.6],
    [-71, -193.4],
    [-57, -187.2],
    [-45.4, -182],
  ] as ReadonlyArray<readonly [number, number]>,
  half: 0.8,
  every: 0.5,
  /** The three steps at the bottom. */
  steps: 3,
  rise: 0.17,
  tread: 0.5,
  thick: 0.45,
  /** Height at the top end and from a third of the way down, and which bit of
   *  the lane each starts at: on the right the first of it is the gable of a
   *  house. */
  walls: {
    left: {tall: [1.3, 2.5], from: 2},
    right: {tall: [2.4, 2.8], from: 16},
  } as Record<
    "left" | "right",
    {tall: readonly [number, number]; from: number}
  >,
  floor: 0x8c887e,
  riser: 0x7b766c,
  stone: 0x8a8375,
};

/** The stone and slate house by the steps up to Cork Street, metres, by eye
 *  from Street View: world/glenHouse.ts. Everything is measured from the
 *  front left corner of its tall wing: along the front, back from it, up. */
export const GLEN_HOUSE = {
  x: -15.4,
  z: -206.3,
  along: [0.84, -0.543] as const,
  wing: {
    wide: 5.2,
    deep: 7.4,
    crest: 5,
    eave: 5,
    ridge: 6.9,
    first: 2.5,
    /** Where the balcony stops and the slates begin; and how far those lean
     *  out at the foot. */
    split: 2.15,
    lean: 0.95,
  },
  chimney: {
    plan: [-0.95, 0.2, 0.9, 3.3],
    top: 9.4,
    slot: 0.24,
    slots: [7, 8.6],
  } as const,
  low: {
    left: -8.8,
    right: 1.5,
    front: 3.9,
    crest: 10.6,
    back: 15.6,
    eave: 2.45,
    ridge: 4.7,
    dormer: [-8.1, -4.9, 6.3, 4.65],
    point: [2.5, 21.9],
  } as const,
  round: [-10.5, 5.6, 2.1] as readonly [number, number, number],
  /** Left, right and front edge of the terrace; the gate in its railings;
   *  and the length of the steps down from that. */
  terrace: [-12.6, 5.2, -2] as const,
  gate: [3.5, 4.8] as const,
  path: 5.5,
  stone: 0x6c6a65,
  dry: 0x65635f,
  coping: 0x8f8b82,
  slate: 0x3e4247,
  hung: 0x5a6068,
  clipped: 0x4f7a2c,
  golden: 0xa79a2c,
  /** Walls round about, as x and z; height and thickness. */
  walls: [
    [
      [
        [-8.3, -204.9],
        [-6.1, -207.3],
      ],
      0.55,
      0.35,
    ],
    [
      [
        [-11.4, -213.6],
        [-26.5, -230.6],
      ],
      1.9,
      0.4,
    ],
    [
      [
        [-9.6, -217.4],
        [-24.5, -234.3],
      ],
      1.7,
      0.4,
    ],
  ] as ReadonlyArray<
    readonly [ReadonlyArray<readonly [number, number]>, number, number]
  >,
  plants: [
    [-11.5, -2.8, "golden", 1.2],
    [-8.6, -2.9, "golden", 1],
    [-5.6, -2.8, "golden", 1.25],
    [-1.4, -2.9, "golden", 1.1],
    [0.6, -3.4, "clipped", 1.1],
    [2.5, -3, "clipped", 1.2],
    [2.9, -4.6, "clipped", 0.7],
    [-3.6, -3.6, "flax", 1.4],
    [-7.2, -4.6, "flax", 1.3],
    [1.6, -4.2, "flax", 1.3],
    [6.3, -2.4, "clipped", 1.1],
    [7.4, -1.2, "clipped", 1.2],
    [-14.2, 1.5, "palm", 2.2],
    [-15.6, 3.2, "palm", 2.5],
    [-14, 4.6, "palm", 2],
  ] as ReadonlyArray<
    readonly [number, number, "clipped" | "golden" | "flax" | "palm", number]
  >,
};

/** The low wall and the railings of the Scilly Walk: world/scillyWalk.ts. */
export const WALK = {
  name: "Scilly Walk",
  /** The stretch with the harbour just below it, west to east. */
  from: 548,
  to: 1372,
  nearWater: 16,
  step: 1.2,
  /** Outside the edge of the path. */
  off: 0.32,
  tall: 0.68,
  thick: 0.3,
  /** Its stout round piers, one every so many metres. */
  pierEvery: 7,
  concrete: 0xa9a69c,
  /** Past here it is older, of rubble, flat on top and without piers. */
  rubbleFrom: 1010,
  rubble: 0x857f72,
  /** Railings on a kerb in place of the wall, from and to, as x. The first
   *  four are as seen in Street View; no other stretch showed any. */
  railings: [
    [730, 760],
    [790, 822],
    [880, 960],
    [992, 1010],
  ] as ReadonlyArray<readonly [number, number]>,
  kerb: 0.22,
  rail: 1.08,
  postEvery: 2.4,
  barEvery: 0.13,
  steel: 0x98a2a8,
};

/** The hedges along the country roads: world/hedgerows.ts. */
export const ROADSIDE = {
  step: 2,
  /** Grass between the tarmac and the foot of the bank. */
  verge: 0.9,
  /** Through the bottom of the bank, its height, and that of the hedge. */
  wide: 2.3,
  bank: 0.65,
  tall: 1.3,
  bush: 0.8,
  /** How often there are two bushes to a step and not one. */
  double: 0.45,
  /** None where it is any more "town" than this, or lower than this above
   *  the tide, or where more than so many houses stand this near. */
  town: 0.02,
  dry: 2.9,
  crowd: 48,
  few: 4,
  square: 24,
  /** Roads with open grass beside them and no hedge, by where one end is:
   *  the drive to the house in the middle of Compass Hill, for one. */
  openRoads: [
    [95, 653],
    // Haven Hill and the drives off it: see world/havenHill.ts.
    [1801.1, 610.7],
    [1825.7, 603.1],
    [1869.3, 589.5],
    [1838, 661.9],
    // The football club's drive and the track off it: world/maddenPark.ts.
    [1791, 948.9],
    [1851.5, 922],
    // Blacks Distillery: world/blacks.ts.
    [-1101, 635],
  ] as ReadonlyArray<readonly [number, number]>,
  /** And stretches of the others with nothing between them and the field:
   *  the middle of each, and metres round it. */
  open: [
    [-360, 830, 26],
    // Farm Lane: the mill's drive, the corner by the shop, the yard of the
    // shop, and the way in to the farm.
    [738, -630, 9],
    [726, -612, 14],
    [712, -588, 16],
    [700, -566, 14],
    [498, -803, 7],
    [450, -857, 6],
    [537, -786, 9],
    // Watersland, and across from it the ways in to the village, the station,
    // the commercial park and the school: walls, or nothing.
    [398.8, -334, 16],
    [416.8, -310, 16],
    [408.8, -362, 9],
    [430.9, -330, 26],
    [470.9, -350, 34],
    [462.9, -312, 32],
    [428.9, -372, 11],
    [447.9, -381, 13],
    [470.9, -392, 15],
    [445.9, -400, 12],
    [434.9, -420, 20],
    [468.9, -425, 30],
    [450.9, -470, 34],
    [420.8, -470, 30],
    [501, -404, 18],
    [523, -415, 18],
    [506, -460, 34],
    [491, -495, 34],
    [549.1, -424, 22],
    [581.2, -436, 22],
    [529.1, -470, 24],
    [526, -500, 24],
    // The Town Pier and its slip: concrete, setts and railings.
    [318, 476, 48],
    [288, 440, 30],
    // The tennis club and the rugby club, which share a drive.
    [2060, -258, 92],
    // The bend round the head of the creek: a wall one side, a bank of ivy or
    // open grass the other.
    [440, -88, 24],
    [416, -80, 18],
    // Past Charles Fort: a bank of grass, and room to park along it.
    [1728, 912, 42],
    [1790, 945, 42],
    // Sandycove: the sea wall from the cottage to the end of the terrace, and
    // the car park, which is one with the road.
    [-120, 3206, 24],
    [-98, 3190, 16],
    [-100, 3225, 14],
    [-75, 3174, 8],
    [-60, 3167, 8],
    [-69, 3171, 9],
    [-46, 3165, 7],
    [-32, 3161, 7],
    [-18, 3160, 8],
    [-2, 3155, 11],
    [18, 3152, 10],
    [38, 3143, 14],
    [66, 3124, 18],
    [92, 3101, 16],
    [108, 3090, 8],
  ] as ReadonlyArray<readonly [number, number, number]>,
  offWall: 3.2,
  offDrive: 3,
  offDrawn: 3.4,
  /** Kinds of ground with no hedge round them, and those nobody would put a
   *  field gate into. */
  bare: ["beach", "parking", "pitch", "playground", "yard", "court", "track"],
  growing: ["wood", "scrub", "park", "cemetery", "garden", "golf"],
  treeEvery: 26,
  /** The share of it in yellow flower, and of dead bracken, and colours. */
  gorse: 0.05,
  gorseColor: 0x9a8f2c,
  brown: 0.12,
  brownColor: 0x6d6233,
  earth: 0x5f7a38,
  leaves: 0x35552a,
  /** A gate about so often, the gap left for it, the gate itself, and how
   *  far back from the line of the hedge it hangs. */
  gateEvery: 130,
  gateGap: 6,
  gateWide: 3.7,
  gateBack: 0.9,
  /** How high up the rails either side of one are, metres. */
  rails: [0.3, 0.65, 1],
  bars: 6,
  steel: 0xa7aeb2,
  timber: 0x6b5b48,
  gravel: 0x8f8778,
};

/** The houses of Ardbrack Heights, metres: see world/stepped.ts. Measured by
 *  eye against their own balconies in the owner's photograph. */
export const STEPPED = {
  storey: 2.75,
  /** How far back the ridge is, as a share of the depth. */
  crest: 0.62,
  /** Rise of the roof toward the water for each metre back, and behind. */
  slope: {house: 0.95, block: 1.65},
  backSlope: 0.75,
  /** Side walls: how thick, how far above the slates, and how high over the
   *  top balcony's floor they are at the front. */
  thick: 0.28,
  proud: 0.28,
  shoulder: 1.15,
  balcony: 1.35,
  panel: 0.95,
  pane: 1.05,
  slit: [0.5, 1] as const,
  /** The block's two ways out on to its balcony, as shares of its width, and
   *  how far back they are; then the windows in its slope: where across, how
   *  wide, how far up from the balcony, how long. */
  recess: [0.24, 0.42, 0.54, 0.72],
  recessBack: 0.95,
  lights: [
    [0.11, 1, 0.5, 1.4],
    [0.88, 1, 0.5, 1.4],
    [0.16, 3.9, 3.2, 1.1],
    [0.36, 1, 3.2, 1.5],
    [0.54, 2.2, 2.9, 2],
    [0.83, 3.7, 3.2, 1.1],
    [0.1, 0.95, 6.2, 1.4],
    [0.28, 0.95, 6.2, 1.4],
    [0.4, 0.95, 6.2, 1.4],
    [0.53, 0.95, 6.2, 1.4],
    [0.65, 0.95, 6.2, 1.4],
    [0.84, 0.95, 6.2, 1.4],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
};

export const GREEN = {
  /** The middle of a bush is no nearer than this to the stables, metres. */
  stableRoom: 2.1,
  /** A stream this near the tide, metres, and going along it, is left out. */
  streamClear: 16,
  /** Copper maples, which are nothing like green: x and z. */
  copper: [[-11.6, -193.4]] as ReadonlyArray<readonly [number, number]>,
  copperColor: 0x4a2430,
  hedge: {width: 2.0, height: 2.1, color: 0x3f6a2e},
  wall: {width: 0.55, height: 1.25, color: 0x8d887b},
  fence: {width: 0.12, height: 1.1, color: 0x7a6a55},
  /** A fence is posts with rails between, at these heights up them. */
  post: {every: 2.4, thick: 0.1, rails: [0.4, 0.75, 1.05]},
  /** A tree every so many metres along a hedge or a row, give or take. */
  hedgeTreeEvery: 34,
  rowTreeEvery: 9,
  /** Square metres of wood, and of scrub, to one tree or bush. */
  woodArea: 58,
  scrubArea: 30,
  /** Of garden, to one shrub or small tree. */
  gardenArea: 34,
  /** A bush every so many metres along a hedge. */
  hedgeBushEvery: 1.9,
  /** And along the top of the rocks below the Scilly Walk. */
  brinkEvery: 1.1,
  /** Banks grown over with trees and scrub that are on no map, seen from
   *  above: the corners of each, x and z. Square metres to a plant, and how
   *  many of them are trees. */
  thickets: [
    // Over both walls of Barrack Hill, where they nearly meet above it.
    [
      [56, -198],
      [67, -205],
      [80, -215],
      [89, -221],
      [98, -228],
      [109, -233],
      [113, -223],
      [104, -218],
      [96, -212],
      [87, -206],
      [73, -196],
      [61, -188],
    ],
    [
      [85, -227],
      [94, -234],
      [105, -240],
      [118, -245],
      [130, -248],
      [141, -251],
      [140, -258],
      [128, -255],
      [116, -251],
      [103, -246],
      [91, -239],
      [81, -232],
    ],
    // Down to the creek above the bridge on the way to Sandycove: the far
    // bank, and then between the farm track and the gardens.
    [
      [-760, 2236],
      [-690, 2208],
      [-630, 2184],
      [-560, 2180],
      [-536, 2190],
      [-536, 2208],
      [-600, 2214],
      [-690, 2240],
      [-760, 2256],
    ],
    [
      [-690, 2252],
      [-620, 2233],
      [-585, 2227],
      [-546, 2231],
      [-556, 2242],
      [-612, 2246],
      [-690, 2262],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  thicketArea: 15,
  thicketTrees: 0.4,
  /** None lower than this, which is the spring tides, nor nearer a road. */
  thicketFrom: 1.6,
  thicketClear: 1.4,
  /** Dark conifers, close together, that are on no map: x, z, how many and how
   *  far apart, east and south, and how big. Between the Friary and the field,
   *  and behind the wall across the road from it. */
  darkTrees: [
    [-222.5, -288, 3, 4.4, 7, 4.1, 1],
    [-240, -238.5, 8, 3.6, 2, 5, 0.62],
    // The firs at the bend of the Eastern Road, over its wall.
    [232, -12, 4, 5.2, 1, 5, 0.8],
  ] as ReadonlyArray<
    readonly [number, number, number, number, number, number, number]
  >,
  /** The same in a row between two spots: how far apart, and how big. Down both
   *  sides of Kinsale Commercial Park, and past the school. */
  darkRows: [
    {from: [459.9, -511], to: [504.5, -418], every: 3.4, size: 0.78},
    {from: [490.5, -528], to: [538.1, -430], every: 3.4, size: 0.85},
    {from: [610.2, -449], to: [698.4, -499], every: 4, size: 0.9},
  ] as ReadonlyArray<{
    from: readonly [number, number];
    to: readonly [number, number];
    every: number;
    size: number;
  }>,
  /** Single trees that are on no map: x, z and how big. By the car park of the
   *  holiday village, at the bend of Barrack Hill, and in front of the school. */
  lone: [
    [417.5, -438, 0.6],
    [413.5, -436, 0.55],
    [409, -372.5, 0.85],
    [404.5, -368.5, 0.8],
    [400, -364, 0.75],
    [551, -434.5, 0.9],
    [569, -436, 0.6],
  ] as ReadonlyArray<readonly [number, number, number]>,
  /** Trees this near the camera are drawn in full, metres; which ones those
   *  are is looked at again each time it has moved this far; and no more
   *  than this many of a kind. */
  near: 110,
  /** However few of them are real ones, they are drawn in full to at least
   *  this share of that. */
  nearLeast: 0.6,
  /** Where there are to be fewer of them (`thins` and `woods` in QUALITY), each
   *  has a distance of its own at which it goes. It shrinks away over so much
   *  of the thinning, as a share of all the trees, and is not there one moment
   *  and gone the next. Those that are left make up this share of what is lost
   *  by being bigger, or a wood would turn into a field with trees in it. */
  thinning: {soft: 0.15, fuller: 0.4},
  /** And from this far off they are only a few cards and a lump: a bush is
   *  then a dozen pixels across, and a tree forty. */
  plainBush: 260,
  plainTree: 420,
  /** And from this far off each is one flat picture of itself, turned to face
   *  you: a bush is by then eight pixels across and a tree twenty. */
  flatBush: 450,
  flatTree: 750,
  /** Each of those melts into the next over this last share of the way to it,
   *  or a tree on the line snaps from one to the other and back as you move. */
  melt: 0.15,
  /** Pixels across each of those pictures. More than they are ever shown at,
   *  because they are shrunk better than they are stretched. */
  farPicture: 128,
  /** How much a picture is thickened each time it is halved in size, or thin
   *  parts are lost and a far wood goes bald. */
  farThicken: 0.4,
  /** How far out on its sunny side a flat tree asks whether it is in shadow,
   *  as a share of its reach: far enough to be clear of its own. */
  farSunny: 0.8,
  /** And how much darker they are, for the shade that the leaves of a real
   *  crown throw on each other. */
  farShade: 0.86,
  /** Room to leave above the ground for any tree, metres. */
  tallest: 14,
  nearStep: 6,
  /** Those near are sorted out again after the camera has gone that far,
   *  metres, or turned this far, radians; and how far out from its trunk any
   *  crown of size 1 comes. */
  nearTurn: 0.1,
  crown: 5.5,
  nearMost: 4000,
  /** Blades of grass reach this far from the camera, metres. */
  grassReach: 34,
  /** How dark the underside of a crown is, against its sunlit top. */
  crownShade: 0.5,
  /** The most trees the whole scene will hold. */
  maxTrees: 60000,
  /** Crown colours, picked between at random. */
  crowns: [0x3d6b2c, 0x4a7a33, 0x355f2a, 0x56853a, 0x2f5a2b, 0x4f7d3a],
  conifer: 0x2c4f33,
  trunk: 0x5d4a37,
  /** A tree wants this much land all round it, by the water; and the land is
   *  never higher than this right at the edge. */
  trunkRoom: 0.5,
  shoreHigh: 14,
  /** How far the trunk of a full-grown tree comes out at the foot of it, and
   *  a bush of size 1, metres: for going round them. */
  trunkThick: 0.5,
  bushThick: 1.7,
  /** How near a bush may come to a road: how far one of size 1 spreads, the
   *  room left between it and the kerb, how far it may be moved to leave that,
   *  and how small it may be made. */
  cutBack: {reach: 2.6, clear: 0.2, most: 0.8, least: 0.16},
  /** How far from the middle of its top a climber can stand, for its size. */
  perch: 1,
};

/**
 * The Community School's running track and pitch, measured off the map: the
 * middle of both, the way they lie, and half the sizes of each, metres.
 */
export const FIELD = {
  x: -507.4,
  z: 241.3,
  /** Which way the long side runs, as a unit x and z. */
  along: [0.981, 0.194] as const,
  pitch: [36.2, 25] as const,
  /** The track: half its straights, and the radius of its outside edge. */
  straight: 20,
  outer: 34.2,
  lanes: 5,
  laneWidth: 1.05,
  /** The straight runs on past the bend for the start of the sprints. */
  chute: 14,
  /** Level ground this far out from the track, easing back over as much. */
  apron: 10,
  /** Banked up again once the roads are in: level this far out, and down to
   *  whatever is there by this far. The ground is known every few metres, so
   *  any less would let the edge of the track hang over the bank. */
  bank: [3, 9] as const,
  turf: 0x2c6b45,
  red: 0x8a3a34,
  grey: 0x85868a,
  line: 0xf2f2ee,
  mast: 14,
  net: 5,
};

/** Car parks: width and depth of a bay, and the aisle between rows. */
export const PARKING = {
  bay: 2.5,
  deep: 4.9,
  aisle: 6.2,
  /** No bay is painted nearer than this to the middle of a lane through it. */
  clear: 1.9,
  /** How far one of those stands over the rest of it where it comes in, and
   *  from how many metres off it begins to come down to that. */
  proud: 0.015,
  nears: 9,
  /** The one across from Perryville, where the kart is: somewhere in it. It is
   *  one level slope, from this far off the edge of the road down to the
   *  harbour; nearer than that it comes up to meet the road, all the way by
   *  `beside`, and stays only so much under it. Past its own edges it is eased
   *  into what is there over `fade`. */
  level: {
    at: [83.4, 33.6] as const,
    from: 14,
    beside: 3,
    under: 0.03,
    fade: 6,
  },
};

export const HARBOUR = {
  /** Top of a stone pier or quay above the tide, metres. */
  pierTop: 2.6,
  pierColor: 0x9c988c,
  /** A pier drawn on the map as a single line is this wide. */
  pierWidth: 4,
  /** A floating pontoon: how high it rides, how wide, what colour. */
  pontoonTop: 0.5,
  pontoonWidth: 2.4,
  pontoonColor: 0xa89b84,
  slipWidth: 6,
  /** Water between a boat's stern and the pontoon it is tied to, metres. */
  berthGap: 0.35,
  /** Nobody gets over the side of a boat with their feet lower than this under
   *  its deck, metres; and a mast is this thick to them, from its middle. */
  /** Boats are drawn in squares this wide, metres, so that those behind the
   *  camera are not. */
  boatSquare: 130,
  boatGuard: 1,
  mastThick: 0.12,
  /** The most room any boat takes up, metres. */
  largest: {long: 12.6, beam: 3.6},
  /** Open water there has to be ahead of one that is tied up, and how far that
   *  is kept clear of other boats each side of its middle, metres. */
  fairway: {long: 9, wide: 7},
  /** Metres of pontoon to one berth on each side. */
  berth: 8.5,
  /** Boats swinging on moorings: how many, how far apart at least, and the
   *  band of depth they lie in. With the sea bed falling at 1 in 5 that is
   *  20 to 60 m off the shore, which is where moorings are. */
  moorings: 170,
  mooringGap: 26,
  /** Where the wind is that they all lie head to: a boat's own heading. */
  wind: 3.9,
  mooringDepth: [-12, -4] as const,
  /** Moorings are only laid in the sheltered water: x and z ranges. Up the
   *  harbour from the forts, and the reach below the bridge. */
  mooringBox: {x0: -1700, x1: 1750, z0: -300, z1: 1750},
  /** They all go together: white, or near it, with a navy stripe. */
  hulls: [0xf6f4ee, 0xf1eee4, 0xeaeff3],
  /** Of those with no sails, this share are speedboats, and up to this are
   *  motor boats; the rest fish. */
  share: {fast: 0.34, motor: 0.66},
  /** The little Titanic: where it lies, which way, how far off the others are
   *  kept, metres, what it is painted, and how big it is for how it is drawn,
   *  which has it as long as the yachts. */
  liner: {
    at: [414, 384] as const,
    heading: -1.84,
    clear: 20,
    size: 0.42,
    paint: 0x15171b,
  },
};

export const FORTS = {
  charles: {
    /** Height of the rampart above the ground inside it, metres, and the
     *  least the outer face stands above the ground outside. */
    height: 5.5,
    minFace: 6.5,
    /** How far the outer face leans in as it rises: metres at the foot. */
    batter: 1.4,
    /** The stone parapet along the edge: how high, and how thick. */
    parapet: 1.1,
    parapetThick: 0.9,
    /** Width of the walk drawn to the wall's own line. Only wide enough to
     *  cover the edge of the bank behind it, which is a sheet of squares:
     *  3.4 m is a square and a half on the diagonal, and a bit. */
    walk: 3.4,
    /** The bank of earth behind the wall: level this far in, then down to
     *  the ground over this much more. A bastion under twice their sum
     *  across is filled to the top. */
    bank: 10,
    bankSlope: 7,
    /** The bank stops this far short of any building. */
    bankClear: 2.6,
    /** Size of the squares the bank is drawn in. */
    earthStep: 1.5,
    /** The gate: half the width of the way through, the height to the
     *  underside of the gatehouse, and how deep the gatehouse is. */
    gateHalf: 2.1,
    gateHeight: 4.2,
    gateDepth: 7,
    /** A sentry box stands on every corner sharper than this, degrees. */
    sentryAngle: 105,
    /** Ruins bigger than this on the ground, square metres, are barrack
     *  blocks; over the second, stores; under it, only footings are left. */
    barrackArea: 140,
    storeArea: 30,
  },
  /** See world/jamesFort.ts, which says which way `p` and `q` run. */
  james: {
    middle: [711, 804] as const,
    run: [0.841, -0.541] as const,
    /** Half the length and width of the level ground the stone fort is on. */
    court: [24, 19] as const,
    /** The outer earthwork: a bank this high and this wide at its foot; and
     *  where paths go through it, as x, z and how wide a gap. */
    bank: 3.4,
    bankFoot: 17,
    gaps: [
      [753, 866, 9],
      [703, 931, 7],
      [752, 745, 5],
    ] as ReadonlyArray<readonly [number, number, number]>,
    stone: 0x7b7973,
    grass: 0x7d9443,
    /** The wall, from the west bastion round by the north. */
    wall: [
      [678.4, 801.6],
      [683.9, 799.2],
      [691.6, 797.9],
      [714, 784.2],
      [712.5, 782.7],
      [711.1, 781.2],
      [719.4, 773.9],
      [724.5, 788.4],
      [732.6, 801.9],
      [736.2, 799.4],
      [742.4, 806],
      [740.8, 808.2],
      [730.6, 810.9],
      [707.6, 825.3],
      [709.8, 828.1],
      [701.1, 833.2],
      [698.3, 828.4],
      [697.2, 823.7],
      [696.6, 822.6],
      [688.3, 807.3],
      [684.1, 808.7],
    ] as ReadonlyArray<readonly [number, number]>,
    wallTall: 4.1,
    wallThick: 0.95,
    /** The stretches of that left out for a way in, and those with notches
     *  along the top. */
    postern: [3, 4] as const,
    notched: [13, 14, 15, 16],
    /** The gate: which stretch, how far along it, half its width and where
     *  its arch springs from. */
    gate: {edge: 18, along: 4.6, half: 0.95, spring: 2.15},
    terrace: 1.7,
    terraces: [
      [
        [12.6, 11.5],
        [-14.6, 11.5],
        [-14.6, 15.9],
        [12.6, 15.9],
      ],
      [
        [14.6, 2.8],
        [19.2, 2.8],
        [19.5, -5.8],
        [22.6, -20],
        [13, -18.2],
        [13.6, -15],
        [14.6, -11.5],
      ],
      [
        [16.4, 10],
        [23.4, 9.9],
        [25, 18.4],
        [22.8, 19.2],
        [12.6, 16],
        [12.6, 12.8],
        [16.4, 12.8],
      ],
      [
        [12, -15],
        [12, -11.5],
        [-7, -11.5],
        [-7, -15.2],
      ],
      [
        [-20.9, -9.8],
        [-24.9, -11],
        [-25.8, -19.1],
        [-20.2, -18.2],
        [-16.8, -16.4],
        [-16.8, -9.8],
      ],
    ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
    /** The low walls that hold those up on the inside. */
    retaining: [
      [
        [12.6, 11.5],
        [-14.6, 11.5],
      ],
      [
        [14.6, -11.5],
        [14.6, 2.8],
      ],
      [
        [14.6, 2.8],
        [19.4, 2.8],
      ],
      [
        [13.6, -15.4],
        [14.6, -11.5],
      ],
      [
        [16.4, 10],
        [19.4, 10],
      ],
      [
        [-7, -11.5],
        [12, -11.5],
      ],
      [
        [12, -11.5],
        [12, -15.4],
      ],
      [
        [-16.8, -16.6],
        [-16.8, -9.8],
      ],
      [
        [-16.8, -9.8],
        [-20.9, -9.8],
      ],
    ] as ReadonlyArray<
      readonly [readonly [number, number], readonly [number, number]]
    >,
    steps: {at: [-16.8, 13.6] as const, wide: 3, count: 7},
    towers: [
      {
        ring: [
          [719.8, 802.1],
          [726.3, 797.9],
          [731.5, 805.9],
          [725, 810.1],
        ],
        ragged: 2.6,
        tall: 8.9,
      },
      {
        ring: [
          [689.8, 801.4],
          [697.3, 797.1],
          [702.2, 805.4],
          [694.6, 809.7],
        ],
        ragged: 0.5,
        tall: 8.7,
      },
    ] as ReadonlyArray<{
      ring: ReadonlyArray<readonly [number, number]>;
      ragged: number;
      tall: number;
    }>,
    tower: {
      thick: 1.15,
      levelHeight: 2.9,
      windowW: 0.5,
      windowH: 0.95,
      sill: 1.2,
      spacing: 4.2,
      doors: true,
      gables: false,
      pitch: 0,
      cross: 0,
      follow: false,
    },
    /** The house and its yard: each wall's ends, its height, how thick, how
     *  broken, and its openings as along, along, up, up. */
    house: [
      {
        line: [
          [8.6, 5.2],
          [-9, 5.2],
        ],
        tall: 4.6,
        thick: 0.8,
        ragged: 1.3,
        openings: [
          [2.4, 3.5, 1.1, 2.6],
          [6, 7.1, 1.1, 2.6],
          [9.4, 10.5, 1.1, 2.6],
          [14, 15.1, 0, 2.2],
        ],
      },
      {
        line: [
          [-3.6, -3.4],
          [-3.6, 5.2],
        ],
        tall: 5.4,
        thick: 0.8,
        ragged: 0.8,
        openings: [
          [2.6, 3.7, 0.9, 1.9],
          [2.6, 3.7, 3.1, 4.2],
          [5.4, 6.4, 0, 2.1],
        ],
      },
      {
        line: [
          [-9, -3],
          [-9, 5.2],
        ],
        tall: 1.2,
        thick: 0.7,
        ragged: 0.5,
        openings: [[3.4, 4.6, 0, 3]],
      },
      {
        line: [
          [-9, -3],
          [-3.6, -3],
        ],
        tall: 2.4,
        thick: 0.7,
        ragged: 1.4,
        openings: [],
      },
      {
        line: [
          [3.4, -1],
          [3.4, 5.2],
        ],
        tall: 2.2,
        thick: 0.7,
        ragged: 1.2,
        openings: [[2, 3, 0, 3]],
      },
      {
        line: [
          [-3.6, -3.6],
          [4.6, -3.6],
        ],
        tall: 1.7,
        thick: 0.7,
        ragged: 0.9,
        openings: [[4, 5.2, 0, 3]],
      },
      {
        line: [
          [11.4, 3],
          [11.4, -7.8],
        ],
        tall: 1.5,
        thick: 0.7,
        ragged: 0.4,
        openings: [],
      },
      {
        line: [
          [11.4, -7.8],
          [-8, -7.8],
        ],
        tall: 1.35,
        thick: 0.7,
        ragged: 0.4,
        openings: [[8.6, 9.8, 0, 3]],
      },
    ] as ReadonlyArray<{
      line: readonly [readonly [number, number], readonly [number, number]];
      tall: number;
      thick: number;
      ragged: number;
      openings: ReadonlyArray<readonly [number, number, number, number]>;
    }>,
    /** The chimneys, on that cross wall and the tower: where, how wide and
     *  how high. */
    stacks: [
      [-3.9, -3.2, 1.25, 8.6],
      [-3.9, 4.9, 1.25, 8.2],
      [6.6, 5, 1.1, 7.2],
    ] as ReadonlyArray<readonly [number, number, number, number]>,
    slab: [-28.6, 6.6, 5.6, 3.4] as const,
    /** Where, how far it spreads and how many bushes. */
    gorse: [
      [24, -26, 4, 10],
      [28, -21, 3, 7],
      [31, -9, 3, 6],
      [40, -27, 5, 9],
      [47, -18, 6, 8],
      [52, 8, 6, 7],
      [-40, -50, 6, 6],
    ] as ReadonlyArray<readonly [number, number, number, number]>,
    /** Bracken on the mounds outside the walls, brown as it is for most of the
     *  year: the corners of each, how high it is, and how many plants. */
    mounds: [
      {
        ring: [
          [12.8, -22.5],
          [-22, -22.5],
          [-19, -27],
          [-14, -30],
          [-2, -34],
          [12, -33.6],
        ],
        tall: 1.7,
        many: 260,
      },
      {
        ring: [
          [23, 25],
          [8, 31],
          [-3, 35.5],
          [-21, 34],
          [-34, 24],
          [-34, 19],
          [-24, 27],
          [-10, 28],
          [5, 23],
          [20, 22],
        ],
        tall: 1.2,
        many: 230,
      },
    ] as ReadonlyArray<{
      ring: ReadonlyArray<readonly [number, number]>;
      tall: number;
      many: number;
    }>,
    bracken: [0x6b6040, 0x625a3b, 0x746746, 0x5c5f37],
    furze: [0x7d8330, 0x9a8f28, 0x6c7a30],
    blossom: [0xf0bd1c, 0xe0a60f, 0xf6cf45],
  },
  /** The harbour light on Charles Fort, metres, measured off a photograph by
   *  its door, which is taken as 2 m. */
  light: {
    /** The corner of the fort it stands in, and how far in from the wall
     *  ahead of it and the one to its right. */
    near: [1580.6, 1124.6] as const,
    in: [3.6, 3.5] as const,
    wide: 3.4,
    room: 2.3,
    /** The lantern: across half of it, up to the glass, and the glass. */
    lantern: 0.98,
    sill: 1.5,
    glass: 0.9,
    /** Which way the glass looks, and the red part of it: degrees round
     *  from the right-hand side toward the sea. */
    window: [-70, 150] as const,
    redGlass: [-62, -30] as const,
    rail: 1.1,
    white: 0xe9e9e4,
    red: 0xa3222a,
    green: 0x0f4a35,
  },
  /** The blockhouse stands on a ledge: the ground is level this far out
   *  from its walls, and back to the hillside over as much again. */
  blockhousePad: 6,
};

/** What is left standing of each kind of roofless building. See `Ruin` in
 *  world/masonry.ts for what each number is. */
export const RUINS = {
  /** The barrack blocks of Charles Fort: two tall storeys of rubble stone,
   *  rows of windows, a gable and a stack at each end. */
  barrack: {
    height: 6.8,
    thick: 0.75,
    levelHeight: 3.2,
    windowW: 1,
    windowH: 1.55,
    sill: 0.95,
    spacing: 3.1,
    doors: true,
    gables: true,
    pitch: 0.75,
    ragged: 0.7,
    cross: 9,
    follow: false,
  },
  store: {
    height: 3.9,
    thick: 0.65,
    levelHeight: 3.5,
    windowW: 0.9,
    windowH: 1.3,
    sill: 1,
    spacing: 3.4,
    doors: true,
    gables: true,
    pitch: 0.75,
    ragged: 0.8,
    cross: 0,
    follow: false,
  },
  /** Too small to have been more than a well-head or an oven: a low ring. */
  footing: {
    height: 1.1,
    thick: 0.45,
    levelHeight: 3,
    windowW: 0,
    windowH: 0,
    sill: 0,
    spacing: 3,
    doors: false,
    gables: false,
    pitch: 0,
    ragged: 0.3,
    cross: 0,
    follow: false,
  },
  /** The blockhouse: walls a gun could not knock down, low wide ports. */
  blockhouse: {
    height: 4.6,
    thick: 1.5,
    levelHeight: 4.6,
    windowW: 1.3,
    windowH: 0.9,
    sill: 1.4,
    spacing: 4.5,
    doors: false,
    gables: false,
    pitch: 0,
    ragged: 0.9,
    cross: 0,
    follow: false,
  },
};

/**
 * Buildings that stand on made ground the height data has not got: a quay
 * built out over the shore reads there as a slope into the sea, and a
 * building on it would stand on a wall three storeys high. The ground in
 * each circle is brought down to the one height.
 */
export const SITES = [
  // The Trident Hotel, on its quay at World's End.
  {x: 292, z: 560, radius: 46, pad: 8, height: 2.4},
];

export const SHADOW = {
  /** Half-widths of the three squares of ground that have shadows, metres,
   *  each with its own picture: a doorway, a street, the town. All three
   *  grow as the camera climbs. */
  reach: [42, 210, 1500] as const,
  /** The last of them grows more slowly, being so big to begin with: by this
   *  much at each step up. */
  farGrows: [1, 1, 1.5, 2.2] as const,
  /** Where there is none of that one, as nothing far off is in shadow, the
   *  others double no more often than this: it covers all that is near. */
  nearGrows: 1,
  /** Nothing in the town moves and nor does the sun, so a shadow picture is
   *  good until the camera has gone somewhere else: it is redrawn once the
   *  square ought to have moved this share of its half-width. A game that
   *  adds things that move will want the nearest redrawn every frame. */
  slack: 0.07,
  /** Camera heights at which the squares double, metres. */
  growAt: 45,
  /** How far ahead of the camera a square is centred, as a share of its
   *  half-width, so most of it is in front and little is wasted behind. */
  ahead: 0.72,
  /** Going quickly, one would be due nearly every picture. So there are this
   *  many pictures between one and the next, unless the camera has gone this
   *  share of the half-width, when it would soon be out of the square. */
  apart: 6,
  soonest: 0.3,
  /** Coming down, a square halves only this much lower than where it doubled,
   *  or flying along at that height would have it made over and over. */
  settles: 0.85,
  /** For each of the three, how far off small parts of buildings and the
   *  ground's own detail are kept in it, as a share of what the picture has. A
   *  dot of the widest is metres across, and most of them are far less. */
  detail: [1, 0.5, 0.2] as const,
  /** All that there is for a kilometre and a half each way goes in the widest,
   *  in one go, and the picture waits for it: that was felt as a stutter every
   *  hundred metres. So but for the best device there is less of it: none of
   *  the parts of buildings that are smaller than this many of its dots, this
   *  share of the trees, each the bigger for it, and the ground with this share
   *  of the detail it would have. Nothing is drawn at all that is not as tall
   *  as `least` from top to bottom, nor the hedges, which are not either. */
  wide: {least: 1, trees: 0.5, ground: 0.4, hedges: false},
  /** And the one before it, which was then the most to draw of the three. It is
   *  of what is near enough to be looked at, so it only goes without what was
   *  found to make no odds, by comparing pictures dot by dot with the sun high
   *  and low: what is smaller than one of its dots, some of the detail of the
   *  ground, and the moored boats, which shade little but themselves. Half the
   *  trees was ten times as many dots as all of that, and hedges were more too. */
  middle: {least: 1, trees: 1, ground: 0.4, hedges: true},
};

/** The person you are, in front of the camera: src/person. Metres, seconds and
 *  radians. */
/** Stood on the grain in the hopper they go slowly down into it, and quicker
 *  the deeper they are: metres a second, and how much of that again for every
 *  metre. At `deep`, metres, the top of their head is well under, and they come
 *  out of the bottom; and the camera goes down with them only so far as `seen`,
 *  or it would be in the grain too. Then how deep they are while they wade, how
 *  quickly they come up to that, and how much slower they are for being right in
 *  it. Once their head is `under` there is no wading out. */
export const GRAIN = {
  deep: 2,
  seen: 0.85,
  under: 1.7,
  /** How far under the bottom of it their feet are as they come out. */
  tall: 1.85,
  sinks: 0.09,
  faster: 1.3,
  /** What comes out with them: how many grains, over how long, seconds; how far
   *  across, metres; and how long it lies there. */
  falls: {many: 420, takes: 1.5, wide: 0.42, stays: 9, colour: 0xd9b163},
  wades: 0.2,
  rises: 0.5,
  slows: 0.65,
};

/** With gravity, which is a choice in the settings: nobody flies, and they
 *  climb instead. See core/climber.ts. */
export const CLIMB = {
  /** How high the up button makes them jump, metres. */
  jump: 1.4,
  /** Garden walls up to this much over their feet they go over at a run, as
   *  they do without it; and any higher they climb. */
  hop: 1.5,
  /** They take hold of a post that stands this much over their feet, this
   *  near, metres, and no further than this off the way they are going. */
  least: 1.3,
  reach: 0.6,
  aim: 0.32,
  /** And of a wall once they have pushed at it for so many seconds, as near
   *  to straight on as this: 1 is dead straight. Less, and they slide along. */
  waits: 0.12,
  square: 0.72,
  /** How far in front they feel for one, metres. */
  feel: 0.22,
  /** Metres a second up and along; and down it, with the button held. */
  up: 3.4,
  side: 2,
  slides: 9,
  slideFaster: 12,
  /** How far off the bark or the paint their middle is, metres; and the most
   *  of a trunk's thickness there is where they hold it: it is only as thick
   *  as `trunkThick` at the ground. */
  off: 0.3,
  thickest: 0.22,
  settles: 12,
  /** Over the top once their feet are this far below it: how far in they go,
   *  the first there is room for; how much higher that may be; and how long
   *  it takes, seconds. */
  hands: 1.1,
  over: [0.45, 0.7, 1, 1.4] as const,
  above: 1.4,
  hauls: 0.45,
  /** A bridge no more than this over their feet they are pulled up on to, and
   *  this far in over the edge of it at the most. */
  deck: 4.2,
  inward: 1.3,
  /** As deep as this, something is only a ledge on the way up, metres; and no
   *  further out than this over their heads they can get round the edge of
   *  what juts out, like the rim of the grain hopper. */
  ledge: 1.7,
  round: 1.6,
  /** A ladder: how far to the side of it they can be, metres, how near in
   *  front, and how straight at it they have to go; how far off the rungs
   *  their middle is; and how fast they go up it, metres a second. */
  ladder: {aside: 0.7, reach: 0.8, square: 0.6, off: 0.3, up: 2.6},
  /** The camera is this many times as far back from a tree or a post. */
  back: 1.6,
  /** And there are no leaves between it and this far beyond them, metres. */
  gap: 0.6,
  /** How near a wall they are drawn, metres from it to their middle. */
  close: 0.34,
  /** Pushing up while steering away they jump off it, this fast, metres a
   *  second: out, and up. */
  leap: {out: 6, up: 5.5},
  /** The most they fall at, metres a second; and any fall faster than this
   *  has them down on one knee. */
  falls: 42,
  hard: 13,
  /** In the air they are only steered this quickly. */
  drift: 1.4,
  /** Up off one knee they go this high, metres. How fast they can be
   *  steered up there, metres a second; the launch is over once they are going
   *  up no faster than `slows`; and how big the bang is when they land. */
  hero: {
    high: 48,
    across: 15,
    slows: 9,
    bang: 1.25,
    /** Sent to a place with a double tap it goes as high as that, or this share
     *  of how far off it is if that is more, but no higher than `most`; and
     *  always this far over where it comes down, metres. */
    aimed: {rises: 0.22, most: 190, over: 14},
  },
  /** A roof steeper than this is slid down when the stick is let go of; and run
   *  up, along or down when it is not. It is felt for this far either side.
   *  They are let stand on one for so long, seconds. */
  slip: {
    from: 0.3,
    most: 2.4,
    feel: 0.8,
    after: 0.2,
    faster: 13,
    rubs: 0.35,
    stops: 14,
    steer: 6,
    /** But not off a chimney: which is anywhere this near to one, metres,
     *  with their feet more than so much over the top of the roof. */
    chimney: {round: 0.85, over: 0},
    /** The same for what is made to be slid down, which is steeper and
     *  smaller: world/slides.ts. */
    chute: {feel: 0.3, most: 6},
    /** And the ground, which is felt for this far each way, metres, and which
     *  they can run up as ever. Let go of on any as steep as `from` they
     *  slide; with down held it need only be as steep as `held`, which is
     *  still a proper bank, steeper than nearly every street. Either way it
     *  has to go down `deep` in the next `long` metres: a bump or the last bit
     *  of a slope is nothing to slide down. Once going they go on until it is
     *  less than `keeps`. Let go of again they are slowed by `drags`, and on
     *  the flat at the bottom by `stops`. */
    ground: {
      feel: 1.2,
      from: 0.45,
      held: 0.2,
      deep: 1,
      long: 5,
      keeps: 0.1,
      drags: 1.2,
      stops: 5,
    },
    /** How high their hips are, sat down, metres, before they lean back:
     *  which lifts them a little. */
    seat: 0.05,
    /** Going faster than this, metres a second, the camera comes round behind
     *  them, this quickly, to see where they are going. */
    follows: {over: 2, rate: 1.3},
  },
  /** Sent to a place, they are put down on the ground this far from it,
   *  metres: the nearest and the furthest there is a look. */
  stand: [14, 160] as const,
  /** And how far round from the side it is looked at from, radians, in the
   *  order they are tried. */
  turns: [
    0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3.1,
  ] as const,
};

export const PERSON = {
  /** How far through a reach with each hand they get for each metre climbed,
   *  radians: all the way round is one of each. */
  climbs: 2.8,
  /** Metres a second with the stick pushed all the way. Quicker than anyone
   *  runs, as the town is half a kilometre across; but not so quick that
   *  their legs are a blur. */
  run: 8,
  /** On a running track they go flat out: how fast, how far they lean into it,
   *  and how quickly they get up to it and ease off again. A lap is 20 s. */
  sprint: 13,
  sprintLean: 0.46,
  sprintUp: 2.4,
  /** The longer they sprint the quicker they get, up to this, metres a second,
   *  after so many seconds of it; and they lose it again this many times as
   *  quickly. From this share of the way the wind streaks past them. */
  fastest: 25,
  builds: 6,
  loses: 3,
  windFrom: 0.6,
  /** The view is this much wider at the very fastest, degrees. */
  paceWider: 9,
  /** Faster than this they run rather than walk. */
  walk: 2.6,
  swim: 4.5,
  /** Their feet are this far under when they float: they swim with their
   *  back just out of the water, and wade where it is shallower. */
  floats: -0.97,
  /** What they can step up on to without a jump; and out of the water, which
   *  has to be as much as the side of a pier. */
  step: 0.8,
  climbOut: 3.7,
  /** Off the edge of something they fall, this much faster every second. */
  gravity: 18,
  /** They follow the ground down if it drops no more than this in a frame,
   *  or they would hop all the way down every hill. */
  hug: 0.4,
  /** How quickly they turn to the way they are going, and how quickly one
   *  way of holding themselves becomes another. */
  turn: 9,
  settle: 9,
  /** How far they lean over to fly, and at what speed that is all the way. */
  prone: 1.25,
  proneAt: 16,
  /** Flying, they lean into a turn: so many radians for each radian a second
   *  they turn, and never more than this; how quickly it comes and goes; and
   *  the speeds, metres a second, at which it starts and is all there. */
  bank: {each: 0.35, most: 0.45, ease: 5, from: 2, full: 11},
  /** How tall each choice is, against the middle one. */
  heights: [0.86, 1, 1.12] as const,
  /** Their shadow: pixels each way, metres from the middle of them to its
   *  edge, how dark, and how far it falls before it has faded away. */
  /** The picture of theirs is this many dots across: fewer, and the tubes of a
   *  bicycle come out as crumbs. */
  shadow: {
    size: 512,
    reach: 1.7,
    dark: 0.92,
    fades: [5, 26] as const,
    /** And how high up they are as it begins to go, metres, and when it is
     *  gone and not drawn any more. */
    aloft: [8, 14] as const,
    /** It is drawn of the same thing made of pieces about this big, metres:
     *  render/rough.ts. That is from a twentieth to a third of the
     *  triangles, and moves the edge of it by a dot or two. */
    rough: 0.05,
  },
};

/** Coming down from high up with the down button held: core/flyCamera.ts for
 *  the fall, person/person.ts for the landing, person/rush.ts for the rest. */
export const DIVE = {
  /** It begins once the button has been held this long, seconds, with at least
   *  this many metres still to go. Letting go ends it. */
  held: 0.7,
  from: 28,
  /** They fall this much faster every second, up to this, metres a second:
   *  from the first look, over the harbour, it is about two seconds down. */
  faster: 30,
  most: 130,
  /** How quickly the camera comes over the top of them, and goes back; how far
   *  down it looks, as near to straight as leaves some sense of which way is
   *  forward; and how much further off it is, and wider its view, degrees. */
  over: 2.6,
  back: 3.2,
  pitch: -1.28,
  off: 1.45,
  wider: 16,
  /** They get their feet under them this long before the ground, seconds; and
   *  stay down on one knee this long, all but the last bit of it held fast. */
  ready: 0.22,
  kneel: 0.95,
  stuck: 0.7,
  /** Into the water, they are this long coming up. How far they go down is
   *  how deep a hollow they make: CANNON.hollow. */
  under: 0.9,
  /** The jolt the camera gets, metres. */
  jolt: 0.16,
  /** All the while the camera comes back to looking this far down, so that
   *  they are seen from behind when they land. */
  level: -0.2,
  /** Any slower than this and it is only a landing; and at this it is as big
   *  as they come. Metres a second. */
  gentle: 24,
  hard: 90,
  wind: {
    streaks: 420,
    /** The box they are in, how thick they are, and how long for each metre a
     *  second. */
    wide: 22,
    tall: 34,
    thin: 0.018,
    stretch: 0.05,
    strength: 0.5,
    bright: 2.2,
    /** Running, they are in a box this many times the size, close round them;
     *  and each is so many times as long, for its speed. */
    near: 0.42,
    longer: 2.2,
  },
  puff: {
    clouds: 90,
    bits: 320,
    seconds: 1.7,
    /** In the same measure as the sun's light: see SKY.sunIntensity. */
    light: 1.45,
    /** How far up it is drawn after somebody leaving, metres. */
    chase: 24,
    dust: {thick: 0.24, cloud: 0xb3a792, bits: [0x7d7466, 0xa89c88]},
    grass: {thick: 0.13, cloud: 0x9da37c, bits: [0x4f8a2a, 0x86b545]},
    water: {thick: 0.12, cloud: 0xeaf6fa, bits: [0xffffff, 0xb4dcea]},
  },
};

/** Going up off one knee: down is held on the ground, and then up. */
export const LAUNCH = {
  /** They have to have knelt for this long first, seconds: hardly at all, and
   *  not until the ripples of TREMOR show. It has been four, and two, and a
   *  child who wants to jump does not want to wait for it. */
  charge: 0.12,
  /** Up has to come within this long of letting go of down, seconds; and they
   *  stay on their knee for this much of it. */
  within: 0.9,
  waits: 0.35,
  /** A double tap on a place has this long, as it takes two of them. */
  taps: 2.5,
  /** Up pressed twice, the second within this long of the first, seconds, does
   *  it with no kneeling, from the ground or the air, and lasts as if held.
   *  Nearer the ground than this, metres, the ground feels it too. */
  twice: 0.4,
  near: 6,
  /** Metres a second straight up at first, and how quickly that is lost. */
  speed: 75,
  fades: 1.25,
  /** How long it lasts with the button held, and for only a tap of it. */
  lasts: 2.4,
  tap: 0.55,
  /** The camera goes up with them, tilted down so as to see what they have
   *  left on the ground: how far it tilts, how far it is left below them,
   *  metres, how much further off it is, and how much wider, degrees. */
  pitch: -0.42,
  lag: 0.9,
  off: 1.75,
  wider: 14,
  power: 1.9,
};

/** Going up like that out of the water, which is blown away from under them on
 *  all sides: play/spray.ts for what flies, render/air.ts for the hollow. */
export const BLAST = {
  /** The bowl it is pressed into, in the same measure as CANNON.hollow: much
   *  wider than somebody falling in makes, and no deeper, as it is pushed down
   *  and not gone through; and open for longer, so that it is still there to
   *  look down into from on the way up. */
  hollow: {
    deep: [0.5, 0.6] as const,
    wide: [1.4, 1.1] as const,
    open: 1.7,
    spout: 0.3,
  },
  /** The camera looks this far down into it, for so many seconds, and how
   *  quickly it goes over to that and comes back. */
  camera: {pitch: -1.2, lasts: 1.25, over: 9, back: 2.5},
  /** How thick the cloud is that is drawn up after them: thin, next to
   *  DIVE.puff.water, or it is all that can be seen of it. */
  cloud: 0.025,
  /** What is thrown out, low and fast, from a ring this far from the middle,
   *  metres: how fast outwards and upwards, metres a second. */
  drops: 480,
  ring: [0.5, 1.6] as const,
  out: [4, 11] as const,
  up: [1.5, 6] as const,
  /** And the mist that rolls out over the water with it. */
  mist: 44,
  mistOut: [5, 15] as const,
};

/** What the ground does while down is held on one knee: it ripples, and what is
 *  loose on it begins to jump. */
export const TREMOR = {
  /** It begins after this long on the knee, seconds, and this long is all it
   *  will be. They can go up long before that (LAUNCH.charge), with
   *  less of a bang; and it is gone in about a third of a second once they
   *  are, or have thought better of it. */
  from: 0.7,
  full: 4,
  stops: 6,
  /** How far from them it reaches, metres, at first and in the end. */
  near: 1.6,
  far: 5.5,
  /** The ripples: how far apart, metres; how quickly they go out, metres a
   *  second; how steep the ground looks on the side of one; and how much
   *  lighter and darker it goes, which is all that shows of them in the
   *  shade. Slight: this is a road, and not a pond. */
  apart: 0.62,
  speed: 2.3,
  steep: 0.15,
  shade: 0.07,
  /** How far blades of grass are thrown about by it, metres. */
  grass: 0.05,
  /** What jumps: how many, and how many times a second the slowest and the
   *  quickest come down. How high follows from that, as it does for anything
   *  that is thrown: gravity / (8 x times x times), so 70 cm and 11 cm. */
  bits: 260,
  slow: 1.32,
  quick: 3.4,
  /** And how light it is, against what flies up in a landing. */
  dim: 0.6,
  /** Chips of the road itself. */
  grit: [0x6f6f70, 0x9c9a97] as const,
  /** How much bigger the bang is if they waited for all of it. */
  bang: 0.35,
};

/** Going over a wall that they run at, and back down on to the ground. */
/** The wall of light round the edge of the map: see world/forceField.ts. */
export const BARRIER = {
  /** This far in from where the map stops, metres, so that what is beyond it
   *  looks like more of the same. */
  inset: 30,
  /** From under the sea to over the highest anybody can fly. */
  low: -60,
  high: 2400,
  /** They are stopped this far short of it, and it starts to show this far
   *  off; metres, for somebody drawn at their own size. */
  short: 2.2,
  seen: 60,
  /** Slowing down for it, metres a second for each metre still to go. */
  brake: 2,
  /** How solid it ever gets, so that there is always a view through it. */
  most: 0.82,
  /** One cell of its pattern, as a share of how much of it can be seen. */
  cell: 0.045,
  color: 0x59c8ff,
  /** When they ask to go beyond it: how long it shows, seconds; how wide, as
   *  a share of how far off it is and at the least, metres; and how bright,
   *  next to what is seen from up close. */
  flash: {lasts: 1.5, wide: 0.55, least: 30, bright: 2.2},
  /** A tap on the sky is only for the edge if that is nearer than this. */
  sky: 600,
  /** In front of the water and behind the spray. */
  order: 5,
};

/** The low stone sail on the Pier Road, which is gentle enough to be ridden up
 *  and shot off the top of: world/slides.ts has which ones are. */
export const RAMP = {
  /** One that rises more than this for each metre along is only a wall. */
  steepest: 1,
  /** On foot and on a horse: how fast they have to be going up it at the top to
   *  leave it, metres a second, or they only go over. A walk is 1.5 and a run is
   *  4.8. And how fast they go up it at the very most, along the slope: a horse
   *  at a full gallop would be over the top of the town. */
  least: 2.6,
  most: 18,
  /** What pulls them down again, which is only what there really is: HOP.gravity
   *  is brisker, to have a jump over and done with. And how much they can steer
   *  up there, which is hardly. */
  gravity: 9.81,
  drift: 0.35,
  /** On wheels: how much faster the ground has to be dropping away than they are,
   *  metres a second, to leave it. */
  lets: 1,
  /** How soon the nose comes round to the way it is going in the air, a second,
   *  and how much of the way. It lands on the back wheels, or flat. */
  noses: 1.6,
  follows: 0.55,
  /** How much of the speed it lands with it bounces up again with, if that is as
   *  much as this, metres a second. */
  bounce: 0.16,
  hard: 3,
};

export const HOP = {
  /** What counts as one: this much to this much over the ground, metres,
   *  starting no higher up than this, and no shorter than this. Lower than
   *  that is a kerb, which they step up. */
  least: 0.35,
  most: 3.6,
  under: 1.2,
  short: 0.3,
  /** Their feet clear the top by this much. */
  clear: 0.18,
  /** Come down on the top, they stand on it: this far either side of a face of
   *  it, and if their feet are no further under it than that, metres. */
  top: {wide: 0.24, under: 0.2},
  /** How fast they come down, faster every second: brisker than falling off
   *  something, so that it is over quickly. */
  gravity: 24,
  /** How far ahead they see one coming, in seconds and at most in metres; and
   *  the least time they take to get up over it, seconds. */
  sees: 0.6,
  furthest: 10,
  soonest: 0.1,
  /** A hedge is as thick as it is high. So a horse goes this much further over
   *  it, metres, for what sticks up out of it; is highest this far past the
   *  near side of it, which is the middle; and goes higher the slower it is,
   *  to be up for long enough, but by no more than this. */
  hedge: {over: 0.4, half: 0.65, most: 0.9},
  /** Finding a way somewhere, one seems this many metres further: they go by
   *  the gate if it is handy, and over the wall if it is not. */
  toll: 7,
  /** And the bars beside a flight of steps this many: see world/bars.ts. They
   *  are only jumped if it is a long way round. */
  barToll: 145,
};

/** The bars beside steps, which are to be jumped and not run over:
 *  world/bars.ts. */
export const BARS = {
  /** How far off one their middle is kept, metres. Less than from a wall: up
   *  the Stony Steps there is hardly a metre on each side of the rail. */
  room: 0.28,
  /** Feet this little below the top of it are over it; and this far below the
   *  bottom of it they are underneath. */
  over: 0.2,
  under: 1.7,
  /** What is drawn this near the line of one is part of it. */
  same: 0.12,
  /** The share of their speed that they go round the end of one with. */
  slides: 0.8,
};

/** The go-kart: kart/physics.ts for how it goes, kart/kart.ts for the rest.
 *  Newtons, kilograms and metres, and much as a real one that size is. The
 *  sizes are the model's: models/kart.py. */
export const KART = {
  /** Where the red one is parked: in the car park across the road from
   *  Perryville, with its nose to the way out. The rest are in KARTS. */
  parked: {x: 84.4, z: 32.2, yaw: 0.97},
  /** Got out of, it is back there once nobody has been able to see it for so
   *  many seconds. They can see it if they are this near, metres, whichever
   *  way they look, or it would be gone whenever they turned round; and it is
   *  looked for this often, seconds, as high up as this. */
  returns: {after: 1, near: 20, every: 0.25, high: 0.9},
  /** It and whoever is in it; how hard that is to turn, kg m²; how high up the
   *  weight is, and how far forward of the middle of the wheels; and how much
   *  of its lean the front tyres take. */
  weight: 155,
  twist: 34,
  high: 0.26,
  middle: -0.07,
  leans: 0.42,
  gravity: 9.81,
  /** Half the way from one axle to the other, and across. */
  axles: 0.525,
  track: {front: 0.52, back: 0.545},
  wheels: {front: 0.13, back: 0.14},
  /** Times a second that the tyres are worked out. Any fewer and they shake:
   *  they are very stiff, and there is not much of it. */
  beats: 600,
  /** How the grip of a tyre goes with how much it slides. It is most at about
   *  a sixth of the speed it is going, and then less: `shape` is how much. The back ones are
   *  wider, and hold on that much better. */
  tyre: {stiff: 10.5, shape: 1.42, least: 1.6, leastAlong: 4, wider: 1.1},
  /** What it is on: the grip, as a share of the weight; what holds it back, as
   *  a share of the weight, and for each metre a second; and how much of the
   *  engine gets through. Grass is slow, not slippery: it holds on as the road
   *  does, and gets to about a third of the speed. That is from the engine
   *  giving less as well as from the drag, as flat out against drag alone the
   *  back tyres have nothing left to hold on with, and it spins round. */
  ground: {
    road: {grip: 1.3, drag: 0.02, thick: 2, pull: 1},
    grass: {grip: 1.3, drag: 0.07, thick: 45, pull: 0.5},
    sand: {grip: 0.55, drag: 0.13, thick: 50, pull: 1},
  },
  /** The engine: the most it pulls, its power in watts, how fast it can turn
   *  the wheels, how much it holds back with a foot off, and what there is to
   *  get spinning. 22 metres a second is 80 km/h. */
  engine: {force: 900, power: 12500, most: 23, idle: 45, inertia: 13},
  /** How fast the engine will take it at each speed there is to pick, metres a
   *  second; the fastest is all that it has. Beyond that it is held back this
   *  hard, newtons, or picking a slower one on a hill would do nothing. */
  speeds: {slow: 8, medium: 15, fast: 23},
  holds: 500,
  air: 0.42,
  /** The most the brakes pull, and how much of that is at the front. */
  brake: {force: 2000, front: 0.48},
  /** The handbrake. How much the front brakes help if it is pulled going
   *  straight; how firmly it is kept straight then; the fastest it can whirl
   *  round in a bend, radians a second; and how much more it throws up, and how much bigger the bits are. */
  lever: {front: 0.55, steady: 7, whirl: 2.8, throws: 4, clods: 1.6},
  /** There is no reverse on a real one: they get out and push. This is that
   *  fast. It waits so long after stopping; and it is kept `steady`, or with
   *  the wheels that steer behind it would whirl round at a touch. */
  reverse: {speed: 8, force: 900, after: 0.12, steady: 9},
  /** How quickly a foot goes down, a second. */
  foot: 5,
  /** The furthest the wheels turn, radians, and how much more than the tyres
   *  can use at speed; and how quickly they go over and come back. The
   *  steering wheel goes round further than they do. In a slide they swing
   *  this much of the way to where it is really going, by themselves; and
   *  steering into one helps by this much more than it ought to. They are all
   *  the way over by the time the stick is 1 / `reach` of the way, which is a
   *  bit short of its corners. And hard over the tyres hold on by up to `bites`
   *  more than they would, or no corner in the town could be got round at any
   *  speed worth going. */
  steer: {
    reach: 1.35,
    bites: 0.8,
    most: 0.52,
    beyond: 0.08,
    quick: 2,
    back: 3.4,
    trails: 0.75,
    catches: 5,
    /** How soon it turns as the front wheels say, a second, whatever the tyres
     *  make of it. A kart is so light that it needs none. */
    sure: 0,
  },
  /** The faster it goes, the gentler all of that is: from the one speed, metres
   *  a second, until by the other it is as gentle as this. A thumb a little way
   *  over then turns the wheels by only `little` as much as it would; they go
   *  this much further than the tyres can use, and over this quickly, or as
   *  `sharp` as that if it is all the way, with the engine let off by up to
   *  `lifts`; and unless the handbrake is pulled or the stick is hard over, the tail is held
   *  in by this much, a second, and the brakes let off by this share. Without
   *  it the last bit of the stick's way, or a touch of brake in a bend, spun
   *  it round. */
  gentle: {
    from: 5,
    to: 19,
    little: 0.4,
    beyond: 0.05,
    quick: 0.4,
    sharp: 2,
    lifts: 0.9,
    steady: 5,
    brakes: 0.7,
  },
  /** How much of the speed it hits a wall at it bounces off with, and how much
   *  it scrapes. */
  walls: {bounce: 0.28, rub: 0.3},
  /** How soon it lies as the ground does; how far it follows ground that falls
   *  away; and how much of its speed can go into being thrown up. */
  settle: 16,
  /** How far each way it goes by the lie of the ground, and not by a kerb. */
  hill: 2.4,
  hugs: 0.07,
  leaps: 0.2,
  /** How much a tyre slides before it squeals and marks the road, and when it
   *  does it all it can. */
  scrub: {from: 0.17, full: 0.5},
  /** The lines that leaves: how many pieces there can be, each so long, metres;
   *  for how many seconds; and how dark. */
  marks: {most: 1400, step: 0.18, lasts: 90, dark: 0.62},
  tyres: {front: 0.11, back: 0.165},
  /** Puffs a second off a tyre that is sliding all it can. */
  smoke: 26,
  /** What it bumps into things with: balls so far along it, this big, their
   *  middles this high; and its corners, for walls that are only a line, or
   *  the water. A wall no higher than `step` it goes over, and the ground may
   *  not be more than `ledge` over the slope that it is on. If it would take a shove
   *  of more than `shove` to be out of something, it is put back instead. */
  bumpers: {
    balls: [0.42, 0, -0.32],
    radius: 0.5,
    over: 0.66,
    long: 0.9,
    wide: 0.6,
    step: 0.32,
    ledge: 0.45,
    shove: 0.7,
    /** The furthest it goes, metres, before that is all looked at again. */
    stride: 0.42,
  },
  /** Places it had room, so far apart, metres, and how many are kept; and the
   *  seconds of trying forwards and back with it going nowhere, or of only
   *  one of them, as a bicycle's bar stays where it is put, before it is
   *  put back at one, which is to be so far off. */
  trail: {
    ...{every: 1, off: 2.6, most: 40, on: 0.5, back: 1, one: Infinity},
    /** So far from where it was, or turned by so much, is getting somewhere. */
    gets: 0.6,
    turns: 0.35,
  },
  /** Where whoever drives it sits; how many times further the steering wheel
   *  goes round than the road wheels do; and the middle of the steering wheel,
   *  half its width, how far it leans back, radians, how far up
   *  round the rim they hold it, radians, and where the wrists are from there,
   *  out, up and back; and where the pedals are:
   *  metres from the middle of the kart, up, and back. */
  seat: {side: 0, high: 0.215, back: 0.2, lean: -0.3, fits: 2},
  turns: 1.9,
  hands: {
    side: 0,
    high: 0.5,
    back: -0.13,
    wide: 0.15,
    leans: 0.756,
    hold: 0,
    grip: [0, 0.03, 0.035] as [number, number, number],
  },
  pedals: {side: 0, high: 0.185, back: -0.4, apart: 0.145},
  /** Near enough to get in, and how near they can walk to the middle line of
   *  it; how far off it can be seen; and how much of a mirror its metal is. */
  reach: 2.1,
  wide: 0.85,
  /** Half of how long that line is. */
  long: 0.45,
  /** The shadow under it with nobody in it, across and along. */
  shade: [1.9, 2.5] as [number, number],
  seenFrom: 260,
  shine: 0.8,
  /** The camera while it is driven: how high their eyes are, how far back, how
   *  far down it looks, how soon it comes round, and how much wider it sees at
   *  full speed, degrees. */
  camera: {eyes: 1.12, back: 1.72, pitch: -0.2, turn: 3.6, wider: 12},
  /** Seconds to put the helmet on. */
  helmet: 0.45,
};

/** Racing the go-kart round the town: src/racing. */
export const RACING = {
  /** The tracks. Each is places to go by, x and z, round and back to the first,
   *  which is where the line is; the roads between them are found on the map.
   *  Its times are kept under its `id`, so that is never to change. They are
   *  offered to whoever gets into the kart or a rally car, in this order, but
   *  for those only for the bicycles. */
  tracks: [
    {
      // For the bicycles: from their shop down to the pier road, along the
      // harbour, and back up through the narrow streets.
      id: "town-loop",
      name: "Town Loop",
      via: [
        [14, -17],
        [29, -5],
        [0, 38],
        [50, 95],
        [145, 200],
        [232, 367],
        [152, 401],
        [88, 283],
        [46, 170],
        [-60, 62],
        [-163, -14],
        // Not by the lane from here, which is full of tubs and benches.
        [-174, -124],
        [-135, -172],
        [-53, -262],
        [3, -205],
        [-8, -160],
        [-55, -74],
      ],
    },
    {
      id: "compass-hill",
      name: "Compass Hill",
      via: [
        [120, 18],
        [29, -2],
        [145, 204],
        [235, 380],
        [283, 490],
        [239, 536],
        [60, 399],
        [211, 659],
        [-139, 967],
        [-409, 1018],
        [-512, 1040],
        [-447, 869],
        [-284, 758],
        [-165, 390],
        [-288, 22],
        [-344, -164],
        [-337, -329],
        [-151, -417],
        [5, -518],
        [131, -779],
        [-88, -832],
        [87, -914],
        [161, -948],
        [358, -1001],
        [587, -717],
        [1242, -582],
        [600, -238],
      ],
      // By the lay-by at the top of Saint John's Hill.
      tight: [{from: [92, 414], to: [64.5, 399.5], side: "right"}],
      bales: [
        // Down the pier.
        [
          [36, 83],
          [262, 430],
        ],
        // Up Compass Hill, round the top of it, and back along to the town.
        [
          [78, 437],
          [197, 627],
        ],
        [
          [184, 739],
          [-451, 1042],
        ],
        [
          [-534, 982],
          [-177, 433],
        ],
        [
          [-184, 366],
          [-340, -281],
        ],
        [
          [-299, -334],
          [111, -613],
        ],
        // Either side of the hairpin, and the long way out over Ardbrack.
        [
          [99, -783],
          [-53, -819],
        ],
        [
          [-74, -859],
          [132, -931],
        ],
        [
          [409, -939],
          [1209, -591],
        ],
        // The R600 in from the crossroads there.
        [
          [1118, -486],
          [285, -26],
        ],
      ],
      short: 0.8,
    },
    {
      // From the ranch house on the Cork road up to Farranamoy, over to the
      // old station at Farrangalway, down to the Bandon road and in along that
      // to the hospital, and out the Cork road again.
      id: "farrangalway",
      name: "Country Lap",
      via: [
        [-262, -2550],
        [-326, -2943],
        [-276, -3222],
        [-574, -3294],
        [-689, -3327],
        [-736, -3056],
        [-795, -2866],
        [-836, -2519],
        [-1233, -2477],
        [-1597, -2317],
        [-1777, -2225],
        [-1460, -1985],
        [-1133, -1757],
        [-825, -1505],
        [-688, -1270],
        [-515, -998],
        [-412, -849],
        [-90, -836],
        [148, -939],
        [160, -1332],
        [4, -1453],
        [-180, -1503],
        [-308, -1647],
        [-214, -1820],
        [-335, -2147],
        [-236, -2315],
        [-249, -2487],
      ],
      bales: [
        // Up to Farranamoy; along from Farrangalway; the Bandon road; and the
        // straight north from the top of the town.
        [
          [-284, -2688],
          [-282, -3219],
        ],
        [
          [-855, -2515],
          [-1735, -2237],
        ],
        [
          [-1604, -2054],
          [-622, -1185],
        ],
        [
          [170, -1014],
          [168, -1283],
        ],
      ],
    },
  ] as ReadonlyArray<{
    id: string;
    name: string;
    via: ReadonlyArray<readonly [number, number]>;
    /** The straights with straw bales to be driven round, from where to where:
     *  see `bales`. */
    bales?: ReadonlyArray<
      readonly [readonly [number, number], readonly [number, number]]
    >;
    /** On a narrow road one may stop this far short of the middle, metres, for
     *  there to be room to go by; or there is none if it cannot reach it. */
    short?: number;
    /** Where there are tyres right along the edge of the road, and on
     *  which side of it: from where to where. */
    tight?: ReadonlyArray<{
      from: readonly [number, number];
      to: readonly [number, number];
      side: "left" | "right";
    }>;
  }>,
  /** The one that is picked in the go-kart unless they pick another. */
  usual: "compass-hill",
  offered: ["compass-hill", "farrangalway"] as ReadonlyArray<string>,
  /** The bales along a straight: so many in turn from one side and the other,
   *  this far apart, and then this far to the next of them, metres. Each comes
   *  out from the edge to `past` beyond the middle of the road, over `slope`
   *  metres, and is `flat` long there; or not so far, to leave as much as
   *  `leaves` to go by in. One may be moved on by up to `moves` to
   *  be clear of a side road. The others take them at `pace`, metres a second,
   *  going over by up to `crosses` a second, and look this far ahead. */
  bales: {
    row: 3,
    apart: 38,
    gap: 95,
    past: 0.8,
    leaves: 3.3,
    slope: 4,
    flat: 1,
    moves: 20,
    pace: 16,
    crosses: 4.2,
    sees: 17,
  },
  /** The line of light through each corner for a kart or a rally car:
   *  racing/guideLine.ts. All metres. It is for those that are a `grade` or
   *  slower, as RALLY.notes has them, and starts and ends so far outside of
   *  one. They see it from so far off, or so many seconds, whichever is more;
   *  and it comes and goes this quickly. Light runs along it, in so many waves
   *  a metre and so fast. It goes by a bale at up to `past`, for `flat` each
   *  side of it, and swings over and back in `swings`. */
  guide: {
    grade: 5,
    before: 20,
    after: 10,
    sees: 30,
    early: 2.6,
    comes: 5,
    goes: 6,
    wide: 1.9,
    high: 0.04,
    step: 0.8,
    clear: 1.4,
    eases: 3,
    colour: 0x38b6ff,
    waves: 0.7,
    runs: 9,
    bales: {before: 24, after: 16, past: 1.9, flat: 2.5, swings: 15},
  },
  /** The middle of the track is known this often, metres, and has its corners
   *  rounded off by going over it so many times. */
  step: 2,
  rounds: 10,
  /** How far each side is looked at for the edge of the road and for anything
   *  that would stop a kart; the edge there is the middle one of so many, or a
   *  side road would be taken for a wide bit; and the barriers stand this much
   *  outside it. A wall no further than `near` beyond that will do instead. */
  look: 7,
  middling: 17,
  outside: 0.75,
  near: 1.1,
  narrowest: 1.9,
  /** Metres outside the edge of the road instead of `outside`, where a track is
   *  `tight`, and how much is needed there for the row of tyres. */
  tight: {outside: 0.1, near: 0.7},
  /** How fast it comes in to go round the end of a wall that comes out to the
   *  road, for each metre along. */
  round: 0.3,
  /** The barriers: how far off they are drawn, and how far the camera goes
   *  before that is looked at again, metres. A bend tighter than `bend`, a share
   *  of a turn for each metre, has something solid on the outside of it. */
  seenFrom: 170,
  /** And the other karts, which are far more to draw than the bales are. */
  rivalSeenFrom: 150,
  every: 14,
  bend: 0.022,
  cones: 4,
  /** The grid: how far behind the line the first is, how far apart they are, and
   *  how far to each side of the middle. */
  grid: {from: 3.2, apart: 3.6, aside: 1.25},
  /** Seconds between the numbers before the start. */
  count: 0.9,
  /** In a race with friends, each screen has the others where it last heard that
   *  they were, and one of them drives whoever nobody is playing. How many times
   *  a second it says where those are; how quickly they are eased there, and from
   *  how far off they are just put there, metres; and how long after the last
   *  word of them another screen drives them for itself, seconds. */
  shared: {rate: 15, eases: 6, jump: 12, alone: 1},
  /** The other three: the colour of the kart, what whoever is in it has on, as
   *  the places in the lists in person/look.ts, how good they are, of 1, and
   *  where on the road they like to be, of 1 each way. */
  rivals: [
    {
      paint: 0x1f6fe0,
      look: {
        ...{body: 0, skin: 5, hair: 0, hairColour: 0, eyes: 0, extra: 0},
        ...{height: 2, top: 2, bottoms: 0, bottomsColour: 9, shoes: 8},
      },
      skill: 0.98,
      likes: 0.25,
    },
    {
      paint: 0x2faa4a,
      look: {
        ...{body: 1, skin: 0, hair: 7, hairColour: 3, eyes: 2, extra: 2},
        ...{height: 0, top: 7, bottoms: 2, bottomsColour: 6, shoes: 2},
      },
      skill: 0.94,
      likes: -0.3,
    },
    {
      paint: 0xf4b71c,
      look: {
        ...{body: 0, skin: 3, hair: 2, hairColour: 1, eyes: 0, extra: 3},
        ...{height: 1, top: 4, bottoms: 1, bottomsColour: 10, shoes: 0},
      },
      skill: 0.9,
      likes: 0,
    },
  ],
  /** The colour of the player's own, for the line at the top. */
  own: 0xd8231f,
  /** How the others drive: how hard they corner, brake and pull away, metres a
   *  second every second; the fastest they go; and how quickly they cross the
   *  road. */
  drives: {corner: 8, brake: 6.5, pull: 5, top: 21.5, crosses: 2},
  /** One that is ahead eases off, by up to `eases` once it is `over` metres in
   *  front, and one that is behind hurries by up to `hurries`: or whoever is
   *  playing is alone after the first minute, whichever way it goes. */
  together: {over: 160, eases: 0.28, hurries: 0.1},
  /** How big a kart is to another: a ball this big, so far to the front and the
   *  back of the middle; and how much they bounce. */
  bumps: {radius: 0.62, along: 0.42, bounce: 0.35},
  /** Over the line they are taken over and skid to a stop, steering this much;
   *  and seconds after that until there is anything to press. */
  home: {turn: 0.75, waits: 1.1, most: 6},
  /** How far past the line each of the others stops, metres. */
  parks: [34, 42, 50, 58],
  /** They are put back in the middle of it if they get this far off, metres, or
   *  have had a foot down for so long, seconds, and got nowhere. */
  rescue: {off: 2.5, tries: 2.5},
  /** Nosing into the edge, with the side of them this near it, turns them back
   *  along the track this quickly: or a child has to find reverse at every bend
   *  that they take too wide. */
  glance: {near: 0.65, turn: 3.2},
  /** Going back the way they came for so long, seconds, they are told. */
  wrong: 1.5,
  /** The best times that are kept. */
  kept: 10,
};

/** The bicycles outside Mylie Murphy's: kart/bikeShape.ts for what they look
 *  like. They go by the rules that the kart does, as something as narrow, with
 *  about half of its weight, and legs for an engine. Kinder legs than anybody
 *  has, or nobody would get up any of the hills. */
const BIKE = {
  ...KART,
  weight: 78,
  twist: 17,
  /** Next to nothing: it leans into a bend and does not lean out. */
  high: 0.05,
  middle: 0,
  axles: 0.49,
  track: {front: 0.14, back: 0.14},
  wheels: {front: 0.3, back: 0.3},
  ground: {
    road: {grip: 1.05, drag: 0.012, thick: 1, pull: 1},
    grass: {grip: 0.95, drag: 0.04, thick: 9, pull: 0.9},
    sand: {grip: 0.6, drag: 0.09, thick: 20, pull: 1},
  },
  /** Not pedalled it runs on. */
  engine: {force: 260, power: 2000, most: 12, idle: 5, inertia: 6},
  speeds: {slow: 4, medium: 8, fast: 12},
  holds: 220,
  air: 0.3,
  brake: {force: 640, front: 0.5},
  lever: {front: 0.4, steady: 7, whirl: 2.4, throws: 2, clods: 0.8},
  reverse: {speed: 1.8, force: 260, after: 0.2, steady: 9},
  foot: 7,
  steer: {...KART.steer, most: 0.62, quick: 2.4, bites: 0.7},
  gentle: {...KART.gentle, from: 4, to: 13, lifts: 0.5},
  smoke: 5,
  tyres: {front: 0.035, back: 0.035},
  bumpers: {
    ...KART.bumpers,
    balls: [0.45, 0, -0.4],
    radius: 0.32,
    long: 0.8,
    wide: 0.26,
    step: 0.3,
    stride: 0.3,
  },
  trail: {...KART.trail, one: 3},
  /** Where they sit, how far they lean over the bars, radians, and the bars,
   *  which turn as far as the wheel does; and the middle of the cranks, with
   *  how far out the pedals are. */
  seat: {side: 0, high: 0.78, back: 0.19, lean: 0.34, fits: 2},
  turns: 1,
  hands: {
    side: 0,
    high: 0.95,
    back: -0.23,
    wide: 0.24,
    leans: 0,
    hold: 0,
    grip: [0, 0.035, 0.05] as [number, number, number],
  },
  pedals: {side: 0, high: 0.28, back: 0.03, apart: 0.105},
  bike: {
    /** How long a crank is; how many times the wheels go round for each time
     *  that the pedals do; and how far a foot is up from a pedal and behind
     *  it. */
    crank: 0.13,
    gear: 2.6,
    sole: [0.085, 0.045] as const,
    /** The furthest it leans in a bend, radians, how quickly it gets there, and
     *  how far it leans on its stand and against the wall. */
    most: 0.6,
    quick: 9,
    stand: 0.13,
    wall: 0.16,
    /** Stopped, they put this foot down: where it is, across, up and back. */
    foot: [-0.24, 0.09, 0.02] as const,
  },
  reach: 1.7,
  wide: 0.5,
  long: 0.7,
  shade: [0.8, 2.1] as [number, number],
  seenFrom: 160,
  camera: {eyes: 1.5, back: 1.75, pitch: -0.2, turn: 3.2, wider: 9},
};

/** All the go-karts there are to pick from, in a row beside each other with
 *  room to walk between them, and backed in so that they drive straight out.
 *  The first is the one the race and the picture on the button are of. None
 *  is the colour of anybody they race against: RACING.rivals. */
export const KARTS = [
  {paint: null, parked: {x: 84.4, z: 32.2, yaw: 0.97}},
  {paint: 0x8a3fc4, parked: {x: 82.4, z: 35, yaw: 0.97}},
  {paint: 0xf57a16, parked: {x: 86.3, z: 29.4, yaw: 0.97}},
  {paint: 0x14b5c4, parked: {x: 80.5, z: 37.8, yaw: 0.97}},
] as const;

export const BIKES = {
  spec: BIKE,
  /** Metres across half of its shadow's picture, with somebody on it and with
   *  nobody, and how high up the middle of it is then. */
  shadow: {ridden: 1.35, alone: 1.05, middle: 0.5},
  /** Each one, and where it leans: the wall is on the left of it. */
  all: [
    {
      paint: 0xd8231f,
      basket: false,
      parked: {x: 9.55, z: -30.6, yaw: -1.988},
    },
    {
      paint: 0x1f7fd6,
      basket: true,
      parked: {x: 14.27, z: -28.42, yaw: -2.003},
    },
  ],
  /** How high the saddle is and how far back; and the two ends of the tube that
   *  the fork turns in, up and back. */
  frame: {
    seat: {high: 0.75, back: 0.165},
    head: {low: [0.585, -0.33], top: [0.8, -0.255]},
  },
  stuff: {
    paint: {colour: 0xffffff, rough: 0.35},
    metal: {colour: 0xb4b9bf, rough: 0.35},
    black: {colour: 0x1c1d20, rough: 0.75},
    light: {colour: 0xfff3cf, rough: 0.3},
    red: {colour: 0xd01818, rough: 0.35},
    wicker: {colour: 0xb98a4e, rough: 0.9},
  },
  /** The bar for how fast to go. The stick pushed forward from a standstill
   *  takes it up to `starts`, at a rate of all of it in `rises` seconds, and
   *  pulled back takes it down at `falls`, once it is past `stick`; past `full`
   *  it is as hard as they can pedal. How hard they pedal for each metre a
   *  second they are short of what was asked, and brake for each over it; and
   *  how quickly they lean, with how far the back is bent with the bar right
   *  down and right up, radians. */
  bar: {
    ...{starts: 0.6, rises: 1, falls: 0.7, stick: 0.4, full: 0.97},
    ...{chases: 0.6, slows: 0.35, leans: 5},
    back: [0.1, 0.78] as const,
  },
  /** Out of the rider's own eyes: how wide, degrees; how near is drawn; how far
   *  down they look, so as to have the bars in it, and how far a drag can turn
   *  their head, radians; and how much of the leaning into a bend is seen, as
   *  all of it would make anybody dizzy. Their head is so big that their eyes
   *  are out over the bars. So they look from further back than that, up and
   *  forward of where the head turns, metres, with nothing drawn of them but
   *  their arms and legs; and only bend down that much of the way. */
  eyes: {
    ...{fov: 72, near: 0.06, pitch: -0.3, turns: 1.6, leans: 0.3},
    at: [-0.02, -0.25] as const,
    bends: 0.45,
  },
  /** Which of RACING.tracks they are offered, the first being the one that is
   *  picked. The times are for either of them. */
  tracks: ["town-loop", "compass-hill"] as ReadonlyArray<string>,
  id: "bike",
  /** As RACING.drives and the rest there, for the others when they are on
   *  bicycles too. */
  drives: {corner: 5.2, brake: 4.5, pull: 2.9, top: 11.7, crosses: 1.5},
  together: {over: 70, eases: 0.3, hurries: 0.12},
  bumps: {radius: 0.42, along: 0.4, bounce: 0.25},
};

/** What each of the rally cars has the same. They go by the rules that the kart
 *  does, in kart/physics.ts, with an engine and a gearbox of their own. */
const CAR = {
  ...KART,
  gravity: 9.81,
  leans: 0.52,
  /** Rally tyres on tarmac hold on for a little less than a slick does, and
   *  the slide starts and stops more gently. */
  tyre: {stiff: 9.5, shape: 1.38, least: 1.6, leastAlong: 4, wider: 1.06},
  ground: {
    road: {grip: 1.16, drag: 0.014, thick: 4, pull: 1},
    grass: {grip: 1.16, drag: 0.05, thick: 190, pull: 0.5},
    sand: {grip: 0.62, drag: 0.1, thick: 200, pull: 1},
  },
  holds: 3600,
  air: 0.46,
  brake: {force: 11500, front: 0.6},
  lever: {front: 0.45, steady: 6, whirl: 2.3, throws: 5, clods: 1.9},
  reverse: {speed: 12, force: 6500, after: 0.12, steady: 9},
  foot: 6,
  /** Six times the weight of a kart, on the same thumb and up to twice as fast.
   *  Left to the tyres it was late into every bend, went on turning once the
   *  stick was let go, and wove from verge to verge: it has to answer as soon
   *  as a kart does. Any further over than `most`, and it is thrown about in
   *  the slow corners. */
  steer: {
    ...KART.steer,
    ...{most: 0.46, quick: 3.5, back: 6, bites: 1.05},
    ...{trails: 0, catches: 4.5, sure: 12},
  },
  /** From a run up to a bend at nearly 150 km/h: a kart does half that. */
  gentle: {
    ...KART.gentle,
    ...{from: 6, to: 26, steady: 5.5},
    ...{little: 0.75, quick: 1.6, sharp: 3.5},
  },
  walls: {bounce: 0.2, rub: 0.25},
  settle: 13,
  hill: 3.4,
  hugs: 0.11,
  leaps: 0.22,
  smoke: 34,
  turns: 2.6,
  reach: 2.7,
  wide: 1.15,
  long: 1.3,
  shade: [2.7, 5] as [number, number],
  shine: 0.75,
  /** Jammed across a lane it can still rock a good way to and fro. */
  trail: {
    ...{every: 1.5, off: 4.5, most: 40, on: 1, back: 1.2, one: Infinity},
    gets: 2,
    turns: 0.35,
  },
  camera: {eyes: 1.62, back: 1.85, pitch: -0.19, turn: 3.3, wider: 13},
};

/** What the karts and the rally cars are driven with: ui/carControls.ts. The thumb goes up to `travel`
 *  pixels from straight ahead to hard over, or as far as there is room for on a
 *  phone, and the groove is so `wide`. The first `still` of that is nothing,
 *  and the rest is to the power of `bends`, so that a little way over is less
 *  than that: it is to hold a line at speed with, and so there is more of that
 *  the faster they go.
 *
 *  Hard over is `most` of what the stick had: at `slow` that is all the lock
 *  there is, and at speed not far off it. It is the middle that is to be gentle
 *  and never the end. With 0.4 there, a right angle at 80 km/h took 53 metres
 *  in place of 20, and no corner could be got round. The one turns into the
 *  other between the two speeds in `eases`, metres a second.
 */
export const CAR_CONTROLS = {
  travel: 150,
  wide: 340,
  still: 0.05,
  steers: {
    car: {bends: {slow: 1.4, fast: 1.8}, most: {slow: 0.74, fast: 0.67}},
    /** KART.gentle has made the middle of it gentle already, and with the cars'
     *  as well half way over hardly turned it. */
    kart: {bends: {slow: 1, fast: 1}, most: {slow: 0.74, fast: 0.74}},
  },
  eases: {from: 8, to: 22},
  reverse: {under: 1.5, over: 2.5},
};

/** The rally cars, and the time trial in them. The sizes are the models':
 *  models/rally.py. They are parked in a row across from the door of The Mill
 *  Wheel, each in the middle of one of the bays that world/parking.ts paints
 *  there, with their noses to the road so that it is straight on out. */
export const RALLY = {
  /** The colour that most of each one is, for from far off. */
  mainly: {stratos: "#f4f5f0", fulvia: "#2b4f7f", delta: "#f4f5f0"},
  /** Seconds that a hand takes to go down to the gear lever, that it is there,
   *  and to come back up to the wheel. */
  shift: {down: 0.15, there: 0.17, up: 0.24},
  /** The one good rev there is on getting in: seconds until it has started, that
   *  the foot is down, and to die away again; and how far up it goes, as a
   *  share of all it will do. */
  blip: {after: 0.45, up: 0.42, down: 0.38, lasts: 2.6, most: 0.86},
  /** Looking out from the driver's seat: degrees from top to bottom, how near
   *  is drawn, how far down they look, and how far a drag can turn their head. */
  cockpit: {fov: 60, near: 0.1, pitch: -0.13, turns: 1.5},
  /** The gloves in there: how far up from level they hold the wheel, radians;
   *  how much of its turning they go with, the rest slipping through; how far
   *  they are rolled to show the backs of them; and where the wrist is. */
  gloves: {
    round: 0.32,
    slides: 0.8,
    turned: 0.52,
    wrist: [0.0285, -0.036, 0.1225] as const,
    /** How far they are tipped, so that the wrist drops. */
    tipped: 0.42,
    /** How far open they stay about the knob of the gear lever. */
    knob: 0.35,
    /** Which way the elbows go: out, and then up and in front. By the sides
     *  and not stuck out, or the wrists would be bent double. */
    elbow: [0.45, -0.7, -1] as const,
  },
  /** Which of RACING.tracks is picked in one of them unless they pick another.
   *  Times are kept for each car apart. */
  usual: "farrangalway",
  /** The bales come out into the road this much less than RACING.bales has them
   *  for a kart, metres: the cars are wider, longer and a good deal faster, and
   *  still have to go round, as it is not quite to the middle. */
  shy: 1.2,
  /** The co-driver's notes, which are made from the track: racing/paceNotes.ts.
   *  All metres and radians. */
  notes: {
    /** The widest way through that is still a 1, a 2 and so on up to a 6. For
     *  cars that hold on as these do that is about 45, 60, 80, 110 and 145
     *  km/h, and then hardly lifting. */
    grades: [12, 22, 40, 70, 120, 230],
    /** Turning less than this for each metre is straight; two bends the same
     *  way this near together are one; and a corner starts and ends where it
     *  turns this share of the most that it does. */
    straight: 1 / 260,
    joins: 12,
    tail: 0.3,
    /** Half the width of a car with some air beside it, and the least and the
     *  most room that is counted on to each side of it: nobody uses it all on
     *  a road they do not know. */
    car: 1.3,
    room: [0.5, 1.2] as const,
    hairpin: {radius: 18, angle: 2.35},
    /** What a row of bales is as slow as. */
    bales: 28,
    square: {radius: 15, from: 1.22, to: 1.95},
    /** Longer than these it is "long", and may tighten or open. */
    long: 60,
    changes: 36,
    /** The road goes this much less steeply up after the top of it than before,
     *  looking so far each way. */
    crest: {over: 16, falls: 0.1},
    /** With less than this between them it is one "into" the next, and no more
     *  than so many are said in one breath. */
    into: 25,
    breath: 3,
    /** When each is called: so many seconds to spare after it has been said,
     *  before they have to brake at so many metres a second each second for
     *  what grip there is, of 1. */
    spare: 1.1,
    brakes: 6,
    grip: 1.2,
    /** Seconds for each word, until it is known how long a voice takes. */
    word: 0.34,
  },
  cars: [
    {
      id: "stratos",
      name: "Lancia Stratos",
      /** A Group 4 car of 1974: 2.4 litre Dino V6 across the middle of it, 275
       *  bhp, driving the back wheels, and very short. */
      spec: {
        ...CAR,
        parked: {x: -275.81, z: -2690.31, yaw: 1.712},
        weight: 960,
        twist: 1150,
        high: 0.4,
        middle: -0.13,
        axles: 1.09,
        track: {front: 0.735, back: 0.745},
        wheels: {front: 0.3, back: 0.315},
        tyres: {front: 0.21, back: 0.27},
        tyre: {...CAR.tyre, wider: 1.16},
        engine: {...KART.engine, most: 44, idle: 620, inertia: 75},
        speeds: {slow: 8, medium: 15, fast: 44},
        gearbox: {
          /** Its own gears; what they are all times again is short, for narrow
           *  roads: they had several to pick from. */
          ratios: [3.143, 2.24, 1.762, 1.417, 1.154],
          last: 5.2,
          pulls: [
            [1000, 130],
            [3000, 205],
            [5000, 252],
            [6500, 268],
            [7600, 256],
            [8200, 215],
          ],
          idle: 1150,
          launch: 4600,
          up: 7800,
          down: 4300,
          limit: 8200,
          change: 0.2,
          front: 0,
          bites: 0.86,
          eases: 0.85,
        },
        bumpers: {
          ...KART.bumpers,
          balls: [1.02, 0, -1],
          radius: 0.76,
          over: 0.98,
          long: 1.78,
          wide: 0.82,
          step: 0.34,
          shove: 1,
        },
        /** `fits` is the tallest there is room for under the roof with a helmet
         *  on, of the usual height. Anybody taller is drawn that tall in it. */
        seat: {side: 0.31, high: 0.2, back: 0.09, lean: -0.12, fits: 0.87},
        eyes: {high: 0.905, back: 0.27},
        hands: {
          side: 0.31,
          high: 0.58,
          back: -0.24,
          wide: 0.155,
          leans: 1.05,
          hold: 0.5,
          grip: [0.018, -0.015, 0.07],
        },
        knob: [-0.02, 0.57, -0.16],
        pedals: {side: 0.31, high: 0.3, back: -0.5, apart: 0.08},
      },
      /** What it sounds like. How loud each half turn of the engine's worth of
       *  note is, decibels, from the half order up: measured off a recording
       *  from inside one on a hill climb. Three bangs a turn is the third
       *  order, and it is that and twice it that howl. */
      voice: {
        orders: [
          -19, -5, -4, -5, -12, 0, -14, -11, -15, -16, -13, -4, -15, -17, -17,
          -17, -13, -10, -14, -15, -15, -14, -15, -13,
        ],
        drive: 2.4,
        dull: 500,
        bright: 6200,
        rings: [
          [720, 1.1, 5],
          [2300, 1.4, 5],
        ],
        intake: 0.16,
        rough: 0.012,
        whine: [0.012, 11.4],
        pops: 9,
        blows: 0,
        loud: 0.34,
      },
    },
    {
      id: "fulvia",
      name: "Lancia Fulvia",
      /** The 1.6 HF: a narrow V4 leaning over in front of the front wheels,
       *  which it drives. 165 bhp, as the works had it. */
      spec: {
        ...CAR,
        parked: {x: -276.16, z: -2692.79, yaw: 1.712},
        weight: 930,
        twist: 1250,
        high: 0.44,
        middle: 0.2,
        axles: 1.165,
        track: {front: 0.695, back: 0.68},
        wheels: {front: 0.292, back: 0.292},
        tyres: {front: 0.175, back: 0.175},
        tyre: {...CAR.tyre, wider: 1.02},
        engine: {...KART.engine, most: 38, idle: 480, inertia: 45},
        speeds: {slow: 8, medium: 15, fast: 38},
        gearbox: {
          /** The top one is straight through, which is known. The rest are
           *  from how far the note drops in a recording. */
          ratios: [3.45, 2.2, 1.55, 1.22, 1],
          last: 5.55,
          pulls: [
            [1000, 90],
            [3000, 140],
            [5000, 168],
            [6200, 172],
            [7000, 162],
            [7500, 130],
          ],
          idle: 1050,
          launch: 3900,
          up: 7000,
          down: 3700,
          limit: 7400,
          change: 0.24,
          front: 1,
          bites: 0.72,
          eases: 0.85,
        },
        bumpers: {
          ...KART.bumpers,
          balls: [1.18, 0, -1.18],
          radius: 0.72,
          over: 0.96,
          long: 1.95,
          wide: 0.76,
          step: 0.34,
          shove: 1,
        },
        seat: {side: 0.32, high: 0.36, back: 0.13, lean: -0.08, fits: 0.9},
        eyes: {high: 1.06, back: 0.3},
        hands: {
          side: 0.32,
          high: 0.76,
          back: -0.2,
          wide: 0.18,
          leans: 0.95,
          hold: 0.5,
          grip: [0.018, -0.015, 0.07],
        },
        knob: [-0.02, 0.66, -0.09],
        pedals: {side: 0.32, high: 0.42, back: -0.45, apart: 0.08},
      },
      /** Strongest at once a turn, which is half as often as it fires: the two
       *  pairs of cylinders do not sound the same, and it burbles. */
      voice: {
        orders: [
          -26, 0, -23, -12, -21, -12, -21, -12, -27, -17, -28, -22, -29, -20,
          -17, -21, -21, -20, -22, -20, -24, -22, -24, -26,
        ],
        drive: 3.1,
        dull: 420,
        bright: 3300,
        rings: [
          [310, 1.3, 6],
          [1250, 1.2, 5],
        ],
        intake: 0.24,
        rough: 0.02,
        whine: [0.004, 9.1],
        pops: 5,
        blows: 0,
        loud: 0.36,
      },
    },
    {
      id: "delta",
      name: "Lancia Delta Integrale",
      /** The Group A car of 1992: two litres, sixteen valves and a turbo, held
       *  to 295 bhp by the rules, driving all four. */
      spec: {
        ...CAR,
        parked: {x: -276.51, z: -2695.27, yaw: 1.712},
        weight: 1190,
        twist: 1750,
        high: 0.45,
        middle: 0.12,
        axles: 1.24,
        track: {front: 0.755, back: 0.75},
        wheels: {front: 0.312, back: 0.312},
        tyres: {front: 0.215, back: 0.215},
        engine: {...KART.engine, most: 44, idle: 640, inertia: 75},
        speeds: {slow: 8, medium: 15, fast: 44},
        gearbox: {
          ratios: [3.5, 2.176, 1.523, 1.156, 0.916],
          last: 5.7,
          pulls: [
            [1000, 170],
            [2500, 300],
            [3800, 445],
            [5000, 420],
            [6200, 340],
            [7000, 295],
            [7600, 210],
          ],
          idle: 1250,
          launch: 4400,
          up: 6950,
          down: 3600,
          limit: 7500,
          change: 0.14,
          front: 0.47,
          bites: 0.8,
          eases: 0.85,
          turbo: {lag: 0.38, least: 0.42, from: 2300},
        },
        bumpers: {
          ...KART.bumpers,
          balls: [1.12, 0, -1.12],
          radius: 0.8,
          over: 1.02,
          long: 1.92,
          wide: 0.85,
          step: 0.36,
          shove: 1,
        },
        seat: {side: 0.35, high: 0.4, back: 0.0, lean: -0.08, fits: 0.9},
        eyes: {high: 1.105, back: 0.16},
        hands: {
          side: 0.35,
          high: 0.8,
          back: -0.34,
          wide: 0.175,
          leans: 0.95,
          hold: 0.5,
          grip: [0.018, -0.015, 0.07],
        },
        knob: [-0.02, 0.66, -0.24],
        pedals: {side: 0.35, high: 0.45, back: -0.58, apart: 0.08},
      },
      /** Flat and hoarse, as the turbo takes the edge off it; and the whistle
       *  of that, and it letting go. Its gears are cut straight, and sing. */
      voice: {
        orders: [
          -13, 0, -14, -4, -15, -7, -16, -10, -18, -16, -17, -17, -11, -12, -14,
          -13, -16, -16, -17, -17, -18, -19, -17, -18,
        ],
        drive: 4.2,
        dull: 380,
        bright: 2700,
        rings: [
          [180, 1, 4],
          [900, 1.1, 6],
        ],
        intake: 0.2,
        rough: 0.014,
        whine: [0.03, 13.2],
        pops: 16,
        blows: 1,
        loud: 0.36,
      },
    },
  ] as ReadonlyArray<RallyCar>,
};

/** One of them. */
export interface RallyCar {
  id: "stratos" | "fulvia" | "delta";
  name: string;
  spec: typeof CAR & {
    gearbox: Gearbox;
    /** Where the driver's eyes are, and the knob of the gear lever: across, up
     *  and back. */
    eyes: {high: number; back: number};
    knob: readonly [number, number, number];
  };
  voice: Voice;
}

/** Digging their heels in at the end of a long sprint: core/flyCamera.ts for
 *  how they stop, person/person.ts for how they look, play/skid.ts for what
 *  flies up. */
export const SKID = {
  /** Any slower than this, metres a second, and they only stop. */
  from: 17,
  /** How quickly they stop, metres a second every second: from the very
   *  fastest it is about ten metres. */
  brake: 27,
  /** Stood like that for a moment once they have, seconds; and this soon the
   *  stick will take them out of it. */
  rest: 0.7,
  least: 0.25,
  /** How far they are turned side on to it, radians; and how quickly they get
   *  down into it and up again. */
  turn: 0.45,
  into: 16,
  out: 5,
  /** The camera drops to look up at them, this much, radians, and comes in
   *  to this share of the way; and how quickly. With a hedge or a wall behind
   *  them it looks down over it instead, at this pitch. */
  camera: {pitch: 0.17, off: 0.8, ease: 5, over: -0.75},
  /** Things thrown up each second at `full` speed, and puffs of dust with
   *  them; how big they are, metres; and the share of that kicked up behind
   *  somebody who is only running. */
  bits: 620,
  puffs: 110,
  full: 18,
  size: {
    stones: [0.01, 0.03],
    grass: [0.012, 0.03],
    sand: [0.008, 0.026],
    water: [0.006, 0.018],
  } as const,
  thick: 0.26,
  behind: 0.07,
  stones: [0x6f685c, 0xa79c89],
  /** Darker than the beach it comes off, as damp sand from under the top is:
   *  or it cannot be seen against it. */
  sand: [0x8f7446, 0xb99a63],
  sandCloud: 0xb79c6c,
};
/** Going a long way by road: core/roadGraph.ts, and `longRoute` in
 *  core/route.ts. */
export const ROAD_GRAPH = {
  /** Shorter trips than this, metres, are felt out whole, which takes hardly
   *  any time and finds every short cut. */
  from: 160,
  /** The way by road may be this many times as far as it is straight there,
   *  and so much more. If not, there may be a better way that is no road, or
   *  they fly; but not on a horse, or with gravity, when any way will do. */
  detour: 1.35,
  detourMore: 40,
  /** How many times further than it is each kind of road seems, as ROAD: a
   *  farm track, a path and a flight of steps are slower going. */
  drag: [1, 1, 1, 1, 1.05, 1.15, 1.08, 1.15],
  /** And a short cut, which is mostly grass. */
  across: 1.2,
  /** A long road can be left for one about this often, metres. */
  every: 50,
  /** The map is filed in squares this big. Roads are looked for within
   *  `reach`, and those no more than `spare` further than the nearest are all
   *  thought about, up to so many; getting to one seems this much further than
   *  it is, for the walls that may be in the way. */
  bin: 40,
  reach: 120,
  spare: 35,
  entries: 10,
  astray: 1.5,
  /** The ground is felt out this far at a time, and by the time they set off
   *  along a stretch the next is already known: at their fastest, `ahead` is
   *  five seconds. The first is short, to be off at once. */
  leg: 45,
  first: 30,
  ahead: 125,
  /** A stretch may go so much further round than it is long. Any more and the
   *  road is taken to be shut, and another looked for, so many times. */
  legMore: 35,
  tries: 4,
};

/** The ways over open ground that are added to the graph of the roads, in the
 *  bake: world/shortCuts.ts. */
export const SHORT_CUTS = {
  /** They go from one road to another: a place to start in each square this
   *  big, and no shorter or longer than this, metres. */
  every: 40,
  shortest: 30,
  longest: 320,
  /** One is only wanted if the way there is already is more than this many
   *  times as far. */
  round: 1.3,
  /** The ground is looked at this often along one, and has to be so far above
   *  the tide, and no steeper than this. */
  step: 2,
  dry: 0.4,
  steepest: 0.7,
  /** It may go through no more than this much of any house, metres, and of
   *  all of them together, as a share of it: they are run round. */
  house: 12,
  houses: 0.15,
};

/** The ways across the water that are added to it as well: for a horse, and
 *  for anybody who cannot fly. */
export const SWIMS = {
  /** A road to start from in each square this big; no further off the water
   *  than this; and no further across than this, metres. */
  every: 50,
  land: 45,
  longest: 750,
  /** A metre of it seems like so many of road to a horse, and to somebody on
   *  foot: how much slower they are at it. A horse is as fast in the water as
   *  out of it once it gets going, but it would be forever in and out. The bake
   *  leaves out what is no quicker than the road at `slower`, so neither can
   *  be less than that. */
  horse: 5,
  foot: 5,
  slower: 5,
  /** It is looked at this often. The banks are no steeper than this, and a quay
   *  no higher: what they can climb out on is PERSON.climbOut, from as far
   *  under as they float. */
  step: 2.5,
  dry: 0.4,
  steepest: 0.8,
  quay: 2.72,
  /** Once they are in the water, feeling out the way: how much further that
   *  seems, so that they do not swim along beside a path. */
  rough: 1.5,
};

/** Going to a place that was double-tapped from the ground: at a sprint if
 *  there is a way by land, and otherwise flying low. The way is found in
 *  core/route.ts and gone along in core/flyCamera.ts. */
export const ERRAND = {
  /** The way there is felt out in squares this big, metres. In a narrow lane
   *  the middle of one may be too near a wall, so it is moved over by up to
   *  `aside`. Two next to each other are never as far apart as this, or there
   *  is a wall between them, and halfway from one to the other is looked at
   *  too, for this much room; and a straight line may brush one by so much. */
  cell: 1,
  aside: 0.5,
  widest: 1.63,
  between: 0.35,
  brush: 0.12,
  /** The steepest they will run up or down, metres a metre. */
  steepest: 0.9,
  /** How far round is too far: this many times as far as it is straight there,
   *  and so many metres more. The other side of the harbour can be reached by
   *  land, by the bridge, but it is eight kilometres. */
  detour: 2.6,
  detourMore: 150,
  /** Grass seems this much further than road, so that they keep to the
   *  streets if there is one. */
  grass: 1.5,
  /** And a bush this much further than that, so that they only push through a
   *  hedge if there is no way round. They go round every tree and post, by
   *  this much, metres. */
  bush: 6,
  stem: 0.45,
  /** How much it favours squares nearer to the place. At 1 it finds the very
   *  shortest way and takes for ever; more is quicker and less exact. */
  eager: 1.8,
  /** Squares it will look at from each end before giving up; milliseconds of
   *  each frame spent on it, and once it is seen to be a long one; and seconds
   *  a child will wait for it, before they fly there after all. */
  most: 120000,
  slice: 7,
  sliceLong: 13,
  patience: 3,
  /** How far along the way it looks for a straight line, in squares. */
  sight: 45,
  /** Clear of walls by this much, metres; it is what they are kept off by. */
  clear: 0.62,
  /** Tapping a wall is asking for the foot of it: so far off, at most. */
  near: 7,
  /** Within this of a corner they have turned it; they slow for a sharp one
   *  from this far off, to this share of their speed. */
  turned: 1.1,
  /** Not getting any nearer, this close to the place is there. */
  close: 1.8,
  slowFrom: 5,
  slowTo: 0.55,
  /** Quicker to answer than to the stick, to stay on the line of it. */
  response: 12,
  /** The camera comes round behind them this quickly. */
  look: 2.2,
  /** The camera, while they run by themselves: how many times as far back. */
  back: 1.45,
  /** Held up by the corner of a wall for so long, seconds, they look for the
   *  way again from there; and the third time are moved past it at this rate,
   *  metres a second. */
  snagged: 0.35,
  looks: 2,
  slip: 4,
  /** If they have got nowhere for this long, seconds, they fly after all. */
  stuck: 1.5,
  /** Flying there low: metres their eyes are over land, over a roof, and
   *  over water as in SKIM. It never takes much more than so many seconds. */
  skim: {
    land: 2.6,
    roof: 3.2,
    seconds: 9,
    /** Seconds to get up to speed; the slope they climb and drop at, metres
     *  a metre; and how fast they go straight up and down, metres a second. */
    gather: 1.1,
    slope: 0.6,
    rise: 16,
    settle: 7,
    /** Coming in to land they do not slow to a stop, but touch down short of
     *  the place and slide the rest, as from a sprint: how fast, metres a
     *  second, and in how many metres. The first there is room for: it is
     *  looked at every `step`, and is to be no steeper than this. */
    landing: {
      ways: [
        [23, 9],
        [19, 5.2],
        [15, 2.8],
      ] as const,
      step: 0.5,
      steepest: 0.7,
      /** They need this far before that to get up to speed. */
      gather: 6,
      /** They come down to it over the last so many metres, and the very last
       *  of it in these; and if something keeps them higher than this over it
       *  they land on the spot instead. */
      glide: 14,
      flare: 5,
      over: 0.35,
      /** And then they slide only this fast, for this many metres. */
      spot: [6, 0.5] as const,
    },
    /** How often the way is looked at, metres, and at most how many times. */
    every: 3,
    parts: 900,
    /** The camera: how many times as far back, how far it looks down, and how
     *  quickly it gets there. */
    back: 2.7,
    pitch: -0.24,
    ease: 1.6,
  },
};
/** Stopping in the air, when they are flying somewhere by themselves and a tap
 *  says not to. */
export const HALT = {
  /** How long it takes, seconds. They lose their speed faster at first, and go
   *  a third as far as they would have in that time. */
  seconds: 0.95,
  /** And if they have been told of somewhere else to go, they hang there this
   *  long before they set off. */
  settle: 0.3,
  /** Their legs swing out in front like a weight on a string: how quickly, and
   *  how little it is held back. Under 1 they come back past the middle, and
   *  the less it is the more they do. */
  swing: 7.5,
  held: 0.26,
  /** Going this fast, metres a second, they swing as far as they ever do. */
  full: 16,
};

/** Flying low over the water: core/flyCamera.ts for how, play/spray.ts for the
 *  wake and the spray. */
export const SKIM = {
  /** The height of their eyes, metres, at which one hand trails in it. The down
   *  button brings them to this and no lower while they are going along, or a
   *  child would be forever falling in; stopped, it lets them down into it. */
  low: 1.5,
  /** From this high it is not skimming at all. */
  high: 5,
  /** Slower than this it is not, and by this it is; and how fast it takes them,
   *  metres a second. Nearly twice as fast as flying as low over the land. */
  slow: 5,
  quick: 11,
  speed: 27,
  /** How quickly it begins and ends, and how fast they are lifted to it. */
  ease: 2.5,
  rise: 4,
  /** Drops thrown up each second, and puffs of mist. */
  drops: 300,
  mist: 40,
  wake: {
    /** A point of it is kept this often, metres, and this many of them. */
    every: 1.3,
    points: 72,
    /** How long it lasts, seconds; how wide it starts, metres each side, and
     *  how much wider it is every second, up to so many. */
    lasts: 5,
    wide: 0.16,
    spread: 1.7,
    widest: 5.5,
  },
};

/** The little map in the corner: ui/miniMap.ts. */
export const MINI_MAP = {
  /** Its height on the glass, pixels, and at most this share of the glass: any
   *  more and it would be down on the stick on a phone held sideways. */
  tall: 300,
  share: 0.38,
  sea: [96, 160, 196] as const,
  low: [168, 198, 128] as const,
  high: [206, 214, 158] as const,
  /** The height that is all the colour of `high`, metres, and how strongly the
   *  hills are shaded. */
  hill: 90,
  shade: 0.55,
  areas: {
    wood: "#7ea465",
    scrub: "#95b275",
    beach: "#efdfae",
    sand: "#efdfae",
    residential: "rgba(226,220,204,0.7)",
    school: "rgba(226,220,204,0.7)",
    commercial: "rgba(226,220,204,0.7)",
  } as Readonly<Record<string, string>>,
  pier: "#d9d2c0",
  pond: "#60a0c4",
  building: "#8a6f5f",
  /** Metres wide, by kind of road, wider than they are or they would not show:
   *  main, through, street, pedestrian and service. */
  roads: [34, 26, 18, 14, 9] as const,
  road: "#fffdf5",
  /** How big the names of the others are on it, pixels. */
  letters: 12,
  /** The dot, pixels across half of it, and its tail: how long at a walk, for
   *  each metre a second more, and at most. */
  dot: 5,
  red: "#e8131b",
  tail: {least: 11, each: 0.22, most: 34},
  /** How quickly the tail comes round behind it and dies away, per second. */
  swings: 5,
  /** Slower than this is standing still, metres a second, and further than
   *  this in one frame is not going anywhere but being put there, metres. */
  still: 0.4,
  jump: 40,
};

/** The red light over where a double tap is taking them: play/beacon.ts. */
export const BEACON = {
  /** Brighter than any paint, as light is. */
  red: [1.5, 0.05, 0.04] as const,
  /** Half its width, metres, and at least this share of how far off it is; and
   *  the same of the spot on the ground. */
  beam: 0.3,
  beamFar: 0.0062,
  spot: 0.9,
  spotFar: 0.022,
  /** How far up the light goes, and how far off the ground the spot is. */
  tall: 700,
  lift: 0.06,
  /** Seconds to come up, and to go out. */
  fade: 0.25,
};

/** Swimming stirs the water too, but far less than skimming it does. */
export const SWIM = {
  /** The up button has them leap out of it: how high from where they float,
   *  metres, somebody on foot and a horse. A metre of that is only getting
   *  their feet to the top. They are out of it once they are `clear` above
   *  where they float, and until then still swimming. */
  jump: {foot: 2.5, horse: 2.4},
  clear: 0.4,
  /** The splash as they leave it and as they come down, as CANNON.power: much
   *  less than jumping in, as they may do it again and again. */
  splash: {out: 0.3, back: 0.45},
  /** And back into it head first. They go over between these shares of the way
   *  through the leap, from so far over to so far, radians, bent this much in
   *  the middle of it. Their hands are in the water at `touches` above where
   *  they float. Then they are under for so many seconds, that much further down,
   *  metres, and come up levelled out as far as the last of these. */
  dive: {
    turns: [0.3, 0.78] as const,
    over: [0.15, 2.85, 1.35] as const,
    ...{bends: 0.9, touches: 1.2, under: 0.75, deep: 0.8, eases: 9},
  },
  /** The froth behind them, as a share of what skimming leaves; it opens out
   *  this much slower, as a share again; and slower than this, metres a second,
   *  there is none. */
  wake: 0.4,
  spread: 0.4,
  from: 1.5,
  /** A ring goes out from them this often, seconds: treading water, and at a
   *  full stroke. How strong it is, then and then. */
  every: [1.3, 0.42] as const,
  power: [0.3, 0.75] as const,
  /** How many there are at once, how long each lasts, how fast it goes out,
   *  metres a second, how far apart its waves are, metres, and how steep. */
  rings: 7,
  lasts: 2.9,
  speed: 1.25,
  apart: 0.62,
  steep: 0.5,
  /** Down held in the water does to it what TREMOR does to the ground. */
  stir: {
    /** It begins after this long, seconds, and this long is all it will be;
     *  and how quickly it is gone once they let go. Sooner than on land, as
     *  there is no going down on one knee to show that it has been pressed. */
    from: 0.1,
    full: 3,
    stops: 5,
    /** A ring this often, seconds: `apart` / `speed`, so that the waves of each
     *  fall in with those of the one before; and how strong, at first and in
     *  the end. */
    every: 0.496,
    power: [0.9, 2.4] as const,
    /** Bubbles: how many a second in the end, how far from them they come up,
     *  metres, at first and in the end, how big, and how long before they pop,
     *  seconds. */
    bubbles: 75,
    near: 0.7,
    far: 2.1,
    size: [0.02, 0.075] as const,
    lasts: [0.7, 1.7] as const,
    /** They come up from this far down, metres, this fast, metres a second,
     *  and drift outwards at up to this. */
    under: 0.25,
    up: 0.8,
    drift: 0.55,
  },
};

/** Into the water from high up: off a pier with their knees up, or out of a
 *  dive head first, as SWIM.dive. */
export const CANNON = {
  /** Running off an edge this far above the water, metres, at this speed or
   *  more, they take a leap, this many metres a second up. */
  from: 1.5,
  run: 3,
  hop: 5.5,
  /** Out of a dive they straighten up this long before the water, seconds; and any
   *  fall faster than this ends in a splash, metres a second. */
  ready: 0.42,
  least: 7,
  /** Quicker than this as they get to the water, metres a second, and it is
   *  head first instead: a drop of six metres or so, higher than a pier. */
  heads: 17,
  /** The splash: how big from the slowest fall and from the fastest, and which
   *  that is. */
  power: [1.05, 1.9] as const,
  fastest: 75,
  /** A bigger one than this is heard as a bang and not as a splash: about 32
   *  metres a second, which is a dive out of the sky and not off a pier. */
  slams: 1.35,
  drops: 380,
  mist: 20,
  /** The camera draws back to see it, to this many times as far off, and is
   *  back where it was after so many seconds. */
  off: 2.1,
  seen: 2.4,
  /** The ring that goes out: how fast, metres a second; how far apart its waves
   *  are; how far it gets before it is a third of what it was; how steep; and
   *  how long the froth lies in the middle, seconds. */
  ring: {speed: 11, apart: 3.4, far: 38, steep: 0.42, froth: 5},
  /** The hollow they make, which follows them down: how deep it is for the
   *  least splash and how much more for each unit of a bigger one; how wide,
   *  the same way; and how long it is open, seconds. It closes up into a
   *  spout, so high for each unit, that is as long again coming and going.
   *  Only the water this near is anything but flat, metres, and only for so
   *  long. */
  hollow: {
    deep: [0.3, 1.25] as const,
    wide: [0.7, 0.42] as const,
    open: 0.85,
    spout: 0.75,
    lip: 0.42,
    reach: 13,
    lasts: 4.5,
  },
  /** What it does to a boat: how far it rolls, radians, tips end to end, and
   *  goes up and down, metres; and how quickly it settles. */
  rock: {roll: 0.24, pitch: 0.09, lift: 0.3, stops: 0.32},
};

/** Clouds that puff apart when they are flown into: play/burst.ts. */
export const BURST = {
  /** How many holes there can be at once; it is asked of every step of every
   *  line of sight through a cloud. */
  holes: 3,
  /** How wide the hole gets, metres, how quickly, and how long before it has
   *  filled in again: seconds open, and seconds closing. */
  wide: 330,
  quick: 1.5,
  open: 14,
  close: 12,
  /** How thick a cloud must be to count as being in one, 0 to 1. */
  thick: 0.22,
  puffs: 30,
};

/** Wet through, from the harbour or from a cloud. */
export const DRIP = {
  /** Seconds until they are dry, drops a second at first, and how much darker
   *  and shinier wet clothes are. */
  dries: 8,
  drops: 34,
  dark: 0.7,
  shine: 0.28,
};

/** Seagulls: play/gulls.ts. */
export const GULLS = {
  /** So many little crowds, of so many. */
  groups: 6,
  each: 5,
  /** They turn up on a roof or a pier this far off, metres, and are moved on
   *  to another once they are further than `lost`. */
  near: 45,
  far: 115,
  lost: 230,
  /** What sends them up: somebody passing this close, somebody landing, a
   *  cannonball, or a starting gun. Metres. */
  shy: 9,
  landing: 28,
  splash: 55,
  gun: 90,
  /** How many fly along with you, for how long, seconds, and the speed at which
   *  they give up, metres a second. */
  along: 7,
  stay: [16, 34] as const,
  fastest: 70,
  /** Their own speed, metres a second, and beats a second. */
  speed: 13,
  beat: 2.9,
  /** Across the wings, metres. A herring gull's is 1.4. */
  span: 1.5,
};

/** Once round the school's running track, against the clock: play/race.ts. */
export const RACE = {
  /** Seconds from the button to "marks", from that to "set", and from that to
   *  the gun: between these two, so that it cannot be guessed. */
  marks: 0.7,
  set: 1.5,
  gun: [1, 1.9] as const,
  /** Cutting a corner by more than this, metres, does not count; and this long
   *  without getting any further, seconds, is giving up. */
  skip: 9,
  patience: 9,
  /** How long the time is left up afterwards, seconds. */
  shows: 9,
};

/** How the camera follows them. */
export const FOLLOW = {
  /** Metres behind their eyes and above, which leaves the middle of the
   *  picture clear with them standing just below it. */
  back: 4.7,
  up: 0.25,
  /** The camera is kept this far from walls. Up against one it comes in close
   *  at once, and goes back out at no more than this rate a second, slowing
   *  by `outEase` as it gets there; closer to them than `hide` they are not
   *  drawn, or you would see the inside of their head. */
  clear: 0.45,
  out: 3,
  outEase: 4,
  hide: 1.1,
  /** Steps are taken by the person at once and by the camera at this rate. */
  smooth: 10,
  /** Falling or leaping they are never further than this from the middle of
   *  the picture for it, metres. */
  behind: 1.1,
  /** Never lower than this above the ground; nor the far side of a step up in
   *  it as big as this. */
  floor: 0.4,
  ledge: 1.2,
  /** Coming round behind them as they go: radians a second for each radian it
   *  is out by, and at the most; and how gently that starts and stops. All
   *  the way from in front of them takes about two seconds. A stick turned
   *  further than `newPush` at once is a new push, and `pushEase` is how
   *  slowly it has to be turned not to be one. */
  swing: {
    turn: 2.6,
    turnMost: 2.4,
    turnEase: 6,
    newPush: 0.6,
    pushEase: 2,
  },
  /** Up high nothing nearer than a few metres is drawn, for want of numbers
   *  to tell near from far (VIEW.nearPerMetre). So they are drawn bigger there
   *  and further off, which looks the same. They are this many metres long
   *  for each metre of that. */
  grow: 0.4,
  /** While choosing what they look like: how near the camera comes, sideways
   *  and tall screens; how it tilts; and how far it looks to one side of
   *  them, or below, so that they stand clear of the panel. */
  dress: {back: 3.3, backTall: 4.6, pitch: -0.1, side: 0.3, below: 0.3},
  dressRate: 5,
};

/** The first look: from over the harbour, back at the town on its hill. */
export const FIRST_LOOK = {
  from: [620, 150, 560] as const,
  at: [-150, 10, -40] as const,
};

/** Somewhere to jump to: where the camera goes, and what it looks at. Each is
 *  x, y, z in metres — east, up, SOUTH of the middle of town. */
export interface Stand {
  at: readonly [number, number];
  yaw: number;
}

/** Stood in front of something to read: the camera comes in to this much of the
 *  way it would be back, and looks this much down, until they move. */
export const READS = {near: 0.36, pitch: -0.09};

/** Tours that people make for each other: see ui/tours.ts. */
export const TOURS = {
  /** How many places there can be in one, and how many letters in the name of
   *  it, in who made it, in the name of a place and in the note there. The same
   *  as MOST in api/_tours.js, which turns away anything longer. */
  most: 100,
  name: 60,
  author: 40,
  title: 60,
  note: 500,
  /** The first year a place can be set in, as a tour may be of something that
   *  happened here; and the seconds it takes the sun to get to where it was,
   *  moving it so many times a second. */
  since: 1000,
  sweep: {seconds: 2.6, times: 12},
  /** Within so many metres of a place that is in it already, it is that one
   *  they mean and not another. */
  same: 4,
  /** Seconds to wait for an answer from the internet. */
  patience: 15,
  /** A button that asks if they are sure takes no answer for so many seconds,
   *  or two quick taps would be a yes. */
  sure: 0.6,
  scroll: {
    /** Where one hangs: so far past whoever left it, the way they were looking,
     *  and so far over their eyes, so that they are not in front of it. */
    ahead: [3.4, 2.4, 1.5, 0.7] as const,
    over: 0.85,
    /** Never nearer than this to what is under it, metres. */
    clear: 1.1,
    /** How far it goes up and down, and the seconds that takes. */
    bob: 0.12,
    every: 3.4,
    /** Seen from this far. Its size is as many metres as this share of how far
     *  off it is, but never less than it really is, or more than the most. */
    seen: 1200,
    grows: 0.05,
    most: 14,
    bright: 1.5,
    /** The light round it: its width, colour and strength. */
    halo: 2.5,
    colour: 0xffb52e,
    glow: 1.5,
    /** A tap is for one within this of the middle of it, and so much wider for
     *  each metre off, but not from further than its reach. */
    finger: 0.55,
    wide: 0.02,
    reach: 260,
  },
};

/** A sign that can be tapped has a glow round it for whoever is by it: from how
 *  near, metres, it begins and is all there; how bright, from and to, as it
 *  comes and goes, and the seconds that takes; and what is drawn round it,
 *  metres. */
export const BECKONS = {
  from: 9,
  full: 5.5,
  bright: [0.35, 1] as const,
  every: 1.9,
  round: 0.2,
  colour: "#ffc53d",
};

export const PLACES: ReadonlyArray<{
  name: string;
  from: readonly [number, number, number];
  at: readonly [number, number, number];
  /** Where they are stood to read something, if there is something. */
  stand?: Stand;
}> = [
  {name: "Town", from: [330, 110, 330], at: [-150, 10, -40]},
  {name: "Scilly", from: [200, 60, 330], at: [450, 10, 120]},
  {name: "St Multose", from: [-205, 34, 62], at: [-229, 13, -4]},
  {name: "The Friary", from: [-150, 58, -205], at: [-192, 38, -272]},
  {name: "St John's", from: [-232, 44, -76], at: [-217, 24, -152]},
  {name: "High Road", from: [560, 85, 260], at: [660, 38, -40]},
  {name: "The Pier", from: [400, 45, 470], at: [240, 6, 440]},
  {name: "The Schools", from: [-400, 75, 370], at: [-490, 25, 200]},
  {name: "Mill Wheel", from: [-322, 24, -2652], at: [-264, 14, -2698]},
  {name: "Summercove", from: [1150, 60, 800], at: [1400, 8, 650]},
  {name: "Charles Fort", from: [1380, 110, 1330], at: [1620, 15, 1050]},
  {name: "James Fort", from: [930, 95, 1010], at: [700, 12, 810]},
  {name: "The Dock", from: [520, 45, 1290], at: [654, 2, 1129]},
  {name: "The Bridge", from: [-560, 60, 1130], at: [-254, 6, 1367]},
  {name: "The Stables", from: [-497, 45, 1890], at: [-476, 35, 1921]},
  {
    name: "9/11 Garden",
    // In front of the gate, to one side of the sign that is on it.
    from: [-1776, 95, 1868],
    at: [-1778.5, 85, 1851.9],
    stand: {at: [-1777.9, 1854.9], yaw: 0.34},
  },
  {
    name: "Belgooly Fair",
    from: [2634, 24, -3115],
    at: [2570, 6, -3048],
    // Under the arch, looking down the middle: `FAIR.stand`.
    stand: {at: [2631.9, -3106.4], yaw: -3.962},
  },
  {
    name: "The Sheep",
    from: [-452, 60, 1885],
    at: [-452, 40, 1850],
    // Beside the shears: `SHEEP.fields`.
    stand: {at: [-450.6, 1853.4], yaw: 0.35},
  },
  {name: "Sandycove", from: [-10, 48, 3270], at: [-70, 2, 3165]},
];

/** Being put down anywhere at all: how often that is by a road or a path, where
 *  there is more to see, and how far to the side of it; at least how far from
 *  where they were, and how far they must be able to see one way or another,
 *  metres; how far from a trunk the camera is put, to be out of the leaves; and
 *  how many places are tried before it is given up. */
export const LUCKY = {
  byRoad: 0.65,
  aside: 5,
  away: 200,
  sees: 30,
  leaves: 3.8,
  tries: 600,
};

/** Keeping the page's address up to date: core/address.ts. Seconds that they
 *  have to have been still, and between one look and the next. */
export const ADDRESS = {still: 1, every: 0.2};

/** Going to a place on a horse or in the kart. */
export const MOUNTED = {
  /** What there has to be round where they are put: looked at this many metres
   *  out, so many ways round. The ground may go up or down by no more than
   *  `step` for each metre out, and nothing may be nearer than `body`. */
  room: {out: [1.5, 3, 5], round: 12, step: 0.25, body: 0.8},
};

/** The things there are to do, which have buttons of their own beside the
 *  places: ui/hud.ts. */
export type BalloonLook = "rainbow" | "ireland" | "sunset" | "biscuit";

export interface BalloonSpec {
  look: BalloonLook;
  name: string;
  /** Where in the field it stands. */
  at: readonly [number, number];
}

/** The hot air balloons: balloon/. Metres, and seconds. */
export const SAILING = {
  /** The boats: world/boats.ts. How fast each goes flat out, metres a second;
   *  how far into a turn it leans, or out of one if it is less than nothing,
   *  radians; and how far its bow comes up. Then its steering wheel, at the
   *  boat's own size: where the middle of it is, along it and up, how big it is,
   *  and where what it is on goes to from there; and how high the floor is.
   *  After that is where there is room for anybody who is along with whoever is
   *  sailing it, along it and across. Then where its rudder hangs, and how far up
   *  and down and back it goes from there; what it weighs, kilos; the quickest it
   *  comes round, radians a second; how much water it throws up behind; and how
   *  far off the camera is, in times of how far it is when they walk, and how
   *  much higher. */
  kinds: [
    {
      most: 10,
      banks: -0.05,
      lifts: 0.01,
      at: [-3.66, 1.78],
      r: 0.42,
      post: [0.12, -0.85],
      floor: 0.98,
      crew: [
        [-3.3, 0.85],
        [-3.3, -0.85],
        [-4.5, 0.75],
      ],
      hangs: [-5.03, 0],
      blade: {head: 0.8, foot: -0.95, wide: 0.62},
      weighs: 5000,
      comes: 0.62,
      throws: 0,
      camera: {out: 2.9, up: 1.6},
    },
    {
      most: 14,
      banks: 0.11,
      lifts: 0.07,
      at: [-1.78, 1.9],
      r: 0.3,
      post: [0.4, 0],
      floor: 1.04,
      crew: [
        [-2.5, 0.85],
        [-2.5, -0.85],
        [-3.3, 0],
      ],
      hangs: [-4.7, 0],
      blade: {head: 0.62, foot: -0.7, wide: 0.5},
      weighs: 3800,
      comes: 0.62,
      throws: 0,
      camera: {out: 2.9, up: 1.6},
    },
    {
      most: 8.5,
      banks: -0.05,
      lifts: 0.03,
      at: [-0.2, 2.1],
      r: 0.34,
      post: [0.4, 0],
      floor: 1.28,
      crew: [
        [-1.5, 0.9],
        [-1.5, -0.9],
        [-2.3, 0],
      ],
      hangs: [-4.74, 0],
      blade: {head: 1.1, foot: -0.9, wide: 0.75},
      weighs: 8500,
      comes: 0.62,
      throws: 0,
      camera: {out: 2.9, up: 1.6},
    },
    {
      most: 23,
      banks: 0.16,
      lifts: 0.07,
      at: [-0.32, 1.6],
      r: 0.25,
      post: [0.45, -0.3],
      floor: 0.79,
      crew: [
        [-1.05, 0.6],
        [-1.05, -0.6],
        [-1.88, 0.45],
      ],
      hangs: [-3.24, 0],
      blade: {head: 0.5, foot: -0.6, wide: 0.45},
      weighs: 1600,
      comes: 1,
      throws: 1,
      camera: {out: 2.7, up: 1.3},
    },
    {
      most: 9,
      banks: -0.03,
      lifts: 0.004,
      at: [-8.6, 5.3],
      r: 0.72,
      post: [0.2, -1.9],
      floor: 3.3,
      crew: [
        [-9.9, 1.25],
        [-9.9, -1.25],
        [-10.6, 0.5],
      ],
      hangs: [-12.52, 0],
      blade: {head: 1.3, foot: -1, wide: 1.1},
      weighs: 75000,
      comes: 0.5,
      throws: 0,
      camera: {out: 2.9, up: 1.7},
    },
  ] as const,
  /** The water that flies up behind one that `throws` it, going fast: how many
   *  drops a second flat out, and puffs of mist; how high they are thrown and
   *  how far out to each side, metres a second; how much of the boat's own speed
   *  they keep; how big each is, metres; and from what share of flat out. */
  plume: {
    drops: 620,
    mist: 95,
    up: [5, 14] as const,
    out: 2.4,
    keeps: [0.25, 0.5] as const,
    size: [0.014, 0.055] as const,
    puff: [0.5, 1.25] as const,
    from: 0.2,
  },
  /** Where somebody is put down to ride one, on the town's marina with the
   *  little Titanic out in front of them; and within how far of there they are
   *  all sent home first, metres. Whatever is tied up there is a speedboat. */
  stand: {at: [368, 356.9] as const, yaw: -1.84, pitch: -0.02, clears: 30},
  /** How many spokes, how far round it goes with the stick right over, radians,
   *  and how far behind it they stand, metres, whatever size the boat is. Somebody
   *  else's is taken to be this high above their feet. */
  wheel: {spokes: 6, turns: 2.4, stands: 0.44, high: 0.85},
  /** How far over the rudder goes, radians. */
  rudder: 0.6,
  /** One that was knocked is stopped when it is slower than this, metres a
   *  second. */
  rests: 0.04,
  /** When two of them meet. They may overlap by `slack`, metres, or they would
   *  never lie quiet side by side. `bounce` is how much of their speed they come
   *  apart with again, and `rubs` how hard their sides drag on each other.
   *  `spins` is how soon the water stops one that is swinging round. `rock` is
   *  how quick it goes over and back, and bow up and down, radians a second, how
   *  soon that dies away, and how fast a knock of a metre a second sets it going
   *  each way, and at most. */
  bumps: {
    slack: 0.05,
    bounce: 0.25,
    rubs: 0.2,
    spins: 0.55,
    rock: {roll: 2.5, pitch: 3.2, fades: 0.55, tips: [0.22, 0.05], most: 0.9},
  },
  /** How quickly it gets to that, and how much slower it stops by itself: one
   *  over seconds. Backward is this share of it. */
  gathers: 0.55,
  carries: 0.28,
  backs: 0.3,
  /** Stick to one side and not forward, it still goes along at this share, or
   *  it would only spin. */
  creeps: 0.35,
  /** The share of how quickly it comes round that it has when it is stopped, and how quickly it takes up a turn. A boat slides a
   *  little sideways in one, and this is how soon that is gone. */
  turnsStill: 0.35,
  swings: 1.6,
  grips: 1.3,
  /** It needs the water this deep, metres. Nothing it goes under has to be
   *  higher than this but the mast. */
  draught: 0.8,
  freeboard: 3.2,
  /** How far from a tap on the map there may be room for it, metres, the
   *  nearest first. */
  finds: [0, 6, 12, 20, 30] as const,
  /** How far off the side they can get on from, metres. */
  reach: 2.6,
  /** With nobody in it or anywhere near it, and out of their sight, it is back
   *  on its mooring after so many seconds. */
  back: {near: 60, after: 6},
  /** Somebody who sails along with another is put down this far behind them,
   *  metres from the middle of one to the middle of the other, and `each` more
   *  for everybody before them; or further back if there is no room, or that far
   *  to one side. */
  after: {back: 19, each: 15, tries: 9, aside: 9},
  /** Aboard somebody else's, with no more word of it, they stay on it for so
   *  many seconds. */
  waitsFor: 4,
  /** How far it heels over in the wind, radians, and how soon; how long the
   *  sails take to go up and come down, seconds; and how full they are, metres. */
  heels: 0.13,
  eases: 1.1,
  hoist: 2.6,
  belly: 2.3,
  /** How full they are with the boat stopped, as a share of that, and how fast
   *  it is going when they are as full as they get, as a share of flat out. */
  fills: {slack: 0.12, full: 0.6},
  cloth: 0xf3efe2,
  /** How far down the camera looks, and how quickly it comes round. */
  camera: {pitch: -0.14, turn: 1.5},
};

export const BALLOON = {
  /** In a big flat field to the north-west, in a row and far enough apart not
   *  to touch. */
  all: [
    {look: "rainbow", name: "Rainbow", at: [-2012, -2822]},
    {look: "ireland", name: "Ireland", at: [-1997, -2825]},
    {look: "sunset", name: "Sunset", at: [-1982, -2825]},
    {look: "biscuit", name: "Biscuit", at: [-1967, -2822]},
  ] as ReadonlyArray<BalloonSpec>,
  /** Where they are looked at from, all four at once. */
  stand: {at: [-1989.5, -2787], yaw: 0, pitch: 0.11} as const,
  /** The strips of cloth it is sewn from; how much each bulges, as a share of
   *  how wide it is; and how wide it is each side of the middle, and how high
   *  that is, from the mouth up. */
  shape: {
    gores: 24,
    bulge: 0.028,
    folds: 0.1,
    profile: [
      [1.15, 4.3],
      [2.5, 6.4],
      [4.5, 9.2],
      [5.95, 12.4],
      [6.2, 14.6],
      [5.5, 17.1],
      [3.6, 19.2],
      [1.6, 20.1],
      [0.02, 20.35],
    ] as ReadonlyArray<readonly [number, number]>,
  },
  /** Half as wide as the basket is, how high its sides are, and its floor. */
  basket: {half: 0.78, tall: 1.02, floor: 0.12},
  /** How high up the burner is. */
  burner: 2.75,
  /** Biscuit's: where the right one is, how wide and tall, and how far out they
   *  lean, radians. */
  ears: {at: [3.3, 19.9, 0.7] as const, r: 1.65, tall: 3.4, tilt: 0.42},
  /** Down on the ground the air goes out of it: seconds until it starts, that
   *  it takes, and that it takes to fill up again, which it has done enough to
   *  lift at `lifts`. Lying there, its mouth is this far out from the middle of
   *  the basket and this high; it is this much of its length and this much
   *  wider; and it is about this thick, in folds, metres. `sags` is how long
   *  before the bottom the top of it goes. */
  crumple: {
    after: 1,
    falls: 4.5,
    fills: 2.2,
    lifts: 0.12,
    mouth: {out: 1.7, high: 0.4},
    short: 0.86,
    spread: 1.25,
    thick: 0.75,
    sags: 0.55,
  },
  /** What it throws on the ground at night with the burner lit: the colour, how
   *  bright, how far that gets, metres, and how high the middle of it is over
   *  the basket. It is fainter the higher they are, and gone at `gone`; and it
   *  comes and goes this quickly. */
  lantern: {
    colour: [1, 0.6, 0.28],
    power: 0.55,
    reach: 38,
    high: 7,
    gone: 45,
    eases: 2.5,
  },
  /** It is cloth, and there is something in it. How far off the middle of it
   *  they are kept, metres, and how big a dent they make. Lying on the ground
   *  it is stood on, with this share of its height left under their feet; the
   *  dent is flat that far out, and gone that far. It ripples by this much, and
   *  as much again for each metre a second that it is going, up to `most`. */
  fabric: {
    keeps: 0.2,
    dent: 1.3,
    eases: 7,
    under: 0.35,
    foot: [0.4, 1.5] as const,
    ripple: {least: 0.035, each: 0.006, most: 0.08},
  },
  /** How much it shines by itself, by day and with the burner lit. */
  glow: [0.1, 0.55] as const,
  shade: {across: 14, parts: 10, gone: 160},
  /** Room all round it for the balloon, and how much higher than the basket
   *  what is that far off can be. */
  clear: {wide: 5.6, under: 7},
  /** How fast it goes along near the ground, how much faster for each metre up
   *  it is, and at the very most. */
  speed: {least: 9, each: 0.22, most: 42},
  /** Up and down, a bit more for each metre up; how quickly that changes; and
   *  going over a roof that is in the way. */
  rise: {up: 6, down: 5.5, each: 0.012, ease: 1.6, over: 6},
  /** How quickly it takes up the way it is asked to go; how far the top of it
   *  is left behind for that, and at the most, radians, or it looks to be
   *  pulling away from the basket; and how high it goes to be off the
   *  ground. */
  drift: 1.1,
  bank: 0.006,
  leans: 0.04,
  cruise: 4,
  highest: 520,
  /** Going somewhere by itself: how high up and how fast; how near it starts
   *  to come down and how high it ends; and how it slows for the end, metres a
   *  second for each metre to go. */
  trip: {high: 60, speed: 62, down: 90, end: 22, slows: 0.45},
  /** Put down somewhere by one of the shortcuts, it is this far up. */
  arrives: 14,
  /** Into one another. Each is a few balls, by how high up and how wide: the
   *  widest of it, the narrow end, and the basket. How much of the speed they
   *  met at they part with, and the least of that, metres a second; how much of
   *  it throws them up, and the most; and how far they wobble, as a share of
   *  their size, how fast, radians a second, and how soon that stops. */
  bumps: {
    balls: [
      [14.2, 6.2],
      [8.5, 3.9],
      [0.7, 1.1],
    ] as ReadonlyArray<readonly [number, number]>,
    bounce: 0.75,
    least: 2.5,
    lifts: 0.3,
    mostUp: 4,
    wobble: {most: 0.09, fast: 8, stops: 1.8},
    /** One with nobody in it floats about for so long, seconds, and then goes
     *  back to its own place, so fast and so high up. */
    floats: 3.5,
    home: {speed: 5, high: 2.5},
    /** Nearer than this it lets itself down, metres. */
    there: 0.5,
  },
  /** How near is near enough to get in. */
  reach: 2.7,
  seenFrom: 3200,
  heard: 130,
  /** Left behind, it is back in the field once it has been out of sight for so
   *  long, seconds; in the air that is not until it is this far off. It is
   *  never gone from right beside them. */
  back: {after: 1, near: 14, far: 1100},
  /** The camera, against how far it would be from somebody on foot: on the
   *  ground and up in the air; how much higher it looks, metres, for both of
   *  those and once the cloth is lying down; and how high up is all the way. */
  camera: {near: 3.4, far: 5.6, up: [3.4, 7.5], flat: 0.6, full: 14},
  /** Out of their own eyes: how wide, degrees; how near something can be to be
   *  seen; and how far in front of the middle of the basket their head is,
   *  and how much further they lean to look straight down, which is over the
   *  side. Metres. */
  eyes: {fov: 62, near: 0.1, out: 0.12, leans: 0.62},
};

/** The sheep out in the fields, and the shears to shear them with: sheep/.
 *  Metres, seconds and radians. */
export const SHEEP = {
  /** The middle of each field, and how far from it they go. All of them are
   *  open grass, with no wall, tree or road in it. */
  fields: [
    [-452, 1850, 15],
    [2552, -3142, 13],
    [-350, -2714, 17],
    [-2034, -2806, 17],
    [-1718, 1892, 17],
    [900, -120, 15],
  ] as ReadonlyArray<readonly [number, number, number]>,
  each: 6,
  seenFrom: 260,
  /** How near the shears have to be to be picked up, and a sheep to be shorn;
   *  and how far from the field the shears are back on their stump. */
  takes: 2.6,
  reach: 2.3,
  leaves: 60,
  /** Walking, and running off. */
  walks: 0.55,
  runs: 3.4,
  turns: 2.6,
  /** Seconds of eating at a time, and of looking about. */
  eats: [5, 14] as const,
  looks: [1.5, 4] as const,
  /** Somebody this near without the shears is one to get away from. */
  shy: 2.1,
  /** How far apart they keep. */
  apart: 1.25,
  /** While it is being shorn it stands so far in front of them; and how long a
   *  snip takes. */
  stands: 0.72,
  snip: 0.34,
  /** It is seen from their right, where the hand with the shears is. */
  camera: {round: 0.72, pitch: -0.34, near: 0.9, lasts: 2.5, high: 0.62},
  /** The wool starts to grow again after so long, and takes this long over it. */
  bare: 100,
  grows: 40,
  /** How far off they are heard, and how often there is one to hear. */
  heard: 45,
  baas: [5, 16] as const,
  wool: [0xf4eee0, 0xefe6d3, 0xf7f3ea],
  dark: 0x54433a,
  faces: {pale: 0xf0e4d2, black: 0x3a3330},
};

/** The fun fair at Belgooly, on the GAA pitch there, where the village's summer
 *  festival has its own: fair/. Metres, seconds and radians. */
export const FAIR = {
  /** The middle of the pitch, and how far round it is turned: along it is
   *  towards the big wheel, and across it is to the right of that. */
  middle: [2580, -3058] as const,
  turned: -2.391,
  /** Drawn from no further off than this; and going round by themselves from no
   *  further off than that, as it is not to be seen. */
  seenFrom: 900,
  goesFrom: 420,
  /** How near to the edge of a ride its button comes up. */
  reach: 3.2,
  /** How far their feet are below what they sit on. */
  sat: 0.5,
  /** How fast the camera comes round behind a bumper car. */
  turn: 2.2,
  /** Through their own eyes: how high those are over what they sit on, how far
   *  forward, and how much of the ride's own leaning they go over with: all of
   *  it would turn anybody's stomach. */
  eyes: {fov: 68, near: 0.1, high: 0.82, out: 0.16, leans: 0.5},
  /** The lights are this bright by day and at night, going on and off by turns
   *  at so many a second; and how brightly they all light the grass at night. */
  lights: {day: 0.35, night: 2.6, blinks: 1.6, grass: 0.8, high: 10},
  /** The organ is heard from this far. */
  heard: 150,
  /** Where they come to, from the list of things to do: under the arch. */
  stand: {at: [-71, 0] as const, pitch: 0.06},
  /** Each ride's middle, along the pitch and across it, which way it is turned,
   *  and where the camera goes: in times of how far it is when they walk, how
   *  much higher it looks than at them, how far down, and how far round from
   *  behind them. */
  wheel: {
    at: [56, 0, 0],
    camera: {out: 2, up: 0.4, pitch: -0.12},
    r: 12,
    high: 14.9,
    cars: 12,
    hangs: 1.75,
    speed: {least: 0, starts: 0.17, most: 0.36, gains: 0.14},
    rock: {push: 1.9, pull: 7, drag: 0.7, most: 0.5},
  },
  carousel: {
    at: [-44, 25, 0],
    camera: {out: 1.7, up: 0.3, pitch: -0.2},
    r: 6.4,
    floor: 0.45,
    roof: 4.3,
    rows: [
      {r: 5.3, horses: 10},
      {r: 3.6, horses: 7},
    ],
    rises: 0.3,
    bobs: 2.1,
    speed: {least: 0.15, starts: 0.55, most: 1.1, gains: 0.3},
  },
  chairs: {
    at: [-17, 27, 0],
    camera: {out: 1.7, up: 0.3, pitch: -0.16},
    r: 4.9,
    top: 9.1,
    chain: 7.9,
    chairs: 14,
    tips: 0.06,
    speed: {least: 0.2, starts: 0.7, most: 1.12, gains: 0.28},
  },
  waltzer: {
    at: [-20, -26, 0],
    camera: {out: 1.5, up: 0.2, pitch: -0.5, round: 2.2},
    r: 8,
    floor: 1.15,
    tips: 0.085,
    cars: 8,
    from: 5.7,
    speed: {least: 0.2, starts: 0.75, most: 1.3, gains: 0.35},
    /** How hard the stick spins a car, and how hard the slope does; and how
     *  quickly it stops. */
    spin: {push: 9, slope: 5, drag: 1.1},
  },
  cups: {
    at: [38, -28, 0],
    camera: {out: 1.5, up: 0.2, pitch: -0.5},
    r: 7.4,
    floor: 0.4,
    saucer: {r: 2.75, from: 4.3, speed: -0.9},
    from: 1.55,
    speed: {least: 0.15, starts: 0.5, most: 0.95, gains: 0.25},
    spin: {push: 7, drag: 1.2},
  },
  bumpers: {
    at: [10, -27, 0],
    camera: {out: 1.35, up: 0.7, pitch: -0.3},
    half: [12, 8],
    floor: 0.3,
    cars: 9,
    r: 0.98,
    most: 4.6,
    back: 2.2,
    gas: 5.5,
    drag: 1.1,
    /** How much of going sideways is left after a second. */
    slides: 0.12,
    steer: 2.3,
    bounce: 0.75,
    /** The others go at this share of flat out. */
    others: 0.62,
  },
  ship: {
    at: [14, 27, 0],
    camera: {out: 2.9, up: 0.2, pitch: -0.08, round: 1.2},
    high: 9.9,
    long: 7.6,
    pull: 1.15,
    drag: 0.05,
    push: 0.42,
    /** As far as it goes by itself, and the most. */
    idle: 0.55,
    most: 1.35,
  },
  helter: {
    at: [-47, -25, 0.9],
    camera: {out: 2.1, up: 0.5, pitch: -0.3},
    high: 8.6,
    r: 3,
    turns: 2.25,
    runs: 4.5,
    wide: 0.62,
    /** Seconds sat at the top before they go anyway; how hard it pulls, how much
     *  it rubs, and the least and most they go at. */
    waits: 3,
    pull: 2.1,
    rubs: 0.24,
    speed: [1.2, 7.5],
  },
  castle: {
    at: [38, 27, Math.PI],
    camera: {out: 1.9, up: 0.4, pitch: -0.22},
    half: 4.6,
    floor: 0.85,
    pull: 10,
    /** How fast they leave it: the least, and with ▲ held. */
    springs: [3.6, 7.6],
    pace: 3.2,
  },
} as const;

export const EXPERIENCES = [
  {id: "kart", name: "Go-kart"},
  {id: "horse", name: "Horse riding"},
  {id: "rally", name: "Rally"},
  {id: "cycle", name: "Cycling"},
  {id: "pint", name: "Pour a pint"},
  {id: "groom", name: "Dog grooming"},
  {id: "cook", name: "Cooking"},
  {id: "balloon", name: "Hot air balloon"},
  {id: "boat", name: "Ride a boat"},
  {id: "fair", name: "Fun fair"},
] as const;

/** The clothes to pick from once they are up on a horse. */
export const OUTFIT = {
  /** Going faster than this, metres a second, they have set off. */
  moving: 0.4,
  /** The picture of each: pixels, and the camera it is taken with. */
  picture: [208, 256] as const,
  fov: 22,
  from: [0.6, 1.25, 4.6] as const,
  at: [0, 0.83, 0] as const,
  /** Turned this much to one side, radians. */
  turned: 0.32,
  sun: 2.6,
  sky: 1.9,
};

/** The moving pictures on those buttons: ui/previews.ts. */
export const PREVIEW = {
  /** How much of the end of the list fades away when there is more of it past
   *  there, points. */
  fringe: 44,
  /** Milliseconds after the list last moved that the pictures are still for. */
  settles: 180,
  fov: 30,
  haze: "#d5e6f0",
  sun: 3,
  sky: 2.2,
  /** The ground: metres across, and how much of it one picture covers. */
  floor: 60,
  tile: 6,
  /** Seconds that a puff of dust lasts, and how much of the speed of the ground
   *  it goes back at: all of it would be out of sight at once. */
  lasts: [0.5, 1] as const,
  trails: 0.24,
  /** Seconds to come and to go. */
  fades: [0.18, 0.12] as const,
  /** On a button this many times as wide as it is high, which is a phone held
   *  sideways, it is this share of the width over to the right, or the name
   *  would be right across it. */
  aside: {over: 2.2, by: 0.24},
  /** Metres a second. Where the camera is, and what it looks at, with the way
   *  they are going to the right; and where the dust comes from, back from the
   *  middle and to each side, how many puffs a second, how big and what
   *  colour. */
  kart: {
    speed: 11,
    from: [2.5, 1.05, 3.9],
    at: [-0.3, 0.3, 0],
    dust: {from: [0.62, 0.5], each: 26, size: 0.62, colour: 0xe0d3b8},
  },
  /** And which of HORSES.herd it is. */
  horse: {
    speed: 12,
    which: 3,
    from: [2.6, 1.5, 5.3],
    at: [-0.2, 0.92, 0],
    dust: {from: [0.7, 0.2], each: 16, size: 0.8, colour: 0xcbb98f},
  },
  /** And which of RALLY.cars. */
  rally: {
    speed: 17,
    which: "delta",
    from: [4.6, 1.7, 7],
    at: [-0.5, 0.72, 0],
    dust: {from: [1.5, 0.8], each: 85, size: 2.3, colour: 0xf0dfbd},
  },
  /** Drawn this many times smaller, or it would not fit; and how high up. */
  balloon: {
    speed: 2.5,
    which: "ireland",
    share: 0.16,
    up: 0.55,
    from: [0.4, 1.5, 7.6],
    at: [0, 2.05, 0],
    dust: {from: [0, 0], each: 0, size: 0, colour: 0xffffff},
  },
  /** A speedboat, flat out. */
  boat: {
    speed: 12,
    from: [4.2, 3, 7.6],
    at: [-0.4, 0.5, 0],
    dust: {from: [3.3, 0.5], each: 75, size: 1.7, colour: 0xffffff},
  },
  /** The big wheel, so many times smaller, and going round faster. */
  fair: {
    share: 0.1,
    turned: 1.15,
    hurries: 2.4,
    from: [0.3, 1.1, 6.4],
    at: [0, 1.32, 0],
    dust: {from: [0, 0], each: 0, size: 0, colour: 0xffffff},
  },
  /** A pancake over the pan: how high it goes, metres, how long it is up and how
   *  long it is down, seconds. */
  cook: {
    from: [0, 0.52, 0.86],
    at: [0, 0.085, 0.03],
    high: 0.2,
    air: 0.75,
    rests: 0.9,
  },
  /** And which of BIKES.all. */
  cycle: {
    speed: 7,
    which: 0,
    from: [1.5, 0.95, 2.9],
    at: [-0.12, 0.44, 0],
    dust: {from: [0.55, 0.05], each: 9, size: 0.34, colour: 0xe0d3b8},
  },
  /** Which pint, where the camera is, and seconds for it to settle and be a
   *  new one. */
  pint: {
    which: "murphys",
    from: [0.06, 0.15, 0.42],
    at: [0, 0.075, 0],
    each: 9,
  },
  /** One of the dogs from the yard, sat waiting for its turn: which sort, where
   *  the camera is, and how many bubbles go up past it. */
  groom: {
    which: "Harry",
    from: [0.45, 0.5, 1.3],
    at: [0, 0.36, 0],
    bubbles: 9,
  },
} as const;

/** Flying to one of those, and coming down beside it. */
export const BESIDE = {
  /** How far from the middle of it: near enough to get on, and not in it. */
  kart: 1.45,
  horse: 1.45,
  rally: 1.6,
  cycle: 1.2,
  /** From a door, straight out in front of it: these are tried in turn. All are
   *  near enough to be asked in, and as far off as that lets them be, to see
   *  what the place is. */
  door: [2.9, 2.5, 2, 1.5],
  /** Which sides are tried, radians round from square on to it. */
  turns: [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2],
  /** They face it a bit to one side, radians, and look this much down, or
   *  they would stand right in front of what they came for. */
  aside: 0.55,
  down: 0.24,
  /** And for a door, which they look straight at, with the name over it. */
  doorDown: 0.06,
  /** Seconds a horse, or the kart, waits where it is for whoever is on the
   *  way. */
  waits: 12,
} as const;

/** The Old Courthouse on Market Square: world/courthouse.ts. Its plan is the
 *  map's; heights are off Street View against the width of the front. */
export const COURTHOUSE = {
  middle: [-120.77, -57.3] as const,
  into: [-0.788, 0.616] as const,
  /** Half the width of its front, and its depth. */
  half: 8.13,
  deep: 13,
  /** The arches: where they spring from, and half their width. */
  spring: 2.55,
  arch: 1.12,
  brickTop: 4.35,
  eave: 8.15,
  ridge: 11.6,
  brick: 0xa4553d,
  slate: 0x5b6675,
  /** Where along the front, how big, and where its windows are from there. */
  gables: [
    [-5.45, 0.95, [0]],
    [0, 1.12, [-0.75, 0.75]],
    [5.45, 0.95, [0]],
  ] as ReadonlyArray<readonly [number, number, ReadonlyArray<number>]>,
  /** Half of a gable's outline: how far out, how high. */
  curve: [
    [2.5, 0],
    [2.32, 0.1],
    [2.1, 0.38],
    [1.95, 0.8],
    [1.78, 1.22],
    [1.5, 1.52],
    [1.22, 1.62],
    [1.2, 1.85],
    [1.13, 2.2],
    [0.95, 2.55],
    [0.68, 2.8],
    [0.36, 2.94],
    [0, 3],
  ] as ReadonlyArray<readonly [number, number]>,
  lantern: [-1.2, 7] as const,
} as const;

/** The Greyhound and its Market Bar: world/greyhound.ts. The corners are the
 *  map's; the rest is off Street View and photographs, a door as the ruler. */
export const GREYHOUND = {
  /** Its east end on Milk Market Street, the corner of the square, and the
   *  far end of the front on the square. */
  east: [-95.95, -74.55] as const,
  corner: [-108.81, -67.66] as const,
  south: [-103.99, -58.75] as const,
  /** Along the lane: where the tall house stops, and the low one. */
  tall: 5.47,
  low: 9.6,
  deep: 10.1,
  tallEave: 10.7,
  lowEave: 4.75,
  /** The Market Bar: how far back from the square, the height of its eaves,
   *  and where along it pink turns to olive. */
  marketDeep: 5,
  marketEave: 8.2,
  split: 5.45,
  green: 0x1d3f3e,
  pink: 0xd9626c,
  olive: 0x756c4d,
  red: 0xb3202c,
} as const;

/** Hamlets on the Glen: world/hamlets.ts. Off Street View, photographs and the
 *  view from the air. `u` is metres to the right of the corner where the black
 *  shed meets the gate, to somebody coming in from the street, and `d` metres
 *  in from the street. */
export const HAMLETS = {
  corner: [-33.4, -103.3] as const,
  into: [0.88, 0.475] as const,
  /** The yard is level, this high over the tide, and the room in the shed is a
   *  step up from it. It is a step up from the street, and the ground behind,
   *  which goes up most of a metre, is dug out to this far under it, and for
   *  this far round it: a post of the ground is five metres from the next. */
  foot: 2.75,
  under: 0.12,
  round: 5,
  step: 0.17,
  /** The end of the yard, and its right-hand side: by the gate, and past the
   *  back of the barber's. */
  long: 22.5,
  side: 6.05,
  wide: 12.55,
  /** The shed: how far to the left it goes, how deep it is, and how high its
   *  roof is at the street and at the back. */
  shed: {
    wide: 7.65,
    deep: 7,
    high: [4.6, 4] as const,
    wall: 0.2,
    ceiling: 2.95,
    /** The way in, off the yard. */
    door: [4.55, 5.95] as const,
    head: 2.15,
  },
  /** The two terraces of cottages: from and to, and as far up as the eaves and
   *  the ridge. */
  slated: {from: 7, to: 13.3, deep: 6.5, hung: 2.35, eave: 4.3, ridge: 6},
  bright: {from: 13.3, to: 21.3, deep: 6.5, eave: 4.25, ridge: 6.3},
  /** The gate: its two piers and how high they are. */
  piers: [
    [0, 0.62],
    [3.2, 3.85],
  ] as const,
  pier: 2.75,
  /** The roof of slats inside the gate: how far in, and its height at the shed
   *  and at the barber's. */
  slats: {from: 0.1, to: 6.6, high: [2.95, 3.45] as const},
  /** The one with the pink bar under it. */
  garden: {from: 10.35, to: 16.5, near: 4.3, far: 12.4, high: 2.75, shut: 7.6},
  boat: {from: 2.2, to: 8.6, at: 5.1, half: 0.5, high: 1.1},
} as const;

/** Sam's Bar on the Glen: world/samsBar.ts. Off photographs. `u` is metres
 *  from the left end of the front, as seen from the street. */
export const SAMS = {
  left: [-24.5, -119.4] as const,
  right: [-29.7, -110.1] as const,
  deep: 7.4,
  eave: 5.95,
  rise: 2.7,
  /** The part behind: how much further back, and how high. */
  back: {deep: 4, eave: 3.4},
  upper: [1.25, 3.3, 5.33, 7.36, 9.4],
  dormers: [2.1, 5.33, 8.55],
  /** Its front: from and to, the top of the glass, and of the board over it. */
  shop: [1.95, 8.71] as const,
  glass: [0.95, 2.36] as const,
  board: [2.5, 3.12] as const,
  door: 5.33,
  red: 0xb8202a,
  /** Near enough to the door to be asked in, metres. */
  asks: 3.4,
  /** How far out from the door they are put when they leave. */
  leaves: 2.9,
} as const;

/** Jenny's Grooming Salon, 17 Featherbed Lane: world/groomingSalon.ts is what is
 *  put up outside, and src/salon/ the going in. The map's own house is behind
 *  it, so the two ends of the front are that one's corners, as seen from the
 *  street, and its door is `door` metres from the left one. */
export const SALON = {
  left: [177.9, -160.3] as const,
  right: [168.6, -162.5] as const,
  door: 7.17,
  /** The board over the door: how high up the middle of it is, and its size. */
  board: {up: 2.85, size: [3.5, 0.5] as const},
  /** And the round one that hangs out over the path: how far along, how high
   *  and how far out, and how wide. */
  hung: {at: 9.1, up: 3.8, out: 0.6, wide: 0.72},
  lilac: 0xe7d3ee,
  ink: 0x6b2a7a,
  /** As in SAMS. */
  asks: 3.4,
  leaves: 2.9,
  /** Seconds: the least that the dog in the bath is there for, or it would only
   *  be a flash; and how long until it has to be that the game is not coming. */
  waits: {least: 1.6, most: 40},
} as const;

/** The Lemon Leaf, Main Street: cooking in its kitchen, src/bakery/. The house is
 *  the map's own, with its name over the shop already. */
export const BAKERY = {
  /** Right outside the door, and the way that is out of it. */
  door: [-96.25, 27.69] as const,
  out: [0.504, -0.864] as const,
  /** As in SAMS. */
  asks: 3.4,
  leaves: 2.9,
  /** In the kitchen everything is in metres from the middle of the ring that is
   *  lit, with the top of the cooker at nothing and the cook at +z. Where each
   *  thing is done: what is looked at, from which way, and how wide and how tall
   *  a piece of it has to be seen, whatever shape the screen is. */
  views: {
    all: {at: [0.05, 0.42, -0.3], from: [0, 0.2, 0.98], wide: 2.3, tall: 1.7},
    pan: {at: [0, 0.07, 0.03], from: [0, 0.62, 0.78], wide: 0.5, tall: 0.5},
    plate: {
      at: [0.44, 0.05, 0.03],
      from: [0, 0.5, 0.86],
      wide: 0.42,
      tall: 0.4,
    },
    mix: {at: [-1.0, 0.09, -0.02], from: [0, 0.6, 0.8], wide: 0.72, tall: 0.5},
    tins: {
      at: [-1.0, 0.04, 0.05],
      from: [0, 0.74, 0.67],
      // No wider than what stands there, as a phone is narrow and a case small.
      wide: 0.37,
      tall: 0.43,
    },
    oven: {
      at: [1.25, 0.34, -0.25],
      from: [0, 0.12, 0.99],
      wide: 0.66,
      tall: 0.62,
    },
  },
  fov: 34,
  /** How quickly the cook looks round to another of them, one over seconds. */
  turns: 3.4,
  /** Going round what is on the plate, or in its tin: how far for a finger right
   *  across the screen, radians, the other way and up or down; the lowest and the
   *  highest that it is looked at from, of a right angle; how near and how far with
   *  two fingers, as a share; how far for one press of the button; how far from the
   *  middle of it is not on it any more, metres; and how far back there is room for
   *  anybody, before the wall. */
  round: {
    across: 4.2,
    up: 2.2,
    low: 0.14,
    high: 0.97,
    near: [0.55, 1.25] as const,
    press: Math.PI / 4,
    off: 0.17,
    wall: -0.42,
  },
  /** Everything falls a little slower than it does, metres a second a second, or
   *  a pancake is round and down again before anybody has seen it. */
  gravity: 6.4,
  /** The frying pan: how wide the flat of it is and how high the edge, metres, and
   *  how far back from the middle of it the hand is that it swings about. It is
   *  kept to `roams` of the ring, and how stiff the arm is. */
  pan: {
    r: 0.135,
    rim: 0.034,
    lean: 0.022,
    hand: 0.36,
    roams: 0.16,
    arm: 190,
    held: 22,
  },
  /** An egg: how wide; how hard a knock cracks it, metres a second, and smashes
   *  it; how much white there is, in cubic metres, and how thick that lies. */
  egg: {
    r: 0.0235,
    cracks: 0.22,
    smashes: 1.25,
    /** Harder than `chips`, metres a second, and bits of the shell come off it,
     *  so many more for each one faster; and how near to a bit a finger has to
     *  be to pick it up again, metres. */
    chips: 0.56,
    chipped: 10,
    picks: 0.024,
    white: 4.9e-5,
    thick: 0.0042,
    yolk: 0.0195,
    /** Seconds to be done with the ring at half; done at 1 and burnt by 2.2. A
     *  knock this hard, metres a second, breaks a yolk that is still soft. */
    takes: 15,
    breaks: 1.15,
    many: 2,
  },
  /** A pancake: how much is poured a second and how much is enough and too much,
   *  cubic metres; how thick it lies; and seconds to do a side. `flick` is how
   *  quick a finger has to go up to toss it, screens a second, and `swing` how
   *  fast the pan comes round then, radians a second: at 4.6 it goes over once. */
  pancake: {
    pours: 8.5e-5,
    enough: 1.1e-4,
    most: 2.2e-4,
    thick: 0.0056,
    takes: 8,
    flick: 0.75,
    swing: {least: 3.2, just: 4.6, most: 6.6},
    /** How much faster for each screen a second more; how long a flick is
     *  watched to see how hard it is, seconds; and how high is high, metres. */
    harder: 1.15,
    winds: 0.06,
    high: 0.33,
    /** How far it is helped towards `just`. */
    helps: 0.42,
    /** A flick that goes this far aside for how far it goes up, or is this hard,
     *  screens a second, sends it right over the side of the pan, to so far from
     *  the middle of that, metres. */
    crooked: 0.7,
    wild: 5.5,
    astray: 0.28,
    /** The most that there can be in a pile, and how many make a good one. */
    many: 10,
    good: 3,
  },
  /** What the batter is poured out of. Where the lip of it is, metres: on the
   *  worktop, held ready by the pan, and pouring; how far it is tipped for that,
   *  radians, and how quickly, or a tap would be over before any came out. */
  jug: {
    colour: 0x6f9fc4,
    stands: [0.29, 0.117, -0.2] as const,
    waits: [0.085, 0.17, -0.01] as const,
    pours: [0, 0.16, 0] as const,
    tips: 1.12,
    quick: 15,
  },
  /** Anything that goes in the oven: turns of the spoon to mix it. */
  bakes: {
    stirs: 7,
    /** How much lower the plate is looked at, metres, as there is a shelf of
     *  things to put on it under there. */
    lift: -0.03,
  },
  /** What is poured over them: see `SauceKind` in bakery/sauce.ts. The juice is
   *  thin and clear and finds its own way; the chocolate stays about where it
   *  was put, and is thick enough to see from across the kitchen. */
  sauces: {
    /** How far off the pancake the first of them lies, metres. */
    lies: 0.0003,
    lemon: {
      colour: 0xf3cf12,
      hides: [0.4, 0.52],
      ripples: 0.17,
      rough: 0.07,
      shine: 0.9,
      wide: 0.0076,
      deep: 2.2,
      runny: 0.07,
      runs: 1.6,
      stream: 0.0019,
      drip: {wide: 0.005, long: [0.008, 0.017], apart: 0.02},
    },
    chocolate: {
      colour: 0x4a1b0a,
      hides: [1, 1],
      ripples: 0,
      rough: 0.17,
      shine: 0.5,
      wide: 0.0048,
      deep: 3.2,
      runny: 0.02,
      runs: 1.8,
      stream: 0.003,
      drip: {wide: 0.0075, long: [0.009, 0.02], apart: 0.011},
    },
  } as const,
  /** What the muffins want, as shares of the bowl, and how the rest of it goes:
   *  how long it takes to fill a case, seconds, and how full is best; seconds in
   *  the oven to be done; and how many are iced in a second. */
  muffins: {
    wants: {flour: 0.36, sugar: 0.16, butter: 0.1, milk: 0.22, berries: 0.1},
    fills: 1.1,
    best: [0.55, 0.85] as const,
    /** No more goes in one than this. */
    enough: 0.78,
    takes: 13,
    ices: 1.25,
  },
  /** Banana bread: the tin, half as wide and as deep as it is and how tall,
   *  metres; how much comes out of the bag in a second, cubic metres, and how much
   *  of the tin that is best to fill. The one big `banana` is so much of the bowl
   *  once it is squashed; it is bent round so much of a circle, either way of the
   *  middle, radians, of that `round`, and `r` thick, metres; and each of its `parts`
   *  is `squash` more flat every time. */
  loaf: {
    wants: {flour: 0.34, sugar: 0.14, butter: 0.12, chips: 0.14},
    banana: {level: 0.22, bend: 0.92, round: 0.106, r: 0.03, parts: 14},
    squash: 0.42,
    reach: 0.047,
    pumps: 0.26,
    tin: {wide: 0.112, deep: 0.056, tall: 0.062, round: 0.22, runs: 2},
    pours: 1.25e-4,
    best: [0.5, 0.8] as const,
    takes: 14,
  },
  /** ...and a chocolate cake. What is piped on with the bag is dabs `apart`
   *  metres, `least` big, and up to `most` as one is held still. */
  cake: {
    wants: {flour: 0.34, sugar: 0.15, butter: 0.1, milk: 0.24, cocoa: 0.12},
    tin: {wide: 0.096, deep: 0.096, tall: 0.056, round: 1, runs: 3.5},
    pours: 1.9e-4,
    best: [0.5, 0.8] as const,
    takes: 14,
    /** How thick each of them is that is under another, and then the top one, from
     *  when they say two to begin with to when they say the most, or ten would not
     *  fit in the kitchen. Only the one is baked for those: the first of the others
     *  drops out from under it after `waits` and then one each `every`, seconds,
     *  from `over` above where the last is to be. */
    thick: [0.026, 0.0165] as const,
    top: [0.05, 0.034] as const,
    waits: 0.5,
    every: 0.24,
    over: 0.06,
    /** The most layers, and seconds in the oven for each after the first. What is
     *  under another has its top cut off level, no higher than `level`, and
     *  `filling` is how deep what was poured over it lies then, metres. */
    layers: 10,
    again: 8,
    level: 0.026,
    filling: 0.0042,
    ices: 0.55,
    piped: {
      apart: 0.0052,
      least: 0.0062,
      most: 0.0165,
      grows: 0.0125,
      tall: 1.25,
      folds: 0.15,
    },
  },
  /** ...and apple crumble. Each of the apples is chopped so many times; `dish` is
   *  what it is in, half as wide and as deep as it is and how tall, metres, and
   *  `apples` how far up that the chunks of them come. What drops out of the hand
   *  is `drops` crumbs a second, each of them as much as `crumb`, cubic metres, of
   *  which `most` are ever drawn; and it is best with that much of it covered so
   *  deep. */
  crumble: {
    wants: {flour: 0.34, oats: 0.14, sugar: 0.16, butter: 0.16},
    chops: 3,
    dish: {wide: 0.103, deep: 0.076, tall: 0.062, round: 0.45, brim: 0.036},
    apples: 0.03,
    chunks: 90,
    drops: 120,
    crumb: 6.4e-7,
    most: 1500,
    covers: 0.006,
    takes: 14,
    lift: -0.03,
  },
  /** The sponge that takes things off again: how wide it wipes, metres, and how
   *  long it is rubbed with nothing else there before icing comes off, seconds. */
  sponge: {r: 0.017, rubs: 0.3},
  /** Peanut butter and the like: how far from the middle of the plate there can be
   *  any, half as wide as the blade is, and how thick that leaves it, metres; and
   *  how much there is on the knife each time, cubic metres. */
  spread: {
    reach: 0.125,
    blade: 0.0155,
    thick: 0.0024,
    load: 1.6e-5,
    least: 0.00022,
  },
  /** A pizza: how far from the middle of the stone the dough can go and how wide
   *  that is, metres; how much comes out of the bag in a second and how much there
   *  is, cubic metres, which is one that covers it all or one that is a tower; how
   *  fast it runs, square metres a second, and how deep it `stands`. */
  pizza: {
    reach: 0.15,
    stone: 0.16,
    pours: 1.9e-4,
    most: 1.1e-3,
    runs: 2.4e-4,
    stands: 0.007,
    takes: 14,
    /** The edge of it that comes up in the oven: how far in that goes and how much
     *  higher it is there, metres. */
    crust: {wide: 0.021, tall: 0.0095},
    /** The sauce: half as wide as the ladle is and how thick that leaves it,
     *  metres, and how much is in it each time, cubic metres. */
    ladle: 0.021,
    sauce: 0.0017,
    load: 2.4e-5,
    /** Cheese: bits a second, and how much one of them comes to once there is a
     *  heap, cubic metres; how many of them are ever drawn, though the heap goes
     *  on growing after that; and how many are enough. */
    grates: 190,
    strand: 9e-8,
    strands: 2400,
    enough: 420,
    /** How hard it can be thrown, metres a second, and how many pieces make it
     *  what it is called. */
    throws: 0.9,
    /** A finger that goes no further than this is putting it there, metres. */
    taps: 0.014,
    pieces: 5,
    lift: -0.035,
  },
  /** Eating it. The most cuts there can be, the shortest that is one, metres, and
   *  how far apart that leaves the pieces. Then, in seconds from when they press:
   *  the hand has come, it is at their mouth, each bite, and the hand is gone
   *  again. `mouth` is how far in front of where they see from it is held, and how
   *  far up from that. */
  eating: {
    cuts: 5,
    least: 0.035,
    /** A finger that has gone less far than that has only tapped it, and one that
     *  goes this near the middle meant the middle, metres. And how fast the knife
     *  goes on by itself from there, metres a second. */
    tap: 0.014,
    middle: 0.011,
    speed: 0.42,
    apart: 0.0035,
    comes: 0.5,
    lifted: 1.15,
    bite: 0.55,
    bites: 3,
    ends: 3.2,
    mouth: [0.36, -0.045] as const,
    /** The one hand. How far round to the left it points, and how far in from the
     *  edge of it the thumb is; the thinnest and the thickest it can hold and what
     *  it was made for, as in models/eater.py; how far a piece goes up for the
     *  fingers to be got under it; where the shoulder is from the eye and which way
     *  the elbow goes; and from how far off it comes, and how far down. */
    hand: {
      turns: 1.05,
      inside: 0.014,
      thick: [0.006, 0.024, 0.046] as const,
      under: 0.02,
      shoulder: [0.24, -0.34, 0.06] as const,
      elbow: [1, -0.7] as const,
      comes: [0.3, -0.05] as const,
      /** From the thumb to the middle of the spoon, and how much of a piece goes on
       *  that. */
      spoon: 0.1,
      spoonful: 0.44,
      /** Anything taller than this, metres, is not so big once it is up by their
       *  face, or there would be nothing else to be seen. */
      tallest: 0.075,
      /** ...and when it is round something that stands up, as a muffin does. */
      cup: {grip: [0.037, 0, 0.01] as const, turns: 0.5, tips: 0.1},
    },
  },
  /** The most things there can be on one plate, and how high up they are let go
   *  of, metres; and how fast one slides off the edge of it, metres a second. */
  tops: {most: 60, from: 0.05, slides: 0.16},
} as const;

/** Inside it: src/pub/. The room is a scene of its own, with the street door in
 *  the wall at +z, the bar across the back of it facing that, and metres for
 *  everything. */
export const PUB = {
  /** The walls at either end. The left one is two metres past the window. */
  left: -5.55,
  right: 4.3,
  deep: 6.8,
  high: 2.5,
  /** Where the counter is: its two sides, its ends, how high it is; how far
   *  in the short arm of it comes, and where that ends, which is short of the
   *  wall so that there is a way in; and where the shelves behind it start and
   *  stop. The right end of it goes all the way to the wall. */
  bar: {
    back: -1.45,
    front: -0.85,
    left: -2.5,
    right: 4.3,
    arm: -1.9,
    ends: -2.35,
    shelf: -1.5,
    shelved: 2.3,
    top: 1.06,
  },
  fov: 62,
  /** Never less across than this, degrees: a phone is held upright. */
  across: 47,
  /** The middle of the mat that Joe's pint is on. */
  joe: [-2.1, -1.06] as const,
  walk: {
    speed: 2.1,
    eye: 1.62,
    round: 0.27,
    turn: 0.0048,
    from: [0, 2.75, 0.06] as const,
    pitch: -0.08,
    /** How near the counter is near enough to go behind it. */
    asks: 0.95,
  },
  /** Seconds that the curtain takes to close. */
  curtain: 0.28,
  /** Behind the bar. What is under here is about the middle of the drip tray, on
   *  the counter: x to the right, y up, z back towards whoever is pouring. */
  pour: {
    at: [-0.2, -1.25] as const,
    /** How far each of the two taps is to the side of that. */
    taps: {murphys: -0.085, guinness: 0.085} as const,
    eye: [-0.05, 0.66, 0.68] as const,
    look: [0.03, 0.225, -0.05] as const,
    /** They lean over to the left as they pull, to see round their own hand. */
    leant: [-0.24, 0.52, 0.56] as const,
    /** As they look hard at what they are doing, less is seen round it. */
    fov: 43,
    across: 30,
    /** How far they can look about, radians each way. */
    glance: [0.7, 0.55] as const,
    shoulders: [0.2, 0.3, 0.68] as const,
    /** Which way the elbow with the tap goes, out and up: lifted to begin with,
     *  and down by their side when it is open. The other is always down. */
    elbows: [
      [0.9, -0.55],
      [0.5, -1],
    ] as const,
    upper: 0.285,
    fore: 0.27,
    /** The end of the spout, the hinge of the handle and how far up it the
     *  hand is. */
    spout: 0.232,
    hinge: [0.325, -0.085] as const,
    grip: 0.199,
    /** How far round to the right of the handle that hand is, radians, with the
     *  tap shut and with it open. */
    turns: [0.7, 0.12] as const,
    /** ...and round the glass the other one is, upright and laid flat. */
    round: [0.42, 1.95] as const,
    /** No arm is ever straighter than this much of the length of it. */
    straight: 0.86,
    /** The middle of the mouth of the glass stays at this height under the
     *  spout, and comes back this far when it is laid flat. */
    mouth: 0.208,
    back: 0.035,
    /** How far up the glass the hand has it. */
    held: 0.06,
  },
  glass: {
    tall: 0.152,
    wall: 0.0022,
    base: 0.011,
    /** Metres up it, and how wide it is there to the outside. */
    murphys: [
      [0, 0.0305],
      [0.02, 0.0312],
      [0.06, 0.0346],
      [0.1, 0.0392],
      [0.13, 0.0424],
      [0.152, 0.0436],
    ],
    guinness: [
      [0, 0.0308],
      [0.025, 0.0306],
      [0.055, 0.0334],
      [0.085, 0.0388],
      [0.112, 0.0428],
      [0.132, 0.0432],
      [0.152, 0.0414],
    ],
  } as const,
  /** The stout. Everything is in glasses full, and glasses a second. */
  stout: {
    /** Four seconds for the lot with the tap wide open. A real one takes about
     *  twice that, which is a long time to hold a finger still. */
    flow: 0.25,
    /** The tap does nothing until it is this far down, and is wide open at
     *  this. */
    opens: [0.1, 0.8] as const,
    /** How much of what comes out is froth: at its best, and the more the
     *  glass is not at 45 degrees, and the harder it falls. */
    froth: [0.125, 0.24, 0.12] as const,
    /** Seconds for most of the bubbles to come up, and the longest it is ever
     *  waited for. */
    settles: 2.5,
    longest: 10,
    /** So many bubbles in it and it is all brown. */
    cloudy: 0.028,
    settled: 0.1,
    fades: 0.0025,
    /** It holds on at the lip: how much more than the shape would let it. */
    clings: 0.37,
    leaves: 0.55,
  },
  /** How it swings about in the glass when that is moved: how fast, radians a
   *  second, how soon that dies down with no head on it and how much sooner with
   *  one, as froth stills it; how much it is dragged round with the glass; and
   *  the furthest it goes, radians. */
  slosh: {fast: 15, calms: 0.07, head: 0.16, drags: 0.35, most: 0.75},
  /** What a pint is marked on, and out of how much. `[a, b, c, d]` is nothing
   *  until a, full marks from b to c, and nothing again from d. */
  marks: {
    tilt: {out: 20, band: [15, 38, 52, 75]},
    first: {out: 15, band: [0.5, 0.74, 0.86, 0.97]},
    settle: {out: 20},
    full: {out: 10, band: [0.82, 0.965, 1.05, 1.2]},
    head: {out: 15, band: [0.003, 0.009, 0.021, 0.042]},
    /** How much of the head may be big bubbles: all the marks, and none. */
    even: {out: 10, coarse: [0.1, 0.55]},
    /** Marks are taken away for this one, off the rest as well: from all ten of
     *  them down to `worst`, once this much of a glass is gone. A drip is let
     *  off. */
    spill: {out: 10, drip: 0.01, most: 0.2, worst: -50},
  },
  spill: {
    drops: 320,
    gravity: 9.8,
    /** The counter and the floor, in squares this big; how thick a film stays
     *  where it is, which is by more here and less there, and a glass of stout in these squares, metres. */
    counter: {cell: 0.02, across: 92, along: 30},
    floor: {cell: 0.045, across: 46, along: 34},
    film: 0.0019,
    glass: 0.000568,
    tray: 0.12,
    /** How much of what falls on the tray jumps out of it. */
    jumps: 0.45,
    /** The smallest drop, in glasses. */
    drop: 0.0007,
  },
  drink: {
    /** Glasses a second, at the most, and seconds from one swallow to the
     *  next. */
    gulp: 0.17,
    swallow: 0.52,
    /** Seconds the screen has to have been upright before it is believed. */
    stood: 0.35,
    /** Seconds at the start when nothing is drunk, while the glass is lifted.
     *  However the device is held at the end of them counts as upright. */
    ready: 1.1,
    /** How far it can be leant before any comes out, radians. A screen on its
     *  side is a wide glass, and one filled to the brim would spill at a
     *  wobble: so it is filled less, but never to less than `least`. */
    steady: 0.2,
    least: 0.8,
    /** Leant this far it starts to run out altogether, and this far it has.
     *  Any further and an iPad turns the picture round. */
    runs: [0.5, 0.95] as const,
    /** Tipped towards them: how far before any comes out, and how fast after
     *  that. It is all gone about 40 degrees later. */
    nod: 0.3,
    nods: 1.2,
    /** Somebody lying back has the screen tipped away from them to begin with.
     *  No more than this much of that is let count, either way. */
    back: [-0.35, 0.2] as const,
    /** How far a finger dragged right across the screen tips it, and how soon it
     *  stands up again when they let go. */
    drag: 2.4,
    rights: 3.5,
    /** Seconds of nothing being drunk before they are told how. */
    waits: 2.5,
    /** How it swings after the glass, and how fast that dies down. */
    swing: 10,
    calms: 2.6,
  },
} as const;

/** The painted houses about the Greyhound: world/milkMarket.ts. Where their
 *  fronts begin and end is the map's; colours are off photographs taken since
 *  the raspberry went on, about 2023. */
/** The top of Cork Street: world/corkStreet.ts. */
export const CORK_STREET = {
  /** The gardens on the corner of Friary Lane, a storey over the road: where
   *  the corner is, the way the wall goes along Barrack Street from there, and
   *  the way it goes up the lane; how far each goes; and from where to where
   *  along the street the gate is. */
  garden: {
    corner: [-52.6, -262.4] as const,
    along: [0.683, -0.731] as const,
    back: [-0.731, -0.683] as const,
    long: 22,
    deep: 7.6,
    gate: [8.6, 10.2] as const,
    steps: 8,
    /** How high the grass is over the path, and the wall. */
    lawn: 1.75,
    tall: 1.95,
    thick: 0.45,
    hedge: 1.05,
    /** So many clumps along the top of the ivy, or it looks like a box. */
    tufts: 46,
  },
  /** The blue house and the green one: the left end of their front, the wall
   *  between them and the right end. */
  doors: {
    left: [-60.3, -252.9] as const,
    middle: [-57.2, -256] as const,
    right: [-54.2, -259.1] as const,
    wide: 3.3,
    deep: 0.85,
    /** The roof over the doors: half its width, how far out it comes, how high
     *  it starts, and how much higher it goes. */
    hood: [1.7, 0.8, 2.3, 0.75] as const,
  },
  bins: [
    [-54.9, -257.9, 2.36, 0x3f6b3a],
    [-54.4, -258.4, 2.3, 0x6b4a35],
    [-75.9, -238.5, 2.36, 0xc8323a],
    [-79.2, -235.1, 2.4, 0x3f6b3a],
    [-79.8, -234.5, 2.3, 0x6b4a35],
    [-80.4, -233.9, 2.36, 0x2467c0],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** In order, as the wires go from each to the next: where; which way its
   *  lamp hangs out, if it has one; and the houses it has a wire to, x and z
   *  and how high up the wall. */
  poles: [
    {
      at: [-89.1, -209.7],
      lamp: null,
      drops: [
        [-94.6, -218.6, 5.2],
        [-90.4, -206, 5],
      ],
    },
    {
      at: [-76.2, -238.3],
      lamp: [1.5, 1.45],
      drops: [
        [-72.4, -211.9, 5],
        [-81, -233.6, 6.5],
      ],
    },
    {
      at: [-61, -242.1],
      lamp: null,
      drops: [
        [-58, -231.9, 5],
        [-50.4, -240.8, 5],
      ],
    },
    {
      at: [-50.8, -263.3],
      lamp: null,
      drops: [
        [-54.3, -259.2, 5.5],
        [-53.3, -273.5, 6],
      ],
    },
    {
      at: [-33.7, -281.9],
      lamp: null,
      drops: [[-33.7, -284.4, 5]],
    },
  ] as ReadonlyArray<{
    at: readonly [number, number];
    lamp: readonly [number, number] | null;
    drops: ReadonlyArray<readonly [number, number, number]>;
  }>,
  poleTall: 7.6,
  sag: 0.7,
  pots: [
    [-64, -248.9],
    [-63.3, -249.6],
    [-62.6, -250.3],
    [-61.8, -251],
    [-61.1, -251.7],
  ] as ReadonlyArray<readonly [number, number]>,
};

/** The café on the corner of Market Square: world/patsysCorner.ts. */
export const PATSYS = {
  /** Its left end, where the corner would be if it were square, and its right
   *  end; how far back it goes; and how wide the bend is. */
  left: [-101.33, -54.02] as const,
  corner: [-99.44, -50.57] as const,
  right: [-91.5, -55] as const,
  deep: 3.93,
  round: 2.1,
  /** Flat pieces to each side of the middle window, going round. */
  pieces: 4,
  eave: 8.1,
  over: 0.16,
  /** How far back the ridge is, and how high over the eaves. */
  ridge: [2.1, 1.15] as const,
  /** Width and length of the chimney, and its height. */
  stack: [0.7, 1.3, 0.9] as const,
  /** A window's width; the middle one is on the bend. The left is this share
   *  of the way along its wall, and the right so far past the bend. */
  window: [1.15, 0, 0.5, 2.6] as const,
  /** Upstairs: how high each sill is, and how tall the window over it. */
  floors: [
    [3.55, 1.65],
    [6.05, 1.35],
  ] as ReadonlyArray<readonly [number, number]>,
  shop: {top: 3.08, glass: [0.72, 2.42] as const},
  /** The shelf inside each window of the shop, with a vase of red flowers on
   *  it: how deep it is, how far in from the glass the vase stands, how tall
   *  and wide that is, how many flowers and how big. */
  shelf: 0.5,
  vase: {back: 0.23, tall: 0.34, wide: 0.085},
  blooms: {count: 19, size: 0.062, spread: 0.19, color: 0xff1414},
  /** How much of the glass in front of them shows. */
  glint: 0.1,
  /** Its name over the shop: how long and how tall the letters are. */
  name: [2.3, 0.24] as const,
  wall: 0xbdbec1,
  navy: 0x1c2658,
  brick: 0x8f5a44,
  moss: 0x6b6a4c,
  tables: [
    [-104.4, -52.9, 0.4],
    [-103.3, -50.9, 2.1],
  ] as ReadonlyArray<readonly [number, number, number]>,
} as const;

export const MILK_MARKET = {
  // The left and right end of each front, seen from outside.
  bookLeft: [-90.7, -84.4] as const,
  bookRight: [-85.5, -89.1] as const,
  aquaRight: [-81.2, -95.6] as const,
  corner: [-84.3, -82.9] as const,
  plumRight: [-82.2, -86.9] as const,
  plumLeft: [-79.1, -93.1] as const,
  backCorner: [-75.1, -83.4] as const,
  mall: [
    [-79.1, -93.1],
    [-76.3, -98],
    [-74.5, -101.8],
    [-72.7, -106],
  ] as ReadonlyArray<readonly [number, number]>,
  limeLeft: [-82.6, -79.5] as const,
  limeRight: [-79.2, -73.3] as const,
  iceRight: [-77, -69.2] as const,
  streetLeft: [-73.9, -63.1] as const,
  streetRight: [-66.2, -67.3] as const,
  stoneLeft: [-82.8, -62.2] as const,
  tealLeft: [-86, -68.3] as const,
  tealRight: [-90.74, -77.3] as const,
  tealDeep: 5.2,
  paleRight: [-101.33, -54.02] as const,
  skyLeft: [-123.53, -70.22] as const,
  skyRight: [-116.34, -73.56] as const,
  colours: {
    purple: 0x7a5cb8,
    aqua: 0x9cc9c3,
    orange: 0xf06a1c,
    gold: 0xeda71f,
    lime: 0xb4cc22,
    magenta: 0xc9327c,
    yellow: 0xf4cb1f,
    leaf: 0x6fb52f,
    raspberry: 0xd23a68,
    navy: 0x1f2a4d,
    plum: 0xa4437f,
    lilac: 0x2f3458,
    butter: 0xf0b030,
    cobalt: 0x3f4b46,
    teal: 0x1f97b4,
    red: 0xb8262f,
    pale: 0xa9b8cc,
    sky: 0x86c5d3,
    royal: 0x1f57c2,
  },
  /** In front of Marian Terrace, one garden at a time. */
  walls: [
    [[-97.6, -83.2], [-101.6, -81.4], 0x2b2d33],
    [[-102.6, -80.9], [-106.4, -79.2], 0xc2433f],
    [[-107.4, -78.8], [-111, -77.2], 0x7a4f3c],
    [[-112, -76.7], [-115.4, -75.2], 0xe8dcae],
  ] as ReadonlyArray<
    readonly [readonly [number, number], readonly [number, number], number]
  >,
  tables: [
    [-81.6, -68.2],
    [-82.7, -70.4],
    [-83.8, -72.6],
    [-84.9, -74.8],
    [-86, -77],
    [-83.6, -67.6],
  ] as ReadonlyArray<readonly [number, number]>,
  planters: [
    [-81.6, -73.4],
    [-88.6, -80.6],
    [-82.9, -91.2],
    [-79.2, -98],
    [-113.5, -69.5],
  ] as ReadonlyArray<readonly [number, number]>,
  /** x, z, which way round, and colour. */
  benches: [
    [-86.8, -82.2, 2.68, 0xc22b2b],
    [-110.5, -71.4, 2.7, 0xd8c587],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  lamp: [-90.6, -81.4] as const,
  /** All that is paved wall to wall. It runs in under the houses. */
  square: [
    [-129, -66.6],
    [-124, -71],
    [-116.6, -74.2],
    [-97, -83.6],
    [-90.7, -85],
    [-85.8, -89.4],
    [-77.4, -103.6],
    [-72.4, -106],
    [-78.6, -93],
    [-83.6, -82.8],
    [-76.6, -69],
    // Down the middle of the road, as it stops at the kerb by itself.
    [-73, -61],
    [-87.8, -53.9],
    [-100.4, -49.3],
    [-107.4, -48.4],
    [-121.6, -63.5],
  ] as ReadonlyArray<readonly [number, number]>,
  lane: [
    [-88.4, -83.4],
    [-74.6, -59],
  ] as const,
  /** The grey flags: how far out they go each side of that line. */
  laneFrom: -1.8,
  laneTo: 6.6,
  /** The size of a piece of it, the smallest at an edge, and how many each
   *  way from the top of the lane. */
  laid: 0.6,
  finest: 0.1,
  reach: 100,
  /** How far it keeps off the road, which is the width of a kerb and a bit;
   *  how far over the paving below; and how far about it looks for the top
   *  of that. */
  offRoad: 0.22,
  proud: 0.03,
  smooth: 0.8,
  brick: 0x8f5b4c,
  flags: 0x8f8f8c,
} as const;

/** Ballinacubby Estate: what is round the houses, in metres, off Street View
 *  and the picture from above. The houses are in tools/survey, and the ground
 *  is in tools/build-map.mjs. See world/ballinacubby.ts. */
export const BALLINACUBBY = {
  /** No tree is made up for a garden in here: they are all yards, and the few
   *  trees there are have been put where they stand. West, north, east, south. */
  within: [-386, 112, -275, 222],
  thick: 0.2,
  /** Yard walls: the colour of whoever's it is, how high, and the line. A cope
   *  is only given where it is not the colour of the wall. */
  walls: [
    // The blue house at the north-west corner, and its two neighbours.
    {
      color: 0x4a7fa8,
      tall: 1.7,
      line: [
        [-362, 139.4],
        [-367.6, 138.7],
        [-369.9, 139.8],
        [-370.6, 142.2],
      ],
    },
    {
      color: 0x4a7fa8,
      tall: 1.8,
      line: [
        [-369.7, 148.4],
        [-370.4, 150.6],
      ],
    },
    {
      color: 0xdcbf78,
      tall: 1.9,
      line: [
        [-370.4, 150.6],
        [-372, 154.6],
      ],
    },
    {
      color: 0xa8484c,
      tall: 1.8,
      line: [
        [-372, 154.6],
        [-373.1, 159],
        [-372.8, 161.6],
        [-370.8, 163.1],
        [-365.6, 162.4],
      ],
    },
    // The yards along the north side.
    {
      color: 0xdcbf78,
      cope: 0x3a4a5e,
      tall: 1.8,
      line: [
        [-353.6, 137.6],
        [-354.2, 131.4],
        [-346, 131.4],
      ],
    },
    {
      color: 0xb8504c,
      tall: 1.8,
      line: [
        [-343, 131.6],
        [-338.6, 131.9],
      ],
    },
    {
      color: 0x1f9080,
      tall: 1.7,
      line: [
        [-338.6, 131.9],
        [-332.8, 132.4],
        [-332.9, 139.8],
      ],
    },
    // Along the road, grey-green and stepped, then whitewash wearing off.
    {
      color: 0x848a80,
      tall: 1.7,
      line: [
        [-330.6, 146.6],
        [-323.4, 146.6],
        [-322.1, 147.5],
        [-321.8, 153.4],
      ],
    },
    {
      color: 0x848a80,
      tall: 2.1,
      line: [
        [-321.8, 153.4],
        [-321.8, 158.4],
      ],
    },
    {
      color: 0xcfcfc8,
      tall: 1.7,
      line: [
        [-321.8, 158.4],
        [-323, 163.4],
        [-326.4, 165],
        [-326.8, 169.6],
        [-325.8, 170],
      ],
    },
    {
      color: 0xe8dfc2,
      tall: 1.2,
      line: [
        [-329, 165.2],
        [-326.6, 165.4],
      ],
    },
    // The yards of the row south of the lane, from the west.
    {
      color: 0xb5a284,
      tall: 1.8,
      line: [
        [-325.6, 169.8],
        [-323.2, 170],
      ],
    },
    {
      color: 0xafc4b5,
      tall: 1.8,
      line: [
        [-319.6, 172],
        [-319.4, 166.8],
        [-317.8, 166.9],
      ],
    },
    {
      color: 0xe3b964,
      tall: 1.8,
      line: [
        [-313.2, 166.9],
        [-309.2, 167.1],
        [-309, 172.8],
      ],
    },
    {
      color: 0xdad8cf,
      tall: 1.5,
      line: [
        [-309.2, 168.2],
        [-307.4, 168.4],
      ],
    },
    // The court by the bare-rendered house: blocks, and a gate with balls on.
    {
      color: 0x9a9890,
      tall: 1.6,
      line: [
        [-300.4, 153.8],
        [-294.8, 154.2],
        [-294.6, 159.4],
        [-291.4, 159.6],
      ],
    },
    {
      color: 0xb0b2ae,
      cope: 0x7c93b4,
      tall: 1.6,
      line: [
        [-288.4, 159.8],
        [-285.6, 160],
      ],
    },
    // The three houses south-east of that, cream then dark green then white.
    {
      color: 0xd9d3bf,
      tall: 1.2,
      line: [
        [-299.8, 177.4],
        [-291.4, 177.6],
      ],
    },
    {
      color: 0xd0cab6,
      cope: 0x5a5a62,
      tall: 1.5,
      line: [
        [-288.4, 180.4],
        [-288.6, 187],
      ],
    },
    {
      color: 0x2e3236,
      tall: 1.9,
      line: [
        [-288.6, 187],
        [-288.6, 187.8],
      ],
    },
    {
      color: 0xf0f0ee,
      tall: 1.7,
      line: [
        [-288.6, 192.4],
        [-288.8, 197.4],
        [-291, 197.4],
      ],
    },
    // The two blocks by the way in.
    {
      color: 0xc9cbcc,
      tall: 1.5,
      line: [
        [-298.2, 200.4],
        [-293, 200.8],
        [-293, 204],
      ],
    },
    {
      color: 0xc9cbcc,
      tall: 1.5,
      line: [
        [-293, 205.4],
        [-292.6, 209.8],
      ],
    },
    {
      color: 0xc3c9d2,
      tall: 1.7,
      line: [
        [-290.6, 215.8],
        [-290.4, 219.8],
        [-295.2, 219.6],
      ],
    },
    // The court at the west end: three colours, then dark, then old whitewash.
    {
      color: 0xaab2c6,
      tall: 1.9,
      line: [
        [-357.4, 163.4],
        [-362.2, 163.4],
        [-362.3, 167.6],
      ],
    },
    {
      color: 0xe6d98a,
      tall: 1.8,
      line: [
        [-362.3, 167.6],
        [-362.3, 172],
      ],
    },
    {
      color: 0xd5d8de,
      tall: 1.8,
      line: [
        [-362.3, 172],
        [-362.8, 173.2],
        [-364, 173.4],
      ],
    },
    {
      color: 0x34373a,
      tall: 1.9,
      line: [
        [-364, 173.4],
        [-373, 173.8],
      ],
    },
    {
      color: 0xd6d3c8,
      tall: 1.9,
      line: [
        [-373, 173.8],
        [-375.2, 173.9],
      ],
    },
    {
      color: 0xa9a9a2,
      tall: 1.7,
      line: [
        [-375.2, 173.9],
        [-385, 174],
      ],
    },
    // The low white terrace's gardens.
    {
      color: 0xecebe6,
      tall: 0.7,
      line: [
        [-385.2, 186.6],
        [-385.2, 190.8],
        [-362.3, 192.2],
        [-362, 188.8],
      ],
    },
    // Both sides and the head of the short road up from Ballinacubby.
    {
      color: 0xcfcbbd,
      tall: 1,
      line: [
        [-356.4, 200.6],
        [-362.4, 200.2],
        [-362.8, 213.4],
        [-357, 214],
      ],
    },
    {
      color: 0xc2d0b4,
      tall: 1.8,
      line: [
        [-346.6, 201.4],
        [-344.6, 201.6],
        [-344.8, 208.4],
      ],
    },
    {
      color: 0xcfcbbd,
      cope: 0x2c2d2f,
      tall: 1.8,
      line: [
        [-344.8, 208.4],
        [-345, 215.8],
        [-348.2, 215.4],
      ],
    },
    {
      color: 0x8d937f,
      tall: 1.7,
      line: [
        [-344, 195.4],
        [-344.4, 200.6],
      ],
    },
    {
      color: 0xead9c8,
      tall: 1.6,
      line: [
        [-343.3, 201.7],
        [-339.4, 201.9],
      ],
    },
    {
      color: 0xeceff1,
      tall: 1.6,
      line: [
        [-339.4, 201.9],
        [-336.4, 202],
      ],
    },
    {
      color: 0xc3c9dc,
      tall: 1.8,
      line: [
        [-335.1, 202.2],
        [-335, 206.4],
      ],
    },
    {
      color: 0xb7bfdf,
      tall: 1.8,
      line: [
        [-335, 207.4],
        [-335, 210.4],
      ],
    },
    {
      color: 0xa3b3dc,
      tall: 2.2,
      line: [
        [-335, 210.4],
        [-335.2, 217],
        [-328.8, 217.2],
      ],
    },
    // The old wall over Presentation Terrace, with a gate in it.
    {
      color: 0x8a8378,
      tall: 1.5,
      rough: true,
      line: [
        [-369.4, 122.6],
        [-364.6, 119.8],
        [-361.8, 119.2],
      ],
    },
    {
      color: 0x8a8378,
      tall: 1.5,
      rough: true,
      line: [
        [-359.2, 118.9],
        [-354, 118.6],
        [-323.5, 120.2],
      ],
    },
    // The garden beside the blue house over its car port.
    {
      color: 0xb4b9ba,
      tall: 1.2,
      line: [
        [-318, 137.4],
        [-317.8, 128],
      ],
    },
  ] as ReadonlyArray<{
    color: number;
    cope?: number;
    tall: number;
    /** Old stone and blocks, and not render. */
    rough?: boolean;
    line: ReadonlyArray<readonly [number, number]>;
  }>,
  /** The gardens in front of the doors, each with a wall between it and the
   *  next: the corners of the house, left and right to somebody looking at it;
   *  how far out it comes; its colour; and how far along the gate is. Some have
   *  a clipped hedge behind the wall, and one has a railing on it. */
  gardens: [
    {
      left: [-319.9, 217.3],
      right: [-319.2, 210.8],
      deep: 1.9,
      color: 0xa3b3dc,
      gate: 0.75,
      rail: true,
    },
    {
      left: [-319.2, 210.8],
      right: [-318.6, 204.2],
      deep: 1.9,
      color: 0xd9dae2,
      gate: 0.25,
    },
    {
      left: [-317.1, 204.3],
      right: [-316.4, 197.8],
      deep: 1.9,
      color: 0xb9bfae,
      gate: 0.3,
    },
    {
      left: [-304.3, 210],
      right: [-304.6, 214.25],
      deep: 2.6,
      color: 0xeef0f2,
      gate: 0.6,
      hedge: true,
    },
    {
      left: [-304.6, 214.25],
      right: [-304.9, 218.5],
      deep: 2.6,
      color: 0xc9cfda,
      gate: 0.3,
      hedge: true,
    },
    {
      left: [-307.6, 200],
      right: [-307.95, 204.25],
      deep: 2.6,
      color: 0xf0f0ee,
      gate: 0.6,
      hedge: true,
    },
    {
      left: [-307.95, 204.25],
      right: [-308.3, 208.5],
      deep: 2.6,
      color: 0xf0f0ee,
      gate: 0.3,
      hedge: true,
    },
    {
      left: [-302.1, 181.1],
      right: [-302.5, 186.35],
      deep: 2.2,
      color: 0xd9d3bf,
      gate: 0.75,
    },
    {
      left: [-302.5, 186.35],
      right: [-302.9, 191.6],
      deep: 2.2,
      color: 0x4f6467,
      gate: 0.75,
      hedge: true,
    },
    {
      left: [-302.9, 191.6],
      right: [-303.2, 196.5],
      deep: 2.2,
      color: 0xf0f0ee,
      gate: 0.75,
    },
    {
      left: [-330.6, 183.6],
      right: [-326.1, 184.1],
      deep: 2.2,
      color: 0x416d9c,
      gate: 0.75,
    },
    {
      left: [-326.1, 184.1],
      right: [-321.6, 184.6],
      deep: 2.2,
      color: 0xb5a284,
      gate: 0.75,
    },
    {
      left: [-319.7, 183.5],
      right: [-316, 183.8],
      deep: 2.8,
      color: 0xeef0ec,
      gate: 0.75,
    },
    {
      left: [-314.2, 182],
      right: [-309.7, 182.35],
      deep: 2.6,
      color: 0xe3b964,
      gate: 0.75,
    },
    {
      left: [-309.7, 182.35],
      right: [-305.2, 182.7],
      deep: 2.6,
      color: 0xdad8cf,
      gate: 0.75,
      hedge: true,
    },
    {
      left: [-353.6, 147.4],
      right: [-348.7, 147.93],
      deep: 2.4,
      color: 0xe6dfc6,
      gate: 0.75,
    },
    {
      left: [-348.7, 147.93],
      right: [-343.8, 148.45],
      deep: 3.4,
      color: 0xdcbf78,
      gate: 0.75,
    },
    {
      left: [-343.8, 148.45],
      right: [-338.9, 148.97],
      deep: 6,
      color: 0xb8504c,
      gate: 0.75,
    },
    {
      left: [-338.9, 148.97],
      right: [-334.0, 149.5],
      deep: 3.4,
      color: 0x1fa088,
      gate: 0.75,
    },
    {
      left: [-357.8, 162.9],
      right: [-357.07, 156.37],
      deep: 5.4,
      color: 0xa8484c,
      gate: 0.75,
    },
    {
      left: [-357.07, 156.37],
      right: [-356.34, 149.8],
      deep: 5.4,
      color: 0xe6dfc6,
      gate: 0.3,
    },
    {
      left: [-347.6, 183.7],
      right: [-347.1, 177.8],
      deep: 2.4,
      color: 0xcdc1ab,
      gate: 0.75,
    },
    {
      left: [-347.1, 177.8],
      right: [-346.6, 171.8],
      deep: 2.4,
      color: 0xe6d98a,
      gate: 0.75,
    },
    {
      left: [-349.7, 171.6],
      right: [-349.2, 165.6],
      deep: 2.4,
      color: 0xc3c9d6,
      gate: 0.75,
    },
    {
      left: [-334.6, 150.9],
      right: [-335.7, 157.2],
      deep: 2.8,
      color: 0x7f8478,
      gate: 0.75,
    },
    {
      left: [-335.7, 157.2],
      right: [-336.9, 163.5],
      deep: 4,
      color: 0xd3dbe4,
      gate: 0.75,
      hedge: true,
    },
    {
      left: [-336.9, 163.5],
      right: [-338, 169.8],
      deep: 5.6,
      color: 0xf0efea,
      gate: 0.75,
    },
    {
      left: [-330.2, 189.1],
      right: [-336.7, 188.5],
      deep: 1.7,
      color: 0xeceff1,
      gate: 0.75,
    },
    {
      left: [-336.7, 188.5],
      right: [-343.3, 187.9],
      deep: 1.7,
      color: 0xead9c8,
      gate: 0.75,
    },
    {
      left: [-343.2, 186.3],
      right: [-349.7, 185.7],
      deep: 1.7,
      color: 0x868b79,
      gate: 0.75,
    },
  ] as ReadonlyArray<{
    left: readonly [number, number];
    right: readonly [number, number];
    deep: number;
    color: number;
    gate: number;
    hedge?: boolean;
    rail?: boolean;
  }>,
  /** Their walls, the piers at a gate and the gap for it, the path to the
   *  door, and a hedge: how thick, and how high over the ground. */
  garden: {
    tall: 0.65,
    thick: 0.16,
    pier: {wide: 0.34, tall: 1},
    gap: 0.95,
    path: 0.05,
    hedge: {wide: 0.6, tall: 1.35, color: 0x4f6e34},
    rail: 0.45,
  },
  /** And a low wall by itself between two of the gardens that are long: the
   *  bungalows', and those of the white terrace. */
  dividers: [
    [-356.2, 207.3, -362.5, 206.8, 0xcfcbbd],
    [-379.4, 187.2, -379.4, 191, 0xecebe6],
    [-373.6, 187.6, -373.6, 191.4, 0xecebe6],
    [-367.8, 188.2, -367.8, 191.8, 0xecebe6],
  ] as ReadonlyArray<readonly [number, number, number, number, number]>,
  /** Gates: the two ends, how high, and the colour of the boards. */
  gates: [
    [-370.6, 142.2, -370.4, 143.4, 1.7, 0x3f6d92],
    [-346, 131.4, -345.6, 132.6, 1.7, 0x6e5f4c],
    [-317.8, 166.9, -316.9, 166.9, 1.7, 0x6b4a35],
    [-291.4, 159.6, -288.4, 159.8, 1.6, 0x24262a],
    [-288.6, 190.6, -288.6, 192.4, 1.8, 0x1f2124],
    [-293, 204, -293, 205.4, 1.5, 0x6b4632],
    [-292.8, 210, -291.6, 210.2, 1.6, 0x35383c],
    [-344.4, 200.6, -343.3, 201.7, 1.7, 0x33363a],
    [-336.4, 202, -335.1, 202.2, 1.7, 0x5b87c0],
    [-335, 206.4, -335, 207.4, 1.8, 0x7d8590],
    [-361.8, 119.2, -359.2, 118.9, 1.4, 0xc43a30],
    [-318, 137.8, -313, 138.2, 1.7, 0x9a9184],
  ] as ReadonlyArray<readonly [number, number, number, number, number, number]>,
  /** The sheds, each under one slope of tiles: the two ends of its low side,
   *  how far back from that it goes (to the left of somebody walking from the
   *  one end to the other), how high each side is, and its colour. */
  sheds: [
    [-343.2, 131.4, -345.8, 131.3, 3, 2.1, 2.9, 0xc08a58],
    [-333.2, 135.6, -335.6, 135.4, 3.2, 1.8, 2.7, 0x1f9080],
    [-317.4, 165.4, -315.3, 165.5, 3, 2, 2.8, 0xa9c0b8],
    [-315.3, 165.5, -313.2, 165.6, 3, 2, 2.8, 0xe3b964],
    [-325, 168.6, -322.8, 168.7, 3, 1.9, 2.8, 0xb5a284],
    [-307.4, 168.4, -304.8, 168.5, 3, 2, 2.8, 0xdad8cf],
    [-302.4, 177.2, -299.8, 177.3, 2.8, 2, 2.8, 0xd9d3bf],
    [-291.4, 177.4, -288.4, 177.5, 3, 2, 2.9, 0xd9d3bf],
    [-288.4, 187.8, -288.4, 190.6, -3.2, 2, 3, 0x2e3236],
    [-290.4, 212.6, -290.4, 215.8, -3.2, 1.9, 2.8, 0xe9ebec],
    [-293.6, 206, -293.6, 209.4, -3, 1.9, 2.7, 0xf0f0ee],
    [-289, 194.4, -289, 197.2, -2.2, 1.8, 2.5, 0xf0f0ee],
    [-334.8, 211.6, -334.8, 216.8, 3, 2.1, 2.7, 0xa3b3dc],
    [-339.4, 198.2, -342, 198, 2.6, 2, 2.8, 0x8d937f],
    [-370, 156.4, -370, 159.6, 2.6, 1.7, 2.5, 0x7a5a42],
    [-361.8, 164.4, -361.8, 167.2, 2.6, 1.9, 2.7, 0xaab2c6],
    [-361.8, 168.8, -361.8, 171.4, 2.6, 1.9, 2.7, 0xe6d98a],
  ] as ReadonlyArray<
    readonly [number, number, number, number, number, number, number, number]
  >,
  /** Raised kerbs round the grass: so wide and so high. */
  kerb: {wide: 0.14, tall: 0.11, color: 0xa9a59b},
  kerbs: [
    // Round the corner by the way in, and the bays beside it.
    [
      [-285.6, 221.9],
      [-284.7, 219.4],
      [-284.4, 210.6],
      [-291.2, 210.3],
      [-291.4, 199.2],
      [-284.2, 199],
      [-284.2, 192.6],
    ],
    [
      [-284.4, 189.6],
      [-287, 176],
      [-287.4, 172.2],
      [-303.2, 172.2],
      [-304, 167],
    ],
    [
      [-277.8, 209.8],
      [-278.4, 199],
      [-278.2, 187.6],
      [-281.6, 170],
      [-282.6, 162.4],
    ],
    [
      [-332.2, 126.4],
      [-324.4, 126.6],
      [-323.6, 129.8],
      [-331.4, 130.8],
    ],
    [
      [-337.8, 126.3],
      [-337.8, 130.8],
    ],
    [
      [-345.7, 130.8],
      [-345.7, 126.1],
      [-356.6, 125.6],
      [-360.4, 130.8],
    ],
    [
      [-317.6, 157.8],
      [-317.4, 149.4],
      [-317.6, 138.8],
    ],
    [
      [-317.2, 158.9],
      [-300.6, 159],
    ],
    [
      [-372.4, 172.8],
      [-378, 171.6],
      [-379.6, 164.4],
      [-377.6, 156],
      [-373.6, 141],
      [-370.4, 131],
    ],
    [
      [-335.9, 202.4],
      [-335.9, 219],
      [-334, 221.4],
    ],
    [
      [-345, 216.4],
      [-345.4, 218],
    ],
  ] as ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  /** White lines between the cars, where there are any: each from the kerb to
   *  the open end. */
  bays: [
    [-298.6, 172, -298.4, 167.2],
    [-296, 172, -295.8, 167.2],
    [-293.4, 172, -293.2, 167.2],
    [-290.8, 172, -290.6, 167.2],
    [-291.2, 201.8, -286.6, 201.9],
    [-291.2, 204.4, -286.6, 204.5],
    [-291.2, 207, -286.6, 207.1],
    [-273, 212.6, -277.8, 212.6],
    [-273, 215.2, -277.8, 215.2],
    [-273, 217.8, -277.8, 217.8],
    [-331, 133.4, -326.2, 132.8],
    [-331, 136, -326.2, 135.4],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  line: {wide: 0.1, proud: 0.03, piece: 0.8},
  /** Street lamps, and which way the arm goes: east and south. */
  lamp: {tall: 6, arm: 1.1, color: 0xb4b7b6},
  lamps: [
    [-285.4, 198.4, 1, 0],
    [-288.4, 173, 0.3, -1],
    [-331.8, 128, 0, -1],
    [-359.2, 132.6, -1, 0],
    [-374.6, 173.2, 0, -1],
    [-333.2, 218.6, -1, 0],
    [-309.4, 220.4, 0, 1],
  ] as ReadonlyArray<readonly [number, number, number, number]>,
  /** Boulders on the grass, to keep cars off it: where, and how big. */
  boulders: [
    [-317.4, 221.2, 0.7],
    [-315, 220.2, 0.8],
    [-312.6, 219.6, 0.7],
    [-310.6, 219, 0.6],
  ] as ReadonlyArray<readonly [number, number, number]>,
  /** The bare-rendered house's porch: the front corners, left and right, how
   *  deep and how high it is, and the glass round the balcony on it. */
  porch: {
    left: [-310.8, 157.4],
    right: [-305.6, 157.6],
    deep: 2.6,
    tall: 2.75,
    glass: 1,
    boards: 0x8f8a82,
    pane: 0xa9c4c4,
  },
} as const;

/** The hidden settings for whoever is making the game: ui/readout.ts. */
/** What is kept of how hard the game is working: see core/gauge.ts. */
export const GAUGE = {
  /** Pictures that are looked back over: half a minute at sixty a second. */
  frames: 1800,
  /** A picture this late, milliseconds, can be felt, and is written down with
   *  all that was going on; and how many of those are kept. */
  late: 50,
  kept: 40,
  /** Later than this is a tab that was put away. */
  away: 3000,
  /** How long the button says that it has copied, milliseconds. */
  says: 1800,
} as const;

export const DEV = {
  /** So many taps on the word "Settings", each within so many seconds of the
   *  last, open them; and the same again puts them away. */
  taps: 5,
  apart: 0.5,
  /** Seconds between one reading and the next: long enough to read it. */
  every: 0.5,
  /** Figures after the point in where they are. Five is about a metre. */
  places: 5,
} as const;

/** Playing with other people, near or far: src/together. */
export const TOGETHER = {
  /** How many there can be, whoever invited them included. Each is as much to
   *  draw as the player is. */
  most: 4,
  /** What a code is made of, as in Vroom: nothing that looks like a figure. */
  code: 5,
  alphabet: "ABCDEFGHJKLMNPQRSTVWXY",
  /** The clocks: see RoomRules in shared/room.ts. */
  pings: 1,
  keepPings: 8,
  waitFor: 10,
  /** Seconds to try to get straight to the host before going by way of the relay,
   *  which is the only part of this that could cost anything; to wait for a
   *  password to that; and to go on using the one. It has to be well short of
   *  LASTS in api/_relay.js, for there to be some of it left to play in. */
  direct: 7,
  relay: 5,
  relayKept: 3600,
  /** How long somebody waits to be let in, seconds, and how many can at once. */
  knocks: {waits: 120, most: 4},
  /** Seconds without a word from a screen before it has gone. It says something
   *  every second, however little is going on. */
  quiet: 9,
  /** How many times a second each says where they are, and how far behind that
   *  they are shown, seconds: two of those, so that with one lost there is
   *  still something to go towards. Nobody here is racing them to a line. What
   *  comes from another house takes longer, so it is further behind for those:
   *  as long as it takes and one more, up to `smoothest`. It goes up by `later`
   *  of what is wanting each time, and down by `sooner`, as one that was late is
   *  seldom the last. */
  rate: 20,
  smooth: 0.1,
  smoothest: 0.5,
  later: 0.3,
  sooner: 0.01,
  /** With no more news they carry on as they were for this long, seconds, and
   *  after `gone` are not shown at all. */
  carries: 0.25,
  gone: 4,
  /** How many of the last times are kept to go between. */
  keeps: 8,
  /** Further than this from one to the next, metres, they did not go there but
   *  were put there. The fastest dive is about half of it. */
  jump: 30,
  /** Somebody whose screen was lost is looked for this often, seconds, and for
   *  this long: washing a dog takes a while, and on a tablet that is another
   *  page, which comes back as if it had been lost. */
  again: 4,
  tries: 900,
  /** How long after that a page still knows that it was in a game, seconds. */
  remembers: 1800,
  /** Who invites is listed for others near by. They say so this often, seconds,
   *  and whoever is looking asks this often. FRESH in api/_nearby.js is how
   *  long it lasts, and has to be longer than the first. */
  tells: 20,
  asks: 5,
  /** On Chofter Games, whoever is listed is only shown once this has got to them without going
   *  outside, as the server cannot tell a house from a whole phone company. How
   *  long it tries, seconds, and how soon again if it did not. */
  near: {tries: 3, again: 15},
  patience: 8,
  /** The longest name, as in api/_nearby.js. */
  name: 20,
  /** A colour for each, for their name, and their dot on the little map. */
  colours: ["#1f7ae0", "#e2662f", "#8a3fc4", "#1f9d55"],
  /** And which of KARTS each has in a race with the others, the nearest there is
   *  to that. */
  karts: [3, 2, 1, 0],
  /** Asking the others along. How long an invitation is up, seconds, and how
   *  long whoever asked them to a race waits for the last of them to say; how
   *  long after that it starts, for everybody to be there by; and how soon the
   *  same person can ask for the same thing again without being a pest. */
  asking: {up: 25, waits: 20, starts: 5.5, again: 45},
  /** Pushing an invitation up off the screen: how far a finger goes before it is
   *  that and not a tap, and before letting go is enough, pixels; or how fast it
   *  is going then, pixels a millisecond; and how long it takes to go or to drop
   *  back, milliseconds. */
  swipe: {from: 8, far: 44, fast: 0.45, takes: 180},
  /** Somebody who was at the bar with them and has gone may only be between one
   *  page and the next. They are waited for this long, seconds. */
  pulling: 30,
  /** Metres: how far off they are still drawn; how far over their feet their
   *  name is, and over what they ride; and from how far off it says how far. */
  seenFrom: 700,
  tag: {
    ...{foot: 2.15, horse: 2.9, kart: 1.9, balloon: 2.7},
    ...{boat: 2.15, crew: 2.15},
  },
  /** How fast somebody else's boat goes for the most froth behind it, metres a
   *  second. */
  froths: 6,
  says: 60,
  /** How far beside somebody to come down, metres, when going to them: on
   *  foot, and by what they are on. */
  beside: {foot: 1.6, ride: 2.6},
  /** Or how far behind them and over them, if they are up in the air. With
   *  gravity it is on the ground, so many times as far off as they are high, up
   *  to the `most`; and looking up at them, no steeper than `nod`. */
  behind: {back: 7, up: 2.5, off: 1.6, most: 90, nod: 0.5},
  /** The dark patch under somebody on foot: metres across, and how far over the
   *  ground there is none left. */
  shade: {across: 1.1, gone: 6},
  /** How long a word about who has come or gone is up, seconds. */
  news: 4,
} as const;

/** What is put up in the town on a day that is a celebration: world/celebrations.ts.
 *  It is the day in the game that counts, and the real one as well. */
export const CELEBRATIONS = {
  /** Up this many days before it, and down again so many after: three in all. */
  around: 1,
  /** The month and the day that each of them is, and Easter is worked out. They
   *  are far enough apart that no two are ever up at once. */
  all: [
    {
      id: "newYear",
      says: "Happy New Year!",
      day: [1, 1],
      flags: [0xe8b93c, 0xf4f1e6, 0x24356b],
      cloth: "#1d2b5c",
      ink: "#ffd75e",
    },
    {
      id: "brigid",
      says: "Happy St Brigid's Day!",
      day: [2, 1],
      flags: [0x3f9a5a, 0xf7f3e3, 0xe3c56a],
      cloth: "#f7f3e3",
      ink: "#2c7a45",
    },
    {
      id: "valentine",
      says: "Happy Valentine's Day!",
      day: [2, 14],
      flags: [0xd92b4b, 0xffffff, 0xf58fb0],
      cloth: "#d92b4b",
      ink: "#ffffff",
    },
    {
      id: "patrick",
      says: "Happy St Patrick's Day!",
      day: [3, 17],
      flags: [0x169b62, 0xffffff, 0xff883e],
      cloth: "#14804f",
      ink: "#ffffff",
    },
    {
      id: "easter",
      says: "Happy Easter!",
      day: "easter",
      flags: [0xf7d14c, 0xb79be0, 0x8fd3a8, 0xf7a8c4, 0x8cc8ee],
      cloth: "#fff3b8",
      ink: "#7a4fb5",
    },
    {
      id: "bonfire",
      says: "Happy Bonfire Night!",
      day: [6, 23],
      flags: [0xe2452b, 0xf59a23, 0xffd84a],
      cloth: "#c93a1f",
      ink: "#ffe27a",
    },
    {
      id: "halloween",
      says: "Happy Halloween!",
      day: [10, 31],
      flags: [0xf07d1a, 0x1d1a22, 0x6b3fa0],
      cloth: "#1d1a22",
      ink: "#ff9430",
      lights: [0xff8a1f, 0xa060ff],
    },
    {
      id: "christmas",
      says: "Happy Christmas!",
      day: [12, 25],
      flags: [0xc8202f, 0xffffff, 0x1c7a3e],
      cloth: "#b81c2b",
      ink: "#ffffff",
      lights: [0xffd27a, 0xff4a3d, 0x4fd66a, 0x5aa8ff],
    },
  ] as ReadonlyArray<Celebration>,
  /** Across the streets of the town: within so far of the middle of it, metres;
   *  how far apart; how wide a street is from one front to the other; how high
   *  up, and how much higher the houses have to be. */
  middle: [-130, -40] as const,
  within: 260,
  apart: 19,
  across: [4, 15] as const,
  up: 5.3,
  spare: 0.5,
  /** How far it sags for every metre of it; and the flags on it: how far from
   *  one to the next, how wide each is as a share of that, and how long. */
  sags: 0.045,
  flag: {every: 0.44, wide: 0.8, long: 0.4},
  /** Little lights between them, metres across. */
  light: 0.05,
  /** The ones with words on: the nearest to each of these that are at least so
   *  wide. How big the cloth is, and how much of the street it can take up. */
  banner: {
    near: [
      [-121, -57],
      [-60, 20],
      [-200, 0],
      [-20, -60],
    ] as ReadonlyArray<readonly [number, number]>,
    least: 6,
    wide: 6,
    high: 0.85,
    share: 0.8,
  },
};

export interface Celebration {
  id: string;
  says: string;
  day: readonly [number, number] | "easter";
  flags: ReadonlyArray<number>;
  cloth: string;
  ink: string;
  lights?: ReadonlyArray<number>;
}
