import * as THREE from "three";
import {CAT, OVER_BED, NOISE} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {
  BIG_BED,
  CREAKS,
  type Patch,
  QUIET_ROOM,
  RUGS,
  SQUEAKERS,
  TOP,
} from "../world/house";
import {Kit} from "../world/kit";

const SKIN = 0xd9a47c;
const BLUSH = 0xe08f78;
const HAIR = 0x5a3823;
const PYJAMAS = 0x8fc4e8;

/** How far back it leans, lying on its pillows and sitting up to look. */
const ASLEEP = -1.2;
const AWAKE = -0.28;
/** How many Zs there are at a time. */
const ZEDS = 3;

const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

const within = (p: Patch, x: number, d: number, by = 0): boolean =>
  Math.abs(x - p.x) < p.w / 2 + by && Math.abs(d - p.d) < p.long / 2 + by;

/** One Z, for anybody asleep. */
export function zed(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for a Z");
  }
  g.font = "900 104px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 16;
  g.strokeStyle = "#39407f";
  g.strokeText("Z", 64, 68);
  g.fillStyle = "#fff";
  g.fillText("Z", 64, 68);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** What it needs to know about the cat. */
interface Paws {
  velocity: THREE.Vector3;
  grounded: boolean;
}

/** Somebody asleep, and everything in their room that might wake them. */
export class Sleeper {
  readonly group = new THREE.Group();
  /** From 0 to 1, where 1 is too much. */
  noise = 0;
  /** The cat is in the room. */
  listening = false;
  onSnore: (inwards: boolean, loud: number) => void = () => {};
  onCreak: () => void = () => {};
  onSqueak: () => void = () => {};
  onStir: () => void = () => {};

  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly quilt: THREE.Mesh;
  private readonly shut: THREE.Mesh;
  private readonly open: THREE.Mesh;
  private readonly mouth: THREE.Mesh;
  private readonly zeds: Array<THREE.Sprite> = [];
  private readonly toys: Array<{mesh: THREE.Mesh; trodden: boolean}> = [];
  private awake = false;
  private stirring = false;
  private onBoard = false;
  /** What `overBed` last said. */
  private over = 0;
  /** Part way through a breath, in seconds. */
  private breath = 0;
  private lean = ASLEEP;
  /** Which way to look to see the cat, round from straight ahead. */
  private toCat = 0;
  /** Where its face is once it is sitting up. */
  readonly face = new THREE.Vector3();

  constructor() {
    const {x, d, long, top} = BIG_BED;
    const hip = d - long / 2 + 5.2;
    this.group.position.set(x, TOP + top, -hip);
    this.face.set(x, TOP + top + 3.2, -hip - 1);
    const make = (draw: (k: Kit) => void): THREE.Mesh => {
      const k = new Kit();
      draw(k);
      return k.mesh(surface());
    };

    // Under the quilt: two legs, and feet that stick up at the end.
    this.group.add(
      make(k => {
        k.of("cloth");
        for (const side of [-1, 1]) {
          k.ball(side * 0.42, -1.9, 0, 0.5, 0.62, 2.3, 0x4a56a6);
          k.ball(side * 0.46, -3.85, 0.15, 0.34, 0.72, 0.36, 0x4a56a6);
        }
      }),
    );
    this.quilt = make(k => {
      k.of("cloth").ball(0, 0.35, 0, 1.2, 1.02, 1.75, 0x4a56a6);
      k.ball(0, 1.55, 0.12, 1.16, 0.86, 0.6, 0xdfe6fb);
    });
    this.group.add(this.quilt);

    // From the hip up, drawn as if it were sitting.
    this.body.position.set(0, 0.2, -0.2);
    this.body.add(
      make(k => {
        k.of("cloth").ball(0, 0, 1.3, 0.86, 1.35, 0.5, PYJAMAS);
        for (const side of [-1, 1]) {
          k.ball(side * 0.86, 0, 1.75, 0.3, 0.72, 0.32, PYJAMAS);
          k.ball(side * 0.8, -0.38, 1.12, 0.27, 0.3, 0.5, PYJAMAS);
          k.of("paint").ball(side * 0.6, -0.8, 1.05, 0.23, 0.2, 0.27, SKIN);
          k.of("cloth").ball(
            side * 0.26,
            -0.36,
            2.28,
            0.26,
            0.12,
            0.2,
            C.white,
          );
        }
        for (let i = 0; i < 3; i++) {
          const y = 1.3 + i * 0.36;
          k.of("gloss").ball(0, -0.5, y, 0.06, 0.06, 0.05, C.white);
        }
        k.of("paint").cylinder(0, 0, 2.3, 0.3, 0.5, SKIN);
      }),
    );
    this.head.position.y = 3.3;
    this.body.add(this.head);
    this.group.add(this.body);
    this.head.add(
      make(k => {
        k.ball(0, 0, 0, 0.8, 0.84, 0.76, SKIN);
        for (const side of [-1, 1]) {
          k.ball(side * 0.8, 0, -0.04, 0.12, 0.2, 0.16, SKIN);
          k.ball(side * 0.46, -0.6, -0.2, 0.17, 0.11, 0.08, BLUSH);
        }
        k.ball(0, -0.78, -0.06, 0.13, 0.12, 0.13, BLUSH);
        // Hair, sticking out from under a nightcap.
        k.of("wool").ball(0, 0.16, 0.14, 0.87, 0.82, 0.76, HAIR);
        for (let i = 0; i < 7; i++) {
          const at = -0.6 + i * 0.2;
          const up = 0.5 - Math.abs(at) * 0.25;
          k.ball(at, -0.56 + Math.abs(at) * 0.35, up, 0.14, 0.15, 0.1, HAIR);
        }
        const bands = 7;
        for (let i = 0; i < bands; i++) {
          const t = i / bands;
          const r = 0.84 * (1 - t) + 0.1;
          k.of("cloth").ball(
            t * t * 1.25,
            0.08,
            0.6 + t * 1.05 - t * t * 0.75,
            r,
            0.24,
            r * 0.95,
            i % 2 ? C.white : C.red,
          );
        }
        k.of("wool").ball(1.42, 0.05, 0.78, 0.24, 0.24, 0.24, C.white);
      }),
    );
    this.shut = make(k => {
      for (const side of [-1, 1]) {
        const lid = new THREE.TorusGeometry(0.15, 0.03, 6, 14, Math.PI);
        lid.rotateZ(Math.PI);
        lid.translate(side * 0.3, 0.08, 0.73);
        k.add(lid, C.ink);
      }
    });
    this.open = make(k => {
      for (const side of [-1, 1]) {
        k.of("gloss").ball(side * 0.3, -0.66, 0.08, 0.2, 0.23, 0.13, C.white);
        k.ball(side * 0.3, -0.77, 0.06, 0.09, 0.11, 0.05, C.ink);
        const brow = new THREE.TorusGeometry(0.17, 0.035, 6, 12, Math.PI);
        brow.translate(side * 0.3, 0.34, 0.74);
        k.of("wool").add(brow, HAIR);
      }
    });
    this.mouth = make(k =>
      k.of("paint").ball(0, 0, 0, 0.13, 0.11, 0.06, 0x7a2f2c),
    );
    this.mouth.position.set(0, -0.36, 0.68);
    this.head.add(this.shut, this.open, this.mouth);

    const map = zed();
    for (let i = 0; i < ZEDS; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({map, transparent: true, depthWrite: false}),
      );
      this.zeds.push(sprite);
      this.group.add(sprite);
    }

