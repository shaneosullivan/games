import * as THREE from "three";
import {BALLOON, UP_CLOSE} from "../config";
import type {BalloonLook} from "../config";
import {UpClose, fitWithin} from "../render/upClose";

// What is painted on each of the balloons. It is one long picture, that goes
// once round: the left edge is where it meets itself, the top is the crown and
// the bottom is the mouth. The middle of it is the front.

type Paint = CanvasRenderingContext2D;

const WIDE = 1536;
const TALL = 1024;

const ellipse = (
  g: Paint,
  x: number,
  y: number,
  w: number,
  h: number,
  turned = 0,
): void => {
  g.beginPath();
  g.ellipse(x, y, w, h, turned, 0, Math.PI * 2);
  g.fill();
};

/** So many upright stripes, over and over. */
const stripes = (g: Paint, colours: ReadonlyArray<string>, times: number) => {
  const each = WIDE / colours.length / times;
  // The first is half at one end and half at the other, with the middle of one
  // at the front.
  for (let k = 0; k <= colours.length * times; k++) {
    g.fillStyle = colours[k % colours.length];
    g.fillRect((k - 0.5) * each, 0, each + 1, TALL);
  }
};

/** All round the bottom, where it is over the flame. */
const skirt = (g: Paint, colour: string): void => {
  g.fillStyle = colour;
  g.fillRect(0, TALL * 0.93, WIDE, TALL * 0.07);
};

/** The sun going down behind the boats, twice, so that it can be seen from
 *  either side. */
function sunset(g: Paint): void {
  const sea = TALL * 0.63;
  const sky = g.createLinearGradient(0, 0, 0, sea);
  for (const [at, colour] of [
    [0, "#3b2a78"],
    [0.3, "#8a3b8f"],
    [0.55, "#e2566b"],
    [0.78, "#ff9345"],
    [1, "#ffd75e"],
  ] as const) {
    sky.addColorStop(at, colour);
  }
  g.fillStyle = sky;
  g.fillRect(0, 0, WIDE, sea);
  for (const x of [WIDE * 0.25, WIDE * 0.75]) {
    g.fillStyle = "rgba(255,240,170,0.35)";
    ellipse(g, x, sea, 190, 205);
    g.fillStyle = "#fff0a0";
    ellipse(g, x, sea, 140, 152);
  }
  // Gulls.
  g.strokeStyle = "#ffffff";
  g.lineWidth = 9;
  g.lineCap = "round";
  for (const [x, y, s] of [
    [0.06, 0.44, 1],
    [0.12, 0.37, 0.8],
    [0.45, 0.4, 1.1],
    [0.52, 0.47, 0.8],
    [0.58, 0.36, 0.9],
    [0.94, 0.4, 1],
  ]) {
    g.beginPath();
    g.arc(WIDE * x - 21 * s, TALL * y, 21 * s, Math.PI * 1.1, Math.PI * 1.95);
    g.moveTo(WIDE * x + 2, TALL * y);
    g.arc(WIDE * x + 21 * s, TALL * y, 21 * s, Math.PI * 1.05, Math.PI * 1.9);
    g.stroke();
  }
  // Waves, each row in front of the last, that meet up all the way round.
  const row = (y: number, many: number, high: number, colour: string): void => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(0, TALL);
    for (let x = 0; x <= WIDE; x += 6) {
      g.lineTo(x, y + Math.sin((x / WIDE) * Math.PI * 2 * many) * high);
    }
    g.lineTo(WIDE, TALL);
    g.fill();
  };
  row(sea, 10, 7, "#2f7fc4");
  for (const [x, sail] of [
    [0.02, "#ffffff"],
    [0.36, "#ffffff"],
    [0.5, "#e23b3b"],
    [0.64, "#ffffff"],
    [0.88, "#e23b3b"],
  ] as const) {
    const at = WIDE * x + 30;
    const y = sea + 40;
    g.fillStyle = "#5b3420";
    g.beginPath();
    g.moveTo(at - 48, y - 14);
    g.lineTo(at + 52, y - 14);
    g.lineTo(at + 32, y + 14);
    g.lineTo(at - 34, y + 14);
    g.fill();
    g.fillStyle = sail;
    g.beginPath();
    g.moveTo(at + 2, y - 150);
    g.lineTo(at + 2, y - 24);
    g.lineTo(at + 58, y - 24);
    g.fill();
    g.fillStyle = "#fff4d8";
    g.beginPath();
    g.moveTo(at - 8, y - 130);
    g.lineTo(at - 8, y - 24);
    g.lineTo(at - 48, y - 24);
    g.fill();
  }
  row(sea + 52, 9, 11, "#2368ad");
  row(sea + 118, 8, 13, "#1a5192");
  row(sea + 190, 7, 13, "#143f78");
}

/** Biscuit, looking out of the front of it, and his stripes all the way round.
 *  His ears are put on by balloon.ts. */
