import * as THREE from "three";
import {FRIARY_COURT} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {bars} from "./bars";
import {Grid, MapData, heightAt} from "./mapData";
import {wallAlong} from "./planting";
import {pipe} from "./steps";
import {type Streets, maskCell} from "./streets";

// The concrete tennis court below the Friary, as it was in the 1980s. It is
// overgrown now; this is from the memory of somebody who played on it. It is
// sunk below Catholic Walk with a tall stone wall all round. Steps go down
// from the Walk along the outside of the west wall to an old iron gate at the
// bottom, and strawberries grow along the north side.

type Pair = readonly [number, number];

/** The outline of the steps and the landing they come down to. */
function stairRing(): Array<Pair> {
  const {line, half} = FRIARY_COURT.steps;
  const left: Array<Pair> = [];
  const right: Array<Pair> = [];
  line.forEach((p, k) => {
    const a = line[Math.max(0, k - 1)];
    const c = line[Math.min(line.length - 1, k + 1)];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const nx = -(c[1] - a[1]) / len;
    const nz = (c[0] - a[0]) / len;
    left.push([p[0] + nx * half, p[1] + nz * half]);
    right.push([p[0] - nx * half, p[1] - nz * half]);
  });
  return [...left, ...right.reverse()];
}

/** Metres outside a ring; less than 0 is in it. */
function outside(ring: ReadonlyArray<Pair>, x: number, z: number): number {
  let inside = false;
  let least = Infinity;
  for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
    const [ax, az] = ring[k];
    const [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) {
      inside = !inside;
    }
    const dx = bx - ax;
    const dz = bz - az;
    const t = THREE.MathUtils.clamp(
      ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz),
      0,
      1,
    );
    least = Math.min(least, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return inside ? -least : least;
}

/** Whether a spot is in the court or on its steps, where no tree may be. */
export function inCourt(x: number, z: number, margin = 0): boolean {
  const C = FRIARY_COURT;
  return (
    outside(C.ring, x, z) < margin ||
    outside(C.landing, x, z) < margin ||
    outside(stairRing(), x, z) < margin
  );
}

/** The ground as something flying over it meets it: down in the court, that
 *  is the concrete, and not the hillside that was dug away. */
export function courtFloor(x: number, z: number, ground: number): number {
  const C = FRIARY_COURT;
  if (outside(C.ring, x, z) < 0 || outside(C.landing, x, z) < 0) {
    return C.floor;
  }
  return ground;
}

/** Cuts the hillside away where the court is, the way it is under a road.
 *  Before the ground is built, which reads the same picture. */
export function digCourt(ground: Grid, mask: THREE.DataTexture): void {
  const {data, width} = mask.image as {data: Uint8Array; width: number};
  const s = maskCell();
  const rings = [FRIARY_COURT.ring, FRIARY_COURT.landing, stairRing()];
  const all = rings.flat();
  const xs = all.map(p => p[0]);
  const zs = all.map(p => p[1]);
  const i0 = Math.floor((Math.min(...xs) - ground.x0) / s) - 4;
  const i1 = Math.ceil((Math.max(...xs) - ground.x0) / s) + 4;
  const j0 = Math.floor((Math.min(...zs) - ground.z0) / s) - 4;
  const j1 = Math.ceil((Math.max(...zs) - ground.z0) / s) + 4;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = ground.x0 + i * s;
      const z = ground.z0 + j * s;
      // The steps are narrower than two squares of the picture, so the cut for
      // them runs out under the walls on each side, or it would close up.
      const out = Math.min(
        ...rings.map((r, k) => outside(r, x, z) - (k ? FRIARY_COURT.under : 0)),
      );
      const far = Math.round(THREE.MathUtils.clamp((out + 2) / 6, 0, 1) * 255);
      const n = j * width + i;
      data[n] = Math.min(data[n], far);
    }
  }
  mask.needsUpdate = true;
}

