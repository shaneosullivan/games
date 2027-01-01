import * as THREE from "three";
import {BAKERY} from "../config";
import {Bake, type Mouth, PLATE, from} from "./bake";
import {type Kit, near} from "./cook";
import {Dough} from "./dough";
import {Spring, cooks} from "./food";
import {tools} from "./garnish";
import {ICES, Piped, runny} from "./toppings";

// A chocolate cake. Icing is poured over it, and then the bag is theirs to draw on
// it with, and there are strawberries, sprinkles and candles to blow out.

const C = BAKERY.cake;
const BAGS = [0xfffaf0, 0xf58fae, 0xfbe07a, 0x8fd0ee, 0x5a2d18, 0xa8d98a];

export class Cake extends Bake {
  readonly dough = new Dough(C.tin);
  readonly piped = new Piped(C.piped);
  private readonly cake = new THREE.Group();
  private readonly tin: THREE.Mesh;
  private readonly hop = new Spring(1, 420, 11);
  private readonly cover = runny(ICES.pink);
  private readonly ice = new THREE.Mesh();
  private covering = 0;
  private bagged = 0;
  private covered = 0;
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
    const sponge = cooks(
      /* glsl */ `
      bool side = vFood.y > 1.5;
      vec2 p = side ? vec2(vFood.x * 34.0, vFood.y * 4.0) : vFood * 11.0;
      float n = fMany(p * 1.4 + seed);
      c = mix(vec3(0.4, 0.2, 0.1), vec3(0.33, 0.155, 0.07), smoothstep(0.3, 1.0, done + (n - 0.5) * 0.5));
      // Full of little holes, as sponge is.
      float hole = smoothstep(0.62, 0.74, fNoise(p * 7.0)) * smoothstep(0.3, 0.8, done);
      c *= (1.0 - 0.3 * hole) * (0.9 + 0.2 * n);
      c = mix(c, vec3(0.05, 0.035, 0.03), smoothstep(1.5, 2.2, done + (n - 0.5) * 0.9));`,
      this.look,
      {roughness: 0.85},
    ).material;
    const body = new THREE.Mesh(this.dough.geometry, sponge);
    body.castShadow = body.receiveShadow = true;
    const {ice} = this;
    ice.geometry = this.dough.geometry;
    ice.material = this.cover.material;
    ice.visible = false;
    ice.scale.set(1.025, 1, 1.025);
    ice.position.y = 0.0026;
    ice.castShadow = ice.receiveShadow = true;
    this.cake.add(body, ice);
    this.cake.position.y = 0.002;
    this.tin = this.dough.tin(
      new THREE.MeshStandardMaterial({
        color: 0x9aa0a6,
        roughness: 0.3,
        metalness: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    this.tray.add(this.tin, this.cake, this.piped.mesh);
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
    if (this.stage === "fill" || this.stage === "in") {
      this.dough.step(dt);
    }
    if (!["tip", "stir"].includes(this.stage)) {
      this.dough.show(rise);
    }
    this.cake.visible = this.dough.full > 0.003;
    const tall = this.hop.step(1, dt);
    this.cake.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
  }

  protected served(): void {
    this.tray.remove(this.tin);
    this.cake.position.y = 0;
    this.hop.v = 4;
  }

  protected on(x: number, z: number): number | null {
    const high = this.dough.highAt(x, z);
    return high === null ? null : high + (this.covering > 0 ? 0.0026 : 0);
  }

  protected pourOver(colour: number, dt: number): void {
    if (colour !== this.covered) {
      this.covered = colour;
      this.covering = 0;
      this.cover.material.color.set(colour);
    }
    this.covering = Math.min(1, this.covering + dt * C.ices);
    this.cover.spread.value = this.covering;
    this.ice.visible = true;
    if (this.covering === 1) {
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
    if (!this.covering || this.on(x, z) === null) {
      return false;
    }
    this.covering = Math.max(0, this.covering - dt * BAKERY.cake.ices);
    this.cover.spread.value = this.covering;
    if (!this.covering) {
      this.ice.visible = false;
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
    const {garnish, iced} = this;
    if (!iced) {
      return {
        hint: garnish.tool
          ? "Hold your finger down to pour it, and move about"
          : "What will go all over it?",
        tools: tools("ice:pink", "ice:lemon", "ice:chocolate"),
      };
    }
    const bag = garnish.tool === "bag";
    return {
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

  protected readonly inside = 0x5a301a;

  protected marks() {
    const {full, even} = this.dough;
    const [low, high] = C.best;
    return [
      {says: "Baked just right", got: near(this.baked, 1, 0.7)},
      {
        says: "Filled just right",
        got:
          full < low
            ? full / low
            : Math.max(0, 1 - Math.max(0, full - high) * 2),
      },
      {says: "Nice and level", got: Math.min(1, even * 1.15)},
      {says: "Decorating", got: Math.min(1, this.garnish.used.size / 3)},
    ];
  }
}
