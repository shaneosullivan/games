import * as THREE from "three";
import {TOURIST} from "../config";
import {MeshBuilder, Paint, rng, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Face, Frame, bar, glaze} from "./frame";
import {placard} from "./signs";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The tourist office on Emmet Place, off Street View: a square tent of a roof
// with a green lantern and a sailing boat on top of it, and a gable in the
// middle of each side. The slope of each gable carries on down past the eaves
// as a white timber to the foot of the corner, with the walls set back behind.
// `d` is from Pier Road back towards Cronin's.

type V = THREE.Vector3;
type Way = "front" | "back" | "left" | "right";

export function buildTouristOffice(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const T = TOURIST;
  const b = new MeshBuilder();
  b.bare(0.3);
  const lie = streets.top;
  const f = new Frame(b, T.middle, T.into, 0);
  // Its floor is level with the highest of the pavement in front of it.
  const door = f.at(0, -T.half[1], 0);
  const foot = Math.max(lie(...T.middle), lie(door.x, door.z)) + 0.12;
  const g = new Frame(b, T.middle, T.into, foot);
  const [W, D] = T.half;
  const random = rng(31);

  const white = new THREE.Color(0xf1f1ec);
  const green = new THREE.Color(T.green);
  const slate = new Paint(T.slate, LAYER.slate);
  const stone = new Paint(T.stone, LAYER.slate);
  const black = new THREE.Color(0x202326);

  // The walls, and the step they stand on.
  const wi = W - T.inset;
  const di = D - T.inset;
  g.box(0, 0, -1.4, W * 2, D * 2, 1.4, new Paint(0x9a978e, LAYER.concrete));
  const signs: Array<SignSpot> = [];
  const group = new THREE.Group();

  // The big roof, cut into courses so that no two are quite alike.
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const over = 0.18;
  const roofAt = (k: number, t: number): V => {
    const [s, r] = corners[k % 4];
    const m = 1 - t;
    return g.at(
      s * (W + over) * m,
      r * (D + over) * m,
      T.eave + (T.apex - T.eave) * t,
    );
  };
  const outs = [g.front, g.right, g.back, g.left];
  outs.forEach((out, k) => {
    const up = out
      .clone()
      .multiplyScalar(T.apex - T.eave)
      .setY(W);
    const rows = 10;
    for (let r = 0; r < rows; r++) {
      b.quad(
        roofAt(k, r / rows),
        roofAt(k + 1, r / rows),
        roofAt(k + 1, Math.min(0.985, (r + 1) / rows)),
        roofAt(k, Math.min(0.985, (r + 1) / rows)),
        up,
        vary(slate, random, 0.07),
      );
    }
    pipe(b, roofAt(k, 0), roofAt(k, 0.97), 0.06, slate);
    // The gutter, which stops either side of the gable.
    const from = roofAt(k, 0);
    const to = roofAt(k + 1, 0);
    const half = k % 2 ? D : W;
    const gap = (0.5 * (1 - T.eave / T.gable) * half * 2.12) / (half + over);
    pipe(b, from, from.clone().lerp(to, 0.5 - gap / 2), 0.08, black);
    pipe(b, to, to.clone().lerp(from, 0.5 - gap / 2), 0.08, black);
  });
  b.quad(
    ...([0, 1, 2, 3].map(k => {
      const p = roofAt(k, 0);
      return p.setY(p.y - 0.05);
    }) as [V, V, V, V]),
    {x: 0, y: -1, z: 0},
    new THREE.Color(0x4a4a48),
  );

  const ways: ReadonlyArray<readonly [Way, number, number, number]> = [
    ["front", -D, W, D],
    ["right", W, D, W],
    ["back", D, W, D],
    ["left", -W, D, W],
  ];
  for (const [way, where, half, deep] of ways) {
    const plane = g.face(way, where);
    const wall = g.face(way, where - Math.sign(where) * T.inset);
    const wide = half - T.inset;
    bar(b, wall, -wide, 0, wide, T.eave, 0, stone);
    side(b, way, plane, wall);

    // Its gable. The slope is the one that runs from its top to the foot of
    // the corner, so it meets the eaves part of the way along.
    const slope = T.gable / half;
    const at = half - T.eave / slope;
    // Back to where the big roof is as high as it is.
    const back = (y: number): number =>
      ((y - T.eave) / (T.apex - T.eave)) * deep;
    const ridge = plane.at(0, T.gable, 0);
    const into = plane.at(0, T.gable, -back(T.gable));
    for (const s of [-1, 1]) {
      const edge = plane.at(s * (at + 0.1), T.eave - 0.05, 0);
      const n = plane
        .at(s, 0, 0)
        .sub(plane.at(0, 0, 0))
        .multiplyScalar(slope)
        .setY(1);
      b.tri(edge, ridge, into, n, vary(slate, random, 0.05));
      // The white timbers: one long one each side, foot to top.
      const foot = plane.at(s * (half - 0.05), -0.02, 0.06);
      beam(b, foot, plane.at(0, T.gable + 0.06, 0.06), plane.out, white);
    }
    // Stone at the bottom of the gable, and dark glass above.
    const cut = T.eave + 0.55;
    const inner = (y: number): number => (T.gable - y) / slope;
    b.quad(
      plane.at(-inner(T.eave), T.eave, -0.05),
      plane.at(inner(T.eave), T.eave, -0.05),
      plane.at(inner(cut), cut, -0.05),
      plane.at(-inner(cut), cut, -0.05),
      plane.out,
      stone,
    );
    b.tri(
      plane.at(-inner(cut), cut, -0.05),
      plane.at(inner(cut), cut, -0.05),
      plane.at(0, T.gable, -0.05),
      plane.out,
      new THREE.Color(0x1b2523),
    );
    bar(b, plane, -inner(cut), cut - 0.05, inner(cut), cut + 0.07, 0, green);
    for (const s of [-1, 1]) {
      beam(
        b,
        plane.at(s * (inner(cut) - 0.25), cut, 0.01),
        plane.at(0, T.gable - 0.22, 0.01),
        plane.out,
        green,
        0.1,
      );
    }
    // The board with the name on goes right across at the eaves.
    const m = plane.at(0, T.eave - 0.13, 0.14);
    const r = {x: plane.out.z, z: -plane.out.x};
    b.box(m.x, m.y, m.z, r.x, r.z, at * 2 + 0.3, 0.32, 0.27, white);
    if (way !== "back") {
      wheel(b, plane, T.eave + 1.12);
      signs.push({
        text: T.sign,
        color: green,
        board: white,
        position: plane.at(0, T.eave + 0.005, 0.31),
        along: r,
        facing: plane.out,
        width: at * 1.9,
        height: 0.25,
      });
    }
  }
  for (const [s, r] of corners) {
    g.box(
      s * (W - 0.12),
      r * (D - 0.12),
      -0.4,
      0.22,
      0.22,
      T.eave + 0.4,
      white,
    );
    // Inside of that is stone, where the two walls meet.
    g.box(s * (wi - 0.05), r * (di - 0.05), 0, 0.12, 0.12, T.eave, stone);
  }

  lantern(b, g);
  front(b, g, lie);
  for (const notice of boards(b, g, lie)) {
    group.add(notice);
  }
  group.add(b.tiles(townMaterial()));
  return {group, signs};
}

