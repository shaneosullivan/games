import * as THREE from "three";
import {BEAR} from "../../config";
import {characterToon} from "../materials";
import {modelGeometry, type ModelName} from "../models";

export interface BearModel {
  group: THREE.Group;
  /**
   * The head itself, so callers can find where it actually is once the bear
   * has reared up — the babies mob that point.
   */
  head: THREE.Object3D;
  /**
   * @param elapsed seconds, for the gait
   * @param speed01 0..1 of top speed, drives how hard it lopes
   * @param rear 0..1 up onto its hind legs
   * @param swat 0..1 how hard it is batting at the air
   */
  animate(elapsed: number, speed01: number, rear: number, swat: number): void;
}

/** Where the head joins the shoulders, in the torso's own frame. */
const HEAD_AT = {x: 0, y: 0.35, z: 1.85} as const;

/**
 * A big brown bear.
 *
 * Sculpted in pieces and jointed only where it needs to be: a hip pivot so it
 * can rear up onto its hind legs, shoulders so it can swat at the bees, and a
 * neck so the head isn't bolted on. The places the pieces join are baked into
 * their shading (see bear() in bee/models/characters.py), so moving a pivot
 * here means moving it there too.
 */
export function createBear(): BearModel {
  const group = new THREE.Group();
  group.scale.setScalar(BEAR.scale);

  const piece = (name: ModelName): THREE.Mesh => {
    const mesh = new THREE.Mesh(modelGeometry(name), characterToon());
    mesh.castShadow = true;
    return mesh;
  };

  // Everything above the hips rotates as one when it rears.
  const torso = piece("bearTorso");
  torso.position.set(0, 1.35, -0.5);
  group.add(torso);

  // Rides with the torso, so it tips back with it when the bear rears.
  const head = piece("bearHead");
  head.position.set(HEAD_AT.x, HEAD_AT.y, HEAD_AT.z);
  torso.add(head);

  // The haunches get a pivot of their own at the hips.
  //
  // They used to be part of the torso, which meant that tipping the torso back
  // to rear swung the haunches a long way *forward*, out in front of the bear
  // where they read as a tail on the wrong end. A real bear's back legs stay
  // roughly upright underneath it and take the weight, so these barely tilt.
  const haunches = piece("bearHaunches");
  haunches.position.copy(torso.position);
  group.add(haunches);

  // Front legs swing from the shoulders, so they can paddle when it runs and
  // swipe when it rears.
  const arms: Array<THREE.Object3D> = [];
  for (const sx of [-1, 1]) {
    const arm = piece("bearArm");
    arm.position.set(sx * 0.85, 0.15, 1.15);
    torso.add(arm);
    arms.push(arm);
  }

  // Back feet stay on the ground when it rears, so they hang off the root.
  const feet: Array<THREE.Object3D> = [];
  for (const sx of [-1, 1]) {
    const foot = piece("bearFoot");
    foot.position.set(sx * 0.72, 0.33, -1.0);
    group.add(foot);
    feet.push(foot);
  }

  return {
    group,
    head,
    animate(elapsed, speed01, rear, swat) {
      // Rearing tips the whole torso back over the hips. The haunches rise
      // with it — they're what it's standing on — but keep their own near
      // upright angle instead of being swung around to the front.
      torso.rotation.x = -rear * 1.15;
      torso.position.y = 1.35 + rear * 0.55;
      haunches.rotation.x = -rear * 0.25;
      haunches.position.y = torso.position.y;

      const gait = Math.sin(elapsed * (5 + speed01 * 6));
      for (let i = 0; i < arms.length; i++) {
        const dir = i === 0 ? 1 : -1;
        // Loping on all fours, then wild overhead swipes once it's up.
        const lope = gait * dir * (0.5 + speed01 * 0.7) * (1 - rear);
        const swipe = Math.sin(elapsed * 9 + i * 2.1) * 1.5 * swat;
        arms[i].rotation.x = lope + rear * (-1.9 + swipe);
        arms[i].rotation.z = dir * rear * 0.25;
      }
      // The head counters the shoulders' roll as it lopes, and once it is up
      // it looks down at whatever is bothering it, and about for more of them.
      head.rotation.x =
        Math.sin(elapsed * (5 + speed01 * 6) + 0.8) * 0.06 * (1 - rear) +
        rear * 1.25;
      head.rotation.y =
        Math.sin(elapsed * 1.1) * 0.12 * (1 - speed01) +
        Math.sin(elapsed * 3.1) * 0.3 * swat;
      for (let i = 0; i < feet.length; i++) {
        const dir = i === 0 ? -1 : 1;
        feet[i].position.z =
          -1.0 + gait * dir * 0.5 * (1 - rear) * (0.3 + speed01);
      }
    },
  };
}
