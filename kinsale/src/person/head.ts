import * as THREE from "three";
import {ball, join, paint, shell, tube} from "./shapes";
import {
  BODIES,
  EXTRAS,
  EYE_COLOURS,
  HAIR,
  HAIR_COLOURS,
  Look,
  SKINS,
} from "./look";

// The head: big for the body, as in a cartoon, with the face drawn on it as a
// picture, and hair that is another skin over the same head, thick where
// there is hair and sunk inside where there is none.

/** Half the width, height and depth of a head, metres. */
const HALF = {x: 0.158, y: 0.186, z: 0.165};
/** How wide a piece of the front of the head the picture of the face covers. */
const FACE = 0.36;
const PIXELS = 512;

const {smoothstep, lerp} = THREE.MathUtils;

/** How far out the head is, a way from the middle of it. */
export function headAt(way: THREE.Vector3): number {
  // Narrower toward the chin, and flatter in front than behind.
  const low = smoothstep(-way.y, 0.1, 1);
  const wide = HALF.x * (1 - 0.2 * low);
  const deep = HALF.z * (way.z > 0 ? 0.96 - 0.08 * low : 1.06);
  const tall = HALF.y * (way.y < 0 ? 0.95 : 1);
  return (
    1 /
    Math.sqrt((way.x / wide) ** 2 + (way.y / tall) ** 2 + (way.z / deep) ** 2)
  );
}

/** The head with the face's picture laid flat on the front of it; everywhere
 *  else is the colour of the picture's corner, which is skin. */
