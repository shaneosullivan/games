import {JUMP, LAKE, SHORE, TOADSTOOL} from "../config";

/**
 * Where everything in the lake is: the islands across it, and the hoops and
 * the flies in the gaps between them.
 *
 * Data only — the meshes are made from it elsewhere — and laid out from a
 * seed, so the lake is the same lake every time and every island is placed
 * where the island before it can reach it.
 */

export type IslandKind =
  "bank" | "plain" | "mud" | "moss" | "wobbly" | "toadstool" | "far";

export interface Island {
  x: number;
  z: number;
  /** Its radius, before the wobble of its edge. */
  r: number;
  kind: IslandKind;
  /** The wobble of its edge: three waves round it, so no two are round and
   *  the edge the frog lands inside is the edge that is drawn. */
  wobble: [number, number, number];
  /** How many jumps from the near bank it is: the same on either of the two
   *  ways across, where the way divides, since they are as long as each
   *  other. */
  step: number;
  /** The islands after it on the way across, by index: one, or two where
   *  the way divides, and none for the far bank. */
  next: Array<number>;
}

export interface Hoop {
  x: number;
  y: number;
  z: number;
  /** Which way through it is, as an angle round: the way across the gap. */
  facing: number;
}

export interface Swarm {
  x: number;
  y: number;
  z: number;
}

export interface Lake {
  islands: Array<Island>;
  hoops: Array<Hoop>;
  swarms: Array<Swarm>;
  shore: Shore;
}

/**
 * The edge of the lake: an uneven circle round its middle, as how far out
 * the water reaches at each of `SHORE.samples` angles round it.
 */
export interface Shore {
  x: number;
  z: number;
  reach: Array<number>;
}

/** How far out from the middle of the lake the water reaches, in the
 *  direction `angle`. */
export function shoreAt(shore: Shore, angle: number): number {
  const n = shore.reach.length;
  const f = ((((angle / (Math.PI * 2)) % 1) + 1) % 1) * n;
  const i = Math.floor(f) % n;
  const t = f - Math.floor(f);
  return shore.reach[i] * (1 - t) + shore.reach[(i + 1) % n] * t;
}

/** How much open water there is between a point and the shore: negative
 *  past it, on the land. */
export function toShore(shore: Shore, x: number, z: number): number {
  const dx = x - shore.x;
  const dz = z - shore.z;
  return shoreAt(shore, Math.atan2(dz, dx)) - Math.hypot(dx, dz);
}

