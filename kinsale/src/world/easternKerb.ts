import * as THREE from "three";
import {EASTERN_KERB, EASTERN_ROAD, GARDEN, ROAD_WALLS} from "../config";
import {MeshBuilder, Paint, UP, rng, sendPicture} from "../render/builder";
import {dress, townMaterial, townPaint} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {bars} from "./bars";
import {wallBetween} from "./openings";
import {clipped, railing, wallAlong} from "./planting";
import {placard} from "./signs";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum, flowers} from "./trimmings";

// What is along the Eastern Road, from the fork by the park up to Featherbed
// Lane, and is not simply a wall beside it: the posts and bars at the fork, the
// gates and what turns in to them, the foot of the steps, the poles, and what
// is painted on the road. The walls are with the others, in ROAD_WALLS, and the
// brick path is in STREETS.footpaths. Walked in Street View, October 2025.

type Pair = readonly [number, number];
type Lie = (x: number, z: number) => number;

/** A spot in the middle of the road, and the way the road runs there. */
interface Middle {
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** Lays a strip of something on the ground between its two sides. */
export function lay(
  b: MeshBuilder,
  strip: ReadonlyArray<readonly [number, number, number, number]>,
  lie: Lie,
  paint: Paint,
  {piece, proud}: {piece: number; proud: number} = EASTERN_ROAD,
): void {
  for (let k = 0; k + 1 < strip.length; k++) {
    const [p, q] = [strip[k], strip[k + 1]];
    const most = (i: number): number =>
      Math.hypot(q[i] - p[i], q[i + 1] - p[i + 1]);
    const wide = (r: ReadonlyArray<number>): number =>
      Math.hypot(r[2] - r[0], r[3] - r[1]);
    const rows = Math.ceil(Math.max(most(0), most(2)) / piece);
    const cols = Math.ceil(Math.max(wide(p), wide(q)) / piece);
    const at = (row: number, col: number): THREE.Vector3 => {
      const side = (i: number): number => {
        const a = p[i] + ((q[i] - p[i]) * row) / rows;
        const c = p[i + 2] + ((q[i + 2] - p[i + 2]) * row) / rows;
        return a + ((c - a) * col) / cols;
      };
      const [x, z] = [side(0), side(1)];
      return new THREE.Vector3(x, lie(x, z) + proud, z);
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        b.quad(
          at(r, c),
          at(r, c + 1),
          at(r + 1, c + 1),
          at(r + 1, c),
          UP,
          paint,
        );
      }
    }
  }
}

/** Every so often along the middle of the road from one place to another. */
function middle(from: Pair, to: Pair, every: number): Array<Middle> {
  const {way} = EASTERN_KERB;
  const found: Array<Middle> = [];
  let on = false;
  let left = 0;
  for (let k = 0; k + 1 < way.length; k++) {
    const [ax, az] = way[k];
    const [bx, bz] = way[k + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / len, (bz - az) / len];
    const along = (p: Pair): number => (p[0] - ax) * dx + (p[1] - az) * dz;
    let s = left;
    if (!on) {
      const first = along(from);
      if (first > len) {
        continue;
      }
      on = true;
      s = Math.max(0, first);
    }
    const last = Math.min(len, along(to));
    for (; s <= last; s += every) {
      found.push({x: ax + dx * s, z: az + dz * s, dx, dz});
    }
    if (last < len) {
      break;
    }
    left = s - len;
  }
  return found;
}

/** So far out from the kerb, or from the back of the path, on one side of a
 *  spot in the middle of the road. */
function edgeOf(
  streets: Streets,
  p: Middle,
  side: "left" | "right",
  clear: number,
  path = false,
): [number, number] {
  const hand = side === "left" ? 1 : -1;
  const [nx, nz] = [p.dz * hand, -p.dx * hand];
  let o = ROAD_WALLS.nearest;
  for (; o < ROAD_WALLS.furthest; o += 0.05) {
    const s = streets.at(p.x + nx * o, p.z + nz * o);
    if (!s || s.d > (path ? s.pave : 0) + clear) {
      break;
    }
  }
  return [p.x + nx * o, p.z + nz * o];
}

