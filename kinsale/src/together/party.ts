import {type RoomRules, Room, codeFromText} from "../../../shared/room";
import {TOGETHER} from "../config";
import {type Look, tidyLook} from "../person/look";
import {myName, tidyName} from "./names";
import {type State, pack, unpack} from "./state";

/**
 * Everybody who is in Kinsale together, and who is who.
 *
 * Whoever invited the others is the host: the rest each talk to that screen, and
 * it passes on what they say, so there are three connections for four people and
 * not six. How they find each other, and why it takes the internet for a moment,
 * is in shared/room.ts.
 *
 * Nothing in the town itself is shared. Each has a town of their own, with its
 * own horses and karts, and is shown where the others are in theirs. So nobody
 * ever waits for anybody, or finds that somebody else has taken the kart; and
 * when somebody drops out nothing goes with them.
 *
 * A tablet has no room for the town and the pub at once, and opens the page
 * again to go between them (core/trip.ts). To the others that is the same as
 * somebody walking out of range of the wi-fi: they are looked for until they are
 * back. The code is the same then, and everybody is who they were, by `id`.
 */

export interface Someone {
  seat: number;
  name: string;
  look: Look;
}

type Said =
  | {kind: "hello"; id: string; name: string; look: Look}
  | {kind: "welcome"; seat: number}
  | {kind: "roster"; people: Array<Someone>}
  | {kind: "me"; name: string; look: Look}
  /** Going for good, and not only lost. */
  | {kind: "bye"}
  | {kind: "full"};

const isSeat = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < TOGETHER.most;

/** What came from another screen, held to what it can be. */
function tidy(value: unknown): Said | null {
  const msg = (value ?? {}) as Record<string, unknown>;
  const name = tidyName(msg.name);
  switch (msg.kind) {
    case "hello":
      return typeof msg.id === "string" && msg.id.length < 64 && name
        ? {kind: "hello", id: msg.id, name, look: tidyLook(msg.look)}
        : null;
    case "me":
      return name ? {kind: "me", name, look: tidyLook(msg.look)} : null;
    case "welcome":
      return isSeat(msg.seat) ? {kind: "welcome", seat: msg.seat} : null;
    case "roster":
      return {
        kind: "roster",
        people: (Array.isArray(msg.people) ? msg.people : [])
          .filter(one => isSeat(one?.seat))
          .slice(0, TOGETHER.most)
          .map(({seat, name, look}) => ({
            seat,
            name: tidyName(name),
            look: tidyLook(look),
          })),
      };
    case "bye":
    case "full":
      return {kind: msg.kind};
    default:
      return null;
  }
}

const RULES: RoomRules<Said> = {
  ...TOGETHER,
  game: "kinsale",
  tidy,
  sameNetwork: true,
  stays: {quiet: TOGETHER.quiet},
};

export const codeIn = (text: string): string => codeFromText(text, RULES);
export const isCode = (code: string): boolean => code.length === TOGETHER.code;

/** The code in the address that an invitation is a picture of, or null. */
export function invitedTo(hash: string): string | null {
  const code = hash.startsWith("#join=") ? codeIn(hash) : "";
  return isCode(code) ? code : null;
}

const KEPT = "kinsale.together";

interface Kept {
  code: string;
  host: boolean;
  id: string;
  /** When they were last in it, by the clock on the wall. */
  at: number;
}

export type Stage =
  | "alone"
  /** Opening a game, or looking for somebody's. */
  | "busy"
  | "on"
  /** They were in one, and it is being looked for again. */
  | "lost";

export type News = "came" | "went" | "ended" | "lost" | "back";

export class Party {
  stage: Stage = "alone";
  code = "";
  isHost = false;
  /** Which of them this one is: the host is the first. */
  seat = 0;
  /** Everybody else, by their seat. */
  readonly others = new Map<number, Someone>();
  /** Why it did not work, until they next try something. */
  failed: "none" | "full" | "nobody" = "none";

  /** Told whenever any of that has changed. */
  onChange: () => void = () => {};
  onNews: (what: News, who: string) => void = () => {};
  /** Told when they get into somebody else's for the first time. */
  onJoined: () => void = () => {};
  onState: (seat: number, at: number, state: State) => void = () => {};

  private room: Room<Said> | null = null;
  /** On the host: which seat each screen has, and who is behind it. */
  private readonly whose = new Map<string, {seat: number; id: string}>();
  private id = "";
  /** One more each time that what was being tried is not wanted any more. */
  private go = 0;
  private due = 0;
  private told = "";

  constructor(private readonly look: () => Look) {}

  get on(): boolean {
    return this.stage === "on";
  }

  /** The clock that they all go by. */
  now(): number {
    return this.room?.clock() ?? 0;
  }

  private get me(): Someone {
    return {seat: this.seat, name: myName(), look: this.look()};
  }

