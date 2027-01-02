import * as THREE from "three";
import {SHADOW, SKY} from "../config";
import {air, bearingTo} from "./air";
/** Keeps whatever is not to be seen in a shadow picture from being drawn for
 *  it: what has had every triangle left off, which is still a thing to draw as
 *  far as the card knows, and what is not `tall` enough to throw a shadow one
 *  dot long. Gives back what it put out, for `castAgain`. */
export function tooLow(
  meshes: Iterable<THREE.Object3D>,
  tall: number,
): Array<THREE.Mesh> {
  const put: Array<THREE.Mesh> = [];
  for (const mesh of meshes) {
    if (
      !(mesh instanceof THREE.Mesh) ||
      // Its box is only that of one of them.
      mesh instanceof THREE.InstancedMesh ||
      !mesh.castShadow
    ) {
      continue;
    }
    const {drawRange, boundingBox} = mesh.geometry as THREE.BufferGeometry;
    if (
      !drawRange.count ||
      (boundingBox &&
        // Its own numbers may be stretched: see render/packing.ts.
        (boundingBox.max.y - boundingBox.min.y) * mesh.matrixWorld.elements[5] <
          tall)
    ) {
      mesh.castShadow = false;
      put.push(mesh);
    }
  }
  return put;
}

export function castAgain(put: ReadonlyArray<THREE.Mesh>): void {
  for (const mesh of put) {
    mesh.castShadow = true;
  }
}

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
  /** How many times each has doubled, or -1 if it has to be drawn at once. */
  private readonly grown: Array<number> = SHADOW.reach.map(() => -1);
  /** Pictures since one was last drawn. */
  private since = 0;
  /** Where the shadows are drawn from, as far as three knows: see `draw`. */
  private readonly nowhere = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly dot = new THREE.WebGLRenderTarget(1, 1);

  constructor(
    scene: THREE.Scene,
    private readonly size: number,
    /** How many times SHADOW.slack is let go by. */
    private readonly slack: number,
    /** Whether what is a long way off has shadows on it. If not there is no
     *  widest picture, which took longer to draw than all the rest, and the
     *  others need not grow so big. */
    private readonly afar: boolean,
  ) {
    this.square();
    for (const reach of afar ? SHADOW.reach : SHADOW.reach.slice(0, 2)) {
      const light = new THREE.DirectionalLight(SKY.sunColor, SKY.sunIntensity);
      light.castShadow = true;
      light.shadow.mapSize.set(size, size);
      light.shadow.autoUpdate = false;
      this.fit(light, reach);
      scene.add(light, light.target);
      this.lights.push(light);
    }
  }

  /** How big a dot of one of the pictures is on the ground, metres. */
  dotOf(which: number): number {
    return (2 * this.lights[which].shadow.camera.right) / this.size;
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
    this.grown.fill(-1);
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

  private doubled(above: number): number {
    return Math.max(
      0,
      Math.min(
        this.afar ? 3 : SHADOW.nearGrows,
        Math.floor(Math.log2(Math.max(1, above / SHADOW.growAt)) + 1),
      ),
    );
  }

  update(camera: THREE.PerspectiveCamera, above: number): void {
    const up = this.doubled(above);
    const down = this.doubled(above / SHADOW.settles);
    camera.getWorldDirection(this.ahead);
    this.ahead.y = 0;
    this.ahead.normalize();
    this.since++;
    // One picture a frame at the most, the one most in need of it, so that no
    // frame has to wait for two: nor for all three when the camera has gone up
    // far enough for them to double. But not when it has jumped somewhere
    // else, or there would be shadows missing.
    let worst = -1;
    let most: number = SHADOW.slack * this.slack;
    let size = 0;
    this.lights.forEach((light, i) => {
      const was = this.grown[i];
      const grown = was < 0 || up > was ? up : Math.min(was, down);
      const reach =
        SHADOW.reach[i] * (i < 2 ? 2 ** grown : SHADOW.farGrows[grown]);
      const c = this.wanted[i]
        .copy(camera.position)
        .addScaledVector(this.ahead, reach * SHADOW.ahead);
      c.y = 0;
      // Against the smaller of what it is and what it ought to be.
      const now = Math.min(reach, light.shadow.camera.right);
      const gone = c.distanceTo(light.target.position) / now;
      // Doubling moves it a good way ahead by itself, and is not a jump.
      if (was < 0 || gone > (grown === was ? 0.4 : 1.2)) {
        this.grown[i] = grown;
        this.fit(light, reach);
        this.move(light, c, reach);
        return;
      }
      const off = grown !== was ? 1 + gone : gone;
      if (off > most) {
        most = off;
        worst = i;
        size = grown;
      }
    });
    if (
      worst >= 0 &&
      (this.since >= SHADOW.apart || (most > SHADOW.soonest && most < 1))
    ) {
      const light = this.lights[worst];
      if (size !== this.grown[worst]) {
        this.grown[worst] = size;
        this.fit(
          light,
          SHADOW.reach[worst] * (worst < 2 ? 2 ** size : SHADOW.farGrows[size]),
        );
      }
      this.move(light, this.wanted[worst], light.shadow.camera.right);
    }
  }

  /**
   * Draws whichever of them are due, before the picture itself is.
   *
   * Left to three it would be done along with the picture, from all that is to
   * be in that: so nothing hidden behind a house could be left out of it, as it
   * may still throw a shadow, and a shadow as coarse as the widest had to have
   * every window sill that the street did. Here they have a picture of their
   * own, of one dot and nothing in it. `ready` is told which one is next, to
   * put out what it needs.
   */
  draw(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    ready: (which: number) => void,
  ): void {
    const due = this.lights.filter(l => l.shadow.needsUpdate);
    if (!due.length) {
      return;
    }
    // Up where there is nothing to be seen.
    this.nowhere.position.set(0, 1e5, 0);
    this.nowhere.layers.mask = camera.layers.mask;
    // Some are never left out, wherever the camera is: those nearest to it.
    // They throw no shadow here, or are drawn for it all the same.
    const put: Array<[THREE.Object3D, number]> = [];
    scene.traverseVisible(o => {
      if (!o.frustumCulled && !o.castShadow && o.layers.mask) {
        put.push([o, o.layers.mask]);
        o.layers.mask = 0;
      }
    });
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(this.dot);
    for (const light of due) {
      for (const other of due) {
        other.shadow.needsUpdate = other === light;
      }
      ready(this.lights.indexOf(light));
      renderer.render(scene, this.nowhere);
    }
    renderer.setRenderTarget(was);
    for (const [o, mask] of put) {
      o.layers.mask = mask;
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
    this.since = 0;
  }
}
