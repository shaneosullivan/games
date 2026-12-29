import * as THREE from "three";
import {FIELD} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Buildings} from "./buildings";
import {decks} from "./decks";
import {MapData, heightAt} from "./mapData";
import {stems} from "./stems";

// The grounds of the two schools: the running track round its pitch, the
// basketball courts, and the one roof in the town like no other, Scoil Naomh
// Eltin's, whose two slopes pass each other with a strip of coloured glass
// between.

/** Metres each coat stands above the one below: enough that they do not
 *  flicker through each other from across the harbour. */
const COAT = 0.05;
const POST = 0.12;

/** How high the field was levelled to. */
export interface FieldLevel {
  y: number;
}

/** How far outside the track somewhere is, the sprint straight's run-up
 *  included; less than nothing on it. */
function offTrack(x: number, z: number): number {
  const [ux, uz] = FIELD.along;
  const u = (x - FIELD.x) * ux + (z - FIELD.z) * uz;
  const v = (z - FIELD.z) * ux - (x - FIELD.x) * uz;
  const past = Math.max(0, Math.abs(u) - FIELD.straight);
  const oval = Math.hypot(past, v) - FIELD.outer;
  const inner = FIELD.outer - FIELD.lanes * FIELD.laneWidth;
  const end = -FIELD.straight - FIELD.outer - FIELD.chute / 2;
  const beyond = Math.max(end - u, u + FIELD.straight, 0);
  const beside = Math.max(inner - v, v - FIELD.outer, 0);
  return Math.min(oval, Math.hypot(beyond, beside) || -0.1);
}

/** Grading the roads round it cuts into its edge, by a metre and more on the
 *  low side, and leaves the track standing on nothing: so once that is done it
 *  is banked up again, as steeply as it takes to be clear of the roads. */
export function bankField(
  map: MapData,
  {y}: FieldLevel,
  beside: Uint8Array,
): void {
  const g = map.ground;
  const [from, to] = FIELD.bank;
  for (let j = 0; j < g.height; j++) {
    for (let i = 0; i < g.width; i++) {
      const n = j * g.width + i;
      const d = offTrack(g.x0 + i * g.cell, g.z0 + j * g.cell);
      if (d < to && !(beside[n] && d > from)) {
        const keep = THREE.MathUtils.smoothstep(d, from, to);
        g.h[n] = y + (g.h[n] - y) * keep;
      }
    }
  }
}

/** The field was dug level into a sloping site. Done before anything is laid
 *  on the ground, so that roads and walls round it meet the banks. */
export function levelField(map: MapData): FieldLevel {
  const g = map.ground;
  const [ux, uz] = FIELD.along;
  const far = (x: number, z: number): number => {
    const u = (x - FIELD.x) * ux + (z - FIELD.z) * uz;
    const v = (z - FIELD.z) * ux - (x - FIELD.x) * uz;
    const past = Math.max(0, Math.abs(u) - FIELD.straight);
    return Math.hypot(past, v) - FIELD.outer;
  };
  let sum = 0;
  let count = 0;
  const near: Array<[number, number]> = [];
  for (let j = 0; j < g.height; j++) {
    for (let i = 0; i < g.width; i++) {
      const d = far(g.x0 + i * g.cell, g.z0 + j * g.cell);
      if (d < 0) {
        sum += g.h[j * g.width + i];
        count++;
      }
      if (d < FIELD.apron * 2) {
        near.push([j * g.width + i, d]);
      }
    }
  }
  const y = sum / Math.max(1, count);
  for (const [n, d] of near) {
    const keep = THREE.MathUtils.smoothstep(d, FIELD.apron, FIELD.apron * 2);
    g.h[n] = y + (g.h[n] - y) * keep;
  }
  return {y};
}

/** The outline of all that is laid at the field, for the ground under it to
 *  be painted as bare: the oval, and the run-up to the sprint. */
