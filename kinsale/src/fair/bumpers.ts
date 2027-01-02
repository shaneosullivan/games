import * as THREE from "three";
import {FAIR} from "../config";
import {Bulbs, Kit, sitter} from "./kit";
import {Push, Ride, angle} from "./ride";

// The bumper cars. Theirs is driven with the stick, and the others drive
// themselves: each picks somebody to go for, or somewhere to go, and thinks
// again when it has hit something.

const F = FAIR.bumpers;
const PAINT = [
  0xd8262c, 0x1f6fc4, 0xf2b01e, 0x1f9a58, 0x8a3fb0, 0xf07a1e, 0x17a3a8,
  0xe85a93, 0x6a7a2a,
];

interface Car {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  /** Where it is off to, or which other car it is after; and for how long. */
  to: [number, number];
  after: number;
  bored: number;
  /** Seconds that it is backing out of somewhere. */
  backs: number;
}

export class Bumpers extends Ride {
  readonly edge = [F.half[0] + 0.5, F.half[1] + 0.5] as const;
  override readonly follows = true;
  private readonly cars: ReadonlyArray<Car>;
  private readonly bodies: THREE.InstancedMesh;
  /** Everybody at the wheel of one, and what they have on. */
  private readonly drivers: ReadonlyArray<THREE.InstancedMesh>;
  private readonly mine = new THREE.Object3D();

