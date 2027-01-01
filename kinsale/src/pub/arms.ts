import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import armsUrl from "../assets/barman.glb";
import {PUB} from "../config";
import type {Wear} from "../person/gloves";

// The arms of whoever it is, as they see them, from the shoulder down: the ones
// that pull a pint, and that eat what has been cooked. The model is in
// models/barman.py.

const PINK = new THREE.Color(0xffe4dc);
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);

const wrist = new THREE.Vector3();
const shoulder = new THREE.Vector3();
const elbow = new THREE.Vector3();
const way = new THREE.Vector3();
const out = new THREE.Vector3();

/** The joint of the wrist in each of the hands. */
export const WRIST = {
  tap: [0.0235, 0.003, 0.1165],
  glass: [0.048, -0.0326, 0.0983],
  eat: [-0.013, 0.0275, 0.106],
} as const;

export interface Arm {
  hand: THREE.Object3D;
  upper: THREE.Object3D;
  fore: THREE.Object3D;
}

export class Arms {
  readonly arms = new THREE.Group();
  protected left: Arm | null = null;
  protected right: Arm | null = null;
  /** What bends, of the hand that is on a tap. */
  protected readonly knuckles: Array<THREE.Mesh> = [];
  protected readonly paints = new Map<string, THREE.MeshStandardMaterial>();

  /** The left one is as if it had a glass, and the right has hold of a tap,
   *  or is as the left. */
  constructor(private readonly rightHand: "tap_hand" | "glass_hand") {}

  async load(): Promise<void> {
    const {scene} = await new GLTFLoader().loadAsync(armsUrl);
    scene.traverse(o => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.MeshStandardMaterial;
        this.paints.set(m.name, m);
        o.receiveShadow = o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    const part = (name: string, turned: boolean): THREE.Object3D => {
      const made = scene.getObjectByName(name)?.clone(true);
      if (!made) {
        throw new Error(`barman.glb has no ${name}`);
      }
      const one = new THREE.Group();
      made.scale.x = turned ? -1 : 1;
      if (name === "upperarm") {
        made.scale.x *= 0.86;
        made.scale.z = 0.86;
        made.scale.y = PUB.pour.upper / 0.225;
      }
      one.add(made);
      this.arms.add(one);
      return one;
    };
    this.left = {
      hand: part("glass_hand", true),
      upper: part("upperarm", true),
      fore: part("forearm", true),
    };
    this.right = {
      hand: part(this.rightHand, false),
      upper: part("upperarm", false),
      fore: part("forearm", false),
    };
    this.right.hand.traverse(o => {
      if (o instanceof THREE.Mesh) {
        this.knuckles.push(o);
      }
    });
  }

  /** In the colours of whoever they are. */
  show({skin, cloth}: Wear): void {
    // The lights over the bar are bright, and wash out how a hand is shaped.
    this.paints.get("hand")?.color.copy(skin).multiplyScalar(0.8);
    this.paints
      .get("nail")
      ?.color.copy(skin)
      .lerp(PINK, 0.35)
      .multiplyScalar(0.84);
    this.paints.get("shirt")?.color.copy(cloth).multiplyScalar(0.7);
  }

  protected reach(
    {hand, upper, fore}: Arm,
    side: number,
    at: readonly [number, number, number],
    from: readonly [number, number, number],
    /** Which way the elbow goes: out to the side, and up. */
    bends: readonly [number, number],
    /** ...for somebody who is turned round by so much. */
    faces = 0,
  ): void {
    wrist
      .set(at[0] * side, at[1], at[2])
      .applyQuaternion(hand.quaternion)
      .add(hand.position);
    shoulder.set(from[0] * side, from[1], from[2]);
    const [a, b] = [PUB.pour.upper, PUB.pour.fore];
    way.copy(wrist).sub(shoulder);
    let far = way.length();
    way.divideScalar(far);
    const most = (a + b) * PUB.pour.straight;
    if (far > most) {
      // They lean in with that shoulder, and never have the arm out straight.
      shoulder.addScaledVector(way, far - most);
      far = most;
    }
    const along = (a * a - b * b + far * far) / (2 * far);
    const off = Math.sqrt(Math.max(0, a * a - along * along));
    out.set(side * bends[0], bends[1], 0.1).applyAxisAngle(UP, faces);
    out.addScaledVector(way, -out.dot(way)).normalize();
    elbow.copy(shoulder).addScaledVector(way, along).addScaledVector(out, off);
    upper.position.copy(shoulder);
    upper.quaternion.setFromUnitVectors(
      DOWN,
      out.copy(elbow).sub(shoulder).normalize(),
    );
    fore.position.copy(elbow);
    fore.quaternion.setFromUnitVectors(
      DOWN,
      out.copy(wrist).sub(elbow).normalize(),
    );
  }
}
