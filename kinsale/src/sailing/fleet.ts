import * as THREE from "three";
import {SAILING} from "../config";
import type {FlyCamera} from "../core/flyCamera";
import type {Drops} from "../play/drops";
import {Wake} from "../play/spray";
import {Shell, shellMaterial} from "../render/shell";
import {type Moored, rudder, steeringWheel} from "../world/boats";
import {Plume} from "./plume";
import {Rig} from "./rig";
import {Vessel, Waters} from "./vessel";

// All the boats in the harbour, any of which can be sailed. On their moorings
// they are drawn many at once (world/boats.ts); the one that is being sailed is
// taken out of there and drawn by itself, and put back when it is left.

/** A boat with what turns on it: its wheel and its rudder. */
interface Helmed {
  hull: THREE.InstancedMesh;
  /** How far over the wheel is, from -1 to 1: to the side that they are turning
   *  to, at the top of the one and the back of the other. */
  steer(over: number): void;
}

export class Fleet {
  readonly group = new THREE.Group();
  readonly all: ReadonlyArray<Vessel>;
  /** The one that they could get on. */
  near: Vessel | null = null;
  /** How loud the water is along its side. */
  heard = 0;
  /** Told when one goes into another, how fast, metres a second. */
  onBump: (hard: number, at: Vessel) => void = () => {};
  private taken: Vessel | null = null;
  private readonly hull = new THREE.Group();
  /** One of each kind, for whichever is being sailed. */
  private readonly hulls = new Map<number, Helmed>();
  private readonly rig = new Rig();
  private readonly wake = new Wake();
  private readonly plume: Plume;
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
    private readonly drops: Drops,
  ) {
    this.plume = this.newPlume();
    this.all = boats.map(one => new Vessel(one, waters));
    for (const one of this.all) {
      one.mates = this.all;
      one.onBump = hard => this.onBump(hard, one);
    }
    this.hull.matrixAutoUpdate = false;
    this.hull.add(this.rig.group);
    this.group.add(this.hull, this.wake.mesh);
  }

  /** Off its mooring, for somebody who is getting on. */
  take(vessel: Vessel): void {
    this.taken?.leave();
    vessel.board();
    this.taken = vessel;
    const {kind, color} = vessel.moored;
    let made = this.hulls.get(kind);
    if (!made) {
      made = this.helmed(vessel.moored);
      this.hulls.set(kind, made);
      this.hull.add(made.hull);
    }
    const {hull} = made;
    hull.setColorAt(0, color);
    hull.instanceColor!.needsUpdate = true;
  }

  private helmed({boat, kind}: Moored): Helmed {
    const hull = this.hullOf(boat.bare());
    const {at, r, hangs, blade} = SAILING.kinds[kind];
    const wheel = this.part(s => steeringWheel(s, [0, 0], r, 28, 7), at);
    const helm = this.part(s => rudder(s, [0, 0], blade), hangs);
    hull.add(wheel, helm);
    return {
      hull,
      steer: over => {
        wheel.rotation.x = over * SAILING.wheel.turns;
        helm.rotation.y = over * SAILING.rudder;
      },
    };
  }

  private part(
    shape: (s: Shell) => void,
    [x, y]: readonly [number, number],
  ): THREE.Mesh {
    const s = new Shell();
    shape(s);
    const mesh = new THREE.Mesh(s.geometry(), this.material);
    mesh.position.set(x, y, 0);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  private hullOf(geometry: THREE.BufferGeometry): THREE.InstancedMesh {
    const hull = new THREE.InstancedMesh(geometry, this.material, 1);
    hull.setMatrixAt(0, new THREE.Matrix4());
    hull.castShadow = hull.receiveShadow = true;
    hull.frustumCulled = false;
    return hull;
  }

  /** What flies up behind one. */
  newPlume(): Plume {
    return new Plume(this.drops);
  }

  /** All of those that are kept within so far of there are there, for somebody
   *  who has come for one, and none that are not. */
  gather(x: number, z: number, near: number): void {
    this.taken?.leave();
    this.taken = null;
    for (const one of this.all) {
      const {moored} = one;
      if (
        one.astray &&
        (Math.hypot(moored.x - x, moored.z - z) < near ||
          Math.hypot(one.x - x, one.z - z) < near)
      ) {
        one.goHome();
      }
    }
  }

  /** What one of them looks like, for somebody else who is sailing it. */
  another(which: number): Helmed | null {
    const one = this.all[which]?.moored;
    if (!one) {
      return null;
    }
    const made = this.helmed(one);
    made.hull.setColorAt(0, one.color);
    return made;
  }

  /** One for somebody who is to sail along behind that one, of the same kind and
   *  kept the nearest to it. None of those that are in use. */
  like(which: number): Vessel | null {
    const lead = this.all[which]?.moored;
    if (!lead) {
      return null;
    }
    const far = ({moored: {x, z}}: Vessel): number =>
      Math.hypot(x - lead.x, z - lead.z);
    return this.all
      .filter(
        (one, k) =>
          k !== which && one !== this.taken && one.moored.kind === lead.kind,
      )
      .reduce<Vessel | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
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
    this.hulls.forEach(({hull}, kind) => {
      hull.visible = kind === taken?.moored.kind;
    });
    if (taken) {
      this.hull.matrix.copy(taken.matrix);
      this.hull.matrixWorldNeedsUpdate = true;
      taken.unseen = 0;
      going.velocity.copy(taken.velocity);
      this.hulls.get(taken.moored.kind)!.steer(taken.wheel);
    } else {
      going.velocity.set(0, 0, 0);
    }
    // They come down by themselves after she is left.
    this.rig.update(taken?.moored.kind === 0, taken?.wind ?? 0, dt);
    going.skim = taken ? Math.min(1, taken.share * 1.3) : 0;
    this.heard = going.skim * 0.45;
    const back = taken ? taken.long * 0.42 : 0;
    if (taken && taken.throws > 0) {
      const [u, w] = [Math.cos(taken.heading), -Math.sin(taken.heading)];
      this.plume.update(
        taken.x - (u * taken.long) / 2,
        taken.z - (w * taken.long) / 2,
        taken.velocity,
        taken.share * taken.throws,
        dt,
      );
    }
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
      if (one.drifting) {
        one.drift(dt);
      }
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
