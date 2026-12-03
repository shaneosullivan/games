import * as THREE from "three";

/**
 * The frog.
 *
 * A stand-in, made of simple shapes, until the real model is ready: the
 * game only ever moves `root` and calls `pose`, so the model inside can be
 * swapped for a loaded one without touching anything else. It faces -z,
 * the way across the lake, and its feet are at its origin.
 */
export class Frog {
  /** Where the frog is and which way it faces. The game moves this. */
  readonly root = new THREE.Group();
  /** The model, inside `root`. The only thing a real one replaces. */
  private model: THREE.Group;
  private readonly back: Array<THREE.Object3D> = [];
  private readonly body: THREE.Object3D;

  /** `skin` is its colour, so a crowd of them is not one frog copied. */
  constructor(skin = 0x5f8f3a) {
    this.model = stand(skin);
    this.body = this.model.getObjectByName("body") ?? this.model;
    this.model.traverse(part => {
      if (part.name === "backLeg") {
        this.back.push(part);
      }
    });
    this.root.add(this.model);
  }

  /**
   * How it holds itself. `crouch` is 0 standing to 1 squashed down ready
   * to spring, for while a jump is charging; `flying` stretches the back
   * legs out behind, for while it is in the air.
   */
  pose(crouch: number, flying: boolean): void {
    this.body.scale.set(1 + crouch * 0.12, 1 - crouch * 0.28, 1);
    this.body.position.y = -crouch * 0.03;
    for (const leg of this.back) {
      leg.rotation.x = flying ? 1.1 : -crouch * 0.3;
    }
  }
}

/** The stand-in: a green body and head, bulging eyes, folded legs. */
function stand(colour: number): THREE.Group {
  const skin = new THREE.MeshStandardMaterial({
    color: colour,
    roughness: 0.45,
  });
  const belly = new THREE.MeshStandardMaterial({
    color: 0xd8d6a0,
    roughness: 0.6,
  });
  const eye = new THREE.MeshStandardMaterial({
    color: 0xc9a227,
    roughness: 0.15,
  });
  const pupil = new THREE.MeshStandardMaterial({
    color: 0x0b0b08,
    roughness: 0.1,
  });
  const model = new THREE.Group();
  const body = new THREE.Group();
  body.name = "body";
  model.add(body);

  const trunk = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), skin);
  trunk.scale.set(0.2, 0.13, 0.26);
  trunk.position.set(0, 0.15, 0.02);
  trunk.rotation.x = 0.25;
  const under = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), belly);
  under.scale.set(0.17, 0.1, 0.22);
  under.position.set(0, 0.11, 0.0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), skin);
  head.scale.set(0.17, 0.1, 0.15);
  head.position.set(0, 0.2, -0.2);
  body.add(trunk, under, head);
  for (const side of [-1, 1]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), eye);
    ball.position.set(side * 0.095, 0.28, -0.25);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), pupil);
    dot.position.set(side * 0.11, 0.29, -0.29);
    body.add(ball, dot);

    // A back leg: thigh and shin folded under, the foot flat and splayed.
    const leg = new THREE.Group();
    leg.name = "backLeg";
    leg.position.set(side * 0.14, 0.12, 0.17);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.16), skin);
    thigh.rotation.set(Math.PI / 2.4, 0, side * 0.5);
    thigh.position.set(side * 0.04, -0.02, -0.04);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16), skin);
    shin.rotation.set(Math.PI / 2, 0, -side * 0.3);
    shin.position.set(side * 0.08, -0.08, 0.04);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), skin);
    foot.scale.set(0.07, 0.015, 0.1);
    foot.position.set(side * 0.1, -0.11, 0.1);
    leg.add(thigh, shin, foot);
    model.add(leg);

    // A front leg, straight down and a little out.
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.1), skin);
    arm.position.set(side * 0.13, 0.06, -0.14);
    arm.rotation.z = side * 0.3;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), skin);
    hand.scale.set(0.045, 0.012, 0.05);
    hand.position.set(side * 0.15, 0.005, -0.17);
    model.add(arm, hand);
  }
  model.traverse(part => {
    part.castShadow = true;
  });
  return model;
}
