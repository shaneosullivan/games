import {Surfaces} from "./render/surfaces";
import {dropRuns, findDrops} from "./world/dropWalls";
import {hedgeSpots} from "./world/hedgerows";
import {settleUnder} from "./world/grading";
import {layLand} from "./world/land";
import {mapWithoutHeights, readMap} from "./world/mapData";
import {roadWallRuns} from "./world/roadWalls";
import {findShortCuts} from "./world/shortCuts";
import {buildStreets} from "./world/streets";
import {packTown, readTown} from "./world/town";

// Works out, once, before the game is published, whatever the game would
// otherwise work out every time it is opened. Not part of the game: it is run
// by tools/bake.mjs.
//
// It is the game's own code that does it, so there is nothing here to keep in
// step. What belongs here is what takes long to find and little to write down.
// The shapes of the houses and streets are the other way about: they would be
// hundreds of megabytes, and are quicker made than fetched.

/** From the map file to the one that the game loads. */
export async function bake(file: ArrayBuffer): Promise<Uint8Array> {
  const map = readMap(file, 0);
  const land = layLand(map);
  const rest = mapWithoutHeights(file);
  // Written and read back, so that the hedges are found on the ground as the
  // game will have it, to the centimetre.
  const none = new Uint8Array();
  const first = packTown({map, land, hedges: none, cuts: [], drops: []}, rest);
  const town = await readTown(first.buffer as ArrayBuffer);
  const streets = await buildStreets(town.map, town.land.roads, {} as Surfaces);
  settleUnder(town.map.ground, streets.at);
  const walled = roadWallRuns(town.map, streets);
  const drops = findDrops(town.map, streets, walled);
  const hedges = hedgeSpots(town.map, streets, [...walled, ...dropRuns(drops)]);
  const cuts = await findShortCuts(town.map);
  return packTown({...town, hedges, cuts, drops}, rest);
}

export {readTown};
