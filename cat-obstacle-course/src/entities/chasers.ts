import * as THREE from "three";
import {DOG, MAZE} from "../config";
import {learn, underneath} from "../render/plain";
import {PALETTE as C, surface} from "../render/materials";
import {softSpot} from "../render/spot";
import {MAZE_ROOM, TOP} from "../world/house";
import {Kit} from "../world/kit";
import {laneX, PEN} from "../world/maze";
import type {Dog} from "./dog";

/** How each of them looks, moment by moment. */
export interface Going {
  /** Over the floor of the room, as `x` and z. */
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Blue, and running away; and going white, because it is nearly over. */
  scared: boolean;
  flash: boolean;
  /** Only its eyes, on their way home. */
  eyes: boolean;
  /** What it has its eye on. */
  watch: THREE.Vector3;
}

/** One of the four, from the outside. */
export interface Chaser {
  readonly group: THREE.Object3D;
  render(dt: number, time: number, going: Going): void;
  /** Is any of it, from nose to tail, within this much of here? */
  touches(x: number, z: number, going: Going, reach: number): boolean;
  /** Back to the pen, all in one go. */
  settle(x: number, z: number): void;
}

/** What frightened things are made of. One for all of them: they are all
 *  frightened of the same cat. */
const FRIGHT = new THREE.MeshStandardMaterial({
  color: MAZE.blue,
  emissive: MAZE.glow,
  emissiveIntensity: 0.4,
  roughness: 0.6,
});
const FLASH = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xffffff,
  emissiveIntensity: 0.2,
  roughness: 0.6,
});
learn(FRIGHT, FLASH);

const turnTo = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** A pair of big round eyes, that can be pointed at things. */
class Eyes {
  readonly group = new THREE.Group();
  private readonly balls: Array<THREE.Mesh> = [];

  constructor(r: number, apart: number) {
    const k = new Kit();
    k.of("gloss").ball(0, 0, 0, r, r, r, 0xffffff);
    k.ball(0, -r * 0.62, 0, r * 0.62, r * 0.62, r * 0.5, C.ink);
    k.ball(r * 0.2, -r * 1.02, r * 0.24, r * 0.17, r * 0.17, r * 0.12, C.white);
    const first = k.mesh(surface());
    for (const side of [-1, 1]) {
      const ball = side < 0 ? first : first.clone();
      ball.position.x = side * apart;
      this.group.add(ball);
      this.balls.push(ball);
    }
  }

  /** Round and up from straight ahead; and how wide open. */
  set(yaw: number, pitch: number, wide = 1): void {
    for (const ball of this.balls) {
      ball.rotation.set(-pitch, yaw, 0, "YXZ");
      ball.scale.setScalar(wide);
    }
  }
}

/** Everything they have in common: a body, a face, and a pair of eyes to go
 *  home with. */
abstract class Creature implements Chaser {
  readonly group = new THREE.Group();
  protected readonly body = new THREE.Group();
  private readonly shed = new Eyes(0.21, 0.23);
  private readonly dyed: Array<{mesh: THREE.Mesh; own: THREE.Material}> = [];
  private readonly spot: THREE.Mesh;

  constructor(private readonly eyes: Eyes | null) {
    if (eyes) {
      this.body.add(eyes.group);
    }
    this.shed.group.position.y = 0.55;
    this.spot = softSpot(1.5, 1.5);
    this.spot.position.y = 0.07;
    underneath(this.spot);
    this.group.add(this.body, this.shed.group, this.spot);
  }

  /** A part that changes colour with fright. */
  protected part(kit: Kit): THREE.Mesh {
    const mesh = kit.mesh(surface());
    this.dyed.push({mesh, own: mesh.material as THREE.Material});
    this.body.add(mesh);
    return mesh;
  }

  protected dye(scared: boolean, flash: boolean): void {
    for (const {mesh, own} of this.dyed) {
      mesh.material = scared ? (flash ? FLASH : FRIGHT) : own;
    }
  }

  protected abstract move(dt: number, time: number, going: Going): void;

