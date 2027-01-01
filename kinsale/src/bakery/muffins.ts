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
import {Spring, Stream, cooks} from "./food";

// Six lemon leaf muffins. Everything is picked up and held over the bowl, and
// tips out for as long as it is there; then it is stirred with a finger, poured
// into the cases, and put in the oven, where each of them rises by how much was
// put in it. Last of all they are iced.

const M = BAKERY.muffins;
const BOWL = [-1.0, 0.03] as const;
const WIDE = 0.115;
const DEEP = 0.1;
const TINS = BAKERY.views.tins.at;
const OVEN = BAKERY.views.oven.at;
const PLATE = BAKERY.views.plate.at;

type What = keyof typeof M.wants;

const KINDS: Record<
  What,
  {says: string; colour: number; x: number; z: number; rate: number}
> = {
  flour: {says: "Flour", colour: 0xfffaf0, x: -1.3, z: -0.15, rate: 90},
  sugar: {says: "Sugar", colour: 0xffffff, x: -1.15, z: -0.21, rate: 90},
  butter: {says: "Butter", colour: 0xf6d45c, x: -1.0, z: -0.22, rate: 7},
  milk: {says: "Milk", colour: 0xfdfdf8, x: -0.85, z: -0.21, rate: 90},
  berries: {says: "Blueberries", colour: 0x2f3b78, x: -0.7, z: -0.15, rate: 12},
};
const ALL = Object.keys(KINDS) as Array<What>;

const hit = new THREE.Vector3();
const from = new THREE.Vector3();
const going = new THREE.Vector3();
const OVER = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const TABLE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

const turned = (
  rows: ReadonlyArray<readonly [number, number]>,
  how: THREE.MeshStandardMaterialParameters,
  sides = 40,
): THREE.Mesh => {
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(
      rows.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)),
      sides,
    ),
    new THREE.MeshStandardMaterial({
      roughness: 0.4,
      side: THREE.DoubleSide,
      ...how,
    }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

/** What each thing comes in, standing on its foot. */
function vessel(what: What): THREE.Group {
  const g = new THREE.Group();
  if (what === "milk") {
    g.add(
      turned(
        [
          [0, 0],
          [0.032, 0],
          [0.041, 0.03],
          [0.036, 0.07],
          [0.026, 0.095],
          [0.032, 0.115],
        ],
        {color: 0xdfe9ef, roughness: 0.2},
      ),
    );
    const arm = new THREE.Mesh(
      new THREE.TorusGeometry(0.026, 0.005, 8, 18, Math.PI),
      new THREE.MeshStandardMaterial({color: 0xdfe9ef, roughness: 0.2}),
    );
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-0.034, 0.06, 0);
    g.add(arm);
  } else if (what === "butter") {
    g.add(
      turned(
        [
          [0, 0],
          [0.05, 0],
          [0.056, 0.008],
        ],
        {color: 0xf3efe6},
      ),
    );
    for (let k = 0; k < 4; k++) {
      const pat = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.028, 0.034),
        new THREE.MeshStandardMaterial({color: 0xf6d45c, roughness: 0.45}),
      );
      pat.position.set(-0.027 + k * 0.018, 0.02, 0);
      pat.castShadow = true;
      g.add(pat);
    }
  } else {
    const colour = {flour: 0x8fae8b, sugar: 0xe7c6a0, berries: 0xf0ead8}[what];
    g.add(
      turned(
        [
          [0, 0],
          [0.034, 0],
          [0.046, 0.05],
          [0.05, 0.062],
          [0.046, 0.06],
          [0.04, 0.045],
        ],
        {color: colour, roughness: 0.3},
      ),
    );
    const heap = new THREE.Mesh(
      new THREE.SphereGeometry(0.043, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: KINDS[what].colour,
        roughness: 0.9,
      }),
    );
    heap.scale.y = 0.42;
    heap.position.y = 0.05;
    if (what === "berries") {
      for (let k = 0; k < 22; k++) {
        const one = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.0085, 2),
          heap.material,
        );
        const a = k * 2.4;
        const r = 0.038 * Math.sqrt(k / 22);
        one.position.set(Math.cos(a) * r, 0.07 - r * 0.35, Math.sin(a) * r);
        g.add(one);
      }
    }
    g.add(heap);
  }
  return g;
}

interface Thing {
  what: What;
  group: THREE.Group;
  home: THREE.Vector3;
  tip: number;
  in: number;
  owed: number;
}

