import * as THREE from "three";
import {type Joints, LEGS, type V3} from "./bones";

/** Angle of a direction hanging down, positive toward the tail: the same
 *  sense a turn about x has. */
const hang = (y: number, z: number): number => Math.atan2(-z, -y);

export interface Leg {
  bones: Array<THREE.Bone>;
  parent: "chest" | "hips";
  /** The first joint from its parent bone. */
  socket: THREE.Vector3;
  /** Where the paw is on the standing animal. */
  paw: V3;
  lengths: [number, number, number];
  rest: [number, number, number];
  /** Which way the middle joint bends: elbows back, knees forward. */
  bend: 1 | -1;
}

/** The four legs of anything built on a skeleton with the cat's leg names. */
export function makeLegs(
  joints: Joints,
  bones: Record<string, THREE.Bone>,
): Array<Leg> {
  return LEGS.map(name => {
    const at = [0, 1, 2, 3].map(i => joints[`${name}${i}`].at);
    const fore = name[0] === "F";
    const parent = fore ? "chest" : "hips";
    const from = joints[parent].at;
    const seg = (i: number): [number, number] => [
      at[i + 1][1] - at[i][1],
      at[i + 1][2] - at[i][2],
    ];
    return {
      bones: [0, 1, 2, 3].map(i => bones[`${name}${i}`]),
      parent,
      socket: new THREE.Vector3(
        at[0][0] - from[0],
        at[0][1] - from[1],
        at[0][2] - from[2],
      ),
      paw: at[3],
      lengths: [0, 1, 2].map(i => Math.hypot(...seg(i))) as Leg["lengths"],
      rest: [0, 1, 2].map(i => hang(...seg(i))) as Leg["rest"],
      bend: fore ? 1 : -1,
    };
  });
}

const ACROSS = new THREE.Vector3(1, 0, 0);
const UPRIGHT = new THREE.Vector3(0, 1, 0);
const aside = new THREE.Quaternion();
const socket = new THREE.Vector3();
const parentTurn = new THREE.Quaternion();
const want = new THREE.Quaternion();

/**
 * Puts a paw somewhere, and works the joints out backwards from it.
 *
 * `matrix` is where the leg's parent bone has got to; `pawY` is height above
 * where it stands, `pawZ` is outright, and `tip` is how far the foot is tipped.
 */
export function reachPaw(
  leg: Leg,
  matrix: THREE.Matrix4,
  pawY: number,
  pawZ: number,
  tip: number,
  /** Radians out to its left, for a paw held up in front of it. */
  swing = 0,
): void {
  socket.copy(leg.socket).applyMatrix4(matrix);
  const foot = leg.rest[2] + tip;
  const [a, b, c] = leg.lengths;
  // Where the ankle must be, for the foot to be tipped like that.
  const y = leg.paw[1] + pawY + Math.cos(foot) * c - socket.y;
  const z = pawZ + Math.sin(foot) * c - socket.z;
  const far = Math.max(
    Math.abs(a - b) + 0.004,
    Math.min(a + b - 0.002, Math.hypot(y, z)),
  );
  const line = hang(y, z);
  const open = Math.acos((a * a + far * far - b * b) / (2 * a * far));
  const upper = line + leg.bend * open;
  // From the middle joint on to the ankle.
  const ey = -Math.cos(line) * far + Math.cos(upper) * a;
  const ez = -Math.sin(line) * far + Math.sin(upper) * a;
  const lower = hang(ey, ez);

  const turnA = upper - leg.rest[0];
  const turnB = lower - leg.rest[1];
  const turnC = foot - leg.rest[2];
  parentTurn.setFromRotationMatrix(matrix).invert();
  want.setFromAxisAngle(ACROSS, turnA);
  if (swing !== 0) {
    want.premultiply(aside.setFromAxisAngle(UPRIGHT, swing));
  }
  leg.bones[0].quaternion.multiplyQuaternions(parentTurn, want);
  leg.bones[1].quaternion.setFromAxisAngle(ACROSS, turnB - turnA);
  leg.bones[2].quaternion.setFromAxisAngle(ACROSS, turnC - turnB);
  // The toes stay flat until the foot is well off the floor.
  leg.bones[3].quaternion.setFromAxisAngle(ACROSS, -turnC * 0.75);
}
