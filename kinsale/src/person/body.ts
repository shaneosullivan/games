import * as THREE from "three";
import type {Wear} from "./gloves";
import {Attire, attireOf} from "./attire";
import {BODIES, Look, SKINS} from "./look";
import type {Kit} from "./look";
import {Colour, ball, join, paint, tube} from "./shapes";

// Everything below the neck, a piece for each part that moves. Each is made
// round the joint it turns about, hanging straight down from it. Where two
// meet they are the same thickness and both round, so a bent knee has no gap.

/** Where the joints are on somebody of middling height, metres. */
export const BONES = {
  hip: 0.74,
  /** Half the way between the tops of the legs, and between the arms. */
  hips: 0.072,
  shoulders: 0.158,
  /** How much further out the arms are on a man. */
  broader: 0.017,
  /** From the hips up to the arms, and to the middle of the head. */
  chest: 0.325,
  head: 0.62,
  thigh: 0.34,
  shin: 0.32,
  /** Ankle to sole. */
  foot: 0.08,
  upperArm: 0.225,
};

export interface Body {
  pelvis: THREE.BufferGeometry;
  torso: THREE.BufferGeometry;
  upperArm: [THREE.BufferGeometry, THREE.BufferGeometry];
  forearm: [THREE.BufferGeometry, THREE.BufferGeometry];
  thigh: [THREE.BufferGeometry, THREE.BufferGeometry];
  shin: THREE.BufferGeometry;
  foot: THREE.BufferGeometry;
  /** What the driver in the cockpit has on their arms: see gloves.ts. */
  wear: Wear;
}

/** For each of a pair: the first is on the +x side, which is their left. */
const both = <T>(make: (side: number) => T): [T, T] => [make(1), make(-1)];

/** The shaft of a boot, up the shin from the ankle. */
const bootOf = ({colour, cuff, top}: NonNullable<Attire["boot"]>) =>
  tube(
    [
      {y: top - 0.012, rx: 0.045, rz: 0.048},
      {y: top, rx: 0.06, rz: 0.063},
      {y: top - 0.04, z: -0.003, rx: 0.058, rz: 0.062},
      {y: -0.2, z: -0.004, rx: 0.052, rz: 0.056},
      {y: -0.3, rx: 0.046, rz: 0.052},
      {y: -0.335, rx: 0.044, rz: 0.054},
    ],
    t => (t < 0.38 ? cuff : colour),
    22,
  );

