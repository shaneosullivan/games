import * as THREE from "three";
import {FAIR} from "../config";
import {Bulbs, Kit} from "./kit";
import {Push, Ride, Turning} from "./ride";

// The merry-go-round: two rows of wooden horses, each up as the next is down,
// under a striped roof. It goes round the way that they do here, which is
// clockwise from above.

const F = FAIR.carousel;
const GOLD = 0xe9b843;
const WARM = [0xffd88a, 0xffb45a, 0xfff0cc] as const;

interface Coat {
  body: number;
  mane: number;
  saddle: number;
}

const COATS: ReadonlyArray<Coat> = [
  {body: 0xf7f1e4, mane: 0xe9b843, saddle: 0xc9242c},
  {body: 0x8a5230, mane: 0x2a1a12, saddle: 0x1f6fc4},
  {body: 0x2b2a30, mane: 0xd9dde0, saddle: 0x1f9a58},
];

/** One of them, looking along -z, with its saddle at 0. */
function horse({body, mane, saddle}: Coat): Kit {
  const k = new Kit();
  k.ball(0.27, body, [0, -0.25, 0.02], [0.85, 0.95, 1.95]);
  k.ball(0.25, body, [0, -0.22, -0.38], [0.85, 1, 0.9]);
  k.ball(0.26, body, [0, -0.2, 0.42], [0.9, 1, 0.9]);
  k.ball(0.17, body, [0, 0.12, -0.62], [0.72, 2.1, 1], [-0.5, 0, 0]);
  k.ball(0.14, body, [0, 0.42, -0.86], [0.72, 0.85, 1.75], [0.5, 0, 0]);
  k.ball(0.08, 0xd9a58f, [0, 0.32, -1.06], [0.9, 0.8, 0.8]);
  for (const s of [-1, 1]) {
    k.add(new THREE.ConeGeometry(0.045, 0.14, 6), body, [s * 0.07, 0.6, -0.74]);
    k.ball(0.022, 0x111111, [s * 0.1, 0.46, -0.9]);
    // Galloping: the front ones tucked up and the back ones out behind.
    k.pole([s * 0.13, -0.36, -0.42], [s * 0.13, -0.5, -0.78], 0.07, body);
    k.pole([s * 0.13, -0.5, -0.78], [s * 0.13, -0.82, -0.62], 0.045, body);
    k.pole([s * 0.14, -0.34, 0.48], [s * 0.14, -0.6, 0.62], 0.085, body);
    k.pole([s * 0.14, -0.6, 0.62], [s * 0.14, -0.86, 0.9], 0.045, body);
    k.ball(0.06, GOLD, [s * 0.13, -0.84, -0.6]);
    k.ball(0.06, GOLD, [s * 0.14, -0.88, 0.92]);
    // Something for their feet.
    k.pole([s * 0.25, -0.05, -0.02], [s * 0.27, -0.42, -0.06], 0.014, GOLD, 5);
  }
  for (let n = 0; n < 5; n++) {
    k.ball(0.085, mane, [0, 0.52 - n * 0.14, -0.66 + n * 0.055], [0.5, 1, 1]);
  }
  k.ball(0.09, mane, [0, -0.28, 0.76], [0.8, 2.6, 1], [0.55, 0, 0]);
  k.ball(0.26, saddle, [0, -0.13, 0.03], [0.98, 0.62, 1.05]);
  k.ball(0.12, saddle, [0, 0.03, 0.24], [1.3, 0.7, 0.5]);
  k.add(
    new THREE.TorusGeometry(0.255, 0.022, 5, 20),
    GOLD,
    [0, -0.22, -0.3],
    [0, 0, 0],
    [0.9, 1, 1],
  );
  k.pole([0, -0.42, -0.24], [0, 3.1, -0.24], 0.028, GOLD);
  return k;
}

export class Carousel extends Ride {
  readonly edge = [F.r, F.r] as const;
  private readonly turn = new THREE.Group();
  private readonly mine = new THREE.Object3D();
  private readonly herds: ReadonlyArray<THREE.InstancedMesh>;
  private readonly all: ReadonlyArray<{a: number; r: number; beat: number}>;
  private readonly pace = new Turning(F.speed);
  private round = 0;
  private time = 0;

