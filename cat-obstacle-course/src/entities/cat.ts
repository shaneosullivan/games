import * as THREE from "three";
import {BUMP, CAT, HOUSE, SPLASH, SPRINGS, TRIP, WEB, LOOSE} from "../config";
import {JOINTS, LEGS} from "../cat/bones";
import {Rig} from "../cat/rig";
import {lastBreed} from "../cat/breeds";
import type {Playing} from "./piano";
import {softSpot} from "../render/spot";
import {House, type Pool} from "../world/house";
import type {Solid} from "../world/kit";
import type {Mover} from "../world/movers";

const TAU = Math.PI * 2;

/** An angle difference the short way round. */
function shortest(from: number, to: number): number {
  return ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;
}

/** What happened to it this step, for the game to make a noise about. */
export interface CatEvents {
  jumped: boolean;
  /** How fast it was coming down, if it has landed. */
  thump: number;
  /** Has trodden on something it should not have. */
  hurt: boolean;
  /** Has its claws in a curtain. */
  climbing: boolean;
  landed: boolean;
  bumped: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * The cat: how it moves, what it can stand on, and what it looks like.
 *
 * It collides as an upright box, square to the house whichever way it faces,
 * so that turning round on a stool can never push it off one.
 */
export class Cat {
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  /** Zero is facing the camera; the house runs the other way. */
  heading = Math.PI;
  grounded = true;
  /** Head down in the bowl. */
  eating = false;
  /** Going down in the water. */
  sinking = false;
  /** Down in the washing, with only its eyes out: see peek.ts. */
  hidden = false;
  private nestled = 0;
  /** Paws on the piano. */
  playing: Playing | null = null;

  private readonly prev = new THREE.Vector3();
  private prevHeading = Math.PI;
  private standingOn: Solid | null = null;
  private sinceGround = 0;
  private wanted = 0;
  private dazed = 0;
  private rest = 0;
  /** How far it still has to be seen climbing. */
  private climb = 0;
  /** It has been pricked, and has not been off the towels since. */
  private pricked = false;
  private breath = 0;
  /** What it last landed on was a mattress. */
  private sprung = false;
  /** The curtain, or the wall, it has its claws in. */
  private cloth: Solid | null = null;
  /** It is on the far side of it. */
  private behind = false;

  readonly rig = new Rig(lastBreed());
  /** A dark spot straight below, so you can see where you will come down. */
  readonly spot: THREE.Mesh;

  constructor() {
    this.group.add(this.rig.group);
    this.spot = softSpot(1.7, 1.7);
    // On top of the water and the floor's own shading.
    this.spot.renderOrder = 3;
  }

  place(x: number, y: number, d: number): void {
    this.position.set(x, y, -d);
    this.prev.copy(this.position);
    this.spot.position.set(x, House.floorAt(d) + 0.075, -d);
    this.velocity.set(0, 0, 0);
    this.heading = this.prevHeading = Math.PI;
    const floor = House.floorAt(d);
    this.grounded = y <= floor;
    this.standingOn = this.cloth = null;
    this.sinceGround = this.grounded ? 0 : 1;
    this.breath = 0;
    this.wanted = this.dazed = this.rest = this.climb = 0;
    this.eating = this.sinking = this.hidden = this.pricked = false;
    this.nestled = 0;
    this.playing = null;
    this.group.rotation.y = this.heading;
    this.rig.reset();
    this.group.visible = this.spot.visible = true;
  }

  /** All at once, for when nobody is looking. */
  turn(heading: number): void {
    this.heading = this.prevHeading = this.group.rotation.y = heading;
  }

  askJump(): void {
    this.wanted = CAT.remember;
  }

  /** The dog has got it. It is only being licked, but it does not know that.
   *  Caught on its way down, it still has the rest of the way to go. */
  pounced(): void {
    this.velocity.set(0, Math.min(0, this.velocity.y), 0);
    this.cloth = null;
    this.dazed = 1;
  }

