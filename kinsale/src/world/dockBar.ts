import * as THREE from "three";
import {DOCK_BAR} from "../config";
import {Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import type {SignSpot} from "./buildings";
import {Face, Frame, bar, glaze} from "./frame";
import {Draw, houseKit} from "./houseKit";
import {block, slab, wallBetween} from "./openings";
import {barrel, bunch} from "./outside";
import {placard} from "./signs";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";
import {seats} from "./seats";

// The Dock, the pub at Castlepark with its name across the slates for the
// whole harbour to read, and what stands round it: the walled terrace in
// front, the marina's stone and slate building next door, and April Cottage
// over the way. Off Street View (2011 and 2017) and photographs from the
// terrace, the water and the air. The village behind is records in
// tools/survey/zz-dock.json.

type Span = readonly [number, number];

/** White capitals and nothing else, to lie on the slates. */
const onSlates: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#eceae2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${h * 0.95}px Arial, sans-serif`;
  ctx.fillText("THE  DOCK", w / 2, h * 0.54, w * 0.98);
};

const overShop: Draw = (ctx, w, h) => {
  ctx.fillStyle = "#f1efe8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#17181a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${h * 0.72}px Georgia, serif`;
  ctx.fillText("The Dock", w / 2, h * 0.53);
};

export function buildDockBar(streets: Streets): {
  group: THREE.Group;
  signs: Array<SignSpot>;
} {
  const lie = streets.top;
  const kit = houseKit(lie, 1016);
  const {b, group, signs} = kit;
  pub(kit);
  terrace(kit, lie);
  marina(kit, lie);
  cottage(kit, lie);
  group.add(b.tiles(townMaterial()));
  return {group, signs};
}

type Kit = ReturnType<typeof houseKit>;

/** One of the big lanterns off its front: twice the usual coach lamp. */
function lamp({b, black, flat}: Kit, face: Face, u: number, y: number): void {
  const p = face.at(u, y, 0.3);
  pipe(b, face.at(u, y - 0.35, 0), face.at(u, y - 0.05, 0.3), 0.025, black);
  slab(b, face, u - 0.05, y - 0.5, u + 0.05, y - 0.1, 0.04, black);
  drum(b, p.x, p.y - 0.06, p.z, 0.06, 0.12, 0.08, 6, black);
  drum(b, p.x, p.y + 0.02, p.z, 0.11, 0.18, 0.38, 6, flat(0xe0dabf));
  drum(b, p.x, p.y + 0.4, p.z, 0.21, 0.04, 0.17, 6, black);
  drum(b, p.x, p.y + 0.57, p.z, 0.025, 0.01, 0.1, 6, black);
}

