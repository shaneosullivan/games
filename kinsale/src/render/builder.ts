import * as THREE from "three";
import {BAND} from "./lit";
import {LAYER, TILE} from "./surfaces";
import {solids} from "../world/solids";

/** A colour that knows what it is the colour of, so that whatever is drawn
 *  in it comes out in that material: stone, grass, planks. */
export class Paint extends THREE.Color {
  constructor(
    color: THREE.ColorRepresentation,
    readonly layer: number,
  ) {
    super();
    this.set(color);
  }

  override clone(): this {
    return new Paint(this, this.layer) as this;
  }
}

/** A list of numbers that grows, without the eight bytes each that an
 *  ordinary array would spend on them: the town is millions of corners. */
class Store<T extends Float32Array | Int8Array | Uint8Array | Uint32Array> {
  used = 0;
  constructor(
    public data: T,
    private readonly make: (n: number) => T,
  ) {}

  room(n: number): number {
    if (this.used + n > this.data.length) {
      const bigger = this.make(
        Math.max(this.used + n, Math.floor(this.data.length * 1.7)),
      );
      bigger.set(this.data as never);
      this.data = bigger;
    }
    const at = this.used;
    this.used += n;
    return at;
  }

  /** What was gathered, cut to size. It is not kept here as well: that was
   *  another half a gigabyte while the town was being built. */
  done(): T {
    const all = this.data.slice(0, this.used) as T;
    this.data = this.make(0);
    this.used = 0;
    return all;
  }
}
const floats = (): Store<Float32Array> =>
  new Store(new Float32Array(4096), n => new Float32Array(n));

const byte = (v: number): number =>
  v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);

/**
 * Numbers for the graphics card, forgotten here once it has them. The whole
 * town is over half a gigabyte of them, and an iPad that has to hold it twice
 * closes the page. So nothing may read a mesh's corners after it is drawn.
 */
function onCard(
  data: THREE.TypedArray,
  size: number,
  normalized = false,
): THREE.BufferAttribute {
  const attribute = new THREE.BufferAttribute(data, size, normalized);
  attribute.onUpload(() => {
    // three only looks at this again if told that it has changed.
    attribute.array = null as unknown as THREE.TypedArray;
  });
  return attribute;
}

/**
 * Hands meshes to the graphics card now rather than when they are first seen,
 * so that `onCard` can forget them before the next part of town is built.
 * three only does that for things it draws, so they are drawn: onto one pixel.
 * Do it before adding them to anything: they come back belonging to nothing.
 */
export function sendToCard(
  renderer: THREE.WebGLRenderer,
  ...groups: ReadonlyArray<THREE.Object3D>
): void {
  const scene = new THREE.Scene();
  const plain = new THREE.MeshBasicMaterial();
  scene.overrideMaterial = plain;
  const culled: Array<THREE.Object3D> = [];
  for (const group of groups) {
    group.traverse(o => {
      if (o.frustumCulled) {
        o.frustumCulled = false;
        culled.push(o);
      }
    });
  }
  scene.add(...groups);
  const pixel = new THREE.WebGLRenderTarget(1, 1);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(pixel);
  renderer.render(scene, new THREE.PerspectiveCamera());
  renderer.setRenderTarget(before);
  for (const o of culled) {
    o.frustumCulled = true;
  }
  scene.remove(...groups);
  pixel.dispose();
  plain.dispose();
}

export interface TileOptions {
  /** Width of a tile of ground, metres. */
  cell?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Whether it may have roofs in it, for world/solids.ts. */
  roofs?: boolean;
}

/**
 * Gathers triangles for one merged mesh: position, normal, colour, uv, and
 * the four extra numbers the town's material reads (see render/lit.ts).
 *
 * The extra numbers are mostly the same from one face to the next, so they
 * are set once — `wall()` — and stay set. Heights are worked out per corner.
 */
export class MeshBuilder {
  /** Where narrow things standing on this go instead, if they are kept apart
   *  so as to be left out from far off. */
  edges: MeshBuilder | null = null;
  /** If set, faces that start anywhere this says no to are left out. */
  only: ((x: number, z: number) => boolean) | null = null;
  private readonly pos = floats();
  private readonly uv = floats();
  private readonly nor = new Store(new Int8Array(4096), n => new Int8Array(n));
  private readonly col = new Store(
    new Uint8Array(4096),
    n => new Uint8Array(n),
  );
  private readonly aux = new Store(
    new Uint8Array(4096),
    n => new Uint8Array(n),
  );
  private readonly index = new Store(
    new Uint32Array(4096),
    n => new Uint32Array(n),
  );

