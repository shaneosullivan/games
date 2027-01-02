import * as THREE from "three";
import {HARBOUR, type Quality} from "../config";
import {MeshBuilder, Paint, UP, rng} from "../render/builder";
import {townMaterial} from "../render/lit";
import {LAYER} from "../render/surfaces";
import {Berth, Moored, buildBoats} from "./boats";
import {decks} from "./decks";
import {onLedges} from "./dockBeach";
import {MapData, heightAt, inGround} from "./mapData";

// The working edge of the town: piers and quays, slipways, the marinas'
// floating pontoons, and the boats.

export interface Harbour {
  group: THREE.Group;
  /** Every boat there is, for going off in. */
  boats: ReadonlyArray<Moored>;
  /** See `buildBoats`. */
  thinOut(eye: THREE.Vector3, metres: number): void;
}

/** The berths with room for a boat of any size in them. Where two pontoons
 *  meet, one from each side of the corner would lie across the other, or over
 *  the boards that people walk on. One that is tied up has open water ahead of
 *  it as well, or it could never be sailed out of there. */
function roomy(berths: ReadonlyArray<Berth>): Array<Berth> {
  const {long, beam} = HARBOUR.largest;
  const {fairway} = HARBOUR;
  const taken: Array<readonly [number, number]> = [];
  const lanes: Array<readonly [number, number]> = [];
  const far = (
    from: ReadonlyArray<readonly [number, number]>,
    to: ReadonlyArray<readonly [number, number]>,
    least: number,
  ): boolean =>
    from.every(([x, z]) =>
      to.every(([ox, oz]) => Math.hypot(ox - x, oz - z) >= least),
    );
  return berths.filter(({x, z, heading, tied}) => {
    const [ax, az] = [Math.cos(heading), -Math.sin(heading)];
    const line: Array<readonly [number, number]> = [];
    for (let d = 1; d <= long; d += 1.5) {
      const u = tied ? d : d - long / 2;
      line.push([x + ax * u, z + az * u]);
    }
    const lane = (tied ? [0.25, 0.5, 0.75, 1] : []).map(
      (k): readonly [number, number] => [
        x + ax * (long + k * fairway.long),
        z + az * (long + k * fairway.long),
      ],
    );
    const free =
      [...line, ...lane].every(([px, pz]) =>
        [-0.5, 0, 0.5].every(
          s => decks.top(px - az * s * beam, pz + ax * s * beam, 3) < 0,
        ),
      ) &&
      far(line, taken, beam) &&
      far(line, lanes, fairway.wide) &&
      far(lane, taken, fairway.wide);
    if (free) {
      taken.push(...line);
      lanes.push(...lane);
    }
    return free;
  });
}

