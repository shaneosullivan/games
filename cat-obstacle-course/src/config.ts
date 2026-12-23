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
  /** In the air: enough to correct a jump, not enough to turn it round. */
  airAccel: 24,
  turnRate: 14,
  /** Tops out at jump² / 2·gravity = 1.96 units, and is in the air 0.78s — so
   *  a running jump covers about 4.7 on the flat. Every height and gap in
   *  house.ts is set against those two numbers. */
  jump: 10,
  gravity: 25.5,
  /** Seconds after walking off an edge that a jump still works, and seconds a
   *  press made too early is remembered. Both are for small thumbs. */
  coyote: 0.14,
  remember: 0.16,
  /** Climbs anything this low without a jump. Works in the air too, so
   *  arriving a paw short of a ledge pulls the cat up onto it. */
  stepUp: 0.35,
} as const;

export const BUMP = {
  /** How hard a vacuum, a ball of wool or the train shoves you. */
  push: 9,
  lift: 4.5,
  /** Seconds the stick does nothing, and seconds before it can happen again —
   *  the second is longer so you always get a chance to walk away. */
  dazed: 0.32,
  rest: 1,
  /** How quickly the shove dies away. */
  fade: 5,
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
  back: 6.3,
  up: 4.5,
  /** How far in front of the cat it looks. */
  ahead: 3,
  /** Follows sideways less than fully, and never through a side wall. */
  sideways: 0.75,
  sideLimit: 4.2,
  follow: 6,
  /** Slower up and down, or every jump would bounce the whole house. */
  followY: 3.2,
  /** Clear this much around the cat when furniture is in the way. */
  clearRadius: 1.5,
} as const;

/** What to give up when a tablet cannot keep pace: sharpness, a little at a
 *  time, and never smoothness. */
export const PACE = {
  /** Frames a second below which it is struggling, and for how many seconds
   *  before anything is done about it. */
  slow: 46,
  patience: 2,
  step: 0.25,
  sharpest: 2,
  softest: 1,
} as const;

export const SHADOW = {
  mapSize: 2048,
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
  fog: 0xf3dfc2,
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
  /** Seconds of eating before the finish card comes up. */
  meal: 3.4,
} as const;

/** Volumes, 0 to 1. */
export const SOUND = {
  jump: 0.05,
  land: 0.07,
  treat: 0.12,
  bump: 0.2,
  splash: 0.3,
  meow: 0.13,
  win: 0.15,
  crunch: 0.12,
} as const;
