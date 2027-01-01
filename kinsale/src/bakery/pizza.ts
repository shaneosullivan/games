import * as THREE from "three";
import {BAKERY} from "../config";
import {Bake, type Mouth} from "./bake";
import {Bits} from "./bits";
import {type Asks, type Finger, type Kit, type Pick, meets, near} from "./cook";
import {Spring} from "./food";
import {TOOLS, sponge} from "./garnish";
import {Layers} from "./layers";
import {TOPPINGS, Thrown, type Topping} from "./thrown";

// A pizza. They say which, and pour the dough out with the bag, in whatever shape
// and as big and as thick as they like. Then the sauce goes round with the back of
// a ladle, the cheese is let fall over it, for as long as they like, and the
// rest is thrown at it.

const P = BAKERY.pizza;
const STONE = 0.012;

interface Sort {
  id: string;
  art: string;
  says: string;
  /** What has to be on it to be one. */
  wants: ReadonlyArray<Topping>;
}

const SORTS: ReadonlyArray<Sort> = [
  {id: "margherita", art: "🍅", says: "Margherita", wants: []},
  {id: "pepperoni", art: "🍕", says: "Pepperoni", wants: ["pepperoni"]},
  {id: "hawaiian", art: "🍍", says: "Hawaiian", wants: ["ham", "pineapple"]},
];

const ART: Record<Topping, [string, string]> = {
  pepperoni: ["🍕", "Pepperoni"],
  pineapple: ["🍍", "Pineapple"],
  sweetcorn: ["🌽", "Sweetcorn"],
  avocado: ["🥑", "Avocado"],
  ham: ["🥓", "Ham"],
  tomatoes: ["🍅", "Tomatoes"],
  chilli: ["🌶️", "Chilli"],
  mushrooms: ["🍄", "Mushrooms"],
};

const spot = new THREE.Vector3();
const falls = new THREE.Vector3();

/** With the bottom of its bowl at nothing. */
function ladle(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({
    color: 0xd3d7da,
    roughness: 0.25,
    metalness: 0.9,
    side: THREE.DoubleSide,
  });
  const cup = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.021,
      28,
      12,
      0,
      Math.PI * 2,
      Math.PI / 2,
      Math.PI / 2,
    ).translate(0, 0.021, 0),
    steel,
  );
  cup.scale.y = 0.75;
  const arm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0024, 0.0032, 0.19, 12).translate(0, 0.095, 0),
    steel,
  );
  arm.position.set(0.019, 0.014, 0);
  arm.rotation.z = -0.42;
  const sauce = new THREE.Mesh(
    new THREE.CircleGeometry(0.0195, 28).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({
      color: 0xc02a17,
      roughness: 0.3,
      clearcoat: 0.4,
    }),
  );
  sauce.name = "sauce";
  sauce.position.y = 0.0135;
  g.add(cup, arm, sauce);
  g.traverse(one => (one.castShadow = true));
  return g;
}

export class Pizza extends Bake {
  sort: Sort | null = null;
  tool: string | null = null;
  readonly layers = new Layers();
  readonly thrown: Thrown;
  readonly strands: Bits;
  /** Everything in here is from the middle of the stone, as is the hand. */
  private readonly all = new THREE.Group();
  private readonly stone: THREE.Mesh;
  private readonly ladle = ladle();
  private readonly sponge = sponge();
  /** A topping came off, so what is under it is left alone. */
  private picked = false;
  private readonly hand = new THREE.Vector3(0, 0.02, 0);
  private readonly was = new THREE.Vector3();
  private readonly pressedAt = new THREE.Vector3();
  private readonly going2 = new THREE.Vector2();
  private readonly sx = new Spring(0, 420, 34);
  private readonly sz = new Spring(0, 420, 34);
  private readonly last = new THREE.Vector3();
  private load = 0;
  private owed = 0;
  private grated = 0;
  private sinceShown = 1;
  private sinceCounted = 1;
  private sauced = 0;
  private swept = false;

