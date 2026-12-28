import * as THREE from "three";
import {GREYHOUND, MILK_MARKET} from "../config";
import {MeshBuilder, Paint, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Face, Frame, arched, bar, glaze} from "./frame";
import {
  Sash,
  battenLights,
  hipped,
  panelled,
  quoins,
  sash,
  slab,
  wallBetween,
} from "./openings";
import {
  awning,
  bench,
  cafeSet,
  hangingBasket,
  inside,
  lampPost,
  planter,
  pot,
  trail,
  underfoot,
} from "./outside";
import {wallAlong} from "./planting";
import {placard} from "./signs";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The painted houses round the Greyhound: Milk Market Street, the bottom of
// Newman's Mall and the north side of Market Square, off Street View and a
// great many people's photographs. The most looked at corner of the town, so
// each house is built one at a time and not from the kit in buildings.ts.
//
// Every front is measured in metres from its left end, as seen from outside.

type Spot = readonly [number, number];
type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** A butterfly of broken tile, as made and sold here. */
const butterfly =
  (a: string, c: string): Draw =>
  (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(s, 1);
      for (const [x, y, rx, ry, turn] of [
        [w * 0.24, -h * 0.14, w * 0.23, h * 0.24, -0.5],
        [w * 0.17, h * 0.22, w * 0.15, h * 0.2, 0.5],
      ]) {
        ctx.fillStyle = "#24202c";
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = a;
        ctx.beginPath();
        ctx.ellipse(x, y, rx * 0.8, ry * 0.8, turn, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(x, y, rx * 0.4, ry * 0.4, turn, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = "#24202c";
    ctx.fillRect(w * 0.485, h * 0.25, w * 0.03, h * 0.5);
  };

const stoneMad: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  for (const [r, color] of [
    [0.5, "#d9a21e"],
    [0.45, "#d31f6b"],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w * r, h * r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#7fd6d8";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.27}px "Comic Sans MS", "Chalkboard SE", cursive`;
  ctx.fillText("STONE", w / 2, h * 0.46);
  ctx.font = `bold ${h * 0.31}px "Comic Sans MS", "Chalkboard SE", cursive`;
  ctx.fillText("MAD", w / 2, h * 0.76);
};

const banner =
  (ground: string, ink: string, lines: ReadonlyArray<string>): Draw =>
  (ctx, w, h) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    const step = h / (lines.length + 0.6);
    lines.forEach((line, k) => {
      ctx.font = `bold ${step * 0.72}px Georgia, serif`;
      const wide = ctx.measureText(line).width;
      ctx.font = `bold ${step * 0.72 * Math.min(1, (w * 0.86) / wide)}px Georgia, serif`;
      ctx.fillText(line, w / 2, step * (k + 1.02));
    });
  };

export function buildMilkMarket(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const M = MILK_MARKET;
  const C = M.colours;
  const b = new MeshBuilder();
  b.bare(0.25);
  const random = rng(1874);
  const lie = underfoot(streets);
  const group = new THREE.Group();
  const signs: Array<SignSpot> = [];
  const low = -2.2;

  const slate = new Paint(0x54575a, LAYER.slate);
  const roof = (): THREE.Color => vary(slate, random, 0.07);
  const white = new THREE.Color(0xf3f2ed);
  const black = new THREE.Color(0x1b1c1f);
  const stone = new Paint(0x9c978c, LAYER.concrete);
  const render = (c: number): Paint => new Paint(c, LAYER.render);
  const flat = (c: number): THREE.Color => new THREE.Color(c);
  const pink = flat(C.magenta);

  /** A house: four walls and a pitched roof behind the front given. */
  const house = (
    left: Spot,
    right: Spot,
    deep: number,
    eave: number,
    rise: number,
    wall: THREE.Color,
    level = NaN,
  ): {f: Frame; face: Face; wide: number} => {
    const mid: Spot = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
    const hollow = !Number.isNaN(level);
    const foot = hollow
      ? level
      : Math.max(lie(...left), lie(...mid), lie(...right)) + 0.05;
    const {f, wide} = wallBetween(b, left, right, foot);
    if (!hollow) {
      f.pitched({
        u0: 0,
        u1: wide,
        d0: 0,
        d1: deep,
        eave,
        ridge: eave + rise,
        along: "u",
        wall,
        roof,
        over: 0.13,
        trim: black,
        deep: -low,
      });
    }
    return {f, face: f.face("front", 0), wide};
  };
  const letter = (
    face: Face,
    text: string,
    u: number,
    y: number,
    proud: number,
    size: readonly [number, number],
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
      width: size[0],
      height: size[1],
    });
  };
  const lift = (face: Face, by: number): Face => ({
    ...face,
    at: (u, y, p) => face.at(u, y, p + by),
  });
  const picture = (
    face: Face,
    u: number,
    y: number,
    size: readonly [number, number],
    draw: Draw,
    proud = 0.05,
  ): void => {
    const px = Math.round((256 * size[0]) / size[1]);
    group.add(
      placard(face.at(u, y, proud), face.out, ...size, [px * 2, 512], draw, {
        roughness: 0.5,
        transparent: true,
        alphaTest: 0.3,
      }),
    );
  };
  /** Hung square to the wall on a bracket, and read from both sides. */
  const hung = (
    face: Face,
    u: number,
    y: number,
    out: number,
    size: readonly [number, number],
    draw: Draw,
  ): void => {
    const top = y + size[1] / 2 + 0.06;
    pipe(
      b,
      face.at(u, top, 0),
      face.at(u, top, out + size[0] / 2),
      0.018,
      black,
    );
    pipe(
      b,
      face.at(u, top + 0.35, 0),
      face.at(u, top, out * 0.9),
      0.012,
      black,
    );
    const along = face.at(1, 0, 0).sub(face.at(0, 0, 0));
    for (const s of [-1, 1]) {
      const way = along.clone().multiplyScalar(s);
      group.add(
        placard(
          face.at(u, y, out).addScaledVector(way, 0.02),
          way,
          ...size,
          [Math.round((512 * size[0]) / size[1]), 512],
          draw,
          {roughness: 0.5, transparent: true, alphaTest: 0.3},
        ),
      );
    }
  };
  const windowBox = (face: Face, u: number, y: number, long: number): void => {
    const along = face.at(1, 0, 0).sub(face.at(0, 0, 0));
    trail(b, face.at(u, y, 0.14), along, long, random);
  };
  /** A window of the usual kind: painted frame, painted surround, a sill. */
  const lights = (
    face: Face,
    paint: THREE.Color,
    rim: THREE.Color,
    list: ReadonlyArray<readonly [number, number, number, number]>,
    more: Partial<Sash> = {},
  ): void => {
    for (const [at, sill, wide, tall] of list) {
      sash(b, face, {
        at,
        sill,
        wide,
        tall,
        panes: [3, 4],
        frame: paint,
        rim: 0.07,
        stone: rim,
        ledge: true,
        ...more,
      });
    }
  };
  /** A strip of another colour along the foot of a wall. */
  const skirt = (face: Face, u0: number, u1: number, c: THREE.Color): void =>
    slab(b, face, u0, low, u1, 0.32, 0.03, c);

  // ---- the bookshop: purple, on the bend ----------------------------------
  {
    const {f, face, wide} = house(
      M.bookLeft,
      M.bookRight,
      7.5,
      5.15,
      2.3,
      render(C.purple),
    );
    const shade = flat(C.purple).multiplyScalar(0.7);
    lights(face, white, shade, [
      [2.9, 3.45, 0.85, 1.35],
      [5.95, 3.45, 0.85, 1.35],
    ]);
    // The way up to the flat, behind an iron gate.
    bar(b, face, 0.35, 0, 1.25, 2.25, 0.02, flat(0x0d0d10));
    for (let k = 0; k <= 8; k++) {
      const u = 0.35 + (k * 0.9) / 8;
      pipe(b, face.at(u, 0.05, 0.06), face.at(u, 2.25, 0.06), 0.012, black);
    }
    for (const y of [0.2, 1.1, 2.1]) {
      pipe(b, face.at(0.35, y, 0.06), face.at(1.25, y, 0.06), 0.016, black);
    }
    slab(b, face, 1.75, 2.62, wide - 0.1, 3.12, 0.16, black);
    slab(b, face, 1.7, 3.12, wide - 0.05, 3.2, 0.24, black);
    letter(face, "bookstór", 3.35, 2.87, 0.17, [2.1, 0.38], white, black);
    letter(
      face,
      "New & Used Books",
      5.95,
      2.86,
      0.17,
      [1.35, 0.2],
      white,
      black,
    );
    const [g0, g1] = [1.95, 4.85];
    glaze(b, "square", face, (g0 + g1) / 2, 0.75, (g1 - g0) / 2, 1.85, 0.03);
    battenLights(b, face, [g0, g1], [0.75, 2.6], [3, 1], 0.1, 0.09, black);
    slab(b, face, 1.78, 0, 1.95, 2.62, 0.12, black);
    slab(b, face, 4.85, 0, 5.02, 2.62, 0.12, black);
    slab(b, face, g0 - 0.05, 0.6, g1 + 0.05, 0.75, 0.32, black);
    // Books, on the sill and pegged up on strings inside.
    const covers = [
      0xc8442f, 0x2f6f8f, 0xe3b23c, 0xf0ead8, 0x4f7f4a, 0x8a3f6f, 0xdd7f3a,
    ];
    for (let u = g0 + 0.06; u < g1 - 0.1;) {
      const w = 0.05 + random() * 0.09;
      const c = flat(covers[Math.floor(random() * covers.length)]);
      slab(b, face, u, 0.77, u + w, 0.93 + random() * 0.1, 0.26, c, 0.1);
      u += w + 0.012;
    }
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 9; k++) {
        const u = g0 + 0.22 + k * 0.3 + random() * 0.05;
        const y = 1.25 + row * 0.42 - Math.sin((k / 8) * Math.PI) * 0.07;
        const c = flat(covers[Math.floor(random() * covers.length)]);
        bar(b, face, u, y, u + 0.15, y + 0.2, 0.036, c.lerp(white, 0.35));
      }
    }
    slab(b, face, 5.5, 0, 5.62, 2.62, 0.12, black);
    slab(b, face, wide - 0.22, 0, wide - 0.1, 2.62, 0.12, black);
    bar(b, face, 5.62, 0, wide - 0.22, 2.6, 0.02, flat(0x101114));
    slab(b, face, 5.72, 0.1, 6.55, 2.1, 0.05, black);
    glaze(b, "square", face, 6.13, 0.35, 0.33, 1.6, 0.06);
    hangingBasket(b, face, 5.25, 2.35, random);
    letter(face, "NEWMAN'S MALL", 1.35, 3.75, 0.03, [0.85, 0.2], black, white);
    // Two rooflights, and its stack against the end wall.
    for (const u of [2.2, 5]) {
      const at = (x: number, d: number): THREE.Vector3 =>
        f.at(x, d, 5.15 + (d / 3.75) * 2.3 + 0.12);
      b.quad(
        at(u - 0.35, 1.3),
        at(u + 0.35, 1.3),
        at(u + 0.35, 2.3),
        at(u - 0.35, 2.3),
        f.front.clone().multiplyScalar(2.3).setY(3.75),
        flat(0x28333d),
      );
    }
    f.box(0.35, 3.75, 6.2, 0.7, 1.1, 2.4, new Paint(0x4b4d51, LAYER.render));
    f.box(0.35, 3.75, 8.6, 0.85, 1.25, 0.12, stone);
    skirt(face, 1.3, 1.78, flat(C.purple));
  }

  // ---- the aqua cottages up the Mall --------------------------------------
  {
    const {face, wide} = house(
      M.bookRight,
      M.aquaRight,
      6.2,
      4.9,
      2.1,
      render(C.aqua),
    );
    const rim = flat(C.aqua).multiplyScalar(0.85);
    lights(face, white, white, [
      [1.3, 0.8, 0.95, 1.35],
      [5.6, 0.8, 0.8, 1.25],
    ]);
    lights(face, white, rim, [
      [2.3, 3.2, 0.72, 1.2],
      [4, 3.2, 0.72, 1.2],
      [6.1, 3.2, 0.72, 1.2],
    ]);
    for (let k = 0; k <= 9; k++) {
      const u = 0.8 + (k * 1) / 9;
      pipe(b, face.at(u, 0.72, 0.16), face.at(u, 1.75, 0.16), 0.009, white);
    }
    panelled(b, face, 3.05, 0, 0.88, 2.05, flat(0xb3253f), 3);
    slab(b, face, 2.52, 2.05, 3.58, 2.17, 0.07, white);
    pipe(b, face.at(4.8, low, 0.07), face.at(4.8, 4.8, 0.07), 0.045, black);
    skirt(face, 0, wide, flat(0x9fb8b4));
  }

  // ---- Stone Mad: the orange corner ---------------------------------------
  {
    const orange = render(C.orange);
    const gold = flat(C.gold);
    const eave = 5.55;
    // One level for both sides of it, or its eaves would not meet.
    const foot =
      Math.max(
        ...[M.corner, M.limeLeft, M.plumRight].map(p => lie(p[0], p[1])),
      ) + 0.05;
    const lane = house(M.corner, M.limeLeft, 1, eave, 1, orange, foot);
    const mall = house(M.plumRight, M.corner, 1, eave, 1, orange, foot);
    bar(b, lane.face, 0.35, low, lane.wide, eave, 0, orange);
    bar(b, mall.face, 0, low, mall.wide - 0.35, eave, 0, orange);
    // The corner itself is rounded off between the two.
    const p = mall.face.at(mall.wide - 0.35, 0, 0);
    const q = lane.face.at(0.35, 0, 0);
    const tip = lane.face.at(0, 0, 0);
    let from = p.clone();
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      const to = p
        .clone()
        .multiplyScalar((1 - t) ** 2)
        .addScaledVector(tip, 2 * t * (1 - t))
        .addScaledVector(q, t * t);
      const n = mall.face.out.clone().lerp(lane.face.out, t - 1 / 12);
      const at = (o: THREE.Vector3, y: number): THREE.Vector3 =>
        o.clone().setY(foot + y);
      b.quad(
        at(from, low),
        at(to, low),
        at(to, eave),
        at(from, eave),
        n,
        orange,
      );
      b.quad(
        at(from, low).addScaledVector(n, 0.05),
        at(to, low).addScaledVector(n, 0.05),
        at(to, 0.36).addScaledVector(n, 0.05),
        at(from, 0.36).addScaledVector(n, 0.05),
        n,
        gold,
      );
      from = to;
    }
    skirt(lane.face, 0.3, lane.wide, gold);
    skirt(mall.face, 0, mall.wide - 0.3, gold);
    // Its roof goes up to a ridge at the back, from both streets.
    const y = lane.f.foot;
    const up = (s: Spot, h: number, o: THREE.Vector3): THREE.Vector3 =>
      new THREE.Vector3(s[0], y + h, s[1]).addScaledVector(o, 0.15);
    const ridge = eave + 1.9;
    const r0 = lane.f.at(lane.wide, 3.6, ridge);
    const r1 = mall.f.at(0, 3.45, ridge);
    const e0 = up(M.limeLeft, eave, lane.face.out);
    const e1 = up(M.corner, eave, lane.face.out.clone().add(mall.face.out));
    const e2 = up(M.plumRight, eave, mall.face.out);
    const hip = r0.clone().lerp(r1, 0.5);
    b.quad(e1, e0, r0, hip, lane.face.out.clone().setY(1.6), roof());
    b.quad(e2, e1, hip, r1, mall.face.out.clone().setY(1.6), roof());
    const back = up(M.backCorner, eave, new THREE.Vector3());
    b.tri(r0, r1, back, {x: 0.4, y: 1, z: 0}, slate);
    for (const [s, e] of [
      [e0, e1],
      [e1, e2],
    ]) {
      pipe(b, s, e, 0.06, black);
    }

    /** One of the yellow frames, with its scrolls and pink capping. */
    const surround = (
      face: Face,
      u0: number,
      u1: number,
      y0: number,
      y1: number,
    ): void => {
      slab(b, face, u0, y0, u0 + 0.16, y1, 0.09, gold);
      slab(b, face, u1 - 0.16, y0, u1, y1, 0.09, gold);
      slab(b, face, u0 - 0.02, y1, u1 + 0.02, y1 + 0.42, 0.12, gold);
      slab(b, face, u0 + 0.16, y1 + 0.42, u1 - 0.16, y1 + 0.48, 0.22, pink);
      for (const u of [u0 + 0.08, u1 - 0.08]) {
        slab(b, face, u - 0.12, y1 - 0.06, u + 0.12, y1 + 0.52, 0.2, gold);
        slab(b, face, u - 0.16, y1 + 0.52, u + 0.16, y1 + 0.6, 0.26, pink);
      }
    };
    // On the lane: a window full of flowers, and a butterfly.
    surround(lane.face, 1, 2.45, 0.7, 2.35);
    glaze(b, "square", lane.face, 1.73, 0.85, 0.57, 1.5, 0.03);
    slab(b, lane.face, 1.16, 2.02, 2.29, 2.1, 0.06, gold);
    slab(b, lane.face, 1.7, 2.1, 1.76, 2.35, 0.06, gold);
    slab(b, lane.face, 0.92, 0.7, 2.53, 0.85, 0.16, gold);
    windowBox(lane.face, 1.73, 0.92, 1);
    picture(
      lane.face,
      3.05,
      1.65,
      [0.62, 0.55],
      butterfly("#2f8fb8", "#e8a531"),
    );
    hung(lane.face, lane.wide - 0.12, 2.75, 0.75, [1.12, 0.98], stoneMad);
    lights(lane.face, pink, pink, [[2.35, 3.6, 0.95, 1.5]]);
    hangingBasket(b, lane.face, 0.6, 3, random);
    // On the Mall: its shop window and its pink door, under one name.
    const m = mall.face;
    const shop = [0.75, 3.15] as const;
    surround(m, ...shop, 0.55, 2.4);
    const name = (shop[0] + shop[1]) / 2;
    letter(
      m,
      "STONE MAD GALLERY",
      name,
      2.62,
      0.13,
      [1.7, 0.26],
      flat(0xa3224a),
      gold,
    );
    glaze(b, "square", m, 1.45, 0.75, 0.52, 1.6, 0.03);
    slab(b, m, 0.85, 0.6, 2.05, 0.75, 0.2, gold);
    slab(b, m, 1.98, 0.02, 2.12, 2.4, 0.09, gold);
    slab(b, m, 2.99, 0, 3.15, 0.56, 0.09, gold);
    panelled(b, m, 2.56, 0.02, 0.84, 2, pink, 2);
    glaze(b, "square", m, 2.56, 1.1, 0.28, 0.75, 0.07);
    lights(m, pink, pink, [[2.1, 3.6, 1.05, 1.55]]);
    for (const [u, h] of [
      [0.85, 2.3],
      [1.45, 2.4],
      [2.05, 2.35],
      [2.75, 2.3],
      [3.1, 2.1],
      [0.75, 1.9],
      [3.12, 1.7],
    ]) {
      windowBox(m, u, h, 0.65);
    }
    hangingBasket(b, m, 0.35, 2.9, random);
    hangingBasket(b, m, 3.65, 2.9, random);
    const glazes = [0x2f6f66, 0x34508a, 0x8b5a35, 0x3f7f86, 0x9b4a2f];
    for (const [u, o, size] of [
      [0.25, 0.4, 0.42],
      [0.75, 0.55, 0.36],
      [1.2, 0.5, 0.44],
      [1.7, 0.6, 0.32],
      [3.4, 0.45, 0.46],
      [3.8, 0.7, 0.36],
      [4.1, 0.5, 0.42],
    ]) {
      const at = m.at(u, 0, o);
      at.y = lie(at.x, at.z);
      pot(b, at, size, flat(glazes[Math.floor(random() * 5)]), random);
    }
  }

  // ---- Stone Mad: the lime green house ------------------------------------
  {
    const {f, face, wide} = house(
      M.limeLeft,
      M.limeRight,
      8.5,
      5.55,
      2.2,
      render(C.lime),
    );
    lights(face, pink, pink, [
      [1.75, 3.55, 0.9, 1.5],
      [5.15, 3.55, 0.9, 1.5],
    ]);
    lights(face, pink, pink, [[1.75, 1, 0.95, 1.45]]);
    windowBox(face, 1.75, 1.02, 1);
    skirt(face, 0, wide, pink);
    picture(face, 0.6, 1.95, [0.6, 0.52], butterfly("#c9609a", "#6fc3c0"));
    picture(face, 3.15, 1.85, [0.72, 0.66], stoneMad);
    // The arched porch, up two pink steps, with a gate like lace.
    const way = 4.85;
    arched(b, "round", face, way, 0.3, 0.68, 2.25, 0.02, flat(0x3a1226));
    arched(b, "round", face, way, 0.3, 0.68, 2.25, 0.09, pink, 0.16);
    const lilac = flat(0x8a4f9c);
    for (const r of [0.62, 0.42, 0.24]) {
      arched(b, "round", face, way, 0.45, r - 0.03, 1.4 + r, 0.05, lilac, 0.03);
    }
    for (let k = 0; k < 9; k++) {
      const u = way - 0.56 + k * 0.14;
      pipe(b, face.at(u, 0.4, 0.04), face.at(u, 1.75, 0.04), 0.01, lilac);
    }
    for (const u of [way - 1, way + 1]) {
      hangingBasket(b, face, u, 2.65, random);
    }
    f.box(way - 0.25, -0.62, low, 2.7, 1.24, 0.3 - low, stone);
    f.box(way + 1.25, -0.75, low, 0.55, 1.5, 0.15 - low, pink);
    f.box(way - 0.25, -1.27, low, 2.7, 0.1, 0.34 - low, pink);
    const rail = (u: number, y: number): THREE.Vector3 => f.at(u, -1.27, y);
    for (const y of [0.5, 1.15]) {
      pipe(b, rail(way - 1.6, y), rail(way + 0.55, y), 0.018, pink);
    }
    for (let k = 0; k <= 16; k++) {
      const u = way - 1.6 + (k * 2.15) / 16;
      pipe(b, rail(u, 0.34), rail(u, 1.15), 0.01, pink);
    }
    pot(b, f.at(way + 0.75, -0.35, 0.3), 0.3, flat(0x7a5538), random);
    pot(b, f.at(way - 1.1, -0.35, 0.3), 0.3, flat(0x7a5538), random);
    pipe(
      b,
      face.at(0.04, low, 0.07),
      face.at(0.04, 5.45, 0.07),
      0.045,
      flat(C.orange),
    );
  }

  // ---- raspberry over a yellow arch and a green one -----------------------
  {
    const rasp = render(C.raspberry);
    const {f, face, wide} = house(
      M.limeRight,
      M.iceRight,
      7.6,
      5.75,
      2.3,
      rasp,
    );
    const over = lift(face, 0.04);
    const split = 2.15;
    const blue = flat(0x274b9c);
    slab(b, face, 0, low, split, 2.95, 0.04, render(C.yellow));
    slab(b, face, split, low, wide, 2.95, 0.04, render(C.leaf));
    const arch = (
      u: number,
      half: number,
      tall: number,
      leaves: number,
    ): void => {
      glaze(b, "round", over, u, 0.1, half, tall, 0.02);
      arched(
        b,
        "round",
        over,
        u,
        0.1,
        half - 0.06,
        tall - 0.06,
        0.07,
        blue,
        0.08,
      );
      for (let k = 1; k < leaves; k++) {
        const x = u - half + (2 * half * k) / leaves;
        slab(
          b,
          over,
          x - 0.035,
          0.1,
          x + 0.035,
          0.1 + tall - half * 0.95,
          0.07,
          blue,
        );
      }
      const spring = 0.1 + tall - half;
      for (const y of [0.1, 0.55, 1.05, spring - 0.06]) {
        slab(b, over, u - half, y, u + half, y + 0.07, 0.065, blue);
      }
    };
    arch(1.15, 0.82, 2.6, 4);
    arch(split + 1.25, 0.98, 2.5, 5);
    hung(
      over,
      0.2,
      3.05,
      0.5,
      [0.75, 0.55],
      banner("#2f6fb0", "#ffffff", ["Joanne Daly", "Kinsale", "Chiropractic"]),
    );
    slab(b, over, 0.14, 1, 0.3, 1.9, 0.02, flat(0x3f86c4));
    awningStripes(b, face, split + 0.1, wide - 0.05, 3.2);
    lights(face, white, white, [[2.35, 3.55, 1.15, 1.5]], {panes: [2, 2]});
    // Its dormer, white boards and small panes.
    f.pitched({
      u0: 1.5,
      u1: 3.2,
      d0: 0.55,
      d1: 3.2,
      eave: 7.35,
      ridge: 8.05,
      along: "d",
      wall: new Paint(0xeeeeea, LAYER.boards),
      roof,
      over: 0.16,
      trim: white,
      deep: -5.8,
    });
    lights(f.face("front", 0.54), white, white, [[2.35, 6.25, 1.35, 0.95]], {
      panes: [4, 2],
      ledge: false,
    });
  }

  // ---- the raspberry gable, and Wild & Tame round the corner --------------
  {
    const rasp = render(C.raspberry);
    const {f, face, wide} = house(
      M.streetLeft,
      M.streetRight,
      6.9,
      8.35,
      2.5,
      rasp,
    );
    const navy = flat(C.navy);
    const sky = flat(0x4f8fc4);
    const gable = f.face("left", 0);
    // Seen from the lane, back is on the left: these count back from there.
    lights(
      gable,
      white,
      sky,
      [
        [5, 3.35, 0.95, 1.55],
        [5, 6, 0.95, 1.5],
      ],
      {panes: [2, 2]},
    );
    panelled(b, gable, 4.6, 0, 0.95, 2.15, navy, 2);
    slab(b, gable, 0, low, 6.9, 0.3, 0.05, flat(0x2a2740));
    // Stripes and signs painted along the bottom of the wall.
    const stripes = [0xe8762f, 0xe85d94, 0x26305e, 0xf0b63a, 0x3f9fb0];
    for (let k = 0; k < 12; k++) {
      const u = 0.25 + k * 0.3;
      const h = 1.1 + 0.5 * Math.sin(k * 0.9);
      bar(b, gable, u, 0.32, u + 0.26, 0.32 + h, 0.02, flat(stripes[k % 5]));
    }
    const vine = new Paint(0x55743a, LAYER.foliage);
    for (let k = 0; k < 46; k++) {
      const t = random();
      const p = gable.at(
        3.2 + t * 2.6 + random() * 0.3,
        2.3 + random() * 0.8,
        0.12,
      );
      drum(b, p.x, p.y, p.z, 0.05, 0.22, 0.14, 6, vine, vine);
      drum(b, p.x, p.y + 0.14, p.z, 0.22, 0.03, 0.16, 6, vine, vine);
    }
    pipe(
      b,
      gable.at(5.4, 0, 0.1),
      gable.at(5.3, 2.5, 0.12),
      0.05,
      new Paint(0x6b5138, LAYER.bark),
    );

    for (const y of [3.75, 6.2]) {
      lights(
        face,
        white,
        sky,
        [
          [1.7, y, 0.95, y > 5 ? 1.35 : 1.6],
          [4.4, y, 0.95, y > 5 ? 1.35 : 1.6],
          [7.1, y, 0.95, y > 5 ? 1.35 : 1.6],
        ],
        {panes: [2, 4]},
      );
    }
    slab(b, face, 0.3, 0.75, 5.2, 3.05, 0.08, white);
    const shop = lift(face, 0.08);
    glaze(b, "square", shop, 2.2, 0.85, 1.6, 1.75, 0.03);
    battenLights(b, shop, [0.6, 3.8], [0.85, 2.6], [8, 4], 0.05, 0.07, navy);
    panelled(b, shop, 4.55, 0, 0.95, 2.15, navy, 3);
    slab(b, shop, 0.25, 2.68, 5.25, 3.12, 0.12, navy);
    letter(shop, "WILD + Tame", 2.75, 2.9, 0.13, [2.4, 0.32], white, navy);
    for (let k = 0; k < 16; k++) {
      const u = 0.35 + k * 0.23;
      bar(b, face, u, 0.05, u + 0.2, 0.74, 0.06, flat(stripes[k % 3]));
    }
    lights(face, white, sky, [[6.9, 0.95, 1.3, 1.5]], {panes: [3, 3]});
    pipe(
      b,
      face.at(wide - 0.08, low, 0.07),
      face.at(wide - 0.08, 8.2, 0.07),
      0.045,
      black,
    );
    f.box(0.4, 3.45, 9.6, 0.75, 1.3, 2.3, rasp);
    f.box(0.4, 3.45, 11.9, 0.9, 1.45, 0.14, stone);
  }

  // ---- the plum house on the Mall, and the three small ones past it -------
  {
    const plum = house(M.plumLeft, M.plumRight, 7.8, 5.1, 2.1, render(C.plum));
    const lime = flat(0x9fc63b);
    lights(plum.face, white, flat(C.plum).multiplyScalar(0.8), [
      [1.7, 3.3, 0.85, 1.25],
      [5, 3.3, 0.85, 1.25],
    ]);
    const [a, c] = [2.7, 5.9];
    slab(b, plum.face, a - 0.18, 0, a, 2.5, 0.1, lime);
    slab(b, plum.face, c, 0, c + 0.18, 2.5, 0.1, lime);
    slab(b, plum.face, a - 0.22, 2.5, c + 0.22, 2.95, 0.14, lime);
    slab(b, plum.face, a - 0.28, 2.95, c + 0.28, 3.04, 0.24, lime);
    slab(b, plum.face, a, 0, c, 0.7, 0.06, lime);
    glaze(b, "square", plum.face, a + 1.1, 0.75, 1.05, 1.7, 0.03);
    battenLights(
      b,
      plum.face,
      [a + 0.05, a + 2.15],
      [0.75, 2.45],
      [3, 2],
      0.06,
      0.07,
      lime,
    );
    panelled(b, plum.face, a + 2.68, 0, 0.88, 2.1, lime, 3);
    skirt(plum.face, 0, plum.wide, flat(C.plum).multiplyScalar(0.6));

    const small: ReadonlyArray<readonly [Spot, Spot, number, number, number]> =
      [
        [M.mall[1], M.plumLeft, C.lilac, 0x5a4d72, 0xf1f0ea],
        [M.mall[2], M.mall[1], C.butter, 0x2f5a8a, 0xf1f0ea],
        [M.mall[3], M.mall[2], C.cobalt, 0xc23a2f, 0xf1f0ea],
      ];
    for (const [l, r, wall, door, trim] of small) {
      const {face, wide} = house(l, r, 7.5, 4.55, 2, render(wall));
      const t = flat(trim);
      lights(face, t, t, [
        [wide * 0.26, 0.85, 0.85, 1.25],
        [wide * 0.26, 3.05, 0.78, 1.05],
        [wide * 0.74, 3.05, 0.78, 1.05],
      ]);
      panelled(b, face, wide * 0.72, 0, 0.86, 2.02, flat(door), 3);
      slab(
        b,
        face,
        wide * 0.72 - 0.53,
        2.02,
        wide * 0.72 + 0.53,
        2.12,
        0.07,
        t,
      );
      skirt(face, 0, wide, flat(wall).multiplyScalar(0.55));
      windowBox(face, wide * 0.26, 0.88, 0.9);
    }
  }

  // ---- the teal cafe ------------------------------------------------------
  {
    const teal = render(C.teal);
    const red = flat(C.red);
    const {f, face, wide} = house(
      M.tealLeft,
      M.tealRight,
      M.tealDeep,
      5.5,
      1.5,
      teal,
    );
    lights(face, red, red, [
      [1.15, 3.35, 0.72, 1.6],
      [6.35, 3.3, 1.1, 1.75],
    ]);
    lights(face, red, red, [[3.9, 1.05, 1.05, 1.2]], {panes: [2, 2]});
    panelled(b, face, 1.5, 0, 0.9, 2.1, red, 2);
    awning(
      b,
      face,
      0.95,
      2.05,
      2.95,
      0.6,
      0.45,
      0.04,
      new Paint(0x4d5156, LAYER.slate),
    );
    slab(b, face, 5.35, 2.55, 9.35, 2.95, 0.16, red);
    slab(b, face, 5.3, 2.95, 9.4, 3.02, 0.24, red);
    panelled(b, face, 6.05, 0, 0.95, 2.45, red, 2);
    glaze(b, "square", face, 6.05, 1.15, 0.33, 1.1, 0.07);
    glaze(b, "square", face, 7.95, 0.95, 1.35, 1.55, 0.03);
    battenLights(b, face, [6.6, 9.3], [0.95, 2.5], [3, 2], 0.09, 0.08, red);
    slab(b, face, 6.5, 0.85, 9.4, 0.95, 0.15, red);
    hung(
      face,
      0.12,
      4.1,
      0.62,
      [0.8, 1.25],
      banner("#a92430", "#f3e2c4", [
        "the",
        "Milk",
        "Market",
        "Café",
        "Good Food Daily",
      ]),
    );
    const end = f.face("right", wide);
    slab(b, end, 0.7, 2.6, 4.9, 3, 0.1, red);
    letter(
      end,
      "The Milk Market",
      2.8,
      2.8,
      0.11,
      [2.6, 0.3],
      flat(0xf3e2c4),
      red,
    );
    lights(end, red, red, [[2.6, 1, 1.5, 1.5]]);
    lights(end, red, red, [[2, 3.5, 0.65, 1.35]]);
    pipe(b, end.at(0.12, low, 0.07), end.at(0.12, 5.4, 0.07), 0.05, black);
    const s = f.at(wide - 0.45, M.tealDeep / 2, 6);
    b.box(s.x, s.y, s.z, f.right.x, f.right.z, 0.7, 0.7, 1.7, teal);
    drum(b, s.x, s.y + 1.7, s.z, 0.16, 0.14, 0.4, 10, stone);
    // A milk churn, painted with flowers, by the door.
    const at = face.at(9, 0, 0.45);
    at.y = lie(at.x, at.z);
    drum(b, at.x, at.y, at.z, 0.2, 0.2, 0.5, 14, black);
    drum(b, at.x, at.y + 0.5, at.z, 0.2, 0.12, 0.13, 14, black);
    drum(b, at.x, at.y + 0.63, at.z, 0.15, 0.17, 0.1, 14, black);
    drum(b, at.x, at.y + 0.2, at.z, 0.204, 0.204, 0.1, 14, red);
  }

  // ---- the old stone market house at the end of the lane ------------------
  {
    const rubble = new Paint(0x7d7264, LAYER.stone);
    const teal = render(C.teal);
    const red = flat(C.red);
    const brick = new Paint(0x8a5a48, LAYER.brick);
    const foot = Math.max(lie(...M.stoneLeft), lie(...M.tealLeft)) + 0.05;
    const {f, wide} = wallBetween(b, M.stoneLeft, M.tealLeft, foot);
    const D = M.tealDeep;
    const eave = 3.05;
    const face = f.face("front", 0);
    const end = f.face("left", 0);
    bar(b, face, 0, low, wide, eave, 0, rubble);
    bar(b, end, 0, low, D, eave, 0, teal);
    bar(b, f.face("back", D), 0, low, wide, eave, 0, rubble);
    bar(b, f.face("right", wide), 0, low, D, eave, 0, teal);
    hipped(b, f, [0, wide], [0, D], eave, 5, 0.35, slate, black, random);
    quoins(b, face, 0, 0, eave - 0.1, 1, teal, 0.03);
    slab(b, face, 0.4, 0.55, wide - 0.2, 0.72, 0.12, teal);
    for (const u of [2.15, 5.1]) {
      const half = 1.02;
      const tall = 1.75;
      glaze(b, "round", face, u, 0.72, half, tall, 0.03);
      arched(
        b,
        "round",
        face,
        u,
        0.72,
        half - 0.08,
        tall - 0.08,
        0.09,
        red,
        0.09,
      );
      arched(
        b,
        "round",
        face,
        u,
        0.72,
        half + 0.02,
        tall + 0.02,
        0.05,
        brick,
        0.26,
      );
      const spring = 0.72 + tall - half;
      slab(
        b,
        face,
        u - half,
        spring - 0.04,
        u + half,
        spring + 0.04,
        0.08,
        red,
      );
      slab(b, face, u - half, 0.72, u + half, 0.8, 0.08, red);
      for (const x of [-0.5, 0, 0.5]) {
        slab(b, face, u + x - 0.03, 0.72, u + x + 0.03, spring, 0.075, red);
      }
      for (const a of [30, 60, 90, 120, 150]) {
        const t = (a * Math.PI) / 180;
        const on = (r: number): THREE.Vector3 =>
          face.at(u + Math.cos(t) * r, spring + Math.sin(t) * r, 0.06);
        pipe(b, on(0.22), on(half - 0.03), 0.024, red);
      }
      for (const r of [0.2, 0.58]) {
        arched(b, "round", face, u, spring, r, r, 0.08, red, 0.05);
      }
    }
    // The end on Market Street has the way in, and its name over it.
    slab(b, end, 0.3, 2.5, D - 0.3, 2.95, 0.12, red);
    letter(
      end,
      "Milk Market Café",
      D / 2,
      2.72,
      0.13,
      [3, 0.32],
      flat(0xf3e2c4),
      red,
    );
    glaze(b, "square", end, 3.6, 0.8, 0.95, 1.6, 0.03);
    battenLights(b, end, [2.65, 4.55], [0.8, 2.4], [4, 3], 0.06, 0.07, red);
    slab(b, end, 2.55, 0.7, 4.65, 0.8, 0.14, red);
    panelled(b, end, 1.35, 0, 0.95, 2.25, red, 2);
    for (const u of [0.42, 2.25]) {
      slab(b, end, u - 0.08, 0, u + 0.08, 2.5, 0.06, red);
    }
  }

  // ---- the pale blue house next to the Market Bar -------------------------
  {
    const pale = render(C.pale);
    const red = flat(C.red);
    const {face, wide} = house(GREYHOUND.south, M.paleRight, 9, 8.3, 1.7, pale);
    lights(
      face,
      red,
      flat(C.pale).multiplyScalar(0.8),
      [
        [1.3, 3.8, 0.95, 1.65],
        [4, 3.8, 0.95, 1.65],
        [1.3, 6.3, 0.95, 1.4],
        [4, 6.3, 0.95, 1.4],
      ],
      {panes: [2, 2]},
    );
    for (const [a, c] of [
      [0.15, 2.35],
      [2.75, wide - 0.2],
    ]) {
      slab(b, face, a, 2.45, c, 2.8, 0.09, red);
      for (const u of [a, c]) {
        slab(b, face, u - 0.07, 0, u + 0.07, 2.5, 0.08, red);
      }
    }
    panelled(b, face, 0.72, 0, 0.86, 2.02, red, 2);
    panelled(b, face, 1.8, 0, 0.86, 2.02, red, 2);
    glaze(b, "square", face, 1.26, 2.08, 1, 0.34, 0.04);
    glaze(b, "square", face, 3.98, 0.8, 1.12, 1.6, 0.03);
    battenLights(b, face, [2.86, 5.1], [0.8, 2.4], [3, 1], 0.09, 0.08, red);
    slab(b, face, 2.8, 0, wide - 0.2, 0.75, 0.05, red);
    quoins(b, face, wide, 3, 8.2, -1, flat(C.pale).multiplyScalar(0.9));
    // The round iron plates that tie the front to the floors.
    for (const [u, y] of [
      [0.35, 5.8],
      [2.65, 5.8],
      [4.9, 5.8],
      [2.65, 3.4],
      [2.65, 7.9],
    ]) {
      const p = face.at(u, y, 0);
      const q = face.at(u, y, 0.05);
      pipe(b, p, q, 0.17, flat(C.pale).multiplyScalar(0.85));
      pipe(b, p, face.at(u, y, 0.08), 0.04, black);
    }
  }

  // ---- Elasnik, blue on blue ----------------------------------------------
  {
    const sky = render(C.sky);
    const royal = flat(C.royal);
    const {f, face, wide} = house(M.skyLeft, M.skyRight, 8.6, 8.2, 2.6, sky);
    lights(
      face,
      white,
      white,
      [
        [2.35, 3.95, 1.9, 1.5],
        [2.35, 6.25, 1.9, 1.35],
      ],
      {panes: [6, 4], rim: 0.13},
    );
    lights(
      face,
      white,
      white,
      [
        [6.2, 3.95, 1.1, 1.5],
        [6.2, 6.25, 1.1, 1.35],
      ],
      {panes: [4, 4], rim: 0.13},
    );
    for (const u of [2.35, 6.2]) {
      f.pitched({
        u0: u - 0.75,
        u1: u + 0.75,
        d0: 0.35,
        d1: 3.4,
        eave: 9.75,
        ridge: 10.45,
        along: "d",
        wall: sky,
        roof,
        over: 0.14,
        trim: white,
        deep: -8.2,
      });
      lights(f.face("front", 0.34), white, white, [[u, 8.7, 0.95, 0.95]], {
        ledge: false,
      });
    }
    slab(b, face, 0, 2.75, wide, 3.2, 0.14, royal);
    slab(b, face, -0.05, 3.2, wide + 0.05, 3.29, 0.24, royal);
    letter(face, "Elasnik", 4.2, 2.98, 0.15, [1.9, 0.4], white, royal);
    for (const u of [0.16, 1.55, 6.45, wide - 0.16]) {
      slab(b, face, u - 0.16, low, u + 0.16, 2.8, 0.13, royal);
    }
    slab(b, face, 0, low, wide, 0.3, 0.08, royal);
    slab(b, face, 1.7, 0.3, 6.3, 0.75, 0.05, white);
    slab(b, face, 1.75, 0.72, 6.25, 0.84, 0.17, royal);
    glaze(b, "square", face, 4, 0.9, 2.15, 1.75, 0.03);
    battenLights(b, face, [1.85, 6.15], [0.9, 2.65], [4, 1], 0.09, 0.08, white);
    bar(b, face, 0.4, 0, 1.35, 2.7, 0.02, black);
    glaze(b, "square", face, 0.87, 0.1, 0.42, 2.1, 0.04);
    panelled(b, face, 7.05, 0, 0.82, 2.05, royal, 3);
    f.box(wide - 0.4, 4.3, 10.2, 0.75, 1.3, 1.9, sky);
    f.box(wide - 0.4, 4.3, 12.1, 0.9, 1.45, 0.14, sky);
    for (const d of [4, 4.6]) {
      const p = f.at(wide - 0.4, d, 12.24);
      drum(b, p.x, p.y, p.z, 0.12, 0.1, 0.4, 10, flat(0xb5643c));
    }
    pipe(
      b,
      face.at(wide - 0.05, low, 0.07),
      face.at(wide - 0.05, 8.1, 0.07),
      0.05,
      black,
    );
  }

  // ---- the low walls in front of Marian Terrace ---------------------------
  M.walls.forEach(([from, to, color]) => {
    const wall = new Paint(color, LAYER.render);
    wallAlong(b, [from, to], lie, 0.95, 0.2, wall, stone);
    for (const [x, z] of [from, to]) {
      b.box(x, lie(x, z) - 0.3, z, 1, 0, 0.34, 0.34, 1.45, wall);
    }
  });

  // ---- what stands about in the lane --------------------------------------
  const ground = ([x, z]: Spot): THREE.Vector3 =>
    new THREE.Vector3(x, lie(x, z), z);
  M.tables.forEach(p => cafeSet(b, ground(p), random() * 6, 4, lie));
  M.planters.forEach(p => planter(b, ground(p), random));
  for (const [x, z, turn, color] of M.benches) {
    bench(b, ground([x, z]), turn, flat(color));
  }
  lampPost(b, ground(M.lamp), 3.9);

  group.add(b.tiles(townMaterial()));
  group.add(paving(streets));
  return {group, signs};
}

