import * as THREE from "three";
import {PONDS} from "../config";
import type {MapData} from "./mapData";

// Fresh water up in the fields. It does not move and nothing sails on it, so
// it is a still dark sheet with the sky in it, and not the sea's shader.

export function buildPonds(map: MapData): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: PONDS.color,
    roughness: PONDS.roughness,
    metalness: 0,
    transparent: true,
    opacity: PONDS.opacity,
  });
  for (const {level, ring} of map.ponds) {
    const mx = ring.reduce((sum, p) => sum + p[0], 0) / ring.length;
    const mz = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
    // A little past its edge, so that the ground draws the bank and not the
    // corners of the outline.
    const shape = new THREE.Shape(
      ring.map(
        ([x, z]) =>
          new THREE.Vector2(
            (x - mx) * PONDS.spread + mx,
            -((z - mz) * PONDS.spread + mz),
          ),
      ),
    );
    const sheet = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.y = level;
    sheet.receiveShadow = true;
    group.add(sheet);
  }
  return group;
}
