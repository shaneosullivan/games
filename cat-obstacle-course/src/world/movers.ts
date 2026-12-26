import * as THREE from "three";
import {
  BALLS,
  BARBELL,
  BOOKS,
  DANGLES,
  LOGS,
  HOUSE,
  SACK,
  WOBBLE,
} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {underneath} from "../render/plain";
import {softSpot} from "../render/spot";
import {
  type Flight,
  EAVES,
  INK,
  LAST_STAIRS,
  LOG_PILE,
  GYM,
  HIGH_STAIRS,
  LOFT,
  NURSERY,
  House,
  MORE_STAIRS,
  STAIRS,
  STORE_ROOM,
  THROWERS,
  TOP,
  UPSTAIRS,
  RAILS,
} from "./house";
import {Kit, solid, type Solid} from "./kit";

/** Anything in the house that goes from side to side by itself. */
export abstract class Mover {
  readonly group = new THREE.Group();
  x = 0;
  /** Height of its underside. */
  y = 0;
  private prevX = 0;
  /** What it is to stand on or walk into. A ball of wool has none: it is
   *  round, and only ever knocks you. */
  solid: Solid | null = null;
  /** For a ball: how big, and it shoves anything it touches. */
  radius = 0;
  /** And how far each way from the middle it goes on, if it is a long one. */
  wide = 0;

  /** The cat is on it. */
  ridden = false;

  /** What a paw print on it goes along with, if it takes them. */
  page: THREE.Object3D | null = null;

  /** It came down on the floor in this step. */
  bounced = false;

  constructor(public d: number) {
    this.group.position.z = -d;
  }

  /** Where it should be at this moment. */
  protected abstract at(time: number): number;

  /** Where the cat is, for anything that is after it. */
  aim(_at: THREE.Vector3): void {}

  /** For the plain way of drawing, which has no shadows. */
  protected shade(w: number, depth: number): void {
    const spot = softSpot(w, depth);
    spot.position.y = House.floorAt(this.d) + 0.07;
    underneath(spot);
    this.group.add(spot);
  }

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
    this.shade(3.1, 3.1);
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

/** A radio-controlled car, driven by nobody you can see. */
export class Car extends Drifter {
  private readonly body = new THREE.Group();
  private lastX = 0;

  constructor(
    d: number,
    swing: number,
    seconds: number,
    phase: number,
    colour: number,
  ) {
    super(d, swing, seconds, phase);
    this.shade(3.6, 2.4);
    const k = new Kit();
    // Nose toward +x.
    k.of("gloss").box(0, 0, 0.3, 2.3, 1.15, 0.36, colour, 0.14);
    k.box(-0.15, 0, 0.6, 1.15, 0.95, 0.4, C.ink, 0.16);
    k.box(-0.15, 0, 0.9, 0.95, 0.85, 0.12, colour, 0.05);
    k.box(0, 0, 0.62, 2.2, 0.3, 0.06, C.white, 0.03);
    k.box(-1.08, 0, 0.75, 0.24, 1.2, 0.07, colour, 0.03);
    for (const z of [-0.36, 0.36]) {
      k.ball(1.12, z, 0.5, 0.07, 0.1, 0.13, 0xfff3b0);
      k.box(-1.08, z, 0.55, 0.12, 0.08, 0.24, C.ink, 0.02);
    }
    for (const x of [-0.72, 0.72]) {
      for (const z of [-0.6, 0.6]) {
        const tyre = new THREE.CylinderGeometry(0.31, 0.31, 0.26, 20);
        tyre.rotateX(Math.PI / 2);
        tyre.translate(x, 0.31, z);
        k.of("wool").add(tyre, C.ink);
        const hub = new THREE.CylinderGeometry(0.15, 0.15, 0.28, 12);
        hub.rotateX(Math.PI / 2);
        hub.translate(x, 0.31, z);
        k.of("metal").add(hub, C.grey);
      }
    }
    k.cylinder(-0.8, 0.35, 0.6, 0.012, 1.1, C.greyDark);
    k.of("gloss").ball(-0.8, 0.35, 1.72, 0.05, 0.05, 0.05, C.red);
    this.body.add(k.mesh(surface()));
    this.group.add(this.body);
    this.group.position.y = UPSTAIRS;
    this.solid = solid(0, d, 2.2, 1.3, UPSTAIRS, UPSTAIRS + 1);
    this.solid.shoves = true;
  }

