import * as THREE from "three";
import {DOG, WIDDLE, LOOSE} from "../config";
import {BASKETS, LAUNDRY, TOP} from "../world/house";
import type {Dog} from "./dog";

const TAU = Math.PI * 2;
const clamp = (x: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, x));
const shortest = (from: number, to: number): number =>
  ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;

/**
 * The dog, got out of the attic and into the laundry room. It is the same dog,
 * and borrows the body: the two rooms are too far apart to need both.
 *
 * It digs, then barks, then comes. The bark is the warning, and is always long
 * enough to reach a basket in. It cannot smell a cat for clean washing.
 */
export class LooseDog {
  readonly position = new THREE.Vector3();
  /** It is this one that has the cat. */
  has = false;
  onBark: (loud: number) => void = () => {};
  onComing: () => void = () => {};
  onGone: () => void = () => {};

  private state: "digging" | "barking" | "hunting" = "digging";
  /** Seconds in that state, and in the place it is sniffing at. */
  private t = 0;
  private sniffed = 0;
  /** Where it means to look, nearest first. */
  private places: Array<{x: number; z: number}> = [];
  private chasing = false;
  private barkIn = 0;
  private turnNo = 0;
  private heading = -Math.PI / 2;
  private speed = 0;
  private turning = 0;
  private yaw = 0;
  private pitch = 0;
  private glee = 0;
  private licking = false;
  /** As in dog.ts. */
  wee = false;
  private cocked = 0;

  constructor(private readonly dog: Dog) {
    this.reset();
  }

  reset(): void {
    this.position.set(LAUNDRY.digs.x, TOP, -LAUNDRY.digs.d);
    this.heading = -Math.PI / 2;
    this.speed = this.turning = this.turnNo = 0;
    this.has = this.chasing = this.licking = this.wee = false;
    this.places = [];
    this.enter("digging");
  }

  /** Is it here, and not in the attic, that the dog is to be seen? */
  isAbout(catD: number): boolean {
    return catD > LAUNDRY.d0 - 30;
  }

  hasCaught(cat: THREE.Vector3, hidden: boolean): boolean {
    this.has =
      this.state === "hunting" &&
      !hidden &&
      this.canReach(cat) &&
      Math.hypot(cat.x - this.position.x, cat.z - this.position.z) < DOG.catch;
    return this.has;
  }

  private canReach(cat: THREE.Vector3): boolean {
    const d = -cat.z;
    return d > LAUNDRY.d0 && d < LAUNDRY.d1 && cat.y < TOP + DOG.reachUp;
  }

  private enter(state: "digging" | "barking" | "hunting"): void {
    this.state = state;
    this.t = this.sniffed = this.barkIn = 0;
  }

  update(dt: number, cat: THREE.Vector3, hidden: boolean, lick: boolean): void {
    const d = -cat.z;
    const here = d > LAUNDRY.d0 && d < LAUNDRY.d1;
    this.licking = lick;
    if (!here && !lick) {
      // Straight back to its heap, and starts from the beginning.
      if (this.state !== "digging" || this.t > 0) {
        this.reset();
      }
      return;
    }
    this.t += dt;
    const p = this.position;
    let tx: number = LAUNDRY.digs.x;
    let tz = -LAUNDRY.digs.d;
    let near = 0.3;
    let top: number = LOOSE.trot;
    let face = -Math.PI / 2;
    let watch = false;
    let down = 0;

    if (lick) {
      const side = p.x < cat.x ? -1 : 1;
      tx = cat.x + side * DOG.beside;
      tz = cat.z + (this.wee ? WIDDLE.ahead : -0.3);
      top = DOG.run;
      near = 0.1;
      watch = true;
    } else if (this.state === "digging") {
      down = 0.75 + Math.sin(this.t * 9) * 0.2;
      if (this.t > (this.turnNo === 0 ? LOOSE.soon : LOOSE.digs)) {
        this.enter("barking");
        this.onComing();
      }
    } else if (this.state === "barking") {
      watch = true;
      tx = p.x;
      tz = p.z;
      this.barkIn -= dt;
      if (this.barkIn <= 0) {
        this.barkIn = 0.5;
        this.dog.rig.bark();
        this.onBark(1);
      }
      if (this.t > LOOSE.warns) {
        this.enter("hunting");
        this.look(cat);
      }
    } else if (!hidden && this.canReach(cat)) {
      // There it is!
      this.chasing = watch = true;
      tx = cat.x;
      tz = cat.z;
      top = DOG.run;
      near = 0.2;
    } else {
      if (this.chasing) {
        // It was here a moment ago.
        this.chasing = false;
        this.look(cat);
      }
      const place = this.places[0];
      if (!place) {
        this.turnNo++;
        this.enter("digging");
        this.onGone();
      } else {
        tx = place.x;
        tz = place.z;
        if (Math.hypot(tx - p.x, tz - p.z) < 0.5) {
          this.sniffed += dt;
          down = 0.45 + Math.sin(this.t * 14) * 0.16;
          // At whatever is beside it.
          face = tx > 0 ? Math.PI / 2 : -Math.PI / 2;
          if (this.sniffed > LOOSE.sniffs) {
            this.sniffed = 0;
            this.places.shift();
          }
        }
      }
    }
    if (!lick) {
      tx = clamp(tx, -LOOSE.side, LOOSE.side);
    }
    tz = clamp(tz, -LAUNDRY.d1 + LOOSE.wall, -LAUNDRY.d0 - LOOSE.wall);
    this.go(dt, tx, tz, near, top, face, watch ? cat : null);
    this.pitch = watch ? this.pitch : -down;
    this.glee = lick ? 1 : this.state === "digging" ? 0.6 : 0.9;
  }

