import * as THREE from "three";
import {CAMERA, HOUSE} from "../config";
import {
  fadeInFront,
  type NearFade,
  type Vec3Like,
} from "../../../shared/fadeInFront";
import {
  PALETTE as C,
  surface,
  texture,
  waterMaterial,
} from "../render/materials";
import {books} from "./books";
import {groundLight} from "./ground";
import {Kit, solid, type Solid} from "./kit";

/** Water: touch it and it is a splash and back to dry floor. */
export interface Pool {
  d0: number;
  d1: number;
  level: number;
  /** How far down it goes. */
  bottom: number;
}

export interface Room {
  name: string;
  /** What to say as the cat walks in. */
  hint: string;
  d0: number;
  d1: number;
  /** Where the door out of it is. The doors wander from side to side so the
   *  way through is never one straight line. */
  doorX: number;
  wall: number;
  skirting: number;
  floor: [number, number];
  tiles: "boards" | "tiles";
  curtain: [number, number];
}

/** Where the bookcase stands, against the right-hand wall. */
const BOOKCASE_D = 29.4;

export const ROOMS: ReadonlyArray<Room> = [
  {
    name: "The bedroom",
    hint: "Jump over the stripy snake, then over the bed!",
    d0: -3,
    d1: 18,
    doorX: -3,
    wall: 0x9fc0e2,
    skirting: C.white,
    floor: [0xb9824c, 0xab7541],
    tiles: "boards",
    curtain: [0x3c68a8, 0x4676b8],
  },
  {
    name: "The living room",
    hint: "Mind the robot vacuums!",
    d0: 18,
    d1: 40,
    doorX: 2.5,
    wall: 0xe9b877,
    skirting: C.white,
    floor: [0x8f5630, 0x844d2a],
    tiles: "boards",
    curtain: [0x1f7d79, 0x278c88],
  },
  {
    name: "The kitchen",
    hint: "The sink has overflowed! Keep your paws dry.",
    d0: 40,
    d1: 62,
    doorX: -2,
    wall: 0xf0d582,
    skirting: C.white,
    floor: [0xfaf4e6, 0x6fb0a4],
    tiles: "tiles",
    curtain: [0xc9492f, 0xd6573c],
  },
  {
    name: "The bathroom",
    hint: "Hop across the bath on the ducks!",
    d0: 62,
    d1: 80,
    doorX: 2.5,
    wall: 0x8fcfd1,
    skirting: 0x6fbfc6,
    floor: [0xffffff, 0xa9d3df],
    tiles: "tiles",
    curtain: [0xeef4f4, 0xdfeaea],
  },
  {
    name: "The playroom",
    hint: "Dodge the wool, climb the blocks!",
    d0: 80,
    d1: 104,
    doorX: 0,
    wall: 0xe8a0b8,
    skirting: C.white,
    floor: [0xc99559, 0xbd894d],
    tiles: "boards",
    curtain: [0x6f4aa6, 0x7d57b5],
  },
  {
    name: "The cat corner",
    hint: "There it is! Dinner!",
    d0: 104,
    d1: 116,
    doorX: 0,
    wall: 0xa6cf92,
    skirting: C.white,
    floor: [0xb9824c, 0xab7541],
    tiles: "boards",
    curtain: [0xd98a2b, 0xe59a3c],
  },
];

export const START_D = 1;
export const FEEDER_D = 111;
/** As far as the cat can go: just short of the end wall. */
const LAST_D = 115.4;
const FIRST_D = -1.5;

/** Fishy treats: x, d, and how high the floor under them is. A row of them is
 *  also the hint for which way to go. */
export const TREATS: ReadonlyArray<readonly [number, number, number]> = [
  // Bedroom: one over the snake, two on the bed, one on the way out.
  [0, 5.5, 1.1],
  [-1.5, 11, 1.5],
  [-4.5, 12.4, 1.5],
  [-3, 16, 0],
  // Living room: the sofa, and the top of its back.
  [3.5, 24.5, 1.1],
  [-3, 28.8, 1],
  [0.5, 30.2, 2.1],
  [4.4, 35, 1],
  // Kitchen: every hop, and a secret up on the worktop.
  [2.2, 48.9, 1.3],
  [-2.2, 48.9, 1.3],
  [-6, 53.6, 2.6],
  [0, 55.4, 1.5],
  // Bathroom.
  [-4.5, 64.5, 0],
  [0, 70.7, 1.15],
  [3.5, 78, 0],
  // Playroom.
  [-4, 86, 0],
  [4, 89, 0],
  [-1.2, 95.5, 2.5],
  [4.5, 97.6, 3.6],
  [-4, 102.8, 0],
];

/** How dry the cat has to be to be standing in it. */
export const POOLS: ReadonlyArray<Pool> = [
  {d0: 44.6, d1: 58, level: 0.08, bottom: -2.3},
  {d0: 66.6, d1: 75.4, level: 0.8, bottom: -1.7},
];

