/**
 * Every tunable number in the game.
 *
 * One unit is roughly a cat's length: the cat is about 1.3 long and 1 tall.
 * Places in the house are given as `x` (across, 0 is the middle) and `d`
 * (how far through the house you are, from the bed at 0 to the feeder). The
 * house runs away from the camera, so in the scene z is always -d.
 */

export const SIM = {
  step: 1 / 60,
  /** A stall longer than this is dropped, not caught up on. */
  maxFrame: 0.1,
} as const;

export const CAT = {
  /** How much bigger it is drawn than it was sculpted. */
  size: 1.22,
  /** Half the width of the square it collides with. Smaller than it looks, so
   *  a paw on the edge of a stool counts as being on the stool. */
  half: 0.34,
  height: 0.95,
  speed: 6,
  /** Units a second, every second. High, so it stops when you let go. */
  accel: 42,
  /** The same for stopping, or turning back: 0.24 units from a flat run, where
   *  42 took 0.43, which is most of the way across a stool. */
  brake: 75,
  /** In the air: enough to correct a jump, not enough to turn it round. */
  airAccel: 32,
  /** Clipping no more than this much of a corner, it goes round it instead of
   *  stopping dead, sideways at this many units a second. */
  corner: 0.3,
  round: 3.2,
  turnRate: 14,
  /** Up a curtain; and back down it, when nobody is pushing. */
  climb: 3,
  slip: 0.7,
  /** Down the back of the climbing wall, tail first; and how far from it a cat
   *  that has walked off the top can still get its claws in. */
  climbDown: 3.4,
  clutch: 0.6,
  /** Seconds to get its breath at the top, still pushing forward or not: a
   *  beam is narrow, and it was all too easy to run straight off it. */
  breath: 0.45,
  /** Tops out at jump² / 2·gravity = 1.96 units, and is in the air 0.78s — so
   *  a running jump covers about 4.7 on the flat. Every height and gap in
   *  house.ts is set against those two numbers. */
  jump: 10,
  gravity: 25.5,
  /** Seconds after walking off an edge that a jump still works, and seconds a
   *  press made too early is remembered. Both are for small thumbs. */
  coyote: 0.2,
  remember: 0.24,
  /** Climbs anything this low without a jump. Works in the air too, so
   *  arriving a paw short of a ledge pulls the cat up onto it. */
  stepUp: 0.35,
} as const;

/** Reading the stick; see core/thumb.ts. */
export const THUMB = {
  /** Up to this share of the way out is walking, and the most that comes to.
   *  Less than NOISE.tiptoe, so all of that half of the stick is silent. */
  walk: 0.55,
  walks: 0.45,
  /** And from here it is flat out. */
  run: 0.85,
  /** Radians either side of dead straight that count as dead straight. */
  straight: 0.2,
  /** Pixels round the outside of the jump button that press it too. */
  reach: 26,
} as const;

/** The bed and the sofa. Bouncy to land on, and only just worth more than the
 *  floor to jump off: 12% higher, so nothing can be skipped by it. */
export const SPRINGS = {
  /** The share of a fall that comes back, and the most that ever does. */
  back: 0.36,
  most: 3.8,
  /** Falls slower than this just settle. */
  least: 2.4,
  boost: 1.06,
  /** Seconds into a bounce that a jump still counts as off the bed. */
  grace: 0.24,
} as const;

export const BUMP = {
  /** How hard a vacuum, a ball of wool or the train shoves you. */
  push: 9,
  lift: 4.5,
  /** Seconds the stick does nothing, and seconds before it can happen again —
   *  the second is longer so you always get a chance to walk away. */
  dazed: 0.32,
  rest: 1,
  /** Standing on something that hurts: up and off it again. */
  yelp: 7,
  hop: 7,
  /** How quickly the shove dies away. */
  fade: 5,
} as const;

/** The sprinklers. All of it goes by one beat, which is what makes a pattern
 *  that can be learnt. */
export const SPRINKLER = {
  /** Seconds from the cat coming in to the smoke setting them off. */
  smoke: 1.8,
  /** Seconds each part of the pattern lasts. A row is a third of a second to
   *  run through, so this is plenty for someone who has been watching. */
  beat: 1.6,
  /** Seconds of dripping before the water comes. */
  warn: 0.6,
  /** Seconds for the water to come on or go off. */
  tap: 0.18,
  /** How far it reaches across and along. Across is more than half the space
   *  between lanes, so there is no squeezing between two of them. */
  wide: 2.05,
  deep: 1.4,
  /** A wet cat jumps out at whichever side is nearer: how far clear of it,
   *  and how fast it has to go for each unit of the way. */
  clear: 0.4,
  leap: 6.5,
} as const;

