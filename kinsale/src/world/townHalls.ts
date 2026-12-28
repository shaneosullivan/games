import * as THREE from "three";
import {TOWN_LANDMARKS} from "../config";
import {Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Face, Frame, arched, bar, glaze} from "./frame";
import {houseKit} from "./houseKit";
import {
  battenLights,
  battlements,
  block,
  disc,
  panelled,
  quoins,
  slab,
  wallBetween,
} from "./openings";
import {bench, hangingBasket} from "./outside";
import {railing, wallAlong} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The town's public buildings, each by hand: the Methodist church and the
// Temperance Hall side by side on Short Quay, the Commercial Hall that is
// Cronin's, the Municipal Hall over the bowling green, and the convent. Fronts
// are the map's lines; heights and openings are off Street View and
// photographs. Nobody has photographed most of their backs.

type Kit = ReturnType<typeof houseKit>;
type Built = {group: THREE.Group; signs: Array<SignSpot>};

/** Where something `d` in front of a building is, for walls and railings. */
const spot = (f: Frame, u: number, d: number): [number, number] => {
  const p = f.at(u, d, 0);
  return [p.x, p.z];
};

/** The furthest out from a front, up to `want`, that is not on the road. */
function clear(
  streets: Streets,
  f: Frame,
  us: Array<number>,
  want: number,
): number {
  let out = want;
  for (const u of us) {
    for (let d = 0.4; d < out; d += 0.1) {
      const [x, z] = spot(f, u, -d);
      const s = streets.at(x, z);
      if (s && s.d < 0.9) {
        out = d;
        break;
      }
    }
  }
  return -Math.max(0.4, out - 0.2);
}

/** Sloping stones along the top of a gable, from eave to ridge. */
function copings(
  {b}: Kit,
  face: Face,
  middle: number,
  half: number,
  eave: number,
  ridge: number,
  color: THREE.Color,
): void {
  for (const s of [-1, 1]) {
    for (const p of [0.06, -0.2]) {
      pipe(
        b,
        face.at(middle + s * (half + 0.12), eave - 0.08, p),
        face.at(middle, ridge + 0.14, p),
        0.15,
        color,
      );
    }
    slab(
      b,
      face,
      middle + s * half - 0.26,
      eave - 0.5,
      middle + s * half + 0.26,
      eave + 0.05,
      0.2,
      color,
      -0.3,
    );
  }
}

/** A narrow pointed light with leaded glass, in a surround of cut stone. */
function lancet(
  {b, black}: Kit,
  face: Face,
  at: number,
  sill: number,
  half: number,
  tall: number,
  cut: THREE.Color,
): void {
  glaze(b, "pointed", face, at, sill, half, tall, 0.03);
  arched(b, "pointed", face, at, sill, half, tall, 0.1, cut, 0.2);
  slab(
    b,
    face,
    at - half - 0.24,
    sill - 0.18,
    at + half + 0.24,
    sill,
    0.15,
    cut,
  );
  const head = tall - half * Math.sqrt(3);
  // Lead, in diamonds.
  for (let y = 0; y < head; y += half * 1.1) {
    for (const s of [-1, 1]) {
      pipe(
        b,
        face.at(at - s * half, sill + y, 0.036),
        face.at(at + s * half, sill + Math.min(tall, y + half * 2.2), 0.036),
        0.006,
        black,
      );
    }
  }
}

