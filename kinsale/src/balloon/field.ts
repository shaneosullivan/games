import * as THREE from "three";
import {BALLOON} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import {Balloon} from "./balloon";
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

  constructor(sky: Sky, land: Sky["top"]) {
    this.all = BALLOON.all.map(spec => new Balloon(spec, sky, land));
    this.group.add(...this.all.map(one => one.group));
  }

  /** All of them back, for somebody who is on their way there. */
  gather(): void {
    this.all.filter(one => one.astray).forEach(one => one.goHome());
  }

  /** After the camera has moved. */
  update(fly: FlyCamera, camera: THREE.PerspectiveCamera, dt: number): void {
    const {feet, way} = fly.doing;
    const afoot = way === "foot" && !fly.riding && !fly.driven && !fly.floats;
    this.seen.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    this.view.setFromProjectionMatrix(this.seen);
    this.near = null;
    this.heard = 0;
    let least: number = BALLOON.reach;
    for (const one of this.all) {
      if (fly.floats === one) {
        one.astray = true;
        one.unseen = 0;
        this.heard = Math.max(this.heard, one.burning);
        continue;
      }
      const far = one.at.distanceTo(camera.position);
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
        this.ball.center.copy(one.at).y += 9;
        this.ball.radius = 10;
        const inSight =
          off < BALLOON.back.near ||
          (far < BALLOON.back.far && this.view.intersectsSphere(this.ball));
        one.unseen = inSight ? 0 : one.unseen + dt;
        if (one.unseen > BALLOON.back.after) {
          one.goHome();
        }
      }
    }
    if (dt > 0) {
      this.all.forEach((one, n) => {
        for (const other of this.all.slice(n + 1)) {
          this.meet(one, other, fly.floats);
        }
      });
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
}
