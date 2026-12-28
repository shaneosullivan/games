// Works out where to stand to look at each building.
//
// For every building near a street it finds the nearest spot on the road and
// the compass bearing from there to the building, which is exactly what a
// street-level viewer needs to be pointed at one house. The lists it writes
// (into .cache/survey/, one file per batch) are worked through by eye; what is
// seen goes into tools/survey/*.json, which build-map.mjs reads.
//
//   node tools/survey-plan.mjs

import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {STREETS, frontOf} from "./front.mjs";
import {toLat, toLon, toX, toZ} from "./geo.mjs";

const CACHE = new URL("../.cache/", import.meta.url);
const osm = JSON.parse(readFileSync(new URL("osm.json", CACHE), "utf8"));

/** Buildings to a batch: about what one sitting gets through. */
const BATCH = 45;
/** Middles of the areas worth the walk, most worth first: x, z, radius. */
const AREAS = [
  ["town", -110, 30, 420],
  ["scilly", 420, 150, 230],
  ["summercove", 1370, 650, 200],
];
const nodes = new Map();
const ways = new Map();
for (const el of osm.elements) {
  if (el.type === "node") {
    nodes.set(el.id, el);
  } else if (el.type === "way" && (el.tags || !ways.has(el.id))) {
    ways.set(el.id, el);
  }
}
const pointsOf = way =>
  way.nodes
    .map(id => nodes.get(id))
    .filter(Boolean)
    .map(n => [toX(n.lon), toZ(n.lat)]);

const roads = [];
for (const way of ways.values()) {
  if (way.tags && STREETS.has(way.tags.highway)) {
    roads.push({name: way.tags.name ?? "", pts: pointsOf(way)});
  }
}
// Shops, pubs and the like mapped as a single point: a hint at what a
// building is, and how its sign is spelt.
const hints = [];
for (const n of nodes.values()) {
  const t = n.tags;
  if (t?.name && (t.shop || t.amenity || t.tourism || t.office || t.craft)) {
    hints.push({
      x: toX(n.lon),
      z: toZ(n.lat),
      name: t.name,
      what: t.shop ?? t.amenity ?? t.tourism ?? t.office ?? t.craft,
    });
  }
}

const targets = [];
for (const way of ways.values()) {
  const t = way.tags;
  if (!t?.building) {
    continue;
  }
  const pts = pointsOf(way);
  if (pts.length < 4) {
    continue;
  }
  const front = frontOf(pts, roads);
  if (!front) {
    continue;
  }
  const {x, z, at} = front;
  const area = AREAS.find(([, ax, az, r]) => Math.hypot(x - ax, z - az) < r);
  if (!area) {
    continue;
  }
  const bearing = (px, pz) =>
    (Math.atan2(px - at.x, -(pz - at.z)) * 180) / Math.PI;
  const heading = bearing(front.mx, front.mz);
  // Where the two ends of the front fall across a 90-degree picture, as
  // fractions of its width from the left.
  const across = (px, pz) => {
    let d = bearing(px, pz) - heading;
    d = ((d + 540) % 360) - 180;
    return Math.abs(d) >= 80
      ? d < 0
        ? 0
        : 1
      : 0.5 + Math.tan((d * Math.PI) / 180) / 2;
  };
  const ends = [across(front.ax, front.az), across(front.bx, front.bz)]
    .map(v => Math.min(1, Math.max(0, v)))
    .sort((p, q) => p - q);
  const near = hints
    .filter(h => Math.hypot(h.x - x, h.z - z) < 14)
    .map(h => `${h.name} (${h.what})`);
  const lat = toLat(at.z).toFixed(6);
  const lon = toLon(at.x).toFixed(6);
  const h = Math.round((heading + 360) % 360);
  targets.push({
    id: way.id,
    area: area[0],
    street: at.street || "(unnamed)",
    roadIndex: roads.indexOf(at.road),
    along: at.along,
    // Which side of the road it is on, so one side is walked at a time.
    side: h,
    metresFromRoad: Math.round(at.d),
    frontMetres: Math.round(front.len),
    // Left and right edges of its front in the picture, 0 to 1.
    inPicture: ends.map(v => Number(v.toFixed(2))),
    heart: Math.hypot(x - AREAS[0][1], z - AREAS[0][2]),
    mapName: t.name,
    mapSays: [t.building, t.amenity, t.shop, t.tourism]
      .filter(v => v && v !== "yes")
      .join(", "),
    mappedNearby: near,
    view: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}&heading=${h}&pitch=${front.d < 7 ? 24 : 12}&fov=90`,
  });
}

// The streets nearest the middle of town first, each walked end to end.
const nearest = new Map();
for (const t of targets) {
  const key = `${t.area}/${t.street}`;
  nearest.set(key, Math.min(nearest.get(key) ?? Infinity, t.heart));
}
targets.sort(
  (a, b) =>
    AREAS.findIndex(v => v[0] === a.area) -
      AREAS.findIndex(v => v[0] === b.area) ||
    nearest.get(`${a.area}/${a.street}`) -
      nearest.get(`${b.area}/${b.street}`) ||
    a.roadIndex - b.roadIndex ||
    a.along - b.along,
);

mkdirSync(new URL("survey/", CACHE), {recursive: true});
let n = 0;
for (let k = 0; k < targets.length; k += BATCH) {
  const batch = targets.slice(k, k + BATCH).map(t => {
    // Only what whoever does the looking needs.
    const rest = {...t};
    for (const working of ["roadIndex", "along", "side", "heart"]) {
      delete rest[working];
    }
    return rest;
  });
  const name = `batch-${String(n++).padStart(2, "0")}.json`;
  writeFileSync(
    new URL(`survey/${name}`, CACHE),
    JSON.stringify(batch, null, 1),
  );
}
const byArea = {};
for (const t of targets) {
  byArea[t.area] = (byArea[t.area] ?? 0) + 1;
}
console.log(`${targets.length} buildings in ${n} batches`, byArea);
