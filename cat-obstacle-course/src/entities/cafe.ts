import * as THREE from "three";
import {CAFE, LIGHT} from "../config";
import {LOFT, MUGS, TEA_ROOM} from "../world/house";

/** A soft round nothing: what steam is made of. */
function wisp(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for the steam");
  }
  const soft = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, "rgba(255,255,255,1)");
  soft.addColorStop(0.45, "rgba(255,255,255,0.45)");
  soft.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = soft;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/** A mug that has been knocked, or landed in. */
export type Mug = (typeof MUGS)[number];

/**
 * The steam in the tea room, and what is in the mugs when a cat gets it on its
 * paws. The mugs themselves are furniture, and are with the rest of it.
 *
 * The fog itself is the scene's own, brought in close: see `thick`.
 */
export class Cafe {
  readonly group = new THREE.Group();
  /** Seconds each paw will go on steaming for: fore left, fore right, hind
   *  left, hind right. */
  readonly steaming = [0, 0, 0, 0];

  private readonly clouds: THREE.InstancedMesh;
  /** Puffs off paws and puddles. Not in the group: a paw goes on steaming in
   *  the next room. */
  readonly puffs: THREE.InstancedMesh;
  private readonly puffed = Array.from({length: CAFE.most}, () => ({
    at: new THREE.Vector3(),
    age: CAFE.lasts as number,
    size: 0,
  }));
  private next = 0;
  /** The one it came down in, until it is out of it: once is enough. */
  private bather: Mug | null = null;
  private readonly grid = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  constructor() {
    const square = new THREE.PlaneGeometry(1, 1);
    const map = wisp();
    this.clouds = new THREE.InstancedMesh(
      square,
      new THREE.MeshBasicMaterial({
        map,
        color: LIGHT.fog,
        transparent: true,
        opacity: CAFE.cloud,
        depthWrite: false,
        fog: false,
      }),
      CAFE.clouds,
    );
    this.clouds.frustumCulled = false;
    // Over the top of everything else that can be seen through.
    this.clouds.renderOrder = 6;
    this.group.add(this.clouds);

    this.puffs = new THREE.InstancedMesh(
      square,
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: CAFE.solid,
        depthWrite: false,
        // Whiter than the fog, and so the one thing that shows through it.
        fog: false,
      }),
      CAFE.most,
    );
    this.puffs.frustumCulled = false;
    this.puffs.renderOrder = 7;
  }

  /** A puff of steam from here, going up. */
  puff(at: THREE.Vector3, size: number): void {
    const one = this.puffed[this.next];
    this.next = (this.next + 1) % CAFE.most;
    one.at.copy(at);
    one.age = 0;
    one.size = size * (0.75 + Math.random() * 0.5);
  }

  private drift(dt: number, time: number, facing: THREE.Quaternion): void {
    let any = false;
    this.puffed.forEach((one, i) => {
      one.age = Math.min(CAFE.lasts, one.age + dt);
      const t = one.age / CAFE.lasts;
      any ||= t < 1;
      this.at.copy(one.at);
      this.at.y += CAFE.rises * one.age;
      this.at.x += Math.sin(time * 2 + i) * 0.12 * t;
      // Spreads out as it goes up, and thins away to nothing at the end.
      const wide = one.size * (0.3 + 0.9 * t) * Math.sqrt(1 - t);
      this.size.setScalar(Math.max(0.0001, wide));
      this.grid.compose(this.at, facing, this.size);
      this.puffs.setMatrixAt(i, this.grid);
    });
    this.puffs.visible = any;
    this.puffs.instanceMatrix.needsUpdate = true;
  }

  reset(): void {
    this.steaming.fill(0);
    this.bather = null;
    this.puffed.forEach(one => {
      one.age = CAFE.lasts;
    });
  }

  /** From 0 to 1, how much of a fog there is where the cat is. */
  static thick(d: number): number {
    const rise = (from: number, to: number): number =>
      THREE.MathUtils.smoothstep(d, from, to);
    const {d0, d1} = TEA_ROOM;
    // All of it by the door, or there would be a good look round to be had
    // from there first.
    return rise(d0 - 4, d0 - 0.5) * (1 - rise(d1 - 1, d1 + 3));
  }

  /** Paws cooling down. */
  update(dt: number): void {
    this.steaming.forEach((left, i) => {
      this.steaming[i] = Math.max(0, left - dt);
    });
  }

  /** The mug it has just walked into, or come down in. */
  knocked(
    at: THREE.Vector3,
    going: THREE.Vector3,
    grounded: boolean,
  ): Mug | null {
    const y = at.y - LOFT;
    if (grounded && y < 0.1) {
      this.bather = null;
    }
    const hit = MUGS.find(({x, d, r, high}) => {
      const dx = x - at.x;
      const dz = -d - at.z;
      const off = Math.hypot(dx, dz);
      if (y > high - 0.2) {
        return (
          grounded && y < high && this.bather === null && off < r + CAFE.reach
        );
      }
      const towards = (going.x * dx + going.z * dz) / (off || 1);
      return off < r + CAFE.reach && towards > CAFE.knock;
    });
    return hit ?? null;
  }

  /** Slops out over the nearest two paws, or whatever has gone in it. */
  slop(mug: Mug, paws: ReadonlyArray<THREE.Vector3>, inside: boolean): void {
    const {x, d} = mug;
    this.bather = inside ? mug : null;
    const far = paws.map(p => Math.hypot(p.x - x, p.z + d));
    const second = [...far].sort((a, b) => a - b)[1];
    far.forEach((off, i) => {
      if (inside || off <= second) {
        this.steaming[i] = CAFE.steams;
      }
    });
  }

  /** Somewhere in a mug near here for a breath of steam to come up from. */
  whiff(d: number, into: THREE.Vector3): boolean {
    const near = MUGS.filter(m => m.d > d - 1 && m.d < d + CAFE.whiffs);
    if (near.length === 0) {
      return false;
    }
    const mug = near[Math.floor(Math.random() * near.length)];
    const a = Math.random() * Math.PI * 2;
    const out = Math.random() * mug.r * 0.7;
    into.set(
      mug.x + Math.cos(a) * out,
      LOFT + mug.high,
      -mug.d + Math.sin(a) * out,
    );
    return true;
  }

  render(
    dt: number,
    time: number,
    cat: THREE.Vector3,
    facing: THREE.Quaternion,
  ): void {
    this.drift(dt, time, facing);
    if (!this.group.visible) {
      return;
    }
    const long = TEA_ROOM.d1 - TEA_ROOM.d0 - 2;
    for (let i = 0; i < CAFE.clouds; i++) {
      // Spread evenly, by a step that never comes round to the same place.
      const along = (i * 0.618 + time * 0.006 * (1 + (i % 3))) % 1;
      const d = TEA_ROOM.d0 + 1 + along * long;
      const x = Math.sin(i * 2.4 + time * 0.13) * 5;
      const ahead = d + cat.z;
      // All round the cat, for the fog only thickens with distance; but never
      // between it and the camera, nor out through a wall.
      const seen =
        Math.max(
          THREE.MathUtils.smoothstep(ahead, 0.8, 2.5),
          THREE.MathUtils.smoothstep(Math.abs(x - cat.x), 2, 4) *
            THREE.MathUtils.smoothstep(ahead, -4, -2),
        ) * Math.min(1, along * 8, (1 - along) * 8);
      const wide = (4 + (i % 4)) * seen;
      this.at.set(x, LOFT + 0.9 + 0.4 * Math.sin(i + time * 0.4), -d);
      this.size.set(Math.max(0.001, wide), Math.max(0.001, wide * 0.5), 1);
      this.grid.compose(this.at, facing, this.size);
      this.clouds.setMatrixAt(i, this.grid);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
  }
}
