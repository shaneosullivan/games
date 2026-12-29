import * as THREE from "three";
import {GULLS} from "../config";
import type {Doing} from "../person/person";
import {dress} from "../render/lit";

// Seagulls. They stand about in little crowds on roofs and piers, wherever you
// happen to be; go up shouting when you come down among them; and if you go up
// too, some of them come along with you for a while.
//
// They are one shape drawn many times. Each is in the air or on its feet by as
// much as it is told, and the graphics card beats its wings.

const WHITE = 0xf4f4f0;
const GREY = 0xa3abb3;
const BLACK = 0x24272b;
const YELLOW = 0xe3b13a;
const PINK = 0xcf9a8c;

/** What sort of bird it is. */
export interface Look {
  body: number;
  /** The arm of the wing and the hand of it. */
  wing: number;
  tip: number;
  beak: number;
  leg: number;
  /** The body: rings along it from the tail to the crown of the head. For each,
   *  z and radius of it flying, its height, then z and height of it stood, and
   *  how far over it is leant, which a neck that goes straight up needs. */
  rings: ReadonlyArray<
    readonly [number, number, number, number, number, number?]
  >;
  /** Where the beak begins, z and height, flying and stood; and its length. */
  face: readonly [number, number, number, number];
  beakLong: number;
  /** From the middle of it down to the soles of its feet, stood. */
  tall: number;
}

/** Stood, it is tipped up, with the head over the feet. */
export const GULL: Look = {
  body: WHITE,
  wing: GREY,
  tip: BLACK,
  beak: YELLOW,
  leg: PINK,
  rings: [
    [0.2, 0.02, 0.0, 0.17, -0.02],
    [0.13, 0.045, 0.0, 0.11, 0.0],
    [0.02, 0.072, -0.005, 0.02, 0.025],
    [-0.08, 0.07, -0.004, -0.06, 0.055],
    [-0.15, 0.047, 0.008, -0.095, 0.115],
    [-0.19, 0.044, 0.016, -0.115, 0.16],
    [-0.225, 0.034, 0.014, -0.145, 0.165],
    [-0.24, 0.012, 0.008, -0.16, 0.16],
  ],
  face: [-0.23, 0.012, -0.152, 0.163],
  beakLong: 0.075,
  tall: 0.165,
};

/** A heron's shape, which is an egret's: a long neck held up in a crook, long
 *  legs, and in the air the neck drawn in. */
const heron = (
  body: number,
  wing: number,
  tip: number,
  beak: number,
  leg: number,
): Look => ({
  body,
  wing,
  tip,
  beak,
  leg,
  rings: [
    [0.24, 0.015, -0.01, 0.17, -0.07],
    [0.15, 0.045, -0.005, 0.1, -0.03],
    [0.02, 0.062, -0.005, 0.01, 0.02],
    [-0.08, 0.055, -0.004, -0.06, 0.07, 0.5],
    [-0.13, 0.032, -0.01, -0.09, 0.12, 1.1],
    [-0.16, 0.022, 0.0, -0.075, 0.18, 1.5],
    [-0.17, 0.019, 0.02, -0.07, 0.24, 1.5],
    [-0.19, 0.022, 0.026, -0.09, 0.285, 0.7],
    [-0.215, 0.024, 0.025, -0.118, 0.295],
    [-0.24, 0.008, 0.02, -0.145, 0.288],
  ],
  face: [-0.232, 0.024, -0.137, 0.292],
  beakLong: 0.1,
  tall: 0.34,
});

export const EGRET = heron(0xf7f7f3, 0xf4f4f0, 0xf0f0ec, 0x26272a, 0x26272a);
export const HERON = heron(0xc3c8cc, 0x8f989f, 0x3b4046, 0xcf9a45, 0x7a6f52);
/** The brown waders that feed along the mud in a flock. */
export const GODWIT: Look = {
  ...GULL,
  body: 0x9d8a70,
  wing: 0x6f5f4c,
  tip: 0x3b332b,
  beak: 0x4a3c34,
  leg: 0x3a3632,
  beakLong: 0.17,
  tall: 0.27,
};

