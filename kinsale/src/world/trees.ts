import * as THREE from "three";
import {breathe} from "../core/breathe";
import {GREEN, Quality, UNREFLECTED} from "../config";
import {rng, vary} from "../render/builder";
import {dress} from "../render/lit";
import {
  MELT_GLSL,
  MELT_VERTEX_GLSL,
  buildFarTrees,
  kindAndTurn,
} from "./farTrees";

// Trees, bushes and hedges: a few branches, a dark heart, and sprays of
// leaves hung all over the outside of it.
//
// A real crown has a hundred thousand leaves. Here each spray is one flat
// card with thirty or so drawn on it, and the light treats the card as part
// of the round crown it hangs on and not as the flat thing it is — which is
// what stops a tree made of cards from looking like one.
//
// Every tree is drawn at one of three finenesses. All of them are in the
// coarse meshes and in the plain ones, always, and the few near the camera
// are also in the fine ones. The vertices of the two that are not wanted at
// a tree's distance fold themselves away to nothing (see MELT_GLSL for where
// one gives way to the next), and a whole square of
// country that is all one or the other is only drawn the once. Folded away or
// not, a corner costs the same: so the squares are small where there is little
// to spare, and those with nothing near enough are not there at all.
//
// Beyond that again, which from up in the air is nearly all of them, each is
// only a picture of itself: see farTrees.ts.

/** x, z, height of the ground, size, kind, a number of its own. */
export interface Plant {
  x: number;
  y: number;
  z: number;
  size: number;
  shape: number;
  /** Its colour, for a bush that is not just green: gorse in flower. */
  tint?: number;
}

/** How far over one leans, and how much its width is out from its height. */
const LEAN = 0.09;
const WIDE = {least: 0.9, more: 0.22};

/** All of them, as numbers and not as an object each: there are a quarter of a
 *  million, and those, with where each is drawn worked out beforehand, took
 *  40 MB. That is worked out as it is wanted, by `place`. */
export interface Plants {
  count: number;
  /** x y z and size. */
  spots: Float32Array;
  shapes: Uint8Array;
  /** How it leans and turns, x y z, and its width and depth; then its colour,
   *  r g b. Each is a share of as much as it can be, of 65535. */
  looks: Uint16Array;
  /** What was left after they were made up, for what else is left to chance. */
  random: () => number;
}
const SPOT = 4;
const LOOK = 8;
const FULL = 65535;

export function packPlants(plants: ReadonlyArray<Plant>): Plants {
  const count = plants.length;
  const spots = new Float32Array(count * SPOT);
  const shapes = new Uint8Array(count);
  const looks = new Uint16Array(count * LOOK);
  const random = rng(99);
  const color = new THREE.Color();
  plants.forEach((p, i) => {
    spots.set([p.x, p.y, p.z, p.size], i * SPOT);
    shapes[i] = p.shape;
    const at = i * LOOK;
    for (let k = 0; k < 5; k++) {
      looks[at + k] = Math.round(random() * FULL);
    }
    color.set(
      p.tint ??
        (p.shape === CONIFER
          ? GREEN.conifer
          : GREEN.crowns[Math.floor(random() * GREEN.crowns.length)]),
    );
    color.copy(vary(color, random, 0.12));
    looks[at + 5] = Math.round(color.r * FULL);
    looks[at + 6] = Math.round(color.g * FULL);
    looks[at + 7] = Math.round(color.b * FULL);
  });
  return {count, spots, shapes, looks, random};
}

const placed = {
  at: new THREE.Vector3(),
  lean: new THREE.Euler(),
  turn: new THREE.Quaternion(),
  scale: new THREE.Vector3(),
  matrix: new THREE.Matrix4(),
};

/** Puts one of them in the nth place of a list to be drawn. */
function place(
  {spots, looks}: Plants,
  i: number,
  matrices: THREE.TypedArray,
  colors: THREE.TypedArray,
  n: number,
): void {
  const {at, lean, turn, scale, matrix} = placed;
  const s = spots[i * SPOT + 3];
  const l = i * LOOK;
  at.fromArray(spots, i * SPOT);
  lean.set(
    (looks[l] / FULL - 0.5) * LEAN,
    (looks[l + 1] / FULL) * 6.283,
    (looks[l + 2] / FULL - 0.5) * LEAN,
  );
  scale.set(
    s * (WIDE.least + (looks[l + 3] / FULL) * WIDE.more),
    s,
    s * (WIDE.least + (looks[l + 4] / FULL) * WIDE.more),
  );
  matrix
    .compose(at, turn.setFromEuler(lean), scale)
    .toArray(matrices as unknown as Array<number>, n * 16);
  for (let c = 0; c < 3; c++) {
    colors[n * 3 + c] = looks[l + 5 + c] / FULL;
  }
}

