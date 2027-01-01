// The reading side of tools/build-map.mjs: the shape of the ground and every
// outline on it, in metres, with +x east and +z SOUTH of the middle of town.
import {ringDistance} from "./ring";
import {centreStreets} from "./wallToWall";

export interface Grid {
  x0: number;
  z0: number;
  cell: number;
  width: number;
  height: number;
  /** Metres above the sea at each post, row by row from the north-west. */
  h: Float32Array;
}

/** A bundle of outlines: `counts[i]` points each, end to end in `coords`. */
export interface Shapes {
  count: number;
  counts: Uint16Array;
  /** Where each outline starts in `coords`, in points. */
  starts: Uint32Array;
  /** x, z pairs in metres. */
  coords: Float32Array;
  meta: Record<string, Uint16Array>;
}

export interface Landmark {
  name: string;
  kind: string;
  ring: Array<[number, number]>;
}

export interface Place {
  name: string;
  kind: string;
  x: number;
  z: number;
}

/** What somebody standing in the street saw of one building. Every part is
 *  optional: what could not be seen is left to the general rules. */
export interface Survey {
  /** Floors from the street to the eaves, ground floor included. */
  storeys?: number;
  /** Rooms in the roof, with dormers. */
  attic?: boolean;
  /** Windows across an upper floor of the front. */
  bays?: number;
  /** The door and windows of its ground floor, where they are not under those
   *  above: a letter for each from the left, "d" or "w". */
  below?: string;
  /** Colours are "#rrggbb". */
  wall?: string;
  finish?: string;
  trim?: string;
  /** The top floor's walls, where they are not like those below. */
  top?: string;
  /** Stands on posts, open underneath. Counts as a storey. */
  stilts?: boolean;
  balconies?: boolean;
  upper?: string;
  roof?: string;
  roofColour?: string;
  ground?: string;
  /** The shopfront's own colour, and the name over it. */
  front?: string;
  sign?: string;
  signText?: string;
  door?: string;
  /** Walls this high from floor to eaves, metres, whatever the storeys. */
  height?: number;
  /** Rise of the roof over half its width. */
  pitch?: number;
  chimneys?: boolean;
  /** The ground floor's walls, where they are not like those above. */
  lower?: string;
  lowerFinish?: string;
  /** The walls away from the street, and their top floor. */
  rear?: string;
  rearFinish?: string;
  rearTop?: string;
  /** Boarding that joins the windows of the front into upright strips. */
  strip?: string;
  /** Width of a window, metres. */
  window?: number;
  /** A deep band round the eaves, and how deep. */
  fascia?: string;
  fasciaDeep?: number;
  /** "metal" is standing seams; slate otherwise. */
  roofFinish?: string;
  /** Compass bearing of the view: the walls that face it are mostly glass,
   *  with the balconies on them if there are any. */
  view?: number;
  /** The band of paint along the foot of the walls. */
  band?: string;
  /** The boards along the edges of the roof. */
  verge?: string;
  /** Its gable ends have as many windows as the other walls. */
  gableWindows?: boolean;
  /** The point of the gable is cut off, and a little slope goes up from there to
   *  the ridge: how much of the height of the roof that is, of 1. At the end
   *  that `view` is, or at both if there is none. */
  clipped?: number;
  /** Its ground floor is level with the lowest ground round it, or this many
   *  metres over it. */
  low?: boolean | number;
  /** Lettered straight on to the wall, not on a board. */
  wallSign?: string;
  /** The parts an estate house comes with. A small gable over the front,
   *  "timber" with beams across it or "plain"; a square bay window under a
   *  lid of slates; a little pitched roof over the door; brick to knee
   *  height along the foot of the walls. */
  peak?: "timber" | "plain";
  bayWindow?: boolean;
  porch?: boolean;
  brickFoot?: boolean;
  /** Which end of the front the door is at, to somebody looking at it. */
  doorAt?: "left" | "right";
  /** For horses: built with the rest of the yard, in world/stables.ts. */
  stable?: boolean;
  /** Built by hand in a file of its own, and only left room for here. */
  byHand?: boolean;
  /** No windows in it but those that are put on by hand. */
  bare?: boolean;
  /** Height of the ground it stands on, over the tide, where that is known
   *  better than from the elevation data. */
  stands?: number;
  /** Side walls, a long roof down between them and balconies under it, as
   *  at Ardbrack Heights: one house of the row, or the big block. */
  stepped?: "house" | "block";
  /** Its balconies' rails, where they are painted. */
  rail?: string;
}

/** Something standing in or painted on a street. */
export interface StreetThing {
  kind: "zebra" | "signals" | "stop" | "yield" | "bus" | "lamp" | "roundabout";
  x: number;
  z: number;
}

