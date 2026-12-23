import * as THREE from "three";
import {
  INTERIOR,
  INTERIOR_PALETTE as P,
  FOOD,
  POLLEN_COLOR,
  POLLEN_KINDS,
  type PollenKind,
} from "../../config";
import type {Rng} from "../../core/rng";
import {characterToon, solidToon, vertexToon} from "../materials";
import {modelGeometry} from "../models";

/** One hexagon of the dome's honeycomb that holds food. */
export interface FoodCell {
  kind: PollenKind;
  /** Where the bee hovers to take it: in from the wall along its own normal. */
  position: THREE.Vector3;
  /** The pulsing border around it, hidden while the cell is empty. */
  ring: THREE.Mesh;
  /** Colour the cell for its pollen, or back to empty wax once taken. */
  setFull(full: boolean): void;
}

export interface HiveInterior {
  group: THREE.Group;
  /** Centre of the royal dais, where the queen sits. */
  queenPosition: THREE.Vector3;
  /** Perch positions ringing the queen. */
  babyPositions: Array<THREE.Vector3>;
  /** The hexagons in the larder wall that hold food. */
  foodCells: Array<FoodCell>;
  /** The hexagon the bee is carrying, hidden until she takes one. */
  carried: CarriedHex;
  /** Where the player enters from, so level 2 can place the bee sensibly. */
  entryPosition: THREE.Vector3;
  update(elapsed: number): void;
}

/** The single hexagon that stands in for whichever cell was taken. */
export interface CarriedHex {
  /** Positioned by the rope, so nothing else may write to it. */
  group: THREE.Group;
  /** Recolour it to the food it's standing in for. */
  setKind(kind: PollenKind): void;
  setVisible(visible: boolean): void;
  /** Shrink it away as it arrives at a baby. 1 is full size. */
  setScale(scale: number): void;
}

/**
 * The inside of the finished hive: a big waxy dome lined with honeycomb, a
 * royal dais at the centre, perches ringing it for the babies, and three
 * pollen stores set against the wall.
 *
 * Built once and toggled with `.visible` alongside the meadow, rather than
 * added and removed — both environments are small and this keeps level
 * switching instant.
 */
