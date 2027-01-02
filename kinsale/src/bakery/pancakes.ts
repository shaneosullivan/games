import * as THREE from "three";
import {BAKERY} from "../config";
import {
  type Asks,
  type Cook,
  type Dish,
  type Finger,
  type Kit,
  type Meal,
  near,
  starsFor,
} from "./cook";
import {Floppy} from "./floppy";
import {Pool, Stream, cooks} from "./food";
import {Jug} from "./jug";
import {Garnish, tools} from "./garnish";
import {Pan} from "./pan";
import {Sauce} from "./sauce";

// Pancakes, up to ten in a pile. Batter is poured for as long as a finger is down,
// and cooks until it bubbles. Then a flick tosses it: the pan is swung, the
// pancake leaves it, and how it comes down is up to how hard that was.

const C = BAKERY.pancake;
const P = BAKERY.pan;
const PLATE = BAKERY.views.plate.at;
const BATTER = 0xf6e3b0;
const {lemon: LEMON, chocolate: CHOCOLATE, lies: LIES} = BAKERY.sauces;

const from = new THREE.Vector3();
const spot = new THREE.Vector3();
const going = new THREE.Vector3();
const up = new THREE.Vector3();
const at = new THREE.Vector3();

/** One side of it. `holes` is the bubbles that burst while it was the top. */
const SIDE = /* glsl */ `
  vec2 q = vFood - 0.5;
  float out1 = length(q) * 2.0;
  float n = fMany(vFood * 9.0 + seed);
  float ring = fMany(vFood * 22.0 + seed * 2.0);
  c = vec3(0.96, 0.87, 0.64);
  float brown = smoothstep(0.25, 1.05, done - (n - 0.45) * 0.55 - smoothstep(0.84, 1.0, out1) * 0.45);
  c = mix(c, mix(vec3(0.74, 0.4, 0.11), vec3(0.46, 0.19, 0.045), ring * 0.9), brown);
  float burnt = smoothstep(1.45, 2.3, done + (n - 0.5) * 0.9);
  c = mix(c, vec3(0.05, 0.035, 0.03), burnt);
  vec2 cell = floor(vFood * 15.0), in1 = fract(vFood * 15.0) - 0.5;
  float one = fHash(cell + floor(seed));
  vec2 off = vec2(fHash(cell + 3.1), fHash(cell + 8.7)) * 0.4 - 0.2;
  float big = (0.1 + 0.16 * one) * smoothstep(one, one + 0.25, holes * 1.15) * step(out1, 0.9);
  float hole = 1.0 - smoothstep(big * 0.6, big, length(in1 - off));
  c *= 1.0 - 0.55 * hole * step(0.01, big);`;

interface Look {
  done: THREE.IUniform;
  holes: THREE.IUniform;
  seed: THREE.IUniform;
  [name: string]: THREE.IUniform;
}

const look = (): Look => ({
  done: {value: 0},
  holes: {value: 0},
  seed: {value: Math.random() * 30},
});

class Pancake {
  /** The side that was up when it was poured, and the other. */
  readonly top = look();
  readonly under = look();
  readonly pool: Pool;
  body: Floppy | null = null;
  wide = 0;
  private readonly sides: [THREE.Material, THREE.Material, THREE.Material];

  constructor() {
    const how = {roughness: 0.62};
    const upper = cooks(SIDE, this.top, how).material;
    this.sides = [
      upper,
      cooks(SIDE, this.under, how).material,
      new THREE.MeshStandardMaterial({color: 0xf0d79c, roughness: 0.8}),
    ];
    this.pool = new Pool(upper, C.thick, 0.035);
    this.pool.mesh.castShadow = true;
  }

  /** How far out it comes that way, as it lies on the plate. */
  reach(t: number): number {
    return this.body?.reachAt(PLATE[0], PLATE[2], t) ?? 0;
  }

