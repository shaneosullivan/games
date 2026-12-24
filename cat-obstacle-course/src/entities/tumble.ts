import * as THREE from "three";
import {CAT, TUMBLE} from "../config";
import {paint, surface} from "../render/materials";
import {BRIDGE, BRICKS, LAVA_ROOM, STACKS, TOP} from "../world/house";
import type {Solid} from "../world/kit";
import {roundBox} from "../world/roundBox";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Bricks in a stack: two side by side make a row of the bridge, and it is
 *  two deep, or it would look as if it had to float. */
const EACH = 4;

interface Brick {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Which way round it was in the stack, and is in the bridge. */
  turn: number;
  lies: number;
  /** What it tumbles about, and how many times over. */
  axis: THREE.Vector3;
  over: number;
  /** Seconds after the stack was hit that it goes, and that it takes. */
  waits: number;
  takes: number;
  /** Down in its place. */
  down: boolean;
}

interface Stack {
  x: number;
  d: number;
  bricks: Array<Brick>;
  /** The row of the bridge it has become, or -1. */
  row: number;
  /** Seconds since it was hit. */
  t: number;
}

function brickShape(): THREE.BufferGeometry {
  const {pitch: p, high} = BRIDGE;
  const parts: Array<THREE.BufferGeometry> = [
    roundBox(4 * p - 0.02, high - 0.01, 2 * p - 0.02, 0.03),
  ];
  for (let i = 0; i < 8; i++) {
    const stud = new THREE.CylinderGeometry(p * 0.3, p * 0.3, 0.1, 9);
    stud.translate(
      ((i % 4) - 1.5) * p,
      high / 2 + 0.045,
      (i < 4 ? -0.5 : 0.5) * p,
    );
    parts.push(stud);
  }
  const painted = parts.map(part => {
    const done = paint(part, 0xffffff, "gloss");
    done.deleteAttribute("uv");
    return done;
  });
  return mergeGeometries(painted, false);
}

/**
 * The stacks of toy bricks on the table in the lava room, and the bridge they
 * come down as.
 *
 * Whichever stack is hit next is the next row of the bridge, so that it always
 * grows from the table towards the door and never has a hole in it.
 */
export class Tumble {
  readonly mesh: THREE.InstancedMesh;
  /** The rows of the bridge. Out of everybody's way until they are down. */
  readonly solids: Array<Solid>;
  /** Called as each brick comes down, with where. */
  onDown: (at: THREE.Vector3) => void = () => {};
  /** Rows that can be walked on. */
  built = 0;

  private readonly stacks: Array<Stack>;
  private readonly whole = surface();
  /** How far down each row has been trodden. */
  private readonly sunk = STACKS.map(() => 0);
  private rows = 0;
  private stale = true;
  private readonly at = new THREE.Vector3();
  private readonly spin = new THREE.Quaternion();
  private readonly face = new THREE.Quaternion();
  private readonly grid = new THREE.Matrix4();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly up = new THREE.Vector3(0, 1, 0);

  /** `dissolves` is for while there are stacks for a cat to be lost behind. */
  constructor(private readonly dissolves: THREE.Material) {
    const {high, pitch: p} = BRIDGE;
    this.mesh = new THREE.InstancedMesh(
      brickShape(),
      this.whole,
      STACKS.length * EACH,
    );
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // They do not stay where they were when three last measured them.
    this.mesh.frustumCulled = false;
    this.stacks = STACKS.map(({x, d}, s) => ({
      x,
      d,
      row: -1,
      t: 0,
      bricks: Array.from({length: EACH}, (_, i) => {
        const n = s * EACH + i;
        const colour = new THREE.Color(BRICKS[(n * 3 + s) % BRICKS.length]);
        this.mesh.setColorAt(n, colour);
        return {
          from: new THREE.Vector3(
            x + Math.sin(n * 2.3) * 0.07,
            TOP + LAVA_ROOM.table.top + high * (i + 0.5),
            -d + Math.cos(n * 1.7) * 0.07,
          ),
          to: new THREE.Vector3(),
          // Nobody builds a stack quite straight.
          turn: Math.sin(s * 2.1) * 0.6 + Math.sin(n * 4.1) * 0.16,
          lies: Math.sin(n * 3.3) * 0.02,
          axis: new THREE.Vector3(
            1,
            Math.sin(n) * 0.5,
            Math.cos(n * 1.9),
          ).normalize(),
          over: 1 + (n % 2),
          // From the top down.
          waits: (EACH - 1 - i) * TUMBLE.apart,
          takes: 0,
          down: false,
        };
      }),
    }));
    this.solids = STACKS.map((_, row) => {
      const d = BRIDGE.d0 + (row + 0.5) * 2 * p;
      return {
        x0: BRIDGE.x - 4 * p,
        x1: BRIDGE.x + 4 * p,
        z0: -d - p,
        z1: -d + p,
        y0: -99,
        y1: -99,
        dx: 0,
        shoves: false,
      };
    });
    this.reset();
  }

