import * as THREE from "three";
import {CAT} from "../config";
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

const POSES: Record<"walk" | "sit" | "sleep", Pose> = {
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
};

const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Cat {
  readonly mesh = new THREE.Group();
  /** Told when it miaows. */
  onMiaow: () => void = () => {};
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
  private doing: "walk" | "sit" | "sleep" = "sleep";
  private readonly at = new THREE.Vector3(CAT.bed.at[0], 0, CAT.bed.at[1]);
  private yaw: number = CAT.bed.yaw;
  private to: readonly [number, number] | null = null;
  private wait: number = CAT.sleeps[0];
  /** How many more places it goes before bed. */
  private left = 0;
  private stride = 0;
  private time = 0;
  private quiet = 0;

  constructor(private readonly floor: (x: number, z: number) => number) {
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
    return this.floor(this.at.x, this.at.z) + high * Math.max(0, 1 - far ** 2);
  }

  update(person: THREE.Vector3, dt: number): void {
    const far = Math.hypot(person.x - this.at.x, person.z - this.at.z);
    this.mesh.visible = far < CAT.seenFrom;
    if (!this.mesh.visible) {
      return;
    }
    this.time += dt;
    this.quiet -= dt;
    this.wait -= dt;
    const met = far < CAT.meets && this.doing !== "sleep";
    if (met && this.quiet < 0) {
      this.quiet = CAT.miaows;
      this.onMiaow();
    }
    let speed = 0;
    if (this.to) {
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
    this.at.y = this.ground();
    this.mesh.position.copy(this.at);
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
    const asleep = this.doing === "sleep";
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
