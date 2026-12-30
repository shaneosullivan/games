import * as THREE from "three";
import {PUB} from "../config";
import {type Draw, Joinery, type Stuff} from "./joinery";

// The inside of Sam's, off photographs. In at the door, which is in the middle
// of the wall at +z: across the back is the bar, dark panels under a white edge,
// with its canopy, brass poles and white stools. To the left is the corner where
// they play music, with the window, a stone wall and the fire in it; to the
// right the snug, with a small table by the window, and past it the wall with
// the motorbike on. Everywhere there are little flags.

const MAHOGANY = 0x7a3320;
const DARK = 0x43221a;
const BLACK = 0x16120f;
const CREAM = 0xeee5cf;
const MUSTARD = 0xd2a23c;
const WINE = 0x5c141c;
const BRASS = 0xd8a648;
const STEEL = 0xb9bdc0;
const GREEN = 0x1f5a3a;
const FLAGS = [0x1f8a50, 0xe9e4d6, 0xe5762a];
const HALF = Math.PI / 2;

/** Somewhere that cannot be walked: x0, z0, x1, z1. */
export type Solid = readonly [number, number, number, number];

export interface Room {
  group: THREE.Group;
  solids: ReadonlyArray<Solid>;
}

const words =
  (
    lines: ReadonlyArray<string>,
    ground: string,
    ink: string,
    font = "Georgia, serif",
  ): Draw =>
  (g, w, h) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, h);
    g.fillStyle = ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const step = h / (lines.length + 0.4);
    lines.forEach((line, k) => {
      g.font = `bold ${step * 0.7}px ${font}`;
      g.fillText(line, w / 2, step * (k + 0.72), w * 0.9);
    });
  };

