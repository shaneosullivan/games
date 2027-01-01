import * as THREE from "three";
import {SALON} from "../config";
import {townMaterial} from "../render/lit";
import type {SignSpot} from "./buildings";
import {type Draw, houseKit} from "./houseKit";
import {slab, wallBetween} from "./openings";
import type {Streets} from "./streets";

// Jenny's Grooming Salon on Featherbed Lane. The yellow house is the map's own,
// so all that is made here is what tells anybody that it is there: the name over
// the door and a paw hung out over the path. Going in is src/salon/.

/** Somewhere to go in at. */
export interface Doorway {
  /** Right outside the door, on the ground, and the way that is out of it. */
  door: THREE.Vector3;
  out: THREE.Vector3;
}

export interface GroomingSalon extends Doorway {
  group: THREE.Group;
  signs: Array<SignSpot>;
}

const css = (hex: number): string => `#${new THREE.Color(hex).getHexString()}`;

/** A paw on a round board. */
const paw: Draw = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  const round = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    colour: string,
  ): void => {
    ctx.beginPath();
    ctx.ellipse(w * x, h * y, w * rx, h * ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  const [ink, lilac] = [css(SALON.ink), css(SALON.lilac)];
  round(0.5, 0.5, 0.49, 0.49, ink);
  round(0.5, 0.5, 0.44, 0.44, lilac);
  round(0.5, 0.63, 0.19, 0.15, ink);
  for (const [x, y] of [
    [0.27, 0.47],
    [0.41, 0.31],
    [0.59, 0.31],
    [0.73, 0.47],
  ]) {
    round(x, y, 0.075, 0.1, ink);
  }
};

export function buildGroomingSalon(streets: Streets): GroomingSalon {
  const {left, right, board, hung} = SALON;
  const lie = (x: number, z: number): number => streets.top(x, z);
  const kit = houseKit(lie, 1717);
  const {b, group, signs, flat} = kit;
  const along = SALON.door / Math.hypot(right[0] - left[0], right[1] - left[1]);
  // Measured up from the step, as the lane slopes along the front.
  const {f} = wallBetween(
    b,
    left,
    right,
    lie(
      left[0] + (right[0] - left[0]) * along,
      left[1] + (right[1] - left[1]) * along,
    ),
  );
  const face = f.face("front", 0);
  const ink = flat(SALON.ink);
  const [wide, tall] = board.size;
  slab(
    b,
    face,
    SALON.door - wide / 2 - 0.06,
    board.up - tall / 2 - 0.06,
    SALON.door + wide / 2 + 0.06,
    board.up + tall / 2 + 0.06,
    0.06,
    ink,
  );
  slab(
    b,
    face,
    SALON.door - wide / 2,
    board.up - tall / 2,
    SALON.door + wide / 2,
    board.up + tall / 2,
    0.08,
    flat(SALON.lilac),
  );
  kit.letter(
    face,
    "Jenny's Grooming Salon",
    SALON.door,
    board.up,
    0.095,
    [wide - 0.15, tall - 0.06],
    ink,
    flat(SALON.lilac),
  );
  kit.hung(face, hung.at, hung.up, hung.out, [hung.wide, hung.wide], paw);
  group.add(b.tiles(townMaterial()));
  const door = face.at(SALON.door, 0, 0.3);
  door.y = lie(door.x, door.z);
  return {group, signs, door, out: face.out.clone()};
}