export interface MapData {
  street: Array<StreetThing>;
  /** For each building: the middle of the wall that faces its street, as
   *  x and z, or 0 where no street is near. */
  fronts: Array<[number, number] | 0>;
  /** What was seen of a building, by its place in `buildings`. */
  survey: Record<number, Survey>;
  ground: Grid;
  /** Each post of the ground that was measured from the air, to a hand's
   *  breadth, and not worked out from what a satellite saw. Only there while
   *  the ground is being laid: see src/bake.ts. */
  sure?: Uint8Array;
  far: Grid;
  names: Array<string>;
  landmarks: Array<Landmark>;
  /** Fresh water, up above the tide: its edge, and how high it stands. */
  ponds: Array<{level: number; ring: Array<[number, number]>}>;
  places: Array<Place>;
  buildings: Shapes;
  roads: Shapes;
  lines: Shapes;
  areas: Shapes;
  piers: Shapes;
  /** x, z pairs in metres: every tree somebody mapped one at a time. */
  trees: Float32Array;
}

// The same lists, in the same order, as tools/build-map.mjs.
export const BUILDING_KINDS = [
  "house",
  "yes",
  "garage",
  "shed",
  "farm",
  "apartments",
  "terrace",
  "commercial",
  "church",
  "school",
  "hotel",
  "industrial",
  "ruins",
  "greenhouse",
  "roof",
  "tank",
  "public",
] as const;
export type BuildingKind = (typeof BUILDING_KINDS)[number];

export const ROAD = {
  main: 0,
  through: 1,
  street: 2,
  pedestrian: 3,
  service: 4,
  track: 5,
  path: 6,
  steps: 7,
} as const;

export const LINE = {
  hedge: 0,
  wall: 1,
  fence: 2,
  treeRow: 3,
  stream: 4,
  river: 5,
  /** The tide line itself: nothing is drawn for it, quays stand along it. */
  coast: 6,
} as const;

export const AREA_KINDS = [
  "farmland",
  "meadow",
  "grass",
  "residential",
  "wood",
  "scrub",
  "beach",
  "wetland",
  "pitch",
  "park",
  "cemetery",
  "parking",
  "farmyard",
  "commercial",
  "heath",
  "sand",
  "rock",
  "playground",
  "school",
  "construction",
  "golf",
  "track",
  "court",
  "yard",
  "garden",
  "stubble",
  "tarmac",
] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

/** No name: what a building's or a road's `name` holds when it has none. */
export const NO_NAME = 0xffff;

interface Section {
  offset: number;
  length: number;
  type: "Int16Array" | "Uint16Array" | "Int32Array";
}

interface Header {
  ground: Omit<Grid, "h">;
  far: Omit<Grid, "h">;
  quantum: number;
  names: Array<string>;
  landmarks: Array<Landmark>;
  /** Fresh water, up above the tide: its edge, and how high it stands. */
  ponds: Array<{level: number; ring: Array<[number, number]>}>;
  places: Array<Place>;
  fronts?: Array<[number, number] | 0>;
  survey?: Record<number, Survey>;
  street?: Array<StreetThing>;
  sections: Record<string, Section>;
}

function readHeader(buffer: ArrayBuffer, from: number): [Header, number] {
  const length = new DataView(buffer).getUint32(from, true);
  const text = new TextDecoder().decode(
    new Uint8Array(buffer, from + 4, length),
  );
  return [JSON.parse(text) as Header, from + 4 + length];
}

/** The map file less its two grids of heights, which are most of it. */
export function mapWithoutHeights(buffer: ArrayBuffer): Uint8Array {
  const [header, base] = readHeader(buffer, 0);
  const kept: Array<Uint8Array> = [];
  const sections: Header["sections"] = {};
  let offset = 0;
  for (const [name, s] of Object.entries(header.sections)) {
    if (["ground", "far", "sure"].includes(name)) {
      continue;
    }
    sections[name] = {...s, offset};
    const long = s.length * (s.type === "Int32Array" ? 4 : 2);
    const size = Math.ceil(long / 4) * 4;
    const bytes = new Uint8Array(size);
    bytes.set(new Uint8Array(buffer, base + s.offset, long));
    kept.push(bytes);
    offset += size;
  }
  let text = JSON.stringify({...header, sections});
  // Its length in bytes, for names with accents in them.
  const spare = new TextEncoder().encode(text).length % 4;
  text += " ".repeat((4 - spare) % 4);
  const head = new TextEncoder().encode(text);
  const out = new Uint8Array(4 + head.length + offset);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const bytes of kept) {
    out.set(bytes, at);
    at += bytes.length;
  }
  return out;
}

/** Reads the map from where it starts in a file. Its heights are given, if
 *  they have been taken out of it. */
