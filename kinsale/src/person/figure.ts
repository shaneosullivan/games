import * as THREE from "three";
import {HORSES, PERSON} from "../config";
import {air, figure} from "../render/air";
import type {Person} from "./person";

/**
 * The person's shadow.
 *
 * The town's shadow pictures are only drawn again when the camera has gone
 * somewhere, as nothing in the town moves (see SHADOW), and all of it would
 * have to be drawn again every frame to have one person in them. So they have
 * a small picture to themselves, of what the sun sees of them alone, and
 * everything they might fall across looks in it: see ONE_SUN in render/lit.ts.
 */
export class Figure {
  private readonly target = new THREE.WebGLRenderTarget(
    PERSON.shadow.size,
    PERSON.shadow.size,
    {depthBuffer: false},
  );
  private readonly camera = new THREE.OrthographicCamera();
  private readonly alone = new THREE.Scene();
  private readonly was = new THREE.Color();
  private readonly middle = new THREE.Vector3();

  constructor(private readonly person: Person) {
    this.alone.overrideMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.alone.matrixWorldAutoUpdate = false;
    // Lent, not given: they are still in the town, which is what places them.
    this.alone.children.push(person.group);
    figure.map.value = this.target.texture;
  }

  /** `under` is the horse they are on, if they are on one. */
  draw(
    renderer: THREE.WebGLRenderer,
    size: number,
    under: THREE.Object3D | null = null,
  ): void {
    const {group, bare} = this.person;
    if (!group.visible || (bare && !under)) {
      figure.dark.value = 0;
      return;
    }
    figure.dark.value = PERSON.shadow.dark;
    const {alone} = this;
    alone.children.length = 1;
    if (under) {
      alone.children.push(under);
      under.updateMatrixWorld(true);
    }
    const reach = (under ? HORSES.shadowReach : PERSON.shadow.reach) * size;
    const {camera, middle} = this;
    group.updateMatrixWorld(true);
    middle.copy(group.position);
    middle.y += 0.85 * size;
    camera.left = camera.bottom = -reach;
    camera.right = camera.top = reach;
    camera.near = 0;
    camera.far = reach * 4;
    camera.position.copy(middle).addScaledVector(air.sunDir.value, reach * 2);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    // Across and up in -1..1, and how far past them in metres.
    figure.from.value
      .makeScale(1 / reach, 1 / reach, -1 / size)
      .multiply(
        new THREE.Matrix4()
          .makeTranslation(0, 0, reach * 2)
          .multiply(camera.matrixWorldInverse),
      );
    renderer.getClearColor(this.was);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(this.target);
    renderer.render(this.alone, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(this.was, alpha);
  }
}
