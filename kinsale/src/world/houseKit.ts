import * as THREE from "three";
import {MeshBuilder, Paint, rng, vary} from "../render/builder";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {chimneys} from "./chimneys";
import {Face, Frame, glaze} from "./frame";
import {Sash, sash, slab, wallBetween} from "./openings";
import {trail} from "./outside";
import {placard} from "./signs";
import {pipe} from "./steps";
import {drum} from "./trimmings";

// What the houses built one at a time have in common: four walls and a roof
// behind a front given by its two ends, and the windows, signs, lamps and
// chimneys that go on it. Everything drawn with one kit is one mesh.

type Spot = readonly [number, number];
export type Draw = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
) => void;

/** A painted board, with a line or more of lettering on it. */
export const banner =
  (ground: string, ink: string, lines: ReadonlyArray<string>): Draw =>
  (ctx, w, h) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    const step = h / (lines.length + 0.6);
    lines.forEach((line, k) => {
      ctx.font = `bold ${step * 0.72}px Georgia, serif`;
      const wide = ctx.measureText(line).width;
      ctx.font = `bold ${step * 0.72 * Math.min(1, (w * 0.86) / wide)}px Georgia, serif`;
      ctx.fillText(line, w / 2, step * (k + 1.02));
    });
  };

export function houseKit(
  lie: (x: number, z: number) => number,
  seed: number,
  /** Whether its roofs are over houses, and not only something on posts. */
  roofs = true,
) {
  const b = new MeshBuilder({roofs});
  b.bare(0.25);
  const random = rng(seed);
  const group = new THREE.Group();
  const signs: Array<SignSpot> = [];
  /** How far walls go down past their foot, for a street that slopes. */
  const low = -2.2;

  const slate = new Paint(0x54575a, LAYER.slate);
  const roof = (): THREE.Color => vary(slate, random, 0.07);
  const white = new THREE.Color(0xf3f2ed);
  const black = new THREE.Color(0x1b1c1f);
  const stone = new Paint(0x9c978c, LAYER.concrete);
  const render = (c: number): Paint => new Paint(c, LAYER.render);
  const flat = (c: number): THREE.Color => new THREE.Color(c);

  /** A house: four walls and a pitched roof behind the front given. Its foot
   *  is over the highest of the ground along that, unless told; where it is
   *  hollow only the frame is worked out, and the walls are the caller's. */
  const house = (
    left: Spot,
    right: Spot,
    deep: number,
    eave: number,
    rise: number,
    wall: THREE.Color,
    more: {foot?: number; hollow?: boolean; trim?: THREE.Color} = {},
  ): {f: Frame; face: Face; wide: number} => {
    const mid: Spot = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
    const foot =
      more.foot ?? Math.max(lie(...left), lie(...mid), lie(...right)) + 0.05;
    const {f, wide} = wallBetween(b, left, right, foot);
    if (!more.hollow) {
      f.pitched({
        u0: 0,
        u1: wide,
        d0: 0,
        d1: deep,
        eave,
        ridge: eave + rise,
        along: "u",
        wall,
        roof,
        over: 0.13,
        trim: more.trim ?? black,
        deep: -low,
      });
    }
    return {f, face: f.face("front", 0), wide};
  };
  const letter = (
    face: Face,
    text: string,
    u: number,
    y: number,
    proud: number,
    size: readonly [number, number],
    color: THREE.Color,
    board: THREE.Color,
  ): void => {
    signs.push({
      text,
      color,
      board,
      position: face.at(u, y, proud),
      // To the right of somebody reading it, on whichever side it is.
      along: {x: face.out.z, z: -face.out.x},
      facing: {x: face.out.x, z: face.out.z},
      width: size[0],
      height: size[1],
    });
  };
  const lift = (face: Face, by: number): Face => ({
    ...face,
    at: (u, y, p) => face.at(u, y, p + by),
  });
  const picture = (
    face: Face,
    u: number,
    y: number,
    size: readonly [number, number],
    draw: Draw,
    proud = 0.05,
  ): void => {
    const px = Math.round((256 * size[0]) / size[1]);
    group.add(
      placard(face.at(u, y, proud), face.out, ...size, [px * 2, 512], draw, {
        roughness: 0.5,
        transparent: true,
        alphaTest: 0.3,
      }),
    );
  };
  /** Hung square to the wall on a bracket, and read from both sides. */
  const hung = (
    face: Face,
    u: number,
    y: number,
    out: number,
    size: readonly [number, number],
    draw: Draw,
  ): void => {
    const top = y + size[1] / 2 + 0.06;
    pipe(
      b,
      face.at(u, top, 0),
      face.at(u, top, out + size[0] / 2),
      0.018,
      black,
    );
    pipe(
      b,
      face.at(u, top + 0.35, 0),
      face.at(u, top, out * 0.9),
      0.012,
      black,
    );
    const along = face.at(1, 0, 0).sub(face.at(0, 0, 0));
    for (const s of [-1, 1]) {
      const way = along.clone().multiplyScalar(s);
      group.add(
        placard(
          face.at(u, y, out).addScaledVector(way, 0.02),
          way,
          ...size,
          [Math.round((512 * size[0]) / size[1]), 512],
          draw,
          {roughness: 0.5, transparent: true, alphaTest: 0.3},
        ),
      );
    }
  };
  const windowBox = (face: Face, u: number, y: number, long: number): void => {
    const along = face.at(1, 0, 0).sub(face.at(0, 0, 0));
    trail(b, face.at(u, y, 0.14), along, long, random);
  };
  /** A window of the usual kind: painted frame, painted surround, a sill. */
  const lights = (
    face: Face,
    paint: THREE.Color,
    rim: THREE.Color,
    list: ReadonlyArray<readonly [number, number, number, number]>,
    more: Partial<Sash> = {},
  ): void => {
    for (const [at, sill, wide, tall] of list) {
      sash(b, face, {
        at,
        sill,
        wide,
        tall,
        panes: [3, 4],
        frame: paint,
        rim: 0.07,
        stone: rim,
        ledge: true,
        ...more,
      });
    }
  };
  /** A strip of another colour along the foot of a wall. */
  const skirt = (face: Face, u0: number, u1: number, c: THREE.Color): void =>
    slab(b, face, u0, low, u1, 0.32, 0.03, c);
  /** How high the ground is at the front of a house, over its foot. */
  const step = (f: Frame, u: number, d = -0.15): number => {
    const p = f.at(u, d, 0);
    return lie(p.x, p.z) - f.foot;
  };
  /** A coach lamp on an iron arm. */
  const lantern = (face: Face, u: number, y: number, lit = black): void => {
    pipe(b, face.at(u, y + 0.1, 0), face.at(u, y + 0.24, 0.2), 0.014, lit);
    const p = face.at(u, y - 0.12, 0.2);
    drum(b, p.x, p.y, p.z, 0.055, 0.095, 0.24, 6, flat(0xcfcab4));
    drum(b, p.x, p.y + 0.24, p.z, 0.12, 0.02, 0.12, 6, lit);
    drum(b, p.x, p.y - 0.04, p.z, 0.03, 0.065, 0.05, 6, lit);
  };
  /** A window with its glass in diamonds, in white bars. */
  const lattice = (
    face: Face,
    at: number,
    sill: number,
    wide: number,
    tall: number,
    across: number,
    paint: THREE.Color,
    rim: THREE.Color,
  ): void => {
    const [u0, u1] = [at - wide / 2, at + wide / 2];
    const top = sill + tall;
    glaze(b, "square", face, at, sill, wide / 2, tall, 0.02);
    slab(b, face, u0 - 0.11, sill - 0.02, u0, top + 0.11, 0.07, rim);
    slab(b, face, u1, sill - 0.02, u1 + 0.11, top + 0.11, 0.07, rim);
    slab(b, face, u0, top, u1, top + 0.11, 0.07, rim);
    slab(b, face, u0 - 0.15, sill - 0.12, u1 + 0.15, sill - 0.02, 0.15, rim);
    for (const [a, c] of [
      [u0, u0 + 0.045],
      [u1 - 0.045, u1],
    ]) {
      slab(b, face, a, sill, c, top, 0.045, paint);
    }
    slab(b, face, u0, sill, u1, sill + 0.045, 0.045, paint);
    slab(b, face, u0, top - 0.045, u1, top, 0.045, paint);
    // Lines both ways, each cut off where it meets the frame.
    const gap = wide / across;
    const steep = 1.35;
    const many = Math.ceil((wide + tall / steep) / gap);
    for (const s of [-1, 1]) {
      for (let k = 1; k < many; k++) {
        const x = k * gap;
        const y0 = Math.max(0, (x - wide) * steep);
        const y1 = Math.min(tall, x * steep);
        const on = (y: number): THREE.Vector3 =>
          face.at(at + s * (wide / 2 - (x - y / steep)), sill + y, 0.035);
        if (y1 > y0) {
          pipe(b, on(y0), on(y1), 0.011, paint);
        }
      }
    }
  };
  /** A chimney standing on the ridge, with so many pots. */
  const stack = (
    f: Frame,
    u: number,
    d: number,
    y: number,
    size: readonly [number, number, number],
    skin: THREE.Color,
    pots: number,
    clay: THREE.Color = flat(0xb5643c),
  ): void => {
    const [w, l, h] = size;
    const middle = f.at(u, d, y);
    chimneys.add(middle.x, middle.z, l, w, middle.y);
    f.box(u, d, y - 0.7, w, l, h + 0.7, skin);
    f.box(u, d, y + h, w + 0.14, l + 0.14, 0.12, skin);
    for (let k = 0; k < pots; k++) {
      const p = f.at(u, d + ((k + 0.5) / pots - 0.5) * l, y + h + 0.12);
      drum(b, p.x, p.y, p.z, 0.13, 0.1, 0.42, 10, clay);
    }
  };
  /** A window let into the slates, `up` of the way to the ridge. */
  const rooflight = (
    f: Frame,
    u: number,
    size: readonly [number, number, number],
    up: number,
  ): void => {
    const [deep, eave, rise] = size;
    const on = (x: number, t: number, over: number): THREE.Vector3 =>
      f.at(x, (deep / 2) * t, eave + rise * t + over);
    const long = 0.95 / Math.hypot(deep / 2, rise);
    const n = f.front
      .clone()
      .multiplyScalar(rise)
      .setY(deep / 2);
    for (const [half, over, color] of [
      [0.42, 0.11, flat(0x3b3e42)],
      [0.34, 0.125, flat(0x9db4c4)],
    ] as const) {
      const g = half === 0.42 ? 0 : 0.02;
      b.quad(
        on(u - half, up + g, over),
        on(u + half, up + g, over),
        on(u + half, up + long - g, over),
        on(u - half, up + long - g, over),
        n,
        color,
      );
    }
  };
  return {
    b,
    random,
    group,
    signs,
    low,
    slate,
    roof,
    white,
    black,
    stone,
    render,
    flat,
    house,
    letter,
    lift,
    picture,
    hung,
    windowBox,
    lights,
    skirt,
    step,
    lantern,
    lattice,
    stack,
    rooflight,
  };
}
