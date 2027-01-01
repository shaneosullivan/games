import * as THREE from "three";
import {languageButton, name as call, t, write, written} from "./core/words";
import {SoundButton} from "../../shared/soundButton";
import {
  ALBUM,
  BUCKET,
  CAMERA,
  DYES,
  FUR,
  GROWN,
  type PatternId,
  PLACE,
  SHOP,
  STAND,
  SUDS,
  SWING,
  type StationId,
  TOOL,
  TREAT,
} from "./config";
import {Album} from "./core/album";
import {inKinsale, passedOn, startsQuiet, tellHost} from "./core/host";
import {Music} from "./core/music";
import {Sounds} from "./core/sounds";
import {type Breed, BREEDS} from "./dog/breeds";
import {Carver} from "./dog/carver";
import type {Carved} from "./dog/carve";
import {Dog} from "./dog/dog";
import {SOAP, WET} from "./dog/groom";
import {Wardrobe, WEAR, type WearId, type Worn} from "./dog/wear";
import {type Mote, Motes} from "./render/motes";
import {Stage} from "./render/stage";
import {Shop} from "./shop/shop";
import {Feeding, type TreatId, TREATS} from "./shop/treats";
import {type ToolId, TOOLS} from "./tools";
import {ChallengeCard} from "./ui/challenge";
import {Gallery, saveButton} from "./ui/gallery";
import {
  dogMark,
  dyeCan,
  GLYPH,
  ownCan,
  patternCan,
  TOOL_ICONS,
  TREAT_ICONS,
  wearIcon,
} from "./ui/icons";
import {gamesLink, button, Panel, wordButton} from "./ui/panel";
import {NAME_MOST} from "./share/name";
import {writeDown} from "./share/recipe";
import {NoRoom, send, unsend} from "./share/send";

const V = THREE.Vector3;
const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
const smooth = (t: number): number => t * t * (3 - 2 * t);

const portraits = import.meta.glob<string>("./assets/dogs/*.webp", {
  eager: true,
  import: "default",
});

const WATER = new THREE.Color(0x9fe4fb);
const DROP = new THREE.Color(0x2fa9ea);
const FOAM = new THREE.Color(0xffffff);
const DOWN = new V(0, -1, 0);
const GREEN = new THREE.Color(0xd5ef6a);
const PINK = new THREE.Color(0xff5a93);
const GOLD = new THREE.Color(0xffd75e);

interface Finger {
  id: number;
  x: number;
  y: number;
}

/**
 * The shop, whoever is in it, and what the hands are doing.
 *
 * There is nothing to win. You choose a dog, do as you like to it for as long
 * as you like, take its photograph, and there is another one waiting.
 */
export class Game {
  readonly stage: Stage;
  readonly shop = new Shop();
  readonly motes = new Motes();
  readonly sounds = new Sounds();
  private readonly feeding = new Feeding(this.motes, this.sounds);
  readonly music = new Music();
  dog: Dog | null = null;
  wardrobe: Wardrobe | null = null;

  /** Where the camera is: in the street, on its way in, choosing, or at work. */
  mode: "street" | "entering" | "choosing" | "work" = "street";
  private walked = 0;
  private open = 0;

  station: StationId = "bath";
  tool: ToolId = "shampoo";
  private readonly picked: Record<StationId, ToolId> = {
    bath: "shampoo",
    dry: "brush",
    cut: "scissors",
    dress: "hand",
  };
  private hex: number = DYES[0].hex;
  /** What colour the dog was to begin with, and whether to spray that. */
  private own = 0xffffff;
  private owned = false;
  private pattern: PatternId | null = null;
  private size = 1;

  /** How the dog is turned, and where from it is seen. */
  private yaw = 0.6;
  private turning = 0;
  private tilt: number = CAMERA.tilt;
  private zoom = 1;
  private closer = 1;
  private readonly spot = {wide: 1, tall: 1, mid: 0.4};
  /** Seconds into a hop from one station to the next. */
  private hop = 1;
  private readonly from = new V();
  private readonly look = new V(0, 1.6, 0);

  private readonly fingers = new Map<number, Finger>();
  private stroke: "tool" | "turn" | "pinch" | "wear" | null = null;
  /** What is being carried about, and whether it is over the dog. */
  private carried: Worn | null = null;
  private carrying: WearId | null = null;
  private worked = false;
  private readonly hit = new V();
  /** Touching a rope that hangs clear of the dog, where it hangs from. */
  private loose: THREE.Vector3 | null = null;
  private readonly last = new V();
  private readonly way = new V();
  private touching = false;
  private snipIn = 0;
  private strokeIn = 0;
  private rest = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly cut = new THREE.Color();

  private readonly album = new Album();
  private readonly gallery = new Gallery(this.album, {
    tap: () => this.sounds.pop(),
    changed: () => this.hangPhotos(),
    visit: id => this.showShared(id, true),
  });
  private readonly challenge = new ChallengeCard({
    tap: () => {
      this.stop();
      this.sounds.pop();
    },
    taken: () => this.sounds.chime(),
  });
  private readonly panel: Panel;
  private readonly front = document.createElement("div");
  private readonly picker = document.createElement("div");
  private readonly work = document.createElement("div");
  private readonly held = document.createElement("div");
  private readonly growth = document.createElement("div");
  private readonly jar = document.createElement("div");
  private readonly larder = document.createElement("div");
  private readonly undoing: HTMLButtonElement;

  private slow = 0;
  private level = 0;
  private then = 0;

