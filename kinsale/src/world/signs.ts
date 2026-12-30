import * as THREE from "three";
import {leant} from "./plaques";
import {MeshBuilder, sendPicture} from "../render/builder";
import {dress} from "../render/lit";
import {SignSpot} from "./buildings";

// The names over the shops.
//
// Each is lettered here, on one shared sheet, in the colours it was seen in:
// its own strip of painted board with the name on it. Nothing is copied from
// a photograph — only what the sign says and what colour it is.

/** Height of one line of lettering on the sheet, pixels. */
const ROW = 128;
const WIDTH = 4096;
const PAD = 40;

/** Pixels to each one asked for, along and up: see QUALITY.lettering. */
let sharp = 1;
export function letterAt(share: number): void {
  sharp = share;
}

const fontFor = (text: string): string =>
  // Capitals are a sign-writer's block letters; mixed case, a serif.
  text === text.toUpperCase()
    ? `700 ${ROW * 0.62}px "Helvetica Neue", Arial, sans-serif`
    : `700 ${ROW * 0.66}px Georgia, "Times New Roman", serif`;

export function buildSigns(
  spots: Array<SignSpot>,
  maxAnisotropy: number,
): THREE.Mesh {
  const b = new MeshBuilder({cell: Infinity});
  const scratch = document.createElement("canvas").getContext("2d");
  if (!scratch) {
    throw new Error("no 2D canvas to letter the signs on");
  }
  // Shelves: each name takes as much of a row as it is long.
  const placed: Array<{spot: SignSpot; x: number; y: number; w: number}> = [];
  let x = 0;
  let y = 0;
  for (const spot of spots) {
    scratch.font = fontFor(spot.text);
    const w = Math.min(
      WIDTH,
      Math.ceil(scratch.measureText(spot.text).width) + PAD * 2,
    );
    if (x + w > WIDTH) {
      x = 0;
      y += ROW;
    }
    placed.push({spot, x, y, w});
    x += w;
  }
  // No taller than it need be: as a power of two, half of it was blank.
  const height = y + ROW;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * sharp;
  canvas.height = height * sharp;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("no 2D canvas to letter the signs on");
  }
  ctx.scale(sharp, sharp);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  for (const {spot, x: px, y: py, w} of placed) {
    ctx.fillStyle = spot.board.getStyle();
    ctx.fillRect(px, py, w, ROW);
    ctx.font = fontFor(spot.text);
    ctx.fillStyle = spot.color.getStyle();
    ctx.fillText(spot.text, px + w / 2, py + ROW / 2 + 4, w - PAD);

    // As tall as the fascia allows, unless the name is too long for the
    // shop, when it is shrunk until it fits.
    let tall = spot.height;
    let wide = (w / ROW) * tall;
    if (wide > spot.width) {
      tall *= spot.width / wide;
      wide = spot.width;
    }
    const corner = (su: number, sv: number): THREE.Vector3 =>
      new THREE.Vector3(
        spot.position.x + (spot.along.x * su * wide) / 2,
        spot.position.y + (sv * tall) / 2,
        spot.position.z + (spot.along.z * su * wide) / 2,
      );
    const uv = (u: number, v: number): [number, number] => [
      (px + 1 + u * (w - 2)) / WIDTH,
      1 - (py + 1 + v * (ROW - 2)) / height,
    ];
    b.quad(
      corner(-1, -1),
      corner(1, -1),
      corner(1, 1),
      corner(-1, 1),
      {x: spot.facing.x, y: 0, z: spot.facing.z},
      new THREE.Color(1, 1, 1),
      uv(0, 1),
      uv(1, 1),
      uv(1, 0),
      uv(0, 0),
    );
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  sendPicture(texture);
  const mesh = new THREE.Mesh(
    b.geometry(),
    dress(new THREE.MeshStandardMaterial({map: texture, roughness: 0.5})),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** Something lettered or drawn that is not a shop's name: a brass plaque, a
 *  notice. `draw` has a canvas as many pixels as it asks for. */
export function placard(
  middle: THREE.Vector3,
  out: {x: number; z: number},
  wide: number,
  tall: number,
  pixels: readonly [number, number],
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  look: THREE.MeshStandardMaterialParameters = {roughness: 0.6},
  /** How far it leans back from upright, radians. */
  back = 0,
): THREE.Mesh {
  const canvas = document.createElement("canvas");
  const [w, h] = pixels;
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("no 2D canvas to letter a notice on");
  }
  ctx.scale(sharp, sharp);
  draw(ctx, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  sendPicture(map);
  const b = new MeshBuilder({cell: Infinity});
  // To the right of somebody reading it.
  const right = {x: out.z, z: -out.x};
  const face = leant(out, back);
  const corner = (s: number, t: number): THREE.Vector3 =>
    new THREE.Vector3(
      middle.x + right.x * s * (wide / 2),
      middle.y,
      middle.z + right.z * s * (wide / 2),
    ).addScaledVector(face.up, t * (tall / 2));
  b.quad(
    corner(-1, -1),
    corner(1, -1),
    corner(1, 1),
    corner(-1, 1),
    face.out,
    new THREE.Color(1, 1, 1),
    [0.002, 0.002],
    [0.998, 0.002],
    [0.998, 0.998],
    [0.002, 0.998],
  );
  const mesh = new THREE.Mesh(
    b.geometry(),
    dress(new THREE.MeshStandardMaterial({map, ...look})),
  );
  mesh.receiveShadow = true;
  return mesh;
}
