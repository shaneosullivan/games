import * as THREE from "three";
import {DOGS, SHY} from "../config";
import {dress} from "../render/lit";
import {COAT} from "./cat";
import {Breed, CURLY, YORKIE, furred, hairs} from "./dogShape";
import {shadowPicture} from "./herd";
import {type Coming, inWay, refuge} from "./shy";
import {Fetching} from "./stick";
import type {Person} from "../person/person";

// The two dogs at Robin Rise, where the rally cars are kept. They potter about
// the yard and the grass, sniffing at things, sit down for a while, and now and
// then go tearing off one after the other. Whoever stops near them is run up to
// and sat down in front of.

export type Way = Generator<
  void,
  ReadonlyArray<{readonly x: number; readonly z: number}> | null
>;

/** What a dog has to know about where it is. */
export interface Yard {
  /** Whoever else lives there, and is not to be walked over. */
  readonly cats: ReadonlyArray<THREE.Vector3>;
  floor(x: number, z: number, y: number): number;
  way(from: THREE.Vector3, x: number, z: number): Way;
  /** Whatever is stood about in it that is not on any map: the cars. */
  things(): ReadonlyArray<Coming>;
}

type Mood = "stand" | "sit" | "sniff" | "go";

export const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

const some = ([least, most]: readonly [number, number]): number =>
  least + Math.random() * (most - least);

/** One dog: how big it is next to a real one, and how it goes. */
export interface Sort {
  readonly at: readonly [number, number];
  readonly size: number;
  readonly walks: number;
  readonly runs: number;
  readonly stride: number;
  readonly bounds: number;
  /** How near it sits down to whoever it has come up to, metres. */
  readonly sits: number;
}

export class Dog {
  readonly group = new THREE.Group();
  readonly at = new THREE.Vector3();
  /** Told each time it barks. */
  onBark: () => void = () => {};
  /** Where its name goes, while somebody is beside it. */
  tag: THREE.Vector3 | null = null;
  private readonly over = new THREE.Vector3();
  private yaw = Math.random() * 6;
  private mood: Mood = "stand";
  private wait = Math.random() * 3;
  private search: Way | null = null;
  private path: Array<{readonly x: number; readonly z: number}> = [];
  private runs = false;
  /** With somebody. */
  met = false;
  private barked = 0;
  private fled = 0;
  /** It is after something that was thrown for it, and has no time for anybody:
   *  see stick.ts. */
  busy = false;
  private speed = 0;
  private stride = 0;
  private time = Math.random() * 50;
  private sat = 0;
  private down = 0;
  private look = 0;
  private glad = 0;
  private readonly bits = new Map<string, THREE.Object3D>();
  private readonly coats: Array<{shape: THREE.BufferGeometry; solid: number}> =
    [];

  constructor(
    private readonly who: Sort,
    private readonly breed: Breed,
    private readonly yard: Yard,
    private readonly skin: THREE.Material,
    private readonly wet: THREE.Material,
    private readonly fur: number,
  ) {
    const [x, z] = who.at;
    this.at.set(x, 1000, z);
  }

