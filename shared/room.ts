import type {DataConnection, PeerOptions} from "peerjs";
import Peer from "peerjs";

/**
 * The connection between the screens in one game.
 *
 * Vroom's, now shared with Kinsale's. It is one piece of machinery with a lot
 * of fiddly parts that have to be right together — the clocks, the channel that
 * never resends, the codes that lead nowhere — and most of the comments in it
 * are about one that was wrong once. What is *said* over it is each game's own:
 * see `RoomRules`.
 *
 * It imports peerjs, so each game that uses it has that in its own package.json
 * and points the import at its own copy, as it does three: see `alias` in its
 * vite.config.ts and `paths` in its tsconfig.json.
 *
 * WebRTC, which is the only way two browsers on the same wi-fi can talk to each
 * other at all — and, once they are talking, about the fastest way anything
 * gets from one device to another: the packets go out of one iPad, through the
 * router in the hall, and into the other. Nothing is relayed through the
 * internet, so the delay is the delay of the house.
 *
 * What WebRTC cannot do is *introduce* them. Two browsers cannot find each
 * other on a network without somebody holding the door, and a page served off
 * a static site has nothing to hold it with — there is no server behind
 * these games and they do not want one. So the introduction goes through PeerJS's free
 * broker, which is a few hundred bytes of "here is how to reach me" exchanged
 * once, at the start. After that the broker has no part in it: pull the plug on
 * the internet once everybody is in and the game carries on.
 *
 * That is worth being plain about, because it is the one thing here that is
 * not self-contained: joining needs the internet for a moment even
 * though playing does not. `broker` below is where to point this at a
 * `peerjs-server` of our own if that ever stops being true — nothing else in
 * the game would change.
 *
 * Two channels to every screen, because the two kinds of traffic want opposite
 * things. The words channel is reliable and ordered; the
 * cars channel is unordered, so a packet that gets stuck behind a lost one is
 * simply overtaken by the next instead of holding up the game.
 */

/** Where the two screens are introduced. Empty is PeerJS's own free broker. */
const broker: {host?: string; port?: number; path?: string; secure?: boolean} =
  {};

/** What is different from one game to another. `Said` is everything that its
 *  screens say to each other, besides what the clocks do. */
export interface RoomRules<Said> {
  /** Goes before the code, so that a stray one cannot land somebody in a
   *  different game. */
  game: string;
  /** What another screen said, checked, or null if it is no such thing. */
  tidy: (value: unknown) => Said | null;
  /** How long a code is, and the letters it is made of. */
  code: number;
  alphabet: string;
  /** Seconds between comparing the clocks, how many of those are kept, and how
   *  long to look for a room before saying that it is not there. */
  pings: number;
  keepPings: number;
  waitFor: number;
  /** Who helps them to reach each other from two different networks: asked each
   *  time, as what a relay is to be used with does not last. Without it they are
   *  PeerJS's own, which are free and promise nothing. */
  servers?: () => Promise<Array<RTCIceServer>>;
  /** A room that people come and go from for as long as it is open: it goes
   *  back to the broker if that is lost, and a screen that has said nothing for
   *  so many seconds has gone. Without it a room is only joined at the start,
   *  and somebody leaves when the browser says so, which can take a minute. */
  stays?: {quiet: number};
}

/** The clocks' own business, which the game never hears of. Guests ask, and the
 *  host answers with its own clock; then they tell it what they measured. */
type Clocks =
  | {kind: "ping"; t: number}
  | {kind: "pong"; t: number; clock: number}
  | {kind: "lag"; ms: number};

/** The two channels, by name. */
const WORDS = "say";
const CARS = "fast";

/** One other screen, from this one's point of view. */
class Member {
  words: DataConnection | null = null;
  cars: DataConnection | null = null;
  /** Its grid slot, once the host has given it one. */
  seat = -1;
  /** Best recent round trip, in milliseconds. */
  ping = 0;
  /** When anything last came from it, by `performance.now()`. */
  heard = performance.now();
  /** Whether both channels are up, which is when it is worth talking to. */
  get open(): boolean {
    return this.words?.open === true && this.cars?.open === true;
  }
}

export interface RoomHandlers<Said> {
  /** Somebody said something. `from` is the peer id, which is how a host tells
   *  its guests apart. */
  onControl?: (from: string, msg: Said) => void;
  /** Where the cars are, straight off the unordered channel. */
  onCars?: (from: string, data: unknown) => void;
  /** A screen arrived, or went away — including, for a guest, the host going
   *  away. */
  onJoin?: (from: string) => void;
  onLeave?: (from: string) => void;
}

