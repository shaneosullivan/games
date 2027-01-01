import * as THREE from "three";
import {BIKES, RACING, RALLY, UNREFLECTED} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import type {Car, Kart} from "../kart/kart";
import type {Shapes} from "../world/mapData";
import type {Streets} from "../world/streets";
import {Course} from "./course";
import {GuideLine} from "./guideLine";
import {Racer, Rival, pace, rulesOf} from "./rival";
import {Time, keepTime, keptTimes} from "./times";
import {Mark, Track} from "./track";

// A race in the go-kart, or a lap of the same track against the clock.
//
// How far round they are only ever changes by as much as they have moved, and
// the track is fenced in, so there is no short way to the line: going back over
// it and forwards again is a little less than nothing and then nothing.

export type Contest = "race" | "trial";
export type RaceStage = "off" | "grid" | "run" | "home";

export interface RaceResult {
  contest: Contest;
  track: Track;
  /** The rally car it was in, or nothing for the kart. */
  car: Car | null;
  time: number;
  /** Where they came, from 1. */
  place: number;
  /** For a lap against the clock: the best there have been, and which of them
   *  this one is, or -1. */
  times: ReadonlyArray<Time>;
  kept: number;
}

export interface RaceEvents {
  /** 3, 2, 1 and then 0 to go. */
  count(n: number): void;
  finish(result: RaceResult): void;
  bump(hard: number): void;
}

/** A friend in the same race, by what was last heard of them. */
export interface Peer extends Racer {
  colour: number;
  /** Whether there is a kart there to run into, and where. */
  here: boolean;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  /** In how long they got home, seconds, or 0. */
  home: number;
}

/** What makes it the same race on more than one screen: see
 *  together/sharedRace.ts. */
export interface Shared {
  readonly n: number;
  /** When it starts, and what time it is, by the clock they all go by. */
  readonly at: number;
  now(): number;
  /** Which of the players this one is, for where they are on the grid. */
  readonly place: number;
  readonly colour: number;
  /** Everybody else, brought up to date by `refresh`. */
  readonly peers: ReadonlyArray<Peer>;
  refresh(): void;
  /** Where the others that nobody is playing are, if another screen is driving
   *  them; or null if this one is to. */
  led(): ReadonlyArray<Racer> | null;
  /** And where this one has them. */
  tell(rivals: ReadonlyArray<Racer>, dt: number): void;
  home(time: number): void;
}

/** How far round somebody is: 1 is all the way, and less than nothing is
 *  behind the line. */
export interface Standing {
  colour: number;
  share: number;
  own: boolean;
}

/** What they are in, as far as what there is to do in it goes. */
export type Ride = "kart" | "rally" | "bike";
export const rideOf = ({car, bike}: Kart): Ride =>
  car ? "rally" : bike ? "bike" : "kart";

/** The courses for that; and the one unless they pick another. */
export const coursesFor = (ride: Ride): ReadonlyArray<string> =>
  ride === "bike" ? BIKES.tracks : RACING.offered;
export const usualCourse = (ride: Ride): string =>
  ride === "bike" ? BIKES.tracks[0] : (ride === "rally" ? RALLY : RACING).usual;

export class KartRace {
  readonly group = new THREE.Group();
  stage: RaceStage = "off";
  contest: Contest = "race";
  /** Seconds since the start, and where they are, from 1. */
  time = 0;
  place = 1;
  /** The best lap there has been of it, or 0. */
  best = 0;
  /** They have been going the wrong way for a while. */
  lost = false;
  track: Track | null = null;
  private course: Course | null = null;
  /** The light through the corners, which is not for a bicycle. */
  private guide: GuideLine | null = null;
  private readonly guides = new Map<Track, GuideLine>();
  private fast: ReturnType<typeof pace> = new Float32Array(0);
  /** The others in karts, and the others on bicycles, once they are wanted. */
  private readonly others = new Map<Ride, Array<Rival>>();
  private racing: Array<Rival> = [];
  private readonly mark: Mark = {i: 0, on: 0, off: 0};
  /** The player, as the others see them. */
  private readonly me: Racer = {gone: 0, off: 0, v: 0};
  private readonly made = new Map<string, {track: Track; course: Course}>();
  private left = 0;
  private counted = 0;
  private wrong = 0;
  private stuck = 0;
  private from = 0;
  private side = 1;
  private home = 0;
  private finished = 0;
  /** With friends in it: what it is that they all have. */
  private shared: Shared | null = null;
  private clock = 0;

