import * as THREE from "three";
import {GULLS, MARSH} from "../config";
import type {Doing} from "../person/person";
import {EGRET, GODWIT, Gulls, HERON} from "../play/gulls";
import {MeshBuilder, Paint, UP, rng, vary} from "../render/builder";
import {dress, townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {MapData, heightAt} from "./mapData";
import {clipped, wallAlong} from "./planting";
import {placard} from "./signs";
import type {Streets} from "./streets";
import {seats} from "./seats";

// The marsh beside Blacks Distillery, which is a bird sanctuary: a shallow
// lagoon with mud and reeds round it, cut off from the river by a causeway
// with the road on it. On its river side the causeway has a wall, which is the
// shore's (world/shore.ts); on this side there is another, then a path, a
// green fence, and loose stone down into the water. Off Street View (September
// 2026) and the satellite picture.

type Spot = readonly [number, number];
type Line = ReadonlyArray<Spot>;

/** Metres from a spot to a line, more than nothing on its left as it runs,
 *  which for the causeway is the marsh's side. */
function beside(line: Line, x: number, z: number): number {
  let best = Infinity;
  let side = 1;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k];
    const dx = line[k + 1][0] - ax;
    const dz = line[k + 1][1] - az;
    const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
    const on = Math.min(1, Math.max(0, t));
    const ex = x - ax - dx * on;
    const ez = z - az - dz * on;
    const d = ex * ex + ez * ez;
    if (d < best) {
      best = d;
      side = ex * dz - ez * dx >= 0 ? 1 : -1;
    }
  }
  return Math.sqrt(best) * side;
}

const flatRing = (ring: Line): Array<{x: number; z: number}> =>
  ring.map(([x, z]) => ({x, z}));
const WET = MARSH.wet.map(flatRing);
const OPEN = flatRing(MARSH.open);

/** Metres outside a ring, less than nothing inside it. */
const outside = (
  ring: ReadonlyArray<{x: number; z: number}>,
  x: number,
  z: number,
): number => {
  let within = false;
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j];
    const b = ring[i];
    if (
      a.z > z !== b.z > z &&
      x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x
    ) {
      within = !within;
    }
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.min(
      1,
      Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    const ex = a.x + dx * t - x;
    const ez = a.z + dz * t - z;
    best = Math.min(best, ex * ex + ez * ez);
  }
  return within ? -Math.sqrt(best) : Math.sqrt(best);
};

/** How high the marsh is at a spot in it: under the water, or clear of it. */
function bed(x: number, z: number): number {
  const d = outside(OPEN, x, z);
  let y =
    d < 0 ? Math.max(-MARSH.deep, d * MARSH.shelve) : 0.1 + d * MARSH.rise;
  for (const [mx, mz, rx, rz] of MARSH.mud) {
    const r = Math.sqrt(((x - mx) / rx) ** 2 + ((z - mz) / rz) ** 2);
    if (r < 1.8) {
      y = Math.max(y, 0.16 - Math.max(0, r - 0.6) * 1.1);
    }
  }
  return Math.min(MARSH.high, y);
}

/** The survey has the marsh as a field, level with the road. */
export function levelMarsh(map: MapData): void {
  const g = map.ground;
  const [x0, z0, x1, z1] = MARSH.box;
  const {smoothstep} = THREE.MathUtils;
  for (let j = 0; j < g.height; j++) {
    const z = g.z0 + j * g.cell;
    if (z < z0 || z > z1) {
      continue;
    }
    for (let i = 0; i < g.width; i++) {
      const x = g.x0 + i * g.cell;
      if (x < x0 || x > x1) {
        continue;
      }
      const off = Math.min(...WET.map(ring => outside(ring, x, z)));
      const out = Math.min(
        Math.abs(beside(MARSH.road, x, z)),
        Math.abs(beside(MARSH.quay, x, z)),
      );
      // Not under the road, and easing into the fields at the sides.
      const pull =
        (1 - smoothstep(off, 0, 12)) *
        smoothstep(out, MARSH.keep[0], MARSH.keep[1]);
      if (pull > 0) {
        const n = j * g.width + i;
        g.h[n] += (Math.min(g.h[n], bed(x, z)) - g.h[n]) * pull;
      }
    }
  }
}

