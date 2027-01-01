import * as THREE from "three";
import {BAND} from "./lit";
import {LAYER, TILE} from "./surfaces";
import {lowWalls} from "../world/lowWalls";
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

type Numbers =
  Float32Array | Int8Array | Uint8Array | Uint16Array | Uint32Array;

/**
 * Lists that have been finished with, by kind and length, for the next thing
 * that wants one. The town is half a gigabyte of numbers, and a browser is in
 * no hurry to tidy up: made afresh each time, they were all still there when
 * an iPad ran out of room and closed the page.
 */
const spare = new Map<string, Array<Numbers>>();

/** Lets go of the spare lists, once the town is built. */
export function forgetSpares(): void {
  spare.clear();
}

/** A list of numbers that grows, without the eight bytes each that an
 *  ordinary array would spend on them: the town is millions of corners. */
class Store<T extends Numbers> {
  used = 0;
  data: T;
  constructor(private readonly kind: new (n: number) => T) {
    this.data = this.take(SMALLEST);
  }

  private take(n: number): T {
    const old = spare.get(this.kind.name + n)?.pop();
    return (old as T | undefined) ?? new this.kind(n);
  }

  room(n: number): number {
    if (this.used + n > this.data.length) {
      let size = this.data.length * 2;
      while (size < this.used + n) {
        size *= 2;
      }
      const was = this.data;
      const bigger = this.take(size);
      bigger.set(was as never);
      this.data = bigger;
      this.giveBack(was);
    }
    const at = this.used;
    this.used += n;
    return at;
  }

  /** What was gathered: a window on to the list, and not a copy. */
  get all(): T {
    return this.data.subarray(0, this.used) as T;
  }

  giveBack(data: T = this.data): void {
    const key = this.kind.name + data.length;
    const list = spare.get(key);
    if (list) {
      list.push(data);
    } else {
      spare.set(key, [data]);
    }
  }
}
/** Shortest list there is; the rest are this doubled, over and over. */
const SMALLEST = 1024;

const byte = (v: number): number =>
  v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);

/**
 * Numbers for the graphics card, forgotten here once it has them. The whole
 * town is over half a gigabyte of them, and an iPad that has to hold it twice
 * closes the page. So nothing may read a mesh's corners after it is drawn.
 */
export function onCard(
  data: THREE.TypedArray,
  size: number,
  normalized = false,
  gone: () => void = () => {},
): THREE.BufferAttribute {
  const attribute = new THREE.BufferAttribute(data, size, normalized);
  attribute.onUpload(() => {
    // three only looks at this again if told that it has changed.
    attribute.array = null as unknown as THREE.TypedArray;
    gone();
  });
  return attribute;
}

let card: THREE.WebGLRenderer | null = null;

/** From here on whatever is built is sent to this as it is finished, and not
 *  when it is first seen. Without one (src/bake.ts) it is just kept. */
export function buildFor(renderer: THREE.WebGLRenderer): void {
  card = renderer;
}

/**
 * Hands shapes to the graphics card now, so that `onCard` can forget them
 * before the next part of town is built. three only does that for things it
 * draws, so they are drawn: onto one pixel.
 */
