import * as THREE from "three";
import {makeSkeleton, type Skeleton} from "../cat/bones";
import {coarser, dressInFur, thinFur} from "../cat/coat";
import {type Leg, makeLegs, reachPaw} from "../cat/legs";
import {DOG} from "../config";
import {DOG_JOINTS, DOG_TAIL, sculptDog} from "./body";
import {DogFace} from "./face";

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const within = (x: number, most: number): number =>
  Math.max(-most, Math.min(most, x));

/** A shorter coat than the cat's needs fewer layers to look like hair. */
const LAYERS = 9;
const HEAD = 1.3;
/** Wider and shorter than it was sculpted: across, up and along. */
const BUILD = [1.08, 1, 0.88] as const;
const FORWARD = new THREE.Vector3(0, 0, 1);
/** When in the stride each paw comes down. */
const TROT = [0.5, 1, 0, 0.5];
const GALLOP = [0.5, 0.63, 0, 0.13];

export interface DogDoing {
  /** In the dog's own units a second. */
  speed: number;
  turning: number;
  sitting: boolean;
  licking: boolean;
  /** Which side it has a back leg up on, 1 or -1, or 0 for neither. */
  cocked: number;
  /** Where what it is watching is, from straight ahead: round and up. */
  yaw: number;
  pitch: number;
  /** 0..1, how pleased it is. */
  glee: number;
}

/** The dog's body, and every way it holds it. Angles are as in cat/rig.ts:
 *  positive is nose down. */
export class DogRig {
  readonly group = new THREE.Group();

  private readonly skeleton: Skeleton;
  private readonly face: DogFace;
  private readonly legs: Array<Leg>;
  private time = 0;
  private stride = 0;
  private speed = 0;
  private lean = 0;
  private sit = 0;
  private lick = 0;
  /** How far up that leg is, and less than nothing for the other one. */
  private cock = 0;
  private yaw = 0;
  private pitch = 0;
  private glee = 0;
  private barking = 0;
  private nextBlink = 2;
  private readonly sway: Array<number> = [];
  private readonly hips = new THREE.Matrix4();
  private readonly chest = new THREE.Matrix4();
  private readonly aside = new THREE.Quaternion();

  private readonly fur: THREE.BufferGeometry;
  private readonly skin: THREE.BufferGeometry;
  private fine: THREE.BufferAttribute | null = null;
  private coarse: THREE.BufferAttribute | null = null;

  constructor() {
    this.skeleton = makeSkeleton(DOG_JOINTS);
    const {root, bones, skeleton} = this.skeleton;
    const skin = sculptDog();
    this.face = new DogFace(skin);
    const [hide, fur] = dressInFur(skin, skeleton, LAYERS, 3.4);
    this.fur = fur.geometry;
    this.skin = skin;
    this.group.add(root, hide, fur);
    // A puppy is mostly head.
    bones.head.scale.set(HEAD / BUILD[0], HEAD / BUILD[1], HEAD / BUILD[2]);
    // And has hardly any neck to put it on.
    bones.head.position.y -= 0.05;
    this.group.scale.set(...BUILD).multiplyScalar(DOG.size);
    bones.head.add(this.face.head);
    bones.jaw.add(this.face.jaw);
    bones.neck.add(this.face.collar);
    this.legs = makeLegs(DOG_JOINTS, bones);
    for (let i = 0; i < DOG_TAIL; i++) {
      this.sway.push(0);
    }
  }

  /** How much of its fur to draw, from 0 to 1, and which way. */
  setFur(share: number, plain: boolean): void {
    thinFur(this.fur, Math.round(LAYERS * share));
    this.fine ??= this.skin.index!;
    this.coarse ??= plain
      ? coarser(this.skin, 0.032, (_x, y, z) => y > 0.6 && z > 0.45)
      : null;
    const index = plain ? this.coarse : this.fine;
    this.skin.setIndex(index);
    this.fur.setIndex(index);
  }

  bark(): void {
    this.barking = 0.42;
  }

