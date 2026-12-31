import * as THREE from "three";
import {HEADLIGHTS} from "../config";
import {air} from "../render/air";
import {beams} from "../render/beams";

// Headlights: what is seen of the lamps themselves when they are on, which is a
// bright glass and a glare round it, and telling render/beams.ts where they are.

/** What sort it is, where the middle of its glass is, how big that is across the
 *  middle, and how far it is turned out from straight ahead, all in metres. */
export type Lamp = readonly [
  keyof typeof HEADLIGHTS.sorts,
  number,
  number,
  number,
  number,
  number,
];

const NAME = "lamps";

let made: THREE.ShaderMaterial | null = null;
const material = (): THREE.ShaderMaterial =>
  (made ??= new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      lamps: air.lamps,
      // They shine by themselves, and are no brighter to an eye open wide.
      exposure: air.exposure,
    },
    vertexShader: /* glsl */ `
      attribute vec4 lamp;
      varying vec2 vAt;
      varying float vGlare;
      varying float vShow;
      void main() {
        vAt = position.xy;
        vGlare = lamp.w > 0.0 ? 1.0 : 0.0;
        vec4 middle = modelViewMatrix * vec4(lamp.xyz, 1.0);
        vec3 ahead = normalize((modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0)).xyz);
        float faces = dot(ahead, normalize(-middle.xyz));
        if (vGlare > 0.5) {
          // Always square to the eye, a little nearer than the car, and
          // still a dot of light from the far end of the road.
          float size = lamp.w * ${HEADLIGHTS.glare.toFixed(1)} + 0.012 * length(middle.xyz);
          middle.xyz *= 1.0 - min(0.3, 0.2 / length(middle.xyz));
          middle.xy += position.xy * size;
          vShow = pow(max(0.0, faces), 2.5);
        } else {
          middle = modelViewMatrix * vec4(lamp.xyz + vec3(position.xy * -lamp.w, -0.012), 1.0);
          vShow = smoothstep(-0.05, 0.25, faces);
        }
        gl_Position = projectionMatrix * middle;
      }`,
    fragmentShader: /* glsl */ `
      uniform float lamps, exposure;
      varying vec2 vAt;
      varying float vGlare;
      varying float vShow;
      void main() {
        float r = dot(vAt, vAt);
        if (r > 1.0) discard;
        float bright = vGlare > 0.5
          ? 0.75 * exp(-r * 7.0) * (1.0 - r)
          : 5.0 - 2.0 * r;
        vec3 warm = mix(vec3(1.0, 0.93, 0.8), vec3(1.0, 0.78, 0.5), vGlare);
        gl_FragColor = vec4(warm * bright * vShow * lamps / exposure, 1.0);
      }`,
  }));

/** The glow of all the lamps on one thing, which is not seen until it is lit.
 *  A copy of it is as good: where they are goes with it. */
export function lampsOf(all: ReadonlyArray<Lamp>): THREE.Mesh {
  const at: Array<number> = [];
  const lamp: Array<number> = [];
  for (const [, x, y, z, across] of all) {
    // Less than nothing for the glass, and more for the glare round it.
    for (const size of [-across / 2, across / 2]) {
      for (const [a, b] of [
        ...[
          [-1, -1],
          [1, -1],
          [1, 1],
        ],
        ...[
          [-1, -1],
          [1, 1],
          [-1, 1],
        ],
      ]) {
        at.push(a, b, 0);
        lamp.push(x, y, z, size);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("lamp", new THREE.Float32BufferAttribute(lamp, 4));
  const mesh = new THREE.Mesh(g, material());
  mesh.name = NAME;
  mesh.userData.lamps = all;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 8;
  return mesh;
}

export const findLamps = (on: THREE.Object3D): THREE.Object3D | null =>
  on.getObjectByName(NAME) ?? null;

const spot = new THREE.Vector3();
const way = new THREE.Vector3();
let lit: ReadonlyArray<THREE.Object3D> = [];

function add(on: THREE.Object3D, lamp: Lamp, share: number): void {
  const n = beams.beamCount.value;
  if (n >= HEADLIGHTS.most) {
    return;
  }
  const [sort, x, y, z, , out] = lamp;
  const {power, wide, down} = HEADLIGHTS.sorts[sort];
  spot.set(x, y, z).applyMatrix4(on.matrixWorld);
  way.set(out, -down, -1).transformDirection(on.matrixWorld);
  beams.beamAt.value[n].set(
    spot.x,
    spot.y,
    spot.z,
    power * share * air.lamps.value,
  );
  beams.beamTo.value[n].set(way.x, way.y, way.z, wide);
  beams.beamCount.value = n + 1;
}

/**
 * Lights them, if it is dark. Each lamp of whatever they are on has a beam of
 * its own; of the `others` in a race, all that are on one are taken together.
 */
export function shine(
  mine: THREE.Object3D | null,
  others: ReadonlyArray<THREE.Object3D>,
): void {
  lit.forEach(one => (one.visible = false));
  dim();
  const dark = air.lamps.value > 0.01;
  lit = dark ? [...(mine ? [mine] : []), ...others] : [];
  if (!lit.length) {
    return;
  }
  for (const one of lit) {
    one.visible = true;
    one.updateWorldMatrix(true, false);
    const all = one.userData.lamps as ReadonlyArray<Lamp>;
    if (one === mine) {
      all.forEach(lamp => add(one, lamp, 1));
    } else {
      const [sort, , y, z, across] = all[0];
      add(one, [sort, 0, y, z, across, 0], Math.min(2, all.length));
    }
  }
  // They are round whoever is playing, and those far off are only glare.
  const {x, y, z} = beams.beamAt.value[0];
  beams.beamBall.value.set(x, y, z, HEADLIGHTS.reach);
}

/** For drawing what is not in the town, and stands where the town is. */
export function dim(): void {
  beams.beamCount.value = 0;
  beams.burnAt.value.w = 0;
}
