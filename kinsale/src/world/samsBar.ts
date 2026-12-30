import * as THREE from "three";
import {SAMS} from "../config";
import {townMaterial} from "../render/lit";
import type {SignSpot} from "./buildings";
import {Face, bar, glaze} from "./frame";
import {Draw, houseKit} from "./houseKit";
import {panelled, slab} from "./openings";
import {foldingChair, underfoot} from "./outside";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Sam's Bar on the Glen, off photographs: two storeys of white with red sills
// and three dormers, over a bright red wooden front with the door in the middle
// of it. What is inside is src/pub/.

type Kit = ReturnType<typeof houseKit>;

const SCRIPT = "italic bold {}px 'Brush Script MT', 'Snell Roundhand', cursive";

/** The white oval over the door. */
const oval: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, w * 0.49, h * 0.47, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#111111";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, w * 0.475, h * 0.43, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#f6f4ee";
  ctx.fill();
  ctx.fillStyle = "#111111";
  ctx.textAlign = "center";
  ctx.font = SCRIPT.replace("{}", `${h * 0.62}`);
  ctx.fillText("Sam's Bar", w / 2, h * 0.64, w * 0.8);
  ctx.font = `${h * 0.13}px Georgia, serif`;
  ctx.fillText("Snug & Beer Garden", w / 2, h * 0.82);
};