  constructor(
    app: HTMLElement,
    private readonly ui: HTMLElement,
  ) {
    this.stage = new Stage(app);
    this.stage.scene.add(
      this.shop.group,
      this.motes.points,
      this.feeding.group,
    );
    this.stage.shine(0, 0.6);

    this.front.className = "front";
    this.front.append(
      wordButton("big", "Open the shop!", () => this.enter(), "Open the shop"),
      wordButton("big quiet", "My dogs", () => this.visitGallery()),
    );

    this.picker.className = "picker hidden";
    const title = document.createElement("h1");
    write(title, "Who is next?");
    const cards = document.createElement("div");
    cards.className = "cards";
    for (const breed of BREEDS) {
      const src = portraits[`./assets/dogs/${breed.id}.webp`];
      cards.append(
        button(
          "card",
          breed.name,
          `<img alt="" src="${src}" />${written("span", breed.name)}`,
          event => this.call(breed, event.currentTarget as HTMLElement),
        ),
      );
    }
    this.picker.append(title);
    if (inKinsale) {
      // Whose place it is. They do not see the front of the shop, where the
      // name is otherwise.
      const sign = document.createElement("div");
      sign.className = "whose";
      write(sign, "Jenny's Grooming Salon");
      this.picker.append(sign);
    }
    this.picker.append(cards);

    this.panel = new Panel({
      station: id => this.goTo(id),
      tool: id => this.pick(id),
      dye: (hex, pattern) => {
        this.pattern = pattern;
        if (hex >= 0) {
          this.hex = hex;
          this.owned = false;
        } else if (pattern === "rainbow") {
          // That one has colours of its own.
          this.owned = false;
        }
        this.pick("dye");
      },
      own: () => {
        this.pattern = null;
        this.owned = true;
        this.pick("dye");
      },
      size: i => {
        this.size = i;
        this.sounds.pop();
        this.refresh();
      },
      wear: id => this.putOn(id),
      carry: (id, event) => this.carry(id, event),
      swatch: hex => {
        this.wardrobe?.recolour(hex);
        this.sounds.pop();
        this.refresh();
      },
    });

    this.held.className = "held hidden";
    this.work.className = "work hidden";
    const side = document.createElement("div");
    side.className = "side";
    this.undoing = button("round", "Undo", GLYPH.undo, () => {
      this.dog?.groom.undo();
      this.wardrobe?.refit();
      this.sounds.pop();
      this.refresh();
    });
    side.append(
      button("round", "Take a photo", GLYPH.camera, () => this.photograph()),
      this.undoing,
      button("round", "Start this dog again", GLYPH.again, () => this.again()),
    );
    // The treats, beside the button that opens them.
    this.larder.className = "larder hidden";
    for (const {id, name} of TREATS) {
      this.larder.append(
        button("treat", name, TREAT_ICONS[id], () => this.treat(id)),
      );
    }
    this.jar.className = "jar hidden";
    this.jar.append(
      button("round", "Treats", TREAT_ICONS.biscuit, () => {
        this.growth.classList.add("hidden");
        this.larder.classList.toggle("hidden");
        this.sounds.pop();
      }),
      this.larder,
    );
    const turn = document.createElement("div");
    turn.className = "turn";
    for (const [name, icon, way] of [
      ["Turn left", GLYPH.left, -1],
      ["Turn right", GLYPH.right, 1],
    ] as const) {
      const b = button("round", name, icon, () => {});
      b.addEventListener("pointerdown", event => {
        this.turning = way;
        b.setPointerCapture(event.pointerId);
      });
      for (const over of ["pointerup", "pointercancel"]) {
        b.addEventListener(over, () => (this.turning = 0));
      }
      turn.append(b);
    }
    turn.prepend(
      button("round", "Closer", GLYPH.zoom, () => {
        this.closer = this.closer > 1.8 ? 1 : this.closer + 0.5;
      }),
    );
    turn.prepend(
      button("round", "From above", GLYPH.above, () => {
        this.sounds.pop();
        this.tilt = this.tilt > 1 ? CAMERA.tilt : CAMERA.high;
      }),
    );
    turn.prepend(
      button("round", "How big it is", GLYPH.size, () => {
        this.larder.classList.add("hidden");
        this.growth.classList.toggle("hidden");
        this.sounds.pop();
      }),
    );
    this.growth.className = "growth hidden";
    GROWN.choices.forEach(({name, by}, i) => {
      const b = button("grow", name, dogMark, () => this.grow(by));
      b.style.setProperty("--big", `${22 + i * 8}px`);
      this.growth.append(b);
    });
    turn.append(this.growth);
    this.work.append(side, turn, this.panel.root);

    const corner = document.createElement("div");
    corner.className = "corner";
    const sound = new SoundButton({
      onToggle: muted => {
        this.sounds.mute(muted);
        this.music.mute(muted);
        callSound();
      },
      muted: startsQuiet,
      className: "round",
    });
    // It only knows its name in English.
    const callSound = (): void =>
      call(
        sound.root,
        sound.isMuted ? "Turn the sound on" : "Turn the sound off",
      );
    callSound();
    this.sounds.mute(startsQuiet);
    this.music.mute(startsQuiet);
    this.home = button(
      "round home hidden",
      "Choose another dog",
      GLYPH.home,
      () => this.choose(),
    );
    if (inKinsale) {
      ui.classList.add("visiting");
      corner.append(
        button("round leave", "Back to Kinsale", GLYPH.leave, () =>
          tellHost("leave"),
        ),
      );
    } else {
      corner.append(gamesLink());
    }
    corner.append(
      this.home,
      sound.root,
      // The town has chosen already.
      ...(inKinsale ? [] : [languageButton(() => this.sounds.pop())]),
      button("round", "My dogs", GLYPH.gallery, () => this.visitGallery()),
      this.challenge.star,
      this.jar,
    );

    ui.append(
      this.held,
      this.work,
      this.front,
      this.picker,
      corner,
      this.gallery.root,
      this.challenge.root,
    );
    this.album.ready.then(() => this.hangPhotos());
    this.listen(this.stage.renderer.domElement);
    if (inKinsale) {
      // They have come in off the street already.
      this.choose();
      this.stage.camera.position.set(0, 1.6, 3.6);
      this.look.set(0, 1.55, SHOP.back);
    }
    window.addEventListener("resize", () => this.measure());

    const tick = (now: number): void => {
      requestAnimationFrame(tick);
      const dt = (now - this.then) / 1000;
      this.then = now;
      // Nothing of the shop can be seen from the gallery.
      if (this.running && !this.gallery.isOpen && !this.away) {
        this.pace(dt);
        this.update(Math.min(0.05, dt));
        this.stage.render();
      }
    };
    requestAnimationFrame(tick);
  }

  /** Off, to drive it by hand from the console. */
  running = true;
  private readonly home: HTMLButtonElement;

  // ---- coming and going ----------------------------------------------------

  private enter(): void {
    if (this.mode !== "street") {
      return;
    }
    this.mode = "entering";
    this.walked = 0;
    this.front.classList.add("hidden");
    this.sounds.click();
    window.setTimeout(() => this.sounds.chime(), 250);
  }

  choose(): void {
    this.front.classList.add("hidden");
    this.mode = "choosing";
    this.stop();
    this.feeding.stop(null);
    this.dog?.dispose();
    this.dog = null;
    this.wardrobe = null;
    this.work.classList.add("hidden");
    this.panel.root.classList.add("hidden");
    this.home.classList.add("hidden");
    this.jar.classList.add("hidden");
    this.picker.classList.remove("hidden");
  }

  /** Dogs, being got ready in the back. */
  private readonly carver = new Carver(BREEDS);

  /** Whoever was picked is so pleased about it that its picture cannot keep
   *  still until it gets here. */
  private async call(breed: Breed, card: HTMLElement): Promise<void> {
    if (this.picker.classList.contains("calling")) {
      return;
    }
    this.sounds.pop();
    this.picker.classList.add("calling");
    card.classList.add("coming");
    const drawn = new Promise(resolve =>
      // Once round for the card to be drawn like that, before anything heavy.
      requestAnimationFrame(() => window.setTimeout(resolve, 40)),
    );
    const [carved] = await Promise.all([this.carver.take(breed), drawn]);
    this.welcome(breed, carved);
    this.picker.classList.remove("calling");
    card.classList.remove("coming");
  }

