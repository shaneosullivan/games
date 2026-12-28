import * as THREE from "three";
import {CLOUDS, SKY, TREMOR} from "../config";
import {NOISE_GLSL} from "./noise";

// The sky, the clouds and the air between here and there, as shader source
// and the numbers that feed it. Four things need to agree on what colour the
// sky is — the sky itself, the haze over distant hills, the light that falls
// from it and its reflection in the water — so it is written once, here.

/** Unit vector pointing AT the sun. North is -z, so a compass bearing turns
 *  into (sin, ., -cos). */
export function sunDirection(): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(SKY.sunAzimuth);
  const el = THREE.MathUtils.degToRad(SKY.sunElevation);
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    -Math.cos(az) * Math.cos(el),
  );
}

/** Shared by reference: change one here and everything that uses it sees. */
export const air = {
  sunDir: {value: sunDirection()},
  sunColor: {value: new THREE.Color(SKY.sunColor)},
  zenith: {value: new THREE.Color(SKY.zenith)},
  horizon: {value: new THREE.Color(SKY.horizon)},
  skyPower: {value: SKY.brightness},
  /** Where the clouds are, from above: one tile of sky. */
  cover: {value: null as THREE.Texture | null},
  /** How far the wind has carried them, metres. */
  drift: {value: new THREE.Vector2()},
  time: {value: 0},
};

/** The person's shadow, for everything it might fall on: person/figure.ts. */
export const figure = {
  map: {value: null as THREE.Texture | null},
  from: {value: new THREE.Matrix4()},
  dark: {value: 0},
};

/** Where the ground is shaking, and by how much: `Tremor` in person.ts. */
export const quake = {
  at: {value: new THREE.Vector4()},
  lean: {value: new THREE.Vector2()},
};

/**
 * The ripples that go out over it. `quakeAt` is where, and how much; the
 * answer is how high the ground is at a place, and how it slopes away from the
 * middle, both between -1 and 1. The land's own shape is a metre or two to a
 * square and cannot be bent this finely, so it is lit as if it were.
 */
export const QUAKE_GLSL = /* glsl */ `
uniform vec4 quakeAt;
uniform vec2 quakeLean;
vec2 quakeWave(vec2 off) {
  float r = length(off);
  float reach = mix(${TREMOR.near.toFixed(2)}, ${TREMOR.far.toFixed(2)}, quakeAt.w);
  float much = quakeAt.w * smoothstep(reach, reach * 0.25, r) * smoothstep(0.1, 0.5, r);
  float a = 6.2832 * (r - fract(airTime * ${(TREMOR.speed / TREMOR.apart).toFixed(3)}) * ${TREMOR.apart.toFixed(3)}) / ${TREMOR.apart.toFixed(3)};
  return much * vec2(sin(a), cos(a));
}
// How far above or below the shaking ground somewhere is.
float quakeOver(vec3 p) {
  vec3 off = p - quakeAt.xyz;
  return off.y - dot(off.xz, quakeLean);
}
`;

export const SKY_GLSL = /* glsl */ `
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec3 zenith;
uniform vec3 horizon;
uniform float skyPower;
vec3 skyColor(vec3 d) {
  // Most of the change from pale to blue happens low down, as it does.
  float up = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(horizon, zenith, pow(up, 0.42));
  // Deeper again straight overhead.
  c *= 1.0 - 0.28 * smoothstep(0.3, 1.0, up);
  float s = max(dot(d, sunDir), 0.0);
  // The haze lights up around the sun, and low down on that side.
  c += sunColor * (pow(s, 6.0) * 0.16 + pow(s, 48.0) * 0.22) * (1.0 - 0.4 * up);
  return c * skyPower;
}
`;

/** How thick the cloud is overhead at a spot, 0..1, without its fluff. */
export const COVER_GLSL = /* glsl */ `
uniform sampler2D cover;
uniform vec2 drift;
float cloudCover(vec2 p) {
  return texture2D(cover, (p + drift) / ${CLOUDS.tile.toFixed(1)}).r;
}
`;