/** The causeway's road, to be measured along and out from. */
class Way {
  private readonly at: Array<number> = [0];
  constructor(private readonly line: Line) {
    for (let k = 1; k < line.length; k++) {
      this.at.push(
        this.at[k - 1] +
          Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]),
      );
    }
  }

  get long(): number {
    return this.at[this.at.length - 1];
  }

  /** The way it is going there, eased round its corners. */
  private going(t: number): Spot {
    const one = (s: number): Spot => {
      const k = this.piece(s);
      const [ax, az] = this.line[k];
      const [bx, bz] = this.line[k + 1];
      const len = this.at[k + 1] - this.at[k];
      return [(bx - ax) / len, (bz - az) / len];
    };
    const [a, b] = [one(t - 5), one(t + 5)];
    const len = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / len, (a[1] + b[1]) / len];
  }

  private piece(t: number): number {
    let k = 0;
    while (k + 2 < this.at.length && t > this.at[k + 1]) {
      k++;
    }
    return k;
  }

  /** So far along it and out from it to the marsh's side; and the way out. */
  spot(t: number, out: number): {x: number; z: number; ox: number; oz: number} {
    const k = this.piece(t);
    const [ax, az] = this.line[k];
    const [bx, bz] = this.line[k + 1];
    const s = (t - this.at[k]) / (this.at[k + 1] - this.at[k]);
    const [dx, dz] = this.going(t);
    return {
      x: ax + (bx - ax) * s + dz * out,
      z: az + (bz - az) * s - dx * out,
      ox: dz,
      oz: -dx,
    };
  }

  run(from: number, to: number, every: number, out: number): Array<Spot> {
    const n = Math.max(1, Math.round((to - from) / every));
    return Array.from({length: n + 1}, (_, k) => {
      const p = this.spot(from + ((to - from) * k) / n, out);
      return [p.x, p.z] as const;
    });
  }
}

/** `share` is how much of the reeds this device can draw. */
export function buildMarsh(
  map: MapData,
  streets: Streets,
  share: number,
): THREE.Group {
  const group = new THREE.Group();
  const b = new MeshBuilder();
  b.bare(0.35);
  const way = new Way(MARSH.road);
  causeway(b, group, way, streets);
  oldBank(b);
  group.add(b.tiles(townMaterial()));
  group.add(stones(map, way), ...reeds(map, share));
  return group;
}

