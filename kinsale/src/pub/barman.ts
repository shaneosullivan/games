import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import armsUrl from "../assets/barman.glb";
import {PUB} from "../config";
import type {Wear} from "../person/gloves";
import {canvas} from "./joinery";
import type {Brand} from "./stout";

// Behind the bar: the taps, and the arms of whoever is at them, as they see
// them. The left hand has the glass and the right has the handle. The model is
// in models/barman.py. Everything is about the middle of the drip tray, x to the
// right of whoever is pouring, y up from the counter and z back towards them.

const PINK = new THREE.Color(0xffe4dc);
const DOWN = new THREE.Vector3(0, -1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

const wrist = new THREE.Vector3();
const shoulder = new THREE.Vector3();
const elbow = new THREE.Vector3();
const way = new THREE.Vector3();
const out = new THREE.Vector3();
const twist = new THREE.Quaternion();

/** The joint of the wrist in each of the hands. */
const WRIST = {
  tap: [0.0235, 0.003, 0.1165],
  glass: [0.048, -0.0326, 0.0983],
} as const;

/** The hand on the tap as the model has it (models/barman.py): where its
 *  knuckles are, how far under them the middle of the handle is, and how far
 *  the fingers are bent to lie along that: with the tap shut, half way, and
 *  with it open, which is how they are modelled, degrees. */
const CAP = {x: 0.027, z: 0.017, under: 0.0235, shut: 80, half: 52, open: 24};
/** Palm down, and the fingers away from whoever it is. */
const PALM = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
  ),
);

interface Arm {
  hand: THREE.Object3D;
  upper: THREE.Object3D;
  fore: THREE.Object3D;
}

export class Barman {
  /** The taps, which stay where they are, and the arms, which go to one or the
   *  other of them. */
  readonly taps = new THREE.Group();
  readonly arms = new THREE.Group();
  private readonly handles = new Map<Brand, THREE.Group>();
  private readonly paints = new Map<string, THREE.MeshStandardMaterial>();
  private readonly knuckles: Array<THREE.Mesh> = [];
  private left: Arm | null = null;
  private right: Arm | null = null;

  constructor() {
    this.build();
  }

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
      hand: part("tap_hand", false),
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

  /** The glass is where `glass` is, and this tap is pulled so far. */
  pose(glass: THREE.Object3D, brand: Brand, pull: number): void {
    for (const [one, handle] of this.handles) {
      const to = one === brand ? (pull * Math.PI) / 2 : 0;
      handle.rotation.x = to;
    }
    const {left, right} = this;
    if (!left || !right) {
      return;
    }
    const {hinge, grip, held, shoulders, elbows, round, turns} = PUB.pour;
    out.set(0, held, 0).applyQuaternion(glass.quaternion).add(glass.position);
    left.hand.position.copy(out);
    // Round to the side of it as that goes over, or the wrist would have to bend
    // right back.
    const over =
      1 - Math.min(1, Math.max(0, glass.quaternion.w * 3.414 - 2.414));
    left.hand.quaternion
      .copy(glass.quaternion)
      .multiply(
        twist.setFromAxisAngle(UP, -THREE.MathUtils.lerp(...round, over)),
      );
    this.reach(left, -1, WRIST.glass, shoulders, elbows[1]);

    // Over the end of the handle, with the fingers along it. They bend at the
    // knuckles as that comes down, so that the wrist hardly has to.
    const a = (pull * Math.PI) / 2;
    const bent = THREE.MathUtils.lerp(CAP.shut, CAP.open, pull);
    for (const {morphTargetInfluences: ends} of this.knuckles) {
      if (ends) {
        const past = bent - CAP.half;
        ends[1] = Math.max(0, past / (CAP.shut - CAP.half));
        ends[0] = 1 - Math.max(ends[1], -past / (CAP.half - CAP.open));
      }
    }
    const f = THREE.MathUtils.degToRad(bent);
    right.hand.quaternion
      .setFromAxisAngle(
        out.set(0, Math.cos(a), Math.sin(a)),
        THREE.MathUtils.lerp(...turns, pull),
      )
      .multiply(twist.setFromAxisAngle(ACROSS, f + a - Math.PI / 2))
      .multiply(PALM);
    way
      .set(CAP.x - Math.cos(f) * CAP.under, 0, CAP.z + Math.sin(f) * CAP.under)
      .applyQuaternion(right.hand.quaternion);
    right.hand.position
      .set(0, hinge[0] + Math.cos(a) * grip, hinge[1] + Math.sin(a) * grip)
      .sub(way);
    const [up, down] = elbows;
    this.reach(right, 1, WRIST.tap, shoulders, [
      THREE.MathUtils.lerp(up[0], down[0], pull),
      THREE.MathUtils.lerp(up[1], down[1], pull),
    ]);
  }

