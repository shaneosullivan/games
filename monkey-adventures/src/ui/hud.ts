import {t} from "../core/words";
import {tapAnyway} from "../../../shared/tapAnyway";
import {PARTS, RAIN} from "../config";
import {propSprite} from "../art/monkey";
import {previewOf} from "../render/previews";
import {ProgressBar} from "../../../shared/progressBar";
import {SoundButton} from "../../../shared/soundButton";

/**
 * The few things on screen that are not jungle.
 *
 * Laid over the canvas as ordinary HTML rather than drawn into the picture,
 * for one reason: the picture is 180 pixels tall, and text at that size is
 * either unreadable or enormous. A bar and a button do not have to be made
 * of the same pixels the jungle is.
 *
 * The bar is the repo's shared one. It is furniture — a child who has
 * learned what a filling bar means in the bee game or the car game should
 * meet the same thing here — and it brings its own stylesheet, so it does
 * not care that this game has no CSS to speak of.
 */
export class Hud {
  private readonly bar = new ProgressBar({label: t("Home"), width: 132});
  private readonly score: HTMLDivElement;
  private readonly done: HTMLDivElement;
  private readonly again: HTMLButtonElement;
  private readonly start: HTMLDivElement;
  private readonly lives: HTMLDivElement;
  private readonly back: HTMLButtonElement;
  readonly root: HTMLDivElement;

  constructor(
    into: HTMLElement,
    onRestart: () => void,
    onMute: (muted: boolean) => void,
    onBegin: (at: number) => void,
    onRain: () => void,
    onRiver: () => void,
    onMenu: () => void,
  ) {
    inject();

    this.root = document.createElement("div");
    this.root.className = "hud";

    const top = document.createElement("div");
    top.className = "hud-top";
    this.score = document.createElement("div");
    this.score.className = "hud-score";
    this.score.textContent = "🍌 0";
    // The mute, which is the repo's shared one for the same reason the bar
    // is: a child should find it in the same place and the same shape in
    // every game here. A game that makes a noise and cannot be hushed is a
    // game that gets played with the iPad face down.
    const sound = new SoundButton({onToggle: onMute});
    sound.root.classList.add("hud-tap", "ui-interactive");
    top.append(this.bar.root, this.score, sound.root);

    // The way back to the gallery, in the top left: the same little house
    // every other game here has there, so a child knows it. On every
    // screen, the chooser too — it is the one way out of the game. A link
    // and not a button, because that is what it is.
    const home = document.createElement("a");
    home.className = "hud-home ui-interactive";
    home.href = "../../";
    home.textContent = "🏠";
    home.title = t("Chofter Games");
    home.setAttribute("aria-label", t("Back to Chofter Games"));
    tapAnyway(home);

    // The way out of a part, beside it. A child who has started the volcano
    // and wanted the river should not have to reload the page, and there
    // is nothing else on this screen that goes anywhere: without it the
    // only way back to the chooser is to get home or to die.
    this.back = document.createElement("button");
    this.back.className = "hud-back ui-interactive hud-gone";
    this.back.textContent = "‹";
    this.back.setAttribute("aria-label", t("Back to the chooser"));
    this.back.addEventListener("click", () => {
      this.back.blur();
      onMenu();
    });
    const corner = document.createElement("div");
    corner.className = "hud-corner";
    corner.append(home, this.back);
    this.root.append(corner);

    // The lives, in the top right, which is where a child who has played
    // anything else will look for them. Hearts drawn from the game's own
    // sprites and blown up, rather than an emoji or a number: the rest of
    // the picture is made of pixels and so is this.
    this.lives = document.createElement("div");
    this.lives.className = "hud-lives hud-gone";
    this.root.append(this.lives);

    this.done = document.createElement("div");
    this.done.className = "hud-done hud-end hud-gone";
    const words = document.createElement("div");
    words.className = "hud-words";
    words.textContent = t("Home!");
    this.again = document.createElement("button");
    this.again.className = "hud-again ui-interactive";
    this.again.textContent = t("Restart?");
    this.again.addEventListener("click", () => {
      this.again.blur();
      onRestart();
    });
    this.done.append(words, this.again);

    // The chooser the game opens on. One button a part, in order, and the
    // first of them is where the game starts if nobody cares — so a child
    // who taps the big obvious thing gets the beginning of the jungle.
    this.start = document.createElement("div");
    this.start.className = "hud-done hud-start";
    const asks = document.createElement("div");
    asks.className = "hud-words";
    asks.textContent = t("Start where?");
    const row = document.createElement("div");
    row.className = "hud-parts";
    for (const part of PARTS) {
      // One button a part: a picture of the place with its name on it, so
      // a child who cannot read yet can still choose, and the whole card
      // is the button.
      const button = document.createElement("button");
      button.className = "hud-choice ui-interactive";
      // Each wears the colour of the place it goes to; the rules read them
      // off these three custom properties, so the pressed state keeps the
      // right shadow without five more rules.
      button.style.setProperty("--face", part.tint.face);
      button.style.setProperty("--under", part.tint.under);
      button.style.setProperty("--ink", part.tint.ink);
      const name = document.createElement("span");
      name.className = "hud-again hud-part";
      name.textContent = t(part.name);
      const picture = previewOf(part);
      picture.className = "hud-picture";
      button.append(name, picture);
      button.addEventListener("click", () => {
        // Handing the focus back, or the space bar presses this button
        // again instead of jumping for the rest of the game.
        button.blur();
        this.setChoosing(false);
        if (part.rain) {
          onRain();
        } else if (part.river) {
          onRiver();
        } else {
          onBegin(part.at);
        }
      });
      row.append(button);
    }
    this.start.append(asks, row);

    this.root.append(top, this.done, this.start);
    into.append(this.root);
  }

