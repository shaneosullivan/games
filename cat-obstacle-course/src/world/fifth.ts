import * as THREE from "three";
import {HOUSE} from "../config";
import {PALETTE as C} from "../render/materials";
import {
  BIG_BOOKS,
  COALS,
  DRUMS,
  GLOBE,
  GRAND,
  HEARTH,
  HOLLOW,
  INK,
  LIBRARY,
  LOG_ROOM,
  LOG_PILE,
  METRONOME,
  AMPS,
  MUSIC_ROOM,
  SECRET,
} from "./house";
import type {Kit, Solid} from "./kit";
import {roundBox} from "./roundBox";

/** `House.block`, which is all these rooms need of the rest of the house. */
type Block = (
  x: number,
  d: number,
  w: number,
  depth: number,
  top: number,
  under?: number,
) => Solid;

const COVERS = [C.red, C.blue, C.greenDark, C.purple, C.orange, C.teal];
const PAPER = 0xf7efda;
const BARK = 0x7b5233;
const CUT = 0xe3bd85;
const {half} = HOUSE;

/** A book lying down, as big as furniture. */
function lying(
  k: Kit,
  x: number,
  d: number,
  y: number,
  [w, long, h]: readonly [number, number, number],
  cover: number,
): void {
  k.of("cloth").box(x, d, y, w, long, 0.09, cover, 0.03);
  k.box(x, d, y + h - 0.09, w, long, 0.09, cover, 0.03);
  k.box(x - w / 2 + 0.05, d, y, 0.1, long, h, cover, 0.04);
  k.of("paint").box(
    x + 0.04,
    d,
    y + 0.08,
    w - 0.2,
    long - 0.2,
    h - 0.16,
    PAPER,
    0,
  );
}

/** Small ones in a row, the backs of them toward `way`. */
function row(
  k: Kit,
  x: number,
  d: number,
  y: number,
  long: number,
  way: number,
): void {
  let at = -long / 2;
  for (let i = 0; at < long / 2 - 0.2; i++) {
    const thick = 0.16 + 0.05 * ((i * 7) % 4);
    const tall = 0.72 + 0.09 * ((i * 5) % 4);
    const cover = COVERS[(i * 5 + Math.round(d)) % COVERS.length];
    k.of("cloth").box(
      x,
      d + at + thick / 2,
      y,
      0.5,
      thick - 0.02,
      tall,
      cover,
      0.02,
    );
    const band = x + way * 0.252;
    k.box(
      band,
      d + at + thick / 2,
      y + tall * 0.7,
      0.01,
      thick - 0.05,
      0.05,
      C.gold,
      0,
    );
    at += thick;
  }
}