  private reach(
    {hand, upper, fore}: Arm,
    side: number,
    at: readonly [number, number, number],
    from: readonly [number, number, number],
    /** Which way the elbow goes: out to the side, and up. */
    bends: readonly [number, number],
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
    out.set(side * bends[0], bends[1], 0.1);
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

  private build(): void {
    const chrome = new THREE.MeshStandardMaterial({
      color: 0xd6dadc,
      metalness: 1,
      roughness: 0.13,
    });
    const rubber = new THREE.MeshStandardMaterial({
      color: 0x111214,
      roughness: 0.75,
    });
    const gloss = new THREE.MeshStandardMaterial({
      color: 0x0d0d0f,
      roughness: 0.18,
    });
    const steel = new THREE.MeshStandardMaterial({
      color: 0x9da2a5,
      metalness: 1,
      roughness: 0.34,
    });
    const put = (
      shape: THREE.BufferGeometry,
      material: THREE.Material,
      x: number,
      y: number,
      z: number,
      to: THREE.Object3D = this.taps,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(shape, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };
    const {spout, hinge, taps} = PUB.pour;
    const [pivot, back] = hinge;
    // The tray, and the mat of black rubber it stands on.
    put(new THREE.BoxGeometry(0.62, 0.006, 0.27), rubber, 0, 0.003, 0.02);
    put(new THREE.BoxGeometry(0.4, 0.016, 0.17), steel, 0, 0.012, 0.0);
    for (let k = 0; k < 24; k++) {
      put(
        new THREE.BoxGeometry(0.008, 0.003, 0.145),
        rubber,
        (k - 11.5) * 0.0158,
        0.0205,
        0,
      );
    }
    const mat = canvas(1024, 96, (g, w, h) => {
      g.fillStyle = "#141517";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#d8c89c";
      g.font = `bold ${h * 0.62}px Georgia, serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("MURPHY'S      GUINNESS", w / 2, h * 0.54);
    });
    put(
      new THREE.PlaneGeometry(0.5, 0.042).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({map: mat, roughness: 0.8}),
      0,
      0.0064,
      0.128,
    );
    // The font: a pillar, with a bar across the top of it.
    const z = back - 0.03;
    put(new THREE.CylinderGeometry(0.03, 0.036, 0.25, 28), chrome, 0, 0.125, z);
    put(
      new THREE.CylinderGeometry(0.052, 0.058, 0.018, 28),
      chrome,
      0,
      0.012,
      z,
    );
    put(
      new THREE.CapsuleGeometry(0.03, 0.27, 8, 26).rotateZ(Math.PI / 2),
      chrome,
      0,
      0.272,
      z,
    );
    for (const brand of Object.keys(taps) as Array<Brand>) {
      const x = taps[brand];
      const pipe = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, 0.272, z),
        new THREE.Vector3(x, 0.275, z + 0.05),
        new THREE.Vector3(x, 0.272, -0.026),
        new THREE.Vector3(x, 0.262, -0.004),
        new THREE.Vector3(x, spout + 0.012, 0),
        new THREE.Vector3(x, spout, 0),
      ]);
      put(new THREE.TubeGeometry(pipe, 26, 0.0085, 14), chrome, 0, 0, 0);
      put(
        new THREE.CylinderGeometry(0.0065, 0.0055, 0.012, 16),
        chrome,
        x,
        spout + 0.002,
        0,
      );
      put(
        new THREE.CylinderGeometry(0.014, 0.016, 0.07, 18),
        chrome,
        x,
        0.292,
        back,
      );
      const handle = new THREE.Group();
      handle.position.set(x, pivot, back);
      this.taps.add(handle);
      this.handles.set(brand, handle);
      put(new THREE.SphereGeometry(0.0165, 18, 14), chrome, 0, 0, 0, handle);
      put(
        new THREE.LatheGeometry(
          (
            [
              [0.0001, 0],
              [0.0075, 0.002],
              [0.0085, 0.03],
              [0.0125, 0.055],
              [0.0145, 0.1],
              [0.0165, 0.15],
              [0.0155, 0.172],
              [0.0001, 0.18],
            ] as const
          ).map(([r, y]) => new THREE.Vector2(r, y)),
          22,
        ),
        gloss,
        0,
        0.008,
        0,
        handle,
      );
      put(
        new THREE.CylinderGeometry(0.0105, 0.0095, 0.012, 20),
        chrome,
        0,
        0.044,
        0,
        handle,
      );
      // Its badge, lit up, to be read from both sides of the bar.
      const face = canvas(256, 256, (g, w, h) => {
        const red = brand === "murphys";
        g.fillStyle = red ? "#a3141d" : "#0d0d10";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "#d6ac52";
        g.lineWidth = 9;
        g.beginPath();
        g.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = "#f6ecd0";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.font = `bold ${h * 0.17}px Georgia, serif`;
        g.fillText(red ? "Murphy's" : "GUINNESS", w / 2, h * 0.47, w * 0.7);
        g.font = `${h * 0.085}px Georgia, serif`;
        g.fillText("STOUT", w / 2, h * 0.65);
      });
      const lit = new THREE.MeshBasicMaterial({map: face});
      lit.color.setScalar(1.1);
      const side = Math.sign(x) * 0.082;
      put(
        new THREE.CylinderGeometry(0.041, 0.041, 0.018, 34).rotateX(
          Math.PI / 2,
        ),
        chrome,
        x + side,
        0.338,
        z,
      );
      put(
        new THREE.CylinderGeometry(0.008, 0.008, 0.03, 12),
        chrome,
        x + side,
        0.3,
        z,
      );
      for (const s of [0, Math.PI]) {
        const disc = put(
          new THREE.CircleGeometry(0.0365, 34),
          lit,
          x + side,
          0.338,
          z + (s ? -0.0094 : 0.0094),
        );
        disc.rotation.y = s;
        disc.castShadow = false;
      }
    }
  }
}