/** A flat timber on the face of a wall, from one spot to another. */
function beam(
  b: MeshBuilder,
  p: V,
  q: V,
  out: V,
  color: THREE.Color,
  wide = 0.24,
): void {
  const run = q.clone().sub(p).normalize();
  const n = run.clone().cross(out).normalize();
  const at = (e: V, s: number, o: number): V =>
    e
      .clone()
      .addScaledVector(n, (s * wide) / 2)
      .addScaledVector(out, o);
  const proud = 0.07;
  for (const o of [proud, -proud]) {
    b.quad(
      at(p, -1, o),
      at(q, -1, o),
      at(q, 1, o),
      at(p, 1, o),
      out.clone().multiplyScalar(Math.sign(o)),
      color,
    );
  }
  for (const s of [-1, 1]) {
    b.quad(
      at(p, s, -proud),
      at(q, s, -proud),
      at(q, s, proud),
      at(p, s, proud),
      n.clone().multiplyScalar(s),
      color,
    );
  }
}

/** The doors and windows, which differ from side to side. */
function side(b: MeshBuilder, way: Way, plane: Face, wall: Face): void {
  const green = new THREE.Color(TOURIST.green);
  if (way === "back") {
    glaze(b, "square", wall, 1.8, 1.1, 0.6, 1, 0.02);
    return;
  }
  // Four tall lights; on the front and by the car park, two are doors.
  const half = way === "left" ? 2 : 1.65;
  const sill = way === "left" ? 0.75 : 0.05;
  const top = 2.5;
  for (let k = 0; k < 4; k++) {
    const w = (half * 2) / 4;
    const u = -half + w * (k + 0.5);
    glaze(b, "square", wall, u, sill, w / 2, top - sill, 0.02);
    bar(b, wall, u - w / 2 - 0.05, sill, u - w / 2 + 0.05, top, 0.06, green);
    if (way !== "left" && (k === 1 || k === 2)) {
      const x = k === 1 ? u + w / 2 - 0.14 : u - w / 2 + 0.1;
      bar(b, wall, x, 0.9, x + 0.04, 1.4, 0.09, green);
      bar(b, wall, u - w / 2, sill, u + w / 2, sill + 0.18, 0.05, green);
    }
  }
  bar(b, wall, half - 0.05, sill, half + 0.05, top, 0.06, green);
  bar(b, wall, -half - 0.05, top, half + 0.05, top + 0.12, 0.06, green);
  bar(b, wall, -half - 0.05, sill - 0.08, half + 0.05, sill, 0.06, green);
  if (way === "front") {
    // The defibrillator, in its yellow and green box.
    const yellow = new THREE.Color(0xd9cf2e);
    const p = plane.out;
    const r = {x: p.z, z: -p.x};
    const c = wall.at(3.15, 1.15, 0.12);
    b.box(c.x, c.y, c.z, r.x, r.z, 0.5, 0.24, 0.74, yellow);
    bar(b, wall, 2.98, 1.25, 3.32, 1.8, 0.25, green);
  }
}

