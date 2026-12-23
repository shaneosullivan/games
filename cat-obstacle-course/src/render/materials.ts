import * as THREE from "three";

/**
 * What things are made of.
 *
 * Every piece says which of these it is, as a number carried on its vertices,
 * and one shader turns that into grain, weave or shine. That is what lets a
 * whole roomful — bed, brass knobs, blankets and all — be one draw call and
 * still be made of different stuff.
 */
export const STUFF = {
  paint: 0,
  wood: 1,
  cloth: 2,
  gloss: 3,
  metal: 4,
  plaster: 5,
  tile: 6,
  wool: 7,
} as const;
export type Stuff = keyof typeof STUFF;

export const PALETTE = {
  ink: 0x2b1d16,
  cream: 0xf6e7cc,
  pink: 0xe98a9a,
  gold: 0xf2b52c,

  wood: 0xa9693a,
  woodDark: 0x6f4225,
  woodLight: 0xcf9a62,
  white: 0xf3eee4,
  grey: 0xb9bec6,
  greyDark: 0x565c66,
  red: 0xc93a30,
  orange: 0xe07722,
  yellow: 0xefbb32,
  green: 0x4f9f48,
  greenDark: 0x2f7239,
  teal: 0x22908c,
  blue: 0x2f6fbd,
  purple: 0x7d56b5,
  water: 0x3fb2df,
} as const;

/** Some colours are only ever one thing, so nobody has to say so. */
const ALWAYS = new Map<number, Stuff>([
  [PALETTE.wood, "wood"],
  [PALETTE.woodDark, "wood"],
  [PALETTE.woodLight, "wood"],
  [PALETTE.grey, "metal"],
  [PALETTE.greyDark, "metal"],
  [PALETTE.gold, "metal"],
]);

let seed = 0;

/**
 * Paints a geometry one colour and marks what it is made of. Indexed too, if it
 * was not: mergeGeometries refuses a mix, three's own shapes are a mix, and
 * without sharing corners there are three times as many to work out.
 */
export function paint(
  source: THREE.BufferGeometry,
  colour: number,
  stuff: Stuff = "paint",
  /** Has flat sides, for grain to lie along. */
  sides = false,
): THREE.BufferGeometry {
  const geo = source;
  const c = new THREE.Color(colour);
  const count = geo.attributes.position.count;
  if (!geo.index) {
    geo.setIndex(Array.from({length: count}, (_, i) => i));
  }
  geo.computeBoundingBox();
  const size = geo.boundingBox!.getSize(new THREE.Vector3());
  // Grain runs along the longest side, as a carpenter would cut it.
  const along =
    size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
  // A number of its own for each piece, so no two planks match.
  seed = (seed * 16807 + 11) % 2147483647;
  const own = (seed % 997) / 997;
  const kind = STUFF[ALWAYS.get(colour) ?? stuff];
  const colours = new Float32Array(count * 3);
  const made = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    c.toArray(colours, i * 3);
    // Under a half, so it still rounds to the kind.
    made[i * 3] = kind + (sides ? 0.25 : 0);
    made[i * 3 + 1] = along;
    made[i * 3 + 2] = own;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  geo.setAttribute("made", new THREE.BufferAttribute(made, 3));
  return geo;
}

const NOISE = /* glsl */ `
float sHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1130, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float sNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x),
        mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x),
        mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
// Turns a height into a tilt of the surface, from how it changes between
// neighbouring pixels.
vec3 sTilt(vec3 eye, vec3 n, float h, float facing) {
  vec3 dx = dFdx(eye);
  vec3 dy = dFdy(eye);
  vec3 r1 = cross(dy, n);
  vec3 r2 = cross(n, dx);
  float det = dot(dx, r1) * facing;
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}`;

/** The one material nearly everything in the house is drawn with. */
export function surface(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({vertexColors: true});
  texture(mat);
  return mat;
}

