import {HORSES} from "../config";

// What a horse does with itself while somebody sits on it and goes nowhere: it
// swishes its tail, stamps, neighs, and once in a while it rears up. Only what
// and when is in here. How each looks is in horse.ts.

export type Fidget = "swish" | "stamp" | "neigh" | "rear";

export class Fidgets {
  /** What it is at, how far through that it is, 0 to 1, and how much of it is
   *  to be seen: less and less once it is ridden off. */
  kind: Fidget = "swish";
  part = 1;
  much = 0;
  /** Which front leg it stamps with. */
  side: "L" | "R" = "L";
  /** Told of each neigh, and each time a hoof comes down hard. */
  onNeigh: () => void = () => {};
  onStamp: () => void = () => {};
  private wait: number = HORSES.fidgets.first;

  update(still: boolean, dt: number): void {
    const F = HORSES.fidgets;
    this.much += ((still ? 1 : 0) - this.much) * (1 - Math.exp(-7 * dt));
    if (this.part < 1) {
      const was = this.part;
      this.part = Math.min(1, was + dt / F.kinds[this.kind].lasts);
      const passed = (at: number): boolean => was < at && this.part >= at;
      if (still && F.kinds[this.kind].lands.some(passed)) {
        this.onStamp();
      }
      return;
    }
    if (!still) {
      this.wait = F.first;
      return;
    }
    this.wait -= dt;
    if (this.wait < 0) {
      this.begin(this.pick());
    }
  }

  begin(kind: Fidget): void {
    const [least, most] = HORSES.fidgets.every;
    this.kind = kind;
    this.part = 0;
    this.side = Math.random() < 0.5 ? "L" : "R";
    this.wait = least + Math.random() * (most - least);
    if (kind === "neigh" || kind === "rear") {
      this.onNeigh();
    }
  }

  /** Any but what it did last, some more often than others. */
  private pick(): Fidget {
    const {kinds} = HORSES.fidgets;
    const all = (Object.keys(kinds) as Array<Fidget>).filter(
      k => k !== this.kind,
    );
    let left = Math.random() * all.reduce((sum, k) => sum + kinds[k].often, 0);
    for (const k of all) {
      left -= kinds[k].often;
      if (left < 0) {
        return k;
      }
    }
    return all[0];
  }
}
