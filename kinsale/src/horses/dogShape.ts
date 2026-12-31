import * as THREE from "three";
import {rng} from "../render/builder";

// The shapes of the two dogs at Robin Rise, off their owners' photographs, and
// the fur on them. Each piece of a dog that moves is a few round lumps run
// together into one smooth skin, with strips laid all over it that have hairs
// drawn on. All in metres, stood at rest, with their noses towards +z.

type Spot = readonly [number, number, number];

/** A lump from `a` to `b`, so thick at each; squashed by `flat` across. */
export interface Lump {
  a: Spot;
  b?: Spot;
  r: readonly [number, number];
  flat?: number;
  colour: number;
  /** How long the hair on it is, and whether it is in curls. */
  hair: number;
  curls?: boolean;
}

export interface Piece {
  name: string;
  on: string | null;
  /** What it turns about. */
  at: Spot;
  lumps: ReadonlyArray<Lump>;
}

export interface Breed {
  pieces: ReadonlyArray<Piece>;
  /** Nose and eyes: where, how big, and for an eye how far apart they are. */
  nose: {at: Spot; r: number};
  eyes: {at: Spot; r: number};
  /** Tufts to a square metre, and the darkest they are at the root. */
  tufts: number;
  root: number;
}

const both = (
  name: string,
  on: string,
  at: Spot,
  lumps: ReadonlyArray<Lump>,
): Array<Piece> =>
  [1, -1].map(s => {
    const over = ([x, y, z]: Spot): Spot => [x * s, y, z];
    return {
      name: name + (s > 0 ? "L" : "R"),
      on: on.endsWith("*") ? on.slice(0, -1) + (s > 0 ? "L" : "R") : on,
      at: over(at),
      lumps: lumps.map(l => ({...l, a: over(l.a), b: l.b && over(l.b)})),
    };
  });

const GOLD = 0xc49a66;
const CREAM = 0xdcc6a0;
const APRICOT = 0xcf9f6a;

/** Half cockapoo and half poodle: clipped short along the back, with a pale
 *  curly mop, long curly ears, woolly legs and a plume of a tail. */
