import * as THREE from "three";
import {UNSEEN} from "../config";

// What is hidden behind the houses, or over the hill.
//
// Down in a street nearly all of the town is in front of the camera, and
// nearly all of that is behind the nearest row of houses: but a graphics card
// only finds that out once it has done the work for it. So here the skyline is
// followed first, from where the camera is, a sliver of the view at a time:
// how far up the nearest roofs and hills come, and what is behind them at each
// distance. Whatever stands no higher than that is not sent to be drawn.
//
// It errs one way only. A roof is taken to be as high as its lowest part, and
// whatever is behind it as high as its highest.

/** Heights of what cannot be seen through, on a grid. */
export class Blinds {
  private readonly squares: Array<Int16Array | undefined>;
  private readonly wide: number;
  private readonly high: number;
  private readonly low: Float32Array;

  constructor(
    private readonly x0: number,
    private readonly z0: number,
    width: number,
    height: number,
    /** The lowest the ground comes between here and here. */
    ground: (x0: number, z0: number, x1: number, z1: number) => number,
  ) {
    const size = UNSEEN.cell * PER;
    this.wide = Math.ceil(width / size);
    this.high = Math.ceil(height / size);
    this.squares = new Array(this.wide * this.high);
    const w = this.wide * BITS;
    this.low = new Float32Array(w * this.high * BITS);
    const bit = size / BITS;
    for (let k = 0; k < this.low.length; k++) {
      const x = x0 + (k % w) * bit;
      const z = z0 + Math.floor(k / w) * bit;
      this.low[k] = ground(x, z, x + bit, z + bit);
    }
  }

  /** A solid block, by the number of its cell each way. */
  private raise(i: number, j: number, top: number): void {
    const a = Math.floor(i / PER);
    const b = Math.floor(j / PER);
    if (a < 0 || b < 0 || a >= this.wide || b >= this.high) {
      return;
    }
    const square = (this.squares[b * this.wide + a] ??= new Int16Array(
      PER * PER,
    ).fill(-32768));
    const k = (j - b * PER) * PER + i - a * PER;
    square[k] = Math.max(square[k], Math.round(top * 100));
  }

  /** A roof: heights every so many metres, in centimetres, and `none` where
   *  there is not one. Only the cells it covers all of count. */
  roof(
    x0: number,
    z0: number,
    every: number,
    width: number,
    cm: Int16Array,
    none: number,
  ): void {
    const c = UNSEEN.cell;
    const cells = new Map<number, [number, number]>();
    cm.forEach((h, k) => {
      if (h === none) {
        return;
      }
      const i = Math.floor((x0 + (k % width) * every - this.x0) / c);
      const j = Math.floor((z0 + Math.floor(k / width) * every - this.z0) / c);
      const cell = cells.get(j * 65536 + i);
      if (cell) {
        cell[0]++;
        cell[1] = Math.min(cell[1], h);
      } else {
        cells.set(j * 65536 + i, [1, h]);
      }
    });
    const full = Math.floor(c / every) ** 2;
    cells.forEach(([n, h], key) => {
      if (n >= full) {
        this.raise(key % 65536, Math.floor(key / 65536), h / 100);
      }
    });
  }

  at(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / UNSEEN.cell);
    const j = Math.floor((z - this.z0) / UNSEEN.cell);
    const a = (i / PER) | 0;
    const b = (j / PER) | 0;
    if (i < 0 || j < 0 || a >= this.wide || b >= this.high) {
      return -Infinity;
    }
    const square = this.squares[b * this.wide + a];
    const u = i - a * PER;
    const v = j - b * PER;
    if (square) {
      const h = square[v * PER + u];
      if (h > -32768) {
        return h / 100;
      }
    }
    const bit = PER / BITS;
    return this.low[
      (b * BITS + ((v / bit) | 0)) * this.wide * BITS +
        a * BITS +
        ((u / bit) | 0)
    ];
  }
}

/** Cells to a square, each way, and how many the ground is kept in. */
const PER = 32;
const BITS = 4;
/** Distances the skyline is kept at: four for each doubling. */
const RINGS = 44;
const ringOf = (d: number): number => (Math.log2(d) * 4) | 0;

export class Unseen {
  private readonly line = new Float32Array(UNSEEN.slivers * RINGS);
  private readonly boxes = new WeakMap<THREE.Mesh, THREE.Box3>();
  private readonly hidden: Array<[THREE.Mesh, number]> = [];
  private readonly ahead = new THREE.Vector3();
  /** Which way the first sliver is, and how much of a turn they all are. */
  private from = 0;
  private across = 0;
  /** How far off the nearest of the sea is that is not behind something,
   *  metres: none if it is further than is looked, or 0 if nobody knows. */
  sea = 0;

  constructor(private readonly blinds: Blinds) {}

  boxOf(mesh: THREE.Mesh): THREE.Box3 {
    let box = this.boxes.get(mesh);
    if (!box) {
      if (mesh.userData.box) {
        box = mesh.userData.box as THREE.Box3;
      } else if (mesh instanceof THREE.InstancedMesh) {
        mesh.computeBoundingBox();
        box = (mesh.boundingBox as THREE.Box3).clone();
        box.applyMatrix4(mesh.matrixWorld);
      } else {
        const {geometry} = mesh;
        // Some have been forgotten by now, being on the graphics card, and all
        // that is known of them is roughly how big they were.
        if (!geometry.boundingBox && geometry.attributes.position.array) {
          geometry.computeBoundingBox();
        }
        box =
          geometry.boundingBox?.clone() ??
          geometry.boundingSphere?.getBoundingBox(new THREE.Box3()) ??
          new THREE.Box3().setFromCenterAndSize(
            new THREE.Vector3(),
            new THREE.Vector3(1e5, 1e5, 1e5),
          );
        box.applyMatrix4(mesh.matrixWorld);
      }
      this.boxes.set(mesh, box);
    }
    return box;
  }