export const SPLASH = {
  /** Seconds between going in the water and being back on dry floor: long
   *  enough to be seen going all the way down, and no longer. */
  wait: 2.1,
  /** The fastest it goes in, how hard the water slows that, and the gentle
   *  rate it settles to. Together they reach the bottom just before `wait`. */
  plunge: 5.5,
  drag: 5,
  sink: 0.8,
  /** How far the cat keeps from the sides on its way down. */
  margin: 0.95,
  /** Where the camera goes meanwhile: higher and closer, to look down in. */
  up: 5.6,
  back: 3.4,
  /** Seconds between bubbles. */
  bubbles: 0.13,
  /** Height the cat drops from when it comes back. */
  drop: 1.6,
} as const;

export const CAMERA = {
  fov: 50,
  /** Held upright, the picture is narrow: widen until this much horizontal
   *  view is left, so the next stool is never off the side. */
  minHorizontalFov: 46,
  near: 0.1,
  far: 90,
  /** How far off it is, and how high up it goes to look down: radians above
   *  level. Dragging changes the second between these two. */
  away: 7.74,
  pitch: 0.62,
  lowest: 0.16,
  highest: 1.3,
  /** Radians for each pixel of a drag. */
  drag: 0.0065,
  /** Kept this far in from the walls when it is walked round the cat. */
  offWall: 0.5,
  /** And this far above any furniture it would otherwise be inside. */
  over: 0.5,
  /** Anything taller than this goes all the way up. The fifth floor is at 24,
   *  and the bookcase up there is 6.5. */
  ceiling: 38,
  /** How far in front of the cat it looks. */
  ahead: 3,
  /** Follows sideways less than fully, and never through a side wall. */
  sideways: 0.75,
  sideLimit: 4.2,
  follow: 6,
  /** Slower up and down, or every jump would bounce the whole house. */
  followY: 3.2,
  /** Unless it is further behind than any jump would leave it, on the way
   *  down: then this much quicker for every unit more. */
  jumps: 1.5,
  falls: 9,
  /** Clear this much around the cat when furniture is in the way. */
  clearRadius: 1.5,
  /** And leave solid what is this far below the middle of it, which is .6 up:
   *  the table it is standing on cannot be hiding it. */
  underfoot: 0.55,
} as const;

/** The light in the house, for both ways of drawing it. */
export const LIGHT = {
  fog: 0xf3dfc2,
  above: 0xfff6e8,
  ground: 0xc49c74,
  sky: 1.05,
  sunColour: 0xffe6bf,
  sun: 2.25,
  /** From the middle of what is lit. Steep, so a jumping cat's shadow stays
   *  nearly underneath it. */
  sunFrom: [7, 28, 6],
  exposure: 1.05,
} as const;

/** What `render/plain.ts` puts in place of light from the room itself. */
export const PLAIN = {bounce: 0.74, sheen: 0.022} as const;

/** What to give up when a tablet cannot keep pace, and never smoothness. */
export const PACE = {
  /** Frames a second below which it is struggling; and struggling so badly
   *  that there is no point in going down one step at a time. */
  slow: 46,
  crawling: 34,
  /** Seconds it is watched for before anything is done about it, and before
   *  something being tried is given up again. */
  patience: 1.2,
  glance: 0.7,
  /** A gap this long is a hiccup and not a frame. */
  stall: 0.4,
  /** Above this for so many seconds in the game and it is given a step back. */
  easy: 56,
  comfortable: 20,
  /** An iPad saving its battery is held to 30, whatever it draws: between
   *  these. And drawing more must keep this share of the pace to be kept. */
  capped: [28, 32],
  asGood: 0.92,
  /** Which of the steps to start at, before anything is known. */
  first: 4,
  /** And which to try if the best was too much, but not hopeless. */
  second: 2,
  hopeless: 18,
  /** The steps, best first. `sharp` is pixels to a point: a modern iPad has
   *  more than 2, for a difference nobody can see. `fur` is how many of the
   *  coat's layers are drawn, as a share of them all. `plain` is the other way
   *  of drawing altogether, for old tablets: see `render/plain.ts`. */
  levels: [
    {sharp: 2, fur: 1, shadowMap: 2048, plain: false},
    {sharp: 1.6, fur: 0.75, shadowMap: 2048, plain: false},
    {sharp: 1.3, fur: 0.5, shadowMap: 1024, plain: false},
    {sharp: 1.25, fur: 0.22, shadowMap: 0, plain: true},
    {sharp: 1, fur: 0.15, shadowMap: 0, plain: true},
    {sharp: 0.75, fur: 0.08, shadowMap: 0, plain: true},
  ],
} as const;

