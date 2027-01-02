import * as THREE from "three";
import {breathe} from "../core/breathe";
import {doorPaths} from "./paths";
import {BUILD, ESTATE, PALETTE, Quality, TRIM} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {isRuined} from "./ruined";
import {solids} from "./solids";
import {LAYER, TILE, fit, tiled} from "./facades";
import {
  BUILDING_KINDS,
  BuildingKind,
  MapData,
  NO_NAME,
  Survey,
  heightAt,
} from "./mapData";
import {steppedHouse} from "./stepped";
import {Streets} from "./streets";
import {
  GUTTER,
  RIDGE,
  aerial,
  SUNK,
  chimney,
  dish,
  drum,
  flowers,
  sweep,
} from "./trimmings";

// Every building on the map, raised from its outline.
//
// The map says where the walls are and, for a few dozen, how many floors. The
// rest is worked out here: how tall, what roof, what colour, where the
// windows go. All of it is seeded from the building's own number on the map,
// so nothing changes between one visit and the next.

interface P {
  x: number;
  z: number;
}

/** The smallest rectangle, at any angle, that holds an outline. */
interface Box {
  cx: number;
  cz: number;
  /** Unit vector along the long side. */
  ux: number;
  uz: number;
  /** Half the long side and half the short. */
  hu: number;
  hv: number;
  /** How much of the rectangle the outline fills, 0..1. */
  fill: number;
}

function boundingBox(ring: Array<P>, area: number): Box {
  let best: Box | null = null;
  let bestArea = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.5) {
      continue;
    }
    const ux = (b.x - a.x) / len;
    const uz = (b.z - a.z) / len;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of ring) {
      const u = p.x * ux + p.z * uz;
      const v = -p.x * uz + p.z * ux;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const boxArea = (maxU - minU) * (maxV - minV);
    if (boxArea < bestArea) {
      bestArea = boxArea;
      const cu = (minU + maxU) / 2;
      const cv = (minV + maxV) / 2;
      const long = maxU - minU >= maxV - minV;
      best = {
        cx: cu * ux - cv * uz,
        cz: cu * uz + cv * ux,
        ux: long ? ux : -uz,
        uz: long ? uz : ux,
        hu: (long ? maxU - minU : maxV - minV) / 2,
        hv: (long ? maxV - minV : maxU - minU) / 2,
        fill: area / Math.max(1e-6, boxArea),
      };
    }
  }
  return best ?? {cx: 0, cz: 0, ux: 1, uz: 0, hu: 1, hv: 1, fill: 0};
}

/** The outline moved in by `d` metres on every side, or null if there is not
 *  room: the building is too thin, or the corners cross over. */
export function inset(
  ring: Array<P>,
  d: number,
  area: number,
): Array<P> | null {
  const n = ring.length;
  const out: Array<P> = [];
  for (let i = 0; i < n; i++) {
    const prev = ring[(i + n - 1) % n];
    const cur = ring[i];
    const next = ring[(i + 1) % n];
    const l0 = Math.hypot(cur.x - prev.x, cur.z - prev.z) || 1;
    const l1 = Math.hypot(next.x - cur.x, next.z - cur.z) || 1;
    // Inward of an edge going (dx, dz) round a ring of positive area.
    const n0x = -(cur.z - prev.z) / l0;
    const n0z = (cur.x - prev.x) / l0;
    const n1x = -(next.z - cur.z) / l1;
    const n1z = (next.x - cur.x) / l1;
    const k = d / Math.max(0.35, 1 + n0x * n1x + n0z * n1z);
    out.push({x: cur.x + (n0x + n1x) * k, z: cur.z + (n0z + n1z) * k});
  }
  let a = 0;
  for (let i = 0; i < n; i++) {
    const p = out[i];
    const q = out[(i + 1) % n];
    a += p.x * q.z - q.x * p.z;
    // An edge that now points the other way has been pushed through itself.
    const o0 = ring[i];
    const o1 = ring[(i + 1) % n];
    if ((q.x - p.x) * (o1.x - o0.x) + (q.z - p.z) * (o1.z - o0.z) <= 0) {
      return null;
    }
  }
  return a / 2 > area * 0.08 ? out : null;
}

/** How much a spot is "old town": 1 in the painted streets, 0 well outside. */
export function townness(x: number, z: number): number {
  let best = 0;
  for (const [cx, cz, inner, outer] of BUILD.colourfulQuarters) {
    const d = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2);
    best = Math.max(best, 1 - THREE.MathUtils.smoothstep(d, inner, outer));
  }
  return best;
}

type Roof = "gable" | "hip" | "flat" | "none";
type Ground = "house" | "shop" | "pub" | "garage" | "arch" | "church" | "blank";

interface Style {
  /** Floors, and the height of the wall to the eaves in metres. */
  levels: number;
  wall: number;
  /** "gable": a ridge. "hip": sloped in from every wall. "flat". "none":
   *  open to the sky, for ruins. */
  roof: Roof;
  /** A ridge runs along the street unless this says it runs back from it,
   *  putting the pointed end of the house to the road. */
  gableToStreet: boolean;
  /** Rise of the roof over half the building's width. */
  pitch: number;
  wallColor: THREE.Color;
  roofColor: THREE.Color;
  /** Which finish the walls are, as a layer of the facade pictures. */
  finish: number;
  /** Which window goes upstairs and down, or -1 for none. */
  upper: number;
  lower: number;
  windowWidth: number;
  windowHeight: number;
  /** What the street front's ground floor is. */
  ground: Ground;
  doorColor: THREE.Color;
  /** Window surrounds picked out in a colour, where they are. */
  trim: THREE.Color | null;
  /** The colour of the top floor's walls, where it differs. */
  topColor: THREE.Color | null;
  /** The ground floor is open, the building carried on posts. */
  stilts: boolean;
  /** Balconies along the first floor and the top one. */
  balconies: boolean;
  /** A shopfront's own colour, and the name over it. */
  frontColor: THREE.Color | null;
  sign: string | null;
  signColor: THREE.Color;
  /** Windows across the front upstairs: 0 leaves it to the wall's length. */
  bays: number;
  /** What is along the ground floor of the front, or null: as above. */
  below: string | null;
  bare: boolean;
  attic: boolean;
  chimneys: boolean;
  /** Roofless: the walls and the gable ends stand, and nothing else. */
  shell: boolean;
  /** Seen from the street, not guessed: it is one house, its own colour. */
  surveyed: boolean;
  lowerColor: THREE.Color | null;
  lowerFinish: number;
  rearColor: THREE.Color | null;
  rearFinish: number;
  rearTop: THREE.Color | null;
  strip: THREE.Color | null;
  fascia: THREE.Color | null;
  fasciaDeep: number;
  verge: THREE.Color | null;
  gableWindows: boolean;
  /** How much of the top of a gable is cut off, of 1: see Survey. */
  clipped: number;
  metalRoof: boolean;
  /** Compass bearing the big windows face, or null. */
  view: number | null;
  band: THREE.Color | null;
  wallSign: string | null;
  /** How far the ground floor is over the lowest ground, if that is known. */
  low: number | null;
  peak: "timber" | "plain" | null;
  bayWindow: boolean;
  doorAt: "left" | "right" | null;
  porch: boolean;
  brickFoot: boolean;
  rail: THREE.Color | null;
}

const pick = <T>(list: ReadonlyArray<T>, r: number): T =>
  list[Math.min(list.length - 1, Math.floor(r * list.length))];

function styleOf(
  kind: BuildingKind,
  taggedLevels: number,
  area: number,
  box: Box,
  town: number,
  random: () => number,
): Style {
  const slate = vary(
    new THREE.Color(pick(PALETTE.roofs, random())),
    random,
    0.08,
  );
  const plain = new THREE.Color(pick(PALETTE.plainWalls, random()));
  const bright = new THREE.Color(pick(PALETTE.brightWalls, random()));
  // In the old streets most fronts are painted; out of town nearly all are
  // white, cream or grey render.
  const painted = random() < town * BUILD.paintedShare + 0.04;
  const old = town > 0.3;
  const s: Style = {
    levels: 2,
    wall: 0,
    roof: "gable",
    gableToStreet: false,
    pitch: BUILD.pitch,
    wallColor: vary(painted ? bright : plain, random, 0.05),
    roofColor: slate,
    finish: old || random() < 0.6 ? LAYER.render : LAYER.pebbledash,
    upper: old
      ? random() < 0.5
        ? LAYER.sash
        : LAYER.georgian
      : LAYER.casement,
    lower: 0,
    windowWidth: old ? 1.0 : 1.25,
    windowHeight: old ? 1.55 : 1.25,
    ground: "house",
    doorColor: new THREE.Color(pick(PALETTE.doors, random())),
    trim: null,
    topColor: null,
    stilts: false,
    balconies: false,
    frontColor: null,
    sign: null,
    signColor: new THREE.Color(0xf3ead2),
    bays: 0,
    below: null,
    bare: false,
    attic: false,
    peak: null,
    bayWindow: false,
    doorAt: null,
    porch: false,
    brickFoot: false,
    rail: null,
    chimneys: true,
    shell: false,
    surveyed: false,
    lowerColor: null,
    lowerFinish: LAYER.render,
    rearColor: null,
    rearFinish: LAYER.render,
    rearTop: null,
    strip: null,
    fascia: null,
    fasciaDeep: 1,
    verge: null,
    gableWindows: false,
    clipped: 0,
    metalRoof: false,
    view: null,
    band: null,
    wallSign: null,
    low: null,
  };
  s.lower = s.upper;
  const bare = (): void => {
    s.upper = s.lower = -1;
    s.ground = "blank";
    s.chimneys = false;
  };
  const small = area < 45;
  switch (kind) {
    case "house":
    case "terrace":
    case "yes":
      if (small && kind === "yes") {
        s.levels = 1;
        s.wall = 2.5;
        bare();
      } else {
        // Three floors along the old streets, bungalows as often as not in
        // the estates.
        s.levels =
          town > 0.5
            ? random() < 0.45
              ? 3
              : 2
            : random() < BUILD.bungalowShare
              ? 1
              : 2;
      }
      break;
    case "apartments":
    case "hotel":
      s.levels = 3;
      s.roof = box.fill > 0.8 ? "gable" : "hip";
      break;
    case "commercial":
    case "public":
      s.levels = town > 0.4 ? 3 : 2;
      if (old) {
        s.ground = "shop";
        s.frontColor = vary(
          new THREE.Color(pick(PALETTE.shopfronts, random())),
          random,
          0.06,
        );
      }
      break;
    case "school":
      s.levels = area > 600 ? 2 : 1;
      s.roof = "hip";
      s.chimneys = false;
      break;
    case "church":
      s.levels = 1;
      s.wall = 8.5;
      s.pitch = 1.15;
      s.wallColor = vary(new THREE.Color(PALETTE.stone), random, 0.04);
      s.finish = LAYER.stone;
      s.upper = s.lower = LAYER.lancet;
      s.windowWidth = 1.5;
      s.windowHeight = 5;
      s.ground = "church";
      s.chimneys = false;
      break;
    case "garage":
    case "shed":
      s.levels = 1;
      s.wall = 2.5;
      s.pitch = 0.35;
      bare();
      if (kind === "garage") {
        s.ground = "garage";
      } else if (random() < 0.5) {
        s.wallColor = vary(new THREE.Color(PALETTE.timber), random, 0.08);
        s.finish = LAYER.boards;
      }
      break;
    case "farm":
    case "industrial":
      s.levels = 1;
      s.wall = area > 250 ? 5.5 : 3.8;
      s.pitch = 0.32;
      s.wallColor = vary(
        new THREE.Color(pick(PALETTE.sheds, random())),
        random,
        0.06,
      );
      s.roofColor = vary(
        new THREE.Color(pick(PALETTE.shedRoofs, random())),
        random,
        0.06,
      );
      s.finish = LAYER.corrugated;
      bare();
      s.ground = "garage";
      break;
    case "ruins":
      s.levels = 1;
      s.wall = 5;
      s.roof = "none";
      s.wallColor = vary(new THREE.Color(PALETTE.stone), random, 0.06);
      s.finish = LAYER.stone;
      bare();
      break;
    case "greenhouse":
      s.levels = 1;
      s.wall = 2.4;
      s.pitch = 0.4;
      s.wallColor = new THREE.Color(0xcfe0dc);
      s.roofColor = new THREE.Color(0xb9d2d0);
      s.finish = LAYER.plain;
      bare();
      break;
    case "roof":
      s.levels = 1;
      s.wall = 3;
      s.roof = "flat";
      bare();
      break;
    case "tank":
      s.levels = 1;
      s.wall = 6;
      s.roof = "flat";
      s.wallColor = new THREE.Color(0xb8bcb8);
      s.finish = LAYER.plain;
      bare();
      break;
  }
  if (taggedLevels > 0) {
    s.levels = taggedLevels;
  }
  // Anything very wide is flat, as sheds and supermarkets are.
  if (s.roof !== "none" && box.hv > BUILD.flatBeyond) {
    s.roof = "flat";
    s.roofColor = new THREE.Color(PALETTE.flatRoof);
  }
  return s;
}

const FINISHES: Record<string, number> = {
  render: LAYER.render,
  pebbledash: LAYER.pebbledash,
  stone: LAYER.stone,
  brick: LAYER.brick,
  slate: LAYER.slate,
  timber: LAYER.boards,
  glass: LAYER.plain,
  metal: LAYER.corrugated,
  other: LAYER.plain,
};
const WINDOWS: Record<string, number> = {
  none: -1,
  sash: LAYER.sash,
  /** Sashes that are known to be of small panes. */
  georgian: LAYER.georgian,
  plain: LAYER.casement,
  bay: LAYER.sash,
  wide: LAYER.casement,
  arched: LAYER.arched,
};

const hex = (value: string | undefined): THREE.Color | null =>
  value && /^#[0-9a-f]{6}$/i.test(value) ? new THREE.Color(value) : null;

/** Puts right whatever somebody saw from the street. What they could not
 *  see stays as the rules had it. */