  /** In it comes, straight off the street and in need of a bath. */
  welcome(breed: Breed, carved?: Carved): void {
    this.dog?.dispose();
    const dog = new Dog(breed, carved);
    this.dog = dog;
    this.wardrobe = new Wardrobe(dog);
    dog.setLayers(FUR.layers[this.level]);
    this.own = dog.groom.main().getHex();
    dog.groom.scruffy();
    this.stage.scene.add(dog.group);
    this.mode = "work";
    this.picker.classList.add("hidden");
    this.work.classList.remove("hidden");
    this.panel.root.classList.remove("hidden");
    this.home.classList.remove("hidden");
    this.jar.classList.remove("hidden");
    this.shop.suds.clear();
    this.grown = GROWN.choices[GROWN.usual].by;
    this.growth.classList.add("hidden");
    this.larder.classList.add("hidden");
    this.feeding.stop(null);
    this.showGrown();
    this.station = "bath";
    this.tool = this.picked.bath;
    this.yaw = 0.6;
    this.tilt = CAMERA.tilt;
    this.zoom = this.closer = 1;
    // It jumps in from the side.
    this.from.set(PLACE.bath + 2.1, 0, 0.6);
    this.hop = 0;
    this.measure();
    this.refresh();
    window.setTimeout(() => this.sounds.woof(breed.build.size), 350);
    dog.joy = 1;
  }

  /** Throws it one. The next has to wait until that is eaten. */
  private treat(id: TreatId): void {
    const {dog, feeding} = this;
    if (!dog || feeding.busy || this.hop < 1) {
      return;
    }
    this.stop();
    this.sounds.pop();
    // On a telephone it is over the dog, and this is the bit to watch.
    if (Math.min(window.innerWidth, window.innerHeight) < 600) {
      this.larder.classList.add("hidden");
    }
    // From about where whoever is playing is, and a bit to the right.
    const {position: eye, matrixWorld} = this.stage.camera;
    const mouth = dog.mouth();
    const side = new V().setFromMatrixColumn(matrixWorld, 0);
    const from = mouth.clone().lerp(eye, 0.35).addScaledVector(side, 0.45);
    feeding.give(id, from);
    this.rest = 0;
  }

  /** Turns it round to be seen, if it has its back to everybody. */
  private faceUs(dt: number): void {
    const off = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    if (this.feeding.busy && Math.abs(off) > TREAT.turn && this.facing) {
      this.yaw += (Math.sign(off) * TREAT.turn - off) * ease(6, dt);
    }
    this.facing =
      this.feeding.busy && (this.facing || Math.abs(off) > TREAT.hidden);
  }

  private facing = false;

  /** Bigger or smaller than it came in. */
  private grow(by: number): void {
    const {dog} = this;
    if (!dog || by === this.grown) {
      return;
    }
    this.grown = by;
    dog.joy = 1;
    this.sparkle(16);
    this.sounds.pop();
    // The smaller the dog, the squeakier.
    this.sounds.woof(dog.breed.build.size * by);
    this.showGrown();
  }

  private showGrown(): void {
    GROWN.choices.forEach(({by}, i) =>
      this.growth.children[i].classList.toggle("on", by === this.grown),
    );
  }

  /** What it is growing or shrinking to. */
  private grown = 1;

  private growing(dog: Dog, dt: number): void {
    if (dog.grown === this.grown) {
      return;
    }
    const left = this.grown - dog.grown;
    dog.resize(
      Math.abs(left) < 0.002
        ? this.grown
        : dog.grown + left * ease(GROWN.speed, dt),
    );
    this.measure();
  }

  /** How far up the bath a small dog has to stand to be seen. */
  private get step(): number {
    return Math.max(0, 1 - (this.dog?.grown ?? 1)) * GROWN.step;
  }

  /** How big the dog is, and how much of the screen there is for it. */
  private measure(): void {
    const {dog, stage} = this;
    if (!dog) {
      return;
    }
    const {size} = dog;
    let tall = 0;
    let long = 0;
    const pos = dog.groom.geo.attributes.position.array;
    for (let i = 0; i < dog.groom.count; i++) {
      tall = Math.max(tall, pos[i * 3 + 1] + dog.groom.depth(i));
      long = Math.max(long, Math.abs(pos[i * 3 + 2]));
    }
    this.spot.tall = tall * size;
    this.spot.wide = long * 2 * size;
    this.spot.mid = tall * size * 0.5;
    const board = this.panel.root.getBoundingClientRect();
    const upright = window.innerWidth < window.innerHeight;
    stage.covered.left = upright ? 0 : board.right + 76;
    stage.covered.bottom = upright ? window.innerHeight - board.top + 60 : 0;
  }

  goTo(id: StationId): void {
    const {dog} = this;
    if (id === this.station || !dog) {
      return;
    }
    this.growth.classList.add("hidden");
    this.from.copy(dog.group.position);
    this.hop = 0;
    this.station = id;
    this.tool = this.picked[id];
    this.stop();
    this.sounds.pop();
    this.refresh();
    this.ui.querySelector(".say")?.remove();
    if (id === "dress" && !this.told) {
      this.told = true;
      this.say("Drag things on to your dog. They can go anywhere!");
    }
    if (dog.groom.much(WET) > 0.15) {
      this.shakeOff();
    }
  }

  private told = false;

  /** A word of help, which goes away again by itself. */
  private say(words: string): void {
    const p = document.createElement("p");
    p.className = "say";
    write(p, words);
    this.ui.append(p);
    p.addEventListener("animationend", () => p.remove());
  }

  private pick(id: ToolId): void {
    this.growth.classList.add("hidden");
    this.tool = id;
    this.picked[this.station] = id;
    this.sounds.pop();
    this.refresh();
  }

  putOn(id: WearId): void {
    const {dog, wardrobe} = this;
    if (!dog || !wardrobe) {
      return;
    }
    const on = wardrobe.toggle(id, WEAR.find(w => w.id === id)!.hex);
    this.sounds.pop();
    if (on) {
      dog.joy = 1;
      this.sparkle(14);
    }
    this.refresh();
  }

  private again(): void {
    const {dog} = this;
    if (dog) {
      // It can be taken back, in case it was pressed by mistake.
      dog.groom.remember();
      dog.groom.fresh();
      this.wardrobe?.clear();
      this.sounds.pop();
      this.sparkle(20);
      this.refresh();
    }
  }

  private refresh(): void {
    this.panel.show({
      station: this.station,
      tool: this.tool,
      hex: this.owned ? this.own : this.hex,
      own: this.own,
      owned: this.owned,
      pattern: this.pattern,
      size: this.size,
      wearing: id => this.wardrobe?.wearing(id) ?? false,
      dressed: Boolean(this.wardrobe?.latest),
    });
    this.undoing.disabled = !this.dog?.groom.canUndo;
    const {tool} = this;
    this.held.innerHTML =
      tool !== "dye"
        ? TOOL_ICONS[tool]
        : this.pattern
          ? patternCan(this.pattern, this.owned ? this.own : this.hex)
          : this.owned
            ? ownCan(this.own)
            : dyeCan(this.hex);
    this.held.classList.toggle("snipping", tool === "scissors");
    this.held.classList.toggle(
      "shaking",
      tool === "shaver" || tool === "dryer",
    );
  }

  // ---- photographs ---------------------------------------------------------

  private visitGallery(): void {
    this.stop();
    this.sounds.pop();
    this.gallery.open();
  }

  private hangPhotos(): void {
    this.shop.hang(this.album.photos.map(p => p.small));
  }

