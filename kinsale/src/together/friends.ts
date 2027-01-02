import * as THREE from "three";
import {HORSES, SAILING, TOGETHER} from "../config";
import type {Balloon} from "../balloon/balloon";
import type {Balloons} from "../balloon/field";
import {t} from "../core/words";
import {
  type Mount,
  type Steed,
  type Up,
  carryOn,
  shadowPicture,
} from "../horses/herd";
import type {Coat} from "../horses/coat";
import {Horse} from "../horses/horse";
import {Wake} from "../play/spray";
import {Deck} from "../sailing/deck";
import type {Fleet} from "../sailing/fleet";
import type {Plume} from "../sailing/plume";
import {Rig} from "../sailing/rig";
import {type Lie, type Vessel, lieAs} from "../sailing/vessel";
import type {Garage} from "../kart/garage";
import {type Kart, type KartParts, partsOf, showKart} from "../kart/kart";
import {KartBody} from "../kart/physics";
import {Person} from "../person/person";
import {recolour} from "../racing/rival";
import {NameTag} from "../ui/nameTag";
import type {Party, Someone} from "./party";
import {
  type RideKind,
  type State,
  between,
  doingOf,
  has,
  kitOf,
  newDoing,
  newState,
  onFrom,
  rideOn,
} from "./state";

const spot = new THREE.Vector3();

/** What there is to ask about this player's own town. */
export interface Here {
  /** The height of whatever is underfoot there, coming from `y`. */
  floor(x: number, z: number, y: number): number;
  garage: Garage;
  balloons: Balloons;
  fleet: Fleet;
  /** The boat that they are sailing, if they are. */
  mine(): Vessel | null;
}

/** Something that one of them is on. It is a copy of one in this town, which is
 *  still there for anybody here to ride. */
interface Ride {
  readonly group: THREE.Group;
  /** Goes where that says; and where they are to sit, if they sit. */
  follow(state: State, up: Up, dt: number): Mount | null;
  /** How far it is from whoever is looking: for what is painted on it. */
  seenFrom?(metres: number): void;
}

class HorseRide implements Ride {
  readonly group = new THREE.Group();
  private readonly one: Steed;
  private readonly mount: Mount = {
    seat: new THREE.Vector3(),
    yaw: 0,
    tip: 0,
    speed: 0,
  };
  private fresh = true;

  constructor(
    which: number,
    private readonly here: Here,
  ) {
    const {breed, coat, scale} = HORSES.herd[which];
    const horse = new Horse(coat as Coat, scale, breed);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 3).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    shadow.renderOrder = 1;
    shadow.scale.setScalar(horse.size);
    this.group.add(horse.mesh, shadow);
    this.one = {
      horse,
      shadow,
      at: new THREE.Vector3(),
      yaw: 0,
      going: {
        speed: 0,
        climb: 0,
        air: 0,
        swim: 0,
        graze: 0,
        look: 0,
        lean: 0,
        slope: 0,
      },
    };
  }

  follow(_state: State, up: Up, dt: number): Mount {
    const {one, mount, here} = this;
    if (this.fresh) {
      this.fresh = false;
      one.yaw = up.doing.yaw;
    }
    carryOn(one, up, mount, here.floor, dt);
    one.shadow.visible = !up.airborne && !up.winging;
    return mount;
  }
}

class KartRide implements Ride {
  readonly group = new THREE.Group();
  private readonly model = new THREE.Group();
  private readonly shadow: THREE.Mesh;
  private readonly body: KartBody;
  private readonly kart: Kart;
  private readonly mount: Mount;
  private parts: KartParts | null = null;

  constructor(which: number, {garage}: Here) {
    this.kart = garage.all[which];
    const {spec} = this.kart;
    this.body = new KartBody(spec);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(...spec.shade).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    this.shadow.renderOrder = 1;
    this.group.add(this.model, this.shadow);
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
  }

  seenFrom(metres: number): void {
    this.kart.seenFrom(metres);
  }

