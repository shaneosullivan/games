import * as THREE from "three";
import {BAKERY} from "../config";
import type {Floppy} from "./floppy";

// What is poured over the pancakes: lemon juice and chocolate sauce. It is kept
// as how deep it lies, on a grid seen from above, which is poured on to and then
// spreads. That is laid over the top pancake as a skin, whatever shape that came
// down in, and the light on it is worked out from the grid, so that it has round
// edges and shines. Where it gets to the edge it runs down the side.

const N = 192;
const SIZE = 0.26;
const CELL = SIZE / N;
const RINGS = 30;
const RAYS = 84;
const DRIPS = 28;

const at = new THREE.Vector3();
const way = new THREE.Vector3();
const turn = new THREE.Quaternion();
const big = new THREE.Vector3();
const lies = new THREE.Matrix4();

export interface SauceKind {
  /** The colour of it, and how much it hides what is under it where it is thin
   *  and where it is deep. */
  colour: number;
  hides: readonly [number, number];
  /** How uneven the top of it is, as water is: how steep, and nothing for what
   *  is too thick to be. That also stands up at its edges. */
  ripples: number;
  rough: number;
  /** How bright the window is in it. */
  shine: number;
  /** How wide what lands is, metres either way, and how deep, millimetres. */
  wide: number;
  deep: number;
  /** How quickly it spreads, and for how many seconds after the last of it. */
  runny: number;
  runs: number;
  /** How thick the stream is, metres. */
  stream: number;
  /** A drip over the edge: how wide, how long, metres, and how far apart. */
  drip: {wide: number; long: readonly [number, number]; apart: number};
}

interface Drip {
  from: THREE.Vector3;
  out: number;
  wide: number;
  long: number;
  age: number;
}

/** A drop that hangs: thin where it comes from, and round at the bottom. It is
 *  one long and one wide, and hangs from nothing. */
const dripShape = (): THREE.BufferGeometry => {
  const line: Array<THREE.Vector2> = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16;
    const neck = 0.34 + 0.16 * THREE.MathUtils.smoothstep(t, 0.3, 0.85);
    const ends = Math.sqrt(Math.min(1, (1 - t) / 0.16, (t + 0.01) / 0.1));
    line.push(new THREE.Vector2(neck * Math.min(1, ends), -t));
  }
  return new THREE.LatheGeometry(line.reverse(), 12);
};

export class Sauce {
  readonly group = new THREE.Group();
  private readonly deep = new Float32Array(N * N);
  private readonly next = new Float32Array(N * N);
  private readonly half = new Uint16Array(N * N);
  private readonly picture: THREE.DataTexture;
  private readonly skin: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly drops: THREE.InstancedMesh;
  private readonly drips: Array<Drip> = [];
  private wet = 0;
  private turns = 0;

  constructor(
    private readonly kind: SauceKind,
    /** Where the middle of the plate is. */
    private readonly x: number,
    private readonly z: number,
    /** One that lies over another is this much further off it, metres. */
    private readonly over: number,
  ) {
    // Half as exact as it might be: an iPad will not smooth between the others.
    this.picture = new THREE.DataTexture(
      this.half,
      N,
      N,
      THREE.RedFormat,
      THREE.HalfFloatType,
    );
    this.picture.minFilter = this.picture.magFilter = THREE.LinearFilter;
    this.skin = new THREE.Mesh(new THREE.BufferGeometry(), this.coat());
    this.skin.receiveShadow = true;
    this.skin.frustumCulled = false;
    this.skin.renderOrder = over > BAKERY.sauces.lies ? 2 : 1;
    const {colour, rough, hides} = kind;
    this.drops = new THREE.InstancedMesh(
      dripShape(),
      new THREE.MeshStandardMaterial({
        color: colour,
        roughness: rough,
        transparent: hides[1] < 1,
        opacity: hides[1],
      }),
      DRIPS,
    );
    this.drops.count = 0;
    this.drops.frustumCulled = false;
    this.group.add(this.skin, this.drops);
    this.group.visible = false;
  }