  protected override animate(time: number): void {
    const x = this.group.position.x;
    const way = x - this.lastX;
    this.lastX = x;
    // Skids round at each end.
    if (Math.abs(way) > 0.002) {
      const want = way > 0 ? 0 : Math.PI;
      this.body.rotation.y += (want - this.body.rotation.y) * 0.12;
    }
    this.body.position.y = Math.abs(Math.sin(time * 23)) * 0.015;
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
    this.shade(2.1, 2.1);
    const k = new Kit();
    k.of("wool").ball(0, 0, 0, 0.7, 0.7, 0.7, colour);
    for (let i = 0; i < 22; i++) {
      const wind = new THREE.TorusGeometry(0.7, 0.036, 4, 26);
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

/** A sack of old clothes, swinging on a rope from the beam it was tied to. */
export class Sack extends Drifter {
  private readonly rope = new THREE.Group();

  constructor(d: number, seconds: number, phase: number, colour: number) {
    super(d, SACK.swing, seconds, phase);
    this.radius = SACK.radius;
    this.shade(2.4, 2);
    const k = new Kit();
    k.of("wool").cylinder(
      0,
      0,
      0.6 - SACK.rope,
      0.05,
      SACK.rope - 0.6,
      C.cream,
    );
    k.of("cloth").ball(0, 0, -SACK.rope, 0.8, 0.86, 0.72, colour);
    k.cylinder(0, 0, 0.5 - SACK.rope, 0.5, 0.42, colour, 0.16);
    k.cylinder(0, 0, 0.92 - SACK.rope, 0.16, 0.26, colour, 0.36);
    k.of("wool").cylinder(0, 0, 0.84 - SACK.rope, 0.2, 0.12, C.cream);
    // Patched, more than once.
    k.of("cloth").box(-0.2, -0.68, -0.2 - SACK.rope, 0.5, 0.1, 0.45, C.yellow);
    k.box(0.3, 0.68, -0.1 - SACK.rope, 0.4, 0.1, 0.5, C.pink);
    this.rope.add(kitMesh(k));
    this.rope.position.y = TOP + SACK.beam;
    this.group.add(this.rope);
  }

  override reset(time: number): void {
    super.reset(time);
    this.lift();
  }

  override step(time: number, dt: number): void {
    super.step(time, dt);
    this.lift();
  }

  /** Higher at the ends of its swing, as it would be. */
  private lift(): void {
    const drop = Math.sqrt(SACK.rope ** 2 - this.x ** 2);
    this.y = TOP + SACK.beam - drop - this.radius;
  }

  protected override animate(): void {
    // The rest of this follows the sack along, and the knot stays put.
    const x = this.group.position.x;
    this.rope.position.x = -x;
    this.rope.rotation.z = Math.asin(x / SACK.rope);
  }
}

function kitMesh(kit: Kit): THREE.Mesh {
  return kit.mesh(surface());
}

/** A baby's bottle, that nobody has picked up, rolling from wall to wall. */
export class Bottle extends Mover {
  private readonly turning = new THREE.Group();

  constructor(
    d: number,
    private readonly speed: number,
    private readonly start: number,
    colour: number,
  ) {
    super(d);
    this.radius = 0.5;
    this.y = LOFT;
    this.shade(1.6, 2.4);
    const k = new Kit();
    // Lying down, and pointing along the house.
    const lie = (geo: THREE.BufferGeometry, off: number, tint: number) => {
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 0, off);
      k.add(geo, tint);
    };
    k.of("gloss");
    lie(new THREE.CylinderGeometry(0.48, 0.48, 1.1, 24), 0.1, C.white);
    lie(new THREE.CylinderGeometry(0.5, 0.5, 0.26, 24), -0.55, colour);
    lie(new THREE.SphereGeometry(0.3, 16, 12), -0.78, 0xe9b98a);
    lie(new THREE.SphereGeometry(0.13, 12, 8), -1.08, 0xe9b98a);
    // The marks up the side, or nobody could tell that it was turning.
    for (let i = 0; i < 4; i++) {
      k.box(0, -0.42 + i * 0.26, 0.45, i % 2 ? 0.2 : 0.36, 0.06, 0.05, colour);
    }
    k.ball(0, 0, -0.44, 0.22, 0.06, 0.22, colour);
    this.turning.add(kitMesh(k));
    this.turning.position.y = LOFT + this.radius;
    this.group.add(this.turning);
  }

  protected at(time: number): number {
    const reach = HOUSE.half - this.radius;
    const lap = reach * 4;
    const along = (time * this.speed + this.start * lap) % lap;
    return along < lap / 2 ? along - reach : reach * 3 - along;
  }

  protected override animate(): void {
    this.turning.rotation.z = -this.group.position.x / this.radius;
  }
}

/** What hangs from the baby's mobile, on two strings: a moon, and a cloud. */
class Dangle extends Drifter {
  constructor(
    {d, top}: {d: number; top: number},
    phase: number,
    moon: boolean,
  ) {
    super(d, DANGLES.swing, DANGLES.seconds, phase);
    const {w, long} = NURSERY.dangle;
    this.shade(w + 0.6, long + 0.6);
    const k = new Kit(LOFT);
    const colour = moon ? 0xf7d774 : 0xeef4fb;
    // Flat along the top, whatever it is below.
    k.of("cloth").box(0, 0, top - 0.3, w, long, 0.3, colour, 0.14);
    if (moon) {
      k.ball(0, 0, top - 0.3, 1.15, 0.62, 0.8, colour);
      k.of("gloss");
      for (const side of [-1, 1]) {
        k.ball(side * 0.32, -0.74, top - 0.45, 0.09, 0.12, 0.06, C.ink);
        k.ball(side * 0.62, -0.55, top - 0.6, 0.14, 0.08, 0.06, C.pink);
      }
    } else {
      for (const [x, r] of [
        [-0.95, 0.42],
        [-0.3, 0.55],
        [0.4, 0.5],
        [1, 0.38],
      ]) {
        k.ball(x, 0, top - 0.32, r, r, 0.85, colour);
      }
    }
    for (const side of [-1, 1]) {
      const x = side * (w / 2 - 0.16);
      k.of("wool").cylinder(x, 0, top - 0.1, 0.03, 9.8 - top, C.cream);
      k.of("gloss").ball(x, 0, top + 0.06, 0.13, 0.13, 0.1, C.red);
    }
    this.dress(k);
    this.solid = solid(0, d, w, long, LOFT + top - 0.3, LOFT + top);
  }
}

/** A book, open, flapping its covers to stay up. */
class FlyingBook extends Drifter {
  private readonly covers: Array<THREE.Group> = [];
  private readonly all = new THREE.Group();

  constructor(
    private readonly nth: number,
    colour: number,
  ) {
    super(INK.books[nth], BOOKS.swing, BOOKS.seconds, nth * 0.37);
    const {w, long, top} = INK.book;
    this.shade(w, long);
    const k = new Kit();
    k.of("cloth").box(0, 0, -0.34, 0.34, long, 0.14, colour, 0.05);
    // The pages, which stay flat enough to stand on.
    for (const side of [-1, 1]) {
      k.of("paint").box(
        (side * w) / 4,
        0,
        -0.2,
        w / 2 - 0.04,
        long - 0.16,
        0.2,
        0xfbf4df,
        0.06,
      );
      for (let i = 0; i < 7; i++) {
        const wide = i === 6 ? 0.6 : 1.1;
        k.box(
          side * 0.8 - (1.1 - wide) / 2,
          0.85 - i * 0.28,
          -0.002,
          wide,
          0.05,
          0.008,
          0xb9ac92,
          0,
        );
      }
    }
    this.all.add(kitMesh(k));
    for (const side of [-1, 1]) {
      const c = new Kit();
      c.of("cloth").box(
        (side * w) / 4,
        0,
        -0.06,
        w / 2 + 0.1,
        long + 0.12,
        0.1,
        colour,
        0.04,
      );
      for (const end of [-1, 1]) {
        c.of("metal").box(
          side * (w / 2 - 0.1),
          (end * long) / 2,
          -0.08,
          0.34,
          0.3,
          0.14,
          C.gold,
          0.03,
        );
      }
      const cover = new THREE.Group();
      cover.add(kitMesh(c));
      cover.position.set(side * 0.12, -0.24, 0);
      this.covers.push(cover);
      this.all.add(cover);
    }
    this.all.position.y = EAVES + top;
    this.page = this.all;
    this.group.add(this.all);
    this.solid = solid(0, this.d, w, long, EAVES + top - 0.3, EAVES + top);
  }

  protected override animate(time: number): void {
    const beat = Math.sin(time * BOOKS.flaps + this.nth * 2);
    this.covers.forEach((cover, i) => {
      // Down from where the pages are, never up through them.
      const down = BOOKS.flap * (0.5 + 0.5 * beat);
      cover.rotation.z = i ? -down : down;
    });
    this.all.rotation.z = Math.sin(time * 1.3 + this.nth) * 0.025;
  }
}

/** A log that has got away from the pile, and rolls the length of the room. */
class LooseLog extends Mover {
  private readonly log = new THREE.Group();
  private readonly was = new THREE.Vector3();
  private size = 0;

  constructor(
    private readonly phase: number,
    side: number,
  ) {
    super(LOG_PILE.from);
    this.x = side * LOGS.off;
    this.wide = LOGS.wide;
    const k = new Kit();
    const r = LOGS.radius;
    const round = (
      size: number,
      long: number,
      x: number,
    ): THREE.BufferGeometry => {
      const geo = new THREE.CylinderGeometry(size, size, long, 18);
      geo.rotateZ(Math.PI / 2);
      geo.translate(x, 0, 0);
      return geo;
    };
    const long = LOGS.wide * 2;
    k.of("wood").add(round(r, long, 0), 0x7b5233);
    for (const end of [-1, 1]) {
      const x = (end * long) / 2;
      k.of("paint").add(round(r * 0.9, 0.02, x + end * 0.012), 0xe3bd85);
      k.add(round(r * 0.55, 0.02, x + end * 0.02), 0xc99a62);
      k.add(round(r * 0.42, 0.02, x + end * 0.028), 0xe3bd85);
    }
    // Moss and the stubs of twigs, so that it can be seen to turn.
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const x = -long / 2 + 0.5 + i * 0.66;
      const y = Math.sin(a) * r * 0.93;
      const z = Math.cos(a) * r * 0.93;
      if (i % 3 === 1) {
        k.of("wood").ball(x, z, y, 0.1, 0.12, 0.12, 0x5c3a22);
      } else {
        k.of("wool").ball(
          x,
          z,
          y,
          0.42,
          0.12,
          0.12,
          i % 2 ? 0x7f9a3f : 0x6c8a3a,
        );
      }
    }
    this.log.add(kitMesh(k));
    this.log.position.y = r;
    const spot = softSpot(long + 0.6, 1.4);
    spot.position.y = 0.07;
    underneath(spot);
    this.group.add(this.log, spot);
  }

  protected at(): number {
    return this.x;
  }

  override reset(time: number): void {
    this.step(time);
    this.was.set(this.x, this.y, -this.d);
  }

  override step(time: number): void {
    this.was.set(this.x, this.y, -this.d);
    const {from, to, rows} = LOG_PILE;
    const lap = (from - to) / LOGS.speed;
    const t = (((time / lap + this.phase) % 1) + 1) % 1;
    const secs = t * lap;
    this.d = from - secs * LOGS.speed;
    // Off the front of the pile, and down.
    const fall = Math.min(1, secs / LOGS.drops);
    this.y = EAVES + rows[0].top * (1 - fall * fall);
    this.size = Math.max(0, Math.min(1, secs * 5, (lap - secs) * 4));
    this.radius = this.size > 0.9 ? LOGS.radius : 0;
    if (Math.abs(this.was.z + this.d) > 1) {
      this.was.set(this.x, this.y, -this.d);
    }
  }

  override render(alpha: number): void {
    const p = this.group.position;
    p.set(this.x, this.y, -this.d);
    p.lerpVectors(this.was, p.clone(), alpha);
    this.log.rotation.x = -this.d / LOGS.radius;
    this.group.scale.set(
      1,
      Math.max(0.001, this.size),
      Math.max(0.001, this.size),
    );
  }
}

/** Where a ball coming downstairs can be, from side to side. */
const LANES = [-3.4, 1.8, 4.2, -1, 3, -4.6];

/** A ball that comes bouncing down the stairs, a step at a time, and then
 *  does it again somewhere else. */
export class Bouncer extends Mover {
  private readonly ball = new THREE.Group();
  private readonly was = new THREE.Vector3();
  private size = 0;