/** The blue and white blind over the ice cream shop, half wound out. */
function awningStripes(
  b: MeshBuilder,
  face: Face,
  u0: number,
  u1: number,
  y: number,
): void {
  const n = Math.round((u1 - u0) / 0.17);
  for (let k = 0; k < n; k++) {
    const a = u0 + ((u1 - u0) * k) / n;
    const c = u0 + ((u1 - u0) * (k + 1)) / n;
    const cloth = new THREE.Color(k % 2 ? 0x35508f : 0xf1f1ec);
    awning(b, face, a, c, y, 1.05, 0.5, 0.17, cloth);
  }
}

/** Brick setts wall to wall in the square and the Mall, and grey flags down
 *  Milk Market Street, laid over the ordinary paving; but not on the road. */
function paving(streets: Streets): THREE.Group {
  const M = MILK_MARKET;
  const b = new MeshBuilder();
  b.bare(0.5);
  const brick = new Paint(M.brick, LAYER.setts);
  const flags = new Paint(M.flags, LAYER.flags);
  const lie = underfoot(streets);
  // Worked out along the lane and across it, so that the edge between the
  // two kinds comes out straight.
  const [ax, az] = M.lane[0];
  const [cx, cz] = M.lane[1];
  const long = Math.hypot(cx - ax, cz - az);
  const ux = (cx - ax) / long;
  const uz = (cz - az) / long;
  const spot = (t: number, o: number): Spot => [
    ax + ux * t + uz * o,
    az + uz * t - ux * o,
  ];
  // Four squares meet at every corner, and it is slow to work out.
  const known = new Map<string, THREE.Vector3>();
  const top = (t: number, o: number): THREE.Vector3 => {
    const key = `${t.toFixed(2)},${o.toFixed(2)}`;
    let p = known.get(key);
    if (!p) {
      const [x, z] = spot(t, o);
      p = new THREE.Vector3(x, lie(x, z), z);
      known.set(key, p);
    }
    return p;
  };
  const laid = (t: number, o: number): boolean => {
    const [x, z] = spot(t, o);
    if (!inside(M.square, x, z)) {
      return false;
    }
    const road = streets.at(x, z);
    return !road || road.d > M.offRoad || road.paved > 0.5;
  };
  /** A square of it, or as much of one as there is: quartered at the edges. */
  const lay = (t: number, o: number, s: number): void => {
    const corners = [
      laid(t, o),
      laid(t + s, o),
      laid(t + s, o + s),
      laid(t, o + s),
    ];
    if (!corners.includes(true)) {
      return;
    }
    if (corners.includes(false)) {
      if (s > M.finest) {
        for (const [i, j] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]) {
          lay(t + (i * s) / 2, o + (j * s) / 2, s / 2);
        }
      }
      return;
    }
    const m = t + s / 2;
    const a = o + s / 2;
    const grey = m > 0 && m < long && a > M.laneFrom && a < M.laneTo;
    b.quad(
      top(t, o),
      top(t + s, o),
      top(t + s, o + s),
      top(t, o + s),
      {x: 0, y: 1, z: 0},
      grey ? flags : brick,
    );
  };
  const s = M.laid;
  for (let i = -M.reach; i < M.reach; i++) {
    for (let k = -M.reach; k < M.reach; k++) {
      lay(i * s, k * s, s);
    }
  }
  return b.tiles(townMaterial(), {castShadow: false});
}
