import * as THREE from "three";
import {LIGHT} from "../config";
import {air} from "./air";

// The page is behind the game and never seen: but iOS lays a band along the top
// of it, under the clock, of the same colour as that. Black, it was a dark bar
// across the sky. So it is kept in step with the sky, as in Bee Quest.

const colour = new THREE.Color();

/** The filmic curve in render/picture.ts, near enough for this. */
const film = (x: number): number =>
  THREE.MathUtils.clamp(
    (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14),
    0,
    1,
  );

/** Call when the light has changed. */
export function paintPage(): void {
  // About as far up as the top of the screen looks.
  colour
    .copy(air.horizon.value)
    .lerp(air.zenith.value, 0.55)
    .multiplyScalar(air.skyPower.value * LIGHT.exposure * air.exposure.value);
  colour.setRGB(film(colour.r), film(colour.g), film(colour.b));
  const hex = `#${colour.getHexString()}`;
  document.documentElement.style.backgroundColor = hex;
  document.body.style.backgroundColor = hex;
}
