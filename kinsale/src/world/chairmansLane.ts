import * as THREE from "three";
import {CHAIRMANS_LANE} from "../config";
import {Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Frame, bar, glaze} from "./frame";
import {Draw, houseKit} from "./houseKit";
import {panelled, slab} from "./openings";
import {hangingBasket} from "./outside";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The south side of Chairman's Lane, going up from Newman's Mall: the corner
// house with the gallery, the Giant's Cottage, and the three cottages above
// it. The giant was Patrick Cotter, eight feet and more, and they say he was
// born here; the cottage is as low as the rest.
//
// They step up the hill, each on its own level, and every door is at the
// height of the lane outside it. The fabric is off Street View (2011, the
// last time it went up here) and the paint off photographs since.

/** Black letters of the old sort, on a white board. */
const nameBoard: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#f3f1ea";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#2a2a2a";
  ctx.lineWidth = h * 0.05;
  ctx.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84);
  ctx.fillStyle = "#17171a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const font = `"Old English Text MT", "UnifrakturCook", "Blackletter", "Luminari", "Palatino", Georgia, serif`;
  ctx.font = `bold ${h * 0.6}px ${font}`;
  const wide = ctx.measureText("The Giant's Cottage").width;
  ctx.font = `bold ${h * 0.6 * Math.min(1, (w * 0.88) / wide)}px ${font}`;
  ctx.fillText("The Giant's Cottage", w / 2, h * 0.53);
};

/** The gallery's sign, read downwards. */
const gallery: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#15171c";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#e9e6dc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const letters = [..."GALLERY", "23"];
  ctx.font = `bold ${h * 0.1}px Georgia, serif`;
  letters.forEach((letter, k) => {
    ctx.fillText(letter, w / 2, (h * (k + 0.75)) / (letters.length + 0.5));
  });
};

