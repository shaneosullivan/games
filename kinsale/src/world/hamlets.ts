import * as THREE from "three";
import {HAMLETS} from "../config";
import {Paint, UP, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {decks} from "./decks";
import {Face, arched, bar, glaze} from "./frame";
import {Draw, houseKit} from "./houseKit";
import {lowWalls} from "./lowWalls";
import {block, panelled, sash, slab, wallBetween} from "./openings";
import {awning, bunch, pot} from "./outside";
import {seats} from "./seats";
import {solids} from "./solids";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Hamlets, the pub on the Glen next to Sam's Bar. From the street it is a black
// shed and a gate; inside the gate are a roof of slats with tables under it, a
// row of old cottages each painted another colour, a bar made of a boat, and a
// garden with a pink bar of its own, a deck and a very big bear. Off Street
// View (October 2025), its visitors' photographs and the view from the air.
//
// Everything is measured from one corner: `u` to the right as you come in and
// `d` on into the yard. The cottages are on the left and look to the right, so
// for the walls of those `d` goes from left to right.

type Kit = ReturnType<typeof houseKit>;
type Yard = Kit & {f: ReturnType<typeof wallBetween>["f"]};
type Span = readonly [number, number];

const DOWN = {x: 0, y: -1, z: 0};
const NAVY = 0x26364a;
const PINK = 0xc42a78;
const STEEL = 0xb4babd;
const BLUE = 0x3f8fc4;
const TEAL = 0x1b8c88;

const words =
  (
    ink: string,
    lines: ReadonlyArray<readonly [string, number, number]>,
    ground: string | null = null,
    font = "Arial, Helvetica, sans-serif",
  ): Draw =>
  (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (ground) {
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;
    for (const [text, y, size] of lines) {
      ctx.font = `bold ${h * size}px ${font}`;
      ctx.fillText(text, w / 2, h * y, w * 0.92);
    }
  };

const SCRIPT = "'Brush Script MT', 'Snell Roundhand', cursive";

export function buildHamlets(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const H = HAMLETS;
  const lie = streets.top;
  const [x, z] = H.corner;
  const [ax, az] = H.into;
  const start = (seed: number, roofs: boolean): Yard => {
    const kit = houseKit(lie, seed, roofs);
    const {f} = wallBetween(kit.b, [x, z], [x - az, z + ax], H.foot);
    return {...kit, f};
  };
  // The cottages are houses, which hide what is behind them. A roof on posts or
  // a cloth let out does not, so all the rest is made apart from them.
  const homes = start(1601, true);
  const y = start(1602, false);
  slated(homes);
  bright(homes, y);
  ground(y, lie);
  shed(y);
  inside(y);
  gate(y);
  slats(y);
  boat(y);
  garden(y);
  end(y);
  tables(y);
  const group = new THREE.Group();
  homes.group.add(homes.b.tiles(townMaterial()));
  y.group.add(y.b.tiles(townMaterial()));
  group.add(homes.group, y.group);
  return {group, signs: [...homes.signs, ...y.signs]};
}

/** Something that nobody walks through. */
function stops(
  {f}: Yard,
  [u0, u1]: Span,
  [d0, d1]: Span,
  top: number,
  thick = Infinity,
): void {
  solids.add(
    [f.at(u0, d0, 0), f.at(u1, d0, 0), f.at(u1, d1, 0), f.at(u0, d1, 0)],
    f.foot + top,
    thick,
  );
}

/** A wall with both its sides, that stops people. */
function wall(
  y: Yard,
  us: Span,
  ds: Span,
  ys: Span,
  color: THREE.Color,
  solid = true,
): void {
  block(y.b, y.f, us, ds, ys, color);
  if (ys[0] > 0.3) {
    y.b.quad(
      y.f.at(us[0], ds[0], ys[0]),
      y.f.at(us[1], ds[0], ys[0]),
      y.f.at(us[1], ds[1], ys[0]),
      y.f.at(us[0], ds[1], ys[0]),
      DOWN,
      color,
    );
  }
  if (solid) {
    stops(y, us, ds, ys[1]);
  }
}

function floor(
  {b, f}: Yard,
  [u0, u1]: Span,
  [d0, d1]: Span,
  color: THREE.Color,
  up = 0,
  grass = false,
): void {
  const spots = [
    f.at(u0, d0, up),
    f.at(u1, d0, up),
    f.at(u1, d1, up),
    f.at(u0, d1, up),
  ] as const;
  b.quad(...spots, UP, color);
  decks.quad(...spots, grass ? "grass" : "hard");
}

function ground(y: Yard, lie: (x: number, z: number) => number): void {
  const H = HAMLETS;
  const {b, f, flat, low} = y;
  const setts = new Paint(0x9d948c, LAYER.setts);
  const turf = new Paint(0x6f9f45, LAYER.grass);
  const planks = new Paint(0x5d5652, LAYER.planks);
  const {long, side, wide} = H;
  const G = H.garden;
  floor(y, [0, side], [0, 0.6], setts);
  floor(y, [0, 2.2], [0.6, 13.4], turf, 0, true);
  floor(y, [0, 2.2], [13.4, long], setts);
  floor(y, [2.2, 3.9], [0.6, long], setts);
  floor(y, [3.9, side], [0.6, G.from], turf, 0, true);
  floor(y, [3.9, wide], [G.from, G.to + 0.1], turf, 0, true);
  floor(y, [3.9, wide], [G.to + 0.1, long], planks);
  // The street goes downhill past the gate, so the way in is made up to it.
  const n = 8;
  const edge = (k: number): THREE.Vector3 => {
    const p = f.at((side * k) / n, -0.9, 0);
    p.y = Math.min(f.foot, lie(p.x, p.z) + 0.01);
    return p;
  };
  for (let k = 0; k < n; k++) {
    const spots = [
      edge(k),
      edge(k + 1),
      f.at((side * (k + 1)) / n, 0, 0),
      f.at((side * k) / n, 0, 0),
    ] as const;
    b.quad(...spots, UP, setts);
    decks.quad(...spots);
  }
  // Behind, the ground falls away under it.
  const stone = new Paint(0x8b867b, LAYER.stone);
  bar(b, f.face("back", long), 0, low - 0.6, wide, 0, 0, stone);
  bar(b, f.face("right", wide), G.from, low - 0.6, long, 0, 0, stone);
  // The edge of the green, along the way through.
  for (const u of [2.2, 3.9]) {
    f.box(u, 6.9, 0, 0.05, 12.6, 0.02, flat(0x4b4a46));
  }
}

function shed(y: Yard): void {
  const {b, f, flat, render, low, picture, white, black} = y;
  const S = HAMLETS.shed;
  const [front, back] = S.high;
  const t = S.wall;
  const left = -S.wide;
  const coal = render(0x24252a);
  const pale = render(0xe9ebec);
  const within = render(0xd9d4ca);
  const topAt = (d: number): number => front + ((back - front) * d) / S.deep;
  // Outside, each wall as one face; inside, another, as far as the ceiling.
  const street = f.face("front", 0);
  bar(b, street, left, low, 0, front, 0, coal);
  const lane = f.face("right", 0);
  const [d0, d1] = S.door;
  const side = (
    face: Face,
    a: number,
    c: number,
    y0: number,
    y1: number | null,
    color: THREE.Color,
  ): void =>
    b.quad(
      face.at(a, y0, 0),
      face.at(c, y0, 0),
      face.at(c, y1 ?? topAt(c), 0),
      face.at(a, y1 ?? topAt(a), 0),
      face.out,
      color,
    );
  const head = S.head + HAMLETS.step;
  side(lane, 0, d0, low, null, pale);
  side(lane, d1, S.deep, low, null, pale);
  side(lane, d0, d1, head, null, pale);
  side(f.face("left", left), 0, S.deep, low, null, coal);
  bar(b, f.face("back", S.deep), left, low, 0, back, 0, coal);
  const top = S.ceiling;
  bar(b, f.face("back", t), left, 0, 0, top, 0, within);
  bar(b, f.face("front", S.deep - t), left, 0, 0, top, 0, within);
  bar(b, f.face("right", left + t), 0, 0, S.deep, top, 0, within);
  const near = f.face("left", -t);
  bar(b, near, 0, 0, d0, top, 0, within);
  bar(b, near, d1, 0, S.deep, top, 0, within);
  bar(b, near, d0, head, d1, top, 0, within);
  // The doorway.
  const frame = flat(NAVY);
  for (const [a, c] of [
    [d0 - 0.06, d0 + 0.04],
    [d1 - 0.04, d1 + 0.06],
  ]) {
    block(b, f, [-t - 0.03, 0.03], [a, c], [0, head + 0.06], frame);
  }
  f.box(-t / 2, (d0 + d1) / 2, head - 0.03, t + 0.06, d1 - d0, 0.1, frame);
  stops(y, [left, 0], [0, t], front);
  stops(y, [left, 0], [S.deep - t, S.deep], back);
  stops(y, [left, left + t], [0, S.deep], front);
  stops(y, [-t, 0], [0, d0], front);
  stops(y, [-t, 0], [d1, S.deep], back);

  // The roof: wrinkled tin, a little way down from the street.
  const tin = new Paint(0x3b3d42, LAYER.corrugated);
  const over = 0.12;
  const corner = (u: number, d: number, up: number): THREE.Vector3 =>
    f.at(u, d, topAt(d) + up);
  b.quad(
    corner(left - 0.02, -over, 0.06),
    corner(over, -over, 0.06),
    corner(over, S.deep, 0.06),
    corner(left - 0.02, S.deep, 0.06),
    UP,
    tin,
  );
  pipe(
    b,
    f.at(left, -over, front + 0.02),
    f.at(over, -over, front + 0.02),
    0.06,
    black,
  );
  pipe(b, corner(over, -over, 0.02), corner(over, S.deep, 0.02), 0.05, black);
  const origin = f.at(0, 0, 0);
  const all = [
    f.at(left, 0, 0),
    f.at(0.05, 0, 0),
    f.at(0.05, S.deep, 0),
    f.at(left, S.deep, 0),
  ];
  solids.add(
    all,
    (x, z) =>
      f.foot +
      0.07 +
      topAt((x - origin.x) * f.back.x + (z - origin.z) * f.back.z),
    0.4,
  );
  solids.add(all, f.foot + S.ceiling + 0.4, 0.4);

  // The street side: a hatch, a red door with half a name on it, and posters.
  const u = (share: number): number => left + S.wide * share;
  const [door, hatch] = [u(0.34), u(0.36)];
  slab(b, street, hatch - 0.45, 2.55, hatch + 0.45, 4.2, 0.05, flat(0x3f4347));
  slab(b, street, hatch - 0.38, 2.62, hatch + 0.38, 4.13, 0.07, coal);
  bar(b, street, door - 0.62, 0, door + 0.62, 2.2, 0.012, flat(0x0b0b0d));
  const red = flat(0xd42a22);
  slab(b, street, door - 0.6, 0.03, door + 0.16, 2.12, 0.06, red);
  picture(
    street,
    door - 0.22,
    1.83,
    [0.62, 0.36],
    words("#15161a", [["Sa", 0.55, 0.95]]),
    0.075,
  );
  y.hung(street, u(0.52), 3.55, 0.12, [0.52, 0.72], murphys);
  picture(street, u(0.12), 1.55, [0.62, 0.95], poster("#1f4a78", "GIGS"), 0.03);
  picture(street, u(0.66), 1.75, [0.5, 0.6], poster("#c22a35", "MUSIC"), 0.03);
  pipe(
    b,
    street.at(u(0.83), 0, 0.05),
    street.at(u(0.83), front, 0.05),
    0.05,
    black,
  );

  // The yard side. Over the slats, what is seen of it from the street.
  picture(lane, 1.75, 3.72, [3.2, 1.35], castle, 0.02);
  for (const at of [4.35, 6]) {
    slab(b, lane, at - 0.5, 3.12, at + 0.5, 4, 0.05, white);
    for (const s of [-1, 1]) {
      slab(
        b,
        lane,
        at + s * 0.25 - 0.23,
        3.15,
        at + s * 0.25 + 0.23,
        3.97,
        0.09,
        flat(0x2b5788),
      );
    }
  }
  picture(
    lane,
    2.35,
    2.32,
    [2.5, 0.62],
    words("#17181b", [["HAMLETS", 0.36, 0.6]]),
    0.03,
  );
  picture(
    lane,
    2.35,
    2.06,
    [1.15, 0.2],
    words("#b3242e", [["OF KINSALE", 0.55, 0.85]]),
    0.035,
  );
  picture(lane, 2.35, 0.93, [3.5, 1.72], company, 0.025);
}

const murphys: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#8f1c22";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#f3eee0";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.36, w * 0.3, h * 0.2, 0, 0, 7);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.15}px Georgia, serif`;
  ctx.fillText("Murphy's", w / 2, h * 0.74, w * 0.86);
};

const poster =
  (ground: string, title: string): Draw =>
  (ctx, w, h) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f4efe2";
    ctx.textAlign = "center";
    ctx.font = `bold ${h * 0.17}px Arial, sans-serif`;
    ctx.fillText(title, w / 2, h * 0.24, w * 0.86);
    for (let k = 0; k < 7; k++) {
      const long = w * (0.5 + 0.26 * Math.sin(k * 2.7));
      ctx.fillRect((w - long) / 2, h * (0.36 + k * 0.08), long, h * 0.032);
    }
  };