export function readMap(
  buffer: ArrayBuffer,
  from: number,
  heights?: Pick<MapData, "ground" | "far">,
): MapData {
  const [header, base] = readHeader(buffer, from);

  const view = (name: string): Int16Array | Uint16Array | Int32Array => {
    const s = header.sections[name];
    if (!s) {
      throw new Error(`the map has no "${name}"`);
    }
    if (s.type === "Int32Array") {
      return new Int32Array(buffer, base + s.offset, s.length);
    }
    return s.type === "Int16Array"
      ? new Int16Array(buffer, base + s.offset, s.length)
      : new Uint16Array(buffer, base + s.offset, s.length);
  };
  const metres = (name: string, scale: number): Float32Array => {
    const raw = view(name);
    const out = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      out[i] = raw[i] * scale;
    }
    return out;
  };
  const shapes = (name: string, meta: Array<string>): Shapes => {
    const counts = view(`${name}.counts`) as Uint16Array;
    const starts = new Uint32Array(counts.length);
    let at = 0;
    for (let i = 0; i < counts.length; i++) {
      starts[i] = at;
      at += counts[i];
    }
    const record: Record<string, Uint16Array> = {};
    for (const m of meta) {
      record[m] = view(`${name}.${m}`) as Uint16Array;
    }
    return {
      count: counts.length,
      counts,
      starts,
      coords: metres(`${name}.coords`, header.quantum),
      meta: record,
    };
  };

  /** Written as how many are not, then how many are, and so on. */
  const marks = (): Uint8Array => {
    const runs = Array.from(view("sure"));
    const out = new Uint8Array(runs.reduce((n, v) => n + v, 0));
    let at = 0;
    runs.forEach((run, k) => {
      out.fill(k & 1, at, at + run);
      at += run;
    });
    return out;
  };

  const map: MapData = {
    ...(heights ? {} : {sure: marks()}),
    // Heights travel as centimetres.
    ground: heights?.ground ?? {...header.ground, h: metres("ground", 0.01)},
    far: heights?.far ?? {...header.far, h: metres("far", 0.01)},
    names: header.names,
    landmarks: header.landmarks,
    ponds: header.ponds,
    places: header.places,
    fronts: header.fronts ?? [],
    survey: header.survey ?? {},
    street: header.street ?? [],
    buildings: shapes("buildings", ["kind", "levels", "name", "id"]),
    roads: shapes("roads", ["kind", "flags", "name"]),
    lines: shapes("lines", ["kind"]),
    areas: shapes("areas", ["kind"]),
    piers: shapes("piers", ["closed"]),
    trees: metres("trees", header.quantum),
  };
  centreStreets(map);
  return map;
}

const SANDY: ReadonlySet<AreaKind> = new Set<AreaKind>(["beach", "sand"]);

/** Whether it is a beach. */
export function sandAt(map: MapData, x: number, z: number): boolean {
  return within(map, SANDY, x, z);
}

function within(
  map: MapData,
  kinds: ReadonlySet<AreaKind>,
  x: number,
  z: number,
): boolean {
  const {areas} = map;
  for (let i = 0; i < areas.count; i++) {
    if (!kinds.has(AREA_KINDS[areas.meta.kind[i]])) {
      continue;
    }
    const at = areas.starts[i] * 2;
    const ring = areas.coords.subarray(at, at + areas.counts[i] * 2);
    if (ringDistance(ring, x, z) === 0) {
      return true;
    }
  }
  return false;
}

/**
 * How high the ground is at a spot, in metres.
 *
 * Each square of the grid is drawn as two triangles, split from its
 * north-east corner to its south-west. This reads off those same two
 * triangles rather than blending the four corners, so that anything laid on
 * the ground — a road, the foot of a wall — lies on the surface that is
 * actually drawn and not a few centimetres through it.
 */
export function heightAt(g: Grid, x: number, z: number): number {
  const fx = Math.min(g.width - 1.001, Math.max(0, (x - g.x0) / g.cell));
  const fz = Math.min(g.height - 1.001, Math.max(0, (z - g.z0) / g.cell));
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const u = fx - i;
  const v = fz - j;
  const k = j * g.width + i;
  const a = g.h[k];
  const b = g.h[k + g.width];
  const c = g.h[k + 1];
  const d = g.h[k + g.width + 1];
  if (u + v <= 1) {
    return a + (c - a) * u + (b - a) * v;
  }
  return d + (b - d) * (1 - u) + (c - d) * (1 - v);
}

/** Whether a spot is inside the part of the world modelled in detail. */
export function inGround(g: Grid, x: number, z: number): boolean {
  return (
    x >= g.x0 &&
    z >= g.z0 &&
    x <= g.x0 + (g.width - 1) * g.cell &&
    z <= g.z0 + (g.height - 1) * g.cell
  );
}
