import * as THREE from "three";
import {BLAST, CANNON, DRIP, HORSES, PERSON, SKIM, SWIM} from "../config";
import type {Doing} from "../person/person";
import {DAY, air, setSplash, splash, strokes} from "../render/air";
import type {Drops} from "./drops";

// What the harbour does when somebody plays in it: the wake and the spray of
// skimming along it, or of a horse going flat out through it, the splash of a cannonball, and what runs off them
// afterwards. The rings that go out from a splash are drawn by the water itself
// (world/water.ts), and the boats feel them in render/shell.ts.

const WHITE = new THREE.Color(0xffffff);
const PALE = new THREE.Color(0xc4e2ec);
const MIST = new THREE.Color(0xeaf6fa);

/** Between these two. */
const some = (from: number, to: number): number =>
  from + Math.random() * (to - from);

/** The froth left behind on the water, as a strip laid along where they went. */
export class Wake {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** x, z, the way across it, when, and how much: the oldest first. */
  private readonly points: Array<{
    x: number;
    z: number;
    ax: number;
    az: number;
    born: number;
    much: number;
    /** How fast it opens out, metres a second. */
    open: number;
    /** How wide it starts and ends, metres each side. */
    wide: number;
    widest: number;
  }> = [];
  private readonly at: THREE.BufferAttribute;
  private readonly how: THREE.BufferAttribute;
  private time = 0;