export function buildEasternKerb(lie: Lie, streets: Streets): THREE.Group {
  const b = new MeshBuilder({cell: 80});
  b.bare(0.6);
  const paints = {
    stone: new Paint(EASTERN_KERB.stone, LAYER.stone),
    cap: new Paint(EASTERN_KERB.cap, LAYER.concrete),
    red: new THREE.Color(EASTERN_KERB.red),
    black: new THREE.Color(EASTERN_KERB.black),
  };
  drawFork(b, lie, streets, paints);
  drawGates(b, lie, streets, paints);
  drawStepsFoot(b, lie, streets, paints);
  drawPoles(b, lie);
  drawGardens(b, lie, paints);
  const plate = drawClimb(b, lie);
  const group = b.tiles(townMaterial());
  group.add(paintRoad(streets), lettered(lie, streets), plate);
  return group;
}

/** The hedges between the gardens of the terrace, and the bush below it. */
function drawGardens(b: MeshBuilder, lie: Lie, {cap}: Paints): void {
  const {gardens, bush} = EASTERN_KERB;
  const {tall, thick, rows} = gardens;
  const leaf = new Paint(GARDEN.hedge, LAYER.foliage);
  const cement = new Paint(gardens.wall, LAYER.pebbledash);
  for (const {from, to, houses, deep, end} of rows) {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const len = Math.hypot(dx, dz);
    // Down toward the road, which is on the right going this way.
    const [ox, oz] = [-dz / len, dx / len];
    const spot = (k: number, out: number): Pair => [
      from[0] + (dx * k) / houses + ox * out,
      from[1] + (dz * k) / houses + oz * out,
    ];
    for (let k = 0; k <= houses; k++) {
      const line = [spot(k, 1.6), spot(k, deep)];
      wallAlong(b, line, lie, tall, thick, leaf, null, 0.8);
    }
    if (end) {
      const line = [spot(0, deep), spot(houses, deep)];
      wallAlong(b, line, lie, end, 0.25, cement, cap, 1.6);
    }
  }
  const [x, z, size] = bush;
  clipped(b, x, lie(x, z) - 0.2, z, size, GARDEN.hedge, false);
}

/** The brick steps up to Collins Terrace: in at the low end behind a wall, up
 *  along it, then in toward the houses. */
function drawClimb(b: MeshBuilder, lie: Lie): THREE.Mesh {
  const C = EASTERN_KERB.climb;
  const foot = lie(...C.left);
  const {f, wide} = wallBetween(b, C.left, C.right, foot);
  const brick = new Paint(C.brick, LAYER.brick);
  const stone = new Paint(C.step, LAYER.concrete);
  const low = -1.2;
  const way = 1.45;
  /** A brick wall along it, as high at each end as it is told, and coped. */
  const wall = (
    u0: number,
    u1: number,
    d: number,
    y0: number,
    y1: number,
  ): void => {
    for (const [n, s] of [
      [f.front, -0.15],
      [f.back, 0.15],
    ] as const) {
      b.quad(
        f.at(u0, d + s, low),
        f.at(u1, d + s, low),
        f.at(u1, d + s, y1),
        f.at(u0, d + s, y0),
        n,
        brick,
      );
    }
    for (const [u, y, n] of [
      [u0, y0, f.left],
      [u1, y1, f.right],
    ] as const) {
      b.quad(
        f.at(u, d - 0.15, low),
        f.at(u, d + 0.15, low),
        f.at(u, d + 0.15, y),
        f.at(u, d - 0.15, y),
        n,
        brick,
      );
    }
    for (const [s, t, n] of [
      [-0.2, 0.2, {x: 0, y: 1, z: 0}],
      [-0.2, -0.2, f.front],
      [0.2, 0.2, f.back],
    ] as const) {
      const up = s === t ? 0 : 0.1;
      b.quad(
        f.at(u0, d + s, y0 + up),
        f.at(u1, d + s, y1 + up),
        f.at(u1, d + t, y1 + 0.1),
        f.at(u0, d + t, y0 + 0.1),
        n,
        stone,
      );
    }
  };
  wall(way, C.flat, 0.15, C.starts, C.tall);
  wall(C.flat, wide, 0.15, C.tall, C.tall);
  wall(0, C.flat, C.deep + 0.3, C.tall, C.tall);
  f.box(0.15, 0.7, low, 0.32, 1.7, C.tall - low, brick);
  // Up along the wall, then in between two low ones.
  const most = 12;
  const up = (C.tall - 0.35) / most;
  const run = (C.flat - way) / most;
  for (let k = 0; k < most; k++) {
    const u = way + run * k;
    const mid = (u + wide) / 2;
    f.box(
      mid,
      0.3 + C.deep / 2,
      up * k - 0.6,
      wide - u,
      C.deep,
      up + 0.6,
      stone,
    );
  }
  const top = up * most;
  const across = (C.flat + wide) / 2;
  for (let k = 0; k < 5; k++) {
    const d = 0.3 + C.deep + 0.3 * k;
    f.box(
      across,
      d + 1.2,
      top - 1.2,
      wide - C.flat - 0.3,
      2.4,
      1.2 + up * k,
      stone,
    );
  }
  for (const u of [C.flat + 0.05, wide - 0.1]) {
    f.box(u, C.deep + 1.7, top - 2, 0.22, 2.8, 3.2, stone);
  }
  const face = f.face("front", 0);
  return placard(
    face.at((C.flat + wide) / 2 - 0.15, C.tall - 0.42, 0.03),
    face.out,
    1.25,
    0.4,
    [500, 160],
    (c, w, h) => {
      c.fillStyle = `#${C.plate.toString(16)}`;
      c.fillRect(0, 0, w, h);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#e9e4c8";
      c.font = "600 52px Georgia, serif";
      c.fillText("Ardán Uí Choileáin", w / 2, h * 0.3, w * 0.9);
      c.font = "700 50px Arial, sans-serif";
      c.fillText("COLLINS TERRACE", w / 2, h * 0.72, w * 0.9);
    },
  );
}

