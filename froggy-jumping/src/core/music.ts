import musicUrl from "../audio/splash-and-pluck.m4a";
import {MUSIC} from "../config";

/**
 * The background music, "Splash and Pluck", round and round.
 *
 * Through Web Audio rather than an <audio> element, because an element loops
 * with a gap at the join — every ninety-five seconds a little hiccup — and a
 * buffer looping in Web Audio has none.
 *
 * Nothing plays until the page has been touched: a browser will not make a
 * sound before then, an iPad least of all, so `wake` is called from the first
 * touch or key and everything is built there. It goes quiet while the page is
 * hidden, rather than playing on to a child who has moved on, and stops dead
 * the moment the game is left — see `stop`.
 *
 * The file is AAC: it came as Opus, which an iPad will not play out of an
 * .m4a, and was converted for it. See the README.
 */
export class Music {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private muted = false;

  constructor() {
    // Left by any way at all — the home button, the browser's back, a link
    // — and not just hidden: stopped, not paused.
    window.addEventListener("pagehide", () => this.stop());
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) {
        return;
      }
      if (document.hidden) {
        void this.ctx.suspend();
      } else {
        void this.ctx.resume();
      }
    });
  }

  /**
   * Stops it at once and lets the whole thing go: leaving the game. The
   * next `wake` starts it afresh — which is what coming back to the game,
   * with the browser's back, needs.
   */
  stop(): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    this.ctx = null;
    this.gain = null;
    void ctx.close();
  }

  /** From the first touch or key: start it. Safe to call again. */
  wake(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : MUSIC.volume;
    gain.connect(ctx.destination);
    this.gain = gain;
    void fetch(musicUrl)
      .then(r => r.arrayBuffer())
      .then(bytes => ctx.decodeAudioData(bytes))
      .then(buffer => {
        // Left before it had loaded.
        if (this.ctx !== ctx) {
          return;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        // Faded in rather than switched on, so the first touch is not met
        // with a wall of sound.
        const now = ctx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(
          this.muted ? 0 : MUSIC.volume,
          now + MUSIC.fadesIn,
        );
        source.start();
      })
      // Stopped while it was still loading: decoding into a context that
      // has been closed fails, and that is fine.
      .catch(() => undefined);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.gain) {
      const now = this.ctx.currentTime;
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setTargetAtTime(muted ? 0 : MUSIC.volume, now, 0.08);
    }
  }
}