  constructor(
    private readonly phase: number,
    colour: number,
    stripe: number,
    private readonly flight: Flight = STAIRS,
  ) {
    super(flight.d1);
    const k = new Kit();
    k.of("gloss").ball(0, 0, 0, 0.55, 0.55, 0.55, colour);
    const band = new THREE.TorusGeometry(0.5, 0.09, 10, 40);
    band.scale(1.02, 1.02, 1.6);
    k.add(band, stripe);
    this.ball.add(kitMesh(k));
    this.group.add(this.ball);
  }

  protected at(): number {
    return this.x;
  }

  override reset(time: number): void {
    this.step(time);
    this.was.set(this.x, this.y, -this.d);
  }

  override step(time: number): void {
    this.was.set(this.x, this.y, -this.d);
    const lap = 7.4;
    const {d0, d1, first, deep, count, rise, base} = this.flight;
    const t = time / lap + this.phase;
    const nth = Math.floor(t);
    const u = (t - nth) * lap;
    const from = d1 - 0.8;
    // Off the middle of one step and onto the middle of the next.
    const along = u * 2.5;
    this.d = Math.max(d0 + 0.8, from - along);
    this.x = LANES[(nth * 5 + (this.phase > 0 ? 2 : 0)) % LANES.length];
    const s = (this.d - first) / deep - 0.5;
    const low = Math.floor(s);
    const f = s - low;
    const top = (n: number): number =>
      base + Math.max(0, Math.min(count, n + 1)) * rise;
    this.y = top(low) + (top(low + 1) - top(low)) * f + 3.4 * f * (1 - f);
    // Grows out of nothing at the top and is gone again at the bottom.
    const end = from - d0 - 0.8;
    this.size = Math.max(0, Math.min(1, along * 1.4, (end - along) * 1.4));
    this.radius = this.size > 0.9 ? 0.55 : 0;
    if (Math.abs(this.was.z + this.d) > 1) {
      this.was.set(this.x, this.y, -this.d);
    }
  }