export function library(k: Kit, tall: Kit, block: Block): void {
  const at = (along: number): number => LIBRARY.d0 + along;
  k.of("wool").box(0, at(4), 0, 8, 5.6, 0.03, 0x8c2f39, 0);
  k.box(0, at(4), 0.01, 7.2, 4.8, 0.04, 0xd9a441, 0);
  k.box(0, at(4), 0.02, 6.6, 4.2, 0.05, 0x8c2f39, 0);

  // An armchair, for reading in, and a lamp to do it by.
  k.of("cloth").box(-5.3, at(3.6), 0.12, 2.2, 2.2, 0.75, C.greenDark, 0.16);
  k.box(-5.2, at(3.6), 0.8, 1.8, 1.5, 0.3, 0x4f8a57, 0.14);
  k.box(-6.35, at(3.6), 0.2, 0.55, 2.2, 2.3, C.greenDark, 0.2);
  for (const side of [-1, 1]) {
    k.box(-5.3, at(3.6 + side * 1.05), 0.2, 2.2, 0.4, 1.25, C.greenDark, 0.18);
  }
  block(-5.3, at(3.6), 2.2, 2.4, 1.1).springs = true;
  block(-6.4, at(3.6), 0.6, 2.4, 2.5);
  k.of("metal").cylinder(-6.4, at(6), 0, 0.4, 0.08, C.gold);
  k.cylinder(-6.4, at(6), 0, 0.05, 3.4, C.gold);
  k.of("cloth").cylinder(-6.4, at(6), 3.1, 0.65, 0.7, 0xf6d98a, 0.35);
  block(-6.4, at(6), 0.5, 0.5, 3.4);

  // The world, with more fish in it than usual.
  k.of("wood").cylinder(GLOBE.x, GLOBE.d, 0, 0.75, 0.14, C.woodDark);
  k.cylinder(GLOBE.x, GLOBE.d, 0.1, 0.12, 0.6, C.woodDark);
  k.of("gloss").ball(GLOBE.x, GLOBE.d, 1.75, 1.05, 1.05, 1.05, 0x3d8fce);
  for (const [a, up, r] of [
    [0.4, 0.4, 0.42],
    [1.5, -0.2, 0.5],
    [2.6, 0.5, 0.36],
    [3.5, -0.3, 0.44],
    [4.6, 0.3, 0.52],
    [5.6, -0.5, 0.34],
  ]) {
    const f = Math.cos(up) * 0.98;
    k.ball(
      GLOBE.x + Math.cos(a) * f,
      GLOBE.d + Math.sin(a) * f,
      1.75 + Math.sin(up),
      r,
      r * 0.8,
      r,
      0x6fb55a,
    );
  }
  const ring = new THREE.TorusGeometry(1.2, 0.06, 10, 40);
  ring.rotateZ(0.4);
  ring.translate(GLOBE.x, k.lift + 1.75, -GLOBE.d);
  k.of("metal").add(ring, C.gold);
  block(GLOBE.x, GLOBE.d, GLOBE.w, GLOBE.w, GLOBE.top);

  // The bottle all that ink came out of, and the pen that was in it.
  const bx = -5.2;
  const bd = INK.d0 - 0.35;
  const tip = (
    geo: THREE.BufferGeometry,
    off: number,
    colour: number,
  ): void => {
    geo.rotateX(-Math.PI / 2 + 0.06);
    geo.translate(bx, k.lift + 0.75, -(bd - 0.4 + off));
    k.add(geo, colour);
  };
  k.of("gloss");
  tip(new THREE.CylinderGeometry(0.72, 0.8, 1.3, 28), -0.35, 0x8fb8d8);
  tip(new THREE.CylinderGeometry(0.36, 0.5, 0.4, 24), 0.5, 0x8fb8d8);
  tip(new THREE.CylinderGeometry(0.43, 0.43, 0.2, 24), 0.75, C.ink);
  k.of("cloth").box(bx, bd - 0.75, 1.42, 0.9, 0.8, 0.1, C.cream, 0.02);
  block(bx, bd - 0.5, 1.5, 1.7, 1.5);

  // Shelves down both sides of the ink, for the look of it.
  for (const side of [-1, 1]) {
    const x = side * (half - 0.35);
    const mid = (INK.d0 + INK.d1) / 2;
    const long = INK.d1 - INK.d0 - 2;
    for (let shelf = 0; shelf < 3; shelf++) {
      const y = 0.6 + shelf * 1.25;
      k.of("wood").box(x, mid, y, 0.66, long, 0.1, C.woodDark, 0.02);
      for (let i = 0; i < 3; i++) {
        row(k, x, mid + (i - 1) * (long / 3), y + 0.1, long / 3 - 0.6, -side);
      }
    }
    for (let i = 0; i <= 3; i++) {
      k.of("wood").box(
        x,
        mid + (i / 3 - 0.5) * long,
        0,
        0.7,
        0.12,
        4.3,
        C.woodDark,
        0.02,
      );
    }
    block(x, mid, 0.7, long + 0.1, 4.3);
  }

  // Books to go up by, each stack a jump higher than the last.
  for (const [i, {x, d, w, long, top}] of BIG_BOOKS.entries()) {
    const many = Math.round(top / 0.45);
    for (let n = 0; n < many; n++) {
      const h = top / many;
      const off = n === many - 1 ? 0 : 0.08 * (((n * 3 + i) % 3) - 1);
      lying(k, x + off, d - off, n * h, [w, long, h], COVERS[(n * 2 + i) % 6]);
    }
    block(x, d, w, long, top);
  }

  // Right across the end, floor to nearly ceiling: more books than way out.
  const {d, depth, high, x: door, w: gap} = SECRET;
  // From here to the next thing to be drawn, it is all the bookcase.
  for (const side of [-1, 1]) {
    const inner = door + (side * gap) / 2;
    const wide = Math.abs(side * half - inner);
    const x = (side * half + inner) / 2;
    tall.of("wood").box(x, d, 0, wide, depth, high, C.woodDark, 0.04);
    tall.box(x, d - depth / 2, 0.22, wide - 0.4, 0.06, high - 0.5, 0x4d2c18, 0);
    for (let shelf = 1; shelf < 4; shelf++) {
      tall.box(
        x,
        d - depth / 2 - 0.1,
        0.22 + shelf * 1.4,
        wide - 0.4,
        0.3,
        0.09,
        C.woodDark,
        0.02,
      );
    }
    block(x, d, wide, depth, high);
  }
  tall
    .of("wood")
    .box(
      door,
      d,
      SECRET.tall,
      gap,
      depth,
      high - SECRET.tall,
      C.woodDark,
      0.02,
    );
  block(door, d, gap, depth, high, SECRET.tall);
  tall.box(0, d - 0.1, high, half * 2, depth + 0.3, 0.2, C.woodDark, 0.05);

  // Beyond it, a corner that nobody was meant to find.
  k.of("wool").cylinder(-3.4, at(42), 0, 1.5, 0.04, C.purple);
  lying(k, -5.6, at(41.6), 0, [1.4, 1, 0.3], C.gold);
  block(-5.6, at(41.6), 1.4, 1, 0.3);
}

