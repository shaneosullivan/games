import {FORTS, ROADS, SITES} from "../config";
import {levelActonsYard} from "./actonsYard";
import {levelGreen} from "./bowlingGreen";
import {levelDockBeach} from "./dockBeach";
import {levelGaa} from "./gaaGrounds";
import {levelCarPark} from "./carParks";
import {levelNewRoad} from "./newRoadPlan";
import {
  dryUnder,
  gradeRoads,
  levelBrickLane,
  levelDisc,
  levelDrive,
  levelHamlets,
  levelSchool,
  levelBarrackTop,
  levelYard,
  levelUnder,
} from "./grading";
import {levelJamesFort} from "./jamesFort";
import {levelLayBy} from "./layBy";
import {levelManFriday} from "./manFriday";
import {Grid, MapData} from "./mapData";
import {levelMarsh} from "./marsh";
import {FieldLevel, bankField, levelField} from "./school";
import {meetPavements} from "./pavements";
import {levelTennisClub} from "./tennisClub";
import {ShorePiece, shapeShore} from "./shore";

// The lie of the land: the survey's hills, cut and banked for everything that
// was ever built on them. This is long work with a short answer, so it is not
// done in the game but before it is published: see src/bake.ts.

export interface Land {
  /** The height each road was levelled to. Only right beside a road. */
  roads: Grid;
  /** The water's edge, a few metres at a time. */
  pieces: Array<ShorePiece>;
  /** How high the school's field was dug. */
  field: FieldLevel;
}

/** Shapes `map.ground` and says what was done to it. */
export function layLand(map: MapData): Land {
  // First, before anything asks the ground how high it is.
  const shore = shapeShore(map);
  levelUnder(map, "James Fort Block House", FORTS.blockhousePad);
  for (const site of SITES) {
    levelDisc(
      map,
      site.x,
      site.z,
      site.radius,
      site.pad,
      site.height,
      map.sure,
    );
  }
  const field = levelField(map);
  levelGaa(map);
  levelTennisClub(map);
  levelManFriday(map);
  levelDockBeach(map);
  levelJamesFort(map);
  const roads = gradeRoads(map, shore.hold, shore.onBank, shore.uncut);
  shore.finish();
  dryUnder(map, roads);
  levelDrive(map, roads);
  levelYard(map, roads);
  levelBarrackTop(map, roads);
  levelNewRoad(map, roads);
  meetPavements(map, roads);
  levelHamlets(map);
  shore.keepLow();
  // Or the pavement of Fort View would lift the back of it again.
  levelSchool(map, roads);
  levelCarPark(map, roads);
  // After the roads, which would bank it all up to them.
  levelMarsh(map);
  levelGreen(map, roads);
  bankField(map, field, besideRoads(map));
  // After the pavements, which would lift the ground between it and the hill.
  levelBrickLane(map, roads);
  levelLayBy(map, roads);
  levelActonsYard(map);
  return {roads, pieces: shore.pieces, field};
}

/** Every post of the ground that a road is laid by the height of. */
export function besideRoads(map: MapData): Uint8Array {
  const {roads, ground: g} = map;
  const near = new Uint8Array(g.h.length);
  for (let i = 0; i < roads.count; i++) {
    if (roads.meta.kind[i] >= ROADS.gradeBelowKind) {
      continue;
    }
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const [ax, az, bx, bz] = roads.coords.subarray(
        (roads.starts[i] + k) * 2,
        (roads.starts[i] + k) * 2 + 4,
      );
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az)) || 1;
      for (let s = 0; s <= steps; s++) {
        const u = Math.floor((ax + ((bx - ax) * s) / steps - g.x0) / g.cell);
        const v = Math.floor((az + ((bz - az) * s) / steps - g.z0) / g.cell);
        for (let j = Math.max(0, v - 1); j <= v + 2 && j < g.height; j++) {
          for (let c = Math.max(0, u - 1); c <= u + 2 && c < g.width; c++) {
            near[j * g.width + c] = 1;
          }
        }
      }
    }
  }
  return near;
}
