import * as THREE from "three";
import {DISTANT} from "../config";
import {letGo} from "../core/letGo";
import {onCard, sendToCard} from "./builder";
import {BAND} from "./lit";
import {LEANING_GLSL, leaning} from "./packing";
import {plain} from "./plain";
import {LAYER} from "./surfaces";

// The town from a long way off: all of it in one list, drawn in one go.
//
// Seen from the air there are a thousand pieces of it in view, and asking a
// browser to draw each was a third of the time there was. So every square of it
// leaves a plain copy of itself here as it is built: where its corners are, what
// colour they come out, and only the triangles big enough to be seen. Past
// `from` metres the square itself is put away and that is drawn in its place, all
// of them together.

/** What sort of thing a material is for, so as to know what colour the numbers
 *  at its corners mean: kept in `userData.distant`. */
export type DistantKind = "town" | "street";

interface Corners {
  pos: Float32Array;
  nor: Int8Array;
  col: Uint8Array;
  uv: Float32Array;
}

/** One square's copy. */
export class Afar {
  /** The real thing, in however many pieces. */
  readonly real: Array<THREE.Mesh> = [];
  kind: DistantKind | null = null;
  start = 0;
  /** Drawn as if it was near: see `lead`. */
  held = false;

  constructor(
    readonly box: THREE.Box3,
    readonly corners: Corners,
    /** The biggest triangles first; and how many numbers of the list there are
     *  with nothing smaller than each of DISTANT.sizes. */
    readonly index: Uint32Array,
    readonly upTo: ReadonlyArray<number>,
  ) {}
}

/** A square of the bare ground, by every fourth of its posts, and before that
 *  by every eighth; and how far off each of those will do. */
export interface Ground {
  box: THREE.Box3;
  /** Which of the squares it is, and the meshes that draw that. */
  of: number;
  real: Array<THREE.Mesh>;
  pos: Float32Array;
  nor: Int16Array;
  uv: Uint16Array;
  lists: Array<{index: ArrayLike<number>; from: number; start: number}>;
  held?: boolean;
}

const squares: Array<Afar> = [];
const grounds: Array<Ground> = [];
let painted: Record<"map" | "madeOf", THREE.IUniform> | null = null;
/** What is not worth drawing at all from there, and how far off that is. */
const small: Array<{mesh: THREE.Object3D; about: THREE.Sphere; past: number}> =
  [];

/** How many of DISTANT.sizes there is any use for. */
let wanted: number = DISTANT.sizes.length;

/** Leaves out of the copies any triangle that is smaller than this, square
 *  metres. Said before anything is built: with everything in them they were
 *  eighty megabytes. */
export function copyDownTo(least: number): void {
  wanted = DISTANT.sizes.filter(size => size >= least).length;
}

/** How wide a dot is, for every metre that it is off. */
const dotAt = (fov: number, dotsHigh: number): number =>
  (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2)) / dotsHigh;

/** Takes a copy of a square that is being built: `list` is its triangles, less
 *  `before`. */
