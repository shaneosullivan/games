/**
 * Every tunable number in the game, grouped by what it is for. Distances are
 * in metres, which is what the world is built in: a frog about the length of
 * a hand, islands a few strides across, a lake you cross in thirty hops.
 */

/** The jump: how far, how high, how long you hold for it. */
export const JUMP = {
  /** The furthest an ordinary jump goes, at a full charge. Every island is
   *  placed so the next is well inside this from the middle of the last. */
  far: 10,
  /** The shortest, for a tap: a hop, not nothing. */
  near: 1.2,
  /** The angle it leaves the ground at. A little over 45, which is the
   *  furthest for the speed, so the arc is high enough to read from behind
   *  and to carry the frog through a hoop. */
  angle: (50 * Math.PI) / 180,
  gravity: 20,
  /** How long holding takes to reach a full jump, in seconds. Long enough
   *  to judge, short enough not to be a wait. */
  chargeFor: 1.3,
  /** How much further the jump off a toadstool goes, as a multiple: far
   *  enough to clear the next island and land on the one after. */
  boost: 2.1,
  /** How much shorter a jump out of the mud is, as a multiple. The island
   *  after a muddy one is always placed inside this. */
  mud: 0.7,
  /** How far out past an island's edge coming down still counts as landing
   *  on it, in metres: the frog is pulled in onto the edge. Half on and
   *  half off is on, to a child — and a frog that went into the water a
   *  finger's width from an island used to be stuck there, every stroke
   *  home refused for being too near it. */
  grace: 0.35,
  /** How far inside the edge a frog that came down just past it is put. */
  pulledIn: 0.15,
} as const;

/** Turning on the stick, in radians a second at a full push. */
export const TURN = {
  speed: 1.7,
  /** How quickly the frog turns to face the next island by itself after it
   *  lands, as a rate: the stick is for fine aim, not for finding the way. */
  faces: 5,
} as const;

/** The lake and the islands across it. */
export const LAKE = {
  /** How many jumps it is across, bank to bank, not counting the last onto
   *  the far bank: where the way divides there are more islands than this,
   *  but each way is as many jumps as the other. */
  islands: 30,
  seed: 7,
  /** The tops of the islands, above the water. */
  top: 0.45,
  /** How big an ordinary island is, as a radius, and the two banks. */
  small: 2.1,
  big: 3.2,
  bank: 9,
  /** The least open water between two islands, edge to edge: a gap you
   *  can step across is not a gap. How far apart they are otherwise is
   *  worked out from the jump — see `layLake`. */
  apart: 1.2,
  /** How much the way across bends from one island to the next, and how
   *  far it may wander from straight across in all. */
  bends: 0.42,
  wanders: 0.75,
  /** How often an island is muddy, and every how many a toadstool grows. */
  muddy: 0.16,
  /**
   * Where the way across divides in two, as the island it divides at — a
   * little over a quarter of the way — and how many islands each of the two
   * ways is, before they meet again on one island.
   *
   * One way is all mossy islands and the other all wobbly ones, but for a
   * toadstool. After they meet, a few of each turn up anywhere: how often.
   * Before
   * the ways part there are none, so the start is only what a child has
   * already learned.
   *
   * How the two ways go: out to either side by up to `spread` radians off
   * the way across, and back in — `bows` is how much of a half turn the
   * bend makes over the length of a way, under 1 so that they end still
   * apart, with the island they meet on between them. And the least open
   * water between an island on one way and one on the other, so they read
   * as two ways and not one wide one.
   */
  forkAt: 8,
  branch: 7,
  mossy: 0.12,
  wobbly: 0.12,
  spread: 0.55,
  bows: 0.85,
  waysApart: 4,
  toadstoolEvery: 8,
  /** How often the gap after an island has a hoop in it, or flies. */
  hoops: 0.35,
  flies: 0.3,
  /** How far back from an island's middle, as a share of its radius, the
   *  next island is laid out to be in reach of a full jump from. The frog
   *  stays where it lands, and from further back than this a full jump goes
   *  as much further: see `rangeFor` in the game. */
  settle: 0.55,
} as const;