  /** It has set, and comes away from the pan. */
  loosen(pan: Pan): Floppy {
    const {pool} = this;
    const body = new Floppy(this.sides, t => pool.reach(t), C.thick * 1.25);
    body.lay(pool.x, pool.z, pan.group.matrixWorld);
    pan.group.remove(pool.mesh);
    this.wide = pool.wide;
    this.body = body;
    return body;
  }
}

type Stage = "pour" | "first" | "air" | "second" | "over" | "lost" | "top";

/** How far out the edge of one is that way, and where, left in `rim`. */
function rimAt(body: Floppy, turned: number, rim: THREE.Vector3): number {
  let best = Infinity;
  for (let k = 0; k < 56; k++) {
    body.over(1, k / 56, at, up);
    const [x, z] = [at.x - body.middle.x, at.z - body.middle.z];
    const off = Math.abs(Math.sin((Math.atan2(z, x) - turned) / 2));
    if (off < best) {
      best = off;
      rim.copy(at);
    }
  }
  return Math.hypot(rim.x - body.middle.x, rim.z - body.middle.z);
}

export class Pancakes implements Cook {
  readonly group = new THREE.Group();
  readonly pan = new Pan();
  dish: Dish | null = null;
  asks: Asks = {view: "pan", hint: ""};
  stage: Stage = "pour";
  now = new Pancake();
  readonly pile: Array<Pancake> = [];
  private readonly stream = new Stream(BATTER);
  private readonly jug = new Jug(BATTER);
  private readonly sauces = {
    lemon: new Sauce(LEMON, PLATE[0], PLATE[2], LIES),
    chocolate: new Sauce(CHOCOLATE, PLATE[0], PLATE[2], LIES * 2),
  };
  readonly garnish: Garnish;
  private pouring = false;
  private finger: {x: number; y: number} | null = null;
  private flicked = false;
  private clock = 0;
  private said = "";
  private saying = 0;
  private bad = false;
  private flips = 0;
  private clean = 0;
  private readonly cooked: Array<number> = [];
  private finish = false;
  private folded = 0;

  constructor(private readonly kit: Kit) {
    this.garnish = new Garnish(
      kit.sound,
      (x, z) => {
        // The highest of them that is there, as they do not lie right on top of
        // each other.
        const r = Math.hypot(x - PLATE[0], z - PLATE[2]);
        const t = Math.atan2(z - PLATE[2], x - PLATE[0]);
        const {pile} = this;
        for (let k = pile.length - 1; k >= 0; k--) {
          if (r < pile[k].reach(t) * 0.97) {
            return this.high + 0.0008 - (pile.length - 1 - k) * C.thick * 1.25;
          }
        }
        return null;
      },
      {
        ledge: C.thick,
        pours: {
          begin: id => {
            const top = this.pile.at(-1)?.body;
            if (top) {
              this.sauces[id].lay(top, (x, z) => this.garnish.spreadOn(x, z));
            }
          },
          wipe: (x, z, r) => {
            const {lemon, chocolate} = this.sauces;
            return {
              lemon: lemon.wipe(x, z, r),
              chocolate: chocolate.wipe(x, z, r),
            };
          },
          land: (id, x, z, share) => {
            const {middle} = this.pile.at(-1)!.body!;
            this.sauces[id].land(x, z, share);
            this.edge(this.sauces[id], x - middle.x, z - middle.z);
          },
        },
      },
    );
    this.group.add(
      this.pan.group,
      this.stream.mesh,
      this.jug.group,
      this.garnish.group,
      this.sauces.lemon.group,
      this.sauces.chocolate.group,
    );
    this.pan.group.add(this.now.pool.mesh);
    this.now.pool.mesh.visible = false;
  }

  private get high(): number {
    return 0.011 + this.pile.length * C.thick * 1.25;
  }

  /** How much taller it is than a good pile. */
  private get more(): number {
    return Math.max(0, this.pile.length - C.good) * C.thick * 1.25;
  }

  down(finger: Finger): void {
    if (this.stage === "top") {
      this.garnish.down(finger);
      return;
    }
    if (this.stage === "lost") {
      return;
    }
    this.finger = {x: finger.x, y: finger.y};
    this.flicked = false;
    const {body} = this.now;
    if (this.stage === "pour" && !this.now.pool.firm) {
      this.pouring = true;
    } else if (body && body.open < 0.84 && this.stage !== "air") {
      body.pat();
      this.kit.sound.splat(0.4);
    }
  }

