import * as THREE from "three";
import {BAKERY} from "../config";
import {KINDS, batter} from "./bowl";
import {Bake, type Mouth, PLATE, from} from "./bake";
import {type Asks, type Kit, type Meal, near} from "./cook";
import {tools} from "./garnish";
import {FLAVOURS, Tier} from "./tier";
import {Piped} from "./toppings";

// A cake, of whatever flavour they say and as many layers. Icing is poured over it, and then the bag is theirs to draw on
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
  /** What they say to begin with: which flavour, and how many layers of it. */
  private chosen = false;
  private layers = 0;
  /** The rest of them, from the bottom up, that are still to drop on to the plate
   *  from under the one that was baked; how long it has been, and how fast each
   *  that is on its way is falling. */
  private waiting: Array<Tier> = [];
  private building = -1;
  private readonly falls = new Map<Tier, number>();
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
    this.stage = "mash";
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
    const last = this.tier.flavour;
    const next = new Tier(this.tier.level());
    super.another();
    this.garnish.used.delete("ice");
    this.iced = false;
    this.tiers.push(next);
    this.tray.add(next.tin, next.group);
    this.plan.takes = C.again;
    // Not the same again, unless they say so.
    this.flavoured(FLAVOURS.indexOf(last) + 1);
  }

  protected mash(): boolean {
    return this.chosen && this.layers > 0;
  }

  protected mashing(): Asks {
    if (!this.chosen) {
      return {
        view: "mix",
        hint: "What flavour will your cake be?",
        picks: FLAVOURS.map(({art, says}, k) => ({id: `mix:${k}`, art, says})),
        level: true,
      };
    }
    return {
      view: "mix",
      hint: "How many layers will your cake have?",
      picks: Array.from({length: C.layers}, (_, k) => ({
        id: `layers:${k + 1}`,
        art: "",
        says: `${k + 1}`,
      })),
      level: true,
    };
  }

  /** What goes in the bowl is for that flavour. */
  private tastes(): void {
    const {plan, tier, surface} = this;
    const {goes, raw} = tier.flavour;
    const {cocoa, ...rest} = C.wants;
    plan.wants = {...rest, [goes]: cocoa};
    this.lay();
    const {r, g, b} = new THREE.Color(KINDS[goes].colour);
    const bits = [r, g, b] as const;
    surface.material.dispose();
    surface.material = batter(raw, bits, this.mix, false, bits);
  }

  /** All that they asked for, out of the one. */
  private build(): void {
    const {tier, tiers, layers} = this;
    const many = layers - 1;
    if (many < 1) {
      return;
    }
    const share = (many - 1) / (C.layers - 2);
    const of = ([two, all]: readonly [number, number]): number =>
      two + (all - two) * share;
    let base = 0;
    for (let k = 0; k < many; k++) {
      const one = tier.again(base, of(C.thick));
      base = one.level();
      one.group.visible = false;
      this.waiting.push(one);
    }
    tiers.unshift(...this.waiting);
    tier.base = base;
    tier.trim(of(C.top));
    this.building = 0;
  }

  /** It hangs there, and the rest drop out from under it one by one. */
  private drop(dt: number): void {
    const {tier, falls, waiting, kit, stack} = this;
    if (this.building < 0) {
      return;
    }
    this.building += dt;
    const over = tier.base + C.over;
    const at = tier.group.position;
    const last = !waiting.length && !falls.size;
    if (last) {
      falls.set(tier, 0);
    } else if (!falls.has(tier)) {
      at.y += (over - at.y) * (1 - Math.exp(-7 * dt));
    }
    if (
      waiting.length &&
      this.building > C.waits + (this.layers - 1 - waiting.length) * C.every
    ) {
      const one = waiting.shift()!;
      stack.add(one.group);
      one.group.position.y = Math.max(one.base, at.y - C.thick[0]);
      falls.set(one, 0);
      tier.hop.v = 2;
      kit.sound.pop();
    }
    for (const [one, fast] of falls) {
      const {position} = one.group;
      const now = fast - BAKERY.gravity * dt;
      position.y += now * dt;
      falls.set(one, now);
      if (position.y <= one.base) {
        position.y = one.base;
        one.hop.v = -3;
        falls.delete(one);
        kit.sound.splat(one === tier ? 0.5 : 0.3);
        if (one === tier) {
          this.building = -1;
          kit.sound.cheer();
        }
      }
    }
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
    this.drop(dt);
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
    } else {
      this.build();
    }
  }

  protected on(x: number, z: number): number | null {
    return this.building < 0 ? this.tier.on(x, z) : null;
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
    if (id.startsWith("layers:")) {
      this.layers = Number(id.slice(7));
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
      if (this.stage === "mash") {
        this.chosen = true;
        this.tastes();
      }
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
    if (this.building >= 0) {
      return {hint: "Up and up it goes!", tools: [], picks: []};
    }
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
          : tiers.length < C.layers
            ? "Pour something over it, or make another layer!"
            : "What will go all over it?",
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