export function trackShape(): Array<Array<[number, number]>> {
  const [ux, uz] = FIELD.along;
  const at = (u: number, v: number): [number, number] => [
    FIELD.x + ux * u - uz * v,
    FIELD.z + uz * u + ux * v,
  ];
  const {straight, outer, chute, lanes, laneWidth} = FIELD;
  // Out from under the edge a little, or blades by it would lean in over it.
  const r = outer + 0.25;
  const oval = Array.from({length: 48}, (_, k) => {
    const a = ((k + 0.5) / 48) * Math.PI * 2;
    const c = Math.cos(a);
    return at(Math.sign(c) * straight + c * r, Math.sin(a) * r);
  });
  const inner = outer - lanes * laneWidth - 0.25;
  const end = -straight - outer - chute / 2 - 0.25;
  return [
    oval,
    [at(end, inner), at(-straight, inner), at(-straight, r), at(end, r)],
  ];
}

/** Whether somewhere is on the lanes of the track, or the end of the sprint
 *  straight that runs on past the bend. */
export function onTrack(x: number, z: number): boolean {
  const [ux, uz] = FIELD.along;
  const u = (x - FIELD.x) * ux + (z - FIELD.z) * uz;
  const v = (z - FIELD.z) * ux - (x - FIELD.x) * uz;
  const inner = FIELD.outer - FIELD.lanes * FIELD.laneWidth;
  if (u < -FIELD.straight && v > inner && v < FIELD.outer) {
    return u > -FIELD.straight - FIELD.outer - FIELD.chute / 2;
  }
  const past = Math.max(0, Math.abs(u) - FIELD.straight);
  const r = Math.sqrt(past * past + v * v);
  return r > inner && r < FIELD.outer;
}

