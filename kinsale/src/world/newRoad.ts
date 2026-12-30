import * as THREE from "three";
import {NEW_ROAD} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {lay} from "./easternKerb";
import {Face, Frame, glaze} from "./frame";
import {middleAt, spot} from "./newRoadPlan";
import {block, sash, slab, wallBetween} from "./openings";
import {along, spiky, wallAlong} from "./planting";
import {placard} from "./signs";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";
import {bench} from "./outside";

// New Road from SuperValu to the fire station: the shop, the car park behind
// its stone wall, and the station with its two red doors. From Street View,
// October 2025. Where it all is, and the ground under it, is newRoadPlan.ts.

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
type Lie = (x: number, z: number) => number;
type Show = (
  at: THREE.Vector3,
  out: {x: number; z: number},
  w: number,
  h: number,
  draw: Draw,
  clear?: boolean,
) => void;

const N = NEW_ROAD;
const K = N.colors;
const plain = (color: number): Paint => new Paint(color, LAYER.plain);

const words = (
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tall: number,
  color: string,
  most: number,
  look = "800",
  side: CanvasTextAlign = "center",
): void => {
  c.fillStyle = color;
  c.font = `${look} ${tall}px Arial, sans-serif`;
  c.textAlign = side;
  c.textBaseline = "middle";
  c.fillText(text, x, y, most);
};

const fill = (
  c: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void => {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
};

/** The red board with the shop's name; whose it is goes to the right. */
const superValu: Draw = (c, w, h) => {
  fill(c, "#b9202e", 0, 0, w, h);
  words(c, "SuperValu", w * 0.38, h * 0.54, h * 0.74, "#f4f2ef", w * 0.4);
  const y = h * 0.56;
  words(c, "Smith's", w * 0.82, y, h * 0.4, "#f4f2ef", w * 0.09, "italic 600");
  words(c, "of Kinsale", w * 0.92, y, h * 0.24, "#f4f2ef", w * 0.08, "600");
};

const medical: Draw = (c, w, h) => {
  words(
    c,
    "KINSALE",
    w,
    h * 0.27,
    h * 0.42,
    "#7d858c",
    w * 0.7,
    "500",
    "right",
  );
  words(c, "MEDICAL", w, h * 0.72, h * 0.52, "#6b737a", w, "800", "right");
};

/** A green shield with a white cross on it. */
const shield = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void => {
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r, y - r * 0.4);
  c.lineTo(x + r, y + r * 0.35);
  c.quadraticCurveTo(x, y + r * 1.3, x - r, y + r * 0.35);
  c.lineTo(x - r, y - r * 0.4);
  c.fillStyle = "#4fae2f";
  c.fill();
  fill(c, "#16382c", x - r, y - r * 0.05, r * 2, r * 0.45);
  fill(c, "#ffffff", x - r * 0.1, y - r * 0.78, r * 0.2, r * 0.6);
  fill(c, "#ffffff", x - r * 0.3, y - r * 0.58, r * 0.6, r * 0.2);
  words(c, "McCABES", x, y + r * 0.2, r * 0.36, "#ffffff", r * 1.7);
};

const pharmacy: Draw = (c, w, h) => {
  fill(c, "#1d2a2b", 0, 0, w, h);
  words(c, "McCABES", w * 0.34, h * 0.52, h * 0.42, "#f2f4f2", w * 0.24);
  words(c, "PHARMACY", w * 0.62, h * 0.52, h * 0.44, "#76d13c", w * 0.32);
};

/** The brown film over a window, with what they do written on it. */
const film =
  (title: string, lines: ReadonlyArray<string>): Draw =>
  (c, w, h) => {
    fill(c, "#77706c", 0, 0, w, h);
    shield(c, w / 2, h * 0.2, h * 0.13);
    words(c, title, w / 2, h * 0.43, h * 0.075, "#f3f1ee", w * 0.9, "600");
    lines.forEach((line, k) => {
      const y = h * (0.56 + k * 0.095);
      words(c, line, w / 2, y, h * 0.055, "#e6e2de", w * 0.85, "400");
    });
  };

const board =
  (ground: string, ink: string, lines: ReadonlyArray<string>): Draw =>
  (c, w, h) => {
    fill(c, ground, 0, 0, w, h);
    const tall = h / (lines.length + 0.4);
    lines.forEach((line, k) => {
      const y = tall * (k + 0.72);
      words(c, line, w / 2, y, tall * 0.78, ink, w * 0.92, "700");
    });
  };

