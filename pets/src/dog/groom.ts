import * as THREE from "three";
import {DYES, FUR, type PatternId, TOOL} from "../config";
import {type Breed, type Part, PARTS, type Place} from "./breeds";
import {thick} from "./fur";
import type {Sculpted} from "./sculpt";
import {smooth} from "./shapes";

/** Things done to a dog are kept in these, and undone by putting them back. */
interface Before {
  hair: Float32Array;
  lie: Float32Array;
  state: Float32Array;
  dye: Float32Array;
}

export const WET = 0;
export const SOAP = 1;
export const DIRT = 2;
export const TANGLE = 3;

/**
 * Two dyes stirred together, as paint would be and not as light is: blue on
 * yellow comes out green. Each colour is how much of the light it lets back,
 * and one on top of the other takes away what each of them takes; then it is
 * brought back up to as bright as they were, or everything ends as mud.
 */
export function stir(
  into: Float32Array,
  at: number,
  colour: ReadonlyArray<number>,
  share: number,
): void {
  let top = 0;
  let was = 0;
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const a = Math.max(0.025, into[at + i]);
    const b = Math.max(0.025, colour[i]);
    const paint = Math.pow(a, 1 - share) * Math.pow(b, share);
    out[i] = paint * 0.82 + (a + (b - a) * share) * 0.18;
    top = Math.max(top, out[i]);
    was = Math.max(was, a + (b - a) * share);
  }
  const lift = 1 + (was / top - 1) * 0.6;
  for (let i = 0; i < 3; i++) {
    into[at + i] = Math.min(1, out[i] * lift);
  }
}

/** The coat of one dog, and everything that can be done to it. */
export class Groom {
  readonly count: number;
  /** How much of a stroke each point last got, and which points got any. */
  private readonly touched: Array<number> = [];
  private readonly force: Float32Array;
  private readonly rest: Float32Array;
  private readonly outward: Float32Array;
  private readonly natural: Float32Array;
  private readonly first: Float32Array;
  /** The longest it can get, which by the eyes is hardly at all. */
  private readonly most: Float32Array;
  readonly hair: Float32Array;
  readonly lie: Float32Array;
  readonly state: Float32Array;
  /** Red, green, blue, and how much of it there is. */
  private readonly dye: Float32Array;
  private readonly colour: Float32Array;
  private readonly normal: Float32Array;
  private readonly past: Array<Before> = [];
  private reshape = true;

