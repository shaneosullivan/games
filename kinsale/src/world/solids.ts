import * as THREE from "three";
import {BUMP} from "../config";

// What the camera cannot go through: the houses, the ruins and the forts.
//
// The meshes are no use for this. There are millions of triangles in them, and
// they are forgotten as soon as the graphics card has them. So each building
// is kept as its outline and a coarse picture of its roof from above: the
// outline is a smooth thing to slide along, and the roof is there to be flown
// low over, up one side and down the other.

interface P {
  x: number;
  z: number;
}

export interface Solid {
  ring: ReadonlyArray<P>;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Height of the top at a spot in it; -Infinity where there is nothing. */
  top(x: number, z: number): number;
  /** Set for something open underneath: how thick it is. */
  thick: number;
  /** Set for something with a floor on top that is not to be got on to from
   *  the side, like a boat: as far as going into it goes it is this much
   *  higher than it is to stand on. */
  guard: number;
  /** Set for a mast: people go round it, but the camera pays it no heed, or it
   *  would jump in close to them each time one came between. */
  slim: boolean;
  /** Set for a boat, which another boat does not stop dead against. */
  afloat: boolean;
  /** Set for what wheels go up, and only its sides stop them: see slides.ts. */
  ramp: boolean;
}

/** Heights in centimetres on a grid, for a roof. */
interface Roof {
  solid: Solid;
  width: number;
  height: number;
  cm: Int16Array;
}

const NONE = -32768;
const BIN = 16;

/** Gives every spot with no roof over it the height of the nearest that has.
 *  A house drawn by hand does not always fill its outline on the map, and what
 *  is left over would be a gap to slip in through. */
function spread(cm: Int16Array, width: number, height: number): void {
  const queue: Array<number> = [];
  cm.forEach((h, k) => {
    if (h !== NONE) {
      queue.push(k);
    }
  });
  for (const k of queue) {
    const i = k % width;
    for (const [to, ok] of [
      [k - 1, i > 0],
      [k + 1, i + 1 < width],
      [k - width, k >= width],
      [k + width, k + width < width * height],
    ] as const) {
      if (ok && cm[to] === NONE) {
        cm[to] = cm[k];
        queue.push(to);
      }
    }
  }
}

/** Where the camera touched something, for whoever wants to go round it. */
export interface Touch {
  /** Away from whatever was touched, level. */
  x: number;
  z: number;
  solid: Solid | null;
}

export class Solids {
  private readonly bins = new Map<number, Array<Solid>>();
  private readonly roofs = new Map<Solid, Roof>();
  private readonly near = {x: 0, z: 0, away: 0, inside: false};

  private static key(i: number, j: number): number {
    return (i + 4096) * 8192 + j + 4096;
  }

  private file(solid: Solid): void {
    for (let i = Math.floor(solid.x0 / BIN); i <= solid.x1 / BIN; i++) {
      for (let j = Math.floor(solid.z0 / BIN); j <= solid.z1 / BIN; j++) {
        const key = Solids.key(i, j);
        const bin = this.bins.get(key);
        if (bin) {
          bin.push(solid);
        } else {
          this.bins.set(key, [solid]);
        }
      }
    }
  }

  /** Something whose height is known: one number, or worked out spot by spot. */
  add(
    ring: ReadonlyArray<P>,
    top: number | ((x: number, z: number) => number),
    thick = Infinity,
    {guard = 0, slim = false, afloat = false, ramp = false} = {},
  ): Solid {
    const xs = ring.map(p => p.x);
    const zs = ring.map(p => p.z);
    const solid: Solid = {
      ring: ring.map(({x, z}) => ({x, z})),
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      z0: Math.min(...zs),
      z1: Math.max(...zs),
      top: typeof top === "number" ? () => top : top,
      thick,
      guard,
      slim,
      afloat,
      ramp,
    };
    this.file(solid);
    return solid;
  }

  /** Takes away something that was added, as it is going somewhere else. */
  remove(solid: Solid): void {
    for (let i = Math.floor(solid.x0 / BIN); i <= solid.x1 / BIN; i++) {
      for (let j = Math.floor(solid.z0 / BIN); j <= solid.z1 / BIN; j++) {
        const bin = this.bins.get(Solids.key(i, j));
        const at = bin?.indexOf(solid) ?? -1;
        if (bin && at >= 0) {
          bin.splice(at, 1);
        }
      }
    }
  }

