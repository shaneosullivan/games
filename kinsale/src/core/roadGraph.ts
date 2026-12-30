import {ROAD_GRAPH} from "../config";
import type {Shapes} from "../world/mapData";

// Every road, lane, path and flight of steps as a graph: the junctions, and
// the links between them with their lengths. Going a long way, the roads to
// take are found on this in well under a millisecond, and only then is the
// ground felt out, a stretch at a time: see `longRoute` in core/route.ts.
//
// The graph is quicker made than fetched, so only the short cuts across open
// ground are in the bake: see world/shortCuts.ts.

/** A short cut from one junction to another, by their places in `nodes`; and
 *  whether it is a swim. */
export type Cut = [number, number, boolean];

/** A road from one junction to the next, with no other joining it between. */
interface Link {
  a: number;
  b: number;
  /** x and z of each of its points, and how far along each is. */
  line: Array<number>;
  at: Array<number>;
  long: number;
  /** How many times further than it is it seems. */
  drag: number;
  /** Over the water. How much further that seems is for whoever asks. */
  wet: boolean;
}

/** Where somebody could get on to a link. */
interface Entry {
  link: number;
  /** How far along it, and how far away. */
  along: number;
  off: number;
}

/** The way along the roads: its points, how far along each is, and which link
 *  each was on. */
export interface RoadWay {
  line: Array<{x: number; z: number}>;
  at: Array<number>;
  links: Array<number>;
  long: number;
}

export class RoadGraph {
  private readonly links: Array<Link> = [];
  readonly nodes: Array<{x: number; z: number; links: Array<number>}> = [];
  /** Which pieces of which links are in each square of the map. */
  private readonly bins = new Map<number, Array<number>>();

  constructor(roads: Shapes, cuts: ReadonlyArray<Cut>) {
    const {kind} = roads.meta;
    // Two roads meet where they share a point of the map; a bridge and the
    // road under it cross and do not.
    const uses = new Map<string, number>();
    const name = (k: number): string =>
      `${Math.round(roads.coords[k * 2] * 10)},${Math.round(roads.coords[k * 2 + 1] * 10)}`;
    for (let i = 0; i < roads.count; i++) {
      const [from, to] = [roads.starts[i], roads.starts[i] + roads.counts[i]];
      for (let k = from; k < to; k++) {
        const end = k === from || k === to - 1;
        uses.set(name(k), (uses.get(name(k)) ?? 0) + (end ? 2 : 1));
      }
    }
    const nodes = new Map<string, number>();
    const node = (k: number): number => {
      let n = nodes.get(name(k));
      if (n === undefined) {
        n = this.nodes.length;
        nodes.set(name(k), n);
        const [x, z] = [roads.coords[k * 2], roads.coords[k * 2 + 1]];
        this.nodes.push({x, z, links: []});
      }
      return n;
    };
    for (let i = 0; i < roads.count; i++) {
      const [from, to] = [roads.starts[i], roads.starts[i] + roads.counts[i]];
      const drag = ROAD_GRAPH.drag[kind[i]] ?? 1;
      let a = node(from);
      let line = [roads.coords[from * 2], roads.coords[from * 2 + 1]];
      let long = 0;
      for (let k = from + 1; k < to; k++) {
        const [px, pz] = line.slice(-2);
        const [x, z] = [roads.coords[k * 2], roads.coords[k * 2 + 1]];
        const d = Math.sqrt((x - px) ** 2 + (z - pz) ** 2);
        // A long road has places along it to turn off into a field.
        const parts = Math.max(1, Math.round((long + d) / ROAD_GRAPH.every));
        for (let n = 1; n < parts; n++) {
          const t = ((n * (long + d)) / parts - long) / d;
          if (t > 0 && t < 1) {
            const [sx, sz] = [px + (x - px) * t, pz + (z - pz) * t];
            const b = this.nodes.push({x: sx, z: sz, links: []}) - 1;
            this.link(a, b, [...line, sx, sz], drag);
            a = b;
            line = [sx, sz];
          }
        }
        long = Math.sqrt((x - line[0]) ** 2 + (z - line[1]) ** 2);
        line.push(x, z);
        if ((uses.get(name(k)) ?? 0) > 1) {
          const b = node(k);
          this.link(a, b, line, drag);
          a = b;
          line = [x, z];
          long = 0;
        }
      }
    }
    for (const [a, b, wet] of cuts) {
      this.cut(a, b, wet);
    }
  }

