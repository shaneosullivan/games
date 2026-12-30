import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {RACING} from "../config";
import {dress} from "../render/lit";
import {decks} from "../world/decks";
import {solids} from "../world/solids";
import type {Streets} from "../world/streets";
import {EDGE, Track} from "./track";

// All that is put out in the streets for a race, and taken in again after it:
// cones with tape between them along the straights, bales of straw and tyres on
// the outside of the bends, plastic barriers over the end of every side road,
// boards with arrows where it turns sharply, and the line with its bunting.
//
// None of it is what stops a kart, which is Track.fence: so there is no gap to
// be found between two bales, and nothing to work out for each of them.

const STRAW = 0xf0dca6;
const RED = 0xd23328;
const WHITE = 0xf3f1ea;
const BLACK = 0x1c1d20;
const FLAGS = [0xd23328, 0xf4b71c, 0x2f7de0, 0x2faa4a, 0xf3f1ea, 0xe87ab0];

/** What there is to put out: how long each is, along the edge, and how far
 *  back from it the middle of it stands. */
const KINDS = {
  cone: {every: RACING.cones, back: 0.22},
  tape: {every: RACING.cones, back: 0.22},
  bale: {every: 1.14, back: 0.3},
  tyres: {every: 0.68, back: 0.34},
  barrier: {every: 1.56, back: 0.28},
  arrowLeft: {every: 4.6, back: 0.95},
  arrowRight: {every: 4.6, back: 0.95},
} as const;
type Kind = keyof typeof KINDS;

/** The most of one kind that is ever drawn at once. */
const MOST = 1100;

const spare = new THREE.Color();

/** Gives a shape one colour, and makes it fit to be joined to others. */
function coloured(
  shape: THREE.BufferGeometry,
  colour: number,
): THREE.BufferGeometry {
  const g = shape.index ? shape.toNonIndexed() : shape;
  const n = g.attributes.position.count;
  spare.set(colour);
  const all = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    spare.toArray(all, k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(all, 3));
  return g;
}

const box = (
  wide: number,
  high: number,
  deep: number,
  x: number,
  y: number,
  z: number,
  colour: number,
): THREE.BufferGeometry =>
  coloured(new THREE.BoxGeometry(wide, high, deep).translate(x, y, z), colour);

function cone(): THREE.BufferGeometry {
  const ring = (
    low: number,
    high: number,
    y0: number,
    y1: number,
    colour: number,
  ): THREE.BufferGeometry =>
    coloured(
      new THREE.CylinderGeometry(high, low, y1 - y0, 14, 1, true).translate(
        0,
        (y0 + y1) / 2,
        0,
      ),
      colour,
    );
  const orange = 0xf0581a;
  return mergeGeometries([
    box(0.42, 0.05, 0.42, 0, 0.025, 0, orange),
    ring(0.155, 0.118, 0.05, 0.26, orange),
    ring(0.118, 0.088, 0.26, 0.43, WHITE),
    ring(0.088, 0.066, 0.43, 0.56, orange),
    ring(0.066, 0.047, 0.56, 0.66, WHITE),
    ring(0.047, 0.03, 0.66, 0.76, orange),
    coloured(
      new THREE.CircleGeometry(0.03, 10)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.76, 0),
      orange,
    ),
  ]);
}

/** Two of them, one on the other, as they are where somebody might hit them. */
function bales(): THREE.BufferGeometry {
  const parts: Array<THREE.BufferGeometry> = [];
  [
    [0, 0.24, 0, 1.12],
    [0.05, 0.71, 0.03, 1.08],
  ].forEach(([x, y, z, long]) => {
    parts.push(box(long, 0.46, 0.5, x, y, z, STRAW));
    // The twine, which bites into it.
    for (const at of [-0.27, 0.27]) {
      parts.push(box(0.022, 0.468, 0.508, x + at, y, z, 0x8a6d3c));
    }
  });
  return mergeGeometries(parts);
}

function tyres(): THREE.BufferGeometry {
  const parts: Array<THREE.BufferGeometry> = [];
  const side: Array<THREE.Vector2> = [];
  for (const [r, y] of [
    [0.16, 0.02],
    [0.25, 0],
    [0.315, 0.035],
    [0.33, 0.105],
    [0.315, 0.175],
    [0.25, 0.21],
    [0.16, 0.19],
  ]) {
    side.push(new THREE.Vector2(r, y));
  }
  for (let k = 0; k < 4; k++) {
    const shape = new THREE.LatheGeometry(side, 14);
    shape.translate(k % 2 ? 0.012 : -0.01, k * 0.208, 0);
    // White takes whatever colour the stack is; the others are only rubber.
    parts.push(coloured(shape, k === 1 || k === 3 ? 0xffffff : 0x2a2a2c));
  }
  return mergeGeometries(parts);
}

