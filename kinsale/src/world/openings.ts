import * as THREE from "three";
import {MeshBuilder, vary} from "../render/builder";
import {Face, Frame, arched, bar, glaze, outline} from "./frame";

// More for the buildings that are built by hand: windows with their glazing
// bars and surrounds, mouldings, hipped roofs and battlements. A Face and a
// Frame are what frame.ts says they are.

/** A flat board, sill, string course or pilaster standing out from a wall. */
export function slab(
  b: MeshBuilder,
  face: Face,
  u0: number,
  y0: number,
  u1: number,
  y1: number,
  proud: number,
  color: THREE.Color,
  from = 0,
): void {
  bar(b, face, u0, y0, u1, y1, proud, color);
  const along = face.at(1, 0, 0).sub(face.at(0, 0, 0));
  const edge = (
    a: readonly [number, number],
    c: readonly [number, number],
    n: THREE.Vector3Like,
  ): void =>
    b.quad(
      face.at(a[0], a[1], from),
      face.at(c[0], c[1], from),
      face.at(c[0], c[1], proud),
      face.at(a[0], a[1], proud),
      n,
      color,
    );
  edge([u0, y1], [u1, y1], {x: 0, y: 1, z: 0});
  edge([u0, y0], [u1, y0], {x: 0, y: -1, z: 0});
  edge([u0, y0], [u0, y1], along.clone().negate());
  edge([u1, y0], [u1, y1], along);
}

export type Head = "square" | "round" | "pointed";

export interface Sash {
  at: number;
  sill: number;
  wide: number;
  tall: number;
  /** Panes across and up. */
  panes: readonly [number, number];
  frame: THREE.Color;
  head?: Head;
  /** A surround this wide, and its colour. */
  rim?: number;
  stone?: THREE.Color;
  /** Whether it has a sill of that stone below it. */
  ledge?: boolean;
}

/** How high the top of an opening is, this far out from its middle. */
function headAt(kind: Head, half: number, tall: number, x: number): number {
  const w = Math.min(Math.abs(x), half);
  if (kind === "round") {
    return tall - half + Math.sqrt(half * half - w * w);
  }
  if (kind === "pointed") {
    return (
      tall - half * Math.sqrt(3) + Math.sqrt(4 * half * half - (w + half) ** 2)
    );
  }
  return tall;
}

export function sash(b: MeshBuilder, face: Face, s: Sash): void {
  const {at, sill, wide, tall, frame} = s;
  const kind = s.head ?? "square";
  const half = wide / 2;
  glaze(b, kind, face, at, sill, half, tall, 0.02);
  const [across, up] = s.panes;
  const thin = 0.03;
  for (let k = 1; k < across; k++) {
    const x = -half + (wide * k) / across;
    const top = headAt(kind, half, tall, x);
    bar(
      b,
      face,
      at + x - thin / 2,
      sill,
      at + x + thin / 2,
      sill + top,
      0.04,
      frame,
    );
  }
  for (let k = 1; k < up; k++) {
    const y = (tall * k) / up;
    // Drawn in as far as the curve of the head is at that height.
    let w = half;
    while (w > 0.05 && headAt(kind, half, tall, w) < y) {
      w -= 0.03;
    }
    // The rail where the two halves of a sash meet is the thick one.
    const h = Math.abs(k - up / 2) < 0.6 ? 0.055 : thin;
    bar(
      b,
      face,
      at - w,
      sill + y - h / 2,
      at + w,
      sill + y + h / 2,
      0.045,
      frame,
    );
  }
  const f = 0.065;
  if (kind === "square") {
    slab(b, face, at - half, sill, at + half, sill + f, 0.06, frame);
    slab(
      b,
      face,
      at - half,
      sill + tall - f,
      at + half,
      sill + tall,
      0.06,
      frame,
    );
    slab(b, face, at - half, sill, at - half + f, sill + tall, 0.06, frame);
    slab(b, face, at + half - f, sill, at + half, sill + tall, 0.06, frame);
  } else {
    arched(b, kind, face, at, sill, half - f, tall - f, 0.06, frame, f);
    slab(b, face, at - half, sill, at + half, sill + f, 0.06, frame);
  }
  if (s.rim && s.stone) {
    const r = s.rim;
    if (kind === "square") {
      slab(
        b,
        face,
        at - half - r,
        sill,
        at - half,
        sill + tall + r,
        0.1,
        s.stone,
      );
      slab(
        b,
        face,
        at + half,
        sill,
        at + half + r,
        sill + tall + r,
        0.1,
        s.stone,
      );
      slab(
        b,
        face,
        at - half,
        sill + tall,
        at + half,
        sill + tall + r,
        0.1,
        s.stone,
      );
    } else {
      arched(b, kind, face, at, sill, half, tall, 0.1, s.stone, r);
    }
  }
  if (s.ledge && s.stone) {
    const r = (s.rim ?? 0) + 0.08;
    slab(
      b,
      face,
      at - half - r,
      sill - 0.13,
      at + half + r,
      sill,
      0.16,
      s.stone,
    );
  }
}

