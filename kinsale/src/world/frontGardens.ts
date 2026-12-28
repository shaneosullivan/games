import * as THREE from "three";
import {GARDEN, PLOTS, WALLED_LANE} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {along, clipped, railing, spiky, wallAlong} from "./planting";
import type {Streets} from "./streets";
import {BUSH, Plant} from "./trees";
import {drum, flowers} from "./trimmings";

// The front gardens of Cork Street and Barrack Street, one house at a time,
// as they are in Street View; and the walled lane down to Newman's Mall.
//
// Each is measured from its house. Stand in the street and look at the front
// door: `u` is metres from the left-hand corner of the house to the right,
// and `v` is metres in from the back of the pavement.

type UV = readonly [u: number, v: number];

/** What stands or grows in a garden. */
export type GardenPiece =
  | {
      wall: keyof typeof GARDEN.walls;
      line: ReadonlyArray<UV>;
      tall?: number;
    }
  | {
      rail: Parameters<typeof railing>[3];
      line: ReadonlyArray<UV>;
      tall?: number;
    }
  | {pave: keyof typeof GARDEN.paving; u: UV; v: UV}
  | {hedge: ReadonlyArray<UV>; tall: number; thick: number}
  | {pier: UV; tall: number; wide: number; color: number}
  | {shed: UV; size: readonly [number, number, number]; color: number}
  | {
      porch: UV;
      size: readonly [number, number, number];
      color: number;
      trim: number;
    }
  | {
      grow: "bush" | "clipped" | "cone" | "flax" | "palm" | "flowers";
      at: ReadonlyArray<UV>;
      size: number;
      tint?: number;
    };

export interface Plot {
  /** The front of the house, from left to right as seen from the street. */
  from: readonly [x: number, z: number];
  to: readonly [x: number, z: number];
  pieces: ReadonlyArray<GardenPiece>;
}

/** How a plot lies: where its street begins, and its own axes. */
function lieOf(
  plot: Plot,
  streets: Streets,
): {
  at(u: number, v: number): [number, number];
  r: THREE.Vector3;
  out: THREE.Vector3;
  deep: number;
} {
  const [ax, az] = plot.from;
  const [bx, bz] = plot.to;
  const len = Math.hypot(bx - ax, bz - az);
  const r = new THREE.Vector3((bx - ax) / len, 0, (bz - az) / len);
  const out = new THREE.Vector3(-r.z, 0, r.x);
  const edge = (u: number): number => {
    for (let d = 0.5; d < GARDEN.deepest; d += 0.1) {
      const s = streets.at(ax + r.x * u + out.x * d, az + r.z * u + out.z * d);
      if (s && s.d <= s.pave) {
        return d;
      }
    }
    return GARDEN.usual;
  };
  // The street may not run square to the house.
  const e0 = edge(0.3);
  const e1 = edge(len - 0.3);
  return {
    r,
    out,
    deep: (e0 + e1) / 2,
    at(u, v) {
      const d = e0 + ((e1 - e0) * u) / len - v;
      return [ax + r.x * u + out.x * d, az + r.z * u + out.z * d];
    },
  };
}

/** The leafy things, which are drawn with the trees. */
export function gardenBushes(streets: Streets): Array<Plant> {
  const found: Array<Plant> = [];
  for (const plot of PLOTS) {
    const lie = lieOf(plot, streets);
    for (const piece of plot.pieces) {
      if (!("grow" in piece) || piece.grow !== "bush") {
        continue;
      }
      for (const [u, v] of piece.at) {
        const [x, z] = lie.at(u, v);
        const y = streets.top(x, z) - 0.1;
        const size = piece.size;
        found.push({x, y, z, size, shape: BUSH, tint: piece.tint});
      }
    }
  }
  return found;
}

/** Whether a spot is in the walled lane, where nothing may grow. */
export function inLane(x: number, z: number): boolean {
  const {line, half} = WALLED_LANE;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k];
    const [bx, bz] = line[k + 1];
    const len2 = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2;
    const c = Math.min(1, Math.max(0, t));
    const d = Math.hypot(ax + (bx - ax) * c - x, az + (bz - az) * c - z);
    if (d < half + 1.6) {
      return true;
    }
  }
  return false;
}

