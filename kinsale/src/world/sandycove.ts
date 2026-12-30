import * as THREE from "three";
import {SANDYCOVE} from "../config";
import {Paint, UP, vary} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {Frame, glaze} from "./frame";
import {houseKit} from "./houseKit";
import {rock} from "./ledges";
import {slab, wallBetween} from "./openings";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Sandycove, where people swim: the slip down along the sea wall, the beach at
// the foot of it, and slate ledges the rest of the way round, and off the
// island. And the houses there that are nothing like the others: Seaglass, and
// three made of flat white slabs. Off Street View (March 2009), pictures from
// the air and from the slip, and estate agents' pictures. The rest are in
// tools/survey/zz-sandycove.json.

type Spot = readonly [number, number];
type Kit = ReturnType<typeof houseKit>;

/** Spots at even shares of the way along a line, its corners being even shares
 *  too, so that two lines with as many corners stay in step. */
function share(line: ReadonlyArray<Spot>, t: number): Spot {
  const at = t * (line.length - 1);
  const k = Math.min(line.length - 2, Math.floor(at));
  const s = at - k;
  return [
    line[k][0] + (line[k + 1][0] - line[k][0]) * s,
    line[k][1] + (line[k + 1][1] - line[k][1]) * s,
  ];
}

/** The same by its length, for a slope that is even all the way down. */
function measured(line: ReadonlyArray<Spot>, t: number): Spot {
  const longs = line
    .slice(1)
    .map(([x, z], k) => Math.hypot(x - line[k][0], z - line[k][1]));
  let left = t * longs.reduce((sum, l) => sum + l, 0);
  let k = 0;
  while (k < longs.length - 1 && left > longs[k]) {
    left -= longs[k++];
  }
  return share(line, (k + Math.min(1, left / longs[k])) / (line.length - 1));
}

export function buildSandycove(streets: Streets): THREE.Group {
  const kit = houseKit(streets.top, 3190);
  shores(kit);
  slip(kit, streets);
  carPark(kit, streets);
  seaglass(kit, streets);
  for (const h of SANDYCOVE.modern) {
    modern(kit, streets, h);
  }
  kit.group.add(kit.b.tiles(townMaterial()));
  return kit.group;
}

/** What there is to stand on below the walls: sand under a bank of shingle, and
 *  broken rock. */
function shores({b, random}: Kit): void {
  const S = SANDYCOVE;
  const {ledge} = rock(b, random, S);
  for (const s of S.shores) {
    let long = 0;
    for (let k = 0; k + 1 < s.inner.length; k++) {
      const [a, c] = [s.inner[k], s.inner[k + 1]];
      long += Math.hypot(c[0] - a[0], c[1] - a[1]);
    }
    const n = Math.round(long / S.cut);
    const rows = s.name === "sand" ? 16 : 9;
    const grid = Array.from({length: n + 1}, (_, i) => {
      const [wx, wz] = share(s.inner, i / n);
      const [bx, bz] = share(s.outer, i / n);
      // It starts a little way in under the wall, or the sea shows between.
      const far = Math.hypot(bx - wx, bz - wz);
      const ax = wx - ((bx - wx) / far) * 1.2;
      const az = wz - ((bz - wz) / far) * 1.2;
      return Array.from({length: rows + 1}, (_, j) => {
        const t = j / rows;
        const loose = j === 0 || j === rows ? 0 : s.rough;
        return new THREE.Vector3(
          ax + (bx - ax) * t + (random() - 0.5) * loose * 2,
          s.bottom +
            (s.top - s.bottom) * (1 - t) ** s.steep +
            (random() - 0.5) * loose * 2,
          az + (bz - az) * t + (random() - 0.5) * loose * 2,
        );
      });
    });
    const paint = (y: number, t: number): THREE.Color => {
      if (s.name === "sand") {
        const pale = new THREE.Color(S.shingle).lerp(
          new THREE.Color(S.sand),
          THREE.MathUtils.smoothstep(t + (random() - 0.5) * 0.04, 0.12, 0.5),
        );
        const layer = t < 0.24 ? LAYER.gravel : LAYER.sand;
        return vary(new Paint(pale, layer), random, 0.03);
      }
      const c = new THREE.Color(y < 0.3 ? S.weed : S.slate);
      return vary(new Paint(c, LAYER.rock), random, 0.14);
    };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < rows; j++) {
        const four = [
          grid[i][j],
          grid[i + 1][j],
          grid[i + 1][j + 1],
          grid[i][j + 1],
        ] as const;
        const normal = new THREE.Vector3()
          .subVectors(four[2], four[0])
          .cross(new THREE.Vector3().subVectors(four[3], four[1]))
          .normalize();
        if (normal.y < 0) {
          normal.negate();
        }
        const y = (four[0].y + four[2].y) / 2;
        b.quad(...four, normal, paint(y, (j + 0.5) / rows));
        decks.quad(...four, s.name === "rock" ? "rock" : "hard");
      }
    }
  }
  for (const l of S.ledges) {
    ledge(l, S.ledgeTall, l.every);
  }
}

