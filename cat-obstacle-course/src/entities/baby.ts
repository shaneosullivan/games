import * as THREE from "three";
import {BABY} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {softSpot} from "../render/spot";
import {LOFT, PLAY_MAT} from "../world/house";
import {zed} from "./sleeper";
import {Kit} from "../world/kit";
import {hairShape, headShape, onFace, turned, wisp} from "./babyShape";

const SKIN = 0xf0c19c;
const EAR = 0xe3a283;
const NOSE = 0xecb08e;
const BLUSH = 0xf0a392;
const HAIR = 0x8a5630;
const SUIT = 0x8fd0c4;

/** How high its middle is, sitting and on all fours; and its hips. */
const SITS = 0.3;
const CRAWLS = 0.62;
const HIPS = {sits: 0.2, crawls: 0.52};

/** Hair that sticks up, where from and where to, and how thick. */
const WISPS: ReadonlyArray<
  readonly [ReadonlyArray<readonly [number, number, number]>, number]
> = [
  [
    [
      [0, 0.58, 0.1],
      [0.02, 0.76, 0.1],
      [0.13, 0.84, 0.14],
      [0.2, 0.77, 0.2],
      [0.13, 0.72, 0.22],
    ],
    0.045,
  ],
  [
    [
      [-0.05, 0.58, 0.08],
      [-0.1, 0.72, 0.06],
      [-0.2, 0.75, 0.06],
    ],
    0.035,
  ],
  [
    [
      [0.02, 0.55, 0.28],
      [-0.05, 0.53, 0.42],
      [-0.12, 0.42, 0.5],
      [-0.07, 0.36, 0.545],
    ],
    0.04,
  ],
];

type Mood = "sitting" | "after" | "cuddling" | "happy" | "asleep";

function heart(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("no 2d context for a heart");
  }
  g.fillStyle = "#ef4f6b";
  g.strokeStyle = "#fff";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(32, 56);
  g.bezierCurveTo(-8, 28, 12, 2, 32, 20);
  g.bezierCurveTo(52, 2, 72, 28, 32, 56);
  g.fill();
  g.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/**
 * A baby who loves kitties. It crawls after the cat, slower than the cat can
 * run, and never off its mat; and if it gets there, it gives it a cuddle.
 *
 * Drawn facing down its own +z, which is backwards for a `Kit`: hence all the
 * minus signs.
 */
export class Baby {
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3();
  onGiggle: () => void = () => {};

  private readonly prev = new THREE.Vector3();
  private heading = 0;
  private mood: Mood = "sitting";
  /** Seconds in that mood. */
  private since = 0;
  /** How far it has crawled, for its arms and legs. */
  private gone = 0;
  /** From 0, sitting up, to 1, on all fours. */
  private down = 0;
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly arms: Array<THREE.Group> = [];
  private readonly legs: Array<THREE.Group> = [];
  private readonly shins: Array<THREE.Group> = [];
  private readonly hearts: Array<THREE.Sprite> = [];
  private readonly zeds: Array<THREE.Sprite> = [];
  /** Its eyes and mouth, open and shut. */
  private readonly awake: THREE.Mesh;
  private readonly shut: THREE.Mesh;

