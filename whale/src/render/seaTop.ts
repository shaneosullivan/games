import * as THREE from "three";
import {Water} from "three/examples/jsm/objects/Water.js";
import {SEA_TOP} from "../config";

/**
 * The top of the sea, seen from above: Froggy jumping's water — three's
 * Water, reflecting the sky and whatever is above it, bent by ripples that
 * move — in this game's own blue, on the swell this game already rolls.
 *
 * It shares the surface's geometry, so the Gerstner waves that move the
 * surface move this too, and the gulls and the breaching whale still sit on
 * the sea they can see. From below there is nothing for it to do — its
 * reflection is of what is above — so it is only shown with the camera out
 * of the water, and the bright ceiling the reef has always had is what you
 * see from underneath.
 */
export function makeSeaTop(geometry: THREE.BufferGeometry): Water {
  const sun = new THREE.Vector3(...SEA_TOP.sunFrom).normalize();
  const water = new Water(geometry, {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: ripples(),
    sunDirection: sun,
    sunColor: SEA_TOP.sunColour,
    waterColor: SEA_TOP.colour,
    distortionScale: SEA_TOP.ripples,
    fog: true,
  });
  // Laid flat the way the surface is: the plane is built in XY.
  water.rotation.x = -Math.PI / 2;
  // How small the ripples are: three's water spreads its pattern over about
  // a hundred units, which here is a few whale-lengths of flat mirror.
  water.material.uniforms.size.value = SEA_TOP.rippleSize;
  // The reflection in this game's blue rather than its pale sky's white:
  // see `SEA_TOP.tint`. Three's shader has no say in that, so a tint goes
  // in where it reads the reflection, and nowhere else.
  const shader = water.material;
  shader.uniforms.seaTint = {value: new THREE.Vector3(...SEA_TOP.tint)};
  const reads =
    "vec3 reflectionSample = vec3( texture2D( mirrorSampler, mirrorCoord.xy / mirrorCoord.w + distortion ) );";
  if (!shader.fragmentShader.includes(reads)) {
    throw new Error("three's water shader has changed: see seaTop.ts");
  }
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "uniform vec3 waterColor;",
      "uniform vec3 waterColor;\nuniform vec3 seaTint;",
    )
    .replace(reads, `${reads}\nreflectionSample *= seaTint;`);
  water.visible = false;
  // Kept out of the sonar, which patches every material in the scene: its
  // darkness is for the deep and its rings for under the water, and this is
  // the sea in daylight from above. The patch also could not compile here —
  // the water's shader has a variable of its own called `distance`, which
  // hides the function the sonar's shader calls by that name.
  (water.material as THREE.Material & {sonarPatched?: boolean}).sonarPatched =
    true;
  return water;
}

/**
 * The ripples the water is bent by, made here rather than loaded: a tile of
 * waves whose slopes are worked out exactly and stored as normals.
 *
 * Froggy jumping's, unchanged, so the two games have the same water. Every
 * wave goes round the tile a whole number of times, so the tile meets itself
 * at its edges and repeats across the sea without a seam. Many waves at many
 * angles, the small ones shallower, which is what water looks like and what
 * one wave on its own does not.
 */
function ripples(): THREE.DataTexture {
  const size = 256;
  let seed = 4242;
  const rng = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const waves: Array<{kx: number; ky: number; a: number; p: number}> = [];
  for (let i = 0; i < 28; i++) {
    let kx = 0;
    let ky = 0;
    while (kx === 0 && ky === 0) {
      kx = Math.round((rng() * 2 - 1) * 9);
      ky = Math.round((rng() * 2 - 1) * 9);
    }
    waves.push({kx, ky, a: 1 / Math.hypot(kx, ky), p: rng() * 6.28});
  }
  const data = new Uint8Array(size * size * 4);
  const tau = (2 * Math.PI) / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dx = 0;
      let dy = 0;
      for (const w of waves) {
        const c = Math.cos((w.kx * x + w.ky * y) * tau + w.p) * w.a;
        dx += c * w.kx;
        dy += c * w.ky;
      }
      const n = new THREE.Vector3(-dx * 0.35, -dy * 0.35, 1).normalize();
      const k = (y * size + x) * 4;
      data[k] = (n.x * 0.5 + 0.5) * 255;
      data[k + 1] = (n.y * 0.5 + 0.5) * 255;
      data[k + 2] = (n.z * 0.5 + 0.5) * 255;
      data[k + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
