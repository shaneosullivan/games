import * as THREE from "three";
import {clone} from "three/examples/jsm/utils/SkeletonUtils.js";
import biscuitUrl from "../assets/biscuit.glb";
import {inTurn, startsNear} from "../core/inTurn";
import {openModel, sendFor} from "../render/models";
import {onlyOnCard} from "../render/builder";
import {BISCUIT, CAT, CUDDLE, JAEGER, SHY, type CatHome} from "../config";
import {dress, type Dressing} from "../render/lit";
import {shadowPicture} from "./herd";
import {type Coming, inWay, refuge} from "./shy";

// Biscuit, the ginger cat at the stables, as models/biscuit.py made him, and
// Jaeger at Robin Rise, who is him in another coat. Most of the time a cat is
// stretched out or curled up asleep on its bed in the sun. Now and then he gets
// up, goes for a stroll about the yard, sits or lies looking at things, and
// comes back to bed. He looks at whoever comes up to him, and says so.

/** Whoever he might come to. */
export interface Guest {
  feet: THREE.Vector3;
  yaw: number;
  /** Standing still; and sat down for it, with their lap just there. */
  still: boolean;
  sat: boolean;
  lap: THREE.Vector3;
  /** The car that they are in. */
  car: Coming | null;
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

let model: Promise<THREE.Group> | null = null;

/** Whether somebody is about to be where either of them sleeps. */
const near = (): boolean =>
  [BISCUIT, JAEGER].some(({bed}) => startsNear(bed.at[0], bed.at[1]));

/** Downloads them if so. */
export function sendForCats(): void {
  if (near()) {
    sendFor(biscuitUrl);
  }
}

/** What every cat is a copy of, fetched the once. */
function cats(): Promise<THREE.Group> {
  model ??= inTurn(() => openModel(biscuitUrl), near()).then(({scene}) => {
    const skins: Array<THREE.SkinnedMesh> = [];
    scene.traverse(o => {
      if (o instanceof THREE.SkinnedMesh) {
        skins.push(o);
      }
    });
    for (const skin of skins) {
      const {map} = skin.material as THREE.MeshStandardMaterial;
      const shared = {vertexColors: true, defines: {NO_FIGURE: ""}};
      skin.material =
        skin.name === "eyes"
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
    return scene;
  });
  return model;
}

/** The colours of a coat all of one colour but for the socks. It keeps how
 *  light and dark one hair is next to another, or it would be a hole. */
function coloured(
  shape: THREE.BufferGeometry,
  {bones}: THREE.Skeleton,
  coat: NonNullable<CatHome["coat"]>,
): THREE.BufferAttribute {
  const {position, color, skinIndex, skinWeight} = shape.attributes;
  const fur = new THREE.Color(coat.fur);
  const socks = new THREE.Color(coat.socks);
  const mixed = new THREE.Color();
  const tops = bones.map(({name}) =>
    /^(elbow|wrist)/.test(name)
      ? coat.front
      : /^(knee|hock)/.test(name)
        ? coat.back
        : 0,
  );
  const out = new Uint8Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    let most = 0;
    let top = 0;
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(i, k);
      if (weight > most) {
        most = weight;
        top = tops[skinIndex.getComponent(i, k)];
      }
    }
    const light =
      0.3 * color.getX(i) + 0.59 * color.getY(i) + 0.11 * color.getZ(i);
    const white = position.getY(i) < top;
    mixed
      .copy(white ? socks : fur)
      .multiplyScalar(white ? 0.8 + 0.3 * light : 0.5 + 1.7 * light);
    out[i * 4] = Math.min(255, mixed.r * 255);
    out[i * 4 + 1] = Math.min(255, mixed.g * 255);
    out[i * 4 + 2] = Math.min(255, mixed.b * 255);
    out[i * 4 + 3] = 255 * (color.itemSize > 3 ? color.getW(i) : 1);
  }
  return new THREE.BufferAttribute(out, 4, true);
}

/** A round bed, with a rim to it. */
function cushion(colour: number, wide: number, high: number): THREE.Mesh {
  const rim: Array<THREE.Vector2> = [];
  // From the middle, up over the rim and down to the ground.
  for (const [r, y] of [
    [0, 0.35],
    [0.6, 0.4],
    [0.72, 0.9],
    [0.84, 1.25],
    [0.95, 1],
    [1, 0.4],
    [0.97, -0.6],
  ]) {
    rim.push(new THREE.Vector2(r * wide, y * high));
  }
  const smooth = new THREE.SplineCurve(rim).getPoints(24).reverse();
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(smooth, 36),
    dress(
      new THREE.MeshStandardMaterial({
        color: colour,
        roughness: 0.95,
        side: THREE.DoubleSide,
        defines: {NO_FIGURE: ""},
      }),
    ),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}

