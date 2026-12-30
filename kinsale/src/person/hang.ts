import * as THREE from "three";
import {BONES} from "./body";

// Keeps hair that hangs out of the body. Flying flat, they look ahead by
// tipping their head right back, and hair hung from the back of it would go
// straight in between their shoulders. So it is swung back by the least that
// lays it along them instead.

/** How deep the back is behind the middle of the chest, by height, metres:
 *  the rings of the torso in body.ts, from the collar down. */
const BACK: ReadonlyArray<readonly [number, number]> = [
  [0.46, 0.056],
  [0.415, 0.07],
  [0.385, 0.086],
  [0.335, 0.1],
  [0.24, 0.103],
  [0.12, 0.096],
  [0.02, 0.11],
  [-0.09, 0.126],
];
/** Clear of it by this much. */
const GAP = 0.008;
/** Never swung further than this past lying straight down the back, radians:
 *  what is still in the way then is only its own thick end at the root. */
const PAST = 0.3;
/** What is this near the root moves too little to be got out of the way. */
const NEAR = 0.05;
/** The head is this much bigger than it was made. */
export const HEAD_SCALE = 1.08;
/** Where hair that is one piece with the rest begins to bend, below the middle
 *  of the head, and how far down it is bending all it will. */
const ROOT = -0.03;
const GIVES = 0.09;

export function backAt(y: number): number {
  if (y > BACK[0][0]) {
    return -Infinity;
  }
  for (let k = 1; k < BACK.length; k++) {
    const [low, deep] = BACK[k];
    if (y > low) {
      const [high, was] = BACK[k - 1];
      return was + ((deep - was) * (high - y)) / (high - low);
    }
  }
  return -Infinity;
}

/** The side of some hair that is next to the back: how far each part of it is
 *  below the root, and how far forward. */
export function innerSide(
  shape: THREE.BufferGeometry,
  root = 0,
  before = Infinity,
): Array<readonly [number, number]> {
  const at = shape.attributes.position;
  shape.computeBoundingBox();
  const low = shape.boundingBox?.min.y ?? 0;
  const parts = 10;
  const front = new Array<number>(parts).fill(-Infinity);
  for (let k = 0; k < at.count; k++) {
    const share = (at.getY(k) - root) / (low - root);
    const z = at.getZ(k);
    if (share <= 0 || z > before) {
      continue;
    }
    const n = Math.min(parts - 1, Math.floor(share * parts));
    front[n] = Math.max(front[n], z);
  }
  return front
    .map((z, n) => [((n + 1) / parts) * (low - root), z] as const)
    .filter(([y, z]) => z > -Infinity && y < -NEAR);
}

/** The least it can be swung back, from `least` up, and be clear of them with
 *  their head tipped by `tip`. A `strand` turns about its own root; otherwise
 *  the whole piece turns about the one it hangs from. */
export function clearOf(
  inner: ReadonlyArray<readonly [number, number]>,
  at: {y: number; z: number},
  tip: number,
  least: number,
  strand = false,
): number {
  const c = Math.cos(tip) * HEAD_SCALE;
  const s = Math.sin(tip) * HEAD_SCALE;
  const hits = (swing: number): boolean => {
    const cs = Math.cos(swing);
    const sn = Math.sin(swing);
    return inner.some(([y, z]) => {
      const up = at.y + y * cs - (strand ? 0 : z * sn);
      const out = at.z + y * sn + z * (strand ? 1 : cs);
      return up * s + out * c > -backAt(BONES.head + up * c - out * s) - GAP;
    });
  };
  const most = Math.max(least, PAST - tip);
  if (!hits(least)) {
    return least;
  }
  let into = least;
  let clear = least;
  while (clear < most && hits(clear)) {
    into = clear;
    clear += 0.12;
  }
  for (let k = 0; k < 5; k++) {
    const half = (into + clear) / 2;
    if (hits(half)) {
      into = half;
    } else {
      clear = half;
    }
  }
  return Math.min(most, clear);
}

/** Where hair hung low on the back of the head is hung from with it tipped by
 *  `tip`: further up, or the root of it would be down inside their collar. */
export function rootOf(
  at: THREE.Vector3,
  tip: number,
  to: THREE.Vector3,
): void {
  to.copy(at);
  if (at.y < 0 && tip < 0) {
    to.applyAxisAngle(ACROSS, Math.min(0.6, -tip * 0.65));
  }
}
const ACROSS = new THREE.Vector3(1, 0, 0);

/** Hair down past the chin all round: it bends, every strand from its root. */
export class Curtain {
  private readonly at: Float32Array;
  private readonly facing: Float32Array;
  private readonly inner: Array<readonly [number, number]>;
  private bent = 0;

  constructor(readonly shape: THREE.BufferGeometry) {
    this.at = (shape.attributes.position.array as Float32Array).slice();
    this.facing = (shape.attributes.normal.array as Float32Array).slice();
    // What falls in front of the shoulders can stay there.
    this.inner = innerSide(shape, ROOT, -0.03);
  }

  tip(tip: number): void {
    const swing = clearOf(this.inner, {y: ROOT, z: 0}, tip, 0, true);
    if (Math.abs(swing - this.bent) < 0.004) {
      return;
    }
    this.bent = swing;
    const {position, normal} = this.shape.attributes;
    const to = position.array as Float32Array;
    const n = normal.array as Float32Array;
    const {at, facing} = this;
    for (let k = 0; k < at.length; k += 3) {
      const down = ROOT - at[k + 1];
      if (down <= 0) {
        continue;
      }
      const a = swing * THREE.MathUtils.smoothstep(down, 0, GIVES);
      const c = Math.cos(a);
      const s = Math.sin(a);
      to[k + 1] = ROOT - down * c;
      to[k + 2] = at[k + 2] - down * s;
      n[k + 1] = facing[k + 1] * c - facing[k + 2] * s;
      n[k + 2] = facing[k + 1] * s + facing[k + 2] * c;
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}
