import * as THREE from "three";
import {FAIR} from "../config";
import {Bulbs, Kit} from "./kit";
import {Push, Ride, Turning} from "./ride";

// The two where what they sit in spins as well as what that is on: the waltzer,
// whose floor slopes, so that the cars swing round by themselves as they go over
// it; and the teacups.

const W = FAIR.waltzer;
const C = FAIR.cups;
const PARTY = [0xff5a7a, 0xffd23f, 0x5ad1ff, 0x8cff8a] as const;

export class Waltzer extends Ride {
  readonly edge = [W.r + 0.6, W.r + 0.6] as const;
  private readonly turn = new THREE.Group();
  private readonly mine = new THREE.Object3D();
  private readonly cars: THREE.InstancedMesh;
  private readonly pace = new Turning(W.speed);
  private readonly spins = Array.from({length: W.cars}, (_, n) => ({
    at: n * 1.7,
    going: 0,
  }));
  private round = 0;

  constructor() {
    super(
      {
        icon: "🌀",
        name: "Ride the waltzer",
        hint: "◀ ▶ spin · ▲ faster · ▼ slower",
      },
      W.camera,
    );
    const {r, floor} = W;
    const base = new Kit();
    base.drum(r + 0.5, r + 0.5, floor + 0.2, 0x3a1d63, [0, -1.1, 0], 48);
    base.drum(r - 0.1, r - 0.1, floor, 0x1d1230, [0, -0.8, 0], 48);
    // A wall of painted boards round the back of it.
    const bulbs = new Bulbs();
    const boards = 11;
    for (let n = 0; n < boards; n++) {
      const a = Math.PI + ((n - (boards - 1) / 2) / boards) * Math.PI * 0.95;
      const [s, c] = [Math.sin(a) * (r + 1), Math.cos(a) * (r + 1)];
      const colour = PARTY[n % 4];
      base.box([2.35, 2.6, 0.12], 0x3a1d63, [s, 2, c], [0, a, 0]);
      base.add(
        new THREE.CylinderGeometry(1.17, 1.17, 0.12, 24, 1, false, 0, Math.PI),
        colour,
        [s, 3.3, c],
        [Math.PI / 2, 0, -a],
      );
      base.ball(
        0.55,
        colour,
        [s * 0.985, 2.2, c * 0.985],
        [1, 1, 0.15],
        [0, a, 0],
      );
      for (let b = 0; b <= 8; b++) {
        const t = (b / 8) * Math.PI;
        const aside = Math.cos(t) * 1.12;
        bulbs.one(
          [
            s * 0.985 + Math.cos(a) * aside,
            3.3 + Math.sin(t) * 1.1,
            c * 0.985 - Math.sin(a) * aside,
          ],
          0xffe7a8,
          0.08,
        );
      }
    }
    this.group.add(base.mesh());
    bulbs.addTo(this.group);

    const slope = new THREE.Group();
    slope.position.y = floor;
    slope.rotation.z = W.tips;
    slope.add(this.turn);
    this.group.add(slope);
    const k = new Kit();
    k.drum(r, r, 0.12, 0x6a3fa8, [0, -0.12, 0], 48);
    for (let n = 0; n < 16; n++) {
      const a = (n / 16) * Math.PI * 2;
      k.box(
        [0.34, 0.03, r - 1.6],
        n % 2 ? 0xffd23f : 0xff5a7a,
        [(Math.sin(a) * (r + 1.5)) / 2, 0.005, (Math.cos(a) * (r + 1.5)) / 2],
        [0, a, 0],
      );
    }
    k.drum(1.1, 1.5, 0.9, 0xffd23f, [0, 0, 0], 24);
    k.ball(1.05, 0xff5a7a, [0, 0.9, 0], [1, 0.7, 1]);
    const middle = new Bulbs();
    middle.round(r - 0.15, 40, PARTY, [0, 0.05, 0]);
    middle.round(1.12, 14, PARTY, [0, 0.95, 0]);
    this.turn.add(k.mesh());
    middle.addTo(this.turn);

    // A tub with a high back, open to -z.
    const car = new Kit();
    const back = (
      top: number,
      foot: number,
      tall: number,
      colour: number,
      y: number,
      wide: number,
    ): THREE.BufferGeometry | Kit =>
      car.add(
        new THREE.CylinderGeometry(
          top,
          foot,
          tall,
          24,
          1,
          true,
          -wide / 2,
          wide,
        ),
        colour,
        [0, y + tall / 2, 0],
      );
    car.drum(0.98, 1.05, 0.2, 0x2a2233, [0, 0.02, 0], 24);
    back(1.16, 1, 1.15, 0xffffff, 0.2, Math.PI * 1.25);
    back(0.98, 0.86, 1.12, 0xfff2cf, 0.2, -Math.PI * 1.25);
    car.add(
      new THREE.CylinderGeometry(
        0.95,
        0.95,
        0.34,
        24,
        1,
        false,
        -Math.PI / 2,
        Math.PI,
      ),
      0xb01f33,
      [0, 0.37, 0],
    );
    car.add(
      new THREE.TorusGeometry(1.07, 0.06, 6, 24, Math.PI * 1.25),
      0xf3c95a,
      [0, 1.35, 0],
      [Math.PI / 2, 0, Math.PI * -0.125],
    );
    car.pole([-0.95, 0.86, -0.42], [0.95, 0.86, -0.42], 0.035, 0xdfe4e8);
    this.cars = car.many(W.cars, r + 2, 1);
    for (let n = 0; n < W.cars; n++) {
      this.cars.setColorAt(
        n,
        new THREE.Color([0xe0364c, 0x2f9be0, 0xf09a1e, 0x37a85a][n % 4]),
      );
    }
    this.turn.add(this.cars, this.mine);
    this.mine.add(this.perch);
    this.perch.position.set(0, 0.56, 0.4);
    this.move(null, 0);
  }