export function headShape(): THREE.BufferGeometry {
  // Never any coarser: the face stops at the sides of it, and would be smeared
  // over the whole of whatever is between one part of the way round and the next.
  const g = shell((_, __, way) => headAt(way), paint(0xffffff), 48, 36, true);
  const at = g.attributes.position;
  const uv = new Float32Array(at.count * 2);
  for (let k = 0; k < at.count; k++) {
    const front = at.getZ(k) > 0;
    uv[k * 2] = front ? at.getX(k) / FACE / 2 + 0.25 : 0.01;
    uv[k * 2 + 1] = front ? at.getY(k) / FACE + 0.5 : 0.01;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Ears and nose, which are too small for the picture and too round. */
export function headBits(skin: THREE.Color): THREE.BufferGeometry {
  const inner = skin.clone().multiplyScalar(0.72);
  const parts = [ball(0, -0.042, 0.153, [0.015, 0.012, 0.016], skin, 10)];
  for (const s of [-1, 1]) {
    parts.push(
      ball(s * 0.157, -0.022, -0.008, [0.014, 0.036, 0.024], skin, 12),
      ball(s * 0.166, -0.022, 0, [0.007, 0.022, 0.013], inner, 8),
    );
  }
  return join(parts);
}

const css = (hex: number): string => `#${hex.toString(16).padStart(6, "0")}`;

/** Two faces side by side: eyes open, and shut for a blink. */
export function drawFace(canvas: HTMLCanvasElement, look: Look): void {
  canvas.width = PIXELS * 2;
  canvas.height = PIXELS;
  const c = canvas.getContext("2d");
  if (!c) {
    return;
  }
  const skin = new THREE.Color(SKINS[look.skin]);
  const shade = (by: number, red = 0): string => {
    const s = skin.clone().multiplyScalar(by);
    s.r = Math.min(1, s.r + red);
    return `#${s.getHexString()}`;
  };
  const hairless = HAIR[look.hair] === "None";
  const hair = new THREE.Color(HAIR_COLOURS[look.hairColour]);
  const brow = `#${hair.multiplyScalar(hairless ? 0.8 : 0.6).getHexString()}`;
  const extra = EXTRAS[look.extra];
  const male = BODIES[look.body] === "Male";
  c.fillStyle = css(SKINS[look.skin]);
  c.fillRect(0, 0, PIXELS * 2, PIXELS);
  for (const shut of [0, 1]) {
    c.save();
    // In millimetres from the middle of the head, up being up.
    c.translate(PIXELS * (shut + 0.5), PIXELS / 2);
    c.scale(PIXELS / (FACE * 1000), -PIXELS / (FACE * 1000));
    c.lineCap = c.lineJoin = "round";
    // Cheeks.
    for (const s of [-1, 1]) {
      const g = c.createRadialGradient(s * 84, -52, 2, s * 84, -52, 30);
      g.addColorStop(0, shade(0.93, 0.16));
      g.addColorStop(1, css(SKINS[look.skin]));
      c.globalAlpha = 0.6;
      c.fillStyle = g;
      c.beginPath();
      c.arc(s * 84, -52, 30, 0, 7);
      c.fill();
      c.globalAlpha = 1;
    }
    if (extra === "Freckles") {
      // The face is small on the screen, so darker
      // and bigger than anybody's are. No two the same size, and not quite the
      // same on both cheeks, or they look like a pattern.
      c.fillStyle = shade(0.42, 0.07);
      for (const s of [-1, 1]) {
        for (const [x, y, r] of [
          [34, -45, 3.6],
          [48, -39, 4.2],
          [61, -49, 3.8],
          [46, -56, 3.2],
          [75, -43, 4],
          [60, -63, 3.4],
          [22, -37, 3.2],
          [88, -52, 3.3],
          [74, -58, 3.7],
          [35, -60, 2.8],
        ]) {
          c.beginPath();
          c.arc(s * x + (s > 0 ? 2 : 0), y - (s > 0 ? r - 3.4 : 0), r, 0, 7);
          c.fill();
        }
      }
    }
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * 60, -10);
      c.scale(s * (male ? 1.08 : 1.16), male ? 1.04 : 1.2);
      if (shut) {
        c.strokeStyle = "#2a1a14";
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(-24, -6);
        c.quadraticCurveTo(0, -19, 27, -4);
        c.stroke();
      } else {
        const eye = (): void => {
          c.beginPath();
          c.moveTo(-23, -8);
          c.bezierCurveTo(-22, 22, 14, 34, 27, 8);
          c.bezierCurveTo(28, -14, 16, -29, 0, -29);
          c.bezierCurveTo(-15, -29, -22, -20, -23, -8);
          c.closePath();
        };
        c.save();
        eye();
        c.clip();
        c.fillStyle = "#fbfcff";
        c.fillRect(-40, -40, 80, 80);
        // The lid's shadow on the white.
        c.fillStyle = "rgba(60,60,95,0.24)";
        c.fillRect(-40, 12, 80, 30);
        const ring = c.createLinearGradient(0, 20, 0, -28);
        const tint = new THREE.Color(EYE_COLOURS[look.eyes]);
        ring.addColorStop(
          0,
          `#${tint.clone().multiplyScalar(0.3).getHexString()}`,
        );
        ring.addColorStop(
          1,
          `#${tint.clone().multiplyScalar(1.7).getHexString()}`,
        );
        c.fillStyle = ring;
        c.beginPath();
        c.ellipse(-1, -3, 18.5, 23.5, 0, 0, 7);
        c.fill();
        c.fillStyle = "#0c0a10";
        c.beginPath();
        c.ellipse(-1, -2, 9, 12.5, 0, 0, 7);
        c.fill();
        // The light in each eye is on the same side, whichever eye.
        c.scale(s, 1);
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.ellipse(8 - s, 8, 6.5, 7.5, 0, 0, 7);
        c.fill();
        c.globalAlpha = 0.75;
        c.beginPath();
        c.arc(-8 - s, -14, 3.6, 0, 7);
        c.fill();
        c.restore();
        c.strokeStyle = "#1d1211";
        c.lineWidth = male ? 4.5 : 6.5;
        c.beginPath();
        c.moveTo(-23, -4);
        c.bezierCurveTo(-20, 23, 14, 34, 29, 7);
        if (!male) {
          // Lashes.
          c.lineTo(35, 13);
        }
        c.stroke();
      }
      c.strokeStyle = brow;
      c.lineWidth = male ? 11 : 7.5;
      c.beginPath();
      c.moveTo(-20, male ? 38 : 39);
      c.quadraticCurveTo(6, male ? 47 : 52, 30, male ? 37 : 38);
      c.stroke();
      c.restore();
    }
    // Under the nose, and the mouth: a smile, a little open.
    c.strokeStyle = shade(0.6, 0.04);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-8, -58);
    c.quadraticCurveTo(0, -63, 8, -58);
    c.stroke();
    c.beginPath();
    c.moveTo(-31, -84);
    c.quadraticCurveTo(0, -94, 31, -84);
    c.quadraticCurveTo(20, -114, 0, -114);
    c.quadraticCurveTo(-20, -114, -31, -84);
    c.closePath();
    c.fillStyle = "#6d1f22";
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.moveTo(-31, -80);
    c.quadraticCurveTo(0, -92, 31, -80);
    c.lineTo(28, -90);
    c.quadraticCurveTo(0, -101, -28, -90);
    c.fill();
    c.fillStyle = "#e8787a";
    c.beginPath();
    c.ellipse(0, -115, 17, 9, 0, 0, 7);
    c.fill();
    c.restore();
    c.lineWidth = 3.5;
    c.strokeStyle = shade(0.42, 0.06);
    c.beginPath();
    c.moveTo(-34, -82);
    c.quadraticCurveTo(0, -95, 34, -82);
    c.stroke();
    if (extra === "Beard") {
      c.strokeStyle = brow;
      c.lineWidth = 11;
      c.beginPath();
      c.moveTo(-37, -86);
      c.quadraticCurveTo(-20, -68, 0, -72);
      c.quadraticCurveTo(20, -68, 37, -86);
      c.stroke();
    }
    c.restore();
  }
}

