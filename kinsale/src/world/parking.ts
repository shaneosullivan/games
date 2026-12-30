import * as THREE from "three";
import {PARKING, STREET} from "../config";
import {MeshBuilder, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {lanesIn} from "./carParks";
import {AREA_KINDS, MapData, heightAt} from "./mapData";
import {Streets} from "./streets";

// The painted bays of the car parks. They are empty: vehicles belong to
// whichever game is being played in the town, and not to the town.

export function buildParking(map: MapData, streets: Streets): THREE.Group {
  const {areas, ground} = map;
  // ---- car parks ----------------------------------------------------------
  const lines = new MeshBuilder({castShadow: false});
  lines.bare(0.7);
  const white = new THREE.Color(STREET.paint);
  const parking = AREA_KINDS.indexOf("parking");
  const roofs = buildingCells(map);
  for (let i = 0; i < areas.count; i++) {
    if (areas.meta.kind[i] !== parking) {
      continue;
    }
    const start = areas.starts[i];
    const n = areas.counts[i];
    // The bays run square to its longest side.
    let best = 0;
    let ux = 1;
    let uz = 0;
    let ox = 0;
    let oz = 0;
    for (let k = 0; k < n; k++) {
      const ax = areas.coords[(start + k) * 2];
      const az = areas.coords[(start + k) * 2 + 1];
      const bx = areas.coords[(start + ((k + 1) % n)) * 2];
      const bz = areas.coords[(start + ((k + 1) % n)) * 2 + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > best) {
        best = len;
        ux = (bx - ax) / len;
        uz = (bz - az) / len;
        ox = ax;
        oz = az;
      }
    }
    if (best < 6) {
      continue;
    }
    const inside = (x: number, z: number): boolean => {
      let is = false;
      for (let a = 0, b = n - 1; a < n; b = a++) {
        const x0 = areas.coords[(start + a) * 2];
        const z0 = areas.coords[(start + a) * 2 + 1];
        const x1 = areas.coords[(start + b) * 2];
        const z1 = areas.coords[(start + b) * 2 + 1];
        if (z0 > z !== z1 > z && x < x0 + ((z - z0) / (z1 - z0)) * (x1 - x0)) {
          is = !is;
        }
      }
      return is;
    };
    const ring = areas.coords.subarray(start * 2, (start + n) * 2);
    const xs = ring.filter((_, k) => k % 2 === 0);
    const zs = ring.filter((_, k) => k % 2 === 1);
    const onLane = lanesIn(
      map,
      Math.min(...xs),
      Math.min(...zs),
      Math.max(...xs),
      Math.max(...zs),
    );
    const vx = -uz;
    const vz = ux;
    const {bay, deep, aisle} = PARKING;
    // Rows in pairs, back to back, an aisle between each pair and the next.
    for (let row = -40; row <= 40; row++) {
      const pair = Math.floor(row / 2);
      const at =
        pair * (deep * 2 + aisle) +
        (row - pair * 2) * (deep + aisle) +
        deep / 2 +
        0.4;
      for (let c = -80; c <= 80; c++) {
        const mx = ox + ux * (c + 0.5) * bay + vx * at;
        const mz = oz + uz * (c + 0.5) * bay + vz * at;
        const fits = [
          [-0.46, -0.48],
          [0.46, -0.48],
          [0.46, 0.48],
          [-0.46, 0.48],
        ].every(([a, d]) => {
          const x = mx + ux * a * bay + vx * d * deep;
          const z = mz + uz * a * bay + vz * d * deep;
          // Hardly any of them are: so that is asked first.
          if (!inside(x, z) || roofs(x, z) || onLane(x, z)) {
            return false;
          }
          const spot = streets.at(x, z);
          return !spot || spot.d > 0.3;
        });
        if (!fits) {
          continue;
        }
        for (const e of [-0.5, 0.5]) {
          const px = mx + ux * e * bay;
          const pz = mz + uz * e * bay;
          const p = (d: number, s: number): THREE.Vector3 => {
            const x = px + vx * d * deep + ux * s * 0.05;
            const z = pz + vz * d * deep + uz * s * 0.05;
            return new THREE.Vector3(x, heightAt(ground, x, z) + 0.025, z);
          };
          lines.quad(
            p(-0.48, -1),
            p(-0.48, 1),
            p(0.48, 1),
            p(0.48, -1),
            UP,
            white,
          );
        }
      }
    }
  }

  return lines.tiles(townMaterial());
}

/** Whether a spot is under a roof, near enough. */
function buildingCells(map: MapData): (x: number, z: number) => boolean {
  const {buildings} = map;
  const cells = new Set<string>();
  for (let i = 0; i < buildings.count; i++) {
    const s = buildings.starts[i];
    const n = buildings.counts[i];
    for (let k = 0; k < n; k++) {
      const ax = buildings.coords[(s + k) * 2];
      const az = buildings.coords[(s + k) * 2 + 1];
      const bx = buildings.coords[(s + ((k + 1) % n)) * 2];
      const bz = buildings.coords[(s + ((k + 1) % n)) * 2 + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az)) || 1;
      for (let t = 0; t <= steps; t++) {
        const x = Math.floor((ax + ((bx - ax) * t) / steps) / 2);
        const z = Math.floor((az + ((bz - az) * t) / steps) / 2);
        cells.add(`${x},${z}`);
      }
    }
  }
  return (x, z) => cells.has(`${Math.floor(x / 2)},${Math.floor(z / 2)}`);
}