/** Ridged concrete between the sea wall and a low one of its own. */
function slip({b, random}: Kit, streets: Streets): void {
  const S = SANDYCOVE.slip;
  const face = new Paint(S.color, LAYER.concrete);
  const groove = new Paint(
    new THREE.Color(S.color).multiplyScalar(0.78),
    LAYER.concrete,
  );
  const wall = new Paint(0x8a8578, LAYER.stone);
  const top = new Paint(0xa39d90, LAYER.concrete);
  const n = 64;
  const first = S.wall[0];
  const start = streets.top(first[0] + 1.5, first[1] - 2.5) + 0.03;
  const rows = Array.from({length: n + 1}, (_, k) => {
    const t = k / n;
    const [x, z] = measured(S.wall, t);
    const [px, pz] = measured(S.wall, Math.max(0, t - 0.08));
    const [qx, qz] = measured(S.wall, Math.min(1, t + 0.08));
    const len = Math.hypot(qx - px, qz - pz) || 1;
    // Away from the wall, which is on the right of somebody going down.
    const [ox, oz] = [(qz - pz) / len, -(qx - px) / len];
    const y = start + (S.bottom - start) * t;
    return (out: number, up: number): THREE.Vector3 =>
      new THREE.Vector3(x + ox * out, y + up, z + oz * out);
  });
  const outer = S.wide;
  for (let k = 0; k < n; k++) {
    const [p, q] = [rows[k], rows[k + 1]];
    const tread = [p(-0.3, 0), q(-0.3, 0), q(outer, 0), p(outer, 0)] as const;
    b.quad(...tread, UP, vary(k % 2 ? groove : face, random, 0.03));
    decks.quad(...tread);
    const along = q(0, 0).sub(p(0, 0)).setY(0).normalize();
    const out = {x: along.z, y: 0, z: -along.x};
    const inn = {x: -out.x, y: 0, z: -out.z};
    const far = outer + S.kerb;
    b.quad(p(far, -3), q(far, -3), q(far, S.tall), p(far, S.tall), out, wall);
    b.quad(
      p(outer, 0),
      q(outer, 0),
      q(outer, S.tall),
      p(outer, S.tall),
      inn,
      wall,
    );
    const lid = [
      p(outer, S.tall),
      q(outer, S.tall),
      q(far, S.tall),
      p(far, S.tall),
    ] as const;
    b.quad(...lid, UP, top);
    decks.quad(...lid);
  }
  // The two ends of the low wall.
  for (const [r, s] of [
    [rows[0], rows[1]],
    [rows[n], rows[n - 1]],
  ]) {
    const away = r(0, 0).sub(s(0, 0)).setY(0).normalize();
    const far = outer + S.kerb;
    b.quad(
      r(outer, -3),
      r(far, -3),
      r(far, S.tall),
      r(outer, S.tall),
      away,
      wall,
    );
  }
}

function carPark({b, flat, random}: Kit, streets: Streets): void {
  const {bollards: B, lifebuoy} = SANDYCOVE;
  const stone = new Paint(B.color, LAYER.concrete);
  for (let k = 0; k < B.many; k++) {
    const t = k / (B.many - 1);
    const x = B.from[0] + (B.to[0] - B.from[0]) * t;
    const z = B.from[1] + (B.to[1] - B.from[1]) * t;
    const y = streets.top(x, z);
    drum(b, x, y - 0.2, z, 0.19, 0.1, 0.95, 8, vary(stone, random, 0.05));
    drum(b, x, y + 0.75, z, 0.1, 0.02, 0.08, 8, stone);
  }
  const [x, z] = lifebuoy;
  const y = streets.top(x, z);
  const foot = new THREE.Vector3(x, y - 0.2, z);
  pipe(b, foot, foot.clone().setY(y + 2.5), 0.04, flat(0xb9bdbf));
  const {f} = wallBetween(b, [x + 0.35, z + 0.05], [x - 0.35, z - 0.05], y);
  f.box(0.35, 0.1, 0.85, 0.7, 0.16, 0.85, flat(0xd23a2a));
  f.box(0.35, 0.05, 2, 0.45, 0.03, 0.55, flat(0xf2f2ee));
}