export const CURLY: Breed = {
  tufts: 15000,
  root: 0.62,
  nose: {at: [0, 0.556, 0.432], r: 0.0185},
  eyes: {at: [0.036, 0.598, 0.346], r: 0.0135},
  pieces: [
    {
      name: "body",
      on: null,
      at: [0, 0.36, 0],
      lumps: [
        {
          a: [0, 0.365, 0.12],
          b: [0, 0.38, -0.12],
          r: [0.112, 0.094],
          colour: GOLD,
          hair: 0.022,
        },
        {a: [0, 0.385, -0.17], r: [0.096, 0.096], colour: GOLD, hair: 0.024},
        {
          a: [0, 0.34, 0.17],
          r: [0.094, 0.094],
          colour: 0xd6b88c,
          hair: 0.04,
          curls: true,
        },
        {
          a: [0, 0.42, 0.16],
          b: [0, 0.54, 0.245],
          r: [0.08, 0.062],
          colour: 0xcda671,
          hair: 0.034,
          curls: true,
        },
      ],
    },
    {
      name: "head",
      on: "body",
      at: [0, 0.54, 0.24],
      lumps: [
        {
          a: [0, 0.588, 0.268],
          r: [0.076, 0.076],
          colour: 0xd3b180,
          hair: 0.03,
          curls: true,
        },
        {
          a: [0, 0.566, 0.32],
          b: [0, 0.548, 0.4],
          r: [0.048, 0.037],
          colour: APRICOT,
          hair: 0.024,
        },
        {
          a: [0, 0.53, 0.35],
          r: [0.034, 0.034],
          colour: CREAM,
          hair: 0.034,
          curls: true,
        },
        {
          a: [0, 0.655, 0.27],
          r: [0.052, 0.052],
          colour: 0xe6d3b0,
          hair: 0.05,
          curls: true,
        },
        {
          a: [0, 0.632, 0.325],
          r: [0.028, 0.028],
          colour: 0xe6d3b0,
          hair: 0.036,
          curls: true,
        },
      ],
    },
    ...both(
      "ear",
      "head",
      [0.066, 0.625, 0.262],
      [
        {
          a: [0.082, 0.605, 0.262],
          b: [0.094, 0.515, 0.27],
          r: [0.03, 0.037],
          colour: 0xcfa874,
          hair: 0.05,
          curls: true,
        },
      ],
    ),
    {
      name: "tail",
      on: "body",
      at: [0, 0.43, -0.235],
      lumps: [
        {
          a: [0, 0.43, -0.235],
          b: [0, 0.53, -0.29],
          r: [0.026, 0.022],
          colour: GOLD,
          hair: 0.05,
        },
      ],
    },
    {
      name: "tip",
      on: "tail",
      at: [0, 0.53, -0.29],
      lumps: [
        {
          a: [0, 0.53, -0.29],
          b: [0, 0.63, -0.265],
          r: [0.026, 0.016],
          colour: CREAM,
          hair: 0.085,
        },
      ],
    },
    ...both(
      "arm",
      "body",
      [0.064, 0.33, 0.13],
      [
        {
          a: [0.062, 0.32, 0.13],
          b: [0.066, 0.18, 0.125],
          r: [0.052, 0.038],
          colour: 0xcfab78,
          hair: 0.034,
          curls: true,
        },
      ],
    ),
    ...both(
      "fore",
      "arm*",
      [0.066, 0.185, 0.125],
      [
        {
          a: [0.066, 0.18, 0.125],
          b: [0.066, 0.045, 0.128],
          r: [0.036, 0.034],
          colour: CREAM,
          hair: 0.036,
          curls: true,
        },
        {
          a: [0.066, 0.03, 0.15],
          r: [0.031, 0.031],
          colour: CREAM,
          hair: 0.024,
          curls: true,
        },
      ],
    ),
    ...both(
      "thigh",
      "body",
      [0.066, 0.36, -0.165],
      [
        {
          a: [0.064, 0.34, -0.16],
          b: [0.07, 0.2, -0.13],
          r: [0.068, 0.043],
          colour: 0xc9a06a,
          hair: 0.03,
        },
      ],
    ),
    ...both(
      "shank",
      "thigh*",
      [0.07, 0.2, -0.13],
      [
        {
          a: [0.07, 0.2, -0.13],
          b: [0.069, 0.105, -0.195],
          r: [0.04, 0.032],
          colour: 0xcfab78,
          hair: 0.034,
          curls: true,
        },
        {
          a: [0.069, 0.105, -0.195],
          b: [0.069, 0.04, -0.19],
          r: [0.032, 0.031],
          colour: CREAM,
          hair: 0.034,
          curls: true,
        },
        {
          a: [0.069, 0.029, -0.168],
          r: [0.03, 0.03],
          colour: CREAM,
          hair: 0.022,
          curls: true,
        },
      ],
    ),
  ],
};

/** Where a dog like that holds things, from what its head turns about. */
export function mouthOf({pieces, nose}: Breed): Spot {
  const [, y, z] = pieces.find(p => p.name === "head")!.at;
  return [0, nose.at[1] - 0.04 - y, nose.at[2] - 0.012 - z];
}

/** Roger is the same dog in chocolate, but longer, lower to the ground, and with
 *  some hair stood straight up on the top of his head. */
export const CHOCOLATE: Breed = (() => {
  const [low, long] = [0.86, 1.27];
  const to = ([x, y, z]: Spot): Spot => [x, y * low, z * long];
  const usual = new THREE.Color(GOLD).g;
  const brown = (hex: number): number => {
    // What is pale on the other is only a little paler on him.
    const pale = new THREE.Color(hex).g / usual;
    const much = 0.9 + 0.16 * (pale - 1);
    return new THREE.Color(0x4b2a17).multiplyScalar(much).getHex();
  };
  const tuft: ReadonlyArray<Lump> = [-1, 0, 1].map(s => ({
    a: [s * 0.012, 0.7, 0.288],
    b: [s * 0.034, 0.775 - 0.012 * Math.abs(s), 0.284 - 0.012 * s],
    r: [0.018, 0.0125],
    colour: 0xe6d3b0,
    hair: 0.05,
    curls: true,
  }));
  const pieces = CURLY.pieces.map(piece => ({
    ...piece,
    at: to(piece.at),
    lumps: [...piece.lumps, ...(piece.name === "head" ? tuft : [])].map(l => ({
      ...l,
      a: to(l.a),
      b: l.b && to(l.b),
      colour: brown(l.colour),
    })),
  }));
  const {nose, eyes} = CURLY;
  return {
    ...CURLY,
    pieces,
    nose: {...nose, at: to(nose.at)},
    eyes: {...eyes, at: to(eyes.at)},
  };
})();

