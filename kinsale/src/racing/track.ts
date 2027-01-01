import {RACING} from "../config";
import {RoadGraph} from "../core/roadGraph";
import type {Fence} from "../kart/kart";
import {InTheWay, lowWalls} from "../world/lowWalls";
import type {Shapes} from "../world/mapData";
import {solids} from "../world/solids";
import type {Streets} from "../world/streets";

// A track round the streets of the town. All that is written down of one is a
// few places on the way; the roads between them are found, and then how much
// room there is on each side all the way round, and where there is nothing to
// stop a kart going off up a side road or into a field. That is where the
// barriers go: see course.ts.
//
// It is a loop, and the line is at the start of it. Left is more than nothing.

export type Plan = (typeof RACING.tracks)[number];

/** What is at the edge there. */
export const EDGE = {
  /** A house, a wall or a hedge. */
  wall: 0,
  /** Nothing, and nothing much beyond it. */
  open: 1,
  /** Another road. */
  mouth: 2,
} as const;

/** Where something is on it. */
export interface Mark {
  /** The point of it last passed. */
  i: number;
  /** Metres along from there, and how far to the left. */
  on: number;
  off: number;
}

export class Track {
  readonly count: number;
  /** All the way round, metres, and from one point to the next. */
  readonly long: number;
  readonly step: number;
  readonly x: Float32Array;
  readonly z: Float32Array;
  /** Which way it goes at each point. */
  readonly dx: Float32Array;
  readonly dz: Float32Array;
  /** How much it turns there, radians a metre. */
  readonly bend: Float32Array;
  /** The room to the left and the right of the middle, and what is there. */
  readonly room: readonly [Float32Array, Float32Array];
  readonly edge: readonly [Uint8Array, Uint8Array];
  /** The bales to be driven round: how far from the line each is, which side it
   *  comes out from, and whether it is the first of a row; and whether there is
   *  one at each point. */
  readonly bales: Array<{s: number; side: 0 | 1; first: boolean}> = [];
  readonly baled: Uint8Array;
  /** Where there are tyres right along the edge of the road, on each side. */
  readonly tight: readonly [Uint8Array, Uint8Array];
  private readonly out: Fence = {nx: 0, nz: 0, deep: 0};
  private readonly spot: Mark = {i: 0, on: 0, off: 0};

  constructor(
    readonly plan: Plan,
    roads: Shapes,
    streets: Streets,
    /** How much less far out the bales come than they do for a kart, metres. */
    private readonly shy = 0,
  ) {
    const line = rounded(wayRound(plan, roads));
    const n = line.length;
    this.count = n;
    this.x = Float32Array.from(line, p => p[0]);
    this.z = Float32Array.from(line, p => p[1]);
    this.dx = new Float32Array(n);
    this.dz = new Float32Array(n);
    this.bend = new Float32Array(n);
    let long = 0;
    for (let k = 0; k < n; k++) {
      const [ax, az] = line[(k + n - 1) % n];
      const [bx, bz] = line[(k + 1) % n];
      const far = Math.hypot(bx - ax, bz - az) || 1;
      this.dx[k] = (bx - ax) / far;
      this.dz[k] = (bz - az) / far;
      long += Math.hypot(bx - line[k][0], bz - line[k][1]);
    }
    this.long = long;
    this.step = long / n;
    for (let k = 0; k < n; k++) {
      const a = (k + n - 1) % n;
      const b = (k + 1) % n;
      const {dx, dz, step} = this;
      // Turning left, from north to west, is more than nothing.
      this.bend[k] = (dz[a] * dx[b] - dx[a] * dz[b]) / (2 * step);
    }
    this.room = [new Float32Array(n), new Float32Array(n)];
    this.edge = [new Uint8Array(n), new Uint8Array(n)];
    this.baled = new Uint8Array(n);
    this.tight = [this.tightOn(0), this.tightOn(1)];
    this.measure(streets);
    for (const [from, to] of plan.bales ?? []) {
      this.putBales(this.nearest(...from), this.nearest(...to));
    }
  }

  private nearest(x: number, z: number): number {
    let best = 0;
    let least = Infinity;
    for (let k = 0; k < this.count; k++) {
      const far = Math.hypot(this.x[k] - x, this.z[k] - z);
      if (far < least) {
        least = far;
        best = k;
      }
    }
    return best;
  }

