import * as THREE from "three";
import {DOGS, MONTY, TOSS} from "../config";
import type {Person} from "../person/person";
import {dress} from "../render/lit";
import {COAT} from "./cat";
import type {Dog, Way, Yard} from "./dogs";
import {CURLY, mouthOf} from "./dogShape";
import {Fetched} from "./fetched";

// Monty and his stick. He has it with him wherever he goes, and whoever he
// comes and jumps about in front of can take it and throw it. He is off after it,
// and always brings it back.

/** A bit of a branch, with the stump of a twig on it. */
function branch(): THREE.Group {
  const bark = dress(
    new THREE.MeshStandardMaterial({
      color: 0x5c4128,
      roughness: 0.95,
      flatShading: true,
      defines: {NO_FIGURE: ""},
    }),
    COAT,
  );
  const group = new THREE.Group();
  const bit = (
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    r0: number,
    r1: number,
  ): void => {
    const a = new THREE.Vector3(...from);
    const way = new THREE.Vector3(...to).sub(a);
    const g = new THREE.CylinderGeometry(r1, r0, way.length(), 7);
    g.translate(0, way.length() / 2, 0);
    const mesh = new THREE.Mesh(g, bark);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      way.normalize(),
    );
    mesh.position.copy(a);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  bit([-0.27, 0.014, 0], [-0.08, 0, 0.004], 0.017, 0.02);
  bit([-0.085, 0, 0.004], [0.12, 0.002, 0], 0.02, 0.018);
  bit([0.115, 0.002, 0], [0.29, 0.022, -0.012], 0.018, 0.012);
  bit([0.12, 0.004, 0], [0.175, 0.03, 0.045], 0.012, 0.006);
  return group;
}

export class Fetching {
  readonly group = branch();
  readonly stick: Fetched;
  /** `carry` is all that he does when nobody has thrown it. */
  doing: "carry" | "watch" | "fetch" | "bring" = "carry";
  /** Somewhere to throw it, and the way there, once there is one. */
  private aimed: {x: number; z: number; path: Array<Spot>} | null = null;
  private trying: {x: number; z: number; way: Way} | null = null;
  private tries = 0;
  /** Seconds he has been right beside it, or been looking for them. */
  private beside = 0;
  /** And that somebody has stood still where he can see them. */
  private stood = 0;
  /** Where they were when he set off back to them. */
  private readonly sought = new THREE.Vector3();
  private there = false;

  constructor(
    readonly dog: Dog,
    private readonly yard: Yard,
  ) {
    this.stick = new Fetched({group: this.group}, dog, mouthOf(CURLY), {
      lies: MONTY.lies,
      high: MONTY.high,
    });
  }

  /** Whether he is in front of them with it. */
  get ready(): boolean {
    return this.there && this.doing === "carry" && this.dog.waits;
  }

  throw(person: Person): void {
    if (this.ready) {
      this.doing = "watch";
      this.dog.busy = true;
      // Still, for them to get it out of his mouth.
      this.dog.act("sit", true);
      this.stick.ask(person);
      this.aimed = this.trying = null;
      this.tries = 0;
    }
  }

  /** Looks for somewhere to throw it to while their arm is going back: well
   *  off, in front of them if there is room, and with a way for him to get
   *  there that is not round the back of anything. */
  private aim(feet: THREE.Vector3, yaw: number): void {
    const {dog, yard} = this;
    const until = performance.now() + MONTY.slice;
    while (!this.aimed && performance.now() < until) {
      if (!this.trying) {
        // Further round to the sides, and not as far, each time.
        const k = this.tries++;
        const wide = Math.min(Math.PI, 0.3 + k * 0.12);
        const way = yaw + (Math.random() * 2 - 1) * wide;
        const [least, most] = MONTY.throws;
        const far = Math.max(2.2, most - Math.random() * 2 - k * 0.12);
        const long = Math.max(far, k < 20 ? least : 0);
        const x = feet.x - Math.sin(way) * long;
        const z = feet.z - Math.cos(way) * long;
        if (!this.clear(x, z)) {
          continue;
        }
        this.trying = {x, z, way: yard.way(dog.at, x, z)};
      }
      const step = this.trying.way.next();
      if (!step.done) {
        continue;
      }
      const {x, z} = this.trying;
      this.trying = null;
      if (step.value) {
        const path = [...step.value.slice(1)];
        let long = 0;
        let last: Spot = dog.at;
        for (const spot of [...path, {x, z}]) {
          long += Math.hypot(spot.x - last.x, spot.z - last.z);
          last = spot;
        }
        const end = path[path.length - 1] ?? dog.at;
        const straight = Math.hypot(x - dog.at.x, z - dog.at.z);
        if (
          long < straight * 1.2 + 0.6 &&
          Math.hypot(end.x - x, end.z - z) < 1
        ) {
          this.aimed = {...end, path};
        }
      }
    }
  }

  /** Not under a car, nor on top of a cat. */
  private clear(x: number, z: number): boolean {
    return (
      this.yard.cats.every(c => Math.hypot(c.x - x, c.z - z) > 1.2) &&
      this.yard
        .things()
        .every(
          ({at, spec}) =>
            Math.hypot(at.x - x, at.z - z) > spec.bumpers.long + 0.9,
        )
    );
  }

  /** `there` is that they are on their own feet. He is moved after this. */
  think(
    feet: THREE.Vector3,
    yaw: number,
    there: boolean,
    still: boolean,
    far: number,
    dt: number,
  ): void {
    const {dog, stick, yard} = this;
    this.there = there;
    const level = Math.abs(feet.y - dog.at.y) < MONTY.level;
    if (this.doing === "carry") {
      const sees = there && still && level && far < MONTY.sees;
      this.stood = sees && !dog.met ? this.stood + dt : 0;
      // Any nearer than that he trots up to them, as Harry does.
      if (this.stood > DOGS.after && far > DOGS.meets) {
        dog.busy = true;
        this.doing = "bring";
        this.seek(feet);
      }
    } else if (this.doing === "watch") {
      this.aim(feet, yaw);
      if (stick.leaving(dt)) {
        // With nowhere better, it is only dropped beside him.
        const {x, z, path} = this.aimed ?? {
          x: dog.at.x,
          z: dog.at.z,
          path: [],
        };
        stick.fly(x, yard.floor(x, z, dog.at.y), z);
        dog.follow(path);
        this.beside = 0;
        this.doing = "fetch";
      }
    } else if (this.doing === "fetch") {
      const {to} = stick;
      const off = Math.hypot(to.x - dog.at.x, to.z - dog.at.z);
      if (off > TOSS.takes && !dog.going) {
        dog.follow([to]);
      }
      // Somebody may be stood on it.
      this.beside = off < 1.4 && stick.landed ? this.beside + dt : 0;
      if (stick.landed && (off < TOSS.takes || this.beside > 1.2)) {
        stick.pick();
        this.doing = "bring";
        this.seek(feet);
      }
    } else if (this.doing === "bring") {
      if (!there || !level || far > MONTY.follows) {
        this.doing = "carry";
        dog.done(false);
      } else if (far < MONTY.meets) {
        this.doing = "carry";
        dog.done(true);
      } else if (this.sought.distanceTo(feet) > 2) {
        this.seek(feet);
      } else if (!dog.going) {
        dog.follow([feet.clone()]);
      }
    }
  }

  private seek(feet: THREE.Vector3): void {
    this.sought.copy(feet);
    this.dog.send(feet.x, feet.z, true);
  }

  carry(person: Person, dt: number): void {
    this.stick.update(person, dt);
  }
}

type Spot = {readonly x: number; readonly z: number};
