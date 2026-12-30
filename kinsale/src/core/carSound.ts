// What a rally car sounds like. An engine's note is made of the turns that it
// makes: something happens so many times in each one, and each of those is a
// note of its own. How loud each is against the rest is what tells one engine
// from another, and that was measured off recordings of these: see `voice` of
// each in RALLY. So there is one wave with all of them in it, played as fast as
// the engine turns, and then what the exhaust and the inside of a car do to it.

export interface Voice {
  /** Decibels, for each half turn's worth from the first. */
  orders: ReadonlyArray<number>;
  /** How far it is pushed into being rough. */
  drive: number;
  /** The highest that is heard of it with a foot off, and flat out, hertz. */
  dull: number;
  bright: number;
  /** Where the exhaust and the car ring: hertz, how narrow, decibels. */
  rings: ReadonlyArray<readonly [number, number, number]>;
  /** How loud the air going in is; how uneven it runs; and the gears, with how
   *  many times higher than the engine they sing. */
  intake: number;
  rough: number;
  whine: readonly [number, number];
  /** Bangs a second in the exhaust with a foot off at full speed; how loud the
   *  turbo is; and how loud all of it is. */
  pops: number;
  blows: number;
  loud: number;
}

/** What it is doing. */
export interface Running {
  rpm: number;
  /** The most it will turn. */
  limit: number;
  /** How far down the foot is, how hard the turbo blows and how much the tyres
   *  slide, each from 0 to 1; and how fast it is going, metres a second. */
  gas: number;
  boost: number;
  squeal: number;
  speed: number;
  /** It is between two gears. */
  changing: boolean;
}

/** Partials past the ones that were measured, each this much quieter. */
const MORE = 40;
const FALLS = 0.7;

export class CarSound {
  private readonly notes: ReadonlyArray<OscillatorNode>;
  private readonly push: GainNode;
  private readonly top: BiquadFilterNode;
  private readonly all: GainNode;
  private readonly air: {gain: GainNode; filter: BiquadFilterNode};
  private readonly wind: {gain: GainNode; filter: BiquadFilterNode};
  private readonly tyres: {gain: GainNode; filter: BiquadFilterNode};
  private readonly gears: {o: OscillatorNode; gain: GainNode};
  private readonly turbo: {o: OscillatorNode; gain: GainNode};
  private was = {boost: 0, changing: false, at: 0};
  private shake = 0;

  constructor(
    private readonly c: BaseAudioContext,
    private readonly out: AudioNode,
    private readonly noise: AudioBuffer,
    private readonly voice: Voice,
    /** Where the wind and the tyres go, which are not the engine. */
    private readonly road = out,
  ) {
    const {orders, drive, rings} = voice;
    const real = new Float32Array(orders.length + MORE + 1);
    const imag = new Float32Array(real.length);
    const last = orders.slice(-4).reduce((a, b) => a + b, 0) / 4;
    for (let k = 1; k < real.length; k++) {
      const n = orders.length;
      const db = k <= n ? orders[k - 1] : last - (k - n) * FALLS;
      const much = 10 ** (db / 20);
      // Any old way round, but always the same: all at once is one sharp click.
      const turn = ((k * k * 0.37) % 1) * Math.PI * 2;
      real[k] = much * Math.cos(turn);
      imag[k] = much * Math.sin(turn);
    }
    const wave = c.createPeriodicWave(real, imag);
    this.push = c.createGain();
    // Two that are not quite together, as no two bangs are quite the same.
    this.notes = [
      [1, 0],
      [0.4, 9],
    ].map(([level, off]) => {
      const o = c.createOscillator();
      o.setPeriodicWave(wave);
      o.detune.value = off;
      const g = c.createGain();
      g.gain.value = level;
      o.connect(g).connect(this.push);
      o.start();
      return o;
    });
    const rough = c.createWaveShaper();
    const bend = new Float32Array(1025);
    for (let k = 0; k < bend.length; k++) {
      const x = (k / 512 - 1) * drive;
      // Further one way than the other, as the pressure in a pipe is.
      bend[k] = Math.tanh(x + 0.22) - Math.tanh(0.22);
    }
    rough.curve = bend;
    this.top = c.createBiquadFilter();
    this.top.type = "lowpass";
    this.top.Q.value = 0.8;
    this.all = c.createGain();
    this.all.gain.value = 0;
    let end: AudioNode = this.push.connect(rough).connect(this.top);
    for (const [pitch, narrow, much] of rings) {
      const ring = c.createBiquadFilter();
      ring.type = "peaking";
      ring.frequency.value = pitch;
      ring.Q.value = narrow;
      ring.gain.value = much;
      end = end.connect(ring);
    }
    // None of what is too low for it to be anything but a thump.
    const low = c.createBiquadFilter();
    low.type = "highpass";
    low.frequency.value = 45;
    end.connect(low).connect(this.all).connect(out);
    this.air = this.hiss(900, 0.8);
    this.wind = this.hiss(500, 0.4, -1, this.road);
    this.tyres = this.hiss(1100, 6, -1, this.road);
    this.gears = this.tone("triangle");
    this.turbo = this.tone("sine");
  }