  protected move(push: Push | null, dt: number): void {
    const went = this.pace.step(push, dt);
    this.round += went;
    this.turned = went;
    this.turn.rotation.y = this.round;
    const {push: hard, slope, drag} = W.spin;
    const fast = this.pace.now;
    for (let n = W.cars - 1; n >= 0; n--) {
      const spin = this.spins[n];
      const a = (n / W.cars) * Math.PI * 2;
      // The heavy side of it swings out, and down the slope.
      const faces = spin.at;
      const down = this.round + a + faces;
      const force =
        slope * fast * Math.sin(down) +
        slope * 0.5 * fast * fast * Math.sin(-faces) +
        (push && n === 0 ? -push.across * hard : 0);
      spin.going += (force - drag * spin.going) * dt;
      spin.at += spin.going * dt;
      const {mine} = this;
      mine.position.set(Math.sin(a) * W.from, 0, Math.cos(a) * W.from);
      mine.rotation.y = a + faces;
      mine.updateMatrix();
      this.cars.setMatrixAt(n, mine.matrix);
    }
    this.cars.instanceMatrix.needsUpdate = true;
  }
}

const CUPS = [0xf7d9df, 0xcfe6f4, 0xfaf0c8] as const;

export class Teacups extends Ride {
  readonly edge = [C.r, C.r] as const;
  private readonly turn = new THREE.Group();
  private readonly saucers: ReadonlyArray<THREE.Group>;
  private readonly cups: THREE.InstancedMesh;
  private readonly mine = new THREE.Object3D();
  private readonly pace = new Turning(C.speed);
  private readonly where = new THREE.Matrix4();
  private round = 0;
  private spin = 0;
  private spinning = 0;

