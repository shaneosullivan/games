import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {BAKERY} from "../config";
import {Bake, type Mouth, PLATE} from "./bake";
import {Bits} from "./bits";
import {BOWL} from "./bowl";
import {
  type Asks,
  type Finger,
  type Kit,
  type Meal,
  type Pick,
  meets,
  near,
} from "./cook";
import {Dough} from "./dough";
import {knife} from "./eating";
import {Spring, cooks} from "./food";
import {tools} from "./garnish";
import {ICES, runny} from "./toppings";

// Apple crumble. The apples are chopped and go in the dish, the butter is rubbed
// into the flour until it is all crumbs, and those are let fall over the apples by
// hand. It stays in the dish, and is had with a spoon.

const C = BAKERY.crumble;
/** How high what is under the crumbs is, where there are none: in between the
 *  chunks, so that it fills up the gaps and then covers them. */
const UNDER = C.apples * 0.5;
/** How much wider than dough in a tin it is, which shrinks from the sides. */
const OUT = 1.035;

const spot = new THREE.Vector3();
const falls = new THREE.Vector3();
const lies = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const about = new THREE.Euler();
const big = new THREE.Vector3();
const shade = new THREE.Color();
const other = new THREE.Color();

const APPLE: ReadonlyArray<readonly [number, number]> = [
  [0, 0.005],
  [0.008, 0.001],
  [0.018, 0.002],
  [0.027, 0.011],
  [0.0315, 0.026],
  [0.0305, 0.038],
  [0.024, 0.048],
  [0.014, 0.0515],
  [0.006, 0.049],
  [0, 0.043],
];

