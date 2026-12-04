import * as THREE from "three";
import {SHORE} from "../config";
import {type Shore, seeded, shoreAt} from "./lake";

/**
 * The land round the lake: a strip of pebbly beach at the water's edge,
 * grass behind it, and wooded hills rising away into the distance, so you
 * can see you are on a lake and see where it ends.
 *
 * One mesh, built in rings out from the shore at every angle round it, with
 * the colour in the vertices; the trees one instanced mesh of trunks and one
 * of crowns. Lit like everything else.
 */
export function makeShore(scene: THREE.Scene, shore: Shore): void {
  const rng = seeded(77);
  // How far out from the water's edge each ring of the land is: close
  // together at the beach, where the shape matters, far apart in the hills.
  const rings = [-4, -1.5, 0, 1, 2.5, 5, 9, 16, 28, 45, 70, 105, 150, 210, 290];
  rings.push(SHORE.back);
  const round = SHORE.samples * 2;
  const positions: Array<number> = [];
  const colours: Array<number> = [];
  const index: Array<number> = [];
  const colour = new THREE.Color();
  const sand = new THREE.Color(0x8f8165);
  const wet = new THREE.Color(0x4e4636);
  const grass = new THREE.Color(0x5f8a3a);
  const wood = new THREE.Color(0x2e4f2a);
  const rock = new THREE.Color(0x6d6a5e);
  for (const out of rings) {
    for (let j = 0; j < round; j++) {
      const a = (j / round) * Math.PI * 2;
      const r = shoreAt(shore, a) + out + (out > 1 ? (rng() - 0.5) * 1.5 : 0);
      const x = shore.x + Math.cos(a) * r;
      const z = shore.z + Math.sin(a) * r;
      const y = heightAt(out, a);
      positions.push(x, y, z);
      if (out < 0) {
        colour.copy(wet);
      } else if (out < 2.5) {
        colour.copy(sand).lerp(wet, rng() * 0.3);
      } else if (out < 9) {
        colour.copy(grass).lerp(sand, rng() * 0.25);
      } else if (y > SHORE.hills * 0.75) {
        colour.copy(wood).lerp(rock, 0.5 + rng() * 0.3);
      } else {
        colour.copy(wood).lerp(grass, rng() * 0.35);
      }
      colours.push(colour.r, colour.g, colour.b);
    }
  }
  for (let k = 0; k < rings.length - 1; k++) {
    for (let j = 0; j < round; j++) {
      const a = k * round + j;
      const b = k * round + ((j + 1) % round);
      const c = (k + 1) * round + j;
      const d = (k + 1) * round + ((j + 1) % round);
      // Wound so the land faces up, as the islands' tops are.
      index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const land = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.95}),
  );
  land.receiveShadow = true;
  scene.add(land);
  trees(scene, shore, rng);
}

/**
 * How high the land is, `out` from the water's edge in the direction `a`:
 * a shelving bed under the water, a low beach, and then rising slowly and
 * more steeply into hills that are higher in some places round than others.
 */
function heightAt(out: number, a: number): number {
  if (out < 0) {
    return out * 0.45;
  }
  const beach = Math.min(1, out / 5) * 0.7;
  const back = Math.max(0, out - 5) / (SHORE.back - 5);
  const rolls =
    0.65 +
    0.25 * Math.sin(3 * a + 0.7) +
    0.15 * Math.sin(7 * a + 2.1) +
    0.08 * Math.sin(13 * a);
  return 0.15 + beach + back ** 1.4 * SHORE.hills * rolls;
}

/** Trees on the land, thickest a little back from the water: dark pointed
 *  crowns over short trunks, different sizes, leaning a touch. */
function trees(scene: THREE.Scene, shore: Shore, rng: () => number): void {
  const crowns: Array<THREE.Matrix4> = [];
  const trunks: Array<THREE.Matrix4> = [];
  for (let k = 0; k < SHORE.trees; k++) {
    const a = rng() * Math.PI * 2;
    // More of them near the front, where they are seen up close.
    const out =
      SHORE.treesFrom + rng() ** 1.6 * (SHORE.treesTo - SHORE.treesFrom);
    const r = shoreAt(shore, a) + out;
    const x = shore.x + Math.cos(a) * r;
    const z = shore.z + Math.sin(a) * r;
    const y = heightAt(out, a) - 0.2;
    const tall = 5 + rng() * 7;
    const lean = new THREE.Quaternion().setFromEuler(
      new THREE.Euler((rng() - 0.5) * 0.08, rng() * 6.28, (rng() - 0.5) * 0.08),
    );
    trunks.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + tall * 0.15, z),
        lean,
        new THREE.Vector3(tall * 0.06, tall * 0.3, tall * 0.06),
      ),
    );
    crowns.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + tall * 0.55, z),
        lean,
        new THREE.Vector3(tall * 0.32, tall * 0.8, tall * 0.32),
      ),
    );
  }
  const crown = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 1, 9),
    new THREE.MeshStandardMaterial({color: 0x284a26, roughness: 0.9}),
    crowns.length,
  );
  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.6, 1, 1, 6),
    new THREE.MeshStandardMaterial({color: 0x4a3a2a, roughness: 1}),
    trunks.length,
  );
  crowns.forEach((m, i) => crown.setMatrixAt(i, m));
  trunks.forEach((m, i) => trunk.setMatrixAt(i, m));
  // Too many and too far to throw the sun's shadows from, which only
  // covers the frog's surroundings anyway.
  scene.add(crown, trunk);
}
