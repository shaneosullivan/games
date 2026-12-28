import * as THREE from "three";
import {ROPES} from "../config";
import {PAINT_LIGHT} from "../render/painted";
import type {FurLook} from "./fur";
import type {Groom} from "./groom";
import type {Frame} from "./sculpt";

const V = THREE.Vector3;
const {knots: K} = ROPES;

/** Finds things near to a place without looking at all of them. */
class Grid {
  private readonly cells = new Map<number, Array<number>>();
  constructor(
    private readonly at: ArrayLike<number>,
    private readonly size: number,
  ) {}

  private key(x: number, y: number, z: number): number {
    // A small whole number, which a Map finds many times faster than a big one.
    // It comes round again every 128 cells: then there is only more to look at.
    return ((x & 127) << 14) | ((y & 127) << 7) | (z & 127);
  }

  add(i: number): void {
    const [x, y, z] = [0, 1, 2].map(q =>
      Math.floor(this.at[i * 3 + q] / this.size),
    );
    const k = this.key(x, y, z);
    const cell = this.cells.get(k);
    if (cell) {
      cell.push(i);
    } else {
      this.cells.set(k, [i]);
    }
  }

  /** The nearest there is, looking `far` cells away at most; or -1. */
  near(p: THREE.Vector3, far = 1): number {
    const {at, size} = this;
    const x = Math.floor(p.x / size);
    const y = Math.floor(p.y / size);
    const z = Math.floor(p.z / size);
    let best = -1;
    let least = Infinity;
    // Outward, a layer of cells at a time, until nothing further out could be
    // any nearer. That is usually at once.
    for (let r = 0; r <= far && least > ((r - 1) * size) ** 2; r++) {
      for (let i = -r; i <= r; i++) {
        for (let j = -r; j <= r; j++) {
          // Only the outside of the block: the rest has been looked at.
          const rim = Math.abs(i) === r || Math.abs(j) === r;
          for (let k = -r; k <= r; k += rim || r === 0 ? 1 : r * 2) {
            const cell = this.cells.get(this.key(x + i, y + j, z + k));
            if (!cell) {
              continue;
            }
            for (const n of cell) {
              const d =
                (at[n * 3] - p.x) ** 2 +
                (at[n * 3 + 1] - p.y) ** 2 +
                (at[n * 3 + 2] - p.z) ** 2;
              if (d < least) {
                least = d;
                best = n;
              }
            }
          }
        }
      }
    }
    return best;
  }
}

/** Something tied right round the dog, as it stands. */
export interface Ring {
  mid: THREE.Vector3;
  axis: THREE.Vector3;
  loop: ReadonlyArray<THREE.Vector3>;
}

/** How thick it is, in lumps, all the way down to a blunt end. */
export const ROPE_VERTEX = /* glsl */ `
  attribute vec3 rope;  // how much of it is left, how fat, and a number of its own
  uniform sampler2D uPath;
  uniform sampler2D uPaint;
  uniform sampler2D uCondition;
  varying vec3 vPaint;
  varying vec4 vCondition;
  varying float vDown;
  varying float vOwn;
  vec3 knot(int i) {
    return texelFetch(uPath, ivec2(clamp(i, 0, ${K - 1}), gl_InstanceID), 0).xyz;
  }`;

