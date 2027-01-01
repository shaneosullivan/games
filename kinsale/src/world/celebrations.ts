import * as THREE from "three";
import {CELEBRATIONS, Celebration} from "../config";
import {rightNow} from "../core/clock";
import {t} from "../core/words";
import {dress} from "../render/lit";
import type {Moment} from "../render/solar";
import type {MapData} from "./mapData";
import {placard} from "./signs";
import {solids} from "./solids";
import type {Streets} from "./streets";

// Little flags across the streets of the town, from house to house, on a day
// that is a celebration, and a few cloths that say which. There is nothing at
// all on any other day, and where they can hang is only looked for once one
// comes.

type Day = Pick<Moment, "year" | "month" | "day">;

const DAY = 86_400_000;

/** Easter Sunday, by the rule the churches here have gone by since 1752. */
function easter(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d =
    (19 * a +
      b -
      Math.floor(b / 4) -
      Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) +
      15) %
    30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = Math.floor((a + 11 * d + 22 * e) / 451);
  const n = d + e - 7 * f + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** What that day is, if it is anything. */
export function celebrated({year, month, day}: Day): Celebration | null {
  const now = month * 100 + day;
  for (const one of CELEBRATIONS.all) {
    if (one.easter) {
      const off = (Date.UTC(year, month - 1, day) - easter(year)) / DAY;
      if (off >= one.easter[0] && off <= one.easter[1]) {
        return one;
      }
    } else if (one.days) {
      const from = one.days[0] * 100 + one.days[1];
      const to = one.days[2] * 100 + one.days[3];
      // Christmas is over in another year than it began in.
      if (from <= to ? now >= from && now <= to : now >= from || now <= to) {
        return one;
      }
    }
  }
  return null;
}

/** One string, from a wall to the wall across from it. */
interface Line {
  a: THREE.Vector3;
  b: THREE.Vector3;
}

export class Decorations {
  readonly group = new THREE.Group();
  private up: Celebration | null = null;
  private lines: ReadonlyArray<Line> | null = null;

  constructor(
    private readonly map: MapData,
    private readonly streets: Streets,
  ) {}

  /** What is up, for that day in the game or for the real one. */
  show(when: Day): void {
    const one = celebrated(when) ?? celebrated(rightNow());
    if (one === this.up) {
      return;
    }
    this.up = one;
    for (const mesh of this.group.children as Array<THREE.Mesh>) {
      mesh.geometry.dispose();
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    }
    this.group.clear();
    if (one) {
      this.hang(one);
    }
  }

  /** Where there is a house on each side of a street to hang one from. */
  private find(): Array<Line> {
    const {middle, within, apart, across, up, spare} = CELEBRATIONS;
    const {roads} = this.map;
    const lines: Array<Line> = [];
    const spots: Array<readonly [number, number]> = [];
    /** How far it is to a front that is high enough, or nothing if it is too
     *  far or something low is there first. */
    const front = (
      x: number,
      z: number,
      dx: number,
      dz: number,
      high: number,
    ): number | null => {
      for (let d = 1; d < across[1]; d += 0.2) {
        const top = solids.topNear(x + dx * d, z + dz * d, 0.1);
        if (top > high - up + 1) {
          return top > high + spare ? d + 0.1 : null;
        }
      }
      return null;
    };
    for (let i = 0; i < roads.count; i++) {
      const start = roads.starts[i];
      for (let k = 1; k < roads.counts[i]; k++) {
        const [px, pz] = [0, 1].map(n => roads.coords[(start + k - 1) * 2 + n]);
        const [qx, qz] = [0, 1].map(n => roads.coords[(start + k) * 2 + n]);
        const long = Math.hypot(qx - px, qz - pz);
        const [fx, fz] = [(qx - px) / long, (qz - pz) / long];
        for (let d = 0.5; d < long; d += 2) {
          const [x, z] = [px + fx * d, pz + fz * d];
          if (
            Math.hypot(x - middle[0], z - middle[1]) > within ||
            spots.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < apart)
          ) {
            continue;
          }
          const high = this.streets.top(x, z) + up;
          const left = front(x, z, -fz, fx, high);
          const right = left && front(x, z, fz, -fx, high);
          const wide = (left ?? 0) + (right ?? 0);
          if (!left || !right || wide < across[0] || wide > across[1]) {
            continue;
          }
          spots.push([x, z]);
          lines.push({
            a: new THREE.Vector3(x - fz * left, high, z + fx * left),
            b: new THREE.Vector3(x + fz * right, high, z - fx * right),
          });
        }
      }
    }
    return lines;
  }

  private hang(one: Celebration): void {
    this.lines ??= this.find();
    const {lines} = this;
    const {banner} = CELEBRATIONS;
    const worded = new Set<Line>();
    for (const [x, z] of banner.near) {
      const far = ({a, b}: Line): number =>
        Math.hypot((a.x + b.x) / 2 - x, (a.z + b.z) / 2 - z);
      const [best] = lines
        .filter(l => !worded.has(l) && l.a.distanceTo(l.b) > banner.least)
        .sort((l, m) => far(l) - far(m));
      if (best) {
        worded.add(best);
      }
    }
    const flags = new Strip();
    const lights = new Strip();
    for (const line of lines) {
      if (worded.has(line)) {
        this.group.add(...words(one, line, flags));
      } else {
        string(one, line, flags, lights);
      }
    }
    const cloth = flags.mesh(
      dress(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.85,
          side: THREE.DoubleSide,
        }),
      ),
    );
    cloth.castShadow = true;
    this.group.add(cloth);
    if (one.lights) {
      // Lit whatever the time is, and so they only show once it is dark.
      this.group.add(
        lights.mesh(new THREE.MeshBasicMaterial({vertexColors: true})),
      );
    }
  }
}

