import * as THREE from "three";
import {SAILING} from "../config";
import type {Lie, Vessel} from "./vessel";

/** Somebody else's boat, and where they stand on it while it is being sailed. */
export class Deck {
  readonly spot = new THREE.Vector3();
  yaw = 0;
  /** How far it has come round since the last frame, radians. */
  turned = 0;
  /** How it last lay, and how long there has been no word of it, seconds. */
  private lay: Lie | null = null;
  private missing = 0;

  constructor(
    /** Who is sailing it, by their seat. */
    readonly whose: number,
    private readonly place: number,
    private readonly vessel: Vessel,
    private readonly how: () => Lie | null,
  ) {}

  /** Where they would step off it from, as on a boat of their own. */
  get helm(): THREE.Vector3 {
    return this.spot;
  }

  /** How far off it is looked at from: it is the same as if it was theirs. */
  get camera(): Vessel["camera"] {
    return this.vessel.camera;
  }

  /** One frame. False once there is nobody sailing it any more. */
  keepUp(dt: number): boolean {
    const how = this.how();
    if (how) {
      this.missing = 0;
      const turn = this.lay ? how.heading - this.lay.heading : 0;
      this.turned = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.lay = {...how};
      this.yaw = how.heading - Math.PI / 2;
      this.vessel.standOn(this.place, how, this.spot);
    } else {
      // It may only be their wi-fi. It stays where it was for a while.
      this.turned = 0;
      this.missing += dt;
    }
    return this.lay !== null && this.missing < SAILING.waitsFor;
  }

  *beside(): Generator<readonly [number, number]> {
    if (this.lay) {
      yield* this.vessel.beside(this.lay);
    }
  }

  /** The boat is not theirs to leave anywhere. */
  leave(): void {}
}
