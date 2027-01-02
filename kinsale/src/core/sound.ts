import {BLAST, CANNON} from "../config";
import {Organ} from "../fair/organ";
import {CarSound} from "./carSound";
import type {CarNoise} from "../ui/carSounds";
import type {Running, Voice} from "./carSound";

// What there is to hear. Nothing is recorded: each sound is a few notes and
// some noise, put together as it is wanted. A browser allows none of it until
// the glass has been touched, so there is nothing here to play with until then,
// and asking for a sound before that does nothing.

const KEPT = "kinsale.quiet";
/** In a rally car these can each be off with the rest on. */
const KEPT_CAR: Record<CarNoise, string> = {
  engine: "kinsale.engine-off",
  voice: "kinsale.voice-off",
};

/** How loud it is altogether. */
const LOUD = 0.5;

/** What a hoof rings with when it knocks on stone: how high each part of it is,
 *  for one of an ordinary pitch, how loud, and how soon it dies away, in
 *  seconds. The lowest is the weight of the horse coming down. */
const KNOCK = [
  [92, 0.5, 0.03],
  [415, 1, 0.019],
  [655, 0.6, 0.014],
  [1080, 0.26, 0.008],
  [1690, 0.09, 0.005],
] as const;

/** What somebody can go up from with a bang, or come down on: nothing, in
 *  mid-air. */
export type From =
  "stones" | "grass" | "sand" | "rock" | "roof" | "water" | "air";

/** The bang of it on each. `boom` is the thump: from how high to how low, how
 *  loud, and how long. `burst` is what breaks with it, and `fall` what comes
 *  down again after: how high a noise, how narrow, how loud, and how long.
 *  `bits` are what can be told apart as they land: how many, how high the
 *  lowest and the highest, how loud, and how long each lasts. They are clacks and
 *  not notes: a note, however short, is a beep. A `swish` is the
 *  same of dry rustles, and `bloops` of bubbles, which go up as they burst. */
const LIFTS: Record<
  Exclude<From, "air">,
  {
    boom: readonly [number, number, number, number];
    burst: readonly [number, number, number, number];
    fall: readonly [number, number, number, number];
    bits?: readonly [number, number, number, number, number];
    swish?: readonly [number, number, number, number, number];
    bloops?: readonly [number, number, number, number, number];
  }
> = {
  // A thump and a crack, and chips of the road skittering about. All of it is
  // short: anything that hisses on after it is water.
  stones: {
    boom: [120, 38, 1.25, 0.5],
    burst: [820, 0.6, 1.3, 0.09],
    fall: [480, 0.8, 0.16, 0.45],
    bits: [13, 700, 2300, 0.9, 0.045],
  },
  // One short dull thud, as turf has no ring to it, and then the dry swish of
  // what was torn up. Nothing long or hissing, or it would be water.
  grass: {
    boom: [66, 40, 1.3, 0.3],
    burst: [210, 0.9, 1.1, 0.12],
    fall: [1500, 1.2, 0.05, 0.3],
    swish: [7, 2600, 5200, 0.5, 0.07],
  },
  // No crack to it at all, and then a long hiss as it rains down.
  sand: {
    boom: [70, 30, 1, 0.65],
    burst: [750, 0.4, 0.7, 0.56],
    fall: [5200, 0.5, 0.68, 1.95],
  },
  // The deepest, and lumps of it that knock as they tumble.
  rock: {
    boom: [105, 27, 1.1, 1.27],
    burst: [1000, 0.5, 1, 0.35],
    fall: [700, 0.7, 0.47, 1.35],
    bits: [7, 320, 900, 1.3, 0.07],
  },
  // Hollow, as there is a room under it; and the slates clatter.
  roof: {
    boom: [150, 62, 1.15, 0.38],
    burst: [560, 1.1, 1.1, 0.1],
    fall: [430, 1, 0.16, 0.4],
    bits: [12, 900, 2400, 1.1, 0.08],
  },
  // A great wide slap with little weight under it, that goes on and on as it
  // all comes down again, and bubbles.
  water: {
    boom: [210, 60, 0.45, 0.4],
    burst: [1150, 0.3, 1.9, 1.3],
    fall: [2500, 0.35, 1.3, 2.6],
    bloops: [16, 260, 760, 0.3, 0.11],
  },
};

/** Coming down on any of those with a bang, next to going up from it. Going up
 *  is a push and then air; this is all of it at once, and then the ground. */
