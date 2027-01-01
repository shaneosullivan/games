import {
  Neighbours,
  type RoomRules,
  Room,
  codeFromText,
  noWayThrough,
} from "../../../shared/room";
import {TOGETHER} from "../config";
import {isMoment} from "../core/clock";
import {type Look, seenOrNot, tidyLook} from "../person/look";
import type {Moment} from "../render/solar";
import {myName, tidyName} from "./names";
import {type Play, type Round, tidyPlay, tidyRound} from "./play";
import {OUTSIDE, theRelay} from "./relay";
import {
  type Pace,
  type State,
  pack,
  packRivals,
  unpack,
  unpackRivals,
} from "./state";

/**
 * Everybody who is in Kinsale together, and who is who.
 *
 * Whoever invited the others is the host: the rest each talk to that screen, and
 * it passes on what they say, so there are three connections for four people and
 * not six. How they find each other, and why it takes the internet for a moment,
 * is in shared/room.ts.
 *
 * They can be anywhere, so a code is only good for asking: the host lets each of
 * them in, or does not. Until then they are told nothing, not even who is there.
 * Somebody who has been let in once is not asked about again when they drop out
 * and come back.
 *
 * What time it is, is the same for all of them, and any of them can change it.
 * They hear of it from the host in the order that the host did, so they all end
 * with the same one. Gravity is not: one of them turning it on would have the
 * others fall out of the sky.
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
  /** At the bar, pulling a pint along with others. It goes with who they are,
   *  and not by itself, as a tablet opens the page again to go in there: once
   *  they are back, everybody has it again. */
  round: Round | null;
}

/** What is the same for everybody. */
export interface World {
  moment: Moment;
}

/** And how many times it has been changed, to know the later of two by. */
type Told = World & {rev: number};

type Said =
  /** `seat` is the one they had before, if they are back. */
  | ({kind: "hello"; id: string; world: Told | null} & Someone)
  | {kind: "welcome"; seat: number; world: Told | null}
  /** `by` is the seat of whoever changed it. */
  | {kind: "world"; by: number; world: Told}
  | {kind: "roster"; people: Array<Someone>}
  | {kind: "me"; name: string; look: Look; round: Round | null}
  /** Something they are to do together, from whoever has that seat. */
  | {kind: "play"; by: number; play: Play}
  /** Going for good, and not only lost. */
  | {kind: "bye"}
  /** The host is being asked about them; and would sooner not. */
  | {kind: "wait"}
  | {kind: "no"}
  | {kind: "full"};

type Hello = Extract<Said, {kind: "hello"}>;

const isSeat = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < TOGETHER.most;

function tidyWorld(value: unknown): Told | null {
  const {moment, rev} = (value ?? {}) as Partial<Told>;
  if (!isMoment(moment)) {
    return null;
  }
  const {year, month, day, minutes} = moment;
  return {
    moment: {year, month, day, minutes},
    rev: Number.isSafeInteger(rev) ? Math.max(0, rev!) : 0,
  };
}

/** Nobody is unseen while they are with others: it would be no fun for them. */
const lookOf = (value: unknown): Look => seenOrNot(tidyLook(value), false);

