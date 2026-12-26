import * as THREE from "three";
import {CAT, PRINTS, SECRETS} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {EAVES, GOLDEN, INK, SECRET} from "../world/house";
import {Kit, solid, type Solid} from "../world/kit";
import type {Mover} from "../world/movers";

/** A splash as wide as the room, wavy where it stops at each end. */
function spilt(): THREE.BufferGeometry {
  const {d0, d1} = INK;
  const shape = new THREE.Shape();
  const wavy = (x: number): number =>
    0.16 * Math.sin(x * 1.7) + 0.1 * Math.sin(x * 3.9 + 1);
  const many = 56;
  for (let i = 0; i <= many; i++) {
    const x = -7 + (i / many) * 14;
    shape[i ? "lineTo" : "moveTo"](x, d0 + wavy(x));
  }
  for (let i = many; i >= 0; i--) {
    const x = -7 + (i / many) * 14;
    shape.lineTo(x, d1 + wavy(x + 5));
  }
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** The parts of the library that do something: the ink, the golden book, and
 *  the bookcase that it opens. */
export class Library {
  readonly group = new THREE.Group();
  readonly solids: ReadonlyArray<Solid>;
  onOpen: () => void = () => {};

  private readonly door = new THREE.Group();
  private readonly shut: Solid;
  private readonly gold = new THREE.Group();
  private readonly shine: THREE.Mesh;
  private found = false;
  /** 0 shut, 1 wide open. */
  private ajar = 0;

  /** Paw prints, used over and over, oldest first. */
  private readonly prints: THREE.InstancedMesh;
  private inky = 0;
  private next = 0;
  private left = false;
  /** Where the last one is: on what, and whereabouts on it. */
  private readonly last = new THREE.Vector3();
  private lastOn: Mover | null = null;
  /** The ones on the flying books, which go where the books do. */
  private readonly stuck = new Map<
    number,
    {page: THREE.Object3D; at: THREE.Matrix4}
  >();
  private readonly grid = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly spot = new THREE.Vector3();

  constructor() {
    const ink = new THREE.MeshStandardMaterial({
      color: 0x1c1f5a,
      roughness: 0.12,
    });
    const pool = new THREE.Mesh(spilt(), ink);
    pool.position.y = EAVES + 0.03;
    pool.receiveShadow = true;
    this.group.add(pool);

    const {x, d, w, depth, tall} = SECRET;
    this.shut = solid(x, d, w, depth, EAVES, EAVES + tall);
    this.solids = [this.shut];
    const k = new Kit();
    // Hung by its left edge.
    k.of("wood").box(
      w / 2,
      0,
      0,
      w - 0.06,
      depth - 0.1,
      tall - 0.04,
      C.woodDark,
      0.04,
    );
    k.box(
      w / 2,
      -depth / 2 + 0.02,
      0.2,
      w - 0.5,
      0.08,
      tall - 0.4,
      0x4d2c18,
      0,
    );
    for (let shelf = 0; shelf < 3; shelf++) {
      const y = 0.2 + shelf * 1.06;
      k.of("wood").box(
        w / 2,
        -depth / 2 - 0.08,
        y,
        w - 0.3,
        0.34,
        0.08,
        C.woodDark,
        0.02,
      );
      for (let i = 0; i < 9; i++) {
        const high = 0.66 + 0.07 * ((i * 5 + shelf) % 4);
        const cover = [C.red, C.teal, C.yellow, C.purple, C.greenDark, C.blue][
          (i * 5 + shelf * 2) % 6
        ];
        const at = 0.4 + i * 0.275;
        k.of("cloth").box(
          at,
          -depth / 2 - 0.1,
          y + 0.08,
          0.25,
          0.24,
          high,
          cover,
          0.02,
        );
        k.box(
          at,
          -depth / 2 - 0.226,
          y + 0.08 + high * 0.7,
          0.2,
          0.01,
          0.05,
          C.gold,
          0,
        );
      }
    }
    this.door.add(k.mesh(surface()));
    this.door.position.set(x - w / 2, EAVES, -d);
    this.group.add(this.door);

    const g = new Kit();
    g.of("metal").box(0, 0, -0.55, 0.85, 0.09, 1.1, C.gold, 0.03);
    g.box(0, 0.2, -0.55, 0.85, 0.09, 1.1, C.gold, 0.03);
    g.box(-0.4, 0.1, -0.55, 0.09, 0.28, 1.1, C.gold, 0.03);
    g.of("paint").box(0.03, 0.1, -0.5, 0.72, 0.14, 1, 0xfffbe8, 0);
    // A paw on the cover, both sides.
    for (const side of [-0.05, 0.25]) {
      g.of("paint").ball(0.02, side, -0.1, 0.2, 0.16, 0.02, 0xfff6cf);
      for (const [px, py] of [
        [-0.2, 0.12],
        [-0.07, 0.24],
        [0.11, 0.24],
        [0.24, 0.12],
      ]) {
        g.ball(px, side, py, 0.07, 0.08, 0.02, 0xfff6cf);
      }
    }
    this.gold.add(g.mesh(surface()));
    this.shine = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffe27a,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
    );
    this.gold.add(this.shine);
    this.group.add(this.gold);

    // One pad and four toes, flat.
    const paw = new THREE.Shape();
    paw.absarc(0, 0, 0.085, 0, Math.PI * 2);
    const toes = [-1, 1].flatMap(s =>
      [
        [s * 0.105, 0.09],
        [s * 0.042, 0.145],
      ].map(([tx, ty]) => {
        const toe = new THREE.Shape();
        toe.absarc(tx, ty, 0.036, 0, Math.PI * 2);
        return toe;
      }),
    );
    const print = new THREE.ShapeGeometry([paw, ...toes], 8);
    print.rotateX(-Math.PI / 2);
    print.rotateY(Math.PI);
    this.prints = new THREE.InstancedMesh(print, ink, PRINTS.many);
    this.prints.frustumCulled = false;
    this.group.add(this.prints);
    this.reset();
  }

  reset(): void {
    this.found = false;
    this.ajar = this.inky = 0;
    this.stuck.clear();
    this.lastOn = null;
    this.shut.y1 = EAVES + SECRET.tall;
    this.grid.makeScale(0, 0, 0);
    for (let i = 0; i < PRINTS.many; i++) {
      this.prints.setMatrixAt(i, this.grid);
    }
    this.prints.instanceMatrix.needsUpdate = true;
  }

  get opened(): boolean {
    return this.found;
  }

  /** Paws in it. */
  inInk(at: THREE.Vector3): boolean {
    const d = -at.z;
    return d > INK.d0 + 0.25 && d < INK.d1 - 0.25 && at.y < EAVES + 0.1;
  }

  /** Where to put a cat that was: whichever side it had got to it from. */
  refuge(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 {
    const over = -from.z > INK.d1 - CAT.half;
    const d = over ? INK.d1 + PRINTS.back : INK.d0 - PRINTS.back;
    return to.set(Math.max(-4, Math.min(4, from.x)), EAVES, -d);
  }

  /** From now on it walks it everywhere. */
  dip(): void {
    this.inky = PRINTS.lasts;
  }

  /** `on` is the flying book it is on, if it is on one. */
  update(
    dt: number,
    cat: THREE.Vector3,
    down: boolean,
    way: number,
    on: Mover | null,
  ): void {
    const {x, d, y} = GOLDEN;
    const up = cat.y + CAT.height / 2 - (EAVES + y + SECRETS.floats);
    if (!this.found && Math.hypot(cat.x - x, cat.z + d, up) < SECRETS.reach) {
      this.found = true;
      this.onOpen();
    }
    if (this.found && this.ajar < 1) {
      this.ajar = Math.min(1, this.ajar + dt / SECRETS.swings);
      if (this.ajar === 1) {
        this.shut.y1 = this.shut.y0 - 1;
      }
    }
    this.inky = Math.max(0, this.inky - dt);
    if (this.inky > 0 && down) {
      this.tread(cat, way, on);
    }
  }

  private tread(cat: THREE.Vector3, way: number, on: Mover | null): void {
    // On a book, everything is measured from the book. Otherwise a cat standing
    // still on one would leave a trail across the page as it was carried along.
    const {spot, last} = this;
    spot.copy(cat);
    if (on) {
      spot.set(cat.x - on.x, 0, cat.z + on.d);
    }
    if (on === this.lastOn && spot.distanceTo(last) < PRINTS.stride) {
      return;
    }
    this.lastOn = on;
    last.copy(spot);
    this.left = !this.left;
    const side = this.left ? 0.17 : -0.17;
    spot.x += Math.cos(way) * side;
    spot.y += on ? 0.02 : 0.075;
    spot.z -= Math.sin(way) * side;
    this.turn.setFromAxisAngle(this.up, way);
    this.grid.compose(spot, this.turn, this.one);
    this.prints.setMatrixAt(this.next, this.grid);
    this.prints.instanceMatrix.needsUpdate = true;
    if (on?.page) {
      this.stuck.set(this.next, {page: on.page, at: this.grid.clone()});
    } else {
      this.stuck.delete(this.next);
    }
    this.next = (this.next + 1) % PRINTS.many;
  }

  /** `shelved`: the bookcase it is part of is there to be seen. */
  render(time: number, shelved: boolean): void {
    this.door.visible = shelved;
    // After the books have been moved for this frame.
    this.stuck.forEach(({page, at}, i) => {
      page.updateWorldMatrix(true, false);
      this.prints.setMatrixAt(
        i,
        this.grid.multiplyMatrices(page.matrixWorld, at),
      );
      this.prints.instanceMatrix.needsUpdate = true;
    });
    const t = this.ajar;
    // Slow to start and slow to stop, being heavy.
    this.door.rotation.y = t * t * (3 - 2 * t) * SECRETS.wide;
    const {x, d, y} = GOLDEN;
    this.gold.visible = !this.found;
    this.gold.position.set(
      x,
      EAVES + y + SECRETS.floats + Math.sin(time * 2.2) * 0.12,
      -d,
    );
    this.gold.rotation.y = Math.sin(time * 1.1) * 0.7;
    this.shine.scale.setScalar(1 + Math.sin(time * 3.4) * 0.1);
  }
}
