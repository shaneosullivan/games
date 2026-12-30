import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {CAT} from "../config";
import {rng} from "../render/builder";

// What the stable cat is made of: ginger and white, with long fur. Each part is
// about the joint it turns on, y up and z the way it faces, metres.

type Dye = (p: THREE.Vector3, n: THREE.Vector3) => THREE.Color;
/** Where the middle of it is, and half as wide and as deep as it is there. */
type Slice = readonly [
  x: number,
  y: number,
  z: number,
  wide: number,
  deep: number,
];

const col = (hex: number): THREE.Color => new THREE.Color(hex);
const GINGER = col(CAT.ginger);
const DEEP = col(CAT.stripe);
const WHITE = col(CAT.white);
const CREAM = col(CAT.cream);
const PINK = col(CAT.pink);
const random = rng(915);

/** Ginger, with the faintest of stripes across it. */
const ginger = (along: number): THREE.Color =>
  GINGER.clone().lerp(DEEP, 0.35 + 0.35 * Math.sin(along * 95));

function painted(
  at: Array<THREE.Vector3>,
  normals: Array<THREE.Vector3>,
  colours: Array<THREE.Color>,
): THREE.BufferGeometry {
  // Every piece twice, once each way about. A hair is seen from both sides, and
  // told to draw both three turns the light round on the back of it, which had
  // half of them dark.
  for (let k = 0, n = at.length; k < n; k += 3) {
    for (const c of [k, k + 2, k + 1]) {
      at.push(at[c]);
      normals.push(normals[c]);
      colours.push(colours[c]);
    }
  }
  const g = new THREE.BufferGeometry();
  const flat = (v: Array<THREE.Vector3>): Float32Array =>
    new Float32Array(v.flatMap(({x, y, z}) => [x, y, z]));
  g.setAttribute("position", new THREE.BufferAttribute(flat(at), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(flat(normals), 3));
  g.setAttribute(
    "color",
    new THREE.BufferAttribute(
      new Float32Array(colours.flatMap(c => [c.r, c.g, c.b])),
      3,
    ),
  );
  return g;
}

/** A rounded thing through some slices, laid along z or stood along y, with
 *  so many hairs on it, this long, that lie the way of `comb`. */
function furry(
  slices: ReadonlyArray<Slice>,
  upright: boolean,
  dye: Dye,
  hairs: number,
  long: number,
  comb: THREE.Vector3,
  /** Where there are to be none. */
  bald: (p: THREE.Vector3) => boolean = () => false,
): THREE.BufferGeometry {
  const around = 14;
  const spots = slices.map(([x, y, z, wide, deep]) =>
    Array.from({length: around}, (_, i) => {
      const a = (i / around) * Math.PI * 2;
      const [u, v] = [Math.cos(a) * wide, Math.sin(a) * deep];
      return upright
        ? new THREE.Vector3(x + u, y, z + v)
        : new THREE.Vector3(x + u, y + v, z);
    }),
  );
  const out = slices.map(([x, y, z], k) =>
    spots[k].map(p =>
      p
        .clone()
        .sub(new THREE.Vector3(x, y, z))
        .normalize(),
    ),
  );
  const at: Array<THREE.Vector3> = [];
  const normals: Array<THREE.Vector3> = [];
  const colours: Array<THREE.Color> = [];
  const corner = (p: THREE.Vector3, n: THREE.Vector3): void => {
    at.push(p);
    normals.push(n);
    colours.push(dye(p, n));
  };
  for (let k = 0; k + 1 < slices.length; k++) {
    for (let i = 0; i < around; i++) {
      const j = (i + 1) % around;
      for (const [a, b] of [
        [k, i],
        [k, j],
        [k + 1, j],
        [k, i],
        [k + 1, j],
        [k + 1, i],
      ]) {
        corner(spots[a][b], out[a][b]);
      }
    }
  }
  for (let h = 0; h < hairs; h++) {
    const k = Math.floor(random() * (slices.length - 1));
    const i = Math.floor(random() * around);
    const j = (i + 1) % around;
    const [s, t] = [random(), random()];
    const mix = (v: Array<Array<THREE.Vector3>>): THREE.Vector3 =>
      v[k][i]
        .clone()
        .lerp(v[k][j], s)
        .lerp(v[k + 1][i].clone().lerp(v[k + 1][j], s), t);
    const p = mix(spots);
    if (bald(p)) {
      continue;
    }
    const n = mix(out).normalize();
    const way = n
      .clone()
      .multiplyScalar(0.28)
      .add(comb)
      .add(
        new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5)
          // Hair is never all one way.
          .multiplyScalar(0.5),
      )
      .normalize();
    const side = way.clone().cross(n).normalize().multiplyScalar(0.0034);
    const tip = p.clone().addScaledVector(way, long * (0.6 + random() * 0.7));
    const c = dye(p, n).multiplyScalar(0.92 + random() * 0.18);
    at.push(p.clone().add(side), p.clone().sub(side), tip);
    normals.push(n, n, n);
    colours.push(c, c, c);
  }
  return painted(at, normals, colours);
}

