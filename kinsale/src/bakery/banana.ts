import * as THREE from "three";
import {BAKERY} from "../config";
import {BOWL} from "./bowl";
import {Spring} from "./food";

// One big banana, peeled and lying in the bowl. It is squashed where the masher
// comes down on it and not anywhere else, so it is kept as how flat each bit of
// it is, from one end to the other.

const B = BAKERY.loaf.banana;
const ALONG = 72;
const ROUND = 28;

interface Part {
  x: number;
  z: number;
  /** How flat it is, from 0 to 1, and how tall on its way there. */
  flat: number;
  tall: Spring;
}

const shade = new THREE.Color();
const FLESH = new THREE.Color(0xffe27a);
const DEEP = new THREE.Color(0xe2ad3c);
const TIP = new THREE.Color(0x6b4a26);

/** How thick it is there, of 1: blunt at the one end, and drawn out at the
 *  other, where the stalk was. */
const thick = (t: number): number => {
  const {smoothstep: s} = THREE.MathUtils;
  return (
    Math.sqrt(Math.max(0, s(t, -0.02, 0.17))) *
    (1 - 0.62 * s(t, 0.72, 0.97)) *
    Math.sqrt(Math.max(0, 1 - s(t, 0.975, 1.001)))
  );
};

/** How high the bowl is there, which comes up towards the sides: the same way as
 *  the one in bake.ts, and clear of it. */
const inside = (x: number, z: number): number =>
  0.011 + 0.09 * Math.max(0, (Math.hypot(x, z) - 0.04) / 0.07) ** 1.8;

export class Banana {
  readonly mesh: THREE.Mesh;
  readonly parts: Array<Part> = [];
  private readonly at: THREE.BufferAttribute;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    const many = (ALONG + 1) * (ROUND + 1);
    this.at = new THREE.BufferAttribute(new Float32Array(many * 3), 3);
    const colours = new Float32Array(many * 3);
    const index: Array<number> = [];
    for (let i = 0; i <= ALONG; i++) {
      const t = i / ALONG;
      const end = Math.max(1 - t / 0.03, (t - 0.965) / 0.03);
      for (let j = 0; j <= ROUND; j++) {
        const k = i * (ROUND + 1) + j;
        const a = (j / ROUND) * Math.PI * 2;
        // The strings of it, down the corners.
        const line = Math.max(0, Math.cos(a * 5 + 0.3)) ** 10;
        shade
          .copy(FLESH)
          .lerp(DEEP, 0.55 * line + 0.18 * Math.sin(t * 90 + a * 3) ** 2)
          .lerp(TIP, THREE.MathUtils.clamp(end, 0, 1) * 0.9)
          .toArray(colours, k * 3);
        if (i < ALONG && j < ROUND) {
          const up = k + ROUND + 1;
          index.push(k, k + 1, up, up, k + 1, up + 1);
        }
      }
    }
    geometry.setAttribute("position", this.at);
    geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.5,
        clearcoat: 0.2,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.position.set(BOWL[0], 0, BOWL[1]);
    for (let k = 0; k < B.parts; k++) {
      const [x, z] = this.spine((k + 0.5) / B.parts);
      this.parts.push({x, z, flat: 0, tall: new Spring(1, 700, 20)});
    }
    this.show(0);
  }

  /** Where the middle of it is so far along, and which way is out from the bend. */
  private spine(t: number): [number, number, number, number] {
    const a = (t - 0.5) * 2 * B.bend + 0.35;
    const [nx, nz] = [Math.sin(a), Math.cos(a)];
    const back = B.round * 0.8;
    return [
      nx * B.round - Math.sin(0.35) * back,
      nz * B.round - Math.cos(0.35) * back,
      nx,
      nz,
    ];
  }

  get mashed(): number {
    return this.parts.reduce((sum, p) => sum + p.flat, 0) / B.parts;
  }

  /** The masher comes down there. Whether there was any left to squash. */
  press(x: number, z: number): boolean {
    let any = false;
    for (const p of this.parts) {
      if (Math.hypot(p.x - x, p.z - z) < BAKERY.loaf.reach) {
        any ||= p.flat < 1;
        p.flat = Math.min(1, p.flat + BAKERY.loaf.squash);
      }
    }
    return any;
  }

  show(dt: number): void {
    const {at, parts} = this;
    const talls = parts.map(p =>
      THREE.MathUtils.clamp(p.tall.step(1 - 0.84 * p.flat, dt), 0.1, 1.15),
    );
    for (let i = 0; i <= ALONG; i++) {
      const t = i / ALONG;
      // Between one bit and the next.
      const along = THREE.MathUtils.clamp(t * B.parts - 0.5, 0, B.parts - 1);
      const k = Math.min(B.parts - 2, Math.floor(along));
      const on = THREE.MathUtils.smoothstep(along - k, 0, 1);
      const tall = talls[k] + (talls[k + 1] - talls[k]) * on;
      const wide = Math.min(1.9, 1 / Math.sqrt(tall));
      const mess = Math.max(0, 1 - tall);
      const [x, z, nx, nz] = this.spine(t);
      const r = B.r * thick(t);
      const low = inside(x, z);
      for (let j = 0; j <= ROUND; j++) {
        const a = (j / ROUND) * Math.PI * 2;
        // Five sides to it, just about; and no shape at all once it is squashed.
        const side = 1 + 0.035 * Math.cos(a * 5 + 0.3);
        const lumps =
          1 +
          mess *
            (0.2 * Math.sin(t * 41 + Math.round(Math.cos(a)) * 2) +
              0.13 * Math.sin(t * 83 + a * 2));
        const out = Math.cos(a) * r * side * wide * lumps;
        const up = (Math.sin(a) * side + 1) * r * tall * (2 - lumps);
        const [px, pz] = [x + nx * out, z + nz * out];
        at.setXYZ(
          i * (ROUND + 1) + j,
          px,
          Math.max(low + up, inside(px, pz) + up * 0.5),
          pz,
        );
      }
    }
    at.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}
