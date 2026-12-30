import * as THREE from "three";
import {GARDEN_SWING, ROBIN_RISE} from "../config";
import {MeshBuilder} from "../render/builder";
import {dress} from "../render/lit";
import {lowWalls} from "./lowWalls";
import {seats} from "./seats";
import type {Seat} from "./seats";
import {pipe} from "./steps";
import type {Streets} from "./streets";

// The seat that hangs from the pergola at Robin Rise, long enough for four. It
// is a bench like any other (world/seats.ts), but it hangs from its ropes: it
// goes to and fro as long as there is somebody on it, and takes them with it.

export class GardenSwing {
  readonly group = new THREE.Group();
  /** How far out it is, radians, forwards being more than 0; and how fast it
   *  is going. */
  private angle = 0;
  private going = 0;
  /** Along the seat, so that a turn about it is a turn forwards. */
  private readonly axis = new THREE.Vector3();
  private readonly seat: Seat;

  constructor(streets: Streets) {
    const G = GARDEN_SWING;
    const [x0, z0, x1, z1] = ROBIN_RISE.pergola.at;
    const z = (z0 + z1) / 2;
    const x = x1 - G.in;
    const floor = Math.max(
      ...[-1, 0, 1].map(k => streets.top(x, z + (k * G.long) / 2)),
    );
    const long = ROBIN_RISE.pergola.tall + G.over;
    this.group.position.set(x, floor + long, z);
    // It faces the table, which is to the west of it.
    this.axis.set(0, 0, Math.sign(x0 - x1));
    this.group.add(this.shape(long));
    this.seat = seats.add(
      {x: x + Math.sign(x0 - x1) * G.perch, y: floor + G.high, z},
      {x: x0 - x1, z: 0},
      G.long,
    );
    this.seat.hung = {
      from: this.group.position,
      turned: this.group.quaternion,
      angle: 0,
    };
    // Whoever runs at it goes over it, as with any bench.
    lowWalls.add(x, z - G.long / 2, x, z + G.long / 2, floor + G.high);
  }

  /** `on` is the seat somebody is sat on, whichever that is. */
  update(on: Seat | null, dt: number): void {
    const {sways, drag, push, start, pull} = GARDEN_SWING;
    const {hung} = this.seat;
    if (!hung) {
      return;
    }
    const sat = on?.hung === hung;
    if (sat) {
      if (this.angle === 0 && this.going === 0) {
        this.going = start;
      }
      // Pushed along until it goes as far as it should, and held to that.
      const far = this.angle ** 2 + this.going ** 2 / pull;
      this.going += this.going * push * (1 - far / sways ** 2) * dt;
    } else if (this.angle === 0 && this.going === 0) {
      return;
    } else {
      this.going -= this.going * drag * dt;
      if (Math.abs(this.angle) < 0.002 && Math.abs(this.going) < 0.004) {
        this.angle = this.going = 0;
      }
    }
    this.going -= pull * Math.sin(this.angle) * dt;
    this.angle += this.going * dt;
    hung.angle = this.angle;
    this.group.quaternion.setFromAxisAngle(this.axis, this.angle);
  }

  /** All of it, hanging down from where it is tied. */
  private shape(long: number): THREE.Mesh {
    const G = GARDEN_SWING;
    const b = new MeshBuilder({cell: Infinity});
    const wood = new THREE.Color(G.wood);
    const dark = wood.clone().multiplyScalar(0.72);
    const rope = new THREE.Color(G.rope);
    const y = G.high - long;
    const half = G.long / 2;
    const plank = (x: number, up: number, wide: number, tall: number): void =>
      b.box(x, y + up, 0, 0, 1, G.long, wide, tall, wood);
    for (let k = 0; k < 5; k++) {
      plank(-0.24 + k * 0.105, -0.035, 0.09, 0.035);
    }
    // The back leans, each board a little further out than the one below it.
    for (let k = 0; k < 4; k++) {
      plank(0.25 + k * 0.025, 0.1 + k * 0.12, 0.03, 0.095);
    }
    const at = (x: number, up: number, z: number): THREE.Vector3 =>
      new THREE.Vector3(x, y + up, z);
    for (const s of [-1, 1]) {
      const z = s * (half - 0.05);
      b.box(0, y - 0.1, z, 1, 0, 0.6, 0.06, 0.064, dark);
      pipe(b, at(0.26, -0.08, z), at(0.36, 0.58, z), 0.03, dark);
      pipe(b, at(-0.24, 0, z), at(-0.24, 0.24, z), 0.025, dark);
      b.box(0.02, y + 0.24, z, 1, 0, 0.6, 0.075, 0.03, wood);
      // Two ropes to each end, that come together up at the beam.
      const top = new THREE.Vector3(0, 0, z);
      pipe(b, at(-0.27, -0.06, z), top, 0.014, rope);
      pipe(b, at(0.29, -0.06, z), top, 0.014, rope);
      b.box(0, -0.07, z, 1, 0, 0.05, 0.05, 0.09, dark);
    }
    b.box(0, y - 0.1, 0, 1, 0, 0.56, 0.06, 0.064, dark);
    const mesh = new THREE.Mesh(
      b.geometry(),
      dress(
        new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.8}),
      ),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