/**
 * A mossy island is slippery: the frog lands and goes on sliding the way it
 * was jumping, and slows to a stop. How much of the jump's speed across it
 * keeps, and how quickly it slows, in metres a second each second — which
 * slides a full jump about a metre and a half and a little hop a few
 * fingers. Land near the far edge and it slides off into the water. The
 * furthest any slide goes, in metres: a boosted jump off a toadstool is so
 * fast that it slid off the far side of an island it landed in the middle
 * of. And how fast it spins as it goes, in radians for each metre it
 * slides, so a slide looks like one.
 */
export const MOSS = {
  keeps: 0.42,
  grip: 4,
  most: 1.5,
  spins: 0.5,
} as const;

/**
 * A wobbly island floats, and tips and bobs. Its tip is an angle in
 * radians, toward a direction, on a spring that brings it back level: how
 * stiff, and how quickly it settles — a few seconds, so waiting for it is
 * a thing you do. How hard landing kicks it: `kick` radians a second for
 * every metre out from its middle the frog lands, so landing near the edge
 * rocks it hardest, and `pushes` more the way the frog was jumping, so even
 * landing in the middle rocks it. The frog's own weight holds it tipped a
 * little toward wherever it sits. And the most it ever tips: past about
 * twelve degrees, a frog by its edge was under the water.
 *
 * Then it bobbing up and down the same way, and how far it sways by
 * itself with nobody on it: barely, so a wobbly island is hard to tell
 * from any other until the frog has landed on it.
 *
 * Jumping off it while it rocks throws the jump: the jump is tipped
 * `throws` times as far as the island is tipped, beyond where the frog's
 * weight holds it. Wait for it to settle and the jump goes straight.
 */
export const WOBBLE = {
  stiff: 22,
  settles: 0.6,
  kick: 0.75,
  pushes: 0.4,
  weight: 0.025,
  most: 0.2,
  bobStiff: 30,
  bobSettles: 1.6,
  bobKick: 0.7,
  sways: 0.006,
  throws: 2.5,
} as const;

/**
 * The shore round the lake: an uneven circle, with the two banks on it and
 * land rising away from it into wooded hills — so it is a lake you are in,
 * with edges you can see, and not a sea.
 *
 * How finely its edge is drawn round, how far in and out it wanders, as a
 * share of its size, and how much open water it leaves past every island.
 * Then the land: how far it goes back, how high the hills get at the back,
 * how many trees, and how far back from the water they grow.
 */
export const SHORE = {
  samples: 180,
  wanders: 0.11,
  room: 9,
  back: 420,
  hills: 46,
  trees: 900,
  treesFrom: 7,
  treesTo: 130,
} as const;

/**
 * What the water's reflection leaves out, to save drawing everything twice.
 *
 * The reflection is the scene drawn again upside down, and measured it was
 * the second dearest thing in the frame. The small things — grass, reeds,
 * stones, flies, the wake, the splashes, the markers, the crowd — go on this
 * layer, which the camera draws and the reflection does not: nobody looks
 * for a reed's reflection, and the islands, the shore, the frog and the
 * hoops still have theirs.
 */
export const UNREFLECTED = 1;

/**
 * How sharp the picture is drawn, as screen pixels to each pixel across:
 * at most `most` (a sharp screen's two), at least `least`. Frames taking
 * longer than `slow` seconds on average over a second bring it down by
 * `step`; quicker than `quick`, it goes back up.
 */
export const RESOLUTION = {
  most: 2,
  least: 1,
  step: 0.25,
  slow: 1 / 45,
  quick: 1 / 58,
} as const;

