import * as THREE from "three";
import {CAT, SCORCH, SPILL} from "../config";
import {paint, PALETTE as C, surface} from "../render/materials";
import {LAMP_AT, LAVA, LAVA_ROOM, ROCKS, TOP, VESSELS} from "../world/house";
import {Kit, type Solid} from "../world/kit";

/** Lumps of rock side by side in a row. */
const LUMPS = 3;
const TABLE = TOP + LAVA_ROOM.table.top;

/** Something that was standing on the table. */
interface Thing {
  kind: "cup" | "jug" | "lamp";
  mesh: THREE.Mesh;
  x: number;
  d: number;
  /** The first of the rows of rock it makes, or -1 for not knocked yet. */
  row: number;
  /** Seconds since it was knocked, or -1; and that it is in the air for. */
  t: number;
  takes: number;
  to: THREE.Vector3;
  down: boolean;
}

/** A row of the way across. */
interface Row {
  solid: Solid;
  /** Seconds since the water got there, or -1. */
  t: number;
  /** How far down it has been trodden. */
  sunk: number;
}

export interface SpillNews {
  /** What the cat has just got a paw to. */
  hit: {kind: Thing["kind"]; x: number; d: number} | null;
  /** The lamp has gone in. */
  flared: boolean;
  /** That was the last of the water. */
  across: boolean;
}

function cup(colour: number): THREE.Mesh {
  const k = new Kit();
  k.of("gloss").cylinder(0, 0, 0, 0.27, 0.56, colour, 0.33);
  k.cylinder(0, 0, 0.5, 0.29, 0.07, 0x7fd4f5);
  k.of("paint").cylinder(0, 0, 0.1, 0.305, 0.09, C.white, 0.31);
  const handle = new THREE.TorusGeometry(0.16, 0.045, 7, 14);
  handle.translate(0.42, 0.3, 0);
  k.of("gloss").add(handle, colour);
  return k.mesh(surface());
}

function jug(): THREE.Mesh {
  const k = new Kit();
  // Glass, more or less, with the water showing through it.
  k.of("gloss").cylinder(0, 0, 0, 0.4, 0.75, 0x5cc3ec, 0.46);
  k.cylinder(0, 0, 0.75, 0.46, 0.3, 0xd6f1fa, 0.36);
  k.cylinder(0, 0, 1.02, 0.4, 0.08, C.white, 0.42);
  k.cylinder(0, 0, 1.06, 0.33, 0.05, 0x7fd4f5);
  k.ball(-0.42, 0, 1.06, 0.14, 0.13, 0.07, C.white);
  const handle = new THREE.TorusGeometry(0.29, 0.06, 8, 18);
  handle.translate(0.55, 0.62, 0);
  k.add(handle, C.white);
  return k.mesh(surface());
}

function lamp(): THREE.Mesh {
  const k = new Kit();
  k.of("metal").cylinder(0, 0, 0, 0.36, 0.1, C.gold, 0.3);
  k.cylinder(0, 0, 0.1, 0.07, 0.85, C.gold);
  k.of("gloss").ball(0, 0, 0.3, 0.17, 0.17, 0.19, C.red);
  k.of("cloth").cylinder(0, 0, 0.8, 0.52, 0.62, 0xffdf8a, 0.3);
  k.of("paint").cylinder(0, 0, 0.78, 0.535, 0.07, C.red);
  k.cylinder(0, 0, 1.38, 0.315, 0.06, C.red);
  return k.mesh(surface());
}

/** Broken off flat along the top, which is at nought, and rough round it. */
function lump(): THREE.BufferGeometry {
  const {deep} = ROCKS;
  const geo = new THREE.CylinderGeometry(0.93, 1.06, deep, 9, 2);
  const at = geo.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const a = Math.atan2(at.getZ(i), at.getX(i));
    const out = 1 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5);
    at.setX(i, at.getX(i) * out);
    at.setZ(i, at.getZ(i) * out);
  }
  geo.translate(0, -deep / 2, 0);
  geo.computeVertexNormals();
  const done = paint(geo, 0xffffff, "plaster");
  done.deleteAttribute("uv");
  return done;
}

