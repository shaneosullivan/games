import {SHARPNESS} from "../config";

/**
 * Draws the picture a little smaller while frames are coming slowly, and puts
 * it back once they are not.
 *
 * The other games have shared/easeOff.ts for this. That only ever goes down,
 * and gives up the shadows on the way, which suits a small game on a poor
 * tablet. Here what is slow is one view and not another: over the whole town
 * and not down in a street. And a town without its shadows is a poor swap for
 * a few frames, so all that is given up is pixels.
 *
 * A page cannot ask how hard a frame was, only when the next one came, so it
 * has to feel its way. If going all the way down made no difference it goes
 * all the way back, since it was not the pixels that were slow — or the tablet
 * is saving its battery and will show no more than thirty whatever it is
 * given. Not after one step: a screen that shows sixty or thirty and nothing
 * between can take two or three to show for it. And going back up is a guess,
 * made less often each time it turns out to have been wrong.
 */
export class Sharpness {
  private step = 0;
  private last = -Infinity;
  /** How long each took since it was last judged, seconds. */
  private readonly each: Array<number> = [];
  private seconds = -SHARPNESS.settle;
  /** Seconds it has been quick for, and must be before going up a step. */
  private quick = 0;
  private patience: number = SHARPNESS.patience;
  /** Milliseconds a frame before it began going down, until that is judged. */
  private before = 0;
  /** Whether the last step was up, and has not been judged. */
  private rose = false;
  /** Seconds to leave it alone for, after finding that pixels do not help. */
  private rest = 0;
  private restFor: number = SHARPNESS.rest;

  constructor(
    private readonly set: (share: number) => void,
    /** Asked to give up something other than pixels. Whether it did. */
    private readonly ease: () => boolean,
  ) {}

  /** The share of full size that the picture is drawn at, each way. */
  get share(): number {
    return SHARPNESS.steps[this.step];
  }

  private go(step: number): void {
    this.step = step;
    this.quick = 0;
    this.seconds = -SHARPNESS.settle;
    this.each.length = 0;
    this.set(this.share);
  }

  /** Call once for every frame that is drawn. */
  frame(now: number): void {
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > SHARPNESS.away) {
      // A tab that was put away, and not a slow frame.
      this.each.length = 0;
      this.seconds = -SHARPNESS.settle;
      return;
    }
    this.rest -= dt;
    if (this.seconds < 0) {
      this.seconds = Math.min(0, this.seconds + dt);
      return;
    }
    this.seconds += dt;
    this.each.push(dt);
    if (this.seconds < SHARPNESS.watch) {
      return;
    }
    // How they mostly were, without the few that stuck.
    const most = this.each.sort((a, b) => a - b);
    most.length = Math.ceil(most.length * (1 - SHARPNESS.stuck));
    const each = (most.reduce((a, b) => a + b, 0) / most.length) * 1000;
    const watched = this.seconds;
    this.each.length = this.seconds = 0;

    const {rose} = this;
    this.rose = false;
    if (each > SHARPNESS.slow) {
      this.quick = 0;
      if (rose) {
        this.patience = Math.min(this.patience * 2, SHARPNESS.mostPatience);
      }
      if (this.step < SHARPNESS.steps.length - 1) {
        if (this.rest <= 0) {
          this.before ||= each;
          this.go(this.step + 1);
        }
      } else if (each > SHARPNESS.poor && this.ease()) {
        // Judged afresh, from how it is without whatever that was.
        this.before = 0;
        this.seconds = -SHARPNESS.settle;
      } else if (this.before && each > this.before * SHARPNESS.worthIt) {
        this.rest = this.restFor;
        this.restFor = Math.min(this.restFor * 2, SHARPNESS.mostRest);
        this.before = 0;
        this.go(0);
      } else {
        this.before = 0;
      }
      return;
    }
    this.before = 0;
    if (rose) {
      this.patience = SHARPNESS.patience;
    }
    this.quick = each < SHARPNESS.quick ? this.quick + watched : 0;
    if (this.step > 0 && this.quick >= this.patience) {
      this.rose = true;
      this.go(this.step - 1);
    }
  }
}
