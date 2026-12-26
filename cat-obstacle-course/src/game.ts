import {t as words} from "./core/words";
import {tapAnyway} from "../../shared/tapAnyway";
import * as THREE from "three";
import {
  createFireworks,
  FIREWORK_PALETTE,
  ParticleBurst,
} from "../../shared/particles";
import {SoundButton} from "../../shared/soundButton";
import {Joystick, TouchButton} from "../../shared/touchControls";
import {
  BABY,
  BALLS,
  CAFE,
  CAMERA,
  CHOOSING,
  DOG,
  DRUM,
  FEEDER,
  HOUSE,
  JACK,
  LIVES,
  MAZE,
  NOISE,
  OVER_BED,
  PASSAGE,
  PEEK,
  PIANO,
  SCORCH,
  SPIT,
  SPLASH,
  SPRINKLER,
  SWEAT,
  WEB,
  WIDDLE,
  THUMB,
} from "./config";
import {Sounds} from "./core/audio";
import {LookAround} from "./core/lookAround";
import {eased, straightened} from "./core/thumb";
import {keepBreed, lastBreed} from "./cat/breeds";
import {CatPicker} from "./ui/catPicker";
import {Pace} from "./core/pace";
import {GameLoop} from "./core/loop";
import {Baby} from "./entities/baby";
import {Cafe} from "./entities/cafe";
import {Toys} from "./entities/toys";
import {Library} from "./entities/library";
import {Embers} from "./entities/embers";
import {Band, LIT} from "./entities/band";
import {Milk} from "./entities/nursery";
import {Cat} from "./entities/cat";
import {Maze, type MazeNews, type Who} from "./entities/maze";
import {Cake, type Snack} from "./entities/cake";
import {Sprinklers} from "./entities/sprinklers";
import {Tripwires} from "./entities/tripwires";
import {Spits} from "./entities/spits";
import {Spill} from "./entities/spill";
import {Webs} from "./entities/webs";
import {Peek} from "./entities/peek";
import {Popcorn} from "./entities/popcorn";
import {Dog} from "./entities/dog";
import {LooseDog} from "./entities/looseDog";
import {Widdle} from "./entities/widdle";
import {Piano} from "./entities/piano";
import {Sleeper} from "./entities/sleeper";
import {Feeder} from "./entities/feeder";
import {Gym} from "./entities/gym";
import {Mice} from "./entities/mice";
import {Television} from "./entities/television";
import {Treats} from "./entities/treats";
import {PALETTE} from "./render/materials";
import {learn} from "./render/plain";
import {Stage} from "./render/stage";
import {Hud} from "./ui/hud";
import {Overlay} from "./ui/overlays";
import {
  ATTIC,
  CANDLE_ROOM,
  FEEDER_D,
  House,
  GRAND,
  PIANO_AT,
  type Pool,
  POOLS,
  QUIET_ROOM,
  ROOMS,
  START_D,
  STORE_ROOM,
  TOP,
  TOY_ROOM,
  GYM,
  NURSERY,
  PLAY_MAT,
  TEA_ROOM,
  EAVES,
  INK,
  LIBRARY,
  LOG_ROOM,
  LOFT,
  MUSIC_ROOM,
  SECRET,
  LAUNDRY,
  LAVA,
  LAVA_ROOM,
  MAZE_ROOM,
  BASKET,
  BASKETS,
} from "./world/house";
import type {Solid} from "./world/kit";
import {GAP, laneX} from "./world/maze";
import {makeMovers, type Mover, Train} from "./world/movers";
import {type Doorway, passages, shoving} from "./world/passages";

/** How near a treat has to be for the cat to look at it. */
const INTEREST = 4.5;

/** What to say as each of them comes out, which is also how to beat it. */
const MEET: Record<Who, readonly [string, string]> = {
  vacuum: ["Vroom! The vacuum!", "It always comes straight for you!"],
  puppy: ["Here comes the puppy!", "It runs round to get in front of you!"],
  hose: ["Hiss! The garden hose!", "Nobody knows where it will slither next!"],
  cucumber: ["Eek! A cucumber!", "It looks brave, but up close it is shy!"],
};
const GOT: Record<Who, readonly [string, string]> = {
  vacuum: ["The vacuum got you!", "Go round a corner to lose it!"],
  puppy: ["The puppy got you!", "Turn round when it gets in front!"],
  hose: ["Splosh! The hose got you!", "Keep away from both ends of it!"],
  cucumber: ["EEK! A CUCUMBER!", "It is only a vegetable!"],
};

type Phase =
  | "waiting"
  | "playing"
  | "snack"
  | "hopping"
  | "tunnel"
  | "woken"
  | "stuck"
  | "cuddled"
  | "splashed"
  | "scorched"
  | "spooked"
  | "licked"
  | "bursting"
  | "eating"
  | "lost"
  | "done";

/** Owns everything, and says what happens when. */
export class Game {
  readonly stage: Stage;
  readonly house = new House();
  private readonly passages = passages(this.house);
  /** In at the first and out at the second; and how long it has been shoving. */
  private going: readonly [Doorway, Doorway] = this.passages[0];
  private shoved = 0;
  /** Seconds left of not listening to a stick nobody has let go of. */
  /** Which way it was going when it met the web, and the last number shown. */
  private tangledAt = 0;
  /** Seconds left of web in its eyes. */
  private blind = 0;
  private counted = 0;
  /** It has been told what the xylophone is for. */
  private musical = false;
  private deaf = 0;
  readonly movers = makeMovers(this.house.dissolves);
  readonly cat = new Cat();
  readonly treats = new Treats();
  readonly mice = new Mice();
  readonly feeder = new Feeder();
  readonly dog = new Dog();
  readonly loose = new LooseDog(this.dog);
  readonly cake = new Cake();
  readonly popcorn = new Popcorn();
  private readonly snacks: ReadonlyArray<Snack> = [this.cake, this.popcorn];
  /** The one it is eating. */
  private snack: Snack = this.cake;
  readonly tv = new Television();
  readonly sprinklers = new Sprinklers();
  readonly sleeper = new Sleeper();
  readonly webs = new Webs();
  readonly tripwires = new Tripwires();
  readonly spill = new Spill(this.house.dissolves);
  readonly spits = new Spits();
  readonly cafe = new Cafe();
  readonly milk = new Milk();
  readonly baby = new Baby();
  readonly toys = new Toys();
  readonly library = new Library();
  readonly embers = new Embers();
  readonly band = new Band();
  readonly gym = new Gym();
  readonly maze = new Maze(this.dog);
  /** Seconds its tail will go on smoking; and to the next puff, and spark. */
  private smoking = 0;
  /** Whether that is what it jumped out of; whether a spark has just hit it;
   *  and whether it has been told about the golden book. */
  private hot = true;
  private singed = false;
  private told = false;
  /** Seconds to the next puff off a paw, and off the floor. */
  private steamIn = 0;
  private whiffIn = 0;
  private puffIn = 0;
  /** The last place it had its paws on something. */
  private readonly footing = new THREE.Vector3();
  /** Put back on the rock after a scorching, and nobody has touched anything
   *  since. Left like that it would go in again, and again, until there were
   *  no lives left. */
  private calm = false;
  private sparkIn = 0;
  private readonly peek = new Peek(
    this.cat.rig.face.another(PEEK.eye, PEEK.apart),
  );
  readonly loop: GameLoop;
  readonly pace: Pace;
  readonly stick: Joystick;
  readonly around: LookAround;
  lives = LIVES;
  phase: Phase = "waiting";

  private readonly sounds = new Sounds();
  readonly pianos = [PIANO_AT, GRAND].map(by => new Piano(this.sounds, by));
  /** The one it is up on, to hop down from. */
  private upon = PIANO_AT;
  private readonly hud: Hud;
  private readonly intro: CatPicker;
  private readonly finish: Overlay;
  private readonly over: Overlay;
  private readonly jumpButton: TouchButton;
  private readonly puffs = new ParticleBurst(200, 0.1);
  private readonly bubbles = new ParticleBurst(90, 0.09);
  private readonly fireworks = createFireworks();
  private readonly solids: Array<Solid>;
  /** The ones the camera can get above, by height. */
  private readonly lowFirst: Array<Solid>;

  /** Only ever counts up, and drives everything that moves by itself. */
  private time = 0;
  private phaseTime = 0;
  private beat = 0;
  /** Seconds since the puppy started on the cat, or -1. */
  private widdled = -1;
  /** Has it been done this game? It is only funny once. */
  private christened = false;
  private readonly widdle = new Widdle();
  private room = -1;
  /** The water it is in, or was in last. */
  private pool: Pool = POOLS[0];
  /** Seconds it has been up on the piano, and where it hops down from. */
  private perched = 0;
  private readonly hopFrom = new THREE.Vector3();
  private readonly hopTo = new THREE.Vector3();
  /** Seconds until its claws are heard again. */
  private scrabble = 0;
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();

