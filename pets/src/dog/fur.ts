import * as THREE from "three";
import {brushwork, PAINT_LIGHT} from "../render/painted";

/**
 * The material that grows hair.
 *
 * The skin is drawn again and again, each copy a little further out and with
 * more of it missing, so that what is left lines up into hairs. Every point
 * carries how long the hair is there, which way it lies and what has been done
 * to it, so a haircut is only a change of numbers.
 *
 * Long hair is not grown from the skin: the first copy is already half way out,
 * solid, and stands for the thick of the coat. Otherwise the layers of a long
 * coat would be so far apart that they looked like shelves.
 */

export interface FurLook {
  uNoise: {value: THREE.Data3DTexture};
  uTime: {value: number};
  uCurl: {value: number};
  uDrape: {value: number};
  uCords: {value: number};
  /** Where the dryer is blowing, and how hard. */
  uWind: {value: THREE.Vector4};
}

export function furLook(): FurLook {
  return {
    uNoise: brushwork,
    uTime: {value: 0},
    uCurl: {value: 0},
    uDrape: {value: 0},
    uCords: {value: 0},
    uWind: {value: new THREE.Vector4()},
  };
}

/** How far out along itself the solid first copy is. Kept in step with the
 *  same sum in the shader: the shape of the dog is worked out from it. */
export const thick = (len: number): number => {
  const t = Math.max(0, Math.min(1, (len - 0.018) / 0.05));
  return t * t * (3 - 2 * t) * 0.62;
};

const VERTEX = /* glsl */ `
  attribute vec3 outward;
  attribute vec3 lie;
  attribute vec2 hair;   // length; puff, or shagginess below nought
  attribute vec4 state;  // wet, soap, dirt, tangle
  attribute vec3 bend;   // how it is leaning, just now
  varying float vShell;
  varying float vTip;
  varying float vLength;
  varying float vLean;
  varying vec3 vRoot;
  varying vec3 vLie;
  varying vec3 vOut;
  varying vec4 vState;
  uniform float uTime;
  uniform float uDrape;
  uniform float uCurl;
  uniform vec4 uWind;
  uniform highp sampler3D uNoise;`;

const GROW = /* glsl */ `
  float len = hair.x;
  float wet = state.x;
  float core = smoothstep(0.018, 0.068, len) * mix(0.62, 0.7, wet);
  float tip = mix(core, 1.0, shell);
  float puff = max(hair.y, 0.0);
  float shag = max(-hair.y, 0.0);
  float hang = clamp(uDrape * (1.0 - 0.4 * puff) + wet * 0.7 + shag * 0.62, 0.0, 1.0);
  vShell = shell;
  vTip = tip;
  vLength = len;
  // Which hair it is goes by where the middle of it is, not the root: hair
  // fans out from something as thin as a tail, and would be as fat as rope.
  vRoot = position + (outward * 0.55 + lie * 0.3 * hang) * len;
  // The strokes it is painted in lean over with it.
  vOut = outward;
  vLie = lie + bend * 2.5;
  vLean = min(1.0, length(bend)) * smoothstep(0.01, 0.05, len);
  vState = state;
  vec3 grown = outward * tip * (1.0 - 0.5 * hang * tip)
      * mix(1.0, 0.5, wet) * (1.0 + 0.25 * puff)
    + lie * tip * tip * (0.25 + 0.8 * hang);
  vec3 mess = textureLod(uNoise, position * 2.3, 0.0).gbg - 0.5;
  mess.z = textureLod(uNoise, position * 2.3 + 0.37, 0.0).g - 0.5;
  // Never been brushed: it goes every way at once, in lumps.
  grown += mess * (state.w + shag * 0.5) * (1.0 - wet * 0.6) * 1.5 * tip;
  // Curls bunch up.
  grown += outward * uCurl * (textureLod(uNoise, position * 3.1, 0.0).g - 0.5) * 0.6 * tip * (1.0 - wet * 0.7);
  vec3 toWind = position - uWind.xyz;
  float gust = uWind.w * exp(-dot(toWind, toWind) * 26.0);
  grown += (sin(uTime * 31.0 + position.zxy * 46.0) * 0.4 + vec3(0.0, 0.2, 0.0)) * gust * tip;
  // Swinging. It leans over and, pulled hard, comes out a bit longer, but it
  // does not go in through the skin.
  float was = length(grown);
  grown += bend * tip * tip;
  grown *= min(1.0, was * (1.0 + 0.5 * min(1.0, length(bend))) / max(length(grown), 0.001));
  grown += outward * max(0.0, 0.16 * tip - dot(grown, outward));
  grown *= len;
  // Soap sits on top of it all in a heap.
  float froth = textureLod(uNoise, position * 2.6 + vec3(0.0, uTime * 0.01, 0.0), 0.0).g;
  grown += outward * smoothstep(0.05, 0.6, state.y) * (0.012 + 0.05 * froth * froth) * (0.35 + 0.65 * shell);
  vec3 transformed = position + grown;
  transformed.y = max(transformed.y, 0.004 + 0.004 * shell);`;