export function buildChairmansLane(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const L = CHAIRMANS_LANE;
  const C = L.colours;
  const lie = streets.top;
  const kit = houseKit(lie, 1760);
  const {b, random, group, signs, low, slate, roof, white, black, stone} = kit;
  const {render, flat, house, lights, skirt, windowBox, step, lantern} = kit;
  const {letter, picture, hung, lattice, stack, rooflight} = kit;
  const D = L.deep;
  const brick = new Paint(0x9a5a45, LAYER.brick);
  const dash = new Paint(0xc9c5b8, LAYER.pebbledash);

  const level = (l: readonly [number, number], r: readonly [number, number]) =>
    (lie(...l) + lie(...r)) / 2 + 0.06;
  /** The bare end of a house, showing over the roof of the one below it. */
  const endWall = (f: Frame, eave: number, ridge: number): void => {
    const out = f.right.clone().negate();
    const at = (d: number, y: number): THREE.Vector3 => f.at(-0.02, d, y);
    b.quad(at(0, 0), at(D, 0), at(D, eave), at(0, eave), out, dash);
    b.tri(at(0, eave), at(D / 2, ridge - 0.04), at(D, eave), out, dash);
  };
  /** A doorway, with its step, at the height of the lane. */
  const doorway = (
    f: Frame,
    u: number,
    wide: number,
    tall: number,
    color: THREE.Color,
    rows: number,
  ): number => {
    const y = step(f, u) + 0.12;
    f.box(u, -0.14, low, wide + 0.35, 0.34, y - low, stone);
    panelled(b, f.face("front", 0), u, y, wide, tall, color, rows);
    return y;
  };
  /** Rainwater pipe down to the lane. */
  const pipeDown = (f: Frame, u: number, eave: number): void => {
    pipe(b, f.at(u, -0.07, low), f.at(u, -0.07, eave), 0.048, black);
    pipe(b, f.at(u, -0.07, eave), f.at(u, -0.16, eave + 0.05), 0.048, black);
  };

  // ---- the corner house ---------------------------------------------------
  {
    const wall = render(C.corner);
    const navy = flat(C.cornerFoot);
    const eave = 5.2;
    const ridge = 7.5;
    const deep = 6.8;
    const {f, face, wide} = house(
      L.corner,
      L.giantLeft,
      deep,
      eave,
      ridge - eave,
      wall,
      {foot: level(L.corner, L.giantLeft), hollow: true},
    );
    const mall = f.face("left", 0);
    bar(b, face, 0, low, wide, eave, 0, wall);
    bar(b, mall, 0, low, deep, eave, 0, wall);
    bar(b, f.face("back", deep), 0, low, wide, eave, 0, wall);
    bar(b, f.face("right", wide), 0, low, deep, eave, 0, dash);
    // Hipped at the corner, and a plain gable up the hill.
    const o = 0.18;
    const e = eave - 0.1;
    const m = deep / 2;
    const near = f.at(m, m, ridge);
    const far = f.at(wide + 0.1, m, ridge);
    const [a0, a1] = [f.at(-o, -o, e), f.at(wide + 0.1, -o, e)];
    const [c0, c1] = [f.at(-o, deep + o, e), f.at(wide + 0.1, deep + o, e)];
    const lean = (v: THREE.Vector3): THREE.Vector3 => v.clone().setY(1.5);
    b.quad(a0, a1, far, near, lean(f.front), roof());
    b.quad(c1, c0, near, far, lean(f.back), roof());
    b.tri(a0, near, c0, lean(f.right.clone().negate()), slate);
    b.tri(
      f.at(wide, 0, eave),
      f.at(wide, m, ridge - 0.04),
      f.at(wide, deep, eave),
      f.right,
      dash,
    );
    for (const [s, t] of [
      [a0, a1],
      [a0, c0],
      [c0, c1],
    ]) {
      pipe(b, s, t, 0.07, black);
    }
    for (const t of [a0, c0]) {
      pipe(b, t, near, 0.05, stone);
    }
    pipe(b, near, far, 0.06, stone);
    stack(f, wide - 0.4, m, ridge, [0.6, 0.8, 0.9], brick, 1);
    rooflight(f, 5.9, [deep, eave, ridge - eave], 0.42);

    lights(
      face,
      white,
      wall,
      [
        [3, 2.95, 1.35, 1.65],
        [6.75, 2.95, 0.95, 1.6],
        [8.95, 2.95, 0.95, 1.6],
      ],
      {panes: [2, 2], rim: 0.12},
    );
    lights(
      face,
      white,
      navy,
      [
        [3, 0.55, 1.4, 1.5],
        [8.95, 0.75, 0.95, 1.2],
      ],
      {panes: [2, 2]},
    );
    slab(b, face, 0, low, wide, 0.3, 0.04, navy);
    slab(b, mall, 0, low, deep, 0.3, 0.04, navy);
    doorway(f, 6.75, 0.95, 2.1, flat(0x6b3a22), 2);
    lantern(face, 7.55, 2.1);
    letter(face, "CHAIRMANS LANE", 1.42, 3.35, 0.04, [1.35, 0.18], white, wall);
    // Round on the Mall: the gallery's own door, and its sign.
    lights(
      mall,
      white,
      wall,
      [
        [1.6, 2.95, 1.1, 1.6],
        [5, 2.95, 1.1, 1.6],
        [1.6, 0.6, 1.2, 1.45],
      ],
      {panes: [2, 2], rim: 0.12},
    );
    const at = mall.at(4.6, 0, 0.15);
    const y = lie(at.x, at.z) - f.foot + 0.15;
    panelled(b, mall, 4.6, y, 0.95, 2.1, flat(0x24498c), 2);
    slab(b, mall, 3.95, low, 5.25, y, 0.4, stone);
    hung(mall, 6.2, 3.1, 0.55, [0.55, 1.6], gallery);
    pipeDown(f, wide - 0.1, eave - 0.1);
    // The tall black post on the corner, with every wire in the lane on it.
    const post = f.at(0.3, -0.42, 0);
    const foot = lie(post.x, post.z);
    drum(b, post.x, foot, post.z, 0.13, 0.11, 0.9, 12, black);
    drum(b, post.x, foot + 0.9, post.z, 0.075, 0.06, 6, 12, black);
  }

  // ---- the Giant's Cottage ------------------------------------------------
  {
    const purple = render(C.giant);
    const trim = flat(C.giantTrim);
    const eave = 2.95;
    const rise = 1.8;
    const {f, face, wide} = house(
      L.giantLeft,
      L.giantRight,
      D,
      eave,
      rise,
      purple,
      {foot: level(L.giantLeft, L.giantRight)},
    );
    const windows: ReadonlyArray<readonly [number, number, number]> = [
      [1.02, 0.72, 0.62],
      [4.05, 0.98, 0.72],
    ];
    for (const [u, sill, w] of windows) {
      lattice(face, u, sill, w, 1.02, 4, white, trim);
      slab(b, face, u - w / 2, sill, u + w / 2, sill + 0.17, 0.27, trim, 0.1);
      for (const dy of [0.2, 0.08]) {
        windowBox(
          {...face, at: (x, y, p) => face.at(x, y, p + 0.08)},
          u,
          sill + dy,
          w + 0.16,
        );
      }
    }
    // The door: panels below, small dark leaded panes above, and the board
    // over it that everybody has their picture taken under.
    const door = 2.52;
    const y = doorway(f, door, 0.86, 1.92, trim, 2);
    glaze(b, "square", face, door, y + 1.02, 0.3, 0.72, 0.065);
    for (let k = 0; k <= 5; k++) {
      const u = door - 0.3 + k * 0.12;
      pipe(
        b,
        face.at(u, y + 1.02, 0.07),
        face.at(u, y + 1.74, 0.07),
        0.007,
        black,
      );
    }
    for (let k = 0; k <= 6; k++) {
      const h = y + 1.02 + k * 0.12;
      pipe(
        b,
        face.at(door - 0.3, h, 0.07),
        face.at(door + 0.3, h, 0.07),
        0.007,
        black,
      );
    }
    const brass = flat(0x8a6d33);
    slab(b, face, door - 0.12, y + 0.86, door + 0.12, y + 0.91, 0.075, brass);
    const knob = face.at(door + 0.33, y + 0.98, 0.06);
    drum(b, knob.x, knob.y, knob.z, 0.03, 0.03, 0.05, 8, brass);
    for (const u of [door - 0.5, door + 0.5]) {
      slab(b, face, u - 0.07, low, u + 0.07, y + 2.04, 0.07, trim);
    }
    slab(b, face, door - 0.57, y + 1.92, door + 0.57, y + 2.04, 0.07, trim);
    picture(face, door, y + 2.19, [1.02, 0.21], nameBoard, 0.045);
    lantern(face, door - 0.78, y + 1.62, brass);
    hangingBasket(b, face, 0.22, 2.42, random);
    skirt(face, 0, wide, flat(C.giant).multiplyScalar(0.8));
    pipe(
      b,
      face.at(door - 0.35, y + 2.1, 0.03),
      face.at(door - 0.35, eave, 0.03),
      0.012,
      black,
    );
    rooflight(f, 1.7, [D, eave, rise], 0.5);
    rooflight(f, 4.2, [D, eave, rise], 0.45);
    // Weeds in the valley gutter.
    windowBox(face, wide - 0.2, eave - 0.05, 0.5);
  }

  // ---- number three -------------------------------------------------------
  {
    const wall = render(C.third);
    const eave = 2.75;
    const rise = 1.95;
    const {f, face, wide} = house(
      L.giantRight,
      L.thirdRight,
      D,
      eave,
      rise,
      wall,
      {foot: level(L.giantRight, L.thirdRight)},
    );
    endWall(f, eave, eave + rise);
    lights(face, white, white, [[3.75, 0.85, 0.95, 1]], {panes: [1, 1]});
    lights(face, white, white, [[7.75, 0.95, 0.72, 1.1]], {panes: [1, 2]});
    windowBox(face, 7.75, 1.02, 0.75);
    const y = doorway(f, 6.05, 0.9, 1.95, flat(0xeeeeea), 3);
    glaze(b, "square", face, 6.05, y + 1.35, 0.28, 0.4, 0.065);
    for (const u of [5.52, 6.58]) {
      slab(b, face, u - 0.08, y - 0.12, u + 0.08, y + 2.07, 0.06, white);
    }
    slab(b, face, 5.44, y + 1.95, 6.66, y + 2.07, 0.06, white);
    lantern(face, 6.95, y + 1.75);
    skirt(face, 0, wide, flat(C.third).multiplyScalar(0.72));
    pipeDown(f, 0.12, eave - 0.05);
    stack(f, 0.35, D / 2, eave + rise, [0.6, 1.1, 0.85], brick, 2);
    rooflight(f, 3.3, [D, eave, rise], 0.45);
    rooflight(f, 7.2, [D, eave, rise], 0.45);
  }

  // ---- number four, never painted -----------------------------------------
  {
    const rubble = new Paint(0x8f897d, LAYER.stacked);
    const eave = 2.8;
    const rise = 2;
    const {f, face, wide} = house(
      L.thirdRight,
      L.fourthRight,
      D,
      eave,
      rise,
      rubble,
      {foot: level(L.thirdRight, L.fourthRight)},
    );
    endWall(f, eave, eave + rise);
    for (const [u, sill] of [
      [2.75, 0.75],
      [7, 1],
    ] as const) {
      lights(face, black, white, [[u, sill, 0.78, 1.15]], {
        panes: [1, 2],
        rim: 0.17,
      });
      windowBox(face, u, sill + 0.05, 0.8);
    }
    const y = doorway(f, 4.85, 0.9, 1.98, flat(0x23403c), 2);
    for (const u of [4.31, 5.39]) {
      slab(b, face, u - 0.09, y - 0.12, u + 0.09, y + 2.15, 0.08, white);
    }
    slab(b, face, 4.22, y + 1.98, 5.48, y + 2.15, 0.08, white);
    letter(
      face,
      "4",
      4.85,
      y + 1.72,
      0.07,
      [0.1, 0.14],
      flat(0xb5643c),
      flat(0x23403c),
    );
    // Bricks on end over each opening.
    for (const [u, half, h] of [
      [2.75, 0.62, 2.1],
      [4.85, 0.7, y + 2.15],
      [7, 0.62, 2.35],
    ]) {
      bar(b, face, u - half, h, u + half, h + 0.2, 0.02, brick);
    }
    lantern(face, 4.02, y + 1.95);
    pipeDown(f, 0.12, eave - 0.05);
    stack(f, 0.35, D / 2, eave + rise, [0.62, 1.15, 0.75], brick, 2);
    stack(f, wide - 0.3, D / 2, eave + rise, [0.5, 0.6, 0.45], stone, 1);
    rooflight(f, 3.2, [D, eave, rise], 0.5);
    rooflight(f, 7.3, [D, eave, rise], 0.5);
  }

  // ---- Mansion House: blue, with everything else yellow -------------------
  {
    const wall = render(C.mansion);
    const yellow = flat(C.yellow);
    const eave = 2.45;
    const rise = 2;
    const {f, face, wide} = house(
      L.fourthRight,
      L.mansionRight,
      D,
      eave,
      rise,
      wall,
      {foot: level(L.fourthRight, L.mansionRight), trim: flat(C.mansion)},
    );
    const y = doorway(f, 0.95, 0.88, 1.92, yellow, 2);
    slab(b, face, 0.83, y + 1.3, 1.07, y + 1.6, 0.075, black);
    letter(
      face,
      "MANSION HOUSE",
      0.98,
      y + 2.08,
      0.08,
      [1.15, 0.24],
      white,
      flat(0x3a1216),
    );
    lantern(face, 0.3, y + 1.95);
    lights(face, yellow, wall, [[3.35, 0.7, 0.75, 1]], {panes: [2, 2]});
    slab(b, face, 2.9, 0.58, 3.8, 0.78, 0.26, yellow, 0.08);
    windowBox(face, 3.35, 0.86, 0.9);
    const end = f.face("right", wide);
    lights(end, yellow, wall, [[3.9, 1.15, 0.55, 0.85]], {panes: [2, 2]});
    slab(b, end, 3.55, 1, 4.25, 1.2, 0.26, yellow, 0.08);
    windowBox(end, 3.9, 1.28, 0.75);
    const buff = flat(0xc79a68);
    stack(f, wide - 0.35, D / 2, eave + rise, [0.6, 0.7, 0.55], wall, 1, buff);
    pipeDown(f, wide - 0.1, eave - 0.05);
  }

  group.add(b.tiles(townMaterial()));
  return {group, signs};
}