// ---- the Methodist church ---------------------------------------------------
export function buildMethodist(streets: Streets): THREE.Group {
  const kit = houseKit(streets.top, 1873);
  const {b, group, roof, black, flat} = kit;
  const {left, right} = TOWN_LANDMARKS.methodist;
  const foot = Math.max(streets.top(...left), streets.top(...right)) + 0.05;
  const {f, wide} = wallBetween(b, left, right, foot);
  const rubble = new Paint(0x7f7567, LAYER.stacked);
  const cut = new Paint(0xbcb7ab, LAYER.concrete);
  const deep = 16.9;
  const eave = 4.6;
  const ridge = 11.2;
  const m = wide / 2;
  f.pitched({
    u0: 0,
    u1: wide,
    d0: 0,
    d1: deep,
    eave,
    ridge,
    along: "d",
    wall: rubble,
    roof,
    over: 0.12,
    trim: black,
    deep: 2,
  });
  const face = f.face("front", 0);
  copings(kit, face, m, m, eave, ridge, cut);
  copings(kit, f.face("back", deep), m, m, eave, ridge, cut);
  slab(b, face, 0, -2, wide, 0.75, 0.14, rubble);
  slab(b, face, 0, 0.75, wide, 0.86, 0.17, cut);
  quoins(b, face, 0, 0.9, eave - 0.5, 1, cut);
  quoins(b, face, wide, 0.9, eave - 0.5, -1, cut);
  // Three lights under one arch of stones set on edge.
  lancet(kit, face, m, 1.9, 0.5, 5.3, cut);
  for (const s of [-1, 1]) {
    lancet(kit, face, m + s * 1.42, 1.9, 0.44, 4.05, cut);
  }
  const stones = 24;
  for (let k = 0; k <= stones; k++) {
    const a = Math.PI * (0.04 + (0.92 * k) / stones);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const p = face.at(m + c * 2.32, 5 + s * 2.95, 0.06);
    const q = face.at(m + c * 2.75, 5 + s * 3.45, 0.06);
    pipe(b, p, q, 0.12, k % 2 ? cut : rubble);
  }
  for (const [u, y] of [
    [0, 0.2],
    [-0.19, -0.12],
    [0.19, -0.12],
  ]) {
    disc(b, face, m + u, 9.35 + y, 0.25, 0.09, cut);
    disc(b, face, m + u, 9.35 + y, 0.15, 0.11, flat(0x20262c));
  }
  // The porch, on the side of it towards the hall.
  const [p0, p1] = [1.1, 5.2];
  const out = -2.5;
  f.pitched({
    u0: out,
    u1: 0.2,
    d0: p0,
    d1: p1,
    eave: 2.7,
    ridge: 5.1,
    along: "u",
    wall: rubble,
    roof,
    over: 0.08,
    trim: black,
    deep: 2,
  });
  const way = f.face("left", out);
  const dm = (p0 + p1) / 2;
  copings(kit, way, dm, (p1 - p0) / 2, 2.7, 5.1, cut);
  arched(b, "pointed", way, dm, 0.1, 0.85, 2.75, 0.03, flat(0x191a1c));
  for (const [half, tall, proud] of [
    [0.85, 2.75, 0.1],
    [1.03, 3.05, 0.17],
  ]) {
    arched(b, "pointed", way, dm, 0.1, half, tall, proud, cut, 0.18);
  }
  bar(b, way, dm - 0.015, 0.1, dm + 0.015, 2.6, 0.04, flat(0x3a3c40));
  for (const h of [0.6, 1.5]) {
    pipe(
      b,
      way.at(dm - 0.8, h, 0.05),
      way.at(dm + 0.8, h, 0.05),
      0.02,
      flat(0x3a3c40),
    );
  }
  f.box(out - 0.45, dm, -2, 0.9, 2.3, 2.1, cut);
  for (const d of [7.4, 10.4, 13.4]) {
    lancet(kit, f.face("left", 0), d, 1.5, 0.34, 2.5, cut);
  }
  for (const d of [2.6, 5.6, 8.6, 11.6, 14.4]) {
    lancet(kit, f.face("right", wide), d, 1.5, 0.34, 2.5, cut);
  }
  for (const d of [5.95, 8.9, 11.9, 15.6]) {
    f.box(-0.3, d, -2, 0.6, 0.55, 5, rubble);
    f.box(-0.18, d, 3, 0.36, 0.55, 0.8, cut);
  }
  // Its low wall and railings, and a strip of garden behind them.
  const d = clear(streets, f, [-3, 0, m, wide], 2.6);
  const line = [spot(f, -3.4, d), spot(f, wide, d)];
  wallAlong(b, line, streets.top, 0.55, 0.35, rubble, cut);
  railing(b, line, (x, z) => streets.top(x, z) + 0.55, "gilt", 0.95);
  group.add(b.tiles(townMaterial()));
  return group;
}

