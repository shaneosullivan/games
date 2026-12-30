import * as THREE from "three";
import {MeshBuilder, Paint, vary} from "../render/builder";
import {LEDGES} from "../config";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {lowWalls} from "./lowWalls";

// The rock all along this shore: slate standing on edge, so that what the sea
// has left of it is long ribs, every one lying the same way.

type Spot = readonly [number, number];

export interface RockLook {
  /** The way the beds run: a unit x and z. */
  strike: Spot;
  slate: number;
  tan: number;
  weed: number;
}

export interface Ledge {
  line: ReadonlyArray<Spot>;
  /** Which side of the line the water is on, 1 or -1. */
  side: number;
  /** How far out they reach, metres; and how pale they are, 0 to 1. */
  out: number;
  pale: number;
}

export function rock(b: MeshBuilder, random: () => number, look: RockLook) {
  const slate = new THREE.Color(look.slate);
  const tan = new THREE.Color(look.tan);
  /** The tops of the ribs there have been since the last `solid`: three
   *  corners after another, x y z. */
  let tops: Array<number> = [];

  /** Rock is under weed where the tide gets to it. */
  const skin = (pale: number, y: number): THREE.Color => {
    const c =
      y < 0.35
        ? new THREE.Color(look.weed)
        : slate.clone().lerp(tan, Math.min(1, pale * (0.6 + random() * 0.7)));
    return vary(new Paint(c, LAYER.rock), random, 0.1);
  };

  /** One bed of the rock: a long rib, sloping up one side and broken off
   *  steep down the other, its top uneven and its ends tapered. */
  const rib = (
    x: number,
    z: number,
    y: number,
    long: number,
    wide: number,
    tall: number,
    pale: number,
  ): void => {
    const turn = (random() - 0.5) * 0.2;
    const [sx, sz] = look.strike;
    const dx = sx * Math.cos(turn) - sz * Math.sin(turn);
    const dz = sx * Math.sin(turn) + sz * Math.cos(turn);
    const n = Math.max(3, Math.round(long / 1.7));
    const rows = Array.from({length: n + 1}, (_, k) => {
      const t = k / n - 0.5;
      const full = k === 0 || k === n ? 0.25 : 0.7 + random() * 0.45;
      const w = wide * (k === 0 || k === n ? 0.6 : 0.85 + random() * 0.3);
      const at = (across: number, up: number): THREE.Vector3 =>
        new THREE.Vector3(
          x + dx * t * long - dz * across,
          y + up,
          z + dz * t * long + dx * across,
        );
      return [
        at(-w * 0.6, -0.7),
        at(-w * 0.45, tall * full * 0.45),
        at(w * 0.3, tall * full),
        at(w * 0.5, -0.7),
      ];
    });
    const color = skin(pale, y + tall * 0.6);
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      for (let r = 0; r < 3; r++) {
        const [p, q, s, t] = [
          rows[k][r],
          rows[k + 1][r],
          rows[k + 1][r + 1],
          rows[k][r + 1],
        ];
        const normal = e1
          .subVectors(q, p)
          .cross(e2.subVectors(t, p))
          .normalize()
          .clone();
        const side = r === 0 ? -1 : r === 2 ? 1 : 0;
        const facing = side
          ? (-dz * normal.x + dx * normal.z) * side
          : normal.y;
        if (r < 2) {
          for (const {x, y, z} of [p, q, s, p, s, t]) {
            tops.push(x, y, z);
          }
        }
        b.quad(p, q, s, t, facing < 0 ? normal.negate() : normal, color);
      }
    }
  };

  /** Ledges the tide has cut, stepping down from `tall` over the water. There
   *  is a rib to every so many square metres. */
  const ledge = (l: Ledge, tall: number, every = 5.5): void => {
    for (let k = 0; k + 1 < l.line.length; k++) {
      const [ax, az] = l.line[k];
      const [bx, bz] = l.line[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const ox = (-(bz - az) / len) * l.side;
      const oz = ((bx - ax) / len) * l.side;
      const many = Math.round((len * l.out) / every);
      for (let c = 0; c < many; c++) {
        const t = random();
        const far = random();
        rib(
          ax + (bx - ax) * t + ox * (far * l.out - 0.5),
          az + (bz - az) * t + oz * (far * l.out - 0.5),
          tall * (1 - far) ** 1.3 - 0.35,
          3.5 + random() * 6,
          1.2 + random() * 1.8,
          0.35 + random() * 0.55,
          l.pale,
        );
      }
    }
    solid();
  };

  /** Makes the ribs there have been so far something to stand on. */
  const solid = (): void => {
    layOver(tops);
    tops = [];
  };
  return {rib, ledge, solid};
}

