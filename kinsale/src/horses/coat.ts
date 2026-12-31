import * as THREE from "three";
import {Dressing, dress} from "../render/lit";

// What colour a horse is. The model says of each corner what it is and how far
// up or down the horse, and the rest is worked out here for every pixel, so a
// white sock has a clean edge however few corners the leg has.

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
  /** A pale nose with dark nostrils, and pale hooves. */
  mealy?: boolean;
  /** A unicorn: rainbow hair and golden hooves, and a horn and wings,
   *  which are in wings.ts. */
  magic?: boolean;
}

const VERTEX_PARS = /* glsl */ `
  attribute vec4 about;
  attribute vec4 where;
  varying vec4 vAbout;
  varying vec4 vWhere;
  varying vec3 vRest;`;

// Where it is on a horse that is stood still, or the patches would slide about.
const VERTEX = "vAbout = about; vWhere = where; vRest = position;";

const PARS = /* glsl */ `
  varying vec4 vAbout;
  varying vec4 vWhere;
  varying vec3 vRest;
  uniform vec3 coatBody;
  uniform vec3 coatMane;
  uniform vec3 coatLegs;
  uniform vec4 coatSocks;
  uniform vec4 coatMarks;
  uniform float coatMagic;
  // Red at nought, and round to violet at 1.
  vec3 coatRainbow(float t) {
    vec3 c = clamp(abs(mod(t * 5.1 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    return c * c * vec3(0.95, 0.72, 0.95) + 0.012;
  }
  float coatHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float coatNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(coatHash(i), coatHash(i + vec3(1, 0, 0)), f.x),
          mix(coatHash(i + vec3(0, 1, 0)), coatHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(coatHash(i + vec3(0, 0, 1)), coatHash(i + vec3(1, 0, 1)), f.x),
          mix(coatHash(i + vec3(0, 1, 1)), coatHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }`;

const COLOUR = /* glsl */ `
  float isHair = step(0.25, vAbout.x) * step(vAbout.x, 0.75);
  float isEye = step(0.75, vAbout.x);
  float isHoof = 0.0;
  {
    vec3 white = vec3(0.86, 0.83, 0.76), c;
    // Hairs are too fine to see from any way off, and would only twinkle.
    float close = 1.0 - smoothstep(0.004, 0.012, length(fwidth(vRest)));
    float high = vWhere.x * 2.0;
    if (isHair > 0.5) {
      float strand = mix(0.5, coatNoise(vRest * vec3(210.0, 9.0, 210.0)), close);
      c = coatMane * (0.62 + 0.5 * vWhere.x + 0.7 * (strand - 0.5));
      if (coatMagic > 0.5) {
        // From its ears down its neck, and from the top of its tail to the end.
        float down = vRest.z > 0.0 ? (1.88 - vRest.y) / 0.58 : (1.32 - vRest.y) / 0.95;
        down += 0.07 * (coatNoise(vRest * vec3(60.0, 5.0, 60.0)) - 0.5);
        c = coatRainbow(clamp(down, 0.0, 1.0)) * (0.8 + 0.6 * (strand - 0.5));
      }
    } else if (isEye > 0.5) {
      c = vec3(0.012, 0.007, 0.005);
    } else {
      c = coatBody;
      if (coatMarks.z > 0.5) {
        // Paler spots, with a dark net between them.
        float spots = coatNoise(vRest * 21.0);
        float body = smoothstep(0.55, 0.8, high) * (1.0 - smoothstep(1.35, 1.6, high));
        c = mix(c, white, 0.5 * smoothstep(0.42, 0.72, spots) * body);
      }
      // Darker along its back, and paler under its belly.
      c *= mix(1.12, 0.86, smoothstep(0.8, 1.42, high));
      c *= 0.94 + 0.12 * coatNoise(vRest * 7.0);
      c = mix(c, coatLegs, 1.0 - smoothstep(0.4, 0.66, high + 0.05 * coatNoise(vRest * 30.0)));
      if (coatMarks.y > 0.5) {
        float patch_ = coatNoise(vRest * vec3(3.1, 3.3, 3.5) + 5.3) + 0.05 * coatNoise(vRest * 40.0);
        c = mix(c, white, smoothstep(0.51, 0.53, patch_));
      }
      // Its muzzle and round its eyes have hardly any hair.
      c = mix(c, vec3(0.032, 0.026, 0.026), vAbout.y * 0.92);
      if (coatMarks.w > 0.5) {
        float nose = smoothstep(0.66, 0.8, vWhere.z) * (1.0 - smoothstep(0.87, 0.97, vWhere.z));
        c = mix(c, vec3(0.3, 0.2, 0.12), 0.75 * nose * (1.0 - 0.6 * vAbout.y));
      }
      if (coatMarks.x > 0.0) {
        float down = vWhere.z;
        float wide = coatMarks.x * (1.0 + 0.4 * sin(down * 9.0)) + 0.004 * coatNoise(vRest * 90.0);
        float on = (1.0 - smoothstep(wide * 0.86, wide, abs(vRest.x))) * smoothstep(0.12, 0.3, vWhere.w);
        c = mix(c, white, on * smoothstep(0.1, 0.16, down) * (1.0 - smoothstep(0.9, 0.97, down)));
      }
      vec2 side = vRest.z > 0.0 ? coatSocks.xy : coatSocks.zw;
      float sock = vRest.x > 0.0 ? side.x : side.y;
      float edge = sock + 0.03 * (coatNoise(vRest * vec3(60.0, 25.0, 60.0)) - 0.5);
      c = mix(c, white, sock > 0.0 ? 1.0 - smoothstep(edge - 0.008, edge + 0.008, high) : 0.0);
      // The lie of the hair.
      float fur = coatNoise(vRest * vec3(260.0, 60.0, 110.0));
      c *= 1.0 + 0.16 * (fur - 0.5) * close;
      float line = max(fwidth(vAbout.w), 0.002);
      isHoof = smoothstep(0.5 - line, 0.5 + line, vAbout.w);
      vec3 horn = mix(vec3(0.06, 0.05, 0.042), vec3(0.34, 0.27, 0.19), max(step(0.001, sock) * 0.6, coatMarks.w));
      // Gold on a unicorn, as its horn is.
      horn = mix(horn, vec3(0.93, 0.6, 0.12), coatMagic);
      c = mix(c, horn * (0.85 + 0.3 * coatNoise(vRest * vec3(9.0, 190.0, 9.0))), isHoof);
    }
    diffuseColor.rgb = c * mix(0.42, 1.0, vAbout.z);
  }`;

