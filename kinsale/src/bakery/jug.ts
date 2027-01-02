import * as THREE from "three";
import {BAKERY} from "../config";

// What the batter is poured out of. It is kept by the lip of it, which is where the
// batter comes from: that way it tips about the lip, and what is pouring does not
// move about while it does.

const J = BAKERY.jug;
const WIDE = 0.041;
const TALL = 0.112;
/** How far out the lip is from the middle, and how high up. */
const LIP = [WIDE + 0.021, TALL + 0.005] as const;

/** From the foot of it up the outside, over the rim, and down the inside. */
const SHAPE: ReadonlyArray<readonly [number, number]> = [
  [0, 0.002],
  [0.03, 0.002],
  [0.034, 0.005],
  [0.045, 0.028],
  [0.046, 0.045],
  [0.039, 0.078],
  [0.036, 0.094],
  [WIDE, TALL],
  [WIDE - 0.0025, TALL + 0.001],
  [0.0325, 0.094],
  [0.035, 0.078],
  [0.042, 0.045],
  [0.03, 0.009],
  [0, 0.008],
];

function body(colour: number): THREE.Mesh {
  const line = new THREE.SplineCurve(
    SHAPE.map(([r, y]) => new THREE.Vector2(r, y)),
  )
    .getPoints(70)
    .map(p => new THREE.Vector2(Math.max(1e-4, p.x), p.y));
  const shape = new THREE.LatheGeometry(line, 64);
  const at = shape.getAttribute("position");
  for (let k = 0; k < at.count; k++) {
    const [x, y, z] = [at.getX(k), at.getY(k), at.getZ(k)];
    const r = Math.hypot(x, z);
    // Drawn out into a lip, at the top of the one side.
    const near = Math.max(0, -x / (r || 1)) ** 9;
    const high = THREE.MathUtils.smoothstep(y, TALL * 0.66, TALL);
    const out = near * high;
    at.setXYZ(k, x - out * 0.021, y + out * 0.004, z * (1 - out * 0.35));
  }
  shape.computeVertexNormals();
  return new THREE.Mesh(
    shape,
    new THREE.MeshPhysicalMaterial({
      color: colour,
      roughness: 0.22,
      clearcoat: 0.6,
      side: THREE.DoubleSide,
    }),
  );
}

export class Jug {
  readonly group = new THREE.Group();
  /** Whether it is tipped far enough for any to come out. */
  pours = false;
  private readonly batter: THREE.Mesh;
  private readonly at = new THREE.Vector3(...J.stands);
  private tip = 0;

  constructor(batter: number) {
    const jug = new THREE.Group();
    jug.position.set(LIP[0], -LIP[1], 0);
    const arm = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          [
            [0.036, 0.098],
            [0.062, 0.1],
            [0.076, 0.078],
            [0.068, 0.046],
            [0.044, 0.032],
          ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
        ),
        36,
        0.0056,
        12,
      ),
    );
    const clay = body(J.colour);
    arm.material = clay.material;
    this.batter = new THREE.Mesh(
      new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({color: batter, roughness: 0.3}),
    );
    jug.add(clay, arm, this.batter);
    for (const one of [clay, arm]) {
      one.castShadow = one.receiveShadow = true;
    }
    this.group.add(jug);
    this.group.position.copy(this.at);
  }

  /** `near` is held ready by the pan, and `tipped` is over the middle of it. `full`
   *  is from 1 down to 0. */
  step(dt: number, near: boolean, tipped: boolean, full: number): void {
    const to = near ? (tipped ? J.pours : J.waits) : J.stands;
    const {at, group, batter} = this;
    const soon = 1 - Math.exp(-(near ? 13 : 6) * dt);
    at.x += (to[0] - at.x) * soon;
    at.z += (to[2] - at.z) * soon;
    at.y += (to[1] - at.y) * soon;
    const tips = tipped ? J.tips : 0;
    this.tip += (tips - this.tip) * (1 - Math.exp(-J.quick * dt));
    this.pours = tipped && this.tip > J.tips * 0.72;
    // Up and over whatever is in the way, as it goes from one to the other.
    const far = near ? 0 : Math.hypot(to[0] - at.x, to[2] - at.z);
    group.position.set(at.x, at.y + Math.min(0.06, far * 0.35), at.z);
    group.rotation.z = this.tip;
    batter.position.y = 0.03 + 0.056 * full;
    batter.scale.setScalar(full > 0.5 ? 0.0355 : 0.0405);
    // It lies level, for as far as there is room for it to.
    batter.rotation.z = -Math.min(0.3, this.tip);
  }
}
