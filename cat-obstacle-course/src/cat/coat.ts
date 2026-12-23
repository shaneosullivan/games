import * as THREE from "three";
import {EYE} from "./sculpt";

/**
 * The coat: what colour the cat is at every point, how long the fur is there
 * and which way it lies; and the material that grows it.
 *
 * The fur is the skin drawn again and again, each copy a little further out
 * and with more of it missing, so that what is left lines up into hairs.
 */

/** How many copies. Fewer and the hairs come apart into dots at the edge. */
export const FUR_LAYERS = 14;

const GINGER = new THREE.Color(0xc65c14);
const LIGHT = new THREE.Color(0xe08c36);
const STRIPE = new THREE.Color(0x6f2806);
const CREAM = new THREE.Color(0xf6e6d0);
const PINK = new THREE.Color(0xe8948f);

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Slow wobble, so no two stripes are the same. */
function wander(x: number, y: number, z: number): number {
  return (
    Math.sin(x * 17 + z * 11) * 0.5 +
    Math.sin(y * 23 - z * 7 + 1.3) * 0.35 +
    Math.sin(z * 31 + x * 29) * 0.25
  );
}

export function growCoat(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const count = pos.count;
  const colour = new Float32Array(count * 3);
  const fur = new Float32Array(count * 4);
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  const lie = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const side = Math.abs(x);
    n.fromBufferAttribute(nor, i);
    const w = wander(x, y, z);

    const isTail = z < -0.5 && y > 0.5;
    const isHead = z > 0.4 && y > 0.7;
    const isEar = y > 0.985 && isHead;
    const isLeg = !isTail && y < 0.4 && side > 0.05;

    let stripe = 0;
    let cream = 0;
    let len = 0.036;
    lie.set(0, -0.4, -1);
    if (isTail) {
      stripe = smooth(0.1, 0.6, Math.sin(z * 34 + w * 0.5));
      cream = smooth(-1.2, -1.245, z);
      len = 0.044;
      lie.set(0, 0, -1);
    } else if (isEar) {
      len = 0.009;
      lie.set(0, 1, 0);
    } else if (isHead) {
      // Three lines up the forehead, and whisker-lines back along the cheek.
      const brow =
        smooth(0.35, 0.8, Math.cos(x * 105 + w * 0.35)) *
        smooth(0.905, 0.94, y) *
        (1 - smooth(0.085, 0.1, side));
      const cheek =
        smooth(0.35, 0.8, Math.sin(y * 78 + z * 20 + w * 0.4)) *
        smooth(0.115, 0.14, side) *
        (1 - smooth(0.86, 0.9, y));
      const nape =
        smooth(0.2, 0.7, Math.cos(x * 60 + w * 0.5)) * smooth(0.44, 0.38, z);
      stripe = Math.max(brow, cheek, nape);
      const muzzle =
        Math.hypot(x * 0.95, (y - 0.755) * 1.15, (z - 0.66) * 0.9) + w * 0.004;
      cream = 1 - smooth(0.075, 0.1, muzzle);
      cream = Math.max(cream, 1 - smooth(0.7, 0.74, y));
      // A pale line round each eye, which is what makes them look big.
      const eye = Math.hypot(side - EYE.x, y - EYE.y, z - EYE.z);
      cream = Math.max(cream, (1 - smooth(0.062, 0.08, eye)) * 0.75);
      lie.set(x * 2.4, (y - 0.8) * 1.6 - 0.1, z - 0.72);
      len = 0.007 + 0.02 * smooth(0.1, 0.24, Math.hypot(x, y - 0.79, z - 0.66));
      len += 0.016 * smooth(0.1, 0.16, side) * (1 - smooth(0.76, 0.88, y));
      len = 0.009 + (len - 0.009) * (1 - smooth(0.9, 0.985, y));
    } else if (isLeg) {
      const rings = smooth(0.1, 0.65, Math.sin(y * 62 + w * 0.7));
      stripe = rings * smooth(0.09, 0.14, y) * smooth(-0.3, 0.2, n.x * x * 9);
      cream = 1 - smooth(0.085, 0.115, y + w * 0.012);
      cream = Math.max(cream, smooth(0.35, 0.8, -n.x * Math.sign(x)) * 0.5);
      len = 0.007 + 0.022 * smooth(0.08, 0.34, y);
      lie.set(0, -1, -0.25);
    } else {
      // Down the flanks from a dark line along the back.
      const flank = smooth(
        -0.05,
        0.6,
        Math.sin(z * 37 + side * 7 + w * 0.95) + 0.12 * w,
      );
      const spineLine = 1 - smooth(0.014, 0.034, side + w * 0.006);
      stripe = Math.max(
        flank * smooth(0.4, 0.52, y),
        spineLine * smooth(0.55, 0.62, y),
      );
      cream = smooth(0.25, 0.75, -n.y + w * 0.08);
      const bib = smooth(0.27, 0.36, z) * (1 - smooth(0.6, 0.7, y));
      cream = Math.max(cream, bib * (1 - smooth(0.07, 0.12, side)));
      len = 0.036 + 0.026 * bib;
    }

    c.copy(LIGHT).lerp(GINGER, 0.45 + 0.4 * smooth(0.35, 0.62, y));
    c.lerp(STRIPE, stripe * 0.85);
    c.lerp(CREAM, Math.max(0, Math.min(1, cream)));
    if (isEar) {
      // Facing forward up here can only be the inside of an ear.
      const inner = smooth(0.25, 0.6, n.z);
      c.lerp(PINK, inner * 0.85);
      len = 0.009 - inner * 0.004;
    }
    c.toArray(colour, i * 3);

    // Laid along the skin, not into it.
    lie.addScaledVector(n, -lie.dot(n));
    if (lie.lengthSq() > 1e-6) {
      lie.normalize();
    }
    fur.set([lie.x, lie.y, lie.z, len], i * 4);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  geo.setAttribute("fur", new THREE.BufferAttribute(fur, 4));
}

