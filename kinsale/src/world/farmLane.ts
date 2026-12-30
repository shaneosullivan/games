import * as THREE from "three";
import {FARM_LANE} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial, townPaint} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {lay} from "./easternKerb";
import {Face, Frame} from "./frame";
import {block, quoins, sash, slab, wallBetween} from "./openings";
import {railing, wallAlong} from "./planting";
import {placard} from "./signs";
import {solids} from "./solids";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Farm Lane, from the mill on Barrack Hill past the farm and the Co-op's shop
// to Cluain Mara: the parts that are made nowhere else. The sheds are in
// steelUnits.ts, the walls and fences in ROAD_WALLS. Walked in Street View,
// October 2025.

type Spot = readonly [number, number];
type Lie = (x: number, z: number) => number;
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
type Show = (
  at: THREE.Vector3,
  out: {x: number; z: number},
  w: number,
  h: number,
  draw: Draw,
) => void;

const L = FARM_LANE;
const plain = (color: number): Paint => new Paint(color, LAYER.plain);

export function buildFarmLane(streets: Streets): THREE.Group {
  const b = new MeshBuilder({cell: 90});
  b.bare(0.5);
  const lie: Lie = streets.top;
  const group = new THREE.Group();
  const show: Show = (at, out, w, h, draw) => {
    const tall = h > w ? 512 : 160;
    const size = [Math.round((tall * w) / h), tall] as const;
    group.add(placard(at, out, w, h, size, draw, {roughness: 0.5}));
  };
  drawShop(b, lie, show);
  drawTunnels(b, lie);
  drawTotem(b, lie, show);
  drawMill(b, lie, show);
  drawBarn(b, lie);
  drawLean(b, lie);
  drawRound(b, lie);
  drawFrame(b, lie);
  drawYard(b, lie);
  drawLamps(b, lie);
  const paint = new MeshBuilder({castShadow: false, cell: 90});
  paint.bare(0.8);
  drawLines(paint, streets);
  group.add(b.tiles(townMaterial()), paint.tiles(townPaint()));
  return group;
}

/** The highest of the ground at some corners, a hair over it. */
const footOf = (lie: Lie, spots: ReadonlyArray<Spot>): number =>
  Math.max(...spots.map(([x, z]) => lie(x, z))) + 0.03;

