import * as THREE from "three";
import {TOWN_LANDMARKS} from "../config";
import {Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {bars} from "./bars";
import {Face, arched, bar, glaze} from "./frame";
import {houseKit} from "./houseKit";
import {block, panelled, slab, wallBetween} from "./openings";
import {bunch, trail} from "./outside";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";
import {seats} from "./seats";

// The Municipal Hall over the Bowling Green, from a photograph taken square to
// it: two broad towers with a pair of windows between them, on a terrace with
// red seats let into its wall. Every height was scaled from the width of the
// front, which the map has. The back, on the Mall, is off Street View.

export function buildMunicipalHall(streets: Streets): THREE.Group {
  const kit = houseKit(streets.top, 1820);
  const {b, group, random, roof, black, white, flat, lights} = kit;
  const M = TOWN_LANDMARKS.municipal;
  const {f, wide} = wallBetween(b, M.left, M.right, M.foot);
  const {deep, terrace, band, second, parapet, towerTop} = M;
  const [t0, t1] = M.towers;
  const rubble = new Paint(0x9a8b72, LAYER.stacked);
  const cut = new Paint(0xb3aa96, LAYER.concrete);
  const drip = new Paint(0x5d5a52, LAYER.concrete);
  const pink = new Paint(0xdcab9b, LAYER.render);
  const red = flat(0xb3202a);
  const low = -2.5;
  const proud = 0.3;
  const back = 5.4;

  block(b, f, [0, wide], [0, deep], [low, parapet], rubble, null);
  bar(b, f.face("back", deep), 0, low, wide, parapet, 0.02, pink);
  f.pitched({
    u0: 0.7,
    u1: wide - 0.7,
    d0: 0.7,
    d1: deep - 0.7,
    eave: parapet - 0.6,
    ridge: parapet + 1.7,
    along: "u",
    wall: rubble,
    roof,
    over: 0.05,
    trim: black,
    deep: -parapet + 1.6,
  });

  /** A battlement in steps, up to a flat top, along the head of a wall. */
  const stepped = (
    face: Face,
    u: number,
    y: number,
    half: number,
    cutoff: readonly [number, number],
  ): void => {
    for (const [w, a, c] of [
      [half, 0, 0.42],
      [half * 0.62, 0.42, 0.84],
    ]) {
      const u0 = Math.max(cutoff[0], u - w);
      const u1 = Math.min(cutoff[1], u + w);
      slab(b, face, u0, y + a, u1, y + c, 0, rubble, -0.5);
      slab(
        b,
        face,
        u0 - 0.04,
        y + c,
        u1 + 0.04,
        y + c + 0.09,
        0.05,
        drip,
        -0.55,
      );
    }
  };

  /** One of the tall pointed windows: small panes, and crossing bars at the
   *  head of it. */
  const window = (face: Face, u: number, sill: number, tall: number): void => {
    const w = 1.5;
    lights(face, white, cut, [[u, sill, w, tall]], {
      head: "pointed",
      panes: [4, 6],
      rim: 0,
      stone: undefined,
      ledge: false,
    });
    const spring = sill + tall - (w / 2) * Math.sqrt(3);
    slab(
      b,
      face,
      u - w / 2,
      spring - 0.05,
      u + w / 2,
      spring + 0.05,
      0.1,
      white,
    );
    // Each bar carries on up as a curve of the same sweep as the arch.
    for (const at of [-0.5, 0, 0.5]) {
      for (const s of [-1, 1]) {
        let last: THREE.Vector3 | null = null;
        for (let k = 0; k <= 8; k++) {
          const a = (k / 8) * (Math.PI / 3);
          const x = (at * w) / 2 + s * (w - w * Math.cos(a));
          const y = w * Math.sin(a);
          // Where it would run out through the arch, it stops.
          if ((Math.abs(x) + w / 2) ** 2 + y * y > w * w) {
            break;
          }
          const p = face.at(u + x, spring + y, 0.09);
          if (last) {
            pipe(b, last, p, 0.018, white);
          }
          last = p;
        }
      }
    }
    arched(b, "pointed", face, u, sill, w / 2, tall, 0.07, cut, 0.34);
    slab(
      b,
      face,
      u - w / 2 - 0.12,
      sill - 0.14,
      u + w / 2 + 0.12,
      sill,
      0.16,
      drip,
    );
  };
  const [ground, first] = M.windows;

  // The towers: a strip of dressed stone up the edges below, and above it a
  // blind arch round each window that takes up most of the wall.
  for (const [u0, u1] of [
    [0, t0],
    [t1, wide],
  ]) {
    block(b, f, [u0, u1], [-proud, back], [low, towerTop], rubble, cut);
    const face = f.face("front", -proud);
    const m = (u0 + u1) / 2;
    window(face, m, ...ground);
    window(face, m, ...first);
    arched(
      b,
      "pointed",
      face,
      m,
      second + 0.1,
      1.28,
      first[1] + 1.05,
      0.13,
      cut,
      0.36,
    );
    for (const u of [u0 + 1.05, u1 - 1.05]) {
      slab(b, face, u - 0.2, terrace, u + 0.2, second, 0.08, cut);
    }
    const sides = [
      [face, u0, u1],
      [f.face("left", u0), -proud, back],
      [f.face("right", u1), -proud, back],
      [f.face("back", back), u0, u1],
    ] as const;
    for (const [side, a, c] of sides) {
      slab(b, side, a, second - 0.12, c, second + 0.05, 0.12, drip);
      slab(b, side, a, towerTop - 0.15, c, towerTop + 0.02, 0.12, drip);
      const step = (c - a) / 2;
      for (let k = 0; k <= 2; k++) {
        stepped(side, a + k * step, towerTop, 0.92, [a, c]);
      }
    }
  }
  const front = f.face("front", 0);
  slab(b, front, t0, second - 0.12, t1, second + 0.05, 0.12, drip);
  slab(b, front, t0, band - 0.1, t1, band + 0.08, 0.12, drip);
  for (const u of [t0 + 0.32, t1 - 0.32]) {
    slab(b, front, u - 0.32, terrace, u + 0.32, second, 0.07, cut);
  }
  for (const k of [0.255, 0.745]) {
    const u = t0 + (t1 - t0) * k;
    window(front, u, ...ground);
    window(front, u, ...first);
  }
  for (let k = 0; k <= 4; k++) {
    stepped(front, t0 + ((t1 - t0) * k) / 4, parapet, 0.98, [t0, t1]);
  }
  for (const side of [f.face("left", 0), f.face("right", wide)]) {
    for (const d of [2.6, 8, 12.8]) {
      window(side, d, ...first);
      if (d < 11) {
        window(side, d, ...ground);
      }
    }
    slab(b, side, back, second - 0.12, deep, second + 0.05, 0.12, drip);
    for (let k = 0; k < 5; k++) {
      stepped(side, back + 1.2 + k * 2.2, parapet, 0.98, [back, deep]);
    }
  }
  // Three flagpoles, with nothing on them.
  for (const k of [0.23, 0.5, 0.77]) {
    const p = f.at(t0 + (t1 - t0) * k, 1.4, parapet - 0.6);
    drum(b, p.x, p.y, p.z, 0.05, 0.03, 5.2, 8, flat(0xc9ccd0));
  }

  // Yellow flowers all along the foot of the windows.
  for (const [u0, u1, d] of [
    [1.1, t0 - 1.1, -proud],
    [t0 + 0.35, t1 - 0.35, 0],
    [t1 + 1.1, wide - 1.1, -proud],
  ]) {
    const y = ground[0] - 0.72;
    const m = (u0 + u1) / 2;
    f.box(m, d - 0.14, y - 0.12, u1 - u0, 0.28, 0.14, drip);
    trail(b, f.at(m, d - 0.2, y + 0.16), f.right, u1 - u0, random, YELLOW);
  }

  // The terrace it stands on, with seats let into the wall of it.
  const edge = -M.terraceDeep;
  const [e0, e1] = [-0.4, wide + 7];
  block(b, f, [e0, wide], [edge, 0], [low, terrace], rubble, kit.stone);
  f.box(wide + 3.5, edge + 0.3, low, 7, 0.6, terrace - low, rubble);
  slab(
    b,
    f.face("front", edge),
    e0,
    terrace,
    e1,
    terrace + 0.1,
    0.07,
    cut,
    -0.45,
  );
  const wall = f.face("front", edge);
  for (const u of M.seats) {
    for (const s of [-1.35, 0, 1.35]) {
      slab(b, wall, u + s - 0.16, -0.4, u + s + 0.16, 0.42, 0.45, cut);
    }
    for (const out of [0.1, 0.28, 0.46]) {
      f.box(u, edge - out, 0.42, 3.3, 0.14, 0.06, red);
    }
    const seat = f.at(u, edge - 0.28, 0.48);
    seats.add(seat, f.at(u, edge - 1.28, 0.48).sub(seat), 3.3);
    slab(b, wall, u - 1.65, 0.62, u + 1.65, 0.8, 0.1, red);
  }
  // Half-barrels in red with black hoops, full of pink.
  for (const u of M.tubs) {
    const p = f.at(u, edge + 0.95, terrace);
    drum(b, p.x, p.y, p.z, 0.4, 0.52, 0.62, 16, red);
    for (const y of [0.1, 0.38]) {
      drum(
        b,
        p.x,
        p.y + y,
        p.z,
        0.44 + y * 0.18,
        0.455 + y * 0.18,
        0.06,
        16,
        black,
      );
    }
    bunch(
      b,
      {x: p.x, y: p.y + 0.72, z: p.z},
      [0.6, 0.3, 0.6],
      random,
      0.7,
      PINK,
    );
  }
  // Steps up at the side of it, red rails, and an arch with a lamp on it.
  const steps = 6;
  for (let k = 0; k < steps; k++) {
    const y = (terrace * (k + 1)) / steps;
    f.box(-2.3, edge + k * 0.32 + 0.75, low, 3.2, 1.5, y - low, cut);
  }
  f.box(-2.3, edge + 3.6, low, 3.2, 2.6, terrace - low, kit.stone);
  for (const u of [-3.8, -0.8]) {
    const at = (d: number, y: number): THREE.Vector3 => f.at(u, d, y);
    bars.add(at(edge, 0), at(edge + 1.9, terrace), 0.95);
    pipe(b, at(edge, 0), at(edge, 0.95), 0.03, red);
    pipe(b, at(edge + 1.9, terrace), at(edge + 1.9, terrace + 0.95), 0.03, red);
    pipe(b, at(edge, 0.95), at(edge + 1.9, terrace + 0.95), 0.03, red);
    pipe(b, at(edge + 2.2, terrace), at(edge + 2.2, terrace + 2.2), 0.045, red);
  }
  let last: THREE.Vector3 | null = null;
  for (let k = 0; k <= 12; k++) {
    const a = Math.PI * (1 - k / 12);
    const p = f.at(
      -2.3 + Math.cos(a) * 1.5,
      edge + 2.2,
      terrace + 2.2 + Math.sin(a) * 1.05,
    );
    if (last) {
      pipe(b, last, p, 0.04, red);
    }
    last = p;
  }
  const lamp = f.at(-2.3, edge + 2.2, terrace + 3.25);
  drum(b, lamp.x, lamp.y, lamp.z, 0.12, 0.2, 0.36, 6, flat(0xd9d4bd));
  drum(b, lamp.x, lamp.y + 0.36, lamp.z, 0.26, 0.04, 0.22, 6, red);
  const arch = f.face("front", edge + 2.2);
  kit.picture(
    arch,
    -2.3,
    terrace + 2.75,
    [1.7, 0.6],
    (ctx, w, h) => {
      ctx.fillStyle = "#a81e28";
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w * 0.49, h * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f4efe2";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold ${h * 0.24}px Georgia, serif`;
      ctx.fillText("MUNICIPAL HALL", w / 2, h / 2, w * 0.82);
    },
    0.06,
  );

  // Out on the Mall it is only a plain wall, with the way out in a fire.
  const rear = kit.lift(f.face("back", deep), 0.03);
  const m = wide / 2;
  // At the height of the pavement: the ground falls away under the wall.
  const y =
    Math.max(
      ...[0.6, 1.5, 2.5].map(out => {
        const p = f.at(m, deep + out, 0);
        return streets.top(p.x, p.z);
      }),
    ) - M.foot;
  slab(b, rear, 0, y + 3.1, wide, y + 3.25, 0.1, pink);
  panelled(b, rear, m, y + 0.08, 1.7, 2.15, flat(0xb8262a), 2);
  glaze(b, "square", rear, m, y + 2.3, 0.85, 0.4, 0.04);
  for (const u of [-6, 4.5]) {
    lights(rear, white, pink, [[m + u, y + 3.9, 1.1, 1.8]]);
  }
  group.add(b.tiles(townMaterial()));
  return group;
}

const YELLOW = [0xf2c21c, 0xf5d640];
const PINK = [0xe0368a, 0xc92a78, 0xa03aa0];
