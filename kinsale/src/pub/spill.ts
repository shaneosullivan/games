import * as THREE from "three";
import {PUB} from "../config";

// Stout that is not in a glass: the drops of it in the air, and where it lies on
// the counter and the floor. It lies in squares, each so deep, and runs from the
// deeper to the shallower as long as it is deeper than will stay put. At the
// edge of the counter it runs off, and drips.

type Give = (x: number, z: number, much: number) => void;

class Puddle {
  readonly mesh: THREE.Mesh;
  private readonly deep: Float32Array;
  private readonly next: Float32Array;
  /** How thick it stands in each, or it would only ever spread in a ring. */
  private readonly stays: Float32Array;
  private readonly bytes: Uint8Array<ArrayBuffer>;
  private readonly map: THREE.DataTexture;
  private wet = false;
  private due = 0;

  constructor(
    private readonly size: {cell: number; across: number; along: number},
    /** Its corner nearest to nothing. */
    private readonly at: THREE.Vector3,
    /** Off the edge with it; or the edges are walls. */
    private readonly over: Give | null,
  ) {
    const {cell, across, along} = size;
    this.deep = new Float32Array(across * along);
    this.next = new Float32Array(across * along);
    const [p, q, r] = [0, 0, 0].map(() => Math.random() * 9);
    const wavy = (i: number, j: number): number =>
      Math.sin(i * 0.31 + p + 1.3 * Math.sin(j * 0.23 + q)) *
        Math.sin(j * 0.37 + r) +
      0.5 * Math.sin(i * 0.83 + j * 0.61 + q);
    this.stays = Float32Array.from(
      {length: across * along},
      (_, k) =>
        PUB.spill.film *
        Math.exp(
          0.75 * wavy(k % across, Math.floor(k / across)) +
            (Math.random() - 0.5) * 0.5,
        ),
    );
    this.bytes = new Uint8Array(across * along);
    this.map = new THREE.DataTexture(
      this.bytes,
      across,
      along,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    );
    this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
    this.map.unpackAlignment = 1;
    this.map.needsUpdate = true;
    const [w, d] = [across * cell, along * cell];
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        uniforms: {
          deep: {value: this.map},
          one: {value: new THREE.Vector2(1 / across, 1 / along)},
        },
        vertexShader: /* glsl */ `
          varying vec2 vAt;
          varying vec3 vWorld;
          void main() {
            vAt = vec2(uv.x, 1.0 - uv.y);
            vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D deep;
          uniform vec2 one;
          varying vec2 vAt;
          varying vec3 vWorld;
          float h(vec2 o) {
            vec2 p = vAt + o * one;
            return 0.4 * texture2D(deep, p).r + 0.15 * (texture2D(deep, p + vec2(one.x, 0.0)).r
              + texture2D(deep, p - vec2(one.x, 0.0)).r + texture2D(deep, p + vec2(0.0, one.y)).r
              + texture2D(deep, p - vec2(0.0, one.y)).r);
          }
          void main() {
            float d = h(vec2(0.0));
            float a = smoothstep(0.035, 0.09, d);
            if (a < 0.01) discard;
            vec2 lean = vec2(h(vec2(1.0, 0.0)) - h(vec2(-1.0, 0.0)), h(vec2(0.0, 1.0)) - h(vec2(0.0, -1.0)));
            vec3 n = normalize(vec3(-lean.x * 1.6, 1.0, -lean.y * 1.6));
            vec3 eye = normalize(cameraPosition - vWorld);
            vec3 c = mix(vec3(0.085, 0.03, 0.01), vec3(0.018, 0.007, 0.003), smoothstep(0.06, 0.6, d));
            // A pale line of froth round the edge of it.
            float rim = smoothstep(0.035, 0.07, d) * smoothstep(0.15, 0.085, d);
            c = mix(c, vec3(0.42, 0.27, 0.13), rim * 0.4);
            float shine = pow(max(0.0, dot(reflect(-eye, n), normalize(vec3(0.1, 0.8, 0.6)))), 260.0);
            float sky = pow(1.0 - max(0.0, dot(n, eye)), 4.0);
            c += vec3(1.0, 0.85, 0.66) * (0.9 * shine + 0.13 * sky);
            gl_FragColor = vec4(c, a * 0.95);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.position.set(at.x + w / 2, at.y + 0.0012, at.z + d / 2);
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  /** So much of a glass, here. False if this is not over it. */
  add(x: number, z: number, much: number): boolean {
    const {cell, across, along} = this.size;
    const i = Math.floor((x - this.at.x) / cell);
    const j = Math.floor((z - this.at.z) / cell);
    if (i < 0 || j < 0 || i >= across || j >= along) {
      return false;
    }
    this.deep[j * across + i] += (much * PUB.spill.glass) / (cell * cell);
    this.wet = true;
    return true;
  }

  step(dt: number): void {
    if (!this.wet) {
      return;
    }
    this.mesh.visible = true;
    // Always by the same amount of time, or it would blow up on a slow one.
    this.due = Math.min(this.due + dt, 0.05);
    for (; this.due > 0; this.due -= 1 / 90) {
      this.run();
    }
    for (let k = 0; k < this.bytes.length; k++) {
      this.bytes[k] = Math.min(255, this.deep[k] * 85000);
    }
    this.map.needsUpdate = true;
  }

  private run(): void {
    const {deep, next, stays, over} = this;
    const {cell, across, along} = this.size;
    const {glass} = PUB.spill;
    next.set(deep);
    for (let j = 0; j < along; j++) {
      for (let i = 0; i < across; i++) {
        const k = j * across + i;
        const h = deep[k];
        const film = stays[k];
        if (h <= film) {
          continue;
        }
        for (let n = 0; n < 4; n++) {
          const a = i + (n === 0 ? 1 : n === 1 ? -1 : 0);
          const b = j + (n === 2 ? 1 : n === 3 ? -1 : 0);
          const off = a < 0 || b < 0 || a >= across || b >= along;
          if (off && !over) {
            continue;
          }
          const there = off ? 0 : deep[b * across + a];
          const runs = Math.min((h - film) * 0.24, (h - there) * 0.2);
          if (runs <= 0) {
            continue;
          }
          next[k] -= runs;
          if (off) {
            over?.(
              this.at.x + (a + 0.5) * cell,
              this.at.z + (b + 0.5) * cell,
              (runs * cell * cell) / glass,
            );
          } else {
            next[b * across + a] += runs;
          }
        }
      }
    }
    deep.set(next);
  }

  wipe(): void {
    this.deep.fill(0);
    this.bytes.fill(0);
    this.map.needsUpdate = true;
    this.wet = false;
    this.mesh.visible = false;
  }
}

const spot = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const matrix = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, 1, 0);

/** In the pub's own metres. */
export class Spill {
  readonly group = new THREE.Group();
  private readonly counter: Puddle;
  private readonly floor: Puddle;
  private readonly drops: THREE.InstancedMesh;
  private readonly at: Array<THREE.Vector3> = [];
  private readonly going: Array<THREE.Vector3> = [];
  private readonly holds: Float32Array;
  private readonly colour = new THREE.Color();
  private next = 0;
  private readonly edges = new Map<
    number,
    {x: number; z: number; much: number}
  >();
  /** How many have landed on something since it was last asked. */
  landed = 0;

  constructor() {
    const {counter, floor, drops} = PUB.spill;
    const {back, top} = PUB.bar;
    const [x] = PUB.pour.at;
    const wide = counter.across * counter.cell;
    this.counter = new Puddle(
      counter,
      new THREE.Vector3(x - wide / 2, top, back),
      (px, pz, much) => {
        // Kept until there is a drop of it.
        const key = Math.round(px * 25) * 2 + (pz < back ? 0 : 1);
        const edge = this.edges.get(key) ?? {x: px, z: pz, much: 0};
        edge.much += much;
        this.edges.set(key, edge);
      },
    );
    this.floor = new Puddle(
      floor,
      new THREE.Vector3(
        x - (floor.across * floor.cell) / 2,
        0,
        back - floor.along * floor.cell + 0.1,
      ),
      null,
    );
    this.holds = new Float32Array(drops);
    this.drops = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshStandardMaterial({roughness: 0.12}),
      drops,
    );
    this.drops.frustumCulled = false;
    this.drops.castShadow = true;
    matrix.makeScale(0, 0, 0);
    for (let k = 0; k < drops; k++) {
      this.at.push(new THREE.Vector3());
      this.going.push(new THREE.Vector3());
      this.drops.setMatrixAt(k, matrix);
      this.drops.setColorAt(k, this.colour.set(0x5c2e14));
    }
    this.group.add(this.counter.mesh, this.floor.mesh, this.drops);
  }

  /** A drop with so much in it, on its way. */
  fling(
    at: THREE.Vector3,
    going: THREE.Vector3,
    much: number,
    froth = false,
  ): void {
    const k = this.next;
    this.next = (k + 1) % this.at.length;
    // One that is still in the air has to come down somewhere.
    if (this.holds[k] > 0) {
      this.land(k);
    }
    this.at[k].copy(at);
    this.going[k].copy(going);
    this.holds[k] = Math.max(much, 1e-6);
    this.drops.setColorAt(k, this.colour.set(froth ? 0xb98a52 : 0x5c2e14));
    if (this.drops.instanceColor) {
      this.drops.instanceColor.needsUpdate = true;
    }
  }

  /** Straight on to the counter. */
  pour(x: number, z: number, much: number): void {
    this.counter.add(x, z, much);
  }

  private land(k: number): void {
    const {x, y, z} = this.at[k];
    const much = this.holds[k];
    this.holds[k] = 0;
    if (y > PUB.bar.top - 0.05 && this.counter.add(x, z, much)) {
      return;
    }
    this.floor.add(x, z, much);
  }

  step(dt: number): void {
    const {gravity} = PUB.spill;
    const {back, front, top} = PUB.bar;
    for (const [key, {x, z, much}] of this.edges) {
      if (much > 0.0009) {
        this.edges.delete(key);
        const out = z < back ? -1 : 1;
        this.fling(
          spot.set(x, top - 0.02, (out < 0 ? back : front) + out * 0.012),
          size.set((Math.random() - 0.5) * 0.06, -0.1, out * 0.05),
          much,
        );
      }
    }
    for (let k = 0; k < this.at.length; k++) {
      if (this.holds[k] <= 0) {
        continue;
      }
      const at = this.at[k];
      const going = this.going[k];
      going.y -= gravity * dt;
      const was = at.y;
      at.addScaledVector(going, dt);
      const over = at.z > back && at.z < front;
      const hit = over && was >= top && at.y < top ? top : at.y < 0 ? 0 : null;
      if (hit !== null) {
        at.y = hit;
        this.landed++;
        this.land(k);
        matrix.makeScale(0, 0, 0);
      } else {
        // Drawn out along the way it is going.
        const fast = going.length();
        const r = Math.min(0.0055, 0.0008 + Math.cbrt(this.holds[k]) * 0.017);
        turn.setFromUnitVectors(DOWN, size.copy(going).divideScalar(fast || 1));
        const long = 1 + Math.min(2.4, fast * 0.7);
        matrix.compose(at, turn, size.set(r, r * long, r));
      }
      this.drops.setMatrixAt(k, matrix);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    this.counter.step(dt);
    this.floor.step(dt);
  }

  /** With a cloth. */
  wipe(): void {
    this.counter.wipe();
    this.floor.wipe();
    this.edges.clear();
    this.holds.fill(0);
    matrix.makeScale(0, 0, 0);
    for (let k = 0; k < this.at.length; k++) {
      this.drops.setMatrixAt(k, matrix);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