  constructor(
    readonly geo: THREE.BufferGeometry,
    sculpted: Sculpted,
    breed: Breed,
  ) {
    const {parts, frame} = sculpted;
    const n = geo.attributes.position.count;
    this.count = n;
    this.rest = geo.attributes.position.array as Float32Array;
    this.normal = geo.attributes.normal.array as Float32Array;
    this.outward = this.normal.slice();
    this.force = new Float32Array(n);
    this.natural = new Float32Array(n * 3);
    this.colour = new Float32Array(n * 3);
    this.hair = new Float32Array(n * 2);
    this.most = new Float32Array(n);
    this.lie = new Float32Array(n * 3);
    this.state = new Float32Array(n * 4);
    this.dye = new Float32Array(n * 4);
    this.grow(breed, parts, frame);
    this.first = this.hair.slice();
    this.colour.set(this.natural);
    const set = (name: string, a: Float32Array, size: number): void => {
      const attr = new THREE.BufferAttribute(a, size);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, attr);
    };
    set("outward", this.outward, 3);
    set("lie", this.lie, 3);
    set("hair", this.hair, 2);
    set("state", this.state, 4);
    set("color", this.colour, 3);
    this.settle();
  }

  /** The coat it was born with. */
  private grow(
    {coat}: Breed,
    parts: Float32Array,
    frame: Sculpted["frame"],
  ): void {
    const {head, h, eye, nose, tail} = frame;
    const on = {} as Record<Part, number>;
    const place = {on} as {-readonly [K in keyof Place]: Place[K]};
    const lie = new THREE.Vector3();
    const n = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < this.count; i++) {
      const [x, y, z] = [0, 1, 2].map(q => this.rest[i * 3 + q]);
      n.fromArray(this.outward, i * 3);
      PARTS.forEach((p, q) => (on[p] = parts[i * PARTS.length + q]));
      place.x = x;
      place.y = y;
      place.z = z;
      place.nx = n.x;
      place.ny = n.y;
      place.nz = n.z;
      place.hx = (x - head[0]) / h;
      place.hy = (y - head[1]) / h;
      place.hz = (z - head[2]) / h;
      place.up = y / frame.top;
      place.along = z / frame.half;
      place.slow =
        Math.sin(x * 17 + z * 11) * 0.45 +
        Math.sin(y * 21 - z * 8 + 1.3) * 0.35 +
        Math.sin(z * 27 + x * 23) * 0.2;
      place.quick =
        Math.sin(x * 97 + y * 61) * Math.sin(z * 83 - y * 41 + 2) * 0.7 +
        Math.sin(z * 171 + x * 143 + y * 117) * 0.5;
      const along = Math.hypot(y - tail[0][1], z - tail[0][2]);
      let near = 1e3;
      for (let q = 0; q + 1 < tail.length; q++) {
        // How far along each length of it, and not only which: or the hair
        // would lie in steps.
        const [, ay, az] = tail[q];
        const [by, bz] = [tail[q + 1][1] - ay, tail[q + 1][2] - az];
        const t = Math.max(
          0,
          Math.min(1, ((y - ay) * by + (z - az) * bz) / (by * by + bz * bz)),
        );
        const d = Math.hypot(x, y - ay - by * t, z - az - bz * t);
        if (d < near) {
          near = d;
          place.tail = (q + t) / (tail.length - 1);
        }
      }
      if (on.tail < 0.05 && along > 0.1) {
        place.tail = 0;
      }

      let len = 0;
      for (const p of PARTS) {
        len += on[p] * (coat.hair[p] ?? coat.hair.trunk);
      }
      len *= coat.shape?.(place) ?? 1;
      // Out of its eyes, and off its nose.
      const toEye = Math.hypot(Math.abs(x) - eye.x, y - eye.y, z - eye.z) / h;
      const toNose = Math.hypot(x, y - nose[1], z - nose[2]) / h;
      const clear = Math.min(
        smooth(0.034, 0.105, toEye),
        smooth(0.03, 0.085, toNose),
      );
      const free = FUR.bald + (1 - FUR.bald) * clear;
      this.most[i] =
        FUR.longest *
        free *
        (1 - 0.5 * (on.muzzle + on.paw) - 0.35 * on.cheek - 0.3 * on.leg);
      this.most[i] = Math.max(FUR.sleek, this.most[i]);
      len = Math.max(FUR.sleek, Math.min(this.most[i], len * free));
      this.hair[i * 2] = len;

      // Back along it and down, and on the head back from the nose.
      const headed = on.skull + on.cheek + on.muzzle;
      if (on.tail > 0.5) {
        const last = tail.length - 1;
        const q = place.tail * last;
        const a = tail[Math.max(0, Math.floor(q - 0.5))];
        const b = tail[Math.min(last, Math.floor(q - 0.5) + 2)];
        const [m, e] = [tail[Math.round(q)], (q + 0.5) % 1];
        lie.set(
          0,
          (m[1] - a[1]) * (1 - e) + (b[1] - m[1]) * e,
          (m[2] - a[2]) * (1 - e) + (b[2] - m[2]) * e,
        );
        lie.normalize();
        lie.y -= coat.drape * 0.9;
      } else if (on.ear > 0.5) {
        lie.set(0, coat.hair.ear && coat.hair.ear > 0.04 ? -1 : 0.4, -0.2);
      } else if (headed > 0.5) {
        const beard = coat.drape * smooth(0.02, 0.05, len);
        lie.set(
          place.hx * 7,
          place.hy * 4 - 0.15 - beard * 1.5,
          place.hz - 0.24 - beard * 0.1,
        );
      } else if (on.leg + on.paw > 0.5) {
        lie.set(0, -1, -0.22);
      } else {
        lie.set(0, -0.55 - coat.drape, -1 + coat.drape * 0.7);
      }
      if (coat.parted && on.tail < 0.5) {
        lie.x += Math.sign(x) * smooth(-0.2, 0.8, n.y) * 1.3;
      }
      // Laid along the skin; but what hangs, hangs straight down off it.
      const into = lie.dot(n);
      lie.addScaledVector(n, -into);
      if (lie.lengthSq() < 1e-6) {
        lie.set(0, -1, 0);
      }
      lie.normalize();
      lie.y -= coat.drape * 0.45;
      lie.normalize().toArray(this.lie, i * 3);

      const hue = coat.colour(place);
      if (typeof hue === "number") {
        c.set(hue);
      } else {
        c.setRGB(hue[0], hue[1], hue[2], THREE.SRGBColorSpace);
      }
      // Dark lips, and dark rims to the eyes.
      const rim = 1 - smooth(0.037, 0.05, toEye);
      const lip = 1 - smooth(0.022, 0.04, toNose);
      // And the line of its mouth, turned up at the ends.
      const smile = Math.abs(place.hy + 0.092 - Math.abs(place.hx) * 0.32);
      const mouth =
        (1 - smooth(0.004, 0.0125, smile)) *
        smooth(0.05, 0.09, place.hz) *
        (on.muzzle + on.cheek);
      const dark = Math.max(rim * 0.7, lip, mouth * 0.85) * 0.8;
      c.toArray(this.natural, i * 3);
      this.natural[i * 3] *= 1 - dark * 0.86;
      this.natural[i * 3 + 1] *= 1 - dark * 0.9;
      this.natural[i * 3 + 2] *= 1 - dark * 0.92;
    }
  }

  /** As it is when it comes in off the street. */
  scruffy(): void {
    for (let i = 0; i < this.count; i++) {
      if (this.most[i] < FUR.longest * 0.4) {
        // Not in its eyes.
        continue;
      }
      const [y, z] = [this.rest[i * 3 + 1], this.rest[i * 3 + 2]];
      const x = this.rest[i * 3];
      const low = smooth(0.5, 0.05, y);
      const patch = Math.sin(x * 9 + z * 6 + 1) * Math.sin(y * 8 - z * 5) * 0.5;
      this.state[i * 4 + DIRT] = Math.max(
        0,
        Math.min(1, low * 0.8 + patch + 0.12),
      );
      this.state[i * 4 + TANGLE] = 0.85;
    }
    this.send();
  }

  // ---- what tools do -------------------------------------------------------

  /** Finds the points within `radius` of `hit`, going by where they are now,
   *  in the shop. `facing` leaves out the ones on the far side. */
  reach(
    live: Float32Array,
    hit: THREE.Vector3,
    radius: number,
    facing?: {way: THREE.Vector3; normals: Float32Array},
  ): number {
    const {touched, force} = this;
    touched.length = 0;
    const r2 = radius * radius;
    for (let i = 0; i < this.count; i++) {
      const dx = live[i * 3] - hit.x;
      const dy = live[i * 3 + 1] - hit.y;
      const dz = live[i * 3 + 2] - hit.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) {
        continue;
      }
      let f = (1 - d2 / r2) ** 2;
      if (facing) {
        const {way, normals: m} = facing;
        const toward =
          m[i * 3] * way.x + m[i * 3 + 1] * way.y + m[i * 3 + 2] * way.z;
        f *= smooth(-0.15, 0.35, toward);
      }
      if (f > 0.002) {
        force[i] = f;
        touched.push(i);
      }
    }
    return touched.length;
  }

  /** `way` is the way it is being stroked, as the standing dog has it. */
  brush(dt: number, way: THREE.Vector3): void {
    const {touched, force, state, lie, outward, dye} = this;
    // Where two dyes meet, brushing works them into each other.
    const mean = new Float32Array(4);
    let sum = 0;
    for (const i of touched) {
      const f = force[i] * dye[i * 4 + 3];
      sum += f;
      if (f > 0) {
        stirIn(mean, dye, i * 4, f / sum);
      }
      mean[3] += force[i] * dye[i * 4 + 3];
    }
    const all = touched.reduce((t, i) => t + force[i], 0);
    const amount = all > 0 ? mean[3] / all : 0;
    const moving = way.lengthSq() > 1e-8;
    const v = new THREE.Vector3();
    for (const i of touched) {
      const f = force[i];
      const s = i * 4;
      state[s + TANGLE] *= Math.exp(-f * dt * TOOL.brush);
      state[s + DIRT] *= Math.exp(-f * dt * 0.25);
      if (moving) {
        const k = Math.min(1, f * dt * TOOL.comb);
        const o = i * 3;
        const into =
          way.x * outward[o] + way.y * outward[o + 1] + way.z * outward[o + 2];
        v.set(
          lie[o] + (way.x - outward[o] * into - lie[o]) * k,
          lie[o + 1] + (way.y - outward[o + 1] * into - lie[o + 1]) * k,
          lie[o + 2] + (way.z - outward[o + 2] * into - lie[o + 2]) * k,
        );
        if (v.lengthSq() > 1e-4) {
          v.normalize().toArray(lie, o);
        }
      }
      if (sum > 0) {
        const k = Math.min(0.9, f * dt * TOOL.blend);
        if (dye[s + 3] < 0.02) {
          dye.set(mean.subarray(0, 3), s);
        } else {
          for (let q = 0; q < 3; q++) {
            dye[s + q] += (mean[q] - dye[s + q]) * k;
          }
        }
        dye[s + 3] += (amount - dye[s + 3]) * k;
        this.tint(i);
      }
    }
    this.send();
  }

  /** What is on the hand: a colour, and how much of it. */
  private readonly onHand = new Float32Array(4);

  /** A clean hand, for the start of a stroke. */
  wipe(): void {
    this.onHand.fill(0);
  }

  get isDyed(): boolean {
    for (let i = 3; i < this.dye.length; i += 4) {
      if (this.dye[i] > 0.02) {
        return true;
      }
    }
    return false;
  }

  /** Finger painting. A hand picks up what it is on, carries it along and
   *  rubs it into whatever comes next. `going` is from 0, held still, to 1. */
  smudge(dt: number, going: number): void {
    const {touched, force, dye, onHand} = this;
    const under = new Float32Array(4);
    let sum = 0;
    let all = 0;
    for (const i of touched) {
      const f = force[i] * dye[i * 4 + 3];
      all += force[i];
      sum += f;
      if (f > 0) {
        stirIn(under, dye, i * 4, f / sum);
      }
    }
    under[3] = all > 0 ? sum / all : 0;
    if (under[3] < 0.01 && onHand[3] < 0.01) {
      return;
    }
    // It picks up quicker than it runs out, so a smear goes a good way.
    const more = under[3] > onHand[3];
    const k = 1 - Math.exp(-dt * TOOL.pick * (more ? 1 : 0.3) * (0.3 + going));
    if (onHand[3] < 0.01) {
      onHand.set(under);
    } else {
      if (under[3] > 0.01) {
        const share = (k * under[3]) / (under[3] + onHand[3]);
        stir(onHand, 0, [under[0], under[1], under[2]], share);
      }
      onHand[3] += (under[3] - onHand[3]) * k;
    }
    const colour = [onHand[0], onHand[1], onHand[2]];
    for (const i of touched) {
      const s = i * 4;
      const share = 1 - Math.exp(-force[i] * dt * TOOL.smear * going);
      const was = dye[s + 3];
      if (share < 0.001 || (was < 0.01 && onHand[3] < 0.01)) {
        continue;
      }
      if (was < 0.02) {
        dye.set(colour, s);
      } else {
        stir(
          dye,
          s,
          colour,
          (share * onHand[3]) / (onHand[3] + was) + share * 0.3,
        );
      }
      dye[s + 3] = was + (onHand[3] - was) * share;
      this.tint(i);
    }
    this.send();
  }

  dry(dt: number): void {
    const {touched, force, state, hair} = this;
    for (const i of touched) {
      const f = force[i];
      const s = i * 4;
      state[s + WET] = Math.max(0, state[s + WET] - f * dt * TOOL.dry);
      if (state[s + WET] < 0.3) {
        hair[i * 2 + 1] = Math.min(1, hair[i * 2 + 1] + f * dt * TOOL.puff);
      }
      state[s + SOAP] = Math.max(0, state[s + SOAP] - f * dt * 0.25);
    }
    this.reshape = true;
    this.send();
  }

  lengthen(dt: number): void {
    const {touched, force, hair, most} = this;
    for (const i of touched) {
      const o = i * 2;
      hair[o] = Math.max(
        hair[o],
        Math.min(most[i], hair[o] + force[i] * dt * TOOL.grow),
      );
    }
    this.reshape = true;
    this.send();
  }

  /** One snip. Says how much came off, all told, and what colour it was. */
  snip(colour: THREE.Color): number {
    const {touched, force, hair} = this;
    let off = 0;
    colour.setRGB(0, 0, 0);
    // To an even length, as well as shorter: that is what makes it neat.
    let mean = 0;
    let all = 0;
    for (const i of touched) {
      mean += hair[i * 2] * force[i];
      all += force[i];
    }
    mean /= all || 1;
    for (const i of touched) {
      const o = i * 2;
      const f = Math.min(1, force[i] * 1.5);
      const was = hair[o];
      if (was <= TOOL.shortest) {
        continue;
      }
      const even = Math.min(was, was + (mean - was) * 0.4);
      const to = Math.max(TOOL.shortest, even * (1 - TOOL.bite));
      hair[o] = Math.min(was, was + (to - was) * f);
      this.lose(i, was - hair[o], colour);
      off += was - hair[o];
    }
    this.finish(off, colour);
    return off;
  }

  shave(dt: number, colour: THREE.Color): number {
    const {touched, force, hair, state} = this;
    let off = 0;
    colour.setRGB(0, 0, 0);
    for (const i of touched) {
      const o = i * 2;
      const was = hair[o];
      const f = smooth(0.12, 0.4, force[i]);
      hair[o] =
        FUR.shaved + (was - FUR.shaved) * Math.exp(-f * dt * TOOL.shave);
      state[i * 4 + TANGLE] *= 1 - f * 0.2;
      this.lose(i, was - hair[o], colour);
      off += was - hair[o];
    }
    this.finish(off, colour);
    return off;
  }

  private lose(i: number, much: number, colour: THREE.Color): void {
    colour.r += this.colour[i * 3] * much;
    colour.g += this.colour[i * 3 + 1] * much;
    colour.b += this.colour[i * 3 + 2] * much;
  }

  private finish(off: number, colour: THREE.Color): void {
    if (off > 0) {
      colour.multiplyScalar(1 / off);
      this.reshape = true;
      this.send();
    }
  }

  colourIn(
    dt: number,
    plain: ReadonlyArray<number>,
    pattern: PatternId | null,
  ): void {
    const {touched, force, dye, rest} = this;
    const dyed = [...plain];
    for (const i of touched) {
      const o = i * 4;
      const [x, y, z] = [rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]];
      const share = pattern ? stencil(pattern, x, y, z, dyed) : 1;
      const more = force[i] * share * dt * TOOL.dye;
      if (more <= 0) {
        continue;
      }
      // It covers mud, too, or the first thing anyone sprayed came out brown.
      this.state[o + DIRT] *= Math.exp(-more);
      const was = dye[o + 3];
      if (was < 0.004) {
        dye.set(dyed, o);
      } else {
        stir(dye, o, dyed, Math.min(1, more / (was + more)));
      }
      dye[o + 3] = Math.min(1, was + more);
      this.tint(i);
    }
    this.send();
  }

  lather(dt: number): void {
    const {touched, force, state} = this;
    for (const i of touched) {
      const o = i * 4 + SOAP;
      state[o] = Math.min(1, state[o] + force[i] * dt * TOOL.foam);
    }
    this.reshape = true;
    this.send();
  }

  /** Water. By itself it only gets some of the mud off; with soap it gets it
   *  all, and a good deal of the dye. */
  rinse(dt: number): void {
    const {touched, force, state, dye, hair} = this;
    for (const i of touched) {
      const f = force[i];
      const s = i * 4;
      state[s + WET] = Math.min(1, state[s + WET] + f * dt * TOOL.soak);
      hair[i * 2 + 1] *= Math.exp(-f * dt * 3);
      const soap = state[s + SOAP];
      const gone = Math.min(soap, f * dt * TOOL.rinse);
      state[s + SOAP] = soap - gone;
      state[s + DIRT] = Math.max(
        0,
        state[s + DIRT] - gone * 1.6 - f * dt * 0.22,
      );
      if (dye[s + 3] > 0) {
        // Water alone gets it out, and shampoo gets it out faster.
        const out = f * dt * TOOL.fade + gone * 0.75;
        dye[s + 3] = Math.max(0, dye[s + 3] - out);
        this.tint(i);
      }
    }
    this.reshape = true;
    this.send();
  }

  /** A good shake gets rid of most of the water, and all of the soap. */
  shake(share: number): void {
    for (let i = 0; i < this.count; i++) {
      this.state[i * 4 + WET] *= 1 - share;
      this.state[i * 4 + SOAP] *= 1 - share * 2 > 0 ? 1 - share * 2 : 0;
    }
    this.reshape = true;
    this.send();
  }

  /** How much there is of something, on average. */
  much(which: number): number {
    let sum = 0;
    for (let i = 0; i < this.count; i++) {
      sum += this.state[i * 4 + which];
    }
    return sum / this.count;
  }

  private tint(i: number): void {
    const {dye, natural, colour} = this;
    // Goes on quickly to begin with: a light spray should already show.
    const a = dye[i * 4 + 3];
    const cover = 0.95 * (1 - (1 - a) * (1 - a));
    for (let q = 0; q < 3; q++) {
      const was = natural[i * 3 + q];
      colour[i * 3 + q] = was + (dye[i * 4 + q] - was) * cover;
    }
  }

  // ---- undoing it ----------------------------------------------------------

  remember(): void {
    const {hair, lie, state, dye} = this;
    this.past.push({
      hair: hair.slice(),
      lie: lie.slice(),
      state: state.slice(),
      dye: dye.slice(),
    });
    if (this.past.length > TOOL.undo) {
      this.past.shift();
    }
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  undo(): void {
    const was = this.past.pop();
    if (!was) {
      return;
    }
    this.hair.set(was.hair);
    this.lie.set(was.lie);
    this.state.set(was.state);
    this.dye.set(was.dye);
    for (let i = 0; i < this.count; i++) {
      this.tint(i);
    }
    this.reshape = true;
    this.send();
  }

  /** All its own hair back, clean and brushed. */
  fresh(): void {
    this.hair.set(this.first);
    this.state.fill(0);
    this.dye.fill(0);
    for (let i = 0; i < this.count; i++) {
      this.tint(i);
    }
    this.reshape = true;
    this.send();
  }

  // ---- telling the card ----------------------------------------------------

  private send(): void {
    for (const name of ["lie", "hair", "state", "color"]) {
      this.geo.attributes[name].needsUpdate = true;
    }
  }

  /** How far the outside of the coat is from the skin, by point. */
  depth(i: number): number {
    const len = this.hair[i * 2];
    const wet = this.state[i * 4 + WET];
    const tip = thick(len) + (1 - thick(len)) * 0.45;
    return len * tip * (1 - 0.45 * wet);
  }

  /** Works out again which way the outside faces, once hair has been cut: a pom
   *  pom is only round if the light thinks so. At most once a frame. */
  settle(): void {
    if (!this.reshape) {
      return;
    }
    this.reshape = false;
    const {rest, outward, normal, count} = this;
    const at = scratch(count);
    for (let i = 0; i < count; i++) {
      const d = this.depth(i);
      at[i * 3] = rest[i * 3] + outward[i * 3] * d;
      at[i * 3 + 1] = rest[i * 3 + 1] + outward[i * 3 + 1] * d;
      at[i * 3 + 2] = rest[i * 3 + 2] + outward[i * 3 + 2] * d;
    }
    normal.fill(0);
    const tri = this.geo.index!.array;
    for (let i = 0; i < tri.length; i += 3) {
      const [a, b, c] = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3];
      const ux = at[b] - at[a];
      const uy = at[b + 1] - at[a + 1];
      const uz = at[b + 2] - at[a + 2];
      const vx = at[c] - at[a];
      const vy = at[c + 1] - at[a + 1];
      const vz = at[c + 2] - at[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      for (const o of [a, b, c]) {
        normal[o] += nx;
        normal[o + 1] += ny;
        normal[o + 2] += nz;
      }
    }
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      const len =
        Math.sqrt(normal[o] ** 2 + normal[o + 1] ** 2 + normal[o + 2] ** 2) ||
        1;
      // Never quite forgets which way the skin faces, or a jagged cut would
      // come out black in places.
      normal[o] = normal[o] / len + outward[o] * 0.35;
      normal[o + 1] = normal[o + 1] / len + outward[o + 1] * 0.35;
      normal[o + 2] = normal[o + 2] / len + outward[o + 2] * 0.35;
    }
    this.geo.attributes.normal.needsUpdate = true;
  }
}

