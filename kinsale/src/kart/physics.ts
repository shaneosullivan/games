import {KART, RAMP} from "../config";
import type {BIKES} from "../config";

// How the go-kart goes. This knows nothing of the town or of what it looks
// like: it asks what is under each wheel, and works out where that takes it.
//
// Each tyre is pushed by how fast it is being dragged across the ground and
// not by any rule about drifting. It grips until it is asked for more than the
// weight on it allows, and then it slides; and what is spent on speeding up or
// slowing down is not there for cornering. So the tail comes out if the brake
// is stamped on in a bend, because a kart's back wheels are on one solid axle
// and most of the braking is there; and it is caught by steering into it.
//
// Forwards is a and left is b. Yaw is as the camera's: at nothing it faces
// north, and it goes up turning left.

export type Under = "road" | "grass" | "sand";

export interface Wheel {
  /** Where it is, from the middle of the kart. */
  readonly a: number;
  readonly b: number;
  readonly front: boolean;
  /** Set from outside: the height of the ground there, and what it is. */
  high: number;
  on: Under;
  /** How hard it is sliding, from 0 to 1. */
  scrub: number;
  /** The weight on it, newtons. */
  load: number;
}

/** All there is to know of a kart, or of a car: see KART and RALLY. */
export type Machine = typeof KART & {
  /** What it has if it has gears. Without, it only has KART.engine. */
  gearbox?: Gearbox;
  /** Where the driver's eyes are, if they can be looked out of. */
  eyes?: {high: number; back: number};
  /** What it has if it is a bicycle. */
  bike?: (typeof BIKES)["spec"]["bike"];
};

export interface Gearbox {
  /** How many times the engine goes round for each turn of the wheels, in
   *  each gear, and what all of that is times again. */
  ratios: ReadonlyArray<number>;
  last: number;
  /** What the engine pulls, newton metres, at so many turns a minute. */
  pulls: ReadonlyArray<readonly [number, number]>;
  /** Turns a minute: ticking over, where the clutch is let in, where it is
   *  time for the next gear and for the one before, and all that it will do. */
  idle: number;
  launch: number;
  up: number;
  down: number;
  limit: number;
  /** Seconds that a change takes, with nothing being pulled. */
  change: number;
  /** How much of that is at the front wheels, and how much of what the tyres
   *  can hold is ever asked of them by the engine. */
  front: number;
  bites: number;
  /** And how much less than that it is with the wheel hard over at speed. */
  eases: number;
  /** Seconds the turbo takes to blow, what there is without it, of 1, and the
   *  turns a minute from which there is any. */
  turbo?: {lag: number; least: number; from: number};
}

const wheel = (a: number, b: number): Wheel => ({
  a,
  b,
  front: a > 0,
  high: 0,
  on: "road",
  scrub: 0,
  load: 0,
});

const clamp = (v: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, v));

/** The lesser of two slopes, and neither if they go opposite ways. */
const gentler = (a: number, b = a): number =>
  a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b;

export class KartBody {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  /** Metres a second east and south, and up; and radians a second. */
  vx = 0;
  vz = 0;
  vy = 0;
  spin = 0;
  /** Nose up and left side up, radians. */
  pitch = 0;
  roll = 0;
  /** The angle of the front wheels, left being more than nothing; and of the
   *  left and the right one, as the inner one has the tighter circle. */
  lock = 0;
  readonly locks: [number, number] = [0, 0];
  /** How fast the back tyres go round, metres a second at the tread; and how
   *  far each axle has turned altogether, radians. */
  drive = 0;
  turnedFront = 0;
  turnedBack = 0;
  /** A bicycle: how far round the pedals are, and how far over to the left it
   *  leans, radians. The rest of this knows nothing of either. */
  cranks = 0;
  /** And how low over the bars they are, from 0 to 1. */
  tuck = 0.5;
  lean = 0;
  /** Set from outside: how high the ground is under the middle of it. */
  belly = -Infinity;
  /** And how the ground lies for a few metres round about, nose up and left
   *  side up. With its front wheels up on a kerb it is tipped as if on a steep
   *  hill, and is not on one: it would stop there, or roll back. */
  hill: readonly [number, number] | null = null;
  /** Set from outside: it is on something to be shot off the top of. */
  ramp = false;
  /** It has been on one, and has not yet settled on the level again. */
  ramped = false;
  /** All four are off the ground. */
  flying = false;
  /** How hard the engine is being asked to pull, from 0 to 1. */
  gas = 0;
  braking = 0;
  /** Set from outside: how fast the engine will take it, metres a second. */
  top: number;
  /** The handbrake is pulled; and how nearly straight ahead they steer. */
  lever = false;
  private straight = 0;
  /** 0 going slowly, up to 1 going fast: see KART.gentle. */
  private gentle = 0;
  /** How hard they are steering against the way that it is turning. */
  private catching = 0;
  readonly wheels: ReadonlyArray<Wheel>;
  /** With gears: which it is in, from 0; how fast the engine goes round, turns
   *  a minute; seconds left of changing; and how hard the turbo blows. */
  gear = 0;
  rpm = 0;
  changing = 0;
  boost = 0;
  /** How it was last being pushed, which is what moves the weight about. */
  private pushA = 0;
  private pushB = 0;
  private was = 0;
  private rate = 0;
  private slopeA = 0;
  private slopeB = 0;
  /** Seconds it has been asked to go back and has been too slow to brake. */
  private backing = 0;
  /** How far over the wheel is asked for; and how much more the tyres hold
   *  for it, as they do in a bend that is meant: 0 is no more. */
  private asked = 0;
  private bite = 0;
  /** Seconds since it last changed gear. */
  private since = 0;

