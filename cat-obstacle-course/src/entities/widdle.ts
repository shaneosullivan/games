import * as THREE from "three";
import {WIDDLE} from "../config";

/**
 * What an overexcited puppy does next.
 *
 * A row of drops on a curve from the dog to the cat's back, each of them set
 * off a moment after the last, so that the stream has a front end when it
 * starts and a tail end when it stops; and the puddle it makes.
 */
export class Widdle {
  readonly group = new THREE.Group();
  private readonly drops: THREE.InstancedMesh;
  private readonly puddle: THREE.Mesh;
  private readonly grid = new THREE.Matrix4();

  constructor() {
    this.drops = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.055, 1),
      new THREE.MeshBasicMaterial({color: 0xffd93b}),
      WIDDLE.drops,
    );
    this.drops.frustumCulled = false;
    const round = new THREE.CircleGeometry(1, 28);
    round.rotateX(-Math.PI / 2);
    this.puddle = new THREE.Mesh(
      round,
      new THREE.MeshBasicMaterial({
        color: 0xffdc4a,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    // Over the floor and under the shadows, which are at 2.
    this.puddle.renderOrder = 1;
    this.group.add(this.drops, this.puddle);
    this.group.visible = false;
  }

  /** `t` is seconds since it started, or less than nothing if it has not. */
  render(t: number, dog: THREE.Vector3, cat: THREE.Vector3): void {
    this.group.visible = t > 0;
    if (t <= 0) {
      return;
    }
    const side = Math.sign(cat.x - dog.x) || 1;
    // From under its tummy, at the back. It is facing out of the room.
    const [x0, y0, z0] = [dog.x + side * 0.2, dog.y + 0.82, dog.z - 0.42];
    const {drops} = WIDDLE;
    for (let i = 0; i < drops; i++) {
      const u = (t / WIDDLE.flight + i / drops) % 1;
      const left = t - u * WIDDLE.flight;
      const size =
        left > 0 && left < WIDDLE.lasts ? 0.8 + 0.4 * Math.sin(i * 2.7) : 0;
      const loose = 0.09 * u;
      this.grid.makeScale(size, size, size);
      this.grid.setPosition(
        x0 + (cat.x - x0) * u + Math.sin(i * 7.3) * loose,
        y0 +
          (cat.y + WIDDLE.back - y0) * u +
          4 * WIDDLE.arc * u * (1 - u) +
          Math.sin(i * 3.1) * loose,
        z0 + (cat.z - z0) * u + Math.sin(i * 5.9) * loose,
      );
      this.drops.setMatrixAt(i, this.grid);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    const full = Math.min(1, Math.max(0, t - WIDDLE.flight) / WIDDLE.lasts);
    const wide = WIDDLE.puddle * Math.sqrt(full);
    this.puddle.visible = wide > 0.01;
    this.puddle.scale.set(wide * 1.25, 1, wide);
    this.puddle.position.set(cat.x, cat.y + 0.05, cat.z);
  }
}