  private foot = -1e6;
  private eave = 1e6;
  private seed = 0.5;
  private weather = 0;
  private fixed: readonly [number, number] | null = null;

  get triangles(): number {
    return this.index.used / 3;
  }

  /** What is drawn next is a wall standing on the ground at `foot`, with its
   *  eaves at `eave`. `weather` is how dirty it has got, 0..1. */
  wall(foot: number, eave: number, seed: number, weather: number): void {
    this.edges?.wall(foot, eave, seed, weather);
    this.foot = foot;
    this.eave = eave;
    this.seed = seed;
    this.weather = weather;
  }

  /** What is drawn next is just itself: no ground near it and no weather. */
  bare(weather = 0): void {
    this.wall(-1e6, 1e6, 0.5, weather);
  }

  /** Draws something as glass of a given size, metres, with the room behind
   *  it settled by `seed`. */
  pane(width: number, height: number, seed: number, draw: () => void): void {
    const kept = this.seed;
    this.fixed = [width / 8, height / 8];
    this.seed = seed;
    draw();
    this.seed = kept;
    this.fixed = null;
  }

  /** What faces drawn without texture coordinates are made of: laid over
   *  them at its own size, square to whichever way they mostly look. */
  finish: number = LAYER.plain;

  /** Texture coordinates for a face that came without. */
  private lay(
    points: ReadonlyArray<THREE.Vector3Like>,
    n: THREE.Vector3Like,
    layer: number,
  ): Array<[number, number]> {
    const t = TILE[layer] ?? 4;
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    const raw = points.map((p): [number, number] =>
      ay > ax && ay > az
        ? [p.x / t, p.z / t]
        : ax > az
          ? [p.z / t, -p.y / t]
          : [p.x / t, -p.y / t],
    );
    // The second number has to stay inside the layer's own band.
    const low = Math.floor(Math.min(...raw.map(r => r[1])));
    return raw.map(([u, v]) => [u, layer * BAND + 1 + (v - low)]);
  }

  /** A corner by itself, to be joined up with `face`: for sheets, where one
   *  corner belongs to several triangles. */
  point(
    p: THREE.Vector3Like,
    n: THREE.Vector3Like,
    color: THREE.Color,
    uv: readonly [number, number] = AUTO,
  ): number {
    const v = this.pos.used / 3;
    this.corner(p, n, color, uv);
    return v;
  }

  face(a: number, b: number, c: number): void {
    this.link(a, b, c);
  }

