import * as THREE from "three";
import {SAINT_ELTINS} from "../config";
import {MeshBuilder, rng, sendPicture} from "../render/builder";
import {dress} from "../render/lit";
import {placard} from "./signs";

// One grave at St Eltin's that is as it really is, and not made up: a front
// like a small temple's in white marble, with a black stone let into it. It is
// from a photograph the family sent, and the words on it are theirs.

type Pair = readonly [number, number];
type At = {x: number; y: number; z: number};

const M = SAINT_ELTINS.marble;
/** How many metres of marble the picture of it covers. */
const SPAN = 0.7;
const WHITE = new THREE.Color(1, 1, 1);

/** The whole of the stone, with `foot` the middle of the front of its base and
 *  `out` the way that it looks. */
export function marbleGrave(foot: At, out: Pair): Array<THREE.Mesh> {
  const [ox, oz] = out;
  /** Right and left as somebody reading it has them, up, and out at them. */
  const at = (u: number, y: number, t: number): THREE.Vector3 =>
    new THREE.Vector3(
      foot.x + oz * u + ox * t,
      foot.y + y,
      foot.z - ox * u + oz * t,
    );
  const way = (u: number, y: number, t: number): THREE.Vector3 =>
    new THREE.Vector3(oz * u + ox * t, y, -ox * u + oz * t).normalize();
  const b = new MeshBuilder({cell: Infinity});

  type Corner = readonly [u: number, y: number, t: number];
  /** Four corners of marble. The veins run on from one piece to the next. */
  const face = (n: Corner, ...four: ReadonlyArray<Corner>): void => {
    const uv = four.map(([u, y, t]): [number, number] => {
      const flat = Math.abs(n[1]) > 0.7;
      const side = Math.abs(n[0]) > 0.7;
      return [(side ? t : u) / SPAN + 0.5, (flat ? t : y) / SPAN];
    });
    const [p, q, r, s] = four.map(c => at(...c));
    b.quad(p, q, r, s, way(...n), WHITE, uv[0], uv[1], uv[2], uv[3]);
  };
  const block = (
    [u0, u1]: Pair,
    [y0, y1]: Pair,
    [t0, t1]: Pair,
    front = true,
  ): void => {
    if (front) {
      face([0, 0, 1], [u0, y0, t1], [u1, y0, t1], [u1, y1, t1], [u0, y1, t1]);
    }
    face([0, 0, -1], [u0, y0, t0], [u1, y0, t0], [u1, y1, t0], [u0, y1, t0]);
    face([-1, 0, 0], [u0, y0, t0], [u0, y0, t1], [u0, y1, t1], [u0, y1, t0]);
    face([1, 0, 0], [u1, y0, t0], [u1, y0, t1], [u1, y1, t1], [u1, y1, t0]);
    face([0, 1, 0], [u0, y1, t0], [u1, y1, t0], [u1, y1, t1], [u0, y1, t1]);
  };
  /** Something cut to a shape all the way round: how high, and how far out
   *  from the block that it is cut on, from the bottom of it up. */
  const mould = (
    [u0, u1]: Pair,
    [t0, t1]: Pair,
    shape: ReadonlyArray<Pair>,
  ): void => {
    shape.slice(1).forEach(([y1, o1], k) => {
      const [y0, o0] = shape[k];
      const lean = o0 - o1;
      const up = y1 - y0;
      face(
        [0, lean, up],
        [u0 - o0, y0, t1 + o0],
        [u1 + o0, y0, t1 + o0],
        [u1 + o1, y1, t1 + o1],
        [u0 - o1, y1, t1 + o1],
      );
      for (const s of [-1, 1]) {
        const [a, c] = s < 0 ? [u0 - o0, u0 - o1] : [u1 + o0, u1 + o1];
        face(
          [s * up, lean, 0],
          [a, y0, t0],
          [a, y0, t1 + o0],
          [c, y1, t1 + o1],
          [c, y1, t0],
        );
      }
    });
  };

  // ---- the base ----------------------------------------------------------
  const base = M.base.tall;
  const plinth = base + M.plinth.tall;
  const half = M.plinth.wide / 2;
  const back = -M.deep;
  mould(
    [-half, half],
    [back - 0.05, M.plinth.out],
    [
      [base, 0],
      [plinth - 0.012, 0],
      [plinth, -0.012],
    ],
  );
  face(
    [0, 1, 0],
    [-half, plinth, back - 0.05],
    [half, plinth, back - 0.05],
    [half, plinth, M.plinth.out - 0.012],
    [-half, plinth, M.plinth.out - 0.012],
  );
  face(
    [0, 0, -1],
    [-half, base, back - 0.05],
    [half, base, back - 0.05],
    [half, plinth, back - 0.05],
    [-half, plinth, back - 0.05],
  );

  // ---- the two columns, and what is between them ---------------------------
  const {wide, tall, flutes, deep: cut} = M.column;
  const edge = M.wide / 2;
  const top = plinth + tall;
  block([-edge + 0.03, edge - 0.03], [plinth, top], [back, -0.035]);
  for (const s of [-1, 1]) {
    const [u0, u1]: Pair = s < 0 ? [-edge, -edge + wide] : [edge - wide, edge];
    const low = plinth + 0.2;
    const high = top - 0.21;
    // A square foot, two rounds, then the shaft; and the same upside down,
    // opening out under what it holds up.
    mould(
      [u0, u1],
      [back, 0],
      [
        [plinth, 0.014],
        [plinth + 0.125, 0.014],
        [plinth + 0.14, 0.004],
        [plinth + 0.155, 0.018],
        [plinth + 0.17, 0.02],
        [plinth + 0.182, 0.012],
        [low, 0],
      ],
    );
    mould(
      [u0, u1],
      [back, 0],
      [
        [high, 0],
        [high + 0.012, 0.014],
        [high + 0.026, 0.017],
        [high + 0.04, 0.004],
        [high + 0.07, 0.004],
        [high + 0.1, 0.012],
        [high + 0.125, 0.03],
        [high + 0.13, 0.04],
        [top, 0.042],
      ],
    );
    for (const [side, u] of [
      [-1, u0],
      [1, u1],
    ]) {
      face(
        [side, 0, 0],
        [u, low, back],
        [u, low, 0],
        [u, high, 0],
        [u, high, back],
      );
    }
    // The flutes: each a hollow with a round bottom, and stopped short of the
    // ends of the shaft.
    const from = low + 0.05;
    const to = high - 0.05;
    face([0, 0, 1], [u0, low, 0], [u1, low, 0], [u1, from, 0], [u0, from, 0]);
    face([0, 0, 1], [u0, to, 0], [u1, to, 0], [u1, high, 0], [u0, high, 0]);
    const step = (u1 - u0) / (flutes + 0.5);
    const round = 5;
    let u = u0;
    for (let k = 0; k < flutes; k++) {
      const a = u0 + step * (k + 0.5);
      const w = step * 0.62;
      face([0, 0, 1], [u, from, 0], [a, from, 0], [a, to, 0], [u, to, 0]);
      for (let j = 0; j < round; j++) {
        const [p, q] = [j, j + 1].map(n => (n / round) * Math.PI);
        const [x0, x1] = [p, q].map(r => a + (w * (1 - Math.cos(r))) / 2);
        const [d0, d1] = [p, q].map(r => -cut * Math.sin(r));
        const n: Corner = [-(d1 - d0), 0, x1 - x0];
        face(n, [x0, from, d0], [x1, from, d1], [x1, to, d1], [x0, to, d0]);
      }
      u = a + w;
    }
    face([0, 0, 1], [u, from, 0], [u1, from, 0], [u1, to, 0], [u, to, 0]);
  }
  face(
    [0, 1, 0],
    [-edge - 0.042, top, back],
    [edge + 0.042, top, back],
    [edge + 0.042, top, 0.042],
    [-edge - 0.042, top, 0.042],
  );

  // ---- the gable -----------------------------------------------------------
  const {rise, rim} = M.gable;
  const span = edge + 0.012;
  const peak = top + rise;
  const slope = Math.atan2(rise, span);
  /** The rim is as thick as this measured straight up, and along the foot. */
  const thick = rim / Math.cos(slope);
  const inner = span - rim / Math.sin(slope);
  for (const s of [-1, 1]) {
    // Down the slope outside, across the face of the rim, and the step in.
    const n: Corner = [s * Math.sin(slope), Math.cos(slope), 0];
    face(
      n,
      [s * span, top, back],
      [s * span, top, 0.03],
      [0, peak, 0.03],
      [0, peak, back],
    );
    face(
      [0, 0, 1],
      [s * span, top, 0.03],
      [s * inner, top, 0.03],
      [0, peak - thick, 0.03],
      [0, peak, 0.03],
    );
    face(
      [-n[0], -n[1], 0],
      [s * inner, top, 0],
      [s * inner, top, 0.03],
      [0, peak - thick, 0.03],
      [0, peak - thick, 0],
    );
    face(
      [0, 0, -1],
      [s * span, top, back],
      [0, top, back],
      [0, peak, back],
      [0, peak, back],
    );
  }

  // ---- the cross on top ------------------------------------------------------
  const C = M.cross;
  const mid = back / 2;
  mould(
    [-C.foot / 2, C.foot / 2],
    [back + 0.01, -0.012],
    [
      [peak - 0.2, 0],
      [peak + 0.1, 0],
      [peak + 0.13, -0.05],
    ],
  );
  const rest = peak + 0.13;
  block(
    [-C.foot / 2 + 0.05, C.foot / 2 - 0.05],
    [rest - 0.02, rest],
    [back + 0.03, -0.062],
  );
  const t: Pair = [mid - C.thick / 2, mid + C.thick / 2];
  const w = C.thick * 0.62;
  block([-w, w], [rest, rest + C.tall], t);
  const arm = rest + C.tall * 0.66;
  block(
    [-C.arms / 2, C.arms / 2],
    [arm - w, arm + w],
    [t[0] + 0.002, t[1] - 0.002],
  );

  const stone = new THREE.Mesh(
    b.geometry(),
    dress(new THREE.MeshStandardMaterial({map: marble(), roughness: 0.42})),
  );
  stone.castShadow = stone.receiveShadow = true;

  // ---- what is written and carved on it --------------------------------------
  const look = {x: ox, z: oz};
  const gap = M.wide - wide * 2 + 0.02;
  const panel = {tall, mid: plinth + tall / 2};
  return [
    stone,
    footing(at, way),
    placard(
      at(0, panel.mid, M.panel),
      look,
      gap,
      panel.tall,
      [880, Math.round((880 * panel.tall) / gap)],
      inscription,
      {roughness: 0.16, metalness: 0.1},
    ),
    gable(at, way, inner, top, peak - thick),
    placard(
      at(0, base + M.plinth.tall * 0.47, M.plinth.out + 0.002),
      look,
      0.42,
      M.plinth.tall * 0.72,
      [420, Math.round((420 * M.plinth.tall * 0.72) / 0.42)],
      (c, w, h) => relief(c, w, h, name),
      {roughness: 0.55},
    ),
    placard(
      at(-0.21, 0.29, M.base.out + 0.062),
      look,
      0.42,
      0.36,
      [420, 360],
      children,
      {roughness: 0.75},
    ),
    placard(
      at(0.21, 0.26, M.base.out + 0.052),
      look,
      0.3,
      0.24,
      [300, 240],
      crucifix,
      {roughness: 0.45, metalness: 0.35},
    ),
  ];
}