  constructor(
    /** What the player is in: the go-kart, or a rally car. */
    private kart: Kart,
    private readonly flyer: FlyCamera,
    private readonly roads: Shapes,
    private readonly streets: Streets,
    private readonly floor: (x: number, z: number, y: number) => number,
    private readonly tell: RaceEvents,
  ) {
    this.group.visible = false;
  }

  get on(): boolean {
    return this.stage !== "off";
  }

  /** Everybody to the line, of the course with this `id`. */
  start(
    contest: Contest,
    kart: Kart,
    course = usualCourse(rideOf(kart)),
    shared: Shared | null = null,
  ): void {
    this.stop();
    this.shared = shared;
    this.kart = kart;
    const {tracks} = RACING;
    const plan = tracks.find(({id}) => id === course) ?? tracks[0];
    // The bales are not the same for a car, so neither is the track.
    const rally = rideOf(kart) === "rally";
    const key = rally ? `${plan.id}.rally` : plan.id;
    let made = this.made.get(key);
    if (!made) {
      const track = new Track(
        plan,
        this.roads,
        this.streets,
        rally ? RALLY.shy : 0,
      );
      made = {track, course: new Course(track, this.streets)};
      this.made.set(key, made);
      this.group.add(made.course.group);
    }
    for (const {course} of this.made.values()) {
      course.group.visible = course === made.course;
    }
    const {track} = made;
    this.track = track;
    if (this.guide) {
      this.guide.group.visible = false;
    }
    this.guide = null;
    if (rideOf(kart) !== "bike") {
      this.guide =
        this.guides.get(track) ??
        new GuideLine(track, this.streets, this.floor);
      this.guides.set(track, this.guide);
      this.group.add(this.guide.group);
      this.guide.group.visible = true;
    }
    this.course = made.course;
    this.contest = contest;
    this.fast = pace(track, rulesOf(kart));
    this.group.visible = true;

    let rivals = this.others.get(rideOf(kart));
    if (contest === "race" && !rivals && kart.looks) {
      rivals = RACING.rivals.map(
        who => new Rival(who, kart, this.flyer.doing, this.floor),
      );
      rivals.forEach(r => this.group.add(r.group));
      this.others.set(rideOf(kart), rivals);
    }
    // Not worth drawing over again in the water: see UNREFLECTED.
    this.group.traverse(o => o.layers.set(UNREFLECTED));
    // With friends, only as many as there is still room for.
    const players = 1 + (shared?.peers.length ?? 0);
    this.racing =
      contest === "race"
        ? (rivals ?? []).slice(0, RACING.rivals.length + 1 - players)
        : [];
    for (const r of [...this.others.values()].flat()) {
      r.group.visible = this.racing.includes(r);
    }

    // The player is at the back, with everybody to be seen in front of them.
    const {from, apart, aside} = RACING.grid;
    const slot = (k: number): [number, number] => [
      -(from + k * apart),
      (k % 2 ? -1 : 1) * aside,
    ];
    this.racing.forEach((r, k) => r.place(track, ...slot(k)));
    const [gone, off] = this.racing.length
      ? slot(this.racing.length + (shared?.place ?? 0))
      : shared
        ? slot(shared.place)
        : [-from, 0];
    this.putAt(gone, off);
    this.me.gone = gone;
    this.stage = "grid";
    this.kart.robot = {turn: 0, pedals: 0, lever: true};
    this.kart.fence = (x, z) => track.fence(this.mark, x, z);
    if (shared) {
      this.clock = shared.now();
      // So that "Go!" is when it is for everybody.
      this.left = shared.at - this.clock - RACING.count * 3;
    } else {
      this.left = RACING.count * 1.6;
    }
    this.counted = 4;
    this.time = this.wrong = this.stuck = this.home = this.finished = 0;
    this.lost = false;
    this.best = keptTimes(this.keptAs(plan.id))[0]?.time ?? 0;
    this.rank();
  }

  /** What times are kept under: each car has its own, and the bicycles. */
  private keptAs(track: string): string {
    const {car, bike} = this.kart;
    const id = car?.id ?? (bike && BIKES.id);
    return id ? `${track}.${id}` : track;
  }

  /** The kart, on the track so far from the line. */
  private putAt(gone: number, off: number): void {
    const {track, mark} = this;
    if (track) {
      const {x, z, yaw, i} = track.at(gone, off);
      this.flyer.restart(x, this.floor(x, z, 1000), z, yaw);
      Object.assign(mark, {i, on: 0});
      track.follow(mark, x, z);
      this.from = gone;
      this.stuck = 0;
    }
  }

