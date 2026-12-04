/**
 * Every tunable number in Whale, grouped by system.
 *
 * The house rule in this repo: no magic numbers at the call site, and where a
 * number was arrived at rather than guessed, the arithmetic that produced it
 * is written down beside it.
 *
 * The unit of length is a tenth of a beluga. A real beluga is about four
 * metres, so one unit is roughly forty centimetres — which is why the reef is
 * over a thousand units long and the coral is a couple of units tall.
 */

export const SIM = {
  /** Fixed simulation step. The render interpolates between steps. */
  step: 1 / 60,
  /** Longest frame the loop will believe. A tab that was in the background
   *  comes back with a huge one, and stepping it would teleport the whale. */
  maxFrame: 0.1,
} as const;

/**
 * The whale.
 *
 * Camera-space steering with acceleration toward the velocity the stick asks
 * for, exactly like the bee — the plan asks for the bee's controls by name,
 * and a child who has played that game should not have to learn anything.
 */
export const SWIM = {
  /** Units a second, flat out. The whale is 34 units long, so this is a bit
   *  under one body length a second — the unhurried cruise of something that
   *  weighs a ton and is in no rush. */
  maxSpeed: 30,
  /** How hard it gets up to speed, and how it coasts down when let go. A whale
   *  has a lot of water to shift, so both are gentle — and the acceleration is
   *  also what sets the turning circle. Holding the stick over is a sustained
   *  turn, and its radius is about v²/a: at 26 that was seven units, so a
   *  thirty-four-unit whale spun inside its own length like a top. */
  accel: 13,
  drag: 7,
  /** Radians a second the body swings round to face where it is going. Slow
   *  enough to read as a big animal leaning into a turn rather than a cursor
   *  snapping to a heading. */
  turnRate: 1.3,
  /** How far it leans into a turn, and how fast the lean arrives. */
  bankMax: 0.42,
  bankRate: 3.2,
  /** Nose up or down while climbing and diving, radians at the very top of
   *  the climb range. 1.3 is about seventy-five degrees — all but vertical,
   *  which is what a whale on its way up to a breach actually looks like. A
   *  gentle rise never gets near it, because the pitch is read off the climb
   *  rate and a gentle rise is a small fraction of it. */
  pitchMax: 1.3,
  pitchRate: 4.2,
  /**
   * How fast it rises or sinks toward the depth the slider asked for — and
   * then how much faster than that a whale that has been climbing for a while
   * is allowed to go.
   *
   * Holding the slider up is meant to build: the first second is a whale
   * rising, and the fourth is a whale coming up like a torpedo. `urgeRate` is
   * how long it takes to wind up (a second and four fifths to the top),
   * `urgeFall` how quickly it lets go once you stop asking.
   */
  climbSpeed: 17,
  urgeMax: 2.7,
  urgeRate: 0.55,
  urgeFall: 2.2,
  /**
   * How far below the depth it was asked for the whale has to be for the
   * wind-up to keep building.
   *
   * Small on purpose. It exists only so a slider parked at the top does not
   * hold a surfaced whale wound tight and breach it over and over on the spot
   * — at six it was doing real harm instead, unwinding over the last six units
   * of the climb, which is exactly the water the whale has to be quickest in
   * if it is ever going to leave it. It arrived at the surface at the breach
   * threshold to four significant figures and never once got out.
   */
  urgeGap: 1.5,
  /** The idle bob, so a whale holding still is still alive. */
  bobAmplitude: 0.5,
  bobRate: 1.1,
  /** Tail beats a second at full speed, and the smallest it ever beats — the
   *  fluke keeps moving when the whale is drifting. */
  fluke: 1.15,
  flukeIdle: 0.34,
} as const;

/**
 * Breathing.
 *
 * Not a timer and not a thing you can fail at — there is no drowning in this
 * game. It is what happens when a whale reaches the air: a spout, a sound, and
 * the shot coming up out of the water with it.
 */
export const BREATH = {
  /** How shallow counts as being up for air. */
  depth: 6,
  /** Seconds before it will blow again, so riding along the surface is one
   *  breath every few seconds and not a fountain. */
  cooldown: 3.2,
  /** Where the blowhole is on the model, in the whale's own coordinates. */
  hole: {x: 0, y: 5.8, z: 4.6},
} as const;

/**
 * The breach.
 *
 * Come up fast enough and the whale does not stop at the surface — it leaves
 * the water altogether, hangs, and comes down on its side in a great slap of
 * white. It is the one thing in this game that is purely for the doing of it:
 * there is nothing to win by it and nothing that needs it.
 */
