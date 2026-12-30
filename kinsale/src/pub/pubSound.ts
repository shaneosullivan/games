import type {Sound} from "../core/sound";

// What is to be heard in the pub: stout falling into a glass, or on to a tray,
// the fizz as it settles, and it going down. Made up out of noise, like the rest
// of it: see core/sound.ts.

interface Going {
  /** How much is coming out of the tap, from 0 to 1; whether it is going in the
   *  glass, and how full that is. */
  flow: number;
  caught: boolean;
  full: number;
  /** How much is still settling, from 0 to 1. */
  fizz: number;
}

interface Voice {
  gain: GainNode;
  filter: BiquadFilterNode;
}

export class PubSound {
  private made: {
    context: AudioContext;
    out: AudioNode;
    noise: AudioBuffer;
    fall: Voice;
    ring: Voice;
    tray: Voice;
    fizz: Voice;
    room: Voice;
  } | null = null;
  private due = 0;

  constructor(private readonly sound: Sound) {}

  /** There is nothing to play with until the glass has been touched. */
  private get ready(): NonNullable<PubSound["made"]> | null {
    if (this.made) {
      return this.made;
    }
    const {voices} = this.sound;
    if (!voices) {
      return null;
    }
    const {context, out} = voices;
    const noise = context.createBuffer(
      1,
      context.sampleRate * 2,
      context.sampleRate,
    );
    const data = noise.getChannelData(0);
    for (let k = 0; k < data.length; k++) {
      data[k] = Math.random() * 2 - 1;
    }
    const voice = (
      kind: BiquadFilterType,
      pitch: number,
      narrow: number,
    ): Voice => {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = kind;
      filter.frequency.value = pitch;
      filter.Q.value = narrow;
      const gain = context.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(out);
      source.start(0, Math.random());
      return {gain, filter};
    };
    this.made = {
      context,
      out,
      noise,
      fall: voice("bandpass", 1500, 0.8),
      ring: voice("bandpass", 420, 7),
      tray: voice("bandpass", 3100, 0.5),
      fizz: voice("highpass", 6200, 0.4),
      room: voice("lowpass", 260, 0.3),
    };
    return this.made;
  }

  /** All the while they are inside. */
  going({flow, caught, full, fizz}: Going, dt: number): void {
    const m = this.ready;
    if (!m) {
      return;
    }
    const t = m.context.currentTime;
    const set = (p: AudioParam, to: number, soon = 0.05): void => {
      p.setTargetAtTime(to, t, soon);
    };
    const inside = caught ? flow : 0;
    set(m.fall.gain.gain, inside * (0.2 - 0.07 * full));
    set(m.fall.filter.frequency, 1000 + 900 * full + 500 * flow);
    // The air left in the glass sings, and higher the less there is of it.
    set(m.ring.gain.gain, inside * 0.7);
    set(m.ring.filter.frequency, 330 + 900 * full * full + 240 * full);
    set(m.tray.gain.gain, caught ? 0 : flow * 0.28);
    set(m.fizz.gain.gain, fizz * 0.022, 0.3);
    set(m.room.gain.gain, 0.05, 0.6);
    // And it glugs, over the top of that.
    this.due -= dt * (flow > 0 ? 1 : 0);
    if (flow > 0.05 && this.due < 0) {
      this.due = 0.05 + Math.random() * 0.12;
      const at = caught ? 260 + 520 * full : 700;
      this.blip(at * (0.8 + Math.random() * 0.5), 0.05 * flow, 0.05);
    }
  }

  quiet(): void {
    const m = this.made;
    if (m) {
      for (const {gain} of [m.fall, m.ring, m.tray, m.fizz, m.room]) {
        gain.gain.setTargetAtTime(0, m.context.currentTime, 0.08);
      }
    }
  }

  /** One bubble: a note that goes up as it closes. */
  private blip(pitch: number, level: number, long: number, late = 0): void {
    const m = this.ready;
    if (!m) {
      return;
    }
    const t = m.context.currentTime + late;
    const o = m.context.createOscillator();
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.exponentialRampToValueAtTime(pitch * 1.7, t + long);
    const gain = m.context.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + long * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(gain).connect(m.out);
    o.start(t);
    o.stop(t + long + 0.02);
  }

  private puff(
    pitch: number,
    to: number,
    level: number,
    long: number,
    late = 0,
  ): void {
    const m = this.ready;
    if (!m) {
      return;
    }
    const t = m.context.currentTime + late;
    const source = m.context.createBufferSource();
    source.buffer = m.noise;
    const filter = m.context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(pitch, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + long);
    const gain = m.context.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + long * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + long);
    source.connect(filter).connect(gain).connect(m.out);
    source.start(t, Math.random());
    source.stop(t + long + 0.02);
  }

  /** Drops landing. */
  splat(): void {
    this.puff(1800 + Math.random() * 1600, 700, 0.06, 0.07);
  }

  /** One swallow. */
  gulp(): void {
    this.puff(420, 160, 0.34, 0.16);
    this.blip(150 + Math.random() * 30, 0.4, 0.13, 0.03);
    this.blip(95, 0.34, 0.1, 0.17);
  }

  /** A glass put down on the counter. */
  clink(): void {
    for (const [pitch, level] of [
      [2350, 0.12],
      [3720, 0.07],
      [5480, 0.035],
    ]) {
      this.blip(pitch, level, 0.32);
    }
    this.puff(300, 120, 0.3, 0.07);
  }

  /** The last of it is gone. */
  ahh(): void {
    this.puff(900, 420, 0.3, 0.9, 0.25);
  }
}
