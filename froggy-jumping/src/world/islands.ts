import * as THREE from "three";
import {LAKE, TOADSTOOL, UNREFLECTED} from "../config";
import {type Island, edgeAt, seeded} from "./lake";

/**
 * The islands as things you can see: rock rising out of the water, grass or
 * mud on top, reeds at the waterline, a few stones and tufts, trees on the
 * banks and a toadstool where there is one.
 *
 * Made in code, one mesh an island, with the colour in the vertices. Lit
 * properly — standard materials, shadows, the sky's light — because the
 * plan asks for real, not drawn.
 */

const GRASS = [0x4f7f2e, 0x5d8c34, 0x6a9a3c, 0x46722a];
const MUD = [0x4a3424, 0x553b28, 0x3f2c1f];
/** Patches of moss in a mossy island's grass: only a shade cooler and
 *  darker than the grass round them, so a mossy island is hard to tell
 *  from any other until the frog is sliding on it. */
const MOSS = [0x3c7a3a, 0x42823f, 0x386f35];
/** How much of a mossy island's top is moss, and not grass. */
const MOSSY = 0.3;
const ROCK = [0x6f665a, 0x7d7466, 0x5e564c];
const WET = 0x2f2a24;

const grass = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.95,
});
/** Mud shines: it is wet. */
const mud = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.32,
});

/** Moss is a little damp: a faint sheen the grass does not have, and
 *  nothing like the shine of the mud. */
const moss = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.72,
});

const tuftShape = tuft();
const tuftColour = new THREE.MeshStandardMaterial({
  color: 0x587f2c,
  roughness: 1,
});
const reedShape = new THREE.CylinderGeometry(0.012, 0.03, 1, 5);
const reedColour = new THREE.MeshStandardMaterial({
  color: 0x7d8a3c,
  roughness: 0.9,
});
const stoneShape = new THREE.IcosahedronGeometry(1, 1);
const stoneColour = new THREE.MeshStandardMaterial({
  color: 0x77716a,
  roughness: 0.9,
});

/**
 * Every island, and back each one's own mesh, by index — so a floating one
 * can be tipped and bobbed as a whole.
 *
 * A floating island looks like any other: the tufts, stones and reeds of
 * the rest are each one mesh for the whole lake, but a floating one's are
 * its own, hung on it, so they tip and bob with it.
 */
