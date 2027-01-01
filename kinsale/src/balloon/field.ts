import * as THREE from "three";
import {BALLOON} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import {air} from "../render/air";
import {beams} from "../render/beams";
import {Balloon} from "./balloon";
import {paintOf} from "./looks";
import type {Sky} from "./balloon";

// The balloons in the field to the north-west, to pick one from. One that is
// left somewhere comes down by itself, and is back in the field once nobody is
// looking. Flown into one another they bounce, and those with nobody in them
// float back to their places.

export class Balloons {
  readonly group = new THREE.Group();
  readonly all: ReadonlyArray<Balloon>;
  /** The one that they could get into. */
  near: Balloon | null = null;
  /** How loud the burners are where they are. */
  heard = 0;
  private readonly view = new THREE.Frustum();
  private readonly seen = new THREE.Matrix4();
  private readonly ball = new THREE.Sphere();

  /** Told when two of them meet, how fast they did, and where. */
  onBump: (hard: number, at: THREE.Vector3) => void = () => {};
  private readonly way = new THREE.Vector3();
  private readonly apart = new THREE.Vector3();
  private readonly push = new THREE.Vector3();

  constructor(
    private readonly sky: Sky,
    private readonly land: Sky["top"],
    /** Whether something on the ground there can be seen, with nothing in the
     *  way of it. */
    private readonly sees: (x: number, y: number, z: number) => boolean,
  ) {
    this.all = BALLOON.all.map(spec => new Balloon(spec, sky, land));
    this.group.add(...this.all.map(one => one.group));
  }

  /** Another just like one of them, for somebody else to be up in. */
  another(which: number): Balloon {
    return new Balloon(this.all[which].spec, this.sky, this.land);
  }

  /** All of them back, for somebody who is on their way there. */
  gather(): void {
    this.all.filter(one => one.astray).forEach(one => one.goHome());
    this.all.forEach(one => paintOf(one.spec.look).expect());
  }

  /** After the camera has moved. */
  update(fly: FlyCamera, camera: THREE.PerspectiveCamera, dt: number): void {
    const {feet, way} = fly.doing;
    const afoot = way === "foot" && !fly.riding && !fly.driven && !fly.aboard;
    this.seen.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    this.view.setFromProjectionMatrix(this.seen);
    this.near = null;
    this.heard = 0;
    let least: number = BALLOON.reach;
    for (const one of this.all) {
      const far = one.at.distanceTo(camera.position);
      one.seenFrom(far);
      if (fly.floats === one) {
        one.astray = true;
        one.unseen = 0;
        this.heard = Math.max(this.heard, one.burning);
        continue;
      }
      one.group.visible = far < BALLOON.seenFrom;
      if (far < BALLOON.seenFrom || one.astray) {
        one.go(0, 0, 0, false, dt);
      }
      this.heard = Math.max(
        this.heard,
        one.burning * Math.max(0, 1 - far / BALLOON.heard),
      );
      const off = Math.hypot(one.at.x - feet.x, one.at.z - feet.z);
      if (afoot && off < least && Math.abs(one.at.y - feet.y) < 1.6) {
        least = off;
        this.near = one;
      }
      if (one.astray) {
        const inSight = off < BALLOON.back.near || this.shows(one, far);
        one.unseen = inSight ? 0 : one.unseen + dt;
        if (one.unseen > BALLOON.back.after) {
          one.goHome();
        }
      }
    }
    for (const one of this.all) {
      const free = !fly.riding && !fly.driven && !fly.aboard;
      one.meets(free ? fly.position : null, fly.velocity, feet, dt);
    }
    this.shine(camera);
    if (dt > 0) {
      this.all.forEach((one, n) => {
        for (const other of this.all.slice(n + 1)) {
          this.meet(one, other, fly.floats);
        }
      });
    }
  }

  /** The highest that any cloth is lying there, to be walked on. */
  clothTop(x: number, z: number): number {
    return Math.max(...this.all.map(one => one.clothTop(x, z)));
  }

  /** At night, the brightest of them lights the ground. */
  private shine(camera: THREE.PerspectiveCamera): void {
    const {power, high} = BALLOON.lantern;
    const light = beams.burnAt.value;
    light.w = 0;
    for (const one of this.all) {
      const near = one.at.distanceTo(camera.position) < BALLOON.back.far;
      const much = near ? one.lantern * power * air.lamps.value : 0;
      if (much > Math.max(light.w, 0.002)) {
        light.set(one.at.x, one.at.y + high, one.at.z, much);
      }
    }
  }

  /** Puts two of them that are into each other apart, and sends them off. */
  private meet(a: Balloon, b: Balloon, held: Balloon | null): void {
    const {balls, bounce, least} = BALLOON.bumps;
    const {way, apart, push} = this;
    const reach = balls[0][1] * 2;
    if (Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) > reach) {
      return;
    }
    if (Math.max(a.crumpled, b.crumpled) > BALLOON.crumple.lifts) {
      // There is only cloth on the ground, where a balloon was.
      return;
    }
    let deep = 0;
    for (const [ya, ra] of balls) {
      for (const [yb, rb] of balls) {
        apart.subVectors(b.at, a.at).y += yb - ya;
        const far = apart.length();
        if (ra + rb - far > deep) {
          deep = ra + rb - far;
          if (far < 0.1) {
            // One was put right on top of the other: any way out will do.
            apart.set(1, 0, 0);
          }
          way.copy(apart).normalize();
        }
      }
    }
    if (deep === 0) {
      return;
    }
    const by = Math.min(deep, 0.6) / 2;
    a.shove(-way.x * by, -way.y * by, -way.z * by);
    b.shove(way.x * by, way.y * by, way.z * by);
    const meeting = a.velocity.dot(way) - b.velocity.dot(way);
    if (meeting <= 0.05) {
      return;
    }
    const parts = Math.max(least, meeting * bounce);
    push.copy(way).multiplyScalar((meeting + parts) / 2);
    b.knock(push, meeting, b === held);
    a.knock(push.negate(), meeting, a === held);
    if (meeting > 0.8) {
      this.onBump(meeting, a.at);
    }
  }

  /** Up in the air there is little that could hide one. */
  private shows(one: Balloon, far: number): boolean {
    if (one.crumpled < 1) {
      this.ball.center.copy(one.at).y += 9;
      this.ball.radius = 10;
      return far < BALLOON.back.far && this.view.intersectsSphere(this.ball);
    }
    for (const {x, y, z} of one.parts()) {
      if (this.sees(x, y, z)) {
        return true;
      }
    }
    return false;
  }
}
