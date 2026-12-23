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

/** The family's own pictures: the width of each over its height, the wall
 *  across the house it hangs on (by where that is) and how far across. */
export const PICTURES: ReadonlyArray<{
  src: string;
  shape: number;
  wall: number;
  x: number;
}> = [
  {src: sleepingCat, shape: 377 / 448, wall: 18, x: 1.6},
  {src: cuddle, shape: 240 / 400, wall: 40, x: -2.4},
  {src: drawing, shape: 448 / 329, wall: 62, x: 2.6},
  {src: spottyDog, shape: 312 / 448, wall: 80, x: -2.4},
  {src: sketchbook, shape: 448 / 391, wall: 104, x: -4.4},
  {src: peace, shape: 448 / 409, wall: 104, x: 4.4},
  {src: curlyDog, shape: 320 / 448, wall: 147, x: -4},
  {src: sisters, shape: 329 / 448, wall: 147, x: 4},
  {src: catGirl, shape: 332 / 448, wall: 181, x: 3},
];

/** The picture itself, flat, facing whoever is coming. */
export function hang(
  src: string,
  x: number,
  y: number,
  d: number,
  w: number,
  h: number,
): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> {
  const map = new THREE.TextureLoader().load(src);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({map, roughness: 0.7, transparent: true}),
  );
  mesh.position.set(x, y, -d);
  // After the wall, which is see-through as well.
  mesh.renderOrder = 1;
  return mesh;
}
