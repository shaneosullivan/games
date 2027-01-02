import * as THREE from "three";
import {BAKERY} from "../config";
import {Bag} from "./bag";
import {Bits, type Under} from "./bits";
import {
  BOWL,
  type Colour,
  DEEP,
  FINE,
  BITS,
  KINDS,
  SLOTS,
  WIDE,
  type What,
  batter,
  turned,
  unmixed,
  vessel,
} from "./bowl";
import type {Asks, Cook, Dish, Finger, Kit, Meal, Pick} from "./cook";
import {starsFor} from "./cook";
import {Stream} from "./food";
import {Garnish} from "./garnish";

// Whatever goes in the oven. All of it is picked up and held over the bowl, and
// tips out for as long as it is there; then it is stirred with a finger, put in
// its tin with the piping bag, and baked. What tin that is, and what goes on top
// of it once it is out, is for each of them to say: muffins, banana bread, cake,
// crumble.

const B = BAKERY.bakes;
const TINS = BAKERY.views.tins.at;
const OVEN = BAKERY.views.oven.at;
export const PLATE = BAKERY.views.plate.at;

export const hit = new THREE.Vector3();
export const from = new THREE.Vector3();
export const going = new THREE.Vector3();
const OVER = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const TABLE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

interface Thing {
  what: What;
  group: THREE.Group;
  home: THREE.Vector3;
  tip: number;
  in: number;
  owed: number;
}

export type Stage =
  "mash" | "tip" | "stir" | "fill" | "dress" | "in" | "bake" | "out" | "top";

export interface Plan {
  /** How much of each goes in, as a share of the bowl. */
  wants: Partial<Record<What, number>>;
  /** What it is all like once it is mixed, and what the bits in it are. */
  even: Colour;
  dots: Colour;
  /** ...and as it comes out of the bag. */
  runs: number;
  /** Seconds in the oven to be done. */
  takes: number;
  /** Whether none of it is done with the bag: once it is stirred it is put on by
   *  hand. */
  byHand?: boolean;
  /** Whether what goes on it is put there before it is baked. */
  dressed?: boolean;
  /** Whether icing is poured over it, and not put on with the bag. */
  covers: boolean;
  /** Whether it is never smooth, but crumbs. */
  crumbly?: boolean;
  /** Where the tip of the bag is held, over whatever the tin stands on. */
  tip: number;
  says: {
    /** If that is not with a spoon. */
    stir?: string;
    fill: string;
    enough: string;
    over: string;
    watch: string;
    rises: string;
    ready: string;
    burns: string;
    out: string;
  };
}

/** What is under the bag: how high, and whether that is where it should go. */
export interface Mouth {
  x: number;
  z: number;
  down: number;
  in: boolean;
  /** How much further up the bag has to be than it is for the rest. */
  up?: number;
  /** None comes out until it is over something. */
  waits?: boolean;
}

export abstract class Bake implements Cook {
  readonly group = new THREE.Group();
  dish: Dish | null = null;
  asks: Asks = {view: "mix", hint: ""};
  stage: Stage = "tip";
  readonly things: Array<Thing> = [];
  /** The oven's door and its light: the kitchen shows them. */
  readonly oven = {open: 0, lit: 0};
  readonly mix = unmixed();
  readonly look = {done: {value: 0}, seed: {value: Math.random() * 9}};
  readonly tray = new THREE.Group();
  readonly bag = new Bag();
  readonly garnish: Garnish;
  slops = 0;
  /** How full the bowl is. */
  protected level = 0;
  protected clock = 0;
  protected baked = 0;
  protected pressed = false;
  protected finish = false;
  /** Where the hand is: over the bowl, over the tin, or over the plate. */
  protected readonly at = new THREE.Vector3();
  protected readonly powder: Bits;
  protected readonly lumps: Bits;
  protected readonly bowl: THREE.Mesh;
  private held: Thing | null = null;
  private readonly stream = new Stream(0xfdfdf8);
  protected readonly surface: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  protected readonly spoon = new THREE.Group();
  private stirring: {x: number; z: number} | null = null;
  private readonly spoonAt = new THREE.Vector2(0.05, 0);
  private wound = 0;
  private readonly spills = new THREE.Group();

