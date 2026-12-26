import * as THREE from "three";
import {SHOP, SUDS} from "../config";
import {painted} from "../render/painted";

/** Everything there ever is of it, in the tub and out. */
const ALL = SUDS.bubbles + SUDS.spilt;

/** The way over the side: how far out, and how high off the floor. Just clear
 *  of the outside of the tub, which is drawn in shop.ts. */
const WAY: ReadonlyArray<readonly [number, number]> = [
  [0.94, 1.0],
  [1.06, 1.1],
  [1.15, 1.08],
  [1.13, 0.98],
  [1.06, 0.68],
  [0.95, 0.3],
  [0.98, 0.05],
  [1.12, 0.03],
  [1.12 + SUDS.floor, 0.02],
];
const LONG = WAY.slice(1).map(([r, y], i) =>
  Math.hypot(r - WAY[i][0], y - WAY[i][1]),
);
const FAR = LONG.reduce((a, b) => a + b, 0);

/** Where on it something is, having gone a share of the way. */
function along(share: number): readonly [number, number] {
  let left = share * FAR;
  for (let i = 0; i < LONG.length; i++) {
    if (left <= LONG[i]) {
      const u = left / LONG[i];
      return [
        WAY[i][0] + (WAY[i + 1][0] - WAY[i][0]) * u,
        WAY[i][1] + (WAY[i + 1][1] - WAY[i][1]) * u,
      ];
    }
    left -= LONG[i];
  }
  return WAY[WAY.length - 1];
}

/** Foam on the bathwater. Every bubble has its own place and swells there as
 *  soap gets to it, so it comes up in islands that grow into one another. */
