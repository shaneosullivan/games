import * as THREE from "three";
import {CAT, SPIT} from "../config";
import {LAVA, LAVA_ROOM, SPITS, TOP} from "../world/house";

interface Blob {
  mesh: THREE.Mesh;
  d: number;
  /** Seconds into its turn: it bubbles, it leaps, and it is quiet. */
  t: number;
  /** Which side it goes from. It comes back the way it went. */
  side: number;
}

/**
 * Lava that jumps over the way across, from one side to the other and back. Each
 * bubbles up for a while where it is about to leap from, which is the time to
 * stop, or to run.
 */
export class Spits {
  readonly group = new THREE.Group();
  /** Called as each one goes in or out, with where. */
  onSplash: (at: THREE.Vector3, up: boolean) => void = () => {};
  private readonly blobs: Array<Blob>;
  /** How high the lava is that they come out of. */
  private level: number = LAVA.low;

  constructor() {
    const geo = new THREE.SphereGeometry(SPIT.radius, 16, 12);
    // Bright in the middle of the top and darker round the edge, since nothing
    // else is going to light it.
    const at = geo.attributes.position;
    const shades = Array.from({length: at.count}, (_, i) => {
      const up = at.getY(i) / SPIT.radius / 2 + 0.5;
      return new THREE.Color(0xf2420c)
        .lerp(new THREE.Color(0xffd84a), up * up)
        .toArray();
    });
    geo.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(shades.flat(), 3),
    );
    const hot = new THREE.MeshBasicMaterial({vertexColors: true});
    this.blobs = SPITS.map(d => {
      const mesh = new THREE.Mesh(geo, hot);
      this.group.add(mesh);
      return {mesh, d, t: 0, side: 1};
    });
    this.reset();
  }

  reset(): void {
    this.blobs.forEach((b, i) => {
      // One after another, along it.
      b.t = SPIT.every * (1 - i / this.blobs.length);
      b.side = i % 2 ? 1 : -1;
      this.place(b);
    });
  }

  /** Where it is just now. Down under the lava, if it is having a rest. */
  private place({mesh, d, t, side}: Blob): void {
    const {bubbles, leaps, wide, high, radius} = SPIT;
    const k = (t - bubbles) / leaps;
    if (k < 0) {
      // A dome of it, swelling and wobbling.
      const grown = t / bubbles;
      mesh.position.set(side * wide, this.level - radius * (1 - grown), -d);
      const fat = 1 + Math.sin(t * 22) * 0.12;
      mesh.scale.set(fat, 0.6 + grown * 0.4, fat);
      return;
    }
    const along = Math.min(1, k);
    mesh.position.set(
      side * wide * (1 - 2 * along),
      this.level +
        (k > 1 ? -2 : (TOP + high - this.level) * 4 * along * (1 - along)),
      -d,
    );
    // Drawn out going up and coming down, and round at the top.
    const rush = Math.abs(1 - 2 * along);
    mesh.scale.set(1 - rush * 0.15, 1 + rush * 0.35, 1 - rush * 0.15);
  }

  /** Says when one has hit the cat. */
  update(dt: number, cat: THREE.Vector3, level: number): boolean {
    this.level = level;
    const d = -cat.z;
    if (d < LAVA_ROOM.d0 || d > LAVA_ROOM.d1) {
      return false;
    }
    let hit = false;
    const {bubbles, leaps, every, radius} = SPIT;
    for (const b of this.blobs) {
      const was = b.t;
      b.t += dt;
      const at = b.mesh.position;
      if (was < bubbles && b.t >= bubbles) {
        this.onSplash(at, true);
      }
      const over = bubbles + leaps;
      if (was < over && b.t >= over) {
        this.place({...b, t: over});
        this.onSplash(at, false);
      }
      if (b.t >= every) {
        b.t -= every;
        b.side = -b.side;
      }
      this.place(b);
      if (b.t > bubbles && b.t < over) {
        // From the nearest bit of the cat, which is taller than it is wide.
        const y = Math.max(cat.y, Math.min(cat.y + CAT.height, at.y));
        const off = Math.hypot(at.x - cat.x, at.y - y, at.z - cat.z);
        hit ||= off < radius + CAT.half * 0.7;
      }
    }
    return hit;
  }
}