  private tone(kind: OscillatorType): {o: OscillatorNode; gain: GainNode} {
    const o = this.c.createOscillator();
    o.type = kind;
    const gain = this.c.createGain();
    gain.gain.value = 0;
    o.connect(gain).connect(this.out);
    o.start();
    return {o, gain};
  }

  private hiss(
    pitch: number,
    narrow: number,
    late = -1,
    to = this.out,
  ): {gain: GainNode; filter: BiquadFilterNode} {
    const {c} = this;
    const source = c.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = pitch;
    filter.Q.value = narrow;
    const gain = c.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(to);
    source.start(Math.max(0, late), Math.random());
    if (late >= 0) {
      source.stop(late + 0.6);
    }
    return {gain, filter};
  }

  /** A burst of it that is over at once. */
  private burst(
    pitch: number,
    narrow: number,
    level: number,
    fall: number,
    t: number,
  ): BiquadFilterNode {
    const {gain, filter} = this.hiss(pitch, narrow, t);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + fall);
    return filter;
  }

  /** Every frame, or nothing for it to be quiet. `t` is when it is. */
  update(now: Running | null, t = this.c.currentTime): void {
    const {voice, notes, push, top, all, air, wind, tyres, gears, turbo} = this;
    if (!now) {
      for (const {gain} of [all, air.gain, wind.gain, tyres.gain]) {
        gain.setTargetAtTime(0, t, 0.09);
      }
      gears.gain.gain.setTargetAtTime(0, t, 0.05);
      turbo.gain.gain.setTargetAtTime(0, t, 0.05);
      this.was = {boost: 0, changing: false, at: t};
      return;
    }
    const {rpm, limit, gas, boost, squeal, speed, changing} = now;
    const dt = Math.min(0.1, Math.max(0, t - this.was.at));
    const share = Math.min(1, rpm / limit);
    const pulls = changing ? 0 : gas;
    // Ticking over it hunts up and down; hard at work it does not.
    this.shake += (Math.random() - 0.5 - this.shake) * 0.4;
    const turns =
      (Math.max(40, rpm) / 120) *
      (1 + this.shake * voice.rough * (1.6 - share) * 2);
    for (const o of notes) {
      o.frequency.setTargetAtTime(turns, t, 0.012);
    }
    push.gain.setTargetAtTime(0.45 + 0.9 * pulls, t, 0.03);
    top.frequency.setTargetAtTime(
      voice.dull +
        (voice.bright - voice.dull) *
          (0.14 + 0.86 * share ** 1.3) *
          (0.3 + 0.7 * pulls),
      t,
      0.035,
    );
    const lit = Math.min(1, rpm / 700);
    all.gain.setTargetAtTime(
      voice.loud *
        lit *
        (0.34 + 0.26 * share + 0.4 * pulls) *
        (changing ? 0.6 : 1),
      t,
      0.025,
    );
    air.filter.frequency.setTargetAtTime(420 + 1500 * share, t, 0.04);
    air.gain.gain.setTargetAtTime(
      voice.intake * pulls * (0.15 + 0.85 * share),
      t,
      0.04,
    );
    wind.gain.gain.setTargetAtTime(0.1 * Math.min(1, speed / 42) ** 2, t, 0.2);
    tyres.gain.gain.setTargetAtTime(squeal * 0.42, t, 0.05);
    tyres.filter.frequency.setTargetAtTime(980 + 260 * squeal, t, 0.1);
    const [sings, times] = voice.whine;
    gears.o.frequency.setTargetAtTime((rpm / 60) * times, t, 0.015);
    gears.gain.gain.setTargetAtTime(
      sings * share * (changing ? 0.2 : 0.45 + 0.55 * pulls),
      t,
      0.03,
    );
    if (voice.blows > 0) {
      turbo.o.frequency.setTargetAtTime(2400 + 5200 * boost, t, 0.05);
      turbo.gain.gain.setTargetAtTime(
        0.022 * voice.blows * boost * boost,
        t,
        0.06,
      );
      // What it had blown up lets go when the foot comes off.
      const off = pulls < 0.2;
      if (off && this.was.boost > 0.5) {
        this.burst(
          3400,
          1.1,
          0.26 * this.was.boost,
          0.3,
          t,
        ).frequency.exponentialRampToValueAtTime(1300, t + 0.28);
        this.was.boost = 0;
      } else if (!off) {
        this.was.boost = boost;
      }
    }
    // What did not burn goes off in the pipe.
    const over = Math.max(0, share - 0.42) / 0.58;
    if (gas < 0.08 && Math.random() < voice.pops * over * dt * 1.6) {
      this.burst(260 + Math.random() * 500, 0.9, 0.5 + 0.5 * over, 0.07, t);
    }
    if (changing && !this.was.changing) {
      // The gears going in, and a bang from behind if it was going hard.
      this.burst(1900, 3, 0.16, 0.035, t);
      if (Math.random() < voice.pops / 14 && share > 0.7) {
        this.burst(330, 0.8, 0.85, 0.09, t + 0.05);
      }
    }
    this.was.changing = changing;
    this.was.at = t;
  }
}
