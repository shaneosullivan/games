import {type Build, type Part, PARTS} from "./breeds";
import {
  capsule,
  cone,
  cosine,
  type Distance,
  egg,
  hyp,
  type Lump,
  type P,
  sine,
  smin,
} from "./shapes";

/**
 * Sculpts a dog from its build: soft shapes melted together, and one skin drawn
 * round the lot. Feet at y = 0, nose toward +z.
 *
 * It takes a tablet a second or so, and is done by a worker, ahead of time if
 * there is any: see `carver.ts`. So there must be no `three` in here, or the
 * worker would need a whole one of its own.
 */

/**
 * Which way of carving this is.
 *
 * A shared dog is stored as what was done to each point of its skin, and carved
 * again to be looked at: see `share/recipe.ts`. So the same build has to go on
 * making the very same points. If anything here or in `shapes.ts` has to change
 * what comes out, keep what there was in a file of its own for the dogs that were
 * carved by it, and make this one more. `check-carving.mjs` stops the build if
 * that was forgotten. Changing a breed is fine: a dog's shape is stored with it.
 */
export const CARVING = 1;

/** How fine the skin is, in units. Hair is cut and dyed point by point, so this
 *  is also how fine a stripe can be. */
export const CELL = 0.0138;
/** How far the pull of a shape, on the bones and the coat, reaches past it. */
const SOFT = 0.026;

export const BONES = [
  "root",
  "body",
  "chest",
  "neck",
  "head",
  "jaw",
  "earL",
  "earR",
  "tail0",
  "tail1",
  "tail2",
  "tail3",
  "tail4",
  "tail5",
] as const;
export type Bone = (typeof BONES)[number];
const TAILS = 6;

interface Shape {
  bone: number;
  part: number;
  blend: number;
  distance: Distance;
  /** A ball that has all of it inside. */
  mid: P;
  round: number;
}

/** Where everything that is not skin goes. */
export interface Frame {
  joints: Record<Bone, {at: P; parent: Bone | null}>;
  /** The middle of the skull, and how big a head is. */
  head: P;
  h: number;
  eye: {x: number; y: number; z: number; r: number};
  nose: P;
  noseSize: number;
  mouth: P;
  /** The top of the back, for `up`; and half way from shoulder to hip. */
  top: number;
  half: number;
  tail: ReadonlyArray<P>;
  paws: ReadonlyArray<P>;
  pawSize: number;
}

