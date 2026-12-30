import * as THREE from "three";
import {GARDEN} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {LAYER} from "../render/surfaces";
import {pipe} from "./steps";
import {drum} from "./trimmings";

// The pieces a garden is made of: walls that follow a slope, railings, and
// the plants that are more a shape than a bush.

type Spot = readonly [x: number, z: number];
type Lie = (x: number, z: number) => number;

const IRON = new THREE.Color(0x17181a);
const STEEL = new THREE.Color(0x9aa2a6);
const WHITE = new THREE.Color(0xeeeeea);
const GOLD = new THREE.Color(0xc9a24a);

/** Splits a line into short pieces, each with the ground at both its ends. */
export function along(
  line: ReadonlyArray<Spot>,
  every: number,
  lie: Lie,
  each: (p: THREE.Vector3, q: THREE.Vector3) => void,
): void {
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k];
    const [bx, bz] = line[k + 1];
    const pieces = Math.max(
      1,
      Math.round(Math.hypot(bx - ax, bz - az) / every),
    );
    const at = (s: number): THREE.Vector3 => {
      const x = ax + ((bx - ax) * s) / pieces;
      const z = az + ((bz - az) * s) / pieces;
      return new THREE.Vector3(x, lie(x, z), z);
    };
    for (let s = 0; s < pieces; s++) {
      each(at(s), at(s + 1));
    }
  }
}

/** A wall whose top runs with the ground, with a coping on it. */
export function wallAlong(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  lie: Lie,
  tall: number,
  thick: number,
  face: THREE.Color,
  coping: THREE.Color | null,
  /** How far it goes down below its line, so no slope shows under it. */
  deep = 0.8,
): void {
  let last: THREE.Vector3 | null = null;
  const end = (p: THREE.Vector3, q: THREE.Vector3): void => {
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const u = {x: (q.x - p.x) / len, z: (q.z - p.z) / len};
    b.box(p.x, p.y - deep, p.z, u.x, u.z, 0.02, thick, tall + deep, face);
  };
  const pieces: Array<{p: THREE.Vector3; q: THREE.Vector3; n: THREE.Vector3}> =
    [];
  along(line, 1.5, lie, (p, q) => {
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const n = new THREE.Vector3(-(q.z - p.z) / len, 0, (q.x - p.x) / len);
    pieces.push({p, q, n});
  });
  /** Which way is out at a joint: half way between the two that meet there, or
   *  light shows through on the outside of every bend. */
  const mitre = (n: THREE.Vector3, other?: THREE.Vector3): THREE.Vector3 => {
    const share = other ? 1 + n.dot(other) : 0;
    // Round a sharp corner it would be a spike.
    return other && share > 0.6 ? n.clone().add(other).divideScalar(share) : n;
  };
  pieces.forEach(({p, q, n}, k) => {
    const [was, next] = [pieces[k - 1], pieces[k + 1]];
    const joins = was && was.q.distanceTo(p) <= 0.01;
    if (!joins) {
      end(p, q);
    }
    last = q;
    const atP = mitre(n, joins ? was.n : undefined);
    const atQ = mitre(
      n,
      next && next.p.distanceTo(q) <= 0.01 ? next.n : undefined,
    );
    const to = (e: THREE.Vector3, o: number, up: number): THREE.Vector3 =>
      e
        .clone()
        .addScaledVector(e === p ? atP : atQ, o)
        .setY(e.y + up);
    const w = thick / 2;
    for (const s of [-1, 1]) {
      b.quad(
        to(p, w * s, -deep),
        to(q, w * s, -deep),
        to(q, w * s, tall),
        to(p, w * s, tall),
        n.clone().multiplyScalar(s),
        face,
      );
    }
    const lip = coping ? 0.04 : 0;
    const top = coping ? 0.07 : 0;
    b.quad(
      to(p, -w - lip, tall + top),
      to(q, -w - lip, tall + top),
      to(q, w + lip, tall + top),
      to(p, w + lip, tall + top),
      UP,
      coping ?? face,
    );
    if (coping) {
      for (const s of [-1, 1]) {
        b.quad(
          to(p, (w + lip) * s, tall),
          to(q, (w + lip) * s, tall),
          to(q, (w + lip) * s, tall + top),
          to(p, (w + lip) * s, tall + top),
          n.clone().multiplyScalar(s),
          coping,
        );
      }
    }
  });
  if (last && line.length > 1) {
    const [x, z] = line[line.length - 2];
    end(last, new THREE.Vector3(x, 0, z));
  }
}

export type Railing =
  "estate" | "pipe" | "picket" | "white" | "iron" | "gilt" | "slats" | "screen";

