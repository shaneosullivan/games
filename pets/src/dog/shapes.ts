/**
 * The soft shapes a dog is made of, as distances to their surfaces: negative
 * inside, positive outside. Melted together they are one animal with no seams.
 */
export type P = readonly [number, number, number];
export type Distance = (x: number, y: number, z: number) => number;
/** A shape, and a ball with all of it inside, to pass over it quickly by. */
export interface Lump {
  at: Distance;
  mid: P;
  round: number;
}

/** Math.hypot guards against overflow and is several times slower for it, and
 *  a dog takes a few million of these. */
export const hyp = (a: number, b: number, c = 0): number =>
  Math.sqrt(a * a + b * b + c * c);

/** One browser's idea of a sine is not quite another's, in the last figure or
 *  so. A shared dog is carved again on somebody else's tablet and has to come out
 *  the same, point for point, so that last figure is left off. */
export const sine = (a: number): number => Math.fround(Math.sin(a));
export const cosine = (a: number): number => Math.fround(Math.cos(a));

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** A sausage, fatter at one end if asked. */
export function capsule(a: P, b: P, ra: number, rb: number): Lump {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const len2 = bx * bx + by * by + bz * bz || 1e-9;
  const at: Distance = (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / len2));
    return hyp(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  };
  return {
    at,
    mid: [a[0] + bx / 2, a[1] + by / 2, a[2] + bz / 2],
    round: Math.sqrt(len2) / 2 + Math.max(ra, rb),
  };
}

/** An egg, turned by `roll` about z and then `tilt` about x. */
export function egg(c: P, r: P, tilt = 0, roll = 0): Lump {
  const [ct, st] = [cosine(tilt), sine(tilt)];
  const [cr, sr] = [cosine(roll), sine(roll)];
  const least = Math.min(...r);
  const at: Distance = (x, y, z) => {
    const dx = x - c[0];
    const dy = y - c[1];
    const dz = z - c[2];
    const qx = dx * cr + dy * sr;
    const qy = dy * cr - dx * sr;
    const py = qy * ct + dz * st;
    const pz = dz * ct - qy * st;
    const k0 = hyp(qx / r[0], py / r[1], pz / r[2]);
    const k1 = hyp(qx / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
    return k1 < 1e-6 ? -least : (k0 * (k0 - 1)) / k1;
  };
  return {at, mid: c, round: Math.max(...r)};
}

/** An ear that stands up: a flattened cone, scooped out at the front. `lean`
 *  tips it outward and `turn` faces it to the side. */
export function cone(
  base: P,
  high: number,
  wide: number,
  lean: number,
  turn: number,
): Lump {
  const outer = capsule([0, 0, 0], [0, high, 0], wide, wide * 0.17);
  const scoop = capsule(
    [0, high * 0.12, wide * 0.78],
    [0, high * 0.88, wide * 0.38],
    wide * 0.82,
    wide * 0.16,
  );
  const [c, s] = [cosine(lean), sine(lean)];
  const [ct, st] = [cosine(turn), sine(turn)];
  const at: Distance = (x, y, z) => {
    const dx = x - base[0];
    const dy = y - base[1];
    const dz = z - base[2];
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    const rx = lx * ct - dz * st;
    const rz = lx * st + dz * ct;
    // Squashed front to back; the 0.6 keeps it an honest distance.
    return Math.max(outer.at(rx, ly, rz / 0.6) * 0.6, -scoop.at(rx, ly, rz));
  };
  return {at, mid: base, round: high + wide};
}
