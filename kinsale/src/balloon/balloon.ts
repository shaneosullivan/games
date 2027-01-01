import * as THREE from "three";
import {BALLOON} from "../config";
import type {BalloonSpec} from "../config";
import {MeshBuilder} from "../render/builder";
import {air} from "../render/air";
import {dress} from "../render/lit";
import {pipe} from "../world/steps";
import {CROWN, Cloth, Fabric, fabricDressing, girth, newFabric} from "./cloth";
import {paintOf} from "./looks";

// A hot air balloon: what it looks like, and how it goes. It goes up while the
// burner is lit, and the wind takes it whichever way it is asked to. It is
// slow to start and slow to stop, and keeps itself over the roofs.

const {lerp, clamp, smoothstep} = THREE.MathUtils;

/** What it has under it, and how far it can go. */
export interface Sky {
  /** The top of whatever is there: roofs, trees, piers, the ground or the
   *  sea. */
  top(x: number, z: number): number;
  bounds: {x0: number; x1: number; z0: number; z1: number};
}

/** The basket, and the burner on its frame. The strings are the cloth's. */
function basket(): THREE.BufferGeometry {
  const {half, tall, floor} = BALLOON.basket;
  const b = new MeshBuilder({cell: Infinity});
  const [wicker, dark, pad, steel, rope] = [
    0x8f5f2c, 0x5f3d1c, 0x5a2415, 0x9aa2a8, 0xe9dfc6,
  ].map(c => new THREE.Color(c));
  b.box(0, 0, 0, 1, 0, half * 2, half * 2, floor, dark);
  const rows = 9;
  const each = (tall - floor) / rows;
  for (const [x, z] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    // Something behind the weave, or the light comes in between the rows.
    const back = half - 0.03;
    b.box(x * back, floor, z * back, z, x, half * 2, 0.052, tall - floor, dark);
    // Woven: every other row stands out.
    for (let k = 0; k < rows; k++) {
      const out = half - 0.04 + (k % 2) * 0.018;
      b.box(
        x * out,
        floor + k * each,
        z * out,
        z,
        x,
        half * 2,
        0.07,
        each,
        k % 2 ? wicker : wicker.clone().multiplyScalar(0.84),
      );
    }
    b.box(x * half, tall, z * half, z, x, half * 2 + 0.12, 0.13, 0.09, pad);
  }
  const v = (x: number, y: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z);
  const {burner} = BALLOON;
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const post = v(s * half * 0.93, tall, t * half * 0.93);
      const top = v(s * 0.36, burner - 0.1, t * 0.36);
      pipe(b, post, top, 0.028, pad);
      b.box(s * half, 0, t * half, 1, 0, 0.12, 0.12, tall + 0.02, dark);
    }
    pipe(
      b,
      v(-0.36, burner - 0.1, s * 0.36),
      v(0.36, burner - 0.1, s * 0.36),
      0.03,
      steel,
    );
    pipe(
      b,
      v(s * 0.36, burner - 0.1, -0.36),
      v(s * 0.36, burner - 0.1, 0.36),
      0.03,
      steel,
    );
    pipe(
      b,
      v(s * 0.15, burner - 0.16, 0),
      v(s * 0.15, burner + 0.2, 0),
      0.1,
      steel,
    );
  }
  pipe(b, v(-0.36, burner - 0.1, 0), v(0.36, burner - 0.1, 0), 0.03, steel);
  // Bags of sand over the side.
  for (const [x, z] of [
    [-0.45, 1],
    [0.45, 1],
    [-0.45, -1],
    [0.45, -1],
  ]) {
    b.box(x, 0.42, z * (half + 0.09), 1, 0, 0.24, 0.16, 0.34, rope);
  }
  return b.geometry();
}

let car: THREE.BufferGeometry | null = null;

const UP = new THREE.Vector3(0, 1, 0);

export interface BalloonModel {
  group: THREE.Group;
  cloth: Cloth;
  fabric: Fabric;
  envelope: THREE.MeshStandardMaterial;
  flame: THREE.Object3D;
}

