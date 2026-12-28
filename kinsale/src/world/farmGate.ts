import * as THREE from "three";
import {FARM_GATE} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {MapData, heightAt} from "./mapData";
import {along, wallAlong} from "./planting";
import type {Streets} from "./streets";

// The way in to the farm at the top of Compass Hill, off a photograph taken
// in front of it: a sliding gate of dark boards across the drive, between two
// new stone walls that curve in from the road; and the round-roofed barn
// behind.

export function buildFarmGate(map: MapData, streets: Streets): THREE.Group {
  const F = FARM_GATE;
  const b = new MeshBuilder();
  b.bare(0.6);
  const lie = (x: number, z: number): number =>
    Math.max(heightAt(map.ground, x, z), streets.top(x, z));
  const stone = new Paint(F.stone, LAYER.stacked);
  for (const line of F.walls) {
    wallAlong(b, line, lie, F.tall, F.thick, stone, null);
  }

  // The gate, level along the top and hung a hand above the drive.
  const [ax, az] = F.gate[0];
  const [bx, bz] = F.gate[1];
  const len = Math.hypot(bx - ax, bz - az);
  const dx = (bx - ax) / len;
  const dz = (bz - az) / len;
  const low = Math.max(
    lie(ax, az),
    lie(bx, bz),
    lie((ax + bx) / 2, (az + bz) / 2),
  );
  const y = low + 0.06;
  const steel = new THREE.Color(F.steel);
  const boards = Math.round(len / F.board);
  for (let k = 0; k < boards; k++) {
    const t = (k + 0.5) / boards;
    const shade = 0.82 + ((k * 7) % 5) * 0.08;
    const wood = new Paint(
      new THREE.Color(F.wood).multiplyScalar(shade),
      LAYER.boards,
    );
    b.box(
      ax + (bx - ax) * t,
      y,
      az + (bz - az) * t,
      dx,
      dz,
      len / boards - 0.012,
      0.035,
      F.gateTall,
      wood,
    );
  }
  const mx = (ax + bx) / 2;
  const mz = (az + bz) / 2;
  for (const up of [0, F.gateTall / 2, F.gateTall - 0.03]) {
    b.box(mx, y + up, mz, dx, dz, len, 0.09, 0.07, steel);
  }
  for (const [x, z] of F.gate) {
    b.box(x, low - 0.4, z, dx, dz, 0.12, 0.14, F.gateTall + 0.6, steel);
  }

  // A slate with the name on it on each wall, facing the road, and a lamp.
  for (const [x, z, nx, nz] of F.plates) {
    const at = lie(x, z);
    b.box(x, at + 1.15, z, -nz, nx, 0.75, 0.05, 0.42, new THREE.Color(F.slate));
    b.box(
      x - nz * 0.9,
      at + 1.6,
      z + nx * 0.9,
      -nz,
      nx,
      0.16,
      0.16,
      0.24,
      steel,
    );
  }

  // Dark chippings from the road to the gate.
  const gravel = new Paint(F.gravel, LAYER.gravel);
  const rows = 28;
  for (let k = 0; k < rows; k++) {
    const on = (row: number, side: 0 | 1): THREE.Vector3 => {
      const t = row / rows;
      const [px, pz] = F.apron[side];
      const [qx, qz] = F.gate[side];
      const x = px + (qx - px) * t;
      const z = pz + (qz - pz) * t;
      return new THREE.Vector3(x, lie(x, z) + 0.05, z);
    };
    for (let c = 0; c < 14; c++) {
      const mid = (row: number, s: number): THREE.Vector3 => {
        const p = on(row, 0).lerp(on(row, 1), s / 14);
        p.y = lie(p.x, p.z) + 0.1;
        return p;
      };
      b.quad(
        mid(k, c),
        mid(k, c + 1),
        mid(k + 1, c + 1),
        mid(k + 1, c),
        UP,
        gravel,
      );
    }
  }
  barn(b, map);
  return b.tiles(townMaterial(), {cell: 80});
}

/** The barn: one bent sheet of tin from eave to eave. */
function barn(b: MeshBuilder, map: MapData): void {
  const B = FARM_GATE.barn;
  const [a, c] = B.along;
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const d = {x: (c[0] - a[0]) / len, z: (c[1] - a[1]) / len};
  const n = {x: -d.z, z: d.x};
  const foot = Math.min(
    heightAt(map.ground, a[0], a[1]),
    heightAt(map.ground, c[0], c[1]),
  );
  const tin = new Paint(B.color, LAYER.corrugated);
  const wall = new Paint(B.wall, LAYER.corrugated);
  const at = (
    e: readonly [number, number],
    o: number,
    up: number,
  ): THREE.Vector3 =>
    new THREE.Vector3(e[0] + n.x * o, foot + up, e[1] + n.z * o);
  const w = B.wide / 2;
  const arc = (t: number): [number, number] => {
    const turn = Math.PI * t;
    return [-Math.cos(turn) * w, B.eave + Math.sin(turn) * B.rise];
  };
  const bends = 14;
  for (const s of [-1, 1]) {
    b.quad(
      at(a, w * s, -1),
      at(c, w * s, -1),
      at(c, w * s, B.eave),
      at(a, w * s, B.eave),
      {x: n.x * s, y: 0, z: n.z * s},
      wall,
    );
  }
  for (let k = 0; k < bends; k++) {
    const [o0, y0] = arc(k / bends);
    const [o1, y1] = arc((k + 1) / bends);
    const m = Math.PI * ((k + 0.5) / bends);
    const out = {
      x: -Math.cos(m) * n.x,
      y: Math.sin(m) * 1.4,
      z: -Math.cos(m) * n.z,
    };
    b.quad(
      at(a, o0, y0),
      at(c, o0, y0),
      at(c, o1, y1),
      at(a, o1, y1),
      out,
      tin,
    );
    for (const [e, s] of [
      [a, -1],
      [c, 1],
    ] as const) {
      b.quad(
        at(e, o0, -1),
        at(e, o1, -1),
        at(e, o1, y1),
        at(e, o0, y0),
        {x: d.x * s, y: 0, z: d.z * s},
        wall,
      );
    }
  }
  // The big doors, in the end toward the gate.
  along(
    [
      [a[0] - d.x * 0.06 - n.x * 2.6, a[1] - d.z * 0.06 - n.z * 2.6],
      [a[0] - d.x * 0.06 + n.x * 2.6, a[1] - d.z * 0.06 + n.z * 2.6],
    ],
    2.6,
    () => foot,
    (p, q) => {
      const x = (p.x + q.x) / 2;
      const z = (p.z + q.z) / 2;
      b.box(
        x,
        foot - 0.3,
        z,
        n.x,
        n.z,
        2.55,
        0.1,
        4.1,
        new Paint(B.door, LAYER.corrugated),
      );
    },
  );
}
