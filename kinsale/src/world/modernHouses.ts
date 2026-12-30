import * as THREE from "three";
import {MODERN_HOUSES} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {MapData, heightAt} from "./mapData";
import type {Streets} from "./streets";

// The new houses at Convent Garden, behind the wall on Winter's Hill. Every
// other house in the town is a box with windows in it and a roof on top, and
// so is what is made of an outline here. These are two flat-roofed boxes one
// on the other: grey render, a wall of glass on the side with the view, and
// round the glass upstairs a deep frame of brown copper.

export interface ModernHouse {
  /** Three corners, x and z of each: where it starts, the end of its front,
   *  and straight back from the start. */
  at: ReadonlyArray<number>;
  /** The parts with a floor upstairs, as shares of it: from and to along the
   *  front, then from and to going back. */
  tops: ReadonlyArray<ReadonlyArray<number>>;
  /** Which way the glass looks: out at the back, or past the end. */
  looks: string;
}

const UP = {x: 0, y: 1, z: 0};

export function buildModernHouses(map: MapData, streets: Streets): THREE.Group {
  const b = new MeshBuilder({cell: 90});
  b.bare(0.5);
  for (const house of MODERN_HOUSES.houses) {
    build(b, house, (x, z) =>
      Math.max(heightAt(map.ground, x, z), streets.top(x, z)),
    );
  }
  return b.tiles(townMaterial());
}