/** One of them, with its basket on the ground at the middle of things. */
export function balloonModel(look: BalloonSpec["look"]): BalloonModel {
  car ??= basket();
  const fabric = newFabric();
  const envelope = dress(
    new THREE.MeshStandardMaterial({
      emissive: 0xffffff,
      emissiveIntensity: BALLOON.glow[0],
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),
    fabricDressing(fabric),
  );
  paintOf(look).wear(envelope, true);
  const group = new THREE.Group();
  const cloth = new Cloth(envelope, look === "biscuit" ? ears() : []);
  const under = new THREE.Mesh(
    car,
    dress(new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.9})),
  );
  under.receiveShadow = true;
  const flame = new THREE.Group();
  for (const [r, tall, colour, opacity] of [
    [0.24, 1.9, 0xff7a1a, 0.5],
    [0.15, 1.35, 0xffc23a, 0.75],
    [0.08, 0.8, 0xcfe6ff, 0.95],
  ]) {
    const tongue = new THREE.Mesh(
      new THREE.ConeGeometry(r, tall, 12, 1, true).translate(0, tall / 2, 0),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(colour).multiplyScalar(2),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    flame.add(tongue);
  }
  flame.position.y = BALLOON.burner + 0.18;
  flame.visible = false;
  group.add(cloth.group, under, flame);
  return {group, cloth, fabric, envelope, flame};
}

/** A cat has to have them. They are measured from where they are put on. */
function ears(): Array<THREE.Mesh> {
  const made: Array<THREE.Mesh> = [];
  const {at, r, tall, tilt} = BALLOON.ears;
  for (const s of [-1, 1]) {
    for (const [size, out, colour] of [
      [1, 0, 0xf0953c],
      [0.66, 0.42, 0xf2a7a4],
    ]) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(r * size, tall * size, 20).scale(1, 1, 0.5),
        dress(new THREE.MeshStandardMaterial({color: colour, roughness: 0.75})),
      );
      ear.position.set(s * at[0], 1.7, at[2] + out);
      ear.rotation.z = -s * tilt;
      made.push(ear);
    }
  }
  return made;
}

/** The shade under it, which lies on the ground however that slopes. */
class Shade {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private x = NaN;
  private z = NaN;

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const g = canvas.getContext("2d")!;
    const fade = g.createRadialGradient(32, 32, 12, 32, 32, 31);
    fade.addColorStop(0, "rgba(0,0,0,0.5)");
    fade.addColorStop(0.7, "rgba(0,0,0,0.36)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    const {across, parts} = BALLOON.shade;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(across, across, parts, parts).rotateX(
        -Math.PI / 2,
      ),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(canvas),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** `flat` is how much of what throws it is lying down. */
  update(
    x: number,
    y: number,
    z: number,
    land: Sky["top"],
    flat: number,
  ): void {
    const {mesh} = this;
    const above = y - land(x, z);
    const dark = (1 - smoothstep(above, 20, BALLOON.shade.gone)) * (1 - flat);
    mesh.visible = dark > 0;
    mesh.material.opacity = dark;
    if (!mesh.visible || Math.hypot(x - this.x, z - this.z) < 0.05) {
      return;
    }
    this.x = x;
    this.z = z;
    mesh.position.set(x, 0, z);
    const at = mesh.geometry.getAttribute("position");
    for (let k = 0; k < at.count; k++) {
      at.setY(k, land(x + at.getX(k), z + at.getZ(k)) + 0.05);
    }
    at.needsUpdate = true;
  }
}