  photograph(): void {
    const {dog, stage} = this;
    if (!dog) {
      return;
    }
    this.stop();
    dog.joy = 1;
    dog.squint = 0;
    this.sounds.click();
    stage.render();
    // Whatever is in the middle of what can be seen, four by three.
    const {domElement: from} = stage.renderer;
    const k = from.width / window.innerWidth;
    const {left, bottom} = stage.covered;
    const [w, h] = [window.innerWidth - left, window.innerHeight - bottom];
    const tall = Math.min(h, (w * 3) / 4);
    const wide = (tall * 4) / 3;
    const take = (width: number, quality: number): string => {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = (width * 3) / 4;
      c.getContext("2d")!.drawImage(
        from,
        (left + (w - wide) / 2) * k,
        ((h - tall) / 2) * k,
        wide * k,
        tall * k,
        0,
        0,
        c.width,
        c.height,
      );
      return c.toDataURL("image/jpeg", quality);
    };
    const big = take(ALBUM.big, 0.9);
    const small = take(ALBUM.small, 0.82);
    this.album.add(dog.breed.name, small, big);
    this.hangPhotos();
    this.showPhoto(big, small, dog.breed.name);
  }

  private showPhoto(src: string, small: string, name: string): void {
    const box = document.createElement("div");
    box.className = "photo";
    const img = document.createElement("img");
    img.src = src;
    img.alt = t("Your {}", name);
    const row = document.createElement("div");
    const done = (after?: () => void) => () => {
      box.remove();
      after?.();
    };
    row.append(
      wordButton(
        "big",
        "Next dog!",
        done(() => this.choose()),
        "Next dog",
      ),
      wordButton("big quiet", "Keep going", done()),
    );
    row.append(
      wordButton(
        "big quiet",
        "My dogs",
        done(() => this.visitGallery()),
        "See my dogs",
      ),
    );
    const save = saveButton(src);
    if (save) {
      row.append(save);
    }
    const share = wordButton("big share", "Share", () =>
      this.askName(box, row, src, small),
    );
    row.children[0].after(share);
    box.append(img, row);
    this.ui.append(box);
    this.sounds.chime();
  }

  /** What it is called goes with it, if it is called anything. The picture
   *  moves up, out of the way of the tablet's keys. */
  private askName(
    box: HTMLElement,
    row: HTMLElement,
    photo: string,
    small: string,
  ): void {
    const {dog} = this;
    if (!dog) {
      return;
    }
    this.sounds.pop();
    const form = document.createElement("form");
    const ask = document.createElement("label");
    const words = document.createElement("span");
    write(words, "What is your dog called?");
    const input = document.createElement("input");
    input.maxLength = NAME_MOST;
    input.autocomplete = "off";
    input.enterKeyHint = "done";
    input.value = dog.called;
    ask.append(words, input);
    const hint = document.createElement("p");
    write(
      hint,
      "Use your dog's name, not your own: anyone with the link can see it. Or leave it empty.",
    );
    const buttons = document.createElement("div");
    const press = wordButton("big share", "Share", () => {});
    press.type = "submit";
    const back = wordButton("big quiet", "Go back", () => {
      this.sounds.pop();
      form.replaceWith(row);
      box.classList.remove("naming");
    });
    back.type = "button";
    buttons.append(press, back);
    form.append(ask, hint, buttons);
    form.addEventListener("submit", event => {
      event.preventDefault();
      input.blur();
      dog.called = input.value.trim();
      this.share(photo, small, press, hint).then(did => {
        if (did) {
          form.replaceWith(row);
          box.classList.remove("naming");
        }
      });
    });
    row.replaceWith(form);
    box.classList.add("naming");
  }

  /** Puts the photograph and the dog itself where a link can find them, and
   *  shows the page that the link goes to. */
  private async share(
    photo: string,
    small: string,
    press: HTMLButtonElement,
    hint: HTMLElement,
  ): Promise<boolean> {
    const {dog, wardrobe} = this;
    if (!dog || !wardrobe || press.disabled) {
      return false;
    }
    this.sounds.pop();
    press.disabled = true;
    write(press, "Sharing…");
    try {
      const {called, breed} = dog;
      const id = await send(photo, writeDown(dog, wardrobe));
      this.album.share({id, name: breed.name, called, small, at: Date.now()});
      // Unless it was not waited for.
      if (press.isConnected) {
        this.showShared(id);
      }
      return true;
    } catch (error) {
      console.warn(error);
      write(press, "Try again");
      write(
        hint,
        !(error instanceof NoRoom)
          ? "Sharing is not working just now. Your picture is safe in My dogs."
          : error.mine
            ? "You have shared as many dogs as you can. Throw one away in My dogs, under Shared, to make room."
            : "There is no room to share any more dogs just now. Your picture is safe in My dogs.",
      );
      press.disabled = false;
      return false;
    }
  }

  /** The real page, in a frame, so that the dog in the shop is still there
   *  afterwards. */
  private showShared(id: string, mayBin = false): void {
    const box = document.createElement("div");
    box.className = "shared";
    const page = document.createElement("iframe");
    page.src = `./dog.html?id=${id}${passedOn}`;
    page.title = t("Your shared dog");
    page.allow = "clipboard-write; web-share";
    this.away = true;
    const leave = (): void => {
      this.away = false;
      this.sounds.pop();
      box.remove();
    };
    box.append(page, button("round shut", "Close", GLYPH.shut, leave));
    if (mayBin) {
      box.append(
        button("round toss", "Throw away", GLYPH.bin, () => {
          this.sounds.pop();
          box.append(this.askToss(id, leave));
        }),
      );
    }
    this.ui.append(box);
    this.sounds.chime();
  }

  /** It goes for everybody who was sent the link, and cannot be got back. */
  private askToss(id: string, gone: () => void): HTMLElement {
    const veil = document.createElement("div");
    veil.className = "tossing";
    const words = document.createElement("p");
    write(words, "Throw it away? The link will stop working for everybody.");
    const row = document.createElement("div");
    const keep = wordButton("big quiet", "Keep it", () => {
      this.sounds.pop();
      veil.remove();
    });
    const toss = wordButton("big", "Throw it away", async () => {
      this.sounds.pop();
      toss.disabled = keep.disabled = true;
      try {
        await unsend(id);
        this.album.unshare(id);
        this.gallery.refresh();
        gone();
      } catch (error) {
        console.warn(error);
        write(words, "It would not go. Try again soon!");
        toss.disabled = keep.disabled = false;
      }
    });
    row.append(keep, toss);
    veil.append(words, row);
    return veil;
  }

  /** Looking at that page, with nothing of the shop to be seen. */
  private away = false;

  // ---- hands ---------------------------------------------------------------