/** Where a wet cat is put back, in order: the last one it has walked past.
 *  Each is on dry floor with nothing rolling over it. */
export const SAFE_SPOTS: ReadonlyArray<{x: number; d: number}> = [
  {x: 0, d: START_D},
  {x: -3, d: 19.6},
  {x: 2.5, d: 41.8},
  {x: 0, d: 59.6},
  {x: -2, d: 64},
  {x: 2.5, d: 77.6},
];

const POOL_SIDE = 0x4f9dbb;

/** A colour as it looks through a couple of units of water. */
function underwater(colour: number): number {
  return new THREE.Color(colour)
    .lerp(new THREE.Color(C.water), 0.38)
    .multiplyScalar(0.86)
    .getHex();
}

/** A stretch of floor, cut wherever a pool begins or ends in it. */
function levels(
  from: number,
  to: number,
): Array<{a: number; b: number; y: number; wet: boolean}> {
  const cuts = [from, to];
  for (const {d0, d1} of POOLS) {
    cuts.push(...[d0, d1].filter(d => d > from && d < to));
  }
  cuts.sort((p, q) => p - q);
  return cuts.slice(1).map((b, i) => {
    const a = cuts[i];
    const pool = POOLS.find(p => (a + b) / 2 > p.d0 && (a + b) / 2 < p.d1);
    return {a, b, y: pool ? pool.bottom : 0, wet: !!pool};
  });
}

interface DoorWall {
  d: number;
  material: THREE.MeshStandardMaterial;
  mesh: THREE.Mesh;
  shown: number;
}

/**
 * The house: six rooms one behind the other, open at the top like a doll's
 * house, with the furniture that makes the course.
 */
export class House {
  readonly group = new THREE.Group();
  readonly solids: Array<Solid> = [];

  private readonly fade: NearFade<THREE.MeshStandardMaterial>;
  private readonly lettering: NearFade<THREE.MeshStandardMaterial>;
  private readonly doorWalls: Array<DoorWall> = [];
  private readonly windows: Array<{side: number; d: number}> = [];
  private readonly wet = {value: 0};

  constructor() {
    this.fade = fadeInFront(
      new THREE.MeshStandardMaterial({vertexColors: true}),
      {
        band: 1.2,
        cutoff: 0.05,
        cacheKey: "cat-furniture",
      },
    );
    // The titles have to go when the books behind them do.
    this.lettering = fadeInFront(
      new THREE.MeshStandardMaterial({roughness: 0.7, depthWrite: false}),
      {band: 1.2, cutoff: 0.05, cacheKey: "cat-lettering"},
    );
    // After the fade, which would otherwise be written over.
    texture(this.fade.material);
    this.shell();
    const rooms = [
      this.bedroom,
      this.livingRoom,
      this.kitchen,
      this.bathroom,
      this.playroom,
      this.catCorner,
    ];
    for (const furnish of rooms) {
      const kit = new Kit();
      furnish.call(this, kit);
      this.group.add(kit.mesh(this.fade.material));
    }
    for (const pool of POOLS) {
      this.water(pool);
    }
    this.group.add(
      groundLight(
        this.solids,
        this.windows,
        POOLS,
        ROOMS[0].d0,
        ROOMS[ROOMS.length - 1].d1,
      ),
    );
  }

  /** Puts a block in the way, and draws nothing. */
  private block(
    x: number,
    d: number,
    w: number,
    depth: number,
    top: number,
    under = 0,
  ): void {
    this.solids.push(solid(x, d, w, depth, under, top));
  }

  // ---- floors and walls ---------------------------------------------------