  constructor(host: HTMLElement, ui: HTMLElement) {
    this.stage = new Stage(host);
    this.solids = [
      ...this.house.solids,
      ...this.spill.solids,
      ...this.maze.solids,
      ...this.gym.solids,
      ...this.toys.solids,
      ...this.library.solids,
      ...this.band.solids,
      this.feeder.solid,
      this.cake.solid,
    ];
    for (const m of this.movers) {
      m.reset(0);
      this.stage.scene.add(m.group);
      if (m.solid) {
        this.solids.push(m.solid);
      }
    }
    this.lowFirst = this.solids
      .filter(s => s.y1 < CAMERA.ceiling)
      .sort((a, b) => a.y1 - b.y1);
    // Under the surface, so drawn before it.
    this.bubbles.mesh.renderOrder = 1;
    this.stage.scene.add(
      this.house.group,
      this.cat.group,
      this.cat.spot,
      this.treats.group,
      this.mice.group,
      this.feeder.group,
      this.dog.group,
      this.widdle.group,
      ...this.snacks.map(s => s.group),
      this.tv.group,
      this.sprinklers.group,
      this.sleeper.group,
      this.webs.group,
      this.tripwires.group,
      this.spill.group,
      this.spits.group,
      this.gym.group,
      this.cafe.group,
      this.cafe.puffs,
      this.milk.group,
      this.baby.group,
      this.toys.group,
      this.library.group,
      this.embers.group,
      this.band.group,
      this.maze.group,
      this.peek.group,
      ...this.pianos.map(p => p.group),
      this.puffs.mesh,
      this.bubbles.mesh,
      this.fireworks.mesh,
    );

    this.tv.onClick = () => this.sounds.click();
    this.sprinklers.onAlarm = () => this.sounds.alarm();
    this.sprinklers.onSpray = () => this.sounds.spray(SPRINKLER.beat);
    this.sleeper.onSnore = (inwards, loud) => this.sounds.snore(inwards, loud);
    this.sleeper.onCreak = () => this.sounds.creak();
    this.sleeper.onSqueak = () => this.sounds.squeak();
    this.sleeper.onStir = () => this.sounds.mumble();
    this.baby.onGiggle = () => this.sounds.giggle();
    this.toys.onNote = nth => {
      this.sounds.chime(nth);
      if (!this.musical) {
        this.musical = true;
        this.hud.say("A xylophone!", "Play every colour to help baby sleep!");
      }
    };
    this.toys.onTune = () => {
      this.sounds.lullaby();
      this.baby.nap();
      this.hud.say("Shh! Baby is asleep!", "Quick, creep past!");
    };
    this.toys.onPop = (where, left) => this.popped(where, left);
    this.toys.onCrank = nth => this.sounds.crank(nth);
    this.toys.onSpring = () => {
      this.cat.fling(JACK.up);
      this.sounds.boing(1);
      this.sounds.squeak();
      this.puffs.burst(this.cat.position, {
        color: [0xffd257, 0xf0708a, 0x6fc3f0, 0xffffff],
        count: 26,
        speed: 3.4,
        lift: 3,
      });
      this.hud.say("BOING!", "Steer to the moon!");
    };
    this.upstairs();
    this.dog.onBark = loud => this.sounds.bark(loud);
    this.spits.onSplash = (at, up) => {
      this.sounds.spout(up);
      this.puffs.burst(at, {
        color: [0xffd257, 0xff7a1a],
        count: 9,
        speed: 1.4,
        lift: 2.4,
        gravity: 9,
      });
    };
    this.spill.onPour = at => {
      this.puffs.burst(at, {
        color: [PALETTE.water, 0x9fe0f7, 0xffffff],
        count: 1,
        speed: 0.5,
        lift: 0.4,
        gravity: 9,
      });
    };
    this.spill.onDown = (at, water) => {
      if (water) {
        this.sounds.steam();
        this.puffs.burst(at, {
          color: [0xffffff, 0xdfeef4, 0x9fe0f7],
          count: 24,
          speed: 1.5,
          lift: 2.6,
          gravity: -0.6,
          size: 1.7,
          ttl: 1.2,
        });
        return;
      }
      this.sounds.rumble();
      this.puffs.burst(at, {
        color: [0xffd257, 0xff7a1a, 0xff3d10],
        count: 34,
        speed: 3,
        lift: 5,
        gravity: 8,
        size: 1.4,
      });
    };
    this.maze.onNews = this.gossip;
    this.loose.onBark = loud => this.sounds.bark(loud);
    this.loose.onComing = () =>
      this.hud.say("Woof! The dog is coming!", "Quick, jump in a basket!");
    this.loose.onGone = () =>
      this.hud.say("Phew! It has gone.", "Off you go, before it comes back!");
    this.stick = new Joystick(ui, {shows: "always", trails: true});
    // After the stick, which has first call on any finger.
    this.around = new LookAround();
    this.jumpButton = new TouchButton(ui, {
      label: words("Jump"),
      reach: THUMB.reach,
      onPress: () => this.jump(),
    });
    window.addEventListener("keydown", e => {
      if (e.key === " " && this.phase === "playing") {
        e.preventDefault();
        if (!e.repeat) {
          this.jump();
        }
      }
    });

    this.hud = new Hud(ui);
    this.intro = new CatPicker(
      ui,
      lastBreed(),
      breed => {
        keepBreed(breed);
        this.cat.rig.become(breed);
        this.sounds.start();
        this.cat.rig.meow(this.sounds.meow());
      },
      () => this.begin(),
    );
    const change = {
      label: words("Be a different cat"),
      onPress: () => this.choose(),
    };
    this.finish = new Overlay(
      ui,
      "",
      "",
      words("Play again"),
      () => this.begin(),
      change,
    );
    this.finish.hide();
    this.over = new Overlay(
      ui,
      words("Oh no! That was nine!"),
      words(
        "All nine lives are gone. Never mind: a cat always gets nine more.",
      ),
      words("Start again"),
      () => this.begin(),
      change,
    );
    this.over.hide();

    const corner = document.createElement("div");
    corner.className = "corner-buttons";
    const homeLink = document.createElement("a");
    homeLink.className = "icon-button ui-interactive";
    homeLink.href = "../../";
    homeLink.textContent = "🏠";
    homeLink.setAttribute("aria-label", words("All the games"));
    const sound = new SoundButton({
      className: "ui-interactive",
      onToggle: muted => this.sounds.setMuted(muted),
    });
    tapAnyway(homeLink);
    corner.append(homeLink, sound.root);
    ui.appendChild(corner);
    window.addEventListener("pagehide", () => this.sounds.stop());
    // Safari can bring the page back exactly as it was left, silence and all.
    window.addEventListener("pageshow", e => {
      if (e.persisted && this.phase !== "waiting") {
        this.sounds.start();
      }
    });

    learn(this.stage.scene, this.house.dissolves);
    this.pace = new Pace(
      level => {
        this.stage.setPace(level);
        this.cat.rig.setFur(level.fur, level.plain);
        this.dog.setFur(level.fur, level.plain);
      },
      () => this.phase === "waiting",
    );
    this.reset();
    this.setControls(false);
    this.loop = new GameLoop(this.update, this.render);
    this.loop.start();
  }

  /** In the maze, or on the floor at either end of it: seen from above, and
   *  with all four paws on the ground. A cat that could jump could jump over
   *  everything in it. */
  private get above(): boolean {
    const d = -this.cat.position.z;
    return this.phase !== "waiting" && d > MAZE_ROOM.d0 && d < MAZE_ROOM.d1;
  }

  private jump(): void {
    if (!this.above) {
      this.cat.askJump();
    }
  }

  private controls = false;
  private setControls(on: boolean): void {
    this.controls = on;
    this.stick.setVisible(on);
    this.jumpButton.setVisible(on);
    this.hud.setVisible(on);
    this.around.enabled = on;
  }

  private reset(): void {
    this.cat.place(0, 0, START_D);
    this.treats.reset();
    this.mice.reset();
    this.room = -1;
    this.lives = LIVES;
    this.hud.setLives(LIVES);
    this.dog.reset();
    this.loose.reset();
    this.blind = 0;
    this.snacks.forEach(s => s.reset());
    this.feeder.reset();
    this.tv.reset();
    this.sprinklers.reset();
    this.sleeper.reset();
    this.webs.reset();
    this.tripwires.reset();
    this.spill.reset();
    this.spits.reset();
    this.gym.reset();
    this.cafe.reset();
    this.milk.reset();
    this.baby.reset();
    this.toys.reset();
    this.library.reset();
    this.embers.reset();
    this.band.reset();
    this.told = false;
    this.musical = false;
    this.maze.reset();
    this.smoking = 0;
    this.calm = false;
    this.pianos.forEach(p => p.reset());
    this.around.reset();
    this.shoved = this.deaf = 0;
    this.widdled = -1;
    this.christened = false;
    this.hud.setDark(0);
    this.aim(this.eye, this.look);
  }

