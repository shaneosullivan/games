import {BIKES, KARTS, RALLY} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import type {Bounds} from "../world/forceField";
import type {Drops} from "../play/drops";
import {Kart} from "./kart";
import type {Tarmac} from "./kart";

// Everything there is to be driven: the four go-karts, the three rally cars and
// the two bicycles.
// They are each wherever they were left, and only one is ever got into.

export class Garage {
  /** The first of the go-karts, and all of them. */
  readonly kart: Kart;
  readonly karts: ReadonlyArray<Kart>;
  readonly all: ReadonlyArray<Kart>;
  /** The one they are in, or were in last. */
  now: Kart;

  constructor(town: Tarmac, drops: Drops, bounds: Bounds) {
    this.karts = KARTS.map(
      one => new Kart(town, drops, bounds, null, null, one),
    );
    this.kart = this.now = this.karts[0];
    this.all = [
      ...this.karts,
      ...RALLY.cars.map(car => new Kart(town, drops, bounds, car)),
      ...BIKES.all.map(bike => new Kart(town, drops, bounds, null, bike)),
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