/** Clouds, and the castle, as they are painted over the gate. */
const castle: Draw = (ctx, w, h) => {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#4f94d8");
  sky.addColorStop(1, "#c5e0f2");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const [x, y, r] of [
    [0.12, 0.3, 0.12],
    [0.2, 0.26, 0.16],
    [0.29, 0.32, 0.11],
    [0.8, 0.2, 0.1],
    [0.87, 0.17, 0.13],
    [0.94, 0.22, 0.09],
  ]) {
    ctx.beginPath();
    ctx.ellipse(w * x, h * y, h * r * 1.4, h * r * 0.7, 0, 0, 7);
    ctx.fill();
  }
  const stones = (x0: number, y0: number, x1: number, notch: number): void => {
    ctx.fillStyle = "#a7a9a6";
    ctx.fillRect(w * x0, h * y0, w * (x1 - x0), h * (1 - y0));
    const n = Math.round((x1 - x0) / notch);
    for (let k = 0; k < n; k += 2) {
      const step = (w * (x1 - x0)) / n;
      ctx.fillRect(w * x0 + k * step, h * (y0 - 0.08), step, h * 0.09);
    }
    ctx.strokeStyle = "rgba(70,74,76,0.5)";
    ctx.lineWidth = h * 0.006;
    for (let r = 0; y0 + r * 0.07 < 1; r++) {
      const y = h * (y0 + r * 0.07);
      for (let x = w * x0 + (r % 2) * h * 0.06; x < w * x1; x += h * 0.12) {
        ctx.strokeRect(
          x,
          y,
          Math.min(h * 0.12, w * x1 - x),
          Math.min(h * 0.07, h - y),
        );
      }
    }
  };
  stones(0.42, 0.52, 0.86, 0.028);
  stones(0.36, 0.3, 0.5, 0.02);
  stones(0.72, 0.38, 0.84, 0.02);
  ctx.fillStyle = "#262a2e";
  for (const [x, y] of [
    [0.43, 0.42],
    [0.78, 0.5],
    [0.6, 0.66],
  ]) {
    ctx.beginPath();
    ctx.ellipse(w * x, h * y, h * 0.045, h * 0.07, 0, Math.PI, 0);
    ctx.rect(w * x - h * 0.045, h * y, h * 0.09, h * 0.1);
    ctx.fill();
  }
};

/** People having a drink, as black shapes along the wall. */
const company: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = ctx.strokeStyle = "#17181b";
  ctx.lineCap = ctx.lineJoin = "round";
  const person = (at: number, tall: number, way: number, dress: boolean) => {
    const s = h * tall;
    const X = (x: number): number => w * at + x * s * way;
    const Y = (y: number): number => h - y * s;
    const shape = (points: ReadonlyArray<Span>): void => {
      ctx.beginPath();
      points.forEach(([x, y], k) =>
        k ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)),
      );
      ctx.closePath();
      ctx.fill();
    };
    ctx.beginPath();
    ctx.ellipse(X(0.01), Y(0.92), s * 0.058, s * 0.075, 0, 0, 7);
    ctx.fill();
    shape([
      [-0.03, 0.87],
      [0.03, 0.87],
      [0.04, 0.8],
      [-0.04, 0.8],
    ]);
    if (dress) {
      ctx.beginPath();
      ctx.ellipse(X(-0.03), Y(0.88), s * 0.07, s * 0.1, 0, 0, 7);
      ctx.fill();
      shape([
        [-0.1, 0.82],
        [0.09, 0.82],
        [0.06, 0.64],
        [0.15, 0.38],
        [-0.15, 0.38],
        [-0.07, 0.64],
      ]);
    } else {
      shape([
        [-0.14, 0.82],
        [0.13, 0.82],
        [0.11, 0.46],
        [-0.12, 0.46],
      ]);
    }
    const line = (wide: number, points: ReadonlyArray<Span>): void => {
      ctx.lineWidth = s * wide;
      ctx.beginPath();
      points.forEach(([x, y], k) =>
        k ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)),
      );
      ctx.stroke();
    };
    const leg = dress ? 0.045 : 0.085;
    line(leg, [
      [-0.06, 0.45],
      [-0.07, 0.03],
      [-0.02, 0.02],
    ]);
    line(leg, [
      [0.06, 0.45],
      [0.08, 0.03],
      [0.13, 0.02],
    ]);
    line(0.05, [
      [0.1, 0.78],
      [0.17, 0.62],
      [0.27, 0.68],
    ]);
    line(0.05, [
      [-0.1, 0.78],
      [-0.17, 0.62],
      [-0.12, 0.5],
    ]);
    shape([
      [0.25, 0.79],
      [0.33, 0.79],
      [0.31, 0.68],
      [0.27, 0.68],
    ]);
  };
  person(0.08, 0.93, 1, false);
  person(0.25, 0.86, -1, true);
  person(0.46, 0.96, 1, false);
  person(0.62, 0.87, -1, true);
  person(0.8, 0.9, 1, true);
  person(0.93, 0.98, -1, false);
};

/** A pub chair with a padded back, tall for the bar or low for a table. It
 *  looks along `way`, which is 0 for away from the street. */
function stool(
  {b, f}: Yard,
  u: number,
  d: number,
  up: number,
  way: number,
  high: number,
  wood: THREE.Color,
  pad: THREE.Color = new Paint(0x6e5140, LAYER.felt),
): void {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const at = (a: number, y: number, o: number): THREE.Vector3 =>
    f.at(u + a * c + o * s, d - a * s + o * c, up + y);
  for (const [a, o] of [
    [-0.19, 0.18],
    [0.19, 0.18],
    [-0.19, -0.18],
    [0.19, -0.18],
  ]) {
    pipe(
      b,
      at(a, 0, o * 1.12),
      at(a, o < 0 ? high + 0.42 : high, o),
      0.02,
      wood,
    );
  }
  if (high > 0.6) {
    for (const o of [-0.19, 0.19]) {
      pipe(b, at(-0.19, 0.26, o), at(0.19, 0.26, o), 0.014, wood);
    }
  }
  const mid = at(0, high - 0.03, 0);
  const right = at(1, 0, 0).sub(at(0, 0, 0));
  b.box(mid.x, mid.y, mid.z, right.x, right.z, 0.42, 0.42, 0.07, pad);
  const rest = at(0, high + 0.14, -0.2);
  b.box(rest.x, rest.y, rest.z, right.x, right.z, 0.4, 0.045, 0.28, pad);
  const ahead = at(0, 0, 1).sub(at(0, 0, 0));
  if (high < 0.6) {
    seats.add(at(0, high + 0.04, 0), ahead, 0.4).tucked = true;
  }
}

