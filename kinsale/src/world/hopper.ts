import * as THREE from "three";
import {CRANE, HOPPER} from "../config";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {dress, townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {bars} from "./bars";
import type {SignSpot} from "./buildings";
import {Frame, bar} from "./frame";
import {decks} from "./decks";
import {ladders} from "./ladders";
import {soft} from "./slides";
import {railing, wallAlong} from "./planting";
import {placard} from "./signs";
import {solids} from "./solids";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The grain hopper on the Town Pier by the Trident, and the crane that fills
// it. A ship ties up at the quay; the crane lifts the grain out of her hold
// with a grab and drops it in the top; a lorry backs in underneath from the
// pier, and it is let down into it. Off Street View of 2009, 2017 and 2025.
//
// There is no lorry, since nothing in the model has wheels but the crane. The
// way through is kept clear for a game to put one in.

type V = THREE.Vector3;

const mix = (p: V, q: V, t: number): V => p.clone().lerp(q, t);

/** Something thin that is seen from both sides. */
function sheet(
  b: MeshBuilder,
  p: V,
  q: V,
  r: V,
  s: V,
  color: THREE.Color,
): void {
  const n = q.clone().sub(p).cross(s.clone().sub(p)).normalize();
  b.quad(p, q, r, s, n, color);
  b.quad(p, q, r, s, n.clone().negate(), color);
}

/** A wheel or a drum on its side, round and with ends on it. */
function wheel(
  b: MeshBuilder,
  p: V,
  q: V,
  r: number,
  color: THREE.Color,
): void {
  const run = q.clone().sub(p).normalize();
  const s = new THREE.Vector3(-run.z, 0, run.x).normalize();
  const t = s.clone().cross(run);
  const out = (k: number): V => {
    const a = (k / 8) * Math.PI;
    return s
      .clone()
      .multiplyScalar(Math.cos(a))
      .addScaledVector(t, Math.sin(a));
  };
  const back = run.clone().negate();
  for (let k = 0; k < 16; k++) {
    const m = out(k);
    const n = out(k + 1);
    const at = (e: V, w: V): V => e.clone().addScaledVector(w, r);
    b.quad(at(p, m), at(q, m), at(q, n), at(p, n), out(k + 0.5), color);
    b.tri(p, at(p, m), at(p, n), back, color);
    b.tri(q, at(q, m), at(q, n), run, color);
  }
}

/** Four long bars with zigzags between, as a crane's jib is made. `half` is
 *  half its width so far along. */
function lattice(
  b: MeshBuilder,
  p: V,
  q: V,
  side: V,
  half: (t: number) => number,
  bays: number,
  thick: number,
  color: THREE.Color,
): void {
  const run = q.clone().sub(p).normalize();
  const other = run.clone().cross(side).normalize();
  const corner = (k: number, c: number): V => {
    const t = k / bays;
    const w = half(t);
    const s = c === 0 || c === 3 ? -1 : 1;
    const o = c < 2 ? -1 : 1;
    return mix(p, q, t)
      .addScaledVector(side, s * w)
      .addScaledVector(other, o * w);
  };
  for (let k = 0; k < bays; k++) {
    for (let c = 0; c < 4; c++) {
      const d = (c + 1) % 4;
      pipe(b, corner(k, c), corner(k + 1, c), thick, color);
      const flip = (k + c) % 2 === 0;
      pipe(
        b,
        corner(k, flip ? c : d),
        corner(k + 1, flip ? d : c),
        thick * 0.5,
        color,
      );
      if (k % 4 === 0) {
        pipe(b, corner(k, c), corner(k, d), thick * 0.6, color);
      }
    }
  }
}

export function buildHopper(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const b = new MeshBuilder();
  b.bare(0.55);
  // Netting, that is seen through.
  const net = new MeshBuilder({cell: Infinity});
  const foot = streets.top(...HOPPER.middle);
  const f = new Frame(b, HOPPER.middle, HOPPER.along, foot);
  hopper(b, net, f);
  crane(b, f);
  const signs = site(b, f, streets);
  fence(f);

  const group = new THREE.Group();
  group.add(b.tiles(townMaterial()));
  const veil = new THREE.Mesh(
    net.geometry(),
    dress(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.86,
        envMapIntensity: 0.25,
        roughness: 1,
        depthWrite: false,
      }),
    ),
  );
  group.add(veil, plaque(f));
  return {group, signs};
}

/** Something from `u0` to `u1` and `d0` to `d1`, as high as `top` over the
 *  ground, that is not to be walked or flown through. */
function block(
  f: Frame,
  [u0, u1]: readonly [number, number],
  [d0, d1]: readonly [number, number],
  top: number,
  thick = Infinity,
): void {
  solids.add(
    [f.at(u0, d0, 0), f.at(u1, d0, 0), f.at(u1, d1, 0), f.at(u0, d1, 0)],
    f.foot + top,
    thick,
  );
}

/** The same for something round. */
function post(p: V, r: number, top: number): void {
  solids.add(
    Array.from({length: 12}, (_, k) => {
      const a = (k / 12) * Math.PI * 2;
      return {x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r};
    }),
    top,
  );
}

/** How high the inside of it is: the heap of grain, and round that the steel
 *  of the funnel and the rim. */
