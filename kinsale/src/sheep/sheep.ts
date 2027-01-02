import * as THREE from "three";
import {SHEEP} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import type {Person} from "../person/person";
import type {Drops} from "../play/drops";
import {Flock, HALF, LUMPS, Sheep} from "./flock";

// The sheep in the fields, and shearing them. In the middle of each field there
// is a pair of shears on a stump. Somebody who has picked them up can go up to
// any sheep with its wool on and kneel down to it, and then every press of the
// button is a snip, which takes a lump of it off. It grows back.

export type Job = "shears" | "shear" | "snip";

const WHITE = new THREE.Color(0xf4efe4);
const palm = new THREE.Vector3();
const puff = new THREE.Vector3();

export class Shepherd {
  readonly group = new THREE.Group();
  readonly flocks: ReadonlyArray<Flock>;
  /** What the button would do just now. */
  job: Job | null = null;
  /** What there is to hear: a sheep, and a snip. */
  onBaa: (size: number, at: THREE.Vector3) => void = () => {};
  onSnip: () => void = () => {};
  /** The field whose shears they have. */
  private has: Flock | null = null;
  private near: Sheep | null = null;
  /** The one that they are kneeling down to. */
  private with: Sheep | null = null;
  private time = 0;
  private baas = 4;
  /** How far through a snip they are, from 0 to 1. */
  private snips = 1;

  constructor(
    land: (x: number, z: number) => number,
    private readonly drops: Drops,
  ) {
    this.flocks = SHEEP.fields.map(([x, z, far]) => new Flock(x, z, far, land));
    this.group.add(...this.flocks.map(one => one.group));
  }

  /** Whether they are down on one knee to one. */
  get shearing(): boolean {
    return this.with !== null;
  }

  /** Whether they have the shears. */
  get armed(): boolean {
    return this.has !== null;
  }

  /** The button. */
  press(fly: FlyCamera): void {
    const {job, near} = this;
    if (job === "shears") {
      this.has = this.field(fly.doing.feet);
      this.onSnip();
    } else if (job === "shear" && near) {
      this.with = near;
      near.fleece.copy(near.at);
      fly.kneelTo(near.at.x, near.at.z);
      this.stand(near, fly);
    } else if (job === "snip" && this.with) {
      this.snip(this.with, fly);
    }
  }

  private field(feet: THREE.Vector3): Flock | null {
    return (
      this.flocks.find(
        one => Math.hypot(one.x - feet.x, one.z - feet.z) < SHEEP.takes,
      ) ?? null
    );
  }

  /** Side on, right in front of them, with the side to them that has wool on. */
  private stand(one: Sheep, fly: FlyCamera): void {
    const {feet, yaw} = fly.doing;
    const off = LUMPS.length - one.more;
    // Its left is the first half of them.
    const side = off < HALF ? 1 : -1;
    one.held = {
      x: feet.x - Math.sin(yaw) * SHEEP.stands,
      z: feet.z - Math.cos(yaw) * SHEEP.stands,
      yaw: yaw + (side * -Math.PI) / 2,
    };
  }

  private snip(one: Sheep, fly: FlyCamera): void {
    const next = one.wants.findIndex(w => w > 0);
    if (next < 0) {
      return;
    }
    one.wants[next] = 0;
    this.snips = 0;
    this.onSnip();
    this.where(one, next, puff);
    for (let n = 0; n < 7; n++) {
      this.drops.add({
        at: puff,
        x: (Math.random() - 0.5) * 1.3,
        y: 0.5 + Math.random() * 0.9,
        z: (Math.random() - 0.5) * 1.3,
        size: 0.05 + Math.random() * 0.07,
        lasts: 0.7 + Math.random() * 0.6,
        color: WHITE,
        soft: true,
        thick: 0.8,
      });
    }
    // It falls on the grass between them.
    const {feet, yaw} = fly.doing;
    one.fleece.set(
      feet.x - Math.sin(yaw - 0.9) * 0.95,
      one.at.y,
      feet.z - Math.cos(yaw - 0.9) * 0.95,
    );
    if (one.more > 0) {
      this.stand(one, fly);
      return;
    }
    one.bare = 0;
    one.hops = 1;
    this.letGo(one);
    this.onBaa(one.size, one.at);
    fly.doing.pets = false;
    this.fieldOf(one)?.send(one, true, feet);
  }

