import * as THREE from "three";
import {COTTAGE, PALETTE, WORLD} from "../../config";
import {characterToon, vertexToon} from "../materials";
import {modelGeometry} from "../models";
import type {Rng} from "../../core/rng";

/** Ground plane, grass tufts, boundary hedge and background trees. */
export function createMeadow(rng: Rng): THREE.Group {
  const group = new THREE.Group();

  const ground = new THREE.Mesh(createGround(), vertexToon());
  ground.receiveShadow = true;
  group.add(ground);

  const m = new THREE.Matrix4();
  const tufts = new THREE.InstancedMesh(
    modelGeometry("grass"),
    vertexToon(),
    WORLD.grassTufts,
  );
  // Grass is thin enough to alias badly in a shadow map; it takes the shade of
  // whatever stands over it instead of casting its own.
  tufts.receiveShadow = true;
  for (let i = 0; i < tufts.count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * WORLD.radius;
    const s = rng.range(0.7, 1.5);
    m.compose(
      new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, rng.range(0, 6.28), 0),
      ),
      new THREE.Vector3(s, s, s),
    );
    tufts.setMatrixAt(i, m);
  }
  group.add(tufts);

  // Boundary hedge: a ring of bushes that reads as "don't go further" — open
  // to the north, where the lane to Caramel Cottage runs.
  //
  // It casts no shadow. The bushes are shaded underneath already, and at a
  // hundred of them the second pass cost more than the rest of the hedge put
  // together, for shadows that fall behind it where nobody can fly.
  const hedge: Array<THREE.Matrix4> = [];
  for (let i = 0; i < WORLD.hedgeBushes; i++) {
    const a = (i / WORLD.hedgeBushes) * Math.PI * 2 + rng.range(-0.02, 0.02);
    if (facingCottage(a)) {
      continue;
    }
    const r = WORLD.radius + WORLD.hedgeOffset + rng.range(-1, 1.5);
    const s = rng.range(1.6, 3.1);
    hedge.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * r, s * 0.35, Math.sin(a) * r),
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(rng.range(-0.15, 0.15), rng.range(0, 6.28), 0),
        ),
        new THREE.Vector3(s, s * 0.8, s),
      ),
    );
  }
  const bushes = new THREE.InstancedMesh(
    modelGeometry("bush"),
    vertexToon(),
    hedge.length,
  );
  bushes.receiveShadow = true;
  hedge.forEach((place, i) => bushes.setMatrixAt(i, place));
  group.add(bushes);

  group.add(createTreeRing(rng), createLane(rng));
  return group;
}

/**
 * The meadow's floor: one disc, coloured at its vertices in soft drifts.
 *
 * It was a flat disc with twenty-six darker ones laid over it, which had hard
 * edges, painted most of the screen twice and stood a hair proud to avoid
 * z-fighting. The rings crowd towards the middle, where the drifts have to be
 * small enough to read from the air, and spread out over the far country.
 */
function createGround(): THREE.BufferGeometry {
  const {rings, spokes, drift} = WORLD.ground;
  const positions: Array<number> = [];
  const colors: Array<number> = [];
  const normals: Array<number> = [];
  const index: Array<number> = [];
  const base = new THREE.Color(PALETTE.grass);
  const dark = new THREE.Color(PALETTE.grassDark);
  const light = new THREE.Color(PALETTE.grassLight);
  const c = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const r = Math.pow(i / rings, 2.2) * (WORLD.groundSize / 2);
    for (let j = 0; j < spokes; j++) {
      // Every other ring half a step round, so the triangles don't line up.
      const a = ((j + (i % 2) / 2) / spokes) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const n =
        Math.sin(x * drift + 1.7 * Math.sin(z * drift * 0.6)) +
        Math.sin(z * drift * 1.3 + 1.3 * Math.sin(x * drift * 0.8 + 2));
      c.copy(base).lerp(n > 0 ? light : dark, Math.min(1, Math.abs(n) * 0.5));
      positions.push(x, 0, z);
      normals.push(0, 1, 0);
      colors.push(c.r, c.g, c.b);
      if (i < rings) {
        const k = i * spokes;
        const next = (j + 1) % spokes;
        const lean = i % 2;
        // The four corners, and whichever diagonal suits this ring's offset.
        const [p, q] = [k + j, k + next];
        const [s, t] = [p + spokes, q + spokes];
        if (lean) {
          index.push(p, q, t, p, t, s);
        } else {
          index.push(p, q, s, q, t, s);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  return geo;
}

/**
 * True for ring positions that would stand between the meadow and the cottage.
 *
 * The clearing is off to the north (-Z, i.e. angle -PI/2) and the fence at its
 * mouth is the boundary on that side, so the meadow's own hedge and treeline
 * step aside to leave the lane open — otherwise they cut straight across the
 * flight home.
 */
function facingCottage(a: number): boolean {
  let d = (a + Math.PI / 2) % (Math.PI * 2);
  if (d > Math.PI) {
    d -= Math.PI * 2;
  }
  if (d < -Math.PI) {
    d += Math.PI * 2;
  }
  return Math.abs(d) < WORLD.laneGap;
}

/** Two kinds of tree, one draw call each however many are planted. */
function plantTrees(places: ReadonlyArray<THREE.Matrix4>): THREE.Group {
  const g = new THREE.Group();
  (["treeRound", "treeTall"] as const).forEach((name, kind) => {
    const mine = places.filter((_, i) => (i % 3 === 2 ? 1 : 0) === kind);
    const trees = new THREE.InstancedMesh(
      modelGeometry(name),
      vertexToon(),
      mine.length,
    );
    trees.castShadow = true;
    mine.forEach((place, i) => trees.setMatrixAt(i, place));
    g.add(trees);
  });
  return g;
}

function treePlace(rng: Rng, x: number, z: number): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, 0, z),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, rng.range(0, 6.28), 0),
    ),
    new THREE.Vector3().setScalar(rng.range(0.85, 1.5)),
  );
}

