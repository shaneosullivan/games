// Fetches the pictures of the Earth that the loading flight comes down through,
// each closer than the last, from all of it to the coast round Kinsale.
// Writes src/assets/globe-*.webp. Needs `cwebp` (it comes with libwebp).
//
// They are NASA's, from its Global Imagery Browse Services, and in the public
// domain: Blue Marble from far off, and Landsat (WELD) for the two nearest.
//
// What each covers is written twice: here, and in ARRIVAL in src/config.ts.

import {execFileSync} from "node:child_process";
import {mkdirSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, "..", ".cache", "globe");
const assets = join(here, "..", "src", "assets");
const HEADERS = {"User-Agent": "kinsale-model-builder/0.1"};
const BLUE_MARBLE = "BlueMarble_ShadedRelief_Bathymetry";
const LANDSAT = "Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual";

/** `box` is south, west, north, east, in degrees. */
const PICTURES = [
  {
    name: "world",
    layer: BLUE_MARBLE,
    box: [-90, -180, 90, 180],
    size: [2048, 1024],
  },
  {
    name: "europe",
    layer: BLUE_MARBLE,
    box: [35, -38, 68, 24],
    size: [1600, 1200],
  },
  {
    name: "britain",
    layer: BLUE_MARBLE,
    box: [47.5, -17, 59.5, 3],
    size: [1500, 1440],
  },
  {
    name: "munster",
    layer: LANDSAT,
    // Not further south: the satellite's passes have white edges out at sea.
    box: [51.05, -10.9, 52.8, -6.15],
    size: [1400, 835],
  },
  {
    name: "coast",
    layer: LANDSAT,
    box: [51.45, -8.93, 51.96, -8.11],
    size: [1024, 1024],
  },
];

mkdirSync(cache, {recursive: true});
await Promise.all(
  PICTURES.map(async ({name, layer, box, size}) => {
    const query = new URLSearchParams({
      SERVICE: "WMS",
      REQUEST: "GetMap",
      VERSION: "1.3.0",
      LAYERS: layer,
      STYLES: "",
      CRS: "EPSG:4326",
      BBOX: box.join(","),
      WIDTH: String(size[0]),
      HEIGHT: String(size[1]),
      FORMAT: "image/jpeg",
    });
    const res = await fetch(
      `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?${query}`,
      {headers: HEADERS},
    );
    // Something wrong with the question is answered with 200 and some XML.
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
      throw new Error(`${res.status} for ${name}: ${await res.text()}`);
    }
    const jpg = join(cache, `${name}.jpg`);
    writeFileSync(jpg, Buffer.from(await res.arrayBuffer()));
    const out = join(assets, `globe-${name}.webp`);
    execFileSync("cwebp", ["-quiet", "-q", "72", "-m", "6", jpg, "-o", out]);
    console.log(out);
  }),
);
