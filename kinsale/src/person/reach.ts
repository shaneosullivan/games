import * as THREE from "three";

// Putting a hand or a foot just where it is wanted: which way to turn an arm at
// the shoulder, and how far to bend it, for its end to be there. The rest of
// how they move is only angles, which is enough for running. It is not for
// holding on to something that turns.

export interface Limb {
  /** How long each half of it is, metres. */
  upper: number;
  lower: number;
  /** Whether it bends the way a knee does, or an elbow. */
  knee: boolean;
  /** Which way its middle sticks out, as whoever it belongs to sees it: x is
   *  to their left and z is in front. */
  pole: readonly [number, number, number];
}

const to = new THREE.Vector3();
const pole = new THREE.Vector3();
const x = new THREE.Vector3();
const y = new THREE.Vector3();
const z = new THREE.Vector3();
const basis = new THREE.Matrix4();

/** `target` is in the world, and what the limb hangs from is to know where it
 *  is. A place that is too far off is only pointed at. */
export function reach(
  root: THREE.Object3D,
  joint: THREE.Object3D,
  target: THREE.Vector3,
  limb: Limb,
): void {
  const {upper, lower, knee} = limb;
  to.copy(target);
  root.parent?.worldToLocal(to);
  to.sub(root.position);
  const far = THREE.MathUtils.clamp(
    to.length(),
    Math.abs(upper - lower) + 0.01,
    (upper + lower) * 0.999,
  );
  to.normalize();
  const angle = (a: number, b: number, c: number): number =>
    Math.acos(
      THREE.MathUtils.clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1),
    );
  const open = angle(upper, far, lower);
  const bend = Math.PI - angle(upper, lower, far);
  pole.set(...limb.pole);
  pole.addScaledVector(to, -pole.dot(to)).normalize();
  // It hangs straight down, so up is back along the top half of it.
  y.copy(to)
    .multiplyScalar(-Math.cos(open))
    .addScaledVector(pole, -Math.sin(open));
  z.copy(pole)
    .multiplyScalar(Math.cos(open))
    .addScaledVector(to, -Math.sin(open));
  if (!knee) {
    z.negate();
  }
  x.crossVectors(y, z);
  root.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
  joint.rotation.x = knee ? bend : -bend;
}
