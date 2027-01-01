import * as THREE from "three";
import {BAKERY} from "../config";
import {Bake, type Mouth} from "./bake";
import {BOWL, turned} from "./bowl";
import {type Asks, type Finger, type Kit, near} from "./cook";
import {Dough} from "./dough";
import {Spring, cooks} from "./food";
import {tools} from "./garnish";
import {ICES, runny, slice} from "./toppings";

// Banana bread. The bananas are squashed first, and then it is as for anything
// else that is stirred; but it goes into a long tin, and comes out of it a loaf.

const L = BAKERY.loaf;

interface Round {
  one: THREE.Group;
  /** How flat it is, from 0 to 1, and on its way there. */
  flat: number;
  tall: Spring;
}

/** What the bananas are squashed with. */
function masher(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({
    color: 0xd3d7da,
    roughness: 0.25,
    metalness: 0.9,
  });
  for (const r of [0.012, 0.024, 0.036]) {
    g.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.0028, 8, 36).rotateX(Math.PI / 2),
        steel,
      ),
    );
  }
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0022, 0.0022, 0.072, 8),
      steel,
    );
    const a = (k * Math.PI) / 2;
    arm.position.set(Math.cos(a) * 0.019, 0.032, Math.sin(a) * 0.019);
    arm.rotation.set(-Math.sin(a) * 0.48, 0, Math.cos(a) * 0.48);
    g.add(arm);
  }
  const hand = turned(
    [
      [0, 0.06],
      [0.008, 0.061],
      [0.0095, 0.09],
      [0.0125, 0.13],
      [0.01, 0.16],
      [0, 0.166],
    ],
    {color: 0xc79155, roughness: 0.55},
    24,
  );
  g.add(hand);
  g.traverse(one => (one.castShadow = true));
  return g;
}

export class Loaf extends Bake {
  readonly dough = new Dough({...L.tin, cracks: true});
  readonly rounds: Array<Round> = [];
  private readonly loaf = new THREE.Group();
  private readonly tin: THREE.Mesh;
  private readonly hop = new Spring(1, 420, 11);
  private readonly masher = masher();
  private readonly down1 = new Spring(0.12, 600, 30);
  private pumped = 0;
  private readonly cover = runny(ICES.lemon);
  private readonly ice = new THREE.Mesh();
  private covering = 0;
  private covered = 0;

