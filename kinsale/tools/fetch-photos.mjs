#!/usr/bin/env node
// Downloads openly licensed, location-tagged photos of the town from
// Wikimedia Commons into .cache/photos/<area>/, for use as reference while
// modelling. Nothing it fetches is checked in.
//
//   node tools/fetch-photos.mjs
//
// Each area's folder gets a sources.json with the page and image URL, the
// coordinates, the licence and the author of every photo, so the photos can
// be deleted and fetched again later. ONE request at a time, and it waits
// when asked to: several downloaders at once from one address get refused.

import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const cache = join(dirname(fileURLToPath(import.meta.url)), "..", ".cache");
const HEADERS = {"User-Agent": "kinsale-model-builder/0.1"};
const API = "https://commons.wikimedia.org/w/api.php";
const PER_AREA = 60;
const WIDTH = 1024;

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, binary = false) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetch(url, {headers: HEADERS});
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get("retry-after")) || 20;
      console.log(`  told to wait ${wait}s`);
      await sleep((wait + 2) * 1000);
      continue;
    }
    if (!res.ok) {
      throw new Error(`${res.status} for ${url}`);
    }
    await sleep(700);
    return binary ? Buffer.from(await res.arrayBuffer()) : res.json();
  }
  throw new Error(`gave up on ${url}`);
}

const api = params =>
  get(`${API}?${new URLSearchParams({format: "json", ...params})}`);

async function categoryFiles(category) {
  const titles = [];
  let cont = {};
  for (let page = 0; page < 4; page++) {
    const r = await api({
      action: "query",
      list: "categorymembers",
      cmtitle: `Category:${category}`,
      cmtype: "file",
      cmlimit: "500",
      ...cont,
    });
    for (const m of r.query?.categorymembers ?? []) {
      titles.push(m.title);
    }
    if (!r.continue) {
      break;
    }
    cont = r.continue;
  }
  console.log(`category ${category}: ${titles.length}`);
  return titles;
}

// What makes a photo no use for modelling a town from the outside.
const SKIP =
  /plaque|sign\b|interior|inside|window in|font\b|grave|bust |memorial|menu|\bmap of|logo|coat of arms|stained|altar|\.svg$|\.pdf$|\.tif|\.ogv|\.webm|cannon|exhibit|museum display|postbox|post box/i;
const WIDE =
  /aerial|panoram|view|from |harbour|harbor|skyline|overlook|drone|estuary|river bandon|built on a hill/i;

function areaOf(photo) {
  const {title, lat, lon, tag} = photo;
  if (tag) {
    return tag;
  }
  if (lat == null) {
    return null;
  }
  const near = (la, lo, m) =>
    Math.hypot((lat - la) * 111250, (lon - lo) * 68980) < m;
  if (near(51.6966, -8.499, 330)) {
    return "charles-fort";
  }
  if (lat < 51.701 && lon < -8.504 && lat > 51.69) {
    return "castlepark";
  }
  if (WIDE.test(title)) {
    return "wide";
  }
  if (lat > 51.703 && lat < 51.7095 && lon < -8.5195 && lon > -8.529) {
    return "town";
  }
  if (lat > 51.6975 && lat < 51.707 && lon >= -8.5225 && lon < -8.499) {
    return "waterfront";
  }
  return "wide";
}

const photos = new Map();
const seed = JSON.parse(
  readFileSync(join(cache, "photo-sources.json"), "utf8"),
);
for (const p of seed.photos) {
  photos.set(p.title, {title: p.title, lat: p.lat, lon: p.lon});
}
for (const [category, tag] of [
  ["Charles Fort (Ireland)", "charles-fort"],
  ["James Fort, Kinsale", "castlepark"],
  ["Kinsale", "wide"],
  ["Kinsale Harbour", "wide"],
  ["Views of Kinsale", "wide"],
  ["Buildings in Kinsale", "town"],
  ["Desmond Castle, Kinsale", "town"],
  ["St. Multose Church, Kinsale", "town"],
]) {
  for (const title of await categoryFiles(category)) {
    const known = photos.get(title);
    // The forts' own categories outrank a guess from coordinates.
    if (!known) {
      photos.set(title, {
        title,
        tag: tag === "wide" && !WIDE.test(title) ? "town" : tag,
      });
    } else if (tag === "charles-fort" || tag === "castlepark") {
      known.tag = tag;
    }
  }
}

const byArea = {};
for (const p of photos.values()) {
  if (SKIP.test(p.title)) {
    continue;
  }
  const area = areaOf(p);
  if (area) {
    (byArea[area] ??= []).push(p);
  }
}

// The forts first: they are modelled by hand and wait on their notes.
for (const area of [
  "charles-fort",
  "castlepark",
  "wide",
  "town",
  "waterfront",
]) {
  const list = byArea[area] ?? [];
  // Spread the choice across the list rather than taking sixty of one street.
  const stride = Math.max(1, list.length / PER_AREA);
  const chosen = [];
  for (
    let i = 0;
    chosen.length < PER_AREA && Math.floor(i) < list.length;
    i += stride
  ) {
    chosen.push(list[Math.floor(i)]);
  }
  const dir = join(cache, "photos", area);
  mkdirSync(dir, {recursive: true});
  const sources = [];
  console.log(`${area}: ${chosen.length} of ${list.length}`);
  for (let i = 0; i < chosen.length; i += 40) {
    const batch = chosen.slice(i, i + 40);
    const r = await api({
      action: "query",
      titles: batch.map(p => p.title).join("|"),
      prop: "imageinfo|coordinates",
      iiprop: "url|extmetadata",
      iiurlwidth: String(WIDTH),
    });
    for (const page of Object.values(r.query?.pages ?? {})) {
      const info = page.imageinfo?.[0];
      if (
        !info?.thumburl ||
        !/^https:\/\/upload\.wikimedia\.org\//.test(info.thumburl)
      ) {
        continue;
      }
      const seedPhoto = photos.get(page.title) ?? {};
      const file =
        String(sources.length).padStart(3, "0") +
        "_" +
        page.title
          .replace(/^File:/, "")
          .replace(/\.[a-z]+$/i, "")
          .replace(/[^a-z0-9]+/gi, "_")
          .slice(0, 60) +
        ".jpg";
      const strip = s => (s ?? "").replace(/<[^>]+>/g, "").trim();
      sources.push({
        file,
        title: page.title,
        page_url: info.descriptionurl,
        image_url: info.thumburl,
        lat: page.coordinates?.[0]?.lat ?? seedPhoto.lat ?? null,
        lon: page.coordinates?.[0]?.lon ?? seedPhoto.lon ?? null,
        licence: strip(info.extmetadata?.LicenseShortName?.value),
        author: strip(info.extmetadata?.Artist?.value),
      });
    }
  }
  for (const s of sources) {
    const out = join(dir, s.file);
    if (!existsSync(out)) {
      writeFileSync(out, await get(s.image_url, true));
    }
  }
  writeFileSync(join(dir, "sources.json"), JSON.stringify(sources, null, 1));
  writeFileSync(join(dir, "READY"), "");
  console.log(`${area}: done, ${sources.length} photos`);
}