/** What came from another screen, held to what it can be. */
function tidy(value: unknown): Said | null {
  const msg = (value ?? {}) as Record<string, unknown>;
  const name = tidyName(msg.name);
  switch (msg.kind) {
    case "hello":
      return typeof msg.id === "string" && msg.id.length < 64 && name
        ? {
            kind: "hello",
            id: msg.id,
            name,
            seat: isSeat(msg.seat) ? msg.seat : 0,
            look: lookOf(msg.look),
            round: tidyRound(msg.round),
            world: tidyWorld(msg.world),
          }
        : null;
    case "me":
      return name
        ? {
            kind: "me",
            name,
            look: lookOf(msg.look),
            round: tidyRound(msg.round),
          }
        : null;
    case "play": {
      const play = tidyPlay(msg.play);
      return play && isSeat(msg.by) ? {kind: "play", by: msg.by, play} : null;
    }
    case "welcome":
      return isSeat(msg.seat)
        ? {kind: "welcome", seat: msg.seat, world: tidyWorld(msg.world)}
        : null;
    case "world": {
      const world = tidyWorld(msg.world);
      return world && isSeat(msg.by)
        ? {kind: "world", by: msg.by, world}
        : null;
    }
    case "roster":
      return {
        kind: "roster",
        people: (Array.isArray(msg.people) ? msg.people : [])
          .filter(one => isSeat(one?.seat))
          .slice(0, TOGETHER.most)
          .map(({seat, name, look, round}) => ({
            seat,
            name: tidyName(name),
            look: lookOf(look),
            round: tidyRound(round),
          })),
      };
    case "bye":
    case "wait":
    case "no":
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
  servers: async () => [OUTSIDE],
  stays: {quiet: TOGETHER.quiet},
};

/** To find out who is on the same network: see Neighbours. */
export const neighbours = (): Neighbours =>
  new Neighbours(RULES, TOGETHER.near.tries);

export const codeIn = (text: string): string => codeFromText(text, RULES);
export const isCode = (code: string): boolean => code.length === TOGETHER.code;

/** The code in the address that an invitation is a picture of, or null. */
export function invitedTo(hash: string): string | null {
  const code = hash.startsWith("#join=") ? codeIn(hash) : "";
  return isCode(code) ? code : null;
}

/** What went wrong, as far as there is anything to say about it. */
const whyOf = (error: unknown): "full" | "no" | "nobody" => {
  const why = (error as Error)?.message;
  return why === "full" || why === "no" ? why : "nobody";
};

const KEPT = "kinsale.together";

interface Kept {
  code: string;
  host: boolean;
  id: string;
  /** Which of them they were. */
  seat: number;
  round: Round | null;
  /** How many times the world had been changed. */
  rev: number;
  /** On the host: who has been let in, by their `id`. */
  allowed: Array<string>;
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
  failed: "none" | "full" | "nobody" | "no" = "none";
  /** The host has been asked to let them in, and has not said. */
  waiting = false;

  /** Told whenever any of that has changed. */
  onChange: () => void = () => {};
  onNews: (what: News, who: string) => void = () => {};
  /** Told when they get into somebody else's for the first time. */
  onJoined: () => void = () => {};
  /** Told that the world is another way now, and who did it: nobody, if it is
   *  how it was when they came. */
  onWorld: (world: World, who: string) => void = () => {};
  onState: (seat: number, at: number, state: State) => void = () => {};
  /** Told what one of the others has said about doing something together. */
  onPlay: (by: number, play: Play) => void = () => {};
  /** Told where the ones that nobody is playing have got to, in that race. */
  onRivals: (n: number, at: number, all: ReadonlyArray<Pace>) => void =
    () => {};
  /** What this one has going at the bar: see `pulls`. */
  round: Round | null = null;

  private room: Room<Said> | null = null;
  /** On the host: which seat each screen has, and who is behind it. */
  private readonly whose = new Map<string, {seat: number; id: string}>();
  /** And which of them are at the door, by the screen that they are on. */
  private readonly knocking = new Map<string, Hello>();
  private readonly allowed = new Set<string>();
  private id = "";
  /** One more each time that what was being tried is not wanted any more. */
  private go = 0;
  private due = 0;
  private told = "";
  private rev = 0;
  /** They have changed the world, and it has still to be said. */
  private news = false;
  /** How many times they have said so, and not had it back from the host. What
   *  the others did in the meantime came before, and is not to be gone by. */
  private unheard = 0;

  constructor(
    private readonly look: () => Look,
    private readonly world: () => World,
  ) {}

  get on(): boolean {
    return this.stage === "on";
  }

  /** They are with others, if only waiting to be again. */
  get together(): boolean {
    return this.stage === "on" || this.stage === "lost";
  }

  private get toTell(): Told {
    return {...this.world(), rev: this.rev};
  }

  /** The clock that they all go by. */
  now(): number {
    return this.room?.clock() ?? 0;
  }

  private get me(): Someone {
    const look = seenOrNot(this.look(), false);
    return {seat: this.seat, name: myName(), look, round: this.round};
  }

  /** In a round at the bar, or done with it. */
  pulls(round: Round | null): void {
    if (JSON.stringify(round) !== JSON.stringify(this.round)) {
      this.round = round;
      if (this.together) {
        this.keep();
        this.changed();
      }
      this.onChange();
    }
  }

  /** Says something to all of the others. */
  tell(play: Play): void {
    if (this.on) {
      this.say({kind: "play", by: this.seat, play});
    }
  }

  /** And where the ones that nobody is playing are, many times a second. */
  tellRivals(n: number, all: ReadonlyArray<Pace>): void {
    if (this.on) {
      this.send(packRivals(this.now(), n, all));
    }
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
    this.rev = Number(kept.rev) || 0;
    this.seat = isSeat(kept.seat) ? kept.seat : 0;
    this.round = tidyRound(kept.round);
    for (const one of Array.isArray(kept.allowed) ? kept.allowed : []) {
      this.allowed.add(String(one));
    }
    void this.recover();
    return true;
  }

  private async start(host: boolean, code: string | null): Promise<void> {
    this.leave();
    const go = ++this.go;
    this.stage = "busy";
    this.failed = "none";
    this.isHost = host;
    this.rev = this.seat = 0;
    this.round = null;
    this.news = false;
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
        this.failed = whyOf(error);
        this.onChange();
      }
    }
  }

  /** Opens the game or gets into it, or throws. */
  private async connect(go: number, code: string | null): Promise<void> {
    const room = this.isHost
      ? await Room.open(RULES, code ?? undefined)
      : await this.reach(go, code!);
    if (go !== this.go) {
      // They gave it up while it was being looked for.
      room.close();
      return;
    }
    this.room = room;
    this.code = room.code;
    this.whose.clear();
    this.knocking.clear();
    this.unheard = 0;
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

  /** Straight to the host if there is any way to, over their own wi-fi or across
   *  the internet. The relay is not so much as asked for unless there is not. */
  private async reach(go: number, code: string): Promise<Room<Said>> {
    try {
      return await Room.join({...RULES, waitFor: TOGETHER.direct}, code);
    } catch (error) {
      const relay =
        go === this.go && noWayThrough(error) ? await theRelay() : [];
      if (go !== this.go || relay.length === 0) {
        throw error;
      }
      // Even now it goes straight there if that turns out to work after all.
      const servers = async (): Promise<Array<RTCIceServer>> => [
        OUTSIDE,
        ...relay,
      ];
      return Room.join({...RULES, servers}, code);
    }
  }

  /** Says hello, and waits to be let in. */
  private welcomed(room: Room<Said>): Promise<void> {
    return new Promise((done, fail) => {
      let late = 0;
      const within = (seconds: number): void => {
        window.clearTimeout(late);
        late = window.setTimeout(
          () => settle(new Error("not let in")),
          seconds * 1000,
        );
      };
      const settle = (error?: Error): void => {
        window.clearTimeout(late);
        this.waits(false);
        if (error) {
          fail(error);
        } else {
          done();
        }
      };
      within(TOGETHER.waitFor);
      room.handlers = {
        onControl: (_from, msg) => {
          if (msg.kind === "wait") {
            within(TOGETHER.knocks.waits);
            this.waits(true);
          } else if (msg.kind === "no") {
            settle(new Error("no"));
          } else if (msg.kind === "welcome") {
            this.seat = msg.seat;
            if (msg.world) {
              this.hear(msg.world, "");
            }
            settle();
          } else if (msg.kind === "world") {
            if (msg.by === this.seat) {
              this.unheard = Math.max(0, this.unheard - 1);
              this.rev = Math.max(this.rev, msg.world.rev);
            } else {
              this.hear(msg.world, this.others.get(msg.by)?.name ?? "");
            }
          } else if (msg.kind === "play") {
            this.onPlay(msg.by, msg.play);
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
      const {me} = this;
      // If it was changed here while the host was away, that is the newest. But
      // whoever is only now joining finds it as it is.
      const world = this.stage === "lost" ? this.toTell : null;
      this.news = false;
      room.say({kind: "hello", id: this.id, ...me, world});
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
      } catch (error) {
        if (go === this.go && whyOf(error) === "no") {
          // Asking again and again would be a pest.
          break;
        }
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
    // To whoever is at the door as well.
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
    this.round = null;
    this.allowed.clear();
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
    this.knocking.clear();
    this.waiting = false;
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
      const {name, look, round} = this.me;
      this.room?.say({kind: "me", name, look, round});
    }
  }

  /** They have changed the world. */
  worldChanged(): void {
    if (this.together) {
      this.rev++;
      this.news = true;
    }
  }

  /** It was changed by somebody else. */
  private hear(world: Told, who: string): void {
    if (!this.news && !this.unheard) {
      this.rev = world.rev;
      this.onWorld(world, who);
      this.keep();
    }
  }

  /** Not at once, as there is a great deal of it while the sun is dragged. */
  private sayWorld(): void {
    if (this.news) {
      this.news = false;
      if (!this.isHost) {
        this.unheard++;
      }
      this.say({kind: "world", by: this.seat, world: this.toTell});
      this.keep();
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
    this.sayWorld();
    if (this.others.size > 0) {
      this.send(pack(this.seat, this.now(), state()));
    }
  }

  /** To all of the others that are in it. The room itself would tell whoever is
   *  still at the door as well. */
  private say(msg: Said): void {
    for (const id of this.isHost ? this.whose.keys() : [undefined]) {
      this.room?.say(msg, id);
    }
  }

  private send(data: ArrayBuffer): void {
    for (const id of this.isHost ? this.whose.keys() : [undefined]) {
      this.room?.send(data, id);
    }
  }

  private waits(on: boolean): void {
    if (on !== this.waiting) {
      this.waiting = on;
      this.onChange();
    }
  }

  // What the host does.

  /** Who is at the door, the first of them first. */
  get knocks(): Array<{from: string; name: string}> {
    return [...this.knocking].map(([from, {name}]) => ({from, name}));
  }

  /** What the host has said about one of them. */
  answer(from: string, yes: boolean): void {
    const {room, knocking, allowed} = this;
    const hello = knocking.get(from);
    if (!room || !hello) {
      return;
    }
    knocking.delete(from);
    if (yes) {
      allowed.add(hello.id);
      this.keep();
      this.asked(from, hello);
    } else {
      this.refuse(from, "no");
    }
    this.onChange();
  }

  private refuse(from: string, kind: "no" | "full"): void {
    const {room} = this;
    room?.say({kind}, from);
    // Once that has got out of the door.
    setTimeout(() => room?.turnAway(from), 1000);
  }

  private asked(from: string, msg: Said): void {
    const {room, whose, others} = this;
    if (!room) {
      return;
    }
    const known = whose.get(from);
    if (msg.kind === "hello") {
      // Somebody who is back before it was noticed that they had gone.
      const was = [...whose].find(([, one]) => one.id === msg.id);
      const seat = was?.[1].seat ?? this.free(msg.seat);
      if (seat === null) {
        this.refuse(from, "full");
        return;
      }
      if (!was && !this.allowed.has(msg.id)) {
        this.knock(from, msg);
        return;
      }
      if (was && was[0] !== from) {
        whose.delete(was[0]);
        room.turnAway(was[0]);
      }
      whose.set(from, {seat, id: msg.id});
      const {name, look, round} = msg;
      others.set(seat, {seat, name, look, round});
      const {world} = msg;
      if (world && world.rev > this.rev && !this.news) {
        this.hear(world, msg.name);
        for (const id of whose.keys()) {
          if (id !== from) {
            room.say({kind: "world", by: seat, world}, id);
          }
        }
      }
      room.say({kind: "welcome", seat, world: this.toTell}, from);
      this.callRoll();
      if (!was) {
        this.onNews("came", msg.name);
      }
      this.onChange();
    } else if (msg.kind === "me" && known) {
      const {name, look, round} = msg;
      others.set(known.seat, {seat: known.seat, name, look, round});
      this.callRoll();
      this.onChange();
    } else if (msg.kind === "world" && known) {
      const world = {...msg.world, rev: Math.max(this.rev, msg.world.rev) + 1};
      this.hear(world, others.get(known.seat)?.name ?? "");
      // To whoever it was as well, who then knows that it has been heard.
      this.say({kind: "world", by: known.seat, world});
    } else if (msg.kind === "play" && known) {
      for (const id of whose.keys()) {
        if (id !== from) {
          room.say({kind: "play", by: known.seat, play: msg.play}, id);
        }
      }
      this.onPlay(known.seat, msg.play);
    } else if (msg.kind === "bye") {
      this.left(from);
      room.turnAway(from);
    }
  }

  private knock(from: string, hello: Hello): void {
    const {knocking} = this;
    for (const [other, {id}] of [...knocking]) {
      if (id === hello.id && other !== from) {
        knocking.delete(other);
        this.room?.turnAway(other);
      }
    }
    if (knocking.size >= TOGETHER.knocks.most && !knocking.has(from)) {
      this.refuse(from, "full");
      return;
    }
    knocking.set(from, hello);
    this.room?.say({kind: "wait"}, from);
    this.onChange();
  }

  /** The one that they had, if that is still to be had: a host that has been
   *  away has forgotten who was who. */
  private free(wants: number): number | null {
    if (wants > 0 && !this.others.has(wants)) {
      return wants;
    }
    for (let seat = 1; seat < TOGETHER.most; seat++) {
      if (!this.others.has(seat)) {
        return seat;
      }
    }
    return null;
  }

  private callRoll(): void {
    const people = [this.me, ...this.others.values()];
    this.say({kind: "roster", people});
  }

  private left(from: string): void {
    if (this.knocking.delete(from)) {
      this.onChange();
    }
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
    const rivals = got ? null : unpackRivals(data);
    // Nobody speaks for anybody else.
    if (!one || (got ? got.seat !== one.seat : !rivals)) {
      return;
    }
    for (const id of this.whose.keys()) {
      if (id !== from) {
        this.room?.send(data as ArrayBuffer, id);
      }
    }
    if (got) {
      this.onState(got.seat, got.at, got.state);
    } else if (rivals) {
      this.onRivals(rivals.n, rivals.at, rivals.all);
    }
  }

  // And what the others do.

  private show(data: unknown): void {
    const got = unpack(data);
    if (got && this.others.has(got.seat)) {
      this.onState(got.seat, got.at, got.state);
      return;
    }
    const rivals = got ? null : unpackRivals(data);
    if (rivals) {
      this.onRivals(rivals.n, rivals.at, rivals.all);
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
    const {code, isHost: host, id, seat, round, rev} = this;
    const allowed = [...this.allowed];
    const at = Date.now();
    const one: Kept = {code, host, id, seat, round, rev, allowed, at};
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