/** The treeline standing behind the meadow's boundary hedge. */
function createTreeRing(rng: Rng): THREE.Group {
  const places: Array<THREE.Matrix4> = [];
  const count = 22;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng.range(-0.12, 0.12);
    if (facingCottage(a)) {
      continue;
    }
    const r = WORLD.radius + rng.range(6, 24);
    places.push(treePlace(rng, Math.cos(a) * r, Math.sin(a) * r));
  }
  return plantTrees(places);
}

/**
 * The lane north to Caramel Cottage: two verges of trees running from the gap
 * in the meadow's treeline up to the clearing's hedge.
 *
 * They stand well back from the centreline. This stretch is the whole bear
 * chase, flown at speed by a child, and the lane has to be a corridor rather
 * than a slalom — the trees are there to make the speed legible, not to be
 * dodged.
 */
function createLane(rng: Rng): THREE.Group {
  const {trees: perSide, halfWidth, spread} = WORLD.lane;

  // From just outside the meadow's hedge to just short of the clearing's, so
  // neither end has trees growing out of another planting.
  const from = -(WORLD.radius + 8);
  const to = COTTAGE.yardOffsetZ + COTTAGE.boundsRadius + 6;

  const places: Array<THREE.Matrix4> = [];
  for (let i = 0; i < perSide; i++) {
    const z = THREE.MathUtils.lerp(from, to, i / (perSide - 1));
    for (const side of [-1, 1]) {
      const x = side * (halfWidth + rng.range(0, spread));
      places.push(treePlace(rng, x, z + rng.range(-4, 4)));
    }
  }
  return plantTrees(places);
}

export interface HiveSite {
  group: THREE.Group;
  position: THREE.Vector3;
  /** 0..1 build progress — drives how much of the hive has materialised. */
  setProgress(p: number): void;
  /** World position of the doorway the bee flies into. */
  readonly entrance: THREE.Vector3;
  /** Switch the rainbow halo on once the hive is finished. */
  setGlow(on: boolean): void;
  /** Animate the halo. `elapsed` is seconds since the game started. */
  updateGlow(elapsed: number): void;
}

/**
 * The spot the queen is founding her hive. In level 1 it starts as a bare
 * branch stub and grows a comb as pollen comes in, so the goal is always
 * visible from the air.
 */