/** A hollow one of plastic, filled with water so that it stays put. */
function barrier(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  [
    [-0.27, 0],
    [0.27, 0],
    [0.27, 0.16],
    [0.13, 0.36],
    [0.09, 0.86],
    [-0.09, 0.86],
    [-0.13, 0.36],
    [-0.27, 0.16],
  ].forEach(([x, y], k) => (k ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const long = 1.5;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: long,
    bevelEnabled: false,
  });
  g.translate(0, 0, -long / 2).rotateY(Math.PI / 2);
  g.deleteAttribute("uv");
  const made = coloured(g, 0xffffff);
  const n = made.attributes.position.count;
  made.setAttribute(
    "uv",
    new THREE.BufferAttribute(new Float32Array(n * 2), 2),
  );
  return mergeGeometries([
    made,
    // The holes for a fork-lift, and the lug that hooks it to the next.
    box(0.26, 0.09, 0.552, -0.4, 0.075, 0, 0x3a2a28),
    box(0.26, 0.09, 0.552, 0.4, 0.075, 0, 0x3a2a28),
    box(0.1, 0.5, 0.07, 0.78, 0.5, 0, 0xd8d6cf),
  ]);
}

/** From one cone to the next, in red and white. */
function tape(): THREE.BufferGeometry {
  const parts: Array<THREE.BufferGeometry> = [];
  const count = 12;
  const long = RACING.cones / count;
  for (let k = 0; k < count; k++) {
    const sag = (u: number): number => 0.6 - 0.35 * u * (1 - u);
    const [a, b] = [k / count, (k + 1) / count];
    const g = new THREE.PlaneGeometry(long, 0.085);
    const at = g.attributes.position;
    for (let c = 0; c < at.count; c++) {
      const u = at.getX(c) < 0 ? a : b;
      at.setXYZ(c, u * RACING.cones, sag(u) + at.getY(c), 0);
    }
    parts.push(coloured(g, k % 2 ? WHITE : RED));
  }
  return mergeGeometries(parts);
}

/** A board on two legs that says which way: `way` is 1 for along +x. */
function arrow(way: 1 | -1): THREE.BufferGeometry {
  const parts = [
    box(1.5, 0.62, 0.05, 0, 1.35, 0, WHITE),
    box(0.06, 1.1, 0.06, -0.6, 0.55, -0.05, 0x8d9296),
    box(0.06, 1.1, 0.06, 0.6, 0.55, -0.05, 0x8d9296),
  ];
  for (const at of [-0.46, 0, 0.46]) {
    // Two leaning strokes to each arrow, proud of the board.
    for (const half of [1, -1]) {
      const shape = new THREE.Shape();
      const points: Array<[number, number]> = [
        [-0.17, 0.31],
        [0.03, 0.31],
        [0.2, 0],
        [0, 0],
      ];
      const turned = points.map(([x, y]): [number, number] => [
        (x + at) * way,
        1.35 + y * half,
      ]);
      turned.forEach(([x, y], k) =>
        k ? shape.lineTo(x, y) : shape.moveTo(x, y),
      );
      parts.push(
        coloured(new THREE.ShapeGeometry(shape).translate(0, 0, 0.032), BLACK),
      );
    }
  }
  return mergeGeometries(parts);
}

/** Straw, drawn a stalk at a time. */
function strawPicture(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#c9c2b0";
  c.fillRect(0, 0, size, size);
  let seed = 7;
  const any = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < 2600; k++) {
    const lit = 120 + any() * 135;
    c.strokeStyle = `rgba(${lit},${lit * 0.97},${lit * 0.88},0.75)`;
    c.lineWidth = 1 + any() * 1.6;
    const x = any() * size;
    const y = any() * size;
    const long = 10 + any() * 34;
    const lean = (any() - 0.5) * 1.1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + long * Math.cos(lean), y + long * Math.sin(lean));
    c.stroke();
  }
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.anisotropy = 4;
  return picture;
}

/** One thing that has been put out. */
interface Put {
  x: number;
  z: number;
  at: THREE.Matrix4;
  colour: number;
}