/** The green wheel in the gable and the speech bubble with an i on it. */
function wheel(b: MeshBuilder, face: Face, y: number): void {
  const green = new THREE.Color(TOURIST.green);
  const lime = new THREE.Color(TOURIST.bubble);
  const white = new THREE.Color(0xffffff);
  const disc = (
    r0: number,
    r1: number,
    proud: number,
    color: THREE.Color,
  ): void => {
    const n = 32;
    for (let k = 0; k < n; k++) {
      const p = (r: number, j: number): V => {
        const a = (j / n) * Math.PI * 2;
        return face.at(r * Math.cos(a), y + r * Math.sin(a), proud);
      };
      b.quad(p(r0, k), p(r1, k), p(r1, k + 1), p(r0, k + 1), face.out, color);
      if (r0 > 0) {
        // The thickness of the rim.
        const a = ((k + 0.5) / n) * Math.PI * 2;
        const o = face.at(Math.cos(a), Math.sin(a), 0).sub(face.at(0, 0, 0));
        const q = (j: number, d: number): V => {
          const e = (j / n) * Math.PI * 2;
          return face.at(r1 * Math.cos(e), y + r1 * Math.sin(e), d);
        };
        b.quad(
          q(k, proud - 0.1),
          q(k + 1, proud - 0.1),
          q(k + 1, proud),
          q(k, proud),
          o,
          color,
        );
      }
    }
  };
  disc(0.93, 1.04, 0.2, green);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI + Math.PI / 8;
    pipe(
      b,
      face.at(Math.cos(a) * 0.95, y + Math.sin(a) * 0.95, 0.14),
      face.at(-Math.cos(a) * 0.95, y - Math.sin(a) * 0.95, 0.14),
      0.035,
      green,
    );
  }
  disc(0, 0.56, 0.24, lime);
  // The tail of the bubble. Whichever way the wall faces, it is on the right.
  const r = face.out.clone();
  const right = new THREE.Vector3(r.z, 0, -r.x);
  const s = Math.sign(
    face
      .at(1, 0, 0)
      .sub(face.at(0, 0, 0))
      .dot(right),
  );
  b.tri(
    face.at(s * 0.54, y - 0.1, 0.24),
    face.at(s * 0.08, y - 0.54, 0.24),
    face.at(s * 0.66, y - 0.62, 0.24),
    face.out,
    lime,
  );
  // The i leans over.
  const stroke = (u0: number, y0: number, u1: number, y1: number): void =>
    b.quad(
      face.at(s * (u0 - 0.075), y + y0, 0.26),
      face.at(s * (u0 + 0.075), y + y0, 0.26),
      face.at(s * (u1 + 0.075), y + y1, 0.26),
      face.at(s * (u1 - 0.075), y + y1, 0.26),
      face.out,
      white,
    );
  stroke(-0.05, -0.34, 0.03, 0.12);
  stroke(-0.1, 0.06, -0.09, 0.12);
  stroke(0.05, -0.34, 0.06, -0.28);
  stroke(0.055, 0.21, 0.08, 0.35);
}

