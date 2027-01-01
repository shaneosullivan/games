import type {Sound} from "../core/sound";

// What is to be heard in the kitchen: the pan, things being poured, cracked and
// put down. All of it is made of noise, as in core/sound.ts.

interface Made {
  context: AudioContext;
  out: AudioNode;
  noise: AudioBuffer;
  sizzle: GainNode;
  pour: GainNode;
  tone: BiquadFilterNode;
}

export class KitchenSound {
  private made: Made | null = null;
  private spit = 0;

  constructor(private readonly sound: Sound) {}

  /** There is nothing to play with until the glass has been touched. */
  private get ready(): Made | null {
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
    ): {gain: GainNode; tone: BiquadFilterNode} => {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const tone = context.createBiquadFilter();
      tone.type = kind;
      tone.frequency.value = pitch;
      const gain = context.createGain();
      gain.gain.value = 0;
      source.connect(tone).connect(gain).connect(out);
      source.start(0, Math.random());
      return {gain, tone};
    };
    const pour = voice("bandpass", 900);
    this.made = {
      context,
      out,
      noise,
      sizzle: voice("highpass", 4600).gain,
      pour: pour.gain,
      tone: pour.tone,
    };
    return this.made;
  }

  /** Every frame, and it spits as it does. */
  sizzle(much: number, burning: boolean): void {
    const m = this.ready;
    if (!m) {
      return;
    }
    const t = m.context.currentTime;
    m.sizzle.gain.setTargetAtTime(much * (burning ? 0.1 : 0.062), t, 0.12);
    m.pour.gain.setTargetAtTime(0, t, 0.07);
    this.spit -= much;
    if (much > 0.05 && this.spit < 0) {
      this.spit = 2 + Math.random() * 9;
      this.puff(5200 + Math.random() * 3000, 3000, 0.05 * much, 0.025);
    }
  }

  /** For as long as it is asked for, and it is to be asked after `sizzle`. */
  pouring(much: number, dry = false): void {
    const m = this.ready;
    if (m) {
      const t = m.context.currentTime;
      m.pour.gain.setTargetAtTime(much * 0.16, t, 0.04);
      m.tone.frequency.setTargetAtTime(dry ? 3600 : 850, t, 0.02);
    }
  }

  quiet(): void {
    const m = this.made;
    if (m) {
      for (const {gain} of [m.sizzle, m.pour]) {
        gain.setTargetAtTime(0, m.context.currentTime, 0.06);
      }
    }
  }

  private blip(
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
    const o = m.context.createOscillator();
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.exponentialRampToValueAtTime(to, t + long);
    const gain = m.context.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + long * 0.1);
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
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(pitch, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + long);
    const gain = m.context.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + long * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + long);
    source.connect(filter).connect(gain).connect(m.out);
    source.start(t, Math.random());
    source.stop(t + long + 0.02);
  }

  crack(hard: number): void {
    this.puff(3400, 1500, 0.3 * hard, 0.045);
    this.puff(2200, 900, 0.22 * hard, 0.05, 0.03);
  }

  splat(hard: number): void {
    this.puff(620, 190, 0.4 * hard, 0.13);
    this.puff(5200, 3600, 0.16 * hard, 0.3, 0.03);
  }

  pop(): void {
    const pitch = 320 + Math.random() * 420;
    this.blip(pitch, pitch * 1.8, 0.05, 0.05);
  }

  /** Through something with a knife. */
  slice(): void {
    this.puff(2600, 4200, 0.16, 0.12);
    this.puff(480, 220, 0.25, 0.1, 0.1);
  }

  /** A bite, and a few chews of it, each of them softer. */
  munch(last: boolean): void {
    this.puff(2400, 700, 0.5, 0.07);
    this.puff(520, 180, 0.5, 0.1);
    for (let k = 0; k < 3; k++) {
      const late = 0.16 + k * 0.12 + Math.random() * 0.02;
      const soft = 0.3 - k * 0.07;
      this.puff(1500 + Math.random() * 900, 500, soft, 0.06, late);
      this.puff(360, 150, soft, 0.08, late);
    }
    if (last) {
      // Down it goes.
      this.blip(210, 90, 0.22, 0.14, 0.62);
    }
  }

  /** Mmm! */
  yum(): void {
    this.blip(196, 262, 0.2, 0.3);
    this.blip(262, 196, 0.2, 0.5, 0.26);
  }

  whoosh(): void {
    this.puff(420, 1500, 0.22, 0.26);
  }

  clink(): void {
    this.blip(2350, 2300, 0.08, 0.25);
    this.blip(3720, 3700, 0.04, 0.2);
    this.puff(300, 130, 0.25, 0.06);
  }

  clunk(): void {
    this.puff(260, 90, 0.5, 0.14);
    this.blip(140, 80, 0.2, 0.12);
  }

  ding(): void {
    this.blip(1760, 1755, 0.16, 0.9);
    this.blip(3520, 3510, 0.05, 0.6);
  }

  cheer(): void {
    [523, 659, 784].forEach((f, k) => this.blip(f, f, 0.12, 0.2, k * 0.09));
  }

  /** One note for each star. */
  stars(many: number): void {
    for (let k = 0; k < many; k++) {
      this.blip(660 * 1.26 ** k, 660 * 1.26 ** k, 0.16, 0.4, 0.25 + k * 0.28);
    }
  }
}
