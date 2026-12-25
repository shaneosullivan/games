import * as THREE from "three";
import {LIGHT, PLAIN} from "../config";
import {grain} from "./grain";

/**
 * The other way of drawing everything, for an iPad that is ten years old.
 *
 * Done properly, every pixel works out its own light, shadow, shine and grain,
 * which is far more than an old tablet can do sixty times a second. Here the
 * light is worked out at the corners of things and spread between them, and the
 * grain is one look at one small picture. Nothing casts a shadow but for the
 * soft spots under whatever moves.
 *
 * Every material keeps its own look and only changes the shader under it, so
 * nothing else in the game has to know which way it is being drawn.
 */

const known = new Set<THREE.MeshStandardMaterial>();
const spots: Array<THREE.Object3D> = [];
let on = false;

const vec = (hex: number, by: number): string => {
  const {r, g, b} = new THREE.Color(hex);
  return `vec3(${[r, g, b].map(v => (v * by).toFixed(4)).join(", ")})`;
};
const num = (x: number): string => x.toFixed(4);

/** What each kind of stuff does with the light and the grain, by its number in
 *  STUFF. */
const KIT = /* glsl */ `
  int stuff = int(made.x + 0.5);
  float own = made.z;
  // Laid flat on whichever side of a box this is. Round things have no sides,
  // and get it slantwise.
  bool flat_ = fract(made.x) > 0.1;
  vec3 g = made.y < 0.5 ? position.xyz : made.y < 1.5 ? position.yxz : position.zyx;
  vec3 gn = abs(made.y < 0.5 ? normal.xyz : made.y < 1.5 ? normal.yxz : normal.zyx);
  vAt = !flat_ ? vec2(g.x, g.y + g.z)
    : gn.x > 0.9 ? g.yz
    : gn.y > 0.9 ? g.xz : g.xy;
  float shine = 0.0;
  if (stuff == 1) {
    vAt = vAt * vec2(0.22, 1.1) + own * 7.0;
    vGrain = vec4(0.26, 0.0, 0.0, 0.0);
    c *= 0.87 + own * 0.2;
    shine = 0.08;
  } else if (stuff == 2) {
    vAt *= 1.7;
    vGrain = vec4(0.0, 0.2, 0.16, 0.0);
    c *= 0.97;
  } else if (stuff == 3) {
    shine = 0.4;
  } else if (stuff == 4) {
    vGrain = vec4(0.12, 0.0, 0.0, 0.0);
    // There is no room for it to reflect, so: light above, dark below.
    c *= 0.75 + 0.5 * n.y * n.y;
    shine = 0.3;
  } else if (stuff == 5) {
    vGrain = vec4(0.0, 0.0, 0.045, 0.0);
  } else if (stuff == 6) {
    vAt *= 0.5;
    vGrain = vec4(0.0, 0.0, 0.14, 0.0);
    c *= 0.93 + 0.06 * own;
    shine = 0.16;
  } else if (stuff == 7) {
    vAt *= 1.3;
    vGrain = vec4(0.0, 0.0, 0.2, 0.42);
    c *= 0.92;
  } else {
    vGrain = vec4(0.0, 0.0, 0.07, 0.0);
    shine = 0.06;
  }`;

/** Along the body and round it, so that it is stretched into hairs. */
const FUR = (fine: number, shell: string): string => /* glsl */ `
  vAt = vec2(position.x * 0.6 + position.y, position.z * 0.55 + position.x * 0.5)
    * ${num(4.5 * fine)};
  vGrain = vec4(0.0, 0.0, 0.0, 0.5);
  c *= mix(1.3, 1.65, ${shell});
  float shine = 0.0;`;

/** What the fog is, as it ends up on the screen. */
const MIST = `vec3(${(["r", "g", "b"] as const).map(k => num(new THREE.Color(LIGHT.fog).convertLinearToSRGB()[k])).join(", ")})`;