/** Four walls, with a lid on. */
export function block(
  b: MeshBuilder,
  f: Frame,
  [u0, u1]: readonly [number, number],
  [d0, d1]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  wall: THREE.Color,
  lid: THREE.Color | null = wall,
): void {
  bar(b, f.face("front", d0), u0, y0, u1, y1, 0, wall);
  bar(b, f.face("back", d1), u0, y0, u1, y1, 0, wall);
  bar(b, f.face("left", u0), d0, y0, d1, y1, 0, wall);
  bar(b, f.face("right", u1), d0, y0, d1, y1, 0, wall);
  if (lid) {
    b.quad(
      f.at(u0, d0, y1),
      f.at(u1, d0, y1),
      f.at(u1, d1, y1),
      f.at(u0, d1, y1),
      {x: 0, y: 1, z: 0},
      lid,
    );
  }
}

/** A roof that slopes up from all four sides, with gutters. */
export function hipped(
  b: MeshBuilder,
  f: Frame,
  [u0, u1]: readonly [number, number],
  [d0, d1]: readonly [number, number],
  eave: number,
  ridge: number,
  over: number,
  roof: THREE.Color,
  gutter: THREE.Color,
  random: () => number,
): void {
  const long = u1 - u0 >= d1 - d0;
  const half = Math.min(u1 - u0, d1 - d0) / 2;
  const fall = (ridge - eave) / half;
  const low = eave - over * fall;
  const a = [u0 - over, d0 - over] as const;
  const c = [u1 + over, d1 + over] as const;
  const [p, q] = long
    ? [
        f.at(u0 + half, (d0 + d1) / 2, ridge),
        f.at(u1 - half, (d0 + d1) / 2, ridge),
      ]
    : [
        f.at((u0 + u1) / 2, d0 + half, ridge),
        f.at((u0 + u1) / 2, d1 - half, ridge),
      ];
  const sw = f.at(a[0], a[1], low);
  const se = f.at(c[0], a[1], low);
  const ne = f.at(c[0], c[1], low);
  const nw = f.at(a[0], c[1], low);
  const lean = (out: THREE.Vector3): THREE.Vector3 =>
    out.clone().multiplyScalar(fall).setY(1);
  const slope = (
    s: THREE.Vector3,
    e: THREE.Vector3,
    top1: THREE.Vector3,
    top0: THREE.Vector3,
    out: THREE.Vector3,
  ): void => {
    // In strips up the slope, no two quite alike.
    const n = Math.max(1, Math.round(s.distanceTo(e) / 1.6));
    for (let k = 0; k < n; k++) {
      b.quad(
        s.clone().lerp(e, k / n),
        s.clone().lerp(e, (k + 1) / n),
        top0.clone().lerp(top1, (k + 1) / n),
        top0.clone().lerp(top1, k / n),
        lean(out),
        vary(roof, random, 0.05),
      );
    }
  };
  const [front, back] = [f.front, f.back];
  if (long) {
    slope(sw, se, q, p, front);
    slope(nw, ne, q, p, back);
    slope(sw, nw, p, p, f.left);
    slope(se, ne, q, q, f.right);
  } else {
    slope(sw, se, p, p, front);
    slope(nw, ne, q, q, back);
    slope(sw, nw, q, p, f.left);
    slope(se, ne, q, p, f.right);
  }
  for (const [face, x0, x1] of [
    [f.face("front", a[1]), a[0], c[0]],
    [f.face("back", c[1]), a[0], c[0]],
    [f.face("left", a[0]), a[1], c[1]],
    [f.face("right", c[0]), a[1], c[1]],
  ] as const) {
    slab(b, face, x0, low - 0.14, x1, low + 0.02, 0.06, gutter, -over);
  }
}

export interface Teeth {
  wide: number;
  gap: number;
  tall: number;
  thick: number;
  /** How much taller they are at the corners. */
  corner: number;
}

