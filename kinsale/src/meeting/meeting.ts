import * as THREE from "three";
import {MEETING, RACING} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import type {Shared} from "../racing/kartRace";
import {Time, keepTime, keptTimes} from "../racing/times";
import {lowWalls} from "../world/lowWalls";
import type {Streets} from "../world/streets";
import {Fences} from "./fences";
import {
  LAP,
  betweenRails,
  buildOval,
  insideRails,
  onCourse,
  onOval,
  overOval,
  toWorld,
} from "./oval";
import {Rider} from "./rider";

// What there is to do on a horse besides going wherever they like: a race of
// two laps against three others, and a round of the show jumping against the
// clock, with seconds added for every fence that comes down.

export type Sport = "jumping" | "racing";
export type MeetingStage = "off" | "grid" | "run" | "home";

export interface MeetingResult {
  sport: Sport;
  /** Seconds, with those for the fences in it. */
  time: number;
  place: number;
  /** How many fences came down. */
  downs: number;
  /** The best there have been, and which of them this is, or -1. */
  times: ReadonlyArray<Time>;
  kept: number;
}

export interface MeetingEvents {
  /** 3, 2, 1 and then 0 to go. */
  count(n: number): void;
  finish(result: MeetingResult): void;
  /** A fence has been jumped, or knocked down. */
  over(clear: boolean): void;
}

/** How far round somebody is, of 1, for the line across the top. */
export interface Runner {
  colour: number;
  share: number;
  own: boolean;
}

export class Meeting {
  readonly group = new THREE.Group();
  stage: MeetingStage = "off";
  sport: Sport = "jumping";
  time = 0;
  place = 1;
  best = 0;
  downs = 0;
  /** The next fence, from 0; and how many there are. */
  next = 0;
  readonly fences: Fences;
  /** Going the wrong way round for a while. */
  lost = false;
  private readonly everyone: Array<Rider> = [];
  /** Those of them who are in this one. */
  private riders: Array<Rider> = [];
  /** With friends in it: what it is that they all have. */
  private shared: Shared | null = null;
  private clock = 0;
  private readonly me = {gone: 0, off: 0, v: 0};
  private was = 0;
  private left = 0;
  private counted = 0;
  private wrong = 0;
  private home = 0;
  private finished = 0;

  constructor(
    streets: Streets,
    private readonly flyer: FlyCamera,
    private readonly floor: (x: number, z: number, y: number) => number,
    private readonly tell: MeetingEvents,
  ) {
    this.fences = new Fences(streets);
    this.group.add(buildOval(streets), this.fences.group);
    // It is not to be seen then, and nobody trips over what is not there.
    lowWalls.away = (x, z) => !flyer.riding && onCourse(x, z);
  }

  get on(): boolean {
    return this.stage !== "off";
  }

  get count(): number {
    return this.fences.count;
  }

  /** Where they are in a race with friends, for the friends. */
  get sharing(): {n: number; gone: number; off: number} | null {
    const {shared, me} = this;
    return shared && this.on ? {n: shared.n, gone: me.gone, off: me.off} : null;
  }