  render(dt: number, time: number, going: Going): void {
    const {x, z, heading, scared, flash, eyes, watch} = going;
    this.group.position.set(x, TOP, z);
    // A shiver.
    const shake = scared ? Math.sin(time * 46) * 0.025 : 0;
    this.body.position.x = shake;
    this.group.rotation.y = heading;
    this.body.visible = !eyes;
    this.shed.group.visible = eyes;
    // Tipped back, for whoever is looking down from up there.
    this.shed.set(0, 0.7);
    this.dye(scared, flash);
    const yaw = turnTo(heading, Math.atan2(watch.x - x, watch.z - z));
    this.eyes?.set(
      Math.max(-0.7, Math.min(0.7, scared ? -yaw : yaw)),
      0.35,
      scared ? 1.22 : 1,
    );
    this.move(dt, time, going);
  }

  touches(x: number, z: number, going: Going, reach: number): boolean {
    return Math.hypot(going.x - x, going.z - z) < reach;
  }

  settle(_x: number, _z: number): void {}
}

/** An upright one, red, with a bag and a wide flat mouth. */
export class Hoover extends Creature {
  private readonly brush: THREE.Mesh;

  constructor() {
    super(new Eyes(0.17, 0.16));
    const k = new Kit();
    k.of("gloss").box(0, -0.32, 0.05, 1, 0.5, 0.26, C.red, 0.1);
    k.of("paint").box(0, -0.5, 0.03, 1.04, 0.16, 0.14, C.ink, 0.05);
    for (const side of [-1, 1]) {
      const wheel = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 14);
      wheel.rotateZ(Math.PI / 2);
      wheel.translate(side * 0.34, 0.15, -0.18);
      k.add(wheel, C.ink);
    }
    // All that leans back is made upright, and then leant.
    const lean = (geo: THREE.BufferGeometry, colour: number): void => {
      geo.rotateX(-0.42);
      geo.translate(0, 0.26, 0.08);
      k.add(geo, colour);
    };
    const tin = new THREE.CapsuleGeometry(0.31, 0.5, 6, 16);
    tin.translate(0, 0.45, 0);
    k.of("gloss");
    lean(tin, C.red);
    const bag = new THREE.SphereGeometry(1, 16, 12);
    bag.scale(0.27, 0.42, 0.16);
    bag.translate(0, 0.42, -0.26);
    k.of("cloth");
    lean(bag, 0xf4d9a8);
    const pole = new THREE.CylinderGeometry(0.045, 0.045, 0.7, 8);
    pole.translate(0, 1.2, 0);
    k.of("metal");
    lean(pole, C.grey);
    const grip = new THREE.CapsuleGeometry(0.07, 0.26, 4, 10);
    grip.rotateZ(Math.PI / 2);
    grip.translate(0, 1.56, 0);
    k.of("paint");
    lean(grip, C.ink);
    this.part(k);
    this.body.children[0].position.set(0, 0.98, 0.24);
    const row = new Kit();
    for (let i = 0; i < 6; i++) {
      row.box(-0.4 + i * 0.16, 0, 0, 0.07, 0.07, 0.09, C.yellow, 0);
    }
    this.brush = row.mesh(surface(), false);
    this.brush.position.set(0, 0.05, 0.6);
    this.body.add(this.brush);
  }

  protected move(_dt: number, time: number, {speed, scared}: Going): void {
    // Back and forth, the way they are pushed.
    this.body.rotation.x = Math.sin(time * 9) * 0.035 * Math.min(1, speed);
    this.body.scale.y = 1 + Math.sin(time * 23) * 0.012;
    this.brush.position.x = Math.sin(time * 30) * 0.05;
    this.brush.visible = !scared;
  }
}

/** Seven inches of salad, on legs. */
export class Cucumber extends Creature {
  private readonly legs: Array<THREE.Mesh> = [];

