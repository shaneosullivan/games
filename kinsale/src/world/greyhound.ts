import * as THREE from "three";
import {GREYHOUND} from "../config";
import {MeshBuilder, Paint, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Face, arched, bar, glaze} from "./frame";
import {
  battenLights,
  block,
  panelled,
  quoins,
  sash,
  slab,
  wallBetween,
} from "./openings";
import {
  awning,
  barrel,
  bench,
  foldingChair,
  keg,
  roundTable,
  trail,
  tub,
  underfoot,
} from "./outside";
import {placard} from "./signs";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The Greyhound, off Street View and photographs: a tall thin cream house on
// Milk Market Street with a bottle green pub front, the low house with dormers
// next to it that is part of it, and behind them the Market Bar, the pink and
// the olive house that look out over Market Square. One pub, back to back.
// `u` runs along each front from its left end, as seen from outside.

/** The dog, running, for the board that hangs over the door. */
function drawBoard(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = "#ece6d2";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#1c2f2d";
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = "#1c2f2d";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.17}px Georgia, serif`;
  ctx.fillText("The", w / 2, h * 0.24);
  ctx.fillText("Grey Hound", w / 2, h * 0.88);
  const X = (t: number): number => w * (0.14 + t * 0.72);
  const Y = (t: number): number => h * (0.32 + t * 0.38);
  ctx.fillStyle = "#5d6266";
  ctx.strokeStyle = "#5d6266";
  // The deep chest and tucked-up belly that make it that dog and no other.
  ctx.beginPath();
  ctx.moveTo(X(0.13), Y(0.36));
  ctx.bezierCurveTo(X(0.3), Y(0.02), X(0.5), Y(0.26), X(0.72), Y(0.2));
  ctx.quadraticCurveTo(X(0.8), Y(0.02), X(0.88), Y(0.02));
  ctx.lineTo(X(1), Y(0.18));
  ctx.lineTo(X(0.87), Y(0.23));
  ctx.quadraticCurveTo(X(0.82), Y(0.4), X(0.78), Y(0.5));
  ctx.quadraticCurveTo(X(0.66), Y(0.82), X(0.52), Y(0.5));
  ctx.quadraticCurveTo(X(0.38), Y(0.36), X(0.3), Y(0.52));
  ctx.quadraticCurveTo(X(0.18), Y(0.66), X(0.13), Y(0.36));
  ctx.fill();
  ctx.lineCap = "round";
  ctx.lineWidth = h * 0.028;
  for (const line of [
    [0.75, 0.45, 0.88, 0.6, 1, 0.52],
    [0.7, 0.52, 0.8, 0.78, 0.93, 0.78],
    [0.24, 0.5, 0.2, 0.78, 0.04, 0.88],
    [0.2, 0.46, 0.1, 0.68, -0.05, 0.7],
    [0.14, 0.38, 0, 0.42, -0.08, 0.3],
  ]) {
    ctx.beginPath();
    ctx.moveTo(X(line[0]), Y(line[1]));
    ctx.lineTo(X(line[2]), Y(line[3]));
    ctx.lineTo(X(line[4]), Y(line[5]));
    ctx.stroke();
  }
}

export function buildGreyhound(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const G = GREYHOUND;
  const b = new MeshBuilder();
  b.bare(0.3);
  const random = rng(1690);
  const lie = underfoot(streets);
  const group = new THREE.Group();
  const signs: Array<SignSpot> = [];
  const low = -2.5;

  const level = (
    p: readonly [number, number],
    q: readonly [number, number],
  ): number => Math.max(lie(...p), lie((p[0] + q[0]) / 2, (p[1] + q[1]) / 2));
  const lane = wallBetween(b, G.east, G.corner, level(G.east, G.corner) + 0.1);
  const f = lane.f;
  const front = f.face("front", 0);

  const cream = new Paint(0xefe9d8, LAYER.render);
  const pink = new Paint(G.pink, LAYER.render);
  const olive = new Paint(G.olive, LAYER.render);
  const bottle = new THREE.Color(G.green);
  const deep = bottle.clone().multiplyScalar(0.62);
  const red = new THREE.Color(G.red);
  const wine = red.clone().multiplyScalar(0.72);
  const white = new THREE.Color(0xf2f1ec);
  const blue = new THREE.Color(0x5f7388);
  const slate = new Paint(0x4c5157, LAYER.slate);
  const black = new THREE.Color(0x1b1d20);
  const gold = new THREE.Color(0xd9b65c);
  const stone = new Paint(0xa9a69c, LAYER.concrete);
  const roof = (): THREE.Color => vary(slate, random, 0.06);
  const brass = new THREE.Color(0x6e5527);

  const letter = (
    face: Face,
    text: string,
    u: number,
    y: number,
    proud: number,
    width: number,
    height: number,
    color: THREE.Color,
    board: THREE.Color,
  ): void => {
    const along = face.at(1, 0, 0).sub(face.at(0, 0, 0));
    signs.push({
      text,
      color,
      board,
      position: face.at(u, y, proud),
      along: {x: along.x, z: along.z},
      facing: {x: face.out.x, z: face.out.z},
      width,
      height,
    });
  };

  // ---- the tall house -----------------------------------------------------
  const T = G.tall;
  const D = G.deep;
  f.pitched({
    u0: 0,
    u1: T,
    d0: 0,
    d1: D,
    eave: G.tallEave,
    ridge: G.tallEave + 1.9,
    along: "u",
    wall: cream,
    roof,
    over: 0.16,
    trim: black,
    deep: -low,
  });
  for (const [sill, tall, wide, panes] of [
    [3.95, 1.75, 1.12, [4, 4]],
    [6.65, 1.75, 1.12, [4, 4]],
    [9.05, 1.05, 0.95, [4, 2]],
  ] as const) {
    sash(b, front, {
      at: 2.75,
      sill,
      wide,
      tall,
      panes,
      frame: white,
      rim: 0.13,
      stone: blue,
      ledge: true,
    });
  }
  f.box(2.75, -0.2, 3.92, 1.35, 0.24, 0.2, deep);
  const boxAt = (u: number, y: number, long: number): void => {
    trail(b, f.at(u, -0.2, y), f.right, long, random);
  };
  boxAt(2.75, 4.12, 1.3);

  // The pub front: a wide window of small panes over a panelled stall riser,
  // the door set back at the right under half a cartwheel of glass.
  const u0 = 0.18;
  const u1 = T - 0.12;
  const door = [3.92, 4.92] as const;
  const glass = [0.62, 3.55] as const;
  slab(b, front, u0, low, u1, 3.02, 0.1, bottle);
  slab(b, front, u0 - 0.03, low, u1 + 0.03, 0.12, 0.17, stone);
  // The riser's panels.
  for (let k = 0; k < 3; k++) {
    const w = (glass[1] - glass[0]) / 3;
    const p0 = glass[0] + k * w + 0.05;
    bar(b, front, p0, 0.24, p0 + w - 0.1, 0.72, 0.105, deep);
    bar(b, front, p0 + 0.04, 0.28, p0 + w - 0.14, 0.68, 0.11, bottle);
  }
  const shop: Face = {...front, at: (c, y, p) => front.at(c, y, p + 0.1)};
  const mid = (glass[0] + glass[1]) / 2;
  const half = (glass[1] - glass[0]) / 2;
  glaze(b, "square", shop, mid, 0.86, half, 1.72, 0.02);
  battenLights(b, shop, glass, [0.86, 2.58], [8, 4], 0.045, 0.05, white);
  slab(b, shop, glass[0] - 0.09, 0.76, glass[1] + 0.09, 0.86, 0.14, white);
  for (const u of [u0 + 0.13, 3.73, u1 - 0.13]) {
    slab(b, shop, u - 0.11, 0.12, u + 0.11, 2.72, 0.06, bottle);
    bar(b, shop, u - 0.05, 0.42, u + 0.05, 2.5, 0.065, deep);
    slab(b, shop, u - 0.14, 2.62, u + 0.14, 2.74, 0.1, bottle);
    slab(b, shop, u - 0.14, 0.12, u + 0.14, 0.34, 0.09, bottle);
  }
  const way = (door[0] + door[1]) / 2;
  bar(b, shop, door[0], 0.1, door[1], 2.62, 0.02, black);
  slab(b, shop, way - 0.42, 0.12, way + 0.42, 2.05, 0.03, deep);
  panelled(b, shop, way, 0.14, 0.78, 1.88, bottle, 3);
  glaze(b, "round", shop, way, 2.12, 0.42, 0.42, 0.03);
  arched(b, "round", shop, way, 2.12, 0.42, 0.42, 0.06, white, 0.05);
  slab(b, shop, way - 0.46, 2.07, way + 0.46, 2.13, 0.07, white);
  for (const a of [0.25, 0.5, 0.75]) {
    const c = Math.cos(a * Math.PI);
    const s = Math.sin(a * Math.PI);
    pipe(
      b,
      shop.at(way + c * 0.12, 2.12 + s * 0.12, 0.05),
      shop.at(way + c * 0.42, 2.12 + s * 0.42, 0.05),
      0.012,
      white,
    );
  }
  arched(b, "round", shop, way, 2.13, 0.1, 0.1, 0.06, white, 0.025);
  drum(
    b,
    ...(shop.at(way + 0.3, 1.05, 0.1).toArray() as [number, number, number]),
    0.035,
    0.035,
    0.05,
    8,
    brass,
  );
  f.box(way, -0.38, low, 1.3, 0.5, 0.1 - low, stone);
  // Its name in gold, between two scrolls, under a cornice.
  slab(b, shop, u0 - 0.04, 2.74, u1 + 0.04, 3.2, 0.12, bottle);
  slab(b, shop, u0 - 0.1, 3.2, u1 + 0.1, 3.28, 0.2, bottle);
  slab(b, shop, u0 - 0.15, 3.28, u1 + 0.15, 3.36, 0.27, deep);
  for (const u of [u0 + 0.12, u1 - 0.12]) {
    slab(b, shop, u - 0.13, 2.7, u + 0.13, 3.24, 0.19, bottle);
  }
  const name = (u0 + u1) / 2;
  letter(shop, "THE GREY HOUND", name, 2.97, 0.135, 2.9, 0.34, gold, bottle);
  letter(shop, "ESTBL. 1690", u0 + 0.62, 2.97, 0.135, 0.62, 0.2, gold, bottle);
  letter(shop, "ESTBL. 1690", u1 - 0.62, 2.97, 0.135, 0.62, 0.2, gold, bottle);
  // Gold leaf low down on the glass.
  for (const s of [-1, 1]) {
    const words = placard(
      shop.at(mid + s * half * 0.5, 1.5, 0.056),
      front.out,
      1.3,
      0.62,
      [512, 244],
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "#dcc071";
        ctx.textAlign = "center";
        ctx.font = `bold ${h * 0.34}px Georgia, serif`;
        ctx.fillText("MURPHY'S", w / 2, h * 0.4);
        ctx.fillText("STOUT", w / 2, h * 0.9);
      },
      {roughness: 0.35, metalness: 0.3, transparent: true},
    );
    words.receiveShadow = false;
    group.add(words);
  }

  // ---- the low house ------------------------------------------------------
  const P = G.low;
  const E = G.lowEave;
  f.pitched({
    u0: T,
    u1: P,
    d0: 0,
    d1: D,
    eave: E,
    ridge: E + 2.9,
    along: "u",
    wall: cream,
    roof,
    over: 0.1,
    trim: black,
    deep: -low,
  });
  const span = P - T;
  for (const t of [0.24, 0.76]) {
    const u = T + span * t;
    // Its dormers sit on the wall itself, with slates down their cheeks.
    f.pitched({
      u0: u - 0.62,
      u1: u + 0.62,
      d0: -0.02,
      d1: 2.4,
      eave: E + 1.05,
      ridge: E + 1.75,
      along: "d",
      wall: slate,
      roof,
      over: 0.12,
      trim: black,
      deep: -E,
    });
    const cheek = f.face("front", -0.03);
    sash(b, cheek, {
      at: u,
      sill: E + 0.05,
      wide: 0.72,
      tall: 0.95,
      panes: [2, 2],
      frame: white,
      rim: 0.06,
      stone: white,
    });
    sash(b, front, {
      at: u,
      sill: 0.95,
      wide: 0.7,
      tall: 1.05,
      panes: [3, 4],
      frame: white,
      rim: 0.09,
      stone: bottle,
      ledge: true,
    });
    boxAt(u, 0.93, 0.75);
  }
  sash(b, front, {
    at: T + span / 2,
    sill: 3.25,
    wide: 0.78,
    tall: 1.15,
    panes: [3, 4],
    frame: white,
    rim: 0.08,
    stone: blue,
    ledge: true,
  });
  panelled(b, front, T + span / 2, 0, 0.84, 2.02, bottle, 2);
  slab(
    b,
    front,
    T + span / 2 - 0.52,
    2.02,
    T + span / 2 + 0.52,
    2.12,
    0.1,
    bottle,
  );
  for (const s of [-1, 1]) {
    const u = T + span / 2 + s * 0.47;
    slab(b, front, u - 0.05, 0, u + 0.05, 2.05, 0.08, bottle);
  }

  // The board, on a bracket with a curl to it.
  const hang = T + 0.25;
  const arm = 3.55;
  pipe(b, f.at(hang, 0, arm), f.at(hang, -1.25, arm), 0.02, black);
  pipe(b, f.at(hang, 0, arm - 0.5), f.at(hang, -0.6, arm), 0.014, black);
  for (let k = 0; k < 8; k++) {
    const spot = (n: number): THREE.Vector3 => {
      const a = (n / 8) * Math.PI * 1.6;
      return f.at(
        hang,
        -0.75 + Math.cos(a) * 0.16,
        arm + 0.16 + Math.sin(a) * 0.16,
      );
    };
    pipe(b, spot(k), spot(k + 1), 0.01, black);
  }
  for (const d of [-0.35, -1.1]) {
    pipe(b, f.at(hang, d, arm), f.at(hang, d, arm - 0.12), 0.008, black);
  }
  const board = f.at(hang, -0.72, arm - 0.42);
  for (const s of [-1, 1]) {
    const out = f.right.clone().multiplyScalar(s);
    group.add(
      placard(
        board.clone().addScaledVector(out, 0.02),
        out,
        0.95,
        0.62,
        [512, 334],
        drawBoard,
      ),
    );
  }

  // ---- the Market Bar -----------------------------------------------------
  const square = wallBetween(
    b,
    G.corner,
    G.south,
    level(G.corner, G.south) + 0.08,
  );
  const q = square.f;
  const W = square.wide;
  const wall = q.face("front", 0);
  const M = G.marketDeep;
  const S = G.split;
  const eave = G.marketEave;
  for (const [a, c, paint] of [
    [0, S, pink],
    [S, W, olive],
  ] as const) {
    q.pitched({
      u0: a,
      u1: c,
      d0: 0,
      d1: M,
      eave,
      ridge: eave + 1.7,
      along: "u",
      wall: paint,
      roof,
      over: 0.12,
      trim: black,
      deep: -low,
    });
  }
  // Up the end wall on the lane, a chimney as wide as a door.
  block(
    b,
    q,
    [0, 0.62],
    [M / 2 - 0.65, M / 2 + 0.65],
    [eave, eave + 2.75],
    pink,
  );
  block(
    b,
    q,
    [-0.06, 0.68],
    [M / 2 - 0.72, M / 2 + 0.72],
    [eave + 2.6, eave + 2.75],
    pink,
  );
  for (const d of [-0.35, 0.35]) {
    const p = q.at(0.3, M / 2 + d, eave + 2.75);
    drum(b, p.x, p.y, p.z, 0.13, 0.1, 0.42, 10, new THREE.Color(0xb5643c));
  }
  const ends = new THREE.Color(0x3a3431);
  for (const [sill, tall] of [
    [3.75, 1.75],
    [6.3, 1.25],
  ]) {
    // Pink: one wide window with a flat arch. Olive: a narrow one, red.
    sash(b, wall, {
      at: S / 2,
      sill,
      wide: 1.75,
      tall,
      panes: [3, 2],
      frame: ends,
      rim: 0.1,
      stone: pink.clone().multiplyScalar(0.8),
      ledge: true,
    });
    sash(b, wall, {
      at: S + (W - S) / 2,
      sill,
      wide: 1.05,
      tall,
      panes: [3, 2],
      frame: red,
      rim: 0.05,
      stone: wine,
      ledge: true,
    });
  }
  const line = pink.clone().multiplyScalar(0.86);
  slab(b, wall, 0, 5.92, S, 6.06, 0.05, line);
  const dun = new Paint(0x5f583f, LAYER.render);
  quoins(b, wall, S + 0.02, 3.5, eave - 0.1, 1, dun);
  quoins(b, wall, W, 3.5, eave - 0.1, -1, dun);

  // Street doors and windows, all of it pillar-box red.
  slab(b, wall, S, low, W, 3.1, 0.06, wine);
  const bay: Face = {...wall, at: (c, y, p) => wall.at(c, y, p + 0.06)};
  const pane = (
    c: number,
    wide: number,
    foot: number,
    lights: number,
  ): void => {
    const y1 = 2.6;
    glaze(b, "square", bay, c, foot, wide / 2, y1 - foot, 0.02);
    battenLights(
      b,
      bay,
      [c - wide / 2, c + wide / 2],
      [foot, y1],
      [lights, 1],
      0.09,
      0.07,
      red,
    );
    slab(
      b,
      bay,
      c - wide / 2 - 0.12,
      foot - 0.1,
      c + wide / 2 + 0.12,
      foot,
      0.13,
      red,
    );
    slab(
      b,
      bay,
      c - wide / 2 - 0.12,
      y1,
      c + wide / 2 + 0.12,
      y1 + 0.12,
      0.11,
      red,
    );
  };
  pane(1.95, 1.75, 0.42, 4);
  panelled(b, bay, 4.15, 0, 1.25, 2.35, red, 3);
  slab(b, bay, 3.42, 2.35, 4.88, 2.5, 0.09, red);
  pane(S + 1.55, 2.05, 0.95, 4);
  for (const u of [S + 0.16, S + 2.95, W - 0.14]) {
    slab(b, bay, u - 0.12, 0, u + 0.12, 2.9, 0.09, red);
  }
  bar(b, bay, S + 3.12, 0.02, S + 4.02, 2.2, 0.02, black);
  glaze(b, "square", bay, S + 3.57, 2.25, 0.45, 0.4, 0.03);
  slab(b, bay, S + 0.42, 0.25, S + 2.7, 0.8, 0.04, red);
  letter(bay, "BAR  BAR  BAR", 1.95, 1.15, 0.05, 1.5, 0.24, gold, black);
  const cloth = new THREE.Color(0x232528);
  for (const [a, c] of [
    [0.08, S - 0.1],
    [S + 0.1, W - 0.05],
  ]) {
    awning(b, wall, a, c, 3.42, 0.95, 0.32, 0.26, cloth);
    const edge: Face = {...wall, at: (n, y, p) => wall.at(n, y, p + 0.97)};
    letter(
      edge,
      "THE MARKET",
      (a + c) / 2,
      2.97,
      0.008,
      1.7,
      0.17,
      white,
      cloth,
    );
  }
  // Coloured bulbs strung under the awnings.
  const bulbs = [0xd9443c, 0xe8c545, 0x3f8f55, 0x3f6fb5, 0xe9e3cf];
  const string = (n: number): THREE.Vector3 => {
    const t = n * 5;
    return wall.at(
      0.2 + n * (W - 0.4),
      2.68 - 0.16 * Math.sin((t % 1) * Math.PI),
      0.3,
    );
  };
  for (let k = 0; k < 40; k++) {
    pipe(b, string(k / 40), string((k + 1) / 40), 0.006, black);
    const p = string(k / 40);
    drum(
      b,
      p.x,
      p.y - 0.09,
      p.z,
      0.028,
      0.02,
      0.07,
      6,
      new THREE.Color(bulbs[k % 5]),
    );
  }
  // Brass lamps over the windows, and a lit sign at the far corner.
  for (const u of [0.7, 3.1, S + 0.9, S + 2.4]) {
    slab(b, wall, u - 0.2, 2.72, u + 0.2, 2.84, 0.24, brass);
  }
  q.box(W - 0.35, -0.5, 3.75, 0.2, 0.62, 0.95, black);
  for (const s of [-1, 1]) {
    const side = q.face(s < 0 ? "left" : "right", W - 0.35 + s * 0.1);
    letter(side, "MURPHY'S", -0.5, 4.22, 0.02, 0.56, 0.2, white, red);
  }

  // ---- outside ------------------------------------------------------------
  const wood = new THREE.Color(0xc39a5c);
  const top = new THREE.Color(0x3c3f43);
  const onLane = (u: number, d: number): THREE.Vector3 => {
    const p = f.at(u, d, 0);
    return p.setY(lie(p.x, p.z));
  };
  const onSquare = (u: number, d: number): THREE.Vector3 => {
    const p = q.at(u, d, 0);
    return p.setY(lie(p.x, p.z));
  };
  for (const [u, high] of [
    [0.55, 3],
    [0.98, 3],
    [1.41, 2],
    [1.84, 2],
    [2.27, 1],
  ]) {
    for (let k = 0; k < high; k++) {
      const p = onLane(u, -0.62 - (k % 2) * 0.02);
      keg(b, p.setY(p.y + k * 0.545));
    }
  }
  barrel(b, onLane(T - 0.1, -0.75));
  barrel(b, onLane(T + 3.2, -0.6));
  const seats = (p: THREE.Vector3, turn: number): void => {
    roundTable(b, p, top);
    for (const s of [0, 1]) {
      const a = turn + s * Math.PI;
      const at = p.clone();
      at.x += Math.sin(a) * 0.62;
      at.z -= Math.cos(a) * 0.62;
      foldingChair(b, at.setY(lie(at.x, at.z)), a, wood);
    }
  };
  for (const u of [1.6, 3.4, T + 1.1, T + 2.9]) {
    seats(onLane(u, -1.75), random() * 3);
  }
  for (const u of [1.1, 2.9, S + 0.9, S + 2.4]) {
    seats(onSquare(u, -1.55), random() * 3);
  }
  const turned = Math.atan2(q.right.z, q.right.x);
  bench(
    b,
    onSquare(S + 1.6, -3.1),
    turned + Math.PI,
    new THREE.Color(0xd8c587),
  );
  tub(b, onSquare(-0.6, -2.9), random);
  tub(b, onSquare(W - 0.6, -2.8), random);

  // Down-pipes between the houses.
  for (const u of [T - 0.05, P - 0.08]) {
    pipe(b, f.at(u, -0.07, low), f.at(u, -0.07, E), 0.045, black);
  }
  pipe(b, q.at(S, -0.08, 3.5), q.at(S, -0.08, eave), 0.045, black);
  group.add(b.tiles(townMaterial()));
  return {group, signs};
}