/** The louvred lantern on the top, and the boat that shows the wind. */
function lantern(b: MeshBuilder, g: Frame): void {
  const T = TOURIST;
  const green = new THREE.Color(0x2b8c50);
  const deep = new THREE.Color(0x1b5f36);
  const y = T.apex - 0.35;
  const ring = (h: number, up: number): Array<V> => [
    g.at(-h, -h, y + up),
    g.at(h, -h, y + up),
    g.at(h, h, y + up),
    g.at(-h, h, y + up),
  ];
  const outs = [g.front, g.right, g.back, g.left];
  const rows = 8;
  const wide = (t: number): number => 0.46 - 0.14 * t;
  for (let r = 0; r < rows; r++) {
    const low = ring(wide(r / rows) + 0.02, (r / rows) * 1.1);
    const top = ring(wide((r + 1) / rows) - 0.02, ((r + 1) / rows) * 1.1);
    outs.forEach((out, k) => {
      b.quad(
        low[k],
        low[(k + 1) % 4],
        top[(k + 1) % 4],
        top[k],
        out,
        r % 2 ? green : deep,
      );
    });
  }
  g.box(0, 0, y + 1.1, 0.78, 0.78, 0.07, green);
  const cap = ring(0.4, 1.17);
  const tip = g.at(0, 0, y + 1.6);
  outs.forEach((out, k) =>
    b.tri(cap[k], cap[(k + 1) % 4], tip, out.clone().setY(0.8), green),
  );
  pipe(b, tip, g.at(0, 0, y + 2.75), 0.022, deep);
  for (const [u, d] of [
    [0.38, 0],
    [0, 0.38],
  ]) {
    pipe(b, g.at(-u, -d, y + 1.8), g.at(u, d, y + 1.8), 0.015, deep);
  }
  const both = (p: V, q: V, r: V): void => {
    b.tri(p, q, r, g.front, green);
    b.tri(p, q, r, g.back, green);
  };
  const s = y + 2;
  both(g.at(-0.42, 0, s + 0.16), g.at(0.45, 0, s + 0.16), g.at(0.3, 0, s));
  both(g.at(-0.42, 0, s + 0.16), g.at(0.3, 0, s), g.at(-0.28, 0, s));
  both(g.at(0.03, 0, s + 0.2), g.at(0.42, 0, s + 0.2), g.at(0.03, 0, s + 0.78));
  both(
    g.at(-0.03, 0, s + 0.2),
    g.at(-0.36, 0, s + 0.2),
    g.at(-0.03, 0, s + 0.66),
  );
}

