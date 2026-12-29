import * as THREE from "three";
import {BLACKS} from "../config";
import {Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {fit} from "./facades";
import {Face, Frame} from "./frame";
import {houseKit} from "./houseKit";
import type {Draw} from "./houseKit";
import {block, slab} from "./openings";
import {barrel} from "./outside";
import {along, wallAlong} from "./planting";
import {solids} from "./solids";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Blacks Distillery, by the river on the road west out of town: a long black
// shed of ribbed metal whose roof runs on past the end wall to make an open
// porch, a glass lounge and a small black bar on a terrace along the river
// side, tanks behind, and a car park. Off Street View (September 2026) and
// photographs from the air.
//
// The front is the river side: `u` runs from the far end towards the town,
// and `d` in from the river, so anything on the terrace has it below nought.

type Pair = readonly [number, number];
type Kit = ReturnType<typeof houseKit>;
type Lie = (x: number, z: number) => number;

const B = BLACKS;
const S = B.shed;
const mid = S.deep / 2;
/** How far the walls go down, past the made ground to the road's level. */
const DEEP = -1.6;

/** Ribbed sheets, kept clean: the wrinkly tin of the barns is a picture with
 *  rust in it, and this was put up yesterday. */
const metal = new THREE.Color(B.metal);
const clear = new THREE.Color(0xffffff);
const dark = new THREE.Color(B.frame);
const concrete = new Paint(B.concrete, LAYER.concrete);
const steel = new THREE.Color(0xb9bec2);
const white = new THREE.Color(0xe9e9e4);

/** Whether a spot is on their ground, where nothing is planted. */
export function atBlacks(x: number, z: number): boolean {
  const dx = x - B.corner[0];
  const dz = z - B.corner[1];
  const [ix, iz] = B.into;
  const u = dz * ix - dx * iz;
  const d = dx * ix + dz * iz;
  const [u0, u1, d0, d1] = B.site;
  return u > u0 && u < u1 && d > d0 && d < d1;
}

/** A crow coming in to land: the bird on everything they sell. */
function crow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
): void {
  ctx.beginPath();
  [
    [0.08, 0.02],
    [0.2, 0.1],
    [0.3, 0.05],
    [0.36, 0.17],
    [0.46, 0.14],
    [0.5, 0.27],
    [0.6, 0.3],
    [0.72, 0.24],
    [0.82, 0.28],
    [0.98, 0.38],
    [0.82, 0.38],
    [0.76, 0.46],
    [0.72, 0.58],
    [0.82, 0.68],
    [0.7, 0.68],
    [0.72, 0.8],
    [0.6, 0.72],
    [0.5, 0.74],
    [0.4, 0.86],
    [0.3, 0.98],
    [0.26, 0.86],
    [0.14, 0.88],
    [0.26, 0.72],
    [0.36, 0.58],
    [0.24, 0.5],
    [0.28, 0.44],
    [0.14, 0.36],
    [0.22, 0.32],
    [0.08, 0.2],
    [0.18, 0.2],
  ].forEach(([u, v], k) =>
    k ? ctx.lineTo(x + u * s, y + v * s) : ctx.moveTo(x + u * s, y + v * s),
  );
  ctx.closePath();
  ctx.fill();
}