  move(finger: Finger): void {
    const {finger: start, pan} = this;
    if (this.stage === "top") {
      this.garnish.move(finger);
      return;
    }
    if (!start || this.stage === "over" || this.stage === "lost") {
      return;
    }
    const c = THREE.MathUtils.clamp;
    pan.to.x = c((finger.x - start.x) * 0.55, -P.roams, P.roams);
    const {winds} = this;
    if (winds) {
      winds.fast = Math.max(winds.fast, -finger.vy);
      winds.aside = finger.vx;
    }
    if (!this.pouring) {
      pan.to.z = c((finger.y - start.y) * 0.3, -0.07, 0.07);
      const fast = -finger.vy;
      if (
        fast > C.flick &&
        !this.flicked &&
        this.now.body &&
        (this.stage === "first" || this.stage === "second")
      ) {
        this.flicked = true;
        this.winds = {left: C.winds, fast, aside: finger.vx};
      }
    }
  }

  up(): void {
    this.finger = null;
    this.garnish.up();
    if (this.pouring && this.now.pool.much > 0) {
      this.poured();
    }
    this.pouring = false;
    if (!this.pan.tossing) {
      this.pan.still();
    }
  }

  never(): void {
    this.garnish.drop();
    this.up();
  }

  private poured(): void {
    this.pouring = false;
    // A drop is no pancake.
    this.now.pool.much = Math.max(this.now.pool.much, C.enough * 0.45);
    this.stage = "first";
  }

  private toss(fast: number, aside: number): void {
    const {swing, flick, helps} = C;
    const asked = swing.least + (fast - flick) * C.harder;
    const so = THREE.MathUtils.clamp(
      asked + (swing.just - asked) * helps,
      swing.least,
      swing.most,
    );
    this.pan.to.z = 0;
    this.pan.flip(so);
    this.astray = Math.abs(aside) > fast * C.crooked || fast > C.wild;
    this.side = Math.sign(aside) || 1;
    if (this.astray) {
      // It may come down half on the plate.
      this.now.body!.floor = (x, z) => {
        const r = Math.hypot(x - PLATE[0], z - PLATE[2]);
        if (r > 0.156) {
          return 0;
        }
        // Up the rim of it.
        const rim = 0.011 + 0.01 * THREE.MathUtils.smoothstep(r, 0.095, 0.15);
        return this.pile.length && r < 0.1 ? this.high : rim;
      };
    }
    this.drift = THREE.MathUtils.clamp(aside * 0.12, -0.16, 0.16) * 9;
    this.stage = "air";
    this.clock = 0;
    this.peak = 0;
    this.upWas = this.now.body!.faces.y > 0;
    this.wasAt = this.now.body!.middle.x;
    this.kit.sound.whoosh();
  }
  /** A flick has begun, and how hard it is to be is still being seen. */
  private winds: {left: number; fast: number; aside: number} | null = null;
  private drift = 0;
  /** So badly that there is no getting under it. */
  private astray = false;
  /** Which side of the pan it is going over. */
  private side = 1;
  private upWas = true;
  private wasAt = 0;
  /** How high it has been, this time. */
  private peak = 0;

  pick(id: string): void {
    if (id === "plate") {
      this.toPlate();
    } else if (id === "pile") {
      this.stage = "top";
    } else if (id === "eat") {
      this.finish = true;
      this.garnish.done();
      this.clock = 0;
    } else {
      this.garnish.choose(id);
    }
  }

  private toPlate(): void {
    const {body} = this.now;
    if (!body) {
      return;
    }
    this.stage = "over";
    this.clock = 0;
    body.floor = (x, z) =>
      Math.hypot(x - PLATE[0], z - PLATE[2]) < 0.13 ? this.high : 0;
    body.throwTo(spot.set(PLATE[0], this.high + 0.01, PLATE[2]), 0.62, 0);
    this.kit.sound.whoosh();
  }

