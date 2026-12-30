import * as THREE from "three";
import {GLEN_HOUSE} from "../config";
import {MeshBuilder, Paint, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {fit} from "./facades";
import {MapData, heightAt} from "./mapData";
import {clipped, railing, spiky} from "./planting";
import {bars} from "./bars";
import {stair} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The house beside the steps from New Road up to Cork Street.
//
// There is nothing else like it in the town, so it is built by hand. A tall
// narrow wing of thin grey stone looks out over the car park, its upper
// floor hung with slates that lean out over the glass below; a chimney
// with three slots up each side stands at one end of it. Behind and to the
// west is a long low part under one big slope of slate, all glass along the
// front, that finishes in a round stone room with a wall that winds down
// like a shell. Drawn from Street View, from the road and the car park.

type At = readonly [u: number, v: number, y: number];

const WHITE = new THREE.Color(1, 1, 1);
const FRAME = new THREE.Color(0xf1f1ec);
const IRON = new THREE.Color(0x17181a);
const DARK = new THREE.Color(0x1d1f22);

export function buildGlenHouse(map: MapData, streets: Streets): THREE.Group {
  const H = GLEN_HOUSE;
  const b = new MeshBuilder({cell: 60});
  b.bare(0.45);
  const g = map.ground;
  const random = rng(877912665);
  const stone = new Paint(H.stone, LAYER.stacked);
  const coping = new Paint(H.coping, LAYER.concrete);
  const slates = new Paint(H.slate, LAYER.slate);
  const hung = new Paint(H.hung, LAYER.slate);
  const felt = new Paint(H.slate, LAYER.felt);
  const [ux, uz] = H.along;
  /** Along the front to the right, back from it, and up from its floor. */
  const spot = (u: number, v: number): [number, number] => [
    H.x + ux * u + uz * v,
    H.z + uz * u - ux * v,
  ];
  const floor =
    Math.max(
      ...[
        [2, 2],
        [-6, 8],
        [0, 14],
      ].map(([u, v]) => heightAt(g, ...spot(u, v))),
    ) + 0.12;
  const at = ([u, v, y]: At): THREE.Vector3 => {
    const [x, z] = spot(u, v);
    return new THREE.Vector3(x, floor + y, z);
  };
  const way = (u: number, v: number, y = 0): THREE.Vector3 =>
    new THREE.Vector3(ux * u + uz * v, y, uz * u - ux * v).normalize();
  const FRONT = way(0, -1);
  const BACK = way(0, 1);
  const RIGHT = way(1, 0);
  const LEFT = way(-1, 0);

  /** A flat face with any number of corners, bulging nowhere inward. */
  const face = (
    corners: ReadonlyArray<At>,
    toward: THREE.Vector3,
    paint: THREE.Color,
  ): void => {
    const p = corners.map(at);
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    if (n.dot(toward) < 0) {
      n.negate();
    }
    for (let k = 1; k + 1 < p.length; k++) {
      b.tri(p[0], p[k], p[k + 1], n, paint);
    }
  };
  /** Upright boxes, by their corners. */
  const block = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    y0: number,
    y1: number,
    paint: THREE.Color,
  ): void => {
    const m = at([(u0 + u1) / 2, (v0 + v1) / 2, y0]);
    b.box(m.x, m.y, m.z, ux, uz, u1 - u0, v1 - v0, y1 - y0, paint);
  };
  /** Panes in white frames, across a wall that looks one of four ways. */
  const glazing = (
    a: readonly [number, number],
    c: readonly [number, number],
    y0: number,
    y1: number,
    panes: number,
    toward: THREE.Vector3,
    frame = FRAME,
  ): void => {
    const lift = (e: At, by: number): THREE.Vector3 =>
      at(e).addScaledVector(toward, by);
    b.quad(
      lift([...a, y0], 0.03),
      lift([...c, y0], 0.03),
      lift([...c, y1], 0.03),
      lift([...a, y1], 0.03),
      toward,
      frame,
    );
    const wide = Math.hypot(c[0] - a[0], c[1] - a[1]) / panes;
    for (let k = 0; k < panes; k++) {
      const e = (t: number): [number, number] => [
        a[0] + (c[0] - a[0]) * t,
        a[1] + (c[1] - a[1]) * t,
      ];
      const p = e((k + 0.08 / wide) / panes);
      const q = e((k + 1 - 0.08 / wide) / panes);
      b.pane(wide, y1 - y0, random(), () =>
        b.quad(
          lift([...p, y0 + 0.09], 0.05),
          lift([...q, y0 + 0.09], 0.05),
          lift([...q, y1 - 0.09], 0.05),
          lift([...p, y1 - 0.09], 0.05),
          toward,
          WHITE,
          fit(LAYER.glass, 0, 1),
          fit(LAYER.glass, 1, 1),
          fit(LAYER.glass, 1, 0),
          fit(LAYER.glass, 0, 0),
        ),
      );
    }
  };

  // ---- the tall wing -------------------------------------------------------
  const {wide, deep, crest, eave, ridge, first, split, lean} = H.wing;
  const sunk = -1.2;
  const pitch = (v: number): number =>
    v < crest
      ? eave + ((ridge - eave) * v) / crest
      : ridge - ((ridge - eave) * (v - crest)) / (deep - crest);
  // The two ends, of stone right up to the slates.
  for (const [u, toward] of [
    [wide, RIGHT],
    [0, LEFT],
  ] as const) {
    face(
      [
        [u, crest, sunk],
        [u, 0.6, sunk],
        [u, 0.6, pitch(0.6)],
        [u, crest, ridge],
        [u, deep, eave],
        [u, deep, sunk],
      ],
      toward,
      stone,
    );
  }
  face(
    [
      [0, deep, sunk],
      [wide, deep, sunk],
      [wide, deep, eave],
      [0, deep, eave],
    ],
    BACK,
    stone,
  );
  glazing([1, deep], [2.2, deep], first + 0.9, first + 2, 1, BACK);
  glazing([wide, 2.4], [wide, 3.35], first + 0.75, first + 2.1, 1, RIGHT);
  glazing([wide, 1.15], [wide, 1.6], first + 0.75, first + 2.1, 1, RIGHT);
  block(wide, wide + 0.16, 2.25, 3.5, first + 0.6, first + 0.75, coping);
  // Glass along the ground floor, in under the slates.
  face(
    [
      [0, 0.6, sunk],
      [wide, 0.6, sunk],
      [wide, 0.6, first],
      [0, 0.6, first],
    ],
    FRONT,
    stone,
  );
  glazing([0.6, 0.6], [wide - 0.25, 0.6], 0.05, first - 0.25, 5, FRONT);
  // The slates of the upper floor: out at the foot, back in at the eaves,
  // and round both corners.
  face(
    [
      [split, -lean, first],
      [wide + 0.06, -lean, first],
      [wide + 0.06, -0.12, eave],
      [split, -0.12, eave],
    ],
    FRONT,
    hung,
  );
  for (const [u, toward] of [
    [wide + 0.06, RIGHT],
    [split, LEFT],
  ] as const) {
    face(
      [
        [u, -lean, first],
        [u, 0.95, first],
        [u, 0.95, pitch(0.95)],
        [u, -0.12, eave],
      ],
      toward,
      hung,
    );
  }
  face(
    [
      [split, -lean, first],
      [wide + 0.06, -lean, first],
      [wide + 0.06, 0.6, first],
      [split, 0.6, first],
    ],
    way(0, 0, -1),
    DARK,
  );
  // Beside them a way out on to a balcony.
  face(
    [
      [0, 0.45, first],
      [split, 0.45, first],
      [split, 0.45, eave + 0.1],
      [0, 0.45, eave + 0.1],
    ],
    FRONT,
    DARK,
  );
  glazing(
    [0.12, 0.45],
    [split - 0.08, 0.45],
    first + 0.06,
    eave - 0.25,
    2,
    FRONT,
  );
  block(-0.15, split, -lean - 0.1, 0.6, first - 0.16, first, DARK);
  rail([-0.1, -lean], [split, -lean], first, 1, "iron");
  rail([-0.1, -lean], [-0.1, 0.45], first, 1, "iron");
  // Its roof, with a black edge all round.
  const over = 0.3;
  const drop = ((ridge - eave) / crest) * over;
  const thick = 0.16;
  for (const [v0, y0, v1, y1, toward] of [
    [-over, eave - drop, crest, ridge, way(0, -1, 2)],
    [deep + over, eave - drop, crest, ridge, way(0, 1, 2)],
  ] as const) {
    const u0 = -0.12;
    const u1 = wide + 0.16;
    const up = 0.12;
    face(
      [
        [u0, v0, y0 + up],
        [u1, v0, y0 + up],
        [u1, v1, y1 + up],
        [u0, v1, y1 + up],
      ],
      toward,
      slates,
    );
    face(
      [
        [u0, v0, y0 + up],
        [u1, v0, y0 + up],
        [u1, v0, y0 + up - thick],
        [u0, v0, y0 + up - thick],
      ],
      v0 < 0 ? FRONT : BACK,
      DARK,
    );
    for (const [u, side] of [
      [u0, LEFT],
      [u1, RIGHT],
    ] as const) {
      face(
        [
          [u, v0, y0 + up],
          [u, v1, y1 + up],
          [u, v1, y1 + up - thick],
          [u, v0, y0 + up - thick],
        ],
        side,
        DARK,
      );
    }
  }
  // The round window behind the chimney.
  disc([-0.02, 3.95, first + 0.75], 0.55, LEFT);

  // The chimney.
  {
    const c = H.chimney;
    const [u0, u1, v0, v1] = c.plan;
    block(u0, u1, v0, v1, sunk, c.top, stone);
    for (const [grow, y0, y1] of [
      [0.07, c.top - 0.5, c.top - 0.36],
      [0.14, c.top - 0.36, c.top],
    ]) {
      block(u0 - grow, u1 + grow, v0 - grow, v1 + grow, y0, y1, stone);
    }
    block(u0 - 0.1, u1 + 0.1, v0 - 0.1, v1 + 0.1, c.top, c.top + 0.06, coping);
    for (let k = 0; k < 3; k++) {
      const v = v0 + ((v1 - v0) * (k + 1)) / 4;
      for (const [u, toward] of [
        [u0, LEFT],
        [u1, RIGHT],
      ] as const) {
        const s = c.slot / 2;
        const o = toward === LEFT ? -0.012 : 0.012;
        face(
          [
            [u + o, v - s, c.slots[0]],
            [u + o, v + s, c.slots[0]],
            [u + o, v + s, c.slots[1]],
            [u + o, v - s, c.slots[1]],
          ],
          toward,
          DARK,
        );
      }
    }
    for (let k = 0; k < 4; k++) {
      const m = at([(u0 + u1) / 2, v0 + ((v1 - v0) * (k + 0.5)) / 4, c.top]);
      drum(b, m.x, m.y, m.z, 0.15, 0.12, 0.42, 10, new THREE.Color(0xa85a3a));
    }
  }

  // ---- the long low part ---------------------------------------------------
  const low = H.low;
  const slopeAt = (v: number): number =>
    v < low.crest
      ? low.eave +
        ((low.ridge - low.eave) * (v - low.front)) / (low.crest - low.front)
      : low.ridge -
        ((low.ridge - low.eave) * (v - low.crest)) / (low.back - low.crest);
  for (const [u, toward, from] of [
    [low.left, LEFT, low.front],
    [low.right, RIGHT, deep],
  ] as const) {
    face(
      [
        [u, low.crest, sunk],
        [u, from, sunk],
        [u, from, slopeAt(from)],
        [u, low.crest, low.ridge],
        [u, low.back, low.eave],
        [u, low.back, sunk],
      ],
      toward,
      stone,
    );
  }
  face(
    [
      [low.left, low.front, sunk],
      [0, low.front, sunk],
      [0, low.front, low.eave],
      [low.left, low.front, low.eave],
    ],
    FRONT,
    stone,
  );
  glazing(
    [low.left + 0.2, low.front],
    [-0.1, low.front],
    0.12,
    low.eave - 0.2,
    8,
    FRONT,
  );
  {
    const out = 0.55;
    const front =
      low.eave - (out * (low.ridge - low.eave)) / (low.crest - low.front);
    const lift = 0.1;
    face(
      [
        [low.left - 0.2, low.front - out, front + lift],
        [0, low.front - out, front + lift],
        [0, low.crest, low.ridge + lift],
        [low.left - 0.2, low.crest, low.ridge + lift],
      ],
      way(0, -1, 3),
      slates,
    );
    // The bit of the same slope that is behind the tall wing.
    face(
      [
        [0, deep, slopeAt(deep) + lift],
        [low.right + 0.2, deep, slopeAt(deep) + lift],
        [low.right + 0.2, low.crest, low.ridge + lift],
        [0, low.crest, low.ridge + lift],
      ],
      way(0, -1, 3),
      slates,
    );
    face(
      [
        [low.left - 0.2, low.crest, low.ridge + lift],
        [low.right + 0.2, low.crest, low.ridge + lift],
        [low.right + 0.2, low.back + 0.3, low.eave],
        [low.left - 0.2, low.back + 0.3, low.eave],
      ],
      way(0, 1, 3),
      slates,
    );
    face(
      [
        [low.left - 0.2, low.front - out, front + lift],
        [0, low.front - out, front + lift],
        [0, low.front - out, front + lift - 0.2],
        [low.left - 0.2, low.front - out, front + lift - 0.2],
      ],
      FRONT,
      DARK,
    );
    face(
      [
        [low.left - 0.2, low.front - out, front - 0.02],
        [0, low.front - out, front - 0.02],
        [0, low.front, low.eave - 0.02],
        [low.left - 0.2, low.front, low.eave - 0.02],
      ],
      way(0, 0, -1),
      DARK,
    );
  }
  // A square dormer hung with slates, near the round end.
  {
    const [u0, u1, v0, y1] = low.dormer;
    const back = low.crest + 0.3;
    face(
      [
        [u0, v0, slopeAt(v0)],
        [u1, v0, slopeAt(v0)],
        [u1, v0, y1],
        [u0, v0, y1],
      ],
      FRONT,
      hung,
    );
    for (const [u, toward] of [
      [u0, LEFT],
      [u1, RIGHT],
    ] as const) {
      face(
        [
          [u, v0, slopeAt(v0)],
          [u, back, slopeAt(back) - 0.1],
          [u, back, y1],
          [u, v0, y1],
        ],
        toward,
        hung,
      );
    }
    block(u0 - 0.12, u1 + 0.12, v0 - 0.15, back, y1, y1 + 0.12, felt);
    glazing([u0 + 1.3, v0], [u0 + 2.3, v0], y1 - 0.85, y1 - 0.12, 1, FRONT);
  }
  // The back rooms, flat-roofed, in the point of the plot.
  {
    const y = 2.7;
    const c = low.point;
    const ring: Array<[number, number]> = [
      [low.left, low.back],
      [low.right + 1, low.back],
      [c[0], c[1]],
    ];
    face(
      ring.map(([u, v]): At => [u, v, y]),
      UP_V,
      felt,
    );
    const mid = [
      (ring[0][0] + ring[1][0] + c[0]) / 3,
      (ring[0][1] + ring[1][1] + c[1]) / 3,
    ];
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % 3];
      const out = way((p[0] + q[0]) / 2 - mid[0], (p[1] + q[1]) / 2 - mid[1]);
      face(
        [
          [...p, sunk],
          [...q, sunk],
          [...q, y + 0.15],
          [...p, y + 0.15],
        ],
        out,
        stone,
      );
    });
  }
  // The round room. Its wall is highest at the far side and winds down to
  // the eaves of the low roof.
  {
    const [cu, cv, r] = H.round;
    const sides = 28;
    const top = (a: number): number => 3.15 + 0.75 * Math.cos(a - 2.7);
    const rim = (a: number, y: number, far = r): At => [
      cu + Math.cos(a) * far,
      cv - Math.sin(a) * far,
      y,
    ];
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2;
      const a1 = ((k + 1) / sides) * Math.PI * 2;
      const m = (a0 + a1) / 2;
      const out = way(Math.cos(m), -Math.sin(m));
      face(
        [rim(a0, sunk), rim(a1, sunk), rim(a1, top(a1)), rim(a0, top(a0))],
        out,
        stone,
      );
      face(
        [
          rim(a0, top(a0)),
          rim(a1, top(a1)),
          rim(a1, top(a1), r - 0.35),
          rim(a0, top(a0), r - 0.35),
        ],
        UP_V,
        coping,
      );
      face(
        [
          rim(a0, 2.2, r - 0.35),
          rim(a1, 2.2, r - 0.35),
          rim(a1, top(a1), r - 0.35),
          rim(a0, top(a0), r - 0.35),
        ],
        out.clone().negate(),
        stone,
      );
      face(
        [[cu, cv, 2.5], rim(a0, 2.4, r - 0.3), rim(a1, 2.4, r - 0.3)],
        UP_V,
        felt,
      );
    }
    // Its door, painted blue.
    const a = 1.05;
    const m = at(rim(a, 0, r - 0.02));
    const out = way(Math.cos(a), -Math.sin(a));
    b.box(
      m.x,
      m.y,
      m.z,
      -out.z,
      out.x,
      0.95,
      0.16,
      2.05,
      new Paint(0x3f5f8f, LAYER.boards),
    );
  }

  // ---- the terrace and the garden ------------------------------------------
  const paving = new Paint(0x9b958a, LAYER.flags);
  const [t0, t1, tv] = H.terrace;
  const paved = 8;
  for (let k = 0; k < paved; k++) {
    const u0 = t0 + ((t1 - t0) * k) / paved;
    const u1 = t0 + ((t1 - t0) * (k + 1)) / paved;
    const v1 = u0 < -0.2 ? low.front : 0.6;
    face(
      [
        [u0, tv, 0],
        [u1, tv, 0],
        [u1, v1, 0],
        [u0, v1, 0],
      ],
      UP_V,
      paving,
    );
    face(
      [
        [u0, tv, 0],
        [u1, tv, 0],
        [u1, tv, sunk],
        [u0, tv, sunk],
      ],
      FRONT,
      stone,
    );
  }
  const [gate0, gate1] = H.gate;
  rail([t0, tv + 0.12], [gate0, tv + 0.12], 0, 1.05, "gilt");
  rail([gate1, tv + 0.12], [t1, tv + 0.12], 0, 1.05, "gilt");
  // Down from the gate to the lawn.
  const lane = (gate0 + gate1) / 2;
  stair(
    b,
    g,
    [tv - 0.02, tv - H.path].map(v => {
      const [x, z] = spot(lane, v);
      return {x, z};
    }),
    0.75,
    false,
  );
  // A low wall of the same thin stone, across the slope to the public steps;
  // and tall old ones either side of those, further up.
  const dry = new Paint(H.dry, LAYER.stacked);
  for (const [line, tall, wideness] of H.walls) {
    for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k];
      const [bx, bz] = line[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const pieces = Math.ceil(len / 2);
      for (let s = 0; s < pieces; s++) {
        const p = (t: number): [number, number] => [
          ax + (bx - ax) * t,
          az + (bz - az) * t,
        ];
        const m = p((s + 0.5) / pieces);
        if ((streets.at(...m)?.d ?? 9) < 0.3) {
          continue;
        }
        const ys = [p(s / pieces), p((s + 1) / pieces)].map(e =>
          heightAt(g, ...e),
        );
        const y = Math.min(...ys) - 0.5;
        const h = Math.max(...ys) + tall - y;
        if (tall > 1) {
          // The public steps go up between these, where they have no rail.
          const [a, e] = [p(s / pieces), p((s + 1) / pieces)].map(([x, z]) => ({
            x,
            y,
            z,
          }));
          bars.add(a, e, h + 0.08, {half: wideness / 2});
        }
        const dx = (bx - ax) / len;
        const dz = (bz - az) / len;
        b.box(m[0], y, m[1], dx, dz, len / pieces + 0.02, wideness, h, dry);
        b.box(
          m[0],
          y + h,
          m[1],
          dx,
          dz,
          len / pieces + 0.02,
          wideness + 0.08,
          0.08,
          coping,
        );
      }
    }
  }
  for (const [u, v, kind, size] of H.plants) {
    const [x, z] = spot(u, v);
    const y = v > tv ? floor : heightAt(g, x, z);
    if (kind === "clipped" || kind === "golden") {
      const golden = kind === "golden";
      const leaf = golden ? H.golden : H.clipped;
      clipped(b, x, y - 0.1, z, size, leaf, golden);
    } else {
      const palm = kind === "palm";
      spiky(b, x, y, z, size, palm, palm ? 0x5c7a3a : 0x8f9a55, random);
    }
  }
  return b.tiles(townMaterial());

  /** Iron railings, plain or with gilded points. */
  function rail(
    a: readonly [number, number],
    c: readonly [number, number],
    y: number,
    tall: number,
    kind: "iron" | "gilt",
  ): void {
    railing(b, [spot(...a), spot(...c)], () => floor + y, kind, tall);
  }

  function disc(m: At, r: number, toward: THREE.Vector3): void {
    const sides = 20;
    const c = at(m);
    const across = new THREE.Vector3(-toward.z, 0, toward.x);
    const rim = (k: number, far: number, out: number): THREE.Vector3 =>
      c
        .clone()
        .addScaledVector(across, Math.cos((k / sides) * Math.PI * 2) * far)
        .addScaledVector(toward, out)
        .add(
          new THREE.Vector3(0, Math.sin((k / sides) * Math.PI * 2) * far, 0),
        );
    for (let k = 0; k < sides; k++) {
      b.tri(
        c.clone().addScaledVector(toward, 0.02),
        rim(k, r, 0.02),
        rim(k + 1, r, 0.02),
        toward,
        IRON,
      );
      b.tri(
        c.clone().addScaledVector(toward, 0.04),
        rim(k, r - 0.1, 0.04),
        rim(k + 1, r - 0.1, 0.04),
        toward,
        new THREE.Color(0x3c5263),
      );
    }
  }
}

const UP_V = new THREE.Vector3(0, 1, 0);