  /** Back to the first screen, to be somebody else. */
  private choose(): void {
    this.enter("waiting");
    this.reset();
    this.finish.hide();
    this.over.hide();
    this.setControls(false);
    this.intro.show();
  }

  begin(): void {
    this.sounds.start();
    this.sounds.meow();
    // First, since it is what says where the camera goes.
    this.enter("playing");
    this.reset();
    this.intro.hide();
    this.finish.hide();
    this.over.hide();
    this.setControls(true);
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.phaseTime = 0;
    this.beat = 0;
  }

  // ---- one step -----------------------------------------------------------

  /** A ball coming down, as loud as it is near. */
  private boing(m: Mover): void {
    const {x, y, z} = this.cat.position;
    const off = Math.hypot(m.x - x, m.y - y, m.d + z);
    if (this.phase === "playing" && off < BALLS.heard) {
      this.sounds.boing(1 - off / BALLS.heard);
    }
  }

  update = (dt: number): void => {
    this.time += dt;
    this.phaseTime += dt;
    for (const m of this.movers) {
      m.ridden = this.cat.isOn(m.solid);
      m.aim(this.cat.position);
      m.step(this.time, dt);
      if (m.bounced) {
        this.boing(m);
      }
    }
    this.hud.update(dt);
    this.mice.update(dt, this.cat.position, this.house.solids, this.movers);
    this.tv.update(dt, this.cat.position, this.cat.grounded);
    this.sprinklers.update(dt, -this.cat.position.z);
    this.sleeper.update(dt, -this.cat.position.z);
    const licked = this.phase === "licked";
    const {position, hidden} = this.cat;
    this.dog.update(dt, position, licked && !this.loose.has);
    this.loose.update(dt, position, hidden, licked && this.loose.has);
    this.melt(dt);
    this.gym.update(dt);
    this.milk.update(dt, position, this.cat.heading, this.cat.grounded);
    this.baby.update(dt, position);
    this.maze.update(dt, position, this.phase === "playing");
    if (this.phase === "playing" && this.maze.stopped > 0) {
      this.cat.hold();
    } else if (this.phase === "playing") {
      this.play(dt);
    } else {
      this.cat.hold();
      if (this.phase === "splashed") {
        this.under(dt);
      } else if (this.phase === "licked") {
        this.slobber(dt);
      } else if (this.phase === "hopping") {
        this.toStool();
      } else if (this.phase === "tunnel") {
        this.tunnel();
      } else if (this.phase === "scorched") {
        this.leapOut();
      } else if (this.phase === "spooked") {
        this.skyHigh();
      } else if (this.phase === "woken") {
        this.caughtAwake();
      } else if (this.phase === "stuck") {
        this.trips(dt);
        this.wriggle();
      } else if (this.phase === "cuddled") {
        this.cuddle();
      } else if (this.phase === "snack") {
        this.munch();
      } else if (this.phase === "bursting") {
        this.goBang();
      } else if (this.phase === "eating") {
        this.eat();
      }
    }
  };

  /** Tea and coffee, and the paws that have been in it. */
  private scald(dt: number): void {
    const {cat, cafe, scratch} = this;
    cafe.update(dt);
    const at = cat.position;
    const mug = cafe.knocked(at, cat.velocity, cat.grounded);
    const inside = !!mug && at.y > LOFT + mug.high - 0.2;
    // Where they were, and not where it is off to.
    if (!mug || !cat.scald(mug.x, -mug.d)) {
      return;
    }
    cafe.slop(mug, cat.paws, inside);
    this.sounds.splash();
    this.sounds.sizzle();
    const near = Math.min(1, mug.r / Math.hypot(at.x - mug.x, at.z + mug.d));
    scratch.set(
      mug.x + (at.x - mug.x) * near,
      LOFT + mug.high,
      -mug.d + (at.z + mug.d) * near,
    );
    this.puffs.burst(scratch, {
      color: [CAFE[mug.drink], 0xffffff],
      count: 20,
      speed: 2,
      lift: 2.4,
      gravity: 9,
    });
    this.hud.say(`Ouch! Hot ${mug.drink}!`, "Go slowly, and watch for steam!");
    this.loseLife();
  }

  /** Off the paws, wherever they are by now, and out of the mugs. */
  private steam(dt: number): void {
    const {cafe, scratch} = this;
    this.steamIn -= dt;
    if (this.steamIn < 0) {
      this.steamIn = CAFE.puffs;
      cafe.steaming.forEach((left, i) => {
        if (left > 0) {
          cafe.puff(this.cat.rig.paw(i, scratch), CAFE.offPaw);
        }
      });
    }
    this.whiffIn -= dt;
    if (cafe.group.visible && this.whiffIn < 0) {
      this.whiffIn = CAFE.whiff;
      if (cafe.whiff(-this.cat.position.z, scratch)) {
        cafe.puff(scratch, CAFE.offMug);
      }
    }
  }

