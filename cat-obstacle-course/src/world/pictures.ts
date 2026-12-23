import * as THREE from "three";
import catGirl from "../assets/pictures/catgirl.jpg";
import cuddle from "../assets/pictures/cuddle.jpg";
import curlyDog from "../assets/pictures/curly-dog.jpg";
import drawing from "../assets/pictures/drawing.jpg";
import peace from "../assets/pictures/peace.jpg";
import sisters from "../assets/pictures/sisters.jpg";
import sketchbook from "../assets/pictures/sketchbook.jpg";
import sleepingCat from "../assets/pictures/sleeping-cat.jpg";
import spottyDog from "../assets/pictures/spotty-dog.jpg";

/** The family's own pictures, down the side walls in this order: the width of
 *  each over its height. Not to be made easier to spot. Finding them is the
 *  fun of it. */
export const PICTURES: ReadonlyArray<{src: string; shape: number}> = [
  {src: sleepingCat, shape: 377 / 448},
  {src: cuddle, shape: 240 / 400},
  {src: drawing, shape: 448 / 329},
  {src: spottyDog, shape: 312 / 448},
  {src: sketchbook, shape: 448 / 391},
  {src: peace, shape: 448 / 409},
  {src: curlyDog, shape: 320 / 448},
  {src: sisters, shape: 329 / 448},
];

/** The ones with a secret behind them (see passages.ts). */
export const CURLY_DOG = curlyDog;
export const DRAWING = drawing;
export const SISTERS = sisters;
export const SPOTTY_DOG = spottyDog;

/** And the one at the very end. */
export const BY_FEEDER = {src: catGirl, shape: 332 / 448, x: 3} as const;

/** The picture itself, flat, facing along the house until it is turned. */
export function hang(
  src: string,
  x: number,
  y: number,
  d: number,
  w: number,
  h: number,
): THREE.Mesh {
  const map = new THREE.TextureLoader().load(src);
  map.colorSpace = THREE.SRGBColorSpace;
  // Mostly seen from along the wall, which smears a picture without this.
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({map, roughness: 0.7}),
  );
  mesh.position.set(x, y, -d);
  return mesh;
}
