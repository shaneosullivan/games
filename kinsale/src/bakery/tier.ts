import * as THREE from "three";
import {BAKERY} from "../config";
import type {What} from "./bowl";
import {Dough} from "./dough";
import {Spring, cooks} from "./food";
import {ICES, runny} from "./toppings";

// One layer of a cake: what is in the tin, the sponge that it turns into, and
// what was poured over that. With another on top of it, its top is cut off level
// and what was poured over it is the filling.

const C = BAKERY.cake;
/** How far over the sponge the icing is, where that is the top of it. */
const OVER = 0.0026;
const CREAM = 0xfffaf0;

export interface Flavour {
  art: string;
  says: string;
  /** As it is before it is baked, from 0 to 1. */
  raw: readonly [number, number, number];
  /** ...out of the bag, and all through once it is done. */
  runs: number;
  inside: number;
  /** What goes in the bowl for it. */
  goes: What;
}

export const FLAVOURS: ReadonlyArray<Flavour> = [
  {
    art: "🤎",
    says: "Chocolate",
    raw: [0.4, 0.2, 0.1],
    runs: 0x6a3a1e,
    inside: 0x5a301a,
    goes: "cocoa",
  },
  {
    art: "💛",
    says: "Vanilla",
    raw: [0.97, 0.85, 0.53],
    runs: 0xf3dc98,
    inside: 0xf2d27e,
    goes: "vanilla",
  },
  {
    art: "🩷",
    says: "Strawberry",
    raw: [0.95, 0.5, 0.55],
    runs: 0xf2a0ab,
    inside: 0xef929e,
    goes: "strawberries",
  },
  {
    art: "🍋",
    says: "Lemon",
    raw: [0.99, 0.86, 0.3],
    runs: 0xfbe070,
    inside: 0xf7dc52,
    goes: "lemon",
  },
  {
    art: "🌿",
    says: "Mint",
    raw: [0.56, 0.86, 0.68],
    runs: 0xa4e0bf,
    inside: 0x93d6b0,
    goes: "mint",
  },
  {
    art: "🫐",
    says: "Blueberry",
    raw: [0.6, 0.5, 0.82],
    runs: 0xab98d8,
    inside: 0x9480c8,
    goes: "berries",
  },
];

export class Tier {
  readonly dough = new Dough(C.tin);
  readonly group = new THREE.Group();
  readonly tin: THREE.Mesh;
  readonly hop = new Spring(1, 420, 11);
  flavour = FLAVOURS[0];
  covering = 0;
  colour = ICES.pink;
  /** How it came out of the oven. */
  baked = 0;
  private readonly look = {
    done: {value: 0},
    seed: {value: Math.random() * 9},
    rawR: {value: 0},
    rawG: {value: 0},
    rawB: {value: 0},
  };
  private readonly cover = runny(ICES.pink);
  private readonly ice = new THREE.Mesh();
  /** Where its top is cut off, once there is to be another on it. */
  private cut: number | null = null;
  private capped = 0.12;

  constructor(
    /** How high what it stands on is, over the plate. */
    public base: number,
  ) {
    const sponge = cooks(
      /* glsl */ `
      bool side = vFood.y > 1.5;
      vec2 p = side ? vec2(vFood.x * 34.0, vFood.y * 4.0) : vFood * 11.0;
      float n = fMany(p * 1.4 + seed);
      vec3 raw = vec3(rawR, rawG, rawB);
      c = mix(raw, raw * vec3(0.84, 0.76, 0.68), smoothstep(0.3, 1.0, done + (n - 0.5) * 0.5));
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
    ice.position.y = OVER;
    ice.castShadow = ice.receiveShadow = true;
    this.group.add(body, ice);
    this.group.position.y = 0.002;
    this.tin = this.dough.tin(
      new THREE.MeshStandardMaterial({
        color: 0x9aa0a6,
        roughness: 0.3,
        metalness: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    this.of(this.flavour);
  }

  of(flavour: Flavour): void {
    this.flavour = flavour;
    const {look} = this;
    [look.rawR.value, look.rawG.value, look.rawB.value] = flavour.raw;
  }

  /** Another that is just like it, cut so thick and with cream on that. */
  again(base: number, thick: number): Tier {
    const one = new Tier(base);
    one.of(this.flavour);
    one.dough.copy(this.dough);
    one.baked = this.baked;
    one.look.done.value = this.look.done.value;
    one.trim(thick);
    one.pour(CREAM, 1);
    return one;
  }

  /** The top is cut off it, if it is higher than that. */
  trim(high: number): void {
    this.cut = Math.min(high, this.dough.edge * 0.92);
  }

  /** How high the top of it is there, over the plate. */
  on(x: number, z: number): number | null {
    const high = this.dough.highAt(x, z);
    return high === null
      ? null
      : this.base + high + (this.covering > 0 ? OVER : 0);
  }

  /** So much more of that over it, or off again for less than nothing. */
  pour(colour: number, much: number): void {
    if (colour !== this.colour && much > 0) {
      this.colour = colour;
      this.covering = 0;
    }
    this.cover.material.color.set(this.colour);
    this.covering = THREE.MathUtils.clamp(this.covering + much, 0, 1);
    this.cover.spread.value = this.covering;
    this.ice.visible = this.covering > 0;
  }

  /** There is to be another on top. How high that one stands. */
  level(): number {
    this.cut ??= Math.min(C.level, this.dough.edge * 0.92);
    if (this.covering > 0) {
      // All the way over, however little there was.
      this.covering = this.cover.spread.value = 1;
      this.ice.position.y = C.filling;
    }
    return this.sponge + (this.covering > 0 ? C.filling - 0.0006 : -0.0004);
  }

  /** How high the sponge of it comes, over the plate. */
  get sponge(): number {
    return this.base + (this.cut ?? 0);
  }

  step(dt: number, done: number | null, rise: number): void {
    if (done !== null) {
      this.look.done.value = done;
    }
    if (this.cut !== null) {
      this.capped += (this.cut - this.capped) * (1 - Math.exp(-9 * dt));
      this.dough.level(this.capped - this.cut < 2e-4 ? this.cut : this.capped);
    }
    this.dough.show(rise);
    this.group.visible = this.dough.full > 0.003;
    const tall = this.hop.step(1, dt);
    this.group.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
  }
}