/** Glass from side to side, in dark frames. */
function glass(
  {b, flat}: Kit,
  face: ReturnType<Frame["face"]>,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
): void {
  const dark = flat(0x23282c);
  const n = Math.max(1, Math.round((u1 - u0) / 1.5));
  const wide = (u1 - u0) / n;
  for (let k = 0; k < n; k++) {
    const u = u0 + wide * (k + 0.5);
    glaze(b, "square", face, u, y0, wide / 2, y1 - y0, 0.03);
  }
  for (let k = 0; k <= n; k++) {
    const u = u0 + wide * k;
    slab(b, face, u - 0.04, y0, u + 0.04, y1, 0.07, dark);
  }
  slab(b, face, u0, y0, u1, y0 + 0.07, 0.07, dark);
  slab(b, face, u0, y1 - 0.07, u1, y1, 0.07, dark);
}

/** A rail with glass in it, along the edge of a balcony. */
function rail(
  {b, flat}: Kit,
  pts: ReadonlyArray<THREE.Vector3>,
  tall = 1.05,
): void {
  const steel = flat(0x3b4247);
  const pane = flat(0xa9c3c9);
  for (let k = 0; k + 1 < pts.length; k++) {
    const [p, q] = [pts[k], pts[k + 1]];
    const up = (v: THREE.Vector3, y: number): THREE.Vector3 =>
      v.clone().setY(v.y + y);
    const long = p.distanceTo(q);
    const n = Math.max(1, Math.round(long / 1.4));
    for (let s = 0; s <= n; s++) {
      const v = p.clone().lerp(q, s / n);
      pipe(b, v, up(v, tall), 0.022, steel);
    }
    pipe(b, up(p, tall), up(q, tall), 0.028, steel);
    const along = q.clone().sub(p).normalize();
    for (const s of [-1, 1]) {
      const out = {x: along.z * s, y: 0, z: -along.x * s};
      // A strip of it: all of it would be a wall, since this glass is not one
      // that can be seen through.
      b.quad(up(p, 0.12), up(q, 0.12), up(q, 0.3), up(p, 0.3), out, pane);
    }
  }
}

function modern(
  kit: Kit,
  streets: Streets,
  h: (typeof SANDYCOVE.modern)[number],
): void {
  const {b, render, flat} = kit;
  const lie = streets.top;
  const white = render(0xf2f1ec);
  const grey = flat(0x8b8d8d);
  const mid: Spot = [
    (h.left[0] + h.right[0]) / 2,
    (h.left[1] + h.right[1]) / 2,
  ];
  // It is dug into the hill: level with the ground in front of it.
  const foot = Math.max(lie(...h.left), lie(...h.right), lie(...mid)) + 0.15;
  const {f} = wallBetween(b, h.left, h.right, foot);
  let y = 0;
  h.floors.forEach(({u, d, tall, out}, k) => {
    const [u0, u1] = u;
    const [d0, d1] = d;
    const wide = u1 - u0;
    const deep = d1 - d0;
    const low = k === 0 ? -3 : 0;
    const [um, dm] = [(u0 + u1) / 2, (d0 + d1) / 2];
    f.box(um, dm, y + low, wide, deep, tall - low, white);
    glass(
      kit,
      f.face("front", d0),
      u0 + 0.5,
      u1 - 0.5,
      y + 0.1,
      y + tall - 0.3,
    );
    glass(
      kit,
      f.face("right", u1),
      d0 + 0.4,
      d0 + 3.4,
      y + 0.1,
      y + tall - 0.3,
    );
    glass(kit, f.face("left", u0), d0 + 0.4, d0 + 3.4, y + 0.1, y + tall - 0.3);
    // The slab over it, further out in front than at the back.
    const front = d0 - out;
    f.box(
      um,
      (front + d1 + 0.3) / 2,
      y + tall - 0.12,
      wide + 1,
      d1 + 0.3 - front,
      0.42,
      white,
    );
    f.box(
      um,
      (front + d1 + 0.3) / 2,
      y + tall + 0.3,
      wide + 0.6,
      d1 - front - 0.1,
      0.03,
      grey,
    );
    if (k + 1 < h.floors.length) {
      // What is left of that in front of the next floor is a balcony.
      const next = h.floors[k + 1];
      const lip = y + tall + 0.32;
      const edge = front + 0.12;
      rail(kit, [
        f.at(u0 - 0.35, next.d[0], lip),
        f.at(u0 - 0.35, edge, lip),
        f.at(u1 + 0.35, edge, lip),
        f.at(u1 + 0.35, next.d[0], lip),
      ]);
    }
    y += tall + 0.3;
  });
}

