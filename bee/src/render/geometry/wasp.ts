import * as THREE from "three";
import {WASP} from "../../config";
import {characterToon, wingToon} from "../materials";
import {modelGeometry} from "../models";

export interface WaspModel {
  group: THREE.Group;
  /** `speed01` is 0..1 of top speed; `menace` 0..1 sharpens the pose. */
  animate(elapsed: number, speed01: number, menace: number): void;
}

/**
 * The wasp. Everything the bee isn't: a pinched waist, a pointed abdomen, a
 * brow, swept wings and red eyes. It reads as "not one of us" at a glance,
 * which matters when it's a speck across the meadow.
 */
export function createWasp(): WaspModel {
  const group = new THREE.Group();
  group.scale.setScalar(WASP.scale);

  const body = new THREE.Mesh(modelGeometry("wasp"), characterToon());
  body.castShadow = true;
  group.add(body);

  const wings: Array<THREE.Object3D> = [];
  const wingSigns: Array<number> = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Object3D();
    pivot.position.set(sx * 0.1, 0.24, -0.02);
    // The mirror sign lives in scale.x — never overwrite it with setScalar.
    pivot.scale.set(sx, 1, 1);
    pivot.add(new THREE.Mesh(modelGeometry("waspWing"), wingToon()));
    group.add(pivot);
    wings.push(pivot);
    wingSigns.push(sx);
  }

  return {
    group,
    animate(elapsed, speed01, menace) {
      const flap = Math.sin(elapsed * Math.PI * 2 * 26);
      const spread = 0.3 + speed01 * 0.4;
      for (let i = 0; i < wings.length; i++) {
        wings[i].rotation.z = wingSigns[i] * (0.1 + flap * spread);
        wings[i].rotation.y = wingSigns[i] * flap * 0.1;
      }
      // Hunches forward as it commits to a chase.
      body.rotation.x = 0.1 + speed01 * 0.16 + menace * 0.22;
    },
  };
}