export function makeIslands(
  scene: THREE.Scene,
  islands: Array<Island>,
): Array<THREE.Mesh> {
  const meshes: Array<THREE.Mesh> = [];
  const group = new THREE.Group();
  const rng = seeded(99);
  const tufts: Array<THREE.Matrix4> = [];
  const reeds: Array<THREE.Matrix4> = [];
  const stones: Array<THREE.Matrix4> = [];
  for (const island of islands) {
    const floats = island.kind === "wobbly";
    const own = {
      tufts: [] as Array<THREE.Matrix4>,
      reeds: [] as Array<THREE.Matrix4>,
      stones: [] as Array<THREE.Matrix4>,
    };
    const into = floats ? own : {tufts, reeds, stones};
    const mesh = new THREE.Mesh(
      body(island, rng),
      island.kind === "mud" ? mud : island.kind === "moss" ? moss : grass,
    );
    mesh.position.set(island.x, 0, island.z);
    meshes.push(mesh);
    // Receives the frog's shadow but throws none: an island's would only
    // fall on the water, which takes no shadows, and drawing every island
    // into the shadow map was most of what the shadows cost.
    mesh.receiveShadow = true;
    group.add(mesh);

    // Reeds standing in the shallows round the edge, in clumps.
    const clumps = Math.round(island.r * 1.3);
    for (let c = 0; c < clumps; c++) {
      const a = rng() * Math.PI * 2;
      const out = edgeAt(island, a) * 1.12;
      for (let k = 0; k < 5; k++) {
        const ra = a + (rng() - 0.5) * 0.25;
        const rr = out + (rng() - 0.5) * 0.5;
        const tall = 0.8 + rng() * 0.9;
        into.reeds.push(
          new THREE.Matrix4().compose(
            new THREE.Vector3(
              island.x + Math.cos(ra) * rr,
              tall / 2 - 0.1,
              island.z + Math.sin(ra) * rr,
            ),
            new THREE.Quaternion().setFromEuler(
              new THREE.Euler((rng() - 0.5) * 0.25, 0, (rng() - 0.5) * 0.25),
            ),
            new THREE.Vector3(1, tall, 1),
          ),
        );
      }
    }
    // Stones at the edge, half in the water.
    for (let k = 0; k < 3; k++) {
      const a = rng() * Math.PI * 2;
      const out = edgeAt(island, a) * (0.95 + rng() * 0.15);
      const s = 0.2 + rng() * 0.35;
      into.stones.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(
            island.x + Math.cos(a) * out,
            LAKE.top * 0.4,
            island.z + Math.sin(a) * out,
          ),
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(rng() * 3, rng() * 3, rng() * 3),
          ),
          new THREE.Vector3(s * 1.3, s * 0.8, s),
        ),
      );
    }
    // Tufts of longer grass on top, not on the mud.
    if (island.kind !== "mud") {
      const many = Math.round(island.r * island.r * 2.2);
      for (let k = 0; k < many; k++) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * edgeAt(island, a) * 0.9;
        const s = 0.6 + rng() * 0.7;
        into.tufts.push(
          new THREE.Matrix4().compose(
            new THREE.Vector3(
              island.x + Math.cos(a) * d,
              topAt(island, d),
              island.z + Math.sin(a) * d,
            ),
            new THREE.Quaternion().setFromEuler(
              new THREE.Euler(0, rng() * 6.28, 0),
            ),
            new THREE.Vector3(s, s, s),
          ),
        );
      }
    }
    if (floats) {
      // From the lake's frame into the island's own.
      const home = new THREE.Matrix4().makeTranslation(-island.x, 0, -island.z);
      for (const m of [...own.tufts, ...own.reeds, ...own.stones]) {
        m.premultiply(home);
      }
      mesh.add(
        instanced(tuftShape, tuftColour, own.tufts),
        instanced(reedShape, reedColour, own.reeds),
        instanced(stoneShape, stoneColour, own.stones),
      );
    }
    if (island.kind === "toadstool") {
      group.add(toadstool(island));
    }
    if (island.kind === "bank" || island.kind === "far") {
      // Which way the water is from this bank: the first island from the
      // near one, the last from the far one.
      const i = islands.indexOf(island);
      const other = islands[island.kind === "bank" ? i + 1 : i - 1];
      trees(
        group,
        island,
        rng,
        Math.atan2(other.z - island.z, other.x - island.x),
      );
    }
  }
  group.add(
    instanced(tuftShape, tuftColour, tufts),
    instanced(reedShape, reedColour, reeds),
    instanced(stoneShape, stoneColour, stones),
  );
  scene.add(group);
  return meshes;
}

/** How high an island's top is at a distance from its middle: a gentle
 *  dome, highest in the middle. */
export function topAt(island: Island, d: number): number {
  const across = Math.min(1, d / island.r);
  return LAKE.top + 0.14 * (1 - across * across);
}

/**
 * One island's rock: a wide low column, its edge the wobbled one the frog
 * lands inside, flaring out under the water, with a domed top. Coloured in
 * the vertices — grass or mud on top, rock down the sides, dark and wet
 * where the water has been.
 */