interface Paints {
  stone: Paint;
  cap: Paint;
  red: THREE.Color;
  black: THREE.Color;
}

/** The posts with bars between them, and the flowers on the wall after. */
function drawFork(
  b: MeshBuilder,
  lie: Lie,
  streets: Streets,
  {stone, cap, red, black}: Paints,
): void {
  const {posts, baskets} = EASTERN_KERB;
  const random = rng(6007);
  const row = middle(posts.from, posts.to, posts.every).map(p => ({
    ...p,
    at: edgeOf(streets, p, "right", ROAD_WALLS.clear),
  }));
  wallAlong(
    b,
    row.map(p => p.at),
    lie,
    posts.wall,
    0.4,
    stone,
    null,
  );
  row.forEach(({at: [x, z], dx, dz}, k) => {
    const y = lie(x, z);
    const {wide, tall} = posts;
    b.box(x, y - 0.4, z, dx, dz, wide, 0.5, tall + 0.25, stone);
    // Rounded off on top.
    b.box(x, y + tall - 0.15, z, dx, dz, wide * 0.72, 0.42, 0.13, stone);
    b.box(x, y + tall - 0.02, z, dx, dz, wide * 0.4, 0.26, 0.07, stone);
    const next = row[k + 1];
    if (!next) {
      return;
    }
    const [qx, qz] = next.at;
    const p = new THREE.Vector3(x, y, z);
    const q = new THREE.Vector3(qx, lie(qx, qz), qz);
    for (const up of posts.bars) {
      const bands = Math.round(p.distanceTo(q) / posts.band);
      for (let n = 0; n < bands; n++) {
        const e = p.clone().lerp(q, n / bands);
        const f = p.clone().lerp(q, (n + 1) / bands);
        e.y += up;
        f.y += up;
        pipe(b, e, f, posts.bar, n % 2 ? red : black);
      }
    }
    if (k % 2 === 0) {
      const {long, deep, high, color} = posts.trough;
      const m = p.lerp(q, 0.5);
      m.y += posts.wall;
      b.box(m.x, m.y, m.z, dx, dz, long, deep, high, new THREE.Color(color));
      m.y += high;
      flowers(b, m, {x: dx, z: dz}, {x: dz, z: -dx}, long, random);
    }
  });
  for (const p of middle(baskets.from, baskets.to, baskets.every)) {
    const [x, z] = edgeOf(streets, p, "right", ROAD_WALLS.clear);
    const y = lie(x, z);
    const {wide, tall} = baskets;
    b.box(x, y - 0.5, z, p.dx, p.dz, wide, wide, tall + 0.5, stone);
    b.box(x, y + tall, z, p.dx, p.dz, wide + 0.12, wide + 0.12, 0.09, cap);
    drum(b, x, y + tall + 0.09, z, 0.16, 0.28, 0.18, 10, cap);
    const at = new THREE.Vector3(x, y + tall + 0.27, z);
    flowers(b, at, {x: p.dx, z: p.dz}, {x: p.dz, z: -p.dx}, 0.6, random);
  }
}

