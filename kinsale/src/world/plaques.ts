import type * as THREE from "three";

// Things with writing on them that open up and say more when they are tapped.
// Whatever builds one leaves it here, and core/flyCamera.ts asks about each tap.

/** What there is to read. The words are in ui/plaque.ts. */
export type Reading = "remembrance";

interface Plaque {
  what: Reading;
  middle: THREE.Vector3;
  /** The way it faces. */
  out: {x: number; z: number};
  wide: number;
  tall: number;
}

/** From further off than this, metres, a tap is not meant for one. */
const NEAR = 30;
/** Fingers are wide: this much more counts all round it, and as much again for
 *  each metre away. */
const ROUND = {first: 0.05, each: 0.02};

const all: Array<Plaque> = [];

export const plaques = {
  add(plaque: Plaque): void {
    all.push(plaque);
  },

  /** Whichever is that way, seen from its front, or null. */
  hit(eye: THREE.Vector3, ray: THREE.Vector3): Reading | null {
    for (const {what, middle, out, wide, tall} of all) {
      const facing = ray.x * out.x + ray.z * out.z;
      if (facing > -0.05) {
        continue;
      }
      const x = middle.x - eye.x;
      const z = middle.z - eye.z;
      const far = (x * out.x + z * out.z) / facing;
      if (far < 0 || far > NEAR) {
        continue;
      }
      const more = ROUND.first + ROUND.each * far;
      const across = (ray.x * far - x) * out.z - (ray.z * far - z) * out.x;
      const up = eye.y + ray.y * far - middle.y;
      if (
        Math.abs(across) < wide / 2 + more &&
        Math.abs(up) < tall / 2 + more
      ) {
        return what;
      }
    }
    return null;
  },
};