export const HANG = /* glsl */ `
  float down = position.y * rope.x * float(${K - 1});
  int nth = int(min(floor(down), float(${K - 2})));
  float part = down - float(nth);
  vec3 a = knot(nth);
  vec3 b = knot(nth + 1);
  // Bent, not folded, at each knot.
  vec3 before = nth > 0 ? knot(nth - 1) : a * 2.0 - b;
  vec3 after = nth < ${K - 2} ? knot(nth + 2) : b * 2.0 - a;
  vec3 m0 = (b - before) * 0.5;
  vec3 m1 = (after - a) * 0.5;
  float p2 = part * part;
  float p3 = p2 * part;
  vec3 middle = (2.0 * p3 - 3.0 * p2 + 1.0) * a + (p3 - 2.0 * p2 + part) * m0
    + (3.0 * p2 - 2.0 * p3) * b + (p3 - p2) * m1;
  vec3 along = normalize(b - a + (m0 * (1.0 - part) + m1 * part) + vec3(0.0, -1e-5, 0.0));
  vec3 side = normalize(cross(along, vec3(0.31, 0.16, 0.94)));
  vec3 front = cross(side, along);
  vec3 round = side * position.x + front * position.z;
  vec4 paintA = texelFetch(uPaint, ivec2(nth, gl_InstanceID), 0);
  vec4 paintB = texelFetch(uPaint, ivec2(nth + 1, gl_InstanceID), 0);
  vPaint = mix(paintA, paintB, part).rgb;
  vCondition = mix(texelFetch(uCondition, ivec2(nth, gl_InstanceID), 0),
    texelFetch(uCondition, ivec2(nth + 1, gl_InstanceID), 0), part);
  vDown = down;
  vOwn = rope.z;
  float lumps = 1.0 + 0.16 * sin(down * 4.3 + rope.z * 40.0) + 0.1 * sin(down * 9.7 + rope.z * 90.0);
  float tip = sqrt(max(0.0, 1.0 - pow(position.y, 14.0)));
  float girth = rope.y * lumps * tip * (0.72 + 0.28 * smoothstep(0.0, 1.5, down))
    * (1.0 - 0.28 * vCondition.x) * (1.0 + 0.5 * vCondition.y);
  // Next to nothing left is nothing at all.
  girth *= smoothstep(0.03, 0.09, rope.x);`;

/** All there is to know about some ropes: for each knot, where it is, what
 *  colour, and how wet and so on, four numbers to a knot; and for each rope,
 *  how much is left of it and which bones it goes with. */
export interface Hanging {
  path: Float32Array<ArrayBuffer>;
  paint: Float32Array<ArrayBuffer>;
  condition: Float32Array<ArrayBuffer>;
  left: Float32Array;
  skinIndex: Float32Array;
  skinWeight: Float32Array;
}

/** One tube, drawn once for each of them. */
export function ropeMesh(
  hanging: Hanging,
  look: FurLook,
): {
  mesh: THREE.SkinnedMesh;
  path: THREE.DataTexture;
  paint: THREE.DataTexture;
  condition: THREE.DataTexture;
  left: THREE.InstancedBufferAttribute;
} {
  const n = hanging.left.length / 3;
  const picture = (data: Float32Array<ArrayBuffer>): THREE.DataTexture => {
    const t = new THREE.DataTexture(
      data,
      K,
      n,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    t.needsUpdate = true;
    return t;
  };
  const path = picture(hanging.path);
  const paint = picture(hanging.paint);
  const condition = picture(hanging.condition);
  const geo = new THREE.InstancedBufferGeometry();
  const tube = new THREE.CylinderGeometry(1, 1, 1, ROPES.sides, K, true);
  tube.translate(0, 0.5, 0);
  // Its own rings, closer together at the end to round it off.
  const p = tube.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, 1 - (1 - p.getY(i)) ** 1.35);
  }
  geo.index = tube.index;
  geo.setAttribute("position", p);
  const left = new THREE.InstancedBufferAttribute(hanging.left, 3);
  geo.setAttribute("rope", left);
  for (const name of ["skinIndex", "skinWeight"] as const) {
    geo.setAttribute(
      name,
      new THREE.InstancedBufferAttribute(hanging[name], 4),
    );
  }
  geo.instanceCount = n;
  const uniforms = {
    uPath: {value: path},
    uPaint: {value: paint},
    uCondition: {value: condition},
    uNoise: look.uNoise,
  };
  const mesh = new THREE.SkinnedMesh(geo, ropeMaterial(uniforms));
  mesh.customDepthMaterial = ropeShadow(uniforms);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return {mesh, path, paint, condition, left};
}

/** Ropes back out of a saved dog: see Ropes.lines(). */
export function ropesFrom(
  geo: THREE.BufferGeometry,
  look: FurLook,
): ReturnType<typeof ropeMesh> {
  const {attributes: from} = geo;
  const total = from.position.count;
  const each = (
    name: string,
    size: number,
    every: number,
  ): Float32Array<ArrayBuffer> => {
    const out = new Float32Array((total / every) * 4 * (size / 4));
    for (let i = 0; i < total / every; i++) {
      for (let q = 0; q < size; q++) {
        out[i * size + q] =
          q < from[name].itemSize ? from[name].getComponent(i * every, q) : 1;
      }
    }
    return out;
  };
  return ropeMesh(
    {
      path: each("position", 4, 1),
      paint: each("color", 4, 1),
      condition: each("_condition", 4, 1),
      left: each("_rope", 3, K),
      skinIndex: each("skinIndex", 4, K),
      skinWeight: each("skinWeight", 4, K),
    },
    look,
  );
}

