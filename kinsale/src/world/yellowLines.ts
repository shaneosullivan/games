import * as THREE from "three";
import {breathe} from "../core/breathe";
import {STREETS} from "../config";
import {MeshBuilder, UP} from "../render/builder";
import {SURFACE_GLSL, dress} from "../render/lit";
import {LAYER, Surfaces} from "../render/surfaces";

// The two yellow lines along the kerbs of the old streets.
//
// They were once painted by the street's own shader, from how far each corner
// of its triangles is from the kerb. But those are metres across and a street
// is only a few wide, so many reach over the middle of it, where that distance
// stops growing and starts to shrink: and the lines went in zigzags, with
// spikes out across the road. So the way they run is followed exactly, a few
// centimetres of kerb at a time, and they are laid along that as a ribbon.

/** What a spot on a road needs to say for itself, from `measure`. */
interface Asked {
  d: number;
  lines: number;
}

export interface Kerbside<S extends Asked> {
  /** Fills in what the road is doing at a spot; false if there is none. */
  measure(x: number, z: number, out: S): boolean;
  /** Something for it to fill in. */
  spot: S;
  /** The height of the street as it is drawn, which between its corners is
   *  not quite the height it was meant to be. */
  lie(x: number, z: number): number;
  /** The squares to look in, by their low corners, and how wide they are. */
  squares: Iterable<readonly [number, number]>;
  wide: number;
}

interface Dot {
  x: number;
  z: number;
}

/** Follows the line that is `STREETS.yellow.inset` in from the kerbs. */
function follow<S extends Asked>(k: Kerbside<S>): Array<Array<Dot>> {
  const {inset, fine} = STREETS.yellow;
  const f = (x: number, z: number): number =>
    (k.measure(x, z, k.spot) ? k.spot.d : STREETS.reach) + inset;
  const dots = new Map<number, Dot>();
  const joins = new Map<number, Array<number>>();
  const join = (a: number, b: number): void => {
    for (const [p, q] of [
      [a, b],
      [b, a],
    ]) {
      const known = joins.get(p);
      if (known) {
        known.push(q);
      } else {
        joins.set(p, [q]);
      }
    }
  };
  const PER = 4;
  const across = PER * fine;
  const parts = Math.round(k.wide / across);
  const values = new Float64Array((PER + 1) ** 2);
  const SPAN = 2 ** 17;
  const HALF = SPAN / 2;

  /** Where the line goes over one side of a little triangle, if it does: the
   *  same dot, by number, for the triangle on the other side of it. */
  const over = (
    i: number,
    j: number,
    kind: number,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    fa: number,
    fb: number,
  ): number => {
    const id = ((j + HALF) * SPAN + i + HALF) * 3 + kind;
    if (!dots.has(id)) {
      let lo = 0;
      let hi = 1;
      const rising = fa <= 0;
      let t = fa / (fa - fb);
      for (let again = 0; again < 6; again++) {
        const v = f(ax + (bx - ax) * t, az + (bz - az) * t);
        if (Math.abs(v) < 0.002) {
          break;
        }
        if (v <= 0 === rising) {
          lo = t;
        } else {
          hi = t;
        }
        t = (lo + hi) / 2;
      }
      dots.set(id, {x: ax + (bx - ax) * t, z: az + (bz - az) * t});
    }
    return id;
  };

  for (const [x0, z0] of k.squares) {
    for (let part = 0; part < parts * parts; part++) {
      const px = x0 + (part % parts) * across;
      const pz = z0 + Math.floor(part / parts) * across;
      // Too far from the line for it to come in here at all.
      if (Math.abs(f(px + across / 2, pz + across / 2)) > across) {
        continue;
      }
      for (let n = 0; n < values.length; n++) {
        values[n] = f(
          px + (n % (PER + 1)) * fine,
          pz + Math.floor(n / (PER + 1)) * fine,
        );
      }
      const i0 = Math.round(px / fine);
      const j0 = Math.round(pz / fine);
      for (let c = 0; c < PER * PER; c++) {
        const i = c % PER;
        const j = Math.floor(c / PER);
        const n = j * (PER + 1) + i;
        const [a, b, d, e] = [
          values[n],
          values[n + 1],
          values[n + PER + 1],
          values[n + PER + 2],
        ];
        const x = px + i * fine;
        const z = pz + j * fine;
        const [u, v] = [i0 + i, j0 + j];
        const [X, Z] = [x + fine, z + fine];
        const cut = (p: number, q: number): boolean => p <= 0 !== q <= 0;
        const slant = cut(b, d) ? over(u, v, 2, X, z, x, Z, b, d) : -1;
        const first = [
          cut(a, b) ? over(u, v, 0, x, z, X, z, a, b) : -1,
          cut(a, d) ? over(u, v, 1, x, z, x, Z, a, d) : -1,
          slant,
        ].filter(id => id >= 0);
        const second = [
          cut(d, e) ? over(u, v + 1, 0, x, Z, X, Z, d, e) : -1,
          cut(b, e) ? over(u + 1, v, 1, X, z, X, Z, b, e) : -1,
          slant,
        ].filter(id => id >= 0);
        for (const pair of [first, second]) {
          if (pair.length === 2) {
            join(pair[0], pair[1]);
          }
        }
      }
    }
  }

  // End to end: from the loose ends first, and then whatever goes in a ring.
  const used = new Set<number>();
  const runs: Array<Array<Dot>> = [];
  const walk = (from: number): void => {
    const run: Array<Dot> = [];
    let at: number | undefined = from;
    while (at !== undefined) {
      used.add(at);
      run.push(dots.get(at)!);
      at = joins.get(at)!.find(id => !used.has(id));
    }
    if (joins.get(from)!.length > 1 && run.length > 2) {
      run.push(run[0]);
    }
    runs.push(run);
  };
  for (const loose of [true, false]) {
    for (const [id, to] of joins) {
      if (!used.has(id) && (to.length === 1 || !loose)) {
        walk(id);
      }
    }
  }
  return runs;
}

