import * as THREE from "three";
import {BONE_NAMES, JOINTS, LEGS, TAIL_BONES, TAIL_STEP} from "./bones";

/**
 * Sculpts the cat.
 *
 * The body is described as soft shapes — round-ended cones and eggs — that
 * melt into one another where they meet, and then a skin is drawn round the
 * lot. That is what makes it one animal rather than a pile of balls: there is
 * no seam at a shoulder because there is no shoulder *piece*. It is worked
 * out once, when the page loads, and takes a fraction of a second.
 *
 * Every shape belongs to a bone, so the same description also says which
 * bones move which bit of skin.
 */

export interface Shape {
  bone: number;
  /** How widely it melts into its neighbours. */
  blend: number;
  distance: (x: number, y: number, z: number) => number;
}

/** How fine the skin is, in units. */
const CAT_CELL = 0.0125;
const CAT_MIN: P = [-0.36, -0.03, -1.36];
const CAT_MAX: P = [0.36, 1.26, 0.86];
/** How far a bone's pull on the skin reaches past its own shape. */
const SKIN_SOFTNESS = 0.022;

/** Math.hypot guards against overflow and is several times slower for it, and
 *  this file asks for a few million lengths. */
const hyp = (a: number, b: number, c = 0): number =>
  Math.sqrt(a * a + b * b + c * c);

export type P = readonly [number, number, number];

export function capsule(a: P, b: P, ra: number, rb: number): Shape["distance"] {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const len2 = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / len2));
    return hyp(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  };
}