function applySurvey(s: Style, seen: Survey, random: () => number): void {
  s.surveyed = true;
  if (seen.storeys && seen.storeys >= 1 && seen.storeys <= 6) {
    s.levels = Math.round(seen.storeys);
    s.wall = 0;
  }
  const finish = seen.finish ? FINISHES[seen.finish] : undefined;
  if (finish !== undefined) {
    s.finish = finish;
  }
  const wall = hex(seen.wall);
  if (wall) {
    // The patterned finishes are darker than plain white on average, and
    // the colour written down was the colour of the wall as a whole.
    const lift =
      s.finish === LAYER.plain || s.finish === LAYER.render ? 1 : 1.16;
    s.wallColor = wall.multiplyScalar(lift);
  }
  s.trim = hex(seen.trim);
  s.topColor = hex(seen.top);
  s.stilts = seen.stilts === true;
  s.balconies = seen.balconies === true;
  if (s.trim && wall && s.trim.getHex() === wall.getHex()) {
    s.trim = null;
  }
  const upper = seen.upper ? WINDOWS[seen.upper] : undefined;
  if (upper !== undefined) {
    s.upper = upper === LAYER.sash && random() < 0.4 ? LAYER.georgian : upper;
    s.lower = s.upper;
    s.windowWidth = upper === LAYER.casement ? 1.2 : 1.0;
    s.windowHeight = upper === LAYER.casement ? 1.3 : 1.6;
  }
  switch (seen.roof) {
    case "gable":
      s.roof = "gable";
      break;
    case "gable-end":
      s.roof = "gable";
      s.gableToStreet = true;
      break;
    case "hip":
    case "mansard":
      s.roof = "hip";
      break;
    case "flat":
      s.roof = "flat";
      s.roofColor = new THREE.Color(PALETTE.flatRoof);
      break;
  }
  const roof = hex(seen.roofColour);
  if (roof) {
    s.roofColor = roof.multiplyScalar(1.12);
  }
  switch (seen.ground) {
    case "shop":
    case "restaurant":
    case "bank":
    case "hotel":
      s.ground = "shop";
      break;
    case "pub":
      s.ground = "pub";
      break;
    case "house":
    case "other":
      s.ground = "house";
      if (s.lower < 0) {
        s.lower = s.upper = LAYER.casement;
      }
      break;
    case "garage":
      s.ground = "garage";
      break;
    case "arch":
      s.ground = "arch";
      break;
    case "church":
      s.ground = "church";
      break;
    case "blank":
      s.ground = "blank";
      break;
  }
  s.frontColor = hex(seen.front) ?? s.frontColor;
  if ((s.ground === "shop" || s.ground === "pub") && !s.frontColor) {
    s.frontColor = s.wallColor.clone().multiplyScalar(0.7);
  }
  s.sign = seen.sign?.trim() || null;
  s.signColor = hex(seen.signText) ?? s.signColor;
  s.doorColor = hex(seen.door) ?? s.doorColor;
  if (seen.bays && seen.bays >= 1 && seen.bays <= 16) {
    s.bays = Math.round(seen.bays);
  }
  s.below = seen.below ?? null;
  s.bare = seen.bare ?? false;
  s.attic = seen.attic === true;
  if (seen.upper === "wide") {
    s.windowWidth = 2.5;
    s.windowHeight = 1.45;
  }
  s.windowWidth = seen.window ?? s.windowWidth;
  if (seen.height) {
    s.wall = seen.height;
  }
  s.pitch = seen.pitch ?? s.pitch;
  s.chimneys = seen.chimneys ?? s.chimneys;
  s.lowerColor = hex(seen.lower);
  s.lowerFinish = FINISHES[seen.lowerFinish ?? "render"] ?? LAYER.render;
  s.rearColor = hex(seen.rear);
  s.rearFinish = FINISHES[seen.rearFinish ?? "render"] ?? LAYER.render;
  s.rearTop = hex(seen.rearTop);
  s.strip = hex(seen.strip);
  s.fascia = hex(seen.fascia);
  s.fasciaDeep = seen.fasciaDeep ?? s.fasciaDeep;
  s.verge = hex(seen.verge);
  s.gableWindows = seen.gableWindows === true;
  s.clipped = seen.clipped ?? 0;
  s.metalRoof = seen.roofFinish === "metal";
  s.view = seen.view ?? null;
  s.band = hex(seen.band);
  s.wallSign = seen.wallSign ?? null;
  s.low = seen.low === true ? 0.15 : seen.low || null;
  s.peak = seen.peak ?? null;
  s.bayWindow = seen.bayWindow === true;
  s.doorAt = seen.doorAt ?? null;
  s.porch = seen.porch === true;
  s.brickFoot = seen.brickFoot === true;
  s.rail = hex(seen.rail);
}

/** Whether a spot is inside an outline. */
export function inRing(
  ring: ReadonlyArray<readonly [number, number]>,
  x: number,
  z: number,
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) {
      inside = !inside;
    }
  }
  return inside;
}

const stoneBuilt = (s: Style): void => {
  s.wallColor = new THREE.Color(PALETTE.stone).multiplyScalar(1.16);
  s.finish = LAYER.stone;
  s.chimneys = false;
};
const churchWindows = (s: Style): void => {
  s.upper = s.lower = LAYER.lancet;
  s.windowWidth = 1.5;
  s.windowHeight = 5;
  s.ground = "church";
};

/** The buildings somebody would look for, set right by name where the
 *  general rules get them wrong. */
const NAMED: Record<string, (s: Style) => void> = {
  // A three-storey tower house of about 1500, roofed and whole, whatever the
  // map's "ruins" says. Small windows in rubble stone.
  "Desmond Castle": s => {
    stoneBuilt(s);
    s.levels = 3;
    s.wall = 11;
    s.roof = "gable";
    s.pitch = 1;
    s.upper = s.lower = LAYER.hole;
    s.windowWidth = 0.6;
    s.windowHeight = 1;
    s.ground = "church";
    s.shell = false;
  },
  "St. John the Baptist Church": s => {
    s.wall = 9.5;
    s.pitch = 0.6;
    s.wallColor = new THREE.Color(0xe9e4d6);
    churchWindows(s);
    s.chimneys = false;
  },
  "Carmelite Friary": s => {
    stoneBuilt(s);
    s.wall = 9;
    churchWindows(s);
  },
  "Methodist Church": s => {
    s.wall = 7;
    s.wallColor = new THREE.Color(0xd9d2c0);
    churchWindows(s);
    s.chimneys = false;
  },
};

const WHITE = new THREE.Color(1, 1, 1);
const FLAT = fit(LAYER.plain, 0.5, 0.5);
const STEP = new Paint(0x9b978c, LAYER.concrete);
const IRON = new THREE.Color(0x1d1e20);
const TROUGH = new Paint(0x3d3026, LAYER.boards);
const CLAY = new THREE.Color(0x8f5038);
const BRICK_FOOT = new THREE.Color(0xb0664c);
const BEAM = new THREE.Color(ESTATE.beamColor);
const STACK_BRICK = new Paint(0x9a5a44, LAYER.brick);
const PLANT = new Paint(0xa9adae, LAYER.corrugated);
const BANDS = [0x3b3f44, 0x6d6f70, 0x8b8578, 0x2f3a4a, 0x5a4a40].map(
  c => new THREE.Color(c),
);
/** How far a hipped roof runs out past the wall, and how high a wall is
 *  carried up round a flat one, metres. */
const HIP_OVER = 0.26;
const PARAPET = 0.42;
/** The cross-section of the pipe from a gutter back to the wall. */
const PIPE: ReadonlyArray<readonly [number, number]> = [
  [-0.04, -0.04],
  [0.04, -0.04],
  [0.04, 0.04],
  [-0.04, 0.04],
  [-0.04, -0.04],
];
const hook = (p: THREE.Vector3): [number, number, number] => [p.x, p.y, p.z];
/** Counts flowers, so that no two baskets are the same. */
let petal = 0;

interface Hole {
  a0: number;
  a1: number;
  y0: number;
  y1: number;
}

/**
 * One wall, as a thing to draw on: positions are metres along it from its
 * first corner, heights, and how far proud of the wall (or, negative, how far
 * sunk into it). Everything a front is made of — the wall round a window, the
 * window set back in it, a sill, a fascia — is put on through this.
 */
class Face {
  readonly nx: number;
  readonly nz: number;
  private readonly normal: THREE.Vector3Like;

  constructor(
    private readonly b: MeshBuilder,
    private readonly px: number,
    private readonly pz: number,
    readonly dx: number,
    readonly dz: number,
    /** A height above anything on the wall, which patterns hang down from. */
    private readonly yRef: number,
  ) {
    // Outward of an edge going round a ring of positive area.
    this.nx = dz;
    this.nz = -dx;
    this.normal = {x: this.nx, y: 0, z: this.nz};
  }

  at(a: number, y: number, out = 0): THREE.Vector3 {
    return new THREE.Vector3(
      this.px + this.dx * a + this.nx * out,
      y,
      this.pz + this.dz * a + this.nz * out,
    );
  }

  /** Where a spot on the wall is in a finish that repeats. */
  uv(layer: number, a: number, y: number): [number, number] {
    const t = TILE[layer] ?? 4;
    return tiled(layer, a / t, (this.yRef - y) / t);
  }

  /** A flat piece facing the street. "fit" stretches one picture over it;
   *  otherwise the finish repeats at its own size. */
  rect(
    a0: number,
    a1: number,
    y0: number,
    y1: number,
    out: number,
    color: THREE.Color,
    layer: number = LAYER.plain,
    fitted = false,
  ): void {
    if (a1 - a0 < 0.01 || y1 - y0 < 0.01) {
      return;
    }
    // Seen from the street a wall runs right to left, so a picture goes on
    // backwards along it to come out the right way round.
    const uv = (a: number, y: number): [number, number] =>
      fitted
        ? fit(layer, (a1 - a) / (a1 - a0), (y1 - y) / (y1 - y0))
        : this.uv(layer, a, y);
    this.b.quad(
      this.at(a0, y0, out),
      this.at(a1, y0, out),
      this.at(a1, y1, out),
      this.at(a0, y1, out),
      this.normal,
      color,
      uv(a0, y0),
      uv(a1, y0),
      uv(a1, y1),
      uv(a0, y1),
    );
  }

  /** The four sides joining a rectangle at one depth to the same rectangle
   *  at another: the reveal of a window, or the edges of a board. */
  rim(
    a0: number,
    a1: number,
    y0: number,
    y1: number,
    from: number,
    to: number,
    color: THREE.Color,
  ): void {
    const b = this.b.edges ?? this.b;
    const s = to < from ? 1 : -1;
    const along = {x: this.dx * s, y: 0, z: this.dz * s};
    const back = {x: -along.x, y: 0, z: -along.z};
    const q = (
      p0: THREE.Vector3,
      p1: THREE.Vector3,
      p2: THREE.Vector3,
      p3: THREE.Vector3,
      n: THREE.Vector3Like,
    ): void => b.quad(p0, p1, p2, p3, n, color, FLAT, FLAT, FLAT, FLAT);
    q(
      this.at(a0, y0, from),
      this.at(a0, y0, to),
      this.at(a0, y1, to),
      this.at(a0, y1, from),
      along,
    );
    q(
      this.at(a1, y0, from),
      this.at(a1, y0, to),
      this.at(a1, y1, to),
      this.at(a1, y1, from),
      back,
    );
    q(
      this.at(a0, y0, from),
      this.at(a1, y0, from),
      this.at(a1, y0, to),
      this.at(a0, y0, to),
      {x: 0, y: s, z: 0},
    );
    q(
      this.at(a0, y1, from),
      this.at(a1, y1, from),
      this.at(a1, y1, to),
      this.at(a0, y1, to),
      {x: 0, y: -s, z: 0},
    );
  }

  /** Something standing proud of the wall: its face and its edges. */
  box(
    a0: number,
    a1: number,
    y0: number,
    y1: number,
    out: number,
    color: THREE.Color,
  ): void {
    this.rim(a0, a1, y0, y1, 0, out, color);
    const {edges} = this.b;
    if (edges && Math.min(a1 - a0, y1 - y0) < 0.3) {
      new Face(edges, this.px, this.pz, this.dx, this.dz, this.yRef).rect(
        a0,
        a1,
        y0,
        y1,
        out,
        color,
      );
    } else {
      this.rect(a0, a1, y0, y1, out, color);
    }
  }

  /** A stretch of wall with, perhaps, one opening left in it. */
  panel(
    a0: number,
    a1: number,
    y0: number,
    y1: number,
    color: THREE.Color,
    layer: number,
    hole: Hole | null,
  ): void {
    if (!hole) {
      this.rect(a0, a1, y0, y1, 0, color, layer);
      return;
    }
    if (
      a0 < hole.a0 &&
      hole.a0 < hole.a1 &&
      hole.a1 < a1 &&
      y0 <= hole.y0 &&
      hole.y0 < hole.y1 &&
      hole.y1 <= y1
    ) {
      // A frame round it, mitred at its corners.
      const frame = (h: Hole): Array<[number, number]> => [
        [h.a0, h.y0],
        [h.a0, h.y1],
        [h.a1, h.y1],
        [h.a1, h.y0],
      ];
      const outer = frame({a0, a1, y0, y1});
      const inner = frame(hole);
      this.b.band(
        outer.map(([a, y]) => this.at(a, y)),
        inner.map(([a, y]) => this.at(a, y)),
        outer.map(() => this.normal),
        color,
        outer.flatMap((p, k) => [
          this.uv(layer, ...p),
          this.uv(layer, ...inner[k]),
        ]),
      );
      return;
    }
    this.rect(a0, hole.a0, y0, y1, 0, color, layer);
    this.rect(hole.a1, a1, y0, y1, 0, color, layer);
    this.rect(hole.a0, hole.a1, y0, hole.y0, 0, color, layer);
    this.rect(hole.a0, hole.a1, hole.y1, y1, 0, color, layer);
  }
}

/** A name over a shop: where it goes, for whoever does the lettering. */
export interface SignSpot {
  text: string;
  color: THREE.Color;
  board: THREE.Color;
  /** The middle of it. */
  position: THREE.Vector3;
  /** The way the writing runs, and the way it faces. */
  along: {x: number; z: number};
  facing: {x: number; z: number};
  /** The most room there is for it, metres. */
  width: number;
  height: number;
}

export interface Buildings {
  mesh: THREE.Group;
  /** The smallest parts: only worth drawing near the camera. */
  fine: THREE.Group;
  /** The edges of windows and doors: worth it for a good way further. */
  edges: THREE.Group;
  /** Where each building is and how tall, for anything that wants to stand
   *  clear of them or look at one by name. */
  index: Array<{
    name: string | null;
    x: number;
    z: number;
    top: number;
    /** Which of the map's buildings; its floor and the lowest ground round
     *  it; and how it is painted. For src/audit.ts. */
    at: number;
    floor: number;
    lo: number;
    colour: string;
    houses: number;
    home: boolean;
    seen: boolean;
    view: boolean;
  }>;
  signs: Array<SignSpot>;
}

/** An outline's middle and half-sizes measured along a given direction. */
function frameAlong(ring: Array<P>, ux: number, uz: number, area: number): Box {
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of ring) {
    const u = p.x * ux + p.z * uz;
    const v = -p.x * uz + p.z * ux;
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  return {
    cx: cu * ux - cv * uz,
    cz: cu * uz + cv * ux,
    ux,
    uz,
    hu: (maxU - minU) / 2,
    hv: (maxV - minV) / 2,
    fill: area / Math.max(1e-6, (maxU - minU) * (maxV - minV)),
  };
}

