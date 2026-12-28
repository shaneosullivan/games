import * as THREE from "three";
import {DOCK_BEACH} from "../config";
import {MeshBuilder, Paint, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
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
  const slate = new THREE.Color(B.slate);
  const tan = new THREE.Color(B.tan);

  /** Rock is under weed where the tide gets to it. */
  const skin = (pale: number, y: number): THREE.Color => {
    const c =
      y < 0.35
        ? new THREE.Color(B.weed)
        : slate.clone().lerp(tan, Math.min(1, pale * (0.6 + random() * 0.7)));
    return vary(new Paint(c, LAYER.rock), random, 0.1);
  };

  /** One bed of the rock: a long rib, sloping up one side and broken off
   *  steep down the other, its top uneven and its ends tapered. */
  const rib = (
    x: number,
    z: number,
    y: number,
    long: number,
    wide: number,
    tall: number,
    pale: number,
  ): void => {
    const turn = (random() - 0.5) * 0.2;
    const [sx, sz] = B.strike;
    const dx = sx * Math.cos(turn) - sz * Math.sin(turn);
    const dz = sx * Math.sin(turn) + sz * Math.cos(turn);
    const n = Math.max(3, Math.round(long / 1.7));
    const rows = Array.from({length: n + 1}, (_, k) => {
      const t = k / n - 0.5;
      const full = k === 0 || k === n ? 0.25 : 0.7 + random() * 0.45;
      const w = wide * (k === 0 || k === n ? 0.6 : 0.85 + random() * 0.3);
      const at = (across: number, up: number): THREE.Vector3 =>
        new THREE.Vector3(
          x + dx * t * long - dz * across,
          y + up,
          z + dz * t * long + dx * across,
        );
      return [
        at(-w * 0.6, -0.7),
        at(-w * 0.45, tall * full * 0.45),
        at(w * 0.3, tall * full),
        at(w * 0.5, -0.7),
      ];
    });
    const color = skin(pale, y + tall * 0.6);
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      for (let r = 0; r < 3; r++) {
        const [p, q, s, t] = [
          rows[k][r],
          rows[k + 1][r],
          rows[k + 1][r + 1],
          rows[k][r + 1],
        ];
        const normal = e1
          .subVectors(q, p)
          .cross(e2.subVectors(t, p))
          .normalize()
          .clone();
        const side = r === 0 ? -1 : r === 2 ? 1 : 0;
        const facing = side
          ? (-dz * normal.x + dx * normal.z) * side
          : normal.y;
        b.quad(p, q, s, t, facing < 0 ? normal.negate() : normal, color);
      }
    }
  };

  // ---- the ledges ---------------------------------------------------------
  for (const {line, side, out, pale} of B.ledges) {
    for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k];
      const [bx, bz] = line[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const ox = (-(bz - az) / len) * side;
      const oz = ((bx - ax) / len) * side;
      const many = Math.round((len * out) / 5.5);
      for (let c = 0; c < many; c++) {
        const t = random();
        const far = random();
        const x = ax + (bx - ax) * t + ox * (far * out - 0.5);
        const z = az + (bz - az) * t + oz * (far * out - 0.5);
        const y = B.ledgeTall * (1 - far) ** 1.3 - 0.35;
        rib(
          x,
          z,
          y,
          3.5 + random() * 6,
          1.2 + random() * 1.8,
          0.35 + random() * 0.55,
          pale,
        );
      }
    }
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

  const rubble = new Paint(0x7d7568, LAYER.stone);
  wallAlong(b, B.wall, lie, 1, 0.5, rubble, null, 1.6);
  return b.tiles(townMaterial());
}
