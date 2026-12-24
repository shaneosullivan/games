import * as THREE from "three";
import {CAT, HOUSE, TRIP} from "../config";
import {PALETTE as C, surface} from "../render/materials";
import {TOP, WIRES, type WireSpot} from "../world/house";
import {Kit} from "../world/kit";

/** What hangs over each, by its underside. All of them soft, or empty. */
const THINGS: ReadonlyArray<(k: Kit) => void> = [
  // A cushion.
  k => {
    k.of("cloth").box(0, 0, 0, 1.3, 1.1, 0.5, C.purple, 0.24);
    k.box(0, 0, 0.12, 1.38, 1.18, 0.26, C.pink, 0.12);
    k.of("gloss").ball(0, 0, 0.5, 0.09, 0.09, 0.05, C.gold);
  },
  // A bucket.
  k => {
    k.of("gloss").cylinder(0, 0, 0, 0.36, 0.72, C.blue, 0.5);
    k.cylinder(0, 0, 0.66, 0.54, 0.1, C.white);
    k.cylinder(0, 0, 0.74, 0.46, 0.03, C.ink);
  },
  // A beach ball.
  k => {
    k.of("gloss").ball(0, 0, 0.55, 0.55, 0.55, 0.55, C.white);
    for (const [i, colour] of [C.red, C.yellow, C.blue].entries()) {
      const band = new THREE.TorusGeometry(0.47, 0.1, 8, 32);
      band.scale(1, 1, 1.5);
      band.rotateY((i / 3) * Math.PI);
      band.translate(0, 0.55, 0);
      k.add(band, colour);
    }
  },
  // A basket of washing.
  k => {
    k.of("wool").cylinder(0, 0, 0, 0.5, 0.55, 0xc9a26a, 0.66);
    k.cylinder(0, 0, 0.5, 0.7, 0.1, 0xa9814c);
    k.of("cloth").ball(-0.2, 0, 0.62, 0.36, 0.4, 0.2, C.teal);
    k.ball(0.26, 0.1, 0.64, 0.32, 0.36, 0.2, C.pink);
    k.ball(0.1, -0.26, 0.64, 0.3, 0.24, 0.18, C.yellow);
  },
];

interface Wire {
  spot: WireSpot;
  string: THREE.Mesh;
  thing: THREE.Mesh;
  /** What holds the thing up. */
  thread: THREE.Mesh;
  state: "set" | "falling" | "bouncing" | "gone";
  /** Seconds in that state. */
  t: number;
  /** Which way it bounces off. */
  side: number;
}

/** Strings to trip over. Each works once, until the next go. */
export class Tripwires {
  readonly group = new THREE.Group();
  private readonly wires: Array<Wire>;
  /** The top of the cat's head when it was hit. */
  private readonly struck = new THREE.Vector3();

  constructor() {
    this.wires = WIRES.map((spot, i) => {
      const {x0, x1, d0, d1, y, over} = spot;
      const make = (draw: (k: Kit) => void): THREE.Mesh => {
        const k = new Kit();
        draw(k);
        const mesh = k.mesh(surface());
        this.group.add(mesh);
        return mesh;
      };
      // A peg at each end, which stay.
      make(k => {
        for (const [x, d] of [
          [x0, d0],
          [x1, d1],
        ]) {
          k.of("wood").cylinder(x, d, y, 0.09, TRIP.high + 0.12, C.wood, 0.07);
          k.of("gloss").ball(x, d, y + TRIP.high + 0.14, 0.1, 0.1, 0.1, C.red);
        }
      });
      const string = make(k => {
        const [w, long] = [x1 - x0, d1 - d0];
        const h = y + TRIP.high - 0.025;
        const [x, d] = [(x0 + x1) / 2, (d0 + d1) / 2];
        k.of("paint").box(x, d, h, w + 0.05, long + 0.05, 0.05, C.red, 0);
        // Little flags on it, so that it can be seen from up behind the cat.
        const flags = Math.max(2, Math.round((w + long) / 0.8));
        for (let f = 0; f < flags; f++) {
          const at = (f + 0.5) / flags;
          const colour = f % 2 ? C.white : C.red;
          k.of("cloth").box(
            x0 + w * at,
            d0 + long * at,
            h - 0.13,
            w ? 0.2 : 0.04,
            w ? 0.04 : 0.2,
            0.14,
            colour,
            0,
          );
        }
      });
      const thing = make(THINGS[i % THINGS.length]);
      const thread = make(k => {
        const from = y + TRIP.hangs + 0.5;
        const long = TOP + HOUSE.wallHeight - from;
        k.of("wool").cylinder(over.x, over.d, from, 0.03, long, C.cream);
      });
      return {spot, string, thing, thread, state: "set", t: 0, side: 1};
    });
    this.reset();
  }

  reset(): void {
    for (const wire of this.wires) {
      const {over, y} = wire.spot;
      wire.state = "set";
      wire.t = 0;
      wire.thing.position.set(over.x, y + TRIP.hangs, -over.d);
      wire.thing.rotation.set(0, 0, 0);
      wire.thing.scale.setScalar(1);
      wire.thing.visible = wire.string.visible = true;
    }
  }

  /** Says when a string goes, and when the cat is hit. */
  update(dt: number, at: THREE.Vector3): "tripped" | "hit" | null {
    let news: "tripped" | "hit" | null = null;
    for (const wire of this.wires) {
      const {spot, thing} = wire;
      wire.t += dt;
      if (wire.state === "set" && this.touches(spot, at)) {
        wire.state = "falling";
        wire.t = 0;
        wire.string.visible = false;
        news ??= "tripped";
      } else if (wire.state === "falling") {
        const t = Math.min(1, wire.t / TRIP.fall);
        // Down on its head, wherever that has got to.
        const {over, y} = spot;
        thing.position.set(
          over.x + (at.x - over.x) * t,
          y + TRIP.hangs + (at.y + CAT.height - y - TRIP.hangs) * t * t,
          -over.d + (at.z + over.d) * t,
        );
        if (t === 1) {
          wire.state = "bouncing";
          wire.t = 0;
          wire.side = at.x > 0 ? -1 : 1;
          this.struck.copy(thing.position);
          news = "hit";
        }
      } else if (wire.state === "bouncing") {
        const {t, side} = wire;
        const {x, y, z} = this.struck;
        thing.position.set(
          x + side * TRIP.aside * t,
          y + TRIP.bounce * t - (CAT.gravity / 2) * t * t * 0.6,
          z,
        );
        thing.rotation.z = -side * t * 5;
        thing.scale.setScalar(Math.max(0.001, 1 - (t / TRIP.gone) ** 3));
        if (t > TRIP.gone) {
          wire.state = "gone";
          thing.visible = false;
        }
      }
    }
    return news;
  }

  private touches(spot: WireSpot, at: THREE.Vector3): boolean {
    const {x0, x1, d0, d1, y} = spot;
    const up = at.y - y;
    return (
      up > -0.1 &&
      up < TRIP.high &&
      at.x > x0 - TRIP.near &&
      at.x < x1 + TRIP.near &&
      -at.z > d0 - TRIP.near &&
      -at.z < d1 + TRIP.near
    );
  }

  render(time: number): void {
    if (!this.group.visible) {
      return;
    }
    this.wires.forEach(({state, thing, thread}, i) => {
      thread.visible = state === "set";
      if (state === "set") {
        thing.rotation.y = Math.sin(time * 0.8 + i * 2) * 0.5;
      }
    });
  }
}
