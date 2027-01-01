import * as THREE from "three";
import {SAILING} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import {Wake} from "../play/spray";
import {shellMaterial} from "../render/shell";
import type {Moored} from "../world/boats";
import {Rig} from "./rig";
import {Vessel, Waters} from "./vessel";

// All the boats in the harbour, any of which can be sailed. On their moorings
// they are drawn many at once (world/boats.ts); the one that is being sailed is
// taken out of there and drawn by itself, and put back when it is left.

export class Fleet {
  readonly group = new THREE.Group();
  readonly all: ReadonlyArray<Vessel>;
  /** The one that they could get on. */
  near: Vessel | null = null;
  /** How loud the water is along its side. */
  heard = 0;
  private taken: Vessel | null = null;
  private readonly hull = new THREE.Group();
  /** One of each kind, for whichever is being sailed. */
  private readonly hulls = new Map<number, THREE.InstancedMesh>();
  private readonly rig = new Rig();
  private readonly wake = new Wake();
  /** What leaves it, which is the same froth as somebody skimming along. */
  private readonly going = {
    way: "foot" as const,
    velocity: new THREE.Vector3(),
    skim: 0,
    surge: 0.55,
  };
  /** They do not roll by themselves, as the moored ones do by where they are,
   *  or one going along would be thrown about. */
  private readonly material = shellMaterial(false);

  constructor(
    boats: ReadonlyArray<Moored>,
    private readonly waters: Waters,
  ) {
    this.all = boats.map(one => new Vessel(one, waters));
    this.hull.matrixAutoUpdate = false;
    this.hull.add(this.rig.group);
    this.group.add(this.hull, this.wake.mesh);
  }

  /** Off its mooring, for somebody who is getting on. */
  take(vessel: Vessel): void {
    this.taken?.leave();
    vessel.board();
    this.taken = vessel;
    const {kind, boat, color} = vessel.moored;
    let hull = this.hulls.get(kind);
    if (!hull) {
      hull = this.hullOf(boat.geometry);
      this.hulls.set(kind, hull);
      this.hull.add(hull);
    }
    hull.setColorAt(0, color);
    hull.instanceColor!.needsUpdate = true;
  }

  private hullOf(geometry: THREE.BufferGeometry): THREE.InstancedMesh {
    const hull = new THREE.InstancedMesh(geometry, this.material, 1);
    hull.setMatrixAt(0, new THREE.Matrix4());
    hull.castShadow = hull.receiveShadow = true;
    hull.frustumCulled = false;
    return hull;
  }

  /** What one of them looks like, for somebody else who is sailing it. */
  another(which: number): THREE.InstancedMesh | null {
    const one = this.all[which]?.moored;
    if (!one) {
      return null;
    }
    const hull = this.hullOf(one.boat.geometry);
    hull.setColorAt(0, one.color);
    return hull;
  }

  /** After they have moved. */
  update(fly: FlyCamera, dt: number): void {
    const {feet, way} = fly.doing;
    if (this.taken && fly.sails !== this.taken) {
      // However they came to be out of it.
      this.taken.leave();
      this.taken = null;
    }
    const {taken, going} = this;
    this.hulls.forEach((hull, kind) => {
      hull.visible = kind === taken?.moored.kind;
    });
    if (taken) {
      this.hull.matrix.copy(taken.matrix);
      this.hull.matrixWorldNeedsUpdate = true;
      taken.unseen = 0;
      going.velocity.copy(taken.velocity);
    } else {
      going.velocity.set(0, 0, 0);
    }
    // They come down by themselves after she is left.
    this.rig.update(taken?.moored.kind === 0, taken?.wind ?? 0, dt);
    going.skim = taken ? Math.min(1, taken.share * 1.3) : 0;
    this.heard = going.skim * 0.45;
    const back = taken ? taken.long * 0.42 : 0;
    this.wake.update(
      going,
      taken ? taken.x - Math.cos(taken.heading) * back : 0,
      taken ? taken.z + Math.sin(taken.heading) * back : 0,
      dt,
    );

    this.near = null;
    const free =
      !fly.riding &&
      !fly.driven &&
      !fly.aboard &&
      !fly.dressing &&
      way !== "climb";
    let least: number = SAILING.reach;
    for (const one of this.all) {
      if (free && feet.y < 4) {
        const off = one.off(feet.x, feet.z);
        if (off < least) {
          least = off;
          this.near = one;
        }
      }
      if (one.astray && one !== taken) {
        const {near, after} = SAILING.back;
        const seen =
          one.off(feet.x, feet.z) < near ||
          this.waters.sees(one.x, one.z) ||
          this.waters.sees(one.moored.x, one.moored.z);
        one.unseen = seen ? 0 : one.unseen + dt;
        if (one.unseen > after) {
          one.goHome();
        }
      }
    }
  }
}
