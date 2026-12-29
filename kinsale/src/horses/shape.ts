import * as THREE from "three";

// What a horse is made of: skins stretched over rings, one part after another,
// all in one shape that bends at its joints. It faces +z, stood on y = 0, in
// metres. How it moves is in horse.ts.

interface Joint {
  name: string;
  on: number;
  at: readonly [number, number, number];
}

/** Where each joint is on a horse stood square, and what it hangs from. */
export const JOINTS: ReadonlyArray<Joint> = [
  {name: "root", on: -1, at: [0, 1.1, 0]},
  {name: "neck", on: 0, at: [0, 1.17, 0.46]},
  {name: "crest", on: 1, at: [0, 1.46, 0.71]},
  {name: "head", on: 2, at: [0, 1.75, 0.94]},
  {name: "tail", on: 0, at: [0, 1.26, -0.76]},
  {name: "tailEnd", on: 4, at: [0, 0.98, -0.89]},
  ...[1, -1].flatMap((s, n): Array<Joint> => {
    const first = 6 + n * 7;
    return [
      {name: "shoulder", on: 0, at: [s * 0.145, 0.98, 0.47]},
      {name: "knee", on: first, at: [s * 0.14, 0.5, 0.46]},
      {name: "fetlock", on: first + 1, at: [s * 0.14, 0.17, 0.455]},
      {name: "hip", on: 0, at: [s * 0.14, 1.08, -0.47]},
      {name: "stifle", on: first + 3, at: [s * 0.15, 0.8, -0.43]},
      {name: "hock", on: first + 4, at: [s * 0.145, 0.55, -0.645]},
      {name: "pastern", on: first + 5, at: [s * 0.145, 0.18, -0.64]},
    ];
  }),
];

/** The joints of the left legs; those of the right are seven further on. */
export const LEFT = 6;
export const RIGHT = LEFT + 7;

type Part = "trunk" | "neck" | "head" | "ear" | "leg" | "hair" | "eye" | "dark";

/** One ring of a part: its middle, how far it goes to the side and up (or
 *  forward, on a leg), and the joint it moves with; or two, and the share of
 *  the second. */
interface Ring {
  at: readonly [number, number, number];
  r: readonly [number, number];
  by: readonly [number] | readonly [number, number, number];
}

/** What to know about a corner to colour it. */
interface Corner {
  part: Part;
  /** How far along the part, 0 to 1; and round it from the top, radians. */
  t: number;
  round: number;
}

interface Made {
  at: Array<number>;
  index: Array<number>;
  joints: Array<number>;
  weights: Array<number>;
  corners: Array<Corner>;
}

const between = (
  a: number,
  b: number,
  c: number,
  d: number,
  t: number,
): number =>
  0.5 *
  (2 * b +
    (c - a) * t +
    (2 * a - 5 * b + 4 * c - d) * t * t +
    (3 * b - a - 3 * c + d) * t * t * t);

