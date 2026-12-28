import * as THREE from "three";
import {FUR, ROPES, SWING} from "../config";
import {NAMES} from "../share/pack";
import type {Breed} from "./breeds";
import {Face} from "./face";
import {type FurLook, furLook, furMaterial, furShadow} from "./fur";
import {Groom, type GroomKept} from "./groom";
import {type Ring, Ropes, type RopesKept} from "./ropes";
import {
  type Bone,
  BONES,
  type Carved,
  CELL,
  type Frame,
  sculpt,
} from "./sculpt";

const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

let look: FurLook | null = null;

/** The skin, and the hair on it: the same shape again, once for each layer. */
export function coat(
  geo: THREE.BufferGeometry,
  look: FurLook,
): {
  skin: THREE.SkinnedMesh;
  fur: THREE.SkinnedMesh;
  shells: THREE.InstancedBufferGeometry;
} {
  const skin = new THREE.SkinnedMesh(geo, furMaterial(look, false));
  skin.castShadow = true;
  skin.customDepthMaterial = furShadow(look);
  const shells = new THREE.InstancedBufferGeometry();
  shells.index = geo.index;
  for (const name of Object.keys(geo.attributes)) {
    shells.setAttribute(name, geo.attributes[name]);
  }
  const [most] = FUR.layers;
  shells.setAttribute(
    "shell",
    new THREE.InstancedBufferAttribute(new Float32Array(most), 1),
  );
  const fur = new THREE.SkinnedMesh(shells, furMaterial(look, true));
  for (const mesh of [skin, fur]) {
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  }
  return {skin, fur, shells};
}

/** Draws only so many of the layers, spread out over the same depth. */
export function layer(
  shells: THREE.InstancedBufferGeometry,
  layers: number,
): void {
  const height = shells.getAttribute("shell") as THREE.BufferAttribute;
  for (let i = 0; i < layers; i++) {
    height.setX(i, (i + 1) / layers);
  }
  height.needsUpdate = true;
  shells.instanceCount = layers;
}

/** One dog: its skin, its coat, its face, and what it does while it waits. */
export class Dog {
  /** Stands on whatever it is put on. Turning this turns the dog. */
  readonly group = new THREE.Group();
  readonly groom: Groom;
  readonly frame: Frame;
  readonly face: Face;
  readonly bones = {} as Record<Bone, THREE.Bone>;
  /** Where every point of the skin is now, in the shop, and which way each
   *  faces. */
  readonly live: Float32Array;
  readonly facing: Float32Array;
  readonly look: FurLook;

  private readonly skeleton: THREE.Skeleton;
  private readonly skin: THREE.Mesh;
  private readonly fur: THREE.Mesh;
  private ropes: Ropes | null = null;
  private readonly shells: THREE.InstancedBufferGeometry;
  private time = Math.random() * 10;
  private blink = 2;
  private shut = 0;
  /** From 0 to 1: how pleased it is, and how much it is screwing its eyes up. */
  joy = 0.35;
  squint = 0;
  /** How wide its mouth is, from 0 to 1, while it is eating; or nothing, and it
   *  pants when it likes. */
  bite: number | null = null;
  /** Seconds left of a shake. */
  private shaking = 0;
  private wag = 0;
  private readonly gaze = new THREE.Vector2();
  private readonly want = new THREE.Vector2();
  private nod = 0;
  /** How far up each ear ought to be, and is, once it is trimmed. */
  private pricked = [0, 0];
  private readonly perk = [0, 0];
  private heard = -1;
  /** Where it was and how fast it was going, for the hair to feel. */
  private readonly was = new THREE.Vector3();
  private readonly pace = new THREE.Vector3();
  private yawWas = 0;
  private yawPace = 0;
  private settled = false;

  /** How big it has been made, next to its own size. */
  grown = 1;

  /** How big it is, next to a Labrador. */
  get size(): number {
    return this.breed.build.size * this.grown;
  }

  resize(grown: number): void {
    this.grown = grown;
    this.group.scale.setScalar(this.size);
  }