  /** Where they are in a race with friends, for the friends. */
  get sharing(): {n: number; gone: number; off: number} | null {
    const {shared, me} = this;
    return shared && this.on ? {n: shared.n, gone: me.gone, off: me.off} : null;
  }

  /** Everything put away again. */
  stop(): void {
    this.stage = "off";
    this.shared = null;
    this.kart.robot = this.kart.fence = null;
    this.group.visible = false;
    this.lost = false;
  }

  /** The headlights of everybody else. */
  get lamps(): Array<THREE.Object3D> {
    return this.on ? this.racing.flatMap(r => r.lamps ?? []) : [];
  }

  /** How far from the line the player is, and how fast they go round. */
  get going(): {gone: number; v: number} {
    return this.me;
  }

  /** Who is where, for the line across the top. */
  get standings(): Array<Standing> {
    const long = this.track?.long ?? 1;
    const share = (gone: number): number => gone / long;
    return [
      ...this.racing.map(r => ({
        colour: r.who.paint,
        share: share(r.gone),
        own: false,
      })),
      ...(this.shared?.peers ?? []).map(({colour, gone}) => ({
        colour,
        share: share(gone),
        own: false,
      })),
      {
        colour: this.shared?.colour ?? RACING.own,
        share: share(this.me.gone),
        own: true,
      },
    ];
  }

  private rank(): void {
    const {racing, shared, me} = this;
    const ahead = [...racing, ...(shared?.peers ?? [])];
    this.place = 1 + ahead.filter(r => r.gone > me.gone).length;
  }

  /** Once they are home. It may be a moment before there is word of somebody who
   *  was there just before them. */
  private rankHome(track: Track): void {
    const {racing, shared, time} = this;
    if (shared) {
      const before = (home: number): boolean => home > 0 && home < time;
      this.place =
        1 +
        racing.filter(r => before(r.time)).length +
        shared.peers.filter(p =>
          p.home ? before(p.home) : this.home === 0 && p.gone >= track.long,
        ).length;
    }
  }

  update(eye: THREE.Vector3, dt: number): void {
    const {track, course, stage} = this;
    if (stage === "off" || !track || !course) {
      return;
    }
    course.update(eye);
    const {shared} = this;
    shared?.refresh();
    // By the clock that they all have: a screen that was slow for a moment would
    // be that much behind the others from then on.
    const now = shared?.now() ?? 0;
    const passed = shared ? now - this.clock : dt;
    this.clock = now;
    if (stage === "grid") {
      this.left -= passed;
      if (this.left <= 0) {
        this.left += RACING.count;
        this.counted--;
        this.tell.count(this.counted);
        if (this.counted === 0) {
          this.stage = "run";
          this.kart.robot = null;
        }
      }
    } else {
      // It stops at the line, whoever is still to come.
      this.time = shared
        ? stage === "run"
          ? Math.max(0, now - shared.at)
          : this.time
        : this.time + (stage === "run" ? dt : 0);
      this.keepUp(track, dt);
    }
    this.guide?.update(this.me.gone, this.me.v, this.stage !== "home", dt);
    if (stage !== "grid") {
      this.drive(track, eye, dt);
    } else {
      this.racing.forEach(r => r.seen(eye));
    }
  }

  /** Where the player has got to. */
  private keepUp(track: Track, dt: number): void {
    const {mark, me, kart} = this;
    const {body} = kart;
    me.gone += track.follow(mark, body.x, body.z);
    me.off = mark.off;
    const {i} = mark;
    me.v = body.vx * track.dx[i] + body.vz * track.dz[i];
    if (this.stage === "home") {
      this.rankHome(track);
      this.skid(dt);
      return;
    }
    this.rank();
    // Once told, they are told until they are going the right way, and not only
    // until they stop to look round.
    if (me.v < -2) {
      this.wrong += dt;
    } else if (me.v > 1 || !this.lost) {
      this.wrong = 0;
    }
    this.lost = this.wrong > RACING.wrong;
    // Off it altogether, or held by something with a foot down: back on.
    const {far, hand} = track.spare(mark);
    const {off, tries} = RACING.rescue;
    const {turn} = RACING.glance;
    const near = RACING.glance.near + kart.spec.bumpers.wide;
    if (far < near) {
      const way = Math.atan2(-track.dx[i], -track.dz[i]) - body.yaw;
      const round = Math.atan2(Math.sin(way), Math.cos(way));
      // Pointing back the way they came, they are turning round.
      if (round * hand < 0 && Math.abs(round) < 1.7) {
        body.yaw += round * (1 - Math.exp(-turn * dt));
      }
    }
    if (Math.abs(me.gone - this.from) > 1.5) {
      this.from = me.gone;
      this.stuck = 0;
    } else if (body.gas !== 0 || body.braking > 0) {
      this.stuck += dt;
    }
    if (-far > off || this.stuck > tries) {
      // The middle of what road there is.
      this.putAt(me.gone, (track.room[0][i] - track.room[1][i]) / 2);
      this.wrong = 0;
    }
    if (me.gone >= track.long) {
      this.over(track);
    }
  }

