import * as THREE from "three";
import {FAIR} from "../config";
import {At, Bulbs, Kit, faces} from "./kit";
import {Push, Ride} from "./ride";

// The pirate ship: a pendulum. ▲ pushes it the way that it is going already,
// which is how a swing is made to go higher, and ▼ holds it back.

const F = FAIR.ship;

/** How wide it is and how deep, so much of the way from one end to the other. */
const LONG = 4.9;
const wide = (t: number): number =>
  1.35 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 3.2)) + 0.05;
const keel = (t: number): number => -0.95 + 1.15 * Math.abs(t) ** 2.6;
const edge = (t: number): number => 0.35 + 0.95 * Math.abs(t) ** 3;

export class Ship extends Ride {
  readonly edge = [6.5, 3.4] as const;
  private readonly swing = new THREE.Group();
  private angle = 0.3;
  private going = 0;

  constructor() {
    super(
      {
        icon: "🏴‍☠️",
        name: "Ride the pirate ship",
        hint: "▲ higher · ▼ slow down",
      },
      F.camera,
    );
    const {high, long} = F;
    const frame = new Kit();
    const red = 0xb3262b;
    for (const s of [-1, 1]) {
      for (const x of [-4.6, 4.6]) {
        frame.pole([x, -1.2, s * 2.4], [0, high, s * 1.9], 0.2, red, 10);
      }
      frame.pole(
        [-2.3, high / 2, s * 2.15],
        [2.3, high / 2, s * 2.15],
        0.1,
        red,
      );
      frame.box([11, 0.5, 0.7], 0x3a2c22, [0, -0.1, s * 2.4]);
    }
    frame.pole([0, high, -2.1], [0, high, 2.1], 0.26, 0xe9b843, 16);
    this.group.add(frame.mesh(), this.swing);
    this.swing.position.y = high;
    const lights = new Bulbs();
    for (const s of [-1, 1]) {
      for (const x of [-4.6, 4.6]) {
        for (let n = 1; n < 14; n++) {
          const t = n / 14;
          lights.one(
            [x * (1 - t), high * t, s * (2.62 - 0.5 * t)],
            n % 3 ? 0xffe2a0 : 0xff7a5a,
            0.09,
          );
        }
      }
    }
    lights.addTo(this.group);

    const ship = new Kit();
    const steps = 18;
    const at = (n: number): number => (n / steps) * 2 - 1;
    const wood = [0x8a5a30, 0x7a4d28, 0x93632f];
    // Planks: from the keel out and up to the edge.
    const rows = 5;
    const spot = (n: number, row: number, s: number, thin = 1): At => {
      const t = at(n);
      const up = row / rows;
      const y = keel(t) + (edge(t) - keel(t)) * up;
      return [
        t * LONG,
        y - long,
        s * wide(t) * Math.sin(up ** 0.55 * 1.57) * thin,
      ];
    };
    for (let n = 0; n < steps; n++) {
      for (let row = 0; row < rows; row++) {
        for (const s of [-1, 1]) {
          const a = spot(n, row, s);
          const b = spot(n + 1, row, s);
          const c = spot(n + 1, row + 1, s);
          const d = spot(n, row + 1, s);
          const out = s < 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
          const colour = row === rows - 1 ? 0xe9b843 : wood[row % 3];
          ship.add(faces(out), colour);
          ship.add(faces([...out].reverse()), 0x6a4424);
        }
      }
    }
    // The floor, and rows to sit in, all looking in to the middle.
    for (let n = 2; n < steps - 2; n++) {
      const [a, b] = [at(n), at(n + 1)];
      const y = (t: number): number => Math.max(keel(t) + 0.25, -0.62) - long;
      const [wa, wb] = [wide(a) * 0.86, wide(b) * 0.86];
      const p: Array<At> = [
        [a * LONG, y(a), -wa],
        [b * LONG, y(b), wb],
        [b * LONG, y(b), -wb],
        [a * LONG, y(a), -wa],
        [a * LONG, y(a), wa],
        [b * LONG, y(b), wb],
      ];
      ship.add(faces(p), 0xa9773f);
    }
    for (const s of [-1, 1]) {
      [1.2, 2.2, 3.2, 4].forEach((x, n) => {
        const y = [-0.2, -0.16, 0.02, 0.28][n] - long;
        const across = wide(x / LONG) * 1.45;
        ship.box([0.5, 0.08, across], 0xb3262b, [s * x, y, 0]);
        ship.box([0.08, 0.55, across], 0xb3262b, [s * (x + 0.27), y + 0.3, 0]);
        ship.pole(
          [s * (x - 0.38), y + 0.36, -across / 2],
          [s * (x - 0.38), y + 0.36, across / 2],
          0.03,
          0xdfe4e8,
        );
      });
      // What it hangs by.
      for (const z of [-1, 1]) {
        ship.pole(
          [s * 2.6, 0.45 - long, z * wide(2.6 / LONG)],
          [0, 0, z * 1.5],
          0.1,
          0xe9b843,
        );
      }
    }
    // A dragon at one end, and a tail at the other.
    const prow: Array<At> = [
      [4.7, 0.9, 0],
      [5.3, 1.7, 0],
      [5.4, 2.5, 0],
      [5.1, 3, 0],
    ];
    prow.forEach(([x, y], n) => {
      const next = prow[n + 1];
      if (next) {
        ship.pole(
          [x, y - long, 0],
          [next[0], next[1] - long, 0],
          0.2 - n * 0.025,
          0x1f8f4d,
          10,
        );
        ship.ball(0.2 - n * 0.02, 0x1f8f4d, [next[0], next[1] - long, 0]);
      }
    });
    ship.ball(0.3, 0x1f8f4d, [5.35, 3.1 - long, 0], [1.6, 0.85, 0.85]);
    ship.ball(0.2, 0x1f8f4d, [5.8, 3 - long, 0], [1.2, 0.7, 0.85]);
    for (const s of [-1, 1]) {
      ship.ball(0.07, 0xf6e05a, [5.45, 3.3 - long, s * 0.2]);
      ship.ball(0.035, 0x111111, [5.5, 3.32 - long, s * 0.25]);
      ship.add(
        new THREE.ConeGeometry(0.06, 0.4, 6),
        0xe9b843,
        [5.05, 3.45 - long, s * 0.14],
        [0, 0, 0.6],
      );
    }
    ship.pole([-4.7, 0.9 - long, 0], [-5.4, 2.2 - long, 0], 0.16, 0x1f8f4d, 10);
    ship.add(
      new THREE.ConeGeometry(0.34, 0.8, 4),
      0xe9b843,
      [-5.6, 2.6 - long, 0],
      [0, 0, 0.5],
      [1, 1, 0.3],
    );
    this.swing.add(ship.mesh());
    const row = new Bulbs();
    for (const s of [-1, 1]) {
      for (let n = 1; n < steps; n++) {
        const [x, y, z] = spot(n, rows - 1, s);
        row.one([x, y, z * 1.06], n % 2 ? 0xffe2a0 : 0xff9a4a, 0.08);
      }
    }
    row.addTo(this.swing);
    this.swing.add(this.perch);
    // In the last row but one, where it goes the highest.
    this.perch.position.set(3.18, 0.06 - long, 0.45);
    this.perch.rotation.y = Math.PI / 2;
    this.move(null, 0);
  }

  protected move(push: Push | null, dt: number): void {
    const {pull, drag, push: hard, idle, most} = F;
    const way = Math.sign(this.going) || 1;
    /** As far as it will go if it is left alone. */
    const reach = Math.acos(
      THREE.MathUtils.clamp(
        Math.cos(this.angle) - (this.going * this.going) / (2 * pull),
        -1,
        1,
      ),
    );
    const asked = push && Math.abs(push.along) > 0.15 ? push.along : 0;
    const wants = asked > 0 ? most : asked < 0 ? 0 : push ? reach : idle;
    const force =
      reach < wants - 0.01 || (!asked && reach < idle)
        ? hard * (asked || 0.6)
        : reach > wants + 0.03
          ? -hard * 0.9
          : 0;
    this.going +=
      (way * force -
        pull * Math.sin(this.angle) -
        (push ? drag * 0.4 : drag) * this.going) *
      dt;
    this.angle += this.going * dt;
    this.swing.rotation.z = this.angle;
    this.seat.hung.angle = this.going * 0.35;
    // Hands in the air at the top of a big one.
    this.seat.cheer = THREE.MathUtils.smoothstep(reach, 0.75, 1.1);
  }
}