export function buildHarbour(map: MapData, beyond: Quality["far"]): Harbour {
  const group = new THREE.Group();
  const b = new MeshBuilder();
  const g = map.ground;
  const {piers} = map;
  const stone = new Paint(HARBOUR.pierColor, LAYER.ashlar);
  const stoneSide = stone.clone().multiplyScalar(0.8);
  const deck = new Paint(HARBOUR.pontoonColor, LAYER.planks);
  const random = rng(515);
  const berths: Array<Berth> = [];

  for (let i = 0; i < piers.count; i++) {
    const start = piers.starts[i];
    const n = piers.counts[i];
    const pts: Array<THREE.Vector2> = [];
    for (let k = 0; k < n; k++) {
      pts.push(
        new THREE.Vector2(
          piers.coords[(start + k) * 2],
          piers.coords[(start + k) * 2 + 1],
        ),
      );
    }
    const closed = piers.meta.closed[i];

    if (closed === 1) {
      // Mapped as an area: a solid block from the sea bed to the quay top.
      const top = HARBOUR.pierTop;
      for (let k = 0; k < n; k++) {
        const p = pts[k];
        const q = pts[(k + 1) % n];
        const len = p.distanceTo(q) || 1;
        b.quad(
          new THREE.Vector3(p.x, -6, p.y),
          new THREE.Vector3(q.x, -6, q.y),
          new THREE.Vector3(q.x, top, q.y),
          new THREE.Vector3(p.x, top, p.y),
          {x: (q.y - p.y) / len, y: 0, z: -(q.x - p.x) / len},
          stoneSide,
        );
      }
      for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) {
        const [p, q, r] = f.map(
          k => new THREE.Vector3(pts[k].x, top, pts[k].y),
        );
        b.tri(p, q, r, UP, stone);
        decks.tri(p, q, r);
      }
      continue;
    }

    // Mapped as a line. Whether it is a stone pier or a floating pontoon the
    // map does not say, but the ground does: a pontoon is out over water for
    // its whole length, a pier starts on the shore.
    let wet = 0;
    for (const p of pts) {
      if (heightAt(g, p.x, p.y) < -0.8) {
        wet++;
      }
    }
    const slip = closed === 2;
    const pontoon = !slip && wet >= n - 1 && n >= 2;
    const half =
      (slip
        ? HARBOUR.slipWidth
        : pontoon
          ? HARBOUR.pontoonWidth
          : HARBOUR.pierWidth) / 2;
    for (let k = 0; k + 1 < n; k++) {
      const p = pts[k];
      const q = pts[k + 1];
      const len = p.distanceTo(q);
      if (len < 0.3) {
        continue;
      }
      const dx = (q.x - p.x) / len;
      const dz = (q.y - p.y) / len;
      if (slip) {
        // A ramp into the water: it follows the shore down and carries on a
        // little way under.
        const y0 = Math.max(-1.2, heightAt(g, p.x, p.y)) + 0.2;
        const y1 = Math.max(-1.2, heightAt(g, q.x, q.y)) + 0.2;
        const c = (v: THREE.Vector2, y: number, s: number): THREE.Vector3 =>
          new THREE.Vector3(v.x - dz * half * s, y, v.y + dx * half * s);
        const ramp = [
          c(p, y0, 1),
          c(q, y1, 1),
          c(q, y1, -1),
          c(p, y0, -1),
        ] as const;
        b.quad(...ramp, UP, stone);
        decks.quad(...ramp);
        continue;
      }
      const top = pontoon ? HARBOUR.pontoonTop : HARBOUR.pierTop;
      const end = pontoon ? 0 : half / 2;
      const corner = (v: THREE.Vector2, on: number, s: number): THREE.Vector3 =>
        new THREE.Vector3(
          v.x + dx * on - dz * half * s,
          top,
          v.y + dz * on + dx * half * s,
        );
      decks.quad(
        corner(p, -end, 1),
        corner(q, end, 1),
        corner(q, end, -1),
        corner(p, -end, -1),
      );
      b.box(
        (p.x + q.x) / 2,
        pontoon ? -0.3 : -6,
        (p.y + q.y) / 2,
        dx,
        dz,
        len + (pontoon ? 0 : half),
        half * 2,
        top + (pontoon ? 0.3 : 6),
        pontoon ? deck.clone().multiplyScalar(0.75) : stoneSide,
        pontoon ? deck : stone,
      );
      if (pontoon) {
        // Boats stern-in along both sides.
        for (let d = HARBOUR.berth / 2; d < len; d += HARBOUR.berth) {
          for (const side of [-1, 1]) {
            if (random() < 0.2) {
              continue;
            }
            const off = half + 5.2;
            const x = p.x + dx * d - dz * off * side;
            const z = p.y + dz * d + dx * off * side;
            if (heightAt(g, x, z) < -1.5) {
              const near = half + HARBOUR.berthGap;
              berths.push({
                x: p.x + dx * d - dz * near * side,
                z: p.y + dz * d + dx * near * side,
                heading: Math.atan2(dz * side, -dx * side) + Math.PI / 2,
                mast: random() < 0.78,
                tied: true,
              });
            }
          }
        }
      }
    }
  }

  // Moorings: scattered through the sheltered water, never too close
  // together, every boat lying head to the same wind.
  const box = HARBOUR.mooringBox;
  const {wind} = HARBOUR;
  const taken: Array<[number, number]> = [];
  for (let t = 0; t < 30000 && taken.length < HARBOUR.moorings; t++) {
    const x = box.x0 + random() * (box.x1 - box.x0);
    const z = box.z0 + random() * (box.z1 - box.z0);
    if (!inGround(g, x, z)) {
      continue;
    }
    const depth = heightAt(g, x, z);
    if (depth < HARBOUR.mooringDepth[0] || depth > HARBOUR.mooringDepth[1]) {
      continue;
    }
    if (
      onLedges(x, z) ||
      taken.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < HARBOUR.mooringGap)
    ) {
      continue;
    }
    taken.push([x, z]);
    berths.push({
      x,
      z,
      heading: wind + (random() - 0.5) * 0.5,
      mast: random() < 0.7,
      tied: false,
    });
  }

  const {at, heading, clear} = HARBOUR.liner;
  const [x, z] = at;
  const others = roomy(berths).filter(
    b => Math.hypot(b.x - x, b.z - z) > clear,
  );
  const {meshes, boats, thinOut} = buildBoats(
    [...others, {x, z, heading, mast: true, tied: false, liner: true}],
    beyond,
  );
  group.add(b.tiles(townMaterial()), ...meshes);
  return {group, boats, thinOut};
}