/** The tall sign at the way in: a sail on the sea, and who is there. */
const totem: Draw = (c, w, h) => {
  fill(c, "#3f8fc9", 0, 0, w, h * 0.2);
  c.fillStyle = "#e9eef2";
  c.beginPath();
  c.moveTo(w * 0.62, h * 0.04);
  c.quadraticCurveTo(w * 0.8, h * 0.12, w * 0.74, h * 0.17);
  c.lineTo(w * 0.3, h * 0.17);
  c.fill();
  fill(c, "#2f8a58", 0, h * 0.19, w, h * 0.09);
  fill(c, "#b9202e", 0, h * 0.28, w, h * 0.16);
  words(c, "SuperValu", w / 2, h * 0.36, w * 0.19, "#fff", w * 0.86);
  fill(c, "#3a424d", 0, h * 0.44, w, h * 0.28);
  [
    "KINSALE MEDICAL",
    "PRIMARY CARE CENTRE",
    "CREDIT UNION",
    "McCABES PHARMACY",
    "KINSALE QUARTER",
  ].forEach((line, k) => {
    const y = h * (0.47 + k * 0.054);
    words(c, line, w / 2, y, w * 0.085, "#e8eaec", w * 0.84, "600");
    fill(c, "#7b838c", w * 0.04, y + h * 0.025, w * 0.92, h * 0.002);
  });
  fill(c, "#b8322f", 0, h * 0.72, w, h * 0.28);
};

const station: Draw = (c, w, h) => {
  fill(c, "#d8261f", 0, 0, w, h);
  const top = "Stáisiún Dóiteáin Cheann tSáile";
  words(c, top, w * 0.54, h * 0.2, h * 0.17, "#fff", w * 0.8, "600");
  words(
    c,
    "Kinsale Fire Station",
    w * 0.6,
    h * 0.45,
    h * 0.18,
    "#fff",
    w * 0.7,
  );
  words(c, "Cork County Council", w * 0.74, h * 0.76, h * 0.1, "#fff", w * 0.4);
  c.beginPath();
  c.arc(w * 0.2, h * 0.66, h * 0.21, 0, Math.PI * 2);
  c.fillStyle = "#d9b23c";
  c.fill();
  c.beginPath();
  c.arc(w * 0.2, h * 0.66, h * 0.15, 0, Math.PI * 2);
  c.fillStyle = "#2b4a7c";
  c.fill();
};

const noLeft: Draw = (c, w, h) => {
  fill(c, "#f2f2ee", 0, 0, w, h);
  const [x, y, r] = [w / 2, h * 0.32, w * 0.36];
  c.lineWidth = w * 0.08;
  c.strokeStyle = "#17181a";
  c.beginPath();
  c.moveTo(x + r * 0.35, y + r * 0.6);
  c.lineTo(x + r * 0.35, y - r * 0.15);
  c.lineTo(x - r * 0.55, y - r * 0.15);
  c.stroke();
  c.strokeStyle = "#cf2027";
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.moveTo(x - r * 0.7, y - r * 0.7);
  c.lineTo(x + r * 0.7, y + r * 0.7);
  c.stroke();
  ["NO", "LEFT", "TURN"].forEach((line, k) =>
    words(c, line, x, h * (0.66 + k * 0.12), h * 0.11, "#17181a", w * 0.9),
  );
};

/** White letters painted on the ground, seen from the road. */
const keepOut: Draw = (c, w, h) => {
  ["NO ENTRY", "FIRE PERSONNEL", "ONLY"].forEach((line, k) =>
    words(c, line, w / 2, h * (0.18 + k * 0.32), h * 0.28, "#e4e4de", w * 0.98),
  );
};

export function buildNewRoad(streets: Streets): THREE.Group {
  const b = new MeshBuilder({cell: 90});
  b.bare(0.6);
  const group = new THREE.Group();
  const show: Show = (at, out, w, h, draw, clear = false) => {
    const tall = h > w ? 512 : 160;
    const size = [Math.round((tall * w) / h), tall] as const;
    const look = clear
      ? {roughness: 0.6, transparent: true, depthWrite: false}
      : {roughness: 0.5};
    group.add(placard(at, out, w, h, size, draw, look));
  };
  const lie: Lie = (x, z) => streets.top(x, z);
  drawShop(b, lie, show);
  drawWalls(b, lie);
  drawLamps(b, lie);
  drawStation(b, lie, show);
  drawSigns(b, lie, show);
  const paint = new MeshBuilder({castShadow: false, cell: 90});
  paint.bare(0.8);
  drawPaint(paint, lie, group);
  group.add(b.tiles(townMaterial()), paint.tiles(townMaterial()));
  return group;
}

/** Up the road, and off it to the right. */
const UPHILL = new THREE.Vector3(N.along[0], 0, N.along[1]);
const RIGHT = new THREE.Vector3(-N.along[1], 0, N.along[0]);

// ---- SuperValu -------------------------------------------------------------

