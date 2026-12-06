import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import otterUrl from "../assets/otter.glb";
import {OTTER} from "../config";

/**
 * The otter: the animated model, made to swim, leap, pounce and dive.
 *
 * `assets/otter.glb` is `models/otter_animated.glb` made light enough to
 * ship, the same way as the frog (see the README), with its animations:
 * `Swim`, swimming on the spot with its head up; `Leap`, an arc up out of
 * the water and back in, carrying itself two and a half body lengths on;
 * `PounceBite`, a lunge and a bite and then its head up, eating; and
 * `Dive`, plunging forward and under. Measured from its bones: see `OTTER`.
 *
 * Leap and Dive carry the otter along by themselves, and they each start
 * with its head somewhere different from where the last one left it, so
 * changing from one to the next would make it jump. `play` moves the whole
 * otter to make up for that: its head stays exactly where it was.
 */
export class Otter {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private clips = new Map<string, THREE.AnimationClip>();
  private action: THREE.AnimationAction | null = null;
  private head: THREE.Object3D | null = null;
  /** A bone the model has between its jaws, for whatever it catches. */
  private prey: THREE.Object3D | null = null;
  private readonly was = new THREE.Vector3();
  private readonly now = new THREE.Vector3();

  constructor() {
    this.root.visible = false;
    void load().then(gltf => {
      const holder = new THREE.Group();
      holder.add(gltf.scene);
      // It faces +x and is about a metre long; the game's animals face -z,
      // and it is made `OTTER.length` long — big next to the frog, which
      // is what an otter is.
      const box = new THREE.Box3().setFromObject(gltf.scene);
      gltf.scene.rotation.y = Math.PI / 2;
      gltf.scene.scale.setScalar(OTTER.length / (box.max.x - box.min.x));
      gltf.scene.traverse(part => {
        const mesh = part as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.frustumCulled = false;
          // Its fur came with a full white sheen, which three draws as a
          // pale glow over the whole animal: a dark brown otter came out
          // grey-white. Without it, it is the brown its fur is.
          const fur = mesh.material as THREE.MeshPhysicalMaterial;
          if (fur.isMeshPhysicalMaterial) {
            fur.sheen = 0;
          }
        }
      });
      this.root.add(holder);
      this.mixer = new THREE.AnimationMixer(holder);
      for (const clip of gltf.animations) {
        this.clips.set(clip.name, clip);
      }
      this.head = holder.getObjectByName("head") ?? null;
      this.prey = holder.getObjectByName("prey") ?? null;
    });
  }

  get ready(): boolean {
    return this.mixer !== null;
  }

  /**
   * Changes to the animation `name`, `at` seconds into it, keeping the head
   * where it was across the change — unless it is `fresh`, a new otter.
   */
  play(name: string, at = 0, loop = false, fresh = false): void {
    const clip = this.clips.get(name);
    if (!this.mixer || !clip || !this.head) {
      return;
    }
    // A new otter turning up is not carrying on from the last one.
    const before = this.action !== null && !fresh;
    if (before) {
      this.headAt(this.was);
    }
    this.mixer.stopAllAction();
    this.action = this.mixer.clipAction(clip);
    this.action.reset();
    this.action.setLoop(
      loop ? THREE.LoopRepeat : THREE.LoopOnce,
      loop ? Infinity : 1,
    );
    this.action.clampWhenFinished = true;
    this.action.time = at;
    this.action.play();
    this.mixer.update(0);
    if (before) {
      this.headAt(this.now);
      this.root.position.x += this.was.x - this.now.x;
      this.root.position.z += this.was.z - this.now.z;
      this.root.updateMatrixWorld(true);
    }
  }

  /** The name of the animation playing now. */
  get playing(): string {
    return this.action?.getClip().name ?? "";
  }

  /** Seconds into the animation playing now. */
  get time(): number {
    return this.action?.time ?? 0;
  }

  /** Where its head is, in the world. */
  headAt(into: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.head
      ? this.head.getWorldPosition(into)
      : into.copy(this.root.position);
  }

  /** Where its mouth is, in the world: where a frog it has caught goes. */
  mouthAt(into: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.prey ? this.prey.getWorldPosition(into) : this.headAt(into);
  }

  update(dt: number): void {
    this.mixer?.update(dt);
  }
}

let loading: Promise<{
  scene: THREE.Group;
  animations: Array<THREE.AnimationClip>;
}> | null = null;

function load(): Promise<{
  scene: THREE.Group;
  animations: Array<THREE.AnimationClip>;
}> {
  if (!loading) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loading = loader.loadAsync(otterUrl);
  }
  return loading;
}
