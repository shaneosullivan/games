import * as THREE from "three";
import {PUB} from "../config";
import type {Sound} from "../core/sound";
import {t} from "../core/words";
import type {Wear} from "../person/gloves";
import {CLOTHES, type Look, SKINS} from "../person/look";
import type {Picture} from "../render/picture";
import {type PubGlass, buildPub} from "../ui/pub";
import {Barman} from "./barman";
import {Drinking, Tilt} from "./drink";
import {pintForJoe} from "./joe";
import type {Card} from "../together/play";
import {drawPint} from "./picture";
import {Pint} from "./pint";
import {PubSound} from "./pubSound";
import {type Room, buildRoom} from "./room";
import {Spill} from "./spill";
import {
  type Brand,
  Levels,
  Slosh,
  Stout,
  flowOf,
  inside,
  outside,
  shown,
} from "./stout";

// A visit to Sam's: in at the door, about the room, behind the counter to pull a
// pint, and then the drinking of it. The room is a scene of its own, and while
// they are in it nothing of the town is drawn or goes on.

const {clamp, degToRad, smoothstep} = THREE.MathUtils;
const BEST = "kinsale.pint";
const RIGHT = new THREE.Vector3(1, 0, 0);

const spot = new THREE.Vector3();
const going = new THREE.Vector3();
const look = new THREE.Vector3();
const axis = new THREE.Vector3();

type Falls = "glass" | "outside" | "tray";

/** Their own arms, in what they have on. */
export function sleevesOf({skin, top}: Look): Wear {
  return {
    skin: new THREE.Color(SKINS[skin]),
    cloth: new THREE.Color(CLOTHES[top]),
    cuff: new THREE.Color(CLOTHES[top]),
  };
}

