import * as THREE from "three";
import {FRIARY} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Face, arched, glaze} from "./frame";
import {railing, wallAlong} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";
import {drum} from "./trimmings";

// The Carmelite Friary church, off Street View and the satellite picture: a
// tall grey limestone front with three lancets, a pointed door and pinnacles,
// and behind it a plain pale-rendered cross of a church, with a round-ended
// chancel and a little porch on each side. Then what is in front of it: the
// paved apron, the white wall, the bell in its green frame, the grotto, and
// the pollarded limes down Carmel Avenue.
//
// Everything is measured from the middle of the front, at the ground: `u` to
// the right for somebody facing the door, `d` back into the church, `y` up.

/** Where the limes stand down Carmel Avenue, x and z. */
function limes(streets: Streets): Array<[number, number]> {
  const L = FRIARY.limes;
  const found: Array<[number, number]> = [];
  let left = L.first;
  for (let k = 0; k + 1 < L.road.length; k++) {
    const [ax, az] = L.road[k];
    const [bx, bz] = L.road[k + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    for (; left < len; left += L.every) {
      for (const s of [-1, 1]) {
        const x = ax + dx * left - dz * s * L.off;
        const z = az + dz * left + dx * s * L.off;
        const spot = streets.at(x, z);
        if (!spot || spot.d > 0.5) {
          found.push([x, z]);
        }
      }
    }
    left -= len;
  }
  return found;
}

/** Their heads: cut back to knuckles every few years, so each is a tight
 *  ball of shoots and not a spreading tree. Drawn with the trees. */
export function limeHeads(streets: Streets): Array<Plant> {
  const random = rng(1735);
  return limes(streets).flatMap(([x, z]) => {
    const y = streets.top(x, z) + FRIARY.limes.trunk;
    return Array.from({length: 4}, (_, k) => {
      const a = (k / 4) * Math.PI * 2 + random();
      return {
        x: x + Math.cos(a) * 0.55,
        y: y - 0.7 + random() * 0.5,
        z: z + Math.sin(a) * 0.55,
        size: 0.34 + random() * 0.14,
        shape: BUSH,
      };
    });
  });
}

export function buildFriaryChurch(streets: Streets): THREE.Group {
  const F = FRIARY;
  const b = new MeshBuilder();
  b.bare(0.5);
  const [mx, mz] = F.middle;
  const [ax, az] = F.back;
  // Right of somebody looking in at the door.
  const rx = -az;
  const rz = ax;
  const foot = streets.top(mx - ax * 2, mz - az * 2);
  const at = (u: number, d: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(mx + rx * u + ax * d, foot + y, mz + rz * u + az * d);
  const right = new THREE.Vector3(rx, 0, rz);
  const back = new THREE.Vector3(ax, 0, az);
  const front = back.clone().negate();
  const left = right.clone().negate();

  const ashlar = new Paint(F.stone, LAYER.ashlar);
  const dressed = new Paint(F.dressed, LAYER.concrete);
  const render = new Paint(F.render, LAYER.render);
  const slate = new Paint(F.slate, LAYER.slate);
  const lead = new THREE.Color(F.glassLead);
  const door = new Paint(F.door, LAYER.planks);
  const iron = new THREE.Color(F.pipe);
  const box = (
    u: number,
    d: number,
    y: number,
    wide: number,
    deep: number,
    tall: number,
    color: THREE.Color,
  ): void => {
    const p = at(u, d, y);
    b.box(p.x, p.y, p.z, rx, rz, wide, deep, tall, color);
    // Boxes have no underneath, and these are looked up at.
    b.quad(
      at(u - wide / 2, d - deep / 2, y),
      at(u + wide / 2, d - deep / 2, y),
      at(u + wide / 2, d + deep / 2, y),
      at(u - wide / 2, d + deep / 2, y),
      {x: 0, y: -1, z: 0},
      color,
    );
  };

  const {nave, transept, porch, gable} = F;
  const n = nave.half;

  const pointed = (
    face: Face,
    across: number,
    sill: number,
    half: number,
    tall: number,
    proud: number,
    color: THREE.Color,
    rim = 0,
  ): void =>
    arched(b, "pointed", face, across, sill, half, tall, proud, color, rim);
  const lancet = (
    face: Face,
    across: number,
    sill: number,
    half: number,
    tall: number,
    hood: boolean,
  ): void => {
    glaze(b, "pointed", face, across, sill, half, tall, 0.025);
    pointed(face, across, sill, half, tall, 0.09, dressed, 0.16);
    if (hood) {
      pointed(
        face,
        across,
        sill + tall * 0.62,
        half + 0.17,
        tall * 0.38 + 0.26,
        0.17,
        dressed,
        0.1,
      );
    }
    // Lead: a bar up the middle, and one across every so often.
    const bar = (
      u0: number,
      y0: number,
      u1: number,
      y1: number,
      w: number,
    ): void => {
      const flat = Math.abs(y1 - y0) < 0.01;
      b.quad(
        face.at(u0 - (flat ? 0 : w), y0 - (flat ? w : 0), 0.045),
        face.at(u1 + (flat ? 0 : w), y0 - (flat ? w : 0), 0.045),
        face.at(u1 + (flat ? 0 : w), y1 + (flat ? w : 0), 0.045),
        face.at(u0 - (flat ? 0 : w), y1 + (flat ? w : 0), 0.045),
        face.out,
        lead,
      );
    };
    bar(across, sill, across, sill + tall - 0.05, 0.025);
    const spring = tall - half * Math.sqrt(3);
    for (let y = 0.5; y < spring + half * 0.6; y += 0.5) {
      const w = y < spring ? half : half * 0.85;
      bar(across - w, sill + y, across + w, sill + y, 0.014);
    }
    // The sill.
    const p = face.at(across, sill - 0.16, 0.08);
    const along = {x: -face.out.z, z: face.out.x};
    b.box(p.x, p.y, p.z, along.x, along.z, half * 2 + 0.4, 0.2, 0.15, dressed);
  };

  // ---- the walls ------------------------------------------------------------
  const deep = -4;
  const wall = (
    u0: number,
    d0: number,
    u1: number,
    d1: number,
    y0: number,
    y1: number,
    out: THREE.Vector3,
    color: THREE.Color,
  ): void => {
    b.quad(
      at(u0, d0, y0),
      at(u1, d1, y0),
      at(u1, d1, y1),
      at(u0, d0, y1),
      out,
      color,
    );
  };
  for (const s of [-1, 1]) {
    const side = s > 0 ? right : left;
    wall(
      s * n,
      gable.deep,
      s * n,
      transept.from,
      deep,
      nave.eave,
      side,
      render,
    );
    // The arm of the cross.
    const o = s * transept.out;
    const mid = (transept.from + transept.to) / 2;
    wall(
      s * n,
      transept.from,
      o,
      transept.from,
      deep,
      transept.eave,
      front,
      render,
    );
    wall(s * n, transept.to, o, transept.to, deep, transept.eave, back, render);
    wall(o, transept.from, o, transept.to, deep, transept.eave, side, render);
    b.tri(
      at(o, transept.from, transept.eave),
      at(o, transept.to, transept.eave),
      at(o, mid, transept.ridge),
      side,
      render,
    );
    // Cut stones up its corners.
    for (const d of [transept.from, transept.to]) {
      for (let k = 0; k * 0.34 < transept.eave - 0.1; k++) {
        const long = k % 2 ? 0.62 : 0.4;
        const y = k * 0.34;
        const inward = d === transept.from ? 1 : -1;
        const p = at(o + s * 0.012, d + inward * (long / 2 - 0.02), y);
        b.box(p.x, p.y, p.z, ax, az, long, 0.05, 0.325, dressed);
        const q = at(o - s * (long / 2 - 0.02), d - inward * 0.012, y);
        b.box(q.x, q.y, q.z, rx, rz, long, 0.05, 0.325, dressed);
      }
    }
    // Its roof, both slopes, running back into the nave's.
    const over = o + s * 0.12;
    for (const [d, way] of [
      [transept.from - 0.2, front],
      [transept.to + 0.2, back],
    ] as const) {
      const up = way.clone().setY(1.3);
      b.quad(
        at(0, d, transept.eave - 0.12),
        at(over, d, transept.eave - 0.12),
        at(over, mid, transept.ridge + 0.05),
        at(0, mid, transept.ridge + 0.05),
        up,
        slate,
      );
      // Stone along the edge of the gable.
      const lo = at(o + s * 0.02, d, transept.eave - 0.1);
      const hi = at(o + s * 0.02, mid, transept.ridge + 0.1);
      pipe(b, lo, hi, 0.1, dressed);
    }
    pinnacle(o - s * 0.1, mid, transept.ridge, 0.42, 0.5, 1.5);
    // Its windows: one toward the street, one in the end.
    const w = transept.window;
    const streetward: Face = {
      at: (c, y, p) => at(c, transept.from - p, y),
      out: front,
    };
    lancet(
      streetward,
      s * (n + (transept.out - n) / 2),
      w.sill,
      w.half,
      w.tall,
      false,
    );
    const end: Face = {at: (c, y, p) => at(o + s * p, c, y), out: side};
    lancet(end, mid, w.sill, w.half * 0.8, w.tall, false);
    // The nave's.
    const flank: Face = {at: (c, y, p) => at(s * (n + p), c, y), out: side};
    for (const d of nave.windows.at) {
      lancet(
        flank,
        d,
        nave.windows.sill,
        nave.windows.half,
        nave.windows.tall,
        false,
      );
    }
    // Gutters and downpipes.
    pipe(
      b,
      at(s * (n + 0.16), gable.deep, nave.eave - 0.1),
      at(s * (n + 0.16), transept.from, nave.eave - 0.1),
      0.07,
      iron,
    );
    for (const d of nave.pipes) {
      pipe(
        b,
        at(s * (n + 0.1), d, 0),
        at(s * (n + 0.1), d, nave.eave - 0.1),
        0.055,
        iron,
      );
    }

    // ---- the porch on this side ---------------------------------------------
    const pu = s * (n + porch.wide / 2);
    const pd = porch.from + porch.long / 2;
    box(pu, pd, deep, porch.wide, porch.long, porch.tall - deep, render);
    box(
      pu,
      pd,
      porch.tall - 0.42,
      porch.wide + 0.12,
      porch.long + 0.12,
      0.42,
      dressed,
    );
    box(pu, pd, porch.tall, porch.wide + 0.3, porch.long + 0.3, 0.13, slate);
    const pf: Face = {at: (c, y, p) => at(c, porch.from - p, y), out: front};
    pointed(pf, pu, 0.02, porch.door.half, porch.door.tall, 0.03, door);
    pointed(
      pf,
      pu,
      0,
      porch.door.half,
      porch.door.tall,
      0.12,
      new Paint(0xf0efea, LAYER.render),
      0.24,
    );
    const ps: Face = {
      at: (c, y, p) => at(s * (n + porch.wide + p), c, y),
      out: side,
    };
    for (const e of [-0.8, 0.8]) {
      lancet(ps, pd + e, 1.1, 0.2, 1.9, false);
    }
  }
  // The nave's roof.
  for (const s of [-1, 1]) {
    b.quad(
      at(s * (n + 0.2), gable.deep - 0.1, nave.eave - 0.08),
      at(s * (n + 0.2), transept.to, nave.eave - 0.08),
      at(0, transept.to, nave.ridge),
      at(0, gable.deep - 0.1, nave.ridge),
      (s > 0 ? right : left).clone().setY(1.7),
      slate,
    );
  }
  pipe(
    b,
    at(0, gable.deep, nave.ridge),
    at(0, transept.to, nave.ridge),
    0.09,
    new THREE.Color(F.ridge),
  );

  // ---- the chancel ------------------------------------------------------------
  const C = F.chancel;
  const top = at(C.peak[0], C.peak[1], C.ridge);
  for (let k = 0; k + 1 < C.ring.length; k++) {
    const [u0, d0] = C.ring[k];
    const [u1, d1] = C.ring[k + 1];
    const m = at((u0 + u1) / 2, (d0 + d1) / 2, 0).sub(
      at(C.peak[0], C.peak[1], 0),
    );
    const p = at(u1, d1, 0)
      .sub(at(u0, d0, 0))
      .normalize();
    const out = new THREE.Vector3(-p.z, 0, p.x);
    if (out.dot(m) < 0) {
      out.negate();
    }
    wall(u0, d0, u1, d1, deep, C.eave, out, render);
    const lip = out.clone().multiplyScalar(0.25);
    b.tri(
      at(u0, d0, C.eave - 0.05).add(lip),
      at(u1, d1, C.eave - 0.05).add(lip),
      top,
      out.clone().setY(1.2),
      slate,
    );
  }

  // ---- the front ----------------------------------------------------------------
  const G = gable;
  const fd = G.deep;
  // Coursed blocks, up to the slopes of the gable and the flat in the middle.
  const outline: Array<[number, number]> = [
    [-n, G.shoulder],
    [-G.flat, G.top],
    [G.flat, G.top],
    [n, G.shoulder],
  ];
  for (let k = 0; k + 1 < outline.length; k++) {
    const [u0, y0] = outline[k];
    const [u1, y1] = outline[k + 1];
    for (const [d, out] of [
      [0, front],
      [fd, back],
    ] as const) {
      b.quad(
        at(u0, d, deep),
        at(u1, d, deep),
        at(u1, d, y1),
        at(u0, d, y0),
        out,
        ashlar,
      );
    }
    // The coping.
    const lift = 0.2;
    b.quad(
      at(u0, -0.16, y0 + lift),
      at(u1, -0.16, y1 + lift),
      at(u1, fd + 0.1, y1 + lift),
      at(u0, fd + 0.1, y0 + lift),
      UP,
      dressed,
    );
    b.quad(
      at(u0, -0.16, y0 - 0.12),
      at(u1, -0.16, y1 - 0.12),
      at(u1, -0.16, y1 + lift),
      at(u0, -0.16, y0 + lift),
      front,
      dressed,
    );
    b.quad(
      at(u0, -0.16, y0 - 0.12),
      at(u1, -0.16, y1 - 0.12),
      at(u1, 0, y1 - 0.12),
      at(u0, 0, y0 - 0.12),
      {x: 0, y: -1, z: 0},
      dressed,
    );
  }
  const face: Face = {at: (c, y, p) => at(c, -p, y), out: front};
  box(0, -0.06, deep, n * 2 + 0.3, 0.3, 0.75 - deep, ashlar);
  box(0, -0.03, G.course, n * 2 - 1.6, 0.22, 0.16, dressed);
  for (const [u, tall] of G.lancets) {
    lancet(face, u, G.course + 0.35, G.lancetHalf, tall, true);
  }
  const D = G.door;
  const fan = D.tall - D.leaf;
  glaze(b, "pointed", face, 0, 0.02, D.half, D.tall, 0.02);
  box(0, -0.02, 0.02, D.half * 2, 0.1, D.leaf, door);
  box(0, -0.05, D.leaf, D.half * 2, 0.12, 0.12, dressed);
  box(0, -0.075, 0.05, 0.03, 0.02, D.leaf - 0.05, iron);
  for (const y of [0.5, 1.1, 1.7].map(t => D.leaf + fan * t * 0.33)) {
    box(0, -0.03, y, D.half * 1.1, 0.02, 0.025, lead);
  }
  pointed(face, 0, 0, D.half, D.tall, 0.14, dressed, 0.26);
  pointed(
    face,
    0,
    D.leaf - 0.3,
    D.half + 0.28,
    D.tall - D.leaf + 0.72,
    0.22,
    dressed,
    0.12,
  );

  // A square pier up each corner, with a pinnacle; and the tall one over the
  // middle, with the cross.
  for (const s of [-1, 1]) {
    const u = s * (n - G.pier / 2 + 0.12);
    const d = fd / 2 - 0.05;
    box(u, d, deep, G.pier, fd + 0.3, G.shoulder + 0.45 - deep, ashlar);
    box(u, d, G.shoulder + 0.45, G.pier + 0.2, fd + 0.45, 0.18, dressed);
    pinnacle(u, d, G.shoulder + 0.63, 0.72, 1.45, 2.3);
  }
  box(0, fd / 2 - 0.05, G.top - 1.1, 1.35, fd + 0.34, 1.75, ashlar);
  box(0, fd / 2 - 0.05, G.top + 0.65, 1.55, fd + 0.5, 0.16, dressed);
  pinnacle(0, fd / 2 - 0.05, G.top + 0.81, 0.98, 1.5, 2.6);
  const peak = G.top + 0.81 + 1.5 + 2.6;
  box(0, fd / 2 - 0.05, peak - 0.1, 0.06, 0.06, 0.95, iron);
  box(0, fd / 2 - 0.05, peak + 0.5, 0.5, 0.06, 0.06, iron);

  /** A shaft with a little gable on each face, and a spire on it. */
  function pinnacle(
    u: number,
    d: number,
    y: number,
    wide: number,
    shaft: number,
    spire: number,
  ): void {
    box(u, d, y - 0.05, wide, wide, shaft + 0.05, dressed);
    const w = wide / 2;
    const dark = new THREE.Color(F.recess);
    for (const [du, dd, out] of [
      [1, 0, right],
      [-1, 0, left],
      [0, 1, back],
      [0, -1, front],
    ] as const) {
      const p = (across: number, up: number, proud: number): THREE.Vector3 =>
        at(
          u + du * (w + proud) + dd * across,
          d + dd * (w + proud) + du * across,
          y + up,
        );
      b.tri(
        p(-w * 1.15, shaft - 0.05, 0.05),
        p(w * 1.15, shaft - 0.05, 0.05),
        p(0, shaft + wide * 0.75, 0.05),
        out,
        dressed,
      );
      // The slot in each face.
      b.quad(
        p(-w * 0.35, shaft * 0.15, 0.012),
        p(w * 0.35, shaft * 0.15, 0.012),
        p(w * 0.35, shaft * 0.75, 0.012),
        p(-w * 0.35, shaft * 0.75, 0.012),
        out,
        dark,
      );
      b.tri(
        p(-w * 0.35, shaft * 0.75, 0.012),
        p(w * 0.35, shaft * 0.75, 0.012),
        p(0, shaft * 0.95, 0.012),
        out,
        dark,
      );
      const tip = at(u, d, y + shaft + spire);
      b.tri(
        p(-w * 0.86, shaft, -w * 0.14),
        p(w * 0.86, shaft, -w * 0.14),
        tip,
        out.clone().setY(0.25),
        dressed,
      );
    }
    box(
      u,
      d,
      y + shaft + spire * 0.86,
      wide * 0.3,
      wide * 0.3,
      wide * 0.16,
      dressed,
    );
  }

  // ---- in front -------------------------------------------------------------------
  const lie = (x: number, z: number): number => streets.top(x, z);
  const setts = new Paint(F.apron.color, LAYER.setts);
  const A = F.apron;
  const on = (u: number, d: number, up: number): THREE.Vector3 => {
    const p = at(u, d, 0);
    p.y = Math.max(lie(p.x, p.z), foot - 0.3) + up;
    return p;
  };
  const cols = 16;
  for (let k = 0; k < cols; k++) {
    for (let j = 0; j < 4; j++) {
      const u0 = -A.half + (2 * A.half * k) / cols;
      const u1 = -A.half + (2 * A.half * (k + 1)) / cols;
      const d0 = -(A.deep * j) / 4;
      const d1 = -(A.deep * (j + 1)) / 4;
      b.quad(
        on(u0, d0, 0.06),
        on(u1, d0, 0.06),
        on(u1, d1, 0.06),
        on(u0, d1, 0.06),
        UP,
        setts,
      );
    }
    const u0 = -A.half + (2 * A.half * k) / cols;
    const u1 = -A.half + (2 * A.half * (k + 1)) / cols;
    b.quad(
      on(u0, -A.deep, 0.08),
      on(u1, -A.deep, 0.08),
      on(u1, -A.deep - 0.16, 0.08),
      on(u0, -A.deep - 0.16, 0.08),
      UP,
      new THREE.Color(0xe9e8e2),
    );
  }

  const white = new Paint(F.white, LAYER.render);
  const start = at(n + porch.wide, porch.from + 0.5, 0);
  wallAlong(
    b,
    [[start.x, start.z], ...F.whiteWall],
    lie,
    1.5,
    0.25,
    white,
    new Paint(0xc8c6bf, LAYER.concrete),
  );
  wallAlong(
    b,
    F.gardenWall,
    lie,
    1.9,
    0.35,
    new Paint(F.cement, LAYER.pebbledash),
    new Paint(0xa5a196, LAYER.concrete),
  );
  bell(b, F.bell[0], F.bell[1], lie(...F.bell));
  grotto(b, streets);

  // Trunks, with the stubs the shoots grow from.
  const bark = new Paint(F.limes.bark, LAYER.bark);
  const random = rng(611);
  for (const [x, z] of limes(streets)) {
    const y = lie(x, z);
    const {trunk} = F.limes;
    drum(b, x, y - 0.3, z, 0.27, 0.2, trunk + 0.3, 9, bark);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + random();
      const from = new THREE.Vector3(x, y + trunk - 0.35, z);
      const to = new THREE.Vector3(
        x + Math.cos(a) * 0.6,
        y + trunk + 0.4 + random() * 0.5,
        z + Math.sin(a) * 0.6,
      );
      pipe(b, from, to, 0.09, bark);
    }
  }
  return b.tiles(townMaterial(), {cell: 60});
}

/** The bell, in a frame of green iron on four splayed legs, with its wheel. */
function bell(b: MeshBuilder, x: number, z: number, y: number): void {
  const green = new THREE.Color(FRIARY.green);
  const bronze = new THREE.Color(0x8d918e);
  const p = (u: number, up: number, w: number): THREE.Vector3 =>
    new THREE.Vector3(x + u, y + up, z + w);
  b.box(
    x,
    y - 0.3,
    z,
    1,
    0,
    2.6,
    2.6,
    0.45,
    new Paint(0xb1ada2, LAYER.concrete),
  );
  const high = 2.9;
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      pipe(
        b,
        p(s * 1.05, 0.1, t * 1.05),
        p(s * 0.7, high, t * 0.6),
        0.055,
        green,
      );
    }
    pipe(b, p(s * 0.7, high, -0.6), p(s * 0.7, high, 0.6), 0.055, green);
    pipe(b, p(-0.7, high, s * 0.6), p(0.7, high, s * 0.6), 0.055, green);
    pipe(b, p(-0.88, 1.5, s * 0.83), p(0.88, 1.5, s * 0.83), 0.035, green);
    pipe(b, p(s * 0.88, 1.5, -0.83), p(s * 0.88, 1.5, 0.83), 0.035, green);
    // The two cheeks that carry the axle.
    pipe(b, p(s * 0.7, high, -0.5), p(s * 0.7, high + 1.05, 0), 0.045, green);
    pipe(b, p(s * 0.7, high, 0.5), p(s * 0.7, high + 1.05, 0), 0.045, green);
  }
  pipe(b, p(-0.85, high + 1.05, 0), p(0.95, high + 1.05, 0), 0.05, green);
  // The bell: a wide lip, a waist and a shoulder.
  const rows: Array<[number, number]> = [
    [0.52, 0],
    [0.42, 0.12],
    [0.33, 0.4],
    [0.29, 0.62],
    [0.17, 0.76],
    [0, 0.8],
  ];
  for (let k = 0; k + 1 < rows.length; k++) {
    for (let s = 0; s < 16; s++) {
      const q = (row: number, n: number): THREE.Vector3 => {
        const a = (n / 16) * Math.PI * 2;
        const r = rows[row][0];
        return p(Math.cos(a) * r, high + 0.18 + rows[row][1], Math.sin(a) * r);
      };
      const a = ((s + 0.5) / 16) * Math.PI * 2;
      b.quad(
        q(k, s),
        q(k, s + 1),
        q(k + 1, s + 1),
        q(k + 1, s),
        {x: Math.cos(a), y: 0.25, z: Math.sin(a)},
        bronze,
      );
    }
  }
  // Its wheel, for the rope.
  for (let s = 0; s < 20; s++) {
    const q = (n: number): THREE.Vector3 => {
      const a = (n / 20) * Math.PI * 2;
      return p(0.88, high + 1.05 + Math.sin(a) * 0.72, Math.cos(a) * 0.72);
    };
    pipe(b, q(s), q(s + 1), 0.03, green);
    if (s % 5 === 0) {
      pipe(b, p(0.88, high + 1.05, 0), q(s), 0.02, green);
    }
  }
}