  override render(alpha: number): void {
    const p = this.group.position;
    p.set(this.x, this.y, -this.d);
    p.lerpVectors(this.was, p.clone(), alpha);
    this.ball.position.y = 0.55;
    this.ball.rotation.x = -this.d * 1.8;
    this.group.scale.setScalar(Math.max(0.001, this.size));
  }
}

/** Somebody's barbell, rolling to and fro across the gym. There is no way round
 *  it, only over. */
export class Barbell extends Mover {
  private readonly bar = new THREE.Group();
  private readonly middle: number;
  private was = 0;

  constructor(d: number) {
    super(d);
    this.middle = this.was = d;
    this.y = LOFT;
    this.radius = BARBELL.radius;
    this.wide = 6.3;
    const k = new Kit();
    const across = (
      r: number,
      long: number,
      x: number,
    ): THREE.CylinderGeometry => {
      const geo = new THREE.CylinderGeometry(r, r, long, 28);
      geo.rotateZ(Math.PI / 2);
      geo.translate(x, 0, 0);
      return geo;
    };
    k.of("metal").add(across(0.08, 13.2, 0), C.grey);
    const r = BARBELL.radius;
    for (const side of [-1, 1]) {
      for (const [x, size, colour] of [
        [1.6, r, C.purple],
        [5.6, r, C.red],
        [5.95, r * 0.86, C.yellow],
      ]) {
        k.of("gloss").add(across(size, 0.28, side * x), colour);
        // Off the middle, or nobody could tell that it was turning.
        for (const turn of [0, 1, 2]) {
          const a = (turn * Math.PI * 2) / 3;
          const y = Math.sin(a) * size * 0.6;
          const z = Math.cos(a) * size * 0.6;
          const at = side * x;
          k.of("paint").ball(
            at,
            z,
            y,
            0.17,
            size * 0.2,
            size * 0.2,
            C.white,
            10,
          );
        }
      }
    }
    this.bar.add(kitMesh(k));
    this.bar.position.y = r;
    const spot = softSpot(14, 1.7);
    spot.position.y = 0.07;
    underneath(spot);
    this.group.add(this.bar, spot);
  }

