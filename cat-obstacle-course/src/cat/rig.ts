import type {Playing} from "../entities/piano";
import * as THREE from "three";
import {JOINTS, LEGS, makeSkeleton, type Skeleton, TAIL_BONES} from "./bones";
import {
  coarser,
  dressInFur,
  FUR_LAYERS,
  growCoat,
  redden,
  thinFur,
} from "./coat";
import {Face} from "./face";
import {type Leg, makeLegs, reachPaw} from "./legs";
import {sculpt} from "./sculpt";
import type {Breed} from "./breeds";
import {fillOut} from "./figure";
import {CAT, PRICKLES} from "../config";

/** The share of a meow that its mouth is open for: the rest dies away. */
const MEOW = 0.85;
const TAU = Math.PI * 2;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** What the cat is doing, as far as its body needs to know. */
export interface Doing {
  /** Over the ground, in units a second. */
  speed: number;
  /** Radians a second; positive is to its left. */
  turning: number;
  grounded: boolean;
  /** Up is positive. */
  rising: number;
  dazed: boolean;
  eating: boolean;
  sinking: boolean;
  /** Going up a curtain, claws in. */
  climbing: boolean;
  /** On something that is sore to stand on. */
  prickled: boolean;
  /** At the piano, and where its paws are on it. */
  playing: Playing | null;
  /** Which way, from straight ahead, the thing it is interested in is; and
   *  null when there is nothing. */
  interest: number | null;
}

/**
 * One whole-body pose, as plain numbers, so that any two can be mixed.
 *
 * Angles are turns about the cat's own left-to-right axis: positive is nose
 * down. Each leg is given by where its *paw* is, and the joints are worked out
 * from that — so when the body dips or sways the paws stay where they were
 * put, which is the difference between standing on a floor and floating over
 * one.
 */
interface Pose {
  y: number;
  z: number;
  hips: number;
  spine: number;
  chest: number;
  neck: number;
  head: number;
  roll: number;
  /** Tail: angle at the root, and how much each bone after it curls. */
  tail: number;
  curl: number;
  /** For each leg: paw height, paw z, and how far the foot is tipped. */
  paws: Array<number>;
  /** How far each front leg is swung out to the cat's left. */
  left: number;
  right: number;
}

const REST_PAWS = LEGS.map(leg => JOINTS[`${leg}3`].at);

function standing(): Pose {
  return {
    y: 0,
    z: 0,
    hips: 0,
    spine: 0,
    chest: 0,
    neck: 0,
    head: 0,
    roll: 0,
    tail: 0.95,
    curl: 0.05,
    paws: REST_PAWS.flatMap(p => [0, p[2], 0]),
    left: 0,
    right: 0,
  };
}

function blend(into: Pose, other: Pose, t: number): void {
  if (t <= 0) {
    return;
  }
  for (const key of Object.keys(into) as Array<keyof Pose>) {
    if (key === "paws") {
      for (let i = 0; i < into.paws.length; i++) {
        into.paws[i] = mix(into.paws[i], other.paws[i], t);
      }
    } else {
      into[key] = mix(into[key], other[key], t);
    }
  }
}

/** When in the stride each paw comes down. A real cat's: one at a time at a
 *  walk, corner to corner at a trot, back pair then front pair at a run. */
const WALK = [0.25, 0.75, 0, 0.5];
const TROT = [0.5, 1, 0, 0.5];
const GALLOP = [0.5, 0.63, 0, 0.13];

/** Seconds of standing about before it sits, and before it starts to wash. */
const SIT_AFTER = 2.6;
const WASH_AFTER = 5.5;
const WASH_FOR = 4;

/** How a front foot is tipped to lie along a key, and not stand on it. */
const PALMS_DOWN = -0.75;

/** Seconds that a swipe of a paw takes, there and back. */
const SWIPE = 0.54;

export class Rig {
  readonly group = new THREE.Group();

