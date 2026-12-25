import * as THREE from "three";
import {BUBBLES, CAT, JACK, XYLOPHONE} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {JACK_AT, LOFT, WHALE, XYLO} from "../world/house";
import {Kit, solid, type Solid} from "../world/kit";

const BARS = [
  0xe5484d, 0xf0862b, 0xf5c731, 0x7cc653, 0x2fae7a, 0x35a7e0, 0x5a6fe0,
  0xa565d8,
];

/** A soap bubble: hardly there but for its edge, and a window in it. */
function soap(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for a bubble");
  }
  const film = g.createRadialGradient(64, 64, 20, 64, 64, 60);
  film.addColorStop(0, "rgba(255,255,255,.1)");
  film.addColorStop(0.7, "rgba(190,225,255,.3)");
  film.addColorStop(0.88, "rgba(255,170,225,.6)");
  film.addColorStop(0.95, "rgba(120,205,255,.95)");
  film.addColorStop(1, "rgba(80,150,235,.9)");
  g.fillStyle = film;
  g.beginPath();
  g.arc(64, 64, 60, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.95)";
  g.beginPath();
  g.ellipse(42, 38, 15, 9, -0.7, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(88, 90, 5, 0, Math.PI * 2);
  g.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** The toys in the nursery that do something: a xylophone to walk on, a whale
 *  that blows bubbles, and a box with somebody in it. */
export class Toys {
  readonly group = new THREE.Group();
  readonly solids: ReadonlyArray<Solid>;
  onNote: (nth: number) => void = () => {};
  /** Every bar has been played. */
  onTune: () => void = () => {};
  onPop: (at: THREE.Vector3, left: number) => void = () => {};
  /** The handle going round, before anything has come out. */
  onCrank: (nth: number) => void = () => {};
  /** Out it comes, with the cat on top of it. */
  onSpring: () => void = () => {};

  private readonly bars: THREE.InstancedMesh;
  /** From 1, just played, down to 0; and whether it has been, in this tune. */
  private readonly rung = BARS.map(() => 0);
  private readonly played = BARS.map(() => false);
  private on = -1;

  private readonly bubbles: Array<{sprite: THREE.Sprite; popped: boolean}> = [];
  private readonly at = new THREE.Vector3();

  private readonly lid = new THREE.Group();
  private readonly jack = new THREE.Group();
  private readonly spring: THREE.Mesh;
  private readonly handle = new THREE.Group();
  /** Seconds that the cat has been on the lid; and since it last went off. */
  private stood = 0;
  private sprung: number = JACK.out;
  private cranks = 0;

  private readonly grid = new THREE.Matrix4();
  private readonly tint = new THREE.Color();
  private readonly white = new THREE.Color(0xffffff);

  constructor() {
    const make = (draw: (k: Kit) => void): THREE.Mesh => {
      const k = new Kit();
      draw(k);
      return k.mesh(surface());
    };

    this.bars = new THREE.InstancedMesh(
      new THREE.BoxGeometry(XYLO.pitch - 0.07, 0.06, 1),
      new THREE.MeshStandardMaterial({roughness: 0.25}),
      BARS.length,
    );
    this.bars.receiveShadow = true;
    this.bars.frustumCulled = false;
    this.bars.setColorAt(0, this.white);
    this.group.add(this.bars);

    const map = soap();
    for (let i = 0; i < BUBBLES.many; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({map, transparent: true, depthWrite: false}),
      );
      sprite.renderOrder = 6;
      this.bubbles.push({sprite, popped: false});
      this.group.add(sprite);
    }

    const {x, d, w, high} = JACK_AT;
    this.solids = [solid(x, d, w, w, LOFT, LOFT + high)];
    const box = new THREE.Group();
    box.position.set(x, LOFT, -d);
    box.add(
      make(k => {
        k.of("paint").box(0, 0, 0, w - 0.06, w - 0.06, high - 0.1, C.purple);
        for (const [sx, sd] of [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ]) {
          const out = w / 2 - 0.02;
          k.box(
            sx * out,
            sd * out,
            0.12,
            sx ? 0.04 : w - 0.3,
            sd ? 0.04 : w - 0.3,
            high - 0.34,
            C.yellow,
            0.01,
          );
          k.ball(
            sx * (out + 0.02),
            sd * (out + 0.02),
            high / 2 - 0.05,
            sx ? 0.03 : 0.2,
            0.2,
            sd ? 0.03 : 0.2,
            C.red,
          );
        }
      }),
    );
    this.lid.position.set(0, high - 0.1, w / -2);
    this.lid.add(
      make(k => k.of("paint").box(0, w / -2, 0, w, w, 0.1, C.teal, 0.04)),
    );
    this.handle.position.set(w / 2 + 0.04, 0.5, 0);
    this.handle.add(
      make(k => {
        k.of("metal").box(0.06, 0, -0.03, 0.14, 0.06, 0.06, C.grey);
        k.box(0.13, 0, -0.03, 0.05, 0.07, 0.3, C.grey, 0.02);
        k.of("gloss").ball(0.2, 0, 0.25, 0.09, 0.08, 0.08, C.red);
      }),
    );
    // A mouse, naturally.
    this.jack.add(
      make(k => {
        k.of("cloth").ball(0, 0, 0.28, 0.3, 0.3, 0.29, 0xb9bec9);
        k.ball(0, -0.26, 0.22, 0.16, 0.12, 0.16, 0xd9dce4);
        k.cylinder(0, 0, -0.02, 0.3, 0.1, C.red, 0.2);
        for (const side of [-1, 1]) {
          k.ball(side * 0.27, 0.04, 0.55, 0.17, 0.17, 0.05, 0xb9bec9);
          k.ball(side * 0.27, 0, 0.55, 0.11, 0.11, 0.045, C.pink);
          k.of("gloss").ball(
            side * 0.11,
            -0.27,
            0.36,
            0.05,
            0.065,
            0.04,
            C.ink,
          );
          k.of("cloth");
        }
        k.of("gloss").ball(0, -0.42, 0.26, 0.055, 0.045, 0.04, C.pink);
      }),
    );
    // One unit tall, to be stretched.
    const coil = Array.from({length: 73}, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * 0.2, i / 72, Math.sin(a) * 0.2);
    });
    this.spring = make(k =>
      k
        .of("metal")
        .add(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(coil),
            110,
            0.03,
            6,
          ),
          C.grey,
        ),
    );
    this.spring.position.y = 0.1;
    box.add(this.lid, this.handle, this.jack, this.spring);
    this.group.add(box);
    this.reset();
  }

  reset(): void {
    this.rung.fill(0);
    this.played.fill(false);
    this.on = -1;
    this.bubbles.forEach(b => {
      b.popped = false;
    });
    this.stood = this.cranks = 0;
    this.sprung = JACK.out;
  }

  update(dt: number, time: number, cat: THREE.Vector3, down: boolean): void {
    for (let i = 0; i < BARS.length; i++) {
      this.rung[i] = Math.max(0, this.rung[i] - dt / XYLOPHONE.rings);
    }
    this.sprung = Math.min(JACK.out, this.sprung + dt);
    this.play(cat, down);
    this.pop(time, cat);
    this.wind(dt, cat, down);
  }

  private play(cat: THREE.Vector3, down: boolean): void {
    const off = cat.x - XYLO.x;
    const bar = Math.floor(off / XYLO.pitch + BARS.length / 2);
    const over =
      down &&
      cat.y < LOFT + 0.1 &&
      Math.abs(-cat.z - XYLO.d) < XYLO.long / 2 + 0.2 &&
      bar >= 0 &&
      bar < BARS.length;
    if (!over) {
      this.on = -1;
      return;
    }
    if (bar === this.on) {
      return;
    }
    this.on = bar;
    this.rung[bar] = 1;
    this.played[bar] = true;
    this.onNote(bar);
    if (this.played.every(Boolean)) {
      this.played.fill(false);
      this.onTune();
    }
  }

  /** Where a bubble has floated to. */
  private float(i: number, time: number): THREE.Vector3 {
    const {x0, x1, d0, d1, low, high} = WHALE.fills;
    // Spread out evenly: steps that never line up with one another.
    const [u, v] = [(i * 0.755 + 0.1) % 1, (i * 0.57 + 0.3) % 1];
    const t = time * BUBBLES.drift;
    return this.at.set(
      x0 + (x1 - x0) * u + Math.sin(t + i * 2.1) * 0.55,
      LOFT + low + (high - low) * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 1.7)),
      -(d0 + (d1 - d0) * v) + Math.cos(t * 0.9 + i) * 0.45,
    );
  }

  private pop(time: number, cat: THREE.Vector3): void {
    this.bubbles.forEach((b, i) => {
      if (b.popped) {
        return;
      }
      const at = this.float(i, time);
      const up = cat.y + CAT.height / 2 - at.y;
      if (Math.hypot(at.x - cat.x, up, at.z - cat.z) < BUBBLES.reach) {
        b.popped = true;
        this.onPop(at, this.bubbles.filter(other => !other.popped).length);
      }
    });
  }

  private wind(dt: number, cat: THREE.Vector3, down: boolean): void {
    const {x, d, w, high} = JACK_AT;
    const aboard =
      down &&
      Math.abs(cat.y - LOFT - high) < 0.06 &&
      Math.abs(cat.x - x) < w / 2 + CAT.half &&
      Math.abs(-cat.z - d) < w / 2 + CAT.half;
    if (!aboard || this.sprung < JACK.out) {
      this.stood = this.cranks = 0;
      return;
    }
    this.stood += dt;
    const turns = Math.floor((this.stood / JACK.waits) * JACK.cranks);
    if (this.stood >= JACK.waits) {
      this.stood = this.cranks = 0;
      this.sprung = 0;
      this.onSpring();
    } else if (turns >= this.cranks) {
      this.onCrank(this.cranks++);
    }
  }

  render(time: number): void {
    if (!this.group.visible) {
      return;
    }
    BARS.forEach((colour, i) => {
      const long = XYLO.long * (1 - i * 0.055);
      const dip = Math.sin(this.rung[i] * Math.PI) * 0.03;
      this.grid.makeScale(1, 1, long);
      this.grid.setPosition(
        XYLO.x + (i - (BARS.length - 1) / 2) * XYLO.pitch,
        LOFT + 0.13 - dip,
        -XYLO.d,
      );
      this.bars.setMatrixAt(i, this.grid);
      // Paler once it has been played, so that it can be seen which have not.
      const pale = Math.max(this.played[i] ? 0.55 : 0, this.rung[i] * 0.85);
      this.tint.setHex(colour).lerp(this.white, pale);
      this.bars.setColorAt(i, this.tint);
    });
    this.bars.instanceMatrix.needsUpdate = true;
    this.bars.instanceColor!.needsUpdate = true;

    this.bubbles.forEach(({sprite, popped}, i) => {
      sprite.visible = !popped;
      sprite.position.copy(this.float(i, time));
      const wobble = Math.sin(time * 3 + i) * 0.04;
      const size = 0.72 + (i % 3) * 0.13;
      sprite.scale.set(size * (1 + wobble), size * (1 - wobble), 1);
    });

    const {high} = JACK_AT;
    const t = this.sprung / JACK.out;
    // Out at once, bobbing for a while, and folded away again.
    const out =
      t < 1
        ? Math.min(1, t * 14) *
          (1 + 0.22 * Math.sin(this.sprung * 17) * (1 - t)) *
          Math.min(1, (1 - t) * 4)
        : 0;
    this.jack.visible = this.spring.visible = out > 0;
    const up = 0.1 + out * JACK.tall;
    this.spring.scale.set(1, Math.max(0.01, up), 1);
    this.jack.position.y = 0.1 + up;
    this.jack.rotation.z = Math.sin(this.sprung * 11) * 0.16 * (1 - t);
    const shiver = this.stood > 0 ? Math.sin(time * 40) * 0.02 : 0;
    this.lid.position.y = high - 0.1 + Math.abs(shiver);
    this.lid.rotation.x = -2 * Math.min(1, out * 1.6);
    this.handle.rotation.x = (this.stood / JACK.waits) * Math.PI * 4;
  }
}
