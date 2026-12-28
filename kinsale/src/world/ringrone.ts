import * as THREE from "three";
import {RINGRONE} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {wallBetween} from "./openings";
import {pipe} from "./steps";
import type {Streets} from "./streets";

// The way in to the stables at Ringrone: a pair of galvanised field gates
// across it, meeting in the middle, and the worn tarmac in through them. The
// hedge on either side is a line in tools/build-map.mjs. Off a satellite
// picture; Street View (2009) is from before there was a gate.

export function buildRingrone(streets: Streets): THREE.Object3D {
  const R = RINGRONE;
  const lie = streets.top;
  const b = new MeshBuilder();
  b.bare(0.45);
  const steel = new THREE.Color(R.steel);
  const foot = Math.max(lie(...R.gate[0]), lie(...R.gate[1]));
  const {f, wide} = wallBetween(b, R.gate[0], R.gate[1], foot);
  for (const u of [0, wide]) {
    pipe(b, f.at(u, 0, -0.8), f.at(u, 0, R.tall + 0.25), 0.07, steel);
  }
  const mid = wide / 2;
  for (const [hinge, end] of [
    [0.12, mid - 0.04],
    [wide - 0.12, mid + 0.04],
  ]) {
    const low = 0.12;
    const top = R.tall;
    for (const u of [hinge, end]) {
      pipe(b, f.at(u, 0, low), f.at(u, 0, top), 0.025, steel);
    }
    for (let k = 0; k < R.bars; k++) {
      // Closer together at the bottom, as on the gates into the fields.
      const y = low + (top - low) * Math.pow(k / (R.bars - 1), 1.25);
      pipe(b, f.at(hinge, 0, y), f.at(end, 0, y), 0.02, steel);
    }
    const half = (hinge + end) / 2;
    pipe(b, f.at(half, 0.03, low), f.at(half, 0.03, top), 0.016, steel);
    pipe(b, f.at(hinge, 0.03, low), f.at(half, 0.03, top), 0.016, steel);
    pipe(b, f.at(end, 0.03, low), f.at(half, 0.03, top), 0.016, steel);
  }

  // Laid over whichever is higher, road or yard, so there is no step in it.
  const ground = new Paint(R.ground, LAYER.gravel);
  const [rows, across] = [22, 8];
  const spot = (r: number, c: number): THREE.Vector3 => {
    const d = -R.out + ((R.out + R.inside) * r) / rows;
    // Wider where it meets the road, for turning in.
    const flare = Math.max(0, -d / R.out) * 1.1;
    const u = -flare + ((wide + flare * 2) * c) / across;
    const p = f.at(u, d, 0);
    p.y = lie(p.x, p.z) + 0.05;
    return p;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < across; c++) {
      b.quad(
        spot(r, c),
        spot(r, c + 1),
        spot(r + 1, c + 1),
        spot(r + 1, c),
        UP,
        ground,
      );
    }
  }
  return b.tiles(townMaterial());
}