function body(island: Island, rng: () => number): THREE.BufferGeometry {
  const rings = 7;
  const round = 64;
  const deep = -1.2;
  const positions: Array<number> = [];
  const colours: Array<number> = [];
  const index: Array<number> = [];
  const colour = new THREE.Color();
  const shades = island.kind === "mud" ? MUD : GRASS;
  // Rings from the middle of the top out to the edge, then down the side.
  // Each ring is a list of points round; a ring of one is the middle.
  const ringAt = (k: number): {out: number; y: number; side: boolean} => {
    if (k <= rings) {
      const out = k / rings;
      return {out, y: 0, side: false};
    }
    const down = k - rings;
    return {out: 1 + down * 0.06, y: down, side: true};
  };
  const sides = 4;
  const total = rings + sides;
  for (let k = 0; k <= total; k++) {
    const {out, side} = ringAt(k);
    for (let j = 0; j < round; j++) {
      const a = (j / round) * Math.PI * 2;
      const edge = edgeAt(island, a);
      const rough = 1 + (rng() - 0.5) * 0.05;
      let d = edge * out * rough;
      let y: number;
      if (!side) {
        y = topAt(island, d) - LAKE.top + (rng() - 0.5) * 0.03;
      } else {
        const t = (k - rings) / sides;
        y = -t * (LAKE.top - deep) + (rng() - 0.5) * 0.08;
        d = edge * (1 + t * 0.25) * rough;
      }
      positions.push(Math.cos(a) * d, y + LAKE.top, Math.sin(a) * d);
      const height = y + LAKE.top;
      if (!side && out < 0.97) {
        // Moss grows in patches, not specks: where two slow waves, round
        // and out, are both high.
        const [p, q] = island.wobble;
        const patch =
          island.kind === "moss" &&
          Math.sin(2 * a + p) * Math.sin(out * 6 + q) > 1 - 2 * MOSSY;
        const from = patch ? MOSS : shades;
        colour.setHex(from[Math.floor(rng() * from.length)]);
      } else if (height > 0.12) {
        colour.setHex(ROCK[Math.floor(rng() * ROCK.length)]);
      } else {
        colour.setHex(WET);
      }
      colours.push(colour.r, colour.g, colour.b);
    }
  }
  for (let k = 0; k < total; k++) {
    for (let j = 0; j < round; j++) {
      const a = k * round + j;
      const b = k * round + ((j + 1) % round);
      const c = (k + 1) * round + j;
      const d = (k + 1) * round + ((j + 1) % round);
      // Wound so the top faces up and the sides face out.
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
  return geometry;
}

/**
 * The toadstool: a pale stalk and a red cap with white spots, big enough to
 * land on — that is what it is for. Its cap is `TOADSTOOL.cap` across and
 * its top `TOADSTOOL.height` up, and the game lands the frog on that.
 */
function toadstool(island: Island): THREE.Group {
  const group = new THREE.Group();
  group.position.set(island.x, LAKE.top, island.z);
  const stalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.45, TOADSTOOL.height - 0.25, 20),
    new THREE.MeshStandardMaterial({color: 0xefe6d2, roughness: 0.8}),
  );
  stalk.position.y = (TOADSTOOL.height - 0.25) / 2;
  stalk.castShadow = true;
  const capShape = new THREE.SphereGeometry(
    TOADSTOOL.cap,
    40,
    20,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  const cap = new THREE.Mesh(
    capShape,
    new THREE.MeshStandardMaterial({color: 0xc8201b, roughness: 0.45}),
  );
  cap.scale.y = 0.42;
  // So the top of the dome is exactly the height the frog lands at.
  cap.position.y = TOADSTOOL.height - 0.42 * TOADSTOOL.cap;
  cap.castShadow = true;
  cap.receiveShadow = true;
  // Its underside, the gills, pale.
  const under = new THREE.Mesh(
    new THREE.CircleGeometry(TOADSTOOL.cap * 0.98, 40),
    new THREE.MeshStandardMaterial({color: 0xe8d9bb, roughness: 0.9}),
  );
  under.rotation.x = Math.PI / 2;
  under.position.y = cap.position.y + 0.01;
  group.add(stalk, cap, under);
  // The spots: white, raised a little off the cap, round it in rings.
  const spot = new THREE.MeshStandardMaterial({
    color: 0xfbf7ee,
    roughness: 0.7,
  });
  const spots = [
    {ring: 0.0, many: 1},
    {ring: 0.4, many: 5},
    {ring: 0.75, many: 8},
  ];
  for (const {ring, many} of spots) {
    for (let k = 0; k < many; k++) {
      const a = (k / many) * Math.PI * 2 + ring * 2;
      const tilt = ring * (Math.PI / 2) * 0.95;
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.17 - ring * 0.05, 12, 8),
        spot,
      );
      // On the squashed cap: out round the dome, then squashed with it.
      const sx = Math.sin(tilt) * Math.cos(a) * TOADSTOOL.cap;
      const sz = Math.sin(tilt) * Math.sin(a) * TOADSTOOL.cap;
      const sy = Math.cos(tilt) * TOADSTOOL.cap * 0.42;
      dot.position.set(sx, cap.position.y + sy, sz);
      dot.scale.set(1, 0.35, 1);
      // Flat to the cap: its up along the squashed dome's normal there.
      const a2 = TOADSTOOL.cap * TOADSTOOL.cap;
      const b2 = (TOADSTOOL.cap * 0.42) ** 2;
      dot.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(sx / a2, sy / b2, sz / a2).normalize(),
      );
      group.add(dot);
    }
  }
  return group;
}

