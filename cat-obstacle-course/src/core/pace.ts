import {PACE} from "../config";

export type PaceLevel = (typeof PACE.levels)[number];

const KEY = "cat-obstacle-course:pace";
const LAST = PACE.levels.length - 1;

/**
 * Watches how fast the frames come, and settles on how much can be drawn.
 *
 * Nothing in Safari says which iPad this is, so it is found out by trying. The
 * answer is kept, so that an old one is only slow the first time.
 */
export class Pace {
  private at = 0;
  private frames = 0;
  private seconds = 0;
  private easyFor = 0;
  /** How fast it went before anything was given up. */
  private before = 0;
  /** A step back up did not last. */
  private settled = false;
  private climbed = false;
  /** Held to a slow pace by something that is not the drawing. */
  private held = false;

  constructor(private readonly apply: (level: PaceLevel) => void) {
    let kept = 0;
    try {
      kept = Number(localStorage.getItem(KEY)) || 0;
    } catch {
      // Private browsing. It will be found out again.
    }
    this.set(kept);
  }

  get level(): number {
    return this.at;
  }

  set(level: number): void {
    this.at = Math.max(0, Math.min(LAST, Math.round(level)));
    this.frames = this.seconds = this.easyFor = 0;
    this.apply(PACE.levels[this.at]);
    try {
      localStorage.setItem(KEY, String(this.at));
    } catch {
      // As above.
    }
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
    if (this.seconds < PACE.patience) {
      return;
    }
    const fps = this.frames / this.seconds;
    const took = this.seconds;
    this.frames = this.seconds = 0;
    if (fps < PACE.slow) {
      this.easyFor = 0;
      this.slower(fps);
    } else if (fps > PACE.easy) {
      this.held = false;
      this.easyFor += took;
      if (this.easyFor > PACE.comfortable && this.at > 0 && !this.settled) {
        this.climbed = true;
        this.before = 0;
        this.set(this.at - 1);
      }
    }
  }

  private slower(fps: number): void {
    if (this.held) {
      return;
    }
    if (this.climbed) {
      // So it was right where it was before.
      this.climbed = false;
      this.settled = true;
    }
    this.before ||= fps;
    if (this.at < LAST) {
      this.set(this.at + (fps < PACE.crawling ? 2 : 1));
    } else if (fps < this.before * PACE.worthIt) {
      // No better for any of it: have the good looks back.
      this.held = true;
      this.before = 0;
      this.set(1);
    }
  }
}