  /** Follows the skyline. False if there is no use in it from here. */
  private look(camera: THREE.PerspectiveCamera, above: number): boolean {
    this.sea = 0;
    if (above > UNSEEN.below) {
      return false;
    }
    camera.getWorldDirection(this.ahead);
    const {x, y, z} = this.ahead;
    const level = Math.sqrt(x * x + z * z);
    // Half of what is in view, corner to corner. Looking down it takes in more
    // of the way round, until it is all of it.
    const p = camera.projectionMatrix.elements;
    const half = Math.atan(Math.sqrt(1 / p[0] ** 2 + 1 / p[5] ** 2));
    if (level < 0.5 || Math.abs(Math.asin(y)) + half > 1.4) {
      return false;
    }
    const turn = Math.asin(Math.min(1, Math.sin(half) / level)) + 0.02;
    this.across = turn * 2;
    this.from = Math.atan2(z, x) - turn;
    const {x: ex, y: ey, z: ez} = camera.position;
    const {line, blinds} = this;
    if (blinds.at(ex, ez) > ey) {
      // Indoors.
      return false;
    }
    let sea = Infinity;
    for (let s = 0; s < UNSEEN.slivers; s++) {
      const a = this.from + ((s + 0.5) / UNSEEN.slivers) * this.across;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let most = -Infinity;
      let ring = 0;
      const row = s * RINGS;
      for (let d = 2; d < UNSEEN.reach; d += Math.max(1.8, d * 0.045)) {
        const now = ringOf(d);
        while (ring < now) {
          line[row + ring++] = most;
        }
        const top = blinds.at(ex + dx * d, ez + dz * d);
        // Off the edge of the map it is not known what there is.
        if (top <= 0 && top > -1e3 && d < sea && -ey / d >= most) {
          sea = d;
        }
        const up = (top - ey) / d;
        if (up > most) {
          most = up;
        }
      }
      while (ring < RINGS) {
        line[row + ring++] = most;
      }
    }
    this.sea = sea;
    return true;
  }

  private behind(box: THREE.Box3, eye: THREE.Vector3): boolean {
    const {min, max} = box;
    const nx = Math.max(min.x - eye.x, 0, eye.x - max.x);
    const nz = Math.max(min.z - eye.z, 0, eye.z - max.z);
    const near = Math.sqrt(nx * nx + nz * nz);
    if (near < 4) {
      return false;
    }
    let up = max.y + 0.3 - eye.y;
    if (up > 0) {
      up /= near;
    } else {
      const fx = Math.max(eye.x - min.x, max.x - eye.x);
      const fz = Math.max(eye.z - min.z, max.z - eye.z);
      up /= Math.sqrt(fx * fx + fz * fz);
    }
    // The ends of it, as it is seen from here, each side of its middle.
    const middle = Math.atan2(
      (min.z + max.z) / 2 - eye.z,
      (min.x + max.x) / 2 - eye.x,
    );
    const cos = Math.cos(middle);
    const sin = Math.sin(middle);
    let left = 0;
    let right = 0;
    for (let k = 0; k < 4; k++) {
      const x = (k & 1 ? max.x : min.x) - eye.x;
      const z = (k & 2 ? max.z : min.z) - eye.z;
      const off = Math.atan2(z * cos - x * sin, x * cos + z * sin);
      left = Math.min(left, off);
      right = Math.max(right, off);
    }
    const round = Math.PI * 2;
    const start = (((middle + left - this.from) % round) + round) % round;
    const each = this.across / UNSEEN.slivers;
    // It may begin before the first sliver and come in from the side.
    const first = start > Math.PI + this.across / 2 ? start - round : start;
    const s0 = Math.max(0, Math.floor(first / each) - 1);
    const s1 = Math.min(
      UNSEEN.slivers - 1,
      Math.ceil((first + right - left) / each) + 1,
    );
    if (s1 < s0) {
      // Out of the picture, which three will see for itself.
      return false;
    }
    const ring = Math.min(RINGS, ringOf(near)) - 1;
    for (let s = s0; s <= s1; s++) {
      if (this.line[s * RINGS + ring] < up) {
        return false;
      }
    }
    return true;
  }

  /** Puts away whatever cannot be seen from here, until `restore`. */
  hide(
    camera: THREE.PerspectiveCamera,
    above: number,
    groups: ReadonlyArray<ReadonlyArray<THREE.Object3D>>,
  ): void {
    if (!this.look(camera, above)) {
      return;
    }
    for (const group of groups) {
      for (const thing of group) {
        const mesh = thing as THREE.Mesh;
        if (
          mesh.isMesh &&
          mesh.visible &&
          // Not one that is put away already, or it would be put back as that.
          mesh.layers.mask !== 0 &&
          mesh.frustumCulled &&
          this.behind(this.boxOf(mesh), camera.position)
        ) {
          // Not `visible`, which others have a say in.
          this.hidden.push([mesh, mesh.layers.mask]);
          mesh.layers.mask = 0;
        }
      }
    }
  }

  restore(): void {
    for (const [mesh, mask] of this.hidden) {
      mesh.layers.mask = mask;
    }
    this.hidden.length = 0;
  }
}