  /** First beside where the cat went; and then a couple of others. */
  private look(cat: THREE.Vector3): void {
    const [left, right] = LAUNDRY.lanes;
    const beside = (x: number, z: number): {x: number; z: number} => ({
      x: x < -2.5 || (x < 1 && this.position.x < 0) ? left : right,
      z,
    });
    this.sniffed = 0;
    this.places = [beside(cat.x, cat.z)];
    for (let i = 1; i < LOOSE.places; i++) {
      const {x, d} = BASKETS[(this.turnNo * 3 + i * 4) % BASKETS.length];
      this.places.push(beside(x, -d));
    }
  }

  private go(
    dt: number,
    tx: number,
    tz: number,
    near: number,
    top: number,
    rest: number,
    cat: THREE.Vector3 | null,
  ): void {
    const p = this.position;
    const dx = tx - p.x;
    const dz = tz - p.z;
    const far = Math.hypot(dx, dz);
    const want = far > near ? Math.min(top, (far - near) * 5 + 0.6) : 0;
    this.speed += clamp(want - this.speed, -DOG.accel * dt, DOG.accel * dt);
    let face = cat ? Math.atan2(cat.x - p.x, cat.z - p.z) : rest;
    if (far > near) {
      face = Math.atan2(dx, dz);
    }
    const wee = this.licking && this.wee;
    if (wee) {
      face = 0;
    }
    const turn = clamp(
      shortest(this.heading, face),
      -DOG.turn * dt,
      DOG.turn * dt,
    );
    this.heading += turn;
    this.turning = turn / dt;
    if (far > near) {
      const ahead = Math.cos(shortest(this.heading, face));
      const step = this.speed * Math.max(this.licking ? 0.6 : 0.2, ahead) * dt;
      const go = Math.min(step, far);
      p.x += (dx / far) * go;
      p.z += (dz / far) * go;
    }
    // Round the baskets, not through them.
    if (!this.licking) {
      for (const b of BASKETS) {
        const ox = p.x - b.x;
        const oz = p.z + b.d;
        const off = Math.hypot(ox, oz) || 1;
        if (off < LOOSE.around) {
          const by = LOOSE.around - off;
          p.x += (ox / off) * by;
          p.z += (oz / off) * by;
          // And on round it, if it was making straight for the middle.
          p.x += Math.sign(ox || 1) * by * 0.6;
        }
      }
      p.x = clamp(p.x, -LOOSE.side - 0.6, LOOSE.side + 0.6);
    }
    this.cocked = wee && cat ? Math.sign(cat.x - p.x) || 1 : 0;
    if (cat && !wee) {
      const cx = cat.x - p.x;
      const cz = cat.z - p.z;
      this.yaw = shortest(this.heading, Math.atan2(cx, cz));
      this.pitch = Math.atan2(
        cat.y + 0.7 - (p.y + 0.74 * DOG.size),
        Math.max(0.8, Math.hypot(cx, cz)),
      );
    } else {
      this.yaw = this.pitch = 0;
    }
  }

  render(dt: number, seen: boolean): void {
    const {group, rig} = this.dog;
    group.visible = seen;
    if (!seen) {
      return;
    }
    group.position.copy(this.position);
    group.rotation.y = this.heading;
    rig.update(Math.min(dt, 0.05), {
      speed: this.speed / DOG.size,
      turning: this.turning,
      sitting: false,
      licking: this.licking && !this.wee,
      cocked: this.cocked,
      yaw: this.yaw,
      pitch: this.pitch,
      glee: this.glee,
    });
  }
}
