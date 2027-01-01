import {ADDRESS} from "../config";
import {type Whereabouts, spotIn} from "./placeLink";

// Keeps the page's own address up to date with where they are, so that it can be
// copied, kept or opened again like a link from "Share this place". It is only
// written once they have stopped: browsers put up with just so many changes.

export class Address {
  /** Where they were at the last look, and since when, milliseconds. */
  private seen = "";
  private since = 0;
  private looked = 0;
  /** What the address stands for already. Until they go somewhere else it is
   *  left as it is, whether that is a link they came by or nothing at all. */
  private says = "";
  private touched = false;

  constructor() {
    // The way in from space ends somewhere too, but that was not their doing.
    // On the way down to whatever it is for, as the buttons keep their own.
    for (const kind of ["pointerdown", "keydown", "wheel"]) {
      window.addEventListener(kind, () => (this.touched = true), {
        capture: true,
        passive: true,
      });
    }
  }

  /** Once for every picture. `spoken` is when the address is for something
   *  else, which is a tour. */
  frame(now: number, at: () => Whereabouts, spoken: boolean): void {
    // Writing it out is work, so not for every picture.
    if (now - this.looked < ADDRESS.every * 1000) {
      return;
    }
    this.looked = now;
    const spot = spotIn(at());
    if (spot !== this.seen) {
      this.seen = spot;
      this.since = now;
    }
    if (spoken || !this.touched) {
      this.says = spot;
      return;
    }
    if (spot === this.says || now - this.since < ADDRESS.still * 1000) {
      return;
    }
    this.says = spot;
    // Not `history.replaceState()`. The counting of visits puts one of its own
    // over that, and would take each stop for another page being looked at, and
    // be told where it was.
    History.prototype.replaceState.call(
      history,
      history.state,
      "",
      `${location.pathname}${location.search}#${spot}`,
    );
  }
}
