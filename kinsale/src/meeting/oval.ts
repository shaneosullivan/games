import * as THREE from "three";
import {MEETING} from "../config";
import {MeshBuilder} from "../render/builder";
import {townMaterial} from "../render/lit";
import {lowWalls} from "../world/lowWalls";
import type {Streets} from "../world/streets";

// The racecourse in the big field across the road from the stables: two
// straights and a bend at each end, with a white rail each side. They go round
// it to the left.
//
// It has metres of its own: `u` along the straights and `v` across them, from
// the middle of it all; and for somebody on it, how far they have gone since
// the line and how far to the left of the middle of it they are.

const {straight: L, round: R, half} = MEETING.oval;
const BEND = Math.PI * R;

/** Once round, metres. */
export const LAP = 4 * L + 2 * BEND;

const [MX, MZ] = MEETING.oval.middle;
const LEAN = Math.hypot(...MEETING.oval.along);
const UX = MEETING.oval.along[0] / LEAN;
const UZ = MEETING.oval.along[1] / LEAN;

export interface Place {
  x: number;
  z: number;
  /** The way they go there, as the camera's yaw is measured. */
  yaw: number;
}

/** From its own metres to the world's; `turn` is the way they face, radians
 *  round to the right from along `u`. */
export function toWorld(u: number, v: number, turn: number): Place {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return {
    x: MX + UX * u - UZ * v,
    z: MZ + UZ * u + UX * v,
    yaw: Math.atan2(-(UX * cos - UZ * sin), -(UZ * cos + UX * sin)),
  };
}

export function fromWorld(x: number, z: number): {u: number; v: number} {
  const [dx, dz] = [x - MX, z - MZ];
  return {u: dx * UX + dz * UZ, v: dz * UX - dx * UZ};
}

/** Whether it is there at all, or in the middle of it. */
export function onCourse(x: number, z: number): boolean {
  const {u, v} = fromWorld(x, z);
  const wide = R + half + 2;
  return Math.abs(u) < L + wide && Math.abs(v) < wide;
}

/** Somewhere on the course. */
export function onOval(gone: number, off: number): Place {
  const s = ((gone % LAP) + LAP) % LAP;
  const r = R - off;
  if (s < L) {
    return toWorld(s, r, 0);
  }
  if (s < L + BEND) {
    const a = (s - L) / R;
    return toWorld(L + r * Math.sin(a), r * Math.cos(a), -a);
  }
  if (s < 3 * L + BEND) {
    return toWorld(2 * L + BEND - s, -r, Math.PI);
  }
  if (s < 3 * L + 2 * BEND) {
    const a = (s - 3 * L - BEND) / R;
    return toWorld(-L - r * Math.sin(a), -r * Math.cos(a), Math.PI - a);
  }
  return toWorld(s - LAP, r, 0);
}

/** Where on it a place is: metres from the line, less than a lap, and how far
 *  to the left of the middle. */
export function overOval(x: number, z: number): {s: number; off: number} {
  const {u, v} = fromWorld(x, z);
  if (Math.abs(u) <= L) {
    return v > 0
      ? {s: u < 0 ? u + LAP : u, off: R - v}
      : {s: 2 * L + BEND - u, off: R + v};
  }
  const over = Math.abs(u) - L;
  const hand = Math.sign(u);
  // Straight up and down the end of it may come out a hair over half a turn.
  const a = Math.min(Math.PI, Math.max(0, Math.atan2(over, v * hand)));
  return {
    s: (u > 0 ? L : 3 * L + BEND) + R * a,
    off: R - Math.hypot(over, v),
  };
}

/** Keeps somebody between the rails. */
export function betweenRails(at: THREE.Vector3): void {
  const {s, off} = overOval(at.x, at.z);
  const most = half - MEETING.oval.room;
  if (Math.abs(off) > most) {
    const {x, z} = onOval(s, Math.sign(off) * most);
    at.x = x;
    at.z = z;
  }
}

/** Keeps them inside of it all, where the fences are. */
export function insideRails(at: THREE.Vector3): void {
  const {s, off} = overOval(at.x, at.z);
  const least = half + MEETING.oval.room;
  if (off < least) {
    const {x, z} = onOval(s, least);
    at.x = x;
    at.z = z;
  }
}

/** The rails, and the two posts with the line between them. */
export function buildOval(streets: Streets): THREE.Group {
  const {post, high, every, line, winning} = MEETING.oval;
  const b = new MeshBuilder();
  b.bare(0.15);
  const white = new THREE.Color(MEETING.colours.white);
  const red = new THREE.Color(MEETING.colours.red);
  const black = new THREE.Color(MEETING.colours.black);
  const count = Math.round(LAP / every);
  for (const side of [1, -1]) {
    const stood = Array.from({length: count}, (_, k) => {
      const {x, z, yaw} = onOval((k * LAP) / count, side * half);
      return {x, y: streets.top(x, z), z, yaw};
    });
    stood.forEach((a, k) => {
      const c = stood[(k + 1) % count];
      b.box(
        a.x,
        a.y - 0.4,
        a.z,
        -Math.sin(a.yaw),
        -Math.cos(a.yaw),
        post,
        post,
        high + 0.4,
        white,
      );
      const [dx, dz] = [c.x - a.x, c.z - a.z];
      const long = Math.hypot(dx, dz);
      const out = {x: -dz / long, y: 0, z: dx / long};
      const at = (p: typeof a, up: number, w: number): THREE.Vector3 =>
        new THREE.Vector3(p.x + out.x * w, p.y + up, p.z + out.z * w);
      for (const w of [0.05, -0.05]) {
        const lean = {x: out.x * Math.sign(w), y: 0, z: out.z * Math.sign(w)};
        b.quad(
          at(a, high - 0.14, w),
          at(c, high - 0.14, w),
          at(c, high, w),
          at(a, high, w),
          lean,
          white,
        );
      }
      b.quad(
        at(a, high, 0.05),
        at(c, high, 0.05),
        at(c, high, -0.05),
        at(a, high, -0.05),
        {x: 0, y: 1, z: 0},
        white,
      );
      lowWalls.add(a.x, a.z, c.x, c.z, a.y + high, false, c.y + high);
    });
    // The post, in red and white, with a ball on it.
    const {x, z, yaw} = onOval(0, side * (half + 0.4));
    const y = streets.top(x, z);
    const [dx, dz] = [-Math.sin(yaw), -Math.cos(yaw)];
    for (let k = 0; k < winning.bands; k++) {
      const each = winning.tall / winning.bands;
      const paint = k % 2 ? white : red;
      b.box(x, y + k * each, z, dx, dz, 0.16, 0.16, each, paint);
    }
    b.box(x, y + winning.tall, z, dx, dz, 0.5, 0.5, 0.5, red);
  }
  // The line on the grass, in squares.
  const squares = Math.round((half * 2) / line);
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < squares; k++) {
      const off = -half + (k + 0.5) * ((half * 2) / squares);
      const {x, z, yaw} = onOval((row - 0.5) * line, off);
      const [dx, dz] = [-Math.sin(yaw), -Math.cos(yaw)];
      const paint = (row + k) % 2 ? white : black;
      b.box(x, streets.top(x, z) - 0.2, z, dx, dz, line, line, 0.23, paint);
    }
  }
  return b.tiles(townMaterial());
}
