import * as THREE from "three";
import {BAKERY} from "../config";
import {Bake, type Mouth, PLATE, from} from "./bake";
import {type Asks, type Kit, type Meal, near} from "./cook";
import {tools} from "./garnish";
import {FLAVOURS, Tier} from "./tier";
import {Piped} from "./toppings";

// A chocolate cake. Icing is poured over it, and then the bag is theirs to draw on
// it with, and there are strawberries, sprinkles and candles to blow out. Or there
// is another layer to bake and put on top of it, and another on that.

const C = BAKERY.cake;
const BAGS = [0xfffaf0, 0xf58fae, 0xfbe07a, 0x8fd0ee, 0x5a2d18, 0xa8d98a];

export class Cake extends Bake {
  /** From the bottom up. The last of them is the one that is being made. */
  readonly tiers: Array<Tier> = [new Tier(0)];
  readonly piped = new Piped(C.piped);
  /** All of it that is on the plate. */
  private readonly stack = new THREE.Group();
  private bagged = 0;
  /** It has gone all over it, and the rest of it can begin. */
  private iced = false;

  constructor(kit: Kit) {
    super(kit, {
      wants: C.wants,
      even: [0.4, 0.2, 0.1],
      dots: [0.2, 0.1, 0.05],
      runs: 0x6a3a1e,
      takes: C.takes,
      covers: true,
      tip: C.tin.tall + 0.03,
      says: {
        fill: "Hold your finger down, and go round the tin to fill it",
        enough: "That will do nicely! Into the oven with it",
        over: "That is full! It needs room to rise",
        watch: "Watch through the glass as it bakes",
        rises: "Look at it rise!",
        ready: "It is ready! Take it out now",
        burns: "It is burning! Take it out",
        out: "Take it out",
      },
    });
    this.stack.position.set(PLATE[0], 0.011, PLATE[2]);
    this.stack.add(this.piped.mesh);
    this.group.add(this.stack);
    this.tray.add(this.tier.tin, this.tier.group);
  }

  private get tier(): Tier {
    return this.tiers[this.tiers.length - 1];
  }

  /** What is in the tin, or was. */
  get dough() {
    return this.tier.dough;
  }

  protected get stands(): number {
    return this.tier.base;
  }

  protected another(): void {
    const next = new Tier(this.tier.level());
    super.another();
    this.garnish.used.delete("ice");
    this.iced = false;
    this.tiers.push(next);
    this.tray.add(next.tin, next.group);
    this.plan.takes = C.again;
    this.flavoured(FLAVOURS.length > 1 ? this.tiers.length - 1 : 0);
  }

  private flavoured(n: number): void {
    const flavour = FLAVOURS[n % FLAVOURS.length];
    this.tier.of(flavour);
    this.plan.runs = flavour.runs;
    this.bag.colour(flavour.runs);
  }

  protected filling(): Partial<Asks> {
    if (this.tiers.length === 1) {
      return {};
    }
    const now = FLAVOURS.indexOf(this.tier.flavour);
    return {
      ...(this.dough.full < 0.02 && {
        hint: "Pick a flavour, and hold your finger down to fill the tin",
      }),
      tools: FLAVOURS.map(({art, says}, k) => ({id: `mix:${k}`, art, says})),
      tool: `mix:${now}`,
    };
  }

  protected mouth(x: number, z: number): Mouth {
    const high = this.dough.highAt(x, z);
    return {
      x,
      z,
      down: high === null ? 0.001 : high + 0.002,
      in: high !== null,
    };
  }

  protected pipe(x: number, z: number, dt: number): void {
    this.dough.add(x, z, C.pours * dt);
  }

  protected get filled() {
    const {full} = this.dough;
    return {
      any: full > 0.2,
      all: full > C.best[0],
      over: full > C.best[1] + 0.06,
    };
  }

  protected get used(): number {
    return this.stage === "top" ? 0.2 : this.dough.full / 1.05;
  }

  protected rising(rise: number, dt: number): void {
    const {tiers, tier, stage} = this;
    if (stage === "fill" || stage === "in") {
      this.dough.step(dt);
    }
    if (["tip", "stir"].includes(stage)) {
      return;
    }
    for (const one of tiers) {
      const mine = one === tier;
      one.step(dt, mine ? this.look.done.value : null, mine ? rise : 1);
    }
  }

  protected served(): void {
    const {tier, tray, stack} = this;
    tier.baked = this.baked;
    tray.remove(tier.tin);
    stack.add(tier.group);
    tier.group.position.y = tier.base;
    tier.hop.v = 4;
    if (this.tiers.length > 1) {
      this.kit.sound.splat(0.3);
    }
  }

  protected on(x: number, z: number): number | null {
    return this.tier.on(x, z);
  }