function heaped(u: number, d: number): number {
  const H = HOPPER;
  const [W, D] = H.half;
  const reach = H.flare + 0.03;
  const steel = Math.max(
    (Math.abs(u) - W + 0.15) / reach,
    (Math.abs(d) - D + 0.15) / reach,
  );
  if (steel > 0) {
    return H.wall - 0.1 + (H.rim + 0.26 - H.wall) * Math.min(1, steel);
  }
  const low = H.bay + 0.35;
  const funnel = Math.max(
    (Math.abs(u) - 0.55) / (W - 0.7),
    (Math.abs(d) - 0.55) / (D - 0.7),
    0,
  );
  const full = (H.grain - low) / (H.wall - 0.1 - low);
  const heap = Math.max(
    Math.abs(u - 0.1) / (0.55 + (W - 0.7) * full),
    Math.abs(d + 0.1) / (0.55 + (D - 0.7) * full),
  );
  return Math.max(
    low + (H.wall - 0.1 - low) * funnel,
    H.grain + 0.5 * Math.max(0, 1 - heap),
  );
}

/** Half of the grain across and along, where it meets the steel. */
function grainHalf(): [number, number] {
  const H = HOPPER;
  const [W, D] = H.half;
  const low = H.bay + 0.35;
  const full = (H.grain - low) / (H.wall - 0.1 - low);
  return [0.55 + (W - 0.7) * full, 0.55 + (D - 0.7) * full];
}

const spot = ({x, z}: V): {x: number; z: number} => ({x, z});

/** What of it can be bumped into, and stood on. The way through underneath is
 *  left open, as it is for a lorry. */
function fence(f: Frame): void {
  const H = HOPPER;
  const [W, D] = H.half;
  const [w1, d1] = [W + H.flare, D + H.flare];
  const mid = f.at(0, 0, 0);
  const top = (x: number, z: number): number => {
    const [dx, dz] = [x - mid.x, z - mid.z];
    return (
      f.foot +
      heaped(dx * f.right.x + dz * f.right.z, dx * f.back.x + dz * f.back.z)
    );
  };
  const [gw, gd] = grainHalf();
  soft.add(
    [f.at(-gw, -gd, 0), f.at(gw, -gd, 0), f.at(gw, gd, 0), f.at(-gw, gd, 0)],
    top,
    false,
    // Where a lorry would have it let down into it.
    {...spot(f.at(0, 0, 0)), y: f.foot + H.bay - 0.25, way: spot(f.back)},
  );
  solids.add(
    [f.at(-w1, -d1, 0), f.at(w1, -d1, 0), f.at(w1, d1, 0), f.at(-w1, d1, 0)],
    top,
    H.grain - H.bay + 0.2,
  );
  for (const s of [-1, 1]) {
    block(f, [s * W - 0.2, s * W + 0.2], [-D - 0.2, D + 0.2], H.wall);
    block(
      f,
      [-W, W],
      [s * D - 0.12, s * D + 0.12],
      H.wall,
      H.wall - H.bay + 0.2,
    );
  }
  const S = H.screen;
  const out = -w1 - 0.25 - S.lean;
  block(
    f,
    [out, -w1 - 0.1],
    [-S.half, S.half],
    H.rim + 0.25 + S.tall,
    S.tall + 0.35,
  );
  // The ladder, and in over the corner of the rim at the top of it.
  const [lu, ld] = [-W - 0.725, D + 0.1];
  const [eu, ed] = [-W + 0.35, D - 0.3];
  ladders.add({
    foot: f.at(lu, D + 1.6, 0),
    head: f.at(lu, ld, H.rim + 0.9),
    off: f.at(eu, ed, heaped(eu, ed)),
  });
  // The cabin, and the stair up to it.
  const cu = -W - 0.75;
  block(f, [cu - 0.65, cu + 0.65], [0.3, 2.2], 5.54, 2.5);
  const flat = (d: number, y: number): [V, V] => [
    f.at(cu - 0.45, d, y),
    f.at(cu + 0.45, d, y),
  ];
  const [a, b] = flat(-2.85, 0);
  const [c, e] = flat(-0.45, 3.05);
  const [g, h] = flat(0.3, 3.05);
  decks.quad(a, b, e, c);
  decks.quad(c, e, h, g);

  // The crane: its two crawlers, the engine between them, and the driver up
  // his tower. It looks over the hopper, so its front is that way.
  const C = CRANE;
  const [cx, cd] = C.at;
  block(f, [cx - 1.75, cx + 1.75], [cd - 2.35, cd + 2.35], 1.05);
  const over = f
    .at(0, 0, 0)
    .sub(f.at(cx, cd, 0))
    .setY(0)
    .normalize();
  over.applyAxisAngle(new THREE.Vector3(0, 1, 0), (-C.turn * Math.PI) / 180);
  const stood = f.at(cx, cd, 0);
  const t = new Frame(
    new MeshBuilder(),
    [stood.x, stood.z],
    [over.x, over.z],
    f.foot,
  );
  block(t, [-1.37, 1.37], [-3.55, -0.85], 3.35);
  block(t, [-1.35, 1.35], [-0.85, 1.3], 1.6);
  block(t, [0.45, 1.65], [0.15, 1.55], 8.48);
}

