import * as THREE from "three";
import {
  createFireworks,
  FIREWORK_PALETTE,
  ParticleBurst,
} from "../../shared/particles";
import {SoundButton} from "../../shared/soundButton";
import {Joystick, TouchButton} from "../../shared/touchControls";
import {CAMERA, FEEDER, SPLASH} from "./config";
import {Sounds} from "./core/audio";
import {GameLoop} from "./core/loop";
import {Cat} from "./entities/cat";
import {Feeder} from "./entities/feeder";
import {Treats} from "./entities/treats";
import {PALETTE} from "./render/materials";
import {Stage} from "./render/stage";
import {Hud} from "./ui/hud";
import {Overlay} from "./ui/overlays";
import {
  FEEDER_D,
  House,
  type Pool,
  POOLS,
  ROOMS,
  SAFE_SPOTS,
  START_D,
} from "./world/house";
import type {Solid} from "./world/kit";
import {makeMovers} from "./world/movers";

/** How near a treat has to be for the cat to look at it. */
const INTEREST = 4.5;

type Phase = "waiting" | "playing" | "splashed" | "eating" | "done";

/** Owns everything, and says what happens when. */
export class Game {
  readonly stage: Stage;
  readonly house = new House();
  readonly movers = makeMovers();
  readonly cat = new Cat();
  readonly treats = new Treats();
  readonly feeder = new Feeder();
  readonly loop: GameLoop;
  readonly stick: Joystick;
  phase: Phase = "waiting";

  private readonly sounds = new Sounds();
  private readonly hud: Hud;
  private readonly intro: Overlay;
  private readonly finish: Overlay;
  private readonly jumpButton: TouchButton;
  private readonly puffs = new ParticleBurst(200, 0.1);
  private readonly bubbles = new ParticleBurst(90, 0.09);
  private readonly fireworks = createFireworks();
  private readonly solids: Array<Solid>;

  /** Only ever counts up, and drives everything that moves by itself. */
  private time = 0;
  private phaseTime = 0;
  private beat = 0;
  private room = -1;
  private safeSpot = 0;
  /** The water it is in, or was in last. */
  private pool: Pool = POOLS[0];
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();

  constructor(host: HTMLElement, ui: HTMLElement) {
    this.stage = new Stage(host);
    this.solids = [...this.house.solids, this.feeder.solid];
    for (const m of this.movers) {
      m.reset(0);
      this.stage.scene.add(m.group);
      if (m.solid) {
        this.solids.push(m.solid);
      }
    }
    // Under the surface, so drawn before it.
    this.bubbles.mesh.renderOrder = 1;
    this.stage.scene.add(
      this.house.group,
      this.cat.group,
      this.cat.spot,
      this.treats.group,
      this.feeder.group,
      this.puffs.mesh,
      this.bubbles.mesh,
      this.fireworks.mesh,
    );

    this.stick = new Joystick(ui, {shows: "always"});
    this.jumpButton = new TouchButton(ui, {
      label: "Jump",
      onPress: () => this.cat.askJump(),
    });
    window.addEventListener("keydown", e => {
      if (e.key === " " && this.phase === "playing") {
        e.preventDefault();
        if (!e.repeat) {
          this.cat.askJump();
        }
      }
    });

    this.hud = new Hud(ui);
    this.intro = new Overlay(
      ui,
      "Cat Obstacle Course",
      "It's dinner time! Your bowl is all the way over on the other side of the house. Run, jump and climb your way there.",
      "Let's go!",
      () => this.begin(),
    );
    this.finish = new Overlay(ui, "", "", "Play again", () => this.begin());
    this.finish.hide();

    const corner = document.createElement("div");
    corner.className = "corner-buttons";
    const homeLink = document.createElement("a");
    homeLink.className = "icon-button ui-interactive";
    homeLink.href = "../../";
    homeLink.textContent = "🏠";
    homeLink.setAttribute("aria-label", "All the games");
    const sound = new SoundButton({
      className: "ui-interactive",
      onToggle: muted => this.sounds.setMuted(muted),
    });
    corner.append(homeLink, sound.root);
    ui.appendChild(corner);
    window.addEventListener("pagehide", () => this.sounds.stop());
    // Safari can bring the page back exactly as it was left, silence and all.
    window.addEventListener("pageshow", e => {
      if (e.persisted && this.phase !== "waiting") {
        this.sounds.start();
      }
    });

    this.reset();
    this.setControls(false);
    this.loop = new GameLoop(this.update, this.render);
    this.loop.start();
  }

