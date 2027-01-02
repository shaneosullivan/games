import * as THREE from "three";
import {BAKERY} from "../config";
import {Bits} from "./bits";
import {turned, vessel} from "./bowl";
import {type Finger, type Pick, meets} from "./cook";
import {Spring, Stream} from "./food";
import type {KitchenSound} from "./kitchenSound";
import {Spread} from "./spread";
import {
  type Candle,
  Dropped,
  ICES,
  blueberry,
  candle,
  cream,
  iceCream,
  raspberry,
  slice,
  strawberry,
} from "./toppings";

// Everything that goes on top, and it is all put there by hand: fruit is let go of
// one at a time, what pours does that for as long as a finger is down, and what is
// spread is spread with a knife. Whichever was pressed last is what is in the hand.

const PLATE = BAKERY.views.plate.at;
const SPRINKLES = [0xe8453c, 0xf2b632, 0x3fa9dd, 0x5dbb63, 0xee6fae, 0xffffff];
const WAXES = [0xee6fae, 0x3fa9dd, 0xf2b632, 0x5dbb63, 0xe8453c];
const SPREADS: Record<string, number> = {peanut: 0xc98d45, nutella: 0x4a2412};

const FRUIT: Record<string, {r: number; make(): THREE.Object3D}> = {
  strawberries: {r: 0.0115, make: strawberry},
  raspberries: {r: 0.0092, make: raspberry},
  blueberries: {r: 0.0078, make: blueberry},
  banana: {r: 0.0165, make: () => slice(0.0165, 0.005)},
  icecream: {r: 0.022, make: iceCream},
  cream: {r: 0.0165, make: cream},
};

export const TOOLS = {
  lemon: {art: "🍋", says: "Lemon"},
  sugar: {art: "🍚", says: "Sugar"},
  sprinkles: {art: "✨", says: "Sprinkles"},
  chocolate: {art: "🍫", says: "Chocolate"},
  strawberries: {art: "🍓", says: "Strawberries"},
  raspberries: {art: "🔴", says: "Raspberries"},
  blueberries: {art: "🫐", says: "Blueberries"},
  banana: {art: "🍌", says: "Banana"},
  candles: {art: "🕯️", says: "Candles"},
  peanut: {art: "🥜", says: "Peanut butter"},
  nutella: {art: "🌰", says: "Nutella"},
  off: {art: "🧽", says: "Take off"},
  "ice:lemon": {art: "🍋", says: "Lemon icing"},
  "ice:pink": {art: "🩷", says: "Pink icing"},
  "ice:cream": {art: "☁️", says: "Cream"},
  "ice:jam": {art: "🍓", says: "Jam"},
  "ice:custard": {art: "🍮", says: "Custard"},
  icecream: {art: "🍨", says: "Ice cream"},
  cream: {art: "☁️", says: "Cream"},
  "ice:chocolate": {art: "🍫", says: "Chocolate icing"},
} as const;
export type Tool = keyof typeof TOOLS;

export const tools = (...ids: ReadonlyArray<Tool>): Array<Pick> =>
  ids.map(id => ({id, ...TOOLS[id]}));

const hit = new THREE.Vector3();
const from = new THREE.Vector3();
const going = new THREE.Vector3();

/** What pours, hanging with its mouth at nothing. */
function pourer(id: string): THREE.Object3D {
  const g = new THREE.Group();
  if (id === "lemon") {
    const peel = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({color: 0xf6d32d, roughness: 0.5}),
    );
    peel.scale.y = 1.25;
    const cut = new THREE.Mesh(
      new THREE.CircleGeometry(0.0258, 28).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({color: 0xfbeb8e, roughness: 0.3}),
    );
    g.add(peel, cut);
  } else if (id === "chocolate") {
    g.add(
      turned(
        [
          [0.0022, 0],
          [0.006, 0.024],
          [0.0145, 0.03],
          [0.019, 0.042],
          [0.0195, 0.096],
          [0, 0.1],
        ],
        {color: 0x5a2d18, roughness: 0.35},
      ),
    );
  } else {
    // A shaker, upside down.
    g.add(
      turned(
        [
          [0, 0],
          [0.0165, 0.001],
          [0.018, 0.012],
        ],
        {color: 0xcfd3d6, roughness: 0.25, metalness: 0.9},
      ),
      turned(
        [
          [0.0165, 0.012],
          [0.0185, 0.05],
          [0.017, 0.066],
          [0, 0.068],
        ],
        {color: id === "sugar" ? 0xfafafa : 0xf7a8c4, roughness: 0.3},
      ),
    );
  }
  g.traverse(one => (one.castShadow = true));
  return g;
}