/** The dog, in units and seconds. */
export const DOG = {
  /** How much bigger it is drawn than it was sculpted. */
  size: 2.05,
  trot: 3.6,
  /** Faster than the cat can run. There is no getting away on the floor. */
  run: 8.6,
  accel: 26,
  turn: 5.5,
  sitAfter: 0.9,
  /** How high above the floor is still not out of reach. */
  reachUp: 1.5,
  catch: 2.3,
  /** From the middle of the dog to the middle of the cat it is licking. */
  beside: 1.6,
  /** Seconds of being licked. */
  lickFor: 1.9,
  /** Coming down to the attic floor at this many units a second, which is from
   *  3.3 up and not just a jump, it lands flat on its tummy; `low` is as high
   *  off the floor as that goes for, so as not to be on a cat tree. Seconds
   *  it lies there, and of those, how many before it can do anything about
   *  it. */
  thump: 13,
  low: 1.1,
  flat: 1.3,
  winded: 0.7,
  /** Keeps its nose out of the walls, the gates and the scratching post. */
  side: 5.2,
  fromGate: 1.6,
  around: 1.5,
  /** Seconds between lots of barking, and how far off it hears a cat. */
  barkEvery: 2.6,
  hears: 11,
} as const;

/** What comes after the licking. */
export const WIDDLE = {
  /** Seconds to turn round and get a leg up, and how long it goes on. */
  ready: 0.6,
  lasts: 1.7,
  /** Seconds of looking pleased with itself afterwards. */
  after: 0.7,
  /** Seconds a drop is in the air, how many there are, how far above a
   *  straight line they go, and how high up the cat they land. */
  flight: 0.36,
  drops: 44,
  arc: 0.24,
  back: 0.62,
  /** How far in front of the cat the dog stands, to have its back end level
   *  with the cat's middle; and how big a puddle it leaves. */
  ahead: 0.45,
  puddle: 0.95,
} as const;

/** The cake on the kitchen worktop. */
export const CAKE = {
  slices: 6,
  tall: 0.6,
  /** From the middle of it to the middle of a cat that can smell it. */
  reach: 1.15,
  /** Seconds a slice. */
  bite: 0.42,
} as const;

/** The bucket of popcorn in the TV room. */
export const POPCORN = {
  tall: 1.3,
  mouth: 0.75,
  foot: 0.55,
  /** How high the popcorn comes after each mouthful out of the bucket. */
  levels: [1.42, 1.1, 0.75, 0.4],
  /** Close enough to eat from the floor beside it, or from on top. */
  reach: 1.4,
  bite: 0.42,
} as const;

/** Mice. The cat does 6: a fresh mouse gets away and a tired one does not. */
export const MOUSE = {
  size: 1.5,
  fast: 7.6,
  tired: 3.6,
  /** Seconds of running until it is worn out, and to get its breath back. */
  lasts: 3.4,
  rest: 5,
  /** Just scurrying about. */
  potter: 2.2,
  hears: 5.6,
  half: 0.3,
  catch: 0.85,
} as const;

/** Every cat has nine. */
export const LIVES = 9;

/** Where the camera stands to show you the cat you are choosing: out in front
 *  of it, a little to one side, looking at this height. */
export const CHOOSING = {side: 0.95, up: 1.5, off: 4.1, at: 0.3} as const;

export const SHADOW = {
  /** Covers what the camera can see; the box travels with the cat. */
  extent: 17,
  bias: -0.0006,
  normalBias: 0.03,
} as const;

export const HOUSE = {
  /** Half the width of every room. */
  half: 7,
  /** Tall enough that the camera cannot see over the end of a room even from
   *  the top of the playroom blocks. */
  wallHeight: 12,
  wallThick: 0.4,
  doorWidth: 3,
  doorHeight: 3.6,
  /** Seconds for a wall you have walked through to clear out of the shot. */
  wallFade: 0.22,
  fog: LIGHT.fog,
  fogNear: 26,
  fogFar: 60,
} as const;

export const TREAT = {
  reach: 0.95,
  spin: 1.8,
  bob: 0.1,
} as const;

export const FEEDER = {
  /** How near counts as having got there. */
  reach: 2.4,
  /** Seconds it shakes for before it goes off; and that the cat stares at the
   *  mess before it starts on it. */
  rumble: 1.3,
  stare: 1.1,
  /** Pieces of kibble, and how fast they fall. */
  bits: 190,
  gravity: 15,
  /** Seconds of eating before the finish card comes up. */
  meal: 3.4,
} as const;

/** Volumes, 0 to 1. */
export const SOUND = {
  boing: 0.16,
  jump: 0.05,
  land: 0.07,
  treat: 0.12,
  bump: 0.2,
  splash: 0.3,
  meow: 0.4,
  angry: 0.4,
  win: 0.15,
  crunch: 0.12,
  bark: 0.55,
  squeak: 0.08,
  claws: 0.05,
  lick: 0.09,
  boom: 0.55,
  spray: 0.06,
  alarm: 0.05,
  piano: 0.16,
  snore: 0.16,
  creak: 0.12,
  web: 0.1,
  mumble: 0.12,
  giggle: 0.13,
  chime: 0.2,
  pop: 0.16,
} as const;

