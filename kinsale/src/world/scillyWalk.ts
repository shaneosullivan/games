import * as THREE from "three";
import {ROADS, WALK} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {MapData, NO_NAME, heightAt} from "./mapData";
import type {Shore} from "./shore";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The water side of the Scilly Walk: a low wall the whole way along it, with
// a stouter round-topped pier every few steps, and galvanised railings where
// the drop is worst. Walked in Street View from the slip to Ardbrack.

/** The Walk as one line, from Scilly out. The map has it in pieces. */
function theWalk(map: MapData): Array<THREE.Vector2> {
  const {roads} = map;
  const parts: Array<Array<THREE.Vector2>> = [];
  for (let i = 0; i < roads.count; i++) {
    const name = roads.meta.name[i];
    if (name === NO_NAME || map.names[name] !== WALK.name) {
      continue;
    }
    const s = roads.starts[i];
    parts.push(
      Array.from(
        {length: roads.counts[i]},
        (_, k) =>
          new THREE.Vector2(
            roads.coords[(s + k) * 2],
            roads.coords[(s + k) * 2 + 1],
          ),
      ),
    );
  }
  for (const p of parts) {
    if (p[0].x > p[p.length - 1].x) {
      p.reverse();
    }
  }
  return parts.sort((a, b) => a[0].x - b[0].x).flat();
}

export function buildScillyWalk(
  map: MapData,
  streets: Streets,
  shore: Shore,
): THREE.Group {
  const b = new MeshBuilder();
  b.bare(0.7);
  const random = rng(5138);
  const concrete = new Paint(WALK.concrete, LAYER.concrete);
  const rubble = new Paint(WALK.rubble, LAYER.stone);
  const steel = new THREE.Color(WALK.steel);
  const line = theWalk(map);
  let walked = 0;
  let last: {x: number; z: number; y: number} | null = null;

  for (let k = 0; k + 1 < line.length; k++) {
    const p = line[k];
    const q = line[k + 1];
    const len = p.distanceTo(q);
    if (len < 0.05) {
      continue;
    }
    const steps = Math.max(1, Math.round(len / WALK.step));
    for (let s = 0; s < steps; s++) {
      const m = p.clone().lerp(q, (s + 0.5) / steps);
      const d = q.clone().sub(p).divideScalar(len);
      // Whichever side the water is.
      const side =
        shore.inland(m.x - d.y * 5, m.y + d.x * 5) <
        shore.inland(m.x + d.y * 5, m.y - d.x * 5)
          ? 1
          : -1;
      const road = streets.at(m.x, m.y);
      const half = (road ? -road.d : 0) + WALK.off;
      const off = Math.min(ROADS.widths[2], Math.max(1, half));
      const x = m.x - d.y * side * off;
      const z = m.y + d.x * side * off;
      const other = streets.at(x, z);
      const y = heightAt(map.ground, x, z);
      if (
        x < WALK.from ||
        x > WALK.to ||
        (other && other.d < 0.1) ||
        shore.inland(x, z) > WALK.nearWater
      ) {
        last = null;
        continue;
      }
      const here = {x, z, y};
      if (last) {
        piece(last, here);
      }
      last = here;
    }
  }

  function piece(
    p: {x: number; z: number; y: number},
    q: {x: number; z: number; y: number},
  ): void {
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    if (len > WALK.step * 3 || len < 0.05) {
      return;
    }
    const dx = (q.x - p.x) / len;
    const dz = (q.z - p.z) / len;
    const railed = WALK.railings.some(([x0, x1]) => p.x > x0 && p.x < x1);
    const old = p.x > WALK.rubbleFrom;
    const tall = railed ? WALK.kerb : WALK.tall;
    const thick = old ? WALK.thick + 0.08 : WALK.thick;
    const paint = vary(old ? rubble : concrete, random, 0.05);
    const at = (
      e: {x: number; z: number; y: number},
      o: number,
      y: number,
    ): THREE.Vector3 => new THREE.Vector3(e.x - dz * o, e.y + y, e.z + dx * o);
    // Section through it: straight sides and, on the newer part, a top like
    // half a pipe.
    const h = thick / 2;
    const section: Array<[number, number]> =
      old || railed
        ? [
            [-h, -0.6],
            [-h, tall],
            [h, tall],
            [h, -0.6],
          ]
        : [
            [-h, -0.6],
            [-h, tall - h],
            [-h * 0.7, tall - h * 0.3],
            [0, tall],
            [h * 0.7, tall - h * 0.3],
            [h, tall - h],
            [h, -0.6],
          ];
    for (let c = 0; c + 1 < section.length; c++) {
      const [o0, y0] = section[c];
      const [o1, y1] = section[c + 1];
      const n = {x: dz * (y1 - y0), y: o1 - o0, z: -dx * (y1 - y0)};
      // Sideways is -dz, dx: the outside of a line going up is behind it.
      b.quad(
        at(p, o0, y0),
        at(q, o0, y0),
        at(q, o1, y1),
        at(p, o1, y1),
        n,
        paint,
      );
    }
    const every = railed ? WALK.postEvery : WALK.pierEvery;
    const due = Math.floor((walked + len) / every) > Math.floor(walked / every);
    if (railed) {
      for (const [up, size] of [
        [WALK.rail, 0.05],
        [WALK.kerb + 0.1, 0.035],
      ]) {
        for (const [o0, y0, o1, y1, n] of [
          [-size, up, size, up, UP],
          [-size, up - size, -size, up, {x: dz, y: 0, z: -dx}],
          [size, up - size, size, up, {x: -dz, y: 0, z: dx}],
        ] as const) {
          b.quad(
            at(p, o0, y0),
            at(q, o0, y0),
            at(q, o1, y1),
            at(p, o1, y1),
            n,
            steel,
          );
        }
      }
      for (let a = 0; a < len; a += WALK.barEvery) {
        const t = a / len;
        b.box(
          p.x + dx * a,
          p.y + (q.y - p.y) * t + WALK.kerb,
          p.z + dz * a,
          dx,
          dz,
          0.018,
          0.018,
          WALK.rail - WALK.kerb,
          steel,
        );
      }
      if (due) {
        b.box(p.x, p.y, p.z, dx, dz, 0.07, 0.07, WALK.rail + 0.04, steel);
      }
    } else if (due && !old) {
      drum(b, p.x, p.y - 0.4, p.z, 0.27, 0.27, tall + 0.44, 12, paint);
      drum(b, p.x, p.y + tall + 0.04, p.z, 0.27, 0.13, 0.12, 12, paint);
    }
    walked += len;
  }
  return b.tiles(townMaterial());
}
