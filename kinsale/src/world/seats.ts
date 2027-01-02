import type * as THREE from "three";
import {BENCH} from "../config";

// Everything there is to sit down on. Somebody who stands by one for a moment
// sits on it: see BENCH, and FlyCamera.stepBench().

export interface Seat {
  /** The middle of what is sat on, and the top of it. */
  x: number;
  y: number;
  z: number;
  /** Which way somebody on it looks, as the camera's yaw is measured. */
  yaw: number;
  long: number;
  /** Set for a chair at a table, which is come to from behind. */
  tucked?: boolean;
  /** Set for one that swings: where it hangs from, how it is turned about that
   *  just now, and how far forwards that is, radians. */
  hung?: {from: THREE.Vector3; turned: THREE.Quaternion; angle: number};
  /** Set for one at the fair, which may be going round too fast for them to turn
   *  by themselves: they are turned with it. And how far up in the air their
   *  hands are, from 0 to 1. */
  exact?: boolean;
  cheer?: number;
}

interface Spot {
  x: number;
  y: number;
  z: number;
}

class Seats {
  readonly all: Array<Seat> = [];

  /** `out` is the way it faces, of any length. */
  add({x, y, z}: Spot, out: {x: number; z: number}, long: number): Seat {
    const seat = {x, y, z, yaw: Math.atan2(-out.x, -out.z), long};
    this.all.push(seat);
    return seat;
  }

  /** The place on the nearest that is by somebody with their feet there, in
   *  front of it or on it but not behind; or null. */
  near(x: number, feet: number, z: number): Seat | null {
    let best: Seat | null = null;
    let least: number = BENCH.reach;
    for (const s of this.all) {
      const [dx, dz] = [x - s.x, z - s.z];
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4) {
        continue;
      }
      const [ox, oz] = [-Math.sin(s.yaw), -Math.cos(s.yaw)];
      const out = dx * ox + dz * oz;
      const along = dz * ox - dx * oz;
      const room = Math.max(0, s.long / 2 - BENCH.elbow);
      const at = Math.min(room, Math.max(-room, along));
      const far = Math.hypot(out, along - at);
      const [low, high] = BENCH.high;
      if (
        far < least &&
        out > -(s.tucked ? BENCH.tucked : BENCH.behind) &&
        s.y - feet > low &&
        s.y - feet < high
      ) {
        least = far;
        best = {...s, x: s.x - oz * at, z: s.z + ox * at};
      }
    }
    return best;
  }
}

export const seats = new Seats();