  private listen(canvas: HTMLElement): void {
    canvas.addEventListener("pointerdown", event => {
      const {pointerId: id, clientX: x, clientY: y} = event;
      if (this.mode !== "work" || !this.dog) {
        return;
      }
      canvas.setPointerCapture(id);
      this.growth.classList.add("hidden");
      this.larder.classList.add("hidden");
      this.fingers.set(id, {id, x, y});
      if (this.fingers.size > 1) {
        this.stop();
        this.stroke = "pinch";
        return;
      }
      this.dog.feel();
      const spot = this.hop >= 1 ? this.aim(x, y) : -1;
      const on = spot >= 0;
      const worn =
        this.station === "dress"
          ? (this.wardrobe!.under(this.ray) ??
            (on ? this.wardrobe!.near(spot) : null))
          : null;
      if (this.tool === "bucket") {
        this.stroke = "turn";
        if (on || this.overTub() || this.overBucket()) {
          this.tipBucket();
        }
      } else if (worn && this.tool === "hand") {
        this.stroke = "wear";
        this.carried = worn;
        this.carrying = worn.id;
        this.dragged = 0;
      } else if (on || (this.tool === "bubbles" && this.overTub())) {
        this.stroke = "tool";
        this.worked = false;
        this.last.copy(this.hit);
        this.snipIn = this.strokeIn = 0;
      } else {
        this.stroke = "turn";
      }
    });
    canvas.addEventListener("pointermove", event => {
      const was = this.fingers.get(event.pointerId);
      if (!was) {
        return;
      }
      const {clientX: x, clientY: y} = event;
      this.dragged += Math.hypot(x - was.x, y - was.y);
      if (this.stroke === "turn") {
        this.yaw += ((x - was.x) / window.innerWidth) * TOOL.drag;
        this.tilt = THREE.MathUtils.clamp(
          this.tilt + ((y - was.y) / window.innerHeight) * 1.8,
          CAMERA.low,
          CAMERA.high,
        );
      } else if (this.stroke === "pinch") {
        const other = [...this.fingers.values()].find(f => f.id !== was.id);
        if (other) {
          const before = Math.hypot(was.x - other.x, was.y - other.y);
          const now = Math.hypot(x - other.x, y - other.y);
          this.closer = THREE.MathUtils.clamp(
            (this.closer * now) / Math.max(1, before),
            0.8,
            2.6,
          );
        }
      }
      was.x = x;
      was.y = y;
    });
    for (const over of ["pointerup", "pointercancel"] as const) {
      canvas.addEventListener(over, event => {
        this.fingers.delete(event.pointerId);
        if (this.fingers.size === 0 || this.stroke !== "pinch") {
          this.stop();
        }
      });
    }
    canvas.addEventListener(
      "wheel",
      event => {
        event.preventDefault();
        this.closer = THREE.MathUtils.clamp(
          this.closer * Math.exp(-event.deltaY * 0.002),
          0.8,
          2.6,
        );
      },
      {passive: false},
    );
  }

  private dragged = 0;

  /** Something dragged off the board, to go wherever it is dropped. */
  private carry(id: WearId, event: PointerEvent): void {
    if (!this.dog || this.hop < 1) {
      return;
    }
    const {pointerId, clientX: x, clientY: y} = event;
    this.stage.renderer.domElement.setPointerCapture(pointerId);
    this.fingers.set(pointerId, {id: pointerId, x, y});
    this.stroke = "wear";
    this.carried = null;
    this.carrying = id;
    this.dragged = 99;
  }

  /** Slides it about over the dog; off the dog, it is only in your hand. */
  private carryOn(): void {
    const {dog, wardrobe} = this;
    const [finger] = this.fingers.values();
    if (!dog || !wardrobe || !finger || !this.carrying || this.dragged < 8) {
      return;
    }
    dog.feel();
    const spot = this.aim(finger.x, finger.y);
    const {hex} = WEAR.find(w => w.id === this.carrying)!;
    if (spot >= 0) {
      if (this.carried) {
        wardrobe.move(this.carried, spot);
      } else {
        this.carried = wardrobe.add(this.carrying, this.inHand ?? hex, spot);
      }
      dog.joy = 1;
    } else if (this.carried) {
      this.inHand = this.carried.hex;
      wardrobe.remove(this.carried);
      this.carried = null;
    }
    this.held.classList.toggle("hidden", spot >= 0);
    if (spot < 0) {
      this.held.innerHTML = wearIcon(this.carrying, this.inHand ?? hex);
      this.held.style.transform = `translate(${finger.x - 64}px, ${finger.y - 64}px)`;
    }
  }

  /** The colour of whatever has been taken off and is still being held. */
  private inHand: number | null = null;

  private stop(): void {
    if (this.stroke === "wear") {
      this.sounds.pop();
      if (this.carried) {
        this.sparkle(10);
      }
      this.carried = this.carrying = this.inHand = null;
      this.refresh();
    }
    if (this.stroke === "tool" && this.worked) {
      if (this.tool !== "hand" && this.tool !== "dye") {
        this.wardrobe?.refit();
      }
      this.refresh();
    }
    this.stroke = null;
    this.touching = false;
    this.sounds.hold(null);
    this.held.classList.add("hidden");
    if (this.dog) {
      this.dog.look.uWind.value.w = 0;
    }
  }

  /** Where on the dog a finger is. */
  private aim(x: number, y: number): number {
    const {dog, stage} = this;
    this.ray.setFromCamera(
      new THREE.Vector2(
        (x / window.innerWidth) * 2 - 1,
        1 - (y / window.innerHeight) * 2,
      ),
      stage.camera,
    );
    const i = dog ? dog.under(this.ray.ray) : -1;
    this.loose = null;
    if (i < 0) {
      const rope = dog?.underRope(this.ray.ray);
      if (rope) {
        this.hit.copy(rope.at);
        this.loose = new V().fromArray(dog!.live, rope.spot * 3);
        return rope.spot;
      }
    }
    if (i >= 0) {
      // Right under the finger, and only as deep as the nearest point is: the
      // points are far enough apart for the difference to show.
      const {origin, direction} = this.ray.ray;
      this.hit.fromArray(dog!.live, i * 3).sub(origin);
      const deep = this.hit.dot(direction);
      this.hit.copy(direction).multiplyScalar(deep).add(origin);
    }
    return i;
  }

  /** Whether the finger is over the bathwater, and if so where. */
  private overTub(): THREE.Vector3 | null {
    const {origin, direction} = this.ray.ray;
    const far = (SHOP.table + 0.04 - origin.y) / direction.y;
    const at = origin.clone().addScaledVector(direction, far);
    const out = Math.hypot((at.x - PLACE.bath) / 0.98, at.z / 0.7);
    return far > 0 && out < 1 ? at : null;
  }

  private overBucket(): boolean {
    const {group} = this.shop.bucket;
    return this.ray.intersectObject(group, true).length > 0;
  }

  private tipBucket(): void {
    const {bucket} = this.shop;
    if (!this.dog || !bucket.ready) {
      return;
    }
    this.dog.groom.remember();
    bucket.tip();
    this.sounds.splash();
    this.refresh();
  }

  /** It hangs over the bath for as long as it is what has been picked. */
  private mindBucket(dog: Dog | null, dt: number): void {
    const {bucket, shower} = this.shop;
    const {tall, wide} = this.spot;
    const out =
      Boolean(dog) &&
      this.station === "bath" &&
      (this.tool === "bucket" || !bucket.ready);
    bucket.group.visible = out;
    const above = STAND.bath + this.step + tall;
    // The shower gets out of its way, and out of the way of its ears, however
    // tall it is. To look down from above it goes right up through the ceiling.
    const to =
      this.tilt > CAMERA.bath[1] ? SHOP.high + 0.3 : above + (out ? 1.1 : 0.34);
    shower.position.y += (to - shower.position.y) * ease(8, dt);
    if (!dog) {
      return;
    }
    const high = above + 0.12 + BUCKET.tall / 2;
    bucket.group.position.y = high;
    bucket.update(dt, high - SHOP.table, wide);
    if (!bucket.pouring) {
      return;
    }
    dog.feel();
    dog.squint = 1;
    this.rest = 0;
    if (dog.groom.much(SOAP) > 0.03) {
      this.hit.set(PLACE.bath, 0, 0);
      this.soapTheWater(dt * 3);
    }
    dog.groom.drench(dt);
    dog.groom.push(dt, DOWN, SWING.drench);
    this.wash(dog, dt);
  }

