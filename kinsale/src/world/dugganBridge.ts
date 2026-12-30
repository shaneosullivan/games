import * as THREE from "three";
import {DUGGAN, ROADS} from "../config";
import {MeshBuilder, Paint, UP} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {MapData, NO_NAME, heightAt} from "./mapData";
import {placard} from "./signs";
import {solids} from "./solids";
import {stems} from "./stems";
import {pipe} from "./steps";
import {type Streets, maskCell} from "./streets";
import {drum, sweep} from "./trimmings";

// The Archdeacon Duggan Bridge, over the Bandon on the way to the Dock: a
// nearly level road on shallow arched beams, a footpath each side of it behind
// cream railings, and piers standing on round-nosed footings in the river.
//
// Everything on it is placed by how far along it is, metres from the town end,
// and how far out from the middle: + is upstream, - is the harbour side.

/** Whether one of the map's roads is part of it. The map has each of its
 *  footpaths down as a bridge of its own. */
export function isDuggan(map: MapData, i: number): boolean {
  const {roads} = map;
  if ((roads.meta.flags[i] & 1) !== 1) {
    return false;
  }
  const name = roads.meta.name[i];
  if (name !== NO_NAME && map.names[name] === DUGGAN.name) {
    return true;
  }
  const [x0, z0, x1, z1] = DUGGAN.within;
  const x = roads.coords[roads.starts[i] * 2];
  const z = roads.coords[roads.starts[i] * 2 + 1];
  return x > x0 && x < x1 && z > z0 && z < z1;
}

interface Station {
  d: number;
  x: number;
  z: number;
  y: number;
  /** One metre out, upstream. */
  nx: number;
  nz: number;
}

