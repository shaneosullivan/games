import * as THREE from "three";
import {characterToon, vertexToon} from "../render/materials";
import {modelGeometry} from "../render/models";

/**
 * Everything the ball can pick up on the way down.
 *
 * All of them come from the model library (see "the mountain" in
 * bee/models/characters.py and nature.py). Each is built at radius 1 and
 * scaled to whatever size it happens to be at that point on the hill, because
 * in this level size is the rule rather than a decoration: the same rabbit is
 * an obstacle at the top and a mouthful at the bottom, and it has to be the
 * same rabbit.
 *
 * Built about their own centres rather than standing on their feet, so that
 * scaling one doesn't sink it into the hillside — the level lifts each one by
 * its radius when it places it.
 */
export type RollKind =
  "flower" | "bush" | "honey" | "bucket" | "rabbit" | "goat" | "tree";

/**
 * How a model made for somewhere else is cut to radius 1, standing on -0.92.
 *
 * The honey is the same jar as the cottage's and the bear's hoard, which is
 * -0.47 to 0.7 tall; the bush is the meadow's; and the flower is the one she
 * climbed past on the way up, 2.2 tall from its foot.
 */
const JAR = {scale: 1.6, lift: -0.17} as const;
const BUSH = {scale: 0.86, lift: -0.25} as const;
const FLOWER = {scale: 0.78, lift: -0.92} as const;

/** One thing on the hill, and the parts of it that move. */
export interface RollItem {
  group: THREE.Group;
  /** Everything but a goat's legs. */
  body: THREE.Mesh;
  /** A goat's two diagonal pairs. Empty for everything else. */
  legs: Array<THREE.Mesh>;
}

export interface RollKit {
  /** Build one at this radius. */
  make(kind: RollKind, size: number): RollItem;
  /** Built by the kit, which disposes of it itself. */
  owns(geo: THREE.BufferGeometry): boolean;
  dispose(): void;
}

export function createRollKit(): RollKit {
  const material = vertexToon();
  const jar = modelGeometry("jar").clone();
  jar.scale(JAR.scale, JAR.scale, JAR.scale).translate(0, JAR.lift, 0);
  const bush = modelGeometry("bush").clone();
  bush.scale(BUSH.scale, BUSH.scale, BUSH.scale).translate(0, BUSH.lift, 0);
  const flower = modelGeometry("mountainFlower").clone();
  flower
    .scale(FLOWER.scale, FLOWER.scale, FLOWER.scale)
    .translate(0, FLOWER.lift, 0);
  // Cut to fit from models made for somewhere else, so these are the kit's.
  const fitted = [jar, bush, flower];
  const shapes: Record<RollKind, THREE.BufferGeometry> = {
    flower,
    bush,
    honey: jar,
    bucket: modelGeometry("bucket"),
    tree: modelGeometry("pine"),
    rabbit: modelGeometry("rabbit"),
    goat: modelGeometry("goat"),
  };
  const legs = modelGeometry("goatLegs");

  const add = (
    group: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    size: number,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.scale.setScalar(size);
    group.add(mesh);
    return mesh;
  };

  return {
    make(kind, size) {
      const group = new THREE.Group();
      const alive = kind === "rabbit" || kind === "goat";
      const coat = alive ? characterToon() : material;
      const body = add(group, shapes[kind], coat, size);
      const pairs: Array<THREE.Mesh> = [];
      if (kind === "goat") {
        // The model is one diagonal pair; its mirror image is the other.
        for (const side of [1, -1]) {
          const pair = add(group, legs, characterToon(), size);
          pair.scale.x *= side;
          // Posed by hand from here on: see strideLegs.
          pair.updateMatrix();
          pair.matrixAutoUpdate = false;
          pairs.push(pair);
        }
      }
      return {group, body, legs: pairs};
    },
    owns(geo) {
      return fitted.includes(geo);
    },
    dispose() {
      for (const geo of fitted) {
        geo.dispose();
      }
      material.dispose();
    },
  };
}

/**
 * Swing a goat's legs: one diagonal pair forward as the other goes back.
 *
 * A lean rather than a turn. Each pair is a front leg and a back leg in one
 * mesh, so turning it would lift one hip and drop the other; leaning it slides
 * every hoof the same distance and leaves both hips where they are.
 *
 * @param swing how far a hoof has slid, per unit of leg
 */
export function strideLegs(legs: Array<THREE.Mesh>, swing: number): void {
  legs.forEach((leg, i) => {
    const lean = i === 0 ? swing : -swing;
    const size = leg.scale.y;
    const {elements} = leg.matrix;
    elements[6] = -size * lean;
    elements[14] = size * lean * HIP;
    leg.matrixWorldNeedsUpdate = true;
  });
}

/** Where a goat's legs meet its body, at radius 1. */
const HIP = -0.15;
