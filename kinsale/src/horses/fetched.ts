import * as THREE from "three";
import {TOSS} from "../config";
import type {Person} from "../person/person";
import {turnTo} from "./dogs";
import type {Dog} from "./dogs";

// Something that a dog carries about in its mouth, and somebody takes from it
// and throws for it: Roger's chicken, and Monty's stick. This is only where the
// thing itself is; what the dog does about it is up to the dog.

export interface Thing {
  /** The middle of it is where it is held, and it is longest along x. */
  readonly group: THREE.Group;
  /** How far its ends hang down, radians, if they do. */
  droop?(much: number): void;
}

const {smoothstep, lerp} = THREE.MathUtils;
const mouth = new THREE.Vector3();
const palm = new THREE.Vector3();
const facing = new THREE.Quaternion();

export class Fetched {
  /** Whether the dog has it, or whoever is just about to throw it. */
  has = true;
  /** Where it lies, or is about to. */
  readonly to = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  /** Seconds since it was asked for, if it has been; since it left their hand;
   *  and since it was picked up. */
  private asked = -1;
  private flown = Infinity;
  private held = Infinity;
  private spins = 0;
  /** How fast it is dropping, metres a second. */
  private drops = 0;

  /** `lies` is how high the middle of it is, lying down; and `high` how high
   *  it is thrown. */
  constructor(
    private readonly thing: Thing,
    private readonly dog: Dog,
    private readonly grip: readonly [number, number, number],
    private readonly how: {readonly lies: number; readonly high: number},
  ) {}

  get at(): THREE.Vector3 {
    return this.thing.group.position;
  }
  get landed(): boolean {
    return !this.has && this.flown > TOSS.flies;
  }

  /** On the ground there, and nobody has it. */
  lay(x: number, floor: number, z: number): void {
    this.drop(x, floor, z);
    this.at.copy(this.to);
  }

  /** Out of its mouth, down to the ground there. */
  drop(x: number, floor: number, z: number): void {
    this.has = false;
    this.asked = -1;
    this.flown = Infinity;
    this.drops = 0;
    this.to.set(x, floor + this.how.lies, z);
  }

  pick(): void {
    this.has = true;
    this.held = 0;
    this.from.copy(this.at);
  }

  /** They put a hand out for it. */
  ask(person: Person): void {
    this.asked = 0;
    person.toss = {time: 0, from: this.where(mouth).clone()};
  }

  /** Whether it is just now to leave their hand: `fly` says where to. */
  leaving(dt: number): boolean {
    const was = this.asked;
    if (was < 0) {
      return false;
    }
    this.asked += dt;
    return was < TOSS.go && this.asked >= TOSS.go;
  }

  fly(x: number, floor: number, z: number): void {
    this.drop(x, floor, z);
    this.from.copy(this.at);
    this.flown = 0;
  }

  /** Where the dog's mouth is, in the world. */
  private where(out: THREE.Vector3): THREE.Vector3 {
    const {head} = this.dog;
    head.updateWorldMatrix(true, false);
    return head.localToWorld(out.set(...this.grip));
  }

  /** Puts it wherever it is now. */
  update(person: Person, dt: number): void {
    const {thing, dog, to, from} = this;
    const {group} = thing;
    if (this.has) {
      this.where(mouth);
      dog.head.getWorldQuaternion(facing);
      this.held += dt;
      group.position.lerpVectors(from, mouth, smoothstep(this.held, 0, 0.18));
      if (this.asked > 0) {
        const much = smoothstep(this.asked, TOSS.take * 0.5, TOSS.take);
        group.position.lerp(person.palm(palm), much);
      }
      group.quaternion.copy(facing);
      thing.droop?.(1.05 + 0.3 * Math.sin(dog.steps * 2) * dog.pace);
      return;
    }
    if (this.flown <= TOSS.flies) {
      this.flown += dt;
      const t = Math.min(1, this.flown / TOSS.flies);
      // One long way through the air, and a little bounce.
      const first = 0.82;
      const flying = t < first;
      const part = flying ? t / first : (t - first) / (1 - first);
      const tall = this.how.high * (flying ? 1 : 0.12);
      group.position.lerpVectors(
        from,
        to,
        flying ? 0.9 * part : 0.9 + 0.1 * part,
      );
      group.position.y =
        (flying ? lerp(from.y, to.y, part) : to.y) +
        4 * tall * part * (1 - part);
      this.spins += dt * 11 * (1 - 0.7 * t);
      group.rotation.set(0, this.spins * 0.3, this.spins * (1 - t));
      thing.droop?.(0.35 * Math.sin(this.spins * 2) * (1 - t));
      return;
    }
    if (group.position.y > to.y) {
      this.drops += 9.8 * dt;
      group.position.y = Math.max(to.y, group.position.y - this.drops * dt);
    }
    // Flat out on the ground.
    group.rotation.set(0, turnTo(0, group.rotation.y), 0);
    thing.droop?.(0);
  }
}