function hopper(b: MeshBuilder, net: MeshBuilder, f: Frame): void {
  const H = HOPPER;
  const [W, D] = H.half;
  const steel = new THREE.Color(H.steel);
  const pale = new THREE.Color(H.pale);
  const dark = new THREE.Color(H.dark);
  const rust = new THREE.Color(0x6b4a38);
  const concrete = new Paint(0xa7a49b, LAYER.concrete);
  const random = rng(71);

  // Corner posts, on concrete feet, joined along the top.
  for (const u of [-W, W]) {
    for (const d of [-D, D]) {
      f.box(u, d, -0.9, 0.75, 0.75, 1.02, concrete);
      f.box(u, d, 0.1, 0.32, 0.32, H.wall - 0.1, steel);
    }
    f.box(u, 0, H.wall - 0.28, 0.3, D * 2, 0.28, steel);
    f.box(u, 0, 0.12, 0.2, D * 2, 0.22, dark);
  }

  // The two long sides are plated to the ground. The ribs are on the outside,
  // and the bracing is seen from underneath.
  for (const s of [-1, 1]) {
    const face = f.face(s < 0 ? "left" : "right", s * (W + 0.06));
    const back = f.face(s < 0 ? "right" : "left", s * (W - 0.02));
    for (const [d0, d1] of [
      [-D, 0],
      [0, D],
    ]) {
      for (const [y0, y1] of [
        [0.15, 3.05],
        [3.05, H.wall],
      ]) {
        bar(b, face, d0, y0, d1, y1, 0, vary(steel, random, 0.1));
        bar(b, back, d0, y0, d1, y1, 0, dark);
      }
    }
    for (const d of [-D / 2, 0, D / 2]) {
      f.box(s * (W + 0.08), d, 0.15, 0.1, 0.09, H.wall - 0.4, dark);
    }
    f.box(s * (W + 0.08), 0, 3, 0.12, D * 2, 0.12, dark);
    for (const way of [-1, 1]) {
      pipe(
        b,
        f.at(s * (W - 0.12), -D * way, 0.4),
        f.at(s * (W - 0.12), D * way, H.bay - 0.3),
        0.06,
        dark,
      );
    }
  }

  // The two ends: a panel above, and the way in for the lorry below it.
  for (const s of [-1, 1]) {
    const face = f.face(s < 0 ? "front" : "back", s * (D + 0.06));
    const back = f.face(s < 0 ? "back" : "front", s * (D - 0.02));
    bar(b, face, -W, H.bay, W, H.wall, 0, pale);
    bar(b, back, -W, H.bay, W, H.wall, 0, dark);
    f.box(0, s * D, H.bay - 0.2, W * 2, 0.26, 0.3, steel);
    f.box(0, s * (D + 0.06), H.wall - 0.4, W * 2, 0.1, 0.08, dark);
    // What is left of the canvas that kept the dust in.
    const strips = 8;
    for (let k = 0; k < strips; k++) {
      if (random() < 0.25) {
        continue;
      }
      const w = (W * 2 - 0.4) / strips;
      const u = -W + 0.2 + w * k;
      // Long at the sides, where no lorry's body goes.
      const edge = k === 0 || k === strips - 1;
      const long = edge ? 1.1 + random() * 0.7 : 0.25 + random() * 0.2;
      const blown = 0.05 + random() * 0.12;
      sheet(
        b,
        f.at(u, s * D, H.bay - 0.18 - long),
        f.at(u + w * 0.95, s * (D + blown), H.bay - 0.18 - long * 0.85),
        f.at(u + w * 0.95, s * D, H.bay - 0.18),
        f.at(u, s * D, H.bay - 0.18),
        vary(new THREE.Color(0xbdb7a6), random, 0.12),
      );
    }
  }

  // The rim: four plates that lean out, with gussets under them.
  const ring = (w: number, d: number, y: number): Array<V> => [
    f.at(-w, -d, y),
    f.at(w, -d, y),
    f.at(w, d, y),
    f.at(-w, d, y),
  ];
  const outs = [f.front, f.right, f.back, f.left];
  const w1 = W + H.flare;
  const d1 = D + H.flare;
  const low = ring(W + 0.1, D + 0.1, H.wall - 0.05);
  const top = ring(w1, d1, H.rim);
  const lip = ring(w1, d1, H.rim + 0.16);
  const inner = ring(w1 - 0.12, d1 - 0.12, H.rim + 0.16);
  // Down through the funnel to the mouth it is let out of.
  const throat = ring(W - 0.15, D - 0.15, H.wall - 0.1);
  const mouth = ring(0.55, 0.55, H.bay + 0.35);
  const spout = ring(0.55, 0.55, H.bay - 0.12);
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4;
    const out = outs[k];
    const inn = out.clone().negate();
    const over = (n: V, y: number): V => n.clone().setY(y);
    b.quad(low[k], low[j], top[j], top[k], over(out, -1), steel);
    b.quad(top[k], top[j], lip[j], lip[k], out, pale);
    b.quad(lip[k], lip[j], inner[j], inner[k], UP, pale);
    b.quad(inner[k], inner[j], throat[j], throat[k], over(inn, 1), rust);
    b.quad(throat[k], throat[j], mouth[j], mouth[k], over(inn, 0.8), pale);
    b.quad(throat[k], throat[j], mouth[j], mouth[k], over(out, -0.8), dark);
    b.quad(mouth[k], mouth[j], spout[j], spout[k], out, rust);
    b.quad(mouth[k], mouth[j], spout[j], spout[k], inn, rust);
    const ribs = 7;
    for (let r = 1; r < ribs; r++) {
      const t = r / ribs;
      const p = mix(low[k], low[j], t);
      const q = mix(top[k], top[j], t);
      const under = q.clone().setY(q.y - 0.12);
      const thin = new THREE.Vector3(-out.z, 0, out.x);
      for (const s of [-1, 1]) {
        const n = thin.clone().multiplyScalar(s);
        const by = n.clone().multiplyScalar(0.025);
        b.tri(
          p
            .clone()
            .setY(p.y - 0.32)
            .add(by),
          under.clone().addScaledVector(out, 0.03).add(by),
          p.clone().add(by),
          n,
          dark,
        );
      }
    }
  }
  // The slide that lets it go, and the wheel that works it.
  f.box(0, 0, H.bay - 0.2, 1.5, 1.3, 0.08, steel);
  pipe(
    b,
    f.at(0.7, 0, H.bay - 0.16),
    f.at(W - 0.3, 0, H.bay - 0.16),
    0.04,
    rust,
  );
  pipe(b, f.at(W - 0.3, 0, H.bay - 0.16), f.at(W - 0.3, 0, 1.3), 0.03, rust);

  // Grain, heaped where the last grabful landed.
  const gold = new Paint(0xcaa052, LAYER.gravel);
  const [gw, gd] = grainHalf();
  const edge = ring(gw, gd, H.grain);
  const peak = f.at(0.1, -0.1, H.grain + 0.5);
  for (let k = 0; k < 4; k++) {
    b.tri(edge[k], edge[(k + 1) % 4], peak, UP, gold);
  }

  // The windbreak, on a ledge along the road side and longer than the rest.
  const S = H.screen;
  const at = (d: number, t: number, off = 0): V =>
    f.at(-w1 - 0.25 - S.lean * t + off, d, H.rim + 0.25 + S.tall * t);
  f.box(-w1 - 0.1, 0, H.rim + 0.02, 0.5, S.half * 2 + 0.3, 0.16, pale);
  f.box(-w1 - 0.1, 0, H.rim - 0.1, 0.12, S.half * 2 + 0.3, 0.14, dark);
  for (let k = 0; k <= S.bays; k++) {
    const d = -S.half + (2 * S.half * k) / S.bays;
    pipe(b, at(d, 0), at(d, 1), 0.045, dark);
    // Held up from behind.
    if (Math.abs(d) < d1) {
      pipe(b, at(d, 0.62), f.at(-w1 + 0.05, d, H.rim + 0.15), 0.035, dark);
    }
  }
  for (let r = 0; r <= S.rows; r++) {
    pipe(b, at(-S.half, r / S.rows), at(S.half, r / S.rows), 0.035, dark);
  }
  for (let k = 0; k < S.bays; k++) {
    for (let r = 0; r < S.rows; r++) {
      const d = -S.half + (2 * S.half * k) / S.bays;
      const e = d + (2 * S.half) / S.bays;
      const tops = r === S.rows - 1;
      const hue = new THREE.Color(tops ? 0x9fc9b8 : 0x77827f);
      // The top has frayed.
      const torn = (): number => (tops ? 0.03 + random() * 0.04 : 0);
      sheet(
        net,
        at(d, r / S.rows),
        at(e, r / S.rows),
        at(e, (r + 1) / S.rows - torn()),
        at(d, (r + 1) / S.rows - torn()),
        vary(hue, random, 0.12),
      );
    }
  }

  // The man who works the slide has a cabin on the road side, and a stair.
  const cu = -W - 0.75;
  const floor = 3.05;
  f.box(cu, 1.25, floor, 1.3, 1.9, 2.4, steel);
  f.box(cu, 1.25, floor + 2.4, 1.5, 2.1, 0.09, dark);
  const near = f.face("front", 0.3);
  bar(
    b,
    near,
    cu - 0.42,
    floor + 0.06,
    cu + 0.42,
    floor + 2.05,
    0.02,
    new THREE.Color(0x0c0e10),
  );
  // Its road side has been painted, and most of that has come off.
  const side = f.face("left", cu - 0.65);
  for (let k = 0; k < 16; k++) {
    const d = 0.4 + random() * 1.35;
    const y = floor + 0.25 + random() * 1.7;
    bar(
      b,
      side,
      d,
      y,
      d + 0.12 + random() * 0.3,
      y + 0.1 + random() * 0.35,
      0.012 + k * 0.001,
      vary(new THREE.Color(0x9aa4aa), random, 0.15),
    );
  }
  for (const d of [0.4, 2.1]) {
    pipe(
      b,
      f.at(cu - 0.55, d, floor),
      f.at(-W - 0.05, d, floor - 1),
      0.05,
      dark,
    );
  }
  flight(b, f, cu, 0.3, -0.45, -2.75, floor, dark);
  // And there is a ladder on up to the rim at the far corner.
  for (const u of [-W - 0.95, -W - 0.5]) {
    pipe(b, f.at(u, D + 1.6, 0), f.at(u, D + 0.1, H.rim + 0.9), 0.035, dark);
  }
  for (let y = 0.35; y < H.rim + 0.7; y += 0.32) {
    const d = D + 1.6 - (1.5 * y) / (H.rim + 0.9);
    pipe(b, f.at(-W - 0.95, d, y), f.at(-W - 0.5, d, y), 0.02, dark);
  }
}

