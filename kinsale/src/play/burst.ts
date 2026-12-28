import * as THREE from "three";
import {BURST, CLOUDS} from "../config";
import type {Doing} from "../person/person";
import {air, holes} from "../render/air";
import type {Drops} from "./drops";

// Fly into a cloud and it puffs apart. The hole is made by whoever draws the
// clouds (render/picture.ts), which is only told where it is and how big; it
// goes along with them on the wind, and fills in again behind you.

const FLUFF = new THREE.Color(0xf6f7fa);

interface Hole {
  x: number;
  y: number;
  z: number;
  age: number;
}

export class Burst {
  private readonly made: Array<Hole | null> = holes.value.map(() => null);
  private next = 0;

  /** `over` is how much cloud there is above a spot: see `paintCover`. */
  constructor(
    private readonly over: (x: number, z: number) => number,
    private readonly drops: Drops,
  ) {}

  /** How thick the cloud is there, from 0 to 1: near enough what is drawn,
   *  leaving out the wisps. */
  private thick(at: THREE.Vector3): number {
    const h = (at.y - CLOUDS.base) / CLOUDS.depth;
    if (h < 0 || h > 1) {
      return 0;
    }
    const {smoothstep} = THREE.MathUtils;
    const need =
      0.06 + 0.2 * (1 - smoothstep(h, 0, 0.2)) + 0.86 * Math.pow(h, 1.35);
    const shape = Math.min(1, (this.over(at.x, at.z) - need) * CLOUDS.edge);
    return shape * smoothstep(h, 0, 0.16) - 0.14;
  }

  /** True when they have just burst one. */
  update(at: THREE.Vector3, doing: Doing, dt: number): boolean {
    const {x: east, y: south} = air.drift.value;
    const {wide, quick, open, close} = BURST;
    let inside = false;
    this.made.forEach((hole, k) => {
      const to = holes.value[k];
      if (!hole) {
        to.w = 0;
        return;
      }
      hole.age += dt;
      const shut = Math.max(0, (hole.age - open) / close);
      if (shut >= 1) {
        this.made[k] = null;
        to.w = 0;
        return;
      }
      const r = wide * (1 - Math.exp(-quick * hole.age)) * (1 - shut * shut);
      to.set(hole.x, hole.y, hole.z, Math.max(1, r));
      const dx = at.x + east - hole.x;
      const dy = at.y - hole.y;
      const dz = at.z + south - hole.z;
      // As wide as it will be, or one cloud would be burst over and over.
      inside ||= dx * dx + dy * dy + dz * dz < wide * wide * 0.5;
    });
    if (inside || dt === 0 || this.thick(at) < BURST.thick) {
      return false;
    }
    this.made[this.next] = {x: at.x + east, y: at.y, z: at.z + south, age: 0};
    this.next = (this.next + 1) % this.made.length;
    this.puff(at, doing);
    return true;
  }

  private puff(at: THREE.Vector3, {size, velocity}: Doing): void {
    const from = new THREE.Vector3();
    const way = new THREE.Vector3();
    for (let k = 0; k < BURST.puffs; k++) {
      way.randomDirection();
      from.copy(at).addScaledVector(way, size * 3);
      const fast = size * (6 + 16 * Math.random());
      this.drops.add({
        at: from,
        // Carried on with them a little, or they would be out of the far side
        // before any of it was seen.
        x: way.x * fast + velocity.x * 1.1,
        y: way.y * fast + velocity.y * 1.1,
        z: way.z * fast + velocity.z * 1.1,
        size: size * (0.8 + 1.6 * Math.random()),
        lasts: 1.4 + Math.random(),
        color: FLUFF,
        soft: true,
        thick: 0.5,
      });
    }
  }
}
