import * as THREE from "three";
import {BACK_GARDENS} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {TILE, tiled} from "./facades";
import {BUILDING_KINDS, MapData} from "./mapData";
import {clipped, spiky} from "./planting";
import {waysIn} from "./paths";
import {solids} from "./solids";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The back gardens of Eltin's Wood and The Orchards. The map has the houses
// and not where one garden stops and the next starts, so that is worked out as
// a builder would: straight back from each house, half way to the one behind,
// with a fence along both sides. What is in them is off photographs of a few
// of them and the view from the air: boards between concrete posts, a deck or
// paving outside the back door, a shed in the corner, flax and washing lines.

type Lie = (x: number, z: number) => number;

/** A house's back garden. `u` runs along the house and `d` away from it. */
interface Plot {
  /** The middle of the back wall, and the ways along it and away from it. */
  x: number;
  z: number;
  ax: number;
  az: number;
  nx: number;
  nz: number;
  /** The house's own ends, the garden's, and how long it is. */
  h0: number;
  h1: number;
  u0: number;
  u1: number;
  long: number;
}

/** Whether a spot is inside one outline of a long list of them. */
function inRing(
  coords: ArrayLike<number>,
  start: number,
  n: number,
  x: number,
  z: number,
): boolean {
  let is = false;
  for (let i = start, j = start + n - 1; i < start + n; j = i++) {
    const az = coords[i * 2 + 1];
    const bz = coords[j * 2 + 1];
    if (
      az > z !== bz > z &&
      x <
        ((coords[j * 2] - coords[i * 2]) * (z - az)) / (bz - az) + coords[i * 2]
    ) {
      is = !is;
    }
  }
  return is;
}

const spot = (p: Plot, u: number, d: number): [number, number] => [
  p.x + p.ax * u + p.nx * d,
  p.z + p.az * u + p.nz * d,
];

function within(p: Plot, x: number, z: number, by: number): boolean {
  const dx = x - p.x;
  const dz = z - p.z;
  const u = dx * p.ax + dz * p.az;
  const d = dx * p.nx + dz * p.nz;
  return u > p.u0 + by && u < p.u1 - by && d > by && d < p.long - by;
}