export const BREACH = {
  /** Vertical speed at the surface needed to get out of the water at all.
   *  Reachable only with the climb wound most of the way up — see SWIM.urge. */
  speed: 26,
  /** How much of that speed carries into the air. */
  launch: 1.36,
  /**
   * What pulls it back.
   *
   * These two are a pair and were solved rather than guessed: the apex is
   * v²/2g and the airtime 2v/g, off a whale that arrives at the surface at
   * about 47 and so leaves it at 63. Measured in the running game, that is 27
   * units of air — four fifths of the whale's own length — and 2.1 seconds of
   * it. A real humpback clears about two thirds of itself. Going higher only
   * made it hang about in the sky.
   */
  gravity: 53,
  /** How far it can be past the surface before the splash counts as over. */
  land: 1,
} as const;

export const WHALE = {
  /** Scales the whole model. The body is drawn 34 units long at scale 1. */
  scale: 1,
  /** The mouth, as a sphere ahead of the middle of the body: how far forward
   *  of centre it sits, and how wide it reaches. Only what touches this gets
   *  eaten — the plan asks for fish that touch the whale's head, and a whale
   *  that hoovered up anything brushing its tail would be a different game. */
  mouthAhead: 14,
  mouthRadius: 7.5,
} as const;

/**
 * Where the whale is allowed to be.
 *
 * Depth is measured downward from the surface at y = 0, so `minDepth` is just
 * under the waves and `maxDepth` is as deep as the slider goes. The sea floor
 * is closer than that over the sandbanks, and the whale is held off it by
 * `floorClear` — which is what makes a shallow stretch feel shallow.
 */
export const DEPTH = {
  /**
   * The top of the slider, and it is the surface itself rather than a polite
   * distance under it. A whale is an air-breathing animal: it has to be able
   * to put its back and its blowhole out into the air, and a game that stopped
   * it nine units short would be a game about a fish.
   */
  minDepth: 2,
  /**
   * The slider is not linear.
   *
   * It has to cover two hundred and forty units now that there is an abyss at
   * the bottom of the map, and a linear slider over that range gives the whole
   * ordinary reef — everything in the top eighty — a third of its travel, so
   * picking a depth on a coral garden becomes a game of millimetres. Squared,
   * the top half of the slider covers the first sixty units and the bottom
   * half the remaining hundred and eighty, which is where the resolution is
   * actually wanted.
   */
  curve: 2,
  /**
   * The *least* deep the slider will ever reach.
   *
   * The real bottom of the track is worked out from the map — Reef measures
   * its own deepest floor and the game takes whichever is greater, so the
   * slider always reaches the sea bed wherever you happen to be. This number
   * only matters if the reef were ever shallower than it than everywhere,
   * which it is not; it is here so the range can never collapse to nothing if
   * the terrain is retuned.
   *
   * It used to be a hard cap, and a hard cap at 240 over a floor that reaches
   * 334 meant there were places you could see the bottom of and never touch.
   */
  maxDepth: 240,
  /** Where the slider starts: a comfortable way down, with room either way. */
  start: 26,
  floorClear: 7,
  /** How briskly the whale closes on the depth the slider asked for, per
   *  second. Not "a share of the gap each frame" — that is a different curve
   *  on a 120Hz iPad than on a 60Hz laptop, and the whale would sink faster on
   *  the better machine. */
  followRate: 3.6,
} as const;

/**
 * The abyss.
 *
 * A round hole in the middle of the reef, far deeper than anywhere else, where
 * the light gives out. A beluga that swims down into it stops being able to
 * see and starts using what it actually navigates with — see SONAR.
 *
 * Round on purpose: it is the one place on the map that is not a stretch of
 * corridor, and coming over the lip of it from any direction should look the
 * same.
 */
export const ABYSS = {
  /** Where its middle is, as a fraction of the way down the reef. */
  along: 0.62,
  /** How wide the hole is, and how far the floor falls at the middle of it. */
  radius: 300,
  drop: 240,
  /** How far the walls are drawn in — the shoulder of the hole, as a share of
   *  the radius. Smaller is a sheerer drop. */
  lip: 0.55,

  /**
   * Where the light starts to go and where it has gone entirely.
   *
   * Depth, and the *thing's own* depth rather than the camera's — so the hole
   * is dark whether or not you are in it, and looking down into it from bright
   * water you see a black pit rather than more reef. Darkness that only
   * existed once you were inside it made the abyss something you fell into by
   * accident instead of somewhere you could decide to go.
   *
   * Set below the abyss and above the deepest trench, so a trench merely goes
   * gloomy — at 177 down the floor of one is a third of the way to black,
   * which is about right for a trench — and only the hole goes out entirely.
   */
  darkFrom: 150,
  darkTo: 235,
} as const;