export class Room<Said extends {kind: string}> {
  readonly isHost: boolean;
  /** What the QR code carries, and what a child can read out loud. */
  readonly code: string;
  /** Which grid slot this screen drives. The host is always the first. */
  seat: number;
  handlers: RoomHandlers<Said> = {};

  private readonly peer: Peer;
  private readonly members = new Map<string, Member>();
  /**
   * This screen's clock against the host's, in seconds.
   *
   * The whole reason for it is the countdown. "Go in six hundred milliseconds"
   * would drop the flag on each screen at a different moment — a screen that
   * took longer to get the message would start later, which is a real
   * advantage over one lap — so the host says *when*, on its own clock, and
   * every screen works out when that is on theirs.
   */
  private offset = 0;
  /** The best few round trips, kept to take the shortest of. The shortest is
   *  the truth about the network; a long one is a queue somewhere and says
   *  nothing about the offset. */
  private readonly trips: Array<{rtt: number; offset: number}> = [];
  /** The clock comparison runs on its own timer rather than off the game's
   *  frame loop: most of the comparing happens in the lobby, where there is no
   *  frame loop at all. Getting this wrong meant a guest whose clock was still
   *  thirty seconds out when the host dropped the flag — so it sat on "3" while
   *  the other screen raced away. */
  private beat = 0;
  private readonly began = performance.now();

  private watch = 0;
  private looked = performance.now();

  private constructor(
    private readonly rules: RoomRules<Said>,
    peer: Peer,
    isHost: boolean,
    code: string,
  ) {
    this.peer = peer;
    this.isHost = isHost;
    this.code = code;
    this.seat = isHost ? 0 : -1;

    if (isHost) {
      peer.on("connection", conn => this.take(conn));
    } else {
      this.beat = window.setInterval(() => this.ask(), rules.pings * 1000);
    }
    if (rules.stays) {
      this.watch = window.setInterval(() => this.listenOut(), 1000);
    }
    // A broker that goes away after the introduction is not a problem, and
    // saying so here stops PeerJS's own "lost the server" error from reading
    // like the game is over.
    peer.on("disconnected", () => {
      // Unless somebody else may yet want to come in, and then it has to be
      // there to be asked.
      if (rules.stays && isHost) {
        window.setTimeout(() => {
          if (!peer.destroyed && peer.disconnected) {
            peer.reconnect();
          }
        }, RECONNECT);
      }
    });
    peer.on("error", err => {
      // Anything that is not "that peer is not there" is worth having in the
      // console; a game that will not start is otherwise silent.
      if (this.members.size === 0) {
        console.warn(`[${rules.game}] room:`, err.type);
      }
    });
  }

  /** Opens a room and returns the code to show. Retried on the small chance
   *  that somebody else in the world is already using the same five letters.
   *  `again` is one that this screen had before, to open once more: then it is
   *  that or nothing. */
  static async open<Said extends {kind: string}>(
    rules: RoomRules<Said>,
    again?: string,
  ): Promise<Room<Said>> {
    for (let tries = 0; tries < (again ? 1 : 5); tries++) {
      const code = again ?? newCode(rules);
      try {
        const peer = await wake(
          new Peer(`${rules.game}-${code}`, await optionsFor(rules)),
        );
        return new Room(rules, peer, true, code);
      } catch (err) {
        if (again || (err as {type?: string})?.type !== "unavailable-id") {
          throw err;
        }
      }
    }
    throw new Error("could not open a room");
  }

  /**
   * Joins the room with this code.
   *
   * The guest opens both channels itself rather than waiting to be called, so
   * the host's only job is to answer — which means a guest that scanned the
   * code before the host was ready simply fails and can try again.
   */
  static async join<Said extends {kind: string}>(
    rules: RoomRules<Said>,
    code: string,
  ): Promise<Room<Said>> {
    const peer = await wake(new Peer(await optionsFor(rules)));
    const room = new Room(rules, peer, false, code);
    const host = new Member();
    const there = `${rules.game}-${code}`;
    room.members.set(there, host);
    host.seat = 0;
    host.words = peer.connect(there, {
      label: WORDS,
      reliable: true,
      serialization: "json",
    });
    host.cars = lossy(() =>
      peer.connect(there, {
        label: CARS,
        // Unordered, which is what `reliable: false` buys here. Head-of-line
        // blocking is the one thing that would make a bump land late.
        reliable: false,
        serialization: "raw",
      }),
    );
    room.listen(there, host.words);
    room.listen(there, host.cars);
    // A code that leads nowhere has to *fail*, not hang: PeerJS reports "there
    // is no such peer" on the peer rather than on the connection, so waiting on
    // the connection alone waits for ever. Which is what it did — a child who
    // scanned an old code sat on "Looking for the other iPad" until somebody
    // took the iPad off them.
    try {
      await Promise.race([
        Promise.all([opened(host.words), opened(host.cars)]),
        gaveUp(peer, rules.waitFor),
      ]);
    } catch (err) {
      room.close();
      throw err;
    }
    // A quick burst before anything else happens, so the clocks agree within a
    // few packets rather than within a few seconds. Until they do, this screen
    // has no idea what time the host thinks it is.
    for (let i = 0; i < 4; i++) {
      window.setTimeout(() => room.ask(), i * 80);
    }
    return room;
  }