  constructor() {
    const make = (draw: (k: Kit) => void): THREE.Mesh => {
      const k = new Kit();
      draw(k);
      return k.mesh(surface());
    };
    this.body.position.y = SITS;
    this.body.add(
      make(k => {
        // All in one: a round tummy, and a nappy under it at the back.
        k.of("paint").add(
          turned(
            [
              [-0.3, 0],
              [-0.27, 0.3],
              [-0.08, 0.5],
              [0.18, 0.53],
              [0.5, 0.45],
              [0.8, 0.35],
              [0.98, 0.24],
              [1.04, 0],
            ],
            0.9,
          ),
          SUIT,
        );
        k.ball(0, 0.16, -0.02, 0.47, 0.35, 0.42, SUIT);
        const collar = new THREE.TorusGeometry(0.27, 0.055, 10, 32);
        collar.rotateX(Math.PI / 2);
        collar.translate(0, 0.95, 0);
        k.add(collar, C.white);
        // A bib, with a fish on it: somebody in this house likes cats.
        const bib = new THREE.SphereGeometry(1, 28, 18);
        bib.scale(0.25, 0.27, 0.06);
        bib.rotateX(-0.28);
        bib.translate(0, 0.66, 0.37);
        k.add(bib, C.white);
        const fish = new THREE.SphereGeometry(1, 16, 10);
        fish.scale(0.12, 0.075, 0.03);
        fish.rotateX(-0.28);
        fish.translate(-0.02, 0.66, 0.428);
        k.add(fish, C.teal);
        const tail = new THREE.ConeGeometry(0.075, 0.1, 12);
        tail.rotateZ(Math.PI / 2);
        tail.scale(1, 1, 0.3);
        tail.rotateX(-0.28);
        tail.translate(0.13, 0.66, 0.425);
        k.add(tail, C.teal);
      }),
    );
    this.head.position.set(0, 1.47, 0.05);
    const face = new Kit();
    this.head.add(
      make(k => {
        k.of("paint").add(headShape(), SKIN);
        for (const side of [-1, 1]) {
          k.ball(side * 0.6, 0.02, -0.05, 0.085, 0.15, 0.11, SKIN);
          k.ball(side * 0.645, -0.01, -0.05, 0.045, 0.085, 0.06, EAR);
          const flat = (
            [x, y]: readonly [number, number],
            [w, h, out]: readonly [number, number, number],
            colour: number,
            on = face,
          ): void => {
            const at = onFace(side * x, y);
            const geo = new THREE.SphereGeometry(1, 24, 16);
            geo.scale(w, h, out);
            // Lying against its face, whichever way that slopes.
            geo.rotateX(-Math.asin(y) * 0.8);
            geo.rotateY(side * Math.asin(x) * 0.9);
            geo.translate(at.x, at.y, at.z);
            on.add(geo, colour);
          };
          flat([0.6, -0.27], [0.12, 0.08, 0.02], BLUSH, k);
          face.of("gloss");
          flat([0.37, -0.02], [0.125, 0.15, 0.045], 0xfffdf8);
          flat([0.36, -0.03], [0.106, 0.133, 0.06], 0x5d3a22);
          flat([0.355, -0.035], [0.066, 0.086, 0.072], 0x1c120c);
          // The light in them, which is on the same side of both.
          for (const [x, y, r] of [
            [0.045, 0.05, 0.032],
            [-0.03, -0.05, 0.016],
          ]) {
            const at = onFace(side * 0.355, -0.035);
            face.ball(
              at.x + x,
              -(at.z + 0.062),
              at.y + y,
              r,
              r,
              0.014,
              C.white,
            );
          }
          face.of("paint");
          const lash = new THREE.TorusGeometry(0.128, 0.017, 8, 22, 2.3);
          lash.rotateZ(0.42);
          lash.scale(1, 1.16, 1);
          lash.rotateY(side * 0.34);
          const eye = onFace(side * 0.37, -0.02);
          lash.translate(eye.x, eye.y + 0.008, eye.z + 0.03);
          face.add(lash, 0x4a2c1a);
          const brow = wisp(
            [
              [-side * 0.09, 0, 0],
              [0, 0.035, 0.012],
              [side * 0.1, 0.012, -0.03],
            ],
            0.021,
          );
          const over = onFace(side * 0.38, 0.33);
          brow.translate(over.x, over.y, over.z + 0.008);
          k.add(brow, HAIR);
        }
        const nose = onFace(0, -0.17);
        k.ball(0, -nose.z, nose.y, 0.06, 0.046, 0.05, NOSE);
        // Laughing: with a tongue in it, and both of its teeth.
        const lips = new THREE.Shape();
        lips.moveTo(-0.14, 0.03);
        lips.quadraticCurveTo(0, -0.035, 0.14, 0.03);
        lips.bezierCurveTo(0.13, -0.17, -0.13, -0.17, -0.14, 0.03);
        const mouth = onFace(0, -0.43);
        const put = (geo: THREE.BufferGeometry, z: number): void => {
          geo.rotateX(0.38);
          geo.translate(0, mouth.y + 0.02, mouth.z + z);
        };
        const open = new THREE.ExtrudeGeometry(lips, {
          depth: 0.05,
          bevelEnabled: false,
          curveSegments: 16,
        });
        put(open, -0.035);
        face.add(open, 0x8a2f35);
        const tongue = new THREE.SphereGeometry(1, 18, 12);
        tongue.scale(0.065, 0.034, 0.02);
        tongue.translate(0, -0.072, 0.045);
        put(tongue, -0.035);
        face.add(tongue, 0xe8737f);
        for (const side of [-1, 1]) {
          const tooth = new THREE.SphereGeometry(1, 10, 8);
          tooth.scale(0.022, 0.026, 0.014);
          tooth.translate(side * 0.022, -0.014, 0.05);
          put(tooth, -0.035);
          face.add(tooth, 0xffffff);
        }
        k.add(hairShape(), HAIR);
        // The bits that will not lie down.
        for (const [points, thick] of WISPS) {
          k.add(wisp(points, thick), HAIR);
        }
      }),
    );
    this.awake = face.mesh(surface());
    this.shut = make(k => {
      for (const side of [-1, 1]) {
        const lid = new THREE.TorusGeometry(0.115, 0.018, 8, 20, 2.4);
        lid.rotateZ(Math.PI + 0.37);
        lid.scale(1, 0.75, 1);
        lid.rotateY(side * 0.36);
        const eye = onFace(side * 0.37, -0.02);
        lid.translate(eye.x, eye.y + 0.05, eye.z + 0.012);
        k.of("paint").add(lid, 0x4a2c1a);
      }
      const mouth = onFace(0, -0.43);
      k.ball(0, -mouth.z, mouth.y, 0.055, 0.045, 0.025, 0xb85c5c);
    });
    this.head.add(this.awake, this.shut);
    this.body.add(this.head);
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.34, 0.8, 0.02);
      arm.add(
        make(k => {
          k.of("paint").add(
            turned([
              [-0.52, 0],
              [-0.5, 0.115],
              [-0.3, 0.155],
              [-0.08, 0.165],
              [0.06, 0.11],
              [0.09, 0],
            ]),
            SUIT,
          );
          const cuff = new THREE.TorusGeometry(0.108, 0.034, 8, 24);
          cuff.rotateX(Math.PI / 2);
          cuff.translate(0, -0.5, 0);
          k.add(cuff, C.white);
          k.add(
            turned([
              [-0.68, 0],
              [-0.66, 0.085],
              [-0.57, 0.1],
              [-0.45, 0.09],
              [-0.42, 0],
            ]),
            SKIN,
          );
          // Four fingers, together, and a thumb on the inside.
          for (let i = 0; i < 4; i++) {
            const z = (i - 1.5) * 0.047;
            k.ball(0, -z, -0.705 + Math.abs(z) * 0.3, 0.036, 0.062, 0.03, SKIN);
          }
          k.ball(-side * 0.085, -0.04, -0.6, 0.036, 0.055, 0.036, SKIN);
        }),
      );
      this.arms.push(arm);
      this.body.add(arm);