/** The room in the shed: the bar along the far wall of it, marble tables, a
 *  strip of red carpet and a dark ceiling. */
function inside(y: Yard): void {
  const {b, f, flat, black, random, picture} = y;
  const S = HAMLETS.shed;
  const up = HAMLETS.step;
  const t = S.wall;
  const left = -S.wide + t;
  const [d0, d1] = [t, S.deep - t];
  const corner = f.at(0, 0, 0);
  lowWalls.indoors.push((x, z) => {
    const [dx, dz] = [x - corner.x, z - corner.z];
    const u = dx * f.right.x + dz * f.right.z;
    const d = dx * f.back.x + dz * f.back.z;
    return u > -S.wide - 0.4 && u < 0.4 && d > -0.4 && d < S.deep + 0.4;
  });
  floor(y, [left, 0], [d0, d1], new Paint(0xa98f72, LAYER.planks), up);
  const [e0, e1] = S.door;
  bar(b, f.face("right", 0), e0, 0, e1, up, 0.001, flat(NAVY));
  // A little ramp, as nobody should trip going in for a drink.
  const ramp = [
    f.at(0.75, e0, 0.005),
    f.at(0.75, e1, 0.005),
    f.at(0, e1, up),
    f.at(0, e0, up),
  ] as const;
  b.quad(...ramp, UP, new Paint(0x77716b, LAYER.concrete));
  decks.quad(...ramp);
  const rug = [
    f.at(-3.1, d0, up + 0.012),
    f.at(-t, d0, up + 0.012),
    f.at(-t, 4.3, up + 0.012),
    f.at(-3.1, 4.3, up + 0.012),
  ] as const;
  // Straight up it would have the blue of the sky on it, through the ceiling.
  const dull = f.back.clone().setY(0.08);
  b.quad(...rug, dull, flat(0x7d2229));
  // The ceiling and the beams across it.
  const dark = flat(0x39444e);
  b.quad(
    f.at(left, d0, S.ceiling),
    f.at(-t, d0, S.ceiling),
    f.at(-t, d1, S.ceiling),
    f.at(left, d1, S.ceiling),
    DOWN,
    dark,
  );
  for (const d of [2.1, 4.4]) {
    f.box(
      (left - t) / 2,
      d,
      S.ceiling - 0.2,
      -left - t,
      0.22,
      0.2,
      flat(0x2f5063),
    );
  }
  const glow = flat(0xffdf9c);
  for (let i = 0; i < 4; i++) {
    for (const d of [1.1, 3.3, 5.7]) {
      const p = f.at(-1.2 - i * 1.6, d, S.ceiling - 0.02);
      drum(b, p.x, p.y - 0.01, p.z, 0.07, 0.07, 0.02, 12, glow, null);
      b.lid(
        [0, 1, 2, 3, 4, 5].map(k => ({
          x: p.x + 0.065 * Math.cos((-k * Math.PI) / 3),
          y: p.y - 0.012,
          z: p.z + 0.065 * Math.sin((-k * Math.PI) / 3),
        })),
        glow,
      );
    }
  }

  // The bar.
  const boards = new Paint(0xb0824e, LAYER.boards);
  const oak = new Paint(0xc98f4e, LAYER.planks);
  const [c0, c1] = [left + 1.15, left + 1.75];
  const [b0, b1] = [1.2, 5.9];
  block(b, f, [c0, c1], [b0, b1], [up, up + 1.02], boards);
  f.box(
    (c0 + c1) / 2,
    (b0 + b1) / 2,
    up + 1.02,
    0.76,
    b1 - b0 + 0.12,
    0.07,
    oak,
  );
  f.box(
    c1 + 0.03,
    (b0 + b1) / 2,
    up + 0.95,
    0.03,
    b1 - b0,
    0.03,
    flat(0xe8f29a),
  );
  stops(y, [c0, c1], [b0, b1], up + 1.09);
  const taps = flat(0xd8dade);
  for (let k = 0; k < 9; k++) {
    const p = f.at((c0 + c1) / 2, 2.1 + k * 0.17, up + 1.09);
    drum(b, p.x, p.y, p.z, 0.02, 0.02, 0.26, 8, taps);
    const q = f.at((c0 + c1) / 2 + 0.05, 2.1 + k * 0.17, up + 1.35);
    drum(b, q.x, q.y, q.z, 0.045, 0.045, 0.11, 10, flat(0xf3efe2));
  }
  const back = f.face("right", left);
  slab(b, back, b0, up, b1, up + 0.95, 0.42, new Paint(0x3d2c1f, LAYER.planks));
  slab(b, back, b0, up + 0.95, b1, up + 1, 0.5, oak);
  bar(b, back, b0, up + 1, b1, S.ceiling - 0.25, 0.02, flat(0x6b4a30));
  const bottles = [0x2f6b34, 0x8a4a1a, 0xc98a2b, 0xd9dde0, 0x31517d, 0x9c2b2b];
  for (let row = 0; row < 3; row++) {
    const yy = up + 1.12 + row * 0.42;
    slab(b, back, b0, yy - 0.035, b1, yy, 0.24, oak);
    for (let d = b0 + 0.14; d < b1 - 0.1; d += 0.135) {
      if (random() < 0.12 || (row === 1 && Math.abs(d - 3.6) < 0.62)) {
        continue;
      }
      const p = back.at(d, yy, 0.13);
      const glass = flat(bottles[Math.floor(random() * bottles.length)]);
      const tall = 0.2 + random() * 0.06;
      drum(b, p.x, p.y, p.z, 0.036, 0.036, tall, 8, glass);
      drum(b, p.x, p.y + tall, p.z, 0.03, 0.012, 0.09, 8, glass);
    }
  }
  picture(
    back,
    3.6,
    up + 1.74,
    [1.15, 0.34],
    words("#ff5fb4", [["HAMLETS", 0.54, 0.7]], "#24121d"),
    0.27,
  );
  for (const d of [1.9, 3.1, 4.3, 5.4]) {
    const p = f.at(c1 - 0.1, d, up + 1.95);
    pipe(
      b,
      p.clone().setY(p.y + 0.2),
      p.clone().setY(f.foot + S.ceiling),
      0.012,
      black,
    );
    drum(b, p.x, p.y, p.z, 0.17, 0.05, 0.22, 16, flat(0x2a2620));
    drum(b, p.x, p.y - 0.02, p.z, 0.06, 0.06, 0.05, 10, glow);
  }
  const wood = new Paint(0x7a4527, LAYER.planks);
  for (const d of [1.7, 2.6, 3.5, 4.4, 5.3]) {
    stool(y, c1 + 0.42, d, up, -Math.PI / 2, 0.76, wood);
  }

  // The tables.
  const marble = new Paint(0x5a5048, LAYER.felt);
  const vein = flat(0xb7aea2);
  for (const [u, d] of [
    [-1.1, 1],
    [-2.8, 1],
    [-1.1, 3.1],
    [-2.8, 3.1],
    [-3.1, 5.9],
  ]) {
    const p = f.at(u, d, up);
    drum(b, p.x, p.y, p.z, 0.24, 0.22, 0.03, 16, black);
    drum(b, p.x, p.y + 0.03, p.z, 0.04, 0.04, 0.68, 10, black);
    f.box(u, d, up + 0.71, 0.75, 0.75, 0.04, marble);
    b.quad(
      f.at(u - 0.375, d - 0.375, up + 0.7515),
      f.at(u + 0.375, d - 0.375, up + 0.7515),
      f.at(u + 0.375, d + 0.375, up + 0.7515),
      f.at(u - 0.375, d + 0.375, up + 0.7515),
      dull,
      flat(0x3b3632),
    );
    for (let k = 0; k < 5; k++) {
      const [a, c] = [(random() - 0.5) * 0.6, (random() - 0.5) * 0.6];
      const way = random() * 3;
      const [w, l] = [0.012, 0.1 + random() * 0.08];
      const spot = (s: number, r: number): THREE.Vector3 =>
        f.at(
          u + a + s * w * Math.cos(way) - r * l * Math.sin(way),
          d + c + s * w * Math.sin(way) + r * l * Math.cos(way),
          up + 0.753,
        );
      b.quad(spot(-1, -1), spot(1, -1), spot(1, 1), spot(-1, 1), UP, vein);
    }
    const cup = f.at(u + 0.14, d - 0.1, up + 0.75);
    drum(b, cup.x, cup.y, cup.z, 0.045, 0.06, 0.13, 12, flat(0x43b6cc));
    stool(y, u - 0.62, d, up, Math.PI / 2, 0.46, wood);
    stool(y, u + 0.62, d, up, -Math.PI / 2, 0.46, wood);
  }
  const far = f.face("front", d1);
  slab(b, far, -4.4, up + 1.6, -3.2, up + 2.3, 0.07, black);
  picture(far, -3.8, up + 1.95, [1.12, 0.62], match, 0.08);
  picture(far, -1.4, up + 1.55, [0.9, 0.7], evening, 0.03);
}

/** Hurling, on the television. */
const match: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#3f9a3f";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#48a848";
  for (let k = 0; k < 6; k += 2) {
    ctx.fillRect((w * k) / 6, 0, w / 6, h);
  }
  ctx.fillStyle = "#8d98a3";
  ctx.fillRect(0, 0, w, h * 0.22);
  for (let k = 0; k < 14; k++) {
    const [x, y] = [
      w * ((k * 0.37 + 0.08) % 1),
      h * (0.35 + ((k * 0.23) % 0.5)),
    ];
    ctx.fillStyle = k % 2 ? "#d5262c" : "#e9c63a";
    ctx.fillRect(x, y, h * 0.045, h * 0.09);
    ctx.fillStyle = "#e2b48c";
    ctx.fillRect(x + h * 0.008, y - h * 0.035, h * 0.03, h * 0.035);
  }
};

