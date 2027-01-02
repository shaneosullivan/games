import * as THREE from "three";
import {FAIR} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import {air} from "../render/air";
import {beams} from "../render/beams";
import {solids} from "../world/solids";
import {Bumpers} from "./bumpers";
import {Carousel} from "./carousel";
import {Castle} from "./castle";
import {Chairs} from "./chairs";
import {Helter} from "./helter";
import {bright} from "./kit";
import type {Ride} from "./ride";
import {Ship} from "./ship";
import {Teacups, Waltzer} from "./spinners";
import {STANDS, buildStalls} from "./stalls";
import {Wheel} from "./wheel";

// The fun fair at Belgooly. The village has one at its festival every summer, on
// the GAA pitch, which is where this is. Nobody has published what was at it,
// and so the rides are those that the travelling fairs round here bring: a big
// wheel, a waltzer, bumper cars, swing boats and the rest.
//
// They all go round by themselves, and any of them can be got on to. While they
// are on one it is FlyCamera that moves it along, as it needs to know where
// they are; everything else is moved from here.

interface Placed {
  ride: Ride;
  u: number;
  v: number;
  turned: number;
}

export class Fair {
  readonly group = new THREE.Group();
  readonly all: ReadonlyArray<Ride>;
  /** The one that they could get on. */
  near: Ride | null = null;
  /** How loud the organ is where they are, from 0 to 1. */
  heard = 0;
  /** Told when something bumps: what, and how hard. */
  onBump: (ride: Ride, hard: number) => void = () => {};
  private readonly placed: ReadonlyArray<Placed>;
  private time = 0;
  private readonly spot = new THREE.Vector3();

  constructor(private readonly land: (x: number, z: number) => number) {
    const [x, z] = FAIR.middle;
    this.group.position.set(x, 0, z);
    this.group.rotation.y = FAIR.turned;
    this.group.updateMatrixWorld();
    const place = (
      ride: Ride,
      [u, v, turned]: readonly [number, number, number],
    ): Placed => {
      const [a, b] = ride.edge;
      let y = -Infinity;
      for (const du of [-a, 0, a]) {
        for (const dv of [-b, 0, b]) {
          y = Math.max(y, this.low(u + du, v + dv));
        }
      }
      ride.group.position.set(u, y, v);
      ride.group.rotation.y = turned;
      this.group.add(ride.group);
      ride.onBump = hard => this.onBump(ride, hard);
      return {ride, u, v, turned};
    };
    this.placed = [
      place(new Wheel(), FAIR.wheel.at),
      place(new Carousel(), FAIR.carousel.at),
      place(new Chairs(), FAIR.chairs.at),
      place(new Waltzer(), FAIR.waltzer.at),
      place(new Teacups(), FAIR.cups.at),
      place(new Bumpers(), FAIR.bumpers.at),
      place(new Ship(), FAIR.ship.at),
      place(new Helter(), FAIR.helter.at),
      place(new Castle(), FAIR.castle.at),
    ];
    this.all = this.placed.map(({ride}) => ride);
    this.group.add(buildStalls((u, v) => this.low(u, v)));
    this.group.updateMatrixWorld();
    this.stand();
  }

  /** So far along the pitch and across it, in the world. */
  at(u: number, v: number): THREE.Vector3 {
    const [x, z] = FAIR.middle;
    const [c, s] = [Math.cos(FAIR.turned), Math.sin(FAIR.turned)];
    return this.spot.set(x + c * u + s * v, 0, z - s * u + c * v);
  }

  private low(u: number, v: number): number {
    const {x, z} = this.at(u, v);
    return this.land(x, z);
  }