export function egg(c: P, r: P, tilt = 0): Shape["distance"] {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  return (x, y, z) => {
    const px = x - c[0];
    const dy = y - c[1];
    const dz = z - c[2];
    const py = dy * cos + dz * sin;
    const pz = dz * cos - dy * sin;
    const k0 = hyp(px / r[0], py / r[1], pz / r[2]);
    const k1 = hyp(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
    return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
  };
}

/** An ear: a flattened cone, scooped out at the front. */
function ear(side: number): Shape["distance"] {
  const base: P = [side * 0.106, 0.945, 0.49];
  const tip: P = [side * 0.172, 1.105, 0.485];
  const outer = capsule([0, 0, 0], [0, 0.155, 0], 0.088, 0.014);
  const scoop = capsule([0, 0.02, 0.066], [0, 0.138, 0.034], 0.074, 0.014);
  // Leaned outward and turned a little to the side.
  const lean = Math.atan2(tip[0] - base[0], tip[1] - base[1]);
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  const turn = side * 0.42;
  const ct = Math.cos(turn);
  const st = Math.sin(turn);
  return (x, y, z) => {
    const dx = x - base[0];
    const dy = y - base[1];
    const dz = z - base[2];
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    const rx = lx * ct - dz * st;
    const rz = lx * st + dz * ct;
    // Squashed front to back; the 0.62 keeps it an honest distance.
    const shell = outer(rx, ly, rz / 0.62) * 0.62;
    const hollow = scoop(rx, ly, rz);
    return Math.max(shell, -hollow);
  };
}

function shapes(): Array<Shape> {
  const list: Array<Shape> = [];
  const add = (bone: string, blend: number, distance: Shape["distance"]) => {
    list.push({bone: BONE_NAMES.indexOf(bone), blend, distance});
  };

  // The trunk: deep at the ribs, tucked at the waist, round at the rump.
  add("hips", 0.06, egg([0, 0.52, -0.33], [0.136, 0.15, 0.168]));
  add("spine", 0.07, egg([0, 0.505, -0.08], [0.138, 0.15, 0.2]));
  add("chest", 0.07, egg([0, 0.495, 0.13], [0.14, 0.162, 0.19]));
  add("chest", 0.06, egg([0, 0.5, 0.26], [0.115, 0.14, 0.11]));
  add("neck", 0.06, capsule([0, 0.56, 0.3], [0, 0.73, 0.44], 0.108, 0.09));

  // The head. Bigger and rounder than a real cat's, because it is the part a
  // child looks at.
  add("head", 0.04, egg([0, 0.848, 0.505], [0.18, 0.158, 0.16]));
  for (const s of [-1, 1]) {
    add("head", 0.04, egg([s * 0.08, 0.79, 0.54], [0.086, 0.076, 0.094]));
    add("head", 0.018, egg([s * 0.035, 0.768, 0.645], [0.047, 0.039, 0.045]));
    add("head", 0.03, egg([s * 0.075, 0.902, 0.59], [0.058, 0.03, 0.05]));
  }
  add("head", 0.03, capsule([0, 0.87, 0.6], [0, 0.803, 0.657], 0.05, 0.03));
  add("head", 0.016, egg([0, 0.735, 0.628], [0.038, 0.026, 0.036]));
  add("earL", 0.02, ear(1));
  add("earR", 0.02, ear(-1));

  for (const leg of LEGS) {
    const at = [0, 1, 2, 3].map(i => JOINTS[`${leg}${i}`].at);
    const s = Math.sign(at[0][0]);
    if (leg[0] === "F") {
      add(`${leg}0`, 0.05, egg([s * 0.09, 0.47, 0.2], [0.062, 0.125, 0.085]));
      add(`${leg}0`, 0.03, capsule(at[0], at[1], 0.066, 0.05));
      add(`${leg}1`, 0.022, capsule(at[1], at[2], 0.049, 0.034));
      add(`${leg}2`, 0.02, capsule(at[2], at[3], 0.035, 0.036));
    } else {
      add(
        `${leg}0`,
        0.05,
        egg([s * 0.09, 0.44, -0.285], [0.07, 0.15, 0.118], -0.45),
      );
      add(`${leg}1`, 0.035, capsule(at[1], at[2], 0.066, 0.034));
      add(`${leg}2`, 0.022, capsule(at[2], at[3], 0.032, 0.033));
    }
    // The paw, and four toes along the front of it.
    const [px, , pz] = at[3];
    const paw = `${leg}3`;
    add(paw, 0.018, egg([px, 0.034, pz + 0.018], [0.046, 0.034, 0.056]));
    [-0.031, -0.0105, 0.0105, 0.031].forEach((dx, i) => {
      const out = i === 0 || i === 3 ? 0.045 : 0.06;
      add(paw, 0.008, egg([px + dx, 0.024, pz + out], [0.0155, 0.021, 0.024]));
    });
  }

  for (let i = 0; i < TAIL_BONES; i++) {
    const {at} = JOINTS[`tail${i}`];
    const r = (n: number): number => 0.04 - 0.012 * (n / TAIL_BONES);
    const end: P = [at[0], at[1], at[2] - TAIL_STEP];
    add(`tail${i}`, 0.018, capsule(at, end, r(i), r(i + 1)));
  }
  return list;
}

/** Where each eye is, and how big. The skull is hollowed out to seat it. */
export const EYE = {x: 0.079, y: 0.858, z: 0.596, r: 0.06} as const;

export interface Eye {
  x: number;
  y: number;
  z: number;
  r: number;
}

const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

function field(list: ReadonlyArray<Shape>, eye: Eye) {
  return (x: number, y: number, z: number): number => {
    let d = 1e3;
    for (const s of list) {
      d = smin(d, s.distance(x, y, z), s.blend);
    }
    const socket =
      hyp(Math.abs(x) - eye.x, y - eye.y, z - eye.z) - eye.r * 1.01;
    return Math.max(d, -socket);
  };
}

/** The cat's skin, still bare. */
export function sculpt(): THREE.BufferGeometry {
  return drawSkin(shapes(), BONE_NAMES.length, EYE, CAT_CELL, CAT_MIN, CAT_MAX);
}

/** A skin round any set of shapes: position, normal, triangles, and which
 *  bones have hold of each point. `cell` is how fine, and the box from MIN to
 *  MAX has to have the whole animal in it. */
export function drawSkin(
  list: ReadonlyArray<Shape>,
  boneCount: number,
  eye: Eye,
  CELL: number,
  MIN: P,
  MAX: P,
  softness = SKIN_SOFTNESS,
): THREE.BufferGeometry {
  const dist = field(list, eye);
  const nx = Math.ceil((MAX[0] - MIN[0]) / CELL);
  const ny = Math.ceil((MAX[1] - MIN[1]) / CELL);
  const nz = Math.ceil((MAX[2] - MIN[2]) / CELL);
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  const grid = new Float32Array(nx * ny * nz).fill(1);

  // Coarse blocks first: most of the box is empty air, and a block further
  // from the skin than it is wide has none in it.
  const B = 6;
  const reach = CELL * B * 1.3;
  for (let k = 0; k < nz; k += B) {
    for (let j = 0; j < ny; j += B) {
      for (let i = 0; i < nx; i += B) {
        const mid = dist(
          MIN[0] + (i + B / 2) * CELL,
          MIN[1] + (j + B / 2) * CELL,
          MIN[2] + (k + B / 2) * CELL,
        );
        const near = Math.abs(mid) < reach;
        for (let c = k; c < Math.min(nz, k + B); c++) {
          for (let b = j; b < Math.min(ny, j + B); b++) {
            for (let a = i; a < Math.min(nx, i + B); a++) {
              grid[at(a, b, c)] = near
                ? dist(MIN[0] + a * CELL, MIN[1] + b * CELL, MIN[2] + c * CELL)
                : mid;
            }
          }
        }
      }
    }
  }

  // One point in every cell the skin passes through, in the middle of where
  // it crosses the edges; then a square across every edge that is crossed.
  const point = new Int32Array(grid.length).fill(-1);
  const pos: Array<number> = [];
  const tris: Array<number> = [];
  const corner = [0, 1, nx, nx + 1].flatMap(o => [o, o + nx * ny]);
  const offs = corner.map(o => [
    o % nx,
    Math.floor(o / nx) % ny,
    Math.floor(o / (nx * ny)),
  ]);
  const edges: Array<[number, number]> = [];
  for (let a = 0; a < 8; a++) {
    for (let b = a + 1; b < 8; b++) {
      const apart = [0, 1, 2].filter(n => offs[a][n] !== offs[b][n]).length;
      if (apart === 1) {
        edges.push([a, b]);
      }
    }
  }
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const o = at(i, j, k);
        let inside = 0;
        for (const c of corner) {
          inside += grid[o + c] < 0 ? 1 : 0;
        }
        if (inside === 0 || inside === 8) {
          continue;
        }
        let x = 0;
        let y = 0;
        let z = 0;
        let n = 0;
        for (const [a, b] of edges) {
          const da = grid[o + corner[a]];
          const db = grid[o + corner[b]];
          if (da < 0 !== db < 0) {
            const t = da / (da - db);
            x += offs[a][0] + (offs[b][0] - offs[a][0]) * t;
            y += offs[a][1] + (offs[b][1] - offs[a][1]) * t;
            z += offs[a][2] + (offs[b][2] - offs[a][2]) * t;
            n++;
          }
        }
        point[o] = pos.length / 3;
        pos.push(
          MIN[0] + (i + x / n) * CELL,
          MIN[1] + (j + y / n) * CELL,
          MIN[2] + (k + z / n) * CELL,
        );
      }
    }
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const o = at(i, j, k);
        for (let axis = 0; axis < 3; axis++) {
          const here = grid[o] < 0;
          if (here === grid[o + step[axis]] < 0) {
            continue;
          }
          const u = step[(axis + 1) % 3];
          const v = step[(axis + 2) % 3];
          const [a, b, c, d] = [
            point[o - u - v],
            point[o - v],
            point[o],
            point[o - u],
          ];
          if (here) {
            tris.push(a, b, c, a, c, d);
          } else {
            tris.push(a, c, b, a, d, c);
          }
        }
      }
    }
  }

  const count = pos.length / 3;
  const normal = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const pull = new Float32Array(boneCount);
  const e = 0.004;
  for (let i = 0; i < count; i++) {
    let x = pos[i * 3];
    let y = pos[i * 3 + 1];
    let z = pos[i * 3 + 2];
    let gx = 0;
    let gy = 0;
    let gz = 0;
    // Pulled the last hair's breadth onto the true surface, which is what
    // takes the grid out of it.
    for (let pass = 0; pass < 2; pass++) {
      gx = dist(x + e, y, z) - dist(x - e, y, z);
      gy = dist(x, y + e, z) - dist(x, y - e, z);
      gz = dist(x, y, z + e) - dist(x, y, z - e);
      const len = hyp(gx, gy, gz) || 1;
      gx /= len;
      gy /= len;
      gz /= len;
      if (pass === 0) {
        const off = Math.max(-CELL / 2, Math.min(CELL / 2, dist(x, y, z)));
        x -= gx * off;
        y -= gy * off;
        z -= gz * off;
      }
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    normal.set([gx, gy, gz], i * 3);

    pull.fill(0);
    let nearest = 1e3;
    const each = list.map(s => s.distance(x, y, z));
    for (const d of each) {
      nearest = Math.min(nearest, d);
    }
    list.forEach((s, n) => {
      const w = Math.exp(-(each[n] - nearest) / softness);
      pull[s.bone] = Math.max(pull[s.bone], w);
    });
    const best = [...pull.keys()].sort((a, b) => pull[b] - pull[a]).slice(0, 4);
    const sum = best.reduce((t, b) => t + pull[b], 0);
    best.forEach((b, n) => {
      skinIndex[i * 4 + n] = b;
      skinWeight[i * 4 + n] = pull[b] / sum;
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(skinWeight, 4));
  geo.setIndex(tris);
  return geo;
}
