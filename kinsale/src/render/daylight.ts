import * as THREE from "three";
import {DAYLIGHT, HEADLIGHTS, SKY} from "../config";
import {air, bearingTo} from "./air";
import type {Bearing} from "./solar";

// What colour the light is with the sun wherever it is, from noon through a red
// sunset to the stars. Everything that is lit looks at `air` for it.

const {lerp, smoothstep, clamp} = THREE.MathUtils;

/** How much air its light comes through: 1 from straight overhead, and 38
 *  along the ground. */
const through = (up: number): number => {
  const el = Math.max(up, -0.5);
  return (
    1 /
    (Math.sin(THREE.MathUtils.degToRad(el)) +
      0.50572 * (el + 6.07995) ** -1.6364)
  );
};

const colour = new THREE.Color();

/** Puts it there. What comes back is the way the light comes from, for the
 *  shadows. */
export function daylight({azimuth, elevation}: Bearing): THREE.Vector3 {
  const {sky, scatters, moon} = DAYLIGHT;
  const night = elevation < moon.from;
  const base = colour.set(SKY.sunColor);
  if (night) {
    // A full moon, which is always just across from the sun.
    const up = -elevation;
    air.sunDir.value.copy(bearingTo(azimuth + 180, up));
    const risen = smoothstep(up, -moon.from, -moon.from + 8);
    air.sunColor.value
      .set(moon.colour)
      .multiplyScalar(moon.bright * lerp(0.4, 1, risen));
  } else {
    air.sunDir.value.copy(bearingTo(azimuth, elevation));
    // Blue is lost on the way through the air first, and red last.
    const more = through(elevation) - through(SKY.sunElevation);
    const left = smoothstep(elevation, -0.9, 0.8);
    air.sunColor.value.setRGB(
      base.r * Math.min(1.05, Math.exp(-scatters[0] * more)) * left,
      base.g * Math.min(1.05, Math.exp(-scatters[1] * more)) * left,
      base.b * Math.min(1.05, Math.exp(-scatters[2] * more)) * left,
    );
  }

  let k = 1;
  while (k < sky.length - 1 && elevation < sky[k].up) {
    k++;
  }
  const [a, b] = [sky[k - 1], sky[k]];
  const share = clamp((a.up - elevation) / (a.up - b.up), 0, 1);
  const mixed = (to: THREE.Color, from: number, into: number): THREE.Color =>
    to.set(from).lerp(colour.set(into), share);
  mixed(air.zenith.value, a.zenith, b.zenith);
  mixed(air.horizon.value, a.horizon, b.horizon);
  mixed(air.dusk.value, a.dusk, b.dusk).multiplyScalar(
    lerp(a.glow, b.glow, share),
  );
  air.skyPower.value = lerp(a.bright, b.bright, share);
  air.exposure.value = lerp(a.exposure, b.exposure, share);
  air.stars.value = smoothstep(-elevation, 5, 14);
  const [from, to] = HEADLIGHTS.when;
  air.lamps.value = smoothstep(-elevation, -from, -to);
  // As good as along the ground, every bump in it would have a shadow a street
  // long, and the shadow pictures could not keep up.
  return bearingTo(
    night ? azimuth + 180 : azimuth,
    Math.max(DAYLIGHT.lowest, night ? -elevation : elevation),
  );
}