  /** Bales along a straight. The room there is simply comes in round each. */
  private putBales(from: number, to: number): void {
    const {row, apart, gap, past, slope, flat, moves, leaves} = RACING.bales;
    const {step, room, edge, baled, bales} = this;
    const {short = 0} = this.plan;
    const long = this.wrap(to - from) * step;
    const reach = Math.ceil((slope + flat) / step);
    /** The least room there is on a side all the way by one, and before it. */
    const least = (k: number, side: 0 | 1): number => {
      let much = Infinity;
      for (let m = -2 * reach; m <= 2 * reach; m++) {
        much = Math.min(much, room[side][this.wrap(k + m)]);
      }
      return much;
    };
    const clear = (k: number, side: 0 | 1): boolean => {
      if (least(k, side === 0 ? 1 : 0) < leaves - short) {
        return false;
      }
      for (let m = -reach - 1; m <= reach + 1; m++) {
        const i = this.wrap(k + m);
        if (edge[0][i] === EDGE.mouth || edge[1][i] === EDGE.mouth) {
          return false;
        }
      }
      return true;
    };
    let side: 0 | 1 = 0;
    let first = true;
    for (let s = 0, nth = 0; s < long;) {
      let k = this.wrap(from + Math.round(s / step));
      for (let on = 0; on < moves && !clear(k, side); on += step) {
        k = this.wrap(k + 1);
        s += step;
      }
      if (!clear(k, side)) {
        // Too narrow for one all along there.
        s += apart;
        continue;
      }
      // Not so far out on a narrow road that a car could not get by.
      const tip =
        Math.min(past, least(k, side === 0 ? 1 : 0) - leaves) - this.shy;
      bales.push({s: k * step, side, first});
      first = false;
      for (let m = -reach; m <= reach; m++) {
        const i = this.wrap(k + m);
        const out = Math.min(
          1,
          Math.max(0, (slope + flat - Math.abs(m) * step) / slope),
        );
        if (out > 0) {
          // Only ever in: on the narrow side there may be less room already.
          room[side][i] += Math.min(0, -tip - room[side][i]) * out;
          baled[i] = 1;
          edge[side][i] = EDGE.open;
        }
      }
      side = side === 0 ? 1 : 0;
      nth++;
      first = nth % row === 0;
      s += first ? gap : apart;
    }
  }

  /** How far inside the nearer edge a place is, less than nothing being over
   *  it; and which edge that is, 1 for the left. */
  spare(mark: Mark): {far: number; hand: 1 | -1} {
    const {i, on, off} = mark;
    const left = this.roomAt(i, on, 0) - off;
    const right = this.roomAt(i, on, 1) + off;
    return left < right ? {far: left, hand: 1} : {far: right, hand: -1};
  }

  private tightOn(side: 0 | 1): Uint8Array {
    const tight = new Uint8Array(this.count);
    for (const one of this.plan.tight ?? []) {
      if (one.side === (side === 0 ? "left" : "right")) {
        const from = this.nearest(...one.from);
        const long = this.wrap(this.nearest(...one.to) - from);
        for (let k = 0; k <= long; k++) {
          tight[this.wrap(from + k)] = 1;
        }
      }
    }
    return tight;
  }

