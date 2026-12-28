#!/usr/bin/env node
// Downloads the raw material the town is built from, into kinsale/.cache.
//
//   node tools/fetch.mjs
//
// Nothing here is checked in; `tools/build-map.mjs` boils it down to the one
// small file the game loads. Run this again only to pick up newer map data.
//
// Sources, and what each asks for in return:
//   OpenStreetMap, via the Overpass API — every building, road, hedge, wood,
//     pier and stretch of coast. © OpenStreetMap contributors, ODbL.
//   Copernicus DEM GLO-30, from the AWS open data set — the shape of the
//     ground. © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
//     2014-2018, provided under COPERNICUS by the European Union and ESA.
//   Terrain tiles ("terrarium" encoding) from the AWS open data set — the
//     far hills on the horizon. Built by Mapzen from public
//     elevation models; see https://github.com/tilezen/joerd for the credits.

import {existsSync, mkdirSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {CORE_BBOX, OUTER_BBOX, tileRange} from "./geo.mjs";

const cache = join(dirname(fileURLToPath(import.meta.url)), "..", ".cache");
// Overpass turns away requests that do not say what is asking.
const HEADERS = {"User-Agent": "kinsale-model-builder/0.1"};

async function get(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {...HEADERS, ...init.headers},
  });
  if (!res.ok) {
    throw new Error(`${res.status} for ${url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function osm() {
  const out = join(cache, "osm.json");
  const {s, w, n, e} = CORE_BBOX;
  const box = `${s},${w},${n},${e}`;
  // Relations are limited to the multipolygons that describe something on
  // the ground. Asked for plainly, the box drags in every boundary that
  // crosses it, up to the outline of Ireland: 60 MB for nothing.
  const query = `[out:json][timeout:120];
(
  way(${box});
  relation(${box})[type=multipolygon][~"^(building|landuse|natural|leisure|amenity|man_made)$"~"."];
);
out body; >; out skel qt;
node(${box})[~"^(natural|amenity|man_made|tourism|historic|place|shop|leisure|seamark:type|highway|crossing|traffic_sign|traffic_calming)$"~"."];
out body;`;
  const body = await get("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: {"Content-Type": "application/x-www-form-urlencoded"},
    body: "data=" + encodeURIComponent(query),
  });
  writeFileSync(out, body);
  console.log(`osm.json  ${(body.length / 1e6).toFixed(1)} MB`);
}

async function terrain(zoom, bbox) {
  const dir = join(cache, "terrarium");
  mkdirSync(dir, {recursive: true});
  const {x0, x1, y0, y1} = tileRange(zoom, bbox);
  let fetched = 0;
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const file = join(dir, `${zoom}_${x}_${y}.png`);
      if (existsSync(file)) {
        continue;
      }
      const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${x}/${y}.png`;
      writeFileSync(file, await get(url));
      fetched++;
    }
  }
  console.log(`terrain z${zoom}  ${fetched} new tiles`);
}

/** The one square degree of the Copernicus model that Kinsale is in. */
async function copernicus() {
  const dir = join(cache, "copernicus");
  mkdirSync(dir, {recursive: true});
  const file = join(dir, "N51W009.tif");
  if (existsSync(file)) {
    return;
  }
  const name = "Copernicus_DSM_COG_10_N51_00_W009_00_DEM";
  writeFileSync(
    file,
    await get(
      `https://copernicus-dem-30m.s3.amazonaws.com/${name}/${name}.tif`,
    ),
  );
  console.log("copernicus  1 new tile");
}

mkdirSync(cache, {recursive: true});
await copernicus();
await terrain(11, OUTER_BBOX);
await osm();