/** One straight run of roof. `inner` says which of its two ends (toward -u,
 *  toward +u) run in under another wing's roof. */
interface Wing {
  box: Box;
  inner: readonly [boolean, boolean];
  rise: number;
}

/**
 * Breaks an L, a T or any other square-cornered outline into the rectangles
 * it was built as, biggest first, each to be given a roof of its own. One
 * ridge over the whole of it would hang out over the yard.
 *
 * A wing's roof is run on as far as the middle of whatever it joins, which
 * is where two ridges meet. What is too small for a roof comes back in
 * `rest`, to be covered flat. Null if the outline is not square-cornered.
 *
 * In a `street` the biggest has its ridge along the road, however deep it is.
 * In a plain L, if the part along the road has more than half as much in it as
 * one that goes a long way back, it is the house, and the other is built on
 * behind: or that one's roof stood up over half of the house like a lid.
 * Anywhere else it goes the long way, or one roof as deep as the whole house
 * cuts up through all the others.
 */
function wingsOf(
  ring: Array<P>,
  f: Box,
  street: boolean,
): {wings: Array<Omit<Wing, "rise">>; rest: Array<Array<P>>} | null {
  const local = ring.map(p => {
    const x = p.x - f.cx;
    const z = p.z - f.cz;
    return [x * f.ux + z * f.uz, z * f.ux - x * f.uz];
  });
  let round = 0;
  let crooked = 0;
  local.forEach((p, k) => {
    const q = local[(k + 1) % local.length];
    const du = Math.abs(q[0] - p[0]);
    const dv = Math.abs(q[1] - p[1]);
    const len = Math.hypot(du, dv);
    round += len;
    if (len > 1 && Math.min(du, dv) > 0.2 * len) {
      crooked += len;
    }
  });
  if (crooked > round * 0.1) {
    return null;
  }
  const cuts = (axis: 0 | 1): Array<number> => {
    const all = local.map(p => p[axis]).sort((a, b) => a - b);
    const out = [all[0]];
    for (const c of all) {
      if (c - out[out.length - 1] > 0.6) {
        out.push(c);
      }
    }
    return out;
  };
  const us = cuts(0);
  const vs = cuts(1);
  if (us.length > 16 || vs.length > 16) {
    return null;
  }
  const at = (u: number, v: number): P => ({
    x: f.cx + f.ux * u - f.uz * v,
    z: f.cz + f.uz * u + f.ux * v,
  });
  const nu = us.length - 1;
  const nv = vs.length - 1;
  const size = (i: number, j: number): number =>
    (us[i + 1] - us[i]) * (vs[j + 1] - vs[j]);
  /** 0 outside, 1 still to be roofed, 2 done. */
  const cell = new Uint8Array(nu * nv);
  let total = 0;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const m = at((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2);
      if (pointIn(ring, m.x, m.z)) {
        cell[j * nu + i] = 1;
        total += size(i, j);
      }
    }
  }
  const wings: Array<Omit<Wing, "rise">> = [];
  while (wings.length < 8) {
    let best = 0;
    let pickd: readonly [number, number, number, number] | null = null;
    for (let i0 = 0; i0 < nu; i0++) {
      for (let j0 = 0; j0 < nv; j0++) {
        // As wide as it will go for each depth.
        let wide = nu;
        for (let j1 = j0; j1 < nv && wide > i0; j1++) {
          let i = i0;
          while (i < wide && cell[j1 * nu + i]) {
            i++;
          }
          wide = i;
          if (wide === i0) {
            break;
          }
          let fresh = 0;
          let all = 0;
          for (let j = j0; j <= j1; j++) {
            for (let k = i0; k < wide; k++) {
              all += size(k, j);
              fresh += cell[j * nu + k] === 1 ? size(k, j) : 0;
            }
          }
          const thin = Math.min(us[wide] - us[i0], vs[j1 + 1] - vs[j0]);
          const deep =
            street &&
            ring.length === 6 &&
            wings.length === 0 &&
            vs[j1 + 1] - vs[j0] > (us[wide] - us[i0]) * 1.3;
          const worth = (fresh + all * 0.05) * (deep ? 0.5 : 1);
          if (thin >= 1.8 && fresh > 4 && worth > best) {
            best = worth;
            pickd = [i0, wide, j0, j1 + 1];
          }
        }
      }
    }
    if (!pickd) {
      break;
    }
    const [i0, i1, j0, j1] = pickd;
    let a0 = nu;
    let a1 = 0;
    let b0 = nv;
    let b1 = 0;
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        if (cell[j * nu + i] === 1) {
          a0 = Math.min(a0, i);
          a1 = Math.max(a1, i + 1);
          b0 = Math.min(b0, j);
          b1 = Math.max(b1, j + 1);
          cell[j * nu + i] = 2;
        }
      }
    }
    const half = (list: Array<number>, a: number, b: number): number =>
      (list[a] + list[b]) / 2;
    const u0 = half(us, i0, a0);
    const u1 = half(us, i1, a1);
    const v0 = half(vs, j0, b0);
    const v1 = half(vs, j1, b1);
    const c = at((u0 + u1) / 2, (v0 + v1) / 2);
    const clippedU = a0 > i0 || a1 < i1;
    const clippedV = b0 > j0 || b1 < j1;
    const alongU =
      (wings.length === 0 && (street || v1 - v0 < (u1 - u0) * 1.3)) ||
      (clippedU !== clippedV ? clippedU : u1 - u0 >= v1 - v0);
    wings.push({
      box: {
        cx: c.x,
        cz: c.z,
        ux: alongU ? f.ux : -f.uz,
        uz: alongU ? f.uz : f.ux,
        hu: (alongU ? u1 - u0 : v1 - v0) / 2,
        hv: (alongU ? v1 - v0 : u1 - u0) / 2,
        fill: 1,
      },
      inner: alongU ? [a0 > i0, a1 < i1] : [b0 > j0, b1 < j1],
    });
  }
  const rest: Array<Array<P>> = [];
  let missed = 0;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      if (cell[j * nu + i] === 1) {
        missed += size(i, j);
        rest.push([
          at(us[i], vs[j]),
          at(us[i + 1], vs[j]),
          at(us[i + 1], vs[j + 1]),
          at(us[i], vs[j + 1]),
        ]);
      }
    }
  }
  return wings.length > 0 && missed < total * 0.2 ? {wings, rest} : null;
}

/** What there is of an outline on one side of a line through `f` along its
 *  length: `side` is 1 or -1. */
function halfOf(ring: Array<P>, f: Box, side: number): Array<P> {
  const off = (p: P): number =>
    ((p.z - f.cz) * f.ux - (p.x - f.cx) * f.uz) * side;
  const out: Array<P> = [];
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length];
    const [a, b] = [off(p), off(q)];
    if (a >= 0) {
      out.push(p);
    }
    if (a * b < 0) {
      const t = a / (a - b);
      out.push({x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t});
    }
  });
  return out;
}

/** From where to where along its ridge a roof goes that is cut to an outline,
 *  from the middle of `f`; or null if the outline does not cross that just
 *  twice, as one bent round a yard would not. */
function ridgeOf(ring: Array<P>, f: Box): [number, number] | null {
  const at: Array<number> = [];
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length];
    const a = (p.z - f.cz) * f.ux - (p.x - f.cx) * f.uz;
    const b = (q.z - f.cz) * f.ux - (q.x - f.cx) * f.uz;
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      at.push(
        (p.x + (q.x - p.x) * t - f.cx) * f.ux +
          (p.z + (q.z - p.z) * t - f.cz) * f.uz,
      );
    }
  });
  return at.length === 2 ? [Math.min(...at), Math.max(...at)] : null;
}

function pointIn(ring: Array<P>, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      a.z > z !== b.z > z &&
      x < a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x)
    ) {
      inside = !inside;
    }
  }
  return inside;
}