  /** What bounces off it. */
  private wash(dog: Dog, dt: number): void {
    const at = new V();
    for (let i = 0; i < 170 * dt; i++) {
      const p = Math.floor(Math.random() * dog.groom.count);
      dog.group.localToWorld(at.fromArray(dog.live, p * 3));
      if (at.y < STAND.bath + this.spot.tall * 0.35) {
        continue;
      }
      const go = at.clone().sub(dog.group.position).setY(0).normalize();
      this.motes.add("mist", at, go.setY(0.9), i % 2 ? FOAM : DROP, {
        size: 0.05,
        life: 0.7,
        fall: 4,
        loose: 0.5,
      });
    }
  }

  /** Bubble bath goes in the water, and over the dog if it is in the way. */
  private pour(dt: number, on: boolean): void {
    const {dog, shop, motes} = this;
    const at = on ? this.hit.clone() : this.overTub();
    if (!dog || !at) {
      this.sounds.hold(null);
      return;
    }
    if (on) {
      if (!this.worked) {
        this.worked = true;
        dog.groom.remember();
      }
      const reach = TOOL.sizes[this.size] * dog.grown;
      dog.groom.reach(dog.live, this.loose ?? this.hit, reach);
      dog.groom.lather(dt * 0.5);
    }
    dog.joy = 1;
    this.rest = 0;
    shop.suds.pour(dt, at.x - PLACE.bath, at.z);
    for (let i = 0; i < 2; i++) {
      motes.add("mist", at.clone(), new V(0, -0.3, 0), PINK, {
        size: 0.034,
        life: 0.3,
        fall: 2.5,
        loose: 0.1,
      });
    }
    if (Math.random() < dt * (shop.suds.spilt > 0.02 ? 26 : 12)) {
      this.bubbleUp(at);
    }
  }

  /** One off the top of the bath, away up to the ceiling. */
  private bubbleUp(near?: THREE.Vector3): void {
    const a = Math.random() * 6.28;
    const out = Math.sqrt(Math.random()) * (near ? 0.2 : 0.85);
    const from = new V(
      (near?.x ?? PLACE.bath) + Math.cos(a) * out,
      SHOP.table + 0.1,
      (near?.z ?? 0) + Math.sin(a) * out * 0.7,
    );
    this.motes.add("bubble", from, new V(0, 0.25, 0.05), WATER, {
      size: 0.085,
      life: 3,
      fall: -0.14,
      loose: 0.1,
    });
  }