/** Triangles, each of one colour. */
class Strip {
  private readonly at: Array<number> = [];
  private readonly color: Array<number> = [];

  three(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    {r, g, b: blue}: THREE.Color,
  ): void {
    for (const p of [a, b, c]) {
      this.at.push(p.x, p.y, p.z);
      this.color.push(r, g, blue);
    }
  }

  mesh(material: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, material);
  }
}

const TWINE = new THREE.Color(0xd8d2c0);

const under = (p: THREE.Vector3, by: number): THREE.Vector3 =>
  p.clone().setY(p.y - by);

/** What they hang from: pulled from one wall to the other, and sagging. */
function twine(
  {a, b}: Line,
  sag: number,
  into: Strip,
): (t: number) => THREE.Vector3 {
  const on = (k: number): THREE.Vector3 =>
    under(a.clone().lerp(b, k), sag * 4 * k * (1 - k));
  for (let k = 0; k < 12; k++) {
    const [p, q] = [on(k / 12), on((k + 1) / 12)];
    into.three(p, q, under(q, 0.02), TWINE);
    into.three(p, under(q, 0.02), under(p, 0.02), TWINE);
  }
  return on;
}

function string(one: Celebration, line: Line, into: Strip, lit: Strip): void {
  const {flag, sags, light} = CELEBRATIONS;
  const long = line.a.distanceTo(line.b);
  const on = twine(line, long * sags, into);
  const many = Math.round(long / flag.every);
  const colours = one.flags.map(c => new THREE.Color(c));
  const bulbs = (one.lights ?? []).map(c => new THREE.Color(c));
  const [dx, dz] = [(line.b.x - line.a.x) / long, (line.b.z - line.a.z) / long];
  for (let k = 0; k < many; k++) {
    const u = on((k + (1 - flag.wide) / 2) / many);
    const v = on((k + (1 + flag.wide) / 2) / many);
    const tip = under(u.clone().lerp(v, 0.5), flag.long);
    // They do not all hang the same way.
    const blown = Math.sin(k * 2.3 + line.a.x) * 0.09;
    tip.x -= dz * blown;
    tip.z += dx * blown;
    into.three(u, v, tip, colours[k % colours.length]);
    if (bulbs.length && k > 0) {
      const at = under(on(k / many), light * 1.4);
      const colour = bulbs[k % bulbs.length];
      const side = (x: number, y: number, z: number): THREE.Vector3 =>
        at.clone().add(new THREE.Vector3(x, y, z).multiplyScalar(light));
      const round = [
        side(1, 0, 0),
        side(0, 0, 1),
        side(-1, 0, 0),
        side(0, 0, -1),
      ];
      round.forEach((p, n) => {
        const q = round[(n + 1) % 4];
        lit.three(q, p, side(0, 1.3, 0), colour);
        lit.three(p, q, side(0, -1.6, 0), colour);
      });
    }
  }
}

/** A cloth with what day it is on it, to be read from both ways. */
function words(
  {says, cloth, ink, flags}: Celebration,
  line: Line,
  into: Strip,
): Array<THREE.Mesh> {
  const {wide, high, share} = CELEBRATIONS.banner;
  const long = line.a.distanceTo(line.b);
  twine(line, 0.06, into);
  const across = Math.min(wide, long * share);
  const middle = line.a.clone().lerp(line.b, 0.5);
  middle.y -= 0.07 + high / 2;
  const out = {
    x: -(line.b.z - line.a.z) / long,
    z: (line.b.x - line.a.x) / long,
  };
  return [1, -1].map(side => {
    const way = {x: out.x * side, z: out.z * side};
    const mesh = placard(
      // Each a little in front of the other, or they would show through.
      new THREE.Vector3(
        middle.x + way.x * 0.012,
        middle.y,
        middle.z + way.z * 0.012,
      ),
      way,
      across,
      high,
      [1024, Math.round((1024 * high) / across)],
      (c, w, h) => {
        c.fillStyle = cloth;
        c.fillRect(0, 0, w, h);
        // A row of the flags' own colours along the top and the bottom.
        const each = w / 32;
        for (let k = 0; k < 32; k++) {
          const colour = new THREE.Color(flags[k % flags.length]);
          c.fillStyle = `#${colour.getHexString()}`;
          c.fillRect(k * each, 0, each, h * 0.09);
          c.fillRect(k * each, h * 0.91, each, h * 0.09);
        }
        c.fillStyle = ink;
        c.font = `800 ${h * 0.56}px Georgia, "Times New Roman", serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(t(says), w / 2, h / 2 + h * 0.03, w * 0.92);
      },
      {roughness: 0.9},
    );
    return mesh;
  });
}