const logo =
  (ink: string): Draw =>
  (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = ink;
    ctx.textAlign = "left";
    const line = (text: string, y: number, size: number): void => {
      ctx.font = `900 ${size}px Rockwell, "Roboto Slab", Georgia, serif`;
      const wide = ctx.measureText(text).width;
      ctx.save();
      ctx.translate(w * 0.02, y);
      ctx.scale((w * 0.66) / wide, 1);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    line("BLACKS", h * 0.6, h * 0.62);
    line("BREWING & DISTILLING", h * 0.88, h * 0.24);
    crow(ctx, w * 0.71, h * 0.06, Math.min(w * 0.28, h * 0.9));
  };

export function buildBlacks(streets: Streets): THREE.Object3D {
  const lie = streets.top;
  const kit = houseKit(lie, 2013);
  const f = new Frame(kit.b, B.corner, B.into, B.floor);
  shed(kit, f);
  river(kit, f);
  terrace(kit, f);
  back(kit, f, lie);
  wayIn(kit, f, lie);
  carPark(kit, f, lie);
  roadside(kit, f, lie, streets);
  kit.group.add(kit.b.tiles(townMaterial()));
  return kit.group;
}

/** Height of the underside of the roof, so far in from the river. */
const under = (d: number): number =>
  S.eave + (S.ridge - S.eave) * (1 - Math.abs(d - mid) / mid);

/** The ribs of a sheet of metal: ridges running from one line to another, by
 *  how far along they are. `out` is square to the sheet. */
function ribs(
  {b}: Kit,
  from: (u: number) => THREE.Vector3,
  to: (u: number) => THREE.Vector3,
  [u0, u1]: Pair,
  every: number,
  out: THREE.Vector3,
): void {
  const half = B.rib.wide / 2;
  const along = from(u1).sub(from(u0)).normalize();
  const lift = out.clone().multiplyScalar(B.rib.proud);
  for (let u = u0 + every / 2; u < u1; u += every) {
    const [p, q] = [from(u - half), to(u - half)];
    const [r, s] = [from(u + half), to(u + half)];
    const [pl, ql] = [p.clone().add(lift), q.clone().add(lift)];
    const [rl, sl] = [r.clone().add(lift), s.clone().add(lift)];
    b.quad(pl, rl, sl, ql, out, metal);
    b.quad(p, pl, ql, q, along.clone().negate(), metal);
    b.quad(r, rl, sl, s, along, metal);
  }
}

/** A wall of glass in a black frame, in so many panes, its top anywhere. */
function curtain(
  {b}: Kit,
  face: Face,
  [u0, u1]: Pair,
  many: number,
  top: (u: number) => number,
  rail = 2.3,
): void {
  const step = (u1 - u0) / many;
  for (let k = 0; k < many; k++) {
    const a = u0 + k * step;
    const c = a + step;
    const low = Math.min(top(a), top(c));
    const tall = low - 0.05;
    const uv = (x: number, y: number): [number, number] =>
      fit(LAYER.glass, x, y);
    b.pane(step, tall, 0, () =>
      b.quad(
        face.at(a, 0.05, 0.01),
        face.at(c, 0.05, 0.01),
        face.at(c, low, 0.01),
        face.at(a, low, 0.01),
        face.out,
        clear,
        uv(0, 1),
        uv(1, 1),
        uv(1, 0),
        uv(0, 0),
      ),
    );
    // Over a pane whose top slopes, the corner that is left.
    b.tri(
      face.at(a, low, 0.01),
      face.at(c, low, 0.01),
      top(a) > top(c) ? face.at(a, top(a), 0.01) : face.at(c, top(c), 0.01),
      face.out,
      new THREE.Color(0x4b565c),
    );
    slab(b, face, a - 0.05, 0, a + 0.05, top(a), 0.08, dark);
    if (low > rail + 0.3) {
      slab(b, face, a, rail, c, rail + 0.08, 0.06, dark);
    }
  }
  slab(b, face, u1 - 0.05, 0, u1 + 0.05, top(u1), 0.08, dark);
  slab(b, face, u0, 0, u1, 0.12, 0.09, dark);
}

function shed(kit: Kit, f: Frame): void {
  const {b} = kit;
  const wall = (
    face: Face,
    u0: number,
    u1: number,
    top: (u: number) => number = () => S.eave,
  ): void => {
    ribs(
      kit,
      u => face.at(u, DEEP, 0),
      u => face.at(u, top(u), 0),
      [u0, u1],
      B.rib.every,
      face.out,
    );
    b.quad(
      face.at(u0, DEEP, 0),
      face.at(u1, DEEP, 0),
      face.at(u1, S.eave, 0),
      face.at(u0, S.eave, 0),
      face.out,
      metal,
    );
  };
  const front = f.face("front", 0);
  wall(front, S.from, B.glass);
  wall(f.face("back", S.deep), S.from, S.wall);
  const far = f.face("left", S.from);
  wall(far, 0, S.deep, under);
  b.tri(
    far.at(0, S.eave, 0),
    far.at(S.deep, S.eave, 0),
    far.at(mid, S.ridge, 0),
    far.out,
    metal,
  );
  curtain(kit, front, [B.glass, S.wall], 5, () => S.eave);
  // The end wall under the porch: all glass, up to the slope of the roof.
  curtain(kit, f.face("right", S.wall), [0, S.deep], 10, under);

  // The roof, run on past the walls, with an underneath to look up at.
  const roof = new THREE.Color(B.roof);
  const over = 0.35;
  const fall = (S.ridge - S.eave) / mid;
  const [u0, u1] = [S.from - 0.3, S.to];
  for (const [edge, way] of [
    [-over, f.front],
    [S.deep + over, f.back],
  ] as const) {
    const low = S.eave - over * fall;
    const up = way.clone().multiplyScalar(fall).setY(1).normalize();
    const pieces = 13;
    for (let k = 0; k < pieces; k++) {
      const a = u0 + ((u1 - u0) * k) / pieces;
      const c = u0 + ((u1 - u0) * (k + 1)) / pieces;
      b.quad(
        f.at(a, edge, low + 0.22),
        f.at(c, edge, low + 0.22),
        f.at(c, mid, S.ridge + 0.22),
        f.at(a, mid, S.ridge + 0.22),
        up,
        roof,
      );
    }
    ribs(
      kit,
      u => f.at(u, edge, low + 0.22),
      u => f.at(u, mid, S.ridge + 0.22),
      [u0, u1],
      B.rib.roof,
      up,
    );
    b.quad(
      f.at(S.wall, edge, low),
      f.at(u1, edge, low),
      f.at(u1, mid, S.ridge),
      f.at(S.wall, mid, S.ridge),
      up.clone().negate(),
      new THREE.Color(0x2b2d31),
    );
    b.quad(
      f.at(u0, edge, low),
      f.at(u1, edge, low),
      f.at(u1, edge, low + 0.24),
      f.at(u0, edge, low + 0.24),
      way,
      dark,
    );
    for (const [u, out] of [
      [u0, f.left],
      [u1, f.right],
    ] as const) {
      b.quad(
        f.at(u, edge, low - 0.04),
        f.at(u, mid, S.ridge - 0.04),
        f.at(u, mid, S.ridge + 0.24),
        f.at(u, edge, low + 0.24),
        out,
        dark,
      );
    }
  }
  // The steel that holds up the porch: two frames, and bars from one to the
  // other.
  for (const u of [S.wall + 0.3, S.to - 0.3]) {
    for (const d of [0.15, S.deep - 0.15]) {
      f.box(u, d, -0.1, 0.3, 0.26, S.eave + 0.05, dark);
      const p = f.at(u, d, 0);
      stems.add(p.x, p.z, 0.2, p.y + S.eave);
    }
    for (const s of [0, 1]) {
      const d0 = s ? S.deep - 0.15 : 0.15;
      pipe(
        b,
        f.at(u, d0, S.eave - 0.2),
        f.at(u, mid, S.ridge - 0.2),
        0.16,
        dark,
      );
      pipe(
        b,
        f.at(u, d0, S.eave - 1),
        f.at(u, d0 + (s ? -2 : 2), S.eave + 0.2),
        0.08,
        dark,
      );
    }
  }
  for (let k = 0; k <= 6; k++) {
    const d = 0.2 + ((S.deep - 0.4) * k) / 6;
    const y = under(d) - 0.12;
    pipe(b, f.at(S.wall, d, y), f.at(S.to - 0.1, d, y), 0.07, dark);
  }
  porch(f);

  // Solar panels nearly all along the side to the river, in two rows with
  // room between them for the rooflights.
  const cell = new THREE.Color(0x141b2b);
  const rim = new THREE.Color(0x59616b);
  const on = (u: number, d: number, y: number): THREE.Vector3 =>
    f.at(u, d, under(d) + 0.22 + y);
  const tilt = f.front.clone().multiplyScalar(fall).setY(1).normalize();
  const sheet = (
    a: number,
    c: number,
    d0: number,
    d1: number,
    y: number,
    skin: THREE.Color,
  ): void =>
    b.quad(on(a, d0, y), on(c, d0, y), on(c, d1, y), on(a, d1, y), tilt, skin);
  const lights = [28.8, 41.6, 54.2];
  for (let u = 2.2; u < 59; u += 1.06) {
    for (let row = 0; row < 4; row++) {
      const d = 0.4 + row * 1.72;
      if (row > 1 && lights.some(at => Math.abs(at - u - 0.5) < 1.7)) {
        continue;
      }
      sheet(u, u + 1.03, d, d + 1.68, 0.07, rim);
      sheet(u + 0.04, u + 0.99, d + 0.04, d + 1.64, 0.08, cell);
    }
  }
  for (const u of lights) {
    sheet(u - 1.05, u + 1.05, 4.1, 6.4, 0.16, dark);
    sheet(u - 0.9, u + 0.9, 4.25, 6.25, 0.18, new THREE.Color(0xdfe6e8));
  }
  // Their name on the wall over the terrace, in white.
  kit.picture(front, 33.5, 2.15, [3.2, 1.1], logo("#e8e8e2"));
}

/** The porch can be walked under, and its roof stood on. */
function porch(f: Frame): void {
  const at = (u: number, d: number): THREE.Vector3 => f.at(u, d, 0);
  const o = at(0, 0);
  const back = f.back;
  solids.add(
    [at(S.wall, 0), at(S.to, 0), at(S.to, S.deep), at(S.wall, S.deep)],
    (x, z) => {
      const d = (x - o.x) * back.x + (z - o.z) * back.z;
      return B.floor + under(Math.min(S.deep, Math.max(0, d))) + 0.22;
    },
    0.5,
  );
}

/** What stands along the river side: the glass lounge and the Lagoon Bar. */
function river(kit: Kit, f: Frame): void {
  const {b} = kit;
  const L = B.lounge;
  const many = 10;
  curtain(kit, f.face("front", -L.out), [L.from, L.to], many, () => L.tall, 9);
  const lean = (d: number): number =>
    L.tall + ((L.back - L.tall) * (d + L.out)) / L.out;
  curtain(kit, f.face("left", L.from), [-L.out, 0], 3, lean, 9);
  curtain(kit, f.face("right", L.to), [-L.out, 0], 3, lean, 9);
  const pale = new THREE.Color(0x93a3a8);
  const up = f.front
    .clone()
    .multiplyScalar((L.back - L.tall) / L.out)
    .setY(1);
  const step = (L.to - L.from) / many;
  for (let k = 0; k < many; k++) {
    const u = L.from + k * step;
    b.quad(
      f.at(u, -L.out - 0.1, L.tall + 0.06),
      f.at(u + step, -L.out - 0.1, L.tall + 0.06),
      f.at(u + step, 0, L.back + 0.06),
      f.at(u, 0, L.back + 0.06),
      up,
      pale,
    );
  }
  for (let k = 0; k <= many; k++) {
    const u = L.from + k * step;
    pipe(
      b,
      f.at(u, -L.out - 0.1, L.tall + 0.1),
      f.at(u, 0, L.back + 0.1),
      0.07,
      dark,
    );
  }
  f.box(
    (L.from + L.to) / 2,
    -L.out,
    L.tall - 0.12,
    L.to - L.from + 0.2,
    0.2,
    0.26,
    dark,
  );

  const A = B.bar;
  block(b, f, [A.from, A.to], [-A.out, 0], [DEEP, A.tall], metal, dark);
  f.box(
    (A.from + A.to) / 2,
    -A.out / 2,
    A.tall,
    A.to - A.from + 0.3,
    A.out + 0.2,
    0.14,
    dark,
  );
  const front = f.face("front", -A.out);
  for (const [face, u0, u1] of [
    [front, A.from, A.to],
    [f.face("left", A.from), -A.out, 0],
    [f.face("right", A.to), -A.out, 0],
  ] as const) {
    ribs(
      kit,
      u => face.at(u, -0.2, 0),
      u => face.at(u, A.tall, 0),
      [u0, u1],
      B.rib.every,
      face.out,
    );
  }
  for (const u of [47, 49, 51, 52.8]) {
    kit.lights(front, dark, dark, [[u, 0.75, 1, 1.7]], {panes: [1, 1]});
  }
  const side = f.face("left", A.from);
  kit.lights(side, dark, dark, [[-3.9, 1, 2, 1.1]], {panes: [2, 1]});
  kit.lights(side, dark, dark, [[-1.6, 0.05, 1, 2.2]], {panes: [1, 1]});
  kit.picture(front, 50, 0.4, [0.9, 0.55], (ctx, w, h) => {
    ctx.fillStyle = "#efeee8";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#17181a";
    ctx.textAlign = "center";
    ctx.font = `900 ${h * 0.3}px Georgia, serif`;
    ctx.fillText("LAGOON", w / 2, h * 0.45);
    ctx.fillText("BAR", w / 2, h * 0.8);
  });
}

/** The terrace: a floor of concrete held up by a wall, glass round it. */
function terrace(kit: Kit, f: Frame): void {
  const {b, random} = kit;
  const floor = (u0: number, u1: number, d0: number, d1: number): void => {
    for (let u = u0; u < u1 - 0.01; u += 4) {
      const c = Math.min(u1, u + 4);
      const four = [
        f.at(u, d0, 0),
        f.at(c, d0, 0),
        f.at(c, d1, 0),
        f.at(u, d1, 0),
      ] as const;
      b.quad(...four, UP, concrete);
      decks.quad(...four);
    }
  };
  floor(-3, 29, -6.9, 0);
  floor(29, 59.4, -8.7, 0);
  const T = B.terrace.map(([u, d]) => f.at(u, d, 0));
  const line = T.map((p): Pair => [p.x, p.z]);
  // Its top is a hand over the floor, and its foot down on the verge.
  wallAlong(b, line, () => B.floor + DEEP, 0.15 - DEEP, 0.25, concrete, null);
  const pane = new THREE.Color(0xa9bbb9);
  along(
    line,
    1.6,
    () => B.floor + 0.15,
    (p, q) => {
      for (const e of [p, q]) {
        drum(b, e.x, e.y, e.z, 0.03, 0.03, 1.05, 6, steel);
      }
      const y = (v: THREE.Vector3, up: number): THREE.Vector3 =>
        v.clone().setY(v.y + up);
      pipe(b, y(p, 1.05), y(q, 1.05), 0.03, steel);
      // There is no seeing through what is drawn here, so the glass is only a
      // strip of it along the bottom, and open above.
      pipe(b, y(p, 0.12), y(q, 0.12), 0.02, pane);
      pipe(b, y(p, 0.58), y(q, 0.58), 0.014, pane);
    },
  );
  const wood = new Paint(0x9a7146, LAYER.planks);
  for (const [u, d] of B.tables) {
    for (let k = 0; k < 4; k++) {
      f.box(u, d - 0.24 + k * 0.16, 0.72, 1.7, 0.14, 0.05, wood);
    }
    for (const s of [-1, 1]) {
      f.box(u, d + s * 0.64, 0.43, 1.7, 0.26, 0.05, wood);
      f.box(u + s * 0.6, d, 0.38, 0.06, 1.4, 0.08, wood);
      for (const t of [-1, 1]) {
        pipe(
          b,
          f.at(u + s * 0.6, d + t * 0.6, 0),
          f.at(u + s * 0.6, d + t * 0.2, 0.72),
          0.04,
          wood,
        );
      }
    }
  }
  for (const [u, d] of [
    [44.4, -7.6],
    [28, -1],
    [35, -0.7],
  ]) {
    barrel(b, f.at(u + random() * 0.3, d, 0));
  }
}

/** A sheet laid on the ground in squares small enough to lie to it. */
function lay(
  {b}: Kit,
  f: Frame,
  lie: Lie,
  [u0, u1]: Pair,
  [d0, d1]: Pair,
  proud: number,
  skin: THREE.Color,
): void {
  const nu = Math.max(1, Math.round((u1 - u0) / 2));
  const nd = Math.max(1, Math.round((d1 - d0) / 2));
  const at = (i: number, j: number): THREE.Vector3 => {
    const p = f.at(u0 + ((u1 - u0) * i) / nu, d0 + ((d1 - d0) * j) / nd, 0);
    return p.setY(lie(p.x, p.z) + proud);
  };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nd; j++) {
      b.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), UP, skin);
    }
  }
}