  private play(dt: number): void {
    const cat = this.cat;
    const at = cat.position;
    // Up on the stick is always away from the camera, wherever that is.
    let {x, y} = this.stick;
    this.deaf = Math.hypot(x, y) < 0.1 ? 0 : Math.max(0, this.deaf - dt);
    if (this.deaf > 0) {
      x = y = 0;
    }
    const push = Math.hypot(x, y);
    if (push > 0) {
      const share = eased(push) / push;
      x *= share;
      y *= share;
    }
    const {above} = this;
    const yaw = above ? 0 : this.around.yaw;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    let wx = x * cos + y * sin;
    let wz = y * cos - x * sin;
    if (above) {
      ({x: wx, z: wz} = this.maze.steer(at, wx, wz));
    } else {
      ({x: wx, z: wz} = straightened(wx, wz));
    }
    const events = cat.update(dt, wx, wz, this.solids, this.movers);
    if (above && this.maze.wraps(at)) {
      cat.hold();
    }
    this.calm &&= Math.hypot(x, y) < 0.1 && !events.jumped;
    if (events.jumped) {
      this.sounds.jump();
    }
    if (events.landed) {
      this.sounds.land();
      this.puffs.burst(at, {color: 0xf3e2c8, count: 7, speed: 1.4, lift: 0.5});
      // Off the beams, or off the climbing wall.
      const floor = House.floorAt(-at.z);
      const high = (-at.z > ATTIC.d0 && -at.z < ATTIC.d1) || floor === LOFT;
      if (high && at.y < floor + DOG.low && events.thump > DOG.thump) {
        this.flop();
      }
    }
    if (events.bumped || events.hurt) {
      this.sounds.bump();
      this.puffs.burst(this.scratch.copy(at).setY(at.y + 1), {
        color: [0xffd257, 0xffffff],
        count: 12,
        speed: 3,
      });
      if (events.hurt && -at.z > GYM.d0 && -at.z < GYM.d1) {
        this.hud.say(
          "Ouch! Prickly towels!",
          "Find the gap and go round them!",
        );
      }
      this.loseLife();
    }
    const running = Math.hypot(cat.velocity.x, cat.velocity.z);
    if (this.gym.slips(at, running, cat.grounded)) {
      cat.slip(SWEAT.down, SWEAT.skids);
      this.sounds.swish();
      this.sounds.bump();
      this.puffs.burst(at, {
        color: [0xa9dcee, 0xffffff],
        count: 16,
        speed: 2.6,
        lift: 1.6,
        gravity: 9,
      });
      this.hud.say(
        "Whoops! Sweaty floor!",
        "Go round the wet bits, or tiptoe!",
      );
    }
    if (this.milk.slips(at, running, cat.grounded)) {
      cat.slip(SWEAT.down, SWEAT.skids);
      this.sounds.swish();
      this.sounds.splash();
      this.puffs.burst(at, {
        color: 0xffffff,
        count: 20,
        speed: 2.6,
        lift: 1.8,
        gravity: 9,
      });
      this.hud.say("Whoops! Spilt milk!", "Go round it, or tiptoe!");
    }
    if (this.milk.laps(at, cat.grounded)) {
      this.lapUp();
    }
    this.toys.update(dt, this.time, at, cat.grounded);
    this.fifth(dt);
    this.scald(dt);
    this.trips(dt);
    cat.hidden = this.inBasket();
    const leap = this.sprinklers.wets(at);
    if (leap && cat.soak(leap)) {
      this.sounds.splash();
      this.puffs.burst(this.scratch.copy(at).setY(at.y + 1), {
        color: [0x9fe0f7, 0xffffff, PALETTE.water],
        count: 22,
        speed: 3,
        lift: 2.5,
        gravity: 9,
      });
      this.loseLife();
    }
    // On the stool and still pushing at the piano is as good as sitting still.
    const pushing = Math.hypot(x, y) > 0.1;
    const still =
      cat.grounded &&
      !events.hurt &&
      (!pushing || Math.hypot(cat.velocity.x, cat.velocity.z) < 0.2);
    cat.playing = null;
    for (const piano of this.pianos) {
      if (piano.update(dt, at, still)) {
        this.hud.say("Piano cat!", "It knows a whole tune by heart!");
      }
      if (piano.playing) {
        cat.playing = piano.playing;
        cat.settle(piano.by.x, piano.by.d + piano.by.lean, dt);
      }
    }
    const under = this.pianos.find(p => p.isUnderneath(at));
    const perched = still && !pushing && !!under;
    this.perched = perched ? this.perched + dt : 0;
    if (this.perched > PIANO.perch) {
      this.perched = 0;
      this.upon = under!.by;
      this.hopFrom.copy(at);
      this.sounds.jump();
      this.enter("hopping");
      return;
    }
    this.scrabble -= dt;
    if (events.climbing && this.scrabble < 0) {
      this.scrabble = 0.16;
      this.sounds.claws();
    }

    const d = -at.z;
    const mouse = this.mice.pounce(at);
    if (mouse) {
      this.sounds.squeak();
      this.scratch.copy(mouse);
      this.scratch.y += 0.4;
      this.puffs.burst(this.scratch, {
        color: [0xffd76a, 0xffffff, 0xf7a9b8],
        count: 16,
        speed: 2.4,
        lift: 2,
      });
    }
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
    this.hud.set(
      (d - START_D) / (Feeder.eatAt.d - START_D),
      this.treats.got,
      this.treats.total,
      this.mice.got,
      this.mice.total,
    );
    if (above) {
      this.hud.setMaze(this.maze.left, this.maze.score);
    }

    const snack = cat.grounded && this.snacks.find(s => s.within(at));
    if (cat.grounded && at.y > this.spill.level + LAVA.over) {
      this.footing.copy(at);
    }
    const pool = POOLS.find(p => d > p.d0 && d < p.d1);
    if (d > LAVA.d0 && d < LAVA.d1) {
      const spot = cat.spot.position;
      spot.y = Math.max(spot.y, this.spill.level + 0.1);
    }
    if (pool) {
      // Its shadow falls on the water, not on the bottom of the pool.
      const spot = cat.spot.position;
      spot.y = Math.max(spot.y, pool.level + 0.02);
    }
    if (pool && at.y < pool.level) {
      this.splash(pool);
    } else if (
      d > LAVA.d0 &&
      d < LAVA.d1 &&
      at.y < this.spill.level + LAVA.over
    ) {
      this.scorch();
    } else if (this.library.inInk(at)) {
      this.ink();
    } else if (this.embers.onCoals(at) || this.singed) {
      this.scorch();
    } else if (snack) {
      cat.eating = true;
      this.snack = snack;
      this.enter("snack");
    } else if (this.dog.hasCaught(at) || this.loose.hasCaught(at, cat.hidden)) {
      this.caught(events.landed);
    } else if (this.sleeper.hears(dt, at, cat, events.landed)) {
      this.wake();
    } else if (this.webs.catches(at)) {
      this.tangledAt = cat.heading;
      this.sounds.web();
      this.enter("stuck");
    } else if (this.baby.hasCaught(at)) {
      this.baby.cuddle();
      this.hopFrom.copy(at);
      this.sounds.meow();
      this.hud.say("Kitty!", "The baby is giving you a cuddle!");
      this.enter("cuddled");
    } else if (this.givesWay(dt, wx, wz)) {
      this.hopFrom.copy(at);
      this.sounds.jump();
      this.sounds.scamper(PASSAGE.enter + PASSAGE.dark);
      this.enter("tunnel");
    } else if (this.lives === 0 && cat.grounded) {
      this.lose();
    } else if (
      cat.grounded &&
      Math.hypot(at.x, d - FEEDER_D + 0.65) < FEEDER.reach
    ) {
      this.dinner();
    }
  }

  /** What is going on in the maze. */
  private readonly gossip = (news: MazeNews): void => {
    const {sounds, hud, puffs, scratch, maze} = this;
    const at = this.cat.position;
    switch (news.what) {
      case "biscuit":
        sounds.nibble(news.nth);
        break;
      case "catnip":
        sounds.brave();
        hud.say("Catnip! You are SO brave!", "Quick, boop the blue ones!");
        puffs.burst(scratch.copy(at).setY(at.y + 0.6), {
          color: [0x7ddb5f, 0xb6f28d, 0xffffff],
          count: 26,
          speed: 3,
          lift: 2.5,
        });
        break;
      case "extra":
        if (this.lives < LIVES) {
          this.lives++;
          hud.setLives(this.lives);
          sounds.treat(3);
          sounds.treat(4);
          this.worth(at, "+❤️");
        }
        break;
      case "bonus out":
        sounds.treat(2);
        hud.say("Ooh! A snack!", "Under the pen, in the middle. Be quick!");
        break;
      case "bonus": {
        sounds.win();
        const hurt = this.lives < LIVES;
        this.lives = Math.min(LIVES, this.lives + 1);
        hud.setLives(this.lives);
        this.worth(news.at, hurt ? `+${news.points} ❤️` : `+${news.points}`);
        hud.say(
          "Yum yum yum!",
          hurt ? "That gave you a life back!" : "What a treat!",
        );
        break;
      }
      case "out": {
        const [title, words] = MEET[news.who];
        if (news.who === "vacuum") {
          sounds.vroom();
        } else if (news.who === "puppy") {
          sounds.bark(0.5);
        } else if (news.who === "hose") {
          sounds.spray(0.9);
        }
        hud.say(title, words);
        break;
      }
      case "eaten":
        sounds.boop(Math.log2(news.points / MAZE.points.chaser));
        this.worth(news.at, `+${news.points}`);
        puffs.burst(news.at, {
          color: [0x6f8bff, 0xffffff, 0xffd257],
          count: 22,
          speed: 3,
          lift: 2,
        });
        break;
      case "caught": {
        const [title, words] = GOT[news.who];
        this.loseLife();
        sounds.angry();
        if (news.who === "hose") {
          sounds.splash();
        }
        hud.say(title, words);
        this.hopFrom.copy(at);
        this.enter("spooked");
        break;
      }
      case "cleared":
        sounds.win();
        sounds.meow(1.1);
        hud.say(
          "Every last biscuit!",
          "They are all your friends now. The gate is open!",
        );
        this.worth(at, `⭐ ${maze.score}`);
        for (const x of [-4, 0, 4]) {
          this.fireworks.burst(scratch.set(x, TOP + 3, at.z - 2), {
            color: FIREWORK_PALETTE,
            count: 40,
            speed: 4,
            lift: 1,
            ttl: 1.3,
            spherical: 1,
            size: 1.3,
          });
        }
        break;
      default:
    }
  };

  /** Says what something was worth, where it was. */
  private worth(at: THREE.Vector3, text: string): void {
    const p = this.scratch.copy(at).project(this.stage.camera);
    this.hud.pop(text, (p.x + 1) / 2, (1 - p.y) / 2);
  }

  /** What any cat does when there is a cucumber behind it: straight up, with
   *  its legs out, and round. */
  private skyHigh(): void {
    const {cat, hopFrom} = this;
    const t = Math.min(1, this.phaseTime / MAZE.leap);
    if (t < 1) {
      cat.hop(hopFrom, hopFrom, MAZE.high, t, cat.heading + 0.9);
    } else if (this.beat === 0) {
      this.beat = 1;
      cat.hop(hopFrom, hopFrom, 0, 1, cat.heading);
      cat.rig.shake();
      this.sounds.land();
    }
    if (this.phaseTime < MAZE.after) {
      return;
    }
    if (this.lives === 0) {
      this.lose();
      return;
    }
    cat.place(laneX(GAP), TOP, MAZE_ROOM.d0 + 1.2);
    this.maze.regroup();
    this.deaf = PASSAGE.settle;
    this.enter("playing");
  }

  /** Down in the washing, where the dog cannot see it. */
  private inBasket(): boolean {
    const {grounded, position: at} = this.cat;
    return (
      grounded &&
      Math.abs(at.y - TOP - BASKET.clothes) < 0.05 &&
      BASKETS.some(
        b =>
          Math.abs(at.x - b.x) < BASKET.half &&
          Math.abs(-at.z - b.d) < BASKET.half,
      )
    );
  }