export class Garnish {
  readonly group = new THREE.Group();
  tool: string | null = null;
  /** What they have put any of on. */
  readonly used = new Set<string>();
  readonly candles: Array<Candle> = [];
  /** All of the candles have been blown out. */
  wished = false;
  /** Where the finger is, on whatever is there. */
  readonly hand = new THREE.Vector3(PLATE[0], 0.03, PLATE[2]);
  pressed = false;
  private readonly x = new Spring(PLATE[0], 320, 30);
  private readonly z = new Spring(PLATE[2], 320, 30);
  private held: THREE.Object3D | null = null;
  private readonly pourers = new Map<string, THREE.Object3D>();
  private readonly squash = new Spring(1, 300, 14);
  private readonly sugar: Bits;
  private readonly hundreds: Bits;
  private readonly stream = new Stream(0x4a2412);
  private readonly spread: Spread;
  private readonly dropped: Dropped;
  private readonly sponge = sponge();
  private readonly glow = new THREE.PointLight(0xffb35a, 0, 0.6, 1.6);
  private owed = 0;
  /** Where what is running out came down last. */
  private readonly last = new THREE.Vector2();
  private running = false;
  private time = 0;

  constructor(
    private readonly sound: KitchenSound,
    /** How high it is on the food there, or nothing if that is not food. */
    private readonly food: (x: number, z: number) => number | null,
    private readonly does: {
      /** Icing is being poured over it. Nothing, if that goes on in another
       *  way. */
      cover?: (colour: number, dt: number) => void;
      /** It is in layers, and what comes down half on one that is this much
       *  higher than the next slides off it, metres. */
      ledge?: number;
      /** ...and is being rubbed off again. Whether there was any there. */
      uncover?: (x: number, z: number, dt: number) => boolean;
      /** What else there is that the sponge wipes off. Whether there was any. */
      wipe?: (x: number, z: number, r: number) => boolean;
      /** What is runny goes on that is there already, and lands there. */
      pours?: {
        begin(id: "lemon" | "chocolate"): void;
        wipe(
          x: number,
          z: number,
          r: number,
        ): Record<"lemon" | "chocolate", {any: boolean; empty: boolean}>;
        land(
          id: "lemon" | "chocolate",
          x: number,
          z: number,
          share: number,
        ): void;
      };
    } = {},
  ) {
    const floor = (x: number, _y: number, z: number) => ({y: this.lies(x, z)});
    this.sugar = new Bits(
      {
        shape: new THREE.BoxGeometry(0.0017, 0.0017, 0.0017),
        r: 0.00085,
        bounce: 0.15,
        most: 900,
      },
      floor,
    );
    this.hundreds = new Bits(
      {
        shape: new THREE.CapsuleGeometry(0.0016, 0.0058, 3, 6),
        r: 0.0018,
        bounce: 0.12,
        rough: 0.35,
        most: 500,
      },
      floor,
    );
    this.spread = new Spread(PLATE[0], PLATE[2], food);
    this.dropped = new Dropped(
      (x, z) => this.lies(x, z),
      () => sound.splat(0.15),
      does.ledge,
    );
    this.glow.position.set(PLATE[0], 0.17, PLATE[2]);
    this.group.add(
      this.sugar.mesh,
      this.hundreds.mesh,
      this.stream.mesh,
      this.spread.group,
      this.dropped.group,
      this.glow,
      this.sponge,
    );
  }

  /** How high whatever there is there comes: the food and what is spread on it,
   *  the plate, or the worktop. */
  lies(x: number, z: number): number {
    const on = this.food(x, z);
    return on !== null
      ? on + this.spread.over(x, z)
      : Math.hypot(x - PLATE[0], z - PLATE[2]) < 0.15
        ? 0.011
        : 0;
  }

  /** How deep what is spread on it is there. */
  spreadOn(x: number, z: number): number {
    return this.spread.over(x, z);
  }

  choose(id: string): void {
    this.tool = id;
    this.letGo();
    this.sound.clink();
  }

