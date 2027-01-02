import * as THREE from "three";
import {HORSES, MEETING, RACING} from "../config";
import type {Mount} from "../horses/herd";
import {shadowPicture} from "../horses/herd";
import type {Going} from "../horses/horse";
import {Horse} from "../horses/horse";
import type {Coat} from "../horses/coat";
import {Doing, Person} from "../person/person";
import {onOval, overOval} from "./oval";

// Somebody else in the horse race. They go along the course itself, over to
// the rail when there is room there and round whoever is in front.

export type Jockey = (typeof MEETING.race.rivals)[number];

export class Rider {
  readonly group = new THREE.Group();
  gone = 0;
  off = 0;
  v = 0;
  /** Seconds that they took, or 0. */
  time = 0;
  readonly at = new THREE.Vector3();
  private yaw = 0;
  private aside = 0;
  private readonly horse: Horse;
  private readonly person: Person;
  private readonly shadow: THREE.Mesh;
  private readonly doing: Doing;
  private readonly mount: Mount = {
    seat: new THREE.Vector3(),
    yaw: 0,
    tip: 0,
    speed: 0,
  };
  private readonly going: Going = {
    speed: 0,
    climb: 0,
    air: 0,
    swim: 0,
    graze: 0,
    look: 0,
    lean: 0,
    slope: 0,
  };

  constructor(
    readonly who: Jockey,
    doing: Doing,
    private readonly floor: (x: number, z: number, y: number) => number,
  ) {
    this.horse = new Horse(who.coat as Coat, 1);
    this.person = new Person({...who.look, silks: who.colour});
    this.person.dressFor("racing", true);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 3).rotateX(-Math.PI / 2),
      shadowPicture(),
    );
    this.shadow.renderOrder = 1;
    this.group.add(this.horse.mesh, this.shadow, this.person.group);
    this.doing = {
      ...doing,
      feet: this.at,
      velocity: new THREE.Vector3(),
      size: 1,
      way: "foot",
      landed: Infinity,
      ready: false,
      launch: 0,
      skid: false,
      hop: 0,
      sprint: 0,
      pace: 0,
      slip: 0,
      tuck: 0,
      header: {much: 0, over: 0, bent: 0},
      falls: false,
      cuddle: false,
      pets: false,
      bench: null,
    };
  }

  place(gone: number, off: number): void {
    Object.assign(this, {gone, off, v: 0, time: 0, aside: 0});
    this.going.speed = 0;
    this.yaw = onOval(gone, off).yaw;
    for (let k = 0; k < 20; k++) {
      this.stand(1 / 30);
    }
  }

  /** One frame. `ahead` is how far in front of the player they are, and
   *  `others` everybody they are to keep clear of. */
  ride(
    others: ReadonlyArray<{gone: number; off: number; v: number}>,
    ahead: number,
    stop: number,
    dt: number,
  ): void {
    const {top, pull, crosses, over, eases, hurries} = MEETING.race;
    const {half, room} = MEETING.oval;
    const far = Math.min(1, Math.abs(ahead) / over);
    let want = top * this.who.skill;
    want *= ahead > 0 ? 1 - eases * far : 1 + hurries * far;
    if (stop < Infinity) {
      want = Math.min(want, Math.sqrt(6 * Math.max(0, stop - this.gone)));
    }
    let goal = this.who.likes * (half - room);
    for (const o of others) {
      const gap = o.gone - this.gone;
      if (o === this || gap < -1.5 || gap > 6) {
        continue;
      }
      if (Math.abs(o.off - goal) < 1.5) {
        goal = o.off + (o.off > 0 ? -1.7 : 1.7);
      }
      if (gap > 0 && Math.abs(o.off - this.off) < 1 && gap < 3.4) {
        want = Math.min(want, o.v);
      }
    }
    const rate = THREE.MathUtils.clamp(goal - this.off, -crosses, crosses);
    this.aside += (rate * Math.min(1, this.v / 6) - this.aside) * 3 * dt;
    this.off = this.keep(this.off + this.aside * dt);
    this.v = THREE.MathUtils.clamp(
      want,
      Math.max(0, this.v - 7 * dt),
      this.v + pull * dt,
    );
    this.gone += this.v * dt;
    this.stand(dt);
  }

  /** One frame of being where another screen has them, which is the one that is
   *  riding them: as `led` in racing/rival.ts. */
  led(to: {gone: number; off: number; v: number}, dt: number): void {
    const k = 1 - Math.exp(-RACING.shared.eases * dt);
    const was = this.off;
    this.v = to.v;
    this.gone += to.v * dt;
    const far = to.gone - this.gone;
    this.gone += Math.abs(far) > RACING.shared.jump ? far : far * k;
    this.off += (to.off - this.off) * k;
    const aside = (this.off - was) / dt;
    this.aside += (aside - this.aside) * (1 - Math.exp(-4 * dt));
    this.stand(dt);
  }

  keep(off: number): number {
    const most = MEETING.oval.half - MEETING.oval.room;
    return THREE.MathUtils.clamp(off, -most, most);
  }

  private stand(dt: number): void {
    const {at, going, horse, mount, doing} = this;
    const {x, z, yaw} = onOval(this.gone, this.off);
    at.set(x, this.floor(x, z, 1000), z);
    const lean = Math.atan2(this.aside, Math.max(4, this.v));
    const turn = Math.atan2(
      Math.sin(yaw + lean - this.yaw),
      Math.cos(yaw + lean - this.yaw),
    );
    this.yaw += turn * (1 - Math.exp(-HORSES.turn * dt));
    going.speed += (this.v - going.speed) * (1 - Math.exp(-9 * dt));
    const [ax, az] = [-Math.sin(this.yaw) * 0.6, -Math.cos(this.yaw) * 0.6];
    const rise =
      this.floor(x + ax, z + az, at.y) - this.floor(x - ax, z - az, at.y);
    going.slope += (Math.atan(rise / 1.2) - going.slope) * Math.min(1, 8 * dt);
    horse.mesh.position.copy(at);
    horse.mesh.rotation.y = this.yaw + Math.PI;
    const [sx, sz] = HORSES.shade;
    this.shadow.position.set(x + sx, at.y + 0.05, z + sz);
    this.shadow.rotation.set(-going.slope, this.yaw + Math.PI, 0, "YXZ");
    horse.pose(going, dt);
    mount.tip = horse.seat(mount.seat);
    mount.yaw = this.yaw;
    mount.speed = going.speed;
    doing.velocity.set(
      -Math.sin(this.yaw) * this.v,
      0,
      -Math.cos(this.yaw) * this.v,
    );
    doing.yaw = this.yaw;
    this.person.update(doing, dt, mount);
  }

  /** Shoved over by somebody who has run into them. */
  shove(x: number, z: number): void {
    this.off = this.keep(overOval(this.at.x + x, this.at.z + z).off);
  }
}