const LANDS = {
  /** How loud it is for no power at all, and how much more for each unit of it;
   *  and as loud as it gets. From a bit of a drop it is only a thump. */
  loud: [0.2, 0.7],
  most: 1.15,
  /** The thump starts this much higher, which is the smack of it and all that
   *  a tablet has the speakers for, ends this much lower, and is this much
   *  longer. */
  smack: 1.7,
  deep: 0.85,
  long: 1.35,
  /** The air that comes down with them, squashed flat: from how high to how
   *  low, how loud, and how long. */
  air: [2200, 260, 0.9, 0.22],
  /** And the ground grumbling after: how high, how narrow, how loud, how long,
   *  and how long after. Not in the water, which has its own. */
  grumble: [150, 0.8, 1.5, 0.8, 0.07],
} as const;

/** Water being stirred up: how high the churning of it is and the fizz on top,
 *  how loud each is, how many bubbles a second there are at first and in the
 *  end, how high the biggest and the smallest, and how loud one is. */
const FROTH = {
  seethe: 480,
  fizz: 3600,
  loud: [0.42, 0.13],
  bubbles: [5, 24],
  pitch: [190, 900],
  pop: 0.2,
} as const;

/** One of those, worked out. Every other one is a clop, and lower. */
function knock(c: AudioContext, which: number): AudioBuffer {
  const pitch = (which % 2 ? 0.84 : 1.08) * (0.96 + 0.04 * (which >> 1));
  const long = Math.round(c.sampleRate * 0.2);
  const buffer = c.createBuffer(1, long, c.sampleRate);
  const data = buffer.getChannelData(0);
  const parts = KNOCK.map(([high, loud, dies], k) => ({
    // Not quite in tune with each other, or it would be a note.
    turn: 2 * Math.PI * high * (k ? pitch : 1) * (0.97 + Math.random() * 0.06),
    loud: loud * (0.8 + Math.random() * 0.4),
    dies,
  }));
  let grit = 0;
  let most = 0;
  for (let k = 0; k < long; k++) {
    const t = k / c.sampleRate;
    // Grit under it: a scuff, with the hiss taken off.
    grit += (Math.random() * 2 - 1 - grit) * 0.22;
    let v = grit * 0.55 * Math.exp(-t / 0.011);
    for (const {turn, loud, dies} of parts) {
      v += loud * Math.sin(turn * t) * Math.exp(-t / dies);
    }
    data[k] = v * Math.min(1, t / 0.0012);
    most = Math.max(most, Math.abs(data[k]));
  }
  for (let k = 0; k < long; k++) {
    data[k] /= most;
  }
  return buffer;
}

export class Sound {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private purrs: {all: AudioParam; beat: AudioParam} | null = null;
  private rush: GainNode | null = null;
  private pipes: Organ | null = null;
  private roar: GainNode | null = null;
  private fizz: Array<AudioParam> | null = null;
  /** Parts of a bubble still owed, as so many a second is not a whole number a
   *  frame. */
  private bubbles = 0;
  private voiced: GainNode | null = null;
  private quiet: boolean;
  private readonly off: Record<CarNoise, boolean> = {
    engine: false,
    voice: false,
  };
  private engines: GainNode | null = null;
  private lastCry = 0;
  private clops: Array<AudioBuffer> | null = null;
  private lastClop = 0;

