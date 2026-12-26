import calmUrl from "../assets/calm.mp3";

/**
 * The tune that is on in the shop.
 *
 * Played by the page's own player and not through the rest of the sounds, so
 * that it comes in as it is needed instead of all being unpacked at once, which
 * would be thirty megabytes. An iPad ignores how loud that is asked to be, so
 * the file itself is quiet. How it was made is in `music/calm.py`.
 */
export class Music {
  private readonly tune = new Audio();
  private muted = false;
  /** Not until something has been touched: no browser would allow it. */
  private wanted = false;

  constructor() {
    this.tune.loop = true;
    this.tune.preload = "none";
    this.tune.src = calmUrl;
    // An iPad only counts a finger coming up, and may stop it at any time.
    for (const type of ["pointerup", "touchend", "click"]) {
      window.addEventListener(
        type,
        () => {
          this.wanted = true;
          this.see();
        },
        true,
      );
    }
    document.addEventListener("visibilitychange", () => this.see());
    window.addEventListener("pagehide", () => this.tune.pause());
    window.addEventListener("pageshow", () => this.see());
  }

  mute(muted: boolean): void {
    this.muted = muted;
    this.see();
  }

  get playing(): boolean {
    return !this.tune.paused;
  }

  private see(): void {
    if (this.muted || document.hidden || !this.wanted) {
      this.tune.pause();
    } else if (this.tune.paused) {
      this.tune.play().catch(() => {});
    }
  }
}