  constructor() {
    super(new Eyes(0.16, 0.145));
    const k = new Kit();
    const skin = 0x3f8f3c;
    const long = new THREE.CapsuleGeometry(0.29, 0.62, 8, 18);
    long.translate(0, 0.9, 0);
    k.of("gloss").add(long, skin);
    for (let i = 0; i < 9; i++) {
      // Paler stripes, and knobbles, all the way round.
      const a = (i / 9) * Math.PI * 2 + 0.35;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      k.ball(s * 0.265, -c * 0.265, 0.9, 0.035, 0.36, 0.035, 0x7cc35d, 7);
      const up = 0.68 + ((i * 7) % 5) * 0.12;
      k.ball(s * 0.29, -c * 0.29, up, 0.035, 0.035, 0.035, 0xa8dd82, 6);
    }
    k.of("paint");
    k.cylinder(0, 0, 1.46, 0.05, 0.14, 0x9fcf6a, 0.075);
    // The flower it came from.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      k.ball(
        Math.sin(a) * 0.1,
        Math.cos(a) * 0.1,
        1.6,
        0.08,
        0.03,
        0.08,
        C.yellow,
      );
    }
    k.ball(0, 0, 1.62, 0.05, 0.04, 0.05, C.orange);
    for (const side of [-1, 1]) {
      k.ball(side * 0.21, -0.2, 0.93, 0.05, 0.035, 0.03, C.pink);
      k.ball(side * 0.36, -0.03, 0.8, 0.06, 0.15, 0.06, skin);
    }
    const smile = new THREE.TorusGeometry(0.075, 0.018, 6, 12, Math.PI);
    smile.rotateZ(Math.PI);
    smile.translate(0, 0.93, 0.288);
    k.add(smile, C.ink);
    this.part(k);
    this.body.children[0].position.set(0, 1.1, 0.24);
    for (const side of [-1, 1]) {
      const leg = new Kit();
      leg.cylinder(0, 0, -0.42, 0.055, 0.42, skin);
      leg.of("gloss").ball(0, -0.07, -0.4, 0.12, 0.09, 0.18, C.red);
      const mesh = this.part(leg);
      mesh.position.set(side * 0.14, 0.5, 0);
      this.legs.push(mesh);
    }
  }

  protected move(dt: number, time: number, {speed, scared}: Going): void {
    const go = Math.min(1, speed);
    const pace = time * (scared ? 19 : 13);
    this.legs.forEach((leg, i) => {
      leg.rotation.x = Math.sin(pace + i * Math.PI) * 0.75 * go;
    });
    this.body.position.y = Math.abs(Math.cos(pace)) * 0.09 * go;
    this.body.rotation.z = Math.sin(pace) * 0.09 * go;
    // Leaning into it; or right back, from what is behind.
    const lean = scared ? 0.26 : 0.08;
    this.body.rotation.x +=
      (lean * go - this.body.rotation.x) * (1 - Math.exp(-8 * dt));
  }
}

const RINGS = 34;
const SIDES = 8;
const DROPS = 16;

/** A garden hose, left running. It has no legs, and goes like a snake: every
 *  bit of it follows where its nose has been, on a wiggle. */
export class Hose extends Creature {
  private readonly tube: THREE.Mesh;
  private readonly at: THREE.BufferAttribute;
  private readonly out: THREE.BufferAttribute;
  private readonly drops: THREE.InstancedMesh;
  /** Where its nose has been, latest first, and how far it had come by then. */
  private trail: Array<{x: number; z: number; far: number}> = [];
  private far = 0;
  private readonly spine: Array<{x: number; z: number}> = [];
  private readonly grid = new THREE.Matrix4();

  constructor() {
    super(new Eyes(0.17, 0.17));
    const k = new Kit();
    const brass = (
      from: number,
      long: number,
      r0: number,
      r1: number,
      colour: number,
    ): void => {
      const geo = new THREE.CylinderGeometry(r1, r0, long, 16);
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 0.3, from + long / 2);
      k.add(geo, colour);
    };
    k.of("gloss");
    brass(-0.34, 0.2, 0.2, 0.24, 0x1b8f9e);
    brass(-0.16, 0.3, 0.27, 0.27, C.orange);
    k.of("metal");
    brass(0.12, 0.34, 0.24, 0.13, C.gold);
    brass(0.44, 0.07, 0.17, 0.17, C.gold);
    this.part(k);
    this.body.children[0].position.set(0, 0.6, 0.06);