  /** Adds the way straight across from one junction to another. */
  cut(a: number, b: number, wet = false): void {
    const [p, q] = [this.nodes[a], this.nodes[b]];
    this.link(a, b, [p.x, p.z, q.x, q.z], ROAD_GRAPH.across, wet);
  }

  /** Whether a link is a swim. */
  wet(link: number): boolean {
    return this.links[link]?.wet ?? false;
  }

  /** Whether one junction can be got to from another in no more than so many
   *  metres, with each of a swim counted as so many. */
  within(a: number, b: number, most: number, swim = 1): boolean {
    const {nodes, links} = this;
    const goal = nodes[b];
    const cost = new Map<number, number>([[a, 0]]);
    const heap: Array<[number, number]> = [[0, a]];
    for (let top = pop(heap); top; top = pop(heap)) {
      const n = top[1];
      if (n === b) {
        return true;
      }
      const here = cost.get(n) ?? 0;
      for (const l of nodes[n].links) {
        const other = links[l].a === n ? links[l].b : links[l].a;
        const d = here + links[l].long * (links[l].wet ? swim : 1);
        const [dx, dz] = [nodes[other].x - goal.x, nodes[other].z - goal.z];
        const whole = d + Math.sqrt(dx * dx + dz * dz);
        if (whole <= most && d < (cost.get(other) ?? Infinity)) {
          cost.set(other, d);
          push(heap, [whole, other]);
        }
      }
    }
    return false;
  }

  get size(): {junctions: number; links: number} {
    return {junctions: this.nodes.length, links: this.links.length};
  }

  private link(
    a: number,
    b: number,
    line: Array<number>,
    drag: number,
    wet = false,
  ): void {
    const at = [0];
    const {bin} = ROAD_GRAPH;
    const n = this.links.length;
    for (let k = 2; k < line.length; k += 2) {
      const dx = line[k] - line[k - 2];
      const dz = line[k + 1] - line[k - 1];
      at.push(at[at.length - 1] + Math.sqrt(dx * dx + dz * dz));
      const [x0, x1] = [line[k - 2], line[k]].map(v => Math.floor(v / bin));
      const [z0, z1] = [line[k - 1], line[k + 1]].map(v => Math.floor(v / bin));
      for (let i = Math.min(x0, x1); i <= Math.max(x0, x1); i++) {
        for (let j = Math.min(z0, z1); j <= Math.max(z0, z1); j++) {
          const key = this.key(i, j);
          const list = this.bins.get(key) ?? [];
          if (list[list.length - 1] !== n) {
            list.push(n);
          }
          this.bins.set(key, list);
        }
      }
    }
    const long = at[at.length - 1];
    if (long < 0.05) {
      return;
    }
    this.links.push({a, b, line, at, long, drag, wet});
    this.nodes[a].links.push(n);
    this.nodes[b].links.push(n);
  }

  private key(i: number, j: number): number {
    return (i + 4096) * 8192 + j + 4096;
  }

  /** The roads near a place, and where on each is nearest to it. */
  private near(x: number, z: number, shut: ReadonlySet<number>): Array<Entry> {
    const {bin, reach, spare, entries} = ROAD_GRAPH;
    const found = new Map<number, Entry>();
    const [ci, cj] = [Math.floor(x / bin), Math.floor(z / bin)];
    const r = Math.ceil(reach / bin);
    for (let i = ci - r; i <= ci + r; i++) {
      for (let j = cj - r; j <= cj + r; j++) {
        for (const n of this.bins.get(this.key(i, j)) ?? []) {
          // Nobody gets on to a swim halfway: they come to it by the road.
          if (!found.has(n) && !shut.has(n) && !this.links[n].wet) {
            found.set(n, this.nearest(n, x, z));
          }
        }
      }
    }
    const all = [...found.values()].sort((p, q) => p.off - q.off);
    const most = Math.min(reach, (all[0]?.off ?? 0) + spare);
    return all.filter(e => e.off <= most).slice(0, entries);
  }