  /** Somebody on a horse, to the start. */
  start(sport: Sport, shared: Shared | null = null): void {
    this.stop();
    this.shared = shared;
    const {flyer, me} = this;
    this.sport = sport;
    this.stage = "grid";
    this.time = this.wrong = this.home = this.finished = this.downs = 0;
    this.next = 0;
    this.clock = shared?.now() ?? 0;
    // With friends, so that "Go!" is when it is for everybody.
    this.left = shared
      ? shared.at - this.clock - RACING.count * 3
      : RACING.count * 1.6;
    this.counted = 4;
    this.lost = false;
    this.fences.mend();
    if (sport === "racing") {
      const {rivals, gate, paces} = MEETING.race;
      if (this.everyone.length === 0) {
        for (const who of rivals) {
          const one = new Rider(who, flyer.doing, this.floor);
          this.everyone.push(one);
          this.group.add(one.group);
        }
      }
      // With friends, only as many as there is still room for.
      const friends = shared?.peers.length ?? 0;
      this.riders = this.everyone.slice(0, rivals.length - friends);
      this.riders.forEach((one, k) => {
        one.group.visible = true;
        one.place(-gate.back, gate.lanes[k]);
      });
      me.gone = -gate.back;
      me.off = gate.lanes[this.riders.length + (shared?.place ?? 0)];
      const {x, z, yaw} = onOval(me.gone, me.off);
      flyer.restart(x, this.floor(x, z, 1000), z, yaw);
      this.was = overOval(x, z).s;
      flyer.paces = paces;
      flyer.rails = betweenRails;
      this.best = 0;
    } else {
      const [u, v, turn] = MEETING.fences.start;
      const {x, z, yaw} = toWorld(u, v, (turn * Math.PI) / 180);
      flyer.restart(x, this.floor(x, z, 1000), z, yaw);
      flyer.paces = MEETING.fences.paces;
      flyer.rails = insideRails;
      this.fences.point(0);
      this.best = keptTimes(MEETING.fences.id)[0]?.time ?? 0;
    }
    flyer.hold = true;
    this.rank();
  }

  stop(): void {
    const {flyer} = this;
    if (this.on) {
      flyer.hold = false;
      flyer.paces = flyer.rails = null;
    }
    this.stage = "off";
    this.shared = null;
    this.lost = false;
    this.fences.point(-1);
    this.everyone.forEach(r => (r.group.visible = false));
  }

  get runners(): Array<Runner> {
    const all = LAP * MEETING.race.laps;
    return [
      ...this.riders.map(r => ({
        colour: r.who.colour,
        share: r.gone / all,
        own: false,
      })),
      ...(this.shared?.peers ?? []).map(({colour, gone}) => ({
        colour,
        share: gone / all,
        own: false,
      })),
      {
        colour: this.shared?.colour ?? RACING.own,
        share: this.me.gone / all,
        own: true,
      },
    ];
  }

  /** Which lap they are on, from 1. */
  get lap(): number {
    const {laps} = MEETING.race;
    return Math.min(laps, 1 + Math.max(0, Math.floor(this.me.gone / LAP)));
  }

  private rank(): void {
    const ahead = [...this.riders, ...(this.shared?.peers ?? [])];
    this.place = 1 + ahead.filter(r => r.gone > this.me.gone).length;
  }

  /** Once they are home, by each one's own time. It may be a moment before there
   *  is word of somebody who was there just before them. */
  private rankHome(all: number): void {
    const {riders, shared, time} = this;
    if (shared) {
      const before = (home: number): boolean => home > 0 && home < time;
      this.place =
        1 +
        riders.filter(r => before(r.time)).length +
        shared.peers.filter(p =>
          p.home ? before(p.home) : this.home === 0 && p.gone >= all,
        ).length;
    }
  }

  update(eye: THREE.Vector3, dt: number): void {
    const {flyer, stage} = this;
    const {middle} = MEETING.oval;
    const far = Math.hypot(eye.x - middle[0], eye.z - middle[1]);
    if (this.on && !flyer.riding) {
      this.stop();
    }
    // To anybody else it is only a field.
    this.group.visible = flyer.riding && (this.on || far < MEETING.seenFrom);
    if (!this.group.visible || dt === 0) {
      return;
    }
    const {shared} = this;
    shared?.refresh();
    // By the clock that they all have, as in racing/kartRace.ts.
    const now = shared?.now() ?? 0;
    const passed = shared ? now - this.clock : dt;
    this.clock = now;
    const {doing} = flyer;
    const fast = Math.hypot(doing.velocity.x, doing.velocity.z);
    const over = this.fences.update(doing.feet, fast, dt);
    if (over && over.k < this.count) {
      this.tell.over(over.clear);
    }
    if (stage === "grid") {
      this.left -= passed;
      if (this.left <= 0) {
        this.left += RACING.count;
        this.counted--;
        this.tell.count(this.counted);
        if (this.counted === 0) {
          this.stage = "run";
          flyer.hold = false;
        }
      }
      if (this.sport === "racing") {
        this.riders.forEach(r => r.ride([], 0, r.gone, dt));
      }
      return;
    }
    if (stage === "off") {
      return;
    }
    if (stage === "run") {
      this.time = shared ? Math.max(0, now - shared.at) : this.time + dt;
    }
    if (this.sport === "racing") {
      this.race(fast, dt);
    } else if (stage === "run" && over?.k === this.next && over.right) {
      this.downs += over.clear ? 0 : 1;
      this.next++;
      this.fences.point(this.next);
      if (this.next > this.count) {
        this.over();
      }
    }
    if (this.stage === "home") {
      // Pulled up, whatever they are doing with the stick.
      this.home += dt;
      flyer.hold = this.home > MEETING.pulls;
    }
  }