export class Cat {
  readonly mesh = new THREE.Group();
  /** Told when he miaows. */
  onMiaow: () => void = () => {};
  /** Where his name goes, while somebody is beside it; asleep or not. */
  tag: THREE.Vector3 | null = null;
  private readonly over = new THREE.Vector3();
  private readonly shadow: THREE.Mesh;
  /** His bed, if it is not part of the town. */
  readonly cushion: THREE.Mesh | null = null;
  private body: Body | null = null;
  private doing: Doing = "sleep";
  readonly at = new THREE.Vector3();
  private yaw: number;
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
  /** The car there was; that he is running from it, and for how long he has
   *  known where to. */
  private was: Coming | null = null;
  private flees = false;
  private fled = 0;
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
    readonly who: CatHome,
    private readonly floor: (x: number, z: number, y: number) => number,
    private readonly way: (from: THREE.Vector3, x: number, z: number) => Way,
    private readonly fur: number,
  ) {
    const {at, wide, high, yaw} = who.bed;
    // From high up, so that the first ground it is put on is the top of it.
    this.at.set(at[0], 1000, at[1]);
    this.yaw = yaw;
    if (who.cushion !== undefined) {
      this.cushion = cushion(who.cushion, wide, high);
    }
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.72).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    this.shadow.renderOrder = 1;
    this.shadow.position.y = 0.012;
    this.mesh.add(this.shadow);
    this.mesh.scale.setScalar(CAT.size);
    this.fetch().catch((e: unknown) => console.warn(`No ${who.name}:`, e));
  }

  private async fetch(): Promise<void> {
    const model = await cats();
    const scene = clone(model);
    const written = model.userData as Written;
    const bones = new Map<string, THREE.Bone>();
    const turns = new Map<string, THREE.Vector3>();
    const start = written.poses[this.doing];
    let coat: THREE.BufferGeometry | null = null;
    scene.traverse(o => {
      if (o instanceof THREE.Bone) {
        bones.set(o.name, o);
        turns.set(o.name, new THREE.Vector3(...(start.turns[o.name] ?? NONE)));
      } else if (o instanceof THREE.SkinnedMesh && o.name === "biscuit") {
        // The same corners, but how many are drawn is up to each cat.
        const {index, attributes} = o.geometry as THREE.BufferGeometry;
        coat = new THREE.BufferGeometry().setIndex(index);
        for (const [name, of] of Object.entries(attributes)) {
          coat.setAttribute(name, of);
        }
        if (this.who.coat) {
          coat.setAttribute("color", coloured(coat, o.skeleton, this.who.coat));
        }
        o.geometry = coat;
      }
    });
    // All of them are at this together, so each has read what it has to before
    // any is drawn.
    onlyOnCard(scene);
    this.body = {written, bones, turns, coat: coat!, high: start.high, lids: 1};
    this.mesh.add(scene);
  }

  /** Where the ground, or his hay, is under him. */
  private ground(): number {
    const {at, wide, high} = this.who.bed;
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
      Math.hypot(feet.x - this.who.bed.at[0], feet.z - this.who.bed.at[1]) <
      C.within;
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

  /** Out of the way of a car, if he has to be. */
  private flee(car: Coming | null, dt: number): void {
    const {at, who} = this;
    const started = car !== null && car !== this.was;
    this.was = car;
    this.fled -= dt;
    if (!car) {
      return;
    }
    const near = Math.hypot(at.x - car.at.x, at.z - car.at.z) < SHY.start;
    if (!(started && near) && !(this.fled < 0 && inWay(car, at.x, at.z))) {
      return;
    }
    this.fled = SHY.again;
    if (this.flees && this.to && !inWay(car, ...this.to)) {
      return;
    }
    const to = refuge(car, at.x, at.z, who.haunts);
    if (to) {
      this.to = to;
      this.flees = true;
      this.left = 1;
    }
  }

  update(guest: Guest, dt: number): void {
    const person = guest.feet;
    const far = Math.hypot(person.x - this.at.x, person.z - this.at.z);
    this.mesh.visible = far < CAT.seenFrom;
    if (this.cushion) {
      const {cushion: bed, who} = this;
      const [x, z] = who.bed.at;
      if (this.mesh.visible && !bed.visible) {
        bed.position.set(x, this.floor(x, z, person.y + 2), z);
      }
      bed.visible = this.mesh.visible;
    }
    this.tag = null;
    if (!this.mesh.visible) {
      this.purrs = 0;
      return;
    }
    this.time += dt;
    this.quiet -= dt;
    this.wait -= dt;
    const tended = this.tend(guest, far, dt);
    this.flee(guest.car, dt);
    const busy = tended !== null;
    const loud = this.about === "lap" ? 1 : this.about === "rub" ? 0.5 : 0;
    this.purrs += (loud - this.purrs) * (1 - Math.exp(-2 * dt));
    if (this.purrs < 0.01 && loud === 0) {
      this.purrs = 0;
    }
    const met = !busy && !guest.car && far < CAT.meets && !this.asleep();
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
        this.yaw += turn * (1 - Math.exp(-(this.flees ? 12 : 4) * dt));
        const most = this.flees ? CAT.flees.runs : CAT.walks;
        speed = most * Math.max(0.05, Math.cos(turn));
        const by = Math.min(off, speed * dt) / off;
        this.at.x += dx * by;
        this.at.z += dz * by;
      }
    } else if (this.wait < 0) {
      this.setOff();
    }
    const stride = this.flees ? CAT.flees.stride : CAT.stride;
    this.stride += (speed / stride) * Math.PI * 2 * dt;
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
      this.yaw += turnTo(this.yaw, this.who.bed.yaw) * (1 - Math.exp(-3 * dt));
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
      const others = this.who.haunts.filter(
        ([x, z]) =>
          Math.hypot(x - this.at.x, z - this.at.z) > 1 &&
          !(this.was && inWay(this.was, x, z, SHY.spare)),
      );
      if (others.length === 0) {
        this.wait = CAT.sits[0];
        return;
      }
      this.to = others[Math.floor(Math.random() * others.length)];
    } else {
      this.to = this.who.bed.at;
    }
  }

  private arrive(): void {
    const home = this.to === this.who.bed.at;
    this.to = null;
    this.flees = false;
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
        const far = this.flees ? CAT.flees.swing : CAT.swing;
        const swing = this.walking * Math.sin(a) * far;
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
