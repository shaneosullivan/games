import * as THREE from "three";
import type {Machine} from "../kart/physics";
import {HOP, HORSES, WINGS} from "../config";
import type {KART} from "../config";
import {type FlyCamera, drawnSize} from "../core/flyCamera";
import type {Doing, Landing} from "../person/person";
import {Fidgets} from "./fidgets";
import {Going, Horse} from "./horse";
import type {Coat} from "./coat";
import {overHedge} from "../world/lowWalls";
import type {Stall} from "../world/stables";

// The horses at Ringrone. Each has a piece of ground that is its own, and
// goes about on it: a mouthful of grass, a few steps, a look round. Walk up to
// one and it stands and watches you come, and you can get up on it, with no
// saddle, and go anywhere. Get down and it gallops home by itself: over the
// fences, and round everything else. Now and then one goes into its own stable
// for a rest and some hay, and comes out again.

type Spot = readonly [number, number];

/** What the herd has to ask about the town. */
export interface Underfoot {
  /** The height of whatever a horse would stand on, coming from a height of
   *  `y`. */
  floor(x: number, z: number, y: number): number;
  /** Whether there is room for one there: no wall, tree or water. */
  room(x: number, z: number, y: number): boolean;
  /** Whether a fence or a hedge is between two places. */
  fenced(ax: number, az: number, bx: number, bz: number, y: number): boolean;
  grass(x: number, z: number, y: number): boolean;
  /** The first fence or hedge between two places: what share of the way there
   *  it is, and the height of its top. */
  fence(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    y: number,
  ): {
    readonly share: number;
    readonly top: number;
    readonly hedge?: boolean;
  } | null;
  /** Looks for a way by land, a bit at a time. */
  way(
    from: Place,
    x: number,
    z: number,
  ): Generator<void, ReadonlyArray<Place> | null>;
}

interface Place {
  x: number;
  z: number;
  y: number;
}

/** A corner of the way it is going, and how fast to go to it, if that is not at
 *  a gallop. */
interface Turning extends Place {
  pace?: number;
}

/** On its way home by itself, or in or out of its stable. */
interface Homing {
  /** Set if it is about its stable: whether it is going in, or out. */
  errand?: "in" | "out";
  /** How long it has stood waiting for somebody to get out of its way. */
  waited: number;
  /** Seconds before it does anything about it. */
  wait: number;
  search: Generator<void, ReadonlyArray<Place> | null> | null;
  /** How many ways it has tried: all the way home, and then each of
   *  HORSES.homeward.aside; and seconds spent on this one. */
  tries: number;
  spent: number;
  way: ReadonlyArray<Turning>;
  next: number;
  /** Going over something: how fast up, and how quickly that goes. */
  hop: {up: number; pull: number} | null;
}

const inside = (ring: ReadonlyArray<Spot>, x: number, z: number): boolean => {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      is = !is;
    }
  }
  return is;
};

const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

const setOff = (wait: number, errand?: Homing["errand"]): Homing => ({
  errand,
  waited: 0,
  wait,
  search: null,
  tries: 0,
  spent: 0,
  way: [],
  next: 0,
  hop: null,
});

interface One {
  horse: Horse;
  name: string;
  winged: boolean;
  /** Where its feet are, and the way it faces, as the camera's yaw is
   *  measured. */
  at: THREE.Vector3;
  yaw: number;
  going: Going;
  ground: ReadonlyArray<Spot>;
  home: Spot;
  /** Where it was got down from, if that is not on its own ground. */
  left: Spot | null;
  homing: Homing | null;
  /** Where it is walking to, how fast, and seconds until it next makes up its
   *  mind. */
  to: Spot | null;
  pace: number;
  wait: number;
  grazing: boolean;
  shadow: THREE.Mesh;
  /** Its own stable, if it has one; whether it is in there; and seconds until
   *  it next goes in or out. */
  stall: Stall | null;
  housed: boolean;
  due: number;
}

const between = ([a, b]: Spot): number => a + (b - a) * Math.random();

/** So far in from the doorway of a stable, or out from it if less than nothing,
 *  in the middle of it. */
const inFrom = ({x, z, into}: Stall, by: number): Spot => [
  x + into.x * by,
  z + into.z * by,
];

/** Where one stands in its stable. */
const rests = (stall: Stall): Spot =>
  inFrom(stall, stall.deep / 2 + HORSES.stabled.past);

/** The way it faces to look out of it. */
const outward = ({into}: Stall): number => Math.atan2(into.x, into.z);

const within = ({x, z, into, deep, wide}: Stall, at: Place): boolean => {
  const [dx, dz] = [at.x - x, at.z - z];
  const deepIn = dx * into.x + dz * into.z;
  const across = Math.abs(dx * into.z - dz * into.x);
  return deepIn > 0 && deepIn < deep && across < wide / 2;
};

/** What the person on one needs to know, to sit on it. */
/** Where everything is that somebody driving has hold of: as in KART. */
export type Fit = Pick<typeof KART, "seat" | "hands" | "pedals"> & {
  knob?: readonly [number, number, number];
  bike?: Machine["bike"];
};