/** Whatever turns in off the road: walls, posts, gates and yards. */
function drawGates(
  b: MeshBuilder,
  lie: Lie,
  streets: Streets,
  {stone, cap}: Paints,
): void {
  const K = EASTERN_KERB;
  const leaf = new Paint(GARDEN.hedge, LAYER.foliage);
  const faces = {
    white: new Paint(K.white, LAYER.render),
    rubble: stone,
    ochre: new Paint(K.ochre, LAYER.render),
  };
  for (const {line, tall, face, hedge} of K.walls) {
    const thick = face === "rubble" ? 0.45 : 0.28;
    const top = face === "white" ? cap : null;
    wallAlong(b, line, lie, tall, thick, faces[face], top, 1.6);
    if (hedge) {
      const over: Lie = (x, z) => lie(x, z) + tall;
      wallAlong(b, line, over, hedge, thick + 0.15, leaf, null, 0.1);
    }
  }
  for (const [x, z, tall, wide, color] of K.piers) {
    const y = lie(x, z);
    const paint = new Paint(color, LAYER.render);
    b.box(x, y - 1, z, 1, 0, wide, wide, tall + 1, paint);
    b.box(x, y + tall, z, 1, 0, wide + 0.12, wide + 0.12, 0.09, paint);
  }
  for (const line of K.gates) {
    railing(b, line, lie, "iron", K.gate);
  }
  const {boards} = K;
  wallAlong(
    b,
    middle(boards.from, boards.to, 1.2).map(p =>
      edgeOf(streets, p, "left", ROAD_WALLS.clear, true),
    ),
    lie,
    boards.tall,
    boards.thick,
    new Paint(boards.color, LAYER.planks),
    null,
    0,
  );
  lay(b, K.chippings, lie, new Paint(K.stones, LAYER.gravel), K);
  lay(b, K.yard, lie, new Paint(K.tarmac, LAYER.tarmac), K);
}

/** The rail along the kerb where the steps come down, and the white boards. */
function drawStepsFoot(
  b: MeshBuilder,
  lie: Lie,
  streets: Streets,
  {red, black}: Paints,
): void {
  const {rail, whites, white} = EASTERN_KERB;
  const {perRail} = rail;
  const row = middle(rail.from, rail.to, rail.every).map(p =>
    edgeOf(streets, p, "left", rail.in),
  );
  row.forEach(([x, z], k) => {
    const y = lie(x, z);
    const post = k % (perRail * 2) === 0 || k === row.length - 1;
    const wide = post ? 0.06 : 0.022;
    const color = !post && k % 2 ? red : black;
    b.box(x, y - 0.1, z, 1, 0, wide, wide, rail.tall + 0.1, color);
    if (k % perRail === 0 && k + 1 < row.length) {
      const [qx, qz] = row[Math.min(row.length - 1, k + perRail)];
      bars.add({x, y, z}, {x: qx, y: lie(qx, qz), z: qz}, rail.tall);
      for (const up of [0.12, rail.tall]) {
        pipe(
          b,
          new THREE.Vector3(x, y + up, z),
          new THREE.Vector3(qx, lie(qx, qz) + up, qz),
          0.025,
          black,
        );
      }
    }
  });
  const paint = new Paint(white, LAYER.render);
  for (const line of whites) {
    wallAlong(b, line, lie, 1.15, 0.12, paint, null, 1);
  }
}

function drawPoles(b: MeshBuilder, lie: Lie): void {
  const {pole, poles, way, steel} = EASTERN_KERB;
  const wood = new Paint(pole.color, LAYER.bark);
  const grey = new THREE.Color(steel);
  const road = middle(way[0], way[way.length - 1], 1);
  for (const [x, z, lamp] of poles) {
    const y = lie(x, z);
    drum(b, x, y - 0.5, z, pole.foot, pole.head, pole.tall + 0.5, 8, wood);
    stems.add(x, z, pole.foot, y + pole.tall);
    if (!lamp) {
      continue;
    }
    // Out over the road, whichever side of it the pole is on.
    const far = (p: Middle): number => Math.hypot(p.x - x, p.z - z);
    const near = road.reduce((a, p) => (far(p) < far(a) ? p : a));
    const long = far(near) || 1;
    const [ox, oz] = [(near.x - x) / long, (near.z - z) / long];
    const top = y + pole.tall - 0.6;
    const end = new THREE.Vector3(
      x + ox * pole.arm,
      top + 0.3,
      z + oz * pole.arm,
    );
    pipe(b, new THREE.Vector3(x, top, z), end, 0.035, grey);
    b.box(end.x, end.y - 0.06, end.z, ox, oz, 0.55, 0.2, 0.1, grey);
  }
}

