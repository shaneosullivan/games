import * as THREE from "three";
import {CAPE} from "../config";
import {BONES} from "./body";
import {backAt} from "./hang";
import {CLOTHES, Look} from "./look";
import {ball, join, paint, tube} from "./shapes";

// A cape, which is a sheet hung from the back of the collar. It bends from top
// to bottom and not across: each strip of it is a weight on a spring, on its
// way to wherever its own weight and the wind of their going would have it,
// and those lower down get there later. Then it is kept off their back and
// their legs, and up off the ground.

/** What it has to know, all as the chest has it: which way is down, and how
 *  the air goes past them, metres a second. */
export interface Blowing {
  down: THREE.Vector3;
  wind: THREE.Vector3;
  /** What it lies on: how far below the hips, or null if there is nothing; and
   *  how far back there is room for it to go once it is down on that. */
  floor: number | null;
  behind: number;
  /** How far each knee and heel are below the hips, and how far behind. */
  legs: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
}

const ACROSS = 10;
const STRIPS = 12;
/** Where the top of it is, up from the hips and back from the middle. */
const TOP = [0.424, -0.072] as const;
/** As thick as this, so that the lining does not come through. */
const THICK = 0.006;

/** Half as wide as it is, by how far down it: over the shoulders and out. */
function wide(t: number): number {
  const s = THREE.MathUtils.smoothstep(t, 0, 0.16);
  return 0.092 + 0.076 * s + CAPE.flare * t;
}

/** How far forward its edges come, round the neck and over the shoulders. */
const wrap = (t: number): number =>
  0.1 - 0.08 * THREE.MathUtils.smoothstep(t, 0, 0.2);

export class Cape {
  readonly shape = new THREE.BufferGeometry();
  private readonly angles = new Float32Array(STRIPS);
  private readonly going = new Float32Array(STRIPS);
  private readonly at: Float32Array;
  /** How far it hangs over to their left, for each metre down. */
  private side = 0;
  private time = 0;
  private begun = false;

  constructor(
    look: Look,
    private readonly skirt: boolean,
  ) {
    const own = CLOTHES[look.top];
    // Not the colour of what is under it, or it would be lost on it.
    const outer = paint(own === CAPE.colour ? CAPE.other : CAPE.colour);
    const lining = paint(CAPE.lining);
    const each = (ACROSS + 1) * (STRIPS + 1);
    this.at = new Float32Array(each * 2 * 3);
    const colour = new Float32Array(each * 2 * 3);
    const index: Array<number> = [];
    for (let k = 0; k < each * 2; k++) {
      (k < each ? outer : lining).toArray(colour, k * 3);
    }
    for (let j = 0; j < STRIPS; j++) {
      for (let i = 0; i < ACROSS; i++) {
        const a = j * (ACROSS + 1) + i;
        const b = a + ACROSS + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
        const [c, d] = [a + each, b + each];
        index.push(c, d, c + 1, c + 1, d, d + 1);
      }
    }
    const {shape} = this;
    shape.setAttribute("position", new THREE.BufferAttribute(this.at, 3));
    shape.setAttribute("color", new THREE.BufferAttribute(colour, 3));
    shape.setIndex(index);
    this.lay(null, 0, []);
  }

  update(blowing: Blowing, dt: number): void {
    const {down, wind, floor, behind, legs} = blowing;
    const fast = wind.length();
    const push = Math.min(CAPE.most, fast * CAPE.catches);
    const share = fast > 0.01 ? push / fast : 0;
    const x = down.x + wind.x * share;
    const y = down.y + wind.y * share;
    const z = down.z + wind.z * share;
    let to = Math.atan2(-z, -y);
    // Straight up past their head is as good as either way round.
    if (to < -Math.PI / 2) {
      to = CAPE.over;
    }
    to = Math.min(CAPE.over, to);
    const strong = Math.min(1, fast / 9);
    this.time += dt * (2.2 + 11 * strong);
    const flap = CAPE.stirs + CAPE.flaps * strong;
    const steps = Math.max(1, Math.ceil(dt * 60));
    const each = Math.min(dt / steps, 1 / 60);
    for (let k = 0; k < STRIPS; k++) {
      const t = (k + 1) / STRIPS;
      const aim = to + flap * t * Math.sin(this.time - k * 0.75);
      if (!this.begun) {
        this.angles[k] = aim;
        continue;
      }
      const stiff = 150 - 95 * t;
      const drag = 1.3 * Math.sqrt(stiff);
      for (let n = 0; n < steps; n++) {
        this.going[k] +=
          ((aim - this.angles[k]) * stiff - this.going[k] * drag) * each;
        this.angles[k] += this.going[k] * each;
      }
    }
    this.begun = true;
    const lean = THREE.MathUtils.clamp(x, -0.8, 0.8);
    this.side += (lean - this.side) * (1 - Math.exp(-5 * dt));
    this.lay(floor, behind, legs, strong);
  }