/**
 * Beluga vision.
 *
 * Belugas hunt in the dark under sea ice and do it by echolocation: they click,
 * and they listen for what comes back. In the abyss the game switches to it —
 * the picture goes black, and a pulse goes out from the melon every second and
 * a half. Wherever it reaches, the world shows for a moment in grey, and the
 * grey travels outward with the pulse.
 *
 * The reveal is spherical rather than a beam. A real click is directional, but
 * a child needs to be able to find the wall behind them as much as the squid
 * in front, and a torch is a less interesting thing to be given than a sense.
 */
export const SONAR = {
  /** Seconds between clicks. */
  every: 1.1,
  /** How fast a pulse travels outward, and how far it gets before it dies. */
  speed: 88,
  reach: 640,
  /**
   * The band of world a pulse lights up, ahead of the wavefront and behind it.
   *
   * Not symmetric. Ahead of the wave the light stops quickly — nothing has
   * been reached yet — and behind it, it fades away over a long distance, so
   * everything the pulse has already passed keeps a glow that dies slowly.
   * That trailing half is what makes the abyss somewhere you can see rather
   * than somewhere you get one flat photograph of every second.
   */
  width: 34,
  trail: 190,
  /**
   * The faintest anything is ever lit down there.
   *
   * A floor under the whole effect, so between pulses the dark is a room you
   * cannot see well rather than a room that is not there. Small: any higher
   * and the sonar stops being the thing that shows you the place.
   */
  glow: 0.07,
  /**
   * How many pulses can be out at once. Sets the array size in the shader —
   * see render/sonar.ts.
   *
   * A pulse lives reach/speed, which is a little over five seconds, and one
   * goes out every 1.1 — so five slots is what it takes for a pulse to live
   * its whole life instead of being recycled out from under itself.
   */
  rings: 5,
  /**
   * The rings drawn in the water so you can see the pulse leave the head — and
   * how far out they are still drawn.
   *
   * They run most of the way out now. The first version stopped them at 46
   * units, which was a fix for one moment rather than for the problem: a ring
   * expanding past the camera is a bar across the screen for the frame or two
   * it is edge-on, so they were made to die before they got there — and a
   * pulse you could only see for half a second was barely a pulse at all.
   *
   * They run most of the way out now. A ring turned to face the camera can
   * never be edge-on to it, so there is no longer any angle to hide from and
   * nothing stopping a pulse being watched the whole way — see entities/sonar.
   */
  showRings: true,
  ringReach: 470,
  ringFade: 1.1,
} as const;

/**
 * The squid at the bottom of the abyss.
 *
 * They are only ever seen as a sonar return, so they are shaped for that: a
 * long mantle, two fins and a fan of arms, all of which read clearly as a
 * silhouette washing past in grey. Colour barely matters — everything down
 * there is grey by the time it is seen — but they carry one anyway, since a
 * whale that comes down with a lamp is a thing somebody might want later.
 */
export const SQUID = {
  count: 9,
  /** How close the mouth has to get. Bigger than a fish's because a squid is
   *  bigger, and because catching one in the dark by sonar alone deserves some
   *  help — you are aiming at something you can only see every second. */
  bite: 7,
  size: 1.7,
  /** How far off the floor of the hole they hang. */
  low: 14,
  high: 90,
  palette: [0xc46a7a, 0xa8607f, 0xd0836a, 0x8c6f9e],
} as const;

/**
 * The reef: a lane of open water running away down -Z, with a rocky ridge
 * either side and a floor that rises into sandbanks and drops into trenches.
 */