function pub(kit: Kit): void {
  const D = DOCK_BAR;
  const {b, group, white, black, low, render, flat} = kit;
  const {lights, stack, picture, lift, random} = kit;
  const slates = new Paint(0x4b4e52, LAYER.slate);
  const dark = new Paint(0x3a3d41, LAYER.slate);
  const plaster = render(0xf2f1ec);
  const grey = render(0xb9b7ae);
  const {f, wide} = wallBetween(b, D.left, D.right, D.foot);
  const {deep, eave, ridge} = D;
  // Slate-hung at the ends, and the front and the feet of them white.
  f.pitched({
    u0: 0,
    u1: wide,
    d0: 0,
    d1: deep,
    eave,
    ridge,
    along: "u",
    wall: slates,
    roof: () => dark,
    over: 0.1,
    trim: black,
    deep: -low,
  });
  const wall = f.face("front", 0);
  slab(b, wall, 0, low, wide, eave - 0.02, 0.05, plaster);
  slab(b, f.face("right", wide), 0, low, deep, 2.6, 0.05, plaster);
  slab(b, f.face("left", 0), 0, low, deep, eave, 0.04, plaster);
  const front = lift(wall, 0.05);
  slab(b, front, 0, 3.42, wide, 3.52, 0.05, white);
  pipe(
    b,
    front.at(0, eave - 0.06, 0.1),
    front.at(wide, eave - 0.06, 0.1),
    0.06,
    black,
  );
  pipe(
    b,
    front.at(wide - 0.08, 0, 0.06),
    front.at(wide - 0.08, eave, 0.06),
    0.04,
    white,
  );

  lights(
    front,
    white,
    black,
    D.upper.map(u => [u, 3.82, 0.92, 1.4] as const),
    {panes: [1, 2]},
  );
  lights(
    front,
    white,
    black,
    D.lower.map(u => [u, 0.95, 0.98, 1.65] as const),
    {panes: [1, 2]},
  );
  for (const u of D.lamps) {
    lamp(kit, front, u, 4.3);
  }
  lamp(kit, front, wide - 0.45, 1.75);

  // The door, under a little black gable with a spike at each corner.
  {
    const [u, half] = [D.door, 0.72];
    slab(b, front, u - half, 0, u + half, 2.45, 0.1, black);
    slab(b, front, u - 0.48, 0.05, u + 0.48, 2.2, 0.13, flat(0x26282b));
    slab(b, front, u - 0.3, 1.2, u + 0.3, 1.95, 0.15, flat(0x3d4146));
    const top = 3.3;
    const out = 0.65;
    for (const s of [-1, 1]) {
      const e = (p: number): THREE.Vector3 =>
        front.at(u + s * (half + 0.12), 2.45, p);
      b.quad(
        e(0),
        e(out),
        front.at(u, top, out),
        front.at(u, top, 0),
        {x: 0, y: 1, z: s * 0.6},
        slates,
      );
      pipe(b, e(out), front.at(u, top, out), 0.045, black);
      pipe(b, e(0.05), e(out), 0.045, black);
      pipe(b, front.at(u + s * half, 1.9, 0.05), e(out - 0.05), 0.035, black);
      pipe(b, e(out), e(out).setY(e(out).y + 0.35), 0.022, black);
    }
    pipe(b, front.at(u, top, out), front.at(u, top + 0.4, out), 0.022, black);
  }

  // The shopfront: two windows, each of four lights with a pointed head.
  {
    const [u0, u1] = D.shop;
    slab(b, front, u0, 0, u1, 0.72, 0.09, black);
    slab(b, front, u0, 2.62, u1, 3.2, 0.12, black);
    slab(b, front, u0 - 0.12, 3.2, u1 + 0.12, 3.32, 0.3, black);
    const mid = (u0 + u1) / 2;
    for (const u of [u0, mid - 0.11, u1 - 0.22]) {
      slab(b, front, u, 0, u + 0.22, 2.62, 0.14, black);
    }
    picture(front, mid, 2.9, [u1 - u0 - 0.5, 0.4], overShop, 0.14);
    for (const [a, c] of [
      [u0 + 0.22, mid - 0.11],
      [mid + 0.11, u1 - 0.22],
    ]) {
      const [sill, head, bead] = [0.72, 2.62, 1.45];
      glaze(
        b,
        "square",
        front,
        (a + c) / 2,
        sill,
        (c - a) / 2,
        head - sill,
        0.02,
      );
      const pane = (c - a) / 4;
      slab(b, front, a, sill, c, sill + 0.07, 0.07, white);
      slab(b, front, a, bead, c, bead + 0.07, 0.07, white);
      slab(b, front, a, head - 0.06, c, head, 0.07, white);
      for (let k = 0; k <= 4; k++) {
        const u = a + pane * k;
        slab(b, front, u - 0.03, sill, u + 0.03, head, 0.075, white);
        if (k < 4) {
          // The two corners cut off the top of each light.
          for (const [e, n] of [
            [u, u + pane / 2],
            [u + pane, u + pane / 2],
          ]) {
            const p = front.at(e, head - 0.55, 0.06);
            b.quad(
              p,
              front.at(e, head, 0.06),
              front.at(n, head, 0.06),
              p.clone(),
              front.out,
              white,
            );
          }
        }
      }
    }
  }

  // THE DOCK, painted on the slates: upright, then laid back to the roof.
  {
    const rise = ridge - eave;
    const slope = Math.hypot(deep / 2, rise);
    const name = placard(
      new THREE.Vector3(),
      f.front,
      ...D.name,
      [2048, 375],
      onSlates,
      {roughness: 0.8, transparent: true, alphaTest: 0.4},
    );
    name.setRotationFromAxisAngle(f.right, -Math.atan2(deep / 2, rise));
    const t = 0.5;
    const at = f.at(wide / 2, (deep / 2) * t, eave + rise * t);
    const n = f.front
      .clone()
      .multiplyScalar(rise / slope)
      .setY(deep / 2 / slope);
    name.position.copy(at.addScaledVector(n, 0.14));
    group.add(name);
  }
  stack(f, 0.42, deep / 2, ridge, [0.62, 1.25, 0.75], black, 0);
  stack(f, wide - 0.42, deep / 2, ridge, [0.62, 1.25, 0.75], black, 0);

  // Behind: a white house the other half, and a grey wing down the lane.
  const [r0, r1, r2] = D.rear;
  f.pitched({
    u0: r0[0],
    u1: r0[1],
    d0: deep,
    d1: r1[0],
    eave: 5.1,
    ridge: 7.3,
    along: "u",
    wall: plaster,
    roof: () => dark,
    over: 0.1,
    trim: black,
    deep: -low,
  });
  f.pitched({
    u0: r0[1],
    u1: wide - 0.4,
    d0: deep,
    d1: r1[1],
    eave: 4.9,
    ridge: 6.5,
    along: "d",
    wall: grey,
    roof: () => dark,
    over: 0.1,
    trim: black,
    deep: -low,
  });
  const lane = f.face("right", wide - 0.4);
  slab(b, lane, deep, low, r1[1], 2.4, 0.04, plaster);
  lights(
    lane,
    white,
    white,
    r2.map(d => [d, 2.95, 1.05, 1.45] as const),
    {panes: [1, 2]},
  );
  // The black lean-to against the end, and the bushes along the lane.
  block(b, f, [wide, wide + 1.2], [2, 4.6], [low, 2.2], black, null);
  b.quad(
    f.at(wide, 1.85, 2.8),
    f.at(wide, 4.75, 2.8),
    f.at(wide + 1.4, 4.75, 2.12),
    f.at(wide + 1.4, 1.85, 2.12),
    {x: 0, y: 1, z: 0.4},
    slates,
  );
  for (let k = 0; k < 6; k++) {
    const p = f.at(wide + 0.75 + (k % 2) * 0.2, 5.4 + k * 1.55, 0);
    bunch(b, {x: p.x, y: p.y + 0.55, z: p.z}, [0.8, 0.85, 0.8], random, 0.06);
  }
}