/** Low down on each of the windows, and on the barriers. */
const lettered =
  (words: string, ink: string, ground: string | null): Draw =>
  (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (ground) {
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = ground
      ? `bold ${h * 0.5}px Georgia, serif`
      : SCRIPT.replace("{}", `${h * 0.85}`);
    ctx.fillText(words, w / 2, h * 0.52, w * 0.9);
  };

export interface SamsBar {
  group: THREE.Group;
  signs: Array<SignSpot>;
  /** Right outside the door, on the ground, and the way that is out of it. */
  door: THREE.Vector3;
  out: THREE.Vector3;
}

export function buildSamsBar(streets: Streets): SamsBar {
  const S = SAMS;
  const lie = underfoot(streets);
  const kit = houseKit(lie, 1884);
  const {b, group, signs, white, low, render, flat, lights} = kit;
  const wall = render(0xf1f0eb);
  const red = flat(S.red);
  const {f, face, wide} = kit.house(
    S.left,
    S.right,
    S.deep,
    S.eave,
    S.rise,
    wall,
    {trim: white},
  );
  // What is behind it, lower, under a roof of its own.
  f.pitched({
    u0: 0.4,
    u1: wide - 0.4,
    d0: S.deep - 0.05,
    d1: S.deep + S.back.deep,
    eave: S.back.eave,
    ridge: S.back.eave + 1.3,
    along: "u",
    wall,
    roof: kit.roof,
    over: 0.1,
    trim: white,
    deep: -low,
  });
  lights(
    face,
    white,
    white,
    S.upper.map(u => [u, 3.95, 0.98, 1.5] as const),
    {panes: [1, 2], ledge: false},
  );
  for (const u of S.upper) {
    slab(b, face, u - 0.66, 3.82, u + 0.66, 3.94, 0.15, red);
  }
  pipe(
    b,
    face.at(0, S.eave - 0.07, 0.11),
    face.at(wide, S.eave - 0.07, 0.11),
    0.06,
    white,
  );
  for (const u of S.dormers) {
    dormer(kit, f, u);
  }
  kit.stack(f, 0.5, S.deep / 2, S.eave + S.rise, [0.6, 1.1, 1], wall, 3);
  kit.stack(f, wide - 0.5, S.deep / 2, S.eave + S.rise, [0.6, 1.1, 1], wall, 3);
  front(kit, face);
  outside(kit, face, lie);
  group.add(b.tiles(townMaterial()));
  const door = face.at(S.door, 0, 0.3);
  door.y = lie(door.x, door.z);
  return {group, signs, door, out: face.out.clone()};
}

/** Standing up out of the slates, with a gable of its own. */
function dormer(kit: Kit, f: ReturnType<Kit["house"]>["f"], u: number): void {
  const {b, white, render, slate} = kit;
  const half = 0.72;
  const [d0, d1] = [0.35, 2.6];
  const foot = SAMS.eave + 0.05;
  const eave = foot + 1.35;
  const top = eave + 0.6;
  const skin = render(0xf1f0eb);
  f.box(u, (d0 + d1) / 2, foot, half * 2, d1 - d0, eave - foot, skin);
  const up = {x: 0, y: 1, z: 0};
  b.tri(
    f.at(u - half, d0, eave),
    f.at(u + half, d0, eave),
    f.at(u, d0, top),
    f.front,
    skin,
  );
  for (const s of [-1, 1]) {
    b.quad(
      f.at(u + s * (half + 0.12), d0 - 0.12, eave - 0.1),
      f.at(u + s * (half + 0.12), d1 + 0.6, eave - 0.1),
      f.at(u, d1 + 0.6, top + 0.02),
      f.at(u, d0 - 0.12, top + 0.02),
      up,
      slate,
    );
    pipe(
      b,
      f.at(u + s * (half + 0.12), d0 - 0.12, eave - 0.1),
      f.at(u, d0 - 0.12, top),
      0.04,
      white,
    );
  }
  const face = f.face("front", 0);
  const set: Face = {...face, at: (c, y, p) => face.at(c, y, p - d0)};
  glaze(b, "square", set, u, foot + 0.22, 0.42, 1, 0.02);
  for (const [a, c] of [
    [u - 0.46, u - 0.4],
    [u - 0.03, u + 0.03],
    [u + 0.4, u + 0.46],
  ]) {
    slab(b, set, a, foot + 0.2, c, foot + 1.25, 0.05, white);
  }
  for (const y of [foot + 0.18, foot + 0.72, foot + 1.2]) {
    slab(b, set, u - 0.46, y, u + 0.46, y + 0.05, 0.05, white);
  }
}

function front(kit: Kit, wall: Face): void {
  const {b, white, low, flat, lift, picture} = kit;
  const S = SAMS;
  const red = flat(S.red);
  const deep = red.clone().multiplyScalar(0.62);
  const light = red.clone().multiplyScalar(1.18);
  const brass = flat(0xb48a3c);
  const [u0, u1] = S.shop;
  const [sill, head] = S.glass;
  const [b0, b1] = S.board;
  // White between the posts, under the windows, and a red foot to it.
  slab(b, wall, u0, low, u1, b0, 0.06, white);
  slab(b, wall, u0, low, u1, 0.2, 0.09, red);
  const shop = lift(wall, 0.06);
  slab(b, shop, u0 - 0.05, b0, u1 + 0.05, b1, 0.2, red);
  slab(b, shop, u0 - 0.05, b0 - 0.06, u1 + 0.05, b0 + 0.04, 0.24, light);
  slab(b, shop, u0 - 0.12, b1, u1 + 0.12, b1 + 0.1, 0.32, red);
  picture(shop, S.door, (b0 + b1) / 2 + 0.03, [2.3, 0.86], oval, 0.36);
  // Fluted posts, either side of the door and at each end.
  for (const [u, half] of [
    [u0 + 0.25, 0.25],
    [S.door - 0.87, 0.16],
    [S.door + 0.87, 0.16],
    [u1 - 0.25, 0.25],
  ]) {
    slab(b, shop, u - half, low, u + half, b0, 0.16, red);
    for (let k = -2; k <= 2; k++) {
      const at = u + k * half * 0.34;
      bar(b, shop, at - 0.014, 0.42, at + 0.014, 2.3, 0.165, deep);
    }
    slab(b, shop, u - half - 0.03, low, u + half + 0.03, 0.34, 0.19, light);
  }
  for (const u of [u0 + 0.2, u1 - 0.2]) {
    for (let k = -2; k <= 2; k++) {
      bar(
        b,
        shop,
        u + k * 0.055 - 0.012,
        b0 + 0.1,
        u + k * 0.055 + 0.012,
        b1 - 0.06,
        0.205,
        deep,
      );
    }
  }
  // One big window each side of the door, with three small lights over it.
  for (const [a, c, words] of [
    [u0 + 0.5, S.door - 1.03, "RED HOT MUSIC"],
    [S.door + 1.03, u1 - 0.5, "ICE COLD BEER"],
  ] as const) {
    const mid = (a + c) / 2;
    const top = head - 0.4;
    glaze(b, "square", shop, mid, sill, (c - a) / 2, head - sill, 0.015);
    slab(b, shop, a, sill - 0.12, c, sill, 0.16, red);
    slab(b, shop, a, sill, c, sill + 0.07, 0.06, white);
    slab(b, shop, a, top, c, top + 0.08, 0.06, white);
    slab(b, shop, a, head - 0.05, c, b0, 0.06, white);
    for (let k = 0; k <= 3; k++) {
      const u = a + ((c - a) * k) / 3;
      const from = k === 0 || k === 3 ? sill : top;
      const l = Math.max(a, u - 0.055);
      slab(b, shop, l, from, Math.min(c, u + 0.055), head, 0.06, white);
    }
    picture(
      shop,
      mid,
      sill + 0.36,
      [c - a - 0.14, 0.27],
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "rgba(150,160,166,0.72)";
        ctx.fillRect(0, h * 0.14, w, h * 0.72);
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, w * 0.13, h * 0.49, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#6f7a80";
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle = "#c42a2a";
        ctx.lineWidth = h * 0.03;
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold ${h * 0.4}px Georgia, serif`;
        ctx.fillText(words, w / 2, h * 0.52, w * 0.9);
      },
      0.03,
    );
  }
  // The door: one leaf open on the dark inside, the other shut, with a notice
  // on the glass of it, and a light over them.
  {
    const half = 0.62;
    const {door} = S;
    slab(b, shop, door - 0.7, 0, door + 0.7, b0, 0.03, red);
    bar(b, shop, door - half, 0.04, door, 2.06, 0.034, flat(0x0d0b0a));
    panelled(
      b,
      lift(shop, 0.03),
      door + half / 2,
      0.05,
      half - 0.02,
      2,
      red,
      3,
    );
    slab(b, shop, door + 0.1, 0.98, door + 0.54, 1.96, 0.095, deep);
    glaze(b, "square", shop, door + 0.32, 1.02, 0.18, 0.9, 0.1);
    slab(b, shop, door + 0.045, 0.95, door + 0.075, 1.25, 0.13, brass);
    slab(b, shop, door - 0.68, 2.07, door + 0.68, 2.14, 0.09, red);
    glaze(b, "square", shop, door, 2.14, half, 0.27, 0.04);
    picture(
      shop,
      door + 0.32,
      1.72,
      [0.27, 0.2],
      lettered("OPEN", "#f4e9b0", "#1f5a4c"),
      0.12,
    );
    picture(shop, door + 0.32, 1.38, [0.2, 0.3], notice, 0.12);
  }
  for (const u of [u0 - 0.34, u1 + 0.34]) {
    kit.lantern(wall, u, 2.5, flat(0x2c5a48));
  }
  slab(b, wall, S.door - 0.78, low, S.door + 0.78, 0.04, 0.4, kit.stone);
  awning(kit, wall);
}

const notice: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#f4f2ec";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#4b5158";
  for (let k = 0; k < 9; k++) {
    const long = w * (0.45 + 0.25 * Math.sin(k * 2.3));
    ctx.fillRect((w - long) / 2, h * (0.12 + k * 0.085), long, h * 0.03);
  }
};

/** Let out a little way over all of the front: stripes of red, white and grey,
 *  with an edge cut in scallops. */
function awning(kit: Kit, wall: Face): void {
  const {b, white, flat} = kit;
  const [u0, u1] = [SAMS.shop[0] - 0.55, SAMS.shop[1] + 0.55];
  const [y, drop, reach] = [3.62, 0.16, 0.85];
  const cloth = [0xc23a3c, 0xf1eee6, 0xa9acae, 0xf1eee6].map(flat);
  const up = wall.out.clone().multiplyScalar(drop).setY(reach);
  const n = 112;
  for (let k = 0; k < n; k++) {
    const a = u0 + ((u1 - u0) * k) / n;
    const c = u0 + ((u1 - u0) * (k + 1)) / n;
    const color = cloth[k % 4];
    for (const s of [1, -1]) {
      b.quad(
        wall.at(a, y - drop, reach),
        wall.at(c, y - drop, reach),
        wall.at(c, y, 0.08),
        wall.at(a, y, 0.08),
        up.clone().multiplyScalar(s),
        color,
      );
      const hang = (j: number): number =>
        y - drop - 0.15 - 0.08 * Math.abs(Math.sin((j * Math.PI) / 7));
      b.quad(
        wall.at(a, hang(k), reach),
        wall.at(c, hang(k + 1), reach),
        wall.at(c, y - drop, reach),
        wall.at(a, y - drop, reach),
        wall.out.clone().multiplyScalar(s),
        color,
      );
    }
  }
  slab(b, wall, u0, y - 0.02, u1, y + 0.12, 0.16, white);
  const edge = {
    ...wall,
    at: (c: number, h: number, o: number) => wall.at(c, h, o + reach),
  };
  slab(b, edge, u0, y - drop - 0.01, u1, y - drop + 0.05, 0.04, white);
}

/** A harp, more or less: in gold, on the barriers. */
const barrier: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#15151a";
  ctx.fillRect(0, 0, w, h);
  for (let k = 0; k < 900; k++) {
    const y = Math.random() ** 2.4 * h * 0.5;
    ctx.fillStyle = Math.random() < 0.6 ? "#c79a3e" : "#efe3bd";
    ctx.fillRect(Math.random() * w, y, h * 0.007, h * 0.007);
  }
  ctx.save();
  ctx.translate(w / 2, h * 0.42);
  ctx.scale(h * 0.0028, h * 0.0028);
  ctx.strokeStyle = "#d3a548";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-28, -70);
  ctx.quadraticCurveTo(-34, 10, -6, 74);
  ctx.quadraticCurveTo(38, 20, 40, -54);
  ctx.bezierCurveTo(20, -88, 2, -38, -28, -70);
  ctx.stroke();
  ctx.lineWidth = 2;
  for (let k = 1; k < 8; k++) {
    ctx.beginPath();
    ctx.moveTo(-26 + k * 8, -62);
    ctx.lineTo(-22 + k * 7, 34 - Math.abs(k - 3) * 9);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = "#f3efe4";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.13}px Georgia, serif`;
  ctx.fillText("GUINNESS", w / 2, h * 0.88);
};

/** Drums for tables, somewhere to sit, and the barriers about them. */
function outside(kit: Kit, wall: Face, lie: (x: number, z: number) => number) {
  const {b, white, black, flat, picture} = kit;
  const S = SAMS;
  const on = (u: number, out: number): THREE.Vector3 => {
    const p = wall.at(u, 0, out);
    p.y = lie(p.x, p.z);
    return p;
  };
  const pine = flat(0xd6a03c);
  const turn = Math.atan2(-wall.out.x, wall.out.z);
  for (const u of [S.shop[0] + 0.95, S.shop[1] - 0.95]) {
    const p = on(u, 0.72);
    drum(b, p.x, p.y, p.z, 0.29, 0.29, 0.86, 22, black);
    for (const y of [0.02, 0.28, 0.56, 0.82]) {
      drum(b, p.x, p.y + y, p.z, 0.305, 0.305, 0.03, 22, flat(0x2f3034));
    }
    drum(b, p.x, p.y + 0.87, p.z, 0.36, 0.36, 0.03, 26, white);
    for (const s of [-1, 1]) {
      const q = on(u + s * 0.62, 0.62);
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const leg = (r: number, y: number): THREE.Vector3 =>
          new THREE.Vector3(q.x + x * r, q.y + y, q.z + z * r);
        pipe(b, leg(0.19, 0), leg(0.12, 0.64), 0.016, black);
      }
      drum(b, q.x, q.y + 0.62, q.z, 0.17, 0.17, 0.035, 12, black);
    }
  }
  foldingChair(b, on(S.door + 1.55, 1.15), turn + 2.5, pine);
  for (const [u, faces] of [
    [1, 1.2],
    [1.1, -1.2],
    [9.6, 1.2],
    [9.75, -1.2],
  ] as const) {
    foldingChair(b, on(u + faces * 0.45, 0.75), turn + faces * 1.3, pine);
  }
  for (const u of [1.05, 9.67]) {
    const p = on(u, 0.75);
    drum(b, p.x, p.y, p.z, 0.2, 0.18, 0.03, 14, black);
    drum(b, p.x, p.y + 0.03, p.z, 0.03, 0.03, 0.68, 8, black);
    drum(b, p.x, p.y + 0.71, p.z, 0.36, 0.36, 0.03, 22, white);
  }
  for (const [u0, u1] of [
    [0.9, 3.6],
    [7.1, 9.8],
  ]) {
    const [p, q] = [on(u0, 1.5), on(u1, 1.5)];
    for (const e of [p, q]) {
      drum(b, e.x, e.y, e.z, 0.19, 0.12, 0.05, 16, black);
      drum(b, e.x, e.y + 0.05, e.z, 0.025, 0.025, 0.95, 8, black);
    }
    const y = Math.max(p.y, q.y) - wall.at(0, 0, 0).y;
    const by = {
      ...wall,
      at: (c: number, h: number, o: number) => wall.at(c, h, o + 1.49),
    };
    slab(b, by, u0 + 0.05, y + 0.16, u1 - 0.05, y + 0.9, 0.02, black);
    picture(
      wall,
      (u0 + u1) / 2,
      y + 0.53,
      [u1 - u0 - 0.1, 0.74],
      barrier,
      1.52,
    );
  }
}