/** Behind it: the tanks and coolers in their yard, up against the wall. */
function back(kit: Kit, f: Frame, lie: Lie): void {
  const {b} = kit;
  lay(kit, f, lie, [12, 52], [S.deep, 21.6], 0.06, concrete);
  const grey = new THREE.Color(0x8c9195);
  for (const [u, d, r, tall, bright] of B.tanks) {
    const skin = bright ? steel : dark;
    const p = f.at(u, d, 0);
    p.y = lie(p.x, p.z);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const [x, z] = [
        p.x + Math.cos(a) * r * 0.75,
        p.z + Math.sin(a) * r * 0.75,
      ];
      drum(b, x, p.y, z, 0.07, 0.07, 0.6, 6, grey);
    }
    drum(b, p.x, p.y + 0.3, p.z, r * 0.35, r, 0.35, 20, skin);
    drum(b, p.x, p.y + 0.65, p.z, r, r, tall - 1, 20, skin);
    drum(b, p.x, p.y + tall - 0.35, p.z, r, r * 0.2, 0.35, 20, skin);
    drum(
      b,
      p.x,
      p.y + 0.65 + (tall - 1) * 0.6,
      p.z,
      r + 0.02,
      r + 0.02,
      0.08,
      20,
      grey,
    );
    const ring = Array.from({length: 8}, (_, k) => {
      const a = (k / 8) * Math.PI * 2;
      return {x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r};
    });
    solids.add(ring, p.y + tall);
  }
  for (const [u, d, w, l, h] of [
    [14.6, 17.8, 1.4, 1.8, 2],
    [30, 17.6, 2.2, 1.2, 1.4],
    [39, 18, 1.2, 3, 2.1],
    [42.6, 19, 1.8, 1.8, 1.7],
    [49.5, 18.6, 3.6, 3.6, 2.4],
  ]) {
    f.box(u, d, -0.1, w, l, h, grey);
    const c = f.at(u, d, h - 0.1);
    drum(b, c.x, c.y, c.z, 0.5, 0.5, 0.05, 14, dark);
  }
  const p = [f.at(12, 21.6, 0), f.at(52, 21.6, 0)];
  wallAlong(
    b,
    p.map((e): Pair => [e.x, e.z]),
    lie,
    1.3,
    0.12,
    new Paint(B.metal, LAYER.boards),
    null,
  );
}