  constructor(kit: Kit) {
    super(kit, {
      wants: L.wants,
      even: [0.93, 0.79, 0.5],
      dots: [0.2, 0.1, 0.05],
      runs: 0xe9cd8a,
      takes: L.takes,
      covers: true,
      tip: L.tin.tall + 0.03,
      says: {
        fill: "Hold your finger down, and go along the tin to fill it",
        enough: "That will do nicely! Into the oven with it",
        over: "That is full! It needs room to rise",
        watch: "Watch through the glass until it is golden",
        rises: "Look at it rise!",
        ready: "Golden! Take it out now",
        burns: "It is burning! Take it out",
        out: "Take it out",
      },
    });
    this.stage = "mash";
    this.at.set(BOWL[0], 0, BOWL[1] - 0.02);
    for (let k = 0; k < L.rounds; k++) {
      const one = slice(0.0165, 0.021);
      const r = 0.068 * Math.sqrt((k + 0.4) / L.rounds);
      const a = k * 2.4;
      one.position.set(
        BOWL[0] + Math.cos(a) * r,
        0.012 + r * r * 3,
        BOWL[1] + Math.sin(a) * r,
      );
      one.rotation.set(
        (Math.random() - 0.5) * 0.7,
        Math.random() * 6,
        (Math.random() - 0.5) * 0.7,
      );
      this.rounds.push({one, flat: 0, tall: new Spring(1, 700, 20)});
      this.group.add(one);
    }
    this.group.add(this.masher);

    const baked = cooks(
      /* glsl */ `
      bool side = vFood.y > 1.5;
      vec2 p = side ? vec2(vFood.x * 30.0, vFood.y * 4.0) : vFood * vec2(17.0, 8.5);
      float n = fMany(p * 1.3 + seed);
      float crown = side ? 0.5 - 0.35 * (vFood.y - 2.0) : 0.62;
      c = mix(vec3(0.93, 0.79, 0.5), vec3(0.88, 0.63, 0.29), smoothstep(0.35, 0.8, done));
      float brown = smoothstep(0.45, 1.1, done + (crown - 0.5) * 0.7 + (n - 0.5) * 0.6);
      vec3 crust = vec3(0.56, 0.28, 0.09);
      if (!side) {
        // It is paler down in the crack, which opened last.
        vec2 q = vFood * 2.0 - 1.0;
        float off = q.y - 0.09 * sin(q.x * 5.0) - 0.05 * sin(q.x * 13.0);
        float crack = (1.0 - smoothstep(0.05, 0.17, abs(off) + (n - 0.5) * 0.12)) * (1.0 - pow(abs(q.x), 4.0));
        brown *= 1.0 - 0.6 * crack * smoothstep(0.3, 0.8, done);
      }
      c = mix(c, crust, brown * 0.9);
      c *= 0.9 + 0.2 * fNoise(p * 9.0);
      vec2 f = fract(p) - 0.5;
      float chip = step(fHash(floor(p) + 5.0), 0.1) * (1.0 - smoothstep(0.2, 0.3, length(f)));
      c = mix(c, vec3(0.17, 0.08, 0.04), chip * 0.9);
      c = mix(c, vec3(0.06, 0.04, 0.03), smoothstep(1.55, 2.3, done + (n - 0.5) * 0.8 + crown * 0.3));`,
      this.look,
      {roughness: 0.75},
    ).material;
    const body = new THREE.Mesh(this.dough.geometry, baked);
    body.castShadow = body.receiveShadow = true;
    const {ice} = this;
    ice.geometry = this.dough.geometry;
    ice.material = this.cover.material;
    ice.visible = false;
    ice.scale.set(1.018, 1, 1.035);
    ice.position.y = 0.0022;
    ice.castShadow = true;
    this.loaf.add(body, ice);
    this.loaf.position.y = 0.002;
    this.tin = this.dough.tin(
      new THREE.MeshStandardMaterial({
        color: 0x8b9096,
        roughness: 0.35,
        metalness: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    this.tray.add(this.tin, this.loaf);
  }

  protected mashDown(finger: Finger): void {
    this.move(finger);
    this.pumped = 0;
  }

  protected mash(dt: number): boolean {
    const {masher: tool, rounds, at} = this;
    const x = THREE.MathUtils.clamp(at.x - BOWL[0], -0.06, 0.06);
    const z = THREE.MathUtils.clamp(at.z - BOWL[1], -0.06, 0.06);
    const soon = 1 - Math.exp(-22 * dt);
    tool.visible = true;
    tool.position.x += (BOWL[0] + x - tool.position.x) * soon;
    tool.position.z += (BOWL[1] + z - tool.position.z) * soon;
    // Held down it goes up and down by itself.
    this.pumped -= this.pressed ? dt : 0;
    const low = this.pressed && this.pumped > L.pumps * 0.45 - L.pumps;
    tool.position.y = this.down1.step(low ? 0.022 : 0.1, dt);
    if (this.pressed && this.pumped <= 0 && this.clock > 0.1) {
      this.pumped += L.pumps;
      let any = false;
      for (const r of rounds) {
        const [dx, dz] = [
          r.one.position.x - BOWL[0] - x,
          r.one.position.z - BOWL[1] - z,
        ];
        const off = Math.hypot(dx, dz) || 1e-3;
        if (off < L.reach) {
          any ||= r.flat < 1;
          r.flat = Math.min(1, r.flat + L.squash);
          // And out from under it.
          r.one.position.x += (dx / off) * 0.004;
          r.one.position.z += (dz / off) * 0.004;
        }
      }
      if (any) {
        this.kit.sound.splat(0.5);
      }
    }
    const done = this.mashed;
    for (const r of rounds) {
      const tall = Math.max(0.1, r.tall.step(1 - 0.8 * r.flat, dt));
      const wide = Math.min(1.9, 1 / Math.sqrt(tall));
      r.one.scale.set(wide, tall, wide);
      const flat = 1 - r.flat;
      r.one.rotation.x *= Math.min(1, flat + 0.94);
      r.one.rotation.z *= Math.min(1, flat + 0.94);
    }
    this.level = L.banana * done;
    this.mix.banana.value = done;
    if (done >= 1) {
      rounds.forEach(r => this.group.remove(r.one));
      tool.visible = false;
      this.kit.sound.cheer();
      return true;
    }
    return false;
  }

  private get mashed(): number {
    return this.rounds.reduce((sum, r) => sum + r.flat, 0) / L.rounds;
  }

  protected mashing(): Asks {
    return {
      view: "mix",
      hint: "Squash the bananas! Press down all over them",
      done: this.mashed,
      picks: [],
    };
  }

  protected mouth(x: number, z: number): Mouth {
    const high = this.dough.highAt(x, z);
    return {
      x,
      z,
      down: high === null ? 0.001 : high + 0.002,
      in: high !== null,
    };
  }

  protected pipe(x: number, z: number, dt: number): void {
    this.dough.add(x, z, L.pours * dt);
  }

  protected get filled() {
    const {full} = this.dough;
    return {
      any: full > 0.2,
      all: full > L.best[0],
      over: full > L.best[1] + 0.06,
    };
  }

  protected get used(): number {
    return this.dough.full / 1.05;
  }

  protected rising(rise: number, dt: number): void {
    if (this.stage === "fill" || this.stage === "in") {
      this.dough.step(dt);
    }
    if (!["mash", "tip", "stir"].includes(this.stage)) {
      this.dough.show(rise);
    }
    this.loaf.visible = this.dough.full > 0.003;
    const tall = this.hop.step(1, dt);
    this.loaf.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
  }

  protected served(): void {
    this.tray.remove(this.tin);
    this.loaf.position.y = 0;
    this.hop.v = 5;
  }

  protected on(x: number, z: number): number | null {
    const high = this.dough.highAt(x, z);
    return high === null ? null : high + (this.covering > 0 ? 0.002 : 0);
  }

  protected pourOver(colour: number, dt: number): void {
    if (colour !== this.covered) {
      this.covered = colour;
      this.covering = 0;
      this.cover.material.color.set(colour);
    }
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
      hint: this.garnish.hint,
      tools: tools(
        "ice:lemon",
        "ice:chocolate",
        "peanut",
        "nutella",
        "banana",
        "strawberries",
        "raspberries",
        "sugar",
        "off",
      ),
    };
  }

  protected readonly inside = 0xecd08c;

  protected marks() {
    const {full, even} = this.dough;
    const [low, high] = L.best;
    return [
      {says: "Golden on top", got: near(this.baked, 1, 0.7)},
      {
        says: "Filled just right",
        got:
          full < low
            ? full / low
            : Math.max(0, 1 - Math.max(0, full - high) * 2),
      },
      {says: "Nice and level", got: Math.min(1, even * 1.15)},
      {says: "Something on top", got: [0, 0.7][this.garnish.used.size] ?? 1},
    ];
  }
}
