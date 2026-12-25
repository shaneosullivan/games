import * as THREE from "three";
import type {Breed} from "./breeds";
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

/** Where the ginger cat is white: its muzzle, and all four legs, as if it had
 *  waded through milk. */
function white(x: number, y: number, z: number, w: number): number {
  const muzzle = Math.hypot(x * 0.95, (y - 0.755) * 1.1, (z - 0.67) * 0.9);
  if (y > 0.65) {
    return 1 - smooth(0.082, 0.1, muzzle + w * 0.004);
  }
  // Higher up in front than behind, where the thigh is still ginger.
  const top = z > 0 ? 0.4 : 0.31;
  const leg =
    smooth(0.03, 0.055, Math.abs(x)) *
    Math.max(smooth(0.05, 0.09, z), smooth(-0.13, -0.18, z));
  return leg * (1 - smooth(-0.012, 0.012, y - top + w * 0.01));
}

/** Its markings: rings about the middle of each side, and bars across the
 *  shoulder. Broad and soft, and not a tiger's lines. */
function swirl(y: number, z: number, w: number): number {
  const out = Math.hypot((z + 0.13) * 0.8, y - 0.54);
  const rings = smooth(-0.05, 0.75, Math.sin(out * 78 + w * 0.7 + 1.2));
  const bars = smooth(0, 0.7, Math.sin(z * 58 + y * 16 + w * 0.8));
  const shoulder = smooth(0.08, 0.15, z);
  return (rings + (bars - rings) * shoulder) * smooth(0.4, 0.46, y);
}