/** The mouth of the drive: the walls, the gates and the way under the porch. */
function wayIn(kit: Kit, f: Frame, lie: Lie): void {
  const {b} = kit;
  lay(kit, f, lie, [S.wall, 64], [0, 17], 0.07, concrete);
  lay(kit, f, lie, [59, 64], [-14, 0], 0.07, concrete);
  lay(kit, f, lie, [50, 59.4], [-17.5, -13.6], 0.07, concrete);
  lay(kit, f, lie, [71, 73.4], [-13, -3], 0.07, concrete);
  const spots = (list: ReadonlyArray<Pair>): Array<Pair> =>
    list.map(([u, d]) => {
      const p = f.at(u, d, 0);
      return [p.x, p.z];
    });
  // Level along the top, and high enough over the path for the name.
  const sign = spots(B.signWall);
  const top = Math.max(...sign.map(([x, z]) => lie(x, z))) + 1.55;
  wallAlong(b, sign, () => top - 2.6, 2.6, 0.3, concrete, null);
  wallAlong(b, spots(B.farWall), lie, 1.3, 0.3, concrete, null);
  // A post at each bend, or light shows between one length and the next.
  for (const [k, [x, z]] of sign.entries()) {
    if (k > 0 && k + 1 < sign.length) {
      drum(b, x, top - 2.6, z, 0.15, 0.15, 2.6, 10, concrete);
    }
  }
  // The name, on the length of wall that looks out over the turn.
  const [, [au, ad], [cu, cd]] = B.signWall;
  const a = f.at(au, ad, 0);
  const c = f.at(cu, cd, 0);
  const n = c.clone().sub(a).normalize();
  const out = new THREE.Vector3(-n.z, 0, n.x);
  if (out.dot(f.front) < 0) {
    out.negate();
  }
  const m = a.clone().add(c).multiplyScalar(0.5).addScaledVector(out, 0.17);
  const face: Face = {
    at: (u, y, p) =>
      m
        .clone()
        .addScaledVector(n, u)
        .addScaledVector(out, p)
        .setY(top + y),
    out,
  };
  kit.picture(face, 0, -0.76, [4.1, 1.15], logo("#17181a"), 0.01);
  // Two gates of black bars, standing open.
  for (const u of [63.1, 71.4]) {
    for (let k = 0; k <= 12; k++) {
      const p = f.at(u, -9 + k * 0.3, 0);
      const tall = k % 12 ? 1.25 : 1.5;
      b.box(p.x, lie(p.x, p.z), p.z, 1, 0, 0.05, 0.05, tall, dark);
    }
    for (const y of [0.15, 1.2]) {
      const p = f.at(u, -9, 0);
      const q = f.at(u, -5.4, 0);
      pipe(b, p.setY(lie(p.x, p.z) + y), q.setY(lie(q.x, q.z) + y), 0.03, dark);
    }
  }
  for (const z of B.zebras) {
    const [w, l] = z.size;
    const long = z.walk === "u" ? w : l;
    for (let s = 0.25; s + 0.5 <= long; s += 1) {
      const o = s - long / 2;
      const u: Pair =
        z.walk === "u"
          ? [z.at[0] + o, z.at[0] + o + 0.5]
          : [z.at[0] - w / 2, z.at[0] + w / 2];
      const d: Pair =
        z.walk === "u"
          ? [z.at[1] - l / 2, z.at[1] + l / 2]
          : [z.at[1] + o, z.at[1] + o + 0.5];
      lay(kit, f, lie, u, d, 0.08, white);
    }
  }
  for (const [u, d] of B.lamps) {
    const p = f.at(u, d, 0);
    p.y = lie(p.x, p.z);
    drum(b, p.x, p.y, p.z, 0.09, 0.05, 6, 8, steel);
    const q = f.at(u + 0.9, d, 0).setY(p.y + 6.05);
    pipe(b, p.clone().setY(p.y + 6), q, 0.04, steel);
    b.box(q.x, q.y - 0.06, q.z, f.right.x, f.right.z, 0.6, 0.24, 0.1, steel);
    stems.add(p.x, p.z, 0.12, p.y + 6);
  }
}

