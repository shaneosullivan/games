import * as THREE from "three";
import {BIKES, RACING} from "../config";
import type {Mount} from "../horses/herd";
import {Kart, KartParts, balance, partsOf, showKart} from "../kart/kart";
import {findLamps} from "../kart/lamps";
import {KartBody} from "../kart/physics";
import type {Machine} from "../kart/physics";
import {shadowPicture} from "../horses/herd";
import {Doing, Person} from "../person/person";
import {dress} from "../render/lit";
import type {Track} from "./track";

// Somebody to race against. They do not drive as the player does, with tyres
// that slide: they go along the track itself, as fast as each bend allows and
// over to the inside of it, so that they are never stuck behind a lamp post.
// What is seen is the same kart, turning its wheels as it would have to.

type Character = (typeof RACING.rivals)[number];

/** How the others go: in karts, or on bicycles. */
export type Rules = Pick<typeof RACING, "drives" | "together" | "bumps">;
export const rulesOf = ({bike}: Kart): Rules => (bike ? BIKES : RACING);

/** How fast each point can be gone past, with the braking for the next bend
 *  done by the time it comes. */
export function pace(track: Track, rules: Rules = RACING): Float32Array {
  const {corner, brake, top} = rules.drives;
  const {count: n, bend, step} = track;
  const fast = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let tight = 0;
    for (let m = -2; m <= 2; m++) {
      tight += Math.abs(bend[track.wrap(k + m)]) / 5;
    }
    // Some of a bend is straightened out by going across the road in it.
    fast[k] = Math.min(top, Math.sqrt(corner / Math.max(1e-4, tight * 0.85)));
  }
  for (const {s} of track.bales) {
    const {pace: most, sees} = RACING.bales;
    for (let m = -sees; m <= 6; m += step) {
      const k = track.wrap(Math.round((s + m) / step));
      fast[k] = Math.min(fast[k], most);
    }
  }
  for (let k = 2 * n - 1; k >= 0; k--) {
    const next = fast[(k + 1) % n];
    const here = k % n;
    fast[here] = Math.min(
      fast[here],
      Math.sqrt(next * next + 2 * brake * step),
    );
  }
  return fast;
}

/** Someone else on the track, for keeping clear of. */
export interface Racer {
  gone: number;
  off: number;
  v: number;
}

export class Rival implements Racer {
  readonly group = new THREE.Group();
  readonly body: KartBody;
  /** Their headlights. */
  readonly lamps: THREE.Object3D | null;
  private readonly rules: Rules;
  private readonly spec: Machine;
  /** Metres since the line, how far to the left, and metres a second. */
  gone = 0;
  off = 0;
  v = 0;
  /** When they got home, seconds, or 0. */
  time = 0;
  /** Where they are to stop after that, metres from the start. */
  parks = Infinity;
  private aside = 0;
  private readonly model: THREE.Object3D;
  private readonly shadow: THREE.Mesh;
  private readonly parts: KartParts;
  private readonly person: Person;
  private readonly mount: Mount;
  private readonly doing: Doing;

  constructor(
    readonly who: Character,
    kart: Kart,
    doing: Doing,
    private readonly floor: (x: number, z: number, y: number) => number,
  ) {
    const {spec} = kart;
    this.spec = spec;
    this.rules = rulesOf(kart);
    this.body = new KartBody(spec);
    this.model = new THREE.Group();
    this.model.add(...kart.looks!.children.map(o => o.clone(true)));
    recolour(this.model, "paint", who.paint);
    this.lamps = findLamps(this.model);
    this.parts = partsOf(this.model);
    // Copied in the middle of a bend, it would be straight ahead at an angle.
    this.parts.upright.copy(kart.upright);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(...spec.shade).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    this.shadow.renderOrder = 1;
    this.person = new Person(who.look);
    if (kart.helmet) {
      const helmet = kart.helmet.clone(true);
      recolour(helmet, "shell", 0xffffff);
      this.person.giveHat(helmet);
    } else {
      this.person.dressFor("helmet");
    }
    this.group.add(this.model, this.shadow, this.person.group);
    this.mount = {
      seat: new THREE.Vector3(),
      yaw: 0,
      tip: 0,
      speed: 0,
      kart: {
        fit: spec,
        shift: 0,
        cranks: 0,
        tuck: 0,
        foot: 0,
        frame: this.model.quaternion,
        at: this.model.position,
        steer: 0,
        gas: 0,
        brake: 0,
      },
    };
    this.doing = {
      ...doing,
      feet: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      size: 1,
      way: "foot",
      landed: Infinity,
      ready: false,
      skid: false,
      hop: 0,
      sprint: 0,
      slip: 0,
      tuck: 0,
      falls: false,
    };
  }

