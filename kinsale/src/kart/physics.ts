import {KART} from "../config";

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

const {axles, track, weight} = KART;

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
  /** Set from outside: how high the ground is under the middle of it. */
  belly = -Infinity;
  /** And how the ground lies for a few metres round about, nose up and left
   *  side up. With its front wheels up on a kerb it is tipped as if on a steep
   *  hill, and is not on one: it would stop there, or roll back. */
  hill: readonly [number, number] | null = null;
  /** All four are off the ground. */
  flying = false;
  /** How hard the engine is being asked to pull, from 0 to 1. */
  gas = 0;
  braking = 0;
  /** Set from outside: how fast the engine will take it, metres a second. */
  top: number = KART.speeds.fast;
  /** The handbrake is pulled; and how nearly straight ahead they steer. */
  lever = false;
  private straight = 0;
  /** 0 going slowly, up to 1 going fast: see KART.gentle. */
  private gentle = 0;
  /** How hard they are steering against the way that it is turning. */
  private catching = 0;
  readonly wheels: ReadonlyArray<Wheel> = [
    wheel(axles, track.front),
    wheel(axles, -track.front),
    wheel(-axles, track.back),
    wheel(-axles, -track.back),
  ];
  /** How it was last being pushed, which is what moves the weight about. */
  private pushA = 0;
  private pushB = 0;
  private was = 0;
  private rate = 0;
  private slopeA = 0;
  private slopeB = 0;
  /** Seconds it has been asked to go back and has been too slow to brake. */
  private backing = 0;

  /** Metres a second, forwards. */
  get speed(): number {
    return -this.vx * Math.sin(this.yaw) - this.vz * Math.cos(this.yaw);
  }

  /** Stood still somewhere, on whatever height its wheels have been given. */
  put(x: number, z: number, yaw: number): void {
    Object.assign(this, {x, z, yaw, vx: 0, vz: 0, vy: 0, spin: 0, drive: 0});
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
    // Pulled in a bend it is only the back wheels that lock, and the tail
    // comes round. Pulled going straight, the front brakes help.
    this.straight = lever ? clamp(1 - Math.abs(turn) * 3, 0, 1) : 0;
    const {from, to, brakes} = KART.gentle;
    this.gentle = lever ? 0 : clamp((this.speed - from) / (to - from), 0, 1);
    const eased = 1 - this.gentle * brakes * Math.min(1, Math.abs(turn) * 1.5);
    this.pedals(lever ? 0 : go < 0 ? go * eased : go, held, dt);
    this.catching = turn * this.spin < 0 ? Math.abs(turn) : 0;
    this.steer(turn, dt);
    const n = Math.max(1, Math.ceil(dt * KART.beats));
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
        gas = this.backing > KART.reverse.after ? go : 0;
        brake = gas === 0 ? 0.4 : 0;
      }
    }
    if (go >= 0) {
      this.backing = 0;
    }
    // Nobody's foot goes straight to the floor.
    const ease = (now: number, to: number, rate: number): number =>
      now + clamp(to - now, -rate * dt * 2, rate * dt);
    this.gas = ease(this.gas, gas, KART.foot);
    this.braking = ease(this.braking, brake, KART.foot);
  }

  private steer(turn: number, dt: number): void {
    const {most, back, trails} = KART.steer;
    const {gentle} = this;
    const mix = (slow: number, fast: number): number =>
      slow + (fast - slow) * gentle;
    const beyond = mix(KART.steer.beyond, KART.gentle.beyond);
    const quick = mix(KART.steer.quick, KART.gentle.quick);
    const v2 = Math.max(0.1, this.vx * this.vx + this.vz * this.vz);
    // As much as the tyres could use at this speed, and a bit over: full lock
    // at the end of the straight would only plough on.
    const grip = KART.ground.road.grip * KART.gravity;
    const can = Math.min(most, Math.atan((2 * axles * grip) / v2) + beyond);
    // The front wheels trail behind what they turn about, so in a slide they
    // swing to where the kart is really going, and it is half caught already.
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const u = -this.vx * sin - this.vz * cos;
    const w = -this.vx * cos + this.vz * sin;
    const trail =
      u > 0 ? Math.atan2(w, u) * trails * clamp((u - 2) / 4, 0, 1) : 0;
    const over = clamp(turn, -1, 1);
    // Full over is still full over: it is the start of the way that is slower.
    // Not to steer into a slide, which wants all there is and at once.
    const saving = this.catching > 0;
    const much = saving
      ? over
      : over * (1 - gentle * (1 - KART.gentle.little) * (1 - Math.abs(over)));
    const want = clamp(much * can + trail, -most, most);
    const rate =
      Math.abs(want) < Math.abs(this.lock)
        ? back
        : saving
          ? KART.steer.quick
          : quick;
    this.lock += clamp(want - this.lock, -rate * dt, rate * dt);
    // Both front wheels go round the same middle.
    const tan = Math.tan(this.lock);
    const long = 2 * axles;
    const left = Math.atan2(tan * long, long - tan * track.front);
    const right = Math.atan2(tan * long, long + tan * track.front);
    this.locks[0] = left;
    this.locks[1] = right;
  }

  /** What the engine gives at the back tyres, newtons. */
  private engine(): number {
    const {force, power} = KART.engine;
    const {top: most} = this;
    const v = Math.abs(this.drive);
    if (this.gas < 0) {
      const {speed: top, force: pull} = KART.reverse;
      return this.gas * pull * clamp((top - v) / 0.8, 0, 1);
    }
    // Pulls steadily off the line, then all the power there is, and no faster
    // than it can turn over.
    const pull = Math.min(force, power / Math.max(v, 1));
    // At full speed it runs on down a hill as it likes, and only a slower one
    // that was asked for is kept to.
    const over = most < KART.speeds.fast ? this.drive - most : 0;
    const [, , left, right] = this.wheels;
    const through =
      (KART.ground[left.on].pull + KART.ground[right.on].pull) / 2;
    return (
      this.gas * pull * through * clamp((most - v) / 2, 0, 1) -
      KART.holds * clamp(over / 2, 0, 1)
    );
  }

  private push(held: boolean, dt: number): void {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const u = -this.vx * sin - this.vz * cos;
    const w = -this.vx * cos + this.vz * sin;
    const {spin, wheels} = this;
    const g = KART.gravity;
    const fast = Math.sqrt(u * u + w * w);

    // The weight goes back as it speeds up, forward as it brakes, and to the
    // outside in a bend; more of that at the back, which has no give in it.
    const back = (weight * this.pushA * KART.high) / (2 * axles);
    const over = (weight * this.pushB * KART.high) / (2 * track.front);
    const ahead = (axles + KART.middle) / (2 * axles);
    let sumA = 0;
    let sumB = 0;
    let twist = 0;
    let dragged = 0;
    const engine = this.flying ? 0 : this.engine();
    const {force: stop, front: share} = KART.brake;
    for (let k = 0; k < 4; k++) {
      const t = wheels[k];
      const {front} = t;
      const axle = front
        ? weight * g * ahead - back
        : weight * g * (1 - ahead) + back;
      const lean = over * (front ? KART.leans : 1 - KART.leans);
      t.load = this.flying
        ? 0
        : Math.max(0, axle / 2 + (t.b > 0 ? -lean : lean));
      const a = t.a - KART.middle;
      const {b} = t;
      const ground = KART.ground[t.on];
      const angle = front ? this.locks[t.b > 0 ? 0 : 1] : 0;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const pu = u - spin * b;
      const pw = w + spin * a;
      const along = pu * c + pw * s;
      const across = pw * c - pu * s;
      const grip = ground.grip * t.load * (front ? 1 : KART.tyre.wider);
      // How much of its own speed it is being dragged by, each way. Hardly
      // moving there would be next to nothing to divide by.
      const by = Math.max(Math.abs(along), KART.tyre.least);
      const slipB = -across / by;
      let slipA: number;
      if (front) {
        // They turn freely, but for their own brakes.
        const want =
          (this.braking * share + this.straight * KART.lever.front) *
          stop *
          0.5;
        const can = Math.max(grip, 1);
        slipA = (-Math.sign(along) * want * Math.min(1, by * 0.4)) / can / 9;
      } else {
        slipA = (this.drive - along) / Math.max(by, KART.tyre.leastAlong);
      }
      const slip = Math.sqrt(slipA * slipA + slipB * slipB);
      const {stiff, shape} = KART.tyre;
      const pull =
        slip > 1e-6
          ? (grip * Math.sin(shape * Math.atan(stiff * slip))) / slip
          : grip * shape * stiff;
      const fa = pull * slipA;
      const fb = pull * slipB;
      // Soft ground holds on to every wheel in it.
      const hold =
        t.load * ground.drag + ((ground.thick * t.load) / weight / g) * fast;
      const slow = hold / (fast + 0.4);
      const ga = fa * c - fb * s - slow * u;
      const gb = fa * s + fb * c - slow * w;
      sumA += ga;
      sumB += gb;
      twist += a * gb - b * ga;
      if (!front) {
        dragged += fa;
      }
      const {from, full} = KART.scrub;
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
    const {inertia, idle} = KART.engine;
    let drive = this.drive + ((engine - dragged) / inertia) * dt;
    // The engine slows it a little with nobody on the pedal, and the brake a
    // great deal. Neither turns it round the other way.
    const drag =
      this.braking * stop * (1 - share) + (this.gas === 0 ? idle : 0);
    const off = (drag / inertia) * dt;
    drive = Math.abs(drive) < off ? 0 : drive - Math.sign(drive) * off;
    this.drive = this.lever ? 0 : drive;

    const air = KART.air * fast;
    this.pushA = (sumA - air * u) / weight;
    this.pushB = (sumB - air * w) / weight;
    // And downhill.
    const {hill} = this;
    const da =
      this.pushA - (this.flying ? 0 : g * gentler(this.slopeA, hill?.[0]));
    const db =
      this.pushB - (this.flying ? 0 : g * gentler(this.slopeB, hill?.[1]));
    this.vx += (-da * sin - db * cos) * dt;
    this.vz += (-da * cos + db * sin) * dt;
    this.spin += (twist / KART.twist) * dt;
    if (this.flying) {
      this.spin *= Math.exp(-0.4 * dt);
    }
    if (!this.lever && this.catching > 0 && this.lock * this.spin < 0) {
      // Steering into a slide gets hold of it a bit sooner than it would.
      this.spin *= Math.exp(-KART.steer.catches * this.catching * dt);
    }
    if (this.gentle > 0) {
      // No more of a turn than the tyres can carry it round, or it is a spin.
      const round =
        (KART.ground.road.grip * KART.gravity) / Math.max(1, this.speed);
      const extra = this.spin - clamp(this.spin, -round, round);
      this.spin -= extra * (1 - Math.exp(-KART.gentle.steady * 4 * dt));
      // And the tail comes back in behind it.
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const out = Math.atan2(
        -this.vx * cos + this.vz * sin,
        Math.max(1, this.speed),
      );
      this.spin += out * this.gentle * KART.gentle.steady * dt * 4;
    }
    if (this.lever) {
      const {steady, whirl} = KART.lever;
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
    const m = KART.middle;
    this.yaw += turned;
    this.x += m * (Math.sin(this.yaw) - sin);
    this.z += m * (Math.cos(this.yaw) - cos);
    this.turnedFront += (u / KART.wheels.front) * dt;
    this.turnedBack += (this.drive / KART.wheels.back) * dt;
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
    const slopeA = clamp((front - rear) / (2 * axles), -1.2, 1.2);
    const slopeB = clamp((left - right) / (track.front + track.back), -1, 1);
    if (at) {
      this.y = this.was = base;
      this.vy = this.rate = 0;
      this.slopeA = slopeA;
      this.slopeB = slopeB;
      this.pitch = Math.atan(slopeA);
      this.roll = Math.atan(slopeB);
      this.flying = false;
      return;
    }
    if (dt <= 0) {
      return;
    }
    const fast = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
    const ease = 1 - Math.exp(-KART.settle * dt);
    const rise = clamp((base - this.was) / dt, -fast * 0.8, fast * 0.8);
    this.was = base;
    this.rate += (rise - this.rate) * ease;
    this.vy -= KART.gravity * dt;
    this.y += this.vy * dt;
    const clear = this.y - base;
    if (clear <= 0 || (!this.flying && clear < KART.hugs)) {
      // It is thrown up off the top of a hill, but not by every kerb.
      this.thump = this.flying ? Math.max(0, this.rate - this.vy) : 0;
      this.y = base;
      this.vy = Math.min(this.rate, fast * KART.leaps);
      this.flying = false;
      this.slopeA += (slopeA - this.slopeA) * ease;
      this.slopeB += (slopeB - this.slopeB) * ease;
    } else {
      this.thump = 0;
      this.flying = true;
      const level = Math.exp(-0.8 * dt);
      this.slopeA *= level;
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
    const mx = this.x - Math.sin(this.yaw) * KART.middle;
    const mz = this.z - Math.cos(this.yaw) * KART.middle;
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
    const {bounce, rub} = KART.walls;
    const hard = -into;
    const j =
      (hard * (1 + (hard > 1 ? bounce : 0))) /
      (1 / weight + (arm * arm) / KART.twist);
    // And it scrapes along.
    const tx = -nz;
    const tz = nx;
    const slide = px * tx + pz * tz;
    const side = rz * tx - rx * tz;
    const f =
      -Math.sign(slide) *
      Math.min(
        rub * j,
        Math.abs(slide) / (1 / weight + (side * side) / KART.twist),
      );
    this.vx += (j * nx + f * tx) / weight;
    this.vz += (j * nz + f * tz) / weight;
    this.spin += (j * arm + f * side) / KART.twist;
    this.spin = clamp(this.spin, -6, 6);
    return hard;
  }
}