function carPark(kit: Kit, f: Frame, lie: Lie): void {
  const P = B.bays;
  const many = Math.floor((P.to - P.from) / P.wide);
  const w = 0.05;
  for (const [u0, u1] of P.rows) {
    for (let k = 0; k <= many; k++) {
      const d = P.from + k * P.wide;
      lay(kit, f, lie, [u0, u1], [d - w, d + w], 0.07, white);
    }
  }
  // Raised edges of pale concrete, between the bays and the way round.
  for (const u of [
    [12.8, 28],
    [33.4, 44],
    [49.5, 59],
  ] as const) {
    lay(kit, f, lie, u, [27.6, 29.2], 0.12, concrete);
  }
}

/** The concrete footpath by the road, and the green mesh fence behind it. */
function roadside(kit: Kit, f: Frame, lie: Lie, streets: Streets): void {
  const {b} = kit;
  const P = B.path;
  const edge: Array<[THREE.Vector3, THREE.Vector3]> = [];
  for (let u = P.from; u <= P.to + 0.01; u += (P.to - P.from) / 38) {
    // Out from the shed until the road is underfoot.
    let d = -9;
    while (d > -32) {
      const p = f.at(u, d, 0);
      const spot = streets.at(p.x, p.z);
      if (spot && spot.d <= spot.pave) {
        break;
      }
      d -= 0.1;
    }
    if (d <= -32) {
      continue;
    }
    const [p, q] = [f.at(u, d + 0.05, 0), f.at(u, d + P.wide, 0)];
    p.y = Math.max(lie(p.x, p.z), lie(q.x, q.z)) + 0.08;
    q.y = p.y;
    edge.push([p, q]);
  }
  const kerb = new Paint(0xaaa69b, LAYER.concrete);
  const green = new THREE.Color(B.green);
  for (let k = 0; k + 1 < edge.length; k++) {
    const [a, c] = edge[k];
    const [p, q] = edge[k + 1];
    b.quad(a, p, q, c, UP, concrete);
    const down = (v: THREE.Vector3): THREE.Vector3 =>
      v.clone().setY(v.y - 0.25);
    b.quad(down(a), down(p), p, a, f.front, kerb);
    if (P.from + ((k + 1) * (P.to - P.from)) / 38 > P.fenced) {
      continue;
    }
    const at = (t: number, y: number): THREE.Vector3 => {
      const v = c.clone().lerp(q, t);
      return v.setY(v.y + y).addScaledVector(f.back, 0.12);
    };
    drum(
      b,
      at(0, 0).x,
      c.y - 0.2,
      at(0, 0).z,
      0.045,
      0.045,
      P.fence + 0.25,
      6,
      green,
    );
    for (const y of [0.08, 0.42, 0.76, P.fence]) {
      pipe(b, at(0, y), at(1, y), y === P.fence ? 0.03 : 0.012, green);
    }
    for (let n = 1; n < 12; n++) {
      const v = at(n / 12, 0.05);
      b.box(
        v.x,
        v.y,
        v.z,
        f.right.x,
        f.right.z,
        0.012,
        0.012,
        P.fence - 0.05,
        green,
      );
    }
  }
}