export const REEF = {
  /** How far it runs. The finish sits at -(length - 90). */
  length: 2400,
  /** Half-width of the swimmable lane. The ridges climb out of the floor
   *  beyond this, so the edge is something you can see rather than an
   *  invisible wall. */
  halfWidth: 122,
  /** How far past the edge the push lets you get before it wins, and how hard
   *  it pushes. Same soft boundary as the bee's: a push, then a clamp. */
  give: 6,
  push: 34,

  /** The floor, as a base depth plus two rolling terms. The long one makes the
   *  sandbanks and trenches you swim over; the short one is dunes on top. */
  floorBase: 62,
  floorRoll: 26,
  floorRollLength: 340,
  floorDune: 5,
  floorDuneLength: 71,

  /**
   * The trenches: the really deep parts.
   *
   * A separate term from the roll, and cubed, so it is nothing at all for most
   * of the reef and then opens up. A sine on its own would make the whole
   * floor undulate deeply; this leaves the ordinary reef where it was and cuts
   * a few holes in it. At the bottom of one the floor is about a hundred and
   * seventy down, which is sixty units below anywhere the whale can go.
   */
  trenchDepth: 78,
  trenchLength: 560,
  /** The floor lifts toward the ridges, so the lane is a shallow valley. */
  floorEdgeLift: 26,

  /** The ridges: how tall above the floor and how thick. */
  ridgeHeight: 54,
  ridgeWidth: 46,

  /** Mesh resolution. 10 units a cell over 1600 x 340 is 160 x 34 cells, which
   *  is 5,440 quads — one draw call and no sign of the grid at these
   *  distances. */
  cell: 10,

  /** How many of each thing grows on the floor. Coral is the most expensive
   *  of them — each one is a branching structure of forty-odd twigs — so that
   *  number is a triangle budget as much as a look. */
  coral: 600,
  rocks: 260,
  weeds: 410,

  /**
   * Gardens: the bunches everything grows in.
   *
   * Coral does not come one at a time evenly spaced — it comes in heads and
   * thickets with bare sand between them, and a reef laid out at random reads
   * as wallpaper. Most of what grows picks a garden and sits near it, and a
   * `loose` share ignores them entirely so the gaps are not too tidy.
   */
  gardens: 86,
  gardenSpread: 21,
  loose: 0.16,

  /**
   * How far under the surface everything that grows has to stop.
   *
   * Nothing on the sea floor may break the water. Over the ridge tops, where
   * there are only thirteen units of water, a coral scaled up twice and a kelp
   * held at its minimum size both grew straight out into the air — which is
   * the sort of thing you notice once and cannot stop noticing.
   *
   * So a plant's scale is capped by the room above it: `(depth - clear) /
   * height`. In deep water the cap is never the binding constraint and
   * everything is the size it wanted to be.
   */
  surfaceClear: 5,

  /** Kelp: how many plants, in how many stands, and how much of the water
   *  above them they fill. A stand is a thicket you swim through. */
  kelp: 410,
  kelpStands: 25,
  kelpSpread: 24,
  kelpReachLow: 0.55,
  kelpReachHigh: 0.88,

  /**
   * How the weed gets out of the way.
   *
   * A whale is a big animal and the water it shoves ahead of it is what
   * actually bends the kelp; near enough, a plant leans away from the whale by
   * an amount that falls off with distance. Kelp is long and light and gets
   * pushed a long way; the seaweed on the floor is short and stiff and barely
   * moves, so it gets a fraction of both numbers.
   */
  partRadius: 40,
  partLean: 0.7,
  weedPartShare: 0.35,
} as const;

/**
 * The shipwreck.
 *
 * An old ship lying on her side in deep water with her back broken, and a gap
 * amidships wide enough to swim through. She is the one thing in the game a
 * whale goes *inside*.
 */
export const WRECK = {
  /**
   * The deepest water she may lie in.
   *
   * Not "as deep as the whale can go", which is now two hundred and forty and
   * put her at a hundred and ninety — inside the dark, where she is a sonar
   * return and not a shipwreck. She belongs in the lit reef, somewhere you
   * come upon her; the abyss has its own thing to find.
   */
  deepest: 96,
  /** How far off the middle of the lane she lies. */
  offset: -16,
  /** How much sea floor is kept clear around her. She is the one landmark on
   *  the reef, and a kelp stand grew straight through her — you could not see
   *  the ship for the weeds. */
  clearing: 175,
  /**
   * How far her keel is buried.
   *
   * Enough that she is settled into the sand and not balanced on it, and no
   * more. At nine she was sunk almost to the gunwale and most of the ship was
   * underground — which loses the shape, and the shape is the whole reason
   * she is there.
   */
  settle: 3,
} as const;