  /** Every screen this one is talking to, host included. */
  get others(): Array<string> {
    return [...this.members.keys()].filter(
      id => this.members.get(id)?.open === true,
    );
  }

  /** How many children are in it, this screen included. */
  get size(): number {
    return this.others.length + 1;
  }

  /** The round trip to one screen, in milliseconds. */
  pingTo(id: string): number {
    return this.members.get(id)?.ping ?? 0;
  }

  /** What a guest measured, so a host can show it. */
  setPing(id: string, ms: number): void {
    const member = this.members.get(id);
    if (member) {
      member.ping = ms;
    }
  }

  seatOf(id: string): number {
    return this.members.get(id)?.seat ?? -1;
  }

  setSeat(id: string, seat: number): void {
    const member = this.members.get(id);
    if (member) {
      member.seat = seat;
    }
  }

  /**
   * The host's clock, in seconds, as well as this screen can tell.
   *
   * On the host that is simply its own. On a guest it is its own plus whatever
   * the round trips say the difference is, which is what makes "the flag drops
   * at 12.4" mean the same instant in two rooms.
   */
  clock(): number {
    return (performance.now() - this.began) / 1000 + this.offset;
  }

  /** Words, to one screen or to all of them. */
  say(msg: Said | Clocks, to?: string): void {
    for (const id of to ? [to] : this.members.keys()) {
      const member = this.members.get(id);
      if (member?.words?.open) {
        member.words.send(msg);
      }
    }
  }

  /** Where the cars are. Dropped silently if a channel is not up: a missing
   *  packet is the normal state of affairs here, not an error. */
  send(data: ArrayBuffer, to?: string): void {
    for (const id of to ? [to] : this.members.keys()) {
      const member = this.members.get(id);
      if (member?.cars?.open) {
        member.cars.send(data);
      }
    }
  }

  /**
   * Asks the host what time it is.
   *
   * Only guests ask. The host is the clock, so it has nothing to ask about — it
   * answers, and hears back what each guest measured for the lobby to show.
   */
  private ask(): void {
    if (this.isHost) {
      return;
    }
    this.say({kind: "ping", t: (performance.now() - this.began) / 1000});
  }

  /** The other half of `tick`: a host answering, on its own clock. */
  answer(to: string, msg: {t: number}): void {
    this.say({kind: "pong", t: msg.t, clock: this.clock()}, to);
  }

  /**
   * A round trip landed. Half of it is how far behind the host's clock reading
   * is by the time it gets here, which is the whole of the arithmetic.
   */
  heard(msg: {t: number; clock: number}): void {
    const now = (performance.now() - this.began) / 1000;
    const rtt = now - msg.t;
    if (rtt < 0) {
      return;
    }
    this.trips.push({rtt, offset: msg.clock + rtt / 2 - now});
    if (this.trips.length > this.rules.keepPings) {
      this.trips.shift();
    }
    let best = this.trips[0];
    for (const trip of this.trips) {
      if (trip.rtt < best.rtt) {
        best = trip;
      }
    }
    this.offset = best.offset;
    const ms = Math.round(best.rtt * 1000);
    for (const member of this.members.values()) {
      member.ping = ms;
    }
    this.say({kind: "lag", ms});
  }

  /** The round trip this screen has measured, in milliseconds. */
  get ping(): number {
    return this.members.values().next().value?.ping ?? 0;
  }

  close(): void {
    window.clearInterval(this.beat);
    window.clearInterval(this.watch);
    for (const member of this.members.values()) {
      member.words?.close();
      member.cars?.close();
    }
    this.members.clear();
    this.peer.destroy();
  }

