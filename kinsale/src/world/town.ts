import type {Cut} from "../core/roadGraph";
import type {Drop} from "./dropWalls";
import {Land, besideRoads} from "./land";
import {breathe} from "../core/breathe";
import {letGo} from "../core/letGo";
import {Grid, MapData, readMap} from "./mapData";
import {knowWays, packWays} from "./paths";
import {pack, packRows, unpack, unpackRows, unwrap, wrap} from "./pack";
import {ShorePiece, pieceFrom, pieceRow} from "./shore";

// The one file the game loads: the map, with everything already worked out
// about it that is slow to work out and quick to say. Written by src/bake.ts.

export interface Town {
  map: MapData;
  land: Land;
  /** For each spot along each road where there might be a hedge, whether there
   *  is: see `hedgeSpots` in world/hedgerows.ts. */
  hedges: Uint8Array;
  /** Ways over open ground, for going far on foot: world/shortCuts.ts. */
  cuts: Array<Cut>;
  /** Where a pavement has a drop behind it, and so a wall. */
  drops: Array<Drop>;
}

interface Notes {
  ground: Omit<Grid, "h">;
  far: Omit<Grid, "h">;
  field: number;
}

const CM = 100;

/** `rest` is the map file without its two grids of heights, which are in here
 *  as they ended up instead. */
export function packTown(town: Town, rest: Uint8Array): Uint8Array {
  const {map, land, hedges, cuts, drops} = town;
  const bare = ({h: _, ...g}: Grid): Omit<Grid, "h"> => g;
  const notes: Notes = {
    ground: bare(map.ground),
    far: bare(map.far),
    field: land.field.y,
  };
  const cm = (h: Float32Array): Int32Array =>
    Int32Array.from(h, v => Math.round(v * CM));
  const ground = cm(map.ground.h);
  // The roads are at the height of the ground beside them, or very nearly.
  const near = besideRoads(map);
  const roads = cm(land.roads.h).map((v, k) => (near[k] ? v - ground[k] : 0));
  return wrap(
    new Map([
      ["notes", new TextEncoder().encode(JSON.stringify(notes))],
      ["map", rest],
      ["ground", pack(ground, map.ground.width)],
      ["roads", pack(roads, map.ground.width)],
      ["far", pack(cm(map.far.h), map.far.width)],
      ["shore", packRows(land.pieces.map(pieceRow))],
      ["ways", packWays(map)],
      ["hedges", hedges],
      ["cuts", packRows(cuts.map(([a, b, wet]) => [a, b, wet ? 1 : 0]))],
      [
        "drops",
        packRows(
          drops.flatMap((d, k) =>
            d.map(at => [k, ...at.map(v => Math.round(v * CM))]),
          ),
        ),
      ],
    ]),
  );
}

/** Takes it all out of the file, which is then empty: the map is the only part
 *  that is read where it lies, and has a copy of its own. */
export async function readTown(buffer: ArrayBuffer): Promise<Town> {
  const parts = unwrap(buffer);
  const part = (name: string): Uint8Array => {
    const p = parts.get(name);
    if (!p) {
      throw new Error(`the town has no "${name}"`);
    }
    return p;
  };
  const notes = JSON.parse(new TextDecoder().decode(part("notes"))) as Notes;
  const metres = (cm: Int32Array): Float32Array => {
    // Float32Array.from does this too, ten times slower.
    const h = new Float32Array(cm.length);
    for (let k = 0; k < h.length; k++) {
      h[k] = cm[k] / CM;
    }
    letGo(cm);
    return h;
  };
  const {width} = notes.ground;
  const ground = unpack(part("ground"), width);
  await breathe();
  const roads = unpack(part("roads"), width);
  for (let k = 0; k < roads.length; k++) {
    roads[k] += ground[k];
  }
  await breathe();
  const map = readMap(part("map").slice().buffer as ArrayBuffer, 0, {
    ground: {...notes.ground, h: metres(ground)},
    far: {...notes.far, h: metres(unpack(part("far"), notes.far.width))},
  });
  await breathe();
  knowWays(map, part("ways"));
  await breathe();
  const drops: Array<Drop> = [];
  for (const [k, x, y, z] of unpackRows(part("drops"))) {
    (drops[k] ??= []).push([x / CM, y / CM, z / CM]);
  }
  const town = {
    map,
    land: {
      roads: {...notes.ground, h: metres(roads)},
      pieces: unpackRows(part("shore")).map((r): ShorePiece => pieceFrom(r)),
      field: {y: notes.field},
    },
    hedges: part("hedges").slice(),
    cuts: unpackRows(part("cuts")).map(([a, b, wet]): Cut => [a, b, wet === 1]),
    drops,
  };
  letGo(new Uint8Array(buffer));
  return town;
}

/** Downloads it, saying as it goes how many bytes have come. */
export async function fetchTown(
  url: string,
  come: (bytes: number) => void,
): Promise<ArrayBuffer> {
  const res = await fetch(url);
  const reader = res.body?.getReader();
  if (!reader) {
    return res.arrayBuffer();
  }
  const pieces: Array<Uint8Array> = [];
  let bytes = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) {
      break;
    }
    pieces.push(value);
    bytes += value.length;
    come(bytes);
  }
  const whole = new Uint8Array(bytes);
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
    letGo(piece);
  }
  return whole.buffer;
}