export class Balloon {
  readonly group = new THREE.Group();
  /** The bottom of the basket. */
  readonly at = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  /** From 0 to 1, for how it looks and sounds. */
  burning = 0;
  /** Somewhere it is going by itself. */
  goal: {x: number; z: number} | null = null;
  /** How far over the ground it is. */
  above = 0;
  /** It is not where it is kept; and for how long nobody has seen it. */
  astray = false;
  unseen = 0;
  /** How much of the air has gone out of it, from 0 to 1. */
  crumpled = 0;
  /** It has been up since it was last in the field, where they stand ready. */
  private flown = false;
  private landed = 0;
  /** The burner's light on the town, which comes up and dies away gently. */
  private warm = 0;
  private readonly away = new THREE.Vector3();
  private readonly spare = new THREE.Vector3();
  /** Seconds it has yet to float about for, after a bump; and whether it has
   *  then to go back to its own place in the field. */
  private knocked = 0;
  private returning = false;
  /** How hard it was hit, for how it wobbles, and how long ago. */
  private hit = 0;
  private since = 0;
  private readonly model: BalloonModel;
  private readonly shade = new Shade();
  private readonly lean = new THREE.Vector2();
  private time = Math.random() * 60;
  /** Seconds until it lets off its burner for a moment, stood in the field. */
  private puff = 3 + Math.random() * 12;

  constructor(
    readonly spec: BalloonSpec,
    private readonly sky: Sky,
    private readonly land: Sky["top"],
  ) {
    this.model = balloonModel(spec.look);
    this.group.add(this.model.group, this.shade.mesh);
    // The front of it is to whoever has come to pick one.
    const [x, z] = BALLOON.stand.at;
    this.model.group.rotation.y = Math.atan2(x - spec.at[0], z - spec.at[1]);
    this.goHome();
  }

  goHome(): void {
    const [x, z] = this.spec.at;
    this.put(x, this.lowest(x, z), z);
    this.astray = this.returning = this.flown = false;
    this.unseen = this.knocked = 0;
  }

  /** Another one has gone into it: which way that sends it, metres a second,
   *  and how hard it was. */
  knock(push: THREE.Vector3, hard: number, held: boolean): void {
    const {lifts, mostUp, floats} = BALLOON.bumps;
    this.velocity.add(push);
    this.hit = Math.min(1, hard / 12);
    this.since = 0;
    if (!held) {
      // Up off the grass, or it would only be dragged along it.
      this.velocity.y = Math.max(
        this.velocity.y,
        Math.min(mostUp, 1 + hard * lifts),
      );
      this.knocked = floats;
      this.returning = !this.astray;
    }
  }

  /** Out of the way of another, but not into the ground. */
  shove(x: number, y: number, z: number): void {
    const {at} = this;
    const {bounds} = this.sky;
    const nx = clamp(at.x + x, bounds.x0 + 8, bounds.x1 - 8);
    const nz = clamp(at.z + z, bounds.z0 + 8, bounds.z1 - 8);
    // Nor through a wall.
    if (this.lowest(nx, nz) < at.y + 0.6) {
      at.x = nx;
      at.z = nz;
    }
    at.y = Math.max(at.y + y, this.lowest(at.x, at.z));
  }

  put(x: number, y: number, z: number): void {
    this.at.set(x, Math.max(y, this.lowest(x, z)), z);
    this.velocity.set(0, 0, 0);
    this.goal = null;
    this.crumpled = 0;
  }

  /** The top of the cloth where it is lying, if it is, for feet: it gives. */
  clothTop(x: number, z: number): number {
    if (this.crumpled < 1) {
      return -Infinity;
    }
    const {at, spare, model} = this;
    spare
      .set(x - at.x, 0, z - at.z)
      .applyAxisAngle(UP, -model.group.rotation.y);
    const high = model.cloth.lies(spare.x, spare.z);
    const land = this.land(x, z) - at.y;
    return at.y + land + (high - land) * BALLOON.fabric.under;
  }

