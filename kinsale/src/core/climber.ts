import * as THREE from "three";
import {BUMP, CLIMB, FLY} from "../config";
import type {Glider, Solids, Touch} from "../world/solids";
import type {Stem} from "../world/stems";
import {stems} from "../world/stems";
import {ladders} from "../world/ladders";
import type {Ladder} from "../world/ladders";

// Climbing, for when there is gravity: see `gravity` in flyCamera.ts. They take
// hold of whatever they are pushed straight up against, go up, down and along
// it, and haul themselves over the top.

/** What they have hold of. */
interface Hold {
  /** Away from it, level, and one long. */
  x: number;
  z: number;
  /** A trunk or a post, which is gone round. */
  stem: Stem | null;
  /** The height of the top, if that is known beforehand. The top of a house
   *  is only found on getting there. */
  top: number;
  ladder?: Ladder;
}

/** Over the top, or up on to a deck: from where to where, and the share of it
 *  that is done. */
interface Haul {
  from: THREE.Vector3;
  to: THREE.Vector3;
  done: number;
  /** They still have hold of it afterwards: it was only a ledge. */
  holds: boolean;
  /** Out first and then up: something juts out over them. */
  round?: boolean;
}

/** The town, as it is to somebody climbing. */
interface Around {
  /** How high there is something to stand on, for eyes at a height of `y`. */
  under(x: number, z: number, y: number): number;
  /** The highest pier or bridge that is no higher than `most`. */
  deck(x: number, z: number, most: number): number;
}

export class Climber {
  private hold: Hold | null = null;
  private haul: Haul | null = null;
  /** Metres a second they are sliding down at, with the button held. */
  private sliding = 0;
  /** Metres climbed, for their hands and feet to go by. */
  gone = 0;
  private readonly touch: Touch = {x: 0, z: 0, solid: null};
  private readonly at = new THREE.Vector3();
  private readonly by = new THREE.Vector3();

  constructor(
    private readonly solids: Solids,
    private readonly glider: Glider,
    private readonly around: Around,
  ) {}

  /** Which way is out from what they have hold of; or null if nothing. */
  get out(): {readonly x: number; readonly z: number} | null {
    return this.hold;
  }

  /** How far they are to be drawn nearer to it than where their eyes are kept,
   *  metres. */
  get nearer(): number {
    return this.hold && !this.hold.stem && !this.hold.ladder && !this.haul
      ? 1
      : 0;
  }

  /** What they have hold of is a tree, or a post. */
  get stem(): Stem | null {
    return this.hold?.stem ?? null;
  }

  letGo(): void {
    this.hold = this.haul = null;
    this.sliding = 0;
  }

  /** Takes hold of a trunk or a post straight in front of them. */
  grabStem(p: THREE.Vector3, dx: number, dz: number): boolean {
    const feet = p.y - FLY.eyeHeight;
    const stem = stems.ahead(p.x, p.z, dx, dz, CLIMB.reach, CLIMB.aim);
    if (!stem || stem.top < feet + CLIMB.least) {
      return false;
    }
    const x = p.x - stem.x;
    const z = p.z - stem.z;
    const far = Math.hypot(x, z) || 1;
    this.take({x: x / far, z: z / far, stem, top: stem.top});
    return true;
  }

  /** Takes hold of a ladder, if they are going at one. */
  grabLadder(p: THREE.Vector3, dx: number, dz: number): boolean {
    const ladder = ladders.ahead(p, p.y - FLY.eyeHeight, dx, dz);
    if (!ladder) {
      return false;
    }
    const x = ladder.foot.x - ladder.head.x;
    const z = ladder.foot.z - ladder.head.z;
    const long = Math.hypot(x, z);
    this.take({x: x / long, z: z / long, stem: null, top: Infinity, ladder});
    return true;
  }

  /** Takes hold of the wall in front of them, if they are square on to it. */
  grabWall(p: THREE.Vector3, dx: number, dz: number, radius: number): boolean {
    const n = this.feel(p, -dx, -dz, radius);
    if (!n || n.x * dx + n.z * dz > -CLIMB.square) {
      return false;
    }
    this.take({x: n.x, z: n.z, stem: null, top: Infinity});
    return true;
  }

  /** Takes hold of a garden wall, which there is nothing solid about. */
  grabLow(dx: number, dz: number, top: number): void {
    this.take({x: -dx, z: -dz, stem: null, top});
  }

  /** Up against a wall that is this way out or so, if there is one: which way is
   *  out from it. `p` is moved close in to it. */
  against(
    p: THREE.Vector3,
    nx: number,
    nz: number,
    radius: number,
  ): {x: number; z: number} | null {
    const n = this.feel(p, nx, nz, radius);
    if (n) {
      p.x = this.at.x;
      p.z = this.at.z;
    }
    return n;
  }

  private take(hold: Hold): void {
    this.hold = hold;
    this.haul = null;
    this.sliding = 0;
  }

