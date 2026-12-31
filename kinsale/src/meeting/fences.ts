import * as THREE from "three";
import {MEETING} from "../config";
import {air} from "../render/air";
import {MeshBuilder} from "../render/builder";
import {dress, townMaterial} from "../render/lit";
import type {Streets} from "../world/streets";
import {fromWorld, toWorld} from "./oval";

// The show jumping: eight fences of coloured poles in the middle of the
// racecourse, to be jumped in order. A pole that is hit comes down, and is put
// up again a while after.

interface Pole {
  mesh: THREE.Mesh;
  /** Where it lies in its cups. */
  rest: THREE.Vector3;
  frame: THREE.Quaternion;
  /** How far it has to fall; and seconds since it was hit, or less than
   *  nothing. */
  drop: number;
  since: number;
  /** Which way it was knocked: 1 is the way the fence is to be jumped. */
  way: number;
}

interface Fence {
  u: number;
  v: number;
  cos: number;
  sin: number;
  high: number;
  at: THREE.Vector3;
  poles: Array<Pole>;
  /** How far short of it the rider was, or nothing if they were not by it. */
  was: number | null;
}

/** What somebody has just gone over: which, whether it stayed up, and whether
 *  it was the right way. */
export interface Over {
  k: number;
  clear: boolean;
  right: boolean;
}

const TURN = Math.PI / 180;

/** A pole in bands of two colours, lying along x. */
function pole(long: number, one: number, other: number): THREE.BufferGeometry {
  const {bands, thick} = MEETING.fences;
  const shape = new THREE.CylinderGeometry(
    thick,
    thick,
    long,
    8,
    bands,
    false,
  ).toNonIndexed();
  const at = shape.getAttribute("position");
  const colours = new Float32Array(at.count * 3);
  const tone = new THREE.Color();
  for (let k = 0; k < at.count; k += 3) {
    const mid = (at.getY(k) + at.getY(k + 1) + at.getY(k + 2)) / 3;
    const band = Math.floor((mid / long + 0.5) * bands);
    tone.set(band % 2 ? one : other);
    for (let c = k; c < k + 3; c++) {
      tone.toArray(colours, c * 3);
    }
  }
  shape.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  shape.rotateZ(Math.PI / 2);
  return shape;
}

export class Fences {
  readonly group = new THREE.Group();
  private readonly all: Array<Fence>;
  /** The arrow over the next one. */
  private readonly arrow: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly bright: THREE.MeshBasicMaterial;
  private next = -1;
  private time = 0;

