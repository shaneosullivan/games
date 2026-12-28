import * as THREE from "three";
import {MeshBuilder} from "../render/builder";
import {LAYER, fit} from "./facades";
import {pipe} from "./steps";

// For the buildings that are built by hand and not from an outline: a place
// to measure from, walls and roofs in its own metres, and the openings that
// go in a wall. `u` is to the right for somebody facing the front, `d` back
// into the building, `y` up from the foot.

/** A flat wall to put windows in: a spot on it, and which way it looks. */
export interface Face {
  at(across: number, up: number, proud: number): THREE.Vector3;
  out: THREE.Vector3;
}

export interface Pitched {
  u0: number;
  u1: number;
  d0: number;
  d1: number;
  eave: number;
  ridge: number;
  /** Which way the ridge runs: back into the building, or across it. */
  along: "d" | "u";
  wall: THREE.Color;
  /** The colour of the roof, by how many metres along it. */
  roof: (k: number) => THREE.Color;
  /** How far it hangs out past the gables, and past the eaves. */
  over: number;
  /** Boards up the gables and along the eaves, or none. */
  trim: THREE.Color | null;
  /** How far the walls go down into the ground. */
  deep: number;
}

export class Frame {
  readonly right: THREE.Vector3;
  readonly left: THREE.Vector3;
  readonly back: THREE.Vector3;
  readonly front: THREE.Vector3;

  constructor(
    private b: MeshBuilder,
    private middle: readonly [number, number],
    private into: readonly [number, number],
    readonly foot: number,
  ) {
    const [ax, az] = into;
    this.back = new THREE.Vector3(ax, 0, az);
    this.front = this.back.clone().negate();
    this.right = new THREE.Vector3(-az, 0, ax);
    this.left = this.right.clone().negate();
  }

  at(u: number, d: number, y: number): THREE.Vector3 {
    return new THREE.Vector3(
      this.middle[0] + this.right.x * u + this.into[0] * d,
      this.foot + y,
      this.middle[1] + this.right.z * u + this.into[1] * d,
    );
  }

  box(
    u: number,
    d: number,
    y: number,
    wide: number,
    deep: number,
    tall: number,
    color: THREE.Color,
  ): void {
    const p = this.at(u, d, y);
    const {x, z} = this.right;
    this.b.box(p.x, p.y, p.z, x, z, wide, deep, tall, color);
    // A box has no underneath, and these are looked up at from the street.
    this.b.quad(
      this.at(u - wide / 2, d - deep / 2, y),
      this.at(u + wide / 2, d - deep / 2, y),
      this.at(u + wide / 2, d + deep / 2, y),
      this.at(u - wide / 2, d + deep / 2, y),
      {x: 0, y: -1, z: 0},
      color,
    );
  }

  /** A wall that looks out from the front, the back or a side. */
  face(way: "front" | "back" | "left" | "right", where: number): Face {
    const out = this[way];
    if (way === "front" || way === "back") {
      const s = way === "back" ? 1 : -1;
      return {at: (c, y, p) => this.at(c, where + s * p, y), out};
    }
    const s = way === "right" ? 1 : -1;
    return {at: (c, y, p) => this.at(where + s * p, c, y), out};
  }

