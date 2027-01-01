#!/usr/bin/env node
// Boils the downloads in .cache down to src/assets/kinsale-map.bin, the one
// file the game loads: the shape of the ground, and every building, road,
// hedge, wood and pier as plain outlines in metres.
//
//   node tools/fetch.mjs       # once, or to pick up newer map data
//   node tools/build-map.mjs   # after changing anything in here
//
// The game turns the outlines into meshes when it starts (src/world/), so how
// a house or a hedge LOOKS is decided there, and can be tuned without coming
// back here. This file only decides what is where.
//
// The file is a 4-byte length, that many bytes of JSON, then the arrays the
// JSON points into. See src/world/mapData.ts for the reading side.

import {existsSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {inflateSync} from "node:zlib";
import {STREETS, frontOf} from "./front.mjs";
import {CORE_BBOX, tileXY, toItm, toLat, toLon, toX, toZ} from "./geo.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, "..", ".cache");
const OUT = join(here, "..", "src", "assets", "kinsale-map.bin");

// ---- the two grids ----------------------------------------------------------

/** Metres between posts of the detailed ground. The elevation data is about
 *  30 m, so this is not hiding anything; what it buys is a coastline that
 *  lands within a couple of metres of the real one (see `heights`). */
const CELL = 10;
const X0 = Math.ceil(toX(CORE_BBOX.w) / CELL) * CELL;
const X1 = Math.floor(toX(CORE_BBOX.e) / CELL) * CELL;
const Z0 = Math.ceil(toZ(CORE_BBOX.n) / CELL) * CELL;
const Z1 = Math.floor(toZ(CORE_BBOX.s) / CELL) * CELL;
const GW = (X1 - X0) / CELL + 1;
const GH = (Z1 - Z0) / CELL + 1;

/** The far ground: coarse, and only there to give the horizon its hills. */
const FAR_CELL = 64;
const FAR_HALF = 9280;
const FAR_N = (2 * FAR_HALF) / FAR_CELL + 1;
/** Out there, anything measured under this is the sea, which the satellite's
 *  heights have dead flat: at nought in the open, and at a half or one metre
 *  up the creeks, where the tide goes out over mud. It is drawn at least so deep, that no
 *  swell or slope of the coarse sheet lifts it out of the water; and land at
 *  least so high. */
const FAR_SEA = 1.05;
const FAR_SEA_DEEP = 5;
const FAR_LAND_LOW = 2;

/** The land-or-sea picture the coast is traced on, in metres a pixel. */
const MASK = 2;
const MW = Math.round((X1 - X0) / MASK) + 1;
const MH = Math.round((Z1 - Z0) / MASK) + 1;

// ---- reading PNGs -----------------------------------------------------------

/** Decodes an 8-bit RGB or RGBA PNG to tightly packed RGB. Enough for terrain
 *  tiles, and it saves the whole pipeline from needing a dependency. */
function decodePng(buf) {
  let p = 8;
  let width = 0;
  let height = 0;
  let channels = 3;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString("latin1", p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const colour = data[9];
      if (data[8] !== 8 || (colour !== 2 && colour !== 6)) {
        throw new Error(`unsupported PNG: depth ${data[8]} colour ${colour}`);
      }
      channels = colour === 6 ? 4 : 3;
    } else if (type === "IDAT") {
      idat.push(data);
    }
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = new Uint8Array(width * height * 3);
  const line = new Uint8Array(stride);
  const prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const off = y * (stride + 1);
    const filter = raw[off];
    for (let i = 0; i < stride; i++) {
      const x = raw[off + 1 + i];
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let v = x;
      if (filter === 1) {
        v = x + a;
      } else if (filter === 2) {
        v = x + b;
      } else if (filter === 3) {
        v = x + ((a + b) >> 1);
      } else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      line[i] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      out[(y * width + x) * 3] = line[x * channels];
      out[(y * width + x) * 3 + 1] = line[x * channels + 1];
      out[(y * width + x) * 3 + 2] = line[x * channels + 2];
    }
    prev.set(line);
  }
  return {width, height, rgb: out};
}

/** The Copernicus height model, as something to ask heights of. A GeoTIFF is
 *  a table of numbered facts and then tiles of squashed numbers; this reads
 *  the one kind this file is — tiled, deflated, 32-bit floats stored as
 *  differences — and no other. */
function copernicus() {
  const b = readFileSync(join(cache, "copernicus", "N51W009.tif"));
  const facts = b.readUInt32LE(4);
  const tag = {};
  for (let i = 0; i < b.readUInt16LE(facts); i++) {
    const p = facts + 2 + i * 12;
    const type = b.readUInt16LE(p + 2);
    const count = b.readUInt32LE(p + 4);
    const size = {3: 2, 4: 4, 12: 8}[type];
    if (!size) {
      continue;
    }
    const from = count * size <= 4 ? p + 8 : b.readUInt32LE(p + 8);
    tag[b.readUInt16LE(p)] = Array.from({length: count}, (_, k) =>
      type === 3
        ? b.readUInt16LE(from + k * 2)
        : type === 4
          ? b.readUInt32LE(from + k * 4)
          : b.readDoubleLE(from + k * 8),
    );
  }
  if (tag[259][0] !== 8 || tag[317][0] !== 3) {
    throw new Error("the Copernicus tile is not packed the way it was");
  }
  const [tw] = tag[322];
  const [th] = tag[323];
  const across = Math.ceil(tag[256][0] / tw);
  const tiles = new Map();
  const tile = n => {
    let out = tiles.get(n);
    if (!out) {
      const from = tag[324][n];
      const raw = inflateSync(b.subarray(from, from + tag[325][n]));
      out = new Float32Array(tw * th);
      const four = Buffer.alloc(4);
      for (let y = 0; y < th; y++) {
        const line = raw.subarray(y * tw * 4, (y + 1) * tw * 4);
        for (let k = 1; k < line.length; k++) {
          line[k] = (line[k] + line[k - 1]) & 255;
        }
        for (let x = 0; x < tw; x++) {
          // All the first bytes of a row together, then all the second...
          for (let k = 0; k < 4; k++) {
            four[k] = line[k * tw + x];
          }
          out[y * tw + x] = four.readFloatBE(0);
        }
      }
      tiles.set(n, out);
    }
    return out;
  };
  const px = (c, r) =>
    tile(Math.floor(r / th) * across + Math.floor(c / tw))[
      (r % th) * tw + (c % tw)
    ];
  const [sx, sy] = tag[33550];
  const [, , , west, north] = tag[33922];
  return (x, z) => {
    // Not less a half: this one says (its fact 1025 is a 2) that its corner is
    // the middle of the first square of it. Taken for the edge of that, every
    // hill was fifteen metres too far to the south and the east.
    const c = (toLon(x) - west) / sx;
    const r = (north - toLat(z)) / sy;
    const i = Math.floor(c);
    const j = Math.floor(r);
    const f = c - i;
    const g = r - j;
    return (
      (px(i, j) * (1 - f) + px(i + 1, j) * f) * (1 - g) +
      (px(i, j + 1) * (1 - f) + px(i + 1, j + 1) * f) * g
    );
  };
}

/** The bare ground as it was measured from an aeroplane, every 2 m and to a
 *  hand's breadth, as something to ask heights of: the mean of what is within
 *  a few steps of a spot, or NaN where they did not fly. That is most places:
 *  it was for floods, so it is the town, Scilly, Ardbrack and Summercove, and
 *  the head of the creek at Belgooly. */
function lidar() {
  const dir = join(cache, "lidar");
  const SIDE = 1000;
  const STEP = 2;
  const tiles = new Map();
  for (const name of readdirSync(dir)) {
    if (!name.endsWith("_dtm.tif")) {
      continue;
    }
    const b = readFileSync(join(dir, name));
    const facts = b.readUInt32LE(4);
    const fact = {};
    for (let i = 0; i < b.readUInt16LE(facts); i++) {
      const p = facts + 2 + i * 12;
      fact[b.readUInt16LE(p)] = {
        count: b.readUInt32LE(p + 4),
        at: b.readUInt32LE(p + 8),
        p: p + 8,
      };
    }
    if (b.readUInt16LE(fact[259].p) !== 1) {
      throw new Error(`${name} is not packed the way it was`);
    }
    const h = new Float32Array(SIDE * SIDE);
    const rows = b.readUInt16LE(fact[278].p);
    for (let n = 0; n < fact[273].count; n++) {
      const from = b.readUInt32LE(fact[273].at + n * 4);
      for (let k = 0; k < rows * SIDE; k++) {
        const v = b.readFloatLE(from + k * 4);
        // Where they did not fly is either a huge number or a nought.
        h[n * rows * SIDE + k] = v === 0 || v < -50 || v > 1000 ? NaN : v;
      }
    }
    const west = Math.round(b.readDoubleLE(fact[33922].at + 24));
    const north = Math.round(b.readDoubleLE(fact[33922].at + 32));
    tiles.set(`${west / 2000} ${north / 2000}`, h);
  }
  const REACH = 1;
  return (x, z) => {
    const [east, north] = toItm(toLat(z), toLon(x));
    const c = Math.floor(east / STEP);
    const r = Math.floor(north / STEP);
    let sum = 0;
    let n = 0;
    for (let j = r - REACH; j <= r + REACH; j++) {
      for (let i = c - REACH; i <= c + REACH; i++) {
        const u = Math.floor(i / SIDE);
        const v = Math.floor(j / SIDE) + 1;
        const h = tiles.get(`${u} ${v}`);
        const y = h ? h[(v * SIDE - 1 - j) * SIDE + (i - u * SIDE)] : NaN;
        if (!Number.isNaN(y)) {
          sum += y;
          n++;
        }
      }
    }
    // Nothing from the very edge of it, where there is only half of a mean.
    return n > 5 ? sum / n : NaN;
  };
}

/** Every terrain tile of one zoom, as something to ask heights of. */
function elevation(zoom) {
  const tiles = new Map();
  for (const name of readdirSync(join(cache, "terrarium"))) {
    const m = /^(\d+)_(\d+)_(\d+)\.png$/.exec(name);
    if (!m || Number(m[1]) !== zoom) {
      continue;
    }
    const png = decodePng(readFileSync(join(cache, "terrarium", name)));
    const h = new Float32Array(256 * 256);
    for (let i = 0; i < h.length; i++) {
      // The "terrarium" encoding: metres, offset so the sea bed fits.
      h[i] =
        png.rgb[i * 3] * 256 +
        png.rgb[i * 3 + 1] +
        png.rgb[i * 3 + 2] / 256 -
        32768;
    }
    tiles.set(`${m[2]}_${m[3]}`, h);
  }
  const at = (px, py) => {
    const tx = Math.floor(px / 256);
    const ty = Math.floor(py / 256);
    const tile = tiles.get(`${tx}_${ty}`);
    if (!tile) {
      return 0;
    }
    return tile[(py - ty * 256) * 256 + (px - tx * 256)];
  };
  /** Metres above sea level at a world position, between the four nearest. */
  return (x, z) => {
    const t = tileXY(zoom, toLat(z), toLon(x));
    const fx = t.x * 256 - 0.5;
    const fy = t.y * 256 - 0.5;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const u = fx - ix;
    const v = fy - iy;
    return (
      at(ix, iy) * (1 - u) * (1 - v) +
      at(ix + 1, iy) * u * (1 - v) +
      at(ix, iy + 1) * (1 - u) * v +
      at(ix + 1, iy + 1) * u * v
    );
  };
}

// ---- the map ----------------------------------------------------------------

const osm = JSON.parse(readFileSync(join(cache, "osm.json"), "utf8"));
if ((osm.north ?? 0) < CORE_BBOX.n) {
  throw new Error("no map that far north: run `node tools/fetch.mjs grow`");
}
const nodes = new Map();
const ways = new Map();
const relations = [];
const taggedNodes = [];
for (const el of osm.elements) {
  if (el.type === "node") {
    nodes.set(el.id, [toX(el.lon), toZ(el.lat)]);
    if (el.tags) {
      taggedNodes.push(el);
    }
  } else if (el.type === "way") {
    // A way that belongs to a relation comes twice, the second time as a bare
    // list of nodes. Keeping the last one loses its tags — which is how the
    // town's own stretch of coastline went missing and the sea came in.
    if (el.tags || !ways.has(el.id)) {
      ways.set(el.id, el);
    }
  } else {
    relations.push(el);
  }
}

// Tisaxon Bridge, up the Bandon, is three ways end to end. Each would be a
// bridge of its own, down to the river and up again where they meet.
const [TISAXON, ...REST_OF_TISAXON] = [396792460, 28227714, 393402528];
for (const id of REST_OF_TISAXON) {
  const [whole, part] = [ways.get(TISAXON), ways.get(id)];
  if (whole && part) {
    whole.nodes = [...whole.nodes, ...part.nodes.slice(1)];
    ways.delete(id);
  }
}
// The head of the creek below The Spaniard. The map has the water's edge under
// the road that goes round it, so the wall there was pushed out from all sides
// at once and folded over itself. This is the same edge clear of the road; the
// slip goes down between the third and fourth corners of the second line.
const CREEK_HEAD = {
  393286806: {at: -1, spots: [[430.6, -89.5]]},
  393600914: {
    spots: [
      [430.6, -89.5],
      [433.4, -93.6],
      [436.6, -95.2],
      [439.2, -95.6],
      [443.4, -94.2],
    ],
  },
  472103643: {
    spots: [
      [443.4, -94.2],
      [446.2, -92.2],
      [447, -88.5],
    ],
  },
  393524046: {
    at: 0,
    // The next one down the creek goes too: the wall is right on the road.
    drop: 2,
    spots: [
      [447, -88.5],
      [446.6, -80.5],
      [443.8, -67.9],
      [441.6, -59.5],
    ],
  },
};
// The bottom corner of St Eltin's Cemetery, which the map has out in the field:
// the hedge there runs along under the row of cypresses.
nodes.set(5329326580, [1558, -270.5]);
for (const [id, {at, drop = 1, spots}] of Object.entries(CREEK_HEAD)) {
  const way = ways.get(Number(id));
  if (!way) {
    continue;
  }
  const made = spots.map((spot, k) => {
    const name = `creek ${id} ${k}`;
    nodes.set(name, spot);
    return name;
  });
  way.nodes =
    at === undefined
      ? made
      : at === 0
        ? [...made, ...way.nodes.slice(drop)]
        : [...way.nodes.slice(0, -1), ...made];
}
// Its slip is built by hand (src/world/creekHead.ts) and is no road; and the
// stream that runs in is under the road, and then it is the creek.
// Man Friday's path is laid with its gate (src/world/manFriday.ts).
// So is the way in to the stables at Ringrone (src/world/ringrone.ts).
// And the hedges and walls of Haven Hill (src/world/havenHill.ts).
// The old road to the Eastern Bridge, given up, is a line of scrub along the
// edge of the mud: drawn, it ran out over the water.
// The middle drive of the houses past Actons is a pair of shut garage gates.
for (const id of [
  878610700, 665028323, 1500754246, 1500754247, 628293706, 724878709, 974621415,
  974621416, 974621417, 974621418, 974621419, 974621420, 974621423, 974620724,
  345559329, 345559330,
]) {
  ways.delete(id);
}
// Madden Park: the club's own drive, up from the fort road and round to the
// gates of its car park. The map has only the farm track that turns off it.
{
  const track = ways.get(703833556);
  const lay = (id, spots, tags) => {
    const made = spots.map((spot, k) => {
      const name = `madden ${id} ${k}`;
      nodes.set(name, spot);
      return name;
    });
    ways.set(id, {type: "way", id, nodes: made, tags});
  };
  if (track) {
    lay(
      703833556,
      [
        [1872, 919.5],
        [1862, 922.5],
        [1851.5, 922],
      ],
      track.tags,
    );
    lay(
      99520010,
      [
        [1791, 948.9],
        [1806, 950.5],
        [1825, 945.5],
        [1840, 936.5],
        [1849, 926.5],
        [1853, 915],
        [1853, 903],
      ],
      {highway: "service", surface: "asphalt"},
    );
  }
}
/** The bits of a road's flags: 2 is a tunnel. */
const BRIDGE = 1;
const CAUSEWAY = 4;
/** Tarmac where the brick lane leaves Saint John's Hill: along the foot of the
 *  gable of the house between the two, and down beside the lane to the hill. */
const GABLE_APRON = [
  [102.7, 416.5],
  [106.2, 414.5],
  [112.4, 422.2],
  [116.2, 425.8],
];
/** And between that and the hill, at the top of it. */
const GABLE_APRON_TOP = [
  [101.6, 416.4],
  [107.6, 418.6],
];
/** And into the corner by the lane. */
const GABLE_APRON_CORNER = [
  [107.1, 412.9],
  [108.8, 417.4],
];

/** The wall at the bottom of Chairman's Lane with The White House's back door
 *  in it, that is built by hand: src/world/whiteHouseYard.ts. */
const WALLS_BY_HAND = new Set([
  885538908, 885538910,
  // Round the court at the old railway station: src/world/oldStation.ts.
  1037798861, 1037798862,
]);

const pointsOf = way => way.nodes.map(id => nodes.get(id)).filter(Boolean);
const isClosed = way =>
  way.nodes.length > 3 && way.nodes[0] === way.nodes[way.nodes.length - 1];
const inside = ([x, z]) => x >= X0 && x <= X1 && z >= Z0 && z <= Z1;

/** Where the sea wall at Sandycove really is. The map has its coast out at the
 *  edge of the rocks; but it is the wall that the ground stops at, and the
 *  beach, the slip and the rocks below it are laid by src/world/sandycove.ts.
 *  Each is a coast, which of its points go, and what is there instead: off the
 *  satellite picture and Street View. */
const COAST_MOVED = [
  {
    // Up past the cottage to the end of the slip.
    way: 345739529,
    from: 32,
    to: 36,
    pts: [
      [-94, 3248],
      [-96.5, 3243],
      [-100, 3236],
      [-103.5, 3226],
      [-105, 3216],
      [-103, 3207],
    ],
  },
  {
    // Along the slip, by the road, and round the house on the water's side.
    way: 345737353,
    from: 0,
    to: 12,
    pts: [
      [-103, 3207],
      [-98.5, 3197],
      [-92.5, 3186.5],
      [-87, 3182],
      [-79, 3177.6],
      [-56, 3168],
      [-28, 3163.2],
      [-2, 3160.2],
      [31, 3150.3],
      [43.5, 3144.2],
      [49.5, 3152.5],
      [67.5, 3141],
      [62.5, 3133],
      [70.5, 3126.6],
      [100.5, 3101],
      [107, 3104],
    ],
  },
];
{
  // The river road, from Viking Wharf to the park at the bridge: the wall is at
  // the back of its pavement. The map has the coast out where the tide goes to.
  const river = ways.get(469590834).nodes;
  const near = (x, z) => {
    const away = id => Math.hypot(nodes.get(id)[0] - x, nodes.get(id)[1] - z);
    return river.reduce((a, b, k) => (away(b) < away(river[a]) ? k : a), 0);
  };
  const from = near(-221, 1112) + 1;
  COAST_MOVED.push({
    way: 469590834,
    from,
    to: near(111, 968),
    pts: [
      [-201.6, 1095.7],
      [-170.6, 1082.7],
      [-163.2, 1079.5],
      [-147.9, 1071.4],
      [-132.7, 1062.2],
      [-114.7, 1050.2],
      [-85.7, 1032.3],
      [-75.4, 1025.6],
      [-53.6, 1017.7],
      [-24.5, 1004.7],
      [-3.0, 994.9],
      [13.0, 992.1],
      [40.1, 988.1],
      [57.1, 983.8],
      [72.8, 976.5],
    ],
  });
  // The last two are where the next coasts begin.
  nodes.set(river[near(111, 968)], [115.9, 954.5]);
  const next = ways.get(1500707836).nodes;
  nodes.set(next[next.length - 1], [129.1, 947.3]);
}
for (const {way, from, to, pts} of COAST_MOVED) {
  const ids = pts.map(([x, z]) => {
    const id = `${x},${z}`;
    nodes.set(id, [x, z]);
    return id;
  });
  ways.get(way).nodes.splice(from, to - from, ...ids);
}

// The path to Sandycove Cottage begins where the tarmac ends, not across it.
ways.get(294684365).nodes.shift();

// ---- land or sea ------------------------------------------------------------

/** 1 where there is water. Drawn by walling the picture off along every
 *  coastline and then pouring the sea in from places known to be wet: it needs
 *  no assembling of coast pieces into rings, and a gap in the coast shows up
 *  at once as a town under water. */
function seaMask() {
  const wall = new Uint8Array(MW * MH);
  const px = x => Math.round((x - X0) / MASK);
  const pz = z => Math.round((z - Z0) / MASK);
  const plot = (x, y) => {
    if (x >= 0 && x < MW && y >= 0 && y < MH) {
      wall[y * MW + x] = 1;
    }
  };
  for (const way of ways.values()) {
    if (way.tags?.natural !== "coastline") {
      continue;
    }
    const pts = pointsOf(way);
    for (let i = 1; i < pts.length; i++) {
      // Bresenham: a line with no diagonal gaps a four-way flood could
      // squeeze through.
      let x = px(pts[i - 1][0]);
      let y = pz(pts[i - 1][1]);
      const x2 = px(pts[i][0]);
      const y2 = pz(pts[i][1]);
      const dx = Math.abs(x2 - x);
      const dy = -Math.abs(y2 - y);
      const sx = x < x2 ? 1 : -1;
      const sy = y < y2 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        plot(x, y);
        if (x === x2 && y === y2) {
          break;
        }
        const e2 = 2 * err;
        if (e2 >= dy) {
          err += dy;
          x += sx;
        }
        if (e2 <= dx) {
          err += dx;
          y += sy;
        }
      }
    }
  }

  const sea = new Uint8Array(MW * MH);
  // The middle of the harbour between the two forts; the inner harbour off the
  // town pier; and the Bandon above the bridge. The river is seeded on its own
  // because the bridge's causeway is mapped as coast and all but closes it.
  const seeds = [
    [51.697, -8.505],
    [51.7025, -8.517],
    [51.6978, -8.5432],
    // The tidal creek of the River Stick, east of the town, which meets the
    // sea outside the picture. Left out, only a strip along its banks is dug
    // (src/world/shore.ts) and a field is left standing down the middle.
    [51.71775, -8.49285],
  ];
  const stack = [];
  for (const [lat, lon] of seeds) {
    const i = pz(toZ(lat)) * MW + px(toX(lon));
    if (wall[i]) {
      throw new Error(`sea seed ${lat},${lon} sits on the coastline`);
    }
    stack.push(i);
  }
  while (stack.length) {
    const i = stack.pop();
    if (sea[i] || wall[i]) {
      continue;
    }
    sea[i] = 1;
    const x = i % MW;
    if (x > 0) {
      stack.push(i - 1);
    }
    if (x < MW - 1) {
      stack.push(i + 1);
    }
    if (i >= MW) {
      stack.push(i - MW);
    }
    if (i < MW * (MH - 1)) {
      stack.push(i + MW);
    }
  }

  // Ponds and the wide stretches of river that are mapped as areas: but only
  // where they lie as low as the sea. One up a hill is in `ponds`.
  for (const way of ways.values()) {
    const t = way.tags ?? {};
    if (t.natural === "water" && isClosed(way) && !HILL_PONDS.has(way.id)) {
      fillPolygon(pointsOf(way), (x, y) => {
        sea[y * MW + x] = 1;
      });
    }
  }
  return sea;
}

