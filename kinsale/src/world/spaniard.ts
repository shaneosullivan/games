import * as THREE from "three";
import {SPANIARD} from "../config";
import {Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {decks} from "./decks";
import {Face, bar, glaze} from "./frame";
import {Draw, banner, houseKit} from "./houseKit";
import {battenLights, block, slab, wallBetween} from "./openings";
import {barrel, bench, bunch, lampPost, pot} from "./outside";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";
import {seats} from "./seats";

// The Spaniard, in the fork of the two roads at the top of Scilly: hung with
// black slates to the High Road, yellow everywhere else, and painted from
// corner to corner on the end that faces the town. Off Street View (October
// 2025) and a visitor's photograph of March 2026.
//
// Measured along the High Road front from the painted end, and back from it.

type Span = readonly [number, number];

/** The name, as it is on the gable: big, black and a little old-fashioned. */
const name: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#17181a";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.46}px Georgia, serif`;
  ctx.fillText("The", w * 0.5, h * 0.4);
  ctx.font = `bold ${h * 0.52}px Georgia, serif`;
  ctx.fillText("Spaniard", w * 0.5, h * 0.84, w * 0.98);
};

/** A painting for the gable, of the same things as the one that is there:
 *  tall ships, the sea in blocks of colour, and somebody in blue, reading. */