  follow(s: State, _up: Up, dt: number): Mount {
    const {body, model, mount, shadow, kart} = this;
    const {looks} = kart;
    if (!this.parts && looks) {
      // It may still have been on its way when they got in.
      model.add(...looks.children.map(o => o.clone(true)));
      this.parts = partsOf(model);
      // Copied in the middle of a bend, it would be straight ahead at an angle.
      this.parts.upright.copy(kart.upright);
    }
    Object.assign(body, {x: s.rideX, y: s.rideY, z: s.rideZ, yaw: s.rideYaw});
    Object.assign(body, {vx: s.vx, vz: s.vz, pitch: s.pitch, roll: s.roll});
    Object.assign(body, {lean: s.lean, lock: s.lock, gas: s.gas});
    Object.assign(body, {braking: s.braking, cranks: s.cranks});
    Object.assign(body, {tuck: s.crouch});
    body.turnedFront = s.front;
    body.turnedBack = s.back;
    body.locks[0] = s.lockL;
    body.locks[1] = s.lockR;
    showKart(body, model, shadow, mount, this.parts);
    // A foot down to the ground once it has stopped, as in Kart.steady().
    const stops = Math.abs(body.speed) < 0.6 && s.gas <= 0 ? 1 : 0;
    const {foot} = mount.kart!;
    mount.kart!.foot = foot + (stops - foot) * (1 - Math.exp(-8 * dt));
    return mount;
  }
}

class BalloonRide implements Ride {
  readonly group: THREE.Group;
  private readonly balloon: Balloon;

  constructor(which: number, {balloons}: Here) {
    this.balloon = balloons.another(which);
    this.group = this.balloon.group;
  }

  seenFrom(metres: number): void {
    this.balloon.seenFrom(metres);
  }

  /** They are stood up in it, as they would be on the ground. */
  follow(s: State, {doing}: Up, dt: number): null {
    this.balloon.follow(s.rideX, s.rideY, s.rideZ, doing.velocity, s, dt);
    return null;
  }
}

class BoatRide implements Ride {
  readonly group = new THREE.Group();
  private readonly hull = new THREE.Group();
  private readonly rig = new Rig();
  private readonly wake = new Wake();
  private readonly plume: Plume;
  private readonly most: number;
  private readonly going = {
    way: "foot" as const,
    velocity: new THREE.Vector3(),
    skim: 0,
    surge: 0.55,
  };
  private readonly was = new THREE.Vector2(NaN, NaN);
  private readonly sails: boolean;
  private readonly steer?: (over: number) => void;
  private readonly size: number;
  private readonly long: number;

  constructor(which: number, {fleet}: Here) {
    const made = fleet.another(which);
    this.steer = made?.steer;
    const hull = made?.hull;
    const one = fleet.all[hull ? which : 0];
    this.sails = one.moored.kind === 0;
    this.plume = fleet.newPlume();
    const {most, throws} = SAILING.kinds[one.moored.kind];
    this.most = throws > 0 ? most / throws : Infinity;
    this.size = one.moored.size;
    this.long = one.long;
    this.hull.matrixAutoUpdate = false;
    this.hull.add(this.rig.group);
    if (hull) {
      this.hull.add(hull);
    }
    this.group.add(this.hull, this.wake.mesh);
  }

  /** They are stood at the wheel, which is where their feet already are. */
  follow(s: State, _up: Up, dt: number): null {
    const {hull, going, was} = this;
    const {rideX: x, rideY: rise, rideZ: z, rideYaw: heading} = s;
    lieAs(hull.matrix, {...s, x, rise, z, heading}, this.size);
    hull.matrixWorldNeedsUpdate = true;
    this.rig.update(this.sails, s.wind, dt);
    this.steer?.(s.wheel);
    // How fast is not said, as somebody stood still on it is not going anywhere.
    const far = Math.hypot(x - was.x, z - was.y);
    if (dt > 0 && far < TOGETHER.jump) {
      const k = 1 - Math.exp(-4 * dt);
      going.velocity.x += ((x - was.x) / dt - going.velocity.x) * k;
      going.velocity.z += ((z - was.y) / dt - going.velocity.z) * k;
    } else {
      going.velocity.set(0, 0, 0);
    }
    was.set(x, z);
    going.skim = Math.min(1, going.velocity.length() / TOGETHER.froths);
    const back = this.long * 0.42;
    this.plume.update(
      x - (Math.cos(heading) * this.long) / 2,
      z + (Math.sin(heading) * this.long) / 2,
      going.velocity,
      Math.min(1, going.velocity.length() / this.most),
      dt,
    );
    this.wake.update(
      going,
      x - Math.cos(heading) * back,
      z + Math.sin(heading) * back,
      dt,
    );
    return null;
  }
}