const STEEL = 0x54565b;
const TAN = 0xcfa878;
const PALE = 0xd9c09a;

/** A Yorkshire terrier, on the big side: a steel-grey coat, clipped, with a tan
 *  head and legs, ears that stand up and flop over at the top, and a stump of
 *  a tail. */
export const YORKIE: Breed = {
  tufts: 17000,
  root: 0.6,
  nose: {at: [0, 0.402, 0.352], r: 0.0165},
  eyes: {at: [0.032, 0.438, 0.285], r: 0.0122},
  pieces: [
    {
      name: "body",
      on: null,
      at: [0, 0.27, 0],
      lumps: [
        {
          a: [0, 0.275, 0.1],
          b: [0, 0.285, -0.1],
          r: [0.092, 0.08],
          colour: STEEL,
          hair: 0.034,
        },
        {a: [0, 0.285, -0.14], r: [0.081, 0.081], colour: STEEL, hair: 0.034},
        {a: [0, 0.255, 0.14], r: [0.077, 0.077], colour: PALE, hair: 0.05},
        {
          a: [0, 0.32, 0.12],
          b: [0, 0.395, 0.185],
          r: [0.067, 0.054],
          colour: 0x77716b,
          hair: 0.038,
        },
      ],
    },
    {
      name: "head",
      on: "body",
      at: [0, 0.395, 0.18],
      lumps: [
        {a: [0, 0.432, 0.21], r: [0.068, 0.068], colour: TAN, hair: 0.034},
        {
          a: [0, 0.41, 0.26],
          b: [0, 0.394, 0.325],
          r: [0.042, 0.031],
          colour: 0xbd8f60,
          hair: 0.03,
        },
        {a: [0, 0.376, 0.285], r: [0.03, 0.03], colour: PALE, hair: 0.05},
        {a: [0, 0.478, 0.225], r: [0.04, 0.04], colour: 0xdcb988, hair: 0.04},
      ],
    },
    ...both(
      "ear",
      "head",
      [0.046, 0.475, 0.2],
      [
        {
          a: [0.05, 0.472, 0.2],
          b: [0.074, 0.512, 0.2],
          r: [0.026, 0.02],
          colour: 0xb08758,
          hair: 0.024,
        },
        {
          a: [0.074, 0.512, 0.202],
          b: [0.09, 0.462, 0.24],
          r: [0.02, 0.013],
          colour: 0xcda878,
          hair: 0.034,
        },
      ],
    ),
    {
      name: "tail",
      on: "body",
      at: [0, 0.33, -0.2],
      lumps: [
        {
          a: [0, 0.325, -0.195],
          b: [0, 0.385, -0.235],
          r: [0.024, 0.019],
          colour: 0x66625e,
          hair: 0.036,
        },
      ],
    },
    ...both(
      "arm",
      "body",
      [0.052, 0.245, 0.11],
      [
        {
          a: [0.05, 0.24, 0.11],
          b: [0.053, 0.135, 0.105],
          r: [0.042, 0.029],
          colour: 0xb99a74,
          hair: 0.034,
        },
      ],
    ),
    ...both(
      "fore",
      "arm*",
      [0.053, 0.14, 0.105],
      [
        {
          a: [0.053, 0.135, 0.105],
          b: [0.053, 0.035, 0.108],
          r: [0.028, 0.025],
          colour: PALE,
          hair: 0.034,
        },
        {
          a: [0.053, 0.024, 0.126],
          r: [0.025, 0.025],
          colour: PALE,
          hair: 0.018,
        },
      ],
    ),
    ...both(
      "thigh",
      "body",
      [0.052, 0.265, -0.135],
      [
        {
          a: [0.05, 0.25, -0.13],
          b: [0.056, 0.15, -0.105],
          r: [0.055, 0.034],
          colour: 0x8a7358,
          hair: 0.034,
        },
      ],
    ),
    ...both(
      "shank",
      "thigh*",
      [0.056, 0.15, -0.105],
      [
        {
          a: [0.056, 0.15, -0.105],
          b: [0.055, 0.08, -0.155],
          r: [0.031, 0.025],
          colour: TAN,
          hair: 0.032,
        },
        {
          a: [0.055, 0.08, -0.155],
          b: [0.055, 0.032, -0.15],
          r: [0.025, 0.024],
          colour: PALE,
          hair: 0.03,
        },
        {
          a: [0.055, 0.023, -0.132],
          r: [0.024, 0.024],
          colour: PALE,
          hair: 0.018,
        },
      ],
    ),
  ],
};

