import * as THREE from "three";
import {TENNIS_CLUB} from "../config";
import {Paint, UP, sendPicture} from "../render/builder";
import {dress, townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {decks} from "./decks";
import {levelPlots} from "./gaaGrounds";
import {banner, houseKit} from "./houseKit";
import {battenLights, block, hipped, slab, wallBetween} from "./openings";
import {bench, bunch} from "./outside";
import {glaze} from "./frame";
import type {MapData} from "./mapData";
import {clipped} from "./planting";
import {ringDistance} from "./ring";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// Kinsale Tennis Club at Snugmore, and the rugby club's pitches beside it: six
// hard courts in four pens stepping down the hill, blue in a brick red
// surround, with lights to play by and a little clubhouse in the middle. Where
// everything is comes off the map and the satellite picture; the rest is from
// Street View (October 2025) and the club's own film from the air (2021).

type Spot = readonly [number, number];

const GROUNDS = TENNIS_CLUB.grounds.flat();

/** Whether a spot is on the club's own ground, where nothing grows wild. */
export function inTennisClub(x: number, z: number): boolean {
  return ringDistance(GROUNDS, x, z) === 0;
}

/** The four corners of each pen. */
export function penCorners(): Array<Array<Spot>> {
  return TENNIS_CLUB.pens.map(({at, run, half}) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([s, t]) => {
      const [u, v] = [s * half[0], t * half[1]];
      return [
        at[0] + run[0] * u - run[1] * v,
        at[1] + run[1] * u + run[0] * v,
      ] as const;
    }),
  );
}

/** Each pen is cut level into the hill. */
export function levelTennisClub(map: MapData): void {
  const {middle, reach, level, bank, pens} = TENNIS_CLUB;
  levelPlots(map, pens, {middle, reach, level, bank});
}

/** Wire netting, in diamonds: once for each square metre. */
function netting(cells: number, ink: string, wide: number): THREE.Texture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  if (c) {
    c.clearRect(0, 0, size, size);
    c.strokeStyle = ink;
    c.lineWidth = wide;
    const gap = size / cells;
    c.beginPath();
    for (let k = -cells; k <= cells * 2; k++) {
      c.moveTo(k * gap, 0);
      c.lineTo(k * gap + size, size);
      c.moveTo(k * gap, 0);
      c.lineTo(k * gap - size, size);
    }
    c.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  sendPicture(map);
  return map;
}

/** Sheets of it, hung between one spot and the next. */
class Netting {
  private at: Array<number> = [];
  private uv: Array<number> = [];

  hang(p: THREE.Vector3, q: THREE.Vector3, low: number, high: number): void {
    const long = p.distanceTo(q);
    const spots: ReadonlyArray<readonly [THREE.Vector3, number, number]> = [
      [p, 0, low],
      [q, long, low],
      [q, long, high],
      [p, 0, low],
      [q, long, high],
      [p, 0, high],
    ];
    for (const [s, u, y] of spots) {
      this.at.push(s.x, s.y + y, s.z);
      this.uv.push(u, y);
    }
  }

  mesh(map: THREE.Texture): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return new THREE.Mesh(
      g,
      dress(
        new THREE.MeshStandardMaterial({
          map,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          roughness: 0.8,
        }),
      ),
    );
  }
}

