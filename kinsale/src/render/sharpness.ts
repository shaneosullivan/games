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
 * given. All the way back is to where it began going down: from there is where
 * it was no help, and not from full size. Not after one step: a screen that
 * shows sixty or thirty and nothing between can take two or three to show for
 * it. And going back up is a guess, made less often each time it turns out to
 * have been wrong.
 *
 * One that still shows a steady thirty with the picture at its smallest is taken
 * to be held to that, by saving its battery. From then on thirty is as quick as
 * it gets, and not slow, or it would be left blurred for as long as they stay.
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
  /** And the step that it was at. */
  private began = 0;
  /** Whether the last step was up, and has not been judged. */
  private rose = false;
  /** Seconds to leave it alone for, after finding that pixels do not help. */
  private rest = 0;
  /** Milliseconds a frame when that was found. Much slower than it is another
   *  view, of which nothing is known. */
  private rested = 0;
  /** Whether it is held to thirty a second, whatever there is to draw. */
  private held = false;
  /** How many times running it has been poor at its smallest. */
  private poor = 0;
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
    const {held} = SHARPNESS;
    if (each < held.from) {
      this.held = false;
    }
    const smallest = this.step === SHARPNESS.steps.length - 1;
    this.poor = smallest && each > SHARPNESS.poor ? this.poor + 1 : 0;
    if (smallest && !this.held && each >= held.from && each <= held.to) {
      this.held = true;
      this.before = 0;
      this.go(0);
      return;
    }
    if (each > (this.held ? SHARPNESS.poor : SHARPNESS.slow)) {
      this.quick = 0;
      if (rose) {
        this.patience = Math.min(this.patience * 2, SHARPNESS.mostPatience);
      }
      if (!smallest) {
        if (this.rest <= 0 || each * SHARPNESS.worthIt ** 2 > this.rested) {
          this.rest = 0;
          if (!this.before) {
            this.before = each;
            this.began = this.step;
          }
          const by = each > SHARPNESS.hurry ? 2 : 1;
          this.go(Math.min(this.step + by, SHARPNESS.steps.length - 1));
        }
      } else if (
        // What is given up does not come back, so not for one bad second: while
        // the town is still being fetched and sent there are plenty.
        this.poor > 0 &&
        (each > SHARPNESS.crawls || this.poor >= SHARPNESS.running) &&
        this.ease()
      ) {
        // Judged afresh, from how it is without whatever that was.
        this.before = this.poor = 0;
        this.seconds = -SHARPNESS.settle;
      } else if (this.poor > 0 && this.poor < SHARPNESS.running) {
        // Not yet.
      } else if (this.before && each > this.before * SHARPNESS.worthIt) {
        this.rest = this.restFor;
        this.rested = this.before;
        this.restFor = Math.min(this.restFor * 2, SHARPNESS.mostRest);
        this.before = 0;
        this.go(this.began);
      } else {
        this.before = 0;
      }
      return;
    }
    this.before = 0;
    if (rose) {
      this.patience = SHARPNESS.patience;
    }
    this.quick =
      each < (this.held ? held.to : SHARPNESS.quick) ? this.quick + watched : 0;
    if (this.step > 0 && this.quick >= this.patience) {
      this.rose = true;
      this.go(this.step - 1);
    }
  }
}
