import * as THREE from "three";
import {FAIR} from "../config";
import {Bulbs, Kit} from "./kit";
import {Push, Ride, Turning} from "./ride";

// The big wheel. Its cars hang, and so are always the right way up, but they
// rock: as it speeds up and slows down, and for whoever leans to and fro. It can
// be stopped, which is for looking at the view from the top.

const F = FAIR.wheel;
const COLOURS = [0xd8262c, 0xf3b51b, 0x1f8f4d, 0x2269c4] as const;
const WARM = [0xffd27a, 0xff6a5a, 0xffe9b8, 0x7ad0ff] as const;

export class Wheel extends Ride {
  readonly edge = [7.2, 7.2] as const;
  private readonly rim = new THREE.Group();
  private readonly cars: THREE.InstancedMesh;
  private readonly hang = new THREE.Object3D();
  private readonly pace = new Turning(F.speed);
  private round = 0;
  private rock = 0;
  private rocking = 0;
  private mine = 0;

  constructor() {
    super(
      {
        icon: "🎡",
        name: "Ride the big wheel",
        hint: "▲ faster · ▼ slower or stop · lean to rock",
      },
      F.camera,
    );
    const {r, high} = F;
    const frame = new Kit();
    const white = 0xf2f4f6;
    for (const s of [-1, 1]) {
      const x = s * 1.75;
      for (const z of [-5.6, 5.6]) {
        frame.pole([s * 2.5, -1.2, z], [x, high, 0], 0.17, white, 10);
      }
      frame.pole([s * 2.27, 5.2, -3.55], [s * 2.27, 5.2, 3.55], 0.1, white);
      frame.box([1.5, 0.5, 12.6], 0x3a4654, [s * 2.5, -0.1, 0]);
    }
    frame.pole([-2, high, 0], [2, high, 0], 0.3, 0x3a4654, 16);
    // Where they get on, and off.
    frame.box([3.2, 0.34, 4.6], 0x8d949b, [-4, 0.1, 0]);
    frame.box([2.6, 2.3, 2], 0xd8262c, [-4.2, 1.2, 4.6]);
    frame.box([2.9, 0.2, 2.3], 0xf3b51b, [-4.2, 2.42, 4.6]);
    frame.box([0.06, 0.9, 1.5], 0x27313c, [-5.52, 1.6, 4.6]);
    this.group.add(frame.mesh(), this.rim);

    const rim = new Kit();
    const bulbs = new Bulbs();
    for (const s of [-1, 1]) {
      const x = s * 1.05;
      rim.hoop(r, 0.11, 0xf2f4f6, [x, 0, 0], true, 72);
      rim.hoop(r * 0.62, 0.06, 0xd8262c, [x, 0, 0], true, 48);
      bulbs.round(r + 0.14, 72, WARM, [x + s * 0.1, 0, 0], true, 0.12);
      for (let k = 0; k < F.cars; k++) {
        const a = (k / F.cars) * Math.PI * 2;
        const b = ((k + 0.5) / F.cars) * Math.PI * 2;
        const at = (t: number, far: number): [number, number, number] => [
          x,
          Math.cos(t) * far,
          Math.sin(t) * far,
        ];
        rim.pole(at(a, 0.3), at(a, r), 0.07, 0xf2f4f6);
        rim.pole(at(b, r * 0.62), at(a, r), 0.035, 0xf3b51b, 6);
        rim.pole(
          at(b - (Math.PI * 2) / F.cars, r * 0.62),
          at(a, r),
          0.035,
          0xf3b51b,
          6,
        );
        for (let n = 1; n < 9; n++) {
          const [bx, by, bz] = at(a, (r * n) / 9);
          bulbs.one([bx + s * 0.1, by, bz], WARM[k % 4], 0.085);
        }
      }
      rim.add(
        new THREE.CylinderGeometry(1.1, 1.1, 0.12, 24),
        0xd8262c,
        [x + s * 0.1, 0, 0],
        [0, 0, Math.PI / 2],
      );
    }
    for (let k = 0; k < F.cars; k++) {
      const a = (k / F.cars) * Math.PI * 2;
      const [y, z] = [Math.cos(a) * r, Math.sin(a) * r];
      rim.pole([-1.05, y, z], [1.05, y, z], 0.07, 0x3a4654);
    }
    this.rim.add(rim.mesh());
    bulbs.addTo(this.rim);
    this.rim.position.y = high;

    // One car, hung by the top of it. The wheel is seen from the front, and so
    // that is the way they look.
    const car = new Kit();
    const low = -F.hangs;
    car.drum(0.84, 0.62, 0.62, 0xffffff, [0, low - 0.34, 0], 20);
    car.drum(0.86, 0.86, 0.07, 0xf3c95a, [0, low + 0.28, 0], 20);
    car.drum(0.8, 0.62, 0.02, 0x59626b, [0, low - 0.33, 0], 20);
    car.add(
      new THREE.CylinderGeometry(0.72, 0.6, 0.3, 20, 1, false, 0, Math.PI),
      0x6a2b2f,
      [0, low - 0.13, 0],
    );
    for (const z of [-0.66, 0.66]) {
      car.pole([0, low + 0.3, z], [0, 0, z * 0.1], 0.03, 0xdfe4e8);
    }
    car.tent(1, 0.5, [0xffffff, 0xf4e6c8], [0, -0.62, 0], 12, 0.14);
    this.cars = car.many(F.cars, r + 3, high);
    for (let k = 0; k < F.cars; k++) {
      this.cars.setColorAt(k, new THREE.Color(COLOURS[k % 4]));
    }
    this.group.add(this.cars, this.hang);
    this.hang.add(this.perch);
    this.perch.position.set(0.34, low + 0.02, 0);
    this.perch.rotation.y = Math.PI / 2;
    this.move(null, 0);
  }

  override board(): void {
    // Whichever is at the bottom.
    const each = (Math.PI * 2) / F.cars;
    this.mine =
      (((Math.round((Math.PI - this.round) / each) % F.cars) + F.cars) %
        F.cars) |
      0;
    this.put();
    super.board();
  }

  protected move(push: Push | null, dt: number): void {
    const was = this.pace.now;
    this.round += this.pace.step(push, dt);
    const {pull, drag, most, push: lean} = F.rock;
    const shove = (this.pace.now - was) * 2.2;
    this.rocking +=
      ((push ? push.across * lean : 0) -
        pull * this.rock -
        drag * this.rocking) *
        dt +
      shove;
    this.rock = THREE.MathUtils.clamp(
      this.rock + this.rocking * dt,
      -most,
      most,
    );
    this.rim.rotation.x = this.round;
    this.put();
  }

  private put(): void {
    const {hang, cars} = this;
    for (let k = F.cars - 1; k >= 0; k--) {
      const n = k === 0 ? this.mine : k <= this.mine ? k - 1 : k;
      const a = this.round + (n / F.cars) * Math.PI * 2;
      hang.position.set(0, F.high + Math.cos(a) * F.r, Math.sin(a) * F.r);
      hang.rotation.x = n === this.mine ? this.rock : this.rock * 0.3;
      hang.updateMatrix();
      cars.setMatrixAt(n, hang.matrix);
    }
    // It is left at theirs, which is the one that the perch goes with.
    cars.instanceMatrix.needsUpdate = true;
  }
}
