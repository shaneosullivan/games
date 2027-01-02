import * as THREE from "three";
import {FAIR} from "../config";
import {Kit} from "./kit";
import {Push, Ride, angle} from "./ride";

// The bouncy castle. They are on their feet on it, and never stop: the stick is
// for where to come down, and ▲ for how high to go from there.

const F = FAIR.castle;

export class Castle extends Ride {
  readonly edge = [F.half + 0.6, F.half + 0.6] as const;
  override readonly stands = true;
  private readonly spot = new THREE.Vector3(0, F.floor, 0);
  private readonly going = new THREE.Vector3();
  private readonly blown: THREE.Mesh;
  private dent = 0;
  private looks = 0;

  constructor() {
    super(
      {
        icon: "🏰",
        name: "Jump on the bouncy castle",
        hint: "▲ bounce higher · the stick moves you",
      },
      F.camera,
    );
    const {half, floor} = F;
    const k = new Kit();
    const [red, yellow, blue, green] = [0xe2383f, 0xf7c92e, 0x2f7fd6, 0x35ad5c];
    const tube = 0.5;
    // The floor is a row of fat rolls.
    const rolls = 9;
    const each = (half * 2) / rolls;
    for (let n = 0; n < rolls; n++) {
      k.add(
        new THREE.CapsuleGeometry(each * 0.56, half * 2 - 0.6, 6, 12),
        n % 2 ? yellow : red,
        [(n - (rolls - 1) / 2) * each, floor - each * 0.5, 0],
        [Math.PI / 2, 0, 0],
      );
    }
    k.box([half * 2, floor + 0.7, half * 2], blue, [0, floor / 2 - 0.75, 0]);
    // Walls of them on three sides, with battlements; the front is open, for
    // everybody to see in.
    for (const [x, z, turn] of [
      [0, -half, 0],
      [-half, 0, Math.PI / 2],
      [half, 0, Math.PI / 2],
    ] as const) {
      for (let row = 0; row < 3; row++) {
        k.add(
          new THREE.CapsuleGeometry(tube * 0.62, half * 2 - 1, 6, 12),
          row % 2 ? yellow : blue,
          [x, floor + 0.35 + row * 0.62, z],
          [0, turn, Math.PI / 2],
        );
      }
      for (let n = -2; n <= 2; n++) {
        const along = n * 1.45;
        k.ball(
          0.42,
          n % 2 ? red : yellow,
          turn ? [x, floor + 2.15, along] : [along, floor + 2.15, z],
          [1, 1.1, 1],
        );
      }
    }
    for (const [x, z] of [
      [-half, -half],
      [half, -half],
      [-half, half],
      [half, half],
    ]) {
      for (let row = 0; row < 6; row++) {
        k.ball(
          0.72,
          row % 2 ? red : yellow,
          [x, 0.4 + row * 0.68, z],
          [1, 0.68, 1],
        );
      }
      k.add(new THREE.ConeGeometry(0.85, 1.5, 20), blue, [x, 4.9, z]);
      k.ball(0.16, yellow, [x, 5.7, z]);
    }
    k.add(
      new THREE.CapsuleGeometry(0.55, half * 2 - 2.4, 6, 12),
      green,
      [0, 0.15, half + 0.55],
      [0, 0, Math.PI / 2],
    );
    this.blown = k.mesh();
    this.group.add(this.blown);
    this.perch.position.copy(this.spot);
  }

  override board(): void {
    this.spot.set(0, F.floor, 2);
    this.going.set(0, 0, 0);
    super.board();
  }

  protected move(push: Push | null, dt: number): void {
    const {spot, going, perch} = this;
    const {half, floor, pull, springs, pace} = F;
    this.dent *= Math.exp(-7 * dt);
    if (push) {
      // The way the camera looks, in the castle's own space.
      const yaw = push.yaw - this.facing();
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      const on = Math.max(-1, Math.min(1, push.along));
      const wx = (c * push.across - s * on) * pace;
      const wz = (-s * push.across - c * on) * pace;
      const ease = 1 - Math.exp(-3 * dt);
      going.x += (wx - going.x) * ease;
      going.z += (wz - going.z) * ease;
      going.y -= pull * dt;
      spot.addScaledVector(going, dt);
      const room = half - 1;
      for (const at of ["x", "z"] as const) {
        if (Math.abs(spot[at]) > room) {
          // Off the wall again, which is as soft as the floor.
          spot[at] = Math.sign(spot[at]) * room;
          going[at] *= -0.6;
        }
      }
      if (spot.y < floor && going.y < 0) {
        spot.y = floor;
        const fell = -going.y;
        going.y = push.lift > 0 ? springs[1] : Math.max(springs[0], fell * 0.7);
        this.dent = 1;
        this.onBump(going.y);
      }
      if (Math.hypot(going.x, going.z) > 0.5) {
        const to = Math.atan2(-going.x, -going.z);
        this.looks += angle(to - this.looks) * (1 - Math.exp(-8 * dt));
      }
    }
    const aloft = THREE.MathUtils.clamp((spot.y - floor) / 0.5, 0, 1);
    this.seat.cheer = aloft;
    perch.position.copy(spot);
    perch.rotation.y = this.looks;
    this.blown.scale.set(
      1 + 0.012 * this.dent,
      1 - 0.035 * this.dent,
      1 + 0.012 * this.dent,
    );
  }

  /** How far round the castle is turned in the world. */
  private facing(): number {
    const e = this.group.matrixWorld.elements;
    return Math.atan2(e[8], e[10]);
  }
}
