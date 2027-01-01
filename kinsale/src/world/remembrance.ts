import * as THREE from "three";
import {REMEMBRANCE} from "../config";
import {
  MeshBuilder,
  Paint,
  UP,
  rng,
  sendPicture,
  vary,
} from "../render/builder";
import {dress, townMaterial, townPaint} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {lay} from "./easternKerb";
import {bench} from "./outside";
import {along} from "./planting";
import {Lie, Pair, grassBanks, harden, strip, taper} from "./plot";
import {glowRound, plaques} from "./plaques";
import {planted} from "./remembrancePlan";
import {roses} from "./roses";
import {seats} from "./seats";
import {placard} from "./signs";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The Garden of Remembrance at Ringfinnan. There are 343 trees in it, one for
// each of the firefighters who died in New York on the 11th of September 2001,
// and by each tree there is a white cross with a flag. At the top of the field,
// looking out over the river and the town, are the memorials.
//
// Each cross has somebody's name on it really. Here it is a line, too small to
// read, and so are the faces on the board: they are not ours to copy out.

const R = REMEMBRANCE;
const C = R.colors;
const plain = (color: number): Paint => new Paint(color, LAYER.plain);
const cut = (color: number): Paint => new Paint(color, LAYER.concrete);
const wood = (color: number): Paint => new Paint(color, LAYER.planks);

export function buildRemembrance(streets: Streets): THREE.Group {
  const lie: Lie = streets.top;
  const group = new THREE.Group();

  const b = new MeshBuilder({cell: 45});
  b.bare(0.5);
  grassBanks(b, R.banks, R.bank, lie, rng(2001));
  drawWicker(b, lie);
  drawFence(b, lie);
  const g = new MeshBuilder({cell: 45, low: false, roofs: false});
  g.bare(0.35);
  const gates = drawGates(g, lie);
  const cloth = new MeshBuilder({cell: Infinity});
  const board = drawBoard(g, cloth, lie);
  drawCrosses(g, cloth, lie);
  const flags = new THREE.Mesh(
    cloth.geometry(),
    dress(
      new THREE.MeshStandardMaterial({map: starsAndStripes(), roughness: 0.85}),
    ),
  );
  flags.castShadow = flags.receiveShadow = true;
  const stones = drawMemorials(g, lie);

  const floor = new MeshBuilder({castShadow: false, cell: 90});
  floor.bare(0.7);
  drawFloors(floor, lie);
  group.add(
    b.tiles(townMaterial()),
    g.tiles(townMaterial()),
    floor.tiles(townPaint()),
    flags,
    ...gates,
    ...board,
    ...stones,
  );
  return group;
}

function drawFloors(b: MeshBuilder, lie: Lie): void {
  const {square, drive, borders, bed} = R;
  const [nw, ne, se, sw] = square;
  const gravel = {piece: 1.5, proud: 0.035};
  lay(
    b,
    [
      [...nw, ...ne],
      [...sw, ...se],
    ],
    lie,
    new Paint(R.gravel, LAYER.gravel),
    gravel,
  );
  lay(
    b,
    strip(drive.from, drive.to, drive.wide),
    lie,
    new Paint(drive.tint, LAYER.gravel),
    gravel,
  );
  const mulch = new Paint(C.mulch, LAYER.gravel);
  for (const [x0, z0, x1, z1] of borders) {
    lay(b, strip([x0, z0], [x1, z1], 0.95), lie, mulch, {
      piece: 1.5,
      proud: 0.05,
    });
  }
  const [x0, z0, x1, z1] = bed;
  const mid = (z0 + z1) / 2;
  lay(b, strip([x0, mid], [x1, mid], z1 - z0), lie, mulch, {
    piece: 1.5,
    proud: 0.055,
  });
}

// ---- the way in ----------------------------------------------------------------

/** The gates. Whoever is on the road reads what is on the left one, and sees
 *  the badges on the inside of the other as they come through. */
function drawGates(b: MeshBuilder, lie: Lie): Array<THREE.Mesh> {
  const {gate} = R;
  const [gx, gz] = gate.at;
  const [ux, uz] = gate.along;
  // In from the road.
  const [ix, iz] = [uz, -ux];
  const red = plain(gate.red);
  const random = rng(343);
  const half = gate.wide / 2;
  const out: Array<THREE.Mesh> = [];
  [-1, 1].forEach((s, k) => {
    const [px, pz] = [gx + ux * s * half, gz + uz * s * half];
    const y = lie(px, pz);
    const {post} = gate;
    b.box(px, y - 0.5, pz, ux, uz, post.wide, post.wide, post.tall + 0.5, red);
    taper(
      b,
      px,
      y + post.tall,
      pz,
      gate.along,
      [post.wide + 0.05, post.wide + 0.05],
      [0.08, 0.08],
      0.09,
      red,
    );
    harden(px, pz, gate.along, post.wide, post.wide, y + post.tall);
    // The way a leaf goes from its hinge.
    const turn = gate.open[k];
    const [c, d] = [Math.cos(turn), Math.sin(turn)];
    const vx = -ux * s * c + ix * d;
    const vz = -uz * s * c + iz * d;
    const long = half - post.wide / 2 - 0.05;
    const from = post.wide / 2 + 0.02;
    /** The side that faces somebody in the gateway. */
    const [nx, nz] = [vz * s, -vx * s];
    const spot = (along_: number, off: number): Pair => [
      px + vx * (from + along_) + nx * off,
      pz + vz * (from + along_) + nz * off,
    ];
    const low = lie(...spot(long / 2, 0)) + 0.07;
    for (const up of [0.2, 0.8, 1.38]) {
      const [x, z] = spot(long / 2, -0.035);
      b.box(x, low + up, z, vx, vz, long, 0.035, 0.11, red);
    }
    const each = long / gate.pickets;
    for (let n = 0; n < gate.pickets; n++) {
      const [x, z] = spot(each * (n + 0.5), 0);
      const tall = gate.tall - 0.1 + (n / gate.pickets) * 0.09 * (k ? 1 : -1);
      const paint = vary(red, random, 0.08);
      b.box(x, low, z, vx, vz, gate.picket, 0.028, tall, paint);
      // Rounded off at the top.
      const w = gate.picket / 2;
      for (const [r, h] of [
        [0.82, 0.022],
        [0.45, 0.038],
      ]) {
        b.box(x, low + tall, z, vx, vz, w * 2 * r, 0.027, h, paint);
      }
      if (k === 0) {
        continue;
      }
      const {rows, size} = gate.badges;
      for (let row = 0; row < rows; row++) {
        if (row > rows - 3 && random() < 0.45) {
          continue;
        }
        const [bx, bz] = spot(each * (n + 0.5), 0.017);
        const by = low + tall - 0.06 - row * size * 2.35;
        const r = size * (0.86 + random() * 0.2);
        badge(b, {x: bx, y: by, z: bz}, [vx, vz], [nx, nz], r, random);
      }
    }
    const [ex, ez] = spot(long / 2, 0);
    harden(ex, ez, [vx, vz], long, 0.1, low + gate.tall);
    if (k === 0) {
      const {wide, tall, up} = gate.sign;
      // On the road's side of it.
      const back = nx * ix + nz * iz > 0 ? -1 : 1;
      const [sx, sz] = spot(long / 2, back * 0.035);
      const board = {
        middle: new THREE.Vector3(sx, low + up, sz),
        out: {x: nx * back, z: nz * back},
        wide,
        tall,
      };
      // The two boards that neverForget() draws.
      const glow = glowRound(board, [
        [0, 0, 1, 0.365],
        [0.09, 0.365, 0.925, 1],
      ]);
      plaques.add({what: "remembrance", ...board, glow});
      out.push(glow);
      out.push(
        placard(
          new THREE.Vector3(sx, low + up, sz),
          {x: nx * back, z: nz * back},
          wide,
          tall,
          [1168, 992],
          neverForget,
          {roughness: 0.4, alphaTest: 0.5},
        ),
      );
    }
  });

  // And the white one on its pole.
  const {at, wide, tall, up} = R.sign;
  const y = lie(...at);
  drum(
    b,
    at[0],
    y - 0.4,
    at[1],
    0.045,
    0.045,
    up + 0.3,
    8,
    plain(0x8d9498),
    null,
  );
  const look = {x: -ix, z: -iz};
  for (const s of [1, -1]) {
    out.push(
      placard(
        new THREE.Vector3(
          at[0] + look.x * s * 0.06,
          y + up,
          at[1] + look.z * s * 0.06,
        ),
        {x: look.x * s, z: look.z * s},
        wide,
        tall,
        [576, 390],
        nameSign,
        {roughness: 0.5, alphaTest: 0.5},
      ),
    );
  }
  return out;
}

