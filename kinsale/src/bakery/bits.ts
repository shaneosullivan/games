import * as THREE from "three";
import {BAKERY} from "../config";

// Small things that fall: flour, sugar, berries, drops of batter and lemon,
// sprinkles. Each falls, bounces off whatever `floor` says is under it, and
// either rolls to a stop or sticks.

export interface BitKind {
  shape: THREE.BufferGeometry;
  /** Half of how big it is, metres. */
  r: number;
  /** How much it bounces, from 0 to 1; 0 sticks where it lands. */
  bounce: number;
  rough?: number;
  most: number;
}

/** What is under a place: how high it is, and which way is out of it. `eats` is
 *  that whatever lands there is gone, and is told of. */
export interface Under {
  y: number;
  nx?: number;
  nz?: number;
  eats?: boolean;
}

const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const about = new THREE.Euler();
const big = new THREE.Vector3();
const lies = new THREE.Matrix4();
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  size: number;
  still: boolean;
  live: boolean;
  flat: number;
  /** What it is on goes about, and takes it along. */
  on: THREE.Object3D | null;
}

export class Bits {
  readonly mesh: THREE.InstancedMesh;
  private readonly all: Array<Bit> = [];
  private next = 0;
  /** Told of one that was eaten. */
  onLand: () => void = () => {};

  constructor(
    private readonly kind: BitKind,
    private readonly floor: (x: number, y: number, z: number) => Under,
  ) {
    this.mesh = new THREE.InstancedMesh(
      kind.shape,
      new THREE.MeshStandardMaterial({roughness: kind.rough ?? 0.6}),
      kind.most,
    );
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    for (let k = 0; k < kind.most; k++) {
      this.all.push({
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        size: 1,
        still: true,
        live: false,
        flat: 1,
        on: null,
      });
      this.mesh.setMatrixAt(k, NONE);
      this.mesh.setColorAt(k, new THREE.Color(0xffffff));
    }
  }

  get moving(): number {
    return this.all.filter(b => b.live && !b.still).length;
  }

  drop(
    from: THREE.Vector3,
    going: THREE.Vector3,
    colour: number | THREE.Color,
    size = 1,
  ): void {
    const k = this.next;
    this.next = (k + 1) % this.all.length;
    const b = this.all[k];
    b.p.copy(from);
    b.v.copy(going);
    b.spin.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    b.size = size;
    b.live = true;
    b.still = false;
    b.flat = 1;
    this.mesh.setColorAt(k, new THREE.Color(colour));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** Everything that lies within `r` of a place goes along with that by so
   *  much. */
  carry(x: number, z: number, r: number, by: THREE.Vector3): void {
    for (const b of this.all) {
      if (b.live && Math.hypot(b.p.x - x, b.p.z - z) < r) {
        b.p.add(by);
      }
    }
    this.lay();
  }

  /** Whatever is down is looked at again, as what it lay on has moved. */
  wake(): void {
    this.all.forEach(b => (b.still = false));
  }

  clear(): void {
    this.all.forEach(b => (b.live = false));
    this.lay();
  }

  step(dt: number): void {
    let any = false;
    const {r, bounce} = this.kind;
    for (const b of this.all) {
      if (!b.live || b.still) {
        continue;
      }
      any = true;
      b.v.y -= BAKERY.gravity * dt;
      b.p.addScaledVector(b.v, dt);
      const half = r * b.size;
      const {y, nx = 0, nz = 0, eats} = this.floor(b.p.x, b.p.y, b.p.z);
      if (b.p.y - half > y) {
        continue;
      }
      if (eats) {
        b.live = false;
        this.onLand();
        continue;
      }
      b.p.y = y + half * (bounce ? 1 : 0.35);
      if (bounce === 0) {
        b.still = true;
        b.flat = 0.45;
        continue;
      }
      // Off it the way that it faces.
      const n = at.set(nx, 1, nz).normalize();
      const into = b.v.dot(n);
      if (into < 0) {
        b.v.addScaledVector(n, -into * (1 + bounce));
      }
      b.v.multiplyScalar(Math.exp(-7 * dt) * 0.93);
      b.spin.multiplyScalar(0.86);
      if (b.v.lengthSq() < 0.0009 && Math.hypot(nx, nz) < 0.5) {
        b.still = true;
      }
    }
    // They do not go through each other. Only those that bounce are big enough
    // for anybody to see it.
    if (any && bounce > 0.2) {
      this.part();
    }
    if (any) {
      this.lay();
    }
  }

  private part(): void {
    const live = this.all.filter(b => b.live);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const [a, b] = [live[i], live[j]];
        const reach = this.kind.r * (a.size + b.size) * 0.95;
        at.copy(b.p).sub(a.p);
        const off = at.length();
        if (off >= reach || off < 1e-6) {
          continue;
        }
        at.multiplyScalar((reach - off) / off / 2);
        a.p.sub(at);
        b.p.add(at);
        if (reach - off > 0.001) {
          a.still = b.still = false;
        }
      }
    }
  }

  private lay(): void {
    this.all.forEach((b, k) => {
      if (!b.live) {
        this.mesh.setMatrixAt(k, NONE);
        return;
      }
      const t = b.p.x * 60 + b.p.z * 50;
      about.set(b.spin.x + t, b.spin.y, b.spin.z + t);
      turn.setFromEuler(b.flat < 1 ? about.set(0, b.spin.y, 0) : about);
      lies.compose(
        b.p,
        turn,
        big.set(
          b.size / b.flat ** 0.4,
          b.size * b.flat,
          b.size / b.flat ** 0.4,
        ),
      );
      this.mesh.setMatrixAt(k, lies);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