  /** How far back they come at so far up from the hips. */
  private clear(y: number, legs: Blowing["legs"]): number {
    if (y > -0.09) {
      return backAt(y) + CAPE.gap;
    }
    let far = 0.12;
    if (this.skirt && y > -0.26) {
      far = 0.13 + 0.42 * Math.min(0.2, -y);
    }
    for (const [knee, heel] of legs) {
      for (const [[ay, az], [by, bz]] of [
        [[0, 0] as const, knee],
        [knee, heel],
      ]) {
        const share = (y - ay) / (by - ay || 1e-3);
        if (share >= 0 && share <= 1) {
          far = Math.max(far, 0.075 - az - (bz - az) * share);
        }
      }
    }
    return Math.min(CAPE.kicked, far) + CAPE.gap;
  }

  /** Puts every corner of it where its strips say. */
  private lay(
    floor: number | null,
    behind: number,
    legs: Blowing["legs"],
    strong = 0,
  ): void {
    const {at, angles} = this;
    const long = CAPE.long / STRIPS;
    const half = at.length / 2;
    let [y, z] = TOP as readonly [number, number] as [number, number];
    let turned = angles[0];
    for (let j = 0; j <= STRIPS; j++) {
      const t = j / STRIPS;
      if (j > 0) {
        const a = angles[j - 1];
        const [py, pz] = [y, z];
        y = py - long * Math.cos(a);
        z = pz - long * Math.sin(a);
        const near = -this.clear(y, legs);
        if (z > near) {
          // Pushed out by them, and so not so far down.
          z = Math.max(near, pz - long);
          const drop = Math.sqrt(Math.max(0, long * long - (z - pz) ** 2));
          y = py - Math.sign(Math.cos(a) || 1) * drop;
        }
        if (floor !== null && y < floor) {
          y = Math.min(py, floor);
          const out = Math.sqrt(Math.max(0, long * long - (y - py) ** 2));
          // Where there is no more room it lies in a heap.
          z = Math.max(Math.min(z, pz - out), Math.min(pz, -behind));
          y += 0.004 * j;
        }
        turned = Math.atan2(pz - z, py - y);
      }
      const [uy, uz] = [Math.sin(turned), -Math.cos(turned)];
      const w = wide(t);
      for (let i = 0; i <= ACROSS; i++) {
        const u = (i / ACROSS) * 2 - 1;
        const fold =
          t *
          (0.014 * Math.cos(u * 9.4) +
            0.016 * strong * Math.sin(u * 4 + this.time * 0.8));
        const n = (j * (ACROSS + 1) + i) * 3;
        const m = n + half;
        // Its edges come round them; and down, where they are on a shoulder.
        const round = wrap(t) * u * u;
        const px = u * w + this.side * t * t * CAPE.long * 0.5;
        const qy = y + uy * (fold - round) - 0.03 * (1 - t) ** 6 * u * u;
        const qz = z + uz * (fold - round);
        at[n] = at[m] = px;
        at[n + 1] = qy;
        at[n + 2] = qz;
        at[m + 1] = qy - uy * THICK;
        at[m + 2] = qz - uz * THICK;
      }
    }
    this.shape.attributes.position.needsUpdate = true;
    this.shape.computeVertexNormals();
  }
}

/** What holds it on: a collar of the same, and a gold clasp at each side. */
export function claspOf(look: Look): THREE.BufferGeometry {
  const own = CLOTHES[look.top];
  const cloth = paint(own === CAPE.colour ? CAPE.other : CAPE.colour);
  const gold = paint(CAPE.lining);
  return join([
    tube(
      [
        {y: 0.452, rx: 0.056, rz: 0.056},
        {y: 0.45, rx: 0.072, rz: 0.071},
        {y: 0.425, z: -0.002, rx: 0.081, rz: 0.08},
        {y: 0.402, z: -0.002, rx: 0.094, rz: 0.083},
        {y: 0.394, rx: 0.07, rz: 0.066},
      ],
      cloth,
      28,
    ),
    ...[-1, 1].map(s =>
      ball(s * 0.042, 0.413, 0.074, [0.019, 0.019, 0.011], gold, 12),
    ),
  ]);
}

/** Where a knee and a heel are, down from the hips and back, as the chest has
 *  it, with it bent forward by `spine`. */
export function legAt(
  thigh: number,
  knee: number,
  spine: number,
): ReadonlyArray<readonly [number, number]> {
  const a = thigh - spine;
  const b = a + knee;
  const ky = -BONES.thigh * Math.cos(a);
  const kz = -BONES.thigh * Math.sin(a);
  const low = BONES.shin + BONES.foot;
  return [
    [ky, kz],
    [ky - low * Math.cos(b), kz - low * Math.sin(b)],
  ];
}
