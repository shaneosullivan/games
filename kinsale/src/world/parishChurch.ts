import * as THREE from "three";
import {PARISH} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {Face, Frame, arched, bar, glaze} from "./frame";
import {railing, wallAlong} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The parish church of St John the Baptist in Friars Street, off Street View
// and the satellite picture. A classical front in pale limestone: three doors
// under three round-headed windows, a broken pediment, and a tall block with
// a cross standing up through the middle of it. Behind that a plain T of
// brown rubble, and the priest's end built on to the east arm.

export function buildParishChurch(streets: Streets): THREE.Group {
  const P = PARISH;
  const b = new MeshBuilder();
  b.bare(0.55);
  const lie = (x: number, z: number): number => streets.top(x, z);
  // Level with the ground at the higher end of the front.
  const probe = new Frame(b, P.middle, P.back, 0);
  const foot = Math.max(
    ...[-P.nave.half, 0, P.nave.half].map(u => {
      const p = probe.at(u, -1, 0);
      return lie(p.x, p.z);
    }),
  );
  const f = new Frame(b, P.middle, P.back, foot);
  const ashlar = new Paint(P.ashlar, LAYER.ashlar);
  const smooth = new Paint(P.smooth, LAYER.concrete);
  const rubble = new Paint(P.rubble, LAYER.stone);
  const slate = new Paint(P.slate, LAYER.slate);
  const white = new THREE.Color(P.white);
  const door = new Paint(P.door, LAYER.planks);
  const black = new THREE.Color(P.iron);

  /** A round-headed sash of small panes, in a flat stone surround. */
  const sash = (
    face: Face,
    c: number,
    sill: number,
    half: number,
    tall: number,
    stone: THREE.Color,
  ): void => {
    glaze(b, "round", face, c, sill, half, tall, 0.02);
    arched(
      b,
      "round",
      face,
      c,
      sill,
      half - 0.09,
      tall - 0.09,
      0.06,
      white,
      0.09,
    );
    arched(b, "round", face, c, sill, half, tall, 0.1, stone, 0.24);
    const spring = sill + tall - half;
    const g = 0.022;
    for (const x of [-0.5, 0, 0.5]) {
      bar(
        b,
        face,
        c + x * half - g,
        sill,
        c + x * half + g,
        spring,
        0.04,
        white,
      );
    }
    const rows = Math.round((tall - half) / 0.5);
    for (let k = 0; k <= rows; k++) {
      const y = sill + ((spring - sill) * k) / rows;
      // Heavier where the two halves of it meet, and at the bottom.
      const w = k === Math.round(rows / 2) || k === 0 ? 0.05 : g;
      bar(b, face, c - half, y - w, c + half, y + w, 0.045, white);
    }
    // The fan in the head of it.
    for (const a of [0.25, 0.5, 0.75]) {
      const x = Math.cos(a * Math.PI) * half * 0.93;
      const y = Math.sin(a * Math.PI) * half * 0.93;
      pipe(
        b,
        face.at(c, spring, 0.035),
        face.at(c + x, spring + y, 0.035),
        0.02,
        white,
      );
    }
    const s = face.at(c, sill - 0.2, 0.1);
    b.box(
      s.x,
      s.y,
      s.z,
      -face.out.z,
      face.out.x,
      half * 2 + 0.6,
      0.26,
      0.2,
      stone,
    );
  };
  /** A door with a flat frame of stone and a shelf over it. */
  const doorway = (face: Face, c: number, half: number, tall: number): void => {
    bar(b, face, c - half, 0.05, c + half, tall, 0.03, door);
    bar(b, face, c - 0.015, 0.05, c + 0.015, tall, 0.045, black);
    const along = {x: -face.out.z, z: face.out.x};
    const put = (
      x: number,
      y: number,
      wide: number,
      high: number,
      deep: number,
    ): void => {
      const p = face.at(c + x, y, deep / 2);
      b.box(p.x, p.y, p.z, along.x, along.z, wide, deep, high, smooth);
    };
    for (const s of [-1, 1]) {
      put(s * (half + 0.14), 0, 0.28, tall + 0.28, 0.12);
    }
    put(0, tall, half * 2 + 0.56, 0.28, 0.12);
    put(0, tall + 0.62, half * 2 + 1.1, 0.16, 0.36);
    put(0, tall + 0.45, half * 2 + 0.8, 0.17, 0.2);
  };

  // ---- the body of it --------------------------------------------------------
  const {nave, cross, vestry} = P;
  const n = nave.half;
  const plain = (): THREE.Color => slate;
  f.pitched({
    u0: -n,
    u1: n,
    d0: 0.7,
    d1: cross.mid,
    eave: nave.eave,
    ridge: nave.ridge,
    along: "d",
    wall: rubble,
    roof: plain,
    over: 0.12,
    trim: null,
    deep: 4,
  });
  f.pitched({
    u0: cross.left,
    u1: cross.right,
    d0: cross.from,
    d1: cross.to,
    eave: cross.eave,
    ridge: nave.ridge,
    along: "u",
    wall: rubble,
    roof: plain,
    over: 0.15,
    trim: null,
    deep: 4,
  });
  for (const way of ["left", "right"] as const) {
    const s = way === "right" ? 1 : -1;
    const side = f.face(way, s * n);
    for (const d of nave.windows.at) {
      sash(
        side,
        d,
        nave.windows.sill,
        nave.windows.half,
        nave.windows.tall,
        smooth,
      );
    }
    pipe(
      b,
      f.at(s * (n + 0.14), 0.7, nave.eave - 0.1),
      f.at(s * (n + 0.14), cross.from, nave.eave - 0.1),
      0.08,
      black,
    );
    pipe(
      b,
      f.at(s * (n + 0.12), cross.from - 0.5, 0),
      f.at(s * (n + 0.12), cross.from - 0.5, nave.eave - 0.1),
      0.06,
      black,
    );
    // The arm, toward the street: a window over a door.
    const out = way === "right" ? cross.right : cross.left;
    const c = (s * n + out) / 2;
    const face = f.face("front", cross.from);
    sash(
      face,
      c,
      cross.window.sill,
      cross.window.half,
      cross.window.tall,
      smooth,
    );
    doorway(face, c, 0.75, 2.6);
    const end = f.face(way, out);
    for (const d of [-3.4, 3.4]) {
      sash(
        end,
        cross.mid + d,
        cross.window.sill,
        cross.window.half,
        cross.window.tall,
        smooth,
      );
    }
    // Dressed corners.
    for (let k = 0; k * 0.36 < cross.eave - 0.2; k++) {
      const long = k % 2 ? 0.7 : 0.45;
      f.box(
        out - s * (long / 2 - 0.02),
        cross.from + 0.2,
        k * 0.36,
        long,
        0.44,
        0.34,
        smooth,
      );
    }
    pipe(
      b,
      f.at(s * n, cross.from - 0.16, cross.eave - 0.1),
      f.at(out, cross.from - 0.16, cross.eave - 0.1),
      0.08,
      black,
    );
  }

  // The priest's end: two storeys, round heads above and square below.
  f.pitched({
    u0: cross.right,
    u1: vestry.to,
    d0: vestry.from,
    d1: vestry.from + vestry.deep,
    eave: vestry.eave,
    ridge: vestry.ridge,
    along: "u",
    wall: rubble,
    roof: plain,
    over: 0.15,
    trim: null,
    deep: 4,
  });
  const vf = f.face("front", vestry.from);
  vestry.windows.forEach((u, k) => {
    sash(vf, u, 3.3, k === 1 ? 0.6 : 0.42, k === 1 ? 2 : 1.7, smooth);
    if (k < 2) {
      glaze(b, "square", vf, u, 0.95, 0.45, 1.3, 0.03);
      for (const [x0, y0, x1, y1] of [
        [-0.45, 0.95, -0.38, 2.25],
        [0.38, 0.95, 0.45, 2.25],
        [-0.02, 0.95, 0.02, 2.25],
        [-0.45, 0.95, 0.45, 1.02],
        [-0.45, 1.56, 0.45, 1.64],
        [-0.45, 2.18, 0.45, 2.25],
      ]) {
        bar(b, vf, u + x0, y0, u + x1, y1, 0.05, white);
      }
    } else {
      bar(b, vf, u - 0.5, 0.05, u + 0.5, 2.3, 0.03, door);
    }
  });
  f.box(
    vestry.to - 0.5,
    vestry.from + vestry.deep / 2,
    vestry.eave,
    0.8,
    1.2,
    vestry.ridge - vestry.eave + 1.4,
    new Paint(0x8b5a45, LAYER.brick),
  );

  // ---- the front -------------------------------------------------------------
  const F = P.front;
  const front = f.face("front", 0);
  const thick = 1;
  f.box(0, thick / 2, -4, n * 2 + 0.3, thick, F.cornice + 4, ashlar);
  f.box(0, thick / 2 - 0.06, -4, n * 2 + 0.46, thick + 0.14, 4.7, ashlar);
  // Piers at the corners, wrapped round them, and the middle stood forward.
  for (const s of [-1, 1]) {
    f.box(
      s * (n - F.pier / 2 + 0.25),
      thick / 2 - 0.1,
      -4,
      F.pier,
      thick + 0.35,
      F.cornice + 4,
      ashlar,
    );
    f.box(s * (F.bay - 0.4), -0.17, -4, 0.8, 0.36, F.cornice + 4, ashlar);
    // The string at the spring of the windows, between the piers.
    // broken by the arch.
    const gap = F.side.half + 0.24;
    for (const [from, to] of [
      [F.bay, F.side.u - gap],
      [F.side.u + gap, n - F.pier + 0.25],
    ]) {
      f.box(
        (s * (from + to)) / 2,
        -0.03,
        F.string,
        to - from,
        0.16,
        0.2,
        smooth,
      );
    }
    sash(front, s * F.side.u, F.side.sill, F.side.half, F.side.tall, smooth);
    doorway(front, s * F.side.u, 0.72, 2.85);
    f.box(s * F.bay, -0.2, F.string, 0.9, 0.42, 0.2, smooth);
  }
  f.box(0, -0.06, -4, F.bay * 2 - 1.4, 0.16, F.cornice + 4, ashlar);
  const bay: Face = f.face("front", -0.14);
  sash(bay, 0, F.mid.sill, F.mid.half, F.mid.tall, smooth);
  doorway(bay, 0, 0.95, 3.15);
  // The sunk panel over the middle window.
  bar(
    b,
    bay,
    -1,
    F.cornice - 1.15,
    1,
    F.cornice - 0.45,
    0.02,
    new THREE.Color(0x8f8d87),
  );
  for (const [x, y, w, h] of [
    [0, F.cornice - 0.45, 2.24, 0.12],
    [0, F.cornice - 1.27, 2.24, 0.12],
    [-1.06, F.cornice - 1.2, 0.12, 0.8],
    [1.06, F.cornice - 1.2, 0.12, 0.8],
  ]) {
    f.box(x, -0.18, y, w, 0.14, h, smooth);
  }
  // The cornice, in three steps, coming forward with the middle bay.
  const steps: Array<[number, number, number]> = [
    [0, 0.42, 0.14],
    [0.42, 0.2, 0.32],
    [0.62, 0.2, 0.52],
  ];
  for (const [y, tall, out] of steps) {
    f.box(
      0,
      thick / 2,
      F.cornice + y,
      n * 2 + 0.5 + out * 2,
      thick + 0.3 + out * 2,
      tall,
      smooth,
    );
    f.box(
      0,
      -0.15,
      F.cornice + y,
      F.bay * 2 + out * 2,
      0.4 + out * 2,
      tall,
      smooth,
    );
  }
  const base = F.cornice + 0.82;
  const reach = n + 0.6;
  // The pediment: a triangle of stone, and a raking cornice up each side.
  for (const [d, out] of [
    [0.05, f.front],
    [thick, f.back],
  ] as const) {
    b.tri(
      f.at(-reach, d, base),
      f.at(reach, d, base),
      f.at(0, d, F.apex),
      out,
      ashlar,
    );
  }
  for (const s of [-1, 1]) {
    const rake = (d: number, up: number): [THREE.Vector3, THREE.Vector3] => [
      f.at(s * (reach + 0.25), d, base + up - 0.2),
      f.at(0, d, F.apex + up - 0.2),
    ];
    const [p, q] = rake(-0.45, 0);
    const [p1, q1] = rake(-0.45, 0.42);
    const [r, t] = rake(thick + 0.1, 0.42);
    const [p2, q2] = rake(0.05, 0);
    b.quad(p, q, q1, p1, f.front, smooth);
    b.quad(p1, q1, t, r, UP, slate);
    b.quad(p, q, q2, p2, {x: 0, y: -1, z: 0}, smooth);
    // An urn at each end.
    const u = f.at(s * (n - 0.35), 0.35, 0);
    f.box(s * (n - 0.35), 0.35, base + 0.1, 0.9, 0.9, 0.75, smooth);
    drum(b, u.x, foot + base + 0.85, u.z, 0.16, 0.42, 0.3, 12, smooth);
    drum(b, u.x, foot + base + 1.15, u.z, 0.42, 0.3, 0.42, 12, smooth);
    drum(b, u.x, foot + base + 1.57, u.z, 0.3, 0.07, 0.3, 12, smooth);
  }
  // The block up through the middle, with the clock in it; and the smaller
  // one on top, with a niche, scrolls and the cross.
  f.box(0, 0.25, base, F.bay * 2 - 0.3, 1.7, F.block - base, ashlar);
  for (const s of [-1, 1]) {
    f.box(s * (F.bay - 0.4), 0.2, base, 0.55, 1.84, F.block - base, smooth);
  }
  f.box(0, 0.35, F.block, F.bay * 2 + 0.2, 1.9, 0.2, smooth);
  f.box(0, 0.35, F.block + 0.2, F.bay * 2 + 0.6, 2.2, 0.2, smooth);
  const dial = f.at(0, -0.61, base + (F.block - base) * 0.5);
  const ring = (r: number, proud: number, color: THREE.Color): void => {
    for (let k = 0; k < 24; k++) {
      const q = (m: number): THREE.Vector3 =>
        dial
          .clone()
          .addScaledVector(f.front, proud)
          .addScaledVector(f.right, Math.cos((m / 12) * Math.PI) * r)
          .setY(dial.y + Math.sin((m / 12) * Math.PI) * r);
      b.tri(
        dial.clone().addScaledVector(f.front, proud),
        q(k),
        q(k + 1),
        f.front,
        color,
      );
    }
  };
  ring(0.62, 0.02, smooth);
  ring(0.5, 0.05, new THREE.Color(0x3b3427));
  ring(0.4, 0.07, new THREE.Color(0xb08d3c));
  ring(0.3, 0.08, new THREE.Color(0x3b3427));
  const top = F.block + 0.4;
  const w = 1.15;
  f.box(0, 0.35, top, w * 2 + 0.5, 1.7, 0.3, smooth);
  f.box(0, 0.35, top + 0.3, w * 2, 1.4, F.crown - top - 0.3, ashlar);
  for (const s of [-1, 1]) {
    f.box(
      s * (w - 0.18),
      0.3,
      top + 0.3,
      0.42,
      1.5,
      F.crown - top - 0.3,
      smooth,
    );
    // The scroll that leans against each side, as a wedge.
    const a = f.at(s * w, -0.1, top + 0.3);
    const c = f.at(s * (w + 0.75), -0.1, top + 0.3);
    const e = f.at(s * w, -0.1, top + 1.5);
    const back = f.back.clone().multiplyScalar(0.9);
    b.tri(a, c, e, f.front, smooth);
    b.tri(
      a.clone().add(back),
      c.clone().add(back),
      e.clone().add(back),
      f.back,
      smooth,
    );
    b.quad(
      c,
      e,
      e.clone().add(back),
      c.clone().add(back),
      f.right.clone().multiplyScalar(s).setY(0.6),
      smooth,
    );
  }
  arched(
    b,
    "round",
    f.face("front", -0.35),
    0,
    top + 0.55,
    0.5,
    F.crown - top - 0.75,
    0.02,
    new THREE.Color(0x77756f),
  );
  f.box(0, 0.35, F.crown, w * 2 + 0.4, 1.8, 0.16, smooth);
  f.box(0, 0.35, F.crown + 0.16, w * 2 + 0.75, 2.1, 0.18, smooth);
  f.box(0, 0.35, F.crown + 0.34, w * 1.5, 1.2, 0.3, smooth);
  f.box(0, 0.35, F.crown + 0.64, 0.5, 0.5, 0.35, smooth);
  f.box(0, 0.35, F.crown + 0.99, 0.17, 0.17, 1.35, smooth);
  f.box(0, 0.35, F.crown + 1.65, 0.85, 0.17, 0.17, smooth);
  // Lamps on the corners.
  for (const s of [-1, 1]) {
    f.box(s * (n - 0.3), -0.45, 3.9, 0.06, 0.6, 0.06, black);
    f.box(
      s * (n - 0.3),
      -0.75,
      3.65,
      0.34,
      0.34,
      0.42,
      new THREE.Color(0xf2ead0),
    );
    f.box(s * (n - 0.3), -0.75, 4.07, 0.46, 0.46, 0.08, black);
  }

  // ---- in front ----------------------------------------------------------------
  const C = P.court;
  const flags = new Paint(C.flags, LAYER.flags);
  f.box(0, (C.wall + 0.7) / 2, -3, C.half * 2, 0.7 - C.wall, 3.06, flags);
  decks.quad(
    f.at(-C.half, C.wall, 0.06),
    f.at(C.half, C.wall, 0.06),
    f.at(C.half, 0.7, 0.06),
    f.at(-C.half, 0.7, 0.06),
  );
  const line = (u0: number, u1: number): Array<[number, number]> =>
    [u0, u1].map(u => {
      const p = f.at(u, C.wall, 0);
      return [p.x, p.z];
    });
  // Level along the top, whatever the street does below it.
  f.box(0, C.wall, -3, C.half * 2, 0.4, 3.5, ashlar);
  f.box(0, C.wall, 0.5, C.half * 2, 0.55, 0.16, smooth);
  railing(b, line(-C.half, C.half), () => foot + 0.66, "iron", 1.05);
  for (const s of [-1, 1]) {
    f.box(s * C.half, C.wall, -3, 0.75, 0.75, 4.75, smooth);
    f.box(s * C.half, C.wall, 1.75, 0.95, 0.95, 0.16, smooth);
    f.box(s * C.half, C.wall, 1.91, 0.6, 0.6, 0.18, smooth);
  }
  // The side gate, up the hill.
  railing(b, line(-C.half - 3.4, -C.half - 0.4), lie, "iron", 1.5);
  // On down the hill: rubble with a pipe rail, as far as the gate.
  const brown = new Paint(C.rubble, LAYER.stone);
  const low = line(C.half + 0.4, C.gate[0] - 0.4);
  wallAlong(b, low, lie, 1.25, 0.45, brown, null);
  railing(b, low, (x, z) => lie(x, z) + 1.25, "pipe", 0.85);
  // The ramp behind it, with its own low wall between it and the lawn.
  const ramp: Array<[number, number]> = [
    [C.half - 0.6, C.wall + 3],
    [C.gate[0] - 1, C.wall + 2.4],
  ].map(([u, d]) => {
    const p = f.at(u, d, 0);
    return [p.x, p.z];
  });
  wallAlong(b, ramp, lie, 0.75, 0.35, brown, null);
  railing(b, ramp, (x, z) => lie(x, z) + 0.75, "pipe", 0.4);
  // Gate piers with battlements, and a pair of iron gates.
  for (const u of C.gate) {
    const p = f.at(u, C.wall, 0);
    const y = lie(p.x, p.z) - foot;
    f.box(u, C.wall, y - 0.6, 0.8, 0.8, 3.2, brown);
    for (const [x, d] of [
      [-0.28, -0.28],
      [0.28, -0.28],
      [-0.28, 0.28],
      [0.28, 0.28],
    ]) {
      f.box(u + x, C.wall + d, y + 2.6, 0.25, 0.25, 0.3, brown);
    }
  }
  railing(b, line(C.gate[0] + 0.45, C.gate[1] - 0.45), lie, "iron", 2);
  for (const [u, d] of C.poles) {
    const p = f.at(u, d, 0);
    drum(b, p.x, lie(p.x, p.z) - 0.2, p.z, 0.07, 0.04, 8, 8, white);
  }
  return b.tiles(townMaterial());
}
