import * as THREE from "three";
import {BAKERY} from "../config";
import {Bake, type Mouth, PLATE} from "./bake";
import {turned} from "./bowl";
import {type Kit, type Meal, near} from "./cook";
import {Spring, cooks} from "./food";
import {tools} from "./garnish";
import {ICES} from "./toppings";

// Six lemon leaf muffins. Each of them rises by how much was put in its case, and
// last of all they are iced, with the same bag.

const M = BAKERY.muffins;

/** One muffin, in its case. */
class Muffin {
  readonly group = new THREE.Group();
  full = 0;
  readonly hop = new Spring(1, 420, 11);
  iced = 0;
  colour = 0;
  private readonly top: THREE.Mesh;
  private readonly ice: THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshPhysicalMaterial
  >;

  constructor(
    readonly x: number,
    readonly z: number,
    top: THREE.Material,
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
      new THREE.MeshPhysicalMaterial({roughness: 0.35, clearcoat: 0.35}),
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

  /** How high the batter has got in the case. */
  get level(): number {
    return 0.004 + 0.032 * Math.min(1, this.full);
  }

  /** How high the top of it is, in the middle. */
  high = 0;
  wide = 0;

  show(rise: number, dt: number): void {
    const {full, top, ice} = this;
    top.visible = full > 0.02;
    const {level} = this;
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
    ice.material.color.set(this.colour);
    ice.position.y = this.high - 0.007;
    ice.scale.setScalar(Math.max(0.01, this.iced) * this.swirl);
  }
}

export class Muffins extends Bake {
  readonly all: Array<Muffin> = [];
  /** The one that was last iced, which is not to be done all over again. */
  private just: Muffin | null = null;
  private readonly hand = new THREE.Vector3();

  constructor(kit: Kit) {
    super(kit, {
      wants: M.wants,
      even: [0.96, 0.86, 0.6],
      dots: [0.16, 0.18, 0.42],
      runs: 0xf4dc9c,
      takes: M.takes,
      covers: false,
      tip: 0.05,
      says: {
        fill: "Hold your finger down! It finds the cases for you",
        enough: "All six! Into the oven with them",
        over: "That one is full! They need room to rise",
        watch: "Watch through the glass until they are golden",
        rises: "Look at them rise!",
        ready: "Golden! Take them out now",
        burns: "They are burning! Take them out",
        out: "Take them out",
      },
    });
    const {tray} = this;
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
      this.look,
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
      const one = new Muffin(x, z, top);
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
  }

  /** The nearest one to there, of those that are not full. A finger is as wide as
   *  a case is and hides it, so it need not be right on one: wherever it is held
   *  the bag finds the next that wants some. */
  protected aims(x: number, z: number): Mouth {
    const far = (m: Muffin): number => Math.hypot(x - m.x, z - m.z);
    const left = this.all.filter(m => m.full < M.enough);
    const [one] = (left.length ? left : [...this.all]).sort(
      (a, b) => far(a) - far(b),
    );
    return {x: one.x, z: one.z, down: one.level, in: true};
  }

  protected mouth(x: number, z: number): Mouth {
    const one = this.under(x, z);
    return {x, z, down: one?.level ?? 0.036, in: !!one, waits: !one};
  }

  private under(x: number, z: number): Muffin | undefined {
    return this.all.find(
      m => m.full < M.enough && Math.hypot(x - m.x, z - m.z) < 0.022,
    );
  }

  protected pipe(x: number, z: number, dt: number): void {
    const one = this.under(x, z);
    if (one) {
      one.full = Math.min(M.enough, one.full + dt / M.fills);
    }
  }

  protected get filled() {
    return {
      any: this.all.some(m => m.full >= 0.2),
      all: this.all.every(m => m.full >= 0.2),
      over: this.pressed && this.all.some(m => m.full > M.best[1] + 0.12),
    };
  }

  protected get used(): number {
    // There is always a little more in it, whatever they have done.
    return (0.9 * this.all.reduce((sum, m) => sum + m.full, 0)) / 7.5;
  }

  protected rising(rise: number, dt: number): void {
    this.all.forEach(m => m.show(rise, dt));
  }

  /** Out of the tray with them, each with a hop. */
  protected served(): void {
    for (const one of [...this.tray.children]) {
      if (!this.all.some(m => m.group === one)) {
        this.tray.remove(one);
      }
    }
    this.all.forEach((m, k) => {
      m.hop.x = 1;
      m.hop.v = 5 + k * 0.6;
      m.group.position.set(m.x * 0.93, 0, m.z);
    });
  }