  update(dt: number, doing: DogDoing): void {
    this.time += dt;
    const ease = (rate: number): number => 1 - Math.exp(-rate * dt);
    this.speed += (doing.speed - this.speed) * ease(9);
    this.lean += (doing.turning - this.lean) * ease(8);
    this.sit += ((doing.sitting ? 1 : 0) - this.sit) * ease(5);
    this.lick += ((doing.licking ? 1 : 0) - this.lick) * ease(8);
    this.cock += (doing.cocked - this.cock) * ease(9);
    this.yaw += (within(doing.yaw, 1.15) - this.yaw) * ease(5);
    this.pitch +=
      (Math.max(-0.5, Math.min(1.15, doing.pitch)) - this.pitch) * ease(5);
    this.glee += (doing.glee - this.glee) * ease(3);
    this.barking = Math.max(0, this.barking - dt);

    const {bones} = this.skeleton;
    const v = this.speed;
    const go = smooth(0.1, 0.7, v);
    const run = smooth(2, 3, v);
    const lap = mix(0.42, 0.34, run);
    this.stride = (this.stride + dt / lap) % 1;
    const duty = Math.min(0.62, 0.34 / Math.max(0.4, v * lap));
    const reach = v * lap * duty;
    const fold = Math.cos((this.stride + 0.04) * TAU) * run;
    const breath = Math.sin(this.time * 5.5) * (1 - go);
    const bark = Math.sin((this.barking / 0.42) * Math.PI);
    const sit = this.sit;
    const [, restY, restZ] = DOG_JOINTS.hips.at;

    const bob = Math.cos(this.stride * TAU * 2) * (1 - run) * go;
    bones.hips.position.set(
      0,
      restY +
        0.012 * bob -
        0.012 * run +
        Math.sin(this.stride * TAU) * 0.022 * run -
        0.235 * sit -
        0.05 * this.lick,
      restZ - 0.01 * sit,
    );
    const bank = within(-this.lean * 0.02 * v, 0.14);
    const bend = within(this.lean * 0.07, 0.3);
    // The whole back end goes when the tail does.
    const wag = Math.sin(this.time * mix(5, 11, this.glee));
    const hipWag = wag * 0.07 * this.glee;
    bones.hips.rotation.set(
      -0.16 * fold - 0.68 * sit + 0.07 * this.lick - 0.05 * bark,
      -bend * 0.4 + hipWag,
      // Leaning off the leg that is up, or it would fall over.
      bank + 0.16 * this.cock,
    );
    bones.spine.rotation.set(
      0.18 * fold + 0.05 * sit,
      bend * 0.5 - hipWag,
      -0.16 * this.cock,
    );
    bones.chest.rotation.set(
      0.13 * fold + 0.1 * sit + breath * 0.012 + 0.07 * this.lick,
      bend * 0.5,
      0,
    );

    const lap2 = Math.sin(this.time * 11) * this.lick;
    // Level at rest, whatever the back is doing; then toward what it sees.
    const level = -0.09 * fold + 0.52 * sit + 0.12 * run;
    const up = this.pitch * (1 - this.lick);
    bones.neck.rotation.set(
      level * 0.6 - up * 0.5 + 0.55 * this.lick - 0.1 * bark,
      this.yaw * 0.45,
      0,
      "YXZ",
    );
    bones.head.rotation.set(
      level * 0.4 - up * 0.5 + 0.05 * this.lick - 0.16 * bark + lap2 * 0.12,
      this.yaw * 0.55,
      // A tilt of the head, now and then, at the thing up there.
      Math.sin(this.time * 0.8) * 0.16 * sit - bank,
      "YXZ",
    );
    const pant = this.glee * (0.5 + 0.5 * Math.sin(this.time * 15)) * 0.07;
    const open = 0.09 * this.glee + pant + 0.42 * bark + 0.3 * this.lick;
    bones.jaw.rotation.x = open;

    // Ears are heavy: they lag behind the head and lift when it runs.
    const flop = Math.sin(this.stride * TAU) * 0.22 * run + 0.18 * bark;
    for (const [name, s] of [
      ["earL", 1],
      ["earR", -1],
    ] as const) {
      bones[name].rotation.set(
        up * 0.35 - 0.12 * run,
        0,
        s * (0.04 + Math.abs(flop) + 0.05 * run),
      );
    }

    let lead = wag * mix(0.1, 0.42, this.glee) - this.lean * 0.02;
    for (let i = 0; i < DOG_TAIL; i++) {
      this.sway[i] += (lead - this.sway[i]) * ease(24 - i);
      lead = this.sway[i];
      const pitch =
        i === 0
          ? mix(-0.35, 0.5, Math.max(this.glee, run)) + 0.72 * sit
          : 0.03 + 0.05 * this.glee - 0.02 * sit;
      bones[`tail${i}`].rotation.set(pitch, this.sway[i], 0);
    }

    bones.hips.updateMatrix();
    bones.spine.updateMatrix();
    bones.chest.updateMatrix();
    this.hips.copy(bones.hips.matrix);
    this.chest
      .copy(bones.hips.matrix)
      .multiply(bones.spine.matrix)
      .multiply(bones.chest.matrix);
    this.legs.forEach((leg, i) => {
      const fore = i < 2;
      const at = mix(TROT[i], GALLOP[i], run);
      const phase = (this.stride - at + 2) % 1;
      let y = 0;
      let z = 0;
      let tip = 0;
      if (phase < duty) {
        z = reach * (0.5 - phase / duty);
        tip = 0.5 * smooth(0.6, 1, phase / duty);
      } else {
        const t = (phase - duty) / (1 - duty);
        z = reach * (t * t * (3 - 2 * t) - 0.5);
        y = Math.sin(t * Math.PI) * mix(0.055, fore ? 0.1 : 0.06, run);
        tip = 0.5 * (1 - t) + Math.sin(t * Math.PI) * (fore ? 1 : 0.7);
      }
      // Sitting, the front feet come back under it and the hocks go down.
      const z1 = leg.paw[2] + (fore ? -0.05 : 0.2) * sit;
      // Up at the back, on the side the leg is.
      const up = fore ? 0 : Math.max(0, this.cock * Math.sign(leg.socket.x));
      reachPaw(
        leg,
        fore ? this.chest : this.hips,
        y * go + 0.16 * up,
        z1 + z * go - 0.04 * up,
        tip * go + (fore ? 0 : -0.95 * sit) + 0.5 * up,
      );
      if (up > 0.001) {
        leg.bones[0].quaternion.premultiply(
          this.aside.setFromAxisAngle(FORWARD, 1.15 * this.cock),
        );
      }
    });

    this.nextBlink -= dt;
    if (this.nextBlink < -0.17) {
      this.nextBlink = 1.8 + Math.random() * 3;
    }
    const blink =
      this.nextBlink < 0 ? Math.sin((-this.nextBlink / 0.17) * Math.PI) : 0;
    this.face.set(
      Math.max(blink, this.lick * 0.55, bark * 0.3),
      Math.max(this.glee * 0.55 + pant * 3, this.lick * (1 + lap2 * 0.7)),
      mix(0.3, 0.12, this.lick) * Math.max(this.glee, this.lick) - lap2 * 0.18,
      this.yaw * 0.2,
      this.pitch * 0.2,
      Math.sin(this.time * 7) * 0.12 * (go + this.glee * 0.4),
    );
  }
}
