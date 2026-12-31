// Where the model is on the Earth, and how to get from there to metres.
//
// The game's world is flat and metric: +x is east, +z is SOUTH (three.js looks
// down -z, so north is "into the screen"), and the origin is the middle of the
// town, about where Pearse Street meets the Long Quay.

export const ORIGIN = {lat: 51.7058, lon: -8.5225};

// The part modelled in full: the town, Scilly, Summercove and Charles Fort to
// the east, Castlepark with James Fort and the Dock beach to the south and
// Sandycove with its island beyond them, the bridge over the Bandon to the
// west, and to the north the Mill Wheel at Abbeylands, and on past that the
// old railway station at Farrangalway, which the rally goes by.
export const CORE_BBOX = {s: 51.672, w: -8.555, n: 51.7395, e: -8.478};

// The ground only, coarsely, as far as you can see from a hill in the middle.
export const OUTER_BBOX = {s: 51.62, w: -8.66, n: 51.79, e: -8.385};

// Metres to a degree at the origin's latitude (the standard series for the
// WGS84 ellipsoid). Across 5 km the error of treating them as constant is a
// few centimetres.
const phi = (ORIGIN.lat * Math.PI) / 180;
export const M_PER_LAT =
  111132.92 - 559.82 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi);
export const M_PER_LON = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi);

/** Metres east of the origin. */
export const toX = lon => (lon - ORIGIN.lon) * M_PER_LON;
/** Metres SOUTH of the origin: the world's z. */
export const toZ = lat => -(lat - ORIGIN.lat) * M_PER_LAT;
export const toLon = x => ORIGIN.lon + x / M_PER_LON;
export const toLat = z => ORIGIN.lat - z / M_PER_LAT;

/** Irish Transverse Mercator (EPSG:2157), which the State's own surveys are in:
 *  metres east and north. The usual series; good to a millimetre here. */
export function toItm(lat, lon) {
  const rad = Math.PI / 180;
  const a = 6378137;
  const f = 1 / 298.257222101;
  const e2 = f * (2 - f);
  const ep = e2 / (1 - e2);
  const [k0, lat0, lon0] = [0.99982, 53.5 * rad, -8 * rad];
  const arc = p =>
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) *
        Math.sin(2 * p) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
  const p = lat * rad;
  const n = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  const t = Math.tan(p) ** 2;
  const c = ep * Math.cos(p) ** 2;
  const d = (lon * rad - lon0) * Math.cos(p);
  return [
    600000 +
      k0 *
        n *
        (d +
          ((1 - t + c) * d ** 3) / 6 +
          ((5 - 18 * t + t ** 2 + 72 * c - 58 * ep) * d ** 5) / 120),
    750000 +
      k0 *
        (arc(p) -
          arc(lat0) +
          n *
            Math.tan(p) *
            (d ** 2 / 2 +
              ((5 - t + 9 * c + 4 * c ** 2) * d ** 4) / 24 +
              ((61 - 58 * t + t ** 2 + 600 * c - 330 * ep) * d ** 6) / 720)),
  ];
}

/** Fractional web-mercator tile coordinates at a zoom. */
export function tileXY(zoom, lat, lon) {
  const n = 2 ** zoom;
  const r = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * n,
    y: ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n,
  };
}

export function tileRange(zoom, bbox) {
  const a = tileXY(zoom, bbox.n, bbox.w);
  const b = tileXY(zoom, bbox.s, bbox.e);
  return {
    x0: Math.floor(a.x),
    x1: Math.floor(b.x),
    y0: Math.floor(a.y),
    y1: Math.floor(b.y),
  };
}