export interface Mount {
  /** Where they sit, which way it faces, and how far it is tipped nose down. */
  seat: THREE.Vector3;
  yaw: number;
  tip: number;
  /** How far over to its left it leans, radians, if it does. */
  lean?: number;
  /** Metres a second. */
  speed: number;
  /** Set for the go-kart, which is sat in and not on: how it lies and where,
   *  how far its steering wheel is turned, left being more than nothing, and
   *  how far down each pedal is. */
  kart?: {
    /** Where the seat, the wheel and the pedals of it are. */
    fit: Fit;
    /** How far a hand is down to the gear lever, from 0 to 1. */
    shift: number;
    frame: THREE.Quaternion;
    at: THREE.Vector3;
    steer: number;
    gas: number;
    brake: number;
    /** On a bicycle: how far round the pedals are, radians, and how far down a
     *  foot is to the ground, from 0 to 1. */
    cranks: number;
    /** How low over the bars they are, from 0 to 1. */
    tuck: number;
    foot: number;
  };
}

/** A horse, where it is, and what there is to see of it. */
export interface Steed {
  horse: Horse;
  at: THREE.Vector3;
  yaw: number;
  going: Going;
  shadow: THREE.Object3D;
}

/** What it has to know of whoever is up on it: see FlyCamera. */
export interface Up {
  readonly doing: Doing;
  readonly airborne: boolean;
  readonly winging: boolean;
}

const ease = (now: number, to: number, much: number): number =>
  now + (to - now) * (1 - Math.exp(-much));

/** Puts one where it stands, along whatever slope that is. */
function stand(one: Steed, floor: Underfoot["floor"], dt = Infinity): void {
  const {at, yaw, horse, going, shadow} = one;
  const x = -Math.sin(yaw) * 0.6;
  const z = -Math.cos(yaw) * 0.6;
  const y = at.y;
  const rise = floor(at.x + x, at.z + z, y) - floor(at.x - x, at.z - z, y);
  // Half over the edge of a wall is not a slope.
  const slope =
    Math.abs(rise) < 1.1 && going.swim < 0.5 && !going.wall
      ? Math.atan(rise / 1.2)
      : 0;
  going.slope += (slope - going.slope) * (1 - Math.exp(-8 * dt));
  horse.mesh.position.copy(at);
  // Everything floats with its feet as far down, and a pony that far down is
  // under the water.
  horse.mesh.position.y += (1 - horse.size) * HORSES.floats * going.swim;
  horse.mesh.position.y += HORSES.corner.lifts * Math.abs(Math.sin(going.lean));
  const wall = ((going.wall ?? 0) * Math.PI) / 2;
  horse.mesh.rotation.set(0, yaw + Math.PI, -going.lean - wall);
  shadow.position.set(
    at.x + HORSES.shade[0],
    at.y + 0.05,
    at.z + HORSES.shade[1],
  );
  shadow.rotation.set(-going.slope, yaw + Math.PI, 0, "YXZ");
}

/** One frame of a horse going where whoever is on it goes; and where that has
 *  them sit. It is the same for somebody else's as for their own. */
export function carryOn(
  one: Steed,
  up: Up,
  mount: Mount,
  floor: Underfoot["floor"],
  dt: number,
): void {
  const {doing} = up;
  const {going, at} = one;
  const {velocity} = doing;
  const fast = Math.hypot(velocity.x, velocity.z);
  going.speed = ease(going.speed, fast, 9 * dt);
  going.climb = ease(going.climb, velocity.y, 14 * dt);
  // Along a wall it gallops, as it does along the ground.
  const walled = Math.abs(doing.wall) > 0.3;
  going.wall = doing.wall;
  going.air = ease(going.air, up.airborne && !walled ? 1 : 0, 13 * dt);
  going.swim = ease(going.swim, doing.way === "swim" ? 1 : 0, 5 * dt);
  going.ridden = ease(going.ridden ?? 0, 1, 4 * dt);
  going.fly = ease(going.fly ?? 0, up.winging && !walled ? 1 : 0, 6 * dt);
  going.stoop = doing.stoop;
  going.soar = doing.soar;
  const turn = turnTo(one.yaw, doing.yaw);
  const {body, leans, over, ease: tilts} = HORSES.corner;
  const turned = turn * (1 - Math.exp(-body * dt));
  one.yaw += turned;
  // Into the corner, as far as it is fast and the corner is tight.
  const pull = dt > 0 ? (fast * turned) / dt / 9.8 : 0;
  const lean = THREE.MathUtils.clamp(Math.atan(pull) * leans, -over, over);
  going.lean = ease(
    going.lean,
    doing.way === "swim" || walled ? 0 : lean,
    tilts * dt,
  );
  // It looks where it is about to go.
  going.look = ease(going.look, THREE.MathUtils.clamp(turn, -0.7, 0.7), 7 * dt);
  at.copy(doing.feet);
  at.y += HORSES.surge.lifts * doing.surge;
  going.fidgets?.update(
    doing.way === "foot" && !up.airborne && fast < 0.1 && going.speed < 0.3,
    dt,
  );
  // As they are, up high, or they would be a giant on a toy.
  one.horse.grow(doing.size);
  stand(one, floor, dt);
  one.horse.pose(going, dt);
  mount.tip = one.horse.seat(mount.seat);
  mount.yaw = one.yaw;
  mount.lean = going.lean + (doing.wall * Math.PI) / 2;
  mount.speed = going.speed;
}