  private groomIt(dt: number): void {
    const {dog, hit, tool, sounds} = this;
    const [finger] = this.fingers.values();
    if (!dog || !finger) {
      return;
    }
    dog.feel();
    const on = this.aim(finger.x, finger.y) >= 0;
    const {sound, tip, thrown} = TOOLS[tool];
    const px = 1.28;
    const narrow = tool === "dye" ? 26 : 0;
    this.held.classList.remove("hidden");
    this.held.style.transform = `translate(${finger.x - tip[0] * px - narrow}px, ${finger.y - tip[1] * px}px)`;
    sounds.hold(sound ?? null);
    const toEye = this.stage.camera.position.clone().sub(hit).normalize();
    this.dog!.lookToward(0, 0);
    if (tool === "bubbles" && this.station === "bath") {
      this.pour(dt, on);
      return;
    }
    if (!on) {
      this.touching = false;
      dog.look.uWind.value.w = 0;
      return;
    }
    if (!this.touching) {
      this.last.copy(hit);
      this.touching = true;
    }
    if (!this.worked) {
      this.worked = true;
      // A pat is nothing to undo, but a smear is.
      if (tool !== "hand" || dog.groom.isDyed) {
        dog.groom.remember();
      }
      dog.groom.wipe();
    }
    // Which way the finger is going, as the dog would say it.
    const turned = dog.group.quaternion.clone().invert();
    const moved = hit.clone().sub(this.last);
    const far = moved.length();
    this.last.copy(hit);
    const tugged = moved.applyQuaternion(turned).clone();
    tugged.divideScalar(dog.grown);
    this.way.lerp(moved.divideScalar(dt), ease(18, dt));
    const going = this.way.length();
    const way = this.way.clone().normalize();
    if (going < 0.05) {
      way.set(0, 0, 0);
    }

    // It minds about its face.
    const face = dog.bones.head.getWorldPosition(new V());
    const near = face.distanceTo(hit) < 0.17 * dog.frame.h * dog.grown;
    if (near && tool !== "hand" && tool !== "brush") {
      dog.squint = 1;
    }

    const {groom} = dog;
    // Water goes everywhere. And the camera backs away from a big dog, so that
    // a tool looks as wide on any size of one.
    const reach =
      TOOL.sizes[this.size] *
      dog.grown *
      (TOOL.wash[tool as keyof typeof TOOL.wash] ?? 1);
    groom.reach(
      dog.live,
      this.loose ?? hit,
      reach,
      thrown ? {way: toEye, normals: dog.facing} : undefined,
    );
    const {motes} = this;
    const side = new V().setFromMatrixColumn(this.stage.camera.matrixWorld, 0);
    /** From the tool, a little nearer and to one side, on to the dog. */
    const throwAt = (
      kind: Mote,
      colour: THREE.Color,
      n: number,
      size: number,
      from: THREE.Vector3,
      fall = 0,
    ): void => {
      for (
        let i = Math.random() < (n * dt) % 1 ? -1 : 0;
        i < Math.floor(n * dt);
        i++
      ) {
        const start = hit.clone().add(from);
        const to = hit
          .clone()
          .add(new V().randomDirection().multiplyScalar(reach * 0.55));
        // It gets there just as it fades, and never comes out the other side.
        const go = to.sub(start).multiplyScalar(4.6);
        motes.add(kind, start, go, colour, {
          size,
          life: 0.24,
          fall,
          loose: 0.04,
          floor: SHOP.table,
        });
      }
    };
    const beside = side
      .clone()
      .multiplyScalar(0.05)
      .addScaledVector(toEye, 0.17);
    if (tool === "hand") {
      groom.smudge(dt, Math.min(1, going * 1.6));
      groom.push(dt, way, SWING.hand * Math.min(1.5, going));
      dog.joy = Math.min(1, dog.joy + dt * 1.6);
      if (Math.random() < dt * 5) {
        motes.add(
          "heart",
          hit.clone().addScaledVector(toEye, 0.06),
          new V(0, 0.42, 0),
          PINK,
          {size: 0.085, life: 1.2, loose: 0.12},
        );
      }
    } else if (tool === "brush") {
      groom.brush(dt, way);
      groom.pull(dt, tugged);
      this.strokeIn -= dt * Math.min(1, going);
      if (far > 0 && this.strokeIn < 0) {
        this.strokeIn = 0.16;
        sounds.stroke();
        if (Math.random() < 0.6) {
          this.sparkle(1, hit);
        }
      }
    } else if (tool === "scissors") {
      this.snipIn -= dt;
      if (this.snipIn <= 0) {
        this.snipIn = TOOL.snip;
        sounds.snip();
        this.clippings(groom.snip(this.cut), toEye, 12);
      }
    } else if (tool === "shaver") {
      this.clippings(groom.shave(dt, this.cut), toEye, 3);
    } else if (tool === "dryer") {
      groom.dry(dt);
      const at = dog.group.worldToLocal(hit.clone());
      dog.look.uWind.value.set(at.x, at.y, at.z, 0.6);
      groom.blow(dt, at);
      throwAt("mist", FOAM, 14, 0.022, beside);
    } else if (tool === "grow") {
      groom.lengthen(dt);
      throwAt("mist", GREEN, 60, 0.03, beside);
      if (Math.random() < dt * 9) {
        this.sparkle(1, hit);
      }
    } else if (tool === "dye") {
      const colour = new THREE.Color(this.owned ? this.own : this.hex);
      groom.colourIn(dt, this.owned ? null : colour.toArray(), this.pattern);
      const spray =
        this.pattern === "rainbow"
          ? new THREE.Color(DYES[Math.floor(Math.random() * 7)].hex)
          : colour;
      throwAt("mist", spray, 70, 0.028, beside);
    } else if (tool === "shampoo") {
      groom.lather(dt);
      this.soapTheWater(dt);
      throwAt(
        "mist",
        FOAM,
        20,
        0.03,
        new V(0, 0.18, 0).addScaledVector(toEye, 0.1),
        2,
      );
      if (Math.random() < dt * 8) {
        motes.add(
          "bubble",
          hit.clone(),
          toEye.clone().multiplyScalar(0.25),
          WATER,
          {
            size: 0.075,
            life: 2.4,
            fall: -0.12,
            loose: 0.2,
          },
        );
      }
    } else if (tool === "scrub") {
      const hard = Math.min(1.5, going);
      const soap = groom.scrub(dt * Math.min(1, going * 2));
      groom.push(dt, way, SWING.scrub * hard);
      if (soap > 0.05) {
        this.soapTheWater(dt * hard);
        throwAt(
          "mist",
          FOAM,
          26 * hard,
          0.035,
          toEye.clone().setLength(0.05),
          2,
        );
        if (Math.random() < dt * 14 * hard) {
          motes.add(
            "bubble",
            hit.clone().addScaledVector(toEye, 0.05),
            toEye.clone().multiplyScalar(0.3).setY(0.25),
            WATER,
            {size: 0.07, life: 2.4, fall: -0.12, loose: 0.25},
          );
        }
      }
      this.strokeIn -= dt * Math.min(1, going);
      if (far > 0 && this.strokeIn < 0) {
        this.strokeIn = 0.12;
        sounds.stroke();
      }
    } else if (tool === "shower") {
      if (groom.much(SOAP) > 0.05) {
        // What is washed off has to go somewhere.
        this.soapTheWater(dt);
      }
      groom.rinse(dt);
      // It comes down from the big one overhead, all over its face.
      const from = this.shop.shower.position.clone();
      // It still rains from there when the shower itself has been put away.
      from.y = Math.min(from.y, STAND.bath + this.step + this.spot.tall + 0.34);
      for (
        let i = Math.random() < (110 * dt) % 1 ? -1 : 0;
        i < Math.floor(110 * dt);
        i++
      ) {
        const a = Math.random() * 6.28;
        const out = Math.sqrt(Math.random()) * 0.2;
        const start = from
          .clone()
          .add(new V(Math.sin(a) * out, -0.03, Math.cos(a) * out - 0.12));
        const to = hit
          .clone()
          .add(new V().randomDirection().multiplyScalar(reach * 0.9));
        motes.add(
          "mist",
          start,
          to.sub(start).multiplyScalar(2.9),
          i % 2 ? FOAM : DROP,
          {
            size: 0.05,
            life: 0.44,
            loose: 0.08,
          },
        );
      }
      if (groom.much(SOAP) > 0.05 && Math.random() < dt * 6) {
        motes.add("bubble", hit.clone(), new V(0, 0.2, 0), WATER, {
          size: 0.06,
          life: 1.8,
          fall: -0.1,
          loose: 0.3,
        });
      }
    }
    if (tool !== "hand") {
      dog.joy = Math.max(dog.joy, 0.5);
    }
    this.rest = 0;
  }

  /** It runs down off the dog, and froths up round its legs. */
  private soapTheWater(dt: number): void {
    const {suds} = this.shop;
    if (suds.level < SUDS.most) {
      suds.add(dt * SUDS.shampoo, this.hit.x - PLACE.bath, this.hit.z);
    }
    if (Math.random() < dt * 4) {
      this.bubbleUp();
    }
  }

  private clippings(off: number, toEye: THREE.Vector3, most: number): void {
    const n = Math.min(most, Math.ceil(off * 14));
    if (off < 0.004) {
      return;
    }
    for (let i = 0; i < n; i++) {
      const at = this.hit
        .clone()
        .add(new V().randomDirection().multiplyScalar(0.04))
        .addScaledVector(toEye, 0.05);
      this.motes.add(
        "hair",
        at,
        toEye.clone().multiplyScalar(0.5).setY(0.35),
        this.cut,
        {
          // As long as what was cut, more or less, and it lies there a while.
          size: 0.095,
          life: 5,
          fall: 3,
          loose: 0.3,
          floor: SHOP.table + 0.015,
        },
      );
    }
  }

  private sparkle(n: number, at?: THREE.Vector3): void {
    const {dog, spot} = this;
    if (!dog) {
      return;
    }
    const toEye = this.stage.camera.position
      .clone()
      .sub(dog.group.position)
      .normalize();
    for (let i = 0; i < n; i++) {
      const p = at
        ? at.clone()
        : dog.group.position.clone().add(new V(0, spot.mid * 1.3, 0));
      p.add(
        new V().randomDirection().multiplyScalar(at ? 0.06 : spot.mid),
      ).addScaledVector(toEye, at ? 0.06 : 0.35);
      this.motes.add("spark", p, new V(0, 0.15, 0), GOLD, {
        size: 0.075,
        life: 0.7 + Math.random() * 0.5,
        loose: 0.1,
      });
    }
  }

  private shakeOff(): void {
    const {dog} = this;
    dog?.shake(1.1);
    this.rest = -1.2;
  }

  // ---- every frame ---------------------------------------------------------

  /** A tablet that cannot keep up is given less hair to draw. */
  private pace(dt: number): void {
    if (dt > 0.25 || this.mode !== "work") {
      return;
    }
    this.slow += (dt - this.slow) * 0.03;
    if (this.slow > FUR.slow && this.level < FUR.layers.length - 1) {
      this.level++;
      this.slow = 0;
      this.dog?.setLayers(FUR.layers[this.level]);
      this.stage.setSharp(FUR.sharp[this.level]);
    }
  }

