import * as THREE from "three";
import {CAT, EMBER, SCORCH} from "../config";
import {COALS, EAVES, HEARTH, LOG_ROOM} from "../world/house";

const COLD = new THREE.Color(0x2a1a18);
const HOT = new THREE.Color(0xff5a12);
const LUMPS = 220;

/** What is still alight in the log room: the coals all over the floor, the
 *  fire they fell out of, and what it spits. */
export class Embers {
  readonly group = new THREE.Group();
  /** It is about to; and it has. */
  onRoar: () => void = () => {};
  onSpit: (at: THREE.Vector3) => void = () => {};

  private readonly lumps: THREE.InstancedMesh;
  private readonly flames: Array<THREE.Mesh> = [];
  private readonly spark: THREE.Mesh;
  private t = 0;
  private shaded = -1;
  private readonly tint = new THREE.Color();

  constructor() {
    const {d0, d1} = COALS;
    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(14, d1 - d0),
      new THREE.MeshBasicMaterial({color: 0x8c2008}),
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(0, EAVES + 0.03, -(d0 + d1) / 2);
    this.group.add(bed);

    this.lumps = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial(),
      LUMPS,
    );
    const put = new THREE.Object3D();
    for (let i = 0; i < LUMPS; i++) {
      // Evenly, but in no pattern that can be seen.
      const u = (i * 0.7549 + 0.13) % 1;
      const v = (i * 0.5698 + 0.4) % 1;
      const size = 0.2 + 0.2 * ((i * 0.618) % 1);
      put.position.set(
        -6.8 + u * 13.6,
        EAVES + 0.04,
        -(d0 + 0.15 + v * (d1 - d0 - 0.3)),
      );
      put.rotation.set(i, i * 2, i * 3);
      put.scale.set(size, size * 0.45, size);
      put.updateMatrix();
      this.lumps.setMatrixAt(i, put.matrix);
      this.lumps.setColorAt(i, COLD);
    }
    this.lumps.frustumCulled = false;
    this.group.add(this.lumps);

    // Flames, each a drop drawn out to a point, one inside another.
    const drop = new THREE.SphereGeometry(1, 14, 12);
    const at = drop.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i);
      const thin = y > 0 ? (1 - y) ** 0.7 : 1;
      at.setXYZ(
        i,
        at.getX(i) * thin,
        y > 0 ? y * 2.4 : y * 0.5,
        at.getZ(i) * thin,
      );
    }
    [0xf2420c, 0xff8a1e, 0xffd257].forEach((color, ring) => {
      const material = new THREE.MeshBasicMaterial({color});
      for (let i = 0; i < 4 - ring; i++) {
        const flame = new THREE.Mesh(drop, material);
        flame.userData.size = 0.62 - ring * 0.15;
        flame.position.set(
          -5.95 + ring * 0.16,
          EAVES + 0.35,
          -(HEARTH.d + (i - (3 - ring) / 2) * 0.62),
        );
        this.flames.push(flame);
        this.group.add(flame);
      }
    });

    this.spark = new THREE.Mesh(
      new THREE.IcosahedronGeometry(EMBER.radius, 1),
      new THREE.MeshBasicMaterial({color: 0xffb02e}),
    );
    this.group.add(this.spark);
    this.reset();
  }

  reset(): void {
    this.t = 0;
    this.spark.visible = false;
  }

  onCoals(at: THREE.Vector3): boolean {
    const d = -at.z;
    return d > COALS.d0 + 0.2 && d < COALS.d1 - 0.2 && at.y < EAVES + 0.12;
  }

  /** Where to put a cat that was: the stump it was last on, or the edge. */
  refuge(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 {
    const d = -from.z;
    const {d0, d1, stumps, top, r} = COALS;
    const near = stumps.find(s => Math.hypot(s.x - from.x, s.d - d) < r + 0.6);
    if (near) {
      return to.set(near.x, EAVES + top, -near.d);
    }
    const edge = d > (d0 + d1) / 2 ? d1 + SCORCH.inside : d0 - SCORCH.inside;
    return to.set(Math.max(-3.5, Math.min(5, from.x)), EAVES, -edge);
  }

  /** Says when it has hit the cat with one. */
  update(dt: number, cat: THREE.Vector3): boolean {
    const d = -cat.z;
    if (d < LOG_ROOM.d0 || d > LOG_ROOM.d1) {
      return false;
    }
    const was = this.t;
    this.t = (this.t + dt) % EMBER.every;
    const {warns, flies, radius} = EMBER;
    if (was < warns - 1 && this.t >= warns - 1) {
      this.onRoar();
    }
    const k = (this.t - warns) / flies;
    const at = this.spark.position;
    this.spark.visible = k >= 0 && k <= 1;
    if (!this.spark.visible) {
      return false;
    }
    at.set(
      -5.4 + k * 12,
      EAVES + 0.9 + EMBER.high * 4 * k * (1 - k),
      -COALS.spits[0],
    );
    if (was < warns) {
      this.onSpit(at);
    }
    const y = Math.max(cat.y, Math.min(cat.y + CAT.height, at.y));
    const off = Math.hypot(at.x - cat.x, at.y - y, at.z - cat.z);
    return off < radius + CAT.half * 0.7;
  }

  render(time: number): void {
    if (!this.group.visible) {
      return;
    }
    // Drawing itself up before it spits.
    const near = this.t - (EMBER.warns - 1);
    const roar = near > 0 && near < 1 ? near : 0;
    this.flames.forEach((flame, i) => {
      const lick = 1 + 0.18 * Math.sin(time * 9 + i * 2.1) + roar * 0.45;
      const size = flame.userData.size as number;
      flame.scale.set(size, size * lick, size);
      flame.rotation.x = Math.sin(time * 5 + i) * 0.12;
    });
    this.spark.rotation.set(time * 9, time * 7, 0);
    // A few times a second is all that a glow wants.
    const beat = Math.floor(time * 12);
    if (beat !== this.shaded) {
      this.shaded = beat;
      for (let i = 0; i < LUMPS; i++) {
        const glow = 0.5 + 0.5 * Math.sin(time * 1.6 + i * 2.4);
        this.tint.copy(COLD).lerp(HOT, 0.15 + 0.85 * glow * glow);
        this.lumps.setColorAt(i, this.tint);
      }
      this.lumps.instanceColor!.needsUpdate = true;
    }
  }
}