function causeway(
  b: MeshBuilder,
  group: THREE.Group,
  way: Way,
  streets: Streets,
): void {
  const lie = streets.top;
  const {wall, path, fence, look} = MARSH;
  // From the way in to Blacks to the turn for Compass Quay.
  const [from, to] = [6, way.long - 14];

  wallAlong(
    b,
    way.run(from, to, 1.5, wall.out),
    lie,
    wall.tall,
    wall.thick,
    new Paint(wall.stone, LAYER.stacked),
    new Paint(wall.coping, LAYER.concrete),
  );

  // The path. The map's own is under it, and only half as wide.
  const tar = new Paint(path.color, LAYER.concrete);
  const kerb = new Paint(0x9a9890, LAYER.concrete);
  let last: [THREE.Vector3, THREE.Vector3] | null = null;
  for (const t of steps(from, to, 2.5)) {
    const [p, q] = [way.spot(t, path.from), way.spot(t, path.to)];
    const y = Math.max(lie(p.x, p.z), lie(q.x, q.z)) + 0.05;
    const now: [THREE.Vector3, THREE.Vector3] = [
      new THREE.Vector3(p.x, y, p.z),
      new THREE.Vector3(q.x, y, q.z),
    ];
    if (last) {
      b.quad(last[0], now[0], now[1], last[1], UP, tar);
      decks.quad(last[0], now[0], now[1], last[1]);
      const down = (v: THREE.Vector3): THREE.Vector3 =>
        v.clone().setY(v.y - 0.3);
      b.quad(
        down(last[1]),
        down(now[1]),
        now[1],
        last[1],
        {x: q.ox, y: 0, z: q.oz},
        kerb,
      );
    }
    last = now;
  }

  // The fence, which goes out round the place with the bench.
  const green = new THREE.Color(fence.color);
  // It is as high as the path all the way, whatever the verge does.
  const level = (x: number, z: number): number => {
    const [ox, oz] = [
      MARSH.road[4][1] - MARSH.road[2][1],
      MARSH.road[2][0] - MARSH.road[4][0],
    ];
    const back = (fence.out - path.to + 0.3) / Math.hypot(ox, oz);
    return Math.max(lie(x, z), lie(x - ox * back, z - oz * back));
  };
  for (const [a, c] of [
    [from + 2, look.from],
    [look.to, to],
  ]) {
    fenced(b, way.run(a, c, fence.every, fence.out), level, green, 0.9);
  }
  for (const t of [look.from, look.to]) {
    const [p, q] = [way.spot(t, fence.out), way.spot(t, look.out)];
    fenced(
      b,
      [
        [p.x, p.z],
        [(p.x + q.x) / 2, (p.z + q.z) / 2],
        [q.x, q.z],
      ],
      // Level, from the path: the ground goes away under it.
      () => lie(p.x, p.z),
      green,
      2.4,
    );
  }
  lookout(b, way, lie, green);

  for (const t of MARSH.boards) {
    const p = way.spot(t, fence.out - 0.1);
    const y = lie(p.x, p.z);
    group.add(
      placard(
        new THREE.Vector3(p.x - p.ox * 0.07, y + 1.5, p.z - p.oz * 0.07),
        {x: -p.ox, z: -p.oz},
        1.5,
        1,
        [768, 512],
        sanctuary,
      ),
    );
    b.box(p.x, y + 0.98, p.z, p.oz, -p.ox, 1.56, 0.05, 1.04, green);
  }
}

function steps(from: number, to: number, every: number): Array<number> {
  const n = Math.max(1, Math.round((to - from) / every));
  return Array.from({length: n + 1}, (_, k) => from + ((to - from) * k) / n);
}

/** Square posts and four rails, all painted dark green. */
function fenced(
  b: MeshBuilder,
  line: Line,
  lie: (x: number, z: number) => number,
  color: THREE.Color,
  deep = 0.4,
): void {
  const {tall} = MARSH.fence;
  const spots = line.map(([x, z]) => new THREE.Vector3(x, lie(x, z), z));
  spots.forEach((p, k) => {
    const q = spots[k + 1] ?? spots[k - 1];
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const [ux, uz] = [(q.x - p.x) / len, (q.z - p.z) / len];
    b.box(p.x, p.y - deep, p.z, ux, uz, 0.1, 0.1, tall + deep + 0.06, color);
    if (k + 1 === spots.length) {
      return;
    }
    const n = new THREE.Vector3(-uz, 0, ux);
    const at = (e: THREE.Vector3, side: number, y: number): THREE.Vector3 =>
      e
        .clone()
        .addScaledVector(n, side * 0.022)
        .setY(e.y + y);
    for (const y of [0.22, 0.5, 0.78, 1.06]) {
      const top = y + 0.11;
      for (const s of [-1, 1]) {
        b.quad(
          at(p, s, y),
          at(q, s, y),
          at(q, s, top),
          at(p, s, top),
          n.clone().multiplyScalar(s),
          color,
        );
      }
      b.quad(
        at(p, -1, top),
        at(q, -1, top),
        at(q, 1, top),
        at(p, 1, top),
        UP,
        color,
      );
    }
  });
}

/** A gravelled corner out over the water with a bench to watch the birds
 *  from. */