  constructor() {
    super(
      {
        icon: "☕",
        name: "Ride the teacups",
        hint: "◀ ▶ spin your cup · ▲ faster · ▼ slower",
      },
      C.camera,
    );
    const {r, floor, saucer} = C;
    const base = new Kit();
    base.drum(r - 0.3, r - 0.3, floor + 1, 0x2f7d6d, [0, -1.1, 0], 48);
    this.group.add(base.mesh(), this.turn);
    this.turn.position.y = floor;

    const k = new Kit();
    k.drum(r, r, 0.1, 0xe9f5ee, [0, -0.1, 0], 48);
    k.hoop(r, 0.07, 0xe9b843, [0, -0.06, 0]);
    k.hoop(r - 0.5, 0.025, 0x2f7d6d, [0, 0.01, 0]);
    // And the pot, which is for everybody.
    k.drum(0.75, 0.95, 0.3, 0xe9b843, [0, 0, 0], 24);
    k.ball(1.02, 0xf7f9fb, [0, 1.15, 0], [1, 0.88, 1]);
    k.hoop(1.03, 0.05, 0x4a90c8, [0, 1.15, 0]);
    k.drum(0.3, 0.55, 0.22, 0x4a90c8, [0, 1.95, 0], 20);
    k.ball(0.12, 0xe9b843, [0, 2.25, 0]);
    k.pole([0.8, 1, 0], [1.5, 1.75, 0], 0.13, 0xf7f9fb, 10);
    k.add(new THREE.TorusGeometry(0.42, 0.08, 8, 20), 0xf7f9fb, [-1.1, 1.2, 0]);
    this.turn.add(k.mesh());
    const bulbs = new Bulbs();
    bulbs.round(r - 0.1, 42, [0xfff0c0, 0x9ff0d0, 0xffb7c8], [0, 0.05, 0]);
    bulbs.addTo(this.turn);

    const plate = new Kit();
    plate.drum(saucer.r, saucer.r - 0.2, 0.09, 0xffffff, [0, 0, 0], 36);
    plate.hoop(saucer.r - 0.05, 0.05, 0xe48a9b, [0, 0.07, 0]);
    plate.hoop(saucer.r * 0.55, 0.025, 0x4a90c8, [0, 0.085, 0]);
    const first = plate.mesh();
    this.saucers = [0, 1, 2].map(n => {
      const group = new THREE.Group();
      const a = (n / 3) * Math.PI * 2;
      group.position.set(
        Math.sin(a) * saucer.from,
        0.02,
        Math.cos(a) * saucer.from,
      );
      group.add(n ? first.clone() : first);
      this.turn.add(group);
      return group;
    });

    const cup = new Kit();
    cup.drum(0.6, 0.75, 0.1, 0xffffff, [0, 0.1, 0], 24);
    for (const [top, foot, colour] of [
      [1.05, 0.72, 0xffffff],
      [0.97, 0.66, 0xfdf6ec],
    ] as const) {
      const side = new THREE.CylinderGeometry(top, foot, 0.85, 28, 1, true);
      if (colour !== 0xffffff) {
        side.index!.array.reverse();
        side.scale(1, 1, 1);
        side.computeVertexNormals();
      }
      cup.add(side, colour, [0, 0.62, 0]);
    }
    cup.hoop(1.01, 0.05, 0xf3c95a, [0, 1.05, 0]);
    cup.hoop(0.93, 0.03, 0x6a9ac0, [0, 0.8, 0]);
    cup.add(
      new THREE.TorusGeometry(0.3, 0.06, 8, 18),
      0xffffff,
      [1.15, 0.65, 0],
    );
    cup.add(
      new THREE.CylinderGeometry(
        0.85,
        0.75,
        0.3,
        24,
        1,
        false,
        -Math.PI / 2,
        Math.PI,
      ),
      0xd98a9a,
      [0, 0.38, 0],
    );
    // The wheel in the middle, which is what spins it.
    cup.drum(0.05, 0.05, 0.55, 0xe9b843, [0, 0.2, 0], 8);
    cup.drum(0.3, 0.3, 0.05, 0xe9b843, [0, 0.75, 0], 20);
    this.cups = cup.many(9, r + 1, 1);
    for (let n = 0; n < 9; n++) {
      this.cups.setColorAt(n, new THREE.Color(CUPS[n % 3]));
    }
    this.turn.add(this.cups);
    this.saucers[0].add(this.mine);
    this.mine.add(this.perch);
    this.perch.position.set(0, 0.55, 0.42);
    this.move(null, 0);
  }

  protected move(push: Push | null, dt: number): void {
    const went = this.pace.step(push, dt);
    const {saucer, from, spin} = C;
    this.round += went;
    const plate = (this.round * saucer.speed) / C.speed.starts;
    this.turned = went;
    this.turn.rotation.y = this.round;
    this.spinning +=
      ((push ? -push.across * spin.push : 0.5) - spin.drag * this.spinning) *
      dt;
    this.spin += this.spinning * dt;
    const {mine, where} = this;
    for (let n = 8; n >= 0; n--) {
      const group = this.saucers[n % 3];
      group.rotation.y = plate;
      group.updateMatrix();
      const a = (Math.floor(n / 3) / 3) * Math.PI * 2;
      mine.position.set(Math.sin(a) * from, 0.06, Math.cos(a) * from);
      mine.rotation.y = a + (n ? plate * (1.3 + n * 0.13) : this.spin);
      mine.updateMatrix();
      this.cups.setMatrixAt(
        n,
        where.multiplyMatrices(group.matrix, mine.matrix),
      );
    }
    this.cups.instanceMatrix.needsUpdate = true;
  }
}