  /**
   * The hearts in the corner: how many are left of how many.
   *
   * Hidden altogether outside the rain level — the jungle has no lives to
   * lose, and a row of hearts that never changes is furniture a child
   * learns to ignore, which is the last thing you want of the one thing
   * that says how much trouble they are in.
   */
  setLives(left: number, of: number = RAIN.lives): void {
    this.lives.classList.toggle("hud-gone", of <= 0);
    if (of <= 0) {
      // Emptied as well as hidden. A hidden row still holding three
      // hearts is a row that flashes the last level's lives for a frame
      // the next time one is shown.
      this.lives.replaceChildren();
      return;
    }
    if (this.lives.childElementCount !== of) {
      this.lives.replaceChildren();
      for (let i = 0; i < of; i++) {
        this.lives.append(document.createElement("canvas"));
      }
    }
    const hearts = Array.from(this.lives.children) as Array<HTMLCanvasElement>;
    hearts.forEach((canvas, i) => {
      const sprite = propSprite(i < left ? "heart" : "heartGone");
      const scale = 4;
      if (canvas.width !== sprite.width * scale) {
        canvas.width = sprite.width * scale;
        canvas.height = sprite.height * scale;
        canvas.style.width = `${canvas.width}px`;
        canvas.style.height = `${canvas.height}px`;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
    });
  }

  /**
   * Shows or hides the chooser. The game stands still behind it.
   *
   * The way out goes the other way: there is no use for it while the
   * chooser is up, and a button that takes you to where you already are
   * is a button a child will press and learn nothing from.
   */
  setChoosing(choosing: boolean): void {
    this.start.classList.toggle("hud-gone", !choosing);
    this.back.classList.toggle("hud-gone", choosing);
  }

  /** How far along the jungle, 0 to 1. */
  setProgress(at: number): void {
    this.bar.set(at);
  }

  setScore(bananas: number): void {
    this.score.textContent = `🍌 ${bananas}`;
  }

  /** The card at the end, with the button on it. */
  setFinished(finished: boolean, bananas = 0, of = 0): void {
    this.done.classList.toggle("hud-gone", !finished);
    if (finished) {
      const words = this.done.querySelector(".hud-words");
      if (words) {
        words.textContent =
          bananas >= of && of > 0
            ? t("Home! Every banana — {}", bananas)
            : t(
                bananas === 1 ? t("Home! {} banana") : t("Home! {} bananas"),
                bananas,
              );
      }
    }
  }
}

let styled = false;

/**
 * The HUD's own rules.
 *
 * Injected rather than put in a stylesheet because this game has no
 * stylesheet: everything else about it is a canvas. `pointer-events: none`
 * on the layer and back on for the button, so the bar never swallows a
 * thumb that was aiming at the jump.
 */
function inject(): void {
  if (styled) {
    return;
  }
  styled = true;
  const style = document.createElement("style");
  style.textContent = `
.hud {
  position: absolute;
  inset: 0;
  /* A child holds things. Every one of these stops a long press turning
     into a selection, a highlight or a copy callout over the game. */
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-family: system-ui, -apple-system, sans-serif;
  color: #fff;
  /* So the chooser can be sized off the frame it sits in: see below. */
  container-type: size;
}
.hud-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: max(10px, env(safe-area-inset-top));
}
.hud-score {
  background: rgba(20, 26, 20, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 999px;
  padding: 6px 14px;
  font-weight: 700;
  font-size: 14px;
  backdrop-filter: blur(8px);
  white-space: nowrap;
}
.hud-done {
  margin: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  pointer-events: auto;
}
/* The card at home sits low, over the trunk: above it is the tree and
   everybody standing in it, which is the thing the card is about. */
.hud-end {
  margin: auto auto 12%;
}
.hud-done.hud-gone {
  display: none;
}
.hud-corner {
  position: absolute;
  top: max(10px, env(safe-area-inset-top));
  left: max(10px, env(safe-area-inset-left));
  display: flex;
  gap: 8px;
}
.hud-home {
  box-sizing: border-box;
  width: 38px;
  height: 38px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 999px;
  background: rgba(20, 26, 20, 0.55);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  font-size: 19px;
  line-height: 1;
  text-decoration: none;
  pointer-events: auto;
}
.hud-home:active {
  transform: scale(0.94);
}
.hud-back {
  width: 38px;
  height: 38px;
  padding: 0 0 4px 0;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 999px;
  background: rgba(20, 26, 20, 0.55);
  backdrop-filter: blur(8px);
  color: #fff;
  font: 700 26px/1 system-ui, -apple-system, sans-serif;
  pointer-events: auto;
  cursor: pointer;
}
.hud-back.hud-gone {
  display: none;
}
.hud-back:active {
  transform: scale(0.94);
}
.hud-lives {
  position: absolute;
  top: max(10px, env(safe-area-inset-top));
  right: max(10px, env(safe-area-inset-right));
  display: flex;
  gap: 4px;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.4));
}
.hud-lives.hud-gone {
  display: none;
}
.hud-lives canvas {
  display: block;
  image-rendering: pixelated;
}
.hud-parts {
  display: grid;
  /* Three across and two down. Sized off the game's frame, not the
     window: the frame is letterboxed inside the window, and a chooser
     sized to the window spilled out of the picture on a phone held
     upright. The frame is never taller than it is wide, so three across
     always fits; what runs out is height, so each picture is as wide as
     two rows of them and the words above leave room for — about 150px of
     that is the words and the bar, and the pictures are three quarters
     as tall as they are wide. */
  grid-template-columns: repeat(3, auto);
  gap: 12px 14px;
}
.hud-start {
  gap: 10px;
}
.hud-start .hud-words {
  font-size: clamp(22px, 8cqh, 54px);
}
.hud-choice {
  font: inherit;
  position: relative;
  display: block;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}
.hud-choice:active {
  transform: translateY(3px);
}
.hud-picture {
  display: block;
  width: max(64px, min(27cqw, 66cqh - 100px));
  height: auto;
  image-rendering: pixelated;
  border: 3px solid var(--face);
  border-radius: 10px;
  box-shadow: 0 4px 0 var(--under);
}
.hud-choice:active .hud-picture {
  box-shadow: 0 1px 0 var(--under);
}
/* The name, on the middle of its picture. The whole card moves when it
   is pressed, so the name must not move again on its own: written out
   here, it outweighs the gold button's own pressed rule. */
.hud-choice .hud-part,
.hud-choice .hud-part:active {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  box-shadow: 0 4px 0 var(--under);
}

.hud-tap {
  pointer-events: auto;
}
.hud-words {
  font-size: clamp(28px, 7vw, 54px);
  font-weight: 800;
  text-shadow: 0 3px 0 rgba(0, 0, 0, 0.35);
}
.hud-again {
  font: inherit;
  font-size: clamp(18px, 4.2vw, 26px);
  font-weight: 800;
  color: #2a1a10;
  background: #ffd257;
  border: none;
  border-radius: 999px;
  padding: 14px 34px;
  box-shadow: 0 4px 0 #c98f2a;
  cursor: pointer;
}
.hud-again:active {
  transform: translateY(3px);
  box-shadow: 0 1px 0 #c98f2a;
}
/* A part of the course wears its own colour, set on the button as three
   custom properties. Written after the gold and not before it: the two
   rules have the same weight, so whichever is last is the one that
   counts, and the gold would otherwise paint every button again. */
.hud-part {
  /* By width as well as height: a name sits on its picture now, and on a
     phone held upright t("The volcano") was wider than the picture under it. */
  font-size: clamp(11px, min(4.2cqh, 2.6cqw), 20px);
  padding: 0.5em 1em;
  white-space: nowrap;
  background: var(--face);
  box-shadow: 0 4px 0 var(--under);
  color: var(--ink);
}

`;
  document.head.append(style);
}
