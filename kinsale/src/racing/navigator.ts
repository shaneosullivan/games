import {RALLY} from "../config";
import type {CoDriver} from "../core/coDriver";
import type {Streets} from "../world/streets";
import type {KartRace} from "./kartRace";
import {callsOf} from "./paceNotes";
import type {Call, Corner} from "./paceNotes";
import type {Track} from "./track";

// Sat beside the driver with the notes, in a rally car against the clock: when
// to read each one out. It is to have been said, and thought about, before they
// have to brake for it, so how early that is goes by how fast they are going.

const {notes: N} = RALLY;

export class Navigator {
  private readonly made = new Map<Track, Array<Call>>();
  private calls: Array<Call> = [];
  private track: Track | null = null;
  private next = 0;
  private clock = -1;

  constructor(
    private readonly voice: CoDriver,
    private readonly streets: Streets,
    private readonly quiet: () => boolean,
  ) {}

  /** The corner they are in or coming to and the one after it, and how far off
   *  the first is, metres. */
  coming: {corners: ReadonlyArray<Corner>; off: number} | null = null;

  update(race: KartRace, rally: boolean): void {
    const {track, stage} = race;
    if (rally) {
      // Before they are wanted, or the first would come too late.
      this.voice.load();
    }
    const on = rally && race.contest === "trial" && track !== null;
    if (!on || (stage !== "grid" && stage !== "run")) {
      if (this.track) {
        this.voice.hush();
        this.track = this.coming = null;
      }
      return;
    }
    // Another go is from the beginning again.
    if (this.track !== track || race.time < this.clock) {
      let calls = this.made.get(track);
      if (!calls) {
        calls = callsOf(track, this.streets);
        this.made.set(track, calls);
      }
      this.calls = calls;
      this.track = track;
      this.next = 0;
      this.voice.hush();
    }
    this.clock = race.time;
    const {gone, v} = race.going;
    this.look(gone);

    const {calls, voice} = this;
    // Whatever they are already through is of no use to anybody.
    while (this.next < calls.length) {
      const {corners} = calls[this.next];
      if (gone < corners[corners.length - 1].from) {
        break;
      }
      this.next++;
    }
    const call = calls[this.next];
    if (!call || voice.talking) {
      return;
    }
    // Those of it that are still to come.
    const from = call.corners.findIndex(c => c.from > gone);
    const says = call.says.slice(from).flat();
    const all = [...says, ...call.after];
    const corner = call.corners[from];
    const slow = Math.sqrt(N.grip * 9.8 * corner.radius);
    const braking = Math.max(0, v * v - slow * slow) / (2 * N.brakes);
    const early = v * (voice.takes(all) + N.spare) + braking;
    if (corner.from - gone < early || (stage === "grid" && this.next === 0)) {
      this.next++;
      if (!this.quiet()) {
        // Behind with it, the next one matters more than how far off that is.
        const after = calls[this.next];
        const late =
          after && after.from - gone < v * (voice.takes(all) + N.spare);
        voice.say(late ? says : all);
      }
    }
  }

  private look(gone: number): void {
    const all = this.calls.flatMap(c => c.corners);
    const k = all.findIndex(c => c.to > gone);
    this.coming =
      k < 0
        ? null
        : {corners: all.slice(k, k + 2), off: Math.max(0, all[k].from - gone)};
  }
}
