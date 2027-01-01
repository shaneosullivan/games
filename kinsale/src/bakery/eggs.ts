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
import {Pool, Spring, cooks} from "./food";
import {Pan} from "./pan";

// Two fried eggs. An egg is picked up with a finger and knocked on the edge of the
// pan until it cracks, then let go of over it. In there the white runs and sets,
// the yolk wobbles on its spring, and both slide about once they are done.

const E = BAKERY.egg;
const P = BAKERY.pan;
const SHELL = 0xe2a878;

const hit = new THREE.Vector3();
const spot = new THREE.Vector3();
const FLAT = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const UPRIGHT = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.03);

/** Half a shell, with a broken edge. `way` is 1 for the top of it. */
function half(way: number): THREE.Mesh {
  const shape = new THREE.SphereGeometry(
    E.r,
    28,
    12,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  const at = shape.getAttribute("position");
  for (let k = 0; k < at.count; k++) {
    const [x, y, z] = [at.getX(k), at.getY(k), at.getZ(k)];
    const t = Math.atan2(z, x);
    // The halves fit: what one has too much of, the other has too little.
    const jag = 0.0022 * (Math.sin(t * 7) + Math.sin(t * 12 + 1)) * way;
    const low = 1 - y / E.r;
    at.setXYZ(k, x, (y * (way > 0 ? 1.45 : 1.2) + jag * low ** 3) * way, z);
  }
  if (way < 0) {
    const index = shape.getIndex()!;
    for (let k = 0; k < index.count; k += 3) {
      const keep = index.getX(k);
      index.setX(k, index.getX(k + 1));
      index.setX(k + 1, keep);
    }
  }
  shape.computeVertexNormals();
  const out = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({color: SHELL, roughness: 0.6}),
  );
  const within = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({
      color: 0xfdf6ea,
      roughness: 0.4,
      side: THREE.BackSide,
    }),
  );
  within.scale.setScalar(0.97);
  out.castShadow = true;
  out.add(within);
  return out;
}

class Shell {
  readonly group = new THREE.Group();
  readonly v = new THREE.Vector3();
  cracked = 0;
  /** How many bits have come off it. */
  bits = 0;
  opened = -1;
  private readonly halves = [half(1), half(-1)];

  constructor() {
    this.group.add(...this.halves);
  }

  show(): void {
    const [top, low] = this.halves;
    const t = Math.max(0, this.opened);
    const apart = Math.min(1, t / 0.18);
    const gap = Math.min(0.0016, this.cracked * 0.0012);
    top.position.set(-0.024 * apart, gap, 0);
    low.position.set(0.024 * apart, -gap, 0);
    top.rotation.z = 1.5 * apart + gap * 20;
    low.rotation.z = -1.5 * apart - gap * 12;
  }
}

