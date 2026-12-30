import {ERRAND, PERSON, ROAD_GRAPH} from "../config";
import {alongWay} from "./roadGraph";
import type {RoadGraph} from "./roadGraph";

// Finding the way somewhere on foot: round the houses, up the steps, along
// the pier and over the bridge, and never through a wall or the water.
//
// The ground is felt out in squares as they are needed, as there is far too
// much of the town to look over all of it beforehand. It is done a little at
// a time, so that a long way round does not stop the picture.

export interface Spot {
  x: number;
  z: number;
  /** The height of the ground there. */
  y: number;
}

/** Where somebody would stand if they came to a place from a height of `from`:
 *  just there, or a little to one side if a wall is too close; or null if
 *  there is no room for them, or only water. */
export type Walk = (x: number, z: number, from: number) => Spot | null;

/** How many times further than it is a place seems, for what is underfoot. */
export type Rough = (x: number, z: number, y: number) => number;

/** How many metres further it seems from one place to the next to it, for a
 *  low wall that has to be jumped; or Infinity if there is no way between. A
 *  wall may be no more than a line, with room to stand on both sides of it. */
export type Open = (a: Spot, b: Spot) => number;

/** Whether whoever is there is in the water. */
export const afloat = ({y}: Spot): boolean => y < -0.3;

const AROUND = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** Squares across the whole map, so that one number names each. */
const WIDE = 16384;

/** One end's search: what it has reached, and what it is to look at next,
 *  the most hopeful first. */
class Search {
  readonly cost: Array<number> = [];
  readonly from: Array<number> = [];
  readonly spots: Array<Spot> = [];
  /** Which square each is, as they do not all stand in the middle of it. */
  private readonly square: Array<readonly [number, number]> = [];
  /** How much further than it is each square seems, for the grass. */
  private readonly drag: Array<number> = [];
  private readonly at = new Map<number, number>();
  private readonly shut: Array<boolean> = [];
  private readonly heap: Array<number> = [];
  private readonly hope: Array<number> = [];

  constructor(
    origin: Spot,
    private readonly goal: Spot,
    private readonly walk: Walk,
    private readonly rough: Rough,
    private readonly open: Open,
    private readonly longest: number,
  ) {
    const {cell} = ERRAND;
    this.reach(
      Math.round(origin.x / cell),
      Math.round(origin.z / cell),
      origin,
      0,
      -1,
      1,
    );
  }

  /** Looks at one more square. Its number; -1 if there are no more. */
  next(): number {
    let n = -1;
    do {
      n = this.pop();
      if (n < 0) {
        return -1;
      }
    } while (this.shut[n]);
    this.shut[n] = true;
    const here = this.spots[n];
    const {cell} = ERRAND;
    const [i, j] = this.square[n];
    for (const [di, dj] of AROUND) {
      const known = this.at.get(this.key(i + di, j + dj));
      if (known === -1 || (known !== undefined && this.shut[known])) {
        continue;
      }
      const there =
        known === undefined
          ? this.walk((i + di) * cell, (j + dj) * cell, here.y)
          : this.spots[known];
      if (there === null) {
        this.at.set(this.key(i + di, j + dj), -1);
        continue;
      }
      const dx = there.x - here.x;
      const dz = there.z - here.z;
      const long = Math.sqrt(dx * dx + dz * dz);
      // In and out of the water, up the side of a quay.
      const most =
        afloat(here) || afloat(there)
          ? PERSON.climbOut
          : ERRAND.steepest * Math.max(cell, long);
      if (long > ERRAND.widest || Math.abs(there.y - here.y) > most) {
        // Too much of a step from here, or on the other side of a wall. There
        // may be another way to it.
        continue;
      }
      const toll = this.open(here, there);
      if (toll === Infinity) {
        continue;
      }
      const drag =
        known === undefined
          ? this.rough(there.x, there.z, there.y)
          : this.drag[known];
      const cost = this.cost[n] + long * drag + toll;
      if (known === undefined || cost < this.cost[known]) {
        this.reach(i + di, j + dj, there, cost, n, drag);
      }
    }
    return n;
  }

  /** The number here of a square the other search has been through, if this
   *  has as well and they mean the same floor of it; or -1. */
  meets(other: Search, n: number): number {
    const [i, j] = other.square[n];
    const here = this.at.get(this.key(i, j)) ?? -1;
    return here >= 0 &&
      this.shut[here] &&
      Math.abs(this.spots[here].y - other.spots[n].y) < 0.5
      ? here
      : -1;
  }

