import * as THREE from "three";
import {BAKERY} from "../config";
import type {Wear} from "../person/gloves";
import {Arms, WRIST} from "../pub/arms";
import {Bits} from "./bits";
import {glsl} from "./bowl";
import {type Asks, type Finger, type Meal, meets} from "./cook";
import {cooks} from "./food";
import type {KitchenSound} from "./kitchenSound";

// Once it is cooked it is there to be eaten. They cut it up with a knife, however
// they like, and then their own two hands come and take a piece of it up to their
// mouth. Nothing that was made is made again for that: each piece is all of it
// over again, and only what is on its side of every cut is drawn.

const E = BAKERY.eating;
const PLATE = BAKERY.views.plate.at;
/** As many as are ever cut, and one more for what has been bitten off. It is
 *  always the same number, as another would have to be got ready for. */
const PLANES = E.cuts + 1;
const HALF = 0.165;
const EACH = 0.005;

interface Cut {
  x: number;
  z: number;
  /** Which way is out of it, to the one side. */
  nx: number;
  nz: number;
}

/** The knife going the rest of the way by itself. */
interface Slicing {
  cut: Cut;
  from: THREE.Vector3;
  to: THREE.Vector3;
  gone: number;
}

interface Piece {
  group: THREE.Group;
  /** Which side of each cut it is on. */
  sides: ReadonlyArray<number>;
  planes: Array<THREE.Plane>;
  middle: THREE.Vector3;
  /** From the middle of it out to either side, and how tall it is. */
  wide: number;
  tall: number;
  home: THREE.Vector3;
}

const spot = new THREE.Vector3();
const away = new THREE.Vector3();
const ball = new THREE.Sphere();
const UP = new THREE.Vector3(0, 1, 0);
const twist = new THREE.Quaternion();

/** With its edge at nothing, and the handle along +x from there. */
export function knife(): THREE.Group {
  const g = new THREE.Group();
  const line = new THREE.Shape();
  line.moveTo(-0.075, 0);
  line.quadraticCurveTo(-0.07, 0.013, -0.04, 0.0165);
  line.lineTo(0.065, 0.017);
  line.lineTo(0.065, 0);
  line.lineTo(-0.075, 0);
  const blade = new THREE.Mesh(
    new THREE.ExtrudeGeometry(line, {
      depth: 0.0014,
      bevelEnabled: false,
      curveSegments: 14,
    }).translate(0, 0, -0.0007),
    new THREE.MeshStandardMaterial({
      color: 0xdfe3e5,
      roughness: 0.18,
      metalness: 0.9,
    }),
  );
  const hand = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0082, 0.075, 8, 18).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({color: 0x3f2a1c, roughness: 0.45}),
  );
  hand.scale.z = 0.7;
  hand.position.set(0.11, 0.0105, 0);
  for (const one of [blade, hand]) {
    one.material.transparent = true;
    one.renderOrder = 6;
    one.castShadow = true;
    g.add(one);
  }
  return g;
}

/** How many places there are along the line that shows where it will be cut, and
 *  how wide that is, metres. */
const MARKS = 60;
const LINE = 0.0028;

/** Dashes, to be laid over the food: dark ones, and white ones in those, or they
 *  would not show on icing or not on chocolate. */