function terrace(kit: Kit, lie: (x: number, z: number) => number): void {
  const D = DOCK_BAR;
  const T = D.terrace;
  const {b, black, flat, random, low} = kit;
  const {f, wide} = wallBetween(b, D.left, D.right, D.foot);
  const flags = new Paint(0x9a958a, LAYER.flags);
  const rubble = new Paint(0x7d7463, LAYER.stacked);
  const cope = new Paint(0x8b8374, LAYER.stacked);
  block(b, f, [0, T.end], [-T.out, 0], [low, 0.03], flags);

  /** A length of the wall round it, knee high from inside. */
  const wall = ([u0, u1]: Span, [d0, d1]: Span, top: number): void => {
    block(b, f, [u0, u1], [d0, d1], [low, top], rubble);
    block(
      b,
      f,
      [u0 - 0.04, u1 + 0.04],
      [d0 - 0.04, d1 + 0.04],
      [top, top + 0.07],
      cope,
    );
  };
  const [g0, g1] = T.gap;
  wall([0, g0], [-T.out - 0.2, -T.out + 0.2], 0.55);
  wall([g1, T.end + 0.2], [-T.out - 0.2, -T.out + 0.2], 0.55);
  wall([T.end - 0.2, T.end + 0.2], [-T.out + 0.2, -2.6], 0.55);
  wall([T.end - 0.9, T.end + 0.2], [-1.3, -0.5], 0.6);
  // The old high wall between it and the marina.
  wall([-0.35, 0.05], [-T.high, 0.1], 3.9);
  // Down to the road.
  for (let k = 0; k < 3; k++) {
    const y = -0.16 * (k + 1);
    block(b, f, [g0, g1], [-T.out - 0.35 * (k + 1), -T.out], [low, y], cope);
  }

  // A black steel frame out from the front of the pub, and part of it roofed.
  const {frame} = T;
  const [y, reach] = [2.72, frame.out];
  const posts = [frame.u[0], (frame.u[0] + frame.u[1]) / 2, frame.u[1]];
  for (const u of posts) {
    f.box(u, -reach, 0, 0.1, 0.1, y, black);
    f.box(u, -reach / 2, y, 0.08, reach, 0.12, black);
  }
  for (const d of [-reach, -reach / 2, -0.12]) {
    f.box(
      (frame.u[0] + frame.u[1]) / 2,
      d,
      y,
      frame.u[1] - frame.u[0],
      0.08,
      0.12,
      black,
    );
  }
  const canvas = flat(0xd8d3c6);
  block(
    b,
    f,
    [frame.u[0], frame.cloth],
    [-reach, -0.12],
    [y + 0.12, y + 0.17],
    canvas,
  );

  // Picnic tables, dark with weather.
  const oak = new Paint(0x4d3a2c, LAYER.planks);
  for (const [u, d] of T.tables) {
    f.box(u, d, 0.72, 0.8, 1.8, 0.05, oak);
    for (const s of [-1, 1]) {
      f.box(u + s * 0.68, d, 0.42, 0.28, 1.8, 0.05, oak);
      const on = f.at(u + s * 0.68, d, 0.47);
      seats.add(on, f.at(u, d, 0.47).sub(on), 1.8).tucked = true;
      for (const e of [-0.62, 0.62]) {
        pipe(
          b,
          f.at(u + s * 0.72, d + e, 0.03),
          f.at(u + s * 0.2, d + e, 0.72),
          0.04,
          oak,
        );
      }
    }
    for (const e of [-0.62, 0.62]) {
      f.box(u, d + e, 0.36, 1.5, 0.05, 0.08, oak);
    }
  }
  for (const [u, d] of T.barrels) {
    barrel(b, f.at(u, d, 0.03));
  }
  for (const [u, d, r] of T.bushes) {
    const p = f.at(u, d, 0);
    bunch(b, {x: p.x, y: p.y + r * 0.8, z: p.z}, [r, r, r], random, 0.08);
  }
  const [px, pz] = T.lamp;
  const y0 = lie(px, pz);
  stems.add(px, pz, 0.08, y0 + 3.5);
  drum(b, px, y0 - 0.2, pz, 0.09, 0.07, 0.6, 10, black);
  drum(b, px, y0 + 0.4, pz, 0.045, 0.04, 2.5, 10, black);
  drum(b, px, y0 + 2.9, pz, 0.12, 0.2, 0.42, 6, flat(0xe0dabf));
  drum(b, px, y0 + 3.32, pz, 0.23, 0.05, 0.2, 6, black);
  // A bench under the shop window.
  f.box((D.shop[0] + D.shop[1]) / 2, -0.42, 0.42, wide * 0.3, 0.4, 0.05, oak);
  const by = (d: number): THREE.Vector3 =>
    f.at((D.shop[0] + D.shop[1]) / 2, d, 0.47);
  seats.add(by(-0.42), by(-1.42).sub(by(-0.42)), wide * 0.3);
}

