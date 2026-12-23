import * as THREE from "three";
import {HOUSE} from "../config";
import type {Solid} from "./kit";

/** Pixels to a unit. Everything in it is blurred, so this can be coarse. */
const DETAIL = 20;
/** How far the dark spreads out from under a thing. */
const SPREAD = 0.55;

/**
 * The dark that gathers where furniture meets the floor, and the bright
 * shapes the windows throw on it.
 *
 * Painted once onto one long sheet a hair above the floor. The sun's shadows
 * say where the light is coming from; this says that things are *touching*,
 * which is most of what makes a room look solid.
 */
export function groundLight(
  solids: ReadonlyArray<Solid>,
  windows: ReadonlyArray<{side: number; d: number}>,
  pools: ReadonlyArray<{d0: number; d1: number}>,
  d0: number,
  d1: number,
  /** The height of the floor it is for. */
  floor: number,
): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = HOUSE.half * 2 * DETAIL;
  canvas.height = Math.round((d1 - d0) * DETAIL);
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for the floor");
  }
  const px = (x: number): number => (x + HOUSE.half) * DETAIL;
  // The far end of the house is the top of the picture.
  const py = (d: number): number => (d1 - d) * DETAIL;

  // Sunlight through each window, slanting in and leaning down the room.
  for (const {side, d} of windows) {
    if (side < 0 || d < d0 || d > d1) {
      // The sun is round on the right, and only comes in on that side.
      continue;
    }
    for (const [near, far] of [
      [3.3, 4.6],
      [4.8, 6.1],
    ]) {
      for (const half of [-1, 1]) {
        const c = d + half * 0.68;
        const x0 = HOUSE.half - near + 1.4;
        const x1 = HOUSE.half - far + 1.4;
        g.beginPath();
        g.moveTo(px(x0), py(c - 0.58 + near * 0.35));
        g.lineTo(px(x0), py(c + 0.58 + near * 0.35));
        g.lineTo(px(x1), py(c + 0.58 + far * 0.35));
        g.lineTo(px(x1), py(c - 0.58 + far * 0.35));
        g.closePath();
        g.fillStyle = "rgba(255, 226, 165, 0.34)";
        g.fill();
      }
    }
  }

  // Blurred by drawing the shape far off the sheet and letting only its
  // shadow fall on it: Safari has no blur filter for a canvas.
  const away = canvas.width * 4;
  g.shadowOffsetX = away;
  g.fillStyle = "#000";
  const dark = (
    x0: number,
    x1: number,
    a: number,
    b: number,
    blur: number,
    strength: number,
  ): void => {
    g.shadowBlur = blur * DETAIL;
    g.shadowColor = `rgba(38, 20, 10, ${strength})`;
    g.fillRect(px(x0) - away, py(b), (x1 - x0) * DETAIL, (b - a) * DETAIL);
  };
  for (const s of solids) {
    // Not the walls between the rooms: they come and go, and this cannot.
    const wall = s.y1 >= 40 && s.z1 - s.z0 <= HOUSE.wallThick + 0.01;
    const here = -s.z0 > d0 && -s.z1 < d1 && Math.abs(s.y0 - floor) < 0.3;
    if (here && !wall) {
      dark(s.x0, s.x1, -s.z1, -s.z0, SPREAD, 0.62);
      dark(s.x0 - 0.05, s.x1 + 0.05, -s.z1 - 0.05, -s.z0 + 0.05, 0.16, 0.5);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * (HOUSE.half + 0.2);
    dark(x - 0.35, x + 0.35, d0, d1, 0.9, 0.5);
  }

  // No floor there to be painted on.
  for (const p of pools) {
    g.clearRect(0, py(p.d1), canvas.width, (p.d1 - p.d0) * DETAIL);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(HOUSE.half * 2, d1 - d0);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  mesh.position.set(0, floor + 0.06, -(d0 + d1) / 2);
  mesh.renderOrder = 1;
  return mesh;
}