/** The quiet room. Noise goes from 0 to 1, and at 1 somebody wakes up. */
export const NOISE = {
  /** As fast as a cat can go without a sound: a bit under half the stick. */
  tiptoe: 2.9,
  /** A second of flat-out running on bare boards. It dies away again at
   *  `fades`, so short dashes with a wait between them work as well. */
  running: 0.62,
  fades: 0.34,
  /** Coming down from a jump, treading on a loose board, and each second of
   *  walking about on one. */
  landing: 0.28,
  creak: 0.36,
  creaking: 0.3,
  squeak: 0.5,
  /** Every second of standing on the human. */
  onTop: 1.1,
  /** The share of it heard from a rug or the bed. */
  soft: 0.12,
  /** From here it stirs. */
  stirs: 0.55,
  /** Seconds a breath takes, in and out; and of being stared at. */
  breath: 4.2,
  stare: 2.3,
  /** Where the camera goes for that: behind the cat as the human sees it. */
  away: 6.2,
  up: 3,
  /** How dark the room is. */
  night: 0.34,
} as const;

/** Seeing a cat that is behind the bed, without whoever is in it going away. */
export const OVER_BED = {
  /** Radians up from level, which is steep enough to clear a nightcap from
   *  right behind the headboard; and how far in front of the cat to look. */
  pitch: 1.32,
  ahead: 0.5,
  /** Units past the headboard that it is needed in full until, and that it is
   *  not needed at all from; and how far out to the side of the bed. */
  near: 1.6,
  far: 4.4,
  side: 1.6,
} as const;

/** The running machines. They run towards the way in, so a cat has to run just
 *  to stay where it is. */
export const TREADMILL = {
  /** Units a second. Slow, a cat at 6 gets along the 7 of it in about 2
   *  seconds. Fast, it goes backwards, unless it jumps. */
  slow: 2.6,
  fast: 7.4,
  picksUp: 9,
  /** Seconds of each, and of yellow before the fast. The three of them take
   *  turns, a third of all this apart, so there is always one that is slow. */
  slowly: 3.8,
  quickly: 2,
  warning: 0.8,
} as const;

/** The wet places on the floor of the gym. */
export const SWEAT = {
  /** Up to this fast is safe: a bit over half the stick, like NOISE.tiptoe. */
  careful: 3.1,
  /** How much of what can be seen of it is slippery. */
  edge: 0.85,
  /** Seconds flat out, and seconds after that before it can happen again, which
   *  is long enough to get off it. */
  down: 1.2,
  spared: 0.9,
  /** How fast it goes on sliding. */
  skids: 6.5,
} as const;

/** What the prickly towels do to a cat's feet. */
export const PRICKLES = {
  /** Hops a second, from one pair of feet to the other. */
  hops: 5,
  /** How high the feet that are up go, and how far the rest of it bounces, in
   *  the cat's own units: its legs are half of one. */
  lift: 0.21,
  bounce: 0.05,
  /** Red this quickly, and better this slowly: rates, a second. */
  redden: 7,
  soothe: 0.7,
  colour: 0xd40010,
} as const;

/** The big balls for stretching on, which come bouncing down the gym at
 *  whoever is in it. */
export const BALLS = {
  radius: 1,
  /** How fast they come, in units a second; about how far apart they come
   *  down, for each is made to land on the cat; and how high they go. */
  speed: 4.2,
  hop: 3.6,
  high: 2.4,
  /** Seconds sat on top of the machine first, being blown up. It goes for
   *  where the cat is at the end of that. */
  swells: 0.8,
  /** Seconds from one out of a machine to the next out of the same place. */
  every: 4.5,
  /** As far to the side as they are sent: hugging the wall is no way past. */
  widest: 5.6,
  /** A cat nearer than this has a ball sent past it, not across the room. */
  close: 5,
  /** As far off as one can be heard landing. */
  heard: 13,
} as const;

