import * as THREE from "three";
import {BAKERY} from "../config";
import {Bits} from "./bits";
import {
  type Asks,
  type Cook,
  type Dish,
  type Finger,
  type Kit,
  near,
  starsFor,
} from "./cook";
import {Floppy} from "./floppy";
import {Pool, Stream, cooks} from "./food";
import {Pan} from "./pan";
import {Sauce} from "./sauce";

// Pancakes, three in a pile. Batter is poured for as long as a finger is down,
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

const TOPS = [
  {id: "lemon", art: "🍋", says: "Lemon"},
  {id: "sugar", art: "🍚", says: "Sugar"},
  {id: "berries", art: "🫐", says: "Blueberries"},
  {id: "chocolate", art: "🍫", says: "Chocolate"},
];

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
  private readonly berries: Bits;
  private readonly sauces = {
    lemon: new Sauce(LEMON, PLATE[0], PLATE[2], LIES),
    chocolate: new Sauce(CHOCOLATE, PLATE[0], PLATE[2], LIES * 2),
  };
  private readonly jet = new Stream(0xffffff);
  private readonly sugar: Bits;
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
  private readonly topped = new Set<string>();
  private shower: {id: string; left: number; due: number} | null = null;
  /** What is being poured, for how long it has been, and how far round it had got
   *  the last time. */
  private sauce: {id: "lemon" | "chocolate"; age: number; done: number} | null =
    null;
  private finish = false;
  private folded = 0;

  constructor(private readonly kit: Kit) {
    const floor = (x: number, _y: number, z: number) => this.under(x, z);
    this.berries = new Bits(
      {
        shape: new THREE.IcosahedronGeometry(0.0078, 2),
        r: 0.0078,
        bounce: 0.38,
        rough: 0.45,
        most: 36,
      },
      floor,
    );
    this.sugar = new Bits(
      {
        shape: new THREE.BoxGeometry(0.0017, 0.0017, 0.0017),
        r: 0.00085,
        bounce: 0.15,
        most: 420,
      },
      floor,
    );
    this.group.add(
      this.pan.group,
      this.stream.mesh,
      this.berries.mesh,
      this.sauces.lemon.group,
      this.sauces.chocolate.group,
      this.jet.mesh,
      this.sugar.mesh,
    );
    this.pan.group.add(this.now.pool.mesh);
    this.now.pool.mesh.visible = false;
  }

  private get high(): number {
    return 0.011 + this.pile.length * C.thick * 1.25;
  }

  /** What is there for things to land on, over by the plate. */
  private under(x: number, z: number) {
    const [dx, dz] = [x - PLATE[0], z - PLATE[2]];
    const r = Math.hypot(dx, dz);
    const wide = this.pile.at(-1)?.wide ?? 0;
    if (r < wide) {
      // A little higher in the middle, so that berries do roll.
      const k = 0.02 / wide;
      return {
        y: this.high + 0.002 * (1 - (r / wide) ** 2),
        nx: dx * k,
        nz: dz * k,
      };
    }
    return r < 0.13 ? {y: 0.011, nx: -dx, nz: -dz} : {y: 0};
  }

  down(finger: Finger): void {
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
    if (!start || this.stage === "top" || this.stage === "over") {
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
    if (this.pouring && this.now.pool.much > 0) {
      this.poured();
    }
    this.pouring = false;
    if (!this.pan.tossing) {
      this.pan.still();
    }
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
    this.drift = THREE.MathUtils.clamp(aside * 0.12, -0.16, 0.16);
    this.stage = "air";
    this.clock = 0;
    this.peak = 0;
    this.upWas = this.now.body!.faces.y > 0;
    this.kit.sound.whoosh();
  }
  /** A flick has begun, and how hard it is to be is still being seen. */
  private winds: {left: number; fast: number; aside: number} | null = null;
  private drift = 0;
  private upWas = true;
  /** How high it has been, this time. */
  private peak = 0;

  pick(id: string): void {
    if (id === "plate") {
      this.toPlate();
    } else if (id === "pile") {
      this.stage = "top";
    } else if (id === "eat") {
      this.finish = true;
      this.clock = 0;
    } else if (id === "lemon" || id === "chocolate") {
      const top = this.pile.at(-1)?.body;
      if (top && !this.sauce) {
        this.topped.add(id);
        this.sauces[id].lay(top);
        this.sauce = {id, age: 0, done: 0};
      }
    } else if (!this.shower) {
      this.topped.add(id);
      this.shower = {id, left: id === "berries" ? 12 : 130, due: 0};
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
      if (!this.finger) {
        pan.to.x = c(x * 0.9, -P.roams, P.roams);
      }
      pan.to.z = c(z, -0.12, 0.14);
    }
    pan.step(dt);
    this.pour(dt);
    if (
      stage === "first" ||
      stage === "second" ||
      stage === "lost" ||
      stage === "pour"
    ) {
      this.fry(dt, heat);
    }
    body?.step(
      dt,
      stage === "over" || stage === "lost" ? null : pan,
      stage === "air" && this.clock < 0.24 ? this.drift * 9 : 0,
    );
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
    } else if (stage === "lost" && this.clock > 1.9) {
      if (body) {
        this.group.remove(body.mesh);
      }
      this.another();
    }
    this.sprinkle(dt);
    this.drizzle(dt);
    const {lemon, chocolate} = this.sauces;
    for (const one of [this.berries, this.sugar, lemon, chocolate]) {
      one.step(dt);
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
    const {now, pan, stream} = this;
    if (!this.pouring) {
      stream.show(null);
      return;
    }
    const {pool} = now;
    pool.mesh.visible = true;
    pool.much += C.pours * dt;
    from.set(0, 0.2, 0);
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
    if (body.touching > 30 && this.stage !== "lost") {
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
    if (off > P.r + P.lean * 0.6) {
      this.stage = "lost";
      this.clock = 0;
      this.away = false;
      this.say("Oops! Off it went. Never mind, there is more batter", true);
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

  private sprinkle(dt: number): void {
    const {shower} = this;
    if (!shower) {
      return;
    }
    shower.due -= dt;
    while (shower.due <= 0 && shower.left > 0) {
      shower.left--;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.06;
      from.set(PLATE[0] + Math.cos(a) * r, 0.24, PLATE[2] + Math.sin(a) * r);
      going.set(
        (Math.random() - 0.5) * 0.06,
        -0.3,
        (Math.random() - 0.5) * 0.06,
      );
      if (shower.id === "berries") {
        this.berries.drop(from, going, 0x2f3b78, 0.85 + Math.random() * 0.35);
        shower.due += 0.075;
        this.kit.sound.pop();
      } else {
        this.sugar.drop(from, going, 0xffffff, 0.8 + Math.random() * 0.6);
        shower.due += 0.008;
      }
    }
    if (shower.left === 0) {
      this.shower = null;
    }
  }

  /** Lemon juice or chocolate, over the top one and down the side of them. */
  private drizzle(dt: number): void {
    const {sauce, jet, pile} = this;
    const top = pile.at(-1);
    if (!sauce || !top?.body) {
      jet.show(null);
      return;
    }
    const kind = BAKERY.sauces[sauce.id];
    const it = this.sauces[sauce.id];
    const {x, z} = top.body.middle;
    sauce.age += dt;
    // It takes a moment to get down there, and the last of it as long.
    const falls = 0.14;
    const done = THREE.MathUtils.clamp((sauce.age - falls) / kind.pours, 0, 1);
    const wide = top.wide;
    // Often enough that there are no gaps in it, however fast it goes.
    const many = Math.ceil((done - sauce.done) * 420);
    for (let n = 1; n <= many; n++) {
      const t = sauce.done + ((done - sauce.done) * n) / many;
      this.along(sauce.id, t, wide, spot);
      spot.x += x;
      spot.z += z;
      const wild = sauce.id === "lemon";
      it.land(spot.x, spot.z, wild ? 0.75 + 0.25 * Math.sin(t * 61) : 1);
      if (wild && Math.random() < 0.09) {
        // It spatters.
        const a = Math.random() * Math.PI * 2;
        const r = 0.014 + Math.random() * 0.024;
        it.land(spot.x + Math.cos(a) * r, spot.z + Math.sin(a) * r, 0.45);
      }
      this.edge(it, spot.x - x, spot.z - z);
    }
    sauce.done = done;
    this.along(sauce.id, done, wide, from);
    const high = 0.26;
    const first = Math.min(1, sauce.age / falls);
    const last = Math.max(0, sauce.age - falls - kind.pours) / falls;
    from.set(
      from.x + x,
      THREE.MathUtils.lerp(high, this.high, last ** 2),
      from.z + z,
    );
    jet.show(
      from,
      THREE.MathUtils.lerp(high, this.high, first ** 2),
      kind.stream,
      kind.colour,
    );
    this.kit.sound.pouring(sauce.id === "lemon" ? 0.35 : 0.2);
    if (last >= 1) {
      this.sauce = null;
      jet.show(null);
    }
  }

  /** Where it is being poured, from the middle: juice round and round, and the
   *  chocolate to and fro, like somebody would. */
  private along(
    id: "lemon" | "chocolate",
    t: number,
    wide: number,
    to: THREE.Vector3,
  ): void {
    if (id === "lemon") {
      const a = t * Math.PI * 4.4;
      const r = wide * (0.1 + 0.66 * Math.sqrt(t) + 0.2 * Math.sin(a * 2.3));
      to.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      return;
    }
    const x = 1.9 * t - 0.95;
    to.set(
      wide * x,
      0,
      wide * 1.05 * Math.sqrt(1 - 0.9 * x * x) * Math.sin(t * Math.PI * 8),
    );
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
      {says: "A good pile", got: this.pile.length / C.many},
      {says: "Something on top", got: this.topped.size ? 1 : 0},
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
      asks.heat = false;
      asks.hint = this.finish ? "" : "What would you like on top?";
      asks.picks = this.finish
        ? []
        : [{id: "eat", art: "😋", says: "Ready to eat"}, ...TOPS];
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

  dispose(): void {
    this.sauces.lemon.dispose();
    this.sauces.chocolate.dispose();
    this.kit.sound.sizzle(0, false);
  }
}