export interface Trees {
  group: THREE.Group;
  /** Sorts out which trees are near. Cheap unless the camera has moved. */
  update(camera: THREE.PerspectiveCamera): void;
  /** For a shadow picture with big dots: only this share of those far off,
   *  each as much bigger as makes up for it. Until it is told 1 again. */
  fewer(share: number): void;
}

/** Rounded lumps a crown is made of: x, y, z, radius, squash. */
type Lump = readonly [number, number, number, number, number];

interface Shape {
  lumps: ReadonlyArray<Lump>;
  trunk: number;
  girth: number;
  /** Branches out to the middle of each lump. */
  branches: boolean;
  /** Leaf cards when near, when far and when very far, and their sizes. */
  cards: readonly [number, number, number];
  leaf: readonly [number, number, number];
  /** Which column of the leaf picture: 0 broad leaves, 1 needles. */
  spray: number;
}

/** The broadleaves come first; `CONIFER`, `BUSH` and `TUFT` say the rest. */
const SHAPES: ReadonlyArray<Shape> = [
  // Round, as a sycamore standing on its own.
  {
    lumps: [
      [0, 6.6, 0, 3.3, 0.85],
      [2.1, 5.2, 0.9, 2.4, 0.8],
      [-1.8, 5.3, -1.5, 2.4, 0.8],
      [-0.7, 8.2, 1.1, 2.0, 0.85],
      [0.6, 4.9, -2.2, 2.0, 0.8],
      [-1.4, 4.9, 2.1, 1.9, 0.8],
    ],
    trunk: 4.6,
    girth: 0.34,
    branches: true,
    cards: [900, 44, 14],
    leaf: [1.05, 2.7, 4.2],
    spray: 0,
  },
  // Spreading, as a beech or an old oak.
  {
    lumps: [
      [2.4, 5.4, 0.2, 2.7, 0.68],
      [-2.4, 5.1, 0.7, 2.8, 0.68],
      [0.3, 5.9, -2.6, 2.5, 0.7],
      [0.2, 6.9, 0.8, 2.6, 0.7],
      [0.9, 5.2, 2.7, 2.1, 0.7],
    ],
    trunk: 3.6,
    girth: 0.44,
    branches: true,
    cards: [900, 46, 14],
    leaf: [1.05, 2.8, 4.3],
    spray: 0,
  },
  // Tall, as an ash in a hedgerow.
  {
    lumps: [
      [0, 7.2, 0, 2.3, 1.1],
      [0.9, 9.6, 0.5, 1.8, 1.05],
      [-1.1, 5.6, -0.7, 1.9, 1.0],
      [1.3, 6.2, -0.9, 1.7, 0.95],
      [-0.5, 8.4, -0.9, 1.7, 1.0],
    ],
    trunk: 5.2,
    girth: 0.28,
    branches: true,
    cards: [800, 40, 13],
    leaf: [1.0, 2.5, 3.8],
    spray: 0,
  },
  // A pine, bare below and dark on top, as along the harbour.
  {
    lumps: [
      [0, 9.6, 0, 2.7, 0.62],
      [1.6, 8.0, 0.7, 2.1, 0.55],
      [-1.6, 7.7, -0.6, 2.1, 0.55],
      [0.2, 6.4, -1.5, 1.6, 0.5],
      [0, 11.2, 0.2, 1.7, 0.75],
    ],
    trunk: 9.4,
    girth: 0.3,
    branches: true,
    cards: [620, 40, 13],
    leaf: [1.1, 2.6, 3.9],
    spray: 1,
  },
  // A bush: gorse, bramble, a garden shrub.
  {
    lumps: [
      [0, 1.6, 0, 1.9, 0.85],
      [1.3, 1.1, 0.5, 1.4, 0.8],
      [-1.1, 1.2, -0.7, 1.4, 0.8],
    ],
    trunk: 0,
    girth: 0,
    branches: false,
    cards: [230, 18, 5],
    leaf: [0.85, 1.9, 2.9],
    spray: 0,
  },
];
export const CONIFER = 3;
export const BUSH = 4;

/** Drawn leaves: a spray of broad ones and a spray of needles, in greys
 *  that the tree's own colour stains. */