  /** On the grid. */
  place(track: Track, gone: number, off: number): void {
    Object.assign(this, {gone, off, v: 0, time: 0, aside: 0});
    this.body.y = 1000;
    this.stand(track, 0, 0, true);
    for (let k = 0; k < 40; k++) {
      this.sit(1 / 30);
    }
  }

  /**
   * One frame. `ahead` is how far in front of the player they are; `stop` is
   * where they are to have stopped by, if the race is over for them.
   */
  drive(
    track: Track,
    fast: Float32Array,
    others: ReadonlyArray<Racer>,
    ahead: number,
    stop: number,
    dt: number,
  ): void {
    const {skill, likes} = this.who;
    const {brake, pull, crosses} = this.rules.drives;
    const {over, eases, hurries} = this.rules.together;
    const i = track.wrap(Math.floor(this.gone / track.step));
    const far = Math.min(1, Math.abs(ahead) / over);
    const mood = ahead > 0 ? 1 - eases * far : 1 + hurries * far;
    let want = fast[i] * skill * mood;
    if (this.gone > stop - 60 && stop < Infinity) {
      want = Math.min(want, Math.sqrt(2 * 4 * Math.max(0, stop - this.gone)));
    }

    // Over to the inside of the bend that is coming.
    let coming = 0;
    for (let k = 2; k < 12; k++) {
      coming += track.bend[track.wrap(i + k)] / 10;
    }
    // Round any bales as well, from a good way before them.
    const {bales} = RACING;
    const [wideLeft, wideRight] = track.through(i, bales.sees);
    const weaving = Math.min(wideLeft, wideRight) < 1.5;
    const left = weaving ? wideLeft - 1.25 : Math.max(0, wideLeft - 1.25);
    const right = weaving ? wideRight - 1.25 : Math.max(0, wideRight - 1.25);
    const lean = THREE.MathUtils.clamp(coming * 32 + likes, -0.85, 0.85);
    let goal = lean > 0 ? lean * left : lean * right;
    for (const o of others) {
      const gap = o.gone - this.gone;
      if (o === this || gap < -1 || gap > 7 + this.v * 0.4) {
        continue;
      }
      const beside = o.off - goal;
      if (Math.abs(beside) < 1.55 && this.v > o.v - 1.5) {
        // Round them, on whichever side there is more room for it.
        goal = left - o.off > o.off + right ? o.off + 1.6 : o.off - 1.6;
        if (goal > left || goal < -right) {
          want = Math.min(want, o.v + (gap - 3) * 0.5);
        }
      }
    }
    goal = THREE.MathUtils.clamp(goal, -right, left);
    const most = (weaving ? bales.crosses : crosses) * Math.min(1, this.v / 5);
    const rate = THREE.MathUtils.clamp(
      (goal - this.off) * (weaving ? 2.6 : 1.6),
      -most,
      most,
    );
    this.aside += (rate - this.aside) * (1 - Math.exp(-4 * dt));
    this.off += this.aside * dt;

    want = Math.max(0, want);
    const was = this.v;
    this.v = THREE.MathUtils.clamp(
      want,
      this.v - brake * 1.3 * dt,
      // Pulling less and less, as the engine of the player's does.
      this.v + Math.min(pull, 78 / Math.max(1, this.v)) * dt,
    );
    if (this.v < 0.05 && want < 0.05) {
      this.v = 0;
    }
    this.gone += (this.v * dt) / Math.max(0.5, 1 - this.off * track.bend[i]);
    if (this.group.visible) {
      this.stand(track, dt, this.v - was, false);
      this.sit(dt);
    } else {
      // Nobody is looking: only where it is.
      const {x, z} = track.at(this.gone, this.off);
      Object.assign(this.body, {x, z});
    }
  }

