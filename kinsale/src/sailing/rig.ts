import * as THREE from "three";
import {SAILING} from "../config";
import {dress} from "../render/lit";

// The sails of a yacht, which are only up while somebody is sailing it: one
// behind the mast and one in front, in the boat's own metres with the bow
// toward +x. world/boats.ts has the mast and the boom that they are on.

const ACROSS = 8;
const UP = 12;

/** Where a corner of one is, before there is any wind in it. */
type Cut = (u: number, v: number) => readonly [number, number];

const mix = THREE.MathUtils.lerp;

/** Up the mast and out along the boom. The back edge bows out a little. */
const MAIN: Cut = (u, v) => [
  0.66 - u * 3.5 * Math.max(0, 1 - v) ** 0.82,
  2.58 + v * 10.3,
];

/** Down the wire from the top of the mast to the bow, and back to the mast. */
const JIB: Cut = (u, v) => [
  mix(mix(4.9, 1.0, u), 0.95, v),
  mix(mix(1.75, 2.1, u), 12.2, v),
];

class Sail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly at: THREE.BufferAttribute;

  constructor(
    private readonly cut: Cut,
    material: THREE.Material,
    /** The jib is let out to the side at its free corner. */
    private readonly loose: number,
  ) {
    const g = new THREE.BufferGeometry();
    this.at = new THREE.BufferAttribute(
      new Float32Array((ACROSS + 1) * (UP + 1) * 3),
      3,
    );
    this.at.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.at);
    const index: Array<number> = [];
    for (let j = 0; j < UP; j++) {
      for (let i = 0; i < ACROSS; i++) {
        const a = j * (ACROSS + 1) + i;
        const b = a + ACROSS + 1;
        index.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** `up` is how much of it is hoisted, and `side` how full it is and on which
   *  side, from -1 to 1. */
  shape(up: number, side: number, time: number): void {
    const foot = this.cut(0, 0)[1];
    // With little wind in it, it flaps.
    const loose = 1 + 2.5 * (1 - Math.min(1, Math.abs(side) * 1.3));
    let n = 0;
    for (let j = 0; j <= UP; j++) {
      const v = j / UP;
      for (let i = 0; i <= ACROSS; i++) {
        const u = i / ACROSS;
        const [x, y] = this.cut(u, v);
        const narrow = 1 - v * 0.75;
        // Fullest a little way in from the front edge, and it trembles along
        // the back one.
        const full = Math.sin(Math.PI * u ** 0.75) * Math.sqrt(1 - v * 0.9);
        const shiver =
          0.05 * loose * u * u * narrow * Math.sin(time * 7 - u * 5 + v * 9);
        const z =
          side * SAILING.belly * (full + this.loose * u * narrow) + shiver;
        this.at.setXYZ(n++, x, foot + (y - foot) * up, z);
      }
    }
    this.at.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export class Rig {
  readonly group = new THREE.Group();
  /** How much of the sails is up, from 0 to 1, and how full they are. */
  private up = 0;
  private side = 0;
  private time = 0;
  private readonly sails: ReadonlyArray<Sail>;

  constructor() {
    const material = dress(
      new THREE.MeshStandardMaterial({
        color: SAILING.cloth,
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    this.sails = [new Sail(MAIN, material, 0.06), new Sail(JIB, material, 0.5)];
    this.group.add(...this.sails.map(one => one.mesh));
    this.group.visible = false;
  }

  /** One frame: whether they are to be up, and which side the wind has them
   *  out on and how hard, from -1 to 1. */
  update(hoisted: boolean, wind: number, dt: number): void {
    this.time += dt;
    const by = dt / SAILING.hoist;
    this.up = THREE.MathUtils.clamp(this.up + (hoisted ? by : -by), 0, 1);
    this.side += (wind - this.side) * (1 - Math.exp(-SAILING.eases * dt));
    this.group.visible = this.up > 0.01;
    if (this.group.visible) {
      const t = this.up;
      const eased = t * t * (3 - 2 * t);
      this.sails.forEach(one => one.shape(eased, this.side, this.time));
    }
  }
}