function leafPicture(): THREE.Texture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size * 2;
  canvas.height = size;
  const c = canvas.getContext("2d");
  if (!c) {
    throw new Error("no 2D canvas to draw the leaves on");
  }
  const random = rng(31);
  const leaf = (x: number, y: number, angle: number, long: number): void => {
    const light = 120 + random() * 120;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    const wide = long * (0.3 + random() * 0.14);
    c.fillStyle = `rgb(${light * 0.96},${light},${light * 0.8})`;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(long * 0.25, -wide, long * 0.75, -wide * 0.8, long, 0);
    c.bezierCurveTo(long * 0.75, wide * 0.8, long * 0.25, wide, 0, 0);
    c.fill();
    // The far half of a leaf catches the light differently from the near.
    c.fillStyle = `rgba(255,255,230,0.2)`;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(long * 0.25, -wide, long * 0.75, -wide * 0.8, long, 0);
    c.lineTo(0, 0);
    c.fill();
    c.restore();
  };
  // Twigs run out from the middle, leaves off both sides; the back ones
  // first and darker, so that the front ones stand out from them.
  for (let pass = 0; pass < 2; pass++) {
    for (let t = 0; t < 13; t++) {
      const a = (t / 13) * Math.PI * 2 + random() * 0.4 + pass * 0.3;
      const reach = size * (pass ? 0.3 : 0.38) * (0.8 + random() * 0.3);
      for (let k = 1; k <= 8; k++) {
        const r = (k / 8) * reach;
        const bend = a + (k / 8) * 0.35 * (t % 2 ? 1 : -1);
        const x = size / 2 + Math.cos(bend) * r;
        const y = size / 2 + Math.sin(bend) * r;
        leaf(x, y, bend + 0.75 + random() * 0.4, size * 0.085);
        leaf(x, y, bend - 0.75 - random() * 0.4, size * 0.085);
      }
    }
    if (pass === 0) {
      c.globalCompositeOperation = "source-atop";
      c.fillStyle = "rgba(20,26,10,0.42)";
      c.fillRect(0, 0, size, size);
      c.globalCompositeOperation = "source-over";
    }
  }
  // Needles: brushes of fine lines.
  c.lineCap = "round";
  for (let t = 0; t < 46; t++) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * size * 0.36;
    const x = size * 1.5 + Math.cos(a) * r;
    const y = size / 2 + Math.sin(a) * r;
    for (let k = 0; k < 24; k++) {
      const b = a + (random() - 0.5) * 2.6;
      const long = size * (0.05 + random() * 0.055);
      const light = 90 + random() * 130;
      c.strokeStyle = `rgb(${light * 0.92},${light},${light * 0.82})`;
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(b) * long, y + Math.sin(b) * long);
      c.stroke();
    }
  }
  // Where there is no leaf the picture still has a colour, and it bleeds in
  // at the edges when shrunk: make it leaf-coloured, not black.
  const image = c.getImageData(0, 0, size * 2, size);
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] < 8) {
      image.data[i] = 120;
      image.data[i + 1] = 128;
      image.data[i + 2] = 100;
      image.data[i + 3] = 0;
    }
  }
  const texture = new THREE.DataTexture(
    new Uint8Array(image.data.buffer),
    size * 2,
    size,
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Collects triangles with everything a leaf or a branch needs. */
class Growth {
  readonly position: Array<number> = [];
  readonly normal: Array<number> = [];
  readonly uv: Array<number> = [];
  /** Brightness; how much of the tree's colour it takes; and how freely it
   *  blows about. */
  readonly leafy: Array<number> = [];
  /** Corners are shared, so that each is only worked out the once. */
  readonly index: Array<number> = [];

  put(
    p: THREE.Vector3,
    n: THREE.Vector3,
    u: number,
    v: number,
    shade: number,
    green: number,
    sway: number,
  ): number {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.leafy.push(shade, green, sway);
    return this.uv.length / 2 - 1;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const set = (name: string, data: Array<number>, n: number): void => {
      g.setAttribute(
        name,
        new THREE.BufferAttribute(new Float32Array(data), n),
      );
    };
    set("position", this.position, 3);
    set("normal", this.normal, 3);
    set("uv", this.uv, 2);
    set("leafy", this.leafy, 3);
    g.setIndex(this.index);
    return g;
  }
}

/** A corner of the leaf picture that is solid leaf, for wood and hearts. */
const SOLID = 9;

/** How high up a tree of size 1 somebody can climb, metres: in among the
 *  topmost leaves. */
export function crownTop(shape: number): number {
  return Math.max(
    ...SHAPES[shape].lumps.map(([, y, , r, q]) => y + r * q * 0.8),
  );
}

/** How finely a tree is drawn: an index into `cards` and `leaf`. */
const FINE = 0;
const COARSE = 1;
const PLAIN = 2;

function grow(
  shape: Shape,
  level: number,
  seed: number,
  /** The share of its leaves that it has, each the bigger for it. */
  leaves = 1,
): THREE.BufferGeometry {
  const fine = level === FINE;
  const random = rng(seed);
  const g = new Growth();
  const {lumps} = shape;
  let low = Infinity;
  let high = -Infinity;
  const middle = new THREE.Vector3();
  for (const [x, y, z, r, q] of lumps) {
    low = Math.min(low, y - r * q);
    high = Math.max(high, y + r * q);
    middle.add(new THREE.Vector3(x, y, z).multiplyScalar(1 / lumps.length));
  }
  /** Darker low down and further in, where less of the sky gets to. */
  const shadeAt = (p: THREE.Vector3, deep: number): number => {
    const t = THREE.MathUtils.clamp((p.y - low) / (high - low), 0, 1);
    return (GREEN.crownShade + (1 - GREEN.crownShade) * t) * deep;
  };

  const limb = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    r0: number,
    r1: number,
  ): void => {
    const sides = fine ? 7 : level === COARSE ? 4 : 3;
    const d = b.clone().sub(a).normalize();
    const u = new THREE.Vector3(d.z, 0.3, -d.x).cross(d).normalize();
    const w = d.clone().cross(u);
    const out = (k: number): THREE.Vector3 => {
      const t = (k / sides) * Math.PI * 2;
      return u
        .clone()
        .multiplyScalar(Math.cos(t))
        .addScaledVector(w, Math.sin(t));
    };
    for (let k = 0; k < sides; k++) {
      const n0 = out(k);
      const n1 = out(k + 1);
      const p = [
        a.clone().addScaledVector(n0, r0),
        a.clone().addScaledVector(n1, r0),
        b.clone().addScaledVector(n1, r1),
        b.clone().addScaledVector(n0, r1),
      ];
      const n = [n0, n1, n1, n0];
      const k0 = p.map((q, i) => g.put(q, n[i], SOLID, 0, 1, 0, 0))[0];
      g.index.push(k0, k0 + 2, k0 + 1, k0, k0 + 3, k0 + 2);
    }
  };
  if (shape.trunk > 0) {
    const foot = new THREE.Vector3(0, -0.4, 0);
    const fork = new THREE.Vector3(
      (random() - 0.5) * 0.4,
      shape.trunk * 0.55,
      (random() - 0.5) * 0.4,
    );
    limb(foot, new THREE.Vector3(0, 0.35, 0), shape.girth * 1.5, shape.girth);
    limb(new THREE.Vector3(0, 0.35, 0), fork, shape.girth, shape.girth * 0.75);
    limb(
      fork,
      new THREE.Vector3(middle.x, middle.y, middle.z),
      shape.girth * 0.75,
      shape.girth * 0.3,
    );
    if (fine && shape.branches) {
      for (const [x, y, z] of lumps) {
        const from = fork.clone().lerp(middle, random() * 0.5);
        limb(
          from,
          new THREE.Vector3(x, y, z),
          shape.girth * 0.42,
          shape.girth * 0.12,
        );
      }
    }
  }

  // The heart: what is seen between the sprays, which is more leaves in
  // shadow and not the sky behind.
  for (const [x, y, z, r, q] of lumps) {
    const ball =
      level === PLAIN
        ? new THREE.OctahedronGeometry(1, 0)
        : new THREE.IcosahedronGeometry(1, fine ? 2 : 0);
    const at = ball.getAttribute("position");
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    // With few cards to fill it out, the heart does more of the work.
    const share =
      (shape.spray === 1 ? 0.55 : 0.68) * (level === PLAIN ? 1.18 : 1);
    const corners = new Map<string, number>();
    for (let i = 0; i < at.count; i++) {
      n.fromBufferAttribute(at, i);
      const key = `${n.x.toFixed(3)},${n.y.toFixed(3)},${n.z.toFixed(3)}`;
      const known = corners.get(key);
      if (known !== undefined) {
        g.index.push(known);
        continue;
      }
      const bump = 1 + 0.16 * Math.sin(n.x * 5 + x) * Math.sin(n.y * 6 + z);
      p.set(
        x + n.x * r * share * bump,
        y + n.y * r * q * share * bump,
        z + n.z * r * share * bump,
      );
      const made = g.put(p, n, SOLID, 0, shadeAt(p, fine ? 0.5 : 0.7), 1, 0.3);
      corners.set(key, made);
      g.index.push(made);
    }
    ball.dispose();
  }

  // The sprays.
  const total = lumps.reduce((s, l) => s + l[3] * l[3], 0);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const round = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const u = new THREE.Vector3();
  const w = new THREE.Vector3();
  for (const [x, y, z, r, q] of lumps) {
    const count = Math.round((shape.cards[level] * leaves * r * r) / total);
    for (let k = 0; k < count; k++) {
      // Spread evenly over the ball by the golden angle, then nudged.
      const h = 1 - (2 * (k + 0.5)) / count;
      const a = k * 2.39996 + random() * 0.5;
      const f = Math.sqrt(1 - h * h);
      n.set(Math.cos(a) * f, h, Math.sin(a) * f);
      const deep = 0.78 + random() * 0.3;
      p.set(x + n.x * r * deep, y + n.y * r * q * deep, z + n.z * r * deep);
      if (
        lumps.some(
          ([ox, oy, oz, or, oq]) =>
            (ox !== x || oy !== y) &&
            Math.hypot(p.x - ox, (p.y - oy) / oq, p.z - oz) < or * 0.66,
        )
      ) {
        continue;
      }
      round.copy(p).sub(middle).normalize();
      round.lerp(n, 0.55).normalize();
      round.y += 0.18;
      round.normalize();
      facing
        .set(random() - 0.5, random() - 0.5, random() - 0.5)
        .multiplyScalar(1.5)
        .add(n)
        .normalize();
      u.set(random() - 0.5, random() - 0.5, random() - 0.5)
        .cross(facing)
        .normalize();
      w.copy(facing).cross(u);
      const size =
        ((shape.leaf[level] / Math.sqrt(leaves)) * (0.75 + random() * 0.5)) / 2;
      const shade = shadeAt(p, 0.62 + 0.42 * (deep - 0.78) * 3.3);
      const corner = (cu: number, cv: number): number => {
        const o = p
          .clone()
          .addScaledVector(u, cu * size)
          .addScaledVector(w, cv * size)
          // A little cupped, so no spray is ever quite edge-on.
          .addScaledVector(facing, -0.18 * size * (cu * cu + cv * cv - 1));
        return g.put(
          o,
          round,
          (shape.spray + (cu + 1) / 2) / 2,
          (cv + 1) / 2,
          shade,
          1,
          1,
        );
      };
      const k0 = corner(-1, -1);
      corner(1, -1);
      corner(1, 1);
      corner(-1, 1);
      g.index.push(k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3);
    }
  }
  return g.geometry();
}