export function createHiveInterior(rng: Rng): HiveInterior {
  const group = new THREE.Group();
  const R = INTERIOR.domeRadius;

  // ---- shell -------------------------------------------------------------
  // Upper hemisphere, rendered from the inside.
  const domeGeo = new THREE.SphereGeometry(
    R,
    40,
    24,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  const domeMat = solidToon(P.wax);
  domeMat.side = THREE.BackSide;
  const dome = new THREE.Mesh(domeGeo, domeMat);
  group.add(dome);

  const floor = new THREE.Mesh(createFloor(rng), vertexToon());
  floor.receiveShadow = true;
  group.add(floor);

  const wall = createWallCells(rng);
  group.add(wall.mesh);
  for (const cell of wall.foodCells) {
    group.add(cell.ring);
  }
  group.add(createDais());

  // ---- baby perches ------------------------------------------------------
  const babyPositions: Array<THREE.Vector3> = [];
  const babyCount = 6;
  // One wax stalk apiece, column and seat together, modelled hanging down
  // from the seat so that babyHeight can move without remaking it.
  const perches = new THREE.InstancedMesh(
    modelGeometry("perch"),
    vertexToon(),
    babyCount,
  );
  const m = new THREE.Matrix4();
  for (let i = 0; i < babyCount; i++) {
    const a = (i / babyCount) * Math.PI * 2 + Math.PI / babyCount;
    const x = Math.cos(a) * INTERIOR.babyRingRadius;
    const z = Math.sin(a) * INTERIOR.babyRingRadius;
    babyPositions.push(new THREE.Vector3(x, INTERIOR.babyHeight, z));
    m.makeTranslation(x, INTERIOR.babyHeight - INTERIOR.perchDrop, z);
    perches.setMatrixAt(i, m);
  }
  perches.castShadow = true;
  perches.receiveShadow = true;
  group.add(perches);

  const carried = createCarriedHex();
  group.add(carried.group);

  const queenPosition = new THREE.Vector3(0, INTERIOR.queenHeight, 0);
  // The player arrives out in the middle of the chamber, facing the queen —
  // well clear of the wall, so nothing is picked up before the player has
  // touched anything.
  const entryPosition = new THREE.Vector3(0, 3.2, 12);

  return {
    group,
    queenPosition,
    babyPositions,
    foodCells: wall.foodCells,
    carried,
    entryPosition,
    update(elapsed) {
      // The borders pulse so a full cell reads as "come and take this" from
      // across the dome. Each is offset by its index, so the wall shimmers
      // rather than blinking all at once.
      for (let i = 0; i < wall.foodCells.length; i++) {
        const cell = wall.foodCells[i];
        if (!cell.ring.visible) {
          continue;
        }
        const pulse =
          1 + Math.sin(elapsed * FOOD.pulseRate + i * 1.7) * FOOD.pulseDepth;
        cell.ring.scale.set(pulse, pulse, 1);
        const mat = cell.ring.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.45 + (pulse - 1) * 0.9;
      }
    },
  };
}

/**
 * The hexagon the bee carries: a cup of comb and a heap of pollen in it, the
 * heap recoloured for whichever cell was taken, rather than one per cell. Only ever visible while something is being
 * carried or delivered, and positioned by the rope — see DanglingLoad.
 */
function createCarriedHex(): CarriedHex {
  const group = new THREE.Group();
  group.visible = false;

  const cup = new THREE.Mesh(modelGeometry("pollenCup"), characterToon());
  cup.castShadow = true;
  // Painted in greys and tinted here, over a little light of its own: which
  // colour it is has to be plain in the amber gloom, because it is the game.
  const material = vertexToon();
  material.emissiveIntensity = FOOD.carriedGlow;
  const heap = new THREE.Mesh(modelGeometry("pollenHeap"), material);
  heap.castShadow = true;
  group.add(cup, heap);

  return {
    group,
    setKind(kind) {
      material.color.set(POLLEN_COLOR[kind]);
      material.emissive.set(POLLEN_COLOR[kind]);
    },
    setVisible(visible) {
      group.visible = visible;
    },
    setScale(scale) {
      group.scale.setScalar(Math.max(0.0001, scale));
    },
  };
}

/**
 * The floor: capped cells, laid flat, no two quite the same shade of wax.
 *
 * One mesh. Each tile is a flat hexagon with a darker edge, a little smaller
 * than its share of the grid, over a disc of old dark wax that shows through
 * as the seams.
 */
function createFloor(rng: Rng): THREE.BufferGeometry {
  const R = INTERIOR.domeRadius;
  const size = INTERIOR.floorTile;
  const positions: Array<number> = [];
  const colors: Array<number> = [];
  const wax = new THREE.Color(P.floor);
  const pale = new THREE.Color(P.floorPale);
  const seam = new THREE.Color(P.floorSeam);
  const tone = new THREE.Color();
  const edge = new THREE.Color();

  const triangle = (
    points: ReadonlyArray<readonly [number, number, number]>,
    shades: ReadonlyArray<THREE.Color>,
  ): void => {
    points.forEach((point, i) => {
      positions.push(...point);
      colors.push(shades[i].r, shades[i].g, shades[i].b);
    });
  };
  /** Point `k` of a hexagon about (x, z), at height y. */
  const corner = (x: number, z: number, r: number, k: number, y: number) => {
    const a = (k / 6) * Math.PI * 2;
    return [x + Math.sin(a) * r, y, z + Math.cos(a) * r] as const;
  };

  for (let k = 0; k < 6; k++) {
    // The seams' disc: 1.2 because a hexagon has to reach past the circle.
    triangle(
      [[0, 0, 0], corner(0, 0, R * 1.2, k, 0), corner(0, 0, R * 1.2, k + 1, 0)],
      [seam, seam, seam],
    );
  }

  const across = size * Math.sqrt(3);
  const down = size * 1.5;
  const rows = Math.ceil(R / down);
  const columns = Math.ceil(R / across) + 1;
  for (let j = -rows; j <= rows; j++) {
    for (let i = -columns; i <= columns; i++) {
      const x = (i + (Math.abs(j) % 2) / 2) * across;
      const z = j * down;
      if (Math.hypot(x, z) > R + size) {
        continue;
      }
      tone.copy(wax).lerp(pale, rng.next());
      edge.copy(tone).lerp(seam, 0.45);
      for (let k = 0; k < 6; k++) {
        // Stood 0.03 proud of the disc, which is what keeps the two from
        // z-fighting at the far wall.
        triangle(
          [
            [x, 0.03, z],
            corner(x, z, size * 0.95, k, 0.03),
            corner(x, z, size * 0.95, k + 1, 0.03),
          ],
          [tone, edge, edge],
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** One cell of the comb: where it is and which way round it sits. */
interface CombSite {
  position: THREE.Vector3;
  matrix: THREE.Matrix4;
  /** From the middle of the cell to its corners, in world units. */
  radius: number;
}

/**
 * Pack the dome with hexagons.
 *
 * Hexagons cannot tile a sphere, but the corners of a finely divided
 * icosahedron come within a whisker of it: each has six near-equal
 * neighbours. (A dozen on the whole sphere have five, and nobody will find
 * them.) Each cell is turned so a flat side faces its nearest neighbour, which
 * is what makes them lock together like comb instead of lying about like
 * dropped coins.
 */
function combSites(): Array<CombSite> {
  const R = INTERIOR.domeRadius - 0.3;
  const sphere = new THREE.IcosahedronGeometry(1, INTERIOR.combFrequency - 1);
  const corners = sphere.getAttribute("position");
  const points = new Map<string, THREE.Vector3>();
  const v = new THREE.Vector3();
  for (let i = 0; i < corners.count; i++) {
    v.fromBufferAttribute(corners, i);
    // A row below the floor as well, or the wall ends in a zigzag of gaps.
    if (v.y > -0.06) {
      points.set(
        v
          .toArray()
          .map(n => Math.round(n * 1000))
          .join(),
        v.clone(),
      );
    }
  }
  sphere.dispose();

  const all = [...points.values()];
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  return all.map(point => {
    const near = all
      .filter(other => other !== point && other.dot(point) > 0.95)
      .sort((a, b) => b.dot(point) - a.dot(point))
      .slice(0, 6);
    const spacing =
      (near.reduce((sum, other) => sum + other.distanceTo(point), 0) /
        Math.max(1, near.length)) *
      R;

    z.copy(point).negate();
    x.copy(near[0]).sub(point);
    x.addScaledVector(z, -x.dot(z)).normalize();
    y.crossVectors(z, x);
    const position = point.clone().multiplyScalar(R);
    // The model's rim is 1.06 to the corners; half the spacing is what there
    // is from the middle to a flat side.
    const radius = spacing / 2 / Math.cos(Math.PI / 6);
    const s = radius / 1.06;
    return {
      position,
      radius,
      matrix: new THREE.Matrix4()
        .makeBasis(x, y, z)
        .scale(v.set(s, s, 1.6))
        .setPosition(position),
    };
  });
}

/**
 * Honeycomb lining the dome wall. Per-instance colour decides whether a cell
 * reads as full of honey or empty.
 *
 * Some of them hold the brood's food. Those are the same instances as the
 * rest — the wall is the larder — recoloured for the pollen they hold and
 * given a glowing border.
 */
function createWallCells(rng: Rng): {
  mesh: THREE.InstancedMesh;
  foodCells: Array<FoodCell>;
} {
  const sites = combSites();
  // A cup of wax with honey in it, modelled opening along +Z. It is white: the
  // colour comes from the instance.
  const mesh = new THREE.InstancedMesh(
    modelGeometry("combCell"),
    vertexToon(),
    sites.length,
  );
  const full = new THREE.Color(P.cellFull);
  const amber = new THREE.Color(P.cellAmber);
  const empty = new THREE.Color(P.cellEmpty);
  const tone = new THREE.Color();
  sites.forEach((site, i) => {
    mesh.setMatrixAt(i, site.matrix);
    // Honey of different ages, so the wall glitters rather than tiles.
    tone.copy(full).lerp(amber, rng.next());
    mesh.setColorAt(i, rng.next() < INTERIOR.combFull ? tone : empty);
  });
  return {mesh, foodCells: chooseFoodCells(sites, mesh, empty)};
}

/**
 * Pick the cells that hold food, and build a border for each.
 *
 * Spread around the dome *and* up it, from FOOD.minHeight to maxHeight, so the
 * colour a baby is asking for is as likely to be up under the roof as down by
 * the floor. Each pick goes a step higher than the last and a golden angle
 * further round, and takes whichever cell is nearest, so no two in a row end
 * up side by side.
 */
function chooseFoodCells(
  sites: ReadonlyArray<CombSite>,
  mesh: THREE.InstancedMesh,
  emptyColor: THREE.Color,
): Array<FoodCell> {
  const foodCells: Array<FoodCell> = [];
  const colors = POLLEN_KINDS.map(k => new THREE.Color(POLLEN_COLOR[k]));
  const golden = Math.PI * (3 - Math.sqrt(5));
  const R = INTERIOR.domeRadius - 0.3;
  const taken = new Set<number>();
  const wanted = new THREE.Vector3();

  for (let n = 0; n < FOOD.cells; n++) {
    const y = THREE.MathUtils.lerp(
      FOOD.maxHeight,
      FOOD.minHeight,
      (n + 0.5) / FOOD.cells,
    );
    const out = Math.sqrt(R * R - y * y);
    const a = n * golden;
    wanted.set(Math.cos(a) * out, y, Math.sin(a) * out);
    let index = -1;
    let best = Infinity;
    sites.forEach((site, i) => {
      const height = site.position.y;
      const d = site.position.distanceToSquared(wanted);
      if (
        d < best &&
        !taken.has(i) &&
        height >= FOOD.minHeight &&
        height <= FOOD.maxHeight
      ) {
        best = d;
        index = i;
      }
    });
    if (index < 0) {
      break;
    }
    taken.add(index);

    const {position, radius, matrix} = sites[index];
    const kind = POLLEN_KINDS[n % POLLEN_KINDS.length];
    const color = colors[n % POLLEN_KINDS.length];

    // A six-sided torus is a hexagon. Laid on the rim of the cell it rings and
    // turned the same way, standing a little proud of it so the two don't
    // z-fight.
    const geometry = new THREE.TorusGeometry(radius * 0.94, 0.15, 6, 6);
    geometry.rotateZ(Math.PI / 6);
    const ring = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        // The far side of the dome is well past HIVE_ENV's fog, and a food
        // cell that fades out is a food cell the player can't plan a trip to.
        fog: false,
      }),
    );
    ring.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().extractRotation(matrix),
    );
    ring.position.copy(position).multiplyScalar(1 - 0.6 / position.length());

    // In from the wall along its own normal: the bee stops short of the comb
    // rather than trying to fly into it.
    const hover = position
      .clone()
      .multiplyScalar(1 - FOOD.hoverOut / position.length());

    foodCells.push({
      kind,
      position: hover,
      ring,
      setFull(isFull) {
        mesh.setColorAt(index, isFull ? color : emptyColor);
        if (mesh.instanceColor) {
          mesh.instanceColor.needsUpdate = true;
        }
      },
    });
  }

  return foodCells;
}

/** The queen's raised hexagonal dais. */
function createDais(): THREE.Group {
  const g = new THREE.Group();
  const dais = new THREE.Mesh(modelGeometry("dais"), vertexToon());
  dais.castShadow = true;
  dais.receiveShadow = true;
  g.add(dais);

  // Warm light over the throne so the centre of the dome reads as the focus.
  const lamp = new THREE.PointLight(0xffca6b, 55, 26, 2);
  lamp.position.set(0, 7.5, 0);
  g.add(lamp);

  return g;
}
