import * as THREE from "three";
import {ANT_HUNT as A, type PollenKind} from "../config";
import type {Rng} from "../core/rng";
import {createFlowerGeometry} from "../render/geometry/flower";
import {petalToon, vertexToon} from "../render/materials";
import {modelGeometry} from "../render/models";

/** What an ant is carrying, and what the queen is here to take off it. */
export type CargoKind = PollenKind | "honey";

type State = "wandering" | "fleeing" | "entering" | "gone";

const tmp = new THREE.Vector3();

/**
 * A big ant with something on its back.
 *
 * It runs about its own island, turning rather than pivoting, so it has a
 * direction you can lead — the level is a chase, and a thing that changed
 * heading instantly would be impossible to catch with a swinging net.
 *
 * Robbed of its cargo it stops wandering and runs flat out for the ant hill,
 * where it shrinks into the hole and is gone. It doesn't come back: an island
 * has more ants than the quota, so what is lost is a little of the margin
 * rather than a chance to finish.
 */
export class AntActor {
  readonly group = new THREE.Group();
  /** Where the cargo rides, so the level can test the net against it. */
  readonly cargoPosition = new THREE.Vector3();

  private state: State = "wandering";
  private heading: number;
  private wanderLeft = 0;
  private target = new THREE.Vector3();
  private stateTime = 0;
  private walk = 0;

  private readonly body: THREE.Mesh;
  private cargo: THREE.Object3D | null = null;

  constructor(
    readonly kind: CargoKind,
    /** Which island it belongs to, so the level can pace each one its own way. */
    readonly islandIndex: number,
    private readonly island: {centre: THREE.Vector3; hill: THREE.Vector3},
    private readonly rng: Rng,
    at: THREE.Vector3,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
  ) {
    this.body = new THREE.Mesh(geometry, material);
    this.body.castShadow = true;
    this.group.add(this.body);
    this.group.position.copy(at);
    this.heading = rng.range(0, Math.PI * 2);
    this.pickTarget();

    this.cargo = createCargo(kind);
    this.cargo.position.y = A.cargoLift;
    this.group.add(this.cargo);
  }

  get carrying(): boolean {
    return this.cargo !== null;
  }

  get finished(): boolean {
    return this.state === "gone";
  }

  /**
   * Take what it is carrying.
   *
   * Returns the cargo object, detached from the ant and re-parented to the
   * world at the same place it was — the level flies it into the net from
   * there. The ant then runs for home.
   */
  robCargo(into: THREE.Object3D): THREE.Object3D | null {
    if (!this.cargo) {
      return null;
    }
    const cargo = this.cargo;
    this.cargo = null;
    this.group.remove(cargo);
    cargo.position.copy(this.cargoPosition);
    into.add(cargo);
    this.state = "fleeing";
    this.stateTime = 0;
    return cargo;
  }

  /**
   * @param pace how fast it runs compared to normal — see ANT_HUNT.antTire.
   *   The island slows its ants down the longer the queen has been on it, so
   *   the last one is catchable by anybody.
   */
  update(dt: number, pace = 1): void {
    this.stateTime += dt;
    switch (this.state) {
      case "wandering":
        this.wanderLeft -= dt;
        if (this.wanderLeft <= 0) {
          this.pickTarget();
        }
        this.runTowards(this.target, A.antSpeed * pace, dt);
        break;
      case "fleeing":
        this.runTowards(this.island.hill, A.antFleeSpeed * pace, dt);
        if (
          tmp.copy(this.group.position).sub(this.island.hill).setY(0).length() <
          A.antHomeRadius
        ) {
          this.state = "entering";
          this.stateTime = 0;
        }
        break;
      case "entering": {
        // Up the side and down the hole, rather than out like a light. The
        // hole is in the top of the mound, so an ant that shrank where it
        // stood vanished at the foot of the hill instead of going into it.
        const t = Math.min(1, this.stateTime / A.antEnterTime);
        this.group.position.lerp(this.island.hill, Math.min(1, t * 1.6));
        this.group.scale.setScalar(Math.max(0.001, 1 - t * t));
        if (t >= 1) {
          this.state = "gone";
          this.group.visible = false;
        }
        break;
      }
      case "gone":
        return;
    }

    // Legs and body bob with the running, at a rate that follows the speed —
    // including a tiring one, or a slowed ant scurries on the spot.
    this.walk += dt * pace * (this.state === "fleeing" ? 26 : 18);
    this.body.position.y = Math.abs(Math.sin(this.walk)) * 0.12;
    this.body.rotation.z = Math.sin(this.walk * 0.5) * 0.08;
    this.group.rotation.y = this.heading;
    if (this.cargo) {
      this.cargo.rotation.y = -this.heading;
      this.cargo.position.y = A.cargoLift + Math.sin(this.walk) * 0.06;
      this.cargo.getWorldPosition(this.cargoPosition);
    } else {
      this.group.getWorldPosition(this.cargoPosition);
    }
  }