const made: Record<
  Exclude<RideKind, "none" | "crew">,
  new (which: number, here: Here) => Ride
> = {
  horse: HorseRide,
  kart: KartRide,
  balloon: BalloonRide,
  boat: BoatRide,
};

/**
 * Somebody else, in this town.
 *
 * They are shown a moment ago, and not now: `behind` seconds behind the
 * last that was heard, so that there is always somewhere for them to be on the
 * way to. At the newest of it they would stand still between one word and the
 * next, twenty times a second.
 */
export class Friend {
  readonly group = new THREE.Group();
  readonly doing = newDoing();
  /** Where they are, for somebody going to them. */
  readonly at = this.doing.feet;
  /** They are in the town, and there has been word of them. */
  here = false;
  indoors = false;
  kind: RideKind = "none";
  private readonly person: Person;
  private readonly tag: NameTag;
  private readonly shade: THREE.Mesh<THREE.PlaneGeometry, THREE.Material>;
  private readonly frames: Array<{at: number; state: State}> = [];
  private readonly state = newState();
  private readonly up = {
    doing: this.doing,
    airborne: false,
    winging: false,
  };
  /** What they have been on: made once, and kept for when they are back. */
  private readonly rides = new Map<string, Ride>();
  private look: string;
  private hat = false;
  private quiet = Infinity;
  /** Seconds: see `smooth` in TOGETHER. */
  private behind: number = TOGETHER.smooth;
  private readonly spot = new THREE.Vector3();
  /** Where they last were, indoors or not, x and z. */
  readonly seen = new THREE.Vector2();
  /** How fast they are really going, metres a second. What they say of that is
   *  nothing when it is a boat or a balloon that is taking them. */
  readonly going = new THREE.Vector3();