  get hint(): string {
    const {tool} = this;
    if (this.candles.some(c => c.lit) && tool === "candles") {
      return "Make a wish, and tap the candles to blow them out";
    }
    if (tool === "off") {
      return "Tap something to take it off, or rub to wipe it away";
    }
    return !tool
      ? "What would you like on top?"
      : tool in FRUIT || tool === "candles"
        ? "Tap where you want it"
        : tool in SPREADS
          ? "Spread it all over with the butter knife"
          : "Hold your finger down to pour it, and move about";
  }

  down(finger: Finger): void {
    this.picked = false;
    this.rubbed = 0;
    for (const one of this.candles) {
      one.flame.getWorldPosition(hit);
      if (
        one.lit &&
        this.tool !== "off" &&
        finger.ray.distanceToPoint(hit) < 0.016
      ) {
        one.lit = false;
        this.sound.whoosh();
        if (this.candles.every(c => !c.lit)) {
          this.wished = true;
          this.sound.cheer();
        }
        return;
      }
    }
    this.pressed = true;
    this.move(finger);
    const {tool, hand} = this;
    if (tool === "off") {
      this.x.x = hand.x;
      this.z.x = hand.z;
      this.x.v = this.z.v = 0;
      return;
    }
    if (!tool || this.dropped.many >= BAKERY.tops.most) {
      return;
    }
    if (tool in FRUIT) {
      this.held = FRUIT[tool].make();
      this.held.rotation.y = Math.random() * 6;
    } else if (tool === "candles") {
      const one = candle(WAXES[this.candles.length % WAXES.length]);
      this.candles.push(one);
      this.wished = false;
      this.held = one.group;
    }
    if (!(tool in SPREADS)) {
      // It is there at once. On its way over from the last place, it would be let
      // go of half way by anybody who only taps.
      for (const [s, k] of [
        [this.x, "x"],
        [this.z, "z"],
      ] as const) {
        s.x = hand[k];
        s.v = 0;
      }
    }
    if (this.held) {
      this.held.name = tool;
      this.held.position.copy(hand).setY(hand.y + BAKERY.tops.from);
      this.group.add(this.held);
      this.sound.pop();
    }
  }

  move(finger: Finger): void {
    const at = meets(finger.ray, (x, z) => this.lies(x, z));
    if (at) {
      this.hand.copy(at);
    }
    if (this.tool === "off" && this.pressed) {
      this.pickOff(finger.ray);
    }
  }

  /** Whatever is under the finger, off. What it lies on is left alone until the
   *  next time, or the chocolate would go with the strawberry. */
  private pickOff(ray: THREE.Ray): void {
    const one = this.dropped.take(ray);
    if (!one) {
      return;
    }
    this.picked = true;
    this.sound.pop();
    const k = this.candles.findIndex(c => c.group === one);
    if (k >= 0) {
      this.candles[k].lit = false;
      this.burn();
      this.candles.splice(k, 1);
    }
    if (!this.dropped.has(one.name)) {
      this.used.delete(one.name);
    }
  }
  private picked = false;
  /** Seconds that the sponge has found nothing but icing for. */
  private rubbed = 0;

  private wipe(dt: number, x: number, z: number): void {
    const {r, rubs} = BAKERY.sponge;
    const {used, does, sugar, hundreds, spread} = this;
    const runny = does.pours?.wipe(x, z, r);
    const gone = [
      sugar.take(x, z, r),
      hundreds.take(x, z, r),
      spread.wipe(x, z, r),
      does.wipe?.(x, z, r),
      runny?.lemon.any,
      runny?.chocolate.any,
    ];
    if (gone.includes(true)) {
      this.rubbed = 0;
      for (const [id, none] of [
        ["sugar", !sugar.many],
        ["sprinkles", !hundreds.many],
        ["peanut", spread.empty],
        ["nutella", spread.empty],
        ["lemon", runny?.lemon.empty],
        ["chocolate", runny?.chocolate.empty],
      ] as const) {
        if (none) {
          used.delete(id);
        }
      }
      this.sound.pouring(0.12, true);
      return;
    }
    this.rubbed += dt;
    if (this.rubbed > rubs && does.uncover?.(x, z, dt)) {
      // Whatever else was on it goes down with it.
      sugar.wake();
      hundreds.wake();
      this.dropped.settle();
      this.sound.pouring(0.12, true);
    }
  }