  /** Makes it, a piece at a time, as all of it at once would be a stop. */
  *grow(): Generator<void, void> {
    const {breed, skin, wet, fur, who} = this;
    for (const [k, piece] of breed.pieces.entries()) {
      const made = furred(piece, breed, fur, 31 + k);
      this.coats.push(made);
      const mesh = new THREE.Mesh(made.shape, skin);
      mesh.receiveShadow = true;
      const on = piece.on ? this.bits.get(piece.on)! : this.group;
      const from =
        breed.pieces.find(p => p.name === piece.on)?.at ?? ([0, 0, 0] as const);
      mesh.position.set(
        piece.at[0] - from[0],
        piece.at[1] - from[1],
        piece.at[2] - from[2],
      );
      mesh.userData.rest = mesh.position.clone();
      on.add(mesh);
      this.bits.set(piece.name, mesh);
      yield;
    }
    const head = breed.pieces.find(p => p.name === "head")!.at;
    const {nose, eyes} = breed;
    const ball = (x: number, y: number, z: number, r: number): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), wet);
      m.position.set(x - head[0], y - head[1], z - head[2]);
      this.bits.get("head")!.add(m);
      return m;
    };
    ball(...nose.at, nose.r).scale.set(1.15, 0.85, 0.8);
    ball(eyes.at[0], eyes.at[1], eyes.at[2], eyes.r);
    ball(-eyes.at[0], eyes.at[1], eyes.at[2], eyes.r);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.78).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    shadow.renderOrder = 1;
    shadow.position.y = 0.012;
    this.group.add(shadow);
    this.group.scale.setScalar(who.size);
  }

  /** Off to a place, by whatever way there is; `runs`, as fast as it can. */
  send(x: number, z: number, runs: boolean): void {
    this.search = this.yard.way(this.at, x, z);
    this.path = [];
    this.runs = runs;
  }

  get free(): boolean {
    return !this.busy && !this.met && this.mood !== "go" && !this.search;
  }

  /** Out of the way of a car, if it has to be. `started` is that somebody has
   *  just got into it. Whether it is busy with that. */
  flee(car: Coming, started: boolean, dt: number): void {
    const {at} = this;
    this.met = false;
    this.fled -= dt;
    const near = Math.hypot(at.x - car.at.x, at.z - car.at.z) < SHY.start;
    if (!(started && near) && !(this.fled < 0 && inWay(car, at.x, at.z))) {
      return;
    }
    this.fled = SHY.again;
    // Already off to somewhere that will do.
    const end = this.path[this.path.length - 1];
    if (this.runs && end && !inWay(car, end.x, end.z)) {
      return;
    }
    const to = refuge(car, at.x, at.z, DOGS.haunts);
    if (to) {
      this.send(to[0], to[1], true);
    }
  }

  /** Sat down in front of somebody. */
  get waits(): boolean {
    return this.met && this.mood === "sit" && this.speed < 0.4;
  }
  get going(): boolean {
    return this.search !== null || this.path.length > 0;
  }

  /** At a run by those places, one after another. */
  follow(path: ReadonlyArray<{readonly x: number; readonly z: number}>): void {
    this.search = null;
    this.path = [...path];
    this.runs = true;
    this.met = false;
    this.mood = path.length > 0 ? "go" : "stand";
  }

  /** Not busy any more; and up to them with it, if they are still `here`. */
  done(here: boolean): void {
    this.busy = false;
    this.search = null;
    this.met = here;
    this.runs = true;
    if (!here) {
      this.rest();
    }
  }

  private find(): void {
    const until = performance.now() + DOGS.slice;
    let step = this.search!.next();
    while (!step.done && performance.now() < until) {
      step = this.search!.next();
    }
    if (step.done) {
      this.search = null;
      this.path = step.value ? step.value.slice(1) : [];
      this.mood = this.path.length > 0 ? "go" : this.mood;
    }
  }

  private rest(): void {
    this.path = [];
    const r = Math.random();
    this.mood = r < 0.4 ? "sniff" : r < 0.75 ? "stand" : "sit";
    this.wait = some(DOGS.rests);
  }

  /** Whoever is about, if they have stopped near enough to be gone and met. */
  private greet(feet: THREE.Vector3, still: boolean, far: number): void {
    const {meets, leaves} = DOGS;
    const {sits} = this.who;
    const level = Math.abs(feet.y - this.at.y) < 2;
    if (this.met && (far > leaves || !level)) {
      this.met = false;
      this.rest();
    } else if (!this.met && still && level && far < meets) {
      this.met = true;
      this.search = null;
      this.runs = true;
    }
    if (this.met) {
      this.path = far > sits ? [feet] : [];
      this.mood = far > sits ? "go" : "sit";
      if (far < sits + 0.5 && this.time > this.barked) {
        this.barked = this.time + some(DOGS.barks);
        this.onBark();
      }
    }
  }

  /** `other` is the other dog, which it keeps off. */
  update(
    feet: THREE.Vector3,
    still: boolean,
    other: Dog,
    far: number,
    dt: number,
  ): void {
    const {at, who} = this;
    this.time += dt;
    this.wait -= dt;
    if (!this.busy) {
      this.greet(feet, still, far);
    }
    if (this.search) {
      this.find();
    }
    let want = 0;
    const next = this.path[0];
    if (this.mood === "go" && next) {
      const dx = next.x - at.x;
      const dz = next.z - at.z;
      const off = Math.hypot(dx, dz);
      if (off < (this.runs ? 0.45 : 0.25)) {
        this.path.shift();
        if (this.path.length === 0) {
          this.rest();
        }
      }
      const turn = turnTo(this.yaw, Math.atan2(dx, dz));
      this.yaw += turn * (1 - Math.exp(-(this.runs ? 8 : 5) * dt));
      // Up to somebody, and not into them.
      const ease = this.met ? Math.min(1, (off - who.sits + 0.5) / 2) : 1;
      const top = (this.runs ? who.runs : who.walks) * ease;
      want = top * Math.max(0.05, Math.cos(turn));
    } else if (this.met) {
      const way = Math.atan2(feet.x - at.x, feet.z - at.z);
      this.yaw += turnTo(this.yaw, way) * (1 - Math.exp(-5 * dt));
    }
    this.speed += (want - this.speed) * (1 - Math.exp(-6 * dt));
    at.x += Math.sin(this.yaw) * this.speed * dt;
    at.z += Math.cos(this.yaw) * this.speed * dt;
    const keep = (x: number, z: number, room: number): void => {
      const [dx, dz] = [at.x - x, at.z - z];
      const d = Math.hypot(dx, dz) || 1;
      if (d < room) {
        // A bit to one side as well, if it is in a hurry to get past.
        const hurries = (this.busy || this.met) && this.mood === "go";
        const by = hurries ? 0.5 : 0;
        at.x += ((dx - dz * by) / d) * (room - d);
        at.z += ((dz + dx * by) / d) * (room - d);
      }
    };
    keep(other.at.x, other.at.z, DOGS.apart);
    keep(feet.x, feet.z, DOGS.apart);
    for (const {x, z} of this.yard.cats) {
      keep(x, z, DOGS.apart);
    }
    for (const {at: thing, yaw, spec} of this.yard.things()) {
      // From the nearest of the line down the middle of it.
      const {long, wide} = spec.bumpers;
      const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
      const most = Math.max(0, long - wide);
      const on = THREE.MathUtils.clamp(
        (at.x - thing.x) * fx + (at.z - thing.z) * fz,
        -most,
        most,
      );
      keep(thing.x + fx * on, thing.z + fz * on, wide + DOGS.car);
    }
    at.y = this.yard.floor(at.x, at.z, at.y);
    const {high, near} = DOGS.tag;
    const beside = far < near && Math.abs(feet.y - at.y) < near;
    this.tag = beside ? this.over.copy(at) : null;
    this.over.y += high * who.size;
    this.group.position.copy(at);
    this.group.rotation.y = this.yaw;
    this.pose(feet, dt);
  }

  // What follows is for a dog that is told what to do: see roger.ts.

  get head(): THREE.Object3D {
    return this.bits.get("head")!;
  }
  /** How far into a stride it is, and how fast it is going, up to 1. */
  get steps(): number {
    return this.stride;
  }
  get pace(): number {
    return Math.min(1, this.speed / this.who.runs);
  }

  /** That much nearer to a spot, or slowing down if there is none. */
  goFor(
    next: readonly [number, number] | null,
    top: number,
    turns: number,
    dt: number,
  ): void {
    const {at} = this;
    this.time += dt;
    let want = 0;
    if (next) {
      const way = Math.atan2(next[0] - at.x, next[1] - at.z);
      const turn = turnTo(this.yaw, way);
      this.yaw += turn * (1 - Math.exp(-turns * dt));
      want = top * Math.max(0.08, Math.cos(turn));
    }
    this.speed += (want - this.speed) * (1 - Math.exp(-(next ? 6 : 12) * dt));
    at.x += Math.sin(this.yaw) * this.speed * dt;
    at.z += Math.cos(this.yaw) * this.speed * dt;
  }

  face(x: number, z: number, dt: number): void {
    const turn = turnTo(this.yaw, Math.atan2(x, z));
    this.yaw += turn * (1 - Math.exp(-6 * dt));
  }

  /** `greets` is that it is with somebody, and looks up at them. */
  act(mood: "go" | "sit", greets: boolean): void {
    this.mood = mood;
    this.met = greets;
    this.runs = mood === "go";
  }

  /** Down on the floor there, however high that is, and seen to be. */
  settle(feet: THREE.Vector3, floor: number, far: number, dt: number): void {
    const {at, who} = this;
    // Up on to a deck in a bound, and not at once.
    at.y =
      Math.abs(at.y - floor) > 3
        ? floor
        : at.y + (floor - at.y) * (1 - Math.exp(-16 * dt));
    this.tag = far < DOGS.tag.near ? this.over.copy(at) : null;
    this.over.y += DOGS.tag.high * who.size;
    this.group.position.copy(at);
    this.group.rotation.y = this.yaw;
    this.pose(feet, dt);
  }

  /** Whether it is somewhere to do something, and has waited long enough. */
  get bored(): boolean {
    return this.free && this.wait < 0;
  }

  /** Nearer than `thick` all of its fur is drawn, and beyond `bare` none. */
  thin(far: number): void {
    const {thick, bare} = DOGS.fur;
    const much = THREE.MathUtils.clamp((bare - far) / (bare - thick), 0, 1);
    for (const {shape, solid} of this.coats) {
      const tufts = Math.round(((shape.index!.count - solid) / 6) * much);
      shape.setDrawRange(0, solid + tufts * 6);
    }
  }

  private pose(feet: THREE.Vector3, dt: number): void {
    const {time, who} = this;
    const bit = (name: string): THREE.Object3D | undefined =>
      this.bits.get(name);
    const ease = (now: number, to: number, rate: number): number =>
      now + (to - now) * (1 - Math.exp(-rate * dt));
    this.sat = ease(this.sat, this.mood === "sit" ? 1 : 0, 6);
    this.down = ease(this.down, this.mood === "sniff" ? 1 : 0, 5);
    this.glad = ease(this.glad, this.met ? 1 : this.runs ? 0.5 : 0.12, 4);
    const {sat, down} = this;
    const S = DOGS.sit;
    const going = Math.min(1, this.speed / who.walks);
    const gallops = THREE.MathUtils.smoothstep(
      this.speed,
      who.walks * 1.6,
      who.runs * 0.8,
    );
    this.stride +=
      ((this.speed / THREE.MathUtils.lerp(who.stride, who.bounds, gallops)) *
        Math.PI *
        2 *
        dt) /
      who.size;

    const body = bit("body")!;
    const rest = body.userData.rest as THREE.Vector3;
    const bob = Math.sin(this.stride * (gallops > 0.5 ? 1 : 2));
    const tall = rest.y;
    body.position.y =
      rest.y -
      sat * S.drop * tall +
      going * bob * (0.006 + 0.03 * gallops) -
      down * 0.03 * tall;
    body.position.z = rest.z - sat * S.back * tall;
    body.rotation.x =
      -sat * S.pitch +
      down * 0.1 +
      gallops * 0.16 * Math.sin(this.stride + 0.9);
    body.rotation.z = 0.05 * this.glad * Math.sin(time * 17) * (1 - gallops);

    let look = 0;
    let up = 0;
    if (this.met) {
      const way = Math.atan2(feet.x - this.at.x, feet.z - this.at.z);
      look = THREE.MathUtils.clamp(turnTo(this.yaw, way), -1, 1);
      up = 0.45;
    } else if (this.mood !== "go") {
      look = 0.7 * Math.sin(time * 0.5) * Math.sin(time * 0.27 + 1);
    }
    this.look = ease(this.look, look, 5);
    const head = bit("head")!;
    const nose = down * (1.05 + 0.08 * Math.sin(time * 9));
    head.rotation.set(
      nose + sat * S.pitch * 0.9 - (this.met ? up : 0) * sat,
      this.look,
      // Its head on one side, now and then.
      this.met ? 0.28 * Math.sin(time * 0.8) * Math.sin(time * 0.31) : 0,
    );
    head.position.y = (head.userData.rest as THREE.Vector3).y - down * 0.09;
    head.position.z = (head.userData.rest as THREE.Vector3).z + down * 0.05;

    const wag =
      Math.sin(time * (6 + 11 * this.glad)) * (0.12 + this.glad * 0.6);
    for (const name of ["tail", "tip"]) {
      const tail = bit(name);
      if (tail) {
        tail.rotation.y = wag * 0.5;
        tail.rotation.z = -wag;
        tail.rotation.x = gallops * -0.5 + (name === "tail" ? sat * 0.35 : 0);
      }
    }
    for (const side of ["L", "R"]) {
      const s = side === "L" ? 1 : -1;
      bit(`ear${side}`)!.rotation.set(
        -gallops * 0.4 * (1 + bob),
        0,
        s * (0.05 * Math.sin(time * 1.3 + s) + gallops * 0.5 * Math.abs(bob)),
      );
      for (const hind of [false, true]) {
        // Walking, one from each corner; and in bounds, the front two and
        // then the back two.
        const trot = s > 0 === hind ? 0 : Math.PI;
        const bound = (hind ? Math.PI * 0.9 : 0) + s * 0.25;
        const a = this.stride + THREE.MathUtils.lerp(trot, bound, gallops);
        const far = going * (0.42 + 0.35 * gallops);
        const swing = Math.sin(a) * far;
        const lift = going * Math.max(0, Math.cos(a));
        const [top, low] = hind ? ["thigh", "shank"] : ["arm", "fore"];
        const folds = hind ? S.hind : S.fore;
        bit(top + side)!.rotation.x =
          -swing - lift * (hind ? 0.35 : 0.3) + sat * folds[0] - down * 0.1;
        bit(low + side)!.rotation.x =
          lift * (hind ? 0.8 : 0.95) + sat * folds[1];
      }
    }
  }
}

