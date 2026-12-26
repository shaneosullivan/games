import {smooth} from "./shapes";

/** Everything about one point of a dog that a coat may depend on. */
export interface Place {
  x: number;
  y: number;
  z: number;
  /** Which way it faces. */
  nx: number;
  ny: number;
  nz: number;
  /** Where it is on the head, in heads: the middle of the skull is nought. */
  hx: number;
  hy: number;
  hz: number;
  /** How much it belongs to each part, all adding up to 1. */
  on: Readonly<Record<Part, number>>;
  /** From 0 at the ground to 1 at the top of the back, and from -1 at the rump
   *  to 1 at the chest. */
  up: number;
  along: number;
  /** From 0 at the root of the tail to 1 at the tip. */
  tail: number;
  /** Slow and quick wandering, so that no edge is a straight line. */
  slow: number;
  quick: number;
}

export const PARTS = [
  "trunk",
  "chest",
  "neck",
  "skull",
  "cheek",
  "muzzle",
  "ear",
  "thigh",
  "leg",
  "paw",
  "tail",
] as const;
export type Part = (typeof PARTS)[number];

export interface Ears {
  kind: "prick" | "hang" | "fold";
  long: number;
  wide: number;
  /** Radians: how far out they tip. */
  lean: number;
}

/** How a dog is built. All of it on the scale of a Labrador, about one unit
 *  long; `size` is how big it then comes out. */
export interface Build {
  size: number;
  /** The ground to the bottom of the chest. */
  leg: number;
  /** Shoulder to hip. */
  long: number;
  /** Half how wide and how deep the chest is, and the same for the waist. */
  chest: readonly [number, number];
  waist: readonly [number, number];
  rump: number;
  neck: number;
  /** Radians from straight up. */
  neckLean: number;
  neckThick: number;
  head: number;
  skull: number;
  cheeks: number;
  /** How far the nose sticks out, and how thick it is there. */
  muzzle: number;
  snout: number;
  /** Lips that hang. */
  jowl: number;
  eye: number;
  bone: number;
  ears: Ears;
  /** How long, how thick, which way it starts (0 back, 90 up) and how much it
   *  turns with each joint, in degrees. */
  tail: {long: number; thick: number; from: number; turn: number};
}

export interface Coat {
  /** How long the hair is on each part. Ones left out are as the trunk. */
  hair: Partial<Record<Part, number>> & {trunk: number};
  /** 0 straight, 1 tight curls. */
  curl: number;
  /** 0 stands out like a brush, 1 hangs down like silk. */
  drape: number;
  /** Matted into long ropes, like a mop. From 0 to 1. */
  cords?: number;
  /** What colour it is under those, once they have been trimmed off. */
  trimmed?: (p: Place) => number | readonly [number, number, number];
  /** Parted down the back, to fall either side. */
  parted?: boolean;
  /** More or less than that, for somewhere in particular. */
  shape?: (p: Place) => number;
  colour: (p: Place) => number | readonly [number, number, number];
}

export interface Breed {
  id: string;
  name: string;
  build: Build;
  coat: Coat;
  eyes: number;
  tongue: number;
}

const LAB: Build = {
  size: 1,
  leg: 0.33,
  long: 0.54,
  chest: [0.152, 0.176],
  waist: [0.138, 0.146],
  rump: 0.14,
  neck: 0.2,
  neckLean: 0.62,
  neckThick: 0.108,
  head: 1.05,
  skull: 1,
  cheeks: 1,
  muzzle: 0.14,
  snout: 0.051,
  jowl: 1,
  eye: 1,
  bone: 1,
  ears: {kind: "hang", long: 0.105, wide: 0.062, lean: 0.2},
  tail: {long: 0.42, thick: 0.042, from: 12, turn: 5},
};
const build = (more: Partial<Build>): Build => ({...LAB, ...more});