function loft(
  out: Made,
  part: Part,
  rings: ReadonlyArray<Ring>,
  around: number,
  fine: number,
  side = new THREE.Vector3(1, 0, 0),
): void {
  const spans = (rings.length - 1) * fine;
  const first = out.at.length / 3;
  const pick = (t: number, of: (r: Ring) => number): number => {
    const u = t * (rings.length - 1);
    const k = Math.min(rings.length - 2, Math.floor(u));
    const g = (n: number): number =>
      of(rings[Math.min(rings.length - 1, Math.max(0, n))]);
    return between(g(k - 1), g(k), g(k + 1), g(k + 2), u - k);
  };
  const middle = (t: number): THREE.Vector3 =>
    new THREE.Vector3(
      pick(t, r => r.at[0]),
      pick(t, r => r.at[1]),
      pick(t, r => r.at[2]),
    );
  const across = new THREE.Vector3();
  const up = new THREE.Vector3();
  const add = (p: THREE.Vector3, t: number, round: number): void => {
    out.at.push(p.x, p.y, p.z);
    out.corners.push({part, t, round});
    // Two rings may each have two joints of their own: four in all.
    const u = t * (rings.length - 1);
    const k = Math.min(rings.length - 2, Math.floor(u));
    const joints = [0, 0, 0, 0];
    const weights = [0, 0, 0, 0];
    [rings[k], rings[k + 1]].forEach(({by}, n) => {
      const share = n ? u - k : 1 - u + k;
      const second = by[2] ?? 0;
      joints[n * 2] = by[0];
      weights[n * 2] = share * (1 - second);
      joints[n * 2 + 1] = by[1] ?? 0;
      weights[n * 2 + 1] = share * second;
    });
    out.joints.push(...joints);
    out.weights.push(...weights);
  };
  for (let j = 0; j <= spans; j++) {
    const t = j / spans;
    const m = middle(t);
    const way = middle(Math.min(1, t + 0.01))
      .sub(middle(Math.max(0, t - 0.01)))
      .normalize();
    across.copy(side).addScaledVector(way, -side.dot(way)).normalize();
    up.crossVectors(way, across);
    const rs = Math.max(
      0.001,
      pick(t, r => r.r[0]),
    );
    const ru = Math.max(
      0.001,
      pick(t, r => r.r[1]),
    );
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      add(
        m
          .clone()
          .addScaledVector(across, Math.sin(a) * rs)
          .addScaledVector(up, Math.cos(a) * ru),
        t,
        a,
      );
    }
  }
  for (let j = 0; j < spans; j++) {
    for (let i = 0; i < around; i++) {
      const a = first + j * around + i;
      const b = first + j * around + ((i + 1) % around);
      out.index.push(a, a + around, b, b, a + around, b + around);
    }
  }
  for (const end of [0, 1]) {
    add(middle(end), end, 0);
    const tip = out.at.length / 3 - 1;
    const from = first + end * spans * around;
    for (let i = 0; i < around; i++) {
      const a = from + i;
      const b = from + ((i + 1) % around);
      out.index.push(tip, ...(end ? [b, a] : [a, b]));
    }
  }
}

/** The line of the top of the neck, from the withers to between the ears. */
const CREST: ReadonlyArray<readonly [number, number, number]> = [
  [1.385, 0.3, 0],
  [1.46, 0.42, 1],
  [1.6, 0.56, 1],
  [1.755, 0.71, 2],
  [1.86, 0.85, 2],
  [1.9, 0.95, 3],
];

