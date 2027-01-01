import * as THREE from "three";
import {MeshBuilder, Paint, UP, vary} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {drum} from "./trimmings";

/** A bowl of roses, with every petal of them, for looking at from near by.
 *  `size` is how many times as big as a usual one. */
export function roses(
  b: MeshBuilder,
  {x, y, z}: THREE.Vector3Like,
  {
    bowl,
    petals,
    leaf,
  }: {bowl: number; petals: ReadonlyArray<number>; leaf: number},
  random: () => number,
  size = 1,
): void {
  const flat = (hex: number): Paint => new Paint(hex, LAYER.plain);
  drum(b, x, y, z, 0.12 * size, 0.19 * size, 0.17 * size, 16, flat(bowl), null);
  drum(
    b,
    x,
    y + 0.16 * size,
    z,
    0.2 * size,
    0.2 * size,
    0.025 * size,
    16,
    flat(bowl),
    flat(leaf),
  );
  for (let k = 0; k < 19; k++) {
    // Round and round and further out each time, as seeds are in a daisy.
    const a = k * 2.4;
    const r = 0.052 * Math.sqrt(k);
    // The further out, the more they lean that way.
    const lean = r * 2.6;
    const middle = new THREE.Vector3(
      x + Math.cos(a) * r * 1.15 * size,
      y + (0.4 - r * r * 2.6 + random() * 0.025) * size,
      z + Math.sin(a) * r * 1.15 * size,
    );
    const up = new THREE.Vector3(
      Math.cos(a) * lean,
      1,
      Math.sin(a) * lean,
    ).normalize();
    rose(
      b,
      middle,
      up,
      (0.05 + random() * 0.012) * size,
      petals[k % petals.length],
      random,
    );
    const green = vary(flat(leaf), random, 0.25);
    for (let n = 0; n < 5; n++) {
      const w = a + n * 1.26 + random() * 0.5;
      const [c, d] = [Math.cos(w), Math.sin(w)];
      const at = (out: number, side: number, h: number): THREE.Vector3 =>
        new THREE.Vector3(
          middle.x + (c * out - d * side) * size,
          middle.y + h * size,
          middle.z + (d * out + c * side) * size,
        );
      const low = -0.045 - (n % 2) * 0.04;
      const [root, tip] = [at(0.01, 0, low), at(0.12, 0, low - 0.01)];
      b.tri(root, at(0.065, 0.032, low + 0.02), tip, UP, green);
      b.tri(root, tip, at(0.065, -0.032, low + 0.02), UP, green);
    }
  }
}

/** One of them: rings of petals, each ring smaller, more closed and darker. */
function rose(
  b: MeshBuilder,
  p: THREE.Vector3,
  up: THREE.Vector3,
  size: number,
  hex: number,
  random: () => number,
): void {
  const side = new THREE.Vector3(-up.y, up.x, 0.01).normalize();
  const over = new THREE.Vector3().crossVectors(up, side);
  const spin = random() * 6;
  const tone = vary(new Paint(hex, LAYER.plain), random, 0.1);
  for (const [ring, many, foot, lip, high] of [
    [0, 6, 0.45, 1, 0.42],
    [1, 5, 0.36, 0.72, 0.72],
    [2, 4, 0.24, 0.42, 0.9],
    [3, 3, 0.05, 0.17, 0.95],
  ]) {
    const color = tone.clone().multiplyScalar(1 - ring * 0.13);
    for (let k = 0; k < many; k++) {
      const a = spin + ring * 0.6 + (k / many) * Math.PI * 2;
      const half = (Math.PI / many) * 1.25;
      const at = (turn: number, r: number, h: number): THREE.Vector3 =>
        p
          .clone()
          .addScaledVector(side, Math.cos(a + turn) * r * size)
          .addScaledVector(over, Math.sin(a + turn) * r * size)
          .addScaledVector(up, (h - 0.4) * size);
      const out = at(0, 1, 0.4).sub(p).normalize();
      // Up from the middle and curling back at the lip, seen from both sides.
      const [f0, f1] = [at(-half * 0.6, foot, 0), at(half * 0.6, foot, 0)];
      const [m0, m1] = [
        at(-half, lip * 0.92, high * 0.7),
        at(half, lip * 0.92, high * 0.7),
      ];
      const [t0, t1] = [
        at(-half * 0.55, lip * 1.12, high),
        at(half * 0.55, lip * 1.12, high),
      ];
      const shown = out.clone().addScaledVector(up, 0.5).normalize();
      const inside = up.clone().addScaledVector(out, -0.4).normalize();
      b.quad(f0, f1, m1, m0, shown, color);
      b.quad(m0, m1, t1, t0, shown, color);
      b.quad(f0, f1, m1, m0, inside, color);
      b.quad(m0, m1, t1, t0, inside, color);
    }
  }
}
