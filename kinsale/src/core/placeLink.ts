import {ARRIVAL, NEARBY} from "../config";
import type {Near} from "./nearby";

// A link to a spot in the town, and just what is to be seen from it: the game's
// own address with where somebody is after a #. It is how the maps on the web
// write one, so that a person can read it too: north and east in degrees, which
// way they look as a compass has it, metres over the sea, how far up they look,
// how much further off the camera is than usual, whether they are on their feet
// or in the air, and "unseen" if there is nobody to be seen.
//
//   #51.702130,-8.521310,310,26.4,-6,1.5,walk
//   #51.702870,-8.517802,308.2,108.6,-9.4,1,fly,unseen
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
  /** In the air, and not on their feet. */
  flies: boolean;
  // Whatever a link did not say is null.
  /** How high their feet are; or they themselves, in the air. */
  y: number | null;
  /** How far up they look. */
  pitch: number | null;
  /** How far behind them the camera is: 1 is as usual. */
  zoom: number | null;
  /** Nobody is to be seen, only what they see. */
  unseen: boolean | null;
}

const FLY = "fly";
const WALK = "walk";
const UNSEEN = "unseen";

const degrees = (radians: number): number => (radians * 180) / Math.PI;

/** What goes after the #. */
export function spotIn(at: Whereabouts): string {
  /** With no more after the point than there is any use for. */
  const short = (n: number, places: number): string =>
    String(Number(n.toFixed(places)));
  const parts = [
    latOf(at.z).toFixed(6),
    lonOf(at.x).toFixed(6),
    short(((-degrees(at.yaw) % 360) + 360) % 360, 1),
    short(at.y ?? 0, 1),
    short(degrees(at.pitch ?? 0), 1),
    short(at.zoom ?? 1, 2),
    at.flies ? FLY : WALK,
  ];
  if (at.unseen) {
    parts.push(UNSEEN);
  }
  return parts.join(",");
}

export function linkTo(at: Whereabouts): string {
  const {origin, pathname} = window.location;
  return `${origin}${pathname}#${spotIn(at)}`;
}

/** What a link says, or null if it is not to anywhere. */
export function placeIn(hash: string): Whereabouts | null {
  // Some of what a link is sent through writes its commas another way.
  const said = hash.replace(/^#/, "").replace(/%2C/gi, ",").split(",");
  const words = said.filter(part => /^[a-z]+$/.test(part));
  const numbers = said.filter(part => !words.includes(part));
  const [lat, lon, faces = 0, y = null, up = null, zoom = null] =
    numbers.map(Number);
  if (
    numbers.length < 2 ||
    numbers.some(n => n.trim() === "" || !Number.isFinite(Number(n))) ||
    Math.abs(lat - ARRIVAL.lat) > 1 ||
    Math.abs(lon - ARRIVAL.lon) > 1
  ) {
    return null;
  }
  return {
    x: (lon - ARRIVAL.lon) * PER_LON,
    z: (ARRIVAL.lat - lat) * PER_LAT,
    yaw: (-faces * Math.PI) / 180,
    y,
    pitch: up === null ? null : (up * Math.PI) / 180,
    zoom,
    // The first of these links only said how far up they looked in the air.
    flies: words.includes(FLY) || (up !== null && !words.includes(WALK)),
    unseen: words.length === 0 ? null : words.includes(UNSEEN),
  };
}

/** Just stood there, on whatever there is to stand on. */
export const placeAt = (x: number, z: number): Whereabouts => ({
  x,
  z,
  yaw: 0,
  y: null,
  pitch: null,
  zoom: null,
  flies: false,
  unseen: null,
});

const NEAR = /^#near=([^,]+,[^,]+)(?:,([\d.]+))?$/;

/** The part of the town that an address asks for, or null if it wants all
 *  of it: see core/nearby.ts. */
export function nearIn(hash: string): Near | null {
  const said = NEAR.exec(hash.replace(/%2C/gi, ",").replace(/%20/g, ""));
  const spot = said && placeIn(said[1]);
  const r = Number(said?.[2] ?? NEARBY.radius);
  if (spot && r > 0) {
    return {x: spot.x, z: spot.z, r};
  }
  if (hash.startsWith("#near")) {
    console.warn(`${hash} is not a place: try #near=51.7021,-8.5213,150`);
  }
  return null;
}