export function buildSports(map: MapData, level: FieldLevel): THREE.Group {
  const b = new MeshBuilder();
  b.bare(0.25);
  const [ux, uz] = FIELD.along;
  const white = new THREE.Color(FIELD.line);
  const steel = new THREE.Color(0xc9cdce);
  /** A spot on the field: along it, across it, and coats up. */
  const at = (u: number, v: number, up: number): THREE.Vector3 =>
    new THREE.Vector3(
      FIELD.x + ux * u - uz * v,
      level.y + up,
      FIELD.z + uz * u + ux * v,
    );
  const slab = (
    pts: Array<[number, number]>,
    up: number,
    color: THREE.Color,
  ): void => {
    const flat = pts.map(p => new THREE.Vector2(...p));
    for (const f of THREE.ShapeUtils.triangulateShape(flat, [])) {
      b.tri(
        at(...pts[f[0]], up),
        at(...pts[f[1]], up),
        at(...pts[f[2]], up),
        UP,
        color,
      );
    }
  };
  /** A painted line through some spots, joined up. */
  const line = (
    pts: Array<[number, number]>,
    up = COAT * 3,
    width = POST,
  ): void => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [u0, v0] = pts[k];
      const [u1, v1] = pts[k + 1];
      const len = Math.hypot(u1 - u0, v1 - v0) || 1;
      const du = (-(v1 - v0) / len) * (width / 2);
      const dv = ((u1 - u0) / len) * (width / 2);
      b.quad(
        at(u0 - du, v0 - dv, up),
        at(u1 - du, v1 - dv, up),
        at(u1 + du, v1 + dv, up),
        at(u0 + du, v0 + dv, up),
        UP,
        white,
      );
    }
  };
  const arc = (
    cu: number,
    cv: number,
    r: number,
    from: number,
    to: number,
    steps = 32,
  ): Array<[number, number]> =>
    Array.from({length: steps + 1}, (_, k) => {
      const a = from + ((to - from) * k) / steps;
      return [cu + Math.cos(a) * r, cv + Math.sin(a) * r];
    });
  /** The shape of the track at some radius, all the way round. */
  const oval = (r: number): Array<[number, number]> => [
    ...arc(FIELD.straight, 0, r, -Math.PI / 2, Math.PI / 2, 40),
    ...arc(-FIELD.straight, 0, r, Math.PI / 2, Math.PI * 1.5, 40),
  ];

  // ---- the track ----------------------------------------------------------
  const red = new Paint(FIELD.red, LAYER.concrete);
  const inner = FIELD.outer - FIELD.lanes * FIELD.laneWidth;
  // To be stood on as it is, and not as the ground under it is.
  const mat = (pts: Array<[number, number]>): void => {
    slab(pts, COAT, red);
    const flat = pts.map(p => new THREE.Vector2(...p));
    for (const f of THREE.ShapeUtils.triangulateShape(flat, [])) {
      decks.tri(
        at(...pts[f[0]], COAT),
        at(...pts[f[1]], COAT),
        at(...pts[f[2]], COAT),
      );
    }
  };
  mat(oval(FIELD.outer));
  // The sprint straight, along the south side, running on to the west.
  const end = -FIELD.straight - FIELD.outer - FIELD.chute / 2;
  mat([
    [end, inner],
    [-FIELD.straight, inner],
    [-FIELD.straight, FIELD.outer],
    [end, FIELD.outer],
  ]);
  // The end toward the hall is bare tarmac, for jumping and throwing.
  slab(
    [
      ...arc(FIELD.straight, 0, inner, -Math.PI / 2, Math.PI / 2, 40),
      [FIELD.straight, inner],
    ],
    COAT * 2,
    new Paint(FIELD.grey, LAYER.tarmac),
  );
  for (let lane = 0; lane <= FIELD.lanes; lane++) {
    const r = inner + lane * FIELD.laneWidth;
    const ring = oval(r - (lane === FIELD.lanes ? 0.06 : 0));
    line([...ring, ring[0]], COAT * 3, 0.07);
    line(
      [
        [end, r],
        [-FIELD.straight, r],
      ],
      COAT * 3,
      0.07,
    );
  }
  for (const u of [end + 1, -FIELD.straight, FIELD.straight]) {
    line([
      [u, inner],
      [u, FIELD.outer],
    ]);
  }

  // ---- the pitch ----------------------------------------------------------
  const [hu, hv] = FIELD.pitch;
  // Laid in rolls, one way and then the other, which is why it is striped.
  const rolls = 14;
  for (let k = 0; k < rolls; k++) {
    const u0 = -hu + (k * hu * 2) / rolls;
    const u1 = u0 + (hu * 2) / rolls;
    const turf = new Paint(FIELD.turf, LAYER.grass);
    turf.multiplyScalar(k % 2 ? 0.93 : 1.05);
    slab(
      [
        [u0, -hv],
        [u1, -hv],
        [u1, hv],
        [u0, hv],
      ],
      COAT * 2.5,
      turf,
    );
  }
  const u = hu - 2.4;
  const v = hv - 2;
  const paint = COAT * 3.6;
  const box = (from: number, to: number, half: number): void =>
    line(
      [
        [from, -half],
        [to, -half],
        [to, half],
        [from, half],
      ],
      paint,
    );
  line(
    [
      [-u, -v],
      [u, -v],
      [u, v],
      [-u, v],
      [-u, -v],
    ],
    paint,
  );
  line(
    [
      [0, -v],
      [0, v],
    ],
    paint,
  );
  line(arc(0, 0, 6.5, 0, Math.PI * 2, 48), paint);
  line(arc(0, 0, 0.14, 0, Math.PI * 2, 8), paint, 0.28);
  for (const s of [-1, 1]) {
    box(s * u, s * (u - 11), 13);
    box(s * u, s * (u - 4), 6);
    const spot = s * (u - 8);
    line(arc(spot, 0, 0.14, 0, Math.PI * 2, 8), paint, 0.28);
    const half = Math.acos(3 / 6);
    const mid = s > 0 ? Math.PI : 0;
    line(arc(spot, 0, 6, mid - half, mid + half, 16), paint);
    // Four small pitches lie across the big one.
    for (const cu of [-u / 2, u / 2]) {
      const mouth = s > 0 ? Math.PI : 0;
      line(arc(cu, s * v, 5, mouth, mouth + Math.PI, 24), paint);
    }
  }

  // ---- what stands round it -----------------------------------------------
  const post = (
    pu: number,
    pv: number,
    height: number,
    thick: number,
    color: THREE.Color,
    from = 0,
  ): void => {
    const p = at(pu, pv, from);
    b.box(p.x, p.y, p.z, ux, uz, thick, thick, height, color);
  };
  /** A rail between two spots at one height. */
  const rail = (
    [u0, v0]: readonly [number, number],
    [u1, v1]: readonly [number, number],
    up: number,
    thick: number,
    color: THREE.Color,
  ): void => {
    const p = at(u0, v0, up);
    const q = at(u1, v1, up);
    const len = p.distanceTo(q) || 1;
    b.box(
      (p.x + q.x) / 2,
      p.y,
      (p.z + q.z) / 2,
      (q.x - p.x) / len,
      (q.z - p.z) / len,
      len,
      thick,
      thick,
      color,
    );
  };
  const goal = (
    cu: number,
    cv: number,
    du: number,
    dv: number,
    width: number,
    height: number,
  ): void => {
    // (du, dv) is the way out of the pitch: the net hangs behind.
    const half = width / 2;
    const ends = [-half, half].map(
      s => [cu + dv * s, cv + du * s] as [number, number],
    );
    for (const e of ends) {
      const back: [number, number] = [e[0] + du * 1.6, e[1] + dv * 1.6];
      post(e[0], e[1], height, POST, white, COAT * 2);
      post(back[0], back[1], height * 0.7, 0.06, white, COAT * 2);
      rail(e, back, 0.2, 0.06, white);
    }
    rail(ends[0], ends[1], height + 0.05, POST, white);
    // Cord by cord: a net is mostly holes.
    for (let k = 1; k < 5; k++) {
      const out = 1.6;
      const [a, c] = ends.map(
        e => [e[0] + du * out, e[1] + dv * out] as [number, number],
      );
      rail(a, c, (height * 0.7 * k) / 4, 0.025, white);
    }
  };
  for (const s of [-1, 1]) {
    goal(s * u, 0, s, 0, 7.3, 2.44);
    for (const cu of [-u / 2, u / 2]) {
      goal(cu, s * v, 0, s, 3.6, 1.9);
    }
    // A tall fence behind each goal to stop the ball.
    const fu = s * (hu + 0.6);
    const green = new THREE.Color(0x2f5a42);
    for (let k = -4; k <= 4; k++) {
      post(fu, (k * 20) / 4, FIELD.net, 0.09, green);
    }
    for (let k = 1; k <= 12; k++) {
      rail([fu, -20], [fu, 20], (FIELD.net * k) / 12, 0.03, green);
    }
    // Lamps on masts down both sides.
    for (const mu of [-hu + 6, hu - 6]) {
      const mv = s * (FIELD.outer + 1.6);
      post(mu, mv, FIELD.mast, 0.26, steel);
      const foot = at(mu, mv, 0);
      stems.add(foot.x, foot.z, 0.13, at(mu, mv, FIELD.mast).y);
      rail([mu - 1.6, mv], [mu + 1.6, mv], FIELD.mast, 0.12, steel);
      for (const lamp of [-1.2, -0.4, 0.4, 1.2]) {
        const p = at(mu + lamp, mv - s * 0.25, FIELD.mast - 0.35);
        b.box(p.x, p.y, p.z, ux, uz, 0.6, 0.3, 0.45, steel, white);
      }
    }
  }
  // The rail runners are kept behind, all the way round.
  const fence = oval(FIELD.outer + 0.9);
  for (let k = 0; k < fence.length; k++) {
    const p = fence[k];
    const q = fence[(k + 1) % fence.length];
    // Left open where the sprint straight runs through it.
    if (p[1] > inner - 4 && p[0] < -FIELD.straight + 1) {
      continue;
    }
    post(p[0], p[1], 1.05, 0.07, steel);
    rail(p, q, 1.05, 0.06, steel);
    rail(p, q, 0.55, 0.04, steel);
  }

  courts(b, map);
  return b.tiles(townMaterial());
}

