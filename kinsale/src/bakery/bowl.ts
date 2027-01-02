import * as THREE from "three";
import {cooks} from "./food";

// Everything to do with the bowl: what there is to go into it, what each of those
// comes in, and how it looks in there as it is stirred.

export const BOWL = [-1.0, 0.03] as const;
export const WIDE = 0.115;
export const DEEP = 0.1;

export type What =
  | "flour"
  | "sugar"
  | "butter"
  | "milk"
  | "berries"
  | "cocoa"
  | "chips"
  | "vanilla"
  | "strawberries"
  | "lemon"
  | "mint"
  | "oats";

export const KINDS: Record<What, {says: string; colour: number; rate: number}> =
  {
    flour: {says: "Flour", colour: 0xfffaf0, rate: 90},
    sugar: {says: "Sugar", colour: 0xffffff, rate: 90},
    butter: {says: "Butter", colour: 0xf6d45c, rate: 7},
    milk: {says: "Milk", colour: 0xfdfdf8, rate: 90},
    berries: {says: "Blueberries", colour: 0x2f3b78, rate: 12},
    cocoa: {says: "Cocoa", colour: 0x5a3218, rate: 90},
    chips: {says: "Chocolate chips", colour: 0x3f2112, rate: 14},
    vanilla: {says: "Vanilla", colour: 0xf0cf7a, rate: 90},
    strawberries: {says: "Strawberries", colour: 0xe0384a, rate: 12},
    lemon: {says: "Lemon", colour: 0xffdf3d, rate: 90},
    mint: {says: "Mint", colour: 0x6fcf9b, rate: 90},
    oats: {says: "Oats", colour: 0xe6d3a4, rate: 80},
  };

/** What is fine enough to be poured, and comes down as powder. */
export const FINE: ReadonlyArray<What> = [
  "flour",
  "sugar",
  "cocoa",
  "oats",
  "vanilla",
  "lemon",
  "mint",
];

/** What stays in it as bits. */
export const BITS: ReadonlyArray<What> = [
  "berries",
  "strawberries",
  "chips",
  "oats",
];

/** Where they stand, round the back of the bowl. */
export const SLOTS = [
  [-1.3, -0.15],
  [-1.15, -0.21],
  [-1.0, -0.22],
  [-0.85, -0.21],
  [-0.7, -0.15],
] as const;

export const turned = (
  rows: ReadonlyArray<readonly [number, number]>,
  how: THREE.MeshStandardMaterialParameters,
  sides = 40,
): THREE.Mesh => {
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(
      rows.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)),
      sides,
    ),
    new THREE.MeshStandardMaterial({
      roughness: 0.4,
      side: THREE.DoubleSide,
      ...how,
    }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

/** What each thing comes in, standing on its foot. */
export function vessel(what: What): THREE.Group {
  const g = new THREE.Group();
  if (what === "milk") {
    g.add(
      turned(
        [
          [0, 0],
          [0.032, 0],
          [0.041, 0.03],
          [0.036, 0.07],
          [0.026, 0.095],
          [0.032, 0.115],
        ],
        {color: 0xdfe9ef, roughness: 0.2},
      ),
    );
    const arm = new THREE.Mesh(
      new THREE.TorusGeometry(0.026, 0.005, 8, 18, Math.PI),
      new THREE.MeshStandardMaterial({color: 0xdfe9ef, roughness: 0.2}),
    );
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-0.034, 0.06, 0);
    g.add(arm);
  } else if (what === "butter") {
    g.add(
      turned(
        [
          [0, 0.0014],
          [0.05, 0.0014],
          [0.056, 0.008],
        ],
        {color: 0xf3efe6},
      ),
    );
    for (let k = 0; k < 4; k++) {
      const pat = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.028, 0.034),
        new THREE.MeshStandardMaterial({color: 0xf6d45c, roughness: 0.45}),
      );
      pat.position.set(-0.027 + k * 0.018, 0.02, 0);
      pat.castShadow = true;
      g.add(pat);
    }
  } else {
    const colour = {
      flour: 0x8fae8b,
      sugar: 0xe7c6a0,
      berries: 0xf0ead8,
      cocoa: 0xd99aa6,
      chips: 0x8fb4c4,
      oats: 0x6f9fb0,
      vanilla: 0x8fb4c4,
      strawberries: 0xf0ead8,
      lemon: 0x7fa6c9,
      mint: 0xe9d3c0,
    }[what];
    g.add(
      turned(
        [
          [0, 0],
          [0.034, 0],
          [0.046, 0.05],
          [0.05, 0.062],
          [0.046, 0.06],
          [0.04, 0.045],
        ],
        {color: colour, roughness: 0.3},
      ),
    );
    const heap = new THREE.Mesh(
      new THREE.SphereGeometry(0.043, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: KINDS[what].colour,
        roughness: 0.9,
      }),
    );
    heap.scale.y = 0.42;
    heap.position.y = 0.05;
    if (BITS.includes(what) && what !== "oats") {
      for (let k = 0; k < 22; k++) {
        const one = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.0085, 2),
          heap.material,
        );
        const a = k * 2.4;
        const r = 0.038 * Math.sqrt(k / 22);
        one.position.set(Math.cos(a) * r, 0.07 - r * 0.35, Math.sin(a) * r);
        g.add(one);
      }
    }
    g.add(heap);
  }
  return g;
}