export function buildFriaryCourt(map: MapData, streets: Streets): THREE.Group {
  const C = FRIARY_COURT;
  const b = new MeshBuilder();
  b.bare(0.6);
  const [nw, ne, se, sw] = C.ring;
  const concrete = new Paint(C.concrete, LAYER.concrete);
  const v = (p: Pair, y: number): THREE.Vector3 =>
    new THREE.Vector3(p[0], y, p[1]);
  const mix = (a: Pair, c: Pair, t: number): Pair => [
    a[0] + (c[0] - a[0]) * t,
    a[1] + (c[1] - a[1]) * t,
  ];

  // The floor, poured in bays.
  const [across, down] = C.bays;
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < down; j++) {
      const on = (u: number, w: number): THREE.Vector3 =>
        v(
          mix(mix(nw, ne, u / across), mix(sw, se, u / across), w / down),
          C.floor,
        );
      b.quad(
        on(i, j),
        on(i + 1, j),
        on(i + 1, j + 1),
        on(i, j + 1),
        UP,
        concrete,
      );
    }
  }
  b.quad(
    ...(C.landing.map(p => v(p, C.floor)) as [
      THREE.Vector3,
      THREE.Vector3,
      THREE.Vector3,
      THREE.Vector3,
    ]),
    UP,
    concrete,
  );

  // The walls. Each corner has its own height, and the top runs between them.
  const stone = new Paint(C.stone, LAYER.stacked);
  const wall = (p: Pair, q: Pair, top0: number, top1: number): void => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const tall = Math.max(top0, top1) - C.floor;
    wallAlong(
      b,
      [p, q],
      (x, z) => {
        const t = Math.hypot(x - p[0], z - p[1]) / len;
        return top0 + (top1 - top0) * t - tall;
      },
      tall,
      C.thick,
      stone,
      null,
    );
  };
  const [tNW, tNE, tSE, tSW] = C.tops;
  wall(nw, ne, tNW, tNE);
  wall(ne, se, tNE, tSE);
  wall(se, sw, tSE, tSW);
  // The corners filled in: two walls that only meet leave a notch outside.
  C.ring.forEach(([x, z], k) => {
    const [px, pz] = C.ring[(k + 3) % 4];
    const len = Math.hypot(x - px, z - pz);
    b.box(
      x,
      C.floor - 1,
      z,
      (x - px) / len,
      (z - pz) / len,
      C.thick,
      C.thick,
      C.tops[k] - C.floor + 1.02,
      stone,
    );
  });
  const [g0, g1] = C.gate.along;
  const a = mix(nw, sw, g0);
  const c = mix(nw, sw, g1);
  const topAt = (t: number): number => tNW + (tSW - tNW) * t;
  wall(nw, a, tNW, topAt(g0));
  wall(c, sw, topAt(g1), tSW);
  const gx = (a[0] + c[0]) / 2;
  const gz = (a[1] + c[1]) / 2;
  const wide = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const wx = (c[0] - a[0]) / wide;
  const wz = (c[1] - a[1]) / wide;
  const head = C.floor + C.gate.tall + 0.12;
  // One long stone over the gate, and the wall going on above it.
  b.box(
    gx,
    head,
    gz,
    wx,
    wz,
    wide + 0.5,
    C.thick + 0.06,
    0.26,
    new Paint(C.lintel, LAYER.concrete),
  );
  b.box(
    gx,
    head + 0.26,
    gz,
    wx,
    wz,
    wide + 0.02,
    C.thick,
    topAt((g0 + g1) / 2) - head - 0.26,
    stone,
  );
  gate(b, a, wx, wz, wide - 0.08);
  steps(b, map, streets);

  // ---- the court itself -----------------------------------------------------
  const [cx, cz] = C.middle;
  const [dx, dz] = C.lie;
  const at = (l: number, w: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(cx + dx * l - dz * w, C.floor + y, cz + dz * l + dx * w);
  const white = new THREE.Color(C.lines);
  const strip = (l0: number, l1: number, w0: number, w1: number): void => {
    b.quad(
      at(l0, w0, 0.012),
      at(l1, w0, 0.012),
      at(l1, w1, 0.012),
      at(l0, w1, 0.012),
      UP,
      white,
    );
  };
  const {long, wide: full, singles, service, line} = C.court;
  const h = line / 2;
  for (const s of [-1, 1]) {
    for (const w of [full, singles]) {
      strip(-long, long, s * w - h, s * w + h);
    }
    strip(s * long - h, s * long + h, -full - h, full + h);
    strip(s * service - h, s * service + h, -singles, singles);
    strip(s * long - (s > 0 ? 0.2 : 0), s * long + (s > 0 ? 0 : 0.2), -h, h);
  }
  strip(-service, service, -h, h);

  // The net, sagging to the strap in the middle, on two iron posts.
  const N = C.net;
  const iron = new THREE.Color(N.post);
  const cord = new THREE.Color(N.cord);
  const sag = (w: number): number =>
    N.middle + (N.ends - N.middle) * (w / N.half) ** 2;
  for (const s of [-1, 1]) {
    pipe(
      b,
      at(0, s * N.half, -0.1),
      at(0, s * N.half, N.ends + 0.04),
      0.04,
      iron,
    );
  }
  const rows = 22;
  for (let k = 0; k < rows; k++) {
    const w0 = -N.half + (2 * N.half * k) / rows;
    const w1 = -N.half + (2 * N.half * (k + 1)) / rows;
    pipe(b, at(0, w0, sag(w0) - 0.03), at(0, w1, sag(w1) - 0.03), 0.032, white);
    for (let y = 0.08; y < N.middle - 0.06; y += N.mesh) {
      pipe(
        b,
        at(0, w0, (y * sag(w0)) / N.middle),
        at(0, w1, (y * sag(w1)) / N.middle),
        0.0035,
        cord,
      );
    }
  }
  for (let w = -N.half + N.mesh; w < N.half; w += N.mesh) {
    pipe(b, at(0, w, 0.06), at(0, w, sag(w) - 0.03), 0.0035, cord);
  }
  pipe(b, at(0, 0, 0), at(0, 0, N.middle), 0.028, white);

  strawberries(b);
  return b.tiles(townMaterial());
}

