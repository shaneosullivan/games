import * as THREE from "three";
import {FAIR} from "../config";
import {Bulbs, Kit} from "./kit";
import {Push, Ride, Turning} from "./ride";

// The swing chairs. Each hangs by its chains from a top that turns, and the
// faster that goes, the further out they fly: how far is the sum for it.

const F = FAIR.chairs;
const WARM = [0xffe2a0, 0xff8f6a, 0x8fe0ff] as const;
const PULL = 9.8;

export class Chairs extends Ride {
  readonly edge = [7.5, 7.5] as const;
  private readonly top = new THREE.Group();
  private readonly turn = new THREE.Group();
  private readonly mine = new THREE.Object3D();
  private readonly seats: THREE.InstancedMesh;
  private readonly pace = new Turning(F.speed);
  private round = 0;
  private out = 0;
  private outing = 0;

  constructor() {
    super(
      {icon: "💺", name: "Ride the swing chairs", hint: "▲ faster · ▼ slower"},
      F.camera,
    );
    const {r, top, chain} = F;
    const base = new Kit();
    base.drum(2.6, 2.9, 1.5, 0x24549c, [0, -1.1, 0], 24);
    base.drum(1, 1.25, top - 0.4, 0xf4ecd8, [0, 0.4, 0], 12);
    for (let n = 0; n < 12; n++) {
      const a = ((n + 0.5) / 12) * Math.PI * 2;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      base.box(
        [0.34, 2.2, 0.05],
        n % 2 ? 0x24549c : 0xe7a52c,
        [s * 1.13, 2.4, c * 1.13],
        [0, a, 0],
      );
      base.box(
        [0.34, 2.2, 0.05],
        n % 2 ? 0xe7a52c : 0xc43238,
        [s * 1.04, 5.4, c * 1.04],
        [0, a, 0],
      );
    }
    this.group.add(base.mesh(), this.top);
    this.top.position.y = top;
    this.top.add(this.turn);

    const k = new Kit();
    k.tent(r + 0.7, 1.5, [0x24549c, 0xf7efdb], [0, 0.35, 0], 28, 0.6);
    k.hoop(r + 0.66, 0.08, 0xe7a52c, [0, 0.33, 0]);
    k.drum(r + 0.3, r - 1.6, 0.5, 0xf7efdb, [0, -0.2, 0], 28);
    k.ball(0.32, 0xe7a52c, [0, 2, 0]);
    for (let n = 0; n < F.chairs; n++) {
      const a = (n / F.chairs) * Math.PI * 2;
      k.pole(
        [Math.cos(a), 0, -Math.sin(a)],
        [Math.cos(a) * r, 0, -Math.sin(a) * r],
        0.06,
        0x3a4654,
      );
    }
    this.turn.add(k.mesh());
    const bulbs = new Bulbs();
    bulbs.round(r + 0.76, 56, WARM, [0, 0.42, 0]);
    bulbs.round(r + 0.1, 36, WARM, [0, -0.1, 0]);
    bulbs.addTo(this.turn);

    // Hung from its chains, which are at 0, and looking along -z.
    const one = new Kit();
    for (const x of [-0.26, 0.26]) {
      for (const z of [-0.17, 0.2]) {
        one.pole([x * 0.8, 0, 0], [x, -chain + 0.45, z], 0.012, 0x9aa3ab, 4);
        one.pole(
          [x, -chain + 0.45, z],
          [x, -chain - 0.02, z],
          0.014,
          0x9aa3ab,
          4,
        );
      }
      one.pole(
        [x, -chain + 0.3, 0.22],
        [x, -chain + 0.3, -0.26],
        0.02,
        0xe7a52c,
        6,
      );
    }
    one.box([0.52, 0.05, 0.46], 0xffffff, [0, -chain - 0.03, 0.02]);
    one.box(
      [0.52, 0.34, 0.05],
      0xffffff,
      [0, -chain + 0.19, 0.26],
      [0.1, 0, 0],
    );
    one.pole(
      [-0.26, -chain + 0.3, -0.26],
      [0.26, -chain + 0.3, -0.26],
      0.02,
      0xe7a52c,
      6,
    );
    this.seats = one.many(F.chairs, 14, -4);
    const shades = [0xe24a3b, 0xf2c230, 0x38a169, 0x3b82d6];
    for (let n = 0; n < F.chairs; n++) {
      this.seats.setColorAt(n, new THREE.Color(shades[n % 4]));
    }
    this.turn.add(this.seats, this.mine);
    this.mine.rotation.order = "YXZ";
    this.mine.add(this.perch);
    this.perch.position.set(0, -chain, 0.04);
    this.move(null, 0);
  }

  protected move(push: Push | null, dt: number): void {
    const {r, chain, tips} = F;
    this.round -= this.pace.step(push, dt);
    const fast = this.pace.now;
    // What pulls it in, and what throws it out.
    const far = r + chain * Math.sin(this.out);
    const force =
      (fast * fast * far * Math.cos(this.out) - PULL * Math.sin(this.out)) /
      chain;
    this.outing += (force - 0.9 * this.outing) * dt;
    this.out += this.outing * dt;
    this.turn.rotation.y = this.round;
    // The whole of the top leans, and which way that is goes round too.
    const lean = tips * THREE.MathUtils.smoothstep(fast, 0.3, 0.9);
    const way = this.round * 0.4;
    this.top.rotation.set(lean * Math.cos(way), 0, lean * Math.sin(way));
    const {mine} = this;
    for (let n = F.chairs - 1; n >= 0; n--) {
      const a = (n / F.chairs) * Math.PI * 2;
      mine.position.set(Math.cos(a) * r, 0, -Math.sin(a) * r);
      // Looking where it is going, which has the outside on their left.
      mine.rotation.set(0, a + Math.PI, -this.out);
      mine.updateMatrix();
      this.seats.setMatrixAt(n, mine.matrix);
    }
    this.seats.instanceMatrix.needsUpdate = true;
    this.seat.hung.angle = 0.25 * Math.sin(this.round * 2.1);
  }

  override step(push: Push | null, dt: number): void {
    super.step(push, dt);
    this.turned = this.faced;
  }
}