/** Basketball courts: middles, and the way they lie. */
const COURTS: ReadonlyArray<readonly [number, number]> = [
  [-436.3, 90],
  [-406.3, 91.8],
];
function courts(b: MeshBuilder, map: MapData): void {
  const white = new THREE.Color(FIELD.line);
  const dark = new THREE.Color(0x3a4046);
  const ux = 0.9983;
  const uz = 0.057;
  for (const [cx, cz] of COURTS) {
    const at = (u: number, v: number, up: number): THREE.Vector3 => {
      const x = cx + ux * u - uz * v;
      const z = cz + uz * u + ux * v;
      return new THREE.Vector3(x, heightAt(map.ground, x, z) + up, z);
    };
    const line = (pts: Array<[number, number]>): void => {
      for (let k = 0; k + 1 < pts.length; k++) {
        const [u0, v0] = pts[k];
        const [u1, v1] = pts[k + 1];
        const len = Math.hypot(u1 - u0, v1 - v0) || 1;
        const du = (-(v1 - v0) / len) * 0.04;
        const dv = ((u1 - u0) / len) * 0.04;
        b.quad(
          at(u0 - du, v0 - dv, 0.04),
          at(u1 - du, v1 - dv, 0.04),
          at(u1 + du, v1 + dv, 0.04),
          at(u0 + du, v0 + dv, 0.04),
          UP,
          white,
        );
      }
    };
    const circle = (
      cu: number,
      r: number,
      a0: number,
      a1: number,
    ): Array<[number, number]> =>
      Array.from({length: 25}, (_, k) => {
        const a = a0 + ((a1 - a0) * k) / 24;
        return [cu + Math.cos(a) * r, Math.sin(a) * r];
      });
    line([
      [-9, -4.4],
      [9, -4.4],
      [9, 4.4],
      [-9, 4.4],
      [-9, -4.4],
    ]);
    line([
      [0, -4.4],
      [0, 4.4],
    ]);
    line(circle(0, 1.5, 0, Math.PI * 2));
    for (const s of [-1, 1]) {
      line([
        [s * 9, -1.6],
        [s * 4.8, -1.6],
        [s * 4.8, 1.6],
        [s * 9, 1.6],
      ]);
      const mid = s > 0 ? Math.PI : 0;
      line(circle(s * 8, 4.1, mid - Math.PI / 2, mid + Math.PI / 2));
      const p = at(s * 9.7, 0, 0);
      b.box(p.x, p.y, p.z, ux, uz, 0.14, 0.14, 3.4, dark);
      const arm = at(s * 9.1, 0, 3.2);
      b.box(arm.x, arm.y, arm.z, ux, uz, 1.2, 0.1, 0.1, dark);
      const board = at(s * 8.5, 0, 2.9);
      b.box(board.x, board.y, board.z, ux, uz, 0.05, 1.8, 1.05, white);
      const ring = at(s * 8.2, 0, 3.05);
      b.box(
        ring.x,
        ring.y,
        ring.z,
        ux,
        uz,
        0.45,
        0.45,
        0.04,
        new THREE.Color(0xd9622b),
      );
    }
  }
}