/** A smooth thing of one colour: an eye, a nose. */
function bead(
  size: readonly [number, number, number],
  at: readonly [number, number, number],
  colour: THREE.Color,
): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 12, 9)
    .scale(...size)
    .translate(...at)
    .toNonIndexed();
  g.deleteAttribute("uv");
  const n = g.getAttribute("position").count;
  g.setAttribute(
    "color",
    new THREE.BufferAttribute(
      new Float32Array(
        Array.from({length: n}, () => [colour.r, colour.g, colour.b]).flat(),
      ),
      3,
    ),
  );
  return g;
}

/** A thin three-cornered piece, for ears and whiskers. */
function flap(
  corners: ReadonlyArray<readonly [number, number, number]>,
  colour: THREE.Color,
  facing: THREE.Vector3,
): THREE.BufferGeometry {
  return painted(
    corners.map(c => new THREE.Vector3(...c)),
    corners.map(() => facing),
    corners.map(() => colour),
  );
}

const BACK = new THREE.Vector3(0, -0.12, -0.9);
const DOWN = new THREE.Vector3(0, -0.9, 0);

function body(): THREE.BufferGeometry {
  return furry(
    [
      [0, 0.01, -0.235, 0.02, 0.02],
      [0, 0.005, -0.21, 0.066, 0.068],
      [0, 0, -0.14, 0.088, 0.092],
      [0, -0.005, -0.04, 0.09, 0.098],
      [0, 0, 0.07, 0.083, 0.094],
      [0, 0.012, 0.15, 0.077, 0.088],
      [0, 0.035, 0.21, 0.064, 0.072],
      [0, 0.06, 0.255, 0.052, 0.057],
      [0, 0.076, 0.288, 0.04, 0.046],
      [0, 0.084, 0.305, 0.012, 0.012],
    ],
    false,
    (p, n) => {
      // White underneath and all up the chest and one side of the neck.
      const edge = 0.02 * Math.sin(p.z * 40) + 0.012 * Math.sin(p.z * 97);
      const chest = p.z > 0.12 ? (p.z - 0.12) * 4.5 : 0;
      return n.y < -0.28 + edge * 6 + chest
        ? WHITE.clone()
        : ginger(p.z + p.y * 0.3);
    },
    3000,
    0.04,
    BACK,
  );
}

function head(): THREE.BufferGeometry {
  const face = furry(
    [
      [0, 0, -0.056, 0.012, 0.012],
      [0, 0.002, -0.045, 0.045, 0.042],
      [0, 0.004, -0.01, 0.066, 0.059],
      [0, 0.002, 0.02, 0.064, 0.056],
      [0, -0.004, 0.045, 0.049, 0.043],
      [0, -0.01, 0.061, 0.031, 0.026],
      [0, -0.012, 0.07, 0.012, 0.01],
    ],
    false,
    p => {
      // White from the chin to between the eyes, and ginger over the top.
      const blaze = 0.012 + Math.max(0, 0.012 - p.y) * 1.7;
      const white = Math.abs(p.x) < blaze && p.z > 0.012;
      return white || p.y < -0.024 ? WHITE.clone() : ginger(p.x * 1.3 + 0.01);
    },
    900,
    0.016,
    new THREE.Vector3(0, 0, -0.9),
    p => Math.hypot(Math.abs(p.x) - 0.029, p.y - 0.013) < 0.021 && p.z > 0.02,
  );
  const parts = [
    face,
    bead([0.019, 0.014, 0.016], [0.014, -0.02, 0.06], WHITE),
    bead([0.019, 0.014, 0.016], [-0.014, -0.02, 0.06], WHITE),
    bead([0.014, 0.009, 0.012], [0, -0.034, 0.052], WHITE),
    bead([0.0075, 0.005, 0.005], [0, -0.008, 0.075], PINK),
  ];
  for (const s of [-1, 1]) {
    const out = new THREE.Vector3(s * 0.3, 0.3, 0.9).normalize();
    const tip = [s * 0.057, 0.108, -0.006] as const;
    const [near, far, behind] = [
      [s * 0.016, 0.055, 0.004],
      [s * 0.063, 0.034, -0.004],
      [s * 0.043, 0.045, -0.03],
    ] as const;
    parts.push(
      flap([near, behind, tip], GINGER, new THREE.Vector3(-s * 0.5, 0.4, -0.7)),
      flap([far, behind, tip], GINGER, new THREE.Vector3(s * 0.8, 0.3, -0.5)),
      flap([near, far, tip], GINGER, out),
      flap(
        [
          [s * 0.025, 0.053, 0.004],
          [s * 0.056, 0.041, 0.001],
          [s * 0.055, 0.094, -0.002],
        ],
        PINK,
        out,
      ),
    );
    for (const up of [-0.35, 0, 0.35]) {
      parts.push(
        flap(
          [
            [s * 0.024, -0.017 + up * 0.01, 0.066],
            [s * 0.024, -0.0185 + up * 0.01, 0.066],
            [s * 0.115, -0.02 + up * 0.075, 0.045],
          ],
          WHITE,
          new THREE.Vector3(0, 0.6, 0.8),
        ),
      );
    }
  }
  return mergeGeometries(parts);
}