  private over(track: Track): void {
    this.stage = "home";
    this.lost = false;
    this.home = 0;
    this.side = this.mark.off > 0 ? -1 : 1;
    this.shared?.home(this.time);
    this.rankHome(track);
    const {contest, time, place} = this;
    const {times, place: kept} =
      contest === "trial"
        ? keepTime(this.keptAs(track.plan.id), time)
        : {times: [], place: -1};
    const {car} = this.kart;
    this.tell.finish({contest, track, car, time, place, times, kept});
  }

  /** Over the line with the back end coming round, until it has stopped. */
  private skid(dt: number): void {
    const {kart} = this;
    const {turn, most} = RACING.home;
    this.home += dt;
    const {body} = kart;
    const still = Math.hypot(body.vx, body.vz) < 0.5;
    kart.robot = {
      turn: still ? 0 : turn * this.side,
      pedals: 0,
      lever: true,
    };
    if (this.home > most) {
      body.vx = body.vz = body.spin = 0;
    }
  }

  private drive(track: Track, eye: THREE.Vector3, dt: number): void {
    const {racing, me, fast} = this;
    const peers = this.shared?.peers ?? [];
    const all: ReadonlyArray<Racer> = [
      ...racing,
      ...peers.filter(p => p.here),
      me,
    ];
    const led = this.shared?.led() ?? null;
    // With friends, the pace is set by whoever of them is in front.
    const first = Math.max(me.gone, ...peers.map(p => (p.here ? p.gone : 0)));
    for (const p of peers) {
      if (p.here) {
        this.knock(p, null);
      }
    }
    for (const [k, r] of racing.entries()) {
      if (r.time === 0 && r.gone >= track.long) {
        r.time = this.time;
        r.parks = track.long + RACING.parks[this.finished++];
      }
      r.seen(eye);
      const to = led?.[k];
      if (to) {
        r.led(track, to, dt);
      } else {
        const ahead = this.stage === "home" ? 0 : r.gone - first;
        r.drive(track, fast, all, ahead, r.time ? r.parks : Infinity, dt);
      }
      if (r.group.visible) {
        this.knock(r.body, (x, z, deep, push) => {
          const {i} = this.mark;
          const {dx, dz} = track;
          const to = (x * dz[i] - z * dx[i]) * deep * 0.4;
          r.off = r.keep(track, r.off - to);
          r.v = Math.max(0, r.v - (x * dx[i] + z * dz[i]) * push);
        });
      }
    }
    if (!led) {
      this.shared?.tell(racing, dt);
    }
  }

  /** The two of them, running into each other. `other` is told which way and how
   *  hard it was pushed. A friend is not: on their own screen it is they who ran
   *  into this one. */
  private knock(
    b: {x: number; z: number; yaw: number; vx: number; vz: number},
    other: ((x: number, z: number, deep: number, push: number) => void) | null,
  ): void {
    const a = this.kart.body;
    const {radius, along, bounce} = rulesOf(this.kart).bumps;
    if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 5) {
      return;
    }
    let deep = 0;
    let nx = 0;
    let nz = 0;
    for (const p of [along, -along]) {
      for (const q of [along, -along]) {
        const x = a.x - Math.sin(a.yaw) * p - (b.x - Math.sin(b.yaw) * q);
        const z = a.z - Math.cos(a.yaw) * p - (b.z - Math.cos(b.yaw) * q);
        const far = Math.sqrt(x * x + z * z) || 1;
        if (radius * 2 - far > deep) {
          deep = radius * 2 - far;
          nx = x / far;
          nz = z / far;
        }
      }
    }
    if (deep === 0) {
      return;
    }
    a.x += nx * deep * 0.6;
    a.z += nz * deep * 0.6;
    const into = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    const push = into < 0 ? (-into * (1 + bounce)) / 2 : 0;
    other?.(nx, nz, deep, push);
    a.vx += nx * push;
    a.vz += nz * push;
    if (-into > 1.2) {
      this.tell.bump(-into * 0.6);
    }
  }
}
