import {RALLY} from "../config";
import type {Streets} from "../world/streets";
import type {Track} from "./track";

// The notes that a co-driver reads out, made from the track itself: so another
// track has its own without anybody writing them.
//
// They are as in rallying in Ireland and Britain. A corner is which way it goes
// and a number for how fast it can be taken, from 1, nearly stopped, to 6,
// nearly flat out; or a hairpin, or a square one, as at a crossroads. Then
// whether it is long, tightens, opens or goes over a crest, and then how far it
// is to the next, or "into" if there is no straight to speak of.
//
// The number is for the widest way through and not for the middle of the road,
// as nobody follows that: a kink that can be driven straight across is no
// corner at all, however sharp it is on the map.

/** Everything there is to say, and how it is said. Each is one recording: see
 *  assets/co-driver/README.md. */
export const PHRASES = {
  ...turns("left"),
  ...turns("right"),
  "left-bales": "bales, go left",
  "right-bales": "bales, go right",
  long: "long",
  "tightens-1": "tightens, one",
  "tightens-2": "tightens, two",
  "tightens-3": "tightens, three",
  "tightens-4": "tightens, four",
  "tightens-5": "tightens, five",
  opens: "opens",
  "over-crest": "over crest",
  into: "into",
  "30": "thirty",
  "40": "forty",
  "50": "fifty",
  "60": "sixty",
  "80": "eighty",
  "100": "one hundred",
  "120": "one twenty",
  "150": "one fifty",
  "200": "two hundred",
  "250": "two fifty",
  "300": "three hundred",
  "400": "four hundred",
  "500": "five hundred",
  finish: "over finish",
} as const;
export type Phrase = keyof typeof PHRASES;

type Side = "left" | "right";
type Kind = 1 | 2 | 3 | 4 | 5 | 6 | "hairpin" | "square";