  constructor() {
    let kept: string | null = null;
    try {
      kept = localStorage.getItem(KEPT);
      for (const what of ["engine", "voice"] as const) {
        this.off[what] = localStorage.getItem(KEPT_CAR[what]) === "1";
      }
    } catch {
      // Not allowed to keep anything: with the sound on, as at first.
    }
    this.quiet = kept === "1";
    const wake = (): void => this.wake();
    window.addEventListener("pointerdown", wake, true);
    window.addEventListener("pointerup", wake, true);
    window.addEventListener("keydown", wake, true);
    // Not a sound from a game that has been put away.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        void this.context?.suspend();
      } else {
        this.resume();
      }
    });
  }

  get muted(): boolean {
    return this.quiet;
  }

  mute(quiet: boolean): void {
    this.quiet = quiet;
    if (this.out) {
      this.out.gain.value = quiet ? 0 : LOUD;
    }
    try {
      localStorage.setItem(KEPT, quiet ? "1" : "0");
    } catch {
      // It lasts until the page is closed.
    }
  }

  /** Whether there is any of that to be heard in a rally car. */
  hears(what: CarNoise): boolean {
    return !this.quiet && !this.off[what];
  }

  hear(what: CarNoise, on: boolean): void {
    this.off[what] = !on;
    if (what === "engine") {
      this.engines?.gain.setTargetAtTime(
        on ? 1 : 0,
        this.context!.currentTime,
        0.03,
      );
    }
    try {
      localStorage.setItem(KEPT_CAR[what], on ? "0" : "1");
    } catch {
      // It lasts until the page is closed.
    }
  }

  /** For a voice, which is to be heard over an engine; or nothing yet. */
  get voices(): {context: AudioContext; out: AudioNode} | null {
    const {context, out} = this;
    if (!context || !out) {
      return null;
    }
    if (!this.voiced) {
      this.voiced = context.createGain();
      this.voiced.gain.value = 1.8;
      this.voiced.connect(out);
    }
    return {context, out: this.voiced};
  }

  /** An iPhone will often not start it again just as the page comes back, and
   *  says so as an error. The next touch asks again: see `wake`. */
  private resume(): void {
    this.context?.resume().catch(() => {});
  }

  private wake(): void {
    if (this.context) {
      if (this.context.state !== "running" && !document.hidden) {
        this.resume();
      }
      return;
    }
    if (typeof AudioContext === "undefined") {
      return;
    }
    const c = new AudioContext();
    this.context = c;
    this.out = c.createGain();
    this.out.gain.value = this.quiet ? 0 : LOUD;
    this.out.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let k = 0; k < data.length; k++) {
      data[k] = Math.random() * 2 - 1;
    }
    // The rush of water going past, there all the time and turned up when it
    // is wanted.
    const {gain} = this.hiss(1800, 0.6, true);
    gain.gain.value = 0;
    this.rush = gain;
  }

  /** Noise with everything but one part of it taken out. */
  private hiss(
    pitch: number,
    narrow: number,
    loop: boolean,
  ): {gain: GainNode; filter: BiquadFilterNode} {
    const c = this.context!;
    const source = c.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = pitch;
    filter.Q.value = narrow;
    const gain = c.createGain();
    source.connect(filter).connect(gain).connect(this.out!);
    source.start(0, Math.random());
    if (!loop) {
      source.stop(c.currentTime + 3);
    }
    return {gain, filter};
  }

  /** Whether there is any point. */
  private get ready(): boolean {
    return !this.quiet && this.context?.state === "running";
  }

  private fade(
    gain: AudioParam,
    level: number,
    rise: number,
    fall: number,
    late = 0,
  ): void {
    const t = this.context!.currentTime + late;
    gain.setValueAtTime(0.0001, t);
    gain.exponentialRampToValueAtTime(level, t + rise);
    gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
  }

  private note(
    kind: OscillatorType,
    pitches: ReadonlyArray<readonly [number, number]>,
    level: number,
    fall: number,
    late = 0,
  ): void {
    const c = this.context!;
    const t = c.currentTime + late;
    const o = c.createOscillator();
    o.type = kind;
    pitches.forEach(([at, pitch], k) => {
      if (k === 0) {
        o.frequency.setValueAtTime(pitch, t);
      } else {
        o.frequency.exponentialRampToValueAtTime(pitch, t + at);
      }
    });
    const gain = c.createGain();
    // Nothing at all until then: left alone it would be wide open.
    gain.gain.value = 0;
    this.fade(gain.gain, level, 0.015, fall, late);
    o.connect(gain).connect(this.out!);
    o.start(t);
    o.stop(t + fall + 0.1);
  }

  /** The starting gun, and it coming back off the houses. */
  gun(): void {
    if (!this.ready) {
      return;
    }
    const crack = this.hiss(1500, 0.3, false);
    this.fade(crack.gain.gain, 2.2, 0.002, 0.22);
    const echo = this.hiss(500, 0.5, false);
    this.fade(echo.gain.gain, 0.5, 0.01, 0.9, 0.24);
    this.note(
      "sine",
      [
        [0, 160],
        [0.2, 45],
      ],
      0.9,
      0.25,
    );
  }

  /** "Marks" and "set". */
  tick(high: boolean): void {
    if (this.ready) {
      this.note("triangle", [[0, high ? 880 : 587]], 0.35, 0.22);
    }
  }

  splash(power: number): void {
    if (!this.ready) {
      return;
    }
    const slap = this.hiss(700, 0.4, false);
    slap.filter.frequency.exponentialRampToValueAtTime(
      240,
      this.context!.currentTime + 0.5,
    );
    this.fade(slap.gain.gain, 1.1 * power, 0.01, 0.6);
    this.note(
      "sine",
      [
        [0, 120],
        [0.3, 38],
      ],
      0.8 * power,
      0.35,
    );
    // And all of it coming down again.
    const rain = this.hiss(3200, 0.5, false);
    this.fade(rain.gain.gain, 0.3 * power, 0.5, 1.5, 0.15);
  }

  /** Going straight up with a bang, as it sounds off whatever that is from. */
  lift(from: From, power: number): void {
    if (!this.ready) {
      return;
    }
    // The air that goes up with them, which is all there is in the middle of it.
    // Anywhere else it is kept down, or they would all sound like it.
    if (from === "air") {
      this.sweep([350, 1900], 0.7, 2.4, 0.22, {fall: 1.9});
      return;
    }
    // ...and less again off what is hard, where it was the sea.
    const hard = LIFTS[from].bits !== undefined;
    this.sweep([350, hard ? 900 : 1900], 0.7, hard ? 0.3 : 0.6, 0.22, {
      fall: hard ? 0.7 : 1.9,
    });
    const loud = Math.min(1.2, 0.5 + power * 0.25);
    this.thump(LIFTS[from].boom, loud);
    this.breaks(from, loud, BLAST.hollow.open);
  }

  /** Coming down with a bang, as it sounds on whatever that is. */
  land(on: Exclude<From, "air">, power: number): void {
    if (!this.ready) {
      return;
    }
    const [least, more] = LANDS.loud;
    const loud = Math.min(LANDS.most, least + more * power);
    const [from, to, much, lasts] = LANDS.air;
    this.sweep([from, to], 0.5, much * loud, 0.004, {fall: lasts});
    const [high, low, thump, long] = LIFTS[on].boom;
    this.thump(
      [high * LANDS.smack, low * LANDS.deep, thump, long * LANDS.long],
      loud,
    );
    if (on !== "water") {
      const [pitch, narrow, level, fall, late] = LANDS.grumble;
      this.sweep([pitch, pitch * 0.5], narrow, level * loud, 0.05, {
        fall,
        late,
      });
    }
    this.breaks(on, loud, CANNON.hollow.open);
  }

  /** The weight of a bang: see LIFTS. */
  private thump(
    [high, low, level, long]: readonly [number, number, number, number],
    loud: number,
  ): void {
    this.note(
      "sine",
      [
        [0, high],
        [long * 0.8, low],
      ],
      level * loud,
      long,
    );
  }

  /** And what it breaks, and all of that coming down again. A hollow in the
   *  water is open for so many seconds. */
  private breaks(from: Exclude<From, "air">, loud: number, open: number): void {
    const {burst, fall, bits, swish, bloops} = LIFTS[from];
    this.sweep([burst[0], burst[0] * 0.4], burst[1], burst[2] * loud, 0.006, {
      fall: burst[3],
    });
    this.sweep([fall[0], fall[0] * 0.75], fall[1], fall[2] * loud, 0.3, {
      fall: fall[3],
      late: 0.15,
    });
    if (bits) {
      const [many, least, most, level, rings] = bits;
      for (let k = 0; k < many; k++) {
        const pitch = least + (most - least) * Math.random();
        // Thick and fast, and then the last few of them.
        const late = 0.12 + 1.1 * (k / many) ** 1.5 + 0.06 * Math.random();
        this.sweep(
          [pitch, pitch * 0.75],
          3.5,
          level * loud * (1 - (0.6 * k) / many),
          0.002,
          {fall: rings, late},
        );
      }
    }
    if (swish) {
      const [many, least, most, level, long] = swish;
      for (let k = 0; k < many; k++) {
        const pitch = least + (most - least) * Math.random();
        const late = 0.06 + 0.09 * k + 0.05 * Math.random();
        this.sweep(
          [pitch, pitch * 0.7],
          1.4,
          level * loud * (1 - (0.7 * k) / many),
          0.02,
          {fall: long, late},
        );
      }
    }
    if (bloops) {
      const [many, least, most, level, long] = bloops;
      for (let k = 0; k < many; k++) {
        const pitch = least + (most - least) * Math.random();
        const late = 0.25 + 1.9 * (k / many) + 0.1 * Math.random();
        this.note(
          "sine",
          [
            [0, pitch],
            [long, pitch * 2.1],
          ],
          level * loud * (0.5 + 0.5 * Math.random()),
          long,
          late,
        );
      }
    }
    if (from === "water") {
      // The hollow that was pressed into it shuts again, with a gulp.
      const shuts = open * 0.85;
      this.note(
        "sine",
        [
          [0, 62],
          [0.16, 150],
          [0.34, 88],
        ],
        0.55 * loud,
        0.4,
        shuts,
      );
      this.sweep([420, 900], 0.6, 0.4 * loud, 0.12, {fall: 0.7, late: shuts});
    }
  }

  /** A rush of noise that slides from one height to another. */
  private sweep(
    [from, to]: readonly [number, number],
    narrow: number,
    level: number,
    rise: number,
    {fall, late = 0}: {fall: number; late?: number},
  ): void {
    const {gain, filter} = this.hiss(from, narrow, false);
    const t = this.context!.currentTime + late;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + rise + fall);
    // Not a sound until it is time for it.
    gain.gain.value = 0;
    this.fade(gain.gain, level, rise, fall, late);
  }

  /** The water frothing and bubbling round somebody who stirs it up, for as
   *  long as they do: how much, from 0 to 1, once a frame. */
  froth(much: number, dt: number): void {
    const c = this.context;
    if (!c || !this.out || (much === 0 && !this.fizz)) {
      return;
    }
    if (!this.fizz) {
      this.fizz = [
        [FROTH.seethe, 0.5],
        [FROTH.fizz, 0.7],
      ].map(([pitch, narrow]) => {
        const {gain} = this.hiss(pitch, narrow, true);
        gain.gain.value = 0;
        return gain.gain;
      });
    }
    // Never even, or it would be a tap left running.
    const t = c.currentTime;
    for (const [k, gain] of this.fizz.entries()) {
      // By its root, as the first of the rings is there to be seen at once.
      const level = Math.sqrt(much) * FROTH.loud[k] * (0.5 + Math.random());
      gain.setTargetAtTime(level, t, 0.05);
    }
    if (much === 0 || !this.ready) {
      this.bubbles = 0;
      return;
    }
    // One from the first, and then more and more of them.
    const [few, many] = FROTH.bubbles;
    this.bubbles += (few + (many - few) * much) * dt * 2 * Math.random();
    for (; this.bubbles >= 1; this.bubbles--) {
      // Mostly small ones, which are higher, and now and then a big one.
      const [low, high] = FROTH.pitch;
      const pitch = low * (high / low) ** Math.sqrt(Math.random());
      const long = 0.05 + 18 / pitch;
      this.note(
        "sine",
        [
          [0, pitch],
          [long, pitch * 1.9],
        ],
        FROTH.pop * (0.4 + 0.6 * much) * (0.4 + 0.6 * Math.random()),
        long,
        0.05 * Math.random(),
      );
    }
  }

  /** How loud the water is that they are skimming, from 0 to 1. */
  skim(much: number): void {
    if (this.rush && this.context) {
      this.rush.gain.setTargetAtTime(
        much * 0.35,
        this.context.currentTime,
        0.1,
      );
    }
  }

  /** A cloud, puffing apart. */
  /** Heels dug in: a scrape that drops as they slow, or a slosh. */
  skid(on: "stones" | "grass" | "sand" | "water"): void {
    if (!this.ready) {
      return;
    }
    const high = {stones: 2600, grass: 900, sand: 1300, water: 1000}[on];
    const {gain, filter} = this.hiss(high, on === "stones" ? 1.6 : 0.6, false);
    filter.frequency.exponentialRampToValueAtTime(
      high * 0.35,
      this.context!.currentTime + 0.9,
    );
    this.fade(gain.gain, 0.55, 0.03, 0.95);
  }

  puff(): void {
    if (!this.ready) {
      return;
    }
    const {gain, filter} = this.hiss(300, 0.7, false);
    filter.frequency.exponentialRampToValueAtTime(
      1400,
      this.context!.currentTime + 0.9,
    );
    this.fade(gain.gain, 0.9, 0.08, 1.1);
  }

  private engine: {
    low: OscillatorNode;
    high: OscillatorNode;
    filter: BiquadFilterNode;
    loud: GainNode;
    squeal: GainNode;
    pitch: AudioParam;
  } | null = null;

  /** The go-kart, all the while somebody is in it: how fast its engine turns
   *  and how hard it is pulling, and how much its tyres are sliding, each from
   *  0 to 1. Nothing is no engine. */
  kart(now: {revs: number; gas: number; squeal: number} | null): void {
    const c = this.context;
    if (!c || !this.out || (!now && !this.engine)) {
      return;
    }
    if (!this.engine) {
      // One cylinder, going off so many times a second: a rough note and the
      // one an octave under it, with the top taken off by the silencer.
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 2.2;
      const loud = c.createGain();
      loud.gain.value = 0;
      const voice = (kind: OscillatorType, level: number): OscillatorNode => {
        const o = c.createOscillator();
        o.type = kind;
        const g = c.createGain();
        g.gain.value = level;
        o.connect(g).connect(filter);
        o.start();
        return o;
      };
      const high = voice("sawtooth", 0.5);
      const low = voice("square", 0.32);
      filter.connect(loud).connect(this.out);
      const slide = this.hiss(1350, 7, true);
      slide.gain.gain.value = 0;
      this.engine = {
        low,
        high,
        filter,
        loud,
        squeal: slide.gain,
        pitch: slide.filter.frequency,
      };
    }
    const {low, high, filter, loud, squeal, pitch} = this.engine;
    const t = c.currentTime;
    if (!now) {
      loud.gain.setTargetAtTime(0, t, 0.12);
      squeal.gain.setTargetAtTime(0, t, 0.05);
      return;
    }
    // Ticking over it is never quite even.
    const turns = 42 + 178 * now.revs + (1 - now.revs) * 3 * Math.random();
    high.frequency.setTargetAtTime(turns, t, 0.05);
    low.frequency.setTargetAtTime(turns / 2, t, 0.05);
    filter.frequency.setTargetAtTime(
      320 + 1500 * now.revs + 900 * now.gas,
      t,
      0.06,
    );
    loud.gain.setTargetAtTime(0.09 + 0.1 * now.gas + 0.05 * now.revs, t, 0.07);
    squeal.gain.setTargetAtTime(now.squeal * 0.55, t, 0.05);
    pitch.setTargetAtTime(1250 + 350 * now.squeal, t, 0.1);
  }

  private readonly cars = new Map<Voice, CarSound>();
  private running: CarSound | null = null;

  /** A rally car, all the while somebody is in it. Nothing is no engine. */
  car(voice: Voice | null, now: Running | null): void {
    const {context: c, out, noise} = this;
    if (!c || !out || !noise) {
      return;
    }
    let one = voice ? this.cars.get(voice) : null;
    if (voice && !one) {
      if (!this.engines) {
        this.engines = c.createGain();
        this.engines.gain.value = this.off.engine ? 0 : 1;
        this.engines.connect(out);
      }
      one = new CarSound(c, this.engines, noise, voice, out);
      this.cars.set(voice, one);
    }
    if (this.running && this.running !== one) {
      this.running.update(null);
    }
    this.running = one ?? null;
    one?.update(now);
  }

  /** The kart, running into something. */
  bump(hard: number): void {
    if (!this.ready) {
      return;
    }
    const much = Math.min(1, hard / 9);
    const {gain} = this.hiss(420, 0.8, false);
    this.fade(gain.gain, 0.25 + 0.7 * much, 0.004, 0.16);
    this.note(
      "triangle",
      [
        [0, 130],
        [0.15, 52],
      ],
      0.3 + 0.5 * much,
      0.18,
    );
  }

  /** Two balloons meeting: big, soft and full of air. */
  boing(hard: number): void {
    if (!this.ready || hard <= 0) {
      return;
    }
    const much = Math.min(1, hard / 12);
    const {gain} = this.hiss(260, 0.7, false);
    this.fade(gain.gain, 0.12 + 0.3 * much, 0.02, 0.35);
    this.note(
      "sine",
      [
        [0, 88],
        [0.09, 175],
        [0.24, 112],
        [0.45, 78],
      ],
      0.22 + 0.4 * much,
      0.5,
    );
  }

  /** One hoof coming down. */
  hoof(on: "stones" | "grass" | "sand" | "water" | "rock", hard: number): void {
    if (!this.ready) {
      return;
    }
    if (on === "rock") {
      this.clop(hard);
      return;
    }
    const high = {stones: 1100, grass: 260, sand: 330, water: 900}[on];
    const near = 0.9 + Math.random() * 0.2;
    const {gain} = this.hiss(high * near, on === "stones" ? 3 : 1.2, false);
    this.fade(gain.gain, 0.5 * hard, 0.003, on === "stones" ? 0.06 : 0.09);
    this.note(
      "sine",
      [[0, (on === "stones" ? 210 : 95) * near]],
      0.3 * hard,
      0.07,
    );
  }

  /** A hoof on bare rock, the clip or the clop of it by turns: it is hollow,
   *  and knocks like a block of wood. */
  private clop(hard: number): void {
    const c = this.context!;
    this.clops ??= Array.from({length: 6}, (_, k) => knock(c, k));
    const {clops} = this;
    this.lastClop =
      (this.lastClop + 1 + 2 * Math.floor(Math.random() * 2)) % clops.length;
    const source = c.createBufferSource();
    source.buffer = clops[this.lastClop];
    source.playbackRate.value = 0.96 + Math.random() * 0.08;
    // Softly it is duller, and not only quieter.
    const soft = c.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 900 + 1900 * hard;
    const gain = c.createGain();
    gain.gain.value = 0.42 * hard;
    source.connect(soft).connect(gain).connect(this.out!);
    source.start();
  }

  /** A horse neighing: high and shaking, sliding down to a rumble. A small one
   *  is higher. */
  neigh(size: number): void {
    if (!this.ready) {
      return;
    }
    const c = this.context!;
    const t = c.currentTime;
    const long = 1.35 + Math.random() * 0.35;
    const high = (780 + Math.random() * 120) / size;
    const voice = c.createOscillator();
    voice.type = "sawtooth";
    voice.frequency.setValueAtTime(high * 0.7, t);
    voice.frequency.exponentialRampToValueAtTime(high, t + 0.14);
    voice.frequency.setValueAtTime(high, t + long * 0.35);
    voice.frequency.exponentialRampToValueAtTime(high * 0.36, t + long);
    // The shake in it, in how high it is and in how loud.
    const shake = c.createOscillator();
    shake.frequency.setValueAtTime(13, t);
    shake.frequency.linearRampToValueAtTime(8.5, t + long);
    const bends = c.createGain();
    bends.gain.value = high * 0.09;
    shake.connect(bends).connect(voice.frequency);
    const beats = c.createGain();
    beats.gain.value = 0.65;
    const throbs = c.createGain();
    throbs.gain.value = 0.35;
    shake.connect(throbs).connect(beats.gain);
    // Through its nose.
    const nose = c.createBiquadFilter();
    nose.type = "bandpass";
    nose.frequency.setValueAtTime(1700 / size, t);
    nose.frequency.exponentialRampToValueAtTime(800 / size, t + long);
    nose.Q.value = 0.9;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.2, t + 0.09);
    gain.gain.setValueAtTime(0.2, t + long * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + long);
    voice.connect(nose).connect(beats).connect(gain).connect(this.out!);
    for (const o of [voice, shake]) {
      o.start(t);
      o.stop(t + long + 0.05);
    }
    const breath = this.hiss(1500, 0.6, false);
    this.fade(breath.gain.gain, 0.07, 0.1, long * 0.9);
  }

  /** The cat, pleased to see somebody. */
  miaow(): void {
    if (!this.ready) {
      return;
    }
    const p = 560 + Math.random() * 90;
    for (const [times, loud] of [
      [1, 0.09],
      [2, 0.05],
      [3, 0.022],
    ]) {
      this.note(
        "triangle",
        [
          [0, p * times],
          [0.14, p * 1.5 * times],
          [0.3, p * 1.42 * times],
          [0.6, p * 0.85 * times],
        ],
        loud,
        0.62,
      );
    }
  }

  /** One of the dogs, once or twice: `size` is 1 for the bigger one. */
  bark(size: number): void {
    if (!this.ready) {
      return;
    }
    const p = 330 / size + Math.random() * 40;
    const bark = (): void => {
      for (const [times, loud] of [
        [1, 0.1],
        [1.52, 0.05],
        [2.4, 0.025],
      ]) {
        this.note(
          "sawtooth",
          [
            [0, p * times],
            [0.03, p * 1.7 * times],
            [0.14, p * 0.8 * times],
          ],
          loud * 0.6,
          0.15,
        );
      }
    };
    bark();
    if (Math.random() < 0.6) {
      setTimeout(bark, 210 + Math.random() * 60);
    }
  }

  /** The cat, very pleased indeed: all the time that it is told how much, from
   *  0 to 1. A tablet cannot sound a note as low as a purr is, so it is a
   *  higher one that is chopped up as fast as that. */
  purr(much: number): void {
    const c = this.context;
    if (!c || c.state !== "running" || (much === 0 && !this.purrs)) {
      return;
    }
    if (!this.purrs) {
      const chop = c.createGain();
      chop.gain.value = 0.5;
      const beat = c.createOscillator();
      beat.type = "sawtooth";
      beat.frequency.value = 25;
      const deep = c.createGain();
      deep.gain.value = 0.5;
      beat.connect(deep).connect(chop.gain);
      beat.start();
      const all = c.createGain();
      all.gain.value = 0;
      for (const [pitch, narrow, loud] of [
        [170, 1.2, 1],
        [420, 1.4, 0.45],
      ]) {
        const {gain} = this.hiss(pitch, narrow, true);
        gain.disconnect();
        gain.gain.value = loud;
        gain.connect(chop);
      }
      chop.connect(all).connect(this.out!);
      this.purrs = {all: all.gain, beat: beat.frequency};
    }
    // In, and then out, which is a little lower.
    const {all, beat} = this.purrs;
    const breath = Math.sin(c.currentTime * 3.6);
    all.setTargetAtTime(much * (0.75 + 0.25 * breath), c.currentTime, 0.12);
    beat.setTargetAtTime(24 + 2.5 * breath, c.currentTime, 0.12);
  }

  /** How hard a balloon's burner is roaring, from 0 to 1: a rush of flame with
   *  a rumble under it. */
  burner(much: number): void {
    const c = this.context;
    if (!c || c.state !== "running" || (much < 0.01 && !this.roar)) {
      return;
    }
    if (!this.roar) {
      this.roar = c.createGain();
      this.roar.gain.value = 0;
      for (const [pitch, narrow, loud] of [
        [190, 0.7, 1.3],
        [900, 0.5, 0.5],
      ]) {
        const {gain} = this.hiss(pitch, narrow, true);
        gain.disconnect();
        gain.gain.value = loud;
        gain.connect(this.roar);
      }
      this.roar.connect(this.out!);
    }
    this.roar.gain.setTargetAtTime(much * 0.55, c.currentTime, 0.06);
  }

  /** A sheep, so loud, from 0 to 1; a big one is deeper. */
  baa(size: number, loud: number): void {
    if (!this.ready || loud < 0.02) {
      return;
    }
    const c = this.context!;
    const t = c.currentTime;
    const long = 0.55 + Math.random() * 0.45;
    const voice = c.createOscillator();
    voice.type = "sawtooth";
    const p = (285 + Math.random() * 40) / size;
    voice.frequency.setValueAtTime(p * 0.9, t);
    voice.frequency.linearRampToValueAtTime(p * 1.08, t + 0.12);
    voice.frequency.linearRampToValueAtTime(p * 0.86, t + long);
    // It shakes, which is all that makes it a sheep.
    const shake = c.createOscillator();
    shake.frequency.value = 8.5;
    const deep = c.createGain();
    deep.gain.value = 0.42;
    const wobble = c.createGain();
    wobble.gain.value = 0.58;
    shake.connect(deep).connect(wobble.gain);
    const all = c.createGain();
    all.gain.value = 0;
    this.fade(all.gain, 0.5 * loud, 0.05, long);
    for (const [pitch, narrow, much] of [
      [720, 3, 1],
      [1650, 4, 0.7],
      [2700, 5, 0.25],
    ]) {
      const mouth = c.createBiquadFilter();
      mouth.type = "bandpass";
      mouth.frequency.value = pitch;
      mouth.Q.value = narrow;
      const gain = c.createGain();
      gain.gain.value = much;
      voice.connect(mouth).connect(gain).connect(wobble);
    }
    wobble.connect(all).connect(this.out!);
    for (const one of [voice, shake]) {
      one.start(t);
      one.stop(t + long + 0.15);
    }
  }

  /** The two blades of the shears, open and shut. */
  snip(): void {
    if (!this.ready) {
      return;
    }
    for (const [pitch, late, much] of [
      [3600, 0, 0.06],
      [5200, 0.09, 0.11],
    ]) {
      const {gain} = this.hiss(pitch, 1.6, false);
      this.fade(gain.gain, much, 0.006, 0.07, late);
    }
  }

  /** The organ of the merry-go-round, so loud, from 0 to 1. Its notes are put
   *  down a little ahead of when they are to sound: see fair/organ.ts. */
  organ(much: number): void {
    const c = this.context;
    if (!c || c.state !== "running" || (much < 0.01 && !this.pipes)) {
      return;
    }
    this.pipes ??= new Organ(c, this.out!);
    this.pipes.play(this.quiet ? 0 : much);
  }

  /** The hinge of a stable door; and the door swinging past its frame. */
  creak(loud = 1): void {
    if (!this.ready || loud <= 0) {
      return;
    }
    const p = 190 + Math.random() * 60;
    this.note(
      "sawtooth",
      [
        [0, p],
        [0.12, p * 1.5],
        [0.34, p * 1.15],
      ],
      0.035 * loud,
      0.36,
    );
  }

  clap(hard: number): void {
    if (this.ready && hard > 0) {
      const {gain} = this.hiss(240, 0.9, false);
      this.fade(gain.gain, 0.5 * Math.min(1, hard), 0.004, 0.12);
    }
  }

  /** A seagull, or a few: "kyow, kyow, kyow". */
  cry(): void {
    if (!this.ready || this.context!.currentTime < this.lastCry + 0.7) {
      return;
    }
    this.lastCry = this.context!.currentTime;
    const base = 900 + Math.random() * 350;
    const calls = 2 + Math.floor(Math.random() * 3);
    for (let k = 0; k < calls; k++) {
      const late = k * 0.27 + Math.random() * 0.03;
      const p = base * (1 - k * 0.03);
      const bend = [
        [0, p * 0.8],
        [0.05, p * 1.35],
        [0.22, p * 0.72],
      ] as const;
      this.note("sawtooth", bend, 0.05, 0.2, late);
      this.note("triangle", bend, 0.12, 0.2, late);
    }
  }

  /** Over the line, and a little more for doing it better than ever. */
  home(best: boolean): void {
    if (this.ready) {
      const notes = best ? [523, 659, 784, 1047] : [523, 784];
      notes.forEach((p, k) =>
        this.note(
          "triangle",
          [[0, p]],
          0.35,
          k === notes.length - 1 ? 0.7 : 0.2,
          k * 0.13,
        ),
      );
    }
  }
}
