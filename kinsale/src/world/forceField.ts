import * as THREE from "three";
import {BARRIER} from "../config";
import {air} from "../render/air";

// The edge of the map is a wall of light, all the way up. It cannot be seen
// until somebody is close to it, or asks to go to a place beyond it.

/** The rectangle nobody goes outside, metres. */
export interface Bounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** How far along `dir` from a spot inside it is to the edge. */
export function toEdge(
  b: Bounds,
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
): number {
  const to = (at: number, dir: number, low: number, high: number): number =>
    dir > 0 ? (high - at) / dir : dir < 0 ? (low - at) / dir : Infinity;
  return Math.max(
    0,
    Math.min(to(x, dirX, b.x0, b.x1), to(z, dirZ, b.z0, b.z1)),
  );
}

export class ForceField {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private since = Infinity;

  constructor(readonly bounds: Bounds) {
    const {x0, z0, x1, z1} = bounds;
    const {low, high} = BARRIER;
    const corners = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    const at: Array<number> = [];
    const along: Array<number> = [];
    corners.forEach(([ax, az], n) => {
      const [bx, bz] = corners[(n + 1) % 4];
      // Only its inside is drawn. Close to it the camera may be outside,
      // looking back in past them.
      at.push(ax, low, az, bx, low, bz, bx, high, bz);
      at.push(ax, low, az, bx, high, bz, ax, high, az);
      const a = n % 2 ? az : ax;
      const b = n % 2 ? bz : bx;
      along.push(a, b, b, a, b, a);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    geometry.setAttribute("along", new THREE.Float32BufferAttribute(along, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        exposure: air.exposure,
        who: {value: new THREE.Vector3()},
        reach: {value: 1},
        flashAt: {value: new THREE.Vector3()},
        flashWide: {value: 1},
        flash: {value: 0},
        ripple: {value: 0},
        time: {value: 0},
        color: {value: new THREE.Color(BARRIER.color)},
        most: {value: BARRIER.most},
        bright: {value: BARRIER.flash.bright},
      },
      vertexShader: /* glsl */ `
        attribute float along;
        varying vec3 vAt;
        varying float vAlong;
        void main() {
          vAt = position;
          vAlong = along;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 who;
        uniform float reach;
        uniform vec3 flashAt;
        uniform float flashWide;
        uniform float flash;
        uniform float ripple;
        uniform float time;
        uniform vec3 color;
        uniform float most;
        uniform float bright;
        varying vec3 vAt;
        varying float vAlong;

        // How near the line between two six-sided cells it is, 0 to 1.
        float comb(vec2 p) {
          const vec2 s = vec2(1.0, 1.7320508);
          vec2 a = mod(p, s) - s * 0.5;
          vec2 b = mod(p + s * 0.5, s) - s * 0.5;
          vec2 q = abs(dot(a, a) < dot(b, b) ? a : b);
          float inside = 0.5 - max(q.x, dot(q, s * 0.5));
          float soft = fwidth(p.x) + fwidth(p.y);
          return (1.0 - smoothstep(0.02, 0.05 + soft, inside)) /
            (1.0 + soft * 6.0);
        }

        uniform float exposure;
        void main() {
          float far = max(0.0, 1.0 - distance(vAt, who) / reach);
          float near = far * far;
          float out_ = distance(vAt, flashAt) / flashWide;
          float ring = exp(-pow((out_ - ripple) * 7.0, 2.0));
          float lit = flash * bright * (exp(-out_ * out_ * 5.0) + ring * 0.7) *
            (1.0 - smoothstep(0.7, 1.0, out_));
          float power = near + lit;
          if (power < 0.004) {
            discard;
          }
          vec2 p = vec2(vAlong, vAt.y);
          float fine = near > lit ? reach : flashWide * 1.5;
          float lines = comb(p / (fine * ${BARRIER.cell.toFixed(3)}));
          float slow = 0.8 + 0.2 * sin(p.y / fine * 22.0 - time * 2.4);
          float solid = min(most, power * (0.42 + 0.75 * lines) * slow);
          gl_FragColor = vec4(color * (0.8 + 0.9 * lines) / exposure, solid);
        }`,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = BARRIER.order;
    this.mesh.visible = false;
  }

  /** Shows where it is, for a moment, to somebody looking from `eye`. */
  strike(at: THREE.Vector3, eye: THREE.Vector3): void {
    const {flashAt, flashWide} = this.mesh.material.uniforms;
    flashAt.value.copy(at);
    // As wide to look at from right across the town as from beside it.
    flashWide.value = Math.max(
      BARRIER.flash.least,
      at.distanceTo(eye) * BARRIER.flash.wide,
    );
    this.since = 0;
  }

  /** `size` is how big somebody is drawn: high up they go faster, and have to
   *  see it from further off. */
  update(who: THREE.Vector3, size: number, dt: number): void {
    const {uniforms} = this.mesh.material;
    const {bounds} = this;
    this.since += dt;
    const part = Math.min(1, this.since / BARRIER.flash.lasts);
    uniforms.flash.value = (1 - part) * (1 - part);
    uniforms.ripple.value = 1 - (1 - part) * (1 - part);
    uniforms.time.value = (uniforms.time.value + dt) % 1000;
    uniforms.who.value.copy(who);
    const reach = BARRIER.seen * size;
    uniforms.reach.value = reach;
    const gap = Math.min(
      who.x - bounds.x0,
      bounds.x1 - who.x,
      who.z - bounds.z0,
      bounds.z1 - who.z,
    );
    this.mesh.visible = gap < reach || part < 1;
  }
}