  constructor(readonly spec: Machine = KART) {
    const {axles, track} = spec;
    this.top = spec.speeds.fast;
    this.wheels = [
      wheel(axles, track.front),
      wheel(axles, -track.front),
      wheel(-axles, track.back),
      wheel(-axles, -track.back),
    ];
  }

  /** Metres a second, forwards. */
  get speed(): number {
    return -this.vx * Math.sin(this.yaw) - this.vz * Math.cos(this.yaw);
  }

  /** Stood still somewhere, on whatever height its wheels have been given. */
  put(x: number, z: number, yaw: number): void {
    Object.assign(this, {x, z, yaw, vx: 0, vz: 0, vy: 0, spin: 0, drive: 0});
    Object.assign(this, {gear: 0, changing: 0, boost: 0});
    this.lie(0, true);
  }

  /**
   * Goes on by `dt`, which is to be short. `turn` is how far the wheel is
   * asked for, left being more than nothing, and `go` the pedals: up to 1 is
   * the engine, down to -1 the brake, and then backwards. `lever` is the
   * handbrake, which stops the back wheels dead.
   */
  step(
    turn: number,
    go: number,
    held: boolean,
    dt: number,
    lever = false,
  ): void {
    this.lever = lever;
    // A thumb pushed to the corner of the stick has both of them, all the way.
    turn = clamp(turn * this.spec.steer.reach, -1, 1);
    this.asked = turn;
    const {bites} = this.spec.steer;
    const bite = lever ? 0 : bites * Math.abs(turn) ** 1.5;
    this.bite +=
      (bite - this.bite) * (1 - Math.exp(-(bite > this.bite ? 12 : 4) * dt));
    // Pulled in a bend it is only the back wheels that lock, and the tail
    // comes round. Pulled going straight, the front brakes help.
    this.straight = lever ? clamp(1 - Math.abs(turn) * 3, 0, 1) : 0;
    const {from, to, brakes} = this.spec.gentle;
    this.gentle = lever ? 0 : clamp((this.speed - from) / (to - from), 0, 1);
    const eased = 1 - this.gentle * brakes * Math.min(1, Math.abs(turn) * 1.5);
    this.pedals(lever ? 0 : go < 0 ? go * eased : go, held, dt);
    this.catching = turn * this.spin < 0 ? Math.abs(turn) : 0;
    this.steer(turn, dt);
    const n = Math.max(1, Math.ceil(dt * this.spec.beats));
    for (let k = 0; k < n; k++) {
      this.push(held, dt / n);
    }
    this.lie(dt, false);
  }