function drawShop(b: MeshBuilder, lie: Lie, show: Show): void {
  const S = N.shop;
  const [cu, cv] = [S.left[0], middleAt(S.left[0])];
  const foot = lie(...spot(cu, cv)) + S.floor;
  const {f, wide} = wallBetween(
    b,
    spot(S.left[0], S.left[1]),
    spot(S.right[0], S.right[1]),
    foot,
  );
  const white = new Paint(K.white, LAYER.render);
  const grey = new Paint(K.grey, LAYER.render);
  const panel = new Paint(K.panel, LAYER.render);
  const red = new Paint(K.red, LAYER.render);
  const felt = new Paint(0x8f9190, LAYER.felt);
  const dark = plain(K.dark);
  const {ends: E, tall: T, back, side} = S;
  const low = -S.deep;
  block(b, f, [0, E.white], [0, S.white], [low, T.white], white, felt);
  block(
    b,
    f,
    [side[0], E.white],
    [S.white, side[1]],
    [low, T.side],
    panel,
    felt,
  );
  block(b, f, [E.white, E.grey], [0.25, back[0]], [low, T.grey], grey, felt);
  block(b, f, [E.grey, E.panels], [0.1, back[1]], [low, T.panels], panel, felt);
  block(b, f, [E.panels, wide], [3, back[1]], [low, T.red - 0.25], panel, felt);
  block(b, f, [E.panels, wide], [-S.proud, 3], [low, T.red], red, felt);
  const bold = f.face("front", -S.proud);
  // A thin dark capping along the tops that are seen from the road.
  const front = f.face("front", 0);
  for (const [u0, u1, top] of [
    [0, E.white, T.white],
    [E.white, E.grey, T.grey],
    [E.grey, E.panels, T.panels],
  ]) {
    slab(b, front, u0, top - 0.02, u1, top + 0.14, 0.08, dark, -0.3);
  }
  slab(b, bold, E.panels, T.red - 0.02, wide, T.red + 0.14, 0.08, dark, -0.3);
  const lot = f.face("left", 0);
  slab(
    b,
    lot,
    -0.05,
    T.white - 0.02,
    S.white,
    T.white + 0.14,
    0.08,
    dark,
    -0.3,
  );
  const next = f.face("left", side[0]);
  slab(b, next, S.white, T.side, side[1], T.side + 0.14, 0.08, dark, -0.3);

  const look = {frame: dark, rim: 0.05, stone: dark};
  const pane = (
    face: Face,
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    across: number,
    up = 2,
  ): void =>
    sash(b, face, {
      at: (u0 + u1) / 2,
      sill: y0,
      wide: u1 - u0,
      tall: y1 - y0,
      panes: [across, up],
      ...look,
    });

  // The corner by the road.
  const mid = E.white / 2;
  show(front.at(mid, 8.15, 0.12), front.out, E.white - 0.3, 1.45, superValu);
  slab(b, front, 0.05, 0, 10.8, 6.35, 0.06, dark);
  const up = f.face("front", -0.06);
  for (const [u0, u1, n] of [
    [0.3, 2.9, 3],
    [3.9, 6.2, 3],
    [7.3, 10.6, 4],
  ]) {
    pane(up, u0, u1, 4.05, 6.2, n);
  }
  show(front.at(5.45, 3.3, 0.16), front.out, 10.7, 1.15, pharmacy);
  for (const [u0, u1, title, ...lines] of [
    [
      0.3,
      5.6,
      "You're Amazing.",
      "Prescriptions",
      "Health screening",
      "Vaccinations",
      "Advice",
    ],
    [6.4, 8.4, "Welcome to your local", "pharmacy"],
    [8.6, 10.6, "Download our app", "Order prescriptions", "Book appointments"],
  ] as ReadonlyArray<[number, number, string, ...Array<string>]>) {
    const at = front.at((u0 + u1) / 2, 1.45, 0.1);
    show(at, front.out, u1 - u0, 2.35, film(title, lines));
  }
  show(front.at(12.8, 5.9, 0.03), front.out, 3, 1, medical, true);

  // Along the road from there: strips of window up high, and a side door.
  const wall = f.face("front", 0.25);
  pane(wall, 15.2, 17, 3.7, 6, 1);
  pane(wall, 19.5, 23, 4.3, 5.5, 4, 1);
  pane(wall, 26, 35.5, 4.3, 5.5, 8, 1);
  slab(b, wall, 24.6, -1.5, 26, 2.6, 0.04, dark);
  pane(wall, 15.2, 17.4, 0.1, 2.5, 2, 1);
  const panels = f.face("front", 0.1);
  pane(panels, 41.6, 45.4, 3.3, 5.4, 3);
  for (const u of [50, 54.2, 58.4, 62.6]) {
    pane(bold, u - 0.8, u + 0.8, 0.5, 4, 2, 4);
  }
  // The foot of it is 3 m further down there. Two doorways, set in the red.
  for (const u of [67.2, 69.6]) {
    const [x, z] = [front.at(u, 0, -0.3).x, front.at(u, 0, -0.3).z];
    const ground = lie(x + front.out.x * 1.2, z + front.out.z * 1.2) - foot;
    slab(b, bold, u - 0.75, ground - 0.3, u + 0.75, ground + 2.3, 0.03, dark);
  }

  // The front that looks over the car park. Along it goes away from the road.
  show(
    lot.at(S.white / 2, 8.15, 0.12),
    lot.out,
    S.white - 0.5,
    1.45,
    superValu,
  );
  slab(b, lot, 0.05, 0, 5.4, 6.35, 0.06, dark);
  const over = f.face("left", -0.06);
  pane(over, 0.3, 5.2, 4.1, 6.2, 2);
  pane(over, 0.35, 5.15, 0.35, 2.75, 3, 1);
  show(lot.at(2.7, 3.4, 0.14), lot.out, 1.9, 1.2, (c, w, h) => {
    fill(c, "#1d2a2b", 0, 0, w, h);
    shield(c, w / 2, h * 0.48, h * 0.42);
  });
  pane(lot, 7.2, 11.8, 4.15, 6.1, 4);
  show(lot.at(14.2, 5.5, 0.03), lot.out, 3.4, 1.15, medical, true);
  pane(lot, 6.6, 11, 0.05, 2.6, 4, 1);
  slab(b, lot, 12.6, 0, S.white, 2.8, 0.03, dark);
  const C = S.canopy;
  const out = side[0] + 0.4;
  const deep = C.to - C.from;
  f.box(
    -C.out / 2,
    C.from + deep / 2,
    C.low,
    C.out,
    deep,
    C.high - C.low,
    panel,
  );
  f.box(out + 2, S.white - 2.6, 0, 1.7, 2.9, 2.4, plain(0x1f5a3b));
  show(
    f.at(out + 1.12, S.white - 2.6, 1.4),
    lot.out,
    2.4,
    1.9,
    board("#1f5a3b", "#eef4ee", ["SuperValu", "Return", "your cans", "here"]),
  );
  pane(next, 18.2, 21.6, 4.1, 5.9, 3);
  pane(next, 23.2, 24.1, 4.1, 5.9, 1);
  pane(next, 25.4, 28.4, 4.1, 5.9, 3);
  slab(b, next, 24.4, 0, 28, 2.7, 0.05, new Paint(K.dark, LAYER.corrugated));
  slab(b, next, 20.6, 0, 22.6, 2.3, 0.05, plain(0x3b4046));

  // The end towards the town, and the back. The lane from Barrack Hill comes
  // in here, a floor and more under the shop: block walls down there with the
  // doors that the lorries come to, and the panels over them.
  const {end, rows, doors, seams} = S.rear;
  const block0 = new Paint(K.stone, LAYER.stone);
  const shutter = new Paint(K.steel, LAYER.corrugated);
  for (const [face, from, to] of [
    [f.face("right", wide), 0.05, back[1]],
    [f.face("back", back[1]), E.panels, wide],
  ] as const) {
    slab(b, face, from, low, to, end, 0.06, block0);
    slab(b, face, from, end, to, end + 0.22, 0.14, dark);
    for (let c = from + seams; c < to - 1; c += seams) {
      slab(b, face, c - 0.04, end + 0.22, c + 0.04, T.red - 0.4, 0.03, dark);
    }
    for (let c = from + seams / 2; c < to - 2; c += seams) {
      pane(face, c - 1.3, c + 1.3, rows[0], rows[1], 3, 1);
    }
  }
  const quay = f.face("right", wide + 0.06);
  for (const [c, across, tall] of doors) {
    const at = quay.at(c, 0, 1.6);
    const y = lie(at.x, at.z) - foot;
    const half = across / 2;
    slab(
      b,
      quay,
      c - half - 0.2,
      y - 0.6,
      c + half + 0.2,
      y + tall + 0.2,
      0.05,
      dark,
    );
    slab(b, quay, c - half, y - 0.6, c + half, y + tall, 0.09, shutter);
  }

  // Rows of panels for the sun, on the roof.
  const sun = plain(0x232c3d);
  for (const [u0, u1, d0, d1] of [
    [18, 38, 4, 7],
    [18, 38, 9, 12],
    [20, 34, 18, 21],
    [50, 66, 6, 9],
    [50, 66, 14, 17],
    [50, 64, 24, 27],
  ]) {
    const y = u0 < E.grey ? T.grey : T.red - 0.25;
    for (let u = u0; u < u1; u += 2.1) {
      f.box(u + 1, (d0 + d1) / 2, y + 0.12, 1.95, d1 - d0, 0.06, sun);
    }
  }

  // Shrubs in a long low trough at the foot of the wall.
  const kerb = new Paint(K.kerb, LAYER.concrete);
  const trough = [S.trough.from, S.trough.to].map(t => {
    const p = f.at(wide * t, -S.trough.out, 0);
    return [p.x, p.z] as const;
  });
  wallAlong(b, trough, lie, S.trough.tall, 0.6, kerb, null, 1);
  // Steel posts along the edge of the car park.
  for (const d of [1, 2.8, 4.6, 6.4, 13, 15, 17, 19, 21]) {
    const p = f.at(side[0] - 1.6, d, 0);
    const y = lie(p.x, p.z);
    drum(b, p.x, y - 0.1, p.z, 0.06, 0.06, 1.1, 8, plain(K.steel));
    stems.add(p.x, p.z, 0.07);
  }
}