/** The lowest the hair comes, at each part of the way round from the front to
 *  the back: pairs of radians round and radians up. */
type Line = ReadonlyArray<readonly [number, number]>;

function lineAt(line: Line, round: number): number {
  let k = 1;
  while (k < line.length - 1 && line[k][0] < round) {
    k++;
  }
  const [a, low] = line[k - 1];
  const [b, high] = line[k];
  return lerp(low, high, smoothstep(round, a, b));
}

interface Style {
  line: Line;
  thick: number;
  /** For hair that hangs: how far below the middle of the head it ends. */
  hangs?: number;
  /** A parting to one side, with the fringe swept over from it. */
  swept?: number;
  /** How thick it is where it is cropped close, at the temples and all round
   *  the ears. */
  cropped?: number;
}

const NEAT: Line = [
  [0, 0.62],
  [0.7, 0.52],
  [1.05, 0.2],
  [1.35, -0.12],
  [1.6, 0.02],
  [1.95, -0.35],
  [Math.PI, -0.62],
];
const FRINGE: Line = [
  [0, 0.27],
  [0.75, 0.22],
  [1.0, -0.4],
  [1.15, -1.3],
  [Math.PI, -1.5],
];
const OPEN: Line = [
  [0, 0.6],
  [0.6, 0.45],
  [1.0, -0.2],
  [1.2, -1.3],
  [Math.PI, -1.5],
];

/** Short round the ears, and all the way down at the back. */
const MULLET: Line = [
  [0, 0.52],
  [0.7, 0.5],
  [1.05, 0.38],
  [1.35, 0.22],
  [1.6, 0.26],
  [1.95, 0.1],
  [2.4, -0.7],
  [Math.PI, -1.1],
];

const STYLES: Readonly<Record<(typeof HAIR)[number], Style | null>> = {
  Short: {line: NEAT, thick: 0.02},
  Swept: {line: NEAT, thick: 0.036, swept: 0.05},
  Curly: {line: NEAT, thick: 0.012},
  Bob: {line: FRINGE, thick: 0.036, hangs: 0.19},
  Long: {line: OPEN, thick: 0.034, hangs: 0.36, swept: 0.012},
  Ponytail: {line: NEAT, thick: 0.024, swept: 0.014},
  Bun: {line: NEAT, thick: 0.024, swept: 0.01},
  Bunches: {
    line: [[0, 0.3], [0.8, 0.24], ...NEAT.slice(2)],
    thick: 0.026,
  },
  None: null,
  Mullet: {line: MULLET, thick: 0.03, swept: 0.03, cropped: 0.005},
};

function cap(style: Style, colour: THREE.Color): THREE.BufferGeometry {
  return shell(
    (side, up, way) => {
      const round = Math.abs(side);
      const head = headAt(way);
      const inside = head - 0.012;
      let line = lineAt(style.line, round);
      // Nothing that is different on one side from the other may reach the
      // crown, where all the sides meet, or it comes to a spike.
      const crown = smoothstep(Math.PI / 2 - up, 0.05, 0.6);
      const front = smoothstep(Math.cos(side), 0.1, 0.9) * crown;
      if (style.swept) {
        // Lower on one side than the other, across the forehead.
        line -= Math.sin(side) * 0.2 * front;
      }
      const over = up - line;
      if (over <= -0.1) {
        return inside;
      }
      let thick = style.thick;
      if (style.swept) {
        const top = smoothstep(up, 0.35, 1.0);
        thick += style.swept * front * top * (0.75 + 0.5 * Math.sin(side));
      }
      if (style.cropped) {
        const beside =
          smoothstep(round, 0.6, 0.95) * (1 - smoothstep(round, 2.05, 2.4));
        const low = 1 - smoothstep(up, 0.55, 0.85);
        thick = lerp(thick, style.cropped, beside * low);
      }
      // Combed: long shallow grooves, from the crown down.
      const comb = Math.abs(Math.sin(side * 7 + up * 1.6 + 0.6));
      thick *= 0.86 + 0.2 * comb * smoothstep(1.45 - up, 0, 0.5);
      let out = head + thick;
      if (style.hangs) {
        // Straight down from the widest part, to where it is cut.
        const flat = Math.max(0.05, Math.cos(up));
        const wall = (0.176 + style.thick * 0.45 + 0.006 * comb) / flat;
        const cut = style.hangs / Math.max(0.05, -way.y);
        const fall = smoothstep(-up, 0, 0.35);
        out = lerp(out, Math.max(out, Math.min(wall, cut)), fall);
      }
      return lerp(inside, out, Math.sqrt(smoothstep(over, -0.1, 0.16)));
    },
    colour,
    112,
    72,
  );
}

