import * as THREE from "three";
import {HORSES, WINGS} from "../config";
import {Breed, Made, Move, breeds} from "./breeds";
import {Coat, coated} from "./coat";
import type {Fidgets} from "./fidgets";
import {Wings, horn} from "./wings";

// One horse, and how it moves. Each way of going was worked out beforehand, in
// models/horse_gaits.py, from where its feet have to be. Here they are mixed:
// as it goes faster a walk turns into a trot, and that into a canter and a
// gallop. On top of that it looks about, swishes its tail and breathes.

const {clamp, lerp, smoothstep} = THREE.MathUtils;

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
  /** How far over to its left it leans, in a corner, radians. */
  lean: number;
  /** The slope it is stood on, nose up, radians. */
  slope: number;
  /** Flying, if it has wings; and with somebody up: 0 to 1. */
  fly?: number;
  ridden?: number;
  /** In a race or over the jumps, with its wings put away: 0 to 1. */
  folds?: number;
  /** Diving, with its wings folded: 0 to 1. */
  stoop?: number;
  /** Over on its side along a wall: see `wall` in Doing. */
  wall?: number;
  /** Going straight up, nose to the sky: 0 to 1. */
  soar?: number;
  /** What it is doing to pass the time, with somebody sat on it. */
  fidgets?: Fidgets;
}

/** Everything there is to have once the model has come. */
interface Body {
  made: Made;
  bones: ReadonlyArray<THREE.Bone>;
  /** How far each joint is turned, and then how far up it all is, and over. */
  turns: Float32Array;
  joint(name: string): THREE.Bone;
}

export class Horse {
  /** There is nothing in it until the model has come. */
  readonly mesh = new THREE.Group();
  private body: Body | null = null;
  private wings: Wings | null = null;
  private stride = Math.random();
  private time = Math.random() * 100;
  /** Set each time a hoof comes down. */
  onHoof: (() => void) | null = null;
  /** How big it is, next to a riding horse. */
  readonly size: number;

  constructor(
    coat: Coat,
    private readonly scale: number,
    breed: Breed = "horse",
    town = true,
  ) {
    // Before the model is here to say so.
    this.size = scale * (breed === "horse" ? 1 : 0.7);
    this.mesh.scale.setScalar(scale);
    void breeds().then(
      all => {
        this.fill(all[breed], coated(coat, town));
        if (coat.magic) {
          this.enchant(all[breed], town);
        }
      },
      // Then there are none to be seen, and the rest is as it was.
      () => {},
    );
  }

  private fill(made: Made, material: THREE.Material): void {
    const bones = made.joints.map(({at}) => {
      const bone = new THREE.Bone();
      bone.position.copy(at);
      return bone;
    });
    made.joints.forEach(({on}, k) => {
      if (on >= 0) {
        bones[on].add(bones[k]);
      }
    });
    // The skeleton goes by where they are now.
    bones[0].updateMatrixWorld(true);
    const skin = new THREE.SkinnedMesh(made.shape, material);
    skin.add(bones[0]);
    skin.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
    // Worked out from every corner otherwise.
    skin.boundingSphere = made.shape.boundingSphere!.clone();
    skin.receiveShadow = true;
    this.mesh.add(skin);
    const named = new Map(made.joints.map(({name}, k) => [name, bones[k]]));
    this.body = {
      made,
      bones,
      turns: new Float32Array(bones.length + 2),
      joint: name => named.get(name)!,
    };
  }

  /** Gives it a horn and a pair of wings. */
  private enchant(made: Made, town: boolean): void {
    const {bones, joint} = this.body!;
    this.wings = new Wings(made.shape, made.joints[0].at, town);
    bones[0].add(this.wings.group);
    const one = horn(town);
    // From where its head is on the model, down through its neck.
    one.position.set(...WINGS.horn.at);
    for (let b: THREE.Object3D | null = joint("head"); b; b = b.parent) {
      const k = bones.indexOf(b as THREE.Bone);
      if (k >= 0) {
        one.position.sub(made.joints[k].at);
      }
    }
    one.rotation.x = WINGS.horn.leans;
    joint("head").add(one);
  }