/** The water itself: what you see and how far. */
export const WATER = {
  /** Fog, which is what makes it water rather than air. Near is short: a reef
   *  you can see the whole of is a diorama, and one that fades is an ocean. */
  fogNear: 90,
  fogFar: 640,
  /** The two colours the fog moves between — bright green-blue at the surface,
   *  deep blue at the bottom — and the depth by which it is fully the deep
   *  one. Sky and fog are the same colour, always. */
  shallowColour: 0x46c2d6,
  deepColour: 0x0b3f6b,
  colourDepth: 105,

  /** The surface plane: how big and how coarse. */
  surfaceSpan: 2200,
  surfaceCell: 40,

  /**
   * The swell, as four Gerstner waves.
   *
   * Gerstner rather than a sum of sines, which is what this was. A plain sine
   * only moves a vertex up and down, so every crest is as round as every
   * trough and the sea looks like corrugated iron with the corrugations
   * softened. A Gerstner wave also moves the vertex *along* its own direction,
   * bunching water at the crests and stretching it in the troughs — sharp
   * peaks, flat valleys — which is what a real swell looks like and is most of
   * why it reads as water. It costs one extra cosine per wave per vertex.
   *
   * `steep` is how far it leans, 0 for a plain sine and 1 for a peak sharp
   * enough to be about to break. Past a point the surface folds through
   * itself, so the four together are kept well under it.
   *
   * Four, and none of the wavelengths a multiple of another — two waves alone
   * beat against each other visibly, and matching lengths make a repeating
   * grid appear on the water.
   */
  gerstner: [
    {angle: 0.15, length: 118, height: 0.62, steep: 0.9, speed: 0.5},
    {angle: 1.25, length: 73, height: 0.42, steep: 0.85, speed: 0.66},
    {angle: -0.85, length: 167, height: 0.5, steep: 0.72, speed: 0.4},
    {angle: 2.5, length: 41, height: 0.18, steep: 0.95, speed: 0.95},
  ],

  /**
   * The dappled light. `causticScale` is how many times the pattern repeats
   * over 100 units of floor.
   *
   * The drift is no longer a rate of its own: the dapple travels with the
   * swell that casts it, at the first Gerstner wave's own direction and speed,
   * and `causticSurge` is how much it also breathes in and out with that
   * wave's phase. Sliding it at some unrelated constant rate was two
   * animations that happened to be in the same scene.
   */
  causticScale: 0.055,
  /**
   * What fraction of the swell's speed the dapple actually travels at.
   *
   * Light refracted through a wave really does run along with the crest, and
   * at the full rate the pattern crossed a tile of sea floor every two and a
   * half seconds, which is far busier than it sounds — the sand looked like it
   * was boiling. This is a game for a child watching a reef, so it is slowed
   * to a third. The *direction* and the phase are still the swell's, which is
   * the part that matters.
   */
  causticFollow: 0.3,
  /** How much it also breathes in and out with the leading wave's phase. */
  causticSurge: 0.022,

  /** Above the water: the sky, and how much further you can see in air. The
   *  fog has to open right out or the world ends a few lengths from the
   *  whale's nose the moment its head is out. */
  skyColour: 0xc4ecf9,
  airFogNear: 260,
  airFogFar: 1500,

  /**
   * The surface, from the two sides.
   *
   * From underneath it is a bright ceiling you want to see the reef and the
   * finish arch through, so it is thin. From above it is the sea, and the sea
   * is not a window: at the underneath figure the whole reef showed through it
   * like a bleached aquarium. One material, swapped as the camera crosses.
   */
  fromBelowColour: 0xcaf6ff,
  fromBelowOpacity: 0.62,
  fromAboveColour: 0x3ea9c6,
  fromAboveOpacity: 0.95,

  /**
   * Sunbeams: how many, how wide at the surface, and how far from the whale
   * they are allowed to get before they are moved.
   *
   * They stand still in the world. They used to hang off the whale, which
   * meant the light came along with you and the one thing in the scene that
   * should have told you that you were moving told you that you were not.
   *
   * A beam that falls further behind than `shaftWrap` is picked up and put the
   * same distance ahead. That is well past the fog, so it is never a beam
   * moving — it is a beam you cannot see any more being reused somewhere you
   * cannot see yet.
   */
  shafts: 34,
  shaftWidth: 26,
  shaftWrap: 700,
  shaftLane: 190,
  shaftSway: 0.09,
  /**
   * How much each beam brightens and dims with the water directly above it.
   *
   * The light in a beam is light that got through a patch of surface, so a
   * crest passing overhead should put it out and a trough should let it
   * through. 0 is a beam of constant strength, 1 one that goes out
   * altogether. They swayed as a rigid group before, which moved them without
   * connecting them to anything.
   */
  shaftFlicker: 0.55,
} as const;

/**
 * Holding still.
 *
 * A whale that stops gets visited. Wait on the surface and a gull comes down
 * and rides on its back; wait under it and the little fish come and nibble at
 * it, and it blows the odd bubble. None of it does anything — there is nothing
 * to gain by stopping and nothing lost by never stopping — and that is the
 * point. A child who parks the whale to look around should find that the reef
 * notices.
 */