/**
 * The otter: `times` a game — four to nine — on islands picked at random
 * each game, and on any island the frog sits on for too long — a random
 * time in `waits` after it lands, never on a bank or a toadstool.
 *
 * Land on one of those islands — from island `from` on, never the far bank,
 * and at least `apart` islands from the other — and a moment later, a
 * random one in `pause`, an otter turns up `startsOut` out in open water
 * and swims at you, `swims` metres a second: the first warning, and the
 * time to jump. Still there when it is close, and it leaps out of the water
 * and back in, short of the island: the second. Still there after that, and
 * it leaps again, onto the island in front of the frog, and pounces and
 * eats it — and after `chews` seconds it is the start of the lake again.
 * Jump before the bite and it stalks you: it swims along beside you —
 * diving off the island first, if it was up on it — and comes for the
 * island you land on `follows` seconds after you land — diving under and
 * coming up on the other side of it, if there is no room to land in front
 * of the frog on this one, or another island is in the way — until you are
 * `escapeBy` islands on from where it first came for you, when it dives
 * and goes. One jump is not enough to get away; two are, or one off a
 * toadstool. Jump off its island before it has even turned up, and it
 * turns up a little further on instead.
 *
 * How big it is, and the times in its animations, measured from its bones:
 * the leap carries its head `leapCarries` of its own length on and is back
 * in the water at `leapEnds` seconds; the pounce lunges between `lungeFrom`
 * and `biteAt`; the dive takes `diveFor`.
 */
/**
 * How long the otter is, nose to tail. Big enough that the frog, at its own
 * size, is a mouthful for it — a frog the size of its head — so a frog it
 * catches does not have to shrink to fit in its mouth. Everything measured
 * from its animations below is in otter lengths, so it can be any size.
 */
const OTTER_LENGTH = 3.8;

export const OTTER = {
  times: [4, 9],
  from: 3,
  /** Close enough together for nine of them between `from` and `notLast`
   *  — twenty-odd islands — and never two side by side. */
  apart: 2,
  /** Long enough after landing to charge the next jump and go: the bite
   *  comes about two and a half seconds after this, and a full jump takes
   *  `JUMP.chargeFor` to charge. */
  follows: 2,
  escapeBy: 2,
  /** Stalking, it swims `alongside` metres off to one side of the frog
   *  and `stalksAhead` in front of it — level with the frog it is beside
   *  the camera and out of the picture — `stalks` metres a second — faster than it swims in, to keep up with
   *  a jump — turning `stalkTurns` radians a second, and passes islands
   *  `clears` metres off their edge. */
  alongside: 3.5,

  stalksAhead: 5.5,
  stalks: 6,
  stalkTurns: 4,
  clears: 1,
  /** And never in the last this many islands before the far bank. */
  notLast: 4,
  pause: [0.5, 1],
  /** Sitting on any island this long, a random time between the two picked
   *  every landing, brings an otter as well: no sitting about. */
  waits: [4, 10],
  /** As far out as its warning leap starts, and then about three seconds'
   *  swim further: the first warning, swimming at you, is time to see it
   *  and go. */
  startsOut: 24,
  swims: 3.2,
  length: OTTER_LENGTH,
  leapCarries: 2.3,
  leapEnds: 1.67,
  /** The warning leap lands this far short of the island, in the water:
   *  a little further out than it leaps onto the island from. */
  shortBy: 1.3 * OTTER_LENGTH,
  /** The leap onto the island, cut short at `boardLands` seconds as it
   *  comes down, and the pounce straight out of it.
   *
   *  The island is solid, so it swims in only until its head is `leapsFrom`
   *  out from the edge. The leap starts with its head a fifth of its length
   *  under the water and climbs slowly: from that far out, and lifted from the
   *  start to the height of the island by `boardReaches`, its head and then
   *  its hips are above the top by the time they are over it, and never go
   *  through the side.
   *
   *  On its own the leap carries its mouth `boardMouth` on from where its
   *  head was when it left, and its hips `boardHips` (measured). From
   *  `boardReaches`, when it is up above the island, it is carried further
   *  or held back so that it comes down in front of the frog, its mouth
   *  `standsOff` short of it, and not on top of it — but never so far back
   *  that its hips are not on the island. */
  leapsFrom: 1 * OTTER_LENGTH,
  boardMouth: 1.9 * OTTER_LENGTH,
  boardHips: 1.34 * OTTER_LENGTH,
  boardReaches: 0.8,
  boardLands: 1.3,
  standsOff: 0.7,
  /** And it bites from there: its mouth goes to this far short of the
   *  frog's middle, at the near side of the frog, and not over it. */
  bitesFrom: 0.3,
  /** How fast it turns to face the frog as it swims the last of the way
   *  in, in radians a second; and how nearly it must face it to leap. */
  aims: 1.5,
  leapsFacing: 0.25,
  lungeFrom: 0.7,
  biteAt: 1.25,
  chews: 3,
  /** A frog caught is held across its jaws by the middle, which is this
   *  high above its feet at full size — half the height of the model,
   *  measured — and tipped this far, in radians, so it hangs rather than
   *  sits. */
  holdsAt: 0.22,
  holdTips: 0.5,
  /** How far forward of the bone between its jaws the frog's middle goes,
   *  so it is at the front of its mouth and not inside its head. */
  holdsAhead: 0.065 * OTTER_LENGTH,
  diveFor: 2.6,
  /** How fast it turns round to go, in radians a second: half a turn in
   *  about a third of a second. */
  turns: 9,
} as const;

