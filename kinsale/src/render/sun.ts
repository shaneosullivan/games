import * as THREE from "three";
import {SHADOW, SKY} from "../config";
import {air, bearingTo} from "./air";

/**
 * The sun, and its shadows.
 *
 * One shadow picture over the whole town would be a metre to a pixel, and a
 * window sill's shadow is a hand wide. So there are three, each a bigger
 * square of ground than the last, all following the camera. See the loop
 * that chooses between them in render/lit.ts.
 */
export class Sun {
  readonly lights: Array<THREE.DirectionalLight> = [];
  private readonly toSun = bearingTo(SKY.sunAzimuth, SKY.sunElevation);
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly wanted = SHADOW.reach.map(() => new THREE.Vector3());
  private grown = -1;

  constructor(
    scene: THREE.Scene,
    private readonly size: number,
    /** How many times SHADOW.slack is let go by. */
    private readonly slack: number,
  ) {
    this.square();
    for (const reach of SHADOW.reach) {
      const light = new THREE.DirectionalLight(SKY.sunColor, SKY.sunIntensity);
      light.castShadow = true;
      light.shadow.mapSize.set(size, size);
      light.shadow.autoUpdate = false;
      this.fit(light, reach);
      scene.add(light, light.target);
      this.lights.push(light);
    }
  }

  /** The shadow picture's own axes, for moving it by whole pixels. */
  private square(): void {
    this.right.crossVectors(new THREE.Vector3(0, 1, 0), this.toSun).normalize();
    this.up.crossVectors(this.toSun, this.right);
  }

  /** It is somewhere else in the sky, and as bright as `air` has it. */
  shineFrom(toSun: THREE.Vector3): void {
    this.toSun.copy(toSun);
    this.square();
    for (const light of this.lights) {
      light.color.copy(air.sunColor.value);
    }
    // As if the camera had jumped, or there would be old shadows about.
    this.grown = -1;
  }

  private fit(light: THREE.DirectionalLight, reach: number): void {
    const box = light.shadow.camera;
    box.left = box.bottom = -reach;
    box.right = box.top = reach;
    // Far enough back that the near edge of the square is in front of it.
    box.near = 10;
    box.far = Math.max(3200, reach * 2.2);
    box.updateProjectionMatrix();
    const texel = (2 * reach) / this.size;
    // Measured in shares of the box's depth, so it goes with that.
    light.shadow.bias = (-0.00004 - texel * 0.00006) * (3200 / box.far);
    // About two pixels of the shadow picture, in metres: enough to stop a
    // sunlit wall shadowing itself in stripes.
    light.shadow.normalBias = Math.min(0.9, texel * 1.7);
  }

  update(camera: THREE.PerspectiveCamera, above: number): void {
    const grown = Math.max(
      0,
      Math.min(
        3,
        Math.floor(Math.log2(Math.max(1, above / SHADOW.growAt)) + 1),
      ),
    );
    const refit = grown !== this.grown;
    this.grown = grown;
    camera.getWorldDirection(this.ahead);
    this.ahead.y = 0;
    this.ahead.normalize();
    // One picture a frame at the most, the one most in need of it, so that no
    // frame has to wait for two. But not when the camera has jumped somewhere
    // else, or there would be shadows missing.
    let worst = -1;
    let most: number = SHADOW.slack * this.slack;
    this.lights.forEach((light, i) => {
      const reach =
        SHADOW.reach[i] * (i < 2 ? 2 ** grown : SHADOW.farGrows[grown]);
      if (refit) {
        this.fit(light, reach);
      }
      const c = this.wanted[i]
        .copy(camera.position)
        .addScaledVector(this.ahead, reach * SHADOW.ahead);
      c.y = 0;
      const off = refit ? 1 : c.distanceTo(light.target.position) / reach;
      if (off > 0.4) {
        this.move(light, c, reach);
      } else if (off > most) {
        most = off;
        worst = i;
      }
    });
    if (worst >= 0) {
      const light = this.lights[worst];
      this.move(light, this.wanted[worst], light.shadow.camera.right);
    }
  }

  private move(
    light: THREE.DirectionalLight,
    c: THREE.Vector3,
    reach: number,
  ): void {
    // Moved a whole number of shadow pixels at a time, or every edge crawls
    // as the camera drifts.
    const texel = (2 * reach) / this.size;
    const r = c.dot(this.right);
    const u = c.dot(this.up);
    c.addScaledVector(this.right, Math.round(r / texel) * texel - r);
    c.addScaledVector(this.up, Math.round(u / texel) * texel - u);
    light.target.position.copy(c);
    light.position
      .copy(c)
      .addScaledVector(this.toSun, light.shadow.camera.far / 2);
    light.target.updateMatrixWorld();
    light.shadow.needsUpdate = true;
  }
}