// ---- the Temperance Hall ----------------------------------------------------
export function buildTemperance(streets: Streets): Built {
  const kit = houseKit(streets.top, 1885);
  const {b, group, signs, roof, black, white, flat, lights, step} = kit;
  const {left, right} = TOWN_LANDMARKS.temperance;
  const foot = Math.max(streets.top(...left), streets.top(...right)) + 0.05;
  const {f, wide} = wallBetween(b, left, right, foot);
  const deep = 9.8;
  const eave = 4.3;
  const ridge = 8.5;
  const rubble = new Paint(0x837c70, LAYER.stacked);
  const brick = new Paint(0xa5573f, LAYER.brick);
  const pale = new Paint(0xd9dbd0, LAYER.render);
  const cut = new Paint(0xb3aea2, LAYER.concrete);
  const m = deep / 2;
  f.pitched({
    u0: 0,
    u1: wide,
    d0: 0,
    d1: deep,
    eave,
    ridge,
    along: "u",
    wall: rubble,
    roof,
    over: 0.35,
    trim: black,
    deep: 2,
  });
  // The end on the quay is rendered, with stone corners.
  const end = f.face("left", 0);
  bar(b, end, 0, -2, deep, eave, 0.03, pale);
  b.tri(
    end.at(0, eave, 0.03),
    end.at(deep, eave, 0.03),
    end.at(m, ridge, 0.03),
    end.out,
    pale,
  );
  quoins(b, end, 0, 0, eave - 0.1, 1, cut, 0.09);
  quoins(b, end, deep, 0, eave - 0.1, -1, cut, 0.09);
  slab(b, end, 0, -2, deep, 0.35, 0.08, cut);
  const green = flat(0x1f3b33);
  const lift = kit.lift(end, 0.03);
  arched(b, "round", lift, m, 0.05, 0.95, 3, 0.03, green);
  arched(b, "round", lift, m, 0.05, 0.95, 3, 0.1, pale, 0.2);
  arched(b, "round", lift, m, 0.05, 1.15, 3.2, 0.16, cut, 0.1);
  bar(b, lift, m - 0.015, 0.05, m + 0.015, 2.1, 0.04, black);
  slab(b, lift, m - 0.95, 2.05, m + 0.95, 2.13, 0.06, green);
  for (const s of [-1, 1]) {
    for (const [y0, y1] of [
      [0.25, 0.95],
      [1.1, 1.9],
    ]) {
      bar(
        b,
        lift,
        m + s * 0.48 - 0.32,
        y0,
        m + s * 0.48 + 0.32,
        y1,
        0.045,
        green.clone().multiplyScalar(1.6),
      );
    }
    lights(lift, white, cut, [[m + s * 2.95, 1, 1, 2.05]], {
      head: "round",
      panes: [2, 3],
      rim: 0.16,
    });
    arched(b, "round", lift, m + s * 2.95, 1, 0.66, 2.21, 0.15, pale, 0.12);
    // Plates to people who are remembered, and a bench below each window.
    slab(
      b,
      lift,
      m + s * 1.75 - 0.25,
      1.35,
      m + s * 1.75 + 0.25,
      1.75,
      0.03,
      cut,
    );
    const p = lift.at(m + s * 2.95, 0, 0.42);
    p.y = streets.top(p.x, p.z);
    bench(b, p, Math.atan2(end.out.x, -end.out.z), flat(0x2f7f78));
  }
  slab(b, lift, m - 0.62, 4.05, m + 0.62, 4.75, 0.08, cut);
  kit.letter(
    lift,
    "TEMPERANCE HALL",
    m,
    4.4,
    0.09,
    [1.05, 0.2],
    flat(0x4b4a46),
    cut,
  );
  disc(b, lift, m, 6.5, 0.36, 0.08, cut);
  disc(b, lift, m, 6.5, 0.24, 0.1, flat(0x2a2f33));
  // Bargeboards, and the cross at the top.
  for (const s of [-1, 1]) {
    pipe(
      b,
      end.at(m + s * (m + 0.35), eave - 0.4, 0.38),
      end.at(m, ridge, 0.38),
      0.12,
      flat(0x3a2f2a),
    );
  }
  const cross = f.at(-0.3, m, ridge);
  const up = (h: number): THREE.Vector3 => cross.clone().setY(cross.y + h);
  pipe(b, up(0), up(1.05), 0.05, flat(0x8a7a5a));
  const arm = f.back.clone().multiplyScalar(0.27);
  pipe(b, up(0.72).sub(arm), up(0.72).add(arm), 0.045, flat(0x8a7a5a));

  /** One of the round-headed openings down the sides, ringed in brick. */
  const ringed = (face: Face, at: number, door: boolean, y: number): void => {
    const sill = door ? y : 1.15;
    const half = door ? 0.75 : 0.62;
    const tall = door ? 2.95 : 2.15;
    if (door) {
      glaze(b, "round", face, at, sill, half, tall, 0.02);
      panelled(b, face, at, sill, half * 2, tall - half - 0.05, black, 2);
    } else {
      lights(face, white, white, [[at, sill, half * 2, tall]], {
        head: "round",
        panes: [2, 2],
        rim: 0,
        stone: undefined,
        ledge: false,
      });
      slab(
        b,
        face,
        at - half - 0.3,
        sill - 0.16,
        at + half + 0.3,
        sill,
        0.15,
        cut,
      );
    }
    arched(b, "round", face, at, sill, half, tall, 0.06, brick, 0.26);
    // Long and short bricks at the sides.
    for (let k = 0; sill + k * 0.5 + 0.25 < sill + tall - half; k++) {
      for (const s of [-1, 1]) {
        const u = at + s * (half + 0.36);
        slab(
          b,
          face,
          u - 0.11,
          sill + k * 0.5,
          u + 0.11,
          sill + k * 0.5 + 0.25,
          0.06,
          brick,
        );
      }
    }
    slab(
      b,
      face,
      at - 0.11,
      sill + tall - 0.02,
      at + 0.11,
      sill + tall + 0.34,
      0.12,
      cut,
    );
  };
  const front = f.face("front", 0);
  [2.4, 5.8, 9.2, 12.6, 16].forEach((u, k) =>
    ringed(front, u, k === 2, step(f, u) + 0.08),
  );
  [2.4, 5.8, 9.2, 12.6, 16].forEach(u =>
    ringed(f.face("back", deep), u, false, 0),
  );
  quoins(b, front, 0, 0, eave - 0.1, 1, cut);
  quoins(b, front, wide, 0, eave - 0.1, -1, cut);
  kit.letter(
    front,
    "SHORT QUAY",
    1.2,
    3.6,
    0.04,
    [0.95, 0.2],
    white,
    flat(0x2b5a86),
  );
  kit.stack(f, wide - 1, m, ridge, [0.7, 1.1, 1.3], brick, 2);
  group.add(b.tiles(townMaterial()));
  return {group, signs};
}