function make(): Made {
  const out: Made = {at: [], index: [], joints: [], weights: [], corners: []};
  loft(
    out,
    "trunk",
    [
      {at: [0, 1.17, -0.79], r: [0.03, 0.05], by: [0]},
      {at: [0, 1.14, -0.765], r: [0.13, 0.17], by: [0]},
      {at: [0, 1.125, -0.65], r: [0.225, 0.245], by: [0]},
      {at: [0, 1.125, -0.45], r: [0.258, 0.268], by: [0]},
      {at: [0, 1.105, -0.2], r: [0.248, 0.258], by: [0]},
      {at: [0, 1.065, 0.06], r: [0.268, 0.282], by: [0]},
      {at: [0, 1.07, 0.3], r: [0.25, 0.305], by: [0]},
      {at: [0, 1.09, 0.5], r: [0.215, 0.27], by: [0]},
      {at: [0, 1.09, 0.63], r: [0.165, 0.2], by: [0]},
      {at: [0, 1.09, 0.7], r: [0.05, 0.07], by: [0]},
    ],
    36,
    6,
  );
  loft(
    out,
    "neck",
    [
      {at: [0, 1.08, 0.28], r: [0.15, 0.22], by: [0]},
      {at: [0, 1.19, 0.44], r: [0.15, 0.245], by: [0, 1, 0.5]},
      {at: [0, 1.33, 0.59], r: [0.122, 0.205], by: [1]},
      {at: [0, 1.48, 0.73], r: [0.097, 0.165], by: [1, 2, 0.5]},
      {at: [0, 1.64, 0.85], r: [0.083, 0.135], by: [2]},
      {at: [0, 1.755, 0.93], r: [0.076, 0.11], by: [2, 3, 0.6]},
      {at: [0, 1.81, 0.97], r: [0.05, 0.06], by: [3]},
    ],
    28,
    6,
  );
  const H = 3;
  loft(
    out,
    "head",
    [
      {at: [0, 1.81, 0.9], r: [0.03, 0.035], by: [H]},
      {at: [0, 1.79, 0.93], r: [0.07, 0.085], by: [H]},
      {at: [0, 1.72, 1.0], r: [0.1, 0.142], by: [H]},
      {at: [0, 1.645, 1.075], r: [0.096, 0.138], by: [H]},
      {at: [0, 1.565, 1.165], r: [0.071, 0.104], by: [H]},
      {at: [0, 1.475, 1.255], r: [0.06, 0.084], by: [H]},
      {at: [0, 1.405, 1.325], r: [0.066, 0.083], by: [H]},
      {at: [0, 1.365, 1.365], r: [0.06, 0.07], by: [H]},
      {at: [0, 1.348, 1.382], r: [0.022, 0.026], by: [H]},
    ],
    28,
    6,
  );
  for (const s of [1, -1]) {
    loft(
      out,
      "ear",
      [
        {at: [s * 0.045, 1.85, 0.945], r: [0.026, 0.02], by: [H]},
        {at: [s * 0.052, 1.905, 0.94], r: [0.032, 0.018], by: [H]},
        {at: [s * 0.056, 1.965, 0.945], r: [0.022, 0.012], by: [H]},
        {at: [s * 0.053, 2.01, 0.958], r: [0.003, 0.003], by: [H]},
      ],
      10,
      3,
    );
    const eye = (
      part: Part,
      at: readonly [number, number, number],
      r: number,
      long: number,
    ): void =>
      loft(
        out,
        part,
        [-1, -0.75, 0, 0.75, 1].map(k => ({
          at: [at[0], at[1] - k * long * 0.7, at[2] + k * long * 0.7] as const,
          r: [r * Math.sqrt(1 - k * k), r * Math.sqrt(1 - k * k)] as const,
          by: [H] as const,
        })),
        10,
        2,
      );
    eye("eye", [s * 0.086, 1.73, 1.05], 0.027, 0.034);
    eye("dark", [s * 0.047, 1.432, 1.385], 0.014, 0.02);

    const L = s > 0 ? LEFT : RIGHT;
    const [shoulder, knee, fetlock, hip, stifle, hock, pastern] = [
      L,
      L + 1,
      L + 2,
      L + 3,
      L + 4,
      L + 5,
      L + 6,
    ];
    loft(
      out,
      "leg",
      [
        {at: [s * 0.08, 1.2, 0.42], r: [0.05, 0.1], by: [0]},
        {
          at: [s * 0.112, 1.06, 0.46],
          r: [0.094, 0.165],
          by: [0, shoulder, 0.4],
        },
        {at: [s * 0.142, 0.9, 0.475], r: [0.082, 0.125], by: [shoulder]},
        {at: [s * 0.146, 0.74, 0.465], r: [0.064, 0.085], by: [shoulder]},
        {at: [s * 0.142, 0.59, 0.46], r: [0.048, 0.056], by: [shoulder]},
        {
          at: [s * 0.14, 0.5, 0.465],
          r: [0.049, 0.055],
          by: [shoulder, knee, 0.5],
        },
        {at: [s * 0.14, 0.42, 0.458], r: [0.036, 0.042], by: [knee]},
        {at: [s * 0.14, 0.3, 0.454], r: [0.031, 0.038], by: [knee]},
        {
          at: [s * 0.14, 0.175, 0.455],
          r: [0.038, 0.045],
          by: [knee, fetlock, 0.5],
        },
        {at: [s * 0.14, 0.11, 0.482], r: [0.034, 0.038], by: [fetlock]},
        {at: [s * 0.14, 0.074, 0.5], r: [0.05, 0.054], by: [fetlock]},
        {at: [s * 0.14, 0.0, 0.52], r: [0.063, 0.07], by: [fetlock]},
      ],
      16,
      4,
    );
    loft(
      out,
      "leg",
      [
        {at: [s * 0.1, 1.26, -0.5], r: [0.07, 0.13], by: [0]},
        {at: [s * 0.135, 1.1, -0.48], r: [0.12, 0.23], by: [0, hip, 0.4]},
        {at: [s * 0.15, 0.92, -0.47], r: [0.112, 0.205], by: [hip]},
        {
          at: [s * 0.15, 0.78, -0.49],
          r: [0.086, 0.145],
          by: [hip, stifle, 0.5],
        },
        {at: [s * 0.148, 0.66, -0.57], r: [0.055, 0.082], by: [stifle]},
        {
          at: [s * 0.145, 0.55, -0.645],
          r: [0.047, 0.066],
          by: [stifle, hock, 0.5],
        },
        {at: [s * 0.145, 0.45, -0.65], r: [0.038, 0.05], by: [hock]},
        {at: [s * 0.145, 0.31, -0.645], r: [0.033, 0.041], by: [hock]},
        {
          at: [s * 0.145, 0.185, -0.64],
          r: [0.04, 0.047],
          by: [hock, pastern, 0.5],
        },
        {at: [s * 0.145, 0.115, -0.612], r: [0.035, 0.039], by: [pastern]},
        {at: [s * 0.145, 0.074, -0.595], r: [0.05, 0.054], by: [pastern]},
        {at: [s * 0.145, 0.0, -0.575], r: [0.062, 0.069], by: [pastern]},
      ],
      16,
      4,
    );
  }

  // The mane, lock by lock down the right side of the neck.
  const along = new THREE.Vector3(0, 0.7, 0.7);
  const locks = 17;
  for (let k = 0; k < locks; k++) {
    const u = (k / (locks - 1)) * (CREST.length - 1.001);
    const n = Math.floor(u);
    const f = u - n;
    const [y0, z0, b0] = CREST[n];
    const [y1, z1, b1] = CREST[n + 1];
    const y = y0 + (y1 - y0) * f;
    const z = z0 + (z1 - z0) * f;
    const by = b0 === b1 ? ([b0] as const) : ([b0, b1, f] as const);
    const long = 0.2 + 0.05 * Math.sin(k * 2.4) + 0.05 * Math.sin((u / 5) * 3);
    const wide = 0.044;
    loft(
      out,
      "hair",
      [
        {at: [0.022, y - 0.045, z + 0.02], r: [wide, 0.014], by},
        {at: [0.008, y + 0.012, z], r: [wide, 0.022], by},
        {at: [-0.045, y - 0.012, z - 0.004], r: [wide, 0.02], by},
        {at: [-0.1, y - long * 0.45, z + 0.012], r: [wide, 0.017], by},
        {at: [-0.13, y - long * 0.8, z + 0.02], r: [wide * 0.8, 0.013], by},
        {at: [-0.135, y - long * 1.1, z + 0.02], r: [0.006, 0.004], by},
      ],
      8,
      2,
      along,
    );
  }
  // What falls down between its ears.
  for (const s of [-1, 0, 1]) {
    loft(
      out,
      "hair",
      [
        {at: [s * 0.012, 1.86, 0.92], r: [0.02, 0.012], by: [H]},
        {at: [s * 0.02, 1.885, 0.98], r: [0.026, 0.014], by: [H]},
        {at: [s * 0.03, 1.835, 1.06], r: [0.024, 0.012], by: [H]},
        {at: [s * 0.034, 1.75, 1.12], r: [0.004, 0.004], by: [H]},
      ],
      8,
      3,
    );
  }
  for (const [x, long, thick] of [
    [0, 1, 1],
    [0.035, 0.86, 0.7],
    [-0.035, 0.9, 0.7],
  ]) {
    loft(
      out,
      "hair",
      [
        {at: [x * 0.3, 1.3, -0.72], r: [0.03 * thick, 0.03], by: [0]},
        {at: [x * 0.5, 1.27, -0.82], r: [0.042 * thick, 0.036], by: [4]},
        {at: [x, 1.12, -0.885], r: [0.062 * thick, 0.05], by: [4]},
        {at: [x, 0.9, -0.9], r: [0.078 * thick, 0.058], by: [4, 5, 0.6]},
        {
          at: [x, 0.9 - 0.27 * long, -0.892],
          r: [0.07 * thick, 0.05],
          by: [5],
        },
        {
          at: [x, 0.9 - 0.5 * long, -0.885],
          r: [0.006, 0.006],
          by: [5],
        },
      ],
      12,
      5,
    );
  }
  return out;
}

