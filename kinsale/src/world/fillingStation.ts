import * as THREE from "three";
import {FILLING_STATION} from "../config";
import {MeshBuilder, Paint} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {lay} from "./easternKerb";
import type {Frame} from "./frame";
import {MapData, heightAt} from "./mapData";
import {sash, slab, wallBetween} from "./openings";
import {wallAlong} from "./planting";
import {placard} from "./signs";
import {solids} from "./solids";
import {stems} from "./stems";
import {pipe} from "./steps";
import type {Streets} from "./streets";
import {drum} from "./trimmings";

// The filling station on the Eastern Road, with the Spar behind it. Both have
// round roofs of dark ribbed tin, one along the road and one across it: the
// shop's is behind its front wall, and the other sits on top of the canopy.
// From Street View, September 2021, and from the air. `u` is along the front
// of the shop, to the right for somebody at the pumps looking at it; `d` is
// back into the shop, so the pumps are at less than nothing.

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** Three flames leaning over: what is on everything that is green here. */
function flames(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  ["#e2442f", "#f08a24", "#f5d33a", "#7cc242"].forEach((color, k) => {
    const [up, long] = [y + k * size * 0.17, size * (1 - k * 0.13)];
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x, up);
    c.quadraticCurveTo(
      x + long * 0.5,
      up + size * 0.2,
      x + long,
      up - size * 0.28,
    );
    c.quadraticCurveTo(x + long * 0.7, up + size * 0.36, x, up);
    c.fill();
  });
}