  /** So many times bigger than it really is. */
  grow(by: number): void {
    this.mesh.scale.setScalar(this.scale * by);
  }

  /** Where somebody sits on it, and how far it is tipped up, as it now is. */
  seat(out: THREE.Vector3): number {
    this.mesh.updateMatrixWorld(true);
    if (!this.body) {
      this.mesh.localToWorld(out.set(0, 1.35, 0.12));
      return 0;
    }
    const {made, bones} = this.body;
    const [high, along] = made.seat;
    const {at} = made.joints[0];
    out.set(0, high - HORSES.sinks - at.y, along - at.z);
    bones[0].localToWorld(out);
    return bones[0].rotation.x;
  }

  /** Adds so much of a way of moving, so far through it. */
  private add(move: Move, share: number, at: number, round: boolean): void {
    if (share < 0.001) {
      return;
    }
    const {turns} = this.body!;
    const n = turns.length;
    const k = Math.floor(at);
    const t = at - k;
    const last = move.frames - 1;
    const a = (round ? k % move.frames : Math.min(k, last)) * n;
    const b = (round ? (k + 1) % move.frames : Math.min(k + 1, last)) * n;
    for (let i = 0; i < n; i++) {
      turns[i] += share * lerp(move.turns[a + i], move.turns[b + i], t);
    }
  }

