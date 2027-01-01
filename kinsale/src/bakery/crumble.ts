import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {BAKERY} from "../config";
import {Bake, type Mouth} from "./bake";
import {Bits} from "./bits";
import {BOWL, turned} from "./bowl";
import {type Asks, type Finger, type Kit, type Meal, near} from "./cook";
import {Dough} from "./dough";
import {knife} from "./eating";
import {Spring, cooks} from "./food";
import {tools} from "./garnish";
import {ICES, runny} from "./toppings";

// Apple crumble. The apples are chopped and go in the dish, and what is stirred in
// the bowl is crumbs, which are let fall over them by hand. They are kept as how
// deep they lie, and the last of them to come down are there on top to be seen.

const A = BAKERY.crumble;
const WEDGES = 12;
const ALL = A.apples.length * WEDGES;
const FLESH = new THREE.Color(0xf8efc8);
const GREEN = new THREE.Color(0x9dbb3c);
const RED = new THREE.Color(0xc5352b);
const CRUMBS = [0xf0dba6, 0xe8cd92, 0xf6e6bd, 0xd9b877];

const p = new THREE.Vector3();
const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const big = new THREE.Vector3();
const lies = new THREE.Matrix4();
const tint = new THREE.Color();
const pale = new THREE.Color(0xffffff);

