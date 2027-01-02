import * as THREE from "three";
import {FAIR} from "../config";
import {At, Bulbs, Kit, faces} from "./kit";
import {Push, Ride} from "./ride";

// The helter-skelter: down a slide that winds round the outside of a tower, sat
// on a mat. They are at the top of it as soon as they get on, and at the bottom
// they are off it again.

const F = FAIR.helter;
const ROUND = F.turns * Math.PI * 2;
const WOUND = ROUND * F.r;
const LOW = 0.35;

export class Helter extends Ride {
  readonly edge = [3.9, 3.9] as const;
  private readonly mat: THREE.Mesh;
  private gone = 0;
  private fast = 0;
  private waited = 0;
  private done = 0;
  private readonly here = new THREE.Vector3();
  private readonly next = new THREE.Vector3();
  private readonly aim = new THREE.Matrix4();

  constructor() {
    super(
      {
        icon: "🛝",
        name: "Slide down the helter-skelter",
        hint: "▲ to push off",
      },
      F.camera,
    );
    const {high, wide} = F;
    const k = new Kit();
    const stripes = [0xd8262c, 0xf7efdb];
    const bands = 12;
    const girth = (y: number): number => 2.25 - (y / high) * 0.75;
    for (let n = 0; n < bands; n++) {
      const [y0, y1] = [(n / bands) * high, ((n + 1) / bands) * high];
      k.drum(girth(y1), girth(y0), y1 - y0, stripes[n % 2], [0, y0, 0], 28);
    }
    k.drum(2.3, 2.3, 1.2, 0x24549c, [0, -1.15, 0], 28);
    // A door, windows, and the room at the top.
    k.box([0.95, 1.9, 0.3], 0x24549c, [0, 0.95, 2.12]);
    k.box([1.15, 0.14, 0.36], 0xe9b843, [0, 1.95, 2.12]);
    k.drum(2.35, 1.5, 0.3, 0x24549c, [0, high - 0.3, 0], 28);
    for (let n = 0; n < 10; n++) {
      const a = ((n + 0.5) / 10) * Math.PI * 2;
      const [s, c] = [Math.sin(a) * 2.2, Math.cos(a) * 2.2];
      k.pole([s, high, c], [s, high + 1.9, c], 0.06, 0xf7efdb);
    }
    k.drum(1.1, 1.1, 1.9, 0xf7efdb, [0, high, 0], 16);
    k.hoop(2.2, 0.05, 0xe9b843, [0, high + 0.85, 0]);
    k.tent(2.75, 2.5, stripes, [0, high + 1.85, 0], 16, 0.36);
    k.drum(0.05, 0.05, 1.4, 0xe9b843, [0, high + 4.3, 0], 8);
    const flag: Array<At> = [
      [0, high + 5.65, 0],
      [0, high + 5.05, 0],
      [1, high + 5.35, 0],
    ];
    k.add(faces(flag), 0x1f9a58);
    k.add(faces([...flag].reverse()), 0x1f9a58);

    // The slide: a floor, a side to either side of it, and posts to hold it.
    const steps = 110;
    const long = WOUND + F.runs;
    const at = (n: number, side: number, up: number): At => {
      const s = (n / steps) * long;
      this.along(s, this.here);
      this.along(s + 0.05, this.next)
        .sub(this.here)
        .setY(0)
        .normalize();
      const {x, y, z} = this.here;
      // Out from the tower is on their right, going down.
      return [x - this.next.z * side, y + up, z + this.next.x * side];
    };
    for (let n = 0; n < steps; n++) {
      const strip = (
        side0: number,
        up0: number,
        side1: number,
        up1: number,
        colour: number,
      ): void => {
        const a = at(n, side0, up0);
        const b = at(n, side1, up1);
        const c = at(n + 1, side1, up1);
        const d = at(n + 1, side0, up0);
        k.add(faces([a, b, c, a, c, d]), colour);
        k.add(faces([c, b, a, d, c, a]), colour);
      };
      const shade = n % 2 ? 0xf2c230 : 0xf6cf4e;
      strip(-wide, 0, wide, 0, shade);
      strip(-wide, 0.38, -wide, -0.08, 0x2a6fc0);
      strip(wide, 0.38, wide, -0.08, 0x2a6fc0);
      if (n % 9 === 4 && (n / steps) * long < WOUND) {
        const [x, y, z] = at(n, wide, -0.08);
        k.pole([x, -1, z], [x, y, z], 0.05, 0xf7efdb, 6);
      }
    }
    this.group.add(k.mesh());
    const bulbs = new Bulbs();
    for (let n = 0; n < steps; n += 2) {
      bulbs.one(at(n, wide, 0.44), n % 4 ? 0xffe2a0 : 0xff8a5a, 0.08);
    }
    bulbs.round(2.8, 30, [0xffe2a0, 0xff8a5a], [0, high + 1.92, 0]);
    bulbs.addTo(this.group);
    const mat = new Kit();
    mat.box([0.66, 0.05, 1.15], 0x9a5b2c, [0, 0, -0.22]);
    mat.box([0.66, 0.16, 0.06], 0x9a5b2c, [0, 0.08, -0.8]);
    this.mat = mat.mesh();
    this.mat.visible = false;
    this.mat.position.y = -0.05;
    this.perch.add(this.mat);
  }