export class Dogs {
  readonly group = new THREE.Group();
  /** Told when one barks, and how big it is. */
  onBark: (size: number) => void = () => {};
  readonly all: Array<Dog> = [];
  private making: Generator<void, void> | null = null;
  private made = false;
  private was: Coming | null = null;
  /** Monty, and the stick that is thrown for him. */
  fetching: Fetching | null = null;

  /** `fur` is how much of their coats this device can draw, up to 1. */
  constructor(
    private readonly yard: Yard,
    private readonly fur: number,
  ) {}

  /** Made when somebody first comes near, as they are not to be seen from
   *  anywhere else. */
  private *make(): Generator<void, void> {
    const shared = {vertexColors: true, defines: {NO_FIGURE: ""}};
    const skin = dress(
      new THREE.MeshStandardMaterial({
        ...shared,
        map: hairs(),
        alphaTest: DOGS.fur.cut,
        roughness: 0.93,
        side: THREE.DoubleSide,
      }),
      COAT,
    );
    const wet = new THREE.MeshStandardMaterial({
      color: 0x0d0a09,
      roughness: 0.16,
    });
    for (const [k, who] of DOGS.all.entries()) {
      const breed = who.breed === "curly" ? CURLY : YORKIE;
      const dog = new Dog(who, breed, this.yard, skin, wet, this.fur);
      dog.onBark = () => this.onBark(who.size * (k ? 0.75 : 1));
      yield* dog.grow();
      this.all.push(dog);
      this.group.add(dog.group);
      if (who.breed === "curly") {
        this.fetching = new Fetching(dog, this.yard);
        this.group.add(this.fetching.group);
      }
    }
  }

