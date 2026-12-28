// Which wall of a building is its front: the one facing the nearest street.
//
// Used twice, and it has to give the same answer both times: by
// survey-plan.mjs, to stand somebody in front of each building, and by
// build-map.mjs, so that what they saw there goes on that wall.

/** The kinds of road a building fronts on, and a camera car drives down. */
export const STREETS = new Set([
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "living_street",
  "pedestrian",
]);

/** Further than this from a street, metres, and a building has no front. */
export const REACH = 28;

/** The spot on any of the roads nearest a point. Roads are {name, pts}. */
export function nearestOnRoads(roads, x, z) {
  let best = null;
  for (const road of roads) {
    for (let k = 0; k + 1 < road.pts.length; k++) {
      const [ax, az] = road.pts[k];
      const [bx, bz] = road.pts[k + 1];
      const len2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2),
      );
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      const d = Math.hypot(px - x, pz - z);
      if (!best || d < best.d) {
        best = {d, x: px, z: pz, street: road.name, road, along: k + t};
      }
    }
  }
  return best;
}

/**
 * The front wall of an outline (its points, first repeated last), or null if
 * no street is near: the wall whose middle is nearest the road, of those long
 * enough to be a wall and not a corner.
 */
export function frontOf(pts, roads) {
  let x = 0;
  let z = 0;
  for (const p of pts.slice(1)) {
    x += p[0] / (pts.length - 1);
    z += p[1] / (pts.length - 1);
  }
  const first = nearestOnRoads(roads, x, z);
  if (!first || first.d > REACH) {
    return null;
  }
  let front = null;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k];
    const [bx, bz] = pts[k + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 2.5) {
      continue;
    }
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const d = Math.hypot(mx - first.x, mz - first.z);
    if (!front || d < front.d) {
      front = {d, mx, mz, ax, az, bx, bz, len};
    }
  }
  if (!front) {
    return null;
  }
  return {...front, x, z, at: nearestOnRoads(roads, front.mx, front.mz)};
}
