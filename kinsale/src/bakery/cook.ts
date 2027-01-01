import type * as THREE from "three";
import type {BAKERY} from "../config";
import type {KitchenSound} from "./kitchenSound";

// What the three recipes have in common: what each is told, and what each says it
// wants on the glass.

export const RECIPES = ["eggs", "pancakes", "muffins"] as const;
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
  hint: string;
  bad?: boolean;
  /** How far on something is, from 0 to 1. */
  done?: number;
  /** The knob for the ring. */
  heat?: boolean;
  /** Buttons along the bottom. The first is the big one. */
  picks?: ReadonlyArray<Pick>;
}

/** What it was worth: each thing it is marked on, from 0 to 1. */
export interface Dish {
  marks: ReadonlyArray<{says: string; got: number}>;
  /** In the end, from 1 to 3. */
  stars: number;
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
  pick(id: string): void;
  dispose(): void;
}

export interface Kit {
  sound: KitchenSound;
}

/** As the marks say, and nobody gets none. */
export function starsFor(marks: Dish["marks"]): number {
  const all = marks.reduce((sum, m) => sum + m.got, 0) / marks.length;
  return all > 0.82 ? 3 : all > 0.5 ? 2 : 1;
}

/** Best at `best`, and nothing by `far` off it either way. */
export const near = (x: number, best: number, far: number): number =>
  Math.max(0, 1 - (Math.max(0, Math.abs(x - best) - far * 0.25) / far) ** 1.5);
