import * as THREE from "three";
import {SCHOOL_GROUNDS} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {Buildings} from "./buildings";
import {MapData, heightAt} from "./mapData";
import {along, wallAlong} from "./planting";
import {stems} from "./stems";
import {pipe} from "./steps";

// What stands on the ground round the two schools: the mesh fences round
// their yards, the floodlights over the hard court beside the running track,
// and the white wall between one school and the other. The ground itself is
// in tools/build-map.mjs, and the running track in world/school.ts.

export function buildSchoolGrounds(
  map: MapData,
  index: Buildings["index"],
): THREE.Group {
  const S = SCHOOL_GROUNDS;
  const b = new MeshBuilder();
  b.bare(0.4);
  const lie = (x: number, z: number): number => heightAt(map.ground, x, z);
  for (const {line, tall, color} of S.fences) {
    const steel = new THREE.Color(color);
    along(line, S.post, lie, (p, q) => {
      const up = (e: THREE.Vector3, y: number): THREE.Vector3 =>
        e.clone().setY(e.y + y);
      for (const e of [p, q]) {
        pipe(b, up(e, -0.2), up(e, tall), 0.035, steel);
      }
      // Welded mesh: wires along it, and thinner ones up it.
      for (let y = 0.06; y <= tall; y += S.mesh) {
        pipe(b, up(p, y), up(q, y), 0.006, steel);
      }
      const n = Math.round(p.distanceTo(q) / S.mesh);
      for (let k = 1; k < n; k++) {
        const m = p.clone().lerp(q, k / n);
        pipe(b, m, up(m, tall), 0.005, steel);
      }
    });
  }
  wallAlong(
    b,
    S.wall,
    lie,
    1.1,
    0.25,
    new Paint(0xeceae3, LAYER.render),
    new Paint(0xc8c6bf, LAYER.concrete),
  );
  // Each light: a pole, a bar across it, and four lamps looking at the court.
  const pole = new THREE.Color(S.lights.pole);
  const lamp = new THREE.Color(0xe8ebec);
  const [mx, mz] = S.lights.lookAt;
  for (const [x, z] of S.lights.at) {
    const y = lie(x, z);
    const len = Math.hypot(mx - x, mz - z);
    const dx = (mx - x) / len;
    const dz = (mz - z) / len;
    const high = S.lights.tall;
    stems.add(x, z, 0.09, y + high);
    pipe(
      b,
      new THREE.Vector3(x, y - 0.3, z),
      new THREE.Vector3(x, y + high, z),
      0.09,
      pole,
    );
    b.box(x, y + high, z, -dz, dx, 2.6, 0.08, 0.1, pole);
    for (const o of [-1.1, -0.38, 0.38, 1.1]) {
      const lx = x - dz * o + dx * 0.14;
      const lz = z + dx * o + dz * 0.14;
      b.box(lx, y + high + 0.05, lz, -dz, dx, 0.48, 0.2, 0.36, pole);
      b.box(
        lx + dx * 0.11,
        y + high + 0.09,
        lz + dz * 0.11,
        -dz,
        dx,
        0.4,
        0.02,
        0.28,
        lamp,
      );
    }
  }
  // Rooflights: a pale kerb and a dome on each.
  const R = S.rooflights;
  const [rx, rz] = R.at[3];
  const block = index
    .filter(e => Math.hypot(e.x - rx, e.z - rz) < 20)
    .sort(
      (p, q) => Math.hypot(p.x - rx, p.z - rz) - Math.hypot(q.x - rx, q.z - rz),
    )[0];
  if (block) {
    for (const [x, z] of R.at) {
      const y = block.floor + R.up;
      b.box(x, y - 0.2, z, 1, 0.06, R.size, R.size, 0.45, pole);
      b.box(x, y + 0.25, z, 1, 0.06, R.size - 0.2, R.size - 0.2, 0.14, lamp);
    }
  }
  return b.tiles(townMaterial());
}