  private readonly skeleton: Skeleton;
  readonly face = new Face();
  private readonly legs: Array<Leg>;

  private time = 0;
  private stride = 0;
  private speed = 0;
  private lean = 0;
  private air = 0;
  private daze = 0;
  private munch = 0;
  private swim = 0;
  private cling = 0;
  private reachUp = 0;
  /** How much it is dancing on sore feet, and how red they are. */
  private dance = 0;
  private red = 0;
  /** How red they were last drawn, in tenths: colouring a cat in is too slow
   *  to do for every little change. */
  private drawnRed = 0;
  private coat = new Float32Array(0);
  private sit = 0;
  private wash = 0;
  private tune = 0;
  /** What it was playing last, for putting its paws down from. */
  private keys: Playing | null = null;
  private still = 0;
  private look = 0;
  /** The legs giving under a landing: a spring, and its speed. */
  private dip = 0;
  private dipSpeed = 0;
  /** Flat on the floor: seconds left of it, and how flat. */
  private flopFor = 0;
  private flop = 0;
  private shaking = 0;
  private meowing = 0;
  private cry = 1;
  /** Seconds left of a swipe, and the paw it is with: 0 is the left. */
  private swiping = 0;
  private swiper = 0;
  private nextBlink = 2;
  private nextTwitch = 1.2;
  private readonly swish: Array<number> = [];

  private readonly fur: THREE.BufferGeometry;

  private readonly skin: THREE.BufferGeometry;
  /** Its triangles: all of them, and enough of them. */
  private fine: THREE.BufferAttribute | null = null;
  private coarse: THREE.BufferAttribute | null = null;
  /** Every point of it as it was sculpted. */
  private readonly sculpted: Float32Array;

  constructor(breed: Breed) {
    this.skeleton = makeSkeleton(JOINTS);
    const {root, bones, skeleton} = this.skeleton;
    this.group.add(root);

    const geo = sculpt();
    growCoat(geo, breed);
    this.keepCoat(geo);
    this.skin = geo;
    this.sculpted = (geo.attributes.position.array as Float32Array).slice();
    const [skin, fur] = dressInFur(geo, skeleton, FUR_LAYERS);
    this.fur = fur.geometry;
    this.group.add(skin, fur);

    bones.head.add(this.face.head);
    bones.neck.add(this.face.collar);
    this.trim(breed);

    this.legs = makeLegs(JOINTS, bones);
    for (let i = 0; i < TAIL_BONES; i++) {
      this.swish.push(0);
    }
  }

  /** Turns it into another kind of cat. */
  become(breed: Breed): void {
    const at = this.skin.attributes.position as THREE.BufferAttribute;
    at.copyArray(this.sculpted);
    growCoat(this.skin, breed);
    this.keepCoat(this.skin);
    this.trim(breed);
  }

  private keepCoat(skin: THREE.BufferGeometry): void {
    this.coat = (skin.attributes.color.array as Float32Array).slice();
    this.drawnRed = 0;
  }

  private trim(breed: Breed): void {
    // After the coat, which goes by where things were on the sculpture.
    fillOut(this.skin, this.sculpted, breed);
    const {build} = breed.figure;
    this.group.scale.set(...build).multiplyScalar(CAT.size);
    this.face.fit(this.skin);
    const {earL, earR} = this.skeleton.bones;
    for (const ear of [earL, earR]) {
      ear.scale.set(breed.ears[0], breed.ears[1], 1);
    }
    this.face.dress(breed);
  }

  /** How much of its fur to draw, from 0 to 1, and which way. */
  setFur(share: number, plain: boolean): void {
    thinFur(this.fur, Math.round(FUR_LAYERS * share));
    this.fine ??= this.skin.index!;
    this.coarse ??= plain
      ? coarser(this.skin, 0.03, (_x, y, z) => y > 0.7 && z > 0.5)
      : null;
    const index = plain ? this.coarse : this.fine;
    this.skin.setIndex(index);
    this.fur.setIndex(index);
  }

