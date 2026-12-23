import * as THREE from "three";
import {vertexToon} from "../materials";
import {modelGeometry, type ModelName} from "../models";

/** One pine to stand on a hillside. */
export interface PineSpot {
  x: number;
  /** The ground at its foot. */
  y: number;
  z: number;
  height: number;
  /** Any angle; they are all the same tree until turned. */
  turn: number;
  /** Up above the snow line. */
  snowy?: boolean;
}

export interface Pines {
  group: THREE.Group;
  dispose(): void;
}

/**
 * Every distant pine on a mountain, in a draw call for the green ones and
 * another for any with snow on.
 *
 * Scenery, never something to bump into: these are the light version of the
 * tree the ball rolls up, and cast no shadow.
 */
export function createPines(spots: ReadonlyArray<PineSpot>): Pines {
  const group = new THREE.Group();
  const material = vertexToon();
  const meshes = ([false, true] as const)
    .map(snowy => ({
      name: snowy ? ("pineSnow" as const) : ("pineFar" as const),
      some: spots.filter(spot => Boolean(spot.snowy) === snowy),
    }))
    .filter(({some}) => some.length > 0)
    .map(({name, some}) => plant(name, some, material));
  group.add(...meshes);
  return {
    group,
    dispose() {
      // The geometry is the library's.
      material.dispose();
      for (const mesh of meshes) {
        mesh.dispose();
      }
    },
  };
}

function plant(
  name: ModelName,
  spots: ReadonlyArray<PineSpot>,
  material: THREE.Material,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(
    modelGeometry(name),
    material,
    spots.length,
  );
  const dummy = new THREE.Object3D();
  spots.forEach((spot, i) => {
    dummy.position.set(spot.x, spot.y, spot.z);
    dummy.rotation.y = spot.turn;
    dummy.scale.setScalar(spot.height);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.receiveShadow = true;
  // The level is one long hill, so the whole wood is on screen or none of it.
  mesh.computeBoundingSphere();
  return mesh;
}
