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
  return tile(data, SIZE);
}

function tile(data: Uint8Array<ArrayBuffer>, size: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** The whale's ripples: a tile of small waves, stored as which way each bit of
 *  it slopes. Each goes round the tile a whole number of times, so that it
 *  meets itself at the edges. */
function ripples(): THREE.DataTexture {
  let seed = 4242;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const waves: Array<[number, number, number, number]> = [];
  while (waves.length < 28) {
    const kx = Math.round((next() * 2 - 1) * 9);
    const ky = Math.round((next() * 2 - 1) * 9);
    if (kx || ky) {
      waves.push([kx, ky, 1 / Math.hypot(kx, ky), next() * 6.28]);
    }
  }
  // Half as fine as the sea's: this is a good deal nearer.
  const size = 128;
  const turn = (Math.PI * 2) / size;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    let dx = 0;
    let dy = 0;
    for (const [kx, ky, a, p] of waves) {
      const c = Math.cos(
        (kx * (i % size) + ky * Math.floor(i / size)) * turn + p,
      );
      dx += c * a * kx;
      dy += c * a * ky;
    }
    const long = Math.hypot(dx * 0.35, dy * 0.35, 1);
    data[i * 4] = 127.5 - ((dx * 0.35) / long) * 127.5;
    data[i * 4 + 1] = 127.5 - ((dy * 0.35) / long) * 127.5;
    data[i * 4 + 3] = 255;
  }
  return tile(data, size);
}

/** The whale's four waves, brought down to the size of a room: which way each
 *  goes, its length, its height, and how fast. No length goes into another, or
 *  the pattern would be seen to repeat. */
const SWELL: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.15, 7.4, 0.055, 1.1],
  [1.25, 4.6, 0.038, 1.45],
  [-0.85, 10.4, 0.045, 0.9],
  [2.5, 2.6, 0.018, 2.1],
];

/**
 * Lava, that moves the way the sea does in the whale's game: a swell that
 * rolls, with sharp crests and flat hollows, and ripples running over it that
 * catch the light. The colours are its own.
 *
 * It shines by itself, so it needs none of the lights; and there is nothing
 * reflected in it but one bright place, since a real reflection would be the
 * whole room drawn twice.
 */
export function lavaMaterial(time: {value: number}): THREE.Material {
  const roll = SWELL.map(([angle, long, high, fast]) => {
    const k = (Math.PI * 2) / long;
    const f = (x: number): string => x.toFixed(4);
    const way = `vec2(${f(Math.sin(angle))}, ${f(Math.cos(angle))})`;
    // A crest folds over itself at 1/k, all four together.
    return `wave(at.xz, ${way}, ${f(k)}, ${f(high)}, ${f(fast)}, ${f(0.22 / k)}, off, slope);`;
  }).join("\n        ");
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      crust: {value: crust()},
      ripples: {value: ripples()},
      time,
    },
    fog: true,
    vertexShader: /* glsl */ `
      uniform float time;
      varying vec2 vAt;
      varying vec2 vSlope;
      varying float vHigh;
      varying vec3 vLook;
      #include <common>
      #include <fog_pars_vertex>
      void wave(vec2 p, vec2 way, float k, float high, float fast, float lean,
        inout vec3 off, inout vec2 slope) {
        float turn = k * dot(way, p) - fast * time;
        off.xz += way * lean * cos(turn);
        off.y += high * sin(turn);
        slope += way * k * high * cos(turn);
      }
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        vec3 off = vec3(0.0);
        vec2 slope = vec2(0.0);
        ${roll}
        // Held still where it meets the walls, or there would be a gap.
        vec2 in2 = min(uv, 1.0 - uv) * vec2(12.0, 18.0);
        float loose = clamp(min(in2.x, in2.y), 0.0, 1.0);
        vAt = at.xz;
        at.xyz += off * vec3(loose, 0.4 + 0.6 * loose, loose);
        vSlope = slope;
        vHigh = off.y;
        vLook = cameraPosition - at.xyz;
        vec4 mvPosition = viewMatrix * at;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D crust;
      uniform sampler2D ripples;
      uniform float time;
      varying vec2 vAt;
      varying vec2 vSlope;
      varying float vHigh;
      varying vec3 vLook;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        // Two lots of ripples, going different ways and at different sizes.
        vec2 r = texture2D(ripples, vAt * 0.16 + time * vec2(0.021, 0.034)).rg
          + texture2D(ripples, vAt * 0.37 - time * vec2(0.052, 0.023)).rg - 1.0;
        vec2 at = vAt * 0.075 + r * 0.05 + vSlope * 0.06;
        float crack = texture2D(crust, at + vec2(time * 0.006, time * 0.014)).r;
        float glow = texture2D(crust, at * 0.43 - time * 0.011).g;
        float heat = smoothstep(0.25, 1.0, crack) * 0.85 + (glow - 0.42) * 0.7;
        // Hotter along the tops of the waves, where it is stretched thin.
        heat += vHigh * 1.5 + r.x * 0.22;
        vec3 c = mix(vec3(0.34, 0.035, 0.012), vec3(0.9, 0.11, 0.01),
          smoothstep(0.0, 0.42, heat));
        c = mix(c, vec3(1.0, 0.42, 0.03), smoothstep(0.34, 0.8, heat));
        c = mix(c, vec3(1.0, 0.86, 0.32), smoothstep(0.8, 1.25, heat));
        // And wet: the light runs along the ripples as it does on the sea.
        vec3 n = normalize(vec3(-vSlope.x - r.x * 0.5, 1.0, -vSlope.y - r.y * 0.5));
        vec3 look = normalize(vLook);
        vec3 back = reflect(-normalize(vec3(0.35, 0.75, -0.6)), n);
        float glint = pow(max(dot(back, look), 0.0), 40.0);
        float skim = pow(1.0 - max(dot(n, look), 0.0), 4.0);
        c += vec3(1.0, 0.72, 0.38) * (glint * 0.75 + skim * 0.25);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
