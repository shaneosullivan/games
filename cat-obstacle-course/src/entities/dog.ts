import * as THREE from "three";
import {underneath} from "../render/plain";
import {softSpot} from "../render/spot";
import {DOG, WIDDLE} from "../config";
import {DogRig} from "../dog/rig";
import {ATTIC, DOG_BED, UPSTAIRS} from "../world/house";

const TAU = Math.PI * 2;
const clamp = (x: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, x));
const shortest = (from: number, to: number): number =>
  ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;

/**
 * The dog in the attic. It would never hurt a cat. It is only extremely
 * pleased to see one, and has a very wet tongue.
 *
 * It keeps underneath the cat, looking up, for as long as the cat is out of
 * reach; and is on it in a moment if it comes down.
 */
export class Dog {
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3();
  /** Called every time it barks. */
  onBark: (loud: number) => void = () => {};

  /** There is only the one dog: see looseDog.ts. */
  readonly rig = new DogRig();
  private heading = 0;
  private speed = 0;
  private turning = 0;
  private still = 0;
  private barkIn = 1;
  /** Barks left in this lot. */
  private volley = 0;
  private yaw = 0;
  private pitch = 0;
  private glee = 0;
  private licking = false;
  /** Set by the game, while it has the cat: has it finished licking? */
  wee = false;
  private cocked = 0;

  constructor() {
    const spot = softSpot(2.9, 4.2);
    spot.position.y = 0.07;
    underneath(spot);
    this.group.add(spot);
    this.group.add(this.rig.group);
    this.reset();
  }

  reset(): void {
    this.position.set(DOG_BED.x, UPSTAIRS, -DOG_BED.d);
    this.heading = 0;
    this.speed = this.turning = 0;
    this.still = 5;
    this.barkIn = 1;
    this.volley = 0;
    this.licking = this.wee = false;
    this.cocked = 0;
  }

  /** Is the cat down where the dog can get at it? */
  static canReach(cat: THREE.Vector3): boolean {
    const d = -cat.z;
    return d > ATTIC.gate0 && d < ATTIC.gate1 && cat.y < UPSTAIRS + DOG.reachUp;
  }

  /** Nose to tail with it. */
  hasCaught(cat: THREE.Vector3): boolean {
    return (
      Dog.canReach(cat) &&
      Math.hypot(cat.x - this.position.x, cat.z - this.position.z) < DOG.catch
    );
  }