/** The middle of it, with the map's corners taken off, and its heights. */
function survey(map: MapData, streets: Streets): Array<Station> {
  const {roads, ground} = map;
  let line: Array<[number, number]> = [];
  for (let i = 0; i < roads.count && line.length === 0; i++) {
    const name = roads.meta.name[i];
    if (isDuggan(map, i) && name !== NO_NAME) {
      for (let k = 0; k < roads.counts[i]; k++) {
        const at = (roads.starts[i] + k) * 2;
        line.push([roads.coords[at], roads.coords[at + 1]]);
      }
    }
  }
  if (line.length < 2) {
    return [];
  }
  for (let again = 0; again < 3; again++) {
    const cut: Array<[number, number]> = [line[0]];
    for (let k = 0; k + 1 < line.length; k++) {
      const [p, q] = [line[k], line[k + 1]];
      for (const t of [0.25, 0.75]) {
        cut.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    cut.push(line[line.length - 1]);
    line = cut;
  }
  const runs = [0];
  for (let k = 1; k < line.length; k++) {
    const dx = line[k][0] - line[k - 1][0];
    const dz = line[k][1] - line[k - 1][1];
    runs.push(runs[k - 1] + Math.sqrt(dx * dx + dz * dz));
  }
  const long = runs[runs.length - 1];
  const n = Math.round(long / DUGGAN.step);
  const out: Array<Station> = [];
  let k = 0;
  for (let s = 0; s <= n; s++) {
    const d = (long * s) / n;
    while (k + 2 < runs.length && runs[k + 1] < d) {
      k++;
    }
    const t = (d - runs[k]) / (runs[k + 1] - runs[k]);
    out.push({
      d,
      x: line[k][0] + (line[k + 1][0] - line[k][0]) * t,
      z: line[k][1] + (line[k + 1][1] - line[k][1]) * t,
      y: 0,
      nx: 0,
      nz: 0,
    });
  }
  out.forEach((s, i) => {
    const a = out[Math.max(0, i - 1)];
    const c = out[Math.min(n, i + 1)];
    const len = Math.hypot(c.x - a.x, c.z - a.z) || 1;
    s.nx = -(c.z - a.z) / len;
    s.nz = (c.x - a.x) / len;
  });
  // From the road at one end to the road at the other, and hardly a rise
  // between; but over whatever ground it still has under it at each end.
  const [y0, y1] = [out[0], out[n]].map(s => streets.top(s.x, s.z) + 0.02);
  for (const s of out) {
    const t = s.d / long;
    s.y = y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * DUGGAN.rise;
    // Not right at the ends, where it has to meet the road.
    const free = Math.min(1, Math.min(s.d, long - s.d) / 6);
    for (const o of [-DUGGAN.edge, 0, DUGGAN.edge]) {
      const under = heightAt(ground, s.x + s.nx * o, s.z + s.nz * o) + 0.06;
      s.y += Math.max(0, under - s.y) * free;
    }
  }
  for (let again = 0; again < ROADS.easePasses; again++) {
    const ys = out.map(s => s.y);
    for (let i = 1; i < n; i++) {
      out[i].y = Math.max(ys[i], (ys[i - 1] + ys[i] + ys[i + 1]) / 3);
    }
  }
  return out;
}

/** Cuts the ground away under each end of it, as it is under a road, and keeps
 *  the grass off. Before the ground is built, which reads the same picture. */
export function clearDuggan(map: MapData, streets: Streets): void {
  const {ground} = map;
  const {width} = streets.mask.image;
  // For the ground, and for the blades of grass on it.
  const pictures = [streets.mask, streets.mown];
  const all = pictures.map(p => p.image.data as unknown as Uint8Array);
  const line = survey(map, streets);
  const s = maskCell();
  const reach = Math.ceil((DUGGAN.edge + 4) / s);
  for (const p of line) {
    if (p.d > DUGGAN.abutments[0] && p.d < DUGGAN.abutments[1]) {
      continue;
    }
    const ci = Math.round((p.x - ground.x0) / s);
    const cj = Math.round((p.z - ground.z0) / s);
    for (let j = cj - reach; j <= cj + reach; j++) {
      for (let i = ci - reach; i <= ci + reach; i++) {
        const dx = ground.x0 + i * s - p.x;
        const dz = ground.z0 + j * s - p.z;
        // Only what is straight out from here, or it would run past the end.
        const ahead = dx * p.nz - dz * p.nx;
        const first = p === line[0];
        const last = p === line[line.length - 1];
        if (
          ahead < (first ? 0.4 : -DUGGAN.step) ||
          ahead > (last ? -0.4 : DUGGAN.step)
        ) {
          continue;
        }
        const out = Math.abs(dx * p.nx + dz * p.nz) - DUGGAN.edge + 0.15;
        const far = THREE.MathUtils.clamp((out + 2) / 6, 0, 1) * 255;
        const n = j * width + i;
        for (const data of all) {
          data[n] = Math.min(data[n], Math.round(far));
        }
      }
    }
  }
  for (const picture of pictures) {
    picture.needsUpdate = true;
  }
}

export interface DugganBridge {
  group: THREE.Group;
  /** Bars and joints, too small to be seen from far off. */
  fine: THREE.Group;
}

export function buildDugganBridge(
  map: MapData,
  streets: Streets,
): DugganBridge {
  const D = DUGGAN;
  const line = survey(map, streets);
  const b = new MeshBuilder({cell: 200});
  const fine = new MeshBuilder({cell: 120, roofs: false, low: false});
  b.bare(0.4);
  fine.bare(0.2);
  const group = new THREE.Group();
  if (line.length === 0) {
    return {group, fine: fine.tiles(townMaterial())};
  }
  const long = line[line.length - 1].d;

  /** A spot on it, `up` metres over the middle of the road. */
  const at = (d: number, out: number, up = 0): THREE.Vector3 => {
    const f = THREE.MathUtils.clamp(
      (d / long) * (line.length - 1),
      0,
      line.length - 1.0001,
    );
    const k = Math.floor(f);
    const [p, q, t] = [line[k], line[k + 1], f - k];
    const mix = (a: number, c: number): number => a + (c - a) * t;
    return new THREE.Vector3(
      mix(p.x + p.nx * out, q.x + q.nx * out),
      mix(p.y, q.y) + up,
      mix(p.z + p.nz * out, q.z + q.nz * out),
    );
  };
  const outward = (d: number, sign: number): THREE.Vector3 =>
    at(d, sign).sub(at(d, 0)).setY(0).normalize();
  const along = (d: number): THREE.Vector3 => {
    const n = outward(d, 1);
    return new THREE.Vector3(n.z, 0, -n.x);
  };

  const tarmac = new Paint(D.colors.road, LAYER.tarmac);
  const slab = new Paint(D.colors.path, LAYER.concrete);
  const kerb = new Paint(D.colors.kerb, LAYER.concrete);
  const upstand = new Paint(D.colors.upstand, LAYER.concrete);
  const beam = new Paint(D.colors.beam, LAYER.concrete);
  const pier = new Paint(D.colors.pier, LAYER.concrete);
  const wet = new Paint(D.colors.wet, LAYER.concrete);
  const dark = new Paint(D.colors.under, LAYER.concrete);
  const cream = new THREE.Color(D.colors.rail);
  const steel = new THREE.Color(D.colors.steel);
  const white = new THREE.Color(0xe9e6da);
  const yellow = new THREE.Color(D.colors.yellow);
  const joint = new THREE.Color(0x4b463f);

  /** How far the beams hang below the road: deep over a pier, and shallow
   *  half way to the next. */
  const holds = [D.abutments[0], ...D.piers, D.abutments[1]];
  const depth = (d: number): number => {
    for (let k = 0; k + 1 < holds.length; k++) {
      if (d >= holds[k] && d <= holds[k + 1]) {
        const u = ((d - holds[k]) / (holds[k + 1] - holds[k])) * 2 - 1;
        return D.shallow + (D.deep - D.shallow) * u * u;
      }
    }
    return D.deep;
  };

  const down = {x: 0, y: -1, z: 0};
  const {road, path, edge, high} = D;
  for (let k = 0; k + 1 < line.length; k++) {
    const [d0, d1] = [line[k].d, line[k + 1].d];
    /** A strip of it, from one spot across to another. */
    const strip = (
      o0: number,
      u0: number,
      o1: number,
      u1: number,
      n: THREE.Vector3Like,
      color: THREE.Color,
    ): void => {
      b.quad(
        at(d0, o0, u0),
        at(d1, o0, u0),
        at(d1, o1, u1),
        at(d0, o1, u1),
        n,
        color,
      );
    };
    // The path comes down to the road at each end, to be walked on to.
    const step = (d: number): number =>
      high * THREE.MathUtils.clamp(Math.min(d, long - d) / 1.8, 0.1, 1);
    for (const s of [1, -1]) {
      const n = outward(d0, s);
      const inward = n.clone().negate();
      strip(0, D.crown, s * road, 0, UP, tarmac);
      const lay = (o0: number, o1: number, color: THREE.Color): void => {
        const four = [
          at(d0, s * o0, step(d0)),
          at(d1, s * o0, step(d1)),
          at(d1, s * o1, step(d1)),
          at(d0, s * o1, step(d0)),
        ] as const;
        b.quad(...four, UP, color);
        decks.quad(...four);
      };
      strip(s * road, -0.05, s * road, high, inward, kerb);
      lay(road, road + D.kerb, kerb);
      lay(road + D.kerb, path, slab);
      const top = high + D.upstand;
      strip(s * path, 0, s * path, top, inward, upstand);
      strip(s * path, top, s * edge, top, UP, upstand);
      strip(s * edge, -D.slab, s * edge, top, n, beam);
      strip(s * edge, -D.slab, s * D.beams[0], -D.slab, down, dark);
    }
    decks.quad(at(d0, -road), at(d1, -road), at(d1, road), at(d0, road));

    if (d1 < D.abutments[0] || d0 > D.abutments[1]) {
      continue;
    }
    strip(-D.beams[0], -D.slab, D.beams[0], -D.slab, down, dark);
    const [y0, y1] = [-depth(d0), -depth(d1)];
    for (const o of D.beams.flatMap(o => [o, -o])) {
      for (const s of [1, -1]) {
        const side = o + (s * D.beam) / 2;
        const outer = Math.abs(o) === D.beams[0] && o * s > 0;
        b.quad(
          at(d0, side, y0),
          at(d1, side, y1),
          at(d1, side, -D.slab),
          at(d0, side, -D.slab),
          outward(d0, s),
          outer ? beam : dark,
        );
      }
      const half = D.beam / 2;
      b.quad(
        at(d0, o - half, y0),
        at(d1, o - half, y1),
        at(d1, o + half, y1),
        at(d0, o + half, y0),
        down,
        dark,
      );
    }
  }

  // Nobody walks off the side of it, or comes up through it from below.
  const {high: over, low: below, thick} = ROADS.bridgeStop;
  const flat = (v: THREE.Vector3): {x: number; z: number} => ({
    x: v.x,
    z: v.z,
  });
  const block = (
    d0: number,
    d1: number,
    o0: number,
    o1: number,
    top: number,
    deep: number,
  ): void => {
    solids.add(
      [at(d0, o0), at(d1, o0), at(d1, o1), at(d0, o1)].map(flat),
      top,
      deep,
    );
  };
  for (let d = 0; d < long - 0.5; d += D.stops) {
    const e = Math.min(long, d + D.stops);
    const y = Math.max(at(d, 0).y, at(e, 0).y);
    for (const s of [1, -1]) {
      block(d, e, s * path, s * (path + thick), y + over, over + below);
    }
    if (d > D.abutments[0] && e < D.abutments[1]) {
      block(d, e, -D.beams[0], D.beams[0], y - D.slab, D.shallow - D.slab);
    }
  }

  // The piers, and a wall of concrete at each bank for the ends to sit on.
  for (const d of D.piers) {
    const n = outward(d, 1);
    const mid = at(d, 0);
    const top = mid.y - D.deep;
    const {foot} = D;
    b.box(
      mid.x,
      foot.top - 0.1,
      mid.z,
      n.x,
      n.z,
      D.pier[0],
      D.pier[1],
      top - foot.top + 0.12,
      pier,
    );
    const a = along(d);
    const rim = (y: number, grow: number): Array<THREE.Vector3> => {
      const spots: Array<THREE.Vector3> = [];
      for (let k = 0; k < foot.sides; k++) {
        const turn = (k / foot.sides) * Math.PI * 2;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const r = foot.half + grow;
        const out = Math.sign(c) * (foot.long - foot.half) + c * r;
        spots.push(
          new THREE.Vector3(
            mid.x + n.x * out + a.x * s * r,
            y,
            mid.z + n.z * out + a.z * s * r,
          ),
        );
      }
      return spots;
    };
    const leans = rim(0, 0).map((_, k) => {
      const turn = (k / foot.sides) * Math.PI * 2;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      return {x: n.x * c + a.x * s, y: 0, z: n.z * c + a.z * s};
    });
    b.band(rim(foot.bottom, 0.1), rim(foot.tide, 0.05), leans, wet);
    b.band(rim(foot.tide, 0.05), rim(foot.top, 0), leans, pier);
    const crown = rim(foot.top, 0);
    b.lid(crown, pier);
    for (let k = 1; k + 1 < crown.length; k++) {
      decks.tri(crown[0], crown[k], crown[k + 1]);
    }
    solids.add(crown.map(flat), foot.top);
    const [w, t] = [D.pier[0] / 2, D.pier[1] / 2];
    solids.add(
      [at(d - t, -w), at(d + t, -w), at(d + t, w), at(d - t, w)].map(flat),
      top,
    );
  }
  for (const d of D.abutments) {
    const n = outward(d, 1);
    const mid = at(d, 0);
    b.box(
      mid.x,
      -5,
      mid.z,
      n.x,
      n.z,
      edge * 2 - 0.3,
      2.4,
      mid.y - D.slab + 5,
      pier,
    );
    solids.add(
      [
        at(d - 1.2, -edge),
        at(d + 1.2, -edge),
        at(d + 1.2, edge),
        at(d - 1.2, edge),
      ].map(flat),
      mid.y - D.slab,
    );
  }

  // The railings: a post, and bars between it and the next.
  const R = D.railing;
  const foot = high + D.upstand;
  const rail = (path + edge) / 2;
  const bays = Math.round(long / R.bay);
  for (const s of [1, -1]) {
    for (let k = 0; k < bays; k++) {
      const [d0, d1] = [(long * k) / bays, (long * (k + 1)) / bays];
      const a = along(d0);
      for (const d of k + 1 === bays ? [d0, d1] : [d0]) {
        const p = at(d, s * rail, foot - 0.02);
        b.box(p.x, p.y, p.z, a.x, a.z, R.post, R.post, R.tall, cream);
      }
      const [p, q] = [d0, d1].map(d => at(d, s * rail, foot));
      const out = outward(d0, s);
      const flatBar = (y: number, w: number, t: number): void =>
        sweep(
          b,
          {x: p.x, y: p.y + y, z: p.z},
          {x: q.x, y: q.y + y, z: q.z},
          out,
          UP,
          [
            [-w / 2, 0],
            [-w / 2, t],
            [w / 2, t],
            [w / 2, 0],
            [-w / 2, 0],
          ],
          cream,
        );
      flatBar(R.tall - 0.03, 0.1, 0.05);
      // The plaque fills one bay, and has no bars in front of it.
      if (s === -1 && k === D.plaque.bay) {
        continue;
      }
      flatBar(R.low, 0.045, 0.035);
      const bars = Math.round((d1 - d0) / R.every);
      for (let i = 1; i < bars; i++) {
        const g = p.clone().lerp(q, i / bars);
        const up = (y: number): THREE.Vector3 => g.clone().setY(g.y + y);
        pipe(fine, up(R.low), up(R.tall), R.bar / 2, cream);
      }
    }
  }

  // The plaque, set in the railing where the bridge starts.
  {
    const P = D.plaque;
    const d = (long * (P.bay + 0.5)) / bays;
    const n = outward(d, 1);
    const a = along(d);
    const p = at(d, -rail, foot);
    b.box(
      p.x,
      p.y - 0.02,
      p.z,
      a.x,
      a.z,
      P.wide,
      0.12,
      R.tall - 0.02,
      new Paint(0x5b5a57, LAYER.concrete),
    );
    group.add(
      placard(
        p
          .clone()
          .add(
            new THREE.Vector3(
              n.x * 0.07,
              R.tall - P.tall / 2 - 0.08,
              n.z * 0.07,
            ),
          ),
        n,
        P.wide - 0.08,
        P.tall,
        [768, Math.round((768 * P.tall) / (P.wide - 0.08))],
        (ctx, w, h) => {
          ctx.fillStyle = "#6a6966";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "#8a8984";
          ctx.lineWidth = 10;
          ctx.strokeRect(12, 12, w - 24, h - 24);
          ctx.textAlign = "center";
          const step = h / (P.lines.length + 1);
          P.lines.forEach(([text, size], k) => {
            const px = step * size;
            ctx.font = `bold ${px}px Georgia, serif`;
            const most = w - 70;
            const y = step * (k + 1.15);
            // Raised letters: the light on one side, the shade on the other.
            ctx.fillStyle = "#2f2e2c";
            ctx.fillText(text, w / 2 + 2, y + 2, most);
            ctx.fillStyle = "#b4b2aa";
            ctx.fillText(text, w / 2, y, most);
          });
        },
        {roughness: 0.85},
      ),
    );
  }

  // The crash barrier, along the inside of the path's outer edge.
  for (const {side, from, to} of D.barriers) {
    const o = side * (path - 0.3);
    const every = 2;
    for (let d = from; d < to; d += every) {
      const [p, q] = [at(d, o, high + 0.62), at(d + every, o, high + 0.62)];
      const post = at(d, o + side * 0.06, high);
      const a = along(d);
      b.box(post.x, post.y - 0.05, post.z, a.x, a.z, 0.1, 0.06, 0.78, steel);
      const inward = outward(d, -side);
      for (const face of [inward, inward.clone().negate()]) {
        // Folded to a W, and seen from its back as well.
        const s = face === inward ? 1 : -1;
        sweep(
          b,
          p,
          q,
          face,
          UP,
          [
            [0, -0.155],
            [0.07 * s, -0.1],
            [0.07 * s, -0.05],
            [0, 0],
            [0.07 * s, 0.05],
            [0.07 * s, 0.1],
            [0, 0.155],
          ],
          steel,
        );
      }
    }
  }

  // Street lamps, leaning in over the road.
  const L = D.lamps;
  for (const [side, spots] of [
    [1, L.upstream],
    [-1, L.harbour],
  ] as const) {
    for (const d of spots) {
      const p = at(d, side * (path - 0.12), high - 0.03);
      const n = outward(d, -side);
      stems.add(p.x, p.z, 0.1, p.y + L.tall);
      drum(b, p.x, p.y, p.z, 0.1, 0.1, 1, 8, steel);
      drum(b, p.x, p.y + 1, p.z, 0.075, 0.05, L.tall - 1, 8, steel, null);
      const top = p.clone().setY(p.y + L.tall - 0.03);
      const end = top
        .clone()
        .addScaledVector(n, L.arm)
        .setY(top.y + 0.35);
      pipe(b, top, end, 0.035, steel);
      const head = end.clone().addScaledVector(n, 0.25);
      b.box(head.x, head.y - 0.07, head.z, n.x, n.z, 0.7, 0.26, 0.14, steel);
      b.box(head.x, head.y - 0.11, head.z, n.x, n.z, 0.5, 0.2, 0.05, white);
    }
  }

  // Plastic posts on the kerb at the town end, with bright bands on them.
  for (const [side, spots] of D.bollards) {
    for (const d of spots) {
      const p = at(d, side * (road + 0.32), high - 0.01);
      stems.add(p.x, p.z, 0.06);
      const black = new THREE.Color(0x1d1e20);
      drum(b, p.x, p.y, p.z, 0.05, 0.045, 1, 8, black);
      for (const y of [0.66, 0.8]) {
        drum(b, p.x, p.y + y, p.z, 0.05, 0.05, 0.07, 8, white, null);
      }
    }
  }

  // What is painted on the road, and the joints in it and in the paths.
  const mark = (
    into: MeshBuilder,
    d0: number,
    d1: number,
    o0: number,
    o1: number,
    up: number,
    color: THREE.Color,
  ): void => {
    // The road falls away a little to each side.
    const lie = (o: number): number =>
      Math.abs(o) < road ? D.crown * (1 - Math.abs(o) / road) + up : high + up;
    const steps = Math.max(1, Math.ceil((d1 - d0) / D.step));
    for (let k = 0; k < steps; k++) {
      const [e0, e1] = [k, k + 1].map(i => d0 + ((d1 - d0) * i) / steps);
      into.quad(
        at(e0, o0, lie(o0)),
        at(e1, o0, lie(o0)),
        at(e1, o1, lie(o1)),
        at(e0, o1, lie(o1)),
        UP,
        color,
      );
    }
  };
  for (let d = 4; d + ROADS.dash < long - 3; d += ROADS.dash + ROADS.gap) {
    const half = ROADS.lineWidth / 2;
    mark(b, d, d + ROADS.dash, -half, half, 0.03, white);
  }
  for (const s of [1, -1]) {
    for (const o of D.yellow.out) {
      mark(b, 0.5, D.yellow.to, s * o, s * (o + 0.09), 0.025, yellow);
    }
    for (let d = D.joint; d < long - 1; d += D.joint) {
      mark(fine, d, d + 0.035, s * (road + 0.01), s * path, 0.008, joint);
    }
  }
  for (const d of holds) {
    mark(b, d - 0.09, d + 0.09, -road, 0, 0.02, joint);
    mark(b, d - 0.09, d + 0.09, 0, road, 0.02, joint);
  }

  group.add(b.tiles(townMaterial()));
  return {group, fine: fine.tiles(townMaterial())};
}