  /** What is in the way of anybody on their feet, or flying. */
  private stand(): void {
    const ring = (
      u: number,
      v: number,
      a: number,
      b: number,
      high: number,
      round = false,
    ): void => {
      const corners = round
        ? Array.from({length: 12}, (_, n) => {
            const t = (n / 12) * Math.PI * 2;
            return [Math.cos(t) * a, Math.sin(t) * a];
          })
        : [
            [-a, -b],
            [a, -b],
            [a, b],
            [-a, b],
          ];
      solids.add(
        corners.map(([du, dv]) => {
          const {x, z} = this.at(u + du, v + dv);
          return {x, z};
        }),
        this.low(u, v) + high,
      );
    };
    const {wheel, carousel, chairs, waltzer, cups, ship, helter} = FAIR;
    const {bumpers, castle} = FAIR;
    ring(carousel.at[0], carousel.at[1], carousel.r, 0, 6, true);
    ring(chairs.at[0], chairs.at[1], 2.8, 0, 9, true);
    ring(waltzer.at[0], waltzer.at[1], waltzer.r + 0.5, 0, 1.4, true);
    ring(cups.at[0], cups.at[1], cups.r, 0, 1.2, true);
    ring(helter.at[0], helter.at[1], 3.6, 0, 9.5, true);
    ring(
      bumpers.at[0],
      bumpers.at[1],
      bumpers.half[0] + 0.6,
      bumpers.half[1] + 0.6,
      0.8,
    );
    ring(castle.at[0], castle.at[1], castle.half + 0.5, castle.half + 0.5, 3);
    ring(ship.at[0], ship.at[1], 5.4, 2.6, 2.4);
    for (const s of [-1, 1]) {
      ring(wheel.at[0] + s * 2.5, 0, 0.8, 6.3, 0.9);
    }
    ring(wheel.at[0] - 4.2, 4.6, 1.3, 1, 2.6);
    STANDS.forEach(([u, v, a, b]) => ring(u, v, a, b, 3));
  }

  /** Somewhere to get off a ride on to, the nearest the gate first. */
  beside(ride: Ride): Array<readonly [number, number]> {
    const {u, v} = this.placed.find(one => one.ride === ride)!;
    const [a, b] = ride.edge;
    const in_ = v > 1 ? -1 : 1;
    const spots: ReadonlyArray<readonly [number, number]> =
      Math.abs(v) < 1
        ? [
            [-a - 1.5, 0],
            [-a - 1.5, -5],
            [a + 2, 0],
          ]
        : [
            [3, in_ * (b + 1.6)],
            [-a - 1.6, 0],
            [a + 1.6, 0],
            [0, -in_ * (b + 1.6)],
          ];
    return spots.map(([du, dv]) => {
      const {x, z} = this.at(u + du, v + dv);
      return [x, z] as const;
    });
  }

  /** After the camera has moved. */
  update(fly: FlyCamera, camera: THREE.Camera, dt: number): void {
    const [mx, mz] = FAIR.middle;
    const away = Math.hypot(camera.position.x - mx, camera.position.z - mz);
    this.near = null;
    this.group.visible = away < FAIR.seenFrom;
    this.heard =
      Math.max(0, 1 - Math.max(0, away - 40) / (FAIR.heard - 40)) ** 1.5;
    if (!this.group.visible) {
      return;
    }
    const {feet, way} = fly.doing;
    const afoot = way === "foot" && !fly.riding && !fly.driven && !fly.aboard;
    let least: number = FAIR.reach;
    for (const {ride, u, v, turned} of this.placed) {
      if (ride === fly.rides) {
        continue;
      }
      if (away < FAIR.goesFrom) {
        ride.step(null, Math.min(dt, 0.1));
      }
      const {x, y, z} = ride.group.position;
      if (!afoot || Math.abs(feet.y - y) > 3) {
        continue;
      }
      const [dx, dz] = [feet.x - mx, feet.z - mz];
      const [c, s] = [Math.cos(FAIR.turned), Math.sin(FAIR.turned)];
      const [du, dv] = [c * dx - s * dz - x, s * dx + c * dz - z];
      const [rc, rs] = [Math.cos(turned), Math.sin(turned)];
      const off = ride.outside(rc * du - rs * dv, rs * du + rc * dv);
      if (off < least && Number.isFinite(u + v)) {
        least = off;
        this.near = ride;
      }
    }
    this.shine(camera, away, dt);
  }

  /** The bulbs, by turns; and all of them together on the grass at night. */
  private shine(camera: THREE.Camera, away: number, dt: number): void {
    const {day, night, blinks, grass, high} = FAIR.lights;
    this.time += dt;
    const on = THREE.MathUtils.lerp(day, night, air.lamps.value);
    bright.forEach((now, n) => {
      const beat = Math.sin(this.time * blinks * Math.PI + n * Math.PI);
      now.value = on * THREE.MathUtils.lerp(0.35, 1, 0.5 + 0.5 * beat);
    });
    const light = beams.burnAt.value;
    const much = grass * air.lamps.value;
    if (away < 220 && much > light.w) {
      const [mx, mz] = FAIR.middle;
      const [c, s] = [Math.cos(FAIR.turned), Math.sin(FAIR.turned)];
      const dx = camera.position.x - mx;
      const dz = camera.position.z - mz;
      // Down the middle, as near to them as the lights go.
      const u = THREE.MathUtils.clamp(c * dx - s * dz, -50, 50);
      const {x, z} = this.at(u, 0);
      light.set(x, this.land(x, z) + high, z, much);
    }
  }
}
