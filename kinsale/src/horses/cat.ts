import * as THREE from "three";
import {CAT, CUDDLE} from "../config";
import {dress} from "../render/lit";
import {catShape} from "./catShape";
import {shadowPicture} from "./herd";

// The stable cat. Most of the time it is stretched out asleep on its hay in the
// sun. Now and then it gets up, goes for a stroll about the yard, sits and
// looks at things, and comes back to bed. It looks at whoever comes up to it,
// and says so.

/** How it holds itself: turns about each joint, radians. */
interface Pose {
  /** Over on to its side; nose down; and how high the middle of it is. */
  roll: number;
  pitch: number;
  high: number;
  nod: number;
  look: number;
  /** Front and hind legs, at the top and at the knee, back being more than
   *  nothing; and how much further forward one of each pair is. */
  front: number;
  knee: number;
  hind: number;
  hock: number;
  apart: number;
  /** The tail: up or down where it starts, at each joint, and to one side. */
  tail: number;
  curl: number;
  sweep: number;
}

/** Whoever it might come to. */
export interface Guest {
  feet: THREE.Vector3;
  yaw: number;
  /** Standing still; and sat down for it, with their lap just there. */
  still: boolean;
  sat: boolean;
  lap: THREE.Vector3;
}

type Way = Generator<
  void,
  ReadonlyArray<{readonly x: number; readonly z: number}> | null
>;

type Does = "walk" | "sit" | "sleep" | "rub" | "lap";

const POSES: Record<Does, Pose> = {
  walk: {
    ...{roll: 0, pitch: 0, high: 0.222, nod: 0, look: 0},
    ...{front: 0.05, knee: 0, hind: -0.2, hock: 0.35, apart: 0},
    ...{tail: 0.75, curl: 0.12, sweep: 0},
  },
  sit: {
    ...{roll: 0, pitch: -0.58, high: 0.155, nod: 0.52, look: 0},
    ...{front: 0.55, knee: 0.03, hind: -0.75, hock: 1.75, apart: 0},
    ...{tail: -0.75, curl: 0.05, sweep: 0.42},
  },
  sleep: {
    ...{roll: 1.5, pitch: 0, high: 0.084, nod: -0.3, look: 0},
    ...{front: -0.75, knee: 0.55, hind: 0.42, hock: 0.12, apart: 0.34},
    ...{tail: 0.15, curl: 0.06, sweep: 0.12},
  },
  // Leaning on them, with its tail straight up.
  rub: {
    ...{roll: 0.24, pitch: 0, high: 0.215, nod: 0.12, look: -0.5},
    ...{front: 0.05, knee: 0, hind: -0.2, hock: 0.35, apart: 0},
    ...{tail: 1.25, curl: -0.04, sweep: -0.12},
  },
  // All its feet tucked in under it.
  lap: {
    ...{roll: 0, pitch: 0, high: 0.088, nod: 0.12, look: 0.35},
    ...{front: -1.45, knee: 0.1, hind: -1.35, hock: 2.5, apart: 0},
    ...{tail: 0.05, curl: 0.02, sweep: 0.42},
  },
};