/** Even-odd scanline fill of a ring of world points onto the mask grid. */
function fillPolygon(pts, set) {
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    minZ = Math.min(minZ, p[1]);
    maxZ = Math.max(maxZ, p[1]);
  }
  const y0 = Math.max(0, Math.ceil((minZ - Z0) / MASK));
  const y1 = Math.min(MH - 1, Math.floor((maxZ - Z0) / MASK));
  for (let y = y0; y <= y1; y++) {
    const z = Z0 + y * MASK;
    const xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i];
      const b = pts[j];
      if (a[1] > z !== b[1] > z) {
        xs.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil((xs[k] - X0) / MASK));
      const xb = Math.min(MW - 1, Math.floor((xs[k + 1] - X0) / MASK));
      for (let x = xa; x <= xb; x++) {
        set(x, y);
      }
    }
  }
}

/** Exact distance, in pixels, from every pixel to the nearest one where
 *  `target` is set (Felzenszwalb & Huttenlocher's two-pass transform). */
function distanceTo(target, w, h) {
  const INF = 1e12;
  const d = new Float64Array(w * h);
  for (let i = 0; i < d.length; i++) {
    d[i] = target[i] ? 0 : INF;
  }
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const out = new Float64Array(n);
  const v = new Int32Array(n);
  const zed = new Float64Array(n + 1);
  const pass = len => {
    let k = 0;
    v[0] = 0;
    zed[0] = -INF;
    zed[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      for (;;) {
        const p = v[k];
        s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p);
        if (s <= zed[k]) {
          k--;
        } else {
          break;
        }
      }
      k++;
      v[k] = q;
      zed[k] = s;
      zed[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (zed[k + 1] < q) {
        k++;
      }
      const p = v[k];
      out[q] = (q - p) * (q - p) + f[p];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      f[y] = d[y * w + x];
    }
    pass(h);
    for (let y = 0; y < h; y++) {
      d[y * w + x] = out[y];
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      f[x] = d[y * w + x];
    }
    pass(w);
    for (let x = 0; x < w; x++) {
      d[y * w + x] = Math.sqrt(out[x]);
    }
  }
  return d;
}

function blur(src, w, h, radius) {
  const kernel = [];
  let sum = 0;
  const half = Math.ceil(3 * radius);
  for (let i = -half; i <= half; i++) {
    const k = Math.exp((-i * i) / (2 * radius * radius));
    kernel.push(k);
    sum += k;
  }
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let k = -half; k <= half; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k));
        a += src[y * w + xx] * kernel[k + half];
      }
      tmp[y * w + x] = a / sum;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let k = -half; k <= half; k++) {
        const yy = Math.min(h - 1, Math.max(0, y + k));
        a += tmp[yy * w + x] * kernel[k + half];
      }
      dst[y * w + x] = a / sum;
    }
  }
  return dst;
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---- the ground -------------------------------------------------------------

/** How far up the shore the ground is drawn as a plain slope out of the water
 *  before the measured heights take over, metres. */
const SHORE_RUN = 14;
/** Rise of that slope, metres a metre. */
const SHORE_SLOPE = 0.22;
/** Dry land never sits lower than this once it is clear of the shore: the
 *  quays and the reclaimed middle of the town are a couple of metres above
 *  the tide, and the elevation data has them at zero. */
const LAND_FLOOR = 2.4;
/** The sea bed falls away at this slope from the waterline, to this depth. */
const BED_SLOPE = 0.2;
const BED_DEPTH = 14;

/**
 * Streets whose height is known better than the satellites know it: the quays
 * stand just over the spring tide, and the old streets behind them were laid
 * out level with them, along the foot of Compass Hill. Seen from orbit at
 * 30 m the hill and the rooftops smear over both. Each is a line of
 * [x, z, metres above the sea]; the ground within `flat` of it is brought to
 * that height, and beyond that it may climb no faster than a rock face does.
 */
const KNOWN_LEVELS = [
  {
    // The distillery stands on made ground a metre over the road, level from
    // its terrace to the back of its car park.
    name: "Blacks Distillery",
    flat: 27,
    face: 0.5,
    line: [
      [-1134.0, 616.5, 3.4],
      [-1097.2, 647.3, 3.4],
    ],
  },
  {
    // The road along the water at Sandycove, with the hill behind it.
    name: "Sandycove",
    flat: 8,
    face: 0.5,
    line: [
      [-141, 3222.4, 3.9],
      [-122.6, 3219.2, 3.4],
      [-107.5, 3198.6, 3.1],
      [-88, 3179, 3.1],
      [-55.7, 3163.7, 3.7],
      [-28, 3158.8, 4.2],
      [-3, 3155.8, 4.6],
      [29.7, 3145.9, 5],
      [49, 3136.5, 5.2],
      [67, 3122.4, 5.6],
      [97, 3097, 6.6],
      [107.7, 3088, 7.4],
      [128, 3070, 9],
      [137.8, 3057, 10.4],
      [142.3, 3044.5, 11.6],
    ],
  },
  {
    // The cottage beyond the slip, and the lane up to it.
    name: "Sandycove Cottage",
    flat: 8,
    face: 0.45,
    line: [
      [-106, 3228, 3.5],
      [-110, 3242, 4.2],
      [-112, 3264, 5],
    ],
  },
  {
    // The wet meadow at the back of the car park, up the floor of the valley.
    name: "Sandycove meadow",
    flat: 10,
    face: 0.4,
    line: [
      [-122, 3190, 3.2],
      [-180, 3187, 5],
      [-260, 3182, 9],
    ],
  },
];
/** Metres up for each metre back that the hill may climb behind them. */
const ROCK_FACE = 1.3;

/**
 * Roads that keep to the water under a wooded bank, and were not measured from
 * the air. The satellites saw the tops of the trees, which would have the road
 * ten metres up on the edge of a cliff. Put in after what was measured, as it
 * is what they join.
 */
const SHORE_ROADS = [
  {
    // It is measured at both ends of this, between three metres and four.
    name: "The main road and the greenway at Belgooly",
    flat: 9,
    line: [
      [2742, -2852, 4],
      [2725, -2737, 4],
      [2706, -2683, 4],
      [2669, -2638, 4],
      [2623, -2605, 4],
      [2570, -2581, 4],
      [2515, -2563, 4],
    ],
  },
  {
    name: "The main road from the Duggan Bridge",
    flat: 9,
    line: [
      [-146, 1491, 5.2],
      [-143, 1516, 6],
      [-155, 1537, 6],
      [-172, 1562, 6],
      [-218, 1621, 6],
      [-258, 1650, 6],
      [-304, 1671, 6.3],
      [-325, 1684, 6.8],
      [-343, 1702, 8],
      [-358, 1721, 9.5],
      [-370, 1743, 11.5],
    ],
  },
  {
    name: "Castlepark, from the bridge to the Dock",
    flat: 14,
    face: 0.5,
    line: [
      [-143, 1499, 5.8],
      [-113, 1487, 7],
      [-82, 1476, 9],
      [-51, 1468, 10],
      [102, 1414, 10.5],
      [194, 1379, 10],
      [285, 1343, 8.5],
      [393, 1272, 7.5],
      [416, 1248, 6],
      [434, 1221, 3.5],
    ],
  },
  {
    name: "The road over the creek below Belgooly",
    flat: 14,
    face: 0.5,
    line: [
      [2359, -1850, 6],
      [2392, -1819, 9.5],
      [2410, -1772, 8],
      [2411, -1724, 7],
      [2384, -1683, 8],
    ],
  },
];

/** The ground measured from the air: see `measured`. */
const LIDAR = {
  /** Metres between posts, which is as fine as the game has it. */
  cell: CELL / 2,
  /** How far out from it the rest is moved to meet it. */
  fade: 160,
  /** It is not asked this near the water: a quay's edge there is a slope down
   *  to the mud. */
  shy: 8,
  /** The lowest of the streets are only just over a spring tide. */
  least: 1.8,
  passes: 500,
  /** The posts beside a road are moved until it is right between them: looked
   *  at this often along it, so many times over, by this much of what is wrong
   *  each time. None goes further than `most`, but for those with the road on
   *  top of them, or that were only guessed at. Lower than `wet` is no road.
   *
   *  The map has some roads a few metres out, which on the edge of a cliff is
   *  the shore; so it is looked for this far to each side, `aside`, and is
   *  wherever it goes along most evenly. `stray` is what a metre to the side
   *  counts for, against a metre up or down, and `swerve` a metre's change. */
  road: {
    every: 2,
    passes: 30,
    share: 0.4,
    most: 3,
    wet: 0.8,
    aside: 6,
    stray: 0.05,
    swerve: 0.1,
    half: 3.5,
  },
};

/** How high the road is at each of these, going by the most even way along it:
 *  see `LIDAR.road`. NaN where nothing there was measured. */
function evenWay(spots, ask) {
  const {aside, stray, swerve, wet} = LIDAR.road;
  const wide = aside * 2 + 1;
  const best = [];
  for (const {x, z, nx, nz} of spots) {
    const before = best[best.length - 1];
    const row = [];
    for (let c = 0; c < wide; c++) {
      const o = c - aside;
      const y = ask(x + nx * o, z + nz * o);
      let cost = Number.isNaN(y) || y < wet ? Infinity : 0;
      let from = -1;
      if (cost === 0 && before?.some(p => p.cost < Infinity)) {
        cost = Infinity;
        before.forEach((p, q) => {
          const all = p.cost + Math.abs(p.y - y) + Math.abs(q - c) * swerve;
          if (all < cost) {
            cost = all;
            from = q;
          }
        });
      }
      row.push({y, from, cost: cost + Math.abs(o) * stray});
    }
    best.push(row);
  }
  const out = new Array(spots.length).fill(NaN);
  let c = -1;
  for (let i = spots.length - 1; i >= 0; i--) {
    const row = best[i];
    if (c < 0) {
      c = row.reduce((a, p, q) => (p.cost < row[a].cost ? q : a), aside);
    }
    if (row[c].cost < Infinity) {
      out[i] = row[c].y;
      c = row[c].from;
    } else {
      c = -1;
    }
  }
  return out;
}

/**
 * Puts each road at the height it was measured at. A lane along the lip of a
 * drop has one post up on the bank and the next down on the shore, and lies
 * between them somewhere that is neither.
 */
function alongRoads(h, {width, cell, known, dry}, ask) {
  const {every, passes, share, most, half} = LIDAR.road;
  const was = h.slice();
  const under = new Uint8Array(h.length);
  const spots = [];
  let from = 0;
  for (let i = 0; i < roads.length; i++) {
    const n = roads.counts[i];
    const at = from;
    from += n * 2;
    // A bridge is over the ground, and a footpath takes it as it finds it.
    if (roads.meta[1][i] & BRIDGE || roads.meta[0][i] >= ROAD_KINDS.footway) {
      continue;
    }
    const way = [];
    for (let k = 0; k + 1 < n; k++) {
      const [ax, az, bx, bz] = roads.coords
        .slice(at + k * 2, at + k * 2 + 4)
        .map(v => v / Q);
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const steps = Math.max(1, Math.round(len / every));
      for (let s = 0; s < steps; s++) {
        way.push({
          x: ax + ((bx - ax) * s) / steps,
          z: az + ((bz - az) * s) / steps,
          nx: -(bz - az) / len,
          nz: (bx - ax) / len,
        });
      }
    }
    evenWay(way, ask).forEach((y, s) => {
      if (Number.isNaN(y)) {
        return;
      }
      const {x, z} = way[s];
      const u = (x - X0) / cell;
      const v = (z - Z0) / cell;
      const p = Math.floor(v) * width + Math.floor(u);
      const [fu, fv] = [u % 1, v % 1];
      const low = fu + fv <= 1;
      const posts = [low ? p : p + width + 1, p + 1, p + width];
      const shares = low
        ? [1 - fu - fv, fu, fv]
        : [fu + fv - 1, 1 - fv, 1 - fu];
      const free = shares.map((w, c) => (dry[posts[c]] ? w : 0));
      const sum = free.reduce((a, w) => a + w * w, 0);
      if (sum <= 0.05) {
        return;
      }
      spots.push({posts, shares, free, sum, y: Math.max(LIDAR.least, y)});
      posts.forEach((q, c) => {
        if (free[c] > 0) {
          known[q] = known[q] || 2;
        }
        const px = X0 + (q % width) * cell;
        const pz = Z0 + Math.floor(q / width) * cell;
        if (known[q] === 2 || Math.hypot(px - x, pz - z) < half) {
          under[q] = 1;
        }
      });
    });
  }
  for (let pass = 0; pass < passes; pass++) {
    for (const {posts, shares, free, sum, y} of spots) {
      const off = y - posts.reduce((a, q, c) => a + h[q] * shares[c], 0);
      posts.forEach((q, c) => {
        const to = h[q] + (off * share * free[c]) / sum;
        const far = under[q] ? Infinity : most;
        h[q] = Math.min(was[q] + far, Math.max(was[q] - far, to));
      });
    }
  }
}

function level(h, places, width, cell, sure) {
  for (const {flat, line, face = ROCK_FACE} of places) {
    for (let k = 0; k < h.length; k++) {
      if (!sure?.[k]) {
        const x = X0 + (k % width) * cell;
        const z = Z0 + Math.floor(k / width) * cell;
        let near = Infinity;
        let y = 0;
        for (let k = 0; k + 1 < line.length; k++) {
          const [ax, az, ay] = line[k];
          const [bx, bz, by] = line[k + 1];
          const len2 = (bx - ax) ** 2 + (bz - az) ** 2;
          const t = Math.min(
            1,
            Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2),
          );
          const d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
          if (d < near) {
            near = d;
            y = ay + (by - ay) * t;
          }
        }
        const out = near - flat;
        h[k] = out <= 0 ? y : Math.min(h[k], y + out * face);
      }
    }
  }
}

/** Takes off whatever stands on the ground and is narrower than `r` posts
 *  each way: the lowest height round each post, then the highest of those.
 *  A slope comes through it unchanged; a house or a clump of trees, which
 *  the satellites cannot tell from a hillock, does not. */
function bare(h, r) {
  const pass = (src, pick, di, dj) => {
    const out = new Float32Array(src.length);
    for (let j = 0; j < GH; j++) {
      for (let i = 0; i < GW; i++) {
        let v = src[j * GW + i];
        for (let s = -r; s <= r; s++) {
          const ii = Math.min(GW - 1, Math.max(0, i + s * di));
          const jj = Math.min(GH - 1, Math.max(0, j + s * dj));
          v = pick(v, src[jj * GW + ii]);
        }
        out[j * GW + i] = v;
      }
    }
    return out;
  };
  const low = pass(pass(h, Math.min, 1, 0), Math.min, 0, 1);
  return pass(pass(low, Math.max, 1, 0), Math.max, 0, 1);
}

/** Ponds well above the tide, by the map's number for them. Treated as sea
 *  they would be cut right down to it: the one behind Summercove was a pit
 *  sixty metres deep. */
const HILL_PONDS = new Set([693295964]);
/** How far a pond's bed is under its water, and the water under its bank. */
const POND = {deep: 1.3, bank: 0.5};
const ponds = [];

/** Hollows out each pond, with its water level with the lowest of its bank. */
function dig(dem) {
  for (const way of ways.values()) {
    if (!HILL_PONDS.has(way.id)) {
      continue;
    }
    const edge = ring(pointsOf(way));
    const at = (x, z) => {
      const i = Math.round((x - X0) / CELL);
      const j = Math.round((z - Z0) / CELL);
      return j * GW + i;
    };
    const low = Math.min(...edge.map(([x, z]) => dem[at(x, z)]));
    const water = low - POND.bank;
    for (let j = 0; j < GH; j++) {
      for (let i = 0; i < GW; i++) {
        const x = X0 + i * CELL;
        const z = Z0 + j * CELL;
        // Metres from the bank: less than nothing in the water.
        let d = Infinity;
        let wet = false;
        for (let a = 0, b = edge.length - 1; a < edge.length; b = a++) {
          const [ax, az] = edge[a];
          const [bx, bz] = edge[b];
          const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
          const s = Math.min(
            1,
            Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2),
          );
          d = Math.min(
            d,
            Math.hypot(ax + (bx - ax) * s - x, az + (bz - az) * s - z),
          );
          if (
            az > z !== bz > z &&
            x < ax + ((z - az) / (bz - az)) * (bx - ax)
          ) {
            wet = !wet;
          }
        }
        const k = j * GW + i;
        if (wet) {
          dem[k] = water - Math.min(POND.deep, 0.3 + d * 0.15);
        } else if (d < 60) {
          // The hill comes down to it no faster than a bank does.
          dem[k] = Math.min(dem[k], water + POND.bank + d * 0.35);
          dem[k] = Math.max(dem[k], water + Math.min(POND.bank, d * 0.1));
        }
      }
    }
    ponds.push({
      level: Math.round(water * 100) / 100,
      ring: edge.map(([x, z]) => [
        Math.round(x * 10) / 10,
        Math.round(z * 10) / 10,
      ]),
    });
  }
}

function heights(sea) {
  const land = new Uint8Array(sea.length);
  for (let i = 0; i < sea.length; i++) {
    land[i] = sea[i] ? 0 : 1;
  }
  const toSea = distanceTo(sea, MW, MH);
  const toLand = distanceTo(land, MW, MH);

  const measured = copernicus();
  const raw = new Float32Array(GW * GH);
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      raw[j * GW + i] = Math.max(0, measured(X0 + i * CELL, Z0 + j * CELL));
    }
  }
  // The source is a 30 m lattice, which left alone reads as facets on every
  // hillside.
  const dem = blur(bare(raw, 3), GW, GH, 1.6);
  level(dem, KNOWN_LEVELS, GW, CELL);
  dig(dem);

  // The height at a post is written so that it crosses zero exactly where the
  // coast is: rising with the distance inland, falling with the distance out
  // to sea. Between posts the ground is a straight line, so the waterline it
  // draws follows the real coast to well within a post's spacing — far better
  // than the elevation data, which has never heard of a pier.
  const h = new Float32Array(GW * GH);
  const step = CELL / MASK;
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const m = j * step * MW + i * step;
      const k = j * GW + i;
      if (sea[m]) {
        h[k] = -Math.min(BED_DEPTH, toLand[m] * MASK * BED_SLOPE);
      } else {
        const d = toSea[m] * MASK;
        const shore = d * SHORE_SLOPE;
        const inland = Math.max(dem[k], LAND_FLOOR);
        h[k] = shore + (inland - shore) * smoothstep(0, SHORE_RUN, d);
      }
    }
  }
  return h;
}

/**
 * The ground twice as fine, with what was measured from the air put in wherever
 * there is any. What is round that is moved to meet it, by less and less the
 * further off it is; so there is no step where they stopped flying, and the
 * hills beyond are no worse for it.
 *
 * Also says where it is sure of the ground, for the game to leave it alone.
 */
function measured(rough, sea) {
  const {cell, fade, shy, least, passes} = LIDAR;
  const width = (GW - 1) * 2 + 1;
  const height = (GH - 1) * 2 + 1;
  const h = new Float32Array(width * height);
  const at = (i, j) => rough[j * GW + i];
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const a = i >> 1;
      const b = j >> 1;
      // Along the same slant that each square of the ground is folded on.
      h[j * width + i] =
        i & 1
          ? j & 1
            ? (at(a + 1, b) + at(a, b + 1)) / 2
            : (at(a, b) + at(a + 1, b)) / 2
          : j & 1
            ? (at(a, b) + at(a, b + 1)) / 2
            : at(a, b);
    }
  }
  const toSea = distanceTo(sea, MW, MH);
  const ask = lidar();
  const known = new Uint8Array(h.length);
  const dry = new Uint8Array(h.length);
  const edge = new Uint8Array(h.length);
  const move = new Float32Array(h.length);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const k = j * width + i;
      const m =
        Math.min(MH - 1, Math.round((j * cell) / MASK)) * MW +
        Math.min(MW - 1, Math.round((i * cell) / MASK));
      dry[k] = toSea[m] > 0 ? 1 : 0;
      if (toSea[m] * MASK <= shy) {
        edge[k] = dry[k];
        continue;
      }
      const y = ask(X0 + i * cell, Z0 + j * cell);
      if (!Number.isNaN(y)) {
        known[k] = 1;
        move[k] = Math.max(least, y) - h[k];
      }
    }
  }
  const off = distanceTo(known, width, height);
  const round = [];
  const reach = fade / cell;
  for (let k = 0; k < h.length; k++) {
    const i = k % width;
    if (
      !known[k] &&
      dry[k] &&
      off[k] < reach &&
      i > 0 &&
      i < width - 1 &&
      k >= width &&
      k < h.length - width
    ) {
      round.push(k);
    }
  }
  // Each to the middle of its neighbours, over and over, as a sheet of rubber
  // held at its two edges would lie; but it does not hang over the water.
  for (let pass = 0; pass < passes; pass++) {
    for (const k of round) {
      let sum = 0;
      let n = 0;
      for (const q of [k - 1, k + 1, k - width, k + width]) {
        if (dry[q]) {
          sum += move[q];
          n++;
        }
      }
      if (n > 0) {
        move[k] += (sum / n - move[k]) * 1.8;
      }
    }
  }
  for (let k = 0; k < h.length; k++) {
    h[k] += move[k];
  }
  // The strip along the water that was not asked is as high as what was
  // measured beside it. What there was before is half of it the harbour's bed.
  const beside = Math.round(shy / cell);
  for (let k = 0; k < h.length; k++) {
    if (!edge[k] || off[k] * cell > shy) {
      continue;
    }
    let sum = 0;
    let weight = 0;
    for (let dj = -beside; dj <= beside; dj++) {
      for (let di = -beside; di <= beside; di++) {
        const q = k + dj * width + di;
        if (known[q]) {
          const w = 1 / (di * di + dj * dj);
          sum += h[q] * w;
          weight += w;
        }
      }
    }
    if (weight > 0) {
      h[k] = sum / weight;
    }
  }
  alongRoads(h, {width, cell, known, dry}, ask);
  level(h, SHORE_ROADS, width, cell, known);
  const sure = [];
  let last = 0;
  let run = 0;
  for (let k = 0; k < h.length; k++) {
    const is = dry[k] && (known[k] || off[k] * cell <= shy) ? 1 : 0;
    if (is !== last) {
      sure.push(run);
      run = 0;
      last = is;
    }
    run++;
  }
  sure.push(run);
  return {h, width, height, sure, posts: known.filter(v => v === 1).length};
}

