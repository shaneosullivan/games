import {KARTS, BIKES, RACING, TOGETHER} from "../config";
import type {Peer, Shared} from "../racing/kartRace";
import type {Racer} from "../racing/rival";
import type {Friends} from "./friends";
import type {Party} from "./party";
import type {Start} from "./play";
import type {Pace} from "./state";

/** Which kart or bicycle is whose: the same on every screen, and in a kart as
 *  near as there is to the colour that their name is in. */
export const machineOf = (ride: Start["ride"], seat: number): number =>
  ride === "kart" ? TOGETHER.karts[seat] : seat % BIKES.all.length;

const colourOf = (ride: Start["ride"], seat: number): number =>
  ride === "kart"
    ? (KARTS[machineOf(ride, seat)].paint ?? RACING.own)
    : parseInt(TOGETHER.colours[seat].slice(1), 16);

/**
 * One race on several screens.
 *
 * Each player is driven on their own screen, and is where that says on the
 * others. Whoever asked for the race also drives the ones that nobody is
 * playing, and says where they are. If there is no more word of those, as that
 * player has had enough, each of the other screens goes on with them by itself.
 */
export class SharedRace implements Shared {
  readonly n: number;
  readonly ride: Start["ride"];
  readonly at: number;
  readonly place: number;
  readonly colour: number;
  readonly peers: ReadonlyArray<Peer & {seat: number}>;
  private readonly leads: boolean;
  private word: {at: number; all: ReadonlyArray<Pace>} | null = null;
  private due = 0;

  constructor(
    private readonly party: Party,
    private readonly friends: Friends,
    {n, at, seats, ride}: Start,
  ) {
    this.n = n;
    this.ride = ride;
    this.at = at;
    this.place = seats.indexOf(party.seat);
    this.leads = this.place === 0;
    this.colour = colourOf(ride, party.seat);
    this.peers = seats
      .filter(seat => seat !== party.seat)
      .map(seat => ({
        ...{seat, colour: colourOf(ride, seat), here: false, home: 0},
        ...{x: 0, z: 0, yaw: 0, vx: 0, vz: 0, gone: 0, off: 0, v: 0},
      }));
  }

  now(): number {
    return this.party.now();
  }

  refresh(): void {
    for (const peer of this.peers) {
      const is = this.friends.find(peer.seat)?.racing(this.n);
      peer.here = Boolean(is);
      if (is) {
        // Whoever has given it up is left where they last were in it.
        Object.assign(peer, is, {v: Math.hypot(is.vx, is.vz)});
      }
    }
  }

  hearRivals(at: number, all: ReadonlyArray<Pace>): void {
    if (!this.leads && at > (this.word?.at ?? -Infinity)) {
      this.word = {at, all};
    }
  }

  led(): ReadonlyArray<Racer> | null {
    const {word} = this;
    if (!word) {
      return null;
    }
    // As far behind as the friends are, or a kart would be beside one of them
    // here and ahead of it there.
    const since = this.now() - TOGETHER.smooth - word.at;
    return since < RACING.shared.alone
      ? word.all.map(one => ({...one, gone: one.gone + one.v * since}))
      : null;
  }

  tell(rivals: ReadonlyArray<Racer>, dt: number): void {
    this.due -= dt;
    if (this.leads && this.due <= 0 && rivals.length > 0) {
      this.due = Math.max(0, this.due + 1 / RACING.shared.rate);
      this.party.tellRivals(this.n, rivals);
    }
  }

  home(time: number): void {
    this.party.tell({do: "home", n: this.n, time});
  }

  /** One of the others is over the line. */
  hearHome(seat: number, time: number): void {
    const peer = this.peers.find(one => one.seat === seat);
    if (peer) {
      peer.home = time;
    }
  }
}
