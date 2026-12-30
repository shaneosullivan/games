import * as THREE from "three";
import {MeshBuilder, Paint} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {along, railing, wallAlong} from "./planting";
import {palisade} from "./steelUnits";
import {pipe} from "./steps";

// The fences that run along a road where another has a wall. Each is one of
// the stretches in ROAD_WALLS, so it stops for drives and houses as they do.

export type RoadFence = "mesh" | "timber" | "piers" | "pipe" | "palisade";

type Spot = readonly [number, number];
type Lie = (x: number, z: number) => number;

const CONCRETE = new Paint(0xa39b88, LAYER.concrete);
const WIRE = new Paint(0x5c7468, LAYER.plain);
const TIMBER = new Paint(0x7f7763, LAYER.boards);
const STONE = new Paint(0x7f7a6e, LAYER.stacked);
const CAP = new Paint(0x8f8b80, LAYER.concrete);

export function roadFence(
  b: MeshBuilder,
  kind: RoadFence,
  line: ReadonlyArray<Spot>,
  lie: Lie,
  tall: number,
): void {
  if (kind === "palisade") {
    palisade(b, line, lie, tall, 0x9aa1a3);
  } else if (kind === "pipe") {
    railing(b, line, lie, "pipe", tall);
  } else if (kind === "timber") {
    timber(b, posts(line, 2.4), lie, tall);
  } else if (kind === "mesh") {
    mesh(b, posts(line, 3), lie, tall);
  } else {
    piers(b, posts(line, 5.2), lie, tall);
  }
}

/** The same line, with a corner only where a post goes: it comes in steps far
 *  shorter than any fence has. */
function posts(line: ReadonlyArray<Spot>, every: number): Array<Spot> {
  const found: Array<Spot> = [line[0]];
  let gone = 0;
  for (let k = 1; k < line.length; k++) {
    gone += Math.hypot(
      line[k][0] - line[k - 1][0],
      line[k][1] - line[k - 1][1],
    );
    if (gone >= every - 0.6 || k === line.length - 1) {
      found.push(line[k]);
      gone = 0;
    }
  }
  return found;
}

const up = (p: THREE.Vector3, y: number): THREE.Vector3 =>
  p.clone().setY(p.y + y);

const way = (p: THREE.Vector3, q: THREE.Vector3): [number, number] => {
  const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
  return [(q.x - p.x) / len, (q.z - p.z) / len];
};

/** Two rails of rough board on square posts. */
function timber(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  lie: Lie,
  tall: number,
): void {
  along(line, 6, lie, (p, q) => {
    const [dx, dz] = way(p, q);
    for (const e of [p, q]) {
      b.box(e.x, e.y - 0.4, e.z, dx, dz, 0.15, 0.15, tall + 0.4, TIMBER);
    }
    // Each rail goes with the slope of the hill, so it is not a box.
    const side = new THREE.Vector3(-dz, 0, dx);
    for (const y of [0.42, 0.84]) {
      const low = tall * y - 0.07;
      const corner = (e: THREE.Vector3, s: number, h: number): THREE.Vector3 =>
        up(e, low + h).addScaledVector(side, s * 0.03);
      for (const s of [1, -1]) {
        b.quad(
          corner(p, s, 0),
          corner(q, s, 0),
          corner(q, s, 0.14),
          corner(p, s, 0.14),
          side.clone().multiplyScalar(s),
          TIMBER,
        );
      }
      for (const [h, way] of [
        [0.14, 1],
        [0, -1],
      ]) {
        b.quad(
          corner(p, -1, h),
          corner(q, -1, h),
          corner(q, 1, h),
          corner(p, 1, h),
          new THREE.Vector3(0, way, 0),
          TIMBER,
        );
      }
    }
  });
}

/** Wire between posts of concrete that lean out at the top. The diamonds of it
 *  are far too fine to draw one by one, so it is a few strands each way. */
function mesh(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  lie: Lie,
  tall: number,
): void {
  along(line, 6, lie, (p, q) => {
    const [dx, dz] = way(p, q);
    for (const e of [p, q]) {
      b.box(e.x, e.y - 0.4, e.z, dx, dz, 0.12, 0.12, tall + 0.4, CONCRETE);
      const top = up(e, tall - 0.04);
      const tip = new THREE.Vector3(
        top.x + dz * 0.32,
        top.y + 0.34,
        top.z - dx * 0.32,
      );
      pipe(b, top, tip, 0.06, CONCRETE);
    }
    for (let y = 0.1; y <= tall; y += 0.28) {
      pipe(b, up(p, y), up(q, y), 0.008, WIRE);
    }
    const n = 7;
    const high = tall - 0.1;
    for (let k = 0; k < n; k++) {
      const [s, t] = [p.clone().lerp(q, k / n), p.clone().lerp(q, (k + 1) / n)];
      pipe(b, up(s, 0.1), up(t, high), 0.006, WIRE);
      pipe(b, up(t, 0.1), up(s, high), 0.006, WIRE);
    }
  });
  const kerb = new Paint(0xaaa494, LAYER.concrete);
  wallAlong(b, line, lie, 0.1, 0.14, kerb, null, 0.4);
}

/** Pillars of flat stones with a low wall and iron railings between them. */
function piers(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  lie: Lie,
  tall: number,
): void {
  const low = 0.4;
  wallAlong(b, line, lie, low, 0.4, STONE, null, 0.8);
  railing(b, line, (x, z) => lie(x, z) + low, "iron", tall - low - 0.3);
  along(line, 12, lie, (p, q) => {
    const [dx, dz] = way(p, q);
    for (const e of [p, q]) {
      b.box(e.x, e.y - 0.6, e.z, dx, dz, 0.78, 0.78, tall + 0.6, STONE);
      b.box(e.x, e.y + tall, e.z, dx, dz, 0.86, 0.86, 0.08, CAP);
    }
  });
}