export class Herd {
  readonly group = new THREE.Group();
  private readonly all: ReadonlyArray<One>;
  private ridden: One | null = null;
  /** One that has been got down from only for a moment, and stands there. */
  private held: One | null = null;
  /** Told each time a hoof comes down of one that is ridden or galloping
   *  home: where, how fast it is going, and how much of it is heard. */
  onHoof: (at: THREE.Vector3, speed: number, loud: number) => void = () => {};
  /** Told when the one that is ridden neighs, and how big it is. */
  onNeigh: (size: number) => void = () => {};
  /** Where whoever hears them is. */
  private readonly ear = new THREE.Vector3();
  readonly mount: Mount = {
    seat: new THREE.Vector3(),
    yaw: 0,
    tip: 0,
    speed: 0,
  };
  /** The one that is near enough to get up on, if any. */
  private offered: One | null = null;

  constructor(
    private readonly town: Underfoot,
    stalls: ReadonlyArray<Stall>,
  ) {
    const shade = shadowPicture();
    this.all = HORSES.herd.map(
      ({name = "", breed, coat, scale, ground, at, yaw, stable}) => {
        const horse = new Horse(coat as Coat, scale, breed);
        const shadow = new THREE.Mesh(
          new THREE.PlaneGeometry(1.5, 3).rotateX(-Math.PI / 2),
          shade,
        );
        shadow.renderOrder = 1;
        shadow.scale.setScalar(horse.size);
        this.group.add(horse.mesh, shadow);
        const stall = stable === undefined ? null : stalls[stable];
        const housed = stall !== null && Math.random() < HORSES.stabled.first;
        const [x, z] = stall && housed ? rests(stall) : at;
        const one: One = {
          horse,
          name,
          winged: (coat as Coat).magic === true,
          shadow,
          at: new THREE.Vector3(x, town.floor(x, z, 1000), z),
          yaw: stall && housed ? outward(stall) + Math.PI : yaw,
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
          ground: HORSES.grounds[ground],
          home: at,
          left: null,
          homing: null,
          to: null,
          pace: HORSES.walk,
          wait: Math.random() * 6,
          grazing: Math.random() < 0.6,
          stall,
          housed,
          // Any time from now, or they would all go at once.
          due: Math.random() * HORSES.stabled.outside[1],
        };
        horse.onHoof = () => {
          const loud =
            this.ridden === one
              ? 1
              : one.homing
                ? 1 - one.at.distanceTo(this.ear) / HORSES.homeward.heard
                : 0;
          if (loud > 0) {
            this.onHoof(one.at, one.going.speed, loud);
          }
        };
        return one;
      },
    );
  }

  /** The horse that is being ridden, to be in the same shadow. */
  get under(): THREE.Object3D | null {
    return this.ridden?.horse.mesh ?? null;
  }

  /** Which that is, by its place in HORSES.herd, or -1. */
  get which(): number {
    return this.ridden ? this.all.indexOf(this.ridden) : -1;
  }

  /** Whether there is one to get up on. */
  get near(): boolean {
    return this.offered !== null;
  }

  /** What that one is called, or nothing if it has no name. */
  get called(): string {
    return this.offered?.name ?? "";
  }

  /** The nearest one that is free to be ridden, which then stands and waits for
   *  so many seconds: somebody is on their way to it. */
  call(from: THREE.Vector3, waits: number): One {
    const free = this.all.filter(
      o => o !== this.ridden && !o.homing && !o.housed,
    );
    const [one] = (free.length > 0 ? free : [...this.all]).sort(
      (a, b) => a.at.distanceToSquared(from) - b.at.distanceToSquared(from),
    );
    one.to = null;
    one.pace = HORSES.walk;
    one.wait = waits;
    one.due = Math.max(one.due, waits);
    return one;
  }

  /** Up on the nearest one. */
  getUp(fly: FlyCamera): void {
    const one = this.offered;
    if (one && !fly.riding) {
      this.ridden = one;
      const fidgets = new Fidgets();
      fidgets.onNeigh = () => this.onNeigh(one.horse.size);
      fidgets.onStamp = () => this.onHoof(one.at, 9, 1);
      one.going.fidgets = fidgets;
      this.offered = null;
      one.left = one.to = one.homing = null;
      one.housed = false;
      fly.mount(one.at.x, one.at.z, one.yaw, one.winged);
    }
  }

  /** Up on the nearest that is free, however far off it is. */
  getUpOnAny(fly: FlyCamera): void {
    this.offered = this.call(fly.position, 0);
    this.getUp(fly);
  }

  /** Whichever is being ridden is about to be got down from, but they will be
   *  back: it is not to wander off, or set out for home. */
  hold(): void {
    this.held = this.ridden;
  }

  /** Up again on the one that was held, wherever they have got to. */
  backOn(fly: FlyCamera): void {
    if (this.held) {
      this.offered = this.held;
      this.held = null;
      this.getUp(fly);
    }
  }

  /** Off they go, if somebody lands hard among them. */
  scare(bang: Landing): void {
    for (const one of this.all) {
      const far = Math.hypot(one.at.x - bang.at.x, one.at.z - bang.at.z);
      if (
        one !== this.ridden &&
        !one.homing &&
        !one.housed &&
        far < HORSES.scared.within
      ) {
        one.grazing = false;
        one.pace = HORSES.scared.speed;
        one.to = this.somewhere(one, bang.at);
        one.wait = 4;
      }
    }
  }