export class Course {
  readonly group = new THREE.Group();
  private readonly put: Record<Kind, Array<Put>>;
  private readonly drawn: Record<Kind, THREE.InstancedMesh>;
  private readonly from = new THREE.Vector3(Infinity, 0, 0);

  constructor(
    private readonly track: Track,
    private readonly streets: Streets,
  ) {
    const plain = dress(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.75,
        side: THREE.DoubleSide,
      }),
    );
    const straw = dress(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        map: strawPicture(),
      }),
    );
    const shapes: Record<Kind, THREE.BufferGeometry> = {
      cone: cone(),
      tape: tape(),
      bale: bales(),
      tyres: tyres(),
      barrier: barrier(),
      arrowLeft: arrow(-1),
      arrowRight: arrow(1),
    };
    this.put = {
      cone: [],
      tape: [],
      bale: [],
      tyres: [],
      barrier: [],
      arrowLeft: [],
      arrowRight: [],
    };
    this.layOut(0);
    this.layOut(1);
    this.drawn = {} as Record<Kind, THREE.InstancedMesh>;
    for (const kind of Object.keys(shapes) as Array<Kind>) {
      const mesh = new THREE.InstancedMesh(
        shapes[kind],
        kind === "bale" ? straw : plain,
        Math.min(MOST, Math.max(1, this.put[kind].length)),
      );
      mesh.count = 0;
      // They are all round whoever is driving, so some always are in sight.
      mesh.frustumCulled = false;
      mesh.castShadow = kind !== "tape";
      mesh.receiveShadow = true;
      // There has to be a colour before it is first drawn, or never.
      mesh.setColorAt(0, spare.set(0xffffff));
      this.drawn[kind] = mesh;
      this.group.add(mesh);
    }
    const painted = dress(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.8,
        // Nearer than the road by a little, or the crown of it comes through.
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    const {over, flat} = this.line();
    const paint = new THREE.Mesh(flat, painted);
    paint.receiveShadow = true;
    this.group.add(paint);
    const line = new THREE.Mesh(over, plain);
    line.castShadow = line.receiveShadow = true;
    this.group.add(line);
  }

  /** What goes where along one side. */
  private layOut(side: 0 | 1): void {
    const {track} = this;
    const {count: n, x, z, dx, dz, bend, baled} = track;
    const hand = side === 0 ? 1 : -1;
    const room = track.room[side];
    const edge = track.edge[side];
    /** How much it turns away from this side, the most there is near by. */
    const outer = (k: number): number => {
      let most = 0;
      for (let m = -6; m <= 6; m++) {
        most = Math.max(most, -hand * bend[track.wrap(k + m)]);
      }
      return most;
    };
    const kindAt = (k: number): Kind | null => {
      if (edge[k] === EDGE.wall) {
        return null;
      }
      if (baled[k] && room[k] < track.room[1 - side][k]) {
        return "bale";
      }
      if (track.tight[side][k]) {
        return "tyres";
      }
      // Whichever it is stays the same for a good stretch.
      const patch = Math.floor((k * track.step) / 46) % 5;
      if (edge[k] === EDGE.mouth) {
        return "barrier";
      }
      if (outer(k) > RACING.bend) {
        return patch % 2 ? "tyres" : "bale";
      }
      return "cone";
    };
    const since = {} as Record<Kind, number>;
    const nth = {} as Record<Kind, number>;
    const last = {} as Record<Kind, [number, number] | null>;
    const lay = (kind: Kind, k: number): void => {
      const {every, back} = KINDS[kind];
      const off = (room[k] + back) * hand;
      const px = x[k] + dz[k] * off;
      const pz = z[k] - dx[k] * off;
      const was = last[kind];
      last[kind] = [px, pz];
      if (!was) {
        // The first tape is back from the second cone.
        since[kind] = kind === "tape" ? 0 : every;
        return;
      }
      const long = Math.hypot(px - was[0], pz - was[1]);
      if (long < 1e-3) {
        return;
      }
      let on = every - since[kind];
      since[kind] += long;
      // The inside of a tight bend runs backwards for a bit.
      if ((px - was[0]) * dx[k] + (pz - was[1]) * dz[k] < 0) {
        since[kind] = every;
        return;
      }
      for (; on <= long; on += every) {
        const t = on / long;
        nth[kind] = (nth[kind] ?? 0) + 1;
        this.stand(
          kind,
          was[0] + (px - was[0]) * t,
          was[1] + (pz - was[1]) * t,
          ((px - was[0]) / long) * hand,
          ((pz - was[1]) / long) * hand,
          nth[kind],
          k,
          hand,
        );
        since[kind] = long - on;
      }
    };
    for (let m = 0; m <= n; m++) {
      const k = m % n;
      const kind = kindAt(k);
      const wanted: Array<Kind> = kind ? [kind] : [];
      if (kind === "cone") {
        wanted.push("tape");
      }
      if (outer(k) > RACING.bend * 2.6 && kind) {
        wanted.push(side === 1 ? "arrowLeft" : "arrowRight");
      }
      for (const one of Object.keys(KINDS) as Array<Kind>) {
        if (wanted.includes(one)) {
          lay(one, k);
        } else {
          last[one] = null;
        }
      }
    }
  }

  /** The top of the ground there, or of what is laid over it: but not of what
   *  goes over the road. */
  private lie(x: number, z: number, k: number): number {
    const {track, streets} = this;
    const road = streets.top(track.x[k], track.z[k]);
    return Math.max(streets.top(x, z), decks.top(x, z, road + 0.45));
  }

  /** Puts one out, if there is nothing in the way of it. `ux` and `uz` are
   *  which way its own right-hand side is, to somebody on the track. */
  private stand(
    kind: Kind,
    px: number,
    pz: number,
    ux: number,
    uz: number,
    nth: number,
    k: number,
    hand: number,
  ): void {
    const y = this.lie(px, pz, k);
    if (
      solids.topNear(px, pz, 0.05) > y + 0.4 ||
      this.inTheWay(px, pz, k, hand > 0 ? 0 : 1)
    ) {
      return;
    }
    // It lies as the ground does, along the edge.
    const half = KINDS[kind].every / 2;
    const slope =
      kind === "cone" || kind === "tyres"
        ? 0
        : this.lie(px + ux * half, pz + uz * half, k) -
          this.lie(px - ux * half, pz - uz * half, k);
    const along = new THREE.Vector3(ux, slope / (2 * half), uz).normalize();
    const out = new THREE.Vector3(-uz, 0, ux);
    const up = new THREE.Vector3().crossVectors(out, along);
    const at = new THREE.Matrix4().makeBasis(along, up, out);
    at.setPosition(px, y - 0.01, pz);
    if (kind === "tape") {
      // Back to the cone before, which on the left of the track is behind it as
      // it was made, and on the right is ahead.
      const from = hand > 0 ? -RACING.cones : 0;
      at.multiply(new THREE.Matrix4().makeTranslation(from, 0, 0));
    }
    const colour =
      kind === "barrier"
        ? nth % 2
          ? RED
          : WHITE
        : kind === "tyres"
          ? Math.floor(nth / 3) % 2
            ? RED
            : WHITE
          : kind === "bale"
            ? [0xffffff, 0xf1e6d0, 0xffeecb][nth % 3]
            : 0xffffff;
    this.put[kind].push({x: px, z: pz, at, colour});
  }

  /** Whether another part of the track goes by there. */
  private inTheWay(px: number, pz: number, k: number, side: 0 | 1): boolean {
    const {track} = this;
    const {count: n, x, z, room} = track;
    for (let m = 0; m < n; m++) {
      const ex = px - x[m];
      const ez = pz - z[m];
      const far = ex * ex + ez * ez;
      if (far > 90) {
        // As many points on as it would take to get here.
        m += Math.max(0, Math.floor((Math.sqrt(far) - 9.5) / track.step) - 1);
        continue;
      }
      const apart = Math.abs(m - k);
      if (Math.min(apart, n - apart) < 12) {
        // On the inside of a hairpin what is off the edge of one half of it is
        // in the middle of the other.
        if (!track.baled[k] && far < (room[side][m] - 0.6) ** 2) {
          return true;
        }
        continue;
      }
      const most = Math.max(room[0][m], room[1][m]);
      if (far < most * most) {
        return true;
      }
    }
    return false;
  }

  /** The line on the road, the arch over it, and the bunting. */
  private line(): {over: THREE.BufferGeometry; flat: THREE.BufferGeometry} {
    const {track, streets} = this;
    const flat: Array<THREE.BufferGeometry> = [];
    const parts: Array<THREE.BufferGeometry> = [];
    const point = (s: number, off: number, up: number): THREE.Vector3 => {
      const {x, z} = track.at(s, off);
      return new THREE.Vector3(x, streets.top(x, z) + up, z);
    };
    const four = (
      a: THREE.Vector3,
      b: THREE.Vector3,
      c: THREE.Vector3,
      d: THREE.Vector3,
      colour: number,
      into = parts,
    ): void => {
      const g = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]);
      g.computeVertexNormals();
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(12), 2));
      into.push(coloured(g, colour));
    };
    const left = track.room[0][0];
    const right = track.room[1][0];
    const wide = left + right;
    const across = Math.round(wide / 0.5);
    const each = wide / across;
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < across; k++) {
        const s = row * each - each * 2;
        const o = left - k * each;
        // Clear of the road, or the two would flicker.
        const up = 0.05;
        four(
          point(s, o, up),
          point(s, o - each, up),
          point(s + each, o - each, up),
          point(s + each, o, up),
          (row + k) % 2 ? BLACK : WHITE,
          flat,
        );
      }
    }
    /** A pole each side, and what they hold up. */
    const poles = (
      s: number,
      high: number,
      thick: number,
      colour: number,
    ): [THREE.Vector3, THREE.Vector3] => {
      const i = track.at(s, 0).i;
      return [track.room[0][i] + 0.5, -track.room[1][i] - 0.5].map(off => {
        const foot = point(s, off, 0);
        parts.push(
          coloured(
            new THREE.CylinderGeometry(thick, thick * 1.15, high, 10).translate(
              foot.x,
              foot.y + high / 2,
              foot.z,
            ),
            colour,
          ),
        );
        return foot.setY(foot.y + high);
      }) as [THREE.Vector3, THREE.Vector3];
    };
    const [a, b] = poles(0, 5.1, 0.09, WHITE);
    const down = (p: THREE.Vector3, by: number): THREE.Vector3 =>
      p.clone().setY(p.y - by);
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const squares = Math.round(long / 0.3);
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < squares; k++) {
        const p = a.clone().lerp(b, k / squares);
        const q = a.clone().lerp(b, (k + 1) / squares);
        four(
          down(p, 0.1 + row * 0.3),
          down(p, 0.4 + row * 0.3),
          down(q, 0.4 + row * 0.3),
          down(q, 0.1 + row * 0.3),
          (row + k) % 2 ? BLACK : WHITE,
        );
      }
    }
    for (const s of [-24, -16, -8, 8, 16, 24, 32]) {
      const [p, q] = poles(s, 4.4, 0.05, 0xb9bec2);
      const far = p.distanceTo(q);
      const count = Math.round(far / 0.42);
      const on = (t: number): THREE.Vector3 =>
        down(p.clone().lerp(q, t), 0.05 + 0.55 * 4 * t * (1 - t));
      for (let k = 0; k < count; k++) {
        const u = on((k + 0.08) / count);
        const v = on((k + 0.92) / count);
        const tip = down(u.clone().add(v).multiplyScalar(0.5), 0.42);
        // They do not all hang the same way.
        const blown = Math.sin(k * 2.3 + s) * 0.1;
        const {i} = track.at(s, 0);
        tip.x += track.dx[i] * blown;
        tip.z += track.dz[i] * blown;
        four(u, tip, tip, v, FLAGS[(k + Math.abs(s)) % FLAGS.length]);
        four(
          on(k / count),
          down(on(k / count), 0.025),
          down(on((k + 1) / count), 0.025),
          on((k + 1) / count),
          WHITE,
        );
      }
    }
    return {over: mergeGeometries(parts), flat: mergeGeometries(flat)};
  }

  /** Draws the ones that are near enough. */
  update(eye: THREE.Vector3): void {
    const {from, put, drawn} = this;
    if (from.distanceTo(eye) < RACING.every) {
      return;
    }
    from.copy(eye);
    const far = RACING.seenFrom * RACING.seenFrom;
    for (const kind of Object.keys(put) as Array<Kind>) {
      const mesh = drawn[kind];
      let n = 0;
      for (const {x, z, at, colour} of put[kind]) {
        const dx = x - eye.x;
        const dz = z - eye.z;
        if (dx * dx + dz * dz < far && n < mesh.instanceMatrix.count) {
          mesh.setMatrixAt(n, at);
          mesh.setColorAt(n, spare.set(colour));
          n++;
        }
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  /** How many of each there are, for whoever is checking. */
  get counts(): Record<string, number> {
    return Object.fromEntries(
      Object.entries(this.put).map(([kind, all]) => [kind, all.length]),
    );
  }
}
