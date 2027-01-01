import * as THREE from "three";
import {BAKERY} from "../config";

// What food is made of: something that changes as it cooks, and something wet
// that spreads out until it has set.

/** Value noise, and a few sizes of it on top of each other. */
const NOISE = /* glsl */ `
  float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fHash(i), fHash(i + vec2(1, 0)), f.x),
      mix(fHash(i + vec2(0, 1)), fHash(i + vec2(1, 1)), f.x), f.y);
  }
  float fMany(vec2 p) {
    return 0.55 * fNoise(p) + 0.3 * fNoise(p * 2.3 + 7.0) + 0.15 * fNoise(p * 5.1 + 3.0);
  }`;

export interface Cooked {
  material: THREE.MeshPhysicalMaterial;
  uniforms: Record<string, THREE.IUniform>;
}

/** Something that is painted by `paint`, a piece of shader that has `vFood`, how
 *  far out from the middle it is from 0 to 1 and round it, and sets `c`, the
 *  colour, and `a`, how much of what is behind it is hidden. */
export function cooks(
  paint: string,
  uniforms: Record<string, THREE.IUniform>,
  how: THREE.MeshPhysicalMaterialParameters = {},
): Cooked {
  const material = new THREE.MeshPhysicalMaterial({roughness: 0.6, ...how});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFood;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvFood = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vFood;
        ${Object.keys(uniforms)
          .map(name => `uniform float ${name};`)
          .join("\n")}
        ${NOISE}`,
      )
      .replace(
        "#include <color_fragment>",
        `{ vec3 c = diffuseColor.rgb; float a = 1.0;
          ${paint}
          diffuseColor = vec4(c, a * diffuseColor.a); }`,
      );
  };
  // Or two with a different paint would be taken for the same.
  material.customProgramCacheKey = () => paint;
  return {material, uniforms};
}

const RAYS = 44;
const RINGS = 7;

/** A wet round of something: batter, or the white of an egg. It is how far out it
 *  has got each way from its middle. */
export class Pool {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** Where the middle of it is, in the pan. */
  x = 0;
  z = 0;
  /** How much of it there is, cubic metres, and from 0 to 1 how firm it is. */
  much = 0;
  firm = 0;
  readonly out = new Float32Array(RAYS).fill(0.004);
  private readonly wild: Float32Array;

  constructor(
    material: THREE.Material,
    private readonly thick: number,
    /** How uneven the edge of it is, as a share. */
    wild: number,
    private readonly size = 1,
  ) {
    const [a, b, c] = [0, 0, 0].map(() => Math.random() * 7);
    this.wild = Float32Array.from({length: RAYS}, (_, k) => {
      const t = (k / RAYS) * Math.PI * 2;
      return (
        1 +
        wild *
          (Math.sin(2 * t + a) +
            0.7 * Math.sin(3 * t + b) +
            0.5 * Math.sin(5 * t + c))
      );
    });
    const shape = new THREE.BufferGeometry();
    const n = 1 + RINGS * RAYS;
    shape.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(n * 3), 3),
    );
    const uv = new Float32Array(n * 2);
    uv.set([0.5, 0.5]);
    for (let i = 1; i <= RINGS; i++) {
      for (let k = 0; k < RAYS; k++) {
        const t = (k / RAYS) * Math.PI * 2;
        const r = ringAt(i) / 2;
        uv.set(
          [0.5 + r * Math.cos(t), 0.5 + r * Math.sin(t)],
          (1 + (i - 1) * RAYS + k) * 2,
        );
      }
    }
    shape.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const index: Array<number> = [];
    for (let k = 0; k < RAYS; k++) {
      const next = (k + 1) % RAYS;
      index.push(0, 1 + next, 1 + k);
      for (let i = 0; i < RINGS - 1; i++) {
        const [p, q] = [1 + i * RAYS + k, 1 + i * RAYS + next];
        index.push(p, q, p + RAYS, q, q + RAYS, p + RAYS);
      }
    }
    shape.setIndex(index);
    this.mesh = new THREE.Mesh(shape, material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  get wide(): number {
    return this.out.reduce((a, b) => a + b, 0) / RAYS;
  }

  reach(t: number): number {
    const k = (((t / (Math.PI * 2)) % 1) + 1) * RAYS;
    return this.out[Math.floor(k) % RAYS];
  }

  /** Spreads for a while: down the way the pan `leans`, and as far as its edge. */
  step(dt: number, lean: readonly [number, number], edge: number): void {
    const {out, much} = this;
    const flat = Math.sqrt(much / this.thick / Math.PI);
    const runny = (1 - this.firm) ** 2;
    const soon = 1 - Math.exp(-5 * runny * dt);
    for (let k = 0; k < RAYS; k++) {
      const t = (k / RAYS) * Math.PI * 2;
      const [c, s] = [Math.cos(t), Math.sin(t)];
      const down = 1 + 2.6 * (c * lean[0] + s * lean[1]);
      let to = flat * this.wild[k] * Math.max(0.35, down);
      // As far as the side of the pan that way.
      const b = this.x * c + this.z * s;
      const room = this.x ** 2 + this.z ** 2 - edge ** 2;
      to = Math.min(to, -b + Math.sqrt(Math.max(0, b * b - room)));
      out[k] += (to - out[k]) * soon;
    }
    this.shape();
  }

  /** How high it is there, as a share of how far out that is. */
  private high(share: number): number {
    return this.thick * this.size * (1 - share ** 5) ** 0.5;
  }

  private shape(): void {
    const at = this.mesh.geometry.getAttribute("position");
    at.setXYZ(0, this.x, this.high(0), this.z);
    for (let i = 1; i <= RINGS; i++) {
      const share = ringAt(i);
      for (let k = 0; k < RAYS; k++) {
        const t = (k / RAYS) * Math.PI * 2;
        const r = this.out[k] * share;
        at.setXYZ(
          1 + (i - 1) * RAYS + k,
          this.x + Math.cos(t) * r,
          this.high(share),
          this.z + Math.sin(t) * r,
        );
      }
    }
    at.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/** Closer together towards the edge, which is where it is round. */
const ringAt = (i: number): number => 1 - (1 - i / RINGS) ** 1.7;

/** What is poured from `from` down to `to`: thin, and gone when it is not. */
export class Stream {
  readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;

  constructor(colour: number) {
    this.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 0.7, 1, 10, 6, true).translate(0, -0.5, 0),
      new THREE.MeshStandardMaterial({color: colour, roughness: 0.25}),
    );
    this.mesh.visible = false;
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  show(from: THREE.Vector3 | null, down = 0, r = 0.004, colour?: number): void {
    const {mesh} = this;
    mesh.visible = from !== null && from.y > down;
    if (from) {
      mesh.position.copy(from);
      const wide = r * (1 + 0.1 * Math.sin(performance.now() / 45));
      mesh.scale.set(wide, Math.max(0.001, from.y - down), wide);
      if (colour !== undefined) {
        mesh.material.color.set(colour);
      }
    }
  }
}

/** Something on a spring: it gets to where it is going, and past it, and back. */
export class Spring {
  v = 0;
  constructor(
    public x: number,
    private readonly stiff: number,
    private readonly damp: number,
  ) {}

  step(to: number, dt: number): number {
    // In small steps, or a slow tablet would have it fly off.
    const n = Math.ceil(dt / 0.006);
    for (let k = 0; k < n; k++) {
      const h = dt / n;
      this.v += ((to - this.x) * this.stiff - this.v * this.damp) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

/** Falls from `y` with `v` for `dt`. */
export const falls = (v: number, dt: number): number => v - BAKERY.gravity * dt;