/** Draws the map of where the clouds are: heaps, with clear sky between. */
export function paintCover(renderer: THREE.WebGLRenderer): void {
  const target = new THREE.WebGLRenderTarget(1024, 1024, {
    // Bytes would be steps, and the steps would show as terraces.
    type: THREE.HalfFloatType,
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  fullscreen(
    renderer,
    target,
    /* glsl */ `
    varying vec2 at;
    ${NOISE_GLSL}
    void main() {
      // Gathered into fields, and lumpy within a field.
      float field = fbm(at, ivec2(3), 3, 301);
      float heap = 0.0;
      vec4 c = cells(at + (fbm(at, ivec2(9), 3, 302) - 0.5) * 0.05, ivec2(11), 1.0, 303);
      vec3 r = hash3(ivec2(c.zw), 304);
      heap = smoothstep(0.62, 0.1, c.y) * (0.45 + 0.55 * r.x);
      // Ragged, and drawn out sideways more than it is round.
      float lumps = fbm(at, ivec2(13, 27), 6, 305);
      float v = heap * 0.42 + 0.14 + (field - 0.5) * 1.0 + (lumps - 0.5) * 1.05;
      gl_FragColor = vec4(vec3(smoothstep(${(0.62 - CLOUDS.amount).toFixed(3)}, ${(1.12 - CLOUDS.amount).toFixed(3)}, v)), 1.0);
    }`,
  );
  air.cover.value = target.texture;
}

/** A block of noise for the clouds' fluff: r is billows, g finer ones. */
export function fluff(): THREE.Data3DTexture {
  const n = 64;
  const data = new Uint8Array(n * n * n * 2);
  let s = 77;
  const random = (): number => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 4294967296;
  };
  // Distance to the nearest of a scatter of points, one to a cell, wrapping:
  // turned upside down that is a heap of round billows.
  const billows = (cells: number): Float32Array => {
    const pts = new Float32Array(cells ** 3 * 3).map(random);
    const out = new Float32Array(n ** 3);
    const size = n / cells;
    for (let z = 0; z < n; z++) {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const px = x / size;
          const py = y / size;
          const pz = z / size;
          const cx = Math.floor(px);
          const cy = Math.floor(py);
          const cz = Math.floor(pz);
          let best = 9;
          for (let k = -1; k <= 1; k++) {
            for (let j = -1; j <= 1; j++) {
              for (let i = -1; i <= 1; i++) {
                const at =
                  (((cz + k + cells) % cells) * cells * cells +
                    ((cy + j + cells) % cells) * cells +
                    ((cx + i + cells) % cells)) *
                  3;
                const dx = cx + i + pts[at] - px;
                const dy = cy + j + pts[at + 1] - py;
                const dz = cz + k + pts[at + 2] - pz;
                best = Math.min(best, dx * dx + dy * dy + dz * dz);
              }
            }
          }
          out[(z * n + y) * n + x] = 1 - Math.min(1, Math.sqrt(best));
        }
      }
    }
    return out;
  };
  const a = billows(4);
  const b = billows(8);
  const c = billows(16);
  for (let i = 0; i < n ** 3; i++) {
    data[i * 2] = 255 * Math.min(1, a[i] * 0.62 + b[i] * 0.26 + c[i] * 0.12);
    data[i * 2 + 1] = 255 * Math.min(1, b[i] * 0.55 + c[i] * 0.45);
  }
  const texture = new THREE.Data3DTexture(data, n, n, n);
  texture.format = THREE.RGFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const triangle = new THREE.BufferGeometry();
triangle.setAttribute(
  "position",
  new THREE.BufferAttribute(
    new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]),
    3,
  ),
);
export const SCREEN_VERTEX = /* glsl */ `
varying vec2 at;
void main() {
  at = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const flatCamera = new THREE.Camera();

/** One picture made from others: a triangle that covers the screen. */
export class Pass {
  readonly material: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;

  constructor(
    fragmentShader: string,
    uniforms: Record<string, THREE.IUniform>,
    blending: THREE.Blending = THREE.NoBlending,
  ) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: SCREEN_VERTEX,
      fragmentShader,
      uniforms,
      blending,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(triangle, this.material);
    this.mesh.frustumCulled = false;
  }

  draw(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget | null,
  ): void {
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, flatCamera);
  }
}

function fullscreen(
  renderer: THREE.WebGLRenderer,
  target: THREE.WebGLRenderTarget,
  fragment: string,
): void {
  const pass = new Pass(fragment, {});
  pass.draw(renderer, target);
  renderer.setRenderTarget(null);
  pass.material.dispose();
}
