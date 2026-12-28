import * as THREE from "three";
import {CLOUDS, SKY, VIEW} from "../config";
import {COVER_GLSL, SKY_GLSL, air} from "../render/air";
import {SUN_EDGE} from "../render/picture";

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
      varying vec3 dir;
      ${SKY_GLSL}
      ${COVER_GLSL}
      void main() {
        vec3 d = normalize(dir);
        vec3 c = skyColor(d);
        if (flat_ > 0.5) {
          if (d.y > 0.02) {
            float k = cloudCover(cameraPosition.xz + d.xz / d.y * ${CLOUDS.base.toFixed(1)});
            float body = smoothstep(0.12, 0.6, k) * smoothstep(0.02, 0.16, d.y);
            c = mix(c, vec3(1.45, 1.42, 1.4) * (1.0 - 0.25 * k), body * 0.85);
          }
          // Below the horizon is the ground, which throws light back up.
          c = mix(c, land * 1.15, smoothstep(0.0, -0.06, d.y));
        } else {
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
 *  not in the sun and for whatever is shiny enough to reflect it. */
export function skyLight(
  renderer: THREE.WebGLRenderer,
  dome: THREE.Mesh,
): THREE.Texture {
  const scene = new THREE.Scene();
  const parent = dome.parent;
  scene.add(dome);
  const maker = new THREE.PMREMGenerator(renderer);
  const texture = maker.fromScene(scene, 0, 1, VIEW.far).texture;
  maker.dispose();
  scene.remove(dome);
  parent?.add(dome);
  return texture;
}