  private pedals(go: number, held: boolean, dt: number): void {
    const {speed} = this;
    let gas = 0;
    let brake = 0;
    if (held) {
      brake = 1;
    } else if (go > 0) {
      if (speed < -0.5) {
        brake = go;
      } else {
        gas = go;
      }
    } else if (go < 0) {
      if (speed > 0.4) {
        brake = -go;
        this.backing = 0;
      } else {
        this.backing += dt;
        gas = this.backing > this.spec.reverse.after ? go : 0;
        brake = gas === 0 ? 0.4 : 0;
      }
    }
    if (go >= 0) {
      this.backing = 0;
    }
    // Nobody's foot goes straight to the floor.
    const ease = (now: number, to: number, rate: number): number =>
      now + clamp(to - now, -rate * dt * 2, rate * dt);
    this.gas = ease(this.gas, gas, this.spec.foot);
    this.braking = ease(this.braking, brake, this.spec.foot);
    if (this.spec.gearbox) {
      this.shift(this.spec.gearbox, dt);
    }
  }

  /** How fast the engine would be going round in a gear, turns a minute. */
  private turning(box: Gearbox, gear: number): number {
    // By the wheels that are driven, or by how fast it is going if that is
    // the front ones, which have no slip of their own here.
    const v = Math.abs(box.front === 1 ? this.speed : this.drive);
    return (
      (v / this.spec.wheels.back) * box.ratios[gear] * box.last * (30 / Math.PI)
    );
  }

  /** Up a gear once it is turning as fast as it is any use to, and down again
   *  when it is labouring, with the engine let go of for a moment each time. */
  private shift(box: Gearbox, dt: number): void {
    const {ratios, idle, launch, up, down, limit, change, turbo} = box;
    this.since += dt;
    this.changing = Math.max(0, this.changing - dt);
    const now = this.turning(box, this.gear);
    const to = (gear: number): void => {
      this.gear = gear;
      this.since = 0;
      this.changing = change;
    };
    if (this.changing === 0 && !this.flying && !this.lever) {
      const easy = down + (up - down) * 0.42;
      // With a light foot there is no need to rev it out.
      const at = this.gas > 0.2 ? easy + (up - easy) * this.gas : easy;
      if (now > at && this.gear < ratios.length - 1 && this.since > 0.45) {
        to(this.gear + 1);
      } else if (
        this.gear > 0 &&
        this.since > 0.3 &&
        now < (this.braking > 0.3 ? down * 1.2 : down) &&
        this.turning(box, this.gear - 1) < up * 0.94
      ) {
        to(this.gear - 1);
      }
    }
    // The clutch slips until the wheels have caught up with it.
    const least = idle + (launch - idle) * Math.max(0, this.gas);
    const want = Math.min(
      limit,
      Math.max(this.turning(box, this.gear), this.gear === 0 ? least : idle),
    );
    this.rpm +=
      (want - this.rpm) * (1 - Math.exp(-(this.changing > 0 ? 14 : 45) * dt));
    if (turbo) {
      const blows =
        this.changing > 0
          ? 0.35
          : Math.max(0, this.gas) *
            clamp((this.rpm - turbo.from) / turbo.from, 0, 1);
      const rate = blows > this.boost ? 1 / turbo.lag : 7;
      this.boost += (blows - this.boost) * (1 - Math.exp(-rate * dt));
    }
  }

  /** What it pulls at the wheels in the gear that it is in, newtons. */
  private geared(box: Gearbox): number {
    if (this.changing > 0) {
      return 0;
    }
    const {pulls, turbo} = box;
    let k = 1;
    while (k < pulls.length - 1 && pulls[k][0] < this.rpm) {
      k++;
    }
    const [a, b] = [pulls[k - 1], pulls[k]];
    const t = clamp((this.rpm - a[0]) / (b[0] - a[0]), 0, 1);
    const blown = turbo ? turbo.least + (1 - turbo.least) * this.boost : 1;
    const pull =
      ((a[1] + (b[1] - a[1]) * t) *
        blown *
        box.ratios[this.gear] *
        box.last *
        0.88) /
      this.spec.wheels.back;
    // No more than the tyres it goes through can hold, by the ground that
    // they are on, or it would only spin them.
    let hold = 0;
    for (const {front, load, on} of this.wheels) {
      const share = front ? box.front : 1 - box.front;
      hold += share > 0 ? load * this.spec.ground[on].grip : 0;
    }
    // And less of it hard over at speed, or a foot left flat on the floor
    // would run it wide of every bend.
    const over = Math.min(1, Math.abs(this.asked)) ** 1.5;
    return (
      Math.min(pull, hold * box.bites) * (1 - box.eases * over * this.gentle)
    );
  }