  /** The water and the lava, whether or not the cat is up to anything; and the smoke and
   *  the sparks. */
  private melt(dt: number): void {
    const {cat, spill, scratch} = this;
    const at = cat.position;
    const {hit, flared, across} = spill.update(dt, at, this.calm);
    if (hit) {
      // To the left of the way it is facing, or the right.
      const {heading} = cat;
      const dx = hit.x - at.x;
      const dz = -hit.d - at.z;
      cat.rig.swipe(dx * Math.cos(heading) - dz * Math.sin(heading) > 0);
      this.sounds.swish();
      this.sounds.clink();
      if (spill.built === 0 && hit.kind !== "lamp") {
        this.hud.say("Splash! That cools it!", "Knock over some more water!");
      }
    }
    if (flared) {
      this.hud.say("Oh no, not the lamp!", "The lava is coming up!");
    } else if (across) {
      this.sounds.win();
      this.hud.say(
        "You made a way across!",
        "Quick, before it sinks! Mind the jumping lava!",
      );
    }
    if (
      this.spits.update(dt, at, spill.level) &&
      !this.calm &&
      this.phase === "playing" &&
      cat.soak(SPIT.push)
    ) {
      this.smoking = SCORCH.after;
      this.sounds.sizzle();
      this.puffs.burst(scratch.copy(at).setY(at.y + 0.8), {
        color: [0xffd257, 0xff7a1a, 0x5b5250],
        count: 20,
        speed: 2.6,
        lift: 2.5,
        gravity: 9,
      });
      this.hud.say("Ouch! Jumping lava!", "Wait for it to go over, then run!");
      this.loseLife();
    }

    this.smoking = Math.max(0, this.smoking - dt);
    this.puffIn -= dt;
    if (this.smoking > 0 && this.puffIn < 0) {
      this.puffIn = SCORCH.puffs;
      scratch.set(
        at.x - Math.sin(cat.heading) * 0.75,
        at.y + 0.7,
        at.z - Math.cos(cat.heading) * 0.75,
      );
      this.puffs.burst(scratch, {
        color: [0x5b5250, 0x8d8480],
        count: 1,
        speed: 0.3,
        lift: 1,
        gravity: -1.5,
        size: 1.5,
      });
    }
    this.sparkIn -= dt;
    const d = -at.z;
    if (this.sparkIn < 0 && d > LAVA_ROOM.d0 - 3 && d < LAVA_ROOM.d1) {
      this.sparkIn = SCORCH.sparks;
      const far = Math.max(LAVA.d0, d - 3) + Math.random() * 14;
      scratch.set(
        (Math.random() - 0.5) * 2 * HOUSE.half,
        this.spill.level,
        -Math.min(LAVA.d1, far),
      );
      this.puffs.burst(scratch, {
        color: [0xffb52e, 0xff6a14],
        count: 1,
        speed: 0.4,
        lift: 2.2,
        gravity: 0.6,
        size: 0.6,
      });
    }
  }

  private scorch(): void {
    const at = this.cat.position;
    const spat = this.singed;
    this.singed = false;
    this.loseLife();
    this.sounds.sizzle();
    this.puffs.burst(at, {
      color: [0xffd257, 0xff7a1a, 0x5b5250],
      count: 26,
      speed: 2.6,
      lift: 4,
      gravity: 9,
    });
    this.hopFrom.copy(at);
    this.hot = true;
    if (House.floorAt(-at.z) === EAVES) {
      this.hud.say(
        spat ? "Ouch! A spark!" : "Hot! Hot! Hot!",
        spat
          ? "When the fire roars, wait for the spark to go by!"
          : "Those are hot coals! Jump on the tree stumps!",
      );
      this.embers.refuge(this.footing, this.hopTo);
      this.enter("scorched");
      return;
    }
    this.hud.say("Hot! Hot! Hot!", "The floor is lava! Stay up off it!");
    // Back on whatever it was last on, and not to the beginning.
    this.hopTo.copy(this.spill.refuge(this.footing));
    this.enter("scorched");
  }

  /** Splosh. Out again, and it is going to show everywhere it goes. */
  private ink(): void {
    const at = this.cat.position;
    this.loseLife();
    this.sounds.splash();
    this.puffs.burst(at, {
      color: [0x1c1f5a, 0x3a3f9a],
      count: 26,
      speed: 2.6,
      lift: 3.4,
      gravity: 9,
    });
    this.hud.say("Splosh! Inky paws!", "Jump on the flying books!");
    this.library.dip();
    this.hot = false;
    this.hopFrom.copy(at);
    this.library.refuge(this.footing, this.hopTo);
    this.enter("scorched");
  }

  /** What to do about whatever goes on up on the fifth floor. */
  private upstairs(): void {
    this.library.onOpen = () => {
      this.sounds.win();
      this.sounds.rumble();
      this.puffs.burst(this.cat.position, {
        color: [0xffd257, 0xfff3b0, 0xffffff],
        count: 40,
        speed: 3.6,
        lift: 3,
      });
      this.hud.say("The golden book!", "The bookcase is a secret door!");
    };
    this.embers.onRoar = () => this.sounds.spray(0.9);
    this.embers.onSpit = at => {
      this.sounds.spout(true);
      this.puffs.burst(at, {
        color: [0xffd257, 0xff7a1a],
        count: 12,
        speed: 1.8,
        lift: 1.6,
        gravity: 5,
      });
    };
    this.band.onTick = tock => this.sounds.tick(tock);
    this.band.onDrum = (nth, at) => {
      this.sounds.drum(nth);
      this.puffs.burst(at, {color: LIT, count: 12, speed: 2.4, lift: 1.5});
    };
    this.band.onNote = (nth, at) => {
      this.sounds.key(nth);
      this.puffs.burst(at, {
        color: [LIT[nth], 0xffffff],
        count: 9,
        speed: 1.4,
        lift: 2.4,
        gravity: 2,
      });
    };
    this.band.onNews = what => {
      if (what === "listen") {
        this.hud.say("Listen, and watch!", "Which keys light up?");
      } else if (what === "turn") {
        this.hud.say("Your turn!", "Step on the same keys, in the same order!");
      } else if (what === "right") {
        this.sounds.treat(4);
        this.hud.say("That's it!", "Now one note more. Listen!");
      } else if (what === "wrong") {
        this.sounds.wrong();
        this.hud.say("Oops, not that one!", "Never mind! Listen again.");
      } else {
        this.sounds.win();
        this.puffs.burst(this.cat.position, {
          color: LIT,
          count: 50,
          speed: 4.4,
          lift: 4,
        });
        this.hud.say("Bravo!", "You played the whole tune! On with the show!");
      }
    };
  }

  /** The library, the log room and the music room. */
  private fifth(dt: number): void {
    const {cat, library, band} = this;
    const at = cat.position;
    const under = this.movers.find(m => m.page && cat.isOn(m.solid));
    library.update(dt, at, cat.grounded, cat.heading, under ?? null);
    if (!this.told && !library.opened && -at.z > INK.d1 && at.y >= EAVES) {
      this.told = -at.z < SECRET.d;
      if (this.told) {
        this.hud.say("No way out?", "Climb the big books to the golden one!");
      }
    }
    if (this.embers.update(dt, at)) {
      this.singed = true;
    }
    const arm = band.metronome(this.time, at);
    if (arm && cat.scald(arm.x, arm.z)) {
      this.sounds.bump();
      this.puffs.burst(this.scratch.copy(at).setY(at.y + 1), {
        color: [0xffd257, 0xffffff],
        count: 12,
        speed: 3,
      });
      this.hud.say("Tick, tock, bonk!", "Jump as the arm gets to you!");
      this.loseLife();
    }
    if (band.drums(at, cat.grounded)) {
      cat.fling(DRUM.up);
    }
    band.update(dt, at, cat.grounded);
  }

  /** Straight up, and a long way. */
  private leapOut(): void {
    const t = Math.min(1, this.phaseTime / SCORCH.takes);
    if (this.hot) {
      this.smoking = SCORCH.after;
    }
    this.cat.hop(this.hopFrom, this.hopTo, SCORCH.arc, t);
    if (t === 1) {
      this.sounds.land();
      this.cat.spare();
      this.calm = true;
      if (this.lives === 0) {
        this.lose();
      } else {
        this.enter("playing");
      }
    }
  }

  /** Strings to trip on. What falls keeps falling, web or no web. */
  private trips(dt: number): void {
    const {cat} = this;
    const at = cat.position;
    const wire = this.tripwires.update(dt, at);
    if (wire === "tripped") {
      this.sounds.trip();
    } else if (wire === "hit") {
      cat.bonk();
      this.sounds.bump();
      this.puffs.burst(this.scratch.copy(at).setY(at.y + 1.1), {
        color: [0xffd257, 0xffffff],
        count: 16,
        speed: 3,
      });
      this.hud.say("Bonk! That was a tripwire!", "Jump over the red strings!");
      this.loseLife();
    }
  }