      // In two parts, for it kneels.
      const leg = new THREE.Group();
      leg.position.x = side * 0.25;
      leg.add(
        make(k =>
          k.of("paint").add(
            turned([
              [-0.52, 0],
              [-0.5, 0.12],
              [-0.36, 0.17],
              [-0.1, 0.22],
              [0.08, 0.17],
              [0.14, 0],
            ]),
            SUIT,
          ),
        ),
      );
      const shin = new THREE.Group();
      shin.position.y = -0.38;
      shin.add(
        make(k => {
          k.of("paint").add(
            turned([
              [-0.38, 0],
              [-0.36, 0.115],
              [-0.2, 0.145],
              [0, 0.155],
              [0.11, 0.1],
              [0.14, 0],
            ]),
            SUIT,
          );
          const cuff = new THREE.TorusGeometry(0.112, 0.034, 8, 24);
          cuff.rotateX(Math.PI / 2);
          cuff.translate(0, -0.36, 0);
          k.add(cuff, C.white);
          k.ball(0, -0.06, -0.45, 0.105, 0.09, 0.17, SKIN);
          for (let i = 0; i < 5; i++) {
            const x = (i - 2) * 0.043 * side;
            const r = i ? 0.028 : 0.042;
            k.ball(-x, -0.2 + i * 0.012, -0.445, r, r, r, SKIN);
          }
        }),
      );
      leg.add(shin);
      this.legs.push(leg);
      this.shins.push(shin);
      this.group.add(leg);
    }
    this.group.add(this.body);
    const spot = softSpot(2.6, 2.6);
    spot.position.y = 0.07;
    this.group.add(spot);
    const map = heart();
    for (let i = 0; i < 4; i++) {
      const one = new THREE.Sprite(
        new THREE.SpriteMaterial({map, transparent: true, depthWrite: false}),
      );
      one.renderOrder = 7;
      one.visible = false;
      this.hearts.push(one);
      this.group.add(one);
    }
    const z = zed();
    for (let i = 0; i < 3; i++) {
      const one = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: z,
          transparent: true,
          depthWrite: false,
        }),
      );
      one.renderOrder = 7;
      this.zeds.push(one);
      this.group.add(one);
    }
    this.reset();
  }

  reset(): void {
    this.position.set(BABY.from.x, LOFT, -(PLAY_MAT.d0 + BABY.from.along));
    this.prev.copy(this.position);
    // Looking at the door the cat will come in by.
    this.heading = 0;
    this.feel("sitting");
  }

  private feel(mood: Mood): void {
    this.mood = mood;
    this.since = 0;
  }

  /** It is in reach, and the baby has not just had a go. */
  hasCaught(at: THREE.Vector3): boolean {
    return (
      this.mood === "after" &&
      at.y < LOFT + BABY.tall &&
      Math.hypot(at.x - this.position.x, at.z - this.position.z) < BABY.reach
    );
  }

  cuddle(): void {
    this.feel("cuddling");
    this.onGiggle();
  }

  /** It has let go, and is very pleased with itself. */
  letGo(): void {
    this.feel("happy");
    this.onGiggle();
  }

  /** Out like a light. */
  nap(): void {
    this.feel("asleep");
  }

  /** In its arms, and which way that faces. */
  lap(into: THREE.Vector3): number {
    into.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    into.multiplyScalar(BABY.lap).add(this.position);
    return this.heading;
  }

  update(dt: number, cat: THREE.Vector3): void {
    this.prev.copy(this.position);
    this.since += dt;
    const p = this.position;
    const {d0, d1, half} = PLAY_MAT;
    const d = -cat.z;
    const about =
      d > d0 - BABY.notices && d < d1 + 0.5 && cat.y < LOFT + BABY.tall;
    if (
      (this.mood === "happy" && this.since > BABY.happy) ||
      (this.mood === "asleep" && this.since > BABY.naps)
    ) {
      this.feel("sitting");
    } else if (this.mood === "sitting" && about && this.since > BABY.thinks) {
      this.feel("after");
      this.onGiggle();
    } else if (this.mood === "after" && !about) {
      this.feel("sitting");
    }
    if (this.mood !== "after") {
      return;
    }
    // As near as it can get, for it does not leave the mat.
    const x = Math.max(-half, Math.min(half, cat.x)) - p.x;
    const z = -Math.max(d0, Math.min(d1, d)) - p.z;
    const far = Math.hypot(x, z);
    if (far > 0.05) {
      const want = Math.atan2(x, z);
      const off = Math.atan2(
        Math.sin(want - this.heading),
        Math.cos(want - this.heading),
      );
      this.heading += off * (1 - Math.exp(-BABY.turns * dt));
      // Turning round takes it a moment, which is how to get past it.
      const go = BABY.speed * Math.max(0, Math.cos(off)) * dt;
      const step = Math.min(far, go);
      p.x += Math.sin(this.heading) * step;
      p.z += Math.cos(this.heading) * step;
      p.x = Math.max(-half, Math.min(half, p.x));
      p.z = -Math.max(d0, Math.min(d1, -p.z));
      this.gone += step;
    }
  }

  render(alpha: number, dt: number, time: number): void {
    if (!this.group.visible) {
      return;
    }
    this.group.position.lerpVectors(this.prev, this.position, alpha);
    this.group.rotation.y = this.heading;
    const crawling = this.mood === "after";
    this.down += ((crawling ? 1 : 0) - this.down) * (1 - Math.exp(-9 * dt));
    const {down} = this;
    const stride = this.gone * BABY.stride;
    const lean = down * 1.2;
    const rock = Math.sin(stride) * 0.09 * down;
    const pleased = this.mood === "happy" ? Math.abs(Math.sin(time * 9)) : 0;
    const hug = this.mood === "cuddling";
    this.body.rotation.set(lean, 0, rock);
    this.body.position.y = SITS + down * (CRAWLS - SITS) + pleased * 0.05;
    // Down at what it has got; or up, to see where it is going.
    const napping = this.mood === "asleep";
    const breath = Math.sin(time * 1.9);
    const nod = napping ? 0.36 + breath * 0.04 : hug ? 0.3 : -lean * 0.85;
    const tilt = napping ? 0.24 : Math.sin(time * 1.7) * 0.07;
    this.head.rotation.set(nod, 0, tilt);
    this.awake.visible = !napping;
    this.shut.visible = napping;
    this.zeds.forEach((one, i) => {
      const t = (time / 2.6 + i / this.zeds.length) % 1;
      one.visible = napping;
      one.position.set(0.5 + t * 0.7 + Math.sin(t * 9) * 0.1, 1.9 + t * 1.5, 0);
      one.scale.setScalar(0.28 + t * 0.4);
      one.material.opacity = Math.min(1, t * 5, (1 - t) * 3);
    });
    this.arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      // On the floor; round a cat; clapping; or in its lap.
      const swing = Math.sin(stride + i * Math.PI) * 0.45 * down;
      const up = hug ? -0.8 : pleased > 0 ? -1.5 : -0.55;
      const inwards = hug ? 0.12 : pleased > 0 ? 0.2 + pleased * 0.5 : 0.1;
      arm.rotation.x = up * (1 - down) + (-lean + swing) * down;
      arm.rotation.z = -side * inwards * (1 - down);
    });
    this.legs.forEach((leg, i) => {
      const side = i ? 1 : -1;
      const swing = Math.sin(stride + (1 - i) * Math.PI) * 0.35;
      // Out in front; and when it crawls, on its knees with its feet behind.
      leg.rotation.y = side * 0.5 * (1 - down);
      leg.rotation.x = -1.42 * (1 - down) + (0.15 + swing) * down;
      leg.position.y = HIPS.sits + (HIPS.crawls - HIPS.sits) * down;
      this.shins[i].rotation.x = 0.12 + (1.3 - swing * 0.5) * down;
    });
    this.hearts.forEach((one, i) => {
      const loving = hug || this.mood === "happy";
      const t = (time * 0.7 + i / this.hearts.length) % 1;
      one.visible = loving;
      one.position.set(
        Math.sin(i * 2.4 + time) * 0.7,
        2.1 + t * 1.3,
        0.3 + Math.cos(i * 2.4) * 0.3,
      );
      one.scale.setScalar(
        0.5 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + 0.01,
      );
    });
  }
}
