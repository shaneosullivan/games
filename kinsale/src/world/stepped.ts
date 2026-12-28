import * as THREE from "three";
import {STEPPED} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {fit, tiled} from "./facades";

// The houses of Ardbrack Heights, over the Scilly Walk.
//
// They are nothing like a box with a lid. Each is a pair of tall side walls
// with everything slung between them: a ridge well back up the hill, one long
// roof coming down from it toward the water, and under its edge a balcony to
// every floor. The walls stand proud of the slates all the way up, which is
// what makes the row look like a set of saw teeth from the harbour. The one
// big block has the same shape with the roof carried on down over nearly all
// of its floors, and the windows let into the slope.

interface P {
  x: number;
  z: number;
}

export interface SteppedLook {
  wall: THREE.Color;
  roof: THREE.Color;
  panel: THREE.Color;
  floors: number;
  block: boolean;
}

const FRAME = new THREE.Color(0x2b2622);
const WHITE = new THREE.Color(1, 1, 1);
const RAIL = new THREE.Color(0xe9e9e4);
const KERB = new THREE.Color(0x3a3d40);

/**
 * Builds one. `p` to `q` is the wall that looks at the water, `out` the way
 * it looks, and `clear` says whether there is nothing against a side wall
 * there, so that it may have windows. Returns the height of its ridge.
 */