const evening: Draw = (ctx, w, h) => {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#3d3b63");
  sky.addColorStop(0.55, "#d98a5e");
  sky.addColorStop(0.56, "#2f4a5c");
  sky.addColorStop(1, "#16252f");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#f2e6d2";
  for (const x of [0.3, 0.52, 0.71]) {
    ctx.beginPath();
    ctx.moveTo(w * x, h * 0.3);
    ctx.lineTo(w * (x + 0.08), h * 0.6);
    ctx.lineTo(w * x, h * 0.6);
    ctx.fill();
  }
};

/** The three nearer cottages, hung with slate from over the doors. */
function slated(y: Yard): void {
  const {b, f, flat, render, low, random, picture} = y;
  const C = HAMLETS.slated;
  const grey = new Paint(0x6d757a, LAYER.slate);
  f.pitched({
    u0: -C.deep,
    u1: 0,
    d0: C.from,
    d1: C.to,
    eave: C.eave,
    ridge: C.ridge,
    along: "d",
    wall: grey,
    roof: y.roof,
    over: 0.08,
    trim: null,
    deep: -low,
  });
  const face = f.face("right", 0);
  const each = (C.to - C.from) / 3;
  const teal = flat(TEAL);
  const homes = [
    {wall: 0x3a55b4, door: 0.66, light: 0.2, round: true},
    {wall: 0xf0cc45, door: 0.72, light: 0.26, round: false},
    {wall: 0xc7b6da, door: 0.3, light: 0.78, round: false},
  ];
  homes.forEach((h, k) => {
    const [a, c] = [C.from + each * k, C.from + each * (k + 1)];
    slab(b, face, a, low, c, C.hung, 0.06, render(h.wall));
    const on = y.lift(face, 0.06);
    const door = a + each * h.door;
    const half = 0.42;
    if (h.round) {
      const rim = flat(0x7fc2c0);
      arched(b, "round", on, door, 0.02, half, 2.1, 0.03, rim, 0.08);
      arched(b, "round", on, door, 0.02, half, 2.1, 0.02, teal);
      panelled(b, on, door, 0.03, half * 2 - 0.06, 1.6, teal, 3);
    } else {
      slab(
        b,
        on,
        door - half - 0.08,
        0,
        door + half + 0.08,
        2.1,
        0.03,
        flat(0x24716e),
      );
      panelled(b, on, door, 0.03, half * 2, 2, teal, 3);
    }
    sash(b, on, {
      at: a + each * h.light,
      sill: 0.95,
      wide: 0.5,
      tall: 0.72,
      panes: [2, 2],
      frame: teal,
      rim: 0.05,
      stone: teal,
      ledge: true,
    });
    y.lights(face, flat(0xf4f4ef), teal, [[(a + c) / 2, 2.95, 0.85, 1]], {
      panes: [2, 2],
    });
    y.lantern(on, door + (h.door > 0.5 ? -0.62 : 0.62), 1.95);
  });
  // The gutter of the ledge where the slates stop.
  pipe(
    b,
    face.at(C.from, C.hung, 0.12),
    face.at(C.to, C.hung, 0.12),
    0.05,
    y.black,
  );
  // Ivy, real and painted, up the lilac one.
  const last = C.to - each;
  for (const [d, up, r] of [
    [last + 0.2, 2.1, 0.3],
    [last + 0.75, 2.2, 0.26],
    [last + 1.35, 2.16, 0.34],
    [C.to - 0.25, 1.7, 0.3],
    [C.to - 0.2, 0.9, 0.24],
  ]) {
    bunch(b, face.at(d, up, 0.14), [r, r * 0.6, 0.14], random, 0.08);
  }
  picture(
    face,
    C.from + each * 1.5,
    2.2,
    [0.42, 0.16],
    words("#ffffff", [["EXIT", 0.55, 0.8]], "#17824a"),
    0.08,
  );
}

/** The three beyond: purple, orange and lime, with dormers. */
function bright(y: Yard, open: Yard): void {
  const {b, f, flat, render, low, black, lift, picture, random} = y;
  const C = HAMLETS.bright;
  const cuts = [C.from, C.from + 2.5, C.from + 5.6, C.to];
  const purple = render(0xbb58bf);
  const orange = render(0xe45f26);
  const lime = render(0x9ccb30);
  const yellow = flat(0xf2bf22);
  const pink = flat(0xd458b4);
  f.pitched({
    u0: -C.deep,
    u1: 0,
    d0: C.from,
    d1: C.to,
    eave: C.eave,
    ridge: C.ridge,
    along: "d",
    wall: lime,
    roof: y.roof,
    over: 0.12,
    trim: black,
    deep: -low,
  });
  const face = f.face("right", 0);
  [purple, orange, lime].forEach((color, k) =>
    slab(b, face, cuts[k], low, cuts[k + 1], C.eave - 0.02, 0.05, color),
  );
  const on = lift(face, 0.05);
  // Upstairs, each window with a little roof of its own standing up out of the
  // slates.
  for (const [at, skin] of [
    [cuts[0] + 1.25, purple],
    [cuts[1] + 0.85, orange],
    [cuts[1] + 2.3, orange],
  ] as const) {
    const [half, top, peak] = [0.55, 4.55, 5.1];
    slab(b, on, at - half, C.eave - 0.2, at + half, top, 0.02, skin, -0.75);
    b.tri(
      on.at(at - half, top, 0.02),
      on.at(at + half, top, 0.02),
      on.at(at, peak, 0.02),
      on.out,
      skin,
    );
    for (const s of [-1, 1]) {
      const lean = f.back
        .clone()
        .multiplyScalar(s * 0.55)
        .setY(0.6);
      b.quad(
        on.at(at + s * (half + 0.13), top - 0.12, 0.16),
        on.at(at + s * (half + 0.13), top - 0.12, -1.3),
        on.at(at, peak + 0.04, -1.5),
        on.at(at, peak + 0.04, 0.16),
        lean,
        y.slate,
      );
      pipe(
        b,
        on.at(at + s * (half + 0.13), top - 0.14, 0.16),
        on.at(at, peak + 0.02, 0.16),
        0.035,
        black,
      );
    }
    sash(b, on, {
      at,
      sill: 3.35,
      wide: 0.78,
      tall: 1.05,
      panes: [3, 4],
      frame: pink,
      rim: 0.05,
      stone: pink,
    });
    slab(b, on, at - 0.55, 3.2, at + 0.55, 3.32, 0.14, yellow);
  }
  // Down: a lime front under a lean-to of slates.
  {
    const [a, c] = [cuts[0] + 0.1, cuts[1] - 0.1];
    slab(b, on, a, 0, c, 2.35, 0.05, lime);
    const shop = lift(on, 0.05);
    slab(b, shop, a + 1.32, 0, c - 0.12, 2.12, 0.03, flat(0x5d8a1c));
    bar(b, shop, a + 1.4, 0.03, c - 0.2, 2.05, 0.035, flat(0x101312));
    y.lights(shop, flat(0xc8e07a), flat(0x6fa21e), [
      [a + 0.65, 0.85, 0.8, 1.15],
    ]);
    const lean = face.out.clone().multiplyScalar(0.45).setY(0.7);
    open.b.quad(
      on.at(a - 0.15, 2.38, 0.75),
      on.at(c + 0.15, 2.38, 0.75),
      on.at(c + 0.15, 2.85, 0),
      on.at(a - 0.15, 2.85, 0),
      lean,
      y.slate,
    );
    open.b.quad(
      on.at(a - 0.15, 2.36, 0.75),
      on.at(c + 0.15, 2.36, 0.75),
      on.at(c + 0.15, 2.83, 0),
      on.at(a - 0.15, 2.83, 0),
      lean.clone().negate(),
      black,
    );
    pipe(
      open.b,
      on.at(a - 0.15, 2.36, 0.77),
      on.at(c + 0.15, 2.36, 0.77),
      0.045,
      black,
    );
  }
  // The gallery: a small window, and yellow doors with its name over them.
  {
    const a = cuts[1];
    slab(b, on, a + 0.2, 0.75, a + 0.98, 1.82, 0.05, yellow);
    glaze(b, "square", on, a + 0.59, 0.86, 0.3, 0.84, 0.06);
    slab(b, on, a + 0.28, 1.4, a + 0.9, 1.45, 0.08, yellow);
    const [d0, d1] = [a + 1.25, a + 2.95];
    slab(b, on, d0, 0, d1, 2.5, 0.07, yellow);
    for (let k = 0; k < 9; k++) {
      const s = 0.09 + k * 0.23;
      glaze(b, "square", on, d0 + 0.14, s, 0.08, 0.19, 0.08);
    }
    const mid = d0 + 0.98;
    for (const s of [-1, 1]) {
      const at = mid + s * 0.34;
      slab(b, on, at - 0.32, 0.04, at + 0.32, 2.06, 0.1, flat(0xf7cd3a));
      arched(b, "round", on, at, 0.78, 0.2, 1.14, 0.105, flat(0x20262a));
      slab(b, on, at - 0.22, 0.16, at + 0.22, 0.62, 0.115, yellow);
    }
    picture(
      on,
      mid,
      2.28,
      [1.35, 0.26],
      words(
        "#6d2f86",
        [["STONE MAD GALLERY", 0.55, 0.72]],
        null,
        "Impact, sans-serif",
      ),
      0.09,
    );
    for (const u of [d0 - 0.13, d1 + 0.08]) {
      y.lantern(on, u, 2.22, flat(0x6b4a2a));
    }
    picture(on, a + 0.62, 2.72, [0.62, 0.5], butterfly, 0.03);
  }
  // The end one: a window with flowers under it, and a pink door.
  {
    const a = cuts[2];
    y.lights(on, pink, pink, [[a + 0.72, 0.85, 0.78, 1.1]], {panes: [4, 4]});
    y.windowBox(on, a + 0.72, 0.72, 0.85);
    slab(b, on, C.to - 0.98, 0, C.to - 0.08, 2.15, 0.05, flat(0xa83b90));
    panelled(b, on, C.to - 0.53, 0.03, 0.76, 2.03, pink, 3);
    picture(on, a + 0.75, 2.95, [0.95, 0.95], stoneMad, 0.04);
    pipe(b, on.at(a + 1.33, 0, 0.05), on.at(a + 1.33, 3.9, 0.05), 0.045, lime);
  }
  // Blinds let out over the way through, on their two arms.
  const cloth = flat(0xd9d2bd);
  awning(open.b, on, cuts[1] + 1, cuts[2] - 0.05, 3, 1.7, 0.3, 0.16, cloth);
  for (let k = 0; k < 4; k++) {
    const p = on.at(cuts[1] + 0.2 + k * 1.2, 0, 0.5);
    if (k !== 1 && k !== 2) {
      pot(b, p, 0.36, flat(0x3a3d40), random);
    }
  }
}

