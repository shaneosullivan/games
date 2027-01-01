import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The one shape the person is made of: a tube whose rings can be any size
// and anywhere, smoothed from each to the next and closed at both ends. A
// body, a sleeve, a shoe and a ponytail are all that.

/** How finely they are cut, as a share of what each asks for both ways. */
let fine = 1;
let whole = false;

/** From here on everybody is made this finely. Cut half as fine they are a
 *  quarter of the triangles, of which somebody has more than a street does. */
export function peopleAt(share: number): void {
  fine = share;
}

export const cutDown = (): boolean => fine < 1;

/** Whatever is made until this is taken back is as fine as it can be. */
export function finest(on: boolean): void {
  whole = on;
}

const cut = (most: number, least: number): number =>
  whole ? most : Math.min(most, Math.max(least, Math.round(most * fine)));

/** A ring of a tube: where its middle is, and half its width and depth. */
export interface Ring {
  x?: number;
  y: number;
  z?: number;
  rx: number;
  rz: number;
}

/** What colour a spot is: how far down the tube, 0 to 1, and which way round,
 *  in radians from straight ahead (+z) towards +x. */
export type Colour = THREE.Color | ((t: number, round: number) => THREE.Color);

export const paint = (hex: number): THREE.Color => new THREE.Color(hex);

function curve(a: number, b: number, c: number, d: number, t: number): number {
  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t)
  );
}

export function tube(
  rings: ReadonlyArray<Ring>,
  colour: Colour,
  around = 16,
  between = 5,
  /** Never fewer round than this, for what is striped all the way round. */
  least = 6,
): THREE.BufferGeometry {
  around = cut(around, least);
  between = cut(between, 2);
  const at: Array<number> = [];
  const col: Array<number> = [];
  const index: Array<number> = [];
  const spans = (rings.length - 1) * between;
  const add = (
    x: number,
    y: number,
    z: number,
    t: number,
    round: number,
  ): void => {
    at.push(x, y, z);
    const c = typeof colour === "function" ? colour(t, round) : colour;
    col.push(c.r, c.g, c.b);
  };
  const middle = (t: number): Required<Ring> => {
    const u = t * (rings.length - 1);
    const k = Math.min(rings.length - 2, Math.floor(u));
    const f = u - k;
    const r = (n: number): Ring =>
      rings[Math.min(rings.length - 1, Math.max(0, n))];
    const pick = (of: (r: Ring) => number): number =>
      curve(of(r(k - 1)), of(r(k)), of(r(k + 1)), of(r(k + 2)), f);
    return {
      x: pick(p => p.x ?? 0),
      y: pick(p => p.y),
      z: pick(p => p.z ?? 0),
      rx: Math.max(
        0.0005,
        pick(p => p.rx),
      ),
      rz: Math.max(
        0.0005,
        pick(p => p.rz),
      ),
    };
  };
  for (let j = 0; j <= spans; j++) {
    const t = j / spans;
    const m = middle(t);
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      add(m.x + Math.sin(a) * m.rx, m.y, m.z + Math.cos(a) * m.rz, t, a);
    }
  }
  for (let j = 0; j < spans; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * around + i;
      const b = j * around + ((i + 1) % around);
      index.push(a, a + around, b, b, a + around, b + around);
    }
  }
  for (const end of [0, 1]) {
    const m = middle(end);
    add(m.x, m.y, m.z, end, 0);
    const tip = at.length / 3 - 1;
    const first = end * spans * around;
    for (let i = 0; i < around; i++) {
      const a = first + i;
      const b = first + ((i + 1) % around);
      index.push(tip, ...(end ? [b, a] : [a, b]));
    }
  }
  // Written for rings that go down; those that go up come out inside out.
  if (rings[rings.length - 1].y > rings[0].y) {
    index.reverse();
  }
  return finish(at, col, index);
}

function finish(
  at: ReadonlyArray<number>,
  col: ReadonlyArray<number>,
  index: Array<number>,
): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A ball, or a squashed one. */
export function ball(
  x: number,
  y: number,
  z: number,
  r: readonly [number, number, number],
  colour: THREE.Color,
  around = 12,
): THREE.BufferGeometry {
  const sides = cut(around, 5);
  const g = new THREE.SphereGeometry(1, sides, Math.ceil(sides * 0.7));
  g.scale(...r).translate(x, y, z);
  g.deleteAttribute("uv");
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    colour.toArray(col, k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** A closed surface round the origin: how far out it is each way. The way is
 *  which way round from straight ahead, and how far up, in radians. */
export function shell(
  out: (round: number, up: number, way: THREE.Vector3) => number,
  colour: THREE.Color,
  around: number,
  down: number,
  /** Or just so, whatever anybody has asked for. */
  exactly = false,
): THREE.BufferGeometry {
  if (!exactly) {
    around = cut(around, 24);
    down = cut(down, 16);
  }
  const at: Array<number> = [];
  const col: Array<number> = [];
  const index: Array<number> = [];
  const way = new THREE.Vector3();
  for (let j = 0; j <= down; j++) {
    const up = Math.PI / 2 - (j / down) * Math.PI;
    for (let i = 0; i < around; i++) {
      const round = (i / around) * Math.PI * 2;
      const side = round > Math.PI ? round - Math.PI * 2 : round;
      way.set(
        Math.sin(round) * Math.cos(up),
        Math.sin(up),
        Math.cos(round) * Math.cos(up),
      );
      const r = out(side, up, way);
      at.push(way.x * r, way.y * r, way.z * r);
      col.push(colour.r, colour.g, colour.b);
      if (j < down) {
        const a = j * around + i;
        const b = j * around + ((i + 1) % around);
        index.push(a, a + around, b, b, a + around, b + around);
      }
    }
  }
  return finish(at, col, index);
}

/** A sheet that goes all the way round, wherever it is told to be: which way
 *  round from straight ahead, from -PI to PI, and how far along, 0 to 1, from
 *  the top of it out and down. */
export function sheet(
  where: (round: number, t: number) => readonly [number, number, number],
  colour: Colour,
  around: number,
  along: number,
): THREE.BufferGeometry {
  around = cut(around, 24);
  along = cut(along, 4);
  const at: Array<number> = [];
  const col: Array<number> = [];
  const index: Array<number> = [];
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      const round = a > Math.PI ? a - Math.PI * 2 : a;
      at.push(...where(round, j / along));
      const c =
        typeof colour === "function" ? colour(j / along, round) : colour;
      col.push(c.r, c.g, c.b);
      if (j < along) {
        const n = j * around + i;
        const m = j * around + ((i + 1) % around);
        index.push(n, n + around, m, m, n + around, m + around);
      }
    }
  }
  return finish(at, col, index);
}

export function join(
  parts: ReadonlyArray<THREE.BufferGeometry>,
): THREE.BufferGeometry {
  const all = mergeGeometries([...parts]);
  parts.forEach(p => p.dispose());
  return all;
}