  private say(words: string, bad = false): void {
    this.said = words;
    this.saying = 2.4;
    this.bad = bad;
  }

  step(dt: number, heat: number): void {
    const {pan, now, stage, kit} = this;
    this.clock += dt;
    this.saying = Math.max(0, this.saying - dt);
    const {body} = now;
    if (this.winds && (this.winds.left -= dt) <= 0) {
      const {fast, aside} = this.winds;
      this.winds = null;
      if (stage === "first" || stage === "second") {
        this.toss(fast, aside);
      }
    }
    if (stage === "air" && body && !pan.tossing) {
      // They keep under it, mostly. A finger that is down has the last word.
      const {x, z} = body.middle;
      const c = THREE.MathUtils.clamp;
      if (this.astray) {
        pan.to.x = 0;
      } else if (!this.finger) {
        pan.to.x = c(x * 0.9, -P.roams, P.roams);
      }
      pan.to.z = this.astray ? 0 : c(z, -0.12, 0.14);
    }
    pan.step(dt);
    this.pour(dt);
    if (stage === "first" || stage === "second" || stage === "pour") {
      this.fry(dt, heat);
    }
    let aside = stage === "air" && this.clock < 0.24 ? this.drift : 0;
    if (stage === "air" && this.astray && body) {
      // Down beside the pan, and not so far off that nobody sees it.
      const {x} = body.middle;
      if (this.away) {
        aside = (this.side * C.astray - x) * 70 - ((x - this.wasAt) / dt) * 13;
      }
      this.wasAt = x;
    }
    if (stage !== "top") {
      // The last of ten is on the pile by then, and would be held up by itself.
      body?.step(dt, stage === "over" ? null : pan, aside);
    }
    if (stage === "air" && body) {
      this.fly(body);
    } else if (stage === "over" && body && this.clock > 1.15) {
      this.pile.push(now);
      this.cooked.push(now.top.done.value, now.under.done.value);
      if (this.pile.length >= C.many) {
        this.stage = "top";
      } else {
        this.another();
      }
      kit.sound.clink();
    }
    if (stage === "top") {
      this.garnish.step(dt);
      this.sauces.lemon.step(dt);
      this.sauces.chocolate.step(dt);
    }
    if (this.finish && this.clock > 0.5 && !this.dish) {
      this.mark();
    }
    const cooking = stage === "first" || stage === "second";
    const done = Math.max(now.top.done.value, now.under.done.value);
    kit.sound.sizzle(
      cooking ? heat * 0.55 : stage === "pour" && this.pouring ? heat * 0.4 : 0,
      cooking && done > 1.6,
    );
    this.tell();
  }

  private pour(dt: number): void {
    const {now, pan, stream, jug} = this;
    const left = C.many - this.pile.length - now.pool.much / C.most;
    jug.step(
      dt,
      this.stage === "pour",
      this.pouring,
      THREE.MathUtils.clamp(left / C.many, 0, 1),
    );
    if (!this.pouring || !jug.pours) {
      stream.show(null);
      return;
    }
    const {pool} = now;
    pool.mesh.visible = true;
    pool.much += C.pours * dt;
    from.copy(this.jug.group.position);
    stream.show(from, 0.005, 0.0052);
    // Where it falls is where it is, whatever the pan is at.
    pool.x += (-pan.group.position.x - pool.x) * (1 - Math.exp(-4 * dt));
    this.kit.sound.pouring(0.5);
    if (pool.much >= C.most) {
      this.poured();
      this.say("That is a big one!");
    }
  }