  update(fly: FlyCamera, camera: THREE.Vector3, dt: number): void {
    if (this.ridden && !fly.riding) {
      const one = this.ridden;
      const {x, z} = one.at;
      // Ridden into its own stable, it is home already.
      one.housed = one.stall !== null && within(one.stall, one.at);
      one.due = between(HORSES.stabled[one.housed ? "inside" : "outside"]);
      // High over its own field, it still has to come down.
      const aloft = one.at.y - this.town.floor(x, z, one.at.y) > 2;
      const back = one.housed || (inside(one.ground, x, z) && !aloft);
      one.left = back ? null : [x, z];
      one.homing = one.left && setOff(HORSES.homeward.waits);
      one.wait = 5;
      one.grazing = false;
      one.going.fidgets = undefined;
      this.ridden = null;
    }
    const {doing} = fly;
    this.ear.copy(doing.feet);
    const afoot =
      doing.way === "foot" && !fly.riding && !fly.driven && !fly.aboard;
    this.offered = null;
    let least = HORSES.reach;
    for (const one of this.all) {
      const far = Math.hypot(one.at.x - camera.x, one.at.z - camera.z);
      const seen = far < HORSES.seenFrom;
      one.horse.mesh.visible = one.shadow.visible = seen;
      if (one === this.ridden) {
        this.carry(one, fly, dt);
        one.shadow.visible = false;
        continue;
      }
      if (one === this.held) {
        this.stand(one, dt);
        continue;
      }
      if (!seen) {
        const [x, z] = one.home;
        if (!one.left) {
          continue;
        }
        if (Math.hypot(x - camera.x, z - camera.z) > HORSES.seenFrom) {
          // Nobody can see it at either end, so it is there already.
          one.at.set(x, this.town.floor(x, z, 1000), z);
          one.left = one.to = one.homing = null;
          one.going.speed = 0;
          one.horse.grow(1);
          continue;
        }
      }
      if (one.winged) {
        this.settle(one, dt);
        if (one.left && one.homing && this.soar(one, one.homing, dt)) {
          this.place(one);
          one.horse.pose(one.going, dt);
          continue;
        }
        one.horse.grow(1);
      }
      const dx = doing.feet.x - one.at.x;
      const dz = doing.feet.z - one.at.z;
      const away = Math.hypot(dx, dz);
      const level = Math.abs(doing.feet.y - one.at.y) < 1.5;
      const near = afoot && level ? away : Infinity;
      if (one.homing?.errand && this.waits(one, one.homing, near, dt)) {
        this.stand(one, dt);
      } else if (!one.homing || !this.goHome(one, one.homing, dx, dz, dt)) {
        if (one.housed) {
          this.rest(one, near, dx, dz, dt);
        } else {
          this.roam(one, near, dx, dz, dt);
        }
      }
      if (afoot && level) {
        if (away < least) {
          least = away;
          this.offered = one;
        }
        this.keepOut(one, fly);
      }
      this.place(one);
      one.horse.pose(one.going, dt);
    }
  }

  /** Whatever could push a door: the middle of each horse near a spot, and
   *  both its ends. */
  *bodies(near: Spot, within: number): Generator<readonly [number, number]> {
    for (const {at, yaw, horse} of this.all) {
      if (Math.hypot(at.x - near[0], at.z - near[1]) < within) {
        for (const k of [0.95, 0.3, -0.5]) {
          const by = k * horse.size;
          yield [at.x - Math.sin(yaw) * by, at.z - Math.cos(yaw) * by];
        }
      }
    }
  }

  /** Goes where whoever is on it goes. */
  private carry(one: One, fly: FlyCamera, dt: number): void {
    const {doing} = fly;
    const {going, at, stall} = one;
    const {x, z} = doing.velocity;
    // Ridden into its own stable, it has its dinner with them still up.
    const feeds =
      stall !== null &&
      doing.way === "foot" &&
      Math.hypot(x, z) < 0.1 &&
      within(stall, at) &&
      Math.cos(turnTo(one.yaw, outward(stall))) < -0.7;
    one.wait = feeds ? one.wait + dt : 0;
    const {nods, waits} = HORSES.stabled;
    const dines = one.wait > waits;
    going.graze = ease(going.graze, dines ? nods : 0, dt * (dines ? 1.6 : 5));
    carryOn(one, fly, this.mount, this.town.floor, dt);
  }

  /** Wings away, with nobody up. */
  private settle({going}: One, dt: number): void {
    const less = Math.exp(-3 * dt);
    going.ridden = (going.ridden ?? 0) * less;
    going.fly = (going.fly ?? 0) * less;
    going.stoop = (going.stoop ?? 0) * less;
    going.soar = (going.soar ?? 0) * less;
    going.wall = (going.wall ?? 0) * less;
  }