  /** Keeps somebody out of it, whose eyes and speed these are, and has the cloth
   *  give where they are leaning on it. Nobody is to be handed null. */
  meets(
    eyes: THREE.Vector3 | null,
    speed: THREE.Vector3,
    feet: THREE.Vector3,
    dt: number,
  ): void {
    const {at, spare, model, crumpled} = this;
    const {keeps, eases} = BALLOON.fabric;
    const press = model.fabric.press.value;
    const turn = model.group.rotation.y;
    let much = 0;
    if (eyes && Math.hypot(eyes.x - at.x, eyes.z - at.z) < 26) {
      if (crumpled === 1) {
        if (feet.y < this.clothTop(feet.x, feet.z) + 0.25) {
          much = -1;
          spare.copy(feet);
        }
      } else if (crumpled < BALLOON.crumple.lifts) {
        spare.copy(eyes).y -= 0.6;
        const out = this.pushOut(spare, keeps);
        if (out) {
          eyes.add(out);
          spare.add(out);
          const into = speed.dot(out.normalize());
          if (into < 0) {
            speed.addScaledVector(out, -into);
            if (into < -3 && press.w === 0) {
              // It shakes, as anything so light would.
              this.hit = Math.min(0.6, -into / 25);
              this.since = 0;
            }
          }
          much = 1;
        }
      }
    }
    if (much !== 0) {
      spare.sub(at).applyAxisAngle(UP, -turn);
      press.set(spare.x, spare.y, spare.z, press.w);
      press.w = press.w * much < 0 ? 0 : press.w;
    }
    press.w += (much - press.w) * (1 - Math.exp(-eases * dt));
    if (much === 0 && Math.abs(press.w) < 0.02) {
      press.w = 0;
    }
  }

  /** How to get something that is in the cloth, or this close, out of it. */
  private pushOut(from: THREE.Vector3, keeps: number): THREE.Vector3 | null {
    const {at, away} = this;
    const [x, y, z] = [from.x - at.x, from.y - at.y, from.z - at.z];
    const off = Math.hypot(x, z);
    if (y > CROWN - 0.4) {
      const deep = CROWN + keeps + 0.5 - y;
      return deep > 0 && off < 2.4 ? away.set(0, deep, 0) : null;
    }
    const wide = girth(y);
    if (!wide) {
      return null;
    }
    const [r, slope] = wide;
    // Straight out from the cloth, and not only level: up over the top of it,
    // and down from under.
    const long = Math.hypot(1, slope);
    const deep = (r + keeps * long - off) / long;
    if (deep <= 0) {
      return null;
    }
    const by = deep / long / Math.max(off, 1e-3);
    return away.set(x * by, (-slope * deep) / long, z * by);
  }

  /** How brightly it lights what is round it at night: less from higher up. */
  get lantern(): number {
    return this.warm * (1 - smoothstep(this.above, 0, BALLOON.lantern.gone));
  }

  /** The ends and the middle of the cloth, for whether any of it is seen. */
  *parts(): Generator<THREE.Vector3> {
    const {at, spare, model} = this;
    yield at;
    for (const share of [0.5, 1]) {
      model.cloth.crown(spare).multiplyScalar(share);
      yield spare.applyEuler(model.group.rotation).add(at);
    }
  }

  /** Down it goes once it is on the ground, and up again before it leaves. */
  private fill(rises: boolean, dt: number): void {
    const {after, falls, fills} = BALLOON.crumple;
    // One that was only bumped goes back to its place, and stands ready there.
    this.flown ||= this.above > 2 && !this.returning;
    const {at} = this;
    const lands =
      this.flown &&
      !rises &&
      this.above < 0.05 &&
      at.y - this.sky.top(at.x, at.z) < 0.3;
    this.landed = lands ? this.landed + dt : 0;
    if (this.crumpled === 0 && this.landed > after) {
      const turn = this.model.group.rotation.y;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      this.model.cloth.land(
        (x, z) =>
          this.sky.top(at.x + x * cos + z * sin, at.z - x * sin + z * cos) -
          at.y,
      );
    }
    if (this.landed > after) {
      this.crumpled = Math.min(1, this.crumpled + dt / falls);
    } else if (rises || !this.flown) {
      this.crumpled = Math.max(0, this.crumpled - dt / fills);
    }
  }

  /** As low as it can be there, with the basket on something and the balloon
   *  clear of whatever is beside that. */
  private lowest(x: number, z: number): number {
    const {top} = this.sky;
    const {wide, under} = BALLOON.clear;
    let y = top(x, z);
    for (let k = 0; k < 8; k++) {
      const [c, s] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
      y = Math.max(
        y,
        top(x + c * 0.9, z + s * 0.9),
        top(x + c * wide, z + s * wide) - under,
      );
    }
    return y;
  }