// ---- walls and lamps -------------------------------------------------------

function drawWalls(b: MeshBuilder, lie: Lie): void {
  const W = N.wall;
  const face = new Paint(K.stone, LAYER.stacked);
  const random = rng(6052);
  const tones = [0.82, 0.95, 1.08, 1.2].map(
    tone => new Paint(new THREE.Color(K.cap).multiplyScalar(tone), LAYER.rock),
  );
  for (const run of W.runs) {
    const line = run.map(([u, v]) => spot(u, v));
    wallAlong(b, line, lie, W.tall, W.thick, face, null, 1.2);
    along(line, 3, lie, (p, q) => {
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const [dx, dz] = [(q.x - p.x) / len, (q.z - p.z) / len];
      const count = Math.max(1, Math.round(len / W.capEvery));
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const high = W.cap * (0.7 + random() * 0.6);
        b.box(
          p.x + (q.x - p.x) * t,
          p.y + (q.y - p.y) * t + W.tall - 0.02,
          p.z + (q.z - p.z) * t,
          dx,
          dz,
          (len / count) * (0.75 + random() * 0.2),
          W.thick * (0.8 + random() * 0.2),
          high,
          tones[Math.floor(random() * tones.length)],
        );
      }
    });
  }
  const {line, tall} = N.bank;
  const moss = new Paint(0x5f6a45, LAYER.stacked);
  const edge = line.map(([u, v]) => spot(u, v));
  wallAlong(b, edge, lie, tall, 0.5, moss, null, 1);
}

