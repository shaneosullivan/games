import * as THREE from "three";
import {EMMET} from "../config";
import {Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {bars} from "./bars";
import type {SignSpot} from "./buildings";
import {decks} from "./decks";
import type {Face, Frame} from "./frame";
import {glaze} from "./frame";
import {Draw, houseKit} from "./houseKit";
import {
  battenLights,
  block,
  disc,
  hipped,
  panelled,
  slab,
  wallBetween,
} from "./openings";
import {planter} from "./outside";
import {wallAlong} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {dish, drum} from "./trimmings";
import {seats} from "./seats";

// Emmet Place, the short street from the foot of the Stony Steps down to the
// pier: the bank and the health centre on one side, and on the other FatFace,
// Moloney's pharmacy with the Old Fish Shed round its corner, and the brick
// lane between the two. Off Street View, October 2025. The yard at the end of
// the lane, and the backs, are only known from the air.
//
// Each house is measured along its front from the left, for somebody looking
// at it, and back from there.

type Spot = readonly [number, number];

/** A bank's name in cut-out letters, and its little shell of lines. */
const bankName =
  (ink: string, ground: string | null): Draw =>
  (ctx, w, h) => {
    if (ground) {
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.font = `${h * 0.62}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText("Bank of Ireland", w * 0.03, h * 0.7, w * 0.76);
    ctx.lineWidth = h * 0.05;
    for (const s of [0.32, 0.5, 0.68]) {
      ctx.beginPath();
      ctx.ellipse(
        w * 0.89,
        h * s,
        w * 0.065,
        h * 0.13,
        0,
        Math.PI,
        Math.PI * 2.6,
      );
      ctx.stroke();
    }
  };

/** Letters along a curve, as over the door of FatFace. */
const arched =
  (text: string, ink: string): Draw =>
  (ctx, w, h) => {
    ctx.fillStyle = ink;
    ctx.font = `bold ${h * 0.52}px "Arial Black", Arial, sans-serif`;
    ctx.textAlign = "center";
    const n = text.length;
    [...text].forEach((letter, k) => {
      const t = (k + 0.5) / n - 0.5;
      ctx.save();
      ctx.translate(w * (0.5 + t * 0.9), h * (0.62 + t * t * 1.3));
      ctx.rotate(t * 0.55);
      ctx.fillText(letter, 0, 0, (w * 0.86) / n);
      ctx.restore();
    });
  };

const cross: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#f3f5f2";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1f8a5c";
  ctx.fillRect(w * 0.4, h * 0.14, w * 0.2, h * 0.72);
  ctx.fillRect(w * 0.14, h * 0.4, w * 0.72, h * 0.2);
};

export function buildEmmetPlace(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const E = EMMET;
  const lie = streets.top;
  const kit = houseKit(lie, 1601);
  const {b, group, signs, low, white, black, stone, random} = kit;
  const {render, flat, house, lights, letter, picture, hung, roof} = kit;
  const navy = flat(0x18263a);
  const lead = flat(0x6c747c);
  const glassy = (
    face: Face,
    u: readonly [number, number],
    y: readonly [number, number],
    panes: readonly [number, number],
    frame: THREE.Color,
    thick = 0.06,
  ): void => {
    glaze(
      b,
      "square",
      face,
      (u[0] + u[1]) / 2,
      y[0],
      (u[1] - u[0]) / 2,
      y[1] - y[0],
      0.02,
    );
    battenLights(b, face, u, y, panes, thick, 0.05, frame);
  };
  /** How far the pavement is below the floor, along a front. */
  const foot = (left: Spot, right: Spot): number =>
    (lie(...left) + lie(...right)) / 2 + 0.05;

  // ---- Moloney's, and Kinsale Sports round the corner ---------------------
  {
    const M = E.moloney;
    const grey = render(M.wall);
    const pale = render(0xdfe0dd);
    const green = flat(M.green);
    const dark = flat(0x17372c);
    // Along the pier road first: the range the rest hangs off.
    const pier = house(M.pierLeft, M.pierRight, 7.1, 5.75, 2.5, grey, {
      foot: Math.min(foot(M.pierLeft, M.pierRight), lie(...M.pierRight) + 0.05),
      hollow: true,
    });
    const {f, wide} = pier;
    const tower = wide - M.tower;
    f.pitched({
      u0: 0,
      u1: tower,
      d0: 0,
      d1: 7.1,
      eave: 5.75,
      ridge: 8.2,
      along: "u",
      wall: grey,
      roof,
      over: 0.13,
      trim: black,
      deep: -low,
    });
    const front = f.face("front", 0);
    const upper = {panes: [1, 2] as const, rim: 0.16};
    lights(
      front,
      dark,
      white,
      [
        [2, 3.75, 0.85, 1.5],
        [5.4, 3.75, 0.95, 1.6],
        [7.4, 3.75, 0.95, 1.6],
        [9.3, 3.75, 0.95, 1.6],
      ],
      upper,
    );
    // The sports shop, in pale blue.
    const blue = flat(0x78b4d2);
    slab(b, front, 0.25, low, 3.9, 0.55, 0.12, blue);
    slab(b, front, 0.25, 2.55, 3.9, 3.2, 0.2, blue);
    slab(b, front, 0.15, 3.2, 4, 3.32, 0.3, blue);
    for (const u of [0.25, 3.62]) {
      slab(b, front, u, 0.55, u + 0.28, 2.55, 0.16, blue);
    }
    glassy(front, [0.53, 3.62], [0.55, 2.55], [3, 1], blue, 0.09);
    letter(
      front,
      "KINSALE SPORTS",
      2.08,
      2.88,
      0.22,
      [3.2, 0.42],
      flat(0xffffff),
      blue,
    );
    // Its way in, set back beside it, behind a white gate.
    slab(b, front, 4.25, low, 6.3, 2.7, 0.02, flat(0x1d2226));
    for (const u of [4.75, 5.75]) {
      slab(b, front, u - 0.46, 0, u + 0.46, 2.15, 0.05, blue);
      glaze(b, "square", front, u, 0.35, 0.33, 1.65, 0.07);
    }
    slab(b, front, 4.25, 2.2, 6.3, 2.7, 0.06, blue);
    // Rubble behind the seats, with a band of glass and iron over it.
    const rubble = new Paint(0x8c8374, LAYER.stone);
    slab(b, front, 6.45, low, wide - 0.9, 1.2, 0.06, rubble);
    glassy(front, [6.45, wide - 0.9], [1.2, 2.5], [7, 1], green, 0.1);
    for (let u = 6.6; u < wide - 0.95; u += 0.16) {
      pipe(b, front.at(u, 1.2, 0.14), front.at(u, 1.85, 0.14), 0.01, black);
    }
    slab(b, front, 6.45, 1.78, wide - 0.9, 1.81, 0.16, black, 0.13);
    // Two dormers over the street, and two over the pharmacy.
    const dormer = (g: Frame, u: number, deep: number): void => {
      const face = g.face("front", 0.35);
      g.pitched({
        u0: u - 0.75,
        u1: u + 0.75,
        d0: 0.35,
        d1: deep,
        eave: 6.95,
        ridge: 7.7,
        along: "d",
        wall: grey,
        roof,
        over: 0.1,
        trim: white,
        deep: -5.6,
      });
      lights(face, dark, white, [[u, 5.98, 0.75, 0.95]], {
        panes: [1, 2],
        ledge: false,
      });
    };
    dormer(f, 6.4, 3);
    dormer(f, 8.7, 3);

    // The corner, a floor higher, out over green columns.
    const corner: readonly [number, number] = [tower, wide];
    block(b, f, corner, [0, 5.5], [3.15, 8.5], grey, null);
    hipped(b, f, corner, [0, 5.5], 8.5, 10.6, 0.25, kit.slate, white, random);
    block(b, f, [tower, wide - 0.9], [0, 5.5], [low, 3.15], green, null);
    f.box((tower + wide) / 2, 2.75, 2.85, M.tower + 0.3, 5.8, 0.32, pale);
    f.box((tower + wide) / 2, 2.75, 3.17, M.tower + 0.45, 5.95, 0.1, pale);
    for (const d of [0.35, 2.75, 5.15]) {
      const p = f.at(wide - 0.3, d, low);
      drum(b, p.x, p.y, p.z, 0.22, 0.2, 2.85 - low, 14, green);
      const q = f.at(wide - 0.3, d, 0);
      drum(b, q.x, q.y, q.z, 0.3, 0.27, 0.45, 14, green);
    }
    // The shop goes on under it, set back behind the columns.
    const under = f.face("right", wide - 0.9);
    for (const [d0, d1] of [
      [0.4, 2.6],
      [2.9, 5.1],
    ]) {
      glassy(under, [d0, d1], [0.5, 2.5], [3, 1], green, 0.09);
    }
    const west = f.face("right", wide);
    for (const [y, tall] of [
      [3.85, 1.6],
      [6.35, 1.55],
    ] as const) {
      const each: ReadonlyArray<readonly [number, number, number, number]> = [
        [1.5, y, 0.95, tall],
        [3.7, y, 0.95, tall],
      ];
      lights(west, dark, white, each, upper);
      lights(
        front,
        dark,
        white,
        each.map(([u, sill, w, h]) => [tower + 0.1 + u, sill, w, h]),
        upper,
      );
    }
    hung(west, 0.5, 3.7, 0.75, [0.95, 0.75], cross);

    // The pharmacy itself.
    const shop = house(M.left, M.right, 5.2, 5.75, 2.5, grey, {
      foot: Math.max(lie(...M.left), lie(...M.right)) + 0.03,
    });
    const face = shop.face;
    const n = shop.wide;
    lights(
      face,
      dark,
      white,
      [
        [1.5, 3.8, 0.85, 1.4],
        [4.1, 3.8, 0.95, 1.5],
      ],
      upper,
    );
    dormer(shop.f, 1.5, 2.6);
    dormer(shop.f, 4, 2.6);
    slab(b, face, 0, low, n, 0.5, 0.1, green);
    slab(b, face, 0, 2.5, n, 3.05, 0.22, green);
    slab(b, face, -0.05, 3.05, n + 0.05, 3.18, 0.32, green);
    for (const u of [0, 2.45, n - 0.42]) {
      slab(b, face, u, low, u + 0.42, 2.5, 0.2, green);
      slab(b, face, u - 0.03, low, u + 0.45, 0.6, 0.25, green);
      disc(b, face, u + 0.21, 1.75, 0.13, 0.225, white);
    }
    // Double doors with a light each side of them, and the big window.
    glassy(face, [0.45, 2.42], [0.5, 2.5], [4, 1], green, 0.09);
    slab(b, face, 0.93, 0, 1.94, 0.95, 0.06, green);
    glassy(face, [2.9, n - 0.45], [0.5, 2.5], [3, 1], green, 0.08);
    slab(b, face, 2.9, 1.95, n - 0.45, 2.02, 0.07, green);
    for (const [text, u, w] of [
      ["PHARMACY", 1.45, 1.75],
      ["MOLONEY'S", 4.1, 2.1],
    ] as const) {
      letter(face, text, u, 2.78, 0.24, [w, 0.36], flat(0xf2f6ee), green);
    }
    // Down the lane the wall is white: a tall gable, and then a low flat
    // roof, with everything that is kept out of sight of the street.
    const side = shop.f.face("right", n);
    const plain = render(0xe6e5df);
    slab(b, side, 0.02, low, 5.18, 5.7, 0.02, plain);
    block(b, shop.f, [0.4, n], [5.2, M.deep], [low, 3.5], plain, lead);
    slab(b, side, 5.2, 3.5, M.deep, 3.62, 0.08, lead, -0.3);
    pipe(b, side.at(0.12, low, 0.1), side.at(0.12, 5.6, 0.1), 0.045, lead);
    pipe(b, side.at(5.2, low, 0.1), side.at(5.2, 3.5, 0.1), 0.045, lead);
    for (const [u, y, w, h] of [
      [1.75, 0.75, 0.42, 0.75],
      [2.35, 0.8, 0.42, 0.75],
      [3, 0.85, 0.42, 0.75],
      [2.2, 0.02, 0.4, 0.5],
    ] as const) {
      slab(b, side, u - w / 2, y, u + w / 2, y + h, 0.12, pale);
    }
    for (const u of [3.7, 4.4]) {
      glassy(side, [u - 0.17, u + 0.17], [0.75, 2.3], [1, 1], dark, 0.05);
      slab(b, side, u - 0.24, 0.66, u + 0.24, 0.75, 0.1, white);
    }
    panelled(b, side, 5.75, 0, 0.8, 2.1, flat(0x2b3a48));
    panelled(b, side, 6.75, 0, 0.8, 2.1, flat(0x3c4348));
    slab(b, side, 2.9, 3.4, 3.7, 4.05, 0.32, pale);
    disc(b, side, 3.3, 3.72, 0.25, 0.33, lead);
    dish(b, side.at(0.7, 4.9, 0), side.out);
    // A gate of grey bars, folded back against it.
    for (let k = 0; k <= 8; k++) {
      const u = 0.35 + k * 0.13;
      const top = 1.95 + 0.12 * Math.sin((k / 8) * Math.PI);
      pipe(b, side.at(u, 0.08, 0.2), side.at(u, top, 0.2), 0.014, lead);
    }
    for (const y of [0.2, 1.05, 1.8]) {
      pipe(b, side.at(0.3, y, 0.2), side.at(1.44, y, 0.2), 0.02, lead);
    }
  }

  // ---- the Old Fish Shed --------------------------------------------------
  {
    const {f, wide} = wallBetween(
      b,
      E.shed.left,
      E.shed.right,
      Math.max(lie(...E.shed.left), lie(...E.shed.right)) + 0.02,
    );
    const green = flat(E.moloney.green).multiplyScalar(0.72);
    const deep = E.shed.deep;
    const posts = 4;
    for (let k = 0; k < posts; k++) {
      const u = 0.15 + ((wide - 0.3) * k) / (posts - 1);
      f.box(u, 0.12, low, 0.16, 0.16, 2.5 - low, green);
      f.box(u, 0.12, low, 0.26, 0.26, 0.6 - low, green);
      // Braces, curved in the real ones.
      for (const s of [-1, 1]) {
        if ((k > 0 || s > 0) && (k < posts - 1 || s < 0)) {
          pipe(
            b,
            f.at(u, 0.12, 1.85),
            f.at(u + s * 0.5, 0.12, 2.4),
            0.05,
            green,
          );
        }
      }
      f.box(u, deep / 2, 2.5, 0.12, deep, 0.14, green);
    }
    const face = f.face("front", 0.02);
    slab(b, face, -0.1, 2.36, wide + 0.1, 2.72, 0.06, green);
    const tin = new Paint(0x3c6a50, LAYER.corrugated);
    b.quad(
      f.at(-0.2, -0.2, 2.7),
      f.at(wide + 0.2, -0.2, 2.7),
      f.at(wide + 0.2, deep, 3),
      f.at(-0.2, deep, 3),
      UP,
      tin,
    );
    b.quad(
      f.at(-0.2, -0.2, 2.68),
      f.at(wide + 0.2, -0.2, 2.68),
      f.at(wide + 0.2, deep, 2.98),
      f.at(-0.2, deep, 2.98),
      {x: 0, y: -1, z: 0},
      green,
    );
    picture(
      face,
      wide * 0.66,
      2.54,
      [2.6, 0.26],
      (ctx, w, h) => {
        ctx.fillStyle = "#eef2e6";
        ctx.font = `italic ${h * 0.8}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.fillText("old  fish  shed", w / 2, h * 0.76, w * 0.95);
      },
      0.09,
    );
    // Stone seats along the back of it.
    const seat = f.at(0, deep - 0.35, 0);
    const base = seat.y - f.foot;
    for (const [u0, u1] of [
      [1.6, 4.4],
      [4.7, wide - 0.4],
    ]) {
      f.box((u0 + u1) / 2, deep - 0.35, base + 0.42, u1 - u0, 0.42, 0.1, stone);
      const on = f.at((u0 + u1) / 2, deep - 0.35, base + 0.52);
      const out = f.at((u0 + u1) / 2, deep - 1.35, base + 0.52);
      seats.add(on, out.sub(on), u1 - u0);
      for (const u of [u0 + 0.2, (u0 + u1) / 2, u1 - 0.2]) {
        f.box(u, deep - 0.35, base - 0.4, 0.14, 0.34, 0.82, stone);
      }
    }
    f.box(0.75, deep - 0.3, -0.4, 1.3, 0.35, 1.5, stone);
  }

  // ---- FatFace ------------------------------------------------------------
  {
    const F = E.fatFace;
    const wall = render(F.wall);
    const trim = flat(0xf1f1ee);
    const sill = flat(0xb9bdc0);
    const {f, wide} = wallBetween(
      b,
      F.left,
      F.right,
      Math.max(lie(...F.left), (lie(...F.left) + lie(...F.right)) / 2) + 0.04,
    );
    const split = wide - F.gable;
    f.pitched({
      u0: 0,
      u1: split,
      d0: 0,
      d1: 6.4,
      eave: 5.7,
      ridge: 8,
      along: "u",
      wall,
      roof,
      over: 0.16,
      trim: black,
      deep: -low,
    });
    f.pitched({
      u0: split,
      u1: wide,
      d0: -0.05,
      d1: F.deep,
      eave: 6.6,
      ridge: 8.9,
      along: "d",
      wall,
      roof,
      over: 0.2,
      trim: black,
      deep: -low,
    });
    // Behind, lower, round the yard.
    block(b, f, [4.6, split], [6.4, F.deep], [low, 4.3], wall, lead);
    kit.stack(
      f,
      (split + wide) / 2,
      F.deep * 0.45,
      8.7,
      [0.7, 1.1, 1],
      wall,
      2,
    );
    const front = f.face("front", 0);
    const gable = f.face("front", -0.05);
    const pane = {panes: [1, 2] as const, rim: 0.05};
    lights(
      front,
      sill,
      trim,
      [1.6, 4.1, 6.6, 9.2].map(u => [u, 3.75, 0.9, 1.45] as const),
      pane,
    );
    const middle = (split + wide) / 2;
    lights(gable, sill, trim, [[middle + 0.2, 3.75, 0.9, 1.6]], pane);
    // Navy along the foot of all of it, and a lead lid over each shopfront.
    slab(b, front, 0, low, split, 0.45, 0.04, navy);
    slab(b, gable, split, low, wide, 0.5, 0.04, navy);
    const [s0, s1] = F.shop;
    slab(b, front, s0, 2.55, s1, 3.15, 0.12, trim);
    slab(b, front, s0 - 0.12, 3.15, s1 + 0.12, 3.27, 0.34, lead);
    const bays = [s0, s0 + 3, s0 + 5, s1 - 0.32];
    for (const u of bays) {
      slab(b, front, u, 0.45, u + 0.32, 2.55, 0.16, trim);
      slab(b, front, u - 0.03, low, u + 0.35, 0.45, 0.19, navy);
    }
    glassy(front, [bays[0] + 0.32, bays[1]], [0.5, 2.5], [2, 1], trim);
    glassy(front, [bays[2] + 0.32, bays[3]], [0.5, 2.5], [2, 1], trim);
    // The door stands open on a dark shop.
    slab(b, front, bays[1] + 0.32, 0, bays[2], 2.5, 0.03, flat(0x22262b));
    glassy(
      front,
      [bays[1] + 0.36, bays[1] + 1],
      [0.02, 2.4],
      [1, 1],
      trim,
      0.09,
    );
    slab(b, front, bays[1] + 0.32, low, bays[2], 0.03, 0.3, stone);
    picture(
      front,
      (bays[1] + 0.32 + bays[2]) / 2,
      2.9,
      [2.1, 0.62],
      arched("FATFACE", "#1c1e22"),
      0.14,
    );
    // The tall window in the gable, in a frame of its own.
    const [w0, w1] = [middle - 1.35, middle + 1.35];
    slab(b, gable, w0 - 0.3, 0.5, w0, 3, 0.12, trim);
    slab(b, gable, w1, 0.5, w1 + 0.3, 3, 0.12, trim);
    slab(b, gable, w0 - 0.3, 2.75, w1 + 0.3, 3.1, 0.14, trim);
    slab(b, gable, w0 - 0.42, 3.1, w1 + 0.42, 3.22, 0.34, lead);
    slab(b, gable, w0, 0.62, w1, 0.75, 0.16, trim);
    glassy(gable, [w0, w1], [0.75, 2.75], [3, 2], trim);
    hung(gable, split + 0.75, 4.2, 0.5, [0.6, 0.85], (ctx, w, h) => {
      ctx.fillStyle = "#20252b";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#eceae4";
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.4, w * 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `bold ${h * 0.13}px Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("FATFACE", w / 2, h * 0.86, w * 0.86);
    });
    pipe(
      b,
      front.at(split - 0.08, low, 0.1),
      front.at(split - 0.08, 5.6, 0.1),
      0.05,
      black,
    );
    // Round on Main Street.
    const main = f.face("right", wide);
    slab(b, main, 0, low, F.deep, 0.9, 0.04, navy);
    lights(
      main,
      sill,
      trim,
      [
        [2.6, 4.1, 1, 1.6],
        [6.6, 4.1, 1, 1.6],
        [11, 4.1, 1, 1.6],
        [11, 1.7, 1, 1],
      ],
      {panes: [2, 2], rim: 0.05},
    );
    slab(b, main, 5.6, 0.5, 7.6, 3.05, 0.03, trim);
    panelled(b, main, 6.6, 0.55, 1.3, 2.2, flat(0x20303c));
    // The green cabinet that stands at the lane's end of it.
    const box = f.at(F.cabinet, -0.45, 0);
    const y = lie(box.x, box.z) - f.foot;
    const green = flat(0x2f4a3b);
    f.box(F.cabinet, -0.45, y, 1.75, 0.6, 1.3, green);
    f.box(F.cabinet, -0.45, y + 1.3, 1.85, 0.7, 0.06, green);
    slab(
      b,
      f.face("front", -0.75),
      F.cabinet - 0.01,
      y,
      F.cabinet + 0.01,
      y + 1.3,
      0.02,
      black,
    );
  }

  // ---- the bank -----------------------------------------------------------
  {
    const B = E.bank;
    const wall = render(0xeceae6);
    const dash = new Paint(0xe9e8e4, LAYER.pebbledash);
    const slates = new Paint(B.slates, LAYER.slate);
    const tiles = new Paint(0x4c4843, LAYER.slate);
    const {f, wide} = wallBetween(
      b,
      B.left,
      B.right,
      (lie(...B.left) + lie(...B.right)) / 2 + B.up,
    );
    const pitched = (
      u: readonly [number, number],
      d: readonly [number, number],
      eave: number,
      ridge: number,
      along: "u" | "d",
      skin: THREE.Color,
    ): void =>
      f.pitched({
        u0: u[0],
        u1: u[1],
        d0: d[0],
        d1: d[1],
        eave,
        ridge,
        along,
        wall: skin,
        roof: () => tiles,
        over: 0.35,
        trim: black,
        deep: -low,
      });
    pitched([0, wide], [0, 7.4], 5.6, 7.7, "u", dash);
    pitched([0.2, wide - 2.6], [7.4, B.deep], 5, 7, "d", dash);
    pitched([wide - 1.5, wide + B.wing], [2.7, 7.6], 5.3, 7, "u", dash);
    const front = f.face("front", 0);
    // Dashed piers at the ends, slates between them upstairs, plain below.
    slab(b, front, 0, low, 0.75, 5.55, 0.22, dash);
    slab(b, front, wide - 0.75, low, wide, 5.55, 0.22, dash);
    slab(b, front, 0.75, 2.75, wide - 0.75, 5.5, 0.12, slates);
    slab(b, front, 0.75, low, wide - 0.75, 2.75, 0.03, wall);
    const wing = f.face("front", 2.7);
    slab(b, wing, wide, 2.6, wide + B.wing, 5.2, 0.1, slates);
    const on = kit.lift(front, 0.11);
    for (const u of [2.2, wide / 2 - 0.05, wide - 2.25]) {
      glassy(on, [u - 1, u + 1], [4, 5.3], [9, 3], white, 0.035);
      for (const s of [-1, -0.333, 0.333, 1]) {
        slab(b, on, u + s - 0.05, 4, u + s + 0.05, 5.3, 0.07, white);
      }
      slab(b, on, u - 1.12, 3.9, u + 1.12, 4, 0.16, white);
    }
    const near = kit.lift(front, 0.02);
    for (const [u0, u1] of [
      [4.6, 7],
      [wide - 3.6, wide - 0.95],
    ]) {
      glassy(near, [u0, u1], [0.35, 2.7], [9, 5], white, 0.035);
      for (let k = 0; k <= 3; k++) {
        const u = u0 + ((u1 - u0) * k) / 3;
        slab(b, near, u - 0.07, 0.35, u + 0.07, 2.7, 0.08, white);
      }
      slab(b, near, u0 - 0.12, 0.25, u1 + 0.12, 0.35, 0.16, white);
    }
    // The cash machine, the blue door, and three steps up with a rail.
    glassy(near, [0.95, 2.7], [2.2, 2.65], [6, 1], white, 0.04);
    slab(b, near, 1, 0.55, 1.85, 1.95, 0.05, flat(0x9fa5aa));
    slab(b, near, 1.12, 1.2, 1.73, 1.75, 0.07, flat(0x1a2b45));
    slab(b, near, 2.95, -0.02, 4.25, 2.6, 0.02, flat(0x20242b));
    slab(b, near, 2.95, 0, 3.4, 2.5, 0.09, flat(B.blue));
    slab(b, near, 3.9, 0, 4.25, 2.5, 0.09, flat(B.blue));
    for (const [d, y] of [
      [0.55, 0],
      [0.9, -0.17],
      [1.25, -0.34],
    ]) {
      f.box(3.6, -d / 2, low, 1.9, d, y - low, stone);
    }
    for (const u of [2.7, 4.5]) {
      const [p, q] = [f.at(u, -0.1, 0.95), f.at(u, -1.2, 0.6)];
      pipe(b, p, q, 0.025, black);
      const down = (e: THREE.Vector3): THREE.Vector3 => e.clone().setY(e.y - 1);
      bars.add(down(p), down(q), 1);
      for (let k = 0; k <= 6; k++) {
        const top = p.clone().lerp(q, k / 6);
        pipe(b, top.clone().setY(top.y - 1), top, 0.012, black);
      }
    }
    picture(on, wide / 2, 3.35, [4.2, 0.62], bankName("#e9ecee", null), 0.12);
    const board = bankName("#ffffff", "#0f4f9e");
    picture(f.face("right", wide), 1.5, 4.7, [2.1, 0.8], board, 0.06);
    hung(front, 0.35, 3.95, 0.75, [0.65, 0.85], board);
    lights(wing, white, white, [[wide + B.wing / 2, 3.7, 1.1, 1.25]], {
      panes: [4, 3],
    });
    for (const [face, us] of [
      [f.face("left", 0), [2, 5]],
      [f.face("left", 0.2), [9.5, 12.5, 15]],
    ] as const) {
      // The lower ones are high up, as Main Street is.
      for (const y of [1.95, 3.7]) {
        lights(
          face,
          white,
          white,
          us.map(u => [u, y, 1, 1.25] as const),
        );
      }
    }
    // Main Street is well over the height of Emmet Place, and its pavement
    // comes right to the wall: without this there is a ditch between.
    const flags = new Paint(B.flags, LAYER.flags);
    const {start, end, every, reach} = B.apron;
    const across = (d: number): [THREE.Vector3, THREE.Vector3] => {
      const inner = f.at(0, d, 0);
      let outer = inner;
      let top = -Infinity;
      for (let u = 0.5; u <= reach; u += 0.25) {
        const p = f.at(-u, d, 0);
        const y = lie(p.x, p.z);
        if (y > top + 0.03) {
          [outer, top] = [p.setY(y + 0.02), y];
        }
      }
      // Past the corner it runs down to the other street.
      const t = Math.min(1, Math.max(0, 1 - d / start));
      const own = lie(inner.x, inner.z) + 0.02;
      return [inner.setY(own + Math.max(0, top - own) * t), outer];
    };
    let [p, q] = across(start);
    for (let d = start + every; d <= end + 0.01; d += every) {
      const [r, s] = across(d);
      b.quad(p, q, s, r, UP, flags);
      decks.quad(p, q, s, r);
      [p, q] = [r, s];
    }
    kit.lantern(front, 0.36, 2.6);
    kit.lantern(front, wide - 0.36, 2.6);
    // Its yard, behind brown boards on a low white wall.
    const timber = new Paint(0x54382b, LAYER.planks);
    const [a, m, c] = B.fence;
    wallAlong(b, [m, c], lie, 0.6, 0.22, wall, white);
    wallAlong(
      b,
      [m, c],
      (x, z) => lie(x, z) + 0.6,
      1.05,
      0.07,
      timber,
      timber,
      0,
    );
    wallAlong(b, [a, m], lie, 1.68, 0.08, timber, timber);
    const brick = new Paint(0x8a5a44, LAYER.brick);
    const pier = lie(...c);
    b.box(c[0], pier - 0.5, c[1], 1, 0, 0.5, 0.5, 2.6, brick);
    b.box(c[0], pier + 2.1, c[1], 1, 0, 0.6, 0.6, 0.1, stone);
  }

  // ---- the health centre --------------------------------------------------
  {
    const H = E.health;
    const wall = render(H.wall);
    const band = flat(H.band);
    const tiles = new Paint(0x676157, LAYER.slate);
    for (const [left, right, deep, eave] of H.ranges) {
      const {f, face, wide} = house(left, right, deep, eave, 2.3, wall, {
        foot: foot(left, right),
        hollow: true,
      });
      f.pitched({
        u0: 0,
        u1: wide,
        d0: 0,
        d1: deep,
        eave,
        ridge: eave + 2.3,
        along: "u",
        wall,
        roof: () => tiles,
        over: 0.2,
        trim: white,
        deep: -low,
      });
      slab(b, face, 0, low, wide, 0.22, 0.03, band);
      for (const u of [0.1, wide - 0.1]) {
        pipe(
          b,
          face.at(u, low, 0.09),
          face.at(u, eave - 0.1, 0.09),
          0.045,
          white,
        );
      }
      // Narrow windows let deep into it, with something growing in each.
      for (const t of H.slots) {
        const u = wide * t;
        slab(b, face, u - 0.33, 0.6, u + 0.33, eave - 0.1, 0.02, band);
        glaze(b, "square", face, u, 0.95, 0.24, eave - 1.2, 0.04);
        const p = f.at(u, -0.22, 0);
        p.y = lie(p.x, p.z);
        planter(b, p, random);
      }
    }
    const [[left]] = H.ranges;
    const {f, wide} = wallBetween(b, E.bank.fence[2], left, lie(...left));
    slab(b, f.face("front", 0), 0.25, low, wide, 2.05, 0.05, band, -0.05);
  }

  // ---- the lane -----------------------------------------------------------
  {
    const bricks = new Paint(E.lane.colour, LAYER.setts);
    const {left, right, step, over} = E.lane;
    /** So far down one side of it, from the pavement, 0 to 1. */
    const down = (line: ReadonlyArray<Spot>, t: number): Spot => {
      const long = line
        .slice(1)
        .map(([x, z], k) => Math.hypot(x - line[k][0], z - line[k][1]));
      let s = t * long.reduce((n, l) => n + l, 0);
      let k = 0;
      while (k < long.length - 1 && s > long[k]) {
        s -= long[k++];
      }
      const [p, q] = [line[k], line[k + 1]];
      const r = Math.min(1, s / long[k]);
      return [p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r];
    };
    const on = (t: number, s: number): THREE.Vector3 => {
      const [p, q] = [down(left, t), down(right, t)];
      const x = p[0] + (q[0] - p[0]) * s;
      const z = p[1] + (q[1] - p[1]) * s;
      return new THREE.Vector3(x, lie(x, z) + over, z);
    };
    const [n, m] = step;
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < m; j++) {
        const four = [
          on(k / n, j / m),
          on((k + 1) / n, j / m),
          on((k + 1) / n, (j + 1) / m),
          on(k / n, (j + 1) / m),
        ] as const;
        b.quad(...four, UP, bricks);
        decks.quad(...four);
      }
    }
  }

  group.add(b.tiles(townMaterial()));
  return {group, signs};
}