export const IDLE = {
  /** How still counts as still, on the thumbstick. */
  stick: 0.06,
  /**
   * Seconds of stillness before the fish come, and before a gull comes down.
   *
   * The fish waited three, which turned out to be about as long as an ordinary
   * pause — lining up on an arch, looking around — so they came over
   * constantly and what should have been a small piece of luck became the
   * normal state of the game. Eight is long enough that you have plainly
   * stopped on purpose.
   *
   * The gull is quicker off the mark than it used to be relative to the fish,
   * but it still has to fly the distance, so it is never instant.
   */
  fish: 8,
  gull: 5,
  /**
   * And how long before they will come again.
   *
   * Without this, a whale nosing about a reef — stop, look, move a length,
   * stop again — had the same two fish return every few seconds, which is the
   * other half of "too often" and the half a longer wait does not fix.
   */
  nibbleRest: 26,
  /** A bubble every so often, and how deep it has to be for one to make sense
   *  — a whale sitting at the surface is breathing, not bubbling. */
  bubbleEvery: 1.7,
  minDepth: 12,
  /**
   * How many fish come over. Two, not a school.
   *
   * A whole school swarming the whale looked like a shoal that had lost its
   * mind. One or two sidling up to a stopped animal and hanging there is what
   * actually happens, and it is a much quieter thing to watch.
   */
  nibblers: 2,
  /**
   * Where they nibble, as directions in the whale's own frame: x across, y up,
   * z forward. They are put on the *skin* — the point where each direction
   * meets the body ellipsoid below — because a fish nibbling a whale is
   * touching it, and two fish hanging eleven units off its flank looked like
   * an escort rather than a nibble.
   *
   * All four are behind the middle and low on the flank. The mouth reaches 14
   * units forward and takes anything inside 7.5 of that; the furthest forward
   * of these sits at z = -3 on a body half-length of 18, so the nearest fish
   * is still a clear 20 units from being eaten.
   */
  nibbleSpots: [
    {x: 1, y: 0.12, z: -0.2},
    {x: -1, y: 0.1, z: -0.35},
    {x: 0.8, y: -0.5, z: -0.55},
    {x: -0.85, y: -0.45, z: -0.15},
  ],
  /** How far off the skin they sit, so they touch rather than sink in — half
   *  a fish, near enough. */
  nibbleClear: 1.6,
  /** How far they bob in and out while nibbling, and how fast. */
  nibblePeck: 1.1,
  nibblePeckRate: 3.1,
  /** How fast a nibbler closes on its station. */
  nibbleSpeed: 3.4,
  /** How close a fish has to be to bother coming over at all. Tighter than it
   *  was: at 130 there was nearly always one within reach somewhere on a reef
   *  this busy, so the distance was doing no work. */
  nibbleRange: 80,
  /**
   * The whale, as an ellipsoid, for keeping fish out of it.
   *
   * The body is 34 long and about 13 across, so these are its half-extents
   * with a little margin. Nothing is allowed inside: a fish that swam through
   * the whale on its way to a station gave the game away completely.
   */
  bodyX: 7.5,
  bodyY: 8,
  bodyZ: 18,
} as const;

/**
 * The sky, which you only ever see with your head out of the water.
 *
 * Clouds, gulls wheeling about above the waves, and gulls sitting on the water
 * that get up and go when a whale surfaces underneath them. All of it is
 * hidden while the camera is under, so none of it costs anything for the parts
 * of the game that happen down on the reef.
 */