  up(): void {
    this.letGo();
  }

  /** It was not meant, and nothing comes of it. */
  drop(): void {
    const {held} = this;
    this.pressed = false;
    this.held = null;
    if (held) {
      this.group.remove(held);
      const k = this.candles.findIndex(c => c.group === held);
      if (k >= 0) {
        this.candles.splice(k, 1);
      }
    }
  }

  private letGo(): void {
    this.pressed = false;
    const {held, tool} = this;
    this.held = null;
    if (held && tool) {
      // Where the finger was, and not where it had got to on the way there.
      held.position.x = this.hand.x;
      held.position.z = this.hand.z;
      this.dropped.drop(held, FRUIT[tool]?.r ?? 0.004);
      this.used.add(tool);
    }
  }

  step(dt: number): void {
    this.time += dt;
    const {tool, hand, pressed, held} = this;
    const x = this.x.step(hand.x, dt);
    const z = this.z.step(hand.z, dt);
    if (held) {
      held.position.x = x;
      held.position.z = z;
      held.position.y +=
        (hand.y + BAKERY.tops.from - held.position.y) *
        (1 - Math.exp(-20 * dt));
    }
    const colour = tool ? SPREADS[tool] : undefined;
    const spread = this.spread.step(
      dt,
      colour === undefined ? null : from.set(x, this.lies(x, z), z),
      pressed,
      colour ?? 0,
    );
    if (spread && tool) {
      this.used.add(tool);
      if (Math.random() < dt * 14) {
        this.sound.splat(0.12);
      }
    }
    this.pour(dt, x, z);
    const off = tool === "off";
    this.sponge.visible = off;
    if (off) {
      const rub = pressed ? 0.25 * Math.sin(this.time * 22) : 0;
      this.sponge.position.set(x, this.lies(x, z) + (pressed ? 0 : 0.035), z);
      this.sponge.rotation.set(pressed ? 0 : -0.25, 0.4 + rub, 0);
      if (pressed && !this.picked) {
        this.wipe(dt, x, z);
      }
    }
    for (const one of [this.sugar, this.hundreds]) {
      one.step(dt);
    }
    this.dropped.step(dt);
    this.burn();
  }

  private pour(dt: number, x: number, z: number): void {
    const {tool, pressed, hand, pourers, sound} = this;
    const ice = tool?.startsWith("ice:") && this.does.cover;
    const pours =
      ice || ["lemon", "sugar", "sprinkles", "chocolate"].includes(tool ?? "");
    pourers.forEach((one, id) => (one.visible = pours && id === tool));
    this.stream.show(null);
    this.running &&= pressed;
    if (!tool || !pours) {
      return;
    }
    let one = pourers.get(tool);
    if (!one) {
      one = ice ? jug() : pourer(tool);
      pourers.set(tool, one);
      this.group.add(one);
    }
    const shakes = tool === "sugar" || tool === "sprinkles";
    const high = hand.y + (tool === "chocolate" ? 0.028 : ice ? 0.1 : 0.075);
    const t = this.time * 34;
    one.position.set(
      x,
      high +
        (pressed ? 0 : 0.03) +
        (pressed && shakes ? 0.004 * Math.sin(t) : 0),
      z,
    );
    // It leans back out of the way, as the bag does.
    one.rotation.set(-0.5, 0, pressed ? -0.45 : -0.75);
    const wide = this.squash.step(pressed && !shakes && !ice ? 0.78 : 1, dt);
    one.scale.set(wide, 1, 1);
    if (!pressed) {
      return;
    }
    const there = this.lies(x, z);
    from.set(x, high, z);
    if (ice) {
      const c = ICES[tool.slice(4)];
      this.stream.show(from, there, 0.007, c);
      sound.pouring(0.5);
      if (this.food(x, z) !== null) {
        this.does.cover!(c, dt);
        this.used.add("ice");
      }
      return;
    }
    if (this.food(x, z) !== null) {
      this.used.add(tool);
    }
    if (tool === "lemon" || tool === "chocolate") {
      this.runs(tool, x, z, there);
      return;
    }
    this.owed += dt * (tool === "sugar" ? 150 : 75);
    const broad = 0.02;
    while (this.owed > 1) {
      this.owed--;
      const a = Math.random() * 7;
      const r = Math.sqrt(Math.random()) * broad;
      hit.set(x + Math.cos(a) * r, high - 0.003, z + Math.sin(a) * r);
      going.set(
        (Math.random() - 0.5) * 0.12,
        -0.25,
        (Math.random() - 0.5) * 0.12,
      );
      if (tool === "sugar") {
        this.sugar.drop(hit, going, 0xffffff, 0.8 + Math.random() * 0.6);
      } else {
        this.hundreds.drop(
          hit,
          going,
          SPRINKLES[Math.floor(Math.random() * SPRINKLES.length)],
        );
      }
    }
    sound.pouring(0.2, true);
  }

