import * as THREE from "three";

/** Pixels each way. It is all soft, and it repeats. */
const SIZE = 256;
const CELLS = 7;

/** How near each place is to the crack between two plates of crust, in the
 *  red; and a slow lumpiness to stir it with, in the green. */
function crust(): THREE.DataTexture {
  const seeds: Array<[number, number]> = [];
  for (let i = 0; i < CELLS * CELLS; i++) {
    // Scattered, but always the same.
    const a = Math.sin(i * 127.1) * 43758.5;
    const b = Math.sin(i * 311.7) * 24634.6;
    seeds.push([
      (i % CELLS) + (a - Math.floor(a)),
      Math.floor(i / CELLS) + (b - Math.floor(b)),
    ]);
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  const turn = (Math.PI * 2) / SIZE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const px = (x / SIZE) * CELLS;
      const py = (y / SIZE) * CELLS;
      let first = 9;
      let second = 9;
      for (const [sx, sy] of seeds) {
        // Round the edges, so that it joins up with itself.
        const dx = Math.abs(sx - px);
        const dy = Math.abs(sy - py);
        const off = Math.hypot(
          Math.min(dx, CELLS - dx),
          Math.min(dy, CELLS - dy),
        );
        if (off < first) {
          second = first;
          first = off;
        } else if (off < second) {
          second = off;
        }
      }
      const at = (y * SIZE + x) * 4;
      data[at] = 255 * Math.max(0, 1 - (second - first) * 1.5);
      data[at + 1] =
        127 +
        62 * Math.sin(x * turn + 2 * Math.sin(y * turn)) +
        62 * Math.sin(y * turn * 2 + 1.5 * Math.cos(x * turn));
      data[at + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lava: plates of crust drifting about on something very bright.
 *
 * It shines by itself, so it needs none of the lights, and three looks at one
 * small picture are all it costs. The same on an old iPad as on a new one.
 */
export function lavaMaterial(time: {value: number}): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      crust: {value: crust()},
      time,
    },
    fog: true,
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      #include <fog_pars_vertex>
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        vAt = at.xz * 0.075;
        vec4 mvPosition = viewMatrix * at;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D crust;
      uniform float time;
      varying vec2 vAt;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        float stir = texture2D(crust, vAt * 0.7 + time * 0.006).g - 0.5;
        vec2 at = vAt + vec2(stir, -stir) * 0.16;
        float crack = texture2D(crust, at + vec2(0.0, time * 0.008)).r;
        float glow = texture2D(crust, at * 0.43 - time * 0.011).g;
        float heat = smoothstep(0.3, 0.95, crack) + (glow - 0.42) * 0.75;
        heat += 0.06 * sin(time * 1.7 + stir * 12.0);
        vec3 c = mix(vec3(0.34, 0.035, 0.012), vec3(0.9, 0.11, 0.01),
          smoothstep(0.0, 0.42, heat));
        c = mix(c, vec3(1.0, 0.42, 0.03), smoothstep(0.34, 0.8, heat));
        c = mix(c, vec3(1.0, 0.86, 0.32), smoothstep(0.8, 1.25, heat));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
