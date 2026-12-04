import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {clone} from "three/examples/jsm/utils/SkeletonUtils.js";
import crowdUrl from "../assets/frog-crowd.glb";
import frogUrl from "../assets/frog.glb";
import {FROG} from "../config";

/**
 * The real frog: the animated bullfrog, loaded once and cloned for every
 * frog in the game.
 *
 * `assets/frog.glb` is `models/bullfrog_swim.glb` made light enough to
 * ship — see the README — with its three animations: `IdleCroak`, sitting
 * and breathing with its throat going; `Hop`, which sits, leaps and lands;
 * and `Swim`, kicking along on the spot, which the game moves. The hop carried the frog forward 70 centimetres by itself; the
 * game moves the frog, so that is taken out here, or every jump would go
 * further than the game thinks.
 */

export interface FrogModel {
  /** A new frog of its own: its own bones, sharing the meshes. */
  make(): {
    model: THREE.Object3D;
    idle: THREE.AnimationClip;
    hop: THREE.AnimationClip;
    swim: THREE.AnimationClip;
  };
}

const loading = new Map<string, Promise<FrogModel>>();

/**
 * The frog, loaded once. `crowd` is the light one, for the frogs on the far
 * bank: a sixth of the detail and half the texture, which at their size on
 * the screen looks the same. Eighteen of the full one cheering cost three
 * times what the whole of the rest of the picture did.
 */
export function frogModel(crowd = false): Promise<FrogModel> {
  const url = crowd ? crowdUrl : frogUrl;
  let had = loading.get(url);
  if (!had) {
    had = load(url);
    loading.set(url, had);
  }
  return had;
}

/** The targets its hands were posed by, which travel with the hop and
 *  move nothing the game draws. */
const CARRIED = ["ik_handL.position", "ik_handR.position"];

async function load(url: string): Promise<FrogModel> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const idle = gltf.animations.find(a => a.name === "IdleCroak");
  const hop = gltf.animations.find(a => a.name === "Hop");
  const swim = gltf.animations.find(a => a.name === "Swim");
  if (!idle || !hop || !swim) {
    throw new Error("the frog model has lost its animations");
  }
  hop.tracks = hop.tracks.filter(t => !CARRIED.includes(t.name));
  // The root goes up as well as along. Along is the game's to do, so that
  // goes; up stays, because it is what keeps the feet on the ground while
  // the legs straighten to push off — without it they pushed down through
  // the island. The game takes the up out again in mid-air: see `Frog`.
  const root = hop.tracks.find(t => t.name === "base.position");
  if (root) {
    for (let i = 0; i < root.values.length; i += 3) {
      root.values[i] = 0;
      root.values[i + 2] = 0;
    }
  }

  // It faces +x and is fifteen centimetres long; the game's frogs face -z
  // and are `FROG.modelLength` long before `FROG.scale`, like the stand-in.
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const long = box.max.x - box.min.x;
  const holder = new THREE.Group();
  holder.add(gltf.scene);
  gltf.scene.rotation.y = Math.PI / 2;
  gltf.scene.scale.setScalar(FROG.modelLength / long);
  // Turned about the middle of its length, so it turns on the spot and
  // stands where the stand-in stood.
  const middle = (box.max.x + box.min.x) / 2;
  gltf.scene.position.z = middle * (FROG.modelLength / long);
  gltf.scene.traverse(part => {
    if ((part as THREE.Mesh).isMesh) {
      part.castShadow = true;
    }
  });
  return {
    make: () => {
      const model = clone(holder);
      model.traverse(part => {
        const mesh = part as THREE.SkinnedMesh;
        if (mesh.isSkinnedMesh) {
          // Culled by a sphere well round where it could get to, not by
          // its resting shape: the legs leave that the moment it leaps,
          // and a frog culled mid-leap blinks out of the air.
          mesh.geometry.computeBoundingSphere();
          const rest = mesh.geometry.boundingSphere;
          if (rest) {
            mesh.boundingSphere = rest.clone();
            mesh.boundingSphere.radius *= 4;
          }
        }
      });
      return {model, idle, hop, swim};
    },
  };
}