/** The tea room, and the mugs standing about in it. */
export const CAFE = {
  /** The mugs are the colour of the fog, and so is the floor. What is in them
   *  is not, and is what to look out for. */
  mug: 0xe6cfae,
  /** How solid they look. The fog only gets thicker with distance, and one
   *  right beside the cat would be as plain as day; but much less than this
   *  and there is no telling what it was that burnt you. */
  ghost: 0.5,
  tea: 0xa85f24,
  coffee: 0x5e3418,
  /** How near its middle has to come for a cat to have knocked one: half a cat
   *  and a bit for the nose. */
  reach: 0.46,
  /** How fast it has to be going at it. Standing next to one is no crime. */
  knock: 0.5,
  /** Seconds a paw steams for, and between puffs of it. */
  steams: 4,
  puffs: 0.06,
  /** Each puff: how many there can be at once, seconds it lasts, how fast it
   *  goes up, how big it gets off a paw and out of a mug, and how solid. */
  most: 110,
  lasts: 1.3,
  rises: 0.85,
  offPaw: 0.95,
  offMug: 0.6,
  solid: 0.75,
  /** How far ahead the mugs can be seen to steam, and seconds between one
   *  breath of it and the next. It is the best clue there is. */
  whiffs: 7,
  whiff: 0.24,
  /** Clouds drifting about, and how solid each is. */
  clouds: 30,
  cloud: 0.75,
  /** Where the fog starts and where it hides everything. The camera is 7.7
   *  from the cat, so the cat itself is a bit lost in it, and there is nothing
   *  at all to see two steps in front. */
  fogNear: 6.6,
  fogFar: 9.2,
} as const;

/** Spilt in the nursery. How slippery it is, is in SWEAT. */
export const MILK = {
  /** Seconds a paw that has been in it goes on leaving prints, how far apart
   *  they are, how big, and seconds each takes to dry up. */
  wet: 3.5,
  pace: 0.42,
  print: 0.42,
  dries: 9,
  /** The most prints at once: 3.5 seconds of them flat out is 50. */
  most: 60,
  /** How near the middle of the saucer is near enough to drink from it. */
  laps: 0.95,
} as const;

/** Who lives in the nursery. */
export const BABY = {
  /** Where it sits to begin with, from the near end of its mat. */
  from: {x: 1.5, along: 5.4},
  /** Less than half as fast as a cat, but it never gives up; and how quickly
   *  it can turn round, which is not very. */
  speed: 2.7,
  turns: 2.6,
  /** How far outside its mat it sees a cat coming, and seconds before it does
   *  anything about it. */
  notices: 1.5,
  thinks: 0.5,
  /** How near is near enough to grab, and how high it can reach. */
  reach: 1.25,
  tall: 1.1,
  /** Seconds a cuddle lasts, and that it claps for afterwards. */
  hugs: 3,
  /** And that it sleeps for, once it has been played a tune. */
  naps: 14,
  happy: 4,
  /** How far in front of it the cat is held; and seconds, height and distance
   *  of the jump out of its arms. */
  lap: 0.72,
  escape: 0.45,
  arc: 1,
  leap: 2.6,
  /** Radians of arms and legs to a unit of floor. */
  stride: 4.2,
} as const;

/** Coloured bars on the nursery floor, to be walked on. */
export const XYLOPHONE = {
  /** Seconds a bar goes on shining. */
  rings: 0.7,
} as const;

/** What the whale blows. */
export const BUBBLES = {
  many: 9,
  /** How fast they wander, which is hardly at all. */
  drift: 0.6,
  /** How near its middle the middle of a cat has to come: anything that looks
   *  as if it touched it did. */
  reach: 0.95,
} as const;

/** The box with a mouse in it. */
export const JACK = {
  /** Seconds the cat has to stand on it, and turns of the handle in those. */
  waits: 1.2,
  cranks: 5,
  /** Seconds before it is all back in the box and can go off again. */
  out: 2.2,
  /** How far out the mouse comes. */
  tall: 1.5,
  /** How fast it sends a cat up: 15.6 is 4.7 up, from a lid that is 0.95, and
   *  the moon is 3.5 off the floor. */
  up: 15.6,
} as const;

/** The things that hang from the mobile, going from side to side. */
export const DANGLES = {
  /** How far each way, and seconds there and back: never faster than 1.6. */
  swing: 1.4,
  seconds: 5.6,
} as const;

/** The books that fly about over the ink. A cat can ride on one. */
export const BOOKS = {
  /** How far each way, and seconds there and back: never faster than 1.7. */
  swing: 1.8,
  seconds: 6.8,
  /** How fast the covers go, and how far up and down, in radians. */
  flaps: 7,
  flap: 0.42,
} as const;

/** The golden book, and what it opens. */
export const SECRETS = {
  /** How high over the pile it floats, and how near is near enough. */
  floats: 0.75,
  reach: 1.35,
  /** Seconds the bookcase takes to swing, and how far round it goes. */
  swings: 1.6,
  wide: 1.75,
} as const;

/** Inky paws. */
export const PRINTS = {
  many: 60,
  /** Seconds they go on for, and how far from one to the next. */
  lasts: 8,
  stride: 0.42,
  /** How far back from the ink it is put down again. */
  back: 1,
} as const;