  private shell(): void {
    const floor = new Kit();
    const sides = new Kit();
    const H = HOUSE.wallHeight;
    const half = HOUSE.half;
    ROOMS.forEach((room, i) => {
      const long = room.d1 - room.d0;
      const mid = (room.d0 + room.d1) / 2;
      floor.of(room.tiles === "boards" ? "wood" : "tile");
      if (room.tiles === "boards") {
        // Boards run the way you are going, in two lengths, so the floor
        // slides past and says how fast.
        for (let b = 0; b < 14; b++) {
          const cut = room.d0 + long * (b % 2 ? 0.38 : 0.62);
          for (const [a, z, tone] of [
            [room.d0, cut, b % 2],
            [cut, room.d1, b % 3 ? 1 - (b % 2) : b % 2],
          ]) {
            floor.box(
              -half + b + 0.5,
              (a + z) / 2,
              -0.2,
              0.97,
              z - a - 0.03,
              0.2,
              room.floor[tone],
              0,
            );
          }
        }
        floor.box(0, mid, -0.3, half * 2, long, 0.28, C.woodDark, 0);
      } else {
        const size = 2;
        for (let d = 0; d < long / size; d++) {
          const from = room.d0 + d * size;
          for (const {a, b, y, wet} of levels(from, from + size)) {
            floor.of("tile");
            for (let x = 0; x < (half * 2) / size; x++) {
              const tone = room.floor[(x + d) % 2];
              floor.box(
                -half + (x + 0.5) * size,
                (a + b) / 2,
                y - 0.2,
                // A gap for the grout, and an edge that catches the light.
                size - 0.05,
                b - a - 0.05,
                0.2,
                wet ? underwater(tone) : tone,
                0.025,
              );
            }
            const grout = wet ? underwater(0xb9b2a4) : 0xb9b2a4;
            floor
              .of("plaster")
              .box(0, (a + b) / 2, y - 0.3, half * 2, b - a, 0.285, grout, 0);
          }
        }
      }

      const t = HOUSE.wallThick;
      for (const side of [-1, 1]) {
        sides
          .of("plaster")
          .box(side * (half + t / 2), mid, 0, t, long, H, room.wall, 0);
        sides.of("paint");
        // Proud of the wall, or the two faces would flicker.
        sides.box(
          side * (half - 0.05),
          mid,
          0,
          0.1,
          long,
          0.45,
          room.skirting,
          0,
        );
      }
      this.decorate(sides, room, i);

      if (i < ROOMS.length - 1) {
        this.doorWall(room, ROOMS[i + 1]);
      }
    });

    const end = ROOMS[ROOMS.length - 1];
    sides
      .of("plaster")
      .box(0, end.d1 + 0.2, 0, half * 2 + 0.8, 0.4, H, end.wall, 0);
    sides
      .of("paint")
      .box(0, end.d1 - 0.05, 0, half * 2, 0.1, 0.45, end.skirting, 0);
    // The window over the feeder, and the sun going down in it.
    this.window(sides, 0, end.d1 - 0.05, true);

    this.group.add(floor.mesh(surface(), false));
    this.group.add(sides.mesh(surface(), false));
  }

  /** Windows and pictures down the side walls. */
  private decorate(kit: Kit, room: Room, index: number): void {
    const long = room.d1 - room.d0;
    const count = Math.floor(long / 7);
    for (let i = 0; i < count; i++) {
      const d = room.d0 + ((i + 0.5) * long) / count;
      for (const side of [-1, 1]) {
        if (side > 0 && Math.abs(d - BOOKCASE_D) < 2) {
          // Anything hung here would stick out from behind the books.
          continue;
        }
        const x = side * (HOUSE.half - 0.05);
        if ((i + index + (side > 0 ? 1 : 0)) % 2 === 0) {
          this.windows.push({side, d});
          kit.box(x, d, 2.7, 0.14, 3, 2.7, C.white, 0.04);
          kit.of("gloss");
          kit.box(x - side * 0.05, d, 2.9, 0.14, 2.6, 2.3, 0x9fd6f5, 0);
          kit.of("paint");
          // A sill, and a pair of curtains pushed back.
          kit.box(x - side * 0.14, d, 2.58, 0.42, 3.3, 0.14, C.white, 0.04);
          kit.box(x - side * 0.22, d, 5.62, 0.1, 4.6, 0.1, C.gold, 0.04);
          kit.of("cloth");
          for (const end of [-1, 1]) {
            for (let f = 0; f < 4; f++) {
              const at = d + end * (1.55 + f * 0.17);
              kit.cylinder(
                x - side * 0.22,
                at,
                1.9,
                0.11,
                3.75,
                f % 2 ? room.curtain[0] : room.curtain[1],
              );
            }
          }
          kit.of("paint");
          kit.box(x - side * 0.1, d, 2.9, 0.14, 0.12, 2.3, C.white, 0);
          kit.box(x - side * 0.1, d, 4, 0.14, 2.6, 0.12, C.white, 0);
        } else {
          const art = [C.teal, C.red, C.purple, C.green, C.orange, C.blue];
          kit.box(x, d, 3, 0.14, 1.9, 1.7, C.woodDark, 0.03);
          kit.box(x - side * 0.05, d, 3.15, 0.14, 1.6, 1.4, C.cream, 0);
          // A fish, in every picture in the house. It is a cat's house.
          const colour = art[(i + index * 2) % art.length];
          kit.ball(x - side * 0.11, d, 3.85, 0.05, 0.32, 0.5, colour);
          kit.ball(x - side * 0.11, d - 0.52, 3.85, 0.05, 0.28, 0.16, colour);
        }
      }
    }
  }