  /** Something has landed on its head. */
  bonk(): void {
    const v = this.velocity;
    v.set(0, Math.min(0, v.y), 0);
    this.cloth = null;
    this.wanted = 0;
    this.dazed = TRIP.dazed;
  }

  /** Flat out on the floor, and in no state to go anywhere. */
  flatten(lies: number, winded: number): void {
    this.velocity.set(0, 0, 0);
    this.dazed = Math.max(this.dazed, winded);
    this.wanted = 0;
    this.rig.splat(lies);
  }

  /** Its paws go one way and it goes the other. It keeps sliding. */
  slip(lies: number, skids: number): void {
    const v = this.velocity;
    const going = Math.hypot(v.x, v.z) || 1;
    v.set((v.x / going) * skids, 0, (v.z / going) * skids);
    this.dazed = lies;
    this.wanted = 0;
    this.rig.splat(lies);
  }

  /** Where its four paws are, more or less: how it would be standing. */
  private readonly feet = LEGS.map(() => new THREE.Vector3());
  get paws(): ReadonlyArray<THREE.Vector3> {
    LEGS.forEach((leg, i) => {
      const [x, , z] = JOINTS[`${leg}3`].at;
      this.feet[i]
        .set(x, 0, z)
        .multiplyScalar(CAT.size)
        .applyAxisAngle(UP, this.heading)
        .add(this.position);
    });
    return this.feet;
  }

  /** Thrown, straight up. It can still steer. */
  fling(up: number): void {
    this.velocity.y = up;
    this.grounded = false;
    this.standingOn = null;
  }

  /** Nothing else is to happen to it until it has got its bearings. */
  spare(): void {
    this.rest = BUMP.rest;
  }

  /** Turns to look at something it is standing next to. */
  face(what: THREE.Vector3): void {
    this.velocity.set(0, 0, 0);
    const p = this.position;
    const to = Math.atan2(what.x - p.x, what.z - p.z);
    this.heading += shortest(this.heading, to) * 0.2;
  }

  /** Held fast, facing `way`, and not at all pleased about it. Its legs go,
   *  and it does not. */
  tangle(way: number, wriggle: number): void {
    this.hold();
    this.velocity.set(0, 0, WEB.wriggle * 8);
    this.cloth = null;
    this.wanted = 0;
    this.heading = way + wriggle * WEB.wriggle;
  }

  /** And off it goes again. */
  untangle(): void {
    this.velocity.set(0, 0, 0);
  }

  /** Shuffles along to exactly here, and faces down the house. */
  settle(x: number, d: number, dt: number): void {
    const ease = 1 - Math.exp(-7 * dt);
    const p = this.position;
    p.x += (x - p.x) * ease;
    p.z += (-d - p.z) * ease;
    this.heading += shortest(this.heading, Math.PI) * ease;
  }

  /** Part way, from 0 to 1, through a hop from one place to another. */
  hop(
    from: THREE.Vector3,
    to: THREE.Vector3,
    arc: number,
    t: number,
    facing = Math.PI,
  ): void {
    this.hold();
    this.position.lerpVectors(from, to, t);
    this.position.y += Math.sin(t * Math.PI) * arc;
    this.velocity.set(0, Math.cos(t * Math.PI) * 5, 0);
    this.heading += shortest(this.heading, facing) * 0.2;
    this.grounded = t >= 1;
    if (this.grounded) {
      this.velocity.set(0, 0, 0);
    }
  }

  isOn(what: Solid | null): boolean {
    return what !== null && this.standingOn === what;
  }

  /** For when the game has hold of it: nothing moves between two steps. */
  hold(): void {
    this.prev.copy(this.position);
    this.prevHeading = this.heading;
  }

