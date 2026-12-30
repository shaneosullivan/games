import * as THREE from "three";
import {BOTTOMS, CLOTHES, Kit, Look} from "./look";
import {Colour, ball, paint, tube} from "./shapes";

// What they have on, for person/body.ts to make: the clothes that were chosen
// for them, or one of the outfits there are to ride in.

export interface Attire {
  kind: (typeof BOTTOMS)[number];
  bottom: THREE.Color;
  shoe: THREE.Color;
  /** Down the outside of each leg. */
  stripe: THREE.Color;
  sole: THREE.Color;
  /** From the collar to the hem. */
  jacket: Colour;
  zip: THREE.Color | null;
  /** The top half of each arm, 1 for their left and -1 for their right; the
   *  bottom half of both; and what that ends in. */
  sleeve(side: number): (t: number, round: number) => THREE.Color;
  lower: THREE.Color;
  cuff: THREE.Color;
  glove: THREE.Color | null;
  /** How far up the shin it comes, below the knee, and a band round the top. */
  boot: {colour: THREE.Color; cuff: THREE.Color; top: number} | null;
  /** Whatever else is on the front of them. */
  front(): Array<THREE.BufferGeometry>;
}

/** Radians from straight ahead, whichever side. */
const off = (round: number): number =>
  Math.abs(round > Math.PI ? round - Math.PI * 2 : round);

/** Round the neck, over the collar. */
const scarf = (colour: THREE.Color, wide: number): THREE.BufferGeometry =>
  tube(
    [
      {y: 0.478, rx: 0.05, rz: 0.052},
      {y: 0.468, rx: wide * 0.9, rz: wide * 0.92},
      {y: 0.44, z: 0.002, rx: wide, rz: wide * 1.05},
      {y: 0.415, z: 0.004, rx: wide * 1.02, rz: wide * 1.08},
      {y: 0.405, rx: 0.05, rz: 0.055},
    ],
    colour,
    24,
  );

function own(look: Look): Attire {
  const top = paint(CLOTHES[look.top]);
  const bottom = paint(CLOTHES[look.bottomsColour]);
  const shoe = paint(CLOTHES[look.shoes]);
  // White goes with everything, but for white.
  const pale = (c: THREE.Color): boolean => c.r + c.g + c.b > 2;
  const trim = paint(pale(top) ? 0x2b74e0 : 0xf4f4f2);
  const dark = paint(0x23262f);
  return {
    kind: BOTTOMS[look.bottoms],
    bottom,
    shoe,
    stripe: paint(pale(bottom) ? 0x23262f : 0xf4f4f2),
    sole: paint(pale(shoe) ? 0x9aa0ab : 0xf4f4f2),
    jacket: (t, round) => {
      if (t < 0.075) {
        return trim;
      }
      if (t > 0.93) {
        return dark;
      }
      // A band across the chest, a point lower in the middle.
      const dip = 0.035 * Math.cos(round * 2);
      return t > 0.4 + dip && t < 0.5 + dip ? trim : top;
    },
    zip: dark,
    // A stripe down the outside.
    sleeve: side => (_, round) =>
      Math.abs(round - side * 1.57) < 0.3 ? trim : top,
    lower: top,
    cuff: dark,
    glove: null,
    boot: null,
    front: () => [],
  };
}