/** Ribs have gaps between them and drops off the backs of them, and somebody
 *  running over would be in and out of every one. So what is walked on is laid
 *  over the tops: never lower than the rock, and never steeper than
 *  LEDGES.steep from one top down to the next. A wider gap is a pool, with a
 *  bottom to it. */
function layOver(tops: ReadonlyArray<number>): void {
  const {cell, steep, past, drops, pool} = LEDGES;
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let k = 0; k < tops.length; k += 3) {
    x0 = Math.min(x0, tops[k]);
    x1 = Math.max(x1, tops[k]);
    z0 = Math.min(z0, tops[k + 2]);
    z1 = Math.max(z1, tops[k + 2]);
  }
  if (x0 > x1) {
    return;
  }
  x0 -= pool.wide + cell;
  z0 -= pool.wide + cell;
  const width = Math.ceil((x1 + pool.wide + cell - x0) / cell) + 1;
  const depth = Math.ceil((z1 + pool.wide + cell - z0) / cell) + 1;
  const heights = new Float32Array(width * depth).fill(-Infinity);
  /** How far each post is from any rock. */
  const far = new Float32Array(width * depth).fill(Infinity);

  for (let k = 0; k < tops.length; k += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = tops.slice(k, k + 9);
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (area === 0) {
      continue;
    }
    const post = (v: number, from: number): number => (v - from) / cell;
    for (
      let j = Math.ceil(post(Math.min(az, bz, cz), z0));
      j <= post(Math.max(az, bz, cz), z0);
      j++
    ) {
      for (
        let i = Math.ceil(post(Math.min(ax, bx, cx), x0));
        i <= post(Math.max(ax, bx, cx), x0);
        i++
      ) {
        const px = x0 + i * cell - ax;
        const pz = z0 + j * cell - az;
        const s = (px * (cz - az) - pz * (cx - ax)) / area;
        const t = ((bx - ax) * pz - (bz - az) * px) / area;
        if (s >= 0 && t >= 0 && s + t <= 1) {
          const n = j * width + i;
          heights[n] = Math.max(heights[n], ay + (by - ay) * s + (cy - ay) * t);
          far[n] = 0;
        }
      }
    }
  }

  // Down from each to those beside it, once each way over all of them.
  const from = (n: number, m: number, off: number): void => {
    heights[n] = Math.max(heights[n], heights[m] - steep * off);
    far[n] = Math.min(far[n], far[m] + off);
  };
  const across = cell * Math.SQRT2;
  for (const way of [1, -1]) {
    for (let c = 0; c < width * depth; c++) {
      const n = way > 0 ? c : width * depth - 1 - c;
      const i = n % width;
      const j = (n - i) / width;
      if (i === 0 || j === 0 || i === width - 1 || j === depth - 1) {
        continue;
      }
      from(n, n - way, cell);
      from(n, n - way * width, cell);
      from(n, n - way * (width + 1), across);
      from(n, n - way * (width - 1), across);
    }
  }
  for (let n = 0; n < heights.length; n++) {
    heights[n] =
      far[n] > pool.wide
        ? NaN
        : Math.max(
            pool.floor,
            heights[n] - Math.max(0, far[n] - past) * (drops - steep),
          );
  }
  // The broken backs of them would be taken for garden walls, to be jumped.
  // They stick out a little further than the tops do.
  lowWalls.indoors.push((x, z) => {
    const i = Math.round((x - x0) / cell);
    const j = Math.round((z - z0) / cell);
    return (
      i >= 0 && j >= 0 && i < width && j < depth && far[j * width + i] <= past
    );
  });
  decks.patch({x0, z0, cell, width, depth, heights, made: "rock"});
}
