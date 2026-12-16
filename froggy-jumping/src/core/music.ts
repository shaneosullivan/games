import musicUrl from "../audio/splash-and-pluck.m4a";
import {MUSIC, SOUNDS} from "../config";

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
 *
 * And the frog's own noises — a splash when it goes in the water, a gulp
 * when it eats flies — through the same context, so the sound switch
 * hushes them with the music. Made here from noise and a few notes rather
 * than loaded: each is a few lines and costs the download nothing.
 */
export class Music {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  /** The noises' own volume, apart from the music's. */
  private effects: GainNode | null = null;
  /** A second of white noise, made once, for the splashes. */
  private noise: AudioBuffer | null = null;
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
    this.effects = null;
    this.noise = null;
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
    const effects = ctx.createGain();
    effects.gain.value = this.muted ? 0 : SOUNDS.volume;
    effects.connect(ctx.destination);
    this.effects = effects;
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
    if (this.ctx && this.effects) {
      const now = this.ctx.currentTime;
      this.effects.gain.setTargetAtTime(muted ? 0 : SOUNDS.volume, now, 0.08);
    }
  }

  /**
   * Into the water: a low plop as it breaks the surface, falling in pitch,
   * and the rush of the splash after it — noise through a filter that
   * closes as the water settles.
   */
  splash(): void {
    const ctx = this.ctx;
    const out = this.effects;
    if (!ctx || !out || this.muted) {
      return;
    }
    const now = ctx.currentTime;

    const plop = ctx.createOscillator();
    plop.type = "sine";
    plop.frequency.setValueAtTime(320, now);
    plop.frequency.exponentialRampToValueAtTime(70, now + 0.16);
    const plopGain = ctx.createGain();
    plopGain.gain.setValueAtTime(0.0001, now);
    plopGain.gain.exponentialRampToValueAtTime(0.9, now + 0.01);
    plopGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    plop.connect(plopGain).connect(out);
    plop.start(now);
    plop.stop(now + 0.22);

    const rush = ctx.createBufferSource();
    rush.buffer = this.whiteNoise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(3200, now + 0.02);
    filter.frequency.exponentialRampToValueAtTime(300, now + 0.55);
    const rushGain = ctx.createGain();
    rushGain.gain.setValueAtTime(0.0001, now);
    rushGain.gain.exponentialRampToValueAtTime(0.5, now + 0.04);
    rushGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    rush.connect(filter).connect(rushGain).connect(out);
    rush.start(now);
    rush.stop(now + 0.62);
  }

  /**
   * Flies eaten: a quick wet snap and then a gulp — two short notes, the
   * second sliding down, as a cartoon frog swallows.
   */
  gulp(): void {
    const ctx = this.ctx;
    const out = this.effects;
    if (!ctx || !out || this.muted) {
      return;
    }
    const now = ctx.currentTime;
    const note = (
      at: number,
      from: number,
      to: number,
      long: number,
      loud: number,
    ): void => {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(from, now + at);
      osc.frequency.exponentialRampToValueAtTime(to, now + at + long);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(loud, now + at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + long);
      osc.connect(gain).connect(out);
      osc.start(now + at);
      osc.stop(now + at + long + 0.02);
    };
    // The snap of the tongue, then the swallow.
    note(0, 900, 1500, 0.05, 0.5);
    note(0.09, 520, 180, 0.16, 0.8);
  }

  private whiteNoise(ctx: AudioContext): AudioBuffer {
    if (!this.noise) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noise = buffer;
    }
    return this.noise;
  }
}
