import * as THREE from "three";
import type {MeshBuilder} from "../render/builder";

// Headstones, as they are cut for both the churchyard at St Multose's and
// St Eltin's Cemetery.

/** Across from the middle of it, and up from the ground. */
export type Spot = readonly [across: number, up: number];

/** A slab cut to an outline, stood up at a spot, turned and leaning. */
export function slab(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  turn: number,
  lean: number,
  shape: ReadonlyArray<Spot>,
  thick: number,
  color: THREE.Color,
  // Where every corner of it can be seen from, to fill it in from there.
  hub = 0,
): void {
  const right = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn));
  const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
  const up = out.clone().multiplyScalar(Math.sin(lean)).setY(Math.cos(lean));
  const face = out.clone().multiplyScalar(Math.cos(lean)).setY(-Math.sin(lean));
  const at = (u: number, h: number, t: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z)
      .addScaledVector(right, u)
      .addScaledVector(up, h)
      .addScaledVector(face, t);
  const half = thick / 2;
  const back = face.clone().negate();
  for (let k = 0; k + 1 < shape.length; k++) {
    const [u0, h0] = shape[k];
    const [u1, h1] = shape[k + 1];
    b.tri(at(0, hub, half), at(u0, h0, half), at(u1, h1, half), face, color);
    b.tri(at(0, hub, -half), at(u0, h0, -half), at(u1, h1, -half), back, color);
    const n = right
      .clone()
      .multiplyScalar(h1 - h0)
      .addScaledVector(up, u0 - u1)
      .normalize();
    b.quad(
      at(u0, h0, -half),
      at(u0, h0, half),
      at(u1, h1, half),
      at(u1, h1, -half),
      n,
      color,
    );
  }
}

/** From the right-hand foot over the top to the left: how each is cut. */
export function cut(kind: number, w: number, h: number): Array<Spot> {
  const half: Array<Spot> = [[w, -0.4]];
  if (kind === 0) {
    // Round.
    for (let k = 0; k <= 5; k++) {
      const a = (k / 5) * (Math.PI / 2);
      half.push([w * Math.cos(a), h - w * 0.8 + w * 0.8 * Math.sin(a)]);
    }
  } else if (kind === 1) {
    // Round, between two shoulders.
    half.push([w, h - w * 0.75], [w * 0.72, h - w * 0.62]);
    for (let k = 0; k <= 4; k++) {
      const a = (k / 4) * (Math.PI / 2);
      half.push([w * 0.66 * Math.cos(a), h - w * 0.6 + w * 0.6 * Math.sin(a)]);
    }
  } else if (kind === 2) {
    // Pointed, like a church window.
    half.push([w, h - w * 1.1], [w * 0.72, h - w * 0.5], [0, h]);
  } else {
    half.push([w, h - w * 0.12], [w * 0.8, h], [0, h]);
  }
  return [
    ...half,
    ...half
      .slice(0, -1)
      .reverse()
      .map(([u, y]): Spot => [-u, y]),
  ];
}
