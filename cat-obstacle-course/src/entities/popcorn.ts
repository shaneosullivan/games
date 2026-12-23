import * as THREE from "three";
import {POPCORN} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {POPCORN_AT} from "../world/house";
import {Kit} from "../world/kit";
import type {Snack} from "./cake";

/** The bucket in the TV room. What was spilt goes first, and then the popcorn
 *  in the bucket goes down and down. The room itself makes it solid. */
export class Popcorn implements Snack {
  readonly group = new THREE.Group();
  readonly bite = POPCORN.bite;
  readonly crumbs = [0xfff0c4, 0xffe08a, 0xffffff];
  readonly top = POPCORN.levels[0];
  left: number = POPCORN.levels.length + 1;

  private readonly spilt: THREE.Mesh;
  /** The top of the pile at each height, one of them showing at a time. */
  private readonly piles: Array<THREE.Mesh> = [];

  constructor() {
    const {tall, mouth, foot} = POPCORN;
    const bucket = new Kit();
    for (let i = 0; i < 12; i++) {
      const strip = (thinner: number): THREE.BufferGeometry =>
        new THREE.CylinderGeometry(
          mouth - thinner,
          foot - thinner,
          tall,
          6,
          1,
          true,
          (i * Math.PI) / 6,
          Math.PI / 6 + 0.01,
        ).translate(0, tall / 2, 0);
      bucket.of("paint").add(strip(0), i % 2 ? C.white : C.red);
      // Turned inside out, for when there is nothing left in it.
      const inside = strip(0.03).scale(-1, 1, 1);
      inside.computeVertexNormals();
      bucket.add(inside, 0xe9dcc4);
    }
    bucket.cylinder(0, 0, 0.02, foot - 0.02, 0.04, 0xe9dcc4);
    this.group.add(bucket.mesh(surface()));

    const spilt = new Kit();
    for (let i = 0; i < 9; i++) {
      kernel(spilt, -1 - ((i * 0.37) % 1.4), ((i * 0.61) % 1.5) - 0.8, 0.11, i);
    }
    this.spilt = spilt.mesh(surface());
    this.group.add(this.spilt);

    for (const y of POPCORN.levels) {
      const pile = new Kit();
      const wide = foot + (mouth - foot) * Math.min(1, y / tall) - 0.13;
      const count = Math.round(80 * wide * wide);
      for (let i = 0; i < count; i++) {
        const a = i * 2.4;
        const r = wide * Math.sqrt(i / count);
        kernel(pile, Math.cos(a) * r, Math.sin(a) * r, y - r * 0.25, i);
      }
      const mesh = pile.mesh(surface());
      this.piles.push(mesh);
      this.group.add(mesh);
    }
    this.group.position.set(POPCORN_AT.x, POPCORN_AT.y, -POPCORN_AT.d);
    this.reset();
  }

  reset(): void {
    this.left = this.piles.length + 1;
    this.show();
  }

  within(cat: THREE.Vector3): boolean {
    const up = cat.y - POPCORN_AT.y;
    return (
      this.left > 0 &&
      up > -0.1 &&
      up < 1.7 &&
      Math.hypot(cat.x - POPCORN_AT.x, cat.z + POPCORN_AT.d) < POPCORN.reach
    );
  }

  eat(): void {
    this.left--;
    this.show();
  }

  private show(): void {
    this.spilt.visible = this.left > this.piles.length;
    const now = Math.max(0, this.piles.length - this.left);
    this.piles.forEach((pile, i) => {
      pile.visible = this.left > 0 && i === now;
    });
  }
}

/** One piece, popped: a big lump and two little ones. */
function kernel(k: Kit, x: number, d: number, y: number, i: number): void {
  const r = 0.12 + (i % 3) * 0.02;
  const s = r * 0.7;
  k.of("plaster").ball(x, d, y, r, r * 0.9, r, 0xfff0c4, 7);
  k.ball(x + r * 0.8, d + 0.03, y + 0.03, s, s, s, 0xffe08a, 7);
  k.ball(x - r * 0.4, d - s, y + 0.05, s, r * 0.6, s, 0xfff7dd, 7);
}