function lookout(
  b: MeshBuilder,
  way: Way,
  lie: (x: number, z: number) => number,
  green: THREE.Color,
): void {
  const {look, path, fence} = MARSH;
  const mid = (look.from + look.to) / 2;
  const back = way.spot(mid, path.to);
  const y = lie(back.x, back.z) + 0.02;
  const corner = (t: number, out: number, up = 0): THREE.Vector3 => {
    const p = way.spot(t, out);
    return new THREE.Vector3(p.x, y + up, p.z);
  };
  const gravel = new Paint(0xa39c8c, LAYER.concrete);
  const stone = new Paint(0x85817a, LAYER.stone);
  const [a, c] = [look.from - 0.2, look.to + 0.2];
  const rim = [
    corner(a, path.to - 0.2),
    corner(a, look.out),
    corner(c, look.out),
    corner(c, path.to - 0.2),
  ];
  b.quad(rim[0], rim[1], rim[2], rim[3], UP, gravel);
  decks.quad(rim[0], rim[1], rim[2], rim[3]);
  for (let k = 0; k < 3; k++) {
    const [p, q] = [rim[k], rim[k + 1]];
    const low = (v: THREE.Vector3): THREE.Vector3 =>
      v.clone().setY(-MARSH.deep - 0.3);
    const n = new THREE.Vector3(q.z - p.z, 0, p.x - q.x).normalize();
    const middle = rim[0].clone().add(rim[2]).multiplyScalar(0.5);
    if (n.dot(p.clone().sub(middle)) < 0) {
      n.negate();
    }
    b.quad(low(p), low(q), q, p, n, stone);
  }
  fenced(
    b,
    way.run(look.from, look.to, fence.every, look.out - 0.15),
    () => y,
    green,
  );
  // The bench looks out over the water, and there is a bin by it.
  const wood = new Paint(0x7d5f41, LAYER.boards);
  const iron = new THREE.Color(0x26292b);
  const p = way.spot(mid, 10.4);
  const [ux, uz] = [p.oz, -p.ox];
  seats.add({x: p.x, y: y + 0.48, z: p.z}, {x: p.ox, z: p.oz}, 1.7);
  for (const s of [-0.7, 0.7]) {
    b.box(p.x + ux * s, y, p.z + uz * s, ux, uz, 0.07, 0.42, 0.44, iron);
    b.box(
      p.x + ux * s - p.ox * 0.23,
      y,
      p.z + uz * s - p.oz * 0.23,
      ux,
      uz,
      0.07,
      0.06,
      0.86,
      iron,
    );
  }
  for (const o of [-0.13, 0.02, 0.17]) {
    b.box(
      p.x + p.ox * o,
      y + 0.44,
      p.z + p.oz * o,
      ux,
      uz,
      1.7,
      0.13,
      0.04,
      wood,
    );
  }
  for (const up of [0.58, 0.74]) {
    b.box(
      p.x - p.ox * 0.2,
      y + up,
      p.z - p.oz * 0.2,
      ux,
      uz,
      1.7,
      0.04,
      0.12,
      wood,
    );
  }
  const bin = way.spot(look.to - 2, 7.6);
  b.box(bin.x, y, bin.z, ux, uz, 0.5, 0.5, 1.05, iron);
  for (const [t, out, size] of [
    [look.from + 1.6, 11.6, 0.9],
    [look.from + 1.8, 9.3, 0.7],
    [look.to - 1.6, 12, 0.8],
  ]) {
    const s = way.spot(t, out);
    clipped(b, s.x, y - 0.1, s.z, size, 0x4c6636, false);
  }
  // The culvert, where the stream gets out under the road.
  const mouth = way.spot(look.to + 5, 11.4);
  b.box(mouth.x, -0.6, mouth.z, ux, uz, 3, 1, 1.5, stone);
}

/** The old bank down the middle of the lagoon. It is narrower than the squares
 *  the ground is drawn with, so it is a thing by itself. */
