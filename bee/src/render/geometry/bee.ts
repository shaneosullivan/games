import * as THREE from "three";
import {FLIGHT} from "../../config";
import {characterToon, wingToon} from "../materials";
import {modelGeometry} from "../models";

export interface BeeModel {
  group: THREE.Group;
  /**
   * Advance wing flap and body attitude. `speed01` is 0..1 of max speed;
   * `climb01` is -1..1 of max climb rate (positive is climbing).
   */
  animate(elapsed: number, speed01: number, climb01: number): void;
  /** Show or hide the royal crown. Hidden by default. */
  setCrown(on: boolean): void;
}

/**
 * Little gold crown, sized for the standard bee head. Shared by the player
 * (once she's queen enough to have founded a hive) and by the queen herself.
 */
function createCrown(): THREE.Mesh {
  const crown = new THREE.Mesh(modelGeometry("crown"), characterToon());
  // Sits on top of the head, tilted back a touch so it reads from behind.
  crown.position.set(0, 0.36, 0.44);
  crown.rotation.x = -0.18;
  return crown;
}

/**
 * A pair of wings hung on hinges, the left one the right one mirrored.
 *
 * That mirror lives in the hinge's scale.x, so anything rescaling a wing has
 * to preserve the sign - a plain setScalar() flips the left wing onto the
 * right and the bee looks one-winged.
 */
function createWings(
  model: "beeWing" | "babyWing",
  x: number,
  y: number,
  z: number,
): Array<THREE.Object3D> {
  return [-1, 1].map(sx => {
    const hinge = new THREE.Object3D();
    hinge.position.set(sx * x, y, z);
    hinge.scale.x = sx;
    hinge.add(new THREE.Mesh(modelGeometry(model), wingToon()));
    return hinge;
  });
}

/**
 * A bee: one sculpted mesh, two wings that need their own transforms, and a
 * crown that comes and goes. No rig and no baked animation.
 *
 * Local space: +Z is forward, +Y is up.
 */
export function createBee(model: "bee" | "queen" = "bee"): BeeModel {
  const group = new THREE.Group();
  const body = new THREE.Mesh(modelGeometry(model), characterToon());
  body.castShadow = true;
  group.add(body);

  const wings = createWings("beeWing", 0.12, 0.28, 0.02);
  group.add(...wings);

  const crown = createCrown();
  crown.visible = false;
  body.add(crown);

  return {
    group,
    setCrown(on) {
      crown.visible = on;
    },
    animate(elapsed, speed01, climb01) {
      const flap = Math.sin(elapsed * Math.PI * 2 * FLIGHT.flapHz);
      // Climbing means working harder: wider, faster-looking beats.
      const spread = 0.35 + speed01 * 0.35 + Math.max(0, climb01) * 0.25;
      for (let i = 0; i < wings.length; i++) {
        const dir = i === 0 ? -1 : 1;
        wings[i].rotation.z = dir * (0.12 + flap * spread);
        wings[i].rotation.y = dir * flap * 0.12;
      }
      // Nose down as it speeds up, and up when climbing (+x pitches down).
      body.rotation.x =
        speed01 * 0.18 - climb01 * 0.4 + Math.sin(elapsed * 4.5) * 0.015;
    },
  };
}

/**
 * The queen: longer in the body, in royal plum rather than brown, with a deep
 * white ruff and a crown.
 * She never flies in level 2 — she sits on her dais and breathes.
 */
export function createQueen(): BeeModel {
  const model = createBee("queen");
  const group = new THREE.Group();
  group.add(model.group);
  group.scale.setScalar(1.9);

  model.setCrown(true);

  return {
    group,
    setCrown: model.setCrown,
    animate(elapsed, speed01, climb01) {
      model.animate(elapsed, speed01, climb01);
      // Slow regal sway rather than flight. The bob goes on the inner group —
      // the outer one carries the placement the caller gave us, and writing
      // to it here would drag her down into the dais.
      group.rotation.y = Math.sin(elapsed * 0.35) * 0.22;
      model.group.position.y = Math.sin(elapsed * 0.9) * 0.09;
    },
  };
}

export interface BabyModel {
  group: THREE.Group;
  /**
   * @param wiggle 0..1 how much it rocks and flaps
   * @param rear 0..1 up on end, mouth to the sky, waiting to be fed — the
   *   caller supplies the lift, because it owns the group's position
   */
  animate(elapsed: number, wiggle: number, rear?: number): void;
  /** 0..1 through its three feeds; drives how plump and grown it looks. */
  setGrowth(t: number): void;
}

/**
 * A grub-ish baby bee: fat, pale, oversized eyes, stubby wings. Deliberately
 * rounder than the adults so the ring around the queen reads as nursery.
 */
export function createBaby(): BabyModel {
  // Two groups on purpose. The ring that owns this baby sets `group`'s
  // position and its yaw, to sit it on a perch facing out of the circle;
  // everything animate() does goes on `pivot` inside it.
  //
  // It has to be that way round. Euler order XYZ applies the x rotation
  // outermost, so writing rotation.x on the same group the ring had yawed
  // pitched the baby about the *world's* x axis, not its own: the ones facing
  // across the room tipped sideways and the ones facing away lifted their
  // behinds instead of their heads.
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  group.add(pivot);
  const body = new THREE.Mesh(modelGeometry("babyGrub"), characterToon());
  body.castShadow = true;
  pivot.add(body);

  // Stubby wings that only flutter when it wiggles.
  const wings = createWings("babyWing", 0.1, 0.22, -0.05);
  const wingSigns = [-1, 1];
  pivot.add(...wings);

  let growth = 0;

  return {
    group,
    setGrowth(t) {
      growth = THREE.MathUtils.clamp(t, 0, 1);
      // Big enough to read as a bee from across the dome even when newly
      // hatched, and it lengthens out rather than ballooning as it grows.
      const s = 0.92 + growth * 0.4;
      body.scale.setScalar(s);
      const w = 0.85 + growth * 0.5;
      for (let i = 0; i < wings.length; i++) {
        wings[i].scale.set(wingSigns[i] * w, w, w);
      }
      // Fully grown, so it earns its stripes: the same baby, in a new coat.
      body.geometry = modelGeometry(growth >= 1 ? "babyBee" : "babyGrub");
    },
    animate(elapsed, wiggle, rear = 0) {
      // Hungry babies rock side to side and flap; full ones just breathe.
      const rock = Math.sin(elapsed * 5.5) * 0.22 * wiggle;
      pivot.rotation.z = rock * (1 - rear);
      // Reared: nose to the sky like a chick in a nest, with a quick eager
      // bob on top. The body runs along +Z with the head at the far end, so
      // pitching negative about x is what tips the face upward.
      pivot.rotation.x =
        Math.sin(elapsed * 2.2) * 0.05 -
        rear * (1.05 + Math.sin(elapsed * 7.5) * 0.09);
      const flap = Math.sin(elapsed * Math.PI * 2 * 9) * (0.15 + wiggle * 0.5);
      for (let i = 0; i < wings.length; i++) {
        wings[i].rotation.z = (i === 0 ? -1 : 1) * (0.2 + flap);
      }
      const breathe = 1 + Math.sin(elapsed * 1.7 + growth) * 0.03;
      // Stretching up as it begs, which is most of what sells the reach.
      pivot.scale.y = breathe * (1 + rear * 0.18);
    },
  };
}