function drawLamps(b: MeshBuilder, lie: Lie): void {
  const steel = plain(K.steel);
  const {tall, arm} = N.lamp;
  for (const [u, v, heads] of N.lamps) {
    const [x, z] = spot(u, v);
    const y = lie(x, z);
    drum(b, x, y - 0.3, z, 0.11, 0.11, 1.5, 8, steel);
    drum(b, x, y + 1.2, z, 0.08, 0.05, tall - 1.2, 8, steel, null);
    stems.add(x, z, 0.12, y + tall);
    // Over the road from the path; and over the bays from the back of them.
    for (const s of heads === 2 ? [-1, 1] : [-1]) {
      const top = new THREE.Vector3(x, y + tall - 0.05, z);
      const end = top.clone().addScaledVector(RIGHT, s * arm);
      end.y += 0.3;
      pipe(b, top, end, 0.035, steel);
      const [ox, oz] = [RIGHT.x * s, RIGHT.z * s];
      b.box(end.x, end.y - 0.08, end.z, ox, oz, 0.65, 0.24, 0.13, steel);
    }
  }
}

// ---- the fire station ------------------------------------------------------

function drawStation(b: MeshBuilder, lie: Lie, show: Show): void {
  const F = N.fire;
  const {hall, round} = F;
  const [hx, hz] = spot(hall.u[0] - 1, (hall.v[0] + hall.v[1]) / 2);
  // `u` is how far off the road it is, and `d` how far up it.
  const f = new Frame(b, spot(0, 0), N.along, lie(hx, hz) + 0.04);
  const stone = new Paint(K.hallStone, LAYER.stacked);
  const slate = new Paint(K.slate, LAYER.slate);
  const dark = plain(K.dark);
  const red = plain(K.fireRed);
  f.pitched({
    u0: hall.v[0],
    u1: hall.v[1],
    d0: hall.u[0],
    d1: hall.u[1],
    eave: hall.eave,
    ridge: hall.ridge,
    along: "u",
    wall: stone,
    roof: () => slate,
    over: 0.35,
    trim: dark,
    deep: 2,
  });
  const front = f.face("front", hall.u[0]);
  for (const [k, [at, wide]] of F.doors.entries()) {
    const [u0, u1] = [at, at + wide];
    // Set back in the stone: a dark edge down each side and over the top.
    slab(b, front, u0 - 0.12, -0.3, u1 + 0.12, F.door + 0.15, 0.02, dark);
    slab(b, front, u0, 0, u1, F.door, 0.05, red);
    for (let y = 0.65; y < F.door - 0.2; y += 0.65) {
      slab(b, front, u0, y, u1, y + 0.03, 0.056, plain(0xb8241a));
    }
    // A row of small windows; and up one side of the one on the right.
    for (let n = 0; n < 4; n++) {
      const u = u0 + 0.35 + (n * (wide - 0.35)) / 4;
      slab(b, front, u, 1.45, u + 0.5, 1.83, 0.07, dark);
    }
    for (const y of k === 1 ? [2.1, 2.75, 3.35] : []) {
      slab(b, front, u1 - 0.7, y, u1 - 0.12, y + 0.36, 0.07, dark);
    }
  }
  const pier = (F.doors[0][0] + F.doors[0][1] + F.doors[1][0]) / 2;
  slab(b, front, pier - 0.28, 1.6, pier + 0.28, 2.3, 0.06, plain(0xb9bcbd));
  // The red gate at the side of it.
  const [g0, g1] = [hall.v[1] + 0.2, hall.v[1] + 2.2];
  for (let u = g0; u <= g1; u += 0.2) {
    pipe(b, f.at(u, hall.u[0], -0.2), f.at(u, hall.u[0], 2.1), 0.02, red);
  }
  for (const y of [0.2, 2.1]) {
    pipe(b, f.at(g0, hall.u[0], y), f.at(g1, hall.u[0], y), 0.03, red);
  }

  drawRound(b, f, round);

  const pale = new Paint(K.pale, LAYER.render);
  const back = F.kerbWall.map(([u, v]) => spot(u, v));
  wallAlong(b, back, lie, 0.75, 0.25, pale, plain(0xdfe5ea), 1);
  // Red benches behind it, under the trees.
  for (const u of [101, 107, 113, 120]) {
    const [x, z] = spot(u, 35);
    const p = new THREE.Vector3(x, lie(x, z), z);
    bench(b, p, Math.atan2(RIGHT.x, -RIGHT.z), red);
  }

  for (const [k, [u, v]] of F.poles.entries()) {
    const [x, z] = spot(u, v);
    const y = lie(x, z);
    drum(b, x, y - 0.2, z, 0.06, 0.035, 7.2, 8, plain(0xe6e8e8));
    stems.add(x, z, 0.08, y + 7);
    if (k > 1) {
      continue;
    }
    // Hanging down, as they do when there is no wind.
    const at = new THREE.Vector3(x, y + 5.95, z).addScaledVector(UPHILL, 0.3);
    const flag = k === 0 ? ireland : cork;
    show(at, RIGHT, 0.5, 1.6, flag);
    show(at, RIGHT.clone().negate(), 0.5, 1.6, flag);
  }
  const random = rng(6053);
  for (const [u, v, size] of F.palms) {
    const [x, z] = spot(u, v);
    spiky(b, x, lie(x, z), z, size, true, 0x5f7d3a, random);
  }
}

