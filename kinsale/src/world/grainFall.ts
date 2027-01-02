import * as THREE from "three";
import {Bits} from "../bakery/bits";
import {GRAIN} from "../config";

// The grain that comes out of the bottom of the hopper along with somebody who
// has sunk right through it. It lies there for a while, and is gone.

const from = new THREE.Vector3();
const going = new THREE.Vector3();
const colour = new THREE.Color();

export class GrainFall {
  readonly group = new THREE.Group();
  private bits: Bits | null = null;
  private readonly out = new THREE.Vector3();
  private ground = 0;
  private since = Infinity;
  private let = 0;

  pour(out: THREE.Vector3, ground: number): void {
    if (!this.bits) {
      // Most who play never see it.
      this.bits = new Bits(
        {
          shape: new THREE.IcosahedronGeometry(0.02, 0),
          r: 0.018,
          bounce: 0.18,
          rough: 0.9,
          most: GRAIN.falls.many,
        },
        () => ({y: this.ground}),
      );
      this.group.add(this.bits.mesh);
    }
    this.out.copy(out);
    this.ground = ground;
    this.since = this.let = 0;
    this.bits.shrink(1);
  }

  step(dt: number): void {
    const {bits, out} = this;
    const {many, takes, wide, stays} = GRAIN.falls;
    if (!bits || this.since === Infinity) {
      return;
    }
    this.since += dt;
    const by = Math.min(many, Math.round((this.since / takes) * many));
    for (; this.let < by; this.let++) {
      const a = Math.random() * Math.PI * 2;
      const r = wide * Math.sqrt(Math.random());
      from.set(Math.cos(a) * r, Math.random() * -0.2, Math.sin(a) * r);
      // A bit outwards, or it would all be in one place.
      going.set(from.x, -1 - Math.random() * 2, from.z);
      colour.set(GRAIN.falls.colour).multiplyScalar(0.8 + Math.random() * 0.4);
      bits.drop(from.add(out), going, colour, 0.7 + Math.random() * 0.7);
    }
    bits.step(dt);
    const left = THREE.MathUtils.clamp(stays - this.since, 0, 1);
    bits.shrink(left);
    if (!left) {
      bits.clear();
      this.since = Infinity;
    }
  }
}