/** A lump of rough rock: a ball knocked about, with flat faces. */
function boulder(
  b: MeshBuilder,
  at: THREE.Vector3,
  size: number,
  random: () => number,
  color: THREE.Color,
): void {
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const p = ball.getAttribute("position");
  const phase = [random() * 6, random() * 6, random() * 6];
  const squash = 0.65 + random() * 0.3;
  const spot = (i: number): THREE.Vector3 => {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const knock =
      1 +
      0.2 * Math.sin(v.x * 3.1 + phase[0]) +
      0.17 * Math.sin(v.y * 4.3 + phase[1]) +
      0.17 * Math.sin(v.z * 3.7 + phase[2]);
    v.multiplyScalar(size * knock);
    v.y *= squash;
    return v;
  };
  for (let i = 0; i < p.count; i += 3) {
    const [q, r, s] = [spot(i), spot(i + 1), spot(i + 2)];
    const n = r.clone().sub(q).cross(s.clone().sub(q)).normalize();
    b.tri(q.add(at), r.add(at), s.add(at), n, color);
  }
  ball.dispose();
}

/** The grotto across from the door: a horseshoe of rough rock, Our Lady in a
 *  gap high up in it, and railings along the edge of the forecourt. */
function grotto(b: MeshBuilder, streets: Streets): void {
  const G = FRIARY.grotto;
  const [cx, cz] = G.at;
  const y = streets.top(cx, cz);
  const random = rng(1954);
  const rock = new THREE.Color(G.rock);
  // Facing the church.
  const len = Math.hypot(G.faces[0], G.faces[1]);
  const fx = G.faces[0] / len;
  const fz = G.faces[1] / len;
  for (let k = 0; k < G.stones; k++) {
    const t = k / G.stones;
    const a = (random() - 0.5) * Math.PI * 1.35;
    const up = Math.pow(random(), 0.8);
    const r = G.wide * (1 - up * 0.35) * (0.75 + random() * 0.3);
    // Round the back of it, open toward the front.
    const dx = -fx * Math.cos(a) - fz * Math.sin(a);
    const dz = -fz * Math.cos(a) + fx * Math.sin(a);
    const size = 0.5 + random() * 0.65;
    boulder(
      b,
      new THREE.Vector3(
        cx + dx * r,
        y - 0.1 + up * (G.tall - 0.3),
        cz + dz * r,
      ),
      size * 0.72,
      random,
      new Paint(
        rock.clone().multiplyScalar(0.7 + ((t * 7) % 1) * 0.5),
        LAYER.concrete,
      ),
    );
  }
  // Packed behind, so that it is not see-through.
  drum(
    b,
    cx - fx * 1.2,
    y - 0.5,
    cz - fz * 1.2,
    G.wide * 0.85,
    G.wide * 0.45,
    G.tall * 0.82,
    10,
    new Paint(rock.clone().multiplyScalar(0.7), LAYER.concrete),
  );
  // The statue: a white robe, a blue sash, a bowed head.
  const sx = cx + fx * 0.25;
  const sz = cz + fz * 0.25;
  const sy = y + G.tall * 0.55;
  const robe = new THREE.Color(0xf2f1ec);
  drum(
    b,
    sx,
    y - 0.3,
    sz,
    0.75,
    0.5,
    G.tall * 0.55 + 0.3,
    9,
    new Paint(rock, LAYER.concrete),
  );
  drum(b, sx, sy, sz, 0.21, 0.13, 0.95, 12, robe);
  drum(b, sx, sy + 0.95, sz, 0.17, 0.08, 0.16, 12, robe);
  drum(b, sx, sy + 1.08, sz, 0.085, 0.07, 0.2, 10, robe);
  b.box(
    sx + fx * 0.15,
    sy + 0.25,
    sz + fz * 0.15,
    -fz,
    fx,
    0.07,
    0.05,
    0.5,
    new THREE.Color(0x4d86c6),
  );
  wallAlong(
    b,
    G.rails,
    streets.top,
    0.4,
    0.35,
    new Paint(0xa29a88, LAYER.stone),
    null,
  );
  railing(b, G.rails, (x, z) => streets.top(x, z) + 0.4, "pipe", 0.85);
}