  /** One frame of being where another screen has it, which is the one that is
   *  driving it. It is eased there, as that is only heard now and then. */
  led(track: Track, to: Racer, dt: number): void {
    const k = 1 - Math.exp(-RACING.shared.eases * dt);
    const was = this.v;
    const wasOff = this.off;
    this.v = to.v;
    this.gone += to.v * dt;
    const far = to.gone - this.gone;
    this.gone += Math.abs(far) > RACING.shared.jump ? far : far * k;
    this.off += (to.off - this.off) * k;
    if (dt > 0) {
      const aside = (this.off - wasOff) / dt;
      this.aside += (aside - this.aside) * (1 - Math.exp(-4 * dt));
    }
    if (this.group.visible) {
      this.stand(track, dt, this.v - was, false);
      this.sit(dt);
    } else {
      const {x, z} = track.at(this.gone, this.off);
      Object.assign(this.body, {x, z});
    }
  }

  /** No further to one side than there is room for. */
  keep(track: Track, off: number): number {
    const i = track.wrap(Math.floor(this.gone / track.step));
    return THREE.MathUtils.clamp(
      off,
      1.1 - track.room[1][i],
      track.room[0][i] - 1.1,
    );
  }

  /** Puts the kart where all that has it. */
  private stand(track: Track, dt: number, faster: number, at: boolean): void {
    const {body, v, spec} = this;
    const {x, z, yaw, i} = track.at(this.gone, this.off);
    const bend = track.bend[i];
    body.x = x;
    body.z = z;
    body.yaw = yaw + Math.atan2(this.aside, Math.max(4, v));
    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    body.vx = -sin * v;
    body.vz = -cos * v;
    const lock = Math.atan(2 * spec.axles * bend) + this.aside * 0.03;
    body.lock += (lock - body.lock) * (at ? 1 : 1 - Math.exp(-8 * dt));
    body.locks[0] = body.locks[1] = body.lock;
    body.turnedFront += (v / spec.wheels.front) * dt;
    body.turnedBack += (v / spec.wheels.back) * dt;
    body.gas = faster >= 0 && v > 0 ? 1 : 0;
    body.braking = faster < -0.01 ? 1 : 0;
    const high = body.wheels.map(w =>
      this.floor(x - sin * w.a - cos * w.b, z - cos * w.a + sin * w.b, body.y),
    );
    const [fl, fr, bl, br] = high;
    const y = (fl + fr + bl + br) / 4;
    const pitch = Math.atan((fl + fr - bl - br) / (4 * spec.axles));
    const roll = Math.atan(
      (fl + bl - fr - br) / (2 * (spec.track.front + spec.track.back)),
    );
    const k = at ? 1 : 1 - Math.exp(-spec.settle * dt);
    body.y = at ? y : body.y + (y - body.y) * Math.min(1, k * 1.6);
    body.pitch += (pitch - body.pitch) * k;
    body.roll += (roll - body.roll) * k;
    balance(body, at ? 0 : Math.atan((v * v * bend) / spec.gravity), dt);
    showKart(body, this.model, this.shadow, this.mount, this.parts);
  }

  private sit(dt: number): void {
    const {doing, body} = this;
    doing.feet.set(body.x, body.y, body.z);
    doing.velocity.set(body.vx, 0, body.vz);
    doing.yaw = body.yaw;
    this.person.update(doing, dt, this.mount);
  }

  /** Not drawn from too far off to be made out. */
  seen(eye: THREE.Vector3): void {
    const {x, z} = this.body;
    this.group.visible =
      Math.hypot(x - eye.x, z - eye.z) < RACING.rivalSeenFrom;
  }
}

/** Gives everything made of one thing a colour of its own. */
export function recolour(
  root: THREE.Object3D,
  name: string,
  colour: number,
): void {
  root.traverse(o => {
    if (o instanceof THREE.Mesh) {
      const was = o.material as THREE.MeshStandardMaterial;
      if (was.name === name) {
        const made = was.clone();
        made.color.set(colour);
        // A copy leaves behind the light and weather of the town.
        o.material = dress(made);
      }
    }
  });
}
