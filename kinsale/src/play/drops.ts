import * as THREE from "three";
import {DAY, air} from "../render/air";

// Everything that is thrown up and comes down again: drops of water, mist,
// the fluff of a cloud, paper streamers. Each is told once how it sets off, and
// after that the graphics card works out where it has got to. When there is no
// more room the oldest makes way.

/** At once. A cannonball and the spray before it are about 500. */
const MOST = 1100;
/** In the same measure as the sun's light, as in person/rush.ts. */
const LIGHT = 1.4;
const NUMBERS = 4;

export interface Throw {
  at: THREE.Vector3;
  /** Metres a second. */
  x: number;
  y: number;
  z: number;
  /** Metres from its middle to its edge. */
  size: number;
  /** Seconds. */
  lasts: number;
  color: THREE.Color;
  /** A soft puff, which hangs in the air and spreads, and not a drop. */
  soft?: boolean;
  /** A stone, which keeps its shape however fast it goes and is never round. */
  hard?: boolean;
  /** A bubble, which comes up through the water, sits on top of it, and
   *  pops. */
  bubble?: boolean;
  /** How solid it is, 0 to 1. */
  thick?: number;
  /** It is gone once it is down to this height. */
  low?: number;
  /** Seconds before it sets off. */
  late?: number;
}