  private steer(turn: number, dt: number): void {
    const {most, back, trails} = this.spec.steer;
    const {gentle} = this;
    const mix = (slow: number, fast: number): number =>
      slow + (fast - slow) * gentle;
    const beyond = mix(this.spec.steer.beyond, this.spec.gentle.beyond);
    const v2 = Math.max(0.1, this.vx * this.vx + this.vz * this.vz);
    // As much as the tyres could use at this speed, and a bit over: full lock
    // at the end of the straight would only plough on.
    const grip =
      this.spec.ground.road.grip * this.spec.gravity * (1 + this.bite);
    const can = Math.min(
      most,
      Math.atan((2 * this.spec.axles * grip) / v2) + beyond,
    );
    // The front wheels trail behind what they turn about, so in a slide they
    // swing to where the kart is really going, and it is half caught already.
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const u = -this.vx * sin - this.vz * cos;
    const w = -this.vx * cos + this.vz * sin;
    const trail =
      u > 0 ? Math.atan2(w, u) * trails * clamp((u - 2) / 4, 0, 1) : 0;
    const over = clamp(turn, -1, 1);
    // A nudge is slow to get there, and all the way over is not.
    const quick = mix(
      this.spec.steer.quick,
      this.spec.gentle.quick +
        (this.spec.gentle.sharp - this.spec.gentle.quick) * over * over,
    );
    // Full over is still full over: it is the start of the way that is slower.
    // Not to steer into a slide, which wants all there is and at once.
    const saving = this.catching > 0;
    const much = saving
      ? over
      : over *
        (1 - gentle * (1 - this.spec.gentle.little) * (1 - Math.abs(over)));
    const want = clamp(much * can + trail, -most, most);
    const rate =
      Math.abs(want) < Math.abs(this.lock)
        ? back
        : saving
          ? this.spec.steer.quick
          : quick;
    this.lock += clamp(want - this.lock, -rate * dt, rate * dt);
    // Both front wheels go round the same middle.
    const tan = Math.tan(this.lock);
    const long = 2 * this.spec.axles;
    const left = Math.atan2(tan * long, long - tan * this.spec.track.front);
    const right = Math.atan2(tan * long, long + tan * this.spec.track.front);
    this.locks[0] = left;
    this.locks[1] = right;
  }

  /** What the engine gives at the back tyres, newtons. */
  private engine(): number {
    const {force, power} = this.spec.engine;
    const {top: most} = this;
    // Hard over at speed a foot comes off it, or it would run wide of every
    // bend.
    const meant = Math.abs(this.asked) ** 2 * this.gentle;
    const lets = 1 - this.spec.gentle.lifts * meant;
    const {gearbox} = this.spec;
    // Only the front wheels driven, it is they that say how fast.
    const going = gearbox?.front === 1 ? this.speed : this.drive;
    const v = Math.abs(going);
    if (this.gas < 0) {
      const {speed: top, force: pull} = this.spec.reverse;
      return this.gas * pull * clamp((top - v) / 0.8, 0, 1);
    }
    // Pulls steadily off the line, then all the power there is, and no faster
    // than it can turn over.
    const pull = gearbox
      ? this.geared(gearbox)
      : Math.min(force, power / Math.max(v, 1)) * lets;
    // At full speed it runs on down a hill as it likes, and only a slower one
    // that was asked for is kept to.
    const over = most < this.spec.speeds.fast ? going - most : 0;
    // Through whichever wheels it drives: the back ones, but for some cars.
    const pulls = (a: number, b: number): number => {
      const {ground} = this.spec;
      return (
        (ground[this.wheels[a].on].pull + ground[this.wheels[b].on].pull) / 2
      );
    };
    const front = gearbox?.front ?? 0;
    const through = front * pulls(0, 1) + (1 - front) * pulls(2, 3);
    return (
      this.gas * pull * through * clamp((most - v) / 2, 0, 1) -
      this.spec.holds * clamp(over / 2, 0, 1)
    );
  }