  /** How much room there is each side, and what is at the end of it. */
  private measure(streets: Streets): void {
    const {count: n, x, z, dx, dz} = this;
    const {look, middling, outside, near, narrowest, round} = RACING;
    const found: InTheWay = {share: 0, top: 0};
    for (const side of [0, 1] as const) {
      const hand = side === 0 ? 1 : -1;
      const kerb = new Float32Array(n);
      const wall = new Float32Array(n).fill(Infinity);
      for (let k = 0; k < n; k++) {
        const ox = dz[k] * hand;
        const oz = -dx[k] * hand;
        const y = streets.top(x[k], z[k]);
        kerb[k] = look;
        for (let o = 0.5; o <= look + 2; o += 0.5) {
          const px = x[k] + ox * o;
          const pz = z[k] + oz * o;
          if (
            kerb[k] === look &&
            o < look &&
            (streets.at(px, pz)?.d ?? 1) > 0
          ) {
            kerb[k] = o;
          }
          if (
            solids.topNear(px, pz, 0.2) > y + 0.6 ||
            lowWalls.crossed(
              px - ox * 0.5,
              pz - oz * 0.5,
              px,
              pz,
              y + 0.5,
              found,
            )
          ) {
            wall[k] = o;
            break;
          }
        }
      }
      // One that comes at the road end on is between two of those looks as
      // often as not, so along the road as well.
      const ends = new Float32Array(n).fill(Infinity);
      for (let k = 0; k < n; k++) {
        const j = this.wrap(k + 1);
        const above = Math.max(
          streets.top(x[k], z[k]),
          streets.top(x[j], z[j]),
        );
        for (let o = narrowest; o < Math.min(wall[k], look); o += 0.25) {
          if (
            lowWalls.crossed(
              x[k] + dz[k] * hand * o,
              z[k] - dx[k] * hand * o,
              x[j] + dz[j] * hand * o,
              z[j] - dx[j] * hand * o,
              above + 0.5,
              found,
            )
          ) {
            ends[k] = Math.min(ends[k], o);
            ends[j] = Math.min(ends[j], o);
            break;
          }
        }
      }
      const tight = this.tight[side];
      const half = (middling - 1) / 2;
      const room = this.room[side];
      const limits = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        const about = Array.from(
          {length: middling},
          (_, m) => kerb[(k + m - half + n) % n],
        ).sort((a, b) => a - b);
        const edge = Math.max(narrowest, about[half]);
        const close = tight[k] === 1;
        const limit = edge + (close ? RACING.tight.outside : outside);
        const walled = wall[k] <= limit + (close ? RACING.tight.near : near);
        this.edge[side][k] = walled
          ? EDGE.wall
          : kerb[k] > edge + 1.5 && !close
            ? EDGE.mouth
            : EDGE.open;
        limits[k] = walled ? wall[k] + 0.3 : limit;
      }
      // Eased, so that a row of barriers has no steps in it.
      for (let k = 0; k < n; k++) {
        const a = limits[(k + n - 1) % n];
        const b = limits[(k + 1) % n];
        room[k] =
          this.edge[side][k] === EDGE.wall
            ? limits[k]
            : (a + 2 * limits[k] + b) / 4;
      }
      // In round the end of each, and out again.
      const reach = Math.ceil(look / round / this.step);
      for (let k = 0; k < n; k++) {
        const tip = Math.max(narrowest, ends[k] - 0.25);
        if (tip < room[k]) {
          for (let m = -reach; m <= reach; m++) {
            const i = this.wrap(k + m);
            const most = tip + Math.max(0, Math.abs(m) - 1) * this.step * round;
            room[i] = Math.min(room[i], most);
          }
        }
      }
    }
  }

  /** The point so far along from another, round and round. */
  wrap(k: number): number {
    return ((k % this.count) + this.count) % this.count;
  }

  /** The most room there is to be had each side all the way from here to so many
   *  metres on. */
  through(i: number, metres: number): [number, number] {
    const [left, right] = this.room;
    const out: [number, number] = [left[i], right[i]];
    for (let k = 1; k <= metres / this.step; k++) {
      const m = this.wrap(i + k);
      out[0] = Math.min(out[0], left[m]);
      out[1] = Math.min(out[1], right[m]);
    }
    return out;
  }

  /** The place so many metres from the line and so far to the left. */
  at(s: number, off: number): {x: number; z: number; yaw: number; i: number} {
    const {step, x, z, dx, dz} = this;
    const f = s / step;
    const a = this.wrap(Math.floor(f));
    const b = this.wrap(a + 1);
    const t = f - Math.floor(f);
    const ux = dx[a] + (dx[b] - dx[a]) * t;
    const uz = dz[a] + (dz[b] - dz[a]) * t;
    const u = Math.hypot(ux, uz) || 1;
    return {
      x: x[a] + (x[b] - x[a]) * t + (uz / u) * off,
      z: z[a] + (z[b] - z[a]) * t - (ux / u) * off,
      yaw: Math.atan2(-ux, -uz),
      i: a,
    };
  }

  /** Finds where a spot is, near to where `mark` was, and says how many metres
   *  on from there it is. Only near it: the road comes back past itself. */
  follow(mark: Mark, x: number, z: number, reach = 8): number {
    const from = mark.i * this.step + mark.on;
    this.find(mark, x, z, reach, mark);
    let on = mark.i * this.step + mark.on - from;
    on -= this.long * Math.round(on / this.long);
    return on;
  }

  private find(
    near: Mark,
    x: number,
    z: number,
    reach: number,
    out: Mark,
  ): void {
    let best = Infinity;
    const middle = near.i;
    for (let k = -reach; k <= reach; k++) {
      const a = this.wrap(middle + k);
      const b = this.wrap(a + 1);
      const ex = this.x[b] - this.x[a];
      const ez = this.z[b] - this.z[a];
      const px = x - this.x[a];
      const pz = z - this.z[a];
      const long = ex * ex + ez * ez || 1;
      const t = Math.min(1, Math.max(0, (px * ex + pz * ez) / long));
      const rx = px - ex * t;
      const rz = pz - ez * t;
      const d = rx * rx + rz * rz;
      if (d < best) {
        best = d;
        out.i = a;
        out.on = t * this.step;
        out.off = Math.sqrt(d) * (px * ez - pz * ex >= 0 ? 1 : -1);
      }
    }
  }

  /** The room there is on one side at a place. */
  roomAt(i: number, on: number, side: 0 | 1): number {
    const r = this.room[side];
    const t = on / this.step;
    return r[i] + (r[this.wrap(i + 1)] - r[i]) * t;
  }

  /** Whether a spot is off it, and which way is back. */
  fence(near: Mark, x: number, z: number): Fence | null {
    const {spot, out} = this;
    this.find(near, x, z, 5, spot);
    const {i} = spot;
    const {far, hand} = this.spare(spot);
    if (far >= 0) {
      return null;
    }
    out.nx = -this.dz[i] * hand;
    out.nz = this.dx[i] * hand;
    out.deep = Math.min(-far, 0.6);
    if (this.baled[i]) {
      // Square on to the bales, which come out across the road.
      const edge = this.room[hand > 0 ? 0 : 1];
      const lean = (edge[this.wrap(i + 1)] - edge[i]) / this.step;
      const size = Math.hypot(1, lean);
      out.nx = (out.nx + this.dx[i] * lean) / size;
      out.nz = (out.nz + this.dz[i] * lean) / size;
      out.deep = Math.min(-far / size, 0.6);
    }
    return out;
  }
}