/** The flower bed, the ramp's green rail and the flag. */
function front(
  b: MeshBuilder,
  g: Frame,
  lie: (x: number, z: number) => number,
): void {
  const T = TOURIST;
  const D = T.half[1];
  const green = new THREE.Color(T.green);
  const iron = new THREE.Color(0x24282a);
  const random = rng(9);
  const on = (u: number, d: number, up: number): V => {
    const p = g.at(u, d, 0);
    return p.setY(lie(p.x, p.z) + up);
  };
  for (const y of [0.55, 1]) {
    pipe(b, on(-1.7, -D - 0.75, y), on(5.4, -D - 0.75, y), 0.03, green);
  }
  for (const u of [-1.7, 0.8, 3, 5.4]) {
    pipe(b, on(u, -D - 0.75, -0.1), on(u, -D - 0.75, 1.02), 0.035, green);
  }
  // Set in a stone kerb, with little hoops round it.
  const kerb = new Paint(0x9a978e, LAYER.concrete);
  const soil = new Paint(0x3c2f24, LAYER.gravel);
  const from = -1.8;
  const to = 3.2;
  for (let k = 0; k < 5; k++) {
    const u = from + ((to - from) * (k + 0.5)) / 5;
    const p = on(u, -D - 1.45, 0);
    const {x, z} = g.right;
    const long = (to - from) / 5;
    b.box(p.x, p.y - 0.3, p.z, x, z, long, 1.1, 0.42, kerb);
    b.box(p.x, p.y, p.z, x, z, long, 0.9, 0.15, soil);
  }
  for (let u = from; u < to; u += 0.22) {
    const p = on(u, -D - 1.95, 0.1);
    const q = on(u + 0.11, -D - 1.95, 0.42);
    pipe(b, p, q, 0.008, iron);
    pipe(b, q, on(u + 0.22, -D - 1.95, 0.1), 0.008, iron);
  }
  const leaf = new Paint(0x4c7a34, LAYER.foliage);
  const petals = [0xc7283a, 0xe0507a, 0xf0c02e, 0xf4f0ea, 0x7a4bb0];
  for (let k = 0; k < 190; k++) {
    const u = from + 0.15 + random() * (to - from - 0.3);
    const p = on(u, -D - 1.05 - random() * 0.8, 0.12);
    const r = 0.06 + random() * 0.07;
    drum(b, p.x, p.y, p.z, r, r * 0.6, r * 1.5, 6, leaf);
    const hue = new THREE.Color(petals[Math.floor(random() * petals.length)]);
    drum(b, p.x, p.y + r * 1.5, p.z, r * 0.7, r * 0.2, r * 0.5, 6, hue);
  }
  // The flag, on a pole that leans out from the top of the gable.
  const heel = g.at(0, -D, T.gable - 0.25);
  const tip = g.at(-0.1, -D - 0.75, T.gable + 1.25);
  pipe(b, heel, tip, 0.02, iron);
  [0x1b8a4b, 0xf4f4f0, 0xe88a2e].forEach((color, k) => {
    // It hangs from the pole in folds, so all three colours are narrow.
    const at = (n: number, t: number): V =>
      heel
        .clone()
        .lerp(tip, 0.35 + t * 0.6)
        .add(new THREE.Vector3(0, -n * 0.42, 0))
        .addScaledVector(g.right, n * 0.13 + Math.sin(n * 2.4 + t * 2) * 0.05);
    for (const n of [g.front, g.back]) {
      b.quad(
        at(k, 0),
        at(k, 1),
        at(k + 1, 0.9),
        at(k + 1, 0),
        n,
        new THREE.Color(color),
      );
    }
  });
}