/** A bit of shell, with points to it. */
function chip(): THREE.Mesh {
  const big = 0.006 + Math.random() * 0.0035;
  const at: Array<number> = [];
  const n = 5;
  for (let k = 0; k < n; k++) {
    const [a, b] = [k, k + 1].map(i => {
      const t = ((i % n) / n) * Math.PI * 2;
      const r = big * (0.6 + 0.4 * Math.sin((i % n) * 2.6 + big * 4e3));
      return [Math.cos(t) * r, 0, Math.sin(t) * r];
    });
    // It is curved, as what it came off was.
    at.push(0, big * 0.32, 0, ...b, ...a);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  shape.computeVertexNormals();
  const one = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({
      color: SHELL,
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
  );
  one.castShadow = true;
  one.rotation.set(
    (Math.random() - 0.5) * 0.9,
    Math.random() * 6,
    (Math.random() - 0.5) * 0.9,
  );
  return one;
}

/** One that is in the pan. */
class Egg {
  readonly group = new THREE.Group();
  readonly v = new THREE.Vector2();
  done = 0;
  broken = false;
  readonly pool: Pool;
  private readonly yolk: THREE.Mesh;
  private readonly look: Record<string, THREE.IUniform>;
  private readonly gold: Record<string, THREE.IUniform>;
  private readonly sway = [new Spring(0, 520, 7), new Spring(0, 520, 7)];
  private readonly squash = new Spring(1, 620, 8);
  private flat = 1;

  constructor(x: number, z: number, hard: number) {
    this.look = {done: {value: 0}, seed: {value: Math.random() * 20}};
    const white = cooks(
      /* glsl */ `
      vec2 q = vFood - 0.5;
      float out1 = length(q) * 2.0;
      float n = fMany(vFood * 7.0 + seed);
      // It sets from the outside in, and under the yolk last of all.
      float set = smoothstep(0.0, 0.28, done * 1.35 - (1.0 - out1) * 0.72 + (n - 0.5) * 0.35);
      c = mix(vec3(0.93, 0.9, 0.78), vec3(0.97, 0.965, 0.94), set);
      a = mix(0.34, 1.0, set);
      float crisp = smoothstep(0.75, 1.35, done + (n - 0.5) * 0.7 + (out1 - 0.88) * 2.2);
      c = mix(c, vec3(0.62, 0.33, 0.1), crisp * 0.85);
      float burnt = smoothstep(1.55, 2.3, done + (n - 0.5) * 0.8 + (out1 - 0.8));
      c = mix(c, vec3(0.06, 0.04, 0.03), burnt);`,
      this.look,
      {
        roughness: 0.22,
        transparent: true,
        clearcoat: 0.5,
        clearcoatRoughness: 0.2,
      },
    );
    this.gold = {done: this.look.done};
    const yolk = cooks(
      /* glsl */ `
      c = mix(vec3(1.0, 0.5, 0.02), vec3(0.98, 0.7, 0.2), smoothstep(0.9, 1.9, done));
      c = mix(c, vec3(0.3, 0.16, 0.05), smoothstep(2.0, 2.8, done));`,
      this.gold,
      {roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06},
    );
    this.pool = new Pool(white.material, E.thick, 0.1);
    this.pool.much = E.white;
    this.yolk = new THREE.Mesh(
      new THREE.SphereGeometry(E.yolk, 32, 20),
      yolk.material,
    );
    this.yolk.matrixAutoUpdate = false;
    this.yolk.castShadow = true;
    this.group.add(this.pool.mesh, this.yolk);
    this.group.position.set(x, 0.0012, z);
    this.squash.v = -Math.min(14, 9 * hard);
    this.squash.x = 0.72;
  }

  get wide(): number {
    return this.pool.wide;
  }

  break(): void {
    this.broken = true;
  }

  step(dt: number, pan: Pan, heat: number): void {
    const {pool, v, group} = this;
    this.done += (dt / E.takes) * (heat / 0.5) ** 1.25;
    this.look.done.value = this.done;
    pool.firm = Math.min(0.97, this.done * 1.5);
    const lean = Math.sin(pan.up);
    // It stays where it was while the pan goes, until that drags it along. Stuck
    // to begin with, and then it slides.
    const grip = 26 - 21 * Math.min(1, this.done / 0.7);
    v.x += -pan.pull.x * dt * 0.85;
    v.y += -pan.pull.z * dt * 0.85 + BAKERY.gravity * lean * dt;
    v.multiplyScalar(Math.exp(-grip * dt));
    group.position.x += v.x * dt;
    group.position.z += v.y * dt;
    const room = Math.max(0.01, P.r - this.wide * 0.8);
    const off = Math.hypot(group.position.x, group.position.z);
    if (off > room) {
      const [nx, nz] = [group.position.x / off, group.position.z / off];
      group.position.x = nx * room;
      group.position.z = nz * room;
      const into = v.x * nx + v.y * nz;
      if (into > 0) {
        v.x -= nx * into * 1.4;
        v.y -= nz * into * 1.4;
      }
    }
    // What the pool is not to go past is the side of the pan, from where it is.
    pool.x = group.position.x;
    pool.z = group.position.z;
    pool.mesh.position.set(-pool.x, 0, -pool.z);
    pool.step(dt, [-pan.pull.x * 0.02, lean], P.r + 0.003);

    const soft = 1 - Math.min(0.85, this.done * 0.5);
    const [sx, sz] = [pan.pull.x - v.x * 9, pan.pull.z - v.y * 9].map(
      (push, k) =>
        this.sway[k].step(
          THREE.MathUtils.clamp(-push * 0.016 * soft, -0.7, 0.7),
          dt,
        ),
    );
    const tall = THREE.MathUtils.clamp(
      this.squash.step(
        1 - THREE.MathUtils.clamp(pan.pull.y * 0.012, -0.4, 0.4),
        dt,
      ),
      0.5,
      1.5,
    );
    this.flat +=
      ((this.broken ? 0.2 : 0.62) - this.flat) * (1 - Math.exp(-3 * dt));
    const high = this.flat * tall;
    const wide = this.broken ? 1.75 : Math.min(1.25, 1 / Math.sqrt(tall));
    // Its top goes over and its foot does not.
    const foot = E.yolk * high * 0.72 + E.thick * 0.4;
    this.yolk.matrix.set(
      wide,
      sx * high,
      0,
      0,
      0,
      high,
      0,
      foot,
      0,
      sz * high,
      wide,
      0,
      0,
      0,
      0,
      1,
    );
  }
}

export class Eggs implements Cook {
  readonly group = new THREE.Group();
  readonly pan = new Pan();
  dish: Dish | null = null;
  asks: Asks = {view: "pan", hint: ""};
  private readonly all: Array<Egg> = [];
  private shell: Shell | null = null;
  private held: THREE.Vector3 | null = null;
  private dragging = false;
  private readonly start = {x: 0, y: 0};
  private readonly home = new THREE.Vector3(-0.2, E.r * 1.2, 0.03);
  /** Shell in with the eggs, and the bit that they have hold of. */
  readonly chips: Array<THREE.Mesh> = [];
  private picked: THREE.Mesh | null = null;
  private readonly pinch = new THREE.Vector3();
  private knocked = 0;
  private serving = -1;
  private oops = 0;
  private said = "";
  private readonly bases = [new THREE.Group(), new THREE.Group()];

  constructor(private readonly kit: Kit) {
    this.group.add(this.pan.group);
    this.next();
  }

  private next(): void {
    this.shell = new Shell();
    this.shell.group.position.copy(this.home);
    this.group.add(this.shell.group);
    this.held = null;
  }

  private say(words: string): void {
    this.said = words;
    this.oops = 2.6;
  }

  down(finger: Finger): void {
    const {shell} = this;
    this.start.x = finger.x;
    this.start.y = finger.y;
    let least: number = E.picks;
    for (const one of this.serving < 0 ? this.chips : []) {
      const off = finger.ray.distanceToPoint(one.getWorldPosition(spot));
      if (off < least) {
        least = off;
        this.picked = one;
      }
    }
    if (this.picked) {
      // Out of the egg, and up with the finger.
      this.group.attach(this.picked);
      this.pinch.copy(this.picked.position);
      this.kit.sound.pop();
      this.move(finger);
      return;
    }
    if (shell && shell.opened < 0) {
      const off = finger.ray.distanceToPoint(shell.group.position);
      // A finger is a good bit wider than an egg.
      if (off < 0.06) {
        this.held = new THREE.Vector3();
        this.move(finger);
        return;
      }
    }
    this.dragging = this.all.length > 0;
  }

  move(finger: Finger): void {
    if (this.picked) {
      FLAT.constant = -0.04;
      if (finger.ray.intersectPlane(FLAT, hit)) {
        this.pinch.copy(hit);
      }
    } else if (this.held) {
      const on = finger.ray.intersectPlane(UPRIGHT, hit);
      if (on) {
        this.held.copy(on);
        this.held.y = Math.max(-0.01, on.y + 0.02);
      }
    } else if (this.dragging) {
      const {to} = this.pan;
      const c = THREE.MathUtils.clamp;
      to.x = c((finger.x - this.start.x) * 0.5, -0.12, 0.12);
      to.z = c((finger.y - this.start.y) * 0.5, -0.1, 0.1);
    }
  }

  up(): void {
    const {shell, picked} = this;
    this.picked = null;
    if (picked) {
      const {x, z} = picked.position;
      if (Math.hypot(x, z) > P.r + 0.012) {
        // Out of the pan, and that is the last of it.
        this.chips.splice(this.chips.indexOf(picked), 1);
        this.group.remove(picked);
        this.kit.sound.clink();
        this.say(
          this.chips.length
            ? "Got a bit! There is more"
            : "All the shell is out!",
        );
      } else {
        this.sink(picked);
      }
      return;
    }
    if (this.held && shell) {
      const {x, y} = shell.group.position;
      if (shell.cracked >= 1 && Math.hypot(x, 0.03) < P.r * 0.8 && y > 0.03) {
        shell.opened = 0;
        shell.v.set(0, 0, 0);
        this.kit.sound.crack(0.6);
      }
    }
    this.held = null;
    this.dragging = false;
    this.pan.still();
  }

  pick(id: string): void {
    if (id === "serve" && this.serving < 0) {
      this.serving = 0;
      this.pan.still();
      this.kit.sound.whoosh();
    }
  }

  step(dt: number, heat: number): void {
    const {pan, all} = this;
    pan.step(dt);
    for (const egg of all) {
      if (this.serving < 0) {
        egg.step(dt, pan, heat);
        const knock = Math.max(Math.hypot(pan.v.x, pan.v.z) * 0.9, 0);
        if (knock > E.breaks && egg.done < 0.55 && !egg.broken) {
          egg.break();
          this.say("A yolk broke! It will still be lovely");
        }
      }
    }
    if (all.length === 2 && this.serving < 0) {
      this.part(all[0], all[1]);
    }
    this.picked?.position.lerp(this.pinch, 1 - Math.exp(-20 * dt));
    if (this.shell) {
      this.handle(this.shell, dt);
    }
    if (this.serving >= 0) {
      this.serve(dt);
    }
    const wet = all.reduce(
      (sum, e) => sum + Math.max(0.25, 1.1 - e.done * 0.5),
      0,
    );
    const burning = all.some(e => e.done > 1.6);
    this.kit.sound.sizzle(
      this.serving < 0 ? Math.min(1, wet) * heat : 0,
      burning,
    );
    this.oops = Math.max(0, this.oops - dt);
    this.tell(burning);
  }

  private part(a: Egg, b: Egg): void {
    spot.copy(b.group.position).sub(a.group.position);
    const off = Math.hypot(spot.x, spot.z) || 0.001;
    const least = (a.wide + b.wide) * 0.78;
    if (off < least) {
      const by = ((least - off) / off) * 0.12;
      a.group.position.x -= spot.x * by;
      a.group.position.z -= spot.z * by;
      b.group.position.x += spot.x * by;
      b.group.position.z += spot.z * by;
    }
  }

  private handle(shell: Shell, dt: number): void {
    const at = shell.group.position;
    const {v} = shell;
    this.knocked = Math.max(0, this.knocked - dt);
    if (shell.opened >= 0) {
      const was = shell.opened;
      shell.opened += dt;
      if (was < 0.12 && shell.opened >= 0.12) {
        this.spill(at.x, at.y);
      }
      // And the shell is off to the bin.
      if (shell.opened > 0.5) {
        at.y += dt * 0.9 * (shell.opened - 0.4);
        at.x -= dt * 0.9;
      }
      shell.show();
      if (shell.opened > 1.1) {
        this.group.remove(shell.group);
        this.shell = null;
        if (this.all.length < E.many) {
          this.next();
        }
      }
      return;
    }
    if (this.held) {
      // As quick as a hand is, and no quicker.
      v.copy(this.held).sub(at).multiplyScalar(16);
      v.clampLength(0, 2.6);
    } else {
      v.y -= BAKERY.gravity * dt;
      v.x *= Math.exp(-2 * dt);
    }
    const fast = v.length();
    at.addScaledVector(v, dt);
    const tall = E.r * 1.18;
    // The edge of the pan, either side; the flat of it; and the top of the cooker.
    const edge = P.r + P.lean;
    const side = Math.abs(Math.abs(at.x) - edge);
    let knock = 0;
    if (side < 0.013 && at.y - tall < P.rim && at.y > P.rim) {
      knock = Math.max(0, -v.y);
      at.y = P.rim + tall;
    } else if (at.y < P.rim + tall * 0.6 && side < E.r) {
      // Against it, from one side or the other.
      const way = Math.sign(Math.abs(at.x) - edge) * Math.sign(at.x);
      knock = Math.max(0, -v.x * way);
      at.x = Math.sign(at.x) * edge + way * E.r;
    } else if (at.y - tall < 0) {
      knock = Math.max(0, -v.y);
      at.y = tall;
      v.x *= 0.5;
      // Left anywhere out of reach it rolls back to where it was.
      if (!this.held) {
        at.x += (this.home.x - at.x) * (1 - Math.exp(-3 * dt));
      }
    }
    if (knock > 0 && !this.held) {
      v.y = Math.abs(v.y) > 0.2 ? Math.abs(v.y) * 0.25 : 0;
    }
    const over = Math.abs(at.x) < P.r;
    if (!this.held && knock > E.smashes * (shell.cracked ? 0.35 : 1) && over) {
      // Dropped in from a height. That is one way to do it.
      shell.opened = 0.12;
      this.spill(at.x, at.y, true);
    } else if (knock > E.cracks && this.knocked === 0) {
      this.knocked = 0.16;
      const was = shell.cracked;
      // A gentle knock is a clean crack. A hard one, or one too many, is not.
      shell.bits +=
        Math.max(0, Math.round((knock - E.chips) * E.chipped)) +
        (was >= 1 ? 1 : 0);
      shell.cracked += Math.min(1, knock / 0.95);
      this.kit.sound.crack(Math.min(1, fast));
      if (was < 1 && shell.cracked >= 1) {
        this.kit.sound.crack(1);
      }
    }
    shell.group.rotation.z = THREE.MathUtils.clamp(-v.x * 0.25, -0.5, 0.5);
    shell.show();
  }

  private spill(x: number, from: number, dropped = false): void {
    const hard = Math.sqrt(2 * BAKERY.gravity * Math.max(0.01, from));
    const egg = new Egg(
      THREE.MathUtils.clamp(x - this.pan.group.position.x, -0.08, 0.08),
      (Math.random() - 0.5) * 0.03,
      hard,
    );
    // Not in on top of the one before it.
    if (
      this.all[0] &&
      Math.abs(this.all[0].group.position.x - egg.group.position.x) < 0.05
    ) {
      egg.group.position.x = this.all[0].group.position.x > 0 ? -0.06 : 0.06;
    }
    if (dropped) {
      egg.break();
      this.say("Splat! The yolk broke, but it will still be lovely");
    }
    this.all.push(egg);
    this.pan.group.add(egg.group);
    const bits = Math.min(5, (this.shell?.bits ?? 0) + (dropped ? 4 : 0));
    for (let k = 0; k < bits; k++) {
      const one = chip();
      const a = Math.random() * 7;
      const r = 0.024 + Math.random() * 0.016;
      one.position.set(Math.cos(a) * r, E.thick + 0.0006, Math.sin(a) * r);
      egg.group.add(one);
      this.chips.push(one);
    }
    if (bits && !dropped) {
      this.say("Oh no, some shell fell in! Pick it out");
    }
    this.kit.sound.splat(0.9);
  }

  /** Let go of in the pan, and it is back in an egg. */
  private sink(one: THREE.Mesh): void {
    const near1 = this.all.reduce((a, b) =>
      a.group.getWorldPosition(hit).distanceTo(one.position) <
      b.group.getWorldPosition(spot).distanceTo(one.position)
        ? a
        : b,
    );
    near1.group.attach(one);
    const {position} = one;
    const k = Math.min(
      1,
      (near1.wide * 0.9) / Math.max(1e-4, Math.hypot(position.x, position.z)),
    );
    position.set(position.x * k, E.thick + 0.0006, position.z * k);
  }

  /** Over to the plate, and off the end of the pan on to it. */
  private serve(dt: number): void {
    const {pan, all} = this;
    const was = this.serving;
    this.serving += dt;
    const t = this.serving;
    const over = THREE.MathUtils.smoothstep(t, 0, 0.9);
    const back = THREE.MathUtils.smoothstep(t, 1.9, 2.5);
    const {at} = BAKERY.views.plate;
    pan.group.position.set(
      (at[0] - 0.02) * over * (1 - back),
      0.11 * over * (1 - back),
      -0.1 * over * (1 - back),
    );
    pan.group.rotation.set(
      -0.75 * THREE.MathUtils.smoothstep(t, 0.9, 1.4) * (1 - back),
      0,
      0,
    );
    pan.group.updateMatrixWorld();
    if (was < 1.15 && t >= 1.15) {
      all.forEach((egg, k) => {
        this.bases[k].position.copy(egg.group.getWorldPosition(spot));
        this.group.worldToLocal(this.bases[k].position);
        this.group.add(this.bases[k]);
        egg.group.position.set(0, 0, 0);
        this.bases[k].add(egg.group);
        egg.pool.mesh.position.set(-egg.pool.x, 0, -egg.pool.z);
      });
    }
    if (t >= 1.15) {
      all.forEach((_, k) => {
        const base = this.bases[k].position;
        const to =
          at[0] +
          (all.length > 1
            ? (k ? 0.045 : -0.045) *
              (all[0].group.position.x > all[1].group.position.x ? -1 : 1)
            : 0);
        const fall = 1 - Math.exp(-7 * dt);
        base.x += (to - base.x) * fall;
        base.z += (0.03 + (k ? 0.012 : -0.008) - base.z) * fall;
        base.y = Math.max(0.0125 + k * 0.001, base.y - dt * 0.42);
      });
      if (was < 1.35 && t >= 1.35) {
        this.kit.sound.splat(0.5);
      }
    }
    if (t > 2.8 && !this.dish) {
      const mean = all.reduce((s, e) => s + e.done, 0) / all.length;
      const marks = [
        {says: "Cooked just right", got: near(mean, 1.05, 0.75)},
        {
          says: "Yolks in one piece",
          got: all.filter(e => !e.broken).length / all.length,
        },
        {says: "Two eggs", got: all.length / E.many},
        {says: "No shell in it", got: Math.max(0, 1 - this.chips.length / 3)},
      ];
      this.dish = {marks, stars: starsFor(marks)};
    }
  }

  private tell(burning: boolean): void {
    const {all, shell} = this;
    const least = all.length ? Math.min(...all.map(e => e.done)) : 0;
    const waiting = all.length === E.many && !shell;
    const view = this.serving > 0.3 ? "plate" : "pan";
    const serve =
      all.length > 0 && least > 0.6 && this.serving < 0 && !this.held
        ? [{id: "serve", art: "🍽️", says: "On to the plate"}]
        : [];
    let hint = "";
    let bad = false;
    let done: number | undefined;
    if (this.serving >= 0) {
      hint = "";
    } else if (burning) {
      hint = "They are burning! On to the plate, quick";
      bad = true;
    } else if (this.oops > 0) {
      hint = this.said;
    } else if (this.chips.length) {
      hint = "There is shell in it. Drag it out of the pan";
      done = waiting ? Math.min(1, least) : undefined;
    } else if (waiting) {
      done = Math.min(1, least);
      hint =
        least >= 0.95
          ? "Lovely! On to the plate with them"
          : least > 0.6
            ? "Nearly done. Give the pan a shake"
            : "Listen to that sizzle! The white goes from clear to white";
    } else if (shell && shell.opened < 0) {
      hint =
        shell.cracked >= 1
          ? "It is cracked! Hold it over the pan and let go"
          : shell.cracked > 0
            ? "One more knock"
            : all.length
              ? "And another egg"
              : "Pick up the egg, and knock it on the edge of the pan";
    }
    this.asks = {view, hint, bad, done, heat: this.serving < 0, picks: serve};
  }

  meal(): Meal {
    return {
      parts: this.bases,
      lies: (x, z) => {
        for (const egg of this.all) {
          const at = egg.group.getWorldPosition(spot);
          if (Math.hypot(x - at.x, z - at.z) < egg.wide * 0.92) {
            return at.y + E.thick;
          }
        }
        return null;
      },
      // It is too thin for anybody to see what it is like in there.
      inside: null,
    };
  }

  dispose(): void {
    this.kit.sound.sizzle(0, false);
  }
}