  reset(): void {
    this.speed = this.lean = this.air = this.daze = this.munch = this.swim = 0;
    this.cling = this.tune = this.dance = this.red = 0;
    this.sit = this.wash = this.still = this.look = 0;
    this.flopFor = this.flop = 0;
    this.dip = this.dipSpeed = this.shaking = this.meowing = 0;
    this.swiping = 0;
  }

  /** Came down, at this many units a second. */
  land(fall: number): void {
    this.dipSpeed -= Math.min(2.6, fall * 0.24);
  }

  /** Down on its tummy, with a leg out at each corner. */
  splat(length: number): void {
    this.flopFor = length;
  }

  get isFlat(): boolean {
    return this.flopFor > 0;
  }

  /** Fresh out of the water. */
  shake(): void {
    this.shaking = 0.95;
  }

  /** One that goes on for this many seconds. */
  meow(length: number): void {
    this.meowing = this.cry = length * MEOW;
  }

  /** Where one of its feet is at this moment, in the world. */
  paw(i: number, into: THREE.Vector3): THREE.Vector3 {
    const bone = this.skeleton.bones[`${LEGS[i]}3`];
    return into.setFromMatrixPosition(bone.matrixWorld);
  }

  /** At something to its left, or its right. If it is still busy with the last
   *  one it uses the other paw. */
  swipe(left: boolean): void {
    this.swiper = this.swiping > 0 ? 1 - this.swiper : left ? 0 : 1;
    this.swiping = SWIPE;
  }

  /** In short steps however long the frame was: the landing spring would
   *  otherwise fly apart on a slow one. */
  update(frame: number, doing: Doing): void {
    const steps = Math.max(1, Math.ceil(frame * 50));
    for (let i = 0; i < steps; i++) {
      this.advance(frame / steps, doing);
    }
    const red = Math.round(this.red * 10);
    if (red !== this.drawnRed) {
      this.drawnRed = red;
      redden(this.skin, this.coat, PRICKLES.colour, red / 10);
    }
  }

  private advance(dt: number, doing: Doing): void {
    this.time += dt;
    const ease = (rate: number): number => 1 - Math.exp(-rate * dt);
    this.speed += (doing.speed - this.speed) * ease(12);
    this.air += ((doing.grounded ? 0 : 1) - this.air) * ease(16);
    this.daze += ((doing.dazed ? 1 : 0) - this.daze) * ease(14);
    this.munch += ((doing.eating ? 1 : 0) - this.munch) * ease(6);
    this.swim += ((doing.sinking ? 1 : 0) - this.swim) * ease(9);
    this.cling += ((doing.climbing ? 1 : 0) - this.cling) * ease(14);
    this.dance += ((doing.prickled ? 1 : 0) - this.dance) * ease(14);
    this.red +=
      ((doing.prickled ? 1 : 0) - this.red) *
      ease(doing.prickled ? PRICKLES.redden : PRICKLES.soothe);
    // Paw over paw, as fast as it is going up.
    this.reachUp += Math.abs(doing.rising) * this.cling * dt * 5;
    this.tune += ((doing.playing ? 1 : 0) - this.tune) * ease(7);
    this.keys = doing.playing ?? this.keys;
    this.lean += (doing.turning - this.lean) * ease(9);
    this.shaking = Math.max(0, this.shaking - dt);
    this.meowing = Math.max(0, this.meowing - dt);
    this.swiping = Math.max(0, this.swiping - dt);
    this.flopFor = Math.max(0, this.flopFor - dt);
    // Down all at once, and up again when it feels like it.
    const down = this.flopFor > 0;
    this.flop += ((down ? 1 : 0) - this.flop) * ease(down ? 26 : 7);
    this.dipSpeed += (-this.dip * 260 - this.dipSpeed * 21) * dt;
    this.dip = Math.max(-0.2, this.dip + this.dipSpeed * dt);

    const idle =
      doing.grounded &&
      doing.speed < 0.3 &&
      !doing.eating &&
      !doing.playing &&
      !doing.prickled;
    this.still = idle && this.shaking <= 0 ? this.still + dt : 0;
    const sitting = this.still > SIT_AFTER;
    this.sit += ((sitting ? 1 : 0) - this.sit) * ease(sitting ? 4 : 14);
    const wash = this.still - WASH_AFTER;
    const washing = wash > 0 && wash % (WASH_FOR * 2) < WASH_FOR;
    this.wash += ((washing ? 1 : 0) - this.wash) * ease(washing ? 5 : 12);

    const pose = this.moving(dt);
    blend(pose, this.sitting(), this.sit);
    // At a run its feet are hardly down anyway.
    blend(pose, this.dancing(), this.dance * smooth(4, 1.5, this.speed));
    if (this.keys && this.tune > 0.001) {
      blend(pose, this.atPiano(this.keys), this.tune);
    }
    blend(pose, this.flying(doing.rising), this.air);
    blend(pose, this.eatingPose(), this.munch);
    blend(pose, this.clinging(), this.cling);
    blend(pose, this.paddling(), this.swim);
    blend(pose, this.startled(), this.daze);
    blend(pose, this.sprawled(), this.flop);
    if (this.swiping > 0) {
      this.swat(pose);
    }
    pose.y += this.dip * (1 - this.air);
    // Bent legs tip the body forward over them.
    pose.hips -= this.dip * 0.6;
    if (this.shaking > 0) {
      const hard =
        smooth(0, 0.25, this.shaking) * smooth(0.95, 0.75, this.shaking);
      pose.roll += Math.sin(this.time * 42) * 0.34 * hard;
      pose.head += 0.25 * hard;
    }
    this.apply(pose, dt, doing);
  }