  private corner(
    p: THREE.Vector3Like,
    n: THREE.Vector3Like,
    color: THREE.Color,
    uv: readonly [number, number],
  ): void {
    let at = this.pos.room(3);
    this.pos.data[at] = p.x;
    this.pos.data[at + 1] = p.y;
    this.pos.data[at + 2] = p.z;
    at = this.uv.room(2);
    this.uv.data[at] = uv[0];
    this.uv.data[at + 1] = uv[1];
    at = this.nor.room(4);
    // Not Math.hypot: this is run for every corner of everything there is.
    const len = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z) || 1;
    this.nor.data[at] = Math.round((n.x / len) * 127);
    this.nor.data[at + 1] = Math.round((n.y / len) * 127);
    this.nor.data[at + 2] = Math.round((n.z / len) * 127);
    at = this.col.room(4);
    // Square roots: a byte is too coarse for how dark some of these are.
    this.col.data[at] = byte(Math.sqrt(color.r));
    this.col.data[at + 1] = byte(Math.sqrt(color.g));
    this.col.data[at + 2] = byte(Math.sqrt(color.b));
    this.col.data[at + 3] = 255;
    at = this.aux.room(4);
    if (this.fixed) {
      this.aux.data[at] = byte(this.fixed[0]);
      this.aux.data[at + 1] = byte(this.fixed[1]);
    } else {
      this.aux.data[at] = byte((p.y - this.foot) / 16);
      this.aux.data[at + 1] = byte((this.eave - p.y) / 16);
    }
    this.aux.data[at + 2] = byte(this.seed);
    this.aux.data[at + 3] = byte(this.weather);
  }

  private link(a: number, b: number, c: number): void {
    const at = this.index.room(3);
    this.index.data[at] = a;
    this.index.data[at + 1] = b;
    this.index.data[at + 2] = c;
  }

  /**
   * One triangle, wound to face along `n`.
   *
   * Callers say which way a face looks and leave the order of its corners to
   * this: outlines arrive wound either way round, and a wall that comes out
   * inside-out is invisible from the street.
   */
  tri(
    a: THREE.Vector3Like,
    b: THREE.Vector3Like,
    c: THREE.Vector3Like,
    n: THREE.Vector3Like,
    color: THREE.Color,
    uva: readonly [number, number] = AUTO,
    uvb: readonly [number, number] = AUTO,
    uvc: readonly [number, number] = AUTO,
  ): void {
    if (this.only && !this.only(a.x, a.z)) {
      return;
    }
    const layer = color instanceof Paint ? color.layer : this.finish;
    if (uva === AUTO && layer !== LAYER.plain) {
      [uva, uvb, uvc] = this.lay([a, b, c], n, layer);
    }
    const v = this.pos.used / 3;
    this.corner(a, n, color, uva);
    this.corner(b, n, color, uvb);
    this.corner(c, n, color, uvc);
    if (faces(a, b, c, n)) {
      this.link(v, v + 1, v + 2);
    } else {
      this.link(v, v + 2, v + 1);
    }
  }

  /** A triangle whose corners each lean their own way, so that light rolls
   *  smoothly from it to the next. */
  smooth(
    a: THREE.Vector3Like,
    b: THREE.Vector3Like,
    c: THREE.Vector3Like,
    na: THREE.Vector3Like,
    nb: THREE.Vector3Like,
    nc: THREE.Vector3Like,
    color: THREE.Color,
    uva: readonly [number, number] = AUTO,
    uvb: readonly [number, number] = AUTO,
    uvc: readonly [number, number] = AUTO,
  ): void {
    if (this.only && !this.only(a.x, a.z)) {
      return;
    }
    const v = this.pos.used / 3;
    this.corner(a, na, color, uva);
    this.corner(b, nb, color, uvb);
    this.corner(c, nc, color, uvc);
    const n = {
      x: na.x + nb.x + nc.x,
      y: na.y + nb.y + nc.y,
      z: na.z + nb.z + nc.z,
    };
    if (faces(a, b, c, n)) {
      this.link(v, v + 1, v + 2);
    } else {
      this.link(v, v + 2, v + 1);
    }
  }

  /** A flat four-sided face a-b-c-d, corners in order round its edge. */
  quad(
    a: THREE.Vector3Like,
    b: THREE.Vector3Like,
    c: THREE.Vector3Like,
    d: THREE.Vector3Like,
    n: THREE.Vector3Like,
    color: THREE.Color,
    uva: readonly [number, number] = AUTO,
    uvb: readonly [number, number] = AUTO,
    uvc: readonly [number, number] = AUTO,
    uvd: readonly [number, number] = AUTO,
  ): void {
    if (this.only && !this.only(a.x, a.z)) {
      return;
    }
    const layer = color instanceof Paint ? color.layer : this.finish;
    if (uva === AUTO && layer !== LAYER.plain) {
      [uva, uvb, uvc, uvd] = this.lay([a, b, c, d], n, layer);
    }
    const v = this.pos.used / 3;
    this.corner(a, n, color, uva);
    this.corner(b, n, color, uvb);
    this.corner(c, n, color, uvc);
    this.corner(d, n, color, uvd);
    // Either half may be squashed flat; the other then says which way round.
    if (faces(a, b, c, n) && faces(a, c, d, n)) {
      this.link(v, v + 1, v + 2);
      this.link(v, v + 2, v + 3);
    } else {
      this.link(v, v + 2, v + 1);
      this.link(v, v + 3, v + 2);
    }
  }

  /** A box standing on the ground plane of its own base: centre of the base,
   *  a unit direction for its length, and its three sizes. */
  box(
    cx: number,
    y0: number,
    cz: number,
    dirX: number,
    dirZ: number,
    length: number,
    width: number,
    height: number,
    color: THREE.Color,
    top: THREE.Color = color,
  ): void {
    const hx = (dirX * length) / 2;
    const hz = (dirZ * length) / 2;
    const wx = (-dirZ * width) / 2;
    const wz = (dirX * width) / 2;
    const y1 = y0 + height;
    const p = (sx: number, sw: number, y: number): THREE.Vector3 =>
      new THREE.Vector3(cx + sx * hx + sw * wx, y, cz + sx * hz + sw * wz);
    const a = p(-1, -1, y0);
    const b = p(1, -1, y0);
    const c = p(1, 1, y0);
    const d = p(-1, 1, y0);
    const e = p(-1, -1, y1);
    const f = p(1, -1, y1);
    const g = p(1, 1, y1);
    const h = p(-1, 1, y1);
    this.quad(a, b, f, e, {x: dirZ, y: 0, z: -dirX}, color);
    this.quad(d, c, g, h, {x: -dirZ, y: 0, z: dirX}, color);
    this.quad(b, c, g, f, {x: dirX, y: 0, z: dirZ}, color);
    this.quad(a, d, h, e, {x: -dirX, y: 0, z: -dirZ}, color);
    this.quad(e, f, g, h, UP, top);
  }

  /** The whole of it as one piece. */
  geometry(): THREE.BufferGeometry {
    const g = this.attributes();
    g.setIndex(onCard(this.index.done(), 1));
    g.computeBoundingSphere();
    return g;
  }

  private attributes(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", onCard(this.pos.done(), 3));
    g.setAttribute("normal", onCard(this.nor.done(), 4, true));
    g.setAttribute("color", onCard(this.col.done(), 4, true));
    g.setAttribute("uv", onCard(this.uv.done(), 2));
    g.setAttribute("aux", onCard(this.aux.done(), 4, true));
    return g;
  }

  /**
   * The same, cut into squares of ground, so that what is behind the camera
   * — or outside a shadow's reach — need not be drawn. The squares share one
   * set of corners and differ only in which triangles they list.
   */
  tiles(material: THREE.Material, options: TileOptions = {}): THREE.Group {
    const {cell = 200, castShadow = true, receiveShadow = true} = options;
    const {roofs = castShadow} = options;
    const group = new THREE.Group();
    if (this.index.used === 0) {
      return group;
    }
    const whole = this.attributes();
    const p = whole.getAttribute("position").array as Float32Array;
    const index = this.index.done();
    if (roofs) {
      const normals = whole.getAttribute("normal").array as Int8Array;
      solids.roofed(p, normals, index);
    }
    const piles = new Map<number, Array<number>>();
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3;
      const key = Math.floor(p[a] / cell) * 4096 + Math.floor(p[a + 2] / cell);
      const pile = piles.get(key);
      if (pile) {
        pile.push(t);
      } else {
        piles.set(key, [t]);
      }
    }
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const pile of piles.values()) {
      const list = new Uint32Array(pile.length * 3);
      box.makeEmpty();
      pile.forEach((t, i) => {
        for (let k = 0; k < 3; k++) {
          const at = index[t + k];
          list[i * 3 + k] = at;
          box.expandByPoint(v.fromArray(p, at * 3));
        }
      });
      const g = new THREE.BufferGeometry();
      for (const name of Object.keys(whole.attributes)) {
        g.setAttribute(name, whole.getAttribute(name));
      }
      g.setIndex(onCard(list, 1));
      g.boundingBox = box.clone();
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    return group;
  }
}

