import * as THREE from "three";
import {FEEDER_D, UPSTAIRS} from "../world/house";
import {Kit, solid, type Solid} from "../world/kit";
import {PALETTE as C, surface} from "../render/materials";

/** The cat feeder: the whole reason for crossing the house. */
export class Feeder {
  readonly group = new THREE.Group();
  readonly solid: Solid = solid(
    0,
    FEEDER_D + 0.5,
    1.8,
    1.3,
    UPSTAIRS,
    UPSTAIRS + 3.4,
  );
  /** Where a cat stands to eat out of it. */
  static readonly eatAt = {x: 0, d: FEEDER_D - 1.92};

  private readonly glow: THREE.Mesh;

  constructor() {
    const k = new Kit();
    const d = 0.5;
    k.of("gloss").box(0, d, 0, 1.9, 1.4, 0.9, C.white, 0.2);
    k.box(0, d, 0.8, 1.7, 1.2, 1.7, 0xbfe6f5, 0.2);
    // The kibble you can see through the window of it.
    k.of("wool").box(0, d - 0.06, 0.95, 1.4, 1.2, 1.15, 0xb5713a, 0.1);
    for (let i = 0; i < 22; i++) {
      const x = -0.55 + ((i * 7) % 12) * 0.1;
      const y = 1.05 + ((i * 5) % 9) * 0.11;
      k.ball(x, d - 0.67, y, 0.09, 0.08, 0.05, i % 2 ? 0xd18f50 : 0x99592a);
    }
    k.of("gloss").box(0, d, 2.45, 1.85, 1.35, 0.35, C.red, 0.14);
    for (const s of [-1, 1]) {
      const ear = new THREE.ConeGeometry(0.34, 0.55, 4);
      ear.rotateY(Math.PI / 4);
      ear.translate(s * 0.55, 3.02, -d);
      k.add(ear, C.red);
    }
    k.box(0, d - 0.72, 0.3, 0.7, 0.12, 0.42, C.ink, 0.05);
    // The bowl, full.
    k.cylinder(0, -0.6, 0, 0.5, 0.2, C.red, 0.6);
    k.of("wool").cylinder(0, -0.6, 0.18, 0.53, 0.04, 0x99592a);
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const r = 0.105 * Math.sqrt(i);
      k.ball(
        Math.cos(a) * r,
        -0.6 + Math.sin(a) * r,
        0.22 + (0.5 - r) * 0.2,
        0.085,
        0.07,
        0.085,
        i % 2 ? 0xd18f50 : 0xb5713a,
      );
    }
    this.group.add(k.mesh(surface()));
    this.group.position.set(0, UPSTAIRS, -FEEDER_D);

    // A ring on the floor that breathes: here, this is it.
    const ring = new THREE.RingGeometry(1.75, 2, 40);
    ring.rotateX(-Math.PI / 2);
    this.glow = new THREE.Mesh(
      ring,
      new THREE.MeshBasicMaterial({
        color: C.gold,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.glow.position.set(0, 0.07, 0.4);
    this.group.add(this.glow);
  }

  render(time: number): void {
    const beat = 0.5 + 0.5 * Math.sin(time * 3);
    this.glow.scale.setScalar(1 + beat * 0.08);
    (this.glow.material as THREE.MeshBasicMaterial).opacity = 0.35 + beat * 0.5;
  }
}