  private window(kit: Kit, x: number, d: number, sunset: boolean): void {
    kit.box(x, d, 3.1, 5.4, 0.16, 3.5, C.white, 0.05);
    kit.box(x, d - 0.06, 3.3, 5, 0.16, 3.1, sunset ? 0xffc27a : 0xa8dcf7, 0);
    kit.box(x, d - 0.1, 3.3, 5, 0.16, 1, 0xf58f6c, 0);
    kit.ball(x + 1.1, d - 0.16, 4.4, 0.55, 0.55, 0.06, 0xfff0a8);
    kit.box(x, d - 0.2, 3.3, 0.14, 0.16, 3.1, C.white, 0);
    kit.box(x, d - 0.2, 4.9, 5, 0.16, 0.14, C.white, 0);
  }

  /**
   * The wall between two rooms, with a doorway in it.
   *
   * One mesh each with a material of its own, because the whole wall has to
   * go once the cat is through: the camera is still on the far side of it,
   * and a hole just big enough to see the cat would hide the room ahead.
   */
  private doorWall(room: Room, next: Room): void {
    const kit = new Kit();
    const {half, wallHeight: H, wallThick: t} = HOUSE;
    const w = HOUSE.doorWidth;
    const h = HOUSE.doorHeight;
    const d = room.d1;
    const left = room.doorX - w / 2;
    const right = room.doorX + w / 2;
    // One piece with a notch cut in it. Three pieces side by side showed a
    // hairline at each join, all the way up the wall.
    const shape = new THREE.Shape(
      [
        [-half, 0],
        [left, 0],
        [left, h],
        [right, h],
        [right, 0],
        [half, 0],
        [half, H],
        [-half, H],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
    const slab = new THREE.ExtrudeGeometry(shape, {
      depth: t,
      bevelEnabled: false,
    });
    slab.translate(0, 0, -d - t / 2);
    kit.of("plaster").add(slab, room.wall);
    kit.of("paint");
    for (const [a, b] of [
      [-half, left],
      [right, half],
    ]) {
      const x = (a + b) / 2;
      kit.box(x, d - t / 2, 0, b - a, 0.1, 0.45, room.skirting, 0);
      this.block(x, d, b - a, t, 40);
    }
    // The frame, in the colour of the room you are going to.
    for (const x of [left, right]) {
      kit.box(x, d, 0, 0.3, t + 0.2, h + 0.15, C.white, 0.04);
    }
    kit.box(room.doorX, d, h, w + 0.3, t + 0.2, 0.3, C.white, 0.04);
    kit.box(room.doorX, d - 0.32, h + 0.45, 1.5, 0.1, 0.6, next.wall, 0.05);
    kit.ball(room.doorX, d - 0.4, h + 0.7, 0.16, 0.13, 0.04, C.ink);
    for (const [px, py] of [
      [-0.2, 0.86],
      [-0.07, 0.94],
      [0.07, 0.94],
      [0.2, 0.86],
    ]) {
      kit.ball(room.doorX + px, d - 0.4, h + py, 0.05, 0.065, 0.04, C.ink);
    }

    const material = surface();
    material.transparent = true;
    const mesh = kit.mesh(material, false);
    this.group.add(mesh);
    this.doorWalls.push({d, material, mesh, shown: 1});
  }

  private water(pool: Pool): void {
    const long = pool.d1 - pool.d0;
    // The four sides of the hole, from the floor down.
    const sides = new Kit().of("tile");
    const mid = (pool.d0 + pool.d1) / 2;
    const {bottom} = pool;
    for (const side of [-1, 1]) {
      const x = side * (HOUSE.half + 0.1);
      sides.box(x, mid, bottom, 0.2, long, -bottom, POOL_SIDE, 0);
    }
    for (const d of [pool.d0 - 0.1, pool.d1 + 0.1]) {
      sides.box(
        0,
        d,
        bottom,
        HOUSE.half * 2,
        0.2,
        -bottom - 0.01,
        POOL_SIDE,
        0,
      );
    }
    this.group.add(sides.mesh(surface(), false));

    const geo = new THREE.PlaneGeometry(HOUSE.half * 2, long);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMaterial(this.wet));
    mesh.position.set(0, pool.level, -(pool.d0 + pool.d1) / 2);
    mesh.receiveShadow = true;
    // Over the floor's painted shadows, which are see-through as well.
    mesh.renderOrder = 2;
    this.group.add(mesh);
  }

  // ---- the rooms ----------------------------------------------------------

  private bedroom(k: Kit): void {
    // The cat's own bed, which is where every run starts.
    k.of("cloth").cylinder(0, START_D, 0, 1.25, 0.12, C.purple);
    const rim = new THREE.TorusGeometry(1.2, 0.26, 20, 56);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, 0.18, -START_D);
    k.add(rim, 0xb594e0);

    // A stripy draught snake, wall to wall: the first jump, and there is no
    // way round it.
    const stripes = [C.green, C.yellow];
    for (let i = 0; i < 14; i++) {
      k.box(-6.5 + i, 5.5, 0, 1.02, 0.76, 0.72, stripes[i % 2], 0.3);
    }
    k.ball(-6.2, 5.5, 0.55, 0.75, 0.5, 0.55, C.green);
    k.of("gloss").ball(-6, 5.05, 0.85, 0.12, 0.14, 0.1, C.ink);
    k.ball(-5.6, 5.05, 0.85, 0.12, 0.14, 0.1, C.ink);
    this.block(0, 5.5, 14, 0.7, 0.68);

    // The bed, right across the room, head against the left-hand wall.
    k.box(-1.9, 11.5, 0.25, 10, 4, 0.5, C.wood);
    k.of("cloth").box(-1.8, 11.5, 0.6, 9.8, 3.8, 0.6, C.white, 0.2);
    k.box(-0.4, 11.5, 0.72, 7.1, 4.1, 0.78, C.blue, 0.22);
    k.box(-3.4, 11.5, 0.78, 0.9, 4.14, 0.76, 0xcfe3fa, 0.22);
    k.box(-5.6, 10.5, 1.15, 1.5, 1.6, 0.45, C.white, 0.2);
    k.box(-5.6, 12.5, 1.15, 1.5, 1.6, 0.45, C.white, 0.2);
    k.box(-6.8, 11.5, 0, 0.3, 4.2, 2.7, C.woodDark);
    for (let i = 0; i < 6; i++) {
      k.ball(-2.2 + i * 1.05, 9.47, 1.1, 0.16, 0.16, 0.04, C.yellow);
    }
    this.block(-1.9, 11.5, 10.2, 4.1, 1.5);

    // The wardrobe takes up what is left, so it is the bed or nothing.
    k.box(5.1, 11.5, 0, 3.7, 4, 6, C.woodLight);
    k.box(4.2, 9.5, 0.3, 1.6, 0.1, 5.3, C.wood, 0.03);
    k.box(6, 9.5, 0.3, 1.6, 0.1, 5.3, C.wood, 0.03);
    k.ball(4.8, 9.4, 2.8, 0.1, 0.1, 0.1, C.gold);
    k.ball(5.4, 9.4, 2.8, 0.1, 0.1, 0.1, C.gold);
    this.block(5.1, 11.5, 3.8, 4, 40);

    k.of("cloth");
    // Slippers, and a little table with a lamp.
    for (const x of [1.3, 2.1]) {
      k.box(x, 15.6, 0, 0.6, 1.2, 0.18, C.red, 0.08);
      k.box(x, 15.9, 0.08, 0.62, 0.6, 0.26, C.pink, 0.12);
    }
    k.box(5.9, 16, 0, 1.6, 1.6, 1.4, C.wood);
    this.block(5.9, 16, 1.6, 1.6, 1.4);
    k.of("gloss").cylinder(5.9, 16, 1.4, 0.35, 0.7, C.teal, 0.15);
    k.of("cloth").cylinder(5.9, 16, 2, 0.7, 0.7, C.yellow, 0.42);
  }

