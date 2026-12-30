import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import biscuitUrl from "../assets/biscuit.glb";
import {CAT, CUDDLE} from "../config";
import {dress, type Dressing} from "../render/lit";
import {shadowPicture} from "./herd";

// Biscuit, the ginger cat at the stables, as models/biscuit.py made him. Most of
// the time he is stretched out or curled up asleep on his hay in the sun. Now
// and then he gets up, goes for a stroll about the yard, sits or lies looking at
// things, and comes back to bed. He looks at whoever comes up to him, and says
// so.

/** Whoever he might come to. */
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

/** How he holds himself, out of the model: how high his middle is, and how far
 *  each joint is turned about each way, radians. */
interface Pose {
  high: number;
  turns: Record<string, [number, number, number]>;
}

type Doing = "walk" | "sit" | "lie" | "sleep" | "curl" | "rub" | "lap";

interface Written {
  poses: Record<Doing, Pose>;
  /** How much of the list of corners is not fur. */
  solid: number;
  /** What an eyelid turns about, how far it is to shut, and how much of that
   *  he has it down when he is awake. */
  lid: {about: [number, number, number]; shut: number; drowsy: number};
}

/** Him, once he has been fetched. */
interface Body {
  written: Written;
  bones: Map<string, THREE.Bone>;
  /** How far each joint is turned now, before he breathes or looks round. */
  turns: Map<string, THREE.Vector3>;
  coat: THREE.BufferGeometry;
  high: number;
  lids: number;
}

const NONE: [number, number, number] = [0, 0, 0];

const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The back of a hair is lit as its front is, and light gets in among them, so
 *  no part of him is as dark underneath as something solid would be. */
export const COAT: Dressing = {
  bend: `normal = normalize(mix(
    normal * faceDirection,
    (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz,
    ${CAT.coat.soft.toFixed(2)}
  ));`,
  after: `reflectedLight.indirectDiffuse *= ${CAT.coat.glows.toFixed(2)};`,
};

/** How much of the list of corners is one tuft. */
const CARD = 12;

export class Cat {
  readonly mesh = new THREE.Group();
  /** Told when he miaows. */
  onMiaow: () => void = () => {};
  /** Where his name goes, while somebody is beside it; asleep or not. */
  tag: THREE.Vector3 | null = null;
  private readonly over = new THREE.Vector3();
  private readonly shadow: THREE.Mesh;
  private body: Body | null = null;
  private doing: Doing = "sleep";
  private readonly at = new THREE.Vector3(CAT.bed.at[0], 1000, CAT.bed.at[1]);
  private yaw: number = CAT.bed.yaw;
  private to: readonly [number, number] | null = null;
  private wait: number = CAT.sleeps[0];
  /** How many more places he goes before bed. */
  private left = 0;
  private stride = 0;
  private time = 0;
  private quiet = 0;
  private look = 0;
  private up = 0;
  private walking = 0;
  private readonly axis = new THREE.Vector3();

  /** What he is about with whoever is there; how long they have stood still;
   *  his way to them; how far round them he is; and how far up or down he has
   *  climbed, and from where. */
  private about: "come" | "rub" | "lap" | "down" | null = null;
  private stood = 0;
  private search: Way | null = null;
  private path: Array<{readonly x: number; readonly z: number}> = [];
  private round = 0;
  private climbed = 0;
  private readonly from = new THREE.Vector3();
  /** How loudly he is purring, from 0 to 1. */
  purrs = 0;

  /** He is at their legs, and would get up on their lap. */
  get rubs(): boolean {
    return this.about === "rub";
  }

