import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import modelsUrl from "../assets/models/bee-models.glb";

/**
 * The sculpted models, all of them, in one file.
 *
 * They are built by the Blender scripts in bee/models and arrive ready to
 * draw: +y up, +z forward, sized for the code that places them, with their
 * colours and their shadowed creases already in the vertices. One geometry
 * apiece and no textures, so a character costs the same single draw call it
 * did when it was a pile of merged spheres.
 */
export type ModelName =
  | "bee"
  | "queen"
  | "beeWing"
  | "crown"
  | "babyGrub"
  | "babyBee"
  | "babyWing"
  | "wasp"
  | "waspWing"
  | "foeWasp"
  | "bearTorso"
  | "bearHead"
  | "bearHaunches"
  | "bearArm"
  | "bearFoot"
  | "ant"
  | "rabbit"
  | "goat"
  | "goatLegs"
  | "frogPupils"
  | "beeTree"
  | "hive0"
  | "hive1"
  | "hive2"
  | "hive3"
  | "hiveDoor"
  | "treeRound"
  | "treeTall"
  | "bush"
  | "hedge"
  | "mazeTree"
  | "grass"
  | "stemWhite"
  | "stemYellow"
  | "stemOrange"
  | "headWhite"
  | "headYellow"
  | "headOrange"
  | "jar"
  | "combCell"
  | "dais"
  | "perch"
  | "pollenCup"
  | "pollenHeap"
  | "pine"
  | "pineFar"
  | "pineSnow"
  | "bucket"
  | "mountainFlower";

const library = new Map<string, THREE.BufferGeometry>();

/** Everybody's, so not for a level to dispose of on its way out. */
export function isModelGeometry(geo: THREE.BufferGeometry): boolean {
  return [...library.values()].includes(geo);
}

/**
 * Fetch the file and unpack it. Must finish before the Game is constructed.
 *
 * Everything the Game builds, it builds synchronously in its constructor, and
 * every level assumes the bee exists. Waiting once at the door is far simpler
 * than teaching each of them to cope with a character that turns up later.
 */
export async function loadModels(): Promise<void> {
  const gltf = await new GLTFLoader().loadAsync(modelsUrl);
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      library.set(mesh.name, unpack(mesh));
    }
  });
}

/**
 * Positions come packed as 16-bit integers with a scale on the node. Baking
 * that scale in needs floats: writing real sizes back into a normalised
 * integer attribute would clamp every one of them to a unit cube. Normals and
 * colours stay packed, which is most of the memory saved.
 */
function unpack(mesh: THREE.Mesh): THREE.BufferGeometry {
  const geometry = mesh.geometry;
  const packed = geometry.getAttribute("position");
  const out = new Float32Array(packed.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < packed.count; i++) {
    v.fromBufferAttribute(packed, i).applyMatrix4(mesh.matrixWorld);
    v.toArray(out, i * 3);
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(out, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * One model's geometry. Shared between everyone who asks, so clone it before
 * changing it.
 */
export function modelGeometry(name: ModelName): THREE.BufferGeometry {
  const geometry = library.get(name);
  if (!geometry) {
    throw new Error(`model "${name}" asked for before loadModels() finished`);
  }
  return geometry;
}
