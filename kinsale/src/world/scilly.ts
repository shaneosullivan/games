import * as THREE from "three";
import {SCILLY} from "../config";
import {Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Face, Frame, bar, glaze} from "./frame";
import {houseKit} from "./houseKit";
import {
  battenLights,
  block,
  hipped,
  panelled,
  quoins,
  slab,
  wallBetween,
} from "./openings";
import {bench, bunch} from "./outside";
import {wallAlong} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The houses of Scilly that no rule would come up with: the terrace of five
// with its feet in the harbour, the long store and the boathouse round the old
// dock on the western point, the Kipper House and the Harbour Bar, and the
// three big modern houses. From photographs taken from the air and the water,
// and from Street View (October 2025); the rest of the place is records in
// tools/survey/zz-scilly.json.

type Span = readonly [number, number];

export function buildScilly(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const S = SCILLY;
  const lie = streets.top;
  const kit = houseKit(lie, 5170);
  const {b, random, group, signs, low, white, black, stone} = kit;
  const {render, flat, house, lights, letter, stack, rooflight, step} = kit;
  const roofing = new Paint(0x55575e, LAYER.slate);
  const purple = new Paint(S.terrace.slates, LAYER.slate);
  const inky = new Paint(0x3a3d44, LAYER.slate);
  const rubble = new Paint(0x8f897d, LAYER.stone);
  const cope = new Paint(0xa39f94, LAYER.concrete);
  const brick = new Paint(0xa8553f, LAYER.brick);
  const timber = new THREE.Color(0xb9763f);
  const leaves = new Paint(0x5c8238, LAYER.foliage);
  const steel = flat(0xb4b9bd);
  const pale = flat(0xcfdde4);

  /** A sheet of glass with bars over it: how wide, how high, how many panes. */
  const pane = (
    face: Face,
    [u0, u1]: Span,
    [y0, y1]: Span,
    panes: Span,
    color: THREE.Color,
    thick = 0.08,
  ): void => {
    glaze(b, "square", face, (u0 + u1) / 2, y0, (u1 - u0) / 2, y1 - y0, 0.02);
    battenLights(b, face, [u0, u1], [y0, y1], panes, thick, 0.06, color);
  };
  /** A rail of glass between steel posts, round the front of a balcony. */
  const glassRail = (f: Frame, [u0, u1]: Span, d: number, y: number): void => {
    const n = Math.max(1, Math.round((u1 - u0) / 1.5));
    for (let k = 0; k <= n; k++) {
      const u = u0 + ((u1 - u0) * k) / n;
      pipe(b, f.at(u, d, y), f.at(u, d, y + 1.05), 0.025, steel);
    }
    pipe(b, f.at(u0, d, y + 1.07), f.at(u1, d, y + 1.07), 0.03, steel);
    for (const way of ["front", "back"] as const) {
      bar(b, f.face(way, d), u0, y + 0.1, u1, y + 0.98, 0, pale);
    }
  };
  /** A room of glass against a wall, its lid a fan of glass to a point. */
  const glassRoom = (
    f: Frame,
    [u0, u1]: Span,
    out: number,
    floors: ReadonlyArray<Span>,
    rise: number,
    color: THREE.Color,
  ): void => {
    const cut = Math.min(1.1, out * 0.4);
    const top = floors[floors.length - 1][1];
    // Its plan: out from the wall, across the corner, along, and back in.
    const plan: ReadonlyArray<Span> = [
      [u0, 0],
      [u0, -out + cut],
      [u0 + cut, -out],
      [u1 - cut, -out],
      [u1, -out + cut],
      [u1, 0],
    ];
    const peak = f.at((u0 + u1) / 2, -out * 0.35, top + rise);
    for (let k = 0; k + 1 < plan.length; k++) {
      const [p, q] = [f.at(...plan[k], 0), f.at(...plan[k + 1], 0)];
      const wall = wallBetween(b, [p.x, p.z], [q.x, q.z], f.foot);
      const face = wall.f.face("front", 0);
      const n = Math.max(1, Math.round(wall.wide / 0.75));
      for (const [y0, y1] of floors) {
        slab(b, face, 0, y0, wall.wide, y0 + 0.45, 0.03, color);
        pane(face, [0, wall.wide], [y0 + 0.45, y1], [n, 2], color, 0.09);
      }
      const [a, c] = [p.clone(), q.clone()];
      a.y = c.y = f.foot + top + 0.05;
      const lean = face.out.clone().setY(1.2);
      b.tri(a, c, peak, lean, pale);
      for (let i = 0; i <= n; i++) {
        pipe(b, a.clone().lerp(c, i / n), peak, 0.03, color);
      }
      pipe(b, a, c, 0.06, color);
    }
  };
  /** A wall of stone standing on its own, level along the top. */
  const rough = (
    from: THREE.Vector3,
    to: THREE.Vector3,
    top: number,
    deep: number,
    skin: THREE.Color,
    lid: THREE.Color,
    thick = 0.4,
  ): void => {
    const long = Math.hypot(to.x - from.x, to.z - from.z);
    const [ux, uz] = [(to.x - from.x) / long, (to.z - from.z) / long];
    const [x, z] = [(from.x + to.x) / 2, (from.z + to.z) / 2];
    b.box(x, top - deep, z, ux, uz, long, thick, deep, skin);
    b.box(x, top, z, ux, uz, long, thick + 0.08, 0.08, lid);
  };

  // ---- the terrace of five ------------------------------------------------
  {
    const T = S.terrace;
    const {f, wide} = wallBetween(b, T.left, T.right, T.foot);
    const each = wide / T.paint.length;
    const {deep, lane, eave, rise} = T;
    const sea = f.face("front", 0);
    const street = f.face("back", deep);
    const ends = [f.face("left", 0), f.face("right", wide)];
    const orange = new Paint(0xb0683c, LAYER.brick);
    bar(b, sea, 0, low, wide, eave, 0, purple);
    const ridge = eave + rise;
    ends.forEach((face, k) => {
      const skin = k ? purple : render(T.paint[0]);
      bar(b, face, 0, low, deep, eave, 0, skin);
      b.tri(
        face.at(0, eave, 0),
        face.at(deep, eave, 0),
        face.at(deep / 2, ridge, 0),
        face.out,
        skin,
      );
      const at = k ? [2.2, 6.4] : [4.4];
      const rows: ReadonlyArray<Span> = [
        [3.2, 1.55],
        [5.8, 1.3],
      ];
      for (const [sill, tall] of rows) {
        for (const u of at) {
          lights(face, white, white, [[u, sill, 0.95, tall]]);
        }
      }
    });
    f.pitched({
      u0: 0,
      u1: wide,
      d0: 0,
      d1: deep,
      eave,
      ridge,
      along: "u",
      wall: purple,
      roof: () => kit.roof(),
      over: 0.12,
      trim: white,
      deep: -eave,
    });
    T.paint.forEach((color, k) => {
      const u0 = each * k;
      const skin = render(color);
      bar(b, street, u0, low + 1, u0 + each, eave, 0.02, skin);
      // The lane climbs along it, and every door is at its own height.
      const out = f.at(u0 + 1.3, deep + 0.4, 0);
      const y = Math.max(1.6, lie(out.x, out.z) - f.foot) + 0.1;
      const proud = kit.lift(street, 0.03);
      slab(b, proud, u0 + 0.68, y - 0.6, u0 + 1.92, y + 2.5, 0.05, white);
      panelled(
        b,
        kit.lift(street, 0.06),
        u0 + 1.3,
        y,
        0.9,
        2,
        flat(T.doors[k]),
      );
      f.box(u0 + 1.3, deep + 0.35, y + 2.45, 1.5, 0.7, 0.12, inky);
      lights(proud, white, white, [
        [u0 + 4.3, Math.max(lane + 0.7, y + 0.6), 1, 1.45],
        [u0 + 1.3, 5.75, 0.95, 1.35],
        [u0 + 4.3, 5.75, 0.95, 1.35],
      ]);
      // Two and two to the water, and a door out to the garden.
      const [a, c] = [u0 + 1.6, u0 + 4.7];
      lights(sea, white, white, [
        [a, 5.8, 0.9, 1.3],
        [c, 5.8, 0.9, 1.3],
      ]);
      if (k === 0 || k === 4) {
        lights(sea, white, white, [
          [a, 3.15, 0.9, 1.6],
          [c, 3.15, 0.95, 1.6],
          [c, 0.75, 1, 1.1],
        ]);
        pane(sea, [a - 0.6, a + 0.6], [0.05, 2.1], [2, 3], white);
      } else if (k === 2) {
        // Boarded in dark slats, with a sheet of glass on each floor.
        const slats = flat(0x4a4038);
        const box: Span = [u0 + 0.5, u0 + each - 0.4];
        block(b, f, box, [-3, 0], [low, 5.45], slats);
        const front = f.face("front", -3);
        pane(front, [box[0] + 0.5, box[1] - 0.3], [3.1, 4.7], [2, 1], black);
        pane(front, [box[0] + 0.5, box[1] - 0.3], [0.1, 2.1], [3, 1], black);
        const lit = flat(0x6b5d50);
        for (const face of [
          front,
          f.face("left", box[0]),
          f.face("right", box[1]),
        ]) {
          const run: Span = face === front ? box : [-3, 0];
          for (let y0 = 2.25; y0 < 5.4; y0 += 0.16) {
            if (face !== front || y0 < 3 || y0 > 4.75) {
              slab(b, face, run[0], y0, run[1], y0 + 0.08, 0.05, lit);
            }
          }
        }
      } else {
        glassRoom(
          f,
          [u0 + 0.7, u0 + each - 0.5],
          3,
          [
            [0, 2.35],
            [2.5, 4.75],
          ],
          1,
          white,
        );
      }
      stack(f, u0 + 0.1, deep / 2, ridge, [0.6, 1.25, 0.75], orange, 4);
    });
    stack(f, wide - 0.3, deep / 2, ridge, [0.6, 1.5, 0.9], stone, 4);
    rooflight(f, each * 3.6, [deep, eave, rise], 0.45);

    // The blue shed and the glass room at the lane end.
    const blue = render(0x1f4fb4);
    block(b, f, [-3.9, -0.02], [4.6, deep], [low, 4.7], blue, inky);
    glassRoom(f, [-3.9, -0.2], 1, [[0, 2.1]], 0.9, white);
    block(b, f, [-3.9, -0.02], [0, 4.6], [low, 2.1], render(0xeceae2), inky);

    // Gardens, with a wall between each and the next.
    const edge = -6.1;
    for (let k = 0; k <= 5; k++) {
      const u = k === 0 ? -4.4 : each * k;
      rough(
        f.at(u, edge, 0),
        f.at(u, k ? 0 : deep, 0),
        f.foot + (k ? 1 : 2.9),
        k ? 1.6 : 4,
        k === 4 ? white : rubble,
        k === 4 ? white : cope,
        0.25,
      );
    }
    rough(
      f.at(-4.4, edge, 0),
      f.at(wide, edge, 0),
      f.foot + 0.75,
      1.9,
      rubble,
      cope,
    );
    // Up from the last garden to the Walk.
    rough(
      f.at(wide + 0.2, 0, 0),
      f.at(wide + 0.2, edge, 0),
      f.foot + 0.75,
      1.9,
      rubble,
      cope,
    );
    for (let k = 0; k < 26; k++) {
      const u = -3.8 + random() * (each * 2 + 3);
      const d = edge + 0.7 + random() * 1.9;
      const r = 0.45 + random() * 0.55;
      bunch(b, f.at(u, d, r * 0.6), [r, r, r], random, 0.12);
    }
    for (let k = 0; k < 7; k++) {
      const p = f.at(each * 4 + 0.5 + k * 0.85, edge + 0.55, 0.3);
      bunch(b, p, [0.35, 0.35, 0.3], random, 0.7);
    }

    const {from, to, wide: out} = T.jetty;
    const deck = flat(0x9ba1a3);
    const mid = edge - 0.3 - out / 2;
    f.box((from + to) / 2, mid, 0.05, to - from, out, 0.12, deck);
    const posts = Math.round((to - from) / 1.8);
    for (let k = 0; k <= posts; k++) {
      const u = from + ((to - from) * k) / posts;
      for (const d of [edge - 0.4, edge - 0.3 - out]) {
        const tall = d < mid ? 1.15 : 0;
        pipe(b, f.at(u, d, -5), f.at(u, d, tall), 0.05, steel);
      }
      pipe(
        b,
        f.at(u, edge - 0.4, -1.6),
        f.at(u, edge - 0.3 - out, -0.1),
        0.03,
        steel,
      );
    }
    for (const y of [0.6, 1.1]) {
      const d = edge - 0.3 - out;
      pipe(b, f.at(from, d, y), f.at(to, d, y), 0.03, steel);
    }
  }

  // ---- across the lane from it --------------------------------------------
  {
    const dash = new Paint(0xb3a68c, LAYER.pebbledash);
    const H = S.laneHouse;
    const [eave, rise] = [5.2, 2.9];
    const {f, face, wide} = house(H.left, H.right, H.deep, eave, rise, dash);
    const y = step(f, 7) + 0.1;
    slab(b, face, 6.2, y - 0.3, 7.8, y + 2.75, 0.09, white);
    panelled(b, kit.lift(face, 0.07), 7, y, 0.95, 2.1, white, 3);
    lights(face, white, white, [
      [1.6, 0.75, 0.95, 1.6],
      [4.3, 0.75, 0.95, 1.6],
      [10.6, 0.75, 0.95, 1.5],
      [1.6, 3.35, 0.95, 1.5],
      [4.3, 3.35, 0.95, 1.5],
      [7, 3.35, 0.95, 1.5],
      [10.6, 3.35, 0.95, 1.5],
    ]);
    const end = f.face("left", 0);
    lights(end, white, dash, [
      [2.2, 3.3, 1.05, 1.2],
      [5.9, 3.3, 0.8, 1.1],
    ]);
    stack(f, 0.4, H.deep / 2, eave + rise, [0.6, 1.2, 0.6], dash, 2);
    stack(f, wide - 0.4, H.deep / 2, eave + rise, [0.6, 1.2, 0.6], dash, 2);
    rooflight(f, 4.4, [H.deep, eave, rise], 0.45);
    rooflight(f, 6.6, [H.deep, eave, rise], 0.45);
    // Boarded gates, from its corner to the garden wall.
    const boards = flat(0xb9b3aa);
    for (let k = 0; k < 3; k++) {
      f.box(-1 - k * 1.85, 1, low, 1.8, 0.12, 2.3 - low, boards);
      f.box(-1.92 - k * 1.85, 1, low, 0.12, 0.2, 2.4 - low, steel);
    }

    const T = S.tinStore;
    const lime = new Paint(0xe4e0d4, LAYER.stone);
    const rust = new Paint(0xb84a26, LAYER.corrugated);
    const store = wallBetween(
      b,
      T.left,
      T.right,
      Math.max(lie(...T.left), lie(...T.right)) + 0.05,
    );
    const g = store.f;
    block(b, g, [0, store.wide], [0, T.deep], [low, 4.3], lime);
    g.pitched({
      u0: 0,
      u1: 4,
      d0: 0,
      d1: T.deep,
      eave: 4.3,
      ridge: 6.7,
      along: "u",
      wall: lime,
      roof: () => kit.roof(),
      over: 0.1,
      trim: black,
      deep: 0,
    });
    hipped(
      b,
      g,
      [4.1, store.wide],
      [0, T.deep],
      4.35,
      6.7,
      0.2,
      rust,
      rust,
      random,
    );
    const front = g.face("front", 0);
    const navy = new Paint(0x2b3c78, LAYER.boards);
    const grey = new Paint(0x8b8478, LAYER.boards);
    for (const [u, w, h, skin] of [
      [2, 2.7, 2.2, navy],
      [6.6, 1.5, 2.1, grey],
      [9.4, 2.3, 2.2, grey],
      [13.2, 2.3, 2.2, grey],
    ] as const) {
      const foot = step(g, u);
      slab(b, front, u - w / 2, foot, u + w / 2, foot + h, 0.05, skin);
      slab(
        b,
        front,
        u - w / 2 - 0.15,
        foot + h,
        u + w / 2 + 0.15,
        foot + h + 0.2,
        0.07,
        grey,
      );
    }
    for (const u of [2, 6.6, 10.5]) {
      pane(front, [u - 0.5, u + 0.5], [2.75, 3.75], [2, 1], grey);
    }
  }

  // ---- Ard na Lir ---------------------------------------------------------
  {
    const A = S.ardNaLir;
    const {f} = wallBetween(b, A.left, A.right, A.foot);
    const wall = render(0xf4f4f1);
    const lead = flat(0x8f979c);
    const amber = render(0xe0a020);
    const front = f.face("front", 0);
    const side = f.face("right", 13);
    const road = f.face("left", 0.2);
    // The bottom floor, set back under the one above it.
    block(b, f, [0.2, 13], [0, 20], [low, 2.9], wall);
    pane(front, [1.2, 4.6], [0.3, 2.5], [3, 1], black);
    slab(b, front, 4.9, 0, 7.2, 2.9, 0.03, amber);
    pane(front, [7.6, 12], [0.3, 2.5], [4, 1], black);
    pane(side, [1.5, 6.5], [0.1, 2.5], [4, 1], black);
    pane(side, [8, 13.5], [0.1, 2.5], [4, 1], black);
    slab(b, road, 2, 0, 12, 2.6, 0.03, amber);
    pane(kit.lift(road, 0.04), [6, 8.5], [0.4, 2.2], [2, 1], black);
    // The middle one: a long white box with deep openings in it.
    block(b, f, [-0.7, 13.6], [-1.6, 20], [2.9, 6], wall, lead);
    const mid = f.face("front", -1.6);
    slab(b, mid, 0, 3.4, 4.2, 5.5, 0.02, timber);
    pane(kit.lift(mid, 0.03), [1.6, 4], [3.5, 5.4], [2, 1], black);
    pane(mid, [5.2, 8.8], [3.4, 5.6], [3, 1], black);
    slab(b, mid, 9.7, 3.4, 13, 5.5, 0.02, timber);
    pane(kit.lift(mid, 0.03), [10.2, 12.8], [3.5, 5.4], [2, 1], black);
    const east = f.face("right", 13.6);
    pane(east, [-1, 4], [3.4, 5.6], [3, 1], black);
    pane(east, [5.5, 11], [3.4, 5.6], [4, 1], black);
    pane(east, [13, 18], [3.4, 5.6], [3, 1], black);
    const north = f.face("left", -0.7);
    pane(north, [12, 15.5], [3.5, 5.3], [3, 1], black);
    slab(b, north, 1.5, 5.45, 11, 6, 0.04, amber);
    // The top one is all glass, back behind a terrace.
    block(b, f, [2.4, 12.6], [4.4, 19], [6, 8.6], wall, lead);
    pane(f.face("front", 4.4), [2.6, 12.4], [6.1, 8.4], [6, 1], black);
    pane(f.face("right", 12.6), [4.6, 13], [6.1, 8.4], [6, 1], black);
    pane(f.face("left", 2.4), [4.6, 9], [6.1, 8.4], [3, 1], black);
    f.box(7.4, 11.2, 8.6, 12.4, 17.6, 0.35, wall);
    f.box(7.4, 11.2, 8.95, 12, 17.2, 0.06, lead);
    glassRail(f, [-0.5, 13.4], -1.4, 6);
    for (const u of [-0.5, 13.4]) {
      pipe(b, f.at(u, -1.4, 7.07), f.at(u, 4.4, 7.07), 0.03, steel);
    }
    // Yellow steps down to the lawn.
    for (let k = 0; k < 9; k++) {
      f.box(14.3, 6 + k * 0.3, low, 1.1, 0.3, 2.7 - k * 0.3 - low, amber);
    }
  }

  // ---- the Kipper House ---------------------------------------------------
  {
    const K = S.kipper;
    const {f, wide} = wallBetween(b, K.left, K.right, K.foot);
    const {deep} = K;
    const [first, eave] = [2.65, 5.3];
    block(b, f, [0, wide], [0, deep], [low, first], rubble, null);
    block(b, f, [0, wide], [0, deep], [first, eave], purple, null);
    hipped(b, f, [0, wide], [0, deep], eave, 8.2, 0.35, roofing, white, random);
    const west = f.face("front", 0);
    lights(west, white, white, [
      [1.7, 3.6, 0.75, 1.1],
      [4.4, 3.6, 0.75, 1.1],
      [7.1, 3.6, 0.75, 1.1],
      [4.4, 1.05, 0.75, 0.95],
      [7.1, 1.05, 0.75, 0.95],
    ]);
    pane(west, [1, 2.7], [1, 2.1], [4, 3], white);
    pane(west, [11.9, 13.9], [3.3, 4.7], [4, 3], white);
    const east = f.face("back", deep);
    lights(east, white, white, [
      [3, 3.6, 0.8, 1.1],
      [6.5, 3.6, 0.8, 1.1],
      [10, 3.6, 0.8, 1.1],
    ]);
    // The glazed end over the water, wrapped round both its corners.
    const sea = f.face("right", wide);
    block(
      b,
      f,
      [wide - 2.4, wide + 0.35],
      [-0.35, deep + 0.35],
      [first + 0.1, eave - 0.1],
      white,
      null,
    );
    pane(f.face("right", wide + 0.35), [0, deep], [3.5, 5], [9, 2], white);
    for (const way of ["front", "back"] as const) {
      const face = f.face(way, way === "front" ? -0.35 : deep + 0.35);
      pane(face, [wide - 2.2, wide + 0.2], [3.5, 5], [3, 2], white);
    }
    pane(sea, [1.5, 5.5], [0.1, 2.3], [5, 3], flat(0x9cc4bd));
    pane(sea, [6.2, 9], [0.1, 2.3], [3, 3], white);
    const end = wide + 3.2;
    f.box(wide + 1.7, deep / 2, -0.18, 3.2, deep, 0.2, stone);
    const glass = f.face("right", end);
    bar(b, glass, 0, 0.05, deep, 1, 0, pale);
    bar(b, f.face("left", end), 0, 0.05, deep, 1, 0, pale);
    pipe(b, f.at(end, 0, 1.05), f.at(end, deep, 1.05), 0.03, steel);
    for (let k = 0; k <= 6; k++) {
      const d = (deep * k) / 6;
      pipe(b, f.at(end, d, 0), f.at(end, d, 1.05), 0.03, steel);
    }
  }

  // ---- the Harbour Bar ----------------------------------------------------
  {
    const H = S.harbourBar;
    const red = render(0xa34c3b);
    const cream = flat(0xf3efe4);
    const [eave, top] = [5.2, 7.5];
    const {f, face, wide} = house(H.left, H.right, H.deep, eave, 1, red, {
      hollow: true,
    });
    block(b, f, [0, wide], [0, H.deep], [low, eave], red, null);
    f.box(wide / 2, -0.05, eave - 0.02, wide + 0.2, 0.3, 0.14, cream);
    // The top floor leans back in slates, like a hat.
    block(b, f, [0.02, wide - 0.02], [0.5, H.deep], [eave, top], inky, null);
    b.quad(
      f.at(0, -0.1, eave + 0.1),
      f.at(wide, -0.1, eave + 0.1),
      f.at(wide, 0.55, top),
      f.at(0, 0.55, top),
      f.front.clone().setY(0.3),
      inky,
    );
    f.pitched({
      u0: 0,
      u1: wide,
      d0: 0.5,
      d1: H.deep,
      eave: top,
      ridge: top + 1.3,
      along: "u",
      wall: inky,
      roof: () => kit.roof(),
      over: 0.1,
      trim: black,
      deep: 0,
    });
    const [u0, u1] = [4.6, 7.2];
    block(b, f, [u0, u1], [-0.15, 2.5], [eave + 0.1, top + 0.1], inky);
    pane(
      f.face("front", -0.15),
      [u0 + 0.2, u1 - 0.2],
      [5.4, 7.4],
      [3, 1],
      white,
    );
    lights(f.face("front", 0.05), white, white, [[2, 5.9, 0.9, 1]]);
    f.box(5.9, -0.7, eave, 2.8, 1.2, 0.12, cream);
    for (let k = 0; k <= 14; k++) {
      const u = 4.5 + k * 0.2;
      pipe(b, f.at(u, -1.25, eave), f.at(u, -1.25, eave + 0.95), 0.012, black);
    }
    pipe(b, f.at(4.5, -1.25, 6.15), f.at(7.3, -1.25, 6.15), 0.025, black);
    lights(face, white, cream, [
      [1.6, 0.75, 1, 1.45],
      [1.6, 3.35, 0.95, 1.4],
      [4.6, 3.35, 0.95, 1.4],
      [7.3, 3.35, 0.95, 1.4],
    ]);
    slab(b, face, 3.75, step(f, 4.4), 5.05, 2.45, 0.06, cream);
    panelled(b, kit.lift(face, 0.05), 4.4, 0.1, 0.95, 2.05, flat(0x1f2a2c));
    // One square bay, by the door.
    block(b, f, [6.1, 8.3], [-0.7, 0], [low, 2.5], cream, inky);
    pane(f.face("front", -0.7), [6.2, 8.2], [0.9, 2.3], [3, 2], white);
    letter(
      face,
      "The Harbour Bar",
      wide / 2,
      2.9,
      0.06,
      [6.4, 0.62],
      white,
      flat(0xa34c3b),
    );
    stack(f, 0.4, 5.6, top + 1.3, [0.7, 1.4, 0.7], white, 3);
    // The garden wall in front, red with a white rail let into it.
    const y = f.foot;
    rough(f.at(-0.3, -6.2, 0), f.at(9.6, -5, 0), y + 0.9, 2, red, cream, 0.3);
    rough(f.at(-0.3, -6.2, 0), f.at(-0.3, 0, 0), y + 0.9, 2, red, cream, 0.3);
    for (let k = 0; k < 9; k++) {
      const p = f.at(0.8 + random() * 7.6, -4.4 + random() * 2.4, 0.4);
      const r = 0.4 + random() * 0.4;
      bunch(b, p, [r, r, r], random, 0.1);
    }
  }

  // ---- the clapboard house next to it -------------------------------------
  {
    const C = S.clapboard;
    const board = new Paint(0xf4f4f0, LAYER.boards);
    const sky = render(0xc3d3e2);
    const navy = flat(0x2c3a52);
    const [eave, rise] = [5.2, 2.7];
    const {f, wide} = wallBetween(b, C.left, C.right, lie(...C.right) + 0.95);
    // The end towards the road is a house of its own, gable on.
    f.pitched({
      u0: 0,
      u1: 5.4,
      d0: 0.6,
      d1: C.deep,
      eave,
      ridge: eave + rise,
      along: "d",
      wall: board,
      roof: () => kit.roof(),
      over: 0.12,
      trim: white,
      deep: -low,
    });
    f.pitched({
      u0: 5.4,
      u1: wide,
      d0: 3.4,
      d1: C.deep - 1,
      eave,
      ridge: eave + 2.3,
      along: "u",
      wall: render(0xf4f4f0),
      roof: () => kit.roof(),
      over: 0.1,
      trim: black,
      deep: -low,
    });
    const gable = f.face("front", 0.6);
    const road = f.face("left", 0);
    lights(gable, white, navy, [
      [1.5, 0.8, 0.85, 1.2],
      [3.9, 0.8, 0.85, 1.2],
      [1.5, 3.4, 0.85, 1.2],
      [3.9, 3.4, 0.85, 1.2],
    ]);
    for (const u of [3.2, 6.4, 9.8]) {
      for (const sill of [0.8, 3.4]) {
        lights(road, white, white, [[u, sill, 1, 1.15]]);
        slab(b, road, u - 0.85, sill, u - 0.58, sill + 1.15, 0.06, navy);
        slab(b, road, u + 0.58, sill, u + 0.85, sill + 1.15, 0.06, navy);
      }
    }
    // A gallery of windows upstairs, over a veranda on white posts, and the
    // whole of it on a pale blue wall with steps up at one end.
    block(b, f, [5.4, wide], [0.4, 3.4], [2.7, 3.55], sky, white);
    pane(f.face("front", 0.4), [5.5, wide - 0.1], [3.55, 4.9], [6, 1], white);
    pane(f.face("right", wide), [0.5, 3.3], [3.55, 4.9], [2, 1], white);
    b.quad(
      f.at(5.3, 0.1, 4.95),
      f.at(wide + 0.1, 0.1, 4.95),
      f.at(wide + 0.1, 3.5, 5.5),
      f.at(5.3, 3.5, 5.5),
      f.front.clone().setY(5),
      flat(0x9a9c9e),
    );
    for (let k = 0; k <= 4; k++) {
      const u = 5.6 + ((wide - 5.8) * k) / 4;
      f.box(u, 0.6, 0, 0.13, 0.13, 2.7, white);
    }
    const under = f.face("front", 3.4);
    pane(under, [6.2, 8.8], [0.1, 2.2], [3, 1], white);
    pane(under, [10, 12.8], [0.1, 2.2], [3, 1], white);
    block(b, f, [3.2, wide], [-1.6, 0.6], [low - 1, 0], sky, stone);
    block(b, f, [5.4, wide], [0.6, 3.4], [-0.3, 0], sky, stone);
    for (let k = 0; k <= 26; k++) {
      const u = 3.3 + ((wide - 3.4) * k) / 26;
      pipe(b, f.at(u, -1.5, 0), f.at(u, -1.5, 0.95), 0.013, black);
    }
    pipe(b, f.at(3.3, -1.5, 0.95), f.at(wide, -1.5, 0.95), 0.025, black);
    for (let k = 0; k < 7; k++) {
      f.box(3 - k * 0.28, -1.1, low - 1, 0.3, 1, 0.9 - low - k * 0.17, sky);
    }
    stack(f, 2.7, C.deep - 0.4, eave + rise, [1.2, 0.6, 0.6], white, 2);
  }

  // ---- Corafinne ----------------------------------------------------------
  {
    const C = S.corafinne;
    const {f} = wallBetween(b, C.left, C.right, C.foot);
    const zinc = new Paint(0x2c2f35, LAYER.boards);
    const seam = new Paint(0x8d949b, LAYER.corrugated);
    const blue = render(0x9ca3ae);
    const dark = flat(0x1c1e22);
    const [first, top] = [2.7, 6.1];
    block(b, f, [1, 17.3], [1.3, 11.9], [low, first], blue, null);
    block(b, f, [0, 17.3], [0, 11.9], [first, top], zinc, null);
    b.quad(
      f.at(0, 0, first),
      f.at(17.3, 0, first),
      f.at(17.3, 1.4, first),
      f.at(0, 1.4, first),
      {x: 0, y: -1, z: 0},
      dark,
    );
    // The roof is one shallow slope of pale standing seams, up to the front.
    for (let k = 0; k < 11; k++) {
      const [u0, u1] = [-0.2 + k * 1.61, 1.41 + k * 1.61];
      b.quad(
        f.at(u0, -0.3, top + 0.62),
        f.at(u1, -0.3, top + 0.62),
        f.at(u1, 12.1, top + 0.05),
        f.at(u0, 12.1, top + 0.05),
        {x: 0, y: 1, z: 0},
        seam,
      );
      pipe(
        b,
        f.at(u0, -0.3, top + 0.65),
        f.at(u0, 12.1, top + 0.08),
        0.03,
        steel,
      );
    }
    const front = f.face("front", 0);
    slab(b, front, -0.2, top - 0.02, 17.5, top + 0.62, 0.3, dark);
    for (const way of ["left", "right"] as const) {
      const face = f.face(way, way === "left" ? 0 : 17.3);
      b.tri(
        face.at(0, top, 0),
        face.at(11.9, top, 0),
        face.at(0, top + 0.6, 0),
        face.out,
        zinc,
      );
    }
    pane(front, [3.6, 13.8], [first + 0.35, top - 0.35], [4, 1], dark, 0.12);
    pane(front, [14.8, 16.6], [first + 0.5, top - 0.2], [1, 1], dark);
    const west = f.face("left", 0);
    pane(west, [2.4, 3.7], [3.6, 5], [1, 1], pale);
    pane(west, [7.6, 9.2], [3.2, 6], [1, 1], pale);
    const under = f.face("front", 1.3);
    for (const u of [2.6, 5, 6.4]) {
      pane(under, [u - 0.3, u + 0.3], [0.2, 2.3], [1, 1], dark);
    }
    pane(under, [9, 11], [0.2, 2.3], [2, 1], dark);
    pane(under, [12.4, 14.6], [1.3, 2.2], [2, 1], dark);
    // The lower end: grey stone, a terrace on it, and a hall of glass.
    const slab2 = new Paint(0x8b8f93, LAYER.stacked);
    block(b, f, [17.3, 23.3], [5, 11.9], [low, 5.2], slab2, seam);
    pane(f.face("front", 5), [17.7, 20.4], [0.1, 4.9], [2, 2], dark);
    f.box(20.4, 3.2, 2.5, 6, 3.6, 0.2, stone);
    glassRail(f, [17.5, 23.3], 1.5, 2.7);
    // Its garden: flags, gravel and a great many plants in reds and greens.
    for (let k = 0; k < 34; k++) {
      const [u, d] = [random() * 23, -1.5 - random() * 6];
      const p = f.at(u, d, 0);
      const road = streets.at(p.x, p.z);
      if (road && road.d < 1.6) {
        continue;
      }
      const r = 0.35 + random() * 0.5;
      p.y = lie(p.x, p.z) + r * 0.6;
      const reds = k % 3 ? undefined : [0xb5402a, 0xd46a2c];
      bunch(b, p, [r, r, r], random, k % 3 ? 0.08 : 0.6, reds);
    }
  }

  // ---- Oceanbreeze --------------------------------------------------------
  {
    const O = S.oceanbreeze;
    const {f} = wallBetween(b, O.left, O.right, O.foot);
    const wall = render(0xf4f4f1);
    const deck = timber;
    const steelwork = flat(0x33373d);
    const wing = (
      [u0, u1]: Span,
      [d0, d1]: Span,
      eave: number,
      rise: number,
      floors: ReadonlyArray<number>,
      bays: number,
    ): void => {
      f.pitched({
        u0,
        u1,
        d0,
        d1,
        eave,
        ridge: eave + rise,
        along: "u",
        wall,
        roof: () => inky,
        over: 0.05,
        trim: black,
        deep: -low,
      });
      const front = f.face("front", d0);
      // Black slates down the front above the bottom floor, between white
      // ends that stand out past them.
      slab(b, front, u0 + 0.5, floors[1], u1 - 0.5, eave - 0.05, 0.04, inky);
      for (const u of [u0 + 0.2, u1 - 0.2]) {
        f.box(u, d0 - 0.4, low, 0.4, 0.9, eave + 0.3 - low, wall);
      }
      const lifted = kit.lift(front, 0.05);
      floors.forEach((y, level) => {
        const room = (u1 - u0 - 1.2) / bays;
        for (let k = 0; k < bays; k++) {
          const u = u0 + 0.6 + room * (k + 0.5);
          const half = k % 2 ? 0.95 : 0.55;
          pane(
            lifted,
            [u - half, u + half],
            [y + 0.1, y + 2.15],
            [half > 0.6 ? 2 : 1, 1],
            black,
          );
        }
        if (level > 0) {
          const mid = (u0 + u1) / 2;
          f.box(mid, d0 - 0.95, y - 0.28, u1 - u0 + 0.7, 1.9, 0.16, steelwork);
          f.box(mid, d0 - 0.95, y - 0.12, u1 - u0 + 0.8, 2, 0.12, deck);
          glassRail(f, [u0 - 0.3, u1 + 0.3], d0 - 1.85, y);
        }
      });
      // To the road: plain white, with a few windows.
      const back = f.face("back", d1);
      const y = floors[floors.length - 1];
      for (let k = 0; k < bays - 1; k++) {
        const u = u0 + ((u1 - u0) * (k + 0.5)) / (bays - 1);
        pane(back, [u - 0.7, u + 0.7], [y + 0.7, y + 1.9], [2, 1], black);
      }
      for (let k = 0; k < bays; k++) {
        const u = u0 + ((u1 - u0) * (k + 0.5)) / bays;
        rooflight(f, u, [d0 + d1, eave, rise], 0.62);
      }
      stack(
        f,
        u0 < 5 ? u0 + 0.5 : u1 - 0.5,
        (d0 + d1) / 2,
        eave + rise,
        [0.7, 1.5, 0.9],
        wall,
        2,
      );
    };
    wing([0, 9], [0, 9.6], 5.3, 2.8, [0, 2.7], 3);
    wing([10.7, 23.4], [-4.6, 7.4], 7.9, 2.6, [0, 2.7, 5.4], 4);
    // The stairs between them are in a tower of glass.
    block(b, f, [9, 10.7], [-1, 8.4], [low, 8.6], steelwork);
    for (const way of ["front", "back"] as const) {
      const face = f.face(way, way === "front" ? -1 : 8.4);
      pane(face, [9.05, 10.65], [0.1, 8.5], [2, 7], flat(0x4c6d84), 0.05);
    }
  }

  // ---- the orange cottage and the turquoise one ---------------------------
  {
    const O = S.orangeRow;
    const orange = render(0xf08a1c);
    const blue = render(0x2bacc4);
    const red = flat(0xb0342a);
    const {f, face, wide} = house(O.left, O.right, O.deep, 5, 2, blue, {
      hollow: true,
    });
    const cut = 5.4;
    f.pitched({
      u0: 0,
      u1: cut,
      d0: 0,
      d1: O.deep,
      eave: 2.8,
      ridge: 5.2,
      along: "u",
      wall: orange,
      roof: () => kit.roof(),
      over: 0.12,
      trim: black,
      deep: -low,
    });
    kit.skirt(face, 0, wide, black);
    lights(face, red, orange, [[2.7, 0.95, 1.1, 0.95]], {panes: [3, 2]});
    lights(f.face("left", 0), red, orange, [
      [1.9, 0.9, 0.7, 0.8],
      [4.8, 0.9, 0.7, 0.8],
    ]);
    // The other has a slope of black slates for its top floor.
    block(b, f, [cut, wide], [0, O.deep], [low, 2.55], blue, null);
    const [d0, d1, top] = [0.55, O.deep - 0.55, 5];
    for (const [near, far, out] of [
      [-0.15, d0, f.front],
      [O.deep + 0.15, d1, f.back],
    ] as const) {
      b.quad(
        f.at(cut, near, 2.5),
        f.at(wide, near, 2.5),
        f.at(wide, far, top),
        f.at(cut, far, top),
        out.clone().setY(0.25),
        inky,
      );
    }
    f.pitched({
      u0: cut,
      u1: wide,
      d0,
      d1,
      eave: top,
      ridge: 6.6,
      along: "u",
      wall: blue,
      roof: () => kit.roof(),
      over: 0.1,
      trim: black,
      deep: -2.5,
    });
    for (const u of [cut, wide]) {
      const end = f.face(u === cut ? "left" : "right", u);
      bar(b, end, 0.2, 2.5, O.deep - 0.2, 3.7, -0.01, blue);
    }
    for (const u of [7.4, 10.3, 13.2]) {
      block(b, f, [u - 0.62, u + 0.62], [-0.02, 1], [3.1, 4.6], white);
      pane(
        f.face("front", -0.02),
        [u - 0.5, u + 0.5],
        [3.2, 4.5],
        [1, 2],
        white,
      );
    }
    panelled(b, face, 9.4, step(f, 9.4) + 0.05, 0.9, 2, flat(0x25282c));
    lights(face, black, blue, [
      [7.4, 0.9, 0.8, 0.95],
      [12.4, 0.9, 0.6, 0.8],
    ]);
    // To the garden: a balcony with a stair down from it.
    const back = f.face("back", O.deep);
    pane(back, [8, 11.4], [0.1, 2.2], [4, 1], white);
    const upper = f.face("back", O.deep + 0.1);
    pane(upper, [8.4, 11.2], [2.8, 4.7], [3, 1], white);
    f.box(9.8, O.deep + 0.8, 2.5, 4, 1.6, 0.14, white);
    for (let k = 0; k <= 16; k++) {
      const u = 7.9 + k * 0.24;
      const d = O.deep + 1.55;
      pipe(b, f.at(u, d, 2.6), f.at(u, d, 3.6), 0.015, white);
    }
    pipe(
      b,
      f.at(7.9, O.deep + 1.55, 3.62),
      f.at(11.74, O.deep + 1.55, 3.62),
      0.03,
      white,
    );
  }

  // ---- the old store on the western point ---------------------------------
  {
    const P = S.store;
    const cream = render(0xf1e7c3);
    const eave = 5.2;
    const {f, face, wide} = house(P.left, P.right, P.deep, eave, 3, cream, {
      hollow: true,
    });
    block(b, f, [0, wide], [0, P.deep], [low, eave], cream, null);
    hipped(
      b,
      f,
      [0, wide],
      [0, P.deep],
      eave,
      8.2,
      0.22,
      roofing,
      black,
      random,
    );
    const count = 11;
    for (let k = 0; k < count; k++) {
      const u = (wide * (k + 0.5)) / count;
      lights(face, white, cream, [[u, 3.35, 0.9, 1.25]]);
      if (k !== 5) {
        lights(face, white, cream, [[u, 0.85, 0.9, 1.35]]);
      }
      if (k % 2) {
        lights(f.face("back", P.deep), white, cream, [[u, 3.35, 0.9, 1.2]]);
      }
    }
    slab(b, face, wide / 2 - 0.85, -0.1, wide / 2 + 0.85, 2.7, 0.1, stone);
    panelled(b, kit.lift(face, 0.08), wide / 2, 0.02, 1.15, 2.2, black);
    const oxblood = flat(0x7d2f2a);
    const turn = Math.atan2(-f.right.z, f.right.x);
    for (const u of [wide / 2 - 2.6, wide / 2 + 2.6]) {
      const p = f.at(u, -0.7, 0);
      p.y = lie(p.x, p.z);
      bench(b, p, turn, oxblood);
    }
    for (const u of [wide / 2 - 1.3, wide / 2 + 1.3, 4.7, wide - 4.7]) {
      const p = f.at(u, -0.45, 0);
      p.y = lie(p.x, p.z) + 0.4;
      bunch(b, p, [0.4, 0.45, 0.35], random, 0.2);
    }
  }

  // ---- the boathouse by the dock ------------------------------------------
  {
    const P = S.boathouse;
    const {f, face} = house(P.left, P.right, P.deep, 3.1, 3, rubble);
    const oxide = new Paint(0x9c2f2a, LAYER.boards);
    slab(b, face, 3.6, -0.3, 7.4, 2.75, 0.06, oxide);
    for (const u of [3.6, 5.5, 7.4]) {
      slab(b, face, u - 0.06, -0.3, u + 0.06, 2.8, 0.1, oxide);
    }
    slab(b, face, 3.3, 2.75, 7.7, 3.02, 0.09, stone);
    quoins(b, face, 0, -0.3, 3, 1, stone);
    quoins(b, face, 13.2, -0.3, 3, -1, stone);
    slab(b, f.face("right", 13.29), 3.6, 0, 5.2, 2.2, 0.06, oxide);
  }

  // ---- the brick house ----------------------------------------------------
  {
    const P = S.brickHouse;
    const [eave, rise] = [5.2, 2.6];
    const {f, face, wide} = house(P.left, P.right, P.deep, eave, rise, brick, {
      trim: white,
    });
    slab(b, face, 0, 2.62, wide, 2.82, 0.05, flat(0x8a4536));
    for (const u of [2.7, wide / 2, wide - 2.7]) {
      pane(face, [u - 1.05, u + 1.05], [0.05, 2.15], [4, 4], white, 0.07);
      pane(face, [u - 0.85, u + 0.85], [3.2, 4.75], [4, 4], white, 0.07);
      slab(b, face, u - 1, 3.05, u + 1, 3.2, 0.12, white);
    }
    const back = f.face("back", P.deep);
    lights(back, white, white, [
      [2.6, 3.3, 1, 1.3],
      [7.8, 3.3, 1, 1.3],
      [13, 3.3, 1, 1.3],
      [2.6, 0.8, 1, 1.4],
      [13, 0.8, 1, 1.4],
    ]);
    panelled(b, back, 7.8, 0.05, 1, 2.1, flat(0x22304a));
    // A flat-topped room of white and glass on the garden end.
    block(b, f, [wide, wide + 2.6], [1, 5.6], [low, 2.7], white, inky);
    pane(f.face("right", wide + 2.6), [1.3, 5.3], [0.1, 2.3], [4, 1], black);
    pane(
      f.face("front", 1),
      [wide + 0.3, wide + 2.4],
      [0.1, 2.3],
      [2, 1],
      black,
    );
  }

  // ---- Raffeen ------------------------------------------------------------
  {
    const P = S.raffeen;
    const dash = render(0xd4d1c5);
    const [eave, rise] = [6.6, 2.6];
    const deep = 8.8;
    const {f, face, wide} = house(P.left, P.right, deep, eave, rise, dash);
    for (const u of [2.7, wide / 2, wide - 2.7]) {
      lights(face, white, dash, [
        [u, 0.9, 1.15, 2],
        [u, 4, 1.15, 1.8],
      ]);
    }
    const south = f.face("right", wide);
    lights(south, white, dash, [
      [2.6, 0.9, 1.1, 2],
      [6.2, 0.9, 1.1, 2],
      [2.6, 4, 1.1, 1.8],
      [6.2, 4, 1.1, 1.8],
    ]);
    for (const u of [0.45, wide - 0.45]) {
      stack(f, u, deep / 2, eave + rise, [0.8, 2.2, 1.2], stone, 4);
    }
    // Two lower wings behind it, one after the other.
    block(b, f, [2.6, wide - 0.2], [deep, 18], [low, 4.9], dash, null);
    hipped(
      b,
      f,
      [2.6, wide - 0.2],
      [deep - 1.5, 18],
      4.9,
      7.7,
      0.2,
      roofing,
      black,
      random,
    );
    const mid = f.face("right", wide - 0.2);
    lights(mid, white, dash, [
      [11, 0.9, 1, 1.6],
      [14.6, 0.9, 1, 1.6],
    ]);
    const buff = render(0xe2dacb);
    const [d0, d1] = [18.6, 26.6];
    const [u0, u1] = [1.2, 16];
    block(b, f, [u0, u1], [d0, d1], [low, 5], buff, null);
    hipped(b, f, [u0, u1], [d0, d1], 5, 8.4, 0.3, roofing, black, random);
    const sea = f.face("right", u1);
    slab(b, sea, d0 + 3.3, low, d1, 2.5, 0.05, rubble);
    pane(sea, [d0 + 1.4, d1 - 1], [2.95, 4.7], [8, 3], white, 0.07);
    slab(b, sea, d0 + 0.7, -0.2, d0 + 3.1, 2.3, 0.06, white);
    pane(kit.lift(sea, 0.06), [d1 - 2.4, d1 - 0.9], [0.7, 1.9], [3, 3], white);
    lights(f.face("back", d1), white, buff, [
      [4.5, 3.2, 0.95, 1.3],
      [8.5, 3.2, 0.95, 1.3],
      [12.5, 3.2, 0.95, 1.3],
    ]);
  }

  // ---- the hedges round the dock lawns ------------------------------------
  for (const line of S.hedges) {
    wallAlong(b, line, lie, 1, 0.75, leaves, null);
  }
  // Tubs by the brick house.
  for (const [x, z] of [
    [238.6, 190.6],
    [241.4, 197],
    [244.2, 203],
  ]) {
    const y = lie(x, z);
    drum(b, x, y, z, 0.26, 0.34, 0.45, 12, stone);
    bunch(b, {x, y: y + 0.75, z}, [0.35, 0.4, 0.35], random, 0.15);
  }

  group.add(b.tiles(townMaterial()));
  return {group, signs};
}