/** A shoulder badge, as firefighters and guards everywhere wear: a shield or a
 *  round one, with an edge of one colour and a middle of another. */
function badge(
  b: MeshBuilder,
  p: THREE.Vector3Like,
  [vx, vz]: Pair,
  [nx, nz]: Pair,
  r: number,
  random: () => number,
): void {
  const {edges, middles} = R.gate;
  const pick = (from: ReadonlyArray<number>): Paint =>
    plain(from[Math.floor(random() * from.length)]);
  const round = random() < 0.45;
  // Across and up, going round.
  const shape: ReadonlyArray<Pair> = round
    ? Array.from({length: 8}, (_, k) => {
        const a = (k / 8) * Math.PI * 2;
        return [Math.cos(a), Math.sin(a)] as const;
      })
    : [
        [-0.8, 0.95],
        [0, 1.1],
        [0.8, 0.95],
        [0.92, 0.1],
        [0.55, -0.7],
        [0, -1.12],
        [-0.55, -0.7],
        [-0.92, 0.1],
      ];
  const n = {x: nx, y: 0, z: nz};
  [
    [1, 0, pick(edges)] as const,
    [0.7, 0.004, pick(middles)] as const,
    [0.32, 0.008, pick(edges)] as const,
  ].forEach(([size, proud, paint]) => {
    const at = ([s, t]: Pair): THREE.Vector3Like => ({
      x: p.x + vx * s * r * size + nx * proud,
      y: p.y + t * r * size,
      z: p.z + vz * s * r * size + nz * proud,
    });
    for (let k = 1; k + 1 < shape.length; k++) {
      b.tri(at(shape[0]), at(shape[k]), at(shape[k + 1]), n, paint);
    }
  });
}

/** What is on the left gate: a board with rounded corners that says who the
 *  garden is for, and under it a square one with how it came to be here. */
function neverForget(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.clearRect(0, 0, w, h);
  const [black, white] = ["#17181d", "#eeefee"];
  const deep = h * 0.365;
  const [left, right] = [w * 0.09, w * 0.925];
  c.fillStyle = white;
  c.fillRect(left, deep - 4, right - left, h - deep + 4);
  c.fillStyle = black;
  c.fillRect(left + 7, deep, right - left - 14, h - deep - 7);
  c.beginPath();
  c.roundRect(0, 0, w, deep, 44);
  c.fill();
  c.fillStyle = white;
  c.textAlign = "center";
  const say = (words: string, x: number, y: number, size: number): void => {
    c.font = `${size}px "Times New Roman", Times, serif`;
    c.fillText(words, x, y, w * 0.94);
  };
  say("We Will Never Forget", w / 2, h * 0.075, 88);
  say("This Garden of Remembrance is dedicated to", w / 2, h * 0.14, 47);
  say("Fr. Michael Judge and the 343 Brave Firemen", w / 2, h * 0.195, 47);
  say("who died in the Twin Towers", w / 2, h * 0.25, 47);
  say("September 11th 2001, New York", w / 2, h * 0.305, 47);
  const middle = (left + right) / 2;
  c.font = '49px "Times New Roman", Times, serif';
  c.fillText(
    "THE KINSALE 9/11 GARDEN of REMEMBRANCE",
    middle,
    h * 0.435,
    (right - left) * 0.93,
  );
  c.fillRect(w * 0.25, h * 0.457, w * 0.52, h * 0.03);
  // And then a good deal in small letters.
  c.globalAlpha = 0.75;
  for (let k = 0; k < 15; k++) {
    const last = k === 7 || k === 14;
    const y = h * (0.507 + k * 0.0292 + (k > 7 ? 0.026 : 0));
    // In words, with gaps between them.
    let x = left + 34;
    const end = left + (right - left) * (last ? 0.4 : 0.955);
    for (let n = 0; x < end; n++) {
      const wide = 22 + ((n * 37 + k * 53) % 58);
      c.fillRect(x, y, Math.min(wide, end - x), 11);
      x += wide + 10;
    }
  }
  c.globalAlpha = 1;
  for (const [x, y] of [
    [left + 22, deep + 22],
    [right - 22, deep + 22],
    [left + 22, h - 30],
    [right - 22, h - 30],
  ]) {
    c.beginPath();
    c.arc(x, y, 8, 0, 7);
    c.fill();
  }
}