/** A steel stair along `d`: a landing, treads, strings and handrails. */
function flight(
  b: MeshBuilder,
  f: Frame,
  u: number,
  from: number,
  landing: number,
  end: number,
  high: number,
  color: THREE.Color,
): void {
  const half = 0.4;
  f.box(
    u,
    (from + landing) / 2,
    high - 0.06,
    0.95,
    from - landing,
    0.07,
    color,
  );
  const steps = 13;
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    const d = THREE.MathUtils.lerp(landing, end, t);
    f.box(u, d, high * (1 - t) - 0.02, half * 2, 0.24, 0.04, color);
  }
  for (const s of [-1, 1]) {
    const e = u + s * half;
    sheet(
      b,
      f.at(e, end - 0.12, -0.15),
      f.at(e, end + 0.12, -0.15),
      f.at(e, landing + 0.12, high),
      f.at(e, landing - 0.12, high),
      color,
    );
    bars.add(f.at(e, end, 0), f.at(e, landing, high), 1);
    pipe(b, f.at(e, end, 1), f.at(e, landing, high + 1), 0.025, color);
    pipe(b, f.at(e, landing, high + 1), f.at(e, from, high + 1), 0.025, color);
    for (const t of [0, 0.33, 0.66, 1]) {
      const d = THREE.MathUtils.lerp(end, landing, t);
      pipe(b, f.at(e, d, high * t), f.at(e, d, high * t + 1), 0.022, color);
    }
  }
}