/** Points of a bird with its wings out, facing -z and a metre across, and where
 *  the same points are when it is stood with them folded. */
function shape(look: Look): THREE.BufferGeometry {
  const flying: Array<number> = [];
  const stood: Array<number> = [];
  const wing: Array<number> = [];
  const shade: Array<number> = [];
  const color = new THREE.Color();
  type P = readonly [number, number, number];
  /** `out` is how far along a wing each corner is, 0 for none of it. */
  const tri = (
    f: readonly [P, P, P],
    s: readonly [P, P, P],
    out: readonly [number, number, number],
    paint: number,
  ): void => {
    color.set(paint);
    for (let k = 0; k < 3; k++) {
      flying.push(...f[k]);
      stood.push(...s[k]);
      wing.push(out[k]);
      shade.push(color.r, color.g, color.b);
    }
  };

  const {rings} = look;
  const round = 8;
  const on = (ring: (typeof rings)[number], k: number, up: boolean): P => {
    const a = (k / round) * Math.PI * 2;
    const [zf, r, yf, zs, ys, lean = 0] = ring;
    const high = Math.sin(a) * r * 0.92;
    return [
      Math.cos(a) * r,
      up ? ys + high * Math.cos(lean) : yf + high,
      up ? zs + high * Math.sin(lean) : zf,
    ];
  };
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let k = 0; k < round; k++) {
      const [a, b] = [rings[i], rings[i + 1]];
      const quad = (up: boolean): [P, P, P, P] => [
        on(a, k, up),
        on(a, k + 1, up),
        on(b, k + 1, up),
        on(b, k, up),
      ];
      const f = quad(false);
      const s = quad(true);
      tri([f[0], f[2], f[1]], [s[0], s[2], s[1]], [0, 0, 0], look.body);
      tri([f[0], f[3], f[2]], [s[0], s[3], s[2]], [0, 0, 0], look.body);
    }
  }
  // Beak and eyes.
  const beak = (z: number, y: number): Array<[P, P, P]> => [
    [
      [-0.013, y, z],
      [0.013, y, z],
      [0, y - 0.012, z - look.beakLong],
    ],
    [
      [0.013, y, z],
      [0, y - 0.022, z + 0.005],
      [0, y - 0.012, z - look.beakLong],
    ],
    [
      [0, y - 0.022, z + 0.005],
      [-0.013, y, z],
      [0, y - 0.012, z - look.beakLong],
    ],
  ];
  const [zf, yf, zs, ys] = look.face;
  const [up, down] = [beak(zf, yf), beak(zs, ys)];
  up.forEach((f, k) => tri(f, down[k], [0, 0, 0], look.beak));
  for (const s of [-1, 1]) {
    // On the side of the head, which is the last ring but one.
    const out = rings[rings.length - 2][1] / 0.034;
    const eye = (z: number, y: number): [P, P, P] => [
      [s * 0.037 * out, y + 0.007, z],
      [s * 0.036 * out, y - 0.005, z - 0.008],
      [s * 0.04 * out, y - 0.005, z + 0.008],
    ];
    tri(
      eye(zf + 0.023, yf + 0.014),
      eye(zs + 0.024, ys + 0.013),
      [0, 0, 0],
      BLACK,
    );
    // The tail, a fan.
    tri(
      [
        [0, 0.005, 0.15],
        [s * 0.075, 0.004, 0.29],
        [0, 0.004, 0.3],
      ],
      [
        [0, 0.01, 0.12],
        [s * 0.03, -0.03, 0.235],
        [0, -0.03, 0.24],
      ],
      [0, 0, 0],
      look.body,
    );
    // Legs: tucked away to nothing in the air.
    const leg: P = [s * 0.025, -0.03, 0.02];
    tri(
      [leg, leg, leg],
      [
        [s * 0.02, -0.04, 0.012],
        [s * 0.034, -0.04, 0.012],
        [s * 0.027, -look.tall, 0.0],
      ],
      [0, 0, 0],
      look.leg,
    );
    tri(
      [leg, leg, leg],
      [
        [s * 0.027, 0.01 - look.tall, 0.01],
        [s * 0.05, -look.tall, -0.045],
        [s * 0.005, -look.tall, -0.045],
      ],
      [0, 0, 0],
      look.leg,
    );
    // A wing: x out from the body, front edge, back edge, along its bones;
    // and stood, folded back along the side.
    const spans: Array<[number, number, number, P, P]> = [
      [0.04, -0.1, 0.07, [0.066, 0.075, -0.055], [0.074, 0.0, -0.02]],
      [0.15, -0.135, 0.055, [0.076, 0.06, 0.0], [0.078, -0.012, 0.04]],
      [0.27, -0.125, 0.045, [0.066, 0.045, 0.07], [0.068, -0.012, 0.1]],
      [0.39, -0.075, 0.05, [0.045, 0.022, 0.15], [0.05, -0.01, 0.16]],
      [0.46, -0.03, 0.06, [0.025, 0.006, 0.21], [0.03, -0.014, 0.21]],
      [0.5, 0.045, 0.06, [0.012, -0.008, 0.265], [0.016, -0.018, 0.255]],
    ];
    for (let i = 0; i + 1 < spans.length; i++) {
      const [x0, f0, b0, sf0, sb0] = spans[i];
      const [x1, f1, b1, sf1, sb1] = spans[i + 1];
      const paint = i >= 3 ? look.tip : look.wing;
      const side = (p: P): P => [p[0] * s, p[1], p[2]];
      const lift = 0.02;
      const quad: Array<[P, P, number]> = [
        [side([x0, lift, f0]), side(sf0), x0 * 2],
        [side([x1, lift, f1]), side(sf1), x1 * 2],
        [side([x1, lift, b1]), side(sb1), x1 * 2],
        [side([x0, lift, b0]), side(sb0), x0 * 2],
      ];
      for (const [a, b, c] of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        tri(
          [quad[a][0], quad[b][0], quad[c][0]],
          [quad[a][1], quad[b][1], quad[c][1]],
          [quad[a][2] * s, quad[b][2] * s, quad[c][2] * s],
          paint,
        );
      }
    }
  }
  const g = new THREE.BufferGeometry();
  const set = (name: string, data: Array<number>, n: number): void => {
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), n));
  };
  set("position", flying, 3);
  set("stood", stood, 3);
  set("wing", wing, 1);
  set("shade", shade, 3);
  g.computeVertexNormals();
  return g;
}