export function buildFrontGardens(streets: Streets): THREE.Group {
  const b = new MeshBuilder();
  b.bare(0.5);
  const random = rng(815);
  const top = (x: number, z: number): number => streets.top(x, z);
  for (const plot of PLOTS) {
    const lie = lieOf(plot, streets);
    const {r, out} = lie;
    const world = (line: ReadonlyArray<UV>): Array<[number, number]> =>
      line.map(([u, v]) => lie.at(u, v));
    for (const piece of plot.pieces) {
      if ("wall" in piece) {
        const w = GARDEN.walls[piece.wall];
        wallAlong(
          b,
          world(piece.line),
          top,
          piece.tall ?? w.tall,
          w.thick,
          new Paint(w.color, w.layer),
          w.coping === null ? null : new Paint(w.coping, LAYER.concrete),
        );
      } else if ("rail" in piece) {
        railing(b, world(piece.line), top, piece.rail, piece.tall ?? 1);
      } else if ("hedge" in piece) {
        // A clipped hedge is a wall made of leaves.
        wallAlong(
          b,
          world(piece.hedge),
          top,
          piece.tall,
          piece.thick,
          new Paint(GARDEN.hedge, LAYER.foliage),
          null,
        );
      } else if ("pave" in piece) {
        const {color, layer} = GARDEN.paving[piece.pave];
        const paint = new Paint(color, layer);
        const nu = Math.max(1, Math.round((piece.u[1] - piece.u[0]) / 0.8));
        const nv = Math.max(1, Math.round((piece.v[1] - piece.v[0]) / 0.8));
        const on = (i: number, j: number): THREE.Vector3 => {
          const [x, z] = lie.at(
            piece.u[0] + ((piece.u[1] - piece.u[0]) * i) / nu,
            piece.v[0] + ((piece.v[1] - piece.v[0]) * j) / nv,
          );
          return new THREE.Vector3(x, top(x, z) + GARDEN.proud, z);
        };
        for (let i = 0; i < nu; i++) {
          for (let j = 0; j < nv; j++) {
            b.quad(
              on(i, j),
              on(i + 1, j),
              on(i + 1, j + 1),
              on(i, j + 1),
              UP,
              paint,
            );
          }
        }
      } else if ("pier" in piece) {
        const [x, z] = lie.at(...piece.pier);
        const y = top(x, z);
        const w = piece.wide;
        b.box(
          x,
          y - 0.5,
          z,
          r.x,
          r.z,
          w,
          w,
          piece.tall + 0.5,
          new Paint(piece.color, LAYER.render),
        );
        b.box(
          x,
          y + piece.tall,
          z,
          r.x,
          r.z,
          w + 0.12,
          w + 0.12,
          0.1,
          new Paint(0xa8a398, LAYER.concrete),
        );
      } else if ("shed" in piece || "porch" in piece) {
        const porch = "porch" in piece;
        const [x, z] = lie.at(...(porch ? piece.porch : piece.shed));
        const [wide, deep, tall] = piece.size;
        const y = top(x, z);
        const wall = new Paint(
          piece.color,
          porch ? LAYER.render : LAYER.boards,
        );
        b.box(x, y - 0.4, z, r.x, r.z, wide, deep, tall + 0.4, wall);
        gable(
          b,
          x,
          y + tall,
          z,
          r,
          out,
          wide,
          deep,
          porch ? piece.trim : undefined,
          wall,
        );
      } else {
        for (const [u, v] of piece.at) {
          const [x, z] = lie.at(u, v);
          const y = top(x, z);
          const green = piece.tint;
          if (piece.grow === "clipped" || piece.grow === "cone") {
            const cone = piece.grow === "cone";
            clipped(b, x, y - 0.1, z, piece.size, green ?? GARDEN.hedge, cone);
          } else if (piece.grow === "flax" || piece.grow === "palm") {
            const palm = piece.grow === "palm";
            const color = green ?? (palm ? 0x5c7a3a : 0x8f9a55);
            spiky(b, x, y, z, piece.size, palm, color, random);
          } else if (piece.grow === "flowers") {
            // A bed of them, a few rows deep.
            for (let row = 0; row < 4; row++) {
              const o = (row - 1.5) * 0.28;
              const at = {
                x: x + out.x * o,
                y: y + 0.14 + random() * 0.18,
                z: z + out.z * o,
              };
              flowers(b, at, r, out, piece.size, random);
            }
          }
        }
      }
    }
  }
  walledLane(b, streets);
  return b.tiles(townMaterial(), {cell: 60});
}

/** The little roof of a shed or a porch, its gable to the street. */
function gable(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  r: THREE.Vector3,
  out: THREE.Vector3,
  wide: number,
  deep: number,
  boards: number | undefined,
  wall: THREE.Color,
): void {
  const rise = wide * 0.27;
  const slates = new Paint(0x45474a, boards ? LAYER.slate : LAYER.felt);
  const trim = new THREE.Color(boards ?? 0x6b5a45);
  const at = (u: number, o: number, up: number): THREE.Vector3 =>
    new THREE.Vector3(x + r.x * u + out.x * o, y + up, z + r.z * u + out.z * o);
  const w = wide / 2;
  const d = deep / 2;
  for (const s of [-1, 1]) {
    b.tri(
      at(-w, d * s, 0),
      at(w, d * s, 0),
      at(0, d * s, rise),
      out.clone().multiplyScalar(s),
      wall,
    );
    const n = r.clone().multiplyScalar(s).setY(1.8).normalize();
    const e = s * (w + 0.15);
    const low = -0.15 * 0.54;
    b.quad(
      at(e, -d - 0.15, low + 0.05),
      at(e, d + 0.15, low + 0.05),
      at(0, d + 0.15, rise + 0.05),
      at(0, -d - 0.15, rise + 0.05),
      n,
      slates,
    );
    // The boards up the gable, in the colour of the trim.
    b.quad(
      at(e, d + 0.16, low - 0.12),
      at(0, d + 0.16, rise - 0.12),
      at(0, d + 0.16, rise + 0.07),
      at(e, d + 0.16, low + 0.07),
      out,
      trim,
    );
  }
}