  // ---- the poses ----------------------------------------------------------

  /** Standing, walking, trotting and running: one stride, sped up. */
  private moving(dt: number): Pose {
    const p = standing();
    const v = this.speed;
    const go = smooth(0.15, 0.9, v);
    const trot = smooth(1.5, 2.6, v);
    const run = smooth(3.6, 5, v);
    const lap = mix(mix(0.62, 0.42, trot), 0.34, run);
    this.stride = (this.stride + dt / lap) % 1;
    // The share of a lap each paw is on the ground, cut so that a paw on the
    // ground never has to travel further than the leg will reach. While it is
    // down it goes back at exactly the speed the cat goes forward.
    const duty = Math.min(0.64, 0.5 / Math.max(0.4, v * lap));
    const reach = v * lap * duty;

    LEGS.forEach((_, i) => {
      const at = mix(mix(WALK[i], TROT[i], trot), GALLOP[i], run);
      const phase = (this.stride - at + 2) % 1;
      const fore = i < 2;
      let y = 0;
      let z = 0;
      let tip = 0;
      if (phase < duty) {
        z = reach * (0.5 - phase / duty);
        // Up on its toes as the paw leaves.
        tip = 0.5 * smooth(0.6, 1, phase / duty);
      } else {
        const t = (phase - duty) / (1 - duty);
        z = reach * (t * t * (3 - 2 * t) - 0.5);
        y = Math.sin(t * Math.PI) * mix(0.07, fore ? 0.17 : 0.13, run);
        tip = 0.5 * (1 - t) + Math.sin(t * Math.PI) * (fore ? 1.1 : 0.7);
      }
      p.paws[i * 3] = y * go;
      p.paws[i * 3 + 1] += z * go + (fore ? 0.03 : 0.02) * run;
      p.paws[i * 3 + 2] = tip * go;
    });

    // The back folds as the hind feet swing through and stretches as they
    // push off: that is what a running cat *is*.
    const fold = Math.cos((this.stride + 0.04) * TAU) * run;
    const bob = Math.cos(this.stride * TAU * 2) * (1 - run);
    p.y =
      0.012 * bob * go - 0.035 * run + Math.sin(this.stride * TAU) * 0.03 * run;
    p.hips = -0.24 * fold;
    p.spine = 0.26 * fold;
    p.chest = 0.2 * fold - 0.02 * run;
    // The head stays level whatever the back is up to.
    p.neck = -0.12 * fold + 0.28 * run + 0.06 * trot;
    p.head = -0.1 * fold - 0.26 * run;
    p.roll = Math.sin(this.stride * TAU) * 0.03 * go * (1 - run);
    p.tail = mix(0.95, 0.25, run) + 0.12 * fold;
    p.curl = mix(0.05, 0.045, run);

    // Breathing.
    const breath = Math.sin(this.time * 2.1) * (1 - go);
    p.y += breath * 0.004;
    p.chest += breath * 0.012;
    p.neck -= breath * 0.014;
    return p;
  }

