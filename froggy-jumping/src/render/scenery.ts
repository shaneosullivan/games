import * as THREE from "three";
import {Water} from "three/examples/jsm/objects/Water.js";
import {SCENERY} from "../config";

/**
 * The sky, the sun and the lake's water.
 *
 * Realistic rather than drawn, as the plan asks: a clear summer sky, the
 * lighting taken from that sky, and water that reflects it and the islands,
 * bent by ripples that move. The water is three's own, which has had the
 * fiddly parts got right by other people.
 */
export interface Scenery {
  water: Water;
  sun: THREE.DirectionalLight;
  /** Moves the ripples on. */
  update(dt: number): void;
}

export function makeScenery(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
): Scenery {
  const toSun = new THREE.Vector3().setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(90 - SCENERY.sunHigh),
    THREE.MathUtils.degToRad(SCENERY.sunRound),
  );

  const sky = skyDome(toSun);
  scene.add(sky);

  // The light everything is lit by, taken from the sky itself, so the
  // islands are lit by the same blue overhead and warm sun the water shows.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyOnly = new THREE.Scene();
  skyOnly.add(skyDome(toSun));
  scene.environment = pmrem.fromScene(skyOnly).texture;

  scene.fog = new THREE.FogExp2(SCENERY.haze, SCENERY.hazeDensity);

  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
  sun.position.copy(toSun).multiplyScalar(60);
  // Where it sits from whatever it lights: the game moves it with the frog.
  sun.userData.toSun = toSun.clone().multiplyScalar(60);
  sun.castShadow = true;
  // Half what it was: the box it covers is only the frog's surroundings,
  // and at this size the shadows are as sharp as the islands need.
  sun.shadow.mapSize.set(1024, 1024);
  const box = sun.shadow.camera;
  box.left = -16;
  box.right = 16;
  box.top = 16;
  box.bottom = -16;
  box.near = 1;
  box.far = 140;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const water = new Water(new THREE.PlaneGeometry(1600, 1600), {
    // The reflection's own resolution. Half what three's example uses: the
    // ripples break it up anyway, and drawing the scene a second time was
    // the dearest thing in the frame.
    textureWidth: 256,
    textureHeight: 256,
    waterNormals: ripples(),
    sunDirection: toSun.clone(),
    sunColor: 0xfff1dc,
    waterColor: SCENERY.waterColour,
    distortionScale: SCENERY.ripples,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  // How small the ripples are: three's water spreads its pattern over about
  // a hundred metres, which for a lake this size is a flat mirror with a
  // few long streaks in it.
  water.material.uniforms.size.value = SCENERY.rippleSize;
  scene.add(water);

  return {
    water,
    sun,
    update(dt: number): void {
      water.material.uniforms.time.value += dt * 0.55;
    },
  };
}

/**
 * The ripples the water is bent by, made here rather than loaded: a tile of
 * waves whose slopes are worked out exactly and stored as normals.
 *
 * Every wave goes round the tile a whole number of times, so the tile meets
 * itself at its edges and repeats across the lake without a seam. Many
 * waves at many angles, the small ones shallower, which is what water
 * looks like and what one wave on its own does not.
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

/**
 * A clear summer sky: deep blue overhead, paling to a soft haze at the
 * horizon, and the sun, a bright disc with a glow round it.
 *
 * Made here rather than three's physical sky, which is built for sunsets:
 * with the sun as high as a day out at a lake it came out white all over,
 * and the water reflecting it went white with it.
 */
function skyDome(toSun: THREE.Vector3): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      zenith: {value: new THREE.Color(SCENERY.skyHigh)},
      horizon: {value: new THREE.Color(SCENERY.skyLow)},
      sun: {value: toSun.clone().normalize()},
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 zenith;
      uniform vec3 horizon;
      uniform vec3 sun;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        vec3 c = mix(horizon, zenith, pow(up, 0.45));
        float toward = max(dot(d, sun), 0.0);
        c += vec3(1.0, 0.93, 0.8) * (pow(toward, 900.0) * 6.0 + pow(toward, 12.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), material);
  dome.frustumCulled = false;
  return dome;
}
