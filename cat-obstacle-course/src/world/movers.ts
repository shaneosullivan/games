import * as THREE from "three";
import {PALETTE as C, surface} from "../render/materials";
import {Kit, solid, type Solid} from "./kit";

/** Anything in the house that goes from side to side by itself. */
export abstract class Mover {
  readonly group = new THREE.Group();
  x = 0;
  private prevX = 0;
  /** What it is to stand on or walk into. A ball of wool has none: it is
   *  round, and only ever knocks you. */
  solid: Solid | null = null;
  /** For a ball: how big, and it shoves anything it touches. */
  radius = 0;

  constructor(readonly d: number) {
    this.group.position.z = -d;
  }

  /** Where it should be at this moment. */
  protected abstract at(time: number): number;

  protected dress(kit: Kit): void {
    this.group.add(kit.mesh(surface()));
  }

  reset(time: number): void {
    this.shift(this.at(time), true);
    this.prevX = this.x;
  }

  step(time: number, dt: number): void {
    this.prevX = this.x;
    const next = this.at(time);
    // Further than anything here can go in a step: it has gone into one
    // tunnel and come out of the other, and must not drag a rider with it.
    const jumped = Math.abs(next - this.x) > 20 * dt;
    this.shift(next, jumped);
    if (jumped) {
      this.prevX = this.x;
    }
  }

  private shift(x: number, jumped: boolean): void {
    const dx = x - this.x;
    this.x = x;
    if (this.solid) {
      this.solid.x0 += dx;
      this.solid.x1 += dx;
      this.solid.dx = jumped ? 0 : dx;
    }
  }

  render(alpha: number, time: number): void {
    this.group.position.x = this.prevX + (this.x - this.prevX) * alpha;
    this.animate(time);
  }

  protected animate(_time: number): void {}
}

/** Slides from side to side and eases at the ends, as floating things do. */
abstract class Drifter extends Mover {
  constructor(
    d: number,
    private readonly swing: number,
    private readonly seconds: number,
    private readonly phase = 0,
  ) {
    super(d);
  }

  protected at(time: number): number {
    return (
      this.swing *
      Math.sin((time / this.seconds) * Math.PI * 2 + this.phase * Math.PI * 2)
    );
  }
}

/** A robot vacuum. Walk into it and it shoves you; ride on it and it won't. */
export class Vacuum extends Drifter {
  constructor(d: number, swing: number, seconds: number, phase = 0) {
    super(d, swing, seconds, phase);
    const k = new Kit();
    k.of("gloss").cylinder(0, 0, 0.08, 1.05, 0.38, C.greyDark, 1);
    k.cylinder(0, 0, 0.44, 0.92, 0.08, C.white);
    k.cylinder(0, 0, 0.5, 0.3, 0.06, C.teal);
    k.box(0, -0.98, 0.18, 1, 0.12, 0.18, C.red, 0.05);
    k.ball(-0.3, -0.62, 0.55, 0.13, 0.08, 0.13, C.ink);
    k.ball(0.3, -0.62, 0.55, 0.13, 0.08, 0.13, C.ink);
    k.ball(-0.3, 0.62, 0.55, 0.13, 0.08, 0.13, C.ink);
    k.ball(0.3, 0.62, 0.55, 0.13, 0.08, 0.13, C.ink);
    this.dress(k);
    this.solid = solid(0, d, 1.8, 1.8, 0, 0.52);
    this.solid.shoves = true;
  }

  protected override animate(time: number): void {
    this.group.rotation.z = Math.sin(time * 31) * 0.012;
  }
}

/** The tea tray, adrift on the kitchen floor. */
export class Tray extends Drifter {
  constructor(d: number, swing: number, seconds: number) {
    super(d, swing, seconds);
    const k = new Kit();
    k.of("gloss").box(0, 0, 0.1, 2.8, 2, 0.32, C.blue, 0.12);
    k.box(0, 0, 0.4, 2.4, 1.6, 0.04, 0xbfe0fb, 0);
    for (const s of [-1, 1]) {
      k.box(s * 1.45, 0, 0.3, 0.16, 0.9, 0.2, C.gold, 0.06);
    }
    this.dress(k);
    this.solid = solid(0, d, 2.8, 2, 0, 0.44);
  }

  protected override animate(time: number): void {
    this.group.rotation.z = Math.sin(time * 1.6) * 0.02;
  }
}