const mural: Draw = (ctx, w, h) => {
  const X = (x: number): number => x * w;
  const Y = (y: number): number => y * h;
  const shape = (color: string, pts: ReadonlyArray<Span>): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    pts.forEach(([x, y], k) =>
      k ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)),
    );
    ctx.closePath();
    ctx.fill();
  };
  const blob = (
    color: string,
    x: number,
    y: number,
    rx: number,
    ry: number,
    turn = 0,
  ): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(X(x), Y(y), X(rx), Y(ry), turn, 0, Math.PI * 2);
    ctx.fill();
  };
  const sky = ctx.createLinearGradient(0, 0, w, h * 0.7);
  sky.addColorStop(0, "#8d7f78");
  sky.addColorStop(0.45, "#7fb4d8");
  sky.addColorStop(1, "#3f93d6");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (let k = 0; k < 26; k++) {
    const t = (k * 0.618) % 1;
    ctx.globalAlpha = 0.35;
    blob(
      k % 3 ? "#c9d6df" : "#6b6470",
      t * 0.8,
      0.05 + ((k * 0.37) % 1) * 0.3,
      0.11,
      0.035,
    );
  }
  ctx.globalAlpha = 1;
  // Three ships, going away.
  for (const [x, y, s] of [
    [0.11, 0.4, 1],
    [0.29, 0.31, 0.7],
    [0.43, 0.26, 0.5],
  ]) {
    const at = (dx: number, dy: number): Span => [x + dx * s, y + dy * s];
    shape("#4a3426", [
      at(-0.1, 0),
      at(0.1, -0.015),
      at(0.07, 0.05),
      at(-0.07, 0.05),
    ]);
    for (const m of [-0.055, 0, 0.05]) {
      shape("#5a4634", [
        at(m - 0.003, -0.26),
        at(m + 0.003, -0.26),
        at(m + 0.003, 0),
        at(m - 0.003, 0),
      ]);
      for (const up of [-0.24, -0.16, -0.08]) {
        shape(up < -0.2 ? "#d3b27a" : "#a9814f", [
          at(m - 0.02, up),
          at(m + 0.022, up),
          at(m + 0.032, up + 0.065),
          at(m - 0.03, up + 0.065),
        ]);
      }
    }
  }
  // The sea, that turns into squares as it comes nearer.
  const blues = ["#1f6f86", "#49b9d3", "#123f55", "#2f93b5", "#7cd0de"];
  for (let row = 0; row < 12; row++) {
    for (let c = 0; c < 16; c++) {
      const n = (row * 7 + c * 5 + ((row * c) % 3)) % blues.length;
      ctx.fillStyle = blues[n];
      ctx.fillRect(X(c / 16), Y(0.52 + row * 0.04), X(1 / 16) + 1, Y(0.04) + 1);
    }
  }
  // Black and white, like the keys of a piano gone for a walk.
  for (const [x0, y0, n, tall] of [
    [0, 0.46, 9, 0.13],
    [0.12, 0.6, 9, 0.1],
    [0.02, 0.73, 8, 0.09],
  ]) {
    for (let k = 0; k < n; k++) {
      ctx.fillStyle = k % 2 ? "#f1efe8" : "#17181b";
      if (y0 === 0.6 && k % 2 === 0) {
        ctx.fillStyle = "#b9562f";
      }
      ctx.fillRect(
        X(x0 + k * 0.032),
        Y(y0 + (k % 3) * 0.012),
        X(0.032),
        Y(tall),
      );
    }
  }
  // Somebody with a great deal of grey hair, wrapped in a blue cloak.
  shape("#1f5fd0", [
    [0.62, 0.52],
    [0.74, 0.44],
    [0.9, 0.46],
    [1, 0.58],
    [1, 1],
    [0.5, 1],
    [0.55, 0.78],
  ]);
  for (const [color, a, c, d] of [
    ["#174a9f", 0.7, 0.62, 0.78],
    ["#3a80ea", 0.82, 0.76, 0.9],
    ["#123a80", 0.93, 0.9, 0.99],
  ] as const) {
    shape(color, [
      [a, 0.48],
      [a + 0.05, 0.5],
      [d, 1],
      [c, 1],
    ]);
  }
  shape("#c99a7c", [
    [0.69, 0.4],
    [0.78, 0.38],
    [0.81, 0.5],
    [0.71, 0.52],
  ]);
  blob("#d8ab8b", 0.69, 0.29, 0.085, 0.135, 0.15);
  shape("#d8ab8b", [
    [0.62, 0.25],
    [0.57, 0.34],
    [0.63, 0.35],
  ]);
  blob("#b98a6c", 0.665, 0.37, 0.035, 0.012, -0.2);
  shape("#4b4344", [
    [0.615, 0.235],
    [0.675, 0.225],
    [0.675, 0.24],
    [0.615, 0.25],
  ]);
  ctx.strokeStyle = "#2b2b30";
  ctx.lineWidth = w * 0.005;
  ctx.beginPath();
  ctx.ellipse(X(0.65), Y(0.275), X(0.028), Y(0.032), 0, 0, Math.PI * 2);
  ctx.moveTo(X(0.678), Y(0.272));
  ctx.lineTo(X(0.77), Y(0.26));
  ctx.stroke();
  const greys = ["#8d8f98", "#b9bcc4", "#6a6c76", "#d5d7dc"];
  for (let k = 0; k < 46; k++) {
    const a = -2.5 + (k / 46) * 3.7;
    const r = 1 + ((k * 0.618) % 1) * 0.35;
    blob(
      greys[k % 4],
      0.715 + Math.cos(a) * 0.085 * r,
      0.24 + Math.sin(a) * 0.125 * r,
      0.026,
      0.03,
      k,
    );
  }
  // The book, open, and as blue as the cloak; and the hand under it.
  shape("#2b7fe0", [
    [0.26, 0.5],
    [0.43, 0.56],
    [0.62, 0.8],
    [0.42, 0.79],
  ]);
  shape("#f0e9d6", [
    [0.27, 0.485],
    [0.44, 0.545],
    [0.62, 0.785],
    [0.45, 0.56],
  ]);
  shape("#5aa5f2", [
    [0.44, 0.555],
    [0.58, 0.49],
    [0.7, 0.72],
    [0.62, 0.8],
  ]);
  shape("#f7f1e0", [
    [0.44, 0.54],
    [0.57, 0.475],
    [0.585, 0.49],
    [0.445, 0.56],
  ]);
  blob("#d8ab8b", 0.53, 0.83, 0.06, 0.045, 0.6);
  for (let k = 0; k < 4; k++) {
    blob("#c99a7c", 0.49 + k * 0.026, 0.79 + k * 0.012, 0.012, 0.045, 0.5);
  }
  for (let k = 0; k < 30; k++) {
    blob(
      k % 2 ? "#1d5a4f" : "#2c8a86",
      0.3 + ((k * 0.618) % 1) * 0.7,
      0.94 + ((k * 0.31) % 1) * 0.06,
      0.035,
      0.022,
      k,
    );
  }
  // Taken down a shade all over: it faces the sun, which bleaches it.
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#a9a39c";
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";
};

