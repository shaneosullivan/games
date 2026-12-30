import * as THREE from "three";
import {LAY_BY, ROADS, ROAD_WALLS} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {lineAt, nudge} from "./grading";
import {Grid, MapData, heightAt} from "./mapData";
import {bunch} from "./outside";
import {wallAlong} from "./planting";
import {ringDistance} from "./ring";
import {type Streets, maskCell} from "./streets";

// The top of Saint John's Hill, on the side of the Municipal Hall, from Street
// View (October 2025) and the satellite picture. The grass behind the low wall
// there is level with the road, and so is the lay-by below it, which has the
// tall old wall of the garden round the back of it. The survey had the hill
// falling away from the edge of the road to the car park instead, into a ditch.
//
// The ground is only known every five metres, too few for a strip this narrow
// between a bank and a drop, so what is seen and driven on is laid over it.

/** Brings the ground beside the road up level with it. */
export function levelLayBy(map: MapData, smooth: Grid): void {
  const {road, ring, under, near, passes, give} = LAY_BY;
  const g = map.ground;
  const edge = ring.flat();
  const line = road.map(
    ([x, z]) => [x, z, heightAt(smooth, x, z) + ROADS.lift - under] as const,
  );
  const xs = ring.map(p => p[0]);
  const zs = ring.map(p => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  for (let k = 0; k < g.h.length; k++) {
    const x = g.x0 + (k % g.width) * g.cell;
    const z = g.z0 + Math.floor(k / g.width) * g.cell;
    if (x < x0 - near || x > x1 + near || z < z0 - near || z > z1 + near) {
      continue;
    }
    if (ringDistance(edge, x, z) < near) {
      g.h[k] = lineAt(line, x, z).y;
    }
  }
  // The ground is only known every five metres, so the posts are moved until
  // what hangs between them is right: as in levelBrickLane.
  for (let pass = 0; pass < passes; pass++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (ringDistance(edge, x, z) === 0) {
          const out = lineAt(line, x, z).y - heightAt(g, x, z);
          nudge(g, x, z, give * out);
        }
      }
    }
  }
}

/** Where a spot is by the road: how far along, how far out to the side, and
 *  how far out what is laid there goes. */
function beside(x: number, z: number): {out: number; most: number} {
  const {road} = LAY_BY;
  let best = {out: Infinity, most: 0};
  let gone = 0;
  for (let k = 0; k + 1 < road.length; k++) {
    const [ax, az] = road[k];
    const [bx, bz] = road[k + 1];
    const long = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
    const s = (x - ax) * ux + (z - az) * uz;
    const out = (x - ax) * uz - (z - az) * ux;
    if (s >= 0 && s <= long && out > 0 && out < best.out) {
      best = {out, most: wideAt(gone + s)};
    }
    gone += long;
  }
  return best;
}

/** How far out from the middle of the road it goes, so far along. */
function wideAt(s: number): number {
  const {wide} = LAY_BY;
  if (s < wide[0][0] || s > wide[wide.length - 1][0]) {
    return 0;
  }
  const k = Math.max(
    1,
    wide.findIndex(([at]) => at >= s),
  );
  const [[a, p], [b, q]] = [wide[k - 1], wide[k]];
  return p + ((q - p) * (s - a)) / (b - a);
}

/** Cuts the ground away underneath, as it is under a road; and the grass that
 *  grows on it. Before the ground is built, which reads the same picture. */
export function clearLayBy(ground: Grid, picture: THREE.DataTexture): void {
  const data = picture.image.data as unknown as Uint8Array;
  const {width} = picture.image;
  const s = maskCell();
  const xs = LAY_BY.ring.map(p => p[0]);
  const zs = LAY_BY.ring.map(p => p[1]);
  const at = (v: number, from: number): number => Math.round((v - from) / s);
  const [i0, i1] = [Math.min(...xs) - 5, Math.max(...xs) + 5].map(x =>
    at(x, ground.x0),
  );
  const [j0, j1] = [Math.min(...zs) - 5, Math.max(...zs) + 5].map(z =>
    at(z, ground.z0),
  );
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const {out, most} = beside(ground.x0 + i * s, ground.z0 + j * s);
      if (most > 0) {
        const far = THREE.MathUtils.clamp((out - most + 2.3) / 6, 0, 1) * 255;
        const n = j * width + i;
        data[n] = Math.min(data[n], Math.round(far));
      }
    }
  }
  picture.needsUpdate = true;
}

export function buildLayBy(map: MapData, streets: Streets): THREE.Group {
  const {road, wide, edge, piece, below, eases, color, walls} = LAY_BY;
  const b = new MeshBuilder({cell: 80});
  b.bare(0.6);
  const tarmac = new Paint(color, LAYER.tarmac);

  // Level with the road straight across, from just under the edge of it; and at
  // the back down to the grass, where there is no wall in front of that.
  const rows: Array<Array<THREE.Vector3>> = [];
  let gone = 0;
  for (let k = 0; k + 1 < road.length; k++) {
    const [ax, az] = road[k];
    const [bx, bz] = road[k + 1];
    const long = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
    const n = Math.ceil(long / piece);
    for (let m = 0; m <= n; m++) {
      const s = (long * m) / n;
      const most = wideAt(gone + s);
      if (most === 0) {
        continue;
      }
      const [x, z] = [ax + ux * s, az + uz * s];
      const y = streets.top(x + uz * edge, z - ux * edge) - below;
      const across = Math.ceil((wide[2][1] - edge) / piece);
      rows.push(
        Array.from({length: across + 1}, (_, c) => {
          const out = edge + ((most - edge) * c) / across;
          const [px, pz] = [x + uz * out, z - ux * out];
          const low = heightAt(map.ground, px, pz) + 0.03;
          const down = THREE.MathUtils.smoothstep(out, most - eases, most);
          return new THREE.Vector3(px, y + (low - y) * down, pz);
        }),
      );
    }
    gone += long;
  }
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let c = 0; c + 1 < rows[r].length; c++) {
      const [p, q] = [rows[r], rows[r + 1]];
      b.quad(p[c], q[c], q[c + 1], p[c + 1], UP, tarmac);
      decks.quad(p[c], q[c], q[c + 1], p[c + 1]);
    }
  }

  const lie = (x: number, z: number): number => {
    const y = Math.max(heightAt(map.ground, x, z), streets.top(x, z));
    return Math.max(y, decks.top(x, z, y + 1.5));
  };
  const random = rng(6120);
  for (const {face, tall, deep, ivy, line} of walls) {
    const {color: stone, layer, thick, coping} = ROAD_WALLS.faces[face];
    const cope = coping === null ? null : new Paint(coping, LAYER.concrete);
    wallAlong(b, line, lie, tall, thick, new Paint(stone, layer), cope, deep);
    for (let k = 0; ivy && k + 1 < line.length; k++) {
      // All along the top, and none of it in flower.
      const [[ax, az], [bx, bz]] = [line[k], line[k + 1]];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.45);
      for (let m = 0; m < n; m++) {
        const x = ax + ((bx - ax) * (m + 0.5)) / n;
        const z = az + ((bz - az) * (m + 0.5)) / n;
        const p = {x, y: lie(x, z) + tall - 0.1 + random() * 0.15, z};
        bunch(b, p, [0.4, 0.26 + random() * 0.1, 0.4], random, 0);
      }
    }
  }
  return b.tiles(townMaterial());
}