/** Works out whose garden is where. */
function plots(map: MapData, streets: Streets): Array<Plot> {
  const G = BACK_GARDENS;
  const {buildings} = map;
  const {starts, counts, coords} = buildings;
  const estates = G.estates.map(ring => new Float32Array(ring.flat()));
  /** Every building round about, by its box. */
  const near: Array<{i: number; box: [number, number, number, number]}> = [];
  for (let i = 0; i < buildings.count; i++) {
    const box: [number, number, number, number] = [
      Infinity,
      Infinity,
      -Infinity,
      -Infinity,
    ];
    for (let k = starts[i]; k < starts[i] + counts[i]; k++) {
      box[0] = Math.min(box[0], coords[k * 2]);
      box[1] = Math.min(box[1], coords[k * 2 + 1]);
      box[2] = Math.max(box[2], coords[k * 2]);
      box[3] = Math.max(box[3], coords[k * 2 + 1]);
    }
    const [x0, z0, x1, z1] = G.box;
    if (box[2] > x0 && box[0] < x1 && box[3] > z0 && box[1] < z1) {
      near.push({i, box});
    }
  }
  const houseAt = (x: number, z: number, but: number): number => {
    for (const {i, box} of near) {
      if (
        i !== but &&
        x > box[0] &&
        x < box[2] &&
        z > box[1] &&
        z < box[3] &&
        inRing(coords, starts[i], counts[i], x, z)
      ) {
        return i;
      }
    }
    return -1;
  };
  const roadAt = (x: number, z: number): boolean => {
    const s = streets.at(x, z);
    return s !== null && s.d <= s.pave + G.offRoad;
  };
  const doors = new Map(waysIn(map).doors.map(w => [w.building, w]));
  /** Away from the road, at the front door. */
  const inward = (i: number): readonly [number, number] | null => {
    const w = doors.get(i);
    if (!w) {
      return null;
    }
    const n = [-w.along[1], w.along[0]] as const;
    const s = inRing(
      coords,
      starts[i],
      counts[i],
      w.door[0] + n[0] * 0.4,
      w.door[1] + n[1] * 0.4,
    )
      ? 1
      : -1;
    return [n[0] * s, n[1] * s];
  };

  const all: Array<Plot> = [];
  for (const {i} of near) {
    const way = doors.get(i);
    const n = inward(i);
    const kind = BUILDING_KINDS[buildings.meta.kind[i]];
    if (
      !way ||
      !n ||
      kind === "shed" ||
      !estates.some(r => inRing(r, 0, r.length / 2, ...way.door))
    ) {
      continue;
    }
    const [ax, az] = way.along;
    let deep = 0;
    let h0 = Infinity;
    let h1 = -Infinity;
    for (let k = starts[i]; k < starts[i] + counts[i]; k++) {
      const dx = coords[k * 2] - way.door[0];
      const dz = coords[k * 2 + 1] - way.door[1];
      deep = Math.max(deep, dx * n[0] + dz * n[1]);
      h0 = Math.min(h0, dx * ax + dz * az);
      h1 = Math.max(h1, dx * ax + dz * az);
    }
    if (h1 - h0 > G.widest || h1 - h0 < G.narrowest) {
      continue;
    }
    const p: Plot = {
      x: way.door[0] + n[0] * deep,
      z: way.door[1] + n[1] * deep,
      ax,
      az,
      nx: n[0],
      nz: n[1],
      h0,
      h1,
      u0: h0,
      u1: h1,
      long: G.longest,
    };
    for (const u of [h0 + 0.5, (h0 + h1) / 2, h1 - 0.5]) {
      for (let d = 0.4; d < G.longest * 2; d += 0.4) {
        const at = spot(p, u, d);
        const other = houseAt(...at, i);
        if (other >= 0) {
          const its = inward(other);
          // Back to back they have half each; and up to the side of a house
          // that stands the other way, all of it.
          const facing = its && its[0] * n[0] + its[1] * n[1] < -0.5;
          p.long = Math.min(p.long, facing ? d / 2 : d - 1);
          break;
        }
        if (roadAt(...at)) {
          p.long = Math.min(p.long, d - 0.4);
          break;
        }
      }
    }
    if (p.long < G.shortest) {
      continue;
    }
    // Out to the side, where there is no next door: a way round to the back.
    for (const s of [-1, 1]) {
      const end = s < 0 ? h0 : h1;
      let gap = G.passage;
      for (let g = 0.2; g < G.passage * 2; g += 0.2) {
        const besideHouse = houseAt(...spot(p, end + s * g, -deep / 2), i) >= 0;
        const at = spot(p, end + s * g, 1);
        if (besideHouse || houseAt(...at, i) >= 0) {
          gap = Math.min(gap, g / 2);
          break;
        }
        if (roadAt(...at)) {
          gap = Math.min(gap, Math.max(0, g - 0.2));
          break;
        }
      }
      if (gap > 0.35) {
        if (s < 0) {
          p.u0 -= gap;
        } else {
          p.u1 += gap;
        }
      }
    }
    all.push(p);
  }
  return all;
}