/** Shader source for anything with leaves on it: wind, and light coming
 *  through from behind. */
const LEAF_VERTEX = /* glsl */ `
  attribute vec3 leafy;
  varying vec3 vLeafy;
  varying vec2 vLeaf;
  uniform vec3 nearFrom;
  uniform vec2 shownFrom;
  ${MELT_VERTEX_GLSL}`;
const WIND = /* glsl */ `
  vLeafy = leafy;
  vLeaf = uv;
  {
    vec3 root = instanceMatrix[3].xyz;
    if (!melt(distance(root, nearFrom), shownFrom.x, shownFrom.y)) transformed *= 0.0;
    float tall = max(0.0, position.y);
    float gust = 0.6 + 0.4 * sin(airTime * 0.35 + root.x * 0.011 + root.z * 0.017);
    transformed.x += sin(airTime * 1.1 + root.x * 0.13) * tall * tall * 0.0016 * gust;
    transformed.z += sin(airTime * 0.9 + root.z * 0.17) * tall * tall * 0.0012 * gust;
    vec3 o = position * 2.1 + root;
    transformed += vec3(sin(airTime * 3.1 + o.x + o.y), sin(airTime * 2.6 + o.z), sin(airTime * 3.4 + o.y)) * 0.035 * leafy.z * gust;
  }`;