/** A log lying across the room, bark round it and rings on the end. */
function across(
  k: Kit,
  x: number,
  d: number,
  y: number,
  r: number,
  long: number,
): void {
  const log = new THREE.CylinderGeometry(r, r, long, 18);
  log.rotateZ(Math.PI / 2);
  log.translate(x, k.lift + y + r, -d);
  k.of("wood").add(log, BARK);
  for (const side of [-1, 1]) {
    ends(k, new THREE.Vector3(x + (side * long) / 2, y + r, -d), r, side, 0);
  }
}

/** The cut end of one, facing along x or along the house. */
function ends(
  k: Kit,
  at: THREE.Vector3,
  r: number,
  sx: number,
  sz: number,
): void {
  for (const [share, colour, out] of [
    [0.9, CUT, 0.012],
    [0.6, 0xcfa066, 0.02],
    [0.5, CUT, 0.028],
    [0.2, 0xb98650, 0.036],
  ]) {
    const disc = new THREE.CylinderGeometry(r * share, r * share, 0.02, 18);
    if (sx) {
      disc.rotateZ(Math.PI / 2);
    } else {
      disc.rotateX(Math.PI / 2);
    }
    disc.translate(at.x + sx * out, k.lift + at.y, at.z + sz * out);
    k.of("paint").add(disc, colour);
  }
}