  pose(going: Going, dt: number): void {
    this.time += dt;
    if (!this.body) {
      return;
    }
    const {speed, swim, graze, look, climb, slope} = going;
    const {fly = 0, stoop = 0, soar = 0} = going;
    const air = Math.max(going.air, fly);
    const {bones, joint, made, turns} = this.body;
    const {moves} = made;
    const {time, scale} = this;

    // A small one is trotting while a big one still walks.
    const quick = Math.sqrt((moves.walk.stride / 1.52) * scale);
    const past = HORSES.gaits.map(([at, by]) =>
      smoothstep(speed / quick, at - by, at + by),
    );
    const [trot, canter, gallop] = past;
    const gaits: ReadonlyArray<readonly [Move, number]> = [
      [moves.walk, 1 - trot],
      [moves.trot, trot * (1 - canter)],
      [moves.canter, trot * canter * (1 - gallop)],
      [moves.gallop, trot * canter * gallop],
    ];
    // Only just moving, it takes small steps.
    const steps = smoothstep(speed / quick, 0, 1.1);
    let long = 0;
    let main = gaits[0];
    for (const g of gaits) {
      long += g[0].stride * g[1] * scale;
      main = g[1] > main[1] ? g : main;
    }
    long *= lerp(0.45, 1, steps);
    long = Math.max(long, (speed * quick) / HORSES.strides);
    const was = this.stride;
    // In the air it canters slowly, however fast it is going.
    this.stride += lerp(
      (speed / long) * dt * (1 - swim) + swim * 0.85 * dt,
      0.8 * dt,
      fly,
    );
    const {stride} = this;
    if (speed > 0.4 && air < 0.5 && swim < 0.5) {
      if (
        main[0].lands.some(u => Math.floor(stride - u) > Math.floor(was - u))
      ) {
        this.onHoof?.();
      }
    }

    turns.fill(0);
    const land = (1 - air) * (1 - swim);
    const still = land * (1 - steps);
    const u = stride - Math.floor(stride);
    for (const [move, share] of gaits) {
      this.add(move, share * steps * land, u * move.frames, true);
    }
    this.add(moves.swim, swim * (1 - air), u * moves.swim.frames, true);
    // Up at the start of a jump, level at the top, and then down.
    const over =
      lerp(clamp(0.5 - climb / 8.5, 0, 1), 0.42, fly) * (moves.jump.frames - 1);
    this.add(moves.jump, air * (1 - 0.6 * fly), over, false);
    this.add(moves.canter, 0.6 * fly, u * moves.canter.frames, true);
    this.add(moves.graze, still * graze, 0, false);
    // One hind foot is rested now and then.
    const lazy = Math.sin(time * 0.21) * (1 - graze) * still;
    this.add(moves.restL, smoothstep(lazy, 0.5, 0.75), 0, false);
    this.add(moves.restR, smoothstep(-lazy, 0.5, 0.75), 0, false);
    const n = bones.length;
    for (let k = 0; k < n; k++) {
      bones[k].rotation.set(turns[k], 0, 0);
    }

    const [root] = bones;
    root.position.y = made.joints[0].at.y + turns[n];
    root.position.z = made.joints[0].at.z;
    root.rotation.z = turns[n + 1];
    const tips = lerp(0.085, 0.028, fly);
    root.rotation.x +=
      -slope * land -
      lerp(
        lerp(clamp(climb * tips, -0.5, 0.5) * air, WINGS.soar.tips, soar),
        -WINGS.dive.tips,
        stoop,
      );
    this.wings?.pose(going, dt);
    root.position.y += this.wings?.bob ?? 0;

    const breath = Math.sin(time * 1.3) * still;
    // Tearing at the grass, a mouthful at a time.
    const bite = graze * Math.sin(time * 5) * Math.max(0, Math.sin(time * 0.9));
    joint("neck1").rotation.x += 0.012 * breath + slope * graze * still;
    joint("head").rotation.x += 0.07 * bite;
    for (const [name, share] of [
      ["neck1", 0.3],
      ["neck2", 0.27],
      ["neck3", 0.18],
      ["head", 0.3],
    ] as const) {
      joint(name).rotation.y = look * share * (1 - 0.7 * graze);
    }
    joint("head").rotation.z = 0.12 * look;

    const {fidgets} = going;
    const at = fidgets && fidgets.part < 1 ? fidgets.part : null;
    const much = fidgets && at !== null ? fidgets.much * still : 0;
    let swish = 0;
    if (fidgets && at !== null && much > 0.001) {
      if (fidgets.kind === "swish") {
        swish = much * Math.sin(Math.PI * at) ** 0.6;
      } else if (fidgets.kind === "stamp") {
        this.stamp(at, much, fidgets.side);
      } else if (fidgets.kind === "neigh") {
        this.neigh(at, much);
      } else {
        this.rear(at, much);
      }
    }

    // Its ears turn to whatever there is to hear, and lie back at a gallop.
    const fast = trot * canter * land;
    for (const [name, s] of [
      ["earL", 1],
      ["earR", -1],
    ] as const) {
      const ear = joint(name);
      const listen = Math.sin(time * 0.43 + s * 1.9);
      const flick = Math.max(0, Math.sin(time * 1.1 + s * 2.3)) ** 24;
      ear.rotation.set(
        -0.45 * gallop * fast - 0.25 * swim,
        (1 - fast) *
          s *
          (0.55 * smoothstep(listen, 0.3, 0.7) +
            0.5 * flick * Math.sin(time * 27)),
        -0.1 * s * gallop,
      );
    }

    // The tail streams out behind, or swishes at flies.
    const stream =
      (0.12 * trot + 0.3 * canter + 0.32 * gallop) * land +
      0.5 * air +
      0.75 * swim;
    const flies = Math.max(0, Math.sin(time * 0.7)) ** 6 * still;
    const bounce = 0.13 * trot * land;
    const beat = Math.PI * 2 * (canter > 0.5 ? 1 : 2);
    for (let k = 1; k <= 4; k++) {
      const tail = joint(`tail${k}`);
      const late = k * 0.85;
      tail.rotation.set(
        stream * (k === 1 ? 1.05 : k === 2 ? 0.45 : -0.12) +
          bounce * (0.5 + k * 0.2) * Math.sin(stride * beat - late) -
          (k === 1 ? turns[1] : 0),
        0,
        flies * (0.18 + k * 0.1) * Math.sin(time * 5.5 - late) +
          swish * (0.34 + k * 0.13) * Math.sin(time * 7.5 - late) +
          steps * land * 0.05 * Math.sin(stride * Math.PI * 2 - late) +
          0.02 * Math.sin(time * 0.9 - late),
      );
    }
  }