function farHeights() {
  // Two sources, as the one with a sea bed makes the bed up from soundings
  // miles apart: it had a bar of dry land right across the harbour mouth.
  const dem11 = elevation(11);
  const measured = copernicus();
  const h = new Float32Array(FAR_N * FAR_N);
  for (let j = 0; j < FAR_N; j++) {
    for (let i = 0; i < FAR_N; i++) {
      const x = -FAR_HALF + i * FAR_CELL;
      const z = -FAR_HALF + j * FAR_CELL;
      const land = measured(x, z);
      let v =
        land < FAR_SEA
          ? Math.min(-FAR_SEA_DEEP, dem11(x, z))
          : Math.max(FAR_LAND_LOW, land);
      // Sunk out of sight beneath the detailed ground, which is drawn over it.
      const inset = Math.min(x - X0, X1 - x, z - Z0, Z1 - z);
      if (inset > 0) {
        v -= 4 + smoothstep(0, 150, inset) * 60;
      }
      h[j * FAR_N + i] = Math.max(-30, v);
    }
  }
  return h;
}

// ---- outlines ---------------------------------------------------------------

/** Tenths of a metre. A 16-bit number stops at 3.2 km of them, which is short
 *  of Sandycove: past it they come round again at the other end of the map. */
const Q = 10;

class Shapes {
  constructor(metaNames) {
    this.counts = [];
    this.coords = [];
    this.metaNames = metaNames;
    this.meta = metaNames.map(() => []);
  }
  add(pts, meta) {
    if (pts.length < 2) {
      return;
    }
    this.counts.push(pts.length);
    for (const [x, z] of pts) {
      this.coords.push(Math.round(x * Q), Math.round(z * Q));
    }
    this.metaNames.forEach((name, i) => this.meta[i].push(meta[name] ?? 0));
  }
  get length() {
    return this.counts.length;
  }
}

/** The runs of a line that lie inside the detailed area. */
function clipLine(pts) {
  const runs = [];
  let run = [];
  for (const p of pts) {
    if (inside(p)) {
      run.push(p);
    } else if (run.length) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length) {
    runs.push(run);
  }
  return runs;
}

const clamp = ([x, z]) => [
  Math.min(X1, Math.max(X0, x)),
  Math.min(Z1, Math.max(Z0, z)),
];

/** A ring without its repeated last point, wound anticlockwise seen from
 *  above with +z towards the viewer... which is to say: of positive area in
 *  (x, z). Everything downstream may rely on the winding. */
function ring(pts) {
  const r = pts.slice();
  const a = r[0];
  const b = r[r.length - 1];
  if (a[0] === b[0] && a[1] === b[1]) {
    r.pop();
  }
  let area = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    area += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  }
  if (area < 0) {
    r.reverse();
  }
  return r;
}

const names = [];
const nameIndex = name => {
  if (!name) {
    return 0xffff;
  }
  let i = names.indexOf(name);
  if (i < 0) {
    i = names.push(name) - 1;
  }
  return i;
};

// The orders here are the numbers the game reads; src/world/mapData.ts has the
// same lists. Add to the END of one, never the middle.
const BUILDING_KINDS = [
  "house",
  "yes",
  "garage",
  "shed",
  "farm",
  "apartments",
  "terrace",
  "commercial",
  "church",
  "school",
  "hotel",
  "industrial",
  "ruins",
  "greenhouse",
  "roof",
  "tank",
  "public",
];
const BUILDING_ALIAS = {
  detached: "house",
  semidetached_house: "house",
  residential: "house",
  bungalow: "house",
  cabin: "house",
  static_caravan: "shed",
  garages: "garage",
  carport: "roof",
  farm_auxiliary: "farm",
  barn: "farm",
  stable: "farm",
  cowshed: "farm",
  retail: "commercial",
  office: "commercial",
  pub: "commercial",
  supermarket: "commercial",
  chapel: "church",
  cathedral: "church",
  college: "school",
  kindergarten: "school",
  warehouse: "industrial",
  storage_tank: "tank",
  civic: "public",
  hospital: "public",
  fire_station: "public",
  government: "public",
  construction: "yes",
  hut: "shed",
  boathouse: "shed",
  service: "shed",
};
const ROAD_KINDS = {
  primary: 0,
  secondary: 0,
  primary_link: 0,
  secondary_link: 0,
  tertiary: 1,
  tertiary_link: 1,
  unclassified: 2,
  residential: 2,
  living_street: 2,
  pedestrian: 3,
  service: 4,
  track: 5,
  footway: 6,
  path: 6,
  cycleway: 6,
  bridleway: 6,
  steps: 7,
};
/** The stretch of the Scilly Walk under Ardbrack Heights. */
const SCILLY_WALK = 48825782;
/** Barrack Hill, from the foot of it by SuperValu to the first of the houses,
 *  is no wider than a car between its walls. It is an ordinary street from
 *  there on, and the map has both of them as the one way: so many points of
 *  that are the hill. */
const BARRACK_FOOT = 767392538;
const BARRACK_HILL = {id: 29452940, points: 6};
const LINE_KINDS = {
  hedge: 0,
  wall: 1,
  retaining_wall: 1,
  city_wall: 1,
  fence: 2,
  tree_row: 3,
  stream: 4,
  river: 5,
  ditch: 4,
  drain: 4,
  // Not a thing in itself: the line the quay walls are stood along.
  coast: 6,
};
const AREA_KINDS = [
  "farmland",
  "meadow",
  "grass",
  "residential",
  "wood",
  "scrub",
  "beach",
  "wetland",
  "pitch",
  "park",
  "cemetery",
  "parking",
  "farmyard",
  "commercial",
  "heath",
  "sand",
  "rock",
  "playground",
  "school",
  "construction",
  "golf",
  "track",
  "court",
  "yard",
  "garden",
  // A field after the barley is cut.
  "stubble",
  // Schoolyards and the like: tarmac with no bays painted on it.
  "tarmac",
];

function areaKind(t) {
  const v =
    t.natural ?? t.landuse ?? t.leisure ?? t.amenity ?? t.golf ?? undefined;
  const alias = {
    forest: "wood",
    grassland: "heath",
    garden: "park",
    village_green: "grass",
    recreation_ground: "grass",
    grave_yard: "cemetery",
    industrial: "commercial",
    retail: "commercial",
    bare_rock: "rock",
    shingle: "rock",
    mud: "wetland",
    orchard: "wood",
    golf_course: "golf",
    soccer_golf: "golf",
    sports_centre: undefined,
  };
  let k = v in alias ? alias[v] : v;
  if (k === "pitch" && ["basketball", "tennis", "multi"].includes(t.sport)) {
    // A hard court, painted; not grass.
    k = "court";
  }
  // Written down as a horse track in the fields south of the golf course,
  // but there is nothing there except the fields.
  if (t.sport === "horse_racing") {
    return -1;
  }
  // The primary school's are only lines on its tarmac.
  if (t.sport === "basketball" && !t.name) {
    k = "tarmac";
  }
  // The Community School's pitch is artificial: no blades of grass grow on
  // it. world/school.ts lays the turf.
  if (t.name === "Fitzsimons Park") {
    k = "track";
  }
  return AREA_KINDS.indexOf(k);
}

const buildings = new Shapes(["kind", "levels", "name", "id"]);
const roads = new Shapes(["kind", "flags", "name"]);
const lines = new Shapes(["kind"]);
const areas = new Shapes(["kind"]);
const piers = new Shapes(["closed"]);
const landmarks = [];

// Ground the map has not got, read off the view from the air: corners in
// metres, east and south of the middle of town.
const EASTERN_ROAD = 24961925;
/** The road from Barrack Hill past the Co-op, and the lane off it: the map has
 *  them with a number and no name. */
const FARM_LANE = new Set([
  209678543, 393522681, 393169123, 393169122, 601287999,
]);
/** Ways whose ground has changed since they were drawn: a field ploughed on
 *  Compass Hill, and a thicket in Roseabbey Park with a house in it now.
 *  What is there instead is in EXTRA_AREAS. */