export function createHiveSite(position: THREE.Vector3): HiveSite {
  const group = new THREE.Group();
  group.position.copy(position);

  // ---- the bee tree ------------------------------------------------------
  //
  // One broad tree with a bough reaching out over the hive. The model keeps
  // two promises this code relies on: the bough and its rope of wax come down
  // to the top of the hive at (1.8, 5, 0), and nothing of the canopy hangs
  // lower than y = 6.7 out there to hide it.
  const tree = new THREE.Mesh(modelGeometry("beeTree"), vertexToon());
  tree.castShadow = true;
  tree.receiveShadow = true;
  group.add(tree);

  // The hive itself: four storeys of coiled wax that swell in with progress,
  // each about its own middle, each closed top and bottom because until the
  // next one arrives you can see its floor.
  const hive = new THREE.Group();
  hive.position.set(1.8, 4.35, 0);
  group.add(hive);

  const layers: Array<THREE.Mesh> = [];
  (["hive0", "hive1", "hive2", "hive3"] as const).forEach((name, i) => {
    const mesh = new THREE.Mesh(modelGeometry(name), characterToon());
    mesh.position.y = -i * 0.55;
    mesh.castShadow = true;
    hive.add(mesh);
    layers.push(mesh);
  });

  // The doorway: rolled rim, dark hall and a step to land on. Only there once
  // the hive is done, so that it reads as flyable-into.
  const door = new THREE.Mesh(modelGeometry("hiveDoor"), characterToon());
  hive.add(door);

  const glow = createHiveGlow();
  glow.visible = false;
  hive.add(glow);

  function setProgress(p: number): void {
    const clamped = Math.max(0, Math.min(1, p));
    for (let i = 0; i < layers.length; i++) {
      const start = i / layers.length;
      const local = Math.max(0, Math.min(1, (clamped - start) * layers.length));
      const s = 0.001 + local;
      layers[i].scale.setScalar(s);
      layers[i].visible = local > 0.01;
    }
    door.visible = clamped > 0.9;
  }

  setProgress(0);

  // hive sits at (1.8, 4.35, 0) inside the site group.
  const entranceWorld = position
    .clone()
    .add(hive.position)
    .add(new THREE.Vector3(0, -0.7, 0.94));

  return {
    group,
    position: position.clone(),
    setProgress,
    entrance: entranceWorld,
    setGlow(on) {
      glow.visible = on;
    },
    updateGlow(elapsed) {
      if (!glow.visible) {
        return;
      }
      updateHiveGlow(glow, elapsed);
    },
  };
}

const FORCE_FIELD_VERT = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying float vLocalY;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    vLocalY = position.y;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

/**
 * Fresnel bubble: almost invisible face-on, bright only where the surface
 * turns away from the eye. That's what makes it read as a soft shell of light
 * rather than a coloured ball, and it keeps the hive itself clearly visible
 * through the middle.
 */
const FORCE_FIELD_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uPulse;

  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying float vLocalY;

  void main() {
    float facing = abs(dot(normalize(vNormalW), normalize(vViewDir)));
    float rim = pow(1.0 - facing, 2.4);

    // A slow band travelling up the bubble, so it breathes instead of sitting still.
    float band = 0.5 + 0.5 * sin(vLocalY * 6.0 - uTime * 1.5);

    float alpha = (0.028 + rim * 0.42 + band * 0.03) * uPulse;
    gl_FragColor = vec4(uColor * (0.55 + rim * 0.85), alpha);
  }
`;

/**
 * Friendly force field around the finished hive: a single mostly-transparent
 * fresnel bubble that pulses gently and drifts through pastel hues, plus a
 * soft coloured light so the glow spills onto the hive and branch.
 */
function createHiveGlow(): THREE.Group {
  const g = new THREE.Group();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: {value: new THREE.Color(0x9fe8ff)},
      uTime: {value: 0},
      uPulse: {value: 1},
    },
    vertexShader: FORCE_FIELD_VERT,
    fragmentShader: FORCE_FIELD_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(2.05, 3), mat);
  bubble.scale.y = 0.88;
  bubble.position.y = -0.7;
  bubble.name = "bubble";
  g.add(bubble);

  const light = new THREE.PointLight(0xffffff, 3.5, 13, 2);
  light.position.y = -0.6;
  g.add(light);

  return g;
}

const glowColor = new THREE.Color();

function updateHiveGlow(glow: THREE.Group, elapsed: number): void {
  // Two offset sines: a slow breath with a faint shimmer riding on it.
  const breath = 0.5 + 0.5 * Math.sin(elapsed * 1.15);
  const shimmer = 0.5 + 0.5 * Math.sin(elapsed * 3.7);
  const pulse = 0.75 + breath * 0.5 + shimmer * 0.08;

  // Pastel: high lightness, moderate saturation. Friendly, not laser-grid.
  glowColor.setHSL((elapsed * 0.07) % 1, 0.62, 0.72);

  for (const child of glow.children) {
    if (child instanceof THREE.PointLight) {
      child.color.copy(glowColor);
      child.intensity = 2.2 + breath * 2.6;
      continue;
    }
    if (!(child instanceof THREE.Mesh)) {
      continue;
    }

    const mat = child.material as THREE.ShaderMaterial;
    mat.uniforms.uColor.value.copy(glowColor);
    mat.uniforms.uTime.value = elapsed;
    mat.uniforms.uPulse.value = pulse;

    // The whole bubble swells and settles with the breath.
    const s = 1 + breath * 0.055;
    child.scale.set(s, 0.88 * s, s);
  }
}