  /** Ow, ow, ow: from one pair of feet to the other, corner to corner, and
   *  never all four of them down. */
  private dancing(): Pose {
    const p = standing();
    const beat = Math.sin(this.time * PRICKLES.hops * Math.PI);
    const hop = Math.abs(beat);
    // Highest while a pair is at the top of its hop.
    p.y = PRICKLES.bounce * (hop - 0.3);
    p.roll = beat * 0.13;
    p.hips = -beat * 0.04;
    p.neck = -0.1;
    p.head = 0.05 + 0.08 * hop;
    p.tail = 1.35 + 0.15 * beat;
    p.curl = 0.02;
    LEGS.forEach((_, i) => {
      const mine = i === 0 || i === 3 ? beat : -beat;
      const up = Math.max(0, mine);
      p.paws[i * 3] = PRICKLES.lift * up;
      p.paws[i * 3 + 1] += (i < 2 ? 0.07 : 0.03) * up;
      p.paws[i * 3 + 2] = 0.6 * up;
    });
    return p;
  }

  /** Off the ground: at full stretch the whole way over, front paws out ahead
   *  and back legs streaming behind, and the front ones coming down to meet
   *  the floor. Never tucked — a leap should look like reaching for something.
   */
  private flying(rising: number): Pose {
    const up = smooth(1, 7, rising);
    const down = smooth(-1, -8, rising);
    const p = standing();
    p.hips = -0.34 * up + 0.2 * down;
    p.spine = -0.05 * up + 0.05 * down;
    p.chest = -0.06 * up + 0.05 * down;
    p.neck = 0.12 + 0.1 * up - 0.24 * down;
    p.head = 0.06 * up - 0.1 * down;
    p.tail = 0.4 - 0.1 * up + 0.7 * down;
    p.curl = 0.03 - 0.05 * down;
    const paw = (i: number, y: number, z: number, tip: number): void => {
      // One of each pair a little ahead of the other, or it is a diver.
      const off = i % 2 ? 0.035 : -0.035;
      p.paws[i * 3] = y + off * 0.8;
      p.paws[i * 3 + 1] = z + off;
      p.paws[i * 3 + 2] = tip;
    };
    // The toes point the way the leg does: forward in front, back behind.
    for (const i of [0, 1]) {
      paw(
        i,
        0.32 + 0.24 * up - 0.24 * down,
        0.66 - 0.04 * up - 0.12 * down,
        -0.8 - 0.2 * up + 0.5 * down,
      );
    }
    for (const i of [2, 3]) {
      paw(
        i,
        0.22 - 0.2 * up + 0.12 * down,
        -0.86 + 0.06 * up + 0.08 * down,
        1.2,
      );
    }
    return p;
  }