  constructor(
    protected readonly kit: Kit,
    protected readonly plan: Plan,
  ) {
    const {group} = this;
    this.lay();
    this.bowl = turned(
      [
        [0, 0],
        [0.055, 0],
        [0.058, 0.006],
        [0.1, 0.045],
        [WIDE + 0.004, DEEP],
        [WIDE + 0.008, DEEP + 0.004],
        [WIDE - 0.001, DEEP + 0.002],
        [0.095, 0.05],
        [0.05, 0.012],
        [0, 0.01],
      ],
      {color: 0xe9dfc9, roughness: 0.25},
      64,
    );
    this.bowl.position.set(BOWL[0], 0, BOWL[1]);
    this.surface = new THREE.Mesh(
      new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
      batter(plan.even, plan.dots, this.mix, plan.crumbly),
    );
    this.surface.receiveShadow = true;
    this.surface.position.set(BOWL[0], 0, BOWL[1]);

    const wood = new THREE.MeshStandardMaterial({
      color: 0xc79155,
      roughness: 0.6,
    });
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0065, 0.22, 10),
      wood,
    );
    stick.position.y = 0.12;
    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.021, 20, 12), wood);
    scoop.scale.set(1, 1.35, 0.35);
    stick.castShadow = scoop.castShadow = true;
    this.spoon.add(stick, scoop);
    this.spoon.visible = false;
    this.bag.colour(plan.runs);

    // Nothing drops in the bowl but what goes into it.
    const floor = (x: number, _y: number, z: number): Under =>
      Math.hypot(x - BOWL[0], z - BOWL[1]) < WIDE
        ? {y: this.levelAt(), eats: true}
        : {y: 0};
    this.powder = new Bits(
      {
        shape: new THREE.IcosahedronGeometry(0.0026, 0),
        r: 0.0026,
        bounce: 0,
        rough: 1,
        most: 340,
      },
      floor,
    );
    this.lumps = new Bits(
      {
        shape: new THREE.IcosahedronGeometry(0.0085, 2),
        r: 0.0085,
        bounce: 0.35,
        most: 30,
      },
      floor,
    );
    this.garnish = new Garnish(
      kit.sound,
      (x, z) => {
        const on =
          this.stage === "top" ? this.on(x - PLATE[0], z - PLATE[2]) : null;
        return on === null ? null : on + 0.011;
      },
      {
        ...(plan.covers && {
          cover: (colour: number, much: number) => this.pourOver(colour, much),
        }),
        uncover: (x, z, much) => this.rubOff(x - PLATE[0], z - PLATE[2], much),
        wipe: (x, z, r) => this.wipeOff(x - PLATE[0], z - PLATE[2], r),
      },
    );
    this.tray.add(this.spills);
    this.tray.position.set(...this.shelf);
    group.add(
      this.bowl,
      this.surface,
      this.spoon,
      this.tray,
      this.bag.group,
      this.stream.mesh,
      this.powder.mesh,
      this.lumps.mesh,
      this.garnish.group,
    );
  }

  /** Stands everything that it wants round the bowl, in place of what was. */
  protected lay(): void {
    const {group, things, plan} = this;
    for (const thing of things.splice(0)) {
      group.remove(thing.group);
    }
    const all = Object.keys(plan.wants) as Array<What>;
    all.forEach((what, k) => {
      const [x, z] =
        SLOTS[Math.round((k / (all.length - 1)) * (SLOTS.length - 1))];
      const one = vessel(what);
      const home = new THREE.Vector3(x, 0, z);
      one.position.copy(home);
      group.add(one);
      things.push({what, group: one, home, tip: 0, in: 0, owed: 0});
    });
  }

  /** Where the bag is over the tin, which is at nothing. */
  protected abstract mouth(x: number, z: number): Mouth;
  /** What comes out of the bag in `dt` goes in there. */
  protected abstract pipe(x: number, z: number, dt: number): void;
  protected abstract get filled(): {any: boolean; all: boolean; over: boolean};
  /** From 0 to 1, how much has been used of what is in the bag. */
  protected abstract get used(): number;
  /** The tin as it is now, risen so much. */
  protected abstract rising(rise: number, dt: number): void;
  /** How high what it is put down on is, over the plate. */
  protected get stands(): number {
    return 0;
  }
  /** What else there is to choose while it goes in the tin. */
  protected filling(): Partial<Asks> {
    return {};
  }
  /** Back to an empty tin, with more of it in the bag. */
  protected another(): void {
    const {tray, garnish} = this;
    this.stage = "fill";
    this.clock = 0;
    this.pressed = false;
    this.look.done.value = 0;
    this.at.set(TINS[0], this.plan.tip, TINS[2]);
    garnish.choose("");
    // Or the jug would be left hanging there.
    garnish.step(0);
    this.spills.clear();
    this.spills.visible = true;
    tray.add(this.spills);
    // All of that is in the bag by now.
    this.bowl.visible = false;
    this.level = 0;
  }
  /** Out of the tin and on to the plate. */
  protected abstract served(): void;
  /** What is going on up there, once it is on the plate. */
  protected topping(_dt: number): void {}
  protected abstract tops(): {
    hint: string;
    tools: Array<Pick>;
    picks?: Array<Pick>;
  };
  /** How high it is there, above the plate, or nothing where there is only
   *  that. */
  protected abstract on(x: number, z: number): number | null;
  protected pourOver(_colour: number, _dt: number): void {}
  /** The icing is being rubbed off, from there. Whether there was any. */
  protected rubOff(_x: number, _z: number, _dt: number): boolean {
    return false;
  }
  /** Anything else of its own that a sponge takes off. Whether it did. */
  protected wipeOff(_x: number, _z: number, _r: number): boolean {
    return false;
  }
  protected abstract marks(): Dish["marks"];
  /** The bag, when what it has in it is icing. */
  protected icing(_dt: number): {at: THREE.Vector3; on: boolean} | null {
    return null;
  }
  /** Something else to do with one of those than to take it in the hand. Whether
   *  it was. */
  protected does(_id: string): boolean {
    return false;
  }
  /** Before anything is tipped in. Whether that is over. */
  protected mash(_dt: number): boolean {
    return true;
  }
  /** Where the bag goes for a finger that is there. */
  protected aims(x: number, z: number): Mouth {
    return this.mouth(x, z);
  }
  protected dressDown(_finger: Finger): void {}
  protected dressMove(_finger: Finger): void {}
  protected dressUp(): void {}
  protected dress(_dt: number): void {}
  protected dressing(): Asks {
    return {view: "tins", hint: ""};
  }
  protected mashDown(_finger: Finger): void {}
  protected mashing(): Asks {
    return {view: "mix", hint: ""};
  }

  /** Where the tray waits until it is wanted: further along the worktop. */
  private readonly shelf = [-0.58, 0, 0.0] as const;

  protected levelAt(): number {
    return 0.012 + 0.066 * Math.min(1, this.level);
  }

  down(finger: Finger): void {
    this.pressed = true;
    if (this.stage === "mash") {
      this.mashDown(finger);
    } else if (this.stage === "tip") {
      const far = (t: Thing): number =>
        finger.ray.distanceToPoint(hit.copy(t.group.position).setY(0.05));
      const left = this.things.filter(t => t.in < 1);
      left.sort((a, b) => far(a) - far(b));
      if (left[0] && far(left[0]) < 0.085) {
        this.held = left[0];
        this.kit.sound.clink();
      }
    } else if (this.stage === "top") {
      this.garnish.down(finger);
    } else if (this.stage === "dress") {
      this.dressDown(finger);
      return;
    }
    this.move(finger);
  }

  move(finger: Finger): void {
    if (this.held) {
      OVER.constant = -BOWL[1];
      if (finger.ray.intersectPlane(OVER, hit)) {
        this.at.set(hit.x, Math.max(0.02, hit.y), BOWL[1]);
      }
    } else if (this.stage === "mash") {
      if (this.flat(finger, 0.03)) {
        this.at.copy(hit);
      }
    } else if (this.stage === "stir") {
      if (this.flat(finger, this.levelAt())) {
        const [x, z] = [hit.x - BOWL[0], hit.z - BOWL[1]];
        const k = Math.min(1, 0.078 / Math.max(1e-4, Math.hypot(x, z)));
        this.stirring = {x: x * k, z: z * k};
      }
    } else if (this.stage === "fill") {
      if (this.flat(finger, 0.035)) {
        this.at.set(hit.x, this.plan.tip, hit.z);
      }
    } else if (this.stage === "dress") {
      this.dressMove(finger);
    } else if (this.stage === "top") {
      this.garnish.move(finger);
    }
  }

  /** Where the finger is, on something that lies this high. */
  protected flat(finger: Finger, high: number): boolean {
    TABLE.constant = -high;
    return finger.ray.intersectPlane(TABLE, hit) !== null;
  }

  up(): void {
    this.held = null;
    this.stirring = null;
    this.pressed = false;
    if (this.stage === "top") {
      this.garnish.up();
    } else if (this.stage === "dress") {
      this.dressUp();
    }
  }

  never(): void {
    if (this.stage === "top") {
      this.garnish.drop();
    }
    this.up();
  }

  pick(id: string): void {
    const {kit} = this;
    if (id === "bake") {
      this.stage = "in";
      this.clock = 0;
      kit.sound.whoosh();
    } else if (id === "out") {
      this.stage = "out";
      this.clock = 0;
      this.baked = this.look.done.value;
      kit.sound.ding();
    } else if (id === "eat") {
      this.finish = true;
      this.garnish.done();
      this.clock = 0;
    } else if (!this.does(id)) {
      this.garnish.choose(id);
    }
  }

  step(dt: number): void {
    this.clock += dt;
    this.carry(dt);
    let bag: THREE.Vector3 | null = null;
    let squeezed = false;
    if (this.stage === "mash" && this.mash(dt)) {
      this.stage = this.things.length ? "tip" : "fill";
      this.clock = 0;
      this.at.set(TINS[0], this.plan.tip, TINS[2]);
    }
    if (this.stage === "stir") {
      this.stir(dt);
    } else if (this.stage === "fill") {
      squeezed = this.fill(dt);
      bag = this.plan.byHand ? null : going.copy(this.over());
    } else if (this.stage !== "tip") {
      this.spoon.visible = false;
      this.stream.show(null);
    }
    if (this.stage === "dress") {
      this.dress(dt);
    }
    this.bake(dt);
    if (this.stage === "top") {
      this.garnish.step(dt);
      this.topping(dt);
      const ice = this.finish ? null : this.icing(dt);
      if (ice) {
        bag = ice.at;
        squeezed = ice.on;
      }
      if (this.finish && this.clock > 0.4 && !this.dish) {
        const marks = this.marks();
        this.dish = {marks, stars: starsFor(marks)};
      }
    }
    if (bag && !this.bag.group.visible) {
      // From up out of sight, the first time.
      this.bag.put(from.copy(bag).add(hit.set(0.12, 0.25, 0)));
    }
    this.bag.step(dt, bag, squeezed, 1 - this.used);
    this.rising(
      THREE.MathUtils.smoothstep(this.look.done.value, 0.12, 0.85),
      dt,
    );
    this.powder.step(dt);
    this.lumps.step(dt);
    const {surface} = this;
    const y = this.levelAt();
    surface.visible = this.level > 0.01;
    surface.position.y = y;
    surface.scale.setScalar(
      0.05 + (WIDE - 0.056) * Math.min(1, (y / DEEP) ** 0.55),
    );
    this.tell();
  }

  /** Where the bag is to be: where the finger is, or right over a case. */
  private over(): THREE.Vector3 {
    const {tray, at, plan} = this;
    const m = this.aims(at.x - tray.position.x, at.z - tray.position.z);
    return from.set(
      tray.position.x + m.x,
      plan.tip + (m.up ?? 0) + (this.pressed ? 0 : 0.03),
      tray.position.z + m.z,
    );
  }

  /** Whatever is in the hand goes with it, and tips once it is over the bowl. */
  private carry(dt: number): void {
    let poured = false;
    for (const thing of this.things) {
      const {group, home, what} = thing;
      const mine = this.held === thing;
      const to = mine ? this.at : home;
      const soon = 1 - Math.exp(-(mine ? 18 : 7) * dt);
      const off = group.position.x - BOWL[0];
      // Tipped from whichever side it was brought in from.
      const side = home.x <= BOWL[0] ? -1 : 1;
      const over = mine && Math.abs(off) < 0.16 && this.at.y > DEEP * 0.7;
      const y = over ? Math.max(to.y, DEEP + 0.075) : to.y;
      group.position.x +=
        ((over ? BOWL[0] + side * 0.07 : to.x) - group.position.x) * soon;
      group.position.y += (y - group.position.y) * soon;
      group.position.z += (to.z - group.position.z) * soon;
      const tips = over && thing.in < 1 ? 1.95 : 0;
      thing.tip += (tips - thing.tip) * (1 - Math.exp(-6 * dt));
      group.rotation.z = side * thing.tip;
      if (thing.tip < 1.15 || !over) {
        continue;
      }
      // Out over the edge of it.
      const {colour, rate} = KINDS[what];
      const reach = what === "milk" ? 0.1 : 0.05;
      from.set(
        group.position.x - side * reach * Math.sin(thing.tip) * 0.95,
        group.position.y + reach * Math.cos(thing.tip) + 0.01,
        BOWL[1],
      );
      const fine = FINE.includes(what);
      const much = Math.min(1 - thing.in, dt / (what === "butter" ? 0.7 : 1.5));
      thing.in += much;
      this.level += much * this.plan.wants[what]!;
      if (what === "milk") {
        poured = true;
        this.stream.show(from, this.levelAt(), 0.005, colour);
        this.kit.sound.pouring(0.7);
      } else {
        thing.owed += rate * dt;
        while (thing.owed > 1) {
          thing.owed--;
          going.set(
            -side * 0.1 + (Math.random() - 0.5) * 0.22,
            -0.1,
            (Math.random() - 0.5) * 0.22,
          );
          const big = {butter: 1.5, chips: 0.7}[what as "butter"] ?? 1;
          (fine ? this.powder : this.lumps).drop(
            from,
            going,
            colour,
            (0.7 + Math.random() * 0.6) * big,
          );
        }
        if (fine) {
          this.kit.sound.pouring(0.25, true);
        } else if (Math.random() < dt * 12) {
          this.kit.sound.pop();
        }
      }
      if (BITS.includes(what)) {
        this.mix.dots.value = thing.in;
      } else if (what in this.mix) {
        this.mix[what as "flour"].value = thing.in;
      } else if (what !== "sugar") {
        // Whatever else there is, is for the taste, as cocoa is.
        this.mix.cocoa.value = thing.in;
      }
      if (thing.in >= 1) {
        this.held = null;
        this.kit.sound.clink();
        if (this.things.every(t => t.in >= 1)) {
          this.stage = "stir";
          this.clock = 0;
        }
      }
    }
    if (this.stage === "tip" && !poured) {
      this.stream.show(null);
    }
  }

  private stir(dt: number): void {
    const {spoon, spoonAt, stirring, mix} = this;
    spoon.visible = true;
    this.stream.show(null);
    const was = Math.atan2(spoonAt.y, spoonAt.x);
    const [px, pz] = [spoonAt.x, spoonAt.y];
    if (stirring) {
      // The batter is thick, and the spoon is a little behind the finger.
      const soon = 1 - Math.exp(-14 * dt);
      spoonAt.x += (stirring.x - spoonAt.x) * soon;
      spoonAt.y += (stirring.z - spoonAt.y) * soon;
    }
    const now = Math.atan2(spoonAt.y, spoonAt.x);
    const turn = Math.atan2(Math.sin(now - was), Math.cos(now - was));
    const fast = Math.hypot(spoonAt.x - px, spoonAt.y - pz) / dt;
    const r = spoonAt.length();
    // It goes round after the spoon, and then slows down.
    this.wound +=
      (turn * Math.min(1, r / 0.03) - this.wound) * (1 - Math.exp(-4 * dt));
    mix.turned.value += this.wound * 0.35;
    mix.mixed.value = Math.min(
      1,
      mix.mixed.value + (fast * dt) / (0.055 * Math.PI * 2 * B.stirs),
    );
    spoon.position.set(
      BOWL[0] + spoonAt.x,
      this.levelAt(),
      BOWL[1] + spoonAt.y,
    );
    spoon.rotation.set(-0.35 + spoonAt.y * 2, 0, -0.25 - spoonAt.x * 3.2);
    if (fast > 0.1) {
      this.kit.sound.pouring(Math.min(0.5, fast * 0.5), true);
    }
    // Any quicker than that and it is over the side.
    if (fast > 1.15 && Math.random() < dt * 30) {
      this.slops++;
      from.set(spoon.position.x, DEEP + 0.01, spoon.position.z);
      going.set(spoonAt.x * 9, 0.75, spoonAt.y * 9);
      this.powder.drop(from, going, this.plan.runs, 1.9);
    }
    if (mix.mixed.value >= 1) {
      this.stage = this.plan.byHand ? "dress" : "fill";
      this.clock = 0;
      this.stirring = null;
      this.at.set(TINS[0], this.plan.tip, TINS[2]);
      this.kit.sound.cheer();
    }
  }

  /** With the bag. Whether any is coming out of it. */
  private fill(dt: number): boolean {
    const {tray, bag, plan} = this;
    this.spoon.visible = false;
    // The bowl goes to one side and the tray comes in front of them.
    this.shift(THREE.MathUtils.smoothstep(this.clock, 0, 0.9));
    if (!this.pressed || this.clock < 1 || this.used >= 1) {
      this.stream.show(null);
      return false;
    }
    // It comes down under where the bag has got to, and not the finger.
    const [x, z] = [bag.tip.x - tray.position.x, bag.tip.z - tray.position.z];
    const {down, in: good, waits} = this.mouth(x, z);
    if (waits) {
      this.stream.show(null);
      return false;
    }
    this.stream.show(from.copy(bag.tip), down, 0.0044, plan.runs);
    this.kit.sound.pouring(0.45);
    if (good) {
      this.pipe(x, z, dt);
    } else if (Math.random() < dt * 60) {
      this.slops += 0.2;
      this.splat(
        x + (Math.random() - 0.5) * 0.02,
        down,
        z + (Math.random() - 0.5) * 0.02,
      );
    }
    return true;
  }

  /** What has missed lies where it fell. */
  private splat(x: number, y: number, z: number): void {
    if (this.spills.children.length > 60) {
      return;
    }
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.005 + Math.random() * 0.004, 10, 6),
      new THREE.MeshStandardMaterial({color: this.plan.runs, roughness: 0.4}),
    );
    m.scale.y = 0.3;
    m.position.set(x, y, z);
    this.spills.add(m);
  }

  protected shift(t: number): void {
    const {tray, surface, bowl} = this;
    bowl.position.x = BOWL[0] - 0.36 * t;
    bowl.position.z = BOWL[1] - 0.05 * t;
    surface.position.x = bowl.position.x;
    surface.position.z = bowl.position.z;
    tray.position.set(
      this.shelf[0] + (TINS[0] - this.shelf[0]) * t,
      0,
      this.shelf[2] + (TINS[2] - this.shelf[2]) * t,
    );
    if (t < 1) {
      this.powder.clear();
      this.lumps.clear();
    }
  }

  private bake(dt: number): void {
    const {stage, tray, oven, clock} = this;
    const s = THREE.MathUtils.smoothstep;
    const inside = [OVEN[0], OVEN[1] - 0.05, OVEN[2] - 0.02] as const;
    if (stage === "in") {
      oven.open = s(clock, 0.1, 0.7) * (1 - s(clock, 1.9, 2.5));
      oven.lit = s(clock, 0.1, 0.5);
      const over = s(clock, 0.4, 1.3);
      const home = s(clock, 1.2, 1.9);
      tray.position.set(
        TINS[0] + (inside[0] - TINS[0]) * over,
        inside[1] * over,
        TINS[2] + (0.22 - TINS[2]) * over + (inside[2] - 0.22) * home,
      );
      this.spills.visible = false;
      if (clock > 2.5) {
        this.stage = "bake";
        this.clock = 0;
        this.kit.sound.clunk();
      }
    } else if (stage === "bake") {
      this.look.done.value += dt / this.plan.takes;
      this.kit.sound.sizzle(0.06, this.look.done.value > 1.55);
    } else if (stage === "out") {
      oven.open = s(clock, 0, 0.5) * (1 - s(clock, 1.8, 2.4));
      oven.lit = 1 - s(clock, 1.6, 2.4);
      const home = s(clock, 0.5, 1.1);
      const over = s(clock, 1.1, 2.1);
      tray.position.set(
        inside[0] + (PLATE[0] - inside[0]) * over,
        // Up first, if there is something there already.
        inside[1] * (1 - over) + this.stands * s(clock, 0.9, 1.4),
        inside[2] + (0.22 - inside[2]) * home + (PLATE[2] - 0.22) * over,
      );
      if (clock > 2.1) {
        this.stage = "top";
        this.clock = 0;
        this.kit.sound.sizzle(0, false);
        tray.remove(this.spills);
        tray.position.set(PLATE[0], 0.011 + this.stands, PLATE[2]);
        this.served();
        this.kit.sound.clink();
      }
    } else if (stage === "top" && oven.open + oven.lit > 0) {
      oven.open = Math.max(0, oven.open - dt * 2);
      oven.lit = Math.max(0, oven.lit - dt * 2);
    }
  }

  private tell(): void {
    const {stage, things} = this;
    const {says} = this.plan;
    let asks: Asks = {view: "mix", hint: "", picks: []};
    if (stage === "mash") {
      asks = this.mashing();
    } else if (stage === "tip") {
      const left = things.filter(t => t.in < 1).length;
      if (this.held) {
        asks.hint = KINDS[this.held.what].says;
        asks.done = this.held.in;
      } else {
        asks.hint =
          left === things.length
            ? "Pick something up, and hold it over the bowl"
            : left > 1
              ? "And the next. It all goes in"
              : "One more to go in";
      }
    } else if (stage === "stir") {
      asks.hint =
        this.slops > 3 && this.wound > 0.1
          ? "Gently! It is going over the side"
          : (says.stir ?? "Stir it round and round with your finger");
      asks.done = this.mix.mixed.value;
    } else if (stage === "fill") {
      const {any, all, over} = this.filled;
      asks.view = "tins";
      asks.hint = over ? says.over : all ? says.enough : says.fill;
      if (any) {
        asks.picks = this.plan.dressed
          ? [{id: "dress", art: "🥫", says: "Now the sauce"}]
          : [{id: "bake", art: "🔥", says: "Into the oven"}];
      }
      Object.assign(asks, this.filling());
    } else if (stage === "dress") {
      asks = this.dressing();
    } else if (stage === "in") {
      asks.view = this.clock > 0.25 ? "oven" : "tins";
    } else if (stage === "bake") {
      const done = this.look.done.value;
      asks.view = "oven";
      asks.done = Math.min(1, done);
      asks.picks = [{id: "out", art: "🧤", says: says.out}];
      asks.bad = done > 1.45;
      asks.hint =
        done > 1.45
          ? says.burns
          : done > 0.9
            ? says.ready
            : done > 0.3
              ? says.rises
              : says.watch;
    } else if (stage === "out") {
      asks.view = this.clock > 1 ? "plate" : "oven";
    } else {
      asks.view = "plate";
      if (!this.finish) {
        asks.lift = B.lift;
        asks.picks = [{id: "eat", art: "😋", says: "Ready to eat"}];
        Object.assign(asks, this.tops(), {tool: this.garnish.tool});
      }
    }
    if (asks.view === "plate" && this.stands) {
      asks.more = this.stands;
      asks.lift = (asks.lift ?? 0) + this.stands * 0.5;
    }
    this.asks = asks;
  }

  /** What it is like all through. */
  protected abstract readonly inside: number;

  meal(): Meal {
    this.garnish.blow();
    return {
      parts: [this.tray, this.garnish.group],
      lies: (x, z) => {
        const on = this.on(x - PLATE[0], z - PLATE[2]);
        return on === null ? null : on + 0.011;
      },
      inside: this.inside,
    };
  }

  dispose(): void {
    this.kit.sound.sizzle(0, false);
  }
}