/** A waistcoat open over a red shirt, a neckerchief, jeans and boots. */
function western(): Attire {
  const shirt = paint(0xc8352c);
  const hide = paint(0x8a5427);
  const edge = paint(0x5b3416);
  const jeans = paint(0x35588f);
  const leather = paint(0x7a4520);
  const gold = paint(0xf0c04a);
  const kerchief = paint(0xf6e7c4);
  return {
    kind: "Trousers",
    bottom: jeans,
    shoe: leather,
    stripe: paint(0x27436f),
    sole: paint(0x33200f),
    jacket: (t, round) => {
      const r = off(round);
      if (t > 0.9) {
        return edge;
      }
      // Wider open toward the bottom.
      const open = 0.36 + 0.25 * t;
      return t < 0.12 || r < open ? shirt : r < open + 0.16 ? edge : hide;
    },
    zip: null,
    sleeve: () => () => shirt,
    lower: shirt,
    cuff: edge,
    glove: null,
    boot: {colour: leather, cuff: paint(0xa8652f), top: -0.09},
    front: () => [
      scarf(kerchief, 0.077),
      // The point of it, down in front.
      tube(
        [
          {y: 0.425, z: 0.07, rx: 0.062, rz: 0.012},
          {y: 0.375, z: 0.092, rx: 0.045, rz: 0.012},
          {y: 0.32, z: 0.11, rx: 0.006, rz: 0.006},
        ],
        kerchief,
        14,
      ),
      // Shirt buttons, a belt buckle, and a sheriff's badge.
      ...[0.27, 0.19, 0.11].map(y =>
        ball(
          0,
          y,
          0.099 + 0.05 * (y - 0.1),
          [0.008, 0.008, 0.006],
          kerchief,
          8,
        ),
      ),
      ball(0, -0.062, 0.122, [0.034, 0.024, 0.009], gold, 14),
      ball(0.092, 0.295, 0.088, [0.02, 0.02, 0.008], gold, 5),
    ],
  };
}

/** A navy jacket with gold buttons, a white stock, breeches and long boots. */
function jumping(): Attire {
  const navy = paint(0x1f2f5c);
  const white = paint(0xf4f4f2);
  const gold = paint(0xf0c04a);
  const black = paint(0x17181d);
  return {
    kind: "Trousers",
    bottom: white,
    shoe: black,
    stripe: paint(0xe3e1da),
    sole: paint(0x2c2d33),
    // Lapels: open in a V as far down as the first button.
    jacket: (t, round) => {
      const open = 0.62 * (1 - t / 0.42);
      return t < 0.08 || off(round) < open ? white : navy;
    },
    zip: null,
    sleeve: () => () => navy,
    lower: navy,
    cuff: white,
    glove: white,
    boot: {colour: black, cuff: black, top: -0.035},
    front: () => [
      scarf(white, 0.07),
      ball(0, 0.4, 0.078, [0.03, 0.036, 0.02], white, 12),
      ball(0, 0.41, 0.099, [0.008, 0.008, 0.005], gold, 8),
      ...[0.225, 0.15, 0.075].flatMap(y =>
        [-1, 1].map(s =>
          ball(
            s * 0.03,
            y,
            0.1 + 0.05 * Math.abs(y - 0.1),
            [0.011, 0.011, 0.007],
            gold,
            10,
          ),
        ),
      ),
    ],
  };
}

/** Silks, in hoops of two colours, with thin white breeches and light boots. */
function racing(): Attire {
  const purple = paint(0x6a2fc4);
  const yellow = paint(0xffd23a);
  const white = paint(0xf4f4f2);
  const black = paint(0x17181d);
  return {
    kind: "Trousers",
    bottom: white,
    shoe: black,
    stripe: white,
    sole: paint(0x2c2d33),
    jacket: (t, round) => {
      if (t < 0.075) {
        return yellow;
      }
      if (t > 0.93) {
        return white;
      }
      const at = t + 0.03 * Math.cos(round * 2);
      return (at * 4.4) % 1 > 0.5 ? yellow : purple;
    },
    zip: null,
    sleeve: () => t => (t > 0.5 && t < 0.72 ? yellow : purple),
    lower: purple,
    cuff: yellow,
    glove: null,
    boot: {colour: black, cuff: paint(0xa8652f), top: -0.06},
    front: () => [],
  };
}

export function attireOf(look: Look, kit: Kit | null): Attire {
  switch (kit) {
    case "western":
      return western();
    case "jumping":
      return jumping();
    case "racing":
      return racing();
    default:
      return own(look);
  }
}