export const SKY = {
  clouds: 16,
  /** How high they sit and how big they are. Big and far: a cloud the size of
   *  the whale reads as a balloon. */
  cloudLow: 150,
  cloudHigh: 320,
  cloudSize: 46,
  /** How far out clouds and gulls are scattered around the whale. The patch
   *  travels with it, the same as the water surface does. */
  spread: 900,
  /** Cloud drift, units a second. Barely. */
  cloudDrift: 2.2,

  /** Gulls in the air, and the circles they wheel in. */
  flying: 9,
  gullSize: 4.4,
  circleLow: 26,
  circleHigh: 95,
  circleRadius: 60,
  circleSpeed: 0.34,
  /** Wingbeats a second, gliding and flapping hard. */
  glideBeat: 0.9,
  flapBeat: 3.4,

  /** Gulls sitting on the water. */
  floating: 8,
  /** How near the whale can get before they go, and how fast they leave. */
  fleeRange: 62,
  takeOff: 26,
  climb: 11,
  /** How long they stay up before finding somewhere new to sit, and how far
   *  ahead of the whale they settle. */
  settle: 5.5,
  landAhead: 320,

  /** How fast a gull flies over to land on a waiting whale's back, and how
   *  near it has to get before it counts as down. */
  perchSpeed: 34,
  perchNear: 3,
  /**
   * Folding the wings, once it is down.
   *
   * A standing bird does not hold its wings out. `foldSweep` is how far back
   * they swing — 1.5 radians is a right angle and a bit, which lays them along
   * the body pointing at the tail — `foldDrop` how far they settle onto the
   * flanks, and `foldIn` how much of their span is left showing, since a
   * folded wing bunches up rather than staying its full length.
   */
  foldSweep: 1.55,
  foldDrop: -0.3,
  foldIn: 0.6,
  /** How quickly they fold and unfold. Fast: it is a flick, not a stretch. */
  foldRate: 5,
} as const;

/**
 * The fish.
 *
 * They live in schools that swim slow loops over the reef. Some schools are
 * shy and break away when the whale gets close, which is the plan's "some fish
 * run away" — and it is what makes eating them a thing you do rather than a
 * thing that happens.
 */
export const FISH = {
  schools: 30,
  perSchool: 13,
  /** How wide a school spreads around its centre. */
  spread: 13,
  /** How fast a school's centre travels its loop, and how big the loop is. */
  driftSpeed: 5.5,
  loopRadius: 34,
  /** How fast a fish swims back to its place in the school. */
  gather: 2.4,
  /**
   * Bolting.
   *
   * A shy fish waits until the mouth is nearly on it and then darts. It used
   * to be the whole school that went, and it went at sixty-two units — which
   * is two whale-lengths, far enough away that a school simply evacuated
   * before you arrived and there was no moment in it at all.
   *
   * Now it is per fish and late: `startle` is how close the mouth gets first.
   * Twenty units against a bite that reaches nine means the fish moves at
   * about the moment you were going to have it.
   */
  shyShare: 0.45,
  startle: 16,
  /**
   * How fast it goes and for how long.
   *
   * Deliberately only a little faster than the whale's own thirty, and over
   * in three quarters of a second. A fish that simply outran you would make
   * shy schools decoration; this one gets away if you charge it straight and
   * is catchable if you have already been closing from an angle.
   */
  dartSpeed: 31,
  dartTime: 0.6,
  /**
   * How long before the same fish can bolt again.
   *
   * The thing that makes it catchable at all. Without it a fish bolted, spent
   * its three quarters of a second, found the mouth still inside its startle
   * range and bolted again — for ever. Measured over ninety seconds of chasing
   * that was a hundred and seventy-six bolts and two fish caught, which is not
   * difficult, it is impossible.
   *
   * A burst is anaerobic and a real fish cannot repeat it either. Stay with
   * one through its dart and the next second and a half is when you have it.
   */
  dartRest: 1.5,
  /**
   * How much of the dart is sideways rather than straight away.
   *
   * This is the whole of what makes it a chase rather than a race. Straight
   * away is a race the whale loses by four units a second; a fish that breaks
   * across your nose can be cut off, and cutting it off is the skill.
   */
  dartAcross: 1.05,
  /**
   * How far the whale has to go before a scattered fish rejoins its school.
   *
   * A fish that bolted used to swim straight back to its place the instant
   * the dart ended, which put it back inside a mouth that had not moved — the
   * school re-formed under the whale's chin and the scattering counted for
   * nothing. Now a spooked fish keeps its distance until the whale has
   * actually left the school: fifty-five units from the school's centre,
   * against a startle of sixteen, so backing off a body-length is not enough
   * to call them back.
   */
  regroup: 55,
  /**
   * How fast a scattered fish keeps going while it waits.
   *
   * A slow cruise on the line it broke along, not a stop — a fish holding
   * perfectly still reads as a bug, and a fish still sprinting would be over
   * the horizon by the time the whale gave up. At four units against the
   * whale's thirty, following one is easy; it is catching it that is not.
   */
  scatterSpeed: 4,
  /**
   * How fast a fish swims back to its school when the whale has gone.
   *
   * `gather` is a rate, not a speed, so a fish that had been driven ninety
   * units off closed the gap at over two hundred units a second — it teleported
   * home the instant the coast was clear. This caps it at a fish's pace; the
   * school gathers over a couple of seconds instead of snapping shut.
   */
  homeSpeed: 14,
  /** Body length. Small enough that a school reads as a shimmer. */
  size: 3.4,
  palette: [0xffb03a, 0xff6f52, 0xffd85e, 0x6fd8ff, 0xff8fc4, 0x9be86a],
} as const;

