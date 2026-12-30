import * as THREE from "three";
import {HORSES} from "../config";
import {dress} from "../render/lit";
import {Coat, JOINTS, LEFT, RIGHT, horseShape} from "./shape";

// One horse, and how it moves. As with the person, nothing is recorded: how
// each leg is held is a few sums on how far it has gone.

const {lerp, smoothstep} = THREE.MathUtils;

/** What it is doing, for `pose`. */
export interface Going {
  /** Metres a second, and up. */
  speed: number;
  climb: number;
  /** Off the ground, and in the water: 0 to 1. */
  air: number;
  swim: number;
  /** Nose down in the grass, 0 to 1; and how far it looks round to its
   *  left, radians. */
  graze: number;
  look: number;
  /** The slope it is stood on, nose up, radians. */
  slope: number;
}

let coatOf: THREE.MeshStandardMaterial | null = null;
let first: THREE.BufferGeometry | null = null;

/** When in a stride each leg comes down, walking, trotting and galloping, and
 *  how much of the stride it then stays there. Front left, front right, back
 *  left, back right. */
const BEAT = {
  walk: [0.25, 0.75, 0, 0.5],
  trot: [0.5, 1, 0, 0.5],
  gallop: [0.42, 0.56, 0, 0.13],
  stays: [0.62, 0.46, 0.3],
} as const;

export class Horse {
  readonly mesh: THREE.SkinnedMesh;
  private readonly bones: ReadonlyArray<THREE.Bone>;
  private stride = Math.random();
  private time = Math.random() * 100;
  /** Set each time a hoof comes down. */
  onHoof: (() => void) | null = null;