export function leaveCopy(
  from: Corners,
  list: Uint16Array | Uint32Array,
  before: number,
  box: THREE.Box3,
  /** All of its triangles, if that was only the outlines: the windows are taken
   *  from here, as they are too small to have one. */
  whole: Uint16Array | Uint32Array | null,
): Afar | null {
  const sizes = DISTANT.sizes.slice(0, wanted);
  const {pos, nor, col, uv} = from;
  const isPane = (v: number): boolean =>
    GLASS.has(Math.floor(uv[v * 2 + 1] / BAND));
  if (whole) {
    const panes: Array<number> = [];
    for (let k = 0; k < whole.length; k += 3) {
      if (isPane(whole[k] - before)) {
        panes.push(whole[k], whole[k + 1], whole[k + 2]);
      }
    }
    const both = new Uint32Array(list.length + panes.length);
    both.set(list);
    both.set(panes, list.length);
    list = both;
  }
  const count = list.length / 3;
  const kinds = new Uint8Array(count);
  const upTo = sizes.map(() => 0);
  for (let t = 0; t < count; t++) {
    const a = (list[t * 3] - before) * 3;
    const b = (list[t * 3 + 1] - before) * 3;
    const c = (list[t * 3 + 2] - before) * 3;
    const ux = pos[b] - pos[a];
    const uy = pos[b + 1] - pos[a + 1];
    const uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a];
    const vy = pos[c + 1] - pos[a + 1];
    const vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const pane = isPane(a / 3);
    const area =
      (Math.sqrt(nx * nx + ny * ny + nz * nz) / 2) *
      (pane ? DISTANT.pane.counts : 1);
    const kind = sizes.findIndex(size => area >= size);
    kinds[t] = kind < 0 ? sizes.length : kind;
    for (let k = kinds[t]; k < sizes.length; k++) {
      upTo[k] += 3;
    }
  }
  const used = upTo[sizes.length - 1];
  if (!used) {
    return null;
  }
  const index = new Uint32Array(used);
  const moved = new Int32Array(pos.length / 3).fill(-1);
  const kept: Array<number> = [];
  let n = 0;
  for (let kind = 0; kind < sizes.length; kind++) {
    for (let t = 0; t < count; t++) {
      if (kinds[t] !== kind) {
        continue;
      }
      for (let k = 0; k < 3; k++) {
        const v = list[t * 3 + k] - before;
        if (moved[v] < 0) {
          moved[v] = kept.length;
          kept.push(v);
        }
        index[n++] = moved[v];
      }
    }
  }
  const pick = <T extends Float32Array | Int8Array | Uint8Array>(
    old: T,
    to: T,
    size: number,
  ): T => {
    kept.forEach((v, i) => {
      for (let k = 0; k < size; k++) {
        to[i * size + k] = old[v * size + k];
      }
    });
    return to;
  };
  const at = pick(pos, new Float32Array(kept.length * 3), 3);
  kept.forEach((v, i) => {
    if (isPane(v)) {
      for (let k = 0; k < 3; k++) {
        at[i * 3 + k] += (nor[v * 4 + k] / 127) * DISTANT.pane.out;
      }
    }
  });
  return new Afar(
    box,
    {
      pos: at,
      nor: pick(nor, new Int8Array(kept.length * 4), 4),
      col: pick(col, new Uint8Array(kept.length * 4), 4),
      uv: pick(uv, new Float32Array(kept.length * 2), 2),
    },
    index,
    upTo,
  );
}

/** That copy is of this, now that it has been made, in this. */
export function copyOf(copy: Afar, mesh: THREE.Mesh, kind: unknown): void {
  if (kind !== "town" && kind !== "street") {
    return;
  }
  copy.kind = kind;
  copy.real.push(mesh);
  mesh.userData.copied = true;
  squares.push(copy);
}

/** All of the ground, and the two pictures of it. */
export function leaveGround(
  all: ReadonlyArray<Ground>,
  pictures: Record<"map" | "madeOf", THREE.IUniform>,
): void {
  grounds.push(...all);
  painted = pictures;
}

/** Is not to be drawn at all from further off than so many metres. */
export function onlyNear(
  mesh: THREE.Object3D,
  about: THREE.Sphere,
  past: number,
): void {
  small.push({mesh, about, past});
}

/** What a street is laid with, as `streetMaterial` tells it, and its colour. */
function laidWith(r: number, g: number, b: number): ReadonlyArray<number> {
  const {street} = DISTANT;
  const path = g >= 0.5;
  const both = !path && Math.min(r, b) >= 0.01;
  if (both) {
    return r >= 0.0625 ? street.laid : street.tar;
  }
  if (path) {
    return b >= 0.5 ? street.brick : street.flags;
  }
  return r > 0.5 ? street.setts : b > 0.5 ? street.dirt : street.tar;
}

/** Turns what was written at the corners into plain colours, as square roots.
 *  Glass has none: it is a room that is seen, and is as bright by night. */