/** The man himself, on the board over the door. */
const spaniard: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#15161a";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#b32636";
  ctx.fillRect(w * 0.07, h * 0.05, w * 0.86, h * 0.66);
  const oval = (
    c: string,
    x: number,
    y: number,
    rx: number,
    ry: number,
  ): void => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(w * x, h * y, w * rx, h * ry, -0.08, 0, Math.PI * 2);
    ctx.fill();
  };
  oval("#1b2440", 0.5, 0.68, 0.36, 0.17);
  oval("#efe9dc", 0.5, 0.53, 0.2, 0.05);
  oval("#1a1512", 0.5, 0.36, 0.17, 0.15);
  oval("#d9a581", 0.5, 0.38, 0.12, 0.12);
  oval("#1a1512", 0.5, 0.47, 0.055, 0.05);
  oval("#1a1512", 0.5, 0.425, 0.08, 0.012);
  oval("#17233f", 0.5, 0.27, 0.36, 0.055);
  oval("#17233f", 0.5, 0.2, 0.2, 0.09);
  oval("#4f9ccf", 0.68, 0.18, 0.08, 0.05);
  ctx.fillStyle = "#f1ece0";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.07}px Georgia, serif`;
  ctx.fillText("THE", w * 0.7, h * 0.79);
  ctx.font = `bold ${h * 0.14}px Georgia, serif`;
  ctx.fillText("Spaniard", w / 2, h * 0.92, w * 0.9);
};

export function buildSpaniard(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const S = SPANIARD;
  const lie = streets.top;
  const kit = houseKit(lie, 1650);
  const {b, random, group, signs, low, white, black, stone} = kit;
  const {render, flat, letter, lift, picture, hung, windowBox} = kit;
  const {lights, step, lantern, stack, roof} = kit;
  const yellow = render(S.yellow);
  const slates = new Paint(S.slates, LAYER.slate);
  const red = flat(S.red);
  const rubble = new Paint(0x7f7a70, LAYER.stone);
  const cream = flat(0xf0ecdd);
  const steel = flat(0x33363b);
  const wood = flat(0x6a4a33);

  const foot = Math.max(lie(...S.left), lie(...S.right)) + 0.08;
  const {f} = wallBetween(b, S.left, S.right, foot);
  const {main, deep, eave, ridge} = S;
  const front = f.face("front", 0);
  const gable = f.face("left", 0);

  // ---- the old house ------------------------------------------------------
  f.pitched({
    u0: 0,
    u1: main,
    d0: 0,
    d1: deep,
    eave,
    ridge,
    along: "u",
    wall: yellow,
    roof,
    over: 0.12,
    trim: black,
    deep: -low,
  });
  // Slates hung all over the front of it, from the gutter to the ground.
  slab(b, front, 0, low, main, eave - 0.02, 0.07, slates);
  const face = lift(front, 0.07);
  pipe(b, face.at(0.12, 0, 0.06), face.at(0.12, eave, 0.06), 0.05, black);
  pipe(
    b,
    face.at(main - 0.1, 0, 0.06),
    face.at(main - 0.1, eave, 0.06),
    0.05,
    black,
  );
  pipe(
    b,
    face.at(0, eave - 0.03, 0.12),
    face.at(main, eave - 0.03, 0.12),
    0.06,
    black,
  );

  /** White shutters, folded back either side of a window. */
  const shutters = (
    on: Face,
    u: number,
    half: number,
    [y0, y1]: Span,
  ): void => {
    for (const s of [-1, 1]) {
      const a = u + s * (half + 0.1);
      const c = a + s * 0.42;
      const [l, r] = [Math.min(a, c), Math.max(a, c)];
      slab(b, on, l, y0, r, y1, 0.05, cream);
      for (let y = y0 + 0.1; y < y1 - 0.1; y += 0.1) {
        slab(b, on, l + 0.05, y, r - 0.05, y + 0.05, 0.075, white);
      }
    }
  };
  for (const u of S.above) {
    lights(face, white, cream, [[u, 2.95, 0.85, 1.25]]);
    shutters(face, u, 0.43, [2.9, 4.25]);
    windowBox(face, u, 2.92, 0.7);
  }
  for (const u of S.below) {
    lights(face, white, cream, [[u, 0.75, 0.95, 1.4]]);
    windowBox(face, u, 0.7, 1);
  }
  /** A red boarded door, glazed at the top, in a yellow opening. */
  const redDoor = (
    on: Face,
    u: number,
    y: number,
    glass: boolean,
    wide = 0.95,
  ): void => {
    const half = wide / 2;
    slab(
      b,
      on,
      u - half - 0.16,
      y - 0.4,
      u + half + 0.16,
      y + 2.2,
      0.03,
      yellow,
    );
    slab(b, on, u - half, y, u + half, y + 2.05, 0.055, red);
    for (let k = 1; k < 7; k++) {
      const x = u - half + (wide * k) / 7;
      slab(b, on, x - 0.006, y, x + 0.006, y + 1.25, 0.062, flat(0x8a1d1d));
    }
    slab(b, on, u - half - 0.2, y - 0.5, u + half + 0.2, y, 0.35, stone);
    if (glass) {
      glaze(b, "square", on, u, y + 1.32, half - 0.13, 0.58, 0.065);
      const run: Span = [u - half + 0.13, u + half - 0.13];
      battenLights(b, on, run, [y + 1.32, y + 1.9], [3, 1], 0.05, 0.09, red);
    }
    pipe(
      b,
      on.at(u - half + 0.1, y + 0.95, 0.1),
      on.at(u - half + 0.1, y + 1.2, 0.1),
      0.02,
      flat(0xb8923a),
    );
  };
  for (const u of S.doors) {
    redDoor(face, u, step(f, u) + 0.1, true);
    lantern(face, u + 0.95, 2.2);
  }
  lantern(face, 0.8, 2.3);
  hung(face, 3.35, 3, 0.75, [0.95, 1.25], spaniard);
  for (const u of [3.5, 11.6, 17.6]) {
    f.box(u, -0.2, eave - 0.65, 0.35, 0.22, 0.25, cream);
  }
  for (const [u, d] of [
    [0.45, deep / 2],
    [9.2, deep / 2],
    [main - 0.45, deep / 2],
  ]) {
    stack(f, u, d, ridge, [0.75, 1.25, 0.8], yellow, 2);
  }

  // ---- the painted end ----------------------------------------------------
  picture(gable, deep / 2, 2.15, [deep - 0.12, 4.7], mural, 0.04);
  picture(gable, deep / 2, eave + 0.75, [3.5, 1.7], name, 0.05);
  pipe(
    b,
    gable.at(0, eave - 0.35, 0.04),
    gable.at(deep, eave - 0.35, 0.04),
    0.03,
    yellow,
  );
  hung(
    gable,
    0.5,
    3.7,
    0.6,
    [0.85, 0.42],
    banner("#121214", "#d9b45a", ["GUINNESS"]),
  );
  for (const d of [0.5, deep - 0.5]) {
    const p = gable.at(d, eave - 0.1, 0.35);
    pipe(b, gable.at(d, eave - 0.2, 0), p, 0.02, steel);
    b.box(p.x, p.y, p.z, f.back.x, f.back.z, 0.4, 0.2, 0.16, steel);
  }
  const mahogany = flat(0x7a2b20);
  const facing = (out: THREE.Vector3): number => Math.atan2(out.x, out.z);
  for (const d of [1.15, 3.2, 5.25]) {
    const p = f.at(-0.55, d, 0);
    const q = f.at(-1.55, d, 0);
    q.y = lie(q.x, q.z);
    // Close in, the ground is what is under the house, not the pavement.
    p.y = Math.max(lie(p.x, p.z), q.y);
    bench(b, p, -facing(f.left), mahogany, 1.6);
    b.box(q.x, q.y + 0.5, q.z, f.back.x, f.back.z, 1.3, 0.55, 0.07, wood);
    for (const s of [-0.5, 0.5]) {
      const leg = f.at(-1.55, d + s, 0);
      b.box(leg.x, q.y, leg.z, f.back.x, f.back.z, 0.1, 0.5, 0.5, wood);
    }
  }

  // ---- the long low part --------------------------------------------------
  const {mid, end} = S;
  f.pitched({
    u0: main,
    u1: mid,
    d0: 0.1,
    d1: deep + 0.4,
    eave: S.lowEave,
    ridge: S.lowRidge,
    along: "u",
    wall: yellow,
    roof,
    over: 0.2,
    trim: black,
    deep: -low,
  });
  f.pitched({
    u0: mid,
    u1: end,
    d0: 0,
    d1: 8.7,
    eave: S.lowEave - 0.1,
    ridge: S.lowRidge + 0.35,
    along: "u",
    wall: yellow,
    roof,
    over: 0.15,
    trim: black,
    deep: -low,
  });
  stack(f, end - 0.35, 4.35, S.lowRidge + 0.35, [0.7, 1, 0.9], yellow, 1);
  const wall = f.face("front", 0.1);
  for (const u of [19.3, 23.2, 25.6]) {
    redDoor(wall, u, step(f, u) + 0.08, false, 0.9);
  }
  lights(wall, cream, cream, [
    [20.9, 0.75, 0.9, 1.15],
    [24.4, 0.85, 0.5, 1.1],
    [28.5, 0.75, 1.15, 1.15],
  ]);
  windowBox(wall, 24.4, 0.8, 0.55);
  windowBox(wall, 28.5, 0.7, 1.1);
  const plaque = banner("#191a1c", "#d8cfae", [
    "The Spaniard",
    "An inn in Scilly",
    "since 1650",
    "Food  ·  Music",
    "and good company",
  ]);
  picture(wall, 26.95, 1.35, [0.75, 0.95], plaque);
  const east = f.face("front", 0);
  redDoor(east, 31.4, step(f, 31.4) + 0.08, false, 0.9);
  for (const u of [34.4, 37, 39.6, 42]) {
    if (u < end - 0.8) {
      bar(b, east, u - 0.6, 1.3, u + 0.6, 1.95, 0.02, flat(0x24272b));
      for (let y = 1.36; y < 1.95; y += 0.1) {
        slab(b, east, u - 0.6, y, u + 0.6, y + 0.03, 0.05, steel);
      }
    }
  }

  /** How far out from the front there is room before the road. */
  const room = (u: number): number => {
    let d = 0.8;
    for (; d < 4; d += 0.1) {
      const p = f.at(u, -d - 0.25, 0);
      const road = streets.at(p.x, p.z);
      if (road && road.d < 0.15) {
        break;
      }
    }
    return d;
  };
  const at = (u: number, d: number): THREE.Vector3 => {
    const p = f.at(u, d, 0);
    p.y = lie(p.x, p.z);
    return p;
  };

  // A frame of dark steel in front, with a cream blind rolled out over it.
  {
    const [u0, u1] = [20, 29.6];
    const out = Math.min(room(u0), room((u0 + u1) / 2), room(u1));
    const top = 2.55;
    for (const u of [u0, (u0 + u1) / 2, u1]) {
      const p = at(u, -out);
      f.box(u, -out, p.y - foot - 0.1, 0.14, 0.14, top - p.y + foot, steel);
      f.box(u, -out / 2, top - 0.05, 0.1, out, 0.14, steel);
    }
    f.box((u0 + u1) / 2, -out, top - 0.18, u1 - u0, 0.1, 0.24, steel);
    b.quad(
      f.at(u0 - 1, 0.05, 2.78),
      f.at(u1 + 0.3, 0.05, 2.78),
      f.at(u1 + 0.3, -out * 0.75, 2.66),
      f.at(u0 - 1, -out * 0.75, 2.66),
      {x: 0, y: 1, z: 0},
      cream,
    );
    b.quad(
      f.at(u0 - 1, 0.05, 2.77),
      f.at(u1 + 0.3, 0.05, 2.77),
      f.at(u1 + 0.3, -out * 0.75, 2.65),
      f.at(u0 - 1, -out * 0.75, 2.65),
      {x: 0, y: -1, z: 0},
      cream,
    );
    const beam = f.face("front", -out - 0.06);
    for (const u of [u0 + 2.4, u1 - 2.4]) {
      letter(beam, "MURPHY'S", u, top - 0.06, 0.02, [0.95, 0.17], white, steel);
    }
  }
  // And a low yellow wall with a black top, from there to the far end.
  for (let u = 23; u < end + 0.5; u += 1.5) {
    const v = Math.min(end + 0.5, u + 1.5);
    const [p, q] = [at(u, -room(u) + 0.1), at(v, -room(v) + 0.1)];
    const y = Math.max(p.y, q.y);
    const long = Math.hypot(q.x - p.x, q.z - p.z);
    const [ux, uz] = [(q.x - p.x) / long, (q.z - p.z) / long];
    const [x, z] = [(p.x + q.x) / 2, (p.z + q.z) / 2];
    b.box(x, y - 0.8, z, ux, uz, long + 0.05, 0.3, 1.5, yellow);
    b.box(x, y + 0.7, z, ux, uz, long + 0.05, 0.38, 0.14, steel);
  }

  // ---- out at the front ---------------------------------------------------
  /** A picnic table, with its benches, along the wall. */
  const picnic = (u: number, d: number, tone: THREE.Color): void => {
    const y = at(u, d).y - foot;
    for (let k = 0; k < 4; k++) {
      f.box(u, d - 0.24 + k * 0.16, y + 0.72, 1.6, 0.14, 0.05, tone);
    }
    for (const s of [-1, 1]) {
      f.box(u, d + s * 0.62, y + 0.43, 1.6, 0.24, 0.05, tone);
      const seat = f.at(u, d + s * 0.62, y + 0.48);
      seats.add(seat, f.at(u, d, y).sub(seat), 1.6).tucked = true;
      const w = u + s * 0.6;
      f.box(w, d, y + 0.38, 0.06, 1.4, 0.08, tone);
      for (const t of [-1, 1]) {
        pipe(
          b,
          f.at(w, d + t * 0.6, y),
          f.at(w, d + t * 0.22, y + 0.72),
          0.045,
          tone,
        );
      }
    }
  };
  const tones = [flat(0xb06a35), flat(0x4f3a2c), flat(0x5a4232)];
  S.tables.forEach((u, k) => picnic(u, -1.05, tones[k % 3]));
  for (const u of [7.6, 14.3]) {
    pot(b, at(u, -0.4), 0.32, flat(0xc2563c), random);
  }
  barrel(b, at(22, -0.45));
  const cask = at(22, -0.45);
  bunch(b, cask.setY(cask.y + 1.2), [0.4, 0.3, 0.4], random, 0.5);
  // A timber rail on black posts, between the tables and the road.
  for (const [u0, u1] of [
    [7.5, 12.2],
    [13.6, 19.6],
  ]) {
    const n = 3;
    for (let k = 0; k < n; k++) {
      const [a, c] = [u0 + ((u1 - u0) * k) / n, u0 + ((u1 - u0) * (k + 1)) / n];
      const [p, q] = [at(a, -room(a)), at(c, -room(c))];
      for (const post of k === n - 1 ? [p, q] : [p]) {
        pipe(b, post, post.clone().setY(post.y + 0.8), 0.045, black);
      }
      p.y += 0.84;
      q.y += 0.84;
      pipe(b, p, q, 0.07, mahogany);
    }
  }

  // ---- the back, to the Low Road ------------------------------------------
  const back = f.face("back", deep);
  const terrace = S.terrace;
  const {from, to, out, top} = terrace;
  block(b, f, [from, to], [deep, out], [low - 0.6, top], rubble, null);
  b.quad(
    f.at(from, deep, top),
    f.at(to, deep, top),
    f.at(to, out, top),
    f.at(from, out, top),
    {x: 0, y: 1, z: 0},
    new Paint(0x9b968b, LAYER.flags),
  );
  f.box((from + to) / 2, out - 0.15, top, to - from, 0.35, 0.12, rubble);
  // It is somewhere to stand, and to get to the benches on it.
  decks.quad(
    f.at(from, deep, top),
    f.at(to, deep, top),
    f.at(to, out, top),
    f.at(from, out, top),
  );
  // Iron railings with a row of rings along the top.
  const posts = Math.round((to - from - 2.5) / 0.16);
  for (let k = 0; k <= posts; k++) {
    const u = from + 2.5 + k * 0.16;
    const main = k % 14 === 0;
    pipe(
      b,
      f.at(u, out - 0.15, top + 0.1),
      f.at(u, out - 0.15, top + (main ? 1.2 : 0.95)),
      main ? 0.045 : 0.012,
      black,
    );
  }
  for (const y of [0.25, 0.95, 1.12]) {
    pipe(
      b,
      f.at(from + 2.5, out - 0.15, top + y),
      f.at(to, out - 0.15, top + y),
      0.018,
      black,
    );
  }
  for (const u of [17, 27]) {
    lampPost(b, f.at(u, out - 0.6, top), 2.7);
  }
  for (const u of [11.5, 14]) {
    bench(b, f.at(u, out - 0.75, top), -facing(f.back), flat(0x3b3129), 2);
  }
  // What was built on to it: a room with a balcony on its roof, and a taller
  // one with a flat top.
  const [r0, r1, t1] = [6.4, 10.2, 15.6];
  const near = 8.5;
  block(b, f, [r0, r1], [deep, near], [low, 2.55], yellow, null);
  block(b, f, [r1, t1], [deep, near], [low, 5.5], yellow, null);
  f.box((r1 + t1) / 2, (deep + near) / 2, 5.5, t1 - r1 + 0.3, 2.4, 0.12, black);
  f.box((3.9 + r1) / 2, (deep + near) / 2, 2.55, r1 - 3.9, 2.3, 0.2, black);
  const iron = near + 0.05;
  for (let k = 0; k <= 40; k++) {
    const u = 3.95 + ((r1 - 3.95) * k) / 40;
    pipe(b, f.at(u, iron, 2.75), f.at(u, iron, 3.65), 0.012, black);
  }
  for (let k = 0; k <= 12; k++) {
    const d = deep + ((iron - deep) * k) / 12;
    pipe(b, f.at(3.95, d, 2.75), f.at(3.95, d, 3.65), 0.012, black);
  }
  for (const y of [3.45, 3.68]) {
    pipe(b, f.at(3.95, iron, y), f.at(r1, iron, y), 0.02, black);
    pipe(b, f.at(3.95, deep, y), f.at(3.95, iron, y), 0.02, black);
  }
  // The balcony stands on one stout yellow column, with the door behind it.
  const column = f.at(4.2, near - 0.2, top);
  drum(b, column.x, column.y - 0.4, column.z, 0.32, 0.32, 0.75, 4, black);
  drum(
    b,
    column.x,
    column.y + 0.35,
    column.z,
    0.2,
    0.15,
    2.72 - top - 0.35,
    14,
    yellow,
  );
  redDoor(back, 5.3, top + 0.35, false);
  const sill = 0.45;
  lights(back, white, black, [
    [1.9, sill, 0.95, 1.35],
    [1.9, 3.15, 0.9, 1.2],
    [5.3, 3.05, 0.85, 1.4],
    [8.4, 3.05, 0.85, 1.4],
    [17, sill - 0.2, 0.85, 1.4],
    [17, 3.15, 0.8, 1.2],
  ]);
  const outer = f.face("back", near);
  for (const [u, wide] of [
    [8.4, 1],
    [12.9, 1.3],
  ]) {
    lights(outer, white, black, [[u, 0.3, wide, 1.65]]);
    // Shutters that are only bars of black.
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const x = u + s * (wide / 2 + 0.2 + k * 0.12);
        slab(b, outer, x - 0.018, 0.25, x + 0.018, 2, 0.05, black);
      }
    }
  }
  lights(
    outer,
    white,
    yellow,
    [
      [11.7, 3.4, 0.85, 1.35],
      [14.2, 3.4, 0.8, 1.35],
    ],
    {panes: [1, 2]},
  );
  slab(b, outer, 12.7, 4.6, 13.15, 4.85, 0.15, red);
  slab(b, outer, r1, 2.6, t1, 2.68, 0.05, black);
  hung(
    outer,
    15.1,
    3.1,
    0.55,
    [0.7, 1],
    banner("#231a16", "#e4c98a", ["Fine", "Ales &", "Stouts"]),
  );
  const pipeWork = flat(S.yellow);
  for (const [u, d] of [
    [2.9, deep],
    [r1, near],
    [16, deep],
  ]) {
    pipe(b, f.at(u, d + 0.08, top), f.at(u, d + 0.08, eave), 0.06, pipeWork);
  }
  const range = f.face("back", deep + 0.4);
  lights(range, white, black, [
    [20.4, 0.3, 0.75, 1.2],
    [24.2, 0.45, 0.6, 1],
    [28, 0.5, 0.6, 0.95],
  ]);
  const far = f.face("back", 8.7);
  lights(far, white, black, [
    [32, 0.45, 1, 1.05],
    [36.2, 0.55, 1.6, 0.9],
    [40, 0.55, 0.8, 0.9],
  ]);
  picture(
    far,
    37.6,
    -0.6,
    [1.3, 0.5],
    banner("#1b1c1f", "#e8e2cf", ["EVENING MEALS", "SERVED NIGHTLY"]),
  );
  // Stone shows through where the ground falls away along the foot of it.
  slab(b, far, mid, low - 0.6, end, -1.25, 0.05, rubble);
  // The flag of the county, on the balcony.
  const pole = f.at(4.1, iron + 0.05, 3.4);
  const tip = f.at(3.8, iron + 0.5, 5.1);
  pipe(b, pole, tip, 0.02, white);
  const fly = tip.clone().add(new THREE.Vector3(0.1, -1.1, 0.15));
  for (const n of [1, -1]) {
    b.tri(
      tip,
      fly,
      pole.clone().lerp(tip, 0.55),
      {x: f.right.x * n, y: 0, z: f.right.z * n},
      flat(0xc8202c),
    );
  }

  group.add(b.tiles(townMaterial()));
  return {group, signs};
}
