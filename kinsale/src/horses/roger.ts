import * as THREE from "three";
import {DOGS, ROGER} from "../config";
import type {Person} from "../person/person";
import {dress} from "../render/lit";
import type {Garden} from "../world/backGardens";
import {COAT} from "./cat";
import {Chicken} from "./chicken";
import {Dog, turnTo} from "./dogs";
import type {Yard} from "./dogs";
import {CHOCOLATE, hairs} from "./dogShape";

// Roger, the brown spaniel at number 70 in Eltin's Wood. He runs round and
// round the back garden. Whoever comes into it is brought his rubber chicken,
// and he sits and waits for them to throw it; and he will fetch it for as long
// as they like. Once they have gone he drops it, and is off round again.

type Doing =
  | "laps"
  /** After the chicken, and back with it. */
  | "fetch"
  | "bring"
  | "wait"
  /** It has been taken from him, and is about to be thrown. */
  | "watch";

const {smoothstep, clamp} = THREE.MathUtils;
const mouth = new THREE.Vector3();
const palm = new THREE.Vector3();
const facing = new THREE.Quaternion();

export class Roger {
  readonly group = new THREE.Group();
  readonly dog: Dog;
  readonly chicken = new Chicken();
  doing: Doing = "laps";
  /** Whether he has it. */
  private has = false;
  private making: Generator<void, void> | null = null;
  private made = false;
  /** Seconds since it was asked for; and since it left their hand. */
  private asked = 0;
  private flown = Infinity;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private spins = 0;
  /** How fast it is dropping, metres a second. */
  private drops = 0;