const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export function layOut(b: Build): {frame: Frame; list: Array<Shape>} {
  const list: Array<Shape> = [];
  const put = (bone: Bone, part: Part, blend: number, distance: Lump): void => {
    list.push({
      bone: BONES.indexOf(bone),
      part: PARTS.indexOf(part),
      blend,
      distance: distance.at,
      mid: distance.mid,
      round: distance.round,
    });
  };
  const [cw, ch] = b.chest;
  const [ww, wh] = b.waist;
  const half = b.long / 2;
  const mid = b.leg + ch * 0.86;
  // The tummy is tucked up behind the ribs, by as much as it is less deep.
  const tuck = mid + (ch - wh) * 0.62;
  const rumpY = mid + (ch - b.rump) * 0.5;

  put(
    "body",
    "trunk",
    0.08,
    egg([0, rumpY, -half], [b.rump * 0.96, b.rump, 0.145]),
  );
  put(
    "body",
    "trunk",
    0.09,
    egg([0, tuck, -half * 0.2], [ww, wh, half * 0.95]),
  );
  put(
    "chest",
    "chest",
    0.09,
    egg([0, mid, half * 0.62], [cw, ch, 0.12 + half * 0.32]),
  );
  put(
    "chest",
    "chest",
    0.07,
    egg([0, mid - ch * 0.05, half + 0.055], [cw * 0.72, ch * 0.76, 0.085]),
  );

  const nape: P = [0, mid + ch * 0.36, half + 0.015];
  const reach = b.neck + 0.05;
  const atlas = add(nape, [
    0,
    cosine(b.neckLean) * reach,
    sine(b.neckLean) * reach,
  ]);
  put(
    "neck",
    "neck",
    0.08,
    capsule(nape, atlas, b.neckThick * 1.18, b.neckThick * 0.92),
  );

  const h = b.head;
  const head = add(atlas, [0, 0.055 * h, 0.05 * h]);
  /** From a place on the head, in heads. */
  const on = (x: number, y: number, z: number): P =>
    add(head, [x * h, y * h, z * h]);
  const r = (x: number, y: number, z: number): P => [x * h, y * h, z * h];
  const sk = b.skull;
  put("head", "skull", 0.05 * h, egg(head, r(0.124 * sk, 0.114, 0.12)));
  // Where the face is: a flat one comes forward to meet its nose.
  const face = 0.088;
  const tip = face + b.muzzle;
  const s0 = Math.max(b.snout, 0.045);
  for (const s of [-1, 1]) {
    const c = b.cheeks;
    put(
      "head",
      "cheek",
      0.045 * h,
      egg(on(s * 0.06 * c, -0.056, 0.035), r(0.07 * c, 0.066 * c, 0.078)),
    );
    put(
      "head",
      "skull",
      0.03 * h,
      egg(on(s * 0.05 * sk, 0.052, 0.082), r(0.036, 0.018, 0.028)),
    );
    const j = b.jowl;
    put(
      "head",
      "muzzle",
      0.026 * h,
      egg(
        on(s * (0.022 + 0.012 * j), -0.074 - 0.012 * j, face + b.muzzle * 0.62),
        r(0.026 + 0.013 * j, 0.024 + 0.02 * j, 0.03 + b.muzzle * 0.26),
      ),
    );
  }
  put(
    "head",
    "muzzle",
    0.035 * h,
    capsule(
      on(0, -0.036, face - 0.02),
      on(0, -0.048, tip - 0.01),
      s0 * h,
      b.snout * h,
    ),
  );
  put(
    "jaw",
    "muzzle",
    0.014 * h,
    capsule(
      on(0, -0.1, 0.045),
      on(0, -0.108, tip - 0.03),
      0.034 * h,
      (0.02 + b.snout * 0.2) * h,
    ),
  );

  const joints = {} as Frame["joints"];
  const {ears} = b;
  for (const s of [-1, 1]) {
    const bone: Bone = s > 0 ? "earL" : "earR";
    const w = 0.124 * sk;
    let root: P;
    if (ears.kind === "prick") {
      root = on(s * w * 0.62, 0.07, -0.015);
      put(
        bone,
        "ear",
        0.022 * h,
        cone(root, ears.long * h, ears.wide * h, s * ears.lean, s * 0.4),
      );
    } else if (ears.kind === "hang") {
      root = on(s * w * 0.88, 0.058, -0.012);
      const leaf = egg(
        [0, 0, 0],
        r(0.017, ears.long, ears.wide),
        0.08,
        s * ears.lean,
      );
      const mid2 = on(s * (w + 0.018), 0.05 - ears.long * 0.82, -0.004);
      put(bone, "ear", 0.024 * h, {
        mid: mid2,
        // Roomy, since the shape is squashed and so measures further than it is.
        round: ears.long * h * 2.4,
        at: (x, y, z) => {
          const dy = y - mid2[1];
          // Broad at the bottom and narrow where it is hung from.
          const share = Math.max(0.4, 1 - (dy / h) * 2.2);
          return leaf.at(x - mid2[0], dy, (z - mid2[2]) / share) * 0.92;
        },
      });
    } else {
      root = on(s * w * 0.7, 0.078, -0.01);
      // Up and out a little way, and then over.
      const top = add(
        root,
        r(s * sine(ears.lean) * ears.long, cosine(ears.lean) * ears.long, 0),
      );
      put(
        bone,
        "ear",
        0.024 * h,
        capsule(root, top, ears.wide * 0.62 * h, ears.wide * 0.4 * h),
      );
      put(
        bone,
        "ear",
        0.02 * h,
        egg(
          add(top, r(s * 0.014, -0.022, 0.024)),
          r(0.013, 0.042, ears.wide * 0.86),
          -0.45,
          s * 0.42,
        ),
      );
    }
    joints[bone] = {at: root, parent: "head"};
  }

  const paws: Array<P> = [];
  const k = b.bone;
  for (const s of [-1, 1]) {
    // In front: shoulder, elbow, wrist.
    const x = s * cw * 0.72;
    const up = mid - ch * 0.1;
    const zf = half + 0.0;
    const elbow: P = [s * cw * 0.82, b.leg * 0.98 + 0.01, zf - 0.045];
    const wrist: P = [x, 0.05 + b.leg * 0.12, zf - 0.012];
    const foot: P = [x, 0.036, zf + 0.012];
    put(
      "chest",
      "thigh",
      0.06,
      egg([x, up, zf - 0.015], [0.058 * k, ch * 0.72, 0.082]),
    );
    put("root", "leg", 0.045, capsule(elbow, wrist, 0.053 * k, 0.041 * k));
    put("root", "leg", 0.02, capsule(wrist, foot, 0.041 * k, 0.041 * k));
    // Behind: thigh, knee, hock. A low dog has hardly any of the bend.
    const bend = Math.min(1, b.leg / 0.33);
    const hx = s * b.rump * 0.66;
    const zh = -half - 0.015;
    const knee: P = [hx * 1.16, b.leg * 0.92 + 0.02, zh + 0.075 * bend];
    const hock: P = [hx * 1.08, 0.05 + b.leg * 0.34, zh - 0.095 * bend];
    const back: P = [hx * 1.08, 0.036, zh - 0.055 * bend];
    put(
      "body",
      "thigh",
      0.07,
      egg(
        [hx, rumpY - b.rump * 0.42, zh + 0.012],
        [0.07 * k, b.rump * 0.98, 0.112],
        -0.3,
      ),
    );
    put("root", "leg", 0.06, capsule(knee, hock, 0.064 * k, 0.038 * k));
    put("root", "leg", 0.022, capsule(hock, back, 0.037 * k, 0.04 * k));
    for (const p of [foot, back]) {
      paws.push(p);
      put(
        "root",
        "paw",
        0.02,
        egg([p[0], 0.036 * k, p[2] + 0.018], [0.053 * k, 0.037 * k, 0.062 * k]),
      );
      [-0.036, -0.0125, 0.0125, 0.036].forEach((dx, i) => {
        const out = i === 0 || i === 3 ? 0.05 : 0.066;
        put(
          "root",
          "paw",
          0.008,
          egg(
            [p[0] + dx * k, 0.027 * k, p[2] + out * k],
            [0.018 * k, 0.025 * k, 0.027 * k],
          ),
        );
      });
    }
  }

  const tail: Array<P> = [[0, rumpY + b.rump * 0.62, -half - 0.115]];
  let way = (b.tail.from * Math.PI) / 180;
  const step = b.tail.long / TAILS;
  for (let i = 0; i < TAILS; i++) {
    const from = tail[i];
    const to = add(from, [0, sine(way) * step, -cosine(way) * step]);
    const thick = (n: number): number => b.tail.thick * (1 - 0.5 * (n / TAILS));
    put(
      `tail${i}` as Bone,
      "tail",
      0.005,
      capsule(from, to, thick(i), thick(i + 1)),
    );
    tail.push(to);
    way += (b.tail.turn * Math.PI) / 180;
    joints[`tail${i}` as Bone] = {
      at: from,
      parent: i === 0 ? "body" : (`tail${i - 1}` as Bone),
    };
  }
  joints.root = {at: [0, 0, 0], parent: null};
  joints.body = {at: [0, tuck, -half * 0.6], parent: "root"};
  joints.chest = {at: [0, mid, half * 0.2], parent: "body"};
  joints.neck = {at: nape, parent: "chest"};
  joints.head = {at: atlas, parent: "neck"};
  joints.jaw = {at: on(0, -0.07, 0.05), parent: "head"};

  const eyeR = 0.0298 * b.eye * h;
  return {
    list,
    frame: {
      joints,
      head,
      h,
      // Out to the side a little on a broad head.
      eye: {
        x: 0.061 * (0.5 + 0.5 * sk) * h,
        y: head[1] + 0.002 * h,
        z: head[2] + (0.0915 - 0.008 * (sk - 1)) * h,
        r: eyeR,
      },
      nose: on(0, -0.034, tip + b.snout * 0.72 - 0.002),
      noseSize: (0.6 + b.snout * 9) * h,
      mouth: on(0, -0.088, tip - 0.012),
      top: mid + ch,
      half,
      tail,
      paws,
      pawSize: k,
    },
  };
}

