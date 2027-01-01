import * as THREE from "three";
import {HARBOUR, SAILING} from "../config";
import {UP} from "../render/builder";
import {Moored, solidify} from "../world/boats";
import {solids} from "../world/solids";

// One boat that can be sailed: where it is, how it goes through the water, and
// what stops it.

/** What a boat has to know about where it is. */
export interface Waters {
  /** Whether there is less water than that there, or something low over it. */
  shallow(x: number, z: number, deep: number): boolean;
  /** The highest thing there that is walked on, like a bridge. */
  over(x: number, z: number): number;
  readonly bounds: {x0: number; z0: number; x1: number; z1: number};
  /** Whether anybody would see a boat there come or go. */
  sees(x: number, z: number): boolean;
}

/** Where along it, from the stern to the bow, it is felt for what it is going
 *  into. A ball at each of them fills the hull. */
const STATIONS = [-0.42, -0.22, 0, 0.22, 0.38, 0.5];
/** And along one that is much longer than it is wide. */
const LONG = [-0.47, -0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5];
const SLIM = 5;
const ROUND = 8;
const BOW = new THREE.Vector3(1, 0, 0);
const ABEAM = new THREE.Vector3(0, 0, 1);

const {clamp} = THREE.MathUtils;
const turnBy = new THREE.Quaternion();
const scale = new THREE.Vector3();
const place = new THREE.Vector3();
const ball = new THREE.Vector3();
const touch = {x: 0, z: 0, solid: null};
/** The way out of something, and how far in it is, metres: it may be so far in
 *  that there is no telling which way is out. */
const push = {x: 0, z: 0, deep: 0};

export class Vessel {
  x: number;
  z: number;
  heading: number;
  readonly velocity = new THREE.Vector3();
  /** Where they stand to steer, and how far over the wheel is. */
  readonly helm = new THREE.Vector3();
  wheel = 0;
  /** How it lies, for whatever is drawn in it. */
  readonly matrix = new THREE.Matrix4();
  /** Which side the wind has the sails out on and how hard, from -1 to 1. */
  wind = 0;
  /** It is not where it is kept, and for how long nobody has seen it. */
  astray = false;
  unseen = 0;
  /** Nobody can see it where it is kept: it is being sailed. */
  private out = false;
  private spin = 0;
  /** How far over it is, how far back, and how high it rides, just now. */
  roll = 0;
  pitch = 0;
  rise = 0;
  private time = Math.random() * 60;
  /** Knocked off its mooring, with nobody in it, and not stopped yet. */
  drifting = false;
  /** What it weighs, kilos; and all the boats, for it to go into. */
  readonly mass: number;
  mates: ReadonlyArray<Vessel> = [];
  /** Told how hard it has gone into one of them, metres a second. */
  onBump: (hard: number, other: Vessel) => void = () => {};
  /** How it leans and how its bow lies by itself; and how far a knock has it
   *  rocking from that, over and back, and how fast. */
  private lean = 0;
  private trim = 0;
  private readonly rocks = {roll: 0, rolling: 0, pitch: 0, pitching: 0};
  private readonly kind: (typeof SAILING.kinds)[number];
  /** Along it from the middle, and how wide it is there, metres. */
  private readonly stations: ReadonlyArray<readonly [number, number]>;
  readonly long: number;
  readonly beam: number;

  constructor(
    readonly moored: Moored,
    private readonly waters: Waters,
  ) {
    const {x, z, heading, boat, size, kind} = moored;
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.kind = SAILING.kinds[kind];
    const half = boat.ring.slice(0, boat.ring.length / 2);
    const [stern, bow] = [half[0][0], half[half.length - 1][0]];
    this.long = (bow - stern) * size;
    this.beam = Math.max(...half.map(p => p[1])) * size * 2;
    // Twice as long is eight times the boat.
    this.mass = this.kind.weighs * size ** 3;
    const stations = this.long > this.beam * SLIM ? LONG : STATIONS;
    this.stations = stations.map(share => {
      const at = (stern + bow) / 2 + share * (bow - stern);
      const k = Math.max(
        1,
        half.findIndex(p => p[0] >= at - 1e-6),
      );
      const [a, b] = [half[k - 1], half[k]];
      const t = clamp((at - a[0]) / (b[0] - a[0]), 0, 1);
      const wide = a[1] + (b[1] - a[1]) * t;
      // Not out past either end of it, or it would be touching what it is tied
      // up to.
      const end = Math.min(at - stern, bow - at) + 0.1;
      return [
        at * size,
        Math.max(0.15, Math.min(wide * 0.95, end)) * size,
      ] as const;
    });
    this.lie();
  }