const words = (
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tall: number,
  color: string,
  most: number,
  slant = "",
): void => {
  c.fillStyle = color;
  c.font = `${slant} 800 ${tall}px Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y, most);
};

const disc: Draw = (c, w, h) => {
  c.beginPath();
  c.arc(w / 2, h / 2, w * 0.49, 0, Math.PI * 2);
  c.fillStyle = "#e9efe9";
  c.fill();
  c.beginPath();
  c.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2);
  c.fillStyle = "#126b41";
  c.fill();
  flames(c, w * 0.3, h * 0.27, w * 0.4);
  words(c, "top", w / 2, h * 0.68, h * 0.36, "#ffffff", w * 0.8, "italic");
};

const spar: Draw = (c, w, h) => {
  c.fillStyle = "#1c6b3c";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#ffffff";
  c.fillRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
  c.fillStyle = "#d3202c";
  c.fillRect(h * 0.05, h * 0.05, w - h * 1.2, h * 0.9);
  words(c, "SPAR", w * 0.5 - h * 0.3, h * 0.54, h * 0.78, "#fff", w * 0.6);
  // A fir tree in a ring.
  const [x, y] = [w - h * 0.6, h * 0.5];
  c.fillStyle = "#1c6b3c";
  c.beginPath();
  c.arc(x, y, h * 0.4, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.arc(x, y, h * 0.34, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1c6b3c";
  for (const [top, half, deep] of [
    [-0.31, 0.12, 0.2],
    [-0.2, 0.18, 0.22],
    [-0.06, 0.24, 0.24],
  ]) {
    c.beginPath();
    c.moveTo(x, y + top * h);
    c.lineTo(x + half * h, y + (top + deep) * h);
    c.lineTo(x - half * h, y + (top + deep) * h);
    c.fill();
  }
  c.fillRect(x - h * 0.03, y + h * 0.16, h * 0.06, h * 0.14);
};

/** The green board all round the edge of the canopy, `long` metres of it. */
const band =
  (long: number): Draw =>
  (c, w, h) => {
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#1f9a5f");
    shade.addColorStop(0.35, "#0f8450");
    shade.addColorStop(1, "#0a6a3f");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#d8432f";
    c.fillRect(w * 0.3, 0, w * 0.7, h * 0.05);
    c.fillStyle = "#e8ece8";
    c.fillRect(0, h * 0.92, w, h * 0.08);
    flames(c, h * 0.35, h * 0.42, h * 0.85);
    if (long > 5) {
      const size = h * 0.34;
      words(c, "Fuelling Ireland", w * 0.62, h * 0.5, size, "#e3f0e6", w * 0.4);
    }
  };

/** A number for each pump, on a board out from the column between them. */
const pumps =
  (left: number, right: number): Draw =>
  (c, w, h) => {
    c.fillStyle = "#e4e7e6";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#126b41";
    c.fillRect(w * 0.27, 0, w * 0.46, h);
    c.fillStyle = "#cfd3d2";
    c.fillRect(w * 0.47, 0, w * 0.06, h);
    words(c, String(left), w * 0.14, h * 0.54, h * 0.62, "#126b41", w * 0.2);
    words(c, String(right), w * 0.86, h * 0.54, h * 0.62, "#126b41", w * 0.2);
    for (const x of [0.37, 0.63]) {
      flames(c, w * (x - 0.05), h * 0.26, h * 0.3);
      words(c, "top", w * x, h * 0.7, h * 0.3, "#fff", w * 0.16, "italic");
    }
  };

const plate =
  (ground: string, ink: string, lines: ReadonlyArray<string>): Draw =>
  (c, w, h) => {
    c.fillStyle = ground;
    c.fillRect(0, 0, w, h);
    const tall = h / (lines.length + 0.35);
    lines.forEach((line, k) =>
      words(c, line, w / 2, tall * (k + 0.7), tall * 0.8, ink, w * 0.9),
    );
  };

export function buildFillingStation(
  map: MapData,
  streets: Streets,
): THREE.Group {
  const S = FILLING_STATION;
  const b = new MeshBuilder({cell: 90});
  b.bare(0.5);
  const lie = (x: number, z: number): number =>
    Math.max(heightAt(map.ground, x, z), streets.top(x, z));
  const {f, wide} = wallBetween(b, S.left, S.right, S.floor);
  const group = new THREE.Group();
  const pictures = new THREE.Group();
  const show = (
    at: THREE.Vector3,
    out: THREE.Vector3,
    w: number,
    h: number,
    draw: Draw,
    round = false,
  ): void => {
    const tall = 160;
    pictures.add(
      placard(at, out, w, h, [Math.round((tall * w) / h), tall], draw, {
        roughness: 0.45,
        ...(round ? {transparent: true, alphaTest: 0.5} : {}),
      }),
    );
  };

  drawShop(b, f, wide, show);
  drawCanopy(b, f, wide, show);
  drawPumps(b, f, show);
  drawYard(b, f, lie);
  for (const {at, up, faces, size, ground, ink, lines} of S.plates) {
    const [x, z] = at;
    const y = lie(x, z);
    const a = THREE.MathUtils.degToRad(faces);
    const out = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
    b.box(x, y - 0.3, z, out.z, -out.x, 0.07, 0.07, up + 0.5, grey());
    const mid = new THREE.Vector3(x, y + up, z).addScaledVector(out, 0.06);
    show(mid, out, size[0], size[1], plate(ground, ink, lines));
    // And something behind it, or from the back it is not there.
    const back = mid.clone().addScaledVector(out, -0.02);
    b.box(
      back.x,
      back.y - size[1] / 2,
      back.z,
      out.z,
      -out.x,
      size[0],
      0.03,
      size[1],
      grey(),
    );
  }
  group.add(b.tiles(townMaterial()), pictures);
  return group;
}

const grey = (): THREE.Color => new THREE.Color(FILLING_STATION.steel);

type Show = (
  at: THREE.Vector3,
  out: THREE.Vector3,
  w: number,
  h: number,
  draw: Draw,
  round?: boolean,
) => void;

/** A round roof over an oblong, `rise` high in the middle, its ends filled. */
function vault(
  b: MeshBuilder,
  f: Frame,
  [u0, u1, d0, d1]: readonly [number, number, number, number],
  way: "u" | "d",
  foot: number,
  rise: number,
  tin: Paint,
  end: Paint,
): void {
  const [a0, a1, c0, c1] = way === "u" ? [u0, u1, d0, d1] : [d0, d1, u0, u1];
  const spot = (a: number, c: number, y: number): THREE.Vector3 =>
    way === "u" ? f.at(a, c, y) : f.at(c, a, y);
  const lengthways = way === "u" ? f.right : f.back;
  const across = way === "u" ? f.back : f.right;
  const parts = 14;
  const half = (c1 - c0) / 2;
  // The arc of a circle that goes through both edges and the top.
  const round = (half * half + rise * rise) / (2 * rise);
  const most = Math.asin(half / round);
  const arc = (k: number): [number, number] => {
    const t = ((k / parts) * 2 - 1) * most;
    return [
      (c0 + c1) / 2 + Math.sin(t) * round,
      foot + Math.cos(t) * round - round + rise,
    ];
  };
  for (let k = 0; k < parts; k++) {
    const [p, py] = arc(k);
    const [q, qy] = arc(k + 1);
    const t = (((k + 0.5) / parts) * 2 - 1) * most;
    const up = across.clone().multiplyScalar(Math.sin(t)).setY(Math.cos(t));
    b.quad(
      spot(a0, p, py),
      spot(a1, p, py),
      spot(a1, q, qy),
      spot(a0, q, qy),
      up,
      tin,
    );
    // Its underside shows where it hangs out past the end.
    for (const [a, s] of [
      [a0, -1],
      [a1, 1],
    ] as const) {
      const out = lengthways.clone().multiplyScalar(s);
      const at = a - s * 0.12;
      b.quad(
        spot(at, p, foot),
        spot(at, q, foot),
        spot(at, q, qy),
        spot(at, p, py),
        out,
        end,
      );
      pipe(b, spot(a, p, py), spot(a, q, qy), 0.05, end);
    }
  }
}

function drawShop(b: MeshBuilder, f: Frame, wide: number, show: Show): void {
  const S = FILLING_STATION;
  const {eave, split, recess, deep, rise} = S.shop;
  const white = new Paint(S.white, LAYER.render);
  const trim = new THREE.Color(S.frame);
  const red = new THREE.Color(S.red);
  const dark = new THREE.Color(S.dark);
  const low = -1.6;
  const wall = (
    p: readonly [number, number],
    q: readonly [number, number],
    out: THREE.Vector3,
  ): void =>
    b.quad(
      f.at(p[0], p[1], low),
      f.at(q[0], q[1], low),
      f.at(q[0], q[1], eave),
      f.at(p[0], p[1], eave),
      out,
      white,
    );
  wall([0, 0], [split, 0], f.front);
  wall([split, 0], [split, recess], f.right);
  wall([split, recess], [wide, recess], f.front);
  wall([wide, recess], [wide, deep], f.right);
  wall([0, deep], [wide, deep], f.back);
  wall([0, 0], [0, deep], f.left);
  const tin = new Paint(S.tin, LAYER.corrugated);
  vault(b, f, [-0.2, wide + 0.2, -0.15, deep + 0.2], "u", eave, rise, tin, tin);

  // The white part: two windows over the name, and one under it.
  const face = f.face("front", 0);
  const panes = {frame: trim, rim: 0.08, stone: trim, ledge: true};
  for (const [at, sill, w, tall, across] of [
    [3.2, 3.95, 2.9, 1.05, 4],
    [8, 3.95, 2.6, 1.05, 4],
    [7.6, 0.75, 4.1, 1.5, 5],
  ]) {
    sash(b, face, {at, sill, wide: w, tall, panes: [across, 2], ...panes});
  }
  slab(b, face, 1.1, 0, 2.3, 2.3, 0.05, trim);
  show(face.at(6.1, 3.15, 0.09), face.out, 7, 0.95, spar);
  slab(b, face, 2.55, 2.63, 9.65, 3.67, 0.07, trim);

  // Under the canopy: a red doorway, the name again, and a row of windows.
  const inner = f.face("front", recess);
  slab(b, inner, split + 1.2, 0, split + 4.3, 3.05, 0.08, red);
  slab(b, inner, split + 1.7, 0, split + 3.8, 2.25, 0.11, dark);
  for (const u of [split + 2.7, split + 1.75, split + 3.72]) {
    slab(b, inner, u, 0, u + 0.06, 2.25, 0.14, trim);
  }
  const boards = wide - split - 1.6;
  show(
    inner.at(split + 1.2 + boards / 2, 2.72, 0.13),
    inner.out,
    boards,
    0.66,
    spar,
  );
  for (const at of [split + 5.9, split + 8.2]) {
    sash(b, inner, {
      at,
      sill: 0.8,
      wide: 1.9,
      tall: 1.4,
      panes: [4, 2],
      ...panes,
    });
  }
  show(
    inner.at(split + 0.62, 2.35, 0.06),
    inner.out,
    0.85,
    1.5,
    plate("#0f5f3a", "#f4524a", ["147.9", "159.9"]),
  );
  // The ceiling over it, and green across the front of that.
  const {under} = S.canopy;
  b.quad(
    f.at(split, 0, under),
    f.at(wide, 0, under),
    f.at(wide, recess, under),
    f.at(split, recess, under),
    {x: 0, y: -1, z: 0},
    new Paint(S.ceiling, LAYER.planks),
  );
  const front = f.face("front", 0);
  slab(b, front, split, under, wide, eave, 0.02, new THREE.Color(S.green));
}

function drawCanopy(b: MeshBuilder, f: Frame, wide: number, show: Show): void {
  const S = FILLING_STATION;
  const {under, top, out, from, rise, disc: size} = S.canopy;
  const [u0, u1] = [from, wide + 0.15];
  const green = new THREE.Color(S.green);
  const tin = new Paint(S.tin, LAYER.corrugated);
  vault(b, f, [u0 + 0.3, u1 - 0.3, -out + 0.25, 1], "d", top, rise, tin, tin);
  // The lid between the boards and the round roof, and the ceiling.
  for (const [y, ny, paint] of [
    [top, 1, new Paint(S.tin, LAYER.felt)],
    [under, -1, new Paint(S.ceiling, LAYER.planks)],
  ] as const) {
    b.quad(
      f.at(u0, -out, y),
      f.at(u1, -out, y),
      f.at(u1, 0, y),
      f.at(u0, 0, y),
      {x: 0, y: ny, z: 0},
      paint,
    );
  }
  for (const u of [0.22, 0.5, 0.78]) {
    for (const d of [0.2, 0.5, 0.8]) {
      const p = [u0 + (u1 - u0) * u, -out * d] as const;
      f.box(...p, under - 0.03, 0.55, 0.3, 0.03, new THREE.Color(S.lamp));
    }
  }
  // Green on the three sides that are not against the shop.
  for (const [way, where, a0, a1] of [
    ["front", -out, u0, u1],
    ["left", u0, -out, 0],
    ["right", u1, -out, 0],
  ] as const) {
    const face = f.face(way, where);
    slab(b, face, a0, under, a1, top, 0.04, green);
    const mid = face.at((a0 + a1) / 2, (under + top) / 2, 0.06);
    show(mid, face.out, a1 - a0, top - under, band(a1 - a0));
  }
  // A round sign to each side of the corner nearest the town.
  const y = (under + top) / 2 + 0.12;
  const front = f.face("front", -out);
  const left = f.face("left", u0);
  show(front.at(u0 + size * 0.62, y, 0.16), front.out, size, size, disc, true);
  show(left.at(-out + size * 0.62, y, 0.16), left.out, size, size, disc, true);
  solids.add(
    [f.at(u0, -out, 0), f.at(u1, -out, 0), f.at(u1, 0, 0), f.at(u0, 0, 0)],
    f.foot + top + rise * 0.7,
    top - under + rise * 0.7,
  );
}

function drawPumps(b: MeshBuilder, f: Frame, show: Show): void {
  const S = FILLING_STATION;
  const {under} = S.canopy;
  const white = new THREE.Color(S.white);
  const green = new THREE.Color(S.green);
  const black = new THREE.Color(S.dark);
  const blue = new THREE.Color(S.blue);
  const kerb = new Paint(S.kerb, LAYER.concrete);
  S.islands.forEach(({d, columns, pumps: at, long, middle, numbers}) => {
    f.box(middle, d, -0.6, long, 1, 0.74, kerb);
    columns.forEach((u, k) => {
      const p = f.at(u, d, 0.1);
      drum(b, p.x, p.y, p.z, 0.17, 0.17, under - 0.1, 14, white);
      stems.add(p.x, p.z, 0.18, f.foot + under);
      const [left, right] = numbers[k];
      for (const [way, s] of [
        ["front", -1],
        ["back", 1],
      ] as const) {
        const face = f.face(way, d + s * 0.2);
        show(face.at(u, 2.75, 0.02), face.out, 2.1, 0.5, pumps(left, right));
      }
      // Bottles of water one side of it and of oil the other.
      f.box(u - 0.45, d, 0.14, 0.42, 0.55, 1.2, blue);
      f.box(u - 0.45, d, 1.34, 0.42, 0.55, 0.16, white);
    });
    for (const u of at) {
      f.box(u, d, 0.14, 0.95, 0.5, 1.12, green);
      f.box(u, d, 1.26, 0.95, 0.52, 0.42, white);
      f.box(u, d, 1.68, 1, 0.56, 0.24, green);
      const ring = [
        [-0.5, -0.3],
        [0.5, -0.3],
        [0.5, 0.3],
        [-0.5, 0.3],
      ].map(([i, j]) => f.at(u + i, d + j, 0));
      solids.add(ring, f.foot + 1.9);
      for (const way of ["front", "back"] as const) {
        const face = f.face(way, way === "front" ? d - 0.26 : d + 0.26);
        slab(b, face, u - 0.34, 1.33, u + 0.34, 1.6, 0.02, black);
        // Two nozzles, hanging in their holsters with the hose looped down.
        for (const x of [-0.3, 0.3]) {
          slab(b, face, u + x - 0.07, 0.75, u + x + 0.07, 1.15, 0.05, black);
          pipe(
            b,
            face.at(u + x, 1.1, 0.07),
            face.at(u + x * 1.5, 0.45, 0.12),
            0.02,
            black,
          );
          pipe(
            b,
            face.at(u + x * 1.5, 0.45, 0.12),
            face.at(u + x * 1.62, 1.6, 0.05),
            0.02,
            black,
          );
        }
      }
    }
  });
}

/** What is on the ground: setts under the canopy with red round them and a
 *  white line, and the stone walls to the road and to each side. */
function drawYard(
  b: MeshBuilder,
  f: Frame,
  lie: (x: number, z: number) => number,
): void {
  const S = FILLING_STATION;
  const {ring, edge, line, setts} = S.apron;
  const [u0, u1, d0, d1] = ring;
  const strip = (
    a0: number,
    a1: number,
    c0: number,
    c1: number,
  ): Array<readonly [number, number, number, number]> =>
    [c0, c1].map(d => {
      const [p, q] = [f.at(a0, d, 0), f.at(a1, d, 0)];
      return [p.x, p.z, q.x, q.z] as const;
    });
  const look = {piece: 0.7, proud: S.apron.proud};
  lay(b, strip(u0, u1, d0, d1), lie, new Paint(setts, LAYER.setts), look);
  const brick = new Paint(S.apron.brick, LAYER.setts);
  const white = new Paint(S.apron.white, LAYER.plain);
  for (const [out, thick, paint] of [
    [0, edge, brick],
    [edge + 0.15, line, white],
  ] as const) {
    const [a, c] = [u0 - out, u1 + out];
    const [e, g] = [d0 - out, d1];
    lay(b, strip(a - thick, a, e - thick, g), lie, paint, look);
    lay(b, strip(c, c + thick, e - thick, g), lie, paint, look);
    lay(b, strip(a, c, e - thick, e), lie, paint, look);
  }
  const stone = new Paint(S.stone, LAYER.stone);
  const block = new Paint(S.white, LAYER.concrete);
  for (const {points, tall, face} of S.walls) {
    const paint = face === "stone" ? stone : block;
    wallAlong(b, points, lie, tall, 0.42, paint, null, 1.6);
  }
}
