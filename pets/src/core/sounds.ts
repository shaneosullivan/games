import barkUrl from "../assets/bark.mp3";
import {SOUND} from "../config";

/** The noises that go on for as long as a tool is held. */
export type Running = "spray" | "water" | "dryer" | "buzz" | "pour";

/** Every sound in the shop, made rather than loaded: all but the bark, which
 *  is a recording of a real dog. */
export class Sounds {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private bark: AudioBuffer | null = null;
  private muted = false;
  private running: {what: Running; gain: GainNode; stop: () => void} | null =
    null;

  constructor() {
    // An iPad stops the sound whenever it likes and will only start it again
    // from a touch, so every touch makes sure. A finger going *down* does not
    // count as one to Safari.
    for (const type of ["pointerup", "touchend", "click"]) {
      window.addEventListener(type, () => this.start(), true);
    }
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.hold(null);
        void this.ctx?.suspend();
      } else {
        void this.ctx?.resume();
      }
    });
  }

  private start(): void {
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.out = ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 1;
      this.out.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      fetch(barkUrl)
        .then(r => r.arrayBuffer())
        .then(b => ctx.decodeAudioData(b))
        .then(b => (this.bark = b))
        .catch(() => {});
    }
    if (this.ctx.state !== "running") {
      this.ctx.resume().catch(() => {});
    }
  }

  mute(muted: boolean): void {
    this.muted = muted;
    if (this.out && this.ctx) {
      this.out.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.02);
    }
  }

  private hiss(
    type: BiquadFilterType,
    freq: number,
    q: number,
  ): {from: AudioBufferSourceNode; to: BiquadFilterNode} {
    const from = this.ctx!.createBufferSource();
    from.buffer = this.noise;
    from.loop = true;
    const to = this.ctx!.createBiquadFilter();
    to.type = type;
    to.frequency.value = freq;
    to.Q.value = q;
    from.connect(to);
    return {from, to};
  }

  /** Starts one going, or stops whatever was. */
  hold(what: Running | null): void {
    if (this.running?.what === what || (!this.running && !what)) {
      return;
    }
    const {ctx} = this;
    if (this.running && ctx) {
      const {gain, stop} = this.running;
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      window.setTimeout(stop, 400);
      this.running = null;
    }
    if (!what || !ctx || !this.out) {
      return;
    }
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(SOUND[what], ctx.currentTime, 0.04);
    gain.connect(this.out);
    const going: Array<AudioScheduledSourceNode> = [];
    if (what === "buzz") {
      for (const f of [118, 121.5]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = f;
        o.connect(gain);
        going.push(o);
      }
    } else {
      const [type, freq, q] = (
        {
          spray: ["highpass", 4200, 0.4],
          water: ["bandpass", 1500, 0.5],
          pour: ["bandpass", 620, 2.2],
          dryer: ["lowpass", 900, 0.8],
        } as const
      )[what];
      const {from, to} = this.hiss(type, freq, q);
      to.connect(gain);
      going.push(from);
      if (what === "dryer") {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(140, ctx.currentTime);
        o.frequency.linearRampToValueAtTime(235, ctx.currentTime + 0.5);
        o.connect(gain);
        going.push(o);
      }
    }
    going.forEach(o => o.start());
    this.running = {what, gain, stop: () => going.forEach(o => o.stop())};
  }

  private note(freq: number, at: number, long: number, loud: number): void {
    const {ctx, out} = this;
    if (!ctx || !out) {
      return;
    }
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + long);
  }

  private tick(freq: number, at: number, long: number, loud: number): void {
    const {ctx, out} = this;
    if (!ctx || !out) {
      return;
    }
    const t = ctx.currentTime + at;
    const {from, to} = this.hiss("bandpass", freq, 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    to.connect(g).connect(out);
    from.start(t, Math.random());
    from.stop(t + long);
  }

  /** Open, and shut. */
  snip(): void {
    this.tick(5200, 0, 0.04, SOUND.snip);
    this.tick(3400, 0.06, 0.05, SOUND.snip * 1.4);
  }

  stroke(): void {
    this.tick(2300, 0, 0.16, SOUND.brush);
  }

  pop(): void {
    this.note(520, 0, 0.1, SOUND.pop);
    this.note(880, 0.05, 0.12, SOUND.pop);
  }

  /** A bucketful, landing. */
  splash(): void {
    this.tick(900, 0.25, 0.9, SOUND.splash);
    this.tick(420, 0.3, 0.6, SOUND.splash);
    this.tick(2600, 0.4, 1.1, SOUND.splash * 0.5);
  }

  /** Two teeth's worth, never quite the same twice. */
  crunch(): void {
    const by = 0.85 + Math.random() * 0.3;
    this.tick(1500 * by, 0, 0.07, SOUND.crunch);
    this.tick(2400 * by, 0.05, 0.05, SOUND.crunch * 0.7);
    this.tick(1000 * by, 0.11, 0.06, SOUND.crunch * 0.6);
  }

  gulp(): void {
    this.note(210, 0, 0.12, SOUND.gulp);
    this.note(340, 0.09, 0.12, SOUND.gulp);
  }

  chime(): void {
    [659, 784, 988, 1319].forEach((f, i) =>
      this.note(f, i * 0.09, 0.6, SOUND.chime),
    );
  }

  click(): void {
    this.tick(1800, 0, 0.03, 0.4);
    this.tick(900, 0.09, 0.06, 0.4);
  }

  /** `size` makes a big dog's bark deep and a small one's high. */
  woof(size: number): void {
    const {ctx, out, bark} = this;
    if (!ctx || !out || !bark) {
      return;
    }
    const from = ctx.createBufferSource();
    from.buffer = bark;
    from.playbackRate.value = Math.min(1.7, Math.max(0.75, 1 / size));
    const g = ctx.createGain();
    g.gain.value = SOUND.bark;
    from.connect(g).connect(out);
    from.start();
  }
}