const NOISE = /* glsl */ `
float furHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1130, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float furNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(furHash(i), furHash(i + vec3(1,0,0)), f.x),
        mix(furHash(i + vec3(0,1,0)), furHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(furHash(i + vec3(0,0,1)), furHash(i + vec3(1,0,1)), f.x),
        mix(furHash(i + vec3(0,1,1)), furHash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}`;

/** A skin and the fur on it, both hung on the same bones. */
export function dressInFur(
  geo: THREE.BufferGeometry,
  skeleton: THREE.Skeleton,
  layers: number,
  fine = 1,
): Array<THREE.SkinnedMesh> {
  const skin = new THREE.SkinnedMesh(geo, coatMaterial(false, fine));
  skin.castShadow = true;
  const shells = new THREE.InstancedBufferGeometry();
  shells.index = geo.index;
  for (const name of Object.keys(geo.attributes)) {
    shells.setAttribute(name, geo.attributes[name]);
  }
  const heights = new Float32Array(layers);
  for (let i = 0; i < layers; i++) {
    heights[i] = (i + 1) / layers;
  }
  shells.setAttribute("shell", new THREE.InstancedBufferAttribute(heights, 1));
  shells.instanceCount = layers;
  const fur = new THREE.SkinnedMesh(shells, coatMaterial(true, fine));
  for (const mesh of [skin, fur]) {
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.receiveShadow = true;
    // Its bounds are those of the animal standing, and it does not stay so.
    mesh.frustumCulled = false;
  }
  return [skin, fur];
}

/** The skin under the fur; and, with `shells`, the fur. */
export function coatMaterial(
  shells: boolean,
  /** For an animal sculpted at one size and drawn at another. */
  fine = 1,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    envMapIntensity: 0.9,
  });
  // Each hair fades at its edge by covering part of a pixel, which needs no
  // sorting and cannot shimmer the way cut-outs do.
  mat.alphaToCoverage = shells;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         attribute vec4 fur;
         ${shells ? "attribute float shell;" : "const float shell = 0.0;"}
         varying float vShell;
         varying vec3 vSkin;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         vShell = shell;
         vSkin = position;
         // Out, and then more and more over in the way it lies.
         transformed += normal * fur.w * shell * (1.0 - 0.35 * shell)
           + fur.xyz * fur.w * shell * shell * 0.95;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         varying float vShell;
         varying vec3 vSkin;
         ${NOISE}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         // Hairs finer than a pixel would only sparkle, so from far off they
         // give way to the coarser tufts, and those to a plain soft edge.
         float hairPx = length(fwidth(vSkin)) * ${fine.toFixed(2)};
         float hair = mix(furNoise(vSkin * ${(260 * fine).toFixed(1)}), 0.5, smoothstep(0.0025, 0.008, hairPx)) * 0.8
           + mix(furNoise(vSkin * ${(75 * fine).toFixed(1)}), 0.5, smoothstep(0.008, 0.024, hairPx)) * 0.27;
         ${
           shells
             ? `float hairEdge = vShell * 0.86 + 0.1;
                diffuseColor.a = smoothstep(hairEdge - 0.14, hairEdge + 0.14, hair);
                if (diffuseColor.a < 0.06) discard;`
             : ""
         }
         // Dark down at the roots, bright at the tips, and no two hairs quite
         // the same.
         diffuseColor.rgb *= mix(0.55, 0.94, vShell) * (0.82 + 0.36 * hair);`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
         // Hair is not a sheet of plastic, and at the edge of the cat every
         // layer would otherwise shine like one.
         material.specularColor = vec3(0.012);
         material.specularF90 = 0.08;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `// Light coming through the fur round the edge of it.
         float furRim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
         outgoingLight += diffuseColor.rgb * furRim * 0.03 * (0.3 + 0.7 * vShell);
         #include <opaque_fragment>
         ${shells ? "gl_FragColor.a = diffuseColor.a;" : ""}`,
      );
  };
  mat.customProgramCacheKey = () => `${shells ? "fur" : "skin"}-${fine}`;
  return mat;
}
