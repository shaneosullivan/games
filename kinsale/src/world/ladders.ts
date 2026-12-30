import type * as THREE from "three";
import {CLIMB} from "../config";

// Ladders that are gone up, where there is gravity: see core/climber.ts. They
// lean, and are too thin to be anything to bump into, so each has to say where
// it is.

export interface Ladder {
  foot: THREE.Vector3;
  head: THREE.Vector3;
  /** Where they get off at the top. */
  off: THREE.Vector3;
}

class Ladders {
  private readonly all: Array<Ladder> = [];

  add(ladder: Ladder): void {
    this.all.push(ladder);
  }

  /** The one that somebody with their feet there would take hold of, going
   *  that way; or null. */
  ahead(p: THREE.Vector3, feet: number, dx: number, dz: number): Ladder | null {
    const {aside, reach, square} = CLIMB.ladder;
    for (const ladder of this.all) {
      const {foot, head} = ladder;
      const t = (feet - foot.y) / (head.y - foot.y);
      if (t < -0.1 || t > 0.9) {
        continue;
      }
      const [lx, lz] = [head.x - foot.x, head.z - foot.z];
      const long = Math.hypot(lx, lz);
      const [ix, iz] = [lx / long, lz / long];
      const x = foot.x + lx * t - p.x;
      const z = foot.z + lz * t - p.z;
      const far = x * ix + z * iz;
      if (
        Math.abs(x * iz - z * ix) < aside &&
        far > -0.3 &&
        far < reach &&
        dx * ix + dz * iz > square
      ) {
        return ladder;
      }
    }
    return null;
  }
}

export const ladders = new Ladders();