/** A few trees on a bank: trunks and dark layered crowns. */
function trees(
  group: THREE.Group,
  island: Island,
  rng: () => number,
  /** Which way the water is: no trees that way. On the near bank the frog
   *  starts on that side with the camera behind it, and a tree there stood
   *  between the two and filled the screen. */
  water: number,
): void {
  const bark = new THREE.MeshStandardMaterial({color: 0x4b3a2b, roughness: 1});
  const leaves = new THREE.MeshStandardMaterial({
    color: 0x2f5a2a,
    roughness: 0.9,
  });
  for (let k = 0; k < 9; k++) {
    // Round the back and the sides, more than a third of a turn off the
    // way to the water.
    const a = water + (rng() < 0.5 ? -1 : 1) * (1.1 + rng() * 2);
    const d = edgeAt(island, a) * (0.45 + rng() * 0.4);
    const tall = 3 + rng() * 3;
    const tree = new THREE.Group();
    tree.position.set(
      island.x + Math.cos(a) * d,
      topAt(island, d),
      island.z + Math.sin(a) * d,
    );
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.2, tall * 0.5, 8),
      bark,
    );
    trunk.position.y = tall * 0.25;
    tree.add(trunk);
    for (let t = 0; t < 3; t++) {
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(1.3 - t * 0.3, tall * 0.42, 10),
        leaves,
      );
      crown.position.y = tall * (0.42 + t * 0.18);
      crown.castShadow = true;
      tree.add(crown);
    }
    trunk.castShadow = true;
    group.add(tree);
  }
}

/** A tuft of grass: a few thin blades leaning out. */
function tuft(): THREE.BufferGeometry {
  const blades: Array<THREE.BufferGeometry> = [];
  for (let k = 0; k < 5; k++) {
    const blade = new THREE.ConeGeometry(0.025, 0.3, 3);
    blade.translate(0, 0.15, 0);
    blade.rotateZ((k - 2) * 0.22);
    blade.rotateY(k * 1.3);
    blades.push(blade);
  }
  return merge(blades);
}

function merge(parts: Array<THREE.BufferGeometry>): THREE.BufferGeometry {
  const positions: Array<number> = [];
  for (const part of parts) {
    const flat = part.index ? part.toNonIndexed() : part;
    positions.push(...(flat.getAttribute("position").array as Float32Array));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.computeVertexNormals();
  return geometry;
}

function instanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: Array<THREE.Matrix4>,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  // Tufts, reeds and stones: drawn, not reflected. See `UNREFLECTED`.
  // Nor do they throw shadows: one mesh for the whole lake, so the shadow
  // pass could never leave out the far ones, and drew every reed there is
  // to shade a few pixels by the frog.
  mesh.layers.set(UNREFLECTED);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * A pair of footprints in the mud where the frog landed or left: two small
 * splayed prints, darker and wetter than the mud round them, pressed just
 * into its top. They stay.
 */
export function footprints(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  yaw: number,
): void {
  const print = new THREE.MeshStandardMaterial({
    color: 0x21160e,
    roughness: 0.15,
  });
  for (const side of [-1, 1]) {
    // A print: a palm and three toes, flat on the mud.
    const foot = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), print);
    palm.scale.set(1, 1.3, 1);
    foot.add(palm);
    for (let t = -1; t <= 1; t++) {
      const toe = new THREE.Mesh(new THREE.CircleGeometry(0.025, 8), print);
      toe.position.set(t * 0.055, 0.1 - Math.abs(t) * 0.02, 0);
      foot.add(toe);
    }
    foot.rotation.x = -Math.PI / 2;
    foot.rotation.z = yaw + side * 0.35;
    const across = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    foot.position.set(
      x + across.x * side * 0.14,
      y + 0.012,
      z + across.z * side * 0.14,
    );
    group.add(foot);
  }
}