  private nearest(link: number, x: number, z: number): Entry {
    const {line, at} = this.links[link];
    let best = Infinity;
    let along = 0;
    for (let k = 0; k + 3 < line.length; k += 2) {
      const dx = line[k + 2] - line[k];
      const dz = line[k + 3] - line[k + 1];
      const t = Math.min(
        1,
        Math.max(
          0,
          ((x - line[k]) * dx + (z - line[k + 1]) * dz) /
            (dx * dx + dz * dz || 1),
        ),
      );
      const ex = line[k] + dx * t - x;
      const ez = line[k + 1] + dz * t - z;
      const d = ex * ex + ez * ez;
      if (d < best) {
        best = d;
        along = at[k / 2] + (at[k / 2 + 1] - at[k / 2]) * t;
      }
    }
    return {link, along, off: Math.sqrt(best)};
  }

  /** The shortest way by road from near one place to near another, keeping off
   *  the links that are `shut`; or null if there is none. Every metre of a swim
   *  seems like `swim` of road; with Infinity they do not swim at all. */
  between(
    from: {x: number; z: number},
    to: {x: number; z: number},
    shut: ReadonlySet<number>,
    swim = Infinity,
  ): RoadWay | null {
    const {astray} = ROAD_GRAPH;
    const starts = this.near(from.x, from.z, shut);
    const ends = this.near(to.x, to.z, shut);
    const {nodes, links} = this;
    const cost = new Map<number, number>();
    const by = new Map<number, {link: number; from: number}>();
    const begun = new Map<number, Entry>();
    const done = new Set<number>();
    const heap: Array<[number, number]> = [];
    const left = (n: number): number => {
      const [dx, dz] = [nodes[n].x - to.x, nodes[n].z - to.z];
      return Math.sqrt(dx * dx + dz * dz);
    };
    const offer = (n: number, c: number): boolean => {
      if (c >= (cost.get(n) ?? Infinity)) {
        return false;
      }
      cost.set(n, c);
      push(heap, [c + left(n), n]);
      return true;
    };
    for (const e of starts) {
      const {a, b, long, drag} = links[e.link];
      for (const [n, d] of [
        [a, e.along],
        [b, long - e.along],
      ]) {
        if (offer(n, e.off * astray + d * drag)) {
          begun.set(n, e);
          by.delete(n);
        }
      }
    }
    // What it comes to from each end of the links by the place itself.
    let best = Infinity;
    let last: {entry: Entry; node: number; start: Entry | null} | null = null;
    const closing = new Map<number, Array<[Entry, number]>>();
    for (const e of ends) {
      const {a, b, long, drag} = links[e.link];
      for (const [n, d] of [
        [a, e.along],
        [b, long - e.along],
      ]) {
        const list = closing.get(n) ?? [];
        list.push([e, d * drag + e.off * astray]);
        closing.set(n, list);
      }
      for (const s of starts) {
        const d = Math.abs(s.along - e.along) * drag;
        const whole = (s.off + e.off) * astray + d;
        if (s.link === e.link && whole < best) {
          best = whole;
          last = {entry: e, node: -1, start: s};
        }
      }
    }
    for (;;) {
      const top = pop(heap);
      if (!top || top[0] >= best) {
        break;
      }
      const n = top[1];
      if (done.has(n)) {
        continue;
      }
      done.add(n);
      const here = cost.get(n) ?? 0;
      for (const [entry, more] of closing.get(n) ?? []) {
        if (here + more < best) {
          best = here + more;
          last = {entry, node: n, start: null};
        }
      }
      for (const l of nodes[n].links) {
        const {a, b, long, wet} = links[l];
        const drag = wet ? swim : links[l].drag;
        const other = a === n ? b : a;
        if (
          !shut.has(l) &&
          !done.has(other) &&
          offer(other, here + long * drag)
        ) {
          by.set(other, {link: l, from: n});
        }
      }
    }
    if (!last) {
      return null;
    }

    // Back along it from the end, and then put the right way round.
    const way: RoadWay = {line: [], at: [], links: [], long: 0};
    const pieces: Array<[number, number, number]> = [];
    const {entry, start} = last;
    if (start) {
      pieces.push([entry.link, start.along, entry.along]);
    } else {
      let n = last.node;
      const ending = links[entry.link];
      pieces.push([entry.link, ending.a === n ? 0 : ending.long, entry.along]);
      for (let step = by.get(n); step; step = by.get(n)) {
        const l = links[step.link];
        pieces.push(
          l.b === n ? [step.link, 0, l.long] : [step.link, l.long, 0],
        );
        n = step.from;
      }
      const first = begun.get(n);
      if (first) {
        const l = links[first.link];
        pieces.push([first.link, first.along, l.a === n ? 0 : l.long]);
      }
      pieces.reverse();
    }
    for (const [link, s, e] of pieces) {
      this.lay(way, link, s, e);
    }
    return way;
  }