/** Whether a-b-c, in that order, shows its face to somebody `n` points at. */
function faces(
  a: THREE.Vector3Like,
  b: THREE.Vector3Like,
  c: THREE.Vector3Like,
  n: THREE.Vector3Like,
): boolean {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  return (
    (uy * vz - uz * vy) * n.x +
      (uz * vx - ux * vz) * n.y +
      (ux * vy - uy * vx) * n.z >=
    -1e-9
  );
}

/** Texture coordinates to be worked out from what a face is made of. */
export const AUTO: readonly [number, number] = [0, 0];
export const UP = {x: 0, y: 1, z: 0};

/** A small, fast, seedable random number generator (mulberry32). Everything
 *  scattered in the town is scattered by one of these, seeded from the map,
 *  so the same house is the same colour every time the page loads. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A colour nudged lighter or darker and a touch warmer or cooler. */
export function vary(
  base: THREE.Color,
  random: () => number,
  amount: number,
): THREE.Color {
  const k = 1 + (random() - 0.5) * 2 * amount;
  const w = (random() - 0.5) * amount * 0.6;
  return base
    .clone()
    .setRGB(
      Math.min(1, base.r * (k + w)),
      Math.min(1, base.g * k),
      Math.min(1, base.b * (k - w)),
      THREE.LinearSRGBColorSpace,
    );
}

/** A colour as the town's material wants one from an instanced mesh: see the
 *  square roots in `MeshBuilder`. */
export function rooted(color: THREE.ColorRepresentation): THREE.Color {
  const c = new THREE.Color(color);
  return c.setRGB(
    Math.sqrt(c.r),
    Math.sqrt(c.g),
    Math.sqrt(c.b),
    THREE.LinearSRGBColorSpace,
  );
}
