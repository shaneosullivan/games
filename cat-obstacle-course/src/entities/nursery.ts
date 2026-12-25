import * as THREE from "three";
import {MILK} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {LOFT, SAUCER, SPILT} from "../world/house";
import {Kit} from "../world/kit";
import {Puddles} from "./puddles";

/** One paw, drawn once. */
function paw(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for a paw print");
  }
  g.fillStyle = "#fff";
  for (const [x, y, rx, ry] of [
    [32, 42, 15, 12],
    [12, 28, 6, 8],
    [25, 15, 6, 9],
    [40, 15, 6, 9],
    [53, 28, 6, 8],
  ]) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(canvas);
}

/** The milk in the nursery: what is on the floor, the prints of it that a cat
 *  leaves after, and a saucer of it that is meant for cats. */
export class Milk {
  readonly group = new THREE.Group();
  /** Seconds of milk left on its paws. */
  private wet = 0;
  private next = 0;
  private left = false;
  private drunk = false;
  private readonly puddles: Puddles;
  private readonly prints: THREE.InstancedMesh;
  private readonly made = Array.from({length: MILK.most}, () => ({
    x: 0,
    z: 0,
    way: 0,
    age: MILK.dries as number,
  }));
  private readonly last = new THREE.Vector3();
  private readonly full: THREE.Mesh;
  private readonly grid = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  constructor() {
    this.puddles = new Puddles(
      SPILT,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.12,
        transparent: true,
        opacity: 0.93,
        depthWrite: false,
      }),
    );
    const flat = new THREE.PlaneGeometry(1, 1);
    flat.rotateX(-Math.PI / 2);
    this.prints = new THREE.InstancedMesh(
      flat,
      new THREE.MeshBasicMaterial({
        map: paw(),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
      MILK.most,
    );
    this.prints.frustumCulled = false;
    this.prints.renderOrder = 3;

    const dish = new Kit(LOFT);
    const {x, d} = SAUCER;
    dish.of("gloss").cylinder(x, d, 0, 0.4, 0.07, C.pink, 0.62);
    dish.cylinder(x, d, 0.05, 0.6, 0.05, C.pink, 0.72);
    const milk = new Kit(LOFT);
    milk.of("gloss").cylinder(x, d, 0.09, 0.6, 0.03, 0xffffff);
    this.full = milk.mesh(surface());
    this.group.add(
      this.puddles.group,
      this.prints,
      dish.mesh(surface()),
      this.full,
    );
    this.reset();
  }

  reset(): void {
    this.puddles.reset();
    this.wet = 0;
    this.drunk = false;
    this.full.visible = true;
    this.made.forEach(one => {
      one.age = MILK.dries;
    });
  }

  slips(at: THREE.Vector3, speed: number, grounded: boolean): boolean {
    return this.puddles.slips(at, speed, grounded);
  }

  /** Its nose is in the saucer. There is only the one helping. */
  laps(at: THREE.Vector3, grounded: boolean): boolean {
    const near = Math.hypot(at.x - SAUCER.x, at.z + SAUCER.d) < MILK.laps;
    if (this.drunk || !near || !grounded || at.y > LOFT + 0.3) {
      return false;
    }
    this.drunk = true;
    this.full.visible = false;
    return true;
  }

  update(dt: number, at: THREE.Vector3, way: number, grounded: boolean): void {
    this.puddles.update(dt);
    this.wet = Math.max(0, this.wet - dt);
    this.made.forEach(one => {
      one.age = Math.min(MILK.dries, one.age + dt);
    });
    if (!grounded || Math.abs(at.y - LOFT) > 0.1) {
      return;
    }
    if (this.puddles.under(at)) {
      this.wet = MILK.wet;
      this.last.copy(at);
    } else if (this.wet > 0 && this.last.distanceTo(at) > MILK.pace) {
      this.last.copy(at);
      this.left = !this.left;
      const off = this.left ? 0.17 : -0.17;
      const one = this.made[this.next];
      this.next = (this.next + 1) % MILK.most;
      one.x = at.x + Math.cos(way) * off;
      one.z = at.z - Math.sin(way) * off;
      one.way = way;
      one.age = 0;
    }
  }

  render(): void {
    if (!this.group.visible) {
      return;
    }
    this.made.forEach((one, i) => {
      // Dried up, a little at a time, from the edges.
      const share = 1 - (one.age / MILK.dries) ** 3;
      this.at.set(one.x, LOFT + 0.05 + (i % 5) * 0.001, one.z);
      this.turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, one.way + Math.PI);
      this.size.setScalar(Math.max(0.0001, MILK.print * share));
      this.grid.compose(this.at, this.turn, this.size);
      this.prints.setMatrixAt(i, this.grid);
    });
    this.prints.instanceMatrix.needsUpdate = true;
  }
}