  constructor(
    coat: Coat,
    readonly scale: number,
  ) {
    if (!coatOf) {
      coatOf = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.58,
      });
      coatOf.defines = {NO_FIGURE: ""};
      dress(coatOf);
    }
    const shape = horseShape(coat, first ?? undefined);
    first ??= shape;
    this.bones = JOINTS.map(() => new THREE.Bone());
    JOINTS.forEach(({on, at}, k) => {
      const from = on < 0 ? [0, 0, 0] : JOINTS[on].at;
      this.bones[k].position.set(
        at[0] - from[0],
        at[1] - from[1],
        at[2] - from[2],
      );
      if (on >= 0) {
        this.bones[on].add(this.bones[k]);
      }
    });
    this.mesh = new THREE.SkinnedMesh(shape, coatOf);
    this.mesh.add(this.bones[0]);
    this.mesh.bind(new THREE.Skeleton([...this.bones]));
    // Worked out from every corner otherwise.
    this.mesh.boundingSphere = shape.boundingSphere!.clone();
    this.mesh.receiveShadow = true;
    this.mesh.scale.setScalar(scale);
  }

  /** Where somebody sits on it, and how far it is tipped up, as it now is. */
  seat(out: THREE.Vector3): number {
    const root = this.bones[0];
    this.mesh.updateMatrixWorld(true);
    out.set(0, HORSES.seat.high - JOINTS[0].at[1], HORSES.seat.along);
    root.localToWorld(out);
    return root.rotation.x;
  }

  pose(going: Going, dt: number): void {
    const {speed, air, swim, graze, look, climb, slope} = going;
    const {bones} = this;
    this.time += dt;
    const {time} = this;
    const trot = smoothstep(speed, 1.9, 3);
    const gallop = smoothstep(speed, 6, 8.5);
    const mix = (walk: number, jog: number, run: number): number =>
      lerp(lerp(walk, jog, trot), run, gallop);
    // Longer and longer strides flat out, or its legs would be a blur.
    const run = 4 + speed * 0.16 + Math.max(0, speed - HORSES.ride) * 0.2;
    const long = mix(1.5, 1.2 + speed * 0.32, run) * this.scale;
    const was = this.stride;
    this.stride += (speed / long) * dt + swim * 0.9 * dt;
    const moving = Math.max(smoothstep(speed, 0.05, 0.9), swim);
    const stays = mix(...BEAT.stays);
    const swing = mix(0.36, 0.46, 0.72) * moving;
    const fold = mix(0.75, 1.15, 1.55) * moving;
    const rock = Math.sin((this.stride + 0.1) * Math.PI * 2);

    let hoof = false;
    for (const side of [0, 1]) {
      const L = side ? RIGHT : LEFT;
      for (const back of [0, 1]) {
        const n = back * 2 + side;
        const at = mix(BEAT.walk[n], BEAT.trot[n], BEAT.gallop[n]);
        const u = this.stride + 1 - at;
        hoof ||= Math.floor(u) !== Math.floor(was + 1 - at);
        const c = u - Math.floor(u);
        const down = c < stays;
        const t = down ? c / stays : (c - stays) / (1 - stays);
        // Forward is 1. On the ground it goes back as fast as the horse goes
        // forward, and then swings through folded up.
        const s = down ? 1 - 2 * t : -Math.cos(Math.PI * t);
        const up = down ? 0 : Math.sin(Math.PI * t);
        // The last moment on the ground is on the toe.
        const toe = down ? smoothstep(t, 0.7, 1) * moving : 0;
        const rest = 1 - Math.max(moving, air);
        if (back) {
          const tuck = air * smoothstep(-climb, -2.5, 3);
          const trail = air * (1 - tuck);
          bones[L + 3].rotation.x =
            (-swing * s - 0.28 * up * fold) * (1 - air) -
            0.75 * tuck +
            0.75 * trail;
          bones[L + 4].rotation.x = up * fold * 0.72 * (1 - air) + 0.9 * tuck;
          bones[L + 5].rotation.x =
            -up * fold * 0.5 * (1 - air) - 0.75 * tuck + 0.2 * trail;
          // One hind foot is rested now and then.
          const ease =
            rest * smoothstep(Math.sin(time * 0.21 + side * Math.PI), 0.5, 0.8);
          bones[L + 3].rotation.x -= 0.16 * ease;
          bones[L + 4].rotation.x += 0.42 * ease;
          bones[L + 5].rotation.x -= 0.24 * ease;
          bones[L + 6].rotation.x =
            up * fold * 0.8 +
            0.5 * toe +
            0.6 * ease +
            0.7 * air * (1 - moving) +
            0.3 * trail;
        } else {
          const reach = air * smoothstep(-climb, 0, 4);
          const tuck = air - reach;
          bones[L].rotation.x =
            (-swing * s - 0.3 * up * fold) * (1 - air) -
            1.15 * tuck -
            0.65 * reach;
          bones[L + 1].rotation.x =
            up * fold * 1.15 * (1 - air) + 1.95 * tuck + 0.15 * reach;
          bones[L + 2].rotation.x = up * fold * 0.75 + 0.45 * toe + 0.8 * tuck;
          // To get its nose down to the grass it stands with them apart.
          bones[L].rotation.x -= graze * rest * (side ? 0.17 : -0.1);
        }
      }
    }
    if (hoof && speed > 0.4 && air < 0.5) {
      this.onHoof?.();
    }

    const root = bones[0];
    // Legs that reach out are shorter from hip to ground.
    root.position.y =
      JOINTS[0].at[1] -
      0.62 * (1 - Math.cos(swing)) * (1 - air) +
      moving *
        (1 - air) *
        (mix(0.012, 0.035, 0) * Math.sin(this.stride * Math.PI * 4) +
          gallop * 0.06 * rock);
    const tip = THREE.MathUtils.clamp(climb * 0.085, -0.5, 0.5);
    root.rotation.x =
      -slope * (1 - air) +
      0.05 * graze -
      tip * air -
      0.075 * gallop * rock * (1 - air);

    const nod =
      moving *
      (mix(0.05, 0.02, 0.13) *
        Math.sin((this.stride * mix(2, 2, 1) + 0.2) * Math.PI * 2));
    const breath = 0.015 * Math.sin(time * 1.3);
    // Tearing at it, a mouthful at a time.
    const bite = graze * (0.05 * Math.sin(time * 5) * Math.sin(time * 0.9));
    const out = 0.3 * gallop + 0.25 * air + 0.12 * trot + 0.3 * swim;
    bones[1].rotation.set(
      lerp(out * 0.75 + nod + breath, 1.62 + slope, graze),
      look * 0.4,
      0,
    );
    bones[2].rotation.set(
      lerp(-out * 0.1 + nod * 0.5, 0.16, graze),
      look * 0.35,
      0,
    );
    bones[3].rotation.set(
      lerp(-out * 0.85 - nod, -0.9 + bite, graze) - swim * 0.2,
      look * 0.35,
      0.1 * look,
    );

    // The tail streams out behind, or swishes at flies.
    const flick = Math.max(0, Math.sin(time * 0.7)) ** 6;
    const stream = 0.25 * trot + 0.75 * gallop + 0.35 * air;
    bones[4].rotation.set(
      stream + 0.08 * gallop * rock,
      0,
      (1 - moving) * flick * 0.7 * Math.sin(time * 5.5) +
        0.12 * moving * Math.sin(this.stride * Math.PI * 2),
    );
    bones[5].rotation.set(
      -0.12 * stream + 0.2 * gallop * Math.sin(this.stride * 6.28 - 1),
      0,
      (1 - moving) * flick * 0.8 * Math.sin(time * 5.5 - 0.9),
    );
  }
}
