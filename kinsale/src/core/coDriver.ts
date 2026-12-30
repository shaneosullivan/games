import {PHRASES} from "../racing/paceNotes";
import type {Phrase} from "../racing/paceNotes";

// The co-driver's voice. Each phrase can have a recording of its own in
// assets/co-driver, and those are played one after another; until everything in
// a call has one, the device says it in whatever voice it has.

const FILES = import.meta.glob<string>(
  "../assets/co-driver/*.{mp3,m4a,wav,ogg}",
  {query: "?url", import: "default", eager: true},
);

/** The voices to look for, the best first. */
const ACCENTS = ["en-IE", "en-GB", "en"];
/** Quicker than anybody talks, as they have to be. */
const RATE = 1.25;
/** Seconds between two recordings: less than nothing, as they run together. */
const RUN = -0.03;

export class CoDriver {
  private readonly urls = new Map<string, string>();
  private readonly clips = new Map<string, AudioBuffer>();
  private fetching = false;
  private playing: Array<AudioBufferSourceNode> = [];
  /** When it will have finished, in milliseconds of `performance.now`. */
  private until = 0;
  private spoken: SpeechSynthesisUtterance | null = null;

  constructor(
    /** What to play them through, once there is anything. */
    private readonly to: () => {
      context: AudioContext;
      out: AudioNode;
    } | null,
    /** Seconds that a word takes, to begin with. */
    private word: number,
  ) {
    for (const [path, url] of Object.entries(FILES)) {
      this.urls.set(path.replace(/^.*\/|\.\w+$/g, ""), url);
    }
    // An iPad says nothing at all unless it was first asked to by a tap.
    const first = (): void => {
      window.removeEventListener("click", first, true);
      if (this.speech) {
        const nothing = new SpeechSynthesisUtterance(" ");
        nothing.volume = 0;
        this.speech.speak(nothing);
      }
    };
    window.addEventListener("click", first, true);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.hush();
      }
    });
  }

  private get speech(): SpeechSynthesis | null {
    return typeof speechSynthesis === "undefined" ? null : speechSynthesis;
  }

  /** Has the recordings ready. */
  load(): void {
    const on = this.to();
    if (!on || this.fetching) {
      return;
    }
    this.fetching = true;
    for (const [name, url] of this.urls) {
      void fetch(url)
        .then(r => r.arrayBuffer())
        .then(b => on.context.decodeAudioData(b))
        .then(clip => this.clips.set(name, clip))
        .catch(() => {
          // Then that one is said by the device.
        });
    }
  }

  get talking(): boolean {
    return performance.now() < this.until;
  }

  /** About how many seconds that will take to say. */
  takes(says: ReadonlyArray<Phrase>): number {
    if (says.every(p => this.clips.has(p))) {
      return says.reduce(
        (sum, p) => sum + this.clips.get(p)!.duration + RUN,
        0,
      );
    }
    return says.reduce(
      (sum, p) => sum + PHRASES[p].split(/[ ,]+/).length * this.word,
      0,
    );
  }

  say(says: ReadonlyArray<Phrase>): void {
    this.hush();
    const seconds = this.takes(says);
    this.until = performance.now() + seconds * 1000;
    const on = this.to();
    if (on && says.every(p => this.clips.has(p))) {
      let at = on.context.currentTime + 0.02;
      for (const phrase of says) {
        const source = on.context.createBufferSource();
        source.buffer = this.clips.get(phrase)!;
        source.connect(on.out);
        source.start(at);
        at += source.buffer.duration + RUN;
        this.playing.push(source);
      }
      return;
    }
    const {speech} = this;
    if (!speech || !on) {
      return;
    }
    const words = says.map(p => PHRASES[p]).join(", ");
    const one = new SpeechSynthesisUtterance(words);
    const voices = speech.getVoices();
    for (const accent of ACCENTS) {
      const voice = voices.find(v =>
        v.lang.replace("_", "-").startsWith(accent),
      );
      if (voice) {
        one.voice = voice;
        break;
      }
    }
    one.lang = one.voice?.lang ?? "en-GB";
    one.rate = RATE;
    let began = 0;
    one.onstart = () => {
      began = performance.now();
    };
    one.onend = () => {
      if (this.spoken !== one) {
        return;
      }
      this.until = 0;
      if (began) {
        // Voices are not all as quick as each other, so it learns.
        const each =
          (performance.now() - began) / 1000 / words.split(/[ ,]+/).length;
        // Unless it was only pretending, as one does with nothing to play on.
        if (each > 0.12) {
          this.word += (Math.min(0.8, each) - this.word) * 0.3;
        }
      }
    };
    // Kept, or a browser may throw it away half said.
    this.spoken = one;
    speech.speak(one);
  }

  hush(): void {
    this.until = 0;
    this.playing.splice(0).forEach(source => source.stop());
    if (this.spoken) {
      this.spoken = null;
      this.speech?.cancel();
    }
  }
}
