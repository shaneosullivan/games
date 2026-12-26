import {SOUND} from "../config";
import {type Clip, record} from "./clips";

const MEOWS: ReadonlyArray<Clip> = ["meow", "meow2", "meow3", "meow4", "meow5"];

/**
 * Every sound in the house, made rather than loaded: all but the cat and the
 * dog, which are the family's own recordings (see clips.ts).
 *
 * Nothing exists until the player has pressed something: a browser will not
 * start an audio context before a gesture.
 */
export class Sounds {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  /** Everything the piano plays goes through here, to be cut short. */
  private piano: GainNode | null = null;
  private strings: PeriodicWave | null = null;
  private readonly clips = record();
  /** What the cat is in the middle of saying. It has only the one voice. */
  private voice: GainNode | null = null;
  private said: Clip | null = null;
  /** When, by the sound's own clock, the tune was at nought. */
  private downbeat = 0;

  /** When it was last asked to wake up, which does not happen at once. */
  private woken = -Infinity;
  private asleep = false;
  private checking = false;

  constructor() {
    // An iPad stops the sound whenever it likes: for a locked screen, another
    // app, an alarm. It does not start it again, and will often only let it be
    // started from a touch. So every touch makes sure, and so does coming
    // back. A finger going *down* does not count as a touch to Safari.
    for (const type of ["pointerup", "touchend", "click", "keydown"]) {
      window.addEventListener(type, () => this.ctx && this.start(), true);
    }
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.stop();
      } else if (this.ctx) {
        this.wake();
      }
    });
  }

  /** Call from a real press. */
  start(): void {
    if (!this.ctx && !this.make()) {
      return;
    }
    this.wake();
    this.check();
  }

  private make(): boolean {
    const Ctor =
      window.AudioContext ??
      (window as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctor) {
      return false;
    }
    const ctx = new Ctor();
    this.ctx = ctx;
    // Both belong to the one before, if there was one.
    this.piano = this.strings = this.voice = null;
    const {sampleRate} = ctx;
    this.noise = ctx.createBuffer(1, sampleRate, sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    // Whatever interrupted it is over.
    ctx.addEventListener("statechange", () => {
      if (ctx === this.ctx && ctx.state === "suspended" && !this.asleep) {
        this.wake();
      }
    });
    return true;
  }

  private wake(): void {
    this.asleep = false;
    if (this.ctx && this.ctx.state !== "running") {
      this.woken = performance.now();
      // It may say no, until it is asked from a touch.
      this.ctx.resume().catch(() => {});
    }
  }

  /** Now and then one says it is running, and is not: its clock has stopped.
   *  There is no mending those, only having a new one. */
  private check(): void {
    const ctx = this.ctx;
    if (!ctx || this.checking || ctx.state !== "running") {
      return;
    }
    this.checking = true;
    const was = ctx.currentTime;
    window.setTimeout(() => {
      this.checking = false;
      if (
        ctx === this.ctx &&
        ctx.state === "running" &&
        ctx.currentTime === was
      ) {
        void ctx.close().catch(() => {});
        this.make();
        this.wake();
      }
    }, 500);
  }

  /** The way to make a noise now, if there is one. Anything asked for while it
   *  is stopped is let go, or it would all come out at once afterwards. */
  private get live(): AudioContext | null {
    const {ctx} = this;
    if (!ctx || this.muted) {
      return null;
    }
    const waking = performance.now() - this.woken < 600;
    return ctx.state === "running" || waking ? ctx : null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    // The ones long enough to be switched off half way through.
    this.hush(this.piano, muted ? 0 : 1);
    if (muted) {
      this.hush(this.voice, 0);
    }
  }

  stop(): void {
    this.asleep = true;
    this.woken = -Infinity;
    void this.ctx?.suspend().catch(() => {});
  }

  jump(): void {
    this.tone("sine", 300, 560, 0.14, SOUND.jump);
  }

  land(): void {
    this.hiss(500, 200, 0.09, SOUND.land);
  }

  /** Goes up a note each time, so a row of treats is a tune. */
  treat(nth: number): void {
    const scale = [523, 587, 659, 784, 880];
    const hz = scale[nth % scale.length];
    this.tone("triangle", hz, hz, 0.16, SOUND.treat);
    this.tone("triangle", hz * 1.5, hz * 1.5, 0.24, SOUND.treat, 0.07);
  }

  bump(): void {
    this.tone("sine", 210, 70, 0.2, SOUND.bump);
    this.angry(0.08);
  }

  /** Something big and full of air, coming down. */
  boing(loud: number): void {
    this.tone("sine", 92, 175, 0.2, SOUND.boing * loud);
    this.tone("triangle", 184, 330, 0.12, SOUND.boing * loud * 0.35, 0.02);
  }

  splash(): void {
    this.hiss(2600, 350, 0.55, SOUND.splash);
    this.tone("sine", 420, 110, 0.18, SOUND.splash * 0.5);
    this.angry(0.25);
  }

  /** Any one of them, and never the one it said last. A lower pitch is a
   *  sorrier cat, and a slower one. Says how many seconds it goes on for. */
  meow(pitch = 1): number {
    const others = MEOWS.filter(clip => clip !== this.said);
    this.said = others[Math.floor(Math.random() * others.length)];
    this.say(this.said, SOUND.meow, pitch);
    return (this.clips.get(this.said)?.duration ?? 1) / pitch;
  }

  /** Hurt, soaked or sat on. */
  angry(wait = 0): void {
    this.say("angry", SOUND.angry, 0.96 + Math.random() * 0.1, wait);
  }

  private say(clip: Clip, level: number, pitch: number, wait = 0): void {
    this.hush(this.voice, 0);
    this.voice = this.play(clip, level, pitch, wait);
  }

  /** Never quite the same twice, or two in a row sound like a machine. */
  bark(loud: number): void {
    this.play("bark", SOUND.bark * loud, 0.95 + Math.random() * 0.14);
  }

  private play(
    clip: Clip,
    level: number,
    pitch: number,
    wait = 0,
  ): GainNode | null {
    const ctx = this.live;
    const sound = this.clips.get(clip);
    if (!ctx || !sound) {
      return null;
    }
    const source = ctx.createBufferSource();
    source.buffer = sound;
    source.playbackRate.value = pitch;
    const gain = ctx.createGain();
    gain.gain.value = level;
    source.connect(gain).connect(ctx.destination);
    source.start(ctx.currentTime + wait);
    return gain;
  }

  click(): void {
    this.tone("square", 900, 700, 0.04, SOUND.treat * 0.5);
    this.hiss(3000, 2200, 0.26, SOUND.treat * 0.6, 0.04);
  }

  squeak(): void {
    this.tone("sine", 2300, 3100, 0.07, SOUND.squeak);
    this.tone("sine", 2700, 2000, 0.11, SOUND.squeak, 0.09);
  }

  lick(): void {
    this.hiss(700, 1900, 0.16, SOUND.lick);
  }

  claws(): void {
    this.hiss(3200, 2200, 0.05, SOUND.claws);
  }

  /** In, with a rattle to it; or out, with a whistle. */
  snore(inwards: boolean, loud: number): void {
    const level = SOUND.snore * loud;
    if (inwards) {
      for (let i = 0; i < 14; i++) {
        const swell = Math.sin(((i + 1) / 15) * Math.PI);
        this.hiss(340 + i * 16, 180, 0.09, level * 1.6 * swell, i * 0.085);
        this.tone("sawtooth", 74, 62, 0.07, level * 0.2 * swell, i * 0.085);
      }
    } else {
      this.hiss(900, 380, 1.1, level * 0.5);
      this.tone("sine", 760, 520, 0.9, level * 0.12, 0.1);
    }
  }

  /** A twang, and then something on its way down. */
  trip(): void {
    this.tone("triangle", 880, 620, 0.12, SOUND.web * 1.3);
    this.tone("sine", 1500, 420, 0.42, SOUND.web, 0.08);
  }

  /** A paw, going past fast. */
  swish(): void {
    this.hiss(900, 3000, 0.14, SOUND.claws);
  }

  /** Something off the table: a clink. */
  clink(): void {
    [2300, 3100, 1900].forEach((hz, i) => {
      this.tone("sine", hz, hz * 0.94, 0.16, SOUND.treat * 0.7, i * 0.05);
    });
  }

  /** Water, on something very hot. */
  steam(): void {
    this.hiss(7000, 1500, 0.8, SOUND.splash * 0.7);
    this.tone("sine", 240, 90, 0.16, SOUND.splash * 0.6);
  }

  /** Up it comes. */
  rumble(): void {
    this.hiss(260, 90, 2.1, SOUND.splash * 1.6);
    this.tone("sine", 48, 80, 2, SOUND.splash * 0.9);
  }

  /** A blob of lava, out of it or back in. */
  spout(up: boolean): void {
    this.tone("sine", up ? 130 : 260, up ? 300 : 90, 0.16, SOUND.splash * 0.5);
  }

  /** Paws, on lava. */
  sizzle(): void {
    this.hiss(6500, 2400, 0.9, SOUND.splash * 0.7);
    this.angry(0.04);
  }

  /** Sticky. */
  web(): void {
    this.hiss(5200, 1500, 0.22, SOUND.web * 1.4);
    this.tone("triangle", 330, 520, 0.16, SOUND.web);
    this.tone("triangle", 520, 300, 0.2, SOUND.web, 0.15);
  }

  creak(): void {
    for (let i = 0; i < 7; i++) {
      const hz = 210 + i * 34 + Math.random() * 30;
      this.tone("sawtooth", hz, hz * 1.12, 0.04, SOUND.creak * 0.6, i * 0.036);
    }
  }

  /** Turning over. */
  mumble(): void {
    this.tone("triangle", 150, 118, 0.22, SOUND.mumble);
    this.tone("triangle", 138, 104, 0.3, SOUND.mumble, 0.24);
  }

  /** "Huh?" */
  huh(): void {
    this.hiss(1500, 700, 0.12, SOUND.mumble);
    this.tone("triangle", 150, 290, 0.32, SOUND.mumble * 1.8, 0.05);
    this.tone("sawtooth", 150, 290, 0.32, SOUND.mumble * 0.25, 0.05);
  }

  /** One bar of a xylophone, from low to high. */
  chime(nth: number, wait = 0): void {
    const scale = [523, 587, 659, 698, 784, 880, 988, 1047];
    const hz = scale[nth % scale.length];
    this.tone("sine", hz, hz, 0.55, SOUND.chime, wait);
    this.tone("sine", hz * 4, hz * 4, 0.12, SOUND.chime * 0.35, wait);
  }

  /** Twinkle, twinkle, little star, which is older than anybody. */
  lullaby(): void {
    [0, 0, 4, 4, 5, 5, 4].forEach((nth, i) => {
      this.chime(nth, 0.35 + i * 0.32);
    });
  }

  /** Tick, and tock. */
  tick(tock: boolean): void {
    const hz = tock ? 760 : 1020;
    this.tone("square", hz, hz * 0.7, 0.045, SOUND.chime * 0.45);
    this.hiss(3000, 1800, 0.03, SOUND.pop * 0.8);
  }

  /** A big drum, or a smaller one. */
  drum(nth: number): void {
    const hz = 82 + nth * 26;
    this.tone("sine", hz * 1.9, hz, 0.4, SOUND.boom * 0.8);
    this.hiss(900, 300, 0.1, SOUND.boom * 0.35);
  }

  /** One note of the tune, with a chord's worth between them. */
  key(nth: number): void {
    const hz = [392, 494, 587, 784][nth % 4];
    this.tone("triangle", hz, hz, 0.6, SOUND.chime);
    this.tone("sine", hz * 2, hz * 2, 0.35, SOUND.chime * 0.4);
  }

  /** Not that one. */
  wrong(): void {
    this.tone("triangle", 220, 175, 0.28, SOUND.chime * 0.8, 0.18);
    this.tone("triangle", 175, 140, 0.34, SOUND.chime * 0.8, 0.42);
  }

  pop(): void {
    this.tone("sine", 700, 1900, 0.06, SOUND.pop);
    this.hiss(3800, 2600, 0.05, SOUND.pop * 0.6);
  }

  /** The handle of a box with something in it, tighter every time. */
  crank(nth: number): void {
    const hz = 330 + nth * 60;
    this.tone("triangle", hz, hz * 1.1, 0.1, SOUND.chime * 0.6);
    this.hiss(2600, 1800, 0.03, SOUND.pop);
  }

  /** Heh heh heh, going up. */
  giggle(): void {
    for (let i = 0; i < 5; i++) {
      const hz = 520 + (i % 2) * 90 + i * 28;
      const at = i * 0.13;
      this.tone("triangle", hz, hz * 1.28, 0.09, SOUND.giggle, at);
      this.tone("sine", hz * 2, hz * 2.4, 0.07, SOUND.giggle * 0.35, at);
    }
  }

  /** Little feet, somewhere in the walls. */
  scamper(length: number): void {
    for (let at = 0; at < length; at += 0.085) {
      this.hiss(900, 400, 0.05, SOUND.land, at);
    }
  }

  crunch(): void {
    this.hiss(1900, 900, 0.07, SOUND.crunch);
    this.hiss(1500, 700, 0.06, SOUND.crunch, 0.09);
  }

  /** One biscuit after another: up, and down, and up. */
  nibble(nth: number): void {
    const up = nth % 2 === 1;
    this.tone(
      "triangle",
      up ? 300 : 560,
      up ? 560 : 300,
      0.085,
      SOUND.treat * 0.75,
    );
  }

  /** All of a sudden, very brave. */
  brave(): void {
    for (let i = 0; i < 8; i++) {
      const hz = 330 * 2 ** ((i * 2) / 12);
      this.tone("triangle", hz, hz * 1.5, 0.11, SOUND.treat, i * 0.06);
    }
  }

  /** Got one! Higher for each. */
  boop(nth: number): void {
    const hz = 260 * 2 ** (nth / 3);
    this.tone("sine", hz, hz * 3, 0.24, SOUND.treat * 1.4);
    this.tone("triangle", hz * 3, hz * 4, 0.2, SOUND.treat, 0.2);
  }

  /** Somebody has switched on the vacuum. */
  vroom(): void {
    this.tone("sawtooth", 55, 150, 0.7, SOUND.bump * 0.35);
    this.hiss(700, 1700, 0.8, SOUND.bump * 0.5);
  }

  /** Something with too much in it. Longer and louder as it goes. */
  rattle(strain: number): void {
    this.tone("square", 70 + strain * 60, 60, 0.05, 0.03 + strain * 0.05);
    this.hiss(1200 + strain * 1500, 700, 0.05, 0.05 + strain * 0.08);
  }

  /** The smoke alarm. */
  alarm(): void {
    for (let i = 0; i < 3; i++) {
      this.tone("square", 1180, 1180, 0.12, SOUND.alarm, i * 0.24);
    }
  }

  spray(length: number): void {
    this.hiss(5200, 3000, length, SOUND.spray);
  }

  /** Not as loud as the sprinklers, and with drips in it. */
  trickle(length: number): void {
    this.hiss(3600, 2500, length, SOUND.spray * 0.6);
    for (let t = 0.1; t < length; t += 0.09 + Math.random() * 0.07) {
      const note = 700 + Math.random() * 600;
      this.tone("sine", note, note * 1.5, 0.05, SOUND.spray * 0.35, t);
    }
  }

  boom(): void {
    this.hiss(3800, 70, 1.1, SOUND.boom);
    this.tone("sine", 130, 30, 0.7, SOUND.boom);
    // And the bits coming down.
    for (let i = 0; i < 14; i++) {
      this.hiss(2600, 1400, 0.03, 0.06, 0.8 + i * 0.07);
    }
  }

  win(): void {
    [523, 659, 784, 1047, 784, 1047].forEach((hz, i) => {
      this.tone("triangle", hz, hz, 0.34, SOUND.win, i * 0.13);
    });
  }

  openPiano(wait: number): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    // A bright note with a lot of overtones, dying off as they go up.
    this.strings ??= ctx.createPeriodicWave(
      new Float32Array(9),
      new Float32Array([0, 1, 0.55, 0.3, 0.2, 0.1, 0.07, 0.03, 0.02]),
    );
    this.piano = ctx.createGain();
    this.piano.gain.value = this.muted ? 0 : 1;
    this.piano.connect(ctx.destination);
    this.downbeat = ctx.currentTime + wait;
  }

  /** The game says the tune has got to `t`. Only if the two have come well
   *  apart is the sound moved: nudging it every frame would be heard. */
  pianoAt(t: number): void {
    const ctx = this.ctx;
    if (ctx && !this.piano) {
      // The sound was made anew with the tune half way through.
      this.openPiano(-t);
    }
    if (ctx && Math.abs(ctx.currentTime - this.downbeat - t) > 0.12) {
      this.downbeat = ctx.currentTime - t;
    }
  }

  /** A key, as MIDI numbers them, struck `at` seconds into the tune. */
  pianoNote(key: number, at: number, lasts: number, share: number): void {
    const {ctx, piano, strings} = this;
    if (!ctx || !piano || !strings) {
      return;
    }
    const start = this.downbeat + at;
    if (start < ctx.currentTime - 0.05) {
      return;
    }
    const from = Math.max(start, ctx.currentTime);
    const hz = 440 * 2 ** ((key - 69) / 12);
    // High strings are short, and ring for less time.
    const ring = Math.min(lasts + 0.25, 1.6 * 2 ** ((60 - key) / 24));
    const gain = ctx.createGain();
    const loud = SOUND.piano * (0.4 + 0.6 * share);
    gain.gain.setValueAtTime(0.0001, from);
    gain.gain.exponentialRampToValueAtTime(loud, from + 0.006);
    gain.gain.exponentialRampToValueAtTime(loud * 0.35, from + ring * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, from + ring);
    gain.connect(piano);
    // Two strings to a note, not quite in tune: it is that sort of piano.
    for (const cents of [-4, 5]) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(strings);
      osc.frequency.value = hz;
      osc.detune.value = cents;
      osc.connect(gain);
      osc.start(from);
      osc.stop(from + ring + 0.02);
    }
  }

  shutPiano(): void {
    this.hush(this.piano, 0);
    this.piano = null;
  }

  private hush(what: GainNode | null, to: number): void {
    if (this.ctx && what) {
      what.gain.setTargetAtTime(to, this.ctx.currentTime, 0.04);
    }
  }

  private envelope(
    at: number,
    attack: number,
    length: number,
    level: number,
  ): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(this.ctx!.destination);
    return gain;
  }

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    length: number,
    level: number,
    wait = 0,
  ): void {
    const ctx = this.live;
    if (!ctx) {
      return;
    }
    const at = ctx.currentTime + wait;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    osc.connect(this.envelope(at, 0.012, length, level));
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  private hiss(
    from: number,
    to: number,
    length: number,
    level: number,
    wait = 0,
  ): void {
    const ctx = this.live;
    if (!ctx) {
      return;
    }
    const at = ctx.currentTime + wait;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.setValueAtTime(from, at);
    low.frequency.exponentialRampToValueAtTime(to, at + length);
    source.connect(low).connect(this.envelope(at, 0.01, length, level));
    source.start(at, Math.random() * 0.3);
    source.stop(at + length + 0.02);
  }
}