  /** How high the middle of the wheel is above their feet, metres. */
  get wheelHigh(): number {
    return (this.kind.at[1] - this.kind.floor) * this.moored.size;
  }

  /** Where it is looked at from, and how much water it throws up behind. */
  get camera(): {out: number; up: number} {
    return this.kind.camera;
  }

  get throws(): number {
    return this.kind.throws;
  }

  /** The way it points, as the camera's is measured. */
  get yaw(): number {
    return this.heading - Math.PI / 2;
  }

  /** How fast it is going for what it is, from 0 to 1. */
  get share(): number {
    return Math.min(1, this.velocity.length() / this.kind.most);
  }

  /** Off its mooring. What draws it now is the fleet's. */
  board(): void {
    this.out = this.astray = true;
    this.unseen = 0;
    this.velocity.set(0, 0, 0);
    this.spin = this.lean = this.trim = this.wheel = this.wind = 0;
    this.drifting = false;
    this.unfix();
    this.lie();
  }

  /** Left where it is. */
  leave(): void {
    if (this.out) {
      this.out = false;
      this.velocity.set(0, 0, 0);
      this.fix();
    }
  }

  goHome(): void {
    this.drifting = false;
    this.velocity.set(0, 0, 0);
    this.spin = 0;
    this.unfix();
    const {x, z, heading} = this.moored;
    Object.assign(this, {x, z, heading, astray: false, unseen: 0});
    this.fix();
  }

  /** No longer to be walked on where it was. */
  private loosen(): void {
    const {moored} = this;
    moored.solid.forEach(one => solids.remove(one));
    moored.solid = [];
  }

  private unfix(): void {
    this.loosen();
    // One of many that are drawn at once cannot be left out, only be nothing.
    this.draw(0);
  }

  private fix(): void {
    const {moored, x, z, heading} = this;
    const {boat, size} = moored;
    moored.solid = solidify(boat, x, z, heading, size);
    this.draw(size);
  }

  private draw(size: number): void {
    const {mesh, index} = this.moored;
    // It is rocked by the water where it is drawn: see render/shell.ts.
    const {x, z, heading} = this;
    const {roll, pitch} = this.drifting ? this.rocks : LEVEL;
    lieAs(this.matrix, {x, z, heading, rise: 0, roll, pitch}, size);
    mesh.setMatrixAt(index, this.matrix);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }

  /** How far somebody is off the side of it, metres; 0 on board. */
  off(x: number, z: number): number {
    const [cos, sin] = [Math.cos(this.heading), Math.sin(this.heading)];
    const [dx, dz] = [x - this.x, z - this.z];
    return Math.hypot(
      Math.max(0, Math.abs(dx * cos - dz * sin) - this.long / 2),
      Math.max(0, Math.abs(dx * sin + dz * cos) - this.beam / 2),
    );
  }

  /** Where somebody stands on it who is not steering: there is a spot for each.
   *  `how` is how it lies, which may be how somebody else's does. */
  standOn(spot: number, how: Lie, out: THREE.Vector3): void {
    const {floor, crew} = this.kind;
    const [x, z] = crew[spot % crew.length];
    lieAs(stood, how, this.moored.size);
    out.set(x, floor, z).applyMatrix4(stood);
  }

  /** Spots just off it all round, the nearest to the wheel first. */
  *beside(how: Lie = this): Generator<readonly [number, number]> {
    const [cos, sin] = [Math.cos(how.heading), Math.sin(how.heading)];
    const out = (u: number, v: number): readonly [number, number] => [
      how.x + u * cos + v * sin,
      how.z - u * sin + v * cos,
    ];
    const wide = this.beam / 2;
    const aft = this.kind.at[0] * this.moored.size;
    for (const off of [0.9, 1.7]) {
      yield out(-this.long / 2 - off, 0);
      for (const u of [aft, 0, this.long / 4]) {
        yield out(u, wide + off);
        yield out(u, -wide - off);
      }
      yield out(this.long / 2 + off + 0.4, 0);
    }
  }