const ROUGH = /* glsl */ `
  roughnessFactor = mix(mix(0.56, 0.5, isHair), mix(0.62, 0.24, coatMagic), isHoof);
  roughnessFactor = mix(roughnessFactor, 0.06, isEye);`;

/** What to draw one with. `town` is whether it is out in the town, with its
 *  light and weather, or on a button. */
export function coated(coat: Coat, town: boolean): THREE.MeshStandardMaterial {
  const {body, mane, legs = body, socks = [0, 0, 0, 0]} = coat;
  const d: Dressing = {
    uniforms: {
      coatBody: {value: new THREE.Color(body)},
      coatMane: {value: new THREE.Color(mane)},
      coatLegs: {value: new THREE.Color(legs)},
      coatMagic: {value: coat.magic ? 1 : 0},
      coatSocks: {value: new THREE.Vector4(...socks)},
      coatMarks: {
        value: new THREE.Vector4(
          coat.blaze ?? 0,
          coat.patches ? 1 : 0,
          coat.dapples ? 1 : 0,
          coat.mealy ? 1 : 0,
        ),
      },
    },
    vertexPars: VERTEX_PARS,
    vertex: VERTEX,
    fragmentPars: PARS,
    colour: COLOUR,
    rough: ROUGH,
  };
  const made = new THREE.MeshStandardMaterial();
  if (town) {
    made.defines = {...made.defines, NO_FIGURE: ""};
    return dress(made, d);
  }
  made.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, d.uniforms);
    const add = (s: string, chunk: string, code: string): string =>
      s.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
    shader.vertexShader = add(
      add(shader.vertexShader, "common", VERTEX_PARS),
      "begin_vertex",
      VERTEX,
    );
    shader.fragmentShader = add(
      add(add(shader.fragmentShader, "common", PARS), "color_fragment", COLOUR),
      "roughnessmap_fragment",
      ROUGH,
    );
  };
  made.customProgramCacheKey = () => "coat";
  return made;
}