export class Suds {
  readonly mesh: THREE.InstancedMesh;
  private readonly at = new Float32Array(SUDS.bubbles * 3);
  private readonly size = new Float32Array(SUDS.bubbles);
  /** How swollen it ought to be, and how swollen it has got. */
  private readonly due = new Float32Array(SUDS.bubbles);
  private readonly now = new Float32Array(SUDS.bubbles);
  private time = 0;
  /** From nought to one, how much has gone over the side. */
  private over = 0;
  /** For each that does: which way it goes, how far, how soon, and how far it
   *  has got. */
  private readonly turn = new Float32Array(SUDS.spilt);
  private readonly goal = new Float32Array(SUDS.spilt);
  private readonly wait = new Float32Array(SUDS.spilt);
  private readonly gone = new Float32Array(SUDS.spilt);
  private readonly fat = new Float32Array(SUDS.spilt);
  private readonly there = new Float32Array(SUDS.spilt);

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 7),
      painted(
        new THREE.MeshLambertMaterial({color: 0xf6fbff, emissive: 0x24364a}),
        1,
      ),
      ALL,
    );
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    const blue = new THREE.Color();
    for (let i = 0; i < SUDS.bubbles; i++) {
      // Evenly spread, as the seeds of a sunflower are.
      const out = Math.sqrt((i + 0.5) / SUDS.bubbles);
      const a = i * 2.39996;
      this.size[i] = SUDS.size * (0.55 + Math.random() * 0.9);
      this.at.set(
        [
          Math.cos(a) * out * SUDS.wide,
          // Heaped up a little against the sides.
          Math.random() * SUDS.heap * (0.35 + out * 0.65),
          Math.sin(a) * out * SUDS.deep,
        ],
        i * 3,
      );
      this.mesh.setColorAt(
        i,
        blue.setHSL(0.55, 0.7, 0.9 + Math.random() * 0.1),
      );
    }
    for (let i = 0; i < SUDS.spilt; i++) {
      const a = i * 2.39996;
      this.turn[i] = a;
      this.goal[i] = (i + Math.random()) / SUDS.spilt;
      // In tongues: some ways round it is much quicker than others.
      const tongue = 0.5 + 0.5 * Math.sin(a * 3 + 1) * Math.sin(a * 2 + 0.4);
      this.wait[i] = this.goal[i] * (0.5 + 0.35 * tongue);
      this.fat[i] = SUDS.size * (0.8 + Math.random() * 1.1);
      this.mesh.setColorAt(
        SUDS.bubbles + i,
        blue.setHSL(0.55, 0.7, 0.9 + Math.random() * 0.1),
      );
    }
  }

  /** From nought, plain water, to one, a tub full of it. */
  get level(): number {
    return this.due.reduce((a, b) => a + b, 0) / SUDS.bubbles;
  }

  /** From nought to one, how much has gone over the side. */
  get spilt(): number {
    return this.over;
  }

  /** More bubble bath, in a tub that may have no room for it. */
  pour(dt: number, x: number, z: number): void {
    this.add(dt * SUDS.bath, x, z);
    if (this.level > SUDS.brim) {
      this.over = Math.min(1, this.over + dt * SUDS.spill);
    }
  }

  /** Soap has got in. `x` and `z` are from the middle of the tub. */
  add(much: number, x: number, z: number): void {
    for (let i = 0; i < SUDS.bubbles; i++) {
      const away = (this.at[i * 3] - x) ** 2 + (this.at[i * 3 + 2] - z) ** 2;
      const share = 0.35 + 3 * Math.exp(-away * 9);
      this.due[i] = Math.min(1, this.due[i] + much * share);
    }
  }

  /** Clean water, for the next dog. */
  clear(): void {
    this.due.fill(0);
    this.now.fill(0);
    this.over = 0;
    this.there.fill(0);
    this.gone.fill(0);
  }

  update(dt: number): void {
    const {at, size, due, now, mesh} = this;
    this.time += dt;
    const swell = 1 - Math.exp(-dt * 5);
    let any = 0;
    const m = new THREE.Matrix4();
    this.over = Math.max(0, this.over - dt * SUDS.pop);
    const tower = 1 + this.over * SUDS.tower;
    for (let i = 0; i < SUDS.bubbles; i++) {
      // They pop in the end, one by one.
      due[i] = Math.max(0, due[i] - dt * SUDS.pop * (0.4 + (i % 7) * 0.2));
      now[i] += (due[i] - now[i]) * swell;
      any = Math.max(any, now[i]);
      const r = size[i] * now[i];
      const bob = Math.sin(this.time * 1.4 + i * 1.7) * 0.004;
      m.makeScale(r, r * 0.85, r);
      m.setPosition(
        at[i * 3] + bob,
        at[i * 3 + 1] * now[i] * tower + bob,
        at[i * 3 + 2],
      );
      mesh.setMatrixAt(i, m);
    }
    this.spillOver(dt, swell, m);
    mesh.visible = any > 0.01;
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Down the outside of the tub and away across the floor. */
  private spillOver(dt: number, swell: number, m: THREE.Matrix4): void {
    const {mesh, over, turn, goal, wait, gone, fat, there} = this;
    let any = false;
    const slide = 1 - Math.exp(-dt * SUDS.slide);
    for (let i = 0; i < SUDS.spilt; i++) {
      const due = over > 0 ? Math.min(1, Math.max(0, (over - wait[i]) * 9)) : 0;
      there[i] += (due - there[i]) * swell;
      // It slides out and never back: it only shrinks where it is.
      gone[i] = there[i] < 0.01 ? 0 : gone[i] + (goal[i] - gone[i]) * slide;
      any ||= there[i] > 0.01;
      const [out, up] = along(gone[i]);
      const r = fat[i] * there[i];
      m.makeScale(r, r * 0.85, r);
      m.setPosition(
        Math.cos(turn[i]) * out,
        up * SHOP.table * 1.05 - mesh.position.y,
        // The tub is an oval, but it runs as far across the floor every way.
        Math.sin(turn[i]) *
          (Math.min(out, 1.15) * 0.72 + Math.max(0, out - 1.15)),
      );
      mesh.setMatrixAt(SUDS.bubbles + i, m);
    }
    mesh.count = any ? ALL : SUDS.bubbles;
  }
}