  /** A guest turning up. Its two channels arrive separately and in either
   *  order, so the member is made on whichever comes first. */
  private take(conn: DataConnection): void {
    let member = this.members.get(conn.peer);
    if (!member) {
      member = new Member();
      this.members.set(conn.peer, member);
    }
    if (conn.label === CARS) {
      member.cars = conn;
    } else {
      member.words = conn;
    }
    this.listen(conn.peer, conn);
  }

  private listen(id: string, conn: DataConnection): void {
    conn.on("open", () => {
      // Announced once both channels are up, so nobody is told about a screen
      // it cannot yet send anything to.
      if (this.members.get(id)?.open) {
        this.handlers.onJoin?.(id);
      }
    });
    conn.on("data", data => {
      const member = this.members.get(id);
      if (member) {
        member.heard = performance.now();
      }
      if (conn.label === CARS) {
        this.handlers.onCars?.(id, data);
        return;
      }
      // The clock questions are the room's own business and never reach the
      // game: it would have to learn how to answer them, and there is nothing
      // about a countdown in them.
      const clock = tidyClocks(data);
      if (clock?.kind === "ping") {
        this.answer(id, clock);
      } else if (clock?.kind === "pong") {
        this.heard(clock);
      } else if (clock?.kind === "lag") {
        this.setPing(id, clock.ms);
      } else {
        const msg = this.rules.tidy(data);
        if (msg) {
          this.handlers.onControl?.(id, msg);
        }
      }
    });
    conn.on("close", () => this.drop(id));
    conn.on("error", () => this.drop(id));
  }

  /** Lets go of whoever has not been heard for a while. Every screen hears from
   *  every other that it talks to each time the clocks are compared. */
  private listenOut(): void {
    const now = performance.now();
    const slept = now - this.looked > ASLEEP;
    this.looked = now;
    for (const [id, member] of [...this.members]) {
      if (slept) {
        // It was this screen that was put away, and not theirs.
        member.heard = now;
      } else if (now - member.heard > (this.rules.stays?.quiet ?? 0) * 1000) {
        this.turnAway(id);
      }
    }
  }

  /** Hangs up on one screen. */
  turnAway(id: string): void {
    const member = this.members.get(id);
    this.drop(id);
    member?.words?.close();
    member?.cars?.close();
  }

  private drop(id: string): void {
    if (!this.members.delete(id)) {
      return;
    }
    this.handlers.onLeave?.(id);
  }
}

/**
 * Finds out which rooms are on this very network, without going into any.
 *
 * A browser will not say what its own address in the house is, nor try anybody
 * else's. But two of them that are given no help from outside can only ever meet
 * inside, so this tries to, and hangs up again at once. Whoever is in the room
 * hears nothing of it.
 *
 * The other screen may say how it looks from outside as well, and some phone
 * companies let anybody at all in by that. So that is left out of what it says.
 */
export class Neighbours {
  private peer: Promise<Peer> | null = null;

  constructor(
    private readonly rules: Pick<RoomRules<never>, "game">,
    /** Seconds. Inside one house it takes a fraction of one. */
    private readonly waits: number,
  ) {}

  async has(code: string): Promise<boolean> {
    this.peer ??= wake(
      new Peer({debug: 0, ...broker, config: {iceServers: []}}),
    );
    const mine = this.peer;
    const conn = await mine
      .then(peer =>
        peer.connect(`${this.rules.game}-${code}`, {
          label: WORDS,
          reliable: true,
          serialization: "json",
        }),
      )
      .catch(() => undefined);
    if (!conn) {
      // The broker has gone, or never came. Another go is with a new one.
      if (this.peer === mine) {
        this.close();
      }
      return false;
    }
    insideOnly(conn.peerConnection);
    let late = 0;
    try {
      await Promise.race([
        opened(conn),
        new Promise((_done, fail) => {
          late = window.setTimeout(fail, this.waits * 1000);
        }),
      ]);
      return true;
    } catch {
      return false;
    } finally {
      window.clearTimeout(late);
      conn.close();
    }
  }

  close(): void {
    void this.peer?.then(
      peer => peer.destroy(),
      () => {},
    );
    this.peer = null;
  }
}

/** Has it take no notice of any address but those inside the house. */
function insideOnly(link: RTCPeerConnection): void {
  const add = link.addIceCandidate.bind(link);
  const hear = link.setRemoteDescription.bind(link);
  link.addIceCandidate = async (one?: RTCIceCandidateInit | null) => {
    if (!one?.candidate || / typ host\b/.test(one.candidate)) {
      await add(one ?? undefined);
    }
  };
  link.setRemoteDescription = async (said: RTCSessionDescriptionInit) => {
    const sdp = said.sdp?.replace(
      /^a=candidate:(?!.* typ host\b).*\r?\n/gm,
      "",
    );
    await hear({type: said.type, sdp});
  };
}

