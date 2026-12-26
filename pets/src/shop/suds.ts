import * as THREE from "three";
import {SUDS} from "../config";
import {painted} from "../render/painted";

/** Foam on the bathwater. Every bubble has its own place and swells there as
 *  soap gets to it, so it comes up in islands that grow into one another. */
export class Suds {
  readonly mesh: THREE.InstancedMesh;
  private readonly at = new Float32Array(SUDS.bubbles * 3);
  private readonly size = new Float32Array(SUDS.bubbles);
  /** How swollen it ought to be, and how swollen it has got. */
  private readonly due = new Float32Array(SUDS.bubbles);
  private readonly now = new Float32Array(SUDS.bubbles);
  private time = 0;

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 7),
      painted(
        new THREE.MeshLambertMaterial({color: 0xf6fbff, emissive: 0x24364a}),
        1,
      ),
      SUDS.bubbles,
    );
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    const blue = new THREE.Color();
    for (let i = 0; i < SUDS.bubbles; i++) {
      // Evenly spread, as the seeds of a sunflower are.
      const out = Math.sqrt((i + 0.5) / SUDS.bubbles);
      const a = i * 2.39996;
      this.size[i] = SUDS.size * (0.55 + Math.random() * 0.9);
      this.at.set(
        [
          Math.cos(a) * out * SUDS.wide,
          // Heaped up a little against the sides.
          Math.random() * SUDS.heap * (0.35 + out * 0.65),
          Math.sin(a) * out * SUDS.deep,
        ],
        i * 3,
      );
      this.mesh.setColorAt(
        i,
        blue.setHSL(0.55, 0.7, 0.9 + Math.random() * 0.1),
      );
    }
  }

  /** From nought, plain water, to one, a tub full of it. */
  get level(): number {
    return this.due.reduce((a, b) => a + b, 0) / SUDS.bubbles;
  }

  /** Soap has got in. `x` and `z` are from the middle of the tub. */
  add(much: number, x: number, z: number): void {
    for (let i = 0; i < SUDS.bubbles; i++) {
      const away = (this.at[i * 3] - x) ** 2 + (this.at[i * 3 + 2] - z) ** 2;
      const share = 0.35 + 3 * Math.exp(-away * 9);
      this.due[i] = Math.min(1, this.due[i] + much * share);
    }
  }

  /** Clean water, for the next dog. */
  clear(): void {
    this.due.fill(0);
    this.now.fill(0);
  }

  update(dt: number): void {
    const {at, size, due, now, mesh} = this;
    this.time += dt;
    const swell = 1 - Math.exp(-dt * 5);
    let any = 0;
    const m = new THREE.Matrix4();
    for (let i = 0; i < SUDS.bubbles; i++) {
      // They pop in the end, one by one.
      due[i] = Math.max(0, due[i] - dt * SUDS.pop * (0.4 + (i % 7) * 0.2));
      now[i] += (due[i] - now[i]) * swell;
      any = Math.max(any, now[i]);
      const r = size[i] * now[i];
      const bob = Math.sin(this.time * 1.4 + i * 1.7) * 0.004;
      m.makeScale(r, r * 0.85, r);
      m.setPosition(
        at[i * 3] + bob,
        at[i * 3 + 1] * now[i] + bob,
        at[i * 3 + 2],
      );
      mesh.setMatrixAt(i, m);
    }
    mesh.visible = any > 0.01;
    mesh.instanceMatrix.needsUpdate = true;
  }
}