const REPLACED = new Set([
  // St Eltin's Cemetery: its avenue and the paths across it are tarmac, and
  // are laid by src/world/saintEltins.ts.
  551903215, 551903216,
  // The way through the yard off Farm Lane, which is one floor of concrete.
  772563290, 1163073550, 759856430,
  // Blacks Distillery's car park, drawn over its own flower beds: the bays
  // are painted in src/world/blacks.ts.
  1388728320,
  // The meadow, thicket and farm tracks where the GAA grounds now are.
  231639484, 735127338, 735127337, 735127340,
  // The lane by Moloney's, laid in brick from wall to wall: emmetPlace.ts.
  880313062,
  // Madden Park: a thicket all over the football club's car park, which is
  // rough grass; and a car park that is a builder's yard.
  703833559, 974316282,
  // Sandycove: the slip, which is built in src/world/sandycove.ts, and two
  // car parks, which are one bit of tarmac from the meadow to the wall.
  294687901, 294687902, 294687903,
  // A tennis court on the map with nothing but grass where it is drawn, in the
  // field below the farm north of town: a bright blue square in the green.
  721957833,
  // St Multose's school has one, but it is only lines on its tarmac: see
  // src/world/multoseSchool.ts.
  518236459,
  // The building site at Watersland: the houses are up.
  879771348,
  // And the house and garage that were there before them.
  1198731671, 1198731672,
  // A path over the school's yard, which is all the one tarmac.
  518236460,
  // The building site at Convent Garden: the houses are up. See
  // src/world/modernHouses.ts.
  980041126,
  // The river road's own pavement, mapped as a walk by itself out by the
  // water: STREETS.footpaths has it, beside the road where it is.
  1470034169,
  // And the Eastern Road's, with the end of the one up Featherbed Lane: they
  // were a stripe of gravel over the grass, a step in from the kerb.
  1312855970, 1312855968,
  // The blue house's drive, narrower than the gravel that is laid there by
  // src/world/easternKerb.ts: the sides of it came up through the stones.
  706932372,
  // The parking place under the terrace on the Eastern Road, which has no
  // bays painted in it: EXTRA_AREAS has it as plain tarmac.
  705832212,
  // The car park by SuperValu, and the lanes in it and the fire station's
  // yard: one floor of tarmac each, painted in src/world/newRoad.ts.
  // 952630936 and -7 are the way in to the shop on foot, over the same tarmac.
  952630936, 952630937, 285739588, 285739584, 395160758, 285739583, 873654059,
  873654060,
  // The ways in and out of the filling station: all of it is tarmac.
  879771335,
]);
const WATERSLAND = [
  [
    ROAD_KINDS.residential,
    [
      [405.3, -320.6],
      [413.8, -323.8],
      [437.9, -332.9],
      [470.9, -345.6],
      [477.3, -348],
    ],
  ],
  [
    ROAD_KINDS.service,
    [
      [474.4, -365],
      [477.3, -348],
      [484, -334],
      [488, -324.5],
      [484.5, -319],
      [473.9, -315.5],
      [457.9, -307.7],
      [443.9, -299],
      [428.4, -289.7],
    ],
  ],
];
/** Lines that belong with the areas below, for EXTRA_LINES. */
const EXTRA_LINES_LATER = [];
const EXTRA_AREAS = [
  // St Eltin's Cemetery: where cars pull in off the road, the avenue, the two
  // paths across it and the one along the bottom. A little inside what is laid
  // over them by src/world/saintEltins.ts, so that no edge of this shows.
  {
    kind: "tarmac",
    ring: [
      [1540.4, -353.4],
      [1551.6, -349.2],
      [1551.2, -346.4],
      [1545.6, -343.6],
      [1541.2, -344.8],
      [1539.6, -348],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [1541.6, -345.4],
      [1545.3, -344.2],
      [1526.4, -288.2],
      [1522.7, -289.4],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [1482.6, -333],
      [1568.7, -299.4],
      [1568.1, -297.6],
      [1481.9, -331.2],
    ],
  },
  // The car park by SuperValu on New Road, and the fire station's yard. The
  // walls between them and the path are in src/world/newRoad.ts.
  {
    kind: "tarmac",
    ring: [
      [84.8, -292.3],
      [153.3, -375.2],
      [174.9, -357.3],
      [152.2, -330],
      [129, -303.8],
      [111.4, -279.4],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [153.2, -375],
      [161.8, -385.4],
      [167.8, -381.3],
      [178.1, -394.2],
      [195.1, -412.6],
      [212.4, -398.3],
      [175, -356.9],
    ],
  },
  // The wooded bank behind the two of them, up to the field.
  {
    kind: "wood",
    ring: [
      [111.8, -275.2],
      [128.5, -297.7],
      [154, -328.5],
      [177.2, -356],
      [190.9, -370.7],
      [203.9, -375.5],
      [233.7, -375.5],
      [220.6, -348.7],
      [194.9, -320.6],
      [171, -295],
      [144.2, -278.2],
      [120.3, -268.1],
    ],
  },
  // And across the road, over the stream, as far as the back gardens.
  {
    kind: "wood",
    ring: [
      [35.5, -263],
      [60.8, -288.8],
      [108.5, -340.2],
      [79.6, -360.2],
      [43.3, -316.3],
      [14, -280.8],
    ],
  },
  // The filling station on the Eastern Road, and the yard behind it.
  {
    kind: "tarmac",
    ring: [
      [532, -216.2],
      [528.8, -226],
      [530.8, -229.5],
      [549.6, -237.5],
      [563.4, -242.4],
      [564, -236],
      [562.8, -231.6],
      [559.6, -228.6],
      [554.6, -226],
      [541.6, -220.2],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [526.8, -239.5],
      [540.4, -245.4],
      [541, -262],
      [534, -266],
      [526.6, -261],
      [534, -243.4],
    ],
  },
  // The parking place under the terrace, from the path back to its hedge.
  {
    kind: "tarmac",
    ring: [
      [442.8, -165],
      [444.6, -169],
      [445.8, -173],
      [447.6, -177],
      [450.2, -180.8],
      [453.8, -184.2],
      [458, -186.8],
      [462.4, -188.2],
      [466.8, -187.8],
      [471, -184.4],
      [471, -182],
      [455, -172],
      [444, -164],
    ],
  },
  // The bank over the Eastern Road, under the fronts of Sleaveen Park.
  {
    kind: "scrub",
    ring: [
      [267, -19],
      [283, -30],
      [300, -42],
      [318, -56],
      [337, -72],
      [331, -76],
      [312, -62],
      [294, -48],
      [270, -30],
    ],
  },
  // Blacks Distillery: its yard, the way round the back of it and the car
  // park; then the rough corner past the last bays.
  {
    kind: "tarmac",
    ring: [
      [-1140.9, 613.8],
      [-1127.8, 598.2],
      [-1116.7, 607.5],
      [-1108.1, 597.1],
      [-1073.9, 625.7],
      [-1088.4, 643.0],
      [-1084.3, 649.0],
      [-1083.5, 657.5],
      [-1089.7, 667.9],
      [-1103.8, 684.8],
      [-1109.6, 680.0],
      [-1098.0, 666.2],
      [-1094.0, 659.1],
      [-1094.0, 651.3],
      [-1095.4, 645.2],
      [-1126.1, 619.5],
      [-1129.4, 623.5],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-1073.9, 625.7],
      [-1068.6, 630.2],
      [-1081.1, 645.2],
      [-1086.4, 640.7],
    ],
  },
  // And under everything there that is paved in concrete, by
  // src/world/blacks.ts: grass would come up through it.
  {
    kind: "tarmac",
    ring: [
      [-1181.9, 645.6],
      [-1167.8, 652.4],
      [-1140.3, 667.8],
      [-1120.1, 680.7],
      [-1113.4, 685.3],
      [-1108.6, 679.6],
      [-1109.4, 673.7],
      [-1116.9, 673.3],
      [-1120.2, 671.1],
      [-1123.1, 674.5],
      [-1138.1, 665.1],
      [-1165.6, 649.8],
      [-1179.4, 642.7],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-1113.8, 676.5],
      [-1108.8, 680.6],
      [-1088.6, 656.5],
      [-1097.4, 649.1],
      [-1108.6, 662.5],
      [-1104.0, 666.4],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-1129.8, 623.9],
      [-1098.4, 650.3],
      [-1094.4, 645.5],
      [-1125.8, 619.2],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-1104.0, 683.4],
      [-1101.3, 685.6],
      [-1094.9, 677.9],
      [-1097.5, 675.7],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-1155.8, 631.6],
      [-1131.2, 652.1],
      [-1132.3, 653.4],
      [-1109.3, 672.7],
      [-1104.0, 666.4],
      [-1151.6, 626.6],
    ],
  },
  // Along the top of the field's wall, by the Friary.
  {
    kind: "scrub",
    ring: [
      [-268, -251],
      [-240, -251.5],
      [-210, -256],
      [-210, -260.5],
      [-240, -257],
      [-268, -255],
    ],
  },
  // Fern, bramble and thorn from the road to the Dock down to the rocks.
  {
    kind: "scrub",
    ring: [
      [138, 1339],
      [217, 1326],
      [273, 1315],
      [315, 1308],
      [355, 1284],
      [397, 1266],
      [418, 1236],
      [414, 1246],
      [398, 1262],
      [381, 1278],
      [353, 1299],
      [320, 1321],
      [294, 1335],
      [262, 1350],
      [190, 1376],
      [140, 1395],
    ],
  },
  // Saint John's Hill: the bank between the road and the Outdoor Education
  // Centre, thick with ivy and bramble; the Centre's yard, in from the gate
  // by Burke's Lane; and the raised bed at the foot of the hill.
  {
    kind: "scrub",
    ring: [
      [183, 467],
      [171, 461.5],
      [150, 450.5],
      [132, 441],
      [137, 447],
      [144, 455],
      [169, 493],
      [171, 482],
      [175, 475],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [122, 434],
      [128, 437],
      [136, 447],
      [143, 455.5],
      [168, 494.5],
      [164.6, 495.7],
      [140.3, 457.7],
      [132.6, 462.5],
      [124, 447],
      [118.5, 438],
    ],
  },
  {
    kind: "scrub",
    ring: [
      [178.5, 454],
      [172, 444.5],
      [164, 449],
      [168, 450.5],
    ],
  },
  // And the rough ground the other side of the Centre, down from the lane.
  {
    kind: "scrub",
    ring: [
      [121, 441],
      [131, 463],
      [155, 501],
      [140, 503],
      [112, 480],
      [104, 463],
    ],
  },
  // Abbey Lane, north of the town: the tarmac all round the front and the end
  // of the house with two roofs.
  {
    kind: "tarmac",
    ring: [
      [-726.7, -2541.2],
      [-719, -2545.5],
      [-700, -2551],
      [-698, -2557],
      [-694.5, -2556],
      [-689.4, -2544],
      [-698, -2541],
      [-705, -2537.4],
      [-711.4, -2533],
      [-714.2, -2527.6],
      [-717.9, -2527],
      [-717.8, -2531.2],
      [-720, -2534.9],
      [-728, -2534.4],
    ],
  },
  // Sandycove: where people leave their cars, by the slip.
  {
    kind: "tarmac",
    ring: [
      [-92, 3183],
      [-98.8, 3196.5],
      [-103.3, 3207],
      [-105.3, 3216],
      [-104.2, 3224],
      [-110, 3229],
      [-122, 3226],
      [-134, 3222],
      [-121, 3200],
      [-112, 3187],
      [-101, 3179.5],
    ],
  },
  // The trees between Seaglass and the next house, and up the bank over it.
  {
    kind: "wood",
    ring: [
      [-44, 3150],
      [-22, 3146],
      [-17, 3130],
      [-32, 3112],
      [-62, 3114],
      [-74, 3130],
      [-66, 3143],
      [-52, 3140],
    ],
  },
  // The bank between the terrace and the house over it, and round that.
  {
    kind: "scrub",
    ring: [
      [28, 3118],
      [44, 3110],
      [64, 3097],
      [82, 3084],
      [78, 3078],
      [73, 3083],
      [52, 3098],
      [42, 3092],
      [48, 3072],
      [36, 3072],
      [26, 3096],
    ],
  },
  // The shingle on the end of the island that looks across at the slip.
  {
    kind: "beach",
    ring: [
      [48, 3280],
      [66, 3262],
      [87, 3244],
      [92, 3247],
      [86, 3254],
      [78, 3259],
      [73, 3267],
      [65, 3273],
      [59, 3283],
      [53, 3287],
    ],
  },
  // The green between Castlepark Village and the sand.
  {
    kind: "grass",
    ring: [
      [586, 1058],
      [608, 1060],
      [650, 1054],
      [670, 1066],
      [663, 1079],
      [650, 1086],
      [640, 1092],
      [604, 1090],
    ],
  },
  // The bank behind the Dock beach, and the bramble on south from it.
  {
    kind: "scrub",
    ring: [
      [641, 1100],
      [643, 1107],
      [641.5, 1115],
      [649, 1126],
      [645, 1132],
      [647, 1140],
      [637, 1153],
      [626, 1158],
      [621.5, 1166],
      [626.5, 1176],
      [631, 1185.5],
      [642, 1196.5],
      [649, 1202],
      [660, 1214],
      [669, 1226.5],
      [677.5, 1241],
      [676, 1250],
      [636, 1234],
      [638, 1227],
      [636.6, 1221.5],
      [625, 1200],
      [606, 1180],
      [603.6, 1157.6],
      [614, 1138.5],
      [624, 1121.5],
      [622.8, 1104],
    ],
  },
  {
    kind: "scrub",
    ring: [
      [575, 1236],
      [634.8, 1234.5],
      [676, 1250],
      [688, 1260],
      [689, 1282],
      [699, 1290],
      [695, 1309],
      [680, 1335],
      [676, 1350],
      [677, 1360],
      [610, 1364],
      [614.6, 1317],
      [613.5, 1252.4],
    ],
  },
  // Along the clifftop past the two fields.
  {
    kind: "scrub",
    ring: [
      [687, 1508],
      [697, 1504],
      [712, 1512],
      [704, 1521],
      [712, 1540],
      [714, 1562],
      [727, 1584],
      [725, 1608],
      [727, 1640],
      [676, 1660],
      [695, 1624],
      [691, 1564.5],
    ],
  },
  // Ploughed when the satellite passed over.
  {
    kind: "stubble",
    ring: [
      [481, 1235],
      [556.5, 1243],
      [613.5, 1252.4],
      [614.6, 1317],
      [608, 1355],
      [605, 1402],
      [620.6, 1496],
      [567, 1513],
      [554, 1470],
      [537, 1436],
      [451.4, 1316.6],
    ],
  },
  {
    kind: "stubble",
    ring: [
      [340, 1440.5],
      [434, 1355],
      [473, 1402],
      [528, 1432],
      [564, 1530],
      [545.4, 1539],
      [548, 1573],
      [464, 1611.5],
      [430, 1556],
    ],
  },
  {
    kind: "stubble",
    ring: [
      [633.5, 1496],
      [686, 1509],
      [691, 1564.5],
      [635, 1570.5],
    ],
  },
  // Haven Hill: where the cars stand at numbers 1, 2 and 3.
  {
    kind: "tarmac",
    ring: [
      [1835.6, 625],
      [1846.5, 624],
      [1847.5, 631],
      [1838.6, 632.8],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [1862, 646],
      [1873, 646.4],
      [1871.5, 651.6],
      [1858, 656.5],
      [1851, 657.4],
      [1851, 653],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [1884, 613.6],
      [1897, 613.6],
      [1897, 621],
      [1886, 621.6],
    ],
  },
  // The Dock bar's terrace and the gravel round it, along the marina's front.
  {
    kind: "yard",
    ring: [
      [520.6, 985],
      [534, 985],
      [536, 1010],
      [536.4, 1025.5],
      [520.6, 1026],
      [521.4, 1007],
    ],
  },
  // Castlepark Village: gravel from door to door, and no lawns.
  {
    kind: "yard",
    ring: [
      [557, 978],
      [581, 974],
      [613, 988],
      [627, 1003],
      [634, 1018],
      [640, 1032],
      [642, 1047],
      [606, 1051],
      [588, 1044],
      [560, 1043],
      [557, 1026],
    ],
  },
  // Man Friday: a garden all round it, and woods from there to the creek.
  {
    kind: "garden",
    ring: [
      [336, 113],
      [366, 95],
      [368, 86],
      [396, 66],
      [408, 46],
      [398, 44],
      [366, 58],
      [334, 84],
      [330, 104],
    ],
  },
  // High Road: the overgrown bank between it and Ardbrack Heights.
  {
    kind: "scrub",
    ring: [
      [745.7, -41.9],
      [784.7, -33.2],
      [905.9, -15.9],
      [944.8, -5.1],
      [944.8, 12.2],
      [1005.4, 42.5],
      [996.8, 68.5],
      [905.9, 38.2],
      [828.0, 7.9],
      [815.0, 1.4],
      [767.3, -20.2],
    ],
  },
  // Below Ardbrack Heights, down to the Scilly Walk.
  {
    kind: "scrub",
    ring: [
      [750.0, 12.2],
      [776.0, 29.6],
      [793.3, 37.4],
      [879.9, 62.0],
      [949.2, 77.2],
      [1005.4, 77.2],
      [1053.1, 90.2],
      [1077.3, 124.8],
      [1053.1, 124.8],
      [1005.4, 98.8],
      [944.8, 88.0],
      [879.9, 72.9],
      [828.0, 57.7],
      [750.0, 51.2],
      [724.1, 54.7],
      [724.1, 25.2],
    ],
  },
  // The steep gardens under the first villas.
  {
    kind: "scrub",
    ring: [
      [628.8, 25.2],
      [672.1, 16.6],
      [724.1, 12.2],
      [745.7, 46.9],
      [689.4, 51.2],
      [633.1, 57.7],
      [555.2, 88.0],
      [550.9, 72.9],
      [576.9, 55.5],
    ],
  },
  // Trees between the houses at the top of the hill.
  {
    kind: "wood",
    ring: [
      [641.8, -39.7],
      [724.1, -35.4],
      [724.1, -7.2],
      [672.1, -13.7],
      [641.8, -15.9],
    ],
  },
  // The big wood between the Scilly Walk and High Road.
  {
    kind: "wood",
    ring: [
      [1069.4, 101.6],
      [1104.1, 88.6],
      [1130.0, 84.3],
      [1156.0, 123.2],
      [1160.3, 153.5],
      [1195.0, 149.2],
      [1203.6, 201.2],
      [1225.3, 227.1],
      [1255.6, 270.4],
      [1277.2, 296.4],
      [1285.9, 339.7],
      [1259.9, 357.0],
      [1208.0, 357.0],
      [1186.3, 313.7],
      [1173.3, 266.1],
      [1156.0, 240.1],
      [1130.0, 209.8],
      [1095.4, 170.9],
      [1069.4, 140.6],
      [1047.8, 123.2],
    ],
  },
  // The Mill Wheel: the wooded stream north of Abbey Lane.
  {
    kind: "wood",
    ring: [
      [-307.2, -2817.3],
      [-272.8, -2830.2],
      [-216.7, -2821.6],
      [-212.4, -2782.8],
      [-208.1, -2774.2],
      [-216.7, -2739.7],
      [-246.9, -2731.1],
      [-259.8, -2733.3],
      [-262.0, -2711.7],
      [-283.5, -2711.7],
      [-298.6, -2761.3],
      [-305.1, -2791.4],
    ],
  },
  // West of the main road there.
  {
    kind: "wood",
    ring: [
      [-320.2, -2748.3],
      [-307.2, -2748.3],
      [-294.3, -2709.6],
      [-302.9, -2666.4],
      [-320.2, -2662.1],
    ],
  },
  // Belt along the field, and the wood at its end.
  {
    kind: "wood",
    ring: [
      [-466.7, -2644.9],
      [-419.3, -2657.8],
      [-324.5, -2672.9],
      [-307.2, -2666.4],
      [-324.5, -2657.8],
      [-410.7, -2640.6],
      [-440.9, -2619.0],
      [-484.0, -2601.8],
      [-505.5, -2571.6],
      [-557.2, -2571.6],
      [-557.2, -2644.9],
      [-531.4, -2653.5],
      [-496.9, -2640.6],
    ],
  },
  // Along the stream behind the bar.
  {
    kind: "wood",
    ring: [
      [-250.3, -2688.0],
      [-238.3, -2683.7],
      [-234.0, -2575.9],
      [-195.2, -2567.3],
      [-173.6, -2558.7],
      [-177.9, -2550.1],
      [-216.7, -2558.7],
      [-238.3, -2550.1],
      [-249.1, -2507.0],
      [-255.5, -2507.0],
      [-252.9, -2627.7],
    ],
  },
  // South side of Abbey Lane.
  {
    kind: "wood",
    ring: [
      [-238.3, -2706.1],
      [-195.2, -2722.5],
      [-173.6, -2746.2],
      [-169.3, -2739.7],
      [-195.2, -2713.9],
      [-225.3, -2698.8],
    ],
  },
  // Round the farmhouse.
  {
    kind: "wood",
    ring: [
      [-328.8, -2593.2],
      [-315.9, -2601.8],
      [-290.0, -2610.4],
      [-281.4, -2588.9],
      [-319.3, -2584.6],
      [-319.3, -2524.2],
      [-328.8, -2524.2],
    ],
  },
  // Belt between two fields.
  {
    kind: "wood",
    ring: [
      [-436.6, -2619.0],
      [-423.6, -2623.3],
      [-417.2, -2507.0],
      [-436.6, -2507.0],
    ],
  },
  // Beside the main road.
  {
    kind: "wood",
    ring: [
      [-300.8, -2653.5],
      [-287.8, -2653.5],
      [-279.2, -2601.8],
      [-298.6, -2593.2],
    ],
  },
  // The bar's own yard, along the road.
  {
    kind: "parking",
    ring: [
      [-280.5, -2703.1],
      [-271.0, -2703.1],
      [-265.9, -2666.4],
      [-275.3, -2666.4],
    ],
  },
  // The schools: trees along the south side of the track.
  {
    kind: "wood",
    ring: [
      [-568.8, 263.8],
      [-509.5, 278.6],
      [-467.1, 291.3],
      [-437.5, 272.2],
      [-412.1, 280.7],
      [-454.4, 306.1],
      [-492.6, 295.5],
      [-534.9, 282.8],
      [-568.8, 274.4],
    ],
  },
  // East side, between the schools and Ballinacubby.
  {
    kind: "wood",
    ring: [
      [-382.4, 134.5],
      [-369.7, 107.0],
      [-363.3, 85.8],
      [-357.0, 90.0],
      [-365.5, 132.4],
      [-386.6, 170.5],
      [-395.1, 217.1],
      [-405.7, 217.1],
      [-398.5, 170.5],
    ],
  },
  // Along Abbey View.
  {
    kind: "wood",
    ring: [
      [-636.6, 179.0],
      [-623.9, 176.9],
      [-657.8, 238.3],
      [-676.9, 246.8],
      [-672.7, 225.6],
    ],
  },
  // Between the road and the car park.
  {
    kind: "wood",
    ring: [
      [-577.3, 111.2],
      [-571.0, 115.5],
      [-615.5, 191.7],
      [-640.9, 242.6],
      [-647.2, 246.8],
      [-623.9, 183.2],
    ],
  },
  // Behind the care centre.
  {
    kind: "wood",
    ring: [
      [-666.3, 321.0],
      [-594.3, 335.8],
      [-539.2, 342.1],
      [-539.2, 349.4],
      [-602.7, 344.3],
      [-666.3, 329.4],
    ],
  },
  // Compass Hill, with the rough clearing in the west of it left open.
  {
    kind: "wood",
    ring: [
      [-31, 537],
      [-11, 522],
      [30, 502],
      [44, 484],
      [58, 480],
      [72, 482],
      [84, 478],
      [92, 482],
      [92, 492],
      [100, 508],
      [110, 518],
      [122, 534],
      [133, 545],
      [140, 556],
      [150, 572],
      [160, 585],
      [166, 596],
      [120, 608],
      [70, 620],
      [39, 612],
      [36, 590],
      [10, 600],
      [-11, 603],
      [-13, 572],
      [-31, 555],
    ],
  },
  // Compass Hill, above the pier.
  {
    kind: "wood",
    ring: [
      [154.0, 494.0],
      [196.4, 494.0],
      [228.2, 540.6],
      [236.6, 574.5],
      [228.2, 583.0],
      [200.6, 553.4],
      [175.2, 515.2],
    ],
  },
  // The Town Pier, which is concrete and setts from wall to wall.
  {
    kind: "yard",
    ring: [
      [290.8, 518.8],
      [361.2, 473.2],
      [348.1, 448.1],
      [302.7, 470.3],
      [292.7, 447.5],
      [281.4, 424.8],
      [270, 430],
      [280, 455],
      [287.5, 473],
      [290, 487],
      [287, 499],
      [283, 508],
    ],
  },
  // Market Square and the lanes off it: paved from wall to wall, and the road
  // through it tarmac, with not a blade of grass.
  {
    kind: "yard",
    ring: [
      [-134, -70],
      [-116.6, -74.2],
      [-97, -83.6],
      [-90.7, -85],
      [-77.4, -104],
      [-71, -106],
      [-73, -62],
      [-90, -50],
      [-104, -44],
      [-114, -46],
      [-128, -40],
      [-138, -52],
    ],
  },
  // Kinsale Community School's hard yard, between the old school and the
  // running track.
  {
    kind: "yard",
    ring: [
      [-510, 183],
      [-454, 200.5],
      [-460, 214],
      [-515, 204],
    ],
  },
  // Ballinacubby: verges, greens and gardens, among the houses.
  {
    kind: "grass",
    ring: [
      [-380, 112],
      [-262, 110],
      [-250, 150],
      [-231, 215],
      [-233, 232],
      [-341, 226],
      [-392, 228],
    ],
  },
  // Its courts and bays, and the yards and paths between the houses.
  {
    kind: "tarmac",
    ring: [
      [-378, 163.5],
      [-370, 164.3],
      [-362.6, 163.4],
      [-362.6, 172.8],
      [-377, 172.8],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-368.5, 131],
      [-361, 131.5],
      [-359, 139],
      [-369, 139.5],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-345.5, 125.5],
      [-338, 125.5],
      [-338, 130.9],
      [-345.5, 130.9],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-331.5, 131],
      [-323, 130],
      [-321, 133],
      [-321, 141.5],
      [-331, 139.5],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-325.8, 162],
      [-320, 162],
      [-320, 169],
      [-325.8, 169.4],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-321, 158.5],
      [-296, 159.2],
      [-288, 160],
      [-284, 164],
      [-287.3, 172],
      [-303.3, 172],
      [-304, 166.6],
      [-321, 166],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-300.3, 154.2],
      [-294.9, 154.4],
      [-294.7, 161],
      [-300.2, 161],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-291.4, 199.2],
      [-283, 199.2],
      [-283, 210.4],
      [-291.2, 210.2],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-282, 210],
      [-273.2, 210],
      [-272.6, 221],
      [-282, 221],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-344.4, 202],
      [-336, 202],
      [-336, 221],
      [-345, 221],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-341, 218],
      [-341, 223.5],
      [-360, 223.8],
      [-393, 220.6],
      [-393, 218],
      [-360, 219.6],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-350, 152],
      [-338.6, 153.4],
      [-338.6, 161.6],
      [-344.6, 161.4],
      [-345.2, 170.8],
      [-347, 170.8],
      [-346.4, 158],
      [-350.4, 157.4],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-370.4, 148.6],
      [-365, 148.6],
      [-366, 162.4],
      [-370.2, 163],
      [-372.9, 160.6],
      [-372, 154],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-354.2, 131.4],
      [-333, 131.4],
      [-332.8, 140],
      [-352.6, 138],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-331, 147],
      [-322.2, 147.2],
      [-321.9, 164.5],
      [-328.6, 164.8],
      [-326.8, 152.4],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-362, 163.4],
      [-357.2, 163.4],
      [-355, 184],
      [-362, 172.8],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-385, 188.4],
      [-361.8, 188.6],
      [-362.4, 191.8],
      [-385, 190.6],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-319.2, 157.4],
      [-318.9, 149],
      [-318.6, 138.6],
      [-313.2, 138.6],
      [-313.2, 148.9],
      [-300, 149],
      [-299.8, 157.4],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-329.6, 168],
      [-304.6, 168.6],
      [-304.6, 173],
      [-329.6, 174],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-344, 186],
      [-336, 197],
      [-330.8, 197.6],
      [-331, 201.4],
      [-344, 201.6],
      [-350, 194.5],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-349, 200.8],
      [-344.9, 201.6],
      [-344.9, 215.8],
      [-349, 215.4],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-339.6, 202],
      [-335.2, 202],
      [-335.2, 221],
      [-336, 221],
      [-336, 205.6],
      [-339, 204.6],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-335, 202],
      [-325.4, 197.2],
      [-328.6, 216.6],
      [-335, 217],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-317.8, 197.6],
      [-316, 197.4],
      [-317.4, 219.4],
      [-319, 219.4],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-310.2, 199.8],
      [-309, 199.8],
      [-306.6, 219.6],
      [-307.8, 219.6],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-298.6, 200.6],
      [-293, 201],
      [-292.8, 210],
      [-290.6, 210.4],
      [-291, 219.4],
      [-295.4, 219.4],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-292.6, 181.6],
      [-288.8, 181.6],
      [-288.8, 197.2],
      [-293, 197.2],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-301.4, 177.6],
      [-290, 177.6],
      [-290, 181.8],
      [-302.2, 181],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-304.4, 168],
      [-303.2, 168],
      [-302.6, 192],
      [-303.8, 192],
    ],
  },
  // And the lawns of the newer houses south of the road.
  {
    kind: "grass",
    ring: [
      [-341, 228],
      [-234, 234],
      [-215, 276],
      [-245, 282],
      [-306, 280],
      [-330, 285],
    ],
  },
  // The belt of trees between Ballinacubby and the school.
  {
    kind: "wood",
    ring: [
      [-381, 110],
      [-369, 119],
      [-381, 177],
      [-394, 213],
      [-387, 226],
      [-410, 249],
      [-412, 213],
      [-394, 164],
    ],
  },
  // Round the bungalow at the bottom of Ballinacubby.
  {
    kind: "wood",
    ring: [
      [-347, 220],
      [-329, 226],
      [-329, 285],
      [-387, 294],
      [-405, 294],
      [-401, 271],
      [-351, 271],
      [-345, 249],
    ],
  },
  // Behind the newer houses.
  {
    kind: "wood",
    ring: [
      [-306, 266],
      [-285, 277],
      [-265, 270],
      [-246, 270],
      [-246, 277],
      [-306, 280],
    ],
  },
  // Monastery Gardens.
  {
    kind: "wood",
    ring: [
      [-245, 272],
      [-232, 283],
      [-238, 300],
      [-255, 318],
      [-262, 312],
    ],
  },
  // East of Blind Gate.
  {
    kind: "wood",
    ring: [
      [-221, 204],
      [-190, 199],
      [-163, 204],
      [-163, 216],
      [-190, 212],
      [-218, 219],
    ],
  },
  // Rough ground behind Rampart Lane.
  {
    kind: "scrub",
    ring: [
      [-181, 168],
      [-150, 172],
      [-141, 205],
      [-160, 218],
      [-175, 195],
    ],
  },
];
/** The bank under Ardbrack Heights, from the gardens down to the tide with
 *  the Scilly Walk through the middle. Laid down more than once below: each
 *  time plants it again, and it is a thicket, not a slope with bushes on. */