  /** Which way is out from a wall within reach, that is this way out or so.
   *  `at` is left up against it. */
  private feel(
    p: THREE.Vector3,
    nx: number,
    nz: number,
    radius: number,
  ): {x: number; z: number} | null {
    const {at, touch} = this;
    at.set(p.x - nx * CLIMB.feel, p.y, p.z - nz * CLIMB.feel);
    touch.x = touch.z = 0;
    touch.solid = null;
    const room = this.solids.clear(at, radius, touch);
    const long = Math.hypot(touch.x, touch.z);
    // Touched by `clear`, which TypeScript cannot see.
    const solid = touch.solid as Touch["solid"];
    if (!room || !solid || solid.slim || long < 1e-3) {
      return null;
    }
    return {x: touch.x / long, z: touch.z / long};
  }

  /**
   * One step. `wx` and `wz` are the way the stick is pushed, as far as it is
   * pushed: into the wall is up it, and away is down. False once they have no
   * hold any more, whether that is because they are up or because they are
   * not.
   */
  step(
    p: THREE.Vector3,
    wx: number,
    wz: number,
    lift: number,
    radius: number,
    dt: number,
  ): boolean {
    if (this.haul) {
      return this.hauling(p, this.haul, dt);
    }
    const {hold} = this;
    if (!hold) {
      return false;
    }
    const into = -(wx * hold.x + wz * hold.z);
    const along = -wx * hold.z + wz * hold.x;
    this.sliding =
      lift < 0
        ? Math.min(CLIMB.slides, this.sliding + CLIMB.slideFaster * dt)
        : 0;
    let up = Math.abs(into) > Math.abs(along) * 0.5 ? into * CLIMB.up : 0;
    if (lift !== 0) {
      up = lift > 0 ? CLIMB.up : -this.sliding;
    }
    const side = Math.abs(along) > 0.25 ? along * CLIMB.side : 0;
    this.gone += (Math.abs(up) > Math.abs(side) ? up : Math.abs(side)) * dt;
    const floor = this.around.under(p.x, p.z, p.y) + FLY.eyeHeight;
    if (up < 0 && p.y + up * dt <= floor) {
      p.y = floor;
      this.letGo();
      return false;
    }
    if (hold.ladder) {
      this.onLadder(p, hold, hold.ladder, up, dt);
      return true;
    }
    if (up > 0 && this.toDeck(p)) {
      return true;
    }
    if (hold.stem) {
      this.onStem(p, hold, hold.stem, up, side, dt);
      return true;
    }
    if (hold.top < Infinity) {
      p.y += up * dt;
      if (up > 0 && p.y - FLY.eyeHeight > hold.top - CLIMB.hands) {
        this.over(p, hold, 0, hold.top);
      }
      return true;
    }
    return this.onWall(p, hold, up, side, radius, dt);
  }

  private onLadder(
    p: THREE.Vector3,
    hold: Hold,
    {foot, head, off}: Ladder,
    up: number,
    dt: number,
  ): void {
    const L = CLIMB.ladder;
    p.y += Math.min(up, L.up) * dt;
    const t = (p.y - FLY.eyeHeight - foot.y) / (head.y - foot.y);
    const k = 1 - Math.exp(-CLIMB.settles * dt);
    p.x += (foot.x + (head.x - foot.x) * t + hold.x * L.off - p.x) * k;
    p.z += (foot.z + (head.z - foot.z) * t + hold.z * L.off - p.z) * k;
    if (up > 0 && p.y - FLY.eyeHeight > off.y - 0.5) {
      const to = off.clone().setY(off.y + FLY.eyeHeight);
      this.haul = {from: p.clone(), to, done: 0, holds: false};
    }
  }

  private onStem(
    p: THREE.Vector3,
    hold: Hold,
    stem: Stem,
    up: number,
    side: number,
    dt: number,
  ): void {
    const {at} = this;
    const far = Math.min(stem.thick, CLIMB.thickest) + CLIMB.off;
    const turn = Math.atan2(hold.z, hold.x) + (side * dt) / far;
    const x = Math.cos(turn);
    const z = Math.sin(turn);
    at.set(stem.x + x * far, p.y + up * dt, stem.z + z * far);
    // In to it over a moment, and not all at once.
    const k = 1 - Math.exp(-CLIMB.settles * dt);
    at.x = p.x + (at.x - p.x) * k;
    at.z = p.z + (at.z - p.z) * k;
    if (this.solids.free(at, 0.3) || !this.solids.free(p, 0.3)) {
      p.copy(at);
      hold.x = x;
      hold.z = z;
    }
    if (up > 0 && p.y - FLY.eyeHeight > stem.top - CLIMB.hands) {
      const to = new THREE.Vector3(stem.x, stem.top + FLY.eyeHeight, stem.z);
      if (this.solids.free(to, 0.3)) {
        this.haul = {from: p.clone(), to, done: 0, holds: false};
      } else {
        p.y = stem.top - CLIMB.hands + FLY.eyeHeight;
      }
    }
  }