/** Can be done again to the same skin, for a different cat. */
export function growCoat(geo: THREE.BufferGeometry, breed: Breed): void {
  const {pattern} = breed;
  const tiger = pattern === "tiger";
  const [BACK, SIDE, MARK, PALE, EAR] = [
    breed.back,
    breed.side,
    breed.mark,
    breed.pale,
    breed.ear,
  ].map(hex => new THREE.Color(hex));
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
    /** How far into the dark ends of a Siamese: ears, mask, legs and tail. */
    let point = 0;
    let cream = 0;
    let len = 0.036;
    lie.set(0, -0.4, -1);
    if (isTail) {
      stripe = smooth(0.1, 0.6, Math.sin(z * 34 + w * 0.5));
      cream = smooth(-1.2, -1.245, z);
      if (tiger) {
        // A tiger's tail ends in black.
        stripe = Math.max(stripe, cream);
        cream = 0;
      }
      point = smooth(-0.5, -0.66, z);
      len = 0.044;
      lie.set(0, 0, -1);
    } else if (isEar) {
      len = 0.009;
      point = 1;
      // Black behind, with a pale spot in the middle of it.
      stripe = tiger ? smooth(0.1, -0.2, n.z) : 0;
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
      point =
        1 -
        smooth(0.15, 0.215, Math.hypot(x, (y - 0.8) * 1.05, (z - 0.66) * 0.8));
      if (tiger) {
        // White cheeks and brows, and the stripes go over the white.
        const ruff = smooth(0.13, 0.155, side) * (1 - smooth(0.8, 0.84, y));
        cream = Math.max(cream, ruff);
        stripe *= 1 - (1 - smooth(0.075, 0.1, muzzle));
        cream *= 1 - stripe;
      }
      lie.set(x * 2.4, (y - 0.8) * 1.6 - 0.1, z - 0.72);
      len = 0.007 + 0.02 * smooth(0.1, 0.24, Math.hypot(x, y - 0.79, z - 0.66));
      len += 0.016 * smooth(0.1, 0.16, side) * (1 - smooth(0.76, 0.88, y));
      len = 0.009 + (len - 0.009) * (1 - smooth(0.9, 0.985, y));
    } else if (isLeg) {
      const rings = smooth(0.1, 0.65, Math.sin(y * 62 + w * 0.7));
      stripe = rings * smooth(0.09, 0.14, y) * smooth(-0.3, 0.2, n.x * x * 9);
      cream = 1 - smooth(0.085, 0.115, y + w * 0.012);
      cream = Math.max(cream, smooth(0.35, 0.8, -n.x * Math.sign(x)) * 0.5);
      point = 1 - smooth(0.17, 0.4, y + w * 0.02);
      len = 0.007 + 0.022 * smooth(0.08, 0.34, y);
      lie.set(0, -1, -0.25);
    } else {
      // Down the flanks from a dark line along the back.
      const flank = smooth(
        -0.05,
        0.6,
        Math.sin(z * 37 + side * 7 + w * 0.95) + 0.12 * w - (tiger ? 0.22 : 0),
      );
      const spineLine = 1 - smooth(0.014, 0.034, side + w * 0.006);
      stripe = Math.max(
        flank * smooth(tiger ? 0.34 : 0.4, tiger ? 0.42 : 0.52, y),
        spineLine * smooth(0.55, 0.62, y),
      );
      cream = smooth(tiger ? 0.05 : 0.25, tiger ? 0.5 : 0.75, -n.y + w * 0.08);
      const bib = smooth(0.27, 0.36, z) * (1 - smooth(0.6, 0.7, y));
      cream = Math.max(cream, bib * (1 - smooth(0.07, 0.12, side)));
      if (tiger) {
        // A white front, and not one great black patch where stripes meet.
        stripe *= 1 - bib;
      }
      len = 0.036 + 0.026 * bib;
    }

    c.copy(SIDE).lerp(BACK, 0.45 + 0.4 * smooth(0.35, 0.62, y));
    cream = Math.max(0, Math.min(1, cream));
    if (tiger) {
      c.lerp(MARK, stripe);
      c.lerp(PALE, cream * (1 - stripe));
    } else if (pattern === "swirled") {
      const trunk = !isTail && !isHead && !isLeg;
      const bands = isTail ? smooth(0, 0.6, Math.sin(z * 42 + w * 0.6)) : 0;
      const marks = trunk ? swirl(y, z, w) : isTail ? bands : stripe * 0.8;
      c.lerp(MARK, marks * 0.48);
      // Only a little lighter underneath.
      c.lerp(SIDE, trunk ? cream * 0.7 : 0);
      c.lerp(PALE, isTail || isEar ? 0 : white(x, y, z, w));
    } else {
      const trunk = !isTail && !isHead && !isLeg;
      c.lerp(PALE, trunk ? cream : 0);
      if (pattern !== "plain") {
        c.lerp(MARK, point * 0.94);
      }
      if (pattern === "mitted") {
        // White gloves, and a white V turned upside down on the face.
        const glove = isLeg ? 1 - smooth(0.12, 0.15, y + w * 0.01) : 0;
        const blaze =
          isHead && !isEar
            ? (1 - smooth(0, 0.016, side - 0.012 - (0.92 - y) * 0.42)) *
              smooth(0.52, 0.58, z)
            : 0;
        c.lerp(PALE, Math.max(glove, blaze));
      }
    }
    if (isEar) {
      // Facing forward up here can only be the inside of an ear.
      const inner = smooth(0.25, 0.6, n.z);
      c.lerp(EAR, inner * 0.85);
      len = 0.009 - inner * 0.004;
    }
    c.toArray(colour, i * 3);

    // Laid along the skin, not into it.
    lie.addScaledVector(n, -lie.dot(n));
    if (lie.lengthSq() > 1e-6) {
      lie.normalize();
    }
    // Long fur is longest on the body and tail; on the face it would hide it.
    const shaggy = isHead ? 1 + (breed.shaggy - 1) * 0.35 : breed.shaggy;
    fur.set([lie.x, lie.y, lie.z, len * shaggy], i * 4);
  }
  // Written over where there is one already: the fur shares it with the skin.
  for (const [name, values, size] of [
    ["color", colour, 3],
    ["fur", fur, 4],
  ] as const) {
    const old = geo.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (old) {
      old.copyArray(values);
      old.needsUpdate = true;
    } else {
      geo.setAttribute(name, new THREE.BufferAttribute(values, size));
    }
  }
}