/** How they go about: GULLS, or the like for some other bird. */
export type Ways = Omit<typeof GULLS, "stay"> & {
  stay: readonly [number, number];
};

type State = "stood" | "up" | "along" | "round" | "down";

interface Gull {
  state: State;
  at: THREE.Vector3;
  go: THREE.Vector3;
  yaw: number;
  /** How far through a beat it is, and how hard it is beating them. */
  beat: number;
  effort: number;
  /** How far its wings are folded. */
  fold: number;
  /** Seconds left of whatever it is doing. */
  left: number;
  /** Where it stands, or is on its way to. */
  perch: THREE.Vector3;
  /** Its own place beside somebody, or its own way round. */
  slot: THREE.Vector3;
  size: number;
  odd: number;
}

const some = (from: number, to: number): number =>
  from + Math.random() * (to - from);

export class Gulls {
  readonly mesh: THREE.InstancedMesh;
  /** Told when some of them go up. */
  onCry: () => void = () => {};
  private readonly crowds: Array<Array<Gull>> = [];
  private readonly how: THREE.InstancedBufferAttribute;
  private time = 0;
  /** Which crowd is next to be asked whether it is too far away. */
  private turn = 0;
  private along = 0;

  /** `perch` is the height of something to stand on well clear of the ground,
   *  or null if there is nothing. */
  constructor(
    private readonly perch: (x: number, z: number) => number | null,
    private readonly ways: Ways = GULLS,
    private readonly kind: Look = GULL,
  ) {
    const count = this.ways.groups * this.ways.each;
    const g = shape(this.kind);
    // How far folded, how far through a beat, and how hard.
    this.how = new THREE.InstancedBufferAttribute(
      new Float32Array(count * 3),
      3,
    );
    this.how.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("how", this.how);
    const material = dress(
      new THREE.MeshStandardMaterial({roughness: 0.75, side: THREE.DoubleSide}),
      {
        vertexPars: /* glsl */ `
          attribute vec3 stood, shade, how;
          attribute float wing;
          varying vec3 vShade;`,
        vertex: /* glsl */ `
          vShade = shade;
          {
            // The hand of the wing is a little behind the arm of it.
            float out1 = abs(wing);
            float lift = how.z * sin(how.y - out1 * 0.9) + 0.1;
            transformed.y += lift * (out1 * 0.34 + out1 * out1 * 0.12) + (1.0 - how.z) * 0.05 * out1;
            transformed.x *= 1.0 - 0.2 * out1 * lift * lift;
            transformed = mix(transformed, stood, how.x);
          }`,
        fragmentPars: "varying vec3 vShade;",
        colour: "diffuseColor.rgb = vShade;",
      },
    );
    this.mesh = new THREE.InstancedMesh(g, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let c = 0; c < this.ways.groups; c++) {
      this.crowds.push(
        Array.from({length: this.ways.each}, () => ({
          state: "stood" as State,
          at: new THREE.Vector3(1e5, 0, 0),
          go: new THREE.Vector3(),
          yaw: some(0, 6.28),
          beat: some(0, 6.28),
          effort: 0,
          fold: 1,
          left: 0,
          perch: new THREE.Vector3(1e5, 0, 0),
          slot: new THREE.Vector3(),
          size: this.ways.span * some(0.88, 1.1),
          odd: Math.random(),
        })),
      );
    }
  }

