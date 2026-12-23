/**
 * What the cat plays: "The Entertainer", by Scott Joplin. It came out in 1902,
 * so it belongs to everybody now.
 *
 * Notes are MIDI numbers, where 60 is middle C and each one up is the next key
 * along. Times are in sixteenths, eight of them to a bar.
 */
export interface Note {
  /** When, and for how long, in seconds. */
  at: number;
  lasts: number;
  /** Every key that goes down at once. */
  keys: ReadonlyArray<number>;
}

export interface Tune {
  left: ReadonlyArray<Note>;
  right: ReadonlyArray<Note>;
  /** Where it goes back to when it gets to the end, and the end. */
  again: number;
  length: number;
}

const STEPS: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/** "D#5" as MIDI has it. */
function midi(name: string): number {
  const sharp = name[1] === "#" ? 1 : 0;
  return STEPS[name[0]] + sharp + 12 * (Number(name[1 + sharp]) + 1);
}

/** A line of notes, each "keys:sixteenths", with "-" for a rest. */
type Line = ReadonlyArray<string>;

const PICKUP = "D4:1 D#4:1";
const HOOK = "E4:1 C5:2 E4:1 C5:2 E4:1 C5:6";
const CLIMB = "C6+E5:1 D6+F5:1 D#6+F#5:1 E6+G5:1 C6+E5:1 D6+F5:1 E6+G5:2";
const HOME = "B5+D5:1 D6+F5:2 C6+G5+E5:4";
const TUMBLE = "E6+G5:1 C6+E5:1 D6+F5:1 E6+G5:2 C6+E5:1 D6+F5:1 C6+E5:1";

const INTRO: Line = [
  "D6+D5:1 E6+E5:1 C6+C5:1 A5+A4:2 B5+B4:1 G5+G4:2",
  "D5+D4:1 E5+E4:1 C5+C4:1 A4+A3:2 B4+B3:1 G4+G3:2",
  "D4+D3:1 E4+E3:1 C4+C3:1 A3+A2:2 B3+B2:1 A3+A2:1 G#3+G#2:1",
  `G3+G2:2 -:2 G5+D5+B4+G4:2 ${PICKUP}`,
];

const THEME: Line = [
  HOOK,
  CLIMB,
  HOME,
  `-:2 ${PICKUP}`,
  HOOK,
  "-:1 A5+C5:1 G5+B4:1",
  "F#5+A4:1 A5+C5:1 C6+F#5:1 E6+A5:2 D6+F#5:1 C6+E5:1 A5+C5:1",
  `D6+B5+F5:4 -:2 ${PICKUP}`,
  HOOK,
  CLIMB,
  HOME,
  "-:2 C6+E5:1 D6+F5:1",
  TUMBLE,
  TUMBLE,
  "E6+G5:1 C6+E5:1 D6+F5:1 E6+G5:2",
  HOME,
  `-:2 ${PICKUP}`,
];

/** Oom-pah, two to a bar: the low one, and then the rest of the chord. */
const OOM: Record<string, [string, string]> = {
  C: ["C3+C2", "G3+C4+E4"],
  C7: ["A#2+A#1", "G3+C4+E4"],
  F: ["A2+A1", "A3+C4+F4"],
  Fm: ["G#2+G#1", "G#3+C4+F4"],
  CG: ["G2+G1", "G3+C4+E4"],
  G7: ["G2+G1", "F3+B3+D4"],
  D7: ["D3+D2", "F#3+A3+C4"],
  Am: ["A2+A1", "A3+C4+E4"],
};

const CHORDS =
  "C C7 F Fm CG G7 C C C C7 F Am D7 D7 G7 G7 " +
  "C C7 F Fm CG G7 C C C C7 F Fm CG G7 C C";

const BAR = 8;

function read(line: Line, from: number, beat: number): Array<Note> {
  const notes: Array<Note> = [];
  let at = from;
  for (const one of line.join(" ").split(" ")) {
    const [names, count = "1"] = one.split(":");
    const lasts = Number(count);
    if (names !== "-") {
      notes.push({
        at: at * beat,
        lasts: lasts * beat,
        keys: names.split("+").map(midi),
      });
    }
    at += lasts;
  }
  return notes;
}

/** The whole tune, with this many seconds to a sixteenth. */
export function entertainer(beat: number): Tune {
  const start = INTRO.length * BAR;
  const oom = CHORDS.split(" ")
    .map(c => `${OOM[c][0]}:2 ${OOM[c][1]}:2`)
    .join(" ");
  const bars = CHORDS.split(" ").length / 2;
  return {
    // In the opening both paws have the same notes, an octave apart.
    left: [
      ...read(INTRO, 0, beat)
        .filter(n => n.at < (start - 4) * beat)
        .map(n => ({...n, keys: n.keys.slice(1)})),
      ...read([oom], start, beat),
    ],
    right: [
      ...read(INTRO, 0, beat).map(n =>
        n.at < (start - 4) * beat ? {...n, keys: n.keys.slice(0, 1)} : n,
      ),
      ...read(THEME, start, beat),
    ],
    again: start * beat,
    length: (start + bars * BAR) * beat,
  };
}
