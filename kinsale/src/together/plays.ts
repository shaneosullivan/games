import {TOGETHER} from "../config";
import type {Party} from "./party";
import {type Ask, type Fun, type Play, type Start, newNumber} from "./play";

// Asking the others along, and being asked. Most things are only said, and
// whoever likes comes too; a race has to wait until everybody has answered, as
// they all start it at once.

/** Somebody has asked this player. */
export interface Asked extends Ask {
  by: number;
  name: string;
  /** Seconds until it is too late to say. */
  left: number;
}

export interface PlaysDoes {
  /** They are coming, to a boat of their `own` if it is that. */
  join(asked: Asked, own: boolean): void;
  /** The race is on. */
  start(start: Start): void;
  /** Nobody else would: it is theirs alone. */
  alone(ask: Ask): void;
  /** Somebody is coming along, or is over the line. */
  coming(name: string, what: Fun): void;
  home(seat: number, n: number, time: number): void;
  /** They are in this already. */
  has(ask: Ask): boolean;
}

const blank = {course: "", ride: "kart", which: 0} as const;

export class Plays {
  /** The race that this player is asking the others to, and who has answered. */
  mine: {ask: Ask; said: Map<number, boolean>; left: number} | null = null;
  /** The race that they have said yes to, and is not on yet. */
  going: Asked | null = null;
  /** What there still is to answer, the newest last. */
  asked: Array<Asked> = [];
  /** What this one has asked, to know an answer by; and when, by what it was. */
  private readonly sent = new Map<number, Fun>();
  private readonly last = new Map<Fun, number>();

  constructor(
    private readonly party: Party,
    private readonly does: PlaysDoes,
  ) {
    party.onPlay = (by, play) => this.hear(by, play);
  }

  private get company(): boolean {
    return this.party.on && this.party.others.size > 0;
  }

  /** Tells the others what this one is off to do, in case they would like to. */
  ask(what: Fun, more: Partial<Ask> = {}): void {
    const now = performance.now() / 1000;
    const since = now - (this.last.get(what) ?? -Infinity);
    // A new round is asked for each time. The rest would only be pestering.
    if (!this.company || (what !== "pint" && since < TOGETHER.asking.again)) {
      return;
    }
    const ask: Ask = {do: "ask", n: newNumber(), what, ...blank, ...more};
    this.last.set(what, now);
    this.sent.set(ask.n, what);
    this.party.tell(ask);
  }

  /** Asks them to a race. False if there is nobody to ask. */
  askRace(course: string, ride: Ask["ride"]): boolean {
    if (!this.company) {
      return false;
    }
    this.cancel();
    // Somebody else has already asked for one: that one, then.
    const other = this.asked.find(one => one.what === "race");
    if (other) {
      this.answer(other, true);
      return true;
    }
    const n = newNumber();
    const ask: Ask = {do: "ask", n, what: "race", course, ride, which: 0};
    this.mine = {ask, said: new Map(), left: TOGETHER.asking.waits};
    this.party.tell(ask);
    return true;
  }

  /** With whoever has said yes by now. */
  begin(): void {
    const {mine, party} = this;
    if (!mine) {
      return;
    }
    this.mine = null;
    const yes = [...mine.said]
      .filter(([seat, said]) => said && party.others.has(seat))
      .map(([seat]) => seat);
    const {n, course, ride} = mine.ask;
    if (yes.length === 0) {
      party.tell({do: "off", n});
      this.does.alone(mine.ask);
      return;
    }
    const start: Start = {
      ...{do: "start", n, course, ride, seats: [party.seat, ...yes]},
      at: party.now() + TOGETHER.asking.starts,
    };
    party.tell(start);
    this.does.start(start);
  }

  /** They have thought better of it. */
  cancel(): void {
    if (this.mine) {
      this.party.tell({do: "off", n: this.mine.ask.n});
      this.mine = null;
    }
    if (this.going) {
      this.party.tell({do: "answer", n: this.going.n, yes: false});
      this.going = null;
    }
  }

  answer(asked: Asked, yes: boolean, own = false): void {
    this.asked = this.asked.filter(one => one !== asked);
    this.party.tell({do: "answer", n: asked.n, yes});
    if (!yes) {
      return;
    }
    // Nor do they then ask everybody to what they were asked to themselves.
    this.last.set(asked.what, performance.now() / 1000);
    if (asked.what === "race") {
      this.cancel();
      this.going = {...asked, left: TOGETHER.asking.waits + 5};
    } else {
      this.does.join(asked, own);
    }
  }

  private hear(by: number, play: Play): void {
    const {n} = play;
    const name = this.party.others.get(by)?.name ?? "";
    switch (play.do) {
      case "ask":
        this.hearAsk({...play, by, name, left: TOGETHER.asking.up});
        break;
      case "answer": {
        if (this.mine?.ask.n === n) {
          this.mine.said.set(by, play.yes);
        }
        const what = this.sent.get(n);
        if (what && play.yes) {
          this.does.coming(name, what);
        }
        break;
      }
      case "off":
        this.asked = this.asked.filter(one => one.n !== n);
        if (this.going?.n === n) {
          this.going = null;
        }
        break;
      case "start":
        this.asked = this.asked.filter(one => one.n !== n);
        if (this.going?.n === n) {
          this.going = null;
          if (play.seats.includes(this.party.seat)) {
            this.does.start(play);
          }
        }
        break;
      case "home":
        this.does.home(by, n, play.time);
    }
  }

  private hearAsk(asked: Asked): void {
    if (this.does.has(asked)) {
      return;
    }
    if (asked.what === "race" && this.mine) {
      // Both at once. The one with the lower seat has it, and as both of them
      // know who that is, nobody has to say.
      if (asked.by < this.party.seat) {
        this.answer(asked, true);
      }
      return;
    }
    this.asked = [
      // Only the last thing from each of them.
      ...this.asked.filter(one => one.by !== asked.by),
      asked,
    ];
  }

  tick(dt: number): void {
    const {party, mine, going} = this;
    if (!party.together) {
      this.asked = [];
      this.mine = this.going = null;
      return;
    }
    // While the host is only away for a moment nobody is there, and they are
    // not to be taken for having gone.
    const gone = (by: number): boolean => party.on && !party.others.has(by);
    for (const one of this.asked) {
      one.left -= dt;
    }
    if (this.asked.some(one => one.left <= 0 || gone(one.by))) {
      this.asked = this.asked.filter(one => one.left > 0 && !gone(one.by));
    }
    if (going) {
      going.left -= dt;
      if (going.left <= 0 || gone(going.by)) {
        this.going = null;
      }
    }
    if (mine) {
      mine.left -= dt;
      const all = [...party.others.keys()].every(seat => mine.said.has(seat));
      if (party.on && (mine.left <= 0 || all)) {
        this.begin();
      }
    }
  }
}
