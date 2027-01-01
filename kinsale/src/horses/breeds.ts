import * as THREE from "three";
import horseUrl from "../assets/horse.glb";
import {HORSES} from "../config";
import {inTurn, startsNear} from "../core/inTurn";
import {openModel, sendFor} from "../render/models";

// The horses' shapes and how they move, as models/horse.py made them.

export type Breed = "horse" | "shetland";

/** One way of moving: how much each joint is turned about +x at each of so many
 *  moments, radians, and after the joints how far up it is and how far it leans
 *  to one side. */
export interface Move {
  frames: number;
  turns: Float32Array;
  /** Metres to a stride, and when in one each hoof lands: front left, front
   *  right, back left, back right. */
  stride: number;
  lands: ReadonlyArray<number>;
}

export type Moves = Record<
  | "walk"
  | "trot"
  | "canter"
  | "gallop"
  | "swim"
  | "jump"
  | "graze"
  | "restL"
  | "restR",
  Move
>;

export interface Made {
  shape: THREE.BufferGeometry;
  joints: ReadonlyArray<{name: string; on: number; at: THREE.Vector3}>;
  /** How long it is, next to the riding horse. */
  size: number;
  /** The top of its back where somebody would sit: how high, and how far
   *  forward. */
  seat: readonly [number, number];
  moves: Moves;
}

interface Written {
  size: number;
  seat: [number, number];
  moves: Record<
    string,
    {view: number; frames: number; stride?: number; lands?: Array<number>}
  >;
}

let all: Promise<Record<Breed, Made>> | null = null;

async function load(): Promise<Record<Breed, Made>> {
  const {scene, parser} = await openModel(horseUrl);
  const made: Partial<Record<Breed, Made>> = {};
  const breeds = scene.userData.breeds as Record<Breed, Written>;
  for (const [name, {size, seat, moves}] of Object.entries(breeds)) {
    const mesh = scene.getObjectByName(name) as THREE.SkinnedMesh;
    const shape = mesh.geometry;
    for (const n of ["about", "where"]) {
      shape.setAttribute(n, shape.getAttribute(`_${n}`));
      shape.deleteAttribute(`_${n}`);
    }
    // With room for its legs and its neck to reach out.
    shape.computeBoundingSphere();
    shape.boundingSphere!.radius *= 1.25;
    const {bones} = mesh.skeleton;
    const read = {} as Moves;
    for (const [move, m] of Object.entries(moves)) {
      const lump = (await parser.getDependency(
        "bufferView",
        m.view,
      )) as ArrayBuffer;
      read[move as keyof Moves] = {
        frames: m.frames,
        turns: Float32Array.from(new Int16Array(lump), v => v / 1e4),
        stride: m.stride ?? 1,
        lands: m.lands ?? [],
      };
    }
    made[name as Breed] = {
      shape,
      size,
      seat,
      moves: read,
      joints: bones.map(b => ({
        name: b.name.slice(name.length + 1),
        on: bones.indexOf(b.parent as THREE.Bone),
        at: b.position.clone(),
      })),
    };
  }
  return made as Record<Breed, Made>;
}

/** Fetched once, however many of them there are. */
export const breeds = (): Promise<Record<Breed, Made>> =>
  (all ??= inTurn(load, near()));

/** Whether somebody is about to be where any of them are. */
const near = (): boolean =>
  HORSES.herd.some(({at}) => startsNear(at[0], at[1]));

/** Downloads them if so. */
export function sendForHorses(): void {
  if (near()) {
    sendFor(horseUrl);
  }
}
