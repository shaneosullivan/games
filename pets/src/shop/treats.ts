import * as THREE from "three";
import {TREAT} from "../config";
import type {Sounds} from "../core/sounds";
import type {Dog} from "../dog/dog";
import {Kit} from "../render/kit";
import type {Motes} from "../render/motes";

const V = THREE.Vector3;
const PINK = new THREE.Color(0xff5f9e);

export type TreatId =
  "biscuit" | "sausage" | "carrot" | "cheese" | "apple" | "pupcake";

/** Only things a real dog may have: no chocolate, and no grapes. `crumb` is
 *  what flies off it. */
export const TREATS: ReadonlyArray<{
  id: TreatId;
  name: string;
  crumb: number;
}> = [
  {id: "biscuit", name: "Biscuit", crumb: 0xd99a4e},
  {id: "sausage", name: "Sausage", crumb: 0xc4532f},
  {id: "carrot", name: "Carrot", crumb: 0xff8a1f},
  {id: "cheese", name: "Cheese", crumb: 0xffcf3a},
  {id: "apple", name: "Apple", crumb: 0xfff3cf},
  {id: "pupcake", name: "Pupcake", crumb: 0xff9cc1},
];

/** About one across, by its middle, and lying sideways, as it is held. */
function model(id: TreatId): THREE.Group {
  const k = new Kit();
  if (id === "biscuit") {
    k.box([0, 0, 0], [0.62, 0.24, 0.2], 0xd99a4e, 0.09);
    for (const x of [-0.34, 0.34]) {
      for (const y of [-0.13, 0.13]) {
        k.ball([x, y, 0], [0.18, 0.18, 0.12], 0xe0a65c);
      }
    }
    for (const x of [-0.14, 0, 0.14]) {
      k.ball([x, 0, 0.1], 0.022, 0x9c6227);
    }
  } else if (id === "sausage") {
    const curve = new THREE.QuadraticBezierCurve3(
      new V(-0.42, 0.08, 0),
      new V(0, -0.14, 0),
      new V(0.42, 0.08, 0),
    );
    k.of("shiny");
    k.add(new THREE.TubeGeometry(curve, 24, 0.13, 16), 0xc4532f);
    for (const s of [-1, 1]) {
      k.ball([s * 0.42, 0.08, 0], 0.13, 0xc4532f);
      k.ball([s * 0.55, 0.13, 0], 0.04, 0x8d3519);
    }
  } else if (id === "carrot") {
    k.tube([0.05, 0, 0], 0.17, 0.8, 0xff8a1f, 0.03, [0, -Math.PI / 2]);
    k.ball([-0.35, 0, 0], [0.09, 0.17, 0.17], 0xff8a1f);
    for (const a of [-0.5, 0, 0.5]) {
      k.tube([-0.53, a * 0.2, 0], 0.02, 0.28, 0x4fae3c, 0.05, [
        0,
        Math.PI / 2 - a,
      ]);
    }
  } else if (id === "cheese") {
    const wedge = new THREE.Shape([
      new THREE.Vector2(-0.42, -0.2),
      new THREE.Vector2(0.42, -0.2),
      new THREE.Vector2(0.42, 0.24),
    ]);
    const geo = new THREE.ExtrudeGeometry(wedge, {
      depth: 0.3,
      bevelSize: 0.03,
      bevelThickness: 0.03,
    });
    geo.translate(0, 0, -0.15);
    k.add(geo, 0xffcf3a);
    // Holes: darker, and just proud of the side they are in.
    for (const [x, y, r] of [
      [0.24, 0.02, 0.07],
      [0.02, -0.1, 0.05],
      [0.3, -0.13, 0.04],
    ]) {
      k.ball([x, y, 0.18], [r, r, 0.02], 0xe0a21c);
      k.ball([x, y, -0.18], [r, r, 0.02], 0xe0a21c);
    }
  } else if (id === "apple") {
    k.of("shiny").ball([0, 0, 0], [0.32, 0.29, 0.32], 0xe5222e);
    k.of("paint").tube([0, 0.33, 0], 0.02, 0.16, 0x6b4323);
    k.ball([0.1, 0.36, 0], [0.11, 0.03, 0.06], 0x4fae3c);
  } else {
    k.tube([0, -0.16, 0], 0.2, 0.3, 0x5cc4e8, 0.28);
    k.ball([0, 0.04, 0], [0.33, 0.15, 0.33], 0xff9cc1);
    k.ball([0, 0.17, 0], [0.22, 0.12, 0.22], 0xffb5d1);
    // A little biscuit on the top of it.
    k.box([0, 0.33, 0], [0.16, 0.07, 0.06], 0xd99a4e, 0.03);
    for (const x of [-0.09, 0.09]) {
      k.ball([x, 0.3, 0], 0.045, 0xe0a65c);
      k.ball([x, 0.36, 0], 0.045, 0xe0a65c);
    }
  }
  return k.build();
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** One treat at a time: thrown, caught, chewed and gone. */
export class Feeding {
  readonly group = new THREE.Group();
  private readonly models = new Map<TreatId, THREE.Group>();
  private crumb = new THREE.Color();
  /** Seconds since it was thrown, or -1 with nothing to eat. */
  private time = -1;
  private bites = 0;
  private readonly from = new V();

  constructor(
    private readonly motes: Motes,
    private readonly sounds: Sounds,
  ) {
    this.group.visible = false;
  }

  get busy(): boolean {
    return this.time >= 0;
  }

  /** How far off the ground it is, for being so pleased, in dog heights. */
  get jump(): number {
    const t = this.time - TREAT.fly - TREAT.bites * TREAT.chew;
    return t > 0
      ? Math.abs(Math.sin((t / TREAT.glad) * Math.PI * 2)) * TREAT.jump
      : 0;
  }

  /** `from` is where the hand is. */
  give(id: TreatId, from: THREE.Vector3): void {
    let it = this.models.get(id);
    if (!it) {
      it = model(id);
      this.models.set(id, it);
    }
    this.group.clear();
    this.group.add(it);
    this.group.visible = true;
    this.crumb.setHex(TREATS.find(t => t.id === id)!.crumb);
    this.from.copy(from);
    this.time = this.bites = 0;
  }

  stop(dog: Dog | null): void {
    this.time = -1;
    this.group.visible = false;
    if (dog) {
      dog.bite = null;
    }
  }

  update(dt: number, dog: Dog | null): void {
    if (this.time < 0 || !dog) {
      return;
    }
    this.time += dt;
    const {group, motes, sounds, time} = this;
    const mouth = dog.mouth();
    const chewing = time - TREAT.fly;
    dog.lookToward(0, chewing < 0 ? 0.3 : 0);
    dog.joy = Math.max(dog.joy, 0.8);
    group.quaternion.copy(dog.group.quaternion);
    const size = TREAT.size * dog.size * dog.frame.h;

    if (chewing < 0) {
      // It opens up in good time.
      const t = time / TREAT.fly;
      group.position.lerpVectors(this.from, mouth, smooth(t));
      group.position.y += Math.sin(t * Math.PI) * TREAT.arc;
      group.rotateX((1 - t) * -7);
      group.scale.setScalar(size);
      dog.bite = smooth(Math.min(1, t * 1.6));
      return;
    }

    const n = Math.floor(chewing / TREAT.chew);
    if (n < TREAT.bites) {
      const part = (chewing / TREAT.chew) % 1;
      dog.bite = 0.12 + 0.75 * Math.abs(Math.cos(part * Math.PI));
      group.position.copy(mouth);
      // A bit less of it after each.
      group.scale.setScalar(size * (1 - this.bites / TREAT.bites));
      if (part > 0.45 && this.bites === n) {
        this.bites++;
        group.visible = this.bites < TREAT.bites;
        sounds.crunch();
        for (let i = 0; i < 9; i++) {
          motes.add("mist", mouth, new V(0, 0.25, 0), this.crumb, {
            size: 0.03,
            life: 0.6,
            fall: 3,
            loose: 0.35,
          });
        }
      }
      return;
    }

    if (dog.bite !== null) {
      dog.bite = null;
      dog.joy = 1;
      sounds.gulp();
      const over = mouth.clone();
      over.y += 0.2 * dog.size * dog.frame.h;
      for (let i = 0; i < 7; i++) {
        // Side by side and not all in one lump.
        const at = new V().randomDirection().multiplyScalar(0.2).add(over);
        motes.add("heart", at, new V(0, 0.35, 0), PINK, {
          size: 0.065,
          life: 1.5,
          fall: -0.1,
          loose: 0.3,
        });
      }
    }
    if (chewing > TREAT.bites * TREAT.chew + TREAT.glad) {
      this.stop(dog);
    }
  }
}