  /** `lick` while it has the cat. */
  update(dt: number, cat: THREE.Vector3, lick: boolean): void {
    const p = this.position;
    const d = -cat.z;
    const about = d > ATTIC.d0 - 1 && d < ATTIC.d1;
    const chasing = Dog.canReach(cat);
    this.licking = lick;

    // Where it wants to be.
    let tx: number = DOG_BED.x;
    let tz = -DOG_BED.d;
    let near = 0.3;
    let top: number = DOG.trot;
    if (lick) {
      // Beside the cat, so that it is not between it and the camera.
      const side = p.x < cat.x ? -1 : 1;
      tx = cat.x + side * DOG.beside;
      tz = cat.z + (this.wee ? WIDDLE.ahead : -0.3);
      top = DOG.run;
      near = 0.1;
    } else if (chasing) {
      tx = cat.x;
      tz = cat.z;
      top = DOG.run;
      // Right up to it. Told to stop beside a cat, it stopped short of the ones
      // along the walls, and they could walk straight past.
      near = 0.2;
    } else if (about) {
      tx = cat.x;
      // Further in than the cat, so that it looks back up at it and we get to
      // see its face.
      tz = cat.z - 1.6;
      near = this.still > 0 ? 2.2 : 0.7;
    }
    tx = clamp(tx, -DOG.side, DOG.side);
    tz = clamp(tz, -ATTIC.gate1 + DOG.fromGate, -ATTIC.gate0 - DOG.fromGate);

    const dx = tx - p.x;
    const dz = tz - p.z;
    const far = Math.hypot(dx, dz);
    const want = far > near ? Math.min(top, (far - near) * 5 + 0.6) : 0;
    this.speed += clamp(want - this.speed, -DOG.accel * dt, DOG.accel * dt);
    this.still = this.speed < 0.2 && want === 0 ? this.still + dt : 0;

    // Moving, it faces the way it goes; standing, it faces the cat.
    const cx = cat.x - p.x;
    const cz = cat.z - p.z;
    const watch = about || lick;
    let face = watch && Math.hypot(cx, cz) > 0.9 ? Math.atan2(cx, cz) : 0;
    if (!watch && far < near) {
      face = 0;
    }
    if (far > near) {
      face = Math.atan2(dx, dz);
    }
    const wee = lick && this.wee;
    if (wee) {
      // Side on, looking the other way as if it were nothing to do with it.
      face = 0;
    }
    this.cocked = wee ? Math.sign(cx) || 1 : 0;
    const turn = clamp(
      shortest(this.heading, face),
      -DOG.turn * dt,
      DOG.turn * dt,
    );
    this.heading += turn;
    this.turning = turn / dt;
    // It goes forwards, not sideways: slow until it is pointing the right way.
    const ahead = far > 0.01 ? Math.cos(shortest(this.heading, face)) : 0;
    const step = this.speed * Math.max(lick ? 0.6 : 0.15, ahead) * dt;
    if (far > near) {
      const go = Math.min(step, far);
      p.x += (dx / far) * go;
      p.z += (dz / far) * go;
    }
    // Round the scratching post, not through it.
    const ox = p.x - ATTIC.post.x;
    const oz = p.z + ATTIC.post.d;
    const off = Math.hypot(ox, oz) || 1;
    if (off < DOG.around && !lick) {
      p.x += (ox / off) * (DOG.around - off);
      p.z += (oz / off) * (DOG.around - off);
    }
    // Its bed is soft, but it is still a step up.
    const onBed = Math.hypot(p.x - DOG_BED.x, p.z + DOG_BED.d) < 1.7;
    const y = UPSTAIRS + (onBed ? DOG_BED.top : 0);
    p.y += (y - p.y) * Math.min(1, dt * 9);

    this.yaw = watch && !wee ? shortest(this.heading, Math.atan2(cx, cz)) : 0;
    const eyes = p.y + 0.74 * DOG.size;
    this.pitch =
      watch && !wee
        ? Math.atan2(cat.y + 0.7 - eyes, Math.max(0.8, Math.hypot(cx, cz)))
        : 0;
    this.glee = lick ? 1 : about ? 0.85 : 0.2;
    this.talk(dt, d, chasing, lick);
  }

  /** Two or three at a time, as they do; and one can be heard from the
   *  stairs, by way of warning. */
  private talk(dt: number, d: number, chasing: boolean, lick: boolean): void {
    const hears = d > ATTIC.d0 - DOG.hears && d < ATTIC.d1;
    if (!hears || lick) {
      this.volley = 0;
      return;
    }
    this.barkIn -= dt;
    if (this.barkIn > 0) {
      return;
    }
    if (this.volley <= 0) {
      this.volley = 2 + Math.floor(Math.random() * 2);
    }
    this.rig.bark();
    this.onBark(d < ATTIC.d0 ? 0.35 : 1);
    this.volley--;
    this.barkIn =
      this.volley > 0
        ? 0.42
        : (chasing ? 0.5 : DOG.barkEvery) * (0.7 + Math.random() * 0.8);
  }

  setFur(share: number, plain: boolean): void {
    this.rig.setFur(share, plain);
  }

  render(dt: number, catD: number): void {
    // A lot of dog to draw, and three rooms away nobody can see it.
    this.group.visible = catD > ATTIC.d0 - 13;
    if (!this.group.visible) {
      return;
    }
    this.group.position.copy(this.position);
    this.group.rotation.y = this.heading;
    this.rig.update(Math.min(dt, 0.05), {
      speed: this.speed / DOG.size,
      turning: this.turning,
      sitting: this.still > DOG.sitAfter && !this.licking,
      licking: this.licking && !this.wee,
      cocked: this.cocked,
      yaw: this.yaw,
      pitch: this.pitch,
      glee: this.glee,
    });
  }
}