/** Milliseconds: before going back to a broker that was lost; and between two
 *  looks a second apart, if the page was asleep for some of it. */
const RECONNECT = 2000;
const ASLEEP = 4000;

async function optionsFor({
  servers,
}: Pick<RoomRules<never>, "servers">): Promise<PeerOptions> {
  return {
    debug: 0,
    ...broker,
    ...(servers ? {config: {iceServers: await servers()}} : {}),
  };
}

function tidyClocks(value: unknown): Clocks | null {
  const msg = (value ?? {}) as Record<string, unknown>;
  const {kind, t, clock, ms} = msg;
  if (kind === "ping" && Number.isFinite(t)) {
    return {kind, t: t as number};
  }
  if (kind === "pong" && Number.isFinite(t) && Number.isFinite(clock)) {
    return {kind, t: t as number, clock: clock as number};
  }
  if (kind === "lag" && Number.isFinite(ms)) {
    return {kind, ms: Math.max(0, ms as number)};
  }
  return null;
}

type Letters = Pick<RoomRules<never>, "code" | "alphabet">;

/** A code a child can read off a screen: no O against 0, no I against 1. */
function newCode({code: long, alphabet}: Letters): string {
  let code = "";
  for (let i = 0; i < long; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

/** Tidies up whatever was typed or scanned into something that could be a
 *  code, so a lower-case URL still joins the right room. */
export function tidyCode(raw: string, {code: long, alphabet}: Letters): string {
  const up = raw.trim().toUpperCase();
  let code = "";
  for (const ch of up) {
    if (alphabet.includes(ch)) {
      code += ch;
    }
  }
  return code.slice(0, long);
}

/**
 * A code out of whatever somebody typed or pasted.
 *
 * Usually five characters typed off another screen. Sometimes the whole
 * address they arrived in, because a parent forwarded the link rather than the
 * code — so anything after `join=` wins, and what is left is held to the
 * alphabet a code is made of.
 */
export function codeFromText(raw: string, letters: Letters): string {
  const at = raw.lastIndexOf("join=");
  return tidyCode(at >= 0 ? raw.slice(at + "join=".length) : raw, letters);
}

/** The broker answering: a peer is no use until it has an id. */
function wake(peer: Peer): Promise<Peer> {
  return new Promise((done, fail) => {
    peer.once("open", () => done(peer));
    peer.once("error", err => {
      peer.destroy();
      fail(err);
    });
  });
}

/** Whether that is what comes of joining a room that is there, when there is no
 *  way through to it. A wrong code or no internet is something else. */
export const noWayThrough = (error: unknown): boolean => {
  const {message, type} = (error ?? {}) as {message?: string; type?: string};
  return message === NOBODY || type === "negotiation-failed";
};
const NOBODY = "nobody answered";

/** Rejects when the broker says there is nobody there, or when nobody has
 *  answered for long enough that there plainly is not. */
function gaveUp(peer: Peer, seconds: number): Promise<never> {
  return new Promise((_done, fail) => {
    peer.on("error", err => fail(err));
    window.setTimeout(() => fail(new Error(NOBODY)), seconds * 1000);
  });
}

function opened(conn: DataConnection): Promise<void> {
  return new Promise((done, fail) => {
    if (conn.open) {
      done();
      return;
    }
    conn.once("open", () => done());
    conn.once("error", fail);
    conn.once("close", () => fail(new Error("closed")));
  });
}

/**
 * Opens a channel that never resends a lost packet.
 *
 * `reliable: false` in PeerJS only turns ordering off: the browser still
 * resends anything that goes missing, so a lost car packet gets a second trip
 * after the next one has already made it stale. For the cars that is wasted
 * air at the moment the wi-fi is already struggling. PeerJS has no option for
 * it (1.5.5 hard-codes `{ordered}`), so this sets it on the way past.
 *
 * Only the side that opens a channel decides this — the other end adopts it
 * when the channel arrives — and here that is always the guest. `connect`
 * makes its channel before it returns, so the wrapper is in place for exactly
 * that one call and nothing else ever sees it.
 */
function lossy(open: () => DataConnection): DataConnection {
  const proto = RTCPeerConnection.prototype;
  const make = proto.createDataChannel;
  proto.createDataChannel = function (label, options) {
    return make.call(this, label, {...options, maxRetransmits: 0});
  };
  try {
    return open();
  } finally {
    proto.createDataChannel = make;
  }
}