const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Cat {
  readonly mesh = new THREE.Group();
  /** Told when it miaows. */
  onMiaow: () => void = () => {};
  /** Where its name goes, while somebody is beside it; asleep or not. */
  tag: THREE.Vector3 | null = null;
  private readonly over = new THREE.Vector3();
  private readonly trunk = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly shadow: THREE.Mesh;
  private readonly open: THREE.Mesh;
  private readonly shut: THREE.Mesh;
  private readonly legs: Array<{
    upper: THREE.Group;
    lower: THREE.Group;
    hind: boolean;
    left: boolean;
  }> = [];
  private readonly tail: Array<THREE.Group> = [];
  private readonly pose: Pose = {...POSES.sleep};
  private doing: Does = "sleep";
  private readonly at = new THREE.Vector3(CAT.bed.at[0], 1000, CAT.bed.at[1]);
  private yaw: number = CAT.bed.yaw;
  private to: readonly [number, number] | null = null;
  private wait: number = CAT.sleeps[0];
  /** How many more places it goes before bed. */
  private left = 0;
  private stride = 0;
  private time = 0;
  private quiet = 0;

  /** What it is about with whoever is there; how long they have stood still;
   *  its way to them; how far round them it is; and how far up or down it has
   *  climbed, and from where. */
  private about: "come" | "rub" | "lap" | "down" | null = null;
  private stood = 0;
  private search: Way | null = null;
  private path: Array<{readonly x: number; readonly z: number}> = [];
  private round = 0;
  private climbed = 0;
  private readonly from = new THREE.Vector3();
  /** How loudly it is purring, from 0 to 1. */
  purrs = 0;

  /** It is at their legs, and would get up on their lap. */
  get rubs(): boolean {
    return this.about === "rub";
  }

  constructor(
    private readonly floor: (x: number, z: number, y: number) => number,
    private readonly way: (from: THREE.Vector3, x: number, z: number) => Way,
  ) {
    const fur = dress(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        defines: {NO_FIGURE: ""},
      }),
    );
    const mesh = (g: THREE.BufferGeometry): THREE.Mesh => {
      const m = new THREE.Mesh(g, fur);
      m.receiveShadow = true;
      return m;
    };
    this.trunk.add(mesh(catShape.body()), this.head);
    this.head.position.set(0, 0.092, 0.285);
    this.open = mesh(catShape.eyes(true));
    this.shut = mesh(catShape.eyes(false));
    this.head.add(mesh(catShape.head()), this.open, this.shut);
    for (const hind of [false, true]) {
      const {top, at} = CAT.legs[hind ? "hind" : "front"];
      const shapes = [catShape.leg(hind, false), catShape.leg(hind, true)];
      for (const s of [-1, 1]) {
        const upper = new THREE.Group();
        const lower = new THREE.Group();
        upper.position.set(at[0] * s, at[1], at[2]);
        lower.position.y = -top;
        upper.add(mesh(shapes[0]), lower);
        lower.add(mesh(shapes[1]));
        this.trunk.add(upper);
        this.legs.push({upper, lower, hind, left: s > 0});
      }
    }
    let on: THREE.Group = this.trunk;
    for (let k = 0; k < CAT.tail.joints; k++) {
      const joint = new THREE.Group();
      joint.position.set(0, k ? 0 : 0.035, k ? -CAT.tail.long : -0.215);
      joint.add(mesh(catShape.brush(k)));
      on.add(joint);
      this.tail.push(joint);
      on = joint;
    }
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.72).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    this.shadow.renderOrder = 1;
    this.shadow.position.y = 0.012;
    this.mesh.add(this.trunk, this.shadow);
    this.mesh.scale.setScalar(CAT.size);
  }

  /** Where the ground, or its hay, is under it. */
  private ground(): number {
    const {at, wide, high} = CAT.bed;
    const far = Math.hypot(this.at.x - at[0], this.at.z - at[1]) / wide;
    return (
      this.floor(this.at.x, this.at.z, this.at.y) +
      high * Math.max(0, 1 - far ** 2)
    );
  }

  /** Whether it has somebody to see to, and how fast it went for them. */
  private tend(guest: Guest, far: number, dt: number): number | null {
    const C = CUDDLE;
    const {at, from} = this;
    const {feet} = guest;
    if (guest.sat && this.about !== "lap") {
      this.about = "lap";
      this.climbed = 0;
      from.copy(at);
    } else if (!guest.sat && this.about === "lap") {
      this.about = "down";
      this.climbed = 0;
      from.copy(at);
    }
    if (this.about === "lap" || this.about === "down") {
      const up = this.about === "lap";
      this.climbed = Math.min(1, this.climbed + dt / C.climbs);
      const k = THREE.MathUtils.smoothstep(this.climbed, 0, 1);
      // Its head to their left; and down again, it is off in front of them.
      const across = guest.yaw + Math.PI * 1.5;
      if (up) {
        at.lerpVectors(from, guest.lap, k);
      } else {
        const x = from.x - Math.sin(guest.yaw) * 0.45;
        const z = from.z - Math.cos(guest.yaw) * 0.45;
        at.set(x, this.floor(x, z, feet.y), z).lerpVectors(from, at.clone(), k);
      }
      at.y += C.jumps * Math.sin(Math.PI * k);
      this.yaw += turnTo(this.yaw, across) * (1 - Math.exp(-7 * dt));
      this.doing = up && k > 0.5 ? "lap" : "walk";
      if (!up && this.climbed === 1) {
        this.leave();
      }
      return 0;
    }
    const near =
      Math.hypot(feet.x - CAT.bed.at[0], feet.z - CAT.bed.at[1]) < C.within;
    this.stood =
      guest.still && near ? this.stood + dt : Math.min(this.stood, 0);
    if (this.stood <= 0 && this.about) {
      this.leave();
    }
    if (this.stood > C.after && !this.about) {
      this.about = "come";
      this.to = null;
      this.path = [];
      this.search = far > 1.2 ? this.way(at, feet.x, feet.z) : null;
    }
    if (this.about === "come") {
      return this.come(feet, far, dt);
    }
    if (this.about === "rub") {
      // Round and round, in close and then out a bit.
      this.round += (C.rubs / C.round) * dt;
      const a = this.round;
      const r = C.round + C.weaves * Math.sin(a * 2.3);
      const ease = 1 - Math.exp(-5 * dt);
      at.x += (feet.x + Math.cos(a) * r - at.x) * ease;
      at.z += (feet.z + Math.sin(a) * r - at.z) * ease;
      this.yaw += turnTo(this.yaw, -a) * ease;
      this.doing = "rub";
      return C.rubs;
    }
    return null;
  }

  /** On its way to them, round whatever is between. */
  private come(feet: THREE.Vector3, far: number, dt: number): number {
    const C = CUDDLE;
    const {at} = this;
    if (this.search) {
      const until = performance.now() + C.slice;
      let step = this.search.next();
      while (!step.done && performance.now() < until) {
        step = this.search.next();
      }
      if (!step.done) {
        return 0;
      }
      this.search = null;
      if (!step.value) {
        this.leave();
        this.stood = -C.again;
        return 0;
      }
      this.path = step.value.slice(1);
    }
    if (far < C.round + 0.12) {
      this.about = "rub";
      this.round = Math.atan2(at.z - feet.z, at.x - feet.x);
      return 0;
    }
    if (far < 1) {
      this.path = [];
    }
    const next = this.path[0] ?? feet;
    const dx = next.x - at.x;
    const dz = next.z - at.z;
    const off = Math.hypot(dx, dz) || 1;
    if (off < 0.25 && this.path.length > 0) {
      this.path.shift();
    }
    const turn = turnTo(this.yaw, Math.atan2(dx, dz));
    this.yaw += turn * (1 - Math.exp(-7 * dt));
    const speed = C.comes * Math.max(0, Math.cos(turn));
    const by = Math.min(off, speed * dt) / off;
    at.x += dx * by;
    at.z += dz * by;
    this.doing = "walk";
    return speed;
  }

  /** Sits where it is, and is its own cat again. */
  private leave(): void {
    this.about = this.search = this.to = null;
    this.stood = Math.min(this.stood, 0);
    this.doing = "sit";
    this.left = 0;
    this.wait = CAT.sits[0];
  }

  update(guest: Guest, dt: number): void {
    const person = guest.feet;
    const far = Math.hypot(person.x - this.at.x, person.z - this.at.z);
    this.mesh.visible = far < CAT.seenFrom;
    this.tag = null;
    if (!this.mesh.visible) {
      this.purrs = 0;
      return;
    }
    this.time += dt;
    this.quiet -= dt;
    this.wait -= dt;
    const tended = this.tend(guest, far, dt);
    const busy = tended !== null;
    const loud = this.about === "lap" ? 1 : this.about === "rub" ? 0.5 : 0;
    this.purrs += (loud - this.purrs) * (1 - Math.exp(-2 * dt));
    if (this.purrs < 0.01 && loud === 0) {
      this.purrs = 0;
    }
    const met = !busy && far < CAT.meets && this.doing !== "sleep";
    if (met && this.quiet < 0) {
      this.quiet = CAT.miaows;
      this.onMiaow();
    }
    let speed = tended ?? 0;
    if (busy) {
      // It has better things to do.
    } else if (this.to) {
      const dx = this.to[0] - this.at.x;
      const dz = this.to[1] - this.at.z;
      const off = Math.hypot(dx, dz);
      const turn = turnTo(this.yaw, Math.atan2(dx, dz));
      // It stops for whoever is there.
      if (met) {
        this.doing = "sit";
      } else if (off < 0.06) {
        this.arrive();
      } else {
        this.doing = "walk";
        this.yaw += turn * (1 - Math.exp(-4 * dt));
        speed = CAT.walks * Math.max(0, Math.cos(turn));
        const by = Math.min(off, speed * dt) / off;
        this.at.x += dx * by;
        this.at.z += dz * by;
      }
    } else if (this.wait < 0) {
      this.setOff();
    }
    this.stride += (speed / CAT.stride) * Math.PI * 2 * dt;
    // In the air on the way up, and on a lap, that is where it is.
    const held = this.about === "lap" || this.about === "down";
    if (!held) {
      this.at.y = this.ground();
    }
    this.shadow.visible = !held;
    this.mesh.position.copy(this.at);
    // Not for somebody going by high over it.
    if (
      !held &&
      far < CAT.meets &&
      Math.abs(person.y - this.at.y) < CAT.meets
    ) {
      this.tag = this.over.copy(this.at);
      this.tag.y += CAT.tag;
    }
    if (this.doing === "sleep") {
      this.yaw += turnTo(this.yaw, CAT.bed.yaw) * (1 - Math.exp(-3 * dt));
    }
    this.mesh.rotation.y = this.yaw;
    this.settle(person, met, speed > 0, dt);
  }

  private setOff(): void {
    if (this.doing === "sleep") {
      this.left = 2 + Math.floor(Math.random() * 3);
    }
    if (this.left-- > 0) {
      const others = CAT.haunts.filter(
        ([x, z]) => Math.hypot(x - this.at.x, z - this.at.z) > 1,
      );
      this.to = others[Math.floor(Math.random() * others.length)];
    } else {
      this.to = CAT.bed.at;
    }
  }

  private arrive(): void {
    const home = this.to === CAT.bed.at;
    this.to = null;
    this.doing = home ? "sleep" : "sit";
    const [least, most] = home ? CAT.sleeps : CAT.sits;
    this.wait = least + Math.random() * (most - least);
  }

  /** Moves it on towards how it means to be. */
  private settle(
    person: THREE.Vector3,
    met: boolean,
    going: boolean,
    dt: number,
  ): void {
    const {pose, time} = this;
    const want = {...POSES[this.doing]};
    const asleep = this.doing === "sleep" || this.doing === "lap";
    if (this.doing === "rub") {
      // Its cheek, and then its side.
      want.nod += 0.16 * Math.sin(time * 2.1);
      want.roll += 0.06 * Math.sin(time * 1.3);
    } else if (this.doing === "lap") {
      want.nod += 0.09 * Math.sin(time * 1.1);
      want.look += 0.15 * Math.sin(time * 0.6);
    }
    if (met) {
      const way = Math.atan2(person.x - this.at.x, person.z - this.at.z);
      want.look = THREE.MathUtils.clamp(turnTo(this.yaw, way), -1.2, 1.2);
      want.nod -= 0.3;
    } else if (this.doing === "sit") {
      want.look = 0.8 * Math.sin(time * 0.37) * Math.sin(time * 0.23 + 1);
    }
    const ease = 1 - Math.exp(-(asleep ? 3 : 5) * dt);
    for (const k of Object.keys(pose) as Array<keyof Pose>) {
      pose[k] += (want[k] - pose[k]) * ease;
    }
    const breath = Math.sin(time * (asleep ? 1.7 : 2.6));
    this.trunk.position.y = pose.high;
    this.trunk.rotation.set(pose.pitch, 0, pose.roll);
    this.trunk.scale.set(1 + 0.018 * breath, 1 + 0.018 * breath, 1);
    this.head.rotation.set(pose.nod, pose.look, 0, "YXZ");
    // A blink, every few seconds.
    const blinks = Math.sin(time * 1.1) * Math.sin(time * 0.47) > 0.93;
    this.shut.visible = asleep || blinks;
    this.open.visible = !this.shut.visible;
    const walks = going ? 1 : 0;
    for (const {upper, lower, hind, left} of this.legs) {
      const a = this.stride + (left === hind ? 0 : Math.PI);
      const swing = walks * Math.sin(a);
      const lift = walks * Math.max(0, Math.cos(a));
      const side = left ? pose.apart : -pose.apart;
      upper.rotation.x =
        (hind ? pose.hind - side * 0.6 : pose.front + side) - 0.42 * swing;
      lower.rotation.x = (hind ? pose.hock : pose.knee) + 0.75 * lift;
    }
    this.tail.forEach((joint, k) => {
      const late = k * 0.7;
      const flick =
        (asleep ? 0.05 : 0.14) * Math.sin(time * (asleep ? 0.8 : 1.6) - late);
      joint.rotation.set(
        k ? pose.curl : pose.tail,
        pose.sweep * (k ? 1 : 0.4) + flick,
        0,
      );
    });
  }
}