  /** Somewhere for a crowd between so near and so far, the highest of a few
   *  that were looked at. */
  private look(
    x: number,
    z: number,
    near: number,
    far: number,
  ): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    for (let k = 0; k < 7; k++) {
      const a = some(0, Math.PI * 2);
      const r = some(near, far);
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      const y = this.perch(px, pz);
      if (y !== null && (!best || y > best.y)) {
        best = new THREE.Vector3(px, y, pz);
      }
    }
    return best;
  }

  /** Beside the others, on whatever is there. */
  private stand(gull: Gull, by: THREE.Vector3): void {
    for (let k = 0; k < 5; k++) {
      const x = by.x + some(-2.4, 2.4);
      const z = by.z + some(-2.4, 2.4);
      const y = this.perch(x, z);
      if (y !== null && Math.abs(y - by.y) < 1.5) {
        gull.perch.set(x, y, z);
        return;
      }
    }
    gull.perch.copy(by);
  }

  /** Something has happened there: everybody up who is that near. */
  scare(at: THREE.Vector3, reach: number): void {
    let any = false;
    for (const crowd of this.crowds) {
      if (
        crowd.some(
          g =>
            g.state === "stood" && g.at.distanceToSquared(at) < reach * reach,
        )
      ) {
        for (const g of crowd) {
          if (g.state === "stood") {
            this.flush(g, at);
            any = true;
          }
        }
      }
    }
    if (any) {
      this.onCry();
    }
  }

  private flush(g: Gull, from: THREE.Vector3): void {
    g.state = "up";
    g.left = some(0.9, 1.7);
    g.go.subVectors(g.at, from).setY(0);
    if (g.go.lengthSq() < 0.01) {
      g.go.set(some(-1, 1), 0, some(-1, 1));
    }
    g.go.normalize().multiplyScalar(some(4, 8));
    g.go.x += some(-3, 3);
    g.go.z += some(-3, 3);
    g.go.y = some(4, 7);
  }

  update(
    doing: Doing,
    eyes: THREE.Vector3,
    touched: boolean,
    dt: number,
  ): void {
    this.time += dt;
    this.move(eyes);
    this.scare(eyes, touched ? this.ways.landing : this.ways.shy);
    const flying = doing.way === "air" && doing.dive < 0.3;
    const pace = doing.velocity.length();
    this.along = 0;
    for (const crowd of this.crowds) {
      for (const g of crowd) {
        if (g.state === "along") {
          this.along++;
        }
      }
    }
    let n = 0;
    for (const crowd of this.crowds) {
      for (const g of crowd) {
        this.step(
          g,
          crowd,
          doing,
          eyes,
          flying && pace < this.ways.fastest,
          dt,
        );
        this.put(n++, g, doing);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.how.needsUpdate = true;
  }

  /** A crowd that is out of sight behind is wanted again up ahead. One is
   *  asked about at a time. */
  private move(eyes: THREE.Vector3): void {
    this.turn = (this.turn + 1) % this.crowds.length;
    const crowd = this.crowds[this.turn];
    const first = crowd[0];
    if (
      crowd.some(g => g.state !== "stood") ||
      first.at.distanceToSquared(eyes) < this.ways.lost * this.ways.lost
    ) {
      return;
    }
    const spot = this.look(eyes.x, eyes.z, this.ways.near, this.ways.far);
    if (!spot || spot.distanceTo(eyes) > this.ways.lost * 0.9) {
      return;
    }
    for (const g of crowd) {
      this.stand(g, spot);
      g.at.copy(g.perch);
      g.at.y += this.kind.tall * g.size;
      g.go.set(0, 0, 0);
      g.fold = 1;
      // All much the same way, which is into the wind.
      g.yaw = 2.2 + some(-0.7, 0.7);
    }
  }

  private step(
    g: Gull,
    crowd: ReadonlyArray<Gull>,
    doing: Doing,
    eyes: THREE.Vector3,
    company: boolean,
    dt: number,
  ): void {
    g.left -= dt;
    if (g.state === "stood") {
      g.fold += (1 - g.fold) * (1 - Math.exp(-9 * dt));
      g.effort = 0;
      return;
    }
    g.fold *= Math.exp(-12 * dt);
    const want = new THREE.Vector3();
    let quick = 2.2;
    if (g.state === "up") {
      want.copy(g.go);
      want.y = 5.5;
      if (g.left < 0) {
        this.choose(g, eyes, company);
      }
    } else if (g.state === "along") {
      // Its own place beside them, and never quite still in it.
      const s = doing.size;
      const sin = Math.sin(doing.yaw);
      const cos = Math.cos(doing.yaw);
      const t = this.time * 0.8 + g.odd * 40;
      const side = (g.slot.x + 0.5 * Math.sin(t)) * s;
      const ahead = (g.slot.z + 0.6 * Math.sin(t * 0.7 + 1)) * s;
      want.set(
        eyes.x + cos * side - sin * ahead,
        eyes.y + (g.slot.y + 0.3 * Math.sin(t * 1.3)) * s,
        eyes.z - sin * side - cos * ahead,
      );
      want.sub(g.at).multiplyScalar(1.7);
      const pace = doing.velocity.length();
      want.clampLength(0, 9 + 9 * s + pace * 0.4).add(doing.velocity);
      quick = 5;
      if (!company || g.left < 0) {
        g.state = "round";
        g.left = some(4, 9);
      }
    } else if (g.state === "round") {
      // Round and round over whoever it was that disturbed them.
      const a = this.time * 0.75 + g.odd * 6.28;
      const r = 9 + 9 * g.odd;
      want.set(
        eyes.x + Math.cos(a) * r,
        Math.min(eyes.y + 7 + 6 * g.odd, 160),
        eyes.z + Math.sin(a) * r,
      );
      want.sub(g.at).clampLength(0, this.ways.speed);
      if (g.left < 0) {
        this.home(g, crowd, eyes);
      }
    } else {
      want.subVectors(g.perch, g.at);
      want.y += this.kind.tall * g.size;
      const far = want.length();
      if (far < 0.35) {
        g.state = "stood";
        g.at.copy(g.perch);
        g.at.y += this.kind.tall * g.size;
        g.go.set(0, 0, 0);
        return;
      }
      // Down on to it from above, and slower as they come to it.
      const flat = Math.hypot(want.x, want.z);
      want.y += Math.min(6, flat * 0.3);
      want.setLength(Math.min(this.ways.speed, 1.6 + far * 0.9));
      quick = 3.5;
    }
    g.go.lerp(want, 1 - Math.exp(-quick * dt));
    g.at.addScaledVector(g.go, dt);
    const level = Math.hypot(g.go.x, g.go.z);
    if (level > 0.8) {
      const to = Math.atan2(-g.go.x, -g.go.z);
      const off = Math.atan2(Math.sin(to - g.yaw), Math.cos(to - g.yaw));
      g.yaw += off * (1 - Math.exp(-6 * dt));
    }
    // They beat them hard to go up or to stop, and otherwise a few beats and
    // then a glide.
    const work =
      g.state === "up" || level < 4 || g.go.y > 1.5
        ? 1
        : Math.sin(this.time * 0.9 + g.odd * 30) > 0
          ? 0.6
          : 0.08;
    g.effort += (work - g.effort) * (1 - Math.exp(-4 * dt));
    g.beat += dt * Math.PI * 2 * this.ways.beat * (0.55 + 0.6 * g.effort);
    if (g.beat > 628) {
      g.beat -= Math.PI * 200;
    }
  }

  private choose(g: Gull, eyes: THREE.Vector3, company: boolean): void {
    if (company && this.along < this.ways.along) {
      this.along++;
      g.state = "along";
      g.left = some(...this.ways.stay);
      const side = this.along % 2 ? 1 : -1;
      g.slot.set(side * some(1.4, 3.4), some(-0.4, 1.3), some(0.6, 4.8));
      return;
    }
    g.state = "round";
    g.left = g.at.distanceTo(eyes) > 60 ? 0 : some(4, 10);
  }

  /** Off to stand somewhere, with the rest of its own if they are there yet. */
  private home(g: Gull, crowd: ReadonlyArray<Gull>, eyes: THREE.Vector3): void {
    const there = crowd.find(
      o =>
        o !== g &&
        (o.state === "down" || o.state === "stood") &&
        o.perch.distanceTo(eyes) < this.ways.lost,
    );
    const spot =
      there?.perch ??
      this.look(eyes.x, eyes.z, this.ways.landing + 6, this.ways.far);
    if (!spot) {
      g.left = 1.5;
      return;
    }
    this.stand(g, spot.clone());
    g.state = "down";
  }

  private readonly matrix = new THREE.Matrix4();
  private readonly turned = new THREE.Quaternion();
  private readonly angles = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly sized = new THREE.Vector3();

  private put(n: number, g: Gull, doing: Doing): void {
    const level = Math.hypot(g.go.x, g.go.z);
    const flying = 1 - g.fold;
    const nod =
      g.state === "stood" ? 0.25 * Math.sin(this.time * 0.4 + g.odd * 50) : 0;
    this.angles.set(
      flying * Math.atan2(g.go.y, level + 5) * 0.8,
      g.yaw + nod * Math.sin(this.time * 0.17 + g.odd * 9),
      flying * 0.16 * Math.sin(this.time * 0.8 + g.odd * 20),
    );
    // Beside somebody who is drawn bigger than life, they are too.
    const near =
      g.state === "along"
        ? doing.size
        : 1 + (doing.size - 1) * (g.state === "round" ? 0.6 : 0);
    this.sized.setScalar(this.sizes(n, near) * g.size);
    this.matrix.compose(
      g.at,
      this.turned.setFromEuler(this.angles),
      this.sized,
    );
    this.mesh.setMatrixAt(n, this.matrix);
    this.how.setXYZ(n, g.fold, g.beat, g.effort);
  }

  private readonly drawn: Array<number> = [];
  /** Eased, so that none of them jumps from one size to another. */
  private sizes(n: number, to: number): number {
    const was = this.drawn[n] ?? 1;
    return (this.drawn[n] = was + (to - was) * 0.06);
  }
}