  /** One frame. `x` and `z` are the way it is asked to go, up to 1 long, and
   *  `lift` is up or down; `held` is whether there is anybody in it. */
  go(x: number, z: number, lift: number, held: boolean, dt: number): void {
    const {at, velocity, goal} = this;
    const {speed, rise, drift, bank, leans, cruise, trip} = BALLOON;
    const low = this.lowest(at.x, at.z);
    const above = (this.above = at.y - low);
    /** The fastest it goes by itself, back to where it was. */
    let back = 0;
    if (held) {
      this.knocked = 0;
      this.returning = false;
    } else {
      this.goal = null;
      lift = above > 0.02 ? -0.5 : 0;
      this.knocked = Math.max(0, this.knocked - dt);
      if (this.knocked > 0) {
        lift = 0.05;
      } else if (this.returning) {
        const {home, there} = BALLOON.bumps;
        const [dx, dz] = [this.spec.at[0] - at.x, this.spec.at[1] - at.z];
        const far = Math.hypot(dx, dz);
        if (far > there) {
          back = Math.min(home.speed, 0.3 + far * 0.5);
          x = dx / far;
          z = dz / far;
          lift = clamp((home.high - above) / 3, -0.5, 1);
        } else if (above < 0.05) {
          this.returning = false;
        }
      }
    }
    if (held && goal && (Math.hypot(x, z) > 0.2 || lift !== 0)) {
      this.goal = null;
    }
    let most = back || Math.min(speed.most, speed.least + above * speed.each);
    let over: number = cruise;
    if (this.goal) {
      // Up first, across, and then down again to have a look.
      const [dx, dz] = [this.goal.x - at.x, this.goal.z - at.z];
      const far = Math.hypot(dx, dz);
      over = far > trip.down ? trip.high : trip.end;
      const up = smoothstep(above, 4, trip.high * 0.6);
      most = Math.min(lerp(4, trip.speed, up), far * trip.slows + 0.5);
      x = dx / Math.max(far, 0.01);
      z = dz / Math.max(far, 0.01);
      lift = clamp((over - above) / 8, -1, 1);
      if (far < 3) {
        this.goal = null;
      }
    } else if (held && Math.hypot(x, z) > 0.2 && above < cruise && lift >= 0) {
      // Dragged along the ground it would tip them all out.
      lift = Math.max(lift, 0.6);
    }
    this.fill(lift > 0, dt);
    const quick = 1 + Math.min(above, 200) * rise.each;
    // It has to be full of warm air again first.
    const full = this.crumpled < BALLOON.crumple.lifts;
    let climb = !full ? 0 : lift * (lift > 0 ? rise.up : rise.down) * quick;
    // Softly down on to whatever it is.
    climb = Math.max(climb, -0.5 - above * 0.7);
    if (at.y > BALLOON.highest) {
      climb = Math.min(climb, 0);
    }
    if (above < 0.05 && (lift <= 0 || !full)) {
      x = z = 0;
      velocity.x *= Math.exp(-6 * dt);
      velocity.z *= Math.exp(-6 * dt);
    }
    const k = 1 - Math.exp(-drift * dt);
    const [ax, az] = [velocity.x, velocity.z];
    velocity.x += (x * most - velocity.x) * k;
    velocity.z += (z * most - velocity.z) * k;
    velocity.y += (climb - velocity.y) * (1 - Math.exp(-rise.ease * dt));
    // What it would be over in a moment: up over it, or wait here until it is.
    const fast = Math.hypot(velocity.x, velocity.z);
    if (fast > 0.3) {
      const ahead = 1.2 + 4 / fast;
      const next = this.lowest(
        at.x + velocity.x * ahead,
        at.z + velocity.z * ahead,
      );
      if (next + 0.8 > at.y) {
        velocity.y = Math.max(velocity.y, rise.over);
        const hold = Math.exp(-3 * dt);
        velocity.x *= hold;
        velocity.z *= hold;
      }
    }
    const {bounds} = this.sky;
    const nx = clamp(at.x + velocity.x * dt, bounds.x0 + 8, bounds.x1 - 8);
    const nz = clamp(at.z + velocity.z * dt, bounds.z0 + 8, bounds.z1 - 8);
    // A step up that it is not over yet is not gone into.
    if (this.lowest(nx, nz) < at.y + 0.6) {
      at.x = nx;
      at.z = nz;
    } else {
      velocity.x = velocity.z = 0;
      velocity.y = Math.max(velocity.y, rise.over);
    }
    at.y += velocity.y * dt;
    const floor = this.lowest(at.x, at.z);
    if (at.y < floor) {
      at.y = floor;
      velocity.y = Math.max(0, velocity.y);
    }
    if (dt > 0) {
      const ease = 1 - Math.exp(-2 * dt);
      const lean = this.lean;
      const [gx, gz] = [(velocity.x - ax) / dt, (velocity.z - az) / dt];
      lean.x += (clamp(gx * bank, -leans, leans) - lean.x) * ease;
      lean.y += (clamp(gz * bank, -leans, leans) - lean.y) * ease;
    }
    this.burn(held, lift, dt);
    this.show();
  }

