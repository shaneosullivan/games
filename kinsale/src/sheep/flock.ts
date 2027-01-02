import * as THREE from "three";
import {SHEEP} from "../config";
import {
  HALF,
  HIPS,
  LUMPS,
  NECK,
  lump,
  parts,
  shears,
  soft,
  stump,
} from "./shape";

// The sheep of one field. They eat, walk on a bit and eat again, and keep off
// one another. What is done about them with the shears is in sheep/sheep.ts.

const {lerp, clamp, smoothstep} = THREE.MathUtils;
const between = ([a, b]: readonly [number, number]): number =>
  a + Math.random() * (b - a);
export const turned = (a: number): number =>
  Math.atan2(Math.sin(a), Math.cos(a));

export class Sheep {
  readonly at = new THREE.Vector3();
  yaw = Math.random() * 7;
  /** How much of each lump of its wool there is, from 0 to 1. */
  readonly wool = LUMPS.map(() => 1);
  /** How far that is to go: see `snip`. */
  readonly wants = LUMPS.map(() => 1);
  /** Seconds since the last of it came off, or less than nothing. */
  bare = -1;
  /** The one with the shears has it, and where it is to stand. */
  held: {x: number; z: number; yaw: number} | null = null;
  doing: "eat" | "look" | "walk" | "run" = "eat";
  readonly to = new THREE.Vector2();
  left = Math.random() * 8;
  fast = 0;
  steps = Math.random() * 6;
  head = 1;
  /** Up off the ground, when it is pleased to be done. */
  hops = 0;
  tip = 0;
  readonly size = 0.94 + Math.random() * 0.16;
  /** Where its fleece lies, once it has been shorn. */
  readonly fleece = new THREE.Vector3();

  get woolly(): boolean {
    return this.bare < 0;
  }
  /** How many lumps are still to come off. */
  get more(): number {
    return this.wants.filter(w => w > 0).length;
  }
}

const shapes = {made: null as ReturnType<typeof make> | null};
const make = () => ({...parts(), lump: lump(), stump: stump()});

const spot = new THREE.Object3D();
const part = new THREE.Object3D();
const whole = new THREE.Matrix4();
spot.rotation.order = part.rotation.order = "YXZ";

export class Flock {
  readonly group = new THREE.Group();
  readonly all: ReadonlyArray<Sheep>;
  readonly shears = shears();
  /** Where those lie. */
  readonly stump = new THREE.Vector3();
  private readonly bodies: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly legs: THREE.InstancedMesh;
  private readonly lumps: THREE.InstancedMesh;
  private readonly fleeces: THREE.InstancedMesh;

