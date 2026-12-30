import * as THREE from "three";
import {PEEPHOLE} from "../config";
import type {Unseen} from "./unseen";

// A round hole in whatever comes between the camera and whoever is being
// watched, as in the bee's game. That one's shader (shared/fadeInFront.ts)
// takes a material over altogether and makes it see-through, and here one
// material is the whole town: a graphics card that has to ask of each dot
// whether it is there cannot skip what is behind it, and a tablet would pay
// for that all over the picture. So only what is really in the way is drawn
// with a second copy of its material, which is the one with the hole; and its
// edge is made of dots and not see-through, which costs nothing either.

const eye = {value: new THREE.Vector3()};
const middle = {value: new THREE.Vector3()};
/** Half the width of the hole at whoever it is, metres; and the height below
 *  which nothing is cut, as it is what they are stood on. */
const size = {value: new THREE.Vector2(1, -1e3)};

export const peepUniforms = {
  peepEye: eye,
  peepAt: middle,
  peepSize: size,
};

/** Goes in every material, but does nothing in any but the copies. */
export const PEEP_PARS = /* glsl */ `
#ifdef PEEPHOLE
uniform vec3 peepEye;
uniform vec3 peepAt;
uniform vec2 peepSize;
void peep(vec3 p) {
  vec3 axis = peepAt - peepEye;
  float len = max(length(axis), 0.001);
  vec3 to = p - peepEye;
  float along = dot(to, axis) / (len * len);
  if (along > 1.0 - ${PEEPHOLE.short.toFixed(2)} / len || p.y < peepSize.y) return;
  // A cone from the eye, so that from there it is a circle however near or far
  // the wall is.
  float off = length(to - axis * along) / max(peepSize.x * along, 0.001);
  float dots = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (off < mix(${PEEPHOLE.solid.toFixed(2)}, 1.0, dots)) discard;
}
#endif`;

export const PEEP = /* glsl */ `
#ifdef PEEPHOLE
peep(vWorld);
#endif`;

export class Peephole {
  private readonly copies = new Map<THREE.Material, THREE.Material>();
  private readonly things: Array<THREE.Mesh> = [];
  private readonly cut: Array<[THREE.Mesh, THREE.Material]> = [];
  private readonly reach = new THREE.Box3();
  private ready = false;

  constructor(
    things: Iterable<THREE.Mesh>,
    private readonly unseen: Unseen,
    /** The trees and bushes, which are put in as somebody comes near them and
     *  taken out again: so they are gone through as they stand each time. */
    private readonly trees: THREE.Object3D,
  ) {
    for (const thing of things) {
      if (thing.parent !== trees && this.canCut(thing)) {
        this.things.push(thing);
      }
    }
  }

  private canCut(thing: THREE.Object3D): thing is THREE.Mesh {
    if (!(thing instanceof THREE.Mesh)) {
      return false;
    }
    const material = thing.material as THREE.Material | Array<THREE.Material>;
    if (Array.isArray(material) || !material.userData.cut) {
      return false;
    }
    if (!this.copies.has(material)) {
      const copy = material.clone();
      // Neither of these is copied with it.
      copy.onBeforeCompile = material.onBeforeCompile;
      copy.customProgramCacheKey = material.customProgramCacheKey;
      copy.defines = {...material.defines, PEEPHOLE: ""};
      this.copies.set(material, copy);
    }
    return true;
  }

  /** Has the graphics card get ready for it in its own time. Asked for when a
   *  wall is already in the way, everything would stop while it did. */
  async prepare(compile: () => Promise<void>): Promise<void> {
    for (const list of [this.things, this.trees.children]) {
      for (const thing of list) {
        if (this.canCut(thing)) {
          this.open(thing);
        }
      }
    }
    // It is all asked for at once, and only the answer takes time.
    const done = compile();
    this.close();
    await done;
    this.ready = true;
  }

  /** `wide` is half the width of the hole, or nothing for none. */
  update(
    from: THREE.Vector3,
    at: THREE.Vector3,
    foot: number,
    wide: number,
  ): void {
    if (!this.ready || wide <= 0) {
      return;
    }
    eye.value.copy(from);
    middle.value.copy(at);
    // From below, what they are stood on may well be in the way.
    size.value.set(wide, from.y > foot ? foot + PEEPHOLE.over : -1e3);
    this.reach.makeEmpty().expandByPoint(at).expandByScalar(wide);
    this.reach.expandByPoint(from);
    for (const list of [this.things, this.trees.children]) {
      for (const thing of list) {
        if (
          thing.visible &&
          this.canCut(thing) &&
          // Those that are never culled are the nearest trees, whichever they
          // are by now, and what is known of where they stood is out of date.
          (!thing.frustumCulled ||
            this.unseen.boxOf(thing).intersectsBox(this.reach))
        ) {
          this.open(thing);
        }
      }
    }
  }

  /** As they were, once the picture is drawn. */
  close(): void {
    for (const [thing, material] of this.cut) {
      thing.material = material;
    }
    this.cut.length = 0;
  }

  private open(thing: THREE.Mesh): void {
    const material = thing.material as THREE.Material;
    this.cut.push([thing, material]);
    thing.material = this.copies.get(material)!;
  }
}
