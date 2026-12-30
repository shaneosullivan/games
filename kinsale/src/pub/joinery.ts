import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

// What the inside of the pub is put together from: boxes, turned things, tubes
// and flat pictures, each of some stuff and stained some colour. All there is of
// one stuff is one mesh, so the whole room is about a dozen of them.

export type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
type V3 = readonly [number, number, number];

export const canvas = (
  w: number,
  h: number,
  draw: Draw,
  repeats = false,
): THREE.CanvasTexture => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) {
    throw new Error("no 2D canvas to paint the pub on");
  }
  draw(g, w, h);
  const made = new THREE.CanvasTexture(c);
  made.colorSpace = THREE.SRGBColorSpace;
  made.anisotropy = 4;
  if (repeats) {
    made.wrapS = made.wrapT = THREE.RepeatWrapping;
  }
  return made;
};

const speckle =
  (ground: string, bits: ReadonlyArray<string>, many: number, big: number) =>
  (g: CanvasRenderingContext2D, w: number, h: number): void => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < many; k++) {
      g.fillStyle = bits[k % bits.length];
      const s = big * (0.5 + Math.random());
      g.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
  };

const timber: Draw = (g, w, h) => {
  g.fillStyle = "#d8d0c8";
  g.fillRect(0, 0, w, h);
  for (let k = 0; k < 260; k++) {
    const x = Math.random() * w;
    g.strokeStyle = `rgba(${k % 3 ? "20,8,4" : "255,235,215"},${0.05 + Math.random() * 0.12})`;
    g.lineWidth = 0.6 + Math.random() * 2;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + 7, h * 0.3, x - 7, h * 0.7, x, h);
    g.stroke();
  }
};

const quarry: Draw = (g, w, h) => {
  g.fillStyle = "#3b2a22";
  g.fillRect(0, 0, w, h);
  const n = 4;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const light = 26 + ((i * 7 + j * 11) % 5) * 2.4;
      g.fillStyle = `hsl(${12 + ((i * 3 + j) % 3) * 2}, 48%, ${light}%)`;
      g.fillRect((i * w) / n + 2, (j * h) / n + 2, w / n - 4, h / n - 4);
    }
  }
};

const stones: Draw = (g, w, h) => {
  g.fillStyle = "#4a4038";
  g.fillRect(0, 0, w, h);
  let y = 0;
  while (y < h) {
    const tall = 14 + Math.random() * 22;
    let x = -Math.random() * 40;
    while (x < w) {
      const wide = 26 + Math.random() * 60;
      g.fillStyle = `hsl(${22 + Math.random() * 18}, ${10 + Math.random() * 16}%, ${32 + Math.random() * 24}%)`;
      g.beginPath();
      g.roundRect(x + 1.5, y + 1.5, wide - 3, tall - 3, 5);
      g.fill();
      x += wide;
    }
    y += tall;
  }
};

const buttoned: Draw = (g, w, h) => {
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, w, h);
  for (const [x, y] of [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
    [w / 2, h / 2],
  ]) {
    const dark = g.createRadialGradient(x, y, 1, x, y, w * 0.36);
    dark.addColorStop(0, "rgba(0,0,0,0.75)");
    dark.addColorStop(0.2, "rgba(0,0,0,0.25)");
    dark.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = dark;
    g.fillRect(0, 0, w, h);
  }
};

const plaster: Draw = (g, w, h) => {
  speckle("#e9e2d2", ["#fbf6ea", "#cfc6b2", "#ded6c4"], 3200, 5)(g, w, h);
};

const carpet: Draw = speckle(
  "#6b5a4f",
  ["#8d7a6c", "#4b3d36", "#a3937f", "#5e4a42", "#7c6c66"],
  9000,
  3,
);

const marble: Draw = (g, w, h) => {
  g.fillStyle = "#e6e0d2";
  g.fillRect(0, 0, w, h);
  for (let k = 0; k < 26; k++) {
    g.strokeStyle = `rgba(110,104,98,${0.08 + Math.random() * 0.25})`;
    g.lineWidth = 0.5 + Math.random() * 2.4;
    g.beginPath();
    let [x, y] = [Math.random() * w, Math.random() * h];
    g.moveTo(x, y);
    for (let j = 0; j < 5; j++) {
      x += (Math.random() - 0.4) * w * 0.3;
      y += (Math.random() - 0.5) * h * 0.24;
      g.lineTo(x, y);
    }
    g.stroke();
  }
};