/**
 * What is on the table in the lava room, and what comes of knocking it off.
 *
 * Water turns lava to rock. Whatever goes over next makes the next bit of the
 * way across, so that it always grows from the table to the door and never has
 * a hole in it. The lamp only makes things worse.
 */
export class Spill {
  readonly group = new THREE.Group();
  /** The rows of rock. Out of everybody's way until there are any. */
  readonly solids: Array<Solid>;
  /** Called as the water pours, and as each thing lands. */
  onPour: (at: THREE.Vector3) => void = () => {};
  onDown: (at: THREE.Vector3, water: boolean) => void = () => {};
  /** Rows there are. */
  built = 0;
  /** How high the lava is. */
  level: number = LAVA.low;

  private readonly things: Array<Thing>;
  private readonly rows: Array<Row>;
  private readonly rocks: THREE.InstancedMesh;
  private lit = true;
  private given = 0;
  private readonly at = new THREE.Vector3();
  private readonly grown = new THREE.Vector3();
  private readonly spin = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly grid = new THREE.Matrix4();
  private readonly tint = new THREE.Color();
  private readonly hot = new THREE.Color(0xff6a14);

  /** `dissolves` is so as not to lose a cat behind a jug. */
  constructor(dissolves: THREE.Material) {
    const colours = [C.red, C.blue, C.yellow, C.green, C.purple, C.orange];
    let n = 0;
    const thing = (kind: Thing["kind"], x: number, d: number): Thing => {
      const mesh =
        kind === "cup" ? cup(colours[n++]) : kind === "jug" ? jug() : lamp();
      mesh.material = dissolves;
      this.group.add(mesh);
      return {
        kind,
        mesh,
        x,
        d,
        row: -1,
        t: -1,
        takes: 0,
        to: new THREE.Vector3(),
        down: false,
      };
    };
    this.things = VESSELS.map(({x, d, jug: big}) =>
      thing(big ? "jug" : "cup", x, d),
    );
    this.things.push(thing("lamp", LAMP_AT.x, LAMP_AT.d));

    const {count, long, half} = ROCKS;
    this.rows = Array.from({length: count}, (_, row) => {
      const d = ROCKS.d0 + (row + 0.5) * long;
      return {
        t: -1,
        sunk: 0,
        solid: {
          x0: -half,
          x1: half,
          z0: -d - long / 2,
          z1: -d + long / 2,
          y0: -99,
          y1: -99,
          dx: 0,
          shoves: false,
        },
      };
    });
    this.solids = this.rows.map(({solid}) => solid);
    this.rocks = new THREE.InstancedMesh(lump(), surface(), count * LUMPS);
    this.rocks.castShadow = this.rocks.receiveShadow = true;
    // They do not stay where they were when three last measured them.
    this.rocks.frustumCulled = false;
    this.rocks.setColorAt(0, this.tint);
    this.group.add(this.rocks);
    this.reset();
  }

  /** Rows there will be, once it is all over. */
  get total(): number {
    return this.rows.length;
  }

  /** How much of the width of the rock the lava has left. */
  private get slim(): number {
    const up = (this.level - LAVA.low) / (LAVA.high - LAVA.low);
    return 1 - up * (1 - SPILL.slim);
  }

  reset(): void {
    this.given = this.built = 0;
    this.lit = true;
    this.level = LAVA.low;
    for (const [i, it] of this.things.entries()) {
      it.row = it.t = -1;
      it.down = false;
      it.mesh.visible = true;
      it.mesh.position.set(it.x, TABLE, -it.d);
      // Handles all ways.
      it.mesh.rotation.set(0, i * 2.4, 0);
      it.mesh.scale.setScalar(1);
    }
    for (const row of this.rows) {
      row.t = -1;
      row.sunk = 0;
      row.solid.y0 = row.solid.y1 = -99;
    }
  }