export async function buildBuildings(
  map: MapData,
  streets: Streets,
  quality: Quality,
): Promise<Buildings> {
  // Whatever is not near is all drawn in one go (render/distant.ts), so these
  // are no bigger than they need be: a whole one is drawn in full for its
  // nearest corner.
  const b = new MeshBuilder({
    cell: 130,
    low: false,
    rough: true,
  });
  /** The small parts, kept apart so they can be left out from far away. */
  const fine = new MeshBuilder({
    cell: 80,
    roofs: false,
    low: false,
    afar: false,
  });
  b.edges = new MeshBuilder({
    cell: 120,
    roofs: false,
    low: false,
    afar: false,
  });
  if (quality.trimmed > 0) {
    fine.only = b.edges.only = (x, z) => townness(x, z) >= quality.trimmed;
  }
  const {buildings, ground} = map;
  const ways = new Map(doorPaths(map).map(p => [p.building, p]));
  const index: Buildings["index"] = [];
  const signs: Array<SignSpot> = [];
  const v = (x: number, y: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z);
  const fort = map.landmarks.find(l => l.name === "Charles Fort")?.ring ?? [];
  const jamesFort =
    map.landmarks.find(l => l.name.startsWith("James' Fort"))?.ring ?? [];
  const chimneyColor = new Paint(PALETTE.chimney, LAYER.render);
  const stiltColor = new THREE.Color(PALETTE.stilt);
  const railColor = new THREE.Color(PALETTE.balconyRail);
  const gutter = new THREE.Color(PALETTE.gutter);
  const sillColor = new Paint(PALETTE.sill, LAYER.concrete);
  const frameWhite = new THREE.Color(PALETTE.frame);

  // Every outline first, and where they all are: a wall hard against the
  // house next door has no windows in it, and to know that each building
  // has to be able to ask about its neighbours.
  const rings: Array<Array<P> | null> = [];
  const areas: Array<number> = [];
  const near = new Map<number, Array<number>>();
  const CELLS = 16;
  const key = (x: number, z: number): number =>
    Math.floor(x / CELLS) * 100003 + Math.floor(z / CELLS);
  for (let i = 0; i < buildings.count; i++) {
    const start = buildings.starts[i];
    const n = buildings.counts[i];
    const ring: Array<P> = [];
    for (let k = 0; k < n; k++) {
      ring.push({
        x: buildings.coords[(start + k) * 2],
        z: buildings.coords[(start + k) * 2 + 1],
      });
    }
    let area = 0;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const p = ring[k];
      const q = ring[(k + 1) % n];
      area += p.x * q.z - q.x * p.z;
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
    area /= 2;
    areas.push(area);
    if (area < 4) {
      rings.push(null);
      continue;
    }
    rings.push(ring);
    for (let cx = Math.floor(x0 / CELLS); cx <= Math.floor(x1 / CELLS); cx++) {
      for (
        let cz = Math.floor(z0 / CELLS);
        cz <= Math.floor(z1 / CELLS);
        cz++
      ) {
        const at = cx * 100003 + cz;
        const list = near.get(at);
        if (list) {
          list.push(i);
        } else {
          near.set(at, [i]);
        }
      }
    }
  }
  const insideAnother = (
    self: number,
    x: number,
    z: number,
    tall: boolean,
  ): boolean => {
    for (const other of near.get(key(x, z)) ?? []) {
      const ring = rings[other];
      // A single-storey range built against a taller building hides only
      // the foot of its wall: the floors above still have their windows.
      if (tall && map.survey[other]?.storeys === 1) {
        continue;
      }
      if (other !== self && ring && pointIn(ring, x, z)) {
        return true;
      }
    }
    return false;
  };

  // One square of the map after another, so that each is done with before the
  // next: see MOST_KEPT in render/builder.ts.
  const SQUARE = 260;
  const square = Int32Array.from(
    rings,
    r =>
      Math.floor((r?.[0].x ?? 0) / SQUARE) * 4096 +
      Math.floor((r?.[0].z ?? 0) / SQUARE),
  );
  const order = rings
    .map((_, i) => i)
    .sort((p, q) => square[p] - square[q] || p - q);
  for (const i of order) {
    await breathe();
    const ring = rings[i];
    if (!ring) {
      continue;
    }
    const n = ring.length;
    const area = areas[i];
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of ring) {
      const y = heightAt(ground, p.x, p.z);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const box = boundingBox(ring, area);
    const kind = BUILDING_KINDS[buildings.meta.kind[i]] ?? "yes";
    const random = rng(buildings.meta.id[i] * 7919 + i);
    // A second run of chance for the trimmings, so that adding one does not
    // repaint the town.
    const trim = rng(buildings.meta.id[i] * 104729 + 11);
    const town = townness(box.cx, box.cz);
    const style = styleOf(
      kind,
      buildings.meta.levels[i],
      area,
      box,
      town,
      random,
    );
    const name =
      buildings.meta.name[i] === NO_NAME
        ? null
        : map.names[buildings.meta.name[i]];
    const seen = map.survey[i];
    if (
      kind === "ruins" &&
      (inRing(fort, box.cx, box.cz) || inRing(jamesFort, box.cx, box.cz))
    ) {
      // The roofless buildings of the two forts are built with the forts,
      // out of thick masonry: see world/landmarks.ts.
      continue;
    }
    if (isRuined(name)) {
      // So are these: see world/ruined.ts.
      continue;
    }
    if (inRing(fort, box.cx, box.cz)) {
      // Inside Charles Fort, and not a ruin: one of the few small stores
      // that have been roofed again. Bare stone, small windows.
      style.wallColor = vary(new THREE.Color(PALETTE.fortStone), random, 0.07);
      style.finish = LAYER.stone;
      style.upper = style.lower = LAYER.hole;
      style.windowWidth = 0.9;
      style.windowHeight = 1.4;
      style.ground = "blank";
      style.chimneys = false;
      style.levels = 1;
      style.wall = 3.2;
      style.roof = "gable";
    } else if (name && name in NAMED) {
      NAMED[name](style);
    } else if (seen) {
      applySurvey(style, seen, random);
    }

    if (!seen?.stable && (style.roof !== "none" || seen?.byHand)) {
      // A roof on posts can be gone under.
      solids.addBuilding(ring, kind === "roof" ? 1 : Infinity);
    }
    if (seen?.byHand || seen?.stable) {
      index.push({
        name,
        x: box.cx,
        z: box.cz,
        top: hi + 7,
        at: i,
        floor: hi,
        lo,
        colour: style.wallColor.getHexString(),
        houses: 1,
        home: true,
        seen: true,
        view: false,
      });
      continue;
    }
    if (seen?.stepped) {
      const bearing = ((style.view ?? 0) * Math.PI) / 180;
      const look = {x: Math.sin(bearing), z: -Math.cos(bearing)};
      let at = 0;
      let most = -Infinity;
      for (let k = 0; k < n; k++) {
        const p = ring[k];
        const q = ring[(k + 1) % n];
        const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        const faces = ((q.z - p.z) * look.x - (q.x - p.x) * look.z) / len;
        if (faces > most) {
          most = faces;
          at = k;
        }
      }
      const p = ring[at];
      const q = ring[(at + 1) % n];
      const r = ring[(at + 2) % n];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      // Level with the ground on the side toward the water.
      const floor =
        Math.min(heightAt(ground, p.x, p.z), heightAt(ground, q.x, q.z)) + 0.2;
      const top = steppedHouse(
        b,
        p,
        q,
        {x: (q.z - p.z) / len, z: -(q.x - p.x) / len},
        Math.hypot(r.x - q.x, r.z - q.z),
        lo - 0.6,
        floor,
        {
          wall: style.wallColor,
          roof: style.roofColor,
          panel: style.rail ?? railColor,
          floors: style.levels,
          block: seen.stepped === "block",
        },
        (x, z) => !insideAnother(i, x, z, false),
      );
      index.push({
        name,
        x: box.cx,
        z: box.cz,
        top,
        at: i,
        floor,
        lo,
        colour: style.wallColor.getHexString(),
        houses: 1,
        home: true,
        seen: true,
        view: true,
      });
      continue;
    }

    // Floor heights. A wall given its height outright is shared out evenly;
    // otherwise shops and old ground floors are the taller.
    const shopfront = style.ground === "shop" || style.ground === "pub";
    let groundFloor = shopfront ? BUILD.shopFloor : BUILD.groundFloor;
    let upperFloor = BUILD.upperFloor;
    if (style.wall > 0) {
      groundFloor = upperFloor = style.wall / style.levels;
    } else {
      style.wall = groundFloor + (style.levels - 1) * upperFloor;
    }
    // The floor is level with the uphill side, so on a slope the downhill
    // wall is the taller one — as it is on every street that climbs out of
    // the town.
    let floor = Math.max(lo, hi - 0.3);
    // But a front door on a street opens at the height of the pavement.
    const door = map.fronts[i];
    let fromStreet = false;
    if (door) {
      const spot = streets.at(door[0], door[1]);
      if (spot && spot.d < 5) {
        const step = spot.y + (spot.pave > 0.35 ? 0.13 : 0.02);
        // The storeys were counted from the street, so that is where they
        // start, however far the hill climbs behind.
        if (Math.abs(step - floor) < 12) {
          floor = step;
          fromStreet = true;
        }
      }
    }
    // Off the street it opens a step above the drive.
    const way = ways.get(i);
    if (way && !fromStreet) {
      const ground0 = heightAt(ground, way.door[0], way.door[1]);
      floor = Math.min(ground0 + 0.6, Math.max(ground0 + 0.1, floor));
    }
    // With a view, they were counted from the side that has it, which is
    // the downhill one.
    if (style.view !== null) {
      floor = Math.min(
        floor,
        Math.max(lo + 0.2, hi - (style.levels - 1) * upperFloor),
      );
    }
    if (style.low !== null) {
      floor = lo + style.low;
    }
    const seed = trim();
    const weather =
      kind === "ruins"
        ? 1
        : town > 0.3
          ? 0.45 + trim() * 0.55
          : 0.25 + trim() * 0.5;
    b.wall(floor, floor + style.wall, seed, weather);
    fine.wall(floor, floor + style.wall, seed, weather * 0.7);
    const eave = floor + style.wall;
    const foot = lo - 0.6;
    if (style.roof === "none") {
      // Only its walls: the inside is open to the sky.
      ring.forEach((p, k) => solids.add([p, ring[(k + 1) % n]], eave));
    }
    const levelBase = (level: number): number =>
      floor +
      (level <= 0
        ? level * upperFloor
        : groundFloor + (level - 1) * upperFloor);

    // Which wall is the front: the one the map builder found facing the
    // street, or failing that the longest.
    let frontAt = -1;
    let longestAt = 0;
    let longest = 0;
    const front = map.fronts[i];
    let frontGap = 4;
    for (let k = 0; k < n; k++) {
      const p = ring[k];
      const q = ring[(k + 1) % n];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      if (len > longest) {
        longest = len;
        longestAt = k;
      }
      if (front) {
        const d = Math.hypot(
          (p.x + q.x) / 2 - front[0],
          (p.z + q.z) / 2 - front[1],
        );
        if (d < frontGap) {
          frontGap = d;
          frontAt = k;
        }
      }
    }
    const onStreet = frontAt >= 0;
    if (!onStreet) {
      frontAt = longestAt;
    }

    // The roof's lie. In the streets a ridge runs along the street whatever
    // shape the plot is — a narrow house on a deep plot still shows the
    // road its eaves, not its gable — unless it was seen to do otherwise.
    let frame = box;
    if (style.roof === "gable" && onStreet && (style.surveyed || town > 0.25)) {
      const p = ring[frontAt];
      const q = ring[(frontAt + 1) % n];
      const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      let ux = (q.x - p.x) / len;
      let uz = (q.z - p.z) / len;
      if (style.gableToStreet) {
        [ux, uz] = [-uz, ux];
      }
      frame = frameAlong(ring, ux, uz, area);
    }
    let runs: Array<Omit<Wing, "rise">> = [{box: frame, inner: [false, false]}];
    /** Corners left over from the wings, too small for a roof. */
    let rest: Array<Array<P>> = [];
    // A hip needs room to slope in from every side. Where there is none it
    // is built as wings too.
    // One nearly as wide as it is long comes almost to a point: a little less,
    // or there is no top left to speak of and it would be made flat.
    const share = ring.length > 4 && box.hu < box.hv * 1.2 ? 0.68 : 0.75;
    const hipBy = Math.min(box.hv * share, BUILD.maxRise / style.pitch);
    if (
      (style.roof === "gable" && frame.fill < BUILD.gableFill) ||
      (style.roof === "hip" && !inset(ring, hipBy, area))
    ) {
      const found = wingsOf(
        ring,
        style.roof === "gable" ? frame : box,
        frame !== box,
      );
      if (found) {
        style.roof = "gable";
        ({wings: runs, rest} = found);
      } else if (frame.fill < 0.8) {
        style.roof = "hip";
      }
    }
    const gabled = style.roof === "gable";
    const firstRise = Math.min(BUILD.maxRise, runs[0].box.hv * style.pitch);
    const wings: Array<Wing> = runs.map(w => ({
      ...w,
      rise: gabled ? Math.min(firstRise, w.box.hv * style.pitch) : 0,
    }));
    const roofLayer = style.metalRoof ? LAYER.corrugated : LAYER.slate;
    frame = wings[0].box;
    // One ridge over an outline that steps in and out: the slates stop where
    // the walls do, or they would hang out over the yard.
    const hangs = (1 - frame.fill) * frame.hu * frame.hv * 4;
    const cut =
      gabled &&
      !style.clipped &&
      wings.length === 1 &&
      frame.fill < 1 &&
      hangs > BUILD.hangs &&
      !style.shell
        ? inset(ring, -BUILD.overhang, area)
        : null;
    const span = cut && ridgeOf(cut, frame);
    let vx = -frame.uz;
    let vz = frame.ux;
    let rise = wings[0].rise;
    const across = (x: number, z: number): number =>
      (x - frame.cx) * vx + (z - frame.cz) * vz;
    const inWing = (w: Wing, x: number, z: number): [number, number] => [
      (x - w.box.cx) * w.box.ux + (z - w.box.cz) * w.box.uz,
      (z - w.box.cz) * w.box.ux - (x - w.box.cx) * w.box.uz,
    ];
    /** How far back from one end of a roof its ridge stops, if the point of
     *  the gable there is cut off. The slope up to it is as steep as the sides,
     *  so that is also half the width of the cut. */
    const clip = (w: Wing, su: number): number => {
      const bearing = ((style.view ?? 0) * Math.PI) / 180;
      const to =
        (w.box.ux * Math.sin(bearing) - w.box.uz * Math.cos(bearing)) * su;
      return style.view === null || to > 0.5 ? style.clipped * w.box.hv : 0;
    };
    /** The height of the underside of the roof over a spot on a wall. */
    const roofOver = (x: number, z: number): number => {
      let y = eave;
      for (const w of wings) {
        const [u, a] = inWing(w, x, z);
        if (Math.abs(u) < w.box.hu + 0.35) {
          const back = clip(w, Math.sign(u));
          const off = Math.max(
            Math.abs(a),
            back ? Math.abs(u) - w.box.hu + back : 0,
          );
          y = Math.max(y, eave + w.rise * (1 - off / w.box.hv));
        }
      }
      return y;
    };

    // A long building in the painted streets is a row of houses, each its
    // own colour, even where the map has drawn the row as one block. Not
    // one that was looked at, though: that is the colour it was seen to be.
    const terraced =
      !style.surveyed &&
      town > 0.25 &&
      box.hu * 2 > BUILD.houseWidth * 1.8 &&
      kind !== "church";
    const houses = terraced
      ? Math.max(2, Math.round((box.hu * 2) / BUILD.houseWidth))
      : 1;
    const houseColors: Array<THREE.Color> = [style.wallColor];
    for (let h = 1; h < houses; h++) {
      const painted = random() < town * BUILD.paintedShare + 0.04;
      houseColors.push(
        vary(
          new THREE.Color(
            pick(painted ? PALETTE.brightWalls : PALETTE.plainWalls, random()),
          ),
          random,
          0.05,
        ),
      );
    }
    const colorAt = (x: number, z: number): THREE.Color => {
      if (houses === 1) {
        return style.wallColor;
      }
      const along =
        ((x - box.cx) * box.ux + (z - box.cz) * box.uz + box.hu) / (box.hu * 2);
      return houseColors[
        Math.min(houses - 1, Math.max(0, Math.floor(along * houses)))
      ];
    };
    // Hung slates stop at the first floor: under them the wall is rendered.
    const slateHung = style.finish === LAYER.slate && style.levels > 1;
    const underSlates = new THREE.Color(PALETTE.underSlates);

    const banded = trim() < TRIM.band || style.band !== null;
    const bandColor = (style.band ?? style.trim ?? pick(BANDS, trim()))
      .clone()
      .multiplyScalar(0.92);
    const quoined = style.levels > 1 && trim() < TRIM.quoins;
    const quoinColor = style.trim ?? frameWhite;
    const flowery =
      town > 0.4 && trim() < TRIM.flowers && style.ground !== "blank";

    // ---- walls ------------------------------------------------------------
    for (let k = 0; k < n; k++) {
      const p = ring[k];
      const q = ring[(k + 1) % n];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      if (len < 0.05) {
        continue;
      }
      const dx = (q.x - p.x) / len;
      const dz = (q.z - p.z) / len;
      const f = new Face(b, p.x, p.z, dx, dz, eave + BUILD.maxRise + 1);
      const midX = (p.x + q.x) / 2;
      const midZ = (p.z + q.z) / 2;
      const isFront = k === frontAt;
      // Hard against the house next door: a party wall, with nothing in it.
      const blocked = insideAnother(
        i,
        midX + f.nx * 0.7,
        midZ + f.nz * 0.7,
        style.levels > 1,
      );
      // The run of roof over this wall: the one whose edge it stands under.
      const over =
        wings.find(w => {
          const [u, a] = inWing(w, midX - f.nx * 0.4, midZ - f.nz * 0.4);
          return Math.abs(u) < w.box.hu && Math.abs(a) < w.box.hv;
        }) ?? wings[0];
      const alongRidge = Math.abs(dx * over.box.ux + dz * over.box.uz) > 0.7;
      const bearing = ((style.view ?? 0) * Math.PI) / 180;
      const viewed =
        style.view !== null &&
        len > 2.6 &&
        !blocked &&
        f.nx * Math.sin(bearing) - f.nz * Math.cos(bearing) > 0.75;
      const p0 = ring[frontAt];
      const q0 = ring[(frontAt + 1) % n];
      const facesStreet =
        dx * (q0.x - p0.x) + dz * (q0.z - p0.z) >
        0.75 * Math.hypot(q0.x - p0.x, q0.z - p0.z);
      const rear = style.rearColor && !facesStreet;
      const edgeColor = colorAt(midX, midZ);

      // On a hill a house is a floor taller at the back: as many storeys
      // below the door as there is wall standing clear for.
      let lowest = 0;
      if (!style.stilts && !isFront && kind !== "church") {
        const earth = Math.max(
          heightAt(ground, p.x + f.nx, p.z + f.nz),
          heightAt(ground, midX + f.nx, midZ + f.nz),
          heightAt(ground, q.x + f.nx, q.z + f.nz),
        );
        while (lowest > -4 && levelBase(lowest - 1) > earth - 0.35) {
          lowest--;
        }
      }
      // The plinth: plain wall from below the ground up to the floor.
      if (!style.stilts) {
        f.rect(
          0,
          len,
          foot,
          levelBase(lowest),
          0,
          style.lowerColor ?? (slateHung ? underSlates : edgeColor),
          style.lowerColor
            ? style.lowerFinish
            : slateHung
              ? LAYER.render
              : style.finish,
        );
      }

      let bays = viewed
        ? Math.max(1, Math.round(len / BUILD.viewBay))
        : isFront && style.bays > 0
          ? style.bays
          : Math.max(1, Math.round(len / BUILD.bay));
      while (bays > 1 && len / bays < style.windowWidth + 0.45) {
        bays--;
      }
      // A gable end has few windows; a wall too short for one has none.
      const glazed =
        !blocked &&
        !style.bare &&
        len >= 2.2 &&
        (isFront ||
          style.gableWindows ||
          !(style.roof === "gable" && !alongRidge && random() < 0.7));
      const perHouse = Math.max(1, Math.round(bays / houses));
      const anyBay =
        bays >= 3 ? Math.floor(random() * bays) : random() < 0.5 ? 0 : bays - 1;
      // They are counted from the right, looking at them from outside.
      const doorBay =
        style.doorAt === null ? anyBay : style.doorAt === "left" ? bays - 1 : 0;
      const archBay = doorBay === 0 ? bays - 1 : 0;
      /** The doors in this wall, which its trimmings stop at. */
      const doors: Array<[number, number]> = [];

      for (let level = lowest; level < style.levels; level++) {
        const y0 = levelBase(level);
        const y1 = level === style.levels - 1 ? eave : levelBase(level + 1);
        const height = y1 - y0;
        const rendered = slateHung && level <= 0;
        if (style.stilts && level === 0) {
          // Open underneath: a row of posts down into the ground or the
          // water, and the underside of the floor they carry.
          const posts = Math.max(1, Math.round(len / BUILD.stiltSpacing));
          for (let post = 0; post <= posts; post++) {
            const at = f.at((len * post) / posts, foot, -BUILD.stiltWidth / 2);
            b.box(
              at.x,
              foot,
              at.z,
              dx,
              dz,
              BUILD.stiltWidth,
              BUILD.stiltWidth,
              y1 - foot,
              stiltColor,
            );
          }
          b.tri(
            v(box.cx, y1, box.cz),
            v(p.x, y1, p.z),
            v(q.x, y1, q.z),
            {x: 0, y: -1, z: 0},
            stiltColor.clone().multiplyScalar(0.6),
          );
          continue;
        }
        if (
          style.balconies &&
          !blocked &&
          level > 0 &&
          (style.view === null
            ? level === 1 || level === style.levels - 1
            : viewed)
        ) {
          // A balcony the length of the wall: its floor, and a glass rail.
          const out = BUILD.balconyDepth;
          f.box(0, len, y0 - 0.18, y0, out, stiltColor);
          f.rim(
            0,
            len,
            y0,
            y0 + BUILD.balconyRail,
            out - 0.06,
            out,
            style.rail ?? railColor,
          );
          f.rect(
            0,
            len,
            y0,
            y0 + BUILD.balconyRail,
            out,
            style.rail ?? railColor,
          );
        }
        // A top floor set apart from those below it: zinc over timber, say.
        const topFloor =
          style.topColor !== null &&
          style.levels > 1 &&
          level === style.levels - 1;
        const finish = rear
          ? topFloor && style.rearTop
            ? LAYER.plain
            : style.rearFinish
          : level <= 0 && style.lowerColor
            ? style.lowerFinish
            : topFloor
              ? LAYER.plain
              : rendered
                ? LAYER.render
                : style.finish;

        if (isFront && level === 0 && !blocked && shopfront && len >= 3) {
          shopFront(f, len, y0, height, style, edgeColor, finish, signs);
          continue;
        }
        const below = isFront && level === 0 && !blocked ? style.below : null;
        const across = below?.length ?? bays;
        // The wall runs one way or the other, and it is told from the left.
        const fromLeft = dx * f.nz - dz * f.nx > 0;
        const letter = below?.indexOf("d") ?? -1;
        const entry = !below
          ? doorBay
          : fromLeft
            ? letter
            : across - 1 - letter;
        for (let bay = 0; bay < across; bay++) {
          const a0 = (len * bay) / across;
          const a1 = (len * (bay + 1)) / across;
          const centre = (a0 + a1) / 2;
          const room = a1 - a0;
          const color = rear
            ? topFloor && style.rearTop
              ? style.rearTop
              : style.rearColor!
            : level <= 0 && style.lowerColor
              ? style.lowerColor
              : topFloor
                ? (style.topColor ?? style.wallColor)
                : rendered
                  ? underSlates
                  : houses > 1
                    ? colorAt(p.x + dx * centre, p.z + dz * centre)
                    : style.wallColor;
          let hole: Hole | null = null;
          const layer =
            level === 0
              ? style.lower
              : level < 0 && style.upper < 0
                ? style.lower
                : style.upper;
          const streetDoor = isFront && level === 0 && !blocked;
          const isDoor =
            streetDoor &&
            (bay === entry || (houses > 1 && bay % perHouse === 0));
          if (viewed && (level > 0 || !isDoor)) {
            // Glass from the floor to nearly the ceiling.
            hole = windowIn(
              f,
              centre,
              Math.min(3, room - 0.35),
              y0 + 0.12,
              Math.min(2.25, height - 0.4),
              LAYER.casement,
              style,
              color,
              false,
            );
          } else if (streetDoor && style.ground === "garage") {
            if (bay === Math.floor(across / 2)) {
              hole = garageDoor(f, centre, room, y0, height, style, color);
              if (hole) {
                doors.push([hole.a0, hole.a1]);
              }
            }
          } else if (streetDoor && style.ground === "blank") {
            hole = null;
          } else if (streetDoor && style.ground === "church" && isDoor) {
            hole = windowIn(
              f,
              centre,
              Math.min(2.2, room - 0.4),
              y0,
              Math.min(4.2, height - 0.8),
              LAYER.lancet,
              style,
              color,
              false,
            );
          } else if (isDoor && room >= 1.5) {
            hole = doorIn(f, centre, y0, height, style, color, frameWhite);
            doors.push([hole.a0 - 0.12, hole.a1 + 0.12]);
          } else if (
            streetDoor &&
            style.ground === "arch" &&
            bay === archBay &&
            room >= 2.4
          ) {
            hole = archIn(f, centre, room, y0, height, color);
            doors.push([hole.a0, hole.a1]);
          } else if (glazed && layer >= 0) {
            const church = layer === LAYER.lancet;
            const sill = y0 + (church ? 1.7 : level === 0 ? 0.95 : 0.85);
            const w = Math.min(style.windowWidth, room - 0.45);
            const h = Math.min(style.windowHeight, y1 - sill - 0.3);
            if (w >= 0.5 && h >= 0.5) {
              hole = windowIn(f, centre, w, sill, h, layer, style, color, true);
              if (flowery && isFront && level === 1 && bay % 2 === 0) {
                // A trough of flowers on the sill.
                const at = f.at(centre, sill + 0.12, 0.16);
                fine.box(at.x, sill, at.z, dx, dz, w, 0.2, 0.16, TROUGH);
                flowers(
                  fine,
                  {x: at.x, y: sill + 0.2, z: at.z},
                  {x: dx, z: dz},
                  {x: f.nx, z: f.nz},
                  w * 0.95,
                  trim,
                );
              }
            }
          }
          f.panel(a0, a1, y0, y1, color, finish, hole);
          if (style.strip && hole && facesStreet && !isDoor) {
            for (const [s0, s1] of [
              [y0, hole.y0],
              [hole.y1, y1],
            ]) {
              f.rim(hole.a0, hole.a1, s0, s1, 0, 0.03, style.strip);
              f.rect(hole.a0, hole.a1, s0, s1, 0.03, style.strip, LAYER.planks);
            }
          }
        }
      }

      if (isFront && !blocked && gabled) {
        if (style.peak && alongRidge) {
          // Two houses under one gable: the one it is on the left of draws
          // it, over the wall between them.
          const beside = (a: number): boolean => {
            const at = f.at(a, 0, -1);
            return insideAnother(i, at.x, at.z, false);
          };
          const shared = style.peak === "plain";
          const left = shared && beside(-1);
          const right = shared && beside(len + 1);
          if (right || !left) {
            peak(
              f,
              left || right ? len : len * (doorBay * 2 < bays ? 0.7 : 0.3),
              Math.min(
                ESTATE.peak[style.peak],
                len * ESTATE.peak.share * (shared ? 2 : 1),
              ),
              eave,
              over.rise / over.box.hv,
              style,
            );
          }
        }
        if (style.bayWindow && bays > 1) {
          const far = doorBay * 2 < bays ? bays - 1 : 0;
          bayWindow(f, (len * (far + 0.5)) / bays, floor, style, frameWhite);
        }
        if (style.porch && doors.length) {
          porch(f, (doors[0][0] + doors[0][1]) / 2, floor, style, frameWhite);
        }
      }
      if (style.fascia && !blocked) {
        f.box(
          -0.5,
          len + 0.5,
          eave - style.fasciaDeep,
          eave,
          0.5,
          style.fascia,
        );
      }
      if (isFront && style.wallSign && !blocked) {
        const y = floor + groundFloor + 0.28;
        signs.push({
          text: style.wallSign,
          color: style.signColor,
          board: style.wallColor,
          position: f.at(len / 2, y, 0.03),
          along: {x: -dx, z: -dz},
          facing: {x: f.nx, z: f.nz},
          width: len * 0.5,
          height: 0.85,
        });
      }
      const plastered =
        style.finish === LAYER.render || style.finish === LAYER.pebbledash;
      if (!blocked && len > 1.2 && plastered && !style.stilts) {
        const ff = new Face(fine, p.x, p.z, dx, dz, eave + BUILD.maxRise + 1);
        if (style.brickFoot) {
          const top = floor + ESTATE.brickFoot;
          let from = 0;
          for (const to of [...doors, [len, len]]) {
            ff.rim(from, to[0], foot, top, 0, 0.03, BRICK_FOOT);
            ff.rect(from, to[0], foot, top, 0.03, BRICK_FOOT, LAYER.brick);
            from = to[1];
          }
        }
        // A band of plaster along the foot of the wall, painted darker.
        if (banded && !style.brickFoot && !(isFront && shopfront)) {
          let from = 0;
          for (const d of doors) {
            ff.box(
              from,
              d[0],
              Math.max(foot, floor - 0.5),
              floor + 0.42,
              0.025,
              bandColor,
            );
            from = d[1];
          }
          ff.box(
            from,
            len,
            Math.max(foot, floor - 0.5),
            floor + 0.42,
            0.025,
            bandColor,
          );
        }
        // Raised corner stones, long and short by turns.
        if (quoined) {
          const base =
            isFront && shopfront ? floor + groundFloor : floor + 0.44;
          for (let y = base, c = 0; y + 0.3 < eave - 0.1; y += 0.34, c++) {
            const w = c % 2 ? 0.26 : 0.4;
            ff.box(0, w, y, y + 0.3, 0.028, quoinColor);
            ff.box(len - w, len, y, y + 0.3, 0.028, quoinColor);
          }
        }
      }
      const dished = trim() < TRIM.dish && style.upper >= 0;
      if (isFront && !blocked && dished && !shopfront) {
        const y = levelBase(style.levels - 1) + 2.1;
        const at = f.at(
          len * (random() < 0.5 ? 0.07 : 0.93),
          Math.min(y, eave - 0.4),
        );
        dish(fine, at, {x: f.nx, z: f.nz});
      }

      // From the eaves up to the underside of the roof: under a ridge that
      // is the pointed part of a gable end, and it follows the wall whatever
      // shape the outline is, so no gap is ever left under the slates.
      if (gabled) {
        const stops = [0, len];
        for (const w of wings) {
          const vp = inWing(w, p.x, p.z)[1];
          const vq = inWing(w, q.x, q.z)[1];
          const corners = style.clipped
            ? [-1, 1].map(side => side * style.clipped * w.box.hv)
            : [];
          for (const line of [-w.box.hv, 0, w.box.hv, ...corners]) {
            const t = (line - vp) / (vq - vp);
            if (t > 0.001 && t < 0.999) {
              stops.push(t * len);
            }
          }
        }
        stops.sort((s0, s1) => s0 - s1);
        const color = rear
          ? (style.rearTop ?? style.rearColor!)
          : slateHung
            ? style.wallColor
            : edgeColor;
        const layer = rear
          ? style.rearTop
            ? LAYER.plain
            : style.rearFinish
          : style.finish;
        const over1 = (a: number): number =>
          roofOver(p.x + dx * a, p.z + dz * a);
        for (let c = 0; c + 1 < stops.length; c++) {
          const s0 = stops[c];
          const s1 = stops[c + 1];
          const y0 = over1(s0 + 0.001);
          const y1 = over1(s1 - 0.001);
          if (s1 - s0 < 0.02 || Math.max(y0, y1) - eave < 0.02) {
            continue;
          }
          b.quad(
            f.at(s0, eave),
            f.at(s1, eave),
            f.at(s1, y1),
            f.at(s0, y0),
            {x: f.nx, y: 0, z: f.nz},
            color,
            f.uv(layer, s0, eave),
            f.uv(layer, s1, eave),
            f.uv(layer, s1, y1),
            f.uv(layer, s0, y0),
          );
        }
      }
      // A gutter along the eaves, where there are eaves.
      const eaves =
        style.roof === "hip" || (style.roof === "gable" && alongRidge);
      if (eaves && !style.shell && !blocked && style.levels > 0) {
        // Fascia, gutter, and a pipe down at one end to a shoe in the
        // pavement.
        const drip = style.roof === "gable" ? BUILD.overhang : HIP_OVER;
        // Where the wall is set back, so is the edge of the roof, higher up.
        const back = span
          ? Math.max(0, over.box.hv - Math.abs(inWing(over, midX, midZ)[1]))
          : 0;
        const y =
          eave -
          ((drip - back) / Math.max(0.5, over.box.hv)) * over.rise -
          0.03;
        const e0 = f.at(0, y, drip - 0.02);
        const e1 = f.at(len, y, drip - 0.02);
        const out = {x: f.nx, y: 0, z: f.nz};
        sweep(fine, e0, e1, out, UP, GUTTER, gutter);
        const end = seed < 0.5 ? 0.18 : len - 0.18;
        const pipe = f.at(end, 0, 0.09);
        const hopper = f.at(end, 0, drip + 0.04);
        if (len > 3) {
          sweep(
            fine,
            {x: hopper.x, y: y - 0.06, z: hopper.z},
            {x: pipe.x, y: y - 0.45, z: pipe.z},
            {x: dx, y: 0, z: dz},
            out,
            PIPE,
            gutter,
          );
          drum(
            fine,
            pipe.x,
            floor - 0.05,
            pipe.z,
            0.042,
            0.042,
            y - 0.4 - floor,
            6,
            gutter,
            null,
          );
        }
      }
    }

    // ---- roof -------------------------------------------------------------
    let top = eave;
    for (const corner of rest) {
      b.quad(
        v(corner[0].x, eave + 0.02, corner[0].z),
        v(corner[1].x, eave + 0.02, corner[1].z),
        v(corner[2].x, eave + 0.02, corner[2].z),
        v(corner[3].x, eave + 0.02, corner[3].z),
        UP,
        new Paint(style.roofColor, LAYER.felt),
      );
    }
    for (const wing of style.roof === "gable" ? wings : []) {
      const first = wing === wings[0];
      frame = wing.box;
      vx = -frame.uz;
      vz = frame.ux;
      rise = wing.rise;
      if (rise < 0.05) {
        continue;
      }
      top = eave + rise;
      const o = BUILD.overhang;
      /** How far the slates hang past the gable ends. */
      const verge = town > 0.25 ? TRIM.verge[1] : TRIM.verge[0];
      const past = (su: number): number =>
        wing.inner[su < 0 ? 0 : 1] ? 0 : verge;
      const drop = (o / frame.hv) * rise;
      const corner = (
        su: number,
        sv: number,
        y: number,
        extra: number,
      ): THREE.Vector3 =>
        v(
          frame.cx +
            frame.ux * su * (frame.hu + past(su)) +
            vx * sv * (frame.hv + extra),
          y,
          frame.cz +
            frame.uz * su * (frame.hu + past(su)) +
            vz * sv * (frame.hv + extra),
        );
      const ends = [clip(wing, -1), clip(wing, 1)];
      const ridge = (su: number): THREE.Vector3 => {
        const back = ends[su < 0 ? 0 : 1];
        const out = su * (frame.hu + (back ? -back : past(su)));
        return v(frame.cx + frame.ux * out, top, frame.cz + frame.uz * out);
      };
      const slope = Math.hypot(rise, frame.hv);
      const tile = TILE[roofLayer];
      const across0 = (frame.hu + o) / tile;
      const down = (slope * (1 + o / frame.hv)) / tile;
      if (cut && span) {
        const mid = {x: frame.cx, z: frame.cz};
        const {ux, uz, hv} = frame;
        const [side, high] = [{x: vx, z: vz}, top];
        const lift = (p: P, sink = 0): THREE.Vector3 => {
          const off = Math.abs((p.x - mid.x) * side.x + (p.z - mid.z) * side.z);
          return v(p.x, high - (off / hv) * wing.rise - sink, p.z);
        };
        const edge =
          style.verge ?? style.trim ?? (seed < 0.6 ? frameWhite : gutter);
        for (const sv of [-1, 1]) {
          const half = halfOf(cut, frame, sv);
          const up = {
            x: (side.x * sv * rise) / slope,
            y: hv / slope,
            z: (side.z * sv * rise) / slope,
          };
          const uv = (p: P): ReturnType<typeof tiled> => {
            const [x, z] = [p.x - mid.x, p.z - mid.z];
            const off = Math.abs(x * side.x + z * side.z);
            return tiled(
              roofLayer,
              (x * ux + z * uz + frame.hu) / tile,
              (off * slope) / hv / tile,
            );
          };
          const flat = half.map(p => new THREE.Vector2(p.x, p.z));
          for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) {
            const [p, q, r] = t.map(k => half[k]);
            b.tri(
              lift(p),
              lift(q),
              lift(r),
              up,
              style.roofColor,
              uv(p),
              uv(q),
              uv(r),
            );
            b.tri(
              lift(p, TRIM.roofThick),
              lift(q, TRIM.roofThick),
              lift(r, TRIM.roofThick),
              {x: -up.x, y: -up.y, z: -up.z},
              edge.clone().multiplyScalar(0.8),
            );
          }
          half.forEach((p, k) => {
            const q = half[(k + 1) % half.length];
            const long = Math.hypot(q.x - p.x, q.z - p.z);
            const along = lift(p).y > high - 0.01 && lift(q).y > high - 0.01;
            if (long < 0.02 || along) {
              return;
            }
            b.quad(
              lift(p),
              lift(q),
              lift(q, TRIM.roofThick),
              lift(p, TRIM.roofThick),
              {x: (q.z - p.z) / long, y: 0, z: -(q.x - p.x) / long},
              edge,
            );
          });
        }
        // What stands on it is spaced out along what there is of the ridge.
        const middle = (span[0] + span[1]) / 2;
        frame = {
          ...frame,
          cx: frame.cx + ux * middle,
          cz: frame.cz + uz * middle,
          hu: (span[1] - span[0]) / 2 - verge,
        };
      }
      const snipped = ends.some(back => back > 0);
      if (snipped && !style.shell) {
        const {hu, hv, ux, uz} = frame;
        const edge =
          style.verge ?? style.trim ?? (seed < 0.6 ? frameWhite : gutter);
        const under = (p: THREE.Vector3): THREE.Vector3 =>
          v(p.x, p.y - TRIM.roofThick, p.z);
        /** One end of the cut: out at the verge, where the two slopes meet. */
        const snip = (su: number, sv: number): THREE.Vector3 => {
          const wide = ends[su < 0 ? 0 : 1] + past(su);
          return corner(su, sv, top - (wide / hv) * rise, wide - hv);
        };
        /** One slope, whatever its shape: its slates, its underside and the
         *  edges of it that are not up against another. */
        const face = (
          spots: ReadonlyArray<THREE.Vector3>,
          n: THREE.Vector3Like,
          uv: (p: THREE.Vector3) => ReturnType<typeof tiled>,
          bare: number,
        ): void => {
          const down = {x: -n.x, y: -n.y, z: -n.z};
          const dark = edge.clone().multiplyScalar(0.8);
          for (let k = 1; k + 1 < spots.length; k++) {
            const [p, q, r] = [spots[0], spots[k], spots[k + 1]];
            b.tri(p, q, r, n, style.roofColor, uv(p), uv(q), uv(r));
            b.tri(under(p), under(q), under(r), down, dark);
          }
          for (let k = 0; k < bare; k++) {
            const [p, q] = [spots[k], spots[k + 1]];
            const long = Math.hypot(q.x - p.x, q.z - p.z) || 1;
            const out = {x: (q.z - p.z) / long, y: 0, z: -(q.x - p.x) / long};
            // Away from the middle of the roof, whichever way round this goes.
            const way =
              out.x * (p.x - frame.cx) + out.z * (p.z - frame.cz) < 0 ? -1 : 1;
            b.quad(
              p,
              q,
              under(q),
              under(p),
              {x: out.x * way, y: 0, z: out.z * way},
              edge,
            );
          }
        };
        const spot = (p: THREE.Vector3): [number, number] => [
          (p.x - frame.cx) * ux + (p.z - frame.cz) * uz,
          Math.abs((p.x - frame.cx) * vx + (p.z - frame.cz) * vz),
        ];
        for (const sv of [-1, 1]) {
          const low = (su: number): THREE.Vector3 =>
            corner(su, sv, eave - drop, o);
          // Up one end, along the gutter and up the other, then the ridge.
          const spots = [
            ...(ends[0] ? [snip(-1, sv)] : [ridge(-1)]),
            low(-1),
            low(1),
            ...(ends[1] ? [snip(1, sv)] : [ridge(1)]),
          ];
          const bare = spots.length - 1;
          if (ends[1]) {
            spots.push(ridge(1));
          }
          if (ends[0]) {
            spots.push(ridge(-1));
          }
          face(
            spots,
            {
              x: (vx * sv * rise) / slope,
              y: hv / slope,
              z: (vz * sv * rise) / slope,
            },
            p => {
              const [u, off] = spot(p);
              return tiled(
                roofLayer,
                (u + hu + o) / tile,
                (off * slope) / hv / tile,
              );
            },
            bare,
          );
        }
        for (const su of [-1, 1]) {
          const back = ends[su < 0 ? 0 : 1];
          if (!back) {
            continue;
          }
          face(
            [snip(su, -1), snip(su, 1), ridge(su)],
            {
              x: (ux * su * rise) / slope,
              y: hv / slope,
              z: (uz * su * rise) / slope,
            },
            p => {
              const [u] = spot(p);
              const side = (p.x - frame.cx) * vx + (p.z - frame.cz) * vz + hv;
              return tiled(
                roofLayer,
                side / tile,
                ((Math.abs(u) - hu + back) * slope) / hv / tile,
              );
            },
            1,
          );
        }
      }
      for (const sv of style.shell || snipped || (cut && span) ? [] : [-1, 1]) {
        b.quad(
          corner(-1, sv, eave - drop, o),
          corner(1, sv, eave - drop, o),
          ridge(1),
          ridge(-1),
          {
            x: (vx * sv * rise) / slope,
            y: frame.hv / slope,
            z: (vz * sv * rise) / slope,
          },
          style.roofColor,
          tiled(roofLayer, 0, down),
          tiled(roofLayer, across0 * 2, down),
          tiled(roofLayer, across0 * 2, 0),
          tiled(roofLayer, 0, 0),
        );
        // The roof is a slab: its underside, its edge along the gutter and
        // its two sloping ends.
        const under = (p: THREE.Vector3): THREE.Vector3 =>
          v(p.x, p.y - TRIM.roofThick, p.z);
        const a = corner(-1, sv, eave - drop, o);
        const c = corner(1, sv, eave - drop, o);
        const edge =
          style.verge ?? style.trim ?? (seed < 0.6 ? frameWhite : gutter);
        b.quad(
          under(a),
          under(c),
          under(ridge(1)),
          under(ridge(-1)),
          {
            x: (-vx * sv * rise) / slope,
            y: -frame.hv / slope,
            z: (-vz * sv * rise) / slope,
          },
          edge.clone().multiplyScalar(0.8),
        );
        b.quad(a, c, under(c), under(a), {x: vx * sv, y: 0, z: vz * sv}, edge);
        for (const su of [-1, 1]) {
          const p = su < 0 ? a : c;
          b.quad(
            p,
            ridge(su),
            under(ridge(su)),
            under(p),
            {x: frame.ux * su, y: 0, z: frame.uz * su},
            edge,
          );
        }
        if (first && !style.attic && rise > 1.4 && trim() < TRIM.rooflight) {
          rooflight((trim() - 0.5) * frame.hu, sv);
        }
      }
      if (!style.shell) {
        sweep(
          fine,
          ridge(-1),
          ridge(1),
          {x: vx, y: 0, z: vz},
          UP,
          RIDGE,
          seed < 0.3 && !style.metalRoof
            ? CLAY
            : style.roofColor.clone().multiplyScalar(0.85),
        );
      }
      // Where it runs in under a higher roof, the end is closed off.
      for (const su of style.shell ? [] : [-1, 1]) {
        if (wing.inner[su < 0 ? 0 : 1]) {
          b.tri(
            corner(su, -1, eave, 0),
            corner(su, 1, eave, 0),
            ridge(su),
            {x: frame.ux * su, y: 0, z: frame.uz * su},
            style.wallColor,
          );
        }
      }
      if (first && style.attic && !style.shell && rise > 1.6) {
        // Dormers, on the street side if there is one, else on both.
        const streetSide = onStreet
          ? Math.sign(
              across(
                (ring[frontAt].x + ring[(frontAt + 1) % n].x) / 2,
                (ring[frontAt].z + ring[(frontAt + 1) % n].z) / 2,
              ),
            ) || 1
          : 0;
        const count = Math.max(
          1,
          Math.min(4, style.bays || Math.round((frame.hu * 2) / 3.4)),
        );
        for (const sv of streetSide ? [streetSide] : [-1, 1]) {
          for (let d = 0; d < count; d++) {
            const along = ((d + 0.5) / count) * 2 * frame.hu - frame.hu;
            dormer(along, sv);
          }
        }
      }
      if (first && style.chimneys && !style.shell && frame.hu > 2.5) {
        // One on the ridge at each end of a house, and at every party wall
        // along a terrace.
        const stacks = houses > 1 ? houses + 1 : random() < 0.6 ? 2 : 1;
        for (let c = 0; c < stacks; c++) {
          const t = stacks === 1 ? 0.5 : c / (stacks - 1);
          const along = (t * 2 - 1) * (frame.hu - 0.5);
          const x = frame.cx + frame.ux * along;
          const z = frame.cz + frame.uz * along;
          const tall = 1.35 + seed * 0.5;
          chimney(
            b,
            x,
            top - SUNK,
            z,
            vx,
            vz,
            town > 0.3 ? 1.25 + seed * 0.6 : 0.85,
            0.55,
            tall + SUNK,
            seed < 0.14
              ? STACK_BRICK
              : seed < 0.75
                ? new Paint(style.wallColor, LAYER.render)
                : chimneyColor,
            trim,
          );
          if (c === 0 && trim() < TRIM.aerial) {
            aerial(fine, x + vx * 0.5, top + tall - 0.3, z + vz * 0.5, trim);
          }
        }
      }
    }
    top = eave + wings[0].rise;
    frame = wings[0].box;
    vx = -frame.uz;
    vz = frame.ux;
    rise = wings[0].rise;
    if (style.roof === "hip" || style.roof === "flat") {
      const inner = style.roof === "hip" ? inset(ring, hipBy, area) : null;
      let cap = ring;
      let capY = eave;
      // The slates run out past the wall to the gutter.
      const eaves = (inner && inset(ring, -HIP_OVER, area)) ?? ring;
      const low = eaves === ring ? eave : eave - HIP_OVER * style.pitch;
      if (inner) {
        capY = eave + hipBy * style.pitch;
        top = capY;
        const tile = TILE[roofLayer];
        for (let k = 0; k < n; k++) {
          const p = eaves[k];
          const q = eaves[(k + 1) % n];
          const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
          const slope = Math.hypot(1, style.pitch);
          const down = ((hipBy + HIP_OVER) * slope) / tile;
          const wp = ring[k];
          const wq = ring[(k + 1) % n];
          const n0 = {x: (q.z - p.z) / len, y: 0, z: -(q.x - p.x) / len};
          b.quad(
            v(p.x, low, p.z),
            v(q.x, low, q.z),
            v(q.x, low - 0.12, q.z),
            v(p.x, low - 0.12, p.z),
            n0,
            frameWhite,
          );
          b.quad(
            v(p.x, low - 0.12, p.z),
            v(q.x, low - 0.12, q.z),
            v(wq.x, low - 0.12, wq.z),
            v(wp.x, low - 0.12, wp.z),
            {x: 0, y: -1, z: 0},
            frameWhite.clone().multiplyScalar(0.8),
          );
          sweep(
            fine,
            v(p.x, low, p.z),
            v(inner[k].x, capY, inner[k].z),
            {x: -n0.x * 0.7, y: 0, z: -n0.z * 0.7},
            UP,
            RIDGE,
            style.roofColor,
          );
          b.quad(
            v(p.x, low, p.z),
            v(q.x, low, q.z),
            v(inner[(k + 1) % n].x, capY, inner[(k + 1) % n].z),
            v(inner[k].x, capY, inner[k].z),
            {
              x: (((q.z - p.z) / len) * style.pitch) / slope,
              y: 1 / slope,
              z: ((-(q.x - p.x) / len) * style.pitch) / slope,
            },
            style.roofColor,
            tiled(roofLayer, 0, down),
            tiled(roofLayer, len / tile, down),
            tiled(roofLayer, len / tile, 0),
            tiled(roofLayer, 0, 0),
          );
        }
        cap = inner;
      } else {
        // Flat, or a hip there was no room for: the wall carried up as a
        // low parapet, with a coping on it and the roof sunk behind.
        top = eave + PARAPET;
        capY = eave + 0.06;
        const behind = inset(ring, 0.28, area);
        const coping = new Paint(0xb9b6ae, LAYER.concrete);
        for (let k = 0; k < n; k++) {
          const p = ring[k];
          const q = ring[(k + 1) % n];
          const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
          const face = new Face(
            b,
            p.x,
            p.z,
            (q.x - p.x) / len,
            (q.z - p.z) / len,
            eave + BUILD.maxRise + 1,
          );
          const topColor = style.topColor ?? style.wallColor;
          face.rect(
            0,
            len,
            eave,
            top,
            0,
            topColor,
            style.topColor ? LAYER.plain : style.finish,
          );
          if (!behind) {
            continue;
          }
          const r0 = behind[k];
          const r1 = behind[(k + 1) % n];
          b.quad(
            v(p.x, top, p.z),
            v(q.x, top, q.z),
            v(r1.x, top, r1.z),
            v(r0.x, top, r0.z),
            UP,
            coping,
          );
          b.quad(
            v(r0.x, capY, r0.z),
            v(r1.x, capY, r1.z),
            v(r1.x, top, r1.z),
            v(r0.x, top, r0.z),
            {x: -face.nx, y: 0, z: -face.nz},
            coping,
          );
          face.box(0, len, top - 0.09, top, 0.05, coping);
        }
        if (area > 260) {
          // Plant: ducts and boxes, as every big flat roof has.
          const units = Math.min(6, Math.floor(area / 260));
          for (let k = 0; k < units; k++) {
            const x =
              box.cx +
              box.ux * (trim() - 0.5) * box.hu +
              vx * (trim() - 0.5) * box.hv;
            const z =
              box.cz +
              box.uz * (trim() - 0.5) * box.hu +
              vz * (trim() - 0.5) * box.hv;
            if (pointIn(ring, x, z)) {
              b.box(
                x,
                capY,
                z,
                box.ux,
                box.uz,
                1.2 + trim() * 1.4,
                0.9 + trim(),
                0.6 + trim() * 0.8,
                PLANT,
              );
            }
          }
        }
      }
      const contour = cap.map(p => new THREE.Vector2(p.x, p.z));
      for (const t of THREE.ShapeUtils.triangulateShape(contour, [])) {
        b.tri(
          v(cap[t[0]].x, capY, cap[t[0]].z),
          v(cap[t[1]].x, capY, cap[t[1]].z),
          v(cap[t[2]].x, capY, cap[t[2]].z),
          UP,
          new Paint(style.roofColor, inner ? roofLayer : LAYER.felt),
        );
      }
    }

    /** A pane of glass let into the slope. */
    function rooflight(along: number, sv: number): void {
      const w = 0.42;
      const at = (du: number, t: number, lift: number): THREE.Vector3 =>
        v(
          frame.cx + frame.ux * (along + du) + vx * sv * frame.hv * (1 - t),
          eave + rise * t + lift,
          frame.cz + frame.uz * (along + du) + vz * sv * frame.hv * (1 - t),
        );
      const n = {x: vx * sv * rise, y: frame.hv, z: vz * sv * rise};
      const t0 = 0.38;
      const t1 = t0 + 1.1 / Math.hypot(rise, frame.hv);
      const kerb = new THREE.Color(0x3a3d40);
      b.quad(
        at(-w, t0, 0.09),
        at(w, t0, 0.09),
        at(w, t1, 0.09),
        at(-w, t1, 0.09),
        n,
        kerb,
      );
      b.quad(
        at(-w, t0, 0),
        at(w, t0, 0),
        at(w, t0, 0.09),
        at(-w, t0, 0.09),
        {x: vx * sv, y: 0, z: vz * sv},
        kerb,
      );
      b.pane(0.84, 1.1, 0.99, () =>
        b.quad(
          at(-w + 0.06, t0 + 0.01, 0.1),
          at(w - 0.06, t0 + 0.01, 0.1),
          at(w - 0.06, t1 - 0.01, 0.1),
          at(-w + 0.06, t1 - 0.01, 0.1),
          n,
          WHITE,
          fit(LAYER.glass, 0, 1),
          fit(LAYER.glass, 1, 1),
          fit(LAYER.glass, 1, 0),
          fit(LAYER.glass, 0, 0),
        ),
      );
    }

    /** A dormer: a window standing up out of the slope, with its own lid. */
    function dormer(along: number, sv: number): void {
      const width = 1.15;
      const out = frame.hv - 0.9;
      const base = eave + rise * (1 - out / frame.hv);
      const lid = Math.min(base + 1.25, eave + rise - 0.15);
      if (lid - base < 0.7 || out < 0.5) {
        return;
      }
      // Where the lid runs back into the slope.
      const back = Math.max(0.15, frame.hv * (1 - (lid - eave) / rise));
      const at = (du: number, dv: number, y: number): THREE.Vector3 =>
        v(
          frame.cx + frame.ux * (along + du) + vx * sv * dv,
          y,
          frame.cz + frame.uz * (along + du) + vz * sv * dv,
        );
      const h = width / 2;
      const facing = {x: vx * sv, y: 0, z: vz * sv};
      const cheek = new Paint(style.roofColor, LAYER.slate);
      b.quad(
        at(-h, out, base),
        at(h, out, base),
        at(h, out, lid),
        at(-h, out, lid),
        facing,
        frameWhite,
      );
      const w = h - 0.1;
      b.pane(w * 2, lid - base - 0.16, seed, () =>
        b.quad(
          at(-w, out + 0.02, base + 0.08),
          at(w, out + 0.02, base + 0.08),
          at(w, out + 0.02, lid - 0.08),
          at(-w, out + 0.02, lid - 0.08),
          facing,
          WHITE,
          fit(LAYER.sash, 0, 1),
          fit(LAYER.sash, 1, 1),
          fit(LAYER.sash, 1, 0),
          fit(LAYER.sash, 0, 0),
        ),
      );
      // The edge of its lid, all the way round.
      for (const [d0, v0, d1, v1, nx, nz] of [
        [-h - 0.08, out + 0.12, h + 0.08, out + 0.12, facing.x, facing.z],
        [-h - 0.08, out + 0.12, -h - 0.08, back, -frame.ux, -frame.uz],
        [h + 0.08, out + 0.12, h + 0.08, back, frame.ux, frame.uz],
      ]) {
        b.quad(
          at(d0, v0, lid - 0.1),
          at(d1, v1, lid - 0.1),
          at(d1, v1, lid + 0.02),
          at(d0, v0, lid + 0.02),
          {x: nx, y: 0, z: nz},
          frameWhite,
        );
      }
      b.quad(
        at(-h - 0.08, out + 0.12, lid + 0.02),
        at(h + 0.08, out + 0.12, lid + 0.02),
        at(h + 0.08, back, lid + 0.02),
        at(-h - 0.08, back, lid + 0.02),
        UP,
        new Paint(0x70757a, LAYER.felt),
      );
      for (const side of [-1, 1]) {
        b.tri(
          at(h * side, out, base),
          at(h * side, out, lid),
          at(h * side, back, lid),
          {x: frame.ux * side, y: 0, z: frame.uz * side},
          cheek,
        );
      }
    }

    index.push({
      name,
      x: box.cx,
      z: box.cz,
      top,
      at: i,
      floor,
      lo,
      colour: style.wallColor.getHexString(),
      houses,
      home: style.ground === "house" || shopfront,
      seen: style.surveyed,
      view: style.view !== null || style.low !== null,
    });
  }

  /** The small gable an estate house has over its front: a triangle of wall
   *  standing just clear of the gutter, and a roof running back from it into
   *  the big one, which climbs `slope` metres a metre. */
  function peak(
    f: Face,
    centre: number,
    width: number,
    eave: number,
    slope: number,
    style: Style,
  ): void {
    const {out, pitch} = ESTATE.peak;
    const h = width / 2;
    // No higher than the ridge it runs back to.
    const tall = Math.min(h * pitch, slope * 3.4);
    const top = eave + tall;
    const back = -tall / slope;
    const facing = {x: f.nx, y: 0, z: f.nz};
    const wall = new Paint(style.wallColor, LAYER.render);
    b.tri(
      f.at(centre - h, eave, out),
      f.at(centre + h, eave, out),
      f.at(centre, top, out),
      facing,
      wall,
    );
    // The underside, between it and the wall below.
    b.quad(
      f.at(centre - h, eave, 0),
      f.at(centre + h, eave, 0),
      f.at(centre + h, eave, out),
      f.at(centre - h, eave, out),
      {x: 0, y: -1, z: 0},
      wall,
    );
    const slates = new Paint(style.roofColor, LAYER.slate);
    const lip = 0.14;
    for (const side of [-1, 1]) {
      const n = new THREE.Vector3(f.dx * side * tall, h, f.dz * side * tall);
      // Lifted a little, so that it lies on the triangle and not in it.
      b.quad(
        f.at(centre + side * (h + lip), eave + 0.06 - lip * pitch, out + lip),
        f.at(centre, top + 0.06, out + lip),
        f.at(centre, top + 0.06, back),
        f.at(centre + side * (h + lip), eave + 0.06 - lip * pitch, 0),
        n.normalize(),
        slates,
      );
      // The board along its edge.
      strip(
        f,
        [centre + side * (h + lip), eave - lip * pitch],
        [centre, top],
        out + lip,
        0.17,
        style.peak === "timber" ? BEAM : WHITE,
      );
    }
    if (style.peak === "timber") {
      const y = eave + tall * 0.22;
      strip(f, [centre, eave], [centre, top], out + 0.03, ESTATE.beam, BEAM);
      strip(
        f,
        [centre - h, eave + 0.07],
        [centre + h, eave + 0.07],
        out + 0.03,
        ESTATE.beam,
        BEAM,
      );
      for (const side of [-1, 1]) {
        strip(
          f,
          [centre, y],
          [centre + side * h * 0.5, eave + tall * 0.5],
          out + 0.03,
          ESTATE.beam,
          BEAM,
        );
      }
    }
  }

  /** A flat board from one spot on a wall to another. */
  function strip(
    f: Face,
    from: readonly [number, number],
    to: readonly [number, number],
    out: number,
    wide: number,
    color: THREE.Color,
  ): void {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const a = ((from[1] - to[1]) / len) * (wide / 2);
    const y = ((to[0] - from[0]) / len) * (wide / 2);
    b.quad(
      f.at(from[0] - a, from[1] - y, out),
      f.at(to[0] - a, to[1] - y, out),
      f.at(to[0] + a, to[1] + y, out),
      f.at(from[0] + a, from[1] + y, out),
      {x: f.nx, y: 0, z: f.nz},
      color,
    );
  }

  /** A square bay standing out of the front, glass on three sides. */
  function bayWindow(
    f: Face,
    centre: number,
    floor: number,
    style: Style,
    frame: THREE.Color,
  ): void {
    const {width, out, sill, head, lid} = ESTATE.bay;
    const a0 = centre - width / 2;
    const a1 = centre + width / 2;
    const base = style.brickFoot ? BRICK_FOOT : style.wallColor;
    f.rim(a0, a1, floor - 0.6, floor + sill, 0, out, base);
    f.rect(
      a0,
      a1,
      floor - 0.6,
      floor + sill,
      out,
      base,
      style.brickFoot ? LAYER.brick : LAYER.render,
    );
    f.box(a0, a1, floor + sill, floor + head, out, frame);
    for (const k of [0, 1]) {
      const w0 = a0 + (k * width) / 2 + 0.07;
      f.rect(
        w0,
        w0 + width / 2 - 0.14,
        floor + sill + 0.07,
        floor + head - 0.07,
        out + 0.02,
        WHITE,
        LAYER.casement,
        true,
      );
    }
    // Its lid: slates sloping back to the wall, cut in at each end.
    const slates = new Paint(style.roofColor, LAYER.slate);
    const y0 = floor + head;
    const y1 = floor + lid;
    const lip = 0.14;
    const rise = y1 - y0;
    b.quad(
      f.at(a0 - lip, y0, out + lip),
      f.at(a1 + lip, y0, out + lip),
      f.at(a1 - 0.3, y1, 0),
      f.at(a0 + 0.3, y1, 0),
      new THREE.Vector3(f.nx * rise, out + lip, f.nz * rise).normalize(),
      slates,
    );
    for (const [end, side] of [
      [a0, -1],
      [a1, 1],
    ]) {
      b.tri(
        f.at(end + lip * side, y0, out + lip),
        f.at(end + lip * side, y0, 0),
        f.at(end - 0.3 * side, y1, 0),
        new THREE.Vector3(
          f.dx * side * rise,
          0.3 + lip,
          f.dz * side * rise,
        ).normalize(),
        slates,
      );
    }
  }

  /** The little pitched roof over a front door, on its two brackets. */
  function porch(
    f: Face,
    centre: number,
    floor: number,
    style: Style,
    frame: THREE.Color,
  ): void {
    const {width, out, y, rise} = ESTATE.porch;
    const h = width / 2;
    const y0 = floor + y;
    const slates = new Paint(style.roofColor, LAYER.slate);
    for (const side of [-1, 1]) {
      b.quad(
        f.at(centre + side * h, y0, out),
        f.at(centre, y0 + rise, out),
        f.at(centre, y0 + rise, 0),
        f.at(centre + side * h, y0, 0),
        new THREE.Vector3(
          f.dx * side * rise,
          h,
          f.dz * side * rise,
        ).normalize(),
        slates,
      );
      strip(
        f,
        [centre + side * h, y0 - 0.02],
        [centre, y0 + rise - 0.02],
        out + 0.02,
        0.14,
        style.peak === "timber" ? BEAM : frame,
      );
      const at = f.at(centre + side * (h - 0.16), 0, 0.3);
      b.box(at.x, y0 - 0.5, at.z, f.dx, f.dz, 0.09, 0.6, 0.5, BEAM);
    }
    b.tri(
      f.at(centre - h, y0, out - 0.04),
      f.at(centre + h, y0, out - 0.04),
      f.at(centre, y0 + rise, out - 0.04),
      {x: f.nx, y: 0, z: f.nz},
      style.wallColor,
    );
  }

  /** A window set back in the wall, with its sill and, where the building
   *  has them picked out, its surround. Returns the hole to leave for it, or
   *  null if it is only laid on the wall: see `flat` in QUALITY. */
  function windowIn(
    f: Face,
    centre: number,
    width: number,
    y0: number,
    height: number,
    layer: number,
    style: Style,
    wall: THREE.Color,
    sill: boolean,
  ): Hole | null {
    const a0 = centre - width / 2;
    const a1 = centre + width / 2;
    const y1 = y0 + height;
    const depth = BUILD.reveal;
    const reveal = style.trim ?? wall.clone().multiplyScalar(0.8);
    const {x, z} = f.at(centre, 0);
    const flat = townness(x, z) < quality.flat;
    if (!flat) {
      f.rim(a0, a1, y0, y1, 0, -depth, reveal);
    }
    // The pointed and round-headed windows are drawn in their own stone or
    // plaster, which has to be the wall's colour; the rest are their own
    // white.
    const own = layer === LAYER.lancet || layer === LAYER.arched;
    b.pane(
      width,
      height,
      Math.abs((a0 * 7.13 + y0 * 3.7 + f.at(0, 0).x) % 1),
      () =>
        f.rect(
          a0,
          a1,
          y0,
          y1,
          flat ? 0.03 : -depth,
          own ? wall : WHITE,
          layer,
          true,
        ),
    );
    if (flat) {
      return null;
    }
    if (sill && layer !== LAYER.hole) {
      // From the glass out past the wall, so rain drips clear of it.
      const color = style.trim ?? sillColor;
      f.box(a0 - 0.08, a1 + 0.08, y0 - 0.1, y0, 0.09, color);
      const s = (a: number, out: number): THREE.Vector3 =>
        f.at(a, y0 + 0.004, out);
      b.quad(s(a0, -depth), s(a1, -depth), s(a1, 0.09), s(a0, 0.09), UP, color);
    }
    if (style.trim && !own) {
      f.box(a0 - 0.13, a0, y0, y1, 0.03, style.trim);
      f.box(a1, a1 + 0.13, y0, y1, 0.03, style.trim);
      f.box(a0 - 0.13, a1 + 0.13, y1, y1 + 0.15, 0.035, style.trim);
    }
    return {a0, a1, y0, y1};
  }

  /** A front door in its frame, with a light over it where there is room. */
  function doorIn(
    f: Face,
    centre: number,
    y0: number,
    height: number,
    style: Style,
    wall: THREE.Color,
    frame: THREE.Color,
  ): Hole {
    const a0 = centre - 0.5;
    const a1 = centre + 0.5;
    const leaf = 2.05;
    const light = height > 2.75 ? 0.36 : 0;
    const y1 = y0 + leaf + (light ? light + 0.07 : 0);
    const depth = 0.2;
    f.rim(a0, a1, y0, y1, 0, -depth, wall.clone().multiplyScalar(0.8));
    const glazed = style.finish !== LAYER.stone && height < 3.05;
    const key = Math.abs((a0 * 5.7 + f.at(0, 0).z) % 1);
    b.pane(1, leaf, key, () =>
      f.rect(
        a0,
        a1,
        y0,
        y0 + leaf,
        -depth,
        style.doorColor,
        glazed && key < 0.45 ? LAYER.doorGlazed : LAYER.door,
        true,
      ),
    );
    if (light) {
      f.rect(a0, a1, y0 + leaf, y0 + leaf + 0.07, -depth, frame);
      b.pane(1, light, key, () =>
        f.rect(a0, a1, y0 + leaf + 0.07, y1, -depth, WHITE, LAYER.glass, true),
      );
    }
    // A step up to it, worn stone.
    f.box(a0 - 0.18, a1 + 0.18, y0 - 0.5, y0 - 0.01, 0.34, STEP);
    const s = (a: number, out: number): THREE.Vector3 =>
      f.at(a, y0 - 0.006, out);
    b.quad(s(a0, -depth), s(a1, -depth), s(a1, 0.01), s(a0, 0.01), UP, STEP);
    const surround = style.trim ?? frame;
    f.box(a0 - 0.12, a0, y0, y1, 0.04, surround);
    f.box(a1, a1 + 0.12, y0, y1, 0.04, surround);
    f.box(a0 - 0.12, a1 + 0.12, y1, y1 + 0.14, 0.05, surround);
    return {a0: a0 - 0.0, a1, y0, y1};
  }

  function garageDoor(
    f: Face,
    centre: number,
    room: number,
    y0: number,
    height: number,
    style: Style,
    wall: THREE.Color,
  ): Hole | null {
    const width = Math.min(2.5, room - 0.3);
    const h = Math.min(2.15, height - 0.25);
    if (width < 1.6 || h < 1.6) {
      return null;
    }
    const a0 = centre - width / 2;
    const a1 = centre + width / 2;
    f.rim(a0, a1, y0, y0 + h, 0, -0.1, wall.clone().multiplyScalar(0.8));
    f.rect(a0, a1, y0, y0 + h, -0.1, style.doorColor, LAYER.boards);
    return {a0, a1, y0, y1: y0 + h};
  }

  /** A carriage arch: a way through to the yard behind, dark inside. */
  function archIn(
    f: Face,
    centre: number,
    room: number,
    y0: number,
    height: number,
    wall: THREE.Color,
  ): Hole {
    const width = Math.min(2.7, room - 0.3);
    const h = Math.min(2.9, height - 0.3);
    const a0 = centre - width / 2;
    const a1 = centre + width / 2;
    f.rim(a0, a1, y0, y0 + h, 0, -0.6, wall.clone().multiplyScalar(0.7));
    f.rect(a0, a1, y0, y0 + h, -0.6, WHITE, LAYER.hole, true);
    return {a0, a1, y0, y1: y0 + h};
  }

  /**
   * A shopfront: pilasters, a fascia with the name on it under a cornice,
   * and between them, set back, a stall riser, the window and the door. All
   * in the shop's own colour, which is as often as not nothing like the
   * colour of the house above it.
   */
  function shopFront(
    f: Face,
    len: number,
    y0: number,
    height: number,
    style: Style,
    wall: THREE.Color,
    finish: number,
    signsOut: Array<SignSpot>,
  ): void {
    const paint = style.frontColor ?? wall;
    const dark = paint.clone().multiplyScalar(0.72);
    const light = paint.clone().multiplyScalar(1.15);
    const top = y0 + height;
    const fasciaLow = top - 0.95;
    const fasciaHigh = top - 0.22;
    const pilaster = 0.3;
    const depth = 0.26;
    const pub = style.ground === "pub";
    const a0 = pilaster;
    const a1 = len - pilaster;
    const key = Math.abs((f.at(0, 0).x * 0.37 + f.at(0, 0).z * 0.71) % 1);
    const ff = new Face(fine, f.at(0, 0).x, f.at(0, 0).z, f.dx, f.dz, top);
    const out = {x: f.nx, y: 0, z: f.nz};
    f.panel(0, len, y0, top, wall, finish, {a0, a1, y0, y1: fasciaLow});
    f.rim(a0, a1, y0, fasciaLow, 0, -depth, dark);

    // Pilasters: a block at the foot, a sunk panel up the shaft, and a
    // bracket at the head that carries the end of the fascia.
    for (const at of [0, len - pilaster]) {
      f.box(at, at + pilaster, y0, fasciaLow, 0.07, paint);
      ff.box(at - 0.02, at + pilaster + 0.02, y0, y0 + 0.32, 0.105, paint);
      ff.box(
        at - 0.02,
        at + pilaster + 0.02,
        y0 + 0.32,
        y0 + 0.36,
        0.12,
        light,
      );
      ff.box(
        at + 0.07,
        at + pilaster - 0.07,
        y0 + 0.5,
        fasciaLow - 0.3,
        0.09,
        light,
      );
      sweep(
        fine,
        f.at(at - 0.015, fasciaLow - 0.2),
        f.at(at + pilaster + 0.015, fasciaLow - 0.2),
        out,
        UP,
        [
          [0.07, 0],
          [0.13, 0.05],
          [0.15, 0.14],
          [0.23, 0.26],
          [0.25, 0.98],
          [0.0, 1.02],
        ],
        light,
      );
      for (const side of [at - 0.015, at + pilaster + 0.015]) {
        ff.rim(
          side - 0.001,
          side + 0.001,
          fasciaLow,
          fasciaHigh,
          0,
          0.25,
          light,
        );
      }
    }
    // The fascia leans out a little at the top, toward whoever is reading
    // it, under a cornice.
    f.box(pilaster, len - pilaster, fasciaLow, fasciaHigh, 0.13, paint);
    ff.box(
      pilaster,
      len - pilaster,
      fasciaLow - 0.05,
      fasciaLow + 0.02,
      0.16,
      light,
    );
    sweep(
      b,
      f.at(-0.05, fasciaHigh),
      f.at(len + 0.05, fasciaHigh),
      out,
      UP,
      [
        [0.13, -0.02],
        [0.17, 0.03],
        [0.26, 0.06],
        [0.3, 0.13],
        [0.3, 0.17],
        [0, 0.22],
      ],
      light,
    );

    // The door: in the middle of a wide front, at one end of a narrow one,
    // and set back so there is somewhere to stand out of the rain.
    const doorWidth = 1.0;
    const door = len > 7.5 ? len / 2 : a1 - 0.25 - doorWidth / 2;
    const leaf = Math.min(2.1, fasciaLow - y0 - 0.1);
    const front = -depth + 0.02;
    const porch = -depth - 0.55;
    const d0 = door - doorWidth / 2;
    const d1 = door + doorWidth / 2;
    f.rim(d0 - 0.12, d1 + 0.12, y0, fasciaLow - 0.02, -depth, porch, dark);
    f.rect(d0 - 0.12, d1 + 0.12, y0, fasciaLow - 0.02, porch, paint);
    b.pane(doorWidth, leaf, key, () =>
      f.rect(
        d0,
        d1,
        y0,
        y0 + leaf,
        porch + 0.03,
        style.doorColor,
        LAYER.doorGlazed,
        true,
      ),
    );
    b.pane(doorWidth, 0.4, key, () =>
      f.rect(
        d0,
        d1,
        y0 + leaf + 0.06,
        fasciaLow - 0.07,
        porch + 0.03,
        WHITE,
        LAYER.glass,
        true,
      ),
    );
    // The windows either side of it, in panes no wider than a sheet of
    // glass comes; a pub's sit higher and are smaller-paned.
    const riser = pub ? 0.95 : 0.52;
    for (const [from, to] of [
      [a0, d0 - 0.12],
      [d1 + 0.12, a1],
    ]) {
      const span = to - from;
      if (span < 0.05) {
        continue;
      }
      if (span < 0.6) {
        f.rect(from, to, y0, fasciaLow, -depth, paint);
        continue;
      }
      f.rect(from, to, y0, y0 + riser, -depth + 0.06, paint);
      f.rect(from, to, fasciaLow - 0.1, fasciaLow, -depth + 0.02, paint);
      const panes = Math.max(1, Math.round(span / (pub ? 1.3 : 1.9)));
      const wide = span / panes;
      for (let pane = 0; pane < panes; pane++) {
        const p0 = from + wide * pane + 0.045;
        const p1 = from + wide * (pane + 1) - 0.045;
        b.pane(
          p1 - p0,
          fasciaLow - 0.1 - y0 - riser,
          (key + pane * 0.173) % 1,
          () =>
            f.rect(
              p0,
              p1,
              y0 + riser,
              fasciaLow - 0.1,
              front,
              WHITE,
              pub ? LAYER.georgian : LAYER.shopGlass,
              true,
            ),
        );
        // Mullions, and a panel in the riser under each pane.
        f.box(p0 - 0.09, p0, y0 + riser, fasciaLow, -depth + 0.09, paint);
        ff.box(
          p0 + 0.08,
          p1 - 0.08,
          y0 + 0.14,
          y0 + riser - 0.12,
          -depth + 0.085,
          light,
        );
      }
      f.box(to - 0.045, to, y0 + riser, fasciaLow, -depth + 0.09, paint);
      f.box(from, to, y0 + riser - 0.07, y0 + riser, -depth + 0.15, light);
    }

    // Now and then an awning, let down over the pavement.
    if (!pub && len > 3.6 && key < TRIM.awning) {
      const stripe = [light, new THREE.Color(0xf2ede0)];
      const strips = Math.max(6, Math.round((a1 - a0) / 0.3));
      for (let k = 0; k < strips; k++) {
        const s0 = a0 + ((a1 - a0) * k) / strips;
        const s1 = a0 + ((a1 - a0) * (k + 1)) / strips;
        const c = stripe[k % 2];
        const hi = fasciaLow + 0.02;
        const lip = fasciaLow - 0.42;
        for (const n of [1, -1]) {
          b.quad(
            f.at(s0, hi, 0.14),
            f.at(s1, hi, 0.14),
            f.at(s1, lip, 1.15),
            f.at(s0, lip, 1.15),
            {x: f.nx * 0.4 * n, y: n, z: f.nz * 0.4 * n},
            c,
          );
          b.quad(
            f.at(s0, lip, 1.15),
            f.at(s1, lip, 1.15),
            f.at(s1, lip - 0.16, 1.15),
            f.at(s0, lip - 0.16, 1.15),
            {x: f.nx * n, y: 0, z: f.nz * n},
            c,
          );
        }
      }
    }
    // Lamps on curved arms over the name of a pub, and some shops.
    if (pub || key > 0.62) {
      const lamps = Math.max(2, Math.round(len / 2.2));
      for (let k = 0; k < lamps; k++) {
        const a = (len * (k + 0.5)) / lamps;
        const p = f.at(a, fasciaHigh + 0.32, 0.02);
        const q = f.at(a, fasciaHigh + 0.36, 0.42);
        const m = {x: (p.x + q.x) / 2, z: (p.z + q.z) / 2};
        fine.box(m.x, p.y, m.z, f.nx, f.nz, 0.42, 0.025, 0.025, IRON);
        drum(fine, q.x, q.y - 0.14, q.z, 0.12, 0.03, 0.14, 8, IRON);
      }
    }
    // A board hung out at right angles, to be seen from up the street.
    if (style.sign && len > 3) {
      const a = key < 0.5 ? 0.4 : len - 0.4;
      const y = top + 0.55;
      const arm = f.at(a, y + 0.36, 0.42);
      fine.box(arm.x, arm.y, arm.z, f.nx, f.nz, 0.84, 0.03, 0.03, IRON);
      const m = f.at(a, y - 0.32, 0.47);
      fine.box(m.x, m.y, m.z, f.nx, f.nz, 0.6, 0.05, 0.62, paint);
      fine.box(m.x, m.y - 0.02, m.z, f.nx, f.nz, 0.65, 0.04, 0.66, light);
    }
    // Baskets of flowers, which the town is known for.
    if (key > 0.35 && key < 0.35 + TRIM.flowers * 1.4) {
      for (const a of [pilaster / 2, len - pilaster / 2]) {
        const p = f.at(a, fasciaLow - 0.38, 0.42);
        fine.box(
          ...hook(f.at(a, fasciaLow - 0.05, 0.22)),
          f.nx,
          f.nz,
          0.44,
          0.02,
          0.02,
          IRON,
        );
        flowers(
          fine,
          p,
          {x: f.dx, z: f.dz},
          {x: f.nx, z: f.nz},
          0.42,
          () =>
            Math.abs(Math.sin((a + key) * 7919 + (petal += 1.37)) * 43758.5) %
            1,
        );
      }
    }
    if (style.sign) {
      signsOut.push({
        text: style.sign,
        color: style.signColor,
        board: paint,
        position: f.at(len / 2, (fasciaLow + fasciaHigh) / 2, 0.137),
        along: {x: -f.dx, z: -f.dz},
        facing: {x: f.nx, z: f.nz},
        width: len - 0.5,
        height: fasciaHigh - fasciaLow - 0.14,
      });
    }
  }

  return {
    mesh: b.tiles(townMaterial()),
    fine: fine.tiles(townMaterial()),
    edges: b.edges.tiles(townMaterial()),
    index,
    signs,
  };
}