/** Points. */
export const POINTS = {
  hoop: 10,
  flies: 5,
} as const;

/** The hoops: how big, and how thick. */
export const HOOP = {
  radius: 1.35,
  thick: 0.09,
} as const;

/** The flies: how many in a swarm, how wide it buzzes, how close counts. */
export const FLIES = {
  count: 42,
  spread: 0.75,
  catches: 1.5,
} as const;

/** The toadstool: how wide its cap, how high the top of it. */
export const TOADSTOOL = {
  cap: 1.45,
  height: 1.35,
} as const;

/** The frog: how big, against the islands. The stand-in model is about
 *  half a metre long; this makes it a big frog in a small lake, which is
 *  what reads from behind. */
export const FROG = {
  scale: 1.7,
  /** How long the real model is made, nose to tail, before `scale`: the
   *  stand-in's length, so the islands and the jumps still fit it. */
  modelLength: 0.5,
} as const;

/**
 * Where things happen in the model's `Hop` animation, in seconds into it,
 * measured by sampling its bones: it sits until 1.5, crouches — head down,
 * feet still flat — until 1.73, straightens its legs and is off the ground
 * by about 1.85, comes back down with its hands and feet under it by 2.32
 * and has settled by 2.6. The game shows the part of it that matches what
 * the frog is doing, stretched or squeezed to fit, rather than playing it
 * through.
 */
export const HOP = {
  crouches: 1.5,
  leaves: 1.73,
  lands: 2.32,
  settled: 2.6,
  /** How long the landing takes to play, and how long to blend between
   *  the hop and sitting. */
  landingFor: 0.35,
  blend: 0.12,
} as const;

/**
 * The crowd on the far bank: frogs waiting for you, a little way inland
 * from where you land and facing you, who jump up and down cheering when
 * you get there.
 *
 * How many, how near and how far from where you land, how far round
 * either side of straight ahead, and the least room between two. How high
 * they jump, and how often, at the most and the least — each at its own
 * rate, so they cheer like a crowd and not like a dance troupe. And their
 * colours, so they are a crowd of frogs and not one frog copied.
 */
export const CROWD = {
  count: 18,
  near: 2.2,
  far: 6.2,
  round: 1.35,
  apart: 0.72,
  hop: 0.6,
  hopsFast: 2.2,
  hopsSlow: 1.4,
  skins: [0x5f8f3a, 0x6f9b32, 0x4e7d3c, 0x7c9a42, 0x587a35, 0x8a9e3a],
  /** How near the far bank the frog has to be before the crowd is drawn
   *  at all: about three jumps, a good while before they are more than a
   *  few pixels. */
  seenFrom: 40,
} as const;