// ---- the Commercial Hall, which is Cronin's ---------------------------------
export function buildCommercialHall(streets: Streets): Built {
  const kit = houseKit(streets.top, 1870);
  const {b, group, signs, random, roof, black, white, flat, letter} = kit;
  const {left, right} = TOWN_LANDMARKS.cronins;
  const mid = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2] as const;
  const foot =
    (streets.top(...left) + streets.top(...mid) + streets.top(...right)) / 3;
  const {f, wide} = wallBetween(b, left, right, foot + 0.1);
  const deep = 11.4;
  const eave = 4.15;
  const ridge = 7.7;
  const wall = new Paint(0xe4e2ea, LAYER.render);
  const stone = new Paint(0xcfcabc, LAYER.concrete);
  const green = flat(0x3b7a3f);
  const m = deep / 2;
  f.pitched({
    u0: 0,
    u1: wide,
    d0: 0,
    d1: deep,
    eave,
    ridge,
    along: "u",
    wall,
    roof,
    over: 0.4,
    trim: black,
    deep: 2,
  });
  const front = f.face("front", 0);
  const end = f.face("left", 0);

  /** A round arch in cut stone with a shop window in it, or a way in. */
  const arch = (face: Face, at: number, door: boolean): void => {
    const half = 1.2;
    const tall = 3.35;
    const spring = tall - half;
    glaze(b, "round", face, at, 0.1, half, tall, 0.02);
    arched(b, "round", face, at, 0.1, half - 0.1, tall - 0.1, 0.09, green, 0.1);
    arched(b, "round", face, at, 0.1, half, tall, 0.06, stone, 0.24);
    slab(
      b,
      face,
      at - half,
      spring + 0.02,
      at + half,
      spring + 0.4,
      0.1,
      green,
    );
    for (const s of [-0.38, 0.38]) {
      slab(
        b,
        face,
        at + s - 0.03,
        spring + 0.4,
        at + s + 0.03,
        0.1 + spring + half * 0.88,
        0.07,
        green,
      );
    }
    for (let k = 0; k * 0.42 < spring - 0.3; k++) {
      for (const s of [-1, 1]) {
        const u = at + s * (half + (k % 2 ? 0.2 : 0.29));
        const w = k % 2 ? 0.2 : 0.29;
        slab(
          b,
          face,
          u - w,
          0.1 + k * 0.42,
          u + w,
          0.1 + k * 0.42 + 0.39,
          0.075,
          stone,
        );
      }
    }
    if (door) {
      for (const s of [-1, 1]) {
        slab(
          b,
          face,
          at + s * 0.58 - 0.52,
          0.1,
          at + s * 0.58 + 0.52,
          spring,
          0.05,
          white,
        );
        glaze(
          b,
          "square",
          face,
          at + s * 0.58,
          0.55,
          0.38,
          spring - 0.75,
          0.06,
        );
      }
      return;
    }
    slab(b, face, at - half, 0.1, at + half, 0.72, 0.1, green);
    battenLights(
      b,
      face,
      [at - half + 0.05, at + half - 0.05],
      [0.72, spring],
      [3, 1],
      0.06,
      0.08,
      green,
    );
  };
  const gap = wide / 7;
  for (let k = 0; k < 7; k++) {
    arch(front, gap * (k + 0.5), k === 3);
  }
  for (const d of [2.35, m, deep - 2.35]) {
    arch(end, d, d === m);
  }
  letter(
    kit.lift(front, 0.02),
    "CRONINS",
    gap * 3.5,
    2.37,
    0.09,
    [2, 0.42],
    flat(0x26302a),
    green,
  );
  letter(
    end,
    "COMMERCIAL HALL",
    m,
    4.55,
    0.03,
    [5, 0.62],
    flat(0x8f8b86),
    wall,
  );
  // The round window over the name, in its ring of stone.
  disc(b, end, m, 5.75, 0.62, 0.08, stone);
  disc(b, end, m, 5.75, 0.42, 0.1, flat(0x232a30));
  for (const [dx, dy] of [
    [0.4, 0],
    [0, 0.4],
  ]) {
    pipe(
      b,
      end.at(m - dx, 5.75 - dy, 0.11),
      end.at(m + dx, 5.75 + dy, 0.11),
      0.025,
      white,
    );
  }
  for (const [face, u, way] of [
    [front, 0, 1],
    [front, wide, -1],
    [end, 0, 1],
    [end, deep, -1],
  ] as const) {
    quoins(b, face, u, 0, eave - 0.3, way, stone, 0.07);
  }
  for (const face of [front, end]) {
    slab(b, face, 0, -2, face === front ? wide : deep, 0.1, 0.09, stone);
  }
  for (const u of [gap * 2, gap * 5]) {
    pipe(b, front.at(u, -2, 0.08), front.at(u, eave - 0.15, 0.08), 0.05, black);
  }
  for (const u of [-0.3, wide + 0.3]) {
    const p = f.at(u, m, ridge);
    drum(b, p.x, p.y, p.z, 0.09, 0.03, 0.7, 8, black);
  }
  for (const u of [gap * 3, gap * 4]) {
    hangingBasket(b, front, u, 3.3, random);
  }
  group.add(b.tiles(townMaterial()));
  return {group, signs};
}