function nameSign(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.clearRect(0, 0, w, h);
  // Narrower at the top.
  c.fillStyle = "#f1f1ec";
  c.beginPath();
  c.moveTo(w * 0.11, 4);
  c.lineTo(w * 0.89, 4);
  c.lineTo(w - 2, h - 4);
  c.lineTo(2, h - 4);
  c.fill();
  c.fillStyle = "#22242b";
  c.textAlign = "center";
  c.font = 'italic 132px "Times New Roman", Times, serif';
  c.fillText("9/11", w / 2, h * 0.42);
  c.font = 'italic 62px "Times New Roman", Times, serif';
  c.fillText("Garden Of", w / 2, h * 0.63);
  c.fillText("Remembrance", w / 2, h * 0.81);
  c.fillStyle = "#7a4a2c";
  for (let k = 0; k < 5; k++) {
    c.beginPath();
    c.arc(w * (0.08 + k * 0.21), h * 0.92, 5, 0, 7);
    c.fill();
  }
}

/** Stakes, not quite straight and not quite the same, with wires along them. */
function drawFence(b: MeshBuilder, lie: Lie): void {
  const {lines, tall, every, stake, wires, wire, colors} = R.fence;
  const random = rng(45);
  const bark = new Paint(colors.stake, LAYER.bark);
  const steel = plain(colors.wire);
  for (const line of lines) {
    let last: ReadonlyArray<THREE.Vector3> = [];
    const put = (at: THREE.Vector3Like): void => {
      const foot = new THREE.Vector3(at.x, at.y, at.z);
      const top = new THREE.Vector3(
        at.x + (random() - 0.5) * 0.14,
        at.y + tall * (0.94 + random() * 0.12),
        at.z + (random() - 0.5) * 0.14,
      );
      const under = foot.clone().setY(at.y - 0.3);
      drum(
        b,
        foot.x,
        under.y,
        foot.z,
        stake,
        stake * 0.9,
        top.y - under.y,
        6,
        vary(bark, random, 0.2),
        bark,
      );
      const ties = wires.map(up => foot.clone().lerp(top, up / tall));
      last.forEach((from, k) => pipe(b, from, ties[k], wire, steel));
      last = ties;
    };
    along(line, every, lie, (p, q) => {
      if (!last.length) {
        put(p);
      }
      put(q);
    });
  }
}

function drawBoard(
  b: MeshBuilder,
  cloth: MeshBuilder,
  lie: Lie,
): Array<THREE.Mesh> {
  const {at, out} = R.board;
  const [ox, oz] = out;
  const [ux, uz] = [oz, -ox];
  const y = lie(...at);
  const [white, red] = [plain(0xeceae4), plain(R.gate.red)];
  for (const s of [-1, 1]) {
    const [x, z] = [at[0] + ux * s * 0.68, at[1] + uz * s * 0.68];
    b.box(x, y - 0.4, z, ux, uz, 0.13, 0.13, 2.85, white);
    b.box(x, y + 2.45, z, ux, uz, 0.18, 0.18, 0.06, red);
  }
  b.box(at[0], y + 2.3, at[1], ux, uz, 1.24, 0.17, 0.07, red);
  b.box(at[0], y + 0.35, at[1], ux, uz, 1.24, 0.06, 0.12, white);
  b.box(at[0], y + 0.76, at[1], ux, uz, 1.24, 0.07, 1.52, wood(C.wood));
  // A flag hung on each side of it: Ireland's, and America's.
  for (const s of [-1, 1]) {
    const spot = (over: number, down: number): THREE.Vector3 => {
      const out = s * (0.79 + over * 0.24);
      const wave = Math.sin(over * 5) * 0.04;
      return new THREE.Vector3(
        at[0] + ux * out + ox * wave,
        y + 2.1 - down * 0.6 - over * 0.2,
        at[1] + uz * out + oz * wave,
      );
    };
    for (const side of [-1, 1]) {
      const n = {x: ox * side, y: 0, z: oz * side};
      for (let k = 0; k < 3; k++) {
        const [t0, t1] = [k / 3, (k + 1) / 3];
        const four = [
          spot(t0, 1),
          spot(t1, 1),
          spot(t1, 0),
          spot(t0, 0),
        ] as const;
        if (s < 0) {
          b.quad(...four, n, plain([0x2d8a56, 0xf0efe9, 0xe0803a][k]));
        } else {
          // Hung by its short side, so that the stripes go down.
          const white = new THREE.Color(1, 1, 1);
          const [low, high] = [1 - t1, 1 - t0];
          cloth.quad(
            ...four,
            n,
            white,
            [1, high],
            [1, low],
            [0, low],
            [0, high],
          );
        }
      }
    }
  }
  harden(at[0], at[1], [ux, uz], 1.5, 0.16, y + 2.5);
  const face = placard(
    new THREE.Vector3(at[0] + ox * 0.04, y + 1.52, at[1] + oz * 0.04),
    {x: ox, z: oz},
    1.1,
    1.4,
    [660, 840],
    everybody,
    {roughness: 0.35},
  );
  return [face];
}

/** Everybody, in rows: 343 small grey pictures, too small to make out. */
function everybody(c: CanvasRenderingContext2D, w: number, h: number): void {
  const random = rng(1);
  c.fillStyle = "#eef1f3";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#2b3a5c";
  c.textAlign = "center";
  c.font = "bold 24px Arial, sans-serif";
  c.fillText("NEW YORK CITY FIRE DEPARTMENT", w / 2, 40, w * 0.68);
  for (const [k, wide] of [0.6, 0.5, 0.56].entries()) {
    c.fillRect((w * (1 - wide)) / 2, 54 + k * 14, w * wide, 5);
  }
  // A red and blue shield in each corner at the top.
  for (const x of [58, w - 58]) {
    c.fillStyle = "#b3262e";
    c.beginPath();
    c.arc(x, 56, 28, 0, 7);
    c.fill();
    c.fillStyle = "#27468c";
    c.beginPath();
    c.arc(x, 56, 17, 0, 7);
    c.fill();
  }
  const [many, step, down] = [19, 31.5, 36.5];
  for (let k = 0; k < R.people; k++) {
    const row = Math.floor(k / many);
    const inRow = Math.min(many, R.people - row * many);
    const x = w / 2 + ((k % many) - (inRow - 1) / 2) * step;
    const y = 124 + row * down;
    const v = 60 + random() * 70;
    c.fillStyle = `rgb(${v + 60},${v + 62},${v + 66})`;
    c.fillRect(x - 11, y - 13, 22, 25);
    c.fillStyle = `rgb(${v},${v},${v + 4})`;
    c.fillRect(x - 9, y + 4, 18, 8);
    c.beginPath();
    c.arc(x, y - 3, 5.6, 0, 7);
    c.fill();
  }
}