  private sitting(): Pose {
    const p = standing();
    p.y = -0.3;
    p.z = -0.02;
    p.hips = -0.72;
    p.spine = 0.06;
    p.chest = 0.12;
    p.neck = 0.22;
    p.head = 0.3;
    p.tail = 0.6;
    p.curl = 0.015;
    for (const i of [0, 1]) {
      p.paws[i * 3 + 1] = 0.16;
    }
    for (const i of [2, 3]) {
      p.paws[i * 3 + 1] = -0.08;
      // Flat on its heels.
      p.paws[i * 3 + 2] = -0.92;
    }
    // Washing: one paw up to its mouth, and the head going to meet it.
    const lick = Math.sin(this.time * 9);
    p.paws[0] = mix(0, 0.5 + lick * 0.03, this.wash);
    p.paws[1] = mix(p.paws[1], 0.42, this.wash);
    p.paws[2] = mix(0, 1.9, this.wash);
    p.neck += 0.2 * this.wash;
    p.head += (0.42 + lick * 0.13) * this.wash;
    p.roll -= 0.05 * this.wash;
    return p;
  }

  /** Sat up at the keys, a paw on each half of them, nodding along. */
  private atPiano(keys: Playing): Pose {
    const p = this.sitting();
    const nod = Math.cos(keys.beat * TAU);
    const sway = Math.sin(this.time * 2.4);
    p.hips = -0.62;
    p.chest = 0.16 + nod * 0.02;
    p.neck = 0.24 + nod * 0.05;
    p.head = 0.24 + nod * 0.09;
    p.roll = sway * 0.05;
    p.tail = 1.35 + sway * 0.1;
    const {x: wide, y: tall, z: long} = this.group.scale;
    [keys.left, keys.right].forEach((on, i) => {
      p.paws[i * 3] = (keys.y + on.up) / tall;
      p.paws[i * 3 + 1] = keys.z / long;
      p.paws[i * 3 + 2] = PALMS_DOWN;
      // Across the piano is the other way about from the cat's own left.
      const out = -on.x / wide - REST_PAWS[i][0];
      const reach = Math.max(0.2, keys.z / long - REST_PAWS[i][2] + 0.1);
      const swing = Math.max(-0.75, Math.min(0.75, Math.atan2(out, reach)));
      p[i === 0 ? "left" : "right"] = swing;
    });
    return p;
  }

  private eatingPose(): Pose {
    const p = standing();
    const chew = Math.sin(this.time * 13);
    p.y = -0.06;
    p.hips = 0.16;
    p.spine = 0.1;
    p.chest = 0.16;
    p.neck = 0.62;
    p.head = 0.05 + chew * 0.07;
    p.tail = 1.15;
    p.curl = 0.07;
    p.paws[1] += 0.04;
    p.paws[4] -= 0.03;
    return p;
  }

  /** Flat against something upright, hauling itself up it. */
  private clinging(): Pose {
    const p = standing();
    p.y = 0.1;
    p.z = 0.1;
    p.hips = -1.2;
    p.spine = -0.05;
    p.neck = 0.35;
    p.head = 0.3;
    p.roll = Math.sin(this.reachUp) * 0.08;
    p.tail = 0.35;
    p.curl = 0.06;
    LEGS.forEach((_, i) => {
      const fore = i < 2;
      const go = Math.sin(this.reachUp + WALK[i] * TAU);
      p.paws[i * 3] = (fore ? 1.12 : 0.28) + go * 0.13;
      p.paws[i * 3 + 1] = 0.27;
      p.paws[i * 3 + 2] = -1.25;
    });
    return p;
  }

  /** Under water: bottom first, nose up, and all four paws going round. */
  private paddling(): Pose {
    const p = standing();
    p.hips = -0.5 + Math.sin(this.time * 3) * 0.05;
    p.spine = 0.06;
    p.neck = 0.1;
    p.head = 0.12;
    p.roll = Math.sin(this.time * 2.6) * 0.14;
    p.tail = 1.1;
    p.curl = 0.06;
    LEGS.forEach((_, i) => {
      const fore = i < 2;
      const turn = this.time * 9 + WALK[i] * TAU;
      p.paws[i * 3] = (fore ? 0.3 : -0.12) + Math.sin(turn) * 0.1;
      p.paws[i * 3 + 1] = (fore ? 0.36 : -0.2) + Math.cos(turn) * 0.16;
      p.paws[i * 3 + 2] = 0.4 + Math.sin(turn) * 0.5;
    });
    return p;
  }