/** Its eyes, open or shut. */
function eyes(open: boolean): THREE.BufferGeometry {
  return mergeGeometries(
    [-1, 1].flatMap(s =>
      open
        ? [
            // A dark rim, the green, and the black in it.
            bead(
              [0.0155, 0.014, 0.008],
              [s * 0.029, 0.013, 0.0475],
              col(0x4a2c1a),
            ),
            bead(
              [0.013, 0.0118, 0.008],
              [s * 0.0293, 0.013, 0.0495],
              col(0xa9b544),
            ),
            bead(
              [0.0058, 0.0098, 0.005],
              [s * 0.0296, 0.013, 0.0542],
              col(0x0c0b0a),
            ),
            bead(
              [0.002, 0.002, 0.002],
              [s * 0.0296 + 0.003, 0.018, 0.0588],
              WHITE,
            ),
          ]
        : [
            bead(
              [0.0145, 0.0028, 0.006],
              [s * 0.029, 0.008, 0.0515],
              col(0x6d3f22),
            ),
          ],
    ),
  );
}

/** The top or the bottom half of a leg; white from the ankle, as if it had
 *  socks on. */
function leg(hind: boolean, lower: boolean): THREE.BufferGeometry {
  const {top, foot} = CAT.legs[hind ? "hind" : "front"];
  const k = hind && !lower ? 1.5 : 1;
  const slices: Array<Slice> = lower
    ? [
        [0, 0.012, 0, 0.022, 0.022],
        [0, -foot * 0.45, 0, 0.02, 0.021],
        [0, -foot * 0.75, 0.004, 0.021, 0.025],
        [0, -foot * 0.92, 0.012, 0.025, 0.035],
        [0, -foot, 0.013, 0.021, 0.031],
        [0, -foot - 0.001, 0.013, 0.002, 0.002],
      ]
    : [
        [0, 0.05, 0, 0.01, 0.014],
        [0, 0.03, 0, 0.026 * k, 0.034 * k],
        [0, -top * 0.4, 0, 0.026 * k, 0.034 * k],
        [0, -top, 0, 0.022, 0.024],
        [0, -top - 0.014, 0, 0.008, 0.008],
      ];
  return furry(
    slices,
    true,
    p =>
      lower && p.y < -foot * (hind ? 0.55 : 0.42)
        ? WHITE.clone()
        : ginger(p.y * 0.8 + 0.02),
    lower ? 200 : 480,
    lower ? 0.014 : 0.028,
    DOWN,
  );
}

/** One joint of the tail, out behind it: a great brush of cream. */
function brush(k: number): THREE.BufferGeometry {
  const {joints, long} = CAT.tail;
  const thick = (t: number): number =>
    0.013 + 0.017 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88));
  const slices = [0, 0.5, 1].map((t): Slice => {
    const r = k + t >= joints ? 0.004 : thick((k + t) / joints);
    return [0, 0, -t * long, r, r];
  });
  return furry(
    slices,
    false,
    p =>
      ginger(p.z).lerp(
        CREAM,
        THREE.MathUtils.clamp((k - p.z / long) / 2.2, 0.15, 1),
      ),
    480,
    0.062,
    new THREE.Vector3(0, 0, -1.1),
  );
}

export const catShape = {body, head, eyes, leg, brush};
