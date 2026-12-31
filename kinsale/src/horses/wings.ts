import * as THREE from "three";
import {WINGS} from "../config";
import {dress} from "../render/lit";
import type {Going} from "./horse";

// What makes a horse into a flying unicorn: a pair of wings, and a horn.
//
// Each wing is one shape that knows two ways to lie, spread out and folded
// along the horse's side, and anything between them is a mixture of the two.
// The feathers were laid out both ways, one at a time, and the folded ones
// moved out to be just clear of its ribs. Flapping only turns it all about the
// shoulder, with the tip coming on behind.

const {lerp, smoothstep} = THREE.MathUtils;
type V = THREE.Vector3;
const v = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);

/** How far out its side is, so high up and so far along. */
type Side = (y: number, z: number) => number;

/** The front edge of a wing from the shoulder to the tip, from where it joins
 *  on: spread, and folded. x is out from the horse, and z is forwards. */
const SPREAD = new THREE.CatmullRomCurve3([
  v(0, 0, 0),
  v(0.5, 0.15, -0.06),
  v(1, 0.19, 0.12),
  v(1.5, 0.13, 0),
]);
const FOLDED = new THREE.CatmullRomCurve3([
  v(0.02, 0.02, -0.08),
  v(0.08, -0.02, 0.06),
  v(0.1, -0.14, 0.08),
  v(0.1, -0.27, 0),
]);

/** From the shoulder to the tip, how many there are in each row, how long next
 *  to the longest row, how wide, and how far they lie on top of it. */
const ROWS = [
  {many: 23, long: 1, wide: 0.066, over: 0},
  {many: 22, long: 0.56, wide: 0.06, over: 0.014},
  {many: 21, long: 0.32, wide: 0.05, over: 0.026},
  {many: 20, long: 0.17, wide: 0.044, over: 0.038},
];

const ALONG = 7;

class Builder {
  readonly spread: Array<number> = [];
  readonly folded: Array<number> = [];
  readonly colour: Array<number> = [];
  readonly index: Array<number> = [];

  point(a: V, b: V, colour: THREE.Color): number {
    this.spread.push(...a.toArray());
    this.folded.push(...b.toArray());
    this.colour.push(colour.r, colour.g, colour.b);
    return this.spread.length / 3 - 1;
  }

  /** Between one line of corners and the next. */
  join(a: number, b: number, many: number): void {
    for (let k = 0; k < many - 1; k++) {
      this.index.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
    }
  }
}

/** A corner of a feather that lies that way, `t` of the way along it and `s`
 *  across it. */
function onFeather(
  root: V,
  way: V,
  up: V,
  long: number,
  wide: number,
  t: number,
  s: number,
): V {
  const across = v(0, 0, 0).crossVectors(way, up).normalize();
  const shape =
    wide * Math.min(1, 0.45 + t * 3) * Math.sqrt(Math.max(0, 1 - t ** 5));
  return root
    .clone()
    .addScaledVector(way, long * t)
    .addScaledVector(across, shape * s)
    .addScaledVector(up, -0.07 * long * t * t - 0.12 * wide * s * s);
}

