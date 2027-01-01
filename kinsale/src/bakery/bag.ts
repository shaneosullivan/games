import * as THREE from "three";
import {Spring} from "./food";

// The piping bag: pink cloth, gathered and tied at the top, and a steel nozzle
// with teeth. The tip of the nozzle is where it is, and the rest of it hangs about
// over that, a little behind wherever the hand goes.

const PINK = 0xf58fae;

/** Turned round the middle, with `folds` in it: how many, and how deep they are
 *  at each height. */
function cloth(
  rows: ReadonlyArray<readonly [r: number, y: number, deep: number]>,
  folds: number,
  material: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.LatheGeometry(
    rows.map(([r, y]) => new THREE.Vector2(r, y)),
    84,
  );
  const at = shape.getAttribute("position");
  for (let k = 0; k < at.count; k++) {
    const [x, z] = [at.getX(k), at.getZ(k)];
    const deep = rows[k % rows.length][2];
    const t = Math.atan2(z, x);
    const by =
      1 + deep * (Math.cos(t * folds) + 0.5 * Math.cos(t * (folds - 4) + 1));
    at.setX(k, x * by);
    at.setZ(k, z * by);
  }
  shape.computeVertexNormals();
  const mesh = new THREE.Mesh(shape, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export class Bag {
  readonly group = new THREE.Group();
  /** Where the tip of it is. */
  readonly tip = this.group.position;
  private readonly body = new THREE.Group();
  private readonly dab: THREE.Mesh<
    THREE.SphereGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly x = new Spring(0, 260, 26);
  private readonly y = new Spring(0, 200, 24);
  private readonly z = new Spring(0, 260, 26);
  private readonly sways = [new Spring(0, 90, 9), new Spring(0, 90, 9)];
  private readonly plump = new Spring(1, 240, 14);

  constructor() {
    const {group, body} = this;
    const pink = new THREE.MeshPhysicalMaterial({
      color: PINK,
      roughness: 0.55,
      sheen: 0.6,
      sheenRoughness: 0.5,
      side: THREE.DoubleSide,
    });
    body.add(
      cloth(
        [
          [0.0095, 0.036, 0],
          [0.0125, 0.05, 0],
          [0.021, 0.085, 0],
          [0.031, 0.125, 0.004],
          [0.037, 0.155, 0.008],
          [0.036, 0.172, 0.02],
          [0.026, 0.187, 0.05],
          [0.0125, 0.197, 0.08],
        ],
        11,
        pink,
      ),
      // What is left over above where it is tied.
      cloth(
        [
          [0.0115, 0.199, 0.08],
          [0.017, 0.209, 0.11],
          [0.03, 0.226, 0.13],
          [0.047, 0.246, 0.14],
        ],
        9,
        pink,
      ),
    );
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.0125, 0.003, 10, 30).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({color: 0xe86f95, roughness: 0.4}),
    );
    tie.position.y = 0.198;
    body.add(tie);
    const ring = cloth(
      [
        [0.0085, 0.028, 0],
        [0.0118, 0.0285, 0.03],
        [0.0118, 0.038, 0.03],
        [0.0098, 0.039, 0],
      ],
      26,
      new THREE.MeshStandardMaterial({color: 0xf27fa2, roughness: 0.35}),
    );
    const nozzle = cloth(
      [
        [0.0036, 0, 0.2],
        [0.0042, 0.004, 0.14],
        [0.0052, 0.01, 0],
        [0.0088, 0.029, 0],
      ],
      7,
      new THREE.MeshStandardMaterial({
        color: 0xd3d7da,
        roughness: 0.22,
        metalness: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    this.dab = new THREE.Mesh(
      new THREE.SphereGeometry(0.0034, 14, 10),
      new THREE.MeshStandardMaterial({roughness: 0.4}),
    );
    group.add(body, ring, nozzle, this.dab);
    group.visible = false;
  }

  /** There at once, and still. */
  put(at: THREE.Vector3): void {
    for (const k of ["x", "y", "z"] as const) {
      this[k].x = at[k];
      this[k].v = 0;
    }
    this.tip.copy(at);
  }

  colour(of: number): void {
    this.dab.material.color.set(of);
  }

  /** Towards `to`, or away if there is none. `left` is how much is still in it,
   *  from 0 to 1. */
  step(
    dt: number,
    to: THREE.Vector3 | null,
    squeezed: boolean,
    left: number,
  ): void {
    const {group, sways, x, y, z} = this;
    group.visible = to !== null;
    if (!to) {
      return;
    }
    group.position.set(x.step(to.x, dt), y.step(to.y, dt), z.step(to.z, dt));
    // It leans away up to the right, or they could not see what they do; and the
    // heavy end of it is late.
    const side = sways[0].step(-0.42 + x.v * 0.55, dt);
    const back = sways[1].step(-0.52 - z.v * 0.55, dt);
    group.rotation.set(back, 0, side);
    const wide = this.plump.step(
      (0.66 + 0.34 * Math.sqrt(Math.max(0, left))) * (squeezed ? 0.88 : 1),
      dt,
    );
    this.body.scale.set(wide, 1, wide);
    this.dab.visible = squeezed;
  }
}