type RGB = [number, number, number];
const rgb = (hex: number): RGB => [
  ((hex >> 16) & 255) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
];
/** From one colour toward another, and another, each by so much. */
function mix(
  first: number,
  ...rest: ReadonlyArray<readonly [number, number]>
): RGB {
  const c = rgb(first);
  for (const [hex, much] of rest) {
    const to = rgb(hex);
    const t = Math.max(0, Math.min(1, much));
    for (let i = 0; i < 3; i++) {
      c[i] += (to[i] - c[i]) * t;
    }
  }
  return c;
}

/** Underneath, inside the legs, the bib, and the feet. */
const pale = (p: Place): number =>
  Math.max(
    smooth(0.1, 0.8, -p.ny) * (1 - p.on.skull - p.on.ear),
    p.on.paw,
    p.on.chest * smooth(0.2, 0.75, p.nz + p.slow * 0.12),
  );
/** Round the eyes, and the end of the nose. */
const around = (p: Place, r0: number, r1: number): number =>
  1 -
  smooth(
    r0,
    r1,
    Math.hypot(Math.abs(p.hx) - 0.062, p.hy + 0.002, (p.hz - 0.1) * 0.8),
  );
const headed = (p: Place): number =>
  p.on.skull + p.on.cheek + p.on.muzzle + p.on.ear;
/** A white stripe up the middle of the face and all round the nose. */
const blaze = (p: Place): number => {
  const stripe =
    1 - smooth(0.012, 0.03, Math.abs(p.hx) + p.quick * 0.004 - 0.004);
  const nose = smooth(0.09, 0.13, p.hz) * smooth(0.02, -0.02, p.hy);
  return (
    headed(p) *
    (1 - p.on.ear) *
    Math.max(stripe * smooth(-0.02, 0.05, p.hz), nose)
  );
};

const PINK = 0xd9707c;

