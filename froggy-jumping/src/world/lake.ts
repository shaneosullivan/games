import {JUMP, LAKE, SHORE, TOADSTOOL} from "../config";

/**
 * Where everything in the lake is: the islands across it, and the hoops and
 * the flies in the gaps between them.
 *
 * Data only — the meshes are made from it elsewhere — and laid out from a
 * seed, so the lake is the same lake every time and every island is placed
 * where the island before it can reach it.
 */

export type IslandKind = "bank" | "plain" | "mud" | "toadstool" | "far";

export interface Island {
  x: number;
  z: number;
  /** Its radius, before the wobble of its edge. */
  r: number;
  kind: IslandKind;
  /** The wobble of its edge: three waves round it, so no two are round and
   *  the edge the frog lands inside is the edge that is drawn. */
  wobble: [number, number, number];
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
    {x: 0, z: 0, r: LAKE.bank, kind: "bank", wobble: wobble()},
  ];
  const hoops: Array<Hoop> = [];
  const swarms: Array<Swarm> = [];
  let heading = 0;
  for (let i = 1; i <= LAKE.islands + 1; i++) {
    const last = islands[i - 1];
    const far = i === LAKE.islands + 1;
    let kind: IslandKind = "plain";
    if (far) {
      kind = "far";
    } else if (i % LAKE.toadstoolEvery === LAKE.toadstoolEvery / 2) {
      kind = "toadstool";
    } else if (last.kind !== "mud" && rng() < LAKE.muddy) {
      kind = "mud";
    }
    // Muddy islands are small, and so is the one after a toadstool: the
    // boosted jump has to carry right over it to the island beyond.
    const r = far
      ? LAKE.bank
      : kind === "toadstool"
        ? LAKE.big
        : kind === "mud"
          ? between(LAKE.small * 0.95, LAKE.small * 1.1)
          : last.kind === "toadstool"
            ? between(LAKE.small, LAKE.small * 1.12)
            : between(LAKE.small, LAKE.big);
    heading += (rng() * 2 - 1) * LAKE.bends;
    heading = Math.max(-LAKE.wanders, Math.min(LAKE.wanders, heading));
    const way = Math.atan2(-Math.cos(heading), -Math.sin(heading));
    const shape = wobble();

    // How far out from the last island's middle the near edge of this one
    // is, worked out from the worst case rather than hoped for: the frog
    // standing as far back as it ever settles on the last island, and a
    // full jump from there still landing a tenth short of its reach. Off
    // the bank it starts at the edge, a stride in.
    const lastEdge = edgeAt(last, way);
    const reach = reachFrom(last.kind, false) * 0.9;
    const most =
      last.kind === "bank"
        ? lastEdge - 1.5 + reach
        : reach - last.r * 1.15 * LAKE.settle;
    const least = lastEdge + LAKE.apart;
    const edge = between(least + (most - least) * 0.3, most);
    const near = edgeAt({x: 0, z: 0, r, kind, wobble: shape}, way + Math.PI);
    const gap = edge + near;
    const x = last.x - Math.sin(heading) * gap;
    const z = last.z - Math.cos(heading) * gap;
    islands.push({x, z, r, kind, wobble: shape});

    // Something in the gap, sometimes: never out of the mud, where the jump
    // is short and low and would miss it, and never onto the far bank.
    if (last.kind === "mud" || far || last.kind === "bank") {
      continue;
    }
    const mx = (last.x + x) / 2;
    const mz = (last.z + z) / 2;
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
  }
  return {islands, hoops, swarms, shore: shoreRound(islands, rng)};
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