/** Cork Street to Newman's Mall on foot, between two high old walls. */
function walledLane(b: MeshBuilder, streets: Streets): void {
  const L = WALLED_LANE;
  const spots: Array<THREE.Vector3> = [];
  along(L.line, L.every, streets.top, (p, q) => {
    if (spots.length === 0) {
      spots.push(p);
    }
    spots.push(q);
  });
  const cross = spots.map((_, k) => {
    const a = spots[Math.max(0, k - 1)];
    const c = spots[Math.min(spots.length - 1, k + 1)];
    const len = Math.hypot(c.x - a.x, c.z - a.z) || 1;
    return new THREE.Vector3(-(c.z - a.z) / len, 0, (c.x - a.x) / len);
  });
  const foot = spots[spots.length - 1].y;
  const walk = spots.map((p, k) =>
    Math.max(
      ...[-L.half, 0, L.half].map(o =>
        streets.top(p.x + cross[k].x * o, p.z + cross[k].z * o),
      ),
    ),
  );
  // No step in it but the three at the bottom.
  for (let again = 0; again < 6; again++) {
    const was = [...walk];
    for (let k = 1; k + 1 < walk.length; k++) {
      walk[k] = Math.max(was[k], (was[k - 1] + was[k] + was[k + 1]) / 3);
    }
  }
  const last = spots.length - 1;
  const treads = L.steps * Math.round(L.tread / L.every);
  for (let k = 0; k < last - treads; k++) {
    walk[k] = Math.max(walk[k], foot + L.steps * L.rise);
  }
  for (let k = last - treads; k <= last; k++) {
    const step = Math.ceil(((last - k) * L.every) / L.tread - 0.01);
    walk[k] = foot + Math.max(0, step) * L.rise;
  }
  const floor = new Paint(L.floor, LAYER.concrete);
  const edge = new Paint(L.riser, LAYER.concrete);
  const to = (k: number, o: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(
      spots[k].x + cross[k].x * o,
      y,
      spots[k].z + cross[k].z * o,
    );
  for (let k = 0; k < last; k++) {
    const inSteps = k >= last - treads;
    const y0 = walk[k] + 0.04;
    const y1 = (inSteps ? walk[k] : walk[k + 1]) + 0.04;
    b.quad(
      to(k, -L.half, y0),
      to(k + 1, -L.half, y1),
      to(k + 1, L.half, y1),
      to(k, L.half, y0),
      UP,
      floor,
    );
    if (inSteps && walk[k + 1] < walk[k]) {
      const y = walk[k + 1];
      const down = {x: cross[k].z, y: 0, z: -cross[k].x};
      b.quad(
        to(k + 1, -L.half, y),
        to(k + 1, L.half, y),
        to(k + 1, L.half, y0),
        to(k + 1, -L.half, y0),
        down,
        edge,
      );
    }
  }
  const stone = new Paint(L.stone, LAYER.stone);
  for (const s of [-1, 1]) {
    const {tall, from} = L.walls[s < 0 ? "left" : "right"];
    for (let k = from; k < last; k += 4) {
      const e = Math.min(last, k + 4);
      // Taller as it goes down, away from the street.
      const h = tall[0] + (tall[1] - tall[0]) * Math.min(1, k / (last * 0.35));
      const o = s * (L.half + L.thick / 2);
      const line = [k, e].map((n): [number, number] => {
        const p = to(n, o, 0);
        return [p.x, p.z];
      });
      const lie = (x: number, z: number): number => {
        const d = Math.hypot(x - line[0][0], z - line[0][1]);
        const l = Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]);
        return walk[k] + ((walk[e] - walk[k]) * d) / (l || 1);
      };
      wallAlong(b, line, lie, h, L.thick, stone, null);
    }
  }
  // An old lamp of the town's kind over the top end.
  const p = to(3, L.half + 0.1, walk[3] + 3.2);
  drum(b, p.x, p.y, p.z, 0.2, 0.08, 0.2, 10, new THREE.Color(0x30363a));
}