export function buildBackGardens(map: MapData, streets: Streets): THREE.Group {
  const G = BACK_GARDENS;
  const lie = streets.top;
  const b = new MeshBuilder();
  b.bare(0.4);
  const random = rng(1996);
  const pick = <T>(from: ReadonlyArray<T>): T =>
    from[Math.floor(random() * from.length)];
  const post = new Paint(G.post, LAYER.concrete);
  const all = plots(map, streets);
  const done: Array<{x: number; z: number; dx: number; dz: number}> = [];

  /** Boards stood on end from one post to the next. The picture of them has
   *  them lying down, so it is put on sideways. */
  const upright = (
    p: {x: number; z: number},
    q: {x: number; z: number},
    low: number,
    top: number,
    boards: THREE.Color,
  ): void => {
    const long = Math.hypot(q.x - p.x, q.z - p.z);
    const [nx, nz] = [-(q.z - p.z) / long, (q.x - p.x) / long];
    const size = TILE[LAYER.boards];
    const from = random();
    const uv = (d: number, y: number): [number, number] =>
      tiled(LAYER.boards, y / size, from + d / size);
    const at = (e: {x: number; z: number}, s: number, y: number) => ({
      x: e.x + nx * s * 0.022,
      y,
      z: e.z + nz * s * 0.022,
    });
    for (const s of [-1, 1]) {
      b.quad(
        at(p, s, low),
        at(q, s, low),
        at(q, s, top),
        at(p, s, top),
        {x: nx * s, y: 0, z: nz * s},
        boards,
        uv(0, 0),
        uv(long, 0),
        uv(long, top - low),
        uv(0, top - low),
      );
    }
    b.quad(
      at(p, -1, top),
      at(q, -1, top),
      at(q, 1, top),
      at(p, 1, top),
      UP,
      boards,
    );
  };

  /** A line of panels, but for any that next door has put up already. */
  const fence = (
    own: Plot,
    from: [number, number],
    to: [number, number],
    boards: THREE.Color,
  ): void => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (long < 0.3) {
      return;
    }
    const [dx, dz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const n = Math.max(1, Math.round(long / G.panel));
    const each = long / n;
    for (let k = 0; k < n; k++) {
      const x = from[0] + dx * each * (k + 0.5);
      const z = from[1] + dz * each * (k + 0.5);
      if (
        done.some(
          o =>
            Math.abs(o.x - x) < 1.2 &&
            Math.abs(o.z - z) < 1.2 &&
            // As far off as another line, and not just further along this.
            Math.abs((o.x - x) * dz - (o.z - z) * dx) < G.same &&
            Math.abs(o.dx * dx + o.dz * dz) > 0.9,
        ) ||
        all.some(o => o !== own && within(o, x, z, G.same))
      ) {
        continue;
      }
      done.push({x, z, dx, dz});
      const ends = [k, k + 1].map(e => {
        const ex = from[0] + dx * each * e;
        const ez = from[1] + dz * each * e;
        return {x: ex, z: ez, y: lie(ex, ez)};
      });
      // A panel is level, and steps down a hill post by post.
      const low = Math.min(ends[0].y, ends[1].y) - 0.1;
      const top = Math.max(ends[0].y, ends[1].y) + G.tall;
      b.box(x, low, z, dx, dz, each, 0.05, 0.32, post);
      upright(ends[0], ends[1], low + 0.32, top, boards);
      for (const e of ends) {
        b.box(e.x, e.y - 0.3, e.z, dx, dz, 0.1, 0.1, top - e.y + 0.36, post);
      }
    }
  };

  for (const p of all) {
    const boards = new Paint(
      new THREE.Color(pick(G.boards)).multiplyScalar(0.88 + random() * 0.24),
      LAYER.boards,
    );
    const line = (u: number, d: number, v: number, e: number): void =>
      fence(p, spot(p, u, d), spot(p, v, e), boards);
    line(p.u0, 0, p.u0, p.long);
    line(p.u1, 0, p.u1, p.long);
    line(p.u0, p.long, p.u1, p.long);
    // And from the corner of the house, with the side gate in it.
    line(p.h0, 0, p.u0, 0);
    line(p.h1, 0, p.u1, 0);
    furnish(b, p, lie, random, pick);
  }
  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  return group;
}