  private fry(dt: number, heat: number): void {
    const {now, pan} = this;
    const {pool, body} = now;
    if (!pool.much) {
      return;
    }
    const more = (dt / C.takes) * (heat / 0.5) ** 1.25;
    if (!body) {
      now.under.done.value += more * (this.pouring ? 0.2 : 1);
      const {value} = now.under.done;
      // The bubbles come up through it, and each leaves a hole.
      now.top.holes.value = THREE.MathUtils.smoothstep(value, 0.35, 1) * 0.9;
      pool.firm = THREE.MathUtils.smoothstep(value, 0.1, 0.5) * 0.97;
      pool.step(dt, [-pan.pull.x * 0.015, Math.sin(pan.up)], P.r - 0.008);
      if (value > 0.45 && Math.random() < dt * 9) {
        this.kit.sound.pop();
      }
      if (value > 0.72) {
        this.group.add(now.loosen(pan).mesh);
      }
      return;
    }
    if (body.touching > 30) {
      const side = body.faces.y > 0 ? now.under : now.top;
      side.done.value += more * Math.min(1, body.open);
    }
  }

  private fly(body: Floppy): void {
    const {middle, faces, touching} = body;
    const {position} = this.pan.group;
    this.peak = Math.max(this.peak, middle.y);
    if (touching === 0 && middle.y > 0.05) {
      this.away = true;
    }
    if (!this.away && this.clock > 0.8) {
      // It never left.
      this.stage = this.flips ? "second" : "first";
      return;
    }
    if (!this.away || touching < 24 || this.clock < 0.35) {
      return;
    }
    const off = Math.hypot(middle.x - position.x, middle.z - position.z);
    const clear = Math.min(off, Math.hypot(middle.x, middle.z));
    if (this.astray && clear < P.r + P.lean + 0.06 && this.clock < 2.5) {
      // Only the side of the pan, and it is still on its way over that. The pan
      // may be off somewhere itself, and is coming back to the ring.
      return;
    }
    if (off > P.r + P.lean * 0.6) {
      this.stage = "lost";
      this.clock = 0;
      this.away = false;
      // They have to begin again, so there is nothing more to do with the pan.
      this.finger = null;
      this.pan.still();
      this.kit.sound.splat(1);
      return;
    }
    if (this.clock < 0.75) {
      return;
    }
    this.away = false;
    this.flips++;
    const over = faces.y > 0 !== this.upWas;
    const flat = body.open > 0.84;
    this.stage = this.now.top.done.value > 0.05 || over ? "second" : "first";
    this.folded = flat ? 0 : 1;
    if (flat && over) {
      this.clean++;
      this.say(this.peak > C.high ? "Wow! That went high!" : "What a flip!");
      this.kit.sound.cheer();
    } else if (!flat) {
      this.say("It folded up! Tap it to pat it flat");
    } else {
      this.say("Right up and back again. Flick it a bit harder");
    }
    this.kit.sound.splat(0.7);
  }
  private away = false;

  private another(): void {
    this.stage = "pour";
    this.now = new Pancake();
    this.now.pool.mesh.visible = false;
    this.pan.group.add(this.now.pool.mesh);
    this.pan.still();
  }

  /** What has got to the edge of the top one there runs down the side, as far as
   *  the plate or one further down that sticks out. */
  private edge(it: Sauce, dx: number, dz: number): void {
    const {pile} = this;
    const top = pile.at(-1)?.body;
    if (!top) {
      return;
    }
    const {middle} = top;
    const turned = Math.atan2(dz, dx);
    const rim = rimAt(top, turned, from);
    if (Math.hypot(dx, dz) < rim - 0.008) {
      return;
    }
    let low = 0.012;
    for (const {body} of pile.slice(0, -1)) {
      if (!body) {
        continue;
      }
      // Each as far out as it is there, seen from the middle of the top one.
      const far =
        rimAt(body, turned, going) +
        (body.middle.x - middle.x) * Math.cos(turned) +
        (body.middle.z - middle.z) * Math.sin(turned);
      if (far > rim + 0.003) {
        low = Math.max(low, going.y);
      }
    }
    it.drip(from, -turned, low);
  }

  private mark(): void {
    const sides = this.cooked.map(d => near(d, 1, 0.8));
    const marks = [
      {
        says: "Golden both sides",
        got: sides.reduce((a, b) => a + b, 0) / sides.length,
      },
      {says: "Flipping", got: Math.min(1, this.clean / this.pile.length)},
      {says: "A good pile", got: Math.min(1, this.pile.length / C.good)},
      {says: "Something on top", got: this.garnish.used.size ? 1 : 0},
    ];
    this.dish = {marks, stars: starsFor(marks)};
  }