/** One muffin, in its case. */
class Muffin {
  readonly group = new THREE.Group();
  full = 0;
  readonly hop = new Spring(1, 420, 11);
  iced = 0;
  private readonly top: THREE.Mesh;
  private readonly ice: THREE.Mesh;

  constructor(
    readonly x: number,
    readonly z: number,
    top: THREE.Material,
    ice: THREE.Material,
  ) {
    const rows: Array<[number, number]> = [
      [0, 0.001],
      [0.024, 0.001],
      [0.033, 0.036],
    ];
    const paper = turned(rows, {color: 0xf7f2e4, roughness: 0.9}, 48);
    const at = paper.geometry.getAttribute("position");
    for (let k = 0; k < at.count; k++) {
      // In pleats.
      const t = Math.atan2(at.getZ(k), at.getX(k));
      const by = 1 + 0.035 * Math.cos(t * 24);
      at.setX(k, at.getX(k) * by);
      at.setZ(k, at.getZ(k) * by);
    }
    paper.geometry.computeVertexNormals();
    this.top = new THREE.Mesh(
      new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      top,
    );
    this.top.castShadow = true;
    // A swirl, wound up to a point.
    const line = new THREE.CatmullRomCurve3(
      Array.from({length: 40}, (_, k) => {
        const s = k / 39;
        const a = s * Math.PI * 2 * 3.2;
        const r = 0.0235 * (1 - s) ** 0.8;
        return new THREE.Vector3(
          Math.cos(a) * r,
          0.004 + 0.032 * s,
          Math.sin(a) * r,
        );
      }),
    );
    this.ice = new THREE.Mesh(
      new THREE.TubeGeometry(line, 110, 0.0088, 9),
      ice,
    );
    this.ice.castShadow = true;
    this.ice.visible = false;
    this.group.add(paper, this.top, this.ice);
    this.group.position.set(x, 0, z);
    this.top.rotation.y = x * 90 + z * 50;
  }

  get swirl(): number {
    return 0.8 + this.wide * 6;
  }

  /** How high the top of it is, in the middle. */
  high = 0;
  wide = 0;

  show(rise: number, dt: number): void {
    const {full, top, ice} = this;
    top.visible = full > 0.02;
    const level = 0.004 + 0.032 * Math.min(1, full);
    // It comes up by how much there is of it, and out over the edge if that is
    // too much.
    const dome = 0.0015 + (0.006 + 0.027 * full) * rise;
    const wide =
      (0.024 + 0.009 * Math.min(1, full)) * 0.99 +
      (0.004 + 0.011 * Math.max(0, full - 0.7)) * rise;
    const lifted = level + 0.012 * rise * full;
    top.position.y = lifted;
    top.scale.set(wide, dome, wide);
    this.high = lifted + dome;
    this.wide = wide;
    const squash = this.hop.step(1, dt);
    this.group.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    ice.visible = this.iced > 0;
    ice.position.y = this.high - 0.007;
    ice.scale.setScalar(Math.max(0.01, this.iced) * this.swirl);
  }
}

type Stage =
  "tip" | "stir" | "fill" | "ready" | "in" | "bake" | "out" | "ice" | "done";

const ICES: Record<string, number> = {
  lemon: 0xfbe98a,
  pink: 0xf7a8c4,
  chocolate: 0x5a2d18,
};
const SPRINKLES = [0xe8453c, 0xf2b632, 0x3fa9dd, 0x5dbb63, 0xee6fae, 0xffffff];

export class Muffins implements Cook {
  readonly group = new THREE.Group();
  dish: Dish | null = null;
  asks: Asks = {view: "mix", hint: ""};
  stage: Stage = "tip";
  readonly things: Array<Thing>;
  readonly all: Array<Muffin> = [];
  /** The oven's door and its light: the kitchen shows them. */
  readonly oven = {open: 0, lit: 0};
  private held: Thing | null = null;
  private readonly at = new THREE.Vector3();
  private readonly powder: Bits;
  private readonly lumps: Bits;
  private readonly bits: Bits;
  private readonly stream = new Stream(0xfdfdf8);
  private readonly mix = {
    mixed: {value: 0},
    turned: {value: 0},
    flour: {value: 0},
    milk: {value: 0},
    butter: {value: 0},
    berries: {value: 0},
  };
  private readonly look = {done: {value: 0}, seed: {value: 3}};
  private readonly surface: THREE.Mesh;
  private readonly spoon = new THREE.Group();
  private readonly tray = new THREE.Group();
  private readonly ice: THREE.MeshPhysicalMaterial;
  private stirring: {x: number; z: number} | null = null;
  private readonly spoonAt = new THREE.Vector2(0.05, 0);
  private wound = 0;
  private level = 0;
  private pouring = false;
  private clock = 0;
  private baked = 0;
  private icing = -1;
  private sprinkling = 0;
  private decorated = 0;
  private slops = 0;
  private finish = false;