/** Metres from the middle line of a lump, less how thick it is there. */
function away(l: Lump, x: number, y: number, z: number): number {
  const [ax, ay, az] = l.a;
  const [bx, by, bz] = l.b ?? l.a;
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const long = dx * dx + dy * dy + dz * dz;
  const t =
    long === 0
      ? 0
      : Math.min(
          1,
          Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / long),
        );
  const far = Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t);
  return far - l.r[0] - (l.r[1] - l.r[0]) * t;
}

/** Metres across each of the little cubes that a skin is found in. */
const CUBE = 0.0125;
/** How far two lumps reach to run into each other, metres. */
const BLEND = 0.03;

function skinAt(lumps: ReadonlyArray<Lump>, x: number, y: number, z: number) {
  let sum = 0;
  for (const l of lumps) {
    sum += Math.exp(-away(l, x, y, z) / (BLEND / 3));
  }
  return (-BLEND / 3) * Math.log(sum + 1e-30);
}

/** One smooth skin round some lumps: a corner in each cube that it goes
 *  through, and a face wherever two of those are side by side. */
function skin(lumps: ReadonlyArray<Lump>): {
  at: Array<THREE.Vector3>;
  faces: Array<[number, number, number]>;
} {
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
  const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const l of lumps) {
    const r = Math.max(...l.r) + BLEND;
    for (const p of [l.a, l.b ?? l.a]) {
      const q = new THREE.Vector3(...p);
      lo.min(q.clone().subScalar(r));
      hi.max(q.addScalar(r));
    }
  }
  const [nx, ny, nz] = [hi.x - lo.x, hi.y - lo.y, hi.z - lo.z].map(
    v => Math.ceil(v / CUBE) + 1,
  );
  const value = new Float32Array(nx * ny * nz);
  const key = (i: number, j: number, k: number): number =>
    (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        value[key(i, j, k)] = skinAt(
          lumps,
          lo.x + i * CUBE,
          lo.y + j * CUBE,
          lo.z + k * CUBE,
        );
      }
    }
  }
  const at: Array<THREE.Vector3> = [];
  const corner = new Int32Array(value.length).fill(-1);
  const step = [1, nx, nx * ny];
  for (let k = 0; k + 1 < nz; k++) {
    for (let j = 0; j + 1 < ny; j++) {
      for (let i = 0; i + 1 < nx; i++) {
        const p = new THREE.Vector3();
        let n = 0;
        for (let c = 0; c < 8; c++) {
          for (let axis = 0; axis < 3; axis++) {
            if (c & (1 << axis)) {
              continue;
            }
            const from = [c & 1, (c >> 1) & 1, (c >> 2) & 1];
            const one = key(i + from[0], j + from[1], k + from[2]);
            const [a, b] = [value[one], value[one + step[axis]]];
            if (a < 0 === b < 0) {
              continue;
            }
            from[axis] += a / (a - b);
            p.x += from[0];
            p.y += from[1];
            p.z += from[2];
            n++;
          }
        }
        if (n > 0) {
          corner[key(i, j, k)] = at.length;
          p.divideScalar(n).add(new THREE.Vector3(i, j, k));
          at.push(p.multiplyScalar(CUBE).add(lo));
        }
      }
    }
  }
  const faces: Array<[number, number, number]> = [];
  for (let k = 1; k + 1 < nz; k++) {
    for (let j = 1; j + 1 < ny; j++) {
      for (let i = 1; i + 1 < nx; i++) {
        const one = key(i, j, k);
        for (let axis = 0; axis < 3; axis++) {
          const [a, b] = [value[one], value[one + step[axis]]];
          if (a < 0 === b < 0) {
            continue;
          }
          const [u, w] = [step[(axis + 1) % 3], step[(axis + 2) % 3]];
          const q = [one - u - w, one - w, one, one - u].map(c => corner[c]);
          if (a >= 0) {
            q.reverse();
          }
          faces.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
        }
      }
    }
  }
  return {at, faces};
}