/** The brass plate over the way in, on the end that is seen from the street
 *  and the hotel. */
function plaque(f: Frame): THREE.Mesh {
  const H = HOPPER;
  const spot = f.at(0, -H.half[1] - 0.1, (H.bay + H.wall) / 2 - 0.1);
  return placard(
    spot,
    f.front,
    2.5,
    1.15,
    [1024, 471],
    (ctx, w, h) => {
      const shine = ctx.createLinearGradient(0, 0, w, h);
      shine.addColorStop(0, "#c89b4a");
      shine.addColorStop(0.45, "#e7c67e");
      shine.addColorStop(1, "#b0813a");
      ctx.fillStyle = shine;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#4b3311";
      ctx.lineWidth = 9;
      ctx.strokeRect(24, 24, w - 48, h - 48);
      ctx.lineWidth = 3;
      ctx.strokeRect(38, 38, w - 76, h - 76);
      ctx.fillStyle = "#6d4c1c";
      for (const x of [62, w - 62]) {
        for (const y of [62, h - 62]) {
          ctx.beginPath();
          ctx.arc(x, y, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // "Built by" over the name, so that the name can be read from the road.
      const [, small, name] = /^(Built by) (.*)$/.exec(H.plaque) ?? [
        "",
        "",
        H.plaque,
      ];
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const cut = (text: string, y: number, font: string): void => {
        ctx.font = font;
        ctx.fillStyle = "#f6e2ae";
        ctx.fillText(text, w / 2 + 2, y + 3, w - 130);
        ctx.fillStyle = "#33210a";
        ctx.fillText(text, w / 2, y, w - 130);
      };
      cut(small, h * 0.32, `italic 600 92px Georgia, "Times New Roman", serif`);
      cut(name, h * 0.64, `700 124px Georgia, "Times New Roman", serif`);
    },
    {roughness: 0.38, metalness: 0.35},
  );
}

function crane(b: MeshBuilder, f: Frame): void {
  const C = CRANE;
  const orange = new THREE.Color(C.orange);
  const worn = new THREE.Color(0xb8411f);
  const iron = new THREE.Color(C.lattice);
  const black = new THREE.Color(0x1d1f21);
  const rope = new THREE.Color(0x2a2a2a);
  const foot = f.at(C.at[0], C.at[1], 0);

  // Two crawlers, lying along the quay, and the frame between them.
  const high = 1.05;
  const long = 4.7;
  for (const s of [-1, 1]) {
    const u = C.at[0] + s * 1.35;
    const rim: Array<[number, number]> = [];
    const r = high / 2;
    for (let k = 0; k <= 8; k++) {
      const a = -Math.PI / 2 + (Math.PI * k) / 8;
      rim.push([long / 2 - r + r * Math.cos(a), r + r * Math.sin(a)]);
    }
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI / 2 + (Math.PI * k) / 8;
      rim.push([-long / 2 + r + r * Math.cos(a), r + r * Math.sin(a)]);
    }
    const spot = (o: number, [d, y]: [number, number]): V =>
      f.at(u + o, C.at[1] + d, y);
    const hub: [number, number] = [0, r];
    for (let k = 0; k < rim.length; k++) {
      const p = rim[k];
      const q = rim[(k + 1) % rim.length];
      const n = f
        .at(0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - r)
        .sub(f.at(0, 0, 0));
      const flat = Math.abs(q[0] - p[0]) > 1;
      const shoes = flat ? 14 : 1;
      for (let t = 0; t < shoes; t++) {
        const at = (e: number): [number, number] => [
          p[0] + ((q[0] - p[0]) * e) / shoes,
          p[1] + ((q[1] - p[1]) * e) / shoes,
        ];
        b.quad(
          spot(-0.36, at(t)),
          spot(0.36, at(t)),
          spot(0.36, at(t + 0.8)),
          spot(-0.36, at(t + 0.8)),
          flat ? {x: 0, y: q[0] > p[0] ? -1 : 1, z: 0} : n,
          iron,
        );
      }
      for (const e of [-0.33, 0.33]) {
        const out = e < 0 ? f.left : f.right;
        b.tri(spot(e, p), spot(e, q), spot(e, hub), out, black);
      }
    }
    // Rollers.
    for (let k = 0; k < 6; k++) {
      const d = C.at[1] - 1.6 + k * 0.64;
      for (const e of [-0.35, 0.35]) {
        const out = e < 0 ? f.left : f.right;
        const c = f.at(u + e, d, 0.4);
        for (let a = 0; a < 8; a++) {
          const w = (n: number): V =>
            f.at(
              u + e,
              d + 0.23 * Math.cos((n * Math.PI) / 4),
              0.4 + 0.23 * Math.sin((n * Math.PI) / 4),
            );
          b.tri(c, w(a), w(a + 1), out, worn);
        }
      }
    }
  }
  f.box(C.at[0], C.at[1], 0.45, 2.1, 1.9, 0.5, worn);
  drum(b, foot.x, foot.y + 0.9, foot.z, 1, 1, 0.35, 20, black);

  // What turns: from here on `d` is out along the jib.
  const over = f.at(0, 0, 0).sub(foot).setY(0).normalize();
  over.applyAxisAngle(new THREE.Vector3(0, 1, 0), (-C.turn * Math.PI) / 180);
  const t = new Frame(b, [foot.x, foot.z], [over.x, over.z], foot.y + 1.25);
  t.box(0, -0.9, 0, 2.7, 4.4, 0.28, worn);
  t.box(0, -1.9, 0.28, 2.7, 2.1, 1.75, orange);
  t.box(0, -1.9, 2.03, 2.85, 2.25, 0.07, worn);
  t.box(0, -3.25, 0.05, 2.75, 0.6, 1.3, black);
  for (const way of ["left", "right"] as const) {
    const face = t.face(way, way === "left" ? -1.35 : 1.35);
    for (let k = 0; k < 7; k++) {
      const y = 0.75 + k * 0.14;
      bar(b, face, -2.75, y, -1.95, y + 0.07, 0.015, black);
    }
    bar(b, face, -1.75, 0.45, -1.1, 1.85, 0.012, worn);
  }
  // Two winches in the open, in front of the engine.
  for (const [d, y] of [
    [-0.45, 0.75],
    [0.25, 0.7],
  ]) {
    wheel(b, t.at(-1.05, d, y), t.at(1.05, d, y), 0.3, iron);
    for (const u of [-1.05, -0.05, 0.05, 1.05]) {
      wheel(b, t.at(u - 0.04, d, y), t.at(u + 0.04, d, y), 0.44, orange);
    }
  }

  // The driver sits up a tower, to see down into the hold.
  const cu = 1.05;
  const up = 5;
  lattice(
    b,
    t.at(cu, 0.85, 0.28),
    t.at(cu, 0.85, up),
    t.right,
    () => 0.42,
    6,
    0.05,
    iron,
  );
  for (let y = 0.5; y < up; y += 0.33) {
    pipe(b, t.at(cu - 0.25, 1.33, y), t.at(cu + 0.25, 1.33, y), 0.02, iron);
  }
  t.box(cu, 0.85, up, 1.15, 1.35, 2.15, orange);
  t.box(cu, 0.85, up + 2.15, 1.25, 1.45, 0.08, worn);
  t.box(cu, 0.85, up - 0.1, 1.3, 1.6, 0.1, iron);
  const glass = new THREE.Color(0x1c2a31);
  const front = t.face("back", 0.85 + 0.675);
  bar(b, front, cu - 0.45, up + 0.2, cu + 0.45, up + 0.95, 0.02, glass);
  bar(b, front, cu - 0.45, up + 1.05, cu + 0.45, up + 1.7, 0.02, glass);
  bar(b, front, cu - 0.45, up + 1.8, cu + 0.45, up + 2.05, 0.02, glass);
  for (const [way, u] of [
    ["left", cu - 0.575],
    ["right", cu + 0.575],
  ] as const) {
    bar(b, t.face(way, u), 0.4, up + 0.95, 1.4, up + 1.85, 0.02, glass);
  }
  for (const s of [-0.4, 0.4]) {
    const p = t.at(cu + s, 1.3, up + 2.23);
    drum(b, p.x, p.y, p.z, 0.09, 0.07, 0.14, 8, new THREE.Color(0xe7e2cf));
  }

  // The jib. Its foot is ahead of the middle, so it reaches less than it
  // hangs out.
  const ju = -0.45;
  const pin = 1.15;
  const out = C.reach - pin;
  const heel = t.at(ju, pin, 0.6);
  const rise = Math.sqrt(C.boom ** 2 - out ** 2);
  const head = t.at(ju, C.reach, 0.6 + rise);
  lattice(
    b,
    heel,
    head,
    t.right,
    k => 0.46 * Math.min(1, 0.35 + k * 5, 0.42 + (1 - k) * 4),
    26,
    0.055,
    iron,
  );
  // Sheaves at the head of it.
  for (const s of [-0.28, 0, 0.28]) {
    wheel(
      b,
      t.at(ju + s - 0.05, C.reach, 0.6 + rise),
      t.at(ju + s + 0.05, C.reach, 0.6 + rise),
      0.36,
      black,
    );
  }
  pipe(
    b,
    t.at(ju - 0.45, C.reach, 0.6 + rise),
    t.at(ju + 0.45, C.reach, 0.6 + rise),
    0.09,
    worn,
  );
  // The reel half way up, that keeps the grab from spinning.
  const reel = mix(heel, head, 0.42);
  for (const s of [-1, 1]) {
    const c = reel.clone().addScaledVector(t.right, s * 0.75);
    const e = reel.clone().addScaledVector(t.right, s * 0.3);
    pipe(b, e, c, 0.1, iron);
  }
  wheel(
    b,
    reel.clone().addScaledVector(t.right, -0.86),
    reel.clone().addScaledVector(t.right, -0.72),
    0.6,
    iron,
  );

  // The gantry behind, and the ropes from it that hold the jib up.
  const top = t.at(0, -2.3, 5.4);
  for (const s of [-1, 1]) {
    const e = top.clone().addScaledVector(t.right, s * 0.45);
    pipe(b, t.at(s * 1.15, -0.7, 0.28), e, 0.08, orange);
    pipe(b, t.at(s * 1.15, -2.9, 2.05), e, 0.07, orange);
    const block = mix(e, head, 0.24);
    pipe(b, e, block, 0.022, rope);
    pipe(b, e.clone().addScaledVector(t.right, s * 0.14), block, 0.022, rope);
    const knot = block.clone().addScaledVector(t.right, 0.09);
    wheel(b, block, knot, 0.24, black);
    pipe(b, block, head.clone().addScaledVector(t.right, s * 0.3), 0.03, rope);
  }
  pipe(
    b,
    top.clone().addScaledVector(t.right, -0.6),
    top.clone().addScaledVector(t.right, 0.6),
    0.1,
    orange,
  );
  // From the winches up to the head, and down to the grab.
  const hang = C.grab + 2.35 - 1.25;
  for (const s of [-0.28, 0.28]) {
    const crown = t.at(ju + s, C.reach + 0.33, 0.6 + rise);
    pipe(
      b,
      t.at(ju + s, 0.25, 1),
      t.at(ju + s, C.reach - 0.3, 0.7 + rise),
      0.018,
      rope,
    );
    pipe(b, crown, t.at(ju + s * 0.5, C.reach + 0.33, hang), 0.02, rope);
  }
  grab(b, t, ju, C.reach + 0.33, hang - 2.35);
}

/** A clamshell, open, with its jaws `y` up. */
function grab(b: MeshBuilder, t: Frame, u: number, d: number, y: number): void {
  const blue = new THREE.Color(0x3d6d92);
  const rust = new THREE.Color(0x8a4c35);
  const iron = new THREE.Color(0x55585a);
  const wide = 0.62;
  const r = 0.95;
  const pin = y + 1.3;
  t.box(u, d, y + 2.05, 0.75, 0.35, 0.3, iron);
  t.box(u, d, pin - 0.1, wide * 2, 0.24, 0.24, iron);
  pipe(b, t.at(u, d, pin), t.at(u, d, y + 2.1), 0.05, iron);
  const random = rng(5);
  for (const s of [-1, 1]) {
    // Each jaw is a quarter of a drum, swung out from the pin.
    const rim = (k: number): [number, number] => {
      const a = -0.12 + (k / 6) * (Math.PI / 2) * 1.05 + 0.35;
      return [d + s * (0.1 + r * Math.sin(a)), pin - r * 1.3 * Math.cos(a)];
    };
    const tip = rim(6);
    for (let k = 0; k < 6; k++) {
      const p = rim(k);
      const q = rim(k + 1);
      sheet(
        b,
        t.at(u - wide, ...p),
        t.at(u + wide, ...p),
        t.at(u + wide, ...q),
        t.at(u - wide, ...q),
        vary(k > 4 ? rust : blue, random, 0.12),
      );
      for (const e of [-wide, wide]) {
        const n = e < 0 ? t.left : t.right;
        for (const w of [n, n.clone().negate()]) {
          b.tri(
            t.at(u + e, ...p),
            t.at(u + e, ...q),
            t.at(u + e, d + s * 0.1, pin),
            w,
            blue,
          );
        }
      }
    }
    for (const e of [-wide + 0.1, wide - 0.1]) {
      pipe(b, t.at(u + e, ...tip), t.at(u + e * 0.5, d, y + 2.15), 0.05, iron);
    }
  }
}

/** What stands round it: the wall and railings that keep people out, the
 *  buoys brought in to be painted, and what the harbour has left there. */
function site(b: MeshBuilder, f: Frame, streets: Streets): Array<SignSpot> {
  const stone = new Paint(0x75766f, LAYER.stone);
  const coping = new Paint(0x8f8f88, LAYER.concrete);
  const lie = (x: number, z: number): number => streets.top(x, z);
  const line: Array<[number, number]> = [
    [296, 490],
    [292.8, 495],
    [290.8, 500.2],
    [290, 505],
    [290.8, 509],
    [293, 511.7],
    [296.4, 512.2],
  ];
  wallAlong(b, line, lie, 0.55, 0.4, stone, coping);
  // It is built in straight lengths, which would show daylight at each bend.
  for (const [x, z] of line.slice(1, -1)) {
    drum(b, x, lie(x, z) - 0.5, z, 0.215, 0.215, 1.08, 10, stone, coping);
  }
  railing(b, line, (x, z) => lie(x, z) + 0.6, "iron", 1.05);

  // Buoys: a skirt to float on, a body and a lid with a ring to lift it by.
  const reds = [0xb5502f, 0xb23a2c, 0xc4654a];
  [
    [-5, 1.4],
    [-5.3, 4.1],
    [-4.7, 6.7],
  ].forEach(([u, d], k) => {
    const p = f.at(u, d, 0);
    const y = lie(p.x, p.z) + 0.12;
    const red = new THREE.Color(reds[k]);
    const old = red.clone().multiplyScalar(0.72);
    const slab = new Paint(0x5b4a3a, LAYER.planks);
    post(p, 1.12, y + 0.3);
    post(p, 0.65, y + 2.01);
    b.box(p.x, y - 0.35, p.z, 1, 0, 1.7, 1.7, 0.37, slab);
    drum(b, p.x, y, p.z, 1.12, 1.12, 0.14, 20, old, old);
    drum(b, p.x, y + 0.14, p.z, 1.1, 0.72, 0.3, 20, red, null);
    drum(b, p.x, y + 0.44, p.z, 0.72, 0.52, 1.5, 20, red, red);
    drum(b, p.x, y + 1.94, p.z, 0.6, 0.6, 0.07, 20, old, old);
    drum(b, p.x, y + 2.01, p.z, 0.14, 0.1, 0.22, 10, old, old);
  });

  // Plastic barriers across the end, where no lorry goes.
  for (let k = 0; k < 5; k++) {
    const p = f.at(-0.6 + k * 1.15, -5.3 - (k % 2) * 0.3, 0);
    const y = lie(p.x, p.z);
    const hue = new THREE.Color(k < 2 ? 0xc93a2a : 0x2a55b5);
    const {x, z} = f.right;
    const c = -0.6 + k * 1.15;
    const r = -5.3 - (k % 2) * 0.3;
    block(f, [c - 0.53, c + 0.53], [r - 0.2, r + 0.2], y + 0.77 - f.foot);
    b.box(p.x, y, p.z, x, z, 0.95, 0.4, 0.18, hue);
    b.box(p.x, y + 0.18, p.z, x, z, 1.05, 0.13, 0.34, hue);
    b.box(p.x, y + 0.64, p.z, x, z, 1.05, 0.13, 0.32, hue);
    for (const e of [-0.42, 0, 0.42]) {
      b.box(p.x + x * e, y + 0.5, p.z + z * e, x, z, 0.12, 0.12, 0.16, hue);
    }
  }

  // The tall lamp, with an arm each way.
  const steel = new THREE.Color(0x9da3a4);
  const lamp = f.at(5.4, -5.4, 0);
  lamp.y = lie(lamp.x, lamp.z);
  stems.add(lamp.x, lamp.z, 0.1, lamp.y + 9);
  drum(b, lamp.x, lamp.y, lamp.z, 0.11, 0.06, 9, 10, steel);
  for (const s of [-1, 1]) {
    const a = lamp.clone().setY(lamp.y + 8.95);
    const e = a
      .clone()
      .addScaledVector(f.right, s * 1.5)
      .setY(lamp.y + 9.35);
    pipe(b, a, e, 0.04, steel);
    b.box(e.x, e.y - 0.05, e.z, f.right.x, f.right.z, 0.65, 0.24, 0.13, steel);
  }

  // Granite tubs with dark-leaved shrubs, outside the railings.
  const tub = new Paint(0x8b8a84, LAYER.concrete);
  const leaf = new Paint(0x5a3036, LAYER.foliage);
  for (const [x, z] of [
    [292.2, 514.2],
    [295.2, 514.6],
  ]) {
    const y = lie(x, z);
    post(new THREE.Vector3(x, y, z), 0.5, y + 0.75);
    drum(b, x, y, z, 0.42, 0.52, 0.75, 14, tub, new THREE.Color(0x3a2f26));
    drum(b, x, y + 0.7, z, 0.3, 0.62, 0.5, 9, leaf, null);
    drum(b, x, y + 1.2, z, 0.62, 0.12, 0.6, 9, leaf, leaf);
  }

  // Which way the sailing school is.
  const board = new THREE.Vector3(290.55, 0, 502.6);
  const toRoad = new THREE.Vector3(-0.98, 0, -0.17).normalize();
  board.addScaledVector(toRoad, 0.12);
  board.y = lie(board.x, board.z) + 1.25;
  const right = {x: toRoad.z, z: -toRoad.x};
  b.box(
    board.x,
    board.y - 0.24,
    board.z,
    right.x,
    right.z,
    1.35,
    0.03,
    0.5,
    new THREE.Color(0x14171b),
  );
  const facing = {x: toRoad.x, z: toRoad.z};
  const white = new THREE.Color(0xf2f2ee);
  const ink = new THREE.Color(0x14171b);
  return [
    {
      text: "SOVEREIGN SAILING",
      color: white,
      board: ink,
      position: board
        .clone()
        .addScaledVector(toRoad, 0.03)
        .setY(board.y + 0.12),
      along: right,
      facing,
      width: 1.25,
      height: 0.18,
    },
    {
      text: "\u2192",
      color: white,
      board: ink,
      position: board
        .clone()
        .addScaledVector(toRoad, 0.03)
        .setY(board.y - 0.1),
      along: right,
      facing,
      width: 0.9,
      height: 0.24,
    },
  ];
}