export type Colour = readonly [number, number, number];
export const glsl = (c: Colour): string =>
  `vec3(${c.map(n => n.toFixed(3)).join()})`;

/** What is in the bowl, from above. Each of these is how much of that is in. */
export const unmixed = () => ({
  mixed: {value: 0},
  turned: {value: 0},
  flour: {value: 0},
  milk: {value: 0},
  butter: {value: 0},
  cocoa: {value: 0},
  banana: {value: 0},
  dots: {value: 0},
});

export const batter = (
  even: Colour,
  dots: Colour,
  uniforms: ReturnType<typeof unmixed>,
  /** It never goes smooth, but to crumbs. */
  crumbly = false,
  /** What gives it its taste, as it goes in. */
  taste: Colour = [0.3, 0.16, 0.08],
): THREE.Material =>
  cooks(
    /* glsl */ `
      vec2 q = vFood - 0.5;
      float r1 = length(q) * 2.0;
      // It all goes round with the spoon, and is wound up further in; but only so
      // far, or it would be finer than can be drawn.
      vec2 whole = mat2(cos(turned), -sin(turned), sin(turned), cos(turned)) * q;
      float w = turned + clamp(turned, -3.0, 3.0) * (1.1 - r1) * 1.7;
      q = mat2(cos(w), -sin(w), sin(w), cos(w)) * q;
      float n = fMany(q * 9.0 + 4.0);
      float m = fMany(q * 7.0 + 11.0);
      vec3 even = ${glsl(even)};
      vec3 raw = vec3(0.985, 0.97, 0.93);
      raw = mix(raw, vec3(0.99, 0.985, 0.97), flour * step(0.5, n));
      raw = mix(raw, vec3(0.92, 0.9, 0.85), milk * smoothstep(0.52, 0.6, m));
      raw = mix(raw, vec3(0.98, 0.8, 0.3), butter * smoothstep(0.6, 0.64, fMany(q * 11.0 + 21.0)));
      raw = mix(raw, vec3(0.95, 0.78, 0.33), banana * smoothstep(0.12, 0.42, fMany(q * 13.0 + 31.0)));
      raw = mix(raw, ${glsl(taste)}, cocoa * smoothstep(0.5, 0.56, fMany(q * 8.0 + 41.0)));
      float streak = smoothstep(0.35, 0.65, n);
      c = mix(mix(raw, even, mixed * streak), even, mixed * mixed);
      c *= 1.0 - 0.13 * (1.0 - mixed) * smoothstep(0.4, 0.7, m);
      c *= 1.0 + 0.07 * mixed * sin(r1 * 20.0 + atan(whole.y, whole.x) * 2.0);
      vec2 cell = floor(whole * 15.0), in1 = fract(whole * 15.0) - 0.5;
      float one = fHash(cell + 2.0);
      float berry = step(one, dots * 0.3) * (1.0 - smoothstep(0.28, 0.36, length(in1)));
      c = mix(c, ${glsl(dots)}, berry);
      ${
        crumbly
          ? `vec2 lump = whole * 34.0;
      float far = 1.0;
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
        vec2 g = floor(lump) + vec2(float(i), float(j));
        vec2 d = g + vec2(fHash(g), fHash(g + 7.7)) - lump;
        far = min(far, length(d) / (0.55 + 0.5 * fHash(g + 3.3)));
      }
      c *= mix(1.0, 1.12 - 0.6 * smoothstep(0.3, 1.0, far), mixed);`
          : ""
      }`,
    uniforms,
    {roughness: 0.45},
  ).material;