/** Leaves are thin: looking toward the sun they glow. */
const glow = (green: string): string => /* glsl */ `
        #if NUM_DIR_LIGHTS > 0
        {
          vec3 L = directionalLights[0].direction;
          float behind = pow(clamp(dot(-normalize(vViewPosition), L) * 0.5 + 0.5, 0.0, 1.0), 3.0);
          float wrap = clamp(0.5 - 0.5 * dot(normal, L), 0.0, 1.0);
          reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.15, 1.1, 0.45) * RECIPROCAL_PI * ${green} * (0.16 + 0.75 * behind) * (0.35 + 0.65 * wrap);
        }
        #endif`;

/** No leaves are drawn this near the camera, metres: so that somebody up in a
 *  tree can be seen there. */
export const leafGap = {value: 0};

function leafMaterial(
  picture: THREE.Texture,
  from: THREE.IUniform,
  /** Nearest and furthest it is drawn. */
  shown: readonly [number, number],
): THREE.MeshStandardMaterial {
  const wood = new THREE.Color(GREEN.trunk);
  return dress(
    new THREE.MeshStandardMaterial({
      map: picture,
      alphaTest: 0.42,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
      roughness: 0.78,
    }),
    {
      uniforms: {
        nearFrom: from,
        leafGap,
        shownFrom: {value: new THREE.Vector2(...shown)},
      },
      vertexPars: LEAF_VERTEX,
      vertex: WIND,
      fragmentPars: /* glsl */ `
        varying vec3 vLeafy;
        varying vec2 vLeaf;
        uniform float leafGap;
        ${MELT_GLSL}`,
      colour: /* glsl */ `
        melted();
        if (vLeafy.y > 0.5 && distance(vWorld, cameraPosition) < leafGap) {
          discard;
        }
        {
          float isLeaf = step(vLeaf.x, 2.0);
          // Shrunk pictures lose their thin parts, and a far tree would go
          // bald: thicken what is left by how much it has been shrunk.
          vec2 across = fwidth(vLeaf) * vec2(1024.0, 512.0);
          float mip = max(0.0, log2(max(across.x, across.y)));
          diffuseColor.a = mix(1.0, diffuseColor.a * (1.0 + mip * 0.32), isLeaf);
          vec3 leafC = diffuseColor.rgb * 1.55;
          vec3 stain = diffuse;
          // Not USE_INSTANCING_COLOR: the fragment stage is never told that.
          #ifdef USE_COLOR
            stain = vColor.rgb;
            leafC /= max(vColor.rgb, vec3(0.004));
            leafC = min(leafC, vec3(4.0));
          #endif
          leafC = mix(vec3(0.34), leafC, isLeaf);
          float bark = 0.75 + 0.35 * sin(vWorld.y * 9.0 + sin(vWorld.x * 23.0) * 2.0) * sin(vWorld.z * 31.0);
          diffuseColor.rgb = mix(vec3(${wood.r.toFixed(3)}, ${wood.g.toFixed(3)}, ${wood.b.toFixed(3)}) * bark, leafC * stain, vLeafy.y) * vLeafy.x;
        }`,
      // The round crown's normal, whichever side of the card is showing.
      bend: "normal = normalize(vNormal);",
      after: glow("vLeafy.y"),
    },
  );
}