/** Railings and fences, each the way that kind is made. */
export function railing(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  lie: Lie,
  kind: Railing,
  tall: number,
): void {
  const R = GARDEN.railing[kind];
  const color = {
    estate: IRON,
    iron: IRON,
    gilt: IRON,
    pipe: STEEL,
    picket: WHITE,
    white: WHITE,
    slats: new Paint(R.color, LAYER.planks),
    screen: new Paint(R.color, LAYER.planks),
  }[kind];
  along(line, R.post, lie, (p, q) => {
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const dx = (q.x - p.x) / len;
    const dz = (q.z - p.z) / len;
    for (const e of [p, q]) {
      b.box(e.x, e.y - 0.3, e.z, dx, dz, R.thick, R.thick, tall + 0.3, color);
    }
    const up = (e: THREE.Vector3, y: number): THREE.Vector3 =>
      e.clone().setY(e.y + y);
    for (const y of R.rails) {
      pipe(b, up(p, y * tall), up(q, y * tall), R.rail, color);
    }
    if (kind === "slats" || kind === "screen") {
      const n = {x: -dz, y: 0, z: dx};
      for (const s of [-1, 1]) {
        const o = (e: THREE.Vector3, y: number): THREE.Vector3 =>
          new THREE.Vector3(
            e.x + n.x * 0.02 * s,
            e.y + y,
            e.z + n.z * 0.02 * s,
          );
        b.quad(
          o(p, 0.05),
          o(q, 0.05),
          o(q, tall - 0.04),
          o(p, tall - 0.04),
          {x: n.x * s, y: 0, z: n.z * s},
          color,
        );
      }
      return;
    }
    if (!R.bars) {
      return;
    }
    const n = Math.max(1, Math.round(len / R.bars));
    for (let k = 1; k < n; k++) {
      const m = p.clone().lerp(q, k / n);
      const w = kind === "picket" ? 0.07 : 0.018;
      b.box(m.x, m.y + 0.05, m.z, dx, dz, w, 0.018, tall - 0.05, color);
      if (kind === "gilt") {
        b.box(m.x, m.y + tall, m.z, dx, dz, 0.045, 0.03, 0.09, GOLD);
        b.box(m.x, m.y + tall + 0.09, m.z, dx, dz, 0.02, 0.02, 0.06, GOLD);
      }
    }
  });
}

/** A bush kept to a shape with shears: a dome, or a pointed cone. */
export function clipped(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  size: number,
  color: number,
  cone: boolean,
): void {
  const leaf = new Paint(color, LAYER.foliage);
  const rows: Array<[number, number]> = cone
    ? [
        [0.8, 0],
        [1, 0.5],
        [0.72, 1.3],
        [0.3, 2],
        [0, 2.2],
      ]
    : [
        [0.75, 0],
        [1, 0.45],
        [0.92, 0.95],
        [0.6, 1.4],
        [0, 1.6],
      ];
  const r = size * (cone ? 0.55 : 0.8);
  const sides = 12;
  for (let k = 0; k + 1 < rows.length; k++) {
    for (let s = 0; s < sides; s++) {
      const p = (row: number, a: number): THREE.Vector3 => {
        const t = (a / sides) * Math.PI * 2;
        return new THREE.Vector3(
          x + Math.cos(t) * rows[row][0] * r,
          y + rows[row][1] * size * 0.8,
          z + Math.sin(t) * rows[row][0] * r,
        );
      };
      const t = ((s + 0.5) / sides) * Math.PI * 2;
      b.quad(
        p(k, s),
        p(k, s + 1),
        p(k + 1, s + 1),
        p(k + 1, s),
        {x: Math.cos(t), y: 0.3 + k * 0.4, z: Math.sin(t)},
        leaf,
      );
    }
  }
}

/** New Zealand flax; or, up on a trunk, the cabbage palm. */
export function spiky(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  size: number,
  palm: boolean,
  color: number,
  random: () => number,
): void {
  const foot = palm ? size * 1.5 : 0;
  if (palm) {
    const bark = new Paint(0x7a6a55, LAYER.bark);
    drum(b, x, y - 0.2, z, 0.17, 0.11, foot + 0.25, 8, bark);
  }
  const blades = palm ? 60 : 34;
  for (let k = 0; k < blades; k++) {
    const turn = random() * Math.PI * 2;
    const rise = palm ? -0.5 + random() * 1.9 : 0.6 + random() * 0.8;
    const long = size * (0.75 + random() * 0.4);
    const dx = Math.cos(turn) * Math.cos(rise);
    const dz = Math.sin(turn) * Math.cos(rise);
    const root = new THREE.Vector3(x, y + foot, z);
    const tip = new THREE.Vector3(
      x + dx * long,
      y + foot + Math.sin(rise) * long,
      z + dz * long,
    );
    const mid = root.clone().lerp(tip, 0.45);
    mid.y += long * 0.08;
    const s = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn));
    s.multiplyScalar(0.045 * size);
    const green = new THREE.Color(color).multiplyScalar(0.7 + random() * 0.6);
    for (const n of [UP, {x: 0, y: -1, z: 0}]) {
      b.tri(root, mid.clone().add(s), mid.clone().sub(s), n, green);
      b.tri(tip, mid.clone().add(s), mid.clone().sub(s), n, green);
    }
  }
}