/** How each stuff is: its picture, and how many metres of it that is. */
const STUFFS = {
  wood: {draw: timber, metres: 0.8, rough: 0.34, bump: 0},
  paint: {draw: null, metres: 1, rough: 0.6, bump: 0},
  gloss: {draw: null, metres: 1, rough: 0.16, bump: 0},
  metal: {draw: null, metres: 1, rough: 0.24, bump: 0},
  tiles: {draw: quarry, metres: 0.62, rough: 0.5, bump: 1.5},
  carpet: {draw: carpet, metres: 0.7, rough: 1, bump: 0},
  stone: {draw: stones, metres: 1.5, rough: 0.9, bump: 5},
  ceiling: {draw: plaster, metres: 0.55, rough: 0.95, bump: 4},
  leather: {draw: buttoned, metres: 0.2, rough: 0.42, bump: 2},
  marble: {draw: marble, metres: 1, rough: 0.2, bump: 0},
  glow: {draw: null, metres: 1, rough: 1, bump: 0},
} as const;
export type Stuff = keyof typeof STUFFS;

const white = new THREE.Color(0xffffff);
const move = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const about = new THREE.Euler();
const one = new THREE.Vector3(1, 1, 1);
const where = new THREE.Vector3();

export class Joinery {
  private readonly parts = new Map<Stuff, Array<THREE.BufferGeometry>>();
  private readonly pictures = new THREE.Group();
  /** Everything after this is put here, and turned like this about y. */
  private readonly frame = new THREE.Matrix4();

