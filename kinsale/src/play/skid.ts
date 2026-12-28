import * as THREE from "three";
import {DIVE, SKID} from "../config";
import type {Doing} from "../person/person";
import type {Drops} from "./drops";

// What is thrown up ahead of somebody who digs their heels in at full speed:
// whatever they are stopping on. And the little of it that is kicked up behind
// them all the while they are going that fast.

/** What the ground is made of, as far as it can be kicked. */
export type Loose = "stones" | "grass" | "sand" | "water";

const COLORS: Record<Loose, ReadonlyArray<THREE.Color>> = {
  stones: SKID.stones.map(c => new THREE.Color(c)),
  sand: SKID.sand.map(c => new THREE.Color(c)),
  grass: DIVE.puff.grass.bits.map(c => new THREE.Color(c)),
  water: DIVE.puff.water.bits.map(c => new THREE.Color(c)),
};
const CLOUDS: Record<Loose, THREE.Color> = {
  stones: new THREE.Color(DIVE.puff.dust.cloud),
  sand: new THREE.Color(SKID.sandCloud),
  grass: new THREE.Color(DIVE.puff.grass.cloud),
  water: new THREE.Color(DIVE.puff.water.cloud),
};

export class Skid {
  /** Parts of one still owed, as so many a second is not a whole number a
   *  frame. */
  private bits = 0;
  private puffs = 0;
  private readonly at = new THREE.Vector3();

  constructor(
    private readonly drops: Drops,
    private readonly loose: (x: number, z: number, floor: number) => Loose,
  ) {}

  update(doing: Doing, dt: number): void {
    const {velocity, feet, skid, pace} = doing;
    const fast = Math.sqrt(velocity.x * velocity.x + velocity.z * velocity.z);
    const running = doing.way === "foot" && pace > 0.6 && !skid;
    if (fast < 2 || dt <= 0 || (!skid && !running)) {
      return;
    }
    // As much as there is speed for it.
    const much = Math.min(1, fast / SKID.full);
    const share = skid ? much : SKID.behind * pace;
    this.bits += SKID.bits * share * dt;
    this.puffs += SKID.puffs * share * dt;
    const x = velocity.x / fast;
    const z = velocity.z / fast;
    const on = this.loose(feet.x, feet.z, feet.y);
    const colors = COLORS[on];
    const [small, large] = SKID.size[on];
    const wet = on === "water";
    const floor = wet ? 0 : feet.y;
    const {at} = this;
    const spread = (n: number): number => (Math.random() - 0.5) * 2 * n;
    // From just ahead of the foot that is out in front, if they are stopping.
    const from = (): void => {
      const ahead = skid ? 0.15 + Math.random() * 0.4 : -0.2;
      // Off one foot or the other.
      const side = (Math.random() < 0.5 ? -0.28 : 0.28) + spread(0.1);
      at.set(
        feet.x + x * ahead - z * side,
        floor + 0.04,
        feet.z + z * ahead + x * side,
      );
    };
    for (; this.bits >= 1; this.bits--) {
      from();
      // On ahead of them, faster than they are now going, and fanned out.
      const along = skid ? fast * (0.55 + Math.random() * 0.75) : -1 - 3 * much;
      const side = spread(skid ? 1.5 + fast * 0.17 : 1);
      const big = Math.random();
      this.drops.add({
        at,
        x: x * along - z * side,
        y: skid ? 1.4 + 4.6 * Math.random() * much : 1 + 1.6 * Math.random(),
        z: z * along + x * side,
        size: small + (large - small) * big * big,
        lasts: 0.6 + Math.random() * 0.7,
        color: colors[Math.random() < 0.5 ? 0 : 1],
        low: floor - 0.05,
        hard: !wet,
      });
    }
    for (; this.puffs >= 1; this.puffs--) {
      from();
      const along = skid ? fast * (0.25 + 0.4 * Math.random()) : -0.6;
      const side = spread(1.4);
      this.drops.add({
        at,
        x: x * along - z * side,
        y: 0.5 + Math.random() * 1.3,
        z: z * along + x * side,
        size: 0.22 + 0.3 * Math.random(),
        lasts: 0.7 + 0.6 * Math.random(),
        color: CLOUDS[on],
        soft: true,
        thick: SKID.thick,
      });
    }
  }
}