export function sendToCard(shapes: Iterable<THREE.BufferGeometry>): void {
  if (!card) {
    return;
  }
  const scene = new THREE.Scene();
  const plain = new THREE.MeshBasicMaterial();
  for (const shape of shapes) {
    const mesh = new THREE.Mesh(shape, plain);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  const pixel = new THREE.WebGLRenderTarget(1, 1);
  const before = card.getRenderTarget();
  card.setRenderTarget(pixel);
  card.render(scene, new THREE.PerspectiveCamera());
  card.setRenderTarget(before);
  pixel.dispose();
  plain.dispose();
}

/** The same for a picture drawn on a canvas: the card has its own copy then,
 *  and a canvas is only let go of by being emptied. */
export function sendPicture(texture: THREE.CanvasTexture): void {
  const canvas = texture.image as HTMLCanvasElement;
  texture.onUpdate = () => {
    canvas.width = canvas.height = 0;
  };
  card?.initTexture(texture);
}

/** And for one that is a list of numbers, which must not be wanted again. */
export function sendNumbers(texture: THREE.DataTexture): void {
  texture.onUpdate = () => {
    const {width, height} = texture.image;
    texture.image = {data: null as unknown as Uint8Array, width, height};
  };
  card?.initTexture(texture);
}

export interface TileOptions {
  /** Width of a tile of ground, metres. */
  cell?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Whether it may have roofs in it, for world/solids.ts. */
  roofs?: boolean;
  /** Whether it may have low walls in it, for world/lowWalls.ts. */
  low?: boolean;
  /** Whether all of it is drawn from however far off. For a long face made of
   *  small parts, which are holes in it if they are left out: see `thinOut`. */
  whole?: boolean;
}

/** The corners and triangles of one square of ground. */
class Square {
  readonly pos = new Store(Float32Array);
  readonly uv = new Store(Float32Array);
  readonly nor = new Store(Int8Array);
  readonly col = new Store(Uint8Array);
  readonly aux = new Store(Uint8Array);
  readonly index = new Store(Uint32Array);

  get corners(): number {
    return this.pos.used / 3;
  }
}

/** Puts the same list of each square end to end, for the card, and gives the
 *  squares' own back to be used again. */
function joinUp<T extends Numbers>(
  kind: new (n: number) => T,
  lists: ReadonlyArray<Store<T>>,
  size: number,
  normalized = false,
): THREE.BufferAttribute {
  const all = new Store(kind);
  for (const list of lists) {
    const at = all.room(list.used);
    all.data.set(list.all as never, at);
    list.giveBack();
  }
  return onCard(all.all, size, normalized, () => all.giveBack());
}

/**
 * Several squares as shapes that share one set of lists, each drawing its own
 * part. A graphics card rounds every list up to a whole page of memory, and
 * six for each square of town came to fifteen thousand of them, most of which
 * were nearly empty.
 */
function shapesOf(squares: ReadonlyArray<Square>): Array<THREE.BufferGeometry> {
  const corners = squares.reduce((n, s) => n + s.corners, 0);
  // Counted in two bytes, where there are few enough to.
  const index = new Store<Uint16Array | Uint32Array>(
    corners <= MOST_CORNERS ? Uint16Array : Uint32Array,
  );
  const parts: Array<{
    start: number;
    count: number;
    box: THREE.Box3;
    upTo: Crumbs;
  }> = [];
  let before = 0;
  for (const s of squares) {
    const count = s.index.used;
    const start = index.room(count);
    const upTo = bigFirst(s, before, index.data, start);
    s.index.giveBack();
    before += s.corners;
    const box = new THREE.Box3().setFromArray(s.pos.all);
    parts.push({start, count, box, upTo});
  }
  const from = <K extends "pos" | "uv" | "nor" | "col" | "aux">(
    name: K,
  ): Array<Square[K]> => squares.map(s => s[name]);
  const shared = {
    position: joinUp(Float32Array, from("pos"), 3),
    normal: joinUp(Int8Array, from("nor"), 4, true),
    color: joinUp(Uint8Array, from("col"), 4, true),
    uv: joinUp(Float32Array, from("uv"), 2),
    aux: joinUp(Uint8Array, from("aux"), 4, true),
  };
  const triangles = onCard(index.all, 1, false, () => index.giveBack());
  return parts.map(({start, count, box, upTo}) => {
    const g = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(shared)) {
      g.setAttribute(name, attribute);
    }
    g.setIndex(triangles);
    g.setDrawRange(start, count);
    g.boundingBox = box;
    g.userData.upTo = upTo;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });
}

/** Nothing that throws a shadow has a triangle in it with all its sides shorter
 *  than this, metres. */
let speck = 0;