  constructor() {
    const n = SKIM.wake.points + 1;
    const g = new THREE.BufferGeometry();
    this.at = new THREE.BufferAttribute(new Float32Array(n * 6), 3);
    // Across, from -1 to 1; how old, from 0 to 1; how much; and how far it is
    // to the nearer end of it, metres.
    this.how = new THREE.BufferAttribute(new Float32Array(n * 8), 4);
    this.at.setUsage(THREE.DynamicDrawUsage);
    this.how.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.at);
    g.setAttribute("how", this.how);
    const index: Array<number> = [];
    for (let k = 0; k + 1 < n; k++) {
      const a = k * 2;
      index.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: {skyPower: air.skyPower},
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        vertexShader: /* glsl */ `
          attribute vec4 how;
          varying vec4 vHow;
          varying vec2 vSpot;
          void main() {
            vHow = how;
            vSpot = position.xz;
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float skyPower;
          varying vec4 vHow;
          varying vec2 vSpot;
          float dot2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
          float lumps(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(dot2(i), dot2(i + vec2(1.0, 0.0)), f.x),
                       mix(dot2(i + vec2(0.0, 1.0)), dot2(i + 1.0), f.x), f.y);
          }
          void main() {
            float old = vHow.y;
            vec2 p = mod(vSpot, 512.0);
            // Not ruled along its edges.
            float side = abs(vHow.x + (lumps(p * 0.9) - 0.5) * 0.3 * (1.0 - abs(vHow.x)) + (lumps(p * 2.3 + 7.0) - 0.5) * 0.14);
            float n = lumps(p * 3.1) * 0.45 + lumps(p * 8.7) * 0.35 + lumps(p * 21.0) * 0.2;
            // Churned white down the middle at first, and then only the two
            // arms of it going out to the sides.
            float middle = smoothstep(0.75, 0.0, side) * (1.0 - smoothstep(0.02, 0.55, old));
            float arms = smoothstep(0.5, 0.84, side) * smoothstep(1.0, 0.88, side) * (1.0 - old);
            float froth = max(middle * 0.66, arms * 0.72);
            float a = smoothstep(0.98 - froth, 1.3 - froth, n + 0.12) * vHow.z * (1.0 - old * old);
            // Both ends of it are torn, and never cut across.
            float torn = lumps(p * 1.7 + 3.0) * 1.3 + lumps(p * 6.1) * 0.8;
            a *= smoothstep(0.0, 0.5, vHow.w - torn - 0.1);
            if (a < 0.01) discard;
            gl_FragColor = vec4(vec3(1.12, 1.2, 1.24) * skyPower * ${DAY}, a * 0.9);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
  }

  update(
    doing: Pick<Doing, "way" | "velocity" | "skim" | "surge">,
    x: number,
    z: number,
    dt: number,
  ): void {
    const {points} = this;
    const {every, points: most, lasts, wide, spread, widest} = SKIM.wake;
    const swims = doing.way === "swim";
    this.time += dt;
    while (points.length && this.time - points[0].born > lasts) {
      points.shift();
    }
    const {velocity, skim, surge} = doing;
    const mix = THREE.MathUtils.lerp;
    const big = HORSES.surge.wake;
    const step = mix(every, big.every, surge);
    const fast = Math.hypot(velocity.x, velocity.z);
    const last = points[points.length - 1];
    const on = swims ? fast > SWIM.from : skim > 0.15 && fast > 1;
    const now = {
      x,
      z,
      ax: fast > 1 ? -velocity.z / fast : 0,
      az: fast > 1 ? velocity.x / fast : 0,
      born: this.time,
      much: swims ? mix(SWIM.wake, 1, surge) : skim,
      open: mix(spread * (swims ? SWIM.spread : 1), big.spread, surge),
      wide: mix(wide, big.wide, surge),
      widest: mix(widest, big.widest, surge),
    };
    const gap = last ? Math.hypot(x - last.x, z - last.z) : Infinity;
    if (on && gap > step) {
      if (gap > step * 8) {
        // A new one, not joined on to the last.
        if (last) {
          points.push({...last, much: 0}, {...now, much: 0});
        }
      }
      points.push(now);
      points.splice(0, points.length - most);
    }
    this.mesh.visible = points.length > 1;
    if (!this.mesh.visible) {
      return;
    }
    const all = on ? [...points, now] : points;
    // From one end and then from the other, starting again at each break.
    const ends = all.map(() => Infinity);
    for (const way of [1, -1]) {
      let far = 0;
      for (let q = 0; q < all.length; q++) {
        const k = way > 0 ? q : all.length - 1 - q;
        const before = all[k - way];
        far =
          !before || all[k].much === 0
            ? 0
            : far + Math.hypot(all[k].x - before.x, all[k].z - before.z);
        ends[k] = Math.min(ends[k], far);
      }
    }
    let n = 0;
    all.forEach((p, k) => {
      const age = this.time - p.born;
      const half = Math.min(p.widest, p.wide + p.open * age);
      for (const side of [-1, 1]) {
        this.at.setXYZ(
          n,
          p.x + p.ax * half * side,
          0.03,
          p.z + p.az * half * side,
        );
        this.how.setXYZW(n, side, age / lasts, p.much, ends[k]);
        n++;
      }
    });
    this.mesh.geometry.setDrawRange(0, (n / 2 - 1) * 6);
    this.at.needsUpdate = this.how.needsUpdate = true;
  }
}

export class Spray {
  readonly group = new THREE.Group();
  private readonly wake = new Wake();
  /** Parts of a drop still owed, as so many a second is not a whole number a
   *  frame. */
  private owed = 0;
  private misty = 0;
  private sheets = 0;
  private clouds = 0;
  private dripping = 0;
  /** Seconds until the next ring goes out from a swimmer, and which it is. */
  private stroke = 0;
  private ring = 0;
  private bubbles = 0;
  /** How wet they are, from 0 to 1. */
  wet = 0;
  private readonly at = new THREE.Vector3();

  constructor(
    private readonly drops: Drops,
    /** Somewhere on them for a drip to come from, as it is from their feet. */
    private readonly wetPart: (out: THREE.Vector3) => THREE.Vector3 | null,
  ) {
    this.group.add(this.wake.mesh);
  }

  /** Somebody has gone in with a bang. */
  cannonball(at: THREE.Vector3, power: number): void {
    setSplash(at, power, false);
    const up = Math.sqrt(power);
    const from = this.at;
    for (let k = 0; k < CANNON.drops; k++) {
      const a = Math.random() * Math.PI * 2;
      // A crown that goes up and out all round; and then, as the hole it left
      // closes, a spout from the middle.
      const spout = k % 3 === 0;
      const out = spout ? some(0, 1.1) : some(2.2, 5.2) * up;
      from.set(
        at.x + Math.cos(a) * (spout ? 0.2 : 0.8 * power),
        0.05,
        at.z + Math.sin(a) * (spout ? 0.2 : 0.8 * power),
      );
      this.drops.add({
        at: from,
        x: Math.cos(a) * out,
        y: (spout ? some(5, 13.5) : some(4, 9.5)) * up,
        z: Math.sin(a) * out,
        size: some(0.012, 0.05) * up,
        lasts: 3.4,
        low: 0,
        late: spout ? CANNON.hollow.open * some(0.8, 1.15) : some(0, 0.07),
        color: k % 4 ? WHITE : PALE,
        thick: 0.9,
      });
    }
    for (let k = 0; k < CANNON.mist; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = some(0.5, 5) * up;
      from.set(at.x, 0.4, at.z);
      this.drops.add({
        at: from,
        x: Math.cos(a) * out,
        y: some(2, 11) * up,
        z: Math.sin(a) * out,
        size: some(0.35, 0.9) * power,
        lasts: some(0.7, 1.5),
        color: MIST,
        soft: true,
        thick: 0.15,
      });
    }
  }

  /** Somebody has gone up out of it with a bang, and the water is blown away
   *  from under them. */
  blast(at: THREE.Vector3, power: number): void {
    setSplash(at, power, true);
    const hard = Math.sqrt(power);
    const from = this.at;
    for (let k = 0; k < BLAST.drops; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = some(...BLAST.ring);
      // What goes out fastest goes out lowest, as a sheet of it.
      const fast = Math.random();
      const out = THREE.MathUtils.lerp(...BLAST.out, fast) * hard;
      const up = some(0.5, 1) * THREE.MathUtils.lerp(...BLAST.up, 1 - fast);
      from.set(at.x + Math.cos(a) * r, 0.05, at.z + Math.sin(a) * r);
      this.drops.add({
        at: from,
        x: Math.cos(a) * out,
        y: up * hard,
        z: Math.sin(a) * out,
        size: some(0.014, 0.055) * hard,
        lasts: 2.4,
        low: 0,
        late: some(0, 0.12),
        color: k % 4 ? WHITE : PALE,
        thick: 0.9,
      });
    }
    for (let k = 0; k < BLAST.mist; k++) {
      // Evenly round, or so few of them leave gaps.
      const a = ((k + Math.random()) / BLAST.mist) * Math.PI * 2;
      const out = some(...BLAST.mistOut) * hard;
      from.set(at.x + Math.cos(a), 0.35, at.z + Math.sin(a));
      this.drops.add({
        at: from,
        x: Math.cos(a) * out,
        y: some(0.3, 1.6),
        z: Math.sin(a) * out,
        size: some(0.3, 0.6) * power,
        lasts: some(0.8, 1.6),
        color: MIST,
        soft: true,
        thick: 0.2,
      });
    }
  }

  update(doing: Doing, eyes: THREE.Vector3, dt: number): void {
    splash.value.z += dt;
    for (const s of strokes.value) {
      s.z += dt;
    }
    this.wake.update(doing, eyes.x, eyes.z, dt);
    this.skim(doing, eyes, dt);
    this.surge(doing, dt);
    if (doing.way === "swim") {
      this.wet = 1;
      this.paddle(doing, eyes, dt);
      this.bubble(doing, eyes, dt);
    } else {
      this.wet = Math.max(0, this.wet - dt / DRIP.dries);
      this.drip(doing, dt);
    }
  }

  /** Rings, one to a stroke; and more of them, and stronger, one after another
   *  while they stir it up. */
  private paddle(doing: Doing, eyes: THREE.Vector3, dt: number): void {
    const fast = Math.hypot(doing.velocity.x, doing.velocity.z);
    const hard = THREE.MathUtils.smoothstep(fast, 0.2, PERSON.swim);
    const [idle, full] = SWIM.every;
    const {stir} = doing;
    const every = THREE.MathUtils.lerp(idle, full, hard);
    this.stroke -= dt / (stir > 0 ? SWIM.stir.every : every);
    if (this.stroke > 0 || dt === 0) {
      return;
    }
    this.stroke = 1;
    this.ring = (this.ring + 1) % SWIM.rings;
    const [weak, strong] = SWIM.power;
    const power = Math.max(
      THREE.MathUtils.lerp(weak, strong, hard),
      stir > 0 ? THREE.MathUtils.lerp(...SWIM.stir.power, stir) : 0,
    );
    strokes.value[this.ring].set(eyes.x, eyes.z, 0, power);
  }

  /** Bubbles that come up all round them while they stir it up. */
  private bubble({stir}: Doing, eyes: THREE.Vector3, dt: number): void {
    const S = SWIM.stir;
    if (stir === 0) {
      this.bubbles = 0;
      return;
    }
    // A few from the start, or for the first second nothing seems to happen.
    this.bubbles += S.bubbles * (0.2 + 0.8 * stir) * dt;
    for (; this.bubbles >= 1; this.bubbles--) {
      const a = Math.random() * Math.PI * 2;
      const far = THREE.MathUtils.lerp(S.near, S.far, stir);
      const r = some(0.25, 1) * far;
      const out = some(0.3, 1) * S.drift;
      // Most of them small.
      const big = Math.random() ** 2;
      this.at.set(
        eyes.x + Math.cos(a) * r,
        -some(0.4, 1) * S.under,
        eyes.z + Math.sin(a) * r,
      );
      this.drops.add({
        at: this.at,
        x: Math.cos(a) * out,
        y: S.up * some(0.7, 1.2),
        z: Math.sin(a) * out,
        size: THREE.MathUtils.lerp(...S.size, big),
        lasts: some(...S.lasts),
        color: WHITE,
        bubble: true,
      });
    }
  }

  private skim(doing: Doing, eyes: THREE.Vector3, dt: number): void {
    const {velocity, skim} = doing;
    if (skim < 0.1 || dt === 0) {
      return;
    }
    const fast = Math.hypot(velocity.x, velocity.z) || 1;
    const fx = velocity.x / fast;
    const fz = velocity.z / fast;
    // From just behind their hand, out to both sides and back a little.
    this.owed += SKIM.drops * skim * dt;
    for (; this.owed >= 1; this.owed--) {
      const side = Math.random() < 0.5 ? -1 : 1;
      // Two sheets of it, with less between.
      const out = side * (3.6 - 3.2 * Math.random() * Math.random());
      const on = fast * some(0.25, 0.6);
      const back = some(0, fast * dt) - 0.3;
      this.at.set(
        eyes.x - fx * back - fz * side * 0.25,
        0.03,
        eyes.z - fz * back + fx * side * 0.25,
      );
      this.drops.add({
        at: this.at,
        x: fx * on - fz * out,
        y: some(1.4, 5.2) * (0.4 + 0.6 * skim),
        z: fz * on + fx * out,
        size: some(0.006, 0.02),
        lasts: 1.4,
        low: 0,
        color: side > 0 ? WHITE : PALE,
        thick: 0.9,
      });
    }
    this.misty += SKIM.mist * skim * dt;
    for (; this.misty >= 1; this.misty--) {
      const out = some(-1.6, 1.6);
      this.at.set(eyes.x - fx * 0.5, 0.2, eyes.z - fz * 0.5);
      this.drops.add({
        at: this.at,
        x: fx * fast * 0.3 - fz * out,
        y: some(0.6, 2),
        z: fz * fast * 0.3 + fx * out,
        size: some(0.2, 0.42),
        lasts: 0.7,
        color: MIST,
        soft: true,
        thick: 0.13,
      });
    }
  }

  /** Two great sheets of it off a horse's shoulders, and a cloud behind. */
  private surge({feet, velocity, surge}: Doing, dt: number): void {
    if (surge < 0.1 || dt === 0) {
      return;
    }
    const S = HORSES.surge;
    const fast = Math.hypot(velocity.x, velocity.z) || 1;
    // Less as it stops, or its own mist would catch up with it.
    const much = surge * Math.min(1, fast / HORSES.fastest);
    const fx = velocity.x / fast;
    const fz = velocity.z / fast;
    const put = (ahead: number, aside: number, y: number): THREE.Vector3 =>
      this.at.set(
        feet.x + fx * ahead - fz * aside,
        y,
        feet.z + fz * ahead + fx * aside,
      );
    this.sheets += S.drops * much * dt;
    for (; this.sheets >= 1; this.sheets--) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const out = side * S.out * some(0.35, 1) * much;
      const on = fast * some(0.35, 0.7);
      this.drops.add({
        at: put(0.8 - some(0, fast * dt), side * 0.3, 0.05),
        x: fx * on - fz * out,
        y: S.up * some(0.3, 1) * much,
        z: fz * on + fx * out,
        size: some(...S.size),
        lasts: 2,
        low: 0,
        color: Math.random() < 0.6 ? WHITE : PALE,
        thick: 0.9,
      });
    }
    this.clouds += S.mist * much * dt;
    for (; this.clouds >= 1; this.clouds--) {
      const out = some(-3, 3);
      this.drops.add({
        at: put(-1 - some(0, fast * dt), out * 0.15, 0.3),
        x: fx * fast * 0.25 - fz * out,
        y: some(1, 4) * much,
        z: fz * fast * 0.25 + fx * out,
        size: some(...S.puff),
        lasts: 0.9,
        color: MIST,
        soft: true,
        thick: 0.14,
      });
    }
  }

  private drip(doing: Doing, dt: number): void {
    const {feet, size, velocity} = doing;
    this.dripping += DRIP.drops * this.wet * this.wet * dt;
    for (; this.dripping >= 1; this.dripping--) {
      // Off their clothes, and not from inside them.
      if (!this.wetPart(this.at)) {
        continue;
      }
      this.at.x += feet.x + some(-0.09, 0.09) * size;
      this.at.y += feet.y;
      this.at.z += feet.z + some(-0.09, 0.09) * size;
      this.drops.add({
        at: this.at,
        x: velocity.x * 0.9,
        // Left behind on the way up. Carried along, they would go past the head
        // of anybody who then slowed down.
        y: velocity.y * (velocity.y > 0 ? 0.45 : 0.9) - 0.4,
        z: velocity.z * 0.9,
        size: some(0.012, 0.026) * size,
        lasts: some(0.5, 0.9),
        // Not through the ground they are stood on.
        low: feet.y - (doing.way === "foot" ? 0 : 100),
        color: PALE,
      });
    }
  }
}
