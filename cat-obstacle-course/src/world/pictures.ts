import * as THREE from "three";
import cuddle from "../assets/pictures/cuddle.jpg";
import curlyDog from "../assets/pictures/curly-dog.jpg";
import drawing from "../assets/pictures/drawing.jpg";
import peace from "../assets/pictures/peace.jpg";
import sisters from "../assets/pictures/sisters.jpg";
import sketchbook from "../assets/pictures/sketchbook.jpg";
import sleepingCat from "../assets/pictures/sleeping-cat.jpg";
import spottyDog from "../assets/pictures/spotty-dog.jpg";

/** The family's own pictures: each with its width over its height. */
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

/** The picture itself, flat, facing into the room from the wall it is on. */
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
  mesh.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
  return mesh;
}