const SCILLY_BANK = {
  kind: "scrub",
  ring: [
    [668, 45],
    [700, 36],
    [738, 8],
    [752, 6],
    [770, 16],
    [790, 27],
    [815, 38],
    [850, 44],
    [880, 51],
    [915, 60],
    [952, 70],
    [1000, 90],
    [1000, 116],
    [950, 92],
    [900, 80],
    [841, 70],
    [759, 62],
    [668, 64],
  ],
};
EXTRA_AREAS.push(
  // Below the stone house by the steps: its lawn, and the rock garden.
  {
    kind: "grass",
    ring: [
      [-15.0, -203.9],
      [-6.8, -208.3],
      [-3.0, -203.0],
      [-3.9, -197.7],
      [-12.5, -194.5],
    ],
  },
  {
    kind: "scrub",
    ring: [
      [-28.3, -194.9],
      [-15.5, -202.7],
      [-13.3, -199.3],
      [-13.6, -194.3],
      [-24.2, -188.7],
    ],
  },
  {
    kind: "scrub",
    ring: [
      [-28.3, -194.9],
      [-15.5, -202.7],
      [-13.3, -199.3],
      [-13.6, -194.3],
      [-24.2, -188.7],
    ],
  },
  // Round the two white sheds in the business park off Farm Lane, with what is
  // beside them: trees all down the hill to New Road but for one clearing, and
  // the bare ground over the lane where steel is kept.
  {
    kind: "yard",
    ring: [
      [268.5, -796],
      [318, -795],
      [319, -758],
      [322, -723],
      [329, -719.3],
      [329, -712],
      [304, -712],
      [294, -727],
      [281, -738],
      [282, -757],
      [280, -759],
      [267.5, -789],
    ],
  },
  {
    kind: "yard",
    ring: [
      [306, -711],
      [326, -713],
      [398, -714],
      [409, -700],
      [408, -668],
      [385, -660],
      [350, -645],
      [318, -655],
      [312, -680],
    ],
  },
  {
    kind: "wood",
    ring: [
      [218, -775],
      [240, -795],
      [265, -797],
      [277, -757],
      [277, -737],
      [291, -722],
      [300, -712],
      [284, -712],
      [255, -718],
      [252, -690],
      [250, -650],
      [238, -650],
      [231, -690],
      [221, -735],
    ],
  },
  {
    kind: "wood",
    ring: [
      [284, -712],
      [302, -710],
      [310, -680],
      [316, -655],
      [306, -650],
      [290, -690],
    ],
  },
  // The yard between the green sheds south of the Mill Wheel, and the paved
  // court below the house.
  {
    kind: "yard",
    ring: [
      [-310, -2582],
      [-287, -2577],
      [-286, -2560],
      [-293, -2560.2],
      [-295.7, -2565.6],
      [-310, -2565.8],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-314, -2543],
      [-303, -2542.6],
      [-296, -2546],
      [-290, -2545.6],
      [-294, -2539],
      [-298, -2533.4],
      [-314, -2533.4],
    ],
  },
  // Trees all round the yellow house and the bungalow: a belt down the field
  // side, over the top of the yard, and along the road.
  {
    kind: "wood",
    ring: [
      [-332, -2594],
      [-324, -2592],
      [-326, -2545],
      [-318, -2526],
      [-322, -2490],
      [-345, -2490],
      [-340, -2540],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-326, -2598],
      [-306, -2602],
      [-292, -2632],
      [-279, -2640],
      [-268, -2592],
      [-272, -2578],
      [-290, -2584],
      [-324, -2588],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-283, -2542],
      [-268, -2541],
      [-262, -2510],
      [-278, -2508],
    ],
  },
  // The hillside between Compass Hill and the harbour road, thick with trees
  // and scrub all the way round to World's End.
  {
    kind: "wood",
    ring: [
      [-232, 1031],
      [-161, 990],
      [-112, 968],
      [-85, 972],
      [-40, 948],
      [4, 941],
      [49, 924],
      [70, 918],
      [76, 946],
      [22, 975],
      [-40, 995],
      [-94, 1020],
      [-143, 1045],
      [-223, 1058],
    ],
  },
  {
    kind: "wood",
    ring: [
      [45, 884],
      [96, 864],
      [129, 832],
      [174, 794],
      [205, 758],
      [238, 718],
      [262, 718],
      [245, 767],
      [210, 808],
      [156, 848],
      [125, 883],
      [93, 915],
      [67, 901],
    ],
  },
  // The rock face behind Lower O'Connell Street, all grown over.
  {
    kind: "wood",
    ring: [
      [122, 486],
      [158, 530],
      [180, 568],
      [196, 600],
      [216, 640],
      [228, 632],
      [220, 588],
      [207, 552],
      [190, 508],
      [160, 470],
    ],
  },
  ...Array(7).fill(SCILLY_BANK),
  // Ringrone: the riding arena, the paddock beside it and the stable yard.
  {
    kind: "sand",
    ring: [
      [-501.8, 1887],
      [-463, 1875.3],
      [-460.4, 1899],
      [-473, 1902.5],
      [-484, 1908],
      [-499, 1924],
    ],
  },
  {
    kind: "sand",
    ring: [
      [-472, 1903],
      [-460.4, 1899],
      [-458.5, 1912.6],
      [-471, 1920],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-498, 1925],
      [-484, 1915.5],
      [-473, 1908.5],
      [-472, 1920],
      [-487, 1924.5],
      [-489, 1931.6],
      [-491.8, 1932.2],
      [-491, 1936.6],
      [-500.6, 1938.2],
      [-499.6, 1934],
    ],
  },
  // Rathbeg: the drives, round to the front of each house and back to its
  // garage. The rest is in src/world/rathbeg.ts.
  {
    kind: "tarmac",
    ring: [
      [-581.8, -473.8],
      [-577.9, -475.2],
      [-580.7, -485.0],
      [-580.1, -489.2],
      [-577.1, -491.3],
      [-566.7, -494.8],
      [-564.0, -497.0],
      [-566.9, -505.5],
      [-586.1, -499.0],
      [-589.3, -508.5],
      [-591.9, -512.9],
      [-595.5, -511.7],
      [-587.6, -488.0],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-607.1, -464.5],
      [-603.1, -466.0],
      [-606.1, -475.5],
      [-605.6, -479.7],
      [-602.7, -481.8],
      [-592.4, -485.6],
      [-589.8, -487.9],
      [-592.9, -496.3],
      [-611.9, -489.3],
      [-615.4, -498.7],
      [-618.2, -503.0],
      [-621.7, -501.7],
      [-613.1, -478.2],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-631.9, -455.4],
      [-627.9, -456.9],
      [-630.6, -465.6],
      [-630.1, -469.8],
      [-627.2, -471.9],
      [-616.9, -475.7],
      [-614.3, -478.0],
      [-617.4, -486.4],
      [-636.4, -479.4],
      [-639.9, -488.8],
      [-642.7, -493.1],
      [-646.2, -491.8],
      [-637.6, -468.3],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-655.8, -446.7],
      [-651.9, -448.1],
      [-654.6, -456.1],
      [-654.2, -460.4],
      [-651.3, -462.6],
      [-641.1, -466.7],
      [-638.6, -469.0],
      [-641.9, -477.3],
      [-660.8, -469.8],
      [-664.5, -479.1],
      [-667.3, -483.3],
      [-670.9, -481.9],
      [-661.6, -458.7],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-680.3, -437.7],
      [-676.3, -439.2],
      [-678.8, -446.7],
      [-678.5, -451.0],
      [-675.6, -453.2],
      [-665.4, -457.3],
      [-662.9, -459.6],
      [-666.2, -467.9],
      [-685.1, -460.4],
      [-688.8, -469.7],
      [-691.7, -473.9],
      [-695.2, -472.5],
      [-685.9, -449.3],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-706.8, -428.0],
      [-702.9, -429.4],
      [-704.8, -435.5],
      [-704.4, -439.8],
      [-701.5, -442.0],
      [-691.3, -446.1],
      [-688.8, -448.4],
      [-692.1, -456.7],
      [-711.0, -449.2],
      [-714.7, -458.5],
      [-717.5, -462.7],
      [-721.1, -461.3],
      [-711.8, -438.1],
    ],
  },
  // Madden Park, over the road from Charles Fort: rough grass round the
  // football club's car park, bramble on the bank below the pitch, the car
  // park itself with no bays painted on it, and the gravel at the corner.
  {
    kind: "meadow",
    ring: [
      [1759, 924],
      [1772, 911],
      [1820, 868],
      [1812, 851],
      [1867, 810],
      [1906, 857],
      [1884, 875],
      [1865, 898],
      [1865, 909],
      [1873, 922],
      [1850, 940],
      [1818, 957],
      [1787, 941],
    ],
  },
  {
    kind: "scrub",
    ring: [
      [1773, 911],
      [1788, 900],
      [1800, 906],
      [1808, 914],
      [1804, 923],
      [1788, 930],
      [1777, 922],
    ],
  },
  {
    kind: "scrub",
    ring: [
      [1888, 862],
      [1893, 867],
      [1872, 883],
      [1868, 893],
      [1863.5, 891],
      [1868, 877],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [1811.5, 850],
      [1833, 836.5],
      [1843.3, 850.5],
      [1850.6, 860.6],
      [1860.7, 878.5],
      [1860.1, 891],
      [1855.9, 902.7],
      [1848.5, 902.7],
      [1841.2, 906.2],
      [1819, 868],
    ],
  },
  {
    kind: "yard",
    ring: [
      [1678.1, 854.6],
      [1698.2, 837.7],
      [1717.1, 860.9],
      [1697.1, 882],
      [1679.2, 872.5],
    ],
  },
  // The apartments' own car park, below The Terrace.
  {
    kind: "parking",
    ring: [
      [1585, 737],
      [1596, 737],
      [1606, 762],
      [1593, 766],
    ],
  },
  // The thicket between Haven Hill and the fort road.
  {
    kind: "scrub",
    ring: [
      [1660, 742],
      [1700, 722],
      [1752, 696],
      [1772, 716],
      [1740, 748],
      [1700, 790],
      [1676, 822],
      [1660, 800],
    ],
  },
  {
    kind: "wood",
    ring: [
      [1650, 678],
      [1662, 690],
      [1652, 712],
      [1636, 704],
      [1640, 684],
    ],
  },
  // Eltin's Wood: the belts of trees it is named for.
  {
    kind: "wood",
    ring: [
      [-712, 491],
      [-694, 495],
      [-700, 530],
      [-704, 548],
      [-724, 545],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-706, 413],
      [-688, 409],
      [-690, 440],
      [-704, 452],
      [-712, 446],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-428, 468],
      [-406, 466],
      [-404, 518],
      [-372, 540],
      [-366, 562],
      [-392, 568],
      [-420, 536],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-566, 576],
      [-524, 578],
      [-519, 596],
      [-532, 638],
      [-556, 640],
      [-561, 600],
    ],
  },
);
// Upper Cork Street and Barrack Street: long gardens behind the houses, short
// ones in front, and trees on the bank down to New Road. From the air.
EXTRA_AREAS.push(
  // Between the Scilly Walk and the water, before Ardbrack.
  {
    kind: "scrub",
    ring: [
      [546, 94],
      [565, 85],
      [588, 77],
      [634, 62],
      [668, 57],
      [668, 70],
      [634, 78],
      [590, 96],
      [552, 112],
    ],
  },
  {
    kind: "garden",
    ring: [
      [-96.5, -184],
      [-75, -204],
      [-62, -206],
      [-47, -195],
      [-53, -184],
      [-66, -165],
      [-77, -148],
      [-96, -158],
      [-105, -169],
    ],
  },
  {
    kind: "garden",
    ring: [
      [-66, -204],
      [-58, -214],
      [-50, -224],
      [-42, -232],
      [-35, -241],
      [-20, -228],
      [-32, -216],
      [-31, -205],
      [-45, -197],
      [-55, -195],
    ],
  },
  {
    kind: "garden",
    ring: [
      [-4.6, -284],
      [20.6, -270],
      [24, -261],
      [-1.3, -240],
      [-17.9, -248],
      [-22, -260],
    ],
  },
  {
    kind: "garden",
    ring: [
      [-84, -204],
      [-88, -208.5],
      [-72, -228],
      [-46.5, -253.5],
      [-42, -249],
      [-52, -240],
      [-60, -231],
      [-67, -222],
      [-75, -211],
      [-80, -203],
    ],
  },
  {
    kind: "garden",
    ring: [
      [-38, -264],
      [-31, -271.5],
      [-17, -288.5],
      [-7, -299],
      [-2, -296],
      [-10, -285],
      [-22, -271],
      [-30, -262],
    ],
  },
  {
    kind: "garden",
    ring: [
      [-140, -204],
      [-124.7, -221],
      [-105, -228],
      [-109.5, -217],
      [-129, -195],
    ],
  },
  {
    kind: "garden",
    ring: [
      [-170, -260],
      [-135.5, -280],
      [-124.7, -269],
      [-133.4, -256],
      [-155, -249.5],
      [-168, -247],
    ],
  },
  {
    kind: "yard",
    ring: [
      [7.4, -310.5],
      [21.8, -301.7],
      [35, -288.5],
      [20.7, -275.3],
      [-0.2, -293],
    ],
  },
  {
    kind: "wood",
    ring: [
      [20.7, -275],
      [36, -285],
      [56, -298],
      [57, -289.6],
      [26, -263],
      [4, -239],
      [-0.2, -243],
      [24, -261],
    ],
  },
  {
    kind: "scrub",
    ring: [
      [-20, -231],
      [-14, -246],
      [0, -238],
      [1, -222],
      [0.5, -207],
      [-3, -209],
      [-6.5, -214.5],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-213.6, -254],
      [-190, -254],
      [-174.6, -221],
      [-155, -191],
      [-161.6, -178],
      [-183, -204],
      [-213.6, -217],
    ],
  },
);
// The path along the causeway by the marsh, and the place with the bench: what
// is seen is laid by src/world/marsh.ts, and grass would come up through it.
EXTRA_AREAS.push(
  {
    kind: "tarmac",
    ring: [
      [-1087.0, 704.9],
      [-1078.6, 711.6],
      [-1070.2, 718.5],
      [-1062.5, 726.0],
      [-1054.4, 732.7],
      [-1046.1, 739.5],
      [-1037.8, 746.3],
      [-1029.5, 753.1],
      [-1021.1, 759.9],
      [-1012.8, 766.6],
      [-1004.6, 773.4],
      [-996.2, 780.0],
      [-987.7, 786.6],
      [-979.3, 793.2],
      [-970.8, 799.8],
      [-962.4, 806.4],
      [-953.9, 813.0],
      [-945.5, 819.7],
      [-937.0, 826.3],
      [-928.6, 833.0],
      [-920.2, 839.6],
      [-911.8, 846.3],
      [-903.4, 852.9],
      [-895.0, 859.6],
      [-886.5, 866.3],
      [-884.8, 864.1],
      [-893.2, 857.4],
      [-901.6, 850.7],
      [-910.1, 844.1],
      [-918.5, 837.4],
      [-926.9, 830.8],
      [-935.3, 824.1],
      [-943.7, 817.5],
      [-952.2, 810.8],
      [-960.6, 804.2],
      [-969.1, 797.6],
      [-977.5, 791.0],
      [-986.0, 784.4],
      [-994.4, 777.8],
      [-1002.8, 771.2],
      [-1011.1, 764.5],
      [-1019.4, 757.7],
      [-1027.7, 750.9],
      [-1036.0, 744.1],
      [-1044.3, 737.3],
      [-1052.6, 730.5],
      [-1060.7, 724.0],
      [-1068.4, 716.5],
      [-1076.9, 709.4],
      [-1085.3, 702.7],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-1007.0, 768.2],
      [-1002.3, 762.4],
      [-994.7, 768.6],
      [-986.9, 774.7],
      [-991.5, 780.5],
      [-999.3, 774.4],
    ],
  },
);

// The worn ground in front of the farm gate at the top of Compass Hill.
EXTRA_AREAS.push({
  kind: "yard",
  ring: [
    [-170, 419],
    [-161.4, 431],
    [-165.2, 434],
    [-175, 433],
    [-176, 425],
  ],
});
// The ground round the two schools, off the satellite picture.
EXTRA_AREAS.push(
  // Scoil Naomh Eltin: the small yard, and the big one with a fence round it
  {
    kind: "tarmac",
    ring: [
      [-479.4, 79.5],
      [-453.4, 79.5],
      [-453.4, 97],
      [-479.4, 97],
    ],
  },
  // And the big one.
  {
    kind: "tarmac",
    ring: [
      [-451.8, 80.5],
      [-391.3, 83.3],
      [-392.4, 99.6],
      [-451.8, 98],
    ],
  },
  // The square of grass at the end of it.
  {
    kind: "grass",
    ring: [
      [-390.5, 83],
      [-367, 84],
      [-368, 102],
      [-391.6, 100.5],
    ],
  },
  // The Community School: the wide place behind its gate, where bins and deliveries go.
  {
    kind: "tarmac",
    ring: [
      [-499, 102.6],
      [-449.9, 104.7],
      [-447.7, 116.7],
      [-460, 120.8],
      [-488, 112],
      [-499, 107.8],
    ],
  },
  // Between its road and the new classrooms.
  {
    kind: "tarmac",
    ring: [
      [-447.7, 114.5],
      [-421, 126],
      [-382, 133],
      [-388, 142],
      [-450, 122.5],
    ],
  },
  // Between the long wings.
  {
    kind: "tarmac",
    ring: [
      [-471, 133],
      [-400, 152],
      [-404, 163],
      [-426, 157],
      [-428, 158.5],
      [-431, 151],
      [-466, 141],
    ],
  },
  // The cars in the crook of the road.
  {
    kind: "parking",
    ring: [
      [-426, 157.5],
      [-405.5, 163],
      [-409, 186],
      [-415, 184],
      [-413.5, 177.5],
      [-428, 172.5],
      [-425, 165],
    ],
  },
  // Round the foot of the old school.
  {
    kind: "tarmac",
    ring: [
      [-511.8, 174.9],
      [-481.3, 183.1],
      [-466, 177.1],
      [-461.7, 173.8],
      [-449.7, 178.2],
      [-450.8, 192.4],
      [-436.6, 193.4],
      [-429, 197.8],
      [-434.4, 206.5],
      [-439, 196.2],
      [-466, 189.6],
      [-502, 182.5],
      [-512.9, 179.3],
    ],
  },
  // The hard court beside the running track.
  {
    kind: "yard",
    ring: [
      [-502, 182.5],
      [-439, 196.2],
      [-445.6, 214],
      [-505, 201],
    ],
  },
  // The ground west of it, still bare from the building of the new block.
  {
    kind: "heath",
    ring: [
      [-557, 160],
      [-519.4, 169.5],
      [-512.9, 179.3],
      [-503, 183],
      [-506, 201],
      [-536.9, 196],
      [-553, 193.4],
    ],
  },
  // Bare ground by the bus stop.
  {
    kind: "heath",
    ring: [
      [-583, 163],
      [-566, 161],
      [-561, 176],
      [-575, 181],
    ],
  },
  // Where cars set down along the new block, and the paving behind.
  {
    kind: "tarmac",
    ring: [
      [-557.9, 114],
      [-552.4, 116.8],
      [-567.7, 137],
      [-571, 134],
    ],
  },
  // The paving in front of its door.
  {
    kind: "yard",
    ring: [
      [-550.5, 118.5],
      [-541, 99],
      [-545, 113],
      [-557, 150],
      [-568.5, 144],
      [-566.5, 138],
    ],
  },
  // Trees at the end of the primary school's grass.
  {
    kind: "wood",
    ring: [
      [-372, 99],
      [-364, 77],
      [-357, 77],
      [-359, 92],
      [-366, 110],
      [-376, 112],
    ],
  },
  // Roseabbey Park: the long lawn before the terrace, and parking along it.
  {
    kind: "grass",
    ring: [
      [-477, 22],
      [-373, 22],
      [-373, 37],
      [-477, 35],
    ],
  },
  // The parking.
  {
    kind: "tarmac",
    ring: [
      [-472, 36],
      [-380, 38.6],
      [-380, 42.5],
      [-472, 40],
    ],
  },
  // The house at the corner, and its gravel.
  {
    kind: "tarmac",
    ring: [
      [-492, -7],
      [-479, -7],
      [-478, 34],
      [-498, 34],
      [-501, 27],
    ],
  },
  // What is left of the thicket beside it.
  {
    kind: "scrub",
    ring: [
      [-496, -6],
      [-507, 24],
      [-509, 34],
      [-503, 33],
      [-494, 4],
    ],
  },
);
// Kinsale GAA's new grounds: the site as it was given planning permission
// (22/5388), the pitches, the car park with its way in, and the trees along
// the stream. What stands on them is in world/gaaGrounds.ts.
const gaaPlot = ([x, z], [rx, rz], u0, u1, v0, v1) =>
  [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ].map(([u, v]) => [x + rx * u - rz * v, z + rz * u + rx * v]);
