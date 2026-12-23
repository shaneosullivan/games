import * as THREE from "three";
import type {PollenKind} from "../../config";
import {modelGeometry, type ModelName} from "../models";

export interface FlowerGeometry {
  /** Stem + leaves. Always visible. */
  stem: THREE.BufferGeometry;
  /** Petals + pollen centre. Scaled to 0 while the flower is spent. */
  head: THREE.BufferGeometry;
  /** Height of the head above the flower's base — where the bee hovers. */
  headHeight: number;
}

/**
 * A rose, a sunflower and a tulip.
 *
 * The heights match the stems as modelled: stem() in bee/models/nature.py is
 * called with these same numbers. Draw the heads with `petalToon()` — a petal
 * is a single sheet, seen from both sides.
 */
const FLOWERS: Record<
  PollenKind,
  {stem: ModelName; head: ModelName; headHeight: number}
> = {
  white: {stem: "stemWhite", head: "headWhite", headHeight: 1.05},
  yellow: {stem: "stemYellow", head: "headYellow", headHeight: 0.82},
  orange: {stem: "stemOrange", head: "headOrange", headHeight: 0.95},
};

export function createFlowerGeometry(kind: PollenKind): FlowerGeometry {
  const {stem, head, headHeight} = FLOWERS[kind];
  return {stem: modelGeometry(stem), head: modelGeometry(head), headHeight};
}