  /** A building. How high it is comes later, from its roof: see `roofed`. */
  addBuilding(ring: ReadonlyArray<P>, thick = Infinity): void {
    const c = BUMP.roofCell;
    const solid = this.add(ring, 0, thick);
    const width = Math.ceil((solid.x1 - solid.x0) / c) + 2;
    const height = Math.ceil((solid.z1 - solid.z0) / c) + 2;
    const cm = new Int16Array(width * height).fill(NONE);
    this.roofs.set(solid, {solid, width, height, cm});
    let whole = false;
    solid.top = (x, z) => {
      if (!whole) {
        // The first anyone asks is after everything has been built.
        whole = true;
        spread(cm, width, height);
      }
      // Between the four nearest, of those that are known.
      const u = (x - solid.x0) / c;
      const v = (z - solid.z0) / c;
      const i = Math.floor(u);
      const j = Math.floor(v);
      let sum = 0;
      let share = 0;
      for (let dj = 0; dj < 2; dj++) {
        for (let di = 0; di < 2; di++) {
          const gi = i + di;
          const gj = j + dj;
          if (gi < 0 || gj < 0 || gi >= width || gj >= height) {
            continue;
          }
          const h = cm[gj * width + gi];
          if (h !== NONE) {
            const w =
              (di ? u - i : 1 - u + i) * (dj ? v - j : 1 - v + j) + 1e-4;
            sum += h * w;
            share += w;
          }
        }
      }
      return share ? sum / share / 100 : -Infinity;
    };
  }

  /** Shows every roof that has been marked, with nothing under it but house.
   *  To be asked for before anyone asks how high one is: see `spread`. */
  eachRoof(
    show: (
      x0: number,
      z0: number,
      every: number,
      width: number,
      cm: Int16Array,
      none: number,
    ) => void,
  ): void {
    for (const {solid, width, cm} of this.roofs.values()) {
      if (solid.thick === Infinity) {
        show(solid.x0, solid.z0, BUMP.roofCell, width, cm, NONE);
      }
    }
  }

  /** Marks the roofs that a mesh has in it, before it is forgotten. */
  roofed(at: Float32Array, normals: Int8Array, index: Uint32Array): void {
    if (this.roofs.size === 0) {
      return;
    }
    const c = BUMP.roofCell;
    for (let t = 0; t < index.length; t += 3) {
      // Only what looks upward: 127 is straight up.
      if (normals[index[t] * 4 + 1] < 25) {
        continue;
      }
      const a = index[t] * 3;
      const b = index[t + 1] * 3;
      const d = index[t + 2] * 3;
      const ax = at[a];
      const az = at[a + 2];
      const ux = at[b] - ax;
      const uz = at[b + 2] - az;
      const vx = at[d] - ax;
      const vz = at[d + 2] - az;
      const area = ux * vz - uz * vx;
      if (Math.abs(area) < 0.02) {
        continue;
      }
      const x0 = ax + Math.min(0, ux, vx);
      const x1 = ax + Math.max(0, ux, vx);
      const z0 = az + Math.min(0, uz, vz);
      const z1 = az + Math.max(0, uz, vz);
      for (const solid of this.around(x0, z0, x1, z1)) {
        const roof = this.roofs.get(solid);
        if (!roof) {
          continue;
        }
        const {width, height, cm} = roof;
        const i1 = Math.min(width - 1, Math.floor((x1 - solid.x0) / c));
        const j1 = Math.min(height - 1, Math.floor((z1 - solid.z0) / c));
        for (
          let j = Math.max(0, Math.ceil((z0 - solid.z0) / c));
          j <= j1;
          j++
        ) {
          for (
            let i = Math.max(0, Math.ceil((x0 - solid.x0) / c));
            i <= i1;
            i++
          ) {
            const px = solid.x0 + i * c - ax;
            const pz = solid.z0 + j * c - az;
            const s = (px * vz - pz * vx) / area;
            const r = (ux * pz - uz * px) / area;
            if (s < -0.001 || r < -0.001 || s + r > 1.001) {
              continue;
            }
            const y =
              at[a + 1] +
              (at[b + 1] - at[a + 1]) * s +
              (at[d + 1] - at[a + 1]) * r;
            const k = j * width + i;
            cm[k] = Math.max(cm[k], Math.min(32767, Math.round(y * 100)));
          }
        }
      }
    }
  }

