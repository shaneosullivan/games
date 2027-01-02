import * as THREE from "three";
import {CLOUDS, LIGHT} from "../config";
import {COVER_GLSL, air} from "./air";

// Light for what is a long way off, worked out at its corners.
//
// What the town is drawn with up close asks a dozen questions of every dot:
// three shadow pictures, two stacks of materials, the sky all round. From an
// iPad's graphics card that was three quarters of each picture from the air, and
// none of it can be made out from there. So far things are only given the sun,
// the shadow of the clouds and the colour of the sky, once to a corner; and, if
// there is time for it, one look at the widest of the shadows.

const sunlight = {value: new THREE.Vector3()};
const above = {value: new THREE.Color()};
const below = {value: new THREE.Color()};
const shadeAt = {value: new THREE.Matrix4()};
const shadeMap = {value: null as THREE.Texture | null};

const uniforms = {
  sunlight,
  skyAbove: above,
  skyBelow: below,
  shadeAt,
  shadeMap,
  sunDir: air.sunDir,
  cover: air.cover,
  drift: air.drift,
};

/** The colour of the sky that way: the same as `skyColor` in air.ts. */
function skyTowards(d: THREE.Vector3, out: THREE.Color): void {
  const up = THREE.MathUtils.clamp(d.y, 0, 1);
  const sun = air.sunDir.value;
  const s = Math.max(0, d.dot(sun));
  const glare = (s ** 6 * 0.16 + s ** 48 * 0.22) * (1 - 0.4 * up);
  const long = Math.hypot(d.x, d.z) * Math.hypot(sun.x, sun.z);
  const side = 0.5 + (0.5 * (d.x * sun.x + d.z * sun.z)) / Math.max(1e-3, long);
  const glow =
    Math.exp(-up * 9) * (0.12 + 0.88 * side ** 3) +
    0.2 * Math.exp(-up * 2.2) * side ** 5;
  const deep = 1 - 0.28 * THREE.MathUtils.smoothstep(up, 0.3, 1);
  out
    .copy(air.horizon.value)
    .lerp(air.zenith.value, up ** 0.42)
    .multiplyScalar(deep);
  out.r += air.sunColor.value.r * glare + air.dusk.value.r * glow;
  out.g += air.sunColor.value.g * glare + air.dusk.value.g * glow;
  out.b += air.sunColor.value.b * glare + air.dusk.value.b * glow;
  out.multiplyScalar(air.skyPower.value);
}

/** The sky has changed colour: what falls from it on a level roof, and what on
 *  the underside of something, which is mostly what is low down all round. */
export function relightPlain(intensity: number): void {
  const d = new THREE.Vector3();
  const c = new THREE.Color();
  let all = 0;
  above.value.set(0);
  for (let i = 0; i < 6; i++) {
    const y = (i + 0.5) / 6;
    const out = Math.sqrt(1 - y * y);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      d.set(Math.cos(a) * out, y, Math.sin(a) * out);
      skyTowards(d, c);
      above.value.add(c.multiplyScalar(y));
      all += y;
    }
  }
  const [r, g, b] = LIGHT.skyTint;
  const tint = (to: THREE.Color, much: number): void => {
    to.r *= r * much;
    to.g *= g * much;
    to.b *= b * much;
  };
  below.value.copy(air.horizon.value).multiplyScalar(air.skyPower.value);
  tint(above.value, intensity / all);
  tint(below.value, intensity * BELOW);
  for (const light of [above, below]) {
    light.value.add(c.copy(air.sunColor.value).multiplyScalar(BOUNCED));
  }
}
/** How much of the light low down gets in under things. */
const BELOW = 0.4;
/** And what there is everywhere from whatever the sun is on, as a share of it. */
const BOUNCED = 0.2;

/** Once for every picture: the widest light is the one whose shadow is used. */
export function shinePlain(widest: THREE.DirectionalLight): void {
  const {color, intensity, shadow} = widest;
  sunlight.value
    .set(color.r, color.g, color.b)
    .multiplyScalar(intensity / Math.PI);
  shadeAt.value = shadow.matrix;
  shadeMap.value = shadow.map?.texture ?? null;
}

const VERTEX = /* glsl */ `
uniform vec3 sunlight, skyAbove, skyBelow, sunDir;
varying vec3 vSunny, vShady;
${COVER_GLSL}
#ifdef PLAIN_SHADE
  uniform mat4 shadeAt;
  varying vec3 vShadeAt;
#endif
// Where it is, which way it faces.
void shine(vec3 at, vec3 n) {
  vec2 under = at.xz + sunDir.xz / max(0.12, sunDir.y) * ${CLOUDS.base.toFixed(1)};
  vSunny = sunlight * max(0.0, dot(n, sunDir)) * (1.0 - ${CLOUDS.shade.toFixed(2)} * cloudCover(under));
  vShady = mix(skyBelow, skyAbove, n.y * 0.5 + 0.5);
  #ifdef PLAIN_SHADE
    vec4 s = shadeAt * vec4(at + n * 0.6, 1.0);
    vShadeAt = s.xyz / s.w;
  #endif
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vSunny, vShady;
#ifdef PLAIN_SHADE
  #include <packing>
  uniform sampler2D shadeMap;
  varying vec3 vShadeAt;
  float sunny() {
    vec2 off = abs(vShadeAt.xy - 0.5);
    if (max(off.x, off.y) > 0.495 || vShadeAt.z > 1.0) return 1.0;
    return step(vShadeAt.z - 0.0012, unpackRGBAToDepth(texture2D(shadeMap, vShadeAt.xy)));
  }
#else
  float sunny() { return 1.0; }
#endif
vec3 lit(vec3 c) { return c * (vSunny * sunny() + vShady); }
`;

export interface Plain extends THREE.ShaderMaterialParameters {
  vertexShader: string;
  fragmentShader: string;
  /** Whether it looks for a shadow. */
  shade: boolean;
}

/** A material whose vertex shader calls `shine` and whose fragment shader
 *  calls `lit`, and that asks nothing else of anybody. */
export function plain({shade, ...rest}: Plain): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...rest,
    vertexShader: VERTEX + rest.vertexShader,
    fragmentShader: FRAGMENT + rest.fragmentShader,
    uniforms: {...uniforms, ...rest.uniforms},
    defines: {...rest.defines, ...(shade ? {PLAIN_SHADE: ""} : {})},
  });
}