const GAA_RUN = [0.9397, -0.342];
EXTRA_AREAS.push(
  {
    kind: "grass",
    ring: [
      [-1396, -606],
      [-1217, -660],
      [-1091, -684],
      [-976, -654],
      [-945, -631],
      [-917, -550],
      [-964, -526],
      [-1076, -475],
      [-1111, -468],
      [-1191, -427],
      [-1294, -382],
      [-1340, -471],
      [-1369, -530],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-1398, -606],
      [-1330, -628],
      [-1217, -663],
      [-1150, -678],
      [-1080, -690],
      [-1150, -688],
      [-1240, -665],
      [-1330, -636],
      [-1400, -613],
    ],
  },
  {kind: "pitch", ring: gaaPlot([-1018.2, -565.3], GAA_RUN, -70, 70, -44, 44)},
  {
    kind: "pitch",
    ring: gaaPlot([-1137, -534], [0.342, 0.9397], -70, 70, -44, 44),
  },
  {kind: "pitch", ring: gaaPlot([-1290, -556], GAA_RUN, -67, 67, -41, 41)},
  {kind: "pitch", ring: gaaPlot([-1250, -465], GAA_RUN, -67, 67, -41, 41)},
  {
    kind: "pitch",
    ring: gaaPlot([-1182.3, -625.3], [0.921, -0.39], -47, 47, -18, 18),
  },
  {kind: "yard", ring: gaaPlot([-1041.9, -621.6], GAA_RUN, -56, 27, -13, 13)},
  {
    kind: "playground",
    ring: gaaPlot([-1041.9, -621.6], GAA_RUN, 30, 46, -6, 6),
  },
  {
    kind: "parking",
    ring: gaaPlot([-1041.9, -621.6], GAA_RUN, -50, 26, -35, -17),
  },
  {
    kind: "tarmac",
    ring: [
      [-1056, -684],
      [-1046, -686],
      [-1052, -655],
      [-1060, -652],
    ],
  },
);
// Four Winds. The bank below it is all trees, down to the backs of Pearse
// Street and the Glen, with a strip of grass along the kerb.
EXTRA_AREAS.push({
  kind: "wood",
  ring: [
    [46.7, -157.7],
    [59, -153],
    [54, -143],
    [41.4, -138.8],
    [36.2, -126.2],
    [35.1, -107.2],
    [40.4, -92.5],
    [55.1, -84],
    [72, -71.4],
    [97.2, -60.9],
    [97.2, -50],
    [76, -42],
    [46.7, -44],
    [25.6, -55],
    [-1, -68],
    [-12, -90],
    [-3.8, -103],
    [10.9, -111.4],
    [17.2, -126.2],
    [29.8, -143],
  ],
});
// And the gardens between the two rows of houses, lawn from one back wall to
// the other.
EXTRA_AREAS.push({
  kind: "garden",
  ring: [
    [77, -133.5],
    [121, -112.5],
    [121, -92],
    [110, -82],
    [103, -82.5],
    [106.5, -91],
    [64, -112],
    [61, -111],
    [72, -134],
  ],
});
// The low stone walls in front of the gardens, with gaps for the drives, and
// the hedge along the backs of the terraces.
EXTRA_LINES_LATER.push(
  {
    kind: "wall",
    pts: [
      [89.4, -143.5],
      [93.4, -141.5],
    ],
  },
  {
    kind: "wall",
    pts: [
      [96.6, -139.9],
      [100.6, -137.9],
    ],
  },
  {
    kind: "wall",
    pts: [
      [103.7, -136.4],
      [108.2, -134.1],
    ],
  },
  {
    kind: "wall",
    pts: [
      [124.5, -140.0],
      [127.3, -144.2],
    ],
  },
  {
    kind: "wall",
    pts: [
      [129.3, -147.0],
      [132.4, -151.6],
    ],
  },
  {
    kind: "wall",
    pts: [
      [134.4, -154.5],
      [139.8, -162.3],
    ],
  },
  {
    kind: "wall",
    pts: [
      [119.2, -149.7],
      [122.6, -154.6],
    ],
  },
  {
    kind: "wall",
    pts: [
      [124.6, -157.5],
      [127.7, -162.1],
    ],
  },
  {
    kind: "wall",
    pts: [
      [129.7, -165.0],
      [132.8, -169.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [64.1, -113.6],
      [73.4, -133.2],
    ],
  },
);
EXTRA_LINES_LATER.push({
  kind: "fence",
  pts: [
    [-919, -549],
    [-964, -527],
    [-1076, -476],
    [-1111, -469],
    [-1191, -428],
  ],
});
// The Friary: tarmac all round the front of the church, and where the cars go
// beside it.
EXTRA_AREAS.push({
  kind: "tarmac",
  ring: [
    [-214, -280],
    [-205, -272],
    [-190, -272],
    [-176, -278.5],
    [-170, -277.6],
    [-163, -273],
    [-165, -266],
    [-180, -261],
    [-196, -254.5],
    [-212, -252],
  ],
});
// The top of the town: what is on the hill between Winter's Hill, the Mall and
// the wood, off the satellite picture and Street View, October 2025.
EXTRA_AREAS.push(
  // Rough grass left standing round the barn, along the drive, and in rings in
  // the mown field.
  {
    kind: "heath",
    ring: [
      [-160, 390],
      [-124, 368],
      [-112, 394],
      [-90, 446],
      [-82, 470],
      [-74, 520],
      [-80, 566],
      [-90, 530],
      [-100, 514],
      [-120, 492],
      [-122, 452],
      [-130, 433],
      [-150, 436],
      [-158, 426],
    ],
  },
  {
    kind: "heath",
    ring: [
      [-74, 565],
      [-40, 562],
      [-16, 600],
      [36, 612],
      [66, 626],
      [60, 634],
      [0, 624],
      [-26, 608],
      [-58, 596],
      [-72, 584],
    ],
  },
  {
    kind: "heath",
    ring: [
      [-169.0, 492.0],
      [-170.0, 496.3],
      [-174.1, 497.7],
      [-178.2, 496.6],
      [-180.8, 494.2],
      [-180.0, 489.8],
      [-178.3, 487.2],
      [-174.0, 486.5],
      [-170.6, 487.7],
    ],
  },
  {
    kind: "heath",
    ring: [
      [-132.5, 510.0],
      [-133.4, 514.0],
      [-137.2, 515.3],
      [-140.9, 514.2],
      [-143.3, 512.0],
      [-142.6, 507.9],
      [-141.1, 505.6],
      [-137.1, 505.0],
      [-134.0, 506.1],
    ],
  },
  {
    kind: "heath",
    ring: [
      [-164.0, 529.0],
      [-165.4, 535.1],
      [-171.2, 537.1],
      [-177.0, 535.5],
      [-180.7, 532.1],
      [-179.6, 525.8],
      [-177.2, 522.3],
      [-171.1, 521.3],
      [-166.3, 523.0],
    ],
  },
  {
    kind: "heath",
    ring: [
      [-192.0, 545.0],
      [-193.2, 550.0],
      [-197.9, 551.7],
      [-202.7, 550.4],
      [-205.8, 547.5],
      [-204.9, 542.4],
      [-202.9, 539.4],
      [-197.8, 538.6],
      [-193.9, 540.0],
    ],
  },
  {
    kind: "heath",
    ring: [
      [-131.5, 543.0],
      [-132.5, 547.3],
      [-136.6, 548.7],
      [-140.7, 547.6],
      [-143.3, 545.2],
      [-142.5, 540.8],
      [-140.8, 538.2],
      [-136.5, 537.5],
      [-133.1, 538.7],
    ],
  },
  {
    kind: "heath",
    ring: [
      [-156.5, 564.0],
      [-157.6, 568.7],
      [-162.0, 570.2],
      [-166.5, 569.0],
      [-169.3, 566.4],
      [-168.5, 561.6],
      [-166.6, 558.8],
      [-161.9, 558.1],
      [-158.3, 559.4],
    ],
  },
  // The convent: its grounds, the court in front, the round one behind, and
  // the belt of trees down the west side.
  {
    kind: "garden",
    ring: [
      [-118, 367],
      [-83, 430],
      [-67, 423],
      [-63, 432],
      [-30, 416],
      [-46, 346],
      [-63, 346],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-84, 350],
      [-78, 348],
      [-58, 352],
      [-55, 368],
      [-62, 374],
      [-73, 379],
      [-81, 384],
      [-87, 373],
      [-92, 366],
    ],
  },
  {
    kind: "yard",
    ring: [
      [-45.5, 402.0],
      [-46.2, 405.3],
      [-48.3, 407.9],
      [-51.3, 409.3],
      [-54.7, 409.3],
      [-57.7, 407.9],
      [-59.8, 405.3],
      [-60.5, 402.0],
      [-59.8, 398.7],
      [-57.7, 396.1],
      [-54.7, 394.7],
      [-51.3, 394.7],
      [-48.3, 396.1],
      [-46.2, 398.7],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-124, 364],
      [-116, 362],
      [-88, 420],
      [-82, 440],
      [-90, 445],
      [-112, 392],
    ],
  },
  // Behind it: allotments, and a field gone to nettles and brambles.
  {
    kind: "garden",
    ring: [
      [-64, 455],
      [-46, 455],
      [-44, 492],
      [-62, 494],
    ],
  },
  {
    kind: "scrub",
    ring: [
      [-44, 440],
      [-28, 424],
      [-12, 455],
      [0, 490],
      [-5, 520],
      [-28, 536],
      [-44, 530],
      [-42, 492],
    ],
  },
  // The gardens behind the Mall, and round Compass Hill House.
  {
    kind: "garden",
    ring: [
      [-28, 396],
      [-10, 378],
      [8, 372],
      [24, 362],
      [34, 384],
      [46, 402],
      [60, 412],
      [76, 434],
      [92, 466],
      [84, 476],
      [58, 478],
      [44, 482],
      [20, 490],
      [2, 488],
      [-12, 452],
      [-26, 424],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [60, 436],
      [75, 433],
      [81, 451],
      [74, 455],
      [68, 452],
      [61, 449],
    ],
  },
  // Trees and brambles on the slopes, where there was bare rock: under the
  // bowling green, and from Rampart Lane up to Convent Garden.
  {
    kind: "scrub",
    ring: [
      [84, 322],
      [90, 312],
      [104, 320],
      [112, 345],
      [122, 365],
      [130, 385],
      [132, 404],
      [126, 414],
      [120, 402],
      [114, 386],
      [104, 366],
      [95, 346],
      [92, 334],
    ],
  },
  {
    kind: "wood",
    ring: [
      [-18, 238],
      [-6, 236],
      [6, 243],
      [16, 262],
      [24, 288],
      [16, 300],
      [2, 306],
      [-2, 292],
      [-8, 275],
      [-13, 255],
    ],
  },
  // Convent Garden: lawns, the car park, and Orchard Walk down through it.
  {
    kind: "garden",
    ring: [
      [-96, 231],
      [-72, 214],
      [-47, 231],
      [-23, 260],
      [-11, 293],
      [-9, 317],
      [-45, 330],
      [-59, 288],
      [-73, 293],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-95, 222],
      [-74, 215],
      [-70, 232],
      [-88, 238],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [-74.9, 226.8],
      [-63.9, 267.8],
      [-56.8, 288.5],
      [-48.9, 308.8],
      [-45.0, 331.5],
      [-39.0, 330.5],
      [-43.1, 307.2],
      [-51.2, 286.5],
      [-58.1, 266.2],
      [-69.1, 225.2],
    ],
  },
);
EXTRA_LINES_LATER.push(
  {
    kind: "hedge",
    pts: [
      [-70, 462],
      [-70, 500],
      [-67, 540],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-46, 346],
      [-33, 398],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-29, 424],
      [-8, 416],
    ],
  },
  {
    kind: "wall",
    pts: [
      [0, 398],
      [2, 430],
      [12, 456],
    ],
  },
);
// Compass Hill, off the satellite picture: two fields of stubble on the south
// side, pasture over the rest, and the yard of the house in the middle.
EXTRA_AREAS.push(
  {
    kind: "meadow",
    ring: [
      [-227, 592],
      [-90, 574],
      [-69, 655],
      [-61, 673],
      [28, 772],
      [-76, 788],
      [-69, 873],
      [-139, 901],
      [-145, 797],
      [-161, 745],
      [-278, 765],
      [-267, 675],
    ],
  },
  {
    kind: "stubble",
    ring: [
      [-433, 866],
      [-284, 776],
      [-159, 747],
      [-135, 899],
      [-181, 921],
      [-166, 964],
      [-206, 993],
      [-285, 985],
      [-372, 996],
      [-473, 1040],
      [-476, 946],
      [-433, 921],
    ],
  },
  {
    kind: "yard",
    ring: [
      [80, 659],
      [93, 653],
      [110, 651],
      [121, 674],
      [116, 685],
      [90, 695],
      [80, 674],
    ],
  },
  {
    kind: "yard",
    ring: Array.from({length: 14}, (_, k) => [
      125 + Math.cos((k / 14) * Math.PI * 2) * 5,
      674 + Math.sin((k / 14) * Math.PI * 2) * 5,
    ]),
  },
  {
    kind: "scrub",
    ring: [
      [87, 710],
      [129, 696],
      [131, 709],
      [90, 720],
    ],
  },
);
// Scilly: the grass by the brick house and Raffeen, from the air. The lawns by
// the dock are SCILLY.lawns, in src/config.ts.
EXTRA_AREAS.push(
  {
    kind: "garden",
    ring: [
      [248.5, 205],
      [256, 202],
      [264, 214],
      [258, 221],
    ],
  },
  {
    kind: "garden",
    ring: [
      [273, 210],
      [287, 209],
      [288, 219],
      [274, 220],
    ],
  },
);
// Pier Road, along the front of the Town Car Park: a coach bay and a wide
// footpath of setts, which the map has as nothing at all, so that it was
// grass. Paved here so that none grows up through it; the setts themselves
// are laid in src/world/townPark.ts. From Street View and from the air.
EXTRA_AREAS.push({
  kind: "yard",
  ring: [
    [69.4, 118.5],
    [81.3, 130.1],
    [106.8, 155.1],
    [120.4, 170.8],
    [108.7, 171.5],
    [100.0, 161.4],
    [74.8, 136.8],
    [62.9, 125.1],
  ],
});
// Across from Actons: the quay from the slip to the mast, which has no grass on
// it anywhere. Tarmac by the slip, and setts past that (src/world/pierRoad.ts).
EXTRA_AREAS.push(
  {
    kind: "tarmac",
    ring: [
      [156.9, 212.5],
      [167.5, 231.8],
      [176, 227.1],
      [170.6, 217.4],
      [158.4, 211.7],
    ],
  },
  {
    kind: "yard",
    ring: [
      [167.5, 231.8],
      [177.9, 251.1],
      [183, 248.4],
      [187.9, 236.6],
      [177.8, 226.2],
    ],
  },
);
// Farm Lane: the yard of the mill, from its gates to the sheds; the one in the
// middle of the old farm; and the ground in front of the first unit down the
// lane to the business park.
EXTRA_AREAS.push(
  {
    kind: "tarmac",
    ring: [
      [742, -634],
      [752, -628],
      [752, -612],
      [735, -599],
      [720, -585],
      [700, -560],
      [686, -540],
      [664, -573],
      [684, -599],
      [717, -621],
      [694, -659],
      [724, -644],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [534, -781],
      [543, -771],
      [549, -768],
      [558, -758],
      [566, -765],
      [553, -779],
      [543, -773],
      [538, -777],
      [546, -784],
      [541, -790],
      [534, -797],
      [526, -788],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [463, -628],
      [476, -634],
      [496, -622],
      [492, -613],
      [484, -608],
      [474, -616],
    ],
  },
);
// The yard of Summercove National School, all on one level.
EXTRA_AREAS.push({
  kind: "tarmac",
  ring: [
    [1337, 286],
    [1351.5, 275],
    [1366, 264.5],
    [1379, 265],
    [1391.5, 270.5],
    [1389.5, 280.5],
    [1384.5, 287.5],
    [1379.5, 291],
    [1374, 291],
    [1357, 295],
    [1351, 296],
    [1341, 289.5],
  ],
});
EXTRA_AREAS.push(
  // Watersland: lawns round the houses, their drives, and what is still bare.
  {
    kind: "grass",
    ring: [
      [398.8, -346],
      [405.8, -331],
      [412.3, -318],
      [428.9, -294],
      [437.9, -293],
      [452.9, -303],
      [474.9, -314],
      [493, -322],
      [509, -330],
      [488, -388],
      [477, -387],
      [448.9, -375],
      [421.8, -361],
      [401.8, -350],
    ],
  },
  {
    kind: "construction",
    ring: [
      [430.9, -292],
      [446.9, -268],
      [463.9, -262],
      [491, -268],
      [506, -292],
      [508, -326],
      [493, -321],
      [473.9, -312],
      [452.9, -301.5],
      [438.9, -292.5],
    ],
  },
  {
    kind: "yard",
    ring: [
      [471.4, -368.5],
      [483, -373.5],
      [500, -324],
      [492, -321],
      [479, -345],
    ],
  },
  // The top of Barrack Hill: the yard round the dark shed, and the wide
  // tarmac where the trains came in.
  {
    kind: "yard",
    ring: [
      [440.4, -442],
      [449.9, -446.5],
      [464.4, -409],
      [450.4, -401.5],
      [443.9, -415],
      [438.9, -430],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [449.9, -446.8],
      [464.8, -457.4],
      [483.6, -413.6],
      [479, -400],
      [468.9, -399],
      [464.1, -412],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [477.5, -407],
      [480.2, -402.4],
      [499, -409],
      [494.5, -420],
      [488.5, -416.5],
    ],
  },
  {
    kind: "yard",
    ring: [
      [425.9, -519],
      [442.4, -528],
      [453.4, -534],
      [462.9, -515],
      [466.9, -480],
      [460.9, -460],
      [453.9, -452],
      [446.9, -456],
      [449.9, -472],
    ],
  },
  {
    kind: "yard",
    ring: [
      [398.8, -541],
      [428.9, -553],
      [440.9, -527],
      [425.9, -519],
      [420.3, -504],
      [404.8, -509],
    ],
  },
  // The commercial park is tarmac from one side to the other.
  {
    kind: "tarmac",
    ring: [
      [461.9, -515],
      [486, -528],
      [501, -505.5],
      [522.4, -461.4],
      [539.2, -425.4],
      [533.5, -416.5],
      [513, -411.5],
      [506, -416],
    ],
  },
  // St Multose's: the yard and its court, the path in and the hall's car park.
  {
    kind: "tarmac",
    ring: [
      [557.6, -486.5],
      [572.6, -492.5],
      [590.2, -466],
      [591.2, -444],
      [584.2, -437],
      [575.1, -440],
      [567.6, -456],
      [571.1, -464],
      [566.1, -479],
    ],
  },
  {
    kind: "tarmac",
    ring: [
      [512.8, -497.5],
      [536.7, -509.5],
      [544.6, -495],
      [533.1, -487.5],
      [520, -484],
    ],
  },
);
for (const extra of EXTRA_AREAS) {
  areas.add(extra.ring, {kind: AREA_KINDS.indexOf(extra.kind)});
}

// The streets, gathered first: a building's front is the wall facing one.
const streets = [];
for (const way of ways.values()) {
  if (way.tags && STREETS.has(way.tags.highway)) {
    streets.push({name: way.tags.name ?? "", pts: pointsOf(way)});
  }
}
// What was seen of each building from the street (tools/survey/*.json), by the
// map's own number for it.
const seen = new Map();
const surveyDir = new URL("./survey/", import.meta.url);
for (const name of existsSync(surveyDir) ? readdirSync(surveyDir).sort() : []) {
  if (!name.endsWith(".json")) {
    continue;
  }
  let records;
  try {
    records = JSON.parse(readFileSync(new URL(name, surveyDir), "utf8"));
  } catch {
    // Half-written by whoever is filling it in: next time.
    console.warn(`survey     ${name} does not parse yet, left out`);
    continue;
  }
  for (const r of records) {
    if (r && r.seen) {
      seen.set(r.id, r);
    }
  }
}

/** The wall that looks the way given, by the compass. For a house too far back
 *  for frontOf(), or with its back to the nearest street. */
function wallFacing(pts, degrees) {
  const r = ring(pts);
  const [x, z] = [0, 1].map(i => r.reduce((s, p) => s + p[i], 0) / r.length);
  const a = (degrees * Math.PI) / 180;
  let best = null;
  r.forEach((p, k) => {
    const q = r[(k + 1) % r.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 2.5) {
      return;
    }
    const [mx, mz] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let [nx, nz] = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
    if (nx * (mx - x) + nz * (mz - z) < 0) {
      [nx, nz] = [-nx, -nz];
    }
    // Of walls that look the same way, the longer.
    const good = nx * Math.sin(a) - nz * Math.cos(a) + len / 200;
    if (!best || good > best.good) {
      best = {good, mx, mz};
    }
  });
  return best;
}

/** For each building, in order: the middle of its front wall, or 0. */
const fronts = [];
/** For each building, in order: the map's own number for it. */
/**
 * Outlines the map draws as one building that are really two of different
 * heights: each part as a list of the outline's own corners, in order. The
 * first part keeps the building's number; the rest take it times ten, plus
 * one, two and so on, which is what tools/survey records them under. A
 * corner may also be a spot part of the way from one corner to another, as
 * both and how far, or a spot of its own, as metres east and south.
 */
const PAIR = [
  [0, [0, 5, 0.5], [7, 6, 0.5], 7],
  [[0, 5, 0.5], 5, 6, [7, 6, 0.5]],
  [1, 2, 3, 4],
];
const SPLITS = {
  // Hamlets on the Glen: drawn as one with everything behind it. These are the
  // painted cottages up its yard, and the back buildings beyond them. The
  // black shed on the street is gone into, so it has no outline here: all of
  // it is in src/world/hamlets.ts.
  882981243: [
    [
      [-27.24, -99.98],
      [-14.66, -93.18],
      [-11.57, -98.9],
      [-24.15, -105.7],
    ],
    [4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  ],
  // The top of Cork Street: the blue house and the green one.
  760489688: [
    [0, 1, 2, [-57.2, -256], [-65.7, -264.2]],
    [[-57.2, -256], 3, 4, [-65.7, -264.2]],
  ],
  // Summercove National School: the old schoolhouse on its own. The low part
  // with the flat roof beside it is in LATER_BUILDINGS.
  705075810: [[3, 4, 5, 6]],
  // At the top of Featherbed Lane, stepped back twice on the lane side: under
  // one roof, that hung out over the lane. This is the deep end of it, and
  // the rest is in LATER_BUILDINGS, so no other house changes its number.
  824694763: [[0, 1, [340, -85.2], 7]],
  // In the terrace over the Eastern Road, two with a room built on behind:
  // the roof goes over the house alone, in a line with the rest of the row.
  886705439: [[0, 1, 2, 3]],
  886705437: [[0, 3, 4, 5]],
  // The convent on Winter's Hill: two long ranges end to end with a bit out to
  // the court, and a third beside them, joined across.
  780032233: [
    [14, [-90.9, 396.2], [-79.7, 391], 19],
    [[-97.6, 378.8], 16, 17, 18],
    [[-90, 397], 9, [-68.8, 414.4], [-79.2, 392]],
    [0, 1, 2, 3],
    [[-80.7, 388.9], 21, 4, 5],
  ],
  // Compass Hill House: three old floors hung with slate, and the new white
  // part with flat roofs behind and beside it.
  878009285: [
    [[59.9, 461.2], 7, 6, [64.4, 471.4]],
    [0, 1, 2, [54.8, 452.6]],
    [[55, 452.5], 11, 10, 9, 8, [59.9, 461.2]],
  ],
  // Blacks Distillery: the long shed, stopping where its canopy starts, the
  // glass lounge on the river side and the Lagoon Bar.
  554360951: [
    [
      [-1151.3, 626.8],
      [-1108.3, 662.8],
      [-1097.7, 650.3],
      [-1140.8, 614.3],
    ],
    [
      [-1154.9, 632.0],
      [-1134.9, 648.7],
      [-1130.9, 643.9],
      [-1150.8, 627.2],
    ],
    [
      [-1118.4, 662.5],
      [-1112.0, 667.8],
      [-1108.0, 663.0],
      [-1114.4, 657.7],
    ],
  ],
  // The house where Saint John's Hill leaves Lower O'Connell Street: two
  // floors on the street, and behind them one floor on the hill, higher up.
  879948481: [
    [0, 1, [166.5, 445], [154.2, 426.8]],
    [[154.2, 426.8], [166.5, 445], 2, 3, 4, 5, 6],
  ],
  // Abbey Lane, north of the town: two long slated ranges side by side, a
  // lower one across between them that runs in under both their roofs, and a
  // bay with eight sides at the corner nearest the lane.
  753861588: [
    [0, 1, 2, 15],
    [12, 5, 6, 7],
    [
      [-714.7, -2554.7],
      [-705.7, -2557.5],
      [-702.4, -2547.2],
      [-711.4, -2544.4],
    ],
    [
      [-715.9, -2542.4],
      [-716.3, -2540],
      [-717.9, -2538.2],
      [-720.2, -2538],
      [-722, -2539.7],
      [-722.3, -2542.1],
      [-720.9, -2544.1],
      [-718, -2544.6],
    ],
  ],
  // Cork Street, below the road: pairs of houses, each half its own colours,
  // with one flat-roofed porch across the middle of both.
  830300180: PAIR,
  830300181: PAIR,
  830300183: PAIR,
  830300184: PAIR,
  830300182: [
    [0, [-63.05, -226.7], [5, 4, 0.5], 5],
    [[-63.05, -226.7], [-60.1, -230.8], 4, [5, 4, 0.5]],
    [1, 2, 3, [-60.1, -230.8]],
  ],
  // Kinsale Community School: the old school, and the long three-storey
  // classroom block of 2018 along its west side.
  // The Trident Hotel, round three sides of its car park: the wing on the
  // water, the long wing behind, and the old stone warehouse.
  109001505: [
    [0, 1, 2, 3, 4, 5, 6, 15, 16, 17],
    [6, 7, 14, 15],
    [7, 8, 9, 10, 11, 12, 13, 14],
  ],
  // Actons Hotel: a row of houses joined into one, white and slate-hung by
  // turns. From the north end.
  879449592: [
    [4, 5, 6, 7, 8, 9],
    [9, 10, 19.53, 20, 0, 1, 2, 3, 4],
    [10, 11, 12, 12.4, 19.118, 19.53],
    [12.4, 12.75, 17.825, 18, 19, 19.118],
    [12.75, 13, 14, 17.547, 17.825],
    [14, 15, 16, 17, 17.547],
  ],
  // The stone house on Pier Road: a wing at each end, and between them a tower
  // of dark boards, a floor taller and three metres further back.
  878610703: [
    [0, [0, 1, 0.353], 4, 5],
    [[206.6, 343.2], [208.7, 347.4], [2, 3, 0.543], 3],
    [[0, 1, 0.624], 1, 2, [2, 3, 0.543]],
  ],
  // Dun Carrig, the new apartments behind the Trident: a stone gable at each
  // end and white between them.
  1582185330: [
    [0, 1, 1.3, 3.7],
    [1.3, 1.7, 3.3, 3.7],
    [1.7, 2, 3, 3.3],
  ],
  // The Granary on the Glen; the rusty shed by the back door of The White
  // House; the stone range along Chairman's Lane; and what is between them.
  885218657: [
    [0, 1, 2, [-27.6, -147.8], [-49.5, -111.2]],
    [6, [-48, -118.5], [-52.1, -110.9], 7],
    [5, [-62.3, -126.8], [-55, -121.2], [-32.7, -150.5]],
    [
      [-28.7, -146],
      [-32.7, -150.5],
      [-55, -121.2],
      [-46.5, -117.8],
    ],
  ],
  // Two sheds end to end across the top of the yard south of the Mill Wheel.
  752939382: [
    [1, 2, 3, 3.62, 0],
    [3.62, 4, 5, 0],
  ],
  // The stables at Ringrone, and the lower range built on to their end.
  724878710: [
    [0, 1, 1.56, 4, 5],
    [1.56, 2, 3, 4],
  ],
  // The Community School's classrooms along its road: a long wing, and a
  // short one behind it. The rest of the outline is where the cars go.
  517451374: [
    [
      [-470.5, 133.5],
      [-468.5, 123],
      [-398.3, 145.5],
      [-401, 153.5],
    ],
    [
      [-464, 141.5],
      [-462, 136],
      [-429, 145.5],
      [-431, 151.5],
    ],
  ],
  517451371: [
    // The old school, wing by wing, each under its own roof...
    [20, 21, 22, 23, 24, 25, 26, 0],
    // ...the three-storey block...
    [26, 27, 28, 29, 30, 31, 32, 0],
    // ...and the rest of the old school.
    [0, 1, 2, 3, 17, 18, 19, 20],
    [3, 4, 5, 6, 14, 15, 16, 17],
    [6, 7, 8, 9, 10, 11, 12, 13, 14],
  ],
  // Ballinacubby Estate: terraces and pairs, each house its own colour. Only the
  // first is here, and the others in LATER_BUILDINGS.
  877898548: [[0, 0.3333, 2.6667, 3]],
  877898549: [[0, 0.25, 2.75, 3]],
  877962300: [[0, 0.5, 2.5, 3]],
  877962302: [[0, 0.5, 2.5, 3]],
  877962303: [[0, 0.5, 2.5, 3]],
};
/** Terraces drawn as one plain oblong, and how many houses are in each. Cut
 *  across, they are numbered as the parts of a split are. */
const ROWS = {
  // The Terrace, above Summercove.
  705393845: 7,
  // Narrow roughcast houses, each a different pale shade.
  877893422: 7,
  // Stone-faced, one step up from the lane.
  760489682: 5,
};

/** An oblong cut across its length into `n`. */
function row(pts, n) {
  const q = pts.slice(0, 4);
  const long =
    Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) >
    Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]);
  const [a, b, c, d] = long ? q : [q[1], q[2], q[3], q[0]];
  const between = (p, r, f) => [
    p[0] + (r[0] - p[0]) * f,
    p[1] + (r[1] - p[1]) * f,
  ];
  return Array.from({length: n}, (_, k) => [
    between(a, b, k / n),
    between(a, b, (k + 1) / n),
    between(d, c, (k + 1) / n),
    between(d, c, k / n),
  ]);
}
const buildingIds = [];

/** Wings built on behind the houses of upper Cork Street, which the map has
 *  as plain oblongs: how far along the back wall the middle of each is, how
 *  wide and how deep it is, metres. Seen from the air. */
const RETURNS = {
  879449573: [0.5, 4, 6],
  879449574: [0.3, 4.5, 8],
  879449575: [0.5, 3.6, 6],
  877912674: [0.3, 4, 6],
  877912673: [0.65, 4.2, 7],
  879449570: [0.3, 4, 6],
  879449569: [0.6, 4, 7],
  877912670: [0.35, 3.8, 5],
  877912668: [0.6, 3.6, 5],
  877912667: [0.4, 3.8, 6],
};