/** What one looks like. */
export interface Coat {
  body: number;
  mane: number;
  /** Colour of the legs from the knees down, if it is another. */
  legs?: number;
  /** White to so many metres up each leg: front left, front right, back
   *  left, back right. */
  socks?: readonly [number, number, number, number];
  /** Half the width of the white down its face, metres. */
  blaze?: number;
  /** White in big patches all over, or in little rings. */
  patches?: boolean;
  dapples?: boolean;
}

let made: Made | null = null;

/** Smooth blotches, between about -1 and 1, the same each time. */
const blotch = (x: number, y: number, z: number): number =>
  (Math.sin(x * 5.1 + y * 3.3 + 1.7) +
    Math.sin(y * 6.7 - z * 4.1 + 0.6) +
    Math.sin(z * 5.3 + x * 2.9 + 4.2) +
    Math.sin((x + y + z) * 4.7 + 2.2)) /
  2.6;

/** One horse's shape. The corners are shared by them all, but for colour. */
export function horseShape(
  coat: Coat,
  like?: THREE.BufferGeometry,
): THREE.BufferGeometry {
  made ??= make();
  const m = made;
  const g = new THREE.BufferGeometry();
  if (like) {
    for (const name of ["position", "normal", "skinIndex", "skinWeight"]) {
      g.setAttribute(name, like.attributes[name]);
    }
    g.setIndex(like.index);
  } else {
    g.setAttribute("position", new THREE.Float32BufferAttribute(m.at, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(m.joints, 4));
    g.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(m.weights, 4),
    );
    g.setIndex(m.index);
    g.computeVertexNormals();
  }
  const body = new THREE.Color(coat.body);
  const mane = new THREE.Color(coat.mane);
  const legs = new THREE.Color(coat.legs ?? coat.body);
  const white = new THREE.Color(0xf1ede4);
  const skin = new THREE.Color(0x3a3432);
  const hoof = new THREE.Color(0x3d362f);
  const black = new THREE.Color(0x0b0908);
  const c = new THREE.Color();
  const colours = new Float32Array(m.corners.length * 3);
  const smooth = THREE.MathUtils.smoothstep;
  m.corners.forEach(({part, t, round}, k) => {
    const [x, y, z] = m.at.slice(k * 3, k * 3 + 3);
    c.copy(body);
    const top = Math.cos(round);
    if (part === "eye") {
      c.copy(black);
    } else if (part === "dark") {
      c.copy(skin).multiplyScalar(0.5);
    } else if (part === "hair") {
      // Strands, as light and dark.
      const strand = 0.86 + 0.24 * Math.sin(round * 5 + x * 60 + z * 90);
      c.copy(mane).multiplyScalar(strand);
    } else {
      if (coat.dapples && part !== "head") {
        const ring = blotch(x * 4.6, y * 4.6, z * 4.6);
        c.lerp(white, 0.42 * smooth(ring, 0.1, 0.8));
      }
      // Darker along the back, paler under the belly.
      c.multiplyScalar(1 - 0.1 * Math.max(0, top) * (part === "leg" ? 0 : 1));
      if (part === "trunk" && top < 0) {
        c.lerp(white, 0.12 * -top);
      }
      if (part === "leg") {
        c.lerp(legs, 1 - smooth(y, 0.42, 0.68));
      }
      if (
        coat.patches &&
        part !== "ear" &&
        blotch(x * 0.8 + 0.7, y * 0.9, z) > 0.1
      ) {
        c.copy(white);
      }
      if (part === "ear") {
        c.lerp(mane, 0.5 * smooth(t, 0.55, 1));
      }
      if (part === "head") {
        const wide = coat.blaze ?? 0;
        c.lerp(skin, 0.75 * smooth(t, 0.78, 0.98));
        if (wide > 0 && top > 0.25 && t > 0.2) {
          const at = wide * (1 + 0.35 * Math.sin(t * 9));
          c.lerp(white, 1 - smooth(Math.abs(x), at * 0.75, at));
        }
      }
      if (part === "leg") {
        const sock = coat.socks?.[(z > 0 ? 0 : 2) + (x > 0 ? 0 : 1)] ?? 0;
        if (y < sock + 0.012 * Math.sin(round * 3)) {
          c.copy(white);
        }
        if (y < 0.078) {
          c.copy(hoof);
        }
      }
    }
    c.toArray(colours, k * 3);
  });
  g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0.2), 1.9);
  return g;
}