  /** Whatever might be in a rectangle, each of them once. */
  private around(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
  ): ReadonlyArray<Solid> {
    const i0 = Math.floor(x0 / BIN);
    const i1 = Math.floor(x1 / BIN);
    const j0 = Math.floor(z0 / BIN);
    const j1 = Math.floor(z1 / BIN);
    if (i0 === i1 && j0 === j1) {
      return this.bins.get(Solids.key(i0, j0)) ?? [];
    }
    const found = new Set<Solid>();
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        for (const solid of this.bins.get(Solids.key(i, j)) ?? []) {
          found.add(solid);
        }
      }
    }
    return [...found];
  }

  /** The nearest spot on an outline, how far it is, and whether this is in
   *  it. Left in `near`, which is used again each time. */
  private look(solid: Solid, x: number, z: number): void {
    const {ring} = solid;
    const {near} = this;
    near.away = Infinity;
    near.inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i];
      const b = ring[j];
      const ex = b.x - a.x;
      const ez = b.z - a.z;
      if (a.z > z !== b.z > z && x < a.x + ((z - a.z) / ez) * ex) {
        near.inside = !near.inside;
      }
      const t = Math.min(
        1,
        Math.max(
          0,
          ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1),
        ),
      );
      const qx = a.x + ex * t;
      const qz = a.z + ez * t;
      const away = Math.hypot(x - qx, z - qz);
      if (away < near.away) {
        near.away = away;
        near.x = qx;
        near.z = qz;
      }
    }
  }

  /** The highest roof within so far of a spot; -Infinity if there is none. */
  topNear(x: number, z: number, reach: number): number {
    let best = -Infinity;
    for (const s of this.around(x - reach, z - reach, x + reach, z + reach)) {
      this.look(s, x, z);
      const {near} = this;
      if (near.inside) {
        best = Math.max(best, s.top(x, z));
      }
      if (near.away < reach) {
        best = Math.max(best, this.brink(s, x, z));
      }
    }
    return best;
  }

  /** The height just inside the edge at the spot last looked at. */
  private brink(solid: Solid, x: number, z: number): number {
    const {near} = this;
    const k =
      (near.inside ? BUMP.brink : -BUMP.brink) / Math.max(near.away, 1e-6);
    return Math.max(
      solid.top(near.x, near.z),
      solid.top(near.x + (x - near.x) * k, near.z + (z - near.z) * k),
    );
  }

  /** Pushes a ball out of one thing, the shortest way. False if it was clear
   *  of it already. */
  private pushOut(
    solid: Solid,
    p: THREE.Vector3,
    radius: number,
    touch: Touch,
  ): boolean {
    this.look(solid, p.x, p.z);
    const {near} = this;
    let nx = p.x - near.x;
    let nz = p.z - near.z;
    if (near.inside) {
      const top = solid.top(p.x, p.z) + solid.guard;
      const up = top + radius - p.y;
      const down = p.y + radius - (top - solid.thick);
      if (up <= 0 || down <= 0) {
        return false;
      }
      const side = near.away + radius;
      if (up <= side && up <= down) {
        p.y += up;
        return true;
      }
      if (down < side) {
        p.y -= down;
        return true;
      }
      const long = near.away || 1;
      nx /= -long;
      nz /= -long;
      p.x = near.x + nx * radius;
      p.z = near.z + nz * radius;
    } else {
      if (near.away >= radius || near.away < 1e-6) {
        return false;
      }
      const top = this.brink(solid, p.x, p.z) + solid.guard;
      if (top === -Infinity) {
        return false;
      }
      const over = p.y - top;
      const under = top - solid.thick - p.y;
      const level = Math.max(0, over, under);
      const away = Math.hypot(near.away, level);
      if (away >= radius) {
        return false;
      }
      // Round the edge of the eaves as well as the corners of the house.
      const by = (radius - away) / away;
      p.x += nx * by;
      p.z += nz * by;
      p.y += (over > under ? level : -level) * by;
      if (level > near.away) {
        return true;
      }
      nx /= near.away;
      nz /= near.away;
    }
    touch.x += nx;
    touch.z += nz;
    touch.solid = solid;
    return true;
  }

  /** Pushes a ball out of everything, or everything but boats or ramps. False if
   *  there is no room for it. */
  clear(
    p: THREE.Vector3,
    radius: number,
    touch: Touch,
    boats = true,
    ramps = true,
  ): boolean {
    for (let again = 0; again < 8; again++) {
      let moved = false;
      for (const s of this.around(
        p.x - radius,
        p.z - radius,
        p.x + radius,
        p.z + radius,
      )) {
        // A hair less than what it is pushed out to, or it never settles.
        if (
          (boats || !s.afloat) &&
          (ramps || !s.ramp) &&
          this.touches(s, p, radius - 0.002)
        ) {
          moved = this.pushOut(s, p, radius, touch) || moved;
        }
      }
      if (!moved) {
        return true;
      }
    }
    return false;
  }

  /** Whether a ball there would touch nothing; or nothing but masts. */
  free(p: THREE.Vector3, radius: number, slim = true): boolean {
    for (const s of this.around(
      p.x - radius,
      p.z - radius,
      p.x + radius,
      p.z + radius,
    )) {
      if ((slim || !s.slim) && this.touches(s, p, radius)) {
        return false;
      }
    }
    return true;
  }

  private readonly trial = new THREE.Vector3();
  private readonly unused: Touch = {x: 0, z: 0, solid: null};

  private touches(solid: Solid, p: THREE.Vector3, radius: number): boolean {
    return (
      p.x > solid.x0 - radius &&
      p.x < solid.x1 + radius &&
      p.z > solid.z0 - radius &&
      p.z < solid.z1 + radius &&
      this.pushOut(solid, this.trial.copy(p), radius, this.unused)
    );
  }
}