/**
 * The plastic.
 *
 * Drifting rubbish — bottles, bags and six-pack rings. Touch one with your
 * mouth and the run starts again. It is the only way to lose, and the card
 * that says so is friendly about it: this is a game for a child.
 */
export const JUNK = {
  count: 48,
  /** How fast a piece drifts, and how fast it turns over as it goes. */
  drift: 2.6,
  tumble: 0.5,
  /** Nothing in the first stretch, so a child gets a swim before a scare. */
  clearStart: 240,
  size: 5,
} as const;

/**
 * Going through the arch.
 *
 * The card used to come up on the same frame the whale crossed the line, which
 * meant the fireworks went off behind it and nobody ever saw them. The run is
 * over either way; these are the seconds between finishing and being told so.
 */
export const FINISH = {
  /** How long the whale swims on through the fireworks before the card. */
  cheer: 2.2,
  /** Seconds between bursts, and how far around the whale they go off. */
  every: 0.22,
  spread: 34,
} as const;

/** The camera: behind, a little above, looking where the whale is going. */
export const CAMERA = {
  fov: 62,
  /** How far behind and how far above. Close enough that the whale fills a
   *  useful part of the frame, far enough to see what is coming. */
  distance: 62,
  height: 12,
  /** How far ahead of the whale the shot looks. */
  lookAhead: 42,
  /** The camera's heading chases the whale's rather than its position being
   *  lerped — a soft positional chase on a close shot sits permanently behind.
   *  That one is written up in the squirrel game's notes. */
  headingLag: 3.4,
  pitchLag: 2.6,
  /**
   * How far the shot pulls back in the dark.
   *
   * A whale in the abyss is a grey shape in a black room, and the room is the
   * interesting part: the pulse goes out four hundred units and you want to
   * see it land. Held at the daylight distance the screen is mostly whale.
   */
  darkDistance: 104,
  darkHeight: 26,

  /** Never let the shot go under the sand. */
  floorClear: 9,
  /**
   * The surface, from both sides.
   *
   * Below `breachDepth` the shot is held under the water, because a camera
   * sitting in the plane of the surface shows half sky and half sea and reads
   * as a bug. As the whale comes up for air the shot comes with it, ending
   * `airClear` above the waves — which is the only time in the game you see
   * the sky, and worth the trip.
   */
  breachDepth: 16,
  surfaceClear: 4,
  airClear: 7,
} as const;

/** The sound: ambience, and the two things that ever happen. */
export const SOUND = {
  loopSeconds: 4,
  /** Underwater is muffled, so the ambience is a lowpass on brown noise and
   *  the cutoff never gets bright. */
  cutoff: 320,
  gain: 0.055,
  /** How much louder it gets flat out, and how fast it follows. */
  gainFast: 0.11,
  rate: 1.6,
} as const;

/**
 * The top of the sea seen from above: Froggy jumping's water — its ripples,
 * how they move and how far they bend the reflection — in this game's own
 * colours. See `render/seaTop`.
 *
 * `colour` is the sea's own colour, the blue the surface always was from
 * above. Most of what a sea looks like from a little above it is the sky it
 * reflects, though, and this game's sky is so pale that, reflected as it is,
 * the sea came out grey-white; `tint` is what the reflection is multiplied
 * by, worked out as that same blue over the sky's colour, so the pale sky
 * reflected comes out the sea's blue.
 *
 * `rippleSize` is how small the ripples are, bigger being smaller. Froggy's
 * is 5 for a lake measured in metres, seen from about three up; the camera
 * here is about ten above the waves, so the figure is scaled to keep them
 * the size they look in Froggy's lake.
 */
export const SEA_TOP = {
  colour: WATER.fromAboveColour,
  tint: tintFor(WATER.fromAboveColour, WATER.skyColour),
  ripples: 3.6,
  rippleSize: 1.6,
  sunColour: 0xfff1dc,
  sunFrom: [-14, 150, 26] as [number, number, number],
} as const;

/** What to multiply `sky` by to make it `sea`, channel by channel. */
function tintFor(sea: number, sky: number): [number, number, number] {
  const channel = (c: number, shift: number): number => (c >> shift) & 0xff;
  return [16, 8, 0].map(
    shift => channel(sea, shift) / Math.max(1, channel(sky, shift)),
  ) as [number, number, number];
}
