import * as THREE from "three";
import {TREAT} from "../config";
import {type House, TREATS} from "../world/house";
import {Kit} from "../world/kit";
import {PALETTE as C, surface} from "../render/materials";

/** The little fish biscuits. Never needed, always nice. */
export class Treats {
  readonly group = new THREE.Group();
  readonly total = TREATS.length;
  got = 0;

  private readonly fish: Array<{
    mesh: THREE.Object3D;
    y: number;
    /** Eaten. Only being out of sight is not the same thing. */
    taken: boolean;
  }> = [];

  constructor() {
    const k = new Kit();
    k.of("gloss").ball(0, 0, 0, 0.34, 0.2, 0.11, C.yellow);
    const tail = new THREE.ConeGeometry(0.2, 0.3, 4);
    tail.scale(1, 1, 0.45);
    tail.rotateZ(-Math.PI / 2);
    tail.translate(-0.38, 0, 0);
    k.add(tail, C.orange);
    k.ball(0.18, 0.1, 0.05, 0.045, 0.045, 0.03, C.ink);
    k.ball(0.18, -0.1, 0.05, 0.045, 0.045, 0.03, C.ink);
    const first = k.mesh(surface());
    for (const [x, d, floor] of TREATS) {
      const mesh = first.clone();
      const y = floor + 0.55;
      mesh.position.set(x, y, -d);
      mesh.scale.setScalar(1.15);
      this.group.add(mesh);
      this.fish.push({mesh, y, taken: false});
    }
  }

  reset(): void {
    this.got = 0;
    for (const f of this.fish) {
      f.taken = false;
    }
  }

  /** Picks up at most one, and says where it was. */
  collect(cat: THREE.Vector3): THREE.Vector3 | null {
    for (const fish of this.fish) {
      const {mesh, taken} = fish;
      if (
        !taken &&
        Math.hypot(mesh.position.x - cat.x, mesh.position.z - cat.z) <
          TREAT.reach &&
        Math.abs(mesh.position.y - cat.y - 0.5) < TREAT.reach
      ) {
        fish.taken = true;
        this.got++;
        return mesh.position;
      }
    }
    return null;
  }

  nearest(cat: THREE.Vector3, within: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let near = within;
    for (const {mesh, taken} of this.fish) {
      const far = mesh.position.distanceTo(cat);
      if (!taken && far < near) {
        near = far;
        best = mesh.position;
      }
    }
    return best;
  }

  render(time: number, house: House): void {
    this.fish.forEach(({mesh, y, taken}, i) => {
      mesh.visible = !taken && house.sees(-mesh.position.z);
      mesh.rotation.y = time * TREAT.spin + i;
      mesh.position.y = y + Math.sin(time * 2.4 + i) * TREAT.bob;
    });
  }
}