  /** In a web, for as long as it takes. */
  private wriggle(): void {
    const t = this.phaseTime;
    const left = Math.ceil(WEB.stuck - t);
    if (left <= 0) {
      this.webs.snap();
      this.blind = WEB.blind;
      this.cat.untangle();
      this.sounds.web();
      this.hud.say("Free again!", "Mind the other webs!");
      this.enter("playing");
      return;
    }
    if (left !== this.counted) {
      this.counted = left;
      this.hud.say(
        "Stuck in a spider web!",
        words("Wriggle, wriggle! {}", left),
      );
    }
    // In bursts, with a breath between.
    const effort = Math.max(0, Math.sin(t * 3.1));
    this.cat.tangle(this.tangledAt, Math.sin(t * WEB.pace) * effort);
  }

  /** One bubble the fewer; and something for getting the last of them. */
  private popped(where: THREE.Vector3, left: number): void {
    this.sounds.pop();
    this.puffs.burst(where, {
      color: [0xbfe6ff, 0xffc4ea, 0xffffff],
      count: 12,
      speed: 1.8,
      lift: 0.4,
      gravity: 3,
    });
    if (left > 0) {
      this.hud.say(
        "Pop!",
        left === 1 ? "One to go!" : words("{} to go!", left),
      );
      return;
    }
    this.sounds.treat(4);
    this.puffs.burst(where, {
      color: [0xffd257, 0xf0708a, 0x6fc3f0, 0x8fd363],
      count: 40,
      speed: 4,
      lift: 3,
    });
    this.hud.say(
      "You popped them all!",
      this.mend() ? "That gives you a life back!" : "Bubble champion!",
    );
  }

  /** One life back, if there is one to give. */
  private mend(): boolean {
    if (this.lives >= LIVES) {
      return false;
    }
    this.lives++;
    this.hud.setLives(this.lives);
    return true;
  }

  /** Milk is good for cats. */
  private lapUp(): void {
    this.sounds.lick();
    this.sounds.treat(4);
    this.puffs.burst(this.scratch.copy(this.cat.position), {
      color: [0xffffff, 0xf7a9b8],
      count: 14,
      speed: 2,
      lift: 2,
    });
    this.hud.say(
      "Mmm, milk!",
      this.mend() ? "That gives you a life back!" : "What a lucky cat!",
    );
  }

  /** In somebody's arms, and then out of them again. It is not a life: it was
   *  only being nice. */
  private cuddle(): void {
    const {cat, baby, hopFrom, scratch} = this;
    const t = this.phaseTime;
    if (t < BABY.hugs) {
      const facing = baby.lap(scratch);
      const share = Math.min(1, t / 0.25);
      cat.hop(hopFrom, scratch, 0.2, share, facing);
      return;
    }
    if (this.beat === 0) {
      this.beat = 1;
      baby.letGo();
      this.sounds.jump();
      hopFrom.copy(cat.position);
    }
    // On down the house, and to whichever side there is more room.
    const side = hopFrom.x > 0 ? -1 : 1;
    const {d0, d1, half} = PLAY_MAT;
    scratch.set(
      Math.max(-half, Math.min(half, hopFrom.x + side * BABY.leap * 0.7)),
      LOFT,
      -Math.max(d0, Math.min(d1 + 1, -hopFrom.z + BABY.leap)),
    );
    const share = Math.min(1, (t - BABY.hugs) / BABY.escape);
    const facing = Math.atan2(scratch.x - hopFrom.x, scratch.z - hopFrom.z);
    cat.hop(hopFrom, scratch, BABY.arc, share, facing);
    if (share >= 1) {
      cat.untangle();
      this.sounds.land();
      this.hud.say("Free again!", "Babies are slow. Run past!");
      this.enter("playing");
    }
  }

  /** Too much noise! */
  private wake(): void {
    this.loseLife();
    this.sounds.huh();
    this.sleeper.wake(this.cat.position);
    this.hud.setNoise(1);
    this.hud.say("Oops! You woke the human!", "Back to the door, on tiptoe!");
    this.enter("woken");
  }

  /** Stared at, until it is let off. */
  private caughtAwake(): void {
    const {cat, sleeper} = this;
    cat.face(sleeper.group.position);
    if (this.phaseTime < NOISE.stare) {
      return;
    }
    sleeper.reset();
    if (this.lives === 0) {
      this.lose();
      return;
    }
    cat.place(0, TOP, QUIET_ROOM.d0 + 1.3);
    this.around.reset();
    this.deaf = PASSAGE.settle;
    this.enter("playing");
  }

  /** Has it found a secret way through, and shoved at it for long enough? */
  private givesWay(dt: number, wx: number, wz: number): boolean {
    const at = this.cat.position;
    const found =
      this.lives > 0 &&
      this.passages.find(([near]) => shoving(near, at, wx, wz));
    this.shoved = found ? this.shoved + dt : 0;
    if (!found || this.shoved < PASSAGE.push) {
      return false;
    }
    this.shoved = 0;
    this.going = found;
    return true;
  }

  /** In, along in the dark, and out somewhere else. */
  private tunnel(): void {
    const {cat, hud, scratch} = this;
    const {enter, dark, leave, arc} = PASSAGE;
    const t = this.phaseTime;
    if (this.beat === 0 && t >= enter + dark) {
      const [from, to] = this.going;
      // It goes from left to right, so in this half it is about to be, or is,
      // in the right-hand hole, and well clear of the other.
      const train = this.movers.find(m => m instanceof Train);
      if (to.otherwise && train && train.x > 0) {
        this.going = [from, to.otherwise];
      }
    }
    const [{into, inside}, {inside: mouth, land}] = this.going;
    if (t < enter) {
      hud.setNoise(null);
      const share = t / enter;
      scratch.set(inside.x, inside.y, -inside.d);
      cat.hop(this.hopFrom, scratch, 0, share, Math.atan2(into.x, -into.d));
      cat.spot.visible = false;
      hud.setDark(share * share);
      return;
    }
    if (t < enter + dark) {
      cat.group.visible = false;
      hud.setDark(1);
      return;
    }
    this.hopFrom.set(mouth.x, mouth.y, -mouth.d);
    scratch.set(land.x, land.y, -land.d);
    const facing = Math.atan2(land.x - mouth.x, mouth.d - land.d);
    // Once, while it is still dark: the beat is not wanted for anything else.
    if (this.beat === 0) {
      this.beat = 1;
      cat.place(mouth.x, mouth.y, mouth.d);
      cat.turn(facing);
      cat.spot.position.set(land.x, land.y + 0.075, -land.d);
      // Seen from where it will land. From behind the wall is no view at all.
      this.around.reset();
      cat.position.copy(scratch);
      this.aim(this.eye, this.look);
      cat.position.copy(this.hopFrom);
      this.room = ROOMS.findIndex(r => land.d < r.d1);
      const {name} = ROOMS[this.room];
      hud.say(
        "A secret passage!",
        words(
          name.includes("stairs")
            ? "You popped out on {}!"
            : "You popped out in {}!",
          words(name).replace("The", "the").replace("!", ""),
        ),
      );
    }
    const share = Math.min(1, (t - enter - dark) / leave);
    cat.hop(this.hopFrom, scratch, arc, share, facing);
    hud.setDark(1 - share);
    if (share >= 1) {
      this.sounds.land();
      this.deaf = PASSAGE.settle;
      this.enter("playing");
    }
  }

  /** Down off the piano and on to its stool. */
  private toStool(): void {
    const {x, d, lean, seat, floor} = this.upon;
    const t = Math.min(1, this.phaseTime / PIANO.hop);
    this.scratch.set(x, floor + seat, -d - lean);
    this.cat.hop(this.hopFrom, this.scratch, PIANO.arc, t);
    if (t >= 1) {
      this.sounds.land();
      this.enter("playing");
    }
  }