  /** In it goes: quickly at first, and then the water has hold of it. */
  sink(dt: number, pool: Pool): void {
    this.hold();
    const p = this.position;
    const v = this.velocity;
    if (!this.sinking) {
      this.sinking = true;
      this.grounded = false;
      this.standingOn = null;
      this.dazed = 0;
      v.y = Math.max(-SPLASH.plunge, Math.min(v.y, -SPLASH.sink));
      this.spot.visible = false;
    }
    const slow = 1 - Math.exp(-SPLASH.drag * dt);
    v.x -= v.x * slow;
    v.z -= v.z * slow;
    v.y += (-SPLASH.sink - v.y) * slow;
    p.addScaledVector(v, dt);
    p.y = Math.max(pool.bottom, p.y);
    // Away from the sides, or its nose would go through them.
    const wide = HOUSE.half - SPLASH.margin;
    const x = Math.max(-wide, Math.min(wide, p.x));
    const z = Math.max(
      -pool.d1 + SPLASH.margin,
      Math.min(-pool.d0 - SPLASH.margin, p.z),
    );
    p.x += (x - p.x) * slow;
    p.z += (z - p.z) * slow;
  }

  /** `wx`, `wz` are the way it is being asked to go, no longer than 1. */
  update(
    dt: number,
    wx: number,
    wz: number,
    solids: ReadonlyArray<Solid>,
    movers: ReadonlyArray<Mover>,
  ): CatEvents {
    this.hold();
    const events = {
      jumped: false,
      hurt: false,
      climbing: false,
      landed: false,
      thump: 0,
      bumped: false,
    };
    const p = this.position;
    const v = this.velocity;
    this.wanted = Math.max(0, this.wanted - dt);
    this.rest = Math.max(0, this.rest - dt);
    this.dazed = Math.max(0, this.dazed - dt);

    // Whatever it is riding takes it along first.
    if (this.standingOn) {
      p.x += this.standingOn.dx;
      p.z += (this.standingOn.belt ?? 0) * dt;
    }

    if (this.dazed > 0) {
      const keep = Math.max(0, 1 - BUMP.fade * dt);
      v.x *= keep;
      v.z *= keep;
    } else {
      // Just enough to be on top of it, until it has its breath back.
      const speed = this.breath > 0 ? 1.6 : CAT.speed;
      const ax = wx * speed - v.x;
      const az = wz * speed - v.z;
      const gap = Math.hypot(ax, az);
      const slowing = ax * v.x + az * v.z < 0;
      const rate =
        (!this.grounded ? CAT.airAccel : slowing ? CAT.brake : CAT.accel) * dt;
      const share = gap > rate ? rate / gap : 1;
      v.x += ax * share;
      v.z += az * share;
      if (Math.hypot(wx, wz) > 0.1) {
        const turn = shortest(this.heading, Math.atan2(wx, wz));
        this.heading += turn * Math.min(1, CAT.turnRate * dt);
      }
    }

    this.sinceGround = this.grounded ? 0 : this.sinceGround + dt;
    if (this.wanted > 0 && this.sinceGround < CAT.coyote && !this.dazed) {
      v.y = CAT.jump * (this.sprung ? SPRINGS.boost : 1);
      this.sprung = false;
      this.wanted = 0;
      // Used up, or a second press inside the coyote time jumps off nothing.
      this.sinceGround = CAT.coyote;
      this.grounded = false;
      events.jumped = true;
    }
    this.breath = Math.max(0, this.breath - dt);
    const held = this.cloth;
    this.cloth = this.grab(solids, wz);
    if (held && !this.cloth && p.y > held.y1 - 0.5) {
      this.breath = CAT.breath;
    }
    if (this.cloth && this.behind) {
      this.backDown(this.cloth, wz);
    } else if (this.cloth) {
      this.haul(wz);
    } else {
      v.y -= CAT.gravity * dt;
    }

    // Things that move may have moved into it: they shove or nudge it aside.
    for (const s of solids) {
      if (s.dx !== 0 && this.overlaps(s) && s.y1 - p.y > CAT.stepUp) {
        const mid = (s.x0 + s.x1) / 2;
        p.x = p.x > mid ? s.x1 + CAT.half + 0.001 : s.x0 - CAT.half - 0.001;
        if (s.shoves) {
          events.bumped = this.shove(mid, (s.z0 + s.z1) / 2) || events.bumped;
        }
      }
    }
    for (const m of movers) {
      if (m.radius > 0) {
        // Something long is only ever as far off as the nearest of it.
        const nearest = m.x + Math.max(-m.wide, Math.min(m.wide, p.x - m.x));
        const dx = p.x - nearest;
        const dz = p.z + m.d;
        const near = m.radius + CAT.half * 0.7;
        const over = p.y > m.y + m.radius * 2;
        const under = p.y + CAT.height < m.y;
        if (Math.hypot(dx, dz) < near && !over && !under) {
          events.bumped = this.shove(nearest, -m.d) || events.bumped;
        }
      }
    }

    // One direction at a time, which is what lets it slide along a wall.
    events.bumped = this.slide("x", dt, solids) || events.bumped;
    events.bumped = this.slide("z", dt, solids) || events.bumped;
    const wall = HOUSE.half - CAT.half;
    p.x = Math.max(-wall, Math.min(wall, p.x));
    p.z = -House.clampD(-p.z);

    // Down, or up. Only the floor under it and the tops of things matter.
    const was = p.y;
    p.y += v.y * dt;
    const before = this.grounded;
    this.grounded = false;
    this.standingOn = null;
    let floor = House.floorAt(-p.z);
    for (const s of solids) {
      if (!this.above(s)) {
        continue;
      }
      if (s.y1 <= was + 0.001 && s.y1 >= floor) {
        floor = s.y1;
        if (p.y <= floor) {
          this.standingOn = s;
        }
      } else if (
        v.y > 0 &&
        was + CAT.height <= s.y0 &&
        p.y + CAT.height > s.y0
      ) {
        p.y = s.y0 - CAT.height;
        v.y = 0;
      }
    }
    if (p.y <= floor) {
      p.y = floor;
      if (!before && v.y < -3) {
        events.landed = true;
        events.thump = -v.y;
        this.rig.land(-v.y);
      }
      const fall = -v.y;
      v.y = 0;
      this.grounded = true;
      this.sprung = !!this.standingOn?.springs;
      if (this.sprung && !before && fall > SPRINGS.least) {
        v.y = Math.min(SPRINGS.most, fall * SPRINGS.back);
        this.grounded = false;
        this.standingOn = null;
        // Going up again already, but a jump now is still a jump off the bed.
        this.sinceGround = -SPRINGS.grace;
      }
      if (this.standingOn?.hurts && this.rest === 0) {
        events.hurt = true;
        this.yelp(this.standingOn);
      }
      // Once for each time it goes on them, however long it stays to dance.
      if (!this.standingOn?.prickly) {
        this.pricked = false;
      } else if (!this.pricked && this.rest === 0) {
        this.pricked = events.hurt = true;
        this.rest = BUMP.rest;
      }
    }
    this.spot.position.set(p.x, floor + 0.075, p.z);

    events.climbing = this.cloth !== null;
    return events;
  }

