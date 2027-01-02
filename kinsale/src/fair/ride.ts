import * as THREE from "three";
import type {Mount} from "../horses/herd";
import type {Seat} from "../world/seats";

// What everything at the fair that can be ridden has: a seat that goes wherever
// the ride takes it. Each ride moves `perch` about, which is where they sit and
// looks the way they do, and the rest is worked out from that.

/** The stick, each way from -1 to 1, with ▲ and ▼ counted in with forward and
 *  back; those two by themselves; and which way the camera looks. */
export interface Push {
  across: number;
  along: number;
  lift: number;
  yaw: number;
}

export interface Pace {
  least: number;
  starts: number;
  most: number;
  gains: number;
}

/** The button to get on, and what is said once they are. */
export interface Words {
  icon: string;
  name: string;
  hint: string;
}

const AHEAD = new THREE.Vector3();
const TURN = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export const angle = (a: number): number =>
  Math.atan2(Math.sin(a), Math.cos(a));

export abstract class Ride {
  readonly group = new THREE.Group();
  readonly perch = new THREE.Object3D();
  readonly seat: Seat & {hung: NonNullable<Seat["hung"]>} = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    long: 1,
    exact: true,
    hung: {from: new THREE.Vector3(), turned: new THREE.Quaternion(), angle: 0},
  };
  /** Set for one that is sat on and not in. */
  mount: Mount | null = null;
  /** They are on their feet on it. */
  readonly stands: boolean = false;
  /** The camera keeps behind them. */
  readonly follows: boolean = false;
  /** They have come to the end of it. */
  over = false;
  /** How far round the camera is to go with it this frame, and how far round
   *  they have gone themselves. */
  turned = 0;
  faced = 0;
  /** Told when it bumps into something, and how fast. */
  onBump: (hard: number) => void = () => {};
  /** Metres out from the middle of it to its edge: along, and across; the same
   *  for anything round. */
  abstract readonly edge: readonly [number, number];

  constructor(
    readonly words: Words,
    readonly camera: {
      readonly out: number;
      readonly up: number;
      readonly pitch: number;
      readonly round?: number;
    },
  ) {
    this.group.add(this.perch);
  }

  /** How far outside it a spot is, in its own space. */
  outside(x: number, z: number): number {
    const [a, b] = this.edge;
    if (a === b) {
      return Math.hypot(x, z) - a;
    }
    return Math.hypot(
      Math.max(0, Math.abs(x) - a),
      Math.max(0, Math.abs(z) - b),
    );
  }

  /** They get on. */
  board(): void {
    this.over = false;
    this.place();
    this.turned = this.faced = 0;
  }

  /** They get off. */
  leave(): void {}

  /** `push` is null with nobody on it, when it goes by itself. */
  step(push: Push | null, dt: number): void {
    this.move(push, dt);
    if (push) {
      const was = this.seat.yaw;
      this.place();
      this.faced = angle(this.seat.yaw - was);
    }
  }

  protected abstract move(push: Push | null, dt: number): void;

  /** Works the seat out from where the perch has got to. */
  protected place(): void {
    const {perch, seat} = this;
    perch.updateWorldMatrix(true, false);
    const {from, turned} = seat.hung;
    perch.matrixWorld.decompose(from, turned, AHEAD);
    AHEAD.set(0, 0, -1).applyQuaternion(turned);
    seat.yaw = Math.atan2(-AHEAD.x, -AHEAD.z);
    seat.x = from.x;
    seat.y = from.y;
    seat.z = from.z;
    turned.multiply(TURN.setFromAxisAngle(UP, -seat.yaw));
    if (this.mount) {
      this.mount.seat.copy(from);
      this.mount.yaw = seat.yaw;
    }
  }
}

/** Anything that goes round: ▲ makes it faster and ▼ slower. */
export class Turning {
  now: number;
  wanted: number;

  constructor(private readonly pace: Pace) {
    this.now = this.wanted = pace.starts;
  }

  step(push: Push | null, dt: number): number {
    const {least, starts, most, gains} = this.pace;
    if (push) {
      this.wanted = THREE.MathUtils.clamp(
        this.wanted + push.along * gains * dt,
        least,
        most,
      );
    } else {
      this.wanted = starts;
    }
    this.now += (this.wanted - this.now) * (1 - Math.exp(-1.3 * dt));
    return this.now * dt;
  }
}