/** The logs that come rolling down the log room. */
export const LOGS = {
  radius: 0.42,
  /** Half as long as one is: it leaves a way round, on one side or the
   *  other. */
  wide: 3.1,
  off: 3.4,
  speed: 3.4,
  /** Seconds in the air, coming off the pile. */
  drops: 0.55,
} as const;

/** What the fire in the log room spits. */
export const EMBER = {
  radius: 0.34,
  /** Seconds to the start of it, the last of which are spent roaring; in the
   *  air; and altogether. */
  warns: 2.6,
  flies: 0.9,
  every: 3.9,
  /** Low enough at both ends to catch a cat in the middle of its jump. */
  high: 1.1,
} as const;

/** The arm of the metronome. */
export const TICK = {
  /** It stops 6 short of the door, and gets most of the way to the walls. */
  long: 6.2,
  wide: 1.3,
  /** Seconds there and back. The end of it goes at 7.2, and a cat at 6. */
  seconds: 7,
  /** How high up it is, and how high a cat's paws have to be: a jump is over
   *  that for more than half a second. */
  low: 0.3,
  over: 0.55,
  near: 0.48,
} as const;

/** The drums. */
export const DRUM = {
  /** How fast one sends a cat up: 15.6 is 4.7, from 0.9 up, and what is behind
   *  them is 4.4 tall. */
  up: 15.6,
} as const;

/** Copying the tune. */
export const TUNE = {
  /** How many notes of it, each time. */
  rounds: [2, 3, 4],
  /** Seconds before it starts, from one note to the next, before the next
   *  time, and of nothing happening before it is played again. */
  settles: 1,
  beat: 0.75,
  rests: 1.7,
  patience: 9,
  /** Seconds a key stays lit for, how near to white it goes, and the light
   *  that comes up out of it: how strong, and how high. */
  glows: 0.65,
  bright: 0.6,
  beam: 0.75,
  high: 2,
  /** Seconds for the curtain to open. */
  opens: 1.4,
} as const;

/** The barbell that nobody put away. */
export const BARBELL = {
  /** Rolls this far each way, in this many seconds there and back. */
  swing: 2,
  seconds: 7.4,
  radius: 0.5,
} as const;

/** Tripwires, and what comes down on whoever trips. */
export const TRIP = {
  /** Height of the string: every jump clears it, and no walk does. */
  high: 0.26,
  near: 0.24,
  /** How high up the thing hangs, and the seconds it takes to arrive. It
   *  follows the cat down, so there is no outrunning it. */
  hangs: 4.4,
  fall: 0.5,
  /** Seconds the cat sees stars. */
  dazed: 0.7,
  /** How it bounces off, and seconds until it has gone. */
  bounce: 4.5,
  aside: 2.6,
  gone: 1.3,
} as const;

/** Spiders' webs. No harm in them, but they do hold on to a cat. */
export const WEB = {
  /** Seconds it is stuck for. Then that web is broken, until the next go. */
  stuck: 5,
  /** Seconds before it has got the last of it out of its eyes. */
  blind: 4,
  /** How fast the spider makes for the wall once its web has gone. */
  flees: 4.5,
  tall: 2.75,
  /** How near its middle has to come, along the house; and how far past the
   *  end of one across it can brush without sticking. */
  near: 0.3,
  brush: 0.12,
  /** How far it wriggles from side to side, and how fast. */
  wriggle: 0.3,
  pace: 13,
} as const;

/** The dog, when it is loose in the laundry room. How it runs is in DOG. */
export const LOOSE = {
  /** Seconds it digs in the heap, minding nobody; seconds of barking before
   *  it comes, which is a warning; and seconds of nosing about at each place
   *  it looks. */
  digs: 8,
  /** The first time it hears a cat come in, it is not nearly so busy: long
   *  enough to see it there, and not to run right through. */
  soon: 1.2,
  warns: 2.6,
  sniffs: 0.8,
  /** Places it looks, once there is no cat to be seen. */
  places: 2,
  trot: 6.4,
  /** How close it comes to the middle of a basket, and to the walls. */
  around: 1.45,
  side: 4.9,
  wall: 1.9,
  /** How far down into the washing a cat goes. */
  nestle: 0.9,
} as const;

/** The washing that a hidden cat has over it, with only its eyes looking out. */
export const PEEK = {
  /** How high its middle is: so that the gap clears the rim of the basket,
   *  which is at 0.92; and how far it is tipped up, to face the camera. */
  high: 0.98,
  tilt: 0.5,
  /** How much in front of it is basket, and is not to be seen through. */
  clear: 1.7,
  /** Seconds it takes to pull it over. */
  takes: 0.16,
  /** Bigger than its own eyes, which from up there are two dots; and how far
   *  each is from the middle. */
  eye: 0.105,
  apart: 0.145,
  /** Seconds from one blink to the next, and how far it looks sideways. */
  blinks: 3.1,
  glance: 0.5,
} as const;

