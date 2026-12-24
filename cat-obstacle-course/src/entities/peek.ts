import * as THREE from "three";
import {PEEK} from "../config";
import type {PairOfEyes} from "../cat/face";
import {PALETTE as C, surface} from "../render/materials";
import {BASKETS, TOP} from "../world/house";
import {Kit} from "../world/kit";

const clamp = (x: number, most: number): number =>
  Math.max(-most, Math.min(most, x));

/**
 * All there is to see of a cat that is down in a basket: the washing pulled
 * up over it, a dark gap, and two eyes. The cat itself is not drawn, or an ear
 * would always be sticking out of somewhere.
 */
export class Peek {
  readonly group = new THREE.Group();
  /** Turned up towards whoever is watching. */
  private readonly front = new THREE.Group();
  private up = 0;

  constructor(private readonly eyes: PairOfEyes) {
    const k = new Kit();
    // Somebody's jumper, over the lot.
    k.of("cloth").ball(0, 0, 0, 0.54, 0.54, 0.47, C.teal, 24);
    k.ball(-0.4, 0.05, -0.1, 0.3, 0.42, 0.3, C.pink, 14);
    k.ball(0.42, 0.08, -0.12, 0.28, 0.4, 0.28, C.yellow, 14);
    // Odds and ends on top, or it looks like a hat.
    k.ball(-0.12, 0.1, 0.42, 0.34, 0.26, 0.12, C.red, 14);
    k.ball(0.2, -0.08, 0.38, 0.24, 0.27, 0.13, C.purple, 14);
    k.ball(-0.34, -0.2, 0.28, 0.2, 0.24, 0.17, C.white, 14);
    // The gap, which is only a very dark place on the front.
    k.ball(0, -0.4, 0, 0.36, 0.13, 0.15, 0x17110f, 20);
    // And the folds round it: a hem that hangs over it, and a sleeve below.
    k.ball(0, -0.42, 0.18, 0.42, 0.17, 0.085, 0x2c8f8c, 18);
    k.ball(0, -0.42, -0.19, 0.44, 0.2, 0.1, C.white, 18);
    this.front.add(k.mesh(surface()));
    this.front.position.y = PEEK.high;
    this.front.rotation.x = -PEEK.tilt;
    eyes.group.position.set(0, 0, 0.5);
    this.front.add(eyes.group);
    this.group.add(this.front);
    this.group.visible = false;
  }

  /** Whether there is enough washing over the cat to leave the cat out. */
  get covers(): boolean {
    return this.up > 0.5;
  }

  /** `eye` is where we are; `scare` is what it is keeping an eye on. */
  render(
    dt: number,
    time: number,
    hidden: boolean,
    cat: THREE.Vector3,
    eye: THREE.Vector3,
    scare: THREE.Vector3,
  ): void {
    // Up at once, so that no ear is left out; and off as soon as it jumps.
    this.up = Math.max(
      0,
      Math.min(1, this.up + ((hidden ? 1 : -1) * dt) / PEEK.takes),
    );
    this.group.visible = this.up > 0;
    if (!this.group.visible) {
      return;
    }
    if (hidden) {
      // In the middle of its basket, wherever in it the cat is.
      const far = (b: {x: number; d: number}): number =>
        Math.hypot(b.x - cat.x, b.d + cat.z);
      const {x, d} = BASKETS.reduce((a, b) => (far(b) < far(a) ? b : a));
      this.group.position.set(x, TOP, -d);
    }
    const at = this.group.position;
    const turn = Math.atan2(eye.x - at.x, eye.z - at.z);
    this.group.rotation.y = turn;
    const grown = this.up * (2 - this.up);
    this.front.scale.setScalar(0.3 + grown * 0.7);
    // Breathing, very quietly.
    this.front.position.y =
      PEEK.high - (1 - grown) * 0.5 + Math.sin(time * 3) * 0.012;

    // It looks out at us, with a glance to whichever side the dog is.
    const dx = scare.x - at.x;
    const dz = scare.z - at.z;
    const side =
      (dx * Math.cos(turn) - dz * Math.sin(turn)) / (Math.hypot(dx, dz) || 1);
    const blink = time % PEEK.blinks;
    this.eyes.set(blink < 0.16 ? 1 : 0, clamp(side * 0.6, PEEK.glance));
  }
}
