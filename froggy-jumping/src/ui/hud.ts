import {t} from "../core/words";
import {tapAnyway} from "../../../shared/tapAnyway";
import {ProgressBar} from "../../../shared/progressBar";
import {SoundButton} from "../../../shared/soundButton";

/**
 * Everything on the glass that is not the lake: how far across you are and
 * how many points you have, a word when something happens, the place on the
 * right you hold to jump, and the card at the end.
 *
 * The bar is the repo's shared one, so it is the same filling bar a child
 * has met in every other game here.
 */
export class Hud {
  readonly root = document.createElement("div");
  private readonly bar = new ProgressBar({label: t("Across"), width: 150});
  private readonly points = document.createElement("div");
  private readonly word = document.createElement("div");
  private readonly hold = document.createElement("div");
  private readonly fill = document.createElement("div");
  private readonly end = document.createElement("div");
  private readonly endWords = document.createElement("div");
  private wordFor = 0;

  constructor(
    host: HTMLElement,
    onAgain: () => void,
    onMute: (muted: boolean) => void,
    onLeave: () => void,
  ) {
    inject();
    this.root.className = "fj";
    const top = document.createElement("div");
    top.className = "fj-top";
    this.points.className = "fj-points";
    top.append(this.bar.root, this.points);

    this.word.className = "fj-word";

    // The place to hold: a ring like the stick's on the other side, with
    // the charge filling round it, so a child can see the jump growing.
    this.hold.className = "fj-hold";
    this.fill.className = "fj-fill";
    const label = document.createElement("div");
    label.className = "fj-hold-word";
    label.textContent = t("Hold");
    this.hold.append(this.fill, label);

    this.end.className = "fj-end fj-gone";
    const again = document.createElement("button");
    again.className = "fj-again";
    again.textContent = t("Play again");
    again.addEventListener("click", () => {
      again.blur();
      onAgain();
    });
    this.endWords.className = "fj-end-words";
    this.end.append(this.endWords, again);

    // The way back to the gallery, in the top left: the same little house
    // the other games have, so a child knows it. A link and not a button,
    // because that is what it is — and the hold for a jump is the right
    // half of the screen, so this corner never starts one.
    const home = document.createElement("a");
    home.className = "fj-home";
    home.href = "../../";
    home.textContent = "🏠";
    home.title = t("Chofter Games");
    home.setAttribute("aria-label", t("Back to Chofter Games"));
    tapAnyway(home);
    // Quiet the moment it is pressed: the gallery takes a moment to load,
    // and the music played on over it until it had.
    home.addEventListener("click", onLeave);

    // The sound switch, the repo's shared one, in the top right where every
    // other game has it.
    const sound = new SoundButton({onToggle: onMute});
    const corner = document.createElement("div");
    corner.className = "fj-sound";
    corner.append(sound.root);

    this.root.append(top, this.word, this.hold, this.end, home, corner);
    host.append(this.root);
    this.setPoints(0);
  }

  setPoints(points: number): void {
    this.points.textContent = t(
      points === 1 ? t("{} point") : t("{} points"),
      points,
    );
  }

  /** How far across, 0 to 1. */
  setAcross(fraction: number): void {
    this.bar.set(fraction);
  }

  /** A word in the middle of the top for a moment: "Boost!", "+10". */
  say(text: string, seconds = 1.3): void {
    this.word.textContent = text;
    this.word.classList.add("fj-on");
    this.wordFor = seconds;
  }

  /** The charge, 0 to 1, and whether it is a boosted one, which is gold. */
  setCharge(charge: number, boosted: boolean): void {
    const turn = Math.round(charge * 360);
    const colour = boosted ? "#ffcf3a" : "#8fe36b";
    this.fill.style.background =
      charge > 0
        ? `conic-gradient(${colour} ${turn}deg, transparent ${turn}deg)`
        : "transparent";
    this.hold.classList.toggle("fj-held", charge > 0);
  }

  setEnd(shown: boolean, points = 0): void {
    this.end.classList.toggle("fj-gone", !shown);
    this.endWords.textContent = t("You crossed the lake! {} points", points);
    this.hold.style.display = shown ? "none" : "";
  }

  update(dt: number): void {
    if (this.wordFor > 0) {
      this.wordFor -= dt;
      if (this.wordFor <= 0) {
        this.word.classList.remove("fj-on");
      }
    }
  }
}

let styled = false;

/** The HUD's own rules, injected: this game has no stylesheet of its own. */
function inject(): void {
  if (styled) {
    return;
  }
  styled = true;
  const style = document.createElement("style");
  style.textContent = `
.fj {
  position: absolute;
  inset: 0;
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  font-family: system-ui, -apple-system, sans-serif;
  color: #fff;
}
.fj-top {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: 0;
  right: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
}
.fj-home {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: max(12px, env(safe-area-inset-left));
  box-sizing: border-box;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(20, 30, 26, 0.55);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  font-size: 22px;
  line-height: 1;
  text-decoration: none;
  pointer-events: auto;
  -webkit-tap-highlight-color: transparent;
}
.fj-sound {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right));
  pointer-events: auto;
}
.fj-home:active {
  transform: scale(0.94);
}
.fj-points {
  background: rgba(20, 30, 26, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 999px;
  padding: 7px 16px;
  font-weight: 700;
  font-size: 16px;
  backdrop-filter: blur(8px);
}
.fj-word {
  position: absolute;
  top: 22%;
  left: 0;
  right: 0;
  text-align: center;
  font-size: clamp(28px, 6vw, 52px);
  font-weight: 800;
  text-shadow: 0 3px 0 rgba(0, 0, 0, 0.35);
  opacity: 0;
  transform: scale(0.8);
  transition: opacity 160ms ease-out, transform 160ms ease-out;
}
.fj-word.fj-on {
  opacity: 1;
  transform: scale(1);
}
.fj-hold {
  position: absolute;
  right: max(40px, env(safe-area-inset-right));
  bottom: max(40px, env(safe-area-inset-bottom));
  width: 136px;
  height: 136px;
  border-radius: 50%;
  border: 3px solid rgba(255, 255, 255, 0.45);
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(2px);
  opacity: 0.75;
  transition: transform 90ms ease-out, opacity 90ms ease-out;
}
.fj-hold.fj-held {
  opacity: 1;
  transform: scale(0.95);
}
.fj-fill {
  position: absolute;
  inset: 6px;
  border-radius: 50%;
  -webkit-mask: radial-gradient(circle, transparent 55%, #000 56%);
  mask: radial-gradient(circle, transparent 55%, #000 56%);
}
.fj-hold-word {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 20px;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
}
/* Low on the screen, under the crowd cheering on the bank: it is them the
   card is about. */
.fj-end {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding-bottom: max(7vh, env(safe-area-inset-bottom));
  gap: 16px;
  pointer-events: auto;
}
.fj-end.fj-gone {
  display: none;
}
.fj-end-words {
  font-size: clamp(26px, 6vw, 50px);
  font-weight: 800;
  text-align: center;
  padding: 0 16px;
  text-shadow: 0 3px 0 rgba(0, 0, 0, 0.35);
}
.fj-again {
  font: inherit;
  font-size: clamp(18px, 4vw, 26px);
  font-weight: 800;
  color: #2a1a10;
  background: #ffd257;
  border: none;
  border-radius: 999px;
  padding: 14px 34px;
  box-shadow: 0 4px 0 #c98f2a;
  cursor: pointer;
}
.fj-again:active {
  transform: translateY(3px);
  box-shadow: 0 1px 0 #c98f2a;
}
`;
  document.head.append(style);
}