const badge =
  (word: string, ground: string, ink: string, edge: string): Draw =>
  (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (const [by, colour] of [
      [0.49, edge],
      [0.43, ground],
    ] as const) {
      g.fillStyle = colour;
      g.beginPath();
      g.ellipse(w / 2, h / 2, w * by, h * by, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `bold ${h * 0.3}px Georgia, serif`;
    g.fillText(word, w / 2, h * 0.52, w * 0.74);
  };

/** An old photograph of a car or a motorbike going round a corner. */
const racing =
  (seed: number): Draw =>
  (g, w, h) => {
    const r = (k: number): number => {
      const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    const old = r(1) < 0.6;
    const edge = Math.min(w, h) * 0.05;
    g.fillStyle = r(2) < 0.7 ? "#120e0c" : "#8d6a34";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#efe9db";
    g.fillRect(edge, edge, w - edge * 2, h - edge * 2);
    const m = edge * 2.4;
    g.save();
    g.beginPath();
    g.rect(m, m, w - m * 2, h - m * 2);
    g.clip();
    const sky = g.createLinearGradient(0, m, 0, h);
    sky.addColorStop(0, old ? "#b9b2a4" : "#8fb3cf");
    sky.addColorStop(1, old ? "#6d675d" : "#75854f");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = old ? "#4d4841" : "#5c5f63";
    g.beginPath();
    g.moveTo(0, h * 0.66);
    g.quadraticCurveTo(w / 2, h * (0.52 + r(3) * 0.12), w, h * 0.72);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.fill();
    const s = Math.min(w, h * 1.3) * 0.34;
    g.translate(w / 2, h * 0.66);
    g.rotate((r(4) - 0.5) * 0.16);
    const paint = old
      ? "#d8d2c6"
      : ["#c5232b", "#1d5bb0", "#1c7a45", "#e8b21d"][Math.floor(r(5) * 4)];
    g.fillStyle = paint;
    if (r(6) < 0.6) {
      g.beginPath();
      g.moveTo(-s, 0);
      g.quadraticCurveTo(-s, -s * 0.34, -s * 0.5, -s * 0.36);
      g.quadraticCurveTo(-s * 0.2, -s * 0.72, s * 0.3, -s * 0.62);
      g.quadraticCurveTo(s * 0.6, -s * 0.34, s, -s * 0.24);
      g.lineTo(s, 0);
      g.fill();
      g.fillStyle = "#1b1b1d";
      g.fillRect(-s * 0.32, -s * 0.54, s * 0.66, s * 0.17);
    } else {
      g.beginPath();
      g.ellipse(0, -s * 0.42, s * 0.52, s * 0.18, -0.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#1b1b1d";
      g.beginPath();
      g.arc(-s * 0.05, -s * 0.86, s * 0.17, 0, Math.PI * 2);
      g.fill();
      g.fillRect(-s * 0.36, -s * 0.76, s * 0.4, s * 0.3);
    }
    g.fillStyle = "#141414";
    for (const x of [-0.58, 0.6]) {
      g.beginPath();
      g.arc(s * x, 0, s * 0.21, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#f6f4ee";
    g.beginPath();
    g.arc(0, -s * 0.2, s * 0.13, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

/** Out of the window: the Glen in the sun, and the lettering on the glass from
 *  behind. */
const street =
  (says: string): Draw =>
  (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#cfe3f2");
    sky.addColorStop(1, "#f4f1e6");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.filter = `blur(${Math.round(h * 0.012)}px)`;
    const fronts = ["#e8d9a8", "#b9c9d6", "#f2efe6", "#d79a88", "#c9d5b2"];
    fronts.forEach((colour, k) => {
      const x = (k * w) / fronts.length;
      const top = h * (0.16 + 0.07 * ((k * 3) % 4));
      g.fillStyle = "#777c84";
      g.fillRect(x, top - h * 0.07, w / fronts.length, h * 0.08);
      g.fillStyle = colour;
      g.fillRect(x, top, w / fronts.length + 1, h);
      g.fillStyle = "#5b6773";
      for (const [i, j] of [
        [0.2, 0.12],
        [0.62, 0.12],
        [0.2, 0.4],
      ]) {
        g.fillRect(
          x + (i * w) / fronts.length,
          top + j * h,
          w * 0.045,
          h * 0.15,
        );
      }
    });
    g.fillStyle = "#b8b4aa";
    g.fillRect(0, h * 0.82, w, h * 0.2);
    g.filter = "none";
    g.fillStyle = "rgba(176,184,188,0.7)";
    g.fillRect(0, h * 0.62, w, h * 0.17);
    g.save();
    g.translate(w, 0);
    g.scale(-1, 1);
    g.fillStyle = "#a8242a";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `bold ${h * 0.105}px Georgia, serif`;
    g.fillText(says, w / 2, h * 0.705, w * 0.9);
    g.restore();
  };

/** A panel let into dark wood: a frame round it, and the middle raised. */
function panel(
  j: Joinery,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  tint: number,
): void {
  const e = 0.035;
  for (const s of [-1, 1]) {
    j.box("wood", [x + s * (w / 2 - e / 2), y, z], [e, h, 0.03], tint);
    j.box("wood", [x, y + s * (h / 2 - e / 2), z], [w, e, 0.03], tint);
  }
  j.box("wood", [x, y, z], [w - 0.12, h - 0.12, 0.024], tint);
}

/** Little flags on a string that hangs between two places. */
function flags(
  j: Joinery,
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  sag = 0.12,
): void {
  const long = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const n = Math.max(3, Math.round(long / 0.25));
  const on = (t: number): [number, number, number] => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
    from[2] + (to[2] - from[2]) * t,
  ];
  for (let k = 0; k < n; k++) {
    const [a, c] = [on((k + 0.12) / n), on((k + 0.88) / n)];
    const m = on((k + 0.5) / n);
    j.rod("paint", on(k / n), on((k + 1) / n), 0.003, CREAM, 0.003, 4);
    j.tri("paint", a, c, [m[0], m[1] - 0.2, m[2]], FLAGS[k % 3]);
  }
}

/** Four legs from the seat down, and rungs between them. */
function legs(
  j: Joinery,
  stuff: Stuff,
  tint: number,
  seat: number,
  top: number,
  foot: number,
  rungs: ReadonlyArray<number>,
  r = 0.016,
): void {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const on = ([x, z]: Array<number>, y: number): [number, number, number] => {
    const s = foot + ((top - foot) * y) / seat;
    return [x * s, y, z * s];
  };
  corners.forEach((c, k) => {
    j.rod(stuff, on(c, 0), on(c, seat), r, tint);
    for (const y of rungs) {
      j.rod(stuff, on(c, y), on(corners[(k + 1) % 4], y), r * 0.7, tint);
    }
  });
}

/** One of the high stools, facing -z: slats up the back of it. */
function stool(j: Joinery, tint: number, seat: number): void {
  legs(j, "wood", tint, 0.72, 0.16, 0.21, [0.24, 0.42]);
  j.box("wood", [0, 0.73, 0], [0.38, 0.035, 0.38], tint);
  j.box("leather", [0, 0.765, 0], [0.36, 0.04, 0.36], seat);
  for (const s of [-1, 1]) {
    j.rod("wood", [s * 0.17, 0.73, 0.17], [s * 0.18, 1.14, 0.23], 0.017, tint);
  }
  for (let k = -2; k <= 2; k++) {
    j.rod("wood", [k * 0.06, 0.8, 0.18], [k * 0.062, 1.09, 0.22], 0.011, tint);
  }
  j.box("wood", [0, 0.81, 0.183], [0.34, 0.035, 0.024], tint);
  j.box("wood", [0, 1.12, 0.228], [0.4, 0.075, 0.028], tint, [0.12, 0, 0]);
}

/** A chair with a rail bent round the back of it. */
function chair(j: Joinery, tint: number, seat: number | null): void {
  legs(j, "wood", tint, 0.44, 0.17, 0.2, [0.2]);
  j.box("wood", [0, 0.45, 0], [0.41, 0.03, 0.4], tint);
  if (seat !== null) {
    j.box("leather", [0, 0.475, 0], [0.38, 0.03, 0.37], seat);
  }
  for (const s of [-1, 1]) {
    j.rod("wood", [s * 0.18, 0.44, 0.17], [s * 0.2, 0.84, 0.25], 0.018, tint);
  }
  for (const [y, r] of [
    [0.85, 0.026],
    [0.66, 0.014],
  ]) {
    j.bent(
      "wood",
      [
        [-0.21, y, 0.2 + y * 0.05],
        [-0.12, y + 0.02, 0.27 + y * 0.05],
        [0.12, y + 0.02, 0.27 + y * 0.05],
        [0.21, y, 0.2 + y * 0.05],
      ],
      r,
      tint,
    );
  }
}

/** The pine ones, with turned sticks up the back. */
function spindles(j: Joinery): void {
  const pine = 0xb9813f;
  legs(j, "wood", pine, 0.43, 0.13, 0.21, [0.18], 0.019);
  j.disc("wood", [0, 0.43, 0], 0.21, 0.035, pine);
  for (let k = -3; k <= 3; k++) {
    j.rod(
      "wood",
      [k * 0.045, 0.46, 0.17 - Math.abs(k) * 0.008],
      [k * 0.056, 0.86, 0.27 - Math.abs(k) * 0.01],
      0.01,
      pine,
    );
  }
  j.box("wood", [0, 0.88, 0.27], [0.4, 0.085, 0.026], pine, [0.2, 0, 0]);
}

/** Round, with a marble top on an iron foot, and something left on it. */
function table(j: Joinery, r: number): void {
  j.turned(
    "paint",
    [0, 0, 0],
    [
      [0.24, 0],
      [0.22, 0.03],
      [0.06, 0.08],
      [0.035, 0.14],
      [0.035, 0.6],
      [0.09, 0.7],
    ],
    BLACK,
  );
  j.disc("gloss", [0, 0.7, 0], r, 0.03, 0xe6e0d2);
  j.at(0, 0.7305, 0, 0, () => {
    const top = new THREE.CircleGeometry(r * 0.985, 30).rotateX(-HALF);
    j.add("marble", top, 0xffffff);
  });
  for (const [a, d, tint] of [
    [0.7, 0.55, 0xc7342c],
    [2.9, 0.5, 0x2b6d8c],
    [4.8, 0.6, 0xd9b23a],
  ]) {
    const [x, z] = [Math.cos(a) * r * d, Math.sin(a) * r * d];
    j.disc("paint", [x, 0.732, z], 0.05, 0.003, tint);
  }
}

/** A pint somebody has on the go, `left` of it still in there. */
export function standing(
  j: Joinery,
  x: number,
  y: number,
  z: number,
  left: number,
): void {
  const tall = 0.15;
  const r = (h: number): number => 0.03 + 0.013 * (h / tall);
  const top = 0.01 + (tall - 0.012) * left;
  j.turned(
    "gloss",
    [x, y, z],
    [
      [0, 0.002],
      [r(0), 0.002],
      [r(top - 0.014), top - 0.014],
    ],
    0x0b0504,
    16,
  );
  j.turned(
    "paint",
    [x, y, z],
    [
      [r(top - 0.014), top - 0.014],
      [r(top), top],
      [0, top + 0.001],
    ],
    0xe8d3a6,
    16,
  );
}

function shell(j: Joinery): void {
  const {left, right, high: h} = PUB;
  const d = PUB.deep / 2;
  const [all, mid] = [right - left, (left + right) / 2];
  const {bar} = PUB;
  // Red tiles about the bar and speckled carpet everywhere else, with a black
  // strip where one meets the other.
  const edge = bar.front + 1.15;
  j.box("tiles", [mid, -0.05, (edge - d) / 2], [all, 0.1, edge + d], 0xffffff);
  j.box("carpet", [mid, -0.05, (edge + d) / 2], [all, 0.1, d - edge], 0xffffff);
  j.box("paint", [mid, 0.001, edge], [all, 0.012, 0.05], BLACK);
  j.box("carpet", [0, 0.004, d - 0.55], [1.5, 0.012, 0.9], 0x55504c);
  j.box("ceiling", [mid, h + 0.05, 0], [all, 0.1, d * 2], 0xffffff);
  for (const z of [-2.2, -0.35, 1.15, 2.6]) {
    j.box("wood", [mid, h - 0.06, z], [all, 0.13, 0.14], BLACK);
  }
  for (const x of [-4.2, -2.55, 0.75, 2.75]) {
    j.box("wood", [x, h - 0.05, 0], [0.13, 0.1, d * 2], BLACK);
  }

  // The front wall: a window, the door and the other window.
  const wall = 0.12;
  const z = d + wall / 2;
  const [a, c, sill, head] = [1.15, 3.55, 0.92, 2.2];
  j.box("paint", [0, h - (h - 2.12) / 2, z], [1.5, h - 2.12, wall], CREAM);
  for (const s of [-1, 1]) {
    const end = s < 0 ? left : right;
    const tint = s < 0 ? 0xdcb866 : MUSTARD;
    j.box("paint", [(s * (0.72 + a)) / 2, h / 2, z], [a - 0.72, h, wall], tint);
    j.box(
      "paint",
      [(end + s * c) / 2, h / 2, z],
      [Math.abs(end) - c, h, wall],
      tint,
    );
    j.box("paint", [(s * (a + c)) / 2, sill / 2, z], [c - a, sill, wall], tint);
    j.box(
      "paint",
      [(s * (a + c)) / 2, (h + head) / 2, z],
      [c - a, h - head, wall],
      tint,
    );
    j.picture(
      [(s * (a + c)) / 2, (sill + head) / 2, d + 0.09],
      [c - a, head - sill],
      Math.PI,
      street(s < 0 ? "RED HOT MUSIC" : "ICE COLD BEER"),
      {lit: 2.3, sharp: 300},
    );
    // White frames, with the row of small lights along the top.
    const f = 0xf2f0ea;
    const zf = d + 0.03;
    for (const y of [sill + 0.03, head - 0.36, head - 0.03]) {
      j.box("gloss", [(s * (a + c)) / 2, y, zf], [c - a, 0.06, 0.06], f);
    }
    for (const x of [a + 0.03, c - 0.03]) {
      j.box(
        "gloss",
        [s * x, (sill + head) / 2, zf],
        [0.06, head - sill, 0.06],
        f,
      );
    }
    for (const t of [1 / 3, 2 / 3]) {
      const x = a + (c - a) * t;
      j.box("gloss", [s * x, head - 0.19, zf], [0.07, 0.34, 0.06], f);
    }
    j.box(
      "wood",
      [(s * (a + c)) / 2, sill - 0.02, d - 0.06],
      [c - a + 0.12, 0.04, 0.2],
      MAHOGANY,
    );
  }
  // The door, one leaf of it open.
  j.picture([-0.32, 1.02, d + 0.1], [0.64, 2.04], Math.PI, street(""), {
    lit: 2.6,
    sharp: 160,
  });
  const red = 0xa81c24;
  j.box("gloss", [0.32, 1.02, d + 0.03], [0.62, 2.04, 0.05], red);
  j.picture([0.34, 1.46, d - 0.001], [0.36, 0.86], Math.PI, street(""), {
    lit: 1.7,
    sharp: 160,
  });
  j.picture([0, 2.1, d - 0.002], [1.24, 0.001], Math.PI, street(""), {lit: 1});
  j.box("gloss", [-0.66, 1.02, d - 0.28], [0.05, 2.04, 0.62], red);
  for (const x of [-0.69, 0.69]) {
    j.box("gloss", [x, 1.05, d - 0.01], [0.08, 2.1, 0.1], red);
  }
  j.box("gloss", [0, 2.1, d - 0.01], [1.46, 0.08, 0.1], red);

  // The stone wall on the left, and yellow boards with white over them round on
  // the right. Behind, dark panels.
  j.box("stone", [left - 0.06, h / 2, 1.05], [0.12, h, d * 2 - 2.1], 0xffffff);
  j.box("wood", [left - 0.06, h / 2, -2.4], [0.12, h, 2.2], MAHOGANY);
  j.box("paint", [right + 0.06, h / 2, 0], [0.12, h, d * 2], CREAM);
  j.box("paint", [right - 0.01, 0.62, 0], [0.03, 1.24, d * 2], MUSTARD);
  for (const y of [0.3, 0.6, 0.9, 1.235]) {
    j.box("paint", [right - 0.028, y, 0], [0.008, 0.012, d * 2], 0x7a5a1c);
  }
  j.box("wood", [mid, h / 2, -d - 0.06], [all, h, 0.12], DARK);
  for (const [from, to] of [
    [left + 0.1, bar.left - 0.05],
    [bar.shelved + 0.1, right],
  ]) {
    for (let x = from; x < to; x += 0.13) {
      j.box("wood", [x, 1.1, -d + 0.012], [0.11, 2.2, 0.024], MAHOGANY);
    }
  }
  for (let k = 0; k < 15; k++) {
    j.box(
      "wood",
      [left + 0.012, 1.1, -d + 0.1 + k * 0.13],
      [0.024, 2.2, 0.11],
      MAHOGANY,
    );
  }
  // The way through to the back, by the gap in the bar.
  const out = -2.98;
  j.box("wood", [out, 1.02, -d + 0.03], [0.86, 2.04, 0.06], MAHOGANY);
  panel(j, out, 1.45, -d + 0.07, 0.62, 0.86, MAHOGANY);
  panel(j, out, 0.5, -d + 0.07, 0.62, 0.78, MAHOGANY);
  j.box("metal", [out - 0.37, 1, -d + 0.075], [0.035, 0.16, 0.03], BRASS);
  j.picture(
    [out, 2.16, -d + 0.06],
    [0.7, 0.16],
    0,
    words(["Beer Garden"], "#1c3a2c", "#e9d9a8"),
  );
}

/** The counter, what is over it and what is behind. */
function counter(j: Joinery): void {
  const {bar} = PUB;
  const {back, front, left, right, arm, ends, shelf, shelved, top} = bar;
  const d = PUB.deep / 2;
  const deep = front - back;
  const mid = (front + back) / 2;
  const wide = right - left;
  const middle = (left + right) / 2;
  // Under it, set back, with a white kicking board.
  j.box(
    "wood",
    [middle, top / 2, mid],
    [wide - 0.16, top - 0.06, deep - 0.16],
    DARK,
  );
  j.box(
    "paint",
    [middle, 0.07, front - 0.06],
    [wide - 0.12, 0.14, 0.03],
    CREAM,
  );
  const n = 11;
  for (let k = 0; k < n; k++) {
    const w = (wide - 0.14) / n;
    panel(
      j,
      left + 0.07 + (k + 0.5) * w,
      0.57,
      front - 0.075,
      w - 0.03,
      0.8,
      MAHOGANY,
    );
  }
  // The short side stops before the wall, for whoever works there to get in and
  // out.
  const armDeep = back - ends;
  const base = armDeep - 0.08;
  // Its boards go on round to the front corner.
  const side = base + deep - 0.08;
  const along = back - base + side / 2;
  j.box(
    "wood",
    [(left + arm) / 2, top / 2, back - base / 2],
    [arm - left - 0.16, top - 0.06, base],
    DARK,
  );
  j.box("paint", [left + 0.06, 0.07, along], [0.03, 0.14, side], CREAM);
  j.box(
    "paint",
    [(left + arm) / 2, 0.07, back - base - 0.01],
    [arm - left - 0.1, 0.14, 0.03],
    CREAM,
  );
  j.at(left + 0.075, 0, along, -HALF, () => {
    for (let k = 0; k < 7; k++) {
      j.box("wood", [(k - 3) * 0.19, 0.56, 0], [0.155, 0.82, 0.03], MAHOGANY);
    }
  });
  j.at((left + arm) / 2, 0, back - base - 0.005, Math.PI, () =>
    panel(j, 0, 0.57, 0, arm - left - 0.2, 0.8, MAHOGANY),
  );
  // The top: polished, and a white edge under it all the way round.
  j.box("wood", [middle, top - 0.02, mid], [wide + 0.06, 0.04, deep], MAHOGANY);
  j.box(
    "wood",
    [(left + arm) / 2 - 0.015, top - 0.02, back - armDeep / 2],
    [arm - left + 0.03, 0.04, armDeep],
    MAHOGANY,
  );
  j.box(
    "gloss",
    [middle, top - 0.075, front - 0.005],
    [wide + 0.05, 0.07, 0.03],
    0xf3efe4,
  );
  j.box(
    "gloss",
    [left - 0.01, top - 0.075, mid - armDeep / 2],
    [0.03, 0.07, armDeep + deep - 0.02],
    0xf3efe4,
  );
  j.box(
    "gloss",
    [(left + arm) / 2 - 0.01, top - 0.075, ends + 0.005],
    [arm - left + 0.03, 0.07, 0.03],
    0xf3efe4,
  );
  // A brass rail for the feet.
  j.rod(
    "metal",
    [left + 0.05, 0.2, front + 0.1],
    [right - 0.05, 0.2, front + 0.1],
    0.022,
    BRASS,
    0.022,
    10,
  );
  for (let x = left + 0.3; x < right; x += 1.05) {
    j.rod("metal", [x, 0.2, front + 0.1], [x, 0.2, front - 0.06], 0.012, BRASS);
  }

  // Over it: a box of dark panels, lit from underneath, on brass poles.
  const [low, high] = [2.02, PUB.high - 0.02];
  const [cz, cd] = [front - 0.16, 0.5];
  j.box("wood", [middle, (low + high) / 2, cz], [wide, high - low, cd], DARK);
  j.box(
    "wood",
    [left + 0.25, (low + high) / 2, (back - d) / 2 + 0.1],
    [0.5, high - low, back + d + 0.2],
    DARK,
  );
  j.box(
    "paint",
    [middle, low - 0.005, cz],
    [wide - 0.04, 0.012, cd - 0.05],
    CREAM,
  );
  for (let k = 0; k < 10; k++) {
    const w = wide / 10;
    panel(
      j,
      left + (k + 0.5) * w,
      (low + high) / 2,
      front + 0.095,
      w - 0.05,
      high - low - 0.06,
      MAHOGANY,
    );
  }
  for (const y of [low, high - 0.02]) {
    j.box(
      "wood",
      [middle, y, front + 0.1],
      [wide + 0.04, 0.04, 0.05],
      MAHOGANY,
    );
  }
  for (let k = 0; k < 8; k++) {
    j.disc(
      "glow",
      [left + 0.45 + k * 0.84, low - 0.018, cz],
      0.045,
      0.008,
      0xffe3ae,
    );
  }
  for (const [x, z] of [
    [left + 0.06, front - 0.05],
    [left + 0.06, back + 0.05],
    [shelved - 0.06, front - 0.05],
  ]) {
    j.rod("metal", [x, top, z], [x, low, z], 0.024, BRASS, 0.024, 14);
    j.disc("metal", [x, top, z], 0.05, 0.02, BRASS);
  }
  const sign = (x: number, w: number, h: number, draw: Draw): void =>
    j.picture([x, (low + high) / 2, front + 0.125], [w, h], 0, draw, {
      clear: true,
    });
  sign(-2.05, 0.34, 0.34, words(["WHISKEY", "1780"], "#e9c64a", "#2c1a08"));
  sign(-1.2, 0.3, 0.36, words(["B", "EST.", "1759"], "#e8b93a", "#1c120a"));
  sign(-0.1, 0.66, 0.36, badge("Murphy's", "#c5262c", "#f7efd8", "#e9d6a0"));
  sign(1.05, 0.62, 0.34, badge("Stout", "#efe6cc", "#1a3f7a", "#b3212a"));
  sign(1.85, 0.34, 0.34, words(["CORK", "DRY"], "#1c4f3a", "#efe2b4"));
  flags(
    j,
    [left - 0.06, high - 0.06, front + 0.12],
    [left - 0.06, high - 0.06, -d + 0.1],
    0.1,
  );

  // Behind: cupboards, a long shelf, and bottles in front of a mirror.
  const bz = -d + 0.28;
  j.box(
    "wood",
    [(shelf + shelved) / 2, 0.45, bz],
    [shelved - shelf, 0.9, 0.52],
    DARK,
  );
  j.box(
    "wood",
    [(shelf + shelved) / 2, 0.92, bz + 0.01],
    [shelved - shelf, 0.04, 0.56],
    MAHOGANY,
  );
  for (let k = 0; k < 6; k++) {
    const w = (shelved - shelf) / 6;
    j.box(
      "gloss",
      [shelf + (k + 0.5) * w, 0.47, bz + 0.265],
      [w - 0.06, 0.74, 0.02],
      k % 3 === 1 ? 0x10151a : MAHOGANY,
    );
  }
  j.box(
    "metal",
    [(shelf + shelved) / 2, 1.42, -d + 0.02],
    [shelved - shelf, 0.92, 0.02],
    0x6f7a7c,
  );
  j.box(
    "glow",
    [(shelf + shelved) / 2, 1.95, -d + 0.1],
    [shelved - shelf - 0.1, 0.09, 0.05],
    0xf5ead0,
  );
  const drinks = [
    0x3a1d0a, 0x7a3d10, 0x1d3a1f, 0xc9a24a, 0x20160f, 0x9fc3c0, 0x5a1a1a,
    0x2f5a34,
  ];
  for (const [row, y] of [0.94, 1.25, 1.56].entries()) {
    if (row) {
      j.box(
        "wood",
        [(shelf + shelved) / 2, y - 0.012, -d + 0.12],
        [shelved - shelf, 0.02, 0.19],
        MAHOGANY,
      );
    }
    for (let k = 0; k < 34; k++) {
      const x = shelf + 0.12 + k * ((shelved - shelf - 0.24) / 33);
      const kind = (k * 7 + row * 5) % 8;
      const tall = 0.24 + ((k * 5 + row) % 4) * 0.012;
      if (row === 0 && x > 0.1 && x < 0.95) {
        continue;
      }
      j.turned(
        "gloss",
        [x, y, -d + 0.13 + ((k * 3) % 4) * 0.012],
        [
          [0.034, 0],
          [0.036, tall * 0.58],
          [0.014, tall * 0.76],
          [0.013, tall * 0.94],
          [0.017, tall * 0.95],
          [0.016, tall],
          [0, tall],
        ],
        drinks[kind],
        9,
      );
      j.turned(
        "paint",
        [x, y + tall * 0.17, -d + 0.13 + ((k * 3) % 4) * 0.012],
        [
          [0.0368, 0],
          [0.0372, tall * 0.3],
        ],
        [0xf0e6cc, 0x1b1b1b, 0xc9302c, 0xe3c35a][(k + row) % 4],
        9,
      );
    }
  }
  // Spirits upside down in a row, and the till.
  for (let k = 0; k < 9; k++) {
    const x = shelf + 0.3 + k * 0.17;
    j.turned(
      "gloss",
      [x, 1.73, -d + 0.16],
      [
        [0.012, -0.05],
        [0.034, 0.03],
        [0.034, 0.17],
        [0, 0.17],
      ],
      drinks[(k * 3) % 8],
      9,
    );
    j.turned(
      "metal",
      [x, 1.66, -d + 0.16],
      [
        [0, 0],
        [0.016, 0],
        [0.016, 0.03],
        [0, 0.03],
      ],
      STEEL,
      8,
    );
  }
  j.box("paint", [0.52, 1.02, bz], [0.42, 0.16, 0.38], 0x26292c);
  j.box(
    "paint",
    [0.52, 1.2, bz - 0.05],
    [0.36, 0.26, 0.03],
    0x17191b,
    [-0.3, 0, 0],
  );
  j.picture(
    [0.52, 1.202, bz - 0.032],
    [0.32, 0.22],
    0,
    words(["SAM'S BAR", "€ 5.60"], "#16344a", "#bfe6ff", "monospace"),
    {lit: 0.9},
  );

  // On the counter.
  j.box(
    "paint",
    [1.15, top + 0.045, front - 0.18],
    [0.12, 0.09, 0.12],
    0xc8232b,
  );
  j.box("paint", [1.9, top + 0.13, front - 0.2], [0.03, 0.26, 0.2], 0x1d6b43);
  standing(j, -1.5, top, front - 0.16, 0.55);
  standing(j, 1.55, top, front - 0.2, 0.86);
  for (const x of [-1.42, 0.92, 1.42]) {
    j.disc("paint", [x, top, front - 0.22], 0.05, 0.003, 0xc7342c);
  }
}

/** Left of the door: where they play. */
function session(j: Joinery): void {
  const {left} = PUB;
  const d = PUB.deep / 2;
  // The screen between it and the door, with turned spindles along the top, and
  // the noticeboard.
  screen(j, -1.0, 1.75, d - 0.02);
  j.picture([-0.95, 1.58, 2.75], [0.62, 0.44], HALF, notices, {sharp: 420});
  // A bench along under the window, and another with its back to the panels.
  bench(j, (left - 1.05) / 2, d - 0.25, -1.15 - left, Math.PI);
  j.at(-3.05, 0, 2.25, 0, () => table(j, 0.36));
  j.at(-1.75, 0, 2.3, 0, () => table(j, 0.36));
  j.at(-4.45, 0, 2.25, 0, () => table(j, 0.36));
  standing(j, -4.58, 0.733, 2.36, 0.6);
  standing(j, -3.18, 0.733, 2.3, 0.72);
  standing(j, -2.92, 0.733, 2.12, 0.4);
  standing(j, -1.68, 0.733, 2.42, 0.93);
  for (const [x, z, yaw] of [
    [-3.35, 1.6, Math.PI * 0.94],
    [-2.5, 1.62, Math.PI * 1.1],
    [-1.75, 1.6, Math.PI],
    [-4.72, 1.6, Math.PI * 0.95],
    [-4.1, 1.66, Math.PI * 1.12],
  ]) {
    j.at(x, 0, z, yaw, () => chair(j, 0x5a2413, null));
  }
  guitar(j, left + 0.44, 0.02, 2.75);
  // Curtains, tied back.
  for (const x of [-3.72, -1.24]) {
    for (let k = 0; k < 6; k++) {
      const at = x + (k - 2.5) * 0.045;
      j.rod(
        "paint",
        [at, 0.95, d - 0.07],
        [x + (k - 2.5) * 0.055, 2.3, d - 0.06],
        0.026,
        0xcdb48a,
        0.03,
      );
    }
  }
  j.rod(
    "metal",
    [-3.95, 2.31, d - 0.07],
    [-1.05, 2.31, d - 0.07],
    0.012,
    BRASS,
  );

  // Past the window there are two metres of wall, with photographs on it, and
  // the oval mirror.
  for (const [x, y, wide, tall, k] of [
    [-4.72, 1.86, 0.44, 0.34, 50],
    [-4.72, 1.46, 0.44, 0.34, 51],
    [-5.2, 1.86, 0.3, 0.38, 52],
    [-5.2, 1.44, 0.3, 0.34, 53],
  ]) {
    j.picture([x, y, d - 0.012], [wide, tall], Math.PI, racing(k));
  }
  // The back corner, by the way out: a small table for two.
  j.at(-4.75, 0, -2.45, 0, () => table(j, 0.32));
  standing(j, -4.66, 0.733, -2.36, 0.8);
  j.at(-4.8, 0, -1.82, 0.1, () => chair(j, 0x5a2413, null));
  for (const [k, x] of [-4.55, -5.05].entries()) {
    j.picture([x, 1.62, -d + 0.03], [0.36, 0.46], 0, racing(60 + k));
  }

  // The fire: a black surround let into the stone, a stove in it, an oval mirror
  // over it, and photographs along the shelf.
  j.at(left, 0, 0.55, HALF, () => {
    const black = 0x1b1a1b;
    j.box("gloss", [0, 0.55, 0.05], [1.3, 1.1, 0.1], black);
    j.box("gloss", [0, 1.13, 0.12], [1.5, 0.06, 0.28], black);
    for (const s of [-1, 1]) {
      j.box("gloss", [s * 0.55, 0.55, 0.13], [0.2, 1.1, 0.14], black);
    }
    j.box("gloss", [0, 0.92, 0.12], [0.9, 0.2, 0.1], 0xd8c98a);
    stove(j, 0.3);
    j.turned("metal", [0, 1.55, 0.05], ovalRim(0.42, 0.27), 0x9a7036, 30, [
      HALF,
      0,
      0,
    ]);
    j.picture([0, 1.52, 0.03], [0.86, 0.52], 0, mirror("", ""), {clear: true});
    for (const [x, k] of [
      [-0.52, 3],
      [-0.28, 9],
      [0.3, 12],
      [0.55, 5],
    ]) {
      j.picture([x, 1.27, 0.15], [0.18, 0.2], x * -0.3, racing(k));
    }
    // The lamp beside it, and the flag.
    j.rod("metal", [-0.98, 1.45, 0], [-0.98, 1.5, 0.12], 0.01, BRASS);
    j.turned(
      "glow",
      [-0.98, 1.52, 0.12],
      [
        [0.07, 0],
        [0.035, 0.13],
      ],
      0xffc56a,
      14,
    );
    j.picture([1.05, 1.86, 0.03], [1.05, 0.68], 0, (g, a, b) => {
      ["#169b57", "#f2efe6", "#ee7f2d"].forEach((c, k) => {
        g.fillStyle = c;
        g.fillRect((k * a) / 3, 0, a / 3 + 1, b);
      });
      for (let k = 0; k < 7; k++) {
        const x = (k + 0.5) * (a / 7);
        const fold = g.createLinearGradient(x - a / 14, 0, x + a / 14, 0);
        fold.addColorStop(0, "rgba(0,0,0,0)");
        fold.addColorStop(0.5, "rgba(0,0,0,0.16)");
        fold.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = fold;
        g.fillRect(x - a / 14, 0, a / 7, b);
      }
    });
  });
  for (const [k, z] of [2.35, 2.75, 3.12].entries()) {
    j.picture([left + 0.012, 1.72, z], [0.27, 0.36], HALF, racing(20 + k));
    j.picture([left + 0.012, 1.3, z], [0.27, 0.34], HALF, racing(30 + k));
  }
  // Round the corner, by the green stool.
  for (const [k, z] of [-1.75, -2.2, -2.7].entries()) {
    j.picture([left + 0.03, 1.66, z], [0.34, 0.42], HALF, racing(40 + k));
  }
  j.picture([-3.85, 1.55, -d + 0.03], [0.6, 0.8], 0, notices, {sharp: 300});
}

/** Black iron, with a door in it. */
function stove(j: Joinery, z: number): void {
  const iron = 0x1f2022;
  j.turned(
    "metal",
    [0, 0.06, z],
    [
      [0.17, 0],
      [0.2, 0.05],
      [0.2, 0.6],
      [0.25, 0.64],
      [0.25, 0.68],
      [0, 0.69],
    ],
    iron,
    22,
  );
  j.box("metal", [0, 0.36, z + 0.17], [0.27, 0.34, 0.08], iron);
  j.box("glow", [0, 0.38, z + 0.212], [0.18, 0.18, 0.004], 0x8a2a08);
  for (let k = -2; k <= 2; k++) {
    j.box("metal", [k * 0.036, 0.38, z + 0.216], [0.008, 0.19, 0.006], iron);
  }
  for (const s of [-1, 1]) {
    j.rod(
      "metal",
      [s * 0.14, 0, z + 0.1],
      [s * 0.14, 0.08, z + 0.1],
      0.02,
      iron,
    );
  }
}

const ovalRim = (
  a: number,
  b: number,
): ReadonlyArray<readonly [number, number]> => [
  [a * 0.94, 0],
  [a, 0.01],
  [a * 1.06, 0],
  [a * 1.06, -b * 0.02],
];

const mirror =
  (word: string, mark: string): Draw =>
  (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.beginPath();
    g.ellipse(w / 2, h / 2, w * 0.49, h * 0.48, 0, 0, Math.PI * 2);
    g.fillStyle = "#7d6032";
    g.fill();
    g.beginPath();
    g.ellipse(w / 2, h / 2, w * 0.455, h * 0.43, 0, 0, Math.PI * 2);
    const shine = g.createLinearGradient(0, 0, w, h);
    shine.addColorStop(0, "#dfe6e6");
    shine.addColorStop(0.45, "#8f9a9a");
    shine.addColorStop(1, "#c3cccc");
    g.fillStyle = shine;
    g.fill();
    if (word) {
      g.fillStyle = mark;
      g.beginPath();
      g.moveTo(w * 0.5, h * 0.16);
      g.lineTo(w * 0.61, h * 0.38);
      g.lineTo(w * 0.39, h * 0.38);
      g.fill();
      g.textAlign = "center";
      g.font = `italic bold ${h * 0.24}px Georgia, serif`;
      g.fillText(word, w / 2, h * 0.64, w * 0.7);
    }
  };

const notices: Draw = (g, w, h) => {
  g.fillStyle = "#8a6a2c";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#e9dfc4";
  g.fillRect(w * 0.03, h * 0.04, w * 0.94, h * 0.92);
  const sheet = (
    x: number,
    title: string,
    lines: ReadonlyArray<string>,
    ink: string,
  ): void => {
    g.fillStyle = "#fbfaf6";
    g.fillRect(w * x, h * 0.1, w * 0.42, h * 0.8);
    g.fillStyle = ink;
    g.textAlign = "center";
    g.font = `bold ${h * 0.085}px Georgia, serif`;
    g.fillText(title, w * (x + 0.21), h * 0.24, w * 0.38);
    g.font = `${h * 0.06}px Georgia, serif`;
    lines.forEach((line, k) =>
      g.fillText(line, w * (x + 0.21), h * (0.38 + k * 0.11), w * 0.38),
    );
  };
  sheet(
    0.06,
    "MUSIC",
    ["Friday 9.30", "Saturday 9.30", "Session", "Sunday 5.00"],
    "#1c2b4a",
  );
  sheet(
    0.52,
    "WELCOME",
    ["Mind the step", "Dogs welcome", "Tell a story", "Sláinte"],
    "#b3262c",
  );
};

/** A partition of dark panels from z to z, with spindles in the top of it. */
function screen(j: Joinery, x: number, from: number, to: number): void {
  const long = to - from;
  const mid = (from + to) / 2;
  for (const z of [from + 0.05, to - 0.05]) {
    j.box("wood", [x, PUB.high / 2, z], [0.11, PUB.high, 0.11], DARK);
  }
  for (const y of [0.08, 0.62, 1.28, 1.78]) {
    j.box("wood", [x, y, mid], [0.07, 0.08, long], MAHOGANY);
  }
  j.box("wood", [x, 0.7, mid], [0.035, 1.24, long], DARK);
  for (const s of [-1, 1]) {
    j.at(x + s * 0.025, 0, mid, s * HALF, () => {
      const w = (long - 0.2) / 2;
      for (const k of [-0.5, 0.5]) {
        panel(j, k * w, 0.35, 0, w - 0.03, 0.44, MAHOGANY);
        panel(j, k * w, 0.95, 0, w - 0.03, 0.56, MAHOGANY);
      }
    });
  }
  const n = Math.round(long / 0.17);
  for (let k = 1; k < n; k++) {
    j.turned(
      "wood",
      [x, 1.32, from + (long * k) / n],
      [
        [0.016, 0],
        [0.024, 0.05],
        [0.012, 0.09],
        [0.02, 0.21],
        [0.012, 0.33],
        [0.024, 0.37],
        [0.016, 0.42],
      ],
      DARK,
      10,
    );
  }
}

/** A long seat of buttoned leather, with its back to -z before it is turned. */
function bench(
  j: Joinery,
  x: number,
  z: number,
  long: number,
  yaw: number,
): void {
  j.at(x, 0, z, yaw, () => {
    j.box("wood", [0, 0.18, 0], [long, 0.36, 0.42], DARK);
    j.box("leather", [0, 0.42, 0.02], [long, 0.13, 0.48], WINE);
    j.box("leather", [0, 0.78, -0.19], [long, 0.6, 0.1], WINE, [-0.1, 0, 0]);
    j.box("wood", [0, 1.1, -0.22], [long, 0.05, 0.1], MAHOGANY);
  });
}

function guitar(j: Joinery, x: number, y: number, z: number): void {
  j.at(x, y, z, HALF * 1.6, () => {
    const lean: readonly [number, number, number] = [-0.16, 0, 0];
    const wood = 0xb5702c;
    for (const [h, r] of [
      [0.22, 0.2],
      [0.48, 0.15],
    ]) {
      j.turned(
        "gloss",
        [0, h, -h * 0.16],
        [
          [0, 0.09],
          [r, 0.09],
          [r, 0],
          [0, 0],
        ],
        wood,
        26,
        [HALF - 0.16, 0, 0],
      );
    }
    j.box("wood", [0, 0.86, -0.07], [0.05, 0.62, 0.02], DARK, lean);
    j.box("wood", [0, 1.22, -0.13], [0.075, 0.15, 0.02], DARK, lean);
    j.box("paint", [0, 0.17, 0.075], [0.13, 0.02, 0.01], BLACK, lean);
  });
}

/** Right of the door: the snug, and the wall past it. */
function snug(j: Joinery): void {
  const [w, d] = [PUB.right, PUB.deep / 2];
  screen(j, 1.0, 1.75, d - 0.02);
  bench(j, 2.65, d - 0.25, 2.9, Math.PI);
  bench(j, w - 0.25, 1.9, 2.3, -HALF);
  // The small table by the window.
  j.at(2.75, 0, 2.3, 0, () => table(j, 0.36));
  standing(j, 2.62, 0.733, 2.22, 0.8);
  j.at(2.35, 0, 1.62, Math.PI * 0.12, () => {
    j.at(0, 0, 0, Math.PI, () => spindles(j));
  });
  // The black stove out in the room.
  j.at(1.3, 0, 1.18, -0.5, () => stove(j, 0));
  j.rod(
    "metal",
    [1.3, 0.75, 1.18],
    [1.3, 0.78, 1.18],
    0.26,
    0x222325,
    0.24,
    24,
  );
  // On the wall: the drawing of a ship, a bottle, and pictures at all angles.
  j.picture([w - 0.012, 1.86, 2.0], [1.5, 0.86], -HALF, (g, a, b) => {
    g.fillStyle = "#141110";
    g.fillRect(0, 0, a, b);
    g.fillStyle = "#e7dcc0";
    g.fillRect(a * 0.03, b * 0.05, a * 0.94, b * 0.9);
    g.strokeStyle = "rgba(70,58,44,0.75)";
    g.lineWidth = b * 0.008;
    g.beginPath();
    g.moveTo(a * 0.25, b * 0.62);
    g.quadraticCurveTo(a * 0.5, b * 0.76, a * 0.78, b * 0.58);
    g.lineTo(a * 0.72, b * 0.72);
    g.lineTo(a * 0.31, b * 0.73);
    g.closePath();
    for (const x of [0.38, 0.51, 0.64]) {
      g.moveTo(a * x, b * 0.68);
      g.lineTo(a * x, b * 0.16);
      for (const y of [0.24, 0.4]) {
        g.rect(a * (x - 0.05), b * y, a * 0.1, b * 0.13);
      }
    }
    g.stroke();
    g.beginPath();
    for (let k = 0; k < 9; k++) {
      g.moveTo(a * (0.1 + k * 0.09), b * 0.8);
      g.quadraticCurveTo(
        a * (0.14 + k * 0.09),
        b * 0.77,
        a * (0.18 + k * 0.09),
        b * 0.8,
      );
    }
    g.stroke();
  });
  for (const [z, y, a, b, roll, k] of [
    [2.55, 1.24, 0.3, 0.36, 0, 51],
    [1.55, 1.24, 0.34, 0.4, 0, 52],
    [0.35, 1.05, 0.3, 0.26, -0.12, 53],
    [-0.1, 1.12, 0.26, 0.34, 0.2, 54],
    [-0.65, 1.1, 0.36, 0.26, -0.08, 55],
    [-1.35, 1.6, 0.4, 0.5, 0, 56],
    [-2.0, 1.55, 0.34, 0.44, 0, 57],
    [-1.9, 1.02, 0.4, 0.28, 0, 58],
  ]) {
    j.picture([w - 0.03, y, z], [a, b], -HALF, racing(k), {roll});
  }
  j.box("wood", [w - 0.05, PUB.high / 2, 0.68], [0.1, PUB.high, 0.1], BLACK);
  motorbike(j, w - 0.12, 1.72, -0.1);
  // A dark high chair under it.
  j.at(3.55, 0, PUB.bar.front + 0.42, 0.1, () => stool(j, 0x4a2012, 0x3a1410));
}

/** A little one, hung up on the wall. */
function motorbike(j: Joinery, x: number, y: number, z: number): void {
  const [rust, dark] = [0x7b3a24, 0x231d1b];
  j.at(x, y, z, HALF, () => {
    for (const s of [-1, 1]) {
      const at = s * 0.29;
      const tyre = new THREE.TorusGeometry(0.115, 0.03, 9, 26).translate(
        at,
        0,
        0,
      );
      j.add("paint", tyre, dark);
      j.turned(
        "metal",
        [at, 0, -0.02],
        [
          [0, 0],
          [0.055, 0],
          [0.055, 0.04],
          [0, 0.04],
        ],
        0x9b5b3c,
        16,
        [HALF, 0, 0],
      );
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        j.rod(
          "metal",
          [at, 0, 0],
          [at + Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0],
          0.004,
          STEEL,
          0.004,
          4,
        );
      }
    }
    j.bent(
      "metal",
      [
        [-0.29, 0, 0],
        [-0.12, 0.12, 0],
        [0.12, 0.17, 0],
        [0.18, 0.2, 0],
      ],
      0.016,
      rust,
    );
    j.bent(
      "metal",
      [
        [-0.2, 0.05, 0],
        [-0.02, -0.05, 0],
        [0.12, 0.02, 0],
        [0.18, 0.2, 0],
      ],
      0.013,
      rust,
    );
    for (const s of [-1, 1]) {
      j.rod("metal", [0.29, 0, s * 0.04], [0.17, 0.26, s * 0.04], 0.011, STEEL);
      j.bent(
        "metal",
        [
          [0.17, 0.25, 0],
          [0.16, 0.32, s * 0.05],
          [0.09, 0.33, s * 0.13],
        ],
        0.01,
        STEEL,
      );
    }
    j.turned(
      "metal",
      [0.01, -0.01, -0.06],
      [
        [0, 0],
        [0.085, 0],
        [0.085, 0.12],
        [0, 0.12],
      ],
      0x3b3634,
      18,
      [HALF, 0, 0],
    );
    j.bent(
      "leather",
      [
        [-0.27, 0.17, 0],
        [-0.15, 0.17, 0],
        [-0.02, 0.19, 0],
      ],
      0.032,
      dark,
    );
    j.bent(
      "gloss",
      [
        [0.0, 0.2, 0],
        [0.07, 0.22, 0],
        [0.13, 0.21, 0],
      ],
      0.045,
      0x8c2a1c,
    );
    j.turned(
      "metal",
      [0.235, 0.2, 0],
      [
        [0, 0],
        [0.045, 0],
        [0.05, 0.05],
        [0, 0.06],
      ],
      STEEL,
      14,
      [0, 0, -HALF],
    );
  });
}

export function buildRoom(): Room {
  const j = new Joinery();
  const [w, d] = [PUB.right, PUB.deep / 2];
  const {bar} = PUB;
  shell(j);
  counter(j);
  session(j);
  snug(j);
  // The oval mirror by the window, over where they play.
  j.picture(
    [-4.15, 1.72, d - 0.012],
    [0.36, 0.5],
    Math.PI,
    mirror("Ale", "#b3262c"),
    {clear: true},
  );
  const solids: Array<Solid> = [
    [bar.left - 0.02, bar.back, bar.right + 0.02, bar.front + 0.02],
    [bar.left - 0.02, bar.ends - 0.02, bar.arm + 0.02, bar.back],
    [bar.shelf - 0.02, -d, bar.shelved + 0.02, -d + 0.57],
    // The screens, the benches, the tables, the stoves and the fire.
    [-1.06, 1.7, -0.94, d],
    [0.94, 1.7, 1.06, d],
    [PUB.left, d - 0.5, -1.1, d],
    [1.1, d - 0.5, w, d],
    [w - 0.5, 0.75, w, d],
    [-3.38, 1.95, -2.72, 2.55],
    [-2.05, 2.0, -1.45, 2.6],
    [2.45, 2.0, 3.05, 2.6],
    [1.06, 0.94, 1.54, 1.42],
    [-4.78, 1.95, -4.12, 2.55],
    [-5.07, -2.77, -4.43, -2.13],
    [PUB.left, -0.15, PUB.left + 0.55, 1.25],
    [3.39, bar.front + 0.24, 3.71, bar.front + 0.6],
  ];
  // The white stools along the long side, and a dark one with a green seat at the
  // short one. There is none by the corner, to leave Joe's pint in plain
  // sight.
  for (const [k, x] of [-0.85, 0.75, 1.65].entries()) {
    const z = bar.front + 0.42;
    j.at(x, 0, z, [-0.12, 0.05, -0.04][k], () => stool(j, 0xe9e4d6, 0x3a2620));
    solids.push([x - 0.16, z - 0.18, x + 0.16, z + 0.18]);
  }
  const [x, z] = [bar.left - 0.42, -1.72];
  j.at(x, 0, z, -HALF, () => stool(j, 0x6a3218, GREEN));
  solids.push([x - 0.18, z - 0.16, x + 0.18, z + 0.16]);
  for (const [from, to] of [
    [
      [PUB.left, 2.36, 0.9],
      [-1.05, 2.36, 1.75],
    ],
    [
      [1.05, 2.36, 1.75],
      [w, 2.36, 0.75],
    ],
    [
      [-1.0, 2.36, 1.7],
      [1.0, 2.36, 1.7],
    ],
    [
      [w - 0.06, 2.36, 0.7],
      [w - 0.06, 2.36, bar.front + 0.15],
    ],
    [
      [PUB.left + 0.1, 2.3, d - 0.12],
      [-1.1, 2.3, d - 0.12],
    ],
    [
      [1.1, 2.3, d - 0.12],
      [4.2, 2.3, d - 0.12],
    ],
  ] as Array<[[number, number, number], [number, number, number]]>) {
    flags(j, from, to);
  }
  return {group: j.build(), solids};
}