  constructor(
    readonly breed: Breed,
    carved?: Carved,
    /** What had been done to it already, for one that was shared. */
    kept?: {groom: GroomKept; ropes: RopesKept | null},
  ) {
    this.look = look ??= furLook();
    this.look.uCurl.value = breed.coat.curl;
    this.look.uDrape.value = breed.coat.drape;
    this.look.uCords.value = breed.coat.cords ?? 0;
    const made = sculpt(breed.build, carved);
    this.frame = made.frame;
    this.groom = new Groom(made.geo, made, breed);
    if (kept) {
      this.groom.restore(kept.groom);
    }
    const n = this.groom.count;
    this.live = new Float32Array(n * 3);
    this.facing = new Float32Array(n * 3);

    const {joints} = made.frame;
    for (const name of BONES) {
      const bone = new THREE.Bone();
      bone.name = name;
      const {at, parent} = joints[name];
      bone.position.fromArray(at);
      if (parent) {
        bone.position.sub(new THREE.Vector3().fromArray(joints[parent].at));
        this.bones[parent].add(bone);
      }
      this.bones[name] = bone;
    }
    this.bones.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(BONES.map(b => this.bones[b]));

    const {skin, fur, shells} = coat(made.geo, this.look);
    this.skin = skin;
    this.fur = fur;
    this.shells = shells;
    this.setLayers(FUR.layers[0]);
    for (const mesh of [skin, fur]) {
      mesh.bind(this.skeleton, new THREE.Matrix4());
      this.group.add(mesh);
    }
    this.ropes = breed.coat.cords
      ? new Ropes(this.groom, made.frame, this.look, kept?.ropes ?? undefined)
      : null;
    if (this.ropes) {
      this.ropes.mesh.bind(this.skeleton, new THREE.Matrix4());
      this.group.add(this.ropes.mesh);
    }
    this.group.add(this.bones.root);

    this.face = new Face(made.frame, breed);
    this.bones.head.add(this.face.head);
    this.bones.jaw.add(this.face.jaw);
    this.group.scale.setScalar(this.size);
  }

  /** By whoever is grooming it, if they said. */
  called = "";

  /** Everything it would take to make this dog again. */
  keep(): {
    carved: Pick<Carved, "pos" | "index">;
    groom: GroomKept;
    ropes: RopesKept | null;
  } {
    const {geo} = this.groom;
    return {
      carved: {
        pos: geo.attributes.position.array as Float32Array,
        index: geo.index!.array as Uint32Array,
      },
      groom: this.groom.keep(),
      ropes: this.ropes?.keep() ?? null,
    };
  }

  /** Draws only so many of the layers, spread out over the same depth. */
  setLayers(layers: number): void {
    layer(this.shells, layers);
    this.ropes?.thin(0.5 + (0.5 * layers) / FUR.layers[0]);
  }

  /** Stands it nicely in the middle of nowhere, smiling, with nothing on show
   *  that a file has no use for. What comes back puts it as it was; how it was
   *  standing, it sees to by itself. */
  sitForModel(): () => void {
    const {group, skin, fur, ropes, bones, groom} = this;
    const {position: at, quaternion: way} = group;
    const was = {at: at.clone(), way: way.clone()};
    at.set(0, 0, 0);
    way.identity();
    for (const name of ["body", "chest", "neck", "head"] as const) {
      bones[name].rotation.set(0, 0, 0);
    }
    for (let i = 0; i < 6; i++) {
      bones[`tail${i}` as Bone].rotation.set(0, 0, 0);
    }
    bones.body.position.y = this.frame.joints.body.at[1];
    bones.jaw.rotation.x = 0.24;
    this.face.set(0, 0, 0, 0.8);
    const whole = skin.geometry;
    skin.geometry = new THREE.BufferGeometry();
    skin.geometry.index = whole.index;
    for (const name of Object.keys(whole.attributes)) {
      // How it is swinging is over in a moment.
      if (name !== "bend") {
        skin.geometry.setAttribute(name, groom.geo.attributes[name]);
      }
    }
    skin.name = NAMES.coat;
    fur.visible = false;
    let lines: THREE.LineSegments | null = null;
    if (ropes) {
      ropes.mesh.visible = false;
      lines = ropes.lines();
      lines.name = NAMES.ropes;
      group.add(lines);
    }
    group.updateMatrixWorld(true);
    return () => {
      at.copy(was.at);
      way.copy(was.way);
      skin.geometry = whole;
      fur.visible = true;
      if (ropes && lines) {
        ropes.mesh.visible = true;
        group.remove(lines);
        lines.geometry.dispose();
      }
    };
  }