    const geo = new THREE.BufferGeometry();
    const count = RINGS * SIDES;
    this.at = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.out = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const colours = new Float32Array(count * 3);
    const made = new Float32Array(count * 3);
    const [dark, light] = [0x2bb8cb, 0xb8f2f4].map(c => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      // A pale stripe along it, as they have.
      (i % SIDES === 2 ? light : dark).toArray(colours, i * 3);
      made[i * 3] = 3;
    }
    const index: Array<number> = [];
    for (let i = 0; i < RINGS - 1; i++) {
      for (let j = 0; j < SIDES; j++) {
        const [a, b] = [i * SIDES + j, i * SIDES + ((j + 1) % SIDES)];
        index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
      }
    }
    geo.setAttribute("position", this.at);
    geo.setAttribute("normal", this.out);
    geo.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    geo.setAttribute("made", new THREE.BufferAttribute(made, 3));
    geo.setIndex(index);
    this.tube = new THREE.Mesh(geo, surface());
    this.tube.castShadow = this.tube.receiveShadow = true;
    // It is all over the room, and worked out in the room's own places.
    this.tube.frustumCulled = false;

    const drop = new THREE.IcosahedronGeometry(0.06, 1);
    this.drops = new THREE.InstancedMesh(
      drop,
      new THREE.MeshBasicMaterial({color: 0xbdeeff}),
      DROPS,
    );
    this.drops.frustumCulled = false;
    this.body.add(this.drops);
    this.whole.add(this.group, this.tube);
  }

  /** The nose goes about, and the rest of it is drawn where it lies. */
  readonly whole = new THREE.Group();

  settle(x: number, z: number): void {
    // Coiled up, as if it had been put away.
    this.trail = [];
    this.far = 0;
    for (let i = 0; i < 60; i++) {
      const a = i * 0.24;
      const r = 0.42 + i * 0.002;
      this.trail.push({
        x: x + Math.sin(a) * r,
        z: z + (1 - Math.cos(a)) * r - 0.1,
        far: -i * 0.1,
      });
    }
  }

  private follow(x: number, z: number): void {
    const last = this.trail[0];
    const step = Math.hypot(x - last.x, z - last.z);
    if (step > 3) {
      // Into the tunnel and out at the other end. What is still outside the
      // wall on that side is drawn there, which is behind it.
      const dx = x - last.x;
      this.trail.forEach(p => {
        p.x += dx;
      });
    } else if (step > 0.06) {
      this.far += step;
      this.trail.unshift({x, z, far: this.far});
      while (
        this.trail.length > 3 &&
        this.far - this.trail[this.trail.length - 2].far > MAZE.hose + 0.3
      ) {
        this.trail.pop();
      }
    }
  }

  protected move(_dt: number, time: number, going: Going): void {
    const {x, z, eyes, scared} = going;
    this.follow(x, z);
    this.tube.visible = !eyes;
    this.tube.material = this.sheath(going);
    const step = MAZE.hose / (RINGS - 1);
    const head =
      this.far + Math.hypot(x - this.trail[0].x, z - this.trail[0].z);
    let n = 0;
    const {trail, spine} = this;
    for (let i = 0; i < RINGS; i++) {
      const want = head - i * step;
      while (n < trail.length - 1 && trail[n].far > want) {
        n++;
      }
      const b = trail[n];
      const a = n > 0 ? trail[n - 1] : {x, z, far: head};
      const share =
        a.far - b.far > 0.001 ? (want - b.far) / (a.far - b.far) : 0;
      const s = Math.max(0, Math.min(1, share));
      spine[i] = {x: b.x + (a.x - b.x) * s, z: b.z + (a.z - b.z) * s};
    }
    for (let i = 0; i < RINGS; i++) {
      const p = spine[Math.max(0, i - 1)];
      const q = spine[Math.min(RINGS - 1, i + 1)];
      const long = Math.hypot(p.x - q.x, p.z - q.z) || 1;
      // Along it, toward the nose; and across.
      const [tx, tz] = [(p.x - q.x) / long, (p.z - q.z) / long];
      const [sx, sz] = [tz, -tx];
      const ease = Math.min(1, i / 6);
      const wag =
        Math.sin((head - i * step) * MAZE.wiggle + time * 2.2) * 0.19 * ease;
      const r = i === RINGS - 1 ? 0.02 : 0.155;
      for (let j = 0; j < SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2;
        const [c, up] = [Math.cos(a), Math.sin(a)];
        const v = i * SIDES + j;
        this.at.setXYZ(
          v,
          spine[i].x + sx * (wag + c * r),
          TOP + 0.17 + 0.13 * (1 - ease) + up * r,
          spine[i].z + sz * (wag + c * r),
        );
        this.out.setXYZ(v, sx * c, up, sz * c);
      }
    }
    this.at.needsUpdate = this.out.needsUpdate = true;

    // Out of the end of it, up and over. Not when it has had a fright.
    this.drops.visible = !scared;
    this.body.position.y = 0.04 + Math.sin(time * 7) * 0.03;
    for (let i = 0; i < DROPS; i++) {
      const u = (time * 1.9 + i / DROPS) % 1;
      const side = Math.sin(i * 7.3) * 0.2 * u;
      this.grid.makeScale(1.2 - u * 0.5, 1.2 - u * 0.5, 1.5 - u * 0.5);
      this.grid.setPosition(
        side,
        0.3 + u * (0.75 + 0.2 * Math.sin(i * 3.1)) - u * u * 1.05,
        0.5 + u * MAZE.squirt,
      );
      this.drops.setMatrixAt(i, this.grid);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }

  private readonly own = surface();
  private sheath({scared, flash}: Going): THREE.Material {
    return scared ? (flash ? FLASH : FRIGHT) : this.own;
  }

  touches(x: number, z: number, going: Going, reach: number): boolean {
    return (
      super.touches(x, z, going, reach) ||
      // Rather less of a tail than there is to see.
      this.spine
        .slice(0, RINGS * 0.8)
        .some(p => Math.hypot(p.x - x, p.z - z) < reach * 0.8)
    );
  }
}

