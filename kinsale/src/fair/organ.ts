// The fair's organ: a waltz of its own, over and over, played on a few pipes.
// A browser's own clock for sounds is exact and the game's is not, so the notes
// are put down a little ahead of time.

/** Seconds to a beat, of which there are three in a bar. */
const BEAT = 0.34;
/** How far ahead notes are put down, seconds. */
const AHEAD = 0.5;

/** The tune: how high, as a piano's keys are counted, and how many beats. */
const TUNE: ReadonlyArray<readonly [number, number]> = [
  [76, 2],
  [79, 1],
  [84, 2],
  [79, 1],
  [79, 1],
  [77, 1],
  [74, 1],
  [71, 3],
  [74, 2],
  [77, 1],
  [83, 2],
  [77, 1],
  [76, 1],
  [79, 1],
  [76, 1],
  [72, 3],
  [76, 2],
  [79, 1],
  [84, 2],
  [82, 1],
  [81, 1],
  [84, 1],
  [81, 1],
  [77, 3],
  [81, 2],
  [77, 1],
  [79, 2],
  [76, 1],
  [74, 1],
  [76, 1],
  [74, 1],
  [72, 3],
];

/** What goes with each bar of it: a low note, and the two over it. */
const C = [48, 64, 67] as const;
const G = [43, 62, 65] as const;
const C7 = [48, 64, 70] as const;
const F = [41, 60, 65] as const;
const UNDER = [C, C, G, G, G, G, C, C, C, C7, F, F, F, C, G, C] as const;

interface Note {
  at: number;
  key: number;
  long: number;
  loud: number;
  high: boolean;
}

const LONG = UNDER.length * 3;

const NOTES: ReadonlyArray<Note> = (() => {
  const all: Array<Note> = [];
  let at = 0;
  for (const [key, beats] of TUNE) {
    all.push({at, key, long: beats * 0.92, loud: 0.5, high: true});
    at += beats;
  }
  UNDER.forEach(([low, a, b], bar) => {
    all.push({at: bar * 3, key: low, long: 0.8, loud: 0.6, high: false});
    for (const beat of [1, 2]) {
      for (const key of [a, b]) {
        all.push({at: bar * 3 + beat, key, long: 0.4, loud: 0.2, high: false});
      }
    }
  });
  return all.sort((a, b) => a.at - b.at);
})();

export class Organ {
  private readonly out: GainNode;
  /** Every pipe's sound, which is not as plain as any the browser has. */
  private readonly pipe: PeriodicWave;
  private from = 0;
  private next = 0;
  private on = false;

  constructor(
    private readonly context: AudioContext,
    to: AudioNode,
  ) {
    this.out = context.createGain();
    this.out.gain.value = 0;
    const soft = context.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 3200;
    this.out.connect(soft).connect(to);
    this.pipe = context.createPeriodicWave(
      new Float32Array([0, 1, 0.45, 0.3, 0.22, 0.05, 0.08, 0, 0.06]),
      new Float32Array(9),
    );
  }

  play(much: number): void {
    const now = this.context.currentTime;
    this.out.gain.setTargetAtTime(much * 0.16, now, 0.15);
    if (much < 0.01) {
      this.on = false;
      return;
    }
    if (!this.on) {
      this.on = true;
      this.from = now + 0.1;
      this.next = 0;
    }
    for (;;) {
      const round = Math.floor(this.next / NOTES.length);
      const note = NOTES[this.next % NOTES.length];
      const at = this.from + (round * LONG + note.at) * BEAT;
      if (at > now + AHEAD) {
        return;
      }
      this.next++;
      // Left alone for a while, there are some that it is too late for.
      if (at > now - 0.05) {
        this.sound(note, Math.max(now, at), round % 2 === 1);
      }
    }
  }

  private sound(
    {key, long, loud, high}: Note,
    at: number,
    twice: boolean,
  ): void {
    const c = this.context;
    // The second time, the tune is on little pipes as well.
    for (const up of high && twice ? [0, 12] : [0]) {
      const pipe = c.createOscillator();
      pipe.setPeriodicWave(this.pipe);
      pipe.frequency.value = 440 * 2 ** ((key + up - 69) / 12);
      pipe.detune.value = high ? 5 : -3;
      const gain = c.createGain();
      const level = loud * (up ? 0.35 : 1);
      const end = at + long * BEAT;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level, at + 0.02);
      gain.gain.setValueAtTime(level, Math.max(at + 0.03, end - 0.05));
      gain.gain.linearRampToValueAtTime(0, end);
      pipe.connect(gain).connect(this.out);
      pipe.start(at);
      pipe.stop(end + 0.02);
    }
  }
}