function oldBank(b: MeshBuilder): void {
  const mud = new Paint(0x6a5f49, LAYER.rock);
  const top = new Paint(0x6f7547, LAYER.foliage);
  const random = rng(71);
  const line: Array<Spot> = [];
  MARSH.bank.forEach(([x, z], k) => {
    const next = MARSH.bank[k + 1];
    if (!next) {
      line.push([x, z]);
      return;
    }
    const n = Math.round(Math.hypot(next[0] - x, next[1] - z) / 4);
    for (let s = 0; s < n; s++) {
      line.push([
        x + ((next[0] - x) * s) / n + (random() - 0.5) * 0.7,
        z + ((next[1] - z) * s) / n,
      ]);
    }
  });
  const rows = line.map(([x, z], k) => {
    const [ax, az] = line[Math.max(0, k - 1)];
    const [bx, bz] = line[Math.min(line.length - 1, k + 1)];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / len;
    const nz = -(bx - ax) / len;
    const high = 0.22 + random() * 0.22;
    const wide = 0.5 + random() * 0.45;
    return (
      [
        [-wide - 1.6, -MARSH.deep - 0.1],
        [-wide, high],
        [wide, high],
        [wide + 1.6, -MARSH.deep - 0.1],
      ] as const
    ).map(([o, y]) => new THREE.Vector3(x + nx * o, y, z + nz * o));
  });
  for (let k = 0; k + 1 < rows.length; k++) {
    const [p, q] = [rows[k], rows[k + 1]];
    for (let s = 0; s < 3; s++) {
      const n = new THREE.Vector3()
        .subVectors(q[s], p[s])
        .cross(new THREE.Vector3().subVectors(p[s + 1], p[s]))
        .normalize();
      if (n.y < 0) {
        n.negate();
      }
      b.quad(p[s], q[s], q[s + 1], p[s + 1], n, s === 1 ? top : mud);
      decks.quad(p[s], q[s], q[s + 1], p[s + 1], s === 1 ? "grass" : "hard");
    }
  }
}

/** The board on the fence: whose birds they are, and one of them. */
function sanctuary(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#8fc0dc");
  sky.addColorStop(0.62, "#dbe8e4");
  sky.addColorStop(0.63, "#7f9a86");
  sky.addColorStop(1, "#5e7d72");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Reeds, and an egret stood among them.
  ctx.strokeStyle = "#8a6d3e";
  ctx.lineWidth = 4;
  for (let k = 0; k < 26; k++) {
    const x = w * (0.02 + k * 0.012);
    ctx.beginPath();
    ctx.moveTo(x, h * 0.9);
    ctx.lineTo(x + ((k * 7) % 5) * 5 - 8, h * (0.42 + ((k * 13) % 7) * 0.035));
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(w * 0.74, h * 0.62, w * 0.09, h * 0.075, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(w * 0.8, h * 0.58);
  ctx.bezierCurveTo(w * 0.87, h * 0.5, w * 0.77, h * 0.45, w * 0.82, h * 0.36);
  ctx.stroke();
  ctx.strokeStyle = "#23262a";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(w * 0.83, h * 0.355);
  ctx.lineTo(w * 0.9, h * 0.38);
  ctx.moveTo(w * 0.73, h * 0.68);
  ctx.lineTo(w * 0.735, h * 0.88);
  ctx.moveTo(w * 0.765, h * 0.68);
  ctx.lineTo(w * 0.77, h * 0.88);
  ctx.stroke();
  ctx.fillStyle = "#1f4a35";
  ctx.fillRect(0, 0, w, h * 0.25);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = `bold ${h * 0.115}px Georgia, serif`;
  ctx.fillText("Bird Sanctuary at the Marsh", w / 2, h * 0.165, w * 0.94);
  ctx.fillStyle = "#1f4a35";
  ctx.fillRect(0, h * 0.9, w, h * 0.1);
  ctx.fillStyle = "#ffffff";
  ctx.font = `${h * 0.062}px Georgia, serif`;
  ctx.fillText("Kinsale Tidy Towns", w / 2, h * 0.97);
}

/** Loose stone all down the side of the causeway. */
function stones(map: MapData, way: Way): THREE.InstancedMesh {
  const S = MARSH.stones;
  const random = rng(1847);
  const {look} = MARSH;
  const spots: Array<THREE.Matrix4> = [];
  const turn = new THREE.Quaternion();
  const tilt = new THREE.Euler();
  for (let t = 8; t < way.long - 14; t += S.every) {
    for (let out = S.from + random() * 0.5; out < S.to; out += 0.55) {
      const p = way.spot(t + (random() - 0.5) * 0.5, out + random() * 0.3);
      const y = heightAt(map.ground, p.x, p.z);
      // Below the water nobody would see them.
      if (y < -0.45 || (t > look.from - 0.5 && t < look.to + 0.5)) {
        continue;
      }
      const size = 0.24 + random() * 0.3;
      tilt.set(random() * 3, random() * 6, random() * 3);
      spots.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(p.x, y + size * 0.12, p.z),
          turn.setFromEuler(tilt),
          new THREE.Vector3(size * 1.3, size * 0.75, size),
        ),
      );
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.72, 0),
    dress(new THREE.MeshStandardMaterial({roughness: 0.95, flatShading: true})),
    spots.length,
  );
  const color = new THREE.Color();
  spots.forEach((m, k) => {
    mesh.setMatrixAt(k, m);
    mesh.setColorAt(k, color.set(S.color).multiplyScalar(0.7 + random() * 0.5));
  });
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  // Five thousand of them, and none is as big as this.
  mesh.userData.each = 0.7;
  return mesh;
}

