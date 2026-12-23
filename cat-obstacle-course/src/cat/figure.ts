import * as THREE from "three";
import type {Breed} from "./breeds";
import {EYE} from "./sculpt";

/**
 * The shape of each breed, made by filling out or drawing in the one sculpted
 * body. Sculpting six would take six times as long to start; this is done in
 * the blink it takes to pick one.
 */

/** How much is put on (or taken off) each part, in the units of the sculpture:
 *  the trunk is about 0.14 across the middle and a leg about 0.045. */
export interface Figure {
  /** The whole cat: its width, height and length. */
  build: readonly [number, number, number];
  body: number;
  neck: number;
  legs: number;
  paws: number;
  tail: number;
  /** Straight out to the sides of the face. */
  cheeks: number;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** `rest` is where every point was sculpted, so it can be done over again. */
export function fillOut(
  geo: THREE.BufferGeometry,
  rest: Float32Array,
  {figure}: Breed,
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3];
    const y = rest[i * 3 + 1];
    const z = rest[i * 3 + 2];
    const side = Math.abs(x);
    // How much of it is each part; they shade into one another.
    const tail = smooth(-0.47, -0.58, z) * smooth(0.46, 0.54, y);
    const head = smooth(0.36, 0.47, z) * smooth(0.64, 0.72, y);
    const leg = (1 - smooth(0.3, 0.44, y)) * (1 - tail);
    const paw = 1 - smooth(0.06, 0.12, y);
    const neck = smooth(0.24, 0.34, z) * smooth(0.5, 0.6, y) * (1 - head);
    const body = Math.max(0, 1 - tail - head - leg - neck);
    const on =
      body * figure.body +
      neck * figure.neck +
      leg * (figure.legs + (figure.paws - figure.legs) * paw) +
      tail * figure.tail;
    // Cheeks go out sideways, and stop short of the eyes, the ears and the
    // mouth, which are set in the face and stay where they are.
    const eye = Math.hypot(side - EYE.x, y - EYE.y, z - EYE.z);
    const cheek =
      head *
      smooth(0.075, 0.13, side) *
      smooth(0.055, 0.1, eye) *
      (1 - smooth(0.88, 0.95, y)) *
      figure.cheeks;
    pos.setXYZ(
      i,
      x + nor.getX(i) * on + Math.sign(x) * cheek,
      // Never down through the floor.
      Math.max(Math.min(y, 0), y + nor.getY(i) * on),
      z + nor.getZ(i) * on,
    );
  }
  pos.needsUpdate = true;
}