  constructor(
    public who: Someone,
    private readonly town: Here,
    app: HTMLElement,
  ) {
    this.look = JSON.stringify(who.look);
    this.person = new Person(who.look);
    this.tag = new NameTag(app, TOGETHER.colours[who.seat]);
    const {across} = TOGETHER.shade;
    this.shade = new THREE.Mesh(
      new THREE.PlaneGeometry(across, across).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    this.shade.renderOrder = 1;
    this.group.add(this.person.group, this.shade);
    this.group.visible = false;
  }

  get yaw(): number {
    return this.doing.yaw;
  }

  /** Off the ground or out on the water, where nobody could be put down beside them. */
  get aloft(): boolean {
    return (
      this.kind === "balloon" ||
      this.kind === "boat" ||
      this.kind === "crew" ||
      this.up.winging ||
      (this.kind === "none" && this.doing.way === "air")
    );
  }

  /** They are somebody else now, or the same one dressed differently. */
  become(who: Someone): void {
    this.who = who;
    const look = JSON.stringify(who.look);
    if (look !== this.look) {
      this.look = look;
      this.person.wear(who.look);
    }
  }

  hear(at: number, state: State, now: number): void {
    const {frames} = this;
    const wants = now - at + 1 / TOGETHER.rate;
    this.behind = THREE.MathUtils.clamp(
      this.behind +
        (wants - this.behind) *
          (wants > this.behind ? TOGETHER.later : TOGETHER.sooner),
      TOGETHER.smooth,
      TOGETHER.smoothest,
    );
    const last = frames[frames.length - 1];
    if (last && at < last.at - 1) {
      // Not late: the clocks have been compared again since, and what was heard
      // before that goes by another one.
      frames.length = 0;
    } else if (last && at <= last.at) {
      // Overtaken on the way, and no use any more.
      return;
    }
    frames.push({at, state});
    if (frames.length > TOGETHER.keeps) {
      frames.shift();
    }
    this.quiet = 0;
  }

  /** Works out how they were at that time. */
  private settle(when: number): void {
    const {frames, state} = this;
    const last = frames[frames.length - 1];
    for (let k = frames.length - 1; k > 0; k--) {
      const [from, to] = [frames[k - 1], frames[k]];
      if (when >= from.at && when <= to.at) {
        const share = (when - from.at) / Math.max(1e-4, to.at - from.at);
        between(from.state, to.state, share, state);
        return;
      }
    }
    if (when < frames[0].at) {
      Object.assign(state, frames[0].state);
    } else {
      onFrom(last.state, Math.min(when - last.at, TOGETHER.carries), state);
    }
  }

  /** Before anything is moved: works out how they are, for this frame. */
  begin(now: number, dt: number): void {
    this.quiet += dt;
    const heard = this.frames.length > 0 && this.quiet < TOGETHER.gone;
    if (heard) {
      this.settle(now - this.behind);
    }
    const {state} = this;
    this.indoors = heard && has(state, "indoors");
    this.here = heard && !this.indoors;
    if (heard) {
      const {seen, going} = this;
      const [dx, dz] = [state.x - seen.x, state.z - seen.y];
      if (dt > 0 && Math.hypot(dx, dz) < TOGETHER.jump) {
        const k = 1 - Math.exp(-4 * dt);
        going.x += (dx / dt - going.x) * k;
        going.z += (dz / dt - going.z) * k;
      } else {
        going.set(0, 0, 0);
      }
      seen.set(state.x, state.z);
    }
  }

  /** How the boat that they are sailing lies, if they are. */
  get lies(): Lie | null {
    const {state: s} = this;
    return this.here && rideOn(s) === "boat"
      ? {
          ...{x: s.rideX, rise: s.rideY, z: s.rideZ},
          ...{heading: s.rideYaw, pitch: s.pitch, roll: s.roll},
        }
      : null;
  }

  /** Which of the harbour's it is. */
  get boat(): number {
    return this.state.which;
  }

  /** Where they have got to, in the race with that number, or null. */
  racing(
    n: number,
  ): Record<"x" | "z" | "yaw" | "vx" | "vz" | "gone" | "off", number> | null {
    const {state: s} = this;
    const on = rideOn(s);
    return this.here && s.race === n && (on === "kart" || on === "horse")
      ? {
          ...{x: s.rideX, z: s.rideZ, yaw: s.rideYaw},
          ...{vx: s.vx, vz: s.vz, gone: s.gone, off: s.off},
        }
      : null;
  }

  /** `deck` puts somebody where they stand on a boat that they are only along
   *  on. Where they say they are is from before they had heard where it is. */
  update(
    camera: THREE.Camera,
    tags: boolean,
    deck: (whose: number, seat: number, state: State) => void,
    dt: number,
  ): void {
    const {state, doing, up, group, person, spot} = this;
    if (!this.here) {
      group.visible = false;
      this.tag.show("", null, camera);
      return;
    }
    if (rideOn(state) === "crew") {
      deck(state.which, this.who.seat, state);
    }
    doingOf(state, doing);
    up.airborne = has(state, "airborne");
    up.winging = has(state, "winging");
    this.kind = rideOn(state);
    const far = doing.feet.distanceTo(camera.position);
    group.visible = far < TOGETHER.seenFrom;
    if (group.visible) {
      const ride = this.rideOf(state);
      for (const one of this.rides.values()) {
        one.group.visible = one === ride;
      }
      ride?.seenFrom?.(far);
      this.giveHat();
      person.dressFor(kitOf(state));
      person.update(doing, dt, ride?.follow(state, up, dt) ?? null);
      this.cast();
    }
    spot.copy(doing.feet);
    spot.y +=
      TOGETHER.tag[this.kind === "none" ? "foot" : this.kind] * doing.size;
    const {name} = this.who;
    this.tag.show(
      far > TOGETHER.says ? `${name} · ${t("{} m", Math.round(far))}` : name,
      tags ? spot : null,
      camera,
    );
  }

  private rideOf(state: State): Ride | null {
    const kind = rideOn(state);
    if (kind === "none" || kind === "crew") {
      return null;
    }
    const key = `${kind} ${state.which}`;
    let ride = this.rides.get(key);
    if (!ride) {
      ride = new made[kind](state.which, this.town);
      this.rides.set(key, ride);
      this.group.add(ride.group);
    }
    return ride;
  }

  /** The go-kart's, once that has come: a copy, as it is in their colour. */
  private giveHat(): void {
    const {helmet} = this.town.garage.kart;
    if (!this.hat && helmet) {
      this.hat = true;
      const own = helmet.clone(true);
      recolour(own, "shell", 0xffffff);
      this.person.giveHat(own);
    }
  }

  /** The dark patch under them. The sun's own picture of somebody, in
   *  person/figure.ts, is only of this player. */
  private cast(): void {
    const {shade, doing, person} = this;
    const {x, y, z} = doing.feet;
    const floor = this.town.floor(x, z, y);
    const dark = 1 - (y - floor) / TOGETHER.shade.gone;
    shade.visible =
      this.kind === "none" && doing.way !== "swim" && dark > 0 && !person.bare;
    shade.position.set(x, floor + 0.04, z);
    shade.material.opacity = Math.min(1, dark);
  }

  remove(): void {
    this.tag.remove();
    this.group.removeFromParent();
    // What they rode is mostly made of what this town's own is, so it is only
    // the person that there is anything to be had back from.
    this.person.group.traverse(o => {
      if (o instanceof THREE.Mesh) {
        (o.geometry as THREE.BufferGeometry).dispose();
      }
    });
    this.shade.material.dispose();
  }
}

/** All of them, kept up with whoever is in the party. */
export class Friends {
  readonly group = new THREE.Group();
  private readonly all = new Map<number, Friend>();