  /** The one with wings goes home over the top of everything. False when it is
   *  there. */
  private soar(one: One, homing: Homing, dt: number): boolean {
    const {at, going, home} = one;
    const {speed, high, steep, climbs} = WINGS.home;
    const ease = (now: number, to: number, rate: number): number =>
      now + (to - now) * (1 - Math.exp(-rate * dt));
    homing.wait -= dt;
    const [dx, dz] = [home[0] - at.x, home[1] - at.z];
    const far = Math.hypot(dx, dz);
    const ground = this.town.floor(at.x, at.z, 1000);
    const end = this.town.floor(home[0], home[1], 1000);
    const waits = homing.wait > 0;
    if (far < 0.3 && at.y - end < 0.05) {
      at.y = end;
      one.left = one.to = one.homing = null;
      one.wait = 3;
      going.speed = going.climb = 0;
      return false;
    }
    // Straight up out of the streets first, and down in a long slope.
    const top = Math.max(ground, end) + high;
    const want = waits
      ? at.y
      : Math.min(top, end + Math.max(0, far - 6) * steep);
    const low = THREE.MathUtils.clamp((want - at.y) / 8, -0.8, 1);
    going.climb = ease(going.climb, waits ? 0 : low * climbs, 3);
    const clear = 1 - THREE.MathUtils.smoothstep(want - at.y, 3, 14);
    const pace = waits ? 0 : Math.min(speed * clear, 0.4 + far * 0.8);
    going.speed = ease(going.speed, pace, 2);
    if (far > 0.05) {
      const turn = turnTo(one.yaw, Math.atan2(-dx, -dz));
      one.yaw += waits || far < 1 ? 0 : turn * (1 - Math.exp(-2.5 * dt));
      const by = Math.min(far, going.speed * dt);
      at.x += (dx / far) * by;
      at.z += (dz / far) * by;
    }
    at.y = Math.max(at.y + going.climb * dt, this.town.floor(at.x, at.z, at.y));
    one.horse.grow(drawnSize(at.y - Math.max(0, ground)));
    const up = at.y - this.town.floor(at.x, at.z, at.y) > 0.4 || !waits;
    going.fly = ease(going.fly ?? 0, up ? 1 : 0, 9);
    for (const k of ["air", "graze", "lean", "look", "swim"] as const) {
      going[k] = ease(going[k], 0, 4);
    }
    return true;
  }

  /** Stays just where it is: down on the ground, if it was in the middle of a
   *  jump, or in the water as it was. */
  private stand(one: One, dt: number): void {
    const {at, going} = one;
    const calm = Math.exp(-5 * dt);
    going.speed *= calm;
    going.climb *= calm;
    going.air *= calm;
    going.look *= calm;
    going.lean *= calm;
    if (going.swim < 0.5) {
      const floor = this.town.floor(at.x, at.z, at.y);
      at.y = floor + (at.y - floor) * calm;
    }
    this.place(one, dt);
    one.horse.pose(going, dt);
  }

  /** Stood on the slope, facing the way it does. */
  private place(one: One, dt = Infinity): void {
    stand(one, this.town.floor, dt);
  }

  /** Whether one that is off to its stable, or back, stops for somebody who is
   *  near, who may want to get up on it, or for another that is in front. */
  private waits(one: One, homing: Homing, near: number, dt: number): boolean {
    const S = HORSES.stabled;
    if (homing.hop || homing.way.length === 0) {
      return false;
    }
    // Out in the yard it goes round another; there is no room to in a doorway.
    const narrow = homing.way[homing.next]?.pace === S.walks;
    if (near > S.stops && !(narrow && this.crowded(one))) {
      homing.waited = Math.max(0, homing.waited - dt / 2);
      return false;
    }
    homing.waited = Math.min(S.patience + 1, homing.waited + dt);
    return homing.waited < S.patience;
  }

  /** A bit to one side of where it is going, to be clear of any other that is
   *  near: both of them to their own right, if they meet. */
  private giveWay(one: One, x: number, z: number, dt: number): void {
    const {apart, sidles} = HORSES.stabled;
    const {at} = one;
    for (const other of this.all) {
      const dx = other.at.x - at.x;
      const dz = other.at.z - at.z;
      const far = Math.hypot(dx, dz);
      // Behind it already, or shut in its stable.
      if (
        other === one ||
        far > apart ||
        other.housed ||
        dx * x + dz * z < -1
      ) {
        continue;
      }
      const across = dz * x - dx * z;
      const side = across > 0.4 ? 1 : -1;
      const by = side * sidles * (1.2 - far / apart) * dt;
      const [tx, tz] = [at.x + z * by, at.z - x * by];
      if (
        this.town.room(tx, tz, at.y) &&
        !this.town.fenced(at.x, at.z, tx, tz, at.y)
      ) {
        at.x = tx;
        at.z = tz;
      }
    }
  }

  /** In its stable: at the hay, and then round to look out over the yard. */
  private rest(
    one: One,
    near: number,
    dx: number,
    dz: number,
    dt: number,
  ): void {
    const {at, going, stall} = one;
    const S = HORSES.stabled;
    const ease = (now: number, to: number, rate: number): number =>
      now + (to - now) * (1 - Math.exp(-rate * dt));
    const watching = near < HORSES.watches;
    one.due -= dt;
    if (one.due <= 0) {
      // Not out into somebody who is just about to get up on it.
      if (near < S.stops) {
        one.due = 2;
      } else {
        one.homing = setOff(0, "out");
      }
    }
    // Up to its dinner, and round to look out when it has had it.
    const eats = stall !== null && one.due > S.inside[0] * (1 - S.eats);
    let turn = 0;
    let off = 0;
    if (stall) {
      turn = turnTo(one.yaw, outward(stall) + (eats ? Math.PI : 0));
      if (eats) {
        const [x, z] = rests(stall);
        off = Math.hypot(x - at.x, z - at.z);
        const by = Math.min(off, S.steps * dt);
        if (off > 0.01) {
          at.x += ((x - at.x) / off) * by;
          at.z += ((z - at.z) / off) * by;
        }
      }
    }
    const most = HORSES.turns * 0.7 * dt;
    one.yaw += THREE.MathUtils.clamp(turn, -most, most);
    const there = eats && off < 0.15 && Math.abs(turn) < 0.3;
    const seen = turnTo(one.yaw, Math.atan2(-dx, -dz));
    const look = watching && !eats ? THREE.MathUtils.clamp(seen, -1.1, 1.1) : 0;
    going.look = ease(going.look, look, 2.5);
    going.graze = ease(going.graze, there ? S.nods : 0, there ? 1.6 : 4);
    const moves = off > 0.05 ? S.steps : Math.abs(turn) > 0.1 ? 0.35 : 0;
    going.speed = ease(going.speed, moves, 3);
    going.climb = ease(going.climb, 0, 8);
    going.air = ease(going.air, 0, 8);
    going.lean = ease(going.lean, 0, 5);
    at.y = this.town.floor(at.x, at.z, at.y);
  }