  /** One front paw up, right out to the side, and round across the front of
   *  it. The rest of the cat goes on with whatever it was doing. */
  private swat(p: Pose): void {
    const t = 1 - this.swiping / SWIPE;
    const up = smooth(0, 0.12, t) * smooth(1, 0.78, t);
    const across = smooth(0.18, 0.72, t);
    const i = this.swiper;
    const out = i === 0 ? 1 : -1;
    p.paws[i * 3] = mix(p.paws[i * 3], 0.52 - across * 0.12, up);
    p.paws[i * 3 + 1] = mix(p.paws[i * 3 + 1], 0.8, up);
    // Toes out in front, to hit it with.
    p.paws[i * 3 + 2] = mix(p.paws[i * 3 + 2], -1.1, up);
    p[i === 0 ? "left" : "right"] = out * mix(1.3, -0.85, across) * up;
    // It leans away to lift the paw, and then in behind it.
    p.roll += out * mix(-0.16, 0.14, across) * up;
    p.chest -= 0.16 * up;
    p.neck += 0.14 * up;
  }

  /** Knocked: back up in an arch and everything on end. */
  private startled(): Pose {
    const p = standing();
    p.y = 0.07;
    p.hips = -0.42;
    p.spine = 0.5;
    p.chest = 0.36;
    p.neck = -0.3;
    p.tail = 1.5;
    p.curl = 0.02;
    p.roll = Math.sin(this.time * 34) * 0.12;
    p.paws[1] += 0.12;
    p.paws[4] += 0.05;
    p.paws[7] -= 0.1;
    p.paws[10] -= 0.04;
    return p;
  }

  /** Not hurt. It would like everyone to know that it meant to do that. */
  private sprawled(): Pose {
    const p = standing();
    p.y = -0.29;
    p.neck = -0.12;
    p.head = 0.16;
    p.tail = -0.1;
    p.curl = 0.04;
    p.left = 0.3;
    p.right = -0.3;
    // Front paws out in front, back paws out behind.
    p.paws[1] += 0.24;
    p.paws[4] += 0.24;
    p.paws[7] -= 0.22;
    p.paws[10] -= 0.22;
    return p;
  }

  // ---- onto the bones -----------------------------------------------------

  private readonly matrix = {
    hips: new THREE.Matrix4(),
    chest: new THREE.Matrix4(),
  };