/** A rubber duck big enough to stand on. */
export class Duck extends Drifter {
  constructor(d: number, swing: number, seconds: number, phase: number) {
    super(d, swing, seconds, phase);
    const k = new Kit();
    k.of("gloss").ball(0, 0, 0.72, 1.35, 0.5, 0.95, C.yellow);
    // Flat on top, or you would look as if you were standing in it.
    k.cylinder(-0.1, 0, 0.98, 0.98, 0.2, 0xffdc6b, 0.9);
    k.ball(1.32, 0, 1.55, 0.52, 0.52, 0.5, C.yellow);
    k.ball(1.84, 0, 1.48, 0.28, 0.1, 0.24, C.orange);
    k.ball(1.62, -0.36, 1.72, 0.09, 0.12, 0.08, C.ink);
    k.ball(1.62, 0.36, 1.72, 0.09, 0.12, 0.08, C.ink);
    k.ball(-1.3, 0, 1.02, 0.32, 0.3, 0.3, C.yellow);
    this.dress(k);
    this.solid = solid(-0.1, d, 2.1, 1.7, 0, 1.17);
  }

  protected override animate(time: number): void {
    this.group.rotation.z = Math.sin(time * 1.4 + this.d) * 0.035;
  }
}

/** A ball of wool, rolling from wall to wall and back. */
export class Wool extends Mover {
  private readonly ball = new THREE.Group();

  constructor(
    d: number,
    private readonly speed: number,
    private readonly start: number,
    colour: number,
    thread: number,
  ) {
    super(d);
    this.radius = 0.75;
    const k = new Kit();
    k.of("wool").ball(0, 0, 0, 0.7, 0.7, 0.7, colour);
    for (let i = 0; i < 22; i++) {
      const wind = new THREE.TorusGeometry(0.7, 0.036, 7, 40);
      wind.rotateX(i * 0.71);
      wind.rotateY(i * 1.37);
      k.add(wind, i % 3 ? thread : colour);
    }
    this.ball.add(kitMesh(k));
    this.ball.position.y = this.radius;
    this.group.add(this.ball);
  }

  protected at(time: number): number {
    const reach = 6.2;
    const lap = reach * 4;
    const along = (time * this.speed + this.start * lap) % lap;
    return along < lap / 2 ? along - reach : reach * 3 - along;
  }

  protected override animate(): void {
    // Rolls exactly as far as it travels.
    this.ball.rotation.z = -this.group.position.x / this.radius;
  }
}

function kitMesh(kit: Kit): THREE.Mesh {
  return kit.mesh(surface());
}

/** The toy train: in at one tunnel, out at the other, for ever. */
export class Train extends Mover {
  constructor(
    d: number,
    private readonly speed: number,
  ) {
    super(d);
    const k = new Kit();
    k.of("gloss").box(1.9, 0, 0.3, 1.6, 0.9, 0.35, C.red, 0.06);
    k.box(1.45, 0, 0.6, 0.75, 0.95, 0.75, C.red, 0.08);
    k.box(1.45, 0, 1.3, 0.95, 1.1, 0.12, C.blue, 0.05);
    const boiler = new THREE.CylinderGeometry(0.34, 0.34, 1, 18);
    boiler.rotateZ(Math.PI / 2);
    boiler.translate(2.3, 0.9, 0);
    k.add(boiler, C.green);
    k.cylinder(2.5, 0, 1.15, 0.1, 0.4, C.gold, 0.17);
    k.ball(2.82, 0, 0.9, 0.08, 0.16, 0.16, C.yellow);
    [C.yellow, C.purple].forEach((colour, i) => {
      const x = -0.1 - i * 1.75;
      k.box(x, 0, 0.3, 1.5, 0.95, 0.6, colour, 0.08);
      k.box(x + 0.88, 0, 0.36, 0.4, 0.12, 0.1, C.greyDark, 0);
      k.ball(x - 0.3, 0, 0.95, 0.3, 0.26, 0.3, i ? C.orange : C.teal);
      k.ball(x + 0.3, 0, 0.95, 0.3, 0.26, 0.3, i ? C.green : C.red);
    });
    for (const x of [-2.3, -1.4, -0.55, 0.35, 1.4, 2.3]) {
      for (const z of [-0.48, 0.48]) {
        const wheel = new THREE.CylinderGeometry(0.25, 0.25, 0.12, 14);
        wheel.rotateX(Math.PI / 2);
        wheel.translate(x, 0.33, z);
        k.add(wheel, C.ink);
      }
    }
    this.dress(k);
    this.solid = solid(0, d, 5.3, 1, 0, 1.15);
    this.solid.shoves = true;
  }

  protected at(time: number): number {
    const reach = 11;
    return ((time * this.speed) % (reach * 2)) - reach;
  }
}

export function makeMovers(): Array<Mover> {
  return [
    new Vacuum(22.6, 4.6, 6.5),
    new Vacuum(36.6, 4.6, 5.6, 0.4),
    new Tray(52.1, 2.4, 7),
    new Duck(68.5, 2.1, 8.5, 0),
    new Duck(73.1, 2.1, 7.5, 0.5),
    new Wool(84.5, 4.2, 0, C.red, 0xf08a80),
    new Wool(87.5, 5, 0.4, C.blue, 0x8bb8ee),
    new Wool(90.5, 4.4, 0.7, C.green, 0x9ad892),
    new Train(101.3, 5),
  ];
}