  async invite(): Promise<void> {
    await this.start(true, null);
  }

  async join(code: string): Promise<void> {
    await this.start(false, code);
  }

  /** Into the one they were in before the page was opened again; unless it was
   *  opened by an invitation to another. */
  resume(invited: string | null): boolean {
    const kept = this.kept();
    if (!kept || (invited && invited !== kept.code)) {
      return false;
    }
    this.id = kept.id;
    this.code = kept.code;
    this.isHost = kept.host;
    void this.recover();
    return true;
  }

  private async start(host: boolean, code: string | null): Promise<void> {
    this.leave();
    const go = ++this.go;
    this.stage = "busy";
    this.failed = "none";
    this.isHost = host;
    this.id = crypto.getRandomValues(new Uint32Array(3)).join("-");
    this.onChange();
    try {
      await this.connect(go, code);
      if (go === this.go && !host) {
        this.onJoined();
      }
    } catch (error) {
      if (go === this.go) {
        console.warn("[kinsale] together:", error);
        this.stop();
        this.failed = (error as Error).message === "full" ? "full" : "nobody";
        this.onChange();
      }
    }
  }

  /** Opens the game or gets into it, or throws. */
  private async connect(go: number, code: string | null): Promise<void> {
    const room = this.isHost
      ? await Room.open(RULES, code ?? undefined)
      : await Room.join(RULES, code!);
    if (go !== this.go) {
      // They gave it up while it was being looked for.
      room.close();
      return;
    }
    this.room = room;
    this.code = room.code;
    this.whose.clear();
    if (this.isHost) {
      this.seat = 0;
      room.handlers = {
        onControl: (from, msg) => this.asked(from, msg),
        onCars: (from, data) => this.passOn(from, data),
        onLeave: from => this.left(from),
      };
    } else {
      try {
        await this.welcomed(room);
      } catch (error) {
        room.close();
        if (this.room === room) {
          this.room = null;
        }
        throw error;
      }
      if (go !== this.go) {
        return;
      }
    }
    this.stage = "on";
    this.keep();
    this.onChange();
  }

  /** Says hello, and waits to be let in. */
  private welcomed(room: Room<Said>): Promise<void> {
    return new Promise((done, fail) => {
      const late = setTimeout(
        () => fail(new Error("not let in")),
        TOGETHER.waitFor * 1000,
      );
      const settle = (error?: Error): void => {
        clearTimeout(late);
        if (error) {
          fail(error);
        } else {
          done();
        }
      };
      room.handlers = {
        onControl: (_from, msg) => {
          if (msg.kind === "welcome") {
            this.seat = msg.seat;
            settle();
          } else if (msg.kind === "full") {
            settle(new Error("full"));
          } else if (msg.kind === "roster") {
            this.meet(msg.people);
          } else if (msg.kind === "bye") {
            settle(new Error("gone"));
            this.ended();
          }
        },
        onCars: (_from, data) => this.show(data),
        onLeave: () => {
          settle(new Error("gone"));
          if (this.room === room && this.stage === "on") {
            this.lose();
          }
        },
      };
      const {name, look} = this.me;
      room.say({kind: "hello", id: this.id, name, look});
    });
  }

  /** The host has gone, and may be back. */
  private lose(): void {
    const host = this.others.get(0)?.name ?? "";
    this.close();
    this.onNews("lost", host);
    void this.recover();
  }

  private async recover(): Promise<void> {
    const go = ++this.go;
    this.stage = "lost";
    this.onChange();
    const until = Date.now() + TOGETHER.tries * 1000;
    while (go === this.go && Date.now() < until) {
      try {
        await this.connect(go, this.code);
        // A host is back in a game with nobody in it yet, and is told of each of
        // them as they come.
        if (go === this.go && !this.isHost) {
          this.onNews("back", "");
        }
        return;
      } catch {
        // Not there yet. Nor, for a while, can a host have their old code back:
        // the broker thinks that the page which has gone still has it.
      }
      await new Promise(done => setTimeout(done, TOGETHER.again * 1000));
    }
    if (go === this.go) {
      this.ended();
    }
  }

  private ended(): void {
    if (this.stage !== "alone") {
      const host = this.others.get(0)?.name ?? "";
      this.stop();
      this.onNews("ended", host);
      this.onChange();
    }
  }

  /** They have had enough, or are off to another game. */
  leave(): void {
    if (this.stage === "alone") {
      return;
    }
    const {room} = this;
    room?.say({kind: "bye"});
    // What was said last has to get out of the door first.
    this.room = null;
    setTimeout(() => room?.close(), 300);
    this.stop();
    this.onChange();
  }

  private stop(): void {
    this.go++;
    this.close();
    this.stage = "alone";
    this.code = "";
    try {
      sessionStorage.removeItem(KEPT);
    } catch {
      // Then there was nothing kept there either.
    }
  }