/** Sticks woven in and out of a row of stakes. */
function drawWicker(b: MeshBuilder, lie: Lie): void {
  const {from, to, tall, post, rows, colors} = R.wicker;
  const random = rng(77);
  const bark = colors.map(hex => new Paint(hex, LAYER.bark));
  const each = tall / rows;
  let k = 0;
  along([from, to], post, lie, (p, q) => {
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const [ux, uz] = [(q.x - p.x) / len, (q.z - p.z) / len];
    const [nx, nz] = [-uz, ux];
    drum(b, p.x, p.y - 0.3, p.z, 0.035, 0.03, tall + 0.42, 5, bark[2], bark[2]);
    for (let row = 0; row < rows; row++) {
      // In front of one stake, and behind the next.
      const bow = (row + k) % 2 ? 0.055 : -0.055;
      const color = vary(bark[Math.floor(random() * 4)], random, 0.2);
      const [m, y0, y1] = [(p.y + q.y) / 2, row * each, (row + 1.12) * each];
      const mid = {
        x: (p.x + q.x) / 2 + nx * bow,
        z: (p.z + q.z) / 2 + nz * bow,
      };
      const sag = (random() - 0.5) * 0.03;
      const at = (s: number, up: number, off: number): THREE.Vector3 =>
        s === 1
          ? new THREE.Vector3(mid.x + nx * off, m + up + sag, mid.z + nz * off)
          : new THREE.Vector3(
              (s ? q : p).x + nx * off,
              (s ? q : p).y + up,
              (s ? q : p).z + nz * off,
            );
      const swell = 0.022;
      for (const side of [-1, 1]) {
        for (const [a, c] of [
          [0, 1],
          [1, 2],
        ]) {
          const h = (y0 + y1) / 2;
          const low = {x: nx * side, y: -0.7, z: nz * side};
          const high = {x: nx * side, y: 0.7, z: nz * side};
          const o = side * swell;
          b.quad(
            at(a, y0, 0),
            at(c, y0, 0),
            at(c, h, o),
            at(a, h, o),
            low,
            color,
          );
          b.quad(
            at(a, h, o),
            at(c, h, o),
            at(c, y1, 0),
            at(a, y1, 0),
            high,
            color,
          );
        }
      }
    }
    k++;
  });
}

// ---- a cross and a flag for everybody ------------------------------------------------

function drawCrosses(b: MeshBuilder, cloth: MeshBuilder, lie: Lie): void {
  const {tall, thick, arms, white, aside, flag, stick} = R.cross;
  const random = rng(11);
  const paint = plain(white);
  const pole = plain(0xb08a55);
  const ink = plain(0x4a4c50);
  const post = new Paint(C.timber, LAYER.bark);
  const plainWhite = new THREE.Color(1, 1, 1);
  for (const {x, z, size} of planted()) {
    // They all look down toward the road, more or less.
    const turn = Math.PI / 2 + (random() - 0.5) * 0.3;
    const [ox, oz] = [Math.cos(turn), Math.sin(turn)];
    const [ux, uz] = [oz, -ox];
    const px =
      x + ux * aside * (random() < 0.5 ? -1 : 1) * 0.6 + ox * aside * 0.6;
    const pz = z + oz * aside;
    const y = lie(px, pz);
    // Some have only a short stake to hold the name up.
    const short = random() < R.staked;
    const high = tall * (short ? 0.52 : 0.92 + random() * 0.16);
    b.box(
      px,
      y - 0.2,
      pz,
      ux,
      uz,
      thick,
      thick * 0.6,
      high + 0.2,
      short ? post : paint,
    );
    const bar = y + high * 0.76;
    b.box(px + ox * 0.03, bar, pz + oz * 0.03, ux, uz, arms, 0.02, 0.09, paint);
    b.box(
      px + ox * 0.043,
      bar + 0.05,
      pz + oz * 0.043,
      ux,
      uz,
      arms * 0.74,
      0.003,
      0.016,
      ink,
    );
    b.box(
      px + ox * 0.043,
      bar + 0.022,
      pz + oz * 0.043,
      ux,
      uz,
      arms * 0.5,
      0.003,
      0.014,
      ink,
    );

    // The stick is tied on behind, and leans out to one side.
    const s = random() < 0.5 ? -1 : 1;
    const lean = 0.35 + random() * 0.45;
    const [c, d] = [Math.cos(lean), Math.sin(lean)];
    const root = {x: px - ox * 0.03, y: bar - 0.12, z: pz - oz * 0.03};
    const at = (up: number, over: number, off: number): THREE.Vector3 =>
      new THREE.Vector3(
        root.x + ux * s * (d * up + c * over) + ox * off,
        root.y + c * up - d * over,
        root.z + uz * s * (d * up + c * over) + oz * off,
      );
    pipe(b, at(0, 0, 0), at(stick, 0, 0), 0.007, pole);
    const [wide, deep] = flag;
    const steps = 4;
    const wave = random() * 6;
    // It droops, the more the further it is from the stick.
    const hang = 0.05 + random() * 0.16;
    for (let k = 0; k < steps; k++) {
      const edge = (n: number, up: number): THREE.Vector3 => {
        const t = n / steps;
        const p = at(
          stick - 0.02 - (1 - up) * deep,
          t * wide,
          Math.sin(wave + t * 5) * 0.035 * t,
        );
        p.y -= hang * t * t;
        return p;
      };
      const [t0, t1] = [k / steps, (k + 1) / steps];
      for (const side of [-1, 1]) {
        cloth.quad(
          edge(k, 0),
          edge(k + 1, 0),
          edge(k + 1, 1),
          edge(k, 1),
          {x: ox * side, y: 0.25, z: oz * side},
          plainWhite,
          [t0, 0],
          [t1, 0],
          [t1, 1],
          [t0, 1],
        );
      }
    }
    if (size < R.held) {
      // Two posts and a rail, with the young tree tied between them.
      for (const w of [-0.24, 0.24]) {
        b.box(x + ux * w, y - 0.3, z + uz * w, ux, uz, 0.075, 0.075, 1.2, post);
      }
      b.box(
        x + ox * 0.05,
        y + 0.74,
        z + oz * 0.05,
        ux,
        uz,
        0.6,
        0.03,
        0.09,
        post,
      );
    }
  }
}