/** The steps down from the Walk, between a low wall and the tall one. */
function steps(b: MeshBuilder, map: MapData, streets: Streets): void {
  const C = FRIARY_COURT;
  const {line, half, count} = C.steps;
  const total = line
    .slice(1)
    .reduce(
      (sum, p, k) => sum + Math.hypot(p[0] - line[k][0], p[1] - line[k][1]),
      0,
    );
  const spot = (s: number): {x: number; z: number} => {
    let left = s;
    for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k];
      const [bx, bz] = line[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (left <= len || k + 2 === line.length) {
        const t = left / len;
        return {x: ax + (bx - ax) * t, z: az + (bz - az) * t};
      }
      left -= len;
    }
    return {x: 0, z: 0};
  };
  const edge = (s: number, o: number): Pair => {
    const p = spot(Math.max(0, s - 0.6));
    const q = spot(Math.min(total, s + 0.6));
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const m = spot(s);
    return [m.x - ((q.z - p.z) / len) * o, m.z + ((q.x - p.x) / len) * o];
  };
  const high = streets.top(...line[0]) + 0.02;
  const rise = (high - C.floor) / count;
  const tread = new Paint(C.steps.tread, LAYER.concrete);
  const riser = new Paint(C.steps.riser, LAYER.concrete);
  const v = ([x, z]: Pair, y: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z);
  const stepAt = (s: number): number =>
    high - rise * Math.min(count, Math.floor((s / total) * count + 1e-6));
  for (let k = 0; k < count; k++) {
    const s0 = (total * k) / count;
    const s1 = (total * (k + 1)) / count;
    const y = high - rise * k;
    b.quad(
      v(edge(s0, -half), y),
      v(edge(s1, -half), y),
      v(edge(s1, half), y),
      v(edge(s0, half), y),
      UP,
      tread,
    );
    const p = spot(s0);
    const q = spot(s1);
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const n = {x: (q.x - p.x) / len, y: 0, z: (q.z - p.z) / len};
    b.quad(
      v(edge(s1, -half), y - rise),
      v(edge(s1, half), y - rise),
      v(edge(s1, half), y),
      v(edge(s1, -half), y),
      n,
      riser,
    );
  }
  // A slab back to the edge of the Walk, over the ragged end of the cut.
  const [ax, az] = line[0];
  const [bx, bz] = line[1];
  const run = Math.hypot(bx - ax, bz - az);
  const back = (e: number): THREE.Vector3 => {
    const [x, z] = edge(0, e * (half + C.steps.wall));
    const x1 = x - ((bx - ax) / run) * C.steps.slab;
    const z1 = z - ((bz - az) / run) * C.steps.slab;
    return new THREE.Vector3(
      x1,
      Math.max(high, streets.top(x1, z1) + 0.02),
      z1,
    );
  };
  const wide = half + C.steps.wall;
  b.quad(
    back(-1),
    back(1),
    v(edge(0, wide), high),
    v(edge(0, -wide), high),
    UP,
    tread,
  );
  // A low wall on each side, higher than whichever is higher of the steps and
  // the ground, so that it holds the hillside back.
  const stone = new Paint(C.stone, LAYER.stacked);
  const g = map.ground;
  const pieces = 16;
  for (const side of [-1, 1]) {
    const o = side * (half + C.steps.wall / 2);
    for (let k = 0; k < pieces; k++) {
      const s0 = (total * k) / pieces;
      const s1 = (total * (k + 1)) / pieces;
      const p = edge(s0, o);
      const q = edge(s1, o);
      if (inRing(p) || inRing(q)) {
        continue;
      }
      const top = (e: Pair, s: number): number =>
        Math.max(heightAt(g, e[0], e[1]), stepAt(s)) + C.steps.guard;
      const y0 = top(p, s0);
      const y1 = top(q, s1);
      const tall = Math.max(y0, y1) - C.floor;
      const {guard, wall} = C.steps;
      bars.add(
        {x: p[0], y: y0 - guard, z: p[1]},
        {x: q[0], y: y1 - guard, z: q[1]},
        guard,
        {half: wall / 2},
      );
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      wallAlong(
        b,
        [p, q],
        (x, z) =>
          y0 + ((y1 - y0) * Math.hypot(x - p[0], z - p[1])) / len - tall,
        tall,
        C.steps.wall,
        stone,
        null,
      );
    }
  }
  // And round the two open sides of the landing.
  const [, , l2, l3] = C.landing;
  const l0 = C.landing[0];
  wallAlong(b, [l0, l3, l2], () => C.floor, 1.15, C.steps.wall, stone, null);
  const w = C.steps.wall;
  b.box(l3[0], C.floor - 1, l3[1], 1, 0, w, w, 2.16, stone);

  // From the court's corner along to the top of the steps, beside the Walk.
  const first = edge(0, -(half + C.steps.wall / 2));
  const other = edge(0, half + C.steps.wall / 2);
  const nw = C.ring[0];
  const near = (p: Pair): number => Math.hypot(p[0] - nw[0], p[1] - nw[1]);
  wallAlong(
    b,
    [nw, near(first) < near(other) ? first : other],
    streets.top,
    C.steps.guard + 0.2,
    C.steps.wall,
    stone,
    null,
  );
}

