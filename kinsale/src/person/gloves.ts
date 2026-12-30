import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import driverUrl from "../assets/driver.glb";
import {RALLY} from "../config";
import type {Mount} from "../horses/herd";
import {dress} from "../render/lit";

// The driver's arms as the driver sees them: in leather gloves, holding the
// steering wheel. The person's own are only made to be seen from behind, and
// their hands are flat. The model is of the right one, with the glove about the
// middle of the rim: x out from the middle of the wheel, y up round it and z
// towards whoever has hold of it. The two halves of the arm hang from their
// joints. See models/driver.py. The left is that turned over.

type Seat = NonNullable<Mount["kart"]>;

export interface Wear {
  skin: THREE.Color;
  /** The sleeves, and the ends of them. */
  cloth: THREE.Color;
  cuff: THREE.Color;
}

const PINK = new THREE.Color(0xffe4dc);

const out = new THREE.Vector3();
const up = new THREE.Vector3();
const near = new THREE.Vector3();
const spot = new THREE.Vector3();
const held = new THREE.Quaternion();
const basis = new THREE.Matrix4();
const twist = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);

export class Gloves {
  readonly group = new THREE.Group();
  private readonly sleeves: Array<THREE.Object3D> = [];
  /** The left one and the right. */
  private readonly pair: Array<THREE.Object3D> = [];
  /** What of each can be let go of the rim. */
  private readonly fingers: Array<Array<THREE.Mesh>> = [];
  private readonly paints = new Map<string, THREE.MeshStandardMaterial>();
  private colours: Wear = {
    skin: new THREE.Color(0xffffff),
    cloth: new THREE.Color(0xffffff),
    cuff: new THREE.Color(0xffffff),
  };

  constructor() {
    this.group.visible = false;
  }

  /** `arms` and `elbows` are the person's own, left and then right: the
   *  sleeves are hung from them. */
  async load(
    arms: ReadonlyArray<THREE.Object3D>,
    elbows: ReadonlyArray<THREE.Object3D>,
  ): Promise<void> {
    const {scene} = await new GLTFLoader().loadAsync(driverUrl);
    scene.traverse(o => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.MeshStandardMaterial;
        o.receiveShadow = true;
        if (!this.paints.has(m.name)) {
          this.paints.set(m.name, m);
          m.defines = {...m.defines, NO_FIGURE: ""};
          dress(m);
        }
      }
    });
    this.show(this.colours);
    const part = (name: string, n: number, to: THREE.Object3D): void => {
      const one = new THREE.Group();
      const made = scene.getObjectByName(name)?.clone(true);
      if (!made) {
        throw new Error(`driver.glb has no ${name}`);
      }
      made.scale.x = n ? 1 : -1;
      if (name === "glove") {
        const own: Array<THREE.Mesh> = [];
        made.traverse(o => {
          if (o instanceof THREE.Mesh && o.morphTargetInfluences) {
            own.push(o);
          }
        });
        this.fingers.push(own);
      }
      one.add(made);
      to.add(one);
      (name === "glove" ? this.pair : this.sleeves).push(one);
    };
    for (const n of [0, 1]) {
      part("upperarm", n, arms[n]);
      part("forearm", n, elbows[n]);
      part("glove", n, this.group);
    }
    this.wear(false);
  }

  get ready(): boolean {
    return this.pair.length > 0;
  }

  /** Whether they are on. */
  wear(on: boolean): void {
    this.group.visible = on;
    this.sleeves.forEach(one => (one.visible = on));
  }

  /** In the colours of whoever has them on. */
  show(wear: Wear): void {
    this.colours = wear;
    const {skin, cloth, cuff} = wear;
    this.paints.get("hand")?.color.copy(skin);
    this.paints.get("nail")?.color.copy(skin).lerp(PINK, 0.35);
    this.paints.get("suit")?.color.copy(cloth);
    this.paints.get("piping")?.color.copy(cuff);
    this.paints.get("knit")?.color.copy(cuff);
  }

  /** Puts the left one (0) or the right (1) where it is to be, and says in
   *  `wrist` where the arm that it is on has to come to. */
  hold(n: number, kart: Seat, wrist: THREE.Vector3): void {
    const one = this.pair[n];
    const side = n ? 1 : -1;
    const {hands, knob} = kart.fit;
    const {round, slides, turned, tipped, wrist: at} = RALLY.gloves;
    const sin = Math.sin(hands.leans);
    const cos = Math.cos(hands.leans);
    // They let the rim slip through them a little as it goes round.
    const a = kart.steer * slides + (n ? round : Math.PI - round);
    // The wheel leans back: this is up it, and `near` straight out of it.
    const along = (x: number, y: number, to: THREE.Vector3): THREE.Vector3 =>
      to.set(x, y * sin, -y * cos);
    along(Math.cos(a), Math.sin(a), out);
    along(-Math.sin(a) * side, Math.cos(a) * side, up);
    near.set(0, cos, sin);
    spot
      .copy(out)
      .multiplyScalar(hands.wide)
      .add(near.set(hands.side, hands.high, hands.back));
    near.set(0, cos, sin);
    out.multiplyScalar(side);
    held.setFromRotationMatrix(basis.makeBasis(out, up, near));
    held.multiply(twist.setFromAxisAngle(UP, -side * turned));
    held.multiply(twist.setFromAxisAngle(ACROSS, tipped));
    // They open on the way to the gear lever, and close about the knob.
    const s = n === 0 ? kart.shift : 0;
    const open = Math.max(Math.sin(Math.PI * s), RALLY.gloves.knob * s);
    for (const {morphTargetInfluences} of this.fingers[n]) {
      if (morphTargetInfluences) {
        morphTargetInfluences[0] = open;
      }
    }
    if (knob && s > 0) {
      // Off the wheel, down to the gear lever, and up again.
      out.set(knob[0], knob[1], knob[2]);
      spot.lerp(out, kart.shift);
      spot.z += 0.05 * Math.sin(Math.PI * kart.shift);
      held.slerp(twist.identity(), kart.shift);
    }
    one.position.copy(spot).applyQuaternion(kart.frame).add(kart.at);
    one.quaternion.copy(kart.frame).multiply(held);
    wrist
      .set(at[0] * side, at[1], at[2])
      .applyQuaternion(one.quaternion)
      .add(one.position);
  }
}
