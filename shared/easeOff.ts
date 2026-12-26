/**
 * Draws less when a tablet cannot keep up.
 *
 * Shared because it is one piece of machinery with fiddly parts: what to give
 * up, in which order, and when not to. Half the games here had no such thing,
 * and drew twice as many pixels as they needed on a tablet that could manage
 * three frames in a second, which to a child is a game that has frozen.
 *
 * It only ever gives things up while a game is going, so nothing flickers
 * between two looks. Next time it starts one step better than it finished, in
 * case it was only the tablet having a bad day. The cat, the dogs and the cars
 * have their own, which know about fur and tracks.
 *
 * The shapes it wants are described here and not imported, so that this file
 * needs no `three` of its own.
 */
interface Drawer {
  setPixelRatio(ratio: number): void;
}

interface Light {
  castShadow: boolean;
}

/** Best first. Shadows go late, since they are what puts things on the ground,
 *  but they do have to go: every one of them is the whole scene drawn twice. */
const STEPS = [
  {pixels: 2, shadows: true},
  {pixels: 1.5, shadows: true},
  {pixels: 1.1, shadows: true},
  {pixels: 1, shadows: false},
  {pixels: 0.7, shadows: false},
] as const;
const LAST = STEPS.length - 1;

/** Frames a second under which it is struggling. Below 30, because that is what
 *  a tablet saving its battery is held to, whatever it has to draw. */
const SLOW = 26;
/** And under which there is no point in going down one step at a time. */
const CRAWLING = 14;
/** Seconds watched before deciding, and let pass first, since the first frames
 *  after any change are slow on every tablet. */
const WATCH = 1;
const SETTLE = 0.6;
/** A gap this long is a tab that was put away and not a frame. */
const AWAY = 2;

export class EaseOff {
  private at = 0;
  private last = 0;
  private frames = 0;
  private seconds = -SETTLE;
  private readonly key: string;

  constructor(
    game: string,
    private readonly drawer: Drawer,
    /** Whatever throws a shadow. */
    private readonly lights: ReadonlyArray<Light> = [],
  ) {
    this.key = `${game}:ease`;
    let kept = 0;
    try {
      kept = Number(localStorage.getItem(this.key)) || 0;
    } catch {
      // Not allowed to keep anything. It is found out again each time.
    }
    this.set(Math.max(0, Math.min(LAST, kept - 1)));
  }

  /** Pixels to a point, for a game that sets that for itself as well. */
  get pixels(): number {
    return Math.min(window.devicePixelRatio, STEPS[this.at].pixels);
  }

  /** How far down it has gone; 0 is everything. */
  get level(): number {
    return this.at;
  }

  private set(level: number): void {
    this.at = level;
    this.frames = 0;
    this.seconds = -SETTLE;
    this.drawer.setPixelRatio(this.pixels);
    for (const light of this.lights) {
      light.castShadow = STEPS[level].shadows;
    }
  }

  /** Call once for every frame that is drawn. */
  frame(now = performance.now()): void {
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > AWAY) {
      this.frames = 0;
      this.seconds = -SETTLE;
      return;
    }
    this.seconds += dt;
    if (this.seconds <= 0) {
      return;
    }
    this.frames++;
    if (this.seconds < WATCH) {
      return;
    }
    const fps = this.frames / this.seconds;
    this.frames = this.seconds = 0;
    if (fps >= SLOW || this.at === LAST) {
      return;
    }
    this.set(fps < CRAWLING ? LAST : this.at + 1);
    try {
      localStorage.setItem(this.key, String(this.at));
    } catch {
      // As above.
    }
  }
}