/** One of the marina's pair: rubble below, slates hung above a little proud
 *  of it, and a white window hanging out of the gable toward the water. */
function hall(
  kit: Kit,
  left: Span,
  right: Span,
  deep: number,
  foot: number,
): Frame {
  const {b, white, low, flat, lights, rooflight, lantern, slate} = kit;
  const slates = new Paint(0x6b7175, LAYER.slate);
  const rubble = new Paint(0x7d7463, LAYER.stacked);
  const brown = new Paint(0x5b564f, LAYER.slate);
  const {f, wide} = wallBetween(b, left, right, foot);
  const [eave, ridge, floor] = [4.9, 7.2, 2.75];
  block(b, f, [0, wide], [0, deep], [low, floor], rubble, null);
  f.pitched({
    u0: -0.12,
    u1: wide + 0.05,
    d0: -0.12,
    d1: deep + 0.12,
    eave,
    ridge,
    along: "u",
    wall: slates,
    roof: () => brown,
    over: 0.16,
    trim: white,
    deep: -floor,
  });
  for (const u of [0.25, 0.5, 0.75]) {
    rooflight(f, wide * u, [deep, eave, ridge - eave], 0.55);
  }
  const gable = f.face("left", -0.12);
  const mid = deep / 2;
  // The window: three sides of a box, under a lid, on a stone corbel.
  const [y0, y1, half, out] = [3.2, 4.75, 0.85, 0.6];
  const corners = [
    [mid - half, 0],
    [mid - half * 0.55, out],
    [mid + half * 0.55, out],
    [mid + half, 0],
  ] as const;
  for (let k = 0; k < 3; k++) {
    const [a, c] = [corners[k], corners[k + 1]];
    const way = gable.at(c[0], 0, c[1]).sub(gable.at(a[0], 0, a[1]));
    const n = new THREE.Vector3(-way.z, 0, way.x).normalize();
    if (n.dot(gable.out) < 0) {
      n.negate();
    }
    const long = way.length();
    const side: Face = {
      out: n,
      at: (u, y, p) =>
        gable
          .at(
            a[0] + ((c[0] - a[0]) * u) / long,
            y,
            a[1] + ((c[1] - a[1]) * u) / long,
          )
          .addScaledVector(n, p),
    };
    bar(b, side, 0, y0 - 0.15, long, y0 + 0.12, 0, white);
    bar(b, side, 0, y1 - 0.1, long, y1 + 0.2, 0, white);
    glaze(
      b,
      "square",
      side,
      long / 2,
      y0 + 0.12,
      long / 2,
      y1 - y0 - 0.22,
      0.02,
    );
    for (const u of [0, long - 0.07]) {
      bar(b, side, u, y0, u + 0.07, y1, 0.04, white);
    }
  }
  for (const [y, up] of [
    [y1 + 0.2, 1],
    [y0 - 0.15, -1],
  ]) {
    b.quad(
      gable.at(corners[0][0], y, 0),
      gable.at(corners[1][0], y, out),
      gable.at(corners[2][0], y, out),
      gable.at(corners[3][0], y, 0),
      {x: 0, y: up, z: 0},
      white,
    );
  }
  const corbel = gable.at(mid, y0 - 0.65, 0.02);
  drum(b, corbel.x, corbel.y, corbel.z, 0.12, 0.55, 0.5, 12, flat(0xb8ad93));
  slab(b, gable, 0, floor - 0.05, deep, floor + 0.03, 0.05, slate);
  lights(f.face("left", 0), white, rubble, [[mid + 0.2, 0.85, 0.7, 1.35]], {
    panes: [1, 2],
  });
  lantern(f.face("front", 0), 0.6, 2.2);
  return f;
}