function biscuit(g: Paint): void {
  g.fillStyle = "#f0953c";
  g.fillRect(0, 0, WIDE, TALL);
  g.fillStyle = "#cf6a1e";
  // Down over his back, thick and then to a point.
  for (let k = 0; k < 14; k++) {
    const x = (k / 14) * WIDE;
    const front = Math.abs(x - WIDE / 2) < WIDE * 0.19;
    const [top, end] = front ? [0, 0.17] : [0, k % 2 ? 0.62 : 0.5];
    g.beginPath();
    g.moveTo(x - 27, TALL * top);
    g.lineTo(x + 27, TALL * top);
    g.quadraticCurveTo(x + 24, TALL * end * 0.8, x, TALL * end);
    g.quadraticCurveTo(x - 24, TALL * end * 0.8, x - 27, TALL * top);
    g.fill();
  }
  const m = WIDE / 2;
  const at = (y: number): number => TALL * y;
  // And from the sides of his face.
  for (const s of [-1, 1]) {
    for (const y of [0.4, 0.48, 0.56]) {
      g.beginPath();
      g.moveTo(m + s * 330, at(y) - 17);
      g.quadraticCurveTo(m + s * 250, at(y) - 8, m + s * 205, at(y) + 12);
      g.quadraticCurveTo(m + s * 260, at(y) + 14, m + s * 330, at(y) + 17);
      g.fill();
    }
  }
  // White round his mouth and down his front.
  g.fillStyle = "#fff6ea";
  ellipse(g, m, at(0.79), 215, 215);
  ellipse(g, m - 62, at(0.575), 88, 78);
  ellipse(g, m + 62, at(0.575), 88, 78);
  for (const s of [-1, 1]) {
    const x = m + s * 112;
    g.fillStyle = "#fff6ea";
    ellipse(g, x, at(0.41), 66, 76);
    g.fillStyle = "#58a83f";
    ellipse(g, x, at(0.412), 56, 66);
    g.fillStyle = "#16160f";
    ellipse(g, x - s * 4, at(0.412), 27, 58);
    g.fillStyle = "#ffffff";
    ellipse(g, x - 16, at(0.385), 15, 18);
  }
  g.fillStyle = "#e8788a";
  g.beginPath();
  g.moveTo(m - 36, at(0.503));
  g.quadraticCurveTo(m, at(0.49), m + 36, at(0.503));
  g.quadraticCurveTo(m + 14, at(0.545), m, at(0.548));
  g.quadraticCurveTo(m - 14, at(0.545), m - 36, at(0.503));
  g.fill();
  g.strokeStyle = "#5a2c12";
  g.lineCap = "round";
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(m, at(0.548));
  g.lineTo(m, at(0.575));
  g.arc(m + 38, at(0.575), 38, Math.PI, Math.PI * 0.15, true);
  g.moveTo(m, at(0.575));
  g.arc(m - 38, at(0.575), 38, 0, Math.PI * 0.85);
  g.stroke();
  g.lineWidth = 5;
  g.strokeStyle = "#fffaf2";
  for (const s of [-1, 1]) {
    for (const [y, end] of [
      [0.55, 0.52],
      [0.57, 0.575],
      [0.59, 0.63],
    ]) {
      g.beginPath();
      g.moveTo(m + s * 95, at(y));
      g.lineTo(m + s * 285, at(end));
      g.stroke();
    }
  }
}

const PAINT: Readonly<Record<BalloonLook, (g: Paint) => void>> = {
  rainbow: g => {
    stripes(
      g,
      ["#e5262b", "#ff8a1c", "#ffdc27", "#2fb14a", "#2277dd", "#8339b6"],
      4,
    );
    skirt(g, "#e5262b");
  },
  // Green, white and orange, twice: so that it is the flag from any side.
  ireland: g => {
    stripes(g, ["#fdfdf8", "#ff8a35", "#0f9b58"], 2);
  },
  sunset,
  biscuit,
};

/** What each of them mostly is, from too far off to see what is on it. */
const MAINLY: Readonly<Record<BalloonLook, string>> = {
  rainbow: "#e5262b",
  ireland: "#0f9b58",
  sunset: "#e2566b",
  biscuit: "#f0953c",
};

const painted = new Map<BalloonLook, UpClose>();

/** What a balloon is painted with: the same for all that look like it. */
export function paintOf(look: BalloonLook): UpClose {
  let one = painted.get(look);
  if (!one) {
    one = new UpClose(MAINLY[look], UP_CLOSE.balloon, () => paintBalloon(look));
    painted.set(look, one);
  }
  return one;
}

function paintBalloon(look: BalloonLook): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  // Drawn by the numbers above, and no bigger than the device is to have.
  [canvas.width, canvas.height] = fitWithin(WIDE, TALL);
  const g = canvas.getContext("2d")!;
  g.scale(canvas.width / WIDE, canvas.height / TALL);
  PAINT[look](g);
  // The seams between the strips of cloth it is sewn from, and round it.
  g.fillStyle = "rgba(30,10,30,0.16)";
  const {gores} = BALLOON.shape;
  for (let k = 0; k < gores; k++) {
    g.fillRect((k / gores) * WIDE - 1.5, 0, 3, TALL);
  }
  for (let k = 1; k < 9; k++) {
    g.fillRect(0, (k / 9) * TALL - 1, WIDE, 2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