const words = (
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tall: number,
  color: string,
  most: number,
): void => {
  c.fillStyle = color;
  c.font = `800 ${tall}px Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y, most);
};

/** The Co-op's mark: a blue lens with a red line under the name. */
const lens = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void => {
  c.beginPath();
  c.ellipse(x, y, r, r * 0.52, 0, 0, Math.PI * 2);
  c.fillStyle = "#f4f5f6";
  c.fill();
  c.beginPath();
  c.ellipse(x, y, r * 0.93, r * 0.45, 0, 0, Math.PI * 2);
  c.fillStyle = "#23479b";
  c.fill();
  c.fillStyle = "#cf2b32";
  c.fillRect(x - r * 0.7, y + r * 0.2, r * 1.4, r * 0.07);
  words(c, "Bandon", x, y, r * 0.42, "#ffffff", r * 1.6);
};

const retail: Draw = (c, w, h) => {
  c.fillStyle = "#23479b";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#e4e6e6";
  c.fillRect(0, 0, w * 0.3, h);
  lens(c, w * 0.15, h * 0.5, w * 0.13);
  words(c, "Retail Centre", w * 0.65, h * 0.4, h * 0.42, "#fff", w * 0.64);
  words(c, "Kinsale", w * 0.65, h * 0.78, h * 0.24, "#fff", w * 0.4);
};

const homevalue: Draw = (c, w, h) => {
  c.fillStyle = "#e4e6e6";
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h * 0.34);
  c.rotate(Math.PI / 4);
  c.fillStyle = "#cb2a32";
  c.fillRect(-h * 0.2, -h * 0.2, h * 0.4, h * 0.4);
  c.restore();
  words(c, "H", w / 2, h * 0.35, h * 0.36, "#fff", w * 0.4);
  words(c, "Homevalue", w / 2, h * 0.82, h * 0.26, "#2f3338", w * 0.96);
};

const board =
  (ground: string, ink: string, lines: ReadonlyArray<string>): Draw =>
  (c, w, h) => {
    c.fillStyle = ground;
    c.fillRect(0, 0, w, h);
    const tall = h / (lines.length + 0.3);
    lines.forEach((line, k) =>
      words(c, line, w / 2, tall * (k + 0.67), tall * 0.72, ink, w * 0.92),
    );
  };

const agriFeeds: Draw = (c, w, h) => {
  c.fillStyle = "#23479b";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#f1f2f3";
  c.fillRect(0, 0, w * 0.32, h);
  c.fillRect(0, 0, w, h * 0.06);
  c.fillRect(0, h * 0.94, w, h * 0.06);
  lens(c, w * 0.16, h * 0.5, w * 0.135);
  words(c, "Agri-Feeds", w * 0.64, h * 0.52, h * 0.56, "#fff", w * 0.6);
};

// ---- the shop --------------------------------------------------------------

function drawShop(b: MeshBuilder, lie: Lie, show: Show): void {
  const S = L.shop;
  const {f, wide} = wallBetween(
    b,
    S.left,
    S.right,
    footOf(lie, [S.left, S.right]),
  );
  const white = new Paint(S.colors.white, LAYER.render);
  const band = plain(S.colors.band);
  const frame = plain(S.colors.frame);
  const split = S.tall - S.band;
  // A thin box stood up in front of the gable, and back along one side.
  block(b, f, [0, wide], [-S.deep, 0.1], [-2, split], white, white);
  block(b, f, [0, wide], [-S.deep, 0.1], [split, S.tall], band, band);
  block(b, f, [-0.25, 0.05], [-S.deep, S.side], [-2, split], white, white);
  block(b, f, [-0.25, 0.05], [-S.deep, S.side], [split, S.tall], band, band);
  const front = f.face("front", -S.deep);
  const look = {frame, rim: 0.06, stone: frame};
  const pane = (
    face: Face,
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    panes: readonly [number, number],
  ): void =>
    sash(b, face, {
      at: (u0 + u1) / 2,
      sill: y0,
      wide: u1 - u0,
      tall: y1 - y0,
      panes,
      ...look,
    });
  // Glass along the left, a door in it, and the dark part to its right.
  slab(b, front, 0.2, 0, 14.4, S.glass + 0.25, 0.03, frame);
  pane(front, 0.4, 7.4, 0.1, S.glass, [5, 3]);
  pane(front, 7.9, 11, 0.05, 2.7, [2, 1]);
  pane(front, 7.9, 11, 2.9, S.glass, [3, 1]);
  pane(front, 11.4, 14.2, 0.1, S.glass, [2, 3]);
  slab(b, front, 14.6, 0, 18.6, split, 0.04, band);
  pane(front, 15.2, 18, 0.2, 5.4, [2, 4]);
  slab(b, front, 19, 0, 21.8, 2.3, 0.05, frame);
  // The posts that hold the front of the way in up.
  slab(b, front, 7.6, 2.75, 14.4, 2.95, 0.7, frame);
  show(front.at(5.2, 5.4, 0.08), front.out, 7.6, 1.55, retail);
  [
    ["DIY", "Electrical"],
    ["Home", "Agri"],
    ["Garden", "Trade"],
  ].forEach((row, k) =>
    row.forEach((name, n) =>
      show(
        front.at(10.8 + n * 1.9, 6 - k * 0.6, 0.08),
        front.out,
        1.7,
        0.46,
        board("#23479b", "#ffffff", [name]),
      ),
    ),
  );
  show(front.at(20.8, 5.4, 0.08), front.out, 3.4, 2, homevalue);
  // The side of it over the garden centre says it all again.
  const side = f.face("left", -0.25);
  pane(side, 0.2, 4.6, 0.1, S.glass, [3, 3]);
  show(side.at(2.2, 5.5, 0.06), side.out, 3.2, 1.8, (c, w, h) => {
    c.fillStyle = "#e4e6e6";
    c.fillRect(0, 0, w, h);
    lens(c, w / 2, h / 2, w * 0.46);
  });
  show(side.at(7.6, 5.4, 0.06), side.out, 3.2, 1.9, homevalue);
  // And a board of it on the pales of the yard, further on.
  const [bx, bz] = S.board;
  const out = new THREE.Vector3(0.81, 0, -0.585);
  show(new THREE.Vector3(bx, lie(bx, bz) + 1.45, bz), out, 4.4, 0.95, retail);
  // Steel posts to keep cars off the glass.
  for (let u = 1; u < wide; u += 2.2) {
    const p = f.at(u, -S.deep - 1.7, 0);
    const y = lie(p.x, p.z);
    drum(b, p.x, y - 0.1, p.z, 0.06, 0.06, 1, 8, plain(0x9aa0a4));
    stems.add(p.x, p.z, 0.07);
  }
}

function drawTunnels(b: MeshBuilder, lie: Lie): void {
  const T = L.tunnels;
  const at = (across: number, along: number): Spot => [
    T.start[0] + T.across[0] * across + T.along[0] * along,
    T.start[1] + T.across[1] * across + T.along[1] * along,
  ];
  const foot = footOf(lie, [at(0, 0), at(T.wide * T.count, 0)]);
  const skin = plain(T.skin);
  const mesh = new Paint(T.mesh, LAYER.planks);
  const steel = plain(0x8f979a);
  const spot = (across: number, y: number, along: number): THREE.Vector3 => {
    const [x, z] = at(across, along);
    return new THREE.Vector3(x, foot + y, z);
  };
  const back = new THREE.Vector3(T.along[0], 0, T.along[1]);
  const over = new THREE.Vector3(T.across[0], 0, T.across[1]);
  for (let n = 0; n < T.count; n++) {
    arched(b, {
      spot: (a, y, d) => spot(n * T.wide + a, y, d),
      over,
      back,
      wide: T.wide,
      long: T.long,
      wall: T.wall,
      rise: T.rise,
      skin: () => skin,
      side: mesh,
      end: skin,
      open: true,
    });
    pipe(b, spot(n * T.wide, 0, 0), spot(n * T.wide, T.wall, 0), 0.06, steel);
  }
  // Green mesh across the front, with the plants behind it.
  const wide = T.wide * T.count;
  solids.add(
    (
      [
        [0, 0],
        [wide, 0],
        [wide, T.long],
        [0, T.long],
      ] as const
    ).map(([a, d]) => {
      const [x, z] = at(a, d);
      return {x, z};
    }),
    foot + T.wall + T.rise,
  );
  const out = back.clone().negate();
  for (const s of [1, -1]) {
    b.quad(
      spot(0, -1, -0.02 * s),
      spot(wide, -1, -0.02 * s),
      spot(wide, 1.9, -0.02 * s),
      spot(0, 1.9, -0.02 * s),
      out.clone().multiplyScalar(s),
      mesh,
    );
  }
}

interface Arched {
  spot: (across: number, y: number, along: number) => THREE.Vector3;
  over: THREE.Vector3;
  back: THREE.Vector3;
  wide: number;
  long: number;
  wall: number;
  rise: number;
  skin: (piece: number) => THREE.Color;
  side: THREE.Color;
  end: THREE.Color;
  /** Nothing across its ends under the arch. */
  open?: boolean;
}

/** A long shed with a round roof. */
function arched(b: MeshBuilder, s: Arched): void {
  const parts = 10;
  const mid = s.wide / 2;
  const curve = (k: number): {a: number; y: number; n: THREE.Vector3} => {
    const t = Math.PI * (1 - k / parts);
    return {
      a: mid + Math.cos(t) * mid,
      y: s.wall + Math.sin(t) * s.rise,
      n: s.over
        .clone()
        .multiplyScalar(Math.cos(t) * s.rise)
        .setY(Math.sin(t) * mid),
    };
  };
  for (let k = 0; k < parts; k++) {
    const [p, q] = [curve(k), curve(k + 1)];
    const n = p.n.clone().add(q.n).normalize();
    // Both ways out, as it is looked up into from the front.
    for (const way of [1, -1]) {
      const dy = way > 0 ? 0.03 : 0;
      b.quad(
        s.spot(p.a, p.y + dy, 0),
        s.spot(q.a, q.y + dy, 0),
        s.spot(q.a, q.y + dy, s.long),
        s.spot(p.a, p.y + dy, s.long),
        n.clone().multiplyScalar(way),
        s.skin(k),
      );
    }
    for (const [d, out] of [
      [0, -1],
      [s.long, 1],
    ]) {
      b.tri(
        s.spot(p.a, p.y, d),
        s.spot(q.a, q.y, d),
        s.spot(mid, s.wall, d),
        s.back.clone().multiplyScalar(out),
        s.end,
      );
    }
  }
  for (const [a, out] of [
    [0, -1],
    [s.wide, 1],
  ]) {
    b.quad(
      s.spot(a, -2, 0),
      s.spot(a, -2, s.long),
      s.spot(a, s.wall, s.long),
      s.spot(a, s.wall, 0),
      s.over.clone().multiplyScalar(out),
      s.side,
    );
  }
  for (const [d, out] of s.open
    ? [[s.long, 1]]
    : [
        [0, -1],
        [s.long, 1],
      ]) {
    b.quad(
      s.spot(0, -2, d),
      s.spot(s.wide, -2, d),
      s.spot(s.wide, s.wall, d),
      s.spot(0, s.wall, d),
      s.back.clone().multiplyScalar(out),
      s.side,
    );
  }
}

function drawTotem(b: MeshBuilder, lie: Lie, show: Show): void {
  const T = L.totem;
  const [x, z] = T.at;
  const y = lie(x, z);
  // Side on to the road, to be read by whoever is coming along it.
  const out = new THREE.Vector3(0.66, 0, 0.75);
  b.box(
    x,
    y - 0.3,
    z,
    out.z,
    -out.x,
    T.wide,
    T.deep,
    T.tall + 0.3,
    plain(0x2c4f9e),
  );
  for (const s of [1, -1]) {
    const face = out.clone().multiplyScalar(s);
    const at = new THREE.Vector3(x, y + T.tall / 2, z);
    show(
      at.addScaledVector(face, T.deep / 2 + 0.02),
      face,
      T.wide,
      T.tall,
      (c, w, h) => {
        c.fillStyle = "#2c4f9e";
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#cb2a32";
        c.fillRect(0, h * 0.24, w, h * 0.17);
        c.fillStyle = "#f1f2f3";
        c.fillRect(0, h * 0.46, w, h * 0.34);
        words(c, "H", w / 2, h * 0.11, w * 0.4, "#fff", w * 0.6);
        words(c, "Homevalue", w / 2, h * 0.33, w * 0.17, "#fff", w * 0.9);
        lens(c, w / 2, h * 0.57, w * 0.42);
        words(c, "Retail", w / 2, h * 0.69, w * 0.2, "#23479b", w * 0.9);
        words(c, "Centre", w / 2, h * 0.75, w * 0.2, "#23479b", w * 0.9);
      },
    );
  }
  stems.add(x, z, T.wide / 2, y + T.tall);
  // A boulder at the foot of it.
  const rock = new Paint(0x8c877b, LAYER.rock);
  const [rx, rz] = T.rock;
  const ry = lie(rx, rz) - 0.2;
  drum(b, rx, ry, rz, 0.75, 0.62, 0.7, 7, rock, null);
  drum(b, rx, ry + 0.7, rz, 0.62, 0.3, 0.32, 7, rock);
  stems.add(rx, rz, 0.65, ry + 1);
}

// ---- the mill --------------------------------------------------------------

function drawMill(b: MeshBuilder, lie: Lie, show: Show): void {
  const M = L.lookout;
  const {f} = wallBetween(b, M.left, M.right, footOf(lie, [M.left, M.right]));
  const sheet = new Paint(0x6a655a, LAYER.cladding);
  const dark = plain(0x34383b);
  f.box(M.at, -M.out / 2, M.low, M.wide, M.out, M.tall, sheet);
  const face = f.face("front", -M.out);
  for (let k = 0; k < 4; k++) {
    sash(b, face, {
      at: M.at - M.wide / 2 + (M.wide * (k + 0.5)) / 4,
      sill: M.low + 1,
      wide: M.wide / 4 - 0.3,
      tall: 0.9,
      panes: [1, 1],
      frame: dark,
      rim: 0.05,
      stone: dark,
    });
  }
  // A big board on legs behind the wall, on each side of the gates, and lettered
  // on both sides for whoever is on the road.
  for (const [x, z, ox, oz] of [
    [751.5, -626.4, -0.52, -0.855],
    [712, -648.8, 0.35, -0.937],
  ]) {
    const y = lie(x, z);
    const out = new THREE.Vector3(ox, 0, oz).normalize();
    const [rx, rz] = [out.z, -out.x];
    const board = plain(0xe6e8ea);
    b.box(x, y + 2.05, z, rx, rz, 5.6, 0.08, 1.3, board);
    for (const s of [-2.2, 2.2]) {
      const post = new THREE.Vector3(x + rx * s, y - 0.3, z + rz * s);
      pipe(b, post, post.clone().setY(y + 2.1), 0.06, plain(0x8f979a));
    }
    for (const s of [1, -1]) {
      const face = out.clone().multiplyScalar(s);
      const at = new THREE.Vector3(x, y + 2.7, z).addScaledVector(face, 0.06);
      show(at, face, 5.6, 1.3, agriFeeds);
    }
  }
}

// ---- the farm --------------------------------------------------------------

/** End on to the road: sheets of tin nailed up over a painted foot. */
function drawBarn(b: MeshBuilder, lie: Lie): void {
  const B = L.barn;
  const [ax, az] = B.front;
  const long = Math.hypot(B.back[0] - ax, B.back[1] - az);
  const into: Spot = [(B.back[0] - ax) / long, (B.back[1] - az) / long];
  const f = new Frame(b, [ax, az], into, lie(ax, az) + 0.02);
  const tin = new Paint(B.tin, LAYER.corrugated);
  const roof = [B.tin, B.rust, B.tin, B.tin].map(
    c => new Paint(c, LAYER.corrugated),
  );
  const half = B.wide / 2;
  f.pitched({
    u0: -half,
    u1: half,
    d0: 0,
    d1: long,
    eave: B.eave,
    ridge: B.ridge,
    along: "d",
    wall: tin,
    roof: k => roof[(k * 7) % roof.length],
    over: 0.12,
    trim: plain(0x596267),
    deep: 1.5,
  });
  const base = new Paint(B.base, LAYER.render);
  slab(b, f.face("front", 0), -half, -1, half, B.foot, 0.08, base);
  // A window and a door in the side to the yard.
  const side = f.face("right", half);
  slab(b, side, 0, -1, long, 0.9, 0.05, base);
  slab(b, side, 5.6, 0, 7.4, 2.3, 0.07, plain(0x3f484d));
  sash(b, side, {
    at: 3.4,
    sill: 2.1,
    wide: 1,
    tall: 0.8,
    panes: [2, 1],
    frame: plain(0xe9e9e4),
  });
}

/** One wall of it is the wall of the road. */
function drawLean(b: MeshBuilder, lie: Lie): void {
  const S = L.lean;
  const {f, wide} = wallBetween(
    b,
    S.left,
    S.right,
    footOf(lie, [S.left, S.right]),
  );
  const wall = new Paint(S.wall, LAYER.render);
  const rust = new Paint(S.rust, LAYER.corrugated);
  const at = (u: number, d: number, y: number): THREE.Vector3 => f.at(u, d, y);
  const face = (
    p: THREE.Vector3,
    q: THREE.Vector3,
    r: THREE.Vector3,
    s: THREE.Vector3,
    out: THREE.Vector3,
  ): void => b.quad(p, q, r, s, out, wall);
  const {deep, front, back} = S;
  face(
    at(0, 0, -1.5),
    at(wide, 0, -1.5),
    at(wide, 0, front),
    at(0, 0, front),
    f.front,
  );
  face(
    at(0, deep, -1.5),
    at(wide, deep, -1.5),
    at(wide, deep, back),
    at(0, deep, back),
    f.back,
  );
  face(
    at(0, 0, -1.5),
    at(0, deep, -1.5),
    at(0, deep, back),
    at(0, 0, front),
    f.left,
  );
  face(
    at(wide, 0, -1.5),
    at(wide, deep, -1.5),
    at(wide, deep, back),
    at(wide, 0, front),
    f.right,
  );
  const o = 0.2;
  const up = f.front
    .clone()
    .multiplyScalar((back - front) / deep)
    .setY(1);
  b.quad(
    at(-o, -o, front + 0.03),
    at(wide + o, -o, front + 0.03),
    at(wide + o, deep + o, back + 0.08),
    at(-o, deep + o, back + 0.08),
    up,
    rust,
  );
  slab(
    b,
    f.face("front", -o),
    -o,
    front - 0.08,
    wide + o,
    front + 0.04,
    0.02,
    rust,
  );
  // Doors out of it into the yard.
  const yard = f.face("back", deep);
  for (const u of [3, 7.5, 12]) {
    slab(
      b,
      yard,
      u - 0.8,
      0,
      u + 0.8,
      2.2,
      0.05,
      new Paint(0x4b5a4e, LAYER.planks),
    );
  }
  // The gable of the house next to it has dark stones up both its corners.
  const H = L.house;
  const next = wallBetween(b, H.left, H.right, footOf(lie, [H.left, H.right]));
  const gable = next.f.face("front", 0);
  const blue = plain(H.blue);
  quoins(b, gable, 0, 0, H.tall, 1, blue);
  quoins(b, gable, next.wide, 0, H.tall, -1, blue);
}

function drawRound(b: MeshBuilder, lie: Lie): void {
  const R = L.round;
  const {f, wide} = wallBetween(b, R.from, R.to, footOf(lie, [R.from, R.to]));
  const [tin, rust] = [R.tin, R.rust].map(c => new Paint(c, LAYER.corrugated));
  arched(b, {
    spot: (a, y, d) => f.at(a, d, y),
    over: f.right,
    back: f.back,
    wide,
    long: R.deep,
    wall: R.wall,
    rise: R.rise,
    skin: k => (k % 4 === 1 ? tin : rust),
    side: rust,
    end: rust,
  });
}

/** Posts, beams and rafters. */
function drawFrame(b: MeshBuilder, lie: Lie): void {
  const F = L.frame;
  const [cx, cz] = F.corner;
  const y = lie(cx, cz);
  const steel = plain(F.steel);
  const at = (s: number, t: number, up: number): THREE.Vector3 =>
    new THREE.Vector3(
      cx + (F.along[0] - cx) * s + (F.across[0] - cx) * t,
      y + up,
      cz + (F.along[1] - cz) * s + (F.across[1] - cz) * t,
    );
  for (let k = 0; k <= F.bays; k++) {
    const s = k / F.bays;
    for (const t of [0, 1]) {
      pipe(b, at(s, t, -1.5), at(s, t, F.tall), 0.12, steel);
      pipe(b, at(s, t, F.tall), at(s, 0.5, F.ridge), 0.1, steel);
      const {x, z} = at(s, t, 0);
      stems.add(x, z, 0.15, y + F.tall);
    }
  }
  for (const [t, up] of [
    [0, F.tall],
    [0.25, (F.tall + F.ridge) / 2],
    [0.5, F.ridge],
    [0.75, (F.tall + F.ridge) / 2],
    [1, F.tall],
  ]) {
    pipe(b, at(0, t, up), at(1, t, up), 0.07, steel);
  }
}

function drawYard(b: MeshBuilder, lie: Lie): void {
  const yellow = new Paint(L.lean.wall, LAYER.render);
  wallAlong(b, L.yard, lie, 1.25, 0.25, yellow, null, 1);
  railing(b, L.yard, (x, z) => lie(x, z) + 1.25, "iron", 0.6);
  // White posts to each side of the way through to the back.
  for (const [x, z] of [L.yard[1], [539.4, -793.6] as Spot]) {
    b.box(x, lie(x, z) - 0.3, z, 1, 0, 0.3, 0.3, 2.4, plain(0xe9e7de));
    stems.add(x, z, 0.2, lie(x, z) + 2.1);
  }
  // Pillars where the wall of the house and the lean-to stop for the yard.
  const pillar = new Paint(0xe2c67f, LAYER.stone);
  const cap = plain(0x3f4a58);
  for (const [x, z] of [
    [545.9, -765.6],
    [543.7, -769.3],
  ]) {
    const y = lie(x, z);
    b.box(x, y - 0.3, z, 0.69, -0.72, 0.7, 0.7, 2.1, pillar);
    b.box(x, y + 1.8, z, 0.69, -0.72, 0.82, 0.82, 0.16, cap);
  }
}

// ---- along the road --------------------------------------------------------

/** So far along a road and so far off to the left of somebody coming from
 *  Barrack Hill; and which way it is going there. */
function beside(
  way: ReadonlyArray<Spot>,
  s: number,
  off: number,
): {x: number; z: number; dx: number; dz: number} | null {
  let left = s;
  for (let k = 0; k + 1 < way.length; k++) {
    const [ax, az] = way[k];
    const [bx, bz] = way[k + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (left <= len) {
      const [dx, dz] = [(bx - ax) / len, (bz - az) / len];
      return {
        x: ax + dx * left + dz * off,
        z: az + dz * left - dx * off,
        dx,
        dz,
      };
    }
    left -= len;
  }
  return null;
}

function drawLamps(b: MeshBuilder, lie: Lie): void {
  const {at, off, tall, arm} = L.lamps;
  const steel = plain(0x8f979a);
  for (const s of at) {
    const p = beside(L.way, s, off);
    if (!p) {
      continue;
    }
    const y = lie(p.x, p.z);
    drum(b, p.x, y - 0.3, p.z, 0.1, 0.1, 1.5, 8, steel);
    drum(b, p.x, y + 1.2, p.z, 0.075, 0.05, tall - 1.2, 8, steel, null);
    stems.add(p.x, p.z, 0.12, y + tall);
    // Out over the road.
    const top = new THREE.Vector3(p.x, y + tall - 0.05, p.z);
    const end = top.clone();
    end.x -= p.dz * arm;
    end.z += p.dx * arm;
    pipe(b, top, end, 0.03, steel);
    b.box(end.x, end.y - 0.05, end.z, p.dz, -p.dx, 0.6, 0.24, 0.1, steel);
  }
}

/** Broken lines along the edges, which stop wherever another road or a way in
 *  comes out: there the edge is further off than it should be. */
function drawLines(b: MeshBuilder, streets: Streets): void {
  const piece = 1;
  for (const [way, look, half] of [
    [L.way, L.yellow, 3.2],
    [L.lane, L.white, 2.8],
  ] as const) {
    const paint = plain(look.color);
    for (const off of look.out ? [-look.out, look.out] : [0]) {
      for (let s = 4; ; s += look.dash + look.gap) {
        const a = beside(way, s, off - look.wide / 2);
        const c = beside(way, s, off + look.wide / 2);
        const d = beside(way, s + look.dash, off - look.wide / 2);
        const e = beside(way, s + look.dash, off + look.wide / 2);
        if (!a || !c || !d || !e) {
          break;
        }
        const clear = [a, d].every(p => {
          const at = streets.at(p.x, p.z);
          const deep = half - Math.abs(off);
          return at && at.d < -0.1 && at.d > -deep - 0.35;
        });
        if (clear) {
          lay(
            b,
            [
              [a.x, a.z, c.x, c.z],
              [d.x, d.z, e.x, e.z],
            ],
            streets.top,
            paint,
            {piece, proud: 0.02},
          );
        }
      }
    }
  }
}