export class Drops {
  readonly mesh: THREE.Mesh<
    THREE.InstancedBufferGeometry,
    THREE.ShaderMaterial
  >;
  private readonly start = new Float32Array(MOST * NUMBERS);
  private readonly going = new Float32Array(MOST * NUMBERS);
  private readonly tint = new Float32Array(MOST * NUMBERS);
  private readonly ways = new Float32Array(MOST * NUMBERS);
  private readonly sent: Array<THREE.InstancedBufferAttribute> = [];
  private next = 0;
  private time = 0;
  /** When the last of them will be gone. */
  private until = 0;
  private fresh = false;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      "position",
      new THREE.BufferAttribute(
        new Float32Array([
          -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0,
        ]),
        3,
      ),
    );
    for (const [name, data] of [
      ["start", this.start],
      ["going", this.going],
      ["tint", this.tint],
      ["ways", this.ways],
    ] as const) {
      const a = new THREE.InstancedBufferAttribute(data, NUMBERS);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      this.sent.push(a);
    }
    g.instanceCount = MOST;
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {time: {value: 0}, skyPower: air.skyPower},
      vertexShader: /* glsl */ `
        // Where from and when; how fast and how big; what colour and how
        // solid; how long for, whether it is soft, how low it goes, and
        // whether it is a stone, 1, or a bubble, 2.
        attribute vec4 start, going, tint, ways;
        uniform float time;
        varying vec4 vColor;
        varying vec2 vAt;
        varying float vSoft;
        varying float vOdd;
        varying float vHard;
        varying float vBubble;
        void main() {
          vBubble = step(1.5, ways.w);
          vHard = ways.w * (1.0 - vBubble);
          float age = time - start.w;
          float t = age / max(ways.x, 0.001);
          vAt = position.xy;
          vSoft = ways.y;
          vOdd = fract(start.w * 7.31 + going.x) * 6.28;
          vColor = tint;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          if (age < 0.0 || t >= 1.0) return;
          // The air soon stops a puff, and hardly slows a drop.
          float drag = mix(0.5, 2.4, vSoft);
          float slowed = (1.0 - exp(-drag * age)) / drag;
          vec3 at = start.xyz + going.xyz * slowed;
          at.y -= mix(4.9, 0.15, vSoft) * age * age;
          // No higher than half out of the water, which is at nothing.
          if (vBubble > 0.5) at.y = min(start.y + going.y * age, going.w * 0.5);
          if (at.y < ways.z) return;
          vColor.a *= mix(1.0 - smoothstep(0.7, 1.0, t), (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.06, t), vSoft);
          vec4 v = viewMatrix * vec4(at, 1.0);
          vec2 p = position.xy * going.w * mix(1.0, 1.0 + 2.2 * sqrt(t), vSoft);
          // A bubble swells, and is a little bigger still as it pops.
          p *= mix(1.0, smoothstep(0.0, 0.25, t) + 0.35 * smoothstep(0.93, 1.0, t), vBubble);
          // A drop is drawn out the way it is going.
          vec2 run = (viewMatrix * vec4(going.x * exp(-drag * age), going.y * exp(-drag * age) - 9.8 * age, going.z * exp(-drag * age), 0.0)).xy;
          float fast = length(run);
          vec2 way = fast > 0.1 && vBubble < 0.5 ? run / fast : vec2(0.0, 1.0);
          float stretch = mix(1.0 + min(2.5, fast * 0.16), 1.0, max(max(vSoft, vHard), vBubble));
          p.y *= stretch;
          // And it tumbles.
          float tumble = vHard * (vOdd + age * (4.0 + 2.0 * vOdd));
          p = vec2(p.x * cos(tumble) - p.y * sin(tumble), p.x * sin(tumble) + p.y * cos(tumble));
          v.xy += vec2(way.y, -way.x) * p.x + way * p.y;
          // One right in front of the camera would white it out.
          vColor.a *= smoothstep(mix(1.0, 1.5, vSoft), mix(3.6, 4.5, vSoft), -v.z / max(1.0, going.w * 0.2));
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vColor;
        varying vec2 vAt;
        varying float vSoft;
        varying float vOdd;
        varying float vHard;
        varying float vBubble;
        uniform float skyPower;
        void main() {
          float r = dot(vAt, vAt);
          // No two alike, and none of them round: a disc of mist is what gives
          // it away.
          float turn = atan(vAt.y, vAt.x);
          float lobes = 0.5 + 0.22 * sin(turn * 3.0 + vOdd) + 0.16 * sin(turn * 5.0 - vOdd * 2.3)
            + 0.12 * sin(vAt.x * 9.0 + vOdd * 4.0) * sin(vAt.y * 8.0 - vOdd);
          float puff = exp(-r * mix(6.5, 2.6, lobes)) * smoothstep(1.0, 0.45, r) * 1.25;
          float chip = 0.8 + 0.1 * sin(turn * 2.0 + vOdd) + 0.08 * sin(turn * 5.0 - vOdd);
          float drop = mix(smoothstep(1.0, 0.7, r), step(sqrt(r), chip), vHard);
          // Clear in the middle, with a rim to it and a glint up on one side.
          float rim = smoothstep(0.35, 0.85, r) * smoothstep(1.0, 0.85, r);
          float glint = smoothstep(0.28, 0.12, distance(vAt, vec2(-0.35, 0.4)));
          float film = max(0.12 * step(r, 1.0), max(0.75 * rim, glint));
          float a = vColor.a * mix(mix(drop, puff, vSoft), film, vBubble);
          if (a < 0.01) discard;
          float lit = 1.0 - vHard * 0.35 * smoothstep(0.3, -0.5, vAt.y + vAt.x * 0.4);
          gl_FragColor = vec4(vColor.rgb * lit * skyPower * ${DAY} * ${LIGHT.toFixed(2)}, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // After the water, which would otherwise be drawn over them.
    this.mesh.renderOrder = 21;
  }

  add(d: Throw): void {
    const k = this.next * NUMBERS;
    this.next = (this.next + 1) % MOST;
    const from = this.time + (d.late ?? 0);
    this.start.set([d.at.x, d.at.y, d.at.z, from], k);
    this.going.set([d.x, d.y, d.z, d.size], k);
    this.tint.set([d.color.r, d.color.g, d.color.b, d.thick ?? 1], k);
    this.ways.set(
      [d.lasts, d.soft ? 1 : 0, d.low ?? -1e4, d.bubble ? 2 : d.hard ? 1 : 0],
      k,
    );
    this.until = Math.max(this.until, from + d.lasts);
    this.fresh = true;
  }

  update(dt: number): void {
    this.time += dt;
    this.mesh.visible = this.time < this.until;
    if (!this.mesh.visible) {
      // Started again from nothing now and then: a graphics card is not exact
      // about small differences between big numbers.
      this.time = this.until = 0;
      this.ways.fill(0);
    }
    this.mesh.material.uniforms.time.value = this.time;
    if (this.fresh) {
      this.fresh = false;
      for (const a of this.sent) {
        a.needsUpdate = true;
      }
    }
  }
}