/** The bars, the give-way line and the dashes, painted on the tarmac. */
function paintRoad(streets: Streets): THREE.Group {
  const {paint, bars, give, edge} = EASTERN_KERB;
  const b = new MeshBuilder({castShadow: false});
  b.bare(0.8);
  const white = new THREE.Color(paint.white);
  const yellow = new THREE.Color(paint.yellow);
  const on = (x: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, streets.top(x, z) + paint.proud, z);
  /** A line so thick, in pieces short enough to follow the road. */
  const stroke = (
    [ax, az]: Pair,
    [bx, bz]: Pair,
    thick: number,
    color: THREE.Color,
  ): void => {
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / len) * (thick / 2);
    const nz = ((bx - ax) / len) * (thick / 2);
    const parts = Math.ceil(len / 0.6);
    for (let k = 0; k < parts; k++) {
      const [s, t] = [k / parts, (k + 1) / parts];
      const [px, pz] = [ax + (bx - ax) * s, az + (bz - az) * s];
      const [qx, qz] = [ax + (bx - ax) * t, az + (bz - az) * t];
      b.quad(
        on(px - nx, pz - nz),
        on(qx - nx, qz - nz),
        on(qx + nx, qz + nz),
        on(px + nx, pz + nz),
        UP,
        color,
      );
    }
  };
  for (const p of middle(bars.from, bars.to, bars.every)) {
    const kerb = edgeOf(streets, p, "left", -bars.in);
    const start: Pair = [p.x + p.dz * 0.3, p.z - p.dx * 0.3];
    stroke(start, kerb, bars.thick, yellow);
  }
  for (const {from, to, thick} of give) {
    stroke(from, to, thick, white);
  }
  for (const p of middle(edge.from, edge.to, edge.dash + edge.gap)) {
    // Not over the way in to a gate.
    if (edge.skip.some(([from, to]) => p.x > from && p.x < to)) {
      continue;
    }
    const [x, z] = edgeOf(streets, p, "right", -edge.in);
    const end: Pair = [x + p.dx * edge.dash, z + p.dz * edge.dash];
    stroke([x, z], end, edge.thick, white);
  }
  return b.tiles(townPaint());
}

const CELLS = ["slow", "fifty", "warning", "lodgings"] as const;

