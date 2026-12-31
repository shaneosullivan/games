import * as THREE from "three";
import {PATSYS} from "../config";
import {chimneys} from "./chimneys";
import {Face, glaze} from "./frame";
import type {houseKit} from "./houseKit";
import {battenLights, panelled, sash, slab, wallBetween} from "./openings";
import {cafeSet} from "./outside";
import {placard} from "./signs";
import {pipe} from "./steps";
import {UP} from "../render/builder";
import {drum} from "./trimmings";

// Patsy's Corner, the café where Market Street comes into Market Square: three
// floors of pale grey plaster that go round the corner in a curve, over a navy
// blue shopfront. The builders are in it now, so this is off photographs of it
// as it was. `u` is metres along the front from its left end, as seen from
// outside: along the square, round the bend, and up Market Street.

type Spot = readonly [number, number];
const DOWN = new THREE.Vector3(0, -1, 0);

export function patsysCorner(
  kit: ReturnType<typeof houseKit>,
  lie: (x: number, z: number) => number,
): void {
  const P = PATSYS;
  const {b, flat, render, roof, white, black, group, low} = kit;
  const wall = render(P.wall);
  const navy = flat(P.navy);
  const dark = navy.clone().multiplyScalar(0.55);
  const [left, corner, right] = [P.left, P.corner, P.right];
  const r = P.round;

  // ---- the line of the front ----------------------------------------------
  const way = (a: Spot, c: Spot): readonly [number, number, number] => {
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    return [(c[0] - a[0]) / long, (c[1] - a[1]) / long, long];
  };
  const [ax, az, first] = way(left, corner);
  const [cx, cz, second] = way(corner, right);
  const bend0 = first - r;
  const bend1 = bend0 + (Math.PI / 2) * r;
  const wide = bend1 + second - r;
  /** What the bend is struck from, and the way out of each straight wall. */
  const outA: Spot = [-az, ax];
  const outC: Spot = [-cz, cx];
  const hub: Spot = [
    corner[0] - ax * r - outA[0] * r,
    corner[1] - az * r - outA[1] * r,
  ];
  const outAt = (u: number): Spot => {
    const t = THREE.MathUtils.clamp((u - bend0) / (bend1 - bend0), 0, 1);
    const a = (t * Math.PI) / 2;
    return [
      outA[0] * Math.cos(a) + outC[0] * Math.sin(a),
      outA[1] * Math.cos(a) + outC[1] * Math.sin(a),
    ];
  };
  const spot = (u: number, proud = 0): Spot => {
    const [ox, oz] = outAt(u);
    if (u < bend0) {
      return [left[0] + ax * u + ox * proud, left[1] + az * u + oz * proud];
    }
    if (u > bend1) {
      const on = u - bend1 + r;
      return [
        corner[0] + cx * on + ox * proud,
        corner[1] + cz * on + oz * proud,
      ];
    }
    return [hub[0] + ox * (r + proud), hub[1] + oz * (r + proud)];
  };
  // Where the wall is cut up to go round. A window is flat, so there is one
  // flat piece in the middle of the bend for it to be in.
  const mid = (bend0 + bend1) / 2;
  const half = P.window[0] / 2;
  const cuts = [0, bend0];
  for (let k = 1; k <= P.pieces; k++) {
    cuts.push(bend0 + ((mid - half - bend0) * k) / P.pieces);
  }
  for (let k = 0; k <= P.pieces; k++) {
    cuts.push(mid + half + ((bend1 - mid - half) * k) / P.pieces);
  }
  cuts.push(wide);

  const foot =
    Math.max(...[0, bend0, mid, bend1, wide].map(u => lie(...spot(u, 0.3)))) +
    0.03;
  /** The front as one wall, bend and all. `u` is where it is looked at from. */
  const faceAt = (u: number): Face => {
    const [ox, oz] = outAt(u);
    return {
      at: (across, up, proud) => {
        const [x, z] = spot(across, proud);
        return new THREE.Vector3(x, foot + up, z);
      },
      out: new THREE.Vector3(ox, 0, oz),
    };
  };
  /** A strip across it, cut wherever the wall is so that it goes round too. */
  const strip = (
    u0: number,
    y0: number,
    u1: number,
    y1: number,
    proud: number,
    color: THREE.Color,
  ): void => {
    const stops = [u0, ...cuts.filter(u => u > u0 + 0.01 && u < u1 - 0.01), u1];
    for (let k = 0; k + 1 < stops.length; k++) {
      const face = faceAt((stops[k] + stops[k + 1]) / 2);
      slab(b, face, stops[k], y0, stops[k + 1], y1, proud, color);
    }
  };
  const {eave, shop} = P;
  strip(0, shop.top - 0.52, wide, eave, 0, wall);

  // ---- the walls nobody sees, and the roof --------------------------------
  const inX = -outC[0];
  const inZ = -outC[1];
  const behind = (p: Spot, by: number): Spot => [
    p[0] + inX * by,
    p[1] + inZ * by,
  ];
  const end = wallBetween(b, right, behind(right, P.deep), foot);
  slab(b, end.f.face("front", 0), 0, low, P.deep, eave, 0, wall);
  const ridge: ReadonlyArray<Spot> = [
    behind(spot(bend1 + 0.2), P.ridge[0]),
    behind(spot(wide - P.ridge[0]), P.ridge[0]),
  ];
  const high = foot + eave + P.ridge[1];
  const tops = ridge.map(([x, z]) => new THREE.Vector3(x, high, z));
  const eaves = cuts.map(u => {
    const [x, z] = spot(u, P.over);
    return new THREE.Vector3(x, foot + eave, z);
  });
  const back = behind(right, P.deep);
  eaves.push(new THREE.Vector3(back[0], foot + eave, back[1]));
  eaves.push(new THREE.Vector3(left[0], foot + eave, left[1]));
  const slope = (...p: Array<THREE.Vector3>): void => {
    const n = new THREE.Vector3()
      .subVectors(p[1], p[0])
      .cross(new THREE.Vector3().subVectors(p[2], p[0]));
    n.multiplyScalar(n.y < 0 ? -1 : 1).normalize();
    b.quad(p[0], p[1], p[2], p[3] ?? p[2], n, roof());
  };
  eaves.forEach((p, k) => {
    const q = eaves[(k + 1) % eaves.length];
    const last = cuts.length - 1;
    if (k === last - 1 || k === last + 1) {
      // The two long sides, up to the whole of the ridge.
      const [s, t] = k === last - 1 ? [tops[0], tops[1]] : [tops[1], tops[0]];
      slope(p, q, t, s);
    } else {
      slope(p, q, k === last ? tops[1] : tops[0]);
    }
  });
  strip(0, eave - 0.1, wide, eave + 0.04, P.over, black);
  {
    const [x, z] = ridge[0];
    const [w, l, h] = P.stack;
    chimneys.add(x, z, l, w, high);
    b.box(x, high - 0.8, z, cx, cz, l, w, h + 0.8, render(P.brick));
    b.box(x, high + h, z, cx, cz, l + 0.12, w + 0.12, 0.1, flat(P.moss));
    for (const s of [-0.3, 0.3]) {
      drum(
        b,
        x + cx * s,
        high + h + 0.1,
        z + cz * s,
        0.12,
        0.1,
        0.32,
        10,
        flat(0xb5643c),
      );
    }
  }

  // ---- upstairs: tall windows of small panes ------------------------------
  const sill = wall.clone().multiplyScalar(0.8);
  for (const at of [bend0 * P.window[2], mid, bend1 + P.window[3]]) {
    for (const [y, tall] of P.floors) {
      sash(b, faceAt(at), {
        at,
        sill: y,
        wide: P.window[0],
        tall,
        panes: [4, 4],
        frame: white,
        rim: 0.05,
        stone: sill,
        ledge: true,
      });
    }
  }
  // The lamp on its long arm.
  {
    const face = faceAt(bend0 + 0.3);
    const u = bend0 + 0.3;
    pipe(b, face.at(u, 6.7, 0), face.at(u, 6.95, 0.35), 0.025, dark);
    pipe(b, face.at(u, 6.95, 0.35), face.at(u, 6.8, 0.6), 0.025, dark);
    const p = face.at(u, 6.35, 0.6);
    drum(b, p.x, p.y + 0.2, p.z, 0.26, 0.07, 0.28, 12, dark);
    drum(b, p.x, p.y, p.z, 0.13, 0.17, 0.2, 10, flat(0xdedbcb));
  }

  // ---- the shopfront ------------------------------------------------------
  // There is a real shelf inside each of the windows, so the wall is left out
  // where they are.
  const {glass} = shop;
  const [bay0, bay1] = [bend0 + 0.16, bend1 - 0.06];
  /** Each window from one side to the other, and where in it the vase is: not
   *  behind a bar. */
  const windows = [
    [0.62, bend0 - 0.18, 0.75],
    [bay0, bay1, 0.5],
    [bend1 + 1.5, bend1 + 3.2, 0.25],
    [bend1 + 4.75, wide - 0.3, 0.5],
  ] as const;
  strip(0, low, wide, glass[0], 0.04, navy);
  strip(0, glass[1], wide, shop.top, 0.04, navy);
  [0, ...windows.map(w => w[1])].forEach((u, k) => {
    strip(u, glass[0], windows[k]?.[0] ?? wide, glass[1], 0.04, navy);
  });
  strip(0, shop.top - 0.52, wide, shop.top, 0.14, navy);
  strip(0, shop.top, wide, shop.top + 0.09, 0.26, navy);
  strip(0, low, wide, 0.12, 0.08, dark);
  const piers = [0.45, bend0 - 0.02, bend1 + 0.1];
  for (const u of [...piers, bend1 + 1.35, bend1 + 3.35, wide - 0.14]) {
    strip(u - 0.12, 0, u + 0.12, shop.top - 0.5, 0.13, navy);
  }
  const pane = (u0: number, u1: number, lights: number): void => {
    const face = faceAt((u0 + u1) / 2);
    battenLights(
      b,
      face,
      [u0, u1],
      [glass[0], glass[1]],
      [lights, 1],
      0.055,
      0.09,
      white,
    );
  };
  pane(windows[0][0], windows[0][1], 2);
  // Round the bend it is three sheets of glass at an angle to each other.
  {
    for (const u of [bay0, mid - half, mid + half, bay1]) {
      const [a, c] = [u - 0.03, u + 0.03];
      slab(b, faceAt(u), a, glass[0], c, glass[1], 0.09, white);
    }
    strip(bay0, glass[1] - 0.05, bay1, glass[1], 0.09, white);
    strip(bay0, glass[0], bay1, glass[0] + 0.05, 0.09, white);
  }
  pane(windows[2][0], windows[2][1], 2);
  pane(windows[3][0], windows[3][1], 3);
  const sheets: Array<number> = [];
  for (const [u0, u1, share] of windows) {
    const [y0, y1] = glass;
    const deep = -P.shelf;
    const within = cuts.filter(u => u > u0 + 0.05 && u < u1 - 0.05);
    const edges = [u0, ...within, u1];
    for (let k = 0; k + 1 < edges.length; k++) {
      const [p, q] = [edges[k], edges[k + 1]];
      const m = (p + q) / 2;
      const face = faceAt(m);
      // The room is a picture, as it is in every window, but behind the shelf.
      glaze(b, "square", face, m, y0, (q - p) / 2, y1 - y0, deep);
      for (const [y, n] of [
        [y0, UP],
        [y1, DOWN],
      ] as const) {
        b.quad(
          face.at(p, y, 0.06),
          face.at(q, y, 0.06),
          face.at(q, y, deep),
          face.at(p, y, deep),
          n,
          white,
        );
      }
      const at = (u: number, y: number): Array<number> =>
        face.at(u, y, 0.06).toArray();
      const [c0, c1, c2, c3] = [at(p, y0), at(q, y0), at(q, y1), at(p, y1)];
      sheets.push(...c0, ...c1, ...c2, ...c0, ...c2, ...c3);
    }
    for (const [u, s] of [
      [u0, 1],
      [u1, -1],
    ] as const) {
      const face = faceAt(u);
      const n = face.at(u + s * 0.1, 0, 0).sub(face.at(u, 0, 0));
      b.quad(
        face.at(u, y0, 0.06),
        face.at(u, y0, deep),
        face.at(u, y1, deep),
        face.at(u, y1, 0.06),
        n.normalize(),
        white,
      );
    }
    const u = u0 + (u1 - u0) * share;
    redFlowers(kit, faceAt(u).at(u, y0, -P.vase.back));
  }
  // The glass itself, just enough of it to see that it is there.
  {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(sheets, 3));
    const clear = new THREE.MeshBasicMaterial({
      color: 0xcfe4f2,
      transparent: true,
      opacity: P.glint,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(shape, clear));
  }
  strip(0.58, glass[0] - 0.1, bend1 - 0.02, glass[0], 0.17, navy);
  strip(bend1 + 1.47, glass[0] - 0.1, bend1 + 3.23, glass[0], 0.17, navy);
  strip(bend1 + 4.7, glass[0] - 0.1, wide - 0.26, glass[0], 0.17, navy);
  // The way in, with a light over it, and the door to the stairs.
  for (const [u, open] of [
    [bend1 + 0.72, true],
    [bend1 + 4.05, false],
  ] as const) {
    const face = faceAt(u);
    slab(b, face, u - 0.5, 0, u + 0.5, 2.42, 0.045, flat(0x0b0d14));
    panelled(b, face, u, 0, 0.88, 2, dark, open ? 2 : 3);
    glaze(b, "square", face, u, 2.08, 0.44, 0.32, 0.06);
    if (open) {
      glaze(b, "square", face, u, 0.95, 0.3, 0.9, 0.075);
    }
  }
  // Its name goes round the bend with the board: a slice of it on each piece.
  const [from, to] = [mid - P.name[0] / 2, mid + P.name[0] / 2];
  const stops = [from, ...cuts.filter(u => u > from && u < to), to];
  for (let k = 0; k + 1 < stops.length; k++) {
    const [u0, u1] = [stops[k], stops[k + 1]];
    const m = (u0 + u1) / 2;
    const [p, q] = [u0, u1].map(u => faceAt(u).at(u, shop.top - 0.26, 0.15));
    const out = outAt(m);
    const long = p.distanceTo(q);
    const px = 400;
    group.add(
      placard(
        p.add(q).multiplyScalar(0.5),
        {x: out[0], z: out[1]},
        long,
        P.name[1],
        [Math.round(px * long), Math.round(px * P.name[1])],
        (ctx, w, h) => {
          ctx.fillStyle = `#${navy.getHexString()}`;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#f6f4ee";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const scale = w / (u1 - u0);
          ctx.font = `bold ${h * 0.86}px "Arial Black", Arial, sans-serif`;
          const text = "PATSY’S CORNER";
          const room = (P.name[0] - 0.1) * scale;
          const s = Math.min(1, room / ctx.measureText(text).width);
          ctx.translate((mid - u0) * scale, h * 0.54);
          ctx.scale(s, 1);
          ctx.fillText(text, 0, 0);
        },
      ),
    );
  }

  // Two tables out on the square.
  for (const [x, z, turn] of P.tables) {
    cafeSet(b, new THREE.Vector3(x, lie(x, z), z), turn, 3, lie);
  }
}