/** One clump of reeds a metre tall: blades that lean out, and a few with a
 *  feathery head. */
function clump(): THREE.BufferGeometry {
  const random = rng(33);
  const at: Array<number> = [];
  const up: Array<number> = [];
  const shade: Array<number> = [];
  const tri = (...p: Array<readonly [number, number, number, number]>) => {
    for (const [x, y, z, s] of p) {
      at.push(x, y, z);
      // Lit as the ground is, or half of every clump would be black.
      up.push(x * 0.4, 1, z * 0.4);
      shade.push(s, s, s);
    }
  };
  for (let k = 0; k < MARSH.reeds.blades; k++) {
    const a = random() * Math.PI * 2;
    const r = random() * 0.55;
    const lean = 0.08 + random() * 0.3;
    const tall = 0.65 + random() * 0.4;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const face = random() * Math.PI;
    const [wx, wz] = [Math.cos(face) * 0.05, Math.sin(face) * 0.05];
    const [tx, tz] = [x + Math.cos(a) * lean, z + Math.sin(a) * lean];
    tri(
      [x - wx, 0, z - wz, 0.5],
      [x + wx, 0, z + wz, 0.5],
      [tx, tall, tz, 1.1],
    );
    if (k % 3 === 0) {
      const [hx, hz] = [wx * 1.3, wz * 1.3];
      tri(
        [tx - hx, tall - 0.12, tz - hz, 1.35],
        [tx + hx, tall - 0.12, tz + hz, 1.35],
        [tx, tall + 0.14, tz, 1.5],
      );
    }
  }
  const g = new THREE.BufferGeometry();
  const set = (name: string, data: Array<number>): void => {
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), 3));
  };
  set("position", at);
  set("normal", up);
  set("color", shade);
  return g;
}