function stirIn(
  mean: Float32Array,
  from: Float32Array,
  at: number,
  share: number,
): void {
  if (share >= 1) {
    mean.set(from.subarray(at, at + 3));
    return;
  }
  stir(mean, 0, [from[at], from[at + 1], from[at + 2]], share);
}

/** Whether a patterned can marks this spot, from 0 to 1; and the rainbow one
 *  says what colour with, too. */
function stencil(
  id: PatternId,
  x: number,
  y: number,
  z: number,
  colour: Array<number>,
): number {
  if (id === "spots") {
    // Balls stacked like oranges. Wherever the skin cuts one there is a spot.
    const size = 0.15;
    let near = 1;
    for (const half of [0, 0.5]) {
      const d = [x, y, z].map(v => {
        const u = v / size + half + 0.25;
        return u - Math.round(u);
      });
      near = Math.min(near, Math.hypot(...d));
    }
    return smooth(0.34, 0.27, near);
  }
  if (id === "waves") {
    const bent = y + Math.sin(z * 24 + x * 10) * 0.022;
    return smooth(-0.1, 0.25, Math.sin(bent * 72));
  }
  if (id === "zigzag") {
    const saw = Math.abs(
      (((z + x * 0.5) * 5.5) % 1) + (z + x * 0.5 < 0 ? 1 : 0) - 0.5,
    );
    return smooth(-0.1, 0.25, Math.sin((y + saw * 0.17) * 66));
  }
  const bands = DYES.slice(0, 7);
  const at = (((z * 1.5 - y * 0.5) % 1) + 1) % 1;
  const c = new THREE.Color(bands[Math.floor(at * bands.length)].hex);
  colour[0] = c.r;
  colour[1] = c.g;
  colour[2] = c.b;
  return 1;
}

let spare = new Float32Array(0);
function scratch(count: number): Float32Array {
  if (spare.length < count * 3) {
    spare = new Float32Array(count * 3);
  }
  return spare;
}