type Place = (u: number, y: number, t: number) => THREE.Vector3;

/** The dark limestone that it all stands on, and the backs of the two plaques
 *  that lean there. */
function footing(at: Place, way: Place): THREE.Mesh {
  const b = new MeshBuilder({cell: Infinity});
  const box = (
    [u0, u1]: Pair,
    [y0, y1]: Pair,
    [t0, t1]: Pair,
    hex: number,
  ): void => {
    const paint = new THREE.Color(hex);
    const put = (n: THREE.Vector3, ...c: Array<THREE.Vector3>): void =>
      b.quad(c[0], c[1], c[2], c[3], n, paint);
    put(
      way(0, 0, 1),
      at(u0, y0, t1),
      at(u1, y0, t1),
      at(u1, y1, t1),
      at(u0, y1, t1),
    );
    put(
      way(0, 0, -1),
      at(u0, y0, t0),
      at(u1, y0, t0),
      at(u1, y1, t0),
      at(u0, y1, t0),
    );
    put(
      way(-1, 0, 0),
      at(u0, y0, t0),
      at(u0, y0, t1),
      at(u0, y1, t1),
      at(u0, y1, t0),
    );
    put(
      way(1, 0, 0),
      at(u1, y0, t0),
      at(u1, y0, t1),
      at(u1, y1, t1),
      at(u1, y1, t0),
    );
    put(
      way(0, 1, 0),
      at(u0, y1, t0),
      at(u1, y1, t0),
      at(u1, y1, t1),
      at(u0, y1, t1),
    );
  };
  const {wide, tall, out} = M.base;
  box([-wide / 2, wide / 2], [-0.3, tall], [-M.deep - 0.1, out], 0x3d4044);
  // The black stone is let in between the columns, and stands out past them.
  const foot = tall + M.plinth.tall;
  const half = M.wide / 2 - M.column.wide + 0.01;
  box(
    [-half, half],
    [foot, foot + M.column.tall],
    [-0.03, M.panel - 0.001],
    0x0b0c0e,
  );
  box([-0.42, 0], [0, 0.48], [out + 0.02, out + 0.06], 0x505357);
  box([0.06, 0.36], [0, 0.39], [out + 0.02, out + 0.05], 0x33363a);
  const mesh = new THREE.Mesh(
    b.geometry(),
    dress(new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.8})),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// ---- marble ------------------------------------------------------------------

