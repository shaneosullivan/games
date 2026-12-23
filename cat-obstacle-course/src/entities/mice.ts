import * as THREE from "three";
import {MOUSE} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {MICE} from "../world/house";
import {Kit, type Solid} from "../world/kit";
import type {Mover} from "../world/movers";

const TAU = Math.PI * 2;
/** Ways it considers running, each time it thinks. */
const WAYS = 16;
const shortest = (from: number, to: number): number =>
  ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;

const COATS: ReadonlyArray<[number, number]> = [
  [0x9a8f8a, 0xd9cfc8],
  [0xa87850, 0xecd9c0],
  [0xf2ece4, 0xffffff],
];

/** One mouse, with a patch of floor it never leaves. */
class Mouse {
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3();
  caught = false;

  private readonly was = new THREE.Vector3();
  private readonly tail = new THREE.Group();
  private readonly feet: Array<THREE.Object3D> = [];
  private heading = 0;
  private speed = 0;
  private want = 0;
  private aim = 0;
  /** Until it next makes its mind up. */
  private think = 0;
  /** 1 is fresh. It can outrun a cat until this runs down. */
  private puff = 1;
  private stride = 0;
  private time = Math.random() * 9;

  constructor(
    private readonly home: (typeof MICE)[number],
    coat: readonly [number, number],
  ) {
    const [fur, pale] = coat;
    const k = new Kit();
    // Nose toward +z, as the cat's is; the kit's d runs the other way.
    k.of("wool").ball(0, 0.06, 0.2, 0.17, 0.165, 0.27, fur);
    k.ball(0, -0.04, 0.14, 0.14, 0.12, 0.24, pale);
    k.ball(0, -0.27, 0.23, 0.115, 0.11, 0.15, fur);
    k.ball(0, -0.385, 0.205, 0.055, 0.05, 0.075, fur);
    for (const s of [-1, 1]) {
      k.ball(s * 0.115, -0.2, 0.36, 0.1, 0.105, 0.025, fur);
      k.ball(s * 0.115, -0.222, 0.358, 0.075, 0.08, 0.018, C.pink);
    }
    k.of("gloss").ball(0, -0.455, 0.215, 0.024, 0.021, 0.021, 0xe06a7a);
    for (const s of [-1, 1]) {
      k.ball(s * 0.068, -0.355, 0.265, 0.027, 0.029, 0.023, C.ink);
      k.ball(s * 0.076, -0.373, 0.276, 0.009, 0.009, 0.009, C.white);
      for (const tilt of [-0.2, 0, 0.2]) {
        const whisker = new THREE.CylinderGeometry(0.003, 0.003, 0.17, 4);
        whisker.rotateZ(Math.PI / 2 + tilt * s);
        whisker.translate(s * 0.12, 0.2 + tilt * 0.08, 0.4);
        k.add(whisker, C.white);
      }
    }
    const body = k.mesh(surface());

    const t = new Kit();
    const curl = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.05, -0.05, -0.16),
      new THREE.Vector3(-0.05, -0.05, -0.34),
      new THREE.Vector3(0.06, 0.04, -0.5),
    ]);
    t.of("gloss").add(new THREE.TubeGeometry(curl, 20, 0.017, 8), 0xe59aa0);
    this.tail.add(t.mesh(surface()));
    this.tail.position.set(0, 0.17, -0.3);
    this.group.add(body, this.tail);
    for (const [x, z] of [
      [-0.075, 0.17],
      [0.075, 0.17],
      [-0.09, -0.12],
      [0.09, -0.12],
    ]) {
      const f = new Kit();
      f.of("gloss").ball(0, 0, 0, 0.03, 0.022, 0.055, 0xeaa3a8);
      f.ball(0, 0.02, 0.045, 0.03, 0.06, 0.035, fur);
      const foot = f.mesh(surface());
      foot.position.set(x, 0.025, z);
      this.feet.push(foot);
      this.group.add(foot);
    }
    this.group.scale.setScalar(MOUSE.size);
    this.reset();
  }

  reset(): void {
    const {x, d0, d1, y} = this.home;
    this.caught = false;
    this.position.set(x, y, -(d0 + d1) / 2);
    this.was.copy(this.position);
    this.speed = this.want = 0;
    this.puff = 1;
    this.think = Math.random();
    this.heading = Math.random() * TAU;
  }

  update(
    dt: number,
    cat: THREE.Vector3,
    solids: ReadonlyArray<Solid>,
    movers: ReadonlyArray<Mover>,
  ): void {
    const p = this.position;
    this.was.copy(p);
    if (this.caught) {
      return;
    }
    const away = Math.hypot(p.x - cat.x, p.z - cat.z);
    const scared = away < MOUSE.hears && Math.abs(cat.y - p.y) < 2.4;
    this.puff = Math.max(
      0,
      Math.min(1, this.puff + (scared ? -dt / MOUSE.lasts : dt / MOUSE.rest)),
    );
    this.think -= dt;
    if (scared) {
      this.want = MOUSE.tired + (MOUSE.fast - MOUSE.tired) * this.puff;
      if (this.think <= 0) {
        this.think = 0.08;
        this.aim = this.flee(cat, solids, movers);
      }
    } else if (this.think <= 0) {
      // A scurry, a stop to wash its whiskers, and another scurry.
      const go = this.want === 0;
      this.want = go ? MOUSE.potter : 0;
      this.think = go ? 0.3 + Math.random() * 0.7 : 0.6 + Math.random() * 1.6;
      for (let i = 0; go && i < 8; i++) {
        this.aim = Math.random() * TAU;
        if (this.room(this.aim, 0.8, solids) > 0.7) {
          break;
        }
      }
    }

    this.speed += (this.want - this.speed) * Math.min(1, dt * 12);
    this.heading += shortest(this.heading, this.aim) * Math.min(1, dt * 14);
    const step = this.speed * dt;
    const nx = p.x + Math.sin(this.heading) * step;
    const nz = p.z + Math.cos(this.heading) * step;
    // One way at a time, so that it runs along things and not into them.
    if (this.free(nx, p.z, solids)) {
      p.x = nx;
    }
    if (this.free(p.x, nz, solids)) {
      p.z = nz;
    }
  }

  /** The best way out: away from the cat, somewhere with space in it, and not
   *  under a vacuum cleaner. */
  private flee(
    cat: THREE.Vector3,
    solids: ReadonlyArray<Solid>,
    movers: ReadonlyArray<Mover>,
  ): number {
    const p = this.position;
    const from = Math.atan2(p.x - cat.x, p.z - cat.z);
    let best = -Infinity;
    let way = this.aim;
    for (let i = 0; i < WAYS; i++) {
      const a = (i / WAYS) * TAU;
      let score =
        Math.cos(a - from) * 1.3 +
        this.room(a, 2.4, solids) * 0.55 +
        Math.cos(a - this.heading) * 0.35;
      // Never past its paws, however much floor there is beyond them.
      const near = Math.hypot(
        p.x + Math.sin(a) * 1.1 - cat.x,
        p.z + Math.cos(a) * 1.1 - cat.z,
      );
      score -= Math.max(0, 2 - near) * 1.4;
      for (const m of movers) {
        const x = p.x + Math.sin(a) * 1.2 - m.x;
        const z = p.z + Math.cos(a) * 1.2 + m.d;
        if (Math.hypot(x, z) < 1.8) {
          score -= 1.5;
        }
      }
      if (score > best) {
        best = score;
        way = a;
      }
    }
    return way;
  }

  /** How far it could run that way, up to `far`. */
  private room(a: number, far: number, solids: ReadonlyArray<Solid>): number {
    const {x, z} = this.position;
    let clear = 0;
    for (let r = 0.3; r <= far; r += 0.3) {
      if (!this.free(x + Math.sin(a) * r, z + Math.cos(a) * r, solids)) {
        break;
      }
      clear = r;
    }
    return clear;
  }

  private free(x: number, z: number, solids: ReadonlyArray<Solid>): boolean {
    const {d0, d1, y} = this.home;
    const r = MOUSE.half;
    if (Math.abs(x) > 6.9 - r || -z < d0 + r || -z > d1 - r) {
      return false;
    }
    return !solids.some(
      s =>
        s.y0 < y + 0.6 &&
        s.y1 > y + 0.05 &&
        x + r > s.x0 &&
        x - r < s.x1 &&
        z + r > s.z0 &&
        z - r < s.z1,
    );
  }

  render(alpha: number, dt: number, catD: number): void {
    const near = Math.abs(-this.position.z - catD) < 26;
    this.group.visible = !this.caught && near;
    if (!this.group.visible) {
      return;
    }
    this.time += dt;
    this.stride += this.speed * dt * 5;
    this.group.position.lerpVectors(this.was, this.position, alpha);
    const go = Math.min(1, this.speed / 2);
    this.group.position.y += Math.abs(Math.sin(this.stride)) * 0.05 * go;
    this.group.rotation.set(
      // Sits up a little when it stops, and sniffs.
      -0.13 * (1 - go) + Math.sin(this.time * 19) * 0.018 * (1 - go),
      this.heading,
      0,
    );
    this.tail.rotation.y = Math.sin(this.time * (4 + go * 14)) * 0.4;
    this.feet.forEach((foot, i) => {
      const swing = this.stride + (i === 0 || i === 3 ? 0 : Math.PI);
      foot.position.z = (i < 2 ? 0.17 : -0.12) + Math.sin(swing) * 0.08 * go;
    });
  }
}