  private setControls(on: boolean): void {
    this.stick.setVisible(on);
    this.jumpButton.setVisible(on);
    this.hud.setVisible(on);
  }

  private reset(): void {
    this.cat.place(0, 0, START_D);
    this.treats.reset();
    this.room = -1;
    this.safeSpot = 0;
    this.aim(this.eye, this.look);
  }

  begin(): void {
    this.sounds.start();
    this.sounds.meow();
    this.reset();
    this.intro.hide();
    this.finish.hide();
    this.setControls(true);
    this.enter("playing");
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.phaseTime = 0;
    this.beat = 0;
  }

  // ---- one step -----------------------------------------------------------

  update = (dt: number): void => {
    this.time += dt;
    this.phaseTime += dt;
    for (const m of this.movers) {
      m.step(this.time, dt);
    }
    this.hud.update(dt);
    if (this.phase === "playing") {
      this.play(dt);
    } else {
      this.cat.hold();
      if (this.phase === "splashed") {
        this.under(dt);
      } else if (this.phase === "eating") {
        this.eat();
      }
    }
  };

  private play(dt: number): void {
    const cat = this.cat;
    const at = cat.position;
    // The camera only ever looks down the house, so up on the stick is always
    // further in.
    const events = cat.update(
      dt,
      this.stick.x,
      this.stick.y,
      this.solids,
      this.movers,
    );
    if (events.jumped) {
      this.sounds.jump();
    }
    if (events.landed) {
      this.sounds.land();
      this.puffs.burst(at, {color: 0xf3e2c8, count: 7, speed: 1.4, lift: 0.5});
    }
    if (events.bumped) {
      this.sounds.bump();
      this.puffs.burst(this.scratch.copy(at).setY(at.y + 1), {
        color: [0xffd257, 0xffffff],
        count: 12,
        speed: 3,
      });
    }

    const d = -at.z;
    const treat = this.treats.collect(at);
    if (treat) {
      this.sounds.treat(this.treats.got - 1);
      this.puffs.burst(treat, {color: PALETTE.gold, count: 14, speed: 2.4});
    }

    const room = ROOMS.findIndex(r => d < r.d1);
    if (room > this.room) {
      this.room = room;
      this.hud.say(ROOMS[room].name, ROOMS[room].hint);
    }
    const next = SAFE_SPOTS[this.safeSpot + 1];
    if (next && cat.grounded && d >= next.d) {
      this.safeSpot++;
    }
    this.hud.set(
      (d - START_D) / (Feeder.eatAt.d - START_D),
      this.treats.got,
      this.treats.total,
    );

    const pool = POOLS.find(p => d > p.d0 && d < p.d1);
    if (pool) {
      // Its shadow falls on the water, not on the bottom of the pool.
      const spot = cat.spot.position;
      spot.y = Math.max(spot.y, pool.level + 0.02);
    }
    if (pool && at.y < pool.level) {
      this.splash(pool);
    } else if (
      cat.grounded &&
      Math.hypot(at.x, d - FEEDER_D + 0.65) < FEEDER.reach
    ) {
      this.dinner();
    }
  }

  private splash(pool: Pool): void {
    this.pool = pool;
    this.sounds.splash();
    this.puffs.burst(this.cat.position, {
      color: [0x9fe0f7, 0xffffff, PALETTE.water],
      count: 40,
      speed: 3,
      lift: 5,
      gravity: 11,
      size: 1.4,
    });
    this.enter("splashed");
  }

  /** Down it goes; and then it is on dry floor again, shaking itself. */
  private under(dt: number): void {
    const cat = this.cat;
    cat.sink(dt, this.pool);
    if (this.phaseTime > SPLASH.wait) {
      const {x, d} = SAFE_SPOTS[this.safeSpot];
      cat.place(x, SPLASH.drop, d);
      cat.rig.shake();
      this.enter("playing");
      return;
    }
    if (this.phaseTime > this.beat) {
      this.beat += SPLASH.bubbles;
      const nose = this.scratch.copy(cat.position);
      nose.x += Math.sin(cat.heading) * 0.6;
      nose.z += Math.cos(cat.heading) * 0.6;
      nose.y += 1.1;
      // Not above the water, where they would be flies.
      if (nose.y < this.pool.level - 0.1) {
        this.bubbles.burst(nose, {
          color: [0xffffff, 0xd8f6ff],
          count: 2,
          speed: 0.35,
          lift: 1.1,
          gravity: -1,
          ttl: Math.min(1, (this.pool.level - nose.y) / 1.5),
          size: 1.1,
        });
      }
    }
  }