  /** Not all of them are on it to begin with. */
  get materials(): Array<THREE.Material> {
    return [this.whole, this.dissolves];
  }

  get total(): number {
    return this.stacks.length;
  }

  reset(): void {
    this.rows = this.built = 0;
    this.stale = true;
    for (const stack of this.stacks) {
      stack.row = -1;
      stack.t = 0;
      stack.bricks.forEach(b => {
        b.down = false;
      });
    }
    this.sunk.fill(0);
    for (const s of this.solids) {
      s.y0 = s.y1 = -99;
    }
  }

  /** Says when the cat has run into one. */
  update(dt: number, cat: THREE.Vector3): boolean {
    let hit = false;
    const table = TOP + LAVA_ROOM.table.top;
    for (const stack of this.stacks) {
      if (stack.row < 0) {
        const up = cat.y - table;
        const near = Math.hypot(cat.x - stack.x, cat.z + stack.d);
        if (
          near < TUMBLE.near &&
          up > -CAT.height &&
          up < EACH * BRIDGE.high + 0.1
        ) {
          this.knock(stack);
          hit = true;
        }
        continue;
      }
      stack.t += dt;
      for (const b of stack.bricks) {
        if (!b.down && stack.t >= b.waits + b.takes) {
          b.down = true;
          this.onDown(b.to);
          if (stack.bricks.every(({down}) => down)) {
            this.lay(stack.row);
          }
        }
      }
    }
    this.bob(dt, cat);
    return hit;
  }

  /** It only floats. Down goes whatever the cat is on, and up comes what it is
   *  not. */
  private bob(dt: number, cat: THREE.Vector3): void {
    this.solids.forEach((s, row) => {
      if (s.y1 < 0) {
        return;
      }
      const was = this.sunk[row];
      const {half} = CAT;
      const over =
        cat.x + half > s.x0 &&
        cat.x - half < s.x1 &&
        cat.z + half > s.z0 &&
        cat.z - half < s.z1 &&
        cat.y > s.y1 - 0.05;
      const full = TOP + BRIDGE.top;
      let now = Math.max(0, was - TUMBLE.floats * dt);
      if (over && cat.y < s.y1 + 0.05) {
        now = was + TUMBLE.sinks * dt;
      } else if (over) {
        // Beside a higher one that the cat is on: up to its paws, and not
        // through them.
        now = Math.max(now, Math.min(was, full - cat.y));
      }
      const beside = Math.max(this.sunk[row - 1] ?? 0, this.sunk[row + 1] ?? 0);
      now = Math.max(now, beside * TUMBLE.drags);
      if (now !== was) {
        this.sunk[row] = now;
        s.y1 = full - now;
        this.stale = true;
      }
    });
  }

  private knock(stack: Stack): void {
    const {pitch: p, high, x, d0, top} = BRIDGE;
    stack.row = this.rows++;
    stack.t = 0;
    const d = d0 + (stack.row + 0.5) * 2 * p;
    stack.bricks.forEach((b, i) => {
      const deep = i < 2 ? 1 : 0;
      b.to.set(
        // Not all in a line, any more than they would be.
        x + (i % 2 ? 2 : -2) * p + ((stack.row % 3) - 1) * 0.09,
        TOP + top - high * (deep + 0.5) - (stack.row % 2) * 0.012,
        -d,
      );
      b.takes = TUMBLE.takes + b.from.distanceTo(b.to) * TUMBLE.further;
    });
  }

  private lay(row: number): void {
    const s = this.solids[row];
    s.y0 = TOP - 1;
    s.y1 = TOP + BRIDGE.top;
    this.built++;
  }

  render(): void {
    const moving = this.stacks.some(
      s => s.row >= 0 && s.bricks.some(b => !b.down),
    );
    if (!moving && !this.stale) {
      return;
    }
    this.stale = moving;
    this.mesh.material = this.built < this.total ? this.dissolves : this.whole;
    const {at, spin, face} = this;
    let n = 0;
    for (const {bricks, row, t} of this.stacks) {
      for (const b of bricks) {
        const raw = row < 0 ? 0 : (t - b.waits) / b.takes;
        const k = b.down ? 1 : Math.max(0, Math.min(1, raw));
        at.lerpVectors(b.from, b.to, k);
        at.y += TUMBLE.arc * 4 * k * (1 - k);
        if (b.down) {
          at.y -= this.sunk[row];
        }
        face.setFromAxisAngle(this.up, b.turn + (b.lies - b.turn) * k);
        // Whole turns, so that it comes down the right way up.
        spin.setFromAxisAngle(b.axis, k * b.over * Math.PI * 2);
        this.grid.compose(at, spin.multiply(face), this.one);
        this.mesh.setMatrixAt(n++, this.grid);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