  protected at(): number {
    return 0;
  }

  override reset(time: number): void {
    this.step(time);
    this.was = this.d;
  }

  override step(time: number): void {
    this.was = this.d;
    const {swing, seconds} = BARBELL;
    this.d = this.middle + swing * Math.sin((time / seconds) * Math.PI * 2);
  }

  override render(alpha: number): void {
    const d = this.was + (this.d - this.was) * alpha;
    this.group.position.set(0, this.y, -d);
    this.bar.rotation.x = -(d - this.middle) / BARBELL.radius;
  }
}

/** A ball as big as the cat is, for people to stretch on. It is blown up on top
 *  of a machine, and comes bouncing at wherever the cat was just then. */
class StretchBall extends Mover {
  private readonly ball = new THREE.Group();
  private readonly spot: THREE.Mesh;
  private readonly was = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private size = 0;
  /** Which throw it is on, and how far across it goes for each one along. */
  private nth = -1;
  private slant = 0;
  private hop: number = BALLS.hop;
  private flat = 0;

  constructor(
    private readonly turn: number,
    colour: number,
  ) {
    super(THROWERS.d);
    const r = BALLS.radius;
    const k = new Kit();
    k.of("gloss").ball(0, 0, 0, r, r, r, colour);
    const dark = this.tint.setHex(colour).multiplyScalar(0.72).getHex();
    // Ridges, as they have, and they show that it is turning.
    for (const at of [-0.72, -0.36, 0, 0.36, 0.72]) {
      const ridge = new THREE.TorusGeometry(
        Math.sqrt(1 - at * at),
        0.035,
        6,
        36,
      );
      ridge.translate(0, 0, at);
      ridge.scale(r, r, r);
      k.add(ridge, dark);
    }
    this.ball.add(kitMesh(k));
    // Always there, and not only in the plain way: it is how to tell where
    // the ball is coming down.
    this.spot = softSpot(r * 2.4, r * 2.4);
    this.group.add(this.ball, this.spot);
  }

