import * as THREE from "three";
import {DOGS, ROGER, TOSS} from "../config";
import type {Person} from "../person/person";
import {dress} from "../render/lit";
import type {Garden} from "../world/backGardens";
import {COAT} from "./cat";
import {Chicken} from "./chicken";
import {Dog} from "./dogs";
import type {Yard} from "./dogs";
import {CHOCOLATE, hairs, mouthOf} from "./dogShape";
import {Fetched} from "./fetched";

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

const {clamp} = THREE.MathUtils;

export class Roger {
  readonly group = new THREE.Group();
  readonly dog: Dog;
  readonly chicken: Fetched;
  doing: Doing = "laps";
  private making: Generator<void, void> | null = null;
  private made = false;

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
    const thing = new Chicken();
    this.chicken = new Fetched(
      thing,
      this.dog,
      mouthOf(CHOCOLATE),
      ROGER.chicken,
    );
    const [cx, cz] = [x - this.round * 0.4, z + this.round * 0.4];
    this.chicken.lay(cx, this.floor(cx, cz), cz);
    this.group.add(this.dog.group, thing.group);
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

  /** Where his name goes, while they are in there with him. */
  get tag(): THREE.Vector3 | null {
    return this.group.visible && this.doing !== "laps" ? this.dog.tag : null;
  }

  /** Whether he is sat there with it, waiting. */
  get ready(): boolean {
    return this.group.visible && this.doing === "wait" && this.chicken.has;
  }

  /** They take it from him and throw it. */
  throw(person: Person): void {
    if (this.ready) {
      this.doing = "watch";
      this.chicken.ask(person);
    }
  }

  /** Somewhere for it to come down: well off from them, in front if there is
   *  room, and clear of the fences and of what is stood about. */
  private aim(feet: THREE.Vector3, yaw: number): [number, number] {
    const [x0, z0] = this.garden.lawn;
    let best: [number, number] = [x0, z0];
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
        best = [x, z];
      }
    }
    return best;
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
    this.think(inside, feet, yaw, far, dt);
    this.run(feet, inside, far, dt);
    dog.settle(feet, this.floor(dog.at.x, dog.at.z), far, dt);
    this.chicken.update(person, dt);
    dog.thin(far);
  }

  private think(
    inside: boolean,
    feet: THREE.Vector3,
    yaw: number,
    far: number,
    dt: number,
  ): void {
    const {dog, chicken} = this;
    if (this.doing === "watch") {
      // Once it is in their hand it is thrown, even if they walk off with it.
      if (chicken.leaving(dt)) {
        const [x, z] = this.aim(feet, yaw);
        chicken.fly(x, this.floor(x, z), z);
        this.doing = "fetch";
      }
      return;
    }
    if (!inside) {
      if (this.chicken.has) {
        // It drops out of his mouth.
        const {x, z} = chicken.at;
        chicken.drop(x, this.floor(x, z), z);
      }
      this.doing = "laps";
      return;
    }
    if (this.doing === "laps") {
      this.doing = "fetch";
    }
    if (this.doing === "fetch" && chicken.landed) {
      const {to} = chicken;
      if (Math.hypot(to.x - dog.at.x, to.z - dog.at.z) < TOSS.takes) {
        chicken.pick();
        this.doing = "bring";
      }
    } else if (this.doing === "bring" && far < ROGER.sits + 0.12) {
      this.doing = "wait";
    } else if (this.doing === "wait" && far > ROGER.sits + 0.9) {
      this.doing = "bring";
    }
  }

  private run(
    feet: THREE.Vector3,
    inside: boolean,
    far: number,
    dt: number,
  ): void {
    const {dog, garden, doing} = this;
    const {to} = this.chicken;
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
}