export function logRoom(k: Kit, tall: Kit, block: Block): void {
  const at = (along: number): number => LOG_ROOM.d0 + along;

  // Where the rolling ones come from: over it, and down the other side.
  const {rows, r} = LOG_PILE;
  for (const {d, top} of rows) {
    const layers = Math.round(top / (r * 2));
    for (let n = 0; n < layers; n++) {
      for (const x of [-4.68, 0, 4.68]) {
        for (const side of [-1, 1]) {
          across(k, x, d + side * r, n * (r * 2) - 0.01, r, 4.6);
        }
      }
    }
    block(0, d, half * 2, r * 4, top);
  }

  // Firewood up to the ceiling, with one good hollow one in it.
  const {d, long, x: hx, r: hr, high} = HOLLOW;
  const size = 0.5;
  for (let line = 0; line * size * 1.74 < high - 0.6; line++) {
    for (let i = 0; i < 14; i++) {
      const x = -half + size + i + (line % 2 ? 0.5 : 0);
      const y = size + line * size * 1.74;
      if (x > half - 0.3 || Math.hypot(x - hx, y - hr) < hr + size * 0.9) {
        continue;
      }
      const girth = size * (0.9 + 0.1 * Math.sin(i * 3.1 + line * 1.7));
      const log = new THREE.CylinderGeometry(girth, girth, long, 14);
      log.rotateX(Math.PI / 2);
      log.translate(x, tall.lift + y, -d);
      tall.of("wood").add(log, (i + line) % 3 ? BARK : 0x8d6240);
      for (const side of [-1, 1]) {
        ends(
          tall,
          new THREE.Vector3(x, y, -d + (side * long) / 2),
          girth,
          0,
          side,
        );
      }
    }
  }
  const ring = new THREE.Shape();
  ring.absarc(0, 0, hr + 0.16, 0, Math.PI * 2);
  const hole = new THREE.Path();
  hole.absarc(0, 0, hr - 0.1, 0, Math.PI * 2, true);
  ring.holes.push(hole);
  const tube = new THREE.ExtrudeGeometry(ring, {
    depth: long + 0.9,
    bevelEnabled: false,
    curveSegments: 20,
  });
  tube.translate(hx, tall.lift + hr - 0.06, -d - (long + 0.9) / 2);
  tall.of("wood").add(tube, 0x9a6b42);
  // Something to walk on that is not round.
  tall.of("wool").box(hx, d, 0, 1.3, long + 0.7, 0.06, 0x6f8f3c, 0.02);
  const left = hx - hr;
  const right = hx + hr;
  block((-half + left) / 2, d, left + half, long, high);
  block((half + right) / 2, d, half - right, long, high);
  block(hx, d, hr * 2, long, high, hr * 2 - 0.1);
  for (const side of [-1, 1]) {
    k.of("cloth").cylinder(
      hx + side * 1.9,
      d - long / 2 - 0.5,
      0,
      0.1,
      0.35,
      C.cream,
    );
    k.ball(hx + side * 1.9, d - long / 2 - 0.5, 0.4, 0.3, 0.2, 0.3, C.red);
    for (const [ox, oy] of [
      [-0.12, 0.52],
      [0.13, 0.5],
      [0, 0.44],
    ]) {
      k.of("paint").ball(
        hx + side * 1.9 + ox,
        d - long / 2 - 0.74,
        oy,
        0.05,
        0.05,
        0.05,
        C.white,
      );
    }
  }

  // A hedgehog, who has been here since the logs were outside.
  const [hogX, hogD] = [3.6, at(22.6)];
  k.of("wool").ball(hogX, hogD, 0.42, 0.72, 0.5, 0.56, 0x6a4a35);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const up = 0.25 + (i / 46) * 1.25;
    const spike = new THREE.ConeGeometry(0.045, 0.26, 5);
    spike.rotateX(Math.PI / 2 - up);
    spike.rotateY(a);
    const out = Math.cos(up);
    spike.translate(
      hogX + 0.1 + Math.sin(a) * out * 0.72,
      k.lift + 0.42 + Math.sin(up) * 0.5,
      -hogD + Math.cos(a) * out * 0.56,
    );
    k.of("paint").add(spike, i % 2 ? 0x8a6a50 : 0xc9a98a);
  }
  k.ball(hogX - 0.68, hogD, 0.32, 0.34, 0.24, 0.26, 0xe0b98f);
  k.of("gloss").ball(hogX - 1.02, hogD, 0.34, 0.08, 0.08, 0.08, C.ink);
  block(hogX, hogD, 1.6, 1.2, 0.95);

  // Stumps, up out of the hot part.
  for (const {x, d: sd} of COALS.stumps) {
    const {r: sr, top} = COALS;
    k.of("wood").cylinder(x, sd, 0, sr + 0.16, top, BARK, sr);
    for (const [share, colour, up] of [
      [0.93, CUT, -0.008],
      [0.7, 0xcfa066, 0.006],
      [0.62, CUT, 0.012],
      [0.4, 0xcfa066, 0.018],
      [0.32, CUT, 0.024],
      [0.1, 0xb98650, 0.03],
    ]) {
      k.of("paint").cylinder(x, sd, top + up, sr * share, 0.02, colour);
    }
    block(x, sd, sr * 1.8, sr * 1.8, top);
  }

  // The hearth they fell out of.
  const {d: fd, w, high: mantel, open, deep} = HEARTH;
  const brick = [0xa9523d, 0x9b4835, 0xb65f47];
  const lay = (d0: number, d1: number, y0: number, y1: number): void => {
    let n = 0;
    for (let y = y0; y < y1 - 0.05; y += 0.36) {
      n++;
      for (let e = d0; e < d1 - 0.05;) {
        const end = Math.min(d1, e + (e === d0 && n % 2 ? 0.45 : 0.9));
        const tone = brick[Math.abs(Math.round(e * 7 + y * 11)) % 3];
        k.of("plaster").box(
          -half + deep / 2,
          (e + end) / 2,
          y,
          deep,
          end - e - 0.05,
          0.32,
          tone,
          0.03,
        );
        e = end;
      }
    }
  };
  k.of("plaster").box(
    -half + deep / 2 - 0.06,
    fd,
    open,
    deep - 0.06,
    w,
    mantel - open,
    0xd8c6b2,
    0,
  );
  for (const side of [-1, 1]) {
    const mid = fd + (side * (w + open)) / 4;
    k.box(
      -half + deep / 2 - 0.06,
      mid,
      0,
      deep - 0.06,
      (w - open) / 2,
      open,
      0xd8c6b2,
      0,
    );
  }
  lay(fd - w / 2, fd - open / 2, 0, open);
  lay(fd + open / 2, fd + w / 2, 0, open);
  lay(fd - w / 2, fd + w / 2, open, mantel);
  k.of("paint").box(-half + 0.08, fd, 0, 0.1, open, open, 0x1d1210, 0);
  k.of("wood").box(
    -half + deep / 2 + 0.1,
    fd,
    mantel,
    deep + 0.4,
    w + 0.6,
    0.24,
    C.woodDark,
    0.05,
  );
  // On the shelf over it, a clock and two candlesticks.
  k.of("wood").box(-half + 0.55, fd, mantel + 0.24, 0.5, 0.9, 1, C.wood, 0.12);
  k.of("gloss").ball(-half + 0.8, fd, mantel + 0.8, 0.06, 0.32, 0.32, C.white);
  for (const side of [-1, 1]) {
    k.of("metal").cylinder(
      -half + 0.55,
      fd + side * 1.7,
      mantel + 0.24,
      0.2,
      0.3,
      C.gold,
      0.08,
    );
    k.of("paint").cylinder(
      -half + 0.55,
      fd + side * 1.7,
      mantel + 0.5,
      0.09,
      0.6,
      C.cream,
    );
  }
  block(-half + deep / 2, fd, deep, w, mantel + 0.24);

  // Baskets of kindling by the way out, and an axe that is staying put.
  for (const [x, along] of [
    [5.8, 44.6],
    [4, 45.4],
  ]) {
    k.of("wool").cylinder(x, at(along), 0, 0.6, 0.8, 0xb98a52, 0.75);
    for (let i = 0; i < 7; i++) {
      const stick = new THREE.CylinderGeometry(0.06, 0.07, 1.3, 7);
      stick.rotateZ(Math.sin(i * 2.4) * 0.35);
      stick.rotateX(Math.cos(i * 2.4) * 0.35);
      stick.translate(
        x + Math.sin(i * 2.4) * 0.3,
        k.lift + 0.95,
        -at(along) + Math.cos(i * 2.4) * 0.3,
      );
      k.of("wood").add(stick, BARK);
    }
    block(x, at(along), 1.2, 1.2, 0.85);
  }
}