  protected at(): number {
    return this.x;
  }

  override aim(at: THREE.Vector3): void {
    this.target.copy(at);
  }

  override reset(time: number): void {
    this.nth = -1;
    this.step(time);
    this.was.set(this.x, this.y, -this.d);
  }

  override step(time: number): void {
    this.was.set(this.x, this.y, -this.d);
    const {speed, hop: usual, high, swells, every, widest, close} = BALLS;
    const t = time / every + this.turn / 3;
    const nth = Math.floor(t);
    const u = (t - nth) * every;
    const {xs, d, top, ends} = THROWERS;
    const from = xs[(nth + this.turn) % xs.length];
    const far = d - ends;
    if (nth !== this.nth || u < swells) {
      this.nth = nth;
      const gap = Math.max(close, d + this.target.z);
      const across = ((this.target.x - from) / gap) * far;
      const to = Math.max(-widest, Math.min(widest, from + across));
      this.slant = (to - from) / far;
      // Bounces of just the length to come down on that very spot, and not go
      // over it. The first is only half of one.
      this.hop = gap / (Math.round(gap / usual - 0.5) + 0.5);
    }
    const {hop} = this;
    const along = Math.min(far, Math.max(0, u - swells) * speed);
    this.d = d - along;
    this.x = from + this.slant * along;
    // Off the top of the machine, which is as high as it ever goes.
    const hops = along / hop + 0.5;
    const f = hops % 1;
    this.y = LOFT + (along > 0 ? high * 4 * f * (1 - f) : top);
    this.bounced = Math.floor(hops) > Math.floor(hops - speed / 60 / hop);
    this.flat = along > hop / 4 ? Math.max(0, 1 - Math.min(f, 1 - f) * 9) : 0;
    this.size = Math.min(1, u / swells, (far - along) * 1.2);
    this.radius = along > 0 && this.size > 0.8 ? BALLS.radius : 0;
    if (Math.abs(this.was.z + this.d) > 1) {
      this.was.set(this.x, this.y, -this.d);
    }
  }

