import * as THREE from "three";

/**
 * What makes the whole shop look painted.
 *
 * Nothing in it is shaded smoothly. The light on a thing is sorted into three
 * paints, one for the shade, one for the thing itself and one for the sun, and
 * the edges where they meet are pushed about by the marks of a brush. Shade is
 * blue-green and sun is gold, whatever is in it.
 */

const SIZE = 48;

/** Four kinds of random in one small cube of a picture: hairs in red, soft
 *  lumps in green, and two more of the same. */
function cube(): THREE.Data3DTexture {
  const n = SIZE ** 3;
  const data = new Uint8Array(n * 4);
  let seed = 7;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const coarse = (cells: number) => {
    const at = Float32Array.from({length: cells ** 3}, rand);
    const get = (x: number, y: number, z: number): number =>
      at[(x % cells) + cells * ((y % cells) + cells * (z % cells))];
    const ease = (t: number): number => t * t * (3 - 2 * t);
    return (i: number, j: number, k: number): number => {
      const [x, y, z] = [i, j, k].map(v => (v / SIZE) * cells);
      const [a, b, c] = [x, y, z].map(Math.floor);
      const [f, g, h] = [ease(x - a), ease(y - b), ease(z - c)];
      let sum = 0;
      for (let q = 0; q < 8; q++) {
        const [dx, dy, dz] = [q & 1, (q >> 1) & 1, q >> 2];
        sum +=
          get(a + dx, b + dy, c + dz) *
          (dx ? f : 1 - f) *
          (dy ? g : 1 - g) *
          (dz ? h : 1 - h);
      }
      return sum;
    };
  };
  const [lump, other] = [coarse(8), coarse(6)];
  for (let k = 0; k < SIZE; k++) {
    for (let j = 0; j < SIZE; j++) {
      for (let i = 0; i < SIZE; i++) {
        const o = (i + SIZE * (j + SIZE * k)) * 4;
        data[o] = rand() * 255;
        data[o + 1] = lump(i, j, k) * 255;
        data[o + 2] = other(i, j, k) * 255;
        data[o + 3] = rand() * 255;
      }
    }
  }
  const tex = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export const brushwork = {value: cube()};

/** Goes where the light has been added up. Wants `dab`, from 0 to 1: how thick
 *  the paint is just there. */
export const PAINT_LIGHT = /* glsl */ `
  float lit = dot(outgoingLight / max(diffuseColor.rgb, vec3(0.004)), vec3(0.34));
  float shone = lit + (dab - 0.5) * 0.2;
  float some = smoothstep(0.2, 0.42, shone);
  float full = smoothstep(0.5, 0.74, shone);
  vec3 paint = mix(vec3(0.3, 0.41, 0.52), vec3(0.72, 0.7, 0.68), some);
  paint = mix(paint, vec3(1.03, 0.94, 0.77), full);
  // Still a little of the light as it really is, or round things go flat.
  outgoingLight = diffuseColor.rgb * paint * (0.82 + 0.3 * lit);`;

/** For the wall behind everything: no light falls on it, but somebody painted
 *  it, with a big brush, and the sun comes in at the window across it. */
export function paintedWall(): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({vertexColors: true});
  mat.onBeforeCompile = shader => {
    shader.uniforms.uNoise = brushwork;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vSpot;\nuniform highp sampler3D uNoise;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         vec3 at = vSpot * 0.16;
         vec3 warp = texture(uNoise, at * 0.6).rgb - 0.5;
         float dab = texture(uNoise, at * vec3(2.4, 0.9, 1.0) + warp * 0.35).g * 0.6
           + texture(uNoise, at * vec3(6.0, 2.2, 1.0) + warp).b * 0.4;
         dab = clamp((dab - 0.5) * 2.0 + 0.5, 0.0, 1.0);
         float up = clamp(vSpot.y / 3.4, 0.0, 1.0);
         diffuseColor.rgb *= mix(vec3(0.74, 0.86, 0.96), vec3(1.08, 1.05, 1.0), dab * 0.6 + up * 0.4);
         // Panes of sunshine, on the slant, one lot to each station.
         float along = mod(vSpot.x + 4.3 * 4.0 - vSpot.y * 0.55 + (dab - 0.5) * 0.16, 4.3) - 1.1;
         float panes = smoothstep(0.0, 0.07, along) * smoothstep(1.75, 1.68, along)
           * (1.0 - smoothstep(0.05, 0.0, abs(along - 0.86)));
         panes *= smoothstep(0.5, 1.1, vSpot.y) * smoothstep(3.3, 2.5, vSpot.y);
         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.3, 1.16, 0.96) + vec3(0.12, 0.09, 0.02), panes * 0.6);`,
      );
  };
  return mat;
}

/** Any material, painted. `size` is how broad the strokes are. */
export function painted(
  mat: THREE.MeshLambertMaterial,
  size = 1,
): THREE.MeshLambertMaterial {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uNoise = brushwork;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vSpot = (instanceMatrix * vec4(position, 1.0)).xyz;
         #else
           vSpot = (modelMatrix * vec4(position, 1.0)).xyz;
         #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vSpot;
         uniform highp sampler3D uNoise;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         // Strokes that wander a little as they go.
         vec3 spot = vSpot * ${(0.62 / size).toFixed(3)};
         vec3 warp = vec3(texture(uNoise, spot * 0.31).g, texture(uNoise, spot * 0.37 + 0.4).b, 0.5) - 0.5;
         float dab = texture(uNoise, spot * vec3(0.55, 1.7, 0.55) + warp * 0.5).g * 0.65
           + texture(uNoise, spot * vec3(1.3, 4.6, 1.3) + warp).b * 0.35;
         dab = clamp((dab - 0.5) * 1.7 + 0.5, 0.0, 1.0);
         diffuseColor.rgb *= mix(vec3(0.86, 0.9, 0.95), vec3(1.1, 1.06, 1.0), dab);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `${PAINT_LIGHT}\n#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `painted-${size}`;
  return mat;
}
