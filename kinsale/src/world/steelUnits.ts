import * as THREE from "three";
import {STEEL_UNITS} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {MapData, heightAt} from "./mapData";
import {along} from "./planting";
import {pipe} from "./steps";
import type {Streets} from "./streets";

// The business park off Farm Lane. The map has only the outlines, and what is
// made of an outline is a house: big white blocks full of bedroom windows, or
// one roof over a corner that is not there. They are steel sheds, all built
// the same way: ribbed sheets on a frame, a shallow roof with rows of clear
// sheets in it, a coloured strip round every edge and a shutter to drive in
// by. From Street View, October 2025, and the view from the air.

type Spot = readonly [number, number];
type Side = "near" | "far" | "start" | "end";

export interface SteelUnit {
  /** Three corners: the ridge runs the way from the first to the second, and
   *  the third is across from the first. */
  corners: readonly [Spot, Spot, Spot];
  eave: number;
  ridge: number;
  wall: number;
  roof: number;
  trim: number;
  /** Clear sheets in each side of the roof. */
  lights: number;
  /** The far half starts this much later than the near half does. */
  notch?: number;
  /** Brick to this height, with a row of windows in it on the near side. */
  brick?: number;
  /** The same of bare concrete, with nothing in it. */
  base?: number;
  /** Shutters: which side, how far along it the middle is, wide and tall. */
  doors: ReadonlyArray<readonly [Side, number, number, number]>;
}

export function buildSteelUnits(map: MapData, streets: Streets): THREE.Group {
  const S = STEEL_UNITS;
  const b = new MeshBuilder({cell: 90});
  b.bare(0.5);
  const lie = (x: number, z: number): number =>
    Math.max(heightAt(map.ground, x, z), streets.top(x, z));
  for (const unit of S.units) {
    shed(b, unit, lie);
  }
  for (const line of S.fence.lines) {
    palisade(b, line, lie, S.fence.tall, S.fence.color);
  }
  return b.tiles(townMaterial());
}