export class Pub {
  /** Nothing of the town is to be drawn. */
  on = false;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(PUB.fov, 1, 0.03, 40);
  readonly glass: PubGlass;
  readonly stage = {mode: "walk" as "walk" | "pour" | "drink"};
  stout = new Stout();
  /** Told as they start on a glass, and what it was worth: for a round of them
   *  with others, which is together/barRound.ts. */
  onStart: () => void = () => {};
  onScore: (card: Card) => void = () => {};
  readonly tilt = new Tilt();
  readonly drinking = new Drinking();
  private readonly noises: PubSound;
  private room: Room | null = null;
  private making: Promise<void> | null = null;
  private readonly rig = new THREE.Group();
  /** What goes from one tap to the other: the arms and the glass. */
  private readonly hands = new THREE.Group();
  private readonly barman = new Barman();
  private readonly spill = new Spill();
  private readonly pints = new Map<Brand, {pint: Pint; levels: Levels}>();
  private readonly stream: THREE.Mesh<
    THREE.CylinderGeometry,
    THREE.ShaderMaterial
  >;
  private readonly lamp = new THREE.SpotLight(0xffeed6, 2.6, 3, 0.95, 0.6, 1.6);
  private slosh = new Slosh();
  private brand: Brand = "murphys";
  private readonly at = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private bob = 0;
  private leaning = 0;
  private pulled = 0;
  private wasPulled = 0;
  private tray = 0;
  private owed = 0;
  private lost = 0;
  private aside = 0;
  private glanceX = 0;
  private glanceY = 0;
  private swallow = 0;
  private finished = 0;
  /** Seconds the screen has been upright, while they are being asked to stand
   *  it up; null if they are not. */
  private standing: number | null = null;
  /** Whether they have had any of this one. */
  private drank = false;
  private marked = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly picture: Picture,
    sound: Sound,
    private readonly wear: () => Wear,
    private readonly door: {
      opened(): void;
      left(): void;
      /** Goes in by way of another page, if there is no room here. Whether
       *  that is on its way. */
      without?(): Promise<boolean>;
    },
  ) {
    this.noises = new PubSound(sound);
    this.glass = buildPub(host, {
      enter: () => void this.enter(),
      leave: () => void this.leave(),
      behind: () => void this.glass.behind(() => this.start()),
      back: () => void this.glass.behind(() => this.stroll()),
      brand: which => this.pick(which),
      serve: () => this.stout.serve(),
      drink: () => void this.drink(),
      sideways: () => this.stood(),
      again: () => void this.glass.behind(() => this.start()),
      look: (x, y) => this.turn(x, y),
    });
    this.stream = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 0.72, 1, 12, 1, true).translate(0, -0.5, 0),
      new THREE.ShaderMaterial({
        uniforms: {time: {value: 0}, drop: {value: 0.1}},
        vertexShader: /* glsl */ `
          varying vec3 vOwn;
          varying vec3 vN;
          varying vec3 vWorld;
          uniform float time, drop;
          void main() {
            vOwn = position;
            vec3 p = position;
            float down = -p.y * drop;
            p.xz *= 1.0 + 0.1 * sin(down * 170.0 - time * 46.0) + 0.05 * sin(down * 410.0 - time * 70.0);
            vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
            vN = normalize(mat3(modelMatrix) * vec3(normal.x, 0.0, normal.z));
            gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vOwn;
          varying vec3 vN;
          varying vec3 vWorld;
          uniform float time, drop;
          void main() {
            float a = atan(vOwn.x, vOwn.z);
            float run = sin(a * 5.0 + 2.0 * sin(vOwn.y * drop * 60.0 + time * 22.0));
            vec3 c = mix(vec3(0.17, 0.075, 0.028), vec3(0.5, 0.29, 0.13), 0.5 + 0.35 * run);
            float facing = max(0.0, dot(normalize(vN), normalize(cameraPosition - vWorld)));
            c *= 0.45 + 0.75 * facing;
            c += vec3(1.0, 0.92, 0.8) * 0.5 * pow(max(0.0, dot(normalize(vN), normalize(vec3(-0.5, 0.2, -0.5)))), 24.0);
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.stream.visible = false;
    this.stream.frustumCulled = false;
  }

  /** Gets the inside of it ready, which is done as they come up to the door. */
  prepare(): Promise<void> {
    this.making ??= this.make();
    return this.making;
  }

  private async make(): Promise<void> {
    const {scene, rig, hands, barman, spill, lamp} = this;
    // Let the frame they are walking in be finished first.
    await new Promise(done => setTimeout(done, 30));
    this.room = buildRoom();
    scene.add(this.room.group);
    scene.background = new THREE.Color(0x0c0806);
    const [x, z] = PUB.pour.at;
    rig.position.set(x, PUB.bar.top, z);
    rig.rotation.y = Math.PI;
    rig.add(barman.taps, hands);
    for (const brand of Object.keys(PUB.pour.taps) as Array<Brand>) {
      const pint = new Pint(brand);
      hands.add(pint.group);
      this.pints.set(brand, {pint, levels: new Levels(brand)});
    }
    hands.add(barman.arms, this.stream);
    scene.add(rig, spill.group, pintForJoe());

    // Daylight from the windows, and lamps.
    const day = new THREE.DirectionalLight(0xdfeaff, 1.5);
    day.position.set(0.6, 1.6, 4);
    scene.add(new THREE.HemisphereLight(0xffeedb, 0x6b4a38, 2.3), day);
    for (const [lx, ly, lz, colour, power, far] of [
      [-3.3, 1.9, 2.6, 0xffe0b0, 4.2, 5.4],
      [2.7, 1.9, 2.6, 0xffe0b0, 3.4, 4.5],
      [PUB.left + 0.6, 1.35, -0.45, 0xffa04a, 3, 4],
      [0.2, 1.85, -2.75, 0xffe6c0, 3, 3.6],
    ]) {
      const one = new THREE.PointLight(colour, power, far, 1.5);
      one.position.set(lx, ly, lz);
      scene.add(one);
    }
    lamp.position.set(x + 0.32, PUB.bar.top + 0.93, z + 0.1);
    lamp.target.position.set(x, PUB.bar.top, z);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.camera.near = 0.2;
    lamp.shadow.camera.far = 2.4;
    lamp.shadow.bias = -0.0006;
    lamp.shadow.normalBias = 0.004;
    scene.add(lamp, lamp.target);

    try {
      await barman.load();
    } catch {
      // Then the glass is held by nobody, and it can all still be done.
    }
    barman.arms.visible = this.stage.mode === "pour";
    this.show();
    // What brass and glass have to shine with: the room itself, seen from in
    // front of the bar.
    const maker = new THREE.PMREMGenerator(this.renderer);
    rig.visible = false;
    scene.position.set(0, -1.5, -0.6);
    scene.updateMatrixWorld(true);
    scene.environment = maker.fromScene(scene, 0.02, 0.1, 20).texture;
    scene.environmentIntensity = 0.5;
    scene.position.set(0, 0, 0);
    rig.visible = true;
    scene.updateMatrixWorld(true);
    maker.dispose();
    await Promise.race([
      this.picture.prepare(scene, this.camera),
      new Promise(done => setTimeout(done, 4000)),
    ]);
  }

  async enter(): Promise<void> {
    if (this.on) {
      return;
    }
    this.door.opened();
    await this.glass.behind(async () => {
      if (await this.door.without?.()) {
        // The curtain stays shut until this page is gone.
        await new Promise(() => {});
      }
      await this.prepare();
      const [x, z, yaw] = PUB.walk.from;
      this.at.set(x, PUB.walk.eye, z);
      this.yaw = yaw;
      this.pitch = PUB.walk.pitch;
      this.on = true;
      this.stroll();
    }, t("In you go…"));
  }

  private async leave(): Promise<void> {
    await this.glass.behind(() => {
      this.on = false;
      this.noises.quiet();
      this.tilt.stop();
      this.glass.show("town");
      this.door.left();
    });
  }

  /** Another glass, from wherever in there they are. */
  again(): void {
    void this.glass.behind(() => this.start());
  }

  /** Out in the room, on their feet. */
  private stroll(): void {
    const was = this.stage.mode;
    this.stage.mode = "walk";
    this.tilt.stop();
    this.noises.quiet();
    this.barman.arms.visible = false;
    this.stream.visible = false;
    if (was !== "walk") {
      const [x] = PUB.pour.at;
      this.at.set(x - 0.05, PUB.walk.eye, PUB.bar.front + 0.72);
      this.yaw = 0;
      this.pitch = -0.2;
      this.fresh();
    }
    this.glass.show("walk");
  }

  /** Behind the counter, with an empty glass. */
  private start(): void {
    this.onStart();
    this.stage.mode = "pour";
    this.tilt.stop();
    this.barman.show(this.wear());
    this.barman.arms.visible = true;
    this.spill.wipe();
    this.fresh();
    this.aside = PUB.pour.taps[this.brand];
    this.glass.show("pour");
    this.glass.brand(this.brand, false);
  }

  private fresh(): void {
    this.stout = new Stout();
    this.slosh = new Slosh();
    this.glass.tilt.set(0);
    this.glass.pull.set(0);
    this.leaning = this.pulled = this.wasPulled = 0;
    this.tray = this.owed = this.lost = this.finished = 0;
    this.glanceX = this.glanceY = 0;
    this.marked = false;
    this.show();
  }

  private pick(which: Brand): void {
    if (this.stout.full === 0) {
      this.brand = which;
      this.glass.brand(which, false);
      this.show();
      this.noises.clink();
    }
  }

  private show(): void {
    for (const [brand, {pint}] of this.pints) {
      pint.group.visible = brand === this.brand;
    }
  }

  private async drink(): Promise<void> {
    // Asked for at once, while it still counts as their tap.
    const told = this.tilt.start();
    await this.glass.behind(async () => {
      await told;
      const {clientWidth, clientHeight} = this.host;
      this.stage.mode = "drink";
      this.stream.visible = false;
      this.noises.quiet();
      this.fill();
      // A screen stood up is the shape of a pint glass, and one on its side is
      // not. A computer cannot be stood up, so is not asked.
      this.standing =
        clientWidth > clientHeight && navigator.maxTouchPoints > 0 ? 0 : null;
      this.finished = 0;
      this.drank = false;
      this.glass.show("drink");
      this.glass.standUp(this.standing !== null);
      this.glass.lockTip(false);
    });
  }

  private turn(x: number, y: number): void {
    const {turn} = PUB.walk;
    if (this.stage.mode === "walk") {
      this.yaw += x * turn;
      this.pitch = clamp(this.pitch + y * turn * 0.8, -1.1, 0.9);
    } else if (this.stage.mode === "pour") {
      const [a, b] = PUB.pour.glance;
      this.glanceX = clamp(this.glanceX + x * turn * 0.6, -a, a);
      this.glanceY = clamp(this.glanceY + y * turn * 0.6, -b, b);
    } else {
      const {clientWidth, clientHeight} = this.host;
      const across = Math.max(200, Math.min(clientWidth, clientHeight));
      this.drinking.drag(x / across, y / across);
    }
  }

  draw(dt: number): void {
    const {camera, host, glass, scene} = this;
    const aspect = host.clientWidth / Math.max(1, host.clientHeight);
    const keys = glass.keyed(dt);
    if (this.stage.mode === "drink") {
      if (keys) {
        this.drinking.drag(keys * dt * 0.6, 0);
      }
      this.sup(keys !== 0 || glass.held, dt);
      return;
    }
    const sees = this.stage.mode === "pour" ? PUB.pour : PUB;
    const across =
      (2 * Math.atan(Math.tan(degToRad(sees.across / 2)) / aspect) * 180) /
      Math.PI;
    camera.fov = Math.max(sees.fov, Math.min(92, across));
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    if (this.stage.mode === "walk") {
      this.walk(dt);
    } else {
      this.pour(dt);
    }
    this.spill.step(dt);
    if (this.spill.landed > 0) {
      this.lost += this.spill.landed;
      this.spill.landed = 0;
      if (this.lost > 3) {
        this.lost = 0;
        this.noises.splat();
      }
    }
    // Only the hands and the glass ever move.
    this.lamp.shadow.autoUpdate = this.stage.mode === "pour";
    camera.updateMatrixWorld();
    this.picture.draw(scene, camera);
  }

  private walk(dt: number): void {
    const {stick} = this.glass;
    const {speed, eye, round, asks} = PUB.walk;
    const {at, camera} = this;
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const fast = speed * dt;
    const x = (stick.x * c + stick.y * s) * fast;
    const z = (-stick.x * s + stick.y * c) * fast;
    // One way and then the other, so that they slide along whatever it is.
    if (!this.blocked(at.x + x, at.z, round)) {
      at.x += x;
    }
    if (!this.blocked(at.x, at.z + z, round)) {
      at.z += z;
    }
    this.bob += Math.hypot(x, z) * 7.4;
    at.y = eye + 0.014 * Math.sin(this.bob);
    camera.position.copy(at);
    camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    const {bar} = PUB;
    const byFront =
      at.x > bar.left - 0.3 &&
      at.x < bar.right + 0.5 &&
      at.z - bar.front < asks &&
      at.z > bar.front;
    const byArm =
      at.z <= bar.front && bar.left - at.x < asks && at.x < bar.left;
    const behind = at.z < bar.back && at.x > bar.arm && at.x < bar.right;
    this.glass.counter(byFront || byArm || behind);
    this.glass.hint("");
    this.contents(dt, 0);
    this.noises.going({flow: 0, caught: true, full: 0, fizz: 0}, dt);
  }

  private blocked(x: number, z: number, r: number): boolean {
    const d = PUB.deep / 2 - r;
    if (x < PUB.left + r || x > PUB.right - r || Math.abs(z) > d) {
      return true;
    }
    return (this.room?.solids ?? []).some(([x0, z0, x1, z1]) => {
      const dx = x - clamp(x, x0, x1);
      const dz = z - clamp(z, z0, z1);
      return dx * dx + dz * dz < r * r;
    });
  }

  /** From the tray's own way of measuring to the room's. */
  private place(
    x: number,
    y: number,
    z: number,
    to: THREE.Vector3,
  ): THREE.Vector3 {
    const [px, pz] = PUB.pour.at;
    return to.set(px - x, PUB.bar.top + y, pz - z);
  }

  private pour(dt: number): void {
    const {glass, stout, hands, barman, camera} = this;
    const P = PUB.pour;
    const busy = stout.stage !== "done";
    const near = 1 - Math.exp(-14 * dt);
    const [toTilt, toPull] = busy
      ? [glass.tilt.value, glass.pull.value]
      : [0, 0];
    this.leaning += (toTilt - this.leaning) * near;
    this.pulled += (toPull - this.pulled) * near;
    this.aside += (P.taps[this.brand] - this.aside) * (1 - Math.exp(-7 * dt));
    hands.position.x = this.aside;
    const kept = this.pints.get(this.brand);
    if (!kept) {
      return;
    }
    const {pint, levels} = kept;
    const tilt = (this.leaning * Math.PI) / 2;

    // The middle of the mouth of it stays under the spout, until it is nearly
    // flat.
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    const {tall} = PUB.glass;
    const mouth = P.back * smoothstep(this.leaning, 0.6, 0.95);
    pint.group.position.set(0, P.mouth - tall * c, mouth + tall * s);
    pint.group.quaternion.setFromAxisAngle(RIGHT, -tilt);
    // The stout is left behind when the glass goes, and then comes after it.
    const deep = PUB.glass.tall * (0.1 + 0.4 * stout.full);
    this.slosh.step(
      dt,
      pint.group.position.z - deep * s,
      tilt,
      stout.head,
      stout.full > 0.02,
    );
    const lies = tilt + this.slosh.angle;
    levels.lean(lies);
    barman.pose(pint.group, this.brand, this.pulled);

    const flow = flowOf(this.pulled);
    const rate = flow * PUB.stout.flow;
    const [falls, down] = this.fall(pint.group, levels, tilt);
    const caught = falls === "glass";
    const over = stout.step(
      dt,
      caught ? rate : 0,
      caught ? 0 : rate,
      tilt,
      levels.holds,
    );
    this.fly(falls, down, rate * dt);
    if (over > 0) {
      this.brim(over, lies, mouth);
    }
    const {stream} = this;
    stream.visible = flow > 0.015;
    if (stream.visible) {
      const r = 0.0021 + 0.0027 * Math.sqrt(flow);
      const long = Math.max(0.004, P.spout - down);
      stream.position.set(0, P.spout, 0);
      stream.scale.set(r, long, r);
      stream.material.uniforms.drop.value = long;
      stream.material.uniforms.time.value += dt;
    }
    this.contents(dt, Math.max(caught ? flow : 0, this.slosh.lively * 0.7));

    // Where they are looking: over the glass, with a nod towards the tap.
    const [ex, ey, ez] = P.eye.map(
      (from, k) => from + (P.leant[k] - from) * smoothstep(this.pulled, 0.3, 1),
    );
    const [lx, ly, lz] = P.look;
    this.place(this.aside * 0.7 + ex, ey, ez, camera.position);
    this.place(this.aside * 0.9 + lx, ly, lz, look);
    camera.lookAt(look);
    camera.rotateY(this.glanceX);
    camera.rotateX(this.glanceY);

    this.tell(falls, flow, tilt);
    if (this.wasPulled > 0.12 && this.pulled <= 0.12) {
      this.noises.splat();
    }
    this.wasPulled = this.pulled;
    this.noises.going(
      {
        flow,
        caught,
        full: stout.full,
        fizz: stout.full > 0.1 ? stout.cloud : 0,
      },
      dt,
    );
    if (stout.stage === "done") {
      this.finished += dt;
      if (this.finished > 0.7 && !this.marked) {
        this.mark(levels);
      }
    }
  }

  private contents(dt: number, stir: number): void {
    const kept = this.pints.get(this.brand);
    if (!kept) {
      return;
    }
    const {stout} = this;
    const {pint, levels} = kept;
    const swing = this.stage.mode === "pour" ? this.slosh.angle : 0;
    const tilt = (this.leaning * Math.PI) / 2 + swing;
    if (this.stage.mode === "walk") {
      levels.lean(0);
      pint.group.position.set(0.16, 0.021, 0.02);
      pint.group.quaternion.identity();
    }
    const {full, head} = stout;
    const {base} = PUB.glass;
    const lip =
      this.stage.mode === "pour" && Math.abs(tilt) > 0.12
        ? levels.lip
        : Infinity;
    const proud = Math.max(0, full - 1) * 0.16;
    const top =
      full < 0.0005 ? -1 : Math.min(lip + 0.0015, levels.at(full) + proud);
    pint.show(
      {
        top,
        under: Math.min(top - 0.0002, levels.at(Math.max(0, full - head))),
        bottom:
          base * Math.cos(tilt) -
          inside(this.brand, base) * Math.abs(Math.sin(tilt)),
        swing,
        cloud: stout.cloud,
        stir,
        coarse: stout.coarse,
      },
      dt,
    );
  }

  /** Down from the spout to whatever is under it, and how high that is. */
  private fall(
    glass: THREE.Object3D,
    levels: Levels,
    tilt: number,
  ): [Falls, number] {
    const {spout} = PUB.pour;
    const {tall, base} = PUB.glass;
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    const {y: gy, z: gz} = glass.position;
    const {full} = this.stout;
    const top =
      full > 0.001 ? gy + Math.min(levels.at(full), levels.lip) : -Infinity;
    let within = false;
    for (let y = spout; y > 0.022; y -= 0.0015) {
      const [dy, dz] = [y - gy, -gz];
      const up = dy * c - dz * s;
      const off = Math.abs(dy * s + dz * c);
      if (within) {
        if (y <= top || up < base || off > inside(this.brand, up)) {
          return ["glass", y];
        }
      } else if (up >= 0 && up <= tall && off <= outside(this.brand, up)) {
        if (up > tall - 0.006 && off < inside(this.brand, up)) {
          within = true;
        } else {
          return ["outside", y];
        }
      }
    }
    return ["tray", 0.022];
  }

  /** What misses. */
  private fly(falls: Falls, down: number, much: number): void {
    if (falls === "glass" || much <= 0) {
      return;
    }
    const {jumps, tray, drop: each} = PUB.spill;
    this.owed += much * jumps;
    while (this.owed > each) {
      this.owed -= each;
      const a = Math.random() * Math.PI * 2;
      const out = 0.12 + Math.random() * 0.55;
      this.place(this.aside, down + 0.004, 0, spot);
      going.set(
        Math.cos(a) * out,
        0.35 + Math.random() * 0.95,
        Math.sin(a) * out,
      );
      // Off the side of the glass more of it goes over whoever has it.
      if (falls === "outside") {
        going.z -= 0.22;
        going.y *= 0.5;
      }
      this.spill.fling(spot, going, each, Math.random() < 0.3);
    }
    const rest = much * (1 - jumps);
    if (this.tray < tray) {
      this.tray += rest;
      return;
    }
    // The tray is full, and it comes over the edge of that.
    const x = this.aside + (Math.random() - 0.5) * 0.3;
    this.place(x, 0, 0.09 + Math.random() * 0.03, spot);
    this.spill.pour(spot.x, spot.z, rest);
  }

  /** Over the lip of the glass. */
  private brim(much: number, tilt: number, mouth: number): void {
    const r = outside(this.brand, PUB.glass.tall);
    this.owed += much;
    const {drop: each} = PUB.spill;
    while (this.owed > each) {
      this.owed -= each;
      if (Math.abs(tilt) < 0.12) {
        // All the way round, and down the outside of it.
        const a = Math.random() * Math.PI * 2;
        axis.set(Math.cos(a) * r, PUB.pour.mouth, Math.sin(a) * r);
        this.place(this.aside + axis.x, axis.y, axis.z, spot);
        going.set(-Math.cos(a) * 0.07, 0, -Math.sin(a) * 0.07);
      } else {
        const x = (Math.random() - 0.5) * 0.022;
        this.place(
          this.aside + x,
          PUB.pour.mouth - r * Math.abs(Math.sin(this.leaning * 1.57)),
          mouth - Math.sign(tilt) * r * Math.cos(this.leaning * 1.57),
          spot,
        );
        // Thrown, if it was swinging.
        const thrown = 1 + 3 * Math.abs(this.slosh.angle);
        going.set(
          -x * 2,
          0.5 * Math.abs(this.slosh.angle),
          Math.sign(tilt) * (0.14 + Math.random() * 0.12) * thrown,
        );
      }
      this.spill.fling(spot, going, each, this.stout.head > 0.02);
    }
  }

  private tell(falls: Falls, flow: number, tilt: number): void {
    const {glass, stout} = this;
    const {full, stage} = stout;
    const turned = (tilt * 180) / Math.PI;
    const begun = full > 0.004 || stout.spilt > 0.004;
    glass.brand(this.brand, begun);
    const ended = stage !== "pour" && stout.settled && flow === 0;
    glass.serve(ended && stage !== "done" && full < 0.94);
    if (stage === "done") {
      glass.hint("");
      glass.serve(false);
    } else if (flow > 0 && falls !== "glass") {
      glass.hint("It is going everywhere! Get the glass under the tap", true);
    } else if (this.slosh.lively > 0.55 && full > 0.5) {
      glass.hint("Steady! It is slopping about", true);
    } else if (flow > 0 && full > 0.985) {
      glass.hint("That is full! Shut the tap", true);
    } else if (stage === "pour") {
      if (full > 0.76) {
        glass.hint(
          flow > 0
            ? "Stop there! Shut the tap"
            : "Now stand the glass up straight",
        );
      } else if (flow > 0) {
        glass.hint(
          Math.abs(turned - 45) > 14
            ? "Hold it at 45°, so it slides in without churning"
            : "Lovely. Keep it going until it is 80% full",
        );
      } else if (Math.abs(turned - 45) > 12) {
        glass.hint("Tilt the glass to 45°");
      } else {
        glass.hint("Now pull the tap towards you");
      }
    } else if (stage === "settle") {
      const done = clamp(1 - (stout.cloud - PUB.stout.settled), 0, 1);
      glass.hint(
        stout.settled
          ? "Now open the tap a little, and fill it to the top"
          : stout.cloud > 0.45
            ? "Let it settle. Bubbles rise in the middle and are dragged down the sides"
            : "Nearly there. Tiny bubbles are packing into a firm head",
        false,
        stout.settled ? null : done,
      );
    } else {
      glass.hint(
        flow > 0
          ? "Slowly, now. Too fast will break up the head"
          : full > 0.93
            ? "Leave it stand a moment"
            : "A little more, up to the top",
      );
    }
  }

  private mark(levels: Levels): void {
    const {stout} = this;
    this.marked = true;
    levels.lean(0);
    const head = levels.at(stout.full) - levels.at(stout.full - stout.head);
    const score = stout.score(head);
    let best = 0;
    try {
      best = Number(localStorage.getItem(BEST)) || 0;
      if (score.total > best) {
        localStorage.setItem(BEST, `${score.total}`);
      }
    } catch {
      // Not allowed to keep anything: then every one is the best yet.
    }
    this.noises.clink();
    // Drawn now, and not when it is asked for: a browser only lets a picture be
    // copied in the moment of a tap.
    const {full, head: froth, coarse} = stout;
    const picture = drawPint(
      {brand: this.brand, full, head: froth, coarse},
      score,
      score.total >= best,
    );
    this.glass.score(score, best, picture);
    this.onScore({
      brand: this.brand,
      total: score.total,
      marks: score.marks.map(mark => ({id: mark.id, ...shown(mark)})),
    });
  }

  private fill(): void {
    const {clientWidth, clientHeight} = this.host;
    const {head, full} = this.stout;
    this.drinking.fill(clientWidth, clientHeight, head / Math.max(0.3, full));
  }

  /** It is upright, or it is not going to be: off they go. */
  private stood(): void {
    this.standing = null;
    this.glass.standUp(false);
  }

  private sup(held: boolean, dt: number): void {
    const {drinking, noises, glass, tilt} = this;
    if (this.standing !== null) {
      // Poured afresh for every picture until it is the right way up, so it
      // stands there level and full, however it is turned.
      const {clientWidth, clientHeight} = this.host;
      this.standing = clientWidth > clientHeight ? 0 : this.standing + dt;
      this.fill();
      drinking.step(tilt, false, dt);
      drinking.draw(this.renderer);
      if (this.standing > PUB.drink.stood) {
        this.stood();
      }
      return;
    }
    drinking.step(tilt, held, dt);
    this.swallow -= dt;
    if (drinking.gulping) {
      this.drank = true;
      glass.hint("");
      if (this.swallow <= 0) {
        this.swallow = PUB.drink.swallow;
        noises.gulp();
      }
    }
    const {clientWidth, clientHeight} = this.host;
    glass.lockTip(tilt.live && !this.drank && clientHeight > clientWidth);
    if (drinking.left > 0) {
      if (!this.drank) {
        glass.hint(
          tilt.live
            ? "Slowly tip the top of the screen towards you to drink"
            : "Put a finger on the glass and slide it down to drink",
        );
      } else if (drinking.idle > PUB.drink.waits) {
        glass.hint("There is more in it. Tip it a bit further");
      }
    }
    if (drinking.left === 0 && this.finished === 0) {
      noises.ahh();
    }
    if (drinking.left === 0) {
      const was = this.finished;
      this.finished += dt;
      if (was < 1.1 && this.finished >= 1.1) {
        this.glass.empty();
      }
    }
    drinking.draw(this.renderer);
  }
}