  protected pourOver(colour: number, dt: number): void {
    const {tier} = this;
    tier.pour(colour, dt * C.ices);
    if (tier.covering === 1) {
      this.iced = true;
      this.garnish.choose("bag");
      this.bag.colour(BAGS[this.bagged]);
      this.kit.sound.cheer();
    }
  }

  protected does(id: string): boolean {
    if (id === "bag" && this.garnish.tool === "bag") {
      this.bagged = (this.bagged + 1) % BAGS.length;
      this.bag.colour(BAGS[this.bagged]);
      this.kit.sound.pop();
      return true;
    }
    if (id === "layer") {
      this.another();
      this.kit.sound.whoosh();
      return true;
    }
    if (id.startsWith("mix:")) {
      this.flavoured(Number(id.slice(4)));
      this.kit.sound.pop();
      return true;
    }
    return false;
  }

  protected icing(dt: number) {
    const {tool, hand, pressed, used} = this.garnish;
    if (tool !== "bag") {
      this.piped.stop();
      return null;
    }
    from.copy(hand);
    from.y += pressed ? 0.009 : 0.04;
    if (pressed) {
      const {tip} = this.bag;
      const [x, z] = [tip.x - PLATE[0], tip.z - PLATE[2]];
      // Once it has come down to there, and from where it has got to.
      if (tip.y - hand.y < 0.022 && Math.hypot(x, z) < 0.145) {
        const y = this.on(x, z) ?? 0;
        if (this.piped.squeeze(x, y - 0.0008, z, dt, BAGS[this.bagged])) {
          used.add("bag");
          this.kit.sound.pouring(0.2);
        }
      }
    } else {
      this.piped.stop();
    }
    return {at: from, on: pressed};
  }

  protected rubOff(x: number, z: number, dt: number): boolean {
    const {tier} = this;
    if (!tier.covering || this.on(x, z) === null) {
      return false;
    }
    tier.pour(tier.colour, -dt * C.ices);
    if (!tier.covering) {
      this.garnish.used.delete("ice");
      // And then they choose again what goes all over it.
      this.iced = false;
      this.garnish.choose("");
    }
    return true;
  }

  protected wipeOff(x: number, z: number, r: number): boolean {
    const any = this.piped.wipe(x, z, r);
    if (any && this.piped.none) {
      this.garnish.used.delete("bag");
    }
    return any;
  }

  protected tops() {
    const {garnish, iced, tiers} = this;
    // Not once there is something on it, which would be squashed.
    const plain =
      this.piped.none && [...garnish.used].every(what => what === "ice");
    const picks = [{id: "eat", art: "😋", says: "Ready to eat"}];
    if (plain && tiers.length < C.layers) {
      picks.push({id: "layer", art: "🍰", says: "Another layer"});
    }
    if (!iced) {
      return {
        picks,
        hint: garnish.tool
          ? "Hold your finger down to pour it, and move about"
          : "Pour something over it, or make another layer!",
        tools: tools(
          "ice:pink",
          "ice:lemon",
          "ice:chocolate",
          "ice:cream",
          "ice:jam",
        ),
      };
    }
    const bag = garnish.tool === "bag";
    return {
      picks,
      hint: garnish.wished
        ? "I hope it comes true!"
        : bag
          ? "Draw on it with the icing bag!"
          : garnish.hint,
      tools: [
        {
          id: "bag",
          art: bag ? "🎨" : "🍦",
          says: bag ? "Another colour" : "Icing bag",
        },
        ...tools(
          "strawberries",
          "raspberries",
          "blueberries",
          "sprinkles",
          "candles",
          "off",
        ),
      ],
    };
  }

  protected get inside(): number {
    return this.tier.flavour.inside;
  }

  meal(): Meal {
    return {
      ...super.meal(),
      parts: [this.stack, this.garnish.group],
      more: this.stands,
      bands: this.tiers
        .slice(0, -1)
        .flatMap((one, k) => [
          {colour: one.flavour.inside, high: one.sponge},
          ...(one.covering
            ? [{colour: one.colour, high: this.tiers[k + 1].base}]
            : []),
        ]),
    };
  }

  protected marks() {
    const [low, high] = C.best;
    const {tiers} = this;
    const mean = (of: (one: Tier) => number): number =>
      tiers.reduce((sum, one) => sum + of(one), 0) / tiers.length;
    return [
      {says: "Baked just right", got: mean(one => near(one.baked, 1, 0.7))},
      {
        says: "Filled just right",
        got: mean(({dough: {full}}) =>
          full < low
            ? full / low
            : Math.max(0, 1 - Math.max(0, full - high) * 2),
        ),
      },
      {
        says: "Nice and level",
        got: mean(({dough}) => Math.min(1, dough.even * 1.15)),
      },
      {says: "Decorating", got: Math.min(1, this.garnish.used.size / 3)},
    ];
  }
}
