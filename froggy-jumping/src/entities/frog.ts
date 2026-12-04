import * as THREE from "three";
import {HOP, UNREFLECTED} from "../config";
import {frogModel} from "./frogModel";

/**
 * A frog: the one you play, and every one in the crowd on the far bank.
 *
 * It is the animated bullfrog, and nothing at all until that has loaded:
 * a stand-in made of simple shapes used to be shown meanwhile, and the
 * game started with a different frog from the one it became. The stand-in
 * is only for if the model cannot be loaded. The game only ever moves
 * `root` and tells it what it is doing — sitting, crouching for a jump, in
 * the air, landing, swimming — and the frog works out which part of which
 * animation that is.
 */
export class Frog {
  /** Where the frog is and which way it faces. The game moves this. */
  readonly root = new THREE.Group();
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer | null = null;
  private idle: THREE.AnimationAction | null = null;
  private hop: THREE.AnimationAction | null = null;
  private swimming: THREE.AnimationAction | null = null;
  /** Whether it is shown yet: the real frog has loaded, or failed to. */
  private shown = false;
  /** How much the hop is showing over the idle, and how much it should. */
  private hopWeight = 0;
  private hopWants = 0;
  /** The same for the swim. */
  private swimWeight = 0;
  private swimWants = 0;
  /** Seconds into a landing, while one is playing; null otherwise. */
  private landing: number | null = null;
  /** How far through a leap, while in one; null otherwise. */
  private leaping: number | null = null;
  /** Where the model's root sits when it is sitting, above the feet. */
  private rests: number | null = null;
  private readonly back: Array<THREE.Object3D> = [];
  private readonly body: THREE.Object3D;

  /** `skin` colours the stand-in, so a crowd of them is not one frog
   *  copied; the real model wears its own. `crowd` is one of the frogs on
   *  the far bank, which wears the light model. */
  constructor(
    skin = 0x5f8f3a,
    private readonly crowd = false,
  ) {
    this.model = stand(skin);
    this.body = this.model.getObjectByName("body") ?? this.model;
    this.model.traverse(part => {
      if (part.name === "backLeg") {
        this.back.push(part);
      }
    });
    void frogModel(crowd).then(
      real => this.become(real.make()),
      () => {
        this.root.add(this.model);
        this.leaveOutOfReflection();
        this.shown = true;
      },
    );
  }

  /** Whether there is a frog to see yet. */
  get ready(): boolean {
    return this.shown;
  }

  private become(real: {
    model: THREE.Object3D;
    idle: THREE.AnimationClip;
    hop: THREE.AnimationClip;
    swim: THREE.AnimationClip;
  }): void {
    this.root.remove(this.model);
    this.model = real.model;
    this.root.add(this.model);
    this.leaveOutOfReflection();
    this.mixer = new THREE.AnimationMixer(this.model);
    this.idle = this.mixer.clipAction(real.idle);
    // Each one somewhere different in its croak, or a crowd of them would
    // breathe in time.
    this.idle.time = Math.random() * real.idle.duration;
    this.idle.play();
    // The hop is never played: the game says where in it the frog is.
    this.hop = this.mixer.clipAction(real.hop);
    this.hop.play();
    this.hop.paused = true;
    this.hop.setEffectiveWeight(0);
    this.swimming = this.mixer.clipAction(real.swim);
    this.swimming.play();
    this.swimming.setEffectiveWeight(0);
    this.shown = true;
  }

  /** The crowd is not drawn in the water's reflection: see `UNREFLECTED`.
   *  Eighteen of them, drawn twice, were most of a frame. */
  private leaveOutOfReflection(): void {
    if (this.crowd) {
      this.root.traverse(part => part.layers.set(UNREFLECTED));
    }
  }

  /** Sitting, crouched down by `crouch` (0 to 1) for a jump being charged:
   *  at 0 it sits breathing. */
  sit(crouch: number): void {
    if (this.landing !== null) {
      return;
    }
    this.leaping = null;
    this.swimWants = 0;
    if (crouch > 0) {
      this.at(HOP.crouches + crouch * (HOP.leaves - HOP.crouches));
      this.hopWants = 1;
    } else {
      this.hopWants = 0;
    }
    this.stand(crouch, false);
  }

  /** In the air, `t` of the way from leaving the ground to landing. */
  fly(t: number): void {
    this.landing = null;
    this.swimWants = 0;
    this.leaping = Math.min(1, Math.max(0, t));
    this.at(
      HOP.leaves + Math.min(1, Math.max(0, t)) * (HOP.lands - HOP.leaves),
    );
    this.hopWants = 1;
    this.stand(0, true);
  }

  /** In the water, kicking along. */
  swim(): void {
    this.landing = null;
    this.leaping = null;
    this.hopWants = 0;
    this.swimWants = 1;
    this.stand(0, true);
  }

  /** Down: the landing plays through, and then it sits. */
  land(): void {
    this.leaping = null;
    this.swimWants = 0;
    this.landing = 0;
    this.hopWants = 1;
  }

  /** Moves the animations on; every frame. */
  update(dt: number): void {
    if (!this.mixer || !this.idle || !this.hop || !this.swimming) {
      return;
    }
    if (this.landing !== null) {
      this.landing += dt;
      const t = this.landing / HOP.landingFor;
      this.at(HOP.lands + Math.min(1, t) * (HOP.settled - HOP.lands));
      if (t >= 1) {
        this.landing = null;
        this.hopWants = 0;
      }
    }
    // Into and out of the hop quickly but not in one frame: straight from
    // the croak to a crouch was a twitch.
    const k = Math.min(1, dt / HOP.blend);
    this.hopWeight += (this.hopWants - this.hopWeight) * k;
    this.swimWeight += (this.swimWants - this.swimWeight) * k;
    // Out of a leap and into the swim the two overlap for a moment: never
    // more than a whole frog between them.
    const over = Math.max(1, this.hopWeight + this.swimWeight);
    this.hop.setEffectiveWeight(this.hopWeight / over);
    this.swimming.setEffectiveWeight(this.swimWeight / over);
    this.idle.setEffectiveWeight(
      Math.max(0, 1 - (this.hopWeight + this.swimWeight) / over),
    );
    this.mixer.update(dt);
    this.unlift();
  }

  /**
   * Takes the model's own lift back out in the middle of a leap.
   *
   * The hop raises the frog's body as it pushes off, which keeps its feet
   * on the ground while its legs straighten, and lowers it again as it
   * lands — and the game is already carrying the frog up its arc, so in
   * the middle the two together put it a metre above where it is. So the
   * lift is kept at the ends of the leap and taken away in the middle, by
   * how far through it the frog is.
   */
  private unlift(): void {
    const base = this.model.getObjectByName("base");
    if (!base) {
      return;
    }
    this.model.position.y = 0;
    this.model.updateMatrixWorld(true);
    const at = new THREE.Vector3();
    base.getWorldPosition(at);
    this.root.worldToLocal(at);
    if (this.rests === null && this.leaping === null && this.hopWeight === 0) {
      this.rests = at.y;
    }
    if (this.leaping === null || this.rests === null) {
      return;
    }
    const lift = (at.y - this.rests) * this.root.scale.y;
    this.model.position.y =
      -(lift * Math.sin(this.leaping * Math.PI)) / this.root.scale.y;
  }

  /** Shows the hop at `time` seconds into it. */
  private at(time: number): void {
    if (this.hop) {
      this.hop.time = time;
    }
  }

  /** The stand-in's pose, while it is the stand-in. */
  private stand(crouch: number, flying: boolean): void {
    if (this.mixer) {
      return;
    }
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