  private livingRoom(k: Kit): void {
    k.of("cloth").box(0, 23.4, 0, 10, 6.4, 0.03, C.red, 0);
    k.box(0, 23.4, 0.01, 9.2, 5.6, 0.04, 0xf6b26b, 0);
    k.box(0, 23.4, 0.02, 8, 4.4, 0.05, C.red, 0);

    // The sofa, seat then back: two jumps, one on top of the other.
    k.box(-2.2, 28.9, 0.15, 9.6, 1.8, 0.55, C.teal, 0.15);
    for (let i = 0; i < 3; i++) {
      k.box(-5.2 + i * 3, 28.85, 0.6, 2.9, 1.75, 0.4, 0x56c7c2, 0.16);
    }
    k.box(-2.2, 30.2, 0.15, 9.6, 0.9, 1.95, C.teal, 0.2);
    k.box(-5.4, 29.55, 0.95, 1.1, 0.35, 0.85, C.yellow, 0.16);
    this.block(-2.2, 28.9, 9.6, 1.8, 1);
    this.block(-2.2, 30.2, 9.6, 0.9, 2.1);

    k.of("paint");
    // A bookcase fills the rest of the wall.
    k.box(4.8, BOOKCASE_D, 0, 4.3, 2.4, 6, C.woodDark);
    for (let shelf = 0; shelf < 4; shelf++) {
      k.box(4.8, 28.18, 0.3 + shelf * 1.4, 3.9, 0.1, 1.2, 0x6f4526, 0);
    }
    this.group.add(books(k, 4.8, 28.12, this.lettering.material));
    this.block(4.8, BOOKCASE_D, 4.4, 2.6, 40);

    // Coffee table, plant, and a television nobody is watching.
    k.box(4.4, 35, 0.8, 3, 1.8, 0.2, C.wood);
    for (const [x, d] of [
      [3.1, 34.3],
      [5.7, 34.3],
      [3.1, 35.7],
      [5.7, 35.7],
    ]) {
      k.box(x, d, 0, 0.2, 0.2, 0.85, C.woodDark, 0.03);
    }
    this.block(4.4, 35, 3, 1.8, 1);
    this.plant(k, -6, 38.4);
    this.plant(k, 6, 19.6);
    k.of("gloss").box(-6.7, 24, 1.4, 0.3, 3.4, 2, C.ink);
    k.box(-6.55, 24, 1.55, 0.1, 3.1, 1.7, 0x6fc3e8, 0);
    k.box(-6.4, 24, 0, 1, 3.8, 1.2, C.woodLight);
    this.block(-6.4, 24, 1.1, 3.8, 1.2);
  }