/** The roads from each place to the next, all round. */
function wayRound(plan: Plan, roads: Shapes): Array<[number, number]> {
  // Without the short cuts over the fields that people on foot have.
  const graph = new RoadGraph(roads, []);
  const line: Array<[number, number]> = [];
  let [x, z] = plan.via[0];
  const none = new Set<number>();
  for (let k = 1; k <= plan.via.length; k++) {
    const [tx, tz] = plan.via[k % plan.via.length];
    const way = graph.between({x, z}, {x: tx, z: tz}, none);
    if (!way) {
      throw new Error(`no road to ${tx}, ${tz} on ${plan.name}`);
    }
    for (const p of way.line) {
      const last = line[line.length - 1];
      if (!last || Math.hypot(p.x - last[0], p.z - last[1]) > 0.3) {
        line.push([p.x, p.z]);
      }
    }
    [x, z] = line[line.length - 1];
  }
  // A place a little way up a side road is gone up to and back from.
  for (let k = 1; k + 1 < line.length;) {
    const [a, b, c] = [line[k - 1], line[k], line[k + 1]];
    const [ux, uz, vx, vz] = [
      b[0] - a[0],
      b[1] - a[1],
      c[0] - b[0],
      c[1] - b[1],
    ];
    const size = Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1;
    if ((ux * vx + uz * vz) / size < -0.92) {
      line.splice(k, 1);
      k = Math.max(1, k - 1);
    } else {
      k++;
    }
  }
  return line;
}

/** The same, in even steps and with its corners taken off. */
function rounded(line: Array<[number, number]>): Array<[number, number]> {
  const even = (): Array<[number, number]> => {
    const at = [0];
    const n = line.length;
    for (let k = 0; k < n; k++) {
      const [a, b] = [line[k], line[(k + 1) % n]];
      at.push(at[k] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const count = Math.round(at[n] / RACING.step);
    let k = 0;
    return Array.from({length: count}, (_, m) => {
      const s = (m * at[n]) / count;
      while (at[k + 1] < s) {
        k++;
      }
      const t = (s - at[k]) / (at[k + 1] - at[k] || 1);
      const [a, b] = [line[k], line[(k + 1) % n]];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    });
  };
  line = even();
  for (let again = 0; again < RACING.rounds; again++) {
    const n = line.length;
    line = line.map(([x, z], k) => {
      const [a, b] = [line[(k + n - 1) % n], line[(k + 1) % n]];
      return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * z + b[1]) / 4];
    });
  }
  return even();
}