function colourIn({corners: {col, uv}, kind}: Afar): void {
  for (let k = 0; k < col.length; k += 4) {
    const r = (col[k] / 255) ** 2;
    const g = (col[k + 1] / 255) ** 2;
    const b = (col[k + 2] / 255) ** 2;
    const layer = Math.floor(uv[k / 2 + 1] / BAND);
    col[k + 3] = 255;
    if (kind === "street") {
      laidWith(r, g, b).forEach((c, i) => {
        col[k + i] = Math.round(Math.sqrt(c) * 255);
      });
    } else if (GLASS.has(layer)) {
      DISTANT.glass.forEach((c, i) => {
        col[k + i] = Math.round(Math.sqrt(c) * 255);
      });
      col[k + 3] = 0;
    }
  }
}
const GLASS = new Set<number>([
  LAYER.glass,
  LAYER.sash,
  LAYER.georgian,
  LAYER.casement,
  LAYER.shopGlass,
  LAYER.lancet,
  LAYER.arched,
]);

/** Many parts of one list, drawn at once. three does that for what it calls a
 *  batched mesh, which has far more to it than is wanted here: these are the
 *  only parts of one that it asks for. */
class Parts extends THREE.Mesh {
  readonly isBatchedMesh = true;
  readonly _multiDrawStarts: Int32Array;
  readonly _multiDrawCounts: Int32Array;
  _multiDrawCount = 0;
  readonly _multiDrawInstances = null;
  readonly _matricesTexture = null;
  readonly _indirectTexture = null;
  readonly _colorsTexture = null;
  readonly colorTexture = null;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    n: number,
  ) {
    super(geometry, material);
    // It is asked for when things are put in order, and the corners have been
    // forgotten by then. It is all of the town.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this._multiDrawStarts = new Int32Array(n);
    this._multiDrawCounts = new Int32Array(n);
    this.frustumCulled = false;
    this.matrixAutoUpdate = false;
  }

  clear(): this {
    this._multiDrawCount = 0;
    return this;
  }

  /** By numbers in the list; the card counts in bytes, four to each. */
  part(start: number, count: number): void {
    const n = this._multiDrawCount++;
    this._multiDrawStarts[n] = start * 4;
    this._multiDrawCounts[n] = count;
  }
}

/** A way across the town, all along which is to be as if it was near: places
 *  on it, from first to last. */
export type Way = ReadonlyArray<THREE.Vector3>;

export interface Distant {
  group: THREE.Group;
  /** Puts the far squares away and the copies out, until `restore`. All along
   *  `way` is near already, if they are being flown there; and once they are
   *  there it stays so until it is out of sight, or it would be seen to go. */
  swap(
    camera: THREE.PerspectiveCamera,
    dotsHigh: number,
    way: Way | null,
    /** All of it this many times as near: for the reflection. */
    share?: number,
  ): void;
  restore(): void;
}

/** The ground without its blades and pebbles. */
const groundMaterial = (shade: boolean): THREE.ShaderMaterial =>
  plain({
    shade,
    uniforms: painted ?? {},
    vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          shine(position, normalize(normal));
          vAt = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
    // What the ground's own material comes to, further off than its blades
    // and pebbles are seen: world/terrain.ts.
    fragmentShader: /* glsl */ `
        uniform sampler2D map, madeOf;
        varying vec2 vAt;
        void main() {
          vec3 tint = texture2D(map, vAt).rgb;
          vec3 k = clamp((texture2D(madeOf, vAt).rgb - 0.5) * 3.2 + 0.5, 0.0, 1.0);
          vec3 c = tint * vec3(0.59, 0.53, 0.5);
          c = mix(c, tint * 0.75, k.b);
          c = mix(c, mix(vec3(0.3, 0.29, 0.27), tint, 0.35) * 0.8, k.g);
          c = mix(c, mix(vec3(0.15), tint, 0.3) * 0.8, k.r);
          gl_FragColor = vec4(lit(c), 1.0);
        }`,
  });