function dashes(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(MARKS * 24), 3),
  );
  const shade = new Float32Array(MARKS * 24).fill(1);
  shade.fill(0.06, 0, MARKS * 12);
  shape.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  const index: Array<number> = [];
  for (let k = 0; k < MARKS * 8; k += 4) {
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  shape.setIndex(index);
  const mesh = new THREE.Mesh(
    shape,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      toneMapped: false,
      // Over whatever is on it, but for the knife.
      transparent: true,
      depthTest: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  return mesh;
}

export class Eating {
  readonly group = new THREE.Group();
  asks: Asks = {view: "plate", hint: ""};
  /** Every bit of it is gone. */
  over = false;
  readonly cuts: Array<Cut> = [];
  pieces: Array<Piece> = [];
  private readonly found: Array<THREE.Mesh> = [];
  private readonly mine: Array<THREE.Material> = [];
  private readonly knife = knife();
  private readonly at = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private readonly crumbs: Bits;
  private cutting = false;
  private slicing: Slicing | null = null;
  private readonly line = dashes();
  /** Which pieces have been had, by which side of the cuts there were then. */
  private readonly eaten: Array<string> = [];
  /** What is left of it: the middle, which way it is long, how far it is from
   *  there to its ends, and nothing for that if it is as good as round. */
  private readonly left = {x: 0, z: 0, ax: 1, az: 0, long: 0};
  private entered = false;
  private clock = 0;
  private turned = 0.5;
  /** The one they have, how long for, and bites that have been had of it. */
  private held: Piece | null = null;
  private since = 0;
  private bites = 0;
  private wanted = 0;
  private ended = -1;

  constructor(
    private readonly meal: Meal,
    private readonly hands: Hands,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly sound: KitchenSound,
  ) {
    for (const part of meal.parts) {
      part.updateWorldMatrix(true, true);
      part.traverseVisible(one => {
        if (
          one instanceof THREE.Mesh &&
          !(one instanceof THREE.InstancedMesh && one.count === 0)
        ) {
          this.found.push(one);
        }
      });
    }
    this.crumbs = new Bits(
      {
        shape: new THREE.IcosahedronGeometry(0.0021, 0),
        r: 0.002,
        bounce: 0.15,
        most: 90,
      },
      (x, _y, z) => ({
        y: Math.hypot(x - PLATE[0], z - PLATE[2]) < 0.15 ? 0.011 : 0,
      }),
    );
    this.knife.visible = false;
    this.group.add(this.knife, this.crumbs.mesh, this.line);
    this.measure();
    for (const cut of meal.cuts ?? []) {
      this.cuts.push(cut);
    }
    if (this.cuts.length) {
      this.divide();
    }
  }

  down(finger: Finger): void {
    // One that is still on its way is done with, for somebody quick.
    this.finish();
    if (
      this.held ||
      this.meal.cuts ||
      this.ended >= 0 ||
      this.cuts.length >= E.cuts
    ) {
      return;
    }
    this.cutting = true;
    this.entered = false;
    this.aim(finger);
    this.start.copy(this.at);
    this.knife.visible = true;
  }

  move(finger: Finger): void {
    if (!this.cutting) {
      return;
    }
    this.aim(finger);
    const {at, start} = this;
    const on = this.there(at.x, at.z);
    this.entered ||= on;
    if (this.entered && !on && at.distanceTo(start) > E.least) {
      // Right through, and out at the other side.
      this.cut();
    }
  }

  up(): void {
    if (this.cutting) {
      this.cut();
    }
  }

  /** Another bite. */
  eat(): void {
    this.wanted = Math.min(2, this.wanted + 1);
  }

  private aim(finger: Finger): void {
    const at = meets(finger.ray, (x, z) => this.meal.lies(x, z) ?? 0.011);
    if (at) {
      this.at.copy(at);
    }
  }

  /** Whether there is any of it there still. */
  private there(x: number, z: number): boolean {
    return this.meal.lies(x, z) !== null && !this.had(this.sideOf(x, z));
  }

  private sideOf(x: number, z: number): string {
    return this.cuts
      .map(c => ((x - c.x) * c.nx + (z - c.z) * c.nz > 0 ? "+" : "-"))
      .join("");
  }

  private had(key: string): boolean {
    return this.eaten.some(one => key.startsWith(one));
  }

  private measure(): void {
    const all: Array<[number, number]> = [];
    for (let x = -HALF; x <= HALF; x += EACH) {
      for (let z = -HALF; z <= HALF; z += EACH) {
        if (this.there(PLATE[0] + x, PLATE[2] + z)) {
          all.push([PLATE[0] + x, PLATE[2] + z]);
        }
      }
    }
    if (!all.length) {
      return;
    }
    const {left} = this;
    const mean = (of: (x: number, z: number) => number): number =>
      all.reduce((sum, [x, z]) => sum + of(x, z), 0) / all.length;
    left.x = mean(x => x);
    left.z = mean((_x, z) => z);
    const xx = mean(x => (x - left.x) ** 2);
    const zz = mean((_x, z) => (z - left.z) ** 2);
    const xz = mean((x, z) => (x - left.x) * (z - left.z));
    const turn = Math.atan2(2 * xz, xx - zz) / 2;
    [left.ax, left.az] = [Math.cos(turn), Math.sin(turn)];
    const off = Math.hypot((xx - zz) / 2, xz);
    const [more, less] = [(xx + zz) / 2 + off, (xx + zz) / 2 - off];
    left.long =
      more > less * 2
        ? Math.max(
            ...all.map(([x, z]) =>
              Math.abs((x - left.x) * left.ax + (z - left.z) * left.az),
            ),
          )
        : 0;
  }

  /** Where it would be cut for what the finger has done so far. It need not be
   *  done well: it is as likely to be somebody of four. */
  private meant(): Cut | null {
    const {at, start, left} = this;
    const [dx, dz] = [at.x - start.x, at.z - start.z];
    const long = Math.hypot(dx, dz);
    if (long < E.tap) {
      return left.long ? this.across() : this.through();
    }
    const cut = {x: start.x, z: start.z, nx: -dz / long, nz: dx / long};
    const off = (left.x - cut.x) * cut.nx + (left.z - cut.z) * cut.nz;
    if (Math.abs(off) < E.middle || !this.ends(cut)) {
      [cut.x, cut.z] = [left.x, left.z];
    }
    // The same one twice is no cut at all.
    const again = this.cuts.some(
      c =>
        Math.abs(c.nx * cut.nx + c.nz * cut.nz) > 0.995 &&
        Math.abs((c.x - left.x) * c.nx + (c.z - left.z) * c.nz) < 0.006 &&
        Math.abs((cut.x - left.x) * cut.nx + (cut.z - left.z) * cut.nz) < 0.006,
    );
    return again ? null : cut;
  }

  /** A tap on something round: right through the middle from there, or if it is
   *  cut that way already, where the biggest piece is. */
  private through(): Cut {
    const {at, left, cuts} = this;
    const [x, z] = [at.x - left.x, at.z - left.z];
    const half = (a: number): number => ((a % Math.PI) + Math.PI) % Math.PI;
    let way =
      Math.hypot(x, z) < E.middle ? Math.PI / 2 : half(Math.atan2(z, x));
    const ways = cuts
      .map(c => half(Math.atan2(-c.nx, c.nz)))
      .sort((a, b) => a - b);
    const near = ways.some(w => {
      const off = half(w - way);
      return Math.min(off, Math.PI - off) < 0.3;
    });
    if (near) {
      let most = 0;
      ways.forEach((w, k) => {
        const gap = (ways[k + 1] ?? ways[0] + Math.PI) - w;
        if (gap > most + 1e-3) {
          most = gap;
          way = w + gap / 2;
        }
      });
    }
    return {x: left.x, z: left.z, nx: -Math.sin(way), nz: Math.cos(way)};
  }

  /** And on something long: a slice off it, straight across. */
  private across(): Cut {
    const {at, left, cuts} = this;
    const {ax, az, long} = left;
    const along = (p: {x: number; z: number}): number =>
      (p.x - left.x) * ax + (p.z - left.z) * az;
    const end = long * 0.86;
    let s = THREE.MathUtils.clamp(along(at), -end, end);
    const there = cuts
      .filter(c => Math.abs(c.nx * ax + c.nz * az) > 0.8)
      .map(along);
    if (there.some(o => Math.abs(o - s) < 0.012)) {
      const all = [-long, ...there, long].sort((a, b) => a - b);
      let most = 0;
      all.slice(1).forEach((o, k) => {
        if (o - all[k] > most + 1e-4) {
          most = o - all[k];
          s = (o + all[k]) / 2;
        }
      });
    }
    return {x: left.x + ax * s, z: left.z + az * s, nx: ax, nz: az};
  }

  /** Where a cut goes in and comes out, along it. Nothing if it is past it. */
  private ends(c: Cut): [number, number] | null {
    let [first, last, many] = [0, 0, 0];
    for (let s = -0.34; s < 0.34; s += EACH) {
      if (this.there(c.x - c.nz * s, c.z + c.nx * s)) {
        first = many++ ? first : s;
        last = s;
      }
    }
    return many < 3 ? null : [first, last];
  }

  /** All the way along, as nobody means to stop half way. The knife does by
   *  itself what the finger has not. */
  private cut(): void {
    const {at, start} = this;
    this.cutting = false;
    const cut = this.meant();
    const ends = cut && this.ends(cut);
    if (!cut || !ends) {
      return;
    }
    const along = (p: THREE.Vector3): number =>
      -(p.x - cut.x) * cut.nz + (p.z - cut.z) * cut.nx;
    const tapped = at.distanceTo(start) < E.tap;
    const back = tapped
      ? along(at) > (ends[0] + ends[1]) / 2
      : along(at) < along(start);
    const [far, near] = back
      ? [ends[0] - 0.01, ends[1] + 0.01]
      : [ends[1] + 0.01, ends[0] - 0.01];
    const on = (s: number): THREE.Vector3 =>
      new THREE.Vector3(cut.x - cut.nz * s, 0.011, cut.z + cut.nx * s);
    const now = tapped ? near : along(at);
    const past = back ? now <= far : now >= far;
    this.slicing = {cut, from: on(past ? far : now), to: on(far), gone: 0};
    start.copy(on(near));
    this.entered = true;
    if (past) {
      this.finish();
    }
  }

  /** And it is in two. */
  private finish(): void {
    const {slicing, meal} = this;
    if (!slicing) {
      return;
    }
    this.slicing = null;
    const {cut} = slicing;
    const [a, b] = this.ends(cut) ?? [0, 0];
    this.cuts.push(cut);
    this.sound.slice();
    this.divide();
    for (let k = 0; k < 12; k++) {
      const s = a + Math.random() * (b - a);
      const [x, z] = [cut.x - cut.nz * s, cut.z + cut.nx * s];
      this.crumb(spot.set(x, meal.lies(x, z) ?? 0.02, z), 0.25);
    }
  }

  /** Shows where it is about to be cut. */
  private mark(): void {
    const {line, meal} = this;
    const cut = this.slicing?.cut ?? (this.cutting ? this.meant() : null);
    line.visible = cut !== null;
    if (!cut) {
      return;
    }
    const at = line.geometry.getAttribute("position");
    for (let n = 0; n < MARKS * 2; n++) {
      const inner = n >= MARKS;
      const wide = inner ? LINE / 2 : LINE;
      const more = inner ? 0 : LINE / 2;
      const ends = [0, 1].map(end => {
        // A dash, and then a bit of nothing.
        const s =
          (((n % MARKS) + end * 0.6) / MARKS - 0.5) * 0.66 +
          (end ? more : -more);
        const [x, z] = [cut.x - cut.nz * s, cut.z + cut.nx * s];
        return {x, z, y: this.there(x, z) ? meal.lies(x, z)! : null};
      });
      // Not down to nowhere off the edge of it: all in one place is not drawn.
      const on = ends.every(({y}) => y !== null);
      for (let v = 0; v < 4; v++) {
        const {x, y, z} = ends[v >> 1];
        const out = v % 2 ? -wide : wide;
        at.setXYZ(
          n * 4 + v,
          on ? x + cut.nx * out : 0,
          on ? y! + 0.0015 : 0,
          on ? z + cut.nz * out : 0,
        );
      }
    }
    at.needsUpdate = true;
  }

  private crumb(from: THREE.Vector3, fast: number): void {
    away.set(
      (Math.random() - 0.5) * fast,
      Math.random() * fast,
      (Math.random() - 0.5) * fast,
    );
    this.crumbs.drop(
      from,
      away,
      this.meal.inside ?? 0xf7efdc,
      0.6 + Math.random() * 0.8,
    );
  }

  private clear(): void {
    for (const {group} of this.pieces) {
      this.group.remove(group);
    }
    this.mine.splice(0).forEach(m => m.dispose());
    this.pieces = [];
  }

  /** What is on each side of all of the cuts. */
  private divide(): void {
    const {meal} = this;
    this.clear();
    const sorts = new Map<string, Array<[number, number, number]>>();
    for (let x = -HALF; x <= HALF; x += EACH) {
      for (let z = -HALF; z <= HALF; z += EACH) {
        const [px, pz] = [PLATE[0] + x, PLATE[2] + z];
        const high = meal.lies(px, pz);
        if (high === null) {
          continue;
        }
        const key = this.sideOf(px, pz);
        if (this.had(key)) {
          continue;
        }
        const all = sorts.get(key) ?? [];
        all.push([px, pz, high]);
        sorts.set(key, all);
      }
    }
    for (const [key, all] of sorts) {
      // Less than that and there is nothing there to pick up.
      if (all.length >= 5) {
        this.pieces.push(this.piece(key, all));
      }
    }
    this.found.forEach(one => (one.visible = false));
    this.measure();
  }

  private piece(
    key: string,
    all: ReadonlyArray<[number, number, number]>,
  ): Piece {
    const {cuts, found, meal} = this;
    const sides = [...key].map(c => (c === "+" ? 1 : -1));
    const middle = new THREE.Vector3();
    let tall = 0;
    all.forEach(([x, z, y]) => {
      middle.x += x / all.length;
      middle.z += z / all.length;
      tall = Math.max(tall, y);
    });
    middle.y = (tall + 0.011) / 2;
    const wide = Math.max(...all.map(([x]) => Math.abs(x - middle.x)));
    const planes = Array.from(
      {length: PLANES},
      () => new THREE.Plane(UP.clone(), 9),
    );
    const group = new THREE.Group();
    const worn = new Map<THREE.Material, THREE.Material>();
    const clipped = (m: THREE.Material): THREE.Material => {
      let one = worn.get(m);
      if (!one) {
        one = m.clone();
        // Which a copy does not have by itself.
        one.onBeforeCompile = m.onBeforeCompile;
        one.customProgramCacheKey = m.customProgramCacheKey;
        one.side = THREE.DoubleSide;
        one.clippingPlanes = planes;
        one.clipShadows = true;
        worn.set(m, one);
        this.mine.push(one);
      }
      return one;
    };
    for (const from of found) {
      const many = from instanceof THREE.InstancedMesh;
      if (!many) {
        // Small things are on the one piece or the other, and not on all.
        from.geometry.boundingSphere ?? from.geometry.computeBoundingSphere();
        ball.copy(from.geometry.boundingSphere!).applyMatrix4(from.matrixWorld);
        const out = cuts.some(
          (c, k) =>
            ((ball.center.x - c.x) * c.nx + (ball.center.z - c.z) * c.nz) *
              sides[k] <
            -ball.radius,
        );
        if (out) {
          continue;
        }
      }
      const own: THREE.Material | Array<THREE.Material> = from.material;
      const material = Array.isArray(own) ? own.map(clipped) : clipped(own);
      const one = many
        ? new THREE.InstancedMesh(from.geometry, material, 0)
        : new THREE.Mesh(from.geometry, material);
      if (many && one instanceof THREE.InstancedMesh) {
        one.instanceMatrix = from.instanceMatrix;
        one.instanceColor = from.instanceColor;
        one.count = from.count;
      }
      one.castShadow = from.castShadow;
      one.receiveShadow = from.receiveShadow;
      one.frustumCulled = false;
      one.renderOrder = from.renderOrder;
      one.matrixAutoUpdate = false;
      one.matrix.copy(from.matrixWorld);
      group.add(one);
    }
    if (meal.inside !== null) {
      const {below} = meal;
      const [r, g, b] = new THREE.Color(below?.colour).toArray();
      const {material} = cooks(
        /* glsl */ `
        float n = fMany(vFood * 210.0);
        c *= 0.84 + 0.3 * n;
        float hole = smoothstep(0.62, 0.72, fNoise(vFood * 420.0));
        c *= 1.0 - 0.16 * hole;
        ${
          below
            ? `c = mix(${glsl([r, g, b])} * (0.8 + 0.4 * n), c,
          smoothstep(-0.002, 0.002, vFood.y - ${(below.high - 0.0006).toFixed(4)} + 0.006 * (n - 0.5)));`
            : ""
        }
        if (layers > 1.5) {
          float l = fract(vFood.y / (0.0067)) ;
          c *= mix(0.62, 1.0, smoothstep(0.0, 0.2, l) * (1.0 - smoothstep(0.86, 1.0, l)));
        }`,
        {layers: {value: meal.layers ?? 1}},
        {color: meal.inside, roughness: 0.9, side: THREE.DoubleSide},
      );
      material.clippingPlanes = planes;
      this.mine.push(material);
      cuts.forEach((c, k) => {
        const face = new THREE.Mesh(this.face(c, sides[k]), material);
        face.receiveShadow = true;
        face.frustumCulled = false;
        group.add(face);
      });
    }
    // A little apart, so that it can be seen to be cut.
    const home = new THREE.Vector3(middle.x - PLATE[0], 0, middle.z - PLATE[2]);
    const off = home.length();
    home.multiplyScalar(off > 1e-4 && !meal.cuts ? E.apart / off : 0);
    group.position.copy(home);
    this.group.add(group);
    const piece = {group, sides, planes, middle, wide, tall, home};
    this.place(piece);
    return piece;
  }

  /** The side of it that a cut leaves. */
  private face(c: Cut, side: number): THREE.BufferGeometry {
    const at: Array<number> = [];
    const uv: Array<number> = [];
    const index: Array<number> = [];
    const way: Array<number> = [];
    let was = false;
    for (let s = -0.34; s < 0.34; s += 0.0025) {
      const [x, z] = [
        c.x - c.nz * s + c.nx * side * 0.0003,
        c.z + c.nx * s + c.nz * side * 0.0003,
      ];
      const high = this.meal.lies(x, z);
      if (high === null) {
        was = false;
        continue;
      }
      const n = at.length / 3;
      at.push(x, 0.0112, z, x, high - 0.0004, z);
      uv.push(s, 0, s, high - 0.0116);
      way.push(-c.nx * side, 0, -c.nz * side, -c.nx * side, 0, -c.nz * side);
      if (was) {
        index.push(n - 2, n, n - 1, n, n + 1, n - 1);
      }
      was = true;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(way, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  }

  /** Where it is cut goes along with it. */
  private place(piece: Piece): void {
    const {group, planes, sides} = piece;
    group.updateMatrixWorld();
    this.cuts.forEach((c, k) => {
      planes[k].normal.set(c.nx * sides[k], 0, c.nz * sides[k]);
      planes[k].constant = -(c.x * c.nx + c.z * c.nz) * sides[k];
      planes[k].applyMatrix4(group.matrixWorld);
    });
  }

  step(dt: number): void {
    this.clock += dt;
    this.crumbs.step(dt);
    if (this.wanted > 0) {
      this.cutting = false;
      this.finish();
    }
    this.slice(dt);
    this.mark();
    if (!this.held && this.wanted > 0 && this.ended < 0) {
      if (!this.pieces.length) {
        // All in one go, if that is how they want it.
        this.divide();
      }
      this.wanted--;
      // The nearest of them first.
      this.pieces.sort((a, b) => b.middle.z - a.middle.z);
      this.held = this.pieces.shift() ?? null;
      if (this.held) {
        // Or to cut what is left would bring it back.
        const {sides} = this.held;
        this.eaten.push(sides.map(s => (s > 0 ? "+" : "-")).join(""));
        this.measure();
      }
      this.since = 0;
      this.bites = 0;
    }
    if (this.held) {
      this.lift(this.held, dt);
    } else {
      this.hands.rest();
    }
    if (this.ended >= 0) {
      this.ended += dt;
      this.over = this.ended > 0.9;
    }
    this.tell();
  }

  private slice(dt: number): void {
    const {knife: k, at, start, slicing} = this;
    if (slicing) {
      const {from, to} = slicing;
      slicing.gone += E.speed * dt;
      const far = from.distanceTo(to);
      at.lerpVectors(from, to, Math.min(1, slicing.gone / Math.max(far, 1e-4)));
      if (slicing.gone >= far) {
        this.finish();
      }
    }
    k.visible =
      !this.meal.cuts &&
      !this.held &&
      this.wanted === 0 &&
      this.cuts.length < E.cuts &&
      this.ended < 0;
    if (!this.cutting && !slicing) {
      // Above it, until it is wanted.
      at.lerp(
        spot.set(PLATE[0] + 0.1, 0.1, PLATE[2] - 0.02),
        1 - Math.exp(-5 * dt),
      );
      k.position.copy(at);
      k.rotation.set(0, this.turned, 0);
      return;
    }
    const [dx, dz] = [at.x - start.x, at.z - start.z];
    if (Math.hypot(dx, dz) > 0.012) {
      // The edge of it lies along the cut, whichever way that is gone.
      let to = Math.atan2(-dz, dx);
      to = Math.cos(to - 0.5) < 0 ? to + Math.PI : to;
      const off = Math.atan2(
        Math.sin(to - this.turned),
        Math.cos(to - this.turned),
      );
      this.turned += off * (1 - Math.exp(-16 * dt));
    }
    const saws = 0.007 * Math.sin(this.clock * 24);
    const deep = this.entered ? 0.6 : 0;
    const high = this.meal.lies(at.x, at.z) ?? 0.03;
    k.position.set(
      at.x + Math.cos(this.turned) * saws,
      0.012 + (high - 0.011) * (1 - deep),
      at.z - Math.sin(this.turned) * saws,
    );
    k.rotation.set(0, this.turned, 0);
    if (this.entered) {
      this.sound.pouring(0.12, true);
    }
  }

  /** Up off the plate to their mouth, which is just under where they see from,
   *  and then it is bitten until there is none of it left. */
  private lift(p: Piece, dt: number): void {
    const was = this.since;
    this.since += dt;
    const t = this.since;
    const s = THREE.MathUtils.smoothstep;
    const {camera, hands} = this;
    const up = s(t, E.comes, E.lifted);
    camera.getWorldDirection(away);
    spot
      .copy(camera.position)
      .addScaledVector(away, E.mouth[0])
      .addScaledVector(UP, E.mouth[1]);
    // To and from it a bit with every bite.
    const beat = (t - E.lifted) / E.bite;
    const near = beat > 0 && beat < E.bites ? Math.sin(beat * Math.PI) ** 2 : 0;
    spot.addScaledVector(away, -0.03 * near).y -= 0.008 * near;
    spot.sub(p.middle);
    p.group.position.lerpVectors(p.home, spot, up);
    p.group.position.y += 0.05 * Math.sin(Math.PI * up);
    this.place(p);
    const middle = spot.copy(p.middle).add(p.group.position);
    const held = Math.max(p.wide, 0.026);
    const gone = s(t, E.lifted + E.bite * E.bites, E.ends);
    hands.hold(
      middle,
      held * (1 - 0.35 * (this.bites / E.bites)),
      s(t, 0, E.comes) * (1 - gone),
      camera,
    );
    if (was < E.comes && t >= E.comes) {
      this.sound.pop();
    }
    const now = Math.min(E.bites, Math.floor(beat + 0.5));
    if (now > this.bites) {
      this.bites = now;
      this.sound.munch(now === E.bites);
      // From the near side of it, a third of it at a time.
      for (let k = 0; k < 7; k++) {
        this.crumb(away.copy(middle).add({x: 0, y: -0.01, z: 0.01}), 0.3);
      }
      const plane = p.planes[PLANES - 1];
      const deep = -p.wide + (2 * p.wide * now) / E.bites;
      camera.getWorldDirection(plane.normal).setY(0).normalize();
      plane.constant = -plane.normal.dot(middle) - deep;
      if (now === E.bites) {
        this.group.remove(p.group);
      }
    } else if (this.bites > 0) {
      const plane = p.planes[PLANES - 1];
      const deep = -p.wide + (2 * p.wide * this.bites) / E.bites;
      plane.constant = -plane.normal.dot(middle) - deep;
    }
    if (t > E.ends) {
      this.held = null;
      if (!this.pieces.length) {
        this.ended = 0;
        this.sound.yum();
      }
    }
  }

  private tell(): void {
    const {cuts, meal, held, ended} = this;
    const ready = meal.cuts || cuts.length > 0;
    this.asks = {
      view: "plate",
      hint:
        ended >= 0
          ? "All gone! That was yummy"
          : held
            ? "Yum!"
            : meal.cuts || (ready && cuts.length >= E.cuts)
              ? "Press Eat to have some!"
              : ready
                ? "Cut it again, or press Eat"
                : "Tap it to cut it, or draw a line",
      picks: ready && ended < 0 ? [{id: "munch", art: "😋", says: "Eat"}] : [],
    };
  }

  dispose(): void {
    this.hands.rest();
    this.line.geometry.dispose();
    this.line.material.dispose();
    this.clear();
  }
}

/** Their own, and both of them just alike. */
export class Hands extends Arms {
  private loading: Promise<void> | null = null;

  constructor() {
    super("glass_hand");
    this.arms.visible = false;
  }

  prepare(wear: Wear): Promise<void> {
    this.loading ??= this.load();
    return this.loading.then(() => this.show(wear));
  }

  rest(): void {
    this.arms.visible = false;
  }

  /** Either side of something that is so wide. `here` is how far they have come,
   *  from nowhere to be seen, which is 0, to having hold of it. */
  hold(
    at: THREE.Vector3,
    wide: number,
    here: number,
    camera: THREE.PerspectiveCamera,
  ): void {
    const {left, right, arms} = this;
    arms.visible = here > 0.01;
    if (!left || !right || !arms.visible) {
      return;
    }
    const {grip, turns, tips, shoulders, elbows} = E.hands;
    for (const [arm, side] of [
      [left, -1],
      [right, 1],
    ] as const) {
      const out = 1 - here;
      arm.hand.quaternion
        .setFromAxisAngle(UP, -side * turns)
        .premultiply(twist.setFromAxisAngle(away.set(1, 0, 0), tips));
      arm.hand.position.set(
        at.x + side * (wide - grip[0] + out * 0.12),
        at.y + grip[1] - out * 0.1,
        at.z + grip[2] + out * 0.3,
      );
      const {x, y, z} = camera.position;
      this.reach(
        arm,
        side,
        WRIST.glass,
        [(x + side * shoulders[0]) * side, y + shoulders[1], z + shoulders[2]],
        elbows,
      );
    }
  }
}