/** Reddens the feet of a cat, from 0 to 1, over the top of whatever colour they
 *  are: `coat` is that, as growCoat left it. */
export function redden(
  geo: THREE.BufferGeometry,
  coat: Float32Array,
  hex: number,
  much: number,
): void {
  const pos = geo.attributes.position;
  const colour = geo.getAttribute("color") as THREE.BufferAttribute;
  const red = new THREE.Color(hex).toArray();
  for (let i = 0; i < pos.count; i++) {
    // Only feet are this low down on a cat that is standing.
    const share = much * (1 - smooth(0.1, 0.17, pos.getY(i)));
    if (pos.getY(i) < 0.17) {
      for (let n = 0; n < 3; n++) {
        const was = coat[i * 3 + n];
        colour.setComponent(i, n, was + (red[n] - was) * share);
      }
    }
  }
  colour.needsUpdate = true;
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
  shells.setAttribute(
    "shell",
    new THREE.InstancedBufferAttribute(new Float32Array(layers), 1),
  );
  thinFur(shells, layers);
  const fur = new THREE.SkinnedMesh(shells, coatMaterial(true, fine));
  for (const mesh of [skin, fur]) {
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.receiveShadow = true;
    // Room for it lying, leaping and sitting up. Left to itself three works
    // this out from every point of the skin, and only once.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 2.2);
  }
  return [skin, fur];
}

/**
 * The same skin with fewer triangles in it, for the plain way of drawing.
 *
 * Every point near enough to another is swapped for it, and the triangles that
 * shuts up are left out. The points themselves stay as they are, so it bends,
 * and can be made into another kind of cat, just as before. `finer` is where
 * to leave alone: the face, which is what everybody looks at.
 */
export function coarser(
  geo: THREE.BufferGeometry,
  cell: number,
  finer: (x: number, y: number, z: number) => boolean,
): THREE.BufferAttribute {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const chosen = new Map<string, number>();
  const instead = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (finer(x, y, z)) {
      instead[i] = i;
      continue;
    }
    // The two sides of an ear are near each other and are not the same.
    const key = [
      ...[x, y, z].map(v => Math.floor(v / cell)),
      ...[nor.getX(i), nor.getY(i), nor.getZ(i)].map(v => (v > 0 ? 1 : 0)),
    ].join();
    const first = chosen.get(key);
    if (first === undefined) {
      chosen.set(key, i);
    }
    instead[i] = first ?? i;
  }
  const from = geo.index!;
  const kept: Array<number> = [];
  for (let i = 0; i < from.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(n => instead[from.getX(i + n)]);
    if (a !== b && b !== c && c !== a) {
      kept.push(a, b, c);
    }
  }
  return new THREE.BufferAttribute(new Uint16Array(kept), 1);
}

/** Draws only so many of the layers, spread out over the same depth of fur. */
export function thinFur(shells: THREE.BufferGeometry, layers: number): void {
  const height = shells.getAttribute("shell") as THREE.BufferAttribute;
  for (let i = 0; i < layers; i++) {
    height.setX(i, (i + 1) / layers);
  }
  height.needsUpdate = true;
  (shells as THREE.InstancedBufferGeometry).instanceCount = layers;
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
  mat.userData = {plain: shells ? "fur" : "skin", fine};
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
         // Less still on black fur, where a little shine is all there is to see
         // and turns it grey.
         float furLit = smoothstep(0.0, 0.05, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
         material.specularColor = vec3(0.012 * (0.15 + 0.85 * furLit));
         material.specularF90 = 0.08 * (0.15 + 0.85 * furLit);`,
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
