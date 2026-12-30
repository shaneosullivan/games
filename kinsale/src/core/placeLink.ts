import {ARRIVAL} from "../config";

// A link to a spot in the town: the game's own address with where somebody is
// after a #. It is how the maps on the web write one, so that a person can read
// it too: north and east in degrees, which way they face as a compass has it,
// and metres over the sea. In the air there is also how far up they look.
//
//   #51.702130,-8.521310,310,26.4
//
// The first two are enough by themselves.

/** Metres to a degree here, and from there to a place in the world: the same
 *  sums as `toLat` and `toLon` in tools/geo.mjs, which laid the map out. */
const PHI = (ARRIVAL.lat * Math.PI) / 180;
const PER_LAT =
  111132.92 - 559.82 * Math.cos(2 * PHI) + 1.175 * Math.cos(4 * PHI);
const PER_LON = 111412.84 * Math.cos(PHI) - 93.5 * Math.cos(3 * PHI);
export const latOf = (z: number): number => ARRIVAL.lat - z / PER_LAT;
export const lonOf = (x: number): number => ARRIVAL.lon + x / PER_LON;

/** As a compass has it: 0 is north, and 90 is east. */
export function compass(yaw: number): number {
  const turned = Math.round((-yaw * 180) / Math.PI) % 360;
  return (turned + 360) % 360;
}

export interface Whereabouts {
  x: number;
  z: number;
  yaw: number;
  /** How high their feet are; or they themselves, in the air. Not known if the
   *  link did not say. */
  y: number | null;
  /** How far up they look, in the air; null if they are on their feet. */
  pitch: number | null;
}

export function linkTo({x, y, z, yaw, pitch}: Whereabouts): string {
  const parts = [latOf(z).toFixed(6), lonOf(x).toFixed(6), compass(yaw)];
  if (y !== null) {
    parts.push(y.toFixed(1));
    if (pitch !== null) {
      parts.push(Math.round((pitch * 180) / Math.PI));
    }
  }
  const {origin, pathname} = window.location;
  return `${origin}${pathname}#${parts.join(",")}`;
}

/** What a link says, or null if it is not to anywhere. */
export function placeIn(hash: string): Whereabouts | null {
  // Some of what a link is sent through writes its commas another way.
  const said = hash.replace(/^#/, "").replace(/%2C/gi, ",").split(",");
  const [lat, lon, faces = 0, y = null, up = null] = said.map(Number);
  if (
    said.length < 2 ||
    said.some(part => part.trim() === "" || !Number.isFinite(Number(part))) ||
    Math.abs(lat - ARRIVAL.lat) > 1 ||
    Math.abs(lon - ARRIVAL.lon) > 1
  ) {
    return null;
  }
  const most = 80;
  return {
    x: (lon - ARRIVAL.lon) * PER_LON,
    z: (ARRIVAL.lat - lat) * PER_LAT,
    yaw: (-faces * Math.PI) / 180,
    y,
    pitch:
      up === null
        ? null
        : (Math.max(-most, Math.min(most, up)) * Math.PI) / 180,
  };
}
