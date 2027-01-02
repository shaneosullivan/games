import * as THREE from "three";
import type {BAKERY} from "../config";
import type {KitchenSound} from "./kitchenSound";

// What the recipes have in common: what each is told, and what each says it
// wants on the glass.

export const RECIPES = [
  "eggs",
  "pancakes",
  "muffins",
  "loaf",
  "cake",
  "pizza",
  "crumble",
] as const;
export type Recipe = (typeof RECIPES)[number];
export type View = keyof typeof BAKERY.views;

/** A finger: which way it is from the eye, and where it is on the screen, of 1
 *  across the shorter way, and how fast it is going, of that a second. */
export interface Finger {
  ray: THREE.Ray;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Pick {
  id: string;
  art: string;
  says: string;
}

/** What there is on the glass just now. */
export interface Asks {
  view: View;
  /** How much further up it is looked at than that, metres. */
  lift?: number;
  /** ...how much taller it is than most, metres, so that it is from further off. */
  more?: number;
  /** ...and how much further to the right. */
  aside?: number;
  hint: string;
  bad?: boolean;
  /** How far on something is, from 0 to 1. */
  done?: number;
  /** The knob for the ring. */
  heat?: boolean;
  /** No one of the buttons is any bigger than the rest. */
  level?: boolean;
  /** Buttons along the bottom. The first is the big one. */
  picks?: ReadonlyArray<Pick>;
  /** What there is to take in the hand, and which of them is in it. */
  tools?: ReadonlyArray<Pick>;
  tool?: string | null;
}

/** What it was worth: each thing it is marked on, from 0 to 1. */
export interface Dish {
  marks: ReadonlyArray<{says: string; got: number}>;
  /** In the end, from 1 to 3. */
  stars: number;
}

/** What is on the plate, for it to be cut up and eaten. */
export interface Meal {
  /** Everything that is to be seen of it. */
  parts: ReadonlyArray<THREE.Object3D>;
  /** How high the top of it is there, or nothing where there is none of it. */
  lies(x: number, z: number): number | null;
  /** What colour it is all through, or nothing if it is too thin for that. */
  inside: number | null;
  /** ...and whatever is under that, from the bottom up: each goes so high, metres
   *  above the plate, and mixes that much with the next. */
  bands?: ReadonlyArray<{colour: number; high: number; soft?: number}>;
  /** How much taller it is than most, metres. */
  more?: number;
  /** How many of them there are, one on top of the other. */
  layers?: number;
  /** In pieces already: a place on each line between two, and the way across. */
  cuts?: ReadonlyArray<{x: number; z: number; nx: number; nz: number}>;
  /** Too soft to be picked up, and had with a spoon. */
  spoon?: boolean;
}

export interface Cook {
  readonly group: THREE.Group;
  readonly asks: Asks;
  /** Set once it is on the plate. */
  readonly dish: Dish | null;
  /** `heat` is how the ring is turned, from 0 to 1. */
  step(dt: number, heat: number): void;
  down(finger: Finger): void;
  move(finger: Finger): void;
  up(): void;
  /** That finger was for something else, after all. */
  never?(): void;
  pick(id: string): void;
  /** Once it is on the plate. */
  meal(): Meal;
  dispose(): void;
}

export interface Kit {
  sound: KitchenSound;
}

const HIGHEST = 0.36;
const met = new THREE.Vector3();

/** Where a finger comes down on what is there, for how high that is at each
 *  place. It is followed in from above, as something tall hides what is behind
 *  it. */
export function meets(
  ray: THREE.Ray,
  lies: (x: number, z: number) => number,
): THREE.Vector3 | null {
  const {origin, direction: way} = ray;
  if (way.y > -0.02) {
    return null;
  }
  let t = Math.max(0, (HIGHEST - origin.y) / way.y);
  const end = (-0.02 - origin.y) / way.y;
  const each = 0.003;
  for (; t < end; t += each) {
    met.copy(way).multiplyScalar(t).add(origin);
    const high = lies(met.x, met.z);
    if (met.y <= high) {
      // Somewhere in the last of those steps, which is as wide as a berry is.
      let [out, into] = [t - each, t];
      for (let k = 0; k < 5; k++) {
        const half = (out + into) / 2;
        met.copy(way).multiplyScalar(half).add(origin);
        if (met.y <= lies(met.x, met.z)) {
          into = half;
        } else {
          out = half;
        }
      }
      met.copy(way).multiplyScalar(into).add(origin);
      met.y = lies(met.x, met.z);
      return met;
    }
  }
  return null;
}

/** As the marks say, and nobody gets none. */
export function starsFor(marks: Dish["marks"]): number {
  const all = marks.reduce((sum, m) => sum + m.got, 0) / marks.length;
  return all > 0.82 ? 3 : all > 0.5 ? 2 : 1;
}

/** Best at `best`, and nothing by `far` off it either way. */
export const near = (x: number, best: number, far: number): number =>
  Math.max(0, 1 - (Math.max(0, Math.abs(x - best) - far * 0.25) / far) ** 1.5);
