import * as THREE from "three";
import {mergeVertices} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {Kit} from "../fair/kit";
import {dress} from "../render/lit";

// What a sheep is made of: what is under the wool, a head, a leg, and lumps of
// wool that come off one at a time. Each looks along -z, with its feet at 0.

/** Where each lump of the wool is, and how big: along one side of it, along the
 *  other, and then its chest and its tail. */
export const LUMPS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-0.13, 0.57, -0.33, 0.235],
  [-0.14, 0.58, -0.11, 0.245],
  [-0.14, 0.58, 0.12, 0.245],
  [-0.13, 0.57, 0.34, 0.235],
  [0, 0.54, -0.46, 0.2],
  [0.13, 0.57, 0.34, 0.235],
  [0.14, 0.58, 0.12, 0.245],
  [0.14, 0.58, -0.11, 0.245],
  [0.13, 0.57, -0.33, 0.235],
  [0, 0.57, 0.49, 0.2],
];
/** After so many of them it turns its other side. */
export const HALF = 5;

export const NECK = [0, 0.64, -0.5] as const;
export const HIPS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.12, 0.36, -0.32],
  [0.12, 0.36, -0.32],
  [-0.12, 0.36, 0.34],
  [0.12, 0.36, 0.34],
];

/** A lump of wool, 1 across from its middle, and curly. */
export function lump(): THREE.BufferGeometry {
  const round = new THREE.IcosahedronGeometry(1, 9);
  round.deleteAttribute("uv");
  round.deleteAttribute("normal");
  const shape = mergeVertices(round, 1e-4);
  const at = shape.getAttribute("position");
  const count = at.count;
  const shades = new Float32Array(count * 3);
  const p = new THREE.Vector3();
  for (let n = 0; n < count; n++) {
    p.fromBufferAttribute(at, n);
    const curl =
      Math.sin(p.x * 10.3 + 1.1 * Math.sin(p.y * 5)) *
        Math.sin(p.y * 10.9 + 1.3 * Math.sin(p.z * 6)) *
        Math.sin(p.z * 10.1 + 0.9) +
      0.5 * Math.sin(p.x * 17 + p.z * 4) * Math.sin(p.y * 16 - p.z * 9);
    const up = 1 + 0.085 * curl;
    at.setXYZ(n, p.x * up, p.y * up, p.z * up);
    // Darker down between the curls.
    const light = 0.78 + 0.22 * Math.min(1, Math.max(0, 0.5 + curl));
    shades.fill(light, n * 3, n * 3 + 3);
  }
  shape.setAttribute("color", new THREE.BufferAttribute(shades, 3));
  shape.computeVertexNormals();
  return shape;
}

export function parts(): {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
} {
  const pink = 0xf0dcc8;
  const body = new Kit()
    .ball(0.23, pink, [0, 0.53, 0], [0.92, 0.96, 1.95])
    .ball(0.2, pink, [0, 0.53, -0.3], [0.9, 1, 1])
    .ball(0.145, pink, [0, 0.6, -0.47], [0.85, 1.15, 1.25], [0.6, 0, 0])
    .ball(0.05, pink, [0, 0.5, 0.46], [0.8, 2.2, 0.8]);
  const face = 0xffffff;
  const head = new Kit()
    .ball(0.105, face, [0, 0.07, -0.07], [0.88, 1, 1.05])
    .ball(0.075, face, [0, 0.015, -0.19], [0.82, 0.86, 1.5], [0.35, 0, 0])
    .ball(0.03, 0x6a5650, [0, 0, -0.285], [1, 0.6, 0.6]);
  for (const s of [-1, 1]) {
    head.ball(
      0.06,
      face,
      [s * 0.15, 0.09, -0.02],
      [1.35, 0.45, 0.65],
      [0, s * 0.3, s * -0.35],
    );
    head.ball(0.02, 0x16110f, [s * 0.078, 0.085, -0.135]);
    head.ball(0.006, 0xffffff, [s * 0.09, 0.094, -0.148]);
  }
  const leg = new Kit()
    .pole([0, 0.06, 0], [0, -0.34, 0], 0.04, face, 8)
    .drum(0.04, 0.046, 0.06, 0x2a2320, [0, -0.345, 0], 8);
  return {body: body.shape(), head: head.shape(), leg: leg.shape()};
}

export const soft = dress(
  new THREE.MeshStandardMaterial({vertexColors: true, roughness: 1}),
);

/** A pair of sheep shears: two blades joined by a spring, its handle at 0 and
 *  the points of it at -z. */
export function shears(): THREE.Mesh {
  const k = new Kit();
  const steel = 0xc9d2d8;
  for (const s of [-1, 1]) {
    k.pole([s * 0.045, 0, 0.13], [s * 0.032, 0, -0.06], 0.012, 0xd8262c, 8);
    k.add(
      new THREE.ConeGeometry(0.026, 0.2, 4),
      steel,
      [s * 0.02, s * 0.003, -0.15],
      [-Math.PI / 2, 0, s * 0.06],
      [1, 1, 0.25],
    );
  }
  k.add(
    new THREE.TorusGeometry(0.046, 0.011, 6, 14, Math.PI),
    steel,
    [0, 0, 0.13],
    [Math.PI / 2, 0, 0],
  );
  const mesh = k.mesh();
  mesh.scale.setScalar(1.25);
  return mesh;
}

/** What they are left on: a stump of a tree. */
export function stump(): THREE.BufferGeometry {
  const k = new Kit()
    .drum(0.27, 0.34, 0.65, 0x6b4a2f, [0, -0.2, 0], 14)
    .drum(0.265, 0.265, 0.015, 0xd6ae78, [0, 0.45, 0], 14)
    .hoop(0.17, 0.006, 0xb08550, [0, 0.466, 0], false, 20)
    .hoop(0.09, 0.006, 0xb08550, [0, 0.466, 0], false, 16);
  for (const a of [0.4, 2.3, 4.4]) {
    k.pole(
      [Math.sin(a) * 0.2, 0.14, Math.cos(a) * 0.2],
      [Math.sin(a) * 0.52, -0.12, Math.cos(a) * 0.52],
      0.075,
      0x6b4a2f,
    );
  }
  return k.shape();
}