  protected on(x: number, z: number): number | null {
    for (const m of this.all) {
      const [dx, dz] = [x - m.group.position.x, z - m.group.position.z];
      const r = Math.hypot(dx, dz);
      if (m.iced) {
        // Up the swirl, as it was wound.
        const big = m.iced * m.swirl;
        if (r < 0.031 * big) {
          const up = Math.max(0, 1 - (r / big / 0.0235) ** 1.25);
          return m.high - 0.003 + big * (0.007 + 0.032 * up);
        }
      }
      const {wide} = m;
      if (r < wide) {
        return m.high - 0.01 * (r / wide) ** 2;
      }
    }
    return null;
  }

  /** Round and round and up, for as long as the bag is over one. */
  protected icing(dt: number) {
    const {tool, hand, pressed} = this.garnish;
    if (!tool?.startsWith("ice:")) {
      return null;
    }
    const colour = ICES[tool.slice(4)];
    this.bag.colour(colour);
    const near1 = (x: number, z: number): Muffin | undefined =>
      this.all.find(
        m =>
          Math.hypot(
            x - PLATE[0] - m.group.position.x,
            z - PLATE[2] - m.group.position.z,
          ) < 0.042,
      );
    const m = near1(hand.x, hand.z);
    if (!m || !pressed) {
      this.hand.copy(hand);
      this.hand.y += 0.05;
      return {at: this.hand, on: false};
    }
    if (m.iced >= 1 && m.colour !== colour && m !== this.just) {
      m.iced = 0;
    }
    this.just = m;
    const s = m.iced;
    const r = 0.0235 * m.swirl * (1 - s) ** 0.8;
    const a = s * Math.PI * 2 * 3.2;
    this.hand.set(
      PLATE[0] + m.group.position.x + Math.cos(a) * r,
      0.011 + m.high + 0.045 * m.swirl * s,
      PLATE[2] + m.group.position.z + Math.sin(a) * r,
    );
    const {tip} = this.bag;
    const there = near1(tip.x, tip.z) === m && tip.y < this.hand.y + 0.02;
    if (there && s < 1) {
      m.iced = Math.min(1, s + dt * M.ices);
      m.colour = colour;
      this.kit.sound.pouring(0.2);
      if (m.iced >= 1) {
        m.hop.v = -3;
        this.kit.sound.splat(0.3);
      }
    }
    return {at: this.hand, on: there && s < 1};
  }

  protected rubOff(x: number, z: number, dt: number): boolean {
    const m = this.all.find(
      one =>
        one.iced > 0 &&
        Math.hypot(x - one.group.position.x, z - one.group.position.z) < 0.036,
    );
    if (m) {
      m.iced = Math.max(0, m.iced - dt * M.ices);
      this.just = null;
    }
    return m !== undefined;
  }

  protected tops() {
    const icing = this.garnish.tool?.startsWith("ice:");
    return {
      hint: icing ? "Hold the bag over a muffin to ice it" : this.garnish.hint,
      tools: tools(
        "ice:lemon",
        "ice:pink",
        "ice:chocolate",
        "sprinkles",
        "strawberries",
        "raspberries",
        "blueberries",
        "off",
      ),
    };
  }

  protected readonly inside = 0xf4dfa4;

  /** They are in pieces as it is. */
  meal(): Meal {
    const [xs, zs] = [
      this.all.map(m => m.group.position.x),
      this.all.map(m => m.group.position.z),
    ].map(all => [...new Set(all)].sort((a, b) => a - b));
    const between = (all: ReadonlyArray<number>): Array<number> =>
      all.slice(1).map((x, k) => (x + all[k]) / 2);
    return {
      ...super.meal(),
      cuts: [
        ...between(xs).map(x => ({x: PLATE[0] + x, z: 0, nx: 1, nz: 0})),
        ...between(zs).map(z => ({x: 0, z: PLATE[2] + z, nx: 0, nz: 1})),
      ],
    };
  }

  protected marks() {
    const [low, high] = M.best;
    const fills = this.all.map(m =>
      m.full < low
        ? m.full / low
        : m.full > high
          ? Math.max(0, 1 - (m.full - high) * 2)
          : 1,
    );
    return [
      {says: "Golden on top", got: near(this.baked, 1, 0.7)},
      {says: "Filled just right", got: fills.reduce((a, b) => a + b, 0) / 6},
      {says: "A tidy kitchen", got: Math.max(0, 1 - this.slops / 24)},
      {
        says: "Something on top",
        got: Math.min(
          1,
          this.all.filter(m => m.iced > 0.5).length / 8 +
            this.garnish.used.size * 0.3,
        ),
      },
    ];
  }
}