  /** One frame of being steered: `turn` is to the right, and `gas` forward,
   *  each from -1 to 1. */
  go(turn: number, gas: number, dt: number): void {
    const {velocity, kind} = this;
    const {gathers, carries, backs, creeps, turnsStill, swings, grips} =
      SAILING;
    this.time += dt;
    if (gas > -0.15) {
      gas = Math.max(gas, creeps * Math.abs(turn));
    }
    let [cos, sin] = [Math.cos(this.heading), Math.sin(this.heading)];
    let along = velocity.x * cos - velocity.z * sin;
    let aside = velocity.x * sin + velocity.z * cos;
    const to = gas * kind.most * (gas < 0 ? backs : 1);
    const rate = Math.abs(gas) > 0.05 ? gathers : carries;
    along += (to - along) * (1 - Math.exp(-rate * dt));
    aside *= Math.exp(-grips * dt);
    const fast = Math.min(1, Math.abs(along) / (kind.most * 0.5));
    const most = kind.comes * (turnsStill + (1 - turnsStill) * fast);
    this.spin += (-turn * most - this.spin) * (1 - Math.exp(-swings * dt));
    this.wheel += (turn - this.wheel) * (1 - Math.exp(-5 * dt));
    velocity.set(along * cos + aside * sin, 0, -along * sin + aside * cos);
    this.move(dt);
    this.strike();
    this.rock(dt);

    [cos, sin] = [Math.cos(this.heading), Math.sin(this.heading)];
    const share = this.share;
    // Where the wind is going, across the boat: to its right is more than
    // nothing. Dead ahead or behind, the sails still have to be on one side.
    const blows = -Math.sin(this.heading - HARBOUR.wind);
    // Going ahead fills them, and the faster the fuller. Stopped they hang.
    const {slack, full} = SAILING.fills;
    const filled =
      slack +
      (1 - slack) * THREE.MathUtils.smoothstep(along / kind.most, 0, full);
    const wind =
      Math.sign(blows || 1) * (0.75 + 0.25 * Math.abs(blows)) * filled;
    this.wind += (wind - this.wind) * (1 - Math.exp(-SAILING.eases * dt));
    const t = this.time;
    const heels =
      this.moored.kind === 0
        ? SAILING.heels * blows * (0.25 + 0.75 * share)
        : 0;
    const roll =
      heels -
      (this.spin / kind.comes) * kind.banks * share +
      0.018 * Math.sin(t * 1.1) +
      0.01 * Math.sin(t * 0.73);
    const pitch =
      kind.lifts * share * Math.sign(along) +
      (0.012 + 0.008 * share) * Math.sin(t * (0.9 + 0.5 * share));
    const k = 1 - Math.exp(-SAILING.eases * 1.5 * dt);
    this.lean += (roll - this.lean) * k;
    this.trim += (pitch - this.trim) * k;
    this.roll = this.lean + this.rocks.roll;
    this.pitch = this.trim + this.rocks.pitch;
    this.lie();
  }

  /** One frame of going wherever it was knocked, until the water stops it. A
   *  hull slides on ahead a long way, and sideways hardly at all. */
  drift(dt: number): void {
    const {velocity, rocks} = this;
    const {carries, grips, rests, bumps} = SAILING;
    const [cos, sin] = [Math.cos(this.heading), Math.sin(this.heading)];
    const along =
      (velocity.x * cos - velocity.z * sin) * Math.exp(-carries * dt);
    const aside = (velocity.x * sin + velocity.z * cos) * Math.exp(-grips * dt);
    velocity.set(along * cos + aside * sin, 0, -along * sin + aside * cos);
    this.spin *= Math.exp(-bumps.spins * dt);
    this.move(dt);
    this.strike();
    this.rock(dt);
    const still =
      velocity.length() < rests &&
      Math.abs(this.spin) < rests / 4 &&
      Math.abs(rocks.roll) + Math.abs(rocks.rolling) < 0.01 &&
      Math.abs(rocks.pitch) + Math.abs(rocks.pitching) < 0.01;
    if (still) {
      this.drifting = false;
      velocity.set(0, 0, 0);
      this.spin = 0;
      this.fix();
    } else {
      this.draw(this.moored.size);
    }
  }