// ---- the Municipal Hall -----------------------------------------------------
export function buildMunicipalHall(streets: Streets): THREE.Group {
  const kit = houseKit(streets.top, 1820);
  const {b, group, roof, black, white, flat, lights} = kit;
  const M = TOWN_LANDMARKS.municipal;
  const {f, wide} = wallBetween(b, M.left, M.right, M.foot);
  const deep = 15.8;
  const top = 9.4;
  const rubble = new Paint(0x94836b, LAYER.stacked);
  const cut = new Paint(0xb8b2a4, LAYER.concrete);
  const pink = new Paint(0xdcab9b, LAYER.render);
  const low = -2.5;
  block(b, f, [0, wide], [0, deep], [low, top + 0.75], rubble, null);
  bar(b, f.face("back", deep), 0, low, wide, top + 0.75, 0.02, pink);
  f.pitched({
    u0: 0.7,
    u1: wide - 0.7,
    d0: 0.7,
    d1: deep - 0.7,
    eave: top,
    ridge: top + 2.6,
    along: "u",
    wall: rubble,
    roof,
    over: 0.05,
    trim: black,
    deep: -top + 1,
  });
  const teeth = {wide: 0.95, gap: 0.65, tall: 0.7, thick: 0.5, corner: 0};
  battlements(f, [0, wide], [0, deep], top + 0.74, teeth, rubble, [
    "front",
    "left",
    "right",
  ]);
  const faces = [
    [f.face("front", 0), wide, 5],
    [f.face("left", 0), deep, 3],
    [f.face("right", wide), deep, 3],
  ] as const;
  for (const [face, long, bays] of faces) {
    slab(b, face, 0, top - 0.1, long, top + 0.08, 0.16, cut);
    slab(b, face, 0, 4.75, long, 4.9, 0.1, cut);
    slab(b, face, 0, low, long, 0.5, 0.12, rubble);
    for (let k = 0; k < bays; k++) {
      // Between the towers, which take two metres of each end.
      const u = 2 + ((long - 4) * (k + 0.5)) / bays;
      for (const [sill, tall] of [
        [1.15, 2.75],
        [5.6, 2.75],
      ]) {
        if (face === faces[0][0] && k === 2 && sill < 2) {
          continue;
        }
        lights(face, white, cut, [[u, sill, 1.25, tall]], {
          head: "pointed",
          panes: [2, 4],
          rim: 0.2,
        });
        // Tracery: a smaller arch over each half.
        for (const s of [-1, 1]) {
          arched(
            b,
            "pointed",
            face,
            u + s * 0.31,
            sill + 0.05,
            0.24,
            tall - 0.55,
            0.09,
            white,
            0.05,
          );
        }
      }
    }
  }
  // The door out to the green, up a step.
  const front = faces[0][0];
  const m = wide / 2;
  arched(b, "pointed", front, m, 0.15, 0.85, 3.1, 0.03, flat(0x27382f));
  arched(b, "pointed", front, m, 0.15, 0.85, 3.1, 0.14, cut, 0.26);
  bar(b, front, m - 0.015, 0.15, m + 0.015, 2.9, 0.04, black);
  f.box(m, -0.5, low, 2.6, 1, 0.12 - low, cut);
  // The corners stand out, and up over the rest.
  for (const u of [0.95, wide - 0.95]) {
    for (const d of [0.95, deep - 0.95]) {
      const a = u < m ? -0.25 : wide - 2;
      const c = d < 5 ? -0.25 : deep - 2;
      const back = d > 5;
      block(b, f, [a, a + 2.25], [c, c + 2.25], [low, top + 1.7], rubble, null);
      battlements(
        f,
        [a, a + 2.25],
        [c, c + 2.25],
        top + 1.68,
        {wide: 0.62, gap: 0.2, tall: 0.62, thick: 0.4, corner: 0},
        rubble,
      );
      b.quad(
        f.at(a, c, top + 1.6),
        f.at(a + 2.25, c, top + 1.6),
        f.at(a + 2.25, c + 2.25, top + 1.6),
        f.at(a, c + 2.25, top + 1.6),
        {x: 0, y: 1, z: 0},
        cut,
      );
      if (back) {
        bar(
          b,
          f.face("back", c + 2.25),
          a,
          low,
          a + 2.25,
          top + 1.7,
          0.02,
          pink,
        );
      } else {
        const face = f.face("front", -0.25);
        for (const y of [2, 6.4]) {
          lancet(kit, face, a + 1.12, y, 0.24, 1.6, cut);
        }
        slab(b, face, a, top + 0.9, a + 2.25, top + 1.05, 0.12, cut);
      }
    }
  }
  // Out on the Mall it is only a plain wall, with the way out in a fire.
  const rear = f.face("back", deep);
  const p = f.at(m, deep + 0.6, 0);
  const y = streets.top(p.x, p.z) - M.foot;
  slab(b, rear, 0, y + 3.1, wide, y + 3.25, 0.1, pink);
  panelled(b, rear, m, y + 0.08, 1.7, 2.15, flat(0xb8262a), 2);
  glaze(b, "square", rear, m, y + 2.3, 0.85, 0.4, 0.04);
  lights(rear, white, pink, [[m + 4.5, y + 3.2, 1, 1]]);
  group.add(b.tiles(townMaterial()));
  return group;
}