  constructor(kit: Kit) {
    super(kit, {
      wants: {},
      even: [0.95, 0.88, 0.74],
      dots: [0.95, 0.88, 0.74],
      runs: 0xf0e0bd,
      takes: P.takes,
      covers: false,
      dressed: true,
      tip: 0.03,
      says: {
        fill: "Pour the dough! Any shape, as big as you like",
        enough: "Pour the dough! Any shape, as big as you like",
        over: "That is all of the dough!",
        watch: "Watch the cheese melt through the glass",
        rises: "It is bubbling!",
        ready: "It is ready! Take it out now",
        burns: "It is burning! Take it out",
        out: "Take it out",
      },
    });
    this.stage = "mash";
    this.level = 0.75;
    this.mix.flour.value = this.mix.mixed.value = 1;
    const floor = (x: number, z: number): {y: number; on: boolean} => {
      const high = this.layers.highAt(x, z);
      return {
        y: high ?? (Math.hypot(x, z) < P.stone ? 0 : -STONE),
        on: high !== null,
      };
    };
    this.thrown = new Thrown(floor, () => kit.sound.splat(0.12));
    this.strands = new Bits(
      {
        shape: new THREE.CapsuleGeometry(0.00115, 0.011, 3, 6).rotateZ(
          Math.PI / 2,
        ),
        r: 0.0012,
        // So that it lies flat where it lands.
        bounce: 0,
        rough: 0.5,
        most: P.strands,
      },
      (x, _y, z) => floor(x, z),
    );
    this.strands.onRest = p => {
      this.layers.grate(p.x, p.z);
      this.grated++;
    };
    this.stone = new THREE.Mesh(
      new THREE.CylinderGeometry(P.stone, P.stone * 0.97, STONE - 0.001, 72),
      new THREE.MeshStandardMaterial({color: 0x8d8377, roughness: 0.85}),
    );
    this.stone.position.y = STONE / 2;
    this.stone.castShadow = this.stone.receiveShadow = true;
    this.all.position.y = STONE;
    this.ladle.visible = false;
    this.all.add(
      this.layers.group,
      this.strands.mesh,
      this.thrown.group,
      this.ladle,
      this.sponge,
    );
    this.tray.add(this.stone, this.all);
  }

  /** First, which one. */
  protected mash(): boolean {
    return this.sort !== null;
  }

  protected mashing(): Asks {
    return {
      view: "mix",
      hint: "Which pizza will you make?",
      picks: SORTS,
      level: true,
    };
  }

  protected does(id: string): boolean {
    const sort = SORTS.find(s => s.id === id);
    if (this.stage === "mash" && sort) {
      this.sort = sort;
      this.kit.sound.pop();
    } else if (id === "dress") {
      this.stage = "dress";
      this.tool = "sauce";
      this.clock = 0;
      this.kit.sound.cheer();
    } else if (this.stage === "dress") {
      this.dressUp();
      this.tool = id;
      this.kit.sound.clink();
    }
    return true;
  }

  protected mouth(x: number, z: number): Mouth {
    const r = Math.hypot(x, z);
    const k = Math.min(1, (P.reach - 0.022) / Math.max(1e-4, r));
    const high = (this.layers.highAt(x * k, z * k) ?? 0) + STONE;
    // It is kept to the stone, and above however high that has got.
    return {x: x * k, z: z * k, down: high, up: high - STONE, in: true};
  }

  protected pipe(x: number, z: number, dt: number): void {
    this.layers.pour(x, z, P.pours * dt);
  }

  protected get filled() {
    const {poured} = this.layers;
    return {any: poured > 4e-5, all: false, over: this.used >= 1};
  }

  protected get used(): number {
    return this.layers.poured / P.most;
  }

  private aim(finger: Finger): void {
    const {tray, hand} = this;
    const at = meets(finger.ray, (x, z) => {
      const [a, b] = [x - tray.position.x, z - tray.position.z];
      return STONE + (this.layers.highAt(a, b) ?? 0);
    });
    if (at) {
      hand.copy(at).sub(tray.position);
      hand.y -= STONE;
    }
  }