  /** Over and back again, less each time. */
  private rock(dt: number): void {
    const {rocks} = this;
    const {roll, pitch, fades} = SAILING.bumps.rock;
    const less = Math.exp(-fades * dt);
    rocks.rolling = (rocks.rolling - rocks.roll * roll * roll * dt) * less;
    rocks.pitching = (rocks.pitching - rocks.pitch * pitch * pitch * dt) * less;
    rocks.roll += rocks.rolling * dt;
    rocks.pitch += rocks.pitching * dt;
  }

  /** Whatever other boat it has gone into is knocked, and it is itself. */
  private strike(): void {
    for (const other of this.mates) {
      const reach = (this.long + other.long) / 2;
      if (
        other === this ||
        other.out ||
        Math.abs(other.x - this.x) > reach ||
        Math.abs(other.z - this.z) > reach
      ) {
        continue;
      }
      this.hit(other);
    }
  }

  /**
   * Two hulls that meet, as two heavy things on the water do. The push is
   * through the spot where they touch, and goes by how fast they came together
   * there and what each of them weighs: off the middle of one it mostly sends
   * it along, and out at an end it mostly swings it round.
   */
  private hit(other: Vessel): void {
    let deep = 0;
    let [nx, nz, px, pz] = [0, 0, 0, 0];
    const [ca, sa] = [Math.cos(this.heading), -Math.sin(this.heading)];
    const [cb, sb] = [Math.cos(other.heading), -Math.sin(other.heading)];
    for (const [a, ra] of this.stations) {
      const [ax, az] = [this.x + ca * a, this.z + sa * a];
      for (const [b, rb] of other.stations) {
        const [dx, dz] = [other.x + cb * b - ax, other.z + sb * b - az];
        const far = Math.hypot(dx, dz);
        const into = ra + rb - far;
        if (into > deep && far > 1e-4) {
          deep = into;
          [nx, nz] = [dx / far, dz / far];
          const at = ra - into / 2;
          [px, pz] = [ax + nx * at, az + nz * at];
        }
      }
    }
    const {slack, bounce, rubs} = SAILING.bumps;
    if (deep === 0) {
      return;
    }
    // From the middle of each to where they touch.
    const [ax, az] = [px - this.x, pz - this.z];
    const [bx, bz] = [px - other.x, pz - other.z];
    const [va, vb] = [this.velocity, other.velocity];
    const sx = vb.x + other.spin * bz - va.x - this.spin * az;
    const sz = vb.z - other.spin * bx - va.z + this.spin * ax;
    const parting = sx * nx + sz * nz;
    if (deep < slack && parting > -slack) {
      return;
    }
    if (!other.drifting) {
      other.cast();
    }
    /** How easily the spot they touch at is moved that way, by a push on each. */
    const gives = (x: number, z: number): number =>
      1 / this.mass +
      1 / other.mass +
      (az * x - ax * z) ** 2 / this.inertia +
      (bz * x - bx * z) ** 2 / other.inertia;
    if (parting < 0) {
      const much = (-(1 + bounce) * parting) / gives(nx, nz);
      // And along each other's sides they drag a little.
      const along = sz * nx - sx * nz;
      const most = rubs * much;
      const drag = clamp(-along / gives(-nz, nx), -most, most);
      const jx = nx * much - nz * drag;
      const jz = nz * much + nx * drag;
      this.shove(-jx, -jz, ax, az);
      other.shove(jx, jz, bx, bz);
      this.onBump(-parting, other);
    }
    // Out of each other, the lighter of them further; but all of it is this one
    // if the other is up against a quay.
    const share = this.mass / (this.mass + other.mass);
    const was = other.stuck();
    const by = Math.max(0, deep - slack / 2) * 0.6;
    other.x += nx * by * share;
    other.z += nz * by * share;
    let back = 1 - share;
    if (other.stuck() > was + 0.005) {
      other.x -= nx * by * share;
      other.z -= nz * by * share;
      back = 1;
    }
    const mine = this.stuck();
    this.x -= nx * by * back;
    this.z -= nz * by * back;
    if (this.stuck() > mine + 0.005) {
      this.x += nx * by * back;
      this.z += nz * by * back;
    }
  }

  /** How hard it is to swing round. */
  private get inertia(): number {
    return (this.mass * this.long * this.long) / 10;
  }