  /** Somebody else's: put where they have it, and looking as it does there. */
  /** How far it is from whoever is looking: for what is painted on it. */
  seenFrom(metres: number): void {
    paintOf(this.spec.look).seenFrom(metres);
  }

  follow(
    x: number,
    y: number,
    z: number,
    velocity: THREE.Vector3,
    {burning, crumpled}: {burning: number; crumpled: number},
    dt: number,
  ): void {
    this.at.set(x, y, z);
    this.velocity.copy(velocity);
    this.burning = burning;
    this.crumpled = clamp(crumpled, 0, 1);
    this.time += dt;
    this.show();
  }

  private burn(held: boolean, lift: number, dt: number): void {
    this.time += dt;
    this.since += dt;
    let to = held && lift > 0 ? 1 : 0;
    if (!held && !this.astray) {
      this.puff -= dt;
      to = this.puff < 0 ? 0.8 : 0;
      if (this.puff < -1.1) {
        this.puff = 9 + Math.random() * 16;
      }
    }
    this.burning += (to - this.burning) * (1 - Math.exp(-9 * dt));
    this.warm +=
      (this.burning - this.warm) * (1 - Math.exp(-BALLOON.lantern.eases * dt));
  }

  private show(): void {
    const {at, lean, time, burning, model} = this;
    const {group, cloth, fabric, envelope, flame} = model;
    group.position.copy(at);
    const {least, each, most: ripples} = BALLOON.fabric.ripple;
    fabric.time.value = time;
    fabric.ripple.value =
      Math.min(ripples, least + each * this.velocity.length()) *
      // Lying there it only stirs.
      (1 - 0.7 * this.crumpled);
    // In at the sides and up, and out again, like a jelly.
    const {most, fast, stops} = BALLOON.bumps.wobble;
    const wobble =
      this.hit *
      most *
      Math.exp(-stops * this.since) *
      Math.cos(fast * this.since);
    // The top is always a little behind, and it is never quite still.
    cloth.update(
      this.crumpled,
      -lean.y + Math.sin(time * 0.7) * 0.008,
      lean.x + Math.sin(time * 0.53 + 2) * 0.01,
      wobble,
    );
    envelope.emissiveIntensity = lerp(...BALLOON.glow, burning);
    flame.visible = burning > 0.03;
    const flicker =
      0.85 + 0.15 * Math.sin(time * 47) * Math.sin(time * 31 + 1.3);
    flame.scale.set(burning, burning * flicker, burning);
    // Nor is there any shade under a lantern.
    const lit = Math.min(1, 1.5 * this.lantern * air.lamps.value);
    this.shade.update(
      at.x,
      at.y,
      at.z,
      this.land,
      Math.max(this.crumpled, lit),
    );
  }
}