function starsAndStripes(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  const [w, h] = [380, 208];
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) {
    throw new Error("no 2D canvas to draw a flag on");
  }
  for (let k = 0; k < 13; k++) {
    c.fillStyle = k % 2 ? "#f3f1ec" : "#b3202f";
    c.fillRect(0, (k * h) / 13, w, h / 13 + 1);
  }
  const [bw, bh] = [w * 0.4, (h * 7) / 13];
  c.fillStyle = "#27305c";
  c.fillRect(0, 0, bw, bh);
  c.fillStyle = "#f3f1ec";
  for (let row = 0; row < 9; row++) {
    for (let k = 0; k < (row % 2 ? 5 : 6); k++) {
      const x = (bw * (k * 2 + 1 + (row % 2))) / 12;
      const y = (bh * (row + 1)) / 10;
      c.beginPath();
      for (let p = 0; p < 10; p++) {
        const a = -Math.PI / 2 + (p * Math.PI) / 5;
        const r = p % 2 ? 2 : 4.8;
        c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      c.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  sendPicture(map);
  return map;
}

// ---- round the gravel ----------------------------------------------------------------

function drawMemorials(b: MeshBuilder, lie: Lie): Array<THREE.Mesh> {
  const random = rng(9);
  const {square, edging} = R;
  const sleeper = wood(edging.color);
  square.forEach((p, k) => {
    along([p, square[(k + 1) % 4]], 2.4, lie, (a, c) => {
      const len = Math.hypot(c.x - a.x, c.z - a.z) || 1;
      b.box(
        (a.x + c.x) / 2,
        (a.y + c.y) / 2 - 0.2,
        (a.z + c.z) / 2,
        (c.x - a.x) / len,
        (c.z - a.z) / len,
        len - 0.01,
        edging.wide,
        edging.tall + 0.2,
        vary(sleeper, random, 0.12),
      );
    });
  });
  for (const [x, z, ox, oz] of R.benches) {
    const p = new THREE.Vector3(x, lie(x, z), z);
    bench(b, p, Math.atan2(-ox, oz), wood(C.wood), 1.5);
    harden(x, z, [oz, -ox], 1.5, 0.55, p.y + 0.9);
  }
  // Small flowers in among the silver bushes.
  for (const [x0, z0, x1, z1] of R.borders) {
    for (let k = 0; k < 40; k++) {
      const t = random();
      const x = x0 + (x1 - x0) * t + (random() - 0.5) * 0.6;
      const z = z0 + (z1 - z0) * t;
      bloom(b, {x, y: lie(x, z) + 0.04, z}, random);
    }
  }
  return [
    ...drawBadge(b, lie, random),
    ...drawTowers(b, lie, random),
    ...drawSteel(b, lie, random),
    ...drawLectern(b, lie),
    ...R.seats.flatMap(([x, z, ox, oz], k) => {
      const len = Math.hypot(ox, oz);
      return seat(b, lie, [x, z], [ox / len, oz / len], k);
    }),
  ];
}

/** A tuft of leaves with a flower or two over it. */
function bloom(
  b: MeshBuilder,
  {x, y, z}: THREE.Vector3Like,
  random: () => number,
): void {
  const green = vary(plain(C.leaf), random, 0.3);
  const tint = plain(C.bloom[Math.floor(random() * C.bloom.length)]);
  drum(b, x, y - 0.02, z, 0.035, 0.1, 0.09, 7, green, green);
  for (let k = 0; k < 4; k++) {
    const a = random() * 6.3;
    const r = random() * 0.08;
    const [fx, fz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    drum(
      b,
      fx,
      y + 0.09 + random() * 0.05,
      fz,
      0.012,
      0.034,
      0.022,
      6,
      tint,
      tint,
    );
  }
}

/** A field stone stood on end: as many sides as it likes, no two alike. */
function rock(
  b: MeshBuilder,
  [x, z]: Pair,
  y: number,
  [ux, uz]: Pair,
  [wide, deep, tall]: readonly [number, number, number],
  paint: THREE.Color,
  random: () => number,
  /** How much is left of its width at the top. */
  top = 0.62,
): void {
  const [sides, tiers] = [9, 6];
  const rough = Array.from({length: sides}, () => 0.86 + random() * 0.24);
  const ring = Array.from({length: tiers + 1}, (_, t) => {
    const up = t / tiers;
    const slim = 1 - (1 - top) * up ** 1.4;
    return rough.map((r, k) => {
      const a = (k / sides) * Math.PI * 2;
      const far = r * slim * (0.93 + random() * 0.14);
      const s = (Math.cos(a) * wide * far) / 2;
      const o = (Math.sin(a) * deep * far) / 2;
      const h = up * tall + (t === tiers ? (random() - 0.6) * 0.12 : 0);
      return new THREE.Vector3(
        x + ux * s - uz * o,
        y - 0.2 + h * ((tall + 0.2) / tall),
        z + uz * s + ux * o,
      );
    });
  });
  const middle = new THREE.Vector3(x, y, z);
  for (let t = 0; t < tiers; t++) {
    for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides;
      const [p, q, r, s] = [
        ring[t][k],
        ring[t][n],
        ring[t + 1][n],
        ring[t + 1][k],
      ];
      const out = p.clone().add(q).multiplyScalar(0.5).sub(middle).setY(0.05);
      const face = q.clone().sub(p).cross(s.clone().sub(p)).normalize();
      if (face.dot(out) < 0) {
        face.negate();
      }
      b.quad(p, q, r, s, face, vary(paint, random, 0.14));
    }
  }
  const cap = ring[tiers];
  const peak = cap
    .reduce((sum, p) => sum.add(p), new THREE.Vector3())
    .multiplyScalar(1 / sides);
  peak.y += 0.03;
  for (let k = 0; k < sides; k++) {
    b.tri(peak, cap[k], cap[(k + 1) % sides], UP, paint);
  }
}

/** The firefighters' badge in black steel, up on a rock, with what people
 *  have left at the foot of it. */
function drawBadge(
  b: MeshBuilder,
  lie: Lie,
  random: () => number,
): Array<THREE.Mesh> {
  const {at, rock: R0, up, size, hole, thick, steel} = R.badge;
  const [x, z] = at;
  const y = lie(x, z);
  const lump = new Paint(R0.color, LAYER.concrete);
  rock(b, at, y, [1, 0], [R0.wide, R0.deep, R0.tall], lump, random);
  harden(x, z, [1, 0], R0.wide, R0.deep, y + R0.tall);
  const black = plain(steel);
  const cy = y + up;
  for (const s of [-0.09, 0.09]) {
    b.box(
      x + s,
      y + R0.tall - 0.15,
      z,
      1,
      0,
      0.035,
      0.035,
      up - size - R0.tall + 0.22,
      black,
    );
  }
  // Four wide arms, with a gap between each and the next. Each is flat across
  // the end and swells out toward its corners.
  const point = (a: number, r: number, o: number): THREE.Vector3 =>
    new THREE.Vector3(x + Math.cos(a) * r, cy + Math.sin(a) * r, z + o);
  const [arc, parts] = [1.4, 8];
  for (let arm = 0; arm < 4; arm++) {
    const mid = (arm * Math.PI) / 2;
    const rim = (t: number): number =>
      size * (0.9 + 0.1 * Math.cos(t * 2.6) + 0.1 * t * t);
    for (let k = 0; k < parts; k++) {
      const [t0, t1] = [k, k + 1].map(n => (n / parts) * 2 - 1);
      const [a0, a1] = [t0, t1].map(t => mid + (t * arc) / 2);
      const [r0, r1] = [rim(t0), rim(t1)];
      for (const s of [-1, 1]) {
        const o = (s * thick) / 2;
        b.quad(
          point(a0, hole, o),
          point(a0, r0, o),
          point(a1, r1, o),
          point(a1, hole, o),
          {x: 0, y: 0, z: s},
          black,
        );
      }
      const h = thick / 2;
      const m = (a0 + a1) / 2;
      const out = {x: Math.cos(m), y: Math.sin(m), z: 0};
      b.quad(
        point(a0, r0, -h),
        point(a0, r0, h),
        point(a1, r1, h),
        point(a1, r1, -h),
        out,
        black,
      );
      b.quad(
        point(a0, hole, -h),
        point(a0, hole, h),
        point(a1, hole, h),
        point(a1, hole, -h),
        {x: -out.x, y: -out.y, z: 0},
        black,
      );
    }
  }
  // The bar across the hole, that the number stands on.
  b.box(x, cy - 0.075, z, 1, 0, hole * 2, 0.02, 0.012, black);

  // A wreath, a small cross and some roses.
  const [wx, wz] = [x - 0.42, z + 0.42];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const p = {
      x: wx + Math.cos(a) * 0.2,
      y: y + 0.28 + Math.sin(a) * 0.2,
      z: wz - Math.sin(a) * 0.09,
    };
    bloom(b, {...p, y: p.y - 0.06}, random);
  }
  const brown = wood(0x5b321e);
  b.box(x - 0.05, y, z + 0.46, 1, 0, 0.05, 0.03, 0.34, brown);
  b.box(x - 0.05, y + 0.2, z + 0.46, 1, 0, 0.2, 0.03, 0.05, brown);
  roses(
    b,
    {x: x + 0.42, y: y + 0.03, z: z + 0.42},
    {bowl: 0x3f4347, petals: C.bloom, leaf: C.leaf},
    random,
  );
  // A slatted tub for whatever the wind blows about.
  const [tx, tz] = [x - 1.3, z - 1.6];
  const ty = lie(tx, tz);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const [px, pz] = [tx + Math.cos(a) * 0.32, tz + Math.sin(a) * 0.32];
    const slat = vary(wood(0x9a5b34), random, 0.12);
    b.box(px, ty, pz, -Math.sin(a), Math.cos(a), 0.11, 0.025, 0.86, slat);
  }
  return [1, -1].map(s =>
    placard(
      new THREE.Vector3(x, cy, z + s * (thick / 2 + 0.004)),
      {x: 0, z: s},
      size * 2,
      size * 2,
      [512, 512],
      number343,
      {roughness: 0.5, alphaTest: 0.5},
    ),
  );
}

