import * as THREE from "three";
import {INSIDE} from "../../config";
import {vertexToon} from "../materials";
import {modelGeometry} from "../models";

/**
 * A fat jar of honey with a gingham cloth tied over the top and a comb on the
 * label.
 *
 * The prize of Caramel Cottage — collected off the mantel above the fire — and
 * also what the Bear's Lair piles into a hoard: same jar in both, so the
 * treasure at the end of the cave is plainly the same stuff she carried home.
 */
export function createHoneyJar(): THREE.Group {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(modelGeometry("jar"), vertexToon());
  // Modelled about one unit tall, on the middle of the jar.
  mesh.scale.setScalar(INSIDE.jarHeight);
  mesh.castShadow = true;
  g.add(mesh);
  return g;
}