  /** The squares from where this began to one of them. */
  trail(n: number): Array<Spot> {
    const way: Array<Spot> = [];
    for (let k = n; k >= 0; k = this.from[k]) {
      way.push(this.spots[k]);
    }
    return way.reverse();
  }

  private key(i: number, j: number): number {
    return (i + WIDE / 2) * WIDE + j + WIDE / 2;
  }

  private reach(
    i: number,
    j: number,
    spot: Spot,
    cost: number,
    from: number,
    drag: number,
  ): void {
    const left = Math.sqrt(
      (spot.x - this.goal.x) ** 2 + (spot.z - this.goal.z) ** 2,
    );
    if (cost + left > this.longest) {
      return;
    }
    const n = this.spots.length;
    this.spots.push(spot);
    this.square.push([i, j]);
    this.drag.push(drag);
    this.cost.push(cost);
    this.from.push(from);
    this.shut.push(false);
    this.hope.push(cost + left * ERRAND.eager);
    this.at.set(this.key(i, j), n);
    // Up the heap to its place.
    const {heap, hope} = this;
    let k = heap.push(n) - 1;
    while (k > 0) {
      const up = (k - 1) >> 1;
      if (hope[heap[up]] <= hope[n]) {
        break;
      }
      heap[k] = heap[up];
      k = up;
    }
    heap[k] = n;
  }

  private pop(): number {
    const {heap, hope} = this;
    const top = heap[0] ?? -1;
    const last = heap.pop();
    if (last === undefined || heap.length === 0) {
      return top;
    }
    let k = 0;
    for (;;) {
      let down = 2 * k + 1;
      if (down >= heap.length) {
        break;
      }
      if (down + 1 < heap.length && hope[heap[down + 1]] < hope[heap[down]]) {
        down++;
      }
      if (hope[heap[down]] >= hope[last]) {
        break;
      }
      heap[k] = heap[down];
      k = down;
    }
    heap[k] = last;
    return top;
  }
}

/**
 * Looks for a way from one place to another. Each `next()` is a little more
 * of it; it ends with the corners of the way there, or null if there is none
 * that is not absurdly long.
 */
export function* findRoute(
  from: Spot,
  to: Spot,
  walk: Walk,
  rough: Rough,
  open: Open,
  more: number = ERRAND.detourMore,
): Generator<undefined, Array<Spot> | null> {
  const straight = Math.hypot(to.x - from.x, to.z - from.z);
  const longest = straight * ERRAND.detour + more;
  // From both ends at once, until they meet. Round a harbour that is a small
  // part of the looking; and somewhere shut in, like a walled yard, is soon
  // seen to be from inside it.
  const out = new Search(from, to, walk, rough, open, longest);
  const back = new Search(to, from, walk, rough, open, longest);
  for (let n = 0; n < ERRAND.most; n++) {
    const a = out.next();
    const b = back.next();
    if (a < 0 || b < 0) {
      // One of them has been everywhere it can: the other is not there.
      return null;
    }
    let [p, q] = [a, back.meets(out, a)];
    if (q < 0) {
      [p, q] = [out.meets(back, b), b];
    }
    if (p >= 0) {
      const way = [...out.trail(p), ...back.trail(q).reverse()];
      return straighten(way, walk, rough, open);
    }
    if (n % 12 === 11) {
      yield;
    }
  }
  return null;
}

/**
 * The same, but it hands over the way a stretch at a time, so that they can be
 * off along the first of it while the rest is looked for. Each `next()` is a
 * stretch, or nothing yet; and it ends with whether it got all the way there.
 *
 * For somewhere far off the roads to take are found first, on the graph of
 * them, which is a moment's work. That only says roughly where to go: the map
 * has gates and walls missing, and nobody runs along the white line. So each
 * stretch of it is felt out like any short trip.
 *
 * Anybody who can fly is better off doing that than going miles round the
 * harbour. For the rest, and for a horse, it is the long way or a swim: a metre
 * of `water` counts as `swim` metres of road, and whichever is the quicker is
 * what they do.
 */