  private apply(p: Pose, dt: number, doing: Doing): void {
    const {bones} = this.skeleton;
    const time = this.time;
    const [, restY, restZ] = JOINTS.hips.at;
    const bank = Math.max(
      -0.2,
      Math.min(0.2, (-this.lean * 0.03 * this.speed) / 6),
    );
    const bendY = Math.max(-0.35, Math.min(0.35, this.lean * 0.045));

    bones.hips.position.set(0, restY + p.y, restZ + p.z);
    bones.hips.rotation.set(p.hips, -bendY * 0.4, p.roll * 0.7 + bank);
    bones.spine.rotation.set(p.spine, bendY * 0.5, p.roll * 0.3);
    bones.chest.rotation.set(p.chest, bendY * 0.5, 0);

    // The head goes where the interest is: into a turn, or at a treat. Left
    // alone it has a look round of its own.
    const alone = clamp01(this.still) * (1 - this.wash);
    const idleLook = Math.sin(time * 0.7) * Math.sin(time * 0.43 + 1) * 0.6;
    const want =
      (doing.interest ?? 0) * (1 - this.munch) * (1 - this.wash) +
      bendY +
      (doing.interest === null ? idleLook * alone : 0);
    this.look +=
      (Math.max(-1, Math.min(1, want)) - this.look) * (1 - Math.exp(-6 * dt));
    bones.neck.rotation.set(p.neck, this.look * 0.4, 0, "YXZ");
    this.face.level(p.hips + p.spine + p.chest + p.neck);
    bones.head.rotation.set(
      p.head,
      this.look * 0.6,
      -p.roll * 1.1 - bank * 0.6,
      "YXZ",
    );

    this.nextTwitch -= dt;
    if (this.nextTwitch < -0.2) {
      this.nextTwitch = 1 + Math.random() * 3;
    }
    const flick =
      this.nextTwitch < 0 ? Math.sin(this.nextTwitch * 32) * 0.3 : 0;
    // Ears go back at a run and flat when it is upset.
    const back =
      -0.12 * smooth(3, 6, this.speed) -
      0.75 * Math.max(this.daze, this.dance * 0.6);
    bones.earL.rotation.set(back, 0, flick - this.daze * 0.4);
    bones.earR.rotation.set(back, 0, this.daze * 0.4);

    this.poseTail(p, dt);

    // Legs last: they have to reach from wherever the body has got to.
    bones.hips.updateMatrix();
    bones.spine.updateMatrix();
    bones.chest.updateMatrix();
    this.matrix.hips.copy(bones.hips.matrix);
    this.matrix.chest
      .copy(bones.hips.matrix)
      .multiply(bones.spine.matrix)
      .multiply(bones.chest.matrix);
    this.legs.forEach((leg, i) => {
      const [y, z, tip] = p.paws.slice(i * 3, i * 3 + 3);
      const swing = i === 0 ? p.left : i === 1 ? p.right : 0;
      reachPaw(leg, this.matrix[leg.parent], y, z, tip, swing);
    });

    this.nextBlink -= dt;
    if (this.nextBlink < -0.16) {
      this.nextBlink = 1.5 + Math.random() * 3.5;
    }
    const blink =
      this.nextBlink < 0 ? Math.sin((-this.nextBlink / 0.16) * Math.PI) : 0;
    const drowsy = Math.max(
      this.wash * 0.75,
      this.munch * 0.55,
      this.sit * 0.12,
    );
    const shut = Math.max(blink, drowsy, this.shaking > 0.1 ? 1 : 0);
    const chew = this.munch * (0.5 + 0.5 * Math.sin(time * 13));
    const cry = Math.sin((this.meowing / this.cry) * Math.PI);
    this.face.set(
      shut,
      Math.max(chew * 0.6, cry, this.daze * 0.7),
      this.look * 0.25,
      Math.sin(time * 9) * 0.05 +
        Math.sin(this.stride * TAU) * 0.3 * clamp01(this.speed / 4),
    );
  }

  /** The tail follows the cat about: each bone is a little late behind the
   *  one before, so a turn runs down it like a wave. */
  private poseTail(p: Pose, dt: number): void {
    const {bones} = this.skeleton;
    const lazy = 1 - 0.55 * smooth(2, 6, this.speed);
    const wrap = this.sit * (1 - this.air) * 0.3;
    let lead = -this.lean * 0.028;
    for (let i = 0; i < TAIL_BONES; i++) {
      this.swish[i] += (lead - this.swish[i]) * (1 - Math.exp(-(16 - i) * dt));
      lead = this.swish[i];
      const wave = Math.sin(this.time * 2.3 - i * 0.55) * (0.035 + i * 0.012);
      const bone = bones[`tail${i}`];
      const pitch = i === 0 ? p.tail : p.curl + this.hook(i, p);
      bone.rotation.set(pitch, this.swish[i] + wave * lazy + wrap, 0);
      // A fright makes a bottle-brush of it.
      const puff = 1 + (i === 0 ? this.daze * 0.75 : 0);
      bone.scale.set(puff, puff, 1);
    }
  }

  /** The bend that makes it a question mark: up from the root, then over. */
  private hook(i: number, p: Pose): number {
    const upright = smooth(0.5, 0.9, p.tail) * (1 - this.sit);
    return upright * (i < 4 ? 0.1 : -0.2);
  }
}