  constructor(
    readonly x: number,
    readonly z: number,
    readonly far: number,
    private readonly land: (x: number, z: number) => number,
  ) {
    const {each, wool, dark, faces} = SHEEP;
    const made = (shapes.made ??= make());
    const many = (shape: THREE.BufferGeometry, count: number) => {
      const mesh = new THREE.InstancedMesh(shape, soft, count);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(x, land(x, z), z),
        far + 12,
      );
      this.group.add(mesh);
      return mesh;
    };
    this.bodies = many(made.body, each);
    this.heads = many(made.head, each);
    this.legs = many(made.leg, each * 4);
    this.lumps = many(made.lump, each * LUMPS.length);
    this.fleeces = many(made.lump, each);
    this.all = Array.from({length: each}, (_, n) => {
      const one = new Sheep();
      const a = (n / each) * Math.PI * 2 + Math.random();
      const r = far * (0.35 + 0.55 * Math.random());
      one.at.set(x + Math.sin(a) * r, 0, z + Math.cos(a) * r);
      one.at.y = land(one.at.x, one.at.z);
      const fleece = new THREE.Color(
        n === each - 1 ? dark : wool[n % wool.length],
      );
      const face = new THREE.Color(n % 2 ? faces.black : faces.pale);
      this.heads.setColorAt(n, face);
      for (let k = 0; k < 4; k++) {
        this.legs.setColorAt(n * 4 + k, face);
      }
      for (let k = 0; k < LUMPS.length; k++) {
        this.lumps.setColorAt(n * LUMPS.length + k, fleece);
      }
      this.fleeces.setColorAt(n, fleece);
      return one;
    });
    const post = new THREE.Mesh(made.stump, soft);
    post.castShadow = post.receiveShadow = true;
    post.position.set(x, land(x, z), z);
    this.stump.set(x, land(x, z) + 0.485, z);
    this.group.add(post, this.shears);
    this.rest();
  }

  /** The shears are back where they are kept. */
  rest(): void {
    // Stuck in the top of it by their points, to be seen from all over.
    this.shears.position.copy(this.stump);
    this.shears.position.y += 0.24;
    this.shears.rotation.set(-1.45, 0.7, 0, "YXZ");
  }

  /** Off somewhere, away from `from` if that is given. */
  send(one: Sheep, run: boolean, from?: {x: number; z: number}): void {
    const away = from
      ? Math.atan2(one.at.x - from.x, one.at.z - from.z) + Math.random() - 0.5
      : Math.random() * 7;
    const long = run ? 5 + Math.random() * 3 : 2 + Math.random() * 6;
    let tx = one.at.x + Math.sin(away) * long - this.x;
    let tz = one.at.z + Math.cos(away) * long - this.z;
    const out = Math.hypot(tx, tz);
    if (out > this.far) {
      tx *= this.far / out;
      tz *= this.far / out;
    }
    one.to.set(this.x + tx, this.z + tz);
    one.doing = run ? "run" : "walk";
    one.left = 12;
  }

  /** `by` is somebody on their feet, and `armed` whether they have the
   *  shears. */
  step(by: {x: number; z: number} | null, armed: boolean, dt: number): void {
    for (const one of this.all) {
      this.move(one, by, armed, dt);
      this.grow(one, dt);
    }
  }

  private move(
    one: Sheep,
    by: {x: number; z: number} | null,
    armed: boolean,
    dt: number,
  ): void {
    const {at} = one;
    one.left -= dt;
    let wants = 0;
    let way = one.yaw;
    if (one.held) {
      const k = 1 - Math.exp(-7 * dt);
      const {x, z, yaw} = one.held;
      wants = Math.min(1, Math.hypot(x - at.x, z - at.z) * 3);
      at.x += (x - at.x) * k;
      at.z += (z - at.z) * k;
      way = yaw;
      one.doing = "look";
      one.left = 2;
    } else {
      const near = by ? Math.hypot(at.x - by.x, at.z - by.z) : Infinity;
      if (near < SHEEP.reach + 1 && armed) {
        // Good as gold, to be shorn.
        if (one.doing === "walk" || one.doing === "eat") {
          one.doing = "look";
        }
        one.left = Math.max(one.left, 1);
      } else if (near < SHEEP.shy && one.doing !== "run" && by) {
        this.send(one, true, by);
      }
      if (one.doing === "walk" || one.doing === "run") {
        const [dx, dz] = [one.to.x - at.x, one.to.y - at.z];
        if (Math.hypot(dx, dz) < 0.5 || one.left < 0) {
          one.doing = "look";
          one.left = between(SHEEP.looks);
        } else {
          wants = one.doing === "run" ? SHEEP.runs : SHEEP.walks;
          way = Math.atan2(-dx, -dz);
        }
      } else if (one.left < 0) {
        if (one.doing === "eat" && Math.random() < 0.6) {
          this.send(one, false);
        } else {
          one.doing = one.doing === "eat" ? "look" : "eat";
          one.left = between(one.doing === "eat" ? SHEEP.eats : SHEEP.looks);
        }
      }
      one.fast += (wants - one.fast) * (1 - Math.exp(-4 * dt));
      // Forwards, which is not quite where it is going until it has come round.
      at.x -= Math.sin(one.yaw) * one.fast * dt;
      at.z -= Math.cos(one.yaw) * one.fast * dt;
      for (const other of this.all) {
        const [dx, dz] = [at.x - other.at.x, at.z - other.at.z];
        const off = Math.hypot(dx, dz);
        if (other !== one && off < SHEEP.apart && off > 0.001) {
          const by_ = ((SHEEP.apart - off) / off) * Math.min(1, 3 * dt);
          at.x += dx * by_;
          at.z += dz * by_;
        }
      }
      // Round the stump, and not through it.
      const [sx, sz] = [at.x - this.x, at.z - this.z];
      const off = Math.hypot(sx, sz);
      if (off < 1 && off > 0.001) {
        at.x = this.x + sx / off;
        at.z = this.z + sz / off;
      }
    }
    if (one.held) {
      one.fast = wants;
    }
    const k = 1 - Math.exp(-SHEEP.turns * (one.doing === "run" ? 2 : 1) * dt);
    one.yaw += turned(way - one.yaw) * (one.held ? 1 - Math.exp(-6 * dt) : k);
    one.steps += one.fast * dt * 5.2;
    const low = one.doing === "eat" && one.fast < 0.2;
    one.head += ((low ? 1 : 0) - one.head) * (1 - Math.exp(-3 * dt));
    one.hops = Math.max(0, one.hops - dt);
    at.y = this.land(at.x, at.z);
    const [s, c] = [Math.sin(one.yaw) * 0.4, Math.cos(one.yaw) * 0.4];
    const rise = this.land(at.x - s, at.z - c) - this.land(at.x + s, at.z + c);
    one.tip += (Math.atan2(rise, 0.8) - one.tip) * (1 - Math.exp(-8 * dt));
  }

  private grow(one: Sheep, dt: number): void {
    if (one.bare >= 0) {
      one.bare += dt;
      const {bare, grows} = SHEEP;
      const much = clamp((one.bare - bare) / grows, 0, 1);
      if (much > 0) {
        one.wants.fill(much);
      }
      if (much === 1) {
        one.bare = -1;
      }
    }
    for (let n = 0; n < one.wool.length; n++) {
      const off = one.wants[n] - one.wool[n];
      one.wool[n] += clamp(off, -dt / SHEEP.snip, dt);
    }
  }

  /** Puts every bit of them where it has got to. */
  show(time: number): void {
    this.all.forEach((one, n) => {
      const hop =
        one.hops > 0 ? 0.32 * Math.abs(Math.sin(one.hops * Math.PI * 2)) : 0;
      const bounds = one.fast > 1.6 ? 0.06 * Math.abs(Math.sin(one.steps)) : 0;
      spot.position.copy(one.at);
      spot.position.y += hop + bounds;
      spot.rotation.set(one.tip, one.yaw, 0);
      spot.scale.setScalar(one.size);
      spot.updateMatrix();
      this.bodies.setMatrixAt(n, spot.matrix);

      part.scale.setScalar(1);
      // Munching, with its mouth in the grass.
      const munch = one.head * 0.05 * Math.sin(time * 7 + n);
      part.position.set(
        NECK[0],
        NECK[1] - one.head * 0.42 + munch * 0.3 + 0.03,
        NECK[2] - 0.13 - one.head * 0.04,
      );
      part.rotation.set(
        -0.1 - one.head * 0.75,
        (1 - one.head) * 0.4 * Math.sin(time * 0.6 + n * 2) + munch,
        0,
      );
      part.updateMatrix();
      this.heads.setMatrixAt(
        n,
        whole.multiplyMatrices(spot.matrix, part.matrix),
      );
      const much = Math.min(0.62, one.fast * 0.42);
      HIPS.forEach(([x, y, z], k) => {
        const beat = one.steps + (k === 0 || k === 3 ? 0 : Math.PI);
        part.position.set(x, y, z);
        part.rotation.set(much * Math.sin(beat), 0, 0);
        part.updateMatrix();
        this.legs.setMatrixAt(
          n * 4 + k,
          whole.multiplyMatrices(spot.matrix, part.matrix),
        );
      });
      LUMPS.forEach(([x, y, z, r], k) => {
        const size = one.wool[k];
        part.position.set(x * (0.55 + 0.45 * size), y, z);
        part.rotation.set(k, k * 2.1, k * 0.7);
        part.scale.setScalar(r * (size > 0.01 ? lerp(0.5, 1, size) : 0));
        part.updateMatrix();
        this.lumps.setMatrixAt(
          n * LUMPS.length + k,
          whole.multiplyMatrices(spot.matrix, part.matrix),
        );
      });
      // And what has come off it, in a heap, until it has grown again.
      const shorn = 1 - one.more / LUMPS.length;
      const fades =
        one.bare > 0
          ? 1 - smoothstep(one.bare, SHEEP.bare * 0.6, SHEEP.bare * 0.75)
          : 1;
      const heap = Math.cbrt(shorn) * fades * 0.36;
      part.position.copy(one.fleece);
      part.position.y += heap * 0.25;
      part.rotation.set(0, n, 0);
      part.scale.set(heap * 1.25, heap * 0.55, heap);
      part.updateMatrix();
      this.fleeces.setMatrixAt(n, part.matrix);
    });
    for (const mesh of [
      this.bodies,
      this.heads,
      this.legs,
      this.lumps,
      this.fleeces,
    ]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

export {HALF, LUMPS};