/** Battlements round the top of a block. */
export function battlements(
  f: Frame,
  [u0, u1]: readonly [number, number],
  [d0, d1]: readonly [number, number],
  y: number,
  t: Teeth,
  color: THREE.Color,
  sides: ReadonlyArray<"front" | "back" | "left" | "right"> = [
    "front",
    "back",
    "left",
    "right",
  ],
): void {
  for (const side of sides) {
    const turned = side === "left" || side === "right";
    const [a, c] = turned ? [d0, d1] : [u0, u1];
    const long = c - a;
    const n = Math.max(2, Math.round((long + t.gap) / (t.wide + t.gap)));
    const gap = (long - n * t.wide) / (n - 1);
    for (let k = 0; k < n; k++) {
      const s = a + t.wide / 2 + k * (t.wide + gap);
      const tall = t.tall + (k === 0 || k === n - 1 ? t.corner : 0);
      if (turned) {
        const u = side === "left" ? u0 + t.thick / 2 : u1 - t.thick / 2;
        f.box(u, s, y, t.thick, t.wide, tall, color);
      } else {
        const d = side === "front" ? d0 + t.thick / 2 : d1 - t.thick / 2;
        f.box(s, d, y, t.wide, t.thick, tall, color);
      }
    }
  }
}

/** A wall with a curved top, the same both sides of its middle: `half` is how
 *  far out and how high, from the foot of one side up to the top. */
export function curvedGable(
  b: MeshBuilder,
  face: Face,
  middle: number,
  foot: number,
  half: ReadonlyArray<readonly [number, number]>,
  thick: number,
  wall: THREE.Color,
  coping: THREE.Color,
): void {
  const back = {...face, out: face.out.clone().negate()};
  for (let k = 0; k + 1 < half.length; k++) {
    const [w0, y0] = half[k];
    const [w1, y1] = half[k + 1];
    for (const [side, proud] of [
      [face, 0],
      [back, -thick],
    ] as const) {
      b.quad(
        side.at(middle - w0, foot + y0, proud),
        side.at(middle + w0, foot + y0, proud),
        side.at(middle + w1, foot + y1, proud),
        side.at(middle - w1, foot + y1, proud),
        side.out,
        wall,
      );
    }
    for (const s of [-1, 1]) {
      const p = face.at(middle + s * w0, foot + y0, 0);
      const q = face.at(middle + s * w1, foot + y1, 0);
      const run = q.clone().sub(p);
      const n = run.clone().cross(face.out).normalize();
      if (n.y < 0 || (Math.abs(n.y) < 1e-3 && s > 0)) {
        n.negate();
      }
      // The coping hangs over a little each way, and has a thickness.
      const at = (e: THREE.Vector3, o: number, h: number): THREE.Vector3 =>
        e.clone().addScaledVector(face.out, o).addScaledVector(n, h);
      const o0 = 0.07;
      const o1 = -thick - 0.07;
      b.quad(
        at(p, o0, 0.1),
        at(q, o0, 0.1),
        at(q, o1, 0.1),
        at(p, o1, 0.1),
        n,
        coping,
      );
      b.quad(
        at(p, o0, -0.1),
        at(q, o0, -0.1),
        at(q, o0, 0.1),
        at(p, o0, 0.1),
        face.out,
        coping,
      );
      b.quad(
        at(p, o1, -0.1),
        at(q, o1, -0.1),
        at(q, o1, 0.1),
        at(p, o1, 0.1),
        back.out,
        coping,
      );
    }
  }
}

/** A flat wall with a round-headed opening through it, as deep as `deep`. */
export function archway(
  b: MeshBuilder,
  face: Face,
  middle: number,
  [u0, u1]: readonly [number, number],
  spring: number,
  half: number,
  top: number,
  deep: number,
  pier: THREE.Color,
  arch: THREE.Color,
  foot: number,
): void {
  bar(b, face, u0, foot, middle - half, spring, 0, pier);
  bar(b, face, middle + half, foot, u1, spring, 0, pier);
  bar(b, face, u0, spring, middle - half, top, 0, arch);
  bar(b, face, middle + half, spring, u1, top, 0, arch);
  const curve = outline("round", half, half);
  const along = face.at(1, 0, 0).sub(face.at(0, 0, 0));
  for (const s of [-1, 1]) {
    b.quad(
      face.at(middle + s * half, foot, 0),
      face.at(middle + s * half, spring, 0),
      face.at(middle + s * half, spring, -deep),
      face.at(middle + s * half, foot, -deep),
      along.clone().multiplyScalar(-s),
      pier,
    );
    for (let k = 0; k + 1 < curve.length; k++) {
      const [w0, y0] = curve[k];
      const [w1, y1] = curve[k + 1];
      b.quad(
        face.at(middle + s * w0, spring + y0, 0),
        face.at(middle + s * w1, spring + y1, 0),
        face.at(middle + s * w1, top, 0),
        face.at(middle + s * w0, top, 0),
        face.out,
        arch,
      );
      b.quad(
        face.at(middle + s * w0, spring + y0, 0),
        face.at(middle + s * w1, spring + y1, 0),
        face.at(middle + s * w1, spring + y1, -deep),
        face.at(middle + s * w0, spring + y0, -deep),
        along
          .clone()
          .multiplyScalar(-s * (w0 + w1))
          .setY(-(y0 + y1)),
        arch,
      );
    }
  }
}