  /** A front foot picked up and put down hard, twice. */
  private stamp(at: number, much: number, side: "L" | "R"): void {
    const {joint} = this.body!;
    const lift = (from: number, to: number): number => {
      const t = clamp((at - from) / (to - from), 0, 1);
      // Up slowly, and down all at once.
      return smoothstep(t, 0, 0.6) * (1 - smoothstep(t, 0.78, 1));
    };
    const up = much * (lift(0, 0.42) + lift(0.48, 0.9));
    joint(`shoulder${side}`).rotation.x -= 0.22 * up;
    joint(`elbow${side}`).rotation.x -= 0.62 * up;
    joint(`knee${side}`).rotation.x += 1.35 * up;
    joint(`fetlock${side}`).rotation.x += 0.7 * up;
    joint("neck1").rotation.x += 0.08 * up;
  }

  /** Its head up, and shaking with it. */
  private neigh(at: number, much: number): void {
    const {joint} = this.body!;
    const up = much * smoothstep(at, 0, 0.16) * (1 - smoothstep(at, 0.75, 1));
    joint("neck1").rotation.x -= 0.2 * up;
    joint("neck2").rotation.x -= 0.12 * up;
    joint("head").rotation.x -= up * (0.3 + 0.045 * Math.sin(this.time * 46));
  }

  /** Up on its hind legs, pawing the air, and down again. */
  private rear(at: number, much: number): void {
    const {bones, joint} = this.body!;
    const {rears, paws} = HORSES.fidgets;
    // It sinks back on to its hocks before it goes up.
    const up =
      much *
      smoothstep(at, 0.08, 0.34) *
      (1 - smoothstep(at, 0.64, 0.88) ** 1.4);
    const [y, z, turned] = this.toe();
    const turn = (name: string, by: number): void => {
      joint(name).rotation.x += by * up;
    };
    bones[0].rotation.x -= rears * 0.86 * up;
    turn("croup", -rears * 0.14);
    for (const [s, late] of [
      ["L", 0],
      ["R", 2.4],
    ] as const) {
      // The hind legs stay under it, bent.
      turn(`hip${s}`, rears - 0.42);
      turn(`stifle${s}`, 0.5);
      turn(`hock${s}`, -0.36);
      const paw = Math.sin(this.time * paws + late);
      turn(`shoulder${s}`, -0.25 - 0.12 * paw);
      turn(`elbow${s}`, -0.45 - 0.3 * paw);
      turn(`knee${s}`, 1.35 + 0.35 * paw);
      turn(`fetlock${s}`, 0.7);
    }
    turn("neck1", 0.24);
    turn("neck2", 0.12);
    turn("head", 0.34);
    // And its hind feet are flat, just where they were.
    const [, , now] = this.toe();
    joint("pasternL").rotation.x += turned - now;
    joint("pasternR").rotation.x += turned - now;
    const [ny, nz] = this.toe();
    bones[0].position.y += y - ny;
    bones[0].position.z = z - nz;
  }

  /** Where its left hind toe is: how high, how far forward, and how far it is
   *  turned. */
  private toe(): [number, number, number] {
    const {joint, bones} = this.body!;
    let y = bones[0].position.y;
    let z = bones[0].position.z;
    let turn = bones[0].rotation.x;
    for (const name of [
      "croup",
      "hipL",
      "stifleL",
      "hockL",
      "pasternL",
      "toeL",
    ]) {
      const {position, rotation} = joint(name);
      y += position.y * Math.cos(turn) - position.z * Math.sin(turn);
      z += position.y * Math.sin(turn) + position.z * Math.cos(turn);
      turn += rotation.x;
    }
    return [y, z, turn];
  }
}