  private tell(): void {
    const {stage, now, pile} = this;
    const {pool, body} = now;
    const asks: Asks = {view: "pan", hint: "", heat: true, picks: []};
    // Looking up after it.
    asks.lift = stage === "air" && body ? body.middle.y * 0.45 : 0;
    const facing = body ? (body.faces.y > 0 ? now.under : now.top) : now.under;
    const done = facing.done.value;
    if (stage === "top") {
      asks.view = "plate";
      asks.more = this.more;
      asks.lift = this.more * 0.5;
      asks.heat = false;
      if (!this.finish) {
        asks.hint = this.garnish.hint;
        asks.picks = [{id: "eat", art: "😋", says: "Ready to eat"}];
        asks.tools = tools(
          "lemon",
          "sugar",
          "peanut",
          "nutella",
          "strawberries",
          "raspberries",
          "blueberries",
          "banana",
          "chocolate",
          "off",
        );
        asks.tool = this.garnish.tool;
      }
    } else if (stage === "pour") {
      asks.hint = this.pouring
        ? pool.much < C.enough
          ? "Keep pouring…"
          : "That is plenty. Let go!"
        : pile.length
          ? "Hold your finger down to pour another"
          : "Hold your finger down to pour the batter";
      asks.done = this.pouring ? Math.min(1, pool.much / C.enough) : undefined;
      if (pile.length && !this.pouring) {
        asks.picks = [{id: "pile", art: "🥞", says: "That is enough"}];
      }
    } else if (stage === "lost") {
      asks.heat = false;
      asks.aside = this.side * C.astray * 0.55;
      asks.hint = "Your pancake fell off! Try again";
      asks.bad = true;
      asks.picks = [{id: "again", art: "🔄", says: "Try again"}];
    } else if (stage === "over") {
      asks.view = "plate";
    } else if (stage === "first" || stage === "second") {
      asks.done = Math.min(1, done);
      if (body && body.open < 0.84 && this.folded) {
        asks.hint = "It folded up! Tap it to pat it flat";
        asks.done = undefined;
      } else if (done > 1.55) {
        asks.hint =
          stage === "first"
            ? "It is burning! Flick it over"
            : "It is burning! On to the plate";
        asks.bad = true;
      } else if (stage === "first") {
        asks.hint = !body
          ? "Wait for the bubbles…"
          : "It is ready. Flick up with your finger to flip it!";
      } else {
        asks.hint =
          done > 0.8
            ? "Golden! On to the plate with it"
            : "Now the other side…";
      }
      const both = Math.min(now.top.done.value, now.under.done.value);
      if (stage === "second" && both > 0.5) {
        asks.picks = [{id: "plate", art: "🍽️", says: "On to the plate"}];
      }
    }
    if (this.saying > 0 && !asks.bad && stage !== "top") {
      asks.hint = this.said;
      asks.bad = this.bad;
      asks.done = undefined;
    }
    this.asks = asks;
  }

  meal(): Meal {
    return {
      parts: [
        ...this.pile.flatMap(one => (one.body ? [one.body.mesh] : [])),
        this.sauces.lemon.group,
        this.sauces.chocolate.group,
        this.garnish.group,
      ],
      lies: (x, z) => {
        const r = Math.hypot(x - PLATE[0], z - PLATE[2]);
        const t = Math.atan2(z - PLATE[2], x - PLATE[0]);
        // The widest of them, as they do not lie right on top of each other.
        const wide = Math.max(...this.pile.map(one => one.reach(t)));
        return r < wide * 0.985 ? this.high - 0.0012 : null;
      },
      inside: 0xf3dba2,
      layers: this.pile.length,
      more: this.more,
    };
  }

  dispose(): void {
    this.sauces.lemon.dispose();
    this.sauces.chocolate.dispose();
    this.kit.sound.sizzle(0, false);
  }
}