  dispose(): void {
    this.group.removeFromParent();
    this.groom.geo.dispose();
    this.ropes?.dispose();
    this.shells.dispose();
    this.skeleton.dispose();
    (this.fur.material as THREE.Material).dispose();
  }

  /** Something to look at, as right and up of straight ahead, about a radian
   *  at most; or nothing much. */
  lookToward(x: number, y: number): void {
    this.want.set(
      THREE.MathUtils.clamp(x, -0.75, 0.75),
      THREE.MathUtils.clamp(y, -0.4, 0.45),
    );
  }

  /** Where in the shop to put something for it to bite: just in front of its
   *  teeth, and clear of its beard. */
  mouth(): THREE.Vector3 {
    const {mouth, joints, h} = this.frame;
    const at = new THREE.Vector3(...mouth);
    at.sub(new THREE.Vector3(...joints.head.at));
    at.y -= 0.012 * h;
    at.z += 0.03 * h;
    this.group.updateMatrixWorld(true);
    return this.bones.head.localToWorld(at);
  }

  /** Whole body, nose to tail. */
  shake(seconds: number): void {
    this.shaking = seconds;
  }

  get isShaking(): boolean {
    return this.shaking > 0;
  }

  /** `held` is while something is being done to it: it keeps still for that. */
  update(dt: number, held: boolean): void {
    this.time += dt;
    const {bones, time: t} = this;
    this.look.uTime.value = t;
    this.groom.settle();

    this.shaking = Math.max(0, this.shaking - dt);
    const shake = Math.min(1, this.shaking * 3);
    const roll = Math.sin(t * 38) * shake;
    this.wag += dt * (5 + 9 * this.joy);

    const breath = Math.sin(t * 2.1);
    bones.body.rotation.set(0, 0, roll * 0.16);
    bones.body.position.y =
      this.frame.joints.body.at[1] + breath * 0.0016 - shake * 0.012;
    bones.chest.rotation.set(breath * 0.008, 0, roll * 0.2);
    const still = held ? 0.25 : 1;
    if (!held && Math.random() < dt * 0.35) {
      this.want.set((Math.random() - 0.5) * 0.8, (Math.random() - 0.4) * 0.35);
    }
    this.gaze.lerp(this.want, ease(3.2, dt));
    this.nod += ((held ? 0 : this.joy) - this.nod) * ease(2, dt);
    const tilt = Math.sin(t * 0.63) * Math.sin(t * 0.29) * 0.16 * still;
    bones.neck.rotation.set(
      -this.gaze.y * 0.35 + breath * 0.012,
      this.gaze.x * 0.35,
      roll * 0.22,
    );
    bones.head.rotation.set(
      -this.gaze.y * 0.5 + Math.sin(t * 5.2) * 0.012 * this.nod,
      this.gaze.x * 0.5,
      tilt + roll * 0.42,
    );
    const pant = Math.max(0, this.joy - 0.25) * (1 - this.squint);
    bones.jaw.rotation.x =
      this.bite === null
        ? 0.03 + pant * (0.3 + 0.05 * Math.sin(t * 11)) * (1 - shake)
        : 0.03 + this.bite * 0.42;
    const prick = this.breed.build.ears.kind === "prick";
    const flick = Math.max(0, Math.sin(t * 0.9) - 0.96) * Math.sin(t * 40) * 6;
    const cut = this.groom.geo.attributes.hair as THREE.BufferAttribute;
    if (this.ropes && cut.version !== this.heard) {
      this.heard = cut.version;
      this.pricked = [this.trimmed("earL"), this.trimmed("earR")];
    }
    for (const [bone, s] of [
      [bones.earL, 1],
      [bones.earR, -1],
    ] as const) {
      const nth = s > 0 ? 0 : 1;
      this.perk[nth] += (this.pricked[nth] - this.perk[nth]) * ease(6, dt);
      const loose = prick ? 0.16 : 1;
      bone.rotation.set(
        prick ? -this.squint * 0.45 : 0,
        0,
        s *
          (this.perk[nth] * ROPES.perk +
            this.gaze.y * 0.15 +
            (s > 0 ? flick : 0) * 0.3 +
            Math.sin(t * 38 + 1.2) * shake * 0.9 * loose),
      );
    }
    const swing = 0.1 + 0.34 * this.joy;
    for (let i = 0; i < 6; i++) {
      bones[`tail${i}` as Bone].rotation.y =
        Math.sin(this.wag - i * 0.55) * swing * (i === 0 ? 1 : 0.42) +
        Math.sin(t * 38 - i) * shake * 0.3;
    }

    this.sway(dt, roll);
    this.ropes?.update();

    this.blink -= dt;
    if (this.blink < 0) {
      this.blink = 1.6 + Math.random() * 3.6;
    }
    const blinking = this.blink > 0 && this.blink < 0.14 ? 1 : 0;
    const shut = Math.max(blinking, this.squint, shake);
    this.shut += (shut - this.shut) * ease(26, dt);
    this.face.set(
      this.shut,
      this.gaze.x * 0.25,
      this.gaze.y * 0.25,
      this.bite === null
        ? THREE.MathUtils.clamp(pant * 1.6, 0, 1)
        : this.bite * 0.3,
    );
    this.squint = Math.max(0, this.squint - dt * 2.4);
    this.joy += (0.35 - this.joy) * ease(0.35, dt);
  }