function seaglass(kit: Kit, streets: Streets): void {
  const {b, render, flat, roof, rooflight} = kit;
  const S = SANDYCOVE.seaglass;
  const white = render(0xf3f2ee);
  const dark = flat(0x2b3338);
  const wood = new Paint(0x9a5a34, LAYER.boards);
  const deck = new Paint(0x8b7763, LAYER.boards);
  const foot = streets.top(...S.road) + S.up;
  const {f} = wallBetween(b, S.left, S.right, foot);
  const down = S.up + 1;

  // The house itself, under slates.
  const [u0, u1, eave, deep] = [1.8, 9.8, 5.1, 6];
  f.pitched({
    u0,
    u1,
    d0: 0,
    d1: deep,
    eave,
    ridge: eave + 1.9,
    along: "u",
    wall: white,
    roof,
    over: 0.15,
    trim: dark,
    deep: down,
  });
  for (const u of [3.3, 4.4]) {
    rooflight(f, u, [deep, eave, 1.9], 0.45);
  }
  const front = f.face("front", 0);
  glass(kit, front, 2, 2.7, 0.3, 2.3);
  glass(kit, front, 2, 2.7, 2.7, 4.8);
  glass(kit, front, 3.6, 5, 3, 4.5);
  slab(b, front, 3.7, 0, 5.4, 2.2, 0.06, wood);

  // It comes forward at one end, with a balcony round the corner of that.
  const bay = -1.5;
  f.box(8, bay / 2, -down, 3.6, -bay, 5 + down, white);
  f.box(8, bay / 2 - 0.1, 5, 3.9, 0.3 - bay, 0.16, dark);
  const nose = f.face("front", bay);
  glass(kit, nose, 6.4, 7.2, 0.2, 2.4);
  glass(kit, nose, 6.4, 7.2, 2.8, 4.8);
  glass(kit, nose, 7.8, 9.4, 2.65, 4.8);
  glass(kit, nose, 8.2, 9.2, 0.5, 2.1);
  f.box(8.9, bay - 0.75, 2.4, 3.2, 1.5, 0.2, dark);
  rail(kit, [
    f.at(7.35, bay, 2.6),
    f.at(7.35, bay - 1.45, 2.6),
    f.at(10.45, bay - 1.45, 2.6),
    f.at(10.45, bay, 2.6),
  ]);

  // Two storeys of glass at each end, with a flat lid.
  for (const [a, c, d0, d1, tall] of [
    [-0.9, 1.1, 0.4, 4.4, 5.3],
    [9.8, 11.6, 2.6, 5.6, 4.9],
  ]) {
    const [um, dm] = [(a + c) / 2, (d0 + d1) / 2];
    f.box(um, dm, -down, c - a, d1 - d0, tall + down, white);
    for (const [face, p, q] of [
      [f.face("front", d0), a, c],
      [f.face(a < 0 ? "left" : "right", a < 0 ? a : c), d0, d1],
    ] as const) {
      glass(kit, face, p, q, 0.1, tall / 2 - 0.1);
      glass(kit, face, p, q, tall / 2 + 0.1, tall - 0.1);
    }
    f.box(um, dm - 0.1, tall, c - a + 0.5, d1 - d0 + 0.7, 0.2, dark);
  }
  // The white wall that stands up between the glass and the house.
  f.box(1.45, 0.4, -down, 0.75, 1.6, 5.4 + down, white);

  // Down at the road, the garage, with the terrace on the roof of it.
  const [g0, g1, near, far] = [-3.6, 3.4, -5.6, 0.2];
  f.box(
    (g0 + g1) / 2,
    (near + far) / 2,
    -down,
    g1 - g0,
    far - near,
    down - 0.1,
    white,
  );
  f.box(
    (g0 + g1) / 2,
    (near + far) / 2,
    -0.1,
    g1 - g0 + 0.2,
    far - near + 0.1,
    0.14,
    deck,
  );
  const street = f.face("front", near);
  for (const [a, c] of [
    [-3.2, -2.3],
    [-1.6, 0.8],
    [1.7, 2.7],
  ]) {
    slab(b, street, a, -S.up, c, -0.75, 0.05, wood);
  }
  rail(kit, [
    f.at(g0, far, 0.04),
    f.at(g0, near + 0.05, 0.04),
    f.at(g1, near + 0.05, 0.04),
    f.at(g1, far - 1.6, 0.04),
  ]);
  f.box(5.2, -2.6, -down, 3.4, 0.25, down + 0.7, white);
}