  /** Is there a curtain right in front of it to hold on to? Pulling away
   *  lets go. */
  private grab(solids: ReadonlyArray<Solid>, wz: number): Solid | null {
    const p = this.position;
    this.behind = false;
    if (this.grounded || this.dazed > 0) {
      return null;
    }
    // Off the top of a climbing wall and not in the middle of a leap: round it
    // turns, and hangs on to the back.
    const past = (s: Solid): number => s.z0 - (p.z + CAT.half);
    const back =
      this.velocity.y <= CAT.climb &&
      solids.find(
        s =>
          s.rock &&
          p.x > s.x0 &&
          p.x < s.x1 &&
          past(s) > -0.06 &&
          past(s) < CAT.clutch &&
          p.y < s.y1 - 0.02 &&
          p.y + CAT.height > s.y0,
      );
    if (back) {
      this.behind = true;
      return back;
    }
    if (wz > 0.4) {
      return null;
    }
    const gap = (s: Solid): number => p.z - CAT.half - s.z1;
    return (
      solids.find(
        s =>
          s.climbs &&
          p.x > s.x0 &&
          p.x < s.x1 &&
          Math.abs(gap(s)) < 0.06 &&
          p.y < s.y1 &&
          p.y + CAT.height > s.y0,
      ) ?? null
    );
  }

