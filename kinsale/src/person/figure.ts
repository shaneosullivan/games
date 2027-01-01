import * as THREE from "three";
import {BIKES, HORSES, PERSON} from "../config";
import {FIGURES, air, figure} from "../render/air";
import {roughOf} from "../render/rough";
import type {Person} from "./person";

/**
 * The person's shadow.
 *
 * The town's shadow pictures are only drawn again when the camera has gone
 * somewhere, as nothing in the town moves (see SHADOW), and all of it would
 * have to be drawn again every frame to have one person in them. So they have
 * a small picture to themselves, of what the sun sees of them alone, and
 * everything they might fall across looks in it: see ONE_SUN in render/lit.ts.
 * The bicycles that nobody is on have a part of it each, and are only drawn
 * again once they or the sun have moved.
 */
/** Something that is stood about, and has a shadow of its own if it is seen. */
export interface Stood {
  readonly model: THREE.Object3D;
  readonly casts: boolean;
}

export class Figure {
  private readonly target = new THREE.WebGLRenderTarget(
    PERSON.shadow.size * FIGURES,
    PERSON.shadow.size,
    {depthBuffer: false},
  );
  private readonly camera = new THREE.OrthographicCamera();
  private readonly alone = new THREE.Scene();
  private readonly was = new THREE.Color();
  private readonly middle = new THREE.Vector3();
  /** Where each of the others was when it was drawn, and the sun. */
  private readonly drawn: Array<string> = [];

  constructor(
    private readonly person: Person,
    private readonly stood: ReadonlyArray<Stood>,
  ) {
    this.alone.overrideMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    // Lent, not given: they are still in the town, which is what places them.
    this.alone.matrixWorldAutoUpdate = false;
    this.target.scissorTest = true;
    figure.map.value = this.target.texture;
  }

  /** `under` is the horse they are on, or what they are driving, and `reach`
   *  half as far across as the two of them are. They are `aloft` so many
   *  metres. In something "deep" it is only that which has a shadow, as hardly
   *  any of theirs would be outside it; and something "thin" is drawn as it
   *  is, as there would be nothing left of the tubes of a rough one. */
  draw(
    renderer: THREE.WebGLRenderer,
    size: number,
    aloft: number,
    shape: "deep" | "thin" | null,
    under: THREE.Object3D | null = null,
    reach: number = HORSES.shadowReach,
  ): void {
    const {group, bare} = this.person;
    const {middle} = this;
    const dark = figure.dark.value;
    const share = 1 - THREE.MathUtils.smoothstep(aloft, ...PERSON.shadow.aloft);
    dark[0] = 0;
    if (share > 0 && group.visible && (!bare || under)) {
      dark[0] = PERSON.shadow.dark * share;
      middle.copy(group.position).y += 0.85 * size;
      this.take(
        renderer,
        0,
        under ? (shape === "deep" ? [under] : [group, under]) : [group],
        (under ? reach : PERSON.shadow.reach) * size,
        size,
        PERSON.shadow.rough * size,
        shape === "thin" ? under : null,
      );
    }
    this.stood.slice(0, FIGURES - 1).forEach(({model, casts}, k) => {
      dark[k + 1] = casts ? PERSON.shadow.dark : 0;
      if (!casts) {
        this.drawn[k] = "";
        return;
      }
      const {position: p, quaternion: q} = model;
      const now = [p, q, air.sunDir.value]
        .flatMap(v => v.toArray())
        .map(n => n.toFixed(3))
        .join();
      if (now !== this.drawn[k]) {
        this.drawn[k] = now;
        middle.copy(p).y += BIKES.shadow.middle;
        // From far off it is a plainer one that is shown: see kart/farOff.ts.
        const {visible} = model;
        model.visible = true;
        this.take(renderer, k + 1, [model], BIKES.shadow.alone, 1);
        model.visible = visible;
      }
    });
  }

  /** What the sun sees of them, about the middle, into one part. */
  private take(
    renderer: THREE.WebGLRenderer,
    part: number,
    what: Array<THREE.Object3D>,
    reach: number,
    size: number,
    /** How big the pieces may be that it is drawn of, metres, all but one of
     *  them: or as it is. */
    rough = 0,
    but: THREE.Object3D | null = null,
  ): void {
    const {alone, camera, middle, target} = this;
    alone.children = what;
    const lent: Array<[THREE.Mesh, THREE.BufferGeometry]> = [];
    for (const one of what) {
      one.updateMatrixWorld(true);
      if (rough && one !== but) {
        one.traverseVisible(o => {
          if (o instanceof THREE.Mesh) {
            lent.push([o, o.geometry]);
            o.geometry = roughOf(
              o.geometry,
              rough / o.matrixWorld.getMaxScaleOnAxis(),
            );
          }
        });
      }
    }
    camera.left = camera.bottom = -reach;
    camera.right = camera.top = reach;
    camera.near = 0;
    camera.far = reach * 4;
    camera.position.copy(middle).addScaledVector(air.sunDir.value, reach * 2);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    // Across and up in -1..1, and how far past them in metres.
    figure.from.value[part]
      .makeScale(1 / reach, 1 / reach, -1 / size)
      .multiply(
        new THREE.Matrix4()
          .makeTranslation(0, 0, reach * 2)
          .multiply(camera.matrixWorldInverse),
      );
    const side = PERSON.shadow.size;
    target.viewport.set(part * side, 0, side, side);
    target.scissor.copy(target.viewport);
    renderer.getClearColor(this.was);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(target);
    renderer.render(alone, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(this.was, alpha);
    lent.forEach(([mesh, whole]) => (mesh.geometry = whole));
  }
}
