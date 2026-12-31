import * as THREE from "three";
import {MeshBuilder} from "../render/builder";
import {Face} from "./frame";
import {sash} from "./openings";
import {wallAlong} from "./planting";
import {solids} from "./solids";

// Two things that the places at the top of Barrack Hill have in common: walls
// that nobody can walk through, and plain modern windows.

export type Spot = readonly [number, number];
export type Lie = (x: number, z: number) => number;

/** A wall along a line that follows the ground, and is solid. */
export function solidWall(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  lie: Lie,
  tall: number,
  thick: number,
  face: THREE.Color,
  coping: THREE.Color | null,
  deep = 0.8,
): void {
  wallAlong(b, line, lie, tall, thick, face, coping, deep);
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k];
    const [cx, cz] = line[k + 1];
    const long = Math.sqrt((cx - ax) ** 2 + (cz - az) ** 2) || 1;
    const nx = ((az - cz) / long) * (thick / 2);
    const nz = ((cx - ax) / long) * (thick / 2);
    solids.add(
      [
        {x: ax + nx, z: az + nz},
        {x: cx + nx, z: cz + nz},
        {x: cx - nx, z: cz - nz},
        {x: ax - nx, z: az - nz},
      ],
      (x, z) => lie(x, z) + tall,
    );
  }
}

/** A window of big panes in a thin frame, from one side to the other. */
export function pane(
  b: MeshBuilder,
  face: Face,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  across: number,
  frame: THREE.Color,
  sill: THREE.Color | null = null,
): void {
  sash(b, face, {
    at: (u0 + u1) / 2,
    sill: y0,
    wide: u1 - u0,
    tall: y1 - y0,
    panes: [across, 1],
    frame,
    ...(sill ? {rim: 0.02, stone: sill, ledge: true} : {}),
  });
}
