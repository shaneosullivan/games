import * as THREE from "three";
import {FLIES, HOOP, UNREFLECTED} from "../config";
import type {Hoop, Swarm} from "./lake";

/**
 * What there is to jump through for points: hoops hanging in the gaps, and
 * swarms of flies.
 *
 * The flies are not detailed, as the plan says — a cloud of dark specks
 * buzzing about one spot, which is what a swarm over a lake looks like from
 * a few strides off anyway.
 */

export interface HoopThing {
  data: Hoop;
  mesh: THREE.Mesh;
  /** Through it already: it has paid out, and shows it. */
  taken: boolean;
  /** Which side of it the frog was on last step, for telling when it goes
   *  through. */
  side: number;
}

export interface SwarmThing {
  data: Swarm;
  points: THREE.Points;
  /** Seconds since it was caught, or null; caught, it scatters. */
  caught: number | null;
  /** Each fly's own orbit, so they buzz rather than drift together. */
  orbits: Array<{a: number; b: number; c: number; s: number}>;
}

const gold = new THREE.MeshStandardMaterial({
  color: 0xe8b33a,
  metalness: 0.7,
  roughness: 0.3,
  emissive: 0x3a2400,
});
const done = new THREE.MeshStandardMaterial({
  color: 0x8fe36b,
  metalness: 0.3,
  roughness: 0.4,
  emissive: 0x1d3a10,
});

export function makeHoops(
  scene: THREE.Scene,
  hoops: Array<Hoop>,
): Array<HoopThing> {
  const geometry = new THREE.TorusGeometry(HOOP.radius, HOOP.thick, 14, 56);
  return hoops.map(data => {
    const mesh = new THREE.Mesh(geometry, gold);
    mesh.position.set(data.x, data.y, data.z);
    // A torus lies in its own xy plane, so it already faces along z: turn
    // it to face the way across the gap.
    mesh.rotation.y = data.facing;
    mesh.castShadow = true;
    scene.add(mesh);
    return {data, mesh, taken: false, side: 0};
  });
}

/** Back to gold, to be taken again. */
export function resetHoop(hoop: HoopThing): void {
  hoop.taken = false;
  hoop.mesh.material = gold;
}

export function takeHoop(hoop: HoopThing): void {
  hoop.taken = true;
  hoop.mesh.material = done;
}

/** Which side of a hoop's plane a point is: the way across is positive. */
export function sideOf(hoop: HoopThing, p: THREE.Vector3): number {
  const f = hoop.data.facing;
  return (
    (p.x - hoop.data.x) * -Math.sin(f) + (p.z - hoop.data.z) * -Math.cos(f)
  );
}

/** Whether a point is inside a hoop's ring, measured in its plane. */
export function insideHoop(hoop: HoopThing, p: THREE.Vector3): boolean {
  const f = hoop.data.facing;
  const across =
    (p.x - hoop.data.x) * Math.cos(f) - (p.z - hoop.data.z) * Math.sin(f);
  const up = p.y - hoop.data.y;
  return Math.hypot(across, up) < HOOP.radius - HOOP.thick;
}

export function makeSwarms(
  scene: THREE.Scene,
  swarms: Array<Swarm>,
  rng: () => number,
): Array<SwarmThing> {
  const material = new THREE.PointsMaterial({
    color: 0x1a1a16,
    size: 0.05,
    sizeAttenuation: true,
    transparent: true,
    // Round: points are square otherwise, and a fly passing the camera was
    // a black block.
    map: speck(),
    alphaTest: 0.3,
    depthWrite: false,
  });
  return swarms.map(data => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(FLIES.count * 3), 3),
    );
    const points = new THREE.Points(geometry, material.clone());
    points.layers.set(UNREFLECTED);
    points.position.set(data.x, data.y, data.z);
    points.frustumCulled = false;
    scene.add(points);
    const orbits = Array.from({length: FLIES.count}, () => ({
      a: rng() * 6.28,
      b: rng() * 6.28,
      c: rng() * 6.28,
      s: 2 + rng() * 5,
    }));
    return {data, points, caught: null, orbits};
  });
}

/** Moves every fly in a swarm: buzzing about its middle, or scattering out
 *  and fading once caught. */
export function buzz(swarm: SwarmThing, time: number, dt: number): void {
  const at = swarm.points.geometry.getAttribute(
    "position",
  ) as THREE.BufferAttribute;
  if (swarm.caught !== null) {
    swarm.caught += dt;
  }
  const out = swarm.caught === null ? 1 : 1 + swarm.caught * 6;
  swarm.orbits.forEach((o, i) => {
    const t = time * o.s;
    at.setXYZ(
      i,
      Math.sin(t + o.a) * FLIES.spread * out * Math.cos(o.b),
      Math.sin(t * 1.3 + o.b) * FLIES.spread * 0.6 * out,
      Math.cos(t * 0.9 + o.c) * FLIES.spread * out * Math.sin(o.a + 1),
    );
  });
  at.needsUpdate = true;
  const material = swarm.points.material as THREE.PointsMaterial;
  material.opacity = swarm.caught === null ? 1 : Math.max(0, 1 - swarm.caught);
  swarm.points.visible = material.opacity > 0;
}

/** A soft round dot, for a fly. */
function speck(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const g = canvas.getContext("2d");
  if (g) {
    const dot = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    dot.addColorStop(0, "rgba(255,255,255,1)");
    dot.addColorStop(0.6, "rgba(255,255,255,0.9)");
    dot.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = dot;
    g.fillRect(0, 0, 32, 32);
  }
  return new THREE.CanvasTexture(canvas);
}