  /** So far along the slide, metres. */
  private along(s: number, out: THREE.Vector3): THREE.Vector3 {
    const {high, r} = F;
    const t = Math.min(1, s / WOUND);
    const a = t * ROUND;
    out.set(
      Math.sin(a) * r,
      LOW + (high - LOW) * (1 - t) ** 1.02,
      Math.cos(a) * r,
    );
    const on = s - WOUND;
    if (on > 0) {
      // Straight on, and level with the grass.
      out.x += Math.cos(a) * on;
      out.z -= Math.sin(a) * on;
      out.y -= (LOW - 0.12) * Math.min(1, on / (F.runs * 0.6));
    }
    return out;
  }

  override board(): void {
    this.gone = this.fast = this.waited = this.done = 0;
    this.mat.visible = true;
    this.put();
    super.board();
  }

  override leave(): void {
    this.mat.visible = false;
  }

  protected move(push: Push | null, dt: number): void {
    if (!push) {
      return;
    }
    const {waits, pull, rubs, speed, runs} = F;
    this.waited += dt;
    const off = this.fast > 0 || this.waited > waits || push.along > 0.3;
    if (!off) {
      return;
    }
    const slope = this.gone < WOUND ? pull : -4.5;
    this.fast = THREE.MathUtils.clamp(
      this.fast + (slope - rubs * this.fast) * dt,
      this.gone < WOUND ? speed[0] : 0,
      speed[1],
    );
    this.gone = Math.min(WOUND + runs, this.gone + this.fast * dt);
    if (this.gone >= WOUND + runs || (this.gone > WOUND && this.fast <= 0.3)) {
      this.done += dt;
      this.over = this.done > 0.7;
    }
    this.seat.cheer = THREE.MathUtils.smoothstep(this.fast, 3.5, 5.5);
    this.put();
  }

  private put(): void {
    const {perch, here, next, aim} = this;
    this.along(this.gone, here);
    this.along(this.gone + 0.25, next);
    // Looking along -z.
    aim.lookAt(here, next, THREE.Object3D.DEFAULT_UP);
    perch.quaternion.setFromRotationMatrix(aim);
    // Over to the outside, the faster they go round.
    const bank = this.gone < WOUND ? Math.min(0.32, this.fast * 0.05) : 0;
    perch.rotateZ(bank);
    perch.position.copy(here);
    perch.position.y += 0.08;
  }

  override step(push: Push | null, dt: number): void {
    super.step(push, dt);
    this.turned = this.faced;
  }
}