/** A small seeded generator, so the lake is the same every time. */
export function seeded(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** How far out an island's edge is, in the direction `angle`. */
export function edgeAt(island: Island, angle: number): number {
  const [a, b, c] = island.wobble;
  return (
    island.r *
    (1 +
      0.07 * Math.sin(3 * angle + a) +
      0.05 * Math.sin(5 * angle + b) +
      0.03 * Math.sin(11 * angle + c))
  );
}

/** Whether a point is on an island's top. */
export function onIsland(island: Island, x: number, z: number): boolean {
  const dx = x - island.x;
  const dz = z - island.z;
  return Math.hypot(dx, dz) < edgeAt(island, Math.atan2(dz, dx));
}

/** Whether a point is over a toadstool island's cap. */
export function onCap(island: Island, x: number, z: number): boolean {
  return (
    island.kind === "toadstool" &&
    Math.hypot(x - island.x, z - island.z) < TOADSTOOL.cap
  );
}

/** How far a jump at a full charge goes from a given island. */
export function reachFrom(kind: IslandKind, boosted: boolean): number {
  if (boosted) {
    return JUMP.far * JUMP.boost;
  }
  return kind === "mud" ? JUMP.far * JUMP.mud : JUMP.far;
}

/** The height a jump of `range` reaches at its middle, above where it
 *  left. */
export function apexOf(range: number): number {
  return (range * Math.tan(JUMP.angle)) / 4;
}

export function layLake(): Lake {
  const rng = seeded(LAKE.seed);
  const between = (lo: number, hi: number): number => lo + rng() * (hi - lo);
  const wobble = (): [number, number, number] => [
    rng() * 6.28,
    rng() * 6.28,
    rng() * 6.28,
  ];

  // The near bank, at the origin, and the way across is away from the
  // camera: -z, which is "forward" for a frog facing the far side.
  const islands: Array<Island> = [
    {
      x: 0,
      z: 0,
      r: LAKE.bank,
      kind: "bank",
      wobble: wobble(),
      step: 0,
      next: [],
    },
  ];
  const hoops: Array<Hoop> = [];
  const swarms: Array<Swarm> = [];
  const far = LAKE.islands + 1;
  const join = LAKE.forkAt + LAKE.branch + 1;

  /** What an island is: by how far across it is, what came before it, and
   *  which way it is on, where the way divides. */
  const kindFor = (step: number, last: Island, way: Way): IslandKind => {
    if (step === far) {
      return "far";
    }
    if (step === LAKE.forkAt || step === join) {
      // Where the ways part and meet: plain, and big, so there is room to
      // stand and choose.
      return "plain";
    }
    if (step % LAKE.toadstoolEvery === LAKE.toadstoolEvery / 2) {
      return "toadstool";
    }
    if (way !== "one") {
      return way;
    }
    const roll = rng();
    if (last.kind !== "mud" && roll < LAKE.muddy) {
      return "mud";
    }
    // Before the ways part the lake is only what a child has already
    // learned; after they meet, a few of each again.
    if (step > join) {
      if (roll < LAKE.muddy + LAKE.mossy) {
        return "moss";
      }
      if (roll < LAKE.muddy + LAKE.mossy + LAKE.wobbly) {
        return "wobbly";
      }
    }
    return "plain";
  };

  /** How big: muddy and floating islands are small, and so is the one
   *  after a toadstool — the boosted jump has to carry right over it to
   *  the island beyond — and mossy ones never are. */
  const radiusFor = (kind: IslandKind, last: Island, step: number): number => {
    if (kind === "far") {
      return LAKE.bank;
    }
    if (kind === "toadstool" || step === LAKE.forkAt || step === join) {
      return LAKE.big;
    }
    if (kind === "mud") {
      return between(LAKE.small * 0.95, LAKE.small * 1.1);
    }
    if (kind === "wobbly") {
      return between(LAKE.small * 0.9, LAKE.small * 1.15);
    }
    if (kind === "moss") {
      // Never the smallest: with a slide to come, a small one is gone
      // from under the frog before it stops.
      return between(LAKE.small * 1.15, LAKE.big);
    }
    if (last.kind === "toadstool") {
      return between(LAKE.small, LAKE.small * 1.12);
    }
    return between(LAKE.small, LAKE.big);
  };

  /** The next island after `last`, `heading` on from it, as far out as a
   *  full jump from the worst spot on `last` still reaches. */
  const after = (
    last: Island,
    heading: number,
    step: number,
    way: Way,
  ): Island => {
    const kind = kindFor(step, last, way);
    const r = radiusFor(kind, last, step);
    const angle = Math.atan2(-Math.cos(heading), -Math.sin(heading));
    const shape = wobble();
    const {least, most} = gapFrom(last, angle);
    const edge = between(least + (most - least) * 0.3, most);
    const near = edgeAt(
      {x: 0, z: 0, r, kind, wobble: shape, step, next: []},
      angle + Math.PI,
    );
    const gap = edge + near;
    return {
      x: last.x - Math.sin(heading) * gap,
      z: last.z - Math.cos(heading) * gap,
      r,
      kind,
      wobble: shape,
      step,
      next: [],
    };
  };

  /** Something in the gap, sometimes: never out of the mud, where the jump
   *  is short and low and would miss it, off the bank or onto the far one. */
  const inTheGap = (last: Island, next: Island): void => {
    if (last.kind === "mud" || last.kind === "bank" || next.kind === "far") {
      return;
    }
    const heading = Math.atan2(-(next.x - last.x), -(next.z - last.z));
    const gap = Math.hypot(next.x - last.x, next.z - last.z);
    const mx = (last.x + next.x) / 2;
    const mz = (last.z + next.z) / 2;
    const apex = LAKE.top + apexOf(gap);
    const roll = rng();
    if (roll < LAKE.hoops) {
      hoops.push({x: mx, y: apex, z: mz, facing: heading});
    } else if (roll < LAKE.hoops + LAKE.flies) {
      // A little to one side of the line, so it is a thing you aim for and
      // not a thing you cannot help catching.
      const side = (rng() < 0.5 ? -1 : 1) * between(0.6, 1.3);
      swarms.push({
        x: mx + Math.cos(heading) * side,
        y: apex - between(0.2, 0.8),
        z: mz - Math.sin(heading) * side,
      });
    }
  };

  const link = (from: Island, to: Island): void => {
    to.next = [];
    islands.push(to);
    from.next.push(islands.length - 1);
    inTheGap(from, to);
  };

  let heading = 0;
  const wander = (): void => {
    heading += (rng() * 2 - 1) * LAKE.bends;
    heading = Math.max(-LAKE.wanders, Math.min(LAKE.wanders, heading));
  };

  // Across to where the ways part.
  for (let step = 1; step <= LAKE.forkAt; step++) {
    wander();
    link(
      islands[islands.length - 1],
      after(islands[islands.length - 1], heading, step, "one"),
    );
  }
  const fork = islands[islands.length - 1];

  // The two ways, out to either side and back, until both end in reach of
  // one island where they meet. Laid afresh until they do; the generator
  // is seeded, so it is the same lake every time all the same.
  for (let tries = 0; ; tries++) {
    if (tries > 400) {
      throw new Error("The two ways across never met.");
    }
    const ways: Array<Array<Island>> = [];
    for (const side of [1, -1]) {
      const way: Way = side > 0 ? "moss" : "wobbly";
      const laid: Array<Island> = [];
      let last = fork;
      for (let k = 1; k <= LAKE.branch; k++) {
        const out =
          side *
            LAKE.spread *
            Math.cos((Math.PI * LAKE.bows * (k - 0.5)) / LAKE.branch) +
          (rng() * 2 - 1) * LAKE.bends * 0.4;
        last = after(last, heading + out, LAKE.forkAt + k, way);
        laid.push(last);
      }
      ways.push(laid);
    }
    const ends = ways.map(w => w[w.length - 1]);
    const met = meeting(ends, join, between, wobble);
    if (!met) {
      continue;
    }
    const all = [...ways[0], ...ways[1], met];
    if (!clearOf(all, islands, ways)) {
      continue;
    }
    for (const way of ways) {
      let last = fork;
      for (const island of way) {
        link(last, island);
        last = island;
      }
    }
    islands.push(met);
    for (const end of ends) {
      end.next.push(islands.length - 1);
      inTheGap(end, met);
    }
    heading = Math.atan2(-(met.x - fork.x), -(met.z - fork.z));
    break;
  }

  // And on from where they meet to the far bank.
  for (let step = join + 1; step <= far; step++) {
    wander();
    const last = islands[islands.length - 1];
    link(last, after(last, heading, step, "one"));
  }
  return {islands, hoops, swarms, shore: shoreRound(islands, rng)};
}

/** Which way across an island is on: the one way, or one of the two it
 *  divides into. */
type Way = "one" | "moss" | "wobbly";

/** How far out from an island's middle, in the direction `angle`, the near
 *  edge of the next one may be: past `LAKE.apart` of open water, and short
 *  of where a full jump from the worst spot on it lands, a tenth short of
 *  its reach. That spot is `LAKE.settle` back from its middle; off the bank
 *  it is the edge, a stride in. */
function gapFrom(last: Island, angle: number): {least: number; most: number} {
  const lastEdge = edgeAt(last, angle);
  const reach = reachFrom(last.kind, false) * 0.9;
  const most =
    last.kind === "bank"
      ? lastEdge - 1.5 + reach
      : reach - last.r * 1.15 * LAKE.settle;
  return {least: lastEdge + LAKE.apart, most};
}

/** Whether `next` is where `gapFrom` lets it be from `last`. */
function inReach(last: Island, next: Island): boolean {
  const angle = Math.atan2(next.z - last.z, next.x - last.x);
  const {least, most} = gapFrom(last, angle);
  const edge =
    Math.hypot(next.x - last.x, next.z - last.z) -
    edgeAt(next, angle + Math.PI);
  return edge >= least && edge <= most;
}

/** An island both ends can reach, ahead of them and between them, or null
 *  if a few tries find none. */
function meeting(
  ends: Array<Island>,
  step: number,
  between: (lo: number, hi: number) => number,
  wobble: () => [number, number, number],
): Island | null {
  const [a, b] = ends;
  const mx = (a.x + b.x) / 2;
  const mz = (a.z + b.z) / 2;
  // Ahead: across the line between the two ends, the way away from the
  // near bank.
  let fx = -(b.z - a.z);
  let fz = b.x - a.x;
  if (fx * mx + fz * mz < 0) {
    fx = -fx;
    fz = -fz;
  }
  const f = Math.hypot(fx, fz) || 1;
  for (let k = 0; k < 60; k++) {
    const on = between(0, LAKE.big * 3);
    const off = between(-1.5, 1.5);
    const island: Island = {
      x: mx + (fx / f) * on + (-fz / f) * off,
      z: mz + (fz / f) * on + (fx / f) * off,
      r: LAKE.big,
      kind: "plain",
      wobble: wobble(),
      step,
      next: [],
    };
    if (inReach(a, island) && inReach(b, island)) {
      return island;
    }
  }
  return null;
}

/** Whether the new islands keep their distance: `LAKE.apart` of water from
 *  every island already laid and from each other, and `LAKE.waysApart`
 *  between the two ways, so they read as two ways and not one wide one. */
function clearOf(
  laid: Array<Island>,
  before: Array<Island>,
  ways: Array<Array<Island>>,
): boolean {
  const water = (p: Island, q: Island): number => {
    const a = Math.atan2(q.z - p.z, q.x - p.x);
    return (
      Math.hypot(p.x - q.x, p.z - q.z) - edgeAt(p, a) - edgeAt(q, a + Math.PI)
    );
  };
  for (const [i, p] of laid.entries()) {
    // Not the fork: the first of each way is meant to be near it.
    for (const q of before.slice(0, -1)) {
      if (water(p, q) < LAKE.apart) {
        return false;
      }
    }
    for (const q of laid.slice(i + 1)) {
      if (water(p, q) < LAKE.apart) {
        return false;
      }
    }
  }
  for (const p of ways[0]) {
    for (const q of ways[1]) {
      if (water(p, q) < LAKE.waysApart) {
        return false;
      }
    }
  }
  return true;
}

/**
 * The shore: an uneven circle round the islands, with the two banks on it.
 *
 * Its middle is halfway between the banks, and on the whole it reaches as
 * far as they are — they sit on the shore, half in the lake, where the frog
 * starts and where it finishes. Round that, a few slow waves in and out so
 * it is no circle, and then pushed out wherever an island would be too near
 * it, so every island has `SHORE.room` of open water beyond it and none is
 * ever half on the land. Smoothed last, so the pushing out leaves bays and
 * not corners.
 */
function shoreRound(islands: Array<Island>, rng: () => number): Shore {
  const near = islands[0];
  const far = islands[islands.length - 1];
  const x = (near.x + far.x) / 2;
  const z = (near.z + far.z) / 2;
  const base = Math.hypot(near.x - x, near.z - z);
  const n = SHORE.samples;
  const waves = [rng() * 6.28, rng() * 6.28, rng() * 6.28];
  const angleOf = (i: number): number => (i / n) * Math.PI * 2;
  const gap = (a: number, b: number): number =>
    Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const reach: Array<number> = [];
  for (let i = 0; i < n; i++) {
    const a = angleOf(i);
    reach.push(
      base *
        (1 +
          SHORE.wanders *
            (0.6 * Math.sin(2 * a + waves[0]) +
              0.3 * Math.sin(3 * a + waves[1]) +
              0.15 * Math.sin(7 * a + waves[2]))),
    );
  }
  // The banks on the shore: the reach comes to them in a short way round.
  for (const bank of [near, far]) {
    const a = Math.atan2(bank.z - z, bank.x - x);
    const d = Math.hypot(bank.x - x, bank.z - z);
    for (let i = 0; i < n; i++) {
      const w = Math.exp(-((gap(angleOf(i), a) / 0.2) ** 2));
      reach[i] = reach[i] * (1 - w) + d * w;
    }
  }
  const smooth = (): void => {
    const was = reach.slice();
    for (let i = 0; i < n; i++) {
      reach[i] = (was[(i + n - 1) % n] + 2 * was[i] + was[(i + 1) % n]) / 4;
    }
  };
  for (let pass = 0; pass < 3; pass++) {
    // Never nearer an island than `room`: every way round an island, the
    // shore is at least that far past it.
    for (const island of islands.slice(1, -1)) {
      const a = Math.atan2(island.z - z, island.x - x);
      const d = Math.hypot(island.x - x, island.z - z);
      const need = d + island.r * 1.2 + SHORE.room;
      for (let i = 0; i < n; i++) {
        const off = gap(angleOf(i), a);
        if (off < Math.PI / 2) {
          reach[i] = Math.max(reach[i], need * Math.cos(off) ** 0.5);
        }
      }
    }
    smooth();
  }
  return {x, z, reach};
}