  /** Juice or chocolate, all along the way from where it last was. */
  private runs(
    tool: "lemon" | "chocolate",
    x: number,
    z: number,
    there: number,
  ): void {
    const {last, does} = this;
    const {colour, stream} = BAKERY.sauces[tool];
    this.stream.show(from, there, stream, colour);
    this.sound.pouring(tool === "lemon" ? 0.35 : 0.2);
    if (!this.running) {
      this.running = true;
      last.set(x, z);
      does.pours?.begin(tool);
    }
    const [dx, dz] = [x - last.x, z - last.y];
    const many = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.0012));
    for (let n = 1; n <= many; n++) {
      const [px, pz] = [last.x + (dx * n) / many, last.y + (dz * n) / many];
      if (this.food(px, pz) === null) {
        continue;
      }
      const wild = tool === "lemon";
      does.pours?.land(tool, px, pz, wild ? 0.6 + 0.4 * Math.random() : 1);
      if (wild && Math.random() < 0.06) {
        // It spatters.
        const a = Math.random() * Math.PI * 2;
        const r = 0.01 + Math.random() * 0.018;
        does.pours?.land(
          tool,
          px + Math.cos(a) * r,
          pz + Math.sin(a) * r,
          0.45,
        );
      }
    }
    last.set(x, z);
  }

  private burn(): void {
    let lit = 0;
    this.candles.forEach(({flame, lit: on}, k) => {
      flame.visible = on;
      if (on) {
        lit++;
        const t = this.time * 9 + k * 2;
        flame.scale.set(
          1 + 0.08 * Math.sin(t * 1.7),
          1 + 0.14 * Math.sin(t) + 0.08 * Math.sin(t * 2.3),
          1,
        );
        flame.rotation.z = 0.1 * Math.sin(t * 0.8);
      }
    });
    const much = Math.min(8, lit) * 0.012;
    this.glow.position.y = 0.11 + this.lies(PLATE[0], PLATE[2]);
    this.glow.intensity = much * (1 + 0.1 * Math.sin(this.time * 13));
  }

  /** All of the candles at once. */
  blow(): void {
    this.candles.forEach(c => (c.lit = false));
    this.burn();
  }

  /** Nothing in the hand any more. */
  done(): void {
    this.letGo();
    this.tool = null;
    this.sponge.visible = false;
  }
}

/** To take things off with, with its soft side at nothing. */
export function sponge(): THREE.Group {
  const g = new THREE.Group();
  const line = new THREE.Shape();
  line.absarc(0.011, 0.005, 0.005, 0, Math.PI / 2, false);
  line.absarc(-0.011, 0.005, 0.005, Math.PI / 2, Math.PI, false);
  line.absarc(-0.011, -0.005, 0.005, Math.PI, Math.PI * 1.5, false);
  line.absarc(0.011, -0.005, 0.005, Math.PI * 1.5, Math.PI * 2, false);
  for (const [colour, from, tall] of [
    [0xffd54a, 0.001, 0.009],
    [0x4c9a52, 0.01, 0.003],
  ]) {
    const one = new THREE.Mesh(
      new THREE.ExtrudeGeometry(line, {depth: tall, bevelEnabled: false})
        .rotateX(-Math.PI / 2)
        .translate(0, from, 0),
      new THREE.MeshStandardMaterial({color: colour, roughness: 0.95}),
    );
    one.castShadow = true;
    g.add(one);
  }
  g.visible = false;
  return g;
}

/** The milk jug again, tipped over, with its lip at nothing. */
function jug(): THREE.Object3D {
  const g = new THREE.Group();
  const one = vessel("milk");
  one.rotation.z = 1.85;
  one.position.set(0.118, 0.008, 0);
  g.add(one);
  return g;
}
