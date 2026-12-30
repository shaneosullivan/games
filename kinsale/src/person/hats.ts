import * as THREE from "three";
import {Edge, headAt} from "./head";
import {CLOTHES, Kit, Look} from "./look";
import {Colour, ball, join, paint, sheet} from "./shapes";

// What goes on their head to ride a horse: a helmet, with or without silks on
// it, or a cowboy hat. Each is made round the middle of the head.

export interface Hat {
  shape: THREE.BufferGeometry;
  /** Where it comes down to, for the hair to be pressed down under it. */
  edge: Edge;
}

const {smoothstep, lerp} = THREE.MathUtils;
const way = new THREE.Vector3();

/** A place so far out from the head, a way round and a way up from it. */
function onHead(
  round: number,
  up: number,
  out: number,
): [number, number, number] {
  way.set(
    Math.sin(round) * Math.cos(up),
    Math.sin(up),
    Math.cos(round) * Math.cos(up),
  );
  way.multiplyScalar(headAt(way) + out);
  return [way.x, way.y, way.z];
}

/** Over the forehead, just clear of the ears, and down at the back. */
const HELMET: Edge = round => {
  const r = Math.abs(round);
  return lerp(
    lerp(0.46, 0.3, smoothstep(r, 0.6, 1.3)),
    -0.22,
    smoothstep(r, 1.75, 2.5),
  );
};
const THICK = 0.034;

/** Something flat sticking out from the edge of a hat: so far at each part of
 *  the way round, and so much higher or lower by the end of it. */
const brim = (
  root: (round: number) => readonly [number, number, number],
  reach: (round: number) => number,
  rise: (round: number, s: number) => number,
  colour: THREE.Color,
  thick = 0.007,
): THREE.BufferGeometry =>
  sheet(
    (round, t) => {
      // Out along the top of it, and back underneath.
      const s = 1 - Math.abs(1 - t * 2);
      const [x, y, z] = root(round);
      const out = reach(round) * s;
      const under = t > 0.5 ? thick * Math.min(1, (1 - s) * 6) : 0;
      return [
        x + Math.sin(round) * out,
        y + rise(round, s) - under,
        z + Math.cos(round) * out,
      ];
    },
    colour,
    72,
    16,
  );

