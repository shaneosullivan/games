import {PACE} from "../config";

export type PaceLevel = (typeof PACE.levels)[number];

// A new name when the levels change what they mean: what was kept under the
// old one says nothing about these.
const KEY = "cat-obstacle-course:pace-2";
const LAST = PACE.levels.length - 1;

/**
 * Watches how fast the frames come, and settles on how much can be drawn.
 *
 * Nothing in Safari says which iPad this is, so it is found out by trying. It
 * starts with little, which nearly any of them can do, and tries the most while
 * the cat is still being picked: a new iPad has it before the game begins, and
 * an old one is slow for a second at most, once. The answer is kept.
 */
export class Pace {
  private at: number = PACE.first;
  private frames = 0;
  private seconds = 0;
  private easyFor = 0;
  /** Where it was, and how fast it went there, while something is tried. */
  private trying: {from: number; was: number} | null = null;
  /** The most there is any point in trying: anything above was too much. */
  private limit = 0;
  /** Held to a slow pace by something that is not the drawing. */
  private held = false;

  constructor(
    private readonly apply: (level: PaceLevel) => void,
    /** Nobody is playing yet, so it does not matter if it stutters. */
    private readonly idle: () => boolean = () => false,
  ) {
    let kept: string | null = null;
    try {
      kept = localStorage.getItem(KEY);
    } catch {
      // Private browsing. It will be found out again.
    }
    const [level, limit] = (kept ?? "").split(":");
    this.limit = Number(limit) || 0;
    this.set(kept ? Number(level) || 0 : PACE.first);
  }

  get level(): number {
    return this.at;
  }

  set(level: number): void {
    this.at = Math.max(0, Math.min(LAST, Math.round(level)));
    this.frames = this.seconds = this.easyFor = 0;
    this.apply(PACE.levels[this.at]);
    this.keep();
  }

  private keep(): void {
    // Not while trying: closed half way through, it would start with too much.
    const level = this.trying ? this.trying.from : this.at;
    try {
      localStorage.setItem(KEY, `${level}:${this.limit}`);
    } catch {
      // As above.
    }
  }

  private attempt(level: number, was: number): void {
    this.trying = {from: this.at, was};
    this.set(level);
  }

  /** Every frame, with how long it took. */
  frame(dt: number): void {
    // One long gap is a shader being made ready or the page coming back, and
    // says nothing about how it runs.
    if (dt > PACE.stall) {
      this.frames = this.seconds = 0;
      return;
    }
    this.frames++;
    this.seconds += dt;
    if (this.seconds < (this.trying ? PACE.glance : PACE.patience)) {
      return;
    }
    const fps = this.frames / this.seconds;
    const took = this.seconds;
    this.frames = this.seconds = 0;

    if (this.trying) {
      const {from, was} = this.trying;
      this.trying = null;
      if (fps < Math.min(PACE.slow, was * PACE.asGood)) {
        if (this.at < PACE.second && fps > PACE.hopeless) {
          this.limit = this.at + 1;
          this.trying = {from, was};
          this.set(Math.min(from, PACE.second));
          return;
        }
        // Hopeless, so nothing in between is worth stopping the game for.
        this.limit = fps > PACE.hopeless ? this.at + 1 : from;
        this.set(from);
      } else {
        this.held = fps < PACE.slow;
        this.keep();
      }
    } else if (fps < PACE.slow) {
      this.easyFor = 0;
      if (this.held && fps > PACE.capped[0]) {
        return;
      }
      this.held = false;
      if (this.at < LAST) {
        this.set(fps < PACE.crawling ? LAST : this.at + 1);
      } else if (
        this.limit < this.at &&
        fps > PACE.capped[0] &&
        fps < PACE.capped[1]
      ) {
        // Exactly 30 is an iPad saving its battery, whatever it draws; or an
        // old one that happens to manage 30. Drawing more tells them apart.
        this.attempt(Math.max(1, this.limit), fps);
      }
    } else if (fps > PACE.easy) {
      this.held = false;
      this.easyFor += took;
      const idle = this.idle();
      if (this.at > this.limit && (idle || this.easyFor > PACE.comfortable)) {
        this.attempt(idle ? this.limit : this.at - 1, fps);
      }
    }
  }
}