const tinted = (shape: THREE.BufferGeometry, colour: number) => {
  const g = shape.index ? shape.toNonIndexed() : shape;
  g.deleteAttribute("uv");
  const many = g.getAttribute("position").count;
  const all = new Float32Array(many * 3);
  shade.set(colour);
  for (let k = 0; k < many; k++) {
    all.set([shade.r, shade.g, shade.b], k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(all, 3));
  return g;
};

/** As much of an apple as that is of the way round, from +x on. */
function wedge(round: number, skin: number): THREE.BufferGeometry {
  const line = new THREE.SplineCurve(
    APPLE.map(([r, y]) => new THREE.Vector2(r, y)),
  ).getPoints(26);
  line.forEach(p => (p.x = Math.max(0, p.x)));
  const parts = [
    tinted(
      // That starts from +z, and goes to +x.
      new THREE.LatheGeometry(
        line,
        Math.max(6, Math.round((40 * round) / 6.28)),
        Math.PI / 2 - round,
        round,
      ),
      skin,
    ),
  ];
  if (round < 6) {
    const face = new THREE.Shape(line);
    const core = new THREE.Shape()
      .moveTo(0, 0.014)
      .quadraticCurveTo(0.013, 0.025, 0, 0.038);
    const pip = new THREE.Shape().absellipse(
      0.005,
      0.026,
      0.0017,
      0.0036,
      0,
      7,
    );
    for (const [a, way] of [
      [0, 1],
      [round, -1],
    ]) {
      const lay = (one: THREE.Shape, colour: number, off: number) =>
        tinted(
          new THREE.ShapeGeometry(one, 10)
            .translate(0, 0, way * off)
            .rotateY(-a),
          colour,
        );
      parts.push(
        lay(face, 0xfbf0c4, 0),
        lay(core, 0xeadb9c, -0.0003),
        lay(pip, 0x5a3417, -0.0006),
      );
    }
  }
  return mergeGeometries(parts);
}

interface Apple {
  group: THREE.Group;
  skin: number;
  cuts: number;
  /** How far apart the pieces of it are. */
  apart: Spring;
  hop: number;
}

export class Crumble extends Bake {
  readonly dough = new Dough(C.dish);
  readonly apples: Array<Apple> = [];
  readonly crumbs: Bits;
  tool = "crumble";
  private readonly spice: Bits;
  private readonly board = new THREE.Group();
  private readonly knife = knife();
  private readonly chop = new Spring(0.09, 900, 42);
  private chopping = 0;
  private swept = 0;
  private readonly wood: THREE.MeshStandardMaterial;
  private readonly chunks: THREE.InstancedMesh;
  /** All that is in the dish, from the bottom of it up. */
  private readonly all = new THREE.Group();
  private readonly top = new THREE.Group();
  private readonly dish2: THREE.Mesh;
  private readonly bubbles: THREE.InstancedMesh;
  /** What it is like in the bowl, once it is rubbed in. */
  private readonly heap: THREE.InstancedMesh;
  private readonly hand = new THREE.Vector3(0, 0.03, 0);
  private readonly sx = new Spring(0, 420, 34);
  private readonly sz = new Spring(0, 420, 34);
  private owed = 0;
  private spiced = 0;
  private covered = 0;
  private counted = 0;
  private readonly cover = runny(ICES.custard);
  private readonly ice = new THREE.Mesh();
  private covering = 0;

  constructor(kit: Kit) {
    super(kit, {
      wants: C.wants,
      even: [0.93, 0.8, 0.53],
      dots: [0.93, 0.8, 0.53],
      runs: 0xe9cd8a,
      takes: C.takes,
      covers: true,
      byHand: true,
      crumbly: true,
      tip: 0.1,
      says: {
        stir: "Rub the butter in, until it is all crumbs",
        fill: "",
        enough: "",
        over: "",
        watch: "Watch through the glass until it is golden",
        rises: "It is bubbling at the sides!",
        ready: "Golden! Take it out now",
        burns: "It is burning! Take it out",
        out: "Take it out",
      },
    });
    this.stage = "mash";
    this.wood = new THREE.MeshStandardMaterial({
      color: 0xa8713f,
      roughness: 0.65,
    });
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.014, 0.19),
      this.wood,
    );
    plank.position.y = 0.007;
    plank.castShadow = plank.receiveShadow = true;
    this.board.add(plank);
    [0x9dbb3a, 0xc23a2c, 0xb4c648].forEach((skin, k) => {
      const group = new THREE.Group();
      group.position.set((k - 1) * 0.1, 0.014, 0.01 * (k % 2));
      const apple = {
        group,
        skin,
        cuts: 0,
        apart: new Spring(0, 260, 15),
        hop: 0,
      };
      this.apples.push(apple);
      this.slice(apple);
      this.board.add(group);
    });
    this.knife.rotation.y = Math.PI / 2 - 0.5;
    this.board.add(this.knife);
    this.board.position.set(BOWL[0], 0, BOWL[1]);
    this.group.add(this.board);
    this.away(true);

    this.chunks = this.chunked();
    this.chunks.visible = false;
    const crumb = cooks(
      /* glsl */ `
      vec2 p = vFood.y > 1.5 ? vec2(vFood.x * 60.0, vFood.y * 9.0) : vFood * vec2(34.0, 25.0);
      float n = fMany(p + seed), lump = fNoise(p * 2.3);
      c = mix(vec3(0.95, 0.85, 0.62), vec3(0.89, 0.66, 0.34), smoothstep(0.35, 0.85, done));
      c = mix(c, vec3(0.68, 0.39, 0.14), smoothstep(0.5, 1.15, done + (n - 0.5) * 0.9) * 0.85);
      c *= 0.66 + 0.46 * smoothstep(0.2, 0.75, lump);
      c = mix(c, vec3(0.07, 0.045, 0.03), smoothstep(1.5, 2.2, done + (n - 0.5) * 0.9));`,
      this.look,
      {roughness: 0.95},
    ).material;
    const body = new THREE.Mesh(this.dough.geometry, crumb);
    body.receiveShadow = true;
    const {ice} = this;
    ice.geometry = this.dough.geometry;
    ice.material = this.cover.material;
    ice.visible = false;
    ice.position.y = 0.0056;
    ice.receiveShadow = true;
    this.top.add(body, ice);
    this.top.position.y = UNDER;
    this.top.scale.set(OUT, 1, OUT);

    const floor = (x: number, _y: number, z: number): {y: number} => ({
      y: this.highAt(x, z) ?? (this.rim(x, z) ? C.dish.tall : 0),
    });
    this.crumbs = new Bits(
      {
        shape: new THREE.DodecahedronGeometry(0.0042, 0),
        r: 0.0042,
        bounce: 0,
        rough: 0.95,
        most: C.most,
      },
      floor,
    );
    this.crumbs.mesh.receiveShadow = true;
    this.crumbs.onRest = p => {
      if (this.highAt(p.x, p.z) !== null) {
        this.dough.add(p.x / OUT, p.z / OUT, C.crumb);
      }
    };
    this.spice = new Bits(
      {
        shape: new THREE.IcosahedronGeometry(0.0013, 0),
        r: 0.0013,
        bounce: 0,
        rough: 1,
        most: 700,
      },
      floor,
    );
    this.dish2 = this.dough.tin(
      new THREE.MeshStandardMaterial({
        color: 0x4f86a8,
        roughness: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    this.bubbles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.0038, 14, 10),
      new THREE.MeshPhysicalMaterial({
        color: 0xe0a244,
        roughness: 0.15,
        clearcoat: 0.8,
      }),
      34,
    );
    this.bubbles.frustumCulled = false;
    this.bubbles.visible = false;
    this.all.position.y = 0.002;
    this.all.add(
      this.chunks,
      this.top,
      this.crumbs.mesh,
      this.spice.mesh,
      this.bubbles,
    );
    this.tray.add(this.dish2, this.all);
    this.heap = this.heaped();
    this.group.add(this.heap);
  }

  /** What the bowl is for is out of the way while there is chopping to do. */
  private away(on: boolean): void {
    this.bowl.visible = !on;
    this.things.forEach(t => (t.group.visible = !on));
    this.board.visible = on;
  }

  private slice({group, cuts, skin}: Apple): void {
    for (const one of group.children.splice(0) as Array<THREE.Mesh>) {
      one.geometry.dispose();
      (one.material as THREE.Material).dispose();
    }
    const many = 2 ** cuts;
    const round = (Math.PI * 2) / many;
    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.4,
      clearcoat: 0.25,
      side: THREE.DoubleSide,
    });
    const shape = wedge(round, skin);
    for (let k = 0; k < many; k++) {
      const one = new THREE.Mesh(shape, material);
      one.rotation.y = -k * round - 0.35;
      one.castShadow = one.receiveShadow = true;
      group.add(one);
    }
    if (cuts === 0) {
      const stalk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0013, 0.001, 0.018, 8),
        new THREE.MeshStandardMaterial({color: 0x5b3d20}),
      );
      stalk.position.y = 0.053;
      stalk.rotation.z = 0.25;
      stalk.castShadow = true;
      group.add(stalk);
    }
  }

  private chunked(): THREE.InstancedMesh {
    // The one shape for all of them, lying whichever way it fell.
    const shape = wedge(Math.PI / 4, 0xf3e3a4);
    shape.computeBoundingBox();
    shape.boundingBox!.getCenter(spot);
    shape.translate(-spot.x, -spot.y, -spot.z).scale(0.62, 0.5, 0.62);
    const mesh = new THREE.InstancedMesh(
      shape,
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.35,
        clearcoat: 0.3,
        side: THREE.DoubleSide,
      }),
      C.chunks,
    );
    let n = 0;
    for (let k = 0; n < C.chunks && k < 4000; k++) {
      const x = (Math.random() * 2 - 1) * (C.dish.wide - 0.014);
      const z = (Math.random() * 2 - 1) * (C.dish.deep - 0.014);
      if (this.dough.highAt(x * 1.2, z * 1.26) === null) {
        continue;
      }
      const y = 0.009 + (C.apples - 0.014) * ((n % 9) / 8);
      turn.setFromEuler(
        about.set(Math.random() * 7, Math.random() * 7, Math.random() * 7),
      );
      lies.compose(
        spot.set(x, y, z),
        turn,
        big.setScalar(0.85 + Math.random() * 0.3),
      );
      mesh.setMatrixAt(n, lies);
      mesh.setColorAt(
        n,
        shade.set(0xffffff).multiplyScalar(0.88 + Math.random() * 0.12),
      );
      n++;
    }
    mesh.count = n;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  private heaped(): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.0055, 0),
      new THREE.MeshStandardMaterial({roughness: 0.95}),
      420,
    );
    for (let k = 0; k < mesh.count; k++) {
      const a = k * 2.3999;
      const r = 0.093 * Math.sqrt((k + 0.5) / mesh.count);
      turn.setFromEuler(about.set(k, k * 2, k * 3));
      lies.compose(
        spot.set(
          Math.cos(a) * r,
          0.014 * (1 - (r / 0.093) ** 2) * Math.random() - 0.001,
          Math.sin(a) * r,
        ),
        turn,
        big.setScalar(0.6 + Math.random() * 0.75),
      );
      mesh.setMatrixAt(k, lies);
      mesh.setColorAt(
        k,
        shade.set(0xf3dfae).lerp(other.set(0xe6c27c), Math.random()),
      );
    }
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }

  /** From the bottom of the dish, or nothing if that is not in it. */
  private highAt(x: number, z: number): number | null {
    const high = this.dough.highAt(x / OUT, z / OUT);
    return high === null ? null : high + UNDER;
  }

  /** ...and not so near the side that it would stick out through that. */
  private within(x: number, z: number): boolean {
    return this.dough.highAt(x * 1.12, z * 1.15) !== null;
  }

  private rim(x: number, z: number): boolean {
    return this.dough.highAt(x / 1.09, z / 1.09) !== null;
  }

  // ---- the apples

  protected mash(dt: number): boolean {
    const {apples, at, knife: tool, kit} = this;
    const left = apples.filter(a => a.cuts < C.chops);
    const [x, z] = [at.x - BOWL[0], at.z - BOWL[1]];
    this.chopping = Math.max(0, this.chopping - dt);
    const soon = 1 - Math.exp(-20 * dt);
    const under = left.find(
      ({group: {position: p}}) => Math.hypot(p.x - x, p.z - z) < 0.055,
    );
    const chops = this.pressed && this.chopping < 0.14;
    tool.visible = left.length > 0;
    tool.position.x +=
      ((under ? under.group.position.x : x) + 0.004 - tool.position.x) * soon;
    tool.position.z += ((under ? 0.01 : z) - tool.position.z) * soon;
    tool.position.y = this.chop.step(
      under && chops && this.pressed ? 0.016 : 0.085,
      dt,
    );
    if (under && chops && tool.position.y < 0.034) {
      // Held down, it chops away by itself.
      this.chopping = 0.34;
      under.cuts++;
      under.apart.x = Math.max(0, under.apart.x - 0.003);
      under.hop = 1;
      this.slice(under);
      kit.sound.slice();
      tool.rotation.y += 0.9;
    }
    for (const a of apples) {
      const apart = a.apart.step(a.cuts ? 0.0035 + 0.0035 * a.cuts : 0, dt);
      a.hop = Math.max(0, a.hop - dt * 4);
      const many = a.group.children.length;
      a.group.children.forEach((one, k) => {
        if (a.cuts) {
          const way = one.rotation.y - Math.PI / many;
          one.position.set(
            Math.cos(way) * apart,
            0.006 * Math.sin(Math.PI * a.hop),
            -Math.sin(way) * apart,
          );
        }
        if (!left.length) {
          this.fling(one, a.group, k);
        }
      });
    }
    if (left.length) {
      return false;
    }
    if (this.swept === 0) {
      kit.sound.whoosh();
    }
    this.swept += dt;
    if (this.swept < 1.15) {
      return false;
    }
    this.away(false);
    this.chunks.visible = true;
    kit.sound.cheer();
    return true;
  }

  /** Off the board and into the dish, one after another. */
  private fling(one: THREE.Object3D, apple: THREE.Group, k: number): void {
    const t = THREE.MathUtils.clamp((this.swept - 0.2 - k * 0.03) / 0.6, 0, 1);
    if (t <= 0) {
      return;
    }
    const {position: to} = this.tray;
    const [x, z] = [
      to.x - this.board.position.x - apple.position.x,
      to.z - this.board.position.z - apple.position.z,
    ];
    one.position.set(x * t, 0.26 * Math.sin(Math.PI * t), z * t);
    one.rotation.x = t * 5;
    if (t >= 1 && one.visible) {
      one.visible = false;
      this.chunks.visible = true;
      this.chunks.count = C.chunks;
      if (k % 2) {
        this.kit.sound.pop();
      }
    }
  }

  protected mashing(): Asks {
    const all = C.chops * this.apples.length;
    const done = this.apples.reduce((sum, a) => sum + a.cuts, 0);
    return {
      view: "mix",
      hint: done < all ? "Chop the apples! Press down on each of them" : "",
      done: done / all,
      picks: [],
    };
  }

  // ---- over the top of them

  protected does(id: string): boolean {
    if (this.stage !== "dress") {
      return false;
    }
    this.tool = id;
    this.kit.sound.clink();
    return true;
  }

  private aim(finger: Finger): void {
    const {tray, hand} = this;
    const at = meets(finger.ray, (x, z) => {
      const [a, b] = [x - tray.position.x, z - tray.position.z];
      return (this.highAt(a, b) ?? 0) + 0.002;
    });
    if (at) {
      hand.copy(at).sub(tray.position);
    }
  }

  protected dressDown(finger: Finger): void {
    this.aim(finger);
    for (const [s, k] of [
      [this.sx, "x"],
      [this.sz, "z"],
    ] as const) {
      s.x = this.hand[k];
      s.v = 0;
    }
  }

  protected dressMove(finger: Finger): void {
    this.aim(finger);
  }

  protected dress(dt: number): void {
    const {hand, tool, kit} = this;
    this.shift(THREE.MathUtils.smoothstep(this.clock, 0, 0.9));
    const x = this.sx.step(hand.x, dt);
    const z = this.sz.step(hand.z, dt);
    if (!this.pressed || this.clock < 0.9) {
      return;
    }
    const spice = tool === "cinnamon";
    const wide = spice ? 0.02 : 0.03;
    this.owed += (spice ? 150 : C.drops) * dt;
    while (this.owed > 1) {
      this.owed--;
      const a = Math.random() * 7;
      const r = Math.sqrt(Math.random()) * wide;
      spot.set(
        x + Math.cos(a) * r,
        hand.y + 0.085 + Math.random() * 0.02,
        z + Math.sin(a) * r,
      );
      // A hand keeps it in the dish, however near the side of that it is.
      for (let k = 0; k < 30 && !this.within(spot.x, spot.z); k++) {
        spot.x *= 0.94;
        spot.z *= 0.94;
      }
      falls.set(
        (Math.random() - 0.5) * 0.04,
        -0.1,
        (Math.random() - 0.5) * 0.04,
      );
      if (spice) {
        this.spice.drop(spot, falls, 0x8a4a1f, 0.8 + Math.random() * 0.6);
        this.spiced++;
      } else {
        this.crumbs.drop(
          spot,
          falls,
          shade.set(0xf5e2b4).lerp(other.set(0xe3bd78), Math.random()),
          0.55 + Math.random() * 0.8,
        );
      }
    }
    kit.sound.pouring(spice ? 0.12 : 0.22, true);
  }

  protected dressing(): Asks {
    const {tool} = this;
    if (this.counted++ % 20 === 0) {
      this.covered = this.dough.over(C.covers);
    }
    const some = this.dough.full > 0.04;
    return {
      view: "tins",
      lift: C.lift,
      hint:
        tool === "cinnamon"
          ? "Shake some cinnamon over it"
          : this.covered > 0.75
            ? "All covered! Into the oven with it"
            : "Hold your finger down, and crumble it all over the apples",
      picks: some ? [{id: "bake", art: "🔥", says: "Into the oven"}] : [],
      tools: [
        {id: "crumble", art: "🤲", says: "Crumble"},
        {id: "cinnamon", art: "🟤", says: "Cinnamon"},
      ] satisfies Array<Pick>,
      tool,
    };
  }

  protected rising(_rise: number, dt: number): void {
    const {stage, heap, mix, dough} = this;
    // Fewer lumps of butter and more crumbs, the more it is rubbed.
    heap.visible = stage === "stir" || stage === "dress";
    if (heap.visible) {
      heap.position.copy(this.surface.position);
      heap.rotation.y = -mix.turned.value;
      const s = THREE.MathUtils.smoothstep(mix.mixed.value, 0.1, 0.9);
      heap.scale.set(1, Math.max(0.001, s), 1);
      heap.position.y -= 0.006 * (1 - s);
    }
    if (stage === "mash" || stage === "tip" || stage === "stir") {
      this.top.visible = false;
      return;
    }
    this.top.visible = dough.full > 0.002;
    this.crumbs.step(dt);
    this.spice.step(dt);
    dough.show(0);
    const {value: done} = this.look.done;
    const s = THREE.MathUtils.smoothstep;
    const brown = s(done, 0.4, 1.3) * 0.75;
    const burnt = s(done, 1.5, 2.2);
    for (const bits of [this.crumbs, this.spice]) {
      (bits.mesh.material as THREE.MeshStandardMaterial).color
        .set(0xffffff)
        .lerp(other.set(0xbd7a38), brown)
        .lerp(other.set(0x2b1c12), burnt);
    }
    (this.chunks.material as THREE.MeshPhysicalMaterial).color
      .set(0xffffff)
      .lerp(other.set(0xe2b262), brown);
    this.boil(done);
  }

  /** The juice comes up at the sides. */
  private boil(done: number): void {
    const {bubbles} = this;
    const much = THREE.MathUtils.smoothstep(done, 0.3, 0.7);
    bubbles.visible = much > 0;
    if (!bubbles.visible) {
      return;
    }
    const {wide, deep} = C.dish;
    for (let k = 0; k < bubbles.count; k++) {
      const a = (k / bubbles.count) * Math.PI * 2;
      const live = this.stage === "bake" || this.stage === "in";
      const t = live ? (this.clock * 1.3 + k * 0.37) % 1 : 0.5;
      // As the dish goes, a little in from the side of it.
      let r = 1.3;
      while (
        r > 0.5 &&
        this.dough.highAt(Math.cos(a) * wide * r, Math.sin(a) * deep * r) ===
          null
      ) {
        r -= 0.02;
      }
      r -= 0.035;
      const [x, z] = [Math.cos(a) * wide * r, Math.sin(a) * deep * r];
      const size =
        much * (0.5 + 0.8 * Math.sin(Math.PI * t)) * (1 - (k % 3) / 5);
      lies.compose(
        spot.set(x, (this.highAt(x, z) ?? 0) - 0.001, z),
        turn.identity(),
        big.set(size, size * 0.7, size),
      );
      bubbles.setMatrixAt(k, lies);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  }

  // ---- and there is no bag

  protected mouth(x: number, z: number): Mouth {
    return {x, z, down: 0, in: true};
  }
  protected pipe(): void {}
  protected get filled() {
    return {any: false, all: false, over: false};
  }
  protected get used(): number {
    return 0;
  }

  protected served(): void {
    this.covered = this.dough.over(C.covers);
  }

  protected on(x: number, z: number): number | null {
    const high = this.highAt(x, z);
    return high === null ? null : high + (this.covering > 0 ? 0.0055 : 0.0025);
  }

  protected pourOver(_colour: number, dt: number): void {
    this.covering = Math.min(1, this.covering + dt * BAKERY.cake.ices);
    this.cover.spread.value = this.covering;
    // They are under it, and only the biggest of them show.
    this.crumbs.mesh.position.y = -0.0035 * this.covering;
    this.ice.visible = true;
  }

  protected rubOff(x: number, z: number, dt: number): boolean {
    if (!this.covering || this.on(x, z) === null) {
      return false;
    }
    this.covering = Math.max(0, this.covering - dt * BAKERY.cake.ices);
    this.cover.spread.value = this.covering;
    this.crumbs.mesh.position.y = -0.0035 * this.covering;
    if (!this.covering) {
      this.ice.visible = false;
      this.garnish.used.delete("ice");
    }
    return true;
  }

  protected tops() {
    return {
      hint: this.garnish.hint,
      tools: tools(
        "ice:custard",
        "icecream",
        "cream",
        "sugar",
        "strawberries",
        "raspberries",
        "blueberries",
        "off",
      ),
    };
  }

  protected readonly inside = 0xffe7a6;

  meal(): Meal {
    const {wide} = C.dish;
    const way = {z: PLATE[2], nx: 1, nz: 0};
    return {
      ...super.meal(),
      // The dish stays where it is, and is there at the end.
      parts: [this.all, this.garnish.group],
      // Short of the sides, or where it is cut would be seen through them.
      lies: (x, z) => {
        const [a, b] = [x - PLATE[0], z - PLATE[2]];
        const high = this.within(a, b) ? this.on(a, b) : null;
        return high === null ? null : high + 0.011;
      },
      // Apples underneath, and then crumbs.
      bands: [{colour: 0xfff0b4, high: C.apples, soft: 0.006}],
      spoon: true,
      cuts: [
        {x: PLATE[0] - wide / 3, ...way},
        {x: PLATE[0] + wide / 3, ...way},
        {x: PLATE[0], z: PLATE[2], nx: 0, nz: 1},
      ],
    };
  }

  protected marks() {
    return [
      {says: "Golden on top", got: near(this.baked, 1, 0.7)},
      {says: "Crumble all over", got: Math.min(1, this.covered / 0.8)},
      {says: "Cinnamon", got: Math.min(1, this.spiced / 90)},
      {says: "Something on top", got: [0, 0.8][this.garnish.used.size] ?? 1},
    ];
  }
}
