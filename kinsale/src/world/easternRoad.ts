import * as THREE from "three";
import {EASTERN_ROAD, GARDEN} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {MapData, heightAt} from "./mapData";
import {railing, wallAlong} from "./planting";
import type {Streets} from "./streets";

// The way in to the house on the Eastern Road over the Lower Road: two white
// walls that curve in from the road to a gate, with a hedge along the top of
// each, and the drive going down between them. Walked in Street View, October
// 2025. The drive itself is on the map; world/grading.ts makes a level place
// for it, as the survey has only one steep bank there from road to road.

export function buildEasternRoad(map: MapData, streets: Streets): THREE.Group {
  const E = EASTERN_ROAD;
  const b = new MeshBuilder({cell: 80});
  b.bare(0.6);
  const lie = (x: number, z: number): number =>
    Math.max(heightAt(map.ground, x, z), streets.top(x, z));
  const white = new Paint(E.white, LAYER.render);
  const cope = new Paint(E.coping, LAYER.concrete);
  const leaf = new Paint(GARDEN.hedge, LAYER.foliage);
  for (const {line, tall, hedge} of E.walls) {
    wallAlong(b, line, lie, tall, E.thick, white, cope, 1.6);
    // Behind the wall, and in towards the garden: standing on the coping it
    // would look like a toy.
    const back = line.map(([x, z], k) => {
      const [px, pz] = line[Math.max(0, k - 1)];
      const [qx, qz] = line[Math.min(line.length - 1, k + 1)];
      const len = Math.hypot(qx - px, qz - pz) || 1;
      const by = hedge.in;
      return [x - ((qz - pz) / len) * by, z + ((qx - px) / len) * by] as const;
    });
    wallAlong(b, back, lie, tall + hedge.over, hedge.thick, leaf, null, 1);
  }
  for (const [x, z] of E.piers) {
    const y = lie(x, z);
    const {wide, tall, cap} = E.pier;
    b.box(x, y - 1, z, 1, 0, wide, wide, tall + 1, white);
    b.box(x, y + tall, z, 1, 0, wide + cap, wide + cap, 0.1, cope);
    b.box(x, y + tall + 0.1, z, 1, 0, wide * 0.7, wide * 0.7, 0.08, cope);
  }
  for (const [strip, paint] of [
    [E.tarmac, new Paint(E.colors.tarmac, LAYER.tarmac)],
    [E.chippings, new Paint(E.colors.chippings, LAYER.gravel)],
  ] as const) {
    for (let k = 0; k + 1 < strip.length; k++) {
      const [p, q] = [strip[k], strip[k + 1]];
      const most = (i: number): number =>
        Math.hypot(q[i] - p[i], q[i + 1] - p[i + 1]);
      const wide = (r: ReadonlyArray<number>): number =>
        Math.hypot(r[2] - r[0], r[3] - r[1]);
      const rows = Math.ceil(Math.max(most(0), most(2)) / E.piece);
      const cols = Math.ceil(Math.max(wide(p), wide(q)) / E.piece);
      const at = (row: number, col: number): THREE.Vector3 => {
        const side = (i: number): number => {
          const a = p[i] + ((q[i] - p[i]) * row) / rows;
          const c = p[i + 2] + ((q[i + 2] - p[i + 2]) * row) / rows;
          return a + ((c - a) * col) / cols;
        };
        const [x, z] = [side(0), side(1)];
        return new THREE.Vector3(x, lie(x, z) + E.proud, z);
      };
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          b.quad(
            at(r, c),
            at(r, c + 1),
            at(r + 1, c + 1),
            at(r + 1, c),
            UP,
            paint,
          );
        }
      }
    }
  }
  // Both leaves of the gate stand open, back against the hedge.
  for (const leafLine of E.leaves) {
    railing(b, leafLine, lie, "iron", E.gate);
  }
  return b.tiles(townMaterial());
}