  /** The way that was found, as one about its stable goes: through the door at
   *  a walk, and faster at a fence. */
  private paced(
    one: One,
    errand: "in" | "out",
    found: ReadonlyArray<Place>,
  ): Array<Turning> {
    const S = HORSES.stabled;
    const way = found.map((p, n): Turning => {
      const from = found[n - 1] ?? p;
      const over = this.town.fenced(from.x, from.z, p.x, p.z, p.y);
      return {...p, pace: over ? S.jumps : S.trots};
    });
    const stall = one.stall!;
    const step = ([x, z]: Spot): Turning => ({
      x,
      z,
      y: one.at.y,
      pace: S.walks,
    });
    return errand === "in"
      ? [...way, step(inFrom(stall, 0)), step(rests(stall))]
      : [
          step([one.at.x, one.at.z]),
          step(inFrom(stall, 0)),
          step(inFrom(stall, -S.front)),
          ...way.slice(1),
        ];
  }

  /** Back to where it lives, from wherever it was left. False while it has
   *  nowhere to go yet. */
  private goHome(
    one: One,
    homing: Homing,
    dx: number,
    dz: number,
    dt: number,
  ): boolean {
    const {at, going, home, town} = {...one, town: this.town};
    const H = HORSES.homeward;
    const ease = (now: number, to: number, rate: number): number =>
      now + (to - now) * (1 - Math.exp(-rate * dt));
    homing.wait -= dt;
    if (homing.way.length === 0) {
      if (homing.wait > H.waits) {
        // There was no way. It makes itself at home until it looks again.
        return false;
      }
      this.lookForWay(one, homing, dt);
      going.speed = ease(going.speed, 0, 3);
      going.climb = ease(going.climb, 0, 8);
      going.air = ease(going.air, 0, 8);
      going.graze = ease(going.graze, 0, 3);
      // A last look at whoever got down.
      const seen = turnTo(one.yaw, Math.atan2(-dx, -dz));
      going.look = ease(
        going.look,
        THREE.MathUtils.clamp(seen, -1.1, 1.1),
        2.5,
      );
      return true;
    }
    const {way} = homing;
    const goal = way[homing.next];
    const last = homing.next === way.length - 1;
    const far = Math.hypot(goal.x - at.x, goal.z - at.z);
    const x = (goal.x - at.x) / (far || 1);
    const z = (goal.z - at.z) / (far || 1);
    const turn = far > 0.05 ? turnTo(one.yaw, Math.atan2(-x, -z)) : 0;
    one.yaw += turn * (1 - Math.exp(-HORSES.turn * dt));
    // Slower round a corner, and to a stop.
    const most = last ? 1.4 + far * 1.1 : Infinity;
    const wet = at.y < -0.3;
    const fastest = wet ? H.swims : (goal.pace ?? H.speed);
    const want = Math.min(most, fastest * Math.max(0.3, Math.cos(turn)));
    going.speed = ease(going.speed, want, 2.2);
    const by = Math.min(far, going.speed * dt);
    if (!wet) {
      this.jump(one, homing, x, z, far);
    }
    at.x += x * by;
    at.z += z * by;
    if (
      homing.errand &&
      !homing.hop &&
      goal.pace !== HORSES.stabled.walks &&
      far > 1.5
    ) {
      this.giveWay(one, x, z, dt);
    }
    if (far - by < (last ? 0.3 : 0.05)) {
      homing.next++;
      if (homing.next === way.length) {
        if (homing.errand) {
          one.housed = homing.errand === "in";
          one.homing = null;
          one.due = between(HORSES.stabled[one.housed ? "inside" : "outside"]);
          one.wait = 2;
          return true;
        }
        const there = Math.hypot(home[0] - at.x, home[1] - at.z) < 3;
        one.homing = there ? null : setOff(0);
        if (there) {
          one.left = one.to = null;
          one.wait = 2;
        }
      }
    }
    const floor = town.floor(at.x, at.z, at.y);
    const {hop} = homing;
    if (hop) {
      at.y += hop.up * dt - (hop.pull * dt * dt) / 2;
      hop.up -= hop.pull * dt;
      if (at.y <= floor && hop.up < 0) {
        homing.hop = null;
      }
    }
    if (!homing.hop) {
      at.y = at.y > floor + 0.5 ? Math.max(floor, at.y - 9 * dt) : floor;
    }
    at.y = Math.max(at.y, floor);
    going.climb = ease(going.climb, homing.hop?.up ?? 0, 14);
    going.air = ease(going.air, homing.hop ? 1 : 0, 13);
    going.swim = ease(going.swim, floor < -0.8 ? 1 : 0, 5);
    going.graze = ease(going.graze, 0, 5);
    going.lean = ease(going.lean, 0, 5);
    going.look = ease(going.look, THREE.MathUtils.clamp(turn, -0.7, 0.7), 7);
    return true;
  }