/** From here on, leaves out what is smaller than this altogether, however near
 *  it is. One in seven of the triangles in the town is under 20 cm. */
export function leaveOut(metres: number): void {
  speck = metres;
}

/** Takes the specks out of a square, and the corners that only they had. */
function sift(s: Square): void {
  const index = s.index.data;
  const pos = s.pos.data;
  const least = speck * speck;
  const side = (a: number, b: number): number => {
    const x = pos[a * 3] - pos[b * 3];
    const y = pos[a * 3 + 1] - pos[b * 3 + 1];
    const z = pos[a * 3 + 2] - pos[b * 3 + 2];
    return x * x + y * y + z * z;
  };
  const wanted = new Uint8Array(s.corners);
  let n = 0;
  for (let t = 0; t < s.index.used; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    if (Math.max(side(a, b), side(b, c), side(c, a)) >= least) {
      index[n++] = a;
      index[n++] = b;
      index[n++] = c;
      wanted[a] = wanted[b] = wanted[c] = 1;
    }
  }
  s.index.used = n;
  // Each only ever moves down the list, so it can be done where it is.
  const moved = new Uint32Array(wanted.length);
  let kept = 0;
  for (let v = 0; v < wanted.length; v++) {
    if (!wanted[v]) {
      continue;
    }
    if (kept !== v) {
      for (const [{data}, size] of [
        [s.pos, 3],
        [s.uv, 2],
        [s.nor, 4],
        [s.col, 4],
        [s.aux, 4],
      ] as const) {
        data.copyWithin(kept * size, v * size, (v + 1) * size);
      }
    }
    moved[v] = kept++;
  }
  for (let k = 0; k < n; k++) {
    index[k] = moved[index[k]];
  }
  s.pos.used = kept * 3;
  s.uv.used = kept * 2;
  s.nor.used = s.col.used = s.aux.used = kept * 4;
}

/** Longest sides, metres, that count as small: nothing of a triangle all of
 *  whose sides are shorter is to be seen from far enough off. */
const SMALL = [3.2, 1.6, 0.6] as const;
/** How many numbers of the list there are without anything shorter than each
 *  of those, and then in all. */
type Crumbs = [number, number, number, number];

/** Copies a square's list of triangles with the biggest ones first, so that
 *  the small ones can be left off the end of it: see `thinOut`. */
function bigFirst(
  s: Square,
  before: number,
  to: Uint16Array | Uint32Array,
  start: number,
): Crumbs {
  const {data, used} = s.index;
  const pos = s.pos.data;
  const kinds = new Uint8Array(used / 3);
  const limits = SMALL.map(l => l * l);
  const side = (a: number, b: number): number => {
    const x = pos[a * 3] - pos[b * 3];
    const y = pos[a * 3 + 1] - pos[b * 3 + 1];
    const z = pos[a * 3 + 2] - pos[b * 3 + 2];
    return x * x + y * y + z * z;
  };
  for (let t = 0; t < kinds.length; t++) {
    const [a, b, c] = [data[t * 3], data[t * 3 + 1], data[t * 3 + 2]];
    const long = Math.max(side(a, b), side(b, c), side(c, a));
    const kind = limits.findIndex(l => long >= l);
    kinds[t] = kind < 0 ? SMALL.length : kind;
  }
  const upTo: Crumbs = [0, 0, 0, 0];
  let n = start;
  for (let kind = 0; kind <= SMALL.length; kind++) {
    for (let t = 0; t < kinds.length; t++) {
      if (kinds[t] === kind) {
        to[n++] = data[t * 3] + before;
        to[n++] = data[t * 3 + 1] + before;
        to[n++] = data[t * 3 + 2] + before;
      }
    }
    upTo[kind] = n - start;
  }
  return upTo;
}

/** Every square there is but those that are to be drawn whole: the streets and
 *  the rocks along the shore, whose small parts are holes if they are left
 *  out. */
const tiled: Array<THREE.Mesh> = [];