  private close(): void {
    const {room} = this;
    this.room = null;
    this.others.clear();
    this.whose.clear();
    room?.close();
  }

  /** They look different, or are called something else. */
  changed(): void {
    if (!this.on) {
      return;
    }
    if (this.isHost) {
      this.callRoll();
    } else {
      const {name, look} = this.me;
      this.room?.say({kind: "me", name, look});
    }
  }

  /** Once for every picture: says where they are, when it is time to. */
  tick(dt: number, state: () => State): void {
    if (!this.on || !this.room) {
      return;
    }
    const look = JSON.stringify(this.look());
    if (look !== this.told) {
      this.told = look;
      this.changed();
    }
    this.due -= dt;
    if (this.due > 0) {
      return;
    }
    this.due = Math.max(0, this.due + 1 / TOGETHER.rate);
    if (this.others.size > 0) {
      this.room.send(pack(this.seat, this.now(), state()));
    }
  }

  // What the host does.

  private asked(from: string, msg: Said): void {
    const {room, whose, others} = this;
    if (!room) {
      return;
    }
    const known = whose.get(from);
    if (msg.kind === "hello") {
      // Somebody who is back before it was noticed that they had gone.
      const was = [...whose].find(([, one]) => one.id === msg.id);
      const seat = was?.[1].seat ?? this.free();
      if (seat === null) {
        room.say({kind: "full"}, from);
        setTimeout(() => room.turnAway(from), 1000);
        return;
      }
      if (was && was[0] !== from) {
        whose.delete(was[0]);
        room.turnAway(was[0]);
      }
      whose.set(from, {seat, id: msg.id});
      others.set(seat, {seat, name: msg.name, look: msg.look});
      room.say({kind: "welcome", seat}, from);
      this.callRoll();
      if (!was) {
        this.onNews("came", msg.name);
      }
      this.onChange();
    } else if (msg.kind === "me" && known) {
      const {name, look} = msg;
      others.set(known.seat, {seat: known.seat, name, look});
      this.callRoll();
      this.onChange();
    } else if (msg.kind === "bye") {
      this.left(from);
      room.turnAway(from);
    }
  }

  private free(): number | null {
    for (let seat = 1; seat < TOGETHER.most; seat++) {
      if (!this.others.has(seat)) {
        return seat;
      }
    }
    return null;
  }

  private callRoll(): void {
    const people = [this.me, ...this.others.values()];
    this.room?.say({kind: "roster", people});
  }

  private left(from: string): void {
    const one = this.whose.get(from);
    if (!one) {
      return;
    }
    const {name = ""} = this.others.get(one.seat) ?? {};
    this.whose.delete(from);
    this.others.delete(one.seat);
    this.callRoll();
    this.onNews("went", name);
    this.onChange();
  }

  private passOn(from: string, data: unknown): void {
    const one = this.whose.get(from);
    const got = unpack(data);
    // Nobody speaks for anybody else.
    if (!one || !got || got.seat !== one.seat) {
      return;
    }
    for (const id of this.whose.keys()) {
      if (id !== from) {
        this.room?.send(data as ArrayBuffer, id);
      }
    }
    this.onState(got.seat, got.at, got.state);
  }

  // And what the others do.

  private show(data: unknown): void {
    const got = unpack(data);
    if (got && this.others.has(got.seat)) {
      this.onState(got.seat, got.at, got.state);
    }
  }

  private meet(people: ReadonlyArray<Someone>): void {
    const {others} = this;
    const was = new Map(others);
    others.clear();
    for (const one of people) {
      if (one.seat !== this.seat) {
        others.set(one.seat, one);
      }
    }
    if (this.on) {
      for (const [seat, {name}] of others) {
        if (!was.has(seat)) {
          this.onNews("came", name);
        }
      }
      for (const [seat, {name}] of was) {
        if (!others.has(seat)) {
          this.onNews("went", name);
        }
      }
    }
    this.onChange();
  }

  // So that a page that is opened again knows.

  private keep(): void {
    const {code, isHost: host, id} = this;
    const one: Kept = {code, host, id, at: Date.now()};
    try {
      // For this tab alone: two of them side by side are two people.
      sessionStorage.setItem(KEPT, JSON.stringify(one));
    } catch {
      // Then they have to put the code in again.
    }
  }

  private kept(): Kept | null {
    try {
      const was = JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as Kept;
      return was &&
        isCode(codeIn(String(was.code))) &&
        typeof was.id === "string" &&
        Date.now() - was.at < TOGETHER.remembers * 1000
        ? was
        : null;
    } catch {
      return null;
    }
  }

  /** Just before the page goes. It is from then that they are away. */
  leaving(): void {
    if (this.stage === "on" || this.stage === "lost") {
      this.keep();
    }
  }
}