  /** Four walls, two gables and a roof. */
  pitched(p: Pitched): void {
    const {b} = this;
    const turned = p.along === "u";
    // Along the ridge, and across it.
    const [a0, a1] = turned ? [p.u0, p.u1] : [p.d0, p.d1];
    const [c0, c1] = turned ? [p.d0, p.d1] : [p.u0, p.u1];
    const spot = (a: number, c: number, y: number): THREE.Vector3 =>
      turned ? this.at(a, c, y) : this.at(c, a, y);
    const lengthways = turned ? this.right : this.back;
    const across = turned ? this.back : this.right;
    const mid = (c0 + c1) / 2;
    const fall = (p.ridge - p.eave) / (mid - c0);
    for (const [c, s] of [
      [c0, -1],
      [c1, 1],
    ] as const) {
      const out = across.clone().multiplyScalar(s);
      b.quad(
        spot(a0, c, -p.deep),
        spot(a1, c, -p.deep),
        spot(a1, c, p.eave),
        spot(a0, c, p.eave),
        out,
        p.wall,
      );
      const low = p.eave - p.over * fall;
      const edge = c + s * p.over;
      const up = out.clone().multiplyScalar(fall).setY(1);
      const from = a0 - p.over;
      const pieces = Math.max(1, Math.round(a1 - a0 + 2 * p.over));
      const step = (a1 - a0 + 2 * p.over) / pieces;
      for (let k = 0; k < pieces; k++) {
        const n0 = from + step * k;
        const n1 = n0 + step;
        b.quad(
          spot(n0, edge, low + 0.05),
          spot(n1, edge, low + 0.05),
          spot(n1, mid, p.ridge + 0.05),
          spot(n0, mid, p.ridge + 0.05),
          up,
          p.roof(k),
        );
      }
      if (p.trim) {
        pipe(
          b,
          spot(from, edge, low),
          spot(a1 + p.over, edge, low),
          0.07,
          p.trim,
        );
        for (const a of [from, a1 + p.over]) {
          pipe(
            b,
            spot(a, edge, low - 0.03),
            spot(a, mid, p.ridge - 0.03),
            0.08,
            p.trim,
          );
        }
      }
    }
    for (const [a, s] of [
      [a0, -1],
      [a1, 1],
    ] as const) {
      const out = lengthways.clone().multiplyScalar(s);
      b.quad(
        spot(a, c0, -p.deep),
        spot(a, c1, -p.deep),
        spot(a, c1, p.eave),
        spot(a, c0, p.eave),
        out,
        p.wall,
      );
      b.tri(
        spot(a, c0, p.eave),
        spot(a, c1, p.eave),
        spot(a, mid, p.ridge),
        out,
        p.wall,
      );
    }
  }
}

/** The outline of half an opening from the foot of its side to the top of its
 *  middle: how far out from the middle, and how high. */
export function outline(
  kind: "pointed" | "round",
  half: number,
  tall: number,
): Array<[number, number]> {
  const out: Array<[number, number]> = [[half, 0]];
  for (let k = 0; k <= 8; k++) {
    if (kind === "round") {
      const a = (k / 8) * (Math.PI / 2);
      out.push([half * Math.cos(a), tall - half + half * Math.sin(a)]);
    } else {
      // Struck from the far side, as an equilateral arch is.
      const a = (k / 8) * (Math.PI / 3);
      out.push([
        2 * half * Math.cos(a) - half,
        tall - half * Math.sqrt(3) + 2 * half * Math.sin(a),
      ]);
    }
  }
  return out;
}

/** Fills an arched opening, or with a `rim` puts a surround that wide round
 *  the outside of it. */
export function arched(
  b: MeshBuilder,
  kind: "pointed" | "round",
  face: Face,
  across: number,
  sill: number,
  half: number,
  tall: number,
  proud: number,
  color: THREE.Color,
  rim = 0,
): void {
  const edge = outline(kind, half, tall);
  // The arch of a pointed one is steeper, so it goes up by more.
  const rise = kind === "round" ? 1 : 1.6;
  const wide = outline(kind, half + rim, tall + rim * rise);
  const inward = face.at(across, sill, 0).sub(face.at(across + 1, sill, 0));
  for (let k = 0; k + 1 < edge.length; k++) {
    const [w0, y0] = edge[k];
    const [w1, y1] = edge[k + 1];
    if (rim === 0) {
      b.quad(
        face.at(across - w0, sill + y0, proud),
        face.at(across + w0, sill + y0, proud),
        face.at(across + w1, sill + y1, proud),
        face.at(across - w1, sill + y1, proud),
        face.out,
        color,
      );
      continue;
    }
    const [v0, z0] = wide[k];
    const [v1, z1] = wide[k + 1];
    for (const s of [-1, 1]) {
      b.quad(
        face.at(across + s * w0, sill + y0, proud),
        face.at(across + s * v0, sill + z0, proud),
        face.at(across + s * v1, sill + z1, proud),
        face.at(across + s * w1, sill + y1, proud),
        face.out,
        color,
      );
      // The thickness of it, inside the opening and round the outside.
      for (const [p0, q0, p1, q1, way] of [
        [w0, y0, w1, y1, s],
        [v0, z0, v1, z1, -s],
      ]) {
        b.quad(
          face.at(across + s * p0, sill + q0, 0),
          face.at(across + s * p0, sill + q0, proud),
          face.at(across + s * p1, sill + q1, proud),
          face.at(across + s * p1, sill + q1, 0),
          inward.clone().multiplyScalar(way),
          color,
        );
      }
    }
  }
}