/** The noticeboards on green posts: a map of the town, and what is on. */
function boards(
  b: MeshBuilder,
  g: Frame,
  lie: (x: number, z: number) => number,
): Array<THREE.Mesh> {
  const [W, D] = TOURIST.half;
  const green = new THREE.Color(0x174f33);
  const out: Array<THREE.Mesh> = [];
  const put = (
    u: number,
    d: number,
    facing: V,
    wide: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  ): void => {
    const c = g.at(u, d, 0);
    c.y = lie(c.x, c.z);
    const r = new THREE.Vector3(facing.z, 0, -facing.x);
    for (const s of [-1, 1]) {
      const p = c.clone().addScaledVector(r, s * (wide / 2 + 0.09));
      drum(b, p.x, p.y - 0.1, p.z, 0.08, 0.07, 2.35, 10, green);
      drum(b, p.x, p.y + 2.25, p.z, 0.11, 0.03, 0.18, 10, green);
    }
    b.box(c.x, c.y + 0.85, c.z, r.x, r.z, wide, 0.08, 1.2, green);
    out.push(
      placard(
        c
          .clone()
          .addScaledVector(facing, 0.05)
          .setY(c.y + 1.45),
        facing,
        wide - 0.12,
        1.05,
        [Math.round(256 * wide), 256],
        draw,
      ),
    );
  };
  // Drawn from nothing: the harbour, some streets, and dots for the sights.
  const town = (ctx: CanvasRenderingContext2D, w: number, h: number): void => {
    ctx.fillStyle = "#f3efdc";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#a9cfe4";
    ctx.beginPath();
    ctx.moveTo(w, h * 0.35);
    ctx.quadraticCurveTo(w * 0.45, h * 0.4, w * 0.6, h * 0.75);
    ctx.quadraticCurveTo(w * 0.7, h, w * 0.4, h);
    ctx.lineTo(w, h);
    ctx.fill();
    ctx.strokeStyle = "#c98f4a";
    ctx.lineWidth = 5;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.moveTo(w * (0.06 + k * 0.08), h * 0.2);
      ctx.quadraticCurveTo(w * 0.3, h * (0.3 + k * 0.1), w * 0.55, h * 0.85);
      ctx.stroke();
    }
    ctx.fillStyle = "#b8332e";
    for (const [x, y] of [
      [0.2, 0.5],
      [0.35, 0.35],
      [0.5, 0.6],
      [0.8, 0.28],
    ]) {
      ctx.beginPath();
      ctx.arc(w * x, h * y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#17402b";
    ctx.fillRect(0, 0, w, h * 0.16);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${h * 0.11}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("KINSALE", w / 2, h * 0.085);
  };
  const notice = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void => {
    ctx.fillStyle = "#eef0e2";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1f6b3c";
    ctx.fillRect(w * 0.08, h * 0.08, w * 0.84, h * 0.14);
    ctx.fillStyle = "#7f8d92";
    for (let k = 0; k < 9; k++) {
      ctx.fillRect(w * 0.1, h * (0.3 + k * 0.07), w * (k % 3 ? 0.8 : 0.5), 5);
    }
  };
  // By the car park, looking at the road; and on Emmet Place.
  put(W + 2.4, -D + 0.3, g.front, 1.7, town);
  put(W + 4.1, -D + 0.3, g.front, 0.95, notice);
  put(-W - 1.1, -D + 0.6, g.left, 1.1, notice);
  put(-W - 1.1, D - 1.5, g.left, 1.5, town);
  put(-W - 1.1, D - 3.2, g.left, 0.95, notice);
  return out;
}
