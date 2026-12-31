import * as THREE from "three";
import {BALLOON} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import {Balloon} from "./balloon";
import type {Sky} from "./balloon";

// The balloons in the field to the north-west, to pick one from. One that is
// left somewhere comes down by itself, and is back in the field once nobody is
// looking.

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

  constructor(
    sky: Sky,
    land: Sky["top"],
    /** Whether something on the ground there can be seen, with nothing in the
     *  way of it. */
    private readonly sees: (x: number, y: number, z: number) => boolean,
  ) {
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
        const inSight = off < BALLOON.back.near || this.shows(one, far);
        one.unseen = inSight ? 0 : one.unseen + dt;
        if (one.unseen > BALLOON.back.after) {
          one.goHome();
        }
      }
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