function groundParts(shade: boolean): Parts | null {
  if (!grounds.length || !painted) {
    return null;
  }
  const corners = grounds.reduce((n, g) => n + g.pos.length / 3, 0);
  const pos = new Float32Array(corners * 3);
  const nor = new Int16Array(corners * 4);
  const uv = new Uint16Array(corners * 2);
  const all: Array<number> = [];
  let v = 0;
  for (const g of grounds) {
    pos.set(g.pos, v * 3);
    nor.set(g.nor, v * 4);
    uv.set(g.uv, v * 2);
    for (const list of g.lists) {
      list.start = all.length;
      for (let k = 0; k < list.index.length; k++) {
        all.push(list.index[k] + v);
      }
    }
    v += g.pos.length / 3;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", onCard(pos, 3));
  geometry.setAttribute("normal", onCard(nor, 4, true));
  geometry.setAttribute("uv", onCard(uv, 2, true));
  geometry.setIndex(onCard(new Uint32Array(all), 1));
  return new Parts(geometry, groundMaterial(shade), grounds.length);
}

/** Once all of the town is built. */
export function buildDistant({
  from,
  shade,
  dots,
}: {
  from: number;
  shade: boolean;
  dots: number;
}): Distant {
  const group = new THREE.Group();
  const corners = squares.reduce((n, s) => n + s.corners.pos.length / 3, 0);
  const numbers = squares.reduce((n, s) => n + s.index.length, 0);
  // In eight bytes, with which way it leans: a house past the end of the map is
  // as far as there is to go, and nobody can see a hand's breadth from here.
  let wide = 1;
  for (const {box} of squares) {
    const {min, max} = box;
    wide = Math.max(wide, -min.x, -min.z, max.x, max.z);
  }
  const step = new THREE.Vector3(wide / 32766, 1 / 64, wide / 32766);
  const place = new Int16Array(corners * 4);
  const col = new Uint8Array(corners * 4);
  const all = new Uint32Array(numbers);
  let v = 0;
  let n = 0;
  for (const square of squares) {
    colourIn(square);
    const {corners: c, index} = square;
    for (let k = 0; k < c.pos.length / 3; k++) {
      const to = (v + k) * 4;
      place[to] = Math.round(c.pos[k * 3] / step.x);
      place[to + 1] = Math.round(c.pos[k * 3 + 1] / step.y);
      place[to + 2] = Math.round(c.pos[k * 3 + 2] / step.z);
      place[to + 3] = leaning(c.nor[k * 4], c.nor[k * 4 + 1], c.nor[k * 4 + 2]);
    }
    col.set(c.col, v * 4);
    for (let k = 0; k < index.length; k++) {
      all[n + k] = index[k] + v;
    }
    square.start = n;
    v += c.pos.length / 3;
    n += index.length;
    letGo(c.pos, c.nor, c.col, c.uv, index);
  }
  const geometry = new THREE.BufferGeometry();
  // Under both names, as in builder.ts: three keeps the fourth to itself.
  const places = onCard(place, 4);
  geometry.setAttribute("position", places);
  geometry.setAttribute("place", places);
  geometry.setAttribute("color", onCard(col, 4, true));
  geometry.setIndex(onCard(all, 1));
  const town = new Parts(
    geometry,
    plain({
      shade,
      vertexColors: true,
      uniforms: {stepOf: {value: step}},
      // A street is laid on the ground by less than can be told from there.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      vertexShader: /* glsl */ `
        attribute vec4 place;
        uniform vec3 stepOf;
        varying vec4 vPaint;
        ${LEANING_GLSL}
        void main() {
          vec3 at = place.xyz * stepOf;
          shine(at, leaning(place.w));
          vPaint = vec4(color.rgb * color.rgb, color.a);
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vPaint;
        void main() {
          gl_FragColor = vec4(mix(vPaint.rgb, lit(vPaint.rgb), vPaint.a), 1.0);
        }`,
    }),
    squares.length,
  );
  group.add(town);
  const land = groundParts(shade);
  if (land) {
    group.add(land);
  }

  // Now, so that the lists can be let go of.
  sendToCard(group.children.map(part => (part as Parts).geometry));
  // Not in the water, nor for a shadow: only between `swap` and `restore`.
  group.visible = false;

  const away: Array<[THREE.Object3D, number]> = [];
  const dressed: Array<[THREE.Mesh, THREE.Material]> = [];
  // Not the same one: three would have to make it again each time it went from
  // one sort of mesh to the other.
  const bare = groundMaterial(shade);
  const put = (mesh: THREE.Object3D): void => {
    if (mesh.layers.mask !== 0) {
      away.push([mesh, mesh.layers.mask]);
      mesh.layers.mask = 0;
    }
  };
  let led: Way | null = null;
  /** Everything that will be near somewhere along a way, and all round the end
   *  of it, as that is what they look at from first to last. */
  const lead = (way: Way): void => {
    const last = way.length - 1;
    const along = (from * DISTANT.strip) ** 2;
    const end = (from * DISTANT.end) ** 2;
    for (const square of [...squares, ...grounds]) {
      const {min, max} = square.box;
      square.held ||= way.some(({x, z}, k) => {
        const dx = Math.max(min.x - x, x - max.x, 0);
        const dz = Math.max(min.z - z, z - max.z, 0);
        return dx * dx + dz * dz < (k === last ? end : along);
      });
    }
  };
  const view = new THREE.Frustum();
  const both = new THREE.Matrix4();
  const sizes = DISTANT.sizes.slice(0, wanted);
  return {
    group,
    swap(camera, dotsHigh, way, share = 1) {
      const far = from * share;
      const eye = camera.position;
      // What is near for a flight is so in the picture, and not in the water.
      const seen = share === 1;
      if (seen && way !== led) {
        led = way;
        if (way) {
          lead(way);
        }
      }
      /** How far off it is, or nothing if it is to be drawn as if it was near. */
      const offTo = (square: Afar | Ground): number => {
        const off = square.box.distanceToPoint(eye);
        if (!seen || !square.held) {
          return off;
        }
        square.held = way !== null || view.intersectsBox(square.box);
        return square.held ? 0 : off;
      };
      group.visible = true;
      view.setFromProjectionMatrix(
        both.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
      const dot = dotAt(camera.fov, dotsHigh);
      town.clear();
      for (const square of squares) {
        const {box, real, start, upTo} = square;
        const off = offTo(square);
        if (off < far) {
          continue;
        }
        // Some may be behind a hill, or left out for some other reason.
        const seen = real.some(m => m.visible && m.layers.test(camera.layers));
        for (const mesh of real) {
          put(mesh);
        }
        if (!seen || !view.intersectsBox(box)) {
          continue;
        }
        const least = dots * (off * dot) ** 2;
        let k = 0;
        while (k < sizes.length - 1 && sizes[k] > least) {
          k++;
        }
        if (upTo[k]) {
          town.part(start, upTo[k]);
        }
      }
      town.visible = town._multiDrawCount > 0;
      if (land) {
        land.clear();
        for (const square of grounds) {
          const {box, real, lists} = square;
          const off = offTo(square);
          if (off < far) {
            continue;
          }
          const list = lists.find(l => off >= l.from);
          if (!list) {
            // It needs more posts than there are in the copy, so it is drawn by
            // itself, and only lit as the rest is.
            for (const mesh of real) {
              if (mesh.visible) {
                dressed.push([mesh, mesh.material as THREE.Material]);
                mesh.material = bare;
              }
            }
            continue;
          }
          const seen = real.some(
            m => m.visible && m.layers.test(camera.layers),
          );
          for (const mesh of real) {
            put(mesh);
          }
          if (seen && view.intersectsBox(box)) {
            land.part(list.start, list.index.length);
          }
        }
        land.visible = land._multiDrawCount > 0;
      }
      for (const {mesh, about, past} of small) {
        if (about.distanceToPoint(eye) > past) {
          put(mesh);
        }
      }
    },
    restore() {
      for (const [mesh, mask] of away) {
        mesh.layers.mask = mask;
      }
      away.length = 0;
      for (const [mesh, material] of dressed) {
        mesh.material = material;
      }
      dressed.length = 0;
      group.visible = false;
    },
  };
}