/** Adds the stuff to a material, on top of anything already done to it. */
export function texture(mat: THREE.MeshStandardMaterial): void {
  const before = mat.onBeforeCompile;
  mat.userData = {plain: "kit", first: before};
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 made;\nvarying vec3 vMade;\nvarying vec3 vOwn;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvMade = made;\nvOwn = position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vMade;\nvarying vec3 vOwn;\n${NOISE}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         int stuff = int(vMade.x + 0.5);
         float own = vMade.z;
         // Detail finer than a pixel only shimmers: it bows out with distance.
         float px = length(fwidth(vOwn));
         float close = 1.0 - smoothstep(0.012, 0.05, px);
         float rough = 0.5;
         float metal = 0.0;
         float bump = 0.0;
         if (stuff == 1) {
           vec3 g = vMade.y < 0.5 ? vOwn.xyz : vMade.y < 1.5 ? vOwn.yxz : vOwn.zyx;
           g += own * 37.0;
           float warp = sNoise(g * vec3(0.55, 1.7, 1.7)) * 3.2;
           float ring = 0.5 + 0.5 * sin((g.y + g.z) * 13.0 + warp * 5.0);
           float fine = sNoise(g * vec3(3.0, 58.0, 58.0));
           diffuseColor.rgb *= 0.82 + own * 0.22 + ring * 0.13;
           diffuseColor.rgb *= 1.0 - 0.24 * close * fine * fine;
           rough = 0.42 + 0.16 * fine;
           bump = fine * 0.0016 * close;
         } else if (stuff == 2) {
           vec3 w = vOwn * 72.0;
           float weave = sin(w.x + w.y * 0.5) * sin(w.z + w.y);
           float soft = sNoise(vOwn * 4.5 + own * 9.0);
           diffuseColor.rgb *= 0.88 + 0.18 * soft + 0.09 * weave * close;
           rough = 0.96;
           bump = weave * 0.0022 * close + soft * 0.02;
         } else if (stuff == 3) {
           rough = 0.16;
         } else if (stuff == 4) {
           rough = 0.24 + 0.1 * sNoise(vOwn * vec3(5.0, 90.0, 5.0)) * close;
           metal = 1.0;
         } else if (stuff == 5) {
           float dab = sNoise(vOwn * 13.0) * 0.6 + sNoise(vOwn * 34.0) * 0.4 * close;
           diffuseColor.rgb *= 0.965 + 0.06 * dab;
           rough = 0.9;
           bump = dab * 0.006;
         } else if (stuff == 6) {
           float cloud = sNoise(vOwn * 1.6 + own * 21.0);
           diffuseColor.rgb *= 0.9 + 0.08 * cloud + 0.05 * own;
           rough = 0.13 + 0.12 * cloud;
           bump = cloud * 0.004;
         } else if (stuff == 7) {
           float fluff = sNoise(vOwn * 42.0);
           float twist = sNoise(vOwn * vec3(17.0, 23.0, 19.0));
           diffuseColor.rgb *= 0.74 + 0.22 * fluff * close + 0.2 * twist;
           rough = 1.0;
           bump = (fluff * close + twist) * 0.012;
         } else {
           float brush = sNoise(vOwn * 7.0 + own * 5.0);
           diffuseColor.rgb *= 0.97 + 0.05 * brush;
           rough = 0.44 + 0.1 * brush;
         }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor = rough;",
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "float metalnessFactor = metal;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
         if (bump != 0.0) {
           normal = sTilt(-vViewPosition, normal, bump, faceDirection);
         }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `// Cloth and wool catch the light along their edges.
         if (stuff == 2 || stuff == 7) {
           float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
           outgoingLight += diffuseColor.rgb * edge * edge * edge * 0.3;
         }
         #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `${key}+stuff`;
}

/** Clear, moving, and bright where the light gathers on the bottom. */
export function waterMaterial(time: {value: number}): THREE.Material {
  const mat = new THREE.MeshStandardMaterial({
    color: PALETTE.water,
    transparent: true,
    opacity: 0.4,
    // Or it would hide what is under it from anything drawn after.
    depthWrite: false,
    roughness: 0.06,
    envMapIntensity: 1.3,
  });
  mat.userData = {plain: "water", wet: time};
  mat.onBeforeCompile = shader => {
    shader.uniforms.wet = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWet;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWet = (modelMatrix * vec4(position, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vWet;
         uniform float wet;
         ${NOISE}
         float ripple(vec2 p) {
           return sNoise(vec3(p * 1.5 + wet * 0.35, wet * 0.5))
             + 0.5 * sNoise(vec3(p * 3.7 - wet * 0.5, wet * 0.7 + 5.0));
         }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        "normal = sTilt(-vViewPosition, normal, ripple(vWet.xz) * 0.09, 1.0);",
      )
      .replace(
        "#include <opaque_fragment>",
        `// The net of bright lines sunlight makes on the floor of a pool: thin
         // places where two slow wobbles are near enough the same.
         float a = sNoise(vec3(vWet.xz * 1.9, wet * 0.55));
         float b = sNoise(vec3(vWet.xz * 1.9 + 17.0, wet * 0.55 + 9.0));
         float net = pow(1.0 - abs(a - b), 14.0);
         outgoingLight += vec3(0.75, 0.95, 1.0) * net * 0.28;
         diffuseColor.a = mix(diffuseColor.a, 0.92, net * 0.3);
         #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => "water";
  return mat;
}
