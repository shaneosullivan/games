import {PUB} from "../config";

// What is in the glass, and what it is worth. Everything here is in glasses
// full: 1 is up to the brim. There is no picture of it in here, so it can be
// tried by itself.

export type Brand = keyof typeof PUB.pour.taps;
export type Stage = "pour" | "settle" | "top" | "done";

const clamp = (n: number, a = 0, b = 1): number => Math.min(b, Math.max(a, n));
const DEGREES = 180 / Math.PI;
const smooth = (v: number, a: number, b: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** How far up a glass this tall it is this wide to the inside. */
export function inside(brand: Brand, y: number): number {
  return outside(brand, y) - PUB.glass.wall;
}

export function outside(brand: Brand, y: number): number {
  const rows = PUB.glass[brand];
  for (let k = 1; k < rows.length; k++) {
    const [y1, r1] = rows[k];
    if (y <= y1 || k === rows.length - 1) {
      const [y0, r0] = rows[k - 1];
      const t = clamp((y - y0) / (y1 - y0));
      // Eased, so that there is no corner where two of them meet.
      const before = rows[Math.max(0, k - 2)];
      const after = rows[Math.min(rows.length - 1, k + 1)];
      const m0 = ((r1 - before[1]) / (y1 - before[0])) * (y1 - y0);
      const m1 = ((after[1] - r0) / (after[0] - y0)) * (y1 - y0);
      const t2 = t * t;
      const t3 = t2 * t;
      return (
        (2 * t3 - 3 * t2 + 1) * r0 +
        (t3 - 2 * t2 + t) * m0 +
        (3 * t2 - 2 * t3) * r1 +
        (t3 - t2) * m1
      );
    }
  }
  return rows[0][1];
}

/** Where the top of so much stout comes to in a glass leaning so far over. It
 *  is worked out from places scattered evenly through the inside of the glass:
 *  that many of them are under it. */
export class Levels {
  private readonly y: Float32Array;
  private readonly z: Float32Array;
  private readonly up: Float32Array;
  private readonly rim: number;
  lip = 0;

  constructor(brand: Brand, many = 1800) {
    const {tall, base} = PUB.glass;
    const y: Array<number> = [];
    const z: Array<number> = [];
    const most = 0.044;
    for (let k = 0; y.length < many && k < many * 8; k++) {
      // Not at random, or it would come out in clumps.
      const a = (0.5 + k * 0.8191725134) % 1;
      const b = (0.5 + k * 0.6710436067) % 1;
      const c = (0.5 + k * 0.5497004779) % 1;
      const h = base + a * (tall - base);
      const [p, q] = [(b * 2 - 1) * most, (c * 2 - 1) * most];
      if (Math.hypot(p, q) < inside(brand, h)) {
        y.push(h);
        z.push(q);
      }
    }
    this.y = new Float32Array(y);
    this.z = new Float32Array(z);
    this.up = new Float32Array(y.length);
    this.rim = inside(brand, tall);
  }

  /** With the top of it lying at this much of an angle to the glass, radians:
   *  how far that leans away from whoever has it, and any swing there is in the
   *  stout besides. Heights are square to the top of it, from the middle of the
   *  foot of the glass. */
  lean(tilt: number): void {
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    const {y, z, up} = this;
    for (let k = 0; k < up.length; k++) {
      up[k] = y[k] * c + z[k] * s;
    }
    up.sort();
    this.lip = PUB.glass.tall * c - this.rim * Math.abs(s);
  }

  at(full: number): number {
    const {up} = this;
    const k = clamp(full) * (up.length - 1);
    const low = Math.floor(k);
    const high = Math.min(up.length - 1, low + 1);
    return up[low] + (up[high] - up[low]) * (k - low);
  }

  /** How much it can have in it before it comes over the lip. */
  get holds(): number {
    const {up, lip} = this;
    let [a, b] = [0, up.length];
    while (a < b) {
      const m = (a + b) >> 1;
      if (up[m] < lip) {
        a = m + 1;
      } else {
        b = m;
      }
    }
    return a / up.length;
  }
}

/** How much comes out of a tap pulled this far, from 0 to 1. */
export function flowOf(pull: number): number {
  const [from, to] = PUB.stout.opens;
  const t = clamp((pull - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** How the top of it swings when the glass is moved. */
export class Slosh {
  /** How far off level it is, radians: more than nothing is up at the side of
   *  whoever has it. */
  angle = 0;
  private speed = 0;
  private was = 0;
  private went = 0;
  private leant = 0;

  /** `at` is how far back the middle of the stout is, metres, and `lean` how far
   *  over the glass, radians. */
  step(
    dt: number,
    at: number,
    lean: number,
    head: number,
    some: boolean,
  ): void {
    if (dt <= 0) {
      return;
    }
    const {fast, calms, head: stills, drags, most} = PUB.slosh;
    const going = (at - this.was) / dt;
    const turning = (lean - this.leant) / dt;
    const push = clamp((going - this.went) / dt, -25, 25);
    this.was = at;
    this.went = going;
    this.leant = lean;
    if (!some) {
      this.angle = this.speed = 0;
      return;
    }
    const damp = 2 * fast * (calms + stills * clamp(head / 0.09));
    // In small steps, or on a slow device it would swing itself over.
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    for (let k = 0; k < steps; k++) {
      this.speed +=
        (fast * fast * (-this.angle - push / 9.8) -
          damp * (this.speed - drags * turning)) *
        h;
      this.angle += this.speed * h;
    }
    if (Math.abs(this.angle) > most) {
      this.angle = Math.sign(this.angle) * most;
      this.speed *= 0.4;
    }
  }

  /** How much it is going about, from 0 to 1. */
  get lively(): number {
    return clamp(Math.abs(this.angle) * 2 + Math.abs(this.speed) * 0.1);
  }
}

export interface Mark {
  id: keyof typeof PUB.marks;
  /** Less than nothing, if a lot was spilt. */
  got: number;
  out: number;
  /** What went wrong and the reason that it matters, if anything did. */
  why: string | null;
}
/** How it is written, and how much of its bar is filled in. Marks taken away
 *  fill it up again, in red. */
export function shown({got, out}: Mark): {words: string; part: number} {
  return got < 0
    ? {words: `−${-got}`, part: Math.min(1, got / PUB.marks.spill.worst)}
    : {words: `${got}/${out}`, part: got / out};
}

export interface Score {
  marks: ReadonlyArray<Mark>;
  /** Out of ten, to one place. */
  total: number;
}

export const NAMES: Record<Brand, string> = {
  murphys: "Murphy's",
  guinness: "Guinness",
};

export const MARKS: Record<Mark["id"], string> = {
  tilt: "Glass held at 45°",
  first: "First pour to 80%",
  settle: "Let it settle",
  full: "Filled to the top",
  head: "Depth of the head",
  even: "Smooth, even head",
  spill: "Nothing spilt",
};

const VERDICTS: ReadonlyArray<readonly [number, string]> = [
  [9.5, "The perfect pint!"],
  [8, "A grand pint!"],
  [6, "Not a bad pint at all"],
  [4, "It will do"],
  [0, "Have another go at that"],
];

export const verdictOf = (total: number): string =>
  VERDICTS.find(([least]) => total >= least)?.[1] ?? "";

type Band = readonly [number, number, number, number];
const band = (v: number, [a, b, c, d]: Band): number =>
  v < b ? clamp((v - a) / (b - a)) : clamp((d - v) / (d - c));

/** What is said about each mark that was lost. The science is of small bubbles
 *  of nitrogen: a pour that churns knocks gas out of the stout and folds in air,
 *  gas leaks out of small bubbles into bigger ones, and until they have all come
 *  up there is no head to pour on to. */
const WHY = {
  upright:
    "Falling straight in, it churns. That shakes gas out as froth and folds in air. Down a sloping side it slides in quietly.",
  flat: "Tipped too far over, it lands hard and churns. At 45° it slides down the side.",
  early:
    "It was stopped early, so there was more to add later, and that stirs up the head.",
  late: "It was too full to top up, and topping up is what lifts the head into a dome.",
  hurried:
    "It was topped up with bubbles still on their way. They need to rise and pack into a firm head first.",
  short: "There was room for more.",
  brimming: "It was filled past the brim.",
  thick:
    "Too much gas was shaken out of the stout, so there is more froth and less to drink.",
  thin: "Hardly any gas came out of the stout, so there is not enough to make a head.",
  uneven:
    "Air folded in makes big bubbles among the small ones. Gas leaks from the small into the big, so the head turns lumpy.",
  spilt:
    "Some of it was spilt. That is good stout wasted, and it costs you a lot of marks.",
} as const;

export class Stout {
  /** What there is of the stout itself, of the bubbles still down in it, and of
   *  the head. */
  beer = 0;
  gas = 0;
  head = 0;
  /** How much of the froth is of big bubbles, from 0 to 1: air that was folded in
   *  by churning, or by pouring on to a head that had not set. */
  coarse = 0;
  stage: Stage = "pour";
  /** What ended up anywhere but in the glass. */
  spilt = 0;
  /** Seconds since the tap was shut. */
  still = 0;
  private leant = 0;
  private counted = 0;
  private first = 0;
  private rested = 0;
  private stood = 0;

  get full(): number {
    return this.beer + this.gas + this.head;
  }

  /** How brown it is with bubbles, from 0 to 1. */
  get cloud(): number {
    const {cloudy} = PUB.stout;
    return clamp(this.gas / (cloudy * Math.max(0.25, this.beer)) / 1.1);
  }

  get settled(): boolean {
    return this.cloud < PUB.stout.settled;
  }

  /**
   * `into` is what is going in the glass, glasses a second, and `past` what is
   * missing it; `holds` is how much there is room for with the glass as it is.
   * What comes back is how much went over the lip.
   */
  step(
    dt: number,
    into: number,
    past: number,
    tilt: number,
    holds: number,
  ): number {
    const S = PUB.stout;
    const before = this.full;
    const turned = tilt * DEGREES;
    if (into > 0) {
      const [best, off, hard] = S.froth;
      const away = clamp((Math.abs(turned - 45) - 9) / 36);
      const fast = clamp(into / S.flow);
      // A drop at a time on to what is there already hardly froths at all.
      const froth =
        best +
        off * away * fast * (1 - 0.55 * clamp(before)) +
        hard * away * fast * fast;
      // Topped up too soon, what is still on its way up is stirred in with it.
      const soon = this.stage === "pour" ? 0 : 0.8 * this.cloud;
      // Even set, a head is broken up by stout coming down hard on it.
      const rush = this.stage === "pour" ? 0 : 0.55 * smooth(fast, 0.55, 1);
      const churned = Math.min(
        1,
        (this.stage === "pour" ? away * (0.3 + 0.7 * fast) : 0) + soon + rush,
      );
      const fresh = into * dt * froth;
      const froths = this.gas + this.head + fresh;
      this.coarse +=
        (churned - this.coarse) * Math.min(1, (fresh * 1.6) / froths);
      this.beer += into * dt * (1 - froth);
      this.gas += into * dt * froth;
      this.still = 0;
      if (before < 0.65) {
        this.leant += turned * into * dt;
        this.counted += into * dt;
      }
      if (this.stage === "settle") {
        // They have started again.
        this.rested = clamp(1 - (this.cloud - S.settled) / 0.6);
        this.stage = "top";
      }
    } else {
      this.still += dt;
    }
    this.spilt += past * dt;

    const up = this.gas * (1 - Math.exp(-dt / S.settles));
    this.gas -= up;
    this.head += up;
    if (this.still > S.longest && this.gas > 0) {
      this.head += this.gas;
      this.gas = 0;
    }
    const gone = Math.min(this.head, this.head * S.fades * dt);
    this.head -= gone;
    this.beer += gone * 0.4;

    // Over the lip with what there is no room for: whatever is on top of it.
    const room = holds + S.clings * holds * Math.sin(tilt);
    const upright = Math.cos(tilt) > 0.985 ? 0.03 : 0;
    let over = Math.max(0, this.full - room - upright);
    over = Math.min(over, Math.max(over * dt * 9, 0.02 * dt));
    if (over > 0) {
      this.spilt += over;
      const froth = Math.min(this.head, over * 0.8);
      this.head -= froth;
      const left = over - froth;
      const all = Math.max(1e-6, this.beer + this.gas);
      const share = Math.min(1, left / all);
      this.beer -= this.beer * share;
      this.gas -= this.gas * share;
    }

    const level = turned < 14;
    if (
      this.stage === "pour" &&
      this.still > 0.35 &&
      level &&
      before > S.leaves
    ) {
      this.stage = "settle";
      this.first = before;
    }
    const topped = this.stage === "top" || this.stage === "settle";
    const brim = topped && this.full > 0.93 && level;
    this.stood = brim && this.still > 0 && this.settled ? this.stood + dt : 0;
    if (this.stood > 0.8) {
      this.stage = "done";
    }
    return over;
  }

  /** They say that it will do. */
  serve(): void {
    this.stage = "done";
  }

  score(headMetres: number): Score {
    const M = PUB.marks;
    if (this.stage === "done" && this.first === 0) {
      this.first = this.full;
    }
    const tilt = this.counted > 0 ? this.leant / this.counted : 0;
    const got: Record<Mark["id"], number> = {
      tilt: band(tilt, M.tilt.band),
      first: band(this.first, M.first.band),
      settle: this.rested,
      full: band(this.full, M.full.band),
      head: band(headMetres, M.head.band),
      even: 1 - smooth(this.coarse, ...M.even.coarse),
      spill:
        1 -
        clamp((this.spilt - M.spill.drip) / M.spill.most) *
          (1 - M.spill.worst / M.spill.out),
    };
    const why: Record<Mark["id"], string> = {
      tilt: tilt < 45 ? WHY.upright : WHY.flat,
      first: this.first < 0.8 ? WHY.early : WHY.late,
      settle: WHY.hurried,
      full: this.full < 1 ? WHY.short : WHY.brimming,
      head: headMetres > 0.015 ? WHY.thick : WHY.thin,
      even: WHY.uneven,
      spill: WHY.spilt,
    };
    const marks = (Object.keys(M) as Array<Mark["id"]>).map(id => ({
      id,
      got: Math.round(got[id] * M[id].out),
      out: M[id].out,
      why: got[id] < 0.8 ? why[id] : null,
    }));
    const total = Math.max(0, marks.reduce((sum, m) => sum + m.got, 0) / 10);
    return {marks, total};
  }
}