  private race(fast: number, dt: number): void {
    const {me, riders, flyer} = this;
    const {laps, bump, parks} = MEETING.race;
    const all = LAP * laps;
    const {feet} = flyer.doing;
    const {s, off} = overOval(feet.x, feet.z);
    let by = s - this.was;
    by -= Math.round(by / LAP) * LAP;
    this.was = s;
    me.gone += by;
    me.off = off;
    me.v = by < 0 ? 0 : fast;
    const peers = this.shared?.peers.filter(p => p.here) ?? [];
    const led = this.shared?.led() ?? null;
    // With friends, the pace is set by whoever of them is in front.
    const first = Math.max(me.gone, ...peers.map(p => p.gone));
    for (const [k, r] of riders.entries()) {
      if (r.time === 0 && r.gone >= all) {
        r.time = this.time;
        this.finished++;
      }
      const stop = r.time ? all + parks : Infinity;
      const ahead = this.stage === "home" ? 0 : r.gone - first;
      const to = led?.[k];
      if (to) {
        r.led(to, dt);
      } else {
        r.ride([...riders, ...peers, me], ahead, stop, dt);
      }
      // Two horses are not to be in the same place. The other one gives way,
      // or whoever is playing would be held up by it.
      const [dx, dz] = [r.at.x - feet.x, r.at.z - feet.z];
      const near = Math.hypot(dx, dz) || 1;
      if (near < bump) {
        const push = (bump - near) / near;
        r.shove(dx * push, dz * push);
      }
    }
    if (!led) {
      this.shared?.tell(riders, dt);
    }
    this.guide(dt);
    if (this.stage === "home") {
      this.rankHome(all);
      return;
    }
    this.rank();
    if (by < -0.02) {
      this.wrong += dt;
    } else if (by > 0.02) {
      this.wrong = 0;
    }
    this.lost = this.wrong > RACING.wrong;
    if (me.gone >= all) {
      this.over();
    }
  }

  /** Along a rail and not into it. */
  private guide(dt: number): void {
    const {flyer, me} = this;
    const {half, room} = MEETING.oval;
    if (me.v < 1 || Math.abs(me.off) < half - room - 0.15) {
      return;
    }
    const turn = onOval(me.gone, 0).yaw - flyer.yaw;
    const by = Math.atan2(Math.sin(turn), Math.cos(turn));
    // Coming off it by themselves, or going back the other way, they are not.
    if (by * me.off > 0 && Math.abs(by) < 1.7) {
      flyer.yaw += by * (1 - Math.exp(-MEETING.race.guided * dt));
    }
  }

  private over(): void {
    const {sport, downs} = this;
    this.stage = "home";
    if (sport === "racing") {
      this.shared?.home(this.time);
      this.rankHome(LAP * MEETING.race.laps);
    }
    const {place} = this;
    this.lost = false;
    this.fences.point(-1);
    const jumped = sport === "jumping";
    const time = this.time + (jumped ? downs * MEETING.fences.costs : 0);
    const {times, place: kept} = jumped
      ? keepTime(MEETING.fences.id, time)
      : {times: [], place: -1};
    this.tell.finish({sport, time, place, downs, times, kept});
  }
}
