import * as THREE from "three";
import {HORSES} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import type {Landing} from "../person/person";
import {Going, Horse} from "./horse";
import type {Coat} from "./shape";

// The horses at Ringrone. Each has a piece of ground that is its own, and
// goes about on it: a mouthful of grass, a few steps, a look round. Walk up to
// one and it stands and watches you come, and you can get up on it, with no
// saddle, and go anywhere. Get down and it stays about where it was left, and
// is back at home once you are out of sight of it.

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

interface One {
  horse: Horse;
  /** Where its feet are, and the way it faces, as the camera's yaw is
   *  measured. */
  at: THREE.Vector3;
  yaw: number;
  going: Going;
  ground: ReadonlyArray<Spot>;
  home: Spot;
  /** Where it was got down from, if that is not on its own ground. */
  left: Spot | null;
  /** Where it is walking to, how fast, and seconds until it next makes up its
   *  mind. */
  to: Spot | null;
  pace: number;
  wait: number;
  grazing: boolean;
  shadow: THREE.Mesh;
}

/** What the person on one needs to know, to sit on it. */
export interface Mount {
  /** Where they sit, which way it faces, and how far it is tipped nose down. */
  seat: THREE.Vector3;
  yaw: number;
  tip: number;
  /** Metres a second. */
  speed: number;
}

export class Herd {
  readonly group = new THREE.Group();
  private readonly all: ReadonlyArray<One>;
  private ridden: One | null = null;
  /** Set each time a hoof of the one being ridden comes down. */
  onHoof: () => void = () => {};
  readonly mount: Mount = {
    seat: new THREE.Vector3(),
    yaw: 0,
    tip: 0,
    speed: 0,
  };
  /** The one that is near enough to get up on, if any. */
  private offered: One | null = null;

  constructor(private readonly town: Underfoot) {
    const shade = shadowPicture();
    this.all = HORSES.herd.map(({coat, scale, ground, at, yaw}) => {
      const horse = new Horse(coat as Coat, scale);
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 3).rotateX(-Math.PI / 2),
        shade,
      );
      shadow.renderOrder = 1;
      this.group.add(horse.mesh, shadow);
      const [x, z] = at;
      const one: One = {
        horse,
        shadow,
        at: new THREE.Vector3(x, town.floor(x, z, 1000), z),
        yaw,
        going: {
          speed: 0,
          climb: 0,
          air: 0,
          swim: 0,
          graze: 0,
          look: 0,
          slope: 0,
        },
        ground: HORSES.grounds[ground],
        home: at,
        left: null,
        to: null,
        pace: HORSES.walk,
        wait: Math.random() * 6,
        grazing: Math.random() < 0.6,
      };
      horse.onHoof = () => {
        if (this.ridden === one) {
          this.onHoof();
        }
      };
      return one;
    });
  }

  /** The horse that is being ridden, to be in the same shadow. */
  get under(): THREE.Object3D | null {
    return this.ridden?.horse.mesh ?? null;
  }

  /** Whether there is one to get up on. */
  get near(): boolean {
    return this.offered !== null;
  }

  /** Up on the nearest one. */
  getUp(fly: FlyCamera): void {
    const one = this.offered;
    if (one && !fly.riding) {
      this.ridden = one;
      this.offered = null;
      one.left = one.to = null;
      fly.mount(one.at.x, one.at.z, one.yaw);
    }
  }

  /** Off they go, if somebody lands hard among them. */
  scare(bang: Landing): void {
    for (const one of this.all) {
      const far = Math.hypot(one.at.x - bang.at.x, one.at.z - bang.at.z);
      if (one !== this.ridden && far < HORSES.scared.within) {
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
      one.left = inside(one.ground, x, z) ? null : [x, z];
      one.wait = 5;
      one.grazing = false;
      this.ridden = null;
    }
    const {doing} = fly;
    const afoot = doing.way === "foot" && !fly.riding;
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
      if (!seen) {
        if (one.left) {
          const [x, z] = one.home;
          one.at.set(x, this.town.floor(x, z, 1000), z);
          one.left = one.to = null;
        }
        continue;
      }
      const dx = doing.feet.x - one.at.x;
      const dz = doing.feet.z - one.at.z;
      const away = Math.hypot(dx, dz);
      const level = Math.abs(doing.feet.y - one.at.y) < 1.5;
      this.roam(one, afoot && level ? away : Infinity, dx, dz, dt);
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
          const by = k * horse.scale;
          yield [at.x - Math.sin(yaw) * by, at.z - Math.cos(yaw) * by];
        }
      }
    }
  }

  /** Goes where whoever is on it goes. */
  private carry(one: One, fly: FlyCamera, dt: number): void {
    const {doing} = fly;
    const {going, at} = one;
    const {velocity} = doing;
    const fast = Math.hypot(velocity.x, velocity.z);
    going.speed += (fast - going.speed) * (1 - Math.exp(-9 * dt));
    going.climb += (velocity.y - going.climb) * (1 - Math.exp(-14 * dt));
    const ease = (now: number, to: number, rate: number): number =>
      now + (to - now) * (1 - Math.exp(-rate * dt));
    going.air = ease(going.air, fly.airborne ? 1 : 0, 13);
    going.swim = ease(going.swim, doing.way === "swim" ? 1 : 0, 5);
    going.graze = ease(going.graze, 0, 5);
    const turn = turnTo(one.yaw, doing.yaw);
    one.yaw += turn * (1 - Math.exp(-HORSES.turn * dt));
    // It looks where it is about to go.
    going.look = ease(going.look, THREE.MathUtils.clamp(turn, -0.7, 0.7), 7);
    at.copy(doing.feet);
    this.place(one, dt);
    one.horse.pose(going, dt);
    const {mount} = this;
    mount.tip = one.horse.seat(mount.seat);
    mount.yaw = one.yaw;
    mount.speed = going.speed;
  }

  /** Stood on the slope, facing the way it does. */
  private place(one: One, dt = Infinity): void {
    const {at, yaw, horse, going, shadow} = one;
    const x = -Math.sin(yaw) * 0.6;
    const z = -Math.cos(yaw) * 0.6;
    const y = at.y;
    const rise =
      this.town.floor(at.x + x, at.z + z, y) -
      this.town.floor(at.x - x, at.z - z, y);
    // Half over the edge of a wall is not a slope.
    const slope =
      Math.abs(rise) < 1.1 && going.swim < 0.5 ? Math.atan(rise / 1.2) : 0;
    going.slope += (slope - going.slope) * (1 - Math.exp(-8 * dt));
    horse.mesh.position.copy(at);
    horse.mesh.rotation.y = yaw + Math.PI;
    shadow.position.set(
      at.x + HORSES.shade[0],
      at.y + 0.05,
      at.z + HORSES.shade[1],
    );
    shadow.rotation.set(-going.slope, yaw + Math.PI, 0, "YXZ");
  }

  /** What one does when nobody is on it. */
  private roam(
    one: One,
    away: number,
    dx: number,
    dz: number,
    dt: number,
  ): void {
    const {at, going, town} = {...one, town: this.town};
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
      -0.6 * horse.scale,
      0.75 * horse.scale,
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
function shadowPicture(): THREE.MeshBasicMaterial {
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