/** The stacks of luggage in the storage room. */
export const WOBBLE = {
  /** How far the top goes to each side: left alone, and with a cat on it. A
   *  stack is 1.3 from its middle to its edge, so it looks a good deal worse
   *  than it is. */
  alone: 0.14,
  ridden: 0.28,
  /** Seconds there and back, and that it takes to notice the cat. */
  seconds: 2.3,
  notices: 0.7,
  /** How much more the top sways than the middle, and how far each leans. */
  bend: 1.3,
  lean: 0.2,
} as const;

/** The cups and jugs of water in the lava room, and the lamp. */
export const SPILL = {
  /** How near the middle of each is near enough to get a paw to it. It takes
   *  more of a nudge to have the lamp over. */
  near: {cup: 1.05, jug: 1.15, lamp: 0.72},
  /** How high it is, for a cat that jumps over. */
  tall: {cup: 0.55, jug: 1.05, lamp: 1.35},
  /** Rows of rock the water in each will make. All of it together has to come
   *  to ROCKS.count: see house.ts. */
  rows: {cup: 1, jug: 2, lamp: 0},
  /** Seconds the paw takes to get to it; that it is in the air for, and that
   *  is added for every unit it has to go. */
  swipe: 0.09,
  takes: 0.55,
  further: 0.035,
  /** How high it is thrown, how far over it turns, and seconds it takes to go
   *  under. */
  arc: 1.5,
  over: 8,
  gone: 0.5,
  /** Seconds before the rock can be stood on, and before it stops glowing. */
  sets: 0.4,
  cools: 1.6,
  /** How fast a row goes down with a cat on it, and comes up again without.
   *  With the lava low that is near enough four seconds of standing still, and
   *  with it high a little over two; running, a cat is off it in a seventh of
   *  one. */
  sinks: 0.2,
  floats: 0.5,
  /** How much of that the rows either side go down with it. The step up to
   *  them is never more than 0.35 then, which a cat can walk up: without, a
   *  cat that stopped for a moment was down a hole. */
  drags: 0.58,
  /** How much of the width of the rock is left once the lava is all the way
   *  up. That is from 3.36 units across to 1.85, for a cat that is 0.68. */
  slim: 0.55,
  /** How fast the lava comes up, once the lamp has gone in. */
  rises: 0.22,
} as const;

/** The blobs of lava that leap over the way across. */
export const SPIT = {
  radius: 0.42,
  /** Seconds it bubbles first, for a warning; that it is in the air; and from
   *  the start of one turn to the next. */
  bubbles: 1,
  leaps: 1,
  every: 3.6,
  /** How far to each side it comes up, clear of the rock's 1.68; and how
   *  high it goes over the floor. In the middle that is level with a cat's
   *  ears, so it is no good ducking, but a good jump clears it. */
  wide: 2.9,
  high: 1.3,
  /** How hard it knocks a cat back towards the table. */
  push: 2.5,
} as const;

/** Lava is very hot, and a cat is out of it again before it has gone in. */
export const SCORCH = {
  /** Seconds it is in the air, and how high it goes. */
  takes: 0.8,
  arc: 3.4,
  /** How far in from the edge of wherever it comes down. */
  inside: 0.7,
  /** Seconds between puffs of smoke from its tail, and that it goes on
   *  smoking for once it is down. */
  puffs: 0.05,
  after: 1.2,
  /** Seconds between one spark and the next coming up off the floor. */
  sparks: 0.16,
} as const;

/** The swinging sacks in the storage room. */
export const SACK = {
  /** Height of the beam, and how far below it the middle of the sack hangs:
   *  at the bottom of its swing that is just off the floor. */
  beam: 9.9,
  rope: 8.85,
  /** To either side. With the radius it all but touches what is there. */
  swing: 4.7,
  radius: 0.8,
} as const;

/** The secret ways through the house. */
export const PASSAGE = {
  /** Seconds of shoving at it before it gives: long enough that brushing past
   *  does nothing, and inside the half second that a jump from the floor is
   *  high enough for. */
  push: 0.18,
  /** How far over its head a cat can hook its paws. */
  reach: 1.1,
  /** How far behind the wall it goes. */
  deep: 1,
  /** Seconds going in, being in the dark, and coming out. */
  enter: 0.38,
  dark: 0.75,
  leave: 0.5,
  arc: 0.5,
  /** Seconds a stick that is still held is taken no notice of afterwards. It
   *  was pushed for the last room, and there is a hob in this one. */
  settle: 1,
} as const;