/** The reeds, in squares, so that only those in the picture are drawn. */
function reeds(map: MapData, share: number): Array<THREE.Object3D> {
  const R = MARSH.reeds;
  const random = rng(505);
  const [x0, z0, x1, z1] = MARSH.box;
  const squares = new Map<string, Array<[THREE.Matrix4, THREE.Color]>>();
  const tries = ((x1 - x0) * (z1 - z0) * Math.min(1, share)) / R.area;
  const turn = new THREE.Quaternion();
  const size = 90;
  // Thinner on the ground they are bigger, to cover as much of it.
  const spread = 1.3 / Math.sqrt(Math.max(0.3, Math.min(1, share)));
  for (let n = 0; n < tries; n++) {
    const x = x0 + random() * (x1 - x0);
    const z = z0 + random() * (z1 - z0);
    if (!WET.some(ring => outside(ring, x, z) < 1.5)) {
      continue;
    }
    const y = heightAt(map.ground, x, z);
    const patchy = Math.sin(x * 0.13) + Math.sin(z * 0.11 + x * 0.05);
    const out = Math.min(
      Math.abs(beside(MARSH.road, x, z)),
      Math.abs(beside(MARSH.quay, x, z)),
    );
    // Up the edges of the water and not in it, nor on bare mud.
    if (
      y < 0.02 ||
      out < 11 ||
      outside(OPEN, x, z) < -1 ||
      patchy + random() < -0.6
    ) {
      continue;
    }
    const tall =
      (R.tall[0] + (R.tall[1] - R.tall[0]) * random()) * (0.85 + patchy * 0.12);
    const color = vary(
      new THREE.Color(
        R.colors[
          Math.min(
            R.colors.length - 1,
            Math.floor((patchy + 2) * 0.7 + random() * 1.4),
          )
        ],
      ),
      random,
      0.14,
    );
    const key = `${Math.floor(x / size)},${Math.floor(z / size)}`;
    const square = squares.get(key) ?? [];
    squares.set(key, square);
    square.push([
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y - 0.06, z),
        turn.setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          random() * Math.PI * 2,
        ),
        new THREE.Vector3(spread, tall, spread),
      ),
      color,
    ]);
  }
  const g = clump();
  const material = dress(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
  );
  return [...squares.values()].map(all => {
    const mesh = new THREE.InstancedMesh(g, material, all.length);
    const middle = new THREE.Vector3();
    all.forEach(([m]) =>
      middle.add(new THREE.Vector3().setFromMatrixPosition(m)),
    );
    middle.divideScalar(all.length);
    all.forEach(([m, color], k) => {
      m.elements[12] -= middle.x;
      m.elements[13] -= middle.y;
      m.elements[14] -= middle.z;
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, color);
    });
    mesh.computeBoundingSphere();
    const lod = new THREE.LOD();
    lod.position.copy(middle);
    lod.addLevel(mesh, 0);
    lod.addLevel(new THREE.Object3D(), R.seen);
    return lod;
  });
}

/** The birds of the marsh: egrets and herons stood in the shallows, and
 *  godwits feeding along the mud. They are the gulls' cousins, and go up when
 *  somebody comes too near and settle again somewhere else in it. */
export class MarshBirds {
  readonly group = new THREE.Group();
  private readonly flocks: Array<Gulls>;

  constructor(map: MapData) {
    const {birds, box} = MARSH;
    /** The edge of the water, between so deep and so high out of it. */
    const edge =
      (low: number, high: number) =>
      (x: number, z: number): number | null => {
        if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) {
          return null;
        }
        const y = heightAt(map.ground, x, z);
        return y > low && y < high && outside(OPEN, x, z) < 4 ? y : null;
      };
    const ways = (b: {
      groups: number;
      each: number;
      span: number;
      shy: number;
      speed: number;
      beat: number;
    }) => ({...GULLS, ...b, near: 24, far: 190, lost: 330, along: 0});
    this.flocks = [
      new Gulls(edge(-0.24, 0.1), ways(birds.egret), EGRET),
      new Gulls(edge(-0.35, 0.1), ways(birds.heron), HERON),
      new Gulls(edge(-0.1, 0.18), ways(birds.godwit), GODWIT),
    ];
    this.group.add(...this.flocks.map(f => f.mesh));
    this.group.visible = false;
  }

  scare(at: THREE.Vector3, reach: number): void {
    if (this.group.visible) {
      this.flocks.forEach(f => f.scare(at, reach));
    }
  }

  update(
    doing: Doing,
    eyes: THREE.Vector3,
    touched: boolean,
    dt: number,
  ): void {
    const {middle, within} = MARSH.birds;
    const [dx, dz] = [eyes.x - middle[0], eyes.z - middle[1]];
    this.group.visible = dx * dx + dz * dz < within * within;
    if (this.group.visible) {
      this.flocks.forEach(f => f.update(doing, eyes, touched, dt));
    }
  }
}