  constructor(private readonly kit: Kit) {
    const {group} = this;
    this.things = ALL.map(what => {
      const {x, z} = KINDS[what];
      const one = vessel(what);
      const home = new THREE.Vector3(x, 0, z);
      one.position.copy(home);
      group.add(one);
      return {what, group: one, home, tip: 0, in: 0, owed: 0};
    });
    const bowl = turned(
      [
        [0, 0],
        [0.055, 0],
        [0.058, 0.006],
        [0.1, 0.045],
        [WIDE + 0.004, DEEP],
        [WIDE + 0.008, DEEP + 0.004],
        [WIDE - 0.001, DEEP + 0.002],
        [0.095, 0.05],
        [0.05, 0.012],
        [0, 0.01],
      ],
      {color: 0xe9dfc9, roughness: 0.25},
      64,
    );
    bowl.position.set(BOWL[0], 0, BOWL[1]);
    const batter = cooks(
      /* glsl */ `
      vec2 q = vFood - 0.5;
      float r1 = length(q) * 2.0;
      // It all goes round with the spoon, and is wound up further in; but only so
      // far, or it would be finer than can be drawn.
      vec2 whole = mat2(cos(turned), -sin(turned), sin(turned), cos(turned)) * q;
      float w = turned + clamp(turned, -3.0, 3.0) * (1.1 - r1) * 1.7;
      q = mat2(cos(w), -sin(w), sin(w), cos(w)) * q;
      float n = fMany(q * 9.0 + 4.0);
      float m = fMany(q * 7.0 + 11.0);
      vec3 even = vec3(0.96, 0.86, 0.6);
      vec3 raw = vec3(0.985, 0.97, 0.93);
      raw = mix(raw, vec3(0.99, 0.985, 0.97), flour * step(0.5, n));
      raw = mix(raw, vec3(0.92, 0.9, 0.85), milk * smoothstep(0.52, 0.6, m));
      raw = mix(raw, vec3(0.98, 0.8, 0.3), butter * smoothstep(0.6, 0.64, fMany(q * 11.0 + 21.0)));
      float streak = smoothstep(0.35, 0.65, n);
      c = mix(mix(raw, even, mixed * streak), even, mixed * mixed);
      c *= 1.0 - 0.13 * (1.0 - mixed) * smoothstep(0.4, 0.7, m);
      c *= 1.0 + 0.07 * mixed * sin(r1 * 20.0 + atan(whole.y, whole.x) * 2.0);
      vec2 cell = floor(whole * 15.0), in1 = fract(whole * 15.0) - 0.5;
      float one = fHash(cell + 2.0);
      float berry = step(one, berries * 0.3) * (1.0 - smoothstep(0.28, 0.36, length(in1)));
      c = mix(c, vec3(0.16, 0.18, 0.42), berry);`,
      this.mix,
      {roughness: 0.45},
    );
    this.surface = new THREE.Mesh(
      new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
      batter.material,
    );
    this.surface.receiveShadow = true;
    this.surface.position.set(BOWL[0], 0, BOWL[1]);

    const wood = new THREE.MeshStandardMaterial({
      color: 0xc79155,
      roughness: 0.6,
    });
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0065, 0.22, 10),
      wood,
    );
    stick.position.y = 0.12;
    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.021, 20, 12), wood);
    scoop.scale.set(1, 1.35, 0.35);
    stick.castShadow = scoop.castShadow = true;
    this.spoon.add(stick, scoop);
    this.spoon.visible = false;

    this.ice = new THREE.MeshPhysicalMaterial({
      color: ICES.lemon,
      roughness: 0.35,
      clearcoat: 0.35,
    });
    this.makeTray();

    const floor = (x: number, _y: number, z: number) => this.under(x, z);
    this.powder = new Bits(
      {
        shape: new THREE.IcosahedronGeometry(0.0026, 0),
        r: 0.0026,
        bounce: 0,
        rough: 1,
        most: 340,
      },
      floor,
    );
    this.lumps = new Bits(
      {
        shape: new THREE.IcosahedronGeometry(0.0085, 2),
        r: 0.0085,
        bounce: 0.35,
        most: 30,
      },
      floor,
    );
    this.bits = new Bits(
      {
        shape: new THREE.CapsuleGeometry(0.0016, 0.0058, 3, 6),
        r: 0.0018,
        bounce: 0.12,
        rough: 0.35,
        most: 420,
      },
      floor,
    );
    group.add(
      bowl,
      this.surface,
      this.spoon,
      this.tray,
      this.stream.mesh,
      this.powder.mesh,
      this.lumps.mesh,
      this.bits.mesh,
    );
  }

  private makeTray(): void {
    const {tray, look} = this;
    const top = cooks(
      /* glsl */ `
      float n = fMany(vFood * vec2(26.0, 9.0) + seed);
      float crown = vFood.y;
      c = mix(vec3(0.96, 0.86, 0.6), vec3(0.93, 0.72, 0.36), smoothstep(0.35, 0.8, done));
      float brown = smoothstep(0.45, 1.15, done + (crown - 0.6) * 0.5 + (n - 0.5) * 0.7);
      c = mix(c, vec3(0.66, 0.36, 0.12), brown * 0.85);
      c = mix(c, vec3(0.06, 0.04, 0.03), smoothstep(1.6, 2.4, done + (n - 0.5) * 0.8 + crown * 0.3));
      vec2 p = vFood * vec2(16.0, 6.0);
      float one = fHash(floor(p) + 5.0);
      float berry = step(one, 0.14) * (1.0 - smoothstep(0.26, 0.4, length(fract(p) - 0.5)));
      c = mix(c, vec3(0.15, 0.13, 0.36), berry * 0.9);`,
      look,
      {roughness: 0.7},
    ).material;
    const steel = new THREE.MeshStandardMaterial({
      color: 0x8b9096,
      roughness: 0.35,
      metalness: 0.9,
      side: THREE.DoubleSide,
    });
    // A tray with six holes in it, and a cup under each.
    const plate = new THREE.Shape();
    const [w, d] = [0.14, 0.095];
    plate.moveTo(-w, -d);
    plate.lineTo(w, -d);
    plate.lineTo(w, d);
    plate.lineTo(-w, d);
    for (let k = 0; k < 6; k++) {
      const x = ((k % 3) - 1) * 0.086;
      const z = (k < 3 ? -1 : 1) * 0.044;
      const hole = new THREE.Path();
      hole.absarc(x, z, 0.0345, 0, Math.PI * 2, true);
      plate.holes.push(hole);
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0345, 0.027, 0.034, 32, 1, true),
        steel,
      );
      cup.position.set(x, 0.017, z);
      const one = new Muffin(x, z, top, this.ice);
      this.all.push(one);
      tray.add(cup, one.group);
    }
    const sheet = new THREE.Mesh(
      new THREE.ExtrudeGeometry(plate, {
        depth: 0.002,
        bevelEnabled: false,
        curveSegments: 24,
      }).rotateX(Math.PI / 2),
      steel,
    );
    sheet.position.y = 0.0345;
    sheet.castShadow = sheet.receiveShadow = true;
    tray.add(sheet);
    tray.position.set(...this.shelf);
  }

  /** Where the tray waits until it is wanted: further along the worktop. */
  private readonly shelf = [-0.58, 0, 0.0] as const;

  private under(x: number, z: number) {
    const {stage, tray} = this;
    if (stage === "ice" || stage === "done") {
      for (const m of this.all) {
        const [dx, dz] = [
          x - tray.position.x - m.group.position.x,
          z - tray.position.z - m.group.position.z,
        ];
        const r = Math.hypot(dx, dz);
        if (m.iced) {
          // Up the swirl, as it was wound.
          const big = m.iced * m.swirl;
          if (r < 0.031 * big) {
            const up = Math.max(0, 1 - (r / big / 0.0235) ** 1.25);
            return {
              y: m.high + tray.position.y - 0.003 + big * (0.007 + 0.032 * up),
            };
          }
        }
        const {wide} = m;
        if (r < wide) {
          const k = 0.5 / wide;
          return {
            y: m.high + tray.position.y - 0.01 * (r / wide) ** 2,
            nx: dx * k,
            nz: dz * k,
          };
        }
      }
      return Math.hypot(x - PLATE[0], z - PLATE[2]) < 0.15
        ? {y: 0.011}
        : {y: 0};
    }
    const r = Math.hypot(x - BOWL[0], z - BOWL[1]);
    if (r < WIDE) {
      return {y: this.levelAt(), eats: true};
    }
    return {y: 0};
  }

  private levelAt(): number {
    return 0.012 + 0.066 * Math.min(1, this.level);
  }

  down(finger: Finger): void {
    if (this.stage === "tip") {
      const far = (t: Thing): number =>
        finger.ray.distanceToPoint(hit.copy(t.group.position).setY(0.05));
      const left = this.things.filter(t => t.in < 1);
      left.sort((a, b) => far(a) - far(b));
      if (left[0] && far(left[0]) < 0.085) {
        this.held = left[0];
        this.kit.sound.clink();
      }
    } else if (this.stage === "fill") {
      this.pouring = true;
    } else if (this.stage === "ice" && this.icing < 0) {
      // They are soft: a poke, and it springs back.
      const on = finger.ray.intersectPlane(TABLE, hit);
      const one =
        on &&
        this.all.find(
          m =>
            Math.hypot(
              on.x - this.tray.position.x - m.group.position.x,
              on.z + 0.02 - this.tray.position.z - m.group.position.z,
            ) < 0.045,
        );
      if (one) {
        one.hop.v = -7;
        this.kit.sound.pop();
      }
    }
    this.move(finger);
  }

  move(finger: Finger): void {
    if (this.held) {
      OVER.constant = -BOWL[1];
      if (finger.ray.intersectPlane(OVER, hit)) {
        this.at.set(hit.x, Math.max(0.02, hit.y), BOWL[1]);
      }
    } else if (this.stage === "stir") {
      TABLE.constant = -this.levelAt();
      if (finger.ray.intersectPlane(TABLE, hit)) {
        const [x, z] = [hit.x - BOWL[0], hit.z - BOWL[1]];
        const k = Math.min(1, 0.078 / Math.max(1e-4, Math.hypot(x, z)));
        this.stirring = {x: x * k, z: z * k};
      }
    } else if (this.stage === "fill") {
      TABLE.constant = -0.035;
      if (finger.ray.intersectPlane(TABLE, hit)) {
        this.at.set(hit.x, 0.17, hit.z);
      }
    }
  }

  up(): void {
    this.held = null;
    this.stirring = null;
    this.pouring = false;
  }

  pick(id: string): void {
    const {kit} = this;
    if (id === "bake") {
      this.stage = "in";
      this.clock = 0;
      kit.sound.whoosh();
    } else if (id === "out") {
      this.stage = "out";
      this.clock = 0;
      this.baked = this.look.done.value;
      kit.sound.ding();
    } else if (id in ICES) {
      this.ice.color.set(ICES[id]);
      this.icing = 0;
      this.decorated |= 1;
      this.bits.clear();
    } else if (id === "sprinkles") {
      this.sprinkling = 130;
      this.decorated |= 2;
    } else if (id === "eat") {
      this.finish = true;
      this.clock = 0;
    }
  }

  step(dt: number): void {
    this.clock += dt;
    const {stage} = this;
    this.carry(dt);
    if (stage === "stir") {
      this.stir(dt);
    } else if (stage === "fill") {
      this.fill(dt);
    } else if (!["tip"].includes(stage)) {
      this.spoon.visible = false;
      this.stream.show(null);
    }
    this.bake(dt);
    this.decorate(dt);
    const rise = THREE.MathUtils.smoothstep(this.look.done.value, 0.12, 0.85);
    this.all.forEach(m => m.show(rise, dt));
    this.powder.step(dt);
    this.lumps.step(dt);
    this.bits.step(dt);
    const {surface} = this;
    const y = this.levelAt();
    surface.visible = this.level > 0.01;
    surface.position.y = y;
    surface.scale.setScalar(
      0.05 + (WIDE - 0.056) * Math.min(1, (y / DEEP) ** 0.55),
    );
    this.tell();
  }

  /** Whatever is in the hand goes with it, and tips once it is over the bowl. */
  private carry(dt: number): void {
    let poured = false;
    for (const thing of this.things) {
      const {group, home, what} = thing;
      const mine = this.held === thing;
      const to = mine ? this.at : home;
      const soon = 1 - Math.exp(-(mine ? 18 : 7) * dt);
      const off = group.position.x - BOWL[0];
      // Tipped from whichever side it was brought in from.
      const side = home.x <= BOWL[0] ? -1 : 1;
      const over = mine && Math.abs(off) < 0.16 && this.at.y > DEEP * 0.7;
      const y = over ? Math.max(to.y, DEEP + 0.075) : to.y;
      group.position.x +=
        ((over ? BOWL[0] + side * 0.07 : to.x) - group.position.x) * soon;
      group.position.y += (y - group.position.y) * soon;
      group.position.z += (to.z - group.position.z) * soon;
      const tips = over && thing.in < 1 ? 1.95 : 0;
      thing.tip += (tips - thing.tip) * (1 - Math.exp(-6 * dt));
      group.rotation.z = side * thing.tip;
      if (thing.tip < 1.15 || !over) {
        continue;
      }
      // Out over the edge of it.
      const {colour, rate} = KINDS[what];
      const reach = what === "milk" ? 0.1 : 0.05;
      from.set(
        group.position.x - side * reach * Math.sin(thing.tip) * 0.95,
        group.position.y + reach * Math.cos(thing.tip) + 0.01,
        BOWL[1],
      );
      const much = dt / (what === "butter" ? 0.7 : 1.5);
      thing.in = Math.min(1, thing.in + much);
      this.level += much * M.wants[what];
      if (what === "milk") {
        poured = true;
        this.stream.show(from, this.levelAt(), 0.005, colour);
        this.kit.sound.pouring(0.7);
      } else {
        thing.owed += rate * dt;
        while (thing.owed > 1) {
          thing.owed--;
          going.set(
            -side * 0.1 + (Math.random() - 0.5) * 0.22,
            -0.1,
            (Math.random() - 0.5) * 0.22,
          );
          const big = what === "butter" ? 1.5 : 1;
          (what === "flour" || what === "sugar"
            ? this.powder
            : this.lumps
          ).drop(from, going, colour, (0.7 + Math.random() * 0.6) * big);
        }
        if (what === "flour" || what === "sugar") {
          this.kit.sound.pouring(0.25, true);
        } else if (Math.random() < dt * 12) {
          this.kit.sound.pop();
        }
      }
      if (what in this.mix) {
        this.mix[what as "flour"].value = thing.in;
      }
      if (thing.in >= 1) {
        this.held = null;
        this.kit.sound.clink();
        if (this.things.every(t => t.in >= 1)) {
          this.stage = "stir";
          this.clock = 0;
        }
      }
    }
    if (this.stage === "tip" && !poured) {
      this.stream.show(null);
    }
  }

  private stir(dt: number): void {
    const {spoon, spoonAt, stirring, mix} = this;
    spoon.visible = true;
    const was = Math.atan2(spoonAt.y, spoonAt.x);
    const [px, pz] = [spoonAt.x, spoonAt.y];
    if (stirring) {
      // The batter is thick, and the spoon is a little behind the finger.
      const soon = 1 - Math.exp(-14 * dt);
      spoonAt.x += (stirring.x - spoonAt.x) * soon;
      spoonAt.y += (stirring.z - spoonAt.y) * soon;
    }
    const now = Math.atan2(spoonAt.y, spoonAt.x);
    const turn = Math.atan2(Math.sin(now - was), Math.cos(now - was));
    const fast = Math.hypot(spoonAt.x - px, spoonAt.y - pz) / dt;
    const r = spoonAt.length();
    // It goes round after the spoon, and then slows down.
    this.wound +=
      (turn * Math.min(1, r / 0.03) - this.wound) * (1 - Math.exp(-4 * dt));
    mix.turned.value += this.wound * 0.35;
    mix.mixed.value = Math.min(
      1,
      mix.mixed.value + (fast * dt) / (0.055 * Math.PI * 2 * M.stirs),
    );
    spoon.position.set(
      BOWL[0] + spoonAt.x,
      this.levelAt(),
      BOWL[1] + spoonAt.y,
    );
    spoon.rotation.set(-0.35 + spoonAt.y * 2, 0, -0.25 - spoonAt.x * 3.2);
    if (fast > 0.1) {
      this.kit.sound.pouring(Math.min(0.5, fast * 0.5), true);
    }
    // Any quicker than that and it is over the side.
    if (fast > 1.15 && Math.random() < dt * 30) {
      this.slops++;
      from.set(spoon.position.x, DEEP + 0.01, spoon.position.z);
      going.set(spoonAt.x * 9, 0.75, spoonAt.y * 9);
      this.powder.drop(from, going, 0xf6dba0, 1.9);
    }
    if (mix.mixed.value >= 1) {
      this.stage = "fill";
      this.clock = 0;
      this.stirring = null;
      this.at.set(TINS[0], 0.17, TINS[2]);
      this.kit.sound.cheer();
    }
  }

  private fill(dt: number): void {
    const {tray, all} = this;
    this.spoon.visible = false;
    // The bowl goes to one side and the tray comes in front of them.
    const t = THREE.MathUtils.smoothstep(this.clock, 0, 0.9);
    this.shift(t);
    if (!this.pouring || this.clock < 0.8) {
      this.stream.show(null);
      return;
    }
    const [x, z] = [this.at.x - tray.position.x, this.at.z - tray.position.z];
    const one = all.find(m => Math.hypot(x - m.x, z - m.z) < 0.04);
    const down = one ? 0.004 + 0.032 * Math.min(1, one.full) : 0.036;
    this.stream.show(
      one
        ? from.set(tray.position.x + one.x, 0.19, tray.position.z + one.z)
        : this.at,
      down,
      0.0062,
      0xf4dc9c,
    );
    this.kit.sound.pouring(0.45);
    if (one) {
      one.full = Math.min(1.25, one.full + dt / M.fills);
    } else if (Math.random() < dt * 60) {
      from.copy(this.at);
      this.slops += 0.2;
      this.splat(
        from.x + (Math.random() - 0.5) * 0.02,
        from.z + (Math.random() - 0.5) * 0.02,
      );
    }
  }

  /** What has missed the cases lies on the tray. */
  private splat(x: number, z: number): void {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.005 + Math.random() * 0.004, 10, 6),
      new THREE.MeshStandardMaterial({color: 0xf4dc9c, roughness: 0.4}),
    );
    m.scale.y = 0.3;
    m.position.set(x - this.tray.position.x, 0.036, z - this.tray.position.z);
    if (
      Math.abs(m.position.x) < 0.14 &&
      Math.abs(m.position.z) < 0.095 &&
      this.tray.children.length < 70
    ) {
      this.tray.add(m);
    }
  }

  private shift(t: number): void {
    const {tray, surface, group} = this;
    const bowl = group.children[ALL.length];
    bowl.position.x = BOWL[0] - 0.36 * t;
    bowl.position.z = BOWL[1] - 0.05 * t;
    surface.position.x = bowl.position.x;
    surface.position.z = bowl.position.z;
    tray.position.set(
      this.shelf[0] + (TINS[0] - this.shelf[0]) * t,
      0,
      this.shelf[2] + (TINS[2] - this.shelf[2]) * t,
    );
    if (t < 1) {
      this.powder.clear();
      this.lumps.clear();
    }
  }

  private bake(dt: number): void {
    const {stage, tray, oven, clock} = this;
    const s = THREE.MathUtils.smoothstep;
    const inside = [OVEN[0], OVEN[1] - 0.05, OVEN[2] - 0.02] as const;
    if (stage === "in") {
      oven.open = s(clock, 0.1, 0.7) * (1 - s(clock, 1.9, 2.5));
      oven.lit = s(clock, 0.1, 0.5);
      const over = s(clock, 0.4, 1.3);
      const home = s(clock, 1.2, 1.9);
      tray.position.set(
        TINS[0] + (inside[0] - TINS[0]) * over,
        inside[1] * over,
        TINS[2] + (0.22 - TINS[2]) * over + (inside[2] - 0.22) * home,
      );
      if (clock > 2.5) {
        this.stage = "bake";
        this.clock = 0;
        this.kit.sound.clunk();
      }
    } else if (stage === "bake") {
      this.look.done.value += dt / M.takes;
      this.kit.sound.sizzle(0.06, this.look.done.value > 1.55);
    } else if (stage === "out") {
      oven.open = s(clock, 0, 0.5) * (1 - s(clock, 1.8, 2.4));
      oven.lit = 1 - s(clock, 1.6, 2.4);
      const home = s(clock, 0.5, 1.1);
      const over = s(clock, 1.1, 2.1);
      tray.position.set(
        inside[0] + (PLATE[0] - inside[0]) * over,
        inside[1] * (1 - over) + 0.0,
        inside[2] + (0.22 - inside[2]) * home + (PLATE[2] - 0.22) * over,
      );
      if (clock > 2.1) {
        this.plate();
      }
    }
  }

  /** Out of the tray with them, each with a hop, on to the plate. */
  private plate(): void {
    this.stage = "ice";
    this.clock = 0;
    this.kit.sound.sizzle(0, false);
    const {tray} = this;
    for (const one of [...tray.children]) {
      if (!this.all.some(m => m.group === one)) {
        tray.remove(one);
      }
    }
    tray.position.set(PLATE[0], 0.011, PLATE[2]);
    this.all.forEach((m, k) => {
      m.hop.x = 1;
      m.hop.v = 5 + k * 0.6;
      m.group.position.set(m.x * 0.93, 0, m.z * 1.0);
    });
    this.kit.sound.clink();
  }

  private decorate(dt: number): void {
    if (this.stage !== "ice") {
      return;
    }
    if (this.icing >= 0) {
      const was = Math.floor(this.icing);
      this.icing += dt * 4;
      this.all.forEach((m, k) => {
        m.iced = THREE.MathUtils.clamp(this.icing - k * 0.7, 0, 1);
      });
      if (Math.floor(this.icing) !== was) {
        this.all[Math.min(5, was)].hop.v = -3;
        this.kit.sound.splat(0.3);
      }
      if (this.icing > 5) {
        this.icing = -1;
      }
    }
    if (this.sprinkling > 0) {
      for (let k = 0; k < Math.ceil(dt * 110) && this.sprinkling > 0; k++) {
        this.sprinkling--;
        const m = this.all[Math.floor(Math.random() * 6)];
        const a = Math.random() * 7;
        const r = Math.sqrt(Math.random()) * 0.034;
        from.set(
          PLATE[0] + m.group.position.x + Math.cos(a) * r,
          0.25 + Math.random() * 0.03,
          PLATE[2] + m.group.position.z + Math.sin(a) * r,
        );
        going.set(0, -0.2, 0);
        this.bits.drop(
          from,
          going,
          SPRINKLES[Math.floor(Math.random() * SPRINKLES.length)],
        );
      }
      if (Math.random() < dt * 25) {
        this.kit.sound.pop();
      }
    }
    if (this.finish && this.clock > 0.4 && !this.dish) {
      const [low, high] = M.best;
      const fills = this.all.map(m =>
        m.full < low
          ? m.full / low
          : m.full > high
            ? Math.max(0, 1 - (m.full - high) * 2)
            : 1,
      );
      const marks = [
        {says: "Golden on top", got: near(this.baked, 1, 0.7)},
        {says: "Filled just right", got: fills.reduce((a, b) => a + b, 0) / 6},
        {says: "A tidy kitchen", got: Math.max(0, 1 - this.slops / 24)},
        {
          says: "Something on top",
          got: this.decorated === 3 ? 1 : this.decorated ? 0.6 : 0,
        },
      ];
      this.dish = {marks, stars: starsFor(marks)};
    }
  }

  private tell(): void {
    const {stage, things} = this;
    const asks: Asks = {view: "mix", hint: "", picks: []};
    if (stage === "tip") {
      const left = things.filter(t => t.in < 1).length;
      if (this.held) {
        const {what} = this.held;
        asks.hint = KINDS[what].says;
        asks.done = this.held.in;
      } else {
        asks.hint =
          left === things.length
            ? "Pick something up, and hold it over the bowl"
            : left > 1
              ? "And the next. It all goes in"
              : "One more to go in";
      }
    } else if (stage === "stir") {
      asks.hint =
        this.slops > 3 && this.wound > 0.1
          ? "Gently! It is going over the side"
          : "Stir it round and round with your finger";
      asks.done = this.mix.mixed.value;
    } else if (stage === "fill") {
      asks.view = "tins";
      const empty = this.all.filter(m => m.full < 0.2).length;
      const [, high] = M.best;
      asks.hint =
        this.all.some(m => m.full > high + 0.12) && this.pouring
          ? "That one is full! They need room to rise"
          : empty
            ? "Hold your finger on a case to fill it. Leave some room at the top"
            : "All six! Into the oven with them";
      if (empty < 6) {
        asks.picks = [{id: "bake", art: "🔥", says: "Into the oven"}];
      }
    } else if (stage === "in") {
      asks.view = this.clock > 0.25 ? "oven" : "tins";
    } else if (stage === "bake") {
      const done = this.look.done.value;
      asks.view = "oven";
      asks.done = Math.min(1, done);
      asks.picks = [{id: "out", art: "🧤", says: "Take them out"}];
      asks.bad = done > 1.45;
      asks.hint =
        done > 1.45
          ? "They are burning! Take them out"
          : done > 0.9
            ? "Golden! Take them out now"
            : done > 0.3
              ? "Look at them rise!"
              : "Watch through the glass until they are golden";
    } else if (stage === "out") {
      asks.view = this.clock > 1 ? "plate" : "oven";
    } else {
      asks.view = "plate";
      asks.hint = this.finish ? "" : "What would you like on top?";
      asks.picks = this.finish
        ? []
        : [
            {id: "eat", art: "😋", says: "Ready to eat"},
            {id: "lemon", art: "🍋", says: "Lemon icing"},
            {id: "pink", art: "🍓", says: "Pink icing"},
            {id: "chocolate", art: "🍫", says: "Chocolate icing"},
            {id: "sprinkles", art: "✨", says: "Sprinkles"},
          ];
    }
    this.asks = asks;
  }

  dispose(): void {
    this.kit.sound.sizzle(0, false);
  }
}