  protected dressDown(finger: Finger): void {
    const {tool, hand} = this;
    this.aim(finger);
    this.was.copy(hand);
    this.pressedAt.copy(hand);
    this.going2.set(0, 0);
    if (TOPPINGS.includes(tool as Topping)) {
      this.thrown.take(tool as Topping, hand);
      this.kit.sound.pop();
    } else if (tool === "sauce" || tool === "off") {
      this.picked = tool === "off" && this.takeOff();
      this.load = P.load;
      this.last.copy(hand);
      // Not all the way from wherever it was put down.
      for (const [s, k] of [
        [this.sx, "x"],
        [this.sz, "z"],
      ] as const) {
        s.x = hand[k];
        s.v = 0;
      }
    }
  }

  protected dressMove(finger: Finger): void {
    this.aim(finger);
    if (this.tool === "off" && this.pressed && this.takeOff()) {
      this.picked = true;
    }
  }

  private takeOff(): boolean {
    const any = this.thrown.off(this.hand.x, this.hand.z);
    if (any) {
      this.kit.sound.pop();
    }
    return any;
  }

  private wipe(x: number, z: number): void {
    const {r} = BAKERY.sponge;
    const bits = this.strands.take(x, z, r);
    if (this.layers.wipe(x, z, r) || bits) {
      this.kit.sound.pouring(0.12, true);
      if (this.layers.cover("cheese") < 0.05) {
        this.grated = 0;
      }
    }
  }

  protected dressUp(): void {
    const {going2, hand, pressedAt} = this;
    if (Math.hypot(hand.x - pressedAt.x, hand.z - pressedAt.z) < P.taps) {
      // That was a tap, and no finger is quite still for one.
      this.thrown.put();
      return;
    }
    const fast = going2.length();
    const k = fast > P.throws ? P.throws / fast : 1;
    this.thrown.toss(going2.x * k, going2.y * k);
  }

  protected dress(dt: number): void {
    const {tool, hand, pressed, was, going2, layers, kit} = this;
    const soon = 1 - Math.exp(-dt / 0.05);
    going2.x += ((hand.x - was.x) / dt - going2.x) * soon;
    going2.y += ((hand.z - was.z) / dt - going2.y) * soon;
    was.copy(hand);
    const x = this.sx.step(hand.x, dt);
    const z = this.sz.step(hand.z, dt);
    this.ladle.visible = tool === "sauce";
    this.sponge.visible = tool === "off";
    if (tool === "off") {
      const high = layers.highAt(x, z) ?? 0;
      this.sponge.position.set(x, high + (pressed ? 0 : 0.035), z);
      this.sponge.rotation.y =
        0.4 + (pressed ? 0.25 * Math.sin(this.clock * 22) : 0);
      if (pressed && !this.picked) {
        this.wipe(x, z);
      }
    }
    if (tool === "sauce") {
      spot.set(x, layers.highAt(x, z) ?? 0, z);
      this.ladle.position.copy(spot);
      this.ladle.position.y += pressed ? 0.001 : 0.04;
      this.ladle.rotation.set(-0.25, -0.35, 0);
      const full = pressed ? this.load / P.load : 1;
      const sauce = this.ladle.getObjectByName("sauce")!;
      sauce.visible = full > 0.03;
      sauce.position.y = 0.004 + 0.0095 * full;
      sauce.scale.setScalar(0.55 + 0.45 * Math.sqrt(full));
      if (pressed) {
        const left = layers.ladle(this.last, spot, this.load);
        if (left < this.load && Math.random() < dt * 9) {
          kit.sound.splat(0.14);
        }
        this.load = left;
      }
      this.last.copy(spot);
    } else if (tool === "cheese" && pressed) {
      this.owed += P.grates * dt;
      while (this.owed > 1) {
        this.owed--;
        const a = Math.random() * 7;
        const r = Math.sqrt(Math.random()) * 0.027;
        spot.set(
          x + Math.cos(a) * r,
          hand.y + 0.075 + Math.random() * 0.02,
          z + Math.sin(a) * r,
        );
        falls.set(
          this.sx.v * 0.25 + (Math.random() - 0.5) * 0.14,
          -0.1,
          this.sz.v * 0.25 + (Math.random() - 0.5) * 0.14,
        );
        this.strands.drop(
          spot,
          falls,
          Math.random() < 0.5 ? 0xfff3c4 : 0xfbe39a,
          0.8 + Math.random() * 0.5,
        );
      }
      kit.sound.pouring(0.12, true);
    }
    this.thrown.step(dt, hand);
  }