  /** Adds a part of a link to a way, from so far along it to so far. */
  private lay(way: RoadWay, link: number, from: number, to: number): void {
    const {line, at} = this.links[link];
    const add = (x: number, z: number): void => {
      const p = way.line[way.line.length - 1];
      if (p) {
        way.long += Math.sqrt((x - p.x) ** 2 + (z - p.z) ** 2);
      }
      way.line.push({x, z});
      way.at.push(way.long);
      way.links.push(link);
    };
    const spot = (d: number): void => {
      let k = 0;
      while (k + 2 < at.length && at[k + 1] < d) {
        k++;
      }
      const t = (d - at[k]) / (at[k + 1] - at[k] || 1);
      add(
        line[k * 2] + (line[k * 2 + 2] - line[k * 2]) * t,
        line[k * 2 + 1] + (line[k * 2 + 3] - line[k * 2 + 1]) * t,
      );
    };
    spot(from);
    const forward = to >= from;
    for (let n = 0; n < at.length; n++) {
      const k = forward ? n : at.length - 1 - n;
      if (at[k] > Math.min(from, to) && at[k] < Math.max(from, to)) {
        add(line[k * 2], line[k * 2 + 1]);
      }
    }
    spot(to);
  }
}

/** A spot so far along a way, and the link it is on. */
export function alongWay(
  way: RoadWay,
  d: number,
): {x: number; z: number; link: number} {
  let k = 0;
  while (k + 2 < way.at.length && way.at[k + 1] < d) {
    k++;
  }
  const [p, q] = [way.line[k], way.line[k + 1] ?? way.line[k]];
  const long = (way.at[k + 1] ?? way.at[k]) - way.at[k];
  const t = long > 0 ? Math.min(1, (d - way.at[k]) / long) : 0;
  return {
    x: p.x + (q.x - p.x) * t,
    z: p.z + (q.z - p.z) * t,
    link: way.links[k + 1] ?? way.links[k],
  };
}

function push(heap: Array<[number, number]>, item: [number, number]): void {
  let k = heap.push(item) - 1;
  while (k > 0) {
    const up = (k - 1) >> 1;
    if (heap[up][0] <= item[0]) {
      break;
    }
    heap[k] = heap[up];
    k = up;
  }
  heap[k] = item;
}

function pop(heap: Array<[number, number]>): [number, number] | null {
  const top = heap[0];
  const last = heap.pop();
  if (!last || heap.length === 0) {
    return top ?? null;
  }
  let k = 0;
  for (;;) {
    let down = 2 * k + 1;
    if (down >= heap.length) {
      break;
    }
    if (down + 1 < heap.length && heap[down + 1][0] < heap[down][0]) {
      down++;
    }
    if (heap[down][0] >= last[0]) {
      break;
    }
    heap[k] = heap[down];
    k = down;
  }
  heap[k] = last;
  return top;
}