  /** `fur` is how much of his coat this device can draw, up to 1. */
  constructor(
    private readonly floor: (x: number, z: number, y: number) => number,
    private readonly way: (from: THREE.Vector3, x: number, z: number) => Way,
    private readonly fur: number,
  ) {
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.72).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    this.shadow.renderOrder = 1;
    this.shadow.position.y = 0.012;
    this.mesh.add(this.shadow);
    this.mesh.scale.setScalar(CAT.size);
    this.fetch().catch((e: unknown) => console.warn("No Biscuit:", e));
  }

  private async fetch(): Promise<void> {
    const {scene} = await new GLTFLoader().loadAsync(biscuitUrl);
    const written = scene.userData as Written;
    const bones = new Map<string, THREE.Bone>();
    const turns = new Map<string, THREE.Vector3>();
    const skins: Record<string, THREE.SkinnedMesh> = {};
    const start = written.poses[this.doing];
    scene.traverse(o => {
      if (o instanceof THREE.Bone) {
        bones.set(o.name, o);
        turns.set(o.name, new THREE.Vector3(...(start.turns[o.name] ?? NONE)));
      } else if (o instanceof THREE.SkinnedMesh) {
        skins[o.name] = o;
      }
    });
    for (const [name, skin] of Object.entries(skins)) {
      const {map} = skin.material as THREE.MeshStandardMaterial;
      const shared = {vertexColors: true, defines: {NO_FIGURE: ""}};
      skin.material =
        name === "eyes"
          ? dress(new THREE.MeshStandardMaterial({...shared, roughness: 0.12}))
          : dress(
              new THREE.MeshStandardMaterial({
                ...shared,
                map,
                alphaTest: CAT.coat.cut,
                roughness: 0.92,
                side: THREE.DoubleSide,
              }),
              COAT,
            );
      skin.receiveShadow = true;
      // Worked out from every corner otherwise. It has room for his tail.
      skin.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(0, 0.2, 0),
        CAT.reach,
      );
    }
    this.body = {
      written,
      bones,
      turns,
      coat: skins.biscuit.geometry,
      high: start.high,
      lids: 1,
    };
    this.mesh.add(scene);
  }

  /** Where the ground, or his hay, is under him. */
  private ground(): number {
    const {at, wide, high} = CAT.bed;
    const far = Math.hypot(this.at.x - at[0], this.at.z - at[1]) / wide;
    return (
      this.floor(this.at.x, this.at.z, this.at.y) +
      high * Math.max(0, 1 - far ** 2)
    );
  }

  /** Whether he has somebody to see to, and how fast he went for them. */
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
      // His head to their left; and down again, he is off in front of them.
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

  /** On his way to them, round whatever is between. */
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

  /** Sits where he is, and is his own cat again. */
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
    const met = !busy && far < CAT.meets && !this.asleep();
    if (met && this.quiet < 0) {
      this.quiet = CAT.miaows;
      this.onMiaow();
    }
    let speed = tended ?? 0;
    if (busy) {
      // He has better things to do.
    } else if (this.to) {
      const dx = this.to[0] - this.at.x;
      const dz = this.to[1] - this.at.z;
      const off = Math.hypot(dx, dz);
      const turn = turnTo(this.yaw, Math.atan2(dx, dz));
      // He stops for whoever is there.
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
    // In the air on the way up, and on a lap, that is where he is.
    const held = this.about === "lap" || this.about === "down";
    if (!held) {
      this.at.y = this.ground();
    }
    this.shadow.visible = !held;
    this.mesh.position.copy(this.at);
    // Not for somebody going by high over him.
    if (
      !held &&
      far < CAT.meets &&
      Math.abs(person.y - this.at.y) < CAT.meets
    ) {
      this.tag = this.over.copy(this.at);
      this.tag.y += CAT.tag;
    }
    if (this.asleep() && !busy) {
      this.yaw += turnTo(this.yaw, CAT.bed.yaw) * (1 - Math.exp(-3 * dt));
    }
    this.mesh.rotation.y = this.yaw;
    if (this.body) {
      this.settle(this.body, person, met, speed > 0, dt);
      // The hairs are in no order, so the first so many of them are a thinner
      // coat all over; and far enough off there is no telling he has one.
      const {thick, bare} = CAT.coat;
      const {coat, written} = this.body;
      const near = THREE.MathUtils.clamp((bare - far) / (bare - thick), 0, 1);
      const cards = (coat.index!.count - written.solid) / CARD;
      coat.setDrawRange(
        0,
        written.solid + Math.round(cards * this.fur * near) * CARD,
      );
    }
  }

  private asleep(): boolean {
    return ["sleep", "curl", "lap"].includes(this.doing);
  }

  private setOff(): void {
    if (this.asleep()) {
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
    const either = Math.random() < 0.5;
    this.doing = home ? (either ? "sleep" : "curl") : either ? "sit" : "lie";

    const [least, most] = home ? CAT.sleeps : CAT.sits;
    this.wait = least + Math.random() * (most - least);
  }

  /** Moves him on towards how he means to be. */
  private settle(
    body: Body,
    person: THREE.Vector3,
    met: boolean,
    going: boolean,
    dt: number,
  ): void {
    const {time} = this;
    const {bones, turns, written} = body;
    const pose = written.poses[this.doing];
    const asleep = this.asleep();
    const ease = 1 - Math.exp(-(asleep ? 3 : 5) * dt);
    body.high += (pose.high - body.high) * ease;
    for (const [name, now] of turns) {
      const [x, y, z] = pose.turns[name] ?? NONE;
      now.x += (x - now.x) * ease;
      now.y += (y - now.y) * ease;
      now.z += (z - now.z) * ease;
      bones.get(name)!.rotation.set(now.x, now.y, now.z);
    }
    const joint = (name: string): THREE.Bone => bones.get(name)!;
    joint("root").position.y = body.high;
    if (this.doing === "rub") {
      // His cheek, and then his side.
      joint("head").rotation.x += 0.16 * Math.sin(time * 2.1);
      joint("root").rotation.z += 0.06 * Math.sin(time * 1.3);
    } else if (this.doing === "lap") {
      joint("head").rotation.x += 0.09 * Math.sin(time * 1.1);
      joint("head").rotation.y += 0.15 * Math.sin(time * 0.6);
    }

    // Where he is looking, shared out along his neck.
    let look = 0;
    let up = 0;
    if (met) {
      const way = Math.atan2(person.x - this.at.x, person.z - this.at.z);
      look = THREE.MathUtils.clamp(turnTo(this.yaw, way), -1.2, 1.2);
      up = 0.3;
    } else if (this.doing === "sit" || this.doing === "lie") {
      look = 0.8 * Math.sin(time * 0.37) * Math.sin(time * 0.23 + 1);
    }
    this.look += (look - this.look) * ease;
    this.up += (up - this.up) * ease;
    joint("nape").rotation.y += this.look * 0.3;
    joint("head").rotation.y += this.look * 0.7;
    joint("head").rotation.x -= this.up;

    const breath = Math.sin(time * (asleep ? 1.7 : 2.6));
    joint("rib").scale.set(1 + 0.014 * breath, 1 + 0.014 * breath, 1);

    // A blink, every few seconds, and otherwise half shut.
    const {about, shut, drowsy} = written.lid;
    const blinks = Math.sin(time * 1.1) * Math.sin(time * 0.47) > 0.93;
    const lids = asleep || blinks ? 1 : drowsy;
    body.lids += (lids - body.lids) * (1 - Math.exp(-(asleep ? 3 : 18) * dt));

    const walks = going ? 1 : 0;
    this.walking += (walks - this.walking) * (1 - Math.exp(-8 * dt));
    for (const side of ["L", "R"]) {
      const s = side === "L" ? 1 : -1;
      this.axis.set(about[0] * s, about[1], about[2]);
      joint(`lid${side}`).quaternion.setFromAxisAngle(
        this.axis,
        body.lids * shut * s,
      );
      // An ear goes round to listen now and then, asleep or not.
      const hears = Math.sin(time * 0.9 + s) * Math.sin(time * 0.31 - s * 2);
      joint(`ear${side}`).rotation.y += s * 0.5 * Math.max(0, hears - 0.6);
      for (const hind of [false, true]) {
        const a = this.stride + (s > 0 === hind ? 0 : Math.PI);
        const swing = this.walking * Math.sin(a) * CAT.swing;
        const lift = this.walking * Math.max(0, Math.cos(a));
        const [top, mid, foot] = hind
          ? ["hip", "knee", "hock"]
          : ["shoulder", "elbow", "wrist"];
        // Back and forth at the top, with the foot kept flat under it, and
        // folded up as it comes through.
        const fold = hind ? [-0.25, 0.75, -0.3] : [-0.1, -0.55, 0.95];
        joint(top + side).rotation.x += fold[0] * lift - swing;
        joint(mid + side).rotation.x += fold[1] * lift;
        joint(foot + side).rotation.x += fold[2] * lift + swing * 0.8;
      }
    }
    for (let k = 1; k <= 6; k++) {
      const flick = asleep ? 0.02 : 0.09;
      joint(`tail${k}`).rotation.y +=
        flick * Math.sin(time * (asleep ? 0.8 : 1.6) - k * 0.7);
    }
  }
}