  /** Whatever `make` makes is made about here, turned about y. */
  at(x: number, y: number, z: number, yaw: number, make: () => void): void {
    const kept = this.frame.clone();
    this.frame.multiply(
      new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z),
    );
    make();
    this.frame.copy(kept);
  }

  add(stuff: Stuff, shape: THREE.BufferGeometry, tint: number): void {
    const made = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(made.attributes)) {
      if (!["position", "normal", "uv"].includes(name)) {
        made.deleteAttribute(name);
      }
    }
    made.applyMatrix4(this.frame);
    const n = made.attributes.position.count;
    const c = new THREE.Color(tint);
    const colours = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      c.toArray(colours, k * 3);
    }
    made.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    const all = this.parts.get(stuff) ?? [];
    all.push(made);
    this.parts.set(stuff, all);
  }

  /** A box about its middle, `tilt` radians about x, y and then z. */
  box(
    stuff: Stuff,
    at: V3,
    size: V3,
    tint: number,
    tilt: V3 = [0, 0, 0],
  ): void {
    const [w, h, d] = size;
    const made = new THREE.BoxGeometry(w, h, d);
    const {uv} = made.attributes;
    const {metres} = STUFFS[stuff];
    // Each face by its own size, with the grain along the longer way.
    const faces = [
      [d, h],
      [d, h],
      [w, d],
      [w, d],
      [w, h],
      [w, h],
    ];
    const start = (at[0] * 0.37 + at[2] * 0.71 + at[1] * 0.13) % 1;
    for (let k = 0; k < uv.count; k++) {
      const [a, b] = faces[Math.floor(k / 4)];
      const u = (uv.getX(k) * a) / metres;
      const v = (uv.getY(k) * b) / metres;
      const along = stuff === "wood" && a > b;
      uv.setXY(k, start + (along ? v : u), along ? u : v);
    }
    made.applyMatrix4(
      move.compose(
        where.set(...at),
        turn.setFromEuler(about.set(...tilt)),
        one,
      ),
    );
    this.add(stuff, made, tint);
  }

  /** Something turned on a lathe: how wide it is at each height. */
  turned(
    stuff: Stuff,
    at: V3,
    rows: ReadonlyArray<readonly [number, number]>,
    tint: number,
    sides = 14,
    tilt: V3 = [0, 0, 0],
  ): void {
    const made = new THREE.LatheGeometry(
      rows.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)),
      sides,
    );
    made.applyMatrix4(
      move.compose(
        where.set(...at),
        turn.setFromEuler(about.set(...tilt)),
        one,
      ),
    );
    this.add(stuff, made, tint);
  }

  /** A round top with an edge to it. */
  disc(stuff: Stuff, at: V3, r: number, thick: number, tint: number): void {
    this.turned(
      stuff,
      at,
      [
        [0, 0],
        [r, 0],
        [r, thick],
        [0, thick],
      ],
      tint,
      28,
    );
  }

  /** A rod from one place to another. */
  rod(
    stuff: Stuff,
    from: V3,
    to: V3,
    r: number,
    tint: number,
    r1 = r,
    sides = 8,
  ): void {
    const a = new THREE.Vector3(...from);
    const run = new THREE.Vector3(...to).sub(a);
    const long = run.length();
    const made = new THREE.CylinderGeometry(r1, r, long, sides);
    made.translate(0, long / 2, 0);
    made.applyMatrix4(
      move.compose(
        a,
        turn.setFromUnitVectors(new THREE.Vector3(0, 1, 0), run.normalize()),
        one,
      ),
    );
    this.add(stuff, made, tint);
  }

  /** A tube through some places, smoothly. */
  bent(
    stuff: Stuff,
    through: ReadonlyArray<V3>,
    r: number,
    tint: number,
  ): void {
    const line = new THREE.CatmullRomCurve3(
      through.map(p => new THREE.Vector3(...p)),
    );
    this.add(
      stuff,
      new THREE.TubeGeometry(line, through.length * 5, r, 7),
      tint,
    );
  }

  tri(stuff: Stuff, a: V3, b: V3, c: V3, tint: number): void {
    const made = new THREE.BufferGeometry();
    made.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3),
    );
    made.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0], 2),
    );
    made.computeVertexNormals();
    this.add(stuff, made, tint);
  }

  /** A flat picture, facing +z until it is turned. `lit` is one that shines by
   *  itself, such as a window. */
  picture(
    at: V3,
    size: readonly [number, number],
    yaw: number,
    draw: Draw,
    more: {lit?: number; clear?: boolean; sharp?: number; roll?: number} = {},
  ): void {
    const px = more.sharp ?? 360;
    const map = canvas(
      Math.max(16, Math.round(size[0] * px)),
      Math.max(16, Math.round(size[1] * px)),
      draw,
    );
    const material = more.lit
      ? new THREE.MeshBasicMaterial({
          map,
          color: white.clone().multiplyScalar(more.lit),
          transparent: more.clear ?? false,
        })
      : new THREE.MeshStandardMaterial({
          map,
          roughness: 0.55,
          transparent: more.clear ?? false,
          alphaTest: more.clear ? 0.05 : 0,
        });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), material);
    mesh.applyMatrix4(
      this.frame
        .clone()
        .multiply(
          move.compose(
            where.set(...at),
            turn.setFromEuler(about.set(0, yaw, more.roll ?? 0)),
            one,
          ),
        ),
    );
    mesh.receiveShadow = true;
    this.pictures.add(mesh);
  }

  /** The lot, done. */
  build(): THREE.Group {
    const group = new THREE.Group();
    group.add(this.pictures);
    for (const [stuff, parts] of this.parts) {
      const {draw, rough, bump} = STUFFS[stuff];
      const map = draw && canvas(512, 512, draw, true);
      const all = mergeGeometries(parts);
      parts.forEach(p => p.dispose());
      const material =
        stuff === "glow"
          ? new THREE.MeshBasicMaterial({vertexColors: true})
          : new THREE.MeshStandardMaterial({
              vertexColors: true,
              map,
              roughness: rough,
              metalness: stuff === "metal" ? 1 : 0,
              bumpMap: bump ? map : null,
              bumpScale: bump,
            });
      if (stuff === "glow") {
        material.color.setScalar(4);
      }
      const mesh = new THREE.Mesh(all, material);
      mesh.castShadow = !["glow", "ceiling"].includes(stuff);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}