  /** Up it, or slowly back down. A press of the button is a bound. */
  private haul(wz: number): void {
    const v = this.velocity;
    v.y = wz < -0.2 ? CAT.climb : -CAT.slip;
    if (this.wanted > 0) {
      v.y = CAT.climb * 2;
    }
    // Hand over hand, sideways, is easier on rock than on a curtain.
    v.x *= this.cloth?.rock ? 0.86 : 0.7;
    this.heading += shortest(this.heading, Math.PI) * 0.3;
  }

  /** Tail first down the far side of the climbing wall: on the way it is going
   *  is down, and back is up again. The button lets go. */
  private backDown(s: Solid, wz: number): void {
    const p = this.position;
    const v = this.velocity;
    if (this.wanted > 0) {
      this.cloth = null;
      this.wanted = 0;
      // Clear of it, or it would only take hold again.
      p.z = s.z0 - CAT.half - CAT.clutch - 0.01;
      v.set(v.x, 0, -CAT.speed * 0.5);
      return;
    }
    p.z += (s.z0 - CAT.half - 0.01 - p.z) * 0.25;
    v.z = 0;
    v.x *= 0.86;
    v.y = wz < -0.2 ? -CAT.climbDown : wz > 0.2 ? CAT.climb : -CAT.slip;
    this.heading += shortest(this.heading, 0) * 0.3;
  }

  private above(s: Solid): boolean {
    const p = this.position;
    const h = CAT.half;
    return p.x + h > s.x0 && p.x - h < s.x1 && p.z + h > s.z0 && p.z - h < s.z1;
  }

  private overlaps(s: Solid): boolean {
    const y = this.position.y;
    return this.above(s) && y < s.y1 - 0.001 && y + CAT.height > s.y0;
  }

