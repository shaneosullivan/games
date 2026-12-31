import * as THREE from "three";
import {CLOUDS, SKY, VIEW} from "../config";
import {COVER_GLSL, SKY_GLSL, air} from "../render/air";
import {SUN_EDGE} from "../render/picture";

const noon = new THREE.Color(SKY.sunColor);
const WHITE = [0.645 / noon.r, 0.615 / noon.g, 0.595 / noon.b];

/**
 * The dome of the sky and the sun in it. It follows the camera, so it is
 * always the same distance away.
 *
 * The clouds you look at are not here: they are worked out in depth, over
 * the finished picture, in render/picture.ts. But the sea has to have clouds
 * in it too, and so does the light that falls from the sky; for those a flat
 * map of the same clouds is enough, and it is drawn here for any camera but
 * the one you are looking through.
 */
export function buildSky(eye: THREE.Camera): THREE.Mesh {
  const {sunDir, sunColor, zenith, horizon, skyPower, cover, drift} = air;
  const {dusk, stars} = air;
  const flat = {value: 1};
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      sunDir,
      sunColor,
      zenith,
      horizon,
      skyPower,
      dusk,
      stars,
      cover,
      drift,
      flat_: flat,
      land: {value: new THREE.Color(SKY.groundLight)},
    },
    vertexShader: /* glsl */ `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float flat_;
      uniform vec3 land;
      uniform float stars;
      // As much as makes a cloud in full sun white.
      const vec3 whole = vec3(${WHITE.map(n => n.toFixed(3)).join(", ")});
      varying vec3 dir;
      ${SKY_GLSL}
      ${COVER_GLSL}
      // One to a box of sky here and there, of all sizes.
      float starAt(vec3 d) {
        vec3 p = d * 140.0;
        vec3 box = floor(p);
        vec3 h = fract(sin(vec3(dot(box, vec3(127.1, 311.7, 74.7)), dot(box, vec3(269.5, 183.3, 246.1)), dot(box, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
        float big = fract(h.x * 57.3 + h.y * 31.7);
        float r = length(fract(p) - 0.3 - 0.4 * h);
        return step(0.93, h.z) * (0.15 + 1.6 * pow(big, 6.0)) * smoothstep(0.17, 0.03, r);
      }
      void main() {
        vec3 d = normalize(dir);
        vec3 c = skyColor(d);
        if (flat_ > 0.5) {
          if (d.y > 0.02) {
            float k = cloudCover(cameraPosition.xz + d.xz / d.y * ${CLOUDS.base.toFixed(1)});
            float body = smoothstep(0.12, 0.6, k) * smoothstep(0.02, 0.16, d.y);
            c = mix(c, (0.7 * skyPower + sunColor * whole) * (1.0 - 0.25 * k), body * 0.85);
          }
          // Below the horizon is the ground, which throws light back up.
          c = mix(c, land * skyPower, smoothstep(0.0, -0.06, d.y));
        } else {
          if (stars > 0.01 && d.y > 0.0) {
            c += vec3(0.85, 0.92, 1.0) * starAt(d) * stars * smoothstep(0.0, 0.25, d.y) * 0.5;
          }
          // The sun's face, and it is hot enough to flare.
          float s = dot(d, sunDir);
          c += sunColor * smoothstep(${(1 - (1 - SUN_EDGE) * 1.6).toFixed(8)}, ${SUN_EDGE.toFixed(8)}, s) * 60.0;
        }
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(VIEW.far * 0.9, 48, 24),
    material,
  );
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  dome.onBeforeRender = (_renderer, _scene, camera) => {
    flat.value = camera === eye ? 0 : 1;
    material.uniformsNeedUpdate = true;
  };
  return dome;
}

/** The light that comes from the whole sky at once, for everything that is
 *  not in the sun and for whatever is shiny enough to reflect it. Whoever asks
 *  for another gets rid of the last one. */
export function skyLight(
  renderer: THREE.WebGLRenderer,
  dome: THREE.Mesh,
): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const parent = dome.parent;
  scene.add(dome);
  const was = dome.position.clone();
  dome.position.set(0, 0, 0);
  const maker = new THREE.PMREMGenerator(renderer);
  const made = maker.fromScene(scene, 0, 1, VIEW.far);
  maker.dispose();
  scene.remove(dome);
  parent?.add(dome);
  dome.position.copy(was);
  return made;
}
