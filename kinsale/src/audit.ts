import {PATHS} from "./config";
import type {Buildings} from "./world/buildings";
import {townness} from "./world/buildings";
import type {Greenery} from "./world/greenery";
import {BUILDING_KINDS, MapData, heightAt} from "./world/mapData";
import {doorPaths} from "./world/paths";
import type {Streets} from "./world/streets";

/** One thing wrong, and where to look at it. */
export interface Fault {
  id: number;
  x: number;
  z: number;
  by: number;
}

/**
 * Goes over the whole finished map for things that could not be so: houses in
 * the air or in the ground, doors with no way to them, buildings in the road,
 * in the sea or in each other. Quicker and more honest than flying round
 * looking. Only in dev builds, from the console: `kinsale.audit()` gives the
 * faults of each kind, worst first.
 */
export function audit(
  map: MapData,
  buildings: Buildings,
  streets: Streets,
  greenery: Greenery,
): Record<string, Array<Fault>> {
  const g = map.ground;
  const shapes = map.buildings;
  const found: Record<string, Array<Fault>> = {
    raised: [],
    sunken: [],
    tallBase: [],
    noWayIn: [],
    inRoad: [],
    inSea: [],
    overlapping: [],
    oneColourBlock: [],
    sameAsNextDoor: [],
    steepRoad: [],
    treeInTheWay: [],
    treeOffGround: [],
  };
  const paths = new Map(doorPaths(map).map(p => [p.building, p]));
  const facts = buildings.index;

  const ringOf = (i: number): Array<[number, number]> =>
    Array.from({length: shapes.counts[i]}, (_, k) => [
      shapes.coords[(shapes.starts[i] + k) * 2],
      shapes.coords[(shapes.starts[i] + k) * 2 + 1],
    ]);
  const within = (
    ring: Array<[number, number]>,
    x: number,
    z: number,
  ): boolean => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[j];
      if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) {
        inside = !inside;
      }
    }
    return inside;
  };

  const near = new Map<string, Array<number>>();
  facts.forEach((f, n) => {
    const key = `${Math.floor(f.x / 40)},${Math.floor(f.z / 40)}`;
    near.set(key, [...(near.get(key) ?? []), n]);
  });

  facts.forEach((f, n) => {
    const i = f.at;
    const id = shapes.meta.id[i];
    const kind = BUILDING_KINDS[shapes.meta.kind[i]] ?? "yes";
    const put = (what: string, by: number): void => {
      found[what].push({id, x: Math.round(f.x), z: Math.round(f.z), by});
    };
    const ring = ringOf(i);
    const path = paths.get(i);
    const plain = kind !== "ruins" && kind !== "shed";

    if (path && plain) {
      // The ground a stride outside the front door.
      const [dx, dz] = path.along;
      const [x, z] = path.door;
      const side = within(ring, x + dz * 0.5, z - dx * 0.5) ? -1 : 1;
      const spot = streets.at(x + dz * side, z - dx * side);
      const step =
        spot && spot.d < spot.pave
          ? spot.y
          : heightAt(g, x + dz * side, z - dx * side);
      if (f.floor - step > 0.9 && !f.view) {
        put("raised", f.floor - step);
      }
      // With a view, the street door is on the top floor.
      if (step - f.floor > 0.6 && !f.view) {
        put("sunken", step - f.floor);
      }
    }
    if (plain && f.floor - f.lo > 3.2) {
      put("tallBase", f.floor - f.lo);
    }
    // Nobody goes in at the door of a tank, or of a glasshouse.
    const doorless =
      ["tank", "greenhouse", "roof"].includes(kind) || ring.length > 15;
    if (plain && !doorless && (!path || path.through)) {
      put("noWayIn", path?.gap ?? PATHS.longest);
    }
    if (f.lo < 0.35) {
      put("inSea", 0.35 - f.lo);
    }

    // How much of it is on the road, from a sprinkling of spots inside.
    let on = 0;
    let all = 0;
    const others = [-1, 0, 1].flatMap(a =>
      [-1, 0, 1].flatMap(c => {
        const key = `${Math.floor(f.x / 40) + a},${Math.floor(f.z / 40) + c}`;
        return near.get(key) ?? [];
      }),
    );
    const rings = others
      .filter(o => o > n)
      .map(o => ({o, r: ringOf(facts[o].at)}));
    const shared = new Map<number, number>();
    const xs = ring.map(p => p[0]);
    const zs = ring.map(p => p[1]);
    for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x += 1) {
      for (let z = Math.min(...zs) + 0.5; z < Math.max(...zs); z += 1) {
        if (!within(ring, x, z)) {
          continue;
        }
        all++;
        const spot = streets.at(x, z);
        if (spot && spot.d < -0.3) {
          on++;
        }
        for (const {o, r} of rings) {
          if (within(r, x, z)) {
            shared.set(o, (shared.get(o) ?? 0) + 1);
          }
        }
      }
    }
    if (on > 4 && all > 0) {
      put("inRoad", on);
    }
    for (const much of shared.values()) {
      if (much > 6) {
        put("overlapping", much);
      }
    }

    if (townness(f.x, f.z) > 0.25 && plain) {
      // One that was looked at is the colour it is.
      if (all > 260 && f.houses === 1 && f.home && !f.seen) {
        put("oneColourBlock", all);
      }
      for (const o of others) {
        const next = facts[o];
        if (
          o > n &&
          next.home &&
          f.home &&
          !(f.seen && next.seen) &&
          next.colour === f.colour &&
          Math.hypot(next.x - f.x, next.z - f.z) < 14
        ) {
          put("sameAsNextDoor", 1);
        }
      }
    }
  });

  const {roads} = map;
  for (let i = 0; i < roads.count; i++) {
    if ((roads.meta.flags[i] & 1) === 1 || roads.meta.kind[i] > 4) {
      continue;
    }
    for (let k = 0; k + 1 < roads.counts[i]; k++) {
      const s = (roads.starts[i] + k) * 2;
      const [ax, az, bx, bz] = roads.coords.subarray(s, s + 4);
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.round(len / 10));
      let last = streets.at(ax, az)?.y ?? heightAt(g, ax, az);
      for (let q = 1; q <= steps; q++) {
        const x = ax + ((bx - ax) * q) / steps;
        const z = az + ((bz - az) * q) / steps;
        const y = streets.at(x, z)?.y ?? heightAt(g, x, z);
        const grade = Math.abs(y - last) / Math.max(4, len / steps);
        if (grade > 0.3) {
          found.steepRoad.push({
            id: i,
            x: Math.round(x),
            z: Math.round(z),
            by: grade,
          });
        }
        last = y;
      }
    }
  }

  for (let i = 0; i * 3 < greenery.spots.length; i++) {
    const [x, y, z] = greenery.spots.subarray(i * 3, i * 3 + 3);
    const t = {x, y, z};
    const put = (what: string, by: number): void => {
      found[what].push({id: i, x: Math.round(t.x), z: Math.round(t.z), by});
    };
    const off = Math.abs(t.y - heightAt(g, t.x, t.z));
    if (off > 0.4) {
      put("treeOffGround", off);
    }
    const spot = streets.at(t.x, t.z);
    if (spot && spot.d < 0.2) {
      put("treeInTheWay", -spot.d);
    }
    for (const n of near.get(
      `${Math.floor(t.x / 40)},${Math.floor(t.z / 40)}`,
    ) ?? []) {
      if (within(ringOf(facts[n].at), t.x, t.z)) {
        put("treeInTheWay", 5);
      }
    }
  }

  for (const list of Object.values(found)) {
    list.sort((a, b) => b.by - a.by);
    for (const f of list) {
      f.by = Math.round(f.by * 10) / 10;
    }
  }
  return found;
}