/** The ones in Kinsale. Filled in by whatever builds each thing. */
export const solids = new Solids();

/** How a walk round something is going. */
interface Walk {
  /** Which way round: 1 is to turn from +x toward +z on meeting a wall. */
  way: number;
  /** How far it has been turned from where it wants to go, that way round,
   *  in radians. Never less than nothing: at nothing it is on its way. */
  turned: number;
}

/**
 * Something that moves without going through walls.
 *
 * Nobody is stopped dead by a house. They go along it, whichever way they
 * lean, or if they lean neither way then whichever is the shorter way past.
 * It feels its way round with a hand on the wall: only letting go once it has
 * turned back as far as it was turned aside is what gets it out of the corner
 * of an L, where just sliding along each wall would leave it rocking between
 * the two.
 */
export class Glider {
  private readonly walk: Walk = {way: 0, turned: 0};
  /** No way past was found without going a long way back. */
  private shut = false;
  /** At the end of a dead end: still, until it is steered or climbs. */
  private held = false;
  /** Seconds since it touched anything. */
  private since = Infinity;
  /** Where it was going when it chose its way round. */
  private readonly chose = {x: 0, z: 0};
  private readonly touch: Touch = {x: 0, z: 0, solid: null};
  private readonly before = new THREE.Vector3();
  private readonly ghost = new THREE.Vector3();
  private readonly pretend: Walk = {way: 0, turned: 0};

  constructor(private readonly solids: Solids) {}

  /** Moves `p` by a step, or as near to it as the walls allow. `round` is
   *  whether to go round what is in the way, or only stop against it. */
  move(
    p: THREE.Vector3,
    by: THREE.Vector3,
    radius: number,
    round: boolean,
    dt: number,
  ): void {
    this.since += dt;
    const long = by.length();
    if (long < 1e-6) {
      return;
    }
    // Short enough steps that a wall cannot be stepped over.
    const steps = Math.min(
      2000,
      Math.max(1, Math.ceil(long / Math.min(0.5, radius * 0.8))),
    );
    const flat = Math.hypot(by.x, by.z) / steps;
    const dy = by.y / steps;
    for (let s = 0; s < steps; s++) {
      if (dy !== 0) {
        this.held = false;
        this.before.copy(p);
        p.y += dy;
        if (!this.solids.clear(p, radius, this.touch)) {
          p.copy(this.before);
        }
      }
      if (flat < 1e-6) {
        continue;
      }
      const dx = by.x / steps / flat;
      const dz = by.z / steps / flat;
      if (round) {
        this.go(p, dx, dz, flat, radius);
      } else {
        this.before.copy(p);
        p.x += dx * flat;
        p.z += dz * flat;
        if (!this.solids.clear(p, radius, this.touch)) {
          p.copy(this.before);
        }
      }
    }
  }

  private go(
    p: THREE.Vector3,
    dx: number,
    dz: number,
    step: number,
    radius: number,
  ): void {
    const {walk, touch, before, chose} = this;
    const veer = Math.atan2(
      chose.x * dz - chose.z * dx,
      chose.x * dx + chose.z * dz,
    );
    if (this.held) {
      if (Math.abs(veer) < BUMP.veer / 3) {
        return;
      }
      this.held = false;
      walk.way = walk.turned = 0;
    }
    if (walk.turned < 0.01) {
      // Nothing in the way, as far as it knows.
      before.copy(p);
      touch.x = touch.z = 0;
      touch.solid = null;
      p.x += dx * step;
      p.z += dz * step;
      const room = this.solids.clear(p, radius, touch);
      if (room && !touch.solid) {
        if (this.since > BUMP.forget) {
          walk.way = 0;
          this.shut = false;
        }
        return;
      }
      p.copy(before);
    }
    // A wall met on the way from another may need the other hand.
    const fresh = walk.turned < 0.01 && this.since > BUMP.anew;
    this.since = 0;
    if (walk.way === 0 || fresh || Math.abs(veer) > BUMP.veer) {
      this.choose(p, dx, dz, radius);
      chose.x = dx;
      chose.z = dz;
    }
    if (!this.feel(p, dx, dz, step, radius, walk, this.shut)) {
      this.held = true;
    }
  }