/** Where each rope is, for one to be hung just the same again. */
export interface RopesKept {
  /** Which bit of the dog each grows from. */
  roots: Uint32Array;
  fat: Float32Array;
  /** A number of its own. */
  own: Float32Array;
  floor: Float32Array;
  /** Every knot of it, with nothing tied round the dog. */
  path: Float32Array;
}

/** The coat of a dog like a mop: hundreds of ropes of felt, each lying down
 *  over the dog as far as it goes, and then hanging. The short hair under them
 *  is the ordinary fur. */
export class Ropes {
  readonly mesh: THREE.SkinnedMesh;
  private readonly count: number;
  /** Where each knot of each rope hangs, and where it has swung to. */
  private readonly rest: Float32Array<ArrayBuffer>;
  /** The same, with nothing tied round the dog. */
  private readonly free: Float32Array;
  private readonly path: THREE.DataTexture;
  private readonly paint: THREE.DataTexture;
  private readonly condition: THREE.DataTexture;
  /** Which bit of the dog each knot is lying on. What is done to that bit is
   *  done to the rope there. */
  private readonly over: Uint32Array;
  /** How far down each can go before it is on the floor. */
  private readonly floor: Float32Array;
  private readonly roots: ReadonlyArray<number>;
  private readonly left: THREE.InstancedBufferAttribute;
  private seen = {hair: -1, bend: -1};