/** Leaves the small parts off whatever is far enough away: `metres` for each
 *  metre that they are long. And what is smaller than `least` is left off
 *  however near it is. */
export function thinOut(eye: THREE.Vector3, metres: number, least = 0): void {
  for (const mesh of tiled) {
    const {boundingSphere, userData, drawRange} = mesh.geometry;
    const upTo = userData.upTo as Crumbs;
    const {center, radius} = boundingSphere as THREE.Sphere;
    const at = mesh.matrixWorld.elements;
    const x = center.x + at[12] - eye.x;
    const y = center.y + at[13] - eye.y;
    const z = center.z + at[14] - eye.z;
    const away = Math.sqrt(x * x + y * y + z * z) - radius;
    const kind = SMALL.findIndex(l => l <= least || away > l * metres);
    drawRange.count = upTo[kind < 0 ? SMALL.length : kind];
  }
}

/** The most corners that can be told apart in two bytes. The last number of
 *  all means something else to a graphics card. */
const MOST_CORNERS = 65535;
/** A square with more corners than this is finished, and another begun. It
 *  leaves room for one block of street, which has to stay in one piece. */
const ENOUGH = 32000;
/** Corners kept here, in all the squares of one builder, before the one that
 *  has been left alone longest is sent off: 32 bytes each. */