  /** `calm` is for a cat that nothing is to go down under. */
  update(dt: number, cat: THREE.Vector3, calm: boolean): SpillNews {
    const news: SpillNews = {hit: null, flared: false, across: false};
    for (const it of this.things) {
      if (it.t < 0) {
        const near = Math.hypot(cat.x - it.x, cat.z + it.d);
        const up = cat.y - TABLE;
        if (
          near < SPILL.near[it.kind] &&
          up > -CAT.height &&
          up < SPILL.tall[it.kind]
        ) {
          this.knock(it);
          news.hit = it;
        }
        continue;
      }
      it.t += dt;
      if (!it.down && it.t >= SPILL.swipe + it.takes) {
        it.down = true;
        const water = it.kind !== "lamp";
        this.onDown(it.to, water);
        if (water) {
          for (let i = 0; i < SPILL.rows[it.kind]; i++) {
            this.rows[it.row + i].t = 0;
          }
        } else {
          this.lit = false;
          news.flared = true;
        }
      }
    }
    const to = this.lit ? LAVA.low : LAVA.high;
    this.level += Math.min(to - this.level, SPILL.rises * dt);
    const half = ROCKS.half * this.slim;
    for (const {solid} of this.rows) {
      solid.x0 = -half;
      solid.x1 = half;
    }

    for (const row of this.rows) {
      if (row.t < 0) {
        continue;
      }
      const was = row.t;
      row.t += dt;
      if (was < SPILL.sets && row.t >= SPILL.sets) {
        row.solid.y0 = TOP - 2;
        row.solid.y1 = TOP + ROCKS.top;
        this.built++;
        news.across ||= this.built === this.total;
      }
    }
    this.bob(calm ? 0 : dt, cat);
    return news;
  }

  /** Where to put a cat that was last standing at `from` and went in: there,
   *  but a bit further from the edge. If that was on the rock, it has come up
   *  again by the time the cat is back on it. */
  refuge(from: THREE.Vector3): THREE.Vector3 {
    const {at} = this;
    const {inside} = SCORCH;
    const d = -from.z;
    const {table} = LAVA_ROOM;
    const within = (x: number, a: number, b: number): number =>
      Math.max(a + inside, Math.min(b - inside, x));
    const row = this.rows.findIndex(
      ({solid: s}) => s.y1 > 0 && from.z >= s.z0 && from.z <= s.z1,
    );
    if (row >= 0) {
      this.rows.forEach(r => {
        r.sunk = 0;
      });
      const mid = ROCKS.d0 + (row + 0.5) * ROCKS.long;
      const half = ROCKS.half * this.slim;
      const x = within(from.x, -half, half);
      return at.set(x, TOP + ROCKS.top, -mid);
    }
    if (d < LAVA.d0 + CAT.half) {
      return at.set(from.x, TOP, -Math.min(d, LAVA.d0 - inside));
    }
    if (d > LAVA.d1 - CAT.half) {
      return at.set(from.x, TOP, -Math.max(d, LAVA.d1 + inside));
    }
    // The table; or from a chair, which is next to it.
    return at.set(
      within(from.x, -table.half, table.half),
      TABLE,
      -within(d, table.d0, table.d1),
    );
  }

  private knock(it: Thing): void {
    it.t = 0;
    if (it.kind === "lamp") {
      // Off the nearest side, and not where anybody wants to walk.
      const side = it.x < 0 ? -1 : 1;
      it.to.set(side * (LAVA_ROOM.table.half + 1.6), this.level, -it.d - 1);
    } else {
      it.row = this.given;
      const rows = SPILL.rows[it.kind];
      this.given += rows;
      const d = ROCKS.d0 + (it.row + rows / 2) * ROCKS.long;
      it.to.set(Math.sin(it.row * 2.2) * 0.5, this.level, -d);
    }
    const far = Math.hypot(it.to.x - it.x, it.to.z + it.d);
    it.takes = SPILL.takes + far * SPILL.further;
  }