/** What is cut into the badge: a letter on each arm, and the number. */
function number343(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.clearRect(0, 0, w, h);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#1b1f25";
  c.font = 'bold 150px "Times New Roman", Times, serif';
  c.fillText("343", w / 2, h * 0.5, w * 0.46);
  c.fillStyle = "#59616b";
  c.font = 'bold 92px "Times New Roman", Times, serif';
  c.fillText("FD", w / 2, h * 0.145);
  c.fillText("NY", w / 2, h * 0.865);
  // Badges that visitors have pinned to it.
  for (const [x, y, edge, middle] of [
    [0.12, 0.3, "#8c1f26", "#d9b04a"],
    [0.13, 0.56, "#24508c", "#e8e5dc"],
    [0.23, 0.66, "#b9923c", "#1c2433"],
    [0.33, 0.8, "#d8d5cc", "#7d8a45"],
    [0.68, 0.8, "#8f7bb5", "#e8e5dc"],
    [0.76, 0.64, "#24508c", "#c23034"],
  ] as ReadonlyArray<readonly [number, number, string, string]>) {
    c.fillStyle = edge;
    c.beginPath();
    c.arc(w * x, h * y, 31, 0, 7);
    c.fill();
    c.fillStyle = middle;
    c.beginPath();
    c.arc(w * x, h * y, 19, 0, 7);
    c.fill();
  }
}

/** The two towers: one dark stone with a slot cut down it, on a block. */
function drawTowers(
  b: MeshBuilder,
  lie: Lie,
  random: () => number,
): Array<THREE.Mesh> {
  const {at, out} = R.towers;
  const [ox, oz] = out;
  const u: Pair = [oz, -ox];
  const [x, z] = at;
  const y = lie(x, z);
  const stone = cut(C.slate);
  b.box(x, y - 0.1, z, ...u, 0.86, 0.66, 0.17, stone);
  b.box(x, y + 0.07, z, ...u, 0.62, 0.42, 0.52, stone);
  const [foot, high, wide] = [y + 0.59, 1.36, 0.225];
  b.box(x, foot, z, ...u, wide * 2 + 0.05, 0.2, 0.32, stone);
  for (const s of [-1, 1]) {
    const o = s * (wide / 2 + 0.025);
    b.box(
      x + u[0] * o,
      foot + 0.32,
      z + u[1] * o,
      ...u,
      wide,
      0.2,
      high - 0.32,
      stone,
    );
  }
  harden(x, z, u, 0.86, 0.66, foot + high);
  // Coins and badges, all round the ledges.
  for (let k = 0; k < 26; k++) {
    const s = (random() - 0.5) * (k < 12 ? 0.54 : 0.78);
    const o = k < 12 ? 0.15 + random() * 0.03 : 0.25 + random() * 0.05;
    const {edges} = R.gate;
    const tint = plain(edges[Math.floor(random() * edges.length)]);
    const h = k < 12 ? 0.59 : 0.07;
    drum(
      b,
      x + u[0] * s + ox * o,
      y + h,
      z + u[1] * s + oz * o,
      0.026,
      0.026,
      0.012,
      8,
      tint,
      tint,
    );
  }
  return [
    placard(
      new THREE.Vector3(x + ox * 0.215, y + 0.4, z + oz * 0.215),
      {x: ox, z: oz},
      0.42,
      0.1,
      [420, 100],
      (c, w, h) => {
        c.fillStyle = "#9a9c9c";
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#4c4f52";
        for (let k = 0; k < 5; k++) {
          c.fillRect(w * 0.18, 16 + k * 15, w * 0.64, 4);
        }
        for (const p of [0.09, 0.91]) {
          c.beginPath();
          c.arc(w * p, h / 2, 26, 0, 7);
          c.fill();
        }
      },
      {roughness: 0.35, metalness: 0.5},
    ),
  ];
}