/** The wing itself: out from whichever wall is furthest from the street. */
function returnOf(pts, [at, wide, deep]) {
  const r = ring(pts);
  const front = frontOf(pts, streets);
  if (!front) {
    return null;
  }
  let best = null;
  r.forEach((a, k) => {
    const b = r[(k + 1) % r.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mx = (a[0] + b[0]) / 2 - front.mx;
    const mz = (a[1] + b[1]) / 2 - front.mz;
    if (len >= wide && (!best || Math.hypot(mx, mz) > best.far)) {
      best = {a, b, len, mx, mz, far: Math.hypot(mx, mz)};
    }
  });
  if (!best) {
    return null;
  }
  const {a, b, len} = best;
  const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  let v = [-u[1], u[0]];
  if (v[0] * best.mx + v[1] * best.mz < 0) {
    v = [-v[0], -v[1]];
  }
  const spot = (s, o) => [
    a[0] + u[0] * s + v[0] * o,
    a[1] + u[1] * s + v[1] * o,
  ];
  const mid = Math.min(len - wide / 2, Math.max(wide / 2, at * len));
  return [
    spot(mid - wide / 2, 0.02),
    spot(mid + wide / 2, 0.02),
    spot(mid + wide / 2, deep),
    spot(mid - wide / 2, deep),
  ];
}

function addBuilding(pts, t, id) {
  const r = ring(pts);
  if (r.length < 3 || !r.every(inside)) {
    return;
  }
  const {faces} = seen.get(id) ?? {};
  const front =
    faces === undefined ? frontOf(pts, streets) : wallFacing(pts, faces);
  fronts.push(
    front
      ? [Math.round(front.mx * 10) / 10, Math.round(front.mz * 10) / 10]
      : 0,
  );
  buildingIds.push(id);
  let kind = t.building;
  if (t.amenity === "place_of_worship") {
    kind = "church";
  }
  if (t.ruins === "yes" || t.historic === "ruins") {
    kind = "ruins";
  }
  kind = BUILDING_ALIAS[kind] ?? kind;
  let k = BUILDING_KINDS.indexOf(kind);
  if (k < 0) {
    k = BUILDING_KINDS.indexOf("yes");
  }
  const levels = Math.min(12, Math.round(Number(t["building:levels"]) || 0));
  buildings.add(r, {
    kind: k,
    levels,
    name: nameIndex(t.name),
    // The low bits of the map's own number for it: a seed for its colour that
    // survives the buildings around it being redrawn.
    id: id % 65521,
  });
}

// Buildings the map has not got, read off photographs: corners in metres,
// east and south of the middle of town.
const EXTRA_BUILDINGS = [
  // Watersland, off Barrack Hill: six houses in a row and four pairs, all up
  // since the map was made. See src/world/watersland.ts.
  {
    id: 9956001,
    tags: {building: "house"},
    ring: [
      [411.4, -335.4],
      [419.3, -338.8],
      [415, -348.9],
      [407.1, -345.5],
    ],
  },
  {
    id: 9956002,
    tags: {building: "house"},
    ring: [
      [421.5, -339.7],
      [429.5, -343.0],
      [425.1, -353.2],
      [417.2, -349.8],
    ],
  },
  {
    id: 9956003,
    tags: {building: "house"},
    ring: [
      [431.7, -344.0],
      [439.6, -347.3],
      [435.3, -357.4],
      [427.4, -354.1],
    ],
  },
  {
    id: 9956004,
    tags: {building: "house"},
    ring: [
      [441.7, -348.2],
      [449.7, -351.6],
      [445.4, -361.7],
      [437.4, -358.4],
    ],
  },
  {
    id: 9956005,
    tags: {building: "house"},
    ring: [
      [451.8, -352.5],
      [459.7, -355.9],
      [455.4, -366.0],
      [447.5, -362.6],
    ],
  },
  {
    id: 9956006,
    tags: {building: "house"},
    ring: [
      [461.9, -356.8],
      [469.8, -360.2],
      [465.5, -370.3],
      [457.6, -366.9],
    ],
  },
  {
    id: 9956007,
    tags: {building: "house"},
    ring: [
      [471.1, -369.3],
      [484.1, -374.8],
      [480.2, -384.0],
      [467.2, -378.5],
    ],
  },
  {
    id: 9956008,
    tags: {building: "house"},
    ring: [
      [483.7, -369.6],
      [489.2, -356.7],
      [498.8, -360.8],
      [493.4, -373.7],
    ],
  },
  {
    id: 9956009,
    tags: {building: "house"},
    ring: [
      [483.9, -355.4],
      [490.2, -340.7],
      [499.8, -344.8],
      [493.6, -359.5],
    ],
  },
  {
    id: 9956010,
    tags: {building: "house"},
    ring: [
      [491, -339.2],
      [497.3, -324.5],
      [506.9, -328.6],
      [500.7, -343.3],
    ],
  },
  // Convent Garden: the new houses down Orchard Walk.
  {
    id: 9953101,
    tags: {building: "house"},
    ring: [
      [-67.3, 226.5],
      [-42.9, 217.6],
      [-39.6, 226.7],
      [-64.0, 235.5],
    ],
  },
  {
    id: 9953102,
    tags: {building: "house"},
    ring: [
      [-62.6, 239.6],
      [-38.1, 230.7],
      [-34.9, 239.7],
      [-59.3, 248.6],
    ],
  },
  {
    id: 9953103,
    tags: {building: "house"},
    ring: [
      [-57.9, 252.6],
      [-33.4, 243.8],
      [-30.1, 252.8],
      [-54.6, 261.6],
    ],
  },
  {
    id: 9953104,
    tags: {building: "house"},
    ring: [
      [-53.1, 265.7],
      [-28.7, 256.8],
      [-25.4, 265.8],
      [-49.9, 274.7],
    ],
  },
  {
    id: 9953105,
    tags: {building: "house"},
    ring: [
      [-48.4, 278.7],
      [-24.0, 269.9],
      [-20.7, 278.9],
      [-45.1, 287.8],
    ],
  },
  {
    id: 9953106,
    tags: {building: "house"},
    ring: [
      [-43.7, 291.8],
      [-19.3, 282.9],
      [-16.0, 292.0],
      [-40.4, 300.8],
    ],
  },
  // Blacks Distillery: the store at the back of the yard.
  {
    id: 554360955,
    tags: {building: "warehouse"},
    ring: [
      [-1131.9, 592.2],
      [-1117.4, 604.4],
      [-1105.8, 590.6],
      [-1120.4, 578.4],
    ],
  },
  // Kinsale Community School: the new black-roofed classrooms by the
  // boundary with the primary school.
  {
    id: 9954001,
    tags: {building: "school"},
    ring: [
      [-448.3, 104.6],
      [-378, 109.2],
      [-382.4, 132],
      [-419.4, 128.2],
      [-421.6, 125.5],
      [-440, 118.9],
      [-446.7, 114.6],
    ],
  },
  // Roseabbey Park: the newer house at the corner.
  {
    id: 9954002,
    tags: {building: "house"},
    ring: [
      [-489.6, 2.5],
      [-481, 4.7],
      [-489, 28.9],
      [-498, 26.7],
    ],
  },
  // Scilly: the white villa on the inside of the Lower Road's bend.
  {
    id: 31215501,
    tags: {building: "house"},
    ring: [
      [315, 144],
      [327, 157.5],
      [314, 165.7],
      [305, 153.3],
    ],
  },
  // Actons Hotel: the single-storey range built out along the front of the
  // row, flush with the house at its north end.
  {
    id: 8794495929,
    tags: {building: "hotel"},
    ring: [
      [110, 268.7],
      [114.3, 266.2],
      [131.9, 297.1],
      [143.8, 317.9],
      [136.7, 322],
      [124.8, 301.2],
      [127.6, 299.6],
    ],
  },
  // Ballinacubby Estate: the blue house over its own car port.
  {
    id: 9951001,
    tags: {building: "house"},
    ring: [
      [-313, 139],
      [-302, 139],
      [-302, 148.4],
      [-313, 148.4],
    ],
  },
  // Ballinacubby: a sage house of two gables side by side.
  {
    id: 9951002,
    tags: {building: "house"},
    ring: [
      [-262, 250],
      [-255.5, 250],
      [-255.5, 264],
      [-262, 264],
    ],
  },
  // And its other gable, set back.
  {
    id: 9951003,
    tags: {building: "house"},
    ring: [
      [-255.5, 252],
      [-248, 252],
      [-248, 268],
      [-255.5, 268],
    ],
  },
  // Kinsale AFC's clubhouse at Madden Park, over the road from Charles Fort.
  {
    id: 9952001,
    tags: {building: "clubhouse"},
    ring: [
      [1811.7, 852],
      [1831.2, 835.9],
      [1841.7, 848.6],
      [1822.2, 864.7],
    ],
  },
  // The Dock: the marina's low stone range between its two gables.
  {
    id: 9955001,
    tags: {building: "yes"},
    ring: [
      [523.2, 996.3],
      [528.8, 995.6],
      [529.9, 1003.7],
      [524.3, 1004.4],
    ],
  },
  // The second shed in the yard off Farm Lane: src/world/steelUnits.ts.
  {
    id: 9953002,
    tags: {building: "industrial"},
    ring: [
      [270, -788],
      [284.5, -791.4],
      [294, -762.2],
      [279.5, -758.8],
    ],
  },
  // Ringrone: the shed behind the stables.
  {
    id: 9953001,
    tags: {building: "shed"},
    ring: [
      [-484, 1911.3],
      [-474.4, 1904.5],
      [-472.4, 1908],
      [-482, 1915],
    ],
  },
];
for (const extra of EXTRA_BUILDINGS) {
  addBuilding(extra.ring, extra.tags, extra.id);
}

/** Garden walls and hedges the open map has not got, seen in Street View. */
const EXTRA_LINES = [
  // Blacks Distillery: the thick hedge down the side of its yard to the road.
  {
    kind: "hedge",
    pts: [
      [-1170.0, 626.8],
      [-1123.8, 571.6],
    ],
  },
  ...EXTRA_LINES_LATER,
  // Ardcarrig: what stands along the fronts, with gaps for the drives.
  {
    kind: "hedge",
    pts: [
      [-629, -386],
      [-621.5, -393],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-615, -399.5],
      [-609.5, -404.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-604, -409.5],
      [-598, -413.7],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-592, -418],
      [-586, -421.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-625, -376],
      [-617, -383.5],
      [-610.8, -374.8],
      [-601, -360.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-640, -360],
      [-632, -368],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-584, -340],
      [-581, -332],
      [-586, -323],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-594.3, -351.2],
      [-591.8, -341.5],
      [-594.8, -332],
      [-596.5, -326],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-578.6, -355.8],
      [-556.8, -371.2],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-573.3, -347.7],
      [-559.3, -357.7],
      [-545.3, -367.7],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-663.7, -350.5],
      [-653.7, -361.2],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-671.5, -344],
      [-665, -349],
    ],
  },
  // Rathbeg: the thick hedge all along the other side of the road.
  {
    kind: "hedge",
    pts: [
      [-575, -468.4],
      [-650, -441],
      [-719, -415.6],
    ],
  },
  // Ballinacubby: the back walls of the estate, and the gardens of Blind Gate.
  {
    kind: "wall",
    pts: [
      [-277.5, 164],
      [-277.8, 190],
      [-277.2, 207],
      [-272.6, 209],
      [-272.2, 222.6],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-272.2, 222.6],
      [-258, 225],
      [-249, 226],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-288.2, 190.1],
      [-284.9, 190.3],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-288.2, 192.1],
      [-284.9, 192.2],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-309, 167.4],
      [-307.4, 167.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-316.4, 147.5],
      [-317, 153],
      [-315.6, 158.6],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-316.6, 127.6],
      [-303, 126.8],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-277, 180],
      [-261, 178],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-277, 193],
      [-259, 193],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-277, 207],
      [-254, 207],
    ],
  },
  // The slate walls and hedges of the newer houses.
  {
    kind: "wall",
    pts: [
      [-296, 233],
      [-284, 234],
      [-266, 236],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-296, 235],
      [-284, 236],
      [-267, 238],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-252, 238],
      [-246, 243],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-268, 239],
      [-267, 266],
    ],
  },
];
EXTRA_LINES.push(
  // The clipped hedge on the land side of the Scilly Walk.
  {
    kind: "hedge",
    pts: [
      [564, 76.4],
      [585, 68.6],
      [608, 61],
    ],
  },
  // April Cottage's garden, by The Dock.
  {
    kind: "hedge",
    pts: [
      [534.4, 1043.4],
      [534.6, 1032.6],
      [551, 1032],
    ],
  },
  // Ringrone: tall hedges down both sides of the lane, with the gap for the
  // stables' gate, and post-and-rail round the arena.
  {
    kind: "hedge",
    pts: [
      [-491.6, 1933.6],
      [-485, 1933.6],
      [-470, 1931.1],
      [-460, 1929.4],
      [-450, 1927.2],
      [-430, 1920],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-594, 1956],
      [-545, 1950.5],
      [-500, 1945],
      [-470, 1940],
      [-446, 1935.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-540, 1941.5],
      [-507, 1937.4],
      [-500, 1935],
    ],
  },
  {
    kind: "fence",
    pts: [
      [-499, 1924],
      [-484, 1907],
      [-473, 1902],
      [-460.4, 1899],
      [-463, 1875.3],
      [-501.8, 1887],
    ],
  },
  {
    kind: "fence",
    pts: [
      [-460.4, 1899],
      [-458.5, 1912.6],
      [-466, 1918],
    ],
  },
  // Bramble along the bank behind the sand, thick to the foot of it.
  {
    kind: "hedge",
    pts: [
      [638.5, 1105],
      [638, 1115],
      [646, 1126.5],
      [641.5, 1132],
      [644, 1139.5],
      [635.5, 1150.5],
      [625.5, 1155.5],
      [619.5, 1166],
      [625, 1177.5],
      [629.5, 1187.5],
      [641, 1198.5],
      [648, 1205],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [628, 1106],
      [629, 1121],
      [627, 1139],
      [618, 1150],
      [612, 1160],
      [615, 1180],
      [628, 1196],
      [643, 1212],
    ],
  },
  // The fields on the headland behind the Dock beach, as they lie now.
  {
    kind: "hedge",
    pts: [
      [525, 1112],
      [522, 1135],
      [512, 1160],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [505, 1165],
      [572, 1170],
      [607, 1179],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [622.8, 1101],
      [624, 1121.5],
      [614, 1138.5],
      [603.6, 1157.6],
      [607, 1179],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [575, 1183],
      [606, 1180],
      [625, 1200],
      [636.6, 1221.5],
      [638, 1227],
      [634.8, 1234],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [634.8, 1234],
      [579.5, 1235.4],
      [568, 1236.5],
      [575, 1209],
      [575, 1183],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [481, 1235],
      [556.5, 1243],
      [613.5, 1252.4],
      [614.6, 1317],
      [608, 1355],
      [605, 1402],
      [620.6, 1496],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [451.4, 1316.6],
      [481, 1235],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [620.6, 1496],
      [567, 1513],
      [554, 1470],
      [537, 1436],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [340, 1440.5],
      [434, 1355],
      [473, 1402],
      [528, 1432],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [340, 1440.5],
      [430, 1556],
      [464, 1611.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [564, 1530],
      [622, 1498],
      [633.5, 1496],
      [682, 1505],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [633.5, 1496],
      [635, 1570.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [691, 1564.5],
      [635, 1570.5],
      [652, 1658.5],
      [588, 1667],
      [504.4, 1705.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [686, 1509],
      [691, 1564.5],
      [695, 1624],
      [674, 1658.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [507, 1812],
      [545.4, 1812],
      [643.7, 1775.6],
      [673.6, 1761],
      [708, 1744],
      [763, 1838],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [652, 1786.7],
      [695, 1855],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [438.6, 1585.8],
      [361.7, 1628.6],
      [302, 1694],
      [330, 1750],
      [225, 1842],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [330, 1750],
      [470, 1664.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [641, 1090],
      [649, 1085],
      [656, 1081],
      [664, 1078.4],
    ],
  },
  // Round Charles Fort: the clipped hedges of Haven Hill and the fort road.
  {
    kind: "hedge",
    pts: [
      [1667, 665],
      [1688, 640],
      [1712, 611],
      [1744, 600],
      [1783, 592],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [1669, 740],
      [1720, 706],
      [1752, 660],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [1810, 713],
      [1840, 692],
      [1848, 684],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [1888, 645],
      [1976.8, 580.8],
      [1980.3, 577.1],
      [1977.6, 569.9],
      [1972.5, 554.4],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [1862, 690],
      [1880, 712],
      [1905, 738],
    ],
  },
  // The low stone walls of the fort road.
  {
    kind: "wall",
    pts: [
      [1586, 747],
      [1592, 766],
      [1602, 795],
      [1609, 818],
    ],
  },
  {
    kind: "wall",
    pts: [
      [1561, 740],
      [1580, 785],
      [1590, 822],
      [1603, 856],
    ],
  },
  // Eltin's Wood: the stone walls at the corners, and the hedge-bank
  // between it and The Orchards.
  {
    kind: "wall",
    pts: [
      [-664, 465.5],
      [-636, 473],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-662, 477.5],
      [-634, 484],
    ],
  },
  {
    kind: "tree_row",
    pts: [
      [-620, 425],
      [-590, 436],
      [-550, 443],
      [-515, 451],
    ],
  },
  {
    kind: "tree_row",
    pts: [
      [-690, 556],
      [-640, 567],
      [-600, 577],
      [-580, 580],
    ],
  },
);
// Robin Rise: the hedge round its garden, on top of the wall by the yard.
EXTRA_LINES.push({
  kind: "hedge",
  pts: [
    [-309, -2564.4],
    [-296, -2564.2],
    [-294.4, -2559.6],
    [-294.2, -2549.4],
    [-299, -2544],
  ],
});
// Cork Street: between one long garden and the next, and along the footpath.
EXTRA_LINES.push(
  {
    kind: "hedge",
    pts: [
      [-64, -205.5],
      [-49, -195.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-57, -216],
      [-37, -201.5],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-49.5, -225],
      [-35, -214],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-42, -233.5],
      [-30, -226],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-97, -176],
      [-76, -156],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-86, -188],
      [-62, -168],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-80, -195.5],
      [-55, -178],
    ],
  },
  {
    kind: "fence",
    pts: [
      [-87.5, -209],
      [-83, -214.5],
    ],
  },
  {
    kind: "fence",
    pts: [
      [-80, -218],
      [-74, -225.5],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-65.5, -234.5],
      [-59.5, -240.5],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-54, -246],
      [-50, -250],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-36.5, -265.5],
      [-32, -270.3],
    ],
  },
  {
    kind: "wall",
    pts: [
      [-28, -275],
      [-23, -281],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-18, -287],
      [-13.5, -292],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-3, -280],
      [19, -267],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-12, -272],
      [10, -255],
    ],
  },
);
// Compass Hill: the hedges between its fields, and round the house.
EXTRA_LINES.push(
  {
    kind: "hedge",
    pts: [
      [-227, 592],
      [-90.5, 574],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-267, 675],
      [-166, 665],
      [-69, 655],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-166, 665],
      [-161, 743],
      [-145, 797],
      [-139, 901],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-278, 765],
      [-159, 743],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-145, 799],
      [-76, 788],
      [28, 772],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-76, 788],
      [-69, 873],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-80, 592],
      [-76, 653],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [-61.5, 673],
      [-3, 717],
      [16, 723],
      [50, 717],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [140, 608],
      [156, 690],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [156, 690],
      [131, 695],
      [89, 708],
    ],
  },
  {
    kind: "fence",
    pts: [
      [-284, 776],
      [-282, 856],
      [-285, 985],
    ],
  },
  {
    kind: "fence",
    pts: [
      [59, 644],
      [83, 710],
    ],
  },
  {
    kind: "fence",
    pts: [
      [73, 625],
      [140, 608],
    ],
  },
);
// The clipped hedge behind the low wall between that footpath and the car
// park, and the one along the lane into Actons' by the playground.
EXTRA_LINES.push(
  {
    kind: "hedge",
    pts: [
      [69.2, 133.9],
      [73.5, 138.1],
      [99.1, 163.1],
      [101.2, 165.2],
    ],
  },
  {
    kind: "hedge",
    pts: [
      [145.5, 217.4],
      [107.8, 236.6],
    ],
  },
);
for (const extra of EXTRA_LINES) {
  lines.add(extra.pts, {kind: LINE_KINDS[extra.kind]});
}