const butterfly: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  for (const [x, y, rx, ry, turn, color] of [
    [0.29, 0.34, 0.24, 0.27, 0.5, "#1f86c0"],
    [0.71, 0.34, 0.24, 0.27, -0.5, "#1f86c0"],
    [0.35, 0.7, 0.16, 0.22, -0.4, "#2fa9d6"],
    [0.65, 0.7, 0.16, 0.22, 0.4, "#2fa9d6"],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(w * x, h * y, w * rx, h * ry, turn, 0, 7);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = h * 0.04;
    ctx.strokeStyle = "#16181c";
    ctx.stroke();
  }
  ctx.fillStyle = "#16181c";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.52, w * 0.035, h * 0.3, 0, 0, 7);
  ctx.fill();
};

const stoneMad: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * 0.48, 0, 7);
  ctx.fillStyle = "#35aebd";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * 0.41, 0, 7);
  ctx.fillStyle = "#5b2a78";
  ctx.fill();
  ctx.fillStyle = "#e0559f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${h * 0.26}px Impact, sans-serif`;
  ctx.fillText("STONE", w / 2, h * 0.38, h * 0.66);
  ctx.fillText("MAD", w / 2, h * 0.64, h * 0.6);
};

function gate(y: Yard): void {
  const {b, f, flat, render, low, black, picture, lift} = y;
  const H = HAMLETS;
  const slate = render(0x40586a);
  const pink = flat(PINK);
  const street = f.face("front", 0);
  H.piers.forEach(([u0, u1], k) => {
    wall(y, [u0, u1], [-0.05, 0.6], [low, H.pier], slate);
    f.box(
      (u0 + u1) / 2,
      0.27,
      H.pier,
      u1 - u0 + 0.16,
      0.82,
      0.12,
      flat(0x2d3a44),
    );
    slab(b, lift(street, 0.05), u0, low, u1, 0.5, 0.03, black);
    y.lantern(lift(street, 0.05), (u0 + u1) / 2, 1.75, flat(0xc9c2ae));
    // The side towards the way in is pink.
    const way = k === 0 ? f.face("right", u1) : f.face("left", u0);
    slab(b, way, -0.05, 0, 0.6, H.pier, 0.04, pink);
    slab(b, way, -0.09, 0, 0.02, H.pier, 0.07, pink);
  });
  // The two leaves of it, standing open.
  const [left, right] = [H.piers[0][1] + 0.12, H.piers[1][0] - 0.12];
  for (const u of [left, right]) {
    const at = (d: number, up: number): THREE.Vector3 => f.at(u, d, up);
    const topAt = (d: number): number => 2.45 - 0.55 * ((d - 0.6) / 1.25) ** 2;
    for (let k = 0; k <= 11; k++) {
      const d = 0.62 + (k * 1.22) / 11;
      pipe(b, at(d, 0.06), at(d, topAt(d)), 0.013, black);
      drum(
        b,
        at(d, 0).x,
        f.foot + topAt(d),
        at(d, 0).z,
        0.025,
        0,
        0.09,
        6,
        black,
      );
    }
    for (const up of [0.12, 1.15, 1.75]) {
      pipe(b, at(0.62, up), at(1.84, up), 0.02, black);
    }
    stops(y, [u - 0.04, u + 0.04], [0.6, 1.85], 2.4);
  }
  // What there is to eat, on a board as big as the gate, square to the street.
  picture(f.face("front", 0.75), 1.3, 1.12, [0.98, 1.85], menu, 0);
  f.box(1.3, 0.8, 0.12, 1.02, 0.05, 1.96, flat(NAVY));
  stops(y, [0.79, 1.81], [0.74, 0.85], 2.05);

  // Brick to sit the railings on, a plaque, and what is on, over them.
  const brick = new Paint(0x9a5b43, LAYER.brick);
  const [u0, u1] = [H.piers[1][1], H.side];
  wall(y, [u0, u1], [-0.02, 0.26], [low, 0.78], brick, false);
  f.box((u0 + u1) / 2, 0.12, 0.78, u1 - u0, 0.36, 0.08, flat(0x2f4454));
  stops(y, [u0, u1], [-0.02, 0.26], 2.25);
  picture(street, (u0 + u1) / 2, 0.42, [1.95, 0.5], plaque, 0.05);
  for (let k = 0; k <= 15; k++) {
    const u = u0 + 0.08 + ((u1 - u0 - 0.16) * k) / 15;
    pipe(b, f.at(u, 0.12, 0.84), f.at(u, 0.12, 2.12), 0.012, black);
    const p = f.at(u, 0.12, 2.12);
    drum(b, p.x, p.y, p.z, 0.028, 0, 0.12, 6, black);
  }
  for (const up of [0.95, 1.95]) {
    pipe(b, f.at(u0, 0.12, up), f.at(u1, 0.12, up), 0.018, black);
  }
  picture(street, (u0 + u1) / 2 - 0.05, 1.47, [1.8, 0.92], jazz, -0.2);
  picture(street, u1 - 0.62, 1.45, [0.5, 0.75], poster("#eeeae2", ""), -0.05);

  // Over the way in.
  picture(street, 1.95, 3.42, [2.1, 0.78], voted, 0.1);
  for (const u of [0.95, 2.95]) {
    pipe(b, f.at(u, -0.04, 2.9), f.at(u, -0.04, 3.82), 0.022, flat(STEEL));
  }
  const box = (H.piers[1][0] + H.piers[1][1]) / 2;
  f.box(box, 0.25, H.pier + 0.12, 0.16, 0.95, 1, flat(0xd8dadb));
  for (const way of ["left", "right"] as const) {
    const at = way === "left" ? box - 0.08 : box + 0.08;
    picture(
      f.face(way, at),
      0.25,
      H.pier + 0.62,
      [0.86, 0.88],
      lightBox,
      0.012,
    );
  }
}

const voted: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#cf3a86";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fbf3e6";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.2}px Arial, sans-serif`;
  ctx.fillText("VOTED CORK'S BEST", w / 2, h * 0.3, w * 0.88);
  ctx.fillText("GASTRO PUB", w / 2, h * 0.55, w * 0.6);
  ctx.fillStyle = "#e0b848";
  ctx.beginPath();
  ctx.arc(w * 0.32, h * 0.77, h * 0.12, 0, 7);
  ctx.fill();
  wings(ctx, w * 0.66, h * 0.76, h * 0.34, "#fbf3e6");
};

/** A pair of wings, as they are up on the brick by the bar as well. */
function wings(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      ctx.save();
      ctx.translate(x + s * size * (0.16 + k * 0.1), y - size * 0.12);
      ctx.rotate(-s * (0.15 + k * 0.17));
      ctx.beginPath();
      const long = size * (0.24 + k * 0.045);
      ctx.ellipse(0, long * 0.55, size * 0.055, long, 0, 0, 7);
      ctx.fill();
      ctx.restore();
    }
  }
}

const lightBox: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#f7ead2";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#26282c";
  ctx.textAlign = "center";
  ctx.font = `italic ${h * 0.34}px ${SCRIPT}`;
  ctx.fillText("Hamlets", w / 2, h * 0.52, w * 0.84);
  ctx.font = `${h * 0.09}px Arial, sans-serif`;
  ctx.fillText("BAR & KITCHEN", w / 2, h * 0.7, w * 0.7);
};

const plaque: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#24476c";
  ctx.beginPath();
  ctx.roundRect(0, h * 0.1, w, h * 0.8, h * 0.16);
  ctx.rect(w * 0.06, 0, w * 0.88, h);
  ctx.fill();
  ctx.fillStyle = "#f0ead8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [text, y, size] of [
    ["PURVEYORS OF", 0.17, 0.17],
    ["GREAT FOOD · CRAFT BEERS", 0.4, 0.21],
    ["DIVINE COFFEE", 0.62, 0.18],
    ["FABULOUS COCKTAILS", 0.83, 0.19],
  ] as const) {
    ctx.font = `bold ${h * size}px Georgia, serif`;
    ctx.fillText(text, w / 2, h * y, w * 0.86);
  }
};