  private push(held: boolean, dt: number): void {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const u = -this.vx * sin - this.vz * cos;
    const w = -this.vx * cos + this.vz * sin;
    const {spin, wheels} = this;
    const g = this.spec.gravity;
    const fast = Math.sqrt(u * u + w * w);

    // The weight goes back as it speeds up, forward as it brakes, and to the
    // outside in a bend; more of that at the back, which has no give in it.
    const back =
      (this.spec.weight * this.pushA * this.spec.high) / (2 * this.spec.axles);
    const over =
      (this.spec.weight * this.pushB * this.spec.high) /
      (2 * this.spec.track.front);
    const ahead = (this.spec.axles + this.spec.middle) / (2 * this.spec.axles);
    let sumA = 0;
    let sumB = 0;
    let twist = 0;
    let dragged = 0;
    const engine = this.flying ? 0 : this.engine();
    const {force: stop, front: share} = this.spec.brake;
    // What of it goes to the front, and how much slip a tyre needs to pull so
    // hard: it is only ever asked for less than it can hold.
    const fore = this.spec.gearbox?.front ?? 0;
    for (let k = 0; k < 4; k++) {
      const t = wheels[k];
      const {front} = t;
      const axle = front
        ? this.spec.weight * g * ahead - back
        : this.spec.weight * g * (1 - ahead) + back;
      const lean = over * (front ? this.spec.leans : 1 - this.spec.leans);
      t.load = this.flying
        ? 0
        : Math.max(0, axle / 2 + (t.b > 0 ? -lean : lean));
      const a = t.a - this.spec.middle;
      const {b} = t;
      const ground = this.spec.ground[t.on];
      const angle = front ? this.locks[t.b > 0 ? 0 : 1] : 0;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const pu = u - spin * b;
      const pw = w + spin * a;
      const along = pu * c + pw * s;
      const across = pw * c - pu * s;
      const grip =
        ground.grip *
        t.load *
        (front ? 1 : this.spec.tyre.wider) *
        (1 + this.bite);
      // How much of its own speed it is being dragged by, each way. Hardly
      // moving there would be next to nothing to divide by.
      const by = Math.max(Math.abs(along), this.spec.tyre.least);
      const slipB = -across / by;
      let slipA: number;
      if (front) {
        // They turn freely, but for their own brakes.
        const want =
          (this.braking * share + this.straight * this.spec.lever.front) *
          stop *
          0.5;
        const can = Math.max(grip, 1);
        slipA = (-Math.sign(along) * want * Math.min(1, by * 0.4)) / can / 9;
        if (fore > 0) {
          const {stiff, shape} = this.spec.tyre;
          const asked = clamp((engine * fore * 0.5) / can, -0.95, 0.95);
          slipA += Math.tan(Math.asin(asked) / shape) / stiff;
        }
      } else {
        slipA = (this.drive - along) / Math.max(by, this.spec.tyre.leastAlong);
      }
      const slip = Math.sqrt(slipA * slipA + slipB * slipB);
      const {stiff, shape} = this.spec.tyre;
      const pull =
        slip > 1e-6
          ? (grip * Math.sin(shape * Math.atan(stiff * slip))) / slip
          : grip * shape * stiff;
      const fa = pull * slipA;
      const fb = pull * slipB;
      // Soft ground holds on to every wheel in it.
      const hold =
        t.load * ground.drag +
        ((ground.thick * t.load) / this.spec.weight / g) * fast;
      const slow = hold / (fast + 0.4);
      const ga = fa * c - fb * s - slow * u;
      const gb = fa * s + fb * c - slow * w;
      sumA += ga;
      sumB += gb;
      twist += a * gb - b * ga;
      if (!front) {
        dragged += fa;
      }
      const {from, full} = this.spec.scrub;
      const dragging = Math.sqrt(
        across * across + (front ? 0 : (this.drive - along) ** 2),
      );
      t.scrub =
        t.load > 0
          ? clamp((slip - from) / (full - from), 0, 1) *
            clamp((dragging - 0.8) / 2, 0, 1)
          : 0;
    }

    // The back axle, with both wheels and the engine on it.
    const {inertia, idle} = this.spec.engine;
    let drive = this.drive + ((engine * (1 - fore) - dragged) / inertia) * dt;
    // The engine slows it a little with nobody on the pedal, and the brake a
    // great deal. Neither turns it round the other way.
    const drag =
      this.braking * stop * (1 - share) + (this.gas === 0 ? idle : 0);
    const off = (drag / inertia) * dt;
    drive = Math.abs(drive) < off ? 0 : drive - Math.sign(drive) * off;
    this.drive = this.lever ? 0 : drive;

    const air = this.spec.air * fast;
    this.pushA = (sumA - air * u) / this.spec.weight;
    this.pushB = (sumB - air * w) / this.spec.weight;
    // And downhill.
    const {hill} = this;
    // On the steepest of them only a part of its weight pulls it along.
    const steep = this.ramped ? 1 + this.slopeA * this.slopeA : 1;
    const da =
      this.pushA -
      (this.flying ? 0 : (g * gentler(this.slopeA, hill?.[0])) / steep);
    const db =
      this.pushB - (this.flying ? 0 : g * gentler(this.slopeB, hill?.[1]));
    this.vx += (-da * sin - db * cos) * dt;
    this.vz += (-da * cos + db * sin) * dt;
    this.spin += (twist / this.spec.twist) * dt;
    if (this.flying) {
      this.spin *= Math.exp(-0.4 * dt);
    }
    if (!this.lever && this.catching > 0 && this.lock * this.spin < 0) {
      // Steering into a slide gets hold of it a bit sooner than it would.
      this.spin *= Math.exp(-this.spec.steer.catches * this.catching * dt);
    }
    if (this.gentle > 0) {
      // No more of a turn than the tyres can carry it round, or it is a spin.
      const round =
        (this.spec.ground.road.grip * this.spec.gravity * (1 + this.bite)) /
        Math.max(1, this.speed);
      const extra = this.spin - clamp(this.spin, -round, round);
      this.spin -= extra * (1 - Math.exp(-this.spec.gentle.steady * 4 * dt));
      // And the tail comes back in behind it.
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const out = Math.atan2(
        -this.vx * cos + this.vz * sin,
        Math.max(1, this.speed),
      );
      this.spin += out * this.gentle * this.spec.gentle.steady * dt * 4;
    }
    const {sure} = this.spec.steer;
    if (sure > 0 && u > 0 && !this.lever && !this.flying) {
      // It turns as the front wheels say, when they say so. By the tyres alone
      // something this heavy is late into a bend, and then late out of it.
      const much = sure * clamp((u - 1) / 4, 0, 1);
      const grip =
        wheels.reduce((sum, t) => sum + this.spec.ground[t.on].grip, 0) / 4;
      const most = (grip * g * (1 + this.bite)) / u;
      const round = clamp(
        (u * Math.tan(this.lock)) / (2 * this.spec.axles),
        -most,
        most,
      );
      this.spin += (round - this.spin) * (1 - Math.exp(-much * dt));
    }
    if (u < -1.5 && !this.lever && !this.flying) {
      // Going back fast it is the nose that would swing out.
      const much = clamp((-u - 1.5) / 3, 0, 1) * this.spec.reverse.steady;
      const round =
        (-u * Math.tan(Math.abs(this.lock))) / (2 * this.spec.axles);
      const extra = this.spin - clamp(this.spin, -round, round);
      this.spin -= extra * (1 - Math.exp(-much * dt));
      this.spin -= Math.atan2(w, -u) * much * dt;
    }
    if (this.lever) {
      const {steady, whirl} = this.spec.lever;
      this.spin *= Math.exp(-steady * this.straight * dt);
      this.spin = clamp(this.spin, -whirl, whirl);
    }
    const still =
      this.gas === 0 && (held || this.lever || this.braking > 0 || fast < 0.25);
    if (still && fast < 0.35 && Math.abs(this.spin) < 0.3 && !this.flying) {
      // Stopped is stopped, on the steepest street in the town.
      this.vx = this.vz = this.spin = this.drive = 0;
      this.pushA = this.pushB = 0;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    // It turns about the middle of its weight, and not of its wheels.
    const turned = this.spin * dt;
    const m = this.spec.middle;
    this.yaw += turned;
    this.x += m * (Math.sin(this.yaw) - sin);
    this.z += m * (Math.cos(this.yaw) - cos);
    this.turnedFront += (u / this.spec.wheels.front) * dt;
    this.turnedBack += (this.drive / this.spec.wheels.back) * dt;
  }

  /** On its four wheels, or in the air over them. */
  private lie(dt: number, at: boolean): void {
    const [fl, fr, bl, br] = this.wheels;
    const front = (fl.high + fr.high) / 2;
    const rear = (bl.high + br.high) / 2;
    const left = (fl.high + bl.high) / 2;
    const right = (fr.high + br.high) / 2;
    // Over the top of something sharp it is held up by its belly.
    const base = Math.max((front + rear) / 2, this.belly - 0.03);
    const slopeA = clamp((front - rear) / (2 * this.spec.axles), -1.2, 1.2);
    const slopeB = clamp(
      (left - right) / (this.spec.track.front + this.spec.track.back),
      -1,
      1,
    );
    if (at) {
      this.y = this.was = base;
      this.vy = this.rate = 0;
      this.slopeA = slopeA;
      this.slopeB = slopeB;
      this.pitch = Math.atan(slopeA);
      this.roll = Math.atan(slopeB);
      this.flying = this.ramped = false;
      return;
    }
    if (dt <= 0) {
      return;
    }
    const fast = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
    const ease = 1 - Math.exp(-this.spec.settle * dt);
    const rise = clamp((base - this.was) / dt, -fast * 0.8, fast * 0.8);
    this.was = base;
    this.rate += (rise - this.rate) * ease;
    this.vy -= this.spec.gravity * dt;
    this.y += this.vy * dt;
    const clear = this.y - base;
    this.ramped ||= this.ramp;
    const {ramped} = this;
    const hugs = ramped ? RAMP.lets * dt : this.spec.hugs;
    if (clear <= 0 || (!this.flying && clear < hugs)) {
      // It is thrown up off the top of a hill, but not by every kerb.
      this.thump = this.flying ? Math.max(0, this.rate - this.vy) : 0;
      this.y = base;
      const leaps = ramped ? RAMP.steepest : this.spec.leaps;
      this.vy = Math.min(this.rate, fast * leaps);
      this.flying = false;
      const was = this.slopeA;
      this.slopeA += (slopeA - this.slopeA) * ease;
      if (ramped) {
        if (this.thump > RAMP.hard) {
          this.vy = Math.max(this.vy, this.thump * RAMP.bounce);
        } else if (this.thump === 0) {
          // It goes on as fast as it was, and not as fast over the map: some of
          // that is upward now.
          const turns = Math.sqrt((1 + was * was) / (1 + this.slopeA ** 2));
          this.vx *= turns;
          this.vz *= turns;
          this.drive *= turns;
        }
        this.ramped = this.ramp || Math.abs(this.slopeA) > 0.05;
      }
      this.slopeB += (slopeB - this.slopeB) * ease;
    } else {
      this.thump = 0;
      this.flying = true;
      const level = Math.exp(-0.8 * dt);
      if (ramped) {
        const way = clamp(this.vy / Math.max(fast, 2), -1, 1) * RAMP.follows;
        this.slopeA += (way - this.slopeA) * (1 - Math.exp(-RAMP.noses * dt));
      } else {
        this.slopeA *= level;
      }
      this.slopeB *= level;
    }
    this.pitch = Math.atan(this.slopeA);
    this.roll = Math.atan(this.slopeB);
  }
  /** How hard it has just come down, metres a second. */
  thump = 0;

  /**
   * It has hit something at `x`, `z` which pushes it the way `nx`, `nz`: off
   * it goes, turned by where it was hit. Says how hard that was, metres a
   * second.
   */
  strike(x: number, z: number, nx: number, nz: number): number {
    const mx = this.x - Math.sin(this.yaw) * this.spec.middle;
    const mz = this.z - Math.cos(this.yaw) * this.spec.middle;
    const rx = x - mx;
    const rz = z - mz;
    // Turning left by `spin`, what is east of the middle goes north.
    const px = this.vx + this.spin * rz;
    const pz = this.vz - this.spin * rx;
    const into = px * nx + pz * nz;
    if (into >= 0) {
      return 0;
    }
    const arm = rz * nx - rx * nz;
    const {bounce, rub} = this.spec.walls;
    const hard = -into;
    const j =
      (hard * (1 + (hard > 1 ? bounce : 0))) /
      (1 / this.spec.weight + (arm * arm) / this.spec.twist);
    // And it scrapes along.
    const tx = -nz;
    const tz = nx;
    const slide = px * tx + pz * tz;
    const side = rz * tx - rx * tz;
    const f =
      -Math.sign(slide) *
      Math.min(
        rub * j,
        Math.abs(slide) /
          (1 / this.spec.weight + (side * side) / this.spec.twist),
      );
    this.vx += (j * nx + f * tx) / this.spec.weight;
    this.vz += (j * nz + f * tz) / this.spec.weight;
    this.spin += (j * arm + f * side) / this.spec.twist;
    this.spin = clamp(this.spin, -6, 6);
    return hard;
  }
}