const FRAGMENT = /* glsl */ `
  varying float vShell;
  varying float vTip;
  varying float vLength;
  varying float vLean;
  varying vec3 vRoot;
  varying vec3 vLie;
  varying vec3 vOut;
  varying vec4 vState;
  uniform float uCurl;
  uniform float uCords;
  uniform highp sampler3D uNoise;`;

const PAINT = (shells: boolean): string => /* glsl */ `
  // Dabs of a brush, dragged the way the hair lies: broad ones, and the marks
  // of the bristles in them. Nobody painted every hair.
  vec3 way = normalize(vLie + 1e-5);
  float broad = 0.0;
  float bristle = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = float(i) - 2.0;
    broad += texture(uNoise, (vRoot + way * k * 0.012) * 2.4).r;
    bristle += texture(uNoise, (vRoot + way * k * 0.007) * 5.4).r;
  }
  broad = clamp((broad * 0.2 - 0.5) * 2.3 + 0.52, 0.0, 1.0);
  bristle = clamp((bristle * 0.2 - 0.5) * 2.3 + 0.52, 0.0, 1.0);
  float strand = broad * 0.6 + bristle * 0.4;
  float lock = texture(uNoise, vRoot * 2.1 + vLie * 0.02).g;
  vec3 bend = vec3(texture(uNoise, vRoot * 2.7).g, texture(uNoise, vRoot * 2.7 + 0.31).g, lock) - 0.5;
  // Curls: lines that wander about and never cross.
  float ring = abs(texture(uNoise, vRoot * 2.7 + bend * 0.24).g - 0.5) * 2.0;
  float curly = 1.0 - smoothstep(0.1, 0.9, ring);
  float curls = uCurl * smoothstep(0.02, 0.05, vLength);
  float hairs = mix(strand, curly * 0.66 + strand * 0.3 + 0.08, curls);
  // Ropes, hung side by side all the way round: counted along the side of it,
  // and across the front and back. They wander, and some are fatter.
  vec3 wander = vec3(texture(uNoise, vRoot * 1.6).g, 0.0, texture(uNoise, vRoot * 1.6 + 0.37).g) - 0.5;
  vec3 hung = (vRoot + wander * 0.055) * 78.0;
  float facing = smoothstep(-0.12, 0.12, abs(vOut.x) - abs(vOut.z));
  float rope = mix(abs(sin(hung.x)), abs(sin(hung.z)), step(0.5, facing));
  // Lumpy all down their length, as felt is.
  rope = smoothstep(0.12, 0.72, rope + (broad - 0.5) * 0.3);
  float cords = uCords * smoothstep(0.03, 0.09, vLength) * smoothstep(0.15, 0.5, length(vLie));
  hairs = mix(hairs, rope * 0.85 + bristle * 0.15, cords);
  float wet = vState.x;
  hairs = mix(hairs, strand * 0.45 + lock * 0.55, wet * 0.6);
  float soap = smoothstep(0.03, 0.45, vState.y);
  ${
    shells
      ? `float edge = vShell * 0.84 + 0.06;
         float cover = smoothstep(edge - 0.13, edge + 0.13, hairs);
         float froth = texture(uNoise, vRoot * 5.0).g * 0.6 + texture(uNoise, vRoot * 9.0).b * 0.4;
         cover = mix(cover, smoothstep(vShell * 0.72 - 0.05, vShell * 0.72 + 0.1, froth), soap);
         diffuseColor.a = cover;
         if (diffuseColor.a < 0.06) discard;`
      : ""
  }
  // Mud, in splats.
  float splat = texture(uNoise, vRoot * 1.7 + 0.2).b * 0.7 + strand * 0.3;
  float mud = smoothstep(0.62 - vState.z * 0.42, 0.72 - vState.z * 0.3, splat) * step(0.02, vState.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.062, 0.03), mud * 0.88 * smoothstep(0.0, 0.25, vState.z));
  // Pulled about, it parts into locks, dark in between.
  diffuseColor.rgb *= 1.0 + vLean * (smoothstep(0.2, 0.75, strand) * 0.42 - 0.34);
  // Black hair cannot go any darker, so it shines instead.
  diffuseColor.rgb += vLean * smoothstep(0.4, 0.8, strand) * 0.06;
  // Lighter at the tips, and one dab a little warmer than the next.
  diffuseColor.rgb *= mix(0.97, 1.03, vShell);
  diffuseColor.rgb *= mix(vec3(0.86, 0.87, 0.93), vec3(1.1, 1.06, 1.0), broad);
  diffuseColor.rgb *= mix(1.0, 0.78 + 0.3 * curly, curls * (1.0 - wet));
  diffuseColor.rgb *= mix(1.0, 0.4 + 0.68 * rope, cords);
  diffuseColor.rgb *= mix(1.0, 0.56, wet * (1.0 - soap));
  vec3 lather = vec3(0.93, 0.96, 1.0) * (0.8 + 0.25 * vShell);
  diffuseColor.rgb = mix(diffuseColor.rgb, lather, soap);`;