/** Hairs, in two rows of four tufts: straight ones over curly ones. The corner
 *  that the skin itself is painted from has none. */
export function hairs(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  const random = rng(77);
  g.lineCap = "round";
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const [x0, y0] = [col * 64, 4 + row * 124];
      g.save();
      g.beginPath();
      g.rect(x0 + 1, y0, 62, 122);
      g.clip();
      for (let n = 0; n < (row ? 26 : 34); n++) {
        const light = 175 + random() * 80;
        g.strokeStyle = `rgb(${light},${light},${light})`;
        g.lineWidth = row ? 3.4 + random() * 2.6 : 2.4 + random() * 2;
        const from = 10 + random() * 44;
        const to = from + (random() - 0.5) * (row ? 18 : 22);
        const tall = 62 + random() * 54;
        const wave = row ? 5 + random() * 6 : random() * 2;
        const phase = random() * 6.3;
        g.beginPath();
        for (let t = 0; t <= 1.001; t += 0.05) {
          const x = x0 + from + (to - from) * t;
          const y = y0 + 120 - tall * t;
          g.lineTo(x + wave * Math.sin(phase + t * (row ? 9 : 3)) * t, y);
        }
        g.stroke();
      }
      g.restore();
    }
  }
  g.fillStyle = "#e6e6e6";
  g.fillRect(0, 0, size, 4);
  const made = new THREE.CanvasTexture(canvas);
  made.colorSpace = THREE.SRGBColorSpace;
  made.anisotropy = 4;
  return made;
}

/** One moving piece of a dog, turning about where it is joined on. `solid` is
 *  how much of the list of corners is not fur; `fur` how much of that there
 *  is to be, up to 1. */