/** What carving works out: plain numbers, so that it can be done off to one side
 *  by a worker and handed over. */
export interface Carved {
  pos: Float32Array;
  normal: Float32Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  parts: Float32Array;
  index: Uint32Array;
}

/** Further than this from the nearest shape, a pull is too small to count. */
const FAINT = SOFT * 12;

export function carve(b: Build): Carved {
  const {list, frame} = layOut(b);
  const {eye} = frame;
  const most = Math.max(...list.map(s => s.blend));

  /** How far to the outside of the ball that a shape is in. */
  const ball = (s: Shape, x: number, y: number, z: number): number => {
    const {mid} = s;
    return hyp(x - mid[0], y - mid[1], z - mid[2]) - s.round;
  };

  /** How far to the skin, going by the shapes in `some`. */
  const distTo = (
    some: ReadonlyArray<Shape>,
    x: number,
    y: number,
    z: number,
  ): number => {
    let d = 1e3;
    for (let n = 0; n < some.length; n++) {
      const s = some[n];
      // Too far off to make any difference, which most of them are.
      if (ball(s, x, y, z) > d + s.blend) {
        continue;
      }
      d = smin(d, s.distance(x, y, z), s.blend);
    }
    // Hollowed out to seat each eye.
    return Math.max(
      d,
      eye.r * 1.01 - hyp(Math.abs(x) - eye.x, y - eye.y, z - eye.z),
    );
  };

  // A box with the whole dog in it.
  const ends: Array<P> = [frame.nose, ...frame.tail, ...frame.paws];
  const zs = ends.map(p => p[2]);
  const ys = [frame.head[1] + 0.34 * frame.h, ...ends.map(p => p[1] + 0.12)];
  const wide = Math.max(
    b.chest[0] + 0.09,
    0.27 * frame.h * b.skull,
    b.rump + 0.1,
  );
  const MIN: P = [-wide, -0.03, Math.min(...zs) - 0.15];
  const MAX: P = [wide, Math.max(...ys), Math.max(...zs) + 0.12];
  const [nx, ny, nz] = [0, 1, 2].map(i => Math.ceil((MAX[i] - MIN[i]) / CELL));
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  const grid = new Float32Array(nx * ny * nz).fill(1);

  // Coarse blocks first: most of the box is empty air, and a block further
  // from the skin than it is wide has none in it.
  const B = 6;
  const reach = CELL * B * 1.35;
  // And only the shapes near a block are asked about anything in it. There are
  // dozens in a dog, and it is this that makes it quick.
  const across = CELL * B * Math.sqrt(3);
  const [bx, by] = [Math.ceil(nx / B), Math.ceil(ny / B)];
  const nearby: Array<ReadonlyArray<Shape>> = [];
  for (let k = 0; k < nz; k += B) {
    for (let j = 0; j < ny; j += B) {
      for (let i = 0; i < nx; i += B) {
        const x = MIN[0] + (i + B / 2) * CELL;
        const y = MIN[1] + (j + B / 2) * CELL;
        const z = MIN[2] + (k + B / 2) * CELL;
        const mid = distTo(list, x, y, z);
        const near = Math.abs(mid) < reach;
        const some = near
          ? list.filter(s => ball(s, x, y, z) < mid + across * 1.2 + most)
          : list;
        nearby[i / B + bx * (j / B + (by * k) / B)] = some;
        for (let c = k; c < Math.min(nz, k + B); c++) {
          for (let e = j; e < Math.min(ny, j + B); e++) {
            for (let a = i; a < Math.min(nx, i + B); a++) {
              grid[at(a, e, c)] = near
                ? distTo(
                    some,
                    MIN[0] + a * CELL,
                    MIN[1] + e * CELL,
                    MIN[2] + c * CELL,
                  )
                : mid;
            }
          }
        }
      }
    }
  }

  // One point in every cell the skin passes through, in the middle of where it
  // crosses the edges; then a square across every edge that is crossed.
  const point = new Int32Array(grid.length).fill(-1);
  const pos: Array<number> = [];
  /** Which shapes are near each point. */
  const about: Array<ReadonlyArray<Shape>> = [];
  const tris: Array<number> = [];
  const offs = [0, 1, 2, 3, 4, 5, 6, 7].map(n => [n & 1, (n >> 1) & 1, n >> 2]);
  const corner = offs.map(([a, e, c]) => at(a, e, c));
  const edges: Array<[number, number]> = [];
  for (let a = 0; a < 8; a++) {
    for (const bit of [1, 2, 4]) {
      if (!(a & bit)) {
        edges.push([a, a | bit]);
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
        const sum = [0, 0, 0];
        let n = 0;
        for (const [a, e] of edges) {
          const da = grid[o + corner[a]];
          const db = grid[o + corner[e]];
          if (da < 0 !== db < 0) {
            const t = da / (da - db);
            for (let q = 0; q < 3; q++) {
              sum[q] += offs[a][q] + (offs[e][q] - offs[a][q]) * t;
            }
            n++;
          }
        }
        point[o] = pos.length / 3;
        about.push(
          nearby[
            Math.floor(i / B) +
              bx * (Math.floor(j / B) + by * Math.floor(k / B))
          ],
        );
        pos.push(
          MIN[0] + (i + sum[0] / n) * CELL,
          MIN[1] + (j + sum[1] / n) * CELL,
          MIN[2] + (k + sum[2] / n) * CELL,
        );
      }
    }
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const o = at(i, j, k);
        const here = grid[o] < 0;
        for (let axis = 0; axis < 3; axis++) {
          if (here === grid[o + step[axis]] < 0) {
            continue;
          }
          const u = step[(axis + 1) % 3];
          const v = step[(axis + 2) % 3];
          const [a, e, c, d] = [
            point[o - u - v],
            point[o - v],
            point[o],
            point[o - u],
          ];
          if (here) {
            tris.push(a, e, c, a, c, d);
          } else {
            tris.push(a, c, e, a, d, c);
          }
        }
      }
    }
  }

  const count = pos.length / 3;
  const normal = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const parts = new Float32Array(count * PARTS.length);
  const pull = new Float32Array(BONES.length);
  const e = 0.004;
  const each = new Float32Array(list.length);
  for (let i = 0; i < count; i++) {
    let [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const some = about[i];
    // Pulled the last hair's breadth onto the true surface, which is what
    // takes the grid out of it.
    for (let pass = 0; pass < 2; pass++) {
      const gx = distTo(some, x + e, y, z) - distTo(some, x - e, y, z);
      const gy = distTo(some, x, y + e, z) - distTo(some, x, y - e, z);
      const gz = distTo(some, x, y, z + e) - distTo(some, x, y, z - e);
      const len = hyp(gx, gy, gz) || 1;
      normal[i * 3] = gx / len;
      normal[i * 3 + 1] = gy / len;
      normal[i * 3 + 2] = gz / len;
      if (pass === 0) {
        const off = Math.max(
          -CELL / 2,
          Math.min(CELL / 2, distTo(some, x, y, z)),
        );
        x -= (gx / len) * off;
        y -= (gy / len) * off;
        z -= (gz / len) * off;
      }
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;

    let nearest = 1e3;
    for (let n = 0; n < list.length; n++) {
      const s = list[n];
      // The ball is never further off than what is in it.
      each[n] =
        ball(s, x, y, z) > nearest + FAINT ? Infinity : s.distance(x, y, z);
      nearest = Math.min(nearest, each[n]);
    }
    pull.fill(0);
    let all = 0;
    for (let n = 0; n < list.length; n++) {
      if (each[n] > nearest + FAINT) {
        continue;
      }
      const s = list[n];
      const w = Math.exp(-(each[n] - nearest) / SOFT);
      pull[s.bone] = Math.max(pull[s.bone], w);
      const q = i * PARTS.length + s.part;
      all += Math.max(0, w - parts[q]);
      parts[q] = Math.max(parts[q], w);
    }
    for (let n = 0; n < PARTS.length; n++) {
      parts[i * PARTS.length + n] /= all;
    }
    // The four that pull hardest, and no others.
    let sum = 0;
    for (let q = 0; q < 4; q++) {
      let best = 0;
      for (let n = 1; n < pull.length; n++) {
        if (pull[n] > pull[best]) {
          best = n;
        }
      }
      const w = Math.max(0, pull[best]);
      // Used up.
      pull[best] = -1;
      skinIndex[i * 4 + q] = best;
      skinWeight[i * 4 + q] = w;
      sum += w;
    }
    for (let q = 0; q < 4; q++) {
      skinWeight[i * 4 + q] /= sum;
    }
  }
  return {
    pos: new Float32Array(pos),
    normal,
    skinIndex,
    skinWeight,
    parts,
    index: new Uint32Array(tris),
  };
}