function inRing([x, z]: Pair): boolean {
  return outside(FRIARY_COURT.ring, x, z) < 0;
}

/** The old gate: flat iron bars in a frame, a sheet along the bottom, more
 *  rust than paint. It stands a little open. */
function gate(
  b: MeshBuilder,
  hinge: Pair,
  wx: number,
  wz: number,
  wide: number,
): void {
  const G = FRIARY_COURT.gate;
  const y = FRIARY_COURT.floor + 0.05;
  const cos = Math.cos(G.open);
  const sin = Math.sin(G.open);
  // Swung in, toward the court.
  const dx = wx * cos + wz * sin;
  const dz = wz * cos - wx * sin;
  const x0 = hinge[0] + wx * 0.04;
  const z0 = hinge[1] + wz * 0.04;
  const rust = new Paint(G.rust, LAYER.render);
  const paint = new Paint(G.paint, LAYER.render);
  const bar = (
    along: number,
    up: number,
    long: number,
    tall: number,
    thick: number,
    color: THREE.Color,
  ): void => {
    b.box(
      x0 + dx * along,
      y + up,
      z0 + dz * along,
      dx,
      dz,
      long,
      thick,
      tall,
      color,
    );
  };
  const tall = G.tall - 0.05;
  for (const e of [0.025, wide - 0.025]) {
    bar(e, 0, 0.05, tall, 0.04, rust);
  }
  for (const up of [0, G.sheet, tall * 0.72, tall - 0.05]) {
    bar(wide / 2, up, wide, 0.05, 0.035, rust);
  }
  bar(wide / 2, 0.03, wide - 0.06, G.sheet, 0.012, paint);
  const bars = 8;
  for (let k = 1; k < bars; k++) {
    bar(
      (wide * k) / bars,
      G.sheet,
      0.018,
      tall - G.sheet,
      0.018,
      k % 3 ? paint : rust,
    );
  }
  // The latch, and the hinges on the wall.
  bar(wide - 0.07, tall * 0.5, 0.16, 0.05, 0.07, rust);
  for (const up of [0.3, tall - 0.35]) {
    bar(0.05, up, 0.22, 0.06, 0.06, rust);
  }
}