  private dinner(): void {
    this.cat.place(Feeder.eatAt.x, 0, Feeder.eatAt.d);
    this.cat.eating = true;
    this.setControls(false);
    this.sounds.win();
    this.enter("eating");
  }

  private eat(): void {
    if (this.phaseTime > this.beat) {
      this.beat += 0.45;
      this.sounds.crunch();
      this.scratch.set(
        (Math.random() - 0.5) * 9,
        3 + Math.random() * 2.5,
        -FEEDER_D - 1 - Math.random() * 2,
      );
      this.fireworks.burst(this.scratch, {
        color: FIREWORK_PALETTE,
        count: 40,
        speed: 4,
        lift: 1,
        ttl: 1.3,
        spherical: 1,
        size: 1.3,
      });
    }
    if (this.phaseTime > FEEDER.meal) {
      const {got, total} = this.treats;
      this.finish.setTitle(got === total ? "Purrfect!" : "Yum! Dinner!");
      this.finish.setBody(
        got === total
          ? `You found every single treat — all ${total} of them. What a clever cat!`
          : `You made it all the way across the house, and found ${got} of the ${total} fishy treats. Can you find them all?`,
      );
      this.finish.show();
      this.sounds.meow(0.9);
      this.enter("done");
    }
  }

  /** What the cat has its eye on: the nearest treat, or its dinner. */
  private interest(): THREE.Vector3 | null {
    if (-this.cat.position.z > ROOMS[ROOMS.length - 1].d0) {
      return this.feeder.group.position;
    }
    return this.treats.nearest(this.cat.position, INTEREST);
  }

  // ---- one picture --------------------------------------------------------

  /** Where the camera would like to be, and be looking. */
  private aim(eye: THREE.Vector3, look: THREE.Vector3): void {
    const p = this.cat.position;
    const x = Math.max(
      -CAMERA.sideLimit,
      Math.min(CAMERA.sideLimit, p.x * CAMERA.sideways),
    );
    if (this.phase === "splashed") {
      // Over the edge and looking down in; from behind, the side of the pool
      // would be in the way.
      eye.set(x, this.pool.level + SPLASH.up, p.z + SPLASH.back);
      look.set(x, p.y + 0.6, p.z - 0.3);
      return;
    }
    eye.set(x, p.y + CAMERA.up, p.z + CAMERA.back);
    look.set(x, p.y + 0.8, p.z - CAMERA.ahead);
  }

  private readonly wantEye = new THREE.Vector3();
  private readonly wantLook = new THREE.Vector3();

  render = (alpha: number, dt: number): void => {
    this.aim(this.wantEye, this.wantLook);
    const flat = 1 - Math.exp(-CAMERA.follow * dt);
    const up = 1 - Math.exp(-CAMERA.followY * dt);
    for (const [now, want] of [
      [this.eye, this.wantEye],
      [this.look, this.wantLook],
    ]) {
      now.x += (want.x - now.x) * flat;
      now.y += (want.y - now.y) * up;
      now.z += (want.z - now.z) * flat;
    }
    const camera = this.stage.camera;
    camera.position.copy(this.eye);
    camera.lookAt(this.look);

    this.cat.render(alpha, dt, this.interest());
    for (const m of this.movers) {
      m.render(alpha, this.time);
    }
    this.treats.render(this.time);
    this.feeder.render(this.time);
    this.puffs.update(dt);
    this.bubbles.update(dt);
    this.fireworks.update(dt);
    const at = this.cat.group.position;
    this.scratch.set(at.x, at.y + 0.6, at.z);
    this.house.render(this.time, dt, -at.z, this.eye, this.scratch);
    this.stage.followSun(at.x, at.z);
    this.stage.keepPace(this.loop.fps, dt);
    this.stage.render();
  };
}