// ---- the convent ------------------------------------------------------------
export function buildConvent(streets: Streets): THREE.Group {
  const kit = houseKit(streets.top, 1844);
  const {b, group, roof, black, flat, lights, stack} = kit;
  const {left, right} = TOWN_LANDMARKS.convent;
  const mid = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2] as const;
  const {f, wide} = wallBetween(b, left, right, streets.top(...mid) + 0.05);
  const buff = new Paint(0xc6b99f, LAYER.ashlar);
  const pale = new Paint(0xd6cbb4, LAYER.render);
  const sill = new Paint(0x9d9a92, LAYER.concrete);
  const deepest = 3;
  const wing = (
    u0: number,
    u1: number,
    d0: number,
    d1: number,
    eave: number,
    rise: number,
    along: "u" | "d",
  ): void =>
    f.pitched({
      u0,
      u1,
      d0,
      d1,
      eave,
      ridge: eave + rise,
      along,
      wall: buff,
      roof,
      over: 0.25,
      trim: black,
      deep: deepest,
    });
  const [t0, t1] = [16.9, 27.9];
  wing(0, t0, 0, 5.6, 7, 1.9, "u");
  wing(t1, wide, 0, 10.9, 10.4, 3, "u");
  wing(8.1, 31.1, 5.6, 24.1, 9, 3.4, "u");
  wing(31.1, 37.8, 10.9, 24.1, 8.6, 2.2, "d");
  const rows = (
    face: Face,
    from: number,
    to: number,
    many: number,
    floors: ReadonlyArray<readonly [number, number]>,
  ): void => {
    for (let k = 0; k < many; k++) {
      const u = from + ((to - from) * (k + 0.5)) / many;
      lights(
        face,
        black,
        sill,
        floors.map(([y, tall]) => [u, y, 1.05, tall] as const),
        {rim: 0, stone: sill},
      );
      for (const [y, tall] of floors) {
        slab(
          b,
          face,
          u - 0.65,
          y + tall,
          u + 0.65,
          y + tall + 0.13,
          0.07,
          pale,
        );
      }
    }
  };
  const front = f.face("front", 0);
  rows(front, 0.6, t0 - 0.4, 6, [
    [1.05, 1.9],
    [4.4, 1.75],
  ]);
  rows(front, t1 + 0.4, wide - 0.6, 10, [
    [1.05, 1.95],
    [4.45, 1.85],
    [7.8, 1.5],
  ]);
  rows(f.face("back", 24.1), 8.6, 37.4, 11, [
    [1.05, 1.9],
    [4.4, 1.8],
  ]);
  rows(f.face("back", 10.9), 38.4, wide - 0.6, 6, [
    [1.05, 1.9],
    [4.4, 1.8],
    [7.8, 1.4],
  ]);
  for (const [a, c, top] of [
    [0, t0, 7],
    [t1, wide, 10.4],
  ]) {
    slab(b, front, a, 3.65, c, 3.82, 0.09, pale);
    slab(b, front, a, top - 0.35, c, top - 0.05, 0.16, pale);
    slab(b, front, a, -deepest, c, 0.5, 0.08, sill);
  }
  // The chapel: the front of a temple, with three doors.
  const proud = -0.9;
  const m = (t0 + t1) / 2;
  const half = (t1 - t0) / 2;
  const top = 10.9;
  block(b, f, [t0, t1], [proud, 12], [-deepest, top], buff);
  const face = f.face("front", proud);
  f.pitched({
    u0: t0,
    u1: t1,
    d0: proud,
    d1: 24,
    eave: top + 0.6,
    ridge: top + 3.3,
    along: "d",
    wall: buff,
    roof,
    over: 0.3,
    trim: black,
    deep: -top + 1,
  });
  slab(b, face, t0 - 0.25, top - 0.55, t1 + 0.25, top + 0.1, 0.28, pale);
  slab(b, face, t0 - 0.45, top + 0.1, t1 + 0.45, top + 0.35, 0.5, pale);
  for (const s of [-1, 1]) {
    for (const [p, r] of [
      [0.42, 0.17],
      [0.2, 0.24],
    ]) {
      pipe(
        b,
        face.at(m + s * (half + 0.4), top + 0.5, p),
        face.at(m, top + 3.35, p),
        r,
        pale,
      );
    }
  }
  const cross = face.at(m, top + 3.4, 0.2);
  const up = (h: number): THREE.Vector3 => cross.clone().setY(cross.y + h);
  pipe(b, up(0), up(1.4), 0.08, sill);
  const arm = f.right.clone().multiplyScalar(0.4);
  pipe(b, up(0.95).sub(arm), up(0.95).add(arm), 0.07, sill);
  for (const u of [t0 + 0.55, t0 + 3.75, t1 - 3.75, t1 - 0.55]) {
    slab(b, face, u - 0.42, 0.55, u + 0.42, top - 0.55, 0.16, pale);
    slab(b, face, u - 0.55, -deepest, u + 0.55, 0.55, 0.24, sill);
    slab(b, face, u - 0.54, top - 0.95, u + 0.54, top - 0.55, 0.25, pale);
  }
  const dark = flat(0x15181a);
  for (const [u, w, tall] of [
    [t0 + 2.15, 1.15, 2.5],
    [m, 1.7, 3.1],
    [t1 - 2.15, 1.15, 2.5],
  ]) {
    panelled(b, face, u, 0.15, w, tall, dark, 4);
    const r = w / 2 + 0.22;
    for (const s of [-1, 1]) {
      slab(
        b,
        face,
        u + s * (w / 2 + 0.11) - 0.11,
        0,
        u + s * (w / 2 + 0.11) + 0.11,
        tall + 0.15,
        0.13,
        pale,
      );
      // Scrolls, holding up the cornice.
      slab(
        b,
        face,
        u + s * (r + 0.1) - 0.1,
        tall - 0.25,
        u + s * (r + 0.1) + 0.1,
        tall + 0.45,
        0.24,
        pale,
      );
    }
    slab(b, face, u - r, tall + 0.15, u + r, tall + 0.45, 0.13, pale);
    slab(
      b,
      face,
      u - r - 0.3,
      tall + 0.45,
      u + r + 0.3,
      tall + 0.62,
      0.38,
      pale,
    );
    f.box(u, proud - 0.4, -deepest, w + 1, 0.8, deepest + 0.12, sill);
    const wide2 = u === m ? 1.7 : 1.15;
    lights(face, black, pale, [[u, 4.9, wide2, u === m ? 4.4 : 3.7]], {
      head: "round",
      panes: [u === m ? 4 : 3, 7],
      rim: 0.2,
    });
  }
  for (const [u, d, y] of [
    [4, 2.8, 8.9],
    [12.5, 2.8, 8.9],
    [34, 5.4, 13.4],
    [43, 5.4, 13.4],
    [52.5, 5.4, 13.4],
  ]) {
    stack(f, u, d, y, [0.8, 1.6, 1.2], buff, 4);
  }
  for (const u of [t0 - 0.35, t1 + 0.35, wide - 0.3, 8.2]) {
    const h = u < t0 ? 6.8 : 10.2;
    pipe(b, front.at(u, -deepest, 0.09), front.at(u, h, 0.09), 0.055, black);
  }
  // The silver railing along the lane: hoops, each over half of the next.
  const steel = flat(0xb9bec1);
  const d = clear(streets, f, [2, 15, 30, 42, 55], 1.9);
  if (d < -1.3) {
    const at = (u: number, y: number): THREE.Vector3 => {
      const [x, z] = spot(f, u, d);
      return new THREE.Vector3(x, streets.top(x, z) + y, z);
    };
    for (let u = 0.5; u < wide - 1; u += 0.42) {
      if (Math.abs(u - m) < half) {
        continue;
      }
      let last = at(u, 0);
      for (let k = 0; k <= 6; k++) {
        const a = Math.PI * (1 - k / 6);
        const next = at(
          u + 0.42 + Math.cos(a) * 0.42,
          0.62 + Math.sin(a) * 0.38,
        );
        pipe(b, last, next, 0.016, steel);
        last = next;
      }
      pipe(b, last, at(u + 0.84, 0), 0.016, steel);
    }
    for (const [a, c] of [
      [0.5, t0],
      [t1, wide - 0.6],
    ]) {
      pipe(b, at(a, 0.12), at(c, 0.12), 0.02, steel);
    }
  }
  group.add(b.tiles(townMaterial()));
  return group;
}