/** The same line in even steps, with the corners taken off it. */
function eased(run: ReadonlyArray<Dot>): Array<Dot> {
  const {step, ease} = STREETS.yellow;
  let long = 0;
  for (let k = 1; k < run.length; k++) {
    long += Math.hypot(run[k].x - run[k - 1].x, run[k].z - run[k - 1].z);
  }
  const steps = Math.max(1, Math.round(long / step));
  const each = long / steps;
  let out: Array<Dot> = [run[0]];
  let gone = 0;
  for (let k = 1; k < run.length; k++) {
    const [p, q] = [run[k - 1], run[k]];
    const l = Math.hypot(q.x - p.x, q.z - p.z);
    while (out.length < steps && gone + l >= out.length * each) {
      const t = (out.length * each - gone) / l;
      out.push({x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t});
    }
    gone += l;
  }
  out.push(run[run.length - 1]);
  for (let again = 0; again < ease; again++) {
    out = out.map((p, k) => {
      const [a, b] = [out[k - 1], out[k + 1]];
      return a && b
        ? {x: (a.x + p.x * 2 + b.x) / 4, z: (a.z + p.z * 2 + b.z) / 4}
        : p;
    });
  }
  return out;
}

export async function buildYellowLines<S extends Asked>(
  kerbside: Kerbside<S>,
  stacks: Surfaces,
): Promise<THREE.Object3D> {
  const {inset, ribbon, proud, shortest, step} = STREETS.yellow;
  const {measure, spot, lie} = kerbside;
  const b = new MeshBuilder({cell: 360, castShadow: false, measured: true});
  const white = new THREE.Color(1, 1, 1);
  const linesAt = (p: Dot): number =>
    measure(p.x, p.z, spot) ? spot.lines : 0;
  for (const run of follow(kerbside)) {
    await breathe();
    const line = eased(run);
    const strength = line.map(linesAt);
    if (line.length * step < shortest) {
      continue;
    }
    /** The way it runs at a dot, by the dots on each side of it. */
    const way = (k: number): Dot => {
      const p = line[Math.max(0, k - 1)];
      const q = line[Math.min(line.length - 1, k + 1)];
      const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      return {x: (q.x - p.x) / l, z: (q.z - p.z) / l};
    };
    // Which side of it the kerb is: the same all the way along.
    const m = line.length >> 1;
    const mid = way(m);
    const dAt = (s: number): number =>
      measure(line[m].x - mid.z * s, line[m].z + mid.x * s, spot)
        ? spot.d
        : STREETS.reach;
    const out = dAt(0.1) > dAt(-0.1) ? 1 : -1;
    const corner = (k: number, side: number): number => {
      const w = way(k);
      const x = line[k].x - w.z * out * side * ribbon;
      const z = line[k].z + w.x * out * side * ribbon;
      b.wall(0, 0, strength[k], 0);
      return b.point({x, y: lie(x, z) + proud, z}, UP, white, [
        inset - side * ribbon,
        k * step,
      ]);
    };
    // A bit at a time, as a sheet may not run on out of its square.
    const BIT = 32;
    for (let from = 0; from + 1 < line.length; from += BIT) {
      const to = Math.min(line.length - 1, from + BIT);
      if (!strength.slice(from, to + 1).some(s => s > 0.7)) {
        continue;
      }
      b.on(line[from].x, line[from].z);
      let near = corner(from, 1);
      let far = corner(from, -1);
      for (let k = from + 1; k <= to; k++) {
        const nextNear = corner(k, 1);
        const nextFar = corner(k, -1);
        if (out > 0) {
          b.face(near, nextNear, far);
          b.face(far, nextNear, nextFar);
        } else {
          b.face(near, far, nextNear);
          b.face(far, nextFar, nextNear);
        }
        near = nextNear;
        far = nextFar;
      }
    }
  }
  return b.tiles(paint(stacks));
}