function shed(
  b: MeshBuilder,
  s: SteelUnit,
  lie: (x: number, z: number) => number,
): void {
  const S = STEEL_UNITS;
  const [a, e, c] = s.corners;
  const long = Math.hypot(e[0] - a[0], e[1] - a[1]);
  const deep = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const u = new THREE.Vector3((e[0] - a[0]) / long, 0, (e[1] - a[1]) / long);
  const v = new THREE.Vector3((c[0] - a[0]) / deep, 0, (c[1] - a[1]) / deep);
  const foot =
    Math.max(
      ...[
        [0, 0],
        [long, 0],
        [0, deep],
        [long, deep],
      ].map(([i, j]) =>
        lie(a[0] + u.x * i + v.x * j, a[1] + u.z * i + v.z * j),
      ),
    ) + 0.05;
  const at = (i: number, j: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(
      a[0] + u.x * i + v.x * j,
      foot + y,
      a[1] + u.z * i + v.z * j,
    );
  const sheets = new Paint(s.wall, LAYER.cladding);
  const roof = new Paint(s.roof, LAYER.cladding);
  const trim = new THREE.Color(s.trim);
  const clear = new THREE.Color(S.clear);
  const brick = s.base
    ? new Paint(S.concrete, LAYER.concrete)
    : new Paint(S.brick, LAYER.brick);
  const mid = deep / 2;
  const notch = s.notch ?? 0;
  /** How high the roof is, so far across. */
  const top = (j: number): number =>
    s.ridge - ((s.ridge - s.eave) * Math.abs(j - mid)) / mid;
  const back = (n: THREE.Vector3): THREE.Vector3 => n.clone().negate();

  /** A wall from one spot to another, as high at each end as the roof is. */
  const wall = (p: Spot, q: Spot, out: THREE.Vector3): void => {
    const low = s.brick ?? s.base ?? 0;
    if (low) {
      b.quad(
        at(...p, -S.sunk),
        at(...q, -S.sunk),
        at(...q, low),
        at(...p, low),
        out,
        brick,
      );
    }
    const from = low || -S.sunk;
    b.quad(
      at(...p, from),
      at(...q, from),
      at(...q, top(q[1])),
      at(...p, top(p[1])),
      out,
      sheets,
    );
    for (const w of [p, q]) {
      if (w[1] !== mid) {
        pipe(b, at(...w, low), at(...w, top(w[1])), S.strip, trim);
      }
    }
  };
  wall([0, 0], [long, 0], back(v));
  wall([notch, deep], [long, deep], v);
  wall([long, 0], [long, mid], u);
  wall([long, mid], [long, deep], u);
  wall([0, 0], [0, mid], back(u));
  wall([notch, mid], [notch, deep], back(u));
  if (notch) {
    wall([0, mid], [notch, mid], v);
  }

  for (const far of [false, true]) {
    const from = far ? notch : 0;
    const edge = far ? deep : 0;
    const way = far ? 1 : -1;
    const fall = (s.ridge - s.eave) / mid;
    const up = v
      .clone()
      .multiplyScalar(way * fall)
      .setY(1);
    const over = S.over;
    const slope = (i: number, t: number, proud: number): THREE.Vector3 =>
      at(
        i,
        mid + (edge + way * over - mid) * t,
        s.ridge - (s.ridge - s.eave + over * fall) * t + proud,
      );
    b.quad(
      slope(from - over, 1, 0.06),
      slope(long + over, 1, 0.06),
      slope(long + over, 0, 0.06),
      slope(from - over, 0, 0.06),
      up,
      roof,
    );
    for (let k = 0; k < s.lights; k++) {
      const i = from + ((k + 0.5) / s.lights) * (long - from);
      b.quad(
        slope(i - S.light / 2, 0.78, 0.09),
        slope(i + S.light / 2, 0.78, 0.09),
        slope(i + S.light / 2, 0.3, 0.09),
        slope(i - S.light / 2, 0.3, 0.09),
        up,
        clear,
      );
    }
    pipe(
      b,
      slope(from - over, 1, 0),
      slope(long + over, 1, 0),
      S.strip * 1.3,
      trim,
    );
    for (const i of [from - over, long + over]) {
      pipe(b, slope(i, 0, 0), slope(i, 1, 0), S.strip * 1.3, trim);
    }
  }

  // The four sides to put a door in: where it starts, along it, and out of it.
  const sides: Record<Side, [Spot, Spot, THREE.Vector3]> = {
    near: [[0, 0], [1, 0], back(v)],
    far: [[0, deep], [1, 0], v],
    start: [[0, 0], [0, 1], back(u)],
    end: [[long, 0], [0, 1], u],
  };
  const flat = (
    side: Side,
    x: number,
    low: number,
    wide: number,
    tall: number,
    proud: number,
    paint: THREE.Color,
  ): void => {
    const [[i, j], [di, dj], out] = sides[side];
    const p = (n: number, y: number): THREE.Vector3 =>
      at(i + di * n, j + dj * n, y).addScaledVector(out, proud);
    b.quad(
      p(x - wide / 2, low),
      p(x + wide / 2, low),
      p(x + wide / 2, low + tall),
      p(x - wide / 2, low + tall),
      out,
      paint,
    );
  };
  const shutter = new Paint(S.shutter, LAYER.planks);
  for (const [side, x, wide, tall] of s.doors) {
    flat(side, x, 0, wide + 0.5, tall + 0.25, 0.05, trim);
    flat(side, x, 0, wide, tall, 0.08, shutter);
  }
  if (s.brick) {
    const n = Math.floor(long / S.window.every);
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n) * long;
      if (
        s.doors.some(
          ([side, m, wide]) => side === "near" && Math.abs(m - x) < wide,
        )
      ) {
        continue;
      }
      const {wide, tall, sill} = S.window;
      flat("near", x, sill, wide + 0.24, tall + 0.24, 0.04, trim);
      flat("near", x, sill + 0.12, wide, tall, 0.07, new THREE.Color(S.glass));
    }
  }
}

/** A fence of upright steel pales, each cut to a point at the top. */
export function palisade(
  b: MeshBuilder,
  line: ReadonlyArray<Spot>,
  lie: (x: number, z: number) => number,
  tall: number,
  color: number,
): void {
  const {post, pale, every, rails} = STEEL_UNITS.fence;
  const green = new THREE.Color(color);
  along(line, post, lie, (p, q) => {
    const way = q.clone().sub(p).setY(0);
    const len = way.length() || 1;
    way.divideScalar(len);
    const out = new THREE.Vector3(-way.z, 0, way.x);
    b.box(p.x, p.y - 0.4, p.z, way.x, way.z, 0.1, 0.1, tall + 0.3, green);
    for (const y of rails) {
      pipe(b, p.clone().setY(p.y + y), q.clone().setY(q.y + y), 0.025, green);
    }
    const n = Math.max(1, Math.round(len / every));
    for (let k = 0; k < n; k++) {
      const m = p.clone().lerp(q, (k + 0.5) / n);
      for (const s of [-1, 1]) {
        const at = (x: number, y: number): THREE.Vector3 =>
          m
            .clone()
            .addScaledVector(way, x)
            .addScaledVector(out, s * 0.03)
            .setY(m.y + y);
        const n0 = {x: out.x * s, y: 0, z: out.z * s};
        b.quad(
          at(-pale / 2, 0.05),
          at(pale / 2, 0.05),
          at(pale / 2, tall - 0.08),
          at(-pale / 2, tall - 0.08),
          n0,
          green,
        );
        b.tri(
          at(-pale / 2, tall - 0.08),
          at(pale / 2, tall - 0.08),
          at(0, tall),
          n0,
          green,
        );
      }
    }
  });
}