const jazz: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#1d2342";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#e6a53a";
  ctx.beginPath();
  ctx.ellipse(w * 0.2, h * 0.8, w * 0.14, h * 0.16, -0.4, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#c2407c";
  ctx.beginPath();
  ctx.ellipse(w * 0.86, h * 0.3, w * 0.1, h * 0.2, 0.5, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#f3eee0";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.33}px Georgia, serif`;
  ctx.fillText("CORK JAZZ", w / 2, h * 0.52, w * 0.86);
  ctx.font = `${h * 0.12}px Georgia, serif`;
  ctx.fillText("LIVE MUSIC ALL WEEKEND", w / 2, h * 0.7, w * 0.7);
};

const menu: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#1c2b4c";
  ctx.fillRect(0, 0, w, h);
  wings(ctx, w / 2, h * 0.08, h * 0.12, "#e6a53a");
  ctx.fillStyle = "#f3eee0";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.055}px Georgia, serif`;
  ctx.fillText("HAMLETS", w / 2, h * 0.19, w * 0.8);
  ctx.font = `bold ${h * 0.026}px Arial, sans-serif`;
  ["BURGERS", "PIZZA", "TACOS", "FISH & CHIPS", "WINGS", "PUDDING"].forEach(
    (name, k) => {
      const [x, y] = [w * (k % 2 ? 0.73 : 0.27), h * (0.28 + (k >> 1) * 0.22)];
      ctx.fillStyle = "#e6a53a";
      ctx.fillText(name, x, y);
      ctx.fillStyle = "#cfd3dc";
      for (let r = 0; r < 6; r++) {
        const long = w * (0.24 + 0.1 * Math.sin(k * 3 + r * 2.1));
        ctx.fillRect(x - long / 2, y + h * (0.02 + r * 0.024), long, h * 0.007);
      }
    },
  );
};

/** A roof of dark cloth on pale ribs, that can be drawn back: ribs along the
 *  yard or across it. It is gone under. */
function canopy(
  y: Yard,
  us: Span,
  ds: Span,
  highAt: (u: number) => number,
  across: boolean,
): void {
  const {b, f, flat} = y;
  const pale = flat(0xc9cdcf);
  const cloth = flat(0x2c2f35);
  const lean = f.right
    .clone()
    .multiplyScalar(-(highAt(us[1]) - highAt(us[0])) / (us[1] - us[0]))
    .setY(1);
  for (const [up, n, color] of [
    [0.04, lean, cloth],
    [0.02, lean.clone().negate(), cloth],
  ] as const) {
    b.quad(
      f.at(us[0], ds[0], highAt(us[0]) + up),
      f.at(us[1], ds[0], highAt(us[1]) + up),
      f.at(us[1], ds[1], highAt(us[1]) + up),
      f.at(us[0], ds[1], highAt(us[0]) + up),
      n,
      color,
    );
  }
  if (across) {
    const n = Math.round((ds[1] - ds[0]) / 0.5);
    for (let k = 0; k <= n; k++) {
      const d = ds[0] + ((ds[1] - ds[0]) * k) / n;
      pipe(
        b,
        f.at(us[0], d, highAt(us[0])),
        f.at(us[1], d, highAt(us[1])),
        0.03,
        pale,
      );
    }
  } else {
    const n = Math.round((us[1] - us[0]) / 0.45);
    for (let k = 0; k <= n; k++) {
      const u = us[0] + ((us[1] - us[0]) * k) / n;
      pipe(b, f.at(u, ds[0], highAt(u)), f.at(u, ds[1], highAt(u)), 0.03, pale);
    }
  }
  const origin = f.at(0, 0, 0);
  solids.add(
    [
      f.at(us[0], ds[0], 0),
      f.at(us[1], ds[0], 0),
      f.at(us[1], ds[1], 0),
      f.at(us[0], ds[1], 0),
    ],
    (x, z) =>
      f.foot +
      0.05 +
      highAt((x - origin.x) * f.right.x + (z - origin.z) * f.right.z),
    0.12,
  );
}

/** Bulbs on a wire, hanging in a curve between two places. */
function bulbs(
  {b, flat, black}: Yard,
  p: THREE.Vector3,
  q: THREE.Vector3,
  sag: number,
): void {
  const n = Math.max(3, Math.round(p.distanceTo(q) / 0.55));
  const on = (t: number): THREE.Vector3 => {
    const at = p.clone().lerp(q, t);
    at.y -= sag * 4 * t * (1 - t);
    return at;
  };
  for (let k = 0; k < n; k++) {
    pipe(b, on(k / n), on((k + 1) / n), 0.008, black);
    const at = on((k + 0.5) / n);
    drum(b, at.x, at.y - 0.07, at.z, 0.018, 0.018, 0.05, 6, black);
    drum(b, at.x, at.y - 0.15, at.z, 0.02, 0.036, 0.08, 8, flat(0xffe9b0));
  }
}

function slats(y: Yard): void {
  const {b, f, flat} = y;
  const H = HAMLETS;
  const S = H.slats;
  const [near, far] = S.high;
  const at = (u: number): number => near + ((far - near) * u) / H.side;
  canopy(y, [0.02, H.side - 0.02], [S.from, S.to], at, false);
  const pale = flat(0xc9cdcf);
  for (const d of [S.from, S.to]) {
    const [p, q] = [f.at(0, d, at(0)), f.at(H.side, d, at(H.side))];
    pipe(b, p, q, 0.07, pale);
  }
  for (const u of [3.9, H.side - 0.12]) {
    f.box(u, S.to, 0, 0.13, 0.13, at(u), flat(STEEL));
    stops(y, [u - 0.07, u + 0.07], [S.to - 0.07, S.to + 0.07], at(u));
  }
  bulbs(y, f.at(0.5, 0.4, 2.85), f.at(1.1, 6.4, 2.85), 0.15);
  bulbs(y, f.at(3.6, 0.6, 3.1), f.at(3.4, 6.4, 3.1), 0.15);
  // And in the open, from the cottages over to the garden.
  bulbs(y, f.at(0.1, 7.6, 4.1), f.at(6, 9.8, 3.6), 0.5);
  bulbs(y, f.at(0.1, 12.6, 4.1), f.at(4.3, 10.4, 2.9), 0.4);
}

/** The bar that was a boat, along the barber's wall. */
function boat(y: Yard): void {
  const {b, f, flat, black, white, picture} = y;
  const B = HAMLETS.boat;
  const wood = new Paint(0x9a5a2a, LAYER.planks);
  const shine = new Paint(0xb8702f, LAYER.planks);
  const n = 24;
  const long = B.to - B.from;
  /** How far out its side is, so far along it and up it. */
  const half = (t: number, up: number): number =>
    B.half *
    Math.max(0, 1 - Math.abs(2 * t - 1) ** 3) ** 0.6 *
    (0.42 + 0.58 * Math.sin((up * Math.PI) / 2));
  const spot = (t: number, up: number, s: number): THREE.Vector3 => {
    const rake = (2 * t - 1) * 0.22 * (up - 1);
    const sheer = 0.1 * (2 * t - 1) ** 2;
    return f.at(
      B.at + s * half(t, up),
      B.from + long * t + rake,
      0.28 + (B.high - 0.28 + sheer) * up,
    );
  };
  const rows = [0, 0.25, 0.5, 0.75, 1];
  for (let k = 0; k < n; k++) {
    const [t0, t1] = [k / n, (k + 1) / n];
    for (const s of [-1, 1]) {
      const out = f.right.clone().multiplyScalar(s).setY(-0.35);
      for (let r = 0; r + 1 < rows.length; r++) {
        b.quad(
          spot(t0, rows[r], s),
          spot(t1, rows[r], s),
          spot(t1, rows[r + 1], s),
          spot(t0, rows[r + 1], s),
          out,
          r === 3 ? shine : wood,
        );
      }
      for (const r of [1, 2, 3]) {
        const lift = f.right.clone().multiplyScalar(s * 0.008);
        pipe(
          b,
          spot(t0, rows[r], s).add(lift),
          spot(t1, rows[r], s).add(lift),
          0.008,
          flat(0x4f2c13),
        );
      }
      pipe(b, spot(t0, 1, s), spot(t1, 1, s), 0.035, shine);
    }
    b.quad(
      spot(t0, 1, -1),
      spot(t0, 1, 1),
      spot(t1, 1, 1),
      spot(t1, 1, -1),
      UP,
      shine,
    );
  }
  for (const t of [0.22, 0.5, 0.78]) {
    f.box(B.at, B.from + long * t, 0, 0.5, 0.12, 0.4, black);
  }
  stops(
    y,
    [B.at - B.half, B.at + B.half],
    [B.from + 0.25, B.to - 0.25],
    B.high,
  );
  const metal = flat(0xd9dcde);
  for (let k = 0; k < 6; k++) {
    stool(
      y,
      B.at - B.half - 0.3,
      B.from + 0.95 + k * 0.9,
      0,
      Math.PI / 2,
      0.74,
      metal,
      flat(0x2b2d31),
    );
  }
  // The barber's wall behind it, with a hatch to serve from.
  const side = f.face("left", HAMLETS.side + 0.06);
  bar(b, side, 0.3, 0, 9.95, 3.2, 0.02, y.render(0xe4e6e6));
  y.lights(side, white, white, [[4.6, 1.2, 1.5, 0.95]], {panes: [2, 1]});
  slab(b, side, 5.7, 0, 6.55, 2.05, 0.05, white);
  picture(side, 2.4, 1.75, [1.5, 1.3], company, 0.03);
  slab(b, side, 1, 2.6, 8.8, 2.72, 0.3, black);
}

/** Wicker, or as good as: for a table out in the garden. */
function chair(
  y: Yard,
  u: number,
  d: number,
  way: number,
  color: THREE.Color,
  open: boolean,
): void {
  const {b, f} = y;
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const at = (a: number, up: number, o: number): THREE.Vector3 =>
    f.at(u + a * c + o * s, d - a * s + o * c, up);
  const right = at(1, 0, 0).sub(at(0, 0, 0));
  seats.add(at(0, 0.46, 0), at(0, 0, 1).sub(at(0, 0, 0)), 0.4).tucked = true;
  const seat = at(0, 0.4, 0);
  b.box(seat.x, seat.y, seat.z, right.x, right.z, 0.44, 0.44, 0.05, color);
  for (const [a, o] of [
    [-0.19, 0.19],
    [0.19, 0.19],
    [-0.19, -0.19],
    [0.19, -0.19],
  ]) {
    pipe(b, at(a, 0, o * 1.1), at(a, 0.41, o), 0.018, color);
  }
  if (open) {
    // Rings of yellow plastic, as if it had been blown in bubbles.
    for (let row = 0; row < 2; row++) {
      for (let k = -1; k <= 1; k++) {
        const ring = (j: number): THREE.Vector3 => {
          const a = (j / 7) * Math.PI * 2;
          return at(
            k * 0.145 + 0.075 * Math.cos(a),
            0.54 + row * 0.15 + 0.08 * Math.sin(a),
            -0.21 + Math.abs(k) * 0.05,
          );
        };
        for (let j = 0; j < 7; j++) {
          pipe(b, ring(j), ring(j + 1), 0.012, color);
        }
      }
    }
    return;
  }
  const rest = at(0, 0.45, -0.21);
  b.box(rest.x, rest.y, rest.z, right.x, right.z, 0.44, 0.04, 0.44, color);
}

/** The pink bar, and the tables in front of it, under a frame that is half
 *  roofed. */
function garden(y: Yard): void {
  const {b, f, flat, black, white, picture, random, low} = y;
  const G = HAMLETS.garden;
  const steel = flat(STEEL);
  const [u0, u1, d0, d1] = [G.near, G.far, G.from, G.to];
  const thick = 0.16;
  for (const u of [u0, G.shut, u1]) {
    for (const d of [d0 + 0.1, d1]) {
      f.box(u, d, 0, thick, thick, G.high, steel);
      stops(y, [u - 0.08, u + 0.08], [d - 0.08, d + 0.08], G.high);
    }
    f.box(u, (d0 + d1) / 2, G.high, thick, d1 - d0 + 0.1, 0.2, steel);
  }
  for (const d of [d0 + 0.1, d1]) {
    f.box((u0 + u1) / 2, d, G.high, u1 - u0, thick, 0.2, steel);
  }
  canopy(y, [G.shut, u1], [d0, d1], () => G.high + 0.24, true);
  // What is drawn back of it, folded up against the beam.
  for (let k = 0; k < 5; k++) {
    f.box(
      G.shut - 0.16 - k * 0.1,
      (d0 + d1) / 2,
      G.high + 0.12,
      0.05,
      d1 - d0 - 0.3,
      0.2,
      flat(0x2c2f35),
    );
  }

  // Brick on the right, with the wings on it, and behind the bar.
  const brick = new Paint(0xa4684b, LAYER.brick);
  const right = f.face("back", d0);
  wall(
    y,
    [HAMLETS.side + 0.35, u1 + 0.1],
    [d0 - 0.18, d0],
    [low, G.high + 0.2],
    brick,
  );
  wall(y, [u1 - 0.02, u1 + 0.14], [d0, d1], [low, G.high + 0.2], brick);
  picture(
    right,
    9.2,
    1.72,
    [1.9, 0.95],
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      wings(ctx, w / 2, h * 0.36, h * 1.05, "#f2efe6");
      ctx.fillStyle = "#2a1220";
      ctx.fillRect(w * 0.4, h * 0.2, w * 0.2, h * 0.2);
      ctx.fillStyle = "#ff62b2";
      ctx.textAlign = "center";
      ctx.font = `italic bold ${h * 0.15}px ${SCRIPT}`;
      ctx.fillText("Hamlets", w / 2, h * 0.35, w * 0.18);
    },
    0.03,
  );
  slab(b, right, 7.15, 1.7, 8.25, 2.36, 0.08, black);
  picture(right, 7.7, 2.03, [1.02, 0.58], match, 0.09);

  const bar0 = 10.35;
  const [e0, e1] = [d0 + 0.75, d1 - 0.75];
  const pink = flat(0xc9266b);
  const front = f.face("left", bar0);
  block(b, f, [bar0, bar0 + 0.55], [e0, e1], [0, 1.02], pink);
  for (let k = 0; k * 0.62 < e1 - e0 - 0.3; k++) {
    const a = e0 + 0.08 + k * 0.62;
    const c = Math.min(a + 0.54, e1 - 0.06);
    slab(b, front, a, 0.12, c, 0.9, 0.025, flat(0xdc3c80));
    slab(b, front, a + 0.07, 0.19, c - 0.07, 0.83, 0.03, pink);
  }
  f.box(
    bar0 + 0.24,
    (e0 + e1) / 2,
    1.02,
    0.78,
    e1 - e0 + 0.16,
    0.06,
    new Paint(0xc99a62, LAYER.planks),
  );
  stops(y, [bar0, bar0 + 0.55], [e0, e1], 1.08);
  for (let k = 0; k < 6; k++) {
    const p = f.at(bar0 + 0.3, e0 + 1.5 + k * 0.18, 1.08);
    drum(b, p.x, p.y, p.z, 0.02, 0.02, 0.24, 8, flat(0xd8dade));
    drum(
      b,
      p.x,
      p.y + 0.24,
      p.z,
      0.045,
      0.045,
      0.12,
      10,
      k % 2 ? white : flat(0xd9a63a),
    );
  }
  // The cupboard with its doors folded back, and COCKTAILS over it.
  const back = f.face("left", u1 - 0.02);
  const mid = (e0 + e1) / 2;
  slab(b, back, mid - 1.7, 0.95, mid + 1.7, 2.45, 0.12, flat(0x2f353b));
  bar(b, back, mid - 0.75, 1.1, mid + 0.75, 2.05, 0.125, flat(0x8a8f92));
  for (const up of [1.12, 1.45, 1.78]) {
    slab(b, back, mid - 0.75, up - 0.03, mid + 0.75, up, 0.26, flat(0xc99a62));
    for (let k = 0; k < 11; k++) {
      const p = back.at(mid - 0.66 + k * 0.132, up, 0.19);
      const tint = [0x2f6b34, 0x9a5a1e, 0xd9dde0, 0xb8322e, 0x2d5d8c][
        Math.floor(random() * 5)
      ];
      drum(b, p.x, p.y, p.z, 0.03, 0.03, 0.17, 7, flat(tint));
      drum(b, p.x, p.y + 0.17, p.z, 0.024, 0.01, 0.07, 7, flat(tint));
    }
  }
  picture(
    back,
    mid,
    2.25,
    [3.2, 0.3],
    (ctx, w, h) => {
      ctx.fillStyle = "#20252a";
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [text, x, size, ink] of [
        ["COCKTAILS", 0.5, 0.72, "#f4efe2"],
        ["BEERS", 0.1, 0.4, "#6cc0dd"],
        ["CIDER", 0.24, 0.4, "#e2559e"],
        ["WINES", 0.76, 0.4, "#e8b43c"],
        ["SMOOTHIES", 0.91, 0.4, "#8fce5a"],
      ] as const) {
        ctx.fillStyle = ink;
        ctx.font = `bold ${h * size}px Arial, sans-serif`;
        ctx.fillText(text, w * x, h * 0.54, w * 0.28);
      }
    },
    0.14,
  );

  // Glass down the far side, with posters in it.
  for (const [a, c] of [
    [G.shut + 0.1, 9],
    [9.1, 10.2],
  ]) {
    const [p, q] = [f.at(a, d1, 0), f.at(c, d1, 0)];
    for (const [face, s] of [
      [f.face("front", d1), 1],
      [f.face("back", d1), 1],
    ] as const) {
      slab(b, face, a, 0, c, 0.9, 0.03 * s, flat(0x6d8794));
      picture(
        face,
        (a + c) / 2,
        1.5,
        [c - a - 0.1, 1.15],
        poster(a < 8 ? "#c42a78" : "#5a8fb0", "GOOD TIMES"),
        0.02,
      );
    }
    pipe(
      b,
      p.clone().setY(f.foot + 2.1),
      q.clone().setY(f.foot + 2.1),
      0.03,
      steel,
    );
    stops(y, [a, c], [d1 - 0.03, d1 + 0.03], 2.1);
  }

  // Tables: some with wicker round them and some with yellow.
  const slatted = new Paint(0xb79a6c, LAYER.planks);
  const wicker = flat(0x4c4642);
  const sun = flat(0xf0c419);
  for (const [u, d, yellow] of [
    [5.4, 11.8, false],
    [5.5, 14.9, true],
    [7.4, 13.3, false],
    [8.9, 11.7, true],
    [8.9, 14.9, false],
  ] as const) {
    f.box(u, d, 0.7, 0.8, 0.8, 0.035, slatted);
    for (const s of [-1, 1]) {
      pipe(
        b,
        f.at(u - 0.3, d + s * 0.3, 0),
        f.at(u + 0.3, d + s * 0.3, 0.7),
        0.018,
        black,
      );
      pipe(
        b,
        f.at(u + 0.3, d + s * 0.3, 0),
        f.at(u - 0.3, d + s * 0.3, 0.7),
        0.018,
        black,
      );
    }
    const p = f.at(u, d, 0.735);
    drum(b, p.x, p.y, p.z, 0.05, 0.06, 0.1, 12, flat(0xc9382f));
    for (const k of [0, 1, 2, 3]) {
      const way = (k * Math.PI) / 2;
      chair(
        y,
        u - Math.sin(way) * 0.66,
        d - Math.cos(way) * 0.66,
        way,
        yellow ? sun : wicker,
        yellow,
      );
    }
  }
  // Heaters along the beams, and bulbs.
  for (const d of [12.2, 14.7]) {
    f.box(G.shut + 0.1, d, G.high - 0.16, 0.16, 1, 0.08, steel);
  }
  for (const d of [d0 + 0.6, d1 - 0.6]) {
    bulbs(y, f.at(G.shut, d, 2.72), f.at(u1 - 0.2, d, 2.72), 0.14);
  }
}

/** Something rounded: rings of it from the bottom to the top. */
function blob(
  {b}: Yard,
  at: THREE.Vector3,
  r: readonly [number, number, number],
  turn: THREE.Quaternion,
  color: THREE.Color,
): void {
  const [across, up] = [16, 10];
  const spot = (i: number, j: number): [THREE.Vector3, THREE.Vector3] => {
    const a = (i / across) * Math.PI * 2;
    const h = (j / up - 0.5) * Math.PI;
    const n = new THREE.Vector3(
      Math.cos(h) * Math.cos(a),
      Math.sin(h),
      Math.cos(h) * Math.sin(a),
    );
    const p = n.clone().multiply(new THREE.Vector3(...r));
    n.divide(new THREE.Vector3(...r)).normalize();
    return [p.applyQuaternion(turn).add(at), n.applyQuaternion(turn)];
  };
  for (let j = 0; j < up; j++) {
    for (let i = 0; i < across; i++) {
      const [p, pn] = spot(i, j);
      const [q, qn] = spot(i + 1, j);
      const [r, rn] = spot(i + 1, j + 1);
      const [t, tn] = spot(i, j + 1);
      b.smooth(p, q, r, pn, qn, rn, color);
      b.smooth(p, r, t, pn, rn, tn, color);
    }
  }
}

/** Sits against the old wall at the end, twice the height of anybody. */
function bear(y: Yard, u: number, d: number, way: number): void {
  const {f, flat} = y;
  const fur = flat(0xf1eee4);
  const shade = flat(0xdcd6c8);
  const dark = flat(0x1d1b1a);
  const base = f.at(u, d, 0);
  const facing = f.back
    .clone()
    .multiplyScalar(Math.cos(way))
    .addScaledVector(f.right, Math.sin(way));
  const spin = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    Math.atan2(facing.x, facing.z),
  );
  const part = (
    p: readonly [number, number, number],
    r: readonly [number, number, number],
    lean: readonly [number, number, number] = [0, 0, 0],
    color = fur,
  ): void =>
    blob(
      y,
      new THREE.Vector3(...p).applyQuaternion(spin).add(base),
      r,
      spin
        .clone()
        .multiply(
          new THREE.Quaternion().setFromEuler(new THREE.Euler(...lean)),
        ),
      color,
    );
  part([0, 0.62, 0], [0.7, 0.68, 0.62]);
  part([0, 1.15, -0.05], [0.58, 0.68, 0.5]);
  part([0, 1.72, 0], [0.36, 0.42, 0.34]);
  part([0, 2.08, 0.06], [0.28, 0.26, 0.3]);
  part([0, 2.03, 0.34], [0.14, 0.12, 0.2]);
  part([0, 2.08, 0.53], [0.055, 0.045, 0.04], [0, 0, 0], dark);
  for (const s of [-1, 1]) {
    part([s * 0.21, 2.3, 0], [0.085, 0.09, 0.05]);
    part([s * 0.11, 2.14, 0.31], [0.028, 0.032, 0.02], [0, 0, 0], dark);
    part([s * 0.56, 1.1, 0.14], [0.17, 0.56, 0.2], [-0.25, 0, s * 0.18]);
    part([s * 0.52, 0.66, 0.42], [0.15, 0.15, 0.22]);
    part([s * 0.46, 0.27, 0.62], [0.26, 0.25, 0.6], [0, s * 0.3, 0]);
    part([s * 0.62, 0.3, 1.2], [0.19, 0.27, 0.13], [0, s * 0.3, 0]);
    part([s * 0.64, 0.3, 1.31], [0.1, 0.13, 0.04], [0, s * 0.3, 0], shade);
  }
  solids.add(
    [
      [-0.65, -0.55],
      [0.65, -0.55],
      [0.7, 1.2],
      [-0.7, 1.2],
    ].map(([a, o]) =>
      new THREE.Vector3(a, 0, o).applyQuaternion(spin).add(base),
    ),
    f.foot + 2.2,
  );
}

/** The far end: painted bricks, an old wall with ivy on it, and the deck. */
function end(y: Yard): void {
  const {b, f, flat, black, low, random, picture} = y;
  const {long, wide} = HAMLETS;
  // Every brick another colour, one by one.
  const colours = [
    0xd9423a, 0xf2f0ea, 0x3f8fc4, 0xf0c12f, 0x6aa84a, 0xe07aa8, 0xf2f0ea,
    0x4b4f57, 0xe9822d, 0xdfe3e4,
  ];
  wall(y, [-0.2, 3.9], [long - 0.25, long], [low, 2.3], flat(0xe9e6df));
  const face = f.face("front", long - 0.25);
  for (let row = 0; row < 15; row++) {
    for (let u = -0.2 + (row % 2) * -0.13; u < 3.9; u += 0.27) {
      const [a, c] = [Math.max(-0.2, u + 0.01), Math.min(3.9, u + 0.26)];
      if (c - a > 0.04) {
        const tint = flat(colours[Math.floor(random() * colours.length)]);
        bar(
          b,
          face,
          a,
          row * 0.153 + 0.01,
          c,
          row * 0.153 + 0.143,
          0.006,
          tint,
        );
      }
    }
  }
  slab(b, face, 0.5, 0.05, 2.5, 2.1, 0.05, black);
  picture(
    face,
    1.5,
    1.3,
    [1.7, 0.75],
    words("#f3efe4", [["Hamlets", 0.5, 0.75]], null, SCRIPT),
    0.07,
  );
  // Between that and the last of the cottages.
  wall(
    y,
    [-0.25, 0],
    [HAMLETS.bright.to, long],
    [low, 2.3],
    new Paint(0xcfcabb, LAYER.stone),
  );

  const old = new Paint(0xd8d2c2, LAYER.stone);
  for (const [u0, u1, top] of [
    [3.9, 4.7, 2.7],
    [4.7, 5.9, 2.2],
    [5.9, 6.6, 2.5],
  ]) {
    wall(y, [u0, u1], [long - 0.45, long], [low, top], old);
    for (let u = u0 + 0.2; u < u1; u += 0.42) {
      const p = f.at(u, long - 0.3, top + 0.05);
      bunch(b, p, [0.36, 0.3, 0.32], random, 0.05);
    }
  }
  for (let k = 0; k < 6; k++) {
    const p = f.at(4 + k * 0.45, long - 0.55, 1.5 + random() * 0.8);
    bunch(b, p, [0.26, 0.34, 0.14], random, 0.04);
  }
  bear(y, 5.15, long - 1.25, Math.PI + 0.25);

  // Boards, painted the blue of everything here, round the deck.
  const paint = new Paint(0x5d7488, LAYER.boards);
  wall(y, [6.6, wide], [long - 0.08, long], [low, 1.75], paint);
  wall(
    y,
    [wide - 0.08, wide],
    [HAMLETS.garden.to + 0.15, long],
    [low, 1.75],
    paint,
  );
  const p = f.at(wide - 0.75, long - 0.75, 0);
  drum(b, p.x, p.y, p.z, 0.29, 0.29, 0.88, 22, flat(0x23385c));
  for (const up of [0.02, 0.29, 0.58, 0.85]) {
    drum(b, p.x, p.y + up, p.z, 0.305, 0.305, 0.03, 22, flat(0x2f4a78));
  }
  for (const [u, d] of [
    [8.2, 18.3],
    [10.7, 18.3],
    [9.4, 20.6],
  ]) {
    const q = f.at(u, d, 0);
    drum(b, q.x, q.y, q.z, 0.25, 0.23, 0.03, 16, black);
    drum(b, q.x, q.y + 0.03, q.z, 0.035, 0.035, 0.68, 8, black);
    drum(b, q.x, q.y + 0.71, q.z, 0.4, 0.4, 0.035, 24, flat(0x5b4a40));
    for (const k of [0, 1, 2]) {
      const way = 0.5 + (k * Math.PI * 2) / 3;
      chair(
        y,
        u - Math.sin(way) * 0.68,
        d - Math.cos(way) * 0.68,
        way,
        flat(0x5f6d79),
        false,
      );
    }
  }
  for (const [u, d] of [
    [7.1, long - 0.6],
    [wide - 0.6, 17.2],
    [4.4, 17],
  ]) {
    pot(b, f.at(u, d, 0), 0.5, flat(0x35383c), random);
  }
}

/** A table with its two benches all in one. `d` is the way the boards run. */
function picnic(y: Yard, u: number, d: number, color: THREE.Color): void {
  const {b, f, random} = y;
  const long = 1.5;
  for (let k = 0; k < 5; k++) {
    f.box(
      u - 0.3 + k * 0.15,
      d,
      0.7,
      0.138,
      long,
      0.035,
      vary(color, random, 0.05),
    );
  }
  for (const s of [-1, 1]) {
    for (const k of [0, 1]) {
      f.box(
        u + s * (0.6 + k * 0.14),
        d,
        0.42,
        0.13,
        long,
        0.035,
        vary(color, random, 0.05),
      );
    }
    seats.add(
      f.at(u + s * 0.67, d, 0.46),
      f.right.clone().multiplyScalar(-s),
      long,
    ).tucked = true;
    const e = d + s * (long / 2 - 0.28);
    for (const t of [-1, 1]) {
      const [foot, head] = [
        f.at(u + t * 0.62, e, 0),
        f.at(u + t * 0.22, e, 0.7),
      ];
      pipe(b, foot, head, 0.04, color);
    }
    f.box(u, e, 0.34, 1.5, 0.05, 0.09, color);
    f.box(u, e, 0.62, 0.7, 0.05, 0.08, color);
  }
}

function tables(y: Yard): void {
  const {b, f, flat, white, random} = y;
  const pink = flat(0xb83a62);
  const blue = flat(BLUE);
  picnic(y, 1.15, 2.95, pink);
  for (const d of [8, 10.1, 12.2]) {
    picnic(y, 1.2, d, blue);
  }
  picnic(y, 1.2, 14.6, flat(TEAL));
  picnic(y, 1.25, 20.4, pink);
  // Bushes in white boxes, and a small tree in a pot.
  for (const [u, d] of [
    [0.42, 6.75],
    [0.4, 13.45],
  ]) {
    f.box(u, d, 0, 0.5, 0.5, 0.45, white);
    bunch(b, f.at(u, d, 0.95), [0.34, 0.6, 0.34], random, 0.02);
  }
  const p = f.at(4.5, 9.7, 0);
  drum(b, p.x, p.y, p.z, 0.24, 0.32, 0.5, 18, flat(0x2f3236));
  pipe(b, p, p.clone().setY(p.y + 1.6), 0.03, flat(0x6b5136));
  bunch(b, f.at(4.5, 9.7, 2), [0.5, 0.55, 0.5], random, 0.05);
}