  private letGo(one: Sheep): void {
    one.held = null;
    this.with = null;
  }

  private fieldOf(one: Sheep): Flock | undefined {
    return this.flocks.find(({all}) => all.includes(one));
  }

  /** Where a lump of its wool is, in the world. */
  private where(one: Sheep, n: number, out: THREE.Vector3): THREE.Vector3 {
    const [x, y, z] = LUMPS[n];
    const [s, c] = [Math.sin(one.yaw), Math.cos(one.yaw)];
    return out.set(
      one.at.x + (c * x * 1.5 + s * z) * one.size,
      one.at.y + (y + 0.08) * one.size,
      one.at.z + (-s * x * 1.5 + c * z) * one.size,
    );
  }

  /** Where the hand with the shears is to be, `share` of the way along. */
  stroked = (share: number, out: THREE.Vector3): THREE.Vector3 => {
    const one = this.with;
    if (!one) {
      return out;
    }
    const next = one.wants.findIndex(w => w > 0);
    this.where(one, Math.max(0, next), out);
    // In a snip they push on through it.
    const push = Math.sin(Math.PI * this.snips) * 0.1 + share * 0.03;
    out.x -= Math.sin(one.yaw) * push;
    out.z -= Math.cos(one.yaw) * push;
    return out;
  };

  /** After they and the camera have moved. */
  update(fly: FlyCamera, camera: THREE.Camera, dt: number): void {
    const {doing} = fly;
    const {feet} = doing;
    const afoot =
      doing.way === "foot" && !fly.riding && !fly.driven && !fly.aboard;
    this.time += dt;
    this.snips = Math.min(1, this.snips + dt / SHEEP.snip);
    if (this.with && (!doing.pets || !afoot)) {
      // They got up, or went off.
      this.letGo(this.with);
    }
    this.job = null;
    this.near = null;
    const {has} = this;
    if (has) {
      const off = Math.hypot(has.x - feet.x, has.z - feet.z);
      if (off > SHEEP.leaves || fly.riding || fly.driven || fly.aboard) {
        has.rest();
        this.has = null;
      }
    }
    for (const flock of this.flocks) {
      const away = Math.hypot(
        flock.x - camera.position.x,
        flock.z - camera.position.z,
      );
      const seen = away < SHEEP.seenFrom;
      flock.group.visible = seen;
      if (!seen) {
        continue;
      }
      flock.step(afoot ? feet : null, this.has !== null, Math.min(dt, 0.1));
      flock.show(this.time);
      this.bleat(flock, away, dt);
      if (afoot && this.has) {
        let least: number = SHEEP.reach;
        for (const one of flock.all) {
          const off = Math.hypot(one.at.x - feet.x, one.at.z - feet.z);
          if (one.woolly && off < least) {
            least = off;
            this.near = one;
          }
        }
      }
    }
    if (this.with) {
      this.job = "snip";
    } else if (!afoot || Math.abs(doing.velocity.y) > 1) {
      this.job = null;
    } else if (this.near) {
      this.job = "shear";
    } else if (!this.has && this.field(feet)) {
      this.job = "shears";
    }
  }

  private bleat(flock: Flock, away: number, dt: number): void {
    if (away > SHEEP.heard) {
      return;
    }
    this.baas -= dt;
    if (this.baas < 0) {
      const [least, most] = SHEEP.baas;
      this.baas = least + Math.random() * (most - least);
      const one = flock.all[Math.floor(Math.random() * flock.all.length)];
      this.onBaa(one.size, one.at);
    }
  }

  /** Once their hand is where it is going to be. */
  carry(fly: FlyCamera, person: Person): void {
    const {has} = this;
    if (!has) {
      return;
    }
    const {shears} = has;
    person.palm(palm);
    const {yaw} = fly.doing;
    shears.position.copy(palm);
    const down = this.with ? -0.25 : -1.05;
    // Open, and shut again, which from here is them turning about a little.
    const open = this.with ? 0.3 * Math.sin(Math.PI * this.snips) : 0;
    shears.rotation.set(down, yaw + open, this.with ? 0.5 : 0, "YXZ");
    shears.visible = person.group.visible;
  }
}