/** `uv` is metres in from the kerb, and along it. */
function paint(stacks: Surfaces): THREE.MeshStandardMaterial {
  const {lines, thick, color} = STREETS.yellow;
  const c = new THREE.Color(color);
  return dress(
    new THREE.MeshStandardMaterial({
      transparent: true,
      depthWrite: false,
      // Closer than the street, which is itself pulled closer by one.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
    {
      whole: true,
      uniforms: {
        surfaceColour: {value: stacks.colour},
        surfaceRelief: {value: stacks.relief},
      },
      packed: true,
      vertexPars: "attribute vec4 aux; varying vec3 vPaint;",
      vertex: "vPaint = vec3(uv, aux.z);",
      fragmentPars: /* glsl */ `
        varying vec3 vPaint;
        ${SURFACE_GLSL}
        // How much of this pixel one line covers: so that far off, where it is
        // thinner than a pixel, it grows faint and does not break up.
        float covered(float off, float px) {
          return clamp((${(thick / 2).toFixed(3)} - abs(off)) / px + 0.5, 0.0, 1.0) * min(1.0, ${thick.toFixed(3)} / px);
        }`,
      colour: /* glsl */ `
        float px = max(fwidth(vPaint.x), 0.004);
        float on = max(covered(vPaint.x - ${lines[0].toFixed(3)}, px), covered(vPaint.x - ${lines[1].toFixed(3)}, px));
        // Scuffed by tyres, but never clean away.
        vec3 mid = texture(surfaceColour, vec3(vWorld.xz * 0.13, ${LAYER.noise}.0)).rgb;
        vec3 grit = texture(surfaceColour, vec3(vWorld.xz * 0.9, ${LAYER.noise}.0)).rgb;
        on *= smoothstep(0.75, 0.9, vPaint.z) * mix(0.68, 0.95, smoothstep(0.2, 0.5, mid.b + 0.25 * mid.r));
        diffuseColor.rgb = vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * (0.8 + 0.3 * grit.r);
        diffuseColor.a = on;
        if (on < 0.01) discard;`,
      rough: "roughnessFactor = 0.8;",
    },
  );
}