  protected dressing(): Asks {
    const {tool, sort, thrown} = this;
    this.sinceCounted += 1;
    if (this.sinceCounted > 30) {
      this.sinceCounted = 0;
      this.sauced = this.layers.cover("sauce");
    }
    const wants = sort!.wants.filter(t => thrown.many(t) === 0);
    const own = [
      ...sort!.wants,
      ...TOPPINGS.filter(t => !sort!.wants.includes(t)),
    ];
    const tools: Array<Pick> = [
      {id: "sauce", art: "🥫", says: "Tomato sauce"},
      {
        id: "cheese",
        art: "🧀",
        says: this.grated > P.enough ? "Extra cheese" : "Cheese",
      },
      ...own.map(id => ({id, art: ART[id][0], says: ART[id][1]})),
      {id: "off", ...TOOLS.off},
    ];
    return {
      view: "tins",
      lift: P.lift,
      hint:
        tool === "sauce"
          ? this.sauced > 0.55
            ? "Lovely! Now the cheese"
            : "Spread the sauce all over with the ladle"
          : tool === "cheese"
            ? this.grated > P.enough && wants.length
              ? "Now throw on the toppings!"
              : "Hold your finger down to drop the cheese"
            : tool === "off"
              ? "Tap something to take it off, or rub to wipe it away"
              : "Tap where you want it, or throw it at the pizza!",
      picks: [{id: "bake", art: "🔥", says: "Into the oven"}],
      tools,
      tool,
    };
  }

  protected rising(_rise: number, dt: number): void {
    const {stage, layers} = this;
    const done = this.look.done.value;
    if (stage === "mash" || stage === "top") {
      return;
    }
    if (stage !== "dress") {
      this.ladle.visible = this.sponge.visible = false;
    }
    this.strands.step(dt);
    layers.step(dt, {
      dough: stage === "fill" || stage === "dress",
      cheese: stage === "bake" && done < 1 ? 3e-5 : 0,
    });
    if (stage === "in" && !this.swept && this.clock > 0.5) {
      this.swept = true;
      this.thrown.sweep();
    }
    // Thirty times a second is as often as anybody can see it change.
    this.sinceShown += dt;
    if (this.sinceShown > 1 / 30) {
      this.sinceShown = 0;
      layers.show(done);
      if (stage === "bake") {
        this.thrown.bake(done);
        // All of it runs together.
        const melts = THREE.MathUtils.smoothstep(done, 0.15, 0.6);
        this.strands.shrink(1 - melts);
      }
    }
  }

  protected served(): void {
    this.tray.remove(this.stone);
    this.all.position.y = 0;
    this.kit.sound.cheer();
  }

  protected tops() {
    return {hint: "Look at that! Your own pizza", tools: []};
  }

  protected on(x: number, z: number): number | null {
    return this.layers.highAt(x, z);
  }

  protected readonly inside = 0xf3e2b8;

  protected marks() {
    const {layers, thrown, sort} = this;
    const wants = sort!.wants;
    return [
      {says: "Baked just right", got: near(this.baked, 1, 0.75)},
      {
        says: "Sauce all over",
        got: Math.min(1, layers.cover("sauce") / 0.6),
      },
      {
        says: "Plenty of cheese",
        got: Math.min(1, layers.cover("cheese") / 0.5),
      },
      ...wants.map(t => ({
        says: ART[t][1],
        got: Math.min(1, thrown.many(t) / P.pieces),
      })),
    ];
  }

  dispose(): void {
    super.dispose();
    this.layers.dispose();
  }
}