const ireland: Draw = (c, w, h) => {
  ["#1b8a4f", "#f3f3ef", "#e8842c"].forEach((color, k) =>
    fill(c, color, (w * k) / 3, 0, w / 3 + 1, h),
  );
};

const cork: Draw = (c, w, h) => {
  fill(c, "#c4202b", 0, 0, w / 2, h);
  fill(c, "#f3f3ef", w / 2, 0, w / 2, h);
};

/** The part with round ends: glass between posts of dark wood all the way
 *  round, under a wide roof of slate that comes to a ridge. */
function drawRound(
  b: MeshBuilder,
  f: Frame,
  round: (typeof NEW_ROAD)["fire"]["round"],
): void {
  const [v0, v1] = round.v;
  const [u0, u1] = round.u;
  const mid = (v0 + v1) / 2;
  const r = (v1 - v0) / 2;
  const [d0, d1] = [u0 + r, u1 - r];
  // Each corner of it: the end of the ridge it belongs to, and which way out.
  const all: Array<{d: number; u: number; e: number}> = [];
  const parts = 14;
  for (const [d, turn] of [
    [d0, Math.PI],
    [d1, 0],
  ]) {
    for (let k = 0; k <= parts; k++) {
      const a = turn - Math.PI / 2 + (k / parts) * Math.PI;
      all.push({d, u: Math.sin(a), e: Math.cos(a)});
    }
  }
  const at = (p: (typeof all)[number], out: number, y: number): THREE.Vector3 =>
    f.at(mid + p.u * out, p.d + p.e * out, y);
  const slate = new Paint(K.slate, LAYER.slate);
  const wood = plain(K.timber);
  const step = new Paint(0xd6d6d0, LAYER.concrete);
  const under = plain(0x6d5442);
  const {eave, ridge} = round;
  const over = 0.95;
  const fall = (ridge - eave) / r;
  all.forEach((p, k) => {
    const q = all[(k + 1) % all.length];
    const n = at(p, 1, 0)
      .add(at(q, 1, 0))
      .sub(at(p, 0, 0))
      .sub(at(q, 0, 0))
      .setY(0)
      .normalize();
    const long = at(p, r, 0).distanceTo(at(q, r, 0));
    // One long side is a room behind stone, and the other is by the hall.
    const pieces = Math.max(1, Math.round(long / 1.1));
    const low = eave - over * fall;
    b.quad(
      at(p, r + over, low),
      at(q, r + over, low),
      at(q, 0, ridge),
      at(p, 0, ridge),
      n.clone().multiplyScalar(fall).setY(1),
      slate,
    );
    b.quad(
      at(p, r + over, low),
      at(q, r + over, low),
      at(q, r, low + 0.1),
      at(p, r, low + 0.1),
      {x: 0, y: -1, z: 0},
      under,
    );
    pipe(b, at(p, r + over, low), at(q, r + over, low), 0.07, plain(K.dark));
    const ring = [at(p, r + 0.55, 0.12), at(q, r + 0.55, 0.12)];
    const down = ring.map(v => v.clone().setY(v.y - 1.5));
    b.quad(ring[0], ring[1], at(q, 0, 0.12), at(p, 0, 0.12), UP, step);
    b.quad(down[0], down[1], ring[1], ring[0], n, step);
    const [from, to] = [at(p, r, 0), at(q, r, 0)];
    const face: Face = {
      at: (across, y, proud) =>
        from
          .clone()
          .lerp(to, across / long)
          .addScaledVector(n, proud)
          .setY(f.foot + y),
      out: n,
    };
    for (let s = 0; s < pieces; s++) {
      const [a, c] = [(long * s) / pieces, (long * (s + 1)) / pieces];
      slab(b, face, a, 0.1, c, 0.55, 0.02, wood);
      glaze(b, "square", face, (a + c) / 2, 0.55, (c - a) / 2, eave - 0.95, 0);
      slab(b, face, a, eave - 0.42, c, eave, 0.02, wood);
      slab(b, face, a - 0.07, 0.1, a + 0.07, eave, 0.12, wood);
    }
  });
}