/** A frame for a wall between two spots on the map, given left and then right
 *  for somebody looking at it: `u` is 0 at the left end and `wide` at the
 *  right. */
export function wallBetween(
  b: MeshBuilder,
  left: readonly [number, number],
  right: readonly [number, number],
  foot: number,
): {f: Frame; wide: number} {
  const wide = Math.hypot(right[0] - left[0], right[1] - left[1]);
  const x = (right[0] - left[0]) / wide;
  const z = (right[1] - left[1]) / wide;
  return {f: new Frame(b, left, [z, -x], foot), wide};
}

/** Corner stones up the edge of a wall, long and short by turns. */
export function quoins(
  b: MeshBuilder,
  face: Face,
  u: number,
  y0: number,
  y1: number,
  way: 1 | -1,
  color: THREE.Color,
  proud = 0.05,
): void {
  const tall = 0.36;
  for (let k = 0; y0 + (k + 1) * tall <= y1 + 0.05; k++) {
    const w = way * (k % 2 ? 0.28 : 0.46);
    const y = y0 + k * tall;
    slab(
      b,
      face,
      Math.min(u, u + w),
      y + 0.012,
      Math.max(u, u + w),
      y + tall - 0.012,
      proud,
      color,
    );
  }
}

/** A door with sunk panels, two across and `rows` up. */
export function panelled(
  b: MeshBuilder,
  face: Face,
  at: number,
  foot: number,
  wide: number,
  tall: number,
  color: THREE.Color,
  rows = 3,
): void {
  slab(b, face, at - wide / 2, foot, at + wide / 2, foot + tall, 0.05, color);
  const dark = color.clone().multiplyScalar(0.62);
  const lit = color.clone().multiplyScalar(0.88);
  const w = (wide - 0.3) / 2;
  const h = (tall - 0.1 * (rows + 1)) / rows;
  for (const s of [-1, 1]) {
    for (let k = 0; k < rows; k++) {
      const m = at + s * (w / 2 + 0.05);
      const y = foot + 0.1 + k * (h + 0.1);
      bar(b, face, m - w / 2, y, m + w / 2, y + h, 0.055, dark);
      bar(
        b,
        face,
        m - w / 2 + 0.03,
        y + 0.03,
        m + w / 2 - 0.03,
        y + h - 0.03,
        0.06,
        lit,
      );
    }
  }
}

/** The bars of a wide window: an outer frame, and so many panes across and up. */
export function battenLights(
  b: MeshBuilder,
  face: Face,
  [u0, u1]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  [across, up]: readonly [number, number],
  thick: number,
  proud: number,
  color: THREE.Color,
): void {
  for (let k = 0; k <= across; k++) {
    const u = u0 + ((u1 - u0) * k) / across;
    slab(b, face, u - thick / 2, y0, u + thick / 2, y1, proud, color);
  }
  for (let k = 0; k <= up; k++) {
    const y = y0 + ((y1 - y0) * k) / up;
    slab(b, face, u0, y - thick / 2, u1, y + thick / 2, proud + 0.004, color);
  }
}

/** A round plate standing off a wall: a round window, a clock, a boss. */
export function disc(
  b: MeshBuilder,
  face: Face,
  u: number,
  y: number,
  r: number,
  proud: number,
  color: THREE.Color,
): void {
  const n = 28;
  const on = (k: number, p: number): THREE.Vector3 => {
    const a = (2 * Math.PI * k) / n;
    return face.at(u + Math.cos(a) * r, y + Math.sin(a) * r, p);
  };
  const middle = face.at(u, y, proud);
  const root = face.at(u, y, 0);
  for (let k = 0; k < n; k++) {
    b.tri(on(k, proud), on(k + 1, proud), middle, face.out, color);
    const out = on(k + 0.5, 0)
      .sub(root)
      .normalize();
    b.quad(on(k, 0), on(k + 1, 0), on(k + 1, proud), on(k, proud), out, color);
  }
}