  /** Off its mooring, from a knock. */
  private cast(): void {
    this.drifting = this.astray = true;
    this.unseen = 0;
    this.velocity.set(0, 0, 0);
    this.spin = 0;
    Object.assign(this.rocks, LEVEL, {rolling: 0, pitching: 0});
    this.loosen();
  }

  /** A push, in kilos and metres a second, so far from the middle of it. */
  private shove(jx: number, jz: number, ox: number, oz: number): void {
    const {velocity, mass, rocks} = this;
    velocity.x += jx / mass;
    velocity.z += jz / mass;
    this.spin += (oz * jx - ox * jz) / this.inertia;
    // It is pushed at the rail, well over where the water has hold of it, so it
    // goes over away from that.
    const [cos, sin] = [Math.cos(this.heading), Math.sin(this.heading)];
    const {tips, most} = SAILING.bumps.rock;
    const over = ((jx * sin + jz * cos) / mass) * tips[0];
    const down = ((jx * cos - jz * sin) / mass) * tips[1];
    rocks.rolling = clamp(rocks.rolling + over, -most, most);
    rocks.pitching = clamp(rocks.pitching - down, -most / 3, most / 3);
  }

  /** As far as it can go, sliding along or swinging off whatever it meets. */
  private move(dt: number): void {
    const {velocity, waters, long} = this;
    const was = [this.x, this.z, this.heading] as const;
    const before = this.stuck();
    const {x0, z0, x1, z1} = waters.bounds;
    const edge = long;
    this.x = clamp(this.x + velocity.x * dt, x0 + edge, x1 - edge);
    this.z = clamp(this.z + velocity.z * dt, z0 + edge, z1 - edge);
    this.heading += this.spin * dt;
    // Out of things only as fast as it went into them, or a little faster: two
    // that are moored too close together are eased apart, and not with a jolt.
    const most = (velocity.length() * 0.6 + 0.5) * dt;
    let left = 0;
    for (let again = 0; again < 5; again++) {
      left = this.stuck(most);
      if (left === 0) {
        break;
      }
    }
    if (left > 0) {
      left = this.stuck();
    }
    // Not where there is no room for it; but one that has no room already may
    // always get out of there.
    if ((left > 0.1 && left >= before) || this.tooTall()) {
      [this.x, this.z, this.heading] = was;
      velocity.multiplyScalar(-0.15);
      this.spin *= -0.15;
    }
  }

  /** The mast does not go under a bridge. */
  private tooTall(): boolean {
    const {boat, size} = this.moored;
    if (!boat.mast) {
      return false;
    }
    const [at, top] = boat.mast;
    const x = this.x + Math.cos(this.heading) * at * size;
    const z = this.z - Math.sin(this.heading) * at * size;
    const over = this.waters.over(x, z);
    return over > SAILING.freeboard && over < top * size;
  }

  /** How far into things it is, all along it, metres; and with
   *  `most`, it is moved out of them by no more than that at each, which takes
   *  the speed that it had into them. Other boats only count with `boats`. */
  private stuck(most = 0, boats = false): number {
    const {velocity, stations, long} = this;
    let sum = 0;
    for (const [at, r] of stations) {
      const ox = Math.cos(this.heading) * at;
      const oz = -Math.sin(this.heading) * at;
      if (!this.feel(this.x + ox, this.z + oz, r, boats)) {
        continue;
      }
      const deep = Math.hypot(push.x, push.z);
      sum += Math.max(deep, push.deep);
      if (most === 0 || deep < 1e-4) {
        continue;
      }
      // Partly it goes over and partly it comes round, as it would.
      const heavy = (long * long) / 10;
      const twist = oz * push.x - ox * push.z;
      const share =
        1 / (1 + (twist * twist) / (heavy * deep * deep || Infinity));
      const slow = Math.min(1, most / deep);
      this.x += push.x * share * slow;
      this.z += push.z * share * slow;
      this.heading += (twist * slow) / (heavy + at * at);
      const [nx, nz] = [push.x / deep, push.z / deep];
      const into = velocity.x * nx + velocity.z * nz;
      if (into < 0) {
        velocity.x -= nx * into;
        velocity.z -= nz * into;
      }
    }
    return sum;
  }