const CLEAR = new THREE.Color(0xffffff);

/** The glass of a window, with a room behind it and the sky in front. */
export function glaze(
  b: MeshBuilder,
  kind: "pointed" | "round" | "square",
  face: Face,
  across: number,
  sill: number,
  half: number,
  tall: number,
  proud: number,
): void {
  const edge: Array<[number, number]> =
    kind === "square"
      ? [
          [half, 0],
          [half, tall],
        ]
      : outline(kind, half, tall);
  const p = face.at(across, sill, 0);
  // Any number that is its own for each window.
  const seed = Math.abs(Math.sin(p.x * 12.9 + p.y * 4.1 + p.z * 78.2));
  const uv = (w: number, y: number): [number, number] =>
    fit(LAYER.glass, (w / half + 1) / 2, 1 - y / tall);
  b.pane(half * 2, tall, seed, () => {
    for (let k = 0; k + 1 < edge.length; k++) {
      const [w0, y0] = edge[k];
      const [w1, y1] = edge[k + 1];
      b.quad(
        face.at(across - w0, sill + y0, proud),
        face.at(across + w0, sill + y0, proud),
        face.at(across + w1, sill + y1, proud),
        face.at(across - w1, sill + y1, proud),
        face.out,
        CLEAR,
        uv(-w0, y0),
        uv(w0, y0),
        uv(w1, y1),
        uv(-w1, y1),
      );
    }
  });
}

/** A bar across or up a window. */
export function bar(
  b: MeshBuilder,
  face: Face,
  u0: number,
  y0: number,
  u1: number,
  y1: number,
  proud: number,
  color: THREE.Color,
): void {
  b.quad(
    face.at(u0, y0, proud),
    face.at(u1, y0, proud),
    face.at(u1, y1, proud),
    face.at(u0, y1, proud),
    face.out,
    color,
  );
}

/** A modern window: a frame, uprights between its lights, and a sill. */
export function casement(
  b: MeshBuilder,
  face: Face,
  across: number,
  sill: number,
  wide: number,
  tall: number,
  lights: number,
  frame: THREE.Color,
  stone: THREE.Color | null,
): void {
  const l = across - wide / 2;
  const r = across + wide / 2;
  const f = 0.07;
  glaze(b, "square", face, across, sill, wide / 2, tall, 0.02);
  bar(b, face, l, sill, r, sill + f, 0.05, frame);
  bar(b, face, l, sill + tall - f, r, sill + tall, 0.05, frame);
  for (let k = 0; k <= lights; k++) {
    const x = l + ((wide - f) * k) / lights;
    bar(b, face, x, sill, x + f, sill + tall, 0.05, frame);
  }
  if (stone) {
    const p = face.at(across, sill - 0.13, 0.06);
    b.box(
      p.x,
      p.y,
      p.z,
      -face.out.z,
      face.out.x,
      wide + 0.3,
      0.16,
      0.12,
      stone,
    );
  }
}