// ---- signs -----------------------------------------------------------------

function drawSigns(b: MeshBuilder, lie: Lie, show: Show): void {
  const down = UPHILL.clone().negate();
  // The tall one at the way in, lettered on both sides.
  const T = N.totem;
  const [tx, tz] = spot(...T.at);
  const ty = lie(tx, tz);
  const sheet = [0x3f8fc9, 0xb8322f].map(plain);
  const half = T.tall / 2;
  for (const [k, y] of [half, -0.3].entries()) {
    const tall = k === 0 ? half : half + 0.3;
    b.box(tx, ty + y, tz, RIGHT.x, RIGHT.z, T.wide, T.deep, tall, sheet[k]);
  }
  for (const out of [UPHILL, down]) {
    const at = new THREE.Vector3(tx, ty + half, tz);
    at.addScaledVector(out, T.deep / 2 + 0.01);
    show(at, out, T.wide, T.tall, totem);
  }
  stems.add(tx, tz, T.wide / 2, ty + T.tall);

  const onWall = (
    u: number,
    v: number,
    y: number,
    out: THREE.Vector3,
    w: number,
    h: number,
    draw: Draw,
  ): void => {
    const [x, z] = spot(u, v);
    const at = new THREE.Vector3(x, lie(x, z) + y, z);
    show(at.addScaledVector(out, N.wall.thick / 2 + 0.03), out, w, h, draw);
  };
  const entrance = board("#c4252c", "#ffffff", ["Entrance  ➜"]);
  const turned = down.clone().addScaledVector(RIGHT, -0.14).normalize();
  onWall(45.42, 8.4, 0.66, turned, 1.9, 0.5, entrance);
  const plaque = board("#4b5158", "#dfe3e6", [
    "Stáisiún Dóiteáin Cheann tSáile",
    "2005",
  ]);
  const slant = down.clone().addScaledVector(RIGHT, -0.22).normalize();
  onWall(107.1, 9.9, 0.55, slant, 1.7, 0.42, plaque);

  /** A board up on posts, with a back to it. */
  const onPosts = (
    u: number,
    v: number,
    y: number,
    out: THREE.Vector3,
    w: number,
    h: number,
    draw: Draw,
    color: number,
    posts: ReadonlyArray<number>,
  ): void => {
    const [x, z] = spot(u, v);
    const foot = lie(x, z);
    const [rx, rz] = [out.z, -out.x];
    const paint = plain(color);
    b.box(x, foot + y - h / 2, z, rx, rz, w, 0.05, h, paint);
    const at = new THREE.Vector3(x, foot + y, z).addScaledVector(out, 0.04);
    show(at, out, w, h, draw);
    for (const s of posts) {
      const [px, pz] = [x - out.x * 0.06 + rx * s, z - out.z * 0.06 + rz * s];
      b.box(px, foot - 0.3, pz, rx, rz, 0.09, 0.09, y + h / 2 + 0.3, paint);
    }
  };
  const look = down.clone().addScaledVector(RIGHT, -0.5).normalize();
  onPosts(109, 9.2, 1.75, look, 3.3, 1.1, station, K.fireRed, [-1.5, 1.5]);
  onPosts(-0.9, 6.5, 2.3, UPHILL, 0.75, 1.25, noLeft, K.steel, [0]);
  const park = board("#1f5fae", "#ffffff", ["P"]);
  for (const v of [22.5, 25.5]) {
    onPosts(-3.2, v + 3.5, 2.2, UPHILL, 0.5, 0.6, park, K.steel, [0]);
  }
}