function wingShape(side: number, ribs: Side): THREE.BufferGeometry {
  const b = new Builder();
  const white = new THREE.Color(WINGS.white);
  const shade = new THREE.Color(WINGS.shade);
  const [px, py, pz] = WINGS.at;
  /** Folded, it is laid against its side. */
  const laid = (p: V, over: number): V => {
    const least = ribs(p.y + py, p.z + pz) + 0.014 + over - px;
    p.x = Math.max(p.x * 0.35, least);
    return p;
  };
  for (const {many, long, wide, over} of ROWS) {
    for (let i = 0; i < many; i++) {
      const u = (i + 0.4) / many;
      const hand = smoothstep(u, 0.55, 1);
      const full =
        u < 0.6 ? lerp(0.52, 0.7, u / 0.6) : lerp(0.7, 1.02, hand ** 0.6);
      // Straight back by the horse, and fanned out to the side at the tip.
      const a = lerp(0.04, 0.3, u) + 1 * hand;
      const flat = v(Math.sin(a), -0.05, -Math.cos(a)).normalize();
      const back = v(0, lerp(-0.2, 0.03, u), -1).normalize();
      const [up, out] = [v(0, 1, 0), v(1, 0, 0)];
      const layer = over + i * 0.0009;
      const from = SPREAD.getPoint(u).addScaledVector(up, layer);
      const lies = FOLDED.getPoint(u);
      let last = -1;
      for (let k = 0; k < ALONG; k++) {
        const t = k / (ALONG - 1);
        const c = white
          .clone()
          .lerp(
            shade,
            0.85 * (1 - t) ** 1.5 + 0.22 * (i % 2) + 0.35 * t * hand,
          );
        let first = -1;
        for (const s of [-1, 0, 1]) {
          const n = b.point(
            onFeather(from, flat, up, full * long, wide, t, s),
            laid(
              onFeather(lies, back, out, full * long * 0.88, wide, t, s),
              // On top of each other from the bottom up.
              over * 0.9 + (many - i) * 0.0012,
            ),
            // Darker at its edges, or all of them together are one white patch.
            s ? c.clone().multiplyScalar(0.72) : c,
          );
          first = first < 0 ? n : first;
        }
        if (last >= 0) {
          b.join(last, first, 3);
        }
        last = first;
      }
    }
  }
  // The arm of it, along the front.
  const [rings, round] = [18, 9];
  let last = -1;
  for (let k = 0; k <= rings; k++) {
    const u = k / rings;
    const thick = lerp(0.075, 0.018, u ** 0.8) * (k === rings ? 0.2 : 1);
    let first = -1;
    for (let j = 0; j < round; j++) {
      const a = (j / (round - 1)) * Math.PI * 2;
      const [c, s] = [Math.cos(a) * thick, Math.sin(a) * thick];
      const p = SPREAD.getPoint(u).add(v(0, 0.012 + c * 0.75, s));
      const q = laid(FOLDED.getPoint(u).add(v(0, s, 0)), 0.03 + c * 0.4);
      const n = b.point(p, q.setZ(q.z + s * 0.5), white);
      first = first < 0 ? n : first;
    }
    if (last >= 0) {
      b.join(last, first, round);
    }
    last = first;
  }

  const made = [b.spread, b.folded].map(at => {
    const g = new THREE.BufferGeometry();
    for (let k = 0; k < at.length; k += 3) {
      at[k] *= side;
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(
      side > 0
        ? b.index
        : b.index.map((_, k) => b.index[k - (k % 3) + 2 - (k % 3)]),
    );
    g.computeVertexNormals();
    return g;
  });
  const [open, shut] = made;
  open.setAttribute("color", new THREE.Float32BufferAttribute(b.colour, 3));
  const less = (name: string): THREE.Float32BufferAttribute => {
    const [p, q] = [open.getAttribute(name), shut.getAttribute(name)];
    return new THREE.Float32BufferAttribute(
      Float32Array.from(q.array, (n, k) => n - p.array[k]),
      3,
    );
  };
  // The second is the end of it bent up, for when it lags behind a beat.
  const bent = new Float32Array(b.spread.length);
  for (let k = 0; k < bent.length; k += 3) {
    const far = Math.abs(b.spread[k]) / 2.3;
    bent[k + 1] = far ** 2.2;
    bent[k] = -0.22 * side * far ** 3;
  }
  open.morphAttributes.position = [
    less("position"),
    new THREE.Float32BufferAttribute(bent, 3),
  ];
  open.morphAttributes.normal = [
    less("normal"),
    new THREE.Float32BufferAttribute(new Float32Array(bent.length), 3),
  ];
  open.morphTargetsRelative = true;
  return open;
}

/** Reads how fat the horse is off the shape of it. */
function ribsOf(shape: THREE.BufferGeometry): Side {
  const at = shape.getAttribute("position");
  const about = shape.getAttribute("about");
  const step = 0.05;
  const widest = new Map<string, number>();
  const key = (y: number, z: number): string =>
    `${Math.round(y / step)},${Math.round(z / step)}`;
  for (let k = 0; k < at.count; k++) {
    const hair = about.getX(k);
    if (at.getY(k) > 0.8 && !(hair > 0.25 && hair < 0.75)) {
      const cell = key(at.getY(k), at.getZ(k));
      widest.set(cell, Math.max(widest.get(cell) ?? 0, Math.abs(at.getX(k))));
    }
  }
  return (y, z) => {
    let most = 0;
    for (const dy of [-1, 0, 1]) {
      for (const dz of [-1, 0, 1]) {
        most = Math.max(
          most,
          widest.get(key(y + dy * step, z + dz * step)) ?? 0,
        );
      }
    }
    return most;
  };
}

/** A twisted horn, with its foot at nought and pointing up. */
export function horn(town: boolean): THREE.Mesh {
  const {long, wide} = WINGS.horn;
  const [rings, round] = [44, 18];
  const at: Array<number> = [];
  const index: Array<number> = [];
  for (let k = 0; k <= rings; k++) {
    const t = k / rings;
    for (let j = 0; j <= round; j++) {
      const a = (j / round) * Math.PI * 2;
      const ridge = 1 + 0.17 * Math.abs(Math.sin(a - t * 17));
      const r = wide * (1 - t) ** 0.9 * ridge;
      at.push(Math.cos(a) * r, t * long, Math.sin(a) * r);
      if (k < rings && j < round) {
        const n = k * (round + 1) + j;
        index.push(
          n,
          n + round + 1,
          n + 1,
          n + 1,
          n + round + 1,
          n + round + 2,
        );
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const gold = new THREE.MeshStandardMaterial({
    color: WINGS.horn.gold,
    roughness: 0.28,
    metalness: 0.25,
  });
  const mesh = new THREE.Mesh(g, town ? plain(gold) : gold);
  mesh.receiveShadow = true;
  return mesh;
}

/** Light comes through a feather, so the under side of one is nearly as light as
 *  the top. */
const THIN = /* glsl */ `
  normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.62));`;

/** Dressed for the town, but with nobody's shadow picture on it. */
function plain(
  made: THREE.MeshStandardMaterial,
  bend?: string,
): THREE.MeshStandardMaterial {
  made.defines = {...made.defines, NO_FIGURE: ""};
  return dress(made, bend ? {bend} : undefined);
}

export class Wings {
  readonly group = new THREE.Group();
  private readonly sides: ReadonlyArray<{mesh: THREE.Mesh; side: number}>;
  private open = 0;
  private raised = 0;
  private beat = Math.random() * 6;
  private hard = 0;
  private tucked = 0;
  private time = Math.random() * 40;
  /** How far up the beat of them has it, metres. */
  bob = 0;

  /** `root` is where the joint is that they are to hang from. */
  constructor(shape: THREE.BufferGeometry, root: THREE.Vector3, town: boolean) {
    const ribs = ribsOf(shape);
    const white = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const material = town ? plain(white, THIN) : white;
    const [x, y, z] = WINGS.at;
    this.sides = [1, -1].map(side => {
      const mesh = new THREE.Mesh(wingShape(side, ribs), material);
      mesh.position.set(side * x, y, z).sub(root);
      // What it is measured by is only how it lies when it is spread.
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return {mesh, side};
    });
  }

  pose(going: Going, dt: number): void {
    const {fly = 0, climb, speed, folds = 0} = going;
    // Shut, for a race, and as if there were nobody to keep them clear of.
    const ridden = (going.ridden ?? 0) * (1 - folds);
    this.time += dt;
    const ease = (now: number, to: number, rate: number): number =>
      now + (to - now) * (1 - Math.exp(-rate * dt));
    const {beats, open, stretch, dive} = WINGS;
    // Down steeply they are no use to it but in at its sides.
    const steep =
      fly *
      smoothstep(-climb / Math.max(speed, 1), dive.from, dive.to) *
      smoothstep(-climb, dive.fast * 0.5, dive.fast);
    this.tucked = ease(this.tucked, steep, dive.ease);
    // By itself it stretches them now and then.
    const itself = Math.max(0, Math.sin(this.time * stretch.often)) ** 40;
    const airs = Math.max(fly, itself * 0.8 * (1 - ridden) * (1 - folds));
    // Out of the way of whoever is sat there, held up and half open.
    this.open = ease(this.open, Math.max(airs, ridden * open), 5);
    this.raised = ease(this.raised, ridden * (1 - fly) * 0.75 + 0.16 * airs, 5);
    // It glides, going down, or on the level once it is going fast.
    const rests = smoothstep(Math.sin(this.time * 0.75), 0, 0.5);
    const glides = Math.max(
      smoothstep(-climb, 1.5, 5),
      smoothstep(speed, 16, 26) * rests * (1 - smoothstep(climb, 0.5, 3)),
    );
    this.hard = ease(this.hard, airs * lerp(1, 0.1, glides) * (1 - steep), 3.5);
    const quick = lerp(beats.slow, beats.fast, smoothstep(climb, 0, 9));
    this.beat += quick * Math.PI * 2 * dt;
    const big = beats.big * this.hard;
    // Down hard, and up again a little slower.
    const at = this.beat + 0.35 * Math.sin(this.beat);
    this.bob = -0.09 * fly * this.hard * Math.sin(at - 0.5);
    const spread = lerp(this.open, dive.open, this.tucked);
    const up = lerp(this.raised, dive.raised, this.tucked) + big * Math.sin(at);
    for (const {mesh, side} of this.sides) {
      mesh.rotation.z = side * up * spread;
      // Tipped nose down as they push, and flat as they come up.
      mesh.rotation.x = 0.22 * big * Math.cos(at) * spread;
      mesh.morphTargetInfluences![0] = 1 - spread;
      mesh.morphTargetInfluences![1] =
        spread * (0.1 - 0.85 * big * Math.cos(at - 0.35));
    }
  }
}