  /** What a ball there is touching: false if nothing, or else the way out of
   *  it is in `push`. */
  private feel(x: number, z: number, r: number, boats: boolean): boolean {
    const {waters} = this;
    const deep = SAILING.draught;
    push.x = push.z = 0;
    // Quays and houses. Boats are not fixed as those are: see `hit`.
    ball.set(x, 0.7, z);
    solids.clear(ball, r, touch, boats);
    push.x = ball.x - x;
    push.z = ball.z - z;
    push.deep = Math.hypot(push.x, push.z);
    for (let k = 0; k < ROUND; k++) {
      const a = (k / ROUND) * Math.PI * 2;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      if (waters.shallow(x + dx * r, z + dz * r, deep)) {
        // How far in, by feeling for the edge of it from there to the middle.
        let [dry, wet] = [0, r];
        for (let n = 0; n < 6; n++) {
          const by = (dry + wet) / 2;
          if (waters.shallow(x + dx * (r - by), z + dz * (r - by), deep)) {
            dry = by;
          } else {
            wet = by;
          }
        }
        push.x -= dx * wet * 0.5;
        push.z -= dz * wet * 0.5;
        push.deep = Math.max(push.deep, wet);
      }
    }
    return push.deep > 0.004;
  }

  /** Puts it down on the water there, or near it if there is no room just
   *  there; and if there is none near it either it stays where it is. */
  puts(x: number, z: number): boolean {
    const was = [this.x, this.z, this.heading] as const;
    const {x0, z0, x1, z1} = this.waters.bounds;
    const edge = this.long;
    for (const off of SAILING.finds) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        this.x = clamp(x + Math.cos(a) * off, x0 + edge, x1 - edge);
        this.z = clamp(z + Math.sin(a) * off, z0 + edge, z1 - edge);
        this.heading = was[2] + a;
        if (this.stuck(0, true) === 0 && !this.tooTall()) {
          this.velocity.set(0, 0, 0);
          this.spin = 0;
          this.lie();
          return true;
        }
      }
    }
    [this.x, this.z, this.heading] = was;
    return false;
  }

  /** Puts it down on the water behind another and going along with it, as near
   *  as there is room for. Its place in the line is from 1. */
  comesAfter(how: Lie, velocity: THREE.Vector3, line: number): boolean {
    const was = [this.x, this.z, this.heading] as const;
    const {x0, z0, x1, z1} = this.waters.bounds;
    const edge = this.long;
    const {back, each, tries, aside} = SAILING.after;
    const [cos, sin] = [Math.cos(how.heading), Math.sin(how.heading)];
    this.heading = how.heading;
    for (let k = 0; k < tries; k++) {
      const u = -(back + each * (line - 1 + k / 2));
      for (const v of [0, aside, -aside]) {
        this.x = clamp(how.x + u * cos + v * sin, x0 + edge, x1 - edge);
        this.z = clamp(how.z - u * sin + v * cos, z0 + edge, z1 - edge);
        if (this.stuck(0, true) === 0 && !this.tooTall()) {
          this.velocity.copy(velocity).setY(0);
          this.spin = 0;
          this.lie();
          return true;
        }
      }
    }
    [this.x, this.z, this.heading] = was;
    return false;
  }

  private lie(): void {
    this.rise = 0.05 * Math.sin(this.time * 0.8);
    lieAs(this.matrix, this, this.moored.size);
    const {at, floor} = this.kind;
    const along = at[0] - SAILING.wheel.stands / this.moored.size;
    this.helm.set(along, floor, 0).applyMatrix4(this.matrix);
  }
}

const tilt = new THREE.Quaternion();
const LEVEL = {roll: 0, pitch: 0};
const stood = new THREE.Matrix4();

/** Where a boat is, and how it lies on the water. */
export type Lie = Readonly<
  Record<"x" | "rise" | "z" | "heading" | "pitch" | "roll", number>
>;

/** Puts a boat of that size as it says. */
export function lieAs(matrix: THREE.Matrix4, how: Lie, size: number): void {
  turnBy
    .setFromAxisAngle(UP as THREE.Vector3, how.heading)
    .multiply(tilt.setFromAxisAngle(ABEAM, how.pitch))
    .multiply(tilt.setFromAxisAngle(BOW, how.roll));
  matrix.compose(
    place.set(how.x, how.rise, how.z),
    turnBy,
    scale.setScalar(size),
  );
}