  constructor(
    private readonly party: Party,
    private readonly town: Here,
    private readonly app: HTMLElement,
  ) {
    party.onState = (seat, at, state) => {
      this.meet();
      this.all.get(seat)?.hear(at, state, party.now());
    };
  }

  find(seat: number): Friend | null {
    return this.all.get(seat) ?? null;
  }

  /** Whoever there is to be seen, the host before the rest. */
  get present(): Array<Friend> {
    return [...this.all.values()]
      .filter(one => one.here)
      .sort((a, b) => a.who.seat - b.who.seat);
  }

  private meet(): void {
    const {all, party, group} = this;
    for (const [seat, one] of all) {
      if (!party.others.has(seat)) {
        one.remove();
        all.delete(seat);
      }
    }
    for (const [seat, who] of party.others) {
      const one = all.get(seat);
      if (!one) {
        const made = new Friend(who, this.town, this.app);
        all.set(seat, made);
        group.add(made.group);
      } else if (one.who !== who) {
        one.become(who);
      }
    }
  }

  /** Everybody there has been word of, for the map: indoors as well. */
  get about(): Array<Friend> {
    return [...this.all.values()].filter(one => one.here || one.indoors);
  }

  /** How somebody's boat lies, this player's own included. */
  lieOf(seat: number): {lies: Lie; vessel: Vessel} | null {
    const {fleet, mine} = this.town;
    if (seat === this.party.seat) {
      const own = mine();
      return own && {lies: own, vessel: own};
    }
    const one = this.all.get(seat);
    const lies = one?.lies;
    const vessel = one && fleet.all[one.boat];
    return lies && vessel ? {lies, vessel} : null;
  }

  /** Somewhere for this player to stand on a friend's boat. */
  deckOf(seat: number): Deck | null {
    const found = this.lieOf(seat);
    return (
      found &&
      new Deck(
        seat,
        placeOf(seat, this.party.seat),
        found.vessel,
        () => this.lieOf(seat)?.lies ?? null,
      )
    );
  }

  /** Before anything else is moved, as some of that goes by where they are. */
  begin(dt: number): void {
    this.meet();
    const now = this.party.now();
    for (const one of this.all.values()) {
      one.begin(now, dt);
    }
  }

  /** After the camera has moved. `tags` is whether to put their names up. */
  update(camera: THREE.Camera, tags: boolean, dt: number): void {
    for (const one of this.all.values()) {
      one.update(camera, tags, this.onDeck, dt);
    }
  }

  private readonly onDeck = (
    whose: number,
    seat: number,
    state: State,
  ): void => {
    const found = this.lieOf(whose);
    if (found) {
      found.vessel.standOn(placeOf(whose, seat), found.lies, spot);
      [state.x, state.y, state.z] = spot.toArray();
      state.yaw = found.lies.heading - Math.PI / 2;
    }
  };
}

/** Which of the places on a boat is whose: the same on every screen, with nobody
 *  having to say. */
export const placeOf = (skipper: number, seat: number): number =>
  ((seat - skipper + TOGETHER.most) % TOGETHER.most) - 1;

/** How far beside one of them to come down. */
export const besideOf = (one: Friend): number =>
  one.kind === "none" ? TOGETHER.beside.foot : TOGETHER.beside.ride;
