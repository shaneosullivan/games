import * as THREE from "three";
import {CAKE} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {CAKE_AT} from "../world/house";
import {Kit, solid, type Solid} from "../world/kit";

/** Something in the house to stop and eat, a mouthful at a time. */
export interface Snack {
  readonly group: THREE.Group;
  /** Mouthfuls. */
  left: number;
  /** Seconds each. */
  readonly bite: number;
  /** What flies up, and from how high. */
  readonly crumbs: Array<number>;
  readonly top: number;
  within: (cat: THREE.Vector3) => boolean;
  eat: () => void;
  reset: () => void;
}

/** The cake on the worktop. It comes apart a slice at a time, because it is
 *  there to be eaten. */
export class Cake implements Snack {
  readonly group = new THREE.Group();
  readonly bite = CAKE.bite;
  readonly crumbs = [0xf7b2cb, 0xe9b866, 0xffffff];
  readonly top = 0.5;
  /** In the way for as long as there is any of it left. */
  readonly solid: Solid = solid(
    CAKE_AT.x,
    CAKE_AT.d,
    1.1,
    1.1,
    CAKE_AT.y,
    CAKE_AT.y + CAKE.tall,
  );
  left: number = CAKE.slices;

  private readonly slices: Array<THREE.Object3D> = [];

  constructor() {
    const plate = new Kit();
    plate.of("gloss").cylinder(0, 0, 0, 0.72, 0.05, C.white, 0.78);
    this.group.add(plate.mesh(surface()));
    const wide = (Math.PI * 2) / CAKE.slices;
    for (let i = 0; i < CAKE.slices; i++) {
      const k = new Kit();
      const wedge = (r: number, y: number, h: number, colour: number): void => {
        const g = new THREE.CylinderGeometry(
          r,
          r,
          h,
          14,
          1,
          false,
          i * wide,
          wide,
        );
        g.translate(0, y + h / 2, 0);
        k.add(g, colour);
        // The cut sides, which a cylinder leaves open.
        for (const a of [i * wide, (i + 1) * wide]) {
          const face = new THREE.BoxGeometry(0.012, h, r - 0.01);
          face.translate(0, y + h / 2, r / 2);
          face.rotateY(a);
          k.add(face, colour);
        }
      };
      k.of("plaster");
      wedge(0.55, 0.05, 0.17, 0xe9b866);
      wedge(0.55, 0.27, 0.17, 0xe9b866);
      k.of("gloss");
      wedge(0.56, 0.22, 0.05, C.red);
      wedge(0.585, 0.44, 0.09, 0xf7b2cb);
      const a = (i + 0.5) * wide;
      // Icing run down the side, a blob of cream, and a strawberry on it.
      for (const [off, drop] of [
        [-0.32, 0.2],
        [0, 0.12],
        [0.32, 0.25],
      ]) {
        const x = Math.sin(a + off) * 0.55;
        const z = Math.cos(a + off) * 0.55;
        k.ball(x, -z, 0.48 - drop / 2, 0.075, drop, 0.06, 0xf7b2cb);
      }
      const x = Math.sin(a) * 0.38;
      const d = -Math.cos(a) * 0.38;
      k.of("plaster").ball(x, d, 0.56, 0.115, 0.07, 0.115, C.white);
      k.of("gloss").ball(x, d, 0.66, 0.075, 0.095, 0.075, C.red);
      k.ball(x, d, 0.75, 0.05, 0.018, 0.05, C.green);
      const slice = k.mesh(surface());
      this.slices.push(slice);
      this.group.add(slice);
    }
    this.group.position.set(CAKE_AT.x, CAKE_AT.y, -CAKE_AT.d);
    this.reset();
  }

  reset(): void {
    this.left = CAKE.slices;
    this.solid.y1 = CAKE_AT.y + CAKE.tall;
    this.slices.forEach(s => (s.visible = true));
  }

  within(cat: THREE.Vector3): boolean {
    return (
      this.left > 0 &&
      Math.abs(cat.y - CAKE_AT.y) < 1 &&
      Math.hypot(cat.x - CAKE_AT.x, cat.z + CAKE_AT.d) < CAKE.reach
    );
  }

  eat(): void {
    this.left--;
    this.slices[this.left].visible = false;
    if (this.left === 0) {
      // The plate is thin enough to walk on.
      this.solid.y1 = CAKE_AT.y + 0.05;
    }
  }
}