  /** The rock only floats. Down goes whatever the cat is on, and up comes what
   *  it is not. */
  private bob(dt: number, cat: THREE.Vector3): void {
    const full = TOP + ROCKS.top;
    this.rows.forEach((row, i) => {
      const {solid: s, sunk: was} = row;
      if (s.y1 < 0) {
        return;
      }
      const {half} = CAT;
      const over =
        cat.x + half > s.x0 &&
        cat.x - half < s.x1 &&
        cat.z + half > s.z0 &&
        cat.z - half < s.z1 &&
        cat.y > s.y1 - 0.05;
      let now = Math.max(0, was - SPILL.floats * dt);
      if (over && cat.y < s.y1 + 0.05) {
        now = was + SPILL.sinks * dt;
      } else if (over) {
        // Beside a higher one that the cat is on: up to its paws, and not
        // through them.
        now = Math.max(now, Math.min(was, full - cat.y));
      }
      const beside = Math.max(
        this.rows[i - 1]?.sunk ?? 0,
        this.rows[i + 1]?.sunk ?? 0,
      );
      row.sunk = Math.max(now, beside * SPILL.drags);
      s.y1 = full - row.sunk;
    });
  }

  render(time: number): void {
    if (!this.group.visible) {
      return;
    }
    for (const it of this.things) {
      this.fly(it);
    }
    const {at, grown, spin, tint, slim} = this;
    let n = 0;
    this.rows.forEach(({t, sunk}, i) => {
      const k = t < 0 ? 0 : Math.min(1, t / SPILL.sets);
      const size = k * (2 - k);
      const cool = t < 0 ? 0 : Math.min(1, t / SPILL.cools);
      // Riding on it, but never so much that paws would show.
      const ride = Math.sin(time * 1.3 - i * 0.8) * 0.02;
      for (let l = 0; l < LUMPS; l++) {
        const own = i * LUMPS + l;
        const side = l - 1;
        at.set(
          side * 1.12 + Math.sin(own * 2.7) * 0.07,
          TOP + ROCKS.top - sunk + ride - (1 - size) * 0.7,
          -(ROCKS.d0 + (i + 0.5) * ROCKS.long) + Math.sin(own * 4.3) * 0.06,
        );
        spin.setFromAxisAngle(this.up, own * 1.9);
        const wide = 0.62 + Math.sin(own * 5.1) * 0.04;
        grown.set(wide * size, 1, wide * size);
        if (size === 0) {
          grown.setScalar(0);
        }
        const e = this.grid.compose(at, spin, grown).elements;
        // Thinner across the room and no shorter along it, whichever way round
        // each lump is, or there would be gaps.
        for (const across of [0, 4, 8, 12]) {
          e[across] *= slim;
        }
        this.rocks.setMatrixAt(n, this.grid);
        const grey = 0.1 + (Math.sin(own * 3.7) + 1) * 0.035;
        tint.setRGB(grey * 1.12, grey, grey * 0.95);
        tint.lerp(this.hot, (1 - cool) ** 2);
        this.rocks.setColorAt(n++, tint);
      }
    });
    this.rocks.instanceMatrix.needsUpdate = true;
    this.rocks.instanceColor!.needsUpdate = true;
  }

  private fly(it: Thing): void {
    if (it.t < 0) {
      return;
    }
    const {mesh, to, takes} = it;
    const {position: p} = mesh;
    const t = it.t - SPILL.swipe;
    const k = Math.max(0, Math.min(1, t / takes));
    p.set(it.x, TABLE, -it.d).lerp(to, k);
    p.y += SPILL.arc * 4 * k * (1 - k);
    mesh.rotation.x = -k * SPILL.over;
    if (!it.down) {
      if (it.kind !== "lamp" && k > 0.15) {
        this.onPour(p);
      }
      return;
    }
    // And that is the last anybody sees of it.
    const gone = Math.min(1, (t - takes) / SPILL.gone);
    p.y -= gone * 0.8;
    mesh.visible = gone < 1;
  }
}