/** What is in one of them. */
function furnish(
  b: MeshBuilder,
  p: Plot,
  lie: Lie,
  random: () => number,
  pick: <T>(from: ReadonlyArray<T>) => T,
): void {
  const G = BACK_GARDENS;
  const wide = p.u1 - p.u0;
  const at = (u: number, d: number, up = 0): THREE.Vector3 => {
    const [x, z] = spot(p, u, d);
    return new THREE.Vector3(x, lie(x, z) + up, z);
  };
  const box = (
    u: number,
    d: number,
    y: number,
    size: readonly [number, number, number],
    color: THREE.Color,
  ): void => {
    const [x, z] = spot(p, u, d);
    b.box(x, y, z, p.ax, p.az, size[0], size[1], size[2], color);
  };

  // Outside the back door: a deck, or paving.
  const deep = Math.min(p.long * 0.5, 2.4 + random() * 1.4);
  const deck = random() < G.decks;
  const floor =
    Math.max(at(p.h0, 0).y, at(p.h1, 0).y, at(p.h0, deep).y, at(p.h1, deep).y) +
    (deck ? 0.14 : 0.05);
  box(
    (p.h0 + p.h1) / 2,
    deep / 2 + 0.02,
    floor - 0.9,
    [p.h1 - p.h0 - 0.3, deep, 0.9],
    deck
      ? new Paint(pick([0x8f7d66, 0x7f7466, 0x9a8468]), LAYER.boards)
      : new Paint(pick([0xa9a49a, 0x9c958a, 0xb3a898]), LAYER.concrete),
  );
  if (deck) {
    // Old sleepers hold up the edge of the lawn.
    box(
      (p.h0 + p.h1) / 2,
      deep + 0.12,
      floor - 0.6,
      [p.h1 - p.h0 - 0.3, 0.2, 0.68],
      new Paint(0x5f4c39, LAYER.boards),
    );
  }
  // On a slope it is well clear of the ground, and stood on all the same.
  const edge = (u: number, d: number): THREE.Vector3 => at(u, d).setY(floor);
  decks.quad(
    edge(p.h0 + 0.15, 0),
    edge(p.h1 - 0.15, 0),
    edge(p.h1 - 0.15, deep),
    edge(p.h0 + 0.15, deep),
  );
  const middle = (p.h0 + p.h1) / 2;
  if (random() < G.tables && deep > 2.2) {
    const iron = new THREE.Color(0x35363a);
    const u = middle + (random() - 0.5) * (wide * 0.3);
    const d = deep * 0.55;
    box(u, d, floor + 0.7, [1.3, 0.8, 0.05], iron);
    for (const s of [-1, 1]) {
      box(u + s * 0.5, d, floor, [0.06, 0.6, 0.7], iron);
      const c = d + s * 0.72;
      box(u, c, floor + 0.42, [0.48, 0.44, 0.05], iron);
      box(u, c + s * 0.22, floor, [0.48, 0.05, 0.92], iron);
    }
  }

  // The shed, in one of the far corners.
  const side = random() < 0.5 ? -1 : 1;
  const far = p.long - 0.35;
  const corner = side < 0 ? p.u0 + 0.35 : p.u1 - 0.35;
  const shed = random() < G.sheds && p.long > 5 && wide > 4;
  if (shed) {
    const w = 1.8 + random() * 0.8;
    const l = Math.min(2.6, p.long - deep - 1.2);
    const u = corner - (side * w) / 2;
    const d = far - l / 2;
    const y = at(u, d).y;
    const paint = new Paint(pick(G.shedColors), LAYER.boards);
    const felt = new THREE.Color(0x45474a);
    const foot = (du: number, dd: number): {x: number; z: number} => {
      const [x, z] = spot(p, u + (du * w) / 2, d + (dd * l) / 2);
      return {x, z};
    };
    solids.add([foot(-1, -1), foot(1, -1), foot(1, 1), foot(-1, 1)], y + 2.1);
    box(u, d, y - 0.2, [w, l, 1.98], paint);
    const v = (du: number, dd: number, up: number): THREE.Vector3 => {
      const [x, z] = spot(p, u + du, d + dd);
      return new THREE.Vector3(x, y + up, z);
    };
    const [eave, ridge] = [1.82, 2.3];
    const [hw, hl] = [w / 2 + 0.1, l / 2 + 0.1];
    for (const s of [-1, 1]) {
      b.quad(
        v(s * hw, -hl, eave - 0.06),
        v(s * hw, hl, eave - 0.06),
        v(0, hl, ridge),
        v(0, -hl, ridge),
        {x: p.ax * s * 0.45, y: 0.9, z: p.az * s * 0.45},
        felt,
      );
      b.tri(
        v(-w / 2, (s * l) / 2, eave),
        v(w / 2, (s * l) / 2, eave),
        v(0, (s * l) / 2, ridge - 0.05),
        {x: p.nx * s, y: 0, z: p.nz * s},
        paint,
      );
    }
    // Its door, towards the house.
    box(
      u,
      d - l / 2 - 0.02,
      y,
      [0.75, 0.04, 1.7],
      new Paint(0x5a4a3a, LAYER.boards),
    );
  }

  // Beds along the foot of the fences.
  const shrubs = Math.round(1 + random() * 3);
  for (let k = 0; k < shrubs; k++) {
    const u = side < 0 ? p.u1 - 0.7 : p.u0 + 0.7;
    const d = deep + 0.8 + random() * Math.max(0.1, p.long - deep - 1.6);
    const s = at(
      k % 2 ? u : middle - side * random() * wide * 0.3,
      k % 2 ? d : far - 0.4,
    );
    if (random() < 0.22) {
      spiky(b, s.x, s.y, s.z, 1.1, false, 0x6c7f45, random);
    } else {
      clipped(
        b,
        s.x,
        s.y - 0.15,
        s.z,
        0.45 + random() * 0.5,
        pick([0x4c6b32, 0x5a7a38, 0x3f5c30, 0x6d7d3c]),
        random() < 0.15,
      );
    }
  }

  // A washing line from the house to the end, or one that goes round; or a
  // trampoline.
  const green = new THREE.Color(0x4e6a58);
  const what = random();
  const lawn = (deep + p.long) / 2;
  if (what < G.lines) {
    const a = at(middle - side * 1.2, 0, 2.3);
    const c = at(middle - side * 1.2, p.long - 0.1, 1.9);
    pipe(b, a, c, 0.008, new THREE.Color(0xd8d8d2));
    const pegs = Math.floor(random() * 6);
    for (let k = 0; k < pegs; k++) {
      const v = a.clone().lerp(c, 0.25 + k * 0.1);
      b.box(
        v.x,
        v.y - 0.62,
        v.z,
        p.nx,
        p.nz,
        0.42,
        0.015,
        0.6,
        new THREE.Color(pick(G.washing)),
      );
    }
  } else if (what < G.lines + G.airers) {
    const s = at(middle, lawn);
    drum(b, s.x, s.y, s.z, 0.03, 0.03, 1.9, 6, green);
    for (let k = 0; k < 4; k++) {
      const t = (k / 4) * Math.PI * 2 + 0.4;
      pipe(
        b,
        s.clone().setY(s.y + 1.35),
        new THREE.Vector3(
          s.x + Math.cos(t) * 1.2,
          s.y + 1.95,
          s.z + Math.sin(t) * 1.2,
        ),
        0.014,
        green,
      );
    }
  } else if (
    what < G.lines + G.airers + G.trampolines &&
    wide > 5 &&
    p.long - deep > 4
  ) {
    const s = at(middle - side * 0.6, lawn + 0.2);
    const blue = new THREE.Color(0x2f5f9a);
    const ink = new THREE.Color(0x1f2124);
    const r = 1.35;
    drum(b, s.x, s.y + 0.62, s.z, r, r, 0.08, 16, blue);
    const rim = Array.from({length: 16}, (_, k) => {
      const t = (k / 16) * Math.PI * 2;
      return new THREE.Vector3(
        s.x + Math.cos(t) * r * 0.82,
        s.y + 0.72,
        s.z + Math.sin(t) * r * 0.82,
      );
    });
    rim.forEach((q, k) =>
      b.tri(s.clone().setY(s.y + 0.72), q, rim[(k + 1) % 16], UP, ink),
    );
    for (let k = 0; k < 6; k++) {
      const t = (k / 6) * Math.PI * 2;
      drum(
        b,
        s.x + Math.cos(t) * r,
        s.y,
        s.z + Math.sin(t) * r,
        0.025,
        0.025,
        2.3,
        5,
        ink,
      );
    }
  }
}