function marina(kit: Kit, lie: (x: number, z: number) => number): void {
  const M = DOCK_BAR.marina;
  const {b, white, flat, lights, low} = kit;
  const rubble = new Paint(0x7d7463, LAYER.stacked);
  const cope = new Paint(0x8d8473, LAYER.concrete);
  const foot = lie(...M.south[0]) + 0.1;
  hall(kit, M.south[0], M.south[1], 4.8, foot);
  hall(kit, M.north[0], M.north[1], 6, foot);

  // The low range between them, all stone, with a door under an arch that has
  // a small gable of its own.
  const {f, wide} = wallBetween(b, M.link[0], M.link[1], foot);
  const top = 3.1;
  block(b, f, [0, wide], [0, M.linkDeep], [low, top], rubble, flat(0x55575a));
  for (const d of [0, M.linkDeep - 0.3]) {
    block(b, f, [0, wide], [d - 0.05, d + 0.3], [top, top + 0.12], cope);
  }
  const face = f.face("front", 0);
  const mid = wide / 2;
  slab(b, face, mid - 1.05, low, mid + 1.05, 3.2, 0.18, rubble);
  for (const [p, n] of [
    [0.18, 1],
    [-0.3, -1],
  ]) {
    const e = face.at(mid - 1.15, 3.15, p);
    b.quad(
      e,
      face.at(mid + 1.15, 3.15, p),
      face.at(mid, 4.05, p),
      e.clone(),
      face.out.clone().multiplyScalar(n),
      rubble,
    );
  }
  for (const s of [-1, 1]) {
    b.quad(
      face.at(mid + s * 1.2, 3.12, 0.22),
      face.at(mid, 4.1, 0.22),
      face.at(mid, 4.1, -0.34),
      face.at(mid + s * 1.2, 3.12, -0.34),
      {x: 0, y: 1, z: s * 0.5},
      cope,
    );
  }
  const door: Face = {...face, at: (u, y, p) => face.at(u, y, p + 0.18)};
  glaze(b, "round", door, mid, 0.05, 0.62, 2.55, 0.02);
  slab(b, door, mid - 0.62, 0.05, mid + 0.62, 0.9, 0.05, flat(0x6d4b31));
  slab(b, door, mid - 0.03, 0.05, mid + 0.03, 2.55, 0.06, flat(0x6d4b31));
  slab(b, door, mid - 0.62, 1.93, mid + 0.62, 2, 0.06, flat(0x6d4b31));
  lights(
    face,
    white,
    cope,
    [
      [mid - 2.6, 1, 0.75, 1.15],
      [mid + 2.6, 1, 0.75, 1.15],
    ],
    {panes: [1, 2]},
  );
  // Rails along the ramp to it.
  const steel = flat(0xaab0b3);
  const ground = (u: number): number => {
    const p = f.at(u, -1.3, 0);
    return lie(p.x, p.z) - f.foot;
  };
  const bays = Math.round((wide - 1) / 1.5);
  for (let k = 0; k <= bays; k++) {
    const u = mid + 0.8 + (k * (wide / 2 + 3.4)) / bays;
    const y = ground(u);
    pipe(b, f.at(u, -1.3, y - 0.2), f.at(u, -1.3, y + 1), 0.025, steel);
    if (k < bays) {
      const v = mid + 0.8 + ((k + 1) * (wide / 2 + 3.4)) / bays;
      for (const up of [0.55, 1]) {
        pipe(
          b,
          f.at(u, -1.3, y + up),
          f.at(v, -1.3, ground(v) + up),
          0.022,
          steel,
        );
      }
    }
  }
}