/** The puppy again, and still the only one there is: the body is borrowed from
 *  the attic, and is a good deal smaller while it is here. */
export class Pup extends Creature {
  private readonly coats: Array<THREE.MeshStandardMaterial> = [];
  private readonly colours: Array<THREE.Color> = [];
  private last = 0;

  constructor(private readonly dog: Dog) {
    super(null);
    dog.rig.group.traverse(o => {
      if (o instanceof THREE.SkinnedMesh) {
        const mat = o.material as THREE.MeshStandardMaterial;
        this.coats.push(mat);
        this.colours.push(mat.color.clone());
      }
    });
  }

  /** Gives it back as it was. */
  release(): void {
    this.dog.group.scale.setScalar(1);
    this.dog.rig.group.visible = true;
    this.tint(false, false);
  }

  private tint(scared: boolean, flash: boolean): void {
    this.coats.forEach((mat, i) => {
      mat.color.copy(this.colours[i]);
      mat.emissive.setHex(0);
      if (scared) {
        // Nothing blue about a yellow dog, so it has to be put in.
        mat.color.setHex(flash ? 0xffffff : MAZE.blue);
        mat.emissive.setHex(flash ? 0x666666 : MAZE.glow);
        mat.emissiveIntensity = 0.5;
      }
    });
  }

  protected move(dt: number, _time: number, going: Going): void {
    const {x, z, heading, speed, scared, flash, eyes, watch} = going;
    const {group, rig} = this.dog;
    group.visible = true;
    group.scale.setScalar(MAZE.pup);
    group.position.set(x, TOP, z);
    group.rotation.y = heading;
    rig.group.visible = !eyes;
    this.tint(scared, flash);
    const turning = dt > 0 ? turnTo(this.last, heading) / dt : 0;
    this.last = heading;
    const yaw = turnTo(heading, Math.atan2(watch.x - x, watch.z - z));
    rig.update(Math.min(dt, 0.05), {
      speed: speed / (DOG.size * MAZE.pup),
      turning: Math.max(-6, Math.min(6, turning)),
      sitting: speed < 0.1,
      licking: false,
      cocked: 0,
      yaw: Math.max(-1, Math.min(1, yaw)),
      pitch: 0.2,
      glee: scared ? 0 : 0.9,
    });
  }
}

/** Where each of them waits its turn, as steps from the middle of the room. */
export const penned = (c: number): {x: number; z: number} => ({
  x: laneX(c),
  z: -(MAZE_ROOM.d0 + MAZE_ROOM.first + PEN.row * 2),
});