function paper(w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("no 2D canvas to draw marble on");
  }
  return ctx;
}

/** White, with grey veins wandering across it and warm stains here and there. */
function veins(c: CanvasRenderingContext2D, w: number, h: number): void {
  const random = rng(1963);
  c.fillStyle = "#efece5";
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 26; k++) {
    const [x, y] = [random() * w, random() * h];
    const r = w * (0.06 + random() * 0.16);
    const warm = random() < 0.4;
    // Drawn again a width along each way, so that its edges meet.
    for (const [dx, dy] of [
      [0, 0],
      [w, 0],
      [-w, 0],
      [0, h],
      [0, -h],
    ]) {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      const tint = warm ? "214,186,146" : "176,180,186";
      g.addColorStop(0, `rgba(${tint},${warm ? 0.34 : 0.26})`);
      g.addColorStop(1, `rgba(${tint},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
  }
  c.lineCap = "round";
  for (let k = 0; k < 34; k++) {
    let [x, y] = [random() * w, random() * h];
    let turn = 0.7 + (random() - 0.5) * 0.9;
    const dark = 0.08 + random() * 0.2;
    c.strokeStyle = `rgba(122,126,134,${dark})`;
    for (let s = 0; s < 26; s++) {
      turn += (random() - 0.5) * 0.6;
      const step = w * 0.018;
      const [nx, ny] = [x + Math.cos(turn) * step, y + Math.sin(turn) * step];
      c.lineWidth = w * (0.001 + random() * 0.0035);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(nx, ny);
      c.stroke();
      [x, y] = [(nx + w) % w, (ny + h) % h];
    }
  }
}

function marble(): THREE.CanvasTexture {
  const c = paper(512, 512);
  veins(c, 512, 512);
  const map = new THREE.CanvasTexture(c.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  sendPicture(map);
  return map;
}

/** Marble carved so that what `draw` puts down in white stands out from ground
 *  that has been pecked all over with a point. The light is from up on the
 *  left, as it was in the photograph. */
function relief(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
): void {
  const random = rng(5);
  const high = paper(w, h);
  high.fillStyle = "#383838";
  high.fillRect(0, 0, w, h);
  for (let k = 0; k < (w * h) / 26; k++) {
    const v = Math.round(20 + random() * 76);
    high.fillStyle = `rgb(${v},${v},${v})`;
    high.beginPath();
    high.arc(random() * w, random() * h, 1.2 + random() * 2.6, 0, 7);
    high.fill();
  }
  draw(high, w, h);
  const {data} = high.getImageData(0, 0, w, h);
  const skin = paper(w, h);
  veins(skin, w, h);
  const picture = skin.getImageData(0, 0, w, h);
  const up = (x: number, y: number): number =>
    data[
      (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) *
        4
    ];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const fall =
        up(x + 2, y + 2) -
        up(x - 2, y - 2) +
        (up(x + 1, y + 1) - up(x - 1, y - 1)) * 0.6;
      // Low ground is dirtier, as it always is.
      const lit = 0.97 + up(x, y) * 0.0006 + fall * 0.0021;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        picture.data[i + k] = Math.min(255, picture.data[i + k] * lit);
      }
    }
  }
  skin.putImageData(picture, 0, 0);
  c.drawImage(skin.canvas, 0, 0, w, h);
}

/** Strokes one line of something carved, a little sunk along both edges of it
 *  so that one can be seen to go over another. */
function carve(
  c: CanvasRenderingContext2D,
  wide: number,
  line: (c: CanvasRenderingContext2D) => void,
): void {
  for (const [extra, tint] of [
    [7, "#2a2a2a"],
    [0, "#c8c8c8"],
    [-5, "#e4e4e4"],
    [-10, "#f4f4f4"],
  ] as ReadonlyArray<readonly [number, string]>) {
    c.lineWidth = Math.max(1, wide + extra);
    c.strokeStyle = tint;
    c.beginPath();
    line(c);
    c.stroke();
  }
}

/** The three-cornered part, with IHS on it and a fan in each corner. */
function gable(
  at: Place,
  way: Place,
  half: number,
  low: number,
  peak: number,
): THREE.Mesh {
  const [w, h] = [768, Math.round((768 * (peak - low)) / (half * 2))];
  const c = paper(w, h);
  relief(c, w, h, (g, W, H) => {
    g.lineJoin = g.lineCap = "round";
    // The fans.
    for (const s of [-1, 1]) {
      const x = W / 2 + s * W * 0.485;
      for (let k = 0; k < 6; k++) {
        const a = 0.04 + k * 0.125;
        carve(g, 15, p => {
          p.moveTo(x - s * Math.cos(a) * 34, H - 2 - Math.sin(a) * 30);
          p.lineTo(x - s * Math.cos(a) * 112, H - 2 - Math.sin(a) * 100);
        });
      }
    }
    const mid = W / 2;
    const [top, foot] = [H * 0.2, H * 0.97];
    // Four tall strokes, in two pairs, with feet that open out.
    const stem = (x: number): void => {
      carve(g, 27, p => {
        p.moveTo(x, top + 16);
        p.lineTo(x, foot - 20);
      });
      for (const [y, d] of [
        [top + 10, -1],
        [foot - 12, 1],
      ]) {
        carve(g, 13, p => {
          p.moveTo(x - 24, y + d * 12);
          p.quadraticCurveTo(x, y - d * 2, x + 24, y + d * 12);
        });
      }
    };
    // The S is behind the first of each pair and over the second.
    const S = (p: CanvasRenderingContext2D): void => {
      const y = (top + foot) / 2 + 6;
      p.moveTo(mid + 118, y - 62);
      p.quadraticCurveTo(mid + 86, y - 84, mid + 40, y - 78);
      p.lineTo(mid - 62, y - 78);
      p.bezierCurveTo(mid - 112, y - 76, mid - 112, y - 6, mid - 62, y - 6);
      p.lineTo(mid + 64, y - 6);
      p.bezierCurveTo(mid + 116, y - 4, mid + 116, y + 66, mid + 62, y + 66);
      p.lineTo(mid - 60, y + 66);
      p.quadraticCurveTo(mid - 100, y + 64, mid - 122, y + 40);
    };
    stem(mid - 44);
    stem(mid + 44);
    carve(g, 25, S);
    const over = (x: number, y0: number, y1: number): void =>
      carve(g, 27, p => {
        p.moveTo(x, y0);
        p.lineTo(x, y1);
      });
    const y = (top + foot) / 2 + 6;
    over(mid - 44, y - 34, y + 22);
    over(mid + 44, y - 104, y - 50);
    over(mid + 44, y + 40, y + 92);
  });
  const map = new THREE.CanvasTexture(c.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  sendPicture(map);
  const b = new MeshBuilder({cell: Infinity});
  b.tri(
    at(-half, low, 0.004),
    at(half, low, 0.004),
    at(0, peak, 0.004),
    way(0, 0, 1),
    WHITE,
    [0, 0],
    [1, 0],
    [0.5, 1],
  );
  const mesh = new THREE.Mesh(
    b.geometry(),
    dress(new THREE.MeshStandardMaterial({map, roughness: 0.6})),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** The family's name, standing out from the front of the block. */
function name(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `900 ${h * 0.86}px "Arial Black", Arial, sans-serif`;
  const letters = [...M.name];
  letters.forEach((letter, k) => {
    const x = w * (0.5 + (k - (letters.length - 1) / 2) * 0.2);
    c.lineWidth = 7;
    c.strokeStyle = "#1c1c1c";
    c.strokeText(letter, x, h * 0.54);
    c.fillStyle = "#f0f0f0";
    c.fillText(letter, x, h * 0.54);
  });
}

// ---- the words -------------------------------------------------------------------

/** One line of it: how far down and how wide as shares of the stone, and then
 *  its words, each with how big its letters are beside the others'. A small
 *  negative one is the TH after a number, up off the line. */
type Line = readonly [
  down: number,
  wide: number,
  ...words: ReadonlyArray<readonly [string, number]>,
];

/** Big first letters and small ones after, as it is cut. */
const caps = (words: string): Array<readonly [string, number]> =>
  words.split(" ").flatMap((word, k): Array<readonly [string, number]> => [
    [(k ? " " : "") + word[0], 1.3],
    [word.slice(1).toUpperCase(), 1],
  ]);
const date = (
  before: string,
  after: string,
): Array<readonly [string, number]> => [
  [before, 1],
  ["TH", -0.7],
  [after, 1],
];

const LINES: ReadonlyArray<Line> = [
  [0.062, 0.92, ...caps("In Loving Memory Of")],
  [0.132, 0.67, ["THOMAS HARE", 1]],
  [0.184, 0.67, ["MARKET ST. KINSALE", 1]],
  [0.231, 0.77, ...date("WHO DIED 15", " NOV. 1963")],
  [0.294, 0.82, ["HIS WIFE ", 0.68], ["CATHERINE", 1]],
  [0.342, 0.77, ...date("WHO DIED 25", " OCT. 1964")],
  [0.404, 0.84, ["ROBIN O’SULLIVAN", 1]],
  [0.453, 0.6, ...date("DIED 25", " MAY 1982")],
  [0.513, 0.62, ["CONNIE HARE", 1]],
  [0.562, 0.58, ...date("DIED 5", " JUNE 2015")],
  [0.612, 0.54, ["THEIR DAUGHTER", 1]],
  [0.665, 0.5, ["MAY JONES", 1]],
  [0.714, 0.59, ...date("DIED 12", " NOV. 2016")],
  [0.759, 0.46, ["AGED 87 YEARS", 1]],
  [0.801, 0.38, ["WHOSE ASHES", 1]],
  [0.841, 0.57, ["ARE INTERRED HERE", 1]],
  [0.888, 0.66, ...caps("Sacred Heart of Jesus")],
  [0.922, 0.36, ...caps("Have Mercy.")],
  [0.952, 0.2, ["R.  I.  P.", 1]],
  [0.982, 0.89, ["ERECTED BY THEIR LOVING CHILDREN", 1]],
];

const FACE = '"Times New Roman", Times, serif';

/** Puts a line in the middle, as wide as it is wanted. */
function letter(
  c: CanvasRenderingContext2D,
  words: ReadonlyArray<readonly [string, number]>,
  middle: number,
  y: number,
  wide: number,
): void {
  const size = (s: number, share: number): void => {
    c.font = `bold ${s * Math.abs(share)}px ${FACE}`;
  };
  const run = (s: number): number =>
    words.reduce((sum, [word, share]) => {
      size(s, share);
      return sum + c.measureText(word).width;
    }, 0);
  const s = (100 * wide) / run(100);
  let x = middle - wide / 2;
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  for (const [word, share] of words) {
    size(s, share);
    c.fillText(word, x, y - (share < 0 ? s * 0.19 : 0));
    x += c.measureText(word).width;
  }
}

/** The black stone and its gold letters. */
function inscription(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = "#0b0c0e";
  c.fillRect(0, 0, w, h);
  const random = rng(87);
  for (let k = 0; k < 900; k++) {
    c.fillStyle = `rgba(150,160,175,${random() * 0.09})`;
    c.fillRect(random() * w, random() * h, 1.6, 1.6);
  }
  // Gold leaf laid by hand: brighter in some places than in others.
  const leaf = paper(96, 96);
  leaf.fillStyle = "#dcae66";
  leaf.fillRect(0, 0, 96, 96);
  for (let k = 0; k < 900; k++) {
    leaf.fillStyle =
      random() < 0.5
        ? `rgba(120,80,32,${random() * 0.3})`
        : `rgba(255,232,180,${random() * 0.4})`;
    leaf.fillRect(random() * 96, random() * 96, 2.4, 1.6);
  }
  c.fillStyle = c.createPattern(leaf.canvas, "repeat") ?? "#dcae66";
  for (const [down, wide, ...words] of LINES) {
    letter(c, words, w / 2, h * (down + 0.012), w * wide);
  }
  // Where the edge of it has been ground down, and catches the light.
  c.strokeStyle = "rgba(210,215,225,0.35)";
  c.lineWidth = 3;
  c.strokeRect(1.5, 1.5, w - 3, h - 3);
}

/** The grey one on the left at the foot of it, for those who are elsewhere. */
function children(c: CanvasRenderingContext2D, w: number, h: number): void {
  const random = rng(44);
  c.fillStyle = "#54575b";
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 2600; k++) {
    const v = random() < 0.5 ? 40 : 190;
    c.fillStyle = `rgba(${v},${v},${v},${random() * 0.13})`;
    c.fillRect(random() * w, random() * h, 2, 2);
  }
  c.fillStyle = "#060708";
  c.textAlign = "center";
  for (const [words, y, size] of [
    ["Their Son", 0.15, 0.115],
    ["TOMMY", 0.29, 0.125],
    ["Interred In Burma", 0.43, 0.115],
    ["Their Daughters", 0.6, 0.115],
    ["KITTY AND DELIA", 0.745, 0.12],
    ["Interred In England", 0.89, 0.115],
  ] as ReadonlyArray<readonly [string, number, number]>) {
    c.font = `bold ${h * size}px ${FACE}`;
    c.fillText(words, w / 2, h * y, w * 0.92);
  }
}

/** The small one beside it: a crucifix, a brass strip and Our Lady. */
function crucifix(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = "#4b4e50";
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#6d7072";
  c.lineWidth = 8;
  c.strokeRect(4, 4, w - 8, h - 8);
  c.fillStyle = "#2f2c28";
  c.fillRect(w * 0.17, h * 0.12, w * 0.055, h * 0.76);
  c.fillRect(w * 0.06, h * 0.27, w * 0.275, h * 0.075);
  c.strokeStyle = "#8d8672";
  c.lineCap = "round";
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(w * 0.09, h * 0.29);
  c.lineTo(w * 0.197, h * 0.35);
  c.lineTo(w * 0.305, h * 0.29);
  c.moveTo(w * 0.197, h * 0.35);
  c.lineTo(w * 0.197, h * 0.7);
  c.stroke();
  c.fillStyle = "#8d8672";
  c.beginPath();
  c.arc(w * 0.197, h * 0.265, 7, 0, 7);
  c.fill();
  // The strip, set on a slant.
  c.save();
  c.translate(w * 0.58, h * 0.44);
  c.rotate(-0.42);
  c.fillStyle = "#b8934c";
  c.fillRect(-w * 0.27, -h * 0.065, w * 0.54, h * 0.13);
  c.fillStyle = "#5d4520";
  for (let k = 0; k < 2; k++) {
    c.fillRect(-w * 0.2, -h * 0.03 + k * h * 0.045, w * 0.4, 3);
  }
  c.restore();
  c.fillStyle = "#8d8672";
  c.beginPath();
  c.arc(w * 0.85, h * 0.52, 8, 0, 7);
  c.fill();
  c.beginPath();
  c.moveTo(w * 0.85, h * 0.52);
  c.lineTo(w * 0.79, h * 0.9);
  c.lineTo(w * 0.91, h * 0.9);
  c.fill();
}