/** From one side to the other, under the chin. */
function strap(colour: THREE.Color): THREE.BufferGeometry {
  const side: Array<readonly [number, number]> = [
    [1.32, 0.34],
    [1.24, -0.1],
    [1.12, -0.55],
    [0.85, -0.95],
    [0.4, -1.2],
  ];
  const points = [
    ...side.map(([round, up]) => onHead(round, up, 0.003)),
    onHead(0, -1.26, 0.003),
    ...side.map(([round, up]) => onHead(-round, up, 0.003)).reverse(),
  ].map(p => new THREE.Vector3(...p));
  const g = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points),
    40,
    0.007,
    6,
  );
  g.deleteAttribute("uv");
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let k = 0; k < col.length; k += 3) {
    colour.toArray(col, k);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

function helmet(
  colour: Colour,
  peak: THREE.Color,
  long: number,
  more: Array<THREE.BufferGeometry> = [],
): Hat {
  const shape = join([
    sheet(
      (round, t) => {
        // The last of it turns in under the edge.
        const down = Math.min(1, t / 0.94);
        const up = lerp(Math.PI / 2, HELMET(round), down);
        return onHead(round, up, t > 0.95 ? -0.004 : THICK);
      },
      colour,
      72,
      34,
    ),
    brim(
      round => onHead(round, HELMET(round) + 0.03, THICK - 0.008),
      round => 0.006 + long * Math.sqrt(smoothstep(Math.cos(round), 0.42, 0.9)),
      (_, s) => -0.022 * s * s,
      peak,
    ),
    strap(paint(0x23262f)),
    ...more,
  ]);
  return {shape, edge: HELMET};
}

/** Their own colour, with a dark band over the top from front to back. */
function plain(look: Look): Hat {
  const colour = paint(CLOTHES[look.top]);
  const pale = colour.r + colour.g + colour.b > 2;
  const dark = paint(pale ? 0x2b74e0 : 0x23262f);
  return helmet(
    (t, round) => {
      const x = Math.sin(round) * Math.sin(t * 1.4);
      return Math.abs(x) < 0.2 || t > 0.9 ? dark : colour;
    },
    dark,
    0.06,
  );
}

/** Navy velvet, with a silver stripe and a button on the top. */
function velvet(): Hat {
  const navy = paint(0x1a2547);
  const silver = paint(0xc9ced8);
  return helmet(
    (t, round) => {
      const x = Math.sin(round) * Math.sin(t * 1.4);
      return Math.abs(x) < 0.1 && Math.cos(round) > 0 ? silver : navy;
    },
    navy,
    0.07,
    [ball(0, 0.186 + THICK, 0, [0.014, 0.009, 0.014], silver, 10)],
  );
}

/** A jockey's cap: quartered, with a bobble, and goggles pushed up on it. */
function silks(): Hat {
  const purple = paint(0x6a2fc4);
  const yellow = paint(0xffd23a);
  const black = paint(0x17181d);
  const glass = paint(0x5f7f9c);
  const goggles: Array<THREE.BufferGeometry> = [
    // The elastic, all the way round.
    sheet(
      (round, t) => {
        const up = HELMET(round) + lerp(0.34, 0.2, t);
        return onHead(round, up, THICK + 0.006 * Math.sin(t * Math.PI));
      },
      black,
      72,
      6,
    ),
  ];
  for (const s of [-1, 1]) {
    const [x, y, z] = onHead(s * 0.36, 0.74, THICK + 0.006);
    for (const [size, deep, colour] of [
      [1, 0, black],
      [0.78, 0.007, glass],
    ] as const) {
      goggles.push(
        ball(0, 0, 0, [0.05 * size, 0.034 * size, 0.017], colour, 16)
          .rotateX(-0.72)
          .rotateY(s * 0.36)
          .translate(x + s * deep * 0.3, y + deep * 0.7, z + deep * 0.7),
      );
    }
  }
  return helmet(
    (_, round) => (Math.sin(round * 4 + 0.001) > 0 ? purple : yellow),
    purple,
    0.075,
    [
      ball(0, 0.19 + THICK + 0.018, 0, [0.036, 0.034, 0.036], yellow, 14),
      ...goggles,
    ],
  );
}

/** Tall, pinched in at the front and creased along the top, with the brim
 *  turned up at both sides. */
function stetson(): Hat {
  const felt = paint(0xb98a55);
  const band = paint(0x5b3416);
  const gold = paint(0xf0c04a);
  const edge: Edge = round => lerp(0.42, 0.2, (1 - Math.cos(round)) / 2);
  const root = (round: number): [number, number, number] =>
    onHead(round, edge(round), 0.012);
  const high = 0.285;
  return {
    edge,
    shape: join([
      sheet(
        (round, t) => {
          const [x, y, z] = root(round);
          // Across the top of it, and then down the sides.
          const lid = Math.min(1, t / 0.4);
          const side = Math.max(0, (t - 0.4) / 0.6);
          const wide = t < 0.4 ? 0.84 * lid : lerp(0.84, 1, side ** 0.7);
          const front = smoothstep(Math.cos(round), 0.2, 1);
          const pinch =
            1 - 0.16 * front * (1 - side) * Math.abs(Math.sin(round * 2));
          const px = x * wide * pinch;
          const pz = z * wide;
          const crease = 0.05 * Math.exp(-((px / 0.05) ** 2)) * (1 - side) ** 3;
          const round2 = 0.022 * lid ** 6 * (1 - side) ** 6;
          const slope = 0.02 * (pz / 0.17);
          return [
            px,
            lerp(high - slope, y, side) - crease * (1 - lid ** 8) - round2,
            pz,
          ];
        },
        t => (t > 0.84 ? band : felt),
        72,
        40,
      ),
      brim(
        root,
        round => 0.125 + 0.025 * Math.cos(round * 2),
        (round, s) =>
          s * s * (0.1 * Math.sin(round) ** 4 - 0.035 * Math.cos(round) ** 2),
        felt,
        0.009,
      ),
      ball(...onHead(1.25, 0.46, 0.024), [0.012, 0.014, 0.014], gold, 8),
    ]),
  };
}

export function hatOf(kit: Kit, look: Look): Hat {
  switch (kit) {
    case "western":
      return stetson();
    case "jumping":
      return velvet();
    case "racing":
      return silks();
    default:
      return plain(look);
  }
}
