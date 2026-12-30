import * as THREE from "three";
import {KART} from "../config";
import type {KartBody} from "./physics";

// The black lines a kart leaves on the road where its tyres slid. There are
// only so many: the oldest are used again, and all of them wear away.

const {most, lasts, dark, step} = KART.marks;

interface Track {
  x: number;
  y: number;
  z: number;
  /** How dark it was there, or nothing if there is no line to go on from. */
  thick: number;
  /** The line's two edges there. */
  edge: [number, number, number, number, number, number];
}

export class Marks {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new Float32Array(most * 12);
  /** How dark each corner is, and when it was made. */
  private readonly ink = new Float32Array(most * 8);
  private next = 0;
  private time = 0;
  private until = 0;
  private readonly tracks: ReadonlyArray<Track> = Array.from(
    {length: 4},
    () => ({
      x: 0,
      y: 0,
      z: 0,
      thick: 0,
      edge: [0, 0, 0, 0, 0, 0],
    }),
  );

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage),
    );
    g.setAttribute(
      "ink",
      new THREE.BufferAttribute(this.ink, 2).setUsage(THREE.DynamicDrawUsage),
    );
    const index: Array<number> = [];
    for (let k = 0; k < most; k++) {
      const a = k * 4;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        uniforms: {time: {value: 0}},
        vertexShader: /* glsl */ `
          attribute vec2 ink;
          uniform float time;
          varying float vInk;
          void main() {
            float age = time - ink.y;
            vInk = ink.x * (1.0 - smoothstep(${(lasts * 0.5).toFixed(1)}, ${lasts.toFixed(1)}, age));
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying float vInk;
          void main() {
            if (vInk < 0.01) discard;
            gl_FragColor = vec4(0.012, 0.012, 0.014, vInk);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
  }

  update(kart: KartBody, dt: number): void {
    this.time += dt;
    this.mesh.material.uniforms.time.value = this.time;
    this.mesh.visible = this.time < this.until;
    const {tyres} = kart.spec;
    const sin = Math.sin(kart.yaw);
    const cos = Math.cos(kart.yaw);
    let fresh = false;
    kart.wheels.forEach((w, n) => {
      const track = this.tracks[n];
      const thick = w.on === "road" ? w.scrub * dark : 0;
      const x = kart.x - sin * w.a - cos * w.b;
      const z = kart.z - cos * w.a + sin * w.b;
      if (thick <= 0.02) {
        track.thick = 0;
        return;
      }
      const dx = x - track.x;
      const dz = z - track.z;
      const far = Math.sqrt(dx * dx + dz * dz);
      if (track.thick > 0 && far < step) {
        return;
      }
      // As wide as the tyre is, seen from the way that it is sliding.
      const half = (w.front ? tyres.front : tyres.back) / 2;
      const y = w.high + 0.015;
      const [ex, ez] =
        far > 1e-3 && track.thick > 0
          ? [(-dz / far) * half, (dx / far) * half]
          : [cos * half, -sin * half];
      const edge: Track["edge"] = [x + ex, y, z + ez, x - ex, y, z - ez];
      if (track.thick > 0 && far < step * 12) {
        const k = this.next;
        this.next = (k + 1) % most;
        this.at.set(track.edge, k * 12);
        this.at.set(edge, k * 12 + 6);
        const {time} = this;
        this.ink.set(
          [track.thick, time, track.thick, time, thick, time, thick, time],
          k * 8,
        );
        fresh = true;
      }
      Object.assign(track, {x, y, z, thick, edge});
    });
    if (fresh) {
      this.until = this.time + lasts;
      this.mesh.geometry.attributes.position.needsUpdate = true;
      this.mesh.geometry.attributes.ink.needsUpdate = true;
    }
  }
}
