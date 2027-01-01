import * as THREE from "three";
import {SAILING} from "../config";
import type {Drops} from "../play/drops";

// The water that flies up behind a speedboat, higher the faster it goes.

const WHITE = new THREE.Color(0xffffff);
const PALE = new THREE.Color(0xc4e2ec);
const MIST = new THREE.Color(0xeaf6fa);

const some = (from: number, to: number): number =>
  from + Math.random() * (to - from);

export class Plume {
  /** Parts of a drop still owed, as so many a second is not a whole number a
   *  frame. */
  private owed = 0;
  private misty = 0;
  private readonly at = new THREE.Vector3();

  constructor(private readonly drops: Drops) {}

  /** One frame: from there, which is the middle of its stern, for a boat going
   *  that fast at that share of flat out. */
  update(
    x: number,
    z: number,
    velocity: {x: number; z: number},
    share: number,
    dt: number,
  ): void {
    const P = SAILING.plume;
    const much = THREE.MathUtils.smoothstep(share, P.from, 1);
    const fast = Math.hypot(velocity.x, velocity.z);
    if (much === 0 || dt === 0 || fast < 1) {
      return;
    }
    const [fx, fz] = [velocity.x / fast, velocity.z / fast];
    const {at, drops} = this;
    const put = (back: number, aside: number, y: number): THREE.Vector3 =>
      at.set(x - fx * back - fz * aside, y, z - fz * back + fx * aside);
    const high = 0.45 + 0.55 * much;
    for (this.owed += P.drops * much * dt; this.owed >= 1; this.owed--) {
      // The middle of it goes the highest, and it falls away to each side.
      const aside = some(-1, 1) * Math.random();
      const on = fast * some(...P.keeps);
      const out = aside * P.out;
      drops.add({
        at: put(some(0, fast * dt), aside * 0.5, 0.05),
        x: fx * on - fz * out,
        y: some(...P.up) * (1 - 0.5 * Math.abs(aside)) * high,
        z: fz * on + fx * out,
        size: some(...P.size),
        lasts: 2.4,
        low: 0,
        color: Math.random() < 0.7 ? WHITE : PALE,
        thick: 0.9,
      });
    }
    for (this.misty += P.mist * much * dt; this.misty >= 1; this.misty--) {
      const aside = some(-1, 1);
      drops.add({
        at: put(some(0.2, 0.2 + fast * dt), aside * 0.4, 0.3),
        x: fx * fast * 0.35 - fz * aside * P.out,
        y: some(2, 9) * high,
        z: fz * fast * 0.35 + fx * aside * P.out,
        size: some(...P.puff),
        lasts: 1.1,
        color: MIST,
        soft: true,
        thick: 0.16,
      });
    }
  }
}