/** Hair that swings by itself: where it is tied on, and its shape from there. */
export interface Tail {
  at: THREE.Vector3;
  /** Which way out it hangs, sideways. */
  lean: number;
  shape: THREE.BufferGeometry;
}

/** Pressed down by a hat, wherever that comes down over it. */
function press(shape: THREE.BufferGeometry, edge: Edge): void {
  const at = shape.attributes.position;
  const way = new THREE.Vector3();
  for (let k = 0; k < at.count; k++) {
    way.fromBufferAttribute(at, k);
    const far = way.length();
    way.divideScalar(far || 1);
    const over = Math.asin(way.y) - edge(Math.atan2(way.x, way.z));
    // Not all at once at the edge, or it would stick out below like a shelf.
    const most = lerp(0.045, 0.008, smoothstep(over, -0.25, 0.02));
    const flat = Math.min(far, headAt(way) + most);
    if (over > -0.25 && flat < far) {
      way.multiplyScalar(flat);
      at.setXYZ(k, way.x, way.y, way.z);
    }
  }
  shape.computeVertexNormals();
}

/** How far up from the middle of the head the edge of a hat is, in radians, at
 *  each part of the way round. */
export type Edge = (round: number) => number;

export function hairOf(
  look: Look,
  under: Edge | null = null,
): {
  cap: THREE.BufferGeometry | null;
  /** The same, where it hangs past the chin and has to give. */
  curtain: THREE.BufferGeometry | null;
  tails: Array<Tail>;
} {
  const name = HAIR[look.hair];
  const style = STYLES[name];
  const colour = paint(HAIR_COLOURS[look.hairColour]);
  const tie = paint(0xf4f4f2);
  const parts: Array<THREE.BufferGeometry> = [];
  const hair: Array<THREE.BufferGeometry> = [];
  const tails: Array<Tail> = [];
  const curtain = style?.hangs ? cap(style, colour) : null;
  if (style && !curtain) {
    hair.push(cap(style, colour));
  }
  if (style && name === "Curly") {
    // A heap of balls, spread evenly over wherever there is hair.
    const way = new THREE.Vector3();
    const many = 150;
    for (let k = 0; k < many; k++) {
      const y = 1 - (k + 0.5) * (2 / many);
      const a = k * 2.39996;
      const flat = Math.sqrt(1 - y * y);
      way.set(Math.sin(a) * flat, y, Math.cos(a) * flat);
      const round = Math.abs(Math.atan2(way.x, way.z));
      if (Math.asin(y) < lineAt(style.line, round) + 0.1) {
        continue;
      }
      const r = 0.036 + 0.009 * Math.sin(k * 5.1);
      way.multiplyScalar(headAt(way) + 0.014);
      hair.push(ball(way.x, way.y, way.z, [r, r, r], colour, 11));
    }
  }
  if (name === "Bun") {
    hair.push(
      ball(0, 0.19, -0.12, [0.045, 0.03, 0.045], tie, 14),
      ball(0, 0.235, -0.135, [0.075, 0.065, 0.075], colour, 20),
    );
  }
  if (name === "Ponytail") {
    tails.push({
      at: new THREE.Vector3(0, 0.1, -0.185),
      lean: 0,
      shape: join([
        ball(0, 0, 0, [0.034, 0.034, 0.03], tie, 12),
        tube(
          [
            {y: 0.01, z: -0.01, rx: 0.02, rz: 0.02},
            {y: 0, z: -0.05, rx: 0.045, rz: 0.04},
            {y: -0.1, z: -0.085, rx: 0.056, rz: 0.045},
            {y: -0.22, z: -0.075, rx: 0.042, rz: 0.034},
            {y: -0.32, z: -0.05, rx: 0.004, rz: 0.004},
          ],
          colour,
        ),
      ]),
    });
  }
  if (name === "Mullet") {
    // One broad fall down the back of the neck, and the ends of it cut into
    // locks: the middle ones longest, and each flicked out.
    const locks = [
      tube(
        [
          {y: 0.13, z: 0.03, rx: 0.06, rz: 0.012},
          {y: 0.06, z: 0.002, rx: 0.092, rz: 0.034},
          {y: -0.05, z: 0.004, rx: 0.1, rz: 0.044},
          {y: -0.13, z: 0.002, rx: 0.1, rz: 0.038},
          {y: -0.175, z: -0.008, rx: 0.088, rz: 0.018},
        ],
        colour,
      ),
      ...[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((s, k) => {
        const x = s * 0.078;
        const long = 0.25 - 0.045 * s * s + (k % 2) * 0.02;
        return tube(
          [
            {x: x * 0.9, y: -0.03, z: -0.01, rx: 0.014, rz: 0.012},
            {x, y: -0.09, z: -0.016, rx: 0.029, rz: 0.03},
            {x: x * 1.05, y: -long * 0.75, z: -0.014, rx: 0.026, rz: 0.024},
            {x: x * 1.2, y: -long, z: -0.045, rx: 0.004, rz: 0.004},
          ],
          colour,
        );
      }),
    ];
    tails.push({
      at: new THREE.Vector3(0, -0.09, -0.135),
      lean: 0,
      shape: join(locks),
    });
  }
  if (name === "Bunches") {
    for (const s of [-1, 1]) {
      tails.push({
        at: new THREE.Vector3(s * 0.165, 0.045, -0.07),
        lean: s,
        shape: join([
          ball(0, 0, 0, [0.028, 0.028, 0.028], tie, 12),
          tube(
            [
              {x: s * 0.008, y: 0.012, rx: 0.018, rz: 0.018},
              {x: s * 0.045, y: -0.01, rx: 0.036, rz: 0.038},
              {x: s * 0.062, y: -0.09, rx: 0.045, rz: 0.048},
              {x: s * 0.05, y: -0.17, rx: 0.032, rz: 0.034},
              {x: s * 0.035, y: -0.23, rx: 0.004, rz: 0.004},
            ],
            colour,
          ),
        ]),
      });
    }
  }
  if (EXTRAS[look.extra] === "Beard") {
    parts.push(beard(colour));
  }
  if (EXTRAS[look.extra] === "Glasses") {
    parts.push(glasses());
  }
  if (under) {
    // The hat is over the hair and not the other way round, so whatever is
    // tied up where it goes is tied lower down.
    [...hair, ...(curtain ? [curtain] : [])].forEach(p => press(p, under));
    for (const {at} of tails) {
      const round = Math.atan2(at.x, at.z);
      const most = headAt(at.clone().normalize()) * Math.sin(under(round));
      at.y = Math.min(at.y, most - 0.045);
    }
  }
  parts.unshift(...hair);
  return {cap: parts.length ? join(parts) : null, curtain, tails};
}

function beard(colour: THREE.Color): THREE.BufferGeometry {
  return shell(
    (side, up, way) => {
      const head = headAt(way);
      const round = Math.abs(side);
      // Up the jaw to the ears, and round under the mouth.
      const top = lerp(-0.72, 0.05, smoothstep(round, 0.3, 1.35));
      const on =
        smoothstep(top - up, -0.06, 0.1) * (1 - smoothstep(round, 1.35, 1.5));
      return lerp(head - 0.012, head + 0.014, on);
    },
    colour,
    96,
    64,
  );
}

function glasses(): THREE.BufferGeometry {
  const frame = paint(0x22242c);
  const coloured = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    g.deleteAttribute("uv");
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      frame.toArray(col, k * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  };
  const parts = [
    coloured(
      new THREE.CapsuleGeometry(0.0045, 0.03, 3, 6)
        .rotateZ(Math.PI / 2)
        .translate(0, -0.004, 0.17),
    ),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      coloured(
        new THREE.TorusGeometry(0.041, 0.0052, 8, 28)
          .rotateY(s * 0.3)
          .translate(s * 0.059, -0.01, 0.161),
      ),
      coloured(
        new THREE.CapsuleGeometry(0.0045, 0.135, 3, 6)
          .rotateX(Math.PI / 2)
          .rotateY(-s * 0.32)
          .translate(s * 0.132, -0.004, 0.078),
      ),
    );
  }
  return join(parts);
}