  /** Moves along one axis and stops at anything too tall to step onto. */
  private slide(
    axis: "x" | "z",
    dt: number,
    solids: ReadonlyArray<Solid>,
  ): boolean {
    const p = this.position;
    const v = this.velocity;
    const step = v[axis] * dt;
    p[axis] += step;
    let bumped = false;
    for (const s of solids) {
      if (!this.overlaps(s)) {
        continue;
      }
      if (s.y1 - p.y <= CAT.stepUp && this.clearAt(s.y1, solids)) {
        this.climb += s.y1 - p.y;
        p.y = s.y1;
        v.y = Math.max(0, v.y);
        continue;
      }
      if (axis === "z" && this.rounds(s, dt, solids)) {
        // Held where it was until it is clear of it, but still running.
        p.z -= step;
        break;
      }
      const lo = axis === "x" ? s.x0 : s.z0;
      const hi = axis === "x" ? s.x1 : s.z1;
      p[axis] = step > 0 ? lo - CAT.half - 0.001 : hi + CAT.half + 0.001;
      v[axis] = 0;
      if (s.shoves) {
        bumped = this.shove((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2) || bumped;
      }
    }
    return bumped;
  }

  /**
   * Eases it round a door post or the corner of a box it has only clipped.
   *
   * Only sideways, which is what running through the house needs: easing it
   * forwards could put it in a pool. And never off what it is standing on.
   */
  private rounds(s: Solid, dt: number, solids: ReadonlyArray<Solid>): boolean {
    const p = this.position;
    const v = this.velocity;
    const left = p.x + CAT.half - s.x0;
    const right = s.x1 - (p.x - CAT.half);
    const over = Math.min(left, right);
    const way = left < right ? -1 : 1;
    // Not if it is being steered into it, or knocked.
    if (
      !this.grounded ||
      this.dazed > 0 ||
      s.shoves ||
      s.dx !== 0 ||
      over > CAT.corner ||
      v.x * way < -1
    ) {
      return false;
    }
    const was = p.x;
    p.x += way * Math.min(over + 0.001, CAT.round * dt);
    const fits =
      Math.abs(p.x) <= HOUSE.half - CAT.half &&
      (!this.standingOn || this.above(this.standingOn)) &&
      !solids.some(o => o !== s && this.overlaps(o) && o.y1 - p.y > CAT.stepUp);
    if (!fits) {
      p.x = was;
    }
    return fits;
  }

  /** Is there room to be standing here at this height? Without asking, a cat
   *  could step up onto a ledge and into the wall behind it. */
  private clearAt(y: number, solids: ReadonlyArray<Solid>): boolean {
    return !solids.some(
      s => this.above(s) && y < s.y1 - 0.001 && y + CAT.height > s.y0,
    );
  }

  /** Knocked away from a point. Says whether it counted. */
  /** Straight up, and off whichever side of it is nearer. */
  private yelp(s: Solid): void {
    const p = this.position;
    const near = p.z - s.z0 < s.z1 - p.z ? -1 : 1;
    this.velocity.set(0, BUMP.hop, near * BUMP.yelp);
    this.grounded = false;
    this.standingOn = null;
    this.dazed = BUMP.dazed;
    this.rest = BUMP.rest;
    this.sinceGround = CAT.coyote;
  }

  /** Wet through! Out it jumps, along the house. Says whether it counted. */
  soak(push: number): boolean {
    if (this.rest > 0) {
      return false;
    }
    this.velocity.set(0, BUMP.lift, push);
    this.grounded = false;
    this.standingOn = null;
    this.dazed = BUMP.dazed;
    this.rest = BUMP.rest;
    this.rig.shake();
    return true;
  }

  /** Something hot has gone over its paws: back it jumps from it. Says
   *  whether it counted. */
  scald(fromX: number, fromZ: number): boolean {
    return this.shove(fromX, fromZ);
  }

  private shove(fromX: number, fromZ: number): boolean {
    if (this.rest > 0) {
      return false;
    }
    const p = this.position;
    const away = Math.atan2(p.x - fromX, p.z - fromZ);
    this.velocity.set(
      Math.sin(away) * BUMP.push,
      BUMP.lift,
      Math.cos(away) * BUMP.push,
    );
    this.grounded = false;
    this.standingOn = null;
    this.dazed = BUMP.dazed;
    this.rest = BUMP.rest;
    return true;
  }

  // ---- the look of it -----------------------------------------------------

  /** `interest` is something worth turning its head for, in the world. */
  render(alpha: number, dt: number, interest: THREE.Vector3 | null): void {
    this.group.position.lerpVectors(this.prev, this.position, alpha);
    // Climbing onto something low is one jump of the numbers; the eye gets to
    // see the cat step up it.
    this.climb *= Math.exp(-14 * dt);
    this.nestled +=
      ((this.hidden ? LOOSE.nestle : 0) - this.nestled) *
      (1 - Math.exp(-12 * dt));
    this.group.position.y -= this.climb + this.nestled;
    const heading =
      this.prevHeading + shortest(this.prevHeading, this.heading) * alpha;
    const turned = shortest(this.group.rotation.y, heading);
    this.group.rotation.y = heading;

    let look: number | null = null;
    if (interest) {
      const at = this.group.position;
      const off = shortest(
        heading,
        Math.atan2(interest.x - at.x, interest.z - at.z),
      );
      // Not over its own shoulder.
      look = Math.abs(off) < 1.7 ? off : null;
    }
    this.rig.update(dt, {
      // In the rig's own units, or a bigger cat's paws would slide.
      speed:
        this.dazed > 0
          ? 0
          : Math.hypot(this.velocity.x, this.velocity.z) / CAT.size,
      turning: dt > 0 ? Math.max(-9, Math.min(9, turned / dt)) : 0,
      grounded: this.grounded,
      rising: this.velocity.y,
      dazed: this.dazed > 0,
      eating: this.eating,
      sinking: this.sinking,
      climbing: this.cloth !== null,
      prickled: this.grounded && !!this.standingOn?.prickly,
      playing: this.playing,
      interest: look,
    });
  }
}