  /** Feels out a bit more of the way home, or of the first stretch of it. */
  private lookForWay(one: One, homing: Homing, dt: number): void {
    const {at, home, stall} = one;
    const H = HORSES.homeward;
    const {errand} = homing;
    if (errand && stall && !homing.search) {
      const [x, z] = inFrom(stall, -HORSES.stabled.front);
      homing.spent = 0;
      homing.search =
        errand === "in"
          ? this.town.way(at, x, z)
          : this.town.way(
              {x, z, y: this.town.floor(x, z, at.y + 0.5)},
              home[0],
              home[1],
            );
    } else if (!homing.search) {
      const a =
        Math.atan2(home[1] - at.z, home[0] - at.x) +
        (H.aside[homing.tries - 1] ?? 0);
      homing.spent = 0;
      homing.search =
        homing.tries === 0
          ? this.town.way(at, home[0], home[1])
          : this.town.way(
              at,
              at.x + Math.cos(a) * H.leg,
              at.z + Math.sin(a) * H.leg,
            );
    }
    const until = performance.now() + H.slice;
    let step = homing.search.next();
    while (!step.done && performance.now() < until) {
      step = homing.search.next();
    }
    homing.spent += dt;
    if (!step.done && homing.spent < H.patience) {
      return;
    }
    homing.search = null;
    if (step.done && step.value && step.value.length > 1) {
      if (homing.wait > 0) {
        // Found already, but it has not finished looking round.
        const {value} = step;
        homing.search = (function* () {
          return value;
        })();
        return;
      }
      homing.way = errand ? this.paced(one, errand, step.value) : step.value;
      homing.next = 1;
      one.housed = one.grazing = false;
    } else if (errand) {
      // Not this time. It stays where it is.
      one.homing = null;
      one.due = HORSES.stabled.outside[0];
    } else if (++homing.tries > H.aside.length) {
      one.homing = setOff(H.again);
      one.left = [at.x, at.z];
    }
  }

  /** Up in time for a fence in front of it, to be at the top of its jump as it
   *  goes over. */
  private jump(
    one: One,
    homing: Homing,
    x: number,
    z: number,
    far: number,
  ): void {
    const {at, going} = one;
    const pace = Math.max(going.speed, 1);
    const reach = Math.min(far + 0.3, pace * HOP.sees);
    const bx = at.x + x * reach;
    const bz = at.z + z * reach;
    const lie = Math.max(
      this.town.floor(at.x, at.z, at.y),
      this.town.floor(bx, bz, at.y),
    );
    const wall = this.town.fence(at.x, at.z, bx, bz, lie);
    if (!wall) {
      return;
    }
    const {hop} = homing;
    // In the air already, it has only the far side of it to clear.
    const thick = wall.hedge && !hop;
    const past = thick ? HOP.hedge.half : 0;
    const more = thick ? overHedge(pace) : 0;
    const need = wall.top + HOP.clear + more - at.y;
    const t = Math.max(HOP.soonest, (wall.share * reach + past) / pace);
    const enough = hop && hop.up * t - (hop.pull * t * t) / 2 >= need - 0.1;
    if (need > 0 && !enough && t <= Math.sqrt((2 * need) / HOP.gravity)) {
      homing.hop = {up: (2 * need) / t, pull: (2 * need) / (t * t)};
    }
  }