  /** One step with a hand on the wall. False if there is no step to take. */
  private feel(
    p: THREE.Vector3,
    dx: number,
    dz: number,
    step: number,
    radius: number,
    walk: Walk,
    shut: boolean,
  ): boolean {
    const {before, touch, solids} = this;
    before.copy(p);
    const from = Math.max(0, walk.turned - Math.PI / 2);
    const most = shut ? Math.PI / 2 : walk.turned + Math.PI;
    for (let a = from; a <= most; a += BUMP.feel) {
      const cos = Math.cos(a);
      const sin = Math.sin(a) * walk.way;
      const hx = dx * cos - dz * sin;
      const hz = dz * cos + dx * sin;
      const far = step * Math.max(BUMP.keep, Math.cos(walk.turned));
      p.x = before.x + hx * far;
      p.z = before.z + hz * far;
      if (solids.clear(p, radius, touch)) {
        const mx = p.x - before.x;
        const mz = p.z - before.z;
        const went = Math.hypot(mx, mz);
        const more = Math.atan2(hx * mz - hz * mx, hx * mx + hz * mz);
        const turned = a + more * walk.way;
        // Most of a step, and not back the way it came.
        if (
          went > far * 0.7 &&
          more * walk.way > -0.1 &&
          (!shut || turned < Math.PI / 2)
        ) {
          // The rest of the step, which the wall took.
          if (went < far * 0.98) {
            const x = p.x;
            const y = p.y;
            const z = p.z;
            p.x += (mx / went) * (far - went);
            p.z += (mz / went) * (far - went);
            if (!solids.clear(p, radius, touch)) {
              p.set(x, y, z);
            }
          }
          walk.turned = Math.max(0, turned);
          return true;
        }
      }
      p.copy(before);
    }
    return false;
  }

  /** Tries both ways round in its head, and takes the better. */
  private choose(
    p: THREE.Vector3,
    dx: number,
    dz: number,
    radius: number,
  ): void {
    const {touch, ghost, pretend, walk} = this;
    // Which way it leans: along the wall, as a share of all of its speed.
    touch.x = touch.z = 0;
    touch.solid = null;
    ghost.copy(p);
    ghost.x += dx * 0.3;
    ghost.z += dz * 0.3;
    this.solids.clear(ghost, radius, touch);
    const push = Math.hypot(touch.x, touch.z) || 1;
    const lean = (dx * touch.z - dz * touch.x) / push;
    let best = Infinity;
    let way = lean < 0 ? -1 : 1;
    for (const w of [1, -1]) {
      ghost.copy(p);
      pretend.way = w;
      pretend.turned = 0;
      let cost = 0;
      let back = 0;
      let clear = 0;
      const step = Math.min(0.5, radius * 0.8);
      while (cost < BUMP.lookAhead && back < BUMP.back && clear < 6) {
        if (!this.feel(ghost, dx, dz, step, radius, pretend, false)) {
          cost = Infinity;
          break;
        }
        cost += step;
        back += Math.max(0, -Math.cos(pretend.turned)) * step;
        clear = pretend.turned < 0.01 ? clear + 1 : 0;
      }
      if (cost >= BUMP.lookAhead || back >= BUMP.back) {
        continue;
      }
      cost += back * 3;
      if (lean * w > BUMP.lean) {
        cost *= BUMP.favour;
      }
      if (w === walk.way) {
        cost *= BUMP.steady;
      }
      if (cost < best) {
        best = cost;
        way = w;
      }
    }
    this.shut = best === Infinity;
    if (way !== walk.way) {
      walk.turned = 0;
    }
    walk.way = way;
  }

  /** Puts it down somewhere new, clear of whatever is there. */
  settle(p: THREE.Vector3, radius: number): void {
    this.since = Infinity;
    this.held = this.shut = false;
    this.walk.way = this.walk.turned = 0;
    if (!this.solids.clear(p, radius, this.touch)) {
      p.y = Math.max(p.y, this.solids.topNear(p.x, p.z, radius) + radius);
    }
  }
}