const MOST_KEPT = 500000;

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
  /** The squares of ground being built on, the one touched last at the end. */
  private readonly squares = new Map<number, Square>();
  private key = NaN;
  private now: Square | null = null;
  private readonly made: Array<THREE.BufferGeometry> = [];
  private kept = 0;
  private count = 0;
  private readonly cell: number;
  private readonly castShadow: boolean;
  private readonly receiveShadow: boolean;
  private readonly roofs: boolean;
  private readonly low: boolean;
  private readonly whole: boolean;

  /** A `cell` of Infinity is for something small that is to be one shape. */
  constructor(options: TileOptions = {}) {
    const {cell = 200, castShadow = true, receiveShadow = true} = options;
    this.cell = cell;
    this.castShadow = castShadow;
    this.receiveShadow = receiveShadow;
    this.roofs = options.roofs ?? (castShadow && cell < Infinity);
    this.low = options.low ?? (castShadow && cell < Infinity);
    this.whole = options.whole ?? !castShadow;
  }

  private foot = -1e6;
  private eave = 1e6;
  private seed = 0.5;
  private weather = 0;
  private fixed: readonly [number, number] | null = null;

  get triangles(): number {
    return this.count;
  }

  /** What is drawn next stands here. Every face says so for itself, except in
   *  a sheet: say it once, and then draw no more than one block. */
  on(x: number, z: number): Square {
    const key =
      Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell) || 0;
    if (this.now && key === this.key && this.now.corners < ENOUGH) {
      return this.now;
    }
    if (this.now) {
      this.kept += this.now.corners;
    }
    let square = this.squares.get(key);
    // Taken out and put back, so that it is the last to be sent off.
    this.squares.delete(key);
    if (square) {
      this.kept -= square.corners;
      if (square.corners >= ENOUGH && this.cell < Infinity) {
        this.settle([square]);
        square = undefined;
      }
    }
    square ??= new Square();
    if (this.kept > MOST_KEPT && card) {
      const old: Array<Square> = [];
      for (const [k, s] of this.squares) {
        old.push(s);
        this.squares.delete(k);
        this.kept -= s.corners;
        if (this.kept < MOST_KEPT / 2) {
          break;
        }
      }
      this.settle(old);
    }
    this.squares.set(key, square);
    this.key = key;
    this.now = square;
    return square;
  }

  private settle(squares: ReadonlyArray<Square>): void {
    const groups: Array<Array<Square>> = [];
    let corners = Infinity;
    for (const square of squares) {
      if (square.index.used === 0) {
        continue;
      }
      if (this.low) {
        lowWalls.find(square.pos.all, square.nor.all, square.index.all);
      }
      if (this.roofs) {
        solids.roofed(square.pos.all, square.nor.all, square.index.all);
      }
      // Not before: what is solid is the same on every device. And not what
      // throws no shadow, which is the streets, or there would be holes.
      if (speck > 0 && !this.whole) {
        sift(square);
        if (square.index.used === 0) {
          continue;
        }
      }
      corners += square.corners;
      if (corners > MOST_CORNERS) {
        groups.push([]);
        corners = square.corners;
      }
      groups[groups.length - 1].push(square);
    }
    for (const group of groups) {
      const shapes = shapesOf(group);
      // They share their lists, so one takes the others' with it.
      sendToCard(shapes.slice(0, 1));
      this.made.push(...shapes);
    }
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
    const s = this.now ?? this.on(p.x, p.z);
    const v = s.corners;
    this.corner(s, p, n, color, uv);
    return v;
  }

  face(a: number, b: number, c: number): void {
    this.link(this.now as Square, a, b, c);
  }

  private corner(
    s: Square,
    p: THREE.Vector3Like,
    n: THREE.Vector3Like,
    color: THREE.Color,
    uv: readonly [number, number],
  ): void {
    let at = s.pos.room(3);
    s.pos.data[at] = p.x;
    s.pos.data[at + 1] = p.y;
    s.pos.data[at + 2] = p.z;
    at = s.uv.room(2);
    s.uv.data[at] = uv[0];
    s.uv.data[at + 1] = uv[1];
    at = s.nor.room(4);
    // Not Math.hypot: this is run for every corner of everything there is.
    const len = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z) || 1;
    s.nor.data[at] = Math.round((n.x / len) * 127);
    s.nor.data[at + 1] = Math.round((n.y / len) * 127);
    s.nor.data[at + 2] = Math.round((n.z / len) * 127);
    at = s.col.room(4);
    // Square roots: a byte is too coarse for how dark some of these are.
    s.col.data[at] = byte(Math.sqrt(color.r));
    s.col.data[at + 1] = byte(Math.sqrt(color.g));
    s.col.data[at + 2] = byte(Math.sqrt(color.b));
    s.col.data[at + 3] = 255;
    at = s.aux.room(4);
    if (this.fixed) {
      s.aux.data[at] = byte(this.fixed[0]);
      s.aux.data[at + 1] = byte(this.fixed[1]);
    } else {
      s.aux.data[at] = byte((p.y - this.foot) / 16);
      s.aux.data[at + 1] = byte((this.eave - p.y) / 16);
    }
    s.aux.data[at + 2] = byte(this.seed);
    s.aux.data[at + 3] = byte(this.weather);
  }

  private link(s: Square, a: number, b: number, c: number): void {
    this.count++;
    const at = s.index.room(3);
    s.index.data[at] = a;
    s.index.data[at + 1] = b;
    s.index.data[at + 2] = c;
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
    const s = this.on(a.x, a.z);
    const v = s.corners;
    this.corner(s, a, n, color, uva);
    this.corner(s, b, n, color, uvb);
    this.corner(s, c, n, color, uvc);
    if (faces(a, b, c, n)) {
      this.link(s, v, v + 1, v + 2);
    } else {
      this.link(s, v, v + 2, v + 1);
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
    const s = this.on(a.x, a.z);
    const v = s.corners;
    this.corner(s, a, na, color, uva);
    this.corner(s, b, nb, color, uvb);
    this.corner(s, c, nc, color, uvc);
    const n = {
      x: na.x + nb.x + nc.x,
      y: na.y + nb.y + nc.y,
      z: na.z + nb.z + nc.z,
    };
    if (faces(a, b, c, n)) {
      this.link(s, v, v + 1, v + 2);
    } else {
      this.link(s, v, v + 2, v + 1);
    }
  }

  /**
   * The strip of faces between two lines of corners, the last pair joined on
   * to the first. Neighbours share their corners, which for anything round is
   * a third of what it would take face by face. Each pair may lean its own
   * way.
   */
  band(
    low: ReadonlyArray<THREE.Vector3Like>,
    high: ReadonlyArray<THREE.Vector3Like>,
    leans: ReadonlyArray<THREE.Vector3Like>,
    color: THREE.Color,
    uvs: ReadonlyArray<readonly [number, number]> = [],
  ): void {
    const n = low.length;
    if (this.only && !this.only(low[0].x, low[0].z)) {
      return;
    }
    const s = this.on(low[0].x, low[0].z);
    const v = s.corners;
    for (let k = 0; k < n; k++) {
      this.corner(s, low[k], leans[k], color, uvs[k * 2] ?? AUTO);
      this.corner(s, high[k], leans[k], color, uvs[k * 2 + 1] ?? AUTO);
    }
    for (let k = 0; k < n; k++) {
      const a = v + k * 2;
      const b = v + ((k + 1) % n) * 2;
      const [p, q] = [low[k], low[(k + 1) % n]];
      const [r, t] = [high[k], high[(k + 1) % n]];
      // Where the two lines meet there is nothing between them.
      if (same(p, r) && same(q, t)) {
        continue;
      }
      const lean = leans[k];
      if (faces(p, r, q, lean) && faces(q, r, t, lean)) {
        this.link(s, a, a + 1, b);
        this.link(s, b, a + 1, b + 1);
      } else {
        this.link(s, a, b, a + 1);
        this.link(s, b, b + 1, a + 1);
      }
    }
  }

  /** A flat round lid, by its edge, going the way `drum` does. */
  lid(rim: ReadonlyArray<THREE.Vector3Like>, color: THREE.Color): void {
    if (this.only && !this.only(rim[0].x, rim[0].z)) {
      return;
    }
    const s = this.on(rim[0].x, rim[0].z);
    const v = s.corners;
    const layer = color instanceof Paint ? color.layer : this.finish;
    const uvs = layer === LAYER.plain ? null : this.lay(rim, UP, layer);
    rim.forEach((p, k) => this.corner(s, p, UP, color, uvs?.[k] ?? AUTO));
    for (let k = 1; k + 1 < rim.length; k++) {
      this.link(s, v, v + k + 1, v + k);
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
    const s = this.on(a.x, a.z);
    const v = s.corners;
    this.corner(s, a, n, color, uva);
    this.corner(s, b, n, color, uvb);
    this.corner(s, c, n, color, uvc);
    this.corner(s, d, n, color, uvd);
    // Either half may be squashed flat; the other then says which way round.
    if (faces(a, b, c, n) && faces(a, c, d, n)) {
      this.link(s, v, v + 1, v + 2);
      this.link(s, v, v + 2, v + 3);
    } else {
      this.link(s, v, v + 2, v + 1);
      this.link(s, v, v + 3, v + 2);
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

  /** The whole of it as one piece: see the constructor. */
  geometry(): THREE.BufferGeometry {
    if (this.cell < Infinity) {
      throw new Error("a shape in one piece needs a cell of Infinity");
    }
    return shapesOf([this.now ?? new Square()])[0];
  }

  /**
   * The same, cut into squares of ground, so that what is behind the camera
   * — or outside a shadow's reach — need not be drawn. By the time this is
   * asked for, much of it is on the graphics card already.
   */
  tiles(material: THREE.Material): THREE.Group {
    this.settle([...this.squares.values()]);
    this.squares.clear();
    this.now = null;
    this.key = NaN;
    this.kept = 0;
    const group = new THREE.Group();
    for (const g of this.made.splice(0)) {
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = this.castShadow;
      mesh.receiveShadow = this.receiveShadow;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      if (!this.whole) {
        tiled.push(mesh);
      }
    }
    return group;
  }
}

const same = (a: THREE.Vector3Like, b: THREE.Vector3Like): boolean =>
  a.x === b.x && a.y === b.y && a.z === b.z;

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