/** Little strawberry plants the length of the north wall, in fruit. */
function strawberries(b: MeshBuilder): void {
  const C = FRIARY_COURT;
  const S = C.berries;
  const random = rng(1986);
  const [nw, ne] = C.ring;
  const len = Math.hypot(ne[0] - nw[0], ne[1] - nw[1]);
  const dx = (ne[0] - nw[0]) / len;
  const dz = (ne[1] - nw[1]) / len;
  const at = (l: number, o: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(
      nw[0] + dx * l - dz * o,
      C.floor + y,
      nw[1] + dz * l + dx * o,
    );
  const from = C.thick / 2;
  const to = from + S.bed;
  const soil = new Paint(S.soil, LAYER.gravel);
  const edge = new Paint(C.concrete, LAYER.concrete);
  const [l0, l1] = [S.ends, len - S.ends];
  b.quad(
    at(l0, from, 0.07),
    at(l1, from, 0.07),
    at(l1, to, 0.07),
    at(l0, to, 0.07),
    UP,
    soil,
  );
  const m = at((l0 + l1) / 2, to, -0.05);
  b.box(m.x, m.y, m.z, dx, dz, l1 - l0, 0.1, 0.17, edge);
  const berry = new THREE.Color(S.red);
  const petal = new THREE.Color(0xf6f4ea);
  const heart = new THREE.Color(0xe2c13c);
  const dot = (p: THREE.Vector3, r: number, color: THREE.Color): void => {
    // Fat at the top and pointed below, as a strawberry is.
    const tip = p.clone().setY(p.y - r * 1.5);
    const cap = p.clone().setY(p.y + r * 0.5);
    for (let k = 0; k < 6; k++) {
      const rim = (n: number): THREE.Vector3 =>
        new THREE.Vector3(
          p.x + Math.cos((n / 6) * Math.PI * 2) * r,
          p.y,
          p.z + Math.sin((n / 6) * Math.PI * 2) * r,
        );
      const t = ((k + 0.5) / 6) * Math.PI * 2;
      const out = {x: Math.cos(t), y: 0.1, z: Math.sin(t)};
      b.tri(rim(k), rim(k + 1), tip, out, color);
      b.tri(rim(k), rim(k + 1), cap, UP, color);
    }
  };
  for (let l = l0 + 0.2; l < l1 - 0.1; l += S.every * (0.8 + random() * 0.4)) {
    const o = from + S.bed * (0.3 + random() * 0.45);
    const root = at(l, o, 0.07);
    const size = S.size * (0.75 + random() * 0.5);
    for (let k = 0; k < S.stalks; k++) {
      const turn = random() * Math.PI * 2;
      const out = size * (0.35 + random() * 0.65);
      const up = size * (0.5 + random() * 0.55);
      const top = new THREE.Vector3(
        root.x + Math.cos(turn) * out,
        root.y + up,
        root.z + Math.sin(turn) * out,
      );
      const green = new THREE.Color(S.leaf).multiplyScalar(
        0.7 + random() * 0.6,
      );
      pipe(b, root, top, 0.004, green);
      // Three leaflets to a stalk.
      for (const a of [-1.15, 0, 1.15]) {
        const c = Math.cos(turn + a);
        const s = Math.sin(turn + a);
        const w = size * 0.2;
        const long = size * 0.5;
        const mid = (e: number): THREE.Vector3 =>
          new THREE.Vector3(
            top.x + c * long * 0.55 - s * w * e,
            top.y + 0.012,
            top.z + s * long * 0.55 + c * w * e,
          );
        const tip = new THREE.Vector3(
          top.x + c * long,
          top.y - size * 0.1,
          top.z + s * long,
        );
        for (const n of [UP, {x: 0, y: -1, z: 0}]) {
          b.tri(top, mid(-1), mid(1), n, green);
          b.tri(tip, mid(-1), mid(1), n, green);
        }
      }
    }
    for (let k = 0; k < S.fruit; k++) {
      const turn = random() * Math.PI * 2;
      const out = size * (0.7 + random() * 0.5);
      const p = new THREE.Vector3(
        root.x + Math.cos(turn) * out,
        root.y + 0.035 + random() * size * 0.35,
        root.z + Math.sin(turn) * out,
      );
      if (random() < 0.7) {
        dot(p, 0.016 + random() * 0.009, berry);
      } else {
        p.y += size * 0.5;
        for (let e = 0; e < 5; e++) {
          const t = (e / 5) * Math.PI * 2;
          const r = (n: number, f: number): THREE.Vector3 =>
            new THREE.Vector3(
              p.x + Math.cos(n) * f,
              p.y,
              p.z + Math.sin(n) * f,
            );
          b.tri(p, r(t - 0.5, 0.022), r(t + 0.5, 0.022), UP, petal);
        }
        dot(p, 0.006, heart);
      }
    }
  }
}
