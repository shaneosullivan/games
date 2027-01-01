import * as THREE from "three";
import {BAKERY} from "../config";
import {Spring} from "./food";

// The frying pan. It is held at the far end of its handle, which is towards
// whoever is cooking, so lifting it swings the far side up: that is what throws a
// pancake, and what turns it over.

const P = BAKERY.pan;
const ACROSS = new THREE.Vector3(1, 0, 0);

const lathe = (rows: ReadonlyArray<readonly [number, number]>, sides = 48) =>
  new THREE.LatheGeometry(
    rows.map(([r, y]) => new THREE.Vector2(r, y)),
    sides,
  );

export class Pan {
  readonly group = new THREE.Group();
  /** Where it is to be, off the ring, and how far up it is to be swung. */
  readonly to = {x: 0, z: 0, up: 0};
  /** How fast the middle of it is going, metres a second, and how fast it is
   *  coming up, radians a second. */
  readonly v = new THREE.Vector3();
  readonly pull = new THREE.Vector3();
  turning = 0;
  up = 0;
  /** It is being swung by itself, as somebody has just tossed it. */
  private toss: {fast: number; t: number} | null = null;
  private readonly x = new Spring(0, P.arm, P.held);
  private readonly z = new Spring(0, P.arm, P.held);
  private readonly angle = new Spring(0, P.arm, P.held);
  private readonly was = new THREE.Vector3();
  private readonly went = new THREE.Vector3();

  constructor() {
    const black = new THREE.MeshStandardMaterial({
      color: 0x1d1e21,
      roughness: 0.42,
      metalness: 0.25,
    });
    const steel = new THREE.MeshStandardMaterial({
      color: 0xb9bdc2,
      roughness: 0.25,
      metalness: 1,
      side: THREE.DoubleSide,
    });
    const wood = new THREE.MeshStandardMaterial({
      color: 0x6e3c22,
      roughness: 0.5,
    });
    const {r, rim, lean} = P;
    const inside = new THREE.Mesh(
      lathe([
        [0.0001, 0],
        [r - 0.006, 0],
        [r, 0.003],
        [r + lean, rim],
        [r + lean + 0.003, rim + 0.001],
      ]),
      black,
    );
    const outside = new THREE.Mesh(
      lathe([
        [0.0001, -0.005],
        [r, -0.005],
        [r + 0.004, -0.001],
        [r + lean + 0.005, rim - 0.001],
        [r + lean + 0.003, rim + 0.001],
      ]),
      steel,
    );
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.011, 0.1, 10),
      steel,
    );
    arm.rotation.x = Math.PI / 2 - 0.16;
    arm.position.set(0, rim - 0.001, r + lean + 0.042);
    const grip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0145, 0.16, 6, 14),
      wood,
    );
    grip.rotation.x = Math.PI / 2 - 0.16;
    grip.position.set(0, rim + 0.022, r + lean + 0.17);
    for (const one of [inside, outside, arm, grip]) {
      one.castShadow = one.receiveShadow = true;
      this.group.add(one);
    }
    inside.material.side = THREE.DoubleSide;
  }

  /** Up with it, so fast. */
  flip(fast: number): void {
    this.toss = {fast, t: 0};
  }

  get tossing(): boolean {
    return this.toss !== null;
  }

  still(): void {
    Object.assign(this.to, {x: 0, z: 0, up: 0});
    this.toss = null;
  }

  step(dt: number): void {
    const {to, toss, group} = this;
    const before = this.up;
    if (toss) {
      // It gets up to speed on the way, and then it is stopped dead: whatever is
      // in it is not. The hand goes forward with it, or a pancake would come
      // back over their shoulder.
      toss.t += dt;
      const rise = 0.06;
      const on = Math.min(toss.fast, (toss.fast * toss.t) / rise);
      const more = this.up + on * dt;
      if (more < 0.42) {
        this.angle.x = more;
        this.angle.v = on;
        this.z.v = -on * P.hand * Math.sin(more) * 1.1;
        this.z.x += this.z.v * dt;
      } else {
        this.angle.v = -2.5;
        this.toss = null;
      }
    } else {
      this.angle.step(to.up, dt);
      this.z.step(to.z, dt);
    }
    this.x.step(to.x, dt);
    this.up = this.angle.x;
    this.turning = (this.up - before) / dt;
    // About the hand.
    const {hand} = P;
    group.quaternion.setFromAxisAngle(ACROSS, this.up);
    group.position.set(
      this.x.x,
      hand * Math.sin(this.up),
      this.z.x + hand * (1 - Math.cos(this.up)),
    );
    group.updateMatrixWorld();
    this.went.copy(this.v);
    this.v.copy(group.position).sub(this.was).divideScalar(dt);
    this.was.copy(group.position);
    this.pull.copy(this.v).sub(this.went).divideScalar(dt);
  }
}
