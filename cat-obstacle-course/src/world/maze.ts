/**
 * The plan of the maze: where the lanes are, and which of them join up.
 *
 * Only half of it is written down. The other half is the same the other way
 * round, as it was in the arcades. Rows are counted from the way in, columns
 * from the left; every place where lanes meet has at least two ways out, since
 * a dead end with something behind you is no fun at all.
 */
export const COLS = 7;
export const ROWS = 11;
/** From the middle of one lane to the middle of the next, and how thick what
 *  stands between them is. */
export const PITCH = 2;
export const HEDGE = 0.7;
/** The middle column, which the two halves share. */
const MIDDLE = 3;

/** Is there a way across from column 0 to 1, 1 to 2, and 2 to 3? */
const ACROSS = [
  "111",
  "101",
  "111",
  "011",
  "111",
  "100",
  "111",
  "101",
  "111",
  "011",
  "111",
];
/** And from each row to the next one up, in columns 0 to 3? */
const UP = [
  "1010",
  "0101",
  "1010",
  "1100",
  "0100",
  "0100",
  "1010",
  "0101",
  "1010",
  "1100",
];

/** The pen that they all live in, and the row of it: that is also the row with
 *  the tunnel, out at one side of the room and in at the other. */
export const PEN = {row: 5, from: 2, to: 4, door: MIDDLE} as const;
/** The column with the way in at the bottom, and the way out at the top. */
export const GAP = 2;

/** On, left, back and right: the order they are thought of in, when two ways
 *  are as good as each other. It was the same order in the arcades. */
export const WAYS = [
  {c: 0, r: 1},
  {c: -1, r: 0},
  {c: 0, r: -1},
  {c: 1, r: 0},
] as const;
export type Way = 0 | 1 | 2 | 3;
export const back = (way: Way): Way => ((way + 2) % 4) as Way;

export const laneX = (c: number): number => (c - MIDDLE) * PITCH;

const inPen = (c: number, r: number): boolean =>
  r === PEN.row && c >= PEN.from && c <= PEN.to;

const half = (c: number): number => (c > MIDDLE ? 2 * MIDDLE - c : c);

function joins(c: number, r: number): boolean {
  // Across from c to c + 1; the far half is the near half in a mirror.
  const from = c >= MIDDLE ? 2 * MIDDLE - 1 - c : c;
  return ACROSS[r][from] === "1";
}

/** Can anybody go that way from here? */
export function open(c: number, r: number, way: Way): boolean {
  if (inPen(c, r)) {
    return false;
  }
  switch (way) {
    case 0:
      return r < ROWS - 1 && UP[r][half(c)] === "1";
    case 2:
      return r > 0 && UP[r - 1][half(c)] === "1";
    case 1:
      return c === 0 ? r === PEN.row : joins(c - 1, r);
    default:
      return c === COLS - 1 ? r === PEN.row : joins(c, r);
  }
}

/** Where that comes out: round the back, from either end of the tunnel. */
export function next(c: number, r: number, way: Way): [number, number] {
  return [(c + WAYS[way].c + COLS) % COLS, r + WAYS[way].r];
}

/** Every place that lanes meet or turn. */
export const PLACES: ReadonlyArray<readonly [number, number]> = Array.from(
  {length: COLS * ROWS},
  (_, i) => [i % COLS, Math.floor(i / COLS)] as const,
).filter(([c, r]) => !inPen(c, r));

/** A stretch of hedge, in lanes: from one corner post to another. */
export interface Hedge {
  /** Which it runs along. */
  across: boolean;
  /** The line it is on, and where on it: posts are half way between lanes. */
  line: number;
  from: number;
  to: number;
}

/** What stands between the lanes, in as few pieces as will do. */
export function hedges(): Array<Hedge> {
  const all: Array<Hedge> = [];
  const run = (
    across: boolean,
    line: number,
    count: number,
    stands: (at: number) => boolean,
  ): void => {
    let from = -1;
    for (let at = 0; at <= count; at++) {
      const here = at < count && stands(at);
      if (here && from < 0) {
        from = at;
      } else if (!here && from >= 0) {
        all.push({across, line, from, to: at});
        from = -1;
      }
    }
  };
  for (let line = 0; line <= ROWS; line++) {
    run(true, line, COLS, c => {
      if (line === 0 || line === ROWS) {
        return c !== GAP;
      }
      // The gate of the pen is a gate, and not a hedge.
      const gate = line === PEN.row + 1 && c === PEN.door;
      return !gate && !open(c, line - 1, 0) && !open(c, line, 2);
    });
  }
  for (let line = 0; line <= COLS; line++) {
    run(false, line, ROWS, r => {
      if (line === 0 || line === COLS) {
        return r !== PEN.row;
      }
      return !(inPen(line - 1, r) && inPen(line, r)) && !open(line, r, 1);
    });
  }
  return all;
}

/** Posts with nothing fixed to them, in the middle of a crossroads. */
export function pouffes(): Array<[number, number]> {
  const built = hedges();
  const found: Array<[number, number]> = [];
  for (let line = 1; line < ROWS; line++) {
    for (let i = 1; i < COLS; i++) {
      const held = built.some(h =>
        h.across
          ? h.line === line && h.from <= i && h.to >= i
          : h.line === i && h.from <= line && h.to >= line,
      );
      if (!held) {
        found.push([i, line]);
      }
    }
  }
  return found;
}