/** Everything that is written there, side by side on one sheet. */
function sheet(): THREE.CanvasTexture {
  const SIZE = 256;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * CELLS.length;
  canvas.height = SIZE;
  const c = canvas.getContext("2d");
  if (!c) {
    throw new Error("no 2D canvas to letter the Eastern Road on");
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  const say = (
    text: string,
    x: number,
    y: number,
    tall: number,
    color: string,
    stretch: number,
  ): void => {
    c.save();
    c.translate(x, y);
    c.scale(1, stretch);
    c.font = `700 ${tall}px Arial, sans-serif`;
    c.fillStyle = color;
    c.fillText(text, 0, 0, SIZE - 12);
    c.restore();
  };
  const shape = (color: string, points: ReadonlyArray<Pair>): void => {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.closePath();
    c.fill();
  };
  const white = "#d9d8d2";
  const black = "#1c1d1f";
  say("SLOW", SIZE / 2, SIZE / 2 + 8, 88, white, 3.2);
  c.strokeStyle = white;
  c.lineWidth = 18;
  c.beginPath();
  c.arc(SIZE * 1.5, SIZE / 2, 112, 0, Math.PI * 2);
  c.stroke();
  say("50", SIZE * 1.5, SIZE / 2 + 6, 120, white, 1.3);
  // A yellow diamond: a side road on the left ahead.
  const mid = SIZE * 2.5;
  for (const [r, color] of [
    [124, black],
    [114, "#f2b91d"],
  ] as const) {
    shape(color, [
      [mid, SIZE / 2 - r],
      [mid + r, SIZE / 2],
      [mid, SIZE / 2 + r],
      [mid - r, SIZE / 2],
    ]);
  }
  c.fillStyle = black;
  c.fillRect(mid - 11, 70, 22, 116);
  c.fillRect(mid - 58, 120, 58, 16);
  // Two brown boards, one over the other, that point up the lane.
  for (const [top, text] of [
    [6, "HILLTOP"],
    [134, "B & B"],
  ] as const) {
    shape("#4b2f23", [
      [SIZE * 3 + 4, top],
      [SIZE * 4 - 34, top],
      [SIZE * 4 - 4, top + 58],
      [SIZE * 4 - 34, top + 116],
      [SIZE * 3 + 4, top + 116],
    ]);
    say(text, SIZE * 3.44, top + 60, 40, "#f0ede4", 1.3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  sendPicture(texture);
  return texture;
}

/** The way a heading points: 0 is north, and 90 is east. */
function heading(degrees: number): Pair {
  const a = THREE.MathUtils.degToRad(degrees);
  return [Math.sin(a), -Math.cos(a)];
}

/** What is written: on the road, and on the signs. */
function lettered(lie: Lie, streets: Streets): THREE.Group {
  const {painted, signs, paint, steel} = EASTERN_KERB;
  const map = sheet();
  const flat = new MeshBuilder({cell: Infinity, castShadow: false});
  const upright = new MeshBuilder({cell: Infinity});
  const plain = new THREE.Color(1, 1, 1);
  /** Pieces to each side of a word, so that it lies on the road's camber. */
  const PARTS = 4;
  for (const {what, at, facing, wide, long} of painted) {
    const [fx, fz] = heading(facing);
    const cell = CELLS.indexOf(what);
    const spot = (u: number, v: number): THREE.Vector3 => {
      const [a, o] = [(v - 0.5) * long, (u - 0.5) * wide];
      // To the right of whoever is reading it is (-fz, fx).
      const x = at[0] + fx * a - fz * o;
      const z = at[1] + fz * a + fx * o;
      return new THREE.Vector3(x, streets.top(x, z) + paint.proud, z);
    };
    const across = (n: number): number => (cell + n) / CELLS.length;
    for (let k = 0; k < PARTS * PARTS; k++) {
      const [u, v] = [(k % PARTS) / PARTS, Math.floor(k / PARTS) / PARTS];
      const [s, t] = [u + 1 / PARTS, v + 1 / PARTS];
      flat.quad(
        spot(u, v),
        spot(s, v),
        spot(s, t),
        spot(u, t),
        UP,
        plain,
        [across(u), v],
        [across(s), v],
        [across(s), t],
        [across(u), t],
      );
    }
  }
  const posts = new MeshBuilder();
  const grey = new THREE.Color(steel);
  for (const {what, at, up, wide, tall, facing} of signs) {
    const [x, z] = at;
    const y = lie(x, z);
    const [fx, fz] = heading(facing);
    const cell = CELLS.indexOf(what);
    posts.box(x, y - 0.3, z, 1, 0, 0.07, 0.07, up + tall / 2 + 0.3, grey);
    stems.add(x, z, 0.04, y + up + tall / 2);
    // The reader looks the other way, so their right is (fz, -fx).
    const spot = (u: number, v: number): THREE.Vector3 =>
      new THREE.Vector3(
        x + fz * u * wide + fx * 0.05,
        y + up + v * tall,
        z - fx * u * wide + fz * 0.05,
      );
    const [u0, u1] = [cell / CELLS.length, (cell + 1) / CELLS.length];
    upright.quad(
      spot(-0.5, -0.5),
      spot(0.5, -0.5),
      spot(0.5, 0.5),
      spot(-0.5, 0.5),
      {x: fx, y: 0, z: fz},
      plain,
      [u0, 0],
      [u1, 0],
      [u1, 1],
      [u0, 1],
    );
  }
  const group = posts.tiles(townMaterial());
  const look = {
    map,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.7,
  };
  const words = new THREE.Mesh(
    flat.geometry(),
    dress(
      new THREE.MeshStandardMaterial({
        ...look,
        // Closer than the street, or the two would flicker.
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
    ),
  );
  words.receiveShadow = true;
  const plates = new THREE.Mesh(
    upright.geometry(),
    dress(new THREE.MeshStandardMaterial(look)),
  );
  group.add(words, plates);
  return group;
}