export function steppedHouse(
  b: MeshBuilder,
  p: P,
  q: P,
  out: P,
  deep: number,
  foot: number,
  floor: number,
  look: SteppedLook,
  clear: (x: number, z: number) => boolean,
): number {
  const wide = Math.hypot(q.x - p.x, q.z - p.z);
  const ux = (q.x - p.x) / wide;
  const uz = (q.z - p.z) / wide;
  const S = STEPPED;
  const slope = look.block ? S.slope.block : S.slope.house;
  /** Across the front, up, and back from it. */
  const at = (u: number, y: number, s: number): THREE.Vector3 =>
    new THREE.Vector3(p.x + ux * u - out.x * s, y, p.z + uz * u - out.z * s);
  const front = {x: out.x, y: 0, z: out.z};
  const side = (d: number): THREE.Vector3Like => ({x: ux * d, y: 0, z: uz * d});
  const wall = new Paint(look.wall, LAYER.render);
  const slates = new Paint(look.roof, LAYER.slate);
  const cap = new Paint(look.wall.clone().multiplyScalar(0.94), LAYER.concrete);
  const shade = new Paint(look.wall.clone().multiplyScalar(0.86), LAYER.render);

  const top = floor + (look.floors - 1) * S.storey;
  const crest = deep * S.crest;
  const start = top + S.shoulder;
  const ridge = start + slope * crest;
  const back = ridge - (deep - crest) * S.backSlope;
  /** Top of the side walls, this far back from the water. */
  const wallTop = (s: number): number =>
    s < crest ? start + slope * s : ridge - (s - crest) * S.backSlope;
  const roofAt = (s: number): number => wallTop(s) - S.proud;
  b.wall(floor, ridge, 0.5, 0.35);

  // ---- the two side walls --------------------------------------------------
  const t = S.thick;
  for (const [u, d] of [
    [0, -1],
    [t, 1],
    [wide - t, -1],
    [wide, 1],
  ]) {
    for (const [s0, s1] of [
      [0, crest],
      [crest, deep],
    ]) {
      b.quad(
        at(u, foot, s0),
        at(u, foot, s1),
        at(u, wallTop(s1), s1),
        at(u, wallTop(s0), s0),
        side(d),
        wall,
      );
    }
  }
  for (const u of [0, wide - t]) {
    b.quad(
      at(u, foot, 0),
      at(u + t, foot, 0),
      at(u + t, start, 0),
      at(u, start, 0),
      front,
      wall,
    );
    for (const [s0, s1, n] of [
      [0, crest, {x: out.x * slope, y: 1, z: out.z * slope}],
      [crest, deep, {x: -out.x * S.backSlope, y: 1, z: -out.z * S.backSlope}],
    ] as const) {
      b.quad(
        at(u, wallTop(s0), s0),
        at(u + t, wallTop(s0), s0),
        at(u + t, wallTop(s1), s1),
        at(u, wallTop(s1), s1),
        n,
        cap,
      );
    }
  }
  // Slits of window in a side wall with nothing against it.
  for (const [u, d] of [
    [0, -1],
    [wide, 1],
  ]) {
    const o = at(u + d * 0.8, 0, deep * 0.4);
    if (!clear(o.x, o.z)) {
      continue;
    }
    for (let f = Math.max(0, look.floors - 3); f <= look.floors; f++) {
      const y = floor + f * S.storey + 1;
      const s = deep * 0.42;
      const h = S.slit[1];
      if (y + h > roofAt(s) - 0.4) {
        continue;
      }
      const w = S.slit[0] / 2;
      glass(
        at(u + d * 0.03, y, s - w),
        at(u + d * 0.03, y, s + w),
        at(u + d * 0.03, y + h, s + w),
        at(u + d * 0.03, y + h, s - w),
        side(d),
        S.slit[0],
        h,
        0.02,
      );
    }
  }

  // ---- the roof ------------------------------------------------------------
  const facing = {x: out.x * slope, y: 1, z: out.z * slope};
  const long = Math.hypot(1, slope);
  const pitch = (u0: number, u1: number, s0: number): void => {
    b.quad(
      at(u0, roofAt(s0), s0),
      at(u1, roofAt(s0), s0),
      at(u1, roofAt(crest), crest),
      at(u0, roofAt(crest), crest),
      facing,
      slates,
      tiled(LAYER.slate, u0 / 3, ((crest - s0) * long) / 3),
      tiled(LAYER.slate, u1 / 3, ((crest - s0) * long) / 3),
      tiled(LAYER.slate, u1 / 3, 0),
      tiled(LAYER.slate, u0 / 3, 0),
    );
  };
  const inner = wide - t;
  // Where the roof stops, and the glass under its edge stands.
  const edge = S.balcony;
  if (look.block) {
    // Down to the balcony, except over the two ways out on to it.
    const [a0, a1, c0, c1] = S.recess.map(r => r * wide);
    const lip = 0.12;
    pitch(t, a0, lip);
    pitch(a1, c0, lip);
    pitch(c1, inner, lip);
    pitch(a0, a1, S.recessBack);
    pitch(c0, c1, S.recessBack);
    for (const [u0, u1] of [
      [a0, a1],
      [c0, c1],
    ]) {
      glazing(u0, u1, top, S.recessBack, roofAt(S.recessBack) - top - 0.15);
      for (const [u, d] of [
        [u0, 1],
        [u1, -1],
      ]) {
        b.quad(
          at(u, top, lip),
          at(u, top, S.recessBack),
          at(u, roofAt(S.recessBack), S.recessBack),
          at(u, roofAt(lip), lip),
          side(d),
          shade,
        );
      }
    }
    for (const [share, width, up, tall] of S.lights) {
      skylight(share * wide, width, start + up, tall);
    }
  } else {
    pitch(t, inner, edge);
    b.quad(
      at(t, roofAt(edge) - 0.16, edge),
      at(inner, roofAt(edge) - 0.16, edge),
      at(inner, roofAt(edge), edge),
      at(t, roofAt(edge), edge),
      front,
      FRAME,
    );
    for (const share of [0.32, 0.68]) {
      skylight(share * wide, 0.9, start + slope * crest * 0.55, 1);
    }
  }
  b.quad(
    at(t, roofAt(crest), crest),
    at(inner, roofAt(crest), crest),
    at(inner, roofAt(deep), deep),
    at(t, roofAt(deep), deep),
    {x: -out.x * S.backSlope, y: 1, z: -out.z * S.backSlope},
    slates,
  );
  const behind = {x: -out.x, y: 0, z: -out.z};
  b.quad(
    at(0, foot, deep),
    at(wide, foot, deep),
    at(wide, back, deep),
    at(0, back, deep),
    behind,
    wall,
  );
  for (const share of [0.25, 0.7]) {
    for (let y = back - 1.7; y > floor + S.storey; y -= S.storey) {
      const u = share * wide;
      glass(
        at(u - 0.5, y, deep + 0.03),
        at(u + 0.5, y, deep + 0.03),
        at(u + 0.5, y + 1.1, deep + 0.03),
        at(u - 0.5, y + 1.1, deep + 0.03),
        behind,
        1,
        1.1,
        0.02,
      );
    }
  }
  if (look.block) {
    for (const share of [0.6, 0.76]) {
      const m = at(wide * share, 0, crest + 0.7);
      b.box(m.x, ridge - 1.4, m.z, ux, uz, 1.9, 1, 2.3, cap);
    }
  }

  // ---- the floors, and a balcony to each -----------------------------------
  b.quad(
    at(t, foot, 0.03),
    at(inner, foot, 0.03),
    at(inner, floor, 0.03),
    at(t, floor, 0.03),
    front,
    wall,
  );
  for (let f = 0; f < look.floors; f++) {
    const y = floor + f * S.storey;
    if (!look.block || f < look.floors - 1) {
      const head = f === look.floors - 1 ? roofAt(edge) - 0.16 : y + S.storey;
      glazing(t, inner, y, edge, head - y - 0.15);
    }
    // The floor of it, and its underside for whoever is below.
    for (const [h, up] of [
      [0, 1],
      [-0.2, -1],
    ]) {
      b.quad(
        at(t, y + h, 0),
        at(inner, y + h, 0),
        at(inner, y + h, edge),
        at(t, y + h, edge),
        {x: 0, y: up, z: 0},
        cap,
      );
    }
    if (f === 0) {
      continue;
    }
    const y1 = y + S.panel;
    b.quad(
      at(t, y - 0.24, -0.02),
      at(inner, y - 0.24, -0.02),
      at(inner, y1, -0.02),
      at(t, y1, -0.02),
      front,
      look.panel,
    );
    b.quad(
      at(t, y, 0.1),
      at(inner, y, 0.1),
      at(inner, y1, 0.1),
      at(t, y1, 0.1),
      behind,
      shade,
    );
    const m = at(wide / 2, 0, 0.04);
    b.box(m.x, y1, m.z, ux, uz, inner - t, 0.14, 0.05, RAIL);
    if (look.block) {
      // The wall between one half's balcony and the other's.
      const c = at(wide / 2, 0, edge / 2);
      b.box(c.x, y - S.storey, c.z, ux, uz, 0.3, edge, S.storey + 1, wall);
    }
  }
  return ridge;

  /** Glass in a dark frame, standing `lift` clear of whatever is behind. */
  function glass(
    a: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    e: THREE.Vector3,
    n: THREE.Vector3Like,
    w: number,
    h: number,
    lift: number,
  ): void {
    const len = Math.hypot(n.x, n.y, n.z);
    b.quad(a, c, d, e, n, FRAME);
    const mid = a.clone().add(d).multiplyScalar(0.5);
    const move = (v: THREE.Vector3): THREE.Vector3 =>
      v
        .clone()
        .lerp(mid, 0.12 / Math.max(w, h))
        .add(new THREE.Vector3(n.x, n.y, n.z).multiplyScalar(lift / len));
    b.pane(w, h, (Math.abs(a.x * 7.3 + a.y * 3.1) % 1) * 0.9, () =>
      b.quad(
        move(a),
        move(c),
        move(d),
        move(e),
        n,
        WHITE,
        fit(LAYER.glass, 0, 1),
        fit(LAYER.glass, 1, 1),
        fit(LAYER.glass, 1, 0),
        fit(LAYER.glass, 0, 0),
      ),
    );
  }

  /** The back of a balcony: a strip of wall with glass doors across it. */
  function glazing(
    u0: number,
    u1: number,
    y: number,
    s: number,
    tall: number,
  ): void {
    b.quad(
      at(u0, y, s),
      at(u1, y, s),
      at(u1, y + tall + 0.2, s),
      at(u0, y + tall + 0.2, s),
      front,
      shade,
    );
    const from = u0 + 0.2;
    const to = u1 - 0.2;
    const panes = Math.max(1, Math.round((to - from) / S.pane));
    const w = (to - from) / panes;
    for (let k = 0; k < panes; k++) {
      glass(
        at(from + w * k, y + 0.08, s - 0.03),
        at(from + w * (k + 1), y + 0.08, s - 0.03),
        at(from + w * (k + 1), y + tall, s - 0.03),
        at(from + w * k, y + tall, s - 0.03),
        front,
        w,
        tall,
        0.02,
      );
    }
  }

  /** A window lying in the slope, its foot at a given height. */
  function skylight(u: number, w: number, y: number, tall: number): void {
    const s0 = (y - start) / slope;
    const s1 = s0 + tall / long;
    const lift = 0.1;
    const spot = (du: number, s: number): THREE.Vector3 =>
      at(u + du * (w / 2), roofAt(s) + lift, s);
    b.quad(
      at(u - w / 2, roofAt(s0), s0),
      at(u + w / 2, roofAt(s0), s0),
      spot(1, s0),
      spot(-1, s0),
      front,
      KERB,
    );
    glass(
      spot(-1, s0),
      spot(1, s0),
      spot(1, s1),
      spot(-1, s1),
      facing,
      w,
      tall,
      0.02,
    );
  }
}