function build(
  b: MeshBuilder,
  {at: c, tops, looks}: ModernHouse,
  lie: (x: number, z: number) => number,
): void {
  const M = MODERN_HOUSES;
  const long = Math.hypot(c[2] - c[0], c[3] - c[1]);
  const deep = Math.hypot(c[4] - c[0], c[5] - c[1]);
  const u = new THREE.Vector3((c[2] - c[0]) / long, 0, (c[3] - c[1]) / long);
  const v = new THREE.Vector3((c[4] - c[0]) / deep, 0, (c[5] - c[1]) / deep);
  // By the door, which is at the start of it: the other end stands clear of
  // the hill, on a wall.
  const foot = Math.max(lie(c[0], c[1]), lie(c[4], c[5])) + 0.08;
  const at = (i: number, j: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(
      c[0] + u.x * i + v.x * j,
      foot + y,
      c[1] + u.z * i + v.z * j,
    );
  const render = new Paint(M.render, LAYER.render);
  const roof = new Paint(M.roof, LAYER.gravel);
  const copper = new Paint(M.brown, LAYER.plain);
  const glass = new Paint(M.glass, LAYER.plain);
  const frame = new Paint(M.frame, LAYER.plain);

  /** A box, by its two corners and its foot and top: the four sides and lid. */
  const box = (
    i0: number,
    i1: number,
    j0: number,
    j1: number,
    low: number,
    high: number,
    side: Paint,
    lid: Paint,
  ): void => {
    const ring = [
      [i0, j0, v, -1],
      [i1, j0, u, 1],
      [i1, j1, v, 1],
      [i0, j1, u, -1],
    ] as const;
    ring.forEach(([i, j, way, sign], k) => {
      const [p, q] = ring[(k + 1) % 4];
      b.quad(
        at(i, j, low),
        at(p, q, low),
        at(p, q, high),
        at(i, j, high),
        way.clone().multiplyScalar(sign),
        side,
      );
    });
    b.quad(
      at(i0, j0, high),
      at(i1, j0, high),
      at(i1, j1, high),
      at(i0, j1, high),
      UP,
      lid,
    );
  };
  /** A flat roof with a rim round it. */
  const lid = (
    i0: number,
    i1: number,
    j0: number,
    j1: number,
    y: number,
    paint: Paint,
  ): void => {
    const [r, e] = [M.rim, M.edge];
    box(i0, i1, j0, j0 + r, y, y + e, paint, paint);
    box(i0, i1, j1 - r, j1, y, y + e, paint, paint);
    box(i0, i0 + r, j0 + r, j1 - r, y, y + e, paint, paint);
    box(i1 - r, i1, j0 + r, j1 - r, y, y + e, paint, paint);
  };
  /** Sheets of glass standing just proud of a wall, with bars between. */
  const sheets = (
    p: readonly [number, number],
    q: readonly [number, number],
    out: THREE.Vector3,
    low: number,
    high: number,
  ): void => {
    const wide = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(wide / M.sheet));
    const on = (t: number, y: number, proud: number): THREE.Vector3 =>
      at(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, y).addScaledVector(
        out,
        proud,
      );
    b.quad(
      on(0, low, 0.03),
      on(1, low, 0.03),
      on(1, high, 0.03),
      on(0, high, 0.03),
      out,
      frame,
    );
    const bar = M.bar / wide;
    for (let k = 0; k < n; k++) {
      const [s, t] = [k / n + bar, (k + 1) / n - bar];
      b.quad(
        on(s, low + M.bar, 0.06),
        on(t, low + M.bar, 0.06),
        on(t, high - M.bar, 0.06),
        on(s, high - M.bar, 0.06),
        out,
        glass,
      );
    }
  };

  const end = looks === "end";
  const F = M.floor;
  box(0, long, 0, deep, -M.sunk, F, render, roof);
  lid(0, long, 0, deep, F, render);
  // Downstairs: the glass, and a door and a window at the front.
  if (end) {
    sheets([long, 0.6], [long, deep - 0.6], u, 0.15, F - 0.45);
    sheets([0, deep * 0.55], [0, deep * 0.9], u.clone().negate(), 0.9, 2.3);
  } else {
    sheets([1.2, deep], [long - 1.2, deep], v, 0.15, F - 0.45);
    sheets([long * 0.55, 0], [long * 0.9, 0], v.clone().negate(), 0.9, 2.3);
  }
  const back = (end ? u : v).clone().negate();
  const step = end ? v : u;
  const door = at(end ? 0 : 2, end ? 2 : 0, 0).addScaledVector(back, 0.05);
  const over = (n: number, y: number): THREE.Vector3 =>
    door
      .clone()
      .addScaledVector(step, n)
      .setY(foot + y);
  b.quad(
    over(-0.55, 0),
    over(0.55, 0),
    over(0.55, 2.2),
    over(-0.55, 2.2),
    back,
    new Paint(M.door, LAYER.planks),
  );

  for (const [a0, a1, b0, b1] of tops) {
    const [i0, i1] = [a0 * long, a1 * long];
    const [j0, j1] = [b0 * deep, b1 * deep];
    const top = F * 2;
    box(i0, i1, j0, j1, F, top, render, roof);
    lid(i0, i1, j0, j1, top, copper);
    const k = M.copper;
    if (end) {
      sheets([i1, j0 + k], [i1, j1 - k], u, F + 0.3, top - 0.05);
      box(i1, i1 + M.out, j0, j0 + k, F + M.edge, top + M.edge, copper, copper);
      box(i1, i1 + M.out, j1 - k, j1, F + M.edge, top + M.edge, copper, copper);
      slab(i1, i1 + M.out, j0 + k, j1 - k, top);
      sheets([i0, j0 + 1], [i0, j0 + 3.4], back, F + 0.9, top - 0.6);
    } else {
      sheets([i0 + k, j1], [i1 - k, j1], v, F + 0.3, top - 0.05);
      box(i0, i0 + k, j1, j1 + M.out, F + M.edge, top + M.edge, copper, copper);
      box(i1 - k, i1, j1, j1 + M.out, F + M.edge, top + M.edge, copper, copper);
      slab(i0 + k, i1 - k, j1, j1 + M.out, top);
      sheets([i0 + 1, j0], [i0 + 3.4, j0], back, F + 0.9, top - 0.6);
    }
  }

  /** The copper over the glass, which is seen from underneath as well. */
  function slab(i0: number, i1: number, j0: number, j1: number, y: number) {
    box(i0, i1, j0, j1, y, y + M.edge, copper, copper);
    b.quad(
      at(i0, j0, y),
      at(i1, j0, y),
      at(i1, j1, y),
      at(i0, j1, y),
      {x: 0, y: -1, z: 0},
      copper,
    );
  }
}
