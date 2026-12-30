import * as THREE from "three";
import {STONY_STEPS as S, STAIR} from "../config";
import {MeshBuilder, Paint, UP, sendPicture} from "../render/builder";
import {dress, townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {bars} from "./bars";
import {decks} from "./decks";
import {MapData, heightAt} from "./mapData";
import {pipe, stair} from "./steps";
import type {Streets} from "./streets";

// The Stony Steps, up from Main Street between two houses, with a painting on
// the front of every step: a saying in bands of colour over the top half, and
// Anne Bonny, the pirate from Kinsale, over the bottom. It only comes together
// when it is looked at from the street. The words and the colours are the real
// ones; the picture of her is our own, and a good deal plainer than the
// artist's.

/** Pixels to one step of the painting, and across it. */
const ROW = 54;
const WIDE = 760;
const LOWER = S.lower.count;
const UPPER = S.bands.reduce((n, band) => n + band.steps, 0);
const COUNT = LOWER + UPPER;

/** Whether a flight on the map is this one, which is not built like others. */
export function isStonySteps(x: number, z: number): boolean {
  return [S.foot, S.head].some(p => Math.hypot(p[0] - x, p[1] - z) < 2);
}

/** Between the numbers of a table of [along, value]. */
function between(
  table: ReadonlyArray<readonly [number, number]>,
  s: number,
): number {
  for (let k = 1; k < table.length; k++) {
    const [s0, v0] = table[k - 1];
    const [s1, v1] = table[k];
    if (s <= s1) {
      return v0 + (v1 - v0) * Math.max(0, (s - s0) / (s1 - s0));
    }
  }
  return table[table.length - 1][1];
}

const css = (color: number): string =>
  `#${new THREE.Color(color).getHexString()}`;

/** The front of every step, one above the other, as if the flight were a wall. */
function painting(share: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(WIDE * share);
  canvas.height = Math.round(COUNT * ROW * share);
  const c = canvas.getContext("2d");
  if (!c) {
    throw new Error("no 2D canvas to paint the Stony Steps on");
  }
  c.scale(share, share);
  /** Words as wide and as tall as they are told to be. */
  const words = (
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    face: string,
  ): void => {
    c.save();
    c.font = `${face.replace("$", String(h))}`;
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    const m = c.measureText(text);
    const tall = m.actualBoundingBoxAscent;
    c.translate(x + w / 2, y + h);
    c.scale(w / m.width, h / tall);
    c.fillText(text, 0, 0);
    c.restore();
  };
  const BLOCK = '800 $px "Helvetica Neue", Arial, sans-serif';
  const SERIF = '700 $px Georgia, "Times New Roman", serif';

  let y = 0;
  for (const band of S.bands) {
    const high = band.steps * ROW;
    c.fillStyle = css(band.color);
    c.fillRect(0, y, WIDE, high);
    c.fillStyle = css(band.ink);
    const line = high / band.words.length;
    band.words.forEach((text, k) => {
      const w = WIDE * Math.min(0.8, 0.3 + text.length * 0.085);
      words(
        text,
        (WIDE - w) / 2,
        y + line * (k + 0.14),
        w,
        line * 0.72,
        band.serif ? SERIF : BLOCK,
      );
    });
    y += high;
  }

  // The lower flight: the sea at night, and her on the right of it.
  const top = y;
  const row = (n: number): number => top + n * ROW;
  c.fillStyle = css(S.lower.sea);
  c.fillRect(0, top, WIDE, LOWER * ROW);
  c.strokeStyle = css(S.lower.wave);
  c.lineWidth = 3;
  for (let n = 0; n < LOWER * 3; n++) {
    c.beginPath();
    for (let x = 0; x <= WIDE; x += 12) {
      const at = top + (n + 0.5) * (ROW / 3) + Math.sin(x * 0.07 + n * 1.9) * 4;
      if (x) {
        c.lineTo(x, at);
      } else {
        c.moveTo(x, at);
      }
    }
    c.stroke();
  }
  c.fillStyle = css(S.lower.dark);
  c.fillRect(WIDE * 0.55, row(LOWER - 3), WIDE * 0.45, ROW * 3);

  const shape = (
    color: string,
    points: ReadonlyArray<readonly [number, number]>,
  ): void => {
    // Rounded, through the middle of each side.
    c.fillStyle = color;
    c.beginPath();
    const n = points.length;
    const px = (k: number): number => points[k % n][0] * WIDE;
    const py = (k: number): number => row(points[k % n][1]);
    c.moveTo((px(0) + px(1)) / 2, (py(0) + py(1)) / 2);
    for (let k = 1; k <= n; k++) {
      c.quadraticCurveTo(
        px(k),
        py(k),
        (px(k) + px(k + 1)) / 2,
        (py(k) + py(k + 1)) / 2,
      );
    }
    c.fill();
  };
  const hair = "#15171b";
  shape(hair, [
    [0.6, 2.6],
    [0.78, 1.9],
    [0.93, 2.9],
    [0.99, 5.8],
    [0.95, 8.4],
    [0.6, 8.2],
    [0.55, 5.4],
  ]);
  // Her shirt, wide in the sleeves, and one hand on her hip.
  shape("#c9ced2", [
    [0.6, 7.3],
    [0.9, 7.2],
    [1.0, 8.8],
    [1.0, 13.8],
    [0.62, 14.2],
    [0.36, 13.4],
    [0.24, 11.4],
    [0.36, 8.7],
  ]);
  shape("#7d858c", [
    [0.42, 9.4],
    [0.5, 9.2],
    [0.5, 12.2],
    [0.42, 13.6],
    [0.38, 11.6],
  ]);
  shape("#8d959b", [
    [0.86, 8.9],
    [0.92, 9.1],
    [0.94, 12.9],
    [0.87, 13.7],
    [0.85, 11.0],
  ]);
  shape("#eceff0", [
    [0.56, 8.6],
    [0.64, 8.5],
    [0.66, 13.0],
    [0.57, 13.5],
    [0.54, 11.0],
  ]);
  shape("#dfe3e5", [
    [0.36, 13.1],
    [0.46, 13.0],
    [0.62, 14.7],
    [0.58, 15.5],
    [0.46, 15.0],
  ]);
  // Neck and face, and more hair over one side of it.
  shape("#a9aeb2", [
    [0.69, 5.7],
    [0.81, 5.7],
    [0.83, 7.9],
    [0.75, 8.7],
    [0.67, 7.9],
  ]);
  shape("#dde0e2", [
    [0.65, 2.7],
    [0.85, 2.7],
    [0.88, 4.6],
    [0.8, 6.5],
    [0.7, 6.5],
    [0.63, 4.6],
  ]);
  shape(hair, [
    [0.6, 2.4],
    [0.8, 2.1],
    [0.72, 3.4],
    [0.65, 5.2],
    [0.6, 6.4],
  ]);
  shape(hair, [
    [0.78, 2.1],
    [0.94, 2.6],
    [0.95, 6.8],
    [0.88, 5.6],
    [0.86, 3.6],
  ]);
  for (const x of [0.705, 0.81]) {
    shape(hair, [
      [x - 0.036, 4.12],
      [x, 3.92],
      [x + 0.036, 4.12],
      [x, 4.3],
    ]);
    c.fillStyle = hair;
    c.fillRect((x - 0.036) * WIDE, row(3.62), WIDE * 0.072, 6);
  }
  shape("#9a9fa4", [
    [0.747, 4.4],
    [0.768, 4.4],
    [0.778, 5.0],
    [0.737, 5.0],
  ]);
  shape("#4d5258", [
    [0.715, 5.52],
    [0.757, 5.4],
    [0.8, 5.52],
    [0.757, 5.78],
  ]);

  // What it says about her, on boards of green one step high.
  for (const [text, n, x, w] of S.lower.words) {
    c.fillStyle = css(S.lower.board);
    c.fillRect(x * WIDE, row(n) + 4, w * WIDE, ROW - 8);
    c.fillStyle = css(S.lower.dark);
    words(
      text,
      (x + 0.02) * WIDE,
      row(n) + 12,
      (w - 0.04) * WIDE,
      ROW - 24,
      BLOCK,
    );
  }

  // Feet have been wearing it away for some years.
  let seed = 7;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < 1500; k++) {
    c.fillStyle = `rgba(${random() < 0.5 ? "30,30,32" : "150,146,138"},${(random() * 0.3).toFixed(2)})`;
    const n = Math.floor(random() * COUNT);
    // Most of it at the top edge of each, where they are kicked.
    const down = random() * random() * ROW;
    c.fillRect(
      random() * WIDE,
      n * ROW + down,
      2 + random() * 14,
      1 + random() * 3,
    );
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  sendPicture(map);
  return map;
}

export function buildStonySteps(
  map: MapData,
  streets: Streets,
  share: number,
): THREE.Group {
  const {ground} = map;
  const [fx, fz] = S.foot;
  const long = Math.hypot(S.head[0] - fx, S.head[1] - fz);
  const ux = (S.head[0] - fx) / long;
  const uz = (S.head[1] - fz) / long;
  /** So far up the way from Main Street, and to the right of somebody going
   *  up it. */
  const at = (s: number, o: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(fx + ux * s - uz * o, y, fz + uz * s + ux * o);
  const left = (s: number): number => between(S.left, s);
  const right = (s: number): number => between(S.right, s);

  const b = new MeshBuilder();
  b.bare(0.6);
  const p = new MeshBuilder({cell: Infinity});
  const tread = new Paint(STAIR.tread, LAYER.concrete);
  const stone = new Paint(S.stone, LAYER.stone);
  const cope = new Paint(STAIR.tread, LAYER.concrete);
  const back = {x: -ux, y: 0, z: -uz};

  const street = at(S.from, 0.4, 0);
  const low = streets.top(street.x, street.z);
  const end = at(S.to, 0, 0);
  const rise = (heightAt(ground, end.x, end.z) + STAIR.clear - low) / COUNT;
  /** Where each step begins, and the height of it. */
  const steps: Array<{s: number; y: number}> = [];
  let s = S.from;
  const upper = (S.to - S.from - LOWER * S.lower.tread - S.landing) / UPPER;
  for (let k = 0; k < COUNT; k++) {
    steps.push({s, y: low + (k + 1) * rise});
    s += k < LOWER - 1 ? S.lower.tread : k === LOWER - 1 ? S.landing : upper;
  }
  const white = new THREE.Color(1, 1, 1);

  // Going up, each step looks narrower than the last, and from the street the
  // foot of it is behind the one before. So every band is laid out as it is
  // seen by somebody across the road: the letters are whole from there, and in
  // slices from anywhere else, as painted steps are.
  const [es, eo] = [S.seen.s, S.seen.o];
  const ey = low + S.seen.high;
  const high = (s1: number, y1: number): number => (y1 - ey) / (s1 - es);
  const wide = (s1: number, o1: number): number => (o1 - eo) / (s1 - es);
  /** Where on the painting the two ends, and the bottom and the top, of the
   *  front of a step come. */
  const laid = (n: number): [number, number, number, number] => {
    let first = LOWER;
    const band = [...S.bands].reverse().find(({steps: count}) => {
      first += count;
      return n < first;
    });
    if (n < LOWER || !band) {
      return [0, 1, n / COUNT, (n + 1) / COUNT];
    }
    first -= band.steps;
    const last = first + band.steps - 1;
    const middle = steps[(first + last) >> 1].s;
    const [w0, w1] = [wide(middle, left(middle)), wide(middle, right(middle))];
    const across = (o: number): number =>
      (wide(steps[n].s, o) - w0) / (w1 - w0);
    const under = high(steps[first - 1].s, steps[first - 1].y);
    const over = high(steps[last].s, steps[last].y);
    // Just inside, so that none of the next colour comes in at the edge.
    const up = (y: number): number =>
      (first +
        band.steps *
          THREE.MathUtils.clamp(
            (high(steps[n].s, y) - under) / (over - under),
            0.004,
            0.996,
          )) /
      COUNT;
    const {s: here, y} = steps[n];
    return [across(left(here)), across(right(here)), up(y - rise), up(y)];
  };
  steps.forEach((step, k) => {
    const s1 = steps[k + 1]?.s ?? S.to + 0.3;
    const [l0, r0] = [left(step.s), right(step.s)];
    const [l1, r1] = [left(s1), right(s1)];
    const {y} = step;
    const top = [
      at(step.s, l0, y),
      at(s1, l1, y),
      at(s1, r1, y),
      at(step.s, r0, y),
    ] as const;
    b.quad(...top, UP, tread);
    decks.quad(...top);
    // The first goes down behind the pavement, painted no lower than it.
    const [u0, u1, v0, v1] = laid(k);
    p.quad(
      at(step.s, l0, y - rise),
      at(step.s, r0, y - rise),
      at(step.s, r0, y),
      at(step.s, l0, y),
      back,
      white,
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    );
    // Down to the ground on both sides.
    for (const [o0, o1, way] of [
      [l0, l1, -1],
      [r0, r1, 1],
    ] as const) {
      const [a, e] = [at(step.s, o0, y), at(s1, o1, y)];
      b.quad(
        at(step.s, o0, heightAt(ground, a.x, a.z) - 0.4),
        at(s1, o1, heightAt(ground, e.x, e.z) - 0.4),
        e,
        a,
        {x: -uz * way, y: 0, z: ux * way},
        stone,
      );
    }
  });

  // The old stone wall on the left, past the end of the house, going up with
  // the steps.
  const height = (q: number): number => {
    const k = steps.findIndex(step => step.s > q);
    return (k < 0 ? steps[COUNT - 1] : steps[Math.max(0, k - 1)]).y;
  };
  const {from, to, tall, thick, piece} = S.wall;
  for (let q = from; q < to - 0.01; q += piece) {
    const e = Math.min(q + piece, to);
    const [y0, y1] = [height(q + 0.1) + tall, height(e + 0.1) + tall];
    const corner = (n: number, o: number, y: number): THREE.Vector3 =>
      at(n, left(n) - o, y);
    bars.add(
      corner(q, thick / 2, y0 - tall),
      corner(e, thick / 2, y1 - tall),
      tall,
      {
        half: thick / 2,
      },
    );
    const foot = (n: number, o: number): THREE.Vector3 => {
      const g = corner(n, o, 0);
      return corner(n, o, heightAt(ground, g.x, g.z) - 0.4);
    };
    for (const [o, way] of [
      [0, 1],
      [thick, -1],
    ] as const) {
      b.quad(
        foot(q, o),
        foot(e, o),
        corner(e, o, y1),
        corner(q, o, y0),
        {x: -uz * way, y: 0, z: ux * way},
        stone,
      );
    }
    b.quad(
      corner(q, -0.03, y0),
      corner(e, -0.03, y1),
      corner(e, thick + 0.03, y1),
      corner(q, thick + 0.03, y0),
      UP,
      cope,
    );
    if (q === from) {
      b.quad(
        foot(q, 0),
        foot(q, thick),
        corner(q, thick, y0),
        corner(q, 0, y0),
        back,
        stone,
      );
    }
  }

  // One rail up the middle, painted to go with whatever is beside it.
  const middle = (q: number): number => (left(q) + right(q)) / 2;
  const colours = [
    ...S.bands
      .slice()
      .reverse()
      .map(band => ({count: band.steps, color: band.rail})),
  ];
  const posts = [
    {k: S.rail.first, color: S.rail.blue},
    {k: LOWER - 1, color: S.rail.blue},
  ];
  let k = LOWER;
  for (const {count, color} of colours) {
    k += count;
    posts.push({k: Math.min(COUNT, k) - 1, color});
  }
  // Matt: the plain paint is glossy, and the flat top of a rail that runs
  // towards the sun was one long white streak across the words.
  const finish = b.finish;
  b.finish = LAYER.render;
  posts.forEach(({k: here, color}, n) => {
    const paint = new THREE.Color(color);
    const a = steps[here];
    const spot = (step: {s: number; y: number}, up: number): THREE.Vector3 =>
      at(step.s + 0.14, middle(step.s + 0.14), step.y + up);
    pipe(b, spot(a, 0), spot(a, S.rail.high), 0.028, paint);
    if (n > 0) {
      const before = steps[posts[n - 1].k];
      pipe(b, spot(before, S.rail.high), spot(a, S.rail.high), 0.028, paint);
      bars.add(spot(before, 0), spot(a, 0), S.rail.high);
    }
  });
  b.finish = finish;
  // And two hoops at the bottom, one past the other, so that nobody runs out
  // into the road.
  const blue = new THREE.Color(S.rail.blue);
  for (const [k0, o0, o1] of S.hoops) {
    const {s: q, y} = steps[k0];
    const spot = (o: number, up: number): THREE.Vector3 =>
      at(q + 0.15, left(q) + (right(q) - left(q)) * o, y + up);
    bars.add(spot(o0, 0), spot(o1, 0), 1, {round: true});
    const bend = 0.12;
    const wide = (o1 - o0) * (right(q) - left(q));
    const inset = (bend / wide) * (o1 - o0);
    pipe(b, spot(o0, 0), spot(o0, 1 - bend), 0.026, blue);
    pipe(b, spot(o1, 0), spot(o1, 1 - bend), 0.026, blue);
    pipe(b, spot(o0, 1 - bend), spot(o0 + inset, 1), 0.026, blue);
    pipe(b, spot(o1, 1 - bend), spot(o1 - inset, 1), 0.026, blue);
    pipe(b, spot(o0 + inset, 1), spot(o1 - inset, 1), 0.026, blue);
    pipe(b, spot(o0, 0.5), spot(o1, 0.5), 0.022, blue);
  }

  // From the top of them it is nearly level out to the next street.
  const half = (right(S.to) - left(S.to)) / 2;
  const line = [S.to + 0.2, long].map(q => at(q, middle(S.to), 0));
  stair(b, ground, line, half, false, (x, z) => {
    const spot = streets.at(x, z);
    return spot !== null && spot.d < spot.pave;
  });

  const group = b.tiles(townMaterial());
  const painted = new THREE.Mesh(
    p.geometry(),
    dress(
      new THREE.MeshStandardMaterial({map: painting(share), roughness: 0.75}),
    ),
  );
  painted.receiveShadow = true;
  group.add(painted);
  return group;
}