  private plant(k: Kit, x: number, d: number): void {
    k.of("gloss").cylinder(x, d, 0, 0.42, 0.8, C.orange, 0.56);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const leaf = new THREE.SphereGeometry(1, 10, 8);
      leaf.scale(0.22, 0.85, 0.08);
      leaf.translate(0, 0.7, 0);
      leaf.rotateX(0.65);
      leaf.rotateY(a);
      leaf.translate(x, 0.8, -d);
      k.add(leaf, i % 2 ? C.green : C.greenDark);
    }
    this.block(x, d, 0.95, 0.95, 1.6);
  }

  private kitchen(k: Kit): void {
    // Worktops down both sides, too high from the floor. From a stool they
    // are not, and there is a treat up there for whoever finds that out.
    const deep = POOLS[0].bottom;
    for (const side of [-1, 1]) {
      const x = side * 6.1;
      // The cupboards go all the way down.
      k.box(x, 52, deep, 1.7, 12, 0.02 - deep, 0xbfd8dc, 0);
      k.box(x, 52.5, 0, 1.7, 13, 2.35, C.white);
      k.box(x - side * 0.08, 52.5, 2.35, 1.9, 13.1, 0.25, C.wood);
      for (let i = 0; i < 6; i++) {
        const d = 47.1 + i * 2.15;
        k.box(x - side * 0.86, d, 0.3, 0.1, 1.9, 1.85, 0xa7d5cb, 0.04);
        k.ball(x - side * 0.95, d + 0.65, 1.9, 0.08, 0.08, 0.08, C.greyDark);
      }
      this.block(x - side * 0.05, 52.5, 1.85, 13.1, 2.6);
    }

    // The sink that did it, water still coming over the edge.
    k.box(6.1, 51, 2.5, 1.3, 2, 0.14, C.grey);
    k.of("gloss").box(6.1, 51, 2.62, 1.1, 1.8, 0.04, C.water, 0);
    k.cylinder(6.6, 51, 2.6, 0.09, 1, C.greyDark);
    k.box(6.3, 51, 3.5, 0.7, 0.18, 0.16, C.greyDark, 0.06);
    k.cylinder(6.05, 51, 2.6, 0.08, 0.9, 0x9fe0f7);
    k.box(5.06, 51, 0, 0.1, 1.3, 2.64, 0x86d6f2, 0.04);
    k.of("gloss");
    // A kettle and a cake on the other one.
    k.cylinder(-6.2, 48.4, 2.6, 0.45, 0.7, C.red, 0.32);
    k.ball(-6.2, 48.4, 3.35, 0.1, 0.1, 0.1, C.ink);
    k.of("plaster").cylinder(-6.2, 57, 2.6, 0.6, 0.4, 0xf7c6d4);
    k.cylinder(-6.2, 57, 3, 0.6, 0.12, C.white);
    k.ball(-6.2, 57, 3.2, 0.13, 0.13, 0.13, C.red);

    k.of("gloss");
    // The fridge, by the door.
    k.box(-5.9, 43.4, 0, 2.1, 2.2, 5, 0xeaf1f5, 0.15);
    k.box(-5.9, 42.28, 3.2, 2, 0.1, 0.06, C.greyDark, 0);
    k.box(-5.2, 42.2, 1.8, 0.12, 0.16, 1.1, C.greyDark, 0.04);
    k.box(-5.2, 42.2, 3.5, 0.12, 0.16, 0.8, C.greyDark, 0.04);
    this.block(-5.9, 43.4, 2.1, 2.2, 40);

    // The hops. First an upside-down washing basket,
    k.box(0, 46.6, 0, 2.6, 1.8, 0.8, C.orange, 0.16);
    // propped on another one,
    k.box(0, 46.6, deep, 1.7, 1.2, -deep, C.orange, 0.12);
    k.box(0, 46.6, 0.12, 2.68, 1.88, 0.12, C.yellow, 0.05);
    this.block(0, 46.6, 2.5, 1.7, 0.8);
    // then a stool on whichever side you fancy,
    for (const x of [-2.2, 2.2]) {
      k.cylinder(x, 48.9, 1.05, 1, 0.25, C.red);
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        k.cylinder(
          x + a * 0.55,
          48.9 + b * 0.55,
          deep,
          0.1,
          1.1 - deep,
          C.woodLight,
        );
      }
      this.block(x, 48.9, 1.8, 1.8, 1.3);
    }
    // the tea tray, which floats about (movers.ts), and the kitchen table.
    k.box(0, 55.4, 1.3, 4.4, 2, 0.2, C.wood);
    k.box(0, 55.4, 1.46, 3.2, 1.3, 0.05, 0xe9f3fb, 0.02);
    for (const [x, d] of [
      [-1.9, 54.7],
      [1.9, 54.7],
      [-1.9, 56.1],
      [1.9, 56.1],
    ]) {
      k.box(x, d, deep, 0.22, 0.22, 1.35 - deep, C.woodDark, 0.03);
    }
    this.block(0, 55.4, 4.4, 2, 1.5);
    k.of("cloth");
    // Rolled-up towels where the water stops, which is why it stops.
    for (const d of [44.4, 58.2]) {
      for (let i = 0; i < 4; i++) {
        k.box(
          -5.25 + i * 3.5,
          d,
          0,
          3.45,
          0.4,
          0.24,
          i % 2 ? C.pink : 0xf9dbe1,
          0.12,
        );
      }
      this.block(0, d, 14, 0.36, 0.22);
    }
  }

  private bathroom(k: Kit): void {
    k.of("gloss");
    // The bath goes from wall to wall. It is a very big bath.
    for (const d of [66.2, 75.8]) {
      k.box(0, d, 0, 14, 0.8, 1.1, C.white, 0.18);
      this.block(0, d, 14, 0.8, 1.1);
    }
    for (const x of [-6.8, 6.8]) {
      k.box(x, 71, 0, 0.4, 10, 1.3, C.white, 0.1);
      k.box(x, 71, POOLS[1].bottom, 0.38, 8.8, 1.9, POOL_SIDE, 0);
      this.block(x, 71, 0.4, 10, 1.3);
    }
    k.cylinder(6.5, 71, 1.3, 0.12, 1.2, C.gold);
    k.box(6.1, 71, 2.4, 1, 0.24, 0.24, C.gold, 0.08);
    // The big sponge in the middle: the one thing in the bath that keeps
    // still.
    k.of("wool").box(0, 70.7, 0.45, 3, 1.7, 0.7, C.yellow, 0.2);
    for (const [x, d] of [
      [-1, 70.3],
      [-0.2, 71.1],
      [0.6, 70.4],
      [1.1, 71],
      [-0.7, 70.9],
    ]) {
      k.cylinder(x, d, 1.13, 0.12, 0.03, 0xe0ae30);
    }
    this.block(0, 70.7, 3, 1.7, 1.15);
    k.of("gloss");
    // Bubbles along the edges.
    for (let i = 0; i < 26; i++) {
      const s = 0.18 + ((i * 37) % 10) * 0.03;
      const x = (i % 2 ? 1 : -1) * (5.3 + ((i * 53) % 10) * 0.12);
      k.ball(x, 67.4 + ((i * 29) % 75) / 10, 0.86, s, s, s, 0xf4fcff);
    }

    k.of("wool").box(-2, 63.9, 0, 3.4, 1.7, 0.04, 0xf7a9b8, 0);
    k.box(2.5, 77.8, 0, 3.4, 1.7, 0.04, 0xf7a9b8, 0);
    // Sink on one side, laundry on the other.
    k.of("gloss").cylinder(6, 64, 0, 0.35, 1.5, C.white);
    k.box(6, 64, 1.4, 1.7, 1.5, 0.5, C.white, 0.2);
    this.block(6, 64, 1.7, 1.5, 1.9);
    k.cylinder(-5.9, 78.2, 0, 0.7, 1.4, C.woodLight, 0.85);
    k.of("cloth").ball(-5.9, 78.2, 1.4, 0.7, 0.35, 0.7, C.blue);
    this.block(-5.9, 78.2, 1.5, 1.5, 1.5);
  }

  private playroom(k: Kit): void {
    k.of("cloth");
    // A track of coloured mats, one under each ball of wool.
    [C.teal, C.yellow, C.purple].forEach((colour, i) => {
      k.box(0, 84.5 + i * 3, 0, 14, 1.5, 0.03, colour, 0);
    });

    k.of("paint");
    // Building blocks: up, across, up, and over the top.
    const colours = [C.red, C.yellow, C.blue, C.green, C.purple, C.orange];
    const w = 14 / 6;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6; i++) {
        const x = -7 + (i + 0.5) * w;
        this.toyBlock(k, x, 97.6, row * 1.2, w, 1.6, 1.2, colours, i + row * 2);
      }
    }
    this.block(0, 97.6, 14, 1.6, 3.6);
    this.toyBlock(k, -4.2, 95.5, 0, 2.6, 2.6, 1.3, colours, 4);
    this.block(-4.2, 95.5, 2.6, 2.6, 1.3);
    this.toyBlock(k, -1.4, 95.5, 0, 2.6, 2.6, 1.25, colours, 3);
    this.toyBlock(k, -1.4, 95.5, 1.25, 2.6, 2.6, 1.25, colours, 0);
    this.block(-1.4, 95.5, 2.6, 2.6, 2.5);

    // The train line, and the two tunnels it goes in and out of.
    for (let i = 0; i < 28; i++) {
      k.box(-6.75 + i * 0.5, 101.3, 0, 0.2, 1.5, 0.05, C.woodDark, 0);
    }
    for (const d of [100.85, 101.75]) {
      k.box(0, d, 0.04, 14, 0.12, 0.08, C.greyDark, 0);
    }
    for (const side of [-1, 1]) {
      const arch = new THREE.CylinderGeometry(1.05, 1.05, 0.24, 24);
      arch.rotateZ(Math.PI / 2);
      arch.translate(side * 6.98, 0.75, -101.3);
      k.add(arch, C.ink);
    }

    // A teddy, watching.
    const fur = 0xb98352;
    k.of("wool").ball(5.6, 92.6, 0.7, 0.75, 0.8, 0.65, fur);
    k.ball(5.6, 92.6, 1.8, 0.6, 0.55, 0.52, fur);
    k.ball(5.6, 92.05, 1.7, 0.26, 0.2, 0.14, C.cream);
    k.ball(5.6, 91.9, 1.76, 0.08, 0.07, 0.06, C.ink);
    for (const s of [-1, 1]) {
      k.ball(5.6 + s * 0.45, 92.6, 2.25, 0.2, 0.2, 0.12, fur);
      k.ball(5.6 + s * 0.22, 92.08, 1.98, 0.06, 0.07, 0.05, C.ink);
      k.ball(5.6 + s * 0.45, 92, 0.25, 0.27, 0.27, 0.5, fur);
      k.ball(5.6 + s * 0.72, 92.4, 0.95, 0.2, 0.45, 0.22, fur);
    }
    this.block(5.6, 92.5, 1.5, 1.3, 2.2);
  }

  /** A wooden block with a paler panel let into its front. */
  private toyBlock(
    k: Kit,
    x: number,
    d: number,
    y: number,
    w: number,
    depth: number,
    h: number,
    colours: ReadonlyArray<number>,
    pick: number,
  ): void {
    const colour = colours[pick % colours.length];
    k.box(x, d, y, w - 0.03, depth, h - 0.02, colour, 0.08);
    const front = d - depth / 2;
    k.box(x, front, y + 0.16, w - 0.4, 0.05, h - 0.34, C.cream, 0);
    k.ball(x, front - 0.03, y + h / 2, 0.28, 0.28, 0.04, colour);
  }

  private catCorner(k: Kit): void {
    k.of("wool").cylinder(0, FEEDER_D, 0, 3, 0.03, C.teal);
    k.cylinder(0, FEEDER_D, 0.01, 2.6, 0.04, 0x8bd6d0);

    // A scratching post with a shelf on it, on each side.
    for (const side of [-1, 1]) {
      const x = side * 5.4;
      k.box(x, 112, 0, 2, 2, 0.25, C.purple, 0.08);
      for (let i = 0; i < 9; i++) {
        k.cylinder(
          x,
          112,
          0.25 + i * 0.25,
          0.3,
          0.25,
          i % 2 ? 0xc9a673 : 0xb8925e,
        );
      }
      k.box(x, 112, 2.5, 1.9, 1.7, 0.25, C.purple, 0.1);
      this.block(x, 112, 2, 2, 0.25);
      this.block(x, 112, 0.7, 0.7, 2.5);
      this.block(x, 112, 1.9, 1.7, 2.75, 2.5);
    }
  }

  // ---- every frame --------------------------------------------------------

  /** `d` is how far through the house the cat is. */
  render(
    time: number,
    dt: number,
    d: number,
    eye: Vec3Like,
    cat: Vec3Like,
  ): void {
    this.fade.setFocus(eye, cat, CAMERA.clearRadius);
    this.lettering.setFocus(eye, cat, CAMERA.clearRadius);
    for (const wall of this.doorWalls) {
      const want = d > wall.d - 0.4 ? 0 : 1;
      const step = dt / HOUSE.wallFade;
      wall.shown = Math.max(
        0,
        Math.min(1, wall.shown + Math.sign(want - wall.shown) * step),
      );
      wall.material.opacity = wall.shown;
      wall.material.depthWrite = wall.shown > 0.99;
      wall.mesh.visible = wall.shown > 0.01;
    }
    this.wet.value = time;
  }

  static clampD(d: number): number {
    return Math.max(FIRST_D, Math.min(LAST_D, d));
  }
}