// ---- what is painted on the ground -----------------------------------------

function drawPaint(b: MeshBuilder, lie: Lie, group: THREE.Group): void {
  const white = plain(K.paint);
  const yellow = plain(K.yellow);
  /** A line from one place to another, so thick. */
  const stroke = (
    [u0, v0]: readonly [number, number],
    [u1, v1]: readonly [number, number],
    thick: number,
    color: Paint,
  ): void => {
    const len = Math.hypot(u1 - u0, v1 - v0) || 1;
    const nu = (-(v1 - v0) / len) * (thick / 2);
    const nv = ((u1 - u0) / len) * (thick / 2);
    const strip = [
      [u0, v0],
      [u1, v1],
    ].map(
      ([u, v]) => [...spot(u - nu, v - nv), ...spot(u + nu, v + nv)] as const,
    );
    lay(b, strip, lie, color, {piece: 0.8, proud: 0.03});
  };
  for (const [u0, u1, v0, v1] of N.bays) {
    const count = Math.floor((u1 - u0) / N.bay);
    for (let k = 0; k <= count; k++) {
      const u = u0 + k * N.bay;
      stroke([u, v0], [u, v1], 0.1, white);
    }
    // And across the ends of them, for the row that has a lane at its back.
    if (v0 > 12 && v0 < 20) {
      stroke([u0, v0 - 0.05], [u0 + count * N.bay, v0 - 0.05], 0.1, white);
      stroke([u0, v0 - 1], [u0 + count * N.bay, v0 - 1], 0.1, white);
    }
  }
  // The way across on foot, in the middle and then along to the shop.
  for (let v = 12; v < 21.5; v += 0.95) {
    stroke([40.6, v], [43.4, v], 0.45, white);
  }
  for (let u = -2.5; u < 7; u += 0.95) {
    stroke([u, 15.1], [u, 16.7], 0.4, white);
  }
  for (const [u, v, way] of N.arrows) {
    stroke([u - way, v], [u + way * 0.4, v], 0.14, white);
    for (const s of [-1, 1]) {
      stroke([u + way * 1.2, v], [u + way * 0.3, v + s * 0.38], 0.16, white);
    }
  }
  // Blue places by the door for those who cannot walk far, hatched between.
  const blue = plain(K.blue);
  for (const u of [18.2, 21.8, 25.4]) {
    const box = [-2.6, 1.6].map(
      d => [...spot(d, u), ...spot(d, u + 2.5)] as const,
    );
    lay(b, box, lie, blue, {piece: 0.8, proud: 0.028});
    for (const e of [0, 2.5]) {
      stroke([-2.6, u + e], [1.6, u + e], 0.1, white);
    }
    for (let d = -2.4; d < 1.2; d += 0.8) {
      stroke([d, u + 2.6], [d + 0.7, u + 3.5], 0.08, yellow);
    }
  }
  // Two bays by the station's wall, and two by its round end.
  for (const v of [13, 15.6, 18.2]) {
    stroke([121.5, v], [125, v], 0.1, white);
  }
  // The yellow box on the road, each half of it crossed on its own.
  const [from, to] = N.fire.box;
  for (const side of [-1, 1]) {
    const [near, far] = [side * 0.25, side * 2.75];
    stroke([from, near], [to, near], 0.12, yellow);
    stroke([from, far], [to, far], 0.12, yellow);
    const wide = Math.abs(far - near);
    for (let u = from - wide; u <= to; u += 1.7) {
      for (const lean of [0, 1]) {
        // Cut off where it would run past an end of the box.
        const [s, t] = [Math.max(u, from), Math.min(u + wide, to)];
        if (t - s < 0.2) {
          continue;
        }
        const across = (x: number): number => {
          const share = (x - u) / wide;
          return near + (far - near) * (lean ? 1 - share : share);
        };
        stroke([s, across(s)], [t, across(t)], 0.09, yellow);
      }
    }
  }
  for (const u of [from, to]) {
    stroke([u, -2.75], [u, 2.75], 0.12, yellow);
  }

  // The words at the way in to the station, to be read from the road.
  const [x, z] = spot(102.5, 8.6);
  const mesh = placard(
    new THREE.Vector3(),
    {x: 0, z: 1},
    3.4,
    2.2,
    [512, 330],
    keepOut,
    {roughness: 0.8, transparent: true, depthWrite: false},
  );
  mesh.castShadow = false;
  const flat = new THREE.Matrix4();
  // Made upright in the middle of the world, and then laid down where it goes:
  // reading it, the top of the letters is away from the road.
  const right = UPHILL.clone().negate();
  flat.makeBasis(right, RIGHT, new THREE.Vector3().crossVectors(right, RIGHT));
  mesh.geometry.applyMatrix4(flat);
  mesh.geometry.translate(x, lie(x, z) + 0.06, z);
  group.add(mesh);
}