/** A white vase with a big bunch of bright red flowers in it. */
function redFlowers(
  {b, flat}: ReturnType<typeof houseKit>,
  at: THREE.Vector3,
): void {
  const {vase, blooms} = PATSYS;
  const {x, y, z} = at;
  const china = flat(0xf4f2ec);
  const stalk = flat(0x3f7a34);
  const red = flat(blooms.color);
  const heart = flat(0xb00a12);
  const {tall, wide} = vase;
  drum(b, x, y, z, wide * 0.65, wide, tall * 0.55, 14, china);
  drum(b, x, y + tall * 0.55, z, wide, wide * 0.55, tall * 0.45, 14, china);
  const neck = new THREE.Vector3(x, y + tall, z);
  for (let k = 0; k < blooms.count; k++) {
    // Spread evenly over a dome, the way the seeds of a sunflower are.
    const t = (k + 0.5) / blooms.count;
    const turn = k * 2.39996;
    const out = Math.sqrt(t) * blooms.spread;

    const p = new THREE.Vector3(
      x + Math.cos(turn) * out,
      neck.y + 0.12 + 0.2 * (1 - t),
      z + Math.sin(turn) * out,
    );
    pipe(b, neck, p, 0.006, stalk);
    const s = blooms.size;
    drum(b, p.x, p.y - s * 0.5, p.z, s * 0.4, s, s * 0.6, 9, red);
    drum(b, p.x, p.y + s * 0.1, p.z, s, s * 0.55, s * 0.55, 9, red);
    drum(b, p.x, p.y + s * 0.65, p.z, s * 0.3, s * 0.2, 0.008, 7, heart);
  }
}