  /** What one does when nobody is on it. */
  private roam(
    one: One,
    away: number,
    dx: number,
    dz: number,
    dt: number,
  ): void {
    const {at, going, left, town} = {...one, town: this.town};
    const ease = (now: number, to: number, rate: number): number =>
      now + (to - now) * (1 - Math.exp(-rate * dt));
    const watching = away < HORSES.watches && one.pace <= HORSES.trot;
    let look = 0;
    if (watching) {
      // The way it would have to turn its head to see them.
      look = THREE.MathUtils.clamp(
        turnTo(one.yaw, Math.atan2(-dx, -dz)),
        -1.1,
        1.1,
      );
      one.to = null;
      one.wait = Math.max(one.wait, 1.5);
    }
    one.wait -= dt;
    one.due -= dt;
    if (one.stall && !left && !watching && !one.to && one.due <= 0) {
      one.homing = setOff(0, "in");
      one.grazing = false;
    }
    if (one.wait <= 0 && !watching) {
      one.grazing = false;
      one.to = null;
      if (Math.random() < HORSES.restless) {
        one.to = this.somewhere(one);
        one.pace = Math.random() < 0.22 ? HORSES.trot : HORSES.walk;
        one.wait = 25;
      }
      if (!one.to) {
        const green = town.grass(at.x, at.z, at.y);
        one.grazing = Math.random() < (green ? 0.85 : 0.25);
        one.wait = 4 + Math.random() * 7;
      }
    }
    let want = 0;
    if (one.to) {
      const [tx, tz] = one.to;
      const far = Math.hypot(tx - at.x, tz - at.z);
      const turn = turnTo(one.yaw, Math.atan2(at.x - tx, at.z - tz));
      const most = HORSES.turns * (0.6 + going.speed * 0.25) * dt;
      one.yaw += THREE.MathUtils.clamp(turn, -most, most);
      look = THREE.MathUtils.clamp(turn, -0.5, 0.5);
      want = one.pace * Math.max(0.35, Math.cos(turn));
      if (far < 0.6 + going.speed * 0.4 || this.crowded(one)) {
        one.to = null;
        one.pace = HORSES.walk;
        one.wait = 1 + Math.random() * 3;
      }
    }
    going.speed = ease(going.speed, want, want > 3 ? 3 : 2.2);
    going.climb = ease(going.climb, 0, 8);
    going.air = ease(going.air, 0, 8);
    going.lean = ease(going.lean, 0, 5);
    going.look = ease(going.look, look, 2.5);
    going.graze = ease(
      going.graze,
      one.grazing && !watching && going.speed < 0.15 ? 1 : 0,
      1.6,
    );
    if (going.speed > 0.02) {
      const x = at.x - Math.sin(one.yaw) * going.speed * dt;
      const z = at.z - Math.cos(one.yaw) * going.speed * dt;
      if (town.room(x, z, at.y) && !town.fenced(at.x, at.z, x, z, at.y)) {
        at.x = x;
        at.z = z;
      } else {
        one.to = null;
        one.wait = Math.min(one.wait, 1);
      }
    }
    const floor = town.floor(at.x, at.z, at.y);
    going.swim = ease(going.swim, floor < -0.8 ? 1 : 0, 4);
    at.y = at.y > floor + 0.5 ? Math.max(floor, at.y - 9 * dt) : floor;
  }

  /** Another one is right in front. */
  private crowded(one: One): boolean {
    const x = one.at.x - Math.sin(one.yaw) * 1.7;
    const z = one.at.z - Math.cos(one.yaw) * 1.7;
    return this.all.some(
      o => o !== one && Math.hypot(o.at.x - x, o.at.z - z) < 1.6,
    );
  }

  /** Somewhere to walk to with nothing in the way; as far as can be from
   *  `from`, if that is given. */
  private somewhere(one: One, from?: THREE.Vector3): Spot | null {
    const {at, left, ground} = one;
    let best: Spot | null = null;
    let most = 0;
    for (let n = 0; n < 14; n++) {
      let spot: Spot;
      if (left) {
        const a = Math.random() * Math.PI * 2;
        const far = Math.random() * HORSES.strays;
        spot = [left[0] + Math.cos(a) * far, left[1] + Math.sin(a) * far];
      } else {
        const [ax, az] = ground[Math.floor(Math.random() * ground.length)];
        const [bx, bz] = ground[Math.floor(Math.random() * ground.length)];
        const k = Math.random();
        const j = Math.random();
        // Anywhere between two of its corners and where it began.
        spot = [
          (ax + (bx - ax) * k) * j + one.home[0] * (1 - j),
          (az + (bz - az) * k) * j + one.home[1] * (1 - j),
        ];
        if (!inside(ground, spot[0], spot[1])) {
          continue;
        }
      }
      const far = Math.hypot(spot[0] - at.x, spot[1] - at.z);
      if (far < 3 || !this.open(one, spot, far)) {
        continue;
      }
      const good = from
        ? Math.hypot(spot[0] - from.x, spot[1] - from.z)
        : Math.random();
      if (good > most) {
        most = good;
        best = spot;
      }
    }
    return best;
  }

  private open(one: One, [x, z]: Spot, far: number): boolean {
    const {at, left, ground} = one;
    const steps = Math.ceil(far);
    let [px, pz, y] = [at.x, at.z, at.y];
    for (let k = 1; k <= steps; k++) {
      const qx = at.x + ((x - at.x) * k) / steps;
      const qz = at.z + ((z - at.z) * k) / steps;
      if (
        (!left && !inside(ground, qx, qz)) ||
        !this.town.room(qx, qz, y) ||
        this.town.fenced(px, pz, qx, qz, y)
      ) {
        return false;
      }
      y = this.town.floor(qx, qz, y);
      [px, pz] = [qx, qz];
    }
    return true;
  }

  /** Nobody walks through one. */
  private keepOut(one: One, fly: FlyCamera): void {
    const {at, yaw, horse} = one;
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
    const dx = fly.position.x - at.x;
    const dz = fly.position.z - at.z;
    const along = THREE.MathUtils.clamp(
      dx * fx + dz * fz,
      -0.6 * horse.size,
      0.75 * horse.size,
    );
    const ox = dx - fx * along;
    const oz = dz - fz * along;
    const off = Math.hypot(ox, oz);
    const clear = HORSES.wide;
    if (off < clear && off > 1e-4) {
      fly.position.x += (ox / off) * (clear - off);
      fly.position.z += (oz / off) * (clear - off);
    }
  }
}

/** A soft dark patch, for under the ones that are not in the person's own
 *  shadow picture: see person/figure.ts. */
export function shadowPicture(): THREE.MeshBasicMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  const fade = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  fade.addColorStop(0, "rgba(0,0,0,0.62)");
  fade.addColorStop(0.55, "rgba(0,0,0,0.42)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}