export function furred(
  {at: on, lumps}: Piece,
  breed: Breed,
  fur: number,
  seed: number,
): {shape: THREE.BufferGeometry; solid: number} {
  const random = rng(seed);
  const {at, faces} = skin(lumps);
  const places: Array<number> = [];
  const normals: Array<number> = [];
  const colours: Array<number> = [];
  const uvs: Array<number> = [];
  const index: Array<number> = [];

  const e = 0.004;
  const outAt = (p: THREE.Vector3): THREE.Vector3 => {
    const s = (dx: number, dy: number, dz: number): number =>
      skinAt(lumps, p.x + dx, p.y + dy, p.z + dz);
    return new THREE.Vector3(
      s(e, 0, 0) - s(-e, 0, 0),
      s(0, e, 0) - s(0, -e, 0),
      s(0, 0, e) - s(0, 0, -e),
    ).normalize();
  };
  /** The colour there, how long the hair is, and whether it curls. */
  const coat = (
    p: THREE.Vector3,
    tone: THREE.Color,
  ): {hair: number; curls: boolean} => {
    let sum = 0;
    let hair = 0;
    let curls = 0;
    tone.setRGB(0, 0, 0);
    const one = new THREE.Color();
    for (const l of lumps) {
      const much = Math.exp(-away(l, p.x, p.y, p.z) / 0.011);
      sum += much;
      hair += l.hair * much;
      curls += l.curls ? much : 0;
      one.set(l.colour);
      tone.r += one.r * much;
      tone.g += one.g * much;
      tone.b += one.b * much;
    }
    tone.multiplyScalar(1 / sum);
    return {hair: hair / sum, curls: curls / sum > 0.5};
  };
  const put = (
    p: THREE.Vector3,
    n: THREE.Vector3,
    c: THREE.Color,
    dark: number,
    u: number,
    v: number,
  ): void => {
    places.push(p.x - on[0], p.y - on[1], p.z - on[2]);
    normals.push(n.x, n.y, n.z);
    colours.push(c.r * dark, c.g * dark, c.b * dark);
    uvs.push(u, v);
  };

  const tone = new THREE.Color();
  const outs = at.map(outAt);
  at.forEach((p, k) => {
    coat(p, tone);
    put(p, outs[k], tone, 0.78, 0.5, 1 - 2 / 256);
  });
  const [ab, ac, n] = [0, 1, 2].map(() => new THREE.Vector3());
  const sizes: Array<number> = [];
  let area = 0;
  for (const f of faces) {
    ab.subVectors(at[f[1]], at[f[0]]);
    ac.subVectors(at[f[2]], at[f[0]]);
    n.crossVectors(ab, ac);
    const right = n.dot(outs[f[0]]) >= 0;
    index.push(f[0], right ? f[1] : f[2], right ? f[2] : f[1]);
    area += n.length() / 2;
    sizes.push(area);
  }
  const solid = index.length;

  // The hair lies back along them and down, a little ruffled; and a curl any
  // way at all.
  const lies = new THREE.Vector3(0, -0.55, -1).normalize();
  const [way, side, foot, head] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const count = Math.round(area * breed.tufts * fur);
  for (let k = 0; k < count; k++) {
    const pick = random() * area;
    let lo = 0;
    let hi = sizes.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sizes[mid] < pick) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    const f = faces[lo];
    let [r, s] = [random(), random()];
    if (r + s > 1) {
      [r, s] = [1 - r, 1 - s];
    }
    foot
      .copy(at[f[0]])
      .addScaledVector(ab.subVectors(at[f[1]], at[f[0]]), r)
      .addScaledVector(ac.subVectors(at[f[2]], at[f[0]]), s);
    n.copy(outs[f[0]]);
    const {hair, curls} = coat(foot, tone);
    const wild = curls ? 1.1 : 0.32;
    way.set(random() - 0.5, random() - 0.5, random() - 0.5);
    way.multiplyScalar(wild * 2).add(lies);
    way.addScaledVector(n, -way.dot(n));
    if (way.lengthSq() < 1e-4) {
      continue;
    }
    way.normalize();
    side.crossVectors(n, way);
    const long = hair * (0.75 + random() * 0.5);
    const half = Math.min(0.016, long * (curls ? 0.42 : 0.3));
    const lift = curls ? 0.45 + random() * 0.4 : 0.22 + random() * 0.22;
    foot.addScaledVector(n, -0.003);
    head.copy(foot).addScaledVector(way, long * Math.cos(lift));
    head.addScaledVector(n, long * Math.sin(lift));
    tone.multiplyScalar(0.86 + random() * 0.3);
    const u = Math.floor(random() * 4) / 4;
    const v0 = 1 - ((curls ? 1 : 0) * 124 + 126) / 256;
    const v1 = v0 + 120 / 256;
    const first = places.length / 3;
    const lean = way.multiplyScalar(0.35).add(n).normalize();
    for (const [p, dark, v] of [
      [foot, breed.root, v0],
      [head, 1.12, v1],
    ] as const) {
      for (const s of [-1, 1]) {
        put(
          p.clone().addScaledVector(side, s * half),
          lean,
          tone,
          dark,
          u + (s < 0 ? 0.004 : 0.246),
          v,
        );
      }
    }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  const shape = new THREE.BufferGeometry();
  const list = (from: Array<number>, n: number): THREE.BufferAttribute =>
    new THREE.BufferAttribute(new Float32Array(from), n);
  shape.setAttribute("position", list(places, 3));
  shape.setAttribute("normal", list(normals, 3));
  shape.setAttribute("color", list(colours, 3));
  shape.setAttribute("uv", list(uvs, 2));
  shape.setIndex(index);
  shape.computeBoundingSphere();
  return {shape, solid};
}