/** All the mice in the house. They are quicker than a cat, but not for
 *  long. */
export class Mice {
  readonly group = new THREE.Group();
  readonly total = MICE.length;
  got = 0;

  private readonly mice = MICE.map(
    (home, i) => new Mouse(home, COATS[i % COATS.length]),
  );

  constructor() {
    this.group.add(...this.mice.map(m => m.group));
  }

  reset(): void {
    this.got = 0;
    this.mice.forEach(m => m.reset());
  }

  update(
    dt: number,
    cat: THREE.Vector3,
    solids: ReadonlyArray<Solid>,
    movers: ReadonlyArray<Mover>,
  ): void {
    for (const m of this.mice) {
      if (Math.abs(m.position.z - cat.z) < 26) {
        m.update(dt, cat, solids, movers);
      }
    }
  }

  /** Catches at most one, and says where. */
  pounce(cat: THREE.Vector3): THREE.Vector3 | null {
    for (const m of this.mice) {
      const {x, y, z} = m.position;
      if (
        !m.caught &&
        Math.hypot(x - cat.x, z - cat.z) < MOUSE.catch &&
        Math.abs(cat.y - y) < 0.9
      ) {
        m.caught = true;
        this.got++;
        return m.position;
      }
    }
    return null;
  }

  nearest(cat: THREE.Vector3, within: number): THREE.Vector3 | null {
    let found: THREE.Vector3 | null = null;
    for (const m of this.mice) {
      const far = m.position.distanceTo(cat);
      if (!m.caught && far < within) {
        within = far;
        found = m.position;
      }
    }
    return found;
  }

  render(alpha: number, dt: number, catD: number): void {
    this.mice.forEach(m => m.render(alpha, dt, catD));
  }
}