  private coat(): THREE.Material {
    const {colour, hides, rough, shine, ripples} = this.kind;
    const puddle = ripples > 0;
    const material = new THREE.MeshStandardMaterial({
      color: colour,
      roughness: rough,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const middle = `vec2(${this.x.toFixed(4)}, ${this.z.toFixed(4)})`;
    material.onBeforeCompile = shader => {
      shader.uniforms.deep = {value: this.picture};
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform sampler2D deep;
          attribute float edge;
          varying vec2 vOn;
          varying vec3 vUp;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vOn = (position.xz - ${middle}) / ${SIZE.toFixed(3)} + 0.5;
          vUp = normal;
          transformed += normal * texture2D(deep, vOn).r * 0.001 * edge;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform sampler2D deep;
          varying vec2 vOn;
          varying vec3 vUp;
          float high(vec2 on) {
            float h = texture2D(deep, on).r;
            ${puddle ? "return 1.5 * sqrt(clamp((h - 0.2) * 1.6, 0.0, 1.0)) + 0.3 * h;" : "return h;"}
          }`,
        )
        .replace(
          "#include <color_fragment>",
          `float lies = texture2D(deep, vOn).r;
          float soft = max(fwidth(lies), 0.02);
          float there = smoothstep(0.2 - soft, 0.2 + soft, lies);
          if (there < 0.01) discard;
          float thick = smoothstep(0.2, ${this.kind.deep.toFixed(2)}, lies);
          diffuseColor.a = there * mix(${hides[0].toFixed(2)}, ${hides[1].toFixed(2)}, thick);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `float e = ${(1.2 / N).toFixed(5)};
          vec2 slope = vec2(
            high(vOn + vec2(e, 0.0)) - high(vOn - vec2(e, 0.0)),
            high(vOn + vec2(0.0, e)) - high(vOn - vec2(0.0, e))
          ) * ${(0.001 / ((2.4 / N) * SIZE)).toFixed(4)};
          vec2 w = vOn * ${(SIZE * 150).toFixed(1)};
          slope += ${ripples.toFixed(2)} * vec2(
            sin(w.x + 1.7 * sin(w.y * 0.7)), sin(w.y * 1.2 + 1.9 * sin(w.x * 0.6 + 2.0)));
          vec3 faces = normalize(normalize(vUp) - vec3(slope.x, 0.0, slope.y));
          normal = normalize((viewMatrix * vec4(faces, 0.0)).xyz);
          ${puddle ? "diffuseColor.rgb = mix(vec3(0.62, 0.3, 0.02), diffuseColor.rgb, smoothstep(0.2, 0.62, lies));" : ""}
          // Darker where it goes down to its edge, or it is only a stain.
          diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.45, 0.95, faces.y));`,
        )
        // There is a window behind the cook, which the kitchen has no need of but
        // for this: nothing looks wet without one. And however clear it is, what
        // shines on it is as bright.
        .replace(
          "#include <opaque_fragment>",
          `vec3 glints = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
          float pane = smoothstep(${puddle ? "0.95, 0.995" : "0.955, 0.985"}, dot(faces, vec3(-0.341, 0.898, 0.278)));
          vec3 gleam = glints + vec3(1.0, 0.97, 0.9) * pane * ${shine.toFixed(2)};
          float glint = clamp(max(gleam.r, max(gleam.g, gleam.b)), 0.0, 1.0) * there;
          float shown = max(diffuseColor.a, 0.001);
          diffuseColor.a = shown + (1.0 - shown) * glint;
          outgoingLight = (outgoingLight - glints) * shown / diffuseColor.a + gleam * there / diffuseColor.a;
          #include <opaque_fragment>`,
        );
    };
    const {over} = this;
    material.customProgramCacheKey = () => `sauce ${hides} ${over}`;
    return material;
  }

  /** Goes over this pancake from now on, which is done moving, and over what
   *  there is `on` it already. */
  lay(body: Floppy, on: (x: number, z: number) => number): void {
    const spots = new Float32Array((RINGS + 1) * RAYS * 3);
    const ups = new Float32Array(spots.length);
    const edge = new Float32Array((RINGS + 1) * RAYS);
    for (let i = 0; i <= RINGS; i++) {
      for (let k = 0; k < RAYS; k++) {
        const n = i * RAYS + k;
        body.over(i / RINGS, k / RAYS, at, way);
        const more = on(at.x, at.z);
        at.y += more > 0 ? more + 0.0005 : 0;
        at.addScaledVector(way, this.over).toArray(spots, n * 3);
        way.toArray(ups, n * 3);
        // Down to nothing at the edge, where it goes over.
        edge[n] = Math.sqrt(Math.min(1, (RINGS - i) / 2.5));
      }
    }
    const index: Array<number> = [];
    for (let i = 0; i < RINGS; i++) {
      for (let k = 0; k < RAYS; k++) {
        const [p, q] = [i * RAYS + k, i * RAYS + ((k + 1) % RAYS)];
        const [r, s] = [p + RAYS, q + RAYS];
        // It may be lying on the side that it was poured as.
        index.push(
          ...(body.faces.y > 0 ? [p, q, r, q, s, r] : [p, r, q, q, r, s]),
        );
      }
    }
    const {geometry} = this.skin;
    geometry.dispose();
    geometry.setAttribute("position", new THREE.BufferAttribute(spots, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(ups, 3));
    geometry.setAttribute("edge", new THREE.BufferAttribute(edge, 1));
    geometry.setIndex(index);
    this.group.visible = true;
  }

  /** Some lands. `share` is how much, of as much as there is at once. */
  land(x: number, z: number, share = 1): void {
    const {deep, kind} = this;
    const r = (kind.wide * (0.4 + 0.6 * share)) / CELL;
    const [u, v] = [x - this.x, z - this.z].map(d => (d / SIZE + 0.5) * N);
    for (let j = Math.floor(v - r); j <= v + r; j++) {
      for (let i = Math.floor(u - r); i <= u + r; i++) {
        if (i < 1 || j < 1 || i > N - 2 || j > N - 2) {
          continue;
        }
        const off = 1 - ((i + 0.5 - u) ** 2 + (j + 0.5 - v) ** 2) / (r * r);
        if (off > 0) {
          const k = j * N + i;
          deep[k] = Math.max(deep[k], kind.deep * share * Math.sqrt(off));
        }
      }
    }
    this.wet = kind.runs;
  }

  /** Wiped off within `r` of there, and what hung down from there with it. What
   *  there was, and whether that was the last of it. */
  wipe(x: number, z: number, r: number): {any: boolean; empty: boolean} {
    const {deep, drips} = this;
    let [any, left] = [false, false];
    if (!this.group.visible) {
      return {any, empty: true};
    }
    for (let k = 0; k < deep.length; k++) {
      if (deep[k] > 0) {
        const px = this.x + (((k % N) + 0.5) / N - 0.5) * SIZE;
        const pz = this.z + ((Math.floor(k / N) + 0.5) / N - 0.5) * SIZE;
        if (Math.hypot(px - x, pz - z) < r) {
          // Less than this is not to be seen.
          any ||= deep[k] > 0.2;
          deep[k] = 0;
        } else {
          left ||= deep[k] > 0.2;
        }
      }
    }
    const hung = drips.filter(
      d => Math.hypot(d.from.x - x, d.from.z - z) >= r + 0.006,
    );
    any ||= hung.length < drips.length;
    drips.splice(0, drips.length, ...hung);
    if (any) {
      // For long enough to be seen to have gone.
      this.wet = Math.max(this.wet, 0.05);
    }
    return {any, empty: !left && !drips.length};
  }

  /** Over the edge there, as far down as `low` and no further. */
  drip(from: THREE.Vector3, out: number, low: number): void {
    const {drip} = this.kind;
    const close = this.drips.some(d => d.from.distanceTo(from) < drip.apart);
    if (close || this.drips.length >= DRIPS) {
      return;
    }
    const [least, most] = drip.long;
    this.drips.push({
      from: from.clone(),
      out,
      wide: drip.wide * (0.8 + Math.random() * 0.4),
      long: Math.min(
        least + (most - least) * Math.random(),
        Math.max(0.004, from.y - low),
      ),
      age: 0,
    });
    this.wet = this.kind.runs;
  }

  step(dt: number): void {
    if (this.wet <= 0) {
      return;
    }
    this.wet -= dt;
    // It is slower than what falls, and need not be done as often.
    if (++this.turns % 2 === 0) {
      this.spread();
      this.picture.needsUpdate = true;
    }
    this.hang(dt);
  }

  private spread(): void {
    const {deep, next, half, kind} = this;
    for (let j = 1; j < N - 1; j++) {
      for (let i = 1; i < N - 1; i++) {
        const k = j * N + i;
        const was = deep[k];
        const round =
          deep[k - 1] + deep[k + 1] + deep[k - N] + deep[k + N] - 4 * was;
        next[k] = was + round * kind.runny;
      }
    }
    deep.set(next);
    for (let k = 0; k < deep.length; k++) {
      half[k] = THREE.DataUtils.toHalfFloat(deep[k]);
    }
  }

  private hang(dt: number): void {
    const {drops, drips} = this;
    drips.forEach((d, k) => {
      d.age += dt;
      const long = d.long * (1 - Math.exp(-d.age * 1.7));
      turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, d.out);
      // Flat against what it runs down.
      big.set(d.wide * 0.75, Math.max(long, 0.001), d.wide);
      drops.setMatrixAt(k, lies.compose(d.from, turn, big));
    });
    drops.count = drips.length;
    drops.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.picture.dispose();
  }
}