/** Sandstone, holding up a bent piece of a beam from one of the towers. */
function drawSteel(
  b: MeshBuilder,
  lie: Lie,
  random: () => number,
): Array<THREE.Mesh> {
  const {at, out} = R.steel;
  const [ox, oz] = out;
  const u: Pair = [oz, -ox];
  const [x, z] = at;
  const y = lie(x, z);
  const tan = new Paint(C.sandstone, LAYER.concrete);
  rock(b, at, y, u, [0.72, 0.52, 1.62], tan, random, 0.5);
  harden(x, z, u, 0.75, 0.55, y + 1.8);
  // Two thick plates that meet, set into the top corner of it on a slant.
  const rust = plain(C.rust);
  const middle = new THREE.Vector3(x + u[0] * 0.13, y + 1.6, z + u[1] * 0.13);
  const e1 = new THREE.Vector3(u[0], 0.75, u[1]).normalize();
  const e3 = new THREE.Vector3(ox, 0.1, oz).normalize();
  const e2 = new THREE.Vector3().crossVectors(e3, e1).normalize();
  const slab = ([a0, a1]: Pair, [b0, b1]: Pair, [c0, c1]: Pair): void => {
    const p = (s: number, t: number, o: number): THREE.Vector3 =>
      middle
        .clone()
        .addScaledVector(e1, s)
        .addScaledVector(e2, t)
        .addScaledVector(e3, o);
    const put = (
      n: THREE.Vector3,
      s: number,
      ...c: Array<THREE.Vector3>
    ): void =>
      b.quad(
        c[0],
        c[1],
        c[2],
        c[3],
        n.clone().multiplyScalar(s),
        vary(rust, random, 0.2),
      );
    put(e3, 1, p(a0, b0, c1), p(a1, b0, c1), p(a1, b1, c1), p(a0, b1, c1));
    put(e3, -1, p(a0, b0, c0), p(a1, b0, c0), p(a1, b1, c0), p(a0, b1, c0));
    put(e1, 1, p(a1, b0, c0), p(a1, b1, c0), p(a1, b1, c1), p(a1, b0, c1));
    put(e1, -1, p(a0, b0, c0), p(a0, b1, c0), p(a0, b1, c1), p(a0, b0, c1));
    put(e2, 1, p(a0, b1, c0), p(a1, b1, c0), p(a1, b1, c1), p(a0, b1, c1));
    put(e2, -1, p(a0, b0, c0), p(a1, b0, c0), p(a1, b0, c1), p(a0, b0, c1));
  };
  slab([-0.24, 0.24], [-0.02, 0.05], [-0.16, 0.2]);
  slab([-0.24, 0.24], [0.05, 0.34], [-0.16, -0.09]);
  const board = {
    middle: new THREE.Vector3(x + ox * 0.42, y + 0.34, z + oz * 0.42),
    out: {x: ox, z: oz},
    wide: 0.5,
    tall: 0.52,
  };
  const glow = glowRound(board, [[0, 0, 1, 1]]);
  plaques.add({what: "steel", ...board, glow});
  return [
    glow,
    placard(
      board.middle,
      board.out,
      board.wide,
      board.tall,
      [800, 832],
      steelWords,
      {roughness: 0.4},
    ),
  ];
}

/** What it says by the piece of steel. ui/plaque.ts has a photograph of it. */
function steelWords(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = "#d3e0ea";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#2b3440";
  c.textAlign = "center";
  const say = (
    lines: ReadonlyArray<string>,
    from: number,
    step: number,
    font: string,
  ): void => {
    c.font = `${font} "Times New Roman", Times, serif`;
    lines.forEach((line, k) =>
      c.fillText(line, w / 2, from + k * step, w * 0.88),
    );
  };
  say(
    [
      "This sculpture, containing September",
      "11th 2001 steel from the World Trade",
      "Centre Towers, was kindly donated by",
      "the FDNY Carolina Retirees",
      "Association in October 2024.",
    ],
    74,
    55,
    "600 45px",
  );
  say(
    [
      "The sculpture was officially unveiled",
      "by the U.S. Ambassador to Ireland,",
      "Edward S. Walsh, at a remembrance",
      "ceremony in this garden on",
      "September 11th 2025.",
    ],
    404,
    55,
    "600 45px",
  );
  say(
    [
      "Sculpture Designer: Rob Jacob, Scilly, Kinsale, Co. Cork.",
      "Stonemason: Seamus May, Ballinrobe, Co. Mayo.",
      "Granite Stone: Joe Larkin's Quarry, Connemara, Co. Galway.",
    ],
    712,
    34,
    "italic 28px",
  );
}

/** A sloping stone with the story of the garden on it, in its own flower bed. */
function drawLectern(b: MeshBuilder, lie: Lie): Array<THREE.Mesh> {
  const {at, out} = R.lectern;
  const [ox, oz] = out;
  const u: Pair = [oz, -ox];
  const [x, z] = at;
  const y = lie(x, z);
  const grey = cut(0x6f747c);
  for (const s of [-0.2, 0.2]) {
    b.box(x + u[0] * s, y - 0.1, z + u[1] * s, ox, oz, 0.3, 0.13, 0.78, grey);
  }
  const {half, up, back} = R.lectern;
  const [deep, high] = [half[1] * Math.sin(back), half[1] * Math.cos(back)];
  const p = (s: number, t: number, o: number): THREE.Vector3 =>
    new THREE.Vector3(
      x + u[0] * s * half[0] - ox * t * deep + ox * o * 0.5,
      y + up + t * high + o,
      z + u[1] * s * half[0] - oz * t * deep + oz * o * 0.5,
    );
  const tilt = {x: ox * 0.55, y: 0.83, z: oz * 0.55};
  const dark = cut(0x59647f);
  const thick = -0.09;
  b.quad(p(-1, -1, 0), p(1, -1, 0), p(1, 1, 0), p(-1, 1, 0), tilt, dark);
  b.quad(
    p(-1, -1, thick),
    p(1, -1, thick),
    p(1, -1, 0),
    p(-1, -1, 0),
    {x: ox, y: -0.4, z: oz},
    grey,
  );
  b.quad(
    p(-1, 1, thick),
    p(1, 1, thick),
    p(1, 1, 0),
    p(-1, 1, 0),
    {x: -ox, y: 0.4, z: -oz},
    grey,
  );
  b.quad(
    p(-1, -1, thick),
    p(1, -1, thick),
    p(1, 1, thick),
    p(-1, 1, thick),
    {x: -tilt.x, y: -tilt.y, z: -tilt.z},
    grey,
  );
  for (const s of [-1, 1]) {
    b.quad(
      p(s, -1, thick),
      p(s, 1, thick),
      p(s, 1, 0),
      p(s, -1, 0),
      {x: u[0] * s, y: 0, z: u[1] * s},
      grey,
    );
  }
  harden(x, z, u, 0.95, 0.75, y + 1.1);
  const board = {
    middle: p(0, 0, 0.004),
    out: {x: ox, z: oz},
    back,
    wide: half[0] * 2,
    tall: half[1] * 2,
  };
  const glow = glowRound(board, [[0, 0, 1, 1]]);
  plaques.add({what: "kathleen", ...board, glow});
  return [
    glow,
    placard(
      board.middle,
      board.out,
      board.wide,
      board.tall,
      [1000, 1040],
      kathleensWords,
      {roughness: 0.35},
      back,
    ),
  ];
}

