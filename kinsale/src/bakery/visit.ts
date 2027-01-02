import * as THREE from "three";
import {BAKERY} from "../config";
import type {Wear} from "../person/gloves";
import type {Sound} from "../core/sound";
import {t} from "../core/words";
import type {Picture} from "../render/picture";
import {type BakeryGlass, buildBakery} from "../ui/bakery";
import {Bake} from "./bake";
import {Cake} from "./cake";
import type {Asks, Cook, Finger, Recipe, View} from "./cook";
import {Crumble} from "./crumble";
import {Eating, Hands} from "./eating";
import {Eggs} from "./eggs";
import {type Kitchen, buildKitchen} from "./kitchen";
import {KitchenSound} from "./kitchenSound";
import {Loaf} from "./loaf";
import {Muffins} from "./muffins";
import {Pancakes} from "./pancakes";
import {Pizza} from "./pizza";

// A visit to the Lemon Leaf: in at the door and straight into the kitchen, to cook
// something. The kitchen is a scene of its own, and while they are in it
// nothing of the town is drawn or goes on, as at Sam's.

const BEST = "kinsale.cooked";
const {degToRad, clamp} = THREE.MathUtils;

const look = new THREE.Vector3();
const eye = new THREE.Vector3();
const spot = new THREE.Vector3();
const PLATE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class Bakery {
  /** Nothing of the town is to be drawn. */
  on = false;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(BAKERY.fov, 1, 0.03, 12);
  readonly glass: BakeryGlass;
  cook: Cook | null = null;
  /** Once it is made, and they are having it. */
  eating: Eating | null = null;
  private readonly hands = new Hands();
  private recipe: Recipe = "eggs";
  private readonly noises: KitchenSound;
  private kitchen: Kitchen | null = null;
  private making: Promise<void> | null = null;
  private readonly sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
  /** What is being looked at, and from where, on the way to what is asked for. */
  private readonly at = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private settled = false;
  private heat = 0;
  private time = 0;
  private shown = false;
  private emptied = false;
  private owed = 0;
  private shifted = 0;
  private readonly caster = new THREE.Raycaster();
  private readonly finger: Finger = {
    ray: this.caster.ray,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  };
  private stamp = 0;
  /** How far round the dish they have gone, how high up and how near, and how far
   *  they are on the way there. */
  private readonly round = {
    turn: 0,
    up: 0,
    near: 1,
    nowTurn: 0,
    nowUp: 0,
    nowNear: 1,
  };
  private seen: View = "all";
  /** A finger that is not on the dish is going round it. */
  private going: {x: number; y: number} | null = null;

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
    this.noises = new KitchenSound(sound);
    this.glass = buildBakery(host, {
      enter: () => void this.enter(),
      leave: () => void this.leave(),
      back: () => void this.glass.behind(() => this.choose()),
      cook: which => void this.glass.behind(() => this.start(which)),
      again: () => void this.glass.behind(() => this.start(this.recipe)),
      eat: () => void this.eat(),
      pick: id => {
        if (this.eating) {
          this.eating.eat();
        } else if (id === "again") {
          // It went wrong, and all of it is to be done over.
          this.start(this.recipe);
        } else {
          this.cook?.pick(id);
        }
      },
      finger: (kind, e) => this.touch(kind, e),
      turn: (dx, dy, near) => this.turn(dx, dy, near),
      turns: () => this.canTurn,
      never: () => {
        this.going = null;
        (this.eating ?? this.cook)?.never?.();
      },
      press: () => {
        if (this.canTurn) {
          this.round.turn += BAKERY.round.press;
        }
      },
      best: which => this.best()[which] ?? 0,
    });
  }

  /** Gets the inside of it ready, which is done as they come up to the door. */
  prepare(): Promise<void> {
    this.making ??= this.make();
    return this.making;
  }

  private async make(): Promise<void> {
    const {scene, sun, renderer} = this;
    // Let the frame they are walking in be finished first.
    await new Promise(done => setTimeout(done, 30));
    this.kitchen = buildKitchen();
    scene.add(this.kitchen.group);
    scene.background = new THREE.Color(0xe9e0cc);
    scene.add(new THREE.HemisphereLight(0xfff6e6, 0xa98f72, 1.35));
    const lamp = new THREE.PointLight(0xffe2b4, 1.3, 4, 1.4);
    lamp.position.set(0.4, 1.3, 0.5);
    scene.add(lamp);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {
      left: -0.6,
      right: 0.6,
      top: 0.6,
      bottom: -0.6,
      near: 0.2,
      far: 3.2,
    });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.003;
    sun.shadow.radius = 4;
    scene.add(sun, sun.target);
    this.kitchen.flame(0, 0);
    this.kitchen.oven(0, 0);
    scene.updateMatrixWorld(true);
    // What the steel and the glaze have to shine with is the kitchen itself.
    const maker = new THREE.PMREMGenerator(renderer);
    scene.position.set(0, -0.45, -0.3);
    scene.updateMatrixWorld(true);
    scene.environment = maker.fromScene(scene, 0.03, 0.05, 10).texture;
    scene.environmentIntensity = 0.55;
    scene.position.set(0, 0, 0);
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
      this.on = true;
      this.choose();
    }, t("In you go…"));
  }

  private async leave(): Promise<void> {
    await this.glass.behind(() => {
      this.on = false;
      this.drop();
      this.glass.show("town");
      this.door.left();
    });
  }

  private drop(): void {
    const {cook, scene} = this;
    this.noises.quiet();
    if (this.eating) {
      this.eating.dispose();
      scene.remove(this.eating.group);
      this.eating = null;
      this.renderer.localClippingEnabled = false;
    }
    if (cook) {
      cook.dispose();
      scene.remove(cook.group);
      cook.group.traverse(one => {
        if (one instanceof THREE.Mesh) {
          one.geometry.dispose();
          for (const m of [one.material].flat()) {
            m.dispose();
          }
        }
      });
      this.cook = null;
    }
  }

  private choose(): void {
    this.drop();
    this.settled = false;
    this.glass.show("choose");
  }

  private start(which: Recipe): void {
    this.drop();
    this.recipe = which;
    const kit = {sound: this.noises};
    const Made = {
      eggs: Eggs,
      pancakes: Pancakes,
      muffins: Muffins,
      loaf: Loaf,
      cake: Cake,
      pizza: Pizza,
      crumble: Crumble,
    }[which];
    this.cook = new Made(kit);
    this.scene.add(this.cook.group);
    this.settled = this.shown = this.emptied = false;
    this.glass.heat.set(0.5);
    this.heat = 0.5;
    this.glass.show("cook");
  }

  /** Has what was made, with their own hands. */
  private async eat(): Promise<void> {
    const {cook, hands, scene, camera, noises} = this;
    if (!cook?.dish || this.eating) {
      return;
    }
    await hands.prepare(this.wear());
    if (this.cook !== cook || this.eating) {
      return;
    }
    scene.add(hands.arms);
    this.renderer.localClippingEnabled = true;
    this.eating = new Eating(cook.meal(), hands, camera, noises);
    scene.add(this.eating.group);
    this.glass.show("cook");
  }

  private best(): Partial<Record<Recipe, number>> {
    try {
      return JSON.parse(localStorage.getItem(BEST) ?? "{}") ?? {};
    } catch {
      return {};
    }
  }

  /** Whether there is something there to go round. */
  private get canTurn(): boolean {
    const {cook, eating} = this;
    const view = (eating?.asks ?? cook?.asks)?.view;
    return !eating?.busy && (view === "plate" || view === "tins");
  }

  /** So far round and up, of 1 across the shorter way of the screen, and so much
   *  nearer. */
  private turn(dx: number, dy: number, near: number): void {
    const {round} = this;
    const R = BAKERY.round;
    if (!this.canTurn) {
      return;
    }
    round.turn -= dx * R.across;
    // No further than it can go, or it would be a while in coming back.
    const {from} = BAKERY.views[this.seen];
    const tilt = Math.atan2(from[1], from[2]);
    const most = Math.PI / 2;
    round.up = clamp(
      round.up + dy * R.up,
      R.low * most - tilt,
      R.high * most - tilt,
    );
    round.near = clamp(round.near / near, ...R.near);
  }

  private touch(kind: "down" | "move" | "up", e: PointerEvent): void {
    const {finger, host} = this;
    const cook = this.eating ?? this.cook;
    if (!cook || (cook === this.cook && this.cook.dish)) {
      return;
    }
    if (kind === "up") {
      if (this.going) {
        this.going = null;
        return;
      }
      cook.up();
      return;
    }
    const {left, top, width, height} = host.getBoundingClientRect();
    const least = Math.min(width, height);
    const [x, y] = [(e.clientX - left) / least, (e.clientY - top) / least];
    if (this.going) {
      this.turn(x - this.going.x, y - this.going.y, 1);
      this.going = {x, y};
      return;
    }
    const now = e.timeStamp / 1000;
    const dt = Math.max(0.004, now - this.stamp);
    this.stamp = now;
    if (kind === "down") {
      finger.vx = finger.vy = 0;
    } else {
      // Smoothed a little, as no two reports are as far apart.
      const k = 1 - Math.exp(-dt / 0.03);
      finger.vx += ((x - finger.x) / dt - finger.vx) * k;
      finger.vy += ((y - finger.y) / dt - finger.vy) * k;
    }
    finger.x = x;
    finger.y = y;
    this.caster.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - left) / width) * 2 - 1,
        1 - ((e.clientY - top) / height) * 2,
      ),
      this.camera,
    );
    if (kind === "down" && this.canTurn && this.seen === "plate") {
      const [px, py, pz] = BAKERY.views.plate.at;
      PLATE.constant = -0.011;
      const on = finger.ray.intersectPlane(PLATE, look);
      // Or up the side of something tall.
      const asks = this.eating?.asks ?? this.cook?.asks;
      const top = spot.set(px, py + (asks?.more ?? 0), pz);
      const tall =
        finger.ray.distanceSqToSegment(eye.set(px, py, pz), top) < 0.01;
      if (
        !on ||
        (Math.hypot(on.x - px, on.z - pz) > BAKERY.round.off && !tall)
      ) {
        this.going = {x, y};
        return;
      }
    }
    if (kind === "down") {
      cook.down(finger);
    } else {
      cook.move(finger);
    }
  }

  draw(dt: number): void {
    const {cook, glass, kitchen} = this;
    this.time += dt;
    if (cook) {
      this.heat += (glass.heat.value - this.heat) * (1 - Math.exp(-6 * dt));
      // What is falling or being thrown goes in steps of its own, all as long,
      // or it would come down differently on a slow tablet.
      this.owed = Math.min(0.1, this.owed + dt);
      const each = 1 / 90;
      while (this.owed >= each) {
        this.owed -= each;
        // What was made stays as it is while it is being eaten.
        if (this.eating) {
          this.eating.step(each);
        } else {
          cook.step(each, this.heat);
        }
      }
      glass.asks(this.eating?.asks ?? cook.asks);
      if (this.eating?.over && !this.emptied) {
        this.emptied = true;
        glass.dish(this.recipe, cook.dish!, true);
      }
      if (cook.dish && !this.shown) {
        this.shown = true;
        this.noises.quiet();
        this.finish();
      }
    }
    const asks = this.eating?.asks ?? cook?.asks;
    kitchen?.flame(asks?.heat ? this.heat : 0, this.time);
    const oven = cook instanceof Bake ? cook.oven : {open: 0, lit: 0};
    kitchen?.oven(oven.open, oven.lit);
    this.aim(asks ?? {view: "all", hint: ""}, dt);
    this.camera.updateMatrixWorld();
    this.picture.draw(this.scene, this.camera);
  }

  private finish(): void {
    const {cook, recipe} = this;
    const dish = cook?.dish;
    if (!dish) {
      return;
    }
    const best = this.best();
    const was = best[recipe] ?? 0;
    if (dish.stars > was) {
      try {
        localStorage.setItem(
          BEST,
          JSON.stringify({...best, [recipe]: dish.stars}),
        );
      } catch {
        // Not allowed to keep anything. It was still lovely.
      }
    }
    this.noises.stars(dish.stars);
    this.glass.dish(recipe, dish);
  }

  /** From there, but for how far round it they have gone. */
  private rounded(from: THREE.Vector3, dt: number): THREE.Vector3 {
    const {round} = this;
    const R = BAKERY.round;
    const k = 1 - Math.exp(-11 * dt);
    round.nowTurn += (round.turn - round.nowTurn) * k;
    round.nowUp += (round.up - round.nowUp) * k;
    round.nowNear += (round.near - round.nowNear) * k;
    const far = from.length() * round.nowNear;
    const turn = Math.atan2(from.x, from.z) + round.nowTurn;
    let up = Math.atan2(from.y, Math.hypot(from.x, from.z)) + round.nowUp;
    // There is a wall behind it, so that it is from higher up there.
    const back = -Math.cos(turn) * far;
    const room = this.at.z - R.wall;
    if (back * Math.cos(up) > room) {
      up = Math.acos(Math.min(1, room / back));
    }
    const out = Math.cos(up) * far;
    return eye.set(
      Math.sin(turn) * out,
      Math.sin(up) * far,
      Math.cos(turn) * out,
    );
  }

  /** Looks round to whatever is being done, from as far off as has all of it in,
   *  whatever shape the screen is. */
  private aim(asks: Asks, dt: number): void {
    const {view, lift = 0, aside = 0, more = 0} = asks;
    const {camera, host, at, from, sun} = this;
    const {at: to, from: way, wide, tall} = BAKERY.views[view];
    const aspect = host.clientWidth / Math.max(1, host.clientHeight);
    const half = Math.tan(degToRad(BAKERY.fov / 2));
    // With what is to be read above it and pressed below it.
    const far = Math.max(tall + more, wide / aspect) / (2 * half);
    eye.set(way[0], way[1], way[2]).normalize().multiplyScalar(far);
    const k = this.settled ? 1 - Math.exp(-BAKERY.turns * dt) : 1;
    this.settled = true;
    if (view !== this.seen) {
      this.seen = view;
      // By the short way, if they have been right round.
      const all = Math.PI * 2;
      this.round.nowTurn -= all * Math.round(this.round.nowTurn / all);
      Object.assign(this.round, {turn: 0, up: 0, near: 1});
      this.going = null;
    }
    at.lerp(look.set(to[0] + aside, to[1] + lift, to[2]), k);
    from.lerp(eye, k);
    camera.aspect = aspect;
    // The card with the stars is beside it, or under it on a tall screen, and
    // what was made is to be seen past that.
    this.shifted +=
      ((this.shown && (!this.eating || this.emptied) ? 1 : 0) - this.shifted) *
      k;
    const {clientWidth: w, clientHeight: h} = host;
    const beside = w > h * 1.1;
    camera.setViewOffset(
      w,
      h,
      // And the slide for the heat is clear of the pan on a narrow one.
      beside ? this.shifted * w * 0.2 : view === "pan" ? w * 0.04 : 0,
      beside ? 0 : this.shifted * h * 0.22,
      w,
      h,
    );
    camera.position.copy(at).add(this.rounded(from, dt));
    camera.lookAt(at);
    camera.updateProjectionMatrix();
    const spread = view === "all" ? 1.5 : 0.6;
    const {camera: seen} = sun.shadow;
    if (seen.right !== spread) {
      Object.assign(seen, {
        left: -spread,
        right: spread,
        top: spread,
        bottom: -spread,
      });
      seen.updateProjectionMatrix();
    }
    sun.target.position.copy(at);
    sun.position.set(at.x - 0.65, clamp(at.y, 0, 0.3) + 1.35, at.z + 0.55);
  }
}