  /**
   * Somewhere else on this island to be, and not inside the hill.
   *
   * A few tries rather than a solve: the hill covers a small part of the
   * island, so a point outside it turns up almost at once, and taking the last
   * try regardless keeps this from ever spinning. Anything that does end up
   * inside is pushed back out by `runTowards`.
   */
  private pickTarget(): void {
    const keepOut = A.hillRadius + A.antHillClearance;
    for (let attempt = 0; attempt < 6; attempt++) {
      const angle = this.rng.range(0, Math.PI * 2);
      const radius = A.islandRadius * Math.sqrt(this.rng.range(0.05, 0.82));
      this.target.set(
        this.island.centre.x + Math.cos(angle) * radius,
        0,
        this.island.centre.z + Math.sin(angle) * radius,
      );
      if (
        tmp.copy(this.target).sub(this.island.hill).setY(0).length() > keepOut
      ) {
        break;
      }
    }
    this.wanderLeft = this.rng.range(A.antWander[0], A.antWander[1]);
  }

  /** Turn towards a point and run at it; never turn on the spot. */
  private runTowards(at: THREE.Vector3, speed: number, dt: number): void {
    tmp.copy(at).sub(this.group.position).setY(0);
    if (tmp.lengthSq() > 1e-4) {
      const want = Math.atan2(tmp.x, tmp.z);
      let delta = want - this.heading;
      while (delta > Math.PI) {
        delta -= Math.PI * 2;
      }
      while (delta < -Math.PI) {
        delta += Math.PI * 2;
      }
      const turn = Math.max(-A.antTurn * dt, Math.min(A.antTurn * dt, delta));
      this.heading += turn;
    }
    this.group.position.x += Math.sin(this.heading) * speed * dt;
    this.group.position.z += Math.cos(this.heading) * speed * dt;

    /*
     * The hill is solid until it has been robbed.
     *
     * A loaded ant walking through the mound reads as a bug, and makes the
     * hill somewhere to hide inside rather than the place they run to when
     * they lose their cargo. One that is fleeing or going in ignores this
     * entirely — that is the whole point of it.
     */
    if (this.state === "wandering") {
      tmp.copy(this.group.position).sub(this.island.hill).setY(0);
      const fromHill = tmp.length();
      const keepOut = A.hillRadius + A.antHillClearance;
      if (fromHill < keepOut && fromHill > 1e-4) {
        this.group.position.x =
          this.island.hill.x + (tmp.x / fromHill) * keepOut;
        this.group.position.z =
          this.island.hill.z + (tmp.z / fromHill) * keepOut;
        // Walked into it: go somewhere else rather than scrape round it.
        this.pickTarget();
      }
    }

    // It stays on its island even while running for the hill.
    tmp.copy(this.group.position).sub(this.island.centre).setY(0);
    const out = tmp.length();
    const limit = A.islandRadius - 1.2;
    if (out > limit) {
      this.group.position.x = this.island.centre.x + (tmp.x / out) * limit;
      this.group.position.z = this.island.centre.z + (tmp.z / out) * limit;
      // Bounced off the edge: turn back inwards rather than grinding along it.
      if (this.state === "wandering") {
        this.pickTarget();
      }
    }
  }
}

/**
 * The ant itself, sized for the level.
 *
 * Built once and shared by every ant on the level — they differ only in what
 * they carry — and drawn facing +z, which is the direction `heading` points.
 * It is modelled 2.4 units long; a clone, because the level disposes of it.
 */
export function createAntGeometry(): THREE.BufferGeometry {
  const scale = A.antLength / 2.4;
  return modelGeometry("ant").clone().scale(scale, scale, scale);
}

/**
 * What an ant carries: one of the three flowers, or a jar of honey.
 *
 * The flower heads are the game's own, so a white flower here is the white
 * flower from the meadow — the child has been picking these since level 1.
 */
function createCargo(kind: CargoKind): THREE.Object3D {
  if (kind === "honey") {
    const jar = new THREE.Mesh(modelGeometry("jar"), vertexToon());
    jar.castShadow = true;
    return jar;
  }

  const flower = createFlowerGeometry(kind);
  const head = new THREE.Mesh(flower.head.clone(), petalToon());
  head.castShadow = true;
  // The head alone, scaled up: a whole stem on an ant's back would read as a
  // twig, and it is the colour that says which flower this is.
  head.scale.setScalar(1.6);
  return head;
}