  /** Its hair gets left behind when it moves off, and catches up after. */
  private sway(dt: number, roll: number): void {
    const {position, rotation} = this.group;
    const pace = position.clone().sub(this.was).divideScalar(dt);
    const yawPace = (rotation.y - this.yawWas) / dt;
    this.was.copy(position);
    this.yawWas = rotation.y;
    const jolt = pace.clone().sub(this.pace).divideScalar(dt);
    let twist = (yawPace - this.yawPace) / dt;
    this.pace.copy(pace);
    this.yawPace = yawPace;
    if (!this.settled) {
      // It was only just put here, which is not the same as being thrown.
      this.settled = true;
      jolt.set(0, 0, 0);
      twist = 0;
    }
    jolt.applyQuaternion(this.group.quaternion.clone().invert());
    jolt.multiplyScalar(SWING.jolt).clampLength(0, 60);
    jolt.x += roll * 90;
    this.groom.swing(
      dt,
      jolt,
      THREE.MathUtils.clamp(twist * SWING.jolt, -90, 90),
    );
  }

  /** Works out where everything has got to. For when a finger is on it: it is
   *  too much to do otherwise. */
  feel(): void {
    this.group.updateMatrixWorld(true);
    const {skeleton, live, facing, groom} = this;
    skeleton.update();
    const pos = groom.geo.attributes.position.array;
    const nor = groom.geo.attributes.outward.array;
    const which = groom.geo.attributes.skinIndex.array;
    const pull = groom.geo.attributes.skinWeight.array;
    const m = skeleton.boneMatrices!;
    for (let i = 0; i < groom.count; i++) {
      const o = i * 3;
      const deep = groom.depth(i);
      const [nx, ny, nz] = [nor[o], nor[o + 1], nor[o + 2]];
      const x = pos[o] + nx * deep;
      const y = pos[o + 1] + ny * deep;
      const z = pos[o + 2] + nz * deep;
      let [a, b, c, d, e, f] = [0, 0, 0, 0, 0, 0];
      for (let q = 0; q < 4; q++) {
        const w = pull[i * 4 + q];
        if (w < 0.01) {
          continue;
        }
        const k = which[i * 4 + q] * 16;
        a += w * (m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]);
        b += w * (m[k + 1] * x + m[k + 5] * y + m[k + 9] * z + m[k + 13]);
        c += w * (m[k + 2] * x + m[k + 6] * y + m[k + 10] * z + m[k + 14]);
        d += w * (m[k] * nx + m[k + 4] * ny + m[k + 8] * nz);
        e += w * (m[k + 1] * nx + m[k + 5] * ny + m[k + 9] * nz);
        f += w * (m[k + 2] * nx + m[k + 6] * ny + m[k + 10] * nz);
      }
      live[o] = a;
      live[o + 1] = b;
      live[o + 2] = c;
      const len = Math.sqrt(d * d + e * e + f * f) || 1;
      facing[o] = d / len;
      facing[o + 1] = e / len;
      facing[o + 2] = f / len;
    }
  }

  /** Tells of every knot of its ropes, if it has any. */
  eachKnot(
    tell: (x: number, y: number, z: number, root: number) => void,
  ): void {
    this.ropes?.each(tell);
  }

  /** Pulls its ropes in under a collar, if it has either. */
  cinch(rings: ReadonlyArray<Ring>): void {
    this.ropes?.cinch(rings);
  }

  /** How much of an ear has been trimmed. */
  private trimmed(ear: Bone): number {
    const {groom} = this;
    const {skinIndex, skinWeight} = groom.geo.attributes;
    const which = BONES.indexOf(ear);
    let [off, all] = [0, 0];
    for (let i = 0; i < groom.count; i++) {
      if (skinIndex.array[i * 4] === which && skinWeight.array[i * 4] > 0.6) {
        off += groom.offAt(i);
        all++;
      }
    }
    return off / (all || 1);
  }

  /** The same, for a rope hanging clear of the dog: which bit of the dog it is
   *  hanging from, and where in the shop it is. */
  underRope(ray: THREE.Ray): {spot: number; at: THREE.Vector3} | null {
    if (!this.ropes) {
      return null;
    }
    const back = this.group.matrixWorld.clone().invert();
    const found = this.ropes.under(ray.clone().applyMatrix4(back));
    found?.at.applyMatrix4(this.group.matrixWorld);
    return found;
  }

  /** The nearest point of it along a line, or -1. Call feel() first. */
  under(ray: THREE.Ray): number {
    const {live, facing} = this;
    const {origin: a, direction: w} = ray;
    // A little more than half way from one point to the next.
    const near = CELL * 0.95 * this.size;
    let best = -1;
    let first = 1e3;
    for (let i = 0; i < this.groom.count; i++) {
      const o = i * 3;
      const [x, y, z] = [live[o] - a.x, live[o + 1] - a.y, live[o + 2] - a.z];
      const t = x * w.x + y * w.y + z * w.z;
      if (t > first || t < 0) {
        continue;
      }
      const off = x * x + y * y + z * z - t * t;
      if (
        off < near * near &&
        facing[o] * w.x + facing[o + 1] * w.y + facing[o + 2] * w.z < 0.2
      ) {
        first = t;
        best = i;
      }
    }
    return best < 0 ? this.between(ray, near * 2.6) : best;
  }

  /** Long hair spreads the points out, and leaves holes between them that a
   *  finger went straight through: it turned the camera in the middle of a
   *  wash. A line with points on nearly every side of it is on the dog all the
   *  same; one with them on one side only has gone past its edge. */
  private between(ray: THREE.Ray, near: number): number {
    const {live, facing} = this;
    const {origin: a, direction: w} = ray;
    const flat = Math.hypot(w.x, w.z) || 1;
    // Across, and up, as whoever is looking sees it.
    const [rx, rz] = flat > 0.01 ? [-w.z / flat, w.x / flat] : [1, 0];
    const [ux, uy, uz] = [-rz * w.y, rz * w.x - rx * w.z, rx * w.y];
    const sides = [false, false, false, false];
    let best = -1;
    let least = near * near;
    for (let i = 0; i < this.groom.count; i++) {
      const o = i * 3;
      const [x, y, z] = [live[o] - a.x, live[o + 1] - a.y, live[o + 2] - a.z];
      const t = x * w.x + y * w.y + z * w.z;
      const off = x * x + y * y + z * z - t * t;
      if (
        t < 0 ||
        off > near * near ||
        facing[o] * w.x + facing[o + 1] * w.y + facing[o + 2] * w.z > 0.2
      ) {
        continue;
      }
      const right = x * rx + z * rz > 0 ? 1 : 0;
      const up = x * ux + y * uy + z * uz > 0 ? 2 : 0;
      sides[right + up] = true;
      if (off < least) {
        least = off;
        best = i;
      }
    }
    return sides.filter(Boolean).length > 2 ? best : -1;
  }
}
