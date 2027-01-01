import * as THREE from "three";
import {UP_CLOSE} from "../config";
import {sendPicture} from "./builder";

// Big pictures that are only there for somebody near enough to make them out.
//
// What a balloon or a rally car is painted with is megabytes each on the
// graphics card, and all of them stand in one corner of the map. So from far
// off each is just the colour that it mostly is, and the picture is made when
// somebody comes near, and let go of once they have all gone away again.

/** The widest that any of them is kept, dots. */
let widest = Infinity;

export function picturesAt(most: number): void {
  widest = most;
}

/** How big to make one that is this big at its best. */
export function fitWithin(wide: number, tall: number): [number, number] {
  const share = Math.min(1, widest / Math.max(wide, tall));
  return [Math.round(wide * share), Math.round(tall * share)];
}

const all: Array<UpClose> = [];

export class UpClose {
  /** One dot of the colour that it mostly is. It stands in for the picture, so
   *  that the same program draws either. */
  private readonly plain: THREE.DataTexture;
  private full: THREE.Texture | null = null;
  private coming = false;
  private readonly worn = new Set<THREE.MeshStandardMaterial>();
  private until = -Infinity;
  /** How far off the nearest of those who wear it is, in this frame. */
  private nearest = Infinity;

  constructor(
    colour: string,
    /** How near somebody must be for it to be worth having, metres. */
    private readonly from: number,
    /** Makes it afresh: what it was made from is not kept. */
    private readonly make: () =>
      THREE.CanvasTexture | Promise<THREE.CanvasTexture>,
  ) {
    const {r, g, b} = new THREE.Color(colour).convertLinearToSRGB();
    const dot = [r, g, b, 1].map(v => Math.round(v * 255));
    this.plain = new THREE.DataTexture(new Uint8Array(dot), 1, 1);
    this.plain.colorSpace = THREE.SRGBColorSpace;
    this.plain.needsUpdate = true;
    all.push(this);
  }

  /** This is painted with it. `glows` is for one that is lit from inside. */
  wear(material: THREE.MeshStandardMaterial, glows = false): void {
    this.worn.add(material);
    material.map = this.full ?? this.plain;
    if (glows) {
      material.emissiveMap = material.map;
    }
  }

  /** Something that wears it is this far from whoever is looking. Say so every
   *  frame, or it is taken to have gone. */
  seenFrom(metres: number): void {
    this.nearest = Math.min(this.nearest, metres);
  }

  /** Somebody has set off for it. It is made at once and kept until they are
   *  there, and not only when they come near. */
  expect(): void {
    this.until = performance.now() + UP_CLOSE.waits * 1000;
  }

  /** Once a frame. Whether it was made in this one, which takes a moment. */
  tick(mayMake: boolean): boolean {
    const nearest = performance.now() < this.until ? 0 : this.nearest;
    this.nearest = Infinity;
    if (this.full) {
      // Further than where it came, or it would come and go on the line.
      if (nearest > this.from * UP_CLOSE.leaves) {
        const old = this.full;
        this.full = null;
        this.show();
        old.dispose();
      }
      return false;
    }
    if (this.coming || !mayMake || nearest > this.from) {
      return false;
    }
    this.coming = true;
    const made = this.make();
    if (made instanceof THREE.Texture) {
      this.came(made);
    } else {
      made.then(
        picture => this.came(picture),
        // It stays one colour, which is not worth stopping for.
        () => {},
      );
    }
    return true;
  }

  private came(picture: THREE.CanvasTexture): void {
    this.coming = false;
    sendPicture(picture);
    this.full = picture;
    this.show();
  }

  private show(): void {
    const picture = this.full ?? this.plain;
    for (const material of this.worn) {
      // Neither was ever without one, so there is no new program to make.
      if (material.emissiveMap) {
        material.emissiveMap = picture;
      }
      material.map = picture;
    }
  }

  wornBy(material: THREE.Material): boolean {
    return this.worn.has(material as THREE.MeshStandardMaterial);
  }
}

/** `made` is a copy of `was`: whatever that is painted with, if it is one of
 *  these, this is as well from now on. */
export function wearAlike(
  was: THREE.Material,
  made: THREE.MeshStandardMaterial,
): UpClose | null {
  const one = all.find(c => c.wornBy(was)) ?? null;
  one?.wear(made, made.emissiveMap !== null);
  return one;
}

/** After everything has said how far off it is. One is made in a frame, at
 *  most, for somebody who is put down among them all at once. */
export function tickUpClose(): void {
  let made = false;
  for (const one of all) {
    made = one.tick(!made) || made;
  }
}