    for (const [i, at] of SQUEAKERS.entries()) {
      const colour = [C.yellow, C.red, C.green][i];
      const mesh = make(k => {
        // A rubber mouse.
        k.of("gloss").ball(0, 0, 0.24, 0.32, 0.25, 0.42, colour);
        k.ball(0, -0.4, 0.26, 0.17, 0.16, 0.2, colour);
        k.ball(0, -0.6, 0.27, 0.06, 0.06, 0.06, C.ink);
        for (const side of [-1, 1]) {
          k.ball(side * 0.2, -0.28, 0.48, 0.15, 0.15, 0.05, C.pink);
          k.ball(side * 0.09, -0.55, 0.34, 0.035, 0.04, 0.03, C.ink);
        }
      });
      // The group is up on the bed; these are down on the floor.
      mesh.position.set(at.x - x, -top, hip - at.d);
      mesh.rotation.y = i * 1.9 + 0.5;
      this.toys.push({mesh, trodden: false});
      this.group.add(mesh);
    }
    this.reset();
  }

  reset(): void {
    this.noise = 0;
    this.awake = this.stirring = this.onBoard = this.listening = false;
    this.breath = 0;
    this.toys.forEach(t => {
      t.trodden = false;
    });
  }

  wake(cat: THREE.Vector3): void {
    this.awake = true;
    const way = Math.atan2(cat.x - this.face.x, cat.z - this.face.z);
    // As far as a neck goes.
    this.toCat = Math.max(-1.25, Math.min(1.25, way));
  }

  /** How dark it is, from here. */
  dusk(d: number): number {
    const {d0, d1} = QUIET_ROOM;
    const into = Math.min((d - d0 + 2) / 3, (d1 + 1 - d) / 2);
    return Math.max(0, Math.min(1, into)) * NOISE.night;
  }

  /** Listens to the cat for a step. True when that was one noise too many. */
  hears(
    dt: number,
    at: THREE.Vector3,
    {velocity, grounded}: Paws,
    landed: boolean,
  ): boolean {
    const d = -at.z;
    this.listening = d > QUIET_ROOM.d0 + 0.3 && d < QUIET_ROOM.d1;
    if (!this.listening) {
      this.noise = 0;
      return false;
    }
    const {x, w, long, top} = BIG_BED;
    const up = at.y - TOP;
    const onBed = up > top - 0.1 && within({x, d: BIG_BED.d, w, long}, at.x, d);
    const onFloor = grounded && up < 0.1;
    const soft = onBed || (onFloor && RUGS.some(r => within(r, at.x, d)));
    const share = soft ? NOISE.soft : 1;
    const speed = Math.hypot(velocity.x, velocity.z);

    let more = 0;
    if (grounded) {
      const over = Math.max(0, speed - NOISE.tiptoe);
      more += (over / (CAT.speed - NOISE.tiptoe)) * NOISE.running * share * dt;
    }
    if (landed) {
      more += NOISE.landing * share;
    }
    const board =
      onFloor && CREAKS.some(c => within(c, at.x, d, CAT.half * 0.4));
    if (board && !this.onBoard) {
      more += NOISE.creak;
      this.onCreak();
    }
    // Still on one, and still on the move.
    if (board && speed > 0.4) {
      more += NOISE.creaking * dt;
    }
    this.onBoard = board;
    SQUEAKERS.forEach((s, i) => {
      const toy = this.toys[i];
      const off = Math.hypot(at.x - s.x, d - s.d);
      if (off < 0.62 && up < 0.5 && !toy.trodden) {
        toy.trodden = true;
        more += NOISE.squeak;
        this.onSqueak();
      } else if (off > 1) {
        toy.trodden = false;
      }
    });
    if (onBed && grounded && up > top + 0.5) {
      more += NOISE.onTop * dt;
    }

    this.noise = Math.max(
      0,
      this.noise + more - (more > 0 ? 0 : NOISE.fades * dt),
    );
    const stirs = this.noise > NOISE.stirs;
    if (stirs && !this.stirring) {
      this.onStir();
    }
    this.stirring = stirs || (this.stirring && this.noise > NOISE.stirs * 0.6);
    return this.noise >= 1;
  }

  update(dt: number, catD: number): void {
    const near = catD > QUIET_ROOM.d0 - 9 && catD < QUIET_ROOM.d1 + 3;
    if (this.awake || this.stirring) {
      // Holds its breath; and then starts again with a breath in.
      this.breath = 0;
      return;
    }
    const was = this.breath;
    this.breath = (was + dt) % NOISE.breath;
    if (!near) {
      return;
    }
    const loud = this.listening ? 1 : 0.45;
    if (was === 0) {
      this.onSnore(true, loud);
    } else if (was < NOISE.breath / 2 && this.breath >= NOISE.breath / 2) {
      this.onSnore(false, loud);
    } else if (this.breath < was) {
      this.onSnore(true, loud);
    }
  }

  /**
   * From 0 to 1, how much the camera has to go up and over: a cat behind the
   * head of the bed has a face as big as itself between it and us.
   */
  overBed(cat: THREE.Vector3): number {
    const past = -cat.z - (BIG_BED.d + BIG_BED.long / 2);
    const beside = Math.abs(cat.x - BIG_BED.x) - BIG_BED.w / 2;
    this.over = 0;
    if (this.awake || past < 0) {
      return 0;
    }
    const {near, far, side} = OVER_BED;
    const part = (x: number): number => Math.max(0, Math.min(1, x));
    this.over = part((far - past) / (far - near)) * part(1 - beside / side);
    return this.over;
  }

  render(dt: number, time: number): void {
    if (!this.group.visible) {
      return;
    }
    const {awake, stirring} = this;
    this.lean += ((awake ? AWAKE : ASLEEP) - this.lean) * ease(9, dt);
    this.body.rotation.x = this.lean;
    const air =
      0.5 - 0.5 * Math.cos((this.breath / NOISE.breath) * Math.PI * 2);
    this.quilt.scale.y = 1 + air * 0.09;
    // Its chin on its chest, so its face is seen; and it tosses and turns.
    const roll = stirring && !awake ? Math.sin(time * 5) * 0.28 : 0.1;
    this.head.rotation.z += (roll - this.head.rotation.z) * ease(6, dt);
    this.head.rotation.x +=
      ((awake ? 0.3 : 0.42) - this.head.rotation.x) * ease(8, dt);
    const turn = awake ? this.toCat : 0;
    this.head.rotation.y += (turn - this.head.rotation.y) * ease(7, dt);
    this.open.visible = awake;
    this.shut.visible = !awake;
    this.mouth.scale.setScalar(awake ? 1.25 : 0.45 + air * 0.75);

    this.zeds.forEach((z, i) => {
      const t = (time / 3.6 + i / ZEDS) % 1;
      z.visible = !awake && !stirring;
      z.position.set(0.9 + t * 1.5 + Math.sin(t * 9) * 0.16, 2.2 + t * 2.6, -3);
      z.scale.setScalar(0.4 + t * 0.75);
      // They go up right past a camera that is looking down from over the bed.
      z.material.opacity = Math.min(1, t * 5, (1 - t) * 3) * (1 - this.over);
    });
    this.toys.forEach(({mesh, trodden}) => {
      const flat = trodden ? 0.45 : 1;
      mesh.scale.y += (flat - mesh.scale.y) * ease(16, dt);
    });
  }
}