export function furMaterial(
  look: FurLook,
  shells: boolean,
): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({vertexColors: true});
  // Each hair fades at its edge by covering part of a pixel, which needs no
  // sorting and cannot shimmer the way cut-outs do.
  mat.alphaToCoverage = shells;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, look);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         ${shells ? "attribute float shell;" : "const float shell = 0.0;"}
         ${VERTEX}`,
      )
      .replace(
        "#include <begin_vertex>",
        // And so does the light on it: a ripple is mostly seen by its shine.
        `${GROW}
         vNormal = normalize(vNormal + normalMatrix * bend * 1.1 * smoothstep(0.01, 0.06, len));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>\n${PAINT(shells)}`,
      )
      .replace(
        "#include <opaque_fragment>",
        `float dab = mix(broad, 0.5 + (hairs - 0.5) * 0.8, 0.45);
         ${PAINT_LIGHT}
         // Sun coming through the edges of it, and a shine on what is wet.
         float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
         outgoingLight += diffuseColor.rgb * vec3(1.0, 0.86, 0.6) * rim * 0.28 * vShell;
         float gleam = smoothstep(0.93, 0.97, dot(normal, normalize(vec3(0.25, 0.8, 0.55))) + (broad - 0.5) * 0.06);
         outgoingLight += vec3(0.22, 0.26, 0.28) * gleam * vState.x * (1.0 - soap);
         #include <opaque_fragment>
         ${shells ? "gl_FragColor.a = diffuseColor.a;" : ""}`,
      );
  };
  mat.customProgramCacheKey = () => (shells ? "pet-fur" : "pet-skin");
  return mat;
}

/** Draws the same shape in the same place, for casting a shadow with. */
export function furShadow(look: FurLook): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, look);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nconst float shell = 0.35;\n${VERTEX}`,
      )
      .replace("#include <begin_vertex>", GROW);
  };
  return mat;
}