  override render(alpha: number): void {
    const p = this.group.position;
    p.set(this.x, this.y, -this.d);
    p.lerpVectors(this.was, p.clone(), alpha);
    const size = Math.max(0.001, this.size);
    const {ball, spot} = this;
    // Squashed where it lands, and so wider.
    const squash = 1 - this.flat * 0.24;
    const wide = size * (1 + this.flat * 0.12);
    ball.scale.set(wide, size * squash, wide);
    ball.position.y = BALLS.radius * size * squash;
    ball.children[0].rotation.x = -this.d * 0.7;
    const up = p.y - LOFT;
    spot.position.y = 0.075 - up;
    spot.scale.setScalar(size * (1 - up * 0.12));
    spot.visible = this.d < THROWERS.d - 0.5;
  }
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

const STACK = STORE_ROOM.stack;

/** One thing in a stack: how high it is, and what it looks like, standing on
 *  its own middle. */
interface Case {
  h: number;
  draw: (k: Kit) => void;
}

const suitcase = (h: number, w: number, colour: number): Case => ({
  h,
  draw: k => {
    k.of("cloth").box(0, 0, 0, w, STACK.depth, h - 0.03, colour, 0.14);
    for (const side of [-1, 1]) {
      const x = side * w * 0.3;
      k.of("wood").box(
        x,
        0,
        0,
        0.16,
        STACK.depth + 0.04,
        h - 0.01,
        C.woodDark,
        0.03,
      );
    }
    k.of("gloss").box(
      0,
      -STACK.depth / 2 - 0.05,
      h * 0.42,
      0.5,
      0.12,
      0.12,
      C.gold,
      0.04,
    );
  },
});

const CASES: ReadonlyArray<Case> = [
  suitcase(1.2, 2.8, C.red),
  suitcase(1.1, 2.6, C.teal),
  suitcase(1.2, 2.7, C.orange),
  suitcase(1, 2.5, C.blue),
  suitcase(1.1, 2.65, C.purple),
];

const TRUNKS: ReadonlyArray<Case> = [
  {
    h: 2.9,
    draw: k => {
      k.of("wood").box(0, 0, 0, 2.8, STACK.depth, 2.9, C.wood, 0.05);
      const front = -STACK.depth / 2 - 0.03;
      for (let row = 0; row < 3; row++) {
        const y = 0.2 + row * 0.9;
        k.of("wood").box(0, front, y, 2.5, 0.08, 0.78, C.woodLight, 0.03);
        k.of("gloss").ball(0, front - 0.08, y + 0.4, 0.09, 0.09, 0.09, C.gold);
      }
    },
  },
  {
    h: 1.7,
    draw: k => {
      k.of("wood").box(0, 0, 0, 2.7, 2.1, 1.7, 0x3f7a6b, 0.1);
      for (const side of [-1.05, 0, 1.05]) {
        k.of("metal").box(side, 0, -0.01, 0.14, 2.14, 1.72, C.gold, 0.03);
      }
    },
  },
];

/** Luggage, piled up in a hurry. The bottom one stays where it is, and the
 *  higher up the rest are the more they sway; what there is to stand on goes
 *  with the top one, and so does whoever is on it. */
class Pile extends Mover {
  private readonly layers: Array<{thing: THREE.Mesh; share: number}> = [];
  private readonly middle: number;
  /** How far it is swaying at the moment. */
  private sway: number = WOBBLE.alone;