/** The colours of the glass between the two slopes, in turn. */
const PANES = [0xc23b3b, 0x5f9e4a, 0xdfe6e8, 0xd98a2c, 0x5f9e4a, 0xdfe6e8];

/**
 * Scoil Naomh Eltin's roof. The south slope climbs to just past the middle;
 * the north one starts higher, and the upright gap between is glazed in
 * colours, so the light falls into the corridor below.
 */
export function buildSchoolRoofs(index: Buildings["index"]): THREE.Group {
  const b = new MeshBuilder();
  const metal = new Paint(0xa4a9ad, LAYER.corrugated);
  const edge = new THREE.Color(0xe9ebea);
  const wall = new Paint(0xf0f0ec, LAYER.render);
  let eave = 0;
  let closest = 12;
  for (const s of index) {
    const d = Math.hypot(s.x + 478, s.z - 66);
    if (d < closest) {
      closest = d;
      eave = s.top;
    }
  }
  if (eave === 0) {
    return new THREE.Group();
  }
  b.wall(eave - 7, eave, 0.4, 0.2);
  // East and south of the block's north-west corner, square to its walls.
  const ux = 0.9989;
  const uz = 0.0461;
  const at = (u: number, v: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(-514.5 + ux * u - uz * v, eave + y, 52 + uz * u + ux * v);
  const over = 0.7;
  const thick = 0.28;
  const plane = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
  ): void => {
    const n = new THREE.Vector3()
      .crossVectors(p1.clone().sub(p0), p2.clone().sub(p0))
      .normalize();
    if (n.y < 0) {
      n.negate();
    }
    b.quad(p0, p1, p2, p3, n, metal);
    const under = (p: THREE.Vector3): THREE.Vector3 =>
      new THREE.Vector3(p.x, p.y - thick, p.z);
    const ps = [p0, p1, p2, p3];
    b.quad(
      under(p0),
      under(p1),
      under(p2),
      under(p3),
      n.clone().negate(),
      edge,
    );
    const mid = p0.clone().add(p2).multiplyScalar(0.5);
    ps.forEach((p, k) => {
      const q = ps[(k + 1) % 4];
      const out = new THREE.Vector3(q.z - p.z, 0, p.x - q.x).normalize();
      if (out.dot(p.clone().sub(mid)) < 0) {
        out.negate();
      }
      b.quad(p, q, under(q), under(p), out, edge);
    });
  };
  const L = 75.9;
  const ridge = 9;
  const low = 1.5;
  const high = 2.9;
  const base = 0.25;
  // South slope, then the north one in the steps of the wall below it.
  plane(
    at(-over, 19.7 + over, base),
    at(L + over, 19.7 + over, base),
    at(L + over, ridge, low),
    at(-over, ridge, low),
  );
  const steps: Array<[number, number, number]> = [
    [-over, 10.4, 3.9],
    [10.4, 22.4, -2.6],
    [22.4, L + over, -0.4],
  ];
  const fall = (high - base) / (ridge + 0.4);
  for (const [u0, u1, north] of steps) {
    const y = high - (ridge - north + over) * fall;
    plane(
      at(u0, north - over, y),
      at(u1, north - over, y),
      at(u1, ridge + 0.6, high),
      at(u0, ridge + 0.6, high),
    );
  }
  // The coloured strip, pane by pane.
  const south = {x: -uz, y: 0, z: ux};
  const wide = L / 38;
  for (let k = 0; k < 38; k++) {
    const u0 = k * wide;
    const pane = new THREE.Color(PANES[(k * 5 + (k >> 2)) % PANES.length]);
    b.quad(
      at(u0 + 0.06, ridge + 0.02, low - 0.1),
      at(u0 + wide - 0.06, ridge + 0.02, low - 0.1),
      at(u0 + wide - 0.06, ridge + 0.02, high - thick),
      at(u0 + 0.06, ridge + 0.02, high - thick),
      south,
      pane,
    );
  }
  b.quad(
    at(0, ridge - 0.02, low - 0.4),
    at(L, ridge - 0.02, low - 0.4),
    at(L, ridge - 0.02, high - thick),
    at(0, ridge - 0.02, high - thick),
    south,
    edge,
  );
  // The ends, up to the undersides.
  for (const [u, s] of [
    [0, -1],
    [L, 1],
  ] as const) {
    const out = {x: ux * s, y: 0, z: uz * s};
    const north = s < 0 ? 4 : 0;
    b.tri(at(u, 19.6, 0), at(u, ridge, 0), at(u, ridge, low - 0.15), out, wall);
    b.quad(
      at(u, north, 0),
      at(u, ridge, 0),
      at(u, ridge, high - 0.2),
      at(u, north, high - (ridge - north) * fall - 0.2),
      out,
      wall,
    );
  }
  // The narrow wing going south at the west end.
  const top = 1.5;
  for (const s of [-1, 1]) {
    plane(
      at(26.8 + s * (6.9 + over), 17, base),
      at(26.8 + s * (6.9 + over), 36.4 + over, base),
      at(26.8, 36.4 + over, top),
      at(26.8, 17, top),
    );
  }
  b.tri(
    at(26.8 - 6.8, 36.3, 0),
    at(26.8 + 6.8, 36.3, 0),
    at(26.8, 36.3, top - 0.1),
    south,
    wall,
  );
  return b.tiles(townMaterial());
}
