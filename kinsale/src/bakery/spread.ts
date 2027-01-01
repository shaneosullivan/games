import * as THREE from "three";
import {BAKERY} from "../config";
import {Spring} from "./food";

// Peanut butter and the like, put on with a butter knife. It is how thick it is at
// each place. The knife comes with some on it, which goes on under the blade as
// that is drawn along; and where there is already too much, the blade takes it up
// again and has it to put down further on.

const S = BAKERY.spread;
const N = 52;
const bare = (v: number): boolean => v < 1e-4;

export class Spread {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry>;
  private readonly knife = new THREE.Group();
  private readonly dab: THREE.Mesh<
    THREE.SphereGeometry,
    THREE.MeshPhysicalMaterial
  >;
  private readonly h = new Float32Array((N + 1) ** 2);
  /** How high what it is on is there, or not a number where there is nothing. */
  private readonly low = new Float32Array((N + 1) ** 2).fill(NaN);
  private readonly colours: THREE.BufferAttribute;
  private readonly last = new THREE.Vector3();
  private load = 0;
  private down = false;
  private ready = false;
  private stale = false;
  private turned = new Spring(0, 90, 13);
  private aim = 0;

  constructor(
    private readonly x0: number,
    private readonly z0: number,
    private readonly lies: (x: number, z: number) => number | null,
  ) {
    const shape = new THREE.PlaneGeometry(
      S.reach * 2,
      S.reach * 2,
      N,
      N,
    ).rotateX(-Math.PI / 2);
    this.colours = new THREE.BufferAttribute(
      new Float32Array((N + 1) ** 2 * 4),
      4,
    );
    shape.setAttribute("color", this.colours);
    this.mesh = new THREE.Mesh(
      shape,
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        // The fourth part of the colour is how much there is, and it stops at
        // half of the least that can be seen.
        alphaTest: 0.5,
        roughness: 0.34,
        clearcoat: 0.35,
        clearcoatRoughness: 0.35,
      }),
    );
    this.mesh.position.set(x0, 0, z0);
    this.mesh.visible = false;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;

    const steel = new THREE.MeshStandardMaterial({
      color: 0xdadee0,
      roughness: 0.2,
      metalness: 0.9,
    });
    // Flat, and round at the end, lying along +x with its tip at nothing.
    const line = new THREE.Shape();
    line.moveTo(0, -0.006);
    line.quadraticCurveTo(-0.013, -0.004, -0.0125, 0.004);
    line.quadraticCurveTo(-0.009, 0.0105, 0.006, 0.0105);
    line.lineTo(0.062, 0.0065);
    line.lineTo(0.066, -0.004);
    line.lineTo(0, -0.006);
    const blade = new THREE.Mesh(
      new THREE.ExtrudeGeometry(line, {
        depth: 0.0012,
        bevelEnabled: false,
        curveSegments: 14,
      }).rotateX(-Math.PI / 2),
      steel,
    );
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0034, 0.004, 0.014, 14).rotateZ(Math.PI / 2),
      steel,
    );
    neck.position.set(0.07, 0.001, 0.0);
    const hand = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0072, 0.082, 8, 18).rotateZ(Math.PI / 2),
      new THREE.MeshStandardMaterial({color: 0xf3ead6, roughness: 0.35}),
    );
    hand.scale.y = 0.8;
    hand.position.set(0.122, 0.002, 0);
    this.dab = new THREE.Mesh(
      new THREE.SphereGeometry(0.0105, 20, 12),
      new THREE.MeshPhysicalMaterial({roughness: 0.3, clearcoat: 0.4}),
    );
    this.dab.position.set(0.001, 0.002, -0.002);
    for (const one of [blade, neck, hand, this.dab]) {
      one.castShadow = true;
      this.knife.add(one);
    }
    this.knife.visible = false;
    this.group.add(this.mesh, this.knife);
  }

  private at(i: number, j: number): [number, number] {
    return [
      this.x0 + ((2 * i) / N - 1) * S.reach,
      this.z0 + ((2 * j) / N - 1) * S.reach,
    ];
  }

  /** How much there is there on top of what it is on. */
  over(x: number, z: number): number {
    const i = Math.round(((x - this.x0) / S.reach + 1) * 0.5 * N);
    const j = Math.round(((z - this.z0) / S.reach + 1) * 0.5 * N);
    return i >= 0 && j >= 0 && i <= N && j <= N ? this.h[j * (N + 1) + i] : 0;
  }

  /** All of it off again, within `r` of there. Whether there was any. */
  wipe(x: number, z: number, r: number): boolean {
    const {h} = this;
    let any = false;
    for (let k = 0; k < h.length; k++) {
      if (h[k] > 0) {
        const [px, pz] = this.at(k % (N + 1), Math.floor(k / (N + 1)));
        if (Math.hypot(px - x, pz - z) < r) {
          h[k] = 0;
          any = true;
        }
      }
    }
    if (any) {
      this.show();
    }
    return any;
  }

  get empty(): boolean {
    return this.h.every(bare);
  }

  /** The knife, or none of it: where it is, whether it is down on it, and what is
   *  on it. Whether it put any on. */
  step(
    dt: number,
    to: THREE.Vector3 | null,
    pressed: boolean,
    colour: number,
  ): boolean {
    const {knife, last} = this;
    knife.visible = to !== null;
    if (!to) {
      this.down = false;
      return false;
    }
    if (!this.ready) {
      this.look();
    }
    if (pressed && !this.down) {
      // Straight out of the jar.
      this.load = S.load;
      last.copy(to);
      this.mesh.visible = true;
    }
    this.down = pressed;
    const [dx, dz] = [to.x - last.x, to.z - last.z];
    const went = Math.hypot(dx, dz);
    let any = false;
    if (pressed) {
      any = this.draw(last, dx, dz, went, colour);
      if (went > 1e-5) {
        // Its flat side goes first, as near as a wrist can do that.
        this.aim = THREE.MathUtils.clamp(
          this.aim + (dz / went) * went * 9 - (dx / went) * went * 4,
          -0.55,
          0.55,
        );
      }
    }
    last.copy(to);
    knife.position.set(to.x, to.y + (pressed ? 0.003 : 0.035), to.z);
    knife.rotation.set(
      -0.3,
      -0.75 + this.turned.step(this.aim, dt),
      0.2,
      "YXZ",
    );
    const share = pressed ? this.load / S.load : 1;
    this.dab.visible = share > 0.02;
    this.dab.material.color.set(colour);
    this.dab.scale.set(1, 0.5, 0.75).multiplyScalar(0.35 + 0.65 * share ** 0.5);
    if (this.stale) {
      this.stale = false;
      this.show();
    }
    return any;
  }

  private look(): void {
    this.ready = true;
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        this.low[j * (N + 1) + i] = this.lies(...this.at(i, j)) ?? NaN;
      }
    }
  }

  private draw(
    from: THREE.Vector3,
    dx: number,
    dz: number,
    went: number,
    colour: number,
  ): boolean {
    const {h, low, colours} = this;
    const cell = ((2 * S.reach) / N) ** 2;
    const c = new THREE.Color(colour);
    // No further at once than half of the blade.
    const steps = Math.min(40, Math.max(1, Math.ceil(went / (S.blade * 0.5))));
    let any = false;
    const [ux, uz] = went > 1e-6 ? [dx / went, dz / went] : [1, 0];
    for (let s = 1; s <= steps; s++) {
      const [x, z] = [from.x + (dx * s) / steps, from.z + (dz * s) / steps];
      const i0 = Math.round(((x - this.x0) / S.reach + 1) * 0.5 * N);
      const j0 = Math.round(((z - this.z0) / S.reach + 1) * 0.5 * N);
      const wide = Math.ceil((S.blade / S.reach) * 0.5 * N) + 1;
      for (let j = Math.max(0, j0 - wide); j <= Math.min(N, j0 + wide); j++) {
        for (let i = Math.max(0, i0 - wide); i <= Math.min(N, i0 + wide); i++) {
          const k = j * (N + 1) + i;
          const [px, pz] = this.at(i, j);
          const off = Math.hypot(px - x, pz - z) / S.blade;
          if (off > 1 || Number.isNaN(low[k])) {
            continue;
          }
          // In furrows along the way that it goes.
          const across = (px - x) * -uz + (pz - z) * ux;
          const want =
            S.thick *
            (1 - off ** 4) *
            (1 + 0.28 * Math.sin((across / S.blade) * 8));
          const more = want - h[k];
          const by =
            more > 0
              ? Math.min(more, this.load / cell)
              : more * Math.min(1, went * 60);
          if (Math.abs(by) < 1e-7) {
            continue;
          }
          h[k] += by;
          this.load = Math.min(S.load * 1.3, this.load - by * cell);
          if (by > 0) {
            const share = Math.min(1, (by / h[k]) * 1.1);
            for (let n = 0; n < 3; n++) {
              const was = colours.getComponent(k, n);
              const now = [c.r, c.g, c.b][n];
              colours.setComponent(
                k,
                n,
                bare(h[k] - by) ? now : was + (now - was) * share,
              );
            }
          }
          any = this.stale = true;
        }
      }
    }
    return any;
  }

  private show(): void {
    const {h, low, mesh, colours} = this;
    const at = mesh.geometry.getAttribute("position");
    const near = [-1, 1, -(N + 1), N + 1, -N, N, -N - 2, N + 2];
    for (let k = 0; k < h.length; k++) {
      let y = low[k] + h[k];
      colours.setW(k, h[k] / (2 * S.least));
      if (bare(h[k])) {
        // The edge of it runs out to here, and is as high and as brown.
        for (const by of near) {
          const one = k + by;
          if (one >= 0 && one < h.length && !bare(h[one])) {
            y = Number.isNaN(low[k]) ? low[one] : low[k];
            for (let n = 0; n < 3; n++) {
              colours.setComponent(k, n, colours.getComponent(one, n));
            }
            break;
          }
        }
      }
      at.setY(k, Number.isNaN(y) ? 0 : y);
    }
    at.needsUpdate = colours.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
}
