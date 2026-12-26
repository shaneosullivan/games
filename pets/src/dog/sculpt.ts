import * as THREE from "three";
import type {Build} from "./breeds";
import {carve, type Carved, type Frame, layOut} from "./carve";

export {type Bone, BONES, type Carved, CELL, type Frame} from "./carve";

export interface Sculpted {
  geo: THREE.BufferGeometry;
  /** For each point, how much it belongs to each part. */
  parts: Float32Array;
  frame: Frame;
}

/** Makes a dog's skin of what was carved, or carves it now if nobody has. */
export function sculpt(b: Build, carved: Carved = carve(b)): Sculpted {
  const {pos, normal, skinIndex, skinWeight, parts, index} = carved;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(skinWeight, 4));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return {geo, parts, frame: layOut(b).frame};
}