  private splash(pool: Pool): void {
    this.pool = pool;
    this.loseLife();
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
      if (this.lives === 0) {
        this.lose();
        return;
      }
      // Out at the edge it was trying to leave from, on whichever side it was,
      // but clear of the fridge and the sink.
      const x = Math.max(-3.8, Math.min(3.8, cat.position.x));
      cat.place(x, SPLASH.drop, this.pool.edge);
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

  private loseLife(): void {
    this.lives = Math.max(0, this.lives - 1);
    this.hud.setLives(this.lives);
  }

  private lose(): void {
    this.setControls(false);
    this.over.show();
    this.sounds.meow(0.85);
    this.enter("lost");
  }

  /** The dog has it, and is delighted. */
  private caught(fell: boolean): void {
    if (fell || this.cat.rig.isFlat) {
      // Whatever it had left of lying there starts again.
      this.cat.rig.splat(DOG.flat);
    }
    this.loseLife();
    this.sounds.angry();
    this.cat.pounced();
    this.enter("licked");
  }

  /** Off a beam and down onto the floorboards, all four paws at once. */
  private flop(): void {
    this.sounds.bump();
    this.cat.flatten(DOG.flat, DOG.winded);
    this.puffs.burst(this.cat.position, {
      color: [0xf3e2c8, 0xffffff],
      count: 18,
      speed: 2.4,
      lift: 0.8,
    });
  }

  private slobber(dt: number): void {
    const {cat} = this;
    if (!cat.grounded) {
      // The dog can reach higher than the floor, so this is where a cat off a
      // beam still has to land. Nothing else starts until it has.
      const {landed} = cat.update(dt, 0, 0, this.solids, this.movers);
      if (landed) {
        this.sounds.land();
        this.flop();
      }
      this.phaseTime = 0;
      return;
    }
    cat.hold();
    const {has} = this.loose;
    const dog = has ? this.loose : this.dog;
    // Seconds since it had had enough of licking, and since it got going.
    const done = this.phaseTime - DOG.lickFor;
    const going = done - WIDDLE.ready;
    if (done > 0 && !dog.wee && !this.christened) {
      dog.wee = true;
      this.beat = DOG.lickFor + WIDDLE.ready;
    } else if (dog.wee && going > 0 && this.widdled < 0) {
      this.sounds.trickle(WIDDLE.lasts);
      this.sounds.angry(WIDDLE.flight);
      this.hud.say("Eww!", "The puppy did a wee on you!");
    }
    this.widdled = dog.wee ? going : -1;
    if (dog.wee) {
      // Splashing off its back, for as long as it is landing there.
      const lands = going > WIDDLE.flight && going < WIDDLE.lasts;
      if (lands && this.phaseTime > this.beat) {
        this.beat = this.phaseTime + 0.09;
        const at = this.scratch.copy(cat.position);
        at.y += WIDDLE.back;
        this.puffs.burst(at, {
          color: [0xffd93b, 0xfff0a0],
          count: 3,
          speed: 1.1,
          lift: 1.3,
          ttl: 0.45,
          size: 0.6,
        });
      }
    } else if (this.phaseTime > this.beat && done <= 0) {
      this.beat += 0.38;
      this.sounds.lick();
      const at = this.scratch.copy(this.cat.position);
      at.y += 1.2;
      this.puffs.burst(at, {
        color: [0xff8fa3, 0xffffff, 0xbfe9ff],
        count: 7,
        speed: 1.3,
        lift: 2,
      });
    }
    const over = dog.wee
      ? going > WIDDLE.lasts + WIDDLE.flight + WIDDLE.after
      : done > 0;
    if (over) {
      this.christened = true;
      this.widdled = -1;
      if (this.lives === 0) {
        this.lose();
        return;
      }
      if (this.loose.has) {
        this.loose.reset();
        this.cat.place(LAUNDRY.doorX, TOP, LAUNDRY.d0 + 1.2);
        this.cat.rig.shake();
        this.around.reset();
        this.hud.say("The puppy got you!", "Hide in a basket when it barks!");
        this.enter("playing");
        return;
      }
      // Back downstairs, to the toy room door.
      this.cat.place(TOY_ROOM.x, SPLASH.drop, TOY_ROOM.d);
      this.cat.rig.shake();
      this.dog.reset();
      this.around.reset();
      this.room = ROOMS.findIndex(r => TOY_ROOM.d < r.d1);
      this.hud.say("The puppy got you!", "Back to the toy room. Try again!");
      this.enter("playing");
    }
  }

  /** All of it, a slice at a time, and not one bit sorry. */
  private munch(): void {
    const {cat, snack} = this;
    cat.face(snack.group.position);
    if (this.phaseTime < this.beat + snack.bite) {
      return;
    }
    this.beat += snack.bite;
    if (snack.left === 0) {
      cat.eating = false;
      this.sounds.meow(0.95);
      this.enter("playing");
      return;
    }
    snack.eat();
    this.sounds.crunch();
    const at = this.scratch.copy(snack.group.position);
    at.y += snack.top;
    this.puffs.burst(at, {
      color: snack.crumbs,
      count: 9,
      speed: 1.6,
      lift: 1.6,
    });
  }

  private dinner(): void {
    this.cat.place(Feeder.eatAt.x, EAVES, Feeder.eatAt.d);
    this.setControls(false);
    this.enter("bursting");
  }

  /** The feeder shakes, and shakes, and goes off. Nobody is hurt. */
  private goBang(): void {
    const {rumble, stare} = FEEDER;
    const {feeder, scratch} = this;
    this.cat.face(feeder.group.position);
    if (this.phaseTime < rumble) {
      feeder.strain = this.phaseTime / rumble;
      if (this.phaseTime > this.beat) {
        this.beat += 0.09;
        this.sounds.rattle(feeder.strain);
      }
      return;
    }
    // Once: the beat is not wanted again until the eating.
    if (this.beat < rumble + stare) {
      this.beat = rumble + stare;
      feeder.explode();
      this.sounds.boom();
      this.sounds.angry(0.5);
      this.cat.rig.shake();
      scratch.copy(feeder.group.position);
      scratch.y += 1.8;
      this.fireworks.burst(scratch, {
        color: [0xffd257, 0xff9a3c, 0xffffff],
        count: 90,
        speed: 7,
        lift: 2,
        ttl: 0.7,
        spherical: 1,
        size: 1.8,
      });
    }
    if (this.phaseTime > rumble + stare) {
      this.cat.eating = true;
      this.sounds.win();
      this.enter("eating");
    }
  }

  private eat(): void {
    if (this.phaseTime > this.beat) {
      this.beat += 0.45;
      this.sounds.crunch();
      this.scratch.set(
        (Math.random() - 0.5) * 9,
        TOP + 3 + Math.random() * 2.5,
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
      const mice = this.mice;
      const all = got === total && mice.got === mice.total;
      this.finish.setTitle(words(all ? "Purrfect!" : "Yum! Dinner!"));
      this.finish.setBody(
        all
          ? words(
              "Every fishy treat and every single mouse. What a clever cat!",
            )
          : words(
              "You found {} of the {} fishy treats and caught {} of the {} mice. Can you get them all?",
              got,
              total,
              mice.got,
              mice.total,
            ),
      );
      this.finish.show();
      this.sounds.meow(0.9);
      this.enter("done");
    }
  }

  /** What the cat has its eye on: the nearest treat, or its dinner. */
  private interest(): THREE.Vector3 | null {
    if (this.cat.playing) {
      return null;
    }
    if (this.above) {
      return this.maze.nearest(this.cat.position);
    }
    if (-this.cat.position.z > ROOMS[ROOMS.length - 1].d0) {
      return this.feeder.group.position;
    }
    if (-this.cat.position.z > ATTIC.d0 && -this.cat.position.z < ATTIC.d1) {
      return this.dog.position;
    }
    return (
      this.mice.nearest(this.cat.position, INTEREST) ??
      this.treats.nearest(this.cat.position, INTEREST)
    );
  }

  // ---- one picture --------------------------------------------------------

  /** Where the camera would like to be, and be looking. */
  /** How high the camera has to be to be in the room, and not in the stairs or
   *  the sofa. Things that reach the ceiling it is let into: they are seen
   *  through from inside. */
  private clearOf(eye: THREE.Vector3): number {
    const gap = CAMERA.over;
    let y = Math.max(eye.y, House.floorAt(-eye.z) + gap);
    // Lowest first, since getting out of one thing can mean getting into the
    // next one up.
    for (const s of this.lowFirst) {
      if (
        eye.x > s.x0 - gap &&
        eye.x < s.x1 + gap &&
        eye.z > s.z0 - gap &&
        eye.z < s.z1 + gap &&
        y > s.y0 - gap &&
        y < s.y1 + gap
      ) {
        y = s.y1 + gap;
      }
    }
    return y;
  }

  private aim(eye: THREE.Vector3, look: THREE.Vector3): void {
    const p = this.cat.position;
    if (this.phase === "waiting") {
      // Face to face, while you make up your mind.
      const {side, up, off, at} = CHOOSING;
      eye.set(p.x + side, p.y + up, p.z - off);
      look.set(p.x, p.y + at, p.z);
      return;
    }
    const wall = HOUSE.half - CAMERA.offWall;
    if (this.phase === "woken") {
      // Over the cat's shoulder, at the face looking down at it.
      const {face} = this.sleeper;
      const dx = p.x - face.x;
      const dz = p.z - face.z;
      const off = Math.max(0.1, Math.hypot(dx, dz));
      const {d0, d1} = QUIET_ROOM;
      const back = -p.z - (dz / off) * NOISE.away;
      eye.set(
        Math.max(-wall, Math.min(wall, p.x + (dx / off) * NOISE.away)),
        p.y + NOISE.up,
        -Math.max(d0 + 0.5, Math.min(d1 - 0.5, back)),
      );
      eye.y = this.clearOf(eye);
      look.lerpVectors(p, face, 0.85);
      return;
    }
    if (this.above) {
      const {up, back, sideways, near, far} = MAZE.view;
      const {d0, d1} = MAZE_ROOM;
      const d = Math.max(d0 + near, Math.min(d1 - far, -p.z + 0.6));
      const x = p.x * sideways;
      eye.set(x, TOP + up, back - d);
      look.set(x, TOP, -d);
      return;
    }
    let {yaw, pitch} = this.around;
    let away: number = CAMERA.away;
    const {view} = PIANO;
    if (this.cat.playing) {
      // Round to where its paws can be seen; and from there it can still be
      // looked round.
      yaw += view.yaw;
      pitch += view.pitch - CAMERA.pitch;
      away = view.away;
    }
    // Over the top of whoever is in the bed, if that is what is in the way.
    const over = this.sleeper.overBed(p) * Math.max(0, Math.cos(yaw));
    pitch += Math.max(0, OVER_BED.pitch - pitch) * over;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    // Seen from behind, it need not follow the cat all the way to each side.
    // Seen from the side, that would be lagging behind it.
    const easy = Math.max(
      -CAMERA.sideLimit,
      Math.min(CAMERA.sideLimit, p.x * CAMERA.sideways),
    );
    const x = easy + (p.x - easy) * Math.abs(sin);
    let up = Math.sin(pitch) * away;
    let back = Math.cos(pitch) * away;
    let ahead: number = this.cat.playing ? 0.3 : CAMERA.ahead;
    ahead += (OVER_BED.ahead - ahead) * over;
    let from = p.y;
    let to = p.y + 0.8;
    if (this.phase === "splashed") {
      // Over the edge and looking down in; from behind, the side of the pool
      // would be in the way.
      up = SPLASH.up;
      back = SPLASH.back;
      ahead = 0.3;
      from = this.pool.level;
      to = p.y + 0.6;
    }
    eye.set(
      Math.max(-wall, Math.min(wall, x + sin * back)),
      from + up,
      -House.clampEye(-p.z - cos * back),
    );
    if (this.phase !== "splashed") {
      eye.y = this.clearOf(eye);
    }
    look.set(x - sin * ahead, to, p.z - cos * ahead);
  }

  private readonly wantEye = new THREE.Vector3();
  private readonly wantLook = new THREE.Vector3();

  render = (alpha: number, dt: number): void => {
    this.aim(this.wantEye, this.wantLook);
    const flat = 1 - Math.exp(-CAMERA.follow * dt);
    // A jump is let go by; a fall is kept up with, or the landing is missed.
    const fall = Math.max(0, this.look.y - this.wantLook.y - CAMERA.jumps);
    const up = 1 - Math.exp(-(CAMERA.followY + fall * CAMERA.falls) * dt);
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

    const {cat} = this;
    cat.render(alpha, dt, this.interest());
    const {hidden, position} = cat;
    this.peek.render(
      dt,
      this.time,
      hidden,
      position,
      this.eye,
      this.loose.position,
    );
    cat.rig.group.visible = !this.peek.covers;
    for (const m of this.movers) {
      m.render(alpha, this.time);
      m.group.visible = this.house.sees(-m.group.position.z);
    }
    for (const {group} of this.snacks) {
      group.visible = this.house.sees(-group.position.z);
    }
    this.treats.render(this.time, this.house);
    this.mice.render(alpha, dt, -this.cat.position.z);
    this.feeder.group.visible = this.house.sees(FEEDER_D - 2, FEEDER_D + 1);
    this.feeder.render(this.time, dt);
    this.tv.render(this.time, -this.cat.position.z);
    if (this.house.pastScreen(-this.cat.position.z, this.eye)) {
      this.tv.group.visible = false;
    }
    const {d0, d1} = CANDLE_ROOM;
    this.sprinklers.group.visible = this.house.sees(d0, d1);
    this.sprinklers.render(this.time);
    // Not from the maze: what hangs up here would hang in front of the camera.
    const stored = !this.above && this.house.sees(STORE_ROOM.d0, STORE_ROOM.d1);
    this.webs.group.visible = this.tripwires.group.visible = stored;
    this.tripwires.render(this.time);
    this.spill.group.visible = this.spits.group.visible = this.house.sees(
      LAVA_ROOM.d0,
      LAVA_ROOM.d1,
    );
    this.house.flood(this.spill.level);
    this.gym.group.visible = this.house.sees(GYM.d0, GYM.d1);
    this.gym.render();
    const nursery = this.house.sees(NURSERY.d0, NURSERY.d1);
    this.milk.group.visible = nursery;
    this.baby.group.visible = nursery;
    this.toys.group.visible = nursery;
    this.toys.render(this.time);
    this.library.group.visible = this.house.sees(LIBRARY.d0, LIBRARY.d1);
    this.library.render(this.time, this.house.shelved);
    this.embers.group.visible = this.house.sees(LOG_ROOM.d0, LOG_ROOM.d1);
    this.embers.render(this.time);
    this.band.group.visible = this.house.sees(MUSIC_ROOM.d0, MUSIC_ROOM.d1);
    this.band.render(this.time);
    this.milk.render();
    this.baby.render(alpha, dt, this.time);
    this.cafe.group.visible = this.house.sees(TEA_ROOM.d0, TEA_ROOM.d1);
    this.cafe.render(dt, this.time, position, this.stage.camera.quaternion);
    this.stage.setMist(Cafe.thick(-position.z));
    this.steam(dt);
    // Four animals and all their dinner: not until the cat is past the shelves
    // in the room before, which are what is in the way of them.
    const mazed =
      -position.z > MAZE_ROOM.d0 - MAZE.seenFrom &&
      this.house.sees(MAZE_ROOM.d0, MAZE_ROOM.d1);
    this.maze.render(alpha, dt, this.time, position, mazed);
    this.jumpButton.setVisible(this.controls && !this.above);
    this.hud.setLow(this.above);
    this.spill.render(this.time);
    this.webs.render(dt, this.time);
    if (this.phase === "stuck") {
      this.hud.setWebbed(Math.min(1, this.phaseTime * 3));
    } else {
      this.blind = Math.max(0, this.blind - dt);
      this.hud.setWebbed(this.blind / WEB.blind);
    }
    this.sleeper.group.visible = this.house.sees(QUIET_ROOM.d0, QUIET_ROOM.d1);
    this.sleeper.render(dt, this.time);
    this.hud.setNight(this.sleeper.dusk(-this.cat.position.z));
    if (this.phase === "playing") {
      this.hud.setNoise(this.sleeper.listening ? this.sleeper.noise : null);
    }
    for (const piano of this.pianos) {
      piano.render(dt, this.house.sees(piano.by.d, piano.by.end));
    }
    if (mazed) {
      // It has the dog.
    } else if (this.loose.isAbout(-this.cat.position.z)) {
      this.loose.render(dt, this.house.sees(LAUNDRY.d0, LAUNDRY.d1));
    } else {
      this.dog.render(dt, -this.cat.position.z);
    }
    this.widdle.render(
      this.phase === "licked" ? this.widdled : -1,
      this.loose.has ? this.loose.position : this.dog.position,
      this.cat.position,
    );
    this.puffs.update(dt);
    this.bubbles.update(dt);
    this.fireworks.update(dt);
    const at = this.cat.group.position;
    this.scratch.set(at.x, at.y + 0.6, at.z);
    if (this.phase === "waiting" || this.above) {
      // Its bed is in front of it and not in the way of it; and nothing is in
      // the way of it from overhead.
      this.scratch.copy(this.eye);
    } else if (this.peek.covers) {
      // Nor is the basket it is hiding in: only what is this side of that.
      const {x, y, z} = this.cat.position;
      this.scratch.set(x, y + 0.5, z);
      const far = this.scratch.distanceTo(this.eye);
      this.scratch.lerp(this.eye, Math.min(1, PEEK.clear / far));
    }
    this.house.render(this.time, dt, -at.z, this.eye, this.scratch);
    this.stage.followSun(at.x, at.z, House.floorAt(-at.z));
    this.pace.frame(this.loop.took);
    this.stage.render();
  };
}
