import * as THREE from "three";
import {DOCK_BEACH} from "../config";
import {MeshBuilder, Paint, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {rock} from "./ledges";
import type {MapData} from "./mapData";
import {wallAlong} from "./planting";
import type {Streets} from "./streets";

// The Dock beach: sand coming up out of the water to the foot of a steep
// bank of bramble, with the field on top of it; a stone wall where it meets
// the village green; and the rock, which stands on edge all along this shore,
// poking through the sand and cut down to ledges on both sides. Off
// photographs from the beach, the water and the air. The scrub and the field
// hedges behind are in tools/build-map.mjs.

type Spot = readonly [number, number];

function toLine(line: ReadonlyArray<Spot>, x: number, z: number): number {
  let best = Infinity;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k];
    const dx = line[k + 1][0] - ax;
    const dz = line[k + 1][1] - az;
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
    );
    const ex = ax + dx * t - x;
    const ez = az + dz * t - z;
    best = Math.min(best, ex * ex + ez * ez);
  }
  return Math.sqrt(best);
}

function inside(ring: ReadonlyArray<Spot>, x: number, z: number): boolean {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      is = !is;
    }
  }
  return is;
}

/** Whether a boat moored here would swing onto the rocks. */
export function onLedges(x: number, z: number): boolean {
  return DOCK_BEACH.ledges.some(l => toLine(l.line, x, z) < l.out + 18);
}

/** The two sides of the sand: the water's, and the one under the bank. */
function sides(): {tide: Array<Spot>; back: Array<Spot>} {
  const {sand, tide} = DOCK_BEACH;
  return {
    tide: sand.slice(tide[0], tide[1] + 1),
    back: [...sand.slice(tide[1]), ...sand.slice(0, tide[0] + 1)],
  };
}

/** Lays the sand at a slope, and cuts the bank behind it. The elevation data
 *  has the field running straight out to the tide. */
export function levelDockBeach(map: MapData): void {
  const B = DOCK_BEACH;
  const g = map.ground;
  const {tide, back} = sides();
  const xs = B.sand.map(p => p[0]);
  const zs = B.sand.map(p => p[1]);
  const post = (v: number, from: number): number =>
    Math.round((v - from) / g.cell);
  for (
    let j = post(Math.min(...zs) - B.reach, g.z0);
    j <= post(Math.max(...zs) + B.reach, g.z0);
    j++
  ) {
    for (
      let i = post(Math.min(...xs) - B.reach, g.x0);
      i <= post(Math.max(...xs) + B.reach, g.x0);
      i++
    ) {
      const x = g.x0 + i * g.cell;
      const z = g.z0 + j * g.cell;
      const n = j * g.width + i;
      const wet = toLine(tide, x, z);
      const dry = toLine(back, x, z);
      if (inside(B.sand, x, z)) {
        g.h[n] = B.top * (wet / (wet + dry));
      } else if (dry < wet && dry < B.reach) {
        g.h[n] = Math.min(g.h[n], B.top + 0.1 + dry * B.climb);
      }
    }
  }
}

export function buildDockBeach(streets: Streets): THREE.Object3D {
  const B = DOCK_BEACH;
  const lie = streets.top;
  const b = new MeshBuilder();
  b.bare(0.7);
  const random = rng(1650);
  const {rib, ledge, solid} = rock(b, random, B);
  for (const l of B.ledges) {
    ledge(l, B.ledgeTall);
  }

  // ---- what pokes through the sand ----------------------------------------
  for (const [x, z, spread, tall, many] of B.outcrops) {
    for (let k = 0; k < many; k++) {
      const turn = random() * Math.PI * 2;
      const far = Math.sqrt(random());
      const px = x + Math.cos(turn) * far * spread * 0.7;
      const pz = z + Math.sin(turn) * far * spread;
      rib(
        px,
        pz,
        lie(px, pz) - 0.1,
        2.4 + random() * 3.6,
        0.9 + random() * 1.3,
        tall * (1.1 - far * 0.8) * (0.6 + random() * 0.5),
        0.1,
      );
    }
  }
  const {tide, back} = sides();
  const {sand} = B;
  for (let k = 0; k < B.stones; k++) {
    // Tried at random over the sand, and kept mostly near the bank or the
    // tide: the middle is bare.
    const x = 623 + random() * 73;
    const z = 1082 + random() * 120;
    const edge = Math.min(toLine(back, x, z), toLine(tide, x, z) + 1.5);
    if (!inside(sand, x, z) || random() < edge / 5) {
      continue;
    }
    const size = 0.2 + random() * random() * 0.7;
    rib(x, z, lie(x, z) - 0.05, size * 2.2, size * 1.6, size * 0.8, 0.3);
  }
  solid();

  const rubble = new Paint(0x7d7568, LAYER.stone);
  wallAlong(b, B.wall, lie, 1, 0.5, rubble, null, 1.6);
  return b.tiles(townMaterial());
}
