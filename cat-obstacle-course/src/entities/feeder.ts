import * as THREE from "three";
import {FEEDER} from "../config";
import {FEEDER_D, UPSTAIRS} from "../world/house";
import {Kit, solid, type Solid} from "../world/kit";
import {PALETTE as C, surface} from "../render/materials";

/** A bit of the feeder, in the air or on the floor. */
interface Shard {
  mesh: THREE.Object3D;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  /** How high its middle is when it is lying down. */
  rest: number;
  start: THREE.Vector3;
}

/** The cat feeder: the whole reason for crossing the house. So full that it
 *  goes off with a bang when somebody finally wants their dinner. */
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
  /** The part that goes bang. The stand and the bowl stay where they are. */
  private readonly tank = new THREE.Group();
  private readonly shards: Array<Shard> = [];
  private readonly bits: THREE.InstancedMesh;
  private readonly at: Array<THREE.Vector3> = [];
  private readonly going: Array<THREE.Vector3> = [];
  private burst = false;
  /** Everything has come down and is lying still. */
  private settled = true;
  /** 0 to 1: how near it is to going off. */
  strain = 0;

  constructor() {
    const k = new Kit();
    const d = 0.5;
    const full = new Kit();
    k.of("gloss").box(0, d, 0, 1.9, 1.4, 0.9, C.white, 0.2);
    full.of("gloss").box(0, d, 0.8, 1.7, 1.2, 1.7, 0xbfe6f5, 0.2);
    // The kibble you can see through the window of it.
    full.of("wool").box(0, d - 0.06, 0.95, 1.4, 1.2, 1.15, 0xb5713a, 0.1);
    for (let i = 0; i < 22; i++) {
      const x = -0.55 + ((i * 7) % 12) * 0.1;
      const y = 1.05 + ((i * 5) % 9) * 0.11;
      full.ball(x, d - 0.67, y, 0.09, 0.08, 0.05, i % 2 ? 0xd18f50 : 0x99592a);
    }
    const lid = new Kit();
    lid.of("gloss").box(0, 0, -0.17, 1.85, 1.35, 0.35, C.red, 0.14);
    for (const s of [-1, 1]) {
      const ear = new THREE.ConeGeometry(0.34, 0.55, 4);
      ear.rotateY(Math.PI / 4);
      ear.translate(s * 0.55, 0.4, 0);
      lid.add(ear, C.red);
    }
    k.of("gloss");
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
    this.tank.add(full.mesh(surface()));
    this.group.add(this.tank);

    const shard = (kit: Kit, x: number, y: number, z: number, rest: number) => {
      const mesh = kit.mesh(surface());
      this.shards.push({
        mesh,
        rest,
        velocity: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        start: new THREE.Vector3(x, y, z),
      });
      this.group.add(mesh);
    };
    shard(lid, 0, 2.62, -d, 0.2);
    // The see-through sides, in pieces.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const pane = new Kit();
      pane
        .of("gloss")
        .box(0, 0, -0.25, 0.42 + (i % 3) * 0.12, 0.07, 0.5, 0xbfe6f5, 0.03);
      shard(
        pane,
        Math.sin(a) * 0.7,
        1.2 + (i % 4) * 0.35,
        Math.cos(a) * 0.5 - d,
        0.06,
      );
    }

    const bit = new Kit();
    bit
      .of("wool")
      .add(new THREE.SphereGeometry(0.1, 7, 5).scale(1, 0.75, 1), 0xffffff);
    this.bits = new THREE.InstancedMesh(
      bit.mesh(surface()).geometry,
      surface(),
      FEEDER.bits,
    );
    this.bits.castShadow = this.bits.receiveShadow = true;
    // They end up all over the room, which its bounds know nothing about.
    this.bits.frustumCulled = false;
    const brown = new THREE.Color();
    for (let i = 0; i < FEEDER.bits; i++) {
      this.at.push(new THREE.Vector3());
      this.going.push(new THREE.Vector3());
      this.bits.setColorAt(i, brown.set([0xd18f50, 0x99592a, 0xb5713a][i % 3]));
    }
    this.group.add(this.bits);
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
    this.reset();
  }

  /** Whole again, and full. */
  reset(): void {
    this.burst = false;
    this.settled = true;
    this.strain = 0;
    this.tank.visible = this.glow.visible = true;
    this.bits.visible = false;
    this.shards.forEach(({mesh, start}, i) => {
      mesh.position.copy(start);
      mesh.rotation.set(0, 0, 0);
      // The lid is on; the panes only exist once it is in pieces.
      mesh.visible = i === 0;
    });
  }

  explode(): void {
    this.burst = true;
    this.settled = false;
    this.strain = 0;
    this.tank.scale.setScalar(1);
    this.tank.rotation.z = 0;
    this.tank.visible = this.glow.visible = false;
    this.bits.visible = true;
    const some = (most: number): number => (Math.random() * 2 - 1) * most;
    this.shards.forEach(({mesh, velocity, spin, start}, i) => {
      mesh.visible = true;
      mesh.position.copy(start);
      spin.set(some(9), some(9), some(9));
      if (i === 0) {
        // The lid goes up and up, which is the best bit, and comes down to
        // one side of the cat.
        velocity.set(Math.random() < 0.5 ? -1.9 : 1.9, 12, 0.3);
      } else {
        velocity.set(
          start.x * 7 + some(1.5),
          4 + Math.random() * 4,
          (start.z + 0.5) * 7 + some(1.5),
        );
      }
    });
    this.at.forEach((p, i) => {
      p.set(some(0.7), 1 + Math.random() * 1.4, some(0.5) - 0.5);
      const way = Math.random() * Math.PI * 2;
      const out = 0.8 + Math.random() * 4.6;
      this.going[i].set(
        Math.cos(way) * out,
        4 + Math.random() * 7,
        Math.sin(way) * out,
      );
    });
  }

  private fall(dt: number): void {
    let moving = false;
    /** Down, off the floor and the walls, and slower each time. */
    const drop = (
      p: THREE.Vector3,
      v: THREE.Vector3,
      rest: number,
    ): boolean => {
      if (p.y <= rest && v.lengthSq() === 0) {
        return false;
      }
      moving = true;
      v.y -= FEEDER.gravity * dt;
      p.addScaledVector(v, dt);
      if (Math.abs(p.x) > 6.7) {
        p.x = Math.sign(p.x) * 6.7;
        v.x *= -0.4;
      }
      if (p.z < -4.6) {
        p.z = -4.6;
        v.z *= -0.4;
      }
      if (p.y < rest) {
        p.y = rest;
        v.set(v.x * 0.5, v.y < -1.6 ? v.y * -0.36 : 0, v.z * 0.5);
        if (v.lengthSq() < 0.12) {
          v.set(0, 0, 0);
        }
      }
      return true;
    };
    for (const {mesh, velocity, spin, rest} of this.shards) {
      if (drop(mesh.position, velocity, rest)) {
        mesh.rotation.x += spin.x * dt;
        mesh.rotation.y += spin.y * dt;
        mesh.rotation.z += spin.z * dt;
        if (mesh.position.y <= rest) {
          // Down flat, whichever way round it lands.
          spin.multiplyScalar(0.5);
          mesh.rotation.x = mesh.rotation.z = 0;
        }
      }
    }
    const m = new THREE.Matrix4();
    this.at.forEach((p, i) => {
      drop(p, this.going[i], 0.07);
      this.bits.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
    });
    this.bits.instanceMatrix.needsUpdate = true;
    this.settled = !moving;
  }

  render(time: number, dt: number): void {
    if (this.burst) {
      if (!this.settled) {
        this.fall(Math.min(dt, 0.05));
      }
      return;
    }
    // Shaking harder and harder, and swelling up.
    const s = this.strain;
    this.tank.rotation.z = Math.sin(time * 55) * 0.035 * s;
    this.tank.scale.set(1 + s * 0.16, 1 + s * 0.05, 1 + s * 0.16);
    const lid = this.shards[0].mesh;
    lid.position.y =
      this.shards[0].start.y +
      s * (0.14 + Math.abs(Math.sin(time * 31)) * 0.16);
    lid.rotation.z = Math.sin(time * 43) * 0.07 * s;
    const beat = 0.5 + 0.5 * Math.sin(time * 3);
    this.glow.scale.setScalar(1 + beat * 0.08);
    (this.glow.material as THREE.MeshBasicMaterial).opacity = 0.35 + beat * 0.5;
  }
}