for (const way of ways.values()) {
  const t = way.tags;
  if (!t) {
    continue;
  }
  const pts = pointsOf(way);
  const closed = isClosed(way);

  if (t.historic && t.name && closed) {
    landmarks.push({
      name: t.name,
      kind: t.historic,
      ring: ring(pts).map(([x, z]) => [
        Math.round(x * 10) / 10,
        Math.round(z * 10) / 10,
      ]),
    });
  }
  // The white house at the fork of Saint John's Hill and its brick lane: only
  // the front of it, which has a roof of its own. The back is 9960001.
  if (way.id === 878171485) {
    pts.splice(
      0,
      pts.length,
      [101.6, 402],
      [96, 405.4],
      [101.7, 414.9],
      [107.3, 411.6],
      [101.6, 402],
    );
  }
  // Low sheds with rusty roofs, behind the gate in Ballinacubby Estate.
  if (way.id === 877962307) {
    t.building = "shed";
  }
  if (t.building && closed && !REPLACED.has(way.id)) {
    const parts = SPLITS[way.id];
    if (parts) {
      parts.forEach((corners, k) =>
        addBuilding(
          corners.map(i => {
            if (Array.isArray(i)) {
              const [p, q, t] = i;
              return i.length === 2
                ? i
                : [0, 1].map(k => pts[p][k] + (pts[q][k] - pts[p][k]) * t);
            }
            // A corner with a fraction is that far along the wall to the
            // next one: a cut where the outline has no corner of its own.
            const a = pts[Math.floor(i)];
            const b = pts[Math.floor(i) + 1] ?? a;
            const f = i - Math.floor(i);
            return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
          }),
          t,
          k === 0 ? way.id : way.id * 10 + k,
        ),
      );
    } else if (ROWS[way.id]) {
      row(pts, ROWS[way.id]).forEach((part, k) =>
        addBuilding(part, t, k === 0 ? way.id : way.id * 10 + k),
      );
    } else {
      addBuilding(pts, t, way.id);
    }
    const wing = RETURNS[way.id] && returnOf(pts, RETURNS[way.id]);
    if (wing) {
      // A shed, so that nobody lays a path to it: the door is the house's.
      addBuilding(wing, {building: "shed"}, way.id * 10 + 9);
    }
    continue;
  }
  // St Multose's: this path is walled off from the street, not a way in.
  if (way.id === 1352315372) {
    pts.length = 2;
  }
  // The White House's back door is a little nearer the shed than the map has it.
  if (way.id === 885538911) {
    pts[1] = [-70.4, -112];
  }
  if (way.id === 885538909) {
    pts[0] = [-69.6, -111.7];
  }
  // Pier Road, past Actons: the gates of the first house and the third are not
  // quite where the map has them. Each is in a gap in src/world/pierRoad.ts.
  if (way.id === 878610699) {
    pts.splice(0, pts.length, [180.7, 290.5], [186, 287.7], [192.2, 284.3]);
  }
  if (way.id === 878610701) {
    pts.splice(pts.length - 2, 2, [199.4, 310.5], [204.7, 307.7]);
  }
  // Robin Rise: the tarmac stops where its paved court begins.
  if (way.id === 752939377) {
    pts.length = 3;
  }
  // Chairman's Lane: the map draws it along the cottages' doorsteps, where it
  // should be down the middle between them and the wall across from them.
  if (way.id === 34290144) {
    pts.splice(2, 1, [-104, -130.6], [-95.1, -125.1], [-82.4, -117.1]);
  }
  // The brick lane off Saint John's Hill: the map takes it through the wall of
  // the house on its left, and on to the hill too far up. It leaves the hill at
  // Burke's Lane and goes up the middle between the houses.
  if (way.id === 634700039) {
    pts.splice(
      1,
      pts.length - 1,
      [98.3, 392.6],
      [103.8, 402.2],
      [109, 411.7],
      [114.2, 420.6],
      [118.6, 425.9],
      [124.7, 430.1],
    );
    t.name = "Saint John's Hill";
    for (const apron of [GABLE_APRON, GABLE_APRON_TOP, GABLE_APRON_CORNER]) {
      roads.add(apron, {
        kind: ROAD_KINDS.service,
        flags: 0,
        name: nameIndex(),
      });
    }
  }
  if (way.id === 393173898) {
    // Watersland, which is newer than the map: up past the row, down in front
    // of the pairs, and back out lower down the hill.
    for (const [kind, line] of WATERSLAND) {
      roads.add(line, {kind, flags: 0, name: nameIndex("Watersland")});
    }
  }
  if (way.id === EASTERN_ROAD) {
    // The steps from the road to the lawn in front of Sleaveen Park, which the
    // map has not got.
    roads.add(
      [
        [261.2, -16.6],
        [262.6, -28],
        [264.6, -43],
      ],
      {kind: ROAD_KINDS.steps, flags: 0, name: nameIndex()},
    );
  }
  // The map has the estate named, and not the road that it is off.
  if (way.id === 115536969) {
    t.name = "Ballinacubby";
  }
  if (FARM_LANE.has(way.id)) {
    t.name = "Farm Lane";
  }
  if (t.highway in ROAD_KINDS && !REPLACED.has(way.id)) {
    if (t.tunnel === "yes" || t.area === "yes") {
      continue;
    }
    let runs = clipLine(pts);
    const hill = way.id === BARRACK_HILL.id;
    if (hill) {
      const n = BARRACK_HILL.points;
      runs = [pts.slice(0, n), pts.slice(n - 1)];
    }
    for (const run of runs) {
      // A car's width between a wall and a bank, whatever the map calls it.
      const tight =
        way.id === SCILLY_WALK ||
        way.id === BARRACK_FOOT ||
        (hill && run === runs[0]);
      roads.add(run, {
        kind: tight ? ROAD_KINDS.service : ROAD_KINDS[t.highway],
        flags:
          (t.bridge && t.bridge !== "no" ? BRIDGE : 0) |
          (way.id === TISAXON ? CAUSEWAY : 0),
        name: nameIndex(t.name),
      });
    }
    continue;
  }
  if (t.natural === "coastline") {
    for (const run of clipLine(pts)) {
      lines.add(run, {kind: LINE_KINDS.coast});
    }
  }
  if (WALLS_BY_HAND.has(way.id)) {
    continue;
  }
  const lineKind =
    LINE_KINDS[t.barrier] ??
    LINE_KINDS[t.waterway] ??
    (t.natural === "tree_row" ? LINE_KINDS.tree_row : undefined);
  if (lineKind !== undefined) {
    // The one round the back of St Multose's starts down the side of the
    // commercial park, where there is a wall with palings and no hedge.
    const from = way.id === 544887669 ? 1 : 0;
    for (const run of clipLine(pts.slice(from))) {
      lines.add(run, {kind: lineKind});
    }
    continue;
  }
  if (
    t.man_made === "pier" ||
    t.man_made === "breakwater" ||
    t.man_made === "groyne" ||
    t.man_made === "quay" ||
    t.leisure === "slipway"
  ) {
    if (REPLACED.has(way.id)) {
      continue;
    }
    if (closed && t.leisure !== "slipway") {
      const r = ring(pts);
      if (r.every(inside)) {
        piers.add(r, {closed: 1});
      }
    } else {
      for (const run of clipLine(pts)) {
        piers.add(run, {closed: t.leisure === "slipway" ? 2 : 0});
      }
    }
    continue;
  }
  if (closed && !REPLACED.has(way.id)) {
    const k = areaKind(t);
    if (k >= 0) {
      areas.add(ring(pts).map(clamp), {kind: k});
    }
  }
}

/** A ring with holes in it as one line: in along a cut to each hole, round it
 *  the other way and back out. The game knows nothing of holes. */
function withHoles(outer, holes) {
  let line = ring(outer);
  for (const hole of holes) {
    const h = ring(hole).reverse();
    let best = [Infinity, 0, 0];
    line.forEach(([x, z], i) =>
      h.forEach(([u, v], j) => {
        const d = Math.hypot(u - x, v - z);
        if (d < best[0]) {
          best = [d, i, j];
        }
      }),
    );
    const [, i, j] = best;
    line = [
      ...line.slice(0, i + 1),
      ...h.slice(j),
      ...h.slice(0, j + 1),
      ...line.slice(i),
    ];
  }
  return line;
}
const within = ([x, z], r) => {
  let is = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, az] = r[i];
    const [bx, bz] = r[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      is = !is;
    }
  }
  return is;
};

for (const rel of relations) {
  const t = rel.tags ?? {};
  const inner = rel.members
    .filter(m => m.type === "way" && m.role === "inner")
    .map(m => ways.get(m.ref))
    .filter(way => way && isClosed(way))
    .map(pointsOf);
  for (const m of rel.members) {
    if (m.type !== "way" || m.role !== "outer") {
      continue;
    }
    const way = ways.get(m.ref);
    if (!way || !isClosed(way)) {
      continue;
    }
    if (t.building) {
      addBuilding(pointsOf(way), t, rel.id);
    } else {
      const k = areaKind(t);
      if (k >= 0) {
        // Only thickets: nothing is planted in the rest by what kind it is.
        const outer = pointsOf(way);
        const holes = /^(scrub|wood)$/.test(t.natural ?? "")
          ? inner.filter(h => within(h[0], outer))
          : [];
        areas.add(withHoles(outer, holes).map(clamp), {kind: k});
      }
    }
  }
}

/** The same as EXTRA_BUILDINGS, but after all the rest. What is not known of a
 *  house is made up from its place in the list, so one put in further up makes
 *  every house after it a little different. New ones go here, at the end. */
const LATER_BUILDINGS = [
  // The back of the white house where the brick lane leaves Saint John's Hill:
  // lower than the front of it, with its own gable to the hill.
  {
    id: 9960001,
    tags: {building: "house"},
    ring: [
      [96, 405.4],
      [93.1, 407.1],
      [96.3, 412.6],
      [99.2, 410.8],
    ],
  },
  // The two shallower steps of the house at the top of Featherbed Lane.
  {
    id: 8246947631,
    tags: {building: "house"},
    ring: [
      [335.4, -94],
      [340, -85.2],
      [347.6, -89.2],
      [343, -98],
    ],
  },
  {
    id: 8246947632,
    tags: {building: "house"},
    ring: [
      [344.9, -94.4],
      [347.6, -89.2],
      [350.8, -90.9],
      [348.1, -96.1],
    ],
  },
  // The rooms behind two of the terrace over the Eastern Road: see SPLITS.
  {
    id: 8867054391,
    tags: {building: "shed"},
    ring: [
      [452, -202.4],
      [447.8, -199.9],
      [445.5, -203.8],
      [449.8, -206.3],
    ],
  },
  {
    id: 8867054371,
    tags: {building: "shed"},
    ring: [
      [452, -202.4],
      [449.8, -206.3],
      [454, -208.7],
      [456.3, -204.8],
    ],
  },
  // Summercove National School: the way in, beside the old schoolhouse.
  {
    id: 7050758101,
    tags: {building: "school"},
    ring: [
      [1350.3, 279],
      [1373.1, 275.3],
      [1374.1, 281],
      [1355.6, 284],
      [1351.3, 284.7],
    ],
  },
  // Ballinacubby Estate: the rest of the terraces in SPLITS, and what the blue
  // house and the yellow one have built on.
  {
    id: 8778985481,
    tags: {building: "house"},
    ring: [
      [-364.13, 149.0],
      [-364.87, 155.5],
      [-357.07, 156.37],
      [-356.33, 149.83],
    ],
  },
  {
    id: 8778985482,
    tags: {building: "house"},
    ring: [
      [-364.87, 155.5],
      [-365.6, 162.0],
      [-357.8, 162.9],
      [-357.07, 156.37],
    ],
  },
  {
    id: 8778985491,
    tags: {building: "house"},
    ring: [
      [-347.62, 138.53],
      [-342.75, 139.05],
      [-343.8, 148.45],
      [-348.7, 147.93],
    ],
  },
  {
    id: 8778985492,
    tags: {building: "house"},
    ring: [
      [-342.75, 139.05],
      [-337.88, 139.57],
      [-338.9, 148.97],
      [-343.8, 148.45],
    ],
  },
  {
    id: 8778985493,
    tags: {building: "house"},
    ring: [
      [-337.88, 139.57],
      [-333.0, 140.1],
      [-334.0, 149.5],
      [-338.9, 148.97],
    ],
  },
  {
    id: 8779623001,
    tags: {building: "house"},
    ring: [
      [-325.15, 174.65],
      [-320.6, 175.1],
      [-321.6, 184.6],
      [-326.1, 184.1],
    ],
  },
  {
    id: 8779623021,
    tags: {building: "house"},
    ring: [
      [-309.0, 172.9],
      [-304.5, 173.2],
      [-305.2, 182.7],
      [-309.7, 182.35],
    ],
  },
  {
    id: 8779623031,
    tags: {building: "house"},
    ring: [
      [-302.5, 186.35],
      [-302.9, 191.6],
      [-292.5, 192.3],
      [-292.15, 187.1],
    ],
  },
  {
    id: 8778985489,
    tags: {building: "house"},
    ring: [
      [-369, 141.9],
      [-363.3, 142],
      [-364, 148.4],
      [-369.6, 148.4],
    ],
  },
  {
    id: 8778985488,
    tags: {building: "house"},
    ring: [
      [-369.4, 149.4],
      [-364.1, 149.4],
      [-364.7, 154.6],
      [-369.8, 154.6],
    ],
  },
];
for (const {ring, tags, id} of LATER_BUILDINGS) {
  addBuilding(ring, tags, id);
}

/** Single trees the open map has not got, seen in Street View. */
const EXTRA_TREES = [
  // Pearse Street: the maple by the bicycle shop, the round one by the hotel.
  [16.9, -22.9],
  [-34.2, -60.2],
  // Four Winds: in the grass along the bend, and about the houses.
  [57.2, -140.9],
  [50.9, -126],
  [48.4, -118.8],
  [46.2, -108.3],
  [136, -103],
  [114, -65],
  [139.3, -115.6],
  [100.4, -160],
  [110.5, -145.5],
  // Along the path under the terrace on the Eastern Road.
  [475.3, -186.2],
  [481.3, -190],
  [495.6, -198.3],
  [505.6, -204.2],
  [512.5, -208.1],
  // The bank over the foot of Saint John's Hill.
  [166, 469],
  [159, 464],
  [163.5, 479],
  // Limes on the pavement of Emmet Place.
  [-15.6, 66.6],
  [-10.1, 61],
  [-22.4, 75.4],
  // Round The Dock bar and April Cottage.
  [541, 1033.6],
  [547.5, 1033.8],
  [554.6, 995],
  [554, 987.5],
  // Below the Low Road, on the bank down to the creek.
  [411.2, 34.8],
  [407.2, 35.0],
  [412.5, 30.2],
  [409.9, 31.4],
  [415.5, 24.2],
  [410.7, 24.3],
  [415.9, 18.3],
  [411.7, 20.8],
  [418.8, 14.9],
  [414.4, 13.1],
  [419.3, 8.9],
  [415.9, 9.6],
  [422.1, 1.8],
  [417.2, 3.5],
  [422.9, -3.5],
  [418.6, -3.7],
  [425.4, -6.9],
  [420.3, -8.6],
  [426.9, -13.3],
  [422.6, -12.5],
  [427.7, -19.3],
  [423.6, -19.2],
  [428.6, -25.1],
  [425.6, -25.9],
  [430.0, -29.6],
  [426.1, -29.9],
  [432.4, -36.0],
  [429.2, -36.4],
  // Round Man Friday.
  [338, 97],
  [341, 104],
  [350, 82],
  [345, 79.5],
  [338.5, 87],
  [349, 75],
  [356, 71],
  [362, 66],
  [372, 63],
  [380, 66],
  [386, 60],
  [377, 55],
  [392, 55],
  [395, 62],
  [366, 58],
  [355, 63],
  // Scilly: the cypress and the fir on the lawns by the old dock.
  [233.5, 146.5],
  [237.5, 170.5],
  // The young trees between the two schools, and those by the car park.
  [-492.5, 96.0],
  [-484.8, 96.4],
  [-477.7, 96.4],
  [-469.6, 96.6],
  [-461.7, 97.1],
  [-454.5, 97.3],
  [-448.2, 97.9],
  [-441.5, 98.4],
  [-433.6, 98.8],
  [-425.3, 98.8],
  [-417.8, 100.4],
  [-409.6, 100.6],
  [-402.0, 100.9],
  [-395.2, 101.3],
  [-388.4, 101.3],
  [-380.7, 101.7],
  [-571.5, 180],
  [-572.1, 188],
  [-572.6, 196],
  [-573.2, 204],
  [-573.7, 212],
  [-574.3, 220],
  // Compass Hill: one in the stubble, and round the house.
  [-282, 856],
  [-1, 716],
  [24, 717],
  [38, 715],
  [61, 634],
  [61, 644],
  [65, 617],
  // In the gardens of the convent and the Mall, and down the drive.
  [-50, 378],
  [-42.5, 375],
  [-43.6, 391],
  [-51.6, 413],
  [-45, 414],
  [-64, 419],
  [-32, 406],
  [-17.5, 431],
  [15.5, 416],
  [20, 396],
  [-13, 442],
  [36, 433],
  [34, 439],
  [65.6, 420],
  [60, 431],
  [84, 456],
  [50, 433],
  [14.5, 467],
  [5.5, 472],
  [37, 470],
  [27, 475],
  [31.6, 496],
  [7.7, 487],
  [-7, 475],
  [-20.7, 428],
  [-133, 476],
  [-119.5, 496],
  [-106, 511],
  [-95, 526],
  [-84, 544],
  [-36, 605],
  [8, 627],
  [23, 634],
  [-82, 561],
  [-67, 557],
  [-51, 564],
  [-76, 588],
  [-90, 262],
  [-84, 280],
  [-78, 250],
  // Along the verge of Winter's Hill, under the convent wall.
  [-91, 347],
  [-82, 344],
  [-73, 341],
  [-64, 338],
  // The one on the lawn by the steps, and those behind the house.
  [-11.5, -213.1],
  [-31.7, -211.2],
  [-35.8, -215.7],
  // The clump in the gardens below Cork Street.
  [-46, -212],
  [-42, -208],
  [-48, -206],
  [-40, -214],
  // The gardens across from the Trident.
  [262, 497],
  [255, 509],
  [267, 503],
  [248, 516],
  [275, 490],
  // Round the green in Eltin's Wood, and at the ends of its roads.
  [-548, 529],
  [-540, 530],
  [-531, 531],
  [-522, 531],
  [-513, 534],
  [-551, 541],
  [-554, 556],
  [-693, 503],
  [-690, 517],
  [-684, 528],
  [-681, 429],
  [-478, 472],
  [-470, 471],
  [-459, 474],
  [-634, 440],
  [-611, 441],
  [-495, 475],
  [-565, 551],
  // The Court's green.
  [-526, 632],
  [-533, 648],
  [-540, 640],
  [-584, 612],
  [-594, 612],
  // The Orchards' green.
  [-416, 405],
  [-425, 420],
  [-394, 384],
  [-384, 381],
  // The Town Car Park: the row behind the hedge along Pier Road, both sides
  // of Crowley's Quay, and the corners at the back. From the air.
  [70.0, 136.0],
  [75.0, 140.8],
  [80.1, 145.7],
  [85.1, 150.6],
  [90.1, 155.5],
  [95.1, 160.4],
  [99.4, 164.6],
  [97, 178.5],
  [89, 182],
  [81, 185.5],
  [91.5, 194.6],
  [100.5, 190.1],
  [109.4, 185.6],
  [118.3, 181.1],
  [50, 160],
  [53, 170],
  [53, 146.5],
  [60, 142.5],
  [60, 180],
  [68, 184],
  // Ballinacubby Estate: on the greens, and by the ends of the terraces.
  [-335, 127.6],
  [-350, 128.4],
  [-330.8, 142.6],
  [-324, 192],
  [-322, 219.6],
  [-331, 220.4],
  [-286.4, 182.6],
];
// Single trees, and the places with names worth a label one day.
const trees = EXTRA_TREES.flat().map(v => Math.round(v * Q));
const places = [];
const street = [];
for (const n of taggedNodes) {
  const p = [toX(n.lon), toZ(n.lat)];
  if (!inside(p)) {
    continue;
  }
  const t = n.tags;
  // Things standing in or painted on the street. A crossing only counts if
  // the map says it is marked on the road: most of them are a dropped kerb.
  const marked =
    t.highway === "crossing" &&
    (["marked", "zebra", "traffic_signals"].includes(t.crossing) ||
      (t["crossing:markings"] && t["crossing:markings"] !== "no"));
  const furniture = marked
    ? t.crossing === "traffic_signals" || t["crossing:signals"] === "yes"
      ? "signals"
      : "zebra"
    : {
        stop: "stop",
        give_way: "yield",
        bus_stop: "bus",
        street_lamp: "lamp",
        mini_roundabout: "roundabout",
      }[t.highway];
  if (furniture) {
    street.push({
      kind: furniture,
      x: Math.round(p[0] * 10) / 10,
      z: Math.round(p[1] * 10) / 10,
    });
  }
  if (t.natural === "tree") {
    trees.push(Math.round(p[0] * Q), Math.round(p[1] * Q));
  } else if (t.name) {
    const kind =
      t.amenity ?? t.tourism ?? t.historic ?? t.place ?? t.man_made ?? t.shop;
    if (kind) {
      places.push({
        name: t.name,
        kind,
        x: Math.round(p[0]),
        z: Math.round(p[1]),
      });
    }
  }
}

// ---- writing ----------------------------------------------------------------

const sea = seaMask();
let wet = 0;
for (let i = 0; i < sea.length; i++) {
  wet += sea[i];
}
const townPixel =
  Math.round((0 - Z0) / MASK) * MW + Math.round((-150 - X0) / MASK);
if (sea[townPixel]) {
  throw new Error("the town is under water: the coastline has a gap in it");
}

const {h: ground, sure, ...fine} = measured(heights(sea), sea);
const far = farHeights();

const sections = {};
const chunks = [];
let offset = 0;
function put(name, typed) {
  const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  // Each array starts on a multiple of 4 so the game can view it in place.
  const pad = (4 - (bytes.length % 4)) % 4;
  sections[name] = {
    offset,
    length: typed.length,
    type: typed.constructor.name,
  };
  chunks.push(bytes, Buffer.alloc(pad));
  offset += bytes.length + pad;
}

/** Heights in centimetres: 16 bits reach ±327 m, and the hills here top out
 *  around 150. */
const cm = h => Int16Array.from(h, v => Math.round(v * 100));
put("ground", cm(ground));
put("far", cm(far));
// Where the ground was measured from the air: how many posts are not, then
// how many are, and so on to the end.
put("sure", Int32Array.from(sure));
function putShapes(name, shapes) {
  put(`${name}.counts`, Uint16Array.from(shapes.counts));
  put(`${name}.coords`, Int32Array.from(shapes.coords));
  shapes.metaNames.forEach((m, i) => {
    put(`${name}.${m}`, Uint16Array.from(shapes.meta[i]));
  });
}
putShapes("buildings", buildings);
putShapes("roads", roads);
putShapes("lines", lines);
putShapes("areas", areas);
putShapes("piers", piers);
put("trees", Int32Array.from(trees));

// What was seen of each building from the street (tools/survey/*.json), by
// the building's place in the list. Only what the game uses travels.
const survey = {};
let surveyed = 0;
buildingIds.forEach((id, index) => {
  const r = seen.get(id);
  if (r) {
    const rest = {...r};
    delete rest.id;
    delete rest.seen;
    delete rest.notes;
    delete rest.faces;
    survey[index] = rest;
    surveyed++;
  }
});

const header = {
  origin: {lat: 51.7058, lon: -8.5225},
  ground: {
    x0: X0,
    z0: Z0,
    cell: LIDAR.cell,
    width: fine.width,
    height: fine.height,
  },
  far: {
    x0: -FAR_HALF,
    z0: -FAR_HALF,
    cell: FAR_CELL,
    width: FAR_N,
    height: FAR_N,
  },
  quantum: 1 / Q,
  names,
  landmarks,
  ponds,
  places,
  fronts,
  survey,
  street,
  sections,
};
let json = Buffer.from(JSON.stringify(header), "utf8");
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const len = Buffer.alloc(4);
len.writeUInt32LE(json.length);
const file = Buffer.concat([len, json, ...chunks]);
writeFileSync(OUT, file);

let top = 0;
for (const v of ground) {
  top = Math.max(top, v);
}
console.log(
  [
    `ground     ${fine.width} x ${fine.height} posts at ${LIDAR.cell} m, highest ${top.toFixed(0)} m, ${fine.posts} of them measured from the air`,
    `sea        ${((100 * wet) / sea.length).toFixed(0)}% of the detailed area`,
    `buildings  ${buildings.length}`,
    `roads      ${roads.length}`,
    `lines      ${lines.length} (hedges, walls, streams)`,
    `areas      ${areas.length}`,
    `piers      ${piers.length}`,
    `trees      ${trees.length / 2}`,
    `landmarks  ${landmarks.map(l => l.name).join(", ")}`,
    `places     ${places.length}`,
    `street     ${street.length} crossings, signs and lamps`,
    `surveyed   ${surveyed} buildings seen from the street`,
    `=> ${OUT.split("/").slice(-3).join("/")}  ${(file.length / 1e6).toFixed(2)} MB`,
  ].join("\n"),
);