  private onWall(
    p: THREE.Vector3,
    hold: Hold,
    up: number,
    side: number,
    radius: number,
    dt: number,
  ): boolean {
    const {by, at} = this;
    const was = p.y;
    by.set(-hold.z * side * dt, up * dt, hold.x * side * dt);
    this.glider.move(p, by, radius, false, dt);
    const n = this.feel(p, hold.x, hold.z, radius);
    if (n) {
      if (up > 0 && p.y - was < up * dt * 0.3 && this.round(p, hold, radius)) {
        return true;
      }
      p.x = at.x;
      p.z = at.z;
      const k = 1 - Math.exp(-CLIMB.settles * dt);
      const x = hold.x + (n.x - hold.x) * k;
      const z = hold.z + (n.z - hold.z) * k;
      const long = Math.hypot(x, z) || 1;
      hold.x = x / long;
      hold.z = z / long;
      return true;
    }
    if (up > 0 && this.over(p, hold, radius)) {
      return true;
    }
    if (up > 0) {
      // Something juts out up there. They stay where they are.
      p.y = was;
      if (this.feel(p, hold.x, hold.z, radius)) {
        return true;
      }
    }
    this.letGo();
    return false;
  }

  /** Out from under something that juts out over them, and on to the front of
   *  it, if that is not too far. */
  private round(p: THREE.Vector3, hold: Hold, radius: number): boolean {
    const {solids} = this;
    for (let s = 0.2; s <= CLIMB.round; s += 0.1) {
      const to = new THREE.Vector3(p.x + hold.x * s, p.y, p.z + hold.z * s);
      if (!solids.free(to, radius - 0.01)) {
        continue;
      }
      to.y += radius + 0.15;
      if (
        solids.free(to, radius - 0.01) &&
        this.feel(to, hold.x, hold.z, radius)
      ) {
        this.haul = {from: p.clone(), to, done: 0, holds: true, round: true};
        return true;
      }
    }
    return false;
  }

  /** Up on to a bridge or a pier that is just over their heads. */
  private toDeck(p: THREE.Vector3): boolean {
    const feet = p.y - FLY.eyeHeight;
    const deck = this.around.deck(p.x, p.z, feet + CLIMB.deck);
    if (deck < feet + 0.5) {
      return false;
    }
    // In over whatever runs along the edge of it.
    const to = new THREE.Vector3(p.x, deck + FLY.eyeHeight, p.z);
    if (
      !this.solids.clear(to, BUMP.closest, this.touch) ||
      Math.hypot(to.x - p.x, to.z - p.z) > CLIMB.inward ||
      this.around.deck(to.x, to.z, deck + 0.3) < deck - 0.3
    ) {
      return false;
    }
    this.haul = {from: p.clone(), to, done: 0, holds: false};
    return true;
  }

  /** Over the top of it, if there is room for them there. */
  private over(
    p: THREE.Vector3,
    hold: Hold,
    radius: number,
    least = -Infinity,
  ): boolean {
    for (const more of CLIMB.over) {
      const x = p.x - hold.x * (radius + more);
      const z = p.z - hold.z * (radius + more);
      const floor = this.around.under(x, z, p.y + CLIMB.above);
      const y = Math.max(floor, least, p.y - FLY.eyeHeight) + FLY.eyeHeight;
      const to = new THREE.Vector3(x, y, z);
      if (this.solids.free(to, BUMP.closest - 0.1)) {
        this.haul = {from: p.clone(), to, done: 0, holds: false};
        return true;
      }
    }
    // Or up on to a ledge of it, too narrow to stand on, with more wall over
    // that.
    for (let s = 0.2; radius > 0 && s < CLIMB.ledge; s += 0.2) {
      const to = p.clone();
      to.x -= hold.x * s;
      to.z -= hold.z * s;
      to.y += radius + 0.1;
      const wall = this.solids.topNear(
        to.x - hold.x * (radius + 0.2),
        to.z - hold.z * (radius + 0.2),
        0.01,
      );
      if (
        wall > to.y &&
        this.solids.free(to, radius - 0.01) &&
        this.feel(to, hold.x, hold.z, radius)
      ) {
        this.haul = {from: p.clone(), to, done: 0, holds: true};
        return true;
      }
    }
    return false;
  }

  private hauling(p: THREE.Vector3, h: Haul, dt: number): boolean {
    h.done = Math.min(1, h.done + dt / CLIMB.hauls);
    this.gone += CLIMB.up * dt;
    // Up first, and then in; or out from under it, and then up.
    const first = 1 - (1 - h.done) ** 2;
    const then = THREE.MathUtils.smoothstep(h.done, 0.35, 1);
    const [up, across] = h.round ? [then, first] : [first, then];
    p.set(
      h.from.x + (h.to.x - h.from.x) * across,
      h.from.y + (h.to.y - h.from.y) * up,
      h.from.z + (h.to.z - h.from.z) * across,
    );
    if (h.done === 1 && h.holds) {
      this.haul = null;
    } else if (h.done === 1) {
      this.letGo();
      return false;
    }
    return true;
  }
}