/** Squares the plants are sorted into, so that finding the near ones does
 *  not mean asking all of them. */
const CELL = 40;
/** Squares the far trees are drawn in, metres, with `real` at 1. */
const BLOCK = 500;
/** And those the pictures of them are. */
const FLAT = 500;

export async function buildTrees(
  plants: Plants,
  renderer: THREE.WebGLRenderer,
  quality: Quality,
): Promise<Trees> {
  /** How far off they are real ones, as a share of what GREEN says. */
  const real = quality.trees;
  const near = GREEN.near * Math.max(real, GREEN.nearLeast);
  const block = BLOCK * real;
  const group = new THREE.Group();
  const picture = leafPicture();
  const from = {value: new THREE.Vector3(1e9, 0, 0)};
  const detailed = leafMaterial(picture, from, [0, near]);

  const {count, spots: where, shapes, looks: colored, random} = plants;
  /** Those in the square of this size that each is in. */
  const sorted = (size: number, only = -1): Map<string, Array<number>> => {
    const into = new Map<string, Array<number>>();
    for (let i = 0; i < count; i++) {
      if (only >= 0 && shapes[i] !== only) {
        continue;
      }
      const x = Math.floor(where[i * SPOT] / size);
      const key = `${x},${Math.floor(where[i * SPOT + 2] / size)}`;
      const list = into.get(key);
      if (list) {
        list.push(i);
      } else {
        into.set(key, [i]);
      }
    }
    return into;
  };
  const cells = sorted(CELL);
  const at = new THREE.Vector3();

  const squares: Array<{
    sphere: THREE.Sphere;
    make(): [THREE.InstancedMesh, THREE.InstancedMesh];
    /** What `make` made, while it is near enough to be wanted. */
    made: [THREE.InstancedMesh, THREE.InstancedMesh] | null;
    plainFrom: number;
    flatFrom: number;
  }> = [];
  const close: Array<THREE.InstancedMesh> = [];
  const farFrom = SHAPES.map(
    (_, s) => (s === BUSH ? GREEN.flatBush : GREEN.flatTree) * real,
  );
  await breathe();
  const coarse = SHAPES.map((shape, s) => grow(shape, COARSE, 70 + s));
  for (const [s, shape] of SHAPES.entries()) {
    await breathe();
    // One mesh to a square of country, so that those behind the camera are
    // not drawn.
    const plainFrom = (s === BUSH ? GREEN.plainBush : GREEN.plainTree) * real;
    const flatFrom = farFrom[s];
    const looks = [
      {
        geometry: coarse[s],
        material: leafMaterial(picture, from, [near, plainFrom]),
      },
      {
        geometry: grow(shape, PLAIN, 270 + s),
        material: leafMaterial(picture, from, [plainFrom, flatFrom]),
      },
    ];
    const blocks = sorted(block, s);
    let most = 0;
    for (const mine of blocks.values()) {
      await breathe();
      most += mine.length;
      const box = new THREE.Box3();
      for (const i of mine) {
        box.expandByPoint(at.fromArray(where, i * SPOT));
      }
      const sphere = box
        .expandByScalar(GREEN.tallest)
        .getBoundingSphere(new THREE.Sphere());
      const make = (): [THREE.InstancedMesh, THREE.InstancedMesh] => {
        const [far, plain] = looks.map(
          l => new THREE.InstancedMesh(l.geometry, l.material, mine.length),
        );
        const colors = new Float32Array(mine.length * 3);
        far.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
        mine.forEach((i, n) =>
          place(plants, i, far.instanceMatrix.array, colors, n),
        );
        // The same trees in the same places: one list of them does for both.
        plain.instanceMatrix = far.instanceMatrix;
        plain.instanceColor = far.instanceColor;
        for (const mesh of [far, plain]) {
          mesh.boundingSphere = sphere;
          mesh.userData.box = box;
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          mesh.layers.set(UNREFLECTED);
        }
        return [far, plain];
      };
      squares.push({sphere, make, made: null, plainFrom, flatFrom});
    }
    const fine = new THREE.InstancedMesh(
      grow(shape, FINE, 170 + s, quality.leaves),
      detailed,
      Math.max(1, Math.min(most, GREEN.nearMost)),
    );
    fine.count = 0;
    fine.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(fine.instanceMatrix.count * 3),
      3,
    );
    fine.receiveShadow = true;
    // The coarse one is there as well, and its shadow is much the same.
    fine.castShadow = real > 0.5;
    // Which trees are in it changes as you go, and all of them are near.
    fine.frustumCulled = false;
    group.add(fine);
    close.push(fine);
  }

  await breathe();
  // The pictures: all the kinds in a square go in the one mesh.
  const pictures = buildFarTrees(
    renderer,
    picture,
    coarse.map((geometry, s) => ({geometry, from: farFrom[s]})),
    from,
    glow("1.0"),
    quality,
    quality.far.simply ? quality.far : null,
  );
  const nearest = Math.min(...farFrom);
  const whole = sorted(FLAT);
  const flats: Array<{
    mesh: THREE.Mesh;
    sphere: THREE.Sphere;
    box: THREE.Box3;
    /** How many of them there are to be seen from here. */
    seen: number;
  }> = [];
  for (const mine of whole.values()) {
    await breathe();
    // In no order, so that those at the end can be left out, all over.
    for (let k = mine.length - 1; k > 0; k--) {
      const other = Math.floor(random() * (k + 1));
      [mine[k], mine[other]] = [mine[other], mine[k]];
    }
    const spots = new Float32Array(mine.length * 4);
    const looks = new Uint8Array(mine.length * 4);
    const box = new THREE.Box3();
    mine.forEach((i, n) => {
      spots.set(where.subarray(i * SPOT, (i + 1) * SPOT), n * 4);
      for (let c = 0; c < 3; c++) {
        looks[n * 4 + c] = Math.round(
          Math.sqrt(colored[i * LOOK + 5 + c] / FULL) * 255,
        );
      }
      looks[n * 4 + 3] = kindAndTurn(shapes[i], n / mine.length);
      box.expandByPoint(at.fromArray(where, i * SPOT));
    });
    const sphere = box
      .expandByScalar(GREEN.tallest)
      .getBoundingSphere(new THREE.Sphere());
    const mesh = pictures.mesh({spots, looks, sphere});
    mesh.userData.box = box;
    group.add(mesh);
    flats.push({mesh, sphere, box, seen: mine.length});
  }

  const last = new THREE.Vector3(1e9, 0, 0);
  const ahead = new THREE.Vector3();
  const lastAhead = new THREE.Vector3();
  const update = (camera: THREE.PerspectiveCamera): void => {
    const eye = camera.position;
    pictures.eye.copy(eye);
    from.value.copy(eye);
    camera.getWorldDirection(ahead);
    const moved = eye.distanceTo(last) >= GREEN.nearStep;
    if (moved) {
      last.copy(eye);
      sortSquares(eye);
    }
    if (moved || ahead.angleTo(lastAhead) > GREEN.nearTurn) {
      lastAhead.copy(ahead);
      fillNear(camera);
    }
  };
  const sortSquares = (eye: THREE.Vector3): void => {
    // What is sorted out here has to do until the camera has moved this far.
    const spare = GREEN.nearStep;
    const begins = 1 - GREEN.melt;
    for (const square of squares) {
      const {sphere, plainFrom, flatFrom} = square;
      const {radius} = sphere;
      const away = sphere.center.distanceTo(eye);
      if (away - radius - spare >= flatFrom) {
        // Not at once, or going to and fro over the line would keep making it.
        if (square.made && away - radius > flatFrom * 1.4) {
          group.remove(...square.made);
          square.made.forEach(mesh => mesh.dispose());
          square.made = null;
        } else {
          square.made?.forEach(mesh => (mesh.visible = false));
        }
        continue;
      }
      if (!square.made) {
        square.made = square.make();
        group.add(...square.made);
      }
      const [far, plain] = square.made;
      far.visible = away - radius - spare < plainFrom;
      plain.visible =
        away + radius + spare >= plainFrom * begins &&
        away - radius - spare < flatFrom;
      // Both fold their trees away as they are drawn, but not as their
      // shadows are, and one shadow each is enough.
      plain.castShadow = !far.visible;
    }
    for (const flat of flats) {
      const {mesh, sphere, box} = flat;
      const away = sphere.center.distanceTo(eye);
      mesh.visible = away + sphere.radius + spare >= nearest * begins;
      const all = mesh.geometry as THREE.InstancedBufferGeometry;
      all.instanceCount = flat.seen = Math.ceil(
        // By the nearest that any of them can be: all that are left out here
        // have shrunk to nothing by then.
        all.getAttribute("tree").count *
          pictures.shareAt(box.distanceToPoint(eye) - spare),
      );
    }
  };
  /** The real ones are all in one list, which the card draws the whole of. So
   *  only those in front of the camera go in it, or in a lane with trees along
   *  both sides half of the work is for what is behind you. */
  const fillNear = (camera: THREE.PerspectiveCamera): void => {
    const eye = camera.position;
    const spare = GREEN.nearStep;
    const level = Math.hypot(ahead.x, ahead.z);
    const e = camera.projectionMatrix.elements;
    // Corner to corner, and what it may turn before this is done again.
    const half =
      Math.atan(Math.hypot(1 / e[0], 1 / e[5])) + GREEN.nearTurn * 1.5;
    // Looking well up or down, all the way round comes into it; and where the
    // real ones throw the shadows, one behind you may throw one in front.
    const all =
      level < 0.8 || half > 1.5 || close.some(mesh => mesh.castShadow);
    const [fx, fz] = [ahead.x / level, ahead.z / level];
    const [sin, cos] = [Math.sin(half), Math.cos(half)];
    const counts = close.map(() => 0);
    const reach = Math.ceil((near + spare) / CELL);
    const ci = Math.floor(eye.x / CELL);
    const cj = Math.floor(eye.z / CELL);
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        for (const k of cells.get(`${ci + i},${cj + j}`) ?? []) {
          const dx = where[k * SPOT] - eye.x;
          const dy = where[k * SPOT + 1] - eye.y;
          const dz = where[k * SPOT + 2] - eye.z;
          const off = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (off >= near + spare) {
            continue;
          }
          // How far out past the side of the picture.
          const out =
            Math.abs(dx * fz - dz * fx) * cos - (dx * fx + dz * fz) * sin;
          if (!all && out > spare + GREEN.crown * where[k * SPOT + 3]) {
            continue;
          }
          const mesh = close[shapes[k]];
          const n = counts[shapes[k]];
          if (n >= mesh.instanceMatrix.count || !mesh.instanceColor) {
            continue;
          }
          place(
            plants,
            k,
            mesh.instanceMatrix.array,
            mesh.instanceColor.array,
            n,
          );
          counts[shapes[k]]++;
        }
      }
    }
    close.forEach((mesh, s) => {
      mesh.count = counts[s];
      if (!counts[s]) {
        return;
      }
      // Only as far as it is filled: there is room for thousands, and all of
      // it would be sent every few steps.
      for (const list of [mesh.instanceMatrix, mesh.instanceColor]) {
        if (list) {
          list.clearUpdateRanges();
          list.addUpdateRange(0, counts[s] * list.itemSize);
          list.needsUpdate = true;
        }
      }
    });
  };
  const fewer = (share: number): void => {
    pictures.bulk.value = 1 / Math.sqrt(share);
    for (const {mesh, seen} of flats) {
      (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount =
        Math.ceil(seen * share);
    }
  };
  return {group, update, fewer};
}
