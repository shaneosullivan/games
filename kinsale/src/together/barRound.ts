import {TOGETHER} from "../config";
import type {Pub} from "../pub/visit";
import type {Pulled} from "../ui/pub";
import {myName} from "./names";
import type {Party} from "./party";
import {type Card, newNumber} from "./play";
import type {Plays} from "./plays";

/**
 * A round at the bar: each of them pulls a pint of their own, and once the last
 * of them is done they all see what everybody's was worth.
 *
 * Which round somebody is in goes about with their name (see `Someone`), and so
 * does their score. There is nothing to be missed by a tablet that was between
 * the town and the bar when it was said.
 */
export class BarRound {
  /** Who was in it when they were last heard of, and how long ago that is. */
  private readonly seen = new Map<number, {name: string; ago: number}>();
  private n = 0;
  private shown = "";

  constructor(
    private readonly party: Party,
    private readonly plays: Plays,
    private readonly pub: Pub,
  ) {
    pub.onStart = () => {
      if (party.round?.card) {
        this.start();
      }
    };
    pub.onScore = card => {
      const {round} = party;
      if (round && !round.card) {
        party.pulls({n: round.n, card});
      }
    };
  }

  /** Into the round that somebody has going, or a new one that the others are
   *  asked to. */
  start(): void {
    const {party} = this;
    if (!party.together) {
      return;
    }
    const open = [...party.others.values()].find(
      ({round}) => round && !round.card && round.n !== party.round?.n,
    );
    const n = open?.round?.n ?? newNumber();
    party.pulls({n, card: null});
    this.plays.ask("pint", {n});
  }

  join(n: number): void {
    this.party.pulls({n, card: null});
  }

  /** Every frame that they are in there. */
  update(dt: number): void {
    const {party, pub, seen} = this;
    const {round} = party;
    if (round?.n !== this.n) {
      this.n = round?.n ?? 0;
      this.shown = "";
      seen.clear();
    }
    if (!round) {
      return;
    }
    const all: Array<{seat: number; name: string; card: Card | null}> = [
      {seat: party.seat, name: myName(), card: round.card},
    ];
    for (const {seat, name, round: theirs} of party.others.values()) {
      if (theirs?.n === round.n) {
        seen.set(seat, {name, ago: 0});
        all.push({seat, name, card: theirs.card});
      } else {
        // They are there, and have gone on to something else.
        seen.delete(seat);
      }
    }
    for (const [seat, one] of seen) {
      one.ago += dt;
      if (one.ago > TOGETHER.pulling) {
        seen.delete(seat);
      } else if (one.ago > dt) {
        all.push({seat, name: one.name, card: null});
      }
    }
    if (!round.card) {
      return;
    }
    const waits = all.filter(one => !one.card).map(one => one.name);
    pub.glass.waits(waits);
    const key = all.map(one => one.seat).join();
    if (waits.length > 0 || all.length < 2 || key === this.shown) {
      return;
    }
    // Not while they are in the middle of drinking it.
    if (pub.stage.mode !== "drink") {
      this.shown = key;
      const most = Math.max(...all.map(one => one.card!.total));
      pub.glass.cards(
        all
          .sort((a, b) => b.card!.total - a.card!.total)
          .map(({seat, name, card}): Pulled => ({
            ...{name, card: card!, own: seat === party.seat},
            colour: TOGETHER.colours[seat],
            won: card!.total === most,
          })),
      );
    }
  }
}
