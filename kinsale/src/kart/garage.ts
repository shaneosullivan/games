import {RALLY} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import type {Bounds} from "../world/forceField";
import type {Drops} from "../play/drops";
import {Kart} from "./kart";
import type {Tarmac} from "./kart";

// Everything there is to be driven: the go-kart, and the three rally cars.
// They are each wherever they were left, and only one is ever got into.

export class Garage {
  readonly kart: Kart;
  readonly all: ReadonlyArray<Kart>;
  /** The one they are in, or were in last. */
  now: Kart;

  constructor(town: Tarmac, drops: Drops, bounds: Bounds) {
    this.kart = this.now = new Kart(town, drops, bounds);
    this.all = [
      this.kart,
      ...RALLY.cars.map(car => new Kart(town, drops, bounds, car)),
    ];
  }

  /** The nearest that they could get into, if there is one. */
  get near(): Kart | null {
    return this.all
      .filter(k => k.near)
      .reduce<Kart | null>((a, b) => (a && a.off < b.off ? a : b), null);
  }

  getIn(fly: FlyCamera): void {
    const one = this.near;
    if (one) {
      this.now = one;
      one.getIn(fly);
    }
  }
}
