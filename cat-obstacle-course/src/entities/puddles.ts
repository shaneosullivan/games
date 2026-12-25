import * as THREE from "three";
import {SWEAT} from "../config";
import {LOFT, type Patch} from "../world/house";

/** Something wet on the floor of the top storey, and paws that go from under a
 *  cat that runs over it. */
export class Puddles {
  readonly group = new THREE.Group();
  /** Seconds until the floor can have it again. */
  private spared = 0;

  constructor(
    private readonly patches: ReadonlyArray<Patch>,
    wet: THREE.Material,
  ) {
    const flat = new THREE.CircleGeometry(1, 40);
    flat.rotateX(-Math.PI / 2);
    // A bit wavy round the edge, as anything spilt is.
    const at = flat.attributes.position;
    for (let i = 1; i < at.count; i++) {
      const a = Math.atan2(at.getZ(i), at.getX(i));
      const out = 1 + 0.05 * Math.sin(a * 3) + 0.04 * Math.sin(a * 5 + 1);
      at.setX(i, at.getX(i) * out);
      at.setZ(i, at.getZ(i) * out);
    }
    patches.forEach(({x, d, w: across, long}, i) => {
      const pool = new THREE.Mesh(flat, wet);
      pool.scale.set(across / 2, 1, long / 2);
      // Each a hair higher than the last: some of them overlap.
      pool.position.set(x, LOFT + 0.03 + i * 0.003, -d);
      pool.receiveShadow = true;
      pool.renderOrder = 2;
      this.group.add(pool);
    });
    const drops = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 8, 5),
      wet,
      patches.length * 3,
    );
    const grid = new THREE.Matrix4();
    for (let i = 0; i < patches.length * 3; i++) {
      const {x, d, w: across, long} = patches[Math.floor(i / 3)];
      const a = i * 2.4;
      grid.makeScale(1, 0.4, 1);
      grid.setPosition(
        Math.max(-6.7, Math.min(6.7, x + Math.cos(a) * (across / 2 + 0.2))),
        LOFT + 0.03,
        -d + Math.sin(a) * (long / 2 + 0.15),
      );
      drops.setMatrixAt(i, grid);
    }
    this.group.add(drops);
  }

  reset(): void {
    this.spared = 0;
  }

  update(dt: number): void {
    this.spared = Math.max(0, this.spared - dt);
  }

  /** Standing in one. */
  under(at: THREE.Vector3): boolean {
    return (
      Math.abs(at.y - LOFT) <= 0.1 &&
      this.patches.some(
        ({x, d, w, long}) =>
          Math.hypot((at.x - x) / (w / 2), (at.z + d) / (long / 2)) <
          SWEAT.edge,
      )
    );
  }

  /** Paws gone from under it: running, and on a wet bit. */
  slips(at: THREE.Vector3, speed: number, grounded: boolean): boolean {
    if (
      !grounded ||
      this.spared > 0 ||
      speed < SWEAT.careful ||
      !this.under(at)
    ) {
      return false;
    }
    this.spared = SWEAT.down + SWEAT.spared;
    return true;
  }
}