export function* longRoute(
  from: Spot,
  to: Spot,
  graph: RoadGraph | null,
  walk: Walk,
  rough: Rough,
  open: Open,
  water: {swim: number; walk: Walk; rough: Rough} | null,
): Generator<Array<Spot> | undefined, boolean> {
  const G = ROAD_GRAPH;
  const shut = new Set<number>();
  let here = from;
  // From here to the end, on foot or through the water if it is in that.
  const direct = (): ReturnType<typeof findRoute> => {
    const wet = water && (afloat(here) || afloat(to)) ? water : null;
    return findRoute(here, to, wet?.walk ?? walk, wet?.rough ?? rough, open);
  };
  for (let again = 0; graph && again < G.tries; again++) {
    const straight = Math.hypot(to.x - here.x, to.z - here.z);
    if (!water && straight < G.from) {
      break;
    }
    const roads = graph.between(here, to, shut, water?.swim);
    if (!roads || (!water && roads.long > straight * G.detour + G.detourMore)) {
      break;
    }
    if (straight < G.from && !roads.links.some(l => graph.wet(l))) {
      // Near, and no swim is any quicker: there may be a short cut.
      const near = yield* direct();
      if (near) {
        yield near;
        return true;
      }
    }
    let d = 0;
    let blocked = -1;
    while (blocked < 0 && roads.long - d > G.leg + 15) {
      const long = d === 0 ? G.first : G.leg;
      const wet =
        water &&
        roads.links.some(
          (l, k) =>
            graph.wet(l) &&
            roads.at[k] > d - 1 &&
            (roads.at[k - 1] ?? 0) < d + long + 14,
        );
      const go = wet ? water : {walk, rough};
      let aim: Spot | null = null;
      let at = d;
      // Not just there if that is somebody's wall: a little further on, or a
      // little short of it.
      for (const by of [0, 4, -4, 8, -8, 13]) {
        const p = alongWay(roads, d + long + by);
        // A bridge may be well over the ground here; but an arch over the
        // road, or a roof, is only looked for if there is nothing below.
        aim = go.walk(p.x, p.z, here.y + 2) ?? go.walk(p.x, p.z, here.y + 12);
        if (aim) {
          at = d + long + by;
          break;
        }
      }
      const next = aim
        ? yield* findRoute(
            here,
            aim,
            go.walk,
            go.rough,
            open,
            d === 0 || wet ? undefined : G.legMore,
          )
        : null;
      if (next) {
        d = at;
        here = next[next.length - 1];
        yield next;
      } else {
        blocked = alongWay(roads, d + long).link;
      }
    }
    if (blocked < 0) {
      break;
    }
    shut.add(blocked);
  }
  const rest = yield* direct();
  if (rest) {
    yield rest;
  }
  return rest !== null;
}

/** Whether they could go straight from one spot to another. */
function straightTo(
  a: Spot,
  b: Spot,
  walk: Walk,
  rough: Rough,
  open: Open,
): boolean {
  const long = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.ceil(long / (ERRAND.cell * 0.6));
  // Nobody cuts across the grass from one pavement to another, or through a
  // hedge from the grass.
  const most = Math.max(rough(a.x, a.z, a.y), rough(b.x, b.z, b.y));
  let last = a;
  let y = a.y;
  for (let k = 1; k <= steps; k++) {
    const x = a.x + ((b.x - a.x) * k) / steps;
    const z = a.z + ((b.z - a.z) * k) / steps;
    const next = walk(x, z, y);
    if (
      next === null ||
      // Pushed aside there: it is not a straight line.
      Math.abs(next.x - x) + Math.abs(next.z - z) > ERRAND.brush ||
      Math.abs(next.y - y) > ERRAND.steepest * ERRAND.cell ||
      rough(x, z, next.y) > most ||
      open(last, next) > 0
    ) {
      return false;
    }
    y = next.y;
    last = next;
  }
  return Math.abs(y - b.y) < 0.8;
}

/** Only the corners, or they would run in zigzags from square to square. */
function straighten(
  way: Array<Spot>,
  walk: Walk,
  rough: Rough,
  open: Open,
): Array<Spot> {
  const corners = [way[0]];
  let k = 0;
  while (k < way.length - 1) {
    let far = k + 1;
    for (let n = Math.min(way.length - 1, k + ERRAND.sight); n > far; n -= 3) {
      if (straightTo(way[k], way[n], walk, rough, open)) {
        far = n;
      }
    }
    corners.push(way[far]);
    k = far;
  }
  return corners;
}