  constructor() {
    super(
      {
        icon: "🎠",
        name: "Ride the merry-go-round",
        hint: "▲ faster · ▼ slower",
      },
      F.camera,
    );
    const {r, floor, roof} = F;
    const base = new Kit();
    base.drum(r - 0.25, r - 0.25, floor + 1, 0x7a2030, [0, -1.1, 0], 48);
    this.group.add(base.mesh(), this.turn);

    const k = new Kit();
    k.drum(r, r, 0.1, 0xb98a55, [0, floor - 0.1, 0], 48);
    k.hoop(r, 0.07, GOLD, [0, floor - 0.06, 0]);
    k.drum(1.3, 1.3, roof - floor + 0.4, 0xf6ead2, [0, floor, 0], 12);
    for (let n = 0; n < 12; n++) {
      const a = ((n + 0.5) / 12) * Math.PI * 2;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      k.box(
        [0.5, 1.5, 0.05],
        n % 2 ? 0x9fc9dd : 0xe2a0a4,
        [s * 1.28, 2, c * 1.28],
        [0, a, 0],
      );
      k.ball(0.08, GOLD, [s * 1.3, 3.1, c * 1.3]);
    }
    k.tent(r + 0.45, 1.9, [0xc9242c, 0xfbf3df], [0, roof, 0], 24, 0.42);
    k.hoop(r + 0.4, 0.07, GOLD, [0, roof - 0.02, 0]);
    k.drum(0.05, 0.05, 0.9, GOLD, [0, roof + 1.85, 0], 8);
    k.ball(0.2, GOLD, [0, roof + 2.75, 0]);
    this.turn.add(k.mesh());
    const bulbs = new Bulbs();
    bulbs.round(r + 0.5, 48, WARM, [0, roof + 0.06, 0]);
    bulbs.round(1.38, 16, WARM, [0, roof - 0.35, 0]);
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * Math.PI * 2;
      for (let d = 1; d < 5; d++) {
        const far = (r + 0.4) * (1 - d / 5);
        bulbs.one(
          [Math.sin(a) * far, roof + (1.9 * d) / 5 + 0.06, Math.cos(a) * far],
          WARM[d % 3],
        );
      }
    }
    bulbs.addTo(this.turn);

    this.all = F.rows.flatMap(({r: far, horses}, row) =>
      Array.from({length: horses}, (_, n) => ({
        a: ((n + row * 0.5) / horses) * Math.PI * 2,
        r: far,
        beat: n * Math.PI + row,
      })),
    );
    this.herds = COATS.map((coat, n) => {
      const count = this.all.filter((_, at) => at % 3 === n).length;
      const mesh = horse(coat).many(count, r + 1, 2);
      this.turn.add(mesh);
      return mesh;
    });
    this.turn.add(this.mine);
    this.mine.add(this.perch);
    this.mount = {
      seat: new THREE.Vector3(),
      yaw: 0,
      tip: 0,
      speed: 2,
    };
    this.move(null, 0);
  }

  protected move(push: Push | null, dt: number): void {
    const went = this.pace.step(push, dt);
    this.round -= went;
    this.time += went * 3.2;
    this.turn.rotation.y = this.round;
    const {mine, herds} = this;
    // The first of them is the one that is ridden, and so is done last.
    for (let n = this.all.length - 1; n >= 0; n--) {
      const {a, r, beat} = this.all[n];
      mine.position.set(
        Math.cos(a) * r,
        F.floor + 1.28 + F.rises * Math.sin(this.time * F.bobs * 0.5 + beat),
        -Math.sin(a) * r,
      );
      // Along the way that it goes round.
      mine.rotation.y = a + Math.PI;
      mine.updateMatrix();
      herds[n % 3].setMatrixAt(Math.floor(n / 3), mine.matrix);
    }
    herds.forEach(herd => (herd.instanceMatrix.needsUpdate = true));
  }

  override step(push: Push | null, dt: number): void {
    super.step(push, dt);
    this.turned = this.faced;
  }
}