/** From the top of it round to the bottom, out from the core. */
const LINE = new THREE.SplineCurve(
  [
    [0, 0.046],
    [0.006, 0.049],
    [0.014, 0.055],
    [0.024, 0.053],
    [0.0325, 0.039],
    [0.0335, 0.028],
    [0.029, 0.012],
    [0.019, 0.002],
    [0.01, 0.0005],
    [0.004, 0.004],
    [0, 0.006],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
)
  .getPoints(26)
  .map(({x, y}) => new THREE.Vector2(Math.max(0, x), y));

/** So much of an apple, `long` round from `start`, with the flesh of it where it
 *  has been cut. */
function apple(start: number, long: number): THREE.BufferGeometry {
  const c = new THREE.Color();
  const painted = (
    g: THREE.BufferGeometry,
    of: (x: number, y: number, z: number) => THREE.Color,
  ): THREE.BufferGeometry => {
    const at = g.getAttribute("position");
    const all = new Float32Array(at.count * 3);
    for (let k = 0; k < at.count; k++) {
      of(at.getX(k), at.getY(k), at.getZ(k)).toArray(all, k * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(all, 3));
    return g;
  };
  const round = Math.max(3, Math.round((long / (Math.PI * 2)) * 40));
  const parts = [
    painted(new THREE.LatheGeometry(LINE, round, start, long), (x, y, z) => {
      // Red on the side that the sun was on, or for a piece of one, the top.
      const t = long < 1 ? y * 50 - 1 : Math.atan2(x, z);
      const blush = 0.5 + 0.5 * Math.sin(t) + 0.14 * Math.sin(t * 9 + y * 60);
      return c
        .copy(GREEN)
        .lerp(RED, THREE.MathUtils.smoothstep(blush, 0.3, 0.85));
    }),
  ];
  if (long < 6) {
    for (const t of [start, start + long]) {
      const face = new THREE.ShapeGeometry(new THREE.Shape(LINE), 1);
      face.rotateY(t - Math.PI / 2);
      parts.push(painted(face, () => FLESH));
    }
  }
  return mergeGeometries(parts);
}

interface Apple {
  group: THREE.Group;
  whole: THREE.Group;
  halves: THREE.Group;
  x: number;
  z: number;
  /** Times it has been cut. */
  cuts: number;
  hop: Spring;
}

interface Place {
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  size: number;
}

export class Crumble extends Bake {
  /** How deep the crumbs are, over the apples. */
  readonly crumbs = new Dough(A.dish);
  readonly bits: Bits;
  readonly apples: Array<Apple> = [];
  private readonly pie = new THREE.Group();
  private readonly pot: THREE.Mesh;
  private readonly juice: THREE.Mesh;
  private readonly board = new THREE.Group();
  private readonly knife = knife();
  private readonly wedges: THREE.InstancedMesh<
    THREE.BufferGeometry,
    THREE.MeshStandardMaterial
  >;
  /** Each of them on the board, and where it goes in the dish. */
  private readonly places: Array<{from: Place; to: Place}> = [];
  private readonly bubbles: THREE.InstancedMesh;
  private readonly cover = runny(ICES.custard);
  private readonly ice = new THREE.Mesh();
  private readonly hop = new Spring(1, 420, 11);
  private covering = 0;
  private chop: {apple: Apple; age: number; cut: boolean} | null = null;
  private last: Apple | null = null;
  /** Seconds since the last of them was chopped. */
  private since = 0;
  private owed = 0;
  private poured = 0;
  /** How much of the apples is under crumbs, of 1. */
  private covered = 0;
  private counted = 0;
  private time = 0;

  constructor(kit: Kit) {
    super(kit, {
      wants: A.wants,
      even: [0.9, 0.77, 0.5],
      dots: [0.96, 0.9, 0.72],
      runs: 0xead29a,
      takes: A.takes,
      covers: true,
      byHand: true,
      crumbly: true,
      tip: 0.06,
      says: {
        fill: "Hold your finger down to sprinkle the crumble all over",
        enough: "The apples are tucked in! Into the oven with it",
        over: "That is all of the crumble!",
        watch: "Watch through the glass until it is golden",
        rises: "The apples are bubbling!",
        ready: "Golden! Take it out now",
        burns: "It is burning! Take it out",
        out: "Take it out",
      },
    });
    this.stage = "mash";
    this.at.set(0, 0, 9);
    this.bowl.visible = false;
    this.layTable();

    const skin = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    const middle = new THREE.Vector3(0, 0.027, 0.018);
    const wide = (Math.PI * 2) / WEDGES;
    this.wedges = new THREE.InstancedMesh(
      apple(-wide / 2, wide).translate(-middle.x, -middle.y, -middle.z),
      skin.clone(),
      ALL,
    );
    this.wedges.frustumCulled = false;
    this.wedges.castShadow = this.wedges.receiveShadow = true;
    const [whole, half] = [apple(0, Math.PI * 2), apple(0, Math.PI)];
    A.apples.forEach(([x, z], n) => {
      const one = this.fruit(whole, half, skin, n);
      one.group.position.set(BOWL[0] + x, A.board, BOWL[1] + z);
      this.apples.push({...one, x, z, cuts: 0, hop: new Spring(1, 500, 13)});
      for (let k = 0; k < WEDGES; k++) {
        const turn = new THREE.Quaternion().setFromAxisAngle(
          THREE.Object3D.DEFAULT_UP,
          k * wide + n,
        );
        // From the tray, as they are in there from then on.
        const at = middle.clone().applyQuaternion(turn);
        at.x = at.x * 1.45 + BOWL[0] + x - this.tray.position.x;
        at.z = at.z * 1.45 + BOWL[1] + z - this.tray.position.z;
        at.y += A.board;
        const i = this.places.length;
        // Evenly all over it, whichever apple they are from.
        const s = (i * 7) % ALL;
        const r = 0.07 * Math.sqrt((s + 0.4) / ALL);
        this.places.push({
          from: {at, turn, size: 1},
          to: {
            at: new THREE.Vector3(
              Math.cos(s * 2.4) * r,
              0.016 + 0.008 * Math.random(),
              Math.sin(s * 2.4) * r,
            ),
            turn: new THREE.Quaternion().setFromEuler(
              new THREE.Euler(
                Math.PI / 2 + (Math.random() - 0.5) * 0.5,
                Math.random() * 6.3,
                (Math.random() - 0.5) * 0.7,
                "YXZ",
              ),
            ),
            size: 0.76,
          },
        });
      }
    });
    this.lay();

    const {pie} = this;
    const juice = (this.juice = turned(
      [
        [0, A.apple],
        [0.0935, A.apple],
        [0.0935, A.apple - 0.001],
        [0.089, 0.001],
        [0, 0.001],
      ],
      {},
      56,
    ));
    juice.visible = false;
    juice.material = cooks(
      /* glsl */ `
      float n = fMany(vFood * vec2(60.0, 14.0));
      c = mix(vec3(0.86, 0.6, 0.24), vec3(0.8, 0.5, 0.15), smoothstep(0.2, 1.0, done));
      c *= 0.78 + 0.44 * n;`,
      this.look,
      {roughness: 0.25, side: THREE.DoubleSide},
    ).material;
    const top = cooks(
      /* glsl */ `
      bool side = vFood.y > 1.5;
      vec2 p = side ? vec2(vFood.x * 90.0, vFood.y * 5.0) : vFood * 30.0;
      float n = fMany(p + seed), m = fNoise(p * 2.6 + 9.0);
      c = mix(vec3(0.9, 0.77, 0.5), vec3(0.83, 0.58, 0.25), smoothstep(0.3, 0.9, done));
      c = mix(c, vec3(0.6, 0.33, 0.1), 0.75 * smoothstep(0.5, 1.2, done + (n - 0.5) * 0.8));
      c *= 0.62 + 0.5 * m + 0.2 * n;
      c = mix(c, vec3(0.06, 0.04, 0.03), smoothstep(1.5, 2.3, done + (n - 0.5) * 0.9));`,
      this.look,
      {roughness: 0.95},
    ).material;
    const body = new THREE.Mesh(this.crumbs.geometry, top);
    body.castShadow = body.receiveShadow = true;
    body.position.y = A.apple - 0.001;
    const {ice} = this;
    ice.geometry = this.crumbs.geometry;
    ice.material = this.cover.material;
    ice.visible = false;
    ice.scale.set(1.025, 1, 1.025);
    ice.position.y = body.position.y + A.over;
    ice.castShadow = ice.receiveShadow = true;
    this.bits = new Bits(
      {
        shape: new THREE.DodecahedronGeometry(0.0036, 0),
        r: 0.0036,
        bounce: 0,
        rough: 0.95,
        most: A.bits,
      },
      (x, _y, z) => ({y: this.high(x, z) ?? 0}),
    );
    this.bits.onRest = ({x, z}) => {
      this.crumbs.add(x, z, A.crumb);
    };
    this.bits.mesh.receiveShadow = true;
    this.bubbles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 14, 8),
      new THREE.MeshPhysicalMaterial({
        color: 0xd08a2c,
        roughness: 0.12,
        clearcoat: 0.6,
      }),
      A.bubbles,
    );
    this.bubbles.frustumCulled = false;
    this.bubbles.visible = false;
    pie.add(juice, this.wedges, body, ice, this.bits.mesh, this.bubbles);
    this.pot = turned(
      [
        [0, 0],
        [0.09, 0],
        [0.095, 0.004],
        [0.106, 0.05],
        [0.113, 0.053],
        [0.113, 0.056],
        [0.103, 0.0545],
        [0.0955, 0.022],
        [0.091, 0.002],
        [0, 0.0012],
      ],
      {color: 0x3f7ea6, roughness: 0.22},
      64,
    );
    this.tray.add(this.pot, pie);
  }

  private layTable(): void {
    const wood = new THREE.MeshStandardMaterial({
      color: 0xb98450,
      roughness: 0.7,
    });
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(0.33, A.board, 0.2),
      wood,
    );
    slab.position.set(BOWL[0], A.board / 2, BOWL[1]);
    slab.castShadow = slab.receiveShadow = true;
    this.board.add(slab);
    this.knife.scale.setScalar(1.15);
    this.group.add(this.board, this.knife);
    this.knife.position.set(BOWL[0] + 0.2, 0.09, BOWL[1]);
  }

  private fruit(
    whole: THREE.BufferGeometry,
    half: THREE.BufferGeometry,
    skin: THREE.Material,
    n: number,
  ) {
    const group = new THREE.Group();
    const all = new THREE.Group();
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0016, 0.0012, 0.018, 7),
      new THREE.MeshStandardMaterial({color: 0x5b3c1e, roughness: 0.9}),
    );
    stalk.position.y = 0.055;
    stalk.rotation.z = 0.25;
    all.add(new THREE.Mesh(whole, skin), stalk);
    all.rotation.y = n * 1.7 - 0.9;
    const halves = new THREE.Group();
    halves.visible = false;
    for (const side of [-1, 1]) {
      // Each on its back, with the inside of it up.
      const one = new THREE.Group();
      const it = new THREE.Mesh(half, skin);
      it.rotation.z = -Math.PI / 2;
      it.position.set(-0.027, 0.0335, 0);
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(1, 18, 8),
        new THREE.MeshStandardMaterial({color: 0xe5d6a0, roughness: 0.6}),
      );
      core.scale.set(0.011, 0.0007, 0.0075);
      core.position.y = 0.0336;
      one.add(it, core);
      for (const s of [-1, 1]) {
        const pip = new THREE.Mesh(
          new THREE.SphereGeometry(1, 10, 7),
          new THREE.MeshStandardMaterial({color: 0x4a2a14, roughness: 0.4}),
        );
        pip.scale.set(0.0038, 0.0012, 0.0019);
        pip.position.set(0, 0.0343, s * 0.0032);
        one.add(pip);
      }
      one.position.x = side * 0.034;
      one.rotation.y = Math.PI / 2 + side * 0.25;
      halves.add(one);
    }
    group.add(all, halves);
    group.traverse(one => (one.castShadow = one.receiveShadow = true));
    this.board.add(group);
    return {group, whole: all, halves};
  }

  /** The pieces of apple, on the board or in the dish or on their way there. */
  private lay(): void {
    const {wedges, places, apples, since} = this;
    places.forEach(({from, to}, k) => {
      if (apples[Math.floor(k / WEDGES)].cuts < 2) {
        wedges.setMatrixAt(k, lies.makeScale(0, 0, 0));
        return;
      }
      const t = THREE.MathUtils.smoothstep(
        (since - 0.45 - (k % WEDGES) * 0.025 - (k / ALL) * 0.3) / 0.6,
        0,
        1,
      );
      p.lerpVectors(from.at, to.at, t);
      p.y += 0.16 * Math.sin(Math.PI * t);
      q.slerpQuaternions(from.turn, to.turn, t);
      big.setScalar(from.size + (to.size - from.size) * t);
      wedges.setMatrixAt(k, lies.compose(p, q, big));
    });
    wedges.instanceMatrix.needsUpdate = true;
  }

  protected mashDown(finger: Finger): void {
    this.last = null;
    const far = (a: Apple): number =>
      finger.ray.distanceToPoint(
        p.copy(a.group.position).setY(A.board + 0.025),
      );
    const [one] = this.apples
      .filter(a => a.cuts < 2)
      .sort((a, b) => far(a) - far(b));
    // Anywhere near will do.
    if (one && far(one) < 0.07) {
      this.chops(one);
    }
  }

  private chops(one: Apple): void {
    if (this.chop && !this.chop.cut) {
      this.halve(this.chop.apple);
    }
    if (one.cuts < 2) {
      this.chop = {apple: one, age: 0, cut: false};
      this.last = one;
    }
  }

  private halve(one: Apple): void {
    one.cuts++;
    one.whole.visible = false;
    one.halves.visible = one.cuts === 1;
    one.hop.v = one.cuts === 1 ? 4 : 0;
    this.since = 0;
    this.kit.sound.slice();
    this.lay();
  }

  protected mash(dt: number): boolean {
    const {apples, knife: tool, at} = this;
    this.since += dt;
    if (this.pressed && !this.chop) {
      // Drawn across them, each that it gets to.
      const one = apples.find(
        a =>
          a !== this.last &&
          a.cuts < 2 &&
          Math.hypot(at.x - BOWL[0] - a.x, at.z - BOWL[1] - a.z) < 0.03,
      );
      if (one) {
        this.chops(one);
      }
    }
    for (const a of apples) {
      const tall = a.hop.step(1, dt);
      a.group.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
    }
    const {chop} = this;
    const done = apples.every(a => a.cuts > 1);
    if (chop) {
      chop.age += dt;
      const t = chop.age / A.chops;
      // Up a little, and down through it.
      const high = t < 0.5 ? 0.075 * (1 - (t / 0.5) ** 3) : 0.07 * (t - 0.5);
      const {x, z} = chop.apple.group.position;
      v.set(x, A.board + high, z + 0.02);
      tool.position.lerp(v, t < 0.2 ? 1 - Math.exp(-60 * dt) : 1);
      tool.rotation.y = -Math.PI / 2 + (chop.apple.cuts > 1 ? 0.5 : 0);
      if (t >= 0.5 && !chop.cut) {
        chop.cut = true;
        this.halve(chop.apple);
      }
      if (t >= 1) {
        this.chop = null;
      }
    } else {
      v.set(BOWL[0] + 0.19, done ? 0.3 : 0.09, BOWL[1] + 0.02);
      tool.position.lerp(v, 1 - Math.exp(-7 * dt));
    }
    if (!done) {
      return false;
    }
    this.lay();
    // It comes up in the dish as they land there.
    const deep = THREE.MathUtils.smoothstep(this.since, 0.9, 1.7);
    this.juice.visible = deep > 0;
    this.juice.scale.y = Math.max(0.01, deep);
    if (this.since > 0.75 && this.since - dt <= 0.75) {
      this.kit.sound.whoosh();
    }
    if (this.since < 1.75) {
      return false;
    }
    this.group.remove(this.board, tool);
    this.bowl.visible = true;
    this.kit.sound.cheer();
    return true;
  }

  protected mashing(): Asks {
    const cuts = this.apples.reduce((sum, a) => sum + a.cuts, 0);
    const all = this.apples.length * 2;
    return {
      view: "mix",
      hint:
        cuts < all
          ? "Chop the apples! Tap each of them twice"
          : "Into the dish they go!",
      done: cuts / all,
      picks: [],
    };
  }

  /** How high it is there in the dish: crumbs, or apples if those come higher. */
  private high(x: number, z: number): number | null {
    const on = this.crumbs.highAt(x, z);
    return on === null ? null : Math.max(A.apple + 0.009, A.apple + on);
  }

  protected mouth(x: number, z: number): Mouth {
    return {x, z, down: this.high(x, z) ?? 0, in: true};
  }

  /** A handful, let go of a bit at a time. */
  protected pipe(x: number, z: number, dt: number): void {
    this.owed += A.falls * dt;
    while (this.owed > 1 && this.used < 1) {
      this.owed--;
      const a = Math.random() * 7;
      const r = Math.sqrt(Math.random()) * A.hand;
      p.set(x + Math.cos(a) * r, 0, z + Math.sin(a) * r);
      // None of it is ever lost over the side.
      p.clampLength(0, 0.09).setY(0.13 + Math.random() * 0.03);
      v.set((Math.random() - 0.5) * 0.06, -0.15, (Math.random() - 0.5) * 0.06);
      this.bits.drop(
        p,
        v,
        CRUMBS[Math.floor(Math.random() * CRUMBS.length)],
        0.55 + Math.random() ** 2 * 1.1,
      );
      this.poured += A.crumb;
    }
    this.kit.sound.pouring(0.16, true);
  }

  /** How much of it is under crumbs. */
  private count(): number {
    let [on, all] = [0, 0];
    for (let x = -0.085; x < 0.09; x += 0.01) {
      for (let z = -0.085; z < 0.09; z += 0.01) {
        if (Math.hypot(x, z) < 0.088) {
          all++;
          on += (this.crumbs.highAt(x, z) ?? 0) > A.covers ? 1 : 0;
        }
      }
    }
    return on / all;
  }

  protected get filled() {
    return {
      any: this.covered > 0.15,
      all: this.covered > 0.9,
      over: this.used >= 1,
    };
  }

  protected get used(): number {
    return this.poured / A.most;
  }

  protected rising(_rise: number, dt: number): void {
    const {stage, crumbs, bits, pie, wedges} = this;
    const done = this.look.done.value;
    this.time += dt;
    if (stage === "fill" || stage === "in") {
      bits.step(dt);
      crumbs.step(dt);
      crumbs.show(0);
      if (++this.counted % 20 === 0) {
        this.covered = this.count();
      }
    }
    if (stage === "bake") {
      const s = THREE.MathUtils.smoothstep;
      const brown = (bits.mesh.material as THREE.MeshStandardMaterial).color;
      brown
        .copy(pale)
        .lerp(tint.set(0xd9924a), s(done, 0.3, 1.1))
        .lerp(tint.set(0x2a1c14), s(done, 1.45, 2.2));
      wedges.material.color
        .copy(pale)
        .lerp(tint.set(0xe0a24c), s(done, 0.1, 0.9))
        .lerp(tint.set(0x3a2416), s(done, 1.5, 2.3));
    }
    this.bubble(done);
    const tall = this.hop.step(1, dt);
    pie.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
  }

  /** The juice comes up round the edge of it, and goes pop. */
  private bubble(done: number): void {
    const {bubbles, time, stage} = this;
    const much = THREE.MathUtils.smoothstep(done, 0.3, 0.7);
    bubbles.visible = much > 0;
    if (!much || (stage !== "bake" && stage !== "out")) {
      return;
    }
    for (let k = 0; k < A.bubbles; k++) {
      const t = time * (0.7 + 0.5 * Math.sin(k * 5.3) ** 2) + k * 0.37;
      const age = t % 1;
      // Somewhere else each time.
      const a = k * 2.4 + Math.floor(t) * 1.9;
      const r = 0.0905 - 0.012 * Math.abs(Math.sin(a * 7.1)) ** 4;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const size =
        much * 0.0062 * Math.sqrt(age) * (0.6 + 0.4 * Math.sin(k * 3.1) ** 2);
      p.set(x, (this.high(x, z) ?? A.apple) - 0.001, z);
      big.set(size, size * 0.75, size);
      bubbles.setMatrixAt(k, lies.compose(p, q.setFromEuler(e), big));
    }
    bubbles.instanceMatrix.needsUpdate = true;
  }

  protected served(): void {
    this.tray.remove(this.pot);
    this.hop.v = 3;
  }

  protected on(x: number, z: number): number | null {
    const high = this.high(x, z);
    return high === null ? null : high + (this.covering > 0 ? A.over : 0.001);
  }

  protected pourOver(_colour: number, dt: number): void {
    this.covering = Math.min(1, this.covering + dt * BAKERY.cake.ices);
    this.cover.spread.value = this.covering;
    this.ice.visible = true;
  }

  protected rubOff(x: number, z: number, dt: number): boolean {
    if (!this.covering || this.on(x, z) === null) {
      return false;
    }
    this.covering = Math.max(0, this.covering - dt * BAKERY.cake.ices);
    this.cover.spread.value = this.covering;
    if (!this.covering) {
      this.ice.visible = false;
      this.garnish.used.delete("ice");
    }
    return true;
  }

  protected tops() {
    return {
      hint: this.garnish.tool
        ? this.garnish.hint
        : "Crumble! Now for the custard",
      tools: tools(
        "ice:custard",
        "icecream",
        "sugar",
        "strawberries",
        "raspberries",
        "blueberries",
        "off",
      ),
    };
  }

  protected readonly inside = 0xe0a860;

  meal(): Meal {
    return {
      ...super.meal(),
      // Apples underneath, and then crumbs.
      below: {colour: 0xfff0b4, high: A.apple + 0.005},
    };
  }

  protected marks() {
    return [
      {says: "Golden on top", got: near(this.baked, 1, 0.7)},
      {says: "Crumble all over", got: Math.min(1, this.covered / 0.9)},
      {says: "Something on top", got: [0, 0.8][this.garnish.used.size] ?? 1},
    ];
  }
}