function turns<S extends Side>(side: S): Record<`${S}-${Kind}`, string> {
  const says = {
    ...{1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six"},
    ...{hairpin: "hairpin", square: "square"},
  };
  return Object.fromEntries(
    Object.entries(says).map(([kind, word]) => [
      `${side}-${kind}`,
      kind === "hairpin" || kind === "square"
        ? `${word} ${side}`
        : `${side} ${word}`,
    ]),
  ) as Record<`${S}-${Kind}`, string>;
}

export interface Corner {
  side: Side;
  kind: Kind | "bales";
  /** Where it starts and ends, metres from the line. */
  from: number;
  to: number;
  /** The radius of the widest way through, metres, and how far it turns,
   *  radians. */
  radius: number;
  angle: number;
  long: boolean;
  /** What it tightens to, or that it opens. */
  then: 1 | 2 | 3 | 4 | 5 | "opens" | null;
  crest: boolean;
}

/** What is said in one breath: a corner, and any that come straight after. */
export interface Call {
  from: number;
  corners: ReadonlyArray<Corner>;
  /** Words for each of those, and then how far it is to the next. */
  says: ReadonlyArray<ReadonlyArray<Phrase>>;
  after: ReadonlyArray<Phrase>;
}

const {notes: N} = RALLY;

/** 1 to 6, or 7 for what is as good as straight. */
function gradeOf(radius: number): number {
  const k = N.grades.findIndex(most => radius < most);
  return k < 0 ? 7 : k + 1;
}

export function cornersOf(track: Track, streets: Streets): Array<Corner> {
  const {count: n, bend, step} = track;
  const mean = (list: ArrayLike<number>, k: number, half: number): number => {
    let sum = 0;
    for (let m = -half; m <= half; m++) {
      sum += list[track.wrap(k + m)];
    }
    return sum / (2 * half + 1);
  };
  const smooth = Float32Array.from(bend, (_, k) => mean(bend, k, 2));

  // Every stretch that keeps turning one way.
  const runs: Array<{a: number; b: number; left: boolean}> = [];
  for (let k = 0; k < n; k++) {
    if (Math.abs(smooth[k]) < N.straight) {
      continue;
    }
    const left = smooth[k] > 0;
    const last = runs[runs.length - 1];
    if (last && last.left === left && (k - last.b) * step <= N.joins) {
      last.b = k;
    } else {
      runs.push({a: k, b: k, left});
    }
  }

  const crests = crestsOf(track, streets);
  const out: Array<Corner> = [];
  for (const {a, b, left} of runs) {
    /** The tightest that it is for a few metres together. */
    const tightest = (from: number, to: number): number => {
      let most = 0;
      for (let k = from; k <= to; k++) {
        most = Math.max(most, Math.abs(mean(bend, k, 2)));
      }
      return most;
    };
    const most = tightest(a, b);
    // Not the last of it fading away into the straight.
    let from = a;
    let to = b;
    while (from < to && Math.abs(smooth[from]) < most * N.tail) {
      from++;
    }
    while (to > from && Math.abs(smooth[to]) < most * N.tail) {
      to--;
    }
    let angle = 0;
    let room = 0;
    for (let k = a; k <= b; k++) {
      angle += Math.abs(bend[k]) * step;
      room += (track.room[0][k] + track.room[1][k]) / 2;
    }
    // In from the outside, across the inside and out again.
    const [least, enough] = N.room;
    const spare = Math.min(enough, Math.max(least, room / (b - a + 1) - N.car));
    const c = Math.cos(Math.min(Math.PI, angle) / 2);
    const wider = (spare * (1 + c)) / Math.max(1e-4, 1 - c);
    const radius = 1 / most + wider;
    const grade = gradeOf(radius);
    if (grade > 6) {
      continue;
    }
    const length = (to - from) * step;
    const corner: Corner = {
      side: left ? "left" : "right",
      kind: grade as Kind,
      from: from * step,
      to: to * step,
      radius,
      angle,
      long: false,
      then: null,
      crest: crests.some(s => s > from * step - 8 && s < to * step),
    };
    if (radius < N.hairpin.radius && angle > N.hairpin.angle) {
      corner.kind = "hairpin";
    } else if (
      radius < N.square.radius &&
      angle > N.square.from &&
      angle < N.square.to
    ) {
      corner.kind = "square";
    } else {
      corner.long = length > N.long;
      if (length > N.changes) {
        const half = Math.round((from + to) / 2);
        const first = gradeOf(1 / tightest(from, half) + wider);
        const second = gradeOf(1 / tightest(half, to) + wider);
        if (second < first) {
          corner.kind = Math.min(6, first) as Kind;
          corner.then = second < 6 ? (second as 1) : null;
        } else if (second > first) {
          corner.then = "opens";
        }
      }
    }
    out.push(corner);
  }
  return withBales(track, out);
}

/** A row of bales is one thing to be told of, and which side to go of the first.
 *  Any bend beside them that is hardly one is not worth the breath. */
function withBales(track: Track, corners: Array<Corner>): Array<Corner> {
  const rows: Array<Corner> = [];
  for (const {s, side, first} of track.bales) {
    if (first) {
      rows.push({
        side: side === 0 ? "right" : "left",
        kind: "bales",
        from: s - 6,
        to: s + 6,
        radius: N.bales,
        angle: 0,
        ...{long: false, then: null, crest: false},
      });
    } else {
      rows[rows.length - 1].to = s + 6;
    }
  }
  return [
    ...rows,
    ...corners.filter(
      c => c.kind !== 6 || rows.every(r => c.to < r.from || c.from > r.to),
    ),
  ].sort((a, b) => a.from - b.from);
}

/** Where the road goes over the top of something, so that there is no seeing
 *  what is beyond it: metres from the line. */
function crestsOf(track: Track, streets: Streets): Array<number> {
  const {count: n, step, x, z} = track;
  const {over, falls} = N.crest;
  let high = Float32Array.from(x, (_, k) => streets.top(x[k], z[k]));
  for (let again = 0; again < 4; again++) {
    high = high.map(
      (h, k) => (high[track.wrap(k - 1)] + 2 * h + high[track.wrap(k + 1)]) / 4,
    );
  }
  const far = Math.round(over / step);
  // How much less steeply it goes up after a place than before it.
  const turn = high.map(
    (h, k) =>
      (2 * h - high[track.wrap(k - far)] - high[track.wrap(k + far)]) /
      (far * step),
  );
  const out: Array<number> = [];
  for (let k = 0; k < n; k++) {
    let top = turn[k] > falls;
    for (let m = -far; top && m <= far; m++) {
      top = turn[track.wrap(k + m)] <= turn[k];
    }
    if (top) {
      out.push(k * step);
    }
  }
  return out;
}

/** Those, put into words. */
export function callsOf(track: Track, streets: Streets): Array<Call> {
  const corners = cornersOf(track, streets);
  const calls: Array<Call> = [];
  for (let k = 0; k < corners.length;) {
    const some = [corners[k]];
    let gap = Infinity;
    for (k++; k < corners.length; k++) {
      gap = corners[k].from - corners[k - 1].to;
      if (gap >= N.into || some.length === N.breath) {
        break;
      }
      some.push(corners[k]);
    }
    if (k >= corners.length) {
      gap = track.long - some[some.length - 1].to;
    }
    const next: Phrase = gap < N.into ? "into" : distance(gap);
    calls.push({
      from: some[0].from,
      corners: some,
      says: some.map((c, m) => [
        ...wordsFor(c),
        ...(m < some.length - 1 ? (["into"] as const) : []),
      ]),
      after:
        k < corners.length
          ? [next]
          : gap < N.into
            ? ["finish"]
            : [next, "finish"],
    });
  }
  return calls;
}

function wordsFor(c: Corner): Array<Phrase> {
  const words: Array<Phrase> = [`${c.side}-${c.kind}`];
  if (c.long) {
    words.push("long");
  }
  if (c.crest) {
    words.push("over-crest");
  }
  if (c.then) {
    words.push(c.then === "opens" ? "opens" : `tightens-${c.then}`);
  }
  return words;
}

const FAR = [
  ...[30, 40, 50, 60, 80, 100, 120, 150],
  ...[200, 250, 300, 400, 500],
] as const;

function distance(metres: number): Phrase {
  const near = FAR.reduce((a, b) =>
    Math.abs(b - metres) < Math.abs(a - metres) ? b : a,
  );
  return `${near}`;
}