  constructor(
    private readonly groom: Groom,
    frame: Frame,
    look: FurLook,
    kept?: RopesKept,
  ) {
    const {rest, over, floor, roots} = kept
      ? this.rehang(kept)
      : this.hang(frame);
    this.roots = roots;
    this.rest = rest;
    this.free = rest.slice();
    this.over = over;
    this.floor = floor;
    this.count = roots.length;
    const n = this.count;
    const left = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      left[i * 3] = 1;
      left[i * 3 + 1] =
        kept?.fat[i] ?? ROPES.fat * (0.75 + Math.random() * 0.6);
      left[i * 3 + 2] = kept?.own[i] ?? Math.random();
    }
    const {skinIndex, skinWeight} = groom.geo.attributes;
    const hung = (
      from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
    ): Float32Array<ArrayBuffer> =>
      Float32Array.from(
        {length: n * 4},
        (_, i) => from.array[roots[i >> 2] * 4 + (i & 3)],
      );
    const made = ropeMesh(
      {
        path: rest.slice(),
        paint: new Float32Array(n * K * 4),
        condition: new Float32Array(n * K * 4),
        left,
        skinIndex: hung(skinIndex as THREE.BufferAttribute),
        skinWeight: hung(skinWeight as THREE.BufferAttribute),
      },
      look,
    );
    this.mesh = made.mesh;
    this.path = made.path;
    this.paint = made.paint;
    this.condition = made.condition;
    this.left = made.left;
    this.update();
  }

  keep(): RopesKept {
    const {roots, left, floor, free, count} = this;
    const each = (q: number): Float32Array =>
      Float32Array.from({length: count}, (_, i) => left.getComponent(i, q));
    return {
      roots: Uint32Array.from(roots),
      fat: each(1),
      own: each(2),
      floor,
      path: free.filter((_, i) => i % 4 < 3),
    };
  }

  /** Puts them back where they were. */
  private rehang({roots, floor, path}: RopesKept): ReturnType<Ropes["hang"]> {
    const skin = this.groom.geo.attributes.position.array;
    const body = new Grid(skin, 0.045);
    for (let i = 0; i < this.groom.count; i++) {
      body.add(i);
    }
    const n = path.length / 3;
    const rest = new Float32Array(n * 4);
    const over = new Uint32Array(n);
    const p = new V();
    for (let i = 0; i < n; i++) {
      p.fromArray(path, i * 3);
      rest.set([p.x, p.y, p.z, 1], i * 4);
      const nth = body.near(p, 3);
      const root = i % K === 0;
      over[i] = nth >= 0 ? nth : root ? roots[i / K] : over[i - 1];
    }
    return {rest, over, floor, roots: [...roots]};
  }

  /** Lets go of every one at its root and sees where it falls. */
  private hang(frame: Frame): {
    rest: Float32Array<ArrayBuffer>;
    over: Uint32Array;
    floor: Float32Array;
    roots: Array<number>;
  } {
    const {groom} = this;
    const skin = groom.geo.attributes.position.array;
    const {outward, lie, first, count} = groom;
    const body = new Grid(skin, 0.045);
    for (let i = 0; i < count; i++) {
      body.add(i);
    }
    const order = Array.from({length: count}, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const planted = new Grid(skin, ROPES.apart);
    const {eye, nose} = frame;
    const keepClear = [
      {at: new V(eye.x, eye.y, eye.z + 0.025), r: ROPES.eye},
      {at: new V(-eye.x, eye.y, eye.z + 0.025), r: ROPES.eye},
      {at: new V(...nose), r: ROPES.nose},
    ];
    const roots: Array<number> = [];
    const rest: Array<number> = [];
    const over: Array<number> = [];
    const floor: Array<number> = [];
    const [p, d, v, w, was] = [new V(), new V(), new V(), new V(), new V()];
    for (const root of order) {
      if (first[root * 2] < ROPES.least) {
        continue;
      }
      p.fromArray(skin, root * 3);
      const by = planted.near(p);
      if (by >= 0 && v.fromArray(skin, by * 3).distanceTo(p) < ROPES.apart) {
        continue;
      }
      const long = first[root * 2] * ROPES.long * (0.72 + Math.random() * 0.5);
      const step = (long * ROPES.grown) / (K - 1);
      // How many ropes deep it lies.
      const deep = ROPES.fat * (0.6 + Math.random() * 3);
      const stray = new V().randomDirection().multiplyScalar(ROPES.stray);
      d.fromArray(outward, root * 3)
        .multiplyScalar(0.55)
        .add(v.fromArray(lie, root * 3))
        .add(stray)
        .normalize();
      const line: Array<number> = [];
      const on: Array<number> = [];
      let reach = 1;
      let clear = true;
      for (let k = 0; k < K; k++) {
        const nth = body.near(p, 3);
        on.push(nth >= 0 ? nth : (on[on.length - 1] ?? root));
        line.push(p.x, p.y, p.z, 1);
        clear &&= keepClear.every(c => c.at.distanceTo(p) > c.r);
        was.copy(p);
        d.y -= ROPES.heavy;
        d.addScaledVector(stray, 0.35).normalize();
        p.addScaledVector(d, step);
        // Not through the dog, but out over it.
        for (let go = 0; go < 2; go++) {
          const at = body.near(p, 2);
          if (at < 0) {
            break;
          }
          w.fromArray(outward, at * 3);
          const out = v
            .copy(p)
            .sub(w.clone().fromArray(skin, at * 3))
            .dot(w);
          const want = deep * Math.min(1, (k + 1) / 2);
          if (out < want) {
            p.addScaledVector(w, want - out);
          }
        }
        d.copy(p).sub(was).normalize();
        if (p.y < ROPES.fat * 1.5) {
          p.y = ROPES.fat * 1.5;
          reach = Math.min(reach, (k + 1) / (K - 1));
        }
      }
      if (!clear) {
        continue;
      }
      planted.add(root);
      roots.push(root);
      rest.push(...line);
      over.push(...on);
      floor.push(reach);
    }
    return {
      rest: Float32Array.from(rest),
      over: Uint32Array.from(over),
      floor: Float32Array.from(floor),
      roots,
    };
  }

  /** Every knot there still is, and which bit of the dog its rope grows from:
   *  as they hang with nothing tied round them. */
  each(tell: (x: number, y: number, z: number, root: number) => void): void {
    const {free, roots, left, count} = this;
    for (let i = 0; i < count; i++) {
      const last = Math.floor(left.getX(i) * (K - 1));
      for (let k = 0; k <= last && k < K && last > 0; k++) {
        const o = (i * K + k) * 4;
        tell(free[o], free[o + 1], free[o + 2], roots[i]);
      }
    }
  }

  /** Fewer, for a tablet that cannot keep up. They were planted in no order,
   *  so leaving out the last of them leaves no bald patch. */
  thin(share: number): void {
    const geo = this.mesh.geometry as THREE.InstancedBufferGeometry;
    geo.instanceCount = Math.round(this.count * share);
  }

  /** Catches up with whatever has been done to the coat. */
  update(): void {
    const {groom, seen} = this;
    const {hair, bend} = groom.geo.attributes as Record<
      string,
      THREE.BufferAttribute
    >;
    if (hair.version !== seen.hair) {
      seen.hair = hair.version;
      this.groomed();
    }
    if (bend.version !== seen.bend) {
      seen.bend = bend.version;
      this.swing();
    }
  }

  private groomed(): void {
    const {over, count, left, floor} = this;
    const {hair, first, state} = this.groom;
    const colour = this.groom.geo.attributes.color.array;
    const paint = this.paint.image.data as unknown as Float32Array;
    const condition = this.condition.image.data as unknown as Float32Array;
    for (let i = 0; i < count; i++) {
      // Cut off wherever it was cut: at the root, or lower down.
      let most = floor[i];
      for (let k = 0; k < K; k++) {
        const o = i * K + k;
        const n = over[o];
        const whole = Math.max(0.001, first[n * 2]);
        const now = hair[n * 2];
        // All gone by the time it is trimmed down to fluff.
        const fluff = this.groom.fluffAt(n) * 1.15;
        const rope =
          now > whole
            ? now / whole
            : Math.max(0, (now - fluff) / (whole - fluff));
        most = Math.min(most, k / (K - 1) + rope / ROPES.grown);
        for (let q = 0; q < 3; q++) {
          paint[o * 4 + q] = colour[n * 3 + q];
        }
        for (let q = 0; q < 4; q++) {
          condition[o * 4 + q] = state[n * 4 + q];
        }
      }
      left.setX(i, most);
    }
    left.needsUpdate = true;
    this.paint.needsUpdate = true;
    this.condition.needsUpdate = true;
  }

  /** Pulls them in under whatever is tied round the dog. */
  cinch(rings: ReadonlyArray<Ring>): void {
    const {rest, free} = this;
    rest.set(free);
    const [p, v] = [new V(), new V()];
    for (const {mid, axis, loop} of rings) {
      const ways = loop.map(q => q.clone().sub(mid));
      const far = ways.map(q => q.length());
      ways.forEach(q => q.normalize());
      for (let o = 0; o < rest.length; o += 4) {
        p.fromArray(rest, o).sub(mid);
        const up = p.dot(axis);
        if (Math.abs(up) > ROPES.pinch) {
          continue;
        }
        p.addScaledVector(axis, -up);
        const r = p.length();
        v.copy(p).divideScalar(r || 1);
        let most = -1;
        let at = 0;
        ways.forEach((q, i) => {
          const d = q.dot(v);
          if (d > most) {
            most = d;
            at = i;
          }
        });
        const tight = far[at] - ROPES.fat * 1.3;
        if (r > tight && r < far[at] + ROPES.loose) {
          const u = Math.max(0, Math.abs(up) / ROPES.pinch - 0.25) / 0.75;
          const by = (tight - r) * (1 - u * u * (3 - 2 * u));
          rest[o] += v.x * by;
          rest[o + 1] += v.y * by;
          rest[o + 2] += v.z * by;
        }
      }
    }
    this.swing();
  }

  /** The end of a rope swings furthest, and each bit follows the bit above. */
  private swing(): void {
    const {over, count, rest} = this;
    const bend = this.groom.geo.attributes.bend.array;
    const path = this.path.image.data as unknown as Float32Array;
    const now = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      now.fill(0);
      for (let k = 0; k < K; k++) {
        const o = (i * K + k) * 4;
        const n = over[i * K + k] * 3;
        for (let q = 0; q < 3; q++) {
          now[q] += bend[n + q] * (k / K) * ROPES.swing;
          path[o + q] = rest[o + q] + now[q];
        }
        path[o + 1] = Math.max(path[o + 1], ROPES.fat);
      }
    }
    this.path.needsUpdate = true;
  }

  /** The bit of the dog that the rope along a line is hanging from: they hang
   *  well below it, where there is no dog to touch. The line has to be as the
   *  standing dog has it. */
  under(ray: THREE.Ray): {spot: number; at: THREE.Vector3} | null {
    const {rest, over, count, left} = this;
    const p = new V();
    let first = Infinity;
    let best = -1;
    for (let i = 0; i < count; i++) {
      const last = Math.floor(left.getX(i) * (K - 1));
      for (let k = 1; k <= last; k++) {
        const o = i * K + k;
        p.fromArray(rest, o * 4).sub(ray.origin);
        const t = p.dot(ray.direction);
        if (
          t > 0 &&
          t < first &&
          p.lengthSq() - t * t < (ROPES.fat * 2.2) ** 2
        ) {
          first = t;
          best = o;
        }
      }
    }
    return best < 0
      ? null
      : {spot: over[best], at: new V().fromArray(rest, best * 4)};
  }

  /** All of it in a shape that a file can hold: a line down each rope. */
  lines(): THREE.LineSegments {
    const {count, left, mesh} = this;
    const n = count * K;
    const {skinIndex, skinWeight} = mesh.geometry.attributes;
    const geo = new THREE.BufferGeometry();
    const four = (t: THREE.DataTexture): Float32Array =>
      t.image.data as unknown as Float32Array;
    const set = (
      name: string,
      size: number,
      at: (i: number, q: number) => number,
      whole = false,
    ): void => {
      const to = new (whole ? Uint16Array : Float32Array)(n * size);
      for (let i = 0; i < n; i++) {
        for (let q = 0; q < size; q++) {
          to[i * size + q] = at(i, q);
        }
      }
      geo.setAttribute(name, new THREE.BufferAttribute(to, size));
    };
    const rope = (i: number): number => Math.floor(i / K);
    set("position", 3, (i, q) => four(this.path)[i * 4 + q]);
    set("color", 3, (i, q) => four(this.paint)[i * 4 + q]);
    set("condition", 4, (i, q) => four(this.condition)[i * 4 + q]);
    set("rope", 3, (i, q) => left.array[rope(i) * 3 + q]);
    set("skinIndex", 4, (i, q) => skinIndex.array[rope(i) * 4 + q], true);
    set("skinWeight", 4, (i, q) => skinWeight.array[rope(i) * 4 + q]);
    const index: Array<number> = [];
    for (let i = 0; i < n; i++) {
      if (i % K < K - 1) {
        index.push(i, i + 1);
      }
    }
    geo.setIndex(index);
    return new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({vertexColors: true}),
    );
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.path.dispose();
    this.paint.dispose();
    this.condition.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial!.dispose();
  }
}

