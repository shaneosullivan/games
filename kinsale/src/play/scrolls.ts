import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {TOURS} from "../config";
import {air} from "../render/air";

// The notes of a tour, each of them a scroll that hangs in the air where it was
// left, glowing and going gently up and down. They turn to whoever is looking.

/** One colour all over, a little darker underneath, as there is no light on it
 *  but its own. */
function painted(shape: THREE.BufferGeometry, color: number): typeof shape {
  const flat = shape.toNonIndexed();
  flat.deleteAttribute("uv");
  const {normal} = flat.attributes;
  const paint = new THREE.Color(color);
  const colors = new Float32Array(normal.count * 3);
  for (let k = 0; k < normal.count; k++) {
    const light = 0.82 + 0.18 * normal.getY(k) + 0.08 * normal.getX(k);
    paint
      .clone()
      .multiplyScalar(light)
      .toArray(colors, k * 3);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return flat;
}

/** A sheet of old paper with writing on it, a metre or so tall, between the two
 *  rolls of what is left of it. */
function scrollShape(): THREE.BufferGeometry {
  const parts: Array<THREE.BufferGeometry> = [];
  const [w, h] = [0.62, 0.72];
  // It hangs in a gentle curve, and not flat like a board.
  const sheet = new THREE.BoxGeometry(w, h, 0.012, 1, 10, 1);
  const {position} = sheet.attributes;
  for (let k = 0; k < position.count; k++) {
    const y = position.getY(k) / (h / 2);
    position.setZ(k, position.getZ(k) - 0.05 * (1 - y * y));
  }
  sheet.computeVertexNormals();
  parts.push(painted(sheet, 0xf3dfae));
  for (const s of [-1, 1]) {
    const roll = new THREE.CylinderGeometry(0.075, 0.075, w + 0.03, 16);
    parts.push(
      painted(roll.rotateZ(Math.PI / 2).translate(0, (s * h) / 2, 0), 0xe6c987),
    );
    for (const end of [-1, 1]) {
      const x = end * (w / 2 + 0.06);
      const stick = new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10);
      const knob = new THREE.SphereGeometry(0.055, 12, 8);
      parts.push(
        painted(
          stick.rotateZ(Math.PI / 2).translate(x, (s * h) / 2, 0),
          0x7a4a22,
        ),
        painted(knob.translate(x + end * 0.06, (s * h) / 2, 0), 0xb3402e),
      );
    }
  }
  // Lines of writing, front and back, the last of them not a whole one.
  [0.4, 0.46, 0.44, 0.46, 0.24].forEach((long, k) => {
    const y = 0.2 - k * 0.1;
    const at = y / (h / 2);
    const z = -0.05 * (1 - at * at);
    for (const side of [-1, 1]) {
      const line = new THREE.BoxGeometry(long, 0.028, 0.004);
      const x = side * ((long - 0.46) / 2);
      parts.push(painted(line.translate(x, y, z + side * 0.009), 0x6b4a2a));
    }
  });
  return mergeGeometries(parts);
}

function halo(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const light = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, "rgba(255,255,255,1)");
  light.addColorStop(0.3, "rgba(255,255,255,0.75)");
  light.addColorStop(0.6, "rgba(255,255,255,0.22)");
  light.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = light;
  c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export class Scrolls {
  readonly group = new THREE.Group();
  private readonly paper: THREE.InstancedMesh<
    THREE.BufferGeometry,
    THREE.MeshBasicMaterial
  >;
  private readonly glow: THREE.InstancedMesh<
    THREE.BufferGeometry,
    THREE.MeshBasicMaterial
  >;
  /** Where each hangs, or null for a place with no note. */
  private spots: Array<THREE.Vector3 | null> = [];
  private readonly sizes: Array<number> = [];
  private time = 0;
  private readonly one = new THREE.Object3D();
  private readonly away = new THREE.Vector3();

  constructor() {
    const S = TOURS.scroll;
    this.paper = new THREE.InstancedMesh(
      scrollShape(),
      new THREE.MeshBasicMaterial({vertexColors: true}),
      TOURS.most,
    );
    this.glow = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(S.halo, S.halo),
      new THREE.MeshBasicMaterial({
        map: halo(),
        transparent: true,
        depthWrite: false,
      }),
      TOURS.most,
    );
    for (const mesh of [this.glow, this.paper]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
    }
    this.glow.renderOrder = 7;
    this.group.visible = false;
  }

  show(spots: ReadonlyArray<THREE.Vector3 | null>): void {
    this.spots = [...spots];
    this.sizes.length = 0;
    this.group.visible = spots.some(spot => spot !== null);
  }

  move(k: number, to: THREE.Vector3): void {
    this.spots[k] = to;
  }

  /** `now` is the one they were sent to, which is the brightest. */
  update(camera: THREE.Camera, now: number, dt: number): void {
    if (!this.group.visible) {
      return;
    }
    const S = TOURS.scroll;
    this.time += dt;
    const eye = camera.position;
    const {one, away, paper, glow} = this;
    let n = 0;
    this.spots.forEach((spot, k) => {
      this.sizes[k] = 0;
      if (!spot) {
        return;
      }
      const far = spot.distanceTo(eye);
      if (far > S.seen) {
        return;
      }
      // Far off it is drawn bigger than it is, or it could not be found.
      const size = THREE.MathUtils.clamp(far * S.grows, 1, S.most);
      this.sizes[k] = size;
      const wave = this.time * ((Math.PI * 2) / S.every) + k * 1.7;
      one.position.copy(spot);
      one.position.y += Math.sin(wave) * S.bob + (size - 1) * 0.5;
      one.scale.setScalar(size);
      one.rotation.set(
        0,
        Math.atan2(eye.x - spot.x, eye.z - spot.z) + Math.sin(wave / 2) * 0.35,
        Math.sin(wave * 0.7) * 0.05,
      );
      one.updateMatrix();
      paper.setMatrixAt(n, one.matrix);
      one.quaternion.copy(camera.quaternion);
      // Behind the paper, or it would cut through it.
      one.position.addScaledVector(away.copy(spot).sub(eye).normalize(), size);
      one.scale.setScalar(
        size * (k === now ? 1.25 : 1) * (1 + 0.1 * Math.sin(wave * 1.3)),
      );
      one.updateMatrix();
      glow.setMatrixAt(n, one.matrix);
      n++;
    });
    for (const mesh of [paper, glow]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
    // As bright at night as by day, whatever the eye has got used to.
    const bright = 1 / air.exposure.value;
    paper.material.color.setScalar(S.bright * bright);
    glow.material.color.set(S.colour).multiplyScalar(S.glow * bright);
  }

  /** Which is that way, or -1. `wall` is how far off the first thing is that
   *  cannot be seen through. */
  hit(eye: THREE.Vector3, ray: THREE.Vector3, wall: () => number): number {
    const S = TOURS.scroll;
    let best = -1;
    let least = S.reach;
    const to = new THREE.Vector3();
    this.spots.forEach((spot, k) => {
      const size = this.sizes[k];
      if (!spot || !size || !this.group.visible) {
        return;
      }
      to.copy(spot).sub(eye);
      to.y += (size - 1) * 0.5;
      const far = to.dot(ray);
      if (far <= 0 || far > least) {
        return;
      }
      const off = to.addScaledVector(ray, -far).length();
      if (off < S.finger * size + far * S.wide) {
        least = far;
        best = k;
      }
    });
    return best >= 0 && least < wall() + 1.5 ? best : -1;
  }
}