/** Swimming back after a miss. */
export const SWIM = {
  speed: 1.8,
  /**
   * How quickly it turns in the water, in radians a second — round to face
   * home after a miss takes about a second — and how much open water it
   * leaves between itself and an island it swims round, past the island's
   * widest edge. The islands are solid, and the frog goes round them.
   */
  turns: 3,
  clearance: 0.9,
  /**
   * The route home round the islands: the size of the squares it is planned
   * on, how far round the frog and home the plan looks, how close to an
   * island's edge a square may be at all, how much more a square costs for
   * each metre it is inside `clearance`, and how close to a point of the
   * route counts as there.
   */
  cell: 0.4,
  around: 12,
  edge: 0.3,
  tight: 4,
  reached: 0.6,
  /** How often a stroke throws up a few drops, in seconds. */
  strokes: 0.7,
  /** How far below the surface the frog sits as it swims. */
  sinks: 0.12,
} as const;

/**
 * The wake the frog leaves swimming: see `render/wake`.
 *
 * `angle` is how far each arm of the V opens from straight behind: about
 * nineteen and a half degrees, which is the angle of the wake behind
 * anything moving through calm water, whatever its size or speed. Crests
 * come off every `every` seconds a side, starting `behind` the frog's
 * middle, and last `life`; they start `long` and grow by `grows` a second,
 * `wide` across, `bright` at their brightest — dim, because they are drawn
 * adding light and too many bright ones overlapping made two white lines. The foam churned up at its
 * head comes off every `foamEvery`, lasts `foamLife`, is `foamSize` across
 * and `foamBright`. `above` lifts it all a hair off the water, or the two
 * fight for the same pixels. `most` is how many of each there can be.
 */
export const WAKE = {
  angle: (19.5 * Math.PI) / 180,
  /** How steep each crest lies to the way the frog is going: about
   *  fifty-five degrees, steeper than the arm it is on, which is what
   *  makes the arm read as a row of short waves and not a line. */
  slant: (55 * Math.PI) / 180,
  every: 0.15,
  behind: 0.3,
  life: 2.6,
  long: 0.45,
  grows: 0.25,
  wide: 0.32,
  bright: 0.3,
  /** The crests across the middle of the V: how often, how bright. */
  acrossEvery: 0.3,
  acrossBright: 0.14,
  foamEvery: 0.05,
  foamLife: 0.8,
  foamSize: 0.4,
  foamBright: 0.35,
  above: 0.02,
  most: 160,
} as const;

/** The background music: how loud, out of 1, and how many seconds it
 *  takes to come up from silence when it starts. Under the splashes, not
 *  over them. */
export const MUSIC = {
  volume: 0.45,
  fadesIn: 1.5,
} as const;

/** How loud the frog's noises are — the splash and the gulp — out of 1:
 *  over the music, which they are heard above, but not startling. */
export const SOUNDS = {
  volume: 0.55,
} as const;

/** The camera, behind the frog. */
export const CAMERA = {
  back: 5.6,
  up: 3.4,
  /** How far ahead of the frog it looks, so the next island is in shot. */
  ahead: 5,
  follows: 4,
} as const;

/** The water and the sky. */
export const SCENERY = {
  /** The sun: how high, and from where round — off to the right of the
   *  way across, not ahead. Ahead, every jump looked into its glare, and
   *  the whole sky and the water reflecting it came out white. */
  sunHigh: 28,
  sunRound: 105,
  /** The sky overhead and at the horizon. */
  skyHigh: 0x1d5cb0,
  skyLow: 0x8fbfe3,
  waterColour: 0x0f3f4a,
  /** How much the reflection is bent by the ripples, and how small they
   *  are: bigger is smaller. */
  ripples: 3.6,
  rippleSize: 5,
  /** The haze that hides where the lake ends. */
  haze: 0x8fbfe3,
  hazeDensity: 0.0017,
} as const;