export const BREEDS: ReadonlyArray<Breed> = [
  {
    id: "poodle",
    name: "Poodle",
    build: build({
      size: 0.98,
      leg: 0.42,
      long: 0.42,
      chest: [0.125, 0.15],
      waist: [0.105, 0.115],
      rump: 0.115,
      neck: 0.25,
      neckLean: 0.35,
      neckThick: 0.082,
      head: 0.92,
      skull: 0.88,
      cheeks: 0.75,
      muzzle: 0.162,
      snout: 0.038,
      jowl: 0.6,
      bone: 0.76,
      ears: {kind: "hang", long: 0.12, wide: 0.06, lean: 0.24},
      tail: {long: 0.24, thick: 0.05, from: 72, turn: 3},
    }),
    coat: {
      hair: {
        trunk: 0.055,
        chest: 0.075,
        neck: 0.075,
        skull: 0.085,
        cheek: 0.03,
        muzzle: 0.012,
        ear: 0.07,
        thigh: 0.06,
        leg: 0.055,
        paw: 0.018,
        tail: 0.03,
      },
      curl: 1,
      drape: 0,
      // A puff on the top of the head, and another on the end of the tail.
      shape: p =>
        1 +
        p.on.skull * 0.5 * smooth(0.05, 0.1, p.hy) +
        p.on.tail *
          1.9 *
          smooth(0.4, 0.7, p.tail) *
          (1 - 0.35 * smooth(0.85, 1, p.tail)) -
        p.on.tail * 0.5 * smooth(0.45, 0.2, p.tail),
      colour: p => mix(0xf4ece0, [0xe6d6c0, p.on.ear * 0.7 + p.slow * 0.12]),
    },
    eyes: 0x3a2214,
    tongue: PINK,
  },
  {
    id: "pug",
    name: "Pug",
    build: build({
      size: 0.78,
      leg: 0.24,
      long: 0.4,
      chest: [0.168, 0.176],
      waist: [0.148, 0.15],
      rump: 0.142,
      neck: 0.14,
      neckLean: 0.42,
      neckThick: 0.128,
      head: 1.33,
      skull: 1.08,
      cheeks: 1.12,
      muzzle: 0.024,
      snout: 0.057,
      jowl: 1.15,
      eye: 1.25,
      bone: 0.96,
      ears: {kind: "fold", long: 0.05, wide: 0.04, lean: 0.95},
      tail: {long: 0.33, thick: 0.034, from: 82, turn: 46},
    }),
    coat: {
      hair: {trunk: 0.014, muzzle: 0.005, ear: 0.006, cheek: 0.008, paw: 0.007},
      curl: 0,
      drape: 0.2,
      colour: p => {
        const mask = Math.max(
          p.on.muzzle * 1.3,
          p.on.ear,
          around(p, 0.05, 0.075) * headed(p),
          p.on.cheek * smooth(0.05, 0.09, p.hz),
        );
        return mix(
          0xd9b384,
          [0xc59a66, smooth(0.6, 1, p.up) * 0.5 + p.slow * 0.1],
          [0xead0aa, pale(p) * 0.6],
          [0x231d1c, mask],
        );
      },
    },
    eyes: 0x2c1a10,
    tongue: PINK,
  },
  {
    id: "pomeranian",
    name: "Pomeranian",
    build: build({
      size: 0.72,
      leg: 0.24,
      long: 0.3,
      chest: [0.128, 0.142],
      waist: [0.112, 0.12],
      rump: 0.12,
      neck: 0.15,
      neckLean: 0.35,
      neckThick: 0.1,
      head: 1.13,
      skull: 1.05,
      cheeks: 0.9,
      muzzle: 0.071,
      snout: 0.033,
      jowl: 0.55,
      eye: 1.08,
      bone: 0.72,
      ears: {kind: "prick", long: 0.075, wide: 0.044, lean: 0.36},
      tail: {long: 0.34, thick: 0.028, from: 92, turn: 22},
    }),
    coat: {
      hair: {
        trunk: 0.12,
        chest: 0.15,
        neck: 0.135,
        skull: 0.045,
        cheek: 0.065,
        muzzle: 0.01,
        ear: 0.02,
        thigh: 0.12,
        leg: 0.03,
        paw: 0.014,
        tail: 0.13,
      },
      curl: 0,
      drape: 0.12,
      colour: p =>
        mix(
          0xe08a3a,
          [0xf3b872, smooth(-0.2, 0.7, -p.ny) * 0.7 + p.on.tail * 0.6],
          [0xf7d2a0, p.on.chest * smooth(0.2, 0.9, p.nz) * 0.7],
          [0xc86f28, smooth(0.4, 1, p.ny) * 0.35 + p.slow * 0.12],
          [0xf6d8ae, p.on.muzzle * 0.55],
        ),
    },
    eyes: 0x24140c,
    tongue: PINK,
  },
  {
    id: "maltese",
    name: "Maltese",
    build: build({
      size: 0.74,
      leg: 0.24,
      long: 0.4,
      chest: [0.122, 0.136],
      waist: [0.112, 0.12],
      rump: 0.115,
      neck: 0.17,
      neckLean: 0.35,
      neckThick: 0.09,
      head: 1.15,
      skull: 1,
      cheeks: 0.9,
      muzzle: 0.065,
      snout: 0.037,
      jowl: 0.6,
      eye: 1.1,
      bone: 0.74,
      ears: {kind: "hang", long: 0.095, wide: 0.05, lean: 0.24},
      tail: {long: 0.32, thick: 0.026, from: 86, turn: 22},
    }),
    coat: {
      hair: {
        trunk: 0.15,
        chest: 0.13,
        neck: 0.12,
        skull: 0.06,
        cheek: 0.075,
        muzzle: 0.05,
        ear: 0.1,
        thigh: 0.14,
        leg: 0.05,
        paw: 0.03,
        tail: 0.13,
      },
      curl: 0,
      drape: 0.95,
      parted: true,
      colour: p => mix(0xfbf7f0, [0xefe2cc, p.on.ear * 0.5 + p.slow * 0.1]),
    },
    eyes: 0x1f120b,
    tongue: PINK,
  },
  {
    id: "cockapoo",
    name: "Cockapoo",
    build: build({
      size: 0.86,
      leg: 0.31,
      long: 0.42,
      chest: [0.138, 0.155],
      waist: [0.122, 0.13],
      rump: 0.128,
      neck: 0.19,
      neckLean: 0.45,
      neckThick: 0.095,
      head: 1.13,
      skull: 1,
      cheeks: 0.95,
      muzzle: 0.097,
      snout: 0.048,
      jowl: 0.85,
      eye: 1.12,
      bone: 0.88,
      ears: {kind: "hang", long: 0.12, wide: 0.066, lean: 0.24},
      tail: {long: 0.32, thick: 0.03, from: 48, turn: 9},
    }),
    coat: {
      hair: {
        trunk: 0.066,
        chest: 0.07,
        neck: 0.07,
        skull: 0.066,
        cheek: 0.05,
        muzzle: 0.036,
        ear: 0.07,
        thigh: 0.066,
        leg: 0.058,
        paw: 0.03,
        tail: 0.075,
      },
      curl: 0.72,
      drape: 0.35,
      colour: p =>
        mix(
          0xd8a062,
          [0xb9793e, p.on.ear * 0.75],
          [0xeac793, pale(p) * 0.45 + p.on.muzzle * 0.4],
          [0xc48a4c, 0.25 + p.slow * 0.3],
        ),
    },
    eyes: 0x3a2010,
    tongue: PINK,
  },
  {
    id: "corgi",
    name: "Corgi",
    build: build({
      size: 0.88,
      leg: 0.17,
      long: 0.56,
      chest: [0.148, 0.165],
      waist: [0.136, 0.142],
      rump: 0.146,
      neck: 0.19,
      neckLean: 0.45,
      neckThick: 0.108,
      head: 1.11,
      skull: 1.02,
      cheeks: 0.92,
      muzzle: 0.108,
      snout: 0.037,
      jowl: 0.6,
      eye: 1.02,
      bone: 0.92,
      ears: {kind: "prick", long: 0.135, wide: 0.066, lean: 0.36},
      tail: {long: 0.06, thick: 0.034, from: 20, turn: 0},
    }),
    coat: {
      hair: {
        trunk: 0.034,
        chest: 0.055,
        neck: 0.05,
        skull: 0.014,
        cheek: 0.022,
        muzzle: 0.007,
        ear: 0.01,
        thigh: 0.05,
        leg: 0.02,
        paw: 0.012,
        tail: 0.05,
      },
      curl: 0,
      drape: 0.35,
      colour: p => {
        const collar =
          p.on.neck * smooth(0.15, -0.25, p.ny) +
          p.on.chest * smooth(0, 0.6, p.nz);
        const socks = (p.on.leg + p.on.paw) * smooth(0.45, 0.25, p.up);
        return mix(
          0xd58a42,
          [0xb8692a, smooth(0.6, 1, p.up) * 0.4 * p.on.trunk + p.slow * 0.12],
          [
            0xfaf4ea,
            Math.max(blaze(p), collar, socks, smooth(0.3, 0.8, -p.ny)),
          ],
        );
      },
    },
    eyes: 0x3a2010,
    tongue: PINK,
  },
  {
    id: "bulldog",
    name: "Bulldog",
    build: build({
      size: 0.9,
      leg: 0.2,
      long: 0.42,
      chest: [0.22, 0.19],
      waist: [0.168, 0.155],
      rump: 0.155,
      neck: 0.13,
      neckLean: 0.75,
      neckThick: 0.155,
      head: 1.33,
      skull: 1.12,
      cheeks: 1.28,
      muzzle: 0.032,
      snout: 0.068,
      jowl: 1.7,
      eye: 0.92,
      bone: 1.28,
      ears: {kind: "fold", long: 0.045, wide: 0.036, lean: 1.2},
      tail: {long: 0.05, thick: 0.034, from: 10, turn: -8},
    }),
    coat: {
      hair: {trunk: 0.012, muzzle: 0.005, ear: 0.006, cheek: 0.007, paw: 0.007},
      curl: 0,
      drape: 0.2,
      colour: p => {
        const patch = smooth(0.05, 0.16, p.slow * 0.6 + p.x * 1.6 + 0.02);
        const back = smooth(0.62, 0.78, p.up + p.slow * 0.12) * p.on.trunk;
        const face =
          (p.on.skull + p.on.ear + p.on.cheek * 0.8) *
          smooth(0.02, 0.05, Math.abs(p.hx) + p.quick * 0.006);
        return mix(
          0xf6eee2,
          [0xc58a52, Math.max(back, patch * p.on.thigh, face)],
          [0xe9b9a8, p.on.muzzle * 0.2],
        );
      },
    },
    eyes: 0x3a2010,
    tongue: PINK,
  },
  {
    // A Komondor: the big white one that looks like a mop.
    id: "komondor",
    name: "Hungarian Sheepdog",
    build: build({
      size: 1.1,
      leg: 0.36,
      long: 0.5,
      chest: [0.155, 0.175],
      waist: [0.142, 0.152],
      rump: 0.15,
      neck: 0.21,
      neckLean: 0.55,
      neckThick: 0.112,
      head: 1.08,
      skull: 1.04,
      cheeks: 1,
      muzzle: 0.112,
      snout: 0.056,
      jowl: 0.9,
      eye: 1.05,
      bone: 1.08,
      ears: {kind: "hang", long: 0.12, wide: 0.06, lean: 0.2},
      tail: {long: 0.2, thick: 0.03, from: -25, turn: 6},
    }),
    coat: {
      hair: {
        trunk: 0.19,
        chest: 0.19,
        neck: 0.17,
        skull: 0.12,
        cheek: 0.13,
        muzzle: 0.07,
        ear: 0.15,
        thigh: 0.19,
        leg: 0.16,
        paw: 0.07,
        tail: 0.15,
      },
      curl: 0,
      drape: 0.95,
      cords: 1,
      parted: true,
      // Long at the tips of its ears but not the tops, or they stick up.
      shape: p => 1 - 0.8 * p.on.ear * smooth(-0.45, 0.15, p.hy),
      trimmed: p =>
        mix(
          0xc3bfc8,
          [0x77727f, Math.max(p.on.ear, p.on.tail * 0.7, p.on.neck * 0.6)],
          [0x9691a0, smooth(0.6, 1, p.up) * p.on.trunk * 0.7 + p.slow * 0.2],
          [0xe4e0e4, (p.on.muzzle + p.on.cheek + p.on.paw) * 0.8],
        ),
      colour: p => mix(0xf9f4ea, [0xe2d5bd, 0.5 * smooth(0.4, 0, p.up)]),
    },
    eyes: 0x3a2413,
    tongue: PINK,
  },
  {
    id: "sheepdog",
    name: "Sheepdog",
    build: build({
      size: 1.02,
      leg: 0.33,
      long: 0.46,
      chest: [0.155, 0.172],
      waist: [0.142, 0.15],
      rump: 0.155,
      neck: 0.2,
      neckLean: 0.5,
      neckThick: 0.11,
      head: 1.09,
      skull: 1.05,
      cheeks: 1,
      muzzle: 0.108,
      snout: 0.058,
      jowl: 0.9,
      eye: 1.08,
      bone: 1.05,
      ears: {kind: "hang", long: 0.095, wide: 0.056, lean: 0.22},
      tail: {long: 0.05, thick: 0.035, from: 20, turn: 0},
    }),
    coat: {
      hair: {
        trunk: 0.13,
        chest: 0.13,
        neck: 0.12,
        skull: 0.095,
        cheek: 0.09,
        muzzle: 0.055,
        ear: 0.08,
        thigh: 0.14,
        leg: 0.09,
        paw: 0.05,
        tail: 0.1,
      },
      curl: 0.18,
      drape: 0.62,
      parted: true,
      colour: p => {
        const grey =
          smooth(0.06, -0.1, p.along - 0.28 + p.slow * 0.16) *
          (p.on.trunk + p.on.thigh + p.on.tail);
        const ears = p.on.ear * 0.85;
        return mix(
          0xf8f4ec,
          [0x7d8794, Math.max(grey, ears) * smooth(0.1, 0.34, p.up)],
          [0x5f6a78, grey * smooth(0.6, 1, p.up) * 0.5],
        );
      },
    },
    eyes: 0x2c1a10,
    tongue: PINK,
  },
  {
    id: "jindo",
    name: "Korean Jindo",
    build: build({
      size: 1,
      leg: 0.37,
      long: 0.48,
      chest: [0.136, 0.166],
      waist: [0.12, 0.128],
      rump: 0.132,
      neck: 0.21,
      neckLean: 0.46,
      neckThick: 0.102,
      head: 1.03,
      skull: 1.02,
      cheeks: 1.05,
      muzzle: 0.118,
      snout: 0.041,
      jowl: 0.6,
      eye: 0.88,
      bone: 0.94,
      ears: {kind: "prick", long: 0.108, wide: 0.056, lean: 0.3},
      // Up and over its back, like a sickle.
      tail: {long: 0.4, thick: 0.034, from: 78, turn: 24},
    }),
    coat: {
      hair: {
        trunk: 0.034,
        chest: 0.046,
        neck: 0.05,
        skull: 0.015,
        cheek: 0.028,
        muzzle: 0.007,
        ear: 0.011,
        thigh: 0.046,
        leg: 0.015,
        paw: 0.01,
        tail: 0.075,
      },
      curl: 0,
      drape: 0.12,
      colour: p => {
        // Cream wherever the sun does not get to it, and on its cheeks.
        const pale = Math.max(
          smooth(0.05, 0.75, -p.ny) * (1 - headed(p)),
          p.on.chest * smooth(0.1, 0.7, p.nz),
          (p.on.leg + p.on.paw) * smooth(0.5, 0.2, p.up),
          p.on.cheek * smooth(0.02, -0.05, p.hy),
          p.on.muzzle * smooth(0, -0.05, p.hy),
          p.on.tail * smooth(0.55, 0.95, p.tail) * 0.8,
        );
        return mix(
          0xd9a263,
          [0xbd7d3e, smooth(0.5, 1, p.up) * 0.4 * p.on.trunk + p.on.ear * 0.5],
          [0xfaf0de, pale],
          [0x5b4030, p.on.muzzle * smooth(0.13, 0.19, p.hz) * 0.5],
        );
      },
    },
    eyes: 0x3a2412,
    tongue: PINK,
  },
  {
    id: "heeler",
    name: "Blue Heeler",
    build: build({
      size: 0.95,
      leg: 0.3,
      long: 0.52,
      chest: [0.15, 0.17],
      waist: [0.134, 0.14],
      rump: 0.14,
      neck: 0.18,
      neckLean: 0.58,
      neckThick: 0.112,
      head: 1.07,
      skull: 1.06,
      cheeks: 1,
      muzzle: 0.119,
      snout: 0.045,
      jowl: 0.7,
      bone: 0.98,
      ears: {kind: "prick", long: 0.105, wide: 0.058, lean: 0.42},
      tail: {long: 0.4, thick: 0.038, from: -22, turn: 7},
    }),
    coat: {
      hair: {
        trunk: 0.024,
        neck: 0.03,
        skull: 0.012,
        muzzle: 0.007,
        ear: 0.009,
        cheek: 0.014,
        leg: 0.014,
        paw: 0.009,
        tail: 0.035,
      },
      curl: 0,
      drape: 0.25,
      colour: p => {
        // Black and white hairs all mixed, which from here is blue.
        const fleck = smooth(-0.15, 0.55, p.quick);
        const mask = headed(p) * Math.max(p.on.ear, around(p, 0.055, 0.085));
        const tan = Math.max(
          (p.on.leg + p.on.paw) * smooth(0.6, 0.35, p.up),
          p.on.cheek * smooth(0, -0.05, p.hy),
          p.on.muzzle * 0.6,
        );
        return mix(
          0x5b6b80,
          [0xaab6c4, fleck * 0.75],
          [0x2b313c, smooth(0.8, 1, p.up) * p.on.trunk * 0.5 + p.on.tail * 0.3],
          [0xc68a50, tan * 0.85],
          [0xe8e6e2, blaze(p) * smooth(0.07, 0.1, p.hy + 0.06) * 0.6],
          [0x20232a, mask],
        );
      },
    },
    eyes: 0x33200f,
    tongue: PINK,
  },
  {
    id: "dachshund",
    name: "Dachshund",
    build: build({
      size: 0.86,
      leg: 0.145,
      long: 0.78,
      chest: [0.128, 0.14],
      waist: [0.112, 0.116],
      rump: 0.12,
      neck: 0.21,
      neckLean: 0.55,
      neckThick: 0.09,
      head: 1.02,
      skull: 0.9,
      cheeks: 0.8,
      muzzle: 0.173,
      snout: 0.038,
      jowl: 0.75,
      eye: 1.06,
      bone: 0.84,
      ears: {kind: "hang", long: 0.12, wide: 0.066, lean: 0.24},
      tail: {long: 0.4, thick: 0.03, from: 22, turn: 6},
    }),
    coat: {
      hair: {trunk: 0.011, muzzle: 0.005, ear: 0.006, cheek: 0.007, paw: 0.006},
      curl: 0,
      drape: 0.2,
      colour: p =>
        mix(
          0x9a4f22,
          [0x6e3315, smooth(0.6, 1, p.up) * 0.5 + p.on.ear * 0.5],
          [0xc0743c, pale(p) * 0.6 + p.on.muzzle * 0.2],
        ),
    },
    eyes: 0x2c170b,
    tongue: PINK,
  },
  {
    id: "collie",
    name: "Border Collie",
    build: build({
      size: 0.98,
      leg: 0.35,
      long: 0.52,
      chest: [0.135, 0.165],
      waist: [0.118, 0.128],
      rump: 0.128,
      neck: 0.21,
      neckLean: 0.58,
      neckThick: 0.094,
      head: 1.02,
      skull: 0.96,
      cheeks: 0.85,
      muzzle: 0.146,
      snout: 0.04,
      jowl: 0.65,
      bone: 0.88,
      ears: {kind: "fold", long: 0.078, wide: 0.048, lean: 0.55},
      tail: {long: 0.44, thick: 0.034, from: -30, turn: 10},
    }),
    coat: {
      hair: {
        trunk: 0.05,
        chest: 0.075,
        neck: 0.07,
        skull: 0.014,
        cheek: 0.026,
        muzzle: 0.007,
        ear: 0.012,
        thigh: 0.055,
        leg: 0.018,
        paw: 0.012,
        tail: 0.08,
      },
      curl: 0.05,
      drape: 0.5,
      colour: p => {
        const ruff =
          p.on.neck * smooth(0.55, 0.1, p.ny + p.slow * 0.1) +
          p.on.chest * smooth(-0.1, 0.4, p.nz);
        const socks =
          (p.on.leg + p.on.paw) * smooth(0.42, 0.3, p.up + p.slow * 0.05);
        const tip = p.on.tail * smooth(0.66, 0.74, p.tail);
        return mix(
          0x24222a,
          [0x3a343a, p.slow * 0.3 + 0.1],
          [
            0xfaf6ee,
            Math.max(blaze(p), ruff, socks, tip, smooth(0.5, 0.9, -p.ny)),
          ],
        );
      },
    },
    eyes: 0x6a3d16,
    tongue: PINK,
  },
  {
    id: "labrador",
    name: "Labrador",
    build: LAB,
    coat: {
      hair: {
        trunk: 0.02,
        neck: 0.022,
        skull: 0.011,
        muzzle: 0.006,
        ear: 0.008,
        cheek: 0.01,
        leg: 0.013,
        paw: 0.008,
        tail: 0.022,
      },
      curl: 0,
      drape: 0.25,
      colour: p =>
        mix(
          0xe2bb7c,
          [0xc7924e, smooth(0.6, 1, p.up) * 0.45 + p.on.ear * 0.75],
          [0xf4dfb6, pale(p) * 0.75 + p.on.muzzle * 0.35],
          [0xd3a565, p.slow * 0.3],
        ),
    },
    eyes: 0x3a2010,
    tongue: PINK,
  },
  {
    id: "chow",
    name: "Chow Chow",
    build: build({
      size: 0.96,
      leg: 0.29,
      long: 0.42,
      chest: [0.165, 0.18],
      waist: [0.15, 0.158],
      rump: 0.155,
      neck: 0.16,
      neckLean: 0.5,
      neckThick: 0.128,
      head: 1.18,
      skull: 1.1,
      cheeks: 1.15,
      muzzle: 0.076,
      snout: 0.059,
      jowl: 1.05,
      eye: 0.85,
      bone: 1.16,
      ears: {kind: "prick", long: 0.062, wide: 0.044, lean: 0.42},
      tail: {long: 0.36, thick: 0.036, from: 92, turn: 26},
    }),
    coat: {
      hair: {
        trunk: 0.1,
        chest: 0.13,
        neck: 0.15,
        skull: 0.075,
        cheek: 0.085,
        muzzle: 0.013,
        ear: 0.026,
        thigh: 0.1,
        leg: 0.05,
        paw: 0.03,
        tail: 0.12,
      },
      curl: 0.12,
      drape: 0.1,
      colour: p =>
        mix(
          0xc26a30,
          [0xe0a468, smooth(0, 0.8, -p.ny) * 0.6 + p.on.tail * 0.6],
          [0xa4511f, smooth(0.5, 1, p.ny) * 0.35 + p.slow * 0.15],
          [0x8a4a28, p.on.muzzle * 0.5],
        ),
    },
    eyes: 0x24140c,
    // Its tongue really is that colour.
    tongue: 0x4b4668,
  },
  {
    id: "wolfhound",
    name: "Irish Wolfhound",
    build: build({
      size: 1.08,
      leg: 0.5,
      long: 0.56,
      chest: [0.128, 0.19],
      waist: [0.102, 0.112],
      rump: 0.122,
      neck: 0.27,
      neckLean: 0.55,
      neckThick: 0.09,
      head: 0.98,
      skull: 0.86,
      cheeks: 0.78,
      muzzle: 0.205,
      snout: 0.045,
      jowl: 0.7,
      eye: 1.04,
      bone: 0.94,
      ears: {kind: "fold", long: 0.062, wide: 0.036, lean: 1.15},
      tail: {long: 0.52, thick: 0.032, from: -48, turn: 11},
    }),
    coat: {
      hair: {
        trunk: 0.045,
        chest: 0.055,
        neck: 0.05,
        skull: 0.038,
        cheek: 0.034,
        muzzle: 0.034,
        ear: 0.014,
        thigh: 0.045,
        leg: 0.032,
        paw: 0.018,
        tail: 0.036,
      },
      curl: 0.3,
      drape: 0.4,
      colour: p =>
        mix(
          0x9a9792,
          [0x6f6c69, smooth(0.6, 1, p.up) * 0.5 + p.on.ear * 0.7],
          [0xc4beb4, pale(p) * 0.5 + p.on.muzzle * 0.3],
          [0x7c7a78, smooth(-0.1, 0.6, p.quick) * 0.35],
        ),
    },
    eyes: 0x4a2c14,
    tongue: PINK,
  },
];