  constructor(
    {x: middle, d}: {x: number; d: number},
    cases: ReadonlyArray<Case>,
    private readonly phase: number,
    material: THREE.Material,
  ) {
    super(d);
    this.shade(3.6, 3.1);
    const top = cases.reduce((sum, {h}) => sum + h, 0);
    const last = top - cases[cases.length - 1].h;
    let y = 0;
    for (const {h, draw} of cases) {
      const k = new Kit();
      draw(k);
      const thing = k.mesh(material);
      thing.position.y = TOP + y;
      this.group.add(thing);
      this.layers.push({thing, share: (y / last) ** WOBBLE.bend});
      y += h;
    }
    this.x = this.middle = middle;
    this.solid = solid(middle, d, STACK.w, STACK.depth, TOP, TOP + top);
  }

  override reset(time: number): void {
    this.sway = WOBBLE.alone;
    super.reset(time);
  }

  override step(time: number, dt: number): void {
    const want = this.ridden ? WOBBLE.ridden : WOBBLE.alone;
    this.sway += (want - this.sway) * (1 - Math.exp(-dt / WOBBLE.notices));
    super.step(time, dt);
  }

  protected at(time: number): number {
    const t = (time / WOBBLE.seconds + this.phase) * Math.PI * 2;
    // Two swings that do not quite agree, or it would be a metronome.
    const swing = Math.sin(t) * 0.8 + Math.sin(t * 1.62 + 1) * 0.2;
    return this.middle + swing * this.sway;
  }

  protected override animate(): void {
    const off = this.group.position.x - this.middle;
    for (const {thing, share} of this.layers) {
      thing.position.x = off * share - off;
      thing.rotation.z = -off * share * WOBBLE.lean;
    }
  }
}

/** `dissolves` is for what a cat can go behind. */
export function makeMovers(dissolves: THREE.Material): Array<Mover> {
  return [
    new Vacuum(22.6, 4.6, 6.5),
    new Vacuum(36.6, 4.6, 5.6, 0.4),
    new Tray(52.1, 2.4, 7),
    new Duck(68.5, 2.1, 8.5, 0),
    new Duck(73.1, 2.1, 7.5, 0.5),
    new Wool(84.5, 4.2, 0, C.red, 0xf08a80),
    new Wool(87.5, 5, 0.4, C.blue, 0x8bb8ee),
    new Wool(90.5, 4.4, 0.7, C.green, 0x9ad892),
    new Train(RAILS.d, 5),
    new Bouncer(0, C.red, C.yellow),
    new Bouncer(0.5, C.blue, C.white),
    new Bouncer(0.25, C.yellow, C.purple, MORE_STAIRS),
    new Pile(STORE_ROOM.cases, CASES, 0, dissolves),
    new Pile(STORE_ROOM.trunks, TRUNKS, 0.4, dissolves),
    new Sack(STORE_ROOM.sacks[0], 4.4, 0.1, 0xb98d5b),
    new Sack(STORE_ROOM.sacks[1], 3.8, 0.55, 0x8d9a5b),
    new Sack(STORE_ROOM.sacks[2], 4.1, 0.85, 0xa87068),
    new Car(156.8, 4.5, 6.2, 0, C.red),
    new Car(162.3, 4.5, 5.2, 0.35, C.teal),
    new Bouncer(0.6, C.teal, C.yellow, HIGH_STAIRS),
    new Barbell(GYM.rolls),
    new Bottle(NURSERY.d0 + 6.1, 3.2, 0, C.pink),
    new Bottle(NURSERY.d0 + 10, 2.8, 0.4, C.teal),
    new Dangle(NURSERY.dangles[0], 0, true),
    new Dangle(NURSERY.dangles[1], 0.5, false),
    new Bouncer(0.15, C.orange, C.purple, LAST_STAIRS),
    new FlyingBook(0, C.red),
    new FlyingBook(1, C.blue),
    new FlyingBook(2, C.greenDark),
    new LooseLog(0, 1),
    new LooseLog(1 / 3, -1),
    new LooseLog(2 / 3, 1),
    new StretchBall(0, C.pink),
    new StretchBall(1, C.purple),
    new StretchBall(2, C.green),
  ];
}