  constructor(streets: Streets) {
    const F = MEETING.fences;
    const {white, black} = MEETING.colours;
    const b = new MeshBuilder();
    b.bare(0.1);
    const paint = dress(
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.6}),
    );
    this.all = F.course.map(([u, v, turn, high, colour]) => {
      const facing = turn * TURN;
      const {x, z, yaw} = toWorld(u, v, facing);
      const y = streets.top(x, z);
      const [dx, dz] = [-Math.sin(yaw), -Math.cos(yaw)];
      // To the right of whoever is coming.
      const [rx, rz] = [-dz, dx];
      const ends = [-1, 1].map(s => {
        const [ex, ez] = [x + rx * s * F.half, z + rz * s * F.half];
        return new THREE.Vector3(ex, streets.top(ex, ez), ez);
      });
      const tint = new THREE.Color(colour);
      const pale = new THREE.Color(white);
      for (const [n, end] of ends.entries()) {
        const s = n ? 1 : -1;
        // Two uprights with rails between, going out from the poles.
        for (const [out, tall] of [
          [0.06, high + 0.35],
          [0.75, high * 0.75 + 0.1],
        ]) {
          b.box(
            end.x + rx * s * out,
            end.y - 0.4,
            end.z + rz * s * out,
            dx,
            dz,
            0.1,
            0.1,
            tall + 0.4,
            tint,
          );
        }
        for (let k = 0; k < 3; k++) {
          b.box(
            end.x + rx * s * 0.4,
            end.y + 0.2 + k * high * 0.27,
            end.z + rz * s * 0.4,
            rx,
            rz,
            0.66,
            0.05,
            0.09,
            pale,
          );
        }
        // A tub of flowers at its foot.
        const [fx, fz] = [
          end.x + rx * s * 0.42 - dx * 0.4,
          end.z + rz * s * 0.42 - dz * 0.4,
        ];
        b.box(fx, end.y - 0.2, fz, rx, rz, 0.7, 0.26, 0.42, pale);
        b.box(
          fx,
          end.y + 0.22,
          fz,
          rx,
          rz,
          0.62,
          0.2,
          0.16,
          new THREE.Color(F.flowers[n % F.flowers.length]),
        );
      }
      const [left, right] = ends;
      const along = right.clone().sub(left);
      const frame = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(1, 0, 0),
        along.clone().normalize(),
      );
      const shape = pole(along.length(), colour, white);
      const count = high > 0.75 ? 3 : 2;
      const poles = Array.from({length: count}, (_, k) => {
        const up = (high * (k + 1)) / count - F.thick;
        const mesh = new THREE.Mesh(shape, paint);
        const rest = left.clone().lerp(right, 0.5);
        rest.y += up;
        mesh.quaternion.copy(frame);
        mesh.position.copy(rest);
        mesh.receiveShadow = true;
        this.group.add(mesh);
        const drop = up - F.thick;
        return {mesh, rest, frame, drop, since: -1, way: 1};
      });
      return {
        u,
        v,
        cos: Math.cos(facing),
        sin: Math.sin(facing),
        high,
        at: new THREE.Vector3(x, y, z),
        poles,
        was: null,
      };
    });
    this.group.add(b.tiles(townMaterial()));
    // Two posts and a flag on each, to finish between.
    const [u, v, turn] = F.finish;
    const ends = new MeshBuilder();
    ends.bare(0.1);
    const {yaw} = toWorld(u, v, turn * TURN);
    const [dx, dz] = [-Math.sin(yaw), -Math.cos(yaw)];
    for (const s of [-1, 1]) {
      const {x, z} = toWorld(u, v + s * (F.half + 0.6), turn * TURN);
      const y = streets.top(x, z);
      ends.box(x, y - 0.3, z, dx, dz, 0.09, 0.09, 3, new THREE.Color(white));
      for (let row = 0; row < 4; row++) {
        for (let k = 0; k < 5; k++) {
          ends.box(
            x - dz * 0.2 * (k + 0.7) * s,
            y + 1.9 + row * 0.2,
            z + dx * 0.2 * (k + 0.7) * s,
            dx,
            dz,
            0.03,
            0.2,
            0.2,
            new THREE.Color((row + k) % 2 ? white : black),
          );
        }
      }
    }
    this.group.add(ends.tiles(townMaterial()));
    const {x, z} = toWorld(u, v, 0);
    this.all.push({
      u,
      v,
      cos: Math.cos(turn * TURN),
      sin: Math.sin(turn * TURN),
      high: 0,
      at: new THREE.Vector3(x, streets.top(x, z), z),
      poles: [],
      was: null,
    });
    const head = new THREE.ConeGeometry(0.62, 0.9, 4).rotateX(Math.PI);
    this.bright = new THREE.MeshBasicMaterial({color: F.arrow.far});
    this.arrow = new THREE.Mesh(head, this.bright);
    this.arrow.visible = false;
    this.group.add(this.arrow);
  }

  /** How many there are, with the finish after the last of them. */
  get count(): number {
    return this.all.length - 1;
  }

  /** Points at one of them, or at none. */
  point(k: number): void {
    this.next = k;
    this.arrow.visible = k >= 0;
  }

  /** Every pole back up. */
  mend(): void {
    for (const f of this.all) {
      f.was = null;
      for (const p of f.poles) {
        p.since = -1;
        this.lay(p);
      }
    }
  }

  private lay({mesh, rest, frame, since, drop, way}: Pole): void {
    mesh.position.copy(rest);
    mesh.quaternion.copy(frame);
    if (since < 0) {
      return;
    }
    const {falls, rolls} = MEETING.fences;
    // Down, one little bounce, and rolling to a stop.
    const down = Math.sqrt((2 * drop) / falls);
    const after = Math.max(0, since - down);
    const hop = Math.max(0, 1.1 * after - (falls * after * after) / 2);
    const fallen = Math.min(drop, (falls * since * since) / 2);
    mesh.position.y -= fallen - hop;
    const gone = rolls * (1 - Math.exp(-2.6 * since)) * way;
    const out = new THREE.Vector3(0, 0, 1).applyQuaternion(frame);
    out.y = 0;
    // Along x is to the right, so its own z is back at whoever is coming.
    mesh.position.addScaledVector(out.normalize(), -gone);
    const spun = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      0.35 * way * (1 - Math.exp(-3 * since)),
    );
    mesh.quaternion.premultiply(spun);
  }

  /** One frame. `rider` is where the horse's feet are, if there is one; says
   *  what it has just gone over. */
  update(rider: THREE.Vector3 | null, speed: number, dt: number): Over | null {
    const F = MEETING.fences;
    this.time += dt;
    let over: Over | null = null;
    const at = rider && fromWorld(rider.x, rider.z);
    this.all.forEach((f, k) => {
      for (const p of f.poles) {
        if (p.since >= 0) {
          p.since += dt;
          if (p.since > F.mends && this.next < 0) {
            p.since = -1;
          }
          this.lay(p);
        }
      }
      if (!at || !rider) {
        f.was = null;
        return;
      }
      const [du, dv] = [at.u - f.u, at.v - f.v];
      const along = du * f.cos + dv * f.sin;
      const aside = dv * f.cos - du * f.sin;
      const beside = Math.abs(aside) < F.half + (f.high ? 0.35 : 0.8);
      const {was} = f;
      f.was = beside && Math.abs(along) < 6 ? along : null;
      if (was === null || f.was === null || was < 0 === along < 0) {
        return;
      }
      const up = rider.y - f.at.y;
      const clear = up > f.high - F.spare;
      if (!clear) {
        // Only what they were too low for, from the top down.
        for (const p of f.poles) {
          if (p.since < 0 && p.rest.y - f.at.y > up + F.spare - 0.15) {
            p.since = 0;
            p.way = Math.sign(along - was);
          }
        }
      }
      over = {k, clear, right: along > was};
    });
    const next = this.all[this.next];
    if (next) {
      const bob = Math.abs(Math.sin(this.time * 3.4)) * 0.35;
      this.arrow.position.copy(next.at);
      this.arrow.position.y += next.high + 1.9 + bob;
      this.arrow.rotation.y = this.time * 1.6;
      // Gold for as long as now is the time to jump.
      const {was} = next;
      const soon = was !== null && was < 0 ? -was / Math.max(1, speed) : 9;
      const [from, to] = F.arrow.when;
      const now = next.high > 0 && soon > from && soon < to;
      this.bright.color
        .set(now ? F.arrow.now : F.arrow.far)
        .multiplyScalar(1 / air.exposure.value);
      this.arrow.scale.setScalar(now ? 1.35 : 1);
    }
    return over;
  }
}