/** The cat at the piano. */
export const PIANO = {
  /** Seconds on the stool before it starts, just enough not to catch a cat
   *  running over it; and then before the first note, for getting its paws up. */
  wait: 0.1,
  breath: 0.35,
  /** Seconds left alone up on the piano itself before it hops down to the
   *  stool to play, how long the hop takes, and how high it goes. */
  perch: 0.3,
  hop: 0.42,
  arc: 0.5,
  /** Seconds to a sixteenth note: 91 beats a minute. "It is never right to
   *  play ragtime fast", it says on the music. */
  sixteenth: 0.165,
  /** Seconds of notes handed to the speaker early. More than the slowest
   *  frame, or there would be holes in the tune. */
  ahead: 0.3,
  /** How far a paw comes up between notes, how long it takes to get to the
   *  next one, and the longest a key is seen to stay down. */
  lift: 0.2,
  travel: 0.26,
  press: 0.2,
  /** The width of a key, and how near and far from the middle a paw goes. */
  key: 0.168,
  near: 0.1,
  far: 0.52,
  /** Seconds a musical note floats for. */
  float: 1.5,
  /** Where it is watched from: radians round to the left of behind it, up
   *  from level, and how far off. */
  view: {yaw: -1.1, pitch: 0.52, away: 3.1},
} as const;

/**
 * The maze, which is the arcade one with a cat in it.
 *
 * The rules and the order they come out in are the first level of the 1980
 * machine. The numbers started there too, scaled to a maze with about two
 * thirds as many things to eat, and have been made a good deal easier twice
 * since: it is one room of many, and running out of lives in it loses them all.
 */
export const MAZE = {
  /** The cat, in lanes this narrow; and the share of that it does with its
   *  mouth full, and with its nose full of catnip. */
  cat: 4.7,
  munching: 0.89,
  brave: 1.13,
  /** The rest, as shares of the cat's speed: out and about, in the tunnel,
   *  frightened, and as a pair of eyes. In the arcade the first was .94, for
   *  people with a stick that clicked and nothing to lose but a coin. */
  chase: 0.56,
  tunnel: 0.5,
  scared: 0.42,
  eyes: 2.4,
  /** The vacuum gets quicker when this many biscuits are left, twice. In the
   *  arcade it stopped going home to its corner as well, which was too much. */
  hurry: [
    {left: 24, speed: 0.6},
    {left: 10, speed: 0.64},
  ],
  /** Seconds of going home to their corners, then of coming after the cat, by
   *  turns. The arcade had 7 and 20, and stopped going home after four. */
  turns: [10, 10],
  /** Seconds the catnip lasts, and of flashing at the end of that. The arcade
   *  gave 6. */
  catnip: 11,
  warning: 2.6,
  /** Biscuits eaten before the vacuum is pointed out, which is out already. */
  meet: 5,
  /** Biscuits eaten before each of the three in the pen comes out; the same
   *  after a cat has been caught; and seconds of eating nothing before one
   *  comes out anyway. */
  out: [20, 50, 85],
  outAgain: [10, 25, 45],
  idle: 8,
  /** They all go at this share of their speed after each time the cat is
   *  caught, down to the least. The arcade did not: it wanted another coin. */
  mercy: 0.87,
  least: 0.55,
  /** How far off two things have to be to touch. */
  touch: 0.54,
  /** Lanes in front of the cat that the puppy aims for; that the hose starts
   *  its sum from; and how near the cucumber dares to come. */
  ahead: 2,
  aside: 1,
  shy: 2.6,
  /** Biscuits eaten when there is something nice under the pen, and seconds
   *  before it is gone again. */
  bonus: [46, 108],
  bonusFor: 14,
  /** What it is all worth. Each one caught on the same catnip is worth twice
   *  the last. */
  points: {biscuit: 10, catnip: 50, chaser: 200, bonus: [100, 300]},
  /** Another life for every so many points. The arcade gave one, at 10,000. */
  extra: 300,
  /** How near the cat's middle a thing is eaten from. */
  reach: 0.62,
  /** Seconds everything stops for when one is caught. */
  stop: 0.5,
  /** Being caught: seconds in the air, how high, and until it can go again. */
  leap: 0.8,
  high: 2.6,
  after: 1.5,
  /** How far short of the door the cat is before any of it is drawn. */
  seenFrom: 10,
  /** The puppy's size, as a share of what it is upstairs. */
  pup: 0.6,
  /** How long the hose is, how wiggly, and how far it squirts. */
  hose: 2.7,
  wiggle: 4.6,
  squirt: 1.15,
  /** Not the blue of the hedges, or they would be lost against them. */
  blue: 0x8fbcff,
  glow: 0x2f55e0,
  /** The camera: straight up from the cat, nearly, to see over the hedges; and
   *  how near the ends of the room it still follows. */
  view: {up: 15, back: 6.8, sideways: 0.4, near: 3.4, far: 5.5},
} as const;