  constructor() {
    super(
      {
        icon: "🚗",
        name: "Drive a bumper car",
        hint: "The stick drives it. Bump them all!",
      },
      F.camera,
    );
    const [hu, hv] = F.half;
    const {floor} = F;
    const k = new Kit();
    k.box([hu * 2 + 1.6, 1.3, hv * 2 + 1.6], 0x23303c, [0, floor - 0.69, 0]);
    k.box([hu * 2, 0.06, hv * 2], 0x59636e, [0, floor - 0.03, 0]);
    for (const s of [-1, 1]) {
      // A rubber rail all round, on a kerb.
      k.box([hu * 2 + 0.7, 0.42, 0.3], 0xd8262c, [
        0,
        floor + 0.2,
        s * (hv + 0.17),
      ]);
      k.box([0.3, 0.42, hv * 2 + 0.7], 0xd8262c, [
        s * (hu + 0.17),
        floor + 0.2,
        0,
      ]);
      k.box([hu * 2 + 0.72, 0.1, 0.32], 0xf6f2e6, [
        0,
        floor + 0.22,
        s * (hv + 0.17),
      ]);
      k.box([0.32, 0.1, hv * 2 + 0.72], 0xf6f2e6, [
        s * (hu + 0.17),
        floor + 0.22,
        0,
      ]);
    }
    const bulbs = new Bulbs();
    const colours = [0xffe7a8, 0xff6a5a, 0x7ad0ff, 0x9dff9a];
    const posts: Array<[number, number, number]> = [];
    for (const s of [-1, 1]) {
      for (const u of [-1, 0, 1]) {
        posts.push([u * (hu + 0.55), 4.6, s * (hv + 0.55)]);
      }
    }
    posts.forEach(([x, y, z], n) => {
      k.pole([x, -1, z], [x, y, z], 0.09, 0xf6f2e6, 10);
      k.ball(0.2, [0xf2b01e, 0xd8262c][n % 2], [x, y + 0.1, z]);
    });
    // Strings of lights across the top, and no roof, so that it can all be seen.
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [3, 4],
      [4, 5],
      [0, 3],
      [1, 4],
      [2, 5],
      [0, 4],
      [1, 5],
    ]) {
      bulbs.string(posts[a], posts[b], 14, 0.5, colours);
    }
    this.group.add(k.mesh());
    bulbs.addTo(this.group);

    const car = new Kit();
    // The rubber round the bottom of it, which is as big as it is.
    car.add(
      new THREE.TorusGeometry(0.72, 0.17, 8, 28),
      0x1b1f24,
      [0, 0.26, 0],
      [Math.PI / 2, 0, 0],
      [0.94, 1.2, 1],
    );
    car.ball(0.72, 0xffffff, [0, 0.3, -0.04], [0.92, 0.5, 1.2]);
    car.ball(0.42, 0xffffff, [0, 0.45, -0.52], [1.25, 0.6, 0.85]);
    car.box([0.9, 0.06, 0.74], 0x2a2f36, [0, 0.6, 0.2]);
    car.box([0.86, 0.58, 0.14], 0x2a2f36, [0, 0.82, 0.62], [0.16, 0, 0]);
    car.box([0.92, 0.1, 0.2], 0xf3c95a, [0, 1.12, 0.67], [0.16, 0, 0]);
    car.ball(0.09, 0xfff6c8, [-0.3, 0.52, -0.86]);
    car.ball(0.09, 0xfff6c8, [0.3, 0.52, -0.86]);
    car.add(
      new THREE.TorusGeometry(0.17, 0.025, 6, 18),
      0x1b1f24,
      [0, 0.94, -0.16],
      [-0.5, 0, 0],
    );
    car.pole([0, 0.6, -0.34], [0, 0.94, -0.17], 0.025, 0x1b1f24, 6);
    this.bodies = car.many(F.cars, hu + hv, 1);
    PAINT.forEach((colour, n) => {
      if (n < F.cars) {
        this.bodies.setColorAt(n, new THREE.Color(colour));
      }
    });
    const driver = new Kit();
    const worn = new Kit();
    sitter(driver, 0xffffff, 0x3a2416, 0xe8b894, [0, 0.66, 0.28], worn);
    this.drivers = [driver, worn].map(one => one.many(F.cars, hu + hv, 1));
    [
      0xffffff, 0x8fd0ff, 0xffb0a0, 0xfff09a, 0xb8f0b0, 0xe0b8ff, 0xffffff,
      0xffd090, 0x9af0e8,
    ].forEach((colour, n) => {
      if (n < F.cars) {
        this.drivers[1].setColorAt(n, new THREE.Color(colour));
      }
    });
    this.group.add(this.bodies, ...this.drivers, this.mine);
    this.mine.add(this.perch);
    this.perch.position.set(0, 0.64, 0.26);
    this.cars = Array.from({length: F.cars}, (_, n) => ({
      x: ((n % 5) - 2) * 4.2,
      z: n < 5 ? hv - 2 : -hv + 2,
      vx: 0,
      vz: 0,
      yaw: n < 5 ? 0 : Math.PI,
      to: [0, 0],
      after: -1,
      bored: 0,
      backs: 0,
    }));
    this.show(false);
  }

  override board(): void {
    this.show(true);
    super.board();
  }

  override leave(): void {
    this.show(false);
  }

  protected move(push: Push | null, dt: number): void {
    // So small a step that nothing gets through anything.
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    for (let n = 0; n < steps; n++) {
      this.go(push, dt / steps);
    }
    this.show(push !== null);
  }

  private go(push: Push | null, dt: number): void {
    const {cars} = this;
    cars.forEach((car, n) => {
      if (push && n === 0) {
        this.drive(car, push.across, push.along, 1, dt);
      } else {
        this.think(car, n, dt);
      }
    });
    const [hu, hv] = [F.half[0] - F.r, F.half[1] - F.r];
    cars.forEach((car, n) => {
      car.x += car.vx * dt;
      car.z += car.vz * dt;
      for (const [at, v, most] of [
        ["x", "vx", hu],
        ["z", "vz", hv],
      ] as const) {
        const side = Math.sign(car[at]);
        if (Math.abs(car[at]) > most) {
          car[at] = side * most;
          const hard = car[v] * side;
          if (hard > 0) {
            car[v] = -car[v] * F.bounce * 0.7;
            this.hit(car, n, hard, push);
          }
        }
      }
    });
    for (let n = 0; n < cars.length; n++) {
      for (let m = n + 1; m < cars.length; m++) {
        this.meet(n, m, push);
      }
    }
  }

  private drive(
    car: Car,
    across: number,
    along: number,
    share: number,
    dt: number,
  ): void {
    const [fx, fz] = [-Math.sin(car.yaw), -Math.cos(car.yaw)];
    let on = car.vx * fx + car.vz * fz;
    const aside = car.vx * -fz + car.vz * fx;
    const top = along > 0 ? F.most * share : F.back;
    on += along * F.gas * share * dt;
    on = THREE.MathUtils.clamp(on, -F.most * 1.3, F.most * 1.3);
    if (Math.abs(on) > top || Math.abs(along) < 0.1) {
      on *= Math.exp(-F.drag * dt);
    }
    // It turns on the spot too, or a corner would be the end of it.
    const turns = F.steer * (0.45 + 0.55 * Math.min(1, Math.abs(on) / 2));
    car.yaw -= across * turns * (along < -0.1 && on < 0 ? -1 : 1) * dt;
    const slid = aside * Math.pow(F.slides, dt * 2);
    const [gx, gz] = [-Math.sin(car.yaw), -Math.cos(car.yaw)];
    car.vx = gx * on - gz * slid;
    car.vz = gz * on + gx * slid;
  }

  private think(car: Car, n: number, dt: number): void {
    const {cars} = this;
    car.bored -= dt;
    car.backs -= dt;
    if (car.bored < 0) {
      car.bored = 2 + Math.random() * 4;
      // Now and then it is them that somebody goes for.
      car.after =
        Math.random() < 0.6 ? Math.floor(Math.random() * cars.length) : -1;
      if (car.after === n) {
        car.after = -1;
      }
      car.to = [
        (Math.random() * 2 - 1) * (F.half[0] - 2),
        (Math.random() * 2 - 1) * (F.half[1] - 2),
      ];
    }
    const other = cars[car.after];
    const [tx, tz] = other ? [other.x, other.z] : car.to;
    const [dx, dz] = [tx - car.x, tz - car.z];
    if (!other && Math.hypot(dx, dz) < 1.5) {
      car.bored = 0;
    }
    const off = angle(Math.atan2(-dx, -dz) - car.yaw);
    const across = THREE.MathUtils.clamp(-off * 1.6, -1, 1);
    const backs = car.backs > 0;
    this.drive(
      car,
      backs ? across * -1 : across,
      backs ? -1 : Math.abs(off) > 1.6 ? 0.35 : 1,
      F.others,
      dt,
    );
  }

  private meet(n: number, m: number, push: Push | null): void {
    const [a, b] = [this.cars[n], this.cars[m]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const far = Math.hypot(dx, dz);
    if (far >= F.r * 2 || far < 1e-4) {
      return;
    }
    const [x, z] = [dx / far, dz / far];
    const by = F.r - far / 2;
    a.x -= x * by;
    a.z -= z * by;
    b.x += x * by;
    b.z += z * by;
    const closing = (a.vx - b.vx) * x + (a.vz - b.vz) * z;
    if (closing <= 0) {
      return;
    }
    // They are all as heavy as each other.
    const each = (closing * (1 + F.bounce)) / 2;
    a.vx -= x * each;
    a.vz -= z * each;
    b.vx += x * each;
    b.vz += z * each;
    this.hit(a, n, closing, push);
    this.hit(b, m, closing, push);
  }

  private hit(car: Car, n: number, hard: number, push: Push | null): void {
    if (push && n === 0) {
      this.onBump(hard);
    } else if (hard > 0.8 && car.backs < -1) {
      car.backs = 0.5 + Math.random() * 0.6;
      car.bored = Math.min(car.bored, 1.2);
    }
  }

  private show(ridden: boolean): void {
    const {mine, cars} = this;
    for (let n = cars.length - 1; n >= 0; n--) {
      const {x, z, yaw} = cars[n];
      mine.position.set(x, F.floor, z);
      mine.rotation.y = yaw;
      mine.scale.setScalar(1);
      mine.updateMatrix();
      this.bodies.setMatrixAt(n, mine.matrix);
      if (n === 0 && ridden) {
        // Whoever had it has got out.
        mine.scale.setScalar(0);
        mine.updateMatrix();
        this.drivers.forEach(one => one.setMatrixAt(n, mine.matrix));
        mine.scale.setScalar(1);
      } else {
        this.drivers.forEach(one => one.setMatrixAt(n, mine.matrix));
      }
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.drivers.forEach(one => (one.instanceMatrix.needsUpdate = true));
  }
}