export function buildTennisClub(streets: Streets): THREE.Group {
  const T = TENNIS_CLUB;
  const lie = streets.top;
  const kit = houseKit(lie, 1983);
  const {b, random, group, low, white, black, stone} = kit;
  const {render, flat, lift, picture} = kit;
  const fence = new Netting();
  const nets = new Netting();
  const green = flat(T.fence.color);
  const steel = flat(0xb9bec1);
  const timber = new Paint(0x6d5a48, LAYER.planks);
  const red = new Paint(T.surround, LAYER.tarmac);
  const blue = new Paint(T.court, LAYER.tarmac);
  const kerb = new Paint(0x8f8d86, LAYER.concrete);

  /** A light on a mast: a bar with a lamp at each end, tilted at the court. */
  const light = (
    foot: THREE.Vector3,
    look: THREE.Vector3,
    tall: number,
    pole: THREE.Color,
    lamps = 2,
  ): void => {
    const way = look.clone().sub(foot).setY(0).normalize();
    drum(b, foot.x, foot.y - 0.4, foot.z, 0.13, 0.08, tall + 0.4, 8, pole);
    const top = foot.clone().setY(foot.y + tall);
    stems.add(foot.x, foot.z, 0.13, top.y);
    b.box(top.x, top.y - 0.05, top.z, -way.z, way.x, 1.5, 0.08, 0.08, steel);
    for (let k = 0; k < lamps; k++) {
      const o = (k / (lamps - 1) - 0.5) * 1.4;
      const [x, z] = [
        top.x - way.z * o + way.x * 0.25,
        top.z + way.x * o + way.z * 0.25,
      ];
      b.box(x, top.y, z, -way.z, way.x, 0.55, 0.7, 0.16, steel);
      b.box(
        x + way.x * 0.05,
        top.y - 0.02,
        z + way.z * 0.05,
        -way.z,
        way.x,
        0.45,
        0.55,
        0.03,
        white,
      );
    }
    b.box(
      foot.x + way.x * 0.16,
      foot.y + 1.6,
      foot.z + way.z * 0.16,
      -way.z,
      way.x,
      0.3,
      0.16,
      0.6,
      steel,
    );
  };

  for (const pen of T.pens) {
    const [hu, hv] = pen.half;
    const [rx, rz] = pen.run;
    const over = (u: number, v: number): Spot => [
      pen.at[0] + rx * u - rz * v,
      pen.at[1] + rz * u + rx * v,
    ];
    // Over the highest ground in it, which was levelled, but the drive beside
    // it may since have pulled an edge of that up or down.
    let y = -Infinity;
    for (let u = -1; u <= 1; u += 0.25) {
      for (let v = -1; v <= 1; v += 0.25) {
        y = Math.max(y, lie(...over(u * hu, v * hv)));
      }
    }
    y += 0.05;
    const at = (u: number, v: number, up: number): THREE.Vector3 => {
      const [x, z] = over(u, v);
      return new THREE.Vector3(x, y + up, z);
    };
    const sheet = (
      [u0, u1]: Spot,
      [v0, v1]: Spot,
      up: number,
      color: THREE.Color,
    ): void =>
      b.quad(
        at(u0, v0, up),
        at(u1, v0, up),
        at(u1, v1, up),
        at(u0, v1, up),
        UP,
        color,
      );
    sheet([-hu, hu], [-hv, hv], 0, pen.small ? blue : red);
    // Laid clear of the grass, so it is this that is stood on and not that.
    decks.quad(
      at(-hu, -hv, 0.015),
      at(hu, -hv, 0.015),
      at(hu, hv, 0.015),
      at(-hu, hv, 0.015),
    );
    // The edge of the slab, down to wherever the ground is.
    const corners: ReadonlyArray<Spot> = [
      [-hu, -hv],
      [hu, -hv],
      [hu, hv],
      [-hu, hv],
    ];
    corners.forEach(([u, v], k) => {
      const [u1, v1] = corners[(k + 1) % 4];
      const [p, q] = [at(u, v, 0.08), at(u1, v1, 0.08)];
      const long = p.distanceTo(q);
      const [ux, uz] = [(q.x - p.x) / long, (q.z - p.z) / long];
      b.box(
        (p.x + q.x) / 2,
        y - 2.2,
        (p.z + q.z) / 2,
        ux,
        uz,
        long + 0.2,
        0.2,
        2.28,
        kerb,
      );
    });

    // ---- the courts in it -------------------------------------------------
    const C = pen.small ? T.small : T.full;
    const line = (u: Spot, v: Spot): void => sheet(u, v, 0.03, white);
    const w = T.line / 2;
    for (const mid of pen.courts) {
      const [long, wide, single, service] = [
        C.long / 2,
        C.wide / 2,
        C.singles / 2,
        C.service,
      ];
      if (!pen.small) {
        const [m, n] = T.apron;
        sheet(
          [-long - m, long + m],
          [mid - wide - n, mid + wide + n],
          0.015,
          blue,
        );
      }
      for (const s of [-1, 1]) {
        line([-long, long], [mid + s * wide - w, mid + s * wide + w]);
        line([-long, long], [mid + s * single - w, mid + s * single + w]);
        line([s * long - w, s * long + w], [mid - wide, mid + wide]);
        line([s * service - w, s * service + w], [mid - single, mid + single]);
        const notch = s * (long - 0.1);
        line([notch - 0.1, notch + 0.1], [mid - w, mid + w]);
      }
      line([-service, service], [mid - w, mid + w]);
      // The net: 1.07 at the posts, and strapped down to 0.91 in the middle.
      const reach = wide + 0.91;
      for (const s of [-1, 1]) {
        const p = at(0, mid + s * reach, 0);
        drum(b, p.x, p.y, p.z, 0.05, 0.05, 1.1, 8, green);
        const bays = 5;
        for (let k = 0; k < bays; k++) {
          const [a, c] = [(reach * k) / bays, (reach * (k + 1)) / bays];
          const h = (v: number): number => 0.91 + 0.16 * (v / reach);
          const [e, g] = [at(0, mid + s * a, 0), at(0, mid + s * c, 0)];
          nets.hang(e, g, 0.04, (h(a) + h(c)) / 2 - 0.02);
          for (const n of [-1, 1]) {
            const o = 0.012 * n;
            b.quad(
              at(o, mid + s * a, h(a) - 0.07),
              at(o, mid + s * c, h(c) - 0.07),
              at(o, mid + s * c, h(c)),
              at(o, mid + s * a, h(a)),
              {x: rx * n, y: 0, z: rz * n},
              white,
            );
          }
        }
      }
      const strap = at(0, mid, 0);
      b.box(strap.x, strap.y, strap.z, -rz, rx, 0.05, 0.04, 0.91, white);
      // An umpire's chair, and a bench each side of it, at the net.
      if (!pen.small) {
        const seat = mid + Math.sign(mid || 1) * (wide + 1.55);
        if (Math.abs(seat) < hv - 0.4) {
          for (const u of [-3, 3]) {
            const p = at(u, seat, 0);
            bench(
              b,
              p,
              Math.atan2(-rz * Math.sign(mid || 1), -rx * Math.sign(mid || 1)),
              green,
              1.5,
            );
          }
        }
      }
    }

    // ---- the fence round it ------------------------------------------------
    const F = T.fence;
    corners.forEach((from, k) => {
      const to = corners[(k + 1) % 4];
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const bays = Math.round(long / F.post);
      const spot = (t: number): THREE.Vector3 =>
        at(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, 0);
      for (let i = 0; i < bays; i++) {
        const [p, q] = [spot(i / bays), spot((i + 1) / bays)];
        const up = (e: THREE.Vector3, h: number): THREE.Vector3 =>
          e.clone().setY(e.y + h);
        pipe(b, up(p, -0.3), up(p, F.tall), 0.035, green);
        // The gate is in the side by the drive, half way along.
        const gate = k === pen.gate && i === Math.floor(bays / 2);
        if (gate) {
          pipe(b, up(q, 0), up(q, F.tall), 0.05, green);
          pipe(b, up(p, 0), up(p, F.tall), 0.05, green);
          pipe(b, up(p, 2.15), up(q, 2.15), 0.03, green);
          fence.hang(p, q, 2.15, F.tall);
          const swung = p
            .clone()
            .lerp(q, 0.35)
            .add(at(0, 0, 0).sub(spot(0.5)).normalize().multiplyScalar(1.1));
          pipe(b, up(p, 0.1), up(swung, 0.1), 0.025, green);
          pipe(b, up(p, 2.1), up(swung, 2.1), 0.025, green);
          pipe(b, up(swung, 0.1), up(swung, 2.1), 0.025, green);
          fence.hang(p, swung, 0.1, 2.1);
          continue;
        }
        fence.hang(p, q, 0, F.tall);
        for (const h of [0.05, F.tall]) {
          pipe(b, up(p, h), up(q, h), 0.018, green);
        }
        if (k === pen.windy) {
          // Dark cloth along the side the wind comes from.
          for (const n of [0.02, -0.02]) {
            const out = at(0, 0, 0).sub(spot(0.5)).normalize();
            b.quad(
              up(p, 0.1).addScaledVector(out, n + 0.05),
              up(q, 0.1).addScaledVector(out, n + 0.05),
              up(q, 2).addScaledVector(out, n + 0.05),
              up(p, 2).addScaledVector(out, n + 0.05),
              {x: out.x * Math.sign(n), y: 0, z: out.z * Math.sign(n)},
              flat(T.cloth),
            );
          }
        }
      }
      if (k === pen.windy && !pen.small) {
        const out = at(0, 0, 0).sub(spot(0.5)).normalize();
        for (const t of pen.courts.length > 1 ? [0.27, 0.73] : [0.5]) {
          const p = spot(t);
          picture(
            {
              at: (u, h, d) =>
                p
                  .clone()
                  .addScaledVector(out, d)
                  .setY(p.y + h + u * 0),
              out,
            },
            0,
            1.35,
            [7.5, 0.95],
            banner("#1d3a2c", "#c9d6cc", ["KINSALE TENNIS CLUB"]),
            0.11,
          );
        }
      }
    });
    for (const [u, v] of pen.lights) {
      const look = at(u * 0.4, 0, 0);
      const foot = at(u, v * (hv + 0.35), 0);
      light(foot, look, T.mast, pen.poles ? timber : steel);
    }
  }

  // ---- the clubhouse ------------------------------------------------------
  {
    const [c0, , , c3] = T.clubhouse;
    const foot = Math.max(...T.clubhouse.map(p => lie(...p))) + 0.12;
    const {f, wide} = wallBetween(b, c0, c3, foot);
    const deep = Math.hypot(
      T.clubhouse[1][0] - c0[0],
      T.clubhouse[1][1] - c0[1],
    );
    const cream = render(0xe9e2cf);
    const tiles = new Paint(0x5f4f45, LAYER.slate);
    const [d0, eave, ridge] = [2.3, 2.75, 5.3];
    block(b, f, [1, wide - 2], [d0, deep - 0.6], [low, eave], cream, null);
    hipped(b, f, [0, wide], [0, deep], eave, ridge, 0.35, tiles, white, random);
    b.quad(
      f.at(-0.3, -0.3, eave - 0.02),
      f.at(wide + 0.3, -0.3, eave - 0.02),
      f.at(wide + 0.3, deep + 0.3, eave - 0.02),
      f.at(-0.3, deep + 0.3, eave - 0.02),
      {x: 0, y: -1, z: 0},
      white,
    );
    // A deck round two sides of it, under the edge of the roof.
    const deck = new Paint(0x8c7a63, LAYER.planks);
    block(b, f, [0, wide], [0, deep], [low, 0], stone, deck);
    const posts: Array<Spot> = [];
    for (let k = 0; k <= 5; k++) {
      posts.push([0.1 + ((wide - 0.2) * k) / 5, 0.1]);
    }
    posts.push(
      [wide - 0.1, deep / 2],
      [wide - 0.1, deep - 0.1],
      [0.1, deep - 0.1],
    );
    for (const [u, d] of posts) {
      f.box(u, d, 0, 0.14, 0.14, eave, white);
    }
    const front = f.face("front", d0);
    const side = f.face("right", wide - 2);
    const panes = (
      on: typeof front,
      [u0, u1]: Spot,
      [y0, y1]: Spot,
      n: number,
    ): void => {
      glaze(b, "square", on, (u0 + u1) / 2, y0, (u1 - u0) / 2, y1 - y0, 0.02);
      battenLights(b, on, [u0, u1], [y0, y1], [n, 1], 0.08, 0.05, white);
    };
    panes(front, [1.7, 4.8], [0.9, 2.2], 3);
    panes(front, [5.6, 8], [0.05, 2.2], 2);
    panes(front, [8.8, 11], [0.9, 2.2], 2);
    panes(side, [d0 + 0.8, d0 + 4], [0.6, 2.2], 3);
    panes(side, [d0 + 4.8, deep - 1.2], [0.05, 2.2], 2);
    panes(f.face("back", deep - 0.6), [2, 5], [0.9, 2.1], 3);
    panes(f.face("back", deep - 0.6), [7, 10], [0.9, 2.1], 3);
    const name = banner("#123f7c", "#ffffff", ["KINSALE TENNIS CLUB"]);
    picture(f.face("front", -0.36), wide / 2, eave + 0.32, [5.2, 0.5], name);
    const rail = flat(0x2f62ac);
    for (const [u0, u1] of [
      [0.1, 5.4],
      [8.2, wide - 0.1],
    ]) {
      for (const h of [0.5, 1]) {
        pipe(b, f.at(u0, 0.1, h), f.at(u1, 0.1, h), 0.025, rail);
      }
    }
    for (const u of [2.6, 10]) {
      bench(
        b,
        f.at(u, d0 - 0.4, 0),
        Math.atan2(-f.front.x, f.front.z),
        flat(0x6c4a30),
        1.8,
      );
    }
    slab(b, f.face("left", 1), 4, 0, 5, 2.05, 0.05, rail);
  }

  // ---- the board and the stone at the way in ------------------------------
  {
    const {at: spot, look} = T.board;
    const wide = 3.6;
    const {f} = wallBetween(b, spot, look, lie(...spot));
    f.box(wide / 2, 0.1, 0, wide, 0.12, 2.2, timber);
    picture(
      f.face("front", 0.02),
      wide / 2,
      1.2,
      [wide - 0.1, 1.6],
      banner("#14336b", "#eaf2ff", [
        "KINSALE TENNIS CLUB",
        "Enjoy your game",
        "PLEASE DRIVE SLOWLY",
        "A members only club",
      ]),
    );
    const [x, z] = T.stone;
    const y = lie(x, z);
    drum(
      b,
      x,
      y - 0.2,
      z,
      0.95,
      0.62,
      1.05,
      7,
      new Paint(0x8b8880, LAYER.rock),
    );
    const g = lift(f.face("front", 0), 0);
    const p = new THREE.Vector3(x, y, z).addScaledVector(f.front, 0.78);
    picture(
      {
        ...g,
        at: (u, h, d) =>
          p
            .clone()
            .addScaledVector(f.front, d)
            .setY(y + h + u * 0),
      },
      0,
      0.5,
      [0.9, 0.5],
      banner("#ecebe6", "#3a3a3a", ["Kinsale", "Tennis Club"]),
    );
    bunch(
      b,
      p
        .clone()
        .addScaledVector(f.front, 0.25)
        .setY(y + 0.15),
      [0.5, 0.18, 0.5],
      random,
      0.6,
    );
  }

  // Golden cypresses down the windy side of the lowest pen.
  {
    const pen = T.pens[T.pens.length - 1];
    const [rx, rz] = pen.run;
    for (let k = 0; k < 13; k++) {
      const u = -pen.half[0] + 1 + k * 2.6;
      const v = T.cypresses * (pen.half[1] + 1.6);
      const x = pen.at[0] + rx * u - rz * v;
      const z = pen.at[1] + rz * u + rx * v;
      const size = 1.5 + random() * 0.5;
      clipped(
        b,
        x,
        lie(x, z) - 0.1,
        z,
        size,
        k % 3 ? 0xb8a52c : 0x9a9a34,
        true,
      );
    }
  }

  // ---- the rugby club's pitches next door ---------------------------------
  T.rugby.forEach((ring, which) => {
    const [a, c, , e] = ring;
    const across = (u: number, v: number): Spot => [
      a[0] + (c[0] - a[0]) * u + (e[0] - a[0]) * v,
      a[1] + (c[1] - a[1]) * u + (e[1] - a[1]) * v,
    ];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const wide = Math.hypot(e[0] - a[0], e[1] - a[1]);
    // Chalk, laid along the grass a few metres at a time.
    const chalk = (from: Spot, to: Spot): void => {
      const [p, q] = [across(...from), across(...to)];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const n = Math.max(1, Math.round(len / 2.5));
      const [ox, oz] = [
        (-(q[1] - p[1]) / len) * 0.07,
        ((q[0] - p[0]) / len) * 0.07,
      ];
      const on = (t: number, s: number): THREE.Vector3 => {
        const x = p[0] + (q[0] - p[0]) * t + ox * s;
        const z = p[1] + (q[1] - p[1]) * t + oz * s;
        return new THREE.Vector3(x, lie(x, z) + 0.05, z);
      };
      for (let k = 0; k < n; k++) {
        const [t0, t1] = [k / n, (k + 1) / n];
        b.quad(on(t0, -1), on(t1, -1), on(t1, 1), on(t0, 1), UP, white);
      }
    };
    const [m, w] = [2 / long, 2 / wide];
    const goal = 9 / long;
    for (const u of [m, goal, 0.5, 1 - goal, 1 - m]) {
      chalk([u, w], [u, 1 - w]);
    }
    for (const u of [goal + 22 / long, 1 - goal - 22 / long]) {
      chalk([u, w], [u, 1 - w]);
    }
    chalk([m, w], [1 - m, w]);
    chalk([m, 1 - w], [1 - m, 1 - w]);
    for (const u of [0.5 - 10 / long, 0.5 + 10 / long]) {
      for (let v = 0.06; v < 0.94; v += 0.12) {
        chalk([u, v], [u, v + 0.05]);
      }
    }
    for (const u of [goal, 1 - goal]) {
      const feet = [-2.8, 2.8].map(o => {
        const [x, z] = across(u, 0.5 + o / wide);
        return new THREE.Vector3(x, lie(x, z), z);
      });
      for (const p of feet) {
        pipe(b, p, p.clone().setY(p.y + 11), 0.06, white);
        drum(b, p.x, p.y, p.z, 0.24, 0.24, 1.9, 10, flat(0x1f4aa0));
      }
      const [p, q] = feet.map(g => g.clone().setY(g.y + 3));
      pipe(b, p, q, 0.06, white);
    }
    if (which === 0) {
      const middle = new THREE.Vector3(...[...across(0.5, 0.5), 0]);
      middle.set(middle.x, 0, middle.y);
      for (const [u, v] of [
        [0.2, -0.05],
        [0.8, -0.05],
        [0.2, 1.05],
        [0.8, 1.05],
      ] as ReadonlyArray<Spot>) {
        const [x, z] = across(u, v);
        light(new THREE.Vector3(x, lie(x, z), z), middle, 15, steel, 4);
      }
      // Black rails between the grass and the cars.
      const n = 40;
      let last: THREE.Vector3 | null = null;
      for (let k = 0; k <= n; k++) {
        const [x, z] = across(k / n, 1 + 3 / wide);
        const p = new THREE.Vector3(x, lie(x, z), z);
        pipe(b, p, p.clone().setY(p.y + 1.05), 0.06, black);
        if (last) {
          for (const h of [0.5, 0.95]) {
            pipe(
              b,
              last.clone().setY(last.y + h),
              p.clone().setY(p.y + h),
              0.045,
              black,
            );
          }
        }
        last = p;
      }
    }
  });

  group.add(b.tiles(townMaterial()));
  group.add(fence.mesh(netting(12, "#22382d", 2.4)));
  group.add(nets.mesh(netting(18, "#1a1d1e", 2.6)));
  return group;
}