export function bodyOf(look: Look, kit: Kit | null = null): Body {
  const skin = paint(SKINS[look.skin]);
  const worn = attireOf(look, kit);
  const {bottom, shoe, stripe, sole, kind, boot} = worn;
  const hand = worn.glove ?? skin;
  const sock = paint(0xf4f4f2);
  const male = BODIES[look.body] === "Male";
  // Broad at the shoulder and straight down from there, or in at the waist.
  const [neck, slope, shoulder, ribs, waist, belt, hem] = male
    ? [0.054, 0.12, 0.17, 0.168, 0.15, 0.147, 0.152]
    : [0.046, 0.112, 0.152, 0.152, 0.125, 0.146, 0.163];

  const torso = join([
    tube(
      [
        {y: 0.455, z: -0.004, rx: 0.052, rz: 0.052},
        {y: 0.415, z: -0.004, rx: 0.068, rz: 0.066},
        {y: 0.385, z: -0.004, rx: slope, rz: 0.082},
        {y: 0.335, z: 0, rx: shoulder, rz: 0.1},
        {y: 0.24, z: 0.006, rx: ribs, rz: 0.108},
        {y: 0.12, z: 0.002, rx: waist, rz: 0.097},
        {y: 0.02, z: 0, rx: belt, rz: 0.11},
        {y: -0.07, z: 0, rx: hem, rz: 0.125},
        {y: -0.085, z: 0, rx: hem - 0.008, rz: 0.117},
      ],
      worn.jacket,
      // Fine enough that the edges of the band are lines and not steps.
      48,
      22,
    ),
    // Neck, and the zip or whatever else is down the front.
    tube(
      [
        {y: 0.53, z: 0.004, rx: 0.05, rz: 0.05},
        {y: 0.47, z: 0, rx: neck, rz: neck},
        {y: 0.4, z: -0.004, rx: 0.05, rz: 0.05},
      ],
      skin,
    ),
    ...worn.front(),
    ...(worn.zip
      ? [
          tube(
            [
              {y: 0.448, z: 0.049, rx: 0.005, rz: 0.004},
              {y: 0.415, z: 0.062, rx: 0.005, rz: 0.005},
              {y: 0.385, z: 0.078, rx: 0.005, rz: 0.005},
              {y: 0.335, z: 0.1, rx: 0.005, rz: 0.005},
              {y: 0.24, z: 0.114, rx: 0.005, rz: 0.005},
              {y: 0.12, z: 0.099, rx: 0.005, rz: 0.005},
              {y: 0.02, z: 0.11, rx: 0.005, rz: 0.005},
              {y: -0.07, z: 0.125, rx: 0.005, rz: 0.005},
            ],
            worn.zip,
            8,
          ),
        ]
      : []),
  ]);

  const hips = [
    tube(
      [
        {y: 0.03, rx: 0.1, rz: 0.07},
        {y: -0.02, rx: 0.132, rz: 0.098},
        {y: -0.06, rx: 0.138, rz: 0.104},
        {y: -0.11, rx: 0.07, rz: 0.07},
      ],
      bottom,
      24,
    ),
  ];
  if (kind === "Skirt") {
    hips.push(
      tube(
        [
          {y: 0.02, rx: 0.138, rz: 0.108},
          {y: -0.06, rx: 0.17, rz: 0.142},
          {y: -0.17, rx: 0.205, rz: 0.182},
          {y: -0.235, rx: 0.225, rz: 0.205},
          {y: -0.225, rx: 0.2, rz: 0.18},
          {y: -0.1, rx: 0.1, rz: 0.1},
        ],
        (t, round) =>
          t > 0.62 && t < 0.72
            ? stripe
            : // Pleats, as light and dark.
              bottom
                .clone()
                .multiplyScalar(Math.sin(round * 16) > 0 ? 1 : 0.78),
        64,
        6,
        64,
      ),
    );
  }

  const {sleeve} = worn;
  const upperArm = both(side =>
    tube(
      [
        {x: -side * 0.012, y: 0.05, rx: 0.02, rz: 0.026},
        {x: -side * 0.004, y: 0.032, rx: 0.048, rz: 0.054},
        {y: -0.01, rx: 0.057, rz: 0.06},
        {y: -0.1, rx: 0.05, rz: 0.052},
        {y: -BONES.upperArm, rx: 0.045, rz: 0.046},
        {y: -BONES.upperArm - 0.036, rx: 0.026, rz: 0.028},
      ],
      side > 0
        ? sleeve(1)
        : (t, round) => sleeve(-1)(t, round > Math.PI ? round - 6.2832 : round),
      24,
    ),
  );
  const forearm = both(side => {
    const fingers = [-1.5, -0.5, 0.5, 1.5].map(n =>
      tube(
        [
          {x: 0, y: -0.262, z: n * 0.0165, rx: 0.0105, rz: 0.0105},
          {x: -side * 0.003, y: -0.29, z: n * 0.0172, rx: 0.0102, rz: 0.0102},
          {x: -side * 0.012, y: -0.314, z: n * 0.0168, rx: 0.0095, rz: 0.0095},
          {x: -side * 0.018, y: -0.324, z: n * 0.0165, rx: 0.003, rz: 0.003},
        ],
        hand,
        8,
        3,
      ),
    );
    return join([
      tube(
        [
          {y: 0.034, rx: 0.028, rz: 0.03},
          {y: 0, rx: 0.045, rz: 0.046},
          {y: -0.1, rx: 0.042, rz: 0.044},
          {y: -0.182, rx: 0.036, rz: 0.038},
          {y: -0.205, rx: 0.036, rz: 0.038},
          {y: -0.208, rx: 0.028, rz: 0.03},
        ],
        t => (t > 0.72 ? worn.cuff : worn.lower),
        20,
      ),
      tube(
        [
          {y: -0.2, rx: 0.022, rz: 0.026},
          {y: -0.222, rx: 0.021, rz: 0.031},
          {y: -0.25, rx: 0.021, rz: 0.038},
          {y: -0.272, rx: 0.014, rz: 0.034},
        ],
        hand,
        14,
      ),
      tube(
        [
          {y: -0.215, z: 0.022, rx: 0.012, rz: 0.012},
          {x: -side * 0.004, y: -0.245, z: 0.044, rx: 0.0125, rz: 0.012},
          {x: -side * 0.008, y: -0.272, z: 0.05, rx: 0.01, rz: 0.01},
          {x: -side * 0.009, y: -0.28, z: 0.05, rx: 0.003, rz: 0.003},
        ],
        hand,
        8,
        4,
      ),
      ...fingers,
    ]);
  });

  const long = kind === "Trousers";
  const seam =
    (side: number): Colour =>
    (_, round) => {
      const r = round > Math.PI ? round - Math.PI * 2 : round;
      return Math.abs(r - side * 1.57) < 0.24 ? stripe : bottom;
    };
  const thigh = both(side => {
    const leg = tube(
      [
        {y: 0.03, rx: 0.036, rz: 0.045},
        {y: -0.02, rx: 0.062, rz: 0.075},
        {y: -0.12, rx: 0.068, rz: 0.073},
        {y: -0.26, rx: 0.055, rz: 0.058},
        {y: -BONES.thigh, rx: 0.052, rz: 0.055},
        {y: -BONES.thigh - 0.04, rx: 0.03, rz: 0.034},
      ],
      long ? seam(side) : skin,
      24,
    );
    if (long) {
      return leg;
    }
    // Under a skirt too, down to its hem and of the same colour: they climb,
    // swim and fly.
    const to = 0.235;
    return join([
      leg,
      tube(
        [
          {y: 0.01, rx: 0.03, rz: 0.04},
          {y: -0.03, rx: 0.062, rz: 0.08},
          {y: -to * 0.6, rx: 0.08, rz: 0.088},
          {y: -to, rx: 0.083, rz: 0.09},
          {y: -to + 0.004, rx: 0.072, rz: 0.078},
          {y: -to * 0.8, rx: 0.05, rz: 0.055},
        ],
        kind === "Skirt" ? bottom : seam(side),
        24,
      ),
    ]);
  });
  // Tucked into a boot they are no wider than a leg.
  const loose = long && !boot;
  const shin = join([
    tube(
      [
        {y: 0.04, rx: 0.03, rz: 0.034},
        {y: 0, rx: 0.052, rz: 0.055},
        {y: -0.1, z: -0.007, rx: 0.049, rz: 0.055},
        {
          y: -0.22,
          z: -0.003,
          rx: loose ? 0.046 : 0.037,
          rz: loose ? 0.049 : 0.04,
        },
        {y: -0.285, rx: loose ? 0.047 : 0.033, rz: loose ? 0.05 : 0.035},
        {y: -0.29, rx: 0.028, rz: 0.03},
      ],
      long ? bottom : skin,
      20,
    ),
    tube(
      [
        {y: -0.262, rx: long ? 0.034 : 0.037, rz: long ? 0.036 : 0.04},
        {y: -0.272, rx: long ? 0.035 : 0.039, rz: long ? 0.037 : 0.042},
        {y: -0.32, rx: 0.036, rz: 0.04},
        {y: -0.35, rx: 0.03, rz: 0.034},
      ],
      sock,
      18,
    ),
    ...(boot ? [bootOf(boot)] : []),
  ]);
  // A shoe is a tube too, from heel to toe, laid on its side.
  const lying = (g: THREE.BufferGeometry): THREE.BufferGeometry =>
    g.rotateX(-Math.PI / 2);
  const foot = join([
    lying(
      tube(
        [
          {y: 0.088, z: -0.036, rx: 0.012, rz: 0.018},
          {y: 0.074, z: -0.025, rx: 0.038, rz: 0.038},
          {y: 0.025, z: -0.013, rx: 0.045, rz: 0.053},
          {y: -0.045, z: -0.03, rx: 0.05, rz: 0.042},
          {y: -0.115, z: -0.042, rx: 0.052, rz: 0.031},
          {y: -0.158, z: -0.046, rx: 0.036, rz: 0.023},
          {y: -0.17, z: -0.05, rx: 0.01, rz: 0.01},
        ],
        shoe,
        22,
      ),
    ),
    lying(
      tube(
        [
          {y: 0.094, z: -0.068, rx: 0.014, rz: 0.009},
          {y: 0.08, z: -0.068, rx: 0.04, rz: 0.0125},
          {y: 0.02, z: -0.068, rx: 0.047, rz: 0.0125},
          {y: -0.09, z: -0.068, rx: 0.056, rz: 0.0125},
          {y: -0.155, z: -0.067, rx: 0.042, rz: 0.0125},
          {y: -0.178, z: -0.066, rx: 0.012, rz: 0.009},
        ],
        sole,
        22,
      ),
    ),
    // Laces.
    ...(boot ? [] : [0, 1, 2]).map(k =>
      ball(
        0,
        0.018 - k * 0.012,
        0.032 + k * 0.024,
        [0.027, 0.0045, 0.006],
        sole,
        8,
      ),
    ),
  ]);

  return {
    pelvis: join(hips),
    torso,
    upperArm,
    forearm,
    thigh,
    shin,
    foot,
    wear: {skin, cloth: worn.lower, cuff: worn.cuff},
  };
}