/** Blue granite with gold letters cut in it. The oval has her picture in it
 *  really, which is in ui/plaque.ts. */
function kathleensWords(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const random = rng(2011);
  c.fillStyle = "#6b7898";
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 2600; k++) {
    c.fillStyle = ["#46506e", "#8593b2", "#38405a", "#66506f"][k % 4];
    c.globalAlpha = 0.12 + random() * 0.25;
    c.beginPath();
    c.ellipse(
      random() * w,
      random() * h,
      4 + random() * 20,
      3 + random() * 9,
      random() * 3,
      0,
      7,
    );
    c.fill();
  }
  c.globalAlpha = 1;
  for (const [size, colour] of [
    [1, "#f1ece0"],
    [0.84, "#b49a78"],
  ] as const) {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(w * 0.33, h * 0.15, 72 * size, 96 * size, 0, 0, 7);
    c.fill();
  }
  c.fillStyle = "#f0cf72";
  c.textAlign = "center";
  c.font = '600 41px "Times New Roman", Times, serif';
  [
    "THIS GARDEN OF REMEMBRANCE WAS CREATED BY KATHLEEN MURPHY",
    "AND IS DEDICATED TO FR. MICHAEL JUDGE, CHAPLIN OF THE NEW YORK",
    "FIRE DEPARTMENT AND THE 343 FIRE FIGHTERS WHO LOST THEIR LIVES",
    "ON 11 SEPTEMBER 2001. KATHLEEN GREW UP HERE AND SPENT THE LAST",
    "40 YEARS OF HER LIFE IN NEW YORK CITY WORKING AS A SENIOR STAFF",
    "NURSE IN LENNOX HILL HOSPITAL. KATHLEEN DIED ON 29 MARCH 2011.",
    "AFTER A COURAGEOUS BATTLE WITH CANCER AND THIS GARDEN",
    "ENSURES THAT HER MEMORY AND THAT OF THE 9/11 FIRE FIGHTERS",
    "LIVES ON.",
  ].forEach((line, k) => c.fillText(line, w / 2, h * 0.34 + k * 62, w * 0.89));
  c.font = 'italic 600 66px "Times New Roman", Times, serif';
  c.fillText("May They All Rest In Peace", w / 2, h * 0.925, w * 0.6);
}

/** A seat of pale speckled granite. Some have writing across the back. */
function seat(
  b: MeshBuilder,
  lie: Lie,
  [x, z]: Pair,
  [ox, oz]: Pair,
  which: number,
): Array<THREE.Mesh> {
  const u: Pair = [oz, -ox];
  const y = lie(x, z);
  const stone = cut(C.granite);
  const put = (
    s: number,
    o: number,
    up: number,
    [wide, deep, tall]: readonly [number, number, number],
  ): void =>
    b.box(
      x + u[0] * s + ox * o,
      y + up,
      z + u[1] * s + oz * o,
      ...u,
      wide,
      deep,
      tall,
      stone,
    );
  for (const s of [-0.68, 0.68]) {
    put(s, 0, -0.1, [0.15, 0.42, 0.5]);
  }
  harden(x, z, u, 1.75, 0.55, y + 0.95);
  seats.add({x, y: y + (which === 2 ? 0.51 : 0.49), z}, {x: ox, z: oz}, 1.5);
  if (which === 2) {
    // A plain slab between two square ends.
    put(0, 0, 0.38, [1.6, 0.44, 0.13]);
    for (const s of [-0.86, 0.86]) {
      put(s, 0, -0.1, [0.24, 0.46, 0.92]);
    }
    return [];
  }
  put(0, 0.02, 0.4, [1.66, 0.48, 0.09]);
  put(0, -0.22, 0.49, [1.6, 0.1, 0.46]);
  for (const s of [-0.76, 0.76]) {
    put(s, -0.04, 0.49, [0.13, 0.36, 0.13]);
    put(s, -0.13, 0.62, [0.13, 0.2, 0.09]);
  }
  return [
    placard(
      new THREE.Vector3(x - ox * 0.167, y + 0.76, z - oz * 0.167),
      {x: ox, z: oz},
      1.36,
      0.3,
      [680, 150],
      (c, w, h) => {
        c.fillStyle = "#c9cbcb";
        c.fillRect(0, 0, w, h);
        const random = rng(which + 3);
        for (let k = 0; k < 2200; k++) {
          const v = random() < 0.5 ? 90 : 235;
          c.fillStyle = `rgba(${v},${v},${v},0.3)`;
          c.fillRect(random() * w, random() * h, 2, 2);
        }
        c.fillStyle = "#2c2e31";
        const four = which === 0;
        for (const p of [0.2, 0.8]) {
          for (let k = 0; k < 5; k++) {
            const wide = [0.2, 0.26, 0.17, 0.28, 0.22][k];
            c.fillRect(w * (p - wide / 2), 30 + k * 21, w * wide, 7);
          }
        }
        // The pipers' badge between them: a cross and a shamrock.
        c.beginPath();
        c.arc(w / 2, h / 2, 44, 0, 7);
        c.fill();
        c.fillStyle = "#c9cbcb";
        c.beginPath();
        c.arc(w / 2, h / 2, 33, 0, 7);
        c.fill();
        c.fillStyle = four ? "#1f8a43" : "#2c2e31";
        for (const a of [-Math.PI / 2, 0.45, Math.PI - 0.45]) {
          c.beginPath();
          c.arc(
            w / 2 + Math.cos(a) * 11,
            h / 2 - 3 + Math.sin(a) * 11,
            10,
            0,
            7,
          );
          c.fill();
        }
        c.fillRect(w / 2 - 2, h / 2, 4, 22);
      },
      {roughness: 0.6},
    ),
  ];
}
