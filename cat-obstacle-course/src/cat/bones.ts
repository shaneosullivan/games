import * as THREE from "three";

export type V3 = readonly [number, number, number];

/** Each joint by name: where it is on the standing animal, and what it hangs
 *  from. */
export type Joints = Record<string, {at: V3; parent: string | null}>;

/**
 * The cat's skeleton, standing square with its tail straight out behind.
 *
 * Nose toward +z, feet at y = 0, one unit for the length of its body. Each
 * bone is given by where its joint is, not by its offset from its parent, so
 * the sculpting (sculpt.ts) and the posing (rig.ts) read the same numbers.
 * Nothing is rotated at rest, which keeps every rotation later on a plain
 * turn about the cat's own axes.
 */
export const JOINTS: Joints = {
  hips: {at: [0, 0.55, -0.3], parent: null},
  spine: {at: [0, 0.57, -0.08], parent: "hips"},
  chest: {at: [0, 0.56, 0.14], parent: "spine"},
  neck: {at: [0, 0.6, 0.32], parent: "chest"},
  head: {at: [0, 0.76, 0.47], parent: "neck"},
  earL: {at: [0.1, 0.97, 0.5], parent: "head"},
  earR: {at: [-0.1, 0.97, 0.5], parent: "head"},
};

export const TAIL_BONES = 9;
export const TAIL_STEP = 0.095;
for (let i = 0; i < TAIL_BONES; i++) {
  JOINTS[`tail${i}`] = {
    at: [0, 0.6, -0.45 - i * TAIL_STEP],
    parent: i === 0 ? "hips" : `tail${i - 1}`,
  };
}

/** Fore left, fore right, hind left, hind right. */
export const LEGS = ["FL", "FR", "HL", "HR"] as const;

for (const leg of LEGS) {
  const s = leg[1] === "L" ? 1 : -1;
  const fore = leg[0] === "F";
  const chain: Array<V3> = fore
    ? [
        [0.1 * s, 0.47, 0.23],
        [0.115 * s, 0.32, 0.15],
        [0.115 * s, 0.125, 0.205],
        [0.115 * s, 0.045, 0.235],
      ]
    : [
        [0.09 * s, 0.49, -0.31],
        [0.125 * s, 0.32, -0.19],
        [0.115 * s, 0.17, -0.41],
        [0.115 * s, 0.045, -0.35],
      ];
  chain.forEach((at, i) => {
    JOINTS[`${leg}${i}`] = {
      at,
      parent: i > 0 ? `${leg}${i - 1}` : fore ? "chest" : "hips",
    };
  });
}

export const BONE_NAMES = Object.keys(JOINTS);

export interface Skeleton {
  root: THREE.Bone;
  bones: Record<string, THREE.Bone>;
  skeleton: THREE.Skeleton;
}

export function makeSkeleton(joints: Joints): Skeleton {
  const names = Object.keys(joints);
  const bones: Record<string, THREE.Bone> = {};
  for (const name of names) {
    const {at, parent} = joints[name];
    const bone = new THREE.Bone();
    bone.name = name;
    const from = parent ? joints[parent].at : [0, 0, 0];
    bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    bones[name] = bone;
    if (parent) {
      bones[parent].add(bone);
    }
  }
  // The rest pose is only shifted, never turned, so undoing it is a shift.
  const inverses = names.map(name => {
    const [x, y, z] = joints[name].at;
    return new THREE.Matrix4().makeTranslation(-x, -y, -z);
  });
  return {
    root: bones.hips,
    bones,
    skeleton: new THREE.Skeleton(
      names.map(n => bones[n]),
      inverses,
    ),
  };
}