  update(dt: number): void {
    const {dog} = this;
    this.motes.resize(this.stage.renderer.domElement.height);
    this.motes.update(dt);
    if (dog) {
      if (this.stroke === "tool") {
        this.groomIt(dt);
      } else if (this.stroke === "wear") {
        this.carryOn();
      }
      this.growing(dog, dt);
      this.move(dog, dt);
      this.faceUs(dt);
      this.feeding.update(dt, dog);
      dog.update(
        dt,
        this.stroke === "tool" || this.stroke === "wear" || this.feeding.busy,
      );
      if (this.feeding.busy) {
        this.rest = 0;
      }
      if (dog.isShaking) {
        this.drops(dog, dt);
      }
      // Left alone, a wet dog does what wet dogs do.
      this.rest += this.stroke ? 0 : dt;
      if (this.rest > 2.6 && dog.groom.much(WET) > 0.2) {
        this.shakeOff();
      }
    }
    this.mindBucket(dog, dt);
    this.film(dt);
    this.shop.update(dt, this.open);
  }

  private drops(dog: Dog, dt: number): void {
    const wet = dog.groom.much(WET);
    const at = new V();
    for (let i = 0; i < wet * 260 * dt; i++) {
      const p = Math.floor(Math.random() * dog.groom.count);
      dog.group.localToWorld(
        at.fromArray(dog.groom.geo.attributes.position.array, p * 3),
      );
      const out = at.clone().sub(dog.group.position).setY(0).normalize();
      this.motes.add("mist", at, out.multiplyScalar(1.7).setY(1.1), WATER, {
        size: 0.03,
        life: 0.8,
        fall: 4,
        loose: 0.5,
      });
    }
    dog.groom.shake(1 - Math.exp(-dt * 0.9));
  }

  private move(dog: Dog, dt: number): void {
    this.yaw += this.turning * TOOL.spin * dt;
    this.hop = Math.min(1, this.hop + dt / 0.85);
    const to = new V(PLACE[this.station], STAND[this.station], 0);
    if (this.station === "bath") {
      to.y += this.step;
    }
    this.shop.raise(this.step);
    const t = smooth(this.hop);
    dog.group.position.lerpVectors(this.from, to, t);
    dog.group.position.y +=
      Math.sin(this.hop * Math.PI) * 0.75 + this.feeding.jump * dog.size;
    // It faces the way it is jumping.
    const along = Math.sign(to.x - this.from.x) * (Math.PI / 2);
    const mid = Math.sin(this.hop * Math.PI);
    dog.group.rotation.set(
      -mid * 0.3 * Math.cos(this.hop * Math.PI),
      this.yaw + (along - this.yaw) * (this.hop < 1 ? mid : 0),
      0,
    );
    const top = this.shop.tops[this.station];
    top.rotation.y = this.yaw;
    this.stage.shine(dog.group.position.x, SHOP.table);
  }

  private film(dt: number): void {
    const {stage, look} = this;
    const {camera} = stage;
    const upright = window.innerHeight > window.innerWidth;
    if (this.mode === "street") {
      const back = SHOP.front + Math.max(8.4, stage.distance(6.6, 5.4));
      const sway = Math.sin(performance.now() / 2600) * 0.25;
      camera.position.set(sway, 1.75, back);
      look.set(0, upright ? 2.0 : 2.2, SHOP.front);
      this.open = 0;
      stage.centre(0);
    } else if (this.mode === "entering") {
      this.walked = Math.min(1, this.walked + dt / 2.6);
      this.open = smooth(Math.min(1, this.walked * 2.6));
      const back = SHOP.front + Math.max(8.4, stage.distance(6.6, 5.4));
      const t = smooth(Math.max(0, (this.walked - 0.14) / 0.86));
      camera.position.set(0, 1.75 - 0.15 * t, back + (3.6 - back) * t);
      look.set(0, 2.1 - 0.55 * t, SHOP.front + (SHOP.back - SHOP.front) * t);
      if (this.walked >= 1) {
        this.choose();
      }
    } else if (this.mode === "choosing") {
      const k = ease(4, dt);
      this.open += (0 - this.open) * k;
      camera.position.lerp(new V(0, 1.6, 3.6), k);
      look.lerp(new V(0, 1.55, SHOP.back), k);
      this.shift += (0 - this.shift) * k;
      stage.centre(this.shift);
    } else {
      const k = ease(4.2, dt);
      this.open += (0 - this.open) * k;
      const {spot} = this;
      this.zoom += (this.closer - this.zoom) * ease(7, dt);
      // Room for the shower as well.
      const bathing = this.station === "bath";
      const above = this.shop.bucket.group.visible ? 0.98 : 0.72;
      const away =
        stage.distance(
          spot.wide * 1.16 + 0.1,
          bathing ? spot.tall + above : spot.tall * 1.42 + 0.12,
        ) /
          this.zoom +
        spot.wide * 0.25;
      // And to see where all the foam has gone, unless it is being looked at
      // close to.
      const spilt = bathing ? smooth(this.shop.suds.spilt) / this.zoom : 0;
      const far = away * (1 + spilt * SUDS.back);
      const x = PLACE[this.station];
      const y =
        STAND[this.station] +
        (bathing ? this.step : 0) +
        spot.mid * (1 + (this.zoom - 1) * 0.3) +
        (bathing ? above * 0.5 - 0.24 : 0) -
        spilt * SUDS.lower;
      // A long way back is through the front wall.
      let d = Math.min(far, SHOP.front - 0.3);
      // Nothing may come between it and the dog: not the side of the tub, nor
      // the bucket. Kept, so dragging back answers at once.
      const low = bathing ? CAMERA.bath[0] : CAMERA.low;
      const high =
        bathing && this.shop.bucket.group.visible
          ? CAMERA.bath[1]
          : CAMERA.high;
      this.tilt = THREE.MathUtils.clamp(
        this.tilt,
        low + spilt * SUDS.rise,
        high,
      );
      // Down low the floor is in the way, so it comes in close under the dog.
      if (this.tilt < 0) {
        d = Math.min(d, (y - CAMERA.floor) / Math.sin(-this.tilt));
      }
      // From above, what is nearest is its back and not the middle of it.
      d += Math.max(0, Math.sin(this.tilt)) * spot.tall * 0.4;
      camera.position.lerp(
        new V(
          x,
          Math.max(CAMERA.floor, y + Math.sin(this.tilt) * d),
          Math.cos(this.tilt) * d,
        ),
        k,
      );
      look.lerp(new V(x, y, 0), k);
      this.shift += (1 - this.shift) * k;
      // So where there is no more room to back away, it sees wider instead.
      stage.centre(
        this.shift,
        1 + (Math.min(CAMERA.widest, far / d) - 1) * this.shift,
      );
    }
    camera.lookAt(look);
    this.shop.roof.visible = camera.position.y < SHOP.high - CAMERA.under;
    const {shower} = this.shop;
    shower.visible = camera.position.y < shower.position.y - 0.1;
    const under =
      this.mode === "work" &&
      this.station !== "bath" &&
      camera.position.y < SHOP.table;
    this.shop.lookUnder(under ? this.station : null);
    camera.updateMatrixWorld();
  }

  private shift = 0;
}