function vertex(kind: string, fine: number): string {
  const coat = kind === "fur" || kind === "skin";
  const shell = kind === "fur" ? "shell" : "0.0";
  return /* glsl */ `
#include <common>
#include <uv_pars_vertex>
#include <skinning_pars_vertex>
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float fogNear;
uniform float fogFar;
varying vec3 vLit;
varying vec2 vAt;
varying vec4 vGrain;
#ifdef USE_MAP
  varying float vMist;
#endif
${kind === "kit" ? "attribute vec3 made;" : ""}
${coat ? "attribute vec4 fur;" : ""}
${kind === "fur" ? "attribute float shell;\nvarying float vShell;" : ""}

// The same roll-off for bright things as the renderer has.
vec3 rollOff(vec3 c) {
  c *= ${num(LIGHT.exposure)};
  float x = min(c.r, min(c.g, c.b));
  c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float most = 1.0 - 0.0576 / (peak + 0.24 - 0.76);
  c *= most / peak;
  return mix(c, vec3(most), 1.0 - 1.0 / (0.15 * (peak - most) + 1.0));
}

void main() {
  #include <uv_vertex>
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vec3 n = objectNormal;
  #ifdef USE_INSTANCING
    n = mat3(instanceMatrix) * n;
  #endif
  n = normalize(mat3(modelMatrix) * n);
  #include <begin_vertex>
  ${coat ? `transformed += normal * fur.w * ${shell} * (1.0 - 0.35 * ${shell}) + fur.xyz * fur.w * ${shell} * ${shell} * 0.95;` : ""}
  #include <skinning_vertex>
  #include <project_vertex>
  #include <fog_vertex>
  vec3 c = diffuse;
  #ifdef USE_COLOR
    c *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    c *= instanceColor;
  #endif
  vAt = position.xz;
  vGrain = vec4(0.0);
  ${kind === "kit" ? KIT : coat ? FUR(fine, shell) : "float shine = 0.12;"}
  ${kind === "fur" ? "vShell = shell;" : ""}
  vec3 sun = vec3(${LIGHT.sunFrom.map(v => num(v / Math.hypot(...LIGHT.sunFrom))).join(", ")});
  vec3 light = mix(${vec(LIGHT.ground, LIGHT.sky / Math.PI)}, ${vec(LIGHT.above, LIGHT.sky / Math.PI)}, 0.5 + 0.5 * n.y)
    + ${num(PLAIN.bounce)}
    + ${vec(LIGHT.sunColour, LIGHT.sun / Math.PI)} * max(dot(n, sun), 0.0);
  // A little of the room in the face of everything, which is what keeps
  // bright paint from looking like poster paint.
  c = c * light + ${num(PLAIN.sheen)} + emissive;
  // The shine on tiles, taps and noses.
  vec3 toEye = normalize((vec4(0.0, 0.0, 1.0, 0.0) * viewMatrix).xyz + sun);
  float glint = max(dot(n, toEye), 0.0);
  glint *= glint; glint *= glint; glint *= glint;
  c += glint * glint * shine;
  // Ready for the screen, so that a pixel has nothing left to do.
  c = pow(rollOff(c), vec3(0.4545));
  float mist = smoothstep(fogNear, fogFar, -mvPosition.z);
  // A picture is not in here to be hidden: it does its own.
  #ifdef USE_MAP
    vLit = c;
    vMist = mist;
  #else
    vLit = mix(c, ${MIST}, mist);
  #endif
  vGrain *= 1.0 - mist;
}`;
}

function fragment(kind: string): string {
  return /* glsl */ `
#include <common>
#include <uv_pars_fragment>
uniform float opacity;
uniform sampler2D grain;
varying vec3 vLit;
varying vec2 vAt;
varying vec4 vGrain;
#ifdef USE_MAP
  uniform sampler2D map;
  varying float vMist;
#endif
${kind === "fur" ? "varying float vShell;" : ""}
${kind === "water" ? "uniform float wet;" : ""}
void main() {
  vec4 all = vec4(vLit, opacity);
  #ifdef USE_MAP
    vec4 pic = texture2D(map, vMapUv);
    all *= vec4(pow(pic.rgb, vec3(0.4545)), pic.a);
    all.rgb = mix(all.rgb, ${MIST}, vMist);
  #else
    ${
      kind === "water"
        ? `float a = texture2D(grain, vAt * 0.16 + wet * 0.012).b;
           float b = texture2D(grain, vAt * 0.21 - wet * 0.015).b;
           float net = 1.0 - min(1.0, abs(a - b) * 7.0);
           all += vec4(0.3, 0.38, 0.4, 0.3) * net * net * 0.8;`
        : `vec4 g = texture2D(grain, vAt);
           ${kind === "fur" ? "if (g.a < vShell * 0.62 + 0.2) discard;" : ""}
           all.rgb *= 1.0 + dot(g - 0.5, vGrain);`
    }
  #endif
  gl_FragColor = all;
  #include <dithering_fragment>
}`;
}

/** Teaches every material in here to be drawn both ways. */
export function learn(...from: Array<THREE.Object3D | THREE.Material>): void {
  const one = (mat: THREE.Material) => {
    if (!(mat instanceof THREE.MeshStandardMaterial) || known.has(mat)) {
      return;
    }
    known.add(mat);
    const full = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey;
    const {plain = "other", fine = 1, first, wet} = mat.userData;
    // A material that dissolves what is in the way has to go on doing it. The
    // rest of what was done to a shader is what this does without.
    const keep = plain === "other" ? full : first;
    mat.onBeforeCompile = (shader, renderer) => {
      if (!on) {
        full.call(mat, shader, renderer);
        return;
      }
      shader.vertexShader = vertex(plain, fine);
      shader.fragmentShader = fragment(plain);
      shader.uniforms.grain = grain;
      if (wet) {
        shader.uniforms.wet = wet;
      }
      keep?.call(mat, shader, renderer);
      // Only there to show where to put things. The mist is already in.
      shader.vertexShader = shader.vertexShader.replace(
        "#include <fog_vertex>",
        "",
      );
    };
    const kept = keep ? key.call(mat) : "";
    mat.customProgramCacheKey = () =>
      on ? `plain-${plain}-${fine}-${kept}` : key.call(mat);
    mat.needsUpdate = true;
  };
  for (const it of from) {
    if (it instanceof THREE.Material) {
      one(it);
      continue;
    }
    it.traverse(o => {
      if (o instanceof THREE.Mesh) {
        [o.material].flat().forEach(one);
      }
    });
  }
}

/** A soft dark spot that stands in for the shadow of something. */
export function underneath(spot: THREE.Object3D): void {
  spot.visible = on;
  spots.push(spot);
}

export function drawPlainly(plain: boolean): void {
  if (plain === on) {
    return;
  }
  on = plain;
  known.forEach(mat => {
    mat.needsUpdate = true;
  });
  spots.forEach(spot => {
    spot.visible = on;
  });
}