/** April Cottage: long, low and white, with a room up under the roof that
 *  opens on a balcony of flowers. */
function cottage(kit: Kit, lie: (x: number, z: number) => number): void {
  const C = DOCK_BAR.cottage;
  const {b, white, black, low, render, flat, lights, stack, random} = kit;
  const plaster = render(0xf1f0ea);
  const mossy = new Paint(0x6d685e, LAYER.slate);
  const foot = Math.max(lie(...C.left), lie(...C.right)) + 0.08;
  const {f, wide} = wallBetween(b, C.left, C.right, foot);
  const {deep} = C;
  f.pitched({
    u0: 0,
    u1: wide,
    d0: 0,
    d1: deep,
    eave: 2.75,
    ridge: 5.95,
    along: "u",
    wall: plaster,
    roof: () => mossy,
    over: 0.18,
    trim: white,
    deep: -low,
  });
  const south = f.face("front", 0);
  lights(
    south,
    white,
    white,
    [2, 5, 9.6, 12.8].map(u => [u, 0.95, 1.15, 1.2] as const),
    {panes: [2, 2]},
  );
  slab(b, south, 6.8, 0, 7.75, 2.1, 0.06, flat(0x9c2f2a));
  const north = f.face("back", deep);
  lights(
    north,
    white,
    white,
    [3, 7, 11.5].map(u => [u, 0.95, 1.15, 1.2] as const),
    {panes: [2, 2]},
  );
  const gable = f.face("left", 0);
  const mid = deep / 2;
  lights(gable, white, white, [[mid, 2.75, 1.3, 1.75]], {panes: [4, 4]});
  for (const s of [-1, 1]) {
    const u = mid + s * 1.03;
    slab(b, gable, u - 0.24, 2.75, u + 0.24, 4.5, 0.05, black);
  }
  lights(gable, white, white, [[mid, 0.8, 1.6, 1.2]], {panes: [3, 2]});
  // The balcony: a shelf, thin black rails and geraniums along them.
  const [half, out] = [1.55, 0.75];
  slab(b, gable, mid - half, 2.56, mid + half, 2.68, out, white);
  const rail = (u0: number, p0: number, u1: number, p1: number): void => {
    pipe(b, gable.at(u0, 3.55, p0), gable.at(u1, 3.55, p1), 0.022, black);
    const n = Math.max(2, Math.round(Math.hypot(u1 - u0, p1 - p0) / 0.14));
    for (let k = 0; k <= n; k++) {
      const [u, p] = [u0 + ((u1 - u0) * k) / n, p0 + ((p1 - p0) * k) / n];
      pipe(b, gable.at(u, 2.68, p), gable.at(u, 3.55, p), 0.009, black);
    }
  };
  rail(mid - half, 0, mid - half, out);
  rail(mid - half, out, mid + half, out);
  rail(mid + half, out, mid + half, 0);
  for (let k = 0; k < 5; k++) {
    const p = gable.at(mid - half + 0.3 + k * 0.62, 3.35, out + 0.08);
    bunch(b, p, [0.28, 0.2, 0.2], random, 0.5);
  }
  stack(f, wide - 0.5, deep / 2, 5.95, [0.6, 0.9, 0.7], plaster, 1);
}
