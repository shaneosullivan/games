import * as THREE from "three";
import {GREEN, TREMOR} from "../config";
import {rng} from "../render/builder";
import {dress} from "../render/lit";
import {MapData} from "./mapData";
import {SHORE_GLSL} from "./shore";
import {ROADSIDE_GLSL} from "./streets";
import {GROUND_GLSL} from "./water";

/**
 * Blades of grass round the camera's feet.
 *
 * There are only ever enough for a circle a stone's throw across. As the
 * camera moves each tuft that falls out of the back of the circle turns up
 * at the front; which spot it lands on, how tall it is there and whether
 * anything grows there at all is worked out on the graphics card from the
 * same pictures the ground is painted from.
 */
export function buildGrass(
  map: MapData,
  count: number,
  /** Each blade in two pieces with a bend between them, or only one. */
  bent: boolean,
  heights: THREE.Texture,
  colour: THREE.Texture,
  made: THREE.Texture,
  mask: THREE.DataTexture,
  shoreEdge: THREE.DataTexture,
): {
  mesh: THREE.Mesh;
  /** Draw only this share of it. */
  thin(share: number): void;
  update(eye: THREE.Vector3, above: number): void;
} {
  const g = map.ground;
  const random = rng(8080);
  const position: Array<number> = [];
  const normal: Array<number> = [];
  // One tuft: a handful of blades, each bent over in two pieces or leaning in one.
  for (let k = 0; k < 6; k++) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * 0.16;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const way = random() * Math.PI * 2;
    const ux = Math.cos(way);
    const uz = Math.sin(way);
    const tall = 0.6 + random() * 0.6;
    const bend = 0.1 + random() * 0.25;
    const wide = 0.011;
    const at = (t: number, side: number): [number, number, number] => [
      x + ux * side * wide * (1 - t) - uz * bend * t * t,
      tall * t * (1 - bend * 0.4 * t),
      z + uz * side * wide * (1 - t) + ux * bend * t * t,
    ];
    const p = [at(0, -1), at(0, 1), at(0.5, 1), at(0.5, -1), at(1, 0)];
    for (const i of bent ? [0, 1, 2, 0, 2, 3, 3, 2, 4] : [0, 1, 4]) {
      position.push(...p[i]);
      normal.push(-uz * 0.35, 1, ux * 0.35);
    }
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(position), 3),
  );
  geometry.setAttribute(
    "normal",
    new THREE.BufferAttribute(new Float32Array(normal), 3),
  );
  const spots = new Float32Array(count * 4);
  for (let i = 0; i < spots.length; i++) {
    spots[i] = random();
  }
  geometry.setAttribute("spot", new THREE.InstancedBufferAttribute(spots, 4));
  geometry.instanceCount = count;

  const middle = {value: new THREE.Vector3()};
  const wide = (g.width - 1) * g.cell;
  const deep = (g.height - 1) * g.cell;
  const reach = GREEN.grassReach.toFixed(1);
  const material = dress(
    new THREE.MeshStandardMaterial({roughness: 0.8, side: THREE.DoubleSide}),
    {
      whole: true,
      uniforms: {
        middle,
        groundHeights: {value: heights},
        groundColour: {value: colour},
        madeOf: {value: made},
        roadMask: {value: mask},
        shoreEdge: {value: shoreEdge},
      },
      vertexPars: /* glsl */ `
        attribute vec4 spot;
        uniform vec3 middle;
        uniform sampler2D groundColour;
        uniform sampler2D madeOf;
        ${ROADSIDE_GLSL(g)}
        ${SHORE_GLSL(g)}
        varying vec3 vGrass;
        varying float vTip;
        ${GROUND_GLSL(g)}`,
      vertex: /* glsl */ `
        {
          // Crowded near the camera, thinning toward the edge.
          float wide = 2.0 * ${reach} * mix(0.3, 1.0, step(0.45, spot.z));
          vec2 at = mod(spot.xy * wide - middle.xz, wide) - wide * 0.5 + middle.xz;
          float away = distance(at, middle.xz);
          vec2 uv2 = (at - vec2(${g.x0.toFixed(1)}, ${g.z0.toFixed(1)})) / vec2(${wide.toFixed(1)}, ${deep.toFixed(1)});
          vec2 flipped = vec2(uv2.x, 1.0 - uv2.y);
          vec3 k = textureLod(madeOf, flipped, 0.0).rgb;
          float outside = roadsideAt(at);
          vec3 c = textureLod(groundColour, flipped, 0.0).rgb;
          float grows = step(max(k.r, max(k.g, k.b)), 0.3) * smoothstep(-0.1, 0.5, outside);
          float y = groundAt(at);
          grows *= step(0.2, inlandOf(at)) * step(1.5, y) * smoothstep(${reach}, ${reach} * 0.7, away);
          // Mown where the picture is even green; rough by the verges.
          float rough = smoothstep(4.0, 0.6, outside);
          float tall = (0.1 + 0.16 * spot.w * spot.w + 0.12 * rough) * grows;
          float a = spot.w * 41.0;
          vec3 p = vec3(cos(a) * transformed.x - sin(a) * transformed.z, transformed.y, sin(a) * transformed.x + cos(a) * transformed.z);
          p.xz *= grows * (0.8 + away * 0.05);
          p.y *= tall;
          float sway = sin(airTime * 1.9 + at.x * 0.6 + at.y * 0.35) + 0.5 * sin(airTime * 3.7 + at.x * 1.7);
          p.x += sway * 0.028 * transformed.y * transformed.y * grows;
          if (quakeAt.w > 0.0) {
            // Thrown about by the ground, and up on the back of each ripple.
            vec2 off = at - quakeAt.xz;
            vec2 wave = quakeWave(off);
            vec2 shiver = vec2(sin(airTime * 47.0 + a * 9.0), cos(airTime * 41.0 + a * 7.0));
            p.xz += (off / max(length(off), 0.01) * wave.x + shiver * 0.6 * length(wave))
              * ${TREMOR.grass.toFixed(3)} * transformed.y * grows;
            p.y *= 1.0 + 0.35 * wave.x;
          }
          transformed = vec3(at.x, y - 0.015, at.y) + p;
          vTip = position.y;
          vGrass = c * (0.8 + 0.35 * fract(spot.w * 7.0));
        }`,
      fragmentPars: "varying vec3 vGrass; varying float vTip;",
      colour:
        "diffuseColor.rgb = vGrass * vec3(0.8, 0.76, 0.6) * mix(0.42, 1.25, clamp(vTip, 0.0, 1.0));",
      bend: "normal = normalize(vNormal);",
    },
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    thin(share) {
      geometry.instanceCount = Math.round(count * share);
    },
    update(eye, above) {
      middle.value.copy(eye);
      mesh.visible = above < GREEN.grassReach && geometry.instanceCount > 0;
    },
  };
}