  /** Whether there is a stick to be thrown. */
  get ready(): boolean {
    return this.group.visible && this.fetching?.ready === true;
  }

  /** Where the name of one goes, while somebody is beside it. */
  tag(k: number): THREE.Vector3 | null {
    const dog = this.all[k];
    return this.group.visible && dog?.tag ? dog.tag : null;
  }

  /** `car` is one that they have got into; and `there`, that they are on their
   *  own two feet. */
  update(
    feet: THREE.Vector3,
    yaw: number,
    still: boolean,
    there: boolean,
    person: Person,
    car: Coming | null,
    dt: number,
  ): void {
    const {middle, seenFrom, haunts, chases} = DOGS;
    const near = Math.hypot(feet.x - middle[0], feet.z - middle[1]) < seenFrom;
    this.group.visible = near && this.made;
    if (!near || dt === 0) {
      return;
    }
    if (!this.made) {
      this.making ??= this.make();
      this.made = this.making.next().done === true;
      return;
    }
    const [a, b] = this.all;
    const started = car !== null && car !== this.was;
    this.was = car;
    for (const dog of this.all) {
      const other = dog === a ? b : a;
      const far = Math.hypot(feet.x - dog.at.x, feet.z - dog.at.z);
      if (car) {
        dog.flee(car, started, dt);
      }
      const fetching = dog === this.fetching?.dog ? this.fetching : null;
      fetching?.think(feet, yaw, there, still, far, dt);
      dog.update(feet, still, other, far, dt);
      fetching?.carry(person, dt);
      dog.thin(far);
      if (dog.bored) {
        const away = haunts.filter(
          ([x, z]) =>
            Math.hypot(x - dog.at.x, z - dog.at.z) > 4 &&
            !(car && inWay(car, x, z, SHY.spare)),
        );
        if (away.length === 0) {
          continue;
        }
        const [x, z] = away[Math.floor(Math.random() * away.length)];
        const chase = Math.random() < chases && other.free;
        dog.send(x, z, chase);
        if (chase) {
          other.send(x + 0.8, z + 0.4, true);
        }
      }
    }
  }
}