/** What colour each bit of a rope is, before there is any light on it. */
export const ROPE_PAINT = /* glsl */ `float felt = texture(uNoise, vec3(vOwn * 7.0, vDown * 0.13, vOwn * 3.0)).g;
         float fluff = texture(uNoise, vec3(vOwn * 5.0, vDown * 0.35, vOwn)).b;
         float wet = vCondition.x;
         float soap = smoothstep(0.03, 0.45, vCondition.y);
         diffuseColor.rgb = vPaint;
         float mud = smoothstep(0.62 - vCondition.z * 0.42, 0.72 - vCondition.z * 0.3, fluff * 0.6 + felt * 0.4)
           * step(0.02, vCondition.z);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.062, 0.03), mud * 0.85);
         // No two the same, and in the shade up where they are thickest.
         diffuseColor.rgb *= mix(vec3(0.8, 0.79, 0.82), vec3(1.08, 1.05, 1.0), fract(vOwn * 17.0));
         diffuseColor.rgb *= 0.86 + 0.2 * felt;
         diffuseColor.rgb *= mix(1.0, 0.58, wet * (1.0 - soap));
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), soap);`;

type Uniforms = Record<string, {value: unknown}>;

function ropeMaterial(uniforms: Uniforms): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${ROPE_VERTEX}`)
      .replace(
        "#include <beginnormal_vertex>",
        `${HANG}\nvec3 objectNormal = round;`,
      )
      .replace(
        "#include <begin_vertex>",
        "vec3 transformed = middle + round * girth;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vPaint;
         varying vec4 vCondition;
         varying float vDown;
         varying float vOwn;
         uniform highp sampler3D uNoise;`,
      )
      .replace("#include <color_fragment>", ROPE_PAINT)
      .replace(
        "#include <opaque_fragment>",
        `float dab = 0.25 + 0.5 * fluff;
         ${PAINT_LIGHT}
         // The edges of each are darker, or they would all run together.
         float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
         outgoingLight *= 1.0 - 0.6 * edge * edge;
         // Pale felt lets a good deal of light through, even in the shade.
         outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(0.8, 0.72, 0.6), 0.34);
         #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => "pet-ropes";
  return mat;
}

function ropeShadow(uniforms: Uniforms): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${ROPE_VERTEX}`)
      .replace(
        "#include <begin_vertex>",
        `${HANG}\nvec3 transformed = middle + round * girth;`,
      );
  };
  mat.customProgramCacheKey = () => "pet-ropes-shadow";
  return mat;
}