export function musicRoom(k: Kit, tall: Kit, block: Block): void {
  const at = (along: number): number => MUSIC_ROOM.d0 + along;

  // Lines of music, all the way from the door to the metronome.
  for (let i = 0; i < 5; i++) {
    k.of("paint").box(-1.6 + i * 0.8, at(6), 0, 0.05, 9.4, 0.02, 0x3a2f5c, 0);
  }
  for (const [i, x, along] of [
    [0, -1.2, 2.2],
    [1, 0.4, 3.6],
    [2, -0.4, 5.2],
    [3, 1.2, 6.8],
    [4, 0, 8.6],
  ]) {
    k.of("gloss").ball(x, at(along), 0.03, 0.34, 0.03, 0.26, COVERS[i]);
    k.box(x + 0.3, at(along + 0.55), 0.01, 0.07, 1.1, 0.025, COVERS[i], 0);
  }

  // The metronome lies on its back. Its arm is in entities/band.ts.
  const {d: md, w: mw, long: ml, high: mh} = METRONOME;
  const body = new THREE.CylinderGeometry(mw * 0.36, mw * 0.72, ml, 4, 1);
  body.rotateY(Math.PI / 4);
  body.scale(1, 1, 0.42);
  body.rotateX(-Math.PI / 2);
  body.translate(0, k.lift + mh / 2, -(md + ml / 2 + 0.2));
  k.of("wood").add(body, C.wood, true);
  k.of("metal").cylinder(0, md, 0, 0.42, mh * 0.55, C.gold);
  block(0, md + ml / 2 + 0.2, mw, ml, mh);

  // Trumpets on stands, and a big fiddle, along the sides.
  for (const side of [-1, 1]) {
    const x = side * 6.2;
    const d = at(4);
    k.of("metal").cylinder(x, d, 0, 0.5, 0.08, C.greyDark);
    k.cylinder(x, d, 0, 0.05, 1.5, C.greyDark);
    const bell = new THREE.CylinderGeometry(0.62, 0.08, 0.9, 26);
    bell.rotateZ(side * 1.2);
    bell.translate(x - side * 0.5, k.lift + 1.9, -d);
    k.add(bell, C.gold);
    const pipe = new THREE.TorusGeometry(0.3, 0.07, 8, 26);
    pipe.scale(1.5, 1, 1);
    pipe.translate(x + side * 0.15, k.lift + 1.55, -d);
    k.add(pipe, C.gold);
    block(x, d, 0.9, 0.9, 2);
  }
  const fiddle = 5.9;
  k.of("wood").ball(fiddle, at(17), 1, 0.95, 1, 0.4, 0xa9562c);
  k.ball(fiddle, at(17), 2.2, 0.72, 0.8, 0.36, 0xa9562c);
  k.box(fiddle, at(16.62), 1.6, 0.2, 0.1, 3, 0x2b1a12, 0.03);
  k.box(fiddle, at(17), 4.4, 0.34, 0.3, 0.6, 0x7a3a1c, 0.08);
  for (let i = 0; i < 4; i++) {
    k.of("metal").box(
      fiddle - 0.075 + i * 0.05,
      at(16.55),
      0.8,
      0.012,
      0.02,
      3.8,
      C.cream,
      0,
    );
  }
  block(fiddle, at(17), 1.8, 0.8, 3);

  // The drums, with skins that a cat goes up off again.
  DRUMS.xs.forEach((x, i) => {
    const {d, r, top} = DRUMS;
    const colour = [C.red, C.blue, C.greenDark][i];
    k.of("gloss").cylinder(x, d, 0.06, r - 0.06, top - 0.14, colour);
    for (const y of [0.04, top - 0.14]) {
      k.of("metal").cylinder(x, d, y, r, 0.12, C.gold);
    }
    for (let n = 0; n < 10; n++) {
      const a = (n / 10) * Math.PI * 2;
      k.box(
        x + Math.cos(a) * r,
        d + Math.sin(a) * r,
        0.1,
        0.07,
        0.07,
        top - 0.2,
        C.gold,
        0,
      );
    }
    k.of("paint").cylinder(x, d, top - 0.03, r - 0.1, 0.03, 0xfaf3e2);
    k.cylinder(x, d, top, 0.45, 0.004, colour);
    block(x, d, r * 1.7, r * 1.7, top);
  });

  // The amplifiers: up onto them from a drum, and down in two.
  const {d0, d1, d2, top, step} = AMPS;
  for (let i = 0; i < 4; i++) {
    const x = -5.25 + i * 3.5;
    for (const y of [0, top / 2]) {
      tall
        .of("cloth")
        .box(
          x,
          (d0 + d1) / 2,
          y,
          3.44,
          d1 - d0,
          top / 2 - 0.03,
          0x35313f,
          0.08,
        );
      tall
        .of("wool")
        .box(x, d0, y + 0.12, 3.1, 0.06, top / 2 - 0.5, 0x5a5468, 0.02);
      for (const side of [-1, 1]) {
        const cone = new THREE.TorusGeometry(0.55, 0.09, 8, 28);
        cone.translate(x + side * 0.78, tall.lift + y + 0.95, -d0 + 0.05);
        tall.of("gloss").add(cone, C.greyDark);
        tall.ball(
          x + side * 0.78,
          d0 - 0.02,
          y + 0.95,
          0.24,
          0.24,
          0.08,
          0x23202b,
        );
      }
      for (let n = 0; n < 6; n++) {
        tall.ball(
          x - 1.1 + n * 0.44,
          d0 - 0.02,
          y + top / 2 - 0.2,
          0.07,
          0.07,
          0.06,
          n % 2 ? C.gold : C.red,
        );
      }
    }
    k.of("cloth").box(x, (d1 + d2) / 2, 0, 3.44, d2 - d1, step, 0x453f54, 0.1);
  }
  block(0, (d0 + d1) / 2, half * 2, d1 - d0, top);
  block(0, (d1 + d2) / 2, half * 2, d2 - d1, step);

  // Behind the curtain, a stage, and a piano with its lid up.
  const [px, pd] = [GRAND.x, GRAND.keysD + 1.55];
  const lid = new THREE.Shape();
  lid.moveTo(-1.5, -1.3);
  lid.lineTo(1.5, -1.3);
  lid.lineTo(1.5, 0.2);
  lid.bezierCurveTo(1.4, 1.1, 0.5, 0.6, 0.1, 1.2);
  lid.bezierCurveTo(-0.4, 1.8, -1.5, 1.7, -1.5, 0.8);
  lid.closePath();
  for (const [y, h, tilt] of [
    [1.1, 0.5, 0],
    [1.66, 0.06, 0.6],
  ]) {
    const slab = new THREE.ExtrudeGeometry(lid, {
      depth: h,
      bevelEnabled: false,
    });
    slab.rotateX(-Math.PI / 2);
    slab.translate(1.5, 0, 0);
    slab.rotateZ(tilt);
    slab.translate(px - 1.5, k.lift + y, -pd);
    k.of("gloss").add(slab, 0x201c2a);
  }
  k.of("paint").box(px, pd - 1.55, 1.16, 2.9, 0.5, 0.14, C.white, 0.02);
  for (let i = 0; i < 13; i++) {
    k.box(px - 1.26 + i * 0.21, pd - 1.47, 1.3, 0.1, 0.3, 0.05, C.ink, 0);
    k.box(px - 1.26 + i * 0.21, pd - 1.7, 1.298, 0.014, 0.2, 0.006, C.grey, 0);
  }
  for (const [x, d] of [
    [px - 1.2, pd - 1],
    [px + 1.2, pd - 1],
    [px - 0.9, pd + 1],
  ]) {
    k.of("gloss").cylinder(x, d, 0, 0.09, 1.12, 0x201c2a);
  }
  block(px, pd - 0.1, 3, 3.2, 1.6);
  const bench = roundBox(1.5, 0.16, 0.6, 0.05);
  bench.translate(px, k.lift + GRAND.seat - 0.08, -GRAND.d);
  k.of("cloth").add(bench, C.red);
  for (const sx of [-0.62, 0.62]) {
    for (const sd of [-0.2, 0.2]) {
      k.of("gloss").cylinder(px + sx, GRAND.d + sd, 0, 0.05, 0.6, 0x201c2a);
    }
  }
  block(px, GRAND.d, 1.5, 0.6, GRAND.seat);
}