  constructor(
    private readonly garden: Garden,
    private readonly yard: Yard,
    fur: number,
  ) {
    const skin = new THREE.MeshStandardMaterial({
      vertexColors: true,
      defines: {NO_FIGURE: ""},
      alphaTest: DOGS.fur.cut,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const wet = new THREE.MeshStandardMaterial({
      color: 0x0d0a09,
      roughness: 0.16,
    });
    const [x, z] = garden.lawn;
    const start = {...ROGER, at: [x + this.round, z] as const};
    this.dog = new Dog(start, CHOCOLATE, yard, skin, wet, fur);
    this.skin = skin;
    this.lay(x - this.round * 0.4, z + this.round * 0.4);
    this.group.add(this.dog.group, this.chicken.group);
    this.group.visible = false;
  }
  private readonly skin: THREE.MeshStandardMaterial;

  /** Metres from the middle of the grass to where he runs. */
  private get round(): number {
    return Math.min(ROGER.round, this.garden.room - ROGER.clear);
  }

  private floor(x: number, z: number): number {
    // From above, as the deck is too high a step for anybody else's rules.
    return this.yard.floor(x, z, 1000);
  }

  /** On the ground there, and nobody has it. */
  private lay(x: number, z: number): void {
    this.has = false;
    this.flown = Infinity;
    this.to.set(x, this.floor(x, z) + ROGER.chicken.lies, z);
    this.chicken.group.position.copy(this.to);
  }

  /** Where his name goes, while they are in there with him. */
  get tag(): THREE.Vector3 | null {
    return this.group.visible && this.doing !== "laps" ? this.dog.tag : null;
  }

  /** Whether he is sat there with it, waiting. */
  get ready(): boolean {
    return this.group.visible && this.doing === "wait" && this.has;
  }

  /** They take it from him and throw it. */
  throw(person: Person): void {
    if (this.ready) {
      this.doing = "watch";
      this.asked = 0;
      this.where(mouth);
      person.toss = {time: 0, from: mouth.clone()};
    }
  }

  /** Where his mouth is, in the world. */
  private where(out: THREE.Vector3): THREE.Vector3 {
    const head = this.dog.head;
    head.updateWorldMatrix(true, false);
    return head.localToWorld(out.set(...CHOCOLATE.mouth));
  }

  /** Somewhere for it to come down: well off from them, in front if there is
   *  room, and clear of the fences and of what is stood about. */
  private aim(feet: THREE.Vector3, yaw: number): void {
    const [x0, z0] = this.garden.lawn;
    let most = -Infinity;
    for (let k = 0; k < 60; k++) {
      const x = x0 + (Math.random() - 0.5) * 12;
      const z = z0 + (Math.random() - 0.5) * 12;
      if (
        this.garden.inside(x, z) < ROGER.chicken.clear ||
        this.garden.things.some(
          ([a, b, r]) => Math.hypot(a - x, b - z) < r + 0.4,
        )
      ) {
        continue;
      }
      const [dx, dz] = [x - feet.x, z - feet.z];
      const far = Math.hypot(dx, dz);
      const ahead = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / (far || 1);
      const good = Math.min(far, 5) + 2 * ahead + Math.random();
      if (good > most) {
        most = good;
        this.to.set(x, this.floor(x, z) + ROGER.chicken.lies, z);
      }
    }
  }

  /** `there` is that they are on their own feet, and not up in the air. */
  update(
    feet: THREE.Vector3,
    yaw: number,
    there: boolean,
    person: Person,
    dt: number,
  ): void {
    const {garden, dog} = this;
    const far = Math.hypot(feet.x - dog.at.x, feet.z - dog.at.z);
    this.group.visible = far < ROGER.seenFrom && this.made;
    if (far >= ROGER.seenFrom || dt === 0) {
      return;
    }
    if (!this.made) {
      if (!this.making) {
        this.skin.map = hairs();
        dress(this.skin, COAT);
        this.making = dog.grow();
      }
      this.made = this.making.next().done === true;
      return;
    }
    const inside =
      there &&
      garden.inside(feet.x, feet.z) > 0 &&
      Math.abs(feet.y - this.floor(feet.x, feet.z)) < ROGER.level;
    this.think(inside, feet, yaw, far, person, dt);
    this.run(feet, inside, far, dt);
    dog.settle(feet, this.floor(dog.at.x, dog.at.z), far, dt);
    this.carry(person, dt);
    dog.thin(far);
  }

  private think(
    inside: boolean,
    feet: THREE.Vector3,
    yaw: number,
    far: number,
    person: Person,
    dt: number,
  ): void {
    const {dog, chicken} = this;
    if (this.doing === "watch") {
      // Once it is in their hand it is thrown, even if they walk off with it.
      const was = this.asked;
      this.asked += dt;
      if (was < ROGER.toss.go && this.asked >= ROGER.toss.go) {
        this.has = false;
        this.from.copy(chicken.group.position);
        this.aim(feet, yaw);
        this.flown = 0;
        this.doing = "fetch";
      }
      return;
    }
    if (!inside) {
      if (this.has) {
        // It drops out of his mouth.
        this.has = false;
        const {x, z} = chicken.group.position;
        this.to.set(x, this.floor(x, z) + ROGER.chicken.lies, z);
        this.drops = 0;
      }
      this.doing = "laps";
      return;
    }
    if (this.doing === "laps") {
      this.doing = "fetch";
    }
    if (this.doing === "fetch" && this.landed) {
      this.where(mouth);
      const [dx, dz] = [this.to.x - dog.at.x, this.to.z - dog.at.z];
      if (Math.hypot(dx, dz) < ROGER.chicken.takes) {
        this.has = true;
        this.doing = "bring";
      }
    } else if (this.doing === "bring" && far < ROGER.sits + 0.12) {
      this.doing = "wait";
    } else if (this.doing === "wait" && far > ROGER.sits + 0.9) {
      this.doing = "bring";
    }
    if (person.toss && person.toss.time > ROGER.toss.lasts) {
      person.toss = null;
    }
  }

  private get landed(): boolean {
    return this.flown > ROGER.toss.flies;
  }

  private run(
    feet: THREE.Vector3,
    inside: boolean,
    far: number,
    dt: number,
  ): void {
    const {dog, garden, doing, to} = this;
    const {at} = dog;
    const [x0, z0] = garden.lawn;
    let next: readonly [number, number] | null = null;
    let top: number = ROGER.runs;
    if (doing === "laps") {
      // Always for a spot a little further round.
      const a = Math.atan2(at.z - z0, at.x - x0) + ROGER.ahead;
      const r = this.round / Math.cos(ROGER.ahead * 0.5);
      next = [x0 + Math.cos(a) * r, z0 + Math.sin(a) * r];
    } else if (doing === "fetch") {
      next = [to.x, to.z];
      const off = Math.hypot(to.x - at.x, to.z - at.z);
      top *= clamp(off / 1.1, 0.3, 1);
    } else if (doing === "bring") {
      next = [feet.x, feet.z];
      top *= clamp((far - ROGER.sits + 0.3) / 1.6, 0.18, 0.8);
    }
    dog.goFor(next, top, doing === "laps" ? 11 : 9, dt);
    if (!next) {
      dog.face(feet.x - at.x, feet.z - at.z, dt);
    }
    dog.act(
      next ? "go" : "sit",
      doing === "bring" || doing === "wait" || doing === "watch",
    );

    const keep = (x: number, z: number, room: number): void => {
      const [dx, dz] = [at.x - x, at.z - z];
      const d = Math.hypot(dx, dz) || 1;
      if (d < room) {
        // Out, and a bit to one side, so as to go round it.
        const out = (room - d) / d;
        at.x += dx * out - dz * out * 0.4;
        at.z += dz * out + dx * out * 0.4;
      }
    };
    for (const [x, z, r] of garden.things) {
      keep(x, z, r + 0.2);
    }
    if (inside) {
      keep(feet.x, feet.z, ROGER.apart);
    }
    // And never through a fence: back towards the middle.
    const over = ROGER.fence - garden.inside(at.x, at.z);
    if (over > 0) {
      const long = Math.hypot(x0 - at.x, z0 - at.z) || 1;
      at.x += ((x0 - at.x) / long) * over;
      at.z += ((z0 - at.z) / long) * over;
    }
  }

  /** Puts the chicken wherever it is now. */
  private carry(person: Person, dt: number): void {
    const {chicken, dog, to, from} = this;
    const {group} = chicken;
    const {take, flies, high} = ROGER.toss;
    if (this.has) {
      this.where(mouth);
      dog.head.getWorldQuaternion(facing);
      const much =
        this.doing === "watch" ? smoothstep(this.asked, take * 0.5, take) : 0;
      group.position.copy(mouth);
      if (much > 0) {
        group.position.lerp(person.palm(palm), much);
      }
      group.quaternion.copy(facing);
      chicken.droop(1.05 + 0.3 * Math.sin(dog.steps * 2) * dog.pace);
      return;
    }
    if (this.flown <= flies) {
      this.flown += dt;
      const t = Math.min(1, this.flown / flies);
      // One long way through the air, and a little bounce.
      const first = 0.82;
      const [part, tall] =
        t < first
          ? [t / first, high]
          : [(t - first) / (1 - first), high * 0.12];
      const gone = t < first ? 0.9 * part : 0.9 + 0.1 * part;
      group.position.lerpVectors(from, to, gone);
      const base = t < first ? THREE.MathUtils.lerp(from.y, to.y, part) : to.y;
      group.position.y = base + 4 * tall * part * (1 - part);
      this.spins += dt * 11 * (1 - 0.7 * t);
      group.rotation.set(0, this.spins * 0.3, this.spins * (1 - t));
      chicken.droop(0.35 * Math.sin(this.spins * 2) * (1 - t));
      return;
    }
    if (group.position.y > to.y) {
      this.drops += 9.8 * dt;
      group.position.y = Math.max(to.y, group.position.y - this.drops * dt);
    }
    // Flat out on the grass.
    group.rotation.set(0, turnTo(0, group.rotation.y), 0);
    chicken.droop(0);
  }
}
